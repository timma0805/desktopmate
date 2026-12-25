// Sayo: the quiet night-desk librarian. Painted layers (characters/sayo/parts) over the live skeleton.
// Hands are placed with inverse kinematics on targets given in body units and face units, so they reach what they touch.
(function () {
  const { sin, cos, abs, min, max, PI, hypot } = Math;
  const D = { headUp: 42.5, headW: 26, headH: 28.5, neckY: -360, shoulderY: -349, shoulderW: 31, hipY: -240, hipW: 17, thigh: 112, shin: 100, ankle: 28, kneeR: 13, upperArm: 64, foreArm: 60, seat: 20, faceDepth: 0.5 };
  const DD = { ...Live.DIMS, ...D }, { env, ease, lerp, lerpP, clamp } = Live;
  const win = (t, a, b, i, o) => env(t - a, b - a, i, o); // 0 -> 1 -> 0 between the times a and b
  const HIP = DD.hipY - DD.shoulderY, FINGER = 31; // wrist to fingertip

  // ================================================================ inverse kinematics
  // put the wrist of arm S on the 3D point w (k = blend from the current pose). pole = where the elbow points: [out, down, front, 1 / -1 = the forearm rises on the outer / inner side]
  function ik(g, S, w, k, pole, rg) {
    if (k <= 0) return;
    const s = S === 'L' ? -1 : 1, U = DD.upperArm, F = DD.foreArm, by = g.bodyYaw, n = g.lean * 0.8, p = pole || [0.5, 0.8, -0.35];
    let a, f, ea, ef, shr = 0;
    for (let it = 0; it < 3; it++) {
      const sh = rg.body3(s * DD.shoulderW, DD.shoulderY - shr, 0), o = [w[0] - sh[0], w[1] - sh[1], w[2] - sh[2]];
      const x = o[0] * cos(n) + o[1] * sin(n), y = o[1] * cos(n) - o[0] * sin(n), T = [x * cos(by) - o[2] * sin(by), y, x * sin(by) + o[2] * cos(by)];
      const d = hypot(...T) || 1, L = clamp(d, abs(U - F) + 8, (U + F) * 0.997), u = T.map((v) => v / d), P3 = [s * p[0], p[1], p[2]], dt = P3[0] * u[0] + P3[1] * u[1] + P3[2] * u[2];
      const q = P3.map((v, i) => v - u[i] * dt), ql = hypot(...q) || 1, ca = clamp((U * U + L * L - F * F) / (2 * U * L), -1, 1), sa = Math.sqrt(1 - ca * ca);
      const e = u.map((v, i) => v * ca + (q[i] / ql) * sa), h = u.map((v, i) => (v * L - e[i] * U) / F);
      a = Math.atan2(s * e[0], e[1]); f = Math.asin(clamp(e[2], -1, 1)); ea = Math.atan2(s * h[0], h[1]); if (p[3] > 0 && ea < 0) ea += 2 * PI; if (p[3] < 0 && ea > 0) ea -= 2 * PI; ef = Math.asin(clamp(h[2], -1, 1));
      shr = max(0, a - 1.1) * 5;
    }
    g[S + 'a'] = lerp(g[S + 'a'], a, k); g[S + 'f'] = lerp(g[S + 'f'], f, k); g[S + 'ea'] = lerp(g[S + 'ea'], ea, k); g[S + 'ef'] = lerp(g[S + 'ef'], ef, k);
  }
  // wrist on the body: x in shoulder widths (-1..1, screen side), y 0 = shoulder .. 1 = hip, z in px towards the viewer
  function onBody(g, S, x, y, z, k, pole) { if (k <= 0) return; const r = Live.solve(DD, g); ik(g, S, r.body3(x * DD.shoulderW, DD.shoulderY + y * HIP, z), k, pole, r); }
  // fingertip (reach px beyond the wrist, along the forearm) on a face point; x, y in head half-widths / half-heights
  function onFace(g, S, x, y, z, k, reach = FINGER, pole = [0.6, 0.9, 0.1]) {
    if (k <= 0) return; const r = Live.solve(DD, g), p = r.face(x * DD.headW, y * DD.headH, 0), s = S === 'L' ? -1 : 1, c = { ...g }; let dx = -s * 0.45, dy = -0.9;
    for (let i = 0; i < 4; i++) { const w = [p[0] - dx * reach, p[1] - dy * reach - z * 0.26, z]; if (i === 3) { ik(g, S, w, k, pole, r); return; } ik(c, S, w, 1, pole, r); const a = Live.solve(DD, c).arms[S].ang; dx = cos(a); dy = sin(a); }
  }

  // ================================================================ building blocks
  function handsTogether(g, k, y = 0.9, z = 30) { onBody(g, 'R', 0.5, y + 0.03, z, k); onBody(g, 'L', -0.44, y, z + 3, k); }
  const inLap = (g, k) => { onBody(g, 'R', 0.52, 0.86, 36, k); onBody(g, 'L', -0.46, 0.83, 40, k); };
  function toGlasses(g, S, k, dy = 0) { onFace(g, S, S === 'L' ? -0.79 : 0.67, (S === 'L' ? 0.22 : 0.13) + dy / DD.headH, 34, k, FINGER - 1, [0.75, 0.8, 0.1]); if (k > 0.4) g.hands[S] = 'hold'; }
  const eyes = (g, v, k = 1) => { g.eyeL = lerp(g.eyeL, v, k); g.eyeR = lerp(g.eyeR, v, k); };
  const add = (g, o, k) => { for (const n in o) g[n] += o[n] * k; };
  const set = (g, o, k) => { for (const n in o) g[n] = lerp(g[n], o[n], k); };

  // ================================================================ personality on top of the shared states
  // extra channels in g.prop: slip (glasses slide down), askew (glasses knocked crooked), glint (light runs over the lenses, 0..1)
  function pose(g, I, t, A) {
    const st = I.st, seated = I.support && !['drag', 'fall', 'walk'].includes(st);
    g.prop.glint = ease((t % 7.3) / 0.9) * ease((7.3 - (t % 7.3)) / 3);
    g.form = 0.15; g.blush = 0.25; g.sway *= 0.55; // small and calm; the resting face is the face of the design picture
    if (seated) {
      const f = sin(t * 1.5) * 0.045, f2 = sin(t * 1.5 + 2.4) * 0.045, tap = max(0, sin(t * 0.55)) ** 4 * sin(t * 5) * 0.07;
      Live.leg(g, 'L', 1.33, 1.6 + f, -0.03); Live.leg(g, 'R', 1.33, 1.64 + f2 + tap, -0.03); g.bodyPitch += 0.05; g.lean *= 0.5; g.roll += 0.03;
    }
    if (I.look && st !== 'sleep' && st !== 'walk') { // looked at: turns to you and meets the gaze; now and then only her eyes slip aside and come back
      const away = win(t % 9, 5, 6.7, 0.4, 0.5), d = I.lookX > 0 ? -1 : 1; g.lookX = lerp(g.lookX, d * 0.5, away); g.lookY = lerp(g.lookY, 0.5, away); g.pitch += 0.04 * away; g.blush += 0.3 * away;
    }
    if (st === 'walk') {
      const ph = I.walkPhase * 0.62, d = I.facing;
      for (const [S, o] of [['L', 0], ['R', PI]]) { // short, quiet steps
        const s = sin(ph + o), c = cos(ph + o), O = S === 'L' ? 'R' : 'L';
        Live.leg(g, S, s * 0.36 + 0.07, max(0, c) ** 1.4 * 0.6 + 0.06, 0); Live.arm(g, O, 0.2, s * 0.24 + 0.08, 0.1, s * 0.3 + 0.36);
      }
      g.bodyYaw = 0.62 * d; g.yaw = 0.02 * d; g.rise = abs(cos(ph)) * 0.9; g.lean = 0.02 * d; g.bodyPitch = 0.04; g.roll = sin(ph) * 0.018; g.pitch = 0.11; g.lookY = 0.15; g.form = 0.15;
    } else if (st === 'sleep') {
      const b = sin(t * 1.25); inLap(g, 1); g.prop.slip = 1; g.roll = 0.17 + b * 0.02; g.pitch = 0.25 + b * 0.03; g.yaw = 0.14; g.bodyPitch = 0.1 + b * 0.015; eyes(g, 0); g.mouth = 0.02 + max(0, b) * 0.03; g.blush = 0.45;
    } else if (st === 'drag' || st === 'fall') { // goes quiet and stiff, one hand on her glasses
      const fall = st === 'fall', q = sin(t * 6), d = I.dragAng || 0, hi = fall && I.high;
      Live.leg(g, 'L', 0.2 + q * 0.03 + d * 0.1, 0.46 + q * 0.05, 0.0); Live.leg(g, 'R', 0.32 - q * 0.03 + d * 0.1, 0.66 - q * 0.05, 0.0);
      g.yaw = -0.12; g.pitch = 0.1; g.roll = -0.04 - d * 0.25; g.bodyPitch = 0.05; g.lookX = -0.35; g.lookY = 0.45;
      g.wide = fall ? 0.7 : 0.35; g.brow = 0.35; g.browForm = -0.85; g.form = -0.35; g.mouth = max(I.talk || 0, fall ? 0.22 : 0.04); g.blush = 0.5; eyes(g, hi ? 0.12 : 1);
      toGlasses(g, 'R', 1); if (hi) { toGlasses(g, 'L', 1); g.hands.L = g.hands.R = 'hold'; } else { onBody(g, 'L', 0.0, 0.5, 34, 1); g.hands.L = 'fist'; }
    } else if (st === 'land') {
      const k = env(I.stT, I.high ? 1.1 : 0.6, 0.06, 0.45) * (I.high ? 1.5 : 0.62);
      if (!seated) { Live.leg(g, 'L', 0.75 * k, 1.35 * k, 0.03); Live.leg(g, 'R', 0.75 * k, 1.35 * k, 0.03); g.bodyPitch = 0.2 * k; }
      toGlasses(g, 'R', 1); onBody(g, 'L', -0.2, 0.6, 32, 1); eyes(g, 0.3);
    } else if (st === 'pat') { // shrinks a little, hides in her collar, does not move away
      const k = ease(I.stT / 0.45); if (seated) inLap(g, 1); else handsTogether(g, 1);
      g.roll = lerp(g.roll, 0.07 + sin(t * 3.4) * 0.045, k); g.pitch = 0.15 * k; g.smileEye = 0.95 * k; g.blush = 0.25 + 0.7 * k; g.form = 0.15 + 0.75 * k; g.browForm = -0.3 * k; g.prop.slip = 0.3 * k;
      onBody(g, 'L', -0.36, 0.42, 36, k); onBody(g, 'R', 0.44, 0.47, 33, k); if (k > 0.4) g.hands.L = g.hands.R = 'fist';
    } else if (seated) inLap(g, 1); else handsTogether(g, 1);
  }

  // ================================================================ motions
  const motions = {
    // small bow, then looks up with an almost hidden smile
    greet: { dur: 2.8, pose(g, t) {
      const inh = win(t, 0, 0.55, 0.25, 0.3), bow = win(t, 0.3, 1.65, 0.5, 0.55), up = win(t, 1.45, 2.8, 0.45, 0.5);
      add(g, { pitch: -0.05, rise: 1.5 }, inh); add(g, { bodyPitch: 0.34, pitch: 0.22 }, bow); set(g, { yaw: 0, lookX: 0, lookY: 0 }, max(bow, up));
      eyes(g, 0, bow); add(g, { roll: 0.1, form: 0.55, blush: 0.25, brow: 0.2 }, up); g.smileEye = max(g.smileEye, win(t, 1.75, 2.75, 0.3, 0.35)); if (bow > 0) handsTogether(g, bow, 0.92, 31);
    } },
    // sleeve-covered hand comes up beside the shoulder and waves from the wrist
    wave: { dur: 2.4, pose(g, t) {
      const k = win(t, 0.12, 2.4, 0.42, 0.55), dip = win(t, 0, 0.35, 0.12, 0.2), w = sin((t - 0.45) * 8.5) * win(t, 0.4, 2.05, 0.3, 0.4);
      add(g, { pitch: 0.05 }, dip); onBody(g, 'R', 1.75 + w * 0.12, 0.13, 34, k, [0.5, 1, 0, -1]); g.Rea += w * 0.16; if (k > 0.35) g.hands.R = 'open';
      onBody(g, 'L', 0.1, 0.62, 33, k);
      add(g, { roll: 0.1, blush: 0.25, form: 0.45, brow: 0.25 }, k); set(g, { yaw: 0.05, lookX: 0, lookY: 0 }, k); g.smileEye = max(g.smileEye, win(t, 0.95, 2.2, 0.3, 0.35));
    } },
    // small start, hides behind her sleeve and looks away, then peeks back
    click2: { dur: 3, pose(g, t) {
      const st = win(t, 0, 0.7, 0.12, 0.4), h = win(t, 0.18, 2.95, 0.42, 0.6), aw = win(t, 0.4, 1.75, 0.35, 0.4), pk = win(t, 1.6, 2.8, 0.35, 0.45);
      add(g, { rise: 2.5, brow: 0.7, wide: 0.7, pitch: -0.05 }, st); eyes(g, 1.08, st);
      add(g, { roll: -0.05, pitch: 0.07, blush: 0.65, browForm: -0.55 }, h); set(g, { yaw: -0.34, lookX: -0.8, lookY: 0.4 }, aw); set(g, { yaw: -0.1, lookX: 0.35, lookY: -0.05 }, pk); add(g, { form: 0.5 }, pk);
      onFace(g, 'R', 0.02, 0.62, 38, h, 21, [1, 0.3, 0]); if (h > 0.4) g.hands.R = 'fist'; onBody(g, 'L', 0.1, 0.62, 33, h);
    } },
    // while speaking: one palm opens a little, returns to the other hand
    talk1: { dur: 3, pose(g, t) {
      const k = win(t, 0.1, 3, 0.5, 0.65), a = win(t, 0.35, 1.5, 0.4, 0.5), b = win(t, 1.35, 2.6, 0.4, 0.5);
      onBody(g, 'R', 1.95 + a * 0.35 + b * 0.05, 0.56 - a * 0.14 - b * 0.02, 34, k, [0.2, 1, -0.5]); if (k > 0.4) g.hands.R = 'open'; onBody(g, 'L', -0.2, 0.72, 32, k);
      add(g, { roll: 0.07, yaw: 0.06, brow: 0.25 }, a); add(g, { roll: -0.05, pitch: 0.07, form: 0.25 }, b); add(g, { bodyPitch: 0.03 }, k);
    } },
    // pushes her glasses up with a fingertip; the lenses catch the light
    idle1: { dur: 3.6, pose(g, t) {
      const sl = win(t, 0, 1.25, 0.6, 0.3), k = win(t, 0.55, 2.6, 0.55, 0.65), push = win(t, 1.15, 2.1, 0.2, 0.5), nod = win(t, 2.0, 3.5, 0.45, 0.6);
      add(g, { pitch: 0.11 }, sl); set(g, { lookY: 0.55, lookX: 0 }, sl); g.prop.slip = lerp(0.8 * sl, 0, push); toGlasses(g, 'R', k, -2.5 * push + 3 * sl);
      onBody(g, 'L', 0.1, 0.66, 32, k); add(g, { pitch: -0.05, yaw: -0.06 }, push); eyes(g, 0.35, push * 0.8); g.prop.glint = ease((t - 1.35) / 0.9) * (1 - ease((t - 2.6) / 0.9)); add(g, { form: 0.3, roll: 0.05 }, nod);
    } },
    // tucks a strand of hair behind her ear, eyes lowered
    idle2: { dur: 3.8, pose(g, t) {
      const k = win(t, 0.2, 2.9, 0.65, 0.7), sw = ease((t - 0.95) / 0.8) * (1 - ease((t - 2.7) / 0.8)), aft = win(t, 2.3, 3.8, 0.5, 0.6);
      onFace(g, 'L', -(0.72 + sw * 0.3), -0.1 + sw * 0.35, 32 - sw * 6, k, 28, [0.85, 0.6, 0.1]); onBody(g, 'R', 0.15, 0.7, 32, k);
      add(g, { roll: -0.11, pitch: 0.08, yaw: 0.14, blush: 0.12 }, k); set(g, { lookX: 0.45, lookY: 0.55 }, k); eyes(g, 0.62, k); add(g, { form: 0.35 }, aft); set(g, { lookX: 0, lookY: 0 }, aft);
    } },
    // looks up and joins three stars with her fingertip
    idle3: { dur: 4.4, pose(g, t) {
      const k = win(t, 0.35, 3.7, 0.7, 0.75), u = win(t, 0.05, 4.1, 0.6, 0.8), a = ease((t - 1.25) / 0.55), b = ease((t - 2.1) / 0.55), sm = win(t, 2.3, 4.3, 0.6, 0.7);
      onBody(g, 'R', 2.35 - a * 0.5 + b * 0.9, -0.3 - a * 0.14 + b * 0.03, 34, k, [0.7, 0.9, 0, 1]); if (k > 0.4) g.hands.R = 'point'; onBody(g, 'L', -0.15, 0.5, 34, k); if (k > 0.4) g.hands.L = 'fist';
      add(g, { pitch: -0.18, yaw: 0.24 - a * 0.05 + b * 0.08, roll: 0.06, lean: 0.02, brow: 0.4 }, u); set(g, { lookX: 0.55 - a * 0.2 + b * 0.3, lookY: -0.7 }, u); eyes(g, 1.02, u); add(g, { form: 0.45 }, sm); g.prop.trace = k;
    } },
    // pulls the cuffs over her fingers and warms them with her breath (works seated)
    sit1: { dur: 4, pose(g, t) {
      const k = win(t, 0.1, 3.9, 0.7, 0.8), rub = sin(t * 9) * win(t, 0.7, 1.6, 0.25, 0.3), br = win(t, 1.55, 2.6, 0.35, 0.4), up = k * ease((t - 1.0) / 0.6) * (1 - ease((t - 2.75) / 0.7)), hap = win(t, 2.6, 3.9, 0.45, 0.6);
      onBody(g, 'L', -0.42, 0.45 + rub * 0.018, 36, k); onBody(g, 'R', 0.44, 0.46 - rub * 0.018, 34, k); onFace(g, 'L', -0.12, 1.12, 38, up, 21); onFace(g, 'R', 0.14, 1.12, 36, up, 21);
      if (k > 0.4) g.hands.L = g.hands.R = 'fist'; add(g, { pitch: 0.1, rise: g.sit > 0.5 ? 0 : -0.4 }, up); eyes(g, 0, br); g.mouth = max(g.mouth, br * 0.3); add(g, { blush: 0.25 }, k); add(g, { roll: 0.09, form: 0.5 }, hap); g.smileEye = max(g.smileEye, hap);
    } },
    // eyes stay shut: one arm stretches up beside the head with a yawn, the other hand rests on her chest, then rubs an eye under the glasses; the eyes open slowly
    wake: { dur: 3.5, pose(g, t) {
      const st = win(t, 0.15, 2.05, 0.5, 0.6), h = ease((t - 0.5) / 0.65) * (1 - ease((t - 1.5) / 0.5)), yawn = win(t, 0.6, 1.8, 0.4, 0.45), lh = win(t, 0.15, 3.05, 0.5, 0.55), rub = lh * ease((t - 1.6) / 0.45) * (1 - ease((t - 2.5) / 0.45)), w = sin(t * 13) * win(t, 1.95, 2.6, 0.15, 0.2), open = ease((t - 2.5) / 0.6), end = win(t, 2.65, 3.5, 0.35, 0.4), sleepy = 1 - ease((t - 0.1) / 0.8);
      set(g, { pitch: 0.2, roll: 0.13 }, sleepy); add(g, { lean: -0.045, roll: -0.05, pitch: -0.08, rise: g.sit > 0.5 ? 0 : 2.5, brow: 0.5 }, h); add(g, { pitch: 0.08, roll: -0.06 }, rub);
      onBody(g, 'R', 1.6 + h * 0.45 + 0.02 * h * sin(t * 7), 0.2 - h * 1.13, 34 - h * 12, st, [0.7, 0.9, 0, -1]);
      onBody(g, 'L', -0.05, 0.42, 34, lh); onFace(g, 'L', -0.48 + w * 0.05, 0.24, 38, rub, 22, [0.8, 0.8, 0]); if (lh > 0.4) g.hands.L = 'fist';
      g.prop.slip = 0.8 * (1 - ease((t - 2.4) / 0.5)) * (1 - 0.7 * rub); g.mouth = max(g.mouth, yawn * 0.72); g.form = lerp(g.form, -0.6, yawn);
      const v = open * (1 - 0.8 * win(t, 2.98, 3.28, 0.12, 0.15)); g.eyeL = v * 0.96; g.eyeR = v; g.lookX = g.lookY = 0; add(g, { form: 0.35, roll: 0.06, blush: 0.2 }, end);
    } },
    // almost silent landing: soft knees, checks around, straightens her glasses
    dropLow: { dur: 1.5, pose(g, t) {
      const kn = env(t, 0.75, 0.14, 0.45), gl = win(t, 0.0, 1.35, 0.15, 0.5), push = win(t, 0.6, 1.1, 0.18, 0.3);
      Live.leg(g, 'L', 0.62 * kn, 1.15 * kn, 0.03); Live.leg(g, 'R', 0.62 * kn, 1.15 * kn, 0.03); add(g, { bodyPitch: 0.13, pitch: 0.1 }, kn); toGlasses(g, 'R', gl, -2.5 * push); onBody(g, 'L', -0.1, 0.66, 33, gl);
      eyes(g, 0.1, kn); g.prop.slip = lerp(0.6 * (1 - ease((t - 0.6) / 0.25)), 0, push); add(g, { yaw: -0.12, form: 0.35, roll: 0.05 }, win(t, 0.7, 1.5, 0.25, 0.3)); g.prop.glint = ease((t - 0.7) / 0.6) * (1 - ease((t - 1.3) / 0.2));
    } },
    // sinks to the floor, sits stunned with crooked glasses, then sets them right with both hands and gets up
    dropHigh: { dur: 3.6, pose(g, t) {
      const dn = ease((t + 0.12) / 0.5) * (1 - ease((t - 2.55) / 0.8)), daze = win(t, 0.25, 1.9, 0.4, 0.6), fix = win(t, 1.45, 2.95, 0.5, 0.6), set1 = ease((t - 1.95) / 0.55), bob = sin(t * 5.2) * daze, imp = env(t, 0.5, 0.08, 0.35);
      Live.leg(g, 'L', 1.38 * dn, 2.85 * dn, 0.02 + 0.06 * dn); Live.leg(g, 'R', 1.38 * dn, 2.85 * dn, 0.02 + 0.06 * dn);
      add(g, { bodyPitch: 0.2, pitch: 0.12 }, imp); add(g, { bodyPitch: 0.07 }, dn); g.rise = 0;
      g.roll += bob * 0.1; g.lean += sin(t * 5.2 - 0.7) * 0.045 * daze; g.lookX = lerp(g.lookX, sin(t * 6.5) * 0.7, daze); g.lookY = lerp(g.lookY, cos(t * 6.5) * 0.5, daze);
      onBody(g, 'L', -1.3, 0.92, 26, dn); onBody(g, 'R', 1.3, 0.92, 26, dn); toGlasses(g, 'L', fix, 2 - 3 * set1); toGlasses(g, 'R', fix, 2 - 3 * set1);
      g.prop.askew = ease((t + 0.05) / 0.2) * (1 - set1); g.prop.slip = 0.5 * (1 - set1); g.prop.dizzy = daze; eyes(g, 0.75, daze); eyes(g, 0, max(imp, win(t, 1.85, 2.5, 0.25, 0.25)));
      set(g, { browForm: -0.9, brow: 0.35, form: -0.4 }, daze); g.mouth = max(g.mouth, 0.16 * daze); add(g, { blush: 0.4 }, dn); g.prop.glint = ease((t - 2.45) / 0.7) * (1 - ease((t - 3.2) / 0.35)); add(g, { form: 0.25 }, win(t, 2.5, 3.6, 0.4, 0.4));
    } },
    // A page of stars. prop: book (size), open, page (0..1 = one turned leaf), stars (rise out of the page), lines (constellation is drawn)
    special: { dur: 6, pose(g, t) {
      const bk = win(t, 0.12, 5.95, 0.5, 0.45), op = win(t, 0.7, 5.35, 0.55, 0.55), up = win(t, 1.3, 4.35, 0.6, 0.6), w = win(t, 1.5, 4.0, 0.55, 0.5), pk = win(t, 3.95, 5.4, 0.5, 0.5), look = win(t, 0.35, 1.7, 0.4, 0.45);
      const p = g.prop, y = 0.5 - pk * 0.69 + (1 - bk) * 0.14, wd = 0.82 + 0.42 * op + 0.3 * pk, z = 42; p.book = bk; p.open = op; p.page = ease((t - 1.05) / 0.75) * (1 - ease((t - 5.5) / 0.3)); p.stars = up; p.lines = win(t, 2.0, 4.2, 1.0, 0.45); p.glint = up * (0.35 + 0.25 * sin(t * 1.6));
      onBody(g, 'L', -wd, y, z, bk, [0.8, 0.8, -0.1]); onBody(g, 'R', wd, y, z, bk, [0.8, 0.8, -0.1]);
      add(g, { pitch: 0.16, roll: -0.03 }, look); set(g, { lookX: 0.1, lookY: 0.8 }, look); // reads
      add(g, { pitch: -0.12, yaw: 0.36, roll: 0.06, brow: 0.45, wide: 0.15 }, w); set(g, { lookX: 0.6 + sin(t * 2.2) * 0.12, lookY: -0.5 }, w); eyes(g, 1.05, w); add(g, { form: 0.35 }, w); // watches
      add(g, { pitch: 0.08, roll: 0.08, blush: 0.45, form: 0.7 }, pk); set(g, { yaw: 0, lookX: 0, lookY: -0.1 }, pk); g.smileEye = max(g.smileEye, win(t, 4.55, 5.55, 0.3, 0.35)); // peeks over the cover
    } },
  };

  // ================================================================ painted parts, one function each
  const LYRA = { p: [[12, -31, 15], [-6, -25, 9], [4, -12, 10], [-14, -5, 9], [-8, 25, 12], [11, 19, 12]], l: [[0, 1], [1, 2], [0, 2], [2, 3], [3, 4], [4, 5], [5, 2]] };
  // chain update that is carried along with its root (0 = lags fully, 1 = moves with it), so a quick crouch cannot throw ribbons over
  const pull = (c, rest, S, keep) => { if (c.p && c.r0 && !S.reset) for (let i = 1; i < c.p.length; i++) { c.p[i][0] += (rest[0][0] - c.r0[0]) * keep; c.p[i][1] += (rest[0][1] - c.r0[1]) * keep; } c.r0 = [rest[0][0], rest[0][1]]; return c.update(rest, S); };
  const lag = (c, rest, S) => { const p = pull(c, rest, S, 0.8); return p.map((q, i) => [q[0] - rest[i][0], q[1] - rest[i][1]]); }; // how far a chain hangs behind its rest shape
  // The head is cut from the design picture (characters/sayo/source/prep): boxes are pixels of design.png, HS = units per pixel on the head, BS on the body
  const HS = 0.2473, BS = 0.2208, BOX = {
    faceBase: [560, 62, 788, 312], hairShade: [590, 104, 756, 262], eyeWhiteL: [592, 184, 654, 232], eyeWhiteR: [694, 178, 756, 226], irisL: [610.95, 188, 646.95, 228], irisR: [703.5, 182, 739.5, 222], eyeFoldL: [592, 184, 654, 232], eyeFoldR: [694, 178, 756, 226],
    eyeLowL: [592, 184, 654, 232], eyeLowR: [694, 178, 756, 226], eyeLashL: [592, 184, 654, 232], eyeLashR: [694, 178, 756, 226], browL: [592, 160, 652, 186], browR: [686, 156, 756, 180], mouthRef: [662, 262, 694, 280], glassesRef: [584, 180, 764, 256], glassesFull: [584, 180, 764, 256], fxLens: [584, 180, 764, 256],
    hairFront: [504, 14, 858, 686], hairBack: [290, 6, 1070, 816], braidFit: [752, 90, 802, 316], starFit: [774, 308, 804, 344],
    neckFit: [628, 264, 732, 364], bowFit: [624, 340, 736, 414], tailFit: [634, 364, 724, 564], pendantFit: [618, 348, 742, 486],
  };
  const hu = (x) => (x - 680) * HS, hv = (y) => (y - 305) * HS + 28, at1 = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) return lerp(T[i - 1][1], T[i][1], (x - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return T[T.length - 1][1]; };
  // picture `name` drawn through f(x, y), x and y in design pixels
  const put = (L, name, f, nx, ny, o) => { const b = BOX[name], g = []; for (let j = 0; j <= ny; j++) { const y = lerp(b[1], b[3], j / ny), row = []; for (let i = 0; i <= nx; i++) row.push(f(lerp(b[0], b[2], i / nx), y)); g.push(row); } L.mesh(name, g, o); };
  // displacement of a chain against its rest shape, growing softly up to m so that nothing folds over; result: function of k = 0 (root) .. 1 (tip)
  const sway = (c, rest, S, keep, m) => { const p = pull(c, rest, S, keep), n = p.length - 1, d = p.map((q, i) => { const M = m * i / n + 0.01, x = q[0] - rest[i][0], y = q[1] - rest[i][1], l = hypot(x, y) || 0.001, f = M * Math.tanh(l / M) / l; return [x * f, y * f]; }); return (k) => { const f = clamp(k, 0, 0.9999) * n, i = Math.floor(f), u = f - i; return [lerp(d[i][0], d[i + 1][0], u), lerp(d[i][1], d[i + 1][1], u)]; }; };
  // lids in design pixels: edge of the upper lash and line of the lower lid, by x
  const EYE = {
    L: { up: [[595, 209], [603, 211.5], [606.6, 208.4], [611.5, 204], [617, 200.9], [624, 199.2], [628, 198.8], [633, 199.1], [637, 200], [641, 201.6], [645, 204.4], [649, 207.6], [653, 210]], lo: [[595, 213], [604.6, 214], [608.4, 219.8], [613.6, 224.1], [617, 225.1], [621, 224.9], [630, 223.6], [639, 221.8], [642.4, 220.8], [645.2, 218.2], [649, 212.6], [653, 211]], c: [628.9, 208], out: -1 },
    R: { up: [[695, 206], [699, 203.6], [703, 201.2], [706, 199], [709, 197.2], [712, 195.6], [716, 194.3], [720, 193.8], [725, 194], [732, 195.2], [738, 197.4], [742.8, 200.6], [745.4, 204.4], [752, 204]], lo: [[695, 207], [702, 207.6], [704.8, 211.8], [707.2, 214.8], [710, 216.6], [717, 217.7], [725, 218.1], [732, 218.2], [738, 215], [741, 212.4], [743.4, 209.4], [746, 205.4], [752, 205]], c: [721.5, 202], out: 1 },
  };
  const P = {
    // one frame of the head: where a design pixel of the face, the front hair and the back hair lies. The front hair is a slightly larger shell than the face, so it turns with it;
    // the crown behind it follows, the back hair hangs behind the neck and shifts a little the other way. Below the ears hair passes over to the body.
    prepare(r, L) {
      const S = r.S, m = r.mem, C = P.chest(r); r.F = (x, y, d) => r.face(hu(x), hv(y), d);
      const body = (x, y, z) => C((x - 680) * BS, (y - 2008) * BS - z * 0.26, z);
      const front = (x, y) => { const a = hu(x), b = hv(y), u = r.head(a, b, r.shellZ(a, b, 1.22) + 1), w = ease((b - 8) / 52); return w > 0 ? lerpP(u, body(x, y, 14), w) : u; };
      const back = (x, y) => { const a = hu(x), b = hv(y), w = ease((b + 14) / 30), e = 1 - ease((abs(a) - 14) / 22), u = r.head(a, b, lerp(r.shellZ(a, b, 1.26) * 0.86, -2 - 8 * e, w)), h = ease((b - 6) / 62); return h > 0 ? lerpP(u, body(x, y, -12), h) : u; };
      const Fy = [270, 370, 470, 570, 680], sL = sway(m.lockL, Fy.map((y, i) => front([592, 584, 562, 544, 552][i], y)), S, 0.72, 17), sR = sway(m.lockR, Fy.map((y, i) => front([758, 768, 788, 808, 808][i], y)), S, 0.72, 17), fr = m.fringe ? sway(m.fringe, [90, 150, 210].map((y) => front(674, y)), S, 0.86, 1.6) : null;
      r.hairAt = (x, y) => { const p = front(x, y), k = clamp((y - 270) / 410, 0, 1), c = 1 - ease((abs(x - 674) - 46) / 24), d = k > 0 ? (x < 680 ? sL : sR)(k) : [0, 0], q = c > 0 && y > 90 ? fr((y - 90) / 120) : [0, 0]; return [p[0] + d[0] + q[0] * c, p[1] + d[1] + q[1] * c]; };
      const X = [325, 443, 562, 680, 798, 917, 1035], Y = [120, 250, 390, 530, 670, 810], W = m.back.map((c, i) => sway(c, Y.map((y) => back(X[i], y)), S, 0.55, 40));
      r.backAt = (x, y) => { const p = back(x, y), k = clamp((y - 120) / 690, 0, 1); if (k <= 0) return p; const f = clamp((x - 325) / 118.4, 0, 5.999), i = Math.floor(f), a = W[i](k), b = W[i + 1](k), g = ease((y - 190) / 170); return [p[0] + lerp(a[0], b[0], f - i) * g, p[1] + lerp(a[1], b[1], f - i) * g]; };
    },
    hairBack(r, L) { put(L, 'hairBack', r.backAt, 14, 13); },
    leg(r, L, k, tint) {
      const l = r.legs[k], fl = k === 'L', a = l.ankle, kn = l.knee, d = hypot(a[0] - kn[0], a[1] - kn[1]) || 1, u = [(a[0] - kn[0]) / d, (a[1] - kn[1]) / d], sh = min(1, d / 60), hide = 1 - ease((l.kneel - 0.5) / 0.4); // hidden by the skirt when she kneels
      L.limbTex('leg', l.j, 11.5, { k0: 0.05, k1: 0.45, uv: [0, 0, 1, 0.05], flip: fl, tint, alpha: hide }); L.limbTex('leg', l.j, 11.5, { k0: 0.42, k1: 1.04, uv: [0, 0, 1, 0.84], flip: fl, tint, alpha: hide });
      const at = (q) => [a[0] + u[0] * q, a[1] + u[1] * q], gr = (1 - clamp(r.q.sit, 0, 1)) * (1 - clamp(r.q.air, 0, 1)), ty = l.toe[1] - 3, e = [(l.toe[0] - a[0]) * 0.45, l.toe[1] - a[1] - gr * 2.5 * Math.log(1 + Math.exp(ty / 2.5))]; e[1] = lerp(e[1], 23 + 3 * Math.log(1 + Math.exp((e[1] - 23) / 3)), gr); // a foot on the floor stays flat instead of sinking in
      L.strip('boot', [at(-25 * sh), at(-9 * sh), [a[0] + u[0] * 4 + e[0] * 0.18, a[1] + u[1] * 4 + e[1] * 0.18], [a[0] + e[0], a[1] + e[1] + 1]], 10.8, { flip: fl, tint, rows: 12, alpha: hide });
    },
    // Skirt.update of the engine with two additions: the waistband follows the bending torso, and kneeling spreads the hem in an arc on the floor
    skirt(r, L, o) {
      const sk = r.mem.skirt, O = sk.o, kn = max(r.legs.L.kneel, r.legs.R.kneel), hm = lerp(70, 78, kn), g = [], px = r.q.sway;
      for (let c = 0; c < O.cols; c++) {
        const th = lerp(-1, 1, c / (O.cols - 1)) * PI / 2, sx = sin(th), cz = cos(th), wR = (sx + 1) / 2, rest = [], b = r.body(sx * O.top, D.hipY + O.topY, cz * O.top * O.depth);
        for (let i = 0; i < O.rows; i++) {
          const k = i / (O.rows - 1), d = O.topY + k * O.len, rx = lerp(O.top, hm, Math.pow(k, 0.85)), e = lerp(max(0, d), min(max(0, d), 135) / 135 * (D.thigh - 3), kn), u = r.legAt('L', e), v = r.legAt('R', e), m = lerpP(u.p, v.p, wR), n = lerpP(u.n, v.n, wR);
          const up = clamp(-n[1], 0, 1), dep = lerp(rx * O.depth, O.lap, ease(up)) * cz, q = r.proj([m[0] * (1 - abs(sx) * 0.15) + sx * max(rx * 0.7, rx - abs(u.p[0] - v.p[0]) * 0.25) + n[0] * dep, m[1] + n[1] * dep + min(0, d), m[2] + n[2] * dep]);
          const top = clamp(-d / 60, 0, 1), a = lerpP(q, b, top * top), f = [px + sx * lerp(O.top, 88, Math.pow(k, 0.72)), lerp(b[1], 1 + 11 * cz, Math.pow(k, 0.9)) - sin(k * PI) * 7 * (1 - abs(sx)), 0]; rest.push(lerpP(a, f, kn));
        }
        g.push(pull(sk.ch[c], rest, r.S, 0.5).slice());
      }
      L.skirtTex('skirt', g, o);
    },
    // torso point that breathes: the chest rises and widens a little
    chest: (r) => (x, y, z) => { const k = clamp((-y - 290) / 45, 0, 1); return r.body(x * (1 + r.breath * 0.014 * k), y - r.breath * 1.1 * k, z); },
    torso(r, L, name, o) { L.patch(name, P.chest(r), { x: 0, y: -373.5, w: 57, h: 80, z: L.dome(14, 0), warp: (x, y) => { const a = abs(x) - 16; return a > 0 ? [Math.sign(x) * (16 + a * lerp(0.6, 1, ease((y + 335) / 25))), y] : [x, y]; } }, o); }, // shoulders drawn in: they lie under the cardigan
    // neck with collar, ribbon and pendant: as in the design below the chin, so they keep the size of the head
    neckline(r, L) {
      const S = r.S, C = P.chest(r), A = (x, y, z) => C(hu(x), hv(y) - 402.5 - z * 0.26, z);
      put(L, 'neckFit', (x, y) => { const w = ease((y - 286) / 34); return lerpP(r.head(hu(x), hv(y), -1), A(x, y, 7), w); }, 4, 9);
      const pn = sway(r.mem.pend, [358, 400, 450].map((y) => A(680, y, 14)), S, 0.85, 7), tl = sway(r.mem.tie, [368, 420, 480, 545].map((y) => A(679, y, 16)), S, 0.85, 11);
      put(L, 'pendantFit', (x, y) => { const p = A(x, y, 13), d = pn((y - 358) / 100); return [p[0] + d[0], p[1] + d[1]]; }, 4, 5);
      put(L, 'tailFit', (x, y) => { const p = A(x, y, 16), d = tl((y - 368) / 180); return [p[0] + d[0], p[1] + d[1]]; }, 4, 8);
      put(L, 'bowFit', (x, y) => A(x, y, 15), 5, 3);
    },
    // cardigan point: body above the hips, lies on the thighs below them
    cardP(r) {
      const c = P.chest(r); return (x, y, z) => {
        const d = y - D.hipY; if (d <= 0) return c(x, y, z);
        const u = clamp(x / 60 + 0.5, 0, 1), f = (S) => { const p = r.legAt(S, d), q = r.legAt(S, 0); return [p.p[0] - q.p[0], p.p[1] - q.p[1], p.p[2] - q.p[2]]; }, a = f('L'), b = f('R'), m = a.map((v, i) => lerp(v, b[i], u)), p = r.body3(x, D.hipY, z), kn = clamp(-r.legAt('L', 1).n[1], 0, 1);
        return r.proj([p[0] + m[0], p[1] + m[1] - kn * min(9, d * 0.6), p[2] + m[2]]);
      };
    },
    cardLag(r) { // hem corners swing on chains
      const B = P.cardP(r), l = r.mem.card.map((c, i) => lag(c, [-290, -262, -232, -200].map((y) => B([-52, -20, 20, 52][i], y, i % 3 ? 14 : 4)), r.S)), T = [-52, -20, 20, 52];
      return (x, y, z) => { const p = B(x, y, z), v = clamp((y + 290) / 30, 0, 2.999), i = Math.floor(v), f = v - i, c = x < -20 ? 0 : x < 20 ? 1 : 2, k = clamp((x - T[c]) / (T[c + 1] - T[c]), 0, 1), q = (n, j) => lerp(l[c][i][n], l[c][i + 1][n], f) * (1 - k) + lerp(l[c + 1][i][n], l[c + 1][i + 1][n], f) * k; return [p[0] + q(0), p[1] + q(1), p[2]]; };
    },
    cardigan(r, L, B, name, o = {}) { L.patch(name, B, { x: o.dx || 0, y: -366 + (o.dy || 0), w: 124, h: 168, rows: 14, cols: 12, z: L.dome(o.front === undefined ? 15 : o.front, -2) }, o); },
    // sleeve on a soft centre line: the elbow is a wide arc and the cloth narrows a little in the fold, so tight bends stay round.
    // When the arm folds flat the elbow can turn either way; both versions cross-fade around that point, so nothing pops.
    sleeve(r, L, k, o = {}) {
      const j = r.arms[k].j, from = o.from || 0, N = 30, w = 0.3, d1 = [(j[1][0] - j[0][0]) * 2, (j[1][1] - j[0][1]) * 2], d2 = [(j[2][0] - j[1][0]) * 2, (j[2][1] - j[1][1]) * 2], a1 = Math.atan2(d1[1], d1[0]), da0 = Math.atan2(d2[1], d2[0]) - a1, da = da0 - 2 * PI * Math.round(da0 / (2 * PI)), fold = (1 - cos(da)) / 2;
      const draw = (turn, alpha) => {
        const g = [];
        for (let i = 0; i <= N; i++) {
          const q = lerp(-0.09, 1.1, lerp(from, 1, i / N)), h = clamp((q - 0.5 + w) / (2 * w), 0, 1), e = q < 0.5 ? d1 : d2, c = max(0, 1 - abs(q - 0.5) / w) ** 2 * w / 4, an = a1 + turn * ease(h), H = 22 * (1 - 0.3 * fold * sin(PI * h));
          const p = [j[1][0] + e[0] * (q - 0.5) + (d2[0] - d1[0]) * c, j[1][1] + e[1] * (q - 0.5) + (d2[1] - d1[1]) * c], dx = cos(an), dy = sin(an); g.push([1, 0.4, -0.4, -1].map((s) => [p[0] + dy * H * s, p[1] - dx * H * s]));
        }
        L.mesh('sleeve', g, { uv: [0, from, 1, 1], flip: k === 'R', alpha, tint: o.tint });
      };
      const al = o.alpha === undefined ? 1 : o.alpha, x = ease((abs(da) - 2.98) / (PI - 2.98)) * 0.5; draw(da, al); if (x > 0.004) draw(da - 2 * PI * Math.sign(da), al * x);
    },
    hand(r, L, k, o = {}) { L.paintedHand(r, k, { w: 15, widths: { open: 23, fist: 16.5, point: 14, hold: 18 }, mirror: ['relax', 'fist', 'point', 'open'], ay: 0.02, ...o }); },
    // the braid is pinned to the side of the head; its lower half and the star swing
    braid(r, L) {
      const at = (x, y) => { const a = hu(x), b = hv(y), z = lerp(9, 6, ease((b + 24) / 24)), u = r.head(a, b, z), h = r.head(hu(784), hv(200), 6), k = 0.65 * ease((b - 2) / 28); return k > 0 ? lerpP(u, [h[0] + (x - 784) * HS, h[1] + (y - 200) * HS], k) : u; };
      const s = sway(r.mem.braid, [[772, 110], [782, 160], [786, 210], [787, 262], [789.4, 312]].map((p) => at(...p)), r.S, 0.75, 9), f = (x, y) => { const p = at(x, y), d = s((y - 110) / 202); return [p[0] + d[0], p[1] + d[1]]; }, e = f(789.4, 312), g = f(788, 270), an = clamp(Math.atan2(e[1] - g[1], e[0] - g[0]) - PI / 2 + 0.033, -0.6, 0.6);
      put(L, 'braidFit', f, 4, 14); put(L, 'starFit', (x, y) => { const u = (x - 789.4) * HS, v = (y - 312.6) * HS; return [e[0] + u * cos(an) - v * sin(an), e[1] + u * sin(an) + v * cos(an)]; }, 2, 2);
    },
    face(r, L) {
      const q = r.q, F = r.F, bl = clamp(q.blush, 0, 1); put(L, 'faceBase', (x, y) => F(x, y, 0), 12, 9, { mask: 1 });
      for (const [x, y] of [[617, 239], [734, 233]]) L.onFace(r, 'fxBlush', hu(x), hv(y), 9.6, { h: 5.6, alpha: ease((bl - 0.3) / 0.5) * 0.8, masked: 1 });
      put(L, 'hairShade', r.hairAt, 7, 7, { masked: 1 });
      const lash = ['L', 'R'].map((S) => P.eye(r, L, S)); P.glint(r, L); for (const f of lash) f();
      // mouth: the drawn one bends into a small smile or a worried line; pictures only for speaking and yawning
      const m = clamp(q.mouth, 0, 1), op = ease((m - 0.05) / 0.14), sm = ease((q.form - 0.35) / 0.55), sd = ease((-q.form - 0.1) / 0.6), b = (sm - sd * 0.8) * 2.6, k = 1 + 0.22 * sm - 0.1 * sd;
      if (op < 1) put(L, 'mouthRef', (x, y) => { const u = (x - 678) / 9; return F(678 + (x - 678) * k, y - b * (min(1.6, u * u) - 0.45), 0.3); }, 10, 3, { alpha: 1 - op });
      if (op > 0) { const o = ease(-q.form * 1.6 + 0.1), h = 0.35 + 0.65 * m; L.onFace(r, 'mouthOpen', hu(678), hv(269.2) + 1.75 * h, 5 * (0.86 + 0.14 * m), { h: 3.6, sy: h, alpha: op * (1 - o) }); L.onFace(r, 'mouthO', hu(678), hv(269) + 2.1 * h, 3, { h: 4.4, sy: h, alpha: op * o }); }
    },
    // eyes of the design: for a blink the upper lash slides down onto the line of the lower lid, for a smile the lower lid comes up to the lash; the iris follows the gaze behind the lids
    eye(r, L, S) {
      const q = r.q, E = EYE[S], [cx, cy] = E.c, sm = clamp(q.smileEye, 0, 1), e = clamp(E.out < 0 ? q.eyeL : q.eyeR, 0, 1.1), rs = ease(sm * 1.3), dn = clamp(1 - e, -0.06, 1), up = (1 - max(dn, 0)) * rs, op = 1 - max(dn, 0) - up, vis = ease((op - 0.02) / 0.12), id = E.out < 0 ? 2 : 3, th = 1 - 0.3 * ease(max(dn, rs));
      const W = (x, y) => { const a = at1(E.up, x), b = max(a + 0.4, at1(E.lo, x)), n = (x - cx + E.out * 2) / 22, h = b - a, d = h * dn + up * (7 - 2.6 * max(0, 1 - n * n)), u = max(0, h - d) * up; if (y <= a) return a + d + (y - a) * th; if (y >= b) { const o = clamp((13 - abs(x - (E.out < 0 ? 596 : 751))) / 4, 0, 1); return b - u + (y - b) * (1 - 0.8 * rs * o); } return a + d + (y - a) / h * max(0.02, h - d - u); }, G = (x, y) => r.F(x, W(x, y), 0.2);
      if (vis > 0) {
        const k = 1 - clamp(q.wide, 0, 1) * 0.08, ox = clamp(q.lookX, -1.2, 1.2) * (q.lookX * E.out > 0 ? 5.2 : 3.4), oy = clamp(q.lookY, -1.2, 1.2) * 2.8 + max(0, dn) * 5 - up * 4; put(L, 'eyeFold' + S, (x, y) => r.F(x, y + max(0, dn) * 7, 0.2), 4, 3, { alpha: 1 - ease(max(dn, up) * 1.6) });
        put(L, 'eyeWhite' + S, G, 10, 10, { mask: id, alpha: vis }); put(L, 'iris' + S, (x, y) => r.F(cx + (x - cx) * k + ox, cy + (y - cy) * k + oy, 0.2), 3, 3, { masked: id, alpha: vis }); put(L, 'eyeLow' + S, (x, y) => r.F(x, y - up * 10, 0.2), 4, 3, { alpha: vis * (1 - ease(up * 2.5)) });
      }
      return () => put(L, 'eyeLash' + S, G, 14, 12); // drawn after the light on the lenses
    },
    // glasses of the design: exactly in place at rest; slip = slide down the nose, askew = crooked. Then the arcs that hide behind lashes and hair appear too
    lens(r) { const p = r.prop, as = p.askew || 0, sl = p.slip || 0, a = as * 0.2, c = cos(a), s = sin(a); return (x, y) => { const u = x - 674, v = y - 214; return r.F(674 + u * c - v * s + as * 3, 214 + u * s + v * c + sl * 10 + as * 7, 1.4); }; },
    glasses(r, L) { const f = P.lens(r), p = r.prop, o = clamp((p.askew || 0) * 1.6 + (p.slip || 0) * 1.4, 0, 1); put(L, 'glassesRef', f, 12, 4); if (o > 0.01) put(L, 'glassesFull', f, 12, 4, { alpha: o }); },
    glint(r, L) { // light band running over the lenses
      const u = clamp(r.prop.glint || 0, 0, 1), al = sin(PI * u); if (al < 0.02) return; const f = P.lens(r); put(L, 'fxLens', f, 12, 4, { mask: 4, hidden: true });
      for (const c of [629.6, 719.2]) { const g = []; for (let j = 0; j <= 6; j++) g.push([-1, -0.33, 0.33, 1].map((i) => f(c - 46 + u * 92 + i * 30, 218 - (c - 629.6) * 0.067 + (j / 3 - 1) * 34))); L.mesh('fxGlint', g, { masked: 4, alpha: 0.5 * al }); }
    },
    hairFront(r, L) {
      put(L, 'hairFront', r.hairAt, 14, 20); const q = r.q;
      for (const S of ['L', 'R']) { const b = BOX['brow' + S], s = S === 'L' ? -1 : 1, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, a = -s * q.browForm * 0.2, c = cos(a), n = sin(a); put(L, 'brow' + S, (x, y) => { const u = x - cx, v = y - cy; return r.F(cx + u * c - v * n - s * q.browForm * 2, cy + u * n + v * c - q.brow * 8, 1.4); }, 6, 1); } // brows are drawn over the hair, as in the design
    },
    // book seen from outside (she reads it); closed and open pictures blend while the cover swings
    book(r, L) {
      const p = r.prop, k = p.book || 0; if (k < 0.01) return; const o = clamp(p.open || 0, 0, 1), a = r.arms.L.wrist, b = r.arms.R.wrist, z = ease(k), c = lerpP(a, b, 0.5), an = clamp(Math.atan2(b[1] - a[1], b[0] - a[0]), -0.4, 0.4) * z, al = ease(k * 1.7), by = c[1] + 12, H = 50 * z, up = [sin(an), -cos(an)], base = [c[0], by], top = [base[0] + up[0] * H, base[1] + up[1] * H];
      r.mem.bookTop = r.bookTop = top; const oo = ease((o - 0.12) / 0.5);
      const pg = clamp(p.page || 0, 0, 1), turn = sin(PI * pg) * oo; // one leaf swings over from right to left behind the cover
      if (turn > 0.01) { const ph = PI * pg, g = []; for (let j = 0; j <= 3; j++) { const row = []; for (let i = 0; i <= 5; i++) { const u = i / 5, x = cos(ph) * 30 * u, y = -sin(ph) * (15 * u + 5 * sin(u * PI)) - 1; row.push([top[0] + (x * cos(an)) * z, top[1] + (y + x * sin(an)) * z + j * 7 * z]); } g.push(row); } L.mesh('page', g, { alpha: min(1, turn * 4) * al }); }
      const cw = lerp(39, 31, ease(o * 1.6)) * z, ow = lerp(42, 68, ease(o)) * z;
      if (oo > 0) L.sprite('bookOpen', base, ow, an, { h: 52 * z, ax: 0.5, ay: 0.95, alpha: al * min(1, oo * 1.6) });
      if (oo < 1) L.sprite('bookClosed', base, cw, an, { h: 48.5 * z, ax: 0.5, ay: 0.98, alpha: al * (1 - ease((oo - 0.45) / 0.55)) });
    },
    // light from the pages falls on blouse and cardigan only (drawn before hair and sleeves)
    glow(r, L) { const k = (r.prop.stars || 0) * ease(r.prop.book || 0), t = r.mem.bookTop; if (k > 0.01 && t) for (const m of [5, 6]) L.sprite('fxGlow', [t[0], t[1] + 4], 88, 0, { alpha: k * 0.75, masked: m }); },
    // a round window of night sky behind her carries the stars, so they read on any desktop
    skyAt: (r) => r.body(97, -418, 0),
    sky(r, L) { const k = r.prop.stars || 0; if (k > 0.01) L.sprite('fxSky', P.skyAt(r), 100 * (0.8 + 0.2 * ease(k)), 0, { alpha: ease(k) }); },
    stars(r, L) {
      const p = r.prop, k = p.stars || 0; if (k < 0.01) return; const from = r.bookTop || r.arms.R.wrist, m = P.skyAt(r), t = r.t;
      const pos = LYRA.p.map((q, i) => { const u = ease(k * 1.7 - i * 0.14); return [lerp(from[0], m[0] + q[0], u) + sin(u * PI) * (i % 2 ? 9 : -6) + sin(t * 1.3 + i) * 0.8, lerp(from[1], m[1] + q[1], Math.pow(u, 0.8)) + cos(t * 1.1 + i * 2) * 0.8, q[2] * ease(u * 2.5)]; });
      const ln = (p.lines || 0) * LYRA.l.length; LYRA.l.forEach(([a, b], i) => { const u = clamp(ln - i, 0, 1); if (u > 0) L.strip('fxWhite', [pos[a], lerpP(pos[a], pos[b], u * 0.5), lerpP(pos[a], pos[b], u)], 0.55, { rows: 2, tint: [0.72, 0.84, 1], alpha: 0.75 * min(1, u * 3) }); });
      pos.forEach((q, i) => { if (q[2] > 0.2) L.sprite(i % 3 === 1 ? 'starBlue' : 'starGold', q, q[2] * (1 + 0.14 * sin(t * 4 + i * 1.7)), sin(t * 1.4 + i) * 0.12); });
    },
    trace(r, L) { const k = r.prop.trace || 0; if (k < 0.01) return; const a = r.arms.R, c = cos(a.ang), s = sin(a.ang); L.sprite('starGold', [a.wrist[0] + c * 38, a.wrist[1] + s * 38], 17 * k * (1 + 0.15 * sin(r.t * 5)), sin(r.t * 1.5) * 0.15, { alpha: k }); }, // the star under her fingertip
    dizzy(r, L, back) { const k = r.prop.dizzy || 0; if (k < 0.01) return; const c = r.head(0, -44, 0); for (let i = 0; i < 4; i++) { const a = r.t * 3 + i * PI / 2, z = sin(a); if ((z < 0) !== back) continue; L.sprite(i % 2 ? 'starBlue' : 'starGold', [c[0] + cos(a) * 34, c[1] + z * 8], (17 + z * 3) * k, 0, { alpha: k * (0.8 + 0.2 * z) }); } },
  };

  Live.register('sayo', {
    dims: D, height: 447, motions, pose, parts: P,
    init(m, L) {
      m.back = [-3, -2, -1, 0, 1, 2, 3].map((i) => new L.Chain({ stiff: 0.055 + (3 - abs(i)) * 0.006, seed: i * 0.25, lift: 0.07, wind: 0.8 })); m.fringe = new L.Chain({ stiff: 0.16, seed: 5, lift: 0.03, wind: 0.25 });
      m.lockL = new L.Chain({ stiff: 0.075, seed: 2, lift: 0.08, wind: 0.5 }); m.lockR = new L.Chain({ stiff: 0.07, seed: 3.7, lift: 0.08, wind: 0.5 }); m.braid = new L.Chain({ stiff: 0.09, seed: 3, lift: 0.08, wind: 0.35 });
      m.tie = new L.Chain({ stiff: 0.1, seed: 2, lift: 0.04, wind: 0.6 }); m.pend = new L.Chain({ stiff: 0.09, seed: 4, lift: 0.04, wind: 0.5 }); m.card = [0, 1, 2, 3].map((i) => new L.Chain({ stiff: 0.11, seed: i + 7, lift: 0.08, grav: 0.07, wind: 0.6 }));
      m.skirt = new L.Skirt({ len: 195, top: 22, hem: 70, topY: -60, rows: 9, cols: 11, depth: 0.3, lap: 12 });
    },
    draw(ctx, r, L) {
      const far = {}, high = {}, B = P.cardLag(r);
      for (const [k, s] of [['L', -1], ['R', 1]]) { far[k] = ease((r.q.bodyYaw * s - 0.22) / 0.25); high[k] = ease((-r.arms[k].wrist[1] + r.body(0, -300, 0)[1]) / 26); } // far arm: behind the body when turned. high: forearm in front of face and hair. Both cross-fade.
      const arm = (k, o) => { P.hand(r, L, k, o); P.sleeve(r, L, k, o); };
      P.prepare(r, L); P.sky(r, L); P.dizzy(r, L, true); P.hairBack(r, L); P.cardigan(r, L, B, 'cardigan', { front: 0, tint: [0.92, 0.92, 0.96] });
      for (const k of ['L', 'R'].sort((a, b) => r.legs[a].z - r.legs[b].z)) P.leg(r, L, k, r.legs[k].z < r.legs[k === 'L' ? 'R' : 'L'].z - 4 ? [0.86, 0.86, 0.9] : undefined);
      for (const k of ['R', 'L']) if (far[k] > 0) arm(k, { tint: [0.84, 0.82, 0.88] });
      P.skirt(r, L, { mask: 5 }); P.torso(r, L, 'torso'); P.torso(r, L, 'torsoFront', { mask: 5 }); P.neckline(r, L);
      P.cardigan(r, L, B, 'fxCardShade', { dy: 3, alpha: 0.4, masked: 5 }); P.cardigan(r, L, B, 'cardiganFront', { mask: 6 }); P.glow(r, L);
      for (const k of ['R', 'L']) if (far[k] < 1) arm(k, { alpha: 1 - far[k] });
      P.face(r, L); P.braid(r, L); P.hairFront(r, L); P.glasses(r, L); P.dizzy(r, L, false);
      for (const k of ['R', 'L']) { const a = high[k] * (1 - far[k]); if (a > 0) { P.hand(r, L, k, { alpha: a }); P.sleeve(r, L, k, { alpha: a, from: 0.42 }); } }
      P.trace(r, L); P.book(r, L); const bk = ease(((r.prop.book || 0) - 0.3) / 0.5); if (bk > 0) for (const k of ['R', 'L']) { P.hand(r, L, k, { alpha: bk }); P.sleeve(r, L, k, { alpha: bk, from: 0.6 }); }
      P.stars(r, L);
      return { special: P.skyAt(r) };
    },
  });
})();
