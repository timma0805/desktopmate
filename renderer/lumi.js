// Lumi the lantern mage - an original character drawn entirely in code.
// drawLumi(ctx, p, t): ctx origin is at her feet (y is negative going up).
// Returns the star lantern's position in canvas pixels (for sparkles).
(function () {
  const C = {
    skin: '#eebd94', skinShade: '#d99f77', hair: '#27304f', hairHi: '#3a4670', streak: '#3fc1b0',
    hat: '#5b3a7a', hatDark: '#472b63', band: '#e8b23a', tunic: '#2f8f8a', tunicDark: '#237471',
    cloak: '#3b2f5c', cloakIn: '#6a4f8f', scarf: '#f0c24b', scarfDark: '#d9a52e', boot: '#4a3327',
    wood: '#8a5a34', gold: '#f2c24e', star: '#fff3b0', eye: '#3a2418', iris: '#e09a2b', mouth: '#8c2f3a',
    line: '#2a2340',
  };

  function ell(ctx, x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot || 0, 0, Math.PI * 2); }
  function star(ctx, x, y, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (rot || 0) - Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
      ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  }
  window.drawStarShape = star;

  function arm(ctx, sx, sy, side, a, len) {
    const hx = sx + side * Math.sin(a) * len, hy = sy + Math.cos(a) * len;
    ctx.strokeStyle = C.tunicDark; ctx.lineWidth = 14; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = C.tunic; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.fillStyle = C.skin; ell(ctx, hx, hy, 7, 7); ctx.fill();
    return { x: hx, y: hy };
  }

  function eye(ctx, x, y, p) {
    ctx.lineCap = 'round'; ctx.strokeStyle = C.eye; ctx.lineWidth = 3.2;
    if (p.eyeMode === 'happy') { ctx.beginPath(); ctx.moveTo(x - 8, y + 3); ctx.quadraticCurveTo(x, y - 9, x + 8, y + 3); ctx.stroke(); return; }
    if (p.eyeMode === 'closed' || p.eyeOpen < 0.18) { ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.quadraticCurveTo(x, y + 6, x + 8, y); ctx.stroke(); return; }
    const o = p.eyeOpen, wide = p.eyeMode === 'wide';
    const lx = x + p.lookX, ly = y + p.lookY;
    ctx.fillStyle = '#fff'; ell(ctx, x, y, 9.5, 12.5 * o); ctx.fill();
    ctx.fillStyle = C.eye; ell(ctx, lx, ly, wide ? 5 : 8, (wide ? 6 : 11) * o); ctx.fill();
    if (!wide) { ctx.fillStyle = C.iris; ell(ctx, lx, ly + 3.5 * o, 5.2, 5.5 * o); ctx.fill(); }
    ctx.fillStyle = '#fff'; ell(ctx, lx - 2.6, ly - 4.5 * o, 2.6, 2.6 * o); ctx.fill();
    ctx.strokeStyle = C.eye; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(x - 10, y - 9 * o); ctx.quadraticCurveTo(x, y - 15 * o, x + 10, y - 9 * o); ctx.stroke();
  }

  window.drawLumi = function (ctx, p, t) {
    const breathe = Math.sin(t * 2.2) * 1.2;
    const sway = Math.sin(t * 1.3);
    const c = p.crouch, drop = c * 30;
    const wp = p.walkPhase, walking = p.walking;
    let starPos = null;

    ctx.save();
    if (p.hanging) { ctx.translate(0, -215); ctx.rotate(p.bodyRot); ctx.translate(0, 215); }
    else ctx.rotate(p.bodyRot);
    ctx.scale(1 + p.squash * 0.6, 1 - p.squash);
    if (walking) ctx.translate(0, -Math.abs(Math.sin(wp)) * 4);

    // cloak (back)
    ctx.save(); ctx.translate(0, drop);
    ctx.fillStyle = C.cloak;
    ctx.beginPath();
    ctx.moveTo(-26, -104); ctx.lineTo(26, -104);
    ctx.quadraticCurveTo(46 + sway * 2, -70, 48 + sway * 4, -28 - c * 8);
    ctx.quadraticCurveTo(36, -20, 24, -27 - c * 8); ctx.quadraticCurveTo(12, -19, 0, -26 - c * 8);
    ctx.quadraticCurveTo(-12, -19, -24, -27 - c * 8); ctx.quadraticCurveTo(-36, -20, -48 + sway * 4, -28 - c * 8);
    ctx.quadraticCurveTo(-46 + sway * 2, -70, -26, -104);
    ctx.fill();
    ctx.restore();

    // legs and boots
    for (const side of [-1, 1]) {
      const dg = p.dangle || 0;
      let bx = side * (13 + c * 12 * (1 - dg)) + Math.sin(t * 2.4 + side * 1.3) * 2.5 * dg, by = -6 + dg * 17, lift = 0;
      if (walking) { const s = Math.sin(wp + (side > 0 ? Math.PI : 0)); bx += s * 7; lift = Math.max(0, s) * 7; }
      if (p.hanging) { bx += Math.sin(t * 7 + side) * 3 - p.bodyRot * 20; }
      ctx.strokeStyle = '#f4ead6'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(side * 12, -40 + drop); ctx.lineTo(bx, by - lift - 4); ctx.stroke();
      ctx.fillStyle = C.boot; ell(ctx, bx + side * 2, by - lift, 11, 7.5); ctx.fill();
    }

    ctx.save(); ctx.translate(0, drop);
    // tunic
    ctx.fillStyle = C.tunic;
    ctx.beginPath();
    ctx.moveTo(-22, -102 + breathe * 0.4); ctx.lineTo(22, -102 + breathe * 0.4);
    ctx.quadraticCurveTo(34, -66, 37, -36); ctx.quadraticCurveTo(0, -27, -37, -36); ctx.quadraticCurveTo(-34, -66, -22, -102 + breathe * 0.4);
    ctx.fill();
    ctx.strokeStyle = '#f4ead6'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-36, -39); ctx.quadraticCurveTo(0, -30, 36, -39); ctx.stroke();
    ctx.fillStyle = C.gold; star(ctx, 0, -66, 6, 0); ctx.fill();

    // staff arm (viewer's left) + staff
    const hl = arm(ctx, -24, -97 + breathe * 0.4, -1, p.armL, 38);
    ctx.save();
    ctx.translate(hl.x, hl.y); ctx.rotate(p.staffRot);
    ctx.strokeStyle = C.wood; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -118); ctx.lineTo(0, 58); ctx.stroke();
    ctx.strokeStyle = C.gold; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, -134, 16, Math.PI * 1.72, Math.PI * 1.28); ctx.stroke();
    const g = p.glow, pulse = 1 + Math.sin(t * 4) * 0.08;
    const grad = ctx.createRadialGradient(0, -134, 0, 0, -134, 30 * g * pulse + 6);
    grad.addColorStop(0, 'rgba(255,240,160,0.85)'); grad.addColorStop(1, 'rgba(255,240,160,0)');
    ctx.fillStyle = grad; ell(ctx, 0, -134, 30 * g * pulse + 6, 30 * g * pulse + 6); ctx.fill();
    ctx.fillStyle = C.star; ctx.strokeStyle = C.gold; ctx.lineWidth = 1.5;
    star(ctx, 0, -134, 9 + g * 2, t * 0.8); ctx.fill(); ctx.stroke();
    const m = ctx.getTransform(); starPos = { x: m.e + m.c * -134, y: m.f + m.d * -134 };
    ctx.fillStyle = C.skin; ell(ctx, 0, 0, 7.5, 7.5); ctx.fill();
    ctx.restore();

    // scarf
    ctx.fillStyle = C.scarfDark;
    ctx.beginPath(); ctx.moveTo(12, -100); ctx.quadraticCurveTo(26 + sway * 3, -84, 20 + sway * 5, -64); ctx.lineTo(31 + sway * 5, -66); ctx.quadraticCurveTo(34 + sway * 3, -86, 24, -102); ctx.fill();
    ctx.fillStyle = C.scarf;
    ctx.beginPath(); ctx.roundRect(-27, -110 + breathe * 0.5, 54, 15, 7.5); ctx.fill();

    // head
    ctx.save();
    ctx.translate(0, -150 + breathe); ctx.rotate(p.headRot);
    ctx.fillStyle = C.hair;
    ell(ctx, 0, 6, 58, 53); ctx.fill();
    ell(ctx, -45, 38, 15, 13); ctx.fill(); ell(ctx, 45, 38, 15, 13); ctx.fill();
    ctx.fillStyle = C.skin; ell(ctx, 0, 2, 49, 45); ctx.fill();
    ctx.fillStyle = 'rgba(255,110,110,0.33)'; ell(ctx, -31, 19, 9, 5.5); ctx.fill(); ell(ctx, 31, 19, 9, 5.5); ctx.fill();
    eye(ctx, -19, 7, p); eye(ctx, 19, 7, p);
    // mouth
    const mx = p.lookX * 0.5, my = 27 + p.lookY * 0.4;
    if (p.mouth > 0.12) { ctx.fillStyle = C.mouth; ell(ctx, mx, my, 5.5 - p.mouth * 1.2, 1.5 + p.mouth * 6); ctx.fill(); }
    else { ctx.strokeStyle = C.mouth; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(mx - 5, my - 1); ctx.quadraticCurveTo(mx, my + (p.eyeMode === 'wide' ? -2 : 4), mx + 5, my - 1); ctx.stroke(); }
    // fringe
    ctx.fillStyle = C.hair;
    ctx.beginPath();
    ctx.moveTo(-52, 14); ctx.quadraticCurveTo(-60, -40, 0, -46); ctx.quadraticCurveTo(60, -40, 52, 14);
    ctx.quadraticCurveTo(48, -4, 40, -14); ctx.lineTo(33, -3); ctx.lineTo(24, -17); ctx.lineTo(13, -4); ctx.lineTo(2, -18);
    ctx.lineTo(-10, -5); ctx.lineTo(-21, -17); ctx.lineTo(-32, -3); ctx.lineTo(-40, -14); ctx.quadraticCurveTo(-48, -4, -52, 14);
    ctx.fill();
    ctx.fillStyle = C.streak;
    ctx.beginPath(); ctx.moveTo(15, -32); ctx.lineTo(27, -32); ctx.lineTo(24, -17); ctx.lineTo(13, -4); ctx.closePath(); ctx.fill();
    // hat
    ctx.save();
    ctx.translate(0, -31); ctx.rotate(-0.07 + p.hatDroop * 0.12);
    ctx.fillStyle = C.hatDark; ell(ctx, 0, 0, 84, 17); ctx.fill();
    const tipX = 36 + sway * 3 + p.hatDroop * 14, tipY = -104 + p.hatDroop * 26;
    ctx.fillStyle = C.hat;
    ctx.beginPath(); ctx.moveTo(-48, -4); ctx.quadraticCurveTo(-30, -66, tipX, tipY); ctx.quadraticCurveTo(34, -52, 48, -4); ctx.quadraticCurveTo(0, 12, -48, -4); ctx.fill();
    ctx.strokeStyle = C.band; ctx.lineWidth = 9; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(-46, -9); ctx.quadraticCurveTo(0, 7, 46, -9); ctx.stroke();
    ctx.strokeStyle = C.gold; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.lineTo(tipX + 3 + sway * 2, tipY + 15); ctx.stroke();
    ctx.fillStyle = C.gold; star(ctx, tipX + 3 + sway * 2, tipY + 19, 5.5, sway * 0.4); ctx.fill();
    ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(-22, -4, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.band; ctx.beginPath(); ctx.arc(-19.5, -5, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.restore(); // head

    // free arm (viewer's right)
    arm(ctx, 24, -97 + breathe * 0.4, 1, p.armR, 38);
    ctx.restore(); // drop
    ctx.restore();
    return starPos;
  };

  // small tray icon: hat and star
  window.makeTrayIcon = function () {
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const x = cv.getContext('2d');
    x.fillStyle = C.hatDark; x.beginPath(); x.ellipse(16, 24, 15, 5, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = C.hat; x.beginPath(); x.moveTo(6, 23); x.quadraticCurveTo(12, 6, 24, 3); x.quadraticCurveTo(22, 14, 26, 23); x.closePath(); x.fill();
    x.fillStyle = C.band; x.fillRect(7, 19, 19, 4);
    x.fillStyle = C.gold; star(x, 25, 8, 5, 0); x.fill();
    return cv.toDataURL('image/png');
  };
})();
