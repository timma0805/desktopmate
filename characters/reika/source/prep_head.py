# Cuts Reika's head out of her design picture: face skin, eyes, brows, mouth, earrings, front hair with the long lock, crimson lining beside the neck.
# Every layer keeps the design's own pixels at the design's own places; only what another layer covers is filled in. Laid on top of each other at rest they give the design again.
#   python -I characters/reika/source/prep_head.py        writes into characters/reika/parts
import sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.interpolate import PchipInterpolator

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'parts'
Z, X0, Y0, X1, Y1 = 4, 470, 0, 870, 620                          # working copy: Z pixels per design pixel, part of the design used
src = Image.open(ROOT / 'source' / 'design.png').convert('RGB').crop((X0, Y0, X1, Y1))
W, H = src.width * Z, src.height * Z
D = np.clip(np.array(src.resize((W, H), Image.BICUBIC)), 0, 255).astype(np.float32); lum = D.mean(2)


def poly(pts, soft=0.35, box=None):
    """mask 0..1 of a polygon given in design pixels; soft = width of its edge in design pixels"""
    m = Image.new('L', (W * 2, H * 2)); ImageDraw.Draw(m).polygon([((x - X0) * Z * 2, (y - Y0) * Z * 2) for x, y in pts], fill=255)
    m = np.array(m.resize((W, H), Image.BOX)).astype(np.float32) / 255
    return cv2.GaussianBlur(m, (0, 0), soft * Z) if soft else m


def ribbon(pts, wid, n=80):
    """tapered stroke through points as a polygon, wid = half widths along it"""
    p = np.array(pts, float); t = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; q = np.linspace(0, t[-1], n); c = PchipInterpolator(t, p)(q); d = np.gradient(c, axis=0); d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]
    w = np.interp(q, np.linspace(0, t[-1], len(wid)), wid)[:, None]; m = np.stack([-d[:, 1], d[:, 0]], 1) * w; return [tuple(v) for v in np.vstack([c + m, (c - m)[::-1]])]


def grow(m, px): r = max(1, int(round(abs(px) * Z))); k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)); return (cv2.dilate if px > 0 else cv2.erode)(m.astype(np.uint8), k) > 0


def fill(img, known, smooth=250):
    """smooth surface through the known pixels (pyramid fill, then relaxation)"""
    a, w = [img * known[..., None].astype(np.float32)], [known.astype(np.float32)]
    while min(a[-1].shape[:2]) > 4: a.append(cv2.pyrDown(a[-1])); w.append(cv2.pyrDown(w[-1]))
    o = a[-1] / np.maximum(w[-1], 1e-4)[..., None]
    for i in range(len(a) - 2, -1, -1): h, v = a[i].shape[:2]; up = cv2.resize(o, (v, h), interpolation=cv2.INTER_LINEAR); k = np.clip(w[i] * 1.5, 0, 1)[..., None]; o = a[i] / np.maximum(w[i], 1e-4)[..., None] * k + up * (1 - k)
    k = known[..., None].astype(np.float32); o = img * k + o * (1 - k)
    for r in (9, 5, 3):
        for _ in range(smooth // 3): o = img * k + cv2.blur(o, (r, r)) * (1 - k)
    return o


def over(b, top, a): return b * (1 - a[..., None]) + top * a[..., None]


def lift(d, b, a_min=None, limit=None):
    """the least opaque layer that turns picture b into picture d (then at least a_min): returns colour, opacity"""
    n = np.where(d < b, (b - d) / np.maximum(b, 1), (d - b) / np.maximum(255 - b, 1)).max(2); n = np.clip(n, 0, 1)
    if a_min is not None: n = np.maximum(n, a_min)
    if limit is not None: n = n * limit
    c = b + (d - b) / np.maximum(n, 1e-3)[..., None]; return np.clip(c, 0, 255), n


def bleed(a):
    """transparent pixels get the colour of the nearest painted one (clean edges when scaled)"""
    solid = a[..., 3] > 60
    if solid.all() or not solid.any(): return a
    lab = cv2.distanceTransformWithLabels((~solid).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]; ys, xs = np.where(solid); idx = np.zeros(lab.max() + 1, np.int64); idx[lab[ys, xs]] = np.arange(len(ys)); j = idx[lab]
    o = a.copy(); t = ~solid & (a[..., 3] < 6); o[t, :3] = a[ys[j[t]], xs[j[t]], :3]; return o


def save(name, rgb, al, box, k):
    """box in design pixels, k = pixels per design pixel in the file"""
    x0, y0, x1, y1 = [int(round(v * Z)) for v in (box[0] - X0, box[1] - Y0, box[2] - X0, box[3] - Y0)]; a = np.dstack([rgb, al * 255])[y0:y1, x0:x1].astype(np.float32); a = bleed(a)
    p = a.copy(); p[..., :3] *= p[..., 3:] / 255; n = (int(round((box[2] - box[0]) * k)), int(round((box[3] - box[1]) * k)))
    if k != Z: p = cv2.resize(p, n, interpolation=cv2.INTER_AREA); q = cv2.resize(a[..., :3], n, interpolation=cv2.INTER_AREA); s = np.maximum(p[..., 3:], 1e-3) / 255; p[..., :3] = np.where(p[..., 3:] > 4, np.clip(p[..., :3] / s, 0, 255), q); a = p
    Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8)).save(OUT / (name + '.png')); print(name, a.shape[1], a.shape[0], 'box', box)


# ---------------------------------------------------------------- outlines traced on the design (design pixels)
JAW = [(600.6, 189), (601.7, 191.7), (606.1, 203.3), (611.7, 213.9), (618.9, 226.1), (622.2, 232.8), (627.2, 239.4), (632.8, 245.6), (639.4, 250.6), (647.2, 255.6), (655, 260), (663.9, 265.2), (672.8, 269.4), (679.4, 272.2), (683.9, 273.9), (687.2, 273.9), (690.6, 272.2), (696.1, 267.8), (703.9, 261.7), (711.7, 254.8), (718.3, 248.6), (724.4, 241.7), (729.4, 235.6), (733.9, 227.8), (737.2, 218.3), (739.4, 209.4), (741.1, 199.4), (743.9, 191.7), (744.4, 185)]
SKULL = [(749.6, 170), (751, 150), (747.6, 124), (739, 96), (722, 76), (700, 64), (670, 64), (640, 74), (618, 92), (606, 115), (600, 140), (598, 165), (599, 180)]       # under the hair
EAR_L = [(597, 190), (596, 205), (597.4, 213), (600.6, 219.4), (603, 223), (606.5, 226.2), (610, 228.9), (613, 230.4), (616, 230.2), (619.6, 228.4), (616, 220), (608, 206), (602, 192)]
EAR_R = [(743, 186), (745, 176), (747.5, 168), (749.4, 164.5), (751, 161), (752.6, 158.4), (755.2, 156), (758.2, 154.8), (761.2, 155.8), (763.8, 159), (765.6, 163), (767, 168), (767.6, 174), (767.4, 180), (766.4, 184.8), (764, 189.2), (761, 193.7), (758, 198.7), (755.6, 202.6), (753.4, 206.4), (750, 211), (740, 210.7), (741.1, 199.4), (743.9, 191.7)]
EYE_ZONE = {'L': [(597, 188.5), (599, 183), (605, 175.5), (611, 171.5), (616, 170.6), (624, 171.2), (632, 171.6), (640, 173.4), (645.5, 176), (650, 179.2), (657.5, 180.8), (658, 184.4), (651, 185.6), (647, 189.4), (640, 192.6), (632, 195), (622, 198), (615, 198), (607, 195), (602.6, 191)],
            'R': [(689.4, 172.4), (692.6, 167), (696.8, 162.4), (701, 158.9), (706, 156), (712, 153.8), (717, 152.8), (719, 148.6), (724, 148), (727, 149.8), (734, 149), (739, 152), (743, 154.6), (750, 154.2), (750, 158.8), (742, 162), (738.6, 165.4), (736, 170.4), (731.4, 175.4), (726, 178.4), (716, 179.4), (705, 178.6), (697, 178.4), (689.4, 176.8)]}
