// Desktop Mate - main process: window, tray, menus, character loading.
const { app, BrowserWindow, ipcMain, screen, Menu, Tray, nativeImage, shell } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const SELFTEST = process.argv.includes('--selftest');
const PART = (process.argv.find(a => a.startsWith('--part=')) || '').slice(7); // self-test part: core, sprites, bones or a live character id
if (SELFTEST) app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'dmtest-')));
const BASE_W = 420, BASE_H = 780, FEET = 560;
const CHAR_DIR = path.join(__dirname, 'characters');
const SETTINGS_FILE = path.join(__dirname, 'settings.json');
const TEST_OUT = path.join(__dirname, 'test-out', PART || '.');

const DEFAULTS = { character: 'lumi', scale: 1, voice: true, sounds: true, walk: true, perch: true, lang: 'zh', rim: true };
let settings = { ...DEFAULTS };
if (!SELFTEST) {
  try { settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) }; } catch (_) {}
}
function saveSettings() {
  if (SELFTEST) return;
  try { fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2)); } catch (_) {}
}

let win = null, tray = null, dragTimer = null, cursorTimer = null;

// ---------- characters ----------
const IMG_EXT = { '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const SND_EXT = ['.wav', '.mp3', '.ogg', '.m4a'];
const SPRITE_STATES = ['idle', 'blink', 'talk', 'happy', 'sleep', 'drag', 'walk', 'sit'];
const EVENTS = ['greet', 'click', 'idle', 'drag', 'drop', 'sleep', 'wake', 'spell', 'late', 'morning', 'afternoon', 'evening', 'pat', 'walk', 'sit', 'droplow', 'drophigh', 'special', 'alarm'];

function safeJoin(dir, file) {
  const p = path.resolve(dir, String(file));
  return p.startsWith(path.resolve(dir) + path.sep) ? p : null;
}

function listCharacters() {
  let out = [];
  try {
    for (const d of fs.readdirSync(CHAR_DIR, { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      if (d.name.startsWith('_') || fs.existsSync(path.join(CHAR_DIR, d.name, '.wip'))) continue; // a .wip file hides a character that is still being built
      let name = d.name;
      try { name = JSON.parse(fs.readFileSync(path.join(CHAR_DIR, d.name, 'character.json'), 'utf8')).name || d.name; } catch (_) {}
      out.push({ id: d.name, name });
    }
  } catch (_) {}
  return out;
}

function loadCharacter(id) {
  const dir = safeJoin(CHAR_DIR, id);
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(path.join(dir, 'character.json'), 'utf8')); } catch (_) {}
  const files = (() => { try { return fs.readdirSync(dir); } catch (_) { return []; } })();
  const ch = {
    id, name: cfg.name || id, type: ['builtin', 'live'].includes(cfg.type) ? cfg.type : 'sprites', model: cfg.model || id,
    lines: cfg.lines || {}, voice: cfg.voice || {}, sprites: {}, sounds: {},
    spriteScale: cfg.spriteScale || {}, anchor: cfg.anchor || {}, height: Number(cfg.height) || 285,
  };
  // a live character: a model in renderer/live plus painted layers in parts/ and its voice script in lines.json
  if (ch.type === 'live') {
    ch.height = Number(cfg.height) || 440; ch.parts = {}; ch.fall = cfg.fall || null; ch.walkSpeed = cfg.walkSpeed || null;
    try { ch.script = JSON.parse(fs.readFileSync(path.join(dir, 'lines.json'), 'utf8')); } catch (e) { ch.script = []; console.log('lines.json could not be read:', e.message); }
    try { for (const f of fs.readdirSync(path.join(dir, 'parts'))) if (/\.png$/i.test(f)) ch.parts[path.parse(f).name] = 'data:image/png;base64,' + fs.readFileSync(path.join(dir, 'parts', f)).toString('base64'); } catch (_) {}
    ch.clips = {}; // line id -> sound file
    try { for (const f of fs.readdirSync(path.join(dir, 'sounds'))) if (SND_EXT.includes(path.extname(f).toLowerCase())) ch.clips[path.parse(f).name.toLowerCase()] = f; } catch (_) {}
    return ch;
  }
  // a rig.json makes it a bone-animated character built from layers in parts/
  if (ch.type === 'sprites' && fs.existsSync(path.join(dir, 'rig.json'))) {
    try {
      const rig = JSON.parse(fs.readFileSync(path.join(dir, 'rig.json'), 'utf8'));
      const parts = [];
      for (const p of rig.parts || []) {
        const fp = safeJoin(path.join(dir, 'parts'), p.image), mime = IMG_EXT[path.extname(String(p.image)).toLowerCase()];
        if (!fp || !mime || !fs.existsSync(fp)) continue;
        parts.push({ ...p, src: `data:${mime};base64,${fs.readFileSync(fp).toString('base64')}` });
      }
      if (parts.length && Array.isArray(rig.canvas)) { ch.type = 'rig'; ch.rig = { ...rig, parts }; }
    } catch (e) { console.log('rig.json could not be read:', e.message); }
  }
  if (ch.type === 'sprites') {
    for (const st of SPRITE_STATES) {
      let file = cfg.sprites && cfg.sprites[st];
      if (!file) file = files.find(f => path.parse(f).name.toLowerCase() === st && IMG_EXT[path.extname(f).toLowerCase()]);
      if (!file) continue;
      const p = safeJoin(dir, file);
      const mime = IMG_EXT[path.extname(file).toLowerCase()];
      if (!p || !mime || !fs.existsSync(p)) continue;
      ch.sprites[st] = `data:${mime};base64,${fs.readFileSync(p).toString('base64')}`;
    }
  }
  // sounds: sounds/<event>*.wav etc, plus optional captions in character.json "captions": {"click1.wav": "Hi!"}
  let sfiles = [];
  try { sfiles = fs.readdirSync(path.join(dir, 'sounds')); } catch (_) {}
  for (const ev of EVENTS) {
    const list = sfiles.filter(f => f.toLowerCase().startsWith(ev) && SND_EXT.includes(path.extname(f).toLowerCase()));
    if (list.length) ch.sounds[ev] = list.map(f => ({ file: f, text: (cfg.captions && cfg.captions[f]) || '' }));
  }
  return ch;
}

// ---------- window ----------
function winSize() { return { width: Math.round(BASE_W * settings.scale), height: Math.round(BASE_H * settings.scale) }; }

function envInfo() {
  const b = win.getBounds();
  const center = { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) };
  const wa = screen.getDisplayNearestPoint(center).workArea;
  return { x: b.x, y: b.y, w: b.width, h: b.height, wa };
}

