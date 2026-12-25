// Reika: headline singer of a jazz lounge. Slow, controlled, graceful, amused.
// Painted layers (characters/reika/parts; the head is cut out of the design by characters/reika/source/prep_head.py, body and clothes are prepared by characters/reika/prep.py) bent over the skeleton; one small draw function per part.
// Numbers marked "ref" are pixels of her reference picture: U = units per ref pixel, X(x) / Y(y) = where a ref pixel lies in the figure (toe tips at y = +3).
(function () {
  const { sin, cos, max, min, PI, hypot, abs, tanh, sqrt, atan2, exp, log } = Math, L = Live, CAM = 0.26;
  const { ease, env, lerp, noise, clamp } = L, mid = L.lerpP;
  const U = 0.2204, X = (x) => (x - 680) * U, Y = (y) => (y - 2005) * U + 3;
  const D = { headUp: 24, headW: 17.5, headH: 32, neckY: -377.5, shoulderY: -357, shoulderW: 36, hipY: -249, hipW: 20, thigh: 90, shin: 105, ankle: 54, kneeR: 21, upperArm: 60, foreArm: 61, seat: 17, faceDepth: 0.6 };
  const DIM = { ...L.DIMS, ...D };                               // complete sizes, as the engine uses them (its turn limits included)
  // window: 0 -> 1 between a and a+i, back to 0 between b-o and b
  const win = (t, a, b, i, o) => ease((t - a) / i) * ease((b - t) / o);
  // move the targets towards o by k (0..1)
  const mix = (g, o, k) => { for (const n in o) g[n] = lerp(g[n] || 0, o[n], k); };
  const prop = (g, n, v) => { g.prop[n] = v; };
  const pmix = (g, n, v, k) => { g.prop[n] = lerp(g.prop[n] || 0, v, k); };
  const armTo = (g, S, a, f, ea, ef, k, bend) => { mix(g, { [S + 'a']: a, [S + 'f']: f, [S + 'ea']: ea, [S + 'ef']: ef }, k); pmix(g, 'b' + S, bend || 0, k); };
  const FLOOR = { LLf: 1.38, LLk: 2.86, LLa: 0.07, RLf: 1.38, RLk: 2.86, RLa: -0.28 }; // sits on the floor, knees to one side, boots to the other
  const seated = (I) => I.support && !['drag', 'fall', 'walk'].includes(I.st);
  // smooth curve through evenly spaced values, k 0..1
  const tab = (a, k) => { const f = clamp(k, 0, 1) * (a.length - 1), i = min(a.length - 2, Math.floor(f)), t = f - i, p = (j) => a[clamp(j, 0, a.length - 1)]; return 0.5 * (2 * p(i) + (p(i + 1) - p(i - 1)) * t + (2 * p(i - 1) - 5 * p(i) + 4 * p(i + 1) - p(i + 2)) * t * t + (3 * p(i) - p(i - 1) - 3 * p(i + 1) + p(i + 2)) * t * t * t); };
  // piecewise linear table
  const at = (xs, ys, x) => { let i = 0; while (i < xs.length - 2 && x > xs[i + 1]) i++; return lerp(ys[i], ys[i + 1], clamp((x - xs[i]) / (xs[i + 1] - xs[i]), 0, 1)); };

  // ================================================================ skeleton: her own legs (visible, in heels) and a slightly larger head on top of the engine's solution
  const HEAD = 1.12, CHIN = 23, ROLL0 = -0.1667;                 // head size, chin line, the tilt of the head in the reference picture
  const F0 = 0.709, FL = 61.4, STAND = 249, LAT = 0.75; // pitch and length of the foot in heels, hip height, how much the shin follows the thigh sideways
  const SIDE = 0.95;                                             // sitting on the floor: how far both lower legs lie to one side
  const STRIDE = 1.24;                                           // walking: her slow steps are wider than the parameters say (see gait)
  // props used: hipX (hips shifted sideways), hipT (hip line tilted), slant (both shins to one side, added to the slant of the seat), step (0..1 walking), tipL / tipR (heel lifted, foot on its toe)
  function refit(r, P) {
    const q = r.q, by = q.bodyYaw, cy = cos(by), sy = sin(by), Ry = (v) => [v[0] * cy + v[2] * sy, v[1], -v[0] * sy + v[2] * cy], proj = (v) => [v[0], v[1] + v[2] * CAM, v[2]];
    const air = clamp(q.air, 0, 1), sit = clamp(q.sit, 0, 1), step = clamp(P.step || 0, 0, 1) * (1 - ease((max(q.LLk, q.RLk) - 1.35) / 0.75)), /* the longer stride is for walking legs, not while she still kneels */ sc = lerp(1, STRIDE, step), slant = (P.slant || 0) + 0.3 * sit, lg = {};
    for (const S of ['L', 'R']) {
      const s = S === 'L' ? -1 : 1, G = GAIT[S], f = G.f0 * step + (q[S + 'Lf'] - G.f0 * step) * sc, k = max(0, G.k0 * step + (q[S + 'Lk'] - G.k0 * step) * sc), a = q[S + 'La'] * s, g = f - k, kneel = ease((-g - 0.85) / 0.5), sl = slant + SIDE * ease((-g - 0.3) / 1.15);
      const d1 = [sin(a), cos(a) * cos(f), sin(f)]; let d2 = [LAT * sin(a) + sin(sl), cos(g), sin(g)]; const n = hypot(...d2); d2 = d2.map((v) => v / n);
      const hip = [s * D.hipW + (P.hipX || 0), -s * (P.hipT || 0), 0], knee = hip.map((v, i) => v + d1[i] * D.thigh), ankle = knee.map((v, i) => v + d2[i] * D.shin);
      const m = g + 1.12, flat = 0.5 * (F0 + m - sqrt((F0 - m) ** 2 + 0.02)), pg = lerp(flat - 0.5 * clamp(P['tip' + S] || 0, 0, 1), g + 0.3, kneel); // pitch of the foot on the floor: flat while the ankle allows it, stretched back when she kneels
      lg[S] = { s, f, g, a, hip, knee, ankle, kneel, pg, sl, c: ankle[1] + FL * (cos(pg) + CAM * sin(pg)) - 3, ck: knee[1] + D.kneeR };
    }
    const hs = [lg.L.c, lg.R.c, lg.L.ck, lg.R.ck], hm = max(...hs), low = hm + 3 * log(hs.reduce((v, h) => v + exp((h - hm) / 3), 0)) - 0.8; // smooth maximum: what stands on the floor
    const py = lerp(lerp(-low, -D.seat, sit), -STAND, air) - q.rise, px = q.sway, W = (v) => { const p = Ry(v); return [p[0] + px, p[1] + py, p[2]]; }, legs = {}, l3 = {};
    for (const S of ['L', 'R']) {
      const l = lg[S], touch = ease(1.15 - (low - l.c) / 16) * (1 - air) * (1 - sit), ph = lerp(l.g + lerp(0.4, 0.3, l.kneel), l.pg, touch), out = l.s * (0.17 + 0.8 * max(0, l.a * l.s)) * (1 - step * 0.8) * (1 - sit * 0.6) + l.sl * 0.6;
      const toe = [l.ankle[0] + sin(out) * sin(max(0.3, abs(ph))) * FL, l.ankle[1] + cos(ph) * FL, l.ankle[2] + sin(ph) * cos(out) * FL], h = W(l.hip), k = W(l.knee), a = W(l.ankle), t = W(toe);
      l3[S] = { h, k, a, n1: Ry([0, -sin(l.f), cos(l.f)]), n2: Ry([0, -sin(l.g), cos(l.g)]) };
      legs[S] = { hip: proj(h), knee: proj(k), ankle: proj(a), toe: proj(t), j: [proj(h), proj(k), proj(a)], z: k[2] + a[2], kneel: l.kneel, f: l.f, g: l.g, side: sin(by + out) };
    }
    const dy = py - r.py, b3 = r.body3, h0 = r.head, nx = 1.6 * cy, sh = (p) => { p[1] += dy; };
    r.legs = legs; r.proj3 = proj;
    r.legAt = (S, d) => { const l = l3[S], b = 12, t = ease((d - D.thigh + b) / (2 * b)); return { p: d <= D.thigh ? l.h.map((v, i) => lerp(v, l.k[i], d / D.thigh)) : l.k.map((v, i) => lerp(v, l.a[i], (d - D.thigh) / D.shin)), n: l.n1.map((v, i) => lerp(v, l.n2[i], t)) }; };
    r.body3 = (x, y, z) => { const p = b3(x, y, z); p[1] += dy; return p; }; r.body = (x, y, z) => proj(r.body3(x, y, z));
    r.at = (x, y, z) => r.body(x, y - CAM * (z || 0), z || 0); // a body point given where it is SEEN when she stands straight
    r.head = (x, y, z) => { const p = h0(x * HEAD, (y - CHIN) * HEAD + CHIN, (z || 0) * HEAD); return [p[0] + nx, p[1] + dy, p[2]]; };
    r.face = (x, y, dz) => r.head(x, y, r.faceZ(x, y) + (dz || 0));
    for (const S of ['L', 'R']) { const a = r.arms[S]; sh(a.shoulder); sh(a.elbow); sh(a.wrist); }
    r.headC = [r.headC[0] + nx, r.headC[1] + dy]; sh(r.neck); r.neck[0] += nx; r.pelvis = proj([px, py, 0]); r.py = py; r.px = px; return r;
  }

  // ================================================================ gait: an unhurried catwalk step. Foot path -> leg angles -> as few harmonics as needed, pre-corrected for the lag of the engine's springs, so the feet do what is drawn here
  const CADENCE = 0.5, STEP = 42;                                // phase per walkPhase (the app assumes 0.62), half a step length
  const GAIT = (() => {
    const N = 96, T = D.thigh, S = D.shin, R = 194.4, F = [], K = [], path = (p) => { p = ((p % 1) + 1) % 1; if (p < 0.5) return [STEP * (1 - 4 * p), 0]; const t = (p - 0.5) * 2, m = -2 * STEP, h = 2 * t * t * t - 3 * t * t, u = t * t * t - 2 * t * t + t, v = t * t * t - t * t; return [-STEP * (h + 1) + u * m - h * STEP + v * m, 21 * sin(PI * t ** 0.82) ** 1.15]; };
    let q0 = 0, q1 = 0;
    for (let i = 0; i < N; i++) {
      const p = i / N, [x, up] = path(p), st = p < 0.5 ? x : path(p + 0.5)[0], y = sqrt(R * R - st * st) - up; q0 = min(q0, x); q1 = max(q1, x);
      const d = min(hypot(x, y), T + S - 0.4), kn = Math.acos(clamp((T * T + S * S - d * d) / (2 * T * S), -1, 1)), al = Math.acos(clamp((T * T + d * d - S * S) / (2 * T * d), -1, 1)); F.push(atan2(x, y) + al); K.push(PI - kn);
    }
    const w = 9 * CADENCE, H = 5, fit = (A) => { const c = [A.reduce((s, v) => s + v, 0) / N]; for (let n = 1; n <= H; n++) { let re = 0, im = 0; A.forEach((v, i) => { re += v * cos(2 * PI * n * i / N) * 2 / N; im -= v * sin(2 * PI * n * i / N) * 2 / N; }); const o = n * w, w0 = 15, z = 0.85, a = (w0 * w0 - o * o) / (w0 * w0), b = 2 * z * o / w0, e = o / 16; /* 1 / filter = (a + jb)(1 + je) */ const ir = a - b * e, ii = b + a * e, soft = n > 3 ? 0.6 : 1; c.push([(re * ir - im * ii) * soft, (re * ii + im * ir) * soft]); } return c; };
    const f = fit(F), k = fit(K), ev = (c, p, s) => { let v = 0; for (let n = 1; n < c.length; n++) v += c[n][0] * cos(2 * PI * n * p) - c[n][1] * sin(2 * PI * n * p); return c[0] + v * s; }, s = 1 / STRIDE;
    return { L: { f0: f[0], k0: k[0] }, R: { f0: f[0], k0: k[0] }, f: (p) => ev(f, p, s), k: (p) => ev(k, p, s) };
  })();

  // ================================================================ reaching: two-bone IK that returns arm angles
  // at(rig) -> [x, y, z] as drawn: where the FINGERTIPS go. o.ha = screen angle of the hand (0 right, PI/2 down), o.hl = length wrist..touch point,
  // o.pole = where the elbow points, o.out = the forearm comes up on the outer side, k = amount. The wrist bend goes to prop bL / bR.
  function reach(g, S, target, k, o) {
    if (k < 0.001) return;
    const rig = refit(L.solve(DIM, g), g.prop), s = S === 'L' ? -1 : 1, T = target(rig), hl = o.hl === undefined ? 34 : o.hl, z = T[2] || 0, w = [T[0] - cos(o.ha) * hl, T[1] - sin(o.ha) * hl - z * CAM, z];
    const sh = rig.body3(s * D.shoulderW, D.shoulderY, 0), v = w.map((x, i) => x - sh[i]), len = hypot(...v) || 1, u = v.map((x) => x / len);
    const A = D.upperArm, B = D.foreArm, d = clamp(len, 16, A + B - 1.5), ca = clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1), sa = sqrt(1 - ca * ca);
    const p0 = o.pole || [s, 0.7, -0.15], dt = p0[0] * u[0] + p0[1] * u[1] + p0[2] * u[2], p1 = p0.map((x, i) => x - u[i] * dt), pl = hypot(...p1) || 1, p = p1.map((x) => x / pl);
    const d1 = u.map((x, i) => x * ca + p[i] * sa), d2 = u.map((x, i) => (x * d - d1[i] * A) / B);
    const inv = (dv, r0) => { // direction -> sideways and forward angles in the body's frame
      const n = g.lean * 0.8, x0 = dv[0] * cos(n) + dv[1] * sin(n), y = dv[1] * cos(n) - dv[0] * sin(n), z0 = dv[2], cy = cos(g.bodyYaw), sy = sin(g.bodyYaw), x = x0 * cy - z0 * sy, zz = x0 * sy + z0 * cy;
      let a = atan2(s * x, y); while (a - r0 > PI) a -= 2 * PI; while (r0 - a > PI) a += 2 * PI;
      return [a, Math.asin(clamp(zz, -1, 1))];
    };
    const [a, f] = inv(d1, 0.6), [ea, ef] = inv(d2, o.out ? 1.6 : -0.6), fa = atan2(d2[1] + d2[2] * CAM, d2[0]);
    let b = o.ha - fa; while (b > PI) b -= 2 * PI; while (b < -PI) b += 2 * PI;
    armTo(g, S, a, f, ea, ef, k, clamp(b, -1.35, 1.35));
    if (k > 0.12) g.hands[S] = o.hand || 'flat';
  }
  const onHead = (x, y, z) => (r) => r.head(x, y, z), onBody = (x, y, z) => (r) => r.at(x, y, z);
  const lapHands = (g, k) => { // one hand laid over the other
    reach(g, 'L', (r) => [r.pelvis[0] + 9, r.pelvis[1] + 3, 52], k, { ha: 0.42, pole: [-1, 0.5, -0.3] });
    reach(g, 'R', (r) => [r.pelvis[0] - 9, r.pelvis[1] + 6, 56], k, { ha: PI - 0.46, pole: [1, 0.5, -0.3] });
  };
  const heart = (g, k) => reach(g, 'R', onBody(-13, -344, 22), k, { ha: PI + 0.24, pole: [1, 0.75, -0.6] });
  const toMouth = (g, k) => reach(g, 'R', onHead(1, 16, 26), k, { ha: PI + 0.78, hl: 35, pole: [0.8, 1, 0.1] });
  const hipHand = (g, k) => reach(g, 'L', onBody(-27, -254, 18), k, { ha: 1.24, hl: 31, pole: [-1, 0.35, -0.75] });
  // loose arm: the hand hangs from the wrist
  const loose = (g, S, a, f, ea, ef, k) => armTo(g, S, a, f, ea, ef, k, (S === 'R' ? 1 : -1) * clamp(ea * 0.78, -0.5, 0.62));

  // ---------------------------------------------------------------- microphone geometry, shared by the art and by the hand
  function mic(py, tilt, k) { // foot on the floor, k = how far it has risen; seated: the stand is placed beside her lap and leans to her
    const low = ease((py + STAND) / 220), h = (384 - (py + STAND)) * lerp(0.1, 1, k), a = (tilt || 0) + 0.11 * low, foot = [-48 - 26 * low, 5], dir = [sin(a), -cos(a)], q = (v) => [foot[0] + dir[0] * h * v, foot[1] + dir[1] * h * v];
    return { foot, top: q(1), grip: q(1 - 27 / max(60, h)), at: q, a, h };
  }
  const songTilt = (t) => 0.035 + sin(t * 1.9) * 0.024;

  // ================================================================ personality on top of the shared poses
  function pose(g, I, t) {
    const st = I.st, sit = seated(I), calm = noise(t * 0.32, 4);
    g.form = max(g.form, 0.5); g.blush = min(g.blush, 0.3);
    prop(g, 'browR', calm * 0.12);
    if (['walk', 'sleep', 'drag', 'fall'].includes(st)) g.roll -= ROLL0; // everywhere else the head is tilted to one side, as in the design
    if (sit) { // upright, knees together, both shins slanted to one side, hands resting in the lap
      const b = sin(t * 1.1) * 0.03;
      mix(g, { LLf: 1.4, LLk: 1.46 + b, LLa: -0.105, RLf: 1.4, RLk: 1.52 + b, RLa: -0.105, sway: g.sway * 0.4, lean: 0.02 + calm * 0.02, bodyPitch: 0.02 }, 1);
      lapHands(g, 1);
    } else if (['idle', 'wave', 'act', 'wake', 'pat'].includes(st)) {
      // the stance of her portrait: weight on one leg, the other set out to the side, arms loose; now and then a hand goes to the hip
      const c = 1 + calm * 0.3, on = st === 'idle' ? win((t % 27), 12, 19.5, 1.3, 1.3) : 0;
      g.sway *= 0.6; g.LLf = 0; g.LLk = 0; g.LLa = 0.005; g.RLf = 0.04 * c; g.RLk = 0.08 * c; g.RLa = 0.25 + calm * 0.012; prop(g, 'hipX', -3.7 - calm * 0.8); prop(g, 'hipT', 0.6);
      loose(g, 'L', 0.16 + calm * 0.02, 0.03, 0.52 + calm * 0.03, 0.17, 1); loose(g, 'R', 0.16 - calm * 0.02, 0.03, 0.52 - calm * 0.03, 0.17, 1);
      hipHand(g, on);
    }
    if (st === 'walk') { // on one line, hips lead, head level, hair and sleeves follow
      const ph = I.walkPhase * CADENCE, d = I.facing, p = ph / (2 * PI);
      for (const [S, o] of [['L', 0], ['R', 0.5]]) { g[S + 'Lf'] = GAIT.f(p + o); g[S + 'Lk'] = GAIT.k(p + o); g[S + 'La'] = -0.085; }
      const sw = cos(ph); g.rise = 0; g.sway = 0; g.lean = 0.012 * d - sw * 0.016; g.roll = -0.03 * d + sw * 0.012; g.pitch = -0.02 + cos(ph * 2) * 0.01; g.bodyYaw = 0.72 * d; g.yaw = -0.22 * d; prop(g, 'step', 1); prop(g, 'hipT', sin(ph) * 1.6);
      for (const [S, o] of [['L', 1], ['R', -1]]) { const v = -sw * o; loose(g, S, 0.15, v * 0.2 + 0.02, 0.26, v * 0.26 + 0.16, 1); } // arms against the legs
      g.form = 0.6;
    } else if (st === 'sleep') {
      const b = sin(t * 1.25);
      mix(g, { roll: 0.17 + b * 0.022, pitch: 0.2 + b * 0.03, yaw: 0.1, bodyPitch: 0.06 + b * 0.018, lean: 0.035, form: 0.35, blush: 0.3, eyeL: 0, eyeR: 0, brow: -0.1 }, 1); prop(g, 'browR', 0);
      if (!sit) { const dn = ease(I.stT / 1.2); mix(g, { LLf: 0, LLk: 0, LLa: 0, RLf: 0.04, RLk: 0.08, RLa: 0.1 }, 1); mix(g, FLOOR, dn); lapHands(g, ease(I.stT / 0.9)); } // lowers herself to the floor
    } else if (st === 'drag') { // carried, but the evening goes on: composed, one eyebrow up, legs together
      const k = sin(t * 2.6), k2 = sin(t * 2.6 + 1.3), d = clamp(I.dragAng || 0, -0.6, 0.6);
      mix(g, { LLf: 0.1 + k * 0.05, LLk: 0.24 + k2 * 0.08, LLa: -0.07, RLf: 0.2 + k * 0.04, RLk: 0.5 + k2 * 0.1, RLa: -0.07, wide: 0, eyeL: 0.96, eyeR: 0.96, brow: 0.12, browForm: 0.06, form: 0.75, mouth: I.talk, blush: 0.25, roll: g.roll - d * 0.3 - 0.05, lean: -d * 0.1, pitch: 0.04 }, 1); prop(g, 'slant', -d * 0.2);
      hipHand(g, 1); armTo(g, 'R', 0.62 + k * 0.05, 0.15, 1.2 + k2 * 0.1, 0.25, 1, 0.12);
      prop(g, 'browR', 1.4);
    } else if (st === 'fall') {
      const hi = I.high ? 1 : 0, k = sin(t * 5), k2 = sin(t * 5 + 1.6);
      mix(g, { LLf: 0.16 + k * 0.06, LLk: 0.36 + k2 * 0.1, LLa: -0.06, RLf: 0.3 - k * 0.06, RLk: 0.62 - k2 * 0.1, RLa: -0.06, wide: 0.25 + hi * 0.75, eyeL: 1 + hi * 0.1, eyeR: 1 + hi * 0.1, brow: 0.2 + hi * 0.6, browForm: -0.55 * hi, form: lerp(0.4, -0.35, hi), mouth: hi * 0.55, pitch: lerp(0, -0.1, hi) }, 1);
      armTo(g, 'L', lerp(0.7, 1.42, hi) + k * 0.1, 0.2, lerp(1.1, 2.3, hi) + k2 * 0.14, 0.25, 1, 0.15 * hi); armTo(g, 'R', lerp(0.7, 1.42, hi) - k * 0.1, 0.2, lerp(1.1, 2.3, hi) - k2 * 0.14, 0.25, 1, -0.15 * hi);
      g.hands.L = g.hands.R = hi ? 'open' : 'relax'; prop(g, 'browR', 0.6 * (1 - hi));
    } else if (st === 'land') {
      loose(g, 'L', 0.42, 0.12, 0.8, 0.2, 1); loose(g, 'R', 0.42, 0.12, 0.8, 0.2, 1);
      if (!sit && !I.high) { g.LLf = g.LLf * 0.55 + 0.02; g.LLk *= 0.55; g.RLf = g.RLf * 0.4; g.RLk = g.RLk * 0.75 + 0.1; g.bodyPitch *= 0.4; } if (!sit) g.LLa = g.RLa = -0.06;
      g.eyeL = g.eyeR = I.high ? 0.15 : 0.4;
    } else if (st === 'pat') { // accepts it like applause: leans in, eyes almost closed, hand to the heart
      const k = ease(I.stT / 0.5);
      g.roll = lerp(g.roll, -0.02 + sin(t * 2.6) * 0.05, k); g.pitch = lerp(g.pitch, 0.08, k);
      mix(g, { smileEye: 1, blush: 0.6, form: 0.85, brow: 0.1 }, k); prop(g, 'browR', 0);
      heart(g, k);
    }
  }

  // ================================================================ motions
  const palmOut = (g, S, k, t) => { armTo(g, S, 0.5, 0.35, 1.3 + sin(t * 1.7) * 0.04, 0.45, k, S === 'R' ? -0.15 : 0.15); if (k > 0.05) g.hands[S] = 'open'; };

  const motions = {
    // a slow star's bow: hand to the heart, a dip, then she opens her other hand to the user
    greet: { dur: 3.2, pose(g, t) {
      const a = win(t, 0, 3.1, 0.55, 0.7), bow = win(t, 0.45, 1.75, 0.5, 0.65), op = win(t, 1.45, 3.15, 0.55, 0.6);
      mix(g, { bodyPitch: 0.52, pitch: 0.28, RLf: 0.1, RLk: 0.24, LLf: 0.06, LLk: 0.14 }, bow); mix(g, { eyeL: 0, eyeR: 0 }, bow);
      mix(g, { form: 0.9, roll: g.roll + 0.06, pitch: g.pitch - 0.05, brow: 0.2 }, op);
      heart(g, a); palmOut(g, 'L', op, t);
    } },
    // small, unhurried wave beside the face
    wave: { dur: 2.4, pose(g, t) {
      const k = env(t, 2.4, 0.45, 0.6), w = sin((t - 0.4) * 7.2) * win(t, 0.4, 1.95, 0.25, 0.4);
      armTo(g, 'R', 0.5, 0.3, 2.62 + w * 0.1, 0.4, k, -w * 0.26); if (k > 0.1) g.hands.R = 'open';
      mix(g, { roll: g.roll + 0.05, yaw: g.yaw + 0.06, form: 0.9, blush: 0.35 }, k); prop(g, 'browR', 0.12 + k * 0.6);
    } },
    // "oh? you wanted my attention": finger to the chin, a wink
    click2: { dur: 2.8, pose(g, t) {
      const k = env(t, 2.8, 0.55, 0.65), wink = win(t, 1.0, 1.75, 0.16, 0.22);
      reach(g, 'R', onHead(3, 19.5, 24), k, { ha: -PI + 1.12, hl: 36, pole: [0.8, 1, 0.1], hand: 'point' });
      mix(g, { roll: g.roll - 0.03, yaw: g.yaw + 0.12, pitch: g.pitch + 0.03, lean: g.lean + 0.03, form: 0.95, lookX: -0.25 }, k);
      g.eyeR = lerp(g.eyeR, 0, wink); prop(g, 'browR', lerp(0.12, 1.2, k) * (1 - wink));
    } },
    // conversation: one hand opens, turns over, returns
    talk1: { dur: 3, pose(g, t) {
      const k = env(t, 3, 0.55, 0.75), b = win(t, 1.2, 2.5, 0.45, 0.5);
      armTo(g, 'R', lerp(0.34, 0.46, b), 0.45, lerp(0.95, 1.5, b) + sin(t * 2.4) * 0.05, lerp(0.75, 0.5, b), k, lerp(0, -0.2, b)); if (k > 0.1) g.hands.R = 'open';
      mix(g, { roll: g.roll + lerp(0.06, -0.02, b), yaw: g.yaw + lerp(-0.06, 0.08, b), pitch: g.pitch - 0.03, form: 0.75 }, k); prop(g, 'browR', 0.12 + b * 0.7);
    } },
    // draws her fingers down the long lock in front of her shoulder, from the temple to the chest
    idle1: { dur: 4, pose(g, t) {
      const k = env(t, 4, 0.7, 0.75), s = ease((t - 0.8) / 1.0), s2 = ease((t - 1.95) / 1.2);
      reach(g, 'L', (r) => mid(mid(r.head(-21, 0, 16), r.head(-23, 24, 20), s), r.at(-25, -330, 28), s2), k, { ha: -lerp(1.15, 0.42, s2), hl: 33, pole: [-1, 0.8, -0.1] }); prop(g, 'upL', k);
      mix(g, { roll: g.roll + 0.04, yaw: g.yaw - 0.14, pitch: g.pitch + 0.05, form: 0.65, lookX: -0.45, lookY: 0.35 }, k * (1 - s2 * 0.8)); mix(g, { eyeL: 0.72, eyeR: 0.72 }, k * (1 - s2));
      prop(g, 'browR', 0.12 + s2 * k * 0.7);
    } },
    // looks down at one heel, turns the toe out and taps it, then straightens up and sets the gem of her choker right
    idle2: { dur: 4.6, pose(g, t, I) {
      const k = env(t, 4.6, 0.6, 0.8), foot = win(t, 0.25, 2.35, 0.6, 0.6), tap = win(t, 0.95, 1.9, 0.2, 0.25) * (0.5 - 0.5 * cos((t - 0.95) * 13.2)), gem = win(t, 1.95, 4.3, 0.6, 0.7), up = win(t, 2.4, 4.5, 0.5, 0.7);
      mix(g, { RLf: 0.16 + tap * 0.12, RLk: 0.32 + tap * 0.24, RLa: 0.25 }, foot); prop(g, 'tipR', foot * (0.25 + 0.75 * tap)); pmix(g, 'hipT', 2, foot);
      mix(g, { pitch: g.pitch + 0.15, yaw: g.yaw + 0.16, roll: g.roll + 0.1, lookX: 0.45, lookY: 0.95, eyeL: 0.72, eyeR: 0.72, form: 0.6 }, foot);
      if (!seated(I)) hipHand(g, win(t, 0.2, 4.4, 0.6, 0.7));
      reach(g, 'R', onBody(3.5, -363, 20), gem, { ha: PI + 0.62, hl: 33, pole: [1, 0.75, 0], hand: 'flat' });
      mix(g, { pitch: g.pitch - 0.07, roll: g.roll + 0.05, form: 0.9, rise: 1, lookX: 0, lookY: 0 }, up); prop(g, 'browR', 0.12 + up * 0.8 * k);
    } },
    // hums a few bars with her eyes closed, a hand marking the beat
    idle3: { dur: 4.8, pose(g, t) {
      const k = env(t, 4.8, 0.7, 0.9), b = sin(t * 3.0), b2 = sin(t * 3.0 - 0.6);
      mix(g, { eyeL: 0, eyeR: 0, form: 0.7, brow: 0.2, blush: 0.32 }, win(t, 0.35, 4.3, 0.35, 0.4)); g.lean += b * 0.03 * k; g.roll += (0.06 + b2 * 0.075) * k; g.pitch -= 0.04 * k; pmix(g, 'hipX', (g.prop.hipX || 0) + b * 1.6, k); pmix(g, 'hipT', b * 1.4, k);
      armTo(g, 'R', 0.34, 0.42, 1.0 + b2 * 0.16, 0.62, k, 0.12 - b2 * 0.2);
      prop(g, 'notes', win(t, 0.6, 4.2, 0.6, 0.7) * 0.8); prop(g, 'browR', 0);
    } },
    // chin on her fingers, a look into the distance, then a glance back at the user
    sit1: { dur: 4.6, pose(g, t) {
      const k = env(t, 4.6, 0.75, 0.85), back = ease((t - 2.4) / 0.7);
      reach(g, 'R', onHead(3, 24, 20), k, { ha: -PI + 0.98, hl: 31, pole: [0.7, 1, 0.1] });
      reach(g, 'L', onBody(24, -312, 40), k, { ha: 0.05, pole: [-1, 0.8, 0] }); // supports the other elbow
      mix(g, { roll: g.roll + lerp(0.12, 0.04, back), yaw: lerp(0.3, g.yaw - 0.05, back), pitch: lerp(-0.04, 0.05, back), lean: g.lean + 0.02, lookX: lerp(0.7, g.lookX, back), lookY: lerp(-0.25, 0.05, back), form: lerp(0.45, 0.9, back) }, k);
      prop(g, 'browR', back * k * 1.1);
    } },
    // laughs behind her fingers
    laugh: { dur: 2.6, pose(g, t) {
      const k = env(t, 2.6, 0.45, 0.65), h = win(t, 0.45, 1.95, 0.25, 0.4), q = sin(t * 11) * h;
      toMouth(g, k);
      mix(g, { smileEye: 1, form: 1, mouth: 0.3 * h, blush: 0.6, roll: g.roll - 0.02, pitch: g.pitch + 0.05, bodyPitch: g.bodyPitch + 0.03 }, k); g.pitch += q * 0.022; g.rise += q * 0.7;
      prop(g, 'browR', 0.2);
    } },
    // eyes stay shut: covered yawn, long one-armed stretch, the eyes open slowly, a touch to the hair
    wake: { dur: 3.4, pose(g, t, I) {
      const down = 1 - ease((t - 0.95) / 0.95), yawn = win(t, 0.15, 1.6, 0.5, 0.5), str = win(t, 1.25, 2.55, 0.55, 0.6), fix = win(t, 2.3, 3.35, 0.45, 0.5), open = ease((t - 2.2) / 0.55);
      if (!seated(I)) { mix(g, { ...FLOOR, sway: 0, lean: 0.03 }, down); pmix(g, 'hipX', 0, down); pmix(g, 'hipT', 0, down); }
      lapHands(g, 1 - ease((t - 1.0) / 0.8)); toMouth(g, yawn);
      mix(g, { mouth: 0.85, form: -0.3, brow: 0.55, browForm: -0.35, pitch: -0.08, roll: 0.05 }, yawn);
      armTo(g, 'R', 1.75, 0.12, 2.8, 0.1, str, 0.2); if (str > 0.3) g.hands.R = 'relax'; reach(g, 'L', onBody(12, -350, 28), str * 0.9, { ha: -0.2, pole: [-1, 0.9, 0] });
      mix(g, { pitch: -0.14, bodyPitch: -0.05, lean: -0.07, roll: -0.1, rise: 1.5, form: 0.5 }, str);
      reach(g, 'R', onHead(22, 16, 18), fix, { ha: -PI + 1, hl: 33, pole: [1, 0.8, -0.1] }); mix(g, { roll: -0.04, form: 0.8 }, fix);
      g.eyeL = g.eyeR = 0.96 * open; prop(g, 'browR', open * 0.5);
    } },
    // a step off a stage: one soft knee bend, arms float out, chin up
    dropLow: { dur: 1.5, pose(g, t) {
      const k = win(t, 0, 0.75, 0.1, 0.6), f = win(t, 0.05, 1.45, 0.2, 0.7), up = win(t, 0.55, 1.5, 0.35, 0.45);
      mix(g, { LLf: 0.42, LLk: 0.8, LLa: -0.06, RLf: 0.3, RLk: 0.85, RLa: -0.06, bodyPitch: 0.1, pitch: 0.1 }, k); pmix(g, 'hipX', 0, k);
      armTo(g, 'L', 0.52, 0.15, 1.0, 0.2, f, 0.3); armTo(g, 'R', 0.52, 0.15, 1.0, 0.2, f, -0.3);
      mix(g, { eyeL: 0, eyeR: 0 }, k); mix(g, { pitch: -0.06, form: 0.95, roll: g.roll + 0.05 }, up); prop(g, 'browR', up * 1.2);
    } },
    // deep crouch, a dizzy sway with locks of hair out of place; then she straightens, smooths them down, clears her throat: nothing happened
    dropHigh: { dur: 3.8, pose(g, t) {
      const cr = win(t, 0, 1.55, 0.12, 0.75), dz = win(t, 0.12, 1.85, 0.25, 0.6), up = ease((t - 1.3) / 0.6), fix = win(t, 1.55, 2.65, 0.45, 0.4), side = win(t, 1.4, 2.3, 0.3, 0.45), glide = ease((t - 1.95) / 0.5), ahem = win(t, 2.3, 3.75, 0.4, 0.5), a = t * 5.2;
      mix(g, { LLf: 1.05, LLk: 1.8, LLa: -0.08, RLf: 1.0, RLk: 1.75, RLa: -0.08, bodyPitch: 0.24, pitch: 0.12, sway: 0, lean: 0 }, cr); pmix(g, 'hipX', 0, cr); pmix(g, 'hipT', 0, cr);
      g.roll += (sin(a) * 0.13 + 0.12) * dz; g.lean += sin(a - 0.5) * 0.045 * dz; g.pitch += cos(a) * 0.05 * dz; g.sway += sin(a - 0.8) * 2 * dz;
      const kn = max(cr * (1 - ease((t - 1.0) / 0.5)), dz * 0.7);
      armTo(g, 'L', 0.75, 0.35, 0.8 + sin(a) * 0.15, 0.6, kn); armTo(g, 'R', 0.75, 0.35, 0.8 - sin(a) * 0.15, 0.6, kn); if (dz > 0.1) g.hands.L = g.hands.R = 'open';
      mix(g, { wide: 0.7, eyeL: 0.88, eyeR: 0.88, brow: 0.6, browForm: -0.8, form: -0.45, mouth: 0.4, blush: 0.7, lookX: sin(a) * 0.6, lookY: cos(a) * 0.5 }, dz);
      armTo(g, 'R', 1.0, 0.1, 2.6, 0.2, side); reach(g, 'R', (r) => r.head(lerp(9, 24, glide), lerp(-31, 4, glide), 14), fix, { ha: -PI + lerp(0.42, 1.0, glide), hl: 33, pole: [1, 0.45, -0.1], out: true });
      reach(g, 'R', onHead(5, 24, 26), ahem * (1 - fix), { ha: -PI + 0.9, hl: 22, pole: [0.8, 1, 0], hand: 'fist', out: true });
      mix(g, { eyeL: 0, eyeR: 0, brow: 0.2, form: 0.35, blush: 0.55, yaw: g.yaw + 0.1, pitch: -0.05 }, win(t, 1.75, 3.05, 0.3, 0.35)); mix(g, { form: 0.85 }, ease((t - 3) / 0.3));
      prop(g, 'mess', 1 - ease((t - 1.95) / 0.45)); prop(g, 'dizzy', win(t, 0.25, 1.6, 0.3, 0.4)); prop(g, 'browR', up * 0.9);
    } },
    // "Encore": the microphone rises, she takes it, sings with her eyes closed, opens them on the user, bows
    special: { dur: 6, pose(g, t) {
      const m = win(t, 0.05, 5.75, 0.7, 0.75), take = win(t, 0.55, 4.75, 0.6, 0.6), sing = win(t, 1.25, 4.2, 0.55, 0.6), shut = win(t, 1.15, 3.35, 0.4, 0.45), look = win(t, 3.0, 4.6, 0.5, 0.5), bow = win(t, 4.45, 6.0, 0.6, 0.72);
      const b = sin(t * 1.9 - 0.7), phr = 0.5 + 0.5 * sin(t * 3.8);
      prop(g, 'mic', m); prop(g, 'notes', win(t, 1.4, 5.0, 0.6, 0.8));
      mix(g, { yaw: -0.2, lookX: -0.5, lookY: 0.2, roll: -0.08 }, win(t, 0.05, 1.5, 0.4, 0.5)); // sees it rise
      g.lean += (b * 0.04 - 0.05) * sing; g.roll += (b * 0.07 + 0.08) * sing; g.bodyYaw += -0.1 * sing; pmix(g, 'hipX', -2 + b * 2.4, sing); pmix(g, 'hipT', -b * 1.8, sing);
      mix(g, { yaw: -0.14 + b * 0.08, pitch: 0.02 - phr * 0.08, mouth: 0.3 + phr * 0.55, form: 0.4, brow: 0.45, browForm: -0.4, blush: 0.4 }, sing);
      mix(g, { eyeL: 0, eyeR: 0 }, shut);
      mix(g, { form: 0.9, yaw: 0, lookX: 0, lookY: 0, eyeL: 0.96, eyeR: 0.96, browForm: 0.05 }, look * (1 - shut));
      reach(g, 'L', (r) => { const q = mic(r.py, songTilt(t) * take, 1).grip; return [q[0], q[1], 34]; }, take, { ha: -0.6, hl: 15, pole: [-1, 0.9, 0], hand: 'hold' }); prop(g, 'upL', take); prop(g, 'tilt', songTilt(t) * take);
      const rise = win(t, 1.7, 4.3, 0.9, 0.8); armTo(g, 'R', 0.44 + phr * 0.08, 0.4, 1.3 + b * 0.18, 0.4, rise, -0.2 - b * 0.15); if (rise > 0.1) g.hands.R = 'open';
      heart(g, win(t, 4.25, 6.0, 0.55, 0.65));
      mix(g, { bodyPitch: 0.58, pitch: 0.3, eyeL: 0, eyeR: 0, form: 0.8, roll: -0.05, RLf: 0.1, RLk: 0.24, LLf: 0.06, LLk: 0.14 }, bow);
      prop(g, 'browR', look * 0.9);
    } },
  };

  // ================================================================ painted parts
  const M = { torso: 4, neck: 6, head: 1 };
  function init(m) {
    const ch = (n, o) => Array.from({ length: n }, (_, i) => new L.Chain({ ...o, seed: (o.seed || 0) + i * (o.ds || 0.25) }));
    m.back = ch(11, { stiff: 0.07, tip: 0.36, damp: 0.91, lift: 0.05, wind: 1.1 }); m.inner = ch(9, { stiff: 0.085, tip: 0.4, damp: 0.9, lift: 0.05, wind: 0.9, seed: 3 });
    m.front = Array.from({ length: 13 }, (_, i) => new L.Chain({ stiff: i < 6 ? 0.095 : 0.12, tip: 0.44, lift: 0.05, wind: 0.8, seed: 4 + i * 0.2 }));
    m.ear = ch(2, { stiff: 0.16, lift: 0.02, grav: 0.035, wind: 0.35, seed: 1, ds: 1 }); m.gem = new L.Chain({ stiff: 0.2, lift: 0.02, grav: 0.03, wind: 0.3, seed: 5 }); m.chain = new L.Chain({ stiff: 0.13, lift: 0.04, grav: 0.05, wind: 0.5, seed: 6 });
    m.cuff = ch(2, { stiff: 0.13, tip: 0.8, damp: 0.86, lift: 0.1, wind: 0.6, seed: 8, ds: 1.3 }); m.fly = [0, 0];
  }
  // chains travel with most of their root's movement and only the rest swings: hair and cloth stay calm when she sits down or lands
  function swing(ch, rest, S, kx = 0.45, ky = 0.8) { const r = ch.root, p = ch.p; if (r && p) { const dx = (rest[0][0] - r[0]) * kx, dy = (rest[0][1] - r[1]) * ky; for (let i = 1; i < p.length; i++) { p[i][0] += dx; p[i][1] += dy; } } ch.root = [rest[0][0], rest[0][1]]; return ch.update(rest, S); }
  // falling: hair opens like a fan. The rest shape bends outwards (s = -1 .. 1, side), more towards the tips
  function fan(r, rest, s) { const a = r.mem.fly[0] * s; if (abs(a) < 0.004) return rest; const n = rest.length - 1, out = [rest[0]]; for (let j = 1; j <= n; j++) { const dx = rest[j][0] - rest[j - 1][0], dy = rest[j][1] - rest[j - 1][1], q = a * (0.3 + 0.7 * j / n), c = cos(q), e = sin(q), p = out[j - 1]; out.push([p[0] + dx * c + dy * e, p[1] - dx * e + dy * c]); } return out; }
  function flyStep(r) { const f = r.mem.fly, S = r.S, to = clamp(S.dy / 11, 0, 1); if (S.reset) f[0] = f[1] = 0; for (let i = 0; i < S.steps; i++) { f[1] += (to - f[0]) * 0.014 - f[1] * 0.2; f[0] += f[1]; } }
  // ================================================================ the head: cut out of the design picture (source/prep_head.py). Every layer keeps its place there (boxes in design pixels), so the head at rest IS the design, 1.12x larger about the chin
  // design pixel -> head coordinates (origin between the eyes at y = 2, the tilt of the picture taken out)
  const EY = 2, c0 = cos(ROLL0), s0 = sin(ROLL0), refHead = (x, y) => { const dx = (x - 671.5) * U, dy = (y - 179.5) * U; return [dx * c0 + dy * s0, -dx * s0 + dy * c0 + EY]; };
  // hair that hangs from the head: place of a design pixel below / beside the chin. The larger scale of the head runs out between SC0 and SC0 + SD
  const CX = 687.3, CY = 273.5, SC0 = 290, SD = 160, sc = (y) => lerp(HEAD, 1, ease((y - SC0) / SD)), hangX = (x, y) => (x - CX) * sc(y) * U;
  const hangY = (y) => { const d = y - SC0, t = clamp(d / SD, 0, 1); return U * ((min(y, SC0) - CY) * HEAD + (d > 0 ? d * HEAD - (HEAD - 1) * (SD * (t ** 3 - t ** 4 / 2) + max(0, d - SD)) : 0)); };

  // ---------------------------------------------------------------- hair
  // sheet of hair: in every column the first rows lie on the head and turn with it, the rest hangs on a chain from there. Its outline does not get narrower when the head turns
  const wideX = (r, x) => lerp(1, 1 / cos(r.headYaw), ease((abs(x) - 17) / 8));
  function sheet(r, chains, rows, pin, px, py, z, kx, open) {
    const wide = (x) => wideX(r, x), cols = chains.map((c, i) => {
      const u = i / (chains.length - 1), P = pin(u), on = (j) => { const x = px(u, j / rows), y = py(j / rows), h = refHead(x, y); return [r.head(h[0] * wide(h[0]), h[1], z(h[0], h[1])), x, y]; }, out = [];
      for (let j = 0; j < P; j++) out.push(on(j)[0]);
      const [a, x0, y0] = on(P), rest = [a]; for (let j = P + 1; j <= rows; j++) { const x = px(u, j / rows), y = py(j / rows); rest.push([a[0] + hangX(x, y) - hangX(x0, y0), a[1] + hangY(y) - hangY(y0)]); }
      return [...out, ...swing(c, fan(r, rest, open(u)), r.S, kx)];
    });
    return Array.from({ length: rows + 1 }, (_, j) => cols.map((c) => c[j]));
  }
  const BACKL = [0.8, 0.84, 0.88, 0.8, 0.84, 0.86, 0.88, 0.95, 1, 1.1, 1.14], BACKR = [0.8, 0.82, 0.82, 0.73, 0.83, 0.85, 0.9, 0.94, 1.02, 1.12, 1.14]; // width of the long hair from crown to tips: measured on the design; the crown stays inside the front hair
  function drawBackHair(r) {
    const w = 1 + 0.1 * sin(r.bodyYaw) ** 2, open = (u) => (u - 0.5) * 2.3, wd = (u, v, half) => 674 + (u - 0.5) * 2 * half * w * tab(u < 0.5 ? BACKL : BACKR, v);
    L.mesh('hairB', L.refine(sheet(r, r.mem.back, 8, () => 1, (u, v) => wd(u, 0.06 + v * 0.94, 386), (v) => 68 + v * 815, () => -3, 0.35, open), 16, 18), { uv: [0, 0.06, 1, 1] });
    L.mesh('hairIn', L.refine(sheet(r, r.mem.inner, 8, () => 1, (u, v) => wd(u, 0.17 + v * 0.83, 290) + 4, (v) => 176 + v * 700, () => -3, 0.42, open), 16, 16), { uv: [0, 0.17, 1, 1] });
    const g = []; for (let j = 0; j <= 5; j++) { const y = 196 + j * 30.8, row = []; for (let i = 0; i <= 6; i++) { const x = 592 + i * 200 / 6, h = refHead(x, 215), a = r.head(h[0], h[1], -3); row.push([a[0] + hangX(x, y) - hangX(x, 215), a[1] + hangY(y) - hangY(215)]); } g.push(row); } L.mesh('dPanel', g); // crimson lining beside the neck
    hair(r, 14, 24, 0, 24);                                        // what falls behind the shoulders
    L.mesh('hairB', hairNet(r).slice(9, 14).map((q) => [q[17], q[18], q[19], mid(q[19], q[20], 0.3)]), { uv: [0.52, 0.2, 0.61, 0.33] }); // dark hair right behind the ear
  }
  // front hair with fringe, side strands and the long lock: rows and columns of a 40 x 24 net over design pixels 484..844, 4..600
  const SHELL = 1.16, HROWS = 20, onHead9 = (u) => (u > 0.31 && u < 0.72 ? 9 : 7);
  const hairNet = (r) => r.hg || (r.hg = L.refine(sheet(r, r.mem.front, HROWS, onHead9, (u) => 484 + u * 360, (v) => 4 + v * 596, (x, y) => r.shellZ(x, y, SHELL) + 0.5, 0.45, (u) => (u - 0.52) * 1.1), 40, 24));
  function hair(r, r0, r1, a, b) {
    const G = hairNet(r); L.mesh('dHair', G.slice(r0, r1 + 1).map((q) => q.slice(a, b + 1)), { uv: [a / 24, r0 / 40, b / 24, r1 / 40] });
  }
  function drawHair(r) { hair(r, 0, 20, 0, 24); hair(r, 20, 22, 5, 12); hair(r, 22, 24, 3, 12); hair(r, 24, 40, 0, 12); } // below the chin only the lock hangs in front of her shoulder
  function drawMess(r) { const k = r.prop.mess || 0; if (k < 0.01) return; [[2, 17, 7, 3.4], [-3, 12, 5, 2.6], [7, 14, 2.5, 2.4]].forEach(([x, ex, h, w]) => { const p = [[x, -28], [x + ex * 0.15, -31 - h * k], [x + ex * 0.65, -32 - h * 1.1 * k], [x + ex, -30 - h * 0.35 * k]].map(([a, b]) => r.head(a, b, 6)); L.strip('lock2', p, w * k, { alpha: min(1, k * 2) }); }); }

  // ---------------------------------------------------------------- legs: foot, shin, thigh; each piece ends round under the next one, so a bent knee or ankle has no gap
  const LEGW = 23.36, VK = 0.4468, VA = 0.9596;                    // half width of the picture, where knee and ankle lie in it
  const US = [1, 0.34, -0.34, -1], UC = [1, 0.75, 0.5, 0.25, 0, -0.25, -0.5, -0.75, -1];
  function strip2(name, a, d, n, s0, s1, v0, v1, half, rows, o) { // straight strip along d from s0 to s1 showing the picture between v0 and v1
    const g = []; for (let i = 0; i <= rows; i++) { const s = lerp(s0, s1, i / rows), w = typeof half === 'function' ? half(s) : half; g.push(US.map((u) => [a[0] + d[0] * s + n[0] * w * u, a[1] + d[1] * s + n[1] * w * u])); }
    L.mesh(name, g, { ...o, uv: [0, v0, 1, v1] });
  }
  // round end of radius R beyond p in direction d * sg; dv = picture height per unit; inn = part of the picture's width left out on both sides: a straight joint shows no outline across it
  function cap(name, p, d, n, sg, R, v, dv, half, o, inn) { const g = [], K = 7; for (let i = 0; i <= K; i++) { const t = i / K * PI / 2, e = R * sin(t), w = half * (1 - 2 * inn) * max(0.02, cos(t)); g.push(UC.map((u) => [p[0] + d[0] * e * sg + n[0] * w * u, p[1] + d[1] * e * sg + n[1] * w * u])); } if (sg < 0) g.reverse(); L.mesh(name, g, { ...o, uv: sg < 0 ? [inn, v - R * dv, 1 - inn, v] : [inn, v, 1 - inn, v + R * dv] }); }
  const axis = (a, b) => { const l = hypot(b[0] - a[0], b[1] - a[1]) || 0.01, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { l, d, n: [-d[1], d[0]] }; }, open = (a, b, from) => 1 - ease((abs(atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])) - from) / 0.6); // 1 straight joint .. 0 clearly bent
  function drawLeg(r, S, part) { // part: 1 foot and shin, 2 thigh, 3 all
    const l = r.legs[S], flip = S === 'R', t = 1 - 0.1 * clamp((-l.z - 10) / 60, 0, 1), tint = [t, t, t], o = { flip, tint }, dx = l.toe[0] - l.ankle[0], dy = l.toe[1] - l.ankle[1], len = hypot(dx, dy), an = atan2(dy, dx) - PI / 2;
    const left = ease(l.side * 10 + 0.5); // the heel is seen on the side the toe points away from
    if (part & 1) for (const [f, al] of [[false, min(1, 2 - 2 * left)], [true, min(1, 2 * left)]]) L.sprite('footB', l.ankle, 33.06, an, { h: 68.6 * max(0.45, len / 55.77), ay: 0.1479, flip: f, alpha: al, tint });
    const lap = max(clamp(r.q.sit, 0, 1), l.kneel), big = 1 + 0.12 * lap, V0H = 0.0106, dvs = (VA - VK) / D.shin, dvt = (VK - V0H) / D.thigh, RK = 11.8;
    const inn = 0.27 * open(axis(l.hip, l.knee).d, axis(l.knee, l.ankle).d, 0.45) * (1 - l.kneel);
    if (part & 1) { const x = axis(l.knee, l.ankle); cap('legB', l.knee, x.d, x.n, -1, RK, VK, dvs, LEGW, o, inn); strip2('legB', l.knee, x.d, x.n, 0, x.l + 8.4, VK, VA + 8.4 * dvs, LEGW, 12, o); }
    if (!(part & 2)) return;
    // thigh, ends in a round knee; when she kneels the smooth part of the boot is turned to the viewer
    const x = axis(l.hip, l.knee), vk = lerp(VK, 0.33, l.kneel), half = (q) => LEGW * lerp(1, big, ease(q / x.l)); const top = S === 'R' ? 13 : 13 * ease((l.f - 0.5) / 0.4); if (top > 0.2) { const so = flip ? -1 : 1, row = (e, q) => US.map((u) => { const w = LEGW * (u === so ? so * q : u); return [l.hip[0] + x.d[0] * e + x.n[0] * w, l.hip[1] + x.d[1] * e + x.n[1] * w]; }); L.mesh('legB', [row(-top, 1 - 0.34 * ease(-sin(r.q.bodyYaw) * so * -2)), row(0, 1)], { ...o, uv: [0, V0H, 1, V0H + 0.01] }); } // narrower at the back so it stays inside the skirt
    strip2('legB', l.hip, x.d, x.n, 0, x.l, V0H, vk, half, 12, o); cap('legB', l.knee, x.d, x.n, 1, RK * lerp(1, 1.1, l.kneel), vk, dvt * lerp(1, 0.6, l.kneel), LEGW * big, o, inn);
  }

  // ---------------------------------------------------------------- skirt: short and fitted; upper part on the hips, lower part on both thighs (stands, walks, lies over the lap)
  const HIPREF = -3.7, SK = { cols: 13, rows: 8, w: 551, h: 458 }, skX = (x, y) => X(467.5 + 0.746 * x - 0.009 * y), skY = (x, y) => Y(621 + 0.771 * y + 0.017 * (x - 275) * 0.6);
  function skirtGrid(r) {
    if (r.sk) return r.sk;
    const q = r.q, tilt = (sin(r.legs.L.f) + sin(r.legs.R.f)) / 2, lap = ease((tilt - 0.36) / 0.56), wide = 1 + 0.3 * sin(q.bodyYaw) ** 2, hx = r.prop.hipX || 0, ht = r.prop.hipT || 0, g = [];
    const axL = HIPREF - 20, axR = (d) => HIPREF + 20 + d * 0.235, long = lerp(1, 2.1, lap);
    for (let j = 0; j < SK.rows; j++) {
      const row = [], y = j / (SK.rows - 1) * SK.h;
      for (let i = 0; i < SK.cols; i++) {
        const x = i / (SK.cols - 1) * SK.w, x0 = skX(x, y), y0 = skY(x, y), d = y0 - D.hipY, u = clamp((x0 - HIPREF) / 44, -1, 1), cz = sqrt(1 - u * u * 0.96);
        // on the hips
        const k = ease((y0 + 302) / 50), xb = (x0 - HIPREF * k) * wide * lerp(0.93, 1, ease(k * 2.2)) + hx * k, z = 15 * cz, B = r.body3(xb, y0 - CAM * z - ht * u * k, z);
        // on the thighs
        const dd = max(0, d) * long, a = r.legAt('L', dd), b = r.legAt('R', dd), al = axL, ar = axR(max(0, d)), wr = clamp((x0 - al) / (ar - al), 0, 1), off = x0 < al ? x0 - al : x0 > ar ? x0 - ar : 0, rad = 14 * cz * lerp(1, 0.35, lap);
        const T = [0, 1, 2].map((c) => lerp(a.p[c], b.p[c], wr) + lerp(a.n[c], b.n[c], wr) * rad); T[0] += off; T[1] -= CAM * 14 * cz * (1 - lap * 0.7);
        const w = ease((d + lerp(9, 22, lap)) / lerp(18, 20, lap)); row.push(r.proj3([0, 1, 2].map((c) => lerp(B[c], T[c], w))));
      }
      g.push(row);
    }
    return (r.sk = g);
  }
  function drawSkirtBack(r) { // the crimson lining seen between the legs
    const g = [], hem = 25.5; for (let j = 0; j <= 3; j++) { const d = lerp(0, hem, j / 3), a = r.legAt('L', d), b = r.legAt('R', d), row = []; for (let i = 0; i <= 4; i++) { const k = i / 4, p = [0, 1, 2].map((c) => lerp(a.p[c], b.p[c], k) - lerp(a.n[c], b.n[c], k) * 10); p[1] += CAM * 10; row.push(r.proj3(p)); } g.push(row); }
    L.mesh('skirtBack', g);
  }
  function drawSkirt(r) {
    const g = skirtGrid(r); L.mesh('skirtF', L.refine(g, 14, 18));
    const fx = 456.5 / SK.w * (SK.cols - 1), fy = 226 / SK.h * (SK.rows - 1), i = Math.floor(fx), j = Math.floor(fy), p = mid(mid(g[j][i], g[j][i + 1], fx - i), mid(g[j + 1][i], g[j + 1][i + 1], fx - i), fy - j);
    L.strip('chain', swing(r.mem.chain, [p, [p[0] + 0.3, p[1] + 8.7], [p[0] + 0.5, p[1] + 17.4]], r.S, 0.5, 0.9), 2.96, { rows: 6 });
  }

  // ---------------------------------------------------------------- torso, and the round shoulders that turn with the upper arms
  const TY = [0, 60, 125, 200, 288, 368, 434], TB = [Y(334), Y(381), Y(432), Y(496), Y(560), Y(599), Y(651)], TW = [0.1816, 0.1816, 0.17, 0.164, 0.15, 0.1524, 0.1524], TX = (lx, ly) => (lx - 233.5) * at(TY, TW, ly) + 0.4;
  function drawTorso(r) {
    const by = r.bodyYaw, br = r.breath, wide = 1 + 0.26 * sin(by) ** 2, up = (y) => y - br * 0.9 * clamp((-y - 318) / 30, 0, 1), g = [];
    for (let j = 0; j <= 16; j++) { const ly = j / 16 * 434, y = at(TY, TB, ly), row = []; for (let i = 0; i <= 16; i++) { const x = TX(i / 16 * 467, ly), u = clamp(x / 36, -1, 1); row.push(r.at(x * wide, up(y), lerp(3, 15, ease((y + 366) / 40)) * sqrt(1 - u * u * 0.97))); } g.push(row); }
    L.mesh('torsoB', g, { uv: [0, 0, 1, 434 / 517] });
    for (const S of ['L', 'R']) {
      const a = r.arms[S], s = a.s, k = wide * cos(by), o = r.at(s * 36 * wide, up(-357), 0); let an = atan2((a.elbow[0] - a.shoulder[0]) * s, a.elbow[1] - a.shoulder[1]); if (an < -1.2) an += 2 * PI; an = -s * clamp(an - 0.16, -0.4, 2.4); const c = cos(an), e = sin(an);
      L.mesh('shoulderC', [20, 60, 125, 180].map((ly) => { const dy = at(TY, TB, ly) + 357, row = [392, 432, 472].map((lx) => { const dx = ((TX(lx, ly) - 36) * s + (s < 0 ? 0.8 : 0)) * k; return [o[0] + dx * c - dy * e, o[1] + dx * e + dy * c]; }); return s < 0 ? row.reverse() : row; }), { flip: s < 0 });
    }
  }
  function drawNeck(r) { // neck, choker and pendant of the design in the scale of the head; the top goes with the neck joint, the base fades into the skin of the shoulders
    const g = [], wide = 1 + 0.1 * sin(r.bodyYaw) ** 2, b0 = r.at(1.6, D.neckY, 0), sx = r.neck[0] - b0[0], sy = r.neck[1] - b0[1], on = (x, y, z) => r.at(X(CX + (x - CX) * HEAD) * wide, Y(CY + (y - CY) * HEAD), z);
    for (let j = 0; j <= 9; j++) { const y = 226 + 124 * j / 9, k = 1 - ease((y - 285) / 42), row = []; for (let i = 0; i <= 10; i++) { const x = 580 + 21.2 * i, p = on(x, y, 7 * sqrt(max(0.05, 1 - ((x - CX) / 62) ** 2))); row.push([p[0] + sx * k, p[1] + sy * k - r.breath * 0.5 * (1 - k)]); } g.push(row); }
    L.mesh('dNeck', g);
    const p = on(688.6, 310, 11), n = 39 * U * HEAD; L.strip('dGem', swing(r.mem.gem, [p, [p[0], p[1] + n / 2], [p[0], p[1] + n]], r.S, 0.6, 0.95), 15 * U * HEAD, { rows: 6, flip: true });
  }

  // ---------------------------------------------------------------- arms: bell sleeve over a bare forearm. The wide side of the bell hangs towards the floor whatever the arm does
  const HANDS = { relax: ['handRelax', 26.45, 0.5, 0.2643, 'L'], flat: ['handC', 17.7, 0.513, 0.17, 'L'], open: ['handOpenC', 25.2, 0.568, 0.185, 'L'], fist: ['handFistC', 18.8, 0.492, 0.235, 'R'], point: ['handPointC', 19.6, 0.47, 0.2, 'L'], hold: ['handHoldC', 17, 0.535, 0.33, 'L'] };
  function drawHand(r, S, tint) {
    const arm = r.arms[S], W = r.handW[S], an = arm.ang + (r.prop['b' + S] || 0) - PI / 2; let best = 'relax', b = -1; for (const n in W) if (HANDS[n] && W[n] > b) { b = W[n]; best = n; }
    for (const n of Object.keys(W).sort((a, c) => (a === best) - (c === best))) if (W[n] > 0.01 && HANDS[n]) { const [part, w, ax, ay, side] = HANDS[n], flip = S !== side; L.sprite(part, arm.wrist, w, an, { ax: flip ? 1 - ax : ax, ay, flip, alpha: clamp((W[n] - 0.22) * 3.6, 0, 1), tint }); }
  }
  const VE = 0.3566, V0 = -0.03, V1 = 1.075, SVE = (v) => (v - V0) / (V1 - V0), MU = 0.06; // elbow line, first and last line of the straightened sleeve picture
  const WIN = [6.6, 7, 8.2, 10.6, 14, 18.6, 23, 27, 29], WOUT = [6.6, 5.6, 5, 4.9, 5, 5.3, 5.8, 6.4, 6.6]; // half widths of the bell from elbow to cuff: hanging side, upper side
  function sleeveGrids(r, S) {
    const arm = r.arms[S]; if (arm.sg) return arm.sg;
    const [a, b, c] = arm.j, s = arm.s, l1 = hypot(b[0] - a[0], b[1] - a[1]) || 1, l2 = hypot(c[0] - b[0], c[1] - b[1]) || 1, d1 = [(b[0] - a[0]) / l1, (b[1] - a[1]) / l1], d2 = [(c[0] - b[0]) / l2, (c[1] - b[1]) / l2], inner = (d) => [-s * d[1], s * d[0]], n1 = inner(d1), n2 = inner(d2);
    const f1 = l1 / D.upperArm, f2 = l2 / D.foreArm, wg = ease((n2[1] + 0.32) / 0.64), slip = ease((-d2[1] + 0.05) / 0.8), len = (1 - 0.3 * slip) * lerp(0.55, 1, clamp(f2 * 1.1, 0, 1)), li = lerp(66, 76, wg) * len, lo = lerp(76, 66, wg) * len;
    const rest = [b, [b[0] + d2[0] * 70 * len, b[1] + d2[1] * 70 * len]], sw = swing(r.mem.cuff[s < 0 ? 0 : 1], rest, r.S, 0.75, 0.85), lag = [clamp(sw[1][0] - rest[1][0], -12, 12), clamp(sw[1][1] - rest[1][1], -8, 8)];
    const up = [], fore = [], ca = [], cb = [], R = 6.9, us = [-MU, 0.18, 0.5, 0.82, 1 + MU]; // u: 0 = inner edge .. 1 = outer edge
    const row = (o, d, n, e, wi, wo) => us.map((u) => { const w = lerp(wi, -wo, u); return [o[0] + d[0] * e + n[0] * w, o[1] + d[1] * e + n[1] * w]; });
    for (let i = 0; i <= 8; i++) { const v = lerp(V0, VE, i / 8), e = 13 * f1 + (l1 - 13 * f1) * v / VE, k = clamp((e / f1 - 13) / 47, 0, 1); up.push(row(a, d1, n1, e, lerp(8, 6.6, ease(k * 1.3)), lerp(5.6, 6.6, k))); } // band .. elbow
    const inn = 0.1 * open(d1, d2, 0); for (let i = 0; i <= 5; i++) { const w = 6.6 * (1 - 2 * inn) * sqrt(max(0.0004, 1 - (i / 5) ** 2)); ca.push(row(b, d1, n1, R * i / 5, w, w)); cb.unshift(row(b, d2, n2, -R * i / 5, w, w)); } // both pieces end round at the elbow
    for (let i = 0; i <= 14; i++) { // elbow .. cuff
      const v = lerp(VE, V1, i / 14), k = (v - VE) / (1 - VE), h = tab(WIN, k * 0.98), l = tab(WOUT, k * 0.98), wi = lerp(l, h, wg), wo = lerp(h, l, wg), q = k * k, la = lag[0] * d2[0] + lag[1] * d2[1], ln = lag[0] * n2[0] + lag[1] * n2[1];
      fore.push(us.map((u) => { const w = lerp(wi, -wo, u), e = lerp(li, lo, clamp(u, 0, 1)) * k; const m = ln * q * ease(lerp(u, 1 - u, wg)), i = e + la * q * 0.6; return [b[0] + d2[0] * i + n2[0] * (w + m), b[1] + d2[1] * i + n2[1] * (w + m)]; }));
    }
    const dv = 0.045; return (arm.sg = { list: [[up, V0, VE, 0], [ca, VE, VE + dv, inn], [cb, VE - dv, VE, inn], [fore, VE, V1, 0]], fore, rim: 57 * len });
  }
  function drawArm(r, S, tint) {
    const g = sleeveGrids(r, S), o = { flip: S === 'L', tint }, F = g.fore, c = 4;
    for (const [m, v0, v1, k] of g.list) L.mesh('sleeveN', m, { ...o, uv: [k, SVE(v0), 1 - k, SVE(v1)] });
    const k0 = 0.5 + 0.5 * clamp((g.rim - 4) / D.foreArm, 0, 0.97); // bare forearm from just inside the cuff to the wrist
    L.limbTex('armC', r.arms[S].j, (k) => lerp(8.6, 9.5, k * k), { k0, k1: 1.02, uv: [0, lerp(0.02, 0.955, k0 / 1.02), 1, 0.955], flip: S === 'R', tint });
    drawHand(r, S, tint); L.mesh('sleeveNF', F.slice(c), { ...o, uv: [0, SVE(lerp(VE, V1, c / 14)), 1, 1] });
  }
  function fadeArm(ctx, r, S, a) { // the whole arm at once with opacity a: nothing inside the sleeve shines through
    if (a < 0.004) return; if (a > 0.996) return drawArm(r, S); L.flush(ctx); ctx.save(); ctx.globalAlpha *= a; drawArm(r, S); L.flush(ctx); ctx.restore();
  }

  // ---------------------------------------------------------------- face: skin, eyes, brows and mouth of the design, all on the same face surface
  // a layer cut from the design: box in design pixels; move(x, y) shifts its points there. Beside the cheeks the surface stays nearly level, so the ears turn with the cheeks and do not spread
  const faceAt = (r, h) => r.head(h[0], h[1], r.faceZ(clamp(h[0], -15, 15), h[1]) - 0.4 * max(0, abs(h[0]) - 15));
  function lay(r, name, b, nx, ny, o, move) {
    const g = []; for (let j = 0; j <= ny; j++) { const row = []; for (let i = 0; i <= nx; i++) { let q = [lerp(b[0], b[2], i / nx), lerp(b[1], b[3], j / ny)]; if (move) q = move(q[0], q[1]); const p = faceAt(r, refHead(q[0], q[1])); row.push([p[0], p[1]]); } g.push(row); }
    L.mesh(name, g, o || {});
  }
  // lids of the design: upper and lower edge of the opening; line / laugh = place, width and angle of the painted closed and smiling eye
  const EYES = {
    L: { id: 2, box: [598, 166, 660, 200], iris: [618, 168.5, 646, 196.5], lid: [586, 166, 620, 192], tip: [610, 158, 644, 182], x: [610.6, 614, 618.5, 621, 625, 630, 636, 641, 644, 646.8, 649.6], up: [184.6, 182.2, 180, 178.6, 177.2, 176.4, 176.7, 178.2, 180, 181.6, 183.6], low: [184.6, 187.8, 190.6, 191.6, 191.8, 190.7, 189.3, 187.7, 186.6, 185.5, 183.6], line: [628.4, 189.4, 47, 0.1], laugh: [629, 184.4, 45, 0.08] },
    R: { id: 3, box: [686, 145, 752, 181], iris: [697.8, 152.6, 725.8, 180.6], lid: [728, 145, 754, 171], tip: [726, 146, 742, 168], x: [691, 695, 699, 703, 707, 711, 716, 720, 724, 728, 732.6], up: [174, 170, 166.6, 163, 161, 160.1, 159.9, 160, 160.3, 161, 162.2], low: [174, 175.4, 175.4, 175, 174.8, 174.8, 174.8, 174.3, 173, 170.4, 162.2], line: [712.6, 173.2, 47, -0.1], laugh: [711.6, 168, 45, -0.08] },
  };
  function drawEye(r, S) {
    const q = r.q, E = EYES[S], sm = clamp(q.smileEye, 0, 1), open = clamp(S === 'L' ? q.eyeL : q.eyeR, 0, 1.12) * (1 - ease(sm * 1.15)), shut = clamp(1 - open + clamp(q.lookY, -1, 1) * 0.07 * min(1, open), -0.14, 1), vis = ease((open - 0.1) / 0.2);
    if (vis > 0) {
      // the upper lid slides down to the lower one with its line and lashes; the white is squeezed between them
      const move = (x, y) => { const u = at(E.x, E.up, x), l = at(E.x, E.low, x), d = (l - u) * 0.94 * shut; return [x, y + d * clamp((l - y) / max(0.6, l - u), 0, 1)]; };
      const gx = clamp(q.lookX, -1.2, 1.2) * 5.2, gy = clamp(q.lookY, -1.2, 1.2) * 2.2, mx = (E.iris[0] + E.iris[2]) / 2, my = (E.iris[1] + E.iris[3]) / 2, z = 1 - 0.13 * clamp(q.wide, 0, 1), dx = gx * c0 - gy * s0, dy = gx * s0 + gy * c0; // looks along the tilted eye line
      lay(r, 'dWhite' + S, E.box, 14, 11, { mask: E.id, alpha: vis }, move);
      lay(r, 'dIris' + S, E.iris, 3, 3, { masked: E.id, alpha: vis }, (x, y) => [mx + (x - mx) * z + dx, my + (y - my) * z + dy]);
      lay(r, 'dLash' + S, E.box, 14, 11, { alpha: vis }, move);
    }
    const hp = ease((sm - 0.35) / 0.4), a = min(1, (1 - vis) * 1.6); if (a <= 0) return;
    for (const [n, k, [x, y, w, t]] of [['eyeClosed', 1 - hp, E.line], ['eyeHappy', hp, E.laugh]]) if (k > 0) { const h = refHead(x, y); L.onFace(r, n, h[0], h[1], w * U, { a: t, flip: S === 'R', alpha: a * k }); }
  }
  // over the hair, as in the design: the outer lashes, which go when the eye shuts (the strands that end under them then show their tips), and the brows
  function drawLids(r) {
    for (const S of ['L', 'R']) { const q = r.q, open = clamp(S === 'L' ? q.eyeL : q.eyeR, 0, 1) * (1 - ease(clamp(q.smileEye, 0, 1) * 1.15)); a = ease((open - 0.35) / 0.4); if (a > 0) lay(r, 'dLid' + S, EYES[S].lid, 3, 3, { alpha: a }); const [x0, y0, x1, y1] = EYES[S].tip; if (a < 1) L.mesh('dTip' + S, [0, 1, 2, 3].map((j) => [0, 1, 2, 3].map((i) => { const h = refHead(lerp(x0, x1, i / 3), lerp(y0, y1, j / 3)), p = r.head(h[0] * wideX(r, h[0]), h[1], r.shellZ(h[0], h[1], SHELL) + 0.5); return [p[0], p[1]]; })), { alpha: 1 - a }); }
  }
  function drawBrows(r) {
    const q = r.q; for (const [S, s, b, x, y] of [['L', -1, [586, 151, 654, 165], 632, 157], ['R', 1, [678, 133, 750, 156], 714, 141]]) {
      const an = -s * q.browForm * 0.26, up = -(q.brow * 1.8 + (s > 0 ? r.prop.browR || 0 : 0)) / U / HEAD, inn = -s * q.browForm * 0.7 / U / HEAD, c = cos(an), e = sin(an), dx = inn * c0 - up * s0, dy = inn * s0 + up * c0;
      lay(r, 'dBrow' + S, b, 8, 2, {}, (px, py) => [x + (px - x) * c - (py - y) * e + dx, y + (px - x) * e + (py - y) * c + dy]);
    }
  }
  function drawMouth(r) { // the closed mouth is the design's; the other shapes lie at the same place
    const q = r.q, f = (v) => v * U, m = clamp(q.mouth, 0, 1), op = ease((m - 0.05) / 0.16), sad = ease(-q.form * 3 + 0.1), [x, y] = refHead(680.6, 234), F = (n, yy, w, o) => L.onFace(r, n, x, yy, w, o);
    if (op < 1) { const k = 1 + 0.12 * clamp(q.form - 0.75, 0, 0.25), a = (1 - op) * (1 - sad); if (a > 0) lay(r, 'dMouth', [656, 222, 706, 252], 5, 3, { alpha: a }, (px, py) => [680.6 + (px - 680.6) * k, 234 + (py - 234) * k]); F('mouthSad', y + f(1), f(33), { alpha: (1 - op) * sad }); }
    if (op > 0) { const k = 0.35 + 0.65 * m, w1 = f(37), w2 = f(16), h = w1 * 166 / 323, h2 = w2 * 147 / 103; F('mouthOpen', y + h * k / 2 - h * 0.2, w1 * (0.9 + 0.1 * m), { h, sy: k, alpha: op * (1 - sad) }); F('mouthO', y + h2 * k / 2 - h2 * 0.2, w2, { h: h2, sy: k, alpha: op * sad }); }
  }
  function drawFace(r) { lay(r, 'dFace', [594, 60, 770, 278], 14, 16); drawMouth(r); drawEye(r, 'L'); drawEye(r, 'R'); }
  function drawJewels(r) { // earrings hang from the ear lobes
    [['L', 612.5, 222, 62], ['R', 749, 201, 64]].forEach(([S, x, y, l], i) => { const a = faceAt(r, refHead(x, y)), n = l * U * HEAD; L.strip('dJewel' + S, swing(r.mem.ear[i], [a, [a[0], a[1] + n / 2], [a[0], a[1] + n]], r.S), 9.5 * U * HEAD, { rows: 8, flip: true }); });
  }

  // ---------------------------------------------------------------- stage props and small effects
  function drawMic(r) {
    const k = r.prop.mic || 0; if (k < 0.01) return; const q = mic(r.py, r.prop.tilt, ease(k)), al = min(1, k * 1.8), top = q.at(1 - 17.5 / q.h), n = [cos(q.a), sin(q.a)], row = (p, w) => [[p[0] - n[0] * w, p[1] - n[1] * w], [p[0] + n[0] * w, p[1] + n[1] * w]], base = q.at(26 / q.h);
    L.mesh('micStand', [row(top, 17), row(base, 17)], { uv: [0, 0, 1, 0.8], alpha: al }); L.mesh('micStand', [row(base, 17), row(q.foot, 17)], { uv: [0, 0.8, 1, 1], alpha: al });
    L.sprite('mic', q.top, 23, q.a + 0.12, { ay: 0.42, alpha: al });
  }
  function drawNotes(r) { const k = r.prop.notes || 0; if (k < 0.01) return; const o = r.head(-24, -2, 0); for (let i = 0; i < 6; i++) { const v = (r.t * 0.3 + i / 6) % 1, a = k * sin(PI * v) ** 0.8, z = 0.65 + 0.45 * ease(v * 3); L.sprite(i % 2 ? 'note' : 'notes', [o[0] - 12 - v * 44 + sin(v * 7 + i * 2.1) * 12, o[1] - 4 - v * 86], (i % 2 ? 12 : 17) * z, sin(v * 6 + i) * 0.2, { alpha: a }); } }
  function drawDizzy(ctx, r) { const k = r.prop.dizzy || 0; if (k < 0.01) return; L.flush(ctx); ctx.save(); ctx.globalAlpha = min(1, k); for (let i = 0; i < 4; i++) { const a = r.t * 4 + i * PI / 2, p = r.head(cos(a) * 29, -40 + sin(a) * 7, 0), z = 3.6 + sin(a); ctx.beginPath(); for (let j = 0; j < 8; j++) { const u = j * PI / 4, q = j % 2 ? z * 0.4 : z * 1.5; ctx.lineTo(p[0] + cos(u) * q, p[1] + sin(u) * q); } ctx.closePath(); L.ink(ctx, '#f3cf6e', '#8a5a20', 0.8); } ctx.restore(); }

  function draw(ctx, r) {
    if (r.I.still) r.prop = { hipX: -3.7, hipT: 0.6, bL: -0.41, bR: 0.41, ...r.prop }; refit(r, r.prop); // the bare rest pose stands as in the design too
    const { arms, legs } = r, front = {}, top = {}, both = ['L', 'R']; // front / top: how far an arm lies in front of the body / of face and hair
    for (const S of both) { front[S] = ease((arms[S].z + 15) / 12) * (1 - ease((sin(r.q.bodyYaw) * arms[S].s - 0.12) / 0.3)); /* the arm on the far side of a turned body stays behind it */ top[S] = front[S] * max(clamp((r.prop['up' + S] || 0) * 1.6, 0, 1), ease((r.neck[1] + 61 - arms[S].wrist[1]) / 9)); }
    flyStep(r); drawBackHair(r);
    for (const S of both) if (front[S] < 0.996) { const k = 1 - 0.12 * clamp(-arms[S].z / 40, 0, 1); drawArm(r, S, [k, k, k]); }
    drawSkirtBack(r);
    for (const p of legs.L.kneel + legs.R.kneel > 0.04 ? [1, 2] : [3]) for (const S of ['L', 'R'].sort((a, b) => legs[a].z - legs[b].z)) drawLeg(r, S, p); // on her knees both lower legs lie behind the thighs
    drawSkirt(r); drawTorso(r); drawNeck(r);
    for (const S of both) if (top[S] < 0.996) fadeArm(ctx, r, S, front[S]);
    drawFace(r); drawHair(r); drawLids(r); drawBrows(r); drawJewels(r); drawMess(r); drawMic(r);
    for (const S of both) fadeArm(ctx, r, S, top[S]);
    drawNotes(r); drawDizzy(ctx, r);
    return { special: r.head(-22, -14, 0) };
  }
  // rest pose: the stance and the tilted head of the design
  const rest = { roll: ROLL0, La: 0.16, Lf: 0.03, Lea: 0.52, Lef: 0.17, Ra: 0.16, Rf: 0.03, Rea: 0.52, Ref: 0.17, LLa: 0.005, RLf: 0.04, RLk: 0.08, RLa: 0.25 };
  L.register('reika', { dims: D, rest, height: 446, init, pose, motions, draw });
})();
