// Nemu: the sleepy puzzle prodigy who floats. Painted layers (characters/nemu/parts) over the live skeleton; her head (face and the hair round it) is cut from the design picture.
// She never stands: on the floor she hovers in a seated pose (g.air keeps her weight off her feet, g.rise sets the height), and her long hair hangs on chains.
(function () {
  const { sin, cos, abs, min, max, PI, hypot, atan2, sign } = Math;
  const D = { headUp: 23.5, headW: 25, headH: 28.85, neckY: -379.7, shoulderY: -342, shoulderW: 31.5, hipY: -222, hipW: 17, thigh: 74, shin: 108, ankle: 40, kneeR: 13, upperArm: 68, foreArm: 66, seat: 15, faceDepth: 0.6 };
  const DD = { ...Live.DIMS, ...D }, { env, ease, lerp, lerpP, clamp, noise } = Live;
  const win = (t, a, b, i, o) => env(t - a, b - a, i, o); // 0 -> 1 -> 0 between the times a and b
  // Her head is the design picture's own head (characters/nemu/source/design.png): face, eyes, mouth and the hair round the head (dCap in front, dSide behind her shoulders) are cut from it by tools/prep/nemu_prep.py.
  // The pieces keep the picture's orientation; REF says where the head centre is in the picture, how large a pixel is and how far the head is tilted there. At rest she holds exactly that tilt.
  const REF = { roll: -0.15865, cx: 665.4, cy: 210.5, u: 0.2234 }, RC = cos(REF.roll), RS = sin(REF.roll);
  const BOX = {dArc: [523, 6, 676, 118], dCap: [488, 40, 850, 688], dSide: [400, 41, 952, 530], dNape: [583, 283, 763, 359], dFace: [564, 125, 773, 350], dEyeL: [562, 228, 664, 292], dEyeR: [686, 210, 780, 272], dMouth: [658, 296, 694, 320]}; // where each piece lies in the picture
  const headXY = (px, py) => { const dx = (px - REF.cx) * REF.u, dy = (py - REF.cy) * REF.u; return [dx * RC + dy * RS, -dx * RS + dy * RC]; }; // picture pixel -> head coordinates
  const put = (L, name, f, nx, ny, o) => { const b = BOX[name], g = []; for (let j = 0; j <= ny; j++) { const row = []; for (let i = 0; i <= nx; i++) { const h = headXY(lerp(b[0], b[2], i / nx), lerp(b[1], b[3], j / ny)); row.push(f(h[0], h[1])); } g.push(row); } return L.mesh(name, g, o); };
  const HIP = DD.hipY - DD.shoulderY, FINGER = 15; // wrist to fingertip

  // ================================================================ inverse kinematics (as in sayo.js)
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
      a = atan2(s * e[0], e[1]); f = Math.asin(clamp(e[2], -1, 1)); ea = atan2(s * h[0], h[1]); if (p[3] > 0 && ea < 0) ea += 2 * PI; if (p[3] < 0 && ea > 0) ea -= 2 * PI; ef = Math.asin(clamp(h[2], -1, 1));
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
  const eyes = (g, v, k = 1) => { g.eyeL = lerp(g.eyeL, v, k); g.eyeR = lerp(g.eyeR, v, k); };
  const add = (g, o, k) => { for (const n in o) g[n] += o[n] * k; };
  const set = (g, o, k) => { for (const n in o) g[n] = lerp(g[n], o[n], k); };

  // ================================================================ the float
  const HOVER = 46; // how high her lowest foot hangs above the floor
  const LEGS = { LLf: 1.5, LLk: 2.0, LLa: -0.03, RLf: 1.4, RLk: 1.46, RLa: -0.02 }, CURL = { LLf: 1.85, LLk: 3.0, LLa: -0.02, RLf: 1.75, RLk: 2.75, RLa: -0.02 };
  const lowest = (o) => { const r = Live.solve(DD, { ...Live.REST, air: 1, ...o }); return max(r.legs.L.toe[1], r.legs.R.toe[1]); }, RISE = HOVER + lowest(LEGS), RISE_CURL = 12 + lowest(CURL);
  // seated in the air: thighs forward, shins hanging and swinging a little, a slow bob. k blends it in; prop.splayL / R turn the shins outwards (knees together, feet apart)
  function float(g, t, k = 1) {
    const a = sin(t * 0.9) * 0.06, b = sin(t * 0.9 + 2.2) * 0.07;
    set(g, { LLf: LEGS.LLf, LLk: LEGS.LLk + a, LLa: LEGS.LLa, RLf: LEGS.RLf, RLk: LEGS.RLk + b, RLa: LEGS.RLa, air: 1, rise: RISE + sin(t * 1.15) * 3.2 + sin(t * 0.47) * 1.3 }, k);
    g.prop.splayL = 0.2 * k; g.prop.splayR = 0.15 * k;
  }
  const arms = (g, t, a = 0.36, ea = 0.27, f = 0.06, ef = 0.2) => { Live.arm(g, 'L', a + noise(t * 0.5, 1) * 0.02, f, ea + sin(t * 0.8) * 0.02, ef); Live.arm(g, 'R', a + noise(t * 0.5, 2) * 0.02, f, ea + sin(t * 0.8 + 2) * 0.02, ef); };
  // both sleeves round the pillow (prop.pillow shows it, prop.hug brings the forearms in front of it)
  function hug(g, k) { onBody(g, 'L', 0.42, 0.52, 44, k, [0.9, 0.6, 0.1]); onBody(g, 'R', -0.3, 0.62, 48, k, [0.9, 0.6, 0.1]); g.prop.pillow = k; g.prop.hug = k; }

  // ================================================================ personality on top of the shared states
  // extra channels in g.prop (all fade by themselves): float pool drift lift puff = hair and cloth; splayL splayR = shins; handL handR = hand out of the sleeve, near = hand towards the viewer; hug pillow console cube spin solved spark boop yawn
  function pose(g, I, t, A) {
    const st = I.st, seated = I.support && !['drag', 'fall', 'walk'].includes(st), p = g.prop, d = I.dragAng || 0;
    g.sway *= 0.35; g.lean *= 0.5; g.roll = REF.roll + (g.roll - REF.roll) * 0.6; g.form = 0; g.blush = 0.25; g.browForm = -0.08; // calm and sleepy: small movements, head a little to one side
    g.yaw -= noise(t * 0.45, 2) * 0.072; // her head hardly sways by itself (the shared idle adds noise * 0.08), so a turn to the left is as large as one to the right
    if (I.look && st !== 'sleep' && st !== 'walk') { g.yaw -= I.lookX * 0.1; g.pitch -= I.lookY * 0.04; g.bodyYaw -= I.lookX * 0.02; } // follows the cursor with her whole head, a little less than the others
    arms(g, t); p.float = seated ? 0.35 : 1; p.pool = seated || st === 'drag' || st === 'fall' ? 0 : 1;
    if (seated) { Live.leg(g, 'L', 1.36, 1.42 + sin(t * 1.3) * 0.1, -0.02); Live.leg(g, 'R', 1.34, 1.36 + sin(t * 1.3 + 2.3) * 0.1, -0.02); p.splayL = 0.12; p.splayR = 0.1; g.bodyPitch = 0; }
    else if (st !== 'drag') float(g, t);
    if (st === 'idle') { const dz = ease((noise(t * 0.23, 7) - 0.3) * 2.2); eyes(g, 1 - 0.42 * dz); g.pitch += 0.07 * dz; g.roll -= 0.03 * dz; } // waves of drowsiness
    if (st === 'walk') { // drifts sideways in her floating pose, everything that hangs trails behind
      const f = I.facing; g.bodyYaw = 0.13 * f; g.yaw = 0.24 * f; g.lean = 0.085 * f; g.roll = REF.roll * 0.5 + 0.06 * f; g.pitch = 0.03; g.sway = 0; g.lookX = 0.6 * f; g.lookY = 0.1; p.drift = f;
      p.splayL = 0.2 + 0.14 * f; p.splayR = 0.15 - 0.14 * f; g.La += 0.1 * f; g.Lea += 0.16 * f; g.Ra -= 0.1 * f; g.Rea -= 0.16 * f; g.rise = RISE + sin(t * 1.15) * 2;
    } else if (st === 'sleep') { // curled up low over the floor (or seated), sleeves round her pillow, cheek on it
      const b = sin(t * 1.25);
      if (!seated) { set(g, CURL, 1); g.rise = RISE_CURL + b * 1.6; p.splayL = 0.3; p.splayR = 0.26; }
      g.bodyPitch = 0.42 + b * 0.02; g.pitch = 0.2 + b * 0.02; g.roll = 0.2 + b * 0.015; g.yaw = 0.1; g.lean = 0.02; eyes(g, 0); g.mouth = max(I.talk || 0, 0.02 + max(0, b) * 0.04); g.blush = 0.4; g.sway = 0; hug(g, 1);
    } else if (st === 'drag') { // dangles like a sleepy cat, unbothered
      const q = sin(t * 2.3) * 0.05; g.air = 1; g.rise = 0; Live.leg(g, 'L', 0.16 + q, 0.26 + q, 0.03 - d * 0.45); Live.leg(g, 'R', 0.3 - q, 0.52 - q, 0.03 + d * 0.45); p.splayL = 0.05; p.splayR = 0.03; // limp legs keep hanging straight down
      Live.arm(g, 'L', 0.16, 0.22, 0.06, 0.34); Live.arm(g, 'R', 0.16, 0.22, 0.06, 0.34);
      g.pitch = 0.16; g.roll = -0.06 - d * 0.3; g.yaw = 0; g.bodyPitch = 0.08; g.lookX = 0; g.lookY = 0.3; g.wide = 0; g.brow = 0; g.browForm = 0; g.form = 0; g.mouth = I.talk || 0; eyes(g, 0.82);
    } else if (st === 'fall') { // sinks like a feather in her floating pose: hair, sleeves and hem billow upwards
      p.lift = 1; arms(g, t, 0.72, 0.98, 0.1, 0.22); g.pitch = 0.1; g.lookX = 0; g.lookY = 0.5; g.wide = I.high ? 0.25 : 0; g.brow = I.high ? 0.3 : 0; g.browForm = 0; g.form = 0; g.mouth = I.talk || 0; eyes(g, 1); g.rise = RISE + sin(t * 2) * 1.5; g.bodyPitch = -0.04;
    } else if (st === 'land') { eyes(g, 1); g.bodyPitch = 0; }
    else if (st === 'pat') { // leans into the hand like a cat
      const k = ease(I.stT / 0.45); arms(g, t); g.smileEye = k; g.roll = lerp(g.roll, 0.11 + sin(t * 2.4) * 0.04, k); g.pitch = -0.05 * k; g.rise += (seated ? 0 : 2.5) * k; g.blush = 0.25 + 0.5 * k; g.form = 0.75 * k; g.brow = 0.25 * k; g.lean += 0.02 * k;
    }
  }

  // ================================================================ motions
  const bob = (t, deep, rate, damp) => -deep * Math.exp(-t * damp) * sin(t * rate); // arriving, she sinks on and comes back up (starts at 0)
  const motions = {
    // slow little wave: the sleeve flops over her hand
    greet: { dur: 2.8, pose(g, t) {
      const k = win(t, 0.1, 2.8, 0.5, 0.6), w = sin((t - 0.6) * 5.2) * win(t, 0.55, 2.3, 0.4, 0.5), bl = win(t, 0.15, 0.75, 0.2, 0.25);
      onBody(g, 'R', 1.75 + w * 0.2, 0.06, 26, k, [0.5, 1, 0, -1]); g.Rea += w * 0.2; add(g, { roll: 0.15, yaw: 0.04, form: 0.35, brow: 0.2 }, k); set(g, { lookX: 0, lookY: 0 }, k); eyes(g, 0, bl); add(g, { pitch: 0.07 }, bl);
    } },
    // click: turns to you, slow blink, tiny wave of the other sleeve
    wave: { dur: 2.3, pose(g, t) {
      const k = win(t, 0.05, 2.3, 0.35, 0.55), bl = win(t, 0.35, 1.0, 0.22, 0.28), w = sin((t - 0.9) * 7) * win(t, 0.85, 1.9, 0.3, 0.4);
      set(g, { yaw: 0, lookX: 0, lookY: 0, pitch: -0.03 }, k); add(g, { roll: -0.06, brow: 0.3 }, k); eyes(g, 0, bl); onBody(g, 'L', -1.7 - w * 0.16, 0.12, 28, win(t, 0.6, 2.2, 0.4, 0.45), [0.5, 1, 0, -1]); g.Lea -= w * 0.2; add(g, { form: 0.3 }, win(t, 1, 2.2, 0.3, 0.4));
    } },
    // tilts her head and pokes the air towards you
    click2: { dur: 2.7, pose(g, t) {
      const k = win(t, 0.1, 2.7, 0.45, 0.6), jab = win(t, 1.05, 1.5, 0.1, 0.25), o = win(t, 0.25, 2.5, 0.3, 0.4);
      add(g, { roll: 0.24, yaw: 0.05, brow: 0.35 }, k); set(g, { lookX: 0.15, lookY: 0 }, k); onBody(g, 'R', 1.42 - jab * 0.16, -0.06 - jab * 0.1, 30 + jab * 10, k, [0.6, 1, -0.2, -1]); g.prop.handR = o; g.prop.near = jab; if (o > 0.4) g.hands.R = 'point';
      eyes(g, 0.85, k); add(g, { form: 0.3 }, win(t, 1.3, 2.6, 0.3, 0.4)); g.prop.boop = win(t, 1.12, 1.75, 0.08, 0.4);
    } },
    // while speaking: one sleeve lifts in a small shrug
    talk1: { dur: 2.8, pose(g, t) {
      const k = win(t, 0.1, 2.8, 0.5, 0.6), a = win(t, 0.3, 1.5, 0.4, 0.5), b = win(t, 1.3, 2.6, 0.4, 0.5);
      onBody(g, 'L', -1.75 - a * 0.25, 0.5 - a * 0.16 - b * 0.05, 30, k, [0.3, 1, -0.4]); add(g, { roll: 0.1, yaw: -0.05, brow: 0.2 }, a); add(g, { roll: -0.04, pitch: 0.06 }, b); set(g, { lookX: 0, lookY: 0 }, k);
    } },
    // plays her handheld console for a moment
    idle1: { dur: 4.2, pose(g, t) {
      const k = win(t, 0.1, 4.2, 0.6, 0.65), c = win(t, 0.25, 3.95, 0.45, 0.4), tap = sin(t * 13) * win(t, 1.1, 3.2, 0.3, 0.3), hit = win(t, 2.6, 3.4, 0.2, 0.35);
      onBody(g, 'L', -0.52, 0.5 + tap * 0.012, 46, k, [0.9, 0.7, 0]); onBody(g, 'R', 0.52, 0.5 - tap * 0.012, 46, k, [0.9, 0.7, 0]); g.prop.console = c; g.prop.handL = g.prop.handR = c; if (c > 0.4) g.hands.L = g.hands.R = 'hold';
      add(g, { pitch: 0.2, bodyPitch: 0.05 }, k); set(g, { yaw: 0, roll: -0.03, lookX: sin(t * 3.1) * 0.12, lookY: 0.9 }, k); add(g, { wide: 0.3, brow: 0.3, form: 0.5 }, hit); eyes(g, 0.9, k);
    } },
    // rubs an eye with her sleeve and yawns
    idle2: { dur: 3.8, pose(g, t) {
      const k = win(t, 0.15, 3.3, 0.6, 0.7), rub = sin(t * 10) * win(t, 0.9, 2.1, 0.25, 0.3), y = win(t, 1.5, 3.3, 0.5, 0.55);
      onFace(g, 'R', 0.42 + rub * 0.05, 0.36 + rub * 0.03, 30, k, 8, [0.75, 0.8, 0.05]); add(g, { roll: 0.1, pitch: 0.05 }, k); add(g, { pitch: -0.13, brow: 0.35 }, y);
      g.eyeR = lerp(g.eyeR, 0, win(t, 0.5, 2.5, 0.3, 0.35)); g.eyeL = lerp(g.eyeL, 0, y * 0.95 + win(t, 0.5, 2.5, 0.3, 0.35) * 0.35); g.mouth = max(g.mouth, y * 0.95); g.prop.yawn = y; set(g, { lookX: 0, lookY: 0 }, k);
    } },
    // floats a little higher, stretches lazily, sinks back
    idle3: { dur: 4.4, pose(g, t) {
      const up = win(t, 0.2, 3.5, 0.9, 0.9), s = win(t, 0.8, 2.9, 0.7, 0.7), sink = win(t, 3.0, 4.4, 0.5, 0.7);
      g.rise += 12 * up - 5 * sink; set(g, { La: 2.3, Lf: 0.12, Lea: 2.55, Lef: 0.1, Ra: 2.2, Rf: 0.12, Rea: 2.75, Ref: 0.1 }, s); g.prop.handL = g.prop.handR = s * 0.7; if (s > 0.4) g.hands.L = g.hands.R = 'open';
      set(g, { LLf: 0.5, LLk: 0.5, RLf: 0.42, RLk: 0.3 }, s); g.prop.splayL = lerp(g.prop.splayL, 0.06, s); g.prop.splayR = lerp(g.prop.splayR, 0.05, s);
      add(g, { pitch: -0.2, roll: 0.06, brow: 0.3, bodyPitch: -0.07 }, s); eyes(g, 0, win(t, 0.7, 3.1, 0.4, 0.5)); g.mouth = max(g.mouth, s * 0.22); add(g, { form: 0.4 }, sink);
    } },
    // seated: nods off, catches herself
    sit1: { dur: 4.2, pose(g, t) {
      const nod = ease(t / 1.7) * (1 - ease((t - 1.95) / 0.16)), jolt = win(t, 1.95, 2.75, 0.1, 0.45), look = win(t, 2.4, 3.9, 0.3, 0.5), sh = win(t, 2.9, 4.2, 0.4, 0.5);
      add(g, { pitch: 0.42, roll: -0.14, bodyPitch: 0.1 }, nod); eyes(g, 0, ease(t / 1.1) * (1 - ease((t - 1.95) / 0.12))); g.mouth = max(g.mouth, 0.1 * nod);
      add(g, { pitch: -0.13, brow: 0.9, wide: 0.85, rise: g.sit > 0.5 ? 0 : 3 }, jolt); eyes(g, 1.12, jolt); set(g, { lookX: sin((t - 2.4) * 5.2) * 0.75, lookY: 0, yaw: sin((t - 2.4) * 5.2) * 0.16 }, look); add(g, { blush: 0.4, form: -0.35, roll: 0.05 }, sh);
    } },
    // eyes shut: a huge yawn, rubs her eyes with a sleeve, stretches, lids back to half open
    wake: { dur: 3.2, pose(g, t) {
      const y = win(t, 0.1, 1.55, 0.45, 0.45), rubK = win(t, 0.95, 2.45, 0.45, 0.45), rub = sin(t * 11) * win(t, 1.3, 2.1, 0.2, 0.25), st = win(t, 1.9, 3.0, 0.45, 0.5), open = ease((t - 2.2) / 0.6), sleepy = 1 - ease((t - 0.1) / 0.9);
      set(g, { pitch: 0.2, roll: 0.16, bodyPitch: 0.25 }, sleepy); add(g, { pitch: -0.16, brow: 0.4 }, y); g.mouth = max(g.mouth, y); g.prop.yawn = y;
      onFace(g, 'R', 0.42 + rub * 0.05, 0.36, 30, rubK, 8, [0.75, 0.8, 0.05]); add(g, { roll: 0.08 }, rubK);
      add(g, { rise: g.sit > 0.5 ? 0 : 6, La: 0.25, Lea: 0.3, bodyPitch: -0.05, pitch: -0.06 }, st); g.eyeL = open; g.eyeR = open * (1 - rubK * 0.9); g.lookX = g.lookY = 0;
    } },
    // arrives from a small drop: barely notices, one soft bob
    dropLow: { dur: 1.5, pose(g, t) {
      const k = env(t, 1.5, 0.05, 0.6); g.rise += bob(t, 11, 6.2, 3) * (g.sit > 0.5 ? 0 : 1); g.prop.puff = 0.3 * win(t, -0.2, 1.1, 0.25, 0.8); eyes(g, 0, win(t, 0.25, 0.8, 0.2, 0.25)); add(g, { pitch: 0.05 }, k);
    } },
    // arrives from high up: sinks deep and comes back slowly while her hair mushrooms, then looks round, puzzled
    dropHigh: { dur: 3, pose(g, t) {
      const land = env(t, 1.6, 0.04, 1.2), look = win(t, 1.15, 2.75, 0.35, 0.45), sw = sin((t - 1.2) * 4.2);
      g.rise += bob(t, 26, 4.3, 1.75) * (g.sit > 0.5 ? 0 : 1); g.prop.puff = win(t, -0.3, 1.9, 0.35, 1.4); g.prop.lift = 0.35 * (1 - ease(t / 0.5));
      arms(g, t, 0.36 + 0.3 * land, 0.27 + 0.55 * land); add(g, { pitch: 0.12, bodyPitch: 0.06 }, land); eyes(g, 0.25, win(t, 0, 0.9, 0.08, 0.5));
      set(g, { yaw: sw * 0.3, lookX: sw * 0.85, lookY: -0.1 }, look); add(g, { brow: 0.55, browForm: -0.5, roll: 0.07 * sw, wide: 0.2 }, look); add(g, { roll: 0.12, form: -0.2 }, win(t, 2.2, 3, 0.3, 0.4)); eyes(g, 0, win(t, 2.55, 2.9, 0.12, 0.15));
    } },
    // "Solved": a scrambled cube floats up, she studies it for a beat, gives it one lazy poke, it spins and comes out solved in a burst of sparkles; the smallest proud smile
    special: { dur: 5.4, pose(g, t) {
      const p = g.prop, c = win(t, 0.1, 5.1, 0.5, 0.5), study = win(t, 0.3, 4.1, 0.45, 0.5), arm = win(t, 1.3, 2.75, 0.4, 0.55), jab = win(t, 1.78, 2.15, 0.09, 0.22), proud = win(t, 3.0, 5.1, 0.45, 0.6);
      p.cube = c; p.spin = 3 * ease((t - 1.9) / 1.15); p.solved = ease((t - 2.3) / 0.5); p.spark = clamp((t - 2.85) / 1.1, 0, 1);
      add(g, { yaw: 0.2, pitch: 0.07, roll: 0.13 }, study); set(g, { lookX: 0.75, lookY: 0.45 }, study); eyes(g, 0.78, win(t, 0.5, 1.7, 0.3, 0.3)); add(g, { brow: -0.2, browForm: 0.25 }, win(t, 0.5, 1.7, 0.3, 0.3));
      onBody(g, 'R', 2.15 - jab * 0.1, 0.21 - jab * 0.07, 30 + jab * 5, arm, [0.6, 1, -0.2, -1]); p.handR = win(t, 1.4, 2.6, 0.3, 0.35); if (p.handR > 0.4) g.hands.R = 'point';
      add(g, { form: 0.85, brow: 0.3, blush: 0.2 }, proud); set(g, { lookX: 0, lookY: 0, yaw: 0.04, roll: 0.1 }, win(t, 3.5, 5.2, 0.45, 0.5)); eyes(g, 0.7, win(t, 3.3, 4.9, 0.4, 0.5));
    } },
  };

  // ================================================================ painted parts
  // chain update that is carried along with its root (0 = lags fully, 1 = moves with it)
  const pull = (c, rest, S, keep) => { if (c.p && c.r0 && !S.reset) for (let i = 1; i < c.p.length; i++) { c.p[i][0] += (rest[0][0] - c.r0[0]) * keep; c.p[i][1] += (rest[0][1] - c.r0[1]) * keep; } c.r0 = [rest[0][0], rest[0][1]]; return c.update(rest, S); };
  const lag = (c, rest, S, keep = 0.8) => { const p = pull(c, rest, S, keep); return p.map((q, i) => [q[0] - rest[i][0], q[1] - rest[i][1]]); };
  const SWING = 0.44, swing = (r) => SWING * Math.tanh(atan2(r.S.gx / 9, r.S.gy) / SWING) * ease(r.q.air); // carried, she swings softly: never further than this, so her feet stay inside the window
  const soft = (v, lo, hi, m) => (v > hi - m ? hi - m + m * Math.tanh((v - hi + m) / m) : v < lo + m ? lo + m - m * Math.tanh((lo + m - v) / m) : v);
  // nothing may leave the window: chain points are bent back softly before they reach its edge (also while she is carried at an angle). pad = half width of what is drawn round the points
  function keepIn(r, pts, pad = 0) {
    const an = swing(r), c = cos(an), s = sin(an), H = 440;
    for (const p of pts) { const x = p[0] * c - (p[1] + H) * s, y = p[0] * s + (p[1] + H) * c, X = soft(x, -194 + pad, 194 - pad, 44), Y = soft(y, H - 548, H + 208, 16); if (X !== x || Y !== y) { p[0] = X * c + Y * s; p[1] = -X * s + Y * c - H; } }
    return pts;
  }
  const CROWN = -32, LEN = 330, HBW = 208, FLOOR = -3; // back hair: top of the sheet on the head, its length and width; where hair lies on the floor
  // painted outline of the back hair, row by row (left and right edge as fractions of the picture), as mesh.js measures it for `fit`
  const HB = [[0.427, 0.552], [0.344, 0.625], [0.281, 0.677], [0.25, 0.729], [0.229, 0.771], [0.198, 0.792], [0.135, 0.875], [0.115, 0.885], [0.062, 0.948], [0.01, 0.979], [0.01, 0.979], [0, 1]];
  const hbEdge = (v) => { const f = clamp((v * 48 - 0.5) / 3, 0, HB.length - 1.001), i = Math.floor(f), k = f - i; return [lerp(HB[i][0], HB[i + 1][0], k), lerp(HB[i][1], HB[i + 1][1], k)]; };
  const P = {
    // Where a point of the hanging hair is. x0, y0: its place in the resting sheet, measured from the crown (y0 down). Near the head it is carried by the head, further down it hangs free:
    // it waves slowly as if in water (prop.float), trails behind a drift (prop.drift -1..1), rises while she sinks through the air (prop.lift), mushrooms when she arrives (prop.puff),
    // spreads on the floor (prop.pool) and keeps hanging straight down while she is carried at an angle.
    hair(r) {
      const p = r.prop, an = swing(r), ca = cos(an), sa = sin(an), hc = r.headC, t = r.t, flo = p.float || 0, drift = p.drift || 0, lift = p.lift || 0, puff = p.puff || 0, pool = p.pool || 0;
      const free = (x0, y0, ph = 0) => { // where it hangs when nothing carries it
        const s = clamp(y0 / LEN, 0, 1.2), e = abs(x0) / 118;
        const x = x0 + sin(t * 0.85 - s * 3.3 + ph) * (1.5 + 5.5 * flo) * s ** 1.3 + x0 * s * (0.06 * flo + 0.26 * lift + 0.5 * puff * s) - drift * 50 * s ** 1.7;
        const y = y0 - (lift * LEN * (0.2 + 0.2 * min(1, e)) + puff * (26 + 60 * min(1, e)) + abs(drift) * 8) * s ** 1.9 - sin(t * 0.6 + ph * 1.7) * 2.5 * flo * s;
        let X = hc[0] + x * ca + (y + CROWN) * sa, Y = hc[1] - x * sa + (y + CROWN) * ca;
        if (pool > 0 && Y > FLOOR - 16) { const over = Y - FLOOR + 16, k = 13 * (1 - Math.exp(-over / 13)); X += (x0 < 0 ? -1 : 1) * (over - k) * 0.8 * pool * (0.4 + 0.6 * min(1, e)); Y = lerp(Y, FLOOR - 16 + k, pool); }
        return [X, Y];
      };
      const F = (x0, y0, ph = 0) => { const f = ease((clamp(y0 / LEN, 0, 1.2) - 0.05) / 0.24), a = r.head(x0, CROWN + y0, -8), b = free(x0, y0, ph); return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)]; };
      F.free = free; return F;
    },
    // back hair: a sheet over chains that fan out from the crown. far = the darker layer behind
    hairBack(r, L, F, far) {
      const m = far ? r.mem.far : r.mem.back, C = m.length, R = 9, k0 = far ? 1.08 : 1, grid = [], rest = [];
      const cols = m.map((c, i) => { const q = Array.from({ length: R }, (_, j) => { const v = (j / (R - 1)) ** 0.92, e = hbEdge(v), u = i / (C - 1), x0 = (far ? 0.5 - lerp(e[0], e[1], 1 - u) : lerp(e[0], e[1], u) - 0.5) * HBW * k0; return F(x0, v * LEN * (far ? 1.03 : 1), i * 0.9 + (far ? 2 : 0)); }); rest.push(q); return keepIn(r, pull(c, q, r.S, 0.45)); });
      for (let j = 1; j < R; j++) for (let i = 1; i < C; i++) { const gap = max(1.5, (rest[i][j][0] - rest[i - 1][j][0]) * 0.35), a = cols[i - 1][j], b = cols[i][j]; if (b[0] - a[0] < gap) { const mid = (a[0] + b[0]) / 2; a[0] = mid - gap / 2; b[0] = mid + gap / 2; } } // strands never cross
      for (let j = 0; j < R; j++) grid.push(cols.map((c) => c[j]));
      L.mesh('hairBackD', L.refine(grid, 16, 14), { fit: 'grow', flip: !!far, tint: far ? [0.965, 0.968, 0.985] : undefined });
    },
    // long lock on a chain. o: { name, side, x, spread, y0, len, half, uv, ph, tint, taper }
    lock(r, L, F, c, o) {
      const n = 8, rest = Array.from({ length: n }, (_, i) => { const s = i / (n - 1); return F(o.side * (o.x + o.spread * s ** 1.2), o.y0 + s * o.len, o.ph); }), p = keepIn(r, pull(c, rest, r.S, 0.5), o.half);
      L.strip(o.name, p, o.taper ? (k) => o.half * (1 - ease((k - 0.6) / 0.4) * 0.9) : o.half, { rows: 18, flip: o.side > 0, uv: o.uv, tint: o.tint });
    },
    // torso point that breathes
    chest: (r) => (x, y, z) => { const k = clamp((-y - 285) / 50, 0, 1); return r.body(x * (1 + r.breath * 0.012 * k), y - r.breath * 1.0 * k, z); },
    // hoodie point: on the torso above the hip line, on the thighs below it
    lap(r) {
      const c = P.chest(r), up = (S) => clamp(-r.legAt(S, 1).n[1], 0, 1), uL = up('L'), uR = up('R');
      return (x, y, z) => {
        const d = y - D.hipY; if (d <= 0) return c(x, y, z);
        const u = clamp(x / 70 + 0.5, 0, 1), f = (S) => { const p = r.legAt(S, d), q = r.legAt(S, 0); return [p.p[0] - q.p[0], p.p[1] - q.p[1], p.p[2] - q.p[2]]; }, a = f('L'), b = f('R'), m = a.map((v, i) => lerp(v, b[i], u)), p = r.body3(x, D.hipY, z);
        return r.proj([p[0] + m[0], p[1] + m[1] - lerp(uL, uR, u) * min(10, d * 0.7), p[2] + m[2]]);
      };
    },
    // the same with a hem that swings on chains and billows upwards with prop.lift
    cloth(r) {
      const B = P.lap(r), lift = (r.prop.lift || 0) + (r.prop.puff || 0) * 0.5, T = 46, rows = [-266, -238, -210], l = r.mem.hem.map((c, i) => lag(c, rows.map((y) => B((i - 1) * T, y, i === 1 ? 14 : 4)), r.S, 0.85));
      return (x, y, z) => {
        const p = B(x, y, z); if (y <= rows[0]) return p;
        const v = clamp((y - rows[0]) / 28, 0, 1.999), i = Math.floor(v), f = v - i, wl = clamp(-x / T, 0, 1), wr = clamp(x / T, 0, 1), w = [wl, 1 - wl - wr, wr], k = (y - rows[0]) / 56, d = (n) => w.reduce((a, q, c) => a + q * lerp(l[c][i][n], l[c][i + 1][n], f), 0);
        return [p[0] + d(0) + x * 0.12 * lift * k, p[1] + d(1) - lift * 10 * k * k, p[2]];
      };
    },
    hoodie(r, L, B, name, o) { L.patch(name, B, { x: 0, y: HOOD_Y, w: 107.8, h: HOOD_H, rows: 14, cols: 12, z: L.dome(15, 0) }, o); },
    // lining seen behind the neck (always) and through the hem (only while her legs hang down: seated, the lap hides it)
    lining(r, L, B) {
      const up = clamp(-(r.legAt('L', 1).n[1] + r.legAt('R', 1).n[1]) / 2, 0, 1), t = [0.9, 0.9, 0.94], z = L.dome(15, 0);
      L.patch('hoodieBack', B, { x: 0, y: HOOD_Y, w: 107.8, h: HOOD_H * 0.25, rows: 4, cols: 12, z }, { uv: [0, 0, 1, 0.25], tint: t });
      L.patch('hoodieBack', B, { x: 0, y: HOOD_Y + HOOD_H * 0.25, w: 107.8, h: HOOD_H * 0.75, rows: 10, cols: 12, z }, { uv: [0, 0.25, 1, 1], tint: t, alpha: 1 - ease((up - 0.25) / 0.4) });
    },
    hood(r, L) { L.patch('hoodClean', P.chest(r), { x: 0.4, y: -383.5, w: 86, h: 51, z: L.dome(14, 3), warp: (x, y, u, v) => [x, y + 10 * (1 - ease((v + 1) / 1.2))] }); }, // its two wings lie as low as in the design: their tops do not show through her side hair
    // drawstrings hang from the eyelets of the hood
    strings(r, L) {
      const C = P.chest(r), lift = r.prop.lift || 0;
      [-12.4, 13.3].forEach((x, i) => { const sd = i ? 1 : -1, rest = [0, 1, 2, 3].map((j) => C(x + sd * j * (0.5 + 3 * lift), -350 + j * 13.2 - lift * j * j * 2.4, 15.5)); L.strip('string', pull(r.mem.str[i], rest, r.S, 0.85), 2.5, { flip: !i, rows: 10 }); });
    },
    // headphones round her neck settle a moment after the body
    phones(r, L, name, o) { const C = P.chest(r), d = o.d; L.patch(name, (x, y, z) => { const p = C(x, y, z); return [p[0] + d[0], p[1] + d[1], p[2]]; }, { x: 0, y: -383.4, w: 53.3, h: 34, z: L.dome(15, 8), rows: 4, cols: 6 }); },
    neck(r, L) { const a = r.head(0, 22, 2), d = r.body(0, -345, 11), c = r.body(0, -359, 8), b = lerpP(a, c, 0.3); L.strip('neck', [a, b, c, d], 11, { rows: 12, flip: true }); },
    // leg: tights from hip to ankle (the painted knee sits at 0.365 of the picture), then the shoe
    leg(r, L, k, tint) {
      const l = r.legs[k], sd = k === 'L' ? -1 : 1, sp = -sd * (r.prop['splay' + k] || 0), c = cos(sp), sn = sin(sp), turn = (p) => { const dx = p[0] - l.knee[0], dy = p[1] - l.knee[1]; return [l.knee[0] + dx * c - dy * sn, l.knee[1] + dx * sn + dy * c]; }; // prop.splayL / R: the shin swings outwards from the knee
      const a = turn(l.ankle), toe = turn(l.toe), b = L.bend(l.hip, l.knee, a, 24, 0.3), N = 18, pts = [], up = clamp(-r.legAt(k, 1).n[1], 0, 1);
      for (let i = 0; i <= N; i++) { const v = i / N, q = v < 0.365 ? (v / 0.365) * 0.5 : 0.5 + ((v - 0.365) / 0.635) * 0.53, f = min(23.999, q * 24), n = Math.floor(f); pts.push(q > 1 ? [b[24][0] + (b[24][0] - b[23][0]) * (q - 1) * 24, b[24][1] + (b[24][1] - b[23][1]) * (q - 1) * 24] : lerpP(b[n], b[n + 1], f - n)); }
      L.strip('leg', pts, (v) => 15.6 * (1 + 0.14 * up * Math.exp(-(((v - 0.37) / 0.2) ** 2))), { rows: N, flip: k === 'L', tint }); // a knee that points at the viewer is a little bigger
      L.sprite('shoe', a, 40, atan2(toe[0] - a[0], max(8, toe[1] - a[1])) * -0.7 + sp * 0.9, { ax: 0.5, ay: 0.38, flip: k === 'R' });
    },
    shorts(r, L, k, tint) {
      const s = k === 'L' ? -1 : 1, B = r.body, at = (d) => r.proj(r.legAt(k, d).p), pts = [B(s * D.hipW, D.hipY - 21, 3), B(s * D.hipW, D.hipY - 9, 4), at(3), at(13), at(23)];
      L.strip('shorts', pts, D.hipW + 0.6, { rows: 8, flip: true, uv: k === 'L' ? [0, 0, 0.5, 1] : [0.5, 0, 1, 1], tint });
    },
    // free end of a sleeve beyond the wrist: it lags, and when the forearm is not hanging down it flops outwards under its own weight. prop.handL / R pull it back so the hand comes out
    cuff(r, k) {
      const A = r.arms[k], hand = clamp(r.prop['hand' + k] || 0, 0, 1), ext = lerp(16, 4, hand), dx = cos(A.ang), dy = sin(A.ang), w = A.wrist, fl = ((1 - dy) / 2) * (1 - hand) * (1 - (r.prop.lift || 0));
      let fx = dx + A.s * 0.75 * fl, fy = dy + 0.75 * fl - 1.2 * (r.prop.lift || 0) * (1 - hand); const n = hypot(fx, fy) || 1; fx /= n; fy /= n;
      return pull(r.mem.cuff[k], [[w[0], w[1]], [w[0] + (dx * 0.6 + fx * 0.4) * ext * 0.5, w[1] + (dy * 0.6 + fy * 0.4) * ext * 0.5], [w[0] + (dx * 0.25 + fx * 0.75) * ext, w[1] + (dy * 0.25 + fy * 0.75) * ext]], r.S, 0.7);
    },
    // sleeve on a soft centre line (the elbow is a wide arc); it runs on past the wrist over the hand (see cuff). When the arm folds flat the elbow can turn either way; both versions cross-fade.
    sleeve(r, L, k, o = {}) {
      const j = r.arms[k].j, cf = r.cuffs[k], from = o.from || 0, N = 30, w = 0.3, HW = 21, d1 = [(j[1][0] - j[0][0]) * 2, (j[1][1] - j[0][1]) * 2], d2 = [(j[2][0] - j[1][0]) * 2, (j[2][1] - j[1][1]) * 2], a1 = atan2(d1[1], d1[0]), da0 = atan2(d2[1], d2[0]) - a1, da = da0 - 2 * PI * Math.round(da0 / (2 * PI)), fold = (1 - cos(da)) / 2;
      const ext = hypot(cf[2][0] - cf[0][0], cf[2][1] - cf[0][1]) / (hypot(d2[0], d2[1]) || 1) + 0.02, mid = [2 * cf[1][0] - (cf[0][0] + cf[2][0]) / 2, 2 * cf[1][1] - (cf[0][1] + cf[2][1]) / 2];
      const draw = (turn, alpha) => {
        const g = [], a2 = a1 + turn;
        for (let i = 0; i <= N; i++) {
          const q = lerp(-0.07, 1 + ext, lerp(from, 1, i / N)); let p, an, H = HW;
          if (q <= 1) { const h = clamp((q - 0.5 + w) / (2 * w), 0, 1), e = q < 0.5 ? d1 : d2, c = max(0, 1 - abs(q - 0.5) / w) ** 2 * w / 4; an = a1 + turn * ease(h); H = HW * (1 - 0.3 * fold * sin(PI * h)) * (0.74 + 0.26 * ease((q + 0.07) / 0.4)); p = [j[1][0] + e[0] * (q - 0.5) + (d2[0] - d1[0]) * c, j[1][1] + e[1] * (q - 0.5) + (d2[1] - d1[1]) * c]; }
          else { const u = (q - 1) / ext, v = 1 - u, tx = 2 * v * (mid[0] - cf[0][0]) + 2 * u * (cf[2][0] - mid[0]), ty = 2 * v * (mid[1] - cf[0][1]) + 2 * u * (cf[2][1] - mid[1]), dd = atan2(ty, tx) - a2; p = [v * v * cf[0][0] + 2 * u * v * mid[0] + u * u * cf[2][0], v * v * cf[0][1] + 2 * u * v * mid[1] + u * u * cf[2][1]]; an = a2 + (dd - 2 * PI * Math.round(dd / (2 * PI))) * ease(u * 1.6); }
          const dx = cos(an), dy = sin(an); g.push([-1, -0.4, 0.4, 1].map((s) => [p[0] + dy * H * s, p[1] - dx * H * s]));
        }
        L.mesh('sleeve', g, { uv: [0, from, 1, 1], flip: k === 'R', alpha, tint: o.tint });
      };
      const al = o.alpha === undefined ? 1 : o.alpha, x = ease((abs(da) - 2.98) / (PI - 2.98)) * 0.5; draw(da, al); if (x > 0.004) draw(da - 2 * PI * sign(da), al * x);
    },
    // hand: wrist-up pictures under the sleeve. A covered hand hangs limp with the sleeve end, a hand that came out (prop.handL / R) follows the forearm exactly
    hand(r, L, k, o = {}) {
      const A = r.arms[k], cf = r.cuffs[k], out = clamp(r.prop['hand' + k] || 0, 0, 1), d = atan2(cf[2][1] - cf[0][1], cf[2][0] - cf[0][0]) - A.ang, z = 1 + 0.25 * (r.prop.near || 0) * out;
      L.paintedHand(r, k, { w: 11 * z, widths: { open: 20.2 * z, fist: 12 * z, point: 11 * z, peace: 11 * z, hold: 13 * z }, ay: 0.03, ang: A.ang + (d - 2 * PI * Math.round(d / (2 * PI))) * (1 - out), ...o });
    },
    // ---------------------------------------------------------------- things she holds
    pillow(r, L) { const k = r.prop.pillow || 0; if (k < 0.01) return; const z = ease(k), c = P.chest(r)(1, -303, 34); L.sprite('pillow', c, 66 * (0.75 + 0.25 * z), -0.12, { alpha: ease(k * 1.6) }); },
    console(r, L) { const k = r.prop.console || 0; if (k < 0.01) return; const a = r.arms.L.wrist, b = r.arms.R.wrist, c = lerpP(a, b, 0.5), z = ease(k); L.sprite('console', [c[0], c[1] + 9], 44 * (0.7 + 0.3 * z), clamp(atan2(b[1] - a[1], b[0] - a[0]), -0.4, 0.4), { alpha: ease(k * 1.7) }); },
    // puzzle cube: floats in front of her, spins (prop.spin, in turns) and turns from scrambled to solved (prop.solved); sparkles burst with prop.spark
    cubeAt: (r) => { const p = r.body(60, -362, 30); return [p[0], p[1] + sin(r.t * 2.1) * 1.6]; },
    cube(r, L) {
      const p = r.prop, k = p.cube || 0; if (k < 0.01) return; const c = P.cubeAt(r), z = ease(k), sp = p.spin || 0, so = clamp(p.solved || 0, 0, 1), sk = p.spark || 0, pop = 1 + 0.22 * sin(PI * clamp(sk * 2.2, 0, 1)), w = 34 * (0.5 + 0.5 * z) * pop, an = sp * 2 * PI + sin(r.t * 1.3) * 0.06, al = ease(k * 1.6);
      if (so < 1) L.sprite('cubeScrambled', c, w, an, { alpha: al * (1 - ease((so - 0.4) / 0.6)) }); if (so > 0) L.sprite('cubeSolved', c, w * 1.07, an, { alpha: al * ease(so / 0.6) });
      if (sk > 0.001 && sk < 1) for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.4, d = 17 + 36 * (1 - (1 - sk) ** 2) * (0.7 + 0.3 * sin(i * 2.4)); L.sprite('sparkle', [c[0] + cos(a) * d, c[1] + sin(a) * d * 0.9 - sk * 6], (12 + 5 * sin(i * 1.7)) * sin(PI * sk ** 0.6) * 1.2, sk * 0.8 + i * 0.5, { alpha: min(1, sin(PI * sk) * 2.2) }); }
    },
    boop(r, L) { const k = r.prop.boop || 0; if (k < 0.01) return; const a = r.arms.R, c = cos(a.ang), s = sin(a.ang); L.sprite('sparkle', [a.wrist[0] + c * 22, a.wrist[1] + s * 22], 11 * sin(PI * min(1, k)) + 3 * k, r.t * 1.5, { alpha: min(1, k * 1.5) }); }, // little spark at the fingertip of her poke
    // ---------------------------------------------------------------- head: the design's own face and hair (see REF)
    // Eyes: the design's half-lidded eyes. A blink slides the upper lid down over them and ends in the closed line; the gaze moves the inside of the eye;
    // q.wide (or an eye value above 1) lifts the lid a little further, q.smileEye ends in the content arc. Closed line and arc sit where the design's eye is.
    eye(r, L, S) {
      const q = r.q, s = S === 'L' ? -1 : 1, E = EYES[S], op0 = clamp(s < 0 ? q.eyeL : q.eyeR, 0, 1.15), sm = clamp(q.smileEye, 0, 1), op = min(1, op0) * (1 - ease(sm * 1.15)), aw = clamp(q.wide * 1.1 + max(0, op0 - 1) * 5, 0, 1);
      const vis = ease((op - 0.1) / 0.22), lid = max(0.1, op) * (1 + 0.24 * aw * ease((op - 0.6) / 0.4)), top = E.top - 1, gx = clamp(q.lookX, -1.2, 1.2) * 0.8, gy = clamp(q.lookY, -1.2, 1.2) * 0.3;
      if (vis > 0) put(L, 'dEye' + S, (x, y) => {
        const w = ease(1 - ((x - E.x) / 5.6) ** 2 - ((y - E.low + 2.7) / 3.5) ** 2); x += gx * w; y += gy * w;                                            // the iris follows the gaze inside the lids
        if (y < E.low) y = y >= top ? E.low - (E.low - y) * lid : y + (E.low - top) * (1 - lid) * (1 - ease((top - y) / 5));                                 // upper lid down (or up), the skin above follows
        return r.face(x, y, 0.3);
      }, 14, 10, { alpha: vis });
      const shut = min(1, (1 - vis) * 1.6), hp = ease((sm - 0.35) / 0.4);
      if (shut > 0) { L.onFace(r, 'eyeClosed', E.x - s * 0.4, E.low - 1.2, 12.4, { flip: s > 0, alpha: shut * (1 - hp) }); L.onFace(r, 'eyeHappy', E.x - s * 0.4, E.low - 2.9, 12.4, { flip: s < 0, alpha: shut * hp }); }
    },
    // mouth: the design's small arc at rest. For a smile or a pout a small bar is bent in its place; it opens for speech and, with prop.yawn, into a long yawn
    mouth(r, L) {
      const q = r.q, m = clamp(q.mouth, 0, 1), yawn = clamp(r.prop.yawn || 0, 0, 1), op = ease((m - 0.05) / 0.16), x0 = -1.3, y0 = 21.85, fm = clamp(q.form, -1, 1), bar = ease(abs(fm) * 3), w = 2.5 + max(0, fm) * 0.9, curve = 0.3 - fm * 0.8, n = 6, th = 0.32, g = [[], []];
      if (op < 1 && bar < 1) put(L, 'dMouth', (x, y) => r.face(x, y, 0.4), 3, 2, { alpha: (1 - op) * (1 - bar) });
      if (op < 1 && bar > 0) { for (let i = 0; i <= n; i++) { const u = (i / n) * 2 - 1, x = x0 + (u * w) / 2, y = y0 + curve * (u * u - 0.4), a = r.face(x, y - th, 0.4), b = r.face(x, y + th, 0.4); g[0].push([a[0], a[1]]); g[1].push([b[0], b[1]]); } L.mesh('mouthBar', g, { alpha: (1 - op) * bar }); }
      if (op > 0) {
        const k = 0.35 + 0.65 * m, h = 2.2; if (yawn < 1) L.onFace(r, 'mouthOpen', x0, y0 + (h * k) / 2 - h * 0.2, 3.9 * (0.86 + 0.14 * m), { h, sy: k, alpha: op * (1 - yawn) });
        if (yawn > 0) { const h2 = 8 * (0.5 + 0.5 * m); L.onFace(r, 'mouthO', x0, y0 + h2 * 0.36, 4.7, { h: h2, alpha: op * yawn }); }
      }
    },
    face(r, L) {
      put(L, 'dFace', (x, y) => r.face(x, y), 12, 12, { mask: 1 });
      const bl = ease((clamp(r.q.blush, 0, 1) - 0.35) / 0.45); for (const s of [-1, 1]) L.onFace(r, 'fxBlush', s * 11.8 + 0.6, 16, 8.6, { alpha: bl * 0.85, masked: 1, flip: s < 0 });
      for (const S of ['L', 'R']) P.eye(r, L, S);
      P.mouth(r, L);
    },
    // Where a point of the hair cut from the design is (x, y: head coordinates). Round the head it lies on a shell a little larger than the face and turns with the face under it.
    // Below the chin it hangs free instead: it keeps the place it has in the picture under the head centre (there her head is tilted and the hair hangs straight down),
    // moves with the long hair behind it (see hair) and lags on three chains: left, fringe, right.
    capAt(r, F) {
      const H = r.head, m = r.mem;
      const base = (dx, dy, lift) => { const x = dx * RC + dy * RS, y = -dx * RS + dy * RC, a = H(x, y, r.shellZ(x, y, SHELL) + lift), w = ease((dy - 14) / 44); if (w <= 0) return a; const b = F.free(dx, dy - CROWN, 2 + dx * 0.04); return [lerp(a[0], b[0], w), lerp(a[1], b[1], w)]; };
      const l = CAPX.map((x, i) => lag(m.front[i], CAPY[i].map((y) => base(x, y, 0)), r.S, i === 1 ? 0.86 : 0.7));
      const row = (c, dy) => { const Y = CAPY[c], n = Y.length - 1; let i = 0; while (i < n - 1 && dy > Y[i + 1]) i++; const f = clamp((dy - Y[i]) / (Y[i + 1] - Y[i]), 0, 1); return [lerp(l[c][i][0], l[c][i + 1][0], f), lerp(l[c][i][1], l[c][i + 1][1], f)]; };
      return (x, y, lift) => { const dx = x * RC - y * RS, dy = x * RS + y * RC, p = base(dx, dy, lift), wl = clamp(-dx / 24, 0, 1), wr = clamp(dx / 24, 0, 1), wc = 1 - wl - wr, a = row(0, dy), b = row(1, dy), c = row(2, dy); return [p[0] + a[0] * wl + b[0] * wc + c[0] * wr, p[1] + a[1] * wl + b[1] * wc + c[1] * wr]; };
    },
    // the dark hair behind her neck, seen under the jaw: it goes with the head, behind neck and headphones
    nape(r, L) { put(L, 'dNape', (x, y) => r.head(x, y, -6), 8, 3); },
    // the big side masses of her hair: over hood and shoulders (the picture's own gaps show them), behind headphones, drawstrings and face
    side(r, L) { put(L, 'dSide', (x, y) => r.capAt(x, y, 2), 16, 14); },
    // fringe, crown, the hair that frames her face with its two long front locks, clip, ribbon and ear: in front of everything. The long arc strand on the crown is a spring.
    cap(r, L) {
      const H = r.head, m = r.mem, at = r.capAt; put(L, 'dCap', (x, y) => at(x, y, 2), 12, 22);
      const R0 = [5.55, -33.1], root = H(R0[0], R0[1], 12), tip = H(R0[0], R0[1] - 28, 12), c = pull(m.aho, [root, lerpP(root, tip, 0.5), tip], r.S, 0.7), da = (atan2(c[2][0] - root[0], root[1] - c[2][1]) - atan2(tip[0] - root[0], root[1] - tip[1])) * 1.5;
      put(L, 'dArc', (x, y) => { const dx = x - R0[0], dy = y - R0[1], a = da * min(1, hypot(dx, dy) / 14), ca = cos(a), sa = sin(a); return at(R0[0] + dx * ca - dy * sa, R0[1] + dx * sa + dy * ca, 3); }, 8, 6);
    },
  };
  const CAPX = [-25, 0, 29], CAPY = [[-4, 15, 34, 58, 84, 112], [-4, 15, 34], [-4, 15, 34, 58, 84, 112]]; // the three chains of the design's hair: where they hang under the head centre (as in the picture) and how far down they reach
  const EYES = { L: { x: -11.9, low: 13.3, top: 5.6 }, R: { x: 11.1, low: 12.7, top: 5.5 } }, SHELL = 1.3; // eye centre, lower lid and top of the lash line in head coordinates; hair shell (see engine shellZ)
  const HOOD_Y = -365, HOOD_H = 161; // top and height of the hoodie picture on the torso

  Live.register('nemu', {
    dims: D, height: 440, rest: { roll: REF.roll, form: 0 }, motions, pose, parts: P, // at rest: the head tilt and the neutral mouth of the design picture
    init(m, L) {
      m.back = Array.from({ length: 9 }, (_, i) => new L.Chain({ stiff: 0.034, tip: 0.36, damp: 0.86, grav: 0, wind: 0.3, lift: 0.08, seed: i * 0.37 }));
      m.far = Array.from({ length: 7 }, (_, i) => new L.Chain({ stiff: 0.026, tip: 0.36, damp: 0.87, grav: 0, wind: 0.34, lift: 0.09, seed: 4 + i * 0.41 }));
      m.lock = Array.from({ length: 4 }, (_, i) => new L.Chain({ stiff: 0.036, tip: 0.36, damp: 0.86, grav: 0, wind: 0.32, lift: 0.08, seed: 8 + i * 0.53 }));
      m.front = [0, 1, 2].map((i) => new L.Chain(i === 1 ? { stiff: 0.16, seed: 6, lift: 0.05, wind: 0.3 } : { stiff: 0.1, tip: 0.4, damp: 0.87, grav: 0, seed: i + 5, lift: 0.07, wind: 0.3 })); m.aho = new L.Chain({ stiff: 0.12, damp: 0.88, tip: 0.6, seed: 3, lift: 0.1, wind: 0.5 });
      m.cuff = { L: new L.Chain({ stiff: 0.09, damp: 0.85, seed: 1, lift: 0.12, wind: 0.5, grav: 0.05 }), R: new L.Chain({ stiff: 0.09, damp: 0.85, seed: 2, lift: 0.12, wind: 0.5, grav: 0.05 }) };
      m.str = [0, 1].map((i) => new L.Chain({ stiff: 0.1, damp: 0.88, seed: 6 + i, lift: 0.1, wind: 0.6, grav: 0.06 })); m.hem = [0, 1, 2].map((i) => new L.Chain({ stiff: 0.12, damp: 0.86, seed: 11 + i, lift: 0.1, wind: 0.5, grav: 0.05 })); m.phone = new L.Chain({ stiff: 0.2, damp: 0.8, seed: 9, lift: 0.08, wind: 0.3 });
    },
    draw(ctx, r, L) {
      const hang = atan2(r.S.gx / 9, r.S.gy); ctx.translate(0, -440); ctx.rotate(swing(r) - hang); ctx.translate(0, 440); // the engine swings her from the top; see SWING
      const F = P.hair(r), B = P.cloth(r), C = P.chest(r), m = r.mem, p = r.prop, high = {}; r.cuffs = { L: P.cuff(r, 'L'), R: P.cuff(r, 'R') };
      const pd = lag(m.phone, [C(0, -378, 10), C(0, -356, 10)], r.S, 0.9)[1], held = max(p.hug || 0, ease((p.console || 0) * 1.5));
      for (const k of ['L', 'R']) high[k] = max(held, ease((r.body(0, -318, 0)[1] - r.arms[k].wrist[1]) / 24)); // forearm in front of hood, hair and face (raised hand) or in front of what she holds
      P.hairBack(r, L, F, true); P.hairBack(r, L, F, false);
      for (const s of [-1, 1]) P.lock(r, L, F, m.lock[s < 0 ? 0 : 1], { name: 'lockWideD', side: s, x: 46, spread: 50, y0: 56, len: 276, half: 38.6, ph: 1.3 + s });
      for (const s of [-1, 1]) P.lock(r, L, F, m.lock[s < 0 ? 2 : 3], { name: 'lockMidD', side: s, x: 38, spread: 34, y0: 54, len: 258, half: 29, ph: 3.1 + s * 0.6 });
      r.capAt = P.capAt(r, F); P.lining(r, L, B);
      for (const k of ['L', 'R'].sort((a, b) => r.legs[a].z - r.legs[b].z)) { const v = 1 - 0.1 * clamp((r.legs[k === 'L' ? 'R' : 'L'].z - r.legs[k].z) / 40, 0, 1); P.leg(r, L, k, [v, v, v + (1 - v) * 0.4]); } // the leg further back is a touch darker
      for (const k of ['L', 'R']) P.shorts(r, L, k);
      P.phones(r, L, 'headphones', { d: pd }); P.nape(r, L); P.neck(r, L); P.hoodie(r, L, B, 'hoodieFront');
      for (const k of ['R', 'L']) { P.hand(r, L, k); P.sleeve(r, L, k); }
      P.hood(r, L); P.side(r, L); P.strings(r, L); P.phones(r, L, 'cups', { d: pd });
      P.pillow(r, L); P.face(r, L); P.cap(r, L); P.console(r, L);
      for (const k of ['R', 'L']) if (high[k] > 0.004) { P.hand(r, L, k, { alpha: high[k] }); P.sleeve(r, L, k, { alpha: high[k], from: 0.42 }); }
      P.cube(r, L); P.boop(r, L);
      return { special: P.cubeAt(r) };
    },
  });
})();
