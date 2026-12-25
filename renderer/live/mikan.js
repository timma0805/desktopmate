// MIKAN, the cute one: a junior baker. Bouncy, light, always overshooting a little.
// The figure is rigged from the painted layers in characters/mikan/parts (see README, "Painted layers").
(function () {
  const { sin, cos, abs, max, min, PI, hypot, atan2, asin, sqrt } = Math;
  const lerp = Live.lerp, ease = Live.ease, clamp = Live.clamp, arm = Live.arm, leg = Live.leg;
  const DIM = { headUp: 54, headW: 33, headH: 38, neckY: -347, shoulderY: -341, shoulderW: 30, hipY: -255, hipW: 18, thigh: 118, shin: 105, ankle: 32, kneeR: 15, upperArm: 60, foreArm: 58, seat: 18, faceDepth: 0.55 };

  // ---------------------------------------------------------------- pose tools
  const CAM = 0.26;                                             // same camera tilt as the engine
  const seg = (t, a, b) => ease((t - a) / (b - a));             // 0 -> 1 between a and b
  const win = (t, a, b, i = 0.25, o = 0.35) => seg(t, a, a + i) * (1 - seg(t, b - o, b)); // up at a, back down by b
  const mix = (g, o, k) => { for (const n in o) g[n] = lerp(g[n], o[n], k); };
  const crouch = (g, c, spread = 0.1) => { for (const S of 'LR') { g[S + 'Lf'] += 0.72 * c; g[S + 'Lk'] += 1.36 * c; g[S + 'La'] = lerp(g[S + 'La'], spread, min(1, c)); } g.bodyPitch += 0.16 * c; };
  const tiptoe = (g, k, h = 4) => { g.air = max(g.air, 0.6 * k); g.rise += h * k; };
  const at = (rig, x, k, z) => { const D = rig.D; return rig.body3(x, lerp(D.neckY, D.hipY, k), z); }; // body: k 0 neck .. 1 hips
  const flat = (p) => [p[0], p[1] + p[2] * CAM, p[2]];

  // Two-bone reach: moves the palm in a straight, slightly forward path from the base pose (k = 0) to target(rig) = [screen x, screen y, depth] (k = 1).
  // Works from the pose targets, so call it after head and body are set. Follows any change of dims.
  function reach(g, A, S, target, k, o = {}) {
    if (k < 0.001) return;
    const D = A.D, s = S === 'L' ? -1 : 1, q = { ...g }, rig = Live.solve(D, q), T1 = target(rig), n = q.lean * 0.8, cn = cos(n), sn = sin(n), cy = cos(q.bodyYaw), sy = sin(q.bodyYaw), off = o.off === undefined ? 14 : o.off;
    const w0 = rig.arms[S].wrist, e0 = rig.arms[S].elbow, T = T1.map((x, i) => lerp(w0[i] + (w0[i] - e0[i]) / D.foreArm * off, x, k)); T[2] += 20 * sin(PI * k); T[0] += s * (o.side || 0) * sin(PI * k); // arms pass in front of the body
    const pole = o.pole || [s * 0.8, 0.7, -0.25], sh = rig.body3(s * D.shoulderW, D.shoulderY, 0), U = D.upperArm, F = D.foreArm;
    let d1, d2 = [0, -1, 0];
    for (let i = 0; i < 4; i++) {
      const w = [T[0] - d2[0] * off, T[1] - T[2] * CAM - d2[1] * off, T[2] - d2[2] * off], v = w.map((x, j) => x - sh[j]), L = hypot(...v) || 1, m = v.map((x) => x / L), d = clamp(L, abs(U - F) + 6, U + F - 1.5);
      const c = clamp((U * U + d * d - F * F) / (2 * U * d), -1, 1), si = sqrt(1 - c * c), pm = pole[0] * m[0] + pole[1] * m[1] + pole[2] * m[2]; let p = pole.map((x, j) => x - m[j] * pm); const pl = hypot(...p) || 1; p = p.map((x) => x / pl);
      d1 = m.map((x, j) => x * c + p[j] * si); d2 = m.map((x, j) => (x * d - d1[j] * U) / F);
    }
    const inv = (v) => { const x0 = v[0] * cn + v[1] * sn, y = -v[0] * sn + v[1] * cn, x = x0 * cy - v[2] * sy, z = x0 * sy + v[2] * cy; let a = atan2(s * x, y); return [a, asin(clamp(z, -1, 1))]; };
    const near = (x, y) => x + 2 * PI * Math.round((y - x) / (2 * PI)), a = inv(d1), b = inv(d2); a[0] = near(a[0], A.q[S + 'a']); b[0] = near(b[0], A.q[S + 'ea']); // never turns the long way round
    mix(g, { [S + 'a']: a[0], [S + 'f']: a[1], [S + 'ea']: b[0], [S + 'ef']: b[1] }, ease(k * 2.5));
  }
  const DOWN = { L: { pole: [-0.5, 1, 0.1] }, R: { pole: [0.5, 1, 0.1] } }; // elbows low, forearms up: for hands at the face
  const onFace = (x, y, dz = 8) => (r) => r.face(x * 0.7, y * 0.73, dz); // design face: eyes at (22, 8), mouth y 34, chin y 50
  const onBody = (x, k, z) => (r) => flat(at(r, x, k, z));
  const onLap = (s) => (r) => { const p = r.legs[s < 0 ? 'L' : 'R']; return [lerp(p.hip[0], p.knee[0], 0.55) + s * 4, lerp(p.hip[1], p.knee[1], 0.5) - 14, 70]; };
  const smile = (g, k) => mix(g, { form: 1, blush: 0.55, browForm: -0.1 }, k);

  // ---------------------------------------------------------------- personality on top of the shared states
  function pose(g, I, t, A) {
    const st = I.st, T = I.stT, sit = I.support && !['drag', 'fall', 'walk'].includes(st), calm = ['idle', 'wave', 'act', 'land', 'wake'].includes(st);
    g.form = max(g.form, 0.5); g.LLa += 0.035; g.RLa += 0.035;
    if (calm && !sit) { // light on her feet: a small bounce, arms held a little away like a penguin
      const b = sin(t * 3.1), k = st === 'idle' ? 1 : 0.5;
      g.rise += (b * 0.5 + 0.5) * 1.2 * k; g.roll += sin(t * 1.55) * 0.035 * k; g.lean += sin(t * 1.55 + 0.5) * 0.014 * k;
      for (const S of 'LR') { g[S + 'a'] += 0.17 + b * 0.015 * k; g[S + 'ea'] += 0.3 + b * 0.03 * k; g[S + 'ef'] += 0.1; }
    }
    if (sit && st !== 'sleep') { // feet swing in turns, the body rocks along
      const p = t * 3.0; leg(g, 'L', 1.32 + sin(p + 0.6) * 0.03, 1.26 + sin(p) * 0.36, 0.05); leg(g, 'R', 1.32 - sin(p + 0.6) * 0.03, 1.26 - sin(p) * 0.36, 0.05);
      g.roll += sin(p * 0.5) * 0.05; g.lean += sin(p * 0.5 + 0.5) * 0.025;
    }
    { const w = A.lap || (A.lap = { t, a: +sit, b: +sit }), f = 1 - Math.exp(-(t - w.t) * 5); w.t = t; w.a += (+sit - w.a) * f; w.b += (w.a - w.b) * f; if (st !== 'drag' && st !== 'fall' && w.b > 0.002) for (const S of 'LR') reach(g, A, S, onLap(S === 'L' ? -1 : 1), w.b); } // hands on the lap
    if (st === 'walk') { // toddling: short steps, high knees, big happy arm swing, a bounce on every step
      const ph = I.walkPhase * 0.62, d = I.facing, on = ease(T / 0.35);
      for (const [S, o] of [['L', 0], ['R', PI]]) {
        const s = sin(ph + o), c = cos(ph + o), lift = Math.pow(max(0, c), 1.5), O = S === 'L' ? 'R' : 'L';
        leg(g, S, s * 0.25 + 0.05 + lift * 0.34 * on, 0.08 + lift * 0.92 * on, 0.01);
        arm(g, O, 0.3 + abs(s) * 0.05, s * 0.6, 0.34, s * 0.75 + 0.45);
      }
      g.bodyYaw = 0.6 * d; g.rise = (0.5 - 0.5 * cos(2 * ph + 0.5)) * 4.5; g.lean = 0.055 * d + sin(ph) * 0.025; g.roll = sin(ph + 0.5) * 0.075; g.yaw = -0.2 * d; g.pitch = -0.05 + sin(2 * ph + 0.9) * 0.035;
      g.form = 0.9; g.mouth = max(g.mouth, 0.16 + 0.08 * sin(ph)); g.brow = 0.3; g.blush = 0.4;
    } else if (st === 'sleep') { // nods off with her hands folded in her lap
      const b = sin(t * 1.25); g.pitch = 0.36 + b * 0.035; g.roll = 0.24 + b * 0.03; g.yaw = 0.14; g.lean = 0.05; g.bodyPitch = 0.12 + b * 0.02; g.form = 0.55; g.mouth = 0; g.browForm = -0.3; g.blush = 0.5;
      reach(g, A, 'L', onBody(-6, 1.02, 52), 1); reach(g, A, 'R', onBody(8, 1.0, 56), 1); g.hands.L = g.hands.R = 'relax';
    } else if (st === 'drag') { // flails first, then finds it funny
      const f = 1 - ease((T - 0.8) / 0.8), h = 1 - f, w = t * 10.5, e = t * 4.2;
      arm(g, 'L', lerp(1.0 + sin(e) * 0.08, 1.6 + sin(w) * 0.32, f), 0.35, lerp(2.0 + sin(e + 0.8) * 0.18, 2.5 + sin(w + 0.9) * 0.42, f), 0.4);
      arm(g, 'R', lerp(1.0 - sin(e) * 0.08, 1.6 - sin(w + 0.7) * 0.32, f), 0.35, lerp(2.0 - sin(e + 0.8) * 0.18, 2.5 - sin(w + 1.6) * 0.42, f), 0.4);
      leg(g, 'L', 0.3 + sin(w * 0.8) * lerp(0.12, 0.34, f), 0.65 + sin(w * 0.8 + 1) * lerp(0.16, 0.4, f), 0.1); leg(g, 'R', 0.3 - sin(w * 0.8) * lerp(0.12, 0.34, f), 0.65 - sin(w * 0.8 + 1) * lerp(0.16, 0.4, f), 0.1);
      g.smileEye = h; g.wide = 0.7 * f; g.brow = lerp(0.35, 0.9, f); g.browForm = lerp(-0.1, -0.8, f); g.form = lerp(1, -0.25, f); g.blush = lerp(0.65, 0.35, f); g.prop.sweat = f;
      g.mouth = max(I.talk, lerp(0.45 + sin(t * 13) * 0.12, 0.6, f)); g.pitch += lerp(-0.06 + sin(t * 13 + 1) * 0.025, -0.05, f); g.roll += sin(e) * 0.06; g.hands.L = g.hands.R = 'open';
    } else if (st === 'fall') { g.hands.L = g.hands.R = 'open'; g.mouth = max(g.mouth, I.high ? 0.85 : 0.4); g.form = I.high ? -0.5 : 0.4; g.brow = 1; g.pitch = I.high ? 0.12 : 0.04; g.prop.sweat = I.high ? 1 : 0; }
    else if (st === 'pat') { // melts into the hand, hands together at the chest, up on her toes
      const k = ease(T / 0.3), w = sin(t * 5.2); g.mouth = max(g.mouth, 0.5 * k); g.form = 1; g.pitch -= 0.05 * k; g.lean += w * 0.03 * k;
      if (!sit) tiptoe(g, k * (0.6 + 0.4 * sin(t * 5.2 + 1)), 3);
      reach(g, A, 'L', onBody(-8, 0.32, 32), k, DOWN.L); reach(g, A, 'R', onBody(8, 0.34, 35), k, DOWN.R);
    }
    if (I.talk <= 0.02 && (calm || (st === 'walk'))) g.mouth = max(g.mouth, 0.62 + sin(t * 0.9) * 0.08); // happy open smile is her neutral face
    if (I.talk > 0.02 && st !== 'drag') { g.form = max(g.form, 0.75); g.brow += 0.25; g.roll += sin(t * 2.6) * 0.04; }
  }

  // ---------------------------------------------------------------- motions
  const motions = {
    // small dip, hop, then waves high on tiptoe
    greet: { dur: 2.9, pose(g, t, I, A) {
      const up = I.support ? 0 : 1, k = win(t, 0.25, 2.8, 0.35, 0.55), hop = win(t, 0.3, 0.85, 0.22, 0.3), w = sin(t * 11) * win(t, 0.6, 2.4, 0.3, 0.4);
      crouch(g, (win(t, 0, 0.42, 0.16, 0.2) * 0.45 + win(t, 0.72, 1.1, 0.14, 0.22) * 0.25) * up); g.rise += 15 * hop * up; g.air = max(g.air, 0.75 * hop * up); tiptoe(g, win(t, 1.0, 2.5, 0.3, 0.4) * up);
      arm(g, 'R', lerp(g.Ra, 1.75, k), lerp(g.Rf, 0.3, k), lerp(g.Rea, 2.75 + w * 0.32, k), lerp(g.Ref, 0.28, k)); g.hands.R = 'open';
      g.roll += (0.1 + w * 0.03) * k; g.lean += -0.035 * k; g.pitch -= 0.06 * k; g.brow = 0.6 * k; g.mouth = 0.55 * win(t, 0.4, 2.2, 0.2, 0.5); smile(g, k); g.prop.spark = k;
      g.smileEye = win(t, 1.0, 2.5, 0.2, 0.3); reach(g, A, 'L', onBody(-10, 0.36, 26), k); g.hands.L = 'fist';
    } },
    // click reaction: leans in and waves with both the hand and the head
    wave: { dur: 2.0, pose(g, t, I) {
      const k = win(t, 0, 2.0, 0.32, 0.5), w = sin(t * 12 - 0.6) * win(t, 0.25, 1.7, 0.25, 0.4);
      arm(g, 'R', lerp(g.Ra, 1.25, k), lerp(g.Rf, 0.35, k), lerp(g.Rea, 2.7 + w * 0.36, k), lerp(g.Ref, 0.35, k)); mix(g, { La: 0.55, Lea: 0.7, Lf: 0.0, Lef: 0.1 }, k); g.hands.R = g.hands.L = 'open';
      g.roll += (0.13 + w * 0.025) * k; g.lean += 0.04 * k; g.bodyPitch += 0.05 * k; smile(g, k); g.mouth = 0.5 * win(t, 0.15, 1.5, 0.2, 0.4); g.smileEye = win(t, 0.4, 1.7, 0.2, 0.3); g.brow = 0.5 * k;
      if (!I.support) { g.rise += abs(sin(t * 6)) * 3.5 * k; g.RLk += 0.5 * k; g.RLf -= 0.12 * k; }
    } },
    // startled, then shy: both hands to her cheeks, wriggles
    click2: { dur: 2.5, pose(g, t, I, A) {
      const s = win(t, 0, 0.55, 0.12, 0.3), k = win(t, 0.3, 2.45, 0.3, 0.5), w = sin(t * 7.5) * win(t, 0.8, 2.1, 0.3, 0.4);
      if (!I.support) { g.rise += 10 * win(t, 0.02, 0.4, 0.15, 0.2); crouch(g, 0.22 * k); g.LLa = g.RLa = -0.03 * k; }
      mix(g, { wide: 1, eyeL: 1.1, eyeR: 1.1, brow: 1, form: 0 }, s); g.mouth = 0.4 * s + 0.32 * k; mix(g, { La: 0.8, Lea: 1.1, Ra: 0.8, Rea: 1.1 }, s);
      g.lean += w * 0.05; g.roll += 0.1 * k - w * 0.08; g.pitch += 0.1 * k; g.sway += w * 3; mix(g, { blush: 1, form: 0.9, browForm: -0.6 }, k); g.smileEye = win(t, 0.7, 2.1, 0.2, 0.35); g.prop.hearts = win(t, 0.8, 2.0, 0.3, 0.4) * 0.8;
      reach(g, A, 'L', onFace(-39, 60, 18), k, DOWN.L); reach(g, A, 'R', onFace(39, 60, 18), k, DOWN.R); g.hands.L = g.hands.R = 'open';
    } },
    // explaining with both hands open, a beat on the important word
    talk1: { dur: 2.6, pose(g, t, I, A) {
      const k = win(t, 0, 2.6, 0.4, 0.55), b = sin(t * 5.2), c = win(t, 1.1, 1.9, 0.25, 0.35);
      reach(g, A, 'L', onBody(-58 - 9 * c, 0.42 - 0.2 * c + b * 0.05, 44), k, { pole: [-0.1, 1, -0.2] }); reach(g, A, 'R', onBody(58 + 9 * c, 0.42 - 0.2 * c - b * 0.05, 44), k, { pole: [0.1, 1, -0.2] }); g.hands.L = g.hands.R = 'open';
      g.roll += b * 0.05 * k; g.lean += b * 0.02 * k; g.pitch += (b * 0.03 - c * 0.06) * k; g.brow = 0.4 * k + 0.4 * c; smile(g, k); g.prop.spark = c; if (!I.support) { g.rise += 4 * c; g.bodyPitch += 0.04 * k; }
    } },
    // "well done!": small quick claps under her chin
    talk2: { dur: 2.4, pose(g, t, I, A) {
      const k = win(t, 0, 2.4, 0.35, 0.5), p = win(t, 0.3, 1.9, 0.25, 0.3), gap = 5 + (0.5 + 0.5 * sin(t * 15)) * 13 * p;
      reach(g, A, 'L', onBody(-gap, 0.26, 36), k, DOWN.L); reach(g, A, 'R', onBody(gap, 0.26, 36), k, DOWN.R); g.hands.L = g.hands.R = 'open'; smile(g, k); g.smileEye = win(t, 0.5, 2.0, 0.2, 0.3); g.mouth = 0.4 * p; g.roll += sin(t * 5) * 0.06 * k;
      if (!I.support) g.rise += abs(sin(t * 7.5)) * 4 * p; g.brow = 0.5 * k;
    } },
    // twirls the skirt left and right and admires the apron bow behind her
    idle1: { dur: 4.2, pose(g, t, I) {
      const k = win(t, 0, 4.2, 0.5, 0.6), y = sin((t - 0.3) * 2.9) * win(t, 0.3, 3.7, 0.4, 0.6), n = I.support ? 0.4 : 1;
      mix(g, { La: 0.52, Lf: 0.08, Lea: 0.34, Lef: 0.1, Ra: 0.52, Rf: 0.08, Rea: 0.34, Ref: 0.1 }, k); g.hands.L = g.hands.R = 'relax';
      g.bodyYaw += y * 0.6 * n; g.yaw += -y * 0.2; g.roll += y * 0.1; g.pitch += 0.2 * k; g.lookX = lerp(g.lookX, -y, k); g.lookY = lerp(g.lookY, 0.7, k); smile(g, k); tiptoe(g, I.support ? 0 : abs(y) * 0.8, 3);
      g.smileEye = win(t, 2.9, 3.8, 0.2, 0.3);
    } },
    // stomach growls: hand on tummy, looks down, looks up embarrassed
    idle2: { dur: 4.4, pose(g, t, I, A) {
      const k = win(t, 0, 4.3, 0.45, 0.6), look = win(t, 0.4, 2.1, 0.35, 0.4), shy = win(t, 2.0, 4.1, 0.35, 0.5), gr = win(t, 0.8, 1.6, 0.15, 0.4);
      g.bodyPitch += 0.1 * look; g.pitch += 0.22 * look; g.lookY = lerp(g.lookY, 1, look); mix(g, { brow: 0.7, browForm: -0.7, form: -0.1 }, look); g.mouth = 0.26 * look + 0.4 * shy; g.sway += sin(t * 20) * 0.9 * gr;
      mix(g, { blush: 0.95, form: 0.85, browForm: -0.7, lookX: -0.8 }, shy); g.yaw += -0.22 * shy; g.roll += 0.12 * shy; g.smileEye = win(t, 2.9, 3.9, 0.2, 0.3); g.prop.sweat = shy * 0.9;
      const c = sin(t * 5); reach(g, A, 'L', onBody(-7 + c * 3, 0.66 + 0.02 * c, 24), k); reach(g, A, 'R', (r) => { const a = onBody(8 + c * 3, 0.72, 25)(r), b = onFace(39, 58, 18)(r), z = seg(t, 1.9, 2.6); return a.map((v, i) => lerp(v, b[i], z)); }, k, DOWN.R); g.hands.L = g.hands.R = 'relax';
    } },
    // sniff, sniff: something is baking. Follows the scent on tiptoe, then lights up
    idle3: { dur: 4.6, pose(g, t, I, A) {
      const k = win(t, 0, 4.6, 0.4, 0.6), s = win(t, 0.3, 2.7, 0.4, 0.4), j = win(t, 2.6, 4.4, 0.3, 0.6), x = sin((t - 0.3) * 2.2) * s, sn = sin(t * 13) * win(t, 0.5, 2.5, 0.2, 0.3);
      g.eyeL = g.eyeR = 1 - s; g.pitch += -0.14 * s + sn * 0.02; g.yaw += x * 0.45; g.lean += x * 0.09; g.sway += x * 7; g.roll += x * 0.07; g.brow = 0.4 * s + 0.7 * j; mix(g, { La: 0.55, Lea: 0.8, Lf: -0.15, Ra: 0.55, Rea: 0.8, Rf: -0.15 }, s); g.form = lerp(g.form, 0.6, s);
      if (!I.support) { tiptoe(g, s, 3); g.rise += abs(sin(t * 7)) * 4 * j; }
      smile(g, j); g.mouth = 0.45 * win(t, 2.7, 4.0, 0.2, 0.4); g.prop.spark = j; reach(g, A, 'L', onBody(-7, 0.24, 34), j, DOWN.L); reach(g, A, 'R', onBody(7, 0.26, 37), j, DOWN.R); g.hands.L = g.hands.R = 'relax';
    } },
    // hums and rocks with her chin on her hands, then giggles behind one hand
    sit1: { dur: 4.4, pose(g, t, I, A) {
      const a = win(t, 0, 2.9, 0.5, 0.5), b = win(t, 2.5, 4.3, 0.4, 0.55), w = sin(t * 3.0);
      g.bodyPitch += 0.14 * a; g.roll += w * 0.12 * a + 0.12 * b; g.lean += w * 0.05 * a; g.pitch += -0.05 * a + 0.08 * b; g.smileEye = win(t, 0.6, 2.4, 0.3, 0.4) * 0.999 + win(t, 2.9, 4.0, 0.2, 0.3); smile(g, max(a, b)); g.mouth = 0.45 * b;
      reach(g, A, 'L', onFace(-34, 74, 16), a, DOWN.L); reach(g, A, 'R', (r) => { const p = onFace(34, 74, 16)(r), q = onFace(6, 58, 18)(r), z = seg(t, 2.3, 2.9); return p.map((v, i) => lerp(v, q[i], z)); }, win(t, 0, 4.3, 0.5, 0.55), DOWN.R); g.hands.L = 'open'; g.hands.R = 'relax'; g.pitch += sin(t * 12) * 0.02 * b;
    } },
    // still on her knees, rubs an eye, yawns behind a hand, stretches on tiptoe, blinks awake
    wake: { dur: 3.4, pose(g, t, I, A) {
      const fl = 1 - seg(t, 0.95, 1.75), rub = win(t, 0.15, 1.15, 0.3, 0.35), yawn = win(t, 0.95, 1.95, 0.3, 0.35), str = win(t, 1.65, 2.95, 0.4, 0.5), open = seg(t, 2.5, 2.7);
      if (!I.support) for (const S of 'LR') { g[S + 'Lf'] = lerp(g[S + 'Lf'], 1.38, fl); g[S + 'Lk'] = lerp(g[S + 'Lk'], 2.85, fl); }
      g.eyeL = g.eyeR = open; g.pitch += 0.26 * (1 - seg(t, 0.4, 1.1)) - 0.12 * yawn - 0.16 * str; g.roll += 0.16 * (1 - seg(t, 0.6, 1.3)) + sin(t * 9) * 0.03 * rub - 0.06 * str; g.bodyPitch += 0.08 * (1 - seg(t, 0.5, 1.2));
      g.mouth = 0.95 * yawn + 0.3 * win(t, 1.8, 2.5, 0.2, 0.3); g.form = lerp(0.2, 0.9, open); g.browForm = -0.4 * (1 - open); g.brow = 0.6 * yawn + 0.5 * open * (1 - seg(t, 3.0, 3.4)); g.blush = lerp(0.5, 0.35, open); g.lean += sin((t - 1.7) * 3.2) * 0.07 * str;
      if (!I.support) tiptoe(g, str, 5);
      arm(g, 'L', lerp(g.La, 2.55, str), lerp(g.Lf, 0.12, str), lerp(g.Lea, 3.3, str), lerp(g.Lef, 0.1, str)); arm(g, 'R', lerp(g.Ra, 2.55, str), lerp(g.Rf, 0.12, str), lerp(g.Rea, 3.3, str), lerp(g.Ref, 0.1, str));
      reach(g, A, 'R', (r) => { const e = onFace(23 + sin(t * 10) * 3, 30, 14)(r), m = onFace(3, 56, 18)(r), q = seg(t, 0.85, 1.25); return e.map((v, i) => lerp(v, m[i], q)); }, win(t, 0.1, 2.05, 0.35, 0.5), DOWN.R); g.hands.R = t > 0.9 && t < 1.75 ? 'relax' : 'fist'; g.hands.L = 'fist';
      g.prop.spark = win(t, 2.7, 3.35, 0.2, 0.3);
    } },
    // light landing: soft knees, springs up like a gymnast, ta-da
    dropLow: { dur: 1.35, pose(g, t, I) {
      const k = win(t, 0.12, 1.35, 0.25, 0.42), up = I.support ? 0 : 1; crouch(g, 0.6 * win(t, 0, 0.42, 0.05, 0.28) * up); g.rise += 7 * win(t, 0.35, 0.8, 0.18, 0.25) * up; tiptoe(g, win(t, 0.35, 1.0, 0.2, 0.3) * up, 2);
      mix(g, { La: 1.95, Lf: 0.22, Lea: 2.35, Lef: 0.25, Ra: 1.95, Rf: 0.22, Rea: 2.35, Ref: 0.25 }, k); g.hands.L = g.hands.R = 'open'; g.eyeL = g.eyeR = 1; g.smileEye = win(t, 0.35, 1.2, 0.15, 0.25); smile(g, k); g.mouth = 0.5 * win(t, 0.3, 1.1, 0.15, 0.35); g.pitch -= 0.08 * k; g.brow = 0.5 * k;
    } },
    // big landing: folds up, head goes round with stars, shakes it off, laughs with a hand on her head
    dropHigh: { dur: 3.0, pose(g, t, I, A) {
      const up = I.support ? 0 : 1, c = 1 - seg(t, 0.8, 1.5), dz = win(t, 0.2, 2.05, 0.3, 0.45), h = win(t, 1.95, 2.95, 0.3, 0.45), a = t * 4.6;
      g.LLf = g.RLf = g.LLk = g.RLk = 0; g.bodyPitch = 0; for (const S of 'LR') if (up) leg(g, S, 1.3 * c, 2.2 * c, 0.02 + 0.16 * c); g.bodyPitch = 0.3 * c; if (!up) g.bodyPitch = 0.2 * c;
      g.roll += sin(a) * 0.17 * dz; g.pitch += (cos(a) * 0.08 + 0.05) * dz + 0.1 * c; g.sway += sin(a - 0.5) * 8 * dz * lerp(1, 0.4, c); g.lean += sin(a - 0.5) * 0.08 * dz;
      mix(g, { La: 0.75, Lf: 0.35, Lea: 0.6, Lef: 0.5, Ra: 0.75, Rf: 0.35, Rea: 0.6, Ref: 0.5 }, 1 - h); g.La += sin(a) * 0.2 * dz; g.Ra -= sin(a) * 0.2 * dz; g.Lea += sin(a - 0.6) * 0.25 * dz; g.Rea -= sin(a - 0.6) * 0.25 * dz;
      g.eyeL = g.eyeR = lerp(1, 0.75, dz); g.prop.stars = dz; mix(g, { browForm: -0.9, brow: 0.4, form: -0.5 }, dz); g.mouth = 0.3 * dz + 0.4 * h; g.lookX = sin(a * 1.3) * 0.7 * dz; g.lookY = cos(a * 1.3) * 0.7 * dz;
      mix(g, { blush: 1, form: 0.9, browForm: -0.5 }, h); g.smileEye = win(t, 2.05, 2.85, 0.2, 0.3); g.roll += 0.12 * h; g.prop.sweat = h; g.hands.L = g.hands.R = 'open';
      reach(g, A, 'R', (r) => r.head(25, -34, 22), h, { pole: [1, 0.35, -0.1], side: 48 });
    } },
    // timer has ended: ding! both fists up, hops twice
    cheer: { dur: 2.6, pose(g, t, I) {
      const k = win(t, 0.1, 2.5, 0.3, 0.55), p = win(t, 0.3, 2.0, 0.2, 0.4), b = abs(sin((t - 0.3) * 5.2)); if (!I.support) { crouch(g, 0.4 * win(t, 0, 0.4, 0.14, 0.2) + 0.2 * (1 - b) * p); g.rise += 12 * b * p; g.air = max(g.air, 0.6 * b * p); }
      mix(g, { La: 2.0, Lf: 0.25, Lea: 2.8 + b * 0.25, Lef: 0.25, Ra: 2.0, Rf: 0.25, Rea: 2.8 + b * 0.25, Ref: 0.25 }, k); g.hands.L = g.hands.R = 'fist'; smile(g, k); g.mouth = 0.6 * p; g.smileEye = win(t, 0.8, 2.2, 0.2, 0.4); g.brow = 0.7 * k; g.prop.spark = k; g.roll += sin(t * 5.2) * 0.06 * k;
    } },
    // Fresh from the oven: tray out, cupcake pops up steaming, offers it, cannot resist, one small bite
    special: { dur: 6.0, pose(g, t, I, A) {
      const up = I.support ? 0 : 1, both = win(t, 0.1, 5.95, 0.55, 0.6), out = win(t, 1.55, 2.9, 0.35, 0.45), tempt = win(t, 2.75, 3.75, 0.35, 0.3), pick = seg(t, 3.35, 3.7), lift = win(t, 3.65, 4.65, 0.4, 0.4), yum = win(t, 4.45, 5.75, 0.3, 0.45), dip = win(t, 0.95, 1.35, 0.18, 0.2), pop = win(t, 1.2, 1.6, 0.14, 0.24);
      g.prop.tray = win(t, 0.3, 5.75, 0.3, 0.3); g.prop.cake = win(t, 1.2, 5.65, 0.15, 0.3); g.prop.jump = pop; g.prop.out = out; g.prop.steam = win(t, 1.2, 3.6, 0.2, 0.6); g.prop.pick = t < 5.6 ? pick : 1; g.prop.bite = seg(t, 4.3, 4.42); g.prop.hearts = yum; g.prop.puff = yum; g.prop.spark = max(out, tempt * 0.8) * (1 - yum);
      const start = win(t, 0, 0.75, 0.25, 0.4);
      g.bodyYaw += -0.28 * start; g.yaw += -0.25 * start; g.lookX = lerp(g.lookX, -0.8, start); g.lookX = lerp(g.lookX, 0, both * (1 - start)); g.lookY = lerp(g.lookY, 0.8, win(t, 0.6, 1.6, 0.3, 0.3)); g.pitch += 0.12 * win(t, 0.6, 1.4, 0.3, 0.2);
      crouch(g, (0.3 * dip + 0.12 * tempt) * up); tiptoe(g, max(pop, out) * up, 4);
      smile(g, both * (1 - tempt)); g.brow = 0.7 * max(pop, out) + 0.3 * tempt; g.mouth = 0.5 * win(t, 1.25, 2.6, 0.2, 0.5); g.smileEye = win(t, 1.95, 2.75, 0.2, 0.25); g.lean += -0.03 * out; g.pitch -= 0.1 * out; g.roll += 0.1 * out;
      g.lookY = lerp(g.lookY, 1, tempt); g.pitch += 0.17 * tempt; g.roll += -0.09 * tempt; mix(g, { form: 0.2, browForm: -0.6, blush: 0.6 }, tempt); g.mouth += 0.28 * tempt;
      const near = win(t, 3.95, 4.6, 0.3, 0.2); g.pitch += 0.09 * near; g.mouth = lerp(g.mouth, 0.7, win(t, 3.85, 4.42, 0.25, 0.14)); g.eyeL = g.eyeR = lerp(1, 0.25, near);
      const ch = sin(t * 9) * yum; g.smileEye = max(g.smileEye, win(t, 4.5, 5.7, 0.2, 0.35)); mix(g, { blush: 1, form: 0.85, browForm: -0.2 }, yum); g.mouth *= 1 - 0.95 * yum; g.pitch += ch * 0.025; g.roll += sin(t * 4.5) * 0.09 * yum; g.lean += sin(t * 4.5) * 0.03 * yum;
      const hy = (r) => lerp(0.74, 0.5, seg(t, 0.55, 1.1)) + 0.05 * dip - 0.06 * out, hz = 34 + 26 * out;
      const rest = (s) => (r) => onBody(s * (20 - 4 * (s < 0 ? pick * 0.3 : 0)), hy(r) + 0.02 * pick, hz)(r);
      reach(g, A, 'L', (r) => { const p = rest(-1)(r); p[1] += 6 * lift; return p; }, both);
      reach(g, A, 'R', (r) => { // tray edge -> cupcake on the tray -> mouth -> beside the cheek
        const e = rest(1)(r), c = onBody(9, hy(r) - 0.13, hz + 5)(r), m = onFace(8, 71, 19)(r), q = onFace(46, 74, 16)(r), k1 = seg(t, 2.95, 3.4), k3 = seg(t, 4.5, 4.95);
        return e.map((v, i) => lerp(lerp(lerp(v, c[i], k1), m[i], seg(t, 3.6, 4.15)), q[i], k3)); }, both, { pole: [0.75, 0.85, 0] });
      g.hands.L = g.hands.R = t < 5.45 ? 'hold' : 'relax';
    } },
  };

  // ---------------------------------------------------------------- physics for the painted parts
  // keeps a chain near its rest shape: displacement grows softly up to m, so hair rises in a fall but never folds over
  const soft = (p, rest, m) => p.map((q, i) => { const k = i / (p.length - 1), M = m * k + 0.01, dx = q[0] - rest[i][0], dy = q[1] - rest[i][1], d = hypot(dx, dy) || 0.001, f = (M * Math.tanh(d / M)) / d; return [rest[i][0] + dx * f, rest[i][1] + dy * f]; });
  const hang = (c, rest, S, m) => soft(c.update(rest, S), rest, m);
  const pw = (a, k) => { const f = clamp(k, 0, 1) * (a.length - 1), i = min(a.length - 2, Math.floor(f)); return lerp(a[i], a[i + 1], f - i); };

  // Skirt: follows the legs when she stands and walks, drapes over the lap when she sits, spreads on the floor when she kneels.
  class Dress {
    constructor(L) { this.C = 9; this.R = 7; this.ch = Array.from({ length: this.C }, (_, i) => new L.Chain({ stiff: 0.11, tip: 0.5, damp: 0.87, seed: i * 0.21, wind: 0.7, lift: 0.1 })); }
    update(r) {
      const q = r.q, sit = ease(q.sit), kn = ease((r.legs.L.kneel + r.legs.R.kneel) / 2), P = r.pelvis, y0 = P[1] - 36, waist = r.body(0, r.D.hipY - 36, 0), kneeY = (r.legs.L.knee[1] + r.legs.R.knee[1]) / 2, len = 140, grid = [], cr = ease(min(q.LLf, q.RLf) / 1.0) * (1 - sit), drop = kneeY - y0 + 2; // cr: squatting, the cloth hangs over both knees
      for (let c = 0; c < this.C; c++) {
        const th = lerp(-1, 1, c / (this.C - 1)) * PI / 2, sx = sin(th), cz = cos(th), wR = (sx + 1) / 2, rest = [];
        for (let j = 0; j < this.R; j++) {
          const k = j / (this.R - 1), d = -36 + k * len, rx = lerp(23, 85, Math.pow(k, 0.8)), a = r.legAt('L', max(0, d)), b = r.legAt('R', max(0, d)), M = [0, 1, 2].map((i) => lerp(a.p[i], b.p[i], wR)), N = [0, 1, 2].map((i) => lerp(a.n[i], b.n[i], wR));
          const spread = rx - abs(a.p[0] - b.p[0]) * 0.25, up = clamp(-N[1], 0, 1), dep = lerp(rx * 0.5, 13, ease(up)) * cz;
          let p = flat([M[0] * (1 - abs(sx) * 0.15) + sx * max(rx * 0.7, spread) + N[0] * dep, M[1] + N[1] * dep + min(0, d), M[2] + N[2] * dep]);
          if (sit > 0.001) { const f = pw([y0, y0 + 22, y0 + 42, lerp(y0 + 42, kneeY, 0.6), kneeY - 4, kneeY + 8, kneeY + 17], k), e = pw([y0, y0 + 20, y0 + 36, y0 + 49, y0 + 59, y0 + 67, y0 + 74], k); p = L3(p, [P[0] + sx * pw([23, 41, 53, 60, 64, 66, 68], k), lerp(e, f, Math.pow(cz, 0.8))], sit); }
          if (cr > 0.001) { const y = lerp(pw([y0, y0 + 0.2 * drop, y0 + 0.39 * drop, y0 + 0.57 * drop, y0 + 0.74 * drop, y0 + 0.89 * drop, y0 + drop], k), pw([y0, y0 + 0.24 * drop, y0 + 0.47 * drop, y0 + 0.68 * drop, y0 + 0.86 * drop, y0 + drop, y0 + drop + 12], k), Math.pow(cz, 0.8)); p = L3(p, [P[0] + sx * pw([23, 46, 62, 72, 78, 82, 84], k), y], cr); }
          if (kn > 0.001) { const f = pw([y0, y0 + 20, y0 + 37, -20, -8, 2, 9], k), e = pw([y0, y0 + 19, y0 + 34, -22, -13, -7, -4], k); p = L3(p, [P[0] + sx * pw([23, 46, 66, 80, 90, 96, 100], k), lerp(e, f, cz)], kn); }
          p[0] += (waist[0] - P[0]) * (1 - k) * (1 - k); rest.push(p);
        }
        const y = rest.map((p) => p.slice()); grid.push(soft(this.ch[c].update(y, r.S), y, 34));
      }
      return grid;
    }
    // the apron turns with the body: columns slide sideways between fixed outer edges
    mesh(L, r, grid, o) { const G = L.refine(grid[0].map((_, j) => grid.map((c) => c[j])), 16, 24), k = 0.46 * sin(r.q.bodyYaw), W = G.map((row) => row.map((_, i) => { const s = (i / 24) * 2 - 1, f = clamp((s + k * (1 - s * s) + 1) * 12, 0, 23.999), n = Math.floor(f); return L.lerpP(row[n], row[n + 1], f - n); })); L.mesh('skirt', W, { fit: 'grow', ...o }); }
  }
  const L3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];

  // ---------------------------------------------------------------- the painted figure, one function per part
  const FAR = [0.94, 0.9, 0.91], SH = [0.55, 0.34, 0.36];
  const slim = (k) => pw([8.8, 9.2, 8.8, 7.8, 6.5, 5.6, 5.1, 4.9], k / 0.97); // half-width of the bare arm from shoulder to wrist
  const HAND = { relax: ['handSoft', 17.4, 0.13, 0.486], open: ['handOpenSoft', 36.5, 0.21, 0.485], fist: ['handFistSoft', 21.5, 0.2, 0.49], point: ['handPointSoft', 19.5, 0.2, 0.505], peace: ['handPeaceSoft', 20.3, 0.2, 0.44], hold: ['handHoldSoft', 23.6, 0.2, 0.37] }; // picture, width, wrist line, wrist centre
  const PART = {
    bow(r, L) { const D = r.D, y = D.hipY - 45, B = r.body, w = 44 * (0.6 + 0.4 * cos(r.q.bodyYaw)), rest = [B(0, y, -22), B(0, y + 34, -28), B(0, y + 66, -30), B(0, y + 98, -32)]; L.strip('bow', hang(r.mem.bow, rest, r.S, 26), w, { tint: [0.97, 0.95, 0.97], rows: 12 }); },
    hairBack(r, L) {
      const H = r.head, cols = r.mem.back.map((c, i) => { const u = i / 3 - 1, x = u * 45, e = 1 - abs(u) * 0.25, rest = [H(x * 0.7, -43 * e, 4), H(x * 1.02, -24, -10), H(x * 1.02, 4, -18), H(x * 1.02, 26, -17), H(x * 1.04, 43, -14)]; return hang(c, rest, r.S, 15); });
      L.mesh('hairB', L.refine([0, 1, 2, 3, 4].map((j) => cols.map((c) => c[j])), 14, 14), { tint: [0.9, 0.8, 0.79] });
    },
    bun(r, L) { const H = r.head; [-1, 1].forEach((s, i) => { const rest = [H(s * 38, 15, -4), H(s * 38.5, 31, -4), H(s * 38, 49, -4)]; L.strip('bun', (r.bunP = r.bunP || [])[i] = hang(r.mem.bun[i], rest, r.S, 10), 12.5, { flip: s > 0 }); }); },
    ribbon(r, L) { const H = r.head, y = r.headYaw; [-1, 1].forEach((s, i) => { const rest = [H(s * 43, 9, 0), H(s * 44.5, 19, 0), H(s * 46.5, 30, 0), H(s * 48.5, 41, 0)]; L.strip('ribbonSide', hang(r.mem.rib[i], rest, r.S, 13), 11 * (1 - 0.3 * max(0, s * sin(y))), { flip: s > 0 }); }); },
    leg(r, L, k) {
      const l = r.legs[k], o = r.legs[k === 'L' ? 'R' : 'L'], flip = k === 'R', al = 1 - ease(l.kneel * 1.6 - 0.4), fk = ease((abs(r.q.bodyYaw) - 0.05) / 0.45) * ease((o.z - l.z) / 50 + 0.5), tint = FAR.map((x) => lerp(1, x, fk)); if (al < 0.01) return;
      L.limbTex('leg', l.j, 13, { k0: 0.05, k1: 0.43, uv: [0, 0, 1, 0.05], flip, alpha: al, tint }); L.limbTex('leg', l.j, 13.8, { k0: 0.4, k1: 1.06, flip, alpha: al, tint });
      const d = atan2(l.toe[1] - l.ankle[1], l.toe[0] - l.ankle[0]) - PI / 2; L.sprite('shoe', l.ankle, 23.5, d * 0.8, { ax: 0.5, ay: 0.3, flip, alpha: al, tint });
    },
    // whole arm with the puffed sleeve; its inner edge is hidden by the pinafore strap
    arm(r, L, k) { const a = r.arms[k], flip = k === 'R'; PART.elbow(r, L, k, 1); L.limbTex('arm', a.j, (u) => slim(0.97 * u), { k0: 0, k1: 0.97, fit: true, uv: [0, 0, 1, 0.78], flip }); PART.hand(r, L, k, 1); L.limbTex('sleeve', a.j, (u) => 16.5 + r.breath * 0.4 * sin(u * PI), { k0: -0.13, k1: 0.41, flip }); },
    elbow(r, L, k, alpha) { L.sprite('elbow', L.bend(...r.arms[k].j, 24, 0.3)[12], 14.2, 0, { alpha }); }, // rounds the outside of a sharp bend
    foreArm(r, L, k, alpha) { if (alpha < 0.01) return; const a = r.arms[k]; PART.elbow(r, L, k, alpha); L.limbTex('arm', a.j, (u) => slim(0.4 + 0.57 * u), { k0: 0.4, k1: 0.97, fit: true, uv: [0, 0.322, 1, 0.78], flip: k === 'R', alpha }); PART.hand(r, L, k, alpha); },
    // like L.paintedHand, but every picture has its own width and wrist line so that all of them meet the forearm at the same width
    hand(r, L, k, alpha) {
      const W = r.handW[k], a = r.arms[k], N = Object.keys(HAND).sort((x, y) => (W[x] || 0) - (W[y] || 0)), top = N[N.length - 1];
      for (const n of N) { const w = W[n] || 0; if (w > 0.01 || n === top) L.sprite(HAND[n][0], a.wrist, HAND[n][1], a.ang - PI / 2, { ay: HAND[n][2], ax: (k === 'L') !== (n === 'relax') ? 1 - HAND[n][3] : HAND[n][3], flip: (k === 'L') !== (n === 'relax'), alpha: alpha * (n === top ? 1 : min(1, w * 2)) }); }
    },
    torso(r, L) {
      const B = r.body, b = r.breath, D = r.D; L.patch('torso', (x, y, z) => { const up = clamp((-y - 290) / 50, 0, 1); return B(x * (1 + b * 0.014 * up), y - b * 1.3 * up, z); }, { x: 0, y: D.neckY - 25, w: 63, h: 87, z: L.dome(15, 0) }, { mask: 5 });
      L.headPatch(r, 'head', { y: -34, w: 70, h: 78 }, { masked: 5, tint: [0.88, 0.6, 0.56], alpha: 0.42 }); // the head shades neck and collar
    },
    armShadow(r, L, k, n, alpha) { const a = r.arms[k]; L.limbTex('arm', a.j.map((p) => [p[0] + 1.5, p[1] + 5]), (u) => slim(0.4 + 0.57 * u), { k0: 0.4, k1: 0.97, fit: true, uv: [0, 0.322, 1, 0.78], flip: k === 'R', masked: n, tint: SH, alpha: 0.2 * alpha }); const w = a.wrist; L.sprite('handSoft', [w[0] + 1.5, w[1] + 5], 16.5, a.ang - PI / 2, { ay: 0.07, masked: n, tint: SH, alpha: 0.18 * alpha }); },
    head(r, L) {
      const pf = clamp(r.prop.puff || 0, 0, 1), S = r.S, H = r.head;
      L.headPatch(r, 'head', { y: -42, w: 72, h: 78, warp: (x, y, u, v) => [x + Math.sign(x) * 2.6 * pf * Math.exp(-(((v - 0.55) / 0.22) ** 2)) * ease((abs(u) - 0.3) * 3), y] }, { mask: 1 });
      // the front hair is one picture whose tips hang on three small chains
      const d = [-1, 0, 1].map((s, i) => { const rest = [H(s * 36, -8, 8), H(s * 38, 18, 8), H(s * 38, 42, 8)], p = hang(r.mem.front[i], rest, S, s ? 9 : 4)[2]; return [p[0] - rest[2][0], p[1] - rest[2][1]]; });
      const warp = (x, y, u, v) => { const side = ease((abs(u) - 0.3) * 4) * ease((v + 0.25) / 1.1), mid = (1 - ease((abs(u) - 0.25) * 4)) * ease((v + 0.75) / 0.8), q = u < 0 ? d[0] : d[2]; x *= 1 + 0.07 * Math.exp(-(((v + 0.6) / 0.42) ** 2)); return [x + q[0] * side + d[1][0] * mid, y + q[1] * side + d[1][1] * mid * 0.6]; };
      L.headPatch(r, 'hairF', { y: -48.6, w: 103.4, h: 93, lift: 4, warp }, { masked: 1, tint: [0.9, 0.5, 0.58], alpha: 0.38 });
      L.paintedMouth(r, { y: 24, closedW: 9, openW: 11, oW: 5.6, sadW: 8 });
      for (const s of [-1, 1]) L.onFace(r, 'blush', s * 18.6, 20.5, 12.5, { h: 6.9, masked: 1, flip: s > 0, alpha: clamp(r.q.blush * 1.15, 0, 1) });
      L.headPatch(r, 'hairF', { y: -51, w: 104, h: 93, lift: 5, warp });
      for (const s of [-1, 1]) L.paintedEye(r, s, { x: 14.4, y: 7.6, w: 26.4, parts: { white: 'eyeWhiteFit', lash: 'eyeLashFit' }, irisW: 13.9, irisAspect: 306 / 281, irisY: 1, lookX: 2.4, lookY: 1.3, closedW: 20, closedY: 12, happyW: 20, happyY: 7.5 }); // over the hair, as anime draws them
      for (const s of [-1, 1]) L.paintedBrow(r, s, { x: 16.8, y: -10.5, w: 16.5, mirror: true });
    },
    // one springy hair: the picture bends round its root
    ahoge(r, L) {
      const root = r.head(1, -47, 14), rest = [r.head(1, -47, 14), r.head(1, -64, 0), r.head(1, -77, 0)], p = r.mem.aho.update(rest, r.S)[2], an = clamp(atan2(p[0] - root[0], root[1] - p[1]) - atan2(rest[2][0] - root[0], root[1] - rest[2][1]), -0.7, 0.7), ro = r.q.roll + r.q.lean * 0.6, w = 25 * cos(r.headYaw * 0.7), h = 21, g = [];
      for (let j = 0; j <= 8; j++) { const row = []; for (let i = 0; i <= 8; i++) { const x = (i / 8 - 0.93) * w, y = (j / 8 - 1) * h, a = ro + an * min(1.6, hypot(x, y) / 24), c = cos(a), s = sin(a); row.push([root[0] + x * c - y * s, root[1] + 3 + x * s + y * c]); } g.push(row); } L.mesh('ahoge', g);
    },
  };
  // ---------------------------------------------------------------- props and effects (amounts come from rig.prop, always continuous)
  const palm = (a, d = 14) => [a.wrist[0] + cos(a.ang) * d, a.wrist[1] + sin(a.ang) * d];
  const PROP = {
    // the tray lies on both palms; when she takes the cupcake it stays on her left (screen) hand
    tray(r, L) {
      const P = r.prop, k = ease(P.tray || 0), a = palm(r.arms.L), b = palm(r.arms.R), pk = ease(P.pick || 0), c = L.lerpP([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [a[0] + 20, a[1]], pk), o = 1 + 0.12 * (P.out || 0);
      const rot = lerp(atan2(b[1] - a[1], max(30, b[0] - a[0])) * 0.7, 0.03, pk); r.trayC = [c[0], c[1] - 5]; r.trayK = o; if (k > 0.01) L.sprite('tray', r.trayC, 78 * o * (0.6 + 0.4 * k), rot, { alpha: min(1, k * 1.3) });
    },
    cake(r, L) {
      const P = r.prop, k = P.cake || 0, pk = ease(P.pick || 0), j = P.jump || 0, b = palm(r.arms.R, 20), c = L.lerpP([r.trayC[0], r.trayC[1] + 4 - j * 20], [b[0] - 3, b[1] + 8], pk), w = 30 * r.trayK * k * (1 - j * 0.08); r.cakeC = c; if (k < 0.01) return;
      const an = -0.1 * pk + sin(r.t * 9) * 0.12 * j, h = (w * 327 / 266) * (1 + j * 0.22), bt = ease(P.bite || 0), al = min(1, k * 1.5); L.sprite('cupcake', c, w, an, { ay: 0.95, h, alpha: al * (1 - ease(bt * 2 - 1)) }); L.sprite('cupcakeBite', c, w, an, { ay: 0.95, h, alpha: al * ease(bt * 2) });
    },
    hearts(r, L) { const k = r.prop.hearts || 0; if (k < 0.01) return; for (let i = 0; i < 6; i++) { const u = (r.t * 0.4 + i / 6) % 1, s = i % 2 ? 1 : -1, p = r.head(0, -8, 0); L.sprite('heart', [p[0] + s * (52 + (i % 3) * 9 + sin(u * 6 + i) * 5), p[1] + 14 - u * 78], (11 + (i % 3) * 3) * (0.5 + 0.5 * ease(u * 4)), sin(u * 5 + i) * 0.25 + s * 0.12, { alpha: k * sin(u * PI) }); } },
    // stars circle the head; half of them pass behind it
    stars(r, L, front) { const k = r.prop.stars || 0; if (k < 0.01) return; for (let i = 0; i < 5; i++) { const a = r.t * 3.2 + i * L.TAU / 5, d = sin(a); if ((d >= 0) !== front) continue; const c = r.head(0, -46, 0); L.sprite('star', [c[0] + cos(a) * 62, c[1] + d * 13], (14 + d * 3) * ease(k), sin(a) * 0.5, { alpha: k * (0.88 + 0.12 * d) }); } },
    // soft 2D effects on top of everything
    effects(ctx, r, L) {
      const P = r.prop, st = P.steam || 0, sp = P.spark || 0, sw = P.sweat || 0; if (max(st, sp, sw) < 0.01) return; L.flush(ctx); ctx.save();
      if (st > 0.01 && r.cakeC) for (let i = 0; i < 7; i++) { const u = (r.t * 0.55 + i / 7) % 1, x = r.cakeC[0] + (i % 3 - 1) * 10 + sin(u * 5 + i * 2) * 5, y = r.cakeC[1] - 34 - u * 44, R = 5 + u * 9; ctx.globalAlpha = st * sin(u * PI) * 0.7; ctx.fillStyle = L.rad(ctx, x, y, R, ['rgba(255,255,255,.95)', 'rgba(255,248,240,.55)', 'rgba(255,240,228,0)']); ctx.beginPath(); ctx.arc(x, y, R, 0, L.TAU); ctx.fill(); }
      if (sp > 0.01) for (const [i, q] of [[-60, -34, 7], [62, -22, 6], [52, -58, 4.5], [-50, -62, 4]].entries()) { const p = r.head(q[0], q[1], 0), z = q[2] * sp * (0.65 + 0.35 * sin(r.t * 6 + i * 1.9)); ctx.globalAlpha = sp; ctx.beginPath(); for (let j = 0; j < 8; j++) { const R = j % 2 ? z * 0.24 : z, a = j * PI / 4; ctx.lineTo(p[0] + sin(a) * R, p[1] - cos(a) * R); } ctx.closePath(); L.ink(ctx, '#ffd977', '#e3a13f', 0.7); }
      if (sw > 0.01) { const p = r.head(35, -24, 16); ctx.globalAlpha = sw; ctx.translate(p[0], p[1] + sin(r.t * 3) * 1.5); ctx.scale(sw * 0.8, sw * 0.8); ctx.beginPath(); ctx.moveTo(0, -9); ctx.bezierCurveTo(2, -3, 5, 0, 4, 4); ctx.bezierCurveTo(3, 8, -3, 8, -4, 4); ctx.bezierCurveTo(-5, 0, -2, -3, 0, -9); L.ink(ctx, L.lin(ctx, 0, -9, 0, 7, ['#eefaff', '#a9dcf6']), '#6aa9cd', 0.9); }
      ctx.restore();
    },
  };

  // every motion starts and ends on the neutral smile without a jump
  for (const m of Object.values(motions)) { const f = m.pose; m.pose = (g, t, I, A) => { const n = g.mouth, k = m === motions.wake && t < 1.5 ? 1 : win(t, 0, m.dur, 0.35, 0.45); f(g, t, I, A); g.mouth = max(g.mouth, n * (1 - k)); }; }

  Live.register('mikan', {
    dims: DIM, height: 455, pose, motions,
    init(m, L) {
      const n = (k, o) => Array.from({ length: k }, () => new L.Chain(o));
      m.dress = new Dress(L); m.bow = new L.Chain({ stiff: 0.09, lift: 0.2 }); m.back = n(7, { stiff: 0.1, lift: 0.3 }); m.bun = n(2, { stiff: 0.15, tip: 0.6, lift: 0.3 }); m.rib = n(2, { stiff: 0.08, lift: 0.3 }); m.front = n(3, { stiff: 0.12, lift: 0.25 }); m.aho = new L.Chain({ stiff: 0.13, tip: 0.6, damp: 0.93, lift: 0.4, grav: 0.05 });
    },
    draw(ctx, r, L) {
      const fr = { L: ease((r.arms.L.z - 1) / 9), R: ease((r.arms.R.z - 1) / 9) }, P = r.prop, grid = r.mem.dress.update(r), legs = ['L', 'R'].sort((a, b) => r.legs[a].z - r.legs[b].z);
      PROP.stars(r, L, false); PART.hairBack(r, L); PART.bow(r, L); PART.arm(r, L, 'L'); PART.arm(r, L, 'R');
      PART.leg(r, L, legs[0]); PART.leg(r, L, legs[1]);
      r.mem.dress.mesh(L, r, grid, { mask: 4 }); PART.torso(r, L); for (const k of ['L', 'R']) for (const n of [4, 5]) PART.armShadow(r, L, k, n, fr[k]);
      PART.bun(r, L); PART.ahoge(r, L); PART.head(r, L); PART.ribbon(r, L);
      PART.foreArm(r, L, 'L', fr.L); PART.foreArm(r, L, 'R', fr.R); PROP.tray(r, L); PROP.cake(r, L); PART.foreArm(r, L, 'R', fr.R * ease(P.pick || 0) * ease((P.cake || 0) * 2));
      PROP.hearts(r, L); PROP.stars(r, L, true); PROP.effects(ctx, r, L);
      return { special: (P.tray || 0) > 0.5 ? r.trayC : r.head(0, -70, 0) };
    },
  });
})();