MOUTH_ZONE = [(658.4, 233), (661.5, 239.4), (668, 243), (674, 246.4), (680, 248.6), (688, 247.4), (694, 241), (702.4, 231), (701.8, 226.4), (694, 227.6), (684, 227.6), (674, 229.2), (666, 232)]
BROW = {'L': [(588, 160.4), (600, 158.2), (610, 156.2), (618, 155.2), (626, 155.2), (630, 155.8), (634, 154.2), (638, 154.2), (643, 155), (647, 156.6), (650.4, 159.4), (649.8, 161), (645, 159.6), (640, 158.8), (634, 159.2), (630, 159), (624, 158), (616, 158.2), (606, 159.8), (598, 161.2), (588, 162.6)],
        'R': [(681.6, 152.6), (685.6, 147.4), (692, 142.9), (700, 139.5), (710, 136.9), (720, 135.9), (730, 135.9), (738, 137.1), (747, 139), (747, 141.2), (738, 140.2), (730, 139.2), (722, 139.3), (714, 140.5), (706, 142.9), (698, 146), (690, 149.9), (683, 153.8)]}
STRAND_A = [(654.4, 138), (653.4, 148.8), (652.2, 158), (650.3, 167.5), (648.4, 176), (645.6, 183.8), (643.1, 189.4), (640, 196.3), (635, 202.5), (630, 206), (625.3, 208.1), (625.6, 208.9), (631.3, 206.6), (637.5, 201.6), (641.9, 196), (646.3, 190.2), (651.3, 183.9), (655, 177.6), (660, 170.2), (665, 160.2), (669.4, 150.2), (673.1, 141.3), (676.3, 133.8), (677.5, 122), (656, 122)]
STRAND_B = [(677.5, 131.9), (675.6, 140.6), (673.8, 150.6), (671.3, 161.3), (668.8, 173.8), (665, 182.5), (660, 190), (655, 196.9), (650.9, 199.4), (651.3, 200), (655.8, 197.6), (660.8, 191.4), (665.8, 184.5), (670.7, 176.6), (675, 165), (678.8, 153.8), (681.3, 142.5), (683.1, 131.3), (684.4, 120), (677.5, 120)]
STRAND_R = [(735.4, 150), (738.4, 158.5), (740.4, 166), (742.6, 174), (744.8, 182), (748, 191), (751, 198), (752.8, 206), (753.4, 214), (762, 214), (757.6, 201), (755, 191.6), (752.8, 182), (751, 175), (749.6, 168.5), (746.4, 163), (745, 158), (743.4, 150)]
HAIRSIDE = [(602.6, 190.4), (612, 198.5), (622, 199.2), (633, 196), (641, 193.2), (643, 190), (640, 196.2), (634.8, 202.3), (629.8, 205.8), (624.6, 207.9), (625, 209.6), (632, 207.4), (638.6, 202), (650, 200.6), (656.6, 198), (661.8, 191.8), (667, 184.8), (672, 176.6), (676.4, 165), (680.2, 153.8), (682.8, 142.5), (684.6, 131.3), (685.8, 120), (686.4, 106), (686, 92), (692, 91.4), (700, 91.6), (707, 95), (713, 100.5), (717.4, 106), (721.8, 118), (725.8, 130), (728.8, 142), (731, 151), (735, 157), (738.8, 166), (741.6, 175), (744, 184), (747.2, 192), (750.2, 198.4), (751.8, 205)]
CLEAR = HAIRSIDE + [(751.4, 212), (745, 214), (742, 222), (737, 234), (728, 246), (712, 262), (690, 279), (684, 279), (660, 268), (636, 253), (620, 236), (612, 224), (603, 206), (598, 190)]   # skin that no strand crosses
EAR_CLEAR = {'L': [(602, 193), (602.4, 210), (602.2, 220.6), (603.6, 223.8), (607, 226.8), (610, 229.4), (620, 229.6), (612, 212), (603, 193)], 'R': [(750, 166.6), (750.9, 171.5), (753.6, 181), (756.2, 191), (758.4, 199.6), (775, 180), (768, 150), (758, 152.4), (754.2, 155), (751.9, 159.4)], 'r': [(742, 189), (746.6, 189), (750, 198), (751.4, 204), (744, 204)]}
HOOK = {'L': [(609.2, 224.4), (611.4, 222.8), (614.2, 225.4), (615.8, 231), (609.2, 232.4)], 'R': [(745.4, 205), (748.4, 202.8), (751.4, 205), (752, 212.4), (745.2, 212.4)]}
LID = {'L': dict(up=[(610.6, 184.6), (614, 182.2), (618.5, 180), (621, 178.6), (625, 177.2), (630, 176.4), (636, 176.7), (641, 178.2), (644, 180), (646.8, 181.6), (649.6, 183.6)], low=[(610.6, 184.6), (613, 187), (616, 189.6), (619, 191.2), (622, 192), (625.4, 191.8), (630, 190.7), (636, 189.3), (641, 187.7), (645, 186.2), (649.6, 183.6)], iris=(632, 182.5, 11.9, 11.1)),
       'R': dict(up=[(691, 174), (695, 170), (699, 166.6), (703, 163), (707, 161), (711, 160.1), (716, 159.9), (720, 160), (724, 160.3), (728, 161), (732.6, 162.2)], low=[(691, 174), (694, 175.2), (697, 175.6), (701, 175.2), (704, 174.9), (710, 174.8), (716, 174.8), (720, 174.3), (724, 173), (728, 170.4), (730.6, 167), (732.6, 162.2)], iris=(711.8, 166.6, 11.5, 11.7))}
