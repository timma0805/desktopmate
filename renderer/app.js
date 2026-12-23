// Desktop Mate - renderer: behaviour, animation, voice, sounds.
(async function () {
  const mate = window.mate;
  const init = await mate.init();
  let settings = init.settings, env = init.env, character = null;
  const SELFTEST = init.selftest;

  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const bubble = document.getElementById('bubble');
  const W = 320, H = 540, FEET = 400;
  let scale = settings.scale, dpr = window.devicePixelRatio || 1;

  function resize() {
    scale = settings.scale; dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(W * scale * dpr); canvas.height = Math.round(H * scale * dpr);
    canvas.style.width = W * scale + 'px'; canvas.style.height = H * scale + 'px';
    document.documentElement.style.setProperty('--s', scale);
  }
  resize();

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const now = () => performance.now() / 1000;

  // ---------- state ----------
  const pos = { x: env.x, y: env.y }, vel = { x: 0, y: 0 };
  let st = 'fall', stT = 0, facing = 1, walkTarget = 0, firstLanding = true;
  let lastInteract = now(), nextAct = now() + rand(5, 9);
  let nextBlink = now() + rand(1.5, 4), blinkT = -1;
  let cursor = { x: W / 2, y: 0 }, cursorMovedAt = 0;
  let dragAng = 0, dragAngVel = 0, dragVx = 0, lastScreenX = 0, lastMoveT = 0;
  let spellBurst = false, starPos = null, zTimer = 0;
  let talking = false, talkLevel = 0, talkUntil = 0;
  const particles = [];
  const SLEEP_AFTER = 180;
  const p = { bodyRot: 0, headRot: 0, armL: 0.45, armR: 0.15, crouch: 0, dangle: 0, staffRot: 0.04, glow: 0.35, squash: 0, lookX: 0, lookY: 0, mouth: 0, eyeOpen: 1, eyeMode: 'normal', walkPhase: 0, walking: false, hanging: false, hatDroop: 0 };
  const sprites = {}, rigImgs = {};
  const errors = [];
  window.addEventListener('error', (e) => errors.push(String(e.message)));

  const floorY = () => env.wa.y + env.wa.height - Math.round(FEET * scale);
  // other windows she can sit on: [{id, wx, x1, x2, y}] plus the one she is on now
  let platforms = [], support = null;
  const feetX = () => pos.x + (W * scale) / 2;
  function curSeg() {
    if (!support) return null;
    const fx = feetX();
    return platforms.find(s => s.id === support.id && fx >= s.x1 - 6 && fx <= s.x2 + 6) || null;
  }
  const groundY = () => { const s = curSeg(); return s ? s.y - Math.round(FEET * scale) : floorY(); };
  const minX = () => { const s = curSeg(); return s ? s.x1 + 22 * scale - (W * scale) / 2 : env.wa.x - 70 * scale; };
  const maxX = () => { const s = curSeg(); return s ? s.x2 - 22 * scale - (W * scale) / 2 : env.wa.x + env.wa.width - (W - 70) * scale; };
  function setPlatforms(list) {
    platforms = list || [];
    if (!support) return;
    const same = platforms.filter(s => s.id === support.id);
    if (!same.length) { support = null; return; }
    const dx = same[0].wx - support.wx;
    if (dx) { pos.x += dx; walkTarget += dx; support.wx = same[0].wx; }
    if (!curSeg()) support = null;
    else if (st !== 'drag' && st !== 'fall') { pos.y = groundY(); sendPos(); }
  }
  let sentX = null, sentY = null;
  function sendPos() {
    const x = Math.round(pos.x), y = Math.round(pos.y);
    if (x !== sentX || y !== sentY) { sentX = x; sentY = y; mate.setPos(x, y); }
  }
  function setState(s) { st = s; stT = 0; if (s === 'spell') spellBurst = false; }

  // ---------- character loading ----------
  function loadCharacter(ch) {
    character = ch;
    for (const k of Object.keys(sprites)) delete sprites[k];
    for (const k of Object.keys(rigImgs)) delete rigImgs[k];
    for (const part of (ch.rig && ch.rig.parts) || []) {
      const img = new Image();
      img.onload = () => { rigImgs[part.name] = img; };
      img.onerror = () => errors.push('layer failed: ' + part.name);
      img.src = part.src;
    }
    for (const [k, url] of Object.entries(ch.sprites || {})) {
      const img = new Image();
      img.onload = () => { sprites[k] = img; };
      img.onerror = () => errors.push('sprite failed: ' + k);
      img.src = url;
    }
    soundCache.clear();
  }

  // ---------- audio ----------
  let actx = null;
  const soundCache = new Map();
  function audio() { if (!actx) actx = new AudioContext(); if (actx.state === 'suspended') actx.resume(); return actx; }
  function tone(freq, start, dur, type, vol) {
    if (!settings.sounds) return;
    const a = audio(), o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, a.currentTime + start);
    g.gain.setValueAtTime(0, a.currentTime + start);
    g.gain.linearRampToValueAtTime(vol || 0.12, a.currentTime + start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
    o.connect(g).connect(a.destination); o.start(a.currentTime + start); o.stop(a.currentTime + start + dur + 0.05);
  }
  const sfx = {
    pop: () => { tone(520, 0, 0.09, 'triangle', 0.12); tone(780, 0.05, 0.1, 'triangle', 0.09); },
    thud: () => tone(110, 0, 0.16, 'sine', 0.2),
    chime: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.09, 0.7, 'sine', 0.09)),
    whoosh: () => tone(300, 0, 0.2, 'triangle', 0.05),
  };

  let clipSource = null, analyser = null, speakToken = 0;
  async function playClip(file) {
    const a = audio();
    let buf = soundCache.get(file);
    if (!buf) {
      const data = await mate.readSound(file);
      if (!data) return false;
      const ab = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
      buf = await a.decodeAudioData(ab); soundCache.set(file, buf);
    }
    stopVoice();
    const src = a.createBufferSource(); src.buffer = buf;
    analyser = a.createAnalyser(); analyser.fftSize = 512;
    src.connect(analyser).connect(a.destination);
    src.onended = () => { if (clipSource === src) { clipSource = null; talking = false; } };
    clipSource = src; talking = true; src.start();
    return buf.duration;
  }
  function stopVoice() {
    speakToken++;
    if (clipSource) { try { clipSource.stop(); } catch (_) {} clipSource = null; }
    try { speechSynthesis.cancel(); } catch (_) {}
    talking = false;
  }
  function chooseVoice() {
    const vs = speechSynthesis.getVoices();
    const want = character.voice && character.voice.name;
    return (want && vs.find(v => v.name.includes(want)))
      || vs.find(v => /en/i.test(v.lang) && /Aria|Jenny|Sonia|Zira|Hazel|Susan|female/i.test(v.name))
      || vs.find(v => /en/i.test(v.lang)) || vs[0] || null;
  }
  const voiceStats = { started: 0, ended: 0 };
  function speak(text, volume) {
    stopVoice();
    const token = speakToken;
    const dur = 0.6 + text.length * 0.065;
    talking = true; talkUntil = now() + dur + 1.5;
    const v = chooseVoice();
    if (!v) { talkUntil = now() + dur; return; }
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v; u.pitch = (character.voice && character.voice.pitch) || 1.2; u.rate = (character.voice && character.voice.rate) || 1;
    u.volume = volume === undefined ? 1 : volume;
    u.onstart = () => { voiceStats.started++; };
    u.onboundary = () => { talkLevel = 1; };
    u.onend = u.onerror = () => { voiceStats.ended++; if (token === speakToken) { talking = false; talkUntil = 0; } };
    speechSynthesis.speak(u);
  }
  try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => {}; } catch (_) {}

  let bubbleTimer = null;
  function showBubble(text, dur) {
    if (!text) return;
    bubble.textContent = text; bubble.classList.add('show');
    clearTimeout(bubbleTimer); bubbleTimer = setTimeout(() => bubble.classList.remove('show'), dur * 1000);
  }

  async function say(event, opts) {
    const clips = character.sounds && character.sounds[event];
    if (clips && clips.length && settings.voice) {
      const c = pick(clips);
      try {
        const d = await playClip(c.file);
        if (d) { showBubble(c.text, Math.max(2, d + 0.6)); return; }
      } catch (e) { errors.push('clip failed: ' + c.file); }
    }
    const lines = character.lines && character.lines[event];
    if (!lines || !lines.length) return;
    const text = pick(lines);
    showBubble(text, 1.6 + text.length * 0.07);
    if (settings.voice) speak(text, opts && opts.volume);
    else { talking = true; talkUntil = now() + 0.5 + text.length * 0.05; }
  }

  // ---------- particles ----------
  function sparkle(x, y, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), s = rand(0.3, 1) * speed;
      particles.push({ type: 'star', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: rand(0.6, 1.3), age: 0, size: rand(3, 7), rot: rand(0, 6), color: pick(['#fff3b0', '#ffd1e8', '#a8f0e6', '#f2c24e']) });
    }
  }

  // ---------- behaviour ----------
  function interact() { lastInteract = now(); nextAct = now() + rand(6, 12); }
  function click() {
    const wasAsleep = st === 'sleep';
    interact(); sfx.pop(); setState('wave');
    say(wasAsleep ? 'wake' : 'click');
  }
  function castSpell() { interact(); setState('spell'); say('spell'); }
  function nap() { setState('sleep'); say('sleep'); zTimer = 0; }
  function chooseAct() {
    nextAct = now() + rand(7, 15);
    const r = Math.random();
    const hour = new Date().getHours();
    if (r < 0.4 && settings.walk) {
      walkTarget = clamp(pos.x + rand(-1, 1) * 420 * scale, minX(), maxX());
      if (Math.abs(walkTarget - pos.x) > 40 * scale) { facing = walkTarget > pos.x ? 1 : -1; setState('walk'); }
    } else if (r < 0.58) say((hour >= 23 || hour < 5) && Math.random() < 0.5 ? 'late' : 'idle');
    else if (r < 0.68) { setState('spell'); say('spell'); }
  }

  function update(dt) {
    stT += dt;
    if (support && !curSeg()) support = null;
    const t = now(), fl = groundY();
    switch (st) {
      case 'drag': {
        dragAngVel += (-dragAng * 60 - dragAngVel * 6 - dragVx * 0.012) * dt;
        dragAng = clamp(dragAng + dragAngVel * dt, -0.9, 0.9);
        dragVx *= Math.pow(0.02, dt);
        break;
      }
      case 'fall': {
        const prevFeet = pos.y + FEET * scale;
        vel.y += 2600 * scale * dt; pos.y += vel.y * dt; pos.x = clamp(pos.x + vel.x * dt, minX(), maxX());
        const newFeet = pos.y + FEET * scale, fx = feetX(), base = floorY();
        let land = null;
        if (settings.perch !== false) for (const s of platforms) {
          if (fx < s.x1 + 14 || fx > s.x2 - 14 || s.y < prevFeet - 2 || s.y > newFeet) continue;
          if (s.y < env.wa.y + 150 * scale || s.y > base + FEET * scale - 50 * scale) continue;
          if (!land || s.y < land.y) land = s;
        }
        if (land) support = { id: land.id, wx: land.wx };
        const gy = land ? land.y - Math.round(FEET * scale) : base;
        if (land || pos.y >= base) {
          pos.y = gy; p.squash = clamp(vel.y / 5000, 0.08, 0.3); vel.x = vel.y = 0; sfx.thud(); setState('land');
        }
        sendPos(); break;
      }
      case 'land':
        if (stT > 0.4) { setState('idle'); say(firstLanding ? 'greet' : 'drop'); firstLanding = false; nextAct = now() + rand(6, 10); }
        break;
      case 'idle':
        if (t - lastInteract > SLEEP_AFTER) nap();
        else if (t > nextAct) chooseAct();
        break;
      case 'walk': {
        const dir = walkTarget > pos.x ? 1 : -1;
        pos.x += dir * 62 * scale * dt; p.walkPhase += dt * 9;
        if ((dir > 0 && pos.x >= walkTarget) || (dir < 0 && pos.x <= walkTarget)) { pos.x = walkTarget; setState('idle'); }
        sendPos(); break;
      }
      case 'wave': if (stT > 1.7) setState('idle'); break;
      case 'spell':
        if (starPos && stT > 0.4 && Math.random() < 0.5) sparkle(starPos.x, starPos.y, 1, 70);
        if (stT > 1.1 && !spellBurst) { spellBurst = true; sfx.chime(); if (starPos) sparkle(starPos.x, starPos.y, 26, 190); }
        if (stT > 2.5) setState('idle');
        break;
      case 'sleep':
        zTimer -= dt;
        if (zTimer <= 0) { zTimer = 1.5; particles.push({ type: 'z', x: W / 2 + 46, y: FEET - 190, vx: 12, vy: -26, life: 2.4, age: 0, size: 12 }); }
        break;
    }
    // stay on the floor if the work area changes
    if (['idle', 'walk', 'wave', 'spell', 'sleep', 'land'].includes(st) && Math.abs(pos.y - fl) > 1) {
      if (pos.y < fl) { vel.y = 0; setState('fall'); } else { pos.y = fl; sendPos(); }
    }

    // blinking
    if (blinkT < 0 && t > nextBlink) blinkT = 0;
    if (blinkT >= 0) { blinkT += dt; if (blinkT > 0.16) { blinkT = -1; nextBlink = t + rand(2, 6); } }

    // talking mouth
    if (clipSource && analyser) {
      const d = new Uint8Array(analyser.fftSize); analyser.getByteTimeDomainData(d);
      let sum = 0; for (let i = 0; i < d.length; i++) { const v = (d[i] - 128) / 128; sum += v * v; }
      talkLevel = clamp(Math.sqrt(sum / d.length) * 6, 0, 1);
    } else if (talking) {
      if (talkUntil && t > talkUntil) talking = false;
      talkLevel = Math.max(talkLevel * Math.pow(0.001, dt), 0.35 + 0.45 * Math.abs(Math.sin(t * 11) * Math.sin(t * 3.7 + 1)));
    } else talkLevel = 0;

    // pose targets
    const tg = { bodyRot: 0, headRot: Math.sin(t * 0.9) * 0.025, armL: 0.45, armR: 0.15, crouch: 0, dangle: 0, staffRot: 0.04, glow: 0.35, hatDroop: 0 };
    if (support && ['idle', 'wave', 'spell', 'sleep', 'land'].includes(st)) { tg.crouch = 1; tg.dangle = 1; }
    let eyeMode = 'normal', eyeOpen = blinkT >= 0 ? 0 : 1, mouth = talkLevel;
    p.walking = false; p.hanging = false;
    const lookAge = t - cursorMovedAt;
    let lx = 0, ly = 0;
    if (lookAge < 4) {
      const hx = (W / 2) * scale, hy = (FEET - 150) * scale;
      lx = clamp((cursor.x - hx) / (260 * scale), -1, 1) * facing; ly = clamp((cursor.y - hy) / (260 * scale), -1, 1);
      tg.headRot += lx * 0.07;
    }
    if (st === 'walk') { p.walking = true; tg.armR = 0.15 + Math.sin(p.walkPhase) * 0.45; tg.bodyRot = 0.04; tg.staffRot = 0.04 + Math.sin(p.walkPhase) * 0.05; lx = 0.7; ly = 0; }
    else if (st === 'wave') { tg.armR = 2.55 + Math.sin(stT * 15) * 0.3; tg.headRot = 0.09; eyeMode = 'happy'; if (mouth < 0.1) mouth = 0.35; }
    else if (st === 'spell') {
      tg.armL = 1.75; tg.staffRot = Math.sin(stT * 7) * 0.09; tg.glow = stT > 1.1 ? 1.6 : 0.5 + stT; tg.armR = 2.3;
      if (stT > 1.1) { eyeMode = 'happy'; if (mouth < 0.1) mouth = 0.45; }
    }
    else if (st === 'drag') { p.hanging = true; tg.bodyRot = dragAng; p.bodyRot = dragAng; tg.armR = 2.5; tg.armL = 0.9; eyeMode = 'wide'; eyeOpen = 1.1; if (mouth < 0.1) mouth = 0.55; }
    else if (st === 'fall') { tg.armR = 2.6; tg.armL = 1.2; eyeMode = 'wide'; eyeOpen = 1.1; if (mouth < 0.1) mouth = 0.5; }
    else if (st === 'sleep') { tg.crouch = 1; tg.headRot = 0.2 + Math.sin(t * 1.1) * 0.035; tg.hatDroop = 1; tg.glow = 0.12; tg.staffRot = -0.12; eyeMode = 'closed'; lx = ly = 0; }
    const k = 1 - Math.exp(-dt * 11);
    for (const key of Object.keys(tg)) p[key] += (tg[key] - p[key]) * k;
    p.squash += (0 - p.squash) * (1 - Math.exp(-dt * 9));
    p.lookX += (lx * 3.4 - p.lookX) * k; p.lookY += (ly * 3 - p.lookY) * k;
    p.eyeMode = eyeMode; p.eyeOpen = eyeOpen; p.mouth = mouth;

    for (let i = particles.length - 1; i >= 0; i--) {
      const q = particles[i]; q.age += dt;
      if (q.age >= q.life) { particles.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.type === 'star') { q.vy += 90 * dt; q.rot += dt * 3; } else q.x += Math.sin(q.age * 3) * 0.4;
    }
  }

  // ---------- drawing ----------
  function spriteKey() {
    const has = (k) => sprites[k];
    if ((st === 'drag' || st === 'fall') && has('drag')) return 'drag';
    if (st === 'sleep' && has('sleep')) return 'sleep';
    if (support && ['idle', 'wave', 'spell', 'land'].includes(st) && has('sit')) return 'sit';
    if (p.mouth > 0.4 && has('talk')) return 'talk';
    if ((st === 'wave' || st === 'spell') && has('happy')) return 'happy';
    if (st === 'walk' && has('walk')) return 'walk';
    if (blinkT >= 0 && st !== 'sleep' && has('blink')) return 'blink';
    return 'idle';
  }
  function drawSprite(t) {
    const key = sprites[spriteKey()] ? spriteKey() : 'idle', img = sprites[key];
    if (!img) return;
    // one scale for every pose (taken from the idle image) so the character keeps her size
    const ref = sprites.idle || img, maxH = character.height || 285;
    const fit = Math.min(250 / ref.width, maxH / ref.height) * ((character.spriteScale && character.spriteScale[key]) || 1);
    const w = img.width * fit, h = img.height * fit;
    const below = h * (1 - ((character.anchor && character.anchor[key]) || 1)); // part that hangs under the ground line
    let sx = 1 + p.squash * 0.6, sy = (1 - p.squash) * (1 + Math.sin(t * 2.2) * 0.012), lift = 0, rot = p.bodyRot;
    if (st === 'walk') lift = Math.abs(Math.sin(p.walkPhase)) * 9;
    if (st === 'wave') lift = Math.abs(Math.sin(stT * 9)) * 14 * Math.max(0, 1 - stT / 1.4);
    if (st === 'spell') rot += Math.sin(stT * 10) * 0.05;
    if (st === 'sleep' && !sprites.sleep) { sy *= 0.93; rot += 0.08; }
    if (p.mouth > 0.4 && !sprites.talk) sy *= 1.02;
    ctx.save();
    if (p.hanging) { ctx.translate(0, -h); ctx.rotate(rot); ctx.translate(0, h); } else ctx.rotate(rot);
    ctx.translate(0, -lift); ctx.scale(sx * facing, sy);
    ctx.drawImage(img, -w / 2, -h + below, w, h);
    ctx.restore();
    if (st === 'spell') starPos = { x: (W / 2) * scale * dpr, y: (FEET - h - 10) * scale * dpr };
  }

  function draw(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    if (st !== 'drag' && st !== 'fall' && !support) {
      ctx.fillStyle = 'rgba(20,10,40,0.2)'; ctx.beginPath(); ctx.ellipse(W / 2, FEET + 1, 50, 7, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.save(); ctx.translate(W / 2, FEET);
    if (character.type === 'builtin') {
      ctx.scale(facing, 1);
      const sp = window.drawLumi(ctx, p, t);
      if (sp) starPos = { x: sp.x / (scale * dpr), y: sp.y / (scale * dpr) };
    } else if (character.type === 'rig') {
      ctx.scale(facing, 1);
      window.drawRig(ctx, character.rig, rigImgs, p, t, { st, stT });
      if (st === 'spell') starPos = { x: W / 2 + facing * -60, y: FEET - (character.rig.height || 290) - 6 };
    } else {
      drawSprite(t);
      if (st === 'spell') starPos = { x: W / 2, y: FEET - 250 };
    }
    ctx.restore();
    for (const q of particles) {
      const a = 1 - q.age / q.life;
      ctx.globalAlpha = clamp(a * 1.4, 0, 1);
      if (q.type === 'star') { ctx.fillStyle = q.color; window.drawStarShape(ctx, q.x, q.y, q.size * (0.5 + a * 0.5), q.rot); ctx.fill(); }
      else { ctx.fillStyle = '#cfd8ff'; ctx.strokeStyle = '#3b2f5c'; ctx.lineWidth = 3; ctx.font = `800 ${q.size + q.age * 6}px "Segoe UI", sans-serif`; ctx.strokeText('z', q.x, q.y); ctx.fillText('z', q.x, q.y); }
    }
    ctx.globalAlpha = 1;
  }

  let lastT = now();
  function frame() {
    const t = now(), dt = Math.min(0.05, t - lastT); lastT = t;
    update(dt); draw(t);
    requestAnimationFrame(frame);
  }

  // ---------- mouse ----------
  function hit(clientX, clientY) {
    const x = Math.floor(clientX * dpr), y = Math.floor(clientY * dpr);
    if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return false;
    return ctx.getImageData(x, y, 1, 1).data[3] > 70;
  }
  let pressed = false, dragging = false, pressX = 0, pressY = 0, ignoring = true;
  function setIgnore(b) { if (b !== ignoring) { ignoring = b; mate.setIgnore(b); } }
  window.addEventListener('mousemove', (e) => {
    if (pressed && !dragging && Math.hypot(e.screenX - pressX, e.screenY - pressY) > 4) {
      dragging = true; support = null; interact(); mate.dragStart(); setState('drag'); dragAng = 0; dragAngVel = 0; dragVx = 0;
      lastScreenX = e.screenX; lastMoveT = now(); sfx.whoosh();
      if (Math.random() < 0.6) say('drag');
    }
    if (dragging) {
      const t = now(), dtm = Math.max(0.004, t - lastMoveT);
      dragVx = dragVx * 0.6 + ((e.screenX - lastScreenX) / dtm) * 0.4; lastScreenX = e.screenX; lastMoveT = t;
      return;
    }
    if (!pressed) setIgnore(!hit(e.clientX, e.clientY));
  });
  window.addEventListener('mouseleave', () => { if (!pressed) setIgnore(true); });
  window.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !hit(e.clientX, e.clientY)) return;
    pressed = true; dragging = false; pressX = e.screenX; pressY = e.screenY;
  });
  window.addEventListener('mouseup', async (e) => {
    if (e.button !== 0 || !pressed) return;
    pressed = false;
    if (dragging) {
      dragging = false;
      env = await mate.dragEnd();
      pos.x = env.x; pos.y = env.y; sentX = sentY = null;
      vel.x = clamp(dragVx * 0.45, -900, 900); vel.y = 0; p.bodyRot = 0;
      setState('fall');
    } else click();
  });
  window.addEventListener('dblclick', (e) => { if (hit(e.clientX, e.clientY)) castSpell(); });
  window.addEventListener('contextmenu', (e) => { e.preventDefault(); if (hit(e.clientX, e.clientY)) { interact(); mate.contextMenu(); } });

  // ---------- messages from the main process ----------
  mate.on('cursor', (c) => { if (Math.abs(c.x - cursor.x) + Math.abs(c.y - cursor.y) > 2) cursorMovedAt = now(); cursor = c; });
  mate.on('platforms', setPlatforms);
  mate.on('env', (e) => { env = e; pos.x = e.x; pos.y = e.y; sentX = sentY = null; });
  mate.on('settings', (s) => { const old = settings; settings = s; if (s.scale !== old.scale) resize(); if (!s.voice) stopVoice(); });
  mate.on('character', (ch) => { stopVoice(); loadCharacter(ch); setState('wave'); if (starPos) sparkle(W / 2, FEET - 150, 18, 160); say('greet'); interact(); });
  mate.on('action', (a) => {
    if (a === 'say') { interact(); say('idle'); }
    if (a === 'spell') castSpell();
    if (a === 'nap') nap();
  });

  loadCharacter(init.character);
  requestAnimationFrame(frame);
  setTimeout(() => mate.trayIcon(window.makeTrayIcon()), 300);

  // ---------- self-test ----------
  if (SELFTEST) {
    const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
    const failed = [], checks = {};
    const check = (name, ok, info) => { checks[name] = { ok: !!ok, info }; if (!ok) failed.push(name); console.log((ok ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };
    try {
      settings.sounds = false;
      await wait(1.6);
      check('lands on floor', st !== 'fall' && Math.abs(pos.y - floorY()) <= 1, { y: pos.y, floor: floorY() });
      const e1 = await mate.test.env();
      check('window follows position', Math.abs(e1.y - Math.round(pos.y)) <= 1, { winY: e1.y });
      await wait(0.5);
      check('greeting bubble shown', bubble.classList.contains('show') && bubble.textContent.length > 0, bubble.textContent);
      await mate.test.shot('01-greet');
      await wait(3.5);
      check('voice engine available', speechSynthesis.getVoices().length > 0, speechSynthesis.getVoices().map(v => v.name));
      check('voice spoke', voiceStats.started > 0, voiceStats);
      stopVoice(); bubble.classList.remove('show'); setState('idle'); nextAct = now() + 999;
      await wait(0.6);
      check('hit test: body is solid', hit((W / 2) * scale, (FEET - 70) * scale));
      check('hit test: corner is click-through', !hit(5, 5));
      await mate.test.shot('02-idle');
      click(); await wait(0.5); await mate.test.shot('03-wave');
      check('click makes her wave', st === 'wave');
      stopVoice(); await wait(1.5);
      castSpell(); await wait(1.35); await mate.test.shot('04-spell');
      check('spell makes sparkles', particles.length > 5, particles.length);
      stopVoice(); await wait(1.4);
      const x0 = (await mate.test.env()).x;
      walkTarget = pos.x - 150; facing = -1; setState('walk'); await wait(1.0); await mate.test.shot('05-walk'); await wait(1.8);
      const x1 = (await mate.test.env()).x;
      check('walking moves the window', x0 - x1 > 100, { from: x0, to: x1 });
      nap(); await wait(2.2); await mate.test.shot('06-sleep');
      check('nap', st === 'sleep');
      stopVoice(); setState('drag'); dragAng = 0.35; await wait(0.25); dragAng = 0.35; await wait(0.05); await mate.test.shot('07-drag');
      pos.y = floorY() - 200; vel.y = 0; setState('fall'); await wait(1.2);
      check('falls back to floor after drop', Math.abs(pos.y - floorY()) <= 1 && st !== 'fall');
      // sitting on a (simulated) window
      const fx0 = feetX(), py = floorY() + FEET * scale - 220;
      setPlatforms([{ id: 7, wx: fx0 - 200, x1: fx0 - 200, x2: fx0 + 200, y: py }]);
      pos.y = floorY() - 330; vel.y = 0; sendPos(); setState('fall'); await wait(1.6);
      check('lands on a window edge', !!support && Math.abs(pos.y + FEET * scale - py) <= 1 && st === 'idle', { feet: pos.y + FEET * scale, edge: py, st });
      check('sits with legs dangling', p.crouch > 0.9 && p.dangle > 0.9, { crouch: p.crouch, dangle: p.dangle });
      bubble.classList.remove('show'); stopVoice(); await mate.test.shot('07b-sit-on-window');
      const xb = pos.x;
      setPlatforms([{ id: 7, wx: fx0 - 140, x1: fx0 - 140, x2: fx0 + 260, y: py - 40 }]); await wait(0.3);
      const eM = await mate.test.env();
      check('follows the window when it moves', Math.abs(pos.x - xb - 60) < 1 && Math.abs(eM.y + FEET * scale - (py - 40)) <= 1, { dx: pos.x - xb, winY: eM.y });
      setPlatforms([]); await wait(1.5);
      check('falls to the floor when the window goes away', !support && Math.abs(pos.y - floorY()) <= 1 && st !== 'fall');
      const hi = await mate.test.helper();
      check('window tracker is running', hi.lines > 0, hi);
      stopVoice(); bubble.classList.remove('show');
      const eS = await mate.test.scale(1.35); await wait(0.6);
      check('resize keeps window size right', eS.w === Math.round(W * 1.35) && eS.h === Math.round(H * 1.35), eS);
      await mate.test.shot('08-large');
      await mate.test.scale(1); await wait(0.4);
      stopVoice();
      const sw = await mate.test.switchChar('pip'); await wait(1.0);
      check('switch to sprite character', sw && character.id === 'pip' && !!sprites.idle, Object.keys(sprites));
      await mate.test.shot('09-pip-greet');
      stopVoice(); bubble.classList.remove('show'); setState('idle'); await wait(1.2);
      check('sprite hit test', hit((W / 2) * scale, (FEET - 60) * scale));
      await mate.test.shot('10-pip-idle');
      nap(); await wait(1.8); await mate.test.shot('11-pip-sleep');
      stopVoice();
      if (await mate.test.switchChar('frieren')) {
        await wait(1.2);
        check('custom character loads all poses', ['idle', 'blink', 'talk', 'happy', 'sleep', 'drag', 'walk', 'sit'].every(k => sprites[k]), Object.keys(sprites));
        await mate.test.shot('20-c-greet');
        if (character.sounds && character.sounds.click) {
          stopVoice(); await say('click'); await wait(0.5);
          let peak = 0; for (let i = 0; i < 25; i++) { peak = Math.max(peak, talkLevel); await wait(0.04); }
          check('voice clip plays and drives the mouth', !!clipSource && peak > 0.2, { peak, caption: bubble.textContent });
          await mate.test.shot('20b-c-clip');
        }
        stopVoice(); bubble.classList.remove('show'); talking = false; setState('idle'); nextAct = now() + 999; await wait(1.9);
        await mate.test.shot('21-c-idle');
        talking = true; talkUntil = now() + 5; await wait(0.12); let sawTalk = false;
        for (let i = 0; i < 30 && !sawTalk; i++) { if (spriteKey() === 'talk') sawTalk = true; await wait(0.03); }
        check('custom character mouth moves', sawTalk); if (sawTalk) await mate.test.shot('22-c-talk'); talking = false;
        walkTarget = pos.x + 120; facing = 1; setState('walk'); await wait(0.8); await mate.test.shot('23-c-walk'); await wait(1.4);
        setState('drag'); dragAng = 0.2; await wait(0.1); await mate.test.shot('24-c-drag'); setState('idle');
        const fx1 = feetX(), py1 = floorY() + FEET * scale - 240;
        setPlatforms([{ id: 9, wx: fx1 - 200, x1: fx1 - 200, x2: fx1 + 200, y: py1 }]);
        pos.y = floorY() - 340; vel.y = 0; sendPos(); setState('fall'); await wait(1.6);
        stopVoice(); bubble.classList.remove('show'); talking = false; await wait(0.2);
        check('custom character sits on a window', !!support && spriteKey() === 'sit', spriteKey());
        await mate.test.shot('25-c-sit');
        nap(); await wait(1.2); stopVoice(); bubble.classList.remove('show'); await mate.test.shot('26-c-sleep');
        setPlatforms([]); await wait(1.2);
      }
      stopVoice(); setPlatforms([]);
      if (await mate.test.switchChar('kiko')) {
        await wait(1.0);
        check('bone character loads all layers', character.type === 'rig' && Object.keys(rigImgs).length === character.rig.parts.length, Object.keys(rigImgs).length);
        stopVoice(); bubble.classList.remove('show'); talking = false; setState('idle'); nextAct = now() + 999; await wait(1.9);
        check('bone character hit test', hit((W / 2) * scale, (FEET - 120) * scale));
        await mate.test.shot('30-rig-idle');
        setState('wave'); talking = true; talkUntil = now() + 3; await wait(0.55); await mate.test.shot('31-rig-wave'); talking = false; await wait(1.3);
        walkTarget = pos.x - 140; facing = -1; setState('walk'); await wait(0.52); await mate.test.shot('32-rig-walk'); await wait(0.17); await mate.test.shot('32b-rig-walk'); await wait(1.8);
        setState('spell'); await wait(1.3); await mate.test.shot('33-rig-spell'); await wait(1.4);
        setState('drag'); dragAng = 0.3; await wait(0.3); dragAng = 0.3; await wait(0.03); await mate.test.shot('34-rig-drag'); setState('idle');
        const fx2 = feetX(), py2 = floorY() + FEET * scale - 240;
        setPlatforms([{ id: 11, wx: fx2 - 200, x1: fx2 - 200, x2: fx2 + 200, y: py2 }]);
        pos.y = floorY() - 340; vel.y = 0; sendPos(); setState('fall'); await wait(0.12); await mate.test.shot('35-rig-fall'); await wait(1.6);
        stopVoice(); bubble.classList.remove('show'); talking = false; await wait(0.3);
        check('bone character sits on a window', !!support && p.dangle > 0.9);
        await mate.test.shot('36-rig-sit');
        nap(); await wait(1.4); stopVoice(); bubble.classList.remove('show'); await mate.test.shot('37-rig-sleep');
        setPlatforms([]); await wait(1.2);
      }
      const ed = await mate.test.editor();
      check('joint editor loads, moves a joint and saves', ed.layers === 15 && ed.before !== ed.after && ed.saved && ed.savedFile, ed);
      check('no script errors', errors.length === 0, errors);
    } catch (e) { failed.push('exception: ' + e.message); console.log('EXCEPTION', e.stack); }
    stopVoice();
    mate.test.done({ failed, checks, voiceStats });
  }
})();
