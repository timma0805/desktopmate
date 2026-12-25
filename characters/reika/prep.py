# Builds Reika's derived layers from her painted layers and from her reference picture (flat colours, clean edges, nothing painted by hand).
#   python -I characters/reika/prep.py        body, clothes, hands and long hair; writes into characters/reika/parts. The head is made by source/prep_head.py
from pathlib import Path
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

P = str(Path(__file__).resolve().parent / 'parts') + '/'
REF = Path(__file__).resolve().parent / 'source' / 'design.png'


def load(n): return np.array(Image.open(P + n + '.png').convert('RGBA')).astype(np.float32)


def save(n, a): Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(P + n + '.png'); print(n, a.shape[1], a.shape[0])


def poly(w, h, pts, blur=0.6, k=4):
    m = Image.new('L', (w * k, h * k)); ImageDraw.Draw(m).polygon([(x * k, y * k) for x, y in pts], fill=255)
    return np.array(m.resize((w, h), Image.BOX).filter(ImageFilter.GaussianBlur(blur))).astype(np.float32) / 255


def remap(a, mx, my):
    """premultiplied sampling, so no dark or light fringe appears at the edges"""
    p = a.copy(); p[..., :3] *= p[..., 3:] / 255
    q = cv2.remap(p, mx.astype(np.float32), my.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    q = np.clip(q, 0, 255); al = np.maximum(q[..., 3:], 1e-3) / 255; q[..., :3] = np.clip(q[..., :3] / al, 0, 255)
    return bleed(q)


def bleed(a):
    """give fully transparent pixels the colour of the nearest painted pixel (clean mipmaps)"""
    solid = a[..., 3] > 100
    if solid.all() or not solid.any(): return a
    lab = cv2.distanceTransformWithLabels((~solid).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]
    ys, xs = np.where(solid); idx = np.zeros(lab.max() + 1, np.int64); idx[lab[ys, xs]] = np.arange(len(ys)); j = idx[lab]
    o = a.copy(); t = a[..., 3] <= 100; o[t, :3] = a[ys[j[t]], xs[j[t]], :3]
    return o


def skin(a, gain):
    """the skin of the sheets is a little darker than on the portrait: bring it to the same tone, leave everything else alone"""
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; w = np.clip((r - 150) / 50, 0, 1) * np.clip((r - b - 8) / 10, 0, 1) * np.clip((g - 0.62 * r) / 14, 0, 1) * np.clip((b - 0.55 * r) / 14, 0, 1)
    o = a.copy(); o[..., :3] = np.minimum(a[..., :3] * (1 + (np.array(gain, np.float32) - 1) * w[..., None]), 255); return o


BODY, HAND = (1.014, 1.038, 1.046), (1.0, 1.02, 1.036)


# ---------------------------------------------------------------- cut-outs from the reference picture (white background -> transparent), worked out at 3x size
Z = 3; src0 = Image.open(REF).convert('RGB'); ref = np.array(src0.resize((src0.width * Z, src0.height * Z), Image.BICUBIC)).astype(np.float32)
seed = (ref.min(2) < 205).astype(np.uint8); ff = np.zeros((seed.shape[0] + 2, seed.shape[1] + 2), np.uint8); cv2.floodFill(seed, ff, (2, 2), 2); outside = seed == 2


def cut(x0, y0, x1, y1, holes=()):
    """RGBA crop at Z pixels per picture pixel; holes = points inside enclosed white gaps"""
    q = (slice(y0 * Z, y1 * Z), slice(x0 * Z, x1 * Z)); c = ref[q].copy(); out = outside[q].copy(); m = c.min(2)
    for hx, hy in holes:
        t = (m < 205).astype(np.uint8); f = np.zeros((t.shape[0] + 2, t.shape[1] + 2), np.uint8); cv2.floodFill(t, f, (int((hx - x0) * Z), int((hy - y0) * Z)), 2); out |= t == 2
    dist = cv2.distanceTransform((~out).astype(np.uint8), cv2.DIST_L2, 5); a = np.clip(dist / 2.2 - 0.15, 0, 1); a[out] = 0
    best, rgb = m.copy(), c.copy()                                    # rim pixels take the colour of the darkest neighbour: the line itself, not the white mixed into it
    for dy in range(-3, 4):
        for dx in range(-3, 4):
            sm, sc = np.roll(m, (dy, dx), (0, 1)), np.roll(c, (dy, dx), (0, 1)); t = sm < best; best = np.where(t, sm, best); rgb[t] = sc[t]
    k = np.clip((dist - 1.0) / 1.6, 0, 1)[..., None]
    return np.dstack([rgb * (1 - k) + c * k, a * 255])


# --- leg: bare thigh and boot of the left leg, straightened along the bone, hidden thigh added on top
HIP, KNEE, ANK, TOE = (570, 860), (577, 1270), (587, 1752), (555, 2003)
W, Y0, Y1, TOP = 212, 988, 1790, 850
src = cut(455, 950, 690, 1800)
H = Y1 - TOP; yy, xx = np.mgrid[0:H * 2, 0:W * 2].astype(np.float32) / 2 + 0.25; Y = yy + TOP
cx = np.interp(Y, [HIP[1], KNEE[1], ANK[1]], [HIP[0], KNEE[0], ANK[0]])
g = np.clip((Y0 - Y) / 130, 0, 1)                                   # above the hem: the same skin row, a little wider towards the hip
mx = cx + (xx - W / 2) / (1 + 0.16 * g) - 455; my = np.maximum(Y, Y0) - 950
leg = remap(src, mx * Z, my * Z); r = 40.0
low = Y1 - 24 + 18 * np.sqrt(np.clip(1 - ((xx - W / 2) / r) ** 2, 0, 1)); leg[..., 3] *= np.clip((low - Y) * 2 + 0.5, 0, 1)  # round lower end
save('legB', bleed(leg))
# --- boot foot, turned so that ankle -> toe tip points straight down
src = cut(490, 1690, 680, 2020); ax, ay = ANK; L = np.hypot(TOE[0] - ax, TOE[1] - ay); d = ((TOE[0] - ax) / L, (TOE[1] - ay) / L)
FW, FT, FB = 150, 46, 12; H = int(L) + FT + FB; yy, xx = np.mgrid[0:H * 2, 0:FW * 2].astype(np.float32) / 2 + 0.25; u, w = xx - FW / 2, yy - FT
mx = ax + d[0] * w + d[1] * u - 490; my = ay + d[1] * w - d[0] * u - 1690; foot = remap(src, mx * Z, my * Z)
top = -14 - 22 * np.sqrt(np.clip(1 - (u / 40) ** 2, 0, 1)); foot[..., 3] *= np.clip((w - top) * 2 + 0.5, 0, 1); save('footB', bleed(foot)); print('foot axis', L, 'anchor v', FT / H, 'toe v', (FT + L) / H)
# --- relaxed hand (left of the screen), turned so that wrist -> finger tips points straight down; the wrist is prolonged into the sleeve
X0, Y0h = 270, 850; h = cut(X0, Y0h, 385, 1055); hh, wh = h.shape[:2]; z = lambda q: [((x - X0) * Z, (y - Y0h) * Z) for x, y in q]
lining = poly(wh, hh, z([(262, 840), (331.5, 840), (331.5, 871.5), (317.6, 900.6), (262, 960)]), 0.8, 2) + poly(wh, hh, z([(400, 840), (331, 840), (331, 871.6), (345, 873.2), (356, 877.2), (365.6, 882.2), (361.8, 889), (362.3, 903), (359.8, 920), (353.2, 934.6), (362, 1000), (400, 1000)]), 0.8, 2)
h[..., 3] *= np.clip(1 - lining, 0, 1); h = bleed(h)
W1, T1 = (344, 886), (326, 1044); L = np.hypot(T1[0] - W1[0], T1[1] - W1[1]); d = ((T1[0] - W1[0]) / L, (T1[1] - W1[1]) / L)
FW, FT, FB = 120, 60, 8; H = int(L) + FT + FB; yy, xx = np.mgrid[0:H * 2, 0:FW * 2].astype(np.float32) / 2 + 0.25; u, w = xx - FW / 2, yy - FT
rx, ry = W1[0] + d[0] * w + d[1] * u, W1[1] + d[1] * w - d[0] * u
fa = np.array([-131, 245.]) / np.hypot(131, 245)                    # direction of the forearm in the picture
t = (rx - W1[0]) * fa[0] + (ry - W1[1]) * fa[1]; over = np.minimum(t - 4.0, 0)     # behind this line the wrist is the same cross-section drawn on, up into the sleeve
hand = remap(h, (rx - over * fa[0] - X0) * Z, (ry - over * fa[1] - Y0h) * Z)
save('handRelax', bleed(hand)); print('hand length', L, 'anchor v', FT / H, 'forearm angle in picture', np.degrees(np.arctan2(fa[1], fa[0]) - np.arctan2(d[1], d[0])))

# ---------------------------------------------------------------- small helpers
from scipy.interpolate import PchipInterpolator


def ribbon(pts, wid, n=60):
    """tapered line through points as a polygon"""
    from scipy.interpolate import CubicSpline
    p = np.array(pts, float); t = np.linspace(0, 1, len(p)); q = np.linspace(0, 1, n); c = CubicSpline(t, p)(q); d = np.gradient(c, axis=0); d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]; w = np.interp(q, np.linspace(0, 1, len(wid)), wid)[:, None]; m = np.stack([-d[:, 1], d[:, 0]], 1) * w
    return [tuple(v) for v in np.vstack([c + m, (c - m)[::-1]])]