TOP_LASH = {'L': [(588, 190), (588, 184.4), (596, 180), (603, 173), (611, 169.4), (617.4, 170), (616.4, 175.6), (611.4, 180.4), (607, 186), (601.4, 189.8)], 'R': [(730.4, 148.8), (738, 151.4), (743.4, 154.2), (750.6, 153.8), (750.6, 159.2), (742.6, 162.6), (739, 166), (735.6, 170), (733.4, 166), (734, 160)]}
EXCL = [(601, 219.2), (603.2, 226), (605, 235), (607.4, 246), (608.4, 258), (611.6, 270), (616.5, 281), (622, 290), (626, 294.6), (620, 293.6), (613.6, 288.6), (608, 284), (605.4, 288), (605.2, 305), (606, 320), (606.2, 333), (606, 341), (606, 630), (880, 630), (880, 337), (832, 336.4), (815, 336.4), (790, 335.4), (783, 334.8), (779, 333), (773, 322), (768, 310), (764, 298), (761, 287), (759, 275), (757.6, 262), (756.6, 250), (755, 237), (753, 225), (752.6, 214), (753.4, 206.4), (740, 200), (690, 230), (610, 205)]   # beside and below the neck: no hair bulk
LOWL = [(559.5, 333.4), (545, 332.6), (532, 332.4), (522, 334.4), (513, 338.6), (505, 345), (498, 353.5), (480, 385), (460, 405), (460, 630), (607, 630), (607, 333.4)]
LOCK = [(559.6, 330), (556.9, 350), (551, 366.7), (545, 381.7), (537.5, 395), (531, 407), (534.8, 411), (530.6, 425), (525.6, 435), (518, 450), (512, 462), (508, 476), (504, 497), (501.8, 513), (503.4, 529), (508, 537), (511.2, 540.4), (510.6, 526), (512.6, 543), (516.8, 558), (523, 572), (530, 582), (538.4, 591.4), (533.6, 580), (531, 572), (538, 578), (546, 583.4), (556, 588), (566, 589.6), (575, 586), (579, 583), (570, 586), (561.7, 586.4), (553, 579.6), (546.7, 566.7), (541.7, 553), (537.5, 540), (534.2, 526.7), (534, 510), (535.8, 496.7), (540, 480), (545, 466.7), (548.4, 453), (555, 440), (561.7, 428), (570.8, 410), (578, 396.7), (583.4, 385), (588.6, 371.7), (594, 358), (597.8, 349.6), (599.4, 340), (606, 333), (606, 326)]
WISPS = [([(639.5, 284), (637.8, 295), (635.5, 305), (633.4, 315), (630.4, 325), (624.4, 336), (617.8, 345), (609.6, 354.6), (600, 363.6), (589.6, 372), (580, 379)], [0.3, 0.9, 1.4, 1.8, 2.3, 2.6, 2.6, 2.5, 2.4, 2, 1.2]),
         ([(602, 336), (601.8, 350), (599.4, 366), (594.2, 385), (584, 403), (577.6, 411.6), (569.8, 421), (563, 430), (556, 443), (548.4, 463), (542, 490), (539.4, 513), (540.4, 533), (545.5, 547), (555.5, 560), (568, 565.8)], [3, 2.8, 2.2, 1.9, 1.9, 1.8, 1.4, 1.1, 0.9, 0.8, 0.8, 0.7, 0.5, 0.2]),
         ([(532.4, 404), (523, 420), (515, 433), (508, 443), (500, 460), (495.4, 476), (493.6, 492)], [1.6, 1.5, 1.2, 1, 0.8, 0.6, 0.3]),
         ([(512, 461), (503.6, 481), (497.4, 497), (492.6, 512), (490.6, 530), (491.2, 545), (494.6, 557.6), (502, 568.6), (510, 575)], [1.4, 1.7, 1.6, 1.5, 1.4, 1.3, 1.1, 0.8, 0.3])]
JEWEL = {'L': [(609.2, 229.5), (610.2, 226), (612, 224.2), (613.9, 226.2), (615.4, 231), (615, 235), (613.6, 238.5), (613.4, 241), (615.6, 242.2), (615.4, 245.2), (613.6, 246.2), (613.8, 248.4), (614.4, 252), (617, 260), (620.2, 269.4), (616.8, 275.7), (613.3, 281.6), (610.2, 274.8), (606.8, 263.5), (606.2, 259), (608.8, 252.4), (611.2, 248.4), (611, 246), (609.4, 245.2), (609.2, 242.4), (611.2, 241.2), (611, 238.6), (609.6, 235.6), (608.8, 232)],
         'R': [(745.8, 211.5), (745.2, 207.5), (746, 204.2), (748.2, 202.8), (750.6, 203.8), (751.7, 207.4), (751.4, 211.5), (750.1, 215.6), (749.8, 218.8), (751.6, 220), (751.5, 222.6), (750, 223.8), (751, 229), (753.8, 239), (756.6, 248.4), (753.2, 255.7), (749.4, 263.2), (745.4, 255.8), (741, 248.6), (743.8, 239.4), (746.6, 229.4), (748, 223.4), (746, 223.6), (745.3, 221.6), (745.4, 219.8), (747.8, 218.8), (747.7, 215.5), (746.4, 212.6)]}
INK_ZONE = {'L': [(601, 191.4), (604, 187), (608, 183.4), (612, 179.6), (616, 175), (618.6, 171.8), (624, 171.2), (632, 171.6), (640, 173.4), (645.5, 176), (650, 179.2), (657.5, 180.8), (658, 184.4), (651, 185.6), (647, 189.4), (640, 192.6), (632, 195), (622, 198), (615, 198), (607, 195), (602.6, 191.6)],
            'R': [(689.4, 172.4), (692.6, 167), (696.8, 162.4), (701, 158.9), (706, 156), (712, 153.8), (717, 152.8), (719, 148.6), (724, 148), (727, 149.8), (730, 151), (733.4, 152.6), (737, 155.4), (741, 157), (739, 160.6), (737.4, 164.6), (736, 170.4), (731.4, 175.4), (726, 178.4), (716, 179.4), (705, 178.6), (697, 178.4), (689.4, 176.8)]}
