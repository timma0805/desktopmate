# Rebuilds Nemu's derived layers from the painted ones. Run from the project folder:  python tools/prep/nemu_prep.py
# The painted layers are never changed; every derived layer gets its own name.
from PIL import Image, ImageDraw, ImageFilter
import numpy as np, cv2
D = 'characters/nemu/parts/'
def load(n): return np.array(Image.open(D + n + '.png').convert('RGBA')).astype(np.float32)
def save(n, a): Image.fromarray(np.clip(a, 0, 255).astype('uint8')).save(D + n + '.png')
def smooth(t): t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)
def poly(size, pts, blur=0.7):  # anti-aliased polygon mask, 0..1
    s = 4; m = Image.new('L', (size[0] * s, size[1] * s), 0); ImageDraw.Draw(m).polygon([(x * s, y * s) for x, y in pts], fill=255)
    return np.asarray(m.resize(size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(blur))).astype(np.float32) / 255
def fill_from(a, seed, ok):  # connected area of pixels that pass ok(), grown from a seed point (x, y)
    m = (ok(a) & (a[..., 3] > 30)).astype(np.uint8); n, lab = cv2.connectedComponents(m, connectivity=4); return lab == lab[seed[1], seed[0]]
lum = lambda a: a[..., :3].mean(-1)

# ---------------------------------------------------------------- hoodie
# The drawstrings become their own layer (they swing); the body is painted over where they lay.
h = load('hoodie'); H, W = h.shape[:2]
def string_edges(x0, x1):  # outline of a painted string between the columns x0..x1, per row
    rows = {}
    for y in range(63, 280):
        d = np.where(lum(h[y, x0:x1]) < 205)[0]
        if len(d) > 1 and d[-1] - d[0] > 8: rows[y] = (x0 + d[0], x0 + d[-1])
    return rows