function setPos(x, y) {
  if (!win || win.isDestroyed()) return;
  const s = winSize();
  win.setBounds({ x: Math.round(x), y: Math.round(y), width: s.width, height: s.height });
}

function send(channel, data) { if (win && !win.isDestroyed()) win.webContents.send(channel, data); }

function createWindow() {
  const s = winSize();
  const wa = screen.getPrimaryDisplay().workArea;
  win = new BrowserWindow({
    width: s.width, height: s.height,
    x: wa.x + wa.width - s.width - 80,
    y: Math.round(wa.y + wa.height - FEET * settings.scale - 260),
    transparent: true, frame: false, resizable: false, maximizable: false, minimizable: false,
    skipTaskbar: true, hasShadow: false, alwaysOnTop: true, focusable: true, show: false,
    backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => { win.showInactive(); startHelper(); });
  win.webContents.on('console-message', (_e, level, message) => { if (SELFTEST || level >= 2) console.log('[renderer]', message); });
  win.on('closed', () => { win = null; });

  cursorTimer = setInterval(() => {
    if (!win || win.isDestroyed()) return;
    const c = screen.getCursorScreenPoint(), b = win.getBounds();
    send('cursor', { x: c.x - b.x, y: c.y - b.y });
  }, 60);
  screen.on('display-metrics-changed', () => { if (win) send('env', envInfo()); });
}

// ---------- other windows (so the character can sit on them) ----------
let helper = null, helperInfo = { lines: 0, windows: 0, platforms: 0 }, lastPlatforms = [];
function computePlatforms(wins) {
  // wins are in z-order, topmost first; keep the parts of each top edge that no higher window covers
  const out = [];
  wins.forEach((w, i) => {
    let segs = [[w.x, w.x + w.width]];
    for (let j = 0; j < i && segs.length; j++) {
      const o = wins[j];
      if (o.y > w.y || o.y + o.height <= w.y) continue;
      const a = o.x, b = o.x + o.width, next = [];
      for (const [s, e] of segs) {
        if (b <= s || a >= e) { next.push([s, e]); continue; }
        if (a > s) next.push([s, a]);
        if (b < e) next.push([b, e]);
      }
      segs = next;
    }
    for (const [s, e] of segs) if (e - s >= 90) out.push({ id: w.id, wx: w.x, x1: s, x2: e, y: w.y });
  });
  return out;
}
function startHelper() {
  if (process.platform !== 'win32' || helper) return;
  try {
    helper = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'windows.ps1'), String(process.pid)], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (_) { helper = null; return; }
  let buf = '';
  helper.stdout.on('data', (d) => {
    buf += d.toString();
    const lines = buf.split(/\r?\n/); buf = lines.pop();
    const line = lines.filter(l => l.startsWith('W:')).pop();
    if (line === undefined) return;
    const wins = line.slice(2).split(';').filter(Boolean).map((r) => {
      const [id, x, y, w, h] = r.split(',').map(Number);
      const d = screen.screenToDipRect(null, { x, y, width: w, height: h });
      return { id, x: d.x, y: d.y, width: d.width, height: d.height };
    });
    lastPlatforms = computePlatforms(wins);
    helperInfo = { lines: helperInfo.lines + 1, windows: wins.length, platforms: lastPlatforms.length };
    if (!SELFTEST) send('platforms', settings.perch ? lastPlatforms : []);
  });
  helper.on('exit', () => { helper = null; });
}