CREASE = [(628.6, 169.6), (632, 168.2), (640, 168.8), (646, 171.6), (650, 175), (649, 178.4), (645.5, 176), (640, 173.4), (632, 171)]          # fold of the left eyelid
BULK = [[(586, 55), (705, 55), (697, 84), (684, 92), (660, 110), (642, 120), (630, 138), (619, 157), (613, 170), (608.6, 176.6), (603, 183), (599.4, 189), (598.8, 200), (600, 219), (590, 224)], [(697, 84), (705, 55), (770, 55), (764, 153), (757, 152.4), (751, 157), (748.4, 148), (744.6, 130), (737.4, 112), (724, 99), (712, 90)]]          # solid hair over the face (without the strands of the fringe)
WING = [(731.6, 148.6), (738, 151), (743.4, 154), (751, 153.4), (751, 159.8), (742.8, 163), (739.4, 166.4), (737, 169), (734.4, 160)]
WING_INK = [(730.6, 152.4), (736, 154.4), (741, 155.4), (746, 154.6), (750, 154.4), (750, 157.6), (745, 158.8), (741.4, 160.4), (738.6, 163), (736.6, 166.6), (734, 169.4), (733.4, 162)]
NECK = [(648.5, 226), (649.6, 246), (650.3, 258.6), (651.4, 266.4), (652.4, 276.4), (653.2, 285), (651.6, 287.6), (650.9, 295), (650.7, 302.9), (650.4, 305), (649, 309.3), (646.7, 313.3), (642.1, 315.7), (635.7, 319.3), (627.9, 322.9), (617.9, 326.4), (606.4, 330), (594, 333.4), (582, 336), (582, 352), (792, 352), (792, 338), (783.6, 335.7), (775, 332.9), (766.4, 329.6), (756.4, 326.4), (747.9, 322.9), (739.3, 319.3), (732.1, 315), (728.6, 310), (726.7, 305), (726.1, 301), (725.6, 295), (724.7, 287.9), (723.6, 284.3), (721.7, 285), (721.4, 277.9), (721.3, 266.4), (721.6, 253.6), (722.1, 242.9), (722.6, 226)]
GEM = [(688.6, 310.4), (691.2, 314.2), (702.8, 329.7), (688.6, 348.8), (674.2, 329.7), (686, 314.2)]
ENDS_R = [(724, 152.8), (733.4, 152.4), (735.4, 150.4), (738.2, 158.5), (740.2, 166), (741.4, 171), (734, 173), (726, 160)]            # under the outer lashes of the right eye, beside the strand
TIP_R = [(744.5, 140), (752, 148), (753.6, 155.4), (751.4, 160), (750.4, 165.4), (749.4, 165.8), (747.8, 158)]            # hair in front of the right ear
PANEL_L = [(601.4, 220), (603.6, 226), (605.4, 235), (607.8, 246), (608.8, 258), (612, 270), (617, 281), (622.4, 289.6), (627, 295.6), (620, 294.4), (613.2, 289.4), (608, 285), (606.2, 289), (606, 305), (606.8, 320), (607, 329.4), (622, 325), (636, 319), (646, 313.4), (650, 306), (651.4, 299), (652.4, 284), (651, 268), (649.6, 258.6), (640, 252.4), (630, 244.4), (621, 233), (618, 229.4), (612, 231), (606, 227)]
PANEL_R = [(741, 212), (752.2, 212), (752.6, 225), (754.6, 237), (756.2, 250), (757.2, 262), (758.6, 275), (760.6, 287), (763.6, 298), (767.6, 310), (772.6, 322), (776, 330), (760, 327), (745, 321), (732, 314), (727.4, 305), (725.4, 294), (723.4, 283), (722.8, 262), (723.6, 246), (731, 237), (737, 224)]
PANEL = [(597, 205), (640, 215), (690, 225), (735, 200), (770, 205), (778, 300), (788, 345), (600, 345), (598, 320)]


# ---------------------------------------------------------------- face skin with ears; eyes, brows, mouth and hair are filled with the skin around them
def near(pts, px): m = Image.new('L', (W, H)); ImageDraw.Draw(m).line([((x - X0) * Z, (y - Y0) * Z) for x, y in pts], fill=255, width=int(px * 2 * Z)); return np.array(m) > 0


sil = np.maximum(poly(JAW + SKULL, 0), np.maximum(poly(EAR_L, 0), poly(EAR_R, 0))); SIL = cv2.GaussianBlur(sil, (0, 0), 0.32 * Z); inside = sil > 0.5
zone = {k: poly(v, 0) > 0.5 for k, v in (('eL', EYE_ZONE['L']), ('eR', EYE_ZONE['R']), ('m', MOUTH_ZONE), ('bL', BROW['L']), ('bR', BROW['R']), ('hL', HOOK['L']), ('hR', HOOK['R']))}; zone['bL'], zone['bR'] = grow(zone['bL'], 1.3), grow(zone['bR'], 1.1); zones = np.logical_or.reduce(list(zone.values()))
strands = np.maximum(np.maximum(poly(STRAND_A), poly(STRAND_B)), poly(STRAND_R)); rim = near(HAIRSIDE, 2.4); clear = (poly(CLEAR, 0) > 0.5) & ~rim; ears = np.maximum(np.maximum(poly(EAR_CLEAR['L'], 0), poly(EAR_CLEAR['R'], 0)), poly(EAR_CLEAR['r'], 0)) > 0.5
skin = (D[..., 0] > 190) & (lum > 146); skin = grow(cv2.morphologyEx(skin.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)), -1.5) & ~(poly(CLEAR, 0) > 0.5)
keep = inside & (clear | ears | (skin & (strands < 0.02)) | ((poly(CREASE, 0) > 0.5) & (strands < 0.02))) & ~zones                                 # pixels of the design that stay; next to the hair the skin is smooth, what the design shows there goes to the hair
srcm = keep & (lum > 184) & ~grow(keep & (lum < 150), 1.4) & ~grow(~inside, 0.5)                    # pixels the fill is taken from
bx = slice(int((55 - Y0) * Z), int((285 - Y0) * Z)), slice(int((585 - X0) * Z), int((780 - X0) * Z)); FACE = D.copy(); FACE[bx] = fill(D[bx], srcm[bx]); k_ = cv2.GaussianBlur(grow(keep, -0.35).astype(np.float32), (0, 0), 0.45 * Z)[..., None]; k_ = np.where((keep & (lum < 170))[..., None], 1.0, k_); FACE = D * k_ + FACE * (1 - k_)
rx, ry_ = zip(*[(745, 158), (746.4, 163), (749.6, 168.5), (751, 175), (752.8, 182), (755, 191.6), (757.6, 201), (758.6, 205)]); lx_, ly_ = zip(*[(738.4, 158.5), (740.4, 166), (742.6, 174), (744.8, 182), (748, 191), (751, 198), (752.8, 206)])       # behind the strand that crosses the right ear the ear goes on from both sides
for y in range(int(168.4 * Z), int(204 * Z)):
    a, b = (np.interp(y / Z, ly_, lx_) - X0) * Z, (np.interp(y / Z, ry_, rx) - X0) * Z; m_ = int(b + 5) if y > 191 * Z else int((a + b) / 2 + (4 if y > 186 * Z else -8)); FACE[y, int(a - 2):m_] = D[y, int(a - 7)] if y > 187 * Z else FACE[y, int(a - 2):m_]; FACE[y, m_:int(b + 5)] = D[y, int(b + 9)]