def over(a, m, col):
    """flat colour through a mask on top of a picture"""
    al = a[..., 3:] / 255; m = m[..., None]; o = m + al * (1 - m); a[..., :3] = np.where(o > 1e-3, (np.array(col, np.float32) * m + a[..., :3] * al * (1 - m)) / np.maximum(o, 1e-3), a[..., :3]); a[..., 3:] = o * 255; return a


# --- crimson inside of the long hair: the painted back hair in the lining colour
hb = load('hairB'); lum = hb[..., :3].mean(2); red = np.clip((hb[..., 0] - hb[..., 1:3].max(2) - 22) / 20, 0, 1)[..., None]
def ramp(a, b, c, d): return np.dstack([np.interp(lum, [8, 18, 30, 44, 100], [a[q], b[q], c[q], d[q], d[q] + 26]) for q in range(3)]).astype(np.float32)
hi = hb.copy(); light = ramp((40, 8, 16), (84, 18, 30), (136, 34, 50), (150, 38, 54)); hi[..., :3] = light * (1 - red) + np.clip(hb[..., :3] * 1.02, 0, 255) * red
shade = hi[..., :3] * np.array([0.735, 0.7, 0.72], np.float32)
H, W = lum.shape; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); half = np.interp(yy, [0, 100, 200, 300, 400, 500, 600, 747], [82, 104, 142, 196, 262, 332, 368, 372]); th_ = (xx - 367.5) / half     # th_ is constant along a strand
rng = np.random.RandomState(11); q, edges = -1.3, []
while q < 1.3: w_ = rng.uniform(0.035, 0.1); edges.append((q, w_, rng.uniform(40, 210), rng.rand())); q += w_
yb = np.full(th_.shape, 0, np.float32)
for q, w_, dep, luck in edges: t = (th_ - q) / w_; m = (t >= 0) & (t < 1); yb = np.where(m, (900 if luck < 0.2 else 200 + 60 * luck + dep * np.clip(1 - np.abs(2 * t - 1), 0, 1) ** 1.25), yb)
k = cv2.GaussianBlur((yy < yb).astype(np.float32), (0, 0), 0.8)[..., None]; hi[..., :3] = hi[..., :3] * (1 - k) + shade * k; save('hairIn', bleed(hi))