// ---------- timer ----------
let alarmTimer = null, alarmAt = 0;
function setAlarm(min) { clearTimeout(alarmTimer); alarmTimer = null; alarmAt = 0; if (!min) return; alarmAt = Date.now() + min * 60000; alarmTimer = setTimeout(() => { alarmTimer = null; alarmAt = 0; send('action', 'alarm'); }, min * 60000); }

// ---------- menu ----------
function buildMenu() {
  const chars = listCharacters();
  const set = (k, v) => { settings[k] = v; saveSettings(); send('settings', settings); };
  return Menu.buildFromTemplate([
    { label: 'Say something', click: () => send('action', 'say') },
    { label: 'Special action', click: () => send('action', 'spell') },
    { label: 'Take a nap', click: () => send('action', 'nap') },
    { type: 'separator' },
    { label: 'Character', submenu: chars.map(c => ({ label: c.name, type: 'radio', checked: c.id === settings.character, click: () => switchCharacter(c.id) })) },
    { label: 'Subtitles', submenu: [['中文', 'zh'], ['日本語', 'ja'], ['English', 'en']].map(([label, v]) => ({ label, type: 'radio', checked: settings.lang === v, click: () => set('lang', v) })) },
    { label: alarmAt ? `Timer (${Math.max(1, Math.round((alarmAt - Date.now()) / 60000))} min left)` : 'Timer', submenu: [...[5, 15, 25, 45, 60].map((m) => ({ label: `${m} minutes`, click: () => setAlarm(m) })), { type: 'separator' }, { label: 'Cancel timer', enabled: !!alarmAt, click: () => setAlarm(0) }] },
    { label: 'Size', submenu: [['Small', 0.7], ['Medium', 1], ['Large', 1.35]].map(([label, sc]) => ({ label, type: 'radio', checked: settings.scale === sc, click: () => setScale(sc) })) },
    { label: 'Sit on windows', type: 'checkbox', checked: settings.perch, click: (m) => { set('perch', m.checked); send('platforms', m.checked ? lastPlatforms : []); } },
    { label: 'Light outline (for dark desktops)', type: 'checkbox', checked: settings.rim !== false, click: (m) => set('rim', m.checked) },
    { label: 'Walk around', type: 'checkbox', checked: settings.walk, click: (m) => set('walk', m.checked) },
    { label: 'Voice', type: 'checkbox', checked: settings.voice, click: (m) => set('voice', m.checked) },
    { label: 'Sound effects', type: 'checkbox', checked: settings.sounds, click: (m) => set('sounds', m.checked) },
    { type: 'separator' },
    { label: 'Joint editor (bone characters)…', click: () => openEditor() },
    { label: 'Open characters folder', click: () => shell.openPath(CHAR_DIR) },
    { label: 'Quit', click: () => app.quit() },
  ]);
}

function switchCharacter(id) {
  if (!listCharacters().some(c => c.id === id)) return false;
  settings.character = id; saveSettings();
  send('character', loadCharacter(id));
  return true;
}

function setScale(sc) {
  const b = win.getBounds(), old = settings.scale;
  const feetX = b.x + (BASE_W * old) / 2, feetY = b.y + FEET * old;
  settings.scale = sc; saveSettings();
  setPos(feetX - (BASE_W * sc) / 2, feetY - FEET * sc);
  send('settings', settings);
  send('env', envInfo());
}

