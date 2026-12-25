// MIKAN, the cute one: a junior baker. Bouncy, light, always overshooting a little.
// Blonde side ponytail with an orange ribbon, white blouse, cream cardigan slipping off one shoulder, pleated skirt with a frilled apron, thigh-highs.
// The figure is rigged from painted layers in characters/mikan/parts (see README, "Painted layers"); characters/mikan/source/prep/rebuild.py makes them.
(function () {
  const { sin, cos, abs, max, min, PI, hypot, atan2, asin, sqrt } = Math;
  const lerp = Live.lerp, ease = Live.ease, clamp = Live.clamp, arm = Live.arm, leg = Live.leg;
  const DIM = { headUp: 29.9, headW: 28, headH: 36, neckY: -374.8, shoulderY: -347.3, shoulderW: 34.03, hipY: -257.9, hipW: 25.2, thigh: 103.9, shin: 107.5, ankle: 46.5, kneeR: 13, upperArm: 62.3, foreArm: 62.1, seat: 18, faceDepth: 0.55 };

  // ---------------------------------------------------------------- pose tools
  const CAM = 0.26;                                             // same camera tilt as the engine
  const seg = (t, a, b) => ease((t - a) / (b - a));             // 0 -> 1 between a and b
  const win = (t, a, b, i = 0.25, o = 0.35) => seg(t, a, a + i) * (1 - seg(t, b - o, b)); // up at a, back down by b
  const mix = (g, o, k) => { for (const n in o) g[n] = lerp(g[n], o[n], k); };
  const crouch = (g, c, spread = 0.08) => { for (const S of 'LR') { g[S + 'Lf'] += 0.72 * c; g[S + 'Lk'] += 1.36 * c; g[S + 'La'] = lerp(g[S + 'La'], spread, min(1, c)); } g.bodyPitch += 0.16 * c; };
  const tiptoe = (g, k, h = 4) => { g.air = max(g.air, 0.6 * k); g.rise += h * k; };
  const at = (rig, x, k, z) => rig.body3(x, lerp(-350, -258, k), z); // body: k 0 collar .. 0.6 waist .. 1 hips
  const flat = (p) => [p[0], p[1] + p[2] * CAM, p[2]];

  // Two-bone reach: moves the palm in a straight, slightly forward path from the base pose (k = 0) to target(rig) = [screen x, screen y, depth] (k = 1).
  // Works from the pose targets, so call it after head and body are set. Follows any change of dims.
  function reach(g, A, S, target, k, o = {}) {
    if (k < 0.001) return;
    const D = A.D, s = S === 'L' ? -1 : 1, q = { ...g }, rig = Live.solve(D, q), T1 = target(rig), n = q.lean * 0.8, cn = cos(n), sn = sin(n), cy = cos(q.bodyYaw), sy = sin(q.bodyYaw), off = o.off === undefined ? 13 : o.off;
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
  // the same for long ways between face and hip: the hand passes across the chest, so the forearm never points straight at the viewer (its angle would flip there)
  const PAST = { L: { ...DOWN.L, side: -26 }, R: { ...DOWN.R, side: -26 } };
  const onFace = (x, y, dz = 8) => (r) => r.face(x * 0.58, y * 0.69, dz); // design face: eyes at (22, 8), mouth y 34, chin y 50
  const onBody = (x, k, z) => (r) => flat(at(r, x, k, z));
  const onLap = (s) => (r) => { const p = r.legs[s < 0 ? 'L' : 'R']; return [lerp(p.hip[0], p.knee[0], 0.55) + s * 4, lerp(p.hip[1], p.knee[1], 0.5) - 12, 66]; };
  const smile = (g, k) => mix(g, { form: 1, blush: 0.55, browForm: -0.1 }, k);

  // the pose of the design picture; the engine rests in it
  const DESIGN = { roll: -0.1658, La: 0.442, Lf: 0.05, Lea: 0.442, Lef: 0.15, Ra: 0.442, Rf: 0.05, Rea: 0.442, Ref: 0.15, LLa: 0.055, RLa: 0.104, mouth: 0.8, form: 0.6 };

  // ---------------------------------------------------------------- personality on top of the shared states
  function pose(g, I, t, A) {
    const st = I.st, T = I.stT, sit = I.support && !['drag', 'fall', 'walk'].includes(st), calm = ['idle', 'wave', 'act', 'land', 'wake'].includes(st);
    if (!calm || sit) g.roll -= DESIGN.roll; if (I.talk <= 0.02) g.mouth = 0; // the tilted head and the open smile of the design picture belong to standing still
    if (calm && !sit) { // light on her feet: a small bounce, arms held a little away like a penguin
      const b = sin(t * 3.1), k = st === 'idle' ? 1 : 0.5;
      g.rise += (b * 0.5 + 0.5) * 1.2 * k; g.roll += sin(t * 1.55) * 0.03 * k; g.lean += sin(t * 1.55 + 0.5) * 0.012 * k; const o = st === 'land' ? 1 : 0;
      for (const S of 'LR') { g[S + 'a'] += 0.27 * o + b * 0.012 * k; g[S + 'ea'] += 0.35 * o + b * 0.025 * k; g.hands[S] = 'spread'; }
    }
    if (sit && st !== 'sleep') { // feet swing in turns, the body rocks along
      const p = t * 3.0; leg(g, 'L', 1.32 + sin(p + 0.6) * 0.03, 1.26 + sin(p) * 0.3, -0.05); leg(g, 'R', 1.32 - sin(p + 0.6) * 0.03, 1.26 - sin(p) * 0.3, -0.05);
      g.roll += -0.09 + sin(p * 0.5) * 0.05; g.lean += sin(p * 0.5 + 0.5) * 0.025;
    }
    { const w = A.lap || (A.lap = { t, a: +sit, b: +sit }), f = 1 - Math.exp(-(t - w.t) * 5); w.t = t; w.a += (+sit - w.a) * f; w.b += (w.a - w.b) * f; if (st !== 'drag' && st !== 'fall' && w.b > 0.002) for (const S of 'LR') reach(g, A, S, onLap(S === 'L' ? -1 : 1), w.b); } // hands on the lap
    if (st === 'walk') { // toddling: short steps, high knees, big happy arm swing, a bounce on every step
      const ph = I.walkPhase * 0.62, d = I.facing, on = ease(T / 0.35);
      for (const [S, o] of [['L', 0], ['R', PI]]) {
        const s = sin(ph + o), c = cos(ph + o), lift = Math.pow(max(0, c), 1.5), O = S === 'L' ? 'R' : 'L';
        leg(g, S, s * 0.25 + 0.05 + lift * 0.34 * on, 0.08 + lift * 0.92 * on, 0.01);
        arm(g, O, 0.4 + s * s * 0.05, s * 0.38 + s * s * 0.12, 0.44, s * 0.46 + s * s * 0.14 + 0.32); // swings further forward than back
      }
      g.bodyYaw = 0.62 * d; g.rise = (0.5 - 0.5 * cos(2 * ph + 0.5)) * 4.5; g.lean = 0.055 * d + sin(ph) * 0.025; g.roll = sin(ph + 0.5) * 0.075; g.yaw = -0.04 * d; g.lookX = 0.45 * d; g.pitch = -0.05 + sin(2 * ph + 0.9) * 0.035;
      g.form = 0.9; g.mouth = max(g.mouth, 0.16 + 0.08 * sin(ph)); g.brow = 0.3; g.blush = 0.4;
    } else if (st === 'sleep') { // nods off with her hands folded in her lap
      if (!sit) { leg(g, 'L', 1.38, 3.35, -0.06); leg(g, 'R', 1.38, 3.35, -0.06); } else { leg(g, 'L', 1.32, 1.3, -0.05); leg(g, 'R', 1.32, 1.3, -0.05); } const b = sin(t * 1.25); g.pitch = 0.36 + b * 0.035; g.roll = 0.24 + b * 0.03; g.yaw = 0.14; g.lean = 0.05; g.bodyPitch = 0.12 + b * 0.02; g.form = 0.55; g.mouth = 0; g.browForm = -0.3; g.blush = 0.5;
      reach(g, A, 'L', onBody(-6, 1.02, 52), 1); reach(g, A, 'R', onBody(8, 1.0, 56), 1); g.hands.L = g.hands.R = 'relax';
    } else if (st === 'drag') { // flails first, then finds it funny
      const f = 1 - ease((T - 0.8) / 0.8), h = 1 - f, w = t * 10.5, e = t * 4.2;
      arm(g, 'L', lerp(1.0 + sin(e) * 0.08, 1.6 + sin(w) * 0.32, f), 0.35, lerp(2.0 + sin(e + 0.8) * 0.18, 2.5 + sin(w + 0.9) * 0.42, f), 0.4);
      arm(g, 'R', lerp(1.0 - sin(e) * 0.08, 1.6 - sin(w + 0.7) * 0.32, f), 0.35, lerp(2.0 - sin(e + 0.8) * 0.18, 2.5 - sin(w + 1.6) * 0.42, f), 0.4);
      leg(g, 'L', 0.3 + sin(w * 0.8) * lerp(0.12, 0.34, f), 0.65 + sin(w * 0.8 + 1) * lerp(0.16, 0.4, f), 0.1); leg(g, 'R', 0.3 - sin(w * 0.8) * lerp(0.12, 0.34, f), 0.65 - sin(w * 0.8 + 1) * lerp(0.16, 0.4, f), 0.1);
      g.smileEye = h; g.wide = 0.7 * f; g.brow = lerp(0.35, 0.9, f); g.browForm = lerp(-0.1, -0.8, f); g.form = lerp(1, -0.25, f); g.blush = lerp(0.65, 0.35, f); g.prop.sweat = f;
      g.mouth = max(I.talk, lerp(0.45 + sin(t * 13) * 0.12, 0.6, f)); g.pitch += lerp(-0.06 + sin(t * 13 + 1) * 0.025, -0.05, f); g.roll += sin(e) * 0.06; g.hands.L = g.hands.R = 'open';
    } else if (st === 'fall') { g.hands.L = g.hands.R = 'open'; g.mouth = max(g.mouth, I.high ? 0.85 : 0.5); g.form = I.high ? -0.5 : 0.4; g.brow = 1; g.pitch = I.high ? 0.12 : 0.04; g.prop.sweat = I.high ? 1 : 0; }
    else if (st === 'pat') { // melts into the hand, hands together at the chest, up on her toes
      const k = ease(T / 0.3), w = sin(t * 5.2); g.mouth = max(g.mouth, 0.5 * k); g.form = 1; g.pitch -= 0.05 * k; g.lean += w * 0.03 * k;
      if (!sit) tiptoe(g, k * (0.6 + 0.4 * sin(t * 5.2 + 1)), 3);
      reach(g, A, 'L', onBody(-8, 0.32, 32), k, DOWN.L); reach(g, A, 'R', onBody(8, 0.34, 35), k, DOWN.R);
    }
    if (I.talk <= 0.02 && (calm || (st === 'walk'))) g.mouth = max(g.mouth, 0.78 + sin(t * 0.9) * 0.05); // happy open smile is her neutral face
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
      if (!I.support) { g.rise += 10 * win(t, 0.02, 0.4, 0.15, 0.2); crouch(g, 0.22 * k); mix(g, { LLa: -0.03, RLa: -0.03 }, k); }
      mix(g, { wide: 1, eyeL: 1.1, eyeR: 1.1, brow: 1, form: 0 }, s); g.mouth = 0.4 * s + 0.32 * k; mix(g, { La: 0.8, Lea: 1.1, Ra: 0.8, Rea: 1.1 }, s);
      g.lean += w * 0.05; g.roll += 0.1 * k - w * 0.08; g.pitch += 0.1 * k; g.sway += w * 3; mix(g, { blush: 1, form: 0.9, browForm: -0.6 }, k); g.smileEye = win(t, 0.7, 2.1, 0.2, 0.35); g.prop.hearts = win(t, 0.8, 2.0, 0.3, 0.4) * 0.8;
      reach(g, A, 'L', onFace(-38, 54, 18), k, PAST.L); reach(g, A, 'R', onFace(38, 54, 18), k, PAST.R); g.hands.L = g.hands.R = t < 0.35 ? 'open' : 'relax';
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
      reach(g, A, 'L', onBody(-gap, 0.26, 36), k, DOWN.L); reach(g, A, 'R', onBody(gap, 0.26, 36), k, DOWN.R); g.hands.L = g.hands.R = 'relax'; smile(g, k); g.smileEye = win(t, 0.5, 2.0, 0.2, 0.3); g.mouth = 0.4 * p; g.roll += sin(t * 5) * 0.06 * k;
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
    idle2: { dur: 4.6, pose(g, t, I, A) {
      const k = win(t, 0, 4.55, 0.5, 0.95), look = win(t, 0.4, 2.1, 0.35, 0.4), shy = win(t, 2.0, 4.1, 0.35, 0.5), gr = win(t, 0.8, 1.6, 0.15, 0.4);
      g.bodyPitch += 0.1 * look; g.pitch += 0.22 * look; g.lookY = lerp(g.lookY, 1, look); mix(g, { brow: 0.7, browForm: -0.7, form: -0.1 }, look); g.mouth = 0.26 * look + 0.4 * shy; g.sway += sin(t * 20) * 0.9 * gr;
      mix(g, { blush: 0.95, form: 0.85, browForm: -0.7, lookX: -0.8 }, shy); g.yaw += -0.22 * shy; g.roll += 0.12 * shy; g.smileEye = win(t, 2.9, 3.9, 0.2, 0.3); g.prop.sweat = shy * 0.9;
      const c = sin(t * 5); reach(g, A, 'L', onBody(-7 + c * 3, 0.66 + 0.02 * c, 24), k); reach(g, A, 'R', (r) => { const a = onBody(8 + c * 3, 0.72, 25)(r), b = onFace(39, 58, 18)(r), z = seg(t, 1.9, 2.6); return a.map((v, i) => lerp(v, b[i], z)); }, k, PAST.R); g.hands.L = g.hands.R = 'relax';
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
      const a = win(t, 0, 3.15, 0.55, 0.9), b = win(t, 2.5, 4.3, 0.4, 0.55), w = sin(t * 3.0);
      g.bodyPitch += 0.14 * a; g.roll += w * 0.12 * a + 0.12 * b; g.lean += w * 0.05 * a; g.pitch += -0.05 * a + 0.08 * b; g.smileEye = win(t, 0.6, 2.4, 0.3, 0.4) * 0.999 + win(t, 2.9, 4.0, 0.2, 0.3); smile(g, max(a, b)); g.mouth = 0.45 * b;
      reach(g, A, 'L', onFace(-29, 63, 18), a, PAST.L); reach(g, A, 'R', (r) => { const p = onFace(29, 63, 18)(r), q = onFace(9, 58, 22)(r), z = seg(t, 2.3, 2.9); return p.map((v, i) => lerp(v, q[i], z)); }, win(t, 0, 4.4, 0.55, 0.9), PAST.R); g.hands.L = g.hands.R = 'relax'; g.pitch += sin(t * 12) * 0.02 * b;
    } },
    // still on her knees, rubs an eye, yawns behind a hand, stretches on tiptoe, blinks awake
    wake: { dur: 3.4, pose(g, t, I, A) {
      const fl = 1 - seg(t, 1.1, 1.85), rub = win(t, 0.3, 1.35, 0.3, 0.3), yawn = win(t, 1.25, 2.1, 0.3, 0.35), str = win(t, 1.8, 3.0, 0.4, 0.5), open = seg(t, 2.55, 2.75);
      if (!I.support) for (const S of 'LR') { g[S + 'Lf'] = lerp(g[S + 'Lf'], 1.38, fl); g[S + 'Lk'] = lerp(g[S + 'Lk'], 3.35, fl); g[S + 'La'] = lerp(g[S + 'La'], -0.06, fl); }
      g.eyeL = g.eyeR = open; g.pitch += 0.26 * (1 - seg(t, 0.6, 1.4)) - 0.12 * yawn - 0.16 * str; g.roll += 0.16 * (1 - seg(t, 0.7, 1.5)) + sin(t * 9) * 0.03 * rub - 0.06 * str; g.bodyPitch += 0.08 * (1 - seg(t, 0.7, 1.5));
      g.mouth = 0.95 * yawn + 0.3 * win(t, 1.95, 2.6, 0.2, 0.3); g.form = lerp(0.2, 0.9, open); g.browForm = -0.4 * (1 - open); g.brow = 0.6 * yawn + 0.5 * open * (1 - seg(t, 3.0, 3.4)); g.blush = lerp(0.5, 0.35, open); g.lean += sin((t - 1.85) * 3.2) * 0.07 * str;
      if (!I.support) tiptoe(g, str, 5);
      arm(g, 'L', lerp(g.La, 2.55, str), lerp(g.Lf, 0.12, str), lerp(g.Lea, 3.3, str), lerp(g.Lef, 0.1, str)); arm(g, 'R', lerp(g.Ra, 2.55, str), lerp(g.Rf, 0.12, str), lerp(g.Rea, 3.3, str), lerp(g.Ref, 0.1, str));
      reach(g, A, 'R', (r) => { const e = onFace(24 + sin(t * 10) * 3.5, 19 + cos(t * 10) * 1.5, 18)(r), m = onFace(5, 57, 20)(r), q = seg(t, 1.2, 1.55); return e.map((v, i) => lerp(v, m[i], q)); }, win(t, 0, 2.2, 0.3, 0.5), DOWN.R); g.hands.R = t > 1.15 && t < 1.95 ? 'relax' : 'fist'; g.hands.L = 'fist';
      g.prop.spark = win(t, 2.75, 3.35, 0.2, 0.3);
    } },
    // light landing: soft knees, springs up like a gymnast, ta-da
    dropLow: { dur: 1.35, pose(g, t, I) {
      const k = win(t, 0.12, 1.35, 0.25, 0.42), up = I.support ? 0 : 1; crouch(g, 0.6 * win(t, 0, 0.42, 0.05, 0.28) * up); g.rise += 7 * win(t, 0.35, 0.8, 0.18, 0.25) * up; tiptoe(g, win(t, 0.35, 1.0, 0.2, 0.3) * up, 2);
      mix(g, { La: 1.95, Lf: 0.22, Lea: 2.35, Lef: 0.25, Ra: 1.95, Rf: 0.22, Rea: 2.35, Ref: 0.25 }, k); g.hands.L = g.hands.R = 'open'; g.eyeL = g.eyeR = 1; g.smileEye = win(t, 0.35, 1.2, 0.15, 0.25); smile(g, k); g.mouth = 0.5 * win(t, 0.3, 1.1, 0.15, 0.35); g.pitch -= 0.08 * k; g.brow = 0.5 * k;
    } },
    // big landing: folds up, head goes round with stars, shakes it off, laughs with a hand on her head
    dropHigh: { dur: 3.0, pose(g, t, I, A) {
      const up = I.support ? 0 : 1, c = 1 - seg(t, 0.8, 1.5), dz = win(t, 0.2, 2.05, 0.3, 0.45), h = win(t, 1.95, 2.95, 0.3, 0.45), a = t * 4.6;
      g.LLf = g.RLf = g.LLk = g.RLk = 0; g.bodyPitch = 0; for (const S of 'LR') if (up) leg(g, S, 1.3 * c, 2.2 * c, 0.03 + 0.05 * c); g.bodyPitch = 0.3 * c; if (!up) g.bodyPitch = 0.2 * c;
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
      const near = win(t, 3.95, 4.6, 0.3, 0.2); g.pitch += 0.09 * near; g.mouth = lerp(g.mouth, 0.7, win(t, 3.85, 4.42, 0.25, 0.14)); g.eyeL = g.eyeR = lerp(1, 0, near);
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

  // ---------------------------------------------------------------- the painted figure
  // Every picture was cut in its own frame while she stood like the design picture (REF below); BOX tells which part of that frame it covers.
  // Body: units from the floor under her. Head: units from the head centre. Limbs: (across, along) the bone. Hung things: from their knot.
  const BOX = {
    hairFront: [-47, -47, 45, 64], hairShade: [-31, -32, 29, 22], hairBack: [-52, -45, 52, 60], pony: [-9, -16, 44, 94], ahogeFit: [-24, -14.5, 2, 3],
    ribbonLoops: [-16, -24, 17, 20], ribbonTail: [-3, -2, 17, 41], faceBase: [-34, -30, 34, 38], eyeWhiteL: [-24.89, -3.63, -0.89, 14.37], eyeMaskL: [-24.89, -3.63, -0.89, 14.37], eyeMaskR: [0.49, -4.42, 24.49, 13.58],
    eyeLashL: [-26.89, -3.63, 0.11, 14.37], eyeFoldL: [-24.89, -3.63, -0.89, 5.37], irisL: [-18.89, -0.63, -6.89, 13.37], eyeWhiteR: [0.49, -4.42, 24.49, 13.58],
    eyeLashR: [-1.51, -4.42, 25.49, 13.58], eyeFoldR: [0.49, -4.42, 24.49, 4.58], irisR: [6.49, -1.42, 18.49, 12.58], mouthRef: [-7.6, 17, 6.8, 28],
    browL: [-25.91, -12.69, -5.91, -2.69], browR: [2, -13.87, 22, -3.87], blouse: [-32.24, -378.61, 31.79, -291.07], tieBow: [-17.02, -358.46, 16.12, -320.4],
    tieCollar: [-17.02, -358.46, 16.12, -320.4], apronCloth: [-39.41, -293.98, 40.3, -236.21], apronBow: [9.4, -298.91, 28.66, -288.61],
    apronTailA: [15.67, -293.53, 22.84, -270.7], apronTailB: [19.26, -293.53, 30.9, -268.46], skirtFull: [-58.21, -298.91, 54.63, -218.75],
    skirtShade: [-58.21, -298.91, 54.63, -218.75], sleeveL: [-19.5, -17, 21.5, 133], sleeveLin: [-20, -14, 20, 90], handSpreadL: [-21.5, 114, 5, 156.5],
    sleeveR: [-22, 5.5, 19.5, 133], sleeveRin: [-20, -14, 20, 90], sleeveRfill: [-20, -14, 20, 90], handSpreadR: [-5, 114, 22, 156.5], armSkin: [-16, -16, 8, 30],
    legL: [-22, -10, 22, 226], thighL: [-22, -10, 22, 121.97], legR: [-22, -10, 22, 226], thighR: [-22, -10, 22, 121.97], kneeEdge: [-13, -9, 13, 9],
    shoeL: [-10.97, -2.46, 18.58, 48.59], shoeR: [-18.02, -2.46, 11.53, 48.59], panelLeft: [-66.27, -363.39, -18.81, -215.62],
    panelRight: [25.97, -337.87, 63.14, -214.27], cardiganBack: [-58.21, -349.96, 52.84, -216.96],
  };
  const REF = { roll: -0.1658, U: 62.95, F: 63.55, T: 103.9, toe: 0.216, foot: 52.7 };
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
  const rot = (x, y, a) => [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a)];
  const pw = (a, k) => { const f = clamp(k, 0, 1) * (a.length - 1), i = min(a.length - 2, Math.floor(f)); return lerp(a[i], a[i + 1], f - i); };
  const at1 = (X, Y, x) => { if (x <= X[0]) return Y[0]; for (let i = 1; i < X.length; i++) if (x <= X[i]) return lerp(Y[i - 1], Y[i], (x - X[i - 1]) / (X[i] - X[i - 1])); return Y[Y.length - 1]; };
  // picture `name` drawn through f(x, y) of its own frame
  const put = (L, name, f, nx, ny, o) => { const b = BOX[name], g = []; for (let j = 0; j <= ny; j++) { const y = lerp(b[1], b[3], j / ny), row = []; for (let i = 0; i <= nx; i++) row.push(f(lerp(b[0], b[2], i / nx), y)); g.push(row); } L.mesh(name, g, o); };

  // ---------------------------------------------------------------- physics
  // keeps a chain near its rest shape: displacement grows softly up to m, so nothing ever folds over
  const soft = (p, rest, m) => p.map((q, i) => { const k = i / (p.length - 1), M = m * k + 0.01, dx = q[0] - rest[i][0], dy = q[1] - rest[i][1], d = hypot(dx, dy) || 0.001, f = (M * Math.tanh(d / M)) / d; return [dx * f, dy * f]; });
  // displacement along a hanging thing as a smooth function of k = 0 (fixed end) .. 1 (tip)
  const sway = (L, c, rest, S, m) => { const d = L.refineLine(soft(c.update(rest, S), rest, m), 12); return (k) => { const f = clamp(k, 0, 1) * 12, i = min(11, Math.floor(f)); return [lerp(d[i][0], d[i + 1][0], f - i), lerp(d[i][1], d[i + 1][1], f - i)]; }; };

  // the same for ribbons: pushed up from below they swing aside instead of being squashed
  const flutter = (L, c, rest, S, m, lo = -1, hi = 1) => { const s = sway(L, c, rest, S, m); return (k) => { const d = s(k), M = m * max(k, 0.02); return [M * clamp(d[0] / M + (d[1] < 0 ? -d[1] / M * 0.35 : 0), lo, hi), d[1] * (d[1] < 0 ? 0.3 : 0.7)]; }; };

  // ---------------------------------------------------------------- frames
  // long hair hangs down although the head tilts: extra offset for points below the ears (y in head units)
  const GRAV = [2, 24, 0.9];
  function hangFrom(r) {
    const roll = r.q.roll + r.q.lean * 0.6, down = -(r.hang || 0), T = [[0, 0]], N = 16, end = 70; let x = 0, y = 0;
    for (let i = 1; i <= N; i++) { const s = GRAV[0] + (end - GRAV[0]) * (i - 0.5) / N, a = lerp(roll, down, GRAV[2] * ease((s - GRAV[0]) / GRAV[1])), h = (end - GRAV[0]) / N; x += (-sin(a) + sin(roll)) * h; y += (cos(a) - cos(roll)) * h; T.push([x, y]); }
    return (v) => { const f = clamp((v - GRAV[0]) / (end - GRAV[0]), 0, 0.9999) * N, i = Math.floor(f); return [lerp(T[i][0], T[i + 1][0], f - i), lerp(T[i][1], T[i + 1][1], f - i)]; };
  }
  // f(d, t): point at distance t along a limb and d across it, with a soft bend that never folds over on its inner side. L1, L2 = lengths in the picture
  function limb(A, B, C, L1, L2, h) {
    const l1 = hypot(B[0] - A[0], B[1] - A[1]) || 0.01, l2 = hypot(C[0] - B[0], C[1] - B[1]) || 0.01, a = [(B[0] - A[0]) / l1, (B[1] - A[1]) / l1], b = [(C[0] - B[0]) / l2, (C[1] - B[1]) / l2];
    const P = add(A, a, (L1 - h) / L1 * l1), Q = add(B, b, h / L2 * l2), a0 = atan2(a[1], a[0]), turn = atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);
    const f = (d, t) => {
      let p, T, k = 0;
      if (t <= L1 - h) { p = add(A, a, t < 0 ? t : t / L1 * l1); T = a; } else if (t >= L1 + h) { p = add(B, b, t > L1 + L2 ? l2 + t - L1 - L2 : (t - L1) / L2 * l2); T = b; }
      else { const u = (t - L1 + h) / (2 * h), v = 1 - u; p = [v * v * P[0] + 2 * u * v * B[0] + u * u * Q[0], v * v * P[1] + 2 * u * v * B[1] + u * u * Q[1]]; T = [cos(a0 + turn * u), sin(a0 + turn * u)]; k = turn / max(4, 2 * hypot(v * (B[0] - P[0]) + u * (Q[0] - B[0]), v * (B[1] - P[1]) + u * (Q[1] - B[1]))) * min(1, 5 * u * v); } // the cross sections turn evenly: a round elbow even when it is folded
      if (d * k < 0) { const R = 1 / abs(k); d = Math.sign(d) * R * Math.tanh(abs(d) / R); }
      return [p[0] + T[1] * d, p[1] - T[0] * d];
    };
    f.turn = turn; return f;
  }
  // Cloth round the hips. f(x, y) = where a point of the standing picture (body frame) goes. Follows the thighs, lies on the lap, spreads on the floor.
  class Cloth {
    constructor(L, o) { this.o = { m: 8, C: 9, R: 5, ...o }; const c = this.o; this.ch = Array.from({ length: c.C }, (_, i) => new L.Chain({ stiff: c.stiff || 0.13, tip: 0.5, damp: 0.86, seed: i * 0.21, wind: 0.6, lift: 0.08 })); }
    update(L, r) {
      const { C, R, m } = this.o, q = r.q, W = 24, Y0 = -299, Y1 = -222, P = r.pelvis, wst = r.body(0, Y0, 0), H = [r.legs.L.hip, r.legs.R.hip], K = [r.kneeV.L, r.kneeV.R], kn = r.kneelK, up = ease((min(q.LLf, q.RLf) - 0.45) / 0.6);
      const hy = (H[0][1] + H[1][1]) / 2, ky = (K[0][1] + K[1][1]) / 2, w0 = P[1] - 41; this.up = up; this.kn = kn;
      const S = (sx, k, rg) => { // follow the thighs
        const d = lerp(-41, 36, k), wR = (sx + 1) / 2, rx = lerp(W, 54, Math.pow(k, 0.8)), cz = sqrt(max(0, 1 - sx * sx)), a = rg.legAt('L', max(0, d)), b = rg.legAt('R', max(0, d)), M = [0, 1, 2].map((i) => lerp(a.p[i], b.p[i], wR)), N = [0, 1, 2].map((i) => lerp(a.n[i], b.n[i], wR)), dep = lerp(rx * 0.5, 14, clamp(-N[1], 0, 1)) * cz;
        return flat([M[0] + sx * (rx - 25) + N[0] * dep, M[1] + N[1] * dep + min(0, d), M[2] + N[2] * dep]);
      };
      if (!this.r0) { const D = r.D, q0 = { ...Live.REST, LLa: 0.055, RLa: 0.104 }; this.r0 = Live.solve(D, q0); }
      const grid = [];
      for (let c = 0; c < C; c++) {
        const sx = sin(lerp(-1, 1, c / (C - 1)) * PI / 2), cz = sqrt(max(0, 1 - sx * sx)), rest = [], ref = [];
        for (let j = 0; j < R; j++) {
          const k = j / (R - 1), a = S(sx, k, r), b = S(sx, k, this.r0), hw = lerp(W, 54, Math.pow(k, 0.8)), x0 = sx * hw, y0 = lerp(Y0, Y1, k); let p = [x0 + a[0] - b[0], y0 + a[1] - b[1]];
          if (up > 0.001) { // thighs raised: over the lap, hem across the thighs, always closed in the middle
            const hem = lerp(hy, ky, lerp(0.44, 0.58, kn)) + 3 * cz, side = hy + lerp(20, 31, kn), f = pw([w0, w0 + 15, w0 + 28, lerp(w0 + 28, hem, 0.52), hem], k), e = pw([w0, w0 + 14, w0 + 29, lerp(w0 + 29, side, 0.55), side], k);
            const X = pw([24, 38, 49, 56, lerp(60, 64, kn)], k); p = [lerp(p[0], P[0] + sx * X + (wst[0] - P[0]) * (1 - k), up), lerp(p[1], lerp(e, f, Math.pow(cz, 0.7)), up)];
          }
          p[0] += (wst[0] - P[0]) * (1 - k) * (1 - k) * (1 - up); p[1] += (wst[1] - (P[1] - 41)) * (1 - k) * (1 - k); rest.push(p); ref.push([x0, y0]);
        }
        const dd = soft(this.ch[c].update(rest, r.S), rest, m); grid.push(rest.map((p, j) => [p[0] + dd[j][0] - ref[j][0], p[1] + dd[j][1] * (dd[j][1] < 0 ? 0.45 : 1) - ref[j][1]]));
      }
      this.D = L.refine(grid[0].map((_, j) => grid.map((c) => c[j])), 12, 16); this.yaw = r.bodyYaw;
    }
    // slide: how far the picture turns with the body
    at(x, y, slide) {
      const k = clamp((y + 299) / 77, 0, 1.12), hw = lerp(24, 54, Math.pow(min(k, 1), 0.8)); let sx = clamp(x / hw, -1.2, 1.2);
      if (slide) { const u = clamp(sx, -1, 1), v = clamp(u + 0.46 * slide * sin(this.yaw) * (1 - u * u), -1, 1); x += (v - u) * hw; sx = v; }
      const c = clamp(Math.asin(clamp(sx, -1, 1)) / PI + 0.5, 0, 1) * 16, j = clamp(k, 0, 1) * 12, c0 = min(15, Math.floor(c)), j0 = min(11, Math.floor(j)), G = this.D, l = (i) => lerp(lerp(G[j0][c0][i], G[j0][c0 + 1][i], c - c0), lerp(G[j0 + 1][c0][i], G[j0 + 1][c0 + 1][i], c - c0), j - j0);
      return [x + l(0), y + l(1)];
    }
  }

  // ---------------------------------------------------------------- one function per part
  // hands: picture, width, wrist line, wrist centre. `spread` is the hand of the design picture and lies in the arm's frame
  const HAND = { relax: ['handFit', 15.7, 0.07, 0.486], open: ['handOpenFit', 29.5, 0.085, 0.509], fist: ['handFistFit', 16.6, 0.11, 0.422], point: ['handPointFit', 14.2, 0.05, 0.49], peace: ['handPeaceFit', 15.2, 0.05, 0.551], hold: ['handHoldFit', 20, 0.115, 0.386], spread: null };
  const FAR = [0.95, 0.92, 0.93], LID = [[-6.5, -5, -4.2, -3, -1.5, 0.2, 2, 3.8, 5.3, 6.6, 7.5, 10], [-1, -2, -3.4, -4.5, -5.3, -5.6, -5.4, -4.8, -4.1, -2.8, -0.8, -0.4]]; // upper lid, from the iris centre
  const PART = {
    // ------------------------------ head
    hairBack(r, L) { const H = r.head; put(L, 'hairBack', (x, y) => { const k = clamp((y - 5) / 55, 0, 1), u = clamp(x / 45, -1, 1), a = r.swL(k), b = r.swR(k); const top = ease((-y - 4) / 22); return add(add(H(r.wide(x) * (1 - 0.05 * top), y * (1 - 0.06 * top), lerp(-12, r.faceZ(x, y) * 0.85, top)), r.grav(y)), [lerp(a[0], b[0], (u + 1) / 2), lerp(a[1], b[1], (u + 1) / 2)], 0.8); }, 10, 12, { tint: [0.92, 0.86, 0.86] }); }, // its crown stays under the front hair however she nods
    pony(r, L) { const K = add(r.hairAt(34.55, -26.6, 4), r.headV(2.8, 0, -3)), a = (r.q.roll + r.q.lean * 0.6 - REF.roll) * 0.35 - r.hang * 0.75, rest = [0, 1, 2, 3, 4].map((i) => add(K, rot(8, i * 23, a))), s = sway(L, r.mem.pony, rest, r.S, 26); put(L, 'pony', (x, y) => add(add(K, rot(x, y, a)), s(y / 94)), 6, 16); },
    face(r, L) {
      const H = r.head, q = r.q, pf = clamp(r.prop.puff || 0, 0, 1), F = (x, y) => H(x + Math.sign(x) * 2.2 * pf * Math.exp(-(((y - 20) / 7) ** 2)) * ease((abs(x) - 8) / 10), y, r.faceZ(x, y));
      put(L, 'faceBase', F, 12, 12, { mask: 1 }); put(L, 'hairShade', (x, y) => r.hairAt(x, y, 4), 10, 9, { masked: 1 });
      const b = clamp((q.blush - 0.3) * 1.5, 0, 1); if (b > 0.01) for (const s of [-1, 1]) L.onFace(r, 'blushFit', s * 17 - 0.4, 15.4, 10.5, { h: 5.6, masked: 1, flip: s > 0, alpha: b });
      // mouth: the picture's own open smile, squeezed towards its upper edge
      const m = clamp(q.mouth, 0, 1), op = ease((m - 0.05) / 0.16), fm = clamp(-q.form * 1.6 + 0.1, 0, 1), sad = ease((fm - 0.38) / 0.24), wS = 1 - 0.42 * ease(fm * 2), wO = 1 + 0.6 * (1 - ease(fm * 2 - 1)), ky = m < 0.8 ? 0.34 + 0.66 * (m / 0.8) : 1 + (m - 0.8) * 0.7, kx = 0.9 + 0.1 * min(1, m / 0.8);
      if (op < 1) { L.onFace(r, 'mouthSmile', -0.4, 21, 8.8 * (1 + clamp(q.form, 0, 1) * 0.12) * (0.6 + 0.4 * wS), { alpha: (1 - op) * (1 - sad) }); L.onFace(r, 'mouthSad', -0.4, 21.2, 7.4, { alpha: (1 - op) * sad }); }
      if (op > 0) { put(L, 'mouthRef', (x, y) => r.face(-0.4 + (x + 0.4) * kx * wS, 18.9 + (y - 18.9) * ky), 6, 4, { alpha: op * (1 - sad) }); L.onFace(r, 'mouthO', -0.4, 19.4 + 3.1 * (0.35 + 0.65 * m), 4.9 * wO, { sy: (0.35 + 0.65 * m) / wO, alpha: op * sad }); }
    },
    hair(r, L) { put(L, 'hairFront', (x, y) => r.hairAt(x, y, 4), 16, 20); },
    // eyes cut from the design picture, one for each side: white, iris behind the lids, lashes; closed and laughing eyes from the sheet.
    // The upper lid slides down for a blink and the lower lid comes up for a laugh; the lash line keeps its thickness.
    eye(r, L, S) {
      const q = r.q, s = S === 'L' ? -1 : 1, cx = s < 0 ? -12.9 : 12.5, cy = s < 0 ? 6.4 : 5.6, low = cy + 4.5, sm = clamp(q.smileEye, 0, 1), e = clamp(s < 0 ? q.eyeL : q.eyeR, 0, 1.12), rs = ease(sm * 1.9), gz = clamp(q.lookY, -1, 1) * min(1, e), dn = max(1 - e, 0.4 * rs) + (gz > 0 ? 0.11 : 0.03) * gz * (1 - rs), /* the lid follows the gaze */ up = 0.6 * rs * min(1, e), op = max(0, 1 - dn - up), vis = ease((op - 0.03 - 0.3 * ease(sm * 4)) / 0.15), id = s < 0 ? 2 : 3;
      const F = (x, y) => {
        if (abs(dn) + up < 0.005) return r.face(x, y); const v = s * (x - cx), yl = cy + at1(LID[0], LID[1], v), h = low - yl, a = max(1, h + 0.5 - 3.4 * ((v - 1) / 7.5) ** 2) * dn, b = -h * up, t = clamp((y - yl - 0.9) / (h - 1.2), 0, 1);
        return r.face(x, t <= 0 ? y + a : t >= 1 ? y + b : lerp(yl + 0.9 + a, low - 0.3 + b, t));
      };
      if (vis > 0) {
        const wd = clamp(q.wide, 0, 1), k = 1 - wd * 0.12, lk = clamp(q.lookX, -1.2, 1.2) * s, ox = s * lk * (lk > 0 ? 1.9 : 0.5), oy = clamp(q.lookY, -1.2, 1.2) * 1.1 + (max(0, dn) - up) * 1.6;
        put(L, 'eyeWhite' + S, F, 10, 8, { alpha: vis }); put(L, 'eyeMask' + S, F, 10, 8, { mask: id, hidden: true }); put(L, 'iris' + S, (x, y) => r.face(cx + (x - cx) * k + ox, cy + (y - cy) * k + oy), 4, 4, { masked: id, alpha: vis }); put(L, 'eyeLash' + S, F, 12, 9, { alpha: vis }); const fo = vis * (1 - ease(dn * 1.7)); if (fo > 0.01) put(L, 'eyeFold' + S, (x, y) => r.face(x, y + dn * 2.4), 6, 3, { alpha: fo });
      }
      const shut = 1 - vis, hp = ease((sm - 0.08) / 0.14), a = min(1, shut * 1.5);
      if (shut > 0) { if (hp < 1) L.onFace(r, 'eyeClosed', s * 13.1 - 0.2, low - 1.8, 16.4, { a: s * 0.04, flip: s < 0, alpha: a * (1 - hp) }); if (hp > 0) L.onFace(r, 'eyeHappy', s * 13 - 0.2, cy + 0.6, 15.6, { a: s * 0.02, flip: s < 0, alpha: a * hp }); }
    },
    brow(r, L, S) { const q = r.q, s = S === 'L' ? -1 : 1, b = BOX['brow' + S], cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, a = -s * q.browForm * 0.24; put(L, 'brow' + S, (x, y) => { const p = rot(x - cx, y - cy, a); return r.face(cx + p[0] - s * q.browForm * 0.6, cy + p[1] - q.brow * 3, 1.5); }, 6, 2); },
    // one springy hair: the picture bends round its root
    ahoge(r, L) {
      const R = r.head(-0.24, -39, 12), roll = r.q.roll + r.q.lean * 0.6, rest = [R, r.head(-0.24, -54, 4), r.head(-0.24, -68, 0)], p = r.mem.aho.update(rest, r.S)[2], an = clamp(atan2(p[0] - R[0], R[1] - p[1]) - atan2(rest[2][0] - R[0], R[1] - rest[2][1]), -0.7, 0.7), w = cos(r.headYaw * 0.7);
      put(L, 'ahogeFit', (x, y) => add(R, rot(x * w, y, roll - REF.roll + an * min(1.6, hypot(x, y) / 22))), 8, 6);
    },
    ribbon(r, L) {
      const roll = r.q.roll + r.q.lean * 0.6, K = r.hairAt(34.55, -26.6, 4), H = (x, y) => add(K, r.headV(x, y, 1)), a0 = (roll - REF.roll) * 0.35 - r.hang * 0.75, a = a0 > 0 ? 0.12 * Math.tanh(a0 / 0.12) : a0, s = flutter(L, r.mem.rib, [0, 1, 2, 3].map((i) => add(K, rot(i * 3, i * 13, a))), r.S, 13, -0.3), j = s(1)[0] * 0.012; // the tail never blows across her face
      put(L, 'ribbonTail', (x, y) => add(add(K, rot(x, y, a)), s(y / 41)), 3, 8); put(L, 'ribbonLoops', (x, y) => { const p = rot(x, y, j * hypot(x, y) / 14); return H(p[0], p[1]); }, 6, 6);
    },
    // ------------------------------ body
    leg(r, L, S, o) {
      const l = r.legs[S], kn = r.kneelS[S], al = 1 - ease((kn - 0.84) / 0.14), n = o.fk, tint = FAR.map((x) => lerp(1, x, n)), f = r.legF[S], bent = ease((r.q[S + 'Lf'] - 0.7) / 0.5), A = r.ankV[S];
      if (al > 0.01) { // shin and shoe fold away behind the knee when she kneels down
        const s = S === 'L' ? -1 : 1, v = [l.toe[0] - l.ankle[0], l.toe[1] - l.ankle[1]], fold = clamp(l.kneel, 0, 1), ang = (atan2(v[1], v[0]) - PI / 2 + s * REF.toe) * 0.8 * (1 - fold), sy = lerp(clamp(hypot(v[0], v[1]) / REF.foot, 0.78, 1.28), clamp((3 - A[1]) / 48.6, 0.2, 1.28), fold); // on tiptoe until the knees touch the floor
        put(L, 'leg' + S, f, 6, 26, { tint, alpha: al, mask: 6 }); put(L, 'shoe' + S, (x, y) => add(A, rot(x, y * sy, ang)), 4, 6, { tint, alpha: al });
      }
      if (r.capV[S] > 0.01) put(L, 'thigh' + S, r.legF[S + 'k'], 6, 14, { tint, mask: 6, alpha: r.capV[S] });
      if (bent > 0.01) { const w = f(0, REF.T - 6); put(L, 'kneeEdge', (x, y) => [w[0] + x * 0.95, w[1] + 1 + y], 6, 4, { alpha: bent * 0.6 * (1 - ease(kn * 3)), tint }); }
    },
    skirt(r, L) { const c = r.mem.skirt; c.update(L, r); put(L, 'skirtShade', (x, y) => add(c.at(x, y, 1), [0, 6]), 16, 10, { masked: 6, alpha: 0.85 * c.up }); put(L, 'skirtFull', (x, y) => c.at(x, y, 1), 24, 14); },
    apron(r, L) { const c = r.mem.apron; c.update(L, r); put(L, 'apronCloth', (x, y) => c.at(x, y, 1), 18, 12); },
    apronBow(r, L) {
      const c = r.mem.apron, sh = r.B(19.7, -293, 9), hg = r.q.lean * 0.4 - r.hang * 0.7;
      for (const [n, i, x0, y0, y1] of [['apronTailA', 0, 18.4, -293, -270.8], ['apronTailB', 1, 22, -293, -268.8]]) { const K = add(sh, [x0 - 19.7, 0]), k0 = hg, up = c.up, rest = [0, 1, 2, 3].map((j) => add(K, rot(j * (i ? 3 : 0.4), j * 7.5 * (1 - 0.25 * up), k0))), s = flutter(L, r.mem.tails[i], rest, r.S, 9); put(L, n, (x, y) => { const k = (y - y0) / (y1 - y0), p = [x - 19.7, (y + 293) * (1 - 0.25 * up)]; return add(add(sh, rot(p[0], p[1], k0)), s(k)); }, 3, 7); }
      put(L, 'apronBow', (x, y) => r.B(x, y, 10), 4, 3);
    },
    torso(r, L) { put(L, 'blouse', r.chest, 10, 14); put(L, 'tieCollar', r.chest, 6, 6); },
    tie(r, L) { const K = r.chest(-0.45, -347), a = r.q.lean * 0.5 - r.hang * 0.5, s = sway(L, r.mem.tie, [0, 1, 2].map((i) => add(K, rot(0, i * 13, a))), r.S, 7); put(L, 'tieBow', (x, y) => add(r.chest(x, y), s((y + 348) / 26)), 8, 8); },
    // the cardigan: back, the front that stays on her shoulder, the front that slipped down with the sleeve
    cardiganBack(r, L) { const s = r.swBack, kn = r.kneelK; put(L, 'cardiganBack', (x, y) => { const p = r.rest(add(add(r.B(x, y, -2), r.pull.R, 0.8 * ease((x - 6) / 28) * (1 - ease((y + 342) / 62))), s((y + 300) / 84)), x, y), h = r.pelvis[1]; if (p[1] > h) p[1] = h + (p[1] - h) * (1 - 0.8 * kn); return p; }, 10, 12); },
    panels(r, L) {
      const da = r.pull.L, dr = r.pull.R;
      put(L, 'panelLeft', (x, y) => { const k = clamp((y + 362) / 145, 0, 1), o = ease((-24 - x) / 26), w = 0.4 * o * (1 - ease(k * 1.6)); return r.rest(add(add(r.B(x, y, 5 - 5 * o), da, w), r.swL2(k * k)), x, y); }, 6, 16);
      put(L, 'panelRight', (x, y) => { const k = clamp((y + 334) / 118, 0, 1), o = ease((x - 26) / 20), w = (1 - ease(k * 1.25)) * (0.55 + 0.45 * o); return r.rest(add(add(r.B(x, y, 5 - 5 * o), dr, w), r.swR2(k * k)), x, y); }, 6, 14);
    },
    armSkin(r, L) { const f = r.armF.R; put(L, 'armSkin', (d, t) => { const w = ease((t + 13) / 15), p = r.armRef('R', d, t); return L.lerpP(r.body(p[0], p[1], 0), f(d, t), w); }, 6, 12); },
    sleeveIn(r, L, S, alpha) { const s = S === 'L' ? 1 : -1, f = r.armF[S], k = ease((-s * f.turn - 0.8) / 0.7); put(L, 'sleeve' + S + 'in', (d, t) => PART.sleeveAt(r, L, S, d, t), 5, 17, { alpha }); if (k > 0.01) L.sprite('foldFit', f(s * 17, REF.U), 15 * k, 0, { alpha }); }, // cloth bunches up inside a folded elbow
    sleeveAt(r, L, S, d, t) { const p = r.armF[S](d, t), b = sin(PI * clamp((t - 52) / 74, 0, 1)), g = r.sag[S]; p[0] += g[0] * b; p[1] += g[1] * b; if (S === 'R' || t > 16) return p; const q = r.armRef('L', d, t), w = ease((t + 9) / 24); return L.lerpP(r.body(q[0], q[1], 2), p, w); },
    // hand first, the cuff over it. from > 0: only the part below the elbow, for arms in front of face and chest
    arm(r, L, S, alpha, from = 0) {
      if (alpha < 0.01) return; PART.hand(r, L, S, alpha); const n = 'sleeve' + S, b = BOX[n]; if (!from) { if (S === 'R' && r.away.R > 0.01) put(L, 'sleeveRfill', (d, t) => PART.sleeveAt(r, L, S, d, t), 5, 14, { alpha: alpha * r.away.R }); put(L, n, (d, t) => PART.sleeveAt(r, L, S, d, t), 8, 34, { alpha }); return; }
      const j0 = Math.round((from - b[1]) / (b[3] - b[1]) * 34), g = []; for (let j = j0; j <= 34; j++) { const row = []; for (let i = 0; i <= 8; i++) row.push(PART.sleeveAt(r, L, S, lerp(b[0], b[2], i / 8), lerp(b[1], b[3], j / 34))); g.push(row); } L.mesh(n, g, { alpha, uv: [0, j0 / 34, 1, 1] });
    },
    hand(r, L, S, alpha) {
      const W = r.I && r.I.still ? { spread: 1 } : r.handW[S], N = Object.keys(HAND).sort((x, y) => (W[x] || 0) - (W[y] || 0)), top = N[N.length - 1], f = r.armF[S];
      for (const n of N) { const w = W[n] || 0; if (w <= 0.01 && n !== top) continue; const al = alpha * (n === top ? 1 : min(1, w * 2)), h = HAND[n]; if (!h) { put(L, 'handSpread' + S, f, 5, 6, { alpha: al }); continue; } const e = f(0, 118), w1 = f(0, 126.5); L.sprite(h[0], w1, h[1], atan2(w1[1] - e[1], w1[0] - e[0]) - PI / 2, { ay: h[2], ax: S === 'L' ? 1 - h[3] : h[3], flip: S === 'L', alpha: al }); }
    },
  };
  // everything the parts share, once per frame
  function prepare(r, L) {
    const D = r.D, q = r.q, br = r.breath, m = r.mem, S = r.S, H0 = r.head, F0 = r.face, up = br * 1.1; r.hang = asin(clamp(S.gx / 9, -1, 1)); r.B = (x, y, z) => r.body(x, y - z * CAM, z); // body point that lies exactly on the picture when she stands
    r.head = (x, y, z) => { const p = H0(x, y, z); p[1] -= up; return p; }; r.face = (x, y, d) => { const p = F0(x, y, d); p[1] -= up; return p; };
    r.chest = (x, y) => { const u = clamp((-y - 305) / 35, 0, 1); return r.B(x * (1 + br * 0.012 * u), y - br * 1.1 * u, 12 * sqrt(max(0, 1 - (x / 34) ** 2))); };
    // knees: thighs stay parallel, so squatting and sitting keep her knees together
    r.kneeV = {}; r.ankV = {}; r.kneelS = {}; r.capV = {}; r.legF = {};
    for (const [k, s] of [['L', -1], ['R', 1]]) {
      const l = r.legs[k], a = q[k + 'La'], o = 0.5 * (a + hypot(a, 0.02)), kv = [l.knee[0] - s * D.thigh * sin(o) * cos(q.bodyYaw) * 0.95 + 0.95, l.knee[1]], kn = r.kneelS[k] = ease(l.kneel) * ease(1 - (-l.knee[1] - D.kneeR + 4) / 34), k0 = kv[1], x0 = kv[0]; kv[1] = lerp(kv[1], l.hip[1] + 25, kn); kv[0] = lerp(kv[0], l.hip[0] * 0.66 + r.pelvis[0] * 0.34, kn);
      const an = [l.ankle[0] + kv[0] - x0, l.ankle[1] + kv[1] - k0], dy = an[1] - kv[1] - 15; an[1] += (0.5 * (hypot(dy, 6) - dy)) * ease(l.kneel * 2); r.capV[k] = max(ease(kn * 5), ease((31 - an[1] + kv[1]) / 6)); /* seen from the front a folded shin never points upwards */ r.kneeV[k] = kv; r.ankV[k] = an; const v = [kv[0] - l.hip[0], kv[1] - l.hip[1]], n = hypot(v[0], v[1]) || 1; const lf = limb(l.hip, kv, an, REF.T, s < 0 ? 107.9 : 108.53, 20), slim = 0.5 * (1 - ease((hypot(an[0] - kv[0], an[1] - kv[1]) - 18) / 46)); r.legF[k] = slim < 0.002 ? lf : (d, t) => lf(d * (1 - slim * ease((t - 92) / 16) * (1 - ease((t - 178) / 20))), t); /* a foreshortened calf stays behind the knee */ const kf = limb(l.hip, kv, add(kv, v, 107 / n), REF.T, 107, 20); r.legF[k + 'k'] = (d, t) => kf(d * (1 + kn * 0.5 * ease(t / 100)), t);
    }
    r.kneelK = (r.kneelS.L + r.kneelS.R) / 2;
    // arms
    r.armF = {}; r.sag = {}; r.away = {}; const ax = { L: [-0.4179, 0.9084], R: [0.4179, 0.9084] };
    r.armRef = (k, d, t) => { const T = ax[k]; return [(k === 'L' ? -34.03 : 34.03) + T[0] * t + T[1] * d, -347.3 + T[1] * t - T[0] * d]; };
    for (const k of ['L', 'R']) { const a = r.arms[k], sh = [a.shoulder[0], a.shoulder[1] - br * 0.8]; r.armF[k] = limb(sh, add(a.elbow, [0, -br * 0.4]), a.wrist, REF.U, REF.F, 26); const f = r.armF[k], rest = [f(0, 60), f(0, 84), f(0, 106)], d = soft(m.sl[k === 'L' ? 0 : 1].update(rest, S), rest, 5)[2], flatness = abs(a.wrist[0] - a.elbow[0]) / D.foreArm; r.sag[k] = [d[0], d[1] + 2.2 * flatness]; const u = atan2(abs(a.elbow[0] - a.shoulder[0]), a.elbow[1] - a.shoulder[1]) - 0.43; r.away[k] = max(ease((abs(u) - 0.12) / 0.25), ease((abs(q[k + 'ea'] - q[k + 'a']) - 0.5) / 0.5), ease((abs(q[k + 'ef']) - 0.5) / 0.4)); } // away: how far the arm has left the pose of the picture
    const pull = (k, d, t) => { const a = r.armF[k](d, t), b = r.armRef(k, d, t), c = r.body(b[0], b[1], 0); return [a[0] - c[0], a[1] - c[1]]; }; r.pull = { L: pull('L', 9, 26), R: pull('R', -6, 12) }; // how far the sleeves drag the cardigan along
    r.headV = (x, y, z) => { const a = r.head(x, y, z), b = r.head(0, 0, 0); return [a[0] - b[0], a[1] - b[1]]; }; // direction in the head's frame
    // hair: three soft groups (left locks, right lock, fringe) on top of the hanging offset
    // a head is round: when it turns, the outline of the hair keeps its width while the middle moves
    const keep = 1 / cos(r.headYaw) - 1; r.wide = (x) => x * (1 + keep * ease((abs(x) - 13) / 19));
    r.grav = hangFrom(r); const base = (x, y, l) => add(r.head(r.wide(x), y, r.faceZ(x, min(y, 22)) * 0.85 + l + 1.8 * ease((17 - abs(x)) / 12) * ease((14 - y) / 10)), r.grav(y)); // hair lies on the head a little above the face; the middle of the fringe stands off most
    const grp = (c, x, y0, y1, mx) => sway(L, c, [0, 1, 2, 3].map((i) => base(x, lerp(y0, y1, i / 3), 2)), S, mx); r.swL = grp(m.hair[0], -33, 0, 58, 13); r.swR = grp(m.hair[1], 31, 6, 58, 12); r.swM = grp(m.hair[2], 0, -30, 6, 3.4);
    r.hairAt = (x, y, l) => { const p = base(x, y, l), sl = ease((-x - 14) / 9), sr = ease((x - 14) / 9), mid = (1 - ease((abs(x + 1) - 12) / 9)) * clamp((y + 26) / 34, 0, 1), a = r.swL(clamp(y / 58, 0, 1)), b = r.swR(clamp((y - 6) / 52, 0, 1)), c = r.swM(mid); return [p[0] + a[0] * sl + b[0] * sr + c[0] * mid, p[1] + a[1] * sl + b[1] * sr + c[1] * mid * 0.7]; };
    // cardigan hems swing; close to the seat or the floor the cloth lies down instead of going through it
    const hemAt = (x) => [0, 1, 2, 3].map((i) => r.body(x, lerp(-330, -218, i / 3), 0)); r.swL2 = sway(L, m.card[0], hemAt(-54), S, 13); r.swR2 = sway(L, m.card[1], hemAt(54), S, 13); r.swBack = sway(L, m.card[2], hemAt(0), S, 9);
    const low = max(clamp(q.sit, 0, 1), r.kneelK); r.rest = (p, x, y) => { if (low < 0.01 || p[1] < -14) return p; const e = p[1] + 14, y1 = -14 + 15 * Math.tanh(e / 15); return [p[0] + Math.sign(x) * (p[1] - y1) * 0.12 * low, lerp(p[1], y1, low)]; };
  }

  // ---------------------------------------------------------------- props and effects (amounts come from rig.prop, always continuous)
  const palm = (a, d = 13) => [a.wrist[0] + cos(a.ang) * d, a.wrist[1] + sin(a.ang) * d];
  const PROP = {
    // the tray lies on both palms; when she takes the cupcake it stays on her left (screen) hand
    tray(r, L) {
      const P = r.prop, k = ease(P.tray || 0), a = palm(r.arms.L), b = palm(r.arms.R), pk = ease(P.pick || 0), c = L.lerpP([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [a[0] + 20, a[1]], pk), o = 1 + 0.12 * (P.out || 0);
      const rot = lerp(atan2(b[1] - a[1], max(30, b[0] - a[0])) * 0.7, 0.03, pk); r.trayC = [c[0], c[1] - 1.5]; r.trayK = o; if (k > 0.01) L.sprite('tray', r.trayC, 78 * o * (0.6 + 0.4 * k), rot, { alpha: min(1, k * 1.3) });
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
      if (sw > 0.01) { const p = r.head(-27, -22, 14); ctx.globalAlpha = sw; ctx.translate(p[0], p[1] + sin(r.t * 3) * 1.5); ctx.scale(sw * 0.8, sw * 0.8); ctx.beginPath(); ctx.moveTo(0, -9); ctx.bezierCurveTo(2, -3, 5, 0, 4, 4); ctx.bezierCurveTo(3, 8, -3, 8, -4, 4); ctx.bezierCurveTo(-5, 0, -2, -3, 0, -9); L.ink(ctx, L.lin(ctx, 0, -9, 0, 7, ['#eefaff', '#a9dcf6']), '#6aa9cd', 0.9); }
      ctx.restore();
    },
  };

  // every motion starts and ends on the neutral smile without a jump
  for (const m of Object.values(motions)) { const f = m.pose; m.pose = (g, t, I, A) => { const n = g.mouth, k = m === motions.wake && t < 1.5 ? 1 : win(t, 0, m.dur, 0.35, 0.45); f(g, t, I, A); g.mouth = max(g.mouth, n * (1 - k)); }; }

  Live.register('mikan', {
    dims: DIM, height: 452, rest: DESIGN, pose, motions,
    init(m, L) {
      const n = (k, o) => Array.from({ length: k }, () => new L.Chain(o));
      m.skirt = new Cloth(L, { m: 8 }); m.apron = new Cloth(L, { m: 7, stiff: 0.1 }); m.hair = n(3, { stiff: 0.1, lift: 0.25, grav: 0.05 }); m.pony = new L.Chain({ stiff: 0.06, tip: 0.4, damp: 0.92, lift: 0.3, grav: 0.04 }); m.rib = new L.Chain({ stiff: 0.08, lift: 0.3, grav: 0.04 });
      m.aho = new L.Chain({ stiff: 0.13, tip: 0.6, damp: 0.93, lift: 0.4, grav: 0.05 }); m.tie = new L.Chain({ stiff: 0.1, damp: 0.88, lift: 0.3, grav: 0.04 }); m.tails = n(2, { stiff: 0.07, lift: 0.3, grav: 0.04 }); m.card = n(3, { stiff: 0.08, damp: 0.88, lift: 0.15, grav: 0.08 }); m.sl = n(2, { stiff: 0.14, damp: 0.86, lift: 0.3, grav: 0.1 });
    },
    draw(ctx, r, L) {
      prepare(r, L); const P = r.prop, by = r.q.bodyYaw, legs = ['L', 'R'].sort((a, b) => r.legs[a].z - r.legs[b].z), chin = r.head(0, 34, 20)[1], fr = {}, hi = {};
      for (const S of ['L', 'R']) { fr[S] = ease((r.arms[S].z - 4) / 10); hi[S] = fr[S] * ease((chin + 24 - r.armF[S](0, 140)[1]) / 9); } // hand in front of the chest / beside the face
      PROP.stars(r, L, false); PART.hairBack(r, L);
      PART.cardiganBack(r, L); for (const S of legs) { const o = r.legs[S === 'L' ? 'R' : 'L']; PART.leg(r, L, S, { fk: ease((abs(by) - 0.05) / 0.45) * ease((o.z - r.legs[S].z) / 50 + 0.5) }); }
      PART.armSkin(r, L); for (const S of ['L', 'R']) PART.sleeveIn(r, L, S, 1); PART.panels(r, L); PART.skirt(r, L); PART.apron(r, L); PART.torso(r, L); PART.apronBow(r, L); PART.tie(r, L);
      for (const S of ['L', 'R']) PART.arm(r, L, S, 1);
      PART.pony(r, L); PART.face(r, L); PART.hair(r, L); PART.ahoge(r, L); PART.ribbon(r, L); for (const S of ['L', 'R']) { PART.eye(r, L, S); PART.brow(r, L, S); }
      for (const S of ['L', 'R']) PART.arm(r, L, S, hi[S], 50);
      PROP.tray(r, L); PROP.cake(r, L); PART.arm(r, L, 'R', fr.R * ease(((P.pick || 0) - 0.3) / 0.35) * ease((P.cake || 0) * 2), 50);
      PROP.hearts(r, L); PROP.stars(r, L, true); PROP.effects(ctx, r, L);
      return { special: (P.tray || 0) > 0.5 ? r.trayC : r.head(0, -52, 0) };
    },
  });
})();
