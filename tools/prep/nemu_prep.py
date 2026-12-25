# Rebuilds Nemu's derived layers. Run from the project folder:  python tools/prep/nemu_prep.py   (needs pillow, numpy, opencv-python, scipy)
# Body: from the painted layers in characters/nemu/parts (never changed; every derived layer gets its own name).
# Head: face, eyes, mouth and the hair round the head are cut from the design picture characters/nemu/source/design.png (layers d...).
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

# ---------------------------------------------------------------- blush for when she is patted or flustered: a flat oval with three short strokes
S = 6; b = Image.new('RGBA', (120 * S, 64 * S), (244, 150, 162, 0)); d = ImageDraw.Draw(b); d.ellipse((6 * S, 8 * S, 114 * S, 56 * S), fill=(246, 160, 170, 150))
for x in (40, 60, 80): d.line(((x + 7) * S, 20 * S, (x - 7) * S, 46 * S), fill=(232, 110, 128, 255), width=4 * S)
save('fxBlush', np.array(b.resize((120, 64), Image.LANCZOS)).astype(np.float32))
# ================================================================ the head of the design picture
# Her resting face and the hair round her head are the design's own pixels (characters/nemu/source/design.png), cut in the picture's own orientation
# (the head is tilted there; the model turns the pieces upright). The BOX line printed at the end goes into renderer/live/nemu.js.
import math
from scipy import ndimage
dsg = np.array(Image.open('characters/nemu/source/design.png').convert('RGB')).astype(np.float32)
CX, CY, UNIT, ROLL = 665.4, 210.5, 0.2234, -0.15865          # head centre in the picture, units per pixel, head roll in the picture
X0, Y0, X1, Y1 = 400, 0, 960, 760; im = dsg[Y0:Y1, X0:X1]; HH, WW = im.shape[:2]; yy, xx = np.mgrid[0:HH, 0:WW]; PX = xx + X0; PY = yy + Y0
dx = (PX - CX) * UNIT; dy = (PY - CY) * UNIT; HX = dx * math.cos(ROLL) + dy * math.sin(ROLL); HY = -dx * math.sin(ROLL) + dy * math.cos(ROLL)   # head coordinates of every pixel
R, G, B = im[..., 0], im[..., 1], im[..., 2]; mn = im.min(-1); lumi = im.mean(-1); u8 = lambda m: m.astype(np.uint8); K = lambda n: np.ones((n, n), np.uint8); AREA = cv2.CC_STAT_AREA
box = lambda b: (PX >= b[0]) & (PX < b[2]) & (PY >= b[1]) & (PY < b[3]); pol = lambda pts, blur=0.6: poly((WW, HH), [(x - X0, y - Y0) for x, y in pts], blur)
# ---- face: skin that is visible, closed over thin strands, never below the jaw line
jaw = np.interp(np.abs(HX + 0.6), [0, 6.7, 14.5, 16.4, 17.6, 18.4, 19.6], [30.0, 27.5, 22.7, 21.0, 18.2, 12.8, 4.0]) + 0.7
warm = (R > 232) & (R - B > 2) & (R - B < 70) & (G > 190) & (HY < jaw) & (HY > -14) & (np.abs(HX) < 21)
EYE = {'L': (562, 228, 664, 292), 'R': (686, 210, 780, 272)}; MOUTH = (658, 296, 694, 320); ineye = box(EYE['L']) | box(EYE['R'])
seen = ndimage.binary_fill_holes((cv2.morphologyEx(u8(warm), cv2.MORPH_CLOSE, K(9)) > 0) | (ineye & (np.abs(HX) < 19))) & (HY < jaw)
# ---- what is in front of the hair below the head: hoodie, hood, headphones, neck (and the dark hair behind the neck)
body = (pol([(533, 372), (586, 352), (586, 286), (759, 286), (760, 350), (783, 376), (826, 392), (832, 420), (850, 480), (880, 560), (920, 660), (960, 745), (960, 760), (400, 760), (400, 655), (440, 575), (470, 520), (505, 440)], 0) > 0.5) & ~seen
# ---- white paper: round the figure, and seen through the gaps between strands. A gap is white, close to other paper and framed by line art; a highlight in the hair is not.
clip = pol([(748, 148), (808, 148), (808, 216), (748, 216)], 0) > 0.5; FRONT = [(628, 20), (722, 20), (722, 52), (772, 86), (806, 130), (813, 182), (813, 300), (806, 372), (803, 470), (537, 470), (537, 300), (545, 230), (562, 160), (590, 105), (628, 58)]; front = pol(FRONT, 0.8)
noface = ~(body | ((np.abs(HX) < 22) & (HY > -16) & (HY < 31))); disk = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n)); fillc = (B - R >= 18) & (lumi > 185)
def grow(white, paper, reach, test):   # white areas within reach of paper that pass the test are paper too, and so on outwards
    n, lab, st, _ = cv2.connectedComponentsWithStats(u8(white), connectivity=4)
    if paper is None: paper = np.isin(lab, list((set(lab[0, :]) | set(lab[:300, 0]) | set(lab[:300, -1])) - {0}))
    else: paper = paper | np.isin(lab, np.unique(lab[paper & white]))
    while True:
        add = []
        for i in np.unique(lab[(cv2.dilate(u8(paper), disk(2 * reach + 1)) > 0) & (lab > 0) & ~paper]):
            x, y, w, h = st[i, :4]; sl = (slice(max(y - 3, 0), y + h + 3), slice(max(x - 3, 0), x + w + 3)); m = lab[sl] == i
            if not clip[sl][m].any() and test(st[i, AREA], sl, m, (cv2.dilate(u8(m), K(5)) > 0) & ~m): add.append(i)
        if not add: return paper
        paper = paper | np.isin(lab, add)