// ---------- ipc ----------
ipcMain.handle('init', () => {
  if (!listCharacters().some(c => c.id === settings.character)) settings.character = (listCharacters()[0] || { id: 'lumi' }).id;
  return { settings, env: envInfo(), character: loadCharacter(settings.character), selftest: SELFTEST, part: PART, liveIds: listCharacters().map(c => c.id).filter(id => { try { return JSON.parse(fs.readFileSync(path.join(CHAR_DIR, id, 'character.json'), 'utf8')).type === 'live'; } catch (_) { return false; } }) };
});
ipcMain.on('set-pos', (_e, p) => { if (!dragTimer) setPos(p.x, p.y); });
ipcMain.on('set-ignore', (_e, ignore) => { if (win) win.setIgnoreMouseEvents(!!ignore, { forward: true }); });
ipcMain.on('drag-start', () => {
  if (!win || dragTimer) return;
  const c = screen.getCursorScreenPoint(), b = win.getBounds();
  const off = { x: c.x - b.x, y: c.y - b.y };
  dragTimer = setInterval(() => {
    const p = screen.getCursorScreenPoint();
    const s = winSize();
    win.setBounds({ x: p.x - off.x, y: p.y - off.y, width: s.width, height: s.height });
  }, 8);
});
ipcMain.handle('drag-end', () => { clearInterval(dragTimer); dragTimer = null; return envInfo(); });
ipcMain.on('context-menu', () => { if (win) buildMenu().popup({ window: win }); });
ipcMain.on('tray-icon', (_e, dataUrl) => {
  if (tray || SELFTEST) return;
  try {
    tray = new Tray(nativeImage.createFromDataURL(dataUrl));
    tray.setToolTip('Desktop Mate');
    tray.on('click', () => tray.popUpContextMenu(buildMenu()));
    tray.on('right-click', () => tray.popUpContextMenu(buildMenu()));
  } catch (e) { console.log('tray failed', e.message); }
});
ipcMain.handle('read-sound', (_e, file) => {
  const dir = safeJoin(CHAR_DIR, settings.character);
  const p = dir && safeJoin(path.join(dir, 'sounds'), file);
  if (!p || !fs.existsSync(p)) return null;
  return fs.readFileSync(p);
});