b_ = slice(int(160 * Z), int(206 * Z)), slice(int((734 - X0) * Z), int((762 - X0) * Z)); m = cv2.GaussianBlur(grow(poly(STRAND_R, 0) > 0.5, 2.6).astype(np.float32), (0, 0), 0.7 * Z)[b_][..., None]; FACE[b_] = cv2.GaussianBlur(FACE[b_], (0, 0), sigmaX=3.5, sigmaY=11) * m + FACE[b_] * (1 - m)
for pts, px, sg in (([(750.2, 164), (750.2, 173), (752.6, 178.4), (755.6, 188), (757.4, 198)], 1.3, 0.8), ([(745.6, 168), (747, 176), (749, 186), (752, 196)], 1.6, 1.2)): m = cv2.GaussianBlur(near(pts, px).astype(np.float32), (0, 0), 0.5 * Z)[..., None]; FACE = cv2.GaussianBlur(FACE, (0, 0), sg * Z) * m + FACE * (1 - m)      # no seam between the ear and what was filled in
m = poly([(749.6, 198.6), (757.6, 198.6), (753.4, 206.4), (749.6, 211.4)], 0.6)[..., None]; FACE = FACE * (1 - m) + np.array([249, 224, 211], np.float32) * m; m = poly(ribbon([(758, 198.4), (755.6, 202.4), (753.2, 206.4), (750, 210.8)], [0.9, 0.9]), 0.2)[..., None] * 0.85; FACE = FACE * (1 - m) + np.array([104, 62, 58], np.float32) * m      # ear lobe under the strand
lite = inside & (lum > 196) & (D[..., 0] > 225) & ~zones & ~near(HAIRSIDE, 3.4); FACE = np.where(lite[..., None], np.maximum(FACE, D), FACE)                 # light rims beside the strands belong to the skin
soft_ = cv2.GaussianBlur((near(HAIRSIDE, 4.2) & (FACE.mean(2) > 172)).astype(np.float32), (0, 0), 0.6 * Z)[..., None] * inside[..., None]; FACE = FACE * (1 - soft_) + cv2.GaussianBlur(FACE, (0, 0), 1.7 * Z) * soft_                 # no edge in the skin where the hair ends
core = grow(inside, -0.3); lab = cv2.distanceTransformWithLabels((~core).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]; ys, xs = np.where(core); idx = np.zeros(lab.max() + 1, np.int64); idx[lab[ys, xs]] = np.arange(len(ys)); t = grow(inside, 2) & ~core; FACE[t] = FACE[ys[idx[lab[t]]], xs[idx[lab[t]]]]      # the outline itself runs out to the edge


# ---------------------------------------------------------------- eyes: white, whole iris, lash line; what a strand or a lid covers in the design is completed
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); xx = (xx + 0.5) / Z + X0; yy = (yy + 0.5) / Z + Y0
strandA = poly(STRAND_A); EYE = {}; UNDER = over(D, FACE, SIL)                                     # UNDER: everything below the hair, grown layer by layer
MO, MA = lift(D, FACE, None, np.clip(cv2.GaussianBlur(grow(poly(MOUTH_ZONE, 0) > 0.5, 0.01).astype(np.float32), (0, 0), 1.0), 0, 1)); MA = np.where(MA < 0.03, 0, MA); UNDER = over(UNDER, MO, MA)
DE = D.copy()                                                                                      # the design without the strand across the inner corner of the left eye
for S in 'LR':
    L = LID[S]; cx, cy, r, ry = L['iris']; ux, uy = zip(*L['up']); lx, ly = zip(*L['low']); up, low = PchipInterpolator(ux, uy), PchipInterpolator(lx, ly); opening = poly(L['up'] + L['low'][::-1][1:-1], 0) > 0.5
    disc = np.hypot((xx - cx) / r, (yy - cy) / ry); q = slice(int((cy - 24 - Y0) * Z), int((cy + 24 - Y0) * Z)), slice(int((cx - 40 - X0) * Z), int((cx + 40 - X0) * Z)); hid = grow(strandA > 0.2, 0.8)
    wk = (grow(opening, -0.8) & (disc > 1.26) & (lum > 168) & ~hid) | (np.hypot(xx - 644.9, yy - 183) < 0.55); WH = np.full_like(D, 240.0); WH[q] = fill(D[q], wk[q]); WH[q] = np.where(wk[q][..., None], D[q], WH[q])
    light = grow(opening, -0.3) & (disc > 1.28) & ~hid; WH = np.where(light[..., None], np.maximum(WH, D), WH); u_ = up(np.clip(xx, ux[0], ux[-1])); WH = np.maximum(WH, 228 * np.clip((yy - u_ - 2) / 3, 0, 1)[..., None]); k = np.clip((u_ + 0.75 - yy) / 0.5, 0, 1)[..., None]; WH = WH * (1 - k) + np.array([30, 13, 17], np.float32) * k; lidup = poly([(x, y - 1.4) for x, y in L['up']] + L['up'][::-1], 0) > 0.5; wa = cv2.GaussianBlur((opening | lidup).astype(np.float32), (0, 0), 0.2 * Z)
    vis = grow(opening, -0.35) & ~hid; ik = vis & (disc < 1.07); IR = np.zeros_like(D); IR[q] = fill(D[q], ik[q] & (disc[q] < 0.94), 120)
    top = np.clip((up(np.clip(xx, ux[0], ux[-1])) + 1.2 - yy) / 5, 0, 1)[..., None]; IR = IR * (1 - 0.35 * top); rim = np.clip((disc - 0.9) / 0.08, 0, 1)[..., None]; IR = IR * (1 - rim) + np.array([34, 8, 14], np.float32) * rim      # darker under the upper lid, dark outline
    IR = np.where(ik[..., None], D, IR); ia = np.clip((1.045 - disc) * r * 1.4, 0, 1)
    d_ = D.copy()
    if S == 'L':                                                                                   # lid line and lower line go on behind the strand
        patch = np.clip(grow(strandA > 0.02, 0.5).astype(np.float32) * (yy > 172) * (yy < 194), 0, 1); base = over(over(UNDER, WH, wa), IR, ia * wa); line = poly(ribbon([(640.6, 176.4), (645, 178), (649, 180.3), (653, 182), (657, 182.9)], [1.8, 1.3, 0.8, 0.5, 0.2])); l2 = poly(ribbon([(640, 188.4), (645, 186.8), (649.8, 184)], [0.6, 0.5, 0.4]))
        d_ = over(D, over(over(base, np.array([26, 12, 15], np.float32), line), np.array([120, 46, 48], np.float32), l2 * 0.8), cv2.GaussianBlur(patch, (0, 0), 0.8))
    zoneS = cv2.GaussianBlur((poly(INK_ZONE[S], 0) > 0.5).astype(np.float32), (0, 0), 1.2); lit = (zoneS > 0.5) & ~opening & ~hid & (yy > low(np.clip(xx, lx[0], lx[-1])) + 0.6); FACE = np.where(lit[..., None], np.maximum(FACE, D), FACE); UNDER = np.where(lit[..., None], np.maximum(UNDER, D), UNDER)      # the skin is at least as light as the design shows it
    eyeB = over(over(UNDER, WH, wa), IR, ia * (wa > 0.5)); LC, LA = lift(np.minimum(d_, eyeB), eyeB, None, zoneS); LA = np.where((LA < 0.04) | (grow(opening, -1.3) & (disc < 1.3)) | (grow(opening, -0.5) & (np.abs(disc - 1.03) < 0.13)), 0, LA)
    EYE[S] = dict(white=(WH, wa), iris=(IR, ia), lash=(LC, LA)); UNDER = over(eyeB, LC, LA)