edges = string_edges(193, 219)
ys = sorted(edges); y0, y1 = ys[0], ys[-1]; sw = 30; st = np.zeros((y1 - y0 + 5, sw, 4), np.float32); cx = int(round(np.mean([(a + b) / 2 for a, b in edges.values()])))
for y in ys:
    a, b = edges[y]; xs = np.arange(cx - sw // 2, cx + sw // 2); st[y - y0 + 2, :, :3] = h[y, xs, :3]; st[y - y0 + 2, :, 3] = 255 * np.clip(np.minimum(xs - a + 1, b - xs + 1), 0, 1)
save('string', st)
gap = np.zeros((H, W), np.uint8); gap[58:293, 193:222] = 1; gap[58:293, 300:338] = 1
body = h.copy(); body[..., :3] = cv2.inpaint(h[..., :3].astype(np.uint8), gap, 6, cv2.INPAINT_TELEA)
save('hoodieBack', body)  # whole body: hangs behind the legs and the neck and shows the lining
# front = without the lining seen through the hem and through the neck hole
grey = lambda a: (a[..., :3].max(-1) < 227) & (lum(a) > 105)
front = body.copy(); yy, xx = np.mgrid[0:H, 0:W]
hem = fill_from(h, (262, 632), grey) & (yy > 585); hem = cv2.dilate(hem.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
top = np.full(W, H, int)
for x in range(W):
    c = np.where(hem[:, x])[0]
    if len(c): top[x] = c[0]
cut = (yy >= top[None, :] + 2).astype(np.float32)
nk = fill_from(h, (262, 30), grey) & (yy < 80) & (xx > 140) & (xx < 385); nk = cv2.dilate(nk.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
low = np.full(W, -1, int)
for x in range(W):
    c = np.where(nk[:, x])[0]
    if len(c): low[x] = c[-1]
cut = np.maximum(cut, (yy <= low[None, :] - 1).astype(np.float32)); cut = cv2.GaussianBlur(cut, (0, 0), 0.6)
front[..., 3] *= 1 - cut; save('hoodieFront', front)

# ---------------------------------------------------------------- hood: without the string stubs (the strings hang on their own)
o = load('hood'); hd = o.copy()
for xa, xb, m in ((264, 308, 0.30), (516, 570, -0.30)):
    for y in range(266, o.shape[0]):
        for x in range(xa, xb + 1):
            t = (x - xa) / (xb - xa); ya = int(round(np.clip(y - m * (x - xa), 0, o.shape[0] - 1))); yb = int(round(np.clip(y + m * (xb - x), 0, o.shape[0] - 1)))
            A, B = o[ya, xa].copy(), o[yb, xb].copy(); A[:3] *= A[3] / 255; B[:3] *= B[3] / 255; c = A * (1 - t) + B * t
            hd[y, x] = [*(c[:3] / max(c[3], 1) * 255), c[3]] if c[3] > 1 else [0, 0, 0, 0]
save('hoodClean', hd)

# ---------------------------------------------------------------- headphones: the cups lie in front of the neck, the band behind it
p = load('headphones'); band = fill_from(p, (263, 50), lambda a: (a[..., 2] > a[..., 0] + 4) & (a[..., :3].max(-1) < 232) & (lum(a) > 120))
band = cv2.dilate(band.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0; yy, xx = np.mgrid[0:p.shape[0], 0:p.shape[1]]
band = (band & (yy < 118)) | ((yy < 16) & (xx > 118) & (xx < 408)) | ((xx > 224) & (xx < 300))
cups = p.copy(); cups[..., 3] *= 1 - cv2.GaussianBlur(band.astype(np.float32), (0, 0), 0.7); save('cups', cups)

# ---------------------------------------------------------------- mouth: a small flat bar that the model bends into her neutral arc or a tiny smile
S = 8; m = Image.new('L', (72 * S, 20 * S), 0); ImageDraw.Draw(m).rounded_rectangle((4 * S, 4 * S, 68 * S, 16 * S), radius=6 * S, fill=255)
al = np.asarray(m.resize((72, 20), Image.LANCZOS)).astype(np.float32); bar = np.zeros((20, 72, 4), np.float32); bar[..., :3] = (184, 112, 124); bar[..., 3] = al; save('mouthBar', bar)

# ---------------------------------------------------------------- eyes
# iris in the colours of the reference picture: violet under the lid, aqua below, plum pupil. The painted detail (ring, petals, lights) is kept.
ir = load('iris'); H, W = ir.shape[:2]; yy, xx = np.mgrid[0:H, 0:W]; L = lum(ir); sat = ir[..., :3].max(-1) - ir[..., :3].min(-1); yn = yy / (H - 1.0)
ring = (L < 52) & (np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2)) > 0.86); light = (L > 247) & (sat < 9)
cen = np.hypot((xx - 163) / 42.0, (yy - 168) / 64.0) < 1; rowmed = np.array([np.median(L[y][(~ring[y]) & (~light[y]) & (~cen[y]) & (ir[y, :, 3] > 200)]) if ((~ring[y]) & (~light[y]) & (~cen[y]) & (ir[y, :, 3] > 200)).sum() > 8 else np.nan for y in range(H)])
ok = ~np.isnan(rowmed); rowmed = np.interp(np.arange(H), np.arange(H)[ok], rowmed[ok]); rowmed = np.convolve(np.pad(rowmed, 12, mode='edge'), np.ones(25) / 25, mode='valid')
pupil = cen & (L < 0.62 * rowmed[:, None]) & ~ring; pupil = cv2.morphologyEx(pupil.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8)); core = cv2.erode(pupil, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
stops = [(0.0, (54, 40, 88)), (0.30, (88, 66, 126)), (0.50, (112, 90, 152)), (0.60, (98, 154, 194)), (0.72, (112, 196, 214)), (0.86, (160, 226, 232)), (1.0, (222, 246, 240))]
G = np.stack([np.interp(yn, [q[0] for q in stops], [q[1][c] for q in stops]) for c in range(3)], -1)
d = np.clip(L / rowmed[:, None], 0.78, 1.3)[..., None]; new = np.clip(G * d, 0, 255)
new[ring] = (36, 26, 62); new[pupil > 0] = (62, 38, 88); new[core > 0] = (146, 86, 146); new[light] = 255
k = cv2.GaussianBlur(np.dstack([new, ir[..., 3]]), (0, 0), 0.7); k[..., 3] = ir[..., 3]; save('irisRef', k)
# the half-closed lash line a little heavier, as in the reference
ls = load('eyeSleepyLash'); al = ls[..., 3].copy(); dark = (lum(ls) < 90) & (al > 60); band = np.zeros_like(al); band[24:130] = (al * dark)[24:130]
xs = np.arange(al.shape[1]); reach = 16 * smooth((xs - 40) / 150.0) * (1 - 0.45 * smooth((xs - 470) / 90.0)); grow = band.copy()
for dy in range(1, 17): grow[:-dy] = np.maximum(grow[:-dy], band[dy:] * (reach >= dy)[None, :])
grow = cv2.GaussianBlur(grow, (0, 0), 0.8); out = ls.copy(); add_ = np.clip(grow - al, 0, 255) / 255.0
out[..., :3] = ls[..., :3] * (1 - add_[..., None]) + np.array([45, 34, 47]) * add_[..., None]; out[..., 3] = np.maximum(al, grow); save('eyeSleepyLashB', out)

# ---------------------------------------------------------------- front hair: the long arc strand on the crown becomes its own springy layer
f = load('hairF'); size = (f.shape[1], f.shape[0])
arc = poly(size, [(90, 0), (410, 0), (410, 60), (400, 66), (397, 80), (391, 98), (385, 104), (380, 98), (375, 80), (371, 72), (340, 60), (300, 68), (247, 98), (205, 128), (150, 180), (120, 192), (90, 192)], 0.5)
a = f.copy(); a[..., 3] *= arc; save('ahogeArc', a[0:192, 90:410])
stem = poly(size, [(371, 70), (400, 66), (397, 80), (391, 98), (385, 104), (380, 98), (375, 80)], 0.5)  # where the strand lay on the hair: painted over
g = f.copy(); g[..., :3] = cv2.inpaint(f[..., :3].astype(np.uint8), cv2.dilate((stem > 0.02).astype(np.uint8), np.ones((5, 5), np.uint8)), 5, cv2.INPAINT_TELEA)
g[..., 3] *= 1 - arc * (1 - stem); save('hairFront', g)
# ---------------------------------------------------------------- flat shadow of the fringe on the face
sh = np.zeros_like(g); sh[..., :3] = (233, 176, 190); sh[..., 3] = g[..., 3]; save('fxFringe', sh)
# ---------------------------------------------------------------- head without ears (the hair covers them; the right ear is painted on the front hair)
hd = load('head'); cut = poly((hd.shape[1], hd.shape[0]), [(0, 330), (36, 338), (44, 400), (60, 470), (92, 512), (0, 520)], 0.8) + poly((hd.shape[1], hd.shape[0]), [(534, 330), (498, 338), (490, 400), (474, 470), (442, 512), (534, 520)], 0.8)
hd[..., 3] *= 1 - np.clip(cut, 0, 1); save('headBase', hd)
# ---------------------------------------------------------------- blush for when she is patted or flustered: a flat oval with three short strokes
S = 6; b = Image.new('RGBA', (120 * S, 64 * S), (244, 150, 162, 0)); d = ImageDraw.Draw(b); d.ellipse((6 * S, 8 * S, 114 * S, 56 * S), fill=(246, 160, 170, 150))
for x in (40, 60, 80): d.line(((x + 7) * S, 20 * S, (x - 7) * S, 46 * S), fill=(232, 110, 128, 255), width=4 * S)
save('fxBlush', np.array(b.resize((120, 64), Image.LANCZOS)).astype(np.float32))
# ---------------------------------------------------------------- two flyaway strands, one layer each (the big third strand of the picture is not used: the front hair has its own)
f = load('ahoge'); mid = poly((f.shape[1], f.shape[0]), [(60, 342), (100, 260), (160, 190), (230, 140), (300, 118), (335, 135), (352, 180), (362, 200), (362, 342)], 0.5); xx = np.mgrid[0:f.shape[0], 0:f.shape[1]][1]
for n, m in (('strand2', mid), ('strand3', (xx >= 362).astype(np.float32))):
    c = f.copy(); c[..., 3] *= m; ys, xs = np.where(c[..., 3] > 20); save(n, c[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
print('nemu layers rebuilt')
