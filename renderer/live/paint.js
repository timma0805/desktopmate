// Painted face, hands and limbs built from texture layers (see mesh.js). Eye pictures are for the eye on the right side of the screen; the left one is mirrored.
(function () {
  const L = window.Live, { clamp, ease, lerp } = L, { sin, cos, PI, max, min } = Math;
  // small picture lying on the face: centre (x, y), width w, optional height h, rotation a, vertical scale about line y0
  function onFace(rig, name, x, y, w, o = {}) {
    const t = L.texSize(name); if (!t) return; const h = o.h || (w * t[1]) / t[0], c = cos(o.a || 0), s = sin(o.a || 0), n = o.n || 4, g = [];
    for (let j = 0; j <= n; j++) { const row = []; for (let i = 0; i <= n; i++) { const u = (i / n - 0.5) * w, v = (j / n - 0.5) * h * (o.sy === undefined ? 1 : o.sy), p = rig.face(x + u * c - v * s, y + u * s + v * c, o.dz || 0); row.push([p[0], p[1]]); } g.push(row); }
    L.mesh(name, g, o);
  }
  // mirror: true when the eye pictures show the eye on the left side of the screen (outer corner on the left)
  // o: { x, y, w, mirror, irisW, lookX, lookY, closedY, closedW, happyW, happyY, tilt, maxOpen, parts:{ white, lash, iris, closed, happy } }
  // The lid closes by squeezing the open eye towards the lower lid, then blends into the painted closed line.
  function paintedEye(rig, s, o) {
    const q = rig.q, N = { white: 'eyeWhite', lash: 'eyeLash', iris: 'iris', closed: 'eyeClosed', happy: 'eyeHappy', ...(o.parts || {}) }, size = L.texSize(N.lash); if (!size) return;
    const sm = clamp(q.smileEye, 0, 1), op = clamp((s < 0 ? q.eyeL : q.eyeR) * (o.maxOpen || 1), 0, 1.12) * (1 - ease(sm * 1.15)), h = o.h || (o.w * size[1]) / size[0], low = o.y + h * 0.34, flip = (s < 0) !== !!o.mirror, x = s * o.x, a = (o.tilt || 0) * s;
    const sy = max(0.12, op), cy = low + (o.y - low) * sy, vis = ease((op - 0.1) / 0.22), id = s < 0 ? 2 : 3;
    if (vis > 0) {
      onFace(rig, N.white, x, cy, o.w, { h, sy, a, flip, mask: id, alpha: vis });
      const wd = clamp(q.wide, 0, 1), iw = (o.irisW || o.w * 0.62) * (1 - wd * 0.16);
      onFace(rig, N.iris, x + clamp(q.lookX, -1.2, 1.2) * (o.lookX || o.w * 0.13), o.y + (o.irisY || 0) + clamp(q.lookY, -1.2, 1.2) * (o.lookY || h * 0.09), iw, { masked: id, alpha: vis, h: iw * (o.irisAspect || 1.12), sy: lerp(0.86, 1, clamp(op, 0, 1)) });
      onFace(rig, N.lash, x, cy, o.w, { h, sy, a, flip, alpha: vis });
    }
    const shut = 1 - vis, hp = ease((sm - 0.35) / 0.4);
    if (shut > 0) { onFace(rig, N.closed, x, o.closedY === undefined ? low - h * 0.06 : o.closedY, o.closedW || o.w * 0.94, { a, flip, alpha: min(1, shut * 1.6) * (1 - hp) }); onFace(rig, N.happy, x, o.happyY === undefined ? o.y + h * 0.05 : o.happyY, o.happyW || o.w * 0.94, { a, flip, alpha: min(1, shut * 1.6) * hp }); }
  }
  // o: { x, y, w }  q.brow lifts, q.browForm > 0 stern, < 0 worried
  function paintedBrow(rig, s, o) { const q = rig.q; onFace(rig, o.part || 'brow', s * (o.x - q.browForm * 0.8), o.y - q.brow * (o.lift || 4), o.w, { a: s * ((o.tilt || 0) - q.browForm * 0.26), flip: (s < 0) !== !!o.mirror, alpha: o.alpha }); }
  // o: { y, closedW, openW, oW, sadW, x }  pictures: mouthSmile, mouthOpen, mouthO, mouthSad
  function paintedMouth(rig, o) {
    const q = rig.q, m = clamp(q.mouth, 0, 1), x = o.x || 0, op = ease((m - 0.05) / 0.16), sad = ease(-q.form * 1.6 + 0.1), t = L.texSize('mouthOpen'), t2 = L.texSize('mouthO');
    if (op < 1) { onFace(rig, 'mouthSmile', x, o.y, o.closedW * (1 + clamp(q.form, 0, 1) * 0.12), { alpha: (1 - op) * (1 - sad) }); onFace(rig, 'mouthSad', x, o.y, o.sadW || o.closedW * 0.85, { alpha: (1 - op) * sad }); }
    if (op > 0) { const k = 0.35 + 0.65 * m, h = (o.openW * t[1]) / t[0], w2 = o.oW || o.openW * 0.6, h2 = (w2 * t2[1]) / t2[0]; onFace(rig, 'mouthOpen', x, o.y + (h * k) / 2 - h * 0.18, o.openW * (0.88 + 0.12 * m), { h, sy: k, alpha: op * (1 - sad) }); onFace(rig, 'mouthO', x, o.y + (h2 * k) / 2 - h2 * 0.2, w2, { h: h2, sy: k, alpha: op * sad }); }
  }
  // Head-sized picture (head, front hair) wrapped round the skull. r: { x, y (top), w, h, lift (stands off the skull), curve (0 flat .. 1 round), shell (>1 for hair wider than the face: about hair width / face width) }
  function headPatch(rig, name, r, o) { const t = L.texSize(name); if (!t) return; const w = r.w, h = r.h || (w * t[1]) / t[0]; L.patch(name, rig.head, { cols: 14, rows: 12, ...r, h, z: (u, v) => { const x = (r.x || 0) + (u * w) / 2, y = r.y + ((v + 1) / 2) * h; return (r.shell ? rig.shellZ(x, y, r.shell) : rig.faceZ(x, y)) * (r.curve === undefined ? 1 : r.curve) + (r.lift || 0); } }, o); }
  // Hand pictures: wrist at the top edge, fingers down, drawn for the arm on the right (o.mirror: this picture was drawn for the left arm).
  // names: { relax: 'hand', open: 'handOpen', ... }; a shape change blends quickly between pictures.
  const HAND = { relax: 'hand', open: 'handOpen', fist: 'handFist', point: 'handPoint', peace: 'handPeace', hold: 'handHold' };
  function paintedHand(rig, S, o) {
    const arm = rig.arms[S], W = rig.handW[S]; let best = 'relax', b = -1; for (const n in W) if (W[n] > b) { b = W[n]; best = n; }
    for (const n of Object.keys(W).sort((a, c) => (a === best) - (c === best))) { if (W[n] <= 0.01) continue; const part = L.hasTexture(HAND[n]) ? HAND[n] : 'hand', w = (o.widths && o.widths[n]) || o.w, flip = (S === 'L') !== !!(o.mirror && o.mirror.includes(n));
      L.sprite(part, arm.wrist, w, (o.ang === undefined ? arm.ang : o.ang) - PI / 2 + ((o.turn && o.turn[n]) || 0) * arm.s, { ax: o.ax || 0.5, ay: o.ay === undefined ? 0.07 : o.ay, flip, alpha: min(1, W[n] * 2) * (o.alpha === undefined ? 1 : o.alpha), tint: o.tint }); }
  }
  Object.assign(L, { onFace, paintedEye, paintedBrow, paintedMouth, paintedHand, headPatch });
})();