paper = grow((mn >= 250) & noface, None, 9, lambda area, sl, m, ring: area > 300 or (lumi[sl][ring] < 185).mean() >= 0.1 or (B[sl][m] - R[sl][m]).mean() < 0.9)
paper = grow((mn >= 238) & (B - R < 10) & noface & (front < 0.5), paper, 5, lambda area, sl, m, ring: fillc[sl][ring].mean() < 0.5)   # narrow gaps between thin strands are never quite white
wide = cv2.morphologyEx(u8(paper), cv2.MORPH_OPEN, disk(7)) > 0; wide = ndimage.binary_dilation(wide, iterations=4, mask=paper); sliver = paper & ~wide; paper = wide   # a sliver of white between two lines of one strand is that strand's light fill, not a gap
# ---- colour and opacity of the edge against the paper: a pixel beside paper is (line colour) x opacity + white x (1 - opacity)
def darkest(rad, ok):   # colour of the darkest pixel nearby that passes ok
    best = np.full((HH, WW), 999.0, np.float32); col = im.copy(); l0 = np.where(ok, lumi, 999.0)
    for sy in range(-rad, rad + 1):
        for sx in range(-rad, rad + 1):
            l2 = np.roll(l0, (sy, sx), (0, 1)); m = l2 < best; best = np.where(m, l2, best); col = np.where(m[..., None], np.roll(im, (sy, sx), (0, 1)), col)
    return col
d1 = cv2.dilate(u8(paper), K(3)) > 0; d2 = cv2.dilate(u8(paper), K(5)) > 0; sil = (~paper).astype(np.float32); flat = im.copy(); flat[sliver] = (226, 239, 250)
outer = d1 & ~paper
for ring, F in ((outer, darkest(2, ~paper)), (d2 & ~d1, darkest(1, ~d1))):
    den = (255 - F).max(-1); num = np.take_along_axis(255 - im, (255 - F).argmax(-1)[..., None], -1)[..., 0]; al = np.clip(num / np.maximum(den, 1), 0, 1); al[den < 28] = 0   # nothing darker than paper nearby: a speck
    if ring is not outer:   # past the darkest point of a thin line comes the strand's own light fill: solid, or dark desktops show a dotted gap along the line
        inner = lumi >= cv2.erode(np.where(outer, lumi, 999).astype(np.float32), K(3)) - 2; al = np.where(inner, 1, al); F = np.where(inner[..., None], im, F)
    sil = np.where(ring, al, sil); flat = np.where(ring[..., None], F, flat)
