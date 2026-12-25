// Renders a live model to PNG files so it can be looked at without starting the app.
//   npx electron tools/preview.js <model>                          sheet of every state and motion
//   npx electron tools/preview.js <model> --only idle,sit,wave     just these cells, larger
//   npx electron tools/preview.js <model> --face [--only a,b]      close-up of the head
//   npx electron tools/preview.js <model> --strip special          10 frames through one state or motion
//   npx electron tools/preview.js <model> --smooth                 plays every transition at 60 fps and reports jumps
//   npx electron tools/preview.js <model> --real --only idle,sit    exactly the size the app shows on a desktop (judge the art here)
//   add --bg dark for a dark background. Output: test-out/preview/<model>-*.png (paths are printed)
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const av = process.argv.slice(process.argv.findIndex((a) => /preview\.js$/.test(a)) + 1), opt = (n) => { const i = av.indexOf('--' + n); return i < 0 ? null : (av[i + 1] && !av[i + 1].startsWith('--') ? av[i + 1] : true); };
const id = String(av[0] || 'sample').replace(/[^a-z0-9_-]/gi, '');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'dmprev-')));
app.whenReady().then(async () => {
  let code = 0;
  const load = async () => {
    const w = new BrowserWindow({ show: false, width: 800, height: 600, webPreferences: { offscreen: false, backgroundThrottling: false } });
    w.webContents.on('console-message', (_e, l, m) => m.includes('Security Warning') || console.log('[page]', m));
    await w.loadFile(path.join(__dirname, 'preview.html'));
    await w.webContents.executeJavaScript((id === 'sample' ? '' : fs.readFileSync(path.join(__dirname, '..', 'renderer', 'live', 'sample.js'), 'utf8') + ';') + fs.readFileSync(path.join(__dirname, '..', 'renderer', 'live', id + '.js'), 'utf8') + '\n;0');
    const pd = path.join(__dirname, '..', 'characters', id, 'parts'), parts = {}; // painted layers
    if (fs.existsSync(pd)) for (const f of fs.readdirSync(pd)) if (/\.png$/i.test(f)) parts[path.parse(f).name] = 'data:image/png;base64,' + fs.readFileSync(path.join(pd, f)).toString('base64');
    await w.webContents.executeJavaScript(`(async (P) => { const I = {}; await Promise.all(Object.entries(P).map(([k, u]) => new Promise((ok, no) => { const i = new Image(); i.onload = () => { I[k] = i; ok(); }; i.onerror = () => no(new Error('bad image ' + k)); i.src = u; }))); if (Object.keys(I).length) Live.setTextures(${JSON.stringify(id)}, I); })(${JSON.stringify(parts)})`);
    return w;
  };
  try {
    const o = { id, only: opt('only'), face: !!opt('face'), strip: opt('strip'), smooth: !!opt('smooth'), real: !!opt('real'), dark: opt('bg') === 'dark' };
    if (o.smooth) { // three windows side by side: states, motions standing, motions sitting
      const R = await Promise.all([0, 1, 2].map(async (part) => (await load()).webContents.executeJavaScript(`(${smooth.toString()})(${JSON.stringify({ ...o, part })})`))), bad = R.reduce((n, r) => n + r.bad, 0);
      console.log(R.map((r) => r.text).join('\n')); console.log(bad ? `SMOOTHNESS FAILED (${bad})` : 'SMOOTHNESS PASSED'); app.exit(bad ? 1 : 0); return;
    }
    const w = await load(), r = await w.webContents.executeJavaScript(`(${page.toString()})(${JSON.stringify(o)})`);
    const dir = path.join(__dirname, '..', 'test-out', 'preview'); fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, `${id}-${o.strip ? 'strip-' + String(o.strip).replace(/[^a-z0-9_-]/gi, '') : (o.face ? 'face' : 'sheet') + (o.real ? '-real' : '') + (o.only ? '-' + String(o.only).split(',')[0].replace(/[^a-z0-9_-]/gi, '') : '') + (o.dark ? '-dark' : '')}.png`);
    fs.writeFileSync(f, Buffer.from(r.png.split(',')[1], 'base64')); console.log('wrote', f); console.log('cells', r.names.join(' ')); console.log('draw ms per frame (2x scale):', r.ms.toFixed(2)); if (r.problems.length) { console.log('PROBLEMS', r.problems.join('; ')); code = 1; }
  } catch (e) { console.log('ERROR', e.message || e); code = 1; }
  app.exit(code);
});
function page(o) {
  const model = Live.models[o.id], W = 420, H = 780, FEET = 560;
  const base = { st: 'idle', stT: 0, support: false, look: false, lookX: 0, lookY: 0, talk: 0, facing: 1, walkPhase: 0, blink: 0, dragAng: 0, dx: 0, dy: 0 };
  const S = {
    idle: { run: 2.2 }, talk: { run: 1.5, I: (t) => ({ talk: 0.85 }) }, blink: { run: 1, I: (t) => ({ blink: t > 0.8 ? 1 : 0 }) },
    design: { run: 1.2, I: () => ({ still: true }) }, look: { run: 3, I: (t) => ({ look: true, lookX: Math.sin(t * 2.1), lookY: Math.sin(t * 1.3) * 0.6 }) },
    turnL: { run: 1.5, I: () => ({ look: true, lookX: -1, lookY: 0 }) }, halfL: { run: 1.5, I: () => ({ look: true, lookX: -0.5, lookY: 0 }) }, halfR: { run: 1.5, I: () => ({ look: true, lookX: 0.5, lookY: 0 }) }, turnR: { run: 1.5, I: () => ({ look: true, lookX: 1, lookY: 0 }) }, lookup: { run: 1.5, I: () => ({ look: true, lookX: 0, lookY: -1 }) }, lookdown: { run: 1.5, I: () => ({ look: true, lookX: 0, lookY: 1 }) },
    lookleft: { run: 1.5, I: () => ({ look: true, lookX: -1, lookY: -0.4 }) }, lookright: { run: 1.5, I: () => ({ look: true, lookX: 1, lookY: 0.5 }) },
    wave: { run: 0.8, I: (t) => ({ st: 'wave', stT: t }) }, pat: { run: 1.2, I: (t) => ({ st: 'pat', stT: t }) },
    walkR: { run: 1.55, I: (t) => ({ st: 'walk', walkPhase: t * 9, dx: 1, facing: 1 }) }, walkL: { run: 1.2, I: (t) => ({ st: 'walk', walkPhase: t * 9, dx: -1, facing: -1 }) },
    sit: { run: 2, I: () => ({ support: true }) }, sitwave: { run: 0.9, I: (t) => ({ support: true, st: 'wave', stT: t }) }, sleep: { run: 3.5, I: (t) => ({ st: 'sleep', stT: t }) }, sitsleep: { run: 3.5, I: (t) => ({ st: 'sleep', stT: t, support: true }) },
    drag: { run: 1.2, I: (t) => ({ st: 'drag', dragAng: 0.3, dx: -6 }) }, fallLow: { run: 0.3, I: (t) => ({ st: 'fall', dy: 6 }) }, fallHigh: { run: 0.7, I: (t) => ({ st: 'fall', high: true, dy: 14 }) },
  };
  for (const n of Object.keys(model.motions || {})) S['m:' + n] = { run: model.motions[n].dur * 0.5, motion: n };
  let names = o.strip ? Array(10).fill(o.strip) : o.only ? String(o.only).split(',') : Object.keys(S);
  names = names.map((n) => (S[n] ? n : 'm:' + n)); const bad = names.filter((n) => !S[n]); if (bad.length) throw new Error('unknown cell ' + bad + '. Known: ' + Object.keys(S).join(' '));
  const Z = o.real ? 1 : o.face ? 3.2 : o.only || names.length <= 6 ? 1.5 : o.strip ? 0.8 : 0.75, cw = o.face ? 460 : Math.round(W * Z), ch = o.face ? 460 : Math.round(H * Z), cols = o.face ? Math.min(4, names.length) : o.strip ? 5 : Math.min(names.length, o.only ? 4 : 7);
  const c = document.getElementById('c'); c.width = cw * cols; c.height = ch * Math.ceil(names.length / cols); const x = c.getContext('2d'); x.fillStyle = o.dark ? '#22262e' : '#e9edf2'; x.fillRect(0, 0, c.width, c.height);
  const problems = []; let ms = 0, nf = 0; const tmp = document.createElement('canvas'); tmp.width = W * 2; tmp.height = H * 2; const tx = tmp.getContext('2d', { willReadFrequently: true });
  names.forEach((n, i) => {
    const s = S[n], A = new Live.Actor(o.id); let t = 0; const full = s.motion ? model.motions[s.motion].dur : /idle|sit|sleep/.test(n) ? 4 : n === 'look' ? 3 : 1.8, end = o.strip ? (i + 0.5) / names.length * full : s.run;
    for (let k = 0; k < 60; k++) A.update(1 / 60, { ...base, support: n.startsWith('sit') });
    if (s.motion) A.play(s.motion);
    let I = base; const orig = [x.save];
    while (t < end) { t += 1 / 60; I = { ...base, stT: t, ...(s.I ? s.I(t) : {}) }; A.update(1 / 60, I); if (t < end - 1 / 60) { tx.save(); tx.setTransform(2, 0, 0, 2, W, FEET * 2); if (nf % 4 === 0) tx.clearRect(-W, -FEET * 2, W * 2, H * 2); const t0 = performance.now(); A.draw(tx); ms += performance.now() - t0; nf++; tx.restore(); } }
    if (A.bad) problems.push(n + ': parameter became NaN: ' + A.bad);
    // clipped by the app window?
    tx.setTransform(1, 0, 0, 1, 0, 0); tx.clearRect(0, 0, W * 2, H * 2); const put = (g) => A.draw(g);
    tx.save(); tx.setTransform(2, 0, 0, 2, W, FEET * 2); put(tx); tx.restore();
    const d = tx.getImageData(0, 0, W * 2, H * 2).data; let edge = 0; for (let y = 0; y < H * 2; y += 2) if (d[(y * W * 2) * 4 + 3] > 40 || d[(y * W * 2 + W * 2 - 1) * 4 + 3] > 40) edge++; for (let q = 0; q < W * 2; q += 2) if (d[((H * 2 - 1) * W * 2 + q) * 4 + 3] > 40 || d[q * 4 + 3] > 40) edge++;
    if (edge) problems.push(n + ': drawing is cut off by the window edge');
    const ox = (i % cols) * cw, oy = Math.floor(i / cols) * ch; x.save(); x.beginPath(); x.rect(ox, oy, cw, ch); x.clip();
    if (o.face) { const a = A.anchors.head; x.translate(ox + cw / 2, oy + ch / 2 + 10); x.scale(Z, Z); x.translate(-a[0], -a[1]); put(x); } else {
      x.strokeStyle = '#b6bfca'; x.lineWidth = 1; x.beginPath(); x.moveTo(ox, oy + FEET * Z); x.lineTo(ox + cw, oy + FEET * Z); x.stroke(); x.strokeRect(ox, oy, cw, ch); x.translate(ox + cw / 2, oy + FEET * Z); x.scale(Z, Z); put(x); }
    x.restore(); x.fillStyle = '#7a8594'; x.font = '14px sans-serif'; x.fillText(n + (o.strip ? ' ' + end.toFixed(2) + 's' : ''), ox + 8, oy + 18);
  });
  return { png: c.toDataURL('image/png'), names, ms: ms / Math.max(1, nf), problems };
}