# ---------------------------------------------------------------- hair: crown, fringe, side strands and the long lock, with what lies on top of it (lashes, brows, earrings) taken off
def along(d, m, dx_top, dx_low, x_split, blend=20.0):
    """paint over a flat zone by carrying the picture above and below it along the strands; dx = sideways step per row, left and right of x_split"""
    o = d.copy(); ys, xs = np.where(m); r0, r1 = ys.min(), ys.max(); col = np.arange(W)
    k = np.clip((col / Z + X0 - x_split) / blend + 0.5, 0, 1); step = dx_top * (1 - k) + dx_low * k                       # columns: slope of the strands there
    for x in range(xs.min(), xs.max() + 1):
        c = np.where(m[:, x])[0]
        if not len(c): continue
        a, b = c[0] - 3, c[-1] + 3; n = b - a
        for y in range(c[0], c[-1] + 1):
            t = (y - a) / n; xa, xb = x - (y - a) * step[x], x + (b - y) * step[x]; o[y, x] = d[a, int(np.clip(round(xa), 0, W - 1))] * (1 - t) + d[b, int(np.clip(round(xb), 0, W - 1))] * t
    return np.where(m[..., None], o, d)


white = D.min(2); air = (white > 214) & (sil < 0.5) & (yy < 352); dist = cv2.distanceTransform((~air).astype(np.uint8), cv2.DIST_L2, 5) / Z
amin = np.clip((252 - white) / 175, 0, 1); hairA = np.maximum(np.where(dist < 1.6, amin, 0), np.clip((dist - 0.5) / 0.7, 0, 1)); hairA = np.minimum(np.where(air, np.where(amin > 0.06, amin, 0), hairA), np.clip((214 - white) / 40, 0, 1)) * (yy < 350)
DH = along(D, zone['bL'], -0.46, -0.16, 650); DH = along(DH, zone['bR'], 0.24, 0.24, 720)
DH = along(DH, (poly(WING, 0) > 0.5) & ~grow(poly(STRAND_R, 0) > 0.5, 0.3), 0.24, 0.24, 720); DH = along(DH, grow(poly(STRAND_R, 0) > 0.5, 0.3) & (yy > 147.6) & (yy < 169), 0.25, 0.25, 720)
tl = poly(TOP_LASH['L'], 0) > 0.5; darkh = (D.max(2) < 128) & (D[..., 0] - D[..., 1] < 34); q = slice(int(160 * Z), int(200 * Z)), slice(int((580 - X0) * Z), int((640 - X0) * Z)); DH[q] = np.where(tl[q][..., None], fill(DH[q], darkh[q] & ~grow(tl[q], 0.4) & ~(poly(INK_ZONE['L'], 0) > 0.5)[q], 60), DH[q]); d0 = DH.copy(); ys, xs = np.where(tl)
for y, x in zip(ys, xs):                                                                           # strands run on down to the left where the outer lashes were
    n_ = 0; u_, v_ = x, y
    while n_ < 90 and tl[v_, u_]: n_ += 1; u_, v_ = min(W - 1, int(x + 0.85 * n_)), y - n_
    c_ = d0[max(0, v_ - 6), min(W - 1, u_ + 5)]; k_ = 0.75 if c_.max() < 135 and c_[0] - c_[1] < 40 else 0; DH[y, x] = DH[y, x] * (1 - k_) + c_ * k_
DH[q] = np.where(tl[q][..., None], cv2.GaussianBlur(DH[q], (0, 0), 1.2), DH[q])
for S, b in (('L', (595, 216, 628, 288)), ('R', (736, 198, 764, 270))):                               # hair behind the earrings
    q = slice(int(b[1] * Z), int(b[3] * Z)), slice(int((b[0] - X0) * Z), int((b[2] - X0) * Z)); jw = grow(poly(JEWEL[S], 0) > 0.5, 0.9)[q]; DH[q] = np.where(jw[..., None], fill(DH[q], darkh[q] & ~grow(jw, 0.5), 60), DH[q])