n, lab, st, _ = cv2.connectedComponentsWithStats(u8(sil > 0.3), connectivity=8); sil[np.isin(lab, [i for i in range(1, n) if st[i, AREA] < 14]) | ((sil <= 0.3) & (cv2.dilate(u8(sil > 0.3), K(3)) == 0))] = 0   # loose crumbs
# ---- hair round the head: everything outside face and body that is not paper
strand = pol([(628, 224), (633.5, 224), (633.5, 258), (632.5, 263), (629, 263), (628, 258)], 0.4)     # one thin strand of the fringe runs over her left eye
eyes = np.maximum(pol([(586, 262), (588, 250), (596, 243), (610, 239), (628, 238), (642, 240), (651, 245), (652, 256), (650, 268), (645, 277), (634, 283), (618, 284), (606, 280), (596, 276), (589, 270)]),
                  pol([(695, 240), (700, 233), (708, 227), (718, 223), (732, 221), (752, 221), (753, 264), (740, 264), (722, 263), (708, 262), (700, 258), (695, 249)])) > 0.5   # lashes, whites and irises
hairy = cv2.morphologyEx(u8(B - R >= 0), cv2.MORPH_OPEN, K(2)) > 0
hm = np.ones((HH, WW), np.float32); hm[seen & ~hairy] = 0; hm[eyes] = 0
lock = (box(EYE['R']) & (PX >= 750 + (PY - 240) * 0.03)) | (box(EYE['L']) & (PX <= 590)); hm = np.maximum(hm, np.maximum((strand > 0.5).astype(np.float32), lock))   # that strand, and the hair over the outer corners of the eyes
n, lab, st, _ = cv2.connectedComponentsWithStats(u8(hm > 0.5), connectivity=8)
for i in range(1, n):   # white islands on the skin (the highlight on her nose, on a cheek) belong to the face, not to the hair
    if st[i, AREA] < 150 and seen[lab == i].all(): hm[lab == i] = 0
hm[body] = 0
blue = cv2.morphologyEx(u8((B - R >= 14) & (G >= R - 2)), cv2.MORPH_CLOSE, K(7)) > 0; ribbon = (pol([(778, 205), (810, 205), (812, 378), (784, 378)], 0) > 0.5) & (R - B > 6) & (R > 200)
hm[(PY > 340) & ~seen & ~(blue | ribbon)] = 0   # beside the neck only hair and the ribbon count: no hood, no headphone band
# the side hair ends in long pointed lock tips over the long hair behind it
rng = np.random.RandomState(5); tips = np.zeros((HH, WW), np.float32); BASE = np.where(PX < 672, 430.0, 412.0)
def teeth(x0, x1, base):
    x = x0
    while x < x1:
        w = rng.uniform(15, 30); ln = rng.uniform(50, 110); b = base + rng.uniform(-12, 12); t = np.clip((PY - b) / ln, 0, 1); cx = x + w / 2 + rng.uniform(-12, 12) * t * t
        tips[:] = np.maximum(tips, np.clip((w / 2 + 0.8) * (1 - t ** 1.7) ** 0.85 - np.abs(PX - cx) + 0.5, 0, 1) * (PY <= b + ln)); x += w * rng.uniform(0.7, 0.92)
teeth(396, 560, 430); teeth(790, 964, 412); tips = np.maximum(tips, (PY < BASE - 13).astype(np.float32))
edge = (tips > 0.5) & (cv2.erode(u8(tips > 0.5), K(3)) == 0) & (PY >= BASE - 13) & (hm > 0.5) & (sil > 0.9); flat[edge] = flat[edge] * 0.3 + np.array([138, 158, 192], np.float32) * 0.7   # drawn like the picture's own strand lines
hairA = cv2.GaussianBlur(hm * tips, (0, 0), 0.5) * sil
# front and behind: fringe, crown, the hair that frames the face, clip and ribbon lie in front of everything (dCap); the big side masses hang behind hood and shoulders (dSide)
def solid(al, least=40):   # only pieces of some size stay: no crumbs
    n, lab, st, _ = cv2.connectedComponentsWithStats(u8(al > 0.3), connectivity=8); return al * (cv2.dilate(u8(np.isin(lab, [i for i in range(1, n) if st[i, AREA] >= least])), K(3)) > 0)