# ---------------------------------------------------------------- bell sleeve straightened to a rectangle: u = inner edge .. outer edge, v = band .. cuff corners
sl = load('sleeve')
LX = [(-20, 0), (18, 3), (60, 7), (80, 10), (130, 20), (180, 30), (215, 32.5), (235, 31.5), (250, 33), (290, 31), (340, 36), (390, 42), (440, 46), (480, 40), (530, 33), (570, 27), (605, 20), (617, 17), (660, 8)]
RX = [(-20, 110), (8, 109), (40, 107), (62, 110), (85, 107), (130, 107), (180, 108), (210, 112), (218, 116), (232, 116), (250, 118), (280, 124), (330, 133), (385, 145), (430, 160), (485, 180), (530, 195), (560, 208), (577, 216), (620, 235), (660, 252)]
SW, SH, MU, V0, V1 = 260, 700, 0.06, -0.03, 1.075; yy, xx = np.mgrid[0:SH, 0:SW].astype(np.float32); u = (xx + 0.5) / SW * (1 + 2 * MU) - MU; v = (yy + 0.5) / SH * (V1 - V0) + V0
y = 617 * v - 40 * np.clip(u, 0, 1) * np.clip(v, 0, 2) ** 3; xl = PchipInterpolator(*zip(*LX))(np.clip(y, -20, 660)); xr = PchipInterpolator(*zip(*RX))(np.clip(y, -20, 660)); x = xl + u * (xr - xl)
sn = remap(sl, x - 0.5, y - 0.5); save('sleeveN', bleed(sn))
rim = PchipInterpolator([10, 20, 25, 38, 60, 90, 120, 150, 180, 200, 217, 240], [630, 617, 605, 592.5, 575.5, 561, 553.5, 551.8, 556.5, 565.5, 578, 600])(np.clip(x, 10, 240)); f = sn.copy(); f[..., 3] *= np.clip(rim + 1.6 - y + 0.5, 0, 1); save('sleeveNF', bleed(f))