# opacity inside the face: how much darker than the skin and the eyes under it; the big strands are solid
B = UNDER; n = np.clip(np.max((B - DH) / np.maximum(B, 1), 2), 0, 1); solid = np.maximum(strands, 0); t = np.clip((n - 0.16) / 0.36, 0, 1); t = t * t * (3 - 2 * t); s_ = np.clip((n - 0.08) / 0.16, 0, 1); inner = np.maximum(np.maximum(n, t), np.where(poly(EYE_ZONE['L'], 0) > 0.5, solid, solid * s_))
eyes_ = (poly(INK_ZONE['L'], 0) > 0.5) | (poly(LID['L']['up'] + LID['L']['low'][::-1][1:-1], 0) > 0.5) | (poly(LID['R']['up'] + LID['R']['low'][::-1][1:-1], 0) > 0.5); inner *= 1 - ((poly(CLEAR, 0) > 0.5) & ~near(HAIRSIDE, 2.6)) * 1.0
inner = np.where(((n < 0.045) & (solid < 0.5)) | (eyes_ & ~grow(strandA > 0.02, 0.9)) | (ears & ~grow(strands > 0.02, 0.8)) | grow(zone['hL'] | zone['hR'], 1.2) | ((poly(CREASE, 0) > 0.5) & (strands < 0.02)), 0, inner)
excl = poly(EXCL, 0.25); lowl = poly(LOWL, 0.25); outer = hairA * (1 - np.maximum(excl, lowl)); HA = np.where(sil > 0.5, inner, outer)
lock = poly(LOCK, 0.3)
for pts, wid in WISPS: lock = np.maximum(lock, poly(ribbon(pts, wid), 0.25))
q = slice(int(300 * Z), int(440 * Z)), slice(0, int((660 - X0) * Z)); light = (D[q][..., 0] > 205) & (lum[q] > 178); SKIN = np.full_like(D, 235.0); SKIN[q] = fill(D[q], grow(light, -0.5), 60)      # over the bare shoulder: cut by contrast with the skin
m = np.clip(np.max((SKIN - D) / SKIN, 2), 0, 1); m = np.clip((m - 0.16) / 0.4, 0, 1); m = m * m * (3 - 2 * m); m = np.maximum(m, cv2.GaussianBlur(grow(lock > 0.5, -0.6).astype(np.float32), (0, 0), 0.25 * Z)) * cv2.GaussianBlur(grow(lock > 0.5, 0.25).astype(np.float32), (0, 0), 0.25 * Z);      # never wider than the traced strands
w_ = np.clip((yy - np.where(xx < 607, 334, 319)) / 4, 0, 1) * np.clip((427 - yy) / 5, 0, 1) * (cv2.GaussianBlur(light.astype(np.float32), (0, 0), 5 * Z)[np.clip((np.arange(H) - q[0].start), 0, light.shape[0] - 1)][:, np.clip(np.arange(W), 0, light.shape[1] - 1)] > 0.02); lock = lock * (1 - w_) + m * w_
HA = np.maximum(HA, lock * (yy > 283)); HC = DH.copy(); s2 = poly(ribbon(*WISPS[0]), 0.25) * (yy > 309) * (yy < 338); HA = np.maximum(HA, s2); HC = np.where(((s2 > 0.3) & (lum > 92))[..., None], np.array([50, 41, 45], np.float32), HC)
HA = np.where((yy > 331.4) & (yy < 352) & (lock < 0.05), 0, HA); st_ = xx + np.where(xx < 650, 0.62, -0.5) * (yy - 331); tip = 331 - 15 * (0.5 + 0.5 * np.sin(st_ * 0.95)) ** 1.5 - 7 * (0.5 + 0.5 * np.sin(st_ * 2.3 + 1)); HA = np.where(((xx < 557.6) | (xx > 778 + 0.45 * (yy - 331))) & (yy > 300) & (yy < 352) & (lock < 0.05), HA * np.clip((tip - yy) / 3 + 0.5, 0, 1), HA)      # the outer strands end in points over the long hair
n_, lab_, st2, _ = cv2.connectedComponentsWithStats((HA > 0.08).astype(np.uint8), connectivity=8); HA = np.where((st2[lab_, 4] < 14 * Z * Z) & (sil < 0.5), 0, HA)
pale = (HA > 0.02) & (yy > 300) & (D[..., 1] > 72) & (D[..., 0] - D[..., 2] > 24); HC = np.where((pale & (lock > 0.02))[..., None], np.array([58, 46, 50], np.float32), HC)
edge = (HA > 0.004) & (HA < 0.999); BG = np.where((sil > 0.5)[..., None], B, np.where(((yy > 330) & (w_ > 0))[..., None], SKIN, 253.0)); un = BG + (DH - BG) / np.maximum(HA, 1e-3)[..., None]; HC = np.where((edge & ((sil > 0.5) | (dist < 2.5) | (w_ > 0)))[..., None], np.clip(un, 0, 255), HC)
yb = np.interp(xx[0], [608, 616, 625, 627.5, 632, 638, 648], [174, 170.4, 170, 167.2, 165.8, 163, 163]).astype(np.float32)[None]; s_ = yy - yb; st_ = xx + 0.5 * (yy - 168); len_ = 1.2 + 6.5 * (0.5 + 0.5 * np.sin(st_ * 1.5)) ** 1.3       # strands that end under the lashes run out in points: layers of their own, seen only while the eye is shut
zl = (xx > 612.5) & (xx < 640) & (s_ > -1.4) & (yy < 181) & (strandA < 0.02); mx, my = ((xx + 0.5 * (s_ + 1.4) - X0) * Z).astype(np.float32), ((yy - s_ - 1.4 - Y0) * Z).astype(np.float32); TIP = {'L': (cv2.remap(HC.astype(np.float32), mx, my, cv2.INTER_LINEAR), np.where(zl, cv2.remap(HA.astype(np.float32), mx, my, cv2.INTER_LINEAR) * np.clip((len_ - s_) / 1.4, 0, 1), 0))}
TIP['R'] = (np.full_like(D, 1) * np.array([60, 46, 50], np.float32), poly(ribbon([(730.9, 147), (732.4, 151.6), (734.6, 157.4), (737.6, 164.8)], [1.35, 1.2, 0.8, 0.1]), 0.2) * np.clip((yy - 148.6) / 1.5, 0, 1)); HA = np.where(poly(ENDS_R, 0) > 0.5, 0, HA)
t = poly(STRAND_R, 0.2) * (yy > 148.4) * (yy < 172); gap = (t > 0.02) & (HA < 0.75); HA = np.maximum(HA, t); HC = np.where((gap | ((t > 0.5) & (HC.mean(2) > 118)))[..., None], np.array([88, 70, 74], np.float32), HC)      # the strand across the right ear: whole, with a clean edge
HA = np.where((xx > 748.4) & (xx < 762) & (yy > 170) & (yy < 197) & ears, np.minimum(HA, np.clip(cv2.GaussianBlur(grow(poly(STRAND_R, 0) > 0.5, 0.5).astype(np.float32), (0, 0), 0.25 * Z), 0, 1)), HA)
bad = (yy > 300) & (sil < 0.5) & (((HC[..., 1] > 78) & (HC[..., 0] - HC[..., 2] > 12)) | (HC.mean(2) > 128) | ((HC[..., 0] - HC[..., 2] > 30) & (xx < 546) & (yy > 395) & (yy < 425))); q = slice(int(296 * Z), H), slice(0, int((660 - X0) * Z)); fine = ((HA > 0.6) & ~grow(bad, 0.4))[q]      # no skin left in the edges of the lock
lab = cv2.distanceTransformWithLabels((~fine).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]; ys, xs = np.where(fine); idx = np.zeros(lab.max() + 1, np.int64); idx[lab[ys, xs]] = np.arange(len(ys)); t = grow(bad, 0.4)[q]; c_ = HC[q].copy(); c_[t] = c_[ys[idx[lab[t]]], xs[idx[lab[t]]]]; HC[q] = c_
UNDER = over(UNDER, HC, HA)


# ---------------------------------------------------------------- what the design draws over the hair: outer lashes, brows, earrings; and the crimson lining beside the neck
TOP = {}
for name, pts, solid_ in (('lashTL', TOP_LASH['L'], None), ('lashTR', WING_INK, None), ('browL', BROW['L'], None), ('browR', BROW['R'], None), ('jewelL', JEWEL['L'], 1), ('jewelR', JEWEL['R'], 1)):
    lim = np.clip(poly(pts, 0.3) * 1.25, 0, 1); c, a = lift(np.minimum(D, UNDER) if name == 'lashTR' else D, UNDER, poly(pts, 0.2) if solid_ else None, lim); a = np.where(a < 0.05, 0, a); TOP[name] = (c, a); UNDER = over(UNDER, c, a)
