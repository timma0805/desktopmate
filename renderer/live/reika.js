// Reika: headline singer of a jazz lounge. Slow, controlled, graceful, amused.
// Painted layers (characters/reika/parts) bent over the skeleton; one small draw function per part.
(function () {
  const { sin, cos, max, min, PI, hypot, abs, tanh } = Math, L = Live;
  const D = { headUp: 40, headW: 26, headH: 30, neckY: -372, shoulderY: -358, shoulderW: 35, hipY: -247, hipW: 12, thigh: 112, shin: 108, ankle: 27, kneeR: 14, upperArm: 59, foreArm: 54, seat: 20, faceDepth: 0.55 };
  const { ease, env, lerp, noise, clamp } = L;
  // window: 0 -> 1 between a and a+i, back to 0 between b-o and b
  const win = (t, a, b, i, o) => ease((t - a) / i) * ease((b - t) / o);
  // move the targets towards o by k (0..1)
  const mix = (g, o, k) => { for (const n in o) g[n] = lerp(g[n] || 0, o[n], k); };
  const armTo = (g, S, a, f, ea, ef, k, bend) => { mix(g, { [S + 'a']: a, [S + 'f']: f, [S + 'ea']: ea, [S + 'ef']: ef }, k); g.prop['b' + S] = lerp(g.prop['b' + S] || 0, bend || 0, k); };
  const prop = (g, n, v) => { g.prop[n] = v; };
  const seated = (I) => I.support && !['drag', 'fall', 'walk'].includes(I.st);

  // the head is drawn a little larger than life (anime proportions), growing upwards from the chin
  const HEAD = 1.12;
  function bigHead(r) { const h = r.head; r.head = (x, y, z) => h(x * HEAD, (y - 30) * HEAD + 30, (z || 0) * HEAD); r.face = (x, y, dz) => r.head(x, y, r.faceZ(x, y) + (dz || 0)); return r; }

  // ---------------------------------------------------------------- reaching: two-bone IK that returns arm angles
  // at(rig) -> [x, y, z] as drawn: where the FINGERTIPS go. o.ha = screen angle of the hand (0 right, PI/2 down), o.hl = length wrist..touch point,
  // o.pole = where the elbow points, k = amount. The wrist bend goes to prop bL / bR.
  function reach(g, S, at, k, o) {
    if (k < 0.001) return;
    const rig = bigHead(L.solve(D, g)), s = S === 'L' ? -1 : 1, T = at(rig), hl = o.hl === undefined ? 33 : o.hl, z = T[2] || 0, wx = T[0] - cos(o.ha) * hl, wy = T[1] - sin(o.ha) * hl, w = [wx, wy - z * 0.26, z];
    const sh = rig.body3(s * D.shoulderW, D.shoulderY, 0), v = w.map((x, i) => x - sh[i]), len = hypot(...v) || 1, u = v.map((x) => x / len);
    const A = D.upperArm, B = D.foreArm, d = clamp(len, 16, A + B - 1.5), ca = clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const p0 = o.pole || [s, 0.7, -0.15], dt = p0[0] * u[0] + p0[1] * u[1] + p0[2] * u[2], p1 = p0.map((x, i) => x - u[i] * dt), pl = hypot(...p1) || 1, p = p1.map((x) => x / pl);
    const d1 = u.map((x, i) => x * ca + p[i] * sa), d2 = u.map((x, i) => (x * d - d1[i] * A) / B);
    const inv = (dv, ref) => { // direction -> sideways and forward angles in the body's frame
      const n = g.lean * 0.8, x0 = dv[0] * cos(n) + dv[1] * sin(n), y = dv[1] * cos(n) - dv[0] * sin(n), z0 = dv[2], cy = cos(g.bodyYaw), sy = sin(g.bodyYaw), x = x0 * cy - z0 * sy, zz = x0 * sy + z0 * cy;
      let a = Math.atan2(s * x, y); while (a - ref > PI) a -= 2 * PI; while (ref - a > PI) a += 2 * PI;
      return [a, Math.asin(clamp(zz, -1, 1))];
    };
    const [a, f] = inv(d1, 0.6), [ea, ef] = inv(d2, o.out ? 1.6 : -0.6), fa = Math.atan2(d2[1] + d2[2] * 0.26, d2[0]);
    let b = o.ha - fa; while (b > PI) b -= 2 * PI; while (b < -PI) b += 2 * PI;
    armTo(g, S, a, f, ea, ef, k, clamp(b, -1.35, 1.35));
  }
  const onHead = (x, y, z) => (r) => r.head(x, y, z), onBody = (x, y, z) => (r) => r.body(x, y, z), mid = L.lerpP;
  const lapHands = (g, k) => { // one hand laid over the other
    reach(g, 'L', (r) => [r.pelvis[0] + 9, r.pelvis[1] + 8, 58], k, { ha: 0.38, pole: [-1, 0.5, -0.3] });
    reach(g, 'R', (r) => [r.pelvis[0] - 9, r.pelvis[1] + 11, 62], k, { ha: PI - 0.42, pole: [1, 0.5, -0.3] });
  };
  const heart = (g, k) => reach(g, 'R', onBody(-3, -333, 26), k, { ha: PI + 0.3, pole: [1, 0.75, -0.1] });
  const toMouth = (g, k) => reach(g, 'R', onHead(1, 21, 30), k, { ha: PI + 0.75, hl: 35, pole: [0.8, 1, 0.1] });

  // ---------------------------------------------------------------- microphone geometry, shared by the art and by the hand
  function mic(py, tilt, k) { // foot on the floor, k = how far it has risen
    const h = (380 - (py - D.hipY)) * lerp(0.1, 1, k), low = ease((py - D.hipY) / 220), a = (tilt || 0) + 0.11 * low, foot = [-49 - 25 * low, 5], dir = [sin(a), -cos(a)], at = (q) => [foot[0] + dir[0] * h * q, foot[1] + dir[1] * h * q];
    return { foot, top: at(1), grip: at(1 - 26 / max(60, h)), at, a, h };
  }
  const songTilt = (t) => 0.035 + sin(t * 1.9) * 0.024;

  // ---------------------------------------------------------------- personality on top of the shared poses
  function pose(g, I, t) {
    const st = I.st, sit = seated(I), calm = noise(t * 0.32, 4);
    g.eyeL *= 0.94; g.eyeR *= 0.94; g.form = max(g.form, 0.5); g.blush = min(g.blush, 0.3); g.browForm += 0.04;
    prop(g, 'browR', 0.2 + calm * 0.15);
    if (!['walk', 'sleep', 'drag', 'fall'].includes(st)) g.roll -= 0.06; // head a little to one side, as in her portrait
    if (sit) { // upright, legs together and slanted to one side, gloved hands resting in the lap
      const b = sin(t * 1.1) * 0.03;
      mix(g, { LLf: 1.42, LLk: 1.6 + b, LLa: 0.1, RLf: 1.42, RLk: 1.55 + b, RLa: -0.1, sway: g.sway * 0.4, lean: 0.03 + calm * 0.02, bodyPitch: 0.02 }, 1);
      if (st !== 'sleep') g.roll -= 0.03;
      lapHands(g, 1);
    } else if (['idle', 'wave', 'act', 'wake', 'pat'].includes(st)) {
      // weight on one hip, one hand on it, the free knee soft; the balance drifts slowly
      const c = 1 + calm * 0.35;
      g.LLf = 0; g.LLk = 0.02; g.LLa = -0.02; g.RLf = 0.13 * c; g.RLk = 0.27 * c; g.RLa = 0.07;
      g.sway -= 5 * c; g.lean += 0.05 * c; g.roll -= 0.045 * c; g.bodyYaw += 0.07;
      armTo(g, 'R', 0.15 + calm * 0.03, 0.02, 0.4, 0.2, 1, 0.12);
      reach(g, 'L', onBody(-22, -277, 22), 1, { ha: 1.1, hl: 31, pole: [-1, 0.2, -0.3] });
    }
    if (st === 'walk') { // gliding: narrow steps, hips lead, head stays level, gown trails
      const ph = I.walkPhase * 0.62, d = I.facing, A = 0.29;
      for (const [S, o] of [['L', 0], ['R', PI]]) { const s = sin(ph + o), c = cos(ph + o); g[S + 'Lf'] = s * A + 0.05; g[S + 'Lk'] = max(0, c) ** 1.4 * 0.5 + 0.05; g[S + 'La'] = -0.03; }
      g.rise = abs(cos(ph)) * 1.2; g.sway = sin(ph) * 2.6; g.lean = 0.015 * d + sin(ph) * 0.028; g.roll = -sin(ph) * 0.02 - 0.02 * d; g.pitch = -0.04 + cos(ph * 2) * 0.012; g.bodyYaw = 0.66 * d + sin(ph) * 0.07; g.yaw = 0.02 * d;
      const N = d > 0 ? 'L' : 'R', F = d > 0 ? 'R' : 'L', sw = sin(ph + (N === 'L' ? PI : 0));
      armTo(g, N, 0.12, sw * 0.22 - 0.05, 0.2, sw * 0.24 + 0.12, 1, 0.1);
      armTo(g, F, 0.12, -sw * 0.2, 0.06, -sw * 0.22 + 0.12, 1, 0.1);
      prop(g, 'trail', -d); g.form = 0.6;
    } else if (st === 'sleep') {
      const b = sin(t * 1.25);
      mix(g, { roll: 0.17 + b * 0.022, pitch: 0.2 + b * 0.03, yaw: 0.1, bodyPitch: 0.06 + b * 0.018, lean: 0.035, form: 0.35, blush: 0.3, eyeL: 0, eyeR: 0, brow: -0.1 }, 1);
      prop(g, 'browR', 0);
      if (!sit) lapHands(g, 1);
    } else if (st === 'drag') { // carried, but the evening goes on: composed, one eyebrow up
      const k = sin(t * 2.6), k2 = sin(t * 2.6 + 1.3), d = clamp(I.dragAng || 0, -0.6, 0.6);
      mix(g, { LLf: 0.12 + k * 0.06, LLk: 0.36 + k2 * 0.1, LLa: -0.01 + d * 0.12, RLf: 0.24 + k * 0.05, RLk: 0.56 + k2 * 0.12, RLa: -0.02 - d * 0.12, wide: 0, eyeL: 0.94, eyeR: 0.94, brow: 0.12, browForm: 0.06, form: 0.75, mouth: I.talk, blush: 0.25, roll: g.roll - d * 0.3 + 0.05, lean: -d * 0.1, pitch: 0.04 }, 1);
      reach(g, 'L', onBody(-22, -277, 22), 1, { ha: 1.1, hl: 31, pole: [-1, 0.2, -0.3] });
      armTo(g, 'R', 0.62 + k * 0.05, 0.15, 1.2 + k2 * 0.1, 0.25, 1, -0.12); g.hands.R = 'relax';
      prop(g, 'browR', 1.4);
    } else if (st === 'fall') {
      const hi = I.high ? 1 : 0, k = sin(t * 5), k2 = sin(t * 5 + 1.6);
      mix(g, { LLf: 0.2 + k * 0.08, LLk: 0.5 + k2 * 0.1, LLa: 0.02, RLf: 0.32 - k * 0.08, RLk: 0.65 - k2 * 0.1, RLa: 0.02, wide: 0.25 + hi * 0.75, eyeL: 1 + hi * 0.1, eyeR: 1 + hi * 0.1, brow: 0.2 + hi * 0.6, browForm: -0.55 * hi, form: lerp(0.4, -0.35, hi), mouth: hi * 0.55, pitch: lerp(0, -0.1, hi) }, 1);
      armTo(g, 'L', lerp(0.7, 1.45, hi) + k * 0.1, 0.2, lerp(1.1, 2.0, hi) + k2 * 0.14, 0.25, 1); armTo(g, 'R', lerp(0.7, 1.45, hi) - k * 0.1, 0.2, lerp(1.1, 2.0, hi) - k2 * 0.14, 0.25, 1);
      g.hands.L = g.hands.R = hi ? 'open' : 'relax'; prop(g, 'browR', 0.6 * (1 - hi));
    } else if (st === 'land') {
      armTo(g, 'L', 0.5, 0.12, 0.8, 0.2, 1); armTo(g, 'R', 0.5, 0.12, 0.8, 0.2, 1);
      if (!sit && !I.high) { g.LLf = g.LLf * 0.55 + 0.02; g.LLk *= 0.55; g.RLf = g.RLf * 0.4; g.RLk = g.RLk * 0.75 + 0.1; g.LLa = g.RLa = 0.02; g.bodyPitch *= 0.4; }
      g.eyeL = g.eyeR = I.high ? 0.15 : 0.4;
    } else if (st === 'pat') { // accepts it like applause: leans in, eyes almost closed, hand to the heart
      const k = ease(I.stT / 0.5);
      g.roll = lerp(g.roll, 0.1 + sin(t * 2.6) * 0.05, k); g.pitch = lerp(g.pitch, 0.08, k);
      mix(g, { smileEye: 1, blush: 0.6, form: 0.85, brow: 0.1 }, k); prop(g, 'browR', 0);
      heart(g, k);
    }
  }

  // ---------------------------------------------------------------- motions
  const palmOut = (g, S, k, t) => { armTo(g, S, 0.5, 0.35, 1.3 + sin(t * 1.7) * 0.04, 0.45, k, S === 'R' ? -0.15 : 0.15); if (k > 0.05) g.hands[S] = 'open'; };

  const motions = {
    // a slow star's bow: hand to the heart, a dip, then she opens her other hand to the user
    greet: { dur: 3.2, pose(g, t) {
      const a = win(t, 0, 3.1, 0.55, 0.7), bow = win(t, 0.45, 1.75, 0.5, 0.65), op = win(t, 1.45, 3.15, 0.55, 0.6);
      mix(g, { bodyPitch: 0.36, pitch: 0.24, RLk: g.RLk + 0.16, RLf: g.RLf + 0.05, LLf: 0.1, LLk: 0.2 }, bow); mix(g, { eyeL: 0, eyeR: 0 }, bow);
      mix(g, { form: 0.9, roll: g.roll + 0.05, pitch: g.pitch - 0.05, brow: 0.2 }, op);
      heart(g, a); palmOut(g, 'L', op, t);
    } },
    // small, unhurried wave beside the face
    wave: { dur: 2.4, pose(g, t) {
      const k = env(t, 2.4, 0.45, 0.6), w = sin((t - 0.4) * 7.2) * win(t, 0.4, 1.95, 0.25, 0.4);
      armTo(g, 'R', 0.55, 0.3, 2.62 + w * 0.1, 0.4, k, -w * 0.26); if (k > 0.1) g.hands.R = 'open';
      mix(g, { roll: g.roll + 0.09, yaw: g.yaw + 0.06, form: 0.9, blush: 0.35 }, k); prop(g, 'browR', 0.2 + k * 0.6);
    } },
    // "oh? you wanted my attention": finger to the chin, a wink
    click2: { dur: 2.8, pose(g, t) {
      const k = env(t, 2.8, 0.55, 0.65), wink = win(t, 1.0, 1.75, 0.16, 0.22);
      reach(g, 'R', onHead(2, 21, 26), k, { ha: -PI + 1.15, hl: 34, pole: [0.8, 1, 0.1] }); if (k > 0.1) g.hands.R = 'point';
      mix(g, { roll: g.roll - 0.1, yaw: g.yaw + 0.12, pitch: g.pitch + 0.03, lean: g.lean + 0.03, form: 0.95, lookX: -0.25 }, k);
      g.eyeR = lerp(g.eyeR, 0, wink); prop(g, 'browR', lerp(0.2, 1.2, k) * (1 - wink));
    } },
    // conversation: one hand opens, turns over, returns
    talk1: { dur: 3, pose(g, t) {
      const k = env(t, 3, 0.55, 0.75), b = win(t, 1.2, 2.5, 0.45, 0.5);
      armTo(g, 'R', lerp(0.36, 0.5, b), 0.45, lerp(0.95, 1.5, b) + sin(t * 2.4) * 0.05, lerp(0.75, 0.5, b), k, lerp(0, -0.2, b)); if (k > 0.1) g.hands.R = 'open';
      mix(g, { roll: g.roll + lerp(0.05, -0.06, b), yaw: g.yaw + lerp(-0.06, 0.08, b), pitch: g.pitch - 0.03, form: 0.75 }, k); prop(g, 'browR', 0.2 + b * 0.7);
    } },
    // smooths the long wave of hair beside her face, from the temple down
    idle1: { dur: 4, pose(g, t) {
      const k = env(t, 4, 0.7, 0.75), s = ease((t - 0.8) / 1.0), s2 = ease((t - 1.95) / 1.2);
      reach(g, 'R', (r) => mid(mid(r.head(28, 0, 14), r.head(30, 26, 18), s), r.body(27, -350, 26), s2), k, { ha: -PI + lerp(1.15, 0.5, s2), hl: 34, pole: [1, 0.8, -0.1] });
      mix(g, { roll: g.roll + 0.1, yaw: g.yaw + 0.12, pitch: g.pitch + 0.05, form: 0.65, lookX: 0.45, lookY: 0.3 }, k * (1 - s2 * 0.8)); mix(g, { eyeL: 0.7, eyeR: 0.7 }, k * (1 - s2));
      prop(g, 'browR', 0.2 + s2 * k * 0.7);
    } },
    // straightens the long glove: draws it up the forearm, then admires the hand
    idle2: { dur: 4.4, pose(g, t) {
      const k = env(t, 4.4, 0.7, 0.8), pull = ease((t - 0.8) / 0.5) * 0.5 + ease((t - 1.6) / 0.5) * 0.5, adm = win(t, 2.5, 4.3, 0.6, 0.7);
      reach(g, 'R', (r) => mid(r.body(-22, -314, 46), r.body(30, -372, 48), adm), k, { ha: lerp(PI + 0.12, PI * 1.5 + 0.2, adm), hl: 34, pole: [1, 0.8, 0] });
      const hold = k * (1 - ease((t - 2.35) / 0.6));
      reach(g, 'L', (r) => { const e = r.arms.R, p = mid(e.wrist, e.elbow, 0.1 + pull * 0.42); return [p[0] + 2, p[1] - 1, p[2] + 10]; }, hold, { ha: 0.1, hl: 22, pole: [-1, 0.8, 0] });
      mix(g, { pitch: g.pitch + 0.11, yaw: g.yaw + 0.02, lookX: 0.05, lookY: 0.8, eyeL: 0.72, eyeR: 0.72 }, k * (1 - adm)); mix(g, { roll: g.roll - 0.08, yaw: g.yaw + 0.14, lookX: 0.6, lookY: 0.2, form: 0.8 }, adm);
    } },
    // hums a few bars with her eyes closed, a hand marking the beat
    idle3: { dur: 4.8, pose(g, t) {
      const k = env(t, 4.8, 0.7, 0.9), b = sin(t * 3.0), b2 = sin(t * 3.0 - 0.6);
      mix(g, { eyeL: 0, eyeR: 0, form: 0.7, brow: 0.2, blush: 0.32 }, win(t, 0.35, 4.3, 0.35, 0.4)); g.sway += b * 3 * k; g.lean += b * 0.028 * k; g.roll += b2 * 0.075 * k; g.pitch -= 0.04 * k;
      armTo(g, 'R', 0.34, 0.42, 1.0 + b2 * 0.16, 0.62, k, -0.25 - b2 * 0.2);
      prop(g, 'notes', win(t, 0.6, 4.2, 0.6, 0.7) * 0.8); prop(g, 'browR', 0);
    } },
    // chin on her fingers, a look into the distance, then a glance back at the user
    sit1: { dur: 4.6, pose(g, t) {
      const k = env(t, 4.6, 0.75, 0.85), back = ease((t - 2.4) / 0.7);
      reach(g, 'R', onHead(5, 31, 22), k, { ha: -PI + 0.95, hl: 30, pole: [0.7, 1, 0.1] });
      reach(g, 'L', (r) => r.body(24, -312, 40), k, { ha: 0.05, pole: [-1, 0.8, 0] }); // supports the other elbow
      mix(g, { roll: g.roll + lerp(0.1, 0.05, back), yaw: lerp(0.3, g.yaw - 0.05, back), pitch: lerp(-0.04, 0.05, back), lean: g.lean + 0.02, lookX: lerp(0.7, g.lookX, back), lookY: lerp(-0.25, 0.05, back), form: lerp(0.45, 0.9, back) }, k);
      prop(g, 'browR', back * k * 1.1);
    } },
    // laughs behind her fingers
    laugh: { dur: 2.6, pose(g, t) {
      const k = env(t, 2.6, 0.45, 0.65), h = win(t, 0.45, 1.95, 0.25, 0.4), q = sin(t * 11) * h;
      toMouth(g, k);
      mix(g, { smileEye: 1, form: 1, mouth: 0.3 * h, blush: 0.6, roll: g.roll - 0.08, pitch: g.pitch + 0.05, bodyPitch: g.bodyPitch + 0.03 }, k); g.pitch += q * 0.022; g.rise += q * 0.7;
      prop(g, 'browR', 0.2);
    } },
    // eyes stay shut: covered yawn, long one-armed stretch, the eyes open slowly, a touch to the hair
    wake: { dur: 3.4, pose(g, t, I) {
      const down = 1 - ease((t - 0.95) / 0.95), yawn = win(t, 0.15, 1.6, 0.5, 0.5), str = win(t, 1.25, 2.55, 0.55, 0.6), fix = win(t, 2.3, 3.35, 0.45, 0.5), open = ease((t - 2.2) / 0.55);
      if (!seated(I)) mix(g, { LLf: 1.38, LLk: 2.85, LLa: 0.06, RLf: 1.38, RLk: 2.85, RLa: 0.06, sway: 0, lean: 0.03 }, down);
      lapHands(g, 1 - ease((t - 1.0) / 0.8)); toMouth(g, yawn);
      mix(g, { mouth: 0.85, form: -0.3, brow: 0.55, browForm: -0.35, pitch: -0.08, roll: 0.05 }, yawn);
      armTo(g, 'R', 1.95, 0.12, 2.9, 0.1, str, 0.2); reach(g, 'L', onBody(12, -352, 30), str * 0.9, { ha: -0.2, pole: [-1, 0.9, 0] });
      mix(g, { pitch: -0.14, bodyPitch: -0.05, lean: -0.07, roll: -0.1, rise: 1.5, form: 0.5 }, str);
      reach(g, 'R', onHead(28, 20, 16), fix, { ha: -PI + 1, hl: 34, pole: [1, 0.8, -0.1] }); mix(g, { roll: 0.08, form: 0.8 }, fix);
      g.eyeL = g.eyeR = 0.94 * open; prop(g, 'browR', open * 0.5);
    } },
    // a step off a stage: one soft knee bend, arms float out, chin up
    dropLow: { dur: 1.5, pose(g, t) {
      const k = win(t, 0, 0.75, 0.1, 0.6), f = win(t, 0.05, 1.45, 0.2, 0.7), up = win(t, 0.55, 1.5, 0.35, 0.45);
      mix(g, { LLf: 0.42, LLk: 0.8, LLa: 0.02, RLf: 0.3, RLk: 0.85, RLa: 0.02, bodyPitch: 0.1, pitch: 0.1 }, k);
      armTo(g, 'L', 0.55, 0.15, 1.0, 0.2, f, 0.3); armTo(g, 'R', 0.55, 0.15, 1.0, 0.2, f, -0.3);
      mix(g, { eyeL: 0, eyeR: 0 }, k); mix(g, { pitch: -0.06, form: 0.95, roll: g.roll + 0.05 }, up); prop(g, 'browR', up * 1.2);
    } },
    // deep crouch, a dizzy sway with a lock of hair out of place; then she straightens, smooths it down, clears her throat: nothing happened
    dropHigh: { dur: 3.6, pose(g, t) {
      const cr = win(t, 0, 1.55, 0.12, 0.75), dz = win(t, 0.12, 1.85, 0.25, 0.6), up = ease((t - 1.3) / 0.6), fix = win(t, 1.65, 2.75, 0.42, 0.5), ahem = win(t, 2.35, 3.5, 0.42, 0.55), a = t * 5.2;
      mix(g, { LLf: 1.05, LLk: 1.85, LLa: 0.08, RLf: 1.0, RLk: 1.8, RLa: 0.08, bodyPitch: 0.24, pitch: 0.12, sway: 0, lean: 0 }, cr);
      g.roll += sin(a) * 0.13 * dz; g.lean += sin(a - 0.5) * 0.045 * dz; g.pitch += cos(a) * 0.05 * dz; g.sway += sin(a - 0.8) * 3 * dz;
      const kn = max(cr * (1 - ease((t - 1.0) / 0.5)), dz * 0.7);
      armTo(g, 'L', 0.75, 0.35, 0.8 + sin(a) * 0.15, 0.6, kn); armTo(g, 'R', 0.75, 0.35, 0.8 - sin(a) * 0.15, 0.6, kn); if (dz > 0.1) g.hands.L = g.hands.R = 'open';
      mix(g, { wide: 0.7, eyeL: 0.85, eyeR: 0.85, brow: 0.6, browForm: -0.8, form: -0.45, mouth: 0.4, blush: 0.7, lookX: sin(a) * 0.6, lookY: cos(a) * 0.5 }, dz);
      reach(g, 'R', (r) => r.head(lerp(13, 27, ease((t - 2.05) / 0.5)), lerp(-32, 8, ease((t - 2.05) / 0.5)), 16), fix, { ha: -PI + 1.1, hl: 34, pole: [1, 0.5, -0.1] });
      reach(g, 'R', onHead(7, 28, 28), ahem * (1 - fix), { ha: -PI + 0.9, hl: 20, pole: [0.8, 1, 0] }); if (ahem > 0.1) g.hands.R = 'fist';
      mix(g, { eyeL: 0, eyeR: 0, brow: 0.2, form: 0.35, blush: 0.55, yaw: g.yaw + 0.1, pitch: -0.05 }, win(t, 1.75, 3.05, 0.3, 0.35)); mix(g, { form: 0.85 }, ease((t - 3) / 0.3));
      prop(g, 'mess', 1 - ease((t - 2.05) / 0.4)); prop(g, 'dizzy', win(t, 0.25, 1.6, 0.3, 0.4)); prop(g, 'browR', up * 0.9);
    } },
    // "Encore": the microphone rises, she takes it, sings with her eyes closed, opens them on the user, bows
    special: { dur: 6, pose(g, t) {
      const m = win(t, 0.05, 5.75, 0.7, 0.75), take = win(t, 0.55, 4.75, 0.6, 0.6), sing = win(t, 1.25, 4.2, 0.55, 0.6), shut = win(t, 1.15, 3.35, 0.4, 0.45), look = win(t, 3.0, 4.6, 0.5, 0.5), bow = win(t, 4.45, 6.0, 0.6, 0.72);
      const b = sin(t * 1.9 - 0.7), phr = 0.5 + 0.5 * sin(t * 3.8);
      prop(g, 'mic', m); prop(g, 'notes', win(t, 1.4, 5.0, 0.6, 0.8));
      mix(g, { yaw: -0.2, lookX: -0.5, lookY: 0.2, roll: 0.03 }, win(t, 0.05, 1.5, 0.4, 0.5)); // sees it rise
      g.sway += (b * 4 - 1) * sing; g.lean += (b * 0.04 - 0.05) * sing; g.roll += (b * 0.07 - 0.04) * sing; g.bodyYaw += -0.1 * sing;
      mix(g, { yaw: -0.14 + b * 0.08, pitch: 0.02 - phr * 0.08, mouth: 0.3 + phr * 0.55, form: 0.4, brow: 0.45, browForm: -0.4, blush: 0.4 }, sing); g.LLk += 0.1 * sing * (0.5 + 0.5 * b); g.LLf += 0.05 * sing * (0.5 + 0.5 * b);
      mix(g, { eyeL: 0, eyeR: 0 }, shut);
      mix(g, { form: 0.9, yaw: 0, lookX: 0, lookY: 0, eyeL: 0.94, eyeR: 0.94, browForm: 0.05 }, look * (1 - shut));
      reach(g, 'L', (r) => { const q = mic(r.pelvis[1], songTilt(t) * take, 1).grip; return [q[0], q[1], 34]; }, take, { ha: -0.55, hl: 17, pole: [-1, 0.9, 0] }); if (take > 0.15) g.hands.L = 'hold'; prop(g, 'grip', take); prop(g, 'tilt', songTilt(t) * take);
      const rise = win(t, 1.7, 4.3, 0.9, 0.8); armTo(g, 'R', 0.46 + phr * 0.08, 0.4, 1.3 + b * 0.18, 0.4, rise, -0.2 - b * 0.15); if (rise > 0.1) g.hands.R = 'open';
      heart(g, win(t, 4.25, 6.0, 0.55, 0.65));
      mix(g, { bodyPitch: 0.42, pitch: 0.26, eyeL: 0, eyeR: 0, form: 0.8, roll: 0.03, RLk: 0.42, RLf: 0.18, LLf: 0.1, LLk: 0.2 }, bow);
      prop(g, 'browR', look * 0.9);
    } },
  };

  // ---------------------------------------------------------------- floor-length gown: cloth grid[col][row] in screen units
  // follows both legs (never collapses when they cross), pools on the floor when she kneels or crouches, trails behind while walking
  const tab = (a, k) => { const f = clamp(k, 0, 1) * (a.length - 1), i = min(a.length - 2, Math.floor(f)), t = f - i, p = (j) => a[clamp(j, 0, a.length - 1)]; return 0.5 * (2 * p(i) + (p(i + 1) - p(i - 1)) * t + (2 * p(i - 1) - 5 * p(i) + 4 * p(i + 1) - p(i + 2)) * t * t + (3 * p(i) - p(i - 1) - 3 * p(i + 1) + p(i + 2)) * t * t * t); };
  const WIDE = [22, 36, 39, 38, 40, 46, 56, 72, 92], POOLR = [22, 40, 60, 76, 88, 95, 100, 103, 104], POOLZ = [10, 44, 70, 80, 84, 88, 92, 96, 100], POOLH = [1, 0.93, 0.7, 0.34, 0.1, 0.02, 0, 0, 0];
  class Gown {
    constructor() { this.cols = 11; this.rows = 9; this.top = -60; this.len = 298; this.ch = Array.from({ length: 11 }, (_, i) => new L.Chain({ stiff: 0.15, tip: 0.55, damp: 0.84, seed: i * 0.21, wind: 0.6, lift: 0.06 })); }
    update(r, S) {
      const q = r.q, air = clamp(q.air, 0, 1), sit = clamp(q.sit, 0, 1), floor = (1 - air) * (1 - sit), pool = ease((r.legs.L.kneel + r.legs.R.kneel) / 2) * floor, trail = r.prop.trail || 0, waistH = -r.py - this.top, slim = 1 - 0.3 * max(air, sit) - 0.16 * abs(trail);
      return (this.grid = this.ch.map((ch, c) => {
        const sx = lerp(-1, 1, c / (this.cols - 1)), cz = Math.sqrt(1 - sx * sx * 0.97), rest = [];
        for (let j = 0; j < this.rows; j++) {
          const k = j / (this.rows - 1), d = this.top + k ** 1.08 * this.len, w = tab(WIDE, k) * lerp(1, slim, k * k) + sit * 15 * Math.exp(-(((d - 62) / 52) ** 2)), dd = max(0, d), a = r.legAt('L', dd), b = r.legAt('R', dd);
          const gap = b.p[0] - a.p[0], wr = (1 + sx * tanh(gap / 14)) / 2, P = (i) => lerp(a.p[i], b.p[i], wr), N = (i) => lerp(a.n[i], b.n[i], wr);
          const up = clamp(-N(1), 0, 1), W = ((w * w) ** 2 + (abs(gap) / 2 + 14) ** 4) ** 0.25, dep = lerp(min(w * 0.45, 20), 15, ease(up)) * cz;
          let x = (a.p[0] + b.p[0]) / 2 + sx * W + N(0) * dep, y = P(1) + N(1) * dep, z = P(2) + N(2) * dep;
          y = lerp(y, max(a.p[1], b.p[1]), 0.5 * ease((d - 105) / 60) * floor);
          const t = r.body3(sx * w, D.hipY + d, cz * w * 0.45), bl = ease((d + 14) / 36); x = lerp(t[0], x, bl); y = lerp(t[1], y, bl); z = lerp(t[2], z, bl);
          x += trail * k * k * 26;
          const over = max(0, y + 2) * floor, sp = 34 * tanh(over / 34); y -= over; x += sx * sp; z += cz * sp * 0.6;
          if (pool > 0.001) { const R = tab(POOLR, k), px = q.sway + sx * R * (1 - 0.3 * max(0, (j - 5) / 3) ** 1.5 * abs(sx) ** 4) + q.lean * 20 * (1 - k), py = -waistH * tab(POOLH, k), pz = cz * tab(POOLZ, k) + 26 * k ** 8 * abs(sx) ** 3; x = lerp(x, px, pool); y = lerp(y, py, pool); z = lerp(z, pz, pool); }
          rest.push(r.proj([x, y, z]));
        }
        return swing(ch, rest, S, 0.4, 0.75);
      }));
    }
  }

  // ================================================================ painted parts
  const M = { neck: 6, head: 1, torso: 4, gown: 5 };
  function init(m) {
    m.gown = new Gown(); m.back = Array.from({ length: 7 }, (_, i) => new L.Chain({ stiff: 0.085, tip: 0.4, lift: 0.09, seed: i * 0.3 }));
    m.bang = [0, 1].map((i) => new L.Chain({ stiff: 0.2, tip: 0.6, grav: 0.025, wind: 0.5, lift: 0.02, seed: 9 + i }));
    m.front = Array.from({ length: 13 }, (_, i) => new L.Chain({ stiff: 0.12, tip: 0.45, lift: 0.05, seed: 4 + i * 0.2 })); m.lock = [0, 1, 2].map((i) => new L.Chain({ stiff: 0.09 - i * 0.015, tip: 0.45, lift: 0.07, seed: 7 + i * 1.7 }));
    m.ear = [0, 1].map((i) => new L.Chain({ stiff: 0.16, lift: 0.02, grav: 0.035, wind: 0.35, seed: i + 1 })); m.pend = new L.Chain({ stiff: 0.16, lift: 0.02, grav: 0.03, wind: 0.35, seed: 5 });
  }
  // chains travel with most of their root's movement and only the rest swings: cloth and hair stay calm when she sits down or lands
  function swing(ch, rest, S, kx = 0.45, ky = 0.8) { const r = ch.root, p = ch.p; if (r && p) { const dx = (rest[0][0] - r[0]) * kx, dy = (rest[0][1] - r[1]) * ky; for (let i = 1; i < p.length; i++) { p[i][0] += dx; p[i][1] += dy; } } ch.root = [rest[0][0], rest[0][1]]; return ch.update(rest, S); }
  // rest line for hair: the further down, the more it hangs straight instead of following the tilt of the head
  const hang = (r, x, y, z, pts) => { const a = r.head(x, y, z); return [a, ...pts.map(([dx, dy, dz], i) => { const h = r.head(x + dx, y + dy, (z || 0) + (dz || 0)), k = 0.35 + 0.45 * ((i + 1) / pts.length); return [lerp(h[0], a[0] + dx, k), lerp(h[1], a[1] + dy, k)]; })]; };

  function drawBackHair(r) {
    L.headPatch(r, 'headShade', { y: -30, w: 70, h: 71, curve: 0, cols: 6, rows: 8 }, { tint: [0.33, 0.06, 0.18] }); // dark hair behind the face: no gap when she turns
    const cols = r.mem.back.map((c, i) => { const x = (i - 3) * 15.5; return swing(c, hang(r, x * 0.98, -32, -10, [[x * 0.05, 22, 0], [x * 0.04, 46, 0], [x * 0.03, 72, 2], [x * 0.03, 98, 4]]), r.S); });
    L.mesh('hairB', L.refine([0, 1, 2, 3, 4].map((j) => cols.map((c) => c[j])), 12, 12), { tint: [0.9, 0.86, 0.9] });
  }
  function drawShoe(r, S) { const l = r.legs[S], a = Math.atan2(l.toe[1] - l.ankle[1], l.toe[0] - l.ankle[0]) - PI / 2; L.limbTex('arm', l.j, 4, { k0: 0.7, k1: 0.98, uv: [0, 0.02, 1, 0.16] }); L.sprite('shoe', l.ankle, 16, a * 0.8, { h: 40, ax: 0.5, ay: 0.3, flip: S === 'R' }); }
  function drawNeck(r) { // soft shadow of the jaw falls on it
    const a = r.body(0, -362, 1), b = r.head(0, 12, 4); L.strip('neck', [b, mid(b, a, 0.5), a], (k) => lerp(10.4, 11, k), { rows: 8, mask: M.neck });
    L.headPatch(r, 'headShade', { ...FACE, x: 2, y: FACE.y + 6.5, cols: 8, rows: 8 }, { masked: M.neck, alpha: 0.9 }); L.strip('neckLine', [b, mid(b, a, 0.5), a], (k) => lerp(10.4, 11, k), { rows: 8 });
  }
  function shoulderTurn(r) { // the cap sleeves are part of the torso picture: they turn with the upper arm
    return ['L', 'R'].map((S) => { const a = r.arms[S], q = r.q, s = a.s, dx = (a.elbow[0] - a.shoulder[0]) * s, dy = a.elbow[1] - a.shoulder[1]; let an = Math.atan2(dx, dy); if (an < -1.2) an += 2 * PI; return { p: a.shoulder, s, an: -s * clamp(1.5 * tanh((an - 0.16) / 1.5), -0.35, 1.5) }; });
  }
  const TZ = (y) => lerp(3, 17, ease((y + 376) / 46)); // depth of the front of the body: shallow at the collar, so the neck stays inside it when she turns
  function drawTorso(r) {
    const br = r.breath, T = shoulderTurn(r), P = (x, y, z) => {
      const up = clamp((-y - 306) / 45, 0, 1), p = r.body(x * (1 + br * 0.012 * up) * (1 - 0.32 * ease((y + 308) / 16)), y - br * 1.1 * up, z), t = T[x < 0 ? 0 : 1], w = ease((abs(x) - 28) / 11) * ease((-y - 332) / 15); if (w <= 0) return p;
      const an = t.an * w, dx = p[0] - t.p[0], dy = p[1] - t.p[1], c = cos(an), s = sin(an); return [t.p[0] + dx * c - dy * s, t.p[1] + dx * s + dy * c, p[2]];
    };
    L.patch('torso', P, { x: 0, y: -380, w: 100, h: 92, z: (u, v) => TZ(-380 + (v + 1) * 46) * Math.sqrt(max(0, 1 - u * u * 0.98)), cols: 22, rows: 14 }, { uv: [0, 0, 1, 0.77], mask: M.torso });
  }
  function drawGown(r) {
    const g = r.mem.gown.update(r, r.S), G = L.refine(g[0].map((_, j) => g.map((c) => c[j])), 24, 16); L.mesh('skirt', G, { fit: 'grow', mask: M.gown });
    const sit = clamp(r.q.sit, 0, 1); if (sit > 0.01) { // shade under the knees: one flat tone with a cel edge that follows the folds
      const C = G[0].length, edge = (c) => 12.6 + 3.2 * abs(sin(c * 0.62 + 0.5)) + (c % 2) * 0.5, at = (c, f) => { const i = min(23, Math.floor(f)); return mid(G[i][c], G[i + 1][c], f - i); };
      L.mesh('headShade', [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => Array.from({ length: C }, (_, c) => at(c, lerp(edge(c), 23.99, k / 8)))), { uv: [0.4, 0.4, 0.6, 0.6], tint: [0.34, 0.02, 0.12], alpha: 0.3 * sit, masked: M.gown });
    }
  }
  function drawNecklace(r) {
    const c = swing(r.mem.pend, [r.body(0, -372, 6), r.body(0, -364, 8), r.body(0, -354, 12)], r.S), g = [];
    for (let j = 0; j <= 6; j++) { const v = j / 6, f = v * 2, i = min(1, Math.floor(f)), p = mid(c[i], c[i + 1], f - i), e = r.body(0, -372 + v * 18, lerp(6, 12, v)), row = []; for (let n = 0; n <= 6; n++) { const u = n / 6 * 2 - 1, q = r.body(u * 11, -373.5 + v * 22, lerp(6, 12, v) - 4 * u * u); row.push([q[0] + (p[0] - e[0]) * v * v, q[1] + (p[1] - e[1]) * v * v]); } g.push(row); }
    L.mesh('necklace', g);
  }
  const HANDS = { relax: ['hand', 16.5, 0.07, 1], open: ['handOpen', 29, 0.27, 1], fist: ['handFist', 17, 0.34, 1], point: ['handPoint', 16.5, 0.3, 1], hold: ['handHold', 16, 0.3, 1] };
  function drawHand(r, S, al, tint) {
    const arm = r.arms[S], W = r.handW[S], an = arm.ang + (r.prop['b' + S] || 0) - PI / 2; let best = 'relax', b = -1; for (const n in W) if (HANDS[n] && W[n] > b) { b = W[n]; best = n; }
    for (const n of Object.keys(W).sort((a, c) => (a === best) - (c === best))) if (W[n] > 0.01 && HANDS[n]) { const [part, w, ay] = HANDS[n]; L.sprite(part, arm.wrist, w, an, { ay, flip: S === 'R', alpha: min(1, W[n] * 2) * al, tint }); }
  }
  // upper arm and forearm are two pieces with round ends at the elbow, so even a fully folded arm keeps its shape (the glove is dark there: no visible joint)
  const ARMW = [7, 8.6, 9, 8.8, 8.2, 7.6, 7.2, 6.4, 5.6, 5];
  function bone(a, b, v0, v1, capA, capB, from, o) {
    const len = hypot(b[0] - a[0], b[1] - a[1]) || 0.01, d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n = [d[1], -d[0]], row = (x, y, w) => [-1, -0.34, 0.34, 1].map((q) => [x - n[0] * w * q, y - n[1] * w * q]), W = (v) => tab(ARMW, v), g = [];
    for (let i = 0; i <= 10; i++) { const k = lerp(from, 1, i / 10); g.push(row(lerp(a[0], b[0], k), lerp(a[1], b[1], k), W(lerp(v0, v1, k)))); }
    L.mesh('arm', g, { uv: [0, lerp(v0, v1, from), 1, v1], fit: true, ...o });
    const cap = (p, sg, v) => { const w = W(v), q = []; for (let i = 0; i <= 6; i++) { const t = (i / 6) * PI * 0.5, e = sg * w * sin(t) * 0.98 - sg * 0.6; q.push(row(p[0] + d[0] * e, p[1] + d[1] * e, max(0.05, w * cos(t)))); } if (sg < 0) q.reverse(); L.mesh('arm', q, { uv: [0, v - 0.01, 1, v + 0.01], fit: true, ...o }); };
    if (capA) cap(a, -1, v0); if (capB) cap(b, 1, v1);
  }
  // from: 0 = whole arm (under the bolero), otherwise how much of the upper arm to leave out (drawn over the body from the sleeve opening on)
  function drawArm(r, S, from, al, tint) {
    if (al < 0.004) return; const o = { flip: S === 'R', alpha: al, tint }, [a, b, c] = r.arms[S].j, hand = () => drawHand(r, S, al, tint), over = r.handW[S].relax < 0.5;
    let fold = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); fold = abs(Math.atan2(sin(fold), cos(fold)));
    const soft = 1 - ease((fold - 1.55) / 0.35), sharp = ease((fold - 1.15) / 0.35), k0 = from ? from / 2 : -0.03; // a gentle bend is one curved strip
    if (!over) hand();
    if (soft > 0) L.limbTex('arm', r.arms[S].j, (k) => tab(ARMW, lerp(max(0, k0), 1, k)), { k0, k1: 1.03, uv: [0, max(0, k0), 1, 1], fit: true, ...o, alpha: al * soft });
    if (sharp > 0) { const q = { ...o, alpha: al * sharp }; bone(a, b, 0.02, 0.5, !from, true, from, q); bone(b, mid(b, c, 1.04), 0.5, 1, true, false, 0, q); }
    if (over) hand();
  }
  // Anime face: FW = face width at the eyes, EY = eye line. Large eyes, small mouth.
  const FW = 38, EY = 2.4, FACE = { y: -24.6, w: FW / 0.89, h: 54.8 };
  function mouth(r) { // one corner a little higher: a knowing smile
    const q = r.q, m = clamp(q.mouth, 0, 1), y = 21, op = ease((m - 0.05) / 0.16), sad = ease(-q.form * 3 + 0.1), a = -0.06 * (1 - sad), F = (n, x, yy, ww, o) => L.onFace(r, n, x, yy, ww, { a, ...o });
    if (op < 1) { F('mouthSmile', 0, y, 10.4 * (1 + clamp(q.form, 0, 1) * 0.1), { alpha: (1 - op) * (1 - sad) }); F('mouthSad', 0, y + 0.3, 8.8, { alpha: (1 - op) * sad }); }
    if (op > 0) { const k = 0.35 + 0.65 * m, w1 = 10.2, w2 = 4.6, h = w1 * 223 / 377, h2 = w2 * 176 / 129; F('mouthOpen', 0, y + h * k / 2 - h * 0.25, w1 * (0.9 + 0.1 * m), { h, sy: k, alpha: op * (1 - sad) }); F('mouthO', 0, y + h2 * k / 2 - h2 * 0.25, w2, { h: h2, sy: k, alpha: op * sad }); }
  }
  function drawFace(r) {
    L.headPatch(r, 'head', FACE, { mask: M.head });
    frontHair(r, 'hairShade', { masked: M.head, alpha: 0.85 }, 1.2, 1.8);
    for (const s of [-1, 1]) L.paintedEye(r, s, { x: 10.1, y: EY, w: 23, h: 11.8, tilt: -0.05, irisW: 9.7, irisAspect: 1.08, irisY: 0.5, lookX: 1.7, lookY: 0.7, maxOpen: 0.86, closedW: 17.5, closedY: EY + 2.4, happyW: 15.5, happyY: EY + 1.2, parts: { white: 'eyeWhiteC', lash: 'eyeLashC' } });
    L.onFace(r, 'iris', 14.6, EY + 7.4, 1.1, { h: 1.1, n: 2, tint: [0.25, 0.1, 0.12] }); // beauty mark
    mouth(r);
  }
  const drawBrows = (r) => { const q = r.q; for (const s of [-1, 1]) L.onFace(r, 'brow', s * (10.4 - q.browForm * 0.8), EY - 7.8 - q.brow * 2 - (s > 0 ? (r.prop.browR || 0) * 1.1 : 0), 14.6, { h: 4.3, a: s * (0.17 - q.browForm * 0.26), flip: s < 0, tint: [0.55, 0.5, 0.6] }); };
  // columns: where a pixel column of the front hair picture goes, per row; the parting opens wider towards the eyes. rows: raised hairline
  const HX = [0, 140, 281, 370, 465, 560, 669], HTOP = [-46, -27, -9, 1.5, 11.5, 23, 37], HEYE = [-46, -32, -17.6, -1, 17.4, 26, 37], HV = [0, 0.1, 0.25, 0.36, 0.5, 1], HY = [-41.5, -32.5, -19.8, -9.5, 6, 61], at = (X, Y, x) => { let i = 0; while (i < X.length - 2 && x > X[i + 1]) i++; return lerp(Y[i], Y[i + 1], (x - X[i]) / (X[i + 1] - X[i])); };
  const HCOL = 12, HROW = 10, HPIN = 4;
  function frontGrid(r) { // upper part lies on the skull, the long sides hang on chains
    const Z = (x, y) => r.faceZ(x, y) + 4, pos = (i, j) => { const v = j / HROW, px = i / HCOL * 669, k = ease((v - 0.2) / 0.28); return [lerp(at(HX, HTOP, px), at(HX, HEYE, px), k), at(HV, HY, v)]; };
    const cols = r.mem.front.map((c, i) => {
      const out = []; for (let j = 0; j < HPIN; j++) { const [x, y] = pos(i, j); out.push(r.head(x, y, Z(x, y))); }
      const [x0, y0] = pos(i, HPIN), off = []; for (let j = HPIN + 1; j <= HROW; j++) { const [x, y] = pos(i, j); off.push([x - x0, y - y0, 0]); }
      return [...out, ...swing(c, hang(r, x0, y0, Z(x0, y0), off), r.S)];
    }); return Array.from({ length: HROW + 1 }, (_, j) => cols.map((c) => c[j]));
  }
  function frontHair(r, name, o, dx, dy) { if (!r.fg) r.fg = L.refine(frontGrid(r), 16, 18); L.mesh(name, dy ? r.fg.map((row) => row.map((p) => [p[0] + dx, p[1] + dy])) : r.fg, o); }
  function drawBangs(r) { // slim painted locks that sweep from the parting over the temples
    [[[-6, -26], [-7.5, -16], [-11.5, -7], [-17, 0], [-21.5, 5]], [[11, -23], [15.5, -14], [18, -5], [21.5, 3]]].forEach((p, i) => { const pts = p.map(([x, y]) => r.face(x, y, 4)); L.strip('lock2', swing(r.mem.bang[i], pts.map((a) => [a[0], a[1]]), r.S), (k) => [3.4, 2.2][i] * (0.35 + 0.65 * ease(k * 4)) * (1 - k ** 2.6), { rows: 18, flip: i > 0, uv: [0, 0, 1, 0.42] }); });
  }
  function drawLocks(r) { // the swept hair that falls in front of her shoulder
    const m = r.mem, a = swing(m.lock[0], hang(r, -30, 4, 6, [[-6, 20], [-3, 42], [2, 64], [0, 86]]), r.S), b = swing(m.lock[1], hang(r, -24, 14, 8, [[-1, 20], [3, 42], [7, 62], [5, 82]]), r.S), c = swing(m.lock[2], hang(r, 30, 6, 4, [[4, 18], [2, 38], [6, 58]]), r.S);
    L.strip('lock2', c, 8, { flip: true }); L.strip('lock2', b, 9, { tint: [0.92, 0.88, 0.92] }); L.strip('lock', a, 17);
  }
  function drawMess(r) { const k = r.prop.mess || 0; if (k < 0.01) return; [[1, 21, 8, 6.5], [-5, 15, 5, 5], [9, 17, 3, 5]].forEach(([x, ex, h, w]) => { const p = [[x, -31], [x + ex * 0.15, -34 - h * k], [x + ex * 0.65, -35 - h * 1.1 * k], [x + ex, -33 - h * 0.35 * k]].map(([X, Y]) => r.head(X, Y, 6)); L.strip('lock2', p, w * k, { uv: [0, 0.5, 1, 1], alpha: min(1, k * 2), flip: ex < 0 }); }); }
  function drawEarrings(r) { [-1, 1].forEach((s, i) => { const p = swing(r.mem.ear[i], [r.head(s * 20, 11.5, 3), r.head(s * 20, 18.5, 3), r.head(s * 20, 26.5, 3)], r.S); L.strip('earring', p, 3.8, { rows: 6, alpha: ease((0.42 - r.headYaw * s) / 0.22) }); }); }
  function drawMic(r) {
    const k = r.prop.mic || 0; if (k < 0.01) return; const q = mic(r.pelvis[1], r.prop.tilt, ease(k)), al = min(1, k * 1.8), top = q.at(1 - 24 / q.h), n = [cos(q.a), sin(q.a)], row = (p, w) => [[p[0] - n[0] * w, p[1] - n[1] * w], [p[0] + n[0] * w, p[1] + n[1] * w]], base = q.at(26 / q.h);
    L.mesh('micStand', [row(top, 17), row(base, 17)], { uv: [0, 0, 1, 0.8], alpha: al }); L.mesh('micStand', [row(base, 17), row(q.foot, 17)], { uv: [0, 0.8, 1, 1], alpha: al });
    L.sprite('mic', q.top, 23, q.a + 0.12, { ay: 0.42, alpha: al });
  }
  function drawNotes(r) { const k = r.prop.notes || 0; if (k < 0.01) return; const o = r.head(-30, 0, 0); for (let i = 0; i < 6; i++) { const f = (r.t * 0.3 + i / 6) % 1, a = k * sin(PI * f) ** 0.8, z = 0.65 + 0.45 * ease(f * 3); L.sprite(i % 2 ? 'note' : 'notes', [o[0] - 10 - f * 44 + sin(f * 7 + i * 2.1) * 12, o[1] - 4 - f * 92], (i % 2 ? 12 : 17) * z, sin(f * 6 + i) * 0.2, { alpha: a }); } }
  function drawDizzy(ctx, r) { const k = r.prop.dizzy || 0; if (k < 0.01) return; L.flush(ctx); ctx.save(); ctx.globalAlpha = min(1, k); for (let i = 0; i < 4; i++) { const a = r.t * 4 + i * PI / 2, p = r.head(cos(a) * 34, -46 + sin(a) * 8, 0), z = 3.6 + sin(a); ctx.beginPath(); for (let j = 0; j < 8; j++) { const u = j * PI / 4, q = j % 2 ? z * 0.4 : z * 1.5; ctx.lineTo(p[0] + cos(u) * q, p[1] + sin(u) * q); } ctx.closePath(); L.ink(ctx, '#f3cf6e', '#8a5a20', 0.8); } ctx.restore(); }

  function draw(ctx, r) {
    bigHead(r);
    const { arms, legs } = r, z = (S) => ease((arms[S].z + 2) / 14); // an arm passing in front of the body crossfades instead of switching
    const up = (S) => max(S === 'L' ? r.prop.grip || 0 : 0, ease((r.neck[1] + 50 - arms[S].wrist[1]) / 24)), far = (S) => { const k = 1 - 0.14 * clamp(-arms[S].z / 40, 0, 1); return [k, k, k]; };
    drawBackHair(r);
    for (const S of ['L', 'R'].sort((a, b) => legs[a].z - legs[b].z)) drawShoe(r, S);
    for (const S of ['L', 'R']) drawArm(r, S, 0, 1, far(S));
    drawNeck(r); drawTorso(r); drawGown(r); drawNecklace(r);
    for (const S of ['L', 'R']) drawArm(r, S, 0.34, z(S));
    drawFace(r); drawLocks(r); frontHair(r, 'hairF', {}); drawEarrings(r); drawBangs(r); drawBrows(r); drawMess(r); drawMic(r);
    for (const S of ['L', 'R']) drawArm(r, S, 0.34, z(S) * up(S));
    drawNotes(r); drawDizzy(ctx, r);
    return { special: r.head(-30, -14, 0) };
  }
  L.register('reika', { dims: D, height: 446, init, pose, motions, draw });
})();
