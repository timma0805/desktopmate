// 2D skeleton animation: a character made of layers joined at pivot points.
// Every layer image has the same canvas size, so a joint is just an [x, y] point on that canvas.
// Layers with these names are animated as bones; any other layer follows its parent (and can sway):
//   body, head, arm_l, forearm_l, arm_r, forearm_r, leg_l, shin_l, leg_r, shin_r
//   eyes_open, eyes_closed, mouth_closed, mouth_open   (swapped, not rotated)
// "_l" is the side on the viewer's left.
(function () {
  const DEG = 180 / Math.PI;
  function about(m, x, y, rad) { return m.translate(x, y).rotate(rad * DEG).translate(-x, -y); }

  // ctx origin is at the character's feet. Returns nothing; draws all layers.
  window.drawRig = function (ctx, rig, imgs, p, t, s) {
    const [cw, ch] = rig.canvas, ground = rig.ground || ch, cx = rig.centerX || cw / 2;
    const top = rig.top || 0;
    const k = (rig.height || 290) / (ground - top);
    const by = {}; for (const part of rig.parts) by[part.name] = part;
    const piv = (n, d) => (by[n] && by[n].pivot) || d;
    const sw = Math.sin(p.walkPhase), walk = p.walking, hang = p.hanging, st = s.st;
    const hipY = ((piv('leg_l', [cx, ground * 0.7])[1] + piv('leg_r', [cx, ground * 0.7])[1]) / 2);
    const raiseR = p.armR - 0.15, raiseL = p.armL - 0.45;

    // joint angles in radians (positive = clockwise on screen)
    const A = {
      body: Math.sin(t * 1.1) * 0.012 + (walk ? sw * 0.03 : 0),
      head: p.headRot * 1.5 + (walk ? -sw * 0.03 : 0),
      arm_l: hang ? 2.55 + Math.sin(t * 6) * 0.08 : raiseL + Math.sin(t * 1.4) * 0.03 + (walk ? -sw * 0.45 : 0) + (st === 'fall' ? 1.6 : 0),
      arm_r: hang ? -2.55 + Math.sin(t * 6 + 1) * 0.08 : -raiseR - Math.sin(t * 1.4 + 0.7) * 0.03 + (walk ? -sw * 0.45 : 0),
      forearm_l: hang ? -0.25 : (raiseL > 0.5 ? 0.45 : 0.06) + (walk ? 0.2 : 0),
      forearm_r: hang ? 0.25 : (raiseR > 1 ? 0.55 + Math.sin(s.stT * 15) * 0.25 : -0.06) - (walk ? 0.2 : 0),
      leg_l: 0, leg_r: 0, shin_l: 0, shin_r: 0,
    };
    if (walk) {
      A.leg_l = sw * 0.42; A.leg_r = -sw * 0.42;
      A.shin_l = Math.max(0, -Math.cos(p.walkPhase)) * 0.55; A.shin_r = Math.max(0, Math.cos(p.walkPhase)) * 0.55;
    } else if (hang || st === 'fall') {
      const d = -p.bodyRot * 0.7;
      A.leg_l = d + Math.sin(t * 7) * 0.07 + 0.06; A.leg_r = d + Math.sin(t * 7 + 2) * 0.07 - 0.06;
      A.shin_l = 0.15; A.shin_r = 0.15;
    } else if (p.dangle > 0.01) {
      A.leg_l = Math.sin(t * 2.4) * 0.13 * p.dangle; A.leg_r = Math.sin(t * 2.4 + 2.1) * 0.13 * p.dangle;
      A.shin_l = (0.12 + Math.sin(t * 2.4 + 0.6) * 0.12) * p.dangle; A.shin_r = (0.12 + Math.sin(t * 2.4 + 2.7) * 0.12) * p.dangle;
    }

    // root: whole-body lean, squash, bounce, sitting drop
    let root = new DOMMatrix();
    root = about(root, cx, hang ? top : ground, p.bodyRot);
    root = root.translate(cx, ground).scale(1 + p.squash * 0.6, 1 - p.squash).translate(-cx, -ground);
    const bob = Math.sin(t * 2.2) * 1.4 / k + (walk ? -Math.abs(sw) * 5 / k : 0);
    const sitDrop = p.dangle * (ground - hipY) + p.crouch * (1 - p.dangle) * 8 / k;
    const legRoot = root.translate(0, sitDrop);          // legs do not breathe
    const bodyRoot = root.translate(0, sitDrop + bob);

    const world = {};
    function matrix(part) {
      if (world[part.name]) return world[part.name];
      const parent = part.parent && by[part.parent];
      let m;
      if (parent) m = matrix(parent);
      else m = part.name.startsWith('leg') || part.name.startsWith('shin') ? legRoot : bodyRoot;
      // legs hang from the body but skip its breathing motion
      if (part.name.startsWith('leg') && parent && parent.name === 'body') m = about(legRoot, ...piv('body', [cx, hipY]), A.body * 0.3);
      let ang = A[part.name];
      if (ang === undefined) {
        const sway = part.sway || 0;
        ang = sway ? Math.sin(t * 1.7 + (part.pivot ? part.pivot[0] * 0.05 : 0)) * sway - p.bodyRot * sway * 3 + (walk ? sw * sway * 0.8 : 0) : 0;
      }
      if (ang && part.pivot) m = about(m, part.pivot[0], part.pivot[1], ang);
      return (world[part.name] = m);
    }

    const eyesClosed = p.eyeMode === 'closed' || p.eyeMode === 'happy' || p.eyeOpen < 0.2;
    const mouthOpen = p.mouth > 0.3;
    ctx.save();
    ctx.scale(k, k); ctx.translate(-cx, -ground);
    for (const part of rig.parts) {
      const img = imgs[part.name];
      if (!img) continue;
      if (part.name === 'eyes_open' && eyesClosed && imgs.eyes_closed) continue;
      if (part.name === 'eyes_closed' && !eyesClosed) continue;
      if (part.name === 'mouth_open' && !mouthOpen) continue;
      if (part.name === 'mouth_closed' && mouthOpen && imgs.mouth_open) continue;
      const m = matrix(part);
      ctx.save(); ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
      if (part.offset) { const sc = part.scale || 1; ctx.drawImage(img, part.offset[0], part.offset[1], img.naturalWidth * sc, img.naturalHeight * sc); }
      else ctx.drawImage(img, 0, 0, cw, ch);
      ctx.restore();
    }
    ctx.restore();
  };
})();