// Plays state changes in sequence and measures, frame by frame, how far joints move and how much of the picture changes.
function smooth(o) {
  const model = Live.models[o.id], M = model.motions || {}, A = new Live.Actor(o.id), W = 140, H = 260, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true });
  const base = { st: 'idle', stT: 0, support: false, look: false, lookX: 0, lookY: 0, talk: 0, facing: 1, walkPhase: 0, blink: 0, dragAng: 0, dx: 0, dy: 0 };
  const states = [['idle', 1], ['look around', 5, { look: true, turn: 1 }], ['pointer far left', 1.2, { look: true, lookX: -1, lookY: -0.5 }], ['pointer far right', 1.2, { look: true, lookX: 1, lookY: 0.5 }], ['pointer still', 1], ['walk R', 1.3, { st: 'walk', facing: 1, dx: 1 }], ['walk L', 1.3, { st: 'walk', facing: -1, dx: -1 }], ['idle', 0.8], ['drag', 1.4, { st: 'drag', swing: 1 }], ['fall low', 0.25, { st: 'fall', dy: 6 }], ['dropLow', 1.4, { motion: 'dropLow', st: 'land' }], ['idle', 0.6], ['drag', 0.8, { st: 'drag', swing: 1 }], ['fall high', 0.6, { st: 'fall', high: true, dy: 14 }], ['dropHigh', 3, { motion: 'dropHigh', st: 'land', high: true }], ['idle', 0.6],
    ['sleep', 3.5, { st: 'sleep' }], ['wake', 3.2, { st: 'wake', motion: 'wake' }], ['pat', 1.4, { st: 'pat' }], ['idle', 0.5], ['sit', 1.5, { support: true }], ['sit pat', 1, { support: true, st: 'pat' }], ['sit sleep', 3, { support: true, st: 'sleep' }], ['sit wake', 3, { support: true, st: 'wake', motion: 'wake' }], ['drag', 0.8, { st: 'drag', swing: 1 }], ['fall low', 0.25, { st: 'fall', dy: 6 }], ['sit drop', 1.2, { support: true, st: 'land', motion: 'dropLow' }], ['idle', 0.6]];
  const own = Object.keys(M).filter((n) => !['wake', 'dropLow', 'dropHigh'].includes(n));
  const seq = [states, [['idle', 1], ...own.map((n) => ['m:' + n, M[n].dur + 0.5, { st: 'act', motion: n }])], [['sit', 1.5, { support: true }], ...own.map((n) => ['sit m:' + n, M[n].dur + 0.4, { st: 'act', motion: n, support: true }])]][o.part];
  seq.push(['idle', 1]);
  let prev = null, pv = null, pp = null, bad = 0, wp = 0, t = 0; const rows = [], pix = [];
  let last = ''; for (const [nm, dur, extra] of seq) {
    const name = nm === 'idle' && last ? 'idle < ' + last : nm; last = nm;
    const e = extra || {}; if (e.motion && !A.play(e.motion)) { rows.push(name + ': MISSING motion ' + e.motion); bad++; }
    let mj = 0, mja = 0, who = '', at = 0, mp = 0, mpAt = 0;
    for (let k = 0; k < Math.round(dur * 60); k++) {
      const T = k / 60; t += 1 / 60; if (e.st === 'walk') wp += 9 / 60;
      A.update(1 / 60, { ...base, ...e, stT: T, walkPhase: wp, dragAng: e.swing ? 0.35 * Math.sin(T * 5) : 0, ...(e.turn ? { lookX: Math.sin(T * 2.5), lookY: Math.sin(T * 1.6) * 0.8 } : {}), blink: Math.floor(t * 60) % 170 < 8 ? 1 : 0 });
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); x.setTransform(1 / 3, 0, 0, 1 / 3, W / 2, 560 / 3); A.draw(x);
      const r = A.anchors.rig, J = { head: r.headC, wristL: r.arms.L.wrist, wristR: r.arms.R.wrist, elbowL: r.arms.L.elbow, elbowR: r.arms.R.elbow, kneeL: r.legs.L.knee, kneeR: r.legs.R.knee, footL: r.legs.L.ankle, footR: r.legs.R.ankle, hip: r.pelvis }, V = {};
      if (prev) for (const n in J) { V[n] = [J[n][0] - prev[n][0], J[n][1] - prev[n][1]]; const sp = Math.hypot(...V[n]); if (pv && pv[n]) { const ac = Math.hypot(V[n][0] - pv[n][0], V[n][1] - pv[n][1]); if (ac > mja) { mja = ac; who = n; at = T; } } mj = Math.max(mj, sp); }
      const d = x.getImageData(0, 0, W, H).data; let df = 0; if (pp) for (let i = 0; i < d.length; i += 4) df += (Math.abs(d[i] * d[i + 3] - pp[i] * pp[i + 3]) + Math.abs(d[i + 1] * d[i + 3] - pp[i + 1] * pp[i + 3]) + Math.abs(d[i + 2] * d[i + 3] - pp[i + 2] * pp[i + 3])) / 195075;
      pix.push(df); pp = d; const n = pix.length, spike = n > 3 ? pix[n - 2] - Math.max(pix[n - 3], pix[n - 1]) : 0; /* one frame that changes far more than its neighbours = a pop */ if (spike > mp) { mp = spike; mpAt = T; }
      prev = J; pv = V;
    }
    const flag = mja > 5 || mj > 30 || mp > 45; if (flag) bad++;
    rows.push(`${flag ? 'JUMP ' : 'ok   '}${name.padEnd(20)} fastest joint ${mj.toFixed(1)} px/frame, sharpest change ${mja.toFixed(1)} px (${who} at ${at.toFixed(2)}s), picture spike ${mp.toFixed(0)}${mp > 45 ? ' at ' + mpAt.toFixed(2) + 's' : ''}`);
  }
  if (A.bad) { bad++; rows.push('parameter became NaN: ' + A.bad); }
  return { text: rows.join('\n'), bad };
}
