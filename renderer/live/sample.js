// Sample model: a plain dress-form figure that shows how each engine helper is used. Not selectable in the app.
(function () {
  const C = { line: '#5b3d3a', skin: '#fbdcc8', skinSh: '#eeb9a2', hair: '#8b6b5a', hairD: '#6d5145', top: '#f3efe6', skirt: '#6f8fa8', skirtD: '#557188', shoe: '#4a3b3b' };
  Live.register('sample', {
    init(m, L) {
      m.side = [-1, 1].map((s) => new L.Chain({ stiff: 0.08 }));
      m.back = [-2, -1, 0, 1, 2].map(() => new L.Chain({ stiff: 0.06 }));
      m.skirt = new L.Skirt({ len: 88, top: 24, hem: 50, topY: -26 });
    },
    motions: {
      wave: { dur: 1.8, pose(g, t) { const k = Live.env(t, 1.8, 0.3, 0.5); Live.arm(g, 'R', Live.lerp(0.16, 1.25, k), 0.25, Live.lerp(0.1, 2.75 + Math.sin(t * 12) * 0.33, k), 0.25); g.smileEye = k; g.hands.R = 'open'; } },
      wake: { dur: 2.6, pose(g, t) { const k = Live.env(t - 0.5, 1.8, 0.6, 0.6); Live.arm(g, 'L', Live.lerp(0.2, 2.7, k), 0.2, Live.lerp(0.2, 3.3, k), 0.2); Live.arm(g, 'R', Live.lerp(0.2, 2.7, k), 0.2, Live.lerp(0.2, 3.3, k), 0.2); g.eyeL = g.eyeR = t < 1.7 ? 0.05 : 1; g.mouth = k * 0.8; } },
      dropLow: { dur: 1.0, pose(g, t) { const k = Live.env(t, 1, 0.1, 0.4); g.smileEye = k; Live.arm(g, 'L', 0.9 * k + 0.1, 0.1, 1.4 * k, 0.1); Live.arm(g, 'R', 0.9 * k + 0.1, 0.1, 1.4 * k, 0.1); } },
      dropHigh: { dur: 2.6, pose(g, t) { const k = Live.env(t, 2.6, 0.12, 0.7); Live.leg(g, 'L', 1.2 * k, 2.3 * k, 0.15); Live.leg(g, 'R', 1.2 * k, 2.3 * k, 0.15); g.bodyPitch = 0.3 * k; g.roll += Math.sin(t * 9) * 0.12 * k; g.browForm = -k; g.form = -0.6 * k; } },
      special: { dur: 2.2, pose(g, t, I, A) { const k = Live.env(t, 2.2); Live.arm(g, 'L', Live.lerp(0.2, 2.3, k), 0.2, Live.lerp(0.2, 2.8, k), 0.2); Live.arm(g, 'R', Live.lerp(0.2, 2.3, k), 0.2, Live.lerp(0.2, 2.8, k), 0.2); g.smileEye = k; g.form = 1; g.hands.L = g.hands.R = 'open'; } },
    },
    draw(ctx, r, L) {
      const { head: H, face: F, body: B, S, mem: m, legs, arms, D } = r, br = r.breath * 1.2;
      // back hair
      m.back.forEach((c, i) => { const x = (i - 2) * 17, p = c.update([H(x, -20, -22), H(x * 1.15, 20, -26), H(x * 1.25, 60, -24), H(x * 1.2, 95, -20)], S); L.ribbon(ctx, p, [15, 16, 13, 2], C.hairD, C.line, 1.4); });
      // legs, far one first
      for (const k of ['L', 'R'].sort((a, b) => legs[a].z - legs[b].z)) {
        const l = legs[k]; L.limb(ctx, l.j, [12, 11, 9.5, 8, 9, 8, 5.5], C.skin, C.line);
        L.ribbon(ctx, [l.ankle, L.lerpP(l.ankle, l.toe, 0.6), l.toe], [7, 8, 5], C.shoe, C.line);
      }
      const armD = (k) => { const a = arms[k]; L.limb(ctx, a.j, [7.5, 6.5, 5.5, 5, 4.2], C.skin, C.line); L.hand(ctx, a, r.hands[k], { skin: C.skin, line: C.line, size: 0.95 }); L.limbPart(ctx, a.j, 0, 0.3, [10, 11], C.top, C.line); };
      for (const k of ['L', 'R']) if (!arms[k].front) armD(k);
      m.skirt.update(r, S); m.skirt.path(ctx, 2); L.ink(ctx, C.skirt, C.line);
      L.shape(ctx, B, [[-9, -334, 0], [-34, -326, 0], [-31, -290, 6], [-23, -252, 4], [-25, -228, 4], [25, -228, 4], [23, -252, 4], [31, -290, 6], [34, -326, 0], [9, -334, 0]].map((p) => [p[0] * (1 + br * 0.01), p[1], p[2]]), C.top, C.line);
      // neck
      const n0 = B(0, -326, 0), n1 = H(0, 34, -4); L.ribbon(ctx, [n0, L.lerpP(n0, n1, 0.5), n1], 8.5, C.skinSh, C.line);
      // head
      L.shape(ctx, H, [[0, 52, 22], [-20, 42, 14], [-40, 18, 2], [-46, -10, 0], [-40, -40, 0], [0, -56, 0], [40, -40, 0], [46, -10, 0], [40, 18, 2], [20, 42, 14]], C.skin, C.line);
      L.blush(ctx, r, { x: 27, y: 22, r: 11, color: 'rgba(255,120,120,.6)', lines: '#e0605f' });
      for (const s of [-1, 1]) { L.eye(ctx, r, s, { x: 20, y: 6, w: 10.5, h: 12.5, lash: '#3a2430', iris: ['#2f4a63', '#5f8fb3', '#bfe0ee'], lashW: 3.6, crease: 1 }); L.brow(ctx, r, s, { x: 20, y: -16, w: 9, color: C.hairD }); }
      const no = F(0, 19); ctx.beginPath(); ctx.moveTo(no[0], no[1]); ctx.lineTo(no[0] + 1.5, no[1] + 1.5); L.ink(ctx, null, C.skinSh, 1.4);
      L.mouth(ctx, r, { y: 31, w: 7, line: '#8a3b3f' });
      // front hair: cap with fringe
      L.shape(ctx, H, [[-49, 8, 6, 1], [-52, -24, 0], [-34, -56, 0], [0, -64, 0], [34, -56, 0], [52, -24, 0], [49, 8, 6, 1], [40, -12, 30], [28, 0, 38, 1], [22, -20, 40], [8, -4, 44, 1], [0, -22, 44], [-14, -3, 43, 1], [-22, -20, 40], [-32, 2, 36, 1], [-40, -12, 30]], C.hair, C.line);
      [-1, 1].forEach((s, i) => { const p = m.side[i].update([H(s * 46, -14, 10), H(s * 50, 15, 12), H(s * 48, 45, 12), H(s * 44, 66, 12)], S); L.ribbon(ctx, p, [6, 8, 6, 1], C.hair, C.line, 1.4); });
      for (const k of ['L', 'R']) if (arms[k].front) armD(k);
      return { special: H(0, -80, 0) };
    },
  });
})();