# ---------------------------------------------------------------- skirt: clean slit, the gold chain as its own swinging piece, the lining behind the legs
sk = load('skirt'); sh_, sw_ = sk.shape[:2]; r_, g_, b_ = sk[..., 0], sk[..., 1], sk[..., 2]
zone = poly(sw_, sh_, [(446, 226), (462, 226), (474, 290), (472, 330), (444, 330), (440, 286)], 0.3)
gold = ((r_ - b_ > 34) & (g_ - b_ > np.where(r_ > 150, 26, 10)) & (r_ > 74)) | ((sk[..., :3].max(2) < 78) & (sk[..., 3] > 200) & (poly(sw_, sh_, [(449, 224), (461, 224), (468, 322), (450, 322)], 0) > 0.5))
gold = cv2.medianBlur(gold.astype(np.uint8) * 255, 3).astype(np.float32) / 255; ch = sk.copy(); ch[..., 3] = 255 * np.minimum(gold, zone) * (sk[..., 3] > 170); ch = ch[222:328, 440:476]; save('chain', bleed(cv2.resize(ch, None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC)))
slit = poly(sw_, sh_, [(452.6, 232), (448.6, 240), (445.4, 262), (441.6, 284), (440, 290), (440, 335), (479, 335), (476, 290), (471.4, 274), (465.4, 254), (461.6, 240), (459.6, 232)], 0.5); sk[..., 3] *= 1 - slit
cap = poly(sw_, sh_, [(448, 222.5), (464, 222.5), (459.6, 237), (456.4, 243), (453.2, 237)], 0.5)[..., None]; sk[..., :3] = sk[..., :3] * (1 - cap) + np.array([34, 30, 33.]) * cap; sk[..., 3] = np.maximum(sk[..., 3], cap[..., 0] * 255); save('skirtF', bleed(sk))
B = np.zeros((200, 400, 4), np.float32); B[..., :3] = (150, 26, 42); B[..., 3] = 255; B[:70, :, :3] = (96, 16, 28); B[190:, :, :3] = (30, 10, 16); save('skirtBack', B)

# ---------------------------------------------------------------- bare skin of the other layers in the tone of the portrait
for n, g_ in (('arm', BODY), ('hand', HAND), ('handOpen', HAND), ('handFist', HAND), ('handPoint', HAND), ('handHold', HAND)): save(n + 'C', bleed(skin(load(n), g_)))

# ---------------------------------------------------------------- shoulder: the top of the arm is a piece of its own that turns with the arm; the torso underneath gets the side of the chest and its outline
tc = skin(load('torso'), BODY); H, W = tc.shape[:2]; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); sk = tc[50:70, 370:385, :3].reshape(-1, 3).mean(0); LINE = (120, 66, 58)
edge = [(404, 10), (404, 50), (407, 64), (406.5, 80), (402.5, 96), (399.5, 108), (399, 115), (403, 121), (409, 131), (412.5, 138), (414, 141), (419.5, 153), (425, 170), (426, 184)]
arm_ = poly(W, H, edge + [(480, 184), (480, 10)]) * np.where(yy < 66, np.clip((xx - 402) / 12, 0, 1), 1) * np.clip((yy - 30) / 16, 0, 1)
pc = tc.copy(); pc[..., 3] *= arm_; pad = np.zeros((160, 80, 4), np.float32); pad[:, :75] = pc[20:180, 392:467]; save('shoulderC', bleed(pad))
side = [(428, 40), (427.5, 66), (424.5, 85), (420.5, 104), (416.5, 122), (413.5, 138)]
right = poly(W, H, [(404, 44)] + edge[1:10] + side[::-1] + [(428, 44)], 0.4); body = tc.copy(); body[..., :3] = body[..., :3] * (1 - right[..., None]) + sk * right[..., None]        # skin under the arm instead of the crease
out = poly(W, H, side + [(415.5, 141), (421, 153), (426.5, 170), (428, 184), (480, 184), (480, 40)], 0.5); cap = np.clip((62 - yy) / 14, 0, 1); body[..., 3] *= 1 - out * (1 - cap)
over(body, poly(W, H, ribbon(side[1:], [0.3, 1.1, 1.3, 1.3, 1.2]), 0.4), LINE); fr = (yy > 137) & (yy < 184) & (xx > 395) & (body[..., :3].mean(2) > 88); body[fr, :3] = (22, 16, 18)
m = np.where(yy < 138, xx < 90, (xx < 58) & (yy < 186)); body[m] = body[:, ::-1][m]
for x in range(96, 368):                                            # no line across the neck: there the neck of the design runs into the shoulders
    y0 = int(np.argmax(body[:, x, 3] > 128)); k = min(1, (x - 95) / 8, (368 - x) / 8); n_ = 9; body[max(0, y0 - 1):y0 + n_, x, :3] = body[max(0, y0 - 1):y0 + n_, x, :3] * (1 - k) + sk * k
save('torsoB', bleed(body))