capA = solid(hairA * front); sideA = solid(hairA * (1 - cv2.erode(front, K(17))))
# the two long front locks lie on the hoodie: they are what is blue there
LK = np.maximum(pol([(505, 330), (587, 330), (587, 352), (582, 380), (580, 452), (614, 470), (616, 620), (588, 640), (578, 706), (520, 706), (500, 640), (490, 470), (500, 400)], 0),
                pol([(779, 330), (830, 330), (832, 440), (830, 520), (846, 560), (852, 704), (790, 704), (799, 640), (799, 548), (760, 548), (758, 500), (778, 452)], 0)) > 0.5
ma = smooth((B - R - 9) / 9) * (LK & body); ma[cv2.dilate(cv2.morphologyEx(u8((lumi < 172) & LK & body), cv2.MORPH_OPEN, K(4)), K(5)) > 0] = 0   # not the shadow under the headphone band
n, lab, st, _ = cv2.connectedComponentsWithStats(u8(ma > 0.25), connectivity=8); ma[np.isin(lab, [i for i in range(1, n) if st[i, AREA] < 60]) | ((ma <= 0.25) & (cv2.dilate(u8((ma > 0.25) & ~np.isin(lab, [i for i in range(1, n) if st[i, AREA] < 60])), K(3)) == 0))] = 0   # no loose flecks
near = ndimage.distance_transform_edt(~((B - R >= 30) & LK), return_distances=False, return_indices=True)
flat = np.where(((ma > 0) & (ma < 0.95))[..., None], im[near[0], near[1]], flat); capA = np.maximum(capA, ma)
arc = pol([(520, 0), (676, 0), (676, 30), (673, 44), (671, 58), (667, 63), (663, 60), (661, 44), (655, 39), (640, 37), (620, 45), (600, 60), (580, 80), (560, 105), (548, 114), (520, 114)])
def cut(name, rgb, al, b=None, pad=2):   # save a layer cropped to what it shows; returns its box in the picture. Hidden pixels take the colour next to them.
    if b is None: ys, xs = np.where(al > 0.02); b = (xs.min() - pad + X0, ys.min() - pad + Y0, xs.max() + 1 + pad + X0, ys.max() + 1 + pad + Y0)
    b = (max(b[0], X0), max(b[1], Y0), min(b[2], X1), min(b[3], Y1)); sl = (slice(b[1] - Y0, b[3] - Y0), slice(b[0] - X0, b[2] - X0)); i = ndimage.distance_transform_edt(al <= 0.02, return_distances=False, return_indices=True)
    save(name, np.dstack([rgb[i[0], i[1]][sl], al[sl] * 255])); return [int(v) for v in b]
