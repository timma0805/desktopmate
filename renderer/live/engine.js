// Live engine: a small "Live2D-style" 2.5D puppet system.
// A model draws itself from points that go through projectors (head / body), so turning the head or
// leaning the body deforms the drawing. Hair and cloth hang on spring chains. See renderer/live/README.md.
(function () {
  const TAU = Math.PI * 2, { sin, cos, abs, min, max, PI, hypot } = Math;
  const clamp = (v, a, b) => max(a, min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const lerpP = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2] || 0, b[2] || 0, k)];
  const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  // 0 -> 1 -> 0 window over a motion: rises during `i` seconds, falls during the last `o` seconds
  const env = (t, dur, i = 0.3, o = 0.4) => ease(t / i) * ease((dur - t) / o);
  const noise = (t, s = 0) => (sin(t * 1.0 + s * 12.9) + sin(t * 0.617 + s * 4.1) * 0.8 + sin(t * 0.271 + s * 7.7) * 0.7) / 2.5;
  const CAM = 0.26; // the camera looks slightly down: things nearer to the viewer sit lower on screen

  // ---------------------------------------------------------------- drawing helpers
  // smooth curve through points [x, y, z?, corner?]
  function curve(ctx, pts, closed, cont) {
    const n = pts.length; if (n < 2) return;
    const g = (i) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
    if (cont) ctx.lineTo(pts[0][0], pts[0][1]); else ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
      const k1 = p1[3] ? 0 : 1 / 6, k2 = p2[3] ? 0 : 1 / 6;
      ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * k1, p1[1] + (p2[1] - p0[1]) * k1, p2[0] - (p3[0] - p1[0]) * k2, p2[1] - (p3[1] - p1[1]) * k2, p2[0], p2[1]);
    }
    if (closed) ctx.closePath();
  }
  // fill and/or outline the current path
  function ink(ctx, fill, line, lw) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = lw || 1.6; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
  }
  // closed smooth shape: pts are local points sent through projector P
  function shape(ctx, P, pts, fill, line, lw) { ctx.beginPath(); curve(ctx, pts.map((q) => { const r = P(q[0], q[1], q[2] || 0); return [r[0], r[1], 0, q[3]]; }), true); ink(ctx, fill, line, lw); }
  function stroke(ctx, P, pts, line, lw) { ctx.beginPath(); curve(ctx, pts.map((q) => { const r = P(q[0], q[1], q[2] || 0); return [r[0], r[1], 0, q[3]]; }), false); ink(ctx, null, line, lw); }
  // band of varying width along a centre line. width: number | array | (k 0..1) => half-width
  function ribbonPts(pts, width) {
    const n = pts.length, L = [], R = [];
    const wf = typeof width === 'function' ? width : Array.isArray(width) ? (k) => { const f = k * (width.length - 1), i = min(width.length - 2, Math.floor(f)); return lerp(width[i], width[i + 1], f - i); } : () => width;
    for (let i = 0; i < n; i++) {
      const a = pts[max(0, i - 1)], b = pts[min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = hypot(dx, dy) || 1, w = wf(i / (n - 1));
      L.push([pts[i][0] + (dy / d) * w, pts[i][1] - (dx / d) * w]); R.push([pts[i][0] - (dy / d) * w, pts[i][1] + (dx / d) * w]);
    }
    return { L, R };
  }
  // cap: '' flat ends, 'a' round start, 'b' round end, 'ab' both
  function ribbon(ctx, pts, width, fill, line, lw, cap) {
    const { L, R } = ribbonPts(pts, width), n = L.length; R.reverse(); cap = cap || '';
    const arc = (p, q) => { const a = Math.atan2(p[1] - q[1], p[0] - q[0]); ctx.arc((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, hypot(p[0] - q[0], p[1] - q[1]) / 2, a, a + PI, false); };
    ctx.beginPath(); curve(ctx, L, false); if (cap.includes('b')) arc(L[n - 1], R[0]); curve(ctx, R, false, true); if (cap.includes('a')) arc(R[n - 1], L[0]); ctx.closePath(); ink(ctx, fill, line, lw);
  }
  // resample a joint chain (e.g. shoulder, elbow, wrist) with a rounded bend
  function bend(a, b, c, n = 14, r = 0.28) {
    const p1 = lerpP(b, a, r), p2 = lerpP(b, c, r), out = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      if (k < 0.36) out.push(lerpP(a, p1, k / 0.36));
      else if (k > 0.64) out.push(lerpP(p2, c, (k - 0.64) / 0.36));
      else { const u = (k - 0.36) / 0.28; out.push(lerpP(lerpP(p1, b, u), lerpP(b, p2, u), u)); }
    }
    return out;
  }
  // arm or leg: half-widths at top, joint, end
  function limb(ctx, j, w, fill, line, lw, cap) { ribbon(ctx, bend(j[0], j[1], j[2]), w, fill, line, lw, cap === undefined ? 'ab' : cap); }
  // part of a limb, from fraction k0 to k1 (sleeves, stockings, gloves)
  function limbPart(ctx, j, k0, k1, w, fill, line, lw, cap) {
    const all = bend(j[0], j[1], j[2], 28), pts = [];
    for (let i = 0; i <= 12; i++) { const f = lerp(k0, k1, i / 12) * 28, a = min(27, Math.floor(f)); pts.push(lerpP(all[a], all[a + 1], f - a)); }
    ribbon(ctx, pts, w, fill, line, lw, cap === undefined ? (k0 <= 0 ? 'a' : '') : cap); return pts;
  }
  const lin = (ctx, x0, y0, x1, y1, stops) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s))); return g; };
  const rad = (ctx, x, y, r, stops) => { const g = ctx.createRadialGradient(x, y, 0, x, y, max(0.1, r)); stops.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s))); return g; };

  // ---------------------------------------------------------------- physics
  // Chain that lags behind a rest shape. Call update(restPoints, S) once per frame; restPoints[0] is pinned.
  class Chain {
    constructor(o) { this.o = { stiff: 0.09, tip: 0.35, damp: 0.9, grav: 0.10, wind: 1, lift: 0.55, seed: Math.random() * 9, ...o }; this.p = null; }
    update(rest, S) {
      const o = this.o, n = rest.length;
      if (!this.p || this.p.length !== n || S.reset) { this.p = rest.map((r) => [r[0], r[1]]); this.v = rest.map(() => [0, 0]); }
      const p = this.p, v = this.v, steps = S.steps;
      for (let s = 0; s < steps; s++) {
        p[0][0] = rest[0][0]; p[0][1] = rest[0][1];
        for (let i = 1; i < n; i++) {
          const k = i / (n - 1), st = o.stiff * lerp(1, o.tip, k);
          v[i][0] += (rest[i][0] + (p[0][0] - rest[0][0]) - p[i][0]) * st + S.gx * o.grav * k + noise(S.t * 1.7, o.seed + i * 0.13) * 0.035 * o.wind * k - (S.dx / steps) * 0.4 * o.wind * k;
          v[i][1] += (rest[i][1] - p[i][1]) * st + (S.gy - 1) * o.grav * k - (S.dy / steps) * 0.4 * o.lift * k;
          v[i][0] *= o.damp; v[i][1] *= o.damp;
          p[i][0] += v[i][0]; p[i][1] += v[i][1];
        }
        for (let i = 1; i < n; i++) { // keep segment lengths
          const L = hypot(rest[i][0] - rest[i - 1][0], rest[i][1] - rest[i - 1][1]) || 0.01, dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], d = hypot(dx, dy) || 0.01, m = clamp(d, L * 0.92, L * 1.06) / d;
          p[i][0] = p[i - 1][0] + dx * m; p[i][1] = p[i - 1][1] + dy * m;
        }
      }
      return p;
    }
  }
  // Skirt / dress / coat tails hanging from the hips; follows the legs (walk, sit, kneel) and swings.
  class Skirt {
    constructor(o) { this.o = { len: 80, top: 24, hem: 52, topY: 0, depth: 0.6, lap: 13, cols: 9, rows: 5, stiff: 0.12, tip: 0.5, damp: 0.86, from: -1, to: 1, ...o }; this.ch = Array.from({ length: this.o.cols }, (_, i) => new Chain({ stiff: this.o.stiff, tip: this.o.tip, damp: this.o.damp, seed: i * 0.21, wind: 0.7, lift: 0.12 })); }
    // returns grid[col][row] of points; col 0 = screen-left edge, last = screen-right edge
    update(rig, S) {
      const o = this.o, grid = [];
      for (let c = 0; c < o.cols; c++) {
        const th = lerp(o.from, o.to, c / (o.cols - 1)) * PI / 2, sx = sin(th), cz = cos(th), wR = (sx + 1) / 2, rest = [];
        for (let r = 0; r < o.rows; r++) {
          const k = r / (o.rows - 1), d = o.topY + k * o.len, rx = lerp(o.top, o.hem, Math.pow(k, 0.85));
          const a = rig.legAt('L', max(0, d)), b = rig.legAt('R', max(0, d));
          const mx = lerp(a.p[0], b.p[0], wR), my = lerp(a.p[1], b.p[1], wR), mz = lerp(a.p[2], b.p[2], wR);
          const nY = lerp(a.n[1], b.n[1], wR), nZ = lerp(a.n[2], b.n[2], wR), nX = lerp(a.n[0], b.n[0], wR);
          const spread = rx - abs(a.p[0] - b.p[0]) * 0.25, up = clamp(-nY, 0, 1), dep = lerp(rx * o.depth, o.lap, ease(up)) * cz;
          const q = [mx * (1 - abs(sx) * 0.15) + sx * max(rx * 0.7, spread) + nX * dep, my + nY * dep + min(0, d), mz + nZ * dep];
          rest.push(rig.proj(q));
        }
        grid.push(this.ch[c].update(rest, S).map((q) => q));
      }
      return (this.grid = grid);
    }
    // path of the outline: left edge, hem, right edge
    path(ctx, wave) {
      const g = this.grid, C = g.length, R = g[0].length, hem = [];
      for (let c = 0; c < C; c++) { hem.push(g[c][R - 1]); if (wave && c < C - 1) { const m = lerpP(g[c][R - 1], g[c + 1][R - 1], 0.5); hem.push([m[0], m[1] + wave]); } }
      ctx.beginPath(); curve(ctx, g[0], false); curve(ctx, hem, false, true); curve(ctx, g[C - 1].slice().reverse(), false, true); ctx.closePath();
    }
  }

  // ---------------------------------------------------------------- parameters
  // Arms: a = raise sideways (0 down, PI/2 out, PI up), f = swing forward. ea/ef = the same for the forearm (absolute, negative ea = across the body).
  // Legs: f = thigh forward, a = outward, k = knee bend. L / R = left / right side OF THE SCREEN.
  const REST = {
    yaw: 0, pitch: 0, roll: 0, bodyYaw: 0, lean: 0, bodyPitch: 0, sway: 0, rise: 0,
    eyeL: 1, eyeR: 1, smileEye: 0, wide: 0, lookX: 0, lookY: 0, brow: 0, browForm: 0, mouth: 0, form: 0.35, blush: 0.25,
    La: 0.16, Lf: 0.05, Lea: 0.08, Lef: 0.22, Ra: 0.16, Rf: 0.05, Rea: 0.08, Ref: 0.22,
    LLf: 0, LLa: 0.03, LLk: 0, RLf: 0, RLa: 0.03, RLk: 0, sit: 0, air: 0,
  };
  const SPR = { face: [24, 1], lid: [60, 1], head: [9.5, 0.72], body: [8.5, 0.78], arm: [12.5, 0.7], leg: [15, 0.85], look: [26, 0.95], mouth: [38, 1], pose: [9, 1] };
  const GROUP = (k) => (/^(yaw|pitch|roll)$/.test(k) ? 'head' : /^eye[LR]$/.test(k) ? 'lid' : /^look/.test(k) ? 'look' : k === 'mouth' ? 'mouth' : /^(smileEye|wide|brow|browForm|form|blush)$/.test(k) ? 'face' : /^[LR]L[fak]$/.test(k) ? 'leg' : /^[LR]/.test(k) ? 'arm' : /^(sit|air)$/.test(k) ? 'pose' : 'body');
  const KEYS = Object.keys(REST), KG = Object.fromEntries(KEYS.map((k) => [k, GROUP(k)]));

  const DIMS = { headUp: 50, headW: 47, headH: 52, neckY: -334, shoulderY: -322, shoulderW: 32, hipY: -208, hipW: 14, thigh: 96, shin: 96, ankle: 16, kneeR: 12, upperArm: 58, foreArm: 53, seat: 16, maxHeadYaw: 0.4, maxBodyYaw: 0.34 };

  // ---------------------------------------------------------------- skeleton
  function solve(D, q) {
    const lim = (v, m) => m * Math.tanh(v / m);
    const by = q.bodyYaw, cy = cos(by), sy = sin(by), byT = lim(by, D.maxBodyYaw), cT = cos(byT), sT = sin(byT);
    const Ry = (v) => [v[0] * cy + v[2] * sy, v[1], -v[0] * sy + v[2] * cy];          // limbs: full direction
    const RyT = (v) => [v[0] * cT + v[2] * sT, v[1], -v[0] * sT + v[2] * cT];       // painted torso: limited turn
    const proj = (v) => [v[0], v[1] + v[2] * CAM, v[2]];
    const standLen = D.thigh + D.shin + D.ankle;
    const leg = (s, S) => {
      const f = q[S + 'Lf'], a = q[S + 'La'] * s, k = q[S + 'Lk'], g = f - k;
      const hip = [s * D.hipW, 0, 0], d1 = [sin(a), cos(a) * cos(f), sin(f)], d2 = [sin(a) * 0.5, cos(g), sin(g)];
      const knee = hip.map((h, i) => h + d1[i] * D.thigh), ankle = knee.map((h, i) => h + d2[i] * D.shin);
      return { s, f, g, hip, knee, ankle, d1, d2 };
    };
    const lg = { L: leg(-1, 'L'), R: leg(1, 'R') };
    const hs = [lg.L.ankle[1] + D.ankle, lg.R.ankle[1] + D.ankle, lg.L.knee[1] + D.kneeR, lg.R.knee[1] + D.kneeR], hm = max(...hs), low = hm + 3 * Math.log(hs.reduce((a, h) => a + Math.exp((h - hm) / 3), 0)) - 2; // smooth maximum: no jerk when the weight moves to the other foot or a knee
    let py = lerp(-low, -D.seat, clamp(q.sit, 0, 1)); py = lerp(py, -standLen, clamp(q.air, 0, 1)) - q.rise;
    const px = q.sway;
    const W = (v) => { const r = Ry(v); return [r[0] + px, r[1] + py, r[2]]; };
    const legs = {}, legs3 = {};
    for (const S of ['L', 'R']) {
      const l = lg[S], h = W(l.hip), k = W(l.knee), a = W(l.ankle);
      const kneel = ease((-l.g - 0.95) / 0.45), pointed = clamp(q.sit * 0.3 + q.air * 0.8 + kneel * 1.3, 0, 1.3), fa = l.g + PI / 2 - 0.12 - pointed * 0.85, fd = Ry([l.s * 0.18, cos(fa), sin(fa)]), fl = D.ankle * 1.35, hl = Ry([0, cos(l.g) * D.ankle * 0.6, sin(l.g) * D.ankle * 0.6]);
      const toe = [a[0] + hl[0] + fd[0] * fl, a[1] + hl[1] + fd[1] * fl, a[2] + hl[2] + fd[2] * fl];
      legs3[S] = { h, k, a, n1: Ry([0, -sin(l.f), cos(l.f)]), n2: Ry([0, -sin(l.g), cos(l.g)]) };
      legs[S] = { hip: proj(h), knee: proj(k), ankle: proj(a), toe: proj(toe), kneel, z: k[2] + a[2], j: [proj(h), proj(k), proj(a)] };
    }
    // point (3D) on the leg axis at distance d below the hip, with the outward-front normal
    const legAt = (S, d) => {
      const l = legs3[S], b = 14, t = clamp((d - D.thigh + b) / (2 * b), 0, 1);
      const p = d <= D.thigh ? l.h.map((x, i) => lerp(x, l.k[i], d / D.thigh)) : l.k.map((x, i) => lerp(x, l.a[i], (d - D.thigh) / D.shin));
      return { p, n: l.n1.map((x, i) => lerp(x, l.n2[i], ease(t))) };
    };
    // torso: y is the standing height (negative), hips at D.hipY
    const tl = D.hipY - D.neckY;
    const body3 = (x, y, z) => {
      const h = D.hipY - y, k = clamp(h / tl, 0, 1.3), an = q.lean * k, r = RyT([x, 0, z || 0]), pp = q.bodyPitch * k;
      const cx = h * sin(an * 0.55), cyy = -h * cos(an * 0.55) * cos(pp * 0.55);
      return [px + cx + r[0] * cos(an), py + cyy + r[0] * sin(an) - r[2] * sin(pp), r[2] * cos(pp) + h * sin(pp * 0.55)];
    };
    const body = (x, y, z) => proj(body3(x, y, z));
    const dir = (s, a, f) => { const v = Ry([s * sin(a) * cos(f), cos(a) * cos(f), sin(f)]), n = q.lean * 0.8; return [v[0] * cos(n) - v[1] * sin(n) * -1 * 0, v[1], v[2]].map((x, i) => (i === 0 ? v[0] * cos(n) + -v[1] * sin(n) : i === 1 ? v[1] * cos(n) + v[0] * sin(n) : v[2])); };
    const arms = {};
    for (const S of ['L', 'R']) {
      const s = S === 'L' ? -1 : 1, shr = max(0, q[S + 'a'] - 1.1) * 5;
      const sh = body3(s * D.shoulderW, D.shoulderY - shr, 0), d1 = dir(s, q[S + 'a'], q[S + 'f']), d2 = dir(s, q[S + 'ea'], q[S + 'ef']);
      const el = sh.map((x, i) => x + d1[i] * D.upperArm), wr = el.map((x, i) => x + d2[i] * D.foreArm);
      const a = proj(sh), b = proj(el), c = proj(wr);
      arms[S] = { s, shoulder: a, elbow: b, wrist: c, j: [a, b, c], ang: Math.atan2(c[1] - b[1], c[0] - b[0]), front: wr[2] > 6, z: wr[2] };
    }
    // head
    const nk = body3(0, D.neckY, 0), hy = lim(q.yaw + byT, D.maxHeadYaw), hp = q.pitch, hr = q.roll + q.lean * 0.6;
    const cY = cos(hy), sY = sin(hy), cP = cos(hp), sP = sin(hp), cR = cos(hr), sR = sin(hr);
    const rotH = (x, y, z) => { const x1 = x * cY + z * sY, z1 = -x * sY + z * cY, y2 = y * cP + z1 * sP, z2 = -y * sP + z1 * cP; return [x1 * cR - y2 * sR, x1 * sR + y2 * cR, z2]; };
    const nk2 = proj(nk), up = [sin(hr) * D.headUp + sin(hy) * 4, -cos(hr) * D.headUp + abs(sP) * 3];
    const hc = [nk2[0] + up[0], nk2[1] + up[1]];
    const head = (x, y, z) => { const r = rotH(x, y, z || 0); return [hc[0] + r[0], hc[1] + r[1], r[2]]; };
    // points on the face surface (x, y from the head centre); z comes from the head's curvature
    const faceZ = (x, y) => { const v = 1 - (x / (D.headW * 1.08)) ** 2 - ((y - 4) / (D.headH * 1.35)) ** 2 * 0.55; return D.headW * (D.faceDepth || 0.5) * Math.sqrt(max(0.02, v)); };
    const face = (x, y, dz) => head(x, y, faceZ(x, y) + (dz || 0));
    // depth on a shell s times larger than the face (front hair, hats): it turns together with the face under it
    const shellZ = (x, y, s) => s * faceZ(x / s, 4 + (y - 4) / s);
    return { D, q, proj, body, body3, head, face, faceZ, shellZ, bodyYaw: byT, headC: hc, neck: nk2, headYaw: hy, arms, legs, legAt, pelvis: proj([px, py, 0]), py };
  }

  // ---------------------------------------------------------------- ready-made face parts and hands (all optional)
  // eye: o = {x, y, w, h, lash, iris:[top, mid, bottom], pupil, white, whiteShade, lashW, tilt, flick, crease, lowerLash, irisR, shine}
  function eye(ctx, rig, s, o) {
    const q = rig.q, F = rig.face, open0 = s < 0 ? q.eyeL : q.eyeR, sm = clamp(q.smileEye, 0, 1);
    const op = clamp(open0, 0, 1.15) * (1 - sm) * (o.maxOpen || 1), w = o.w, h = o.h, cx = s * o.x, cy = o.y, tl = (o.tilt || 0) * s;
    const shut = 1 - clamp(op * 1.25, 0, 1), base = h * (0.42 - sm * 0.62) * 1; // y of the closed line's middle
    const up = [], lo = [], n = 10;
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * 2 - 1, inner = u * -s; // inner = +1 at the nose side
      const topY = -h * Math.pow(max(0, 1 - abs(u) ** 2.5), 0.62) * (1 - inner * 0.06), loY = h * 0.86 * Math.pow(max(0, 1 - abs(u) ** 2.8), 0.6);
      const endY = h * 0.12 - inner * -h * 0.06, closed = lerp(endY, base, 1 - u * u) + h * 0.1;
      up.push([cx + u * w, cy + lerp(closed, topY + endY * 0.4, clamp(op, 0, 1.15)) + u * w * tl, u]);
      lo.push([cx + u * w * 0.95, cy + lerp(closed, loY, clamp(op * 1.1, 0, 1)) + u * w * tl, u]);
    }
    const P = (p, dz) => { const r = F(p[0], p[1], dz); return [r[0], r[1]]; };
    const U = up.map((p) => P(p)), Lo = lo.map((p) => P(p));
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (op > 0.1) {
      ctx.save(); ctx.beginPath(); curve(ctx, U, false); curve(ctx, Lo.slice().reverse(), false, true); ctx.closePath();
      const a = P([cx, cy - h]), b = P([cx, cy + h]);
      ctx.fillStyle = lin(ctx, a[0], a[1], b[0], b[1], [[0, o.whiteShade || '#d5d3e6'], [0.45, o.white || '#ffffff'], [1, o.white || '#ffffff']]); ctx.fill(); ctx.clip();
      const wd = clamp(q.wide, 0, 1), ir = (o.irisR || 0.72) * w * (1 - wd * 0.22), ih = h * 0.92 * (1 - wd * 0.2);
      const c = P([cx + clamp(q.lookX, -1, 1) * w * 0.3 - s * w * 0.04, cy + clamp(q.lookY, -1, 1) * h * 0.24 + h * 0.02]);
      const sq = max(0.45, cos(rig.headYaw)), rt = q.roll + q.lean * 0.6;
      ctx.translate(c[0], c[1]); ctx.rotate(rt); ctx.scale(sq, 1);
      ctx.beginPath(); ctx.ellipse(0, 0, ir, ih, 0, 0, TAU); ctx.fillStyle = o.ring || o.lash; ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 0, ir - 1, ih - 1.1, 0, 0, TAU); ctx.fillStyle = lin(ctx, 0, -ih, 0, ih, o.iris); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, ih * 0.52, ir * 0.62, ih * 0.36, 0, 0, TAU); ctx.fillStyle = o.glow || 'rgba(255,255,255,.28)'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, ih * 0.02, ir * 0.42 * (1 - wd * 0.3), ih * 0.45 * (1 - wd * 0.3), 0, 0, TAU); ctx.fillStyle = o.pupil || o.lash; ctx.fill();
      const j = sin((rig.t || 0) * 7) * 0.15 * (o.sparkle || 0);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(-ir * 0.34, -ih * 0.42 + j, ir * 0.34, ih * 0.27, -0.3, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(ir * 0.36, ih * 0.38 - j, ir * 0.17, ih * 0.13, 0, 0, TAU); ctx.fill();
      ctx.restore();
      // shadow the lid throws on the eyeball is in the white gradient; lower lash line
      ctx.strokeStyle = o.lash; ctx.globalAlpha = 0.55; ctx.lineWidth = 0.9; ctx.beginPath(); curve(ctx, s > 0 ? Lo.slice(5) : Lo.slice(0, 6), false); ctx.stroke(); ctx.globalAlpha = 1;
    }
    // upper lash: a tapered band, thicker outside, with a flick
    const flick = o.flick === undefined ? 1 : o.flick, lw = o.lashW || 3, outer = s > 0 ? U[n] : U[0], pts = (s > 0 ? U.slice() : U.slice().reverse());
    const fl = P([cx + s * (w + 3.4 * flick), cy + up[s > 0 ? n : 0][1] - cy - 2.6 * flick * (1 - sm * 1.6) * (op > 0.1 ? 1 : -0.4)]); pts.push(fl);
    ribbon(ctx, pts, (k) => lw * 0.5 * (0.28 + 0.9 * Math.sin(PI * clamp(k * 0.86, 0, 1)) ** 0.7) * (k > 0.97 ? 0.15 : 1), o.lash);
    for (const e of o.lashes || []) { const i = s > 0 ? Math.round(n * e) : Math.round(n * (1 - e)), p = up[i], a = P(p), b = P([p[0] + s * 3.2, p[1] - 3 * (op > 0.3 ? 1 : -0.6)]); ctx.strokeStyle = o.lash; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    if (o.crease && sm < 0.5) { ctx.strokeStyle = o.creaseColor || o.lash; ctx.globalAlpha = 0.5; ctx.lineWidth = 0.9; ctx.beginPath(); curve(ctx, up.slice(2, 9).map((p) => P([p[0], p[1] - 3.2 - (1 - shut) * 0.8])), false); ctx.stroke(); }
    ctx.restore(); return outer;
  }
  // brow: o = {x, y, w, thick, color, arch, tilt}
  function brow(ctx, rig, s, o) {
    const q = rig.q, y = o.y - q.brow * 5, tilt = (o.tilt || 0) + q.browForm * 0.38; // browForm > 0 stern, < 0 worried
    const pts = [-1, -0.4, 0.25, 1].map((u) => { const inner = -u, r = rig.face(s * (o.x + u * o.w), y + inner * tilt * o.w * 0.62 - (1 - u * u) * (o.arch === undefined ? 2.4 : o.arch)); return [r[0], r[1]]; });
    ribbon(ctx, pts, (k) => (o.thick || 1.5) * (1 - k * 0.72), o.color);
  }
  // mouth: o = {x, y, w, line, inside, tongue, teeth, lip}; q.mouth opens it, q.form -1..1 sad..smile
  function mouth(ctx, rig, o) {
    const q = rig.q, op = clamp(q.mouth, 0, 1), fm = clamp(q.form, -1, 1), w = o.w * (1 + fm * 0.16 - op * 0.16), y = o.y, x = o.x || 0, F = (a, b) => { const r = rig.face(x + a, y + b, 0.5); return [r[0], r[1]]; };
    const co = -fm * 2.4, hgt = op * (o.open || 9);
    ctx.save(); ctx.lineCap = 'round';
    const top = [[-w, co], [-w * 0.45, fm * 0.7 - op * 0.8], [0, fm * 1.1 + (o.cat || 0) * -1.8 - op * 0.5], [w * 0.45, fm * 0.7 - op * 0.8], [w, co]];
    if (op > 0.06) {
      const bot = [[w, co], [w * 0.72, hgt * 0.72 + 0.5], [0, hgt + 1.5], [-w * 0.72, hgt * 0.72 + 0.5], [-w, co]];
      const outline = () => { ctx.beginPath(); curve(ctx, top.map((p) => F(...p)), false); curve(ctx, bot.map((p) => F(...p)), false, true); ctx.closePath(); }; outline();
      ctx.save(); ctx.fillStyle = o.inside || '#8d2f3f'; ctx.fill(); ctx.clip();
      const tg = F(0, hgt * 1.05 + 1.5); ctx.beginPath(); ctx.ellipse(tg[0], tg[1], w * 0.62, hgt * 0.5, 0, 0, TAU); ctx.fillStyle = o.tongue || '#ee7f86'; ctx.fill();
      if (op > 0.3) { ctx.beginPath(); curve(ctx, [F(-w * 0.8, -3), F(0, -4), F(w * 0.8, -3), F(w * 0.62, 1.4), F(0, 2.6), F(-w * 0.62, 1.4)], true); ctx.fillStyle = o.teeth || '#fffaf5'; ctx.fill(); }
      ctx.restore(); outline(); ctx.strokeStyle = o.line; ctx.lineWidth = o.lw || 1.3; ctx.lineJoin = 'round'; ctx.stroke();
    } else { ctx.strokeStyle = o.line; ctx.lineWidth = (o.lw || 1.3) + 0.3; ctx.beginPath(); curve(ctx, top.map((p) => F(...p)), false); ctx.stroke(); }
    if (o.lip) { const r = F(0, hgt + 3.4); ctx.strokeStyle = o.lip; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(r[0] - w * 0.3, r[1]); ctx.quadraticCurveTo(r[0], r[1] + 1.2, r[0] + w * 0.3, r[1]); ctx.stroke(); }
    ctx.restore();
  }
  function blush(ctx, rig, o) {
    const a = clamp(rig.q.blush, 0, 1); if (a < 0.02) return;
    for (const s of [-1, 1]) {
      const c = rig.face(s * o.x, o.y), r = o.r || 10, sq = max(0.35, cos(rig.headYaw - s * -0.35));
      ctx.save(); ctx.globalAlpha = a; ctx.translate(c[0], c[1]); ctx.rotate(rig.q.roll); ctx.scale(sq, 0.6); ctx.fillStyle = rad(ctx, 0, 0, r, [o.color, o.color.replace(/[\d.]+\)$/, '0)')]); ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      if (o.lines && a > 0.5) { ctx.globalAlpha = (a - 0.5) * 1.6; ctx.strokeStyle = o.lines; ctx.lineWidth = 1; for (const i of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(i * 4 + 1.4, -4); ctx.lineTo(i * 4 - 1.4, 4); ctx.stroke(); } }
      ctx.restore();
    }
  }
  // hand at the end of an arm. kind: relax | open | fist | point | peace | hold. o = {skin, line, size, flip, ang}
  const HANDS = { // fingers as [root along palm, spread angle, length] (thumb first)
    relax: [[2, 0.75, 6], [8, 0.1, 9.5], [8.5, 0, 10], [8, -0.12, 9], [7, -0.25, 7.5]],
    open: [[2, 1.05, 8.5], [8, 0.42, 11], [9, 0.12, 12], [8.5, -0.17, 11], [7, -0.48, 9]],
    fist: [[3, 0.75, 5], [6, 0.18, 4], [6.5, 0, 4], [6, -0.15, 4], [5.5, -0.3, 3.5]],
    point: [[3, 0.75, 5], [8, 0.1, 12.5], [6.5, 0, 4], [6, -0.15, 4], [5.5, -0.3, 3.5]],
    peace: [[3, 0.75, 4], [8, 0.27, 12], [8.5, -0.14, 12.5], [6, -0.2, 3.5], [5.5, -0.35, 3.5]],
    hold: [[3, 0.85, 7], [7, 0.3, 7], [7.5, 0.12, 7], [7, -0.05, 6.5], [6, -0.2, 6]],
  };
  function hand(ctx, arm, kind, o) {
    const z = o.size || 1, s = arm.s * (o.flip ? -1 : 1), K = Array.isArray(kind) ? kind : (HANDS[kind] || HANDS.relax).flat(), H = [0, 1, 2, 3, 4].map((i) => K.slice(i * 3, i * 3 + 3));
    ctx.save(); ctx.translate(arm.wrist[0], arm.wrist[1]); ctx.rotate((o.ang === undefined ? arm.ang : o.ang)); ctx.scale(z, z * s * -1); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const draw = (col, grow) => {
      ctx.strokeStyle = ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(4.5, 0, 6.6 + grow, 5.4 + grow, 0, 0, TAU); ctx.fill();
      H.forEach((f, i) => { const y0 = i === 0 ? -3 : -3 + (i - 1) * 2.15, a = -f[1], x0 = i === 0 ? f[0] : min(f[0], 7); ctx.lineWidth = (i === 0 ? 3.4 : 2.9) + grow * 2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + cos(a) * f[2], y0 + sin(a) * f[2]); ctx.stroke(); });
    };
    draw(o.line, 1.05); draw(o.skin, 0);
    ctx.strokeStyle = o.line; ctx.globalAlpha = 0.35; ctx.lineWidth = 0.7;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(7.5, -3 + (i - 0.5) * 2.15); ctx.lineTo(10, -3 + (i - 0.5) * 2.15); ctx.stroke(); }
    ctx.restore();
  }

  // ---------------------------------------------------------------- base poses for the app's states
  function arm(g, S, a, f, ea, ef) { g[S + 'a'] = a; g[S + 'f'] = f; g[S + 'ea'] = ea; g[S + 'ef'] = ef; }
  function leg(g, S, f, k, a) { g[S + 'Lf'] = f; g[S + 'Lk'] = k; if (a !== undefined) g[S + 'La'] = a; }
  function basePose(g, I, A) {
    if (I.still) return; // exact rest pose, for comparing with the design picture
    const t = A.t, st = I.st, T = I.stT, sitting = I.support && !['drag', 'fall', 'walk'].includes(st);
    // alive: weight shift, small head drift, breathing is separate (rig.breath)
    const w = noise(t * 0.5, 3);
    g.sway += w * 3.2; g.lean += -w * 0.03; g.roll += noise(t * 0.7, 1) * 0.045; g.yaw += noise(t * 0.45, 2) * 0.08; g.pitch += noise(t * 0.6, 5) * 0.03;
    for (const S of ['L', 'R']) { const s = S === 'L' ? 1 : 2; g[S + 'a'] += noise(t * 0.8, s) * 0.03; g[S + 'ea'] += noise(t * 0.8, s + 0.3) * 0.05; }
    if (w > 0.15) { g.LLk = 0.12; g.LLf = 0.06; } if (w < -0.15) { g.RLk = 0.12; g.RLf = 0.06; }
    if (sitting) {
      g.sit = 1; const sw = sin(t * 2.1) * 0.16, sw2 = sin(t * 2.1 + 1.9) * 0.16;
      leg(g, 'L', 1.32, 1.3 + sw, 0.05); leg(g, 'R', 1.32, 1.3 + sw2, 0.05); arm(g, 'L', 0.34, -0.12, 0.12, 0.2); arm(g, 'R', 0.34, -0.12, 0.12, 0.2); g.sway *= 0.3;
    }
    if (I.look) { g.yaw += I.lookX * 0.27; g.pitch += I.lookY * 0.19; g.bodyYaw += I.lookX * 0.13; g.lookX = I.lookX; g.lookY = I.lookY; g.roll += I.lookX * 0.03; }
    else { g.lookX = noise(t * 0.4, 8) * 0.35; g.lookY = noise(t * 0.35, 9) * 0.15; }
    const M = A.model.motions || {};
    if (st === 'walk') { // legs swing in the walking direction
      const ph = I.walkPhase * 0.62, d = I.facing; g.bodyYaw = 0.85 * d; g.yaw = -0.12 * d; g.lookX = 0.4 * d; g.sway = 0;
      for (const [S, o] of [['L', 0], ['R', PI]]) { const s = sin(ph + o), c = cos(ph + o); leg(g, S, s * 0.34 + 0.06, max(0, c) * 0.72 + 0.08, 0); const O = S === 'L' ? 'R' : 'L'; arm(g, O, 0.12, s * 0.5, 0.08, s * 0.5 + 0.3); }
      g.rise = abs(cos(ph)) * 1.5; g.lean = 0.03 * d; g.roll = sin(ph) * 0.03;
    } else if (st === 'sleep') {
      if (!sitting) { leg(g, 'L', 1.38, 2.85, 0.06); leg(g, 'R', 1.38, 2.85, 0.06); arm(g, 'L', 0.12, 0.35, -0.42, 0.75); arm(g, 'R', 0.12, 0.35, -0.42, 0.75); }
      const b = sin(t * 1.25); g.roll = 0.2 + b * 0.025; g.pitch = 0.3 + b * 0.035; g.yaw = 0.12; g.bodyPitch = 0.1 + b * 0.02; g.eyeL = g.eyeR = 0; g.form = 0.25; g.blush = 0.45; g.sway = 0;
    } else if (st === 'drag' || st === 'fall') {
      g.air = 1; const k = sin(t * 7), k2 = sin(t * 7 + 1.7), d = I.dragAng || 0;
      leg(g, 'L', 0.25 + k * 0.16, 0.6 + k2 * 0.2, 0.12 + d * 0.3); leg(g, 'R', 0.1 - k * 0.16, 0.45 - k2 * 0.2, 0.12 - d * 0.3);
      const hi = I.high ? 1 : 0.45; if (st === 'fall') { arm(g, 'L', 1.0 + 1.2 * hi + k * 0.25 * hi, 0.2, 1.1 + 1.4 * hi + k * 0.3 * hi, 0.2); arm(g, 'R', 1.0 + 1.2 * hi - k * 0.25 * hi, 0.2, 1.1 + 1.4 * hi - k * 0.3 * hi, 0.2); } else { arm(g, 'L', 1.0 + k * 0.18, 0.3, 1.5 + k * 0.3, 0.3); arm(g, 'R', 1.0 - k * 0.18, 0.3, 1.5 - k * 0.3, 0.3); }
      g.wide = 0.8; g.eyeL = g.eyeR = 1.1; g.brow = 0.8; g.browForm = -0.6; g.form = -0.3; g.mouth = max(g.mouth, 0.5); g.sway = 0;
    } else if (st === 'land') {
      const k = env(T, I.high ? 1.0 : 0.5, 0.05, 0.4) * (I.high ? 1.25 : 1); if (!sitting) { leg(g, 'L', 0.75 * k, 1.35 * k, 0.12); leg(g, 'R', 0.75 * k, 1.35 * k, 0.12); g.bodyPitch = 0.25 * k; } arm(g, 'L', 0.7, 0.1, 0.9, 0.1); arm(g, 'R', 0.7, 0.1, 0.9, 0.1); g.eyeL = g.eyeR = 0.2;
    } else if (st === 'pat') {
      const k = ease(T / 0.3); g.roll += sin(t * 5.2) * 0.09 * k; g.pitch += 0.12 * k; g.smileEye = k; g.blush = 0.9; g.form = 0.8; g.brow = 0.2;
      if (!sitting) { arm(g, 'L', 0.22, 0.45, -0.5, 1.0); arm(g, 'R', 0.22, 0.45, -0.5, 1.0); }
    } else if (st === 'wave' && !A.motion && !M.wave) {
      arm(g, 'R', 1.25, 0.25, 2.75 + sin(T * 13) * 0.33, 0.25); g.roll += 0.1; g.smileEye = 1; g.form = 0.9; g.hands.R = 'open';
    }
    if (I.talk > 0.02) { g.mouth = I.talk; g.pitch += sin(t * 6.1) * 0.02 * I.talk; }
  }

  // ---------------------------------------------------------------- actor
  class Actor {
    constructor(id) {
      this.id = id; this.model = models[id]; if (!this.model) throw new Error('unknown live model ' + id);
      this.D = { ...DIMS, ...(this.model.dims || {}) }; this.q = { ...REST, ...(this.model.rest || {}) }; this.v = Object.fromEntries(KEYS.map((k) => [k, 0]));
      this.t = 0; this.motion = null; this.mem = {}; this.first = true; this.hands = { L: 'relax', R: 'relax' }; this.acc = 0; this.tq = { ...this.q }; this.handQ = { L: HANDS.relax.flat(), R: HANDS.relax.flat() }; this.handW = { L: { relax: 1 }, R: { relax: 1 } }; this.propQ = {}; this.hang = 0; this.hangV = 0; this.front = { L: false, R: false };
      if (this.model.init) this.model.init(this.mem, Live);
    }
    play(name) { const m = (this.model.motions || {})[name]; if (!m) return false; this.motion = { name, m, t: 0 }; return true; }
    stop() { this.motion = null; }
    motionNames() { return Object.keys(this.model.motions || {}); }
    // I = {st, stT, support, look, lookX, lookY, talk, facing, walkPhase, blink (0/1), dragAng, dx, dy, asleep}
    update(dt, I) {
      this.t += dt; const A = this, q = this.q;
      const g = { ...REST, ...(this.model.rest || {}) }; g.hands = { L: 'relax', R: 'relax' }; g.prop = {};
      basePose(g, I, A);
      if (this.model.pose && !I.still) this.model.pose(g, I, this.t, A);           // personality on top of the shared poses
      if (this.motion) {
        const keep = I.support ? ['LLf', 'LLa', 'LLk', 'RLf', 'RLa', 'RLk', 'sit', 'rise', 'air'].map((k) => [k, g[k]]) : null; // sitting: a motion may not move the seat or legs
        this.motion.t += dt;
        if (this.motion.t >= this.motion.m.dur || ['drag', 'fall', 'walk', 'sleep'].includes(I.st)) this.motion = null;
        else this.motion.m.pose(g, this.motion.t, I, A);
        if (keep) for (const [k, v] of keep) g[k] = v;
        if (I.talk > 0.02) g.mouth = I.talk;
      }
      if (I.blink && I.st !== 'sleep') { g.eyeL = min(g.eyeL, 0); g.eyeR = min(g.eyeR, 0); }
      const steps = max(1, Math.round(dt * 120)), h = dt / steps, settling = I.st === 'sleep' || I.st === 'wake';
      this.slow = lerp(this.slow === undefined ? 1 : this.slow, settling ? 0.45 : 1, 1 - Math.exp(-dt * 5)); const slow = this.slow;
      for (const k of KEYS) {
        const grp = KG[k];
        if (this.first) { this.tq[k] = q[k] = g[k]; continue; }
        const [w0, z] = SPR[grp], soft = /face|lid|look|mouth/.test(grp), w = soft ? w0 : w0 * slow;
        if (soft) this.tq[k] = g[k]; else this.tq[k] += (g[k] - this.tq[k]) * (1 - Math.exp(-dt * 16 * slow)); // eased targets: no sudden starts
        for (let s = 0; s < steps; s++) { this.v[k] += ((this.tq[k] - q[k]) * w * w - 2 * z * w * this.v[k]) * h; q[k] += this.v[k] * h; }
        if (!Number.isFinite(q[k])) { q[k] = 0; this.v[k] = 0; this.bad = k; }
      }
      for (const S of ['L', 'R']) { const to = (HANDS[g.hands[S]] || HANDS.relax).flat(), h1 = this.handQ[S], kk = 1 - Math.exp(-dt * 13); for (let i = 0; i < to.length; i++) h1[i] += (to[i] - h1[i]) * kk; }
      for (const S of ['L', 'R']) { const W = this.handW[S], to = g.hands[S], kk = 1 - Math.exp(-dt * 30); W[to] = W[to] || 0; for (const n in W) { W[n] += ((n === to ? 1 : 0) - W[n]) * kk; if (W[n] < 0.004) W[n] = 0; } }
      this.hands = this.handQ; // fingers blend between hand shapes
      for (const k of new Set([...Object.keys(this.propQ), ...Object.keys(g.prop)])) { const v = this.propQ[k] || 0, to = g.prop[k] || 0; this.propQ[k] = abs(to - v) < 0.002 ? to : v + (to - v) * (1 - Math.exp(-dt * 9)); }
      this.prop = this.propQ; // prop amounts (0..1) fade in and out
      { const to = ['drag', 'fall'].includes(I.st) ? I.dragAng || 0 : 0, n = 4; for (let i = 0; i < n; i++) { this.hangV += ((to - this.hang) * 260 - this.hangV * 26) * dt / n; this.hang += this.hangV * dt / n; } }
      this.acc += dt; const st = min(4, Math.floor(this.acc * 60 + 1e-6)); this.acc = max(0, this.acc - st / 60);
      const an = this.hang;
      this.S = { t: this.t, steps: st, dx: clamp(I.dx || 0, -24, 24), dy: clamp(I.dy || 0, -14, 14), gx: sin(an) * 9, gy: cos(an), reset: this.first };
      if (st === 0) { this.pdx = (this.pdx || 0) + this.S.dx; this.pdy = (this.pdy || 0) + this.S.dy; } else { this.S.dx += this.pdx || 0; this.S.dy += this.pdy || 0; this.pdx = this.pdy = 0; }
      this.first = false; this.I = I;
    }
    draw(ctx) {
      ctx.save(); const H = this.model.height || 440; ctx.translate(0, -H); ctx.rotate(this.hang); ctx.translate(0, H); // swings from the top while carried
      const rig = solve(this.D, this.q); rig.t = this.t; rig.S = this.S; rig.hands = this.hands; rig.handW = this.handW; rig.prop = this.prop; rig.I = this.I; rig.mem = this.mem;
      for (const S of ['L', 'R']) { const z = rig.arms[S].z; if (z > 9) this.front[S] = true; else if (z < 3) this.front[S] = false; rig.arms[S].front = this.front[S]; }
      rig.breath = (sin(this.t * (this.I.st === 'sleep' ? 1.25 : 2.0)) + 1) / 2; rig.motion = this.motion && this.motion.name; rig.motionT = this.motion ? this.motion.t : 0;
      const an = this.model.draw(ctx, rig, Live) || {}; ctx.restore();
      const top = rig.head(0, -this.D.headH * 1.1, 0);
      const c = cos(this.hang), s = sin(this.hang), R = (p) => [p[0] * c - (p[1] + H) * s, p[0] * s + (p[1] + H) * c - H];
      return (this.anchors = { head: R(rig.headC), headR: this.D.headH * 1.05, top: R(top), special: R(an.special || top), rig });
    }
  }

  const models = {};
  const Live = {
    register(id, m) { models[id] = m; }, models, Actor, Chain, Skirt, solve,
    curve, ink, shape, stroke, ribbon, ribbonPts, bend, limb, limbPart, lin, rad, eye, brow, mouth, blush, hand,
    arm, leg, env, ease, lerp, lerpP, clamp, noise, HANDS, REST, DIMS, TAU,
  };
  window.Live = Live;
})();
