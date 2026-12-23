// Joint editor: place pivots on a layered character and save rig.json.
(async function () {
  const api = window.mate.rig;
  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const BONES = ['body', 'head', 'arm_l', 'forearm_l', 'arm_r', 'forearm_r', 'leg_l', 'shin_l', 'leg_r', 'shin_r'];
  const ORDER = ['hair_back', 'hair_l', 'hair_r', 'tail', 'cape', 'leg_l', 'shin_l', 'leg_r', 'shin_r', 'body', 'arm_l', 'forearm_l', 'arm_r', 'forearm_r', 'head', 'eyes_open', 'eyes_closed', 'mouth_closed', 'mouth_open', 'hair_front'];
  const PARENT = { head: 'body', arm_l: 'body', arm_r: 'body', forearm_l: 'arm_l', forearm_r: 'arm_r', leg_l: 'body', leg_r: 'body', shin_l: 'leg_l', shin_r: 'leg_r',
    eyes_open: 'head', eyes_closed: 'head', mouth_closed: 'head', mouth_open: 'head', hair_back: 'head', hair_front: 'head', hair_l: 'head', hair_r: 'head', tail: 'body', cape: 'body' };
  let id = null, rig = null, imgs = {}, sel = 0, zoom = 1;
  const status = (t) => { $('status').textContent = t; };

  const chars = await api.chars();
  $('char').innerHTML = chars.map(c => `<option value="${c.id}">${c.name}</option>`).join('') || '<option value="">(no folder with a parts subfolder)</option>';

  async function load(cid) {
    id = cid; imgs = {}; sel = 0;
    if (!id) { rig = null; draw(); return; }
    const data = await api.load(id);
    await Promise.all(data.images.map(im => new Promise((res) => { const i = new Image(); i.onload = () => { imgs[im.name] = i; res(); }; i.onerror = res; i.src = im.src; })));
    const first = Object.values(imgs)[0];
    const all = Object.values(imgs), same = all.every(i => i.naturalWidth === all[0].naturalWidth && i.naturalHeight === all[0].naturalHeight);
    // separate cut-outs of different sizes get a shared canvas and are placed by hand
    const size = first && same ? [first.naturalWidth, first.naturalHeight] : [Math.max(600, ...all.map(i => i.naturalWidth * 3)), Math.max(900, ...all.map(i => i.naturalHeight * 4))];
    rig = data.rig || { canvas: size, ground: size[1], top: 0, height: 290, parts: [] };
    rig.canvas = rig.canvas || size;
    rig.parts = (rig.parts || []).filter(p => data.images.some(im => im.file === p.image));
    const fresh = data.images.filter(im => !rig.parts.some(p => p.image === im.file))
      .map((im, n) => {
        const part = { name: im.name, image: im.file, parent: PARENT[im.name] || (im.name === 'body' ? null : 'body'), pivot: null };
        const i = imgs[im.name];
        if (/^(hair|tail|cape)/.test(im.name)) part.sway = 0.08;
        if (i && (i.naturalWidth !== rig.canvas[0] || i.naturalHeight !== rig.canvas[1])) {   // lay loose cut-outs out in a grid to start
          part.offset = [20 + (n % 4) * (rig.canvas[0] - 40) / 4, 20 + Math.floor(n / 4) * (rig.canvas[1] - 40) / 4]; part.scale = 1;
        }
        return part;
      });
    if (fresh.length) {
      rig.parts = rig.parts.concat(fresh);
      if (!data.rig) rig.parts.sort((a, b) => (ORDER.indexOf(a.name) + 1 || 99) - (ORDER.indexOf(b.name) + 1 || 99));
    }
    const loose = rig.parts.filter(p => p.offset).length;
    status(loose ? `${rig.parts.length} layers (${loose} placed by hand: use "move layer")` : `${rig.parts.length} layers`);
    $('height').value = rig.height || 290;
    zoom = Math.min(1, 640 / rig.canvas[1]);
    cv.width = rig.canvas[0] * zoom; cv.height = rig.canvas[1] * zoom;
    list(); draw();
  }

  function list() {
    const names = rig.parts.map(p => p.name);
    $('list').innerHTML = rig.parts.map((p, i) => `
      <div class="row ${i === sel ? 'sel' : ''}" data-i="${i}">
        <span class="nm">${p.name} ${BONES.includes(p.name) && !p.pivot ? '<small>needs joint</small>' : ''}</span>
        <select data-k="parent" title="Parent layer"><option value="">(none)</option>${names.filter(n => n !== p.name).map(n => `<option ${p.parent === n ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <input data-k="sway" type="number" step="0.02" min="0" max="0.6" value="${p.sway || 0}" title="Sway">
        <button data-k="up" title="Move back">↑</button><button data-k="down" title="Move forward">↓</button>
      </div>`).join('');
  }
  $('list').addEventListener('click', (e) => {
    const row = e.target.closest('.row'); if (!row) return;
    const i = +row.dataset.i, k = e.target.dataset.k;
    if (k === 'up' && i > 0) { [rig.parts[i - 1], rig.parts[i]] = [rig.parts[i], rig.parts[i - 1]]; sel = i - 1; }
    else if (k === 'down' && i < rig.parts.length - 1) { [rig.parts[i + 1], rig.parts[i]] = [rig.parts[i], rig.parts[i + 1]]; sel = i + 1; }
    else if (k === 'parent' || k === 'sway') return;
    else sel = i;
    list(); draw();
  });
  $('list').addEventListener('change', (e) => {
    const row = e.target.closest('.row'); if (!row) return;
    const p = rig.parts[+row.dataset.i], k = e.target.dataset.k;
    if (k === 'parent') p.parent = e.target.value || null;
    if (k === 'sway') { const v = parseFloat(e.target.value) || 0; if (v) p.sway = v; else delete p.sway; }
    draw();
  });

  function draw() {
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (!rig) return;
    ctx.save(); ctx.scale(zoom, zoom);
    rig.parts.forEach((p, i) => { const im = imgs[p.name]; if (!im) return; ctx.globalAlpha = i === sel || $('mode').value === 'move' ? 1 : 0.35; const b = box(p); ctx.drawImage(im, b.x, b.y, b.w, b.h);
      if (i === sel && $('mode').value === 'move') { ctx.strokeStyle = '#e0245e'; ctx.lineWidth = 1.5 / zoom; ctx.strokeRect(b.x, b.y, b.w, b.h); } });
    ctx.globalAlpha = 1; ctx.lineWidth = 2 / zoom;
    const line = (y, color, label) => { ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(rig.canvas[0], y); ctx.stroke(); ctx.fillStyle = color; ctx.font = `${13 / zoom}px Segoe UI`; ctx.fillText(label, 6 / zoom, y - 4 / zoom); };
    line(rig.ground, '#1f8f4e', 'ground'); line(rig.top || 0, '#2a6fd6', 'top');
    rig.parts.forEach((p, i) => {
      if (!p.pivot) return;
      const par = rig.parts.find(q => q.name === p.parent);
      if (par && par.pivot) { ctx.strokeStyle = 'rgba(60,40,120,.6)'; ctx.beginPath(); ctx.moveTo(...par.pivot); ctx.lineTo(...p.pivot); ctx.stroke(); }
      ctx.fillStyle = i === sel ? '#e0245e' : '#3b2f5c'; ctx.beginPath(); ctx.arc(p.pivot[0], p.pivot[1], (i === sel ? 7 : 4.5) / zoom, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.stroke();
    });
    ctx.restore();
  }
  function box(p) {
    const im = imgs[p.name], sc = p.scale || 1;
    return p.offset ? { x: p.offset[0], y: p.offset[1], w: im.naturalWidth * sc, h: im.naturalHeight * sc } : { x: 0, y: 0, w: rig.canvas[0], h: rig.canvas[1] };
  }
  const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom]; };
  let drag = null;
  cv.addEventListener('mousedown', (e) => {
    if (!rig || $('mode').value !== 'move') return;
    const [x, y] = at(e);
    // pick the front-most layer under the cursor, else keep the selected one
    for (let i = rig.parts.length - 1; i >= 0; i--) { const p = rig.parts[i]; if (!imgs[p.name]) continue; const b = box(p); if (p.offset && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { sel = i; break; } }
    const p = rig.parts[sel]; if (!p) return;
    if (!p.offset) { p.offset = [0, 0]; p.scale = rig.canvas[0] / imgs[p.name].naturalWidth; }
    drag = { x, y, ox: p.offset[0], oy: p.offset[1], px: p.pivot && p.pivot.slice() };
    list(); draw();
  });
  window.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const [x, y] = at(e), p = rig.parts[sel], dx = x - drag.x, dy = y - drag.y;
    p.offset = [Math.round(drag.ox + dx), Math.round(drag.oy + dy)];
    if (drag.px) p.pivot = [Math.round(drag.px[0] + dx), Math.round(drag.px[1] + dy)];   // the joint travels with its layer
    draw(); status('Not saved');
  });
  window.addEventListener('mouseup', () => { if (drag) { drag = null; list(); } });
  cv.addEventListener('wheel', (e) => {
    if (!rig || $('mode').value !== 'move') return;
    const p = rig.parts[sel]; if (!p || !p.offset) return;
    e.preventDefault();
    const b = box(p), f = e.deltaY < 0 ? 1.03 : 1 / 1.03, cxp = b.x + b.w / 2, cyp = b.y + b.h / 2;
    p.scale = Math.max(0.1, Math.min(8, (p.scale || 1) * f));
    const nb = box(p); p.offset = [Math.round(cxp - nb.w / 2), Math.round(cyp - nb.h / 2)];
    draw(); status('Not saved');
  }, { passive: false });
  $('mode').addEventListener('change', draw);
  cv.addEventListener('click', (e) => {
    if (!rig || $('mode').value === 'move') return;
    const r = cv.getBoundingClientRect(), x = Math.round((e.clientX - r.left) / zoom), y = Math.round((e.clientY - r.top) / zoom);
    const mode = $('mode').value;
    if (mode === 'ground') rig.ground = y; else if (mode === 'top') rig.top = y;
    else if (rig.parts[sel]) rig.parts[sel].pivot = [x, y];
    list(); draw(); status('Not saved');
  });
  $('height').addEventListener('change', () => { if (rig) rig.height = clampNum($('height').value); });
  const clampNum = (v) => Math.max(100, Math.min(380, parseFloat(v) || 290));
  $('char').addEventListener('change', () => load($('char').value));
  $('save').addEventListener('click', async () => {
    if (!rig) return;
    const missing = rig.parts.filter(p => BONES.includes(p.name) && !p.pivot).map(p => p.name);
    rig.height = clampNum($('height').value);
    const ok = await api.save(id, rig);
    status(ok ? (missing.length ? `Saved. Still need joints: ${missing.join(', ')}` : 'Saved. The character on your desktop has been reloaded.') : 'Could not save');
  });
  window.__editor = { load, get rig() { return rig; }, cv };
  await load($('char').value);
})();