pk = (poly(PANEL_L, 0) > 0.5) | (poly(PANEL_R, 0) > 0.5); pk = grow(pk, -0.7) & ~grow((poly(JEWEL['L'], 0) > 0.5) | (poly(JEWEL['R'], 0) > 0.5) | (poly(ribbon(*WISPS[0]), 0) > 0.5), 0.9)
q = slice(int(196 * Z), int(350 * Z)), slice(int((592 - X0) * Z), int((792 - X0) * Z)); PC = D.copy(); PC[q] = fill(D[q], (pk & (((D[..., 0] - D[..., 1] > 48) & (lum > 38)) | ((xx < 622) & (yy < 252)) | ((xx > 740) & (xx < 754) & (yy < 228))))[q], 90); PC = np.where(pk[..., None], D, PC); PA = poly(PANEL, 0.5) * np.clip((344 - yy) / 8, 0, 1)
# neck with choker, pendant on its own
nk = poly(NECK, 0) > 0.5; gem = poly(GEM, 0) > 0.5; band = poly([(649, 284), (655, 286.6), (668, 290), (681, 291), (688.6, 300), (697, 291), (710, 289.6), (722, 284), (728, 283), (728, 303), (716, 307.6), (702, 310), (688.6, 314), (675, 310.4), (662, 307.6), (649, 304)], 0) > 0.5
rim = nk & ~grow(nk, -2.6); strand_ = grow(poly(ribbon(*WISPS[0]), 0) > 0.5, 1.4) | ((xx > 744) & (yy > 324)) | ((xx < 647) & (yy > 311)); good = nk & ~grow(sil > 0.5, 0.8) & ~grow(gem, 0.9) & (yy < 335) & (band | (rim & ~strand_) | ((D[..., 0] > 205) & (lum > 160) & ~strand_))
q = slice(int(224 * Z), int(354 * Z)), slice(int((578 - X0) * Z), int((796 - X0) * Z)); from_ = good & ~band & ~rim & (lum > 172); NC = D.copy(); NC[q] = np.where(good[q][..., None], D[q], fill(D[q], from_[q], 120))
line_ = np.maximum(poly(ribbon([(650.4, 304), (649.2, 308.6), (646.4, 312.6), (641.6, 315.2), (635.4, 318.7), (627.6, 322.3), (617.6, 325.8), (606.2, 329.4), (594, 332.8), (582, 335.6)], [0.9, 0.9]), 0.2), poly(ribbon([(740, 319), (747.9, 322.3), (756.4, 325.8), (766.4, 329), (775, 332.3), (783.6, 335.1), (792, 337.4)], [0.8, 0.8]), 0.2)); NC = over(NC, np.array([44, 24, 26], np.float32), line_ * (~good | strand_))      # the shoulder line goes on behind the strands
NA = poly(NECK, 0.3) * np.clip((346.5 - yy) / 6, 0, 1) * np.clip((779 - xx) / 13, 0, 1) * np.clip((xx - 588) / 13, 0, 1); edge_ = grow(nk, 1.5) & ~nk; lab = cv2.distanceTransformWithLabels((~nk).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]; ys, xs = np.where(nk); idx = np.zeros(lab.max() + 1, np.int64); idx[lab[ys, xs]] = np.arange(len(ys)); NC[edge_] = NC[ys[idx[lab[edge_]]], xs[idx[lab[edge_]]]]
GA = poly(GEM, 0.25); GC = D.copy()


# ---------------------------------------------------------------- files; the boxes are repeated in renderer/live/reika.js
SIL = np.maximum(SIL, (grow(inside, 1.0) & (HA > 0.5)).astype(np.float32))                          # no gap between ear and hair
for b in BULK: k = cv2.GaussianBlur((grow(poly(b, 0) > 0.5, -0.4) & (HA > 0.9) & grow(HA > 0.6, -1.0)).astype(np.float32), (0, 0), 0.5 * Z)[..., None]; FACE = FACE * (1 - k) + HC * k       # under solid hair the head is hair-coloured: when the hair shifts a little, no skin appears at its edge
k = cv2.GaussianBlur((grow(poly(TOP_LASH['L'], 0) > 0.5, 1.2) & (yy > 168) & ((yy < 188.6) | ((xx < 602.6) & (yy < 193)))).astype(np.float32), (0, 0), 0.4 * Z)[..., None]; FACE = FACE * (1 - k) + HC * k       # and at the outer corner of the left eye
k = poly(TIP_R, 0.35)[..., None]; FACE = FACE * (1 - k) + np.array([40, 31, 34], np.float32) * k
k = grow(poly(EAR_L, 0) > 0.5, 1.6) * (1 - poly(EAR_CLEAR['L'], 0)) * (xx < 607) * (yy > 190); k = cv2.GaussianBlur(k, (0, 0), 0.3 * Z)[..., None]; FACE = FACE * (1 - k) + np.array([58, 38, 42], np.float32) * k
save('dFace', FACE, SIL, (594, 60, 770, 278), 4); save('dMouth', MO, MA, (656, 222, 706, 252), 4)
EB = {'L': (598, 166, 660, 200), 'R': (686, 145, 752, 181)}; IB = {'L': (618, 168.5, 646, 196.5), 'R': (697.8, 152.6, 725.8, 180.6)}
for S in 'LR': e = EYE[S]; save('dWhite' + S, *e['white'], EB[S], 4); save('dIris' + S, *e['iris'], IB[S], 4); save('dLash' + S, *e['lash'], EB[S], 4)
save('dLidL', *TOP['lashTL'], (586, 166, 620, 192), 4); save('dLidR', *TOP['lashTR'], (728, 145, 754, 171), 4); save('dTipL', *TIP['L'], (610, 158, 644, 182), 4); save('dTipR', *TIP['R'], (726, 146, 742, 168), 4); save('dBrowL', *TOP['browL'], (586, 151, 654, 165), 4); save('dBrowR', *TOP['browR'], (678, 133, 750, 156), 4)
save('dJewelL', *TOP['jewelL'], (603, 222, 622, 284), 4); save('dJewelR', *TOP['jewelR'], (739.5, 201, 758.5, 265), 4); save('dHair', HC, HA, (484, 4, 844, 600), 1.7); save('dPanel', PC, PA, (592, 196, 792, 350), 2)
save('dNeck', NC, NA, (580, 226, 792, 350), 3); save('dGem', GC, GA, (673.6, 310, 703.6, 349), 4)
