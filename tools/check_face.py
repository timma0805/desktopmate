"""Checks a live character's face against her design picture, and how her head turns.

    python tools/check_face.py <id>            run from the project folder; needs opencv-python and numpy

It renders the head (tools/preview.js), lines the design picture up with it and writes to test-out/:
  face-<id>.png   design | app | half-and-half | difference (white = identical)
  turn-<id>.png   how far every part moves, in picture px, from the rest pose to turnL, turnR, lookup, lookdown.
                  A good turn is one smooth hill: fringe a little more than the face, the face as one piece, the outline least,
                  the body the other way. A step inside the face or between fringe and face means parts slide over each other.
and prints: how different the face area is, and how far face and fringe move each way (they should be about equal left and right)."""
import os, subprocess, sys
import cv2
import numpy as np

cid = sys.argv[1]; root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); C = 460; BG = (242, 237, 233)
names = ['design', 'turnL', 'halfL', 'idle', 'halfR', 'turnR', 'lookup', 'lookdown']
p = subprocess.run(f'npx electron tools/preview.js {cid} --face --only {",".join(names)}', cwd=root, shell=True, capture_output=True, text=True)
if 'wrote' not in p.stdout: sys.exit(p.stdout + p.stderr)
sheet = cv2.imread(f'{root}/test-out/preview/{cid}-face-design.png')[:, :, :3]
cell = lambda n: sheet[(names.index(n) // 4) * C:(names.index(n) // 4 + 1) * C, (names.index(n) % 4) * C:(names.index(n) % 4 + 1) * C].copy()
gray = lambda i: cv2.cvtColor(i, cv2.COLOR_BGR2GRAY)
app = cell('design'); FACE = (slice(228, 316), slice(178, 290))

# ---------------------------------------------------------------- the face against the design
d = cv2.imread(f'{root}/characters/{cid}/source/design.png', cv2.IMREAD_UNCHANGED)
if d.shape[2] == 4: a = d[:, :, 3:] / 255.; d = (d[:, :, :3] * a + np.array(BG) * (1 - a)).astype(np.uint8)
sift = cv2.SIFT_create(3000); kr, fr = sift.detectAndCompute(gray(app), None); best = (0, None); d = d[:d.shape[0] // 2]      # the head is in the upper half
for k in (.5, .75):
    kd, fd = sift.detectAndCompute(cv2.resize(gray(d), None, fx=k, fy=k, interpolation=cv2.INTER_AREA), None)
    g = [m for m, n in cv2.BFMatcher().knnMatch(fr, fd, k=2) if m.distance < .75 * n.distance]
    if len(g) < 8: continue
    M, ok = cv2.estimateAffinePartial2D(np.float32([kd[m.trainIdx].pt for m in g]) / k, np.float32([kr[m.queryIdx].pt for m in g]), ransacReprojThreshold=2., maxIters=8000)
    if ok is not None and ok.sum() > best[0]: best = (int(ok.sum()), M)
n, M = best
if n < 25: print(f'{cid}: only {n} matching points: the head does not look like the design (picture may be misaligned)')
des = cv2.warpAffine(d, M, (C, C), flags=cv2.INTER_AREA, borderValue=BG); e = np.abs(cv2.GaussianBlur(des, (3, 3), 0).astype(int) - cv2.GaussianBlur(app, (3, 3), 0).astype(int)).max(2)
print(f'{cid}: {n} matching points, rotation {np.degrees(np.arctan2(M[1, 0], M[0, 0])):.2f} deg; face area: mean difference {e[FACE].mean():.1f} of 255, {100 * (e[FACE] > 40).mean():.1f}% of it clearly different')
Z = 2; big = cv2.warpAffine(d, M * Z, (C * Z, C * Z), flags=cv2.INTER_AREA, borderValue=BG); up = cv2.resize(app, (C * Z, C * Z), interpolation=cv2.INTER_CUBIC)
df = cv2.cvtColor(255 - np.clip(np.abs(big.astype(int) - up.astype(int)).max(2) * 1.6, 0, 255).astype(np.uint8), cv2.COLOR_GRAY2BGR); crop = lambda i: i[150:760, 60:860]
G = np.vstack([np.hstack([crop(big), crop(up)]), np.hstack([crop(cv2.addWeighted(big, .5, up, .5, 0)), crop(df)])])
for t, q in (('DESIGN', (8, 24)), ('APP', (808, 24)), ('HALF AND HALF', (8, 634)), ('DIFFERENCE', (808, 634))): cv2.putText(G, t, q, cv2.FONT_HERSHEY_SIMPLEX, .7, (60, 60, 60), 2)
cv2.imwrite(f'{root}/test-out/face-{cid}.png', G)

# ---------------------------------------------------------------- the turn
bg = np.abs(app.astype(int) - np.array(BG)).max(2) < 6; bg = cv2.morphologyEx(bg.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)) > 0
dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); dis.setFinestScale(0); rows = []; F = {}
for nme, ax in (('turnL', 0), ('turnR', 0), ('lookup', 1), ('lookdown', 1)):
    f = cv2.medianBlur(dis.calc(gray(app), gray(cell(nme)), None), 5); u = f[:, :, ax]; F[nme] = u
    col = cv2.addWeighted(cv2.applyColorMap((np.clip((u + 24) / 48, 0, 1) * 255).astype(np.uint8), cv2.COLORMAP_JET), .55, cv2.cvtColor(gray(app), cv2.COLOR_GRAY2BGR), .45, 0); col[bg] = BG
    col = cv2.resize(col, None, fx=1.7, fy=1.7, interpolation=cv2.INTER_LINEAR)
    for y in range(100, 440, 26):
        for x in range(60, 440, 34):
            if bg[y - 3:y + 4, x - 3:x + 4].any(): continue
            for c, w in (((255, 255, 255), 2), ((0, 0, 0), 1)): cv2.putText(col, f'{np.median(u[y - 4:y + 5, x - 4:x + 5]):.0f}', (int(x * 1.7) - 10, int(y * 1.7) + 5), cv2.FONT_HERSHEY_SIMPLEX, .5, c, w)
    cv2.putText(col, nme, (10, 54), cv2.FONT_HERSHEY_SIMPLEX, .8, (40, 40, 40), 2); rows.append(col)
cv2.imwrite(f'{root}/test-out/turn-{cid}.png', np.vstack([np.hstack(rows[:2]), np.hstack(rows[2:])]))
part = lambda y0, y1, x0=195, x1=270: {k: float(np.median(v[y0:y1, x0:x1])) for k, v in F.items()}
for t, r in (('fringe', part(170, 215)), ('lower face', part(280, 312)), ('body', part(425, 455))): print(f'  {t:10s}', '  '.join(f'{k} {v:+.1f}' for k, v in r.items()))
print(f'  pictures: test-out/face-{cid}.png, test-out/turn-{cid}.png')
