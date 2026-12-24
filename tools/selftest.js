// Runs the app's self-test. Parts run side by side, each in its own window:  node tools/selftest.js [part ...]
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const live = fs.readdirSync(path.join(root, 'characters')).filter((d) => { try { return JSON.parse(fs.readFileSync(path.join(root, 'characters', d, 'character.json'), 'utf8')).type === 'live'; } catch (_) { return false; } });
const parts = process.argv.slice(2).length ? process.argv.slice(2) : ['core', 'sprites', 'bones', ...live];
Promise.all(parts.map((p) => new Promise((ok) => {
  let out = ''; const c = spawn(require('electron'), ['.', '--selftest', '--part=' + p], { cwd: root }), kill = setTimeout(() => c.kill(), 110000);
  c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
  c.on('exit', () => { clearTimeout(kill); const L = out.split(/\r?\n/).map((l) => l.replace('[renderer] ', '')).filter((l) => /^(ok |FAIL|EXCEPTION|SELFTEST)|rror/.test(l)); console.log(`== ${p}\n` + L.map((l) => l.slice(0, 260)).join('\n')); ok(/SELFTEST PASSED/.test(out)); });
}))).then((r) => { console.log(r.every(Boolean) ? 'ALL PASSED' : 'FAILED: ' + parts.filter((_, i) => !r[i]).join(' ')); process.exit(r.every(Boolean) ? 0 : 1); });