BOXES = {'dArc': cut('dArc', flat, sil * arc), 'dCap': cut('dCap', flat, capA * (1 - arc)), 'dSide': cut('dSide', flat, sideA * (1 - arc))}
BOXES['dNape'] = cut('dNape', im, cv2.GaussianBlur(((pol([(586, 286), (759, 286), (760, 354), (586, 356)], 0) > 0.5) & ~seen & blue).astype(np.float32), (0, 0), 0.6))   # the dark hair behind her neck, seen under the jaw
# ---- face skin: complete under the hair, without eyes and mouth (they are layers of their own)
feat = (cv2.dilate(u8(eyes), K(5)) > 0) | (cv2.dilate(u8(box(MOUTH) & (R - G > 12)), K(5)) > 0); hole = (capA > 0.5) | feat   # only what the hair really hides is painted over, so hair over face gives the picture back exactly
skin = cv2.inpaint(im.astype(np.uint8), u8(hole), 5, cv2.INPAINT_TELEA).astype(np.float32); far = smooth((ndimage.distance_transform_edt(~(warm & ~hole)) - 6) / 10)[..., None]; skin = skin * (1 - far) + np.median(im[warm & ~hole], 0) * far   # deep under the hair: plain skin
under = seen | ((cv2.dilate(u8(seen), K(33)) > 0) & (sil > 0.5) & (HY < jaw) & (HY > -17))
BOXES['dFace'] = cut('dFace', skin, cv2.GaussianBlur(under.astype(np.float32), (0, 0), 0.7))
# ---- eyes and mouth: the picture itself, with what the hair hides painted in, fading into the skin at the rim
bare = im.copy(); t = ((np.arange(627, 636) - 627) / 8.0)[None, :, None]; rows = slice(236 - Y0, 266 - Y0); bare[rows, 627 - X0:636 - X0] = bare[rows, 627 - X0:628 - X0] * (1 - t) + bare[rows, 635 - X0:636 - X0] * t   # the left eye under that strand: joined straight across
inface = cv2.GaussianBlur((cv2.dilate(u8(seen), K(9)) > 0).astype(np.float32), (0, 0), 1.5)   # eyes and mouth exist on the face only, not out in the hair
def patch(name, b, f=5, wing=None):
    hid = (capA > 0.5) & box(b); rgb = cv2.inpaint(bare.astype(np.uint8), u8(hid & ~(strand > 0.3)), 4, cv2.INPAINT_TELEA).astype(np.float32); rgb = np.where(hid[..., None], rgb, im)   # only what the hair hides is painted in
    if wing: w = (pol(wing, 0.5) * (hid & lock))[..., None]; rgb = np.where((hid & lock)[..., None], skin, rgb) * (1 - w) + np.array([58, 40, 64], np.float32) * w   # the outer end of the lash under the side hair (a turn of the head uncovers a little of it): skin, and the lash line running out to a point
    d = np.minimum(np.minimum(PX - b[0], b[2] - 1 - PX), np.minimum(PY - b[1], b[3] - 1 - PY)); BOXES[name] = cut(name, rgb, smooth(d / f) * box(b) * inface, b)
patch('dEyeL', EYE['L'], 5, [(593, 250.5), (593, 262), (590, 263.5), (586.5, 263.5), (583.5, 262), (586, 258.5), (589.5, 254.5)]); patch('dEyeR', EYE['R'], 5, [(750, 225.5), (750, 235), (756, 234), (761, 232.5), (764.5, 231), (760, 228), (755, 226)]); patch('dMouth', MOUTH, 4)
# ================================================================ the long hair behind takes the design's colours
# The painted long hair is a purer, deeper blue than the hair of the design. Its blue is redrawn with the design's own hair colours (tone for tone, by brightness); the pink ends stay.
tgt = np.concatenate([dsg[300:440, 440:530].reshape(-1, 3), dsg[300:420, 830:900].reshape(-1, 3)])   # the design's hair beside her shoulders
tgt = tgt[(tgt[:, 2] - tgt[:, 0] >= 8) & (tgt.min(1) < 250)]; tgt = tgt[np.argsort(tgt @ np.array([0.3, 0.5, 0.2], np.float32))]; pal = np.array([c.mean(0) for c in np.array_split(tgt, 64)])
for name in ('hairBack', 'lockWide', 'lockMid'):
    a = load(name); rgb = a[..., :3]; lm = rgb @ np.array([0.3, 0.5, 0.2], np.float32); wb = smooth((rgb[..., 2] - rgb[..., 0] - 6) / 28); src = np.sort(lm[(a[..., 3] > 200) & (wb > 0.5)])
    rank = np.searchsorted(src, lm) / max(len(src), 1) * 63; i0 = np.clip(np.floor(rank).astype(int), 0, 62); f = np.clip(rank - i0, 0, 1)[..., None]; new = pal[i0] * (1 - f) + pal[i0 + 1] * f
    v = (np.arange(a.shape[0]) / a.shape[0])[:, None]; lift = 0.6 * (1 - smooth((v - 0.35) / 0.25)) * smooth((rank - 3) / 5) * np.clip((36 - rank) / 20, 0, 1); new = new + (pal[32] - new) * lift[..., None]   # near her head the shading is lighter, as in the design: only the lines stay dark
    a[..., :3] = rgb + (new - rgb) * wb[..., None]; save(name + 'D', a)
print('const BOX = ' + str(BOXES).replace("'", '') + ';')
print('nemu layers rebuilt')
