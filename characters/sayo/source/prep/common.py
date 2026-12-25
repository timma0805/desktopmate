"""Shared tools of SAYO's prep scripts. All coordinates are pixels of ../design.png."""
import os, math, json, numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi
HERE = os.path.dirname(os.path.abspath(__file__)).replace(chr(92), '/') + '/'; WORK = os.environ.get('SAYO_WORK', HERE + 'work/').replace(chr(92), '/'); OUT = os.environ.get('SAYO_OUT', HERE + '../../parts/').replace(chr(92), '/')
os.makedirs(WORK, exist_ok=True)
ref = cv2.cvtColor(cv2.imread(HERE + '../design.png'), cv2.COLOR_BGR2RGB)
def smooth(pts, closed=False, n=6):   # Catmull-Rom through the points; a point (x, y, 1) is a corner
    P = [(p[0], p[1], p[2] if len(p) > 2 else 0) for p in pts]; m = len(P); out = []
    g = (lambda i: P[i % m]) if closed else (lambda i: P[max(0, min(m - 1, i))])
    for i in (range(m) if closed else range(m - 1)):
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        t1 = (0, 0) if b[2] else ((c[0] - a[0]) / 6, (c[1] - a[1]) / 6); t2 = (0, 0) if c[2] else ((d[0] - b[0]) / 6, (d[1] - b[1]) / 6)
        p1 = (b[0] + t1[0], b[1] + t1[1]); p2 = (c[0] - t2[0], c[1] - t2[1])
        for k in range(n):
            u = k / n; v = 1 - u; out.append((v**3*b[0] + 3*v*v*u*p1[0] + 3*v*u*u*p2[0] + u**3*c[0], v**3*b[1] + 3*v*v*u*p1[1] + 3*v*u*u*p2[1] + u**3*c[1]))
    if not closed: out.append(P[-1][:2])
    return out
class Canvas:
    """A window x0..x1, y0..y1 of the design, K times enlarged. Pixel (i, j) of the window lies at x0 + (i + .5) / K."""
    def __init__(s, x0, y0, x1, y1, K):
        s.b = (x0, y0, x1, y1); s.K = K; s.W = (x1 - x0) * K; s.H = (y1 - y0) * K
        s.xx, s.yy = np.meshgrid(x0 + (np.arange(s.W) + .5) / K, y0 + (np.arange(s.H) + .5) / K); s.xx = s.xx.astype(np.float32); s.yy = s.yy.astype(np.float32)
        s.img = cv2.remap(ref, s.xx - .5, s.yy - .5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    def poly(s, pts, sm=True, closed=True):   # antialiased polygon, 0..1
        q = smooth(pts, True) if sm else [p[:2] for p in pts]; a = np.array([[(x - s.b[0]) * s.K - .5, (y - s.b[1]) * s.K - .5] for x, y in [p[:2] for p in q]], np.float64)
        m = np.zeros((s.H, s.W), np.uint8); cv2.fillPoly(m, [np.round(a * 16).astype(np.int32)], 255, cv2.LINE_AA, 4); return m.astype(np.float32) / 255
    def strand(s, pts):   # tapered stroke through (x, y, width)
        n = len(pts); P = smooth([(p[0], p[1]) for p in pts]); W = np.interp(np.linspace(0, n - 1, len(P)), range(n), [p[2] for p in pts]); L = []; R = []
        for i, p in enumerate(P):
            a = P[max(0, i - 1)]; b = P[min(len(P) - 1, i + 1)]; dx, dy = b[0] - a[0], b[1] - a[1]; d = math.hypot(dx, dy) or 1; w = W[i] / 2; L.append((p[0] - dy / d * w, p[1] + dx / d * w)); R.append((p[0] + dy / d * w, p[1] - dx / d * w))
        return s.poly(L + R[::-1], False)
    def grow(s, m, r): return cv2.dilate((m > .5).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(round(r * s.K)) + 1,) * 2)) > 0
    def shrink(s, m, r): return cv2.erode((m > .5).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(round(r * s.K)) + 1,) * 2), borderValue=1) > 0
    def blur(s, m, r): return cv2.GaussianBlur(m.astype(np.float32), (0, 0), r * s.K)
