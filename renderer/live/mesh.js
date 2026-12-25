// Painted layers for live characters: textures bent over the skeleton, the way Live2D meshes work.
// Meshes are queued and drawn with WebGL; call L.flush(ctx) before any 2D drawing that must lie on top of them (the engine flushes at the end).
(function () {
  const L = window.Live, { max, min, hypot, sqrt } = Math;
  const lerp = L.lerp, sets = {}; // id -> { name: {img, w, h, ext} }
  let cur = null, queue = [], gl = null, glc = null, prog = null, loc = null, vbo = null, texOf = new WeakMap();

  // images: { name: HTMLImageElement }. Measures the painted extent of every row so shapes can be fitted to their silhouette.
  function setTextures(id, images) {
    const T = {}; const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    for (const [name, img] of Object.entries(images)) {
      const N = 48; c.width = 96; c.height = N; x.clearRect(0, 0, 96, N); x.drawImage(img, 0, 0, 96, N); const d = x.getImageData(0, 0, 96, N).data, ext = [];
      for (let r = 0; r < N; r++) { let a = 96, b = -1; for (let i = 0; i < 96; i++) if (d[(r * 96 + i) * 4 + 3] > 90) { a = min(a, i); b = max(b, i); } ext.push(b < 0 ? null : [a / 96, (b + 1) / 96]); }
      let last = ext.find(Boolean) || [0, 1]; for (let r = 0; r < N; r++) { if (ext[r]) last = ext[r]; else ext[r] = last; }
      const grow = []; let gl0 = 1, gr0 = 0; for (const e of ext) { gl0 = min(gl0, e[0]); gr0 = max(gr0, e[1]); grow.push([gl0, gr0]); }
      T[name] = { name, img, w: img.width, h: img.height, ext, grow };
    }
    sets[id] = T;
  }
  const tex = (name) => cur && cur[name];
  function extAt(t, v, E) { const f = max(0, min(46.999, v * 48 - 0.5)), i = Math.floor(f), k = f - i; return [lerp(E[i][0], E[i + 1][0], k), lerp(E[i][1], E[i + 1][1], k)]; }

  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  function refineLine(p, n) { const m = p.length - 1, o = []; for (let i = 0; i <= n; i++) { const f = min(m - 1e-6, (i / n) * m), j = Math.floor(f), t = f - j, g = (k) => p[max(0, min(m, k))]; o.push([cr(g(j - 1)[0], g(j)[0], g(j + 1)[0], g(j + 2)[0], t), cr(g(j - 1)[1], g(j)[1], g(j + 1)[1], g(j + 2)[1], t)]); } return o; }
  // smooth subdivision of a grid[row][col]
  function refine(grid, rows, cols) { const a = grid.map((r) => refineLine(r, cols)), out = Array.from({ length: rows + 1 }, () => []); for (let c = 0; c <= cols; c++) refineLine(a.map((r) => r[c]), rows).forEach((p, r) => { out[r][c] = p; }); return out; }

  // Queue a mesh. grid[row][col] = [x, y]; the texture is stretched evenly over it.
  // o: { uv:[u0,v0,u1,v1], fit (follow the painted silhouette of each row; 'grow' = never narrower than the rows above, for hems), flip (mirror), alpha, tint:[r,g,b] 0..1, mask: n (1..7, remember its painted area; true = 1), hidden (mask only, draw nothing), masked: n (draw only inside area n; areas reset at every flush) }
  function mesh(name, grid, o = {}) {
    const t = tex(name); if (!t) return false; const R = grid.length, C = grid[0].length, uv = o.uv || [0, 0, 1, 1], tint = o.tint || [1, 1, 1], al = o.alpha === undefined ? 1 : o.alpha; if (al <= 0.003) return true;
    const v = [], P = (r, c) => { const vv = lerp(uv[1], uv[3], r / (R - 1)); let k = c / (C - 1); if (o.flip) k = 1 - k; const e = o.fit ? extAt(t, vv, o.fit === 'grow' ? t.grow : t.ext) : null, u = e ? lerp(e[0], e[1], k) : lerp(uv[0], uv[2], k); return [grid[r][c][0], grid[r][c][1], u, vv]; };
    for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) { const a = P(r, c), b = P(r, c + 1), d = P(r + 1, c), e = P(r + 1, c + 1); for (const q of [a, b, d, b, e, d]) v.push(q[0], q[1], q[2], q[3], tint[0], tint[1], tint[2], al); }
    queue.push({ t, v, mask: +(o.mask || 0), masked: +(o.masked || 0), hidden: !!o.hidden }); return true;
  }
  // Rectangle through a projector (rig.head / rig.body). Local rect centre x, top y, width w, height h (default: keeps the picture's shape).
  // z(u, v) with u, v in -1..1 gives the depth of the surface; dome(front, edge) is a rounded surface.
  const dome = (front, edge = 0) => (u, v) => edge + (front - edge) * sqrt(max(0, 1 - u * u * 0.98)) * (1 - 0.25 * v * v);
  function patch(name, P, r, o = {}) {
    const t = tex(name); if (!t) return false; const h = r.h || (r.w * t.h) / t.w, w = r.w || (h * t.w) / t.h, nx = r.cols || 10, ny = r.rows || 8, g = [], z = typeof r.z === 'function' ? r.z : () => r.z || 0;
    for (let j = 0; j <= ny; j++) { const row = []; for (let i = 0; i <= nx; i++) { const u = (i / nx) * 2 - 1, v = (j / ny) * 2 - 1; let x = (r.x || 0) + (u * w) / 2, y = r.y + ((v + 1) / 2) * h; if (r.warp) { const q = r.warp(x, y, u, v); x = q[0]; y = q[1]; } row.push(P(x, y, z(u, v))); } g.push(row); }
    return mesh(name, g, o);
  }
  // Strip along a centre line (hair lock on a chain, ribbon tail, sleeve). half = half-width: number or (k) => number. Picture top = first point.
  function strip(name, pts, half, o = {}) {
    const t = tex(name); if (!t) return false; const n = o.rows || 14, c = refineLine(pts, n), g = [], hw = typeof half === 'function' ? half : () => half;
    for (let i = 0; i <= n; i++) { const a = c[max(0, i - 1)], b = c[min(n, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = hypot(dx, dy) || 1, w = hw(i / n), nx = dy / d, ny = -dx / d; g.push([-1, -0.33, 0.33, 1].map((s) => [c[i][0] - nx * w * s * -1 * -1, c[i][1] - ny * w * s * -1 * -1])); }
    if (o.over) { const e = (A, B, k) => A.map((p, i) => [p[0] + (p[0] - B[i][0]) * k, p[1] + (p[1] - B[i][1]) * k]); g[0] = e(g[0], g[1], o.over); }
    return mesh(name, g, o);
  }
  // Arm or leg picture hung on three joints with a soft bend. k0..k1 = which part of the limb it covers (0 shoulder/hip, 1 wrist/ankle; may go slightly outside).
  function limbTex(name, j, half, o = {}) {
    const k0 = o.k0 || 0, k1 = o.k1 === undefined ? 1 : o.k1, b = L.bend(j[0], j[1], j[2], 24, o.round || 0.3), pts = [], at = (k) => { if (k < 0) return [b[0][0] + (b[0][0] - b[1][0]) * -k * 24, b[0][1] + (b[0][1] - b[1][1]) * -k * 24]; if (k > 1) return [b[24][0] + (b[24][0] - b[23][0]) * (k - 1) * 24, b[24][1] + (b[24][1] - b[23][1]) * (k - 1) * 24]; const f = min(23.999, k * 24), i = Math.floor(f); return L.lerpP(b[i], b[i + 1], f - i); };
    for (let i = 0; i <= 16; i++) pts.push(at(lerp(k0, k1, i / 16)));
    return strip(name, pts, half, { rows: 18, ...o });
  }
  // Skirt picture over the grid returned by Skirt.update (grid[col][row]).
  function skirtTex(name, g, o = {}) { const G = g[0].map((_, r) => g.map((c) => c[r])); return mesh(name, refine(G, o.rows || 14, o.cols || 18), { fit: 'grow', ...o }); }
  // Rigid picture: centre of the picture's anchor (ax, ay in 0..1) at p, rotated, w wide.
  function sprite(name, p, w, ang = 0, o = {}) {
    const t = tex(name); if (!t) return false; const h = o.h || (w * t.h) / t.w, ax = o.ax === undefined ? 0.5 : o.ax, ay = o.ay === undefined ? 0.5 : o.ay, c = Math.cos(ang), s = Math.sin(ang), q = (u, v) => { const x = (u - ax) * w, y = (v - ay) * h; return [p[0] + x * c - y * s, p[1] + x * s + y * c]; };
    return mesh(name, [[q(0, 0), q(1, 0)], [q(0, 1), q(1, 1)]], o);
  }

  function initGL() {
    glc = document.createElement('canvas'); gl = glc.getContext('webgl', { alpha: true, premultipliedAlpha: true, stencil: true, antialias: true }); if (!gl) throw new Error('WebGL is not available');
    const sh = (ty, src) => { const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p;attribute vec2 t;attribute vec4 c;uniform vec2 s;uniform vec3 m0;uniform vec3 m1;varying vec2 u;varying vec4 k;void main(){u=t;k=c;vec3 q=vec3(p,1.);vec2 z=vec2(dot(m0,q),dot(m1,q))/s*2.-1.;gl_Position=vec4(z.x,-z.y,0.,1.);}'));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec2 u;varying vec4 k;uniform sampler2D x;uniform float cut;void main(){vec4 q=texture2D(x,u,-0.6);if(q.a<cut)discard;gl_FragColor=vec4(q.rgb*k.rgb,q.a)*k.a;}'));
    gl.linkProgram(prog); gl.useProgram(prog); loc = { p: gl.getAttribLocation(prog, 'p'), t: gl.getAttribLocation(prog, 't'), c: gl.getAttribLocation(prog, 'c'), s: gl.getUniformLocation(prog, 's'), m0: gl.getUniformLocation(prog, 'm0'), m1: gl.getUniformLocation(prog, 'm1'), cut: gl.getUniformLocation(prog, 'cut') };
    vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    for (const [a, n, off] of [[loc.p, 2, 0], [loc.t, 2, 8], [loc.c, 4, 16]]) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, n, gl.FLOAT, false, 32, off); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }
  function glTex(t) { // power-of-two copy so mipmaps work (clean when shown small)
    let g = texOf.get(t.img); if (g) return g; const p2 = (n) => min(1024, 2 ** Math.ceil(Math.log2(n))), c = document.createElement('canvas'); c.width = p2(t.w); c.height = p2(t.h); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(t.img, 0, 0, c.width, c.height);
    g = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, g); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    texOf.set(t.img, g); return g;
  }
  function flush(ctx) {
    if (!queue.length) return; if (!gl) initGL();
    const W = ctx.canvas.width, H = ctx.canvas.height; if (glc.width !== W || glc.height !== H) { glc.width = W; glc.height = H; }
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    const m = ctx.getTransform(); gl.uniform2f(loc.s, W, H); gl.uniform3f(loc.m0, m.a, m.c, m.e); gl.uniform3f(loc.m1, m.b, m.d, m.f);
    let n = 0; for (const q of queue) n += q.v.length; const buf = new Float32Array(n); let o = 0; for (const q of queue) { buf.set(q.v, o); q.o = o / 8; o += q.v.length; } gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STREAM_DRAW);
    for (const q of queue) {
      gl.bindTexture(gl.TEXTURE_2D, glTex(q.t));
      const n = q.v.length / 8;
      if (q.mask) { const bit = 1 << (q.mask - 1); gl.enable(gl.STENCIL_TEST); gl.stencilMask(bit); gl.stencilFunc(gl.ALWAYS, bit, bit); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE); gl.colorMask(false, false, false, false); gl.uniform1f(loc.cut, 0.5); gl.drawArrays(gl.TRIANGLES, q.o, n); gl.colorMask(true, true, true, true); gl.disable(gl.STENCIL_TEST); gl.stencilMask(255); gl.uniform1f(loc.cut, 0); }
      if (q.hidden) continue;
      if (q.masked) { const bit = 1 << (q.masked - 1); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, bit, bit); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); }
      gl.drawArrays(gl.TRIANGLES, q.o, n); if (q.masked) gl.disable(gl.STENCIL_TEST);
    }
    queue = []; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(glc, 0, 0); ctx.restore();
  }
  // the engine selects the texture set of the character being drawn
  const draw0 = L.Actor.prototype.draw;
  L.Actor.prototype.draw = function (ctx) {
    cur = sets[this.id] || null; queue = []; const model = this.model, d = model.draw;
    if (!this.wrapped) { this.wrapped = true; this.model = Object.assign(Object.create(model), { draw: (c, r, l) => { const a = d.call(model, c, r, l); flush(c); return a; } }); }
    return draw0.call(this, ctx);
  };
  Object.assign(L, { setTextures, hasTexture: (n) => !!tex(n), texSize: (n) => { const t = tex(n); return t && [t.w, t.h]; }, mesh, patch, dome, strip, limbTex, skirtTex, sprite, flush, refine, refineLine });
})();