// ---------- joint editor ----------
let editorWin = null;
function openEditor() {
  if (editorWin && !editorWin.isDestroyed()) { editorWin.focus(); return editorWin; }
  editorWin = new BrowserWindow({ width: 1180, height: 820, title: 'Joint editor', autoHideMenuBar: true, show: !SELFTEST,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false } });
  editorWin.loadFile(path.join(__dirname, 'renderer', 'editor.html'));
  editorWin.on('closed', () => { editorWin = null; });
  return editorWin;
}
const partsDir = (id) => { const d = safeJoin(CHAR_DIR, id); return d && path.join(d, 'parts'); };
ipcMain.handle('rig-chars', () => listCharacters().filter(c => { try { return fs.statSync(partsDir(c.id)).isDirectory(); } catch (_) { return false; } }));
ipcMain.handle('rig-load', (_e, id) => {
  const dir = partsDir(id); if (!dir) return { images: [], rig: null };
  const images = fs.readdirSync(dir).filter(f => IMG_EXT[path.extname(f).toLowerCase()]).map(f => ({
    file: f, name: path.parse(f).name.toLowerCase(), src: `data:${IMG_EXT[path.extname(f).toLowerCase()]};base64,${fs.readFileSync(path.join(dir, f)).toString('base64')}` }));
  let rig = null; try { rig = JSON.parse(fs.readFileSync(path.join(safeJoin(CHAR_DIR, id), 'rig.json'), 'utf8')); } catch (_) {}
  return { images, rig };
});
ipcMain.handle('rig-save', (_e, id, rig) => {
  const dir = safeJoin(CHAR_DIR, id); if (!dir || !rig || !Array.isArray(rig.parts)) return false;
  const num = (v, d) => (Number.isFinite(+v) ? +v : d);
  const clean = { canvas: [num(rig.canvas && rig.canvas[0], 600), num(rig.canvas && rig.canvas[1], 900)], ground: num(rig.ground, 900), top: num(rig.top, 0), height: num(rig.height, 290),
    parts: rig.parts.map(p => { const o = { name: String(p.name), image: path.basename(String(p.image)), parent: p.parent ? String(p.parent) : null, pivot: Array.isArray(p.pivot) ? [num(p.pivot[0], 0), num(p.pivot[1], 0)] : null }; if (+p.sway) o.sway = +p.sway; if (Array.isArray(p.offset)) { o.offset = [num(p.offset[0], 0), num(p.offset[1], 0)]; o.scale = num(p.scale, 1); } return o; }) };
  try { fs.writeFileSync(path.join(dir, SELFTEST ? 'rig.selftest.json' : 'rig.json'), JSON.stringify(clean, null, 2)); } catch (_) { return false; }
  if (!SELFTEST && id === settings.character) send('character', loadCharacter(id));
  return true;
});
ipcMain.handle('test-editor', async () => {
  const w = openEditor();
  await new Promise(r => w.webContents.once('did-finish-load', r));
  await new Promise(r => setTimeout(r, 1200));
  const res = await w.webContents.executeJavaScript(`(async () => {
    const ed = window.__editor; await ed.load('kiko');
    const before = JSON.stringify(ed.rig.parts.find(p => p.name === 'arm_l').pivot);
    document.querySelectorAll('.row')[ed.rig.parts.findIndex(p => p.name === 'arm_l')].querySelector('.nm').click();
    const r = ed.cv.getBoundingClientRect();
    ed.cv.dispatchEvent(new MouseEvent('click', { clientX: r.left + 100, clientY: r.top + 200, bubbles: true }));
    const after = JSON.stringify(ed.rig.parts.find(p => p.name === 'arm_l').pivot);
    const saved = await window.mate.rig.save('kiko', ed.rig);
    const out = { layers: ed.rig.parts.length, before, after, saved, chars: document.getElementById('char').options.length };
    if ([...document.getElementById('char').options].some(o => o.value === 'frieren')) {
      await ed.load('frieren');
      out.looseLayers = ed.rig.parts.filter(p => p.offset).length;
      document.getElementById('mode').value = 'move'; document.getElementById('mode').dispatchEvent(new Event('change'));
      const p = ed.rig.parts[0], o0 = p.offset.slice(), r2 = ed.cv.getBoundingClientRect(), z = ed.cv.width / ed.rig.canvas[0];
      const ev = (t, x, y) => new MouseEvent(t, { clientX: r2.left + x * z, clientY: r2.top + y * z, bubbles: true });
      ed.cv.dispatchEvent(ev('mousedown', o0[0] + 5, o0[1] + 5)); window.dispatchEvent(ev('mousemove', o0[0] + 45, o0[1] + 35)); window.dispatchEvent(ev('mouseup', 0, 0));
      out.moved = ed.rig.parts.some(q => q.offset && q.offset[0] !== undefined) && JSON.stringify(ed.rig.parts.map(q => q.offset)) !== out.startOffsets;
      out.canvas = ed.rig.canvas;
    }
    return out;
  })()`);
  fs.mkdirSync(TEST_OUT, { recursive: true });
  fs.writeFileSync(path.join(TEST_OUT, '40-editor.png'), (await w.webContents.capturePage()).toPNG());
  try { fs.unlinkSync(path.join(CHAR_DIR, 'kiko', 'rig.selftest.json')); res.savedFile = true; } catch (_) { res.savedFile = false; }
  w.close();
  return res;
});

// self-test helpers
ipcMain.handle('test-shot', async (_e, name) => {
  fs.mkdirSync(TEST_OUT, { recursive: true });
  const img = await win.webContents.capturePage();
  fs.writeFileSync(path.join(TEST_OUT, `${String(name).replace(/[^a-z0-9_-]/gi, '')}.png`), img.toPNG());
  return true;
});
ipcMain.handle('test-switch', (_e, id) => switchCharacter(id));
ipcMain.handle('test-scale', (_e, sc) => { setScale(sc); return envInfo(); });
ipcMain.handle('test-env', () => envInfo());
ipcMain.handle('test-helper', () => helperInfo);
ipcMain.on('test-done', (_e, report) => {
  fs.mkdirSync(TEST_OUT, { recursive: true });
  fs.writeFileSync(path.join(TEST_OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log('SELFTEST', report.failed && report.failed.length ? 'FAILED' : 'PASSED');
  app.quit();
});

// ---------- app ----------
if (!app.requestSingleInstanceLock() && !SELFTEST) {
  app.quit();
} else {
  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { clearInterval(cursorTimer); clearInterval(dragTimer); if (helper) helper.kill(); });
}