def lum(c): return c.astype(np.float32).mean(-1)
def diffuse(img, known, relax=(24, 12, 6, 3)):   # smooth filling of everything that is not known, from its surroundings (push-pull)
    img = img.astype(np.float32); k = known.astype(np.float32); mean = img[known].mean(0); lv = [(img * k[..., None], k)]
    while min(lv[-1][1].shape) > 4: c, w = lv[-1]; h, ww = w.shape; sz = (max(1, (ww + 1) // 2), max(1, (h + 1) // 2)); lv.append((cv2.resize(c, sz, interpolation=cv2.INTER_AREA), cv2.resize(w, sz, interpolation=cv2.INTER_AREA)))
    f = np.zeros_like(lv[-1][0]) + mean
    for c, w in lv[::-1]:
        f = cv2.resize(f, (w.shape[1], w.shape[0]), interpolation=cv2.INTER_LINEAR); a = np.clip(w * 1.6, 0, 1)[..., None]; f = c / np.maximum(w, 1e-4)[..., None] * a + f * (1 - a)
    out = f
    for r in relax: g = cv2.GaussianBlur(out, (0, 0), r); out = np.where(known[..., None], img, g)
    return out
def nearest(img, good):   # colour of the nearest good pixel
    i = ndi.distance_transform_edt(~good, return_distances=False, return_indices=True); return img[i[0], i[1]]
def over(dst, da, src, sa):   # straight alpha: src over dst
    oa = sa + da * (1 - sa); return (src * sa[..., None] + dst * (da * (1 - sa))[..., None]) / np.maximum(oa, 1e-4)[..., None], oa
def rgba(rgb, a): return np.dstack([np.clip(rgb, 0, 255), np.clip(a * 255, 0, 255)]).round().astype(np.uint8)
def bleed(rgb, a, thr=.02):   # colour under transparent pixels = colour of the nearest visible one (no dark or light fringe when the texture is filtered)
    return np.where((a > thr)[..., None], rgb, nearest(rgb, a > max(thr, .3)))
BOX = {}
def write(name, rgb, a, C, scale=1.0, box=None):
    """Crops to the box (design pixels), resizes and stores the layer; BOX remembers which part of the design it covers."""
    x0, y0, x1, y1 = box or C.b; K = C.K; i0, j0, i1, j1 = [int(round(v)) for v in ((x0 - C.b[0]) * K, (y0 - C.b[1]) * K, (x1 - C.b[0]) * K, (y1 - C.b[1]) * K)]
    rgb = bleed(rgb.astype(np.float32), a)[j0:j1, i0:i1]; a = a[j0:j1, i0:i1]
    if scale != 1:
        p = np.dstack([rgb * a[..., None], a]).astype(np.float32); c2 = cv2.resize(rgb.astype(np.float32), None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA); p = cv2.resize(p, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA); a = p[..., 3]; rgb = np.where((a > .01)[..., None], p[..., :3] / np.maximum(a, 1e-3)[..., None], c2)
    Image.fromarray(rgba(rgb, a)).save(OUT + name + '.png'); BOX[name] = [round(float(v), 2) for v in (x0, y0, x1, y1)]
def show(name, rgb, a=None, bg=(120, 190, 120), crop=None):
    o = rgb.astype(np.float32) if a is None else rgb.astype(np.float32) * a[..., None] + np.array(bg, np.float32) * (1 - a[..., None])
    if crop: o = o[crop[1]:crop[3], crop[0]:crop[2]]
    Image.fromarray(o.clip(0, 255).astype(np.uint8)).save(WORK + name + '.png')
