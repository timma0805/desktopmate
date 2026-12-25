"""Face skin, eyes, brows, mouth and glasses, cut from design.png (8x work window). Everything that is visible in the picture keeps its own pixels."""
import sys; sys.path.insert(0, __file__.replace(chr(92), '/').rsplit('/', 1)[0]); from common import *; from shapes import *
C = Canvas(556, 60, 800, 320, 8); K = C.K; im = C.img.astype(np.float32); xx, yy = C.xx, C.yy; Lm = im.mean(-1)
step = lambda v, a, b: np.clip((v - a) / (b - a), 0, 1)
def lines(ls, w): m = np.zeros((C.H, C.W), np.float32); [np.maximum(m, C.strand([(p[0], p[1], w) for p in l]), out=m) for l in ls]; return m
def inpaint(img, m, r=2.0, scale=.5):   # small marks painted over from their surroundings
    s = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA).clip(0, 255).astype(np.uint8); q = (cv2.resize(m.astype(np.float32), (s.shape[1], s.shape[0]), interpolation=cv2.INTER_AREA) > .05).astype(np.uint8)
    f = cv2.resize(cv2.inpaint(s, q, max(3, r * K * scale), cv2.INPAINT_TELEA), (img.shape[1], img.shape[0]), interpolation=cv2.INTER_CUBIC).astype(np.float32); w = np.clip(C.blur(C.grow(m, .3), .3), 0, 1)[..., None]; return img * (1 - w) + f * w
def offset(pts, d):   # line moved d px to its left (seen along the line)
    P = np.array(smooth(pts, False, 4)); T = np.gradient(P, axis=0); T /= np.hypot(T[:, 0], T[:, 1])[:, None]; return [tuple(p) for p in np.c_[P[:, 0] + T[:, 1] * d, P[:, 1] - T[:, 0] * d]]
soft = lambda m, r: np.clip(C.blur(m, r), 0, 1)
# ------------------------------------------------ which pixel belongs to what
face = C.poly(FACE); lashP = np.maximum(C.poly(LASH_L), C.poly(LASH_R)); openP = np.maximum(C.poly(OPEN_L), C.poly(OPEN_R)); hinge = np.maximum(C.poly(HINGE_L), C.poly(HINGE_R))
browM = lines([BROW_L, BROW_R], 3.8); im2 = inpaint(im, browM > .3); RIMS = [RIM_L, RIM_L2, RIM_R, RIM_R2, *BRIDGE]; rims = lines(RIMS, 3.4)
# hair in front of the face: from the darkness of the picture close to the traced edge; from the traced edge where lashes or rims touch it
busy = C.grow(np.maximum.reduce([C.grow(lashP, 1.2).astype(np.float32), rims, hinge]), .5); near = C.grow(face, 2) & ~C.shrink(face, 2)
hair = np.where(near & ~busy, step(im[..., 0], 224, 122), 1 - face); bz_ = C.grow(browM, .5); hair = np.where(bz_, inpaint(np.repeat(hair[..., None] * 255, 3, -1), browM > .3, 2.5)[..., 0] / 255, hair); hair = np.where(bz_, np.clip((hair - .5) * 1.7 + .5, 0, 1), hair);   # behind the brows the edges run on smoothly
below = C.poly([(603,259),(612.4,259.6),(640,262),(720,262),(741,253.4),(747.6,252),(747.6,330),(603,330)], False); hair = hair * (1 - (below > .5))
# ------------------------------------------------ clean skin everywhere (also under eyes, glasses and hair)
jaw = C.poly([(598.5,60), *JAW, (749,60)], False); mouthP = C.poly([(665.6,266.6),(690.4,266.6),(691,275),(665,276)], False)
earZ = np.maximum(C.poly([(599,234),(613,259),(613,262),(599,262)], False), C.poly([(748,226),(741.6,253),(750,253),(751,226)], False))
lidZ = np.maximum(C.poly([*[(p[0], p[1] - 2.2) for p in CREASE_L], (650,200), (640,197), (625,196), (604,200), (603,196)], False), C.poly([*[(p[0], p[1] - 2.2) for p in CREASE_R], (744,189), (742,193), (725,190), (704,196), (699,193)], False))   # between fold and lash
marks = np.maximum.reduce([C.grow(lashP, 2.4), C.grow(openP, 3), lines(RIMS, 6.4) > .3, C.grow(hinge, 1.6), C.grow(lidZ, .6), lines([*LOW_L, *LOW_R], 4) > .3, lines([BROW_L, BROW_R], 6) > .3, lines(WISPS, 5) > .3, mouthP > .5, C.poly([(673,241.4),(678,241.4),(678,247.4),(673,247.4)], False) > .5])
known = (face > .99) & C.shrink(1 - np.minimum(hair, 1), 3.4) & ~marks & (earZ < .5) & (im[..., 0] > 238) & (im[..., 2] > 208) & C.shrink(jaw, 4)
skin = diffuse(im, known); show('skin', skin); show('hair_edge', im2, 1 - hair, crop=(300, 300, 1640, 1700))
free = (face > .5) & (hair < .5) & ~np.maximum.reduce([C.grow(lashP, 2), C.grow(openP, 2.6), C.grow(lidZ, .4), lines(RIMS, 5.4) > .3, C.grow(hinge, 1.2), lines([*LOW_L, *LOW_R], 3.4) > .3, lines([BROW_L, BROW_R], 5) > .3, lines(WISPS, 4) > .3, mouthP > .5]) & C.shrink(1 - hair, 2.8)
w = soft(free, .6) * (free > 0); base = skin * (1 - w[..., None]) + im * w[..., None]
# ------------------------------------------------ ears: visible parts from the picture, the hidden rest from the supplied head
hd = np.asarray(Image.open(HERE + '../raw/head.png').convert('RGBA')).astype(np.float32); hd[..., :3] = nearest(hd[..., :3], hd[..., 3] > 200)
def ear(pts, rim, x0, x1, y0, y1):
    u = (xx - x0) / (x1 - x0) * 68 + 3; v = (yy - y0) / (y1 - y0) * 121 + 291; e = cv2.remap(hd[..., :3], u.astype(np.float32), v.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    m = C.poly(pts); inner = C.shrink(m, 1.4); dark = e.mean(-1) < 178; e = np.where((~inner | dark)[..., None], nearest(e, inner & ~C.grow(dark, .4)), e); l = lines([rim], 1.5) * .75 * m; return e * (1 - l[..., None]) + np.array([176,104,102], np.float32) * l[..., None], m
eL, mL = ear(EAR_L, EAR_L[2:20], 568.6, 612, 204.2, 259.4); eR, mR = ear(EAR_R, EAR_R[1:17], 778.8, 741.4, 193, 252.8)
visE = np.maximum.reduce([C.poly([(560,200),(573.4,200),(573.4,207.4),(574,215),(574.8,226),(575.6,236),(576,244),(560,244)], False), C.poly([(770.9,190),(785,190),(785,240),(770.2,240)], False), C.poly([(601.2,241),(604,245.6),(609,254),(611.6,259),(612,261),(603,261),(602.2,253)], False), C.poly([(747.6,230),(746.6,236),(745,243),(743,249.4),(741.4,253),(747,253),(747.2,244)], False)])
earM = np.maximum(mL, mR); erg = np.where((xx < 680)[..., None], eL, eR); ve = soft(C.shrink(visE, .4) & (im[..., 0] > 165) & C.grow(earM, .5), .3)[..., None]; erg = erg * (1 - ve) + im * ve
# ------------------------------------------------ contour of the cheeks: visible part from the picture, continued behind the locks
con = np.array([164,92,90], np.float32); jl = lines([JAW], 1.6) * .85; OFF = -.75   # cut just outside the line
top = [(752.4,204),(753.4,170),(748.4,130),(734,94),(706,70),(674,62),(642,70),(614,94),(599.4,130),(594,170),(595,204)]; head = C.poly([*offset(JAW, OFF), *top], True)
vj = soft(((lines([JAW], 8) > .3) & (C.poly([(609,256),(745,249),(747,330),(609,330)], False) > .5) & (hair < .5) | (free & C.grow(jaw < .5, 5))) & ~(lines(WISPS, 4) > .3) & (mouthP < .5), .4)[..., None]
cheek = base * (1 - jl[..., None]) + con * jl[..., None]; cheek = cheek * (1 - vj) + im * vj
rgb, a = over(erg, earM, cheek, head); show('facebase', rgb, a); write('faceBase', rgb, a, C, .5, (560, 62, 788, 312))
rest, ra = rgb.copy(), a.copy()   # the resting face is put together again below, to compare it with the picture
def put(rgb, a): global rest, ra; rest, ra = over(rest, ra, rgb, np.clip(a, 0, 1))
# ------------------------------------------------ eyes. s = -1 left, 1 right side of the picture
rimZ = lines(RIMS, 2.6) > .2
def eye(s, LASH, OPEN, LID, IRIS, CREASE, SHADE, TIP, box):
    S = 'L' if s < 0 else 'R'; Lp = C.poly(LASH); Op = C.poly(OPEN); cx, cy, rx, ry, tilt = IRIS; X = xx - cx - (yy - cy) * tilt; Y = yy - cy; d = np.sqrt((X / rx) ** 2 + (Y / ry) ** 2); dp = (d - 1) * rx; blue = im[..., 2] - im[..., 0]
    # upper lash: outline from the darkness of the picture where it borders skin or white, from the traced line where it borders iris, hair or the rim of the glasses
    outer = (xx < 600) if s < 0 else (xx > 747.6); tip = C.poly(TIP, False) > .5; side = C.grow(Lp, 1.2) & ~C.shrink(Lp, .8) & (hair < .02) & ~C.grow(hair, .6) & (dp > 1.2) & ~rimZ & ~outer & ~tip; la = np.where(side, step(Lm, 200, 96), Lp)
    ink = C.shrink(Lp, .5) & (Lm < 96) & ~tip; lc = np.where(ink[..., None], im, nearest(im, ink)); tx = [p[0] for p in TIP]; x0, x1 = min(tx), max(tx); u = np.clip((xx - x0) / (x1 - x0), 0, 1)[..., None]   # hair on the lash: colours from the left and right of it
    col = lambda x: cv2.remap(lc.astype(np.float32), np.full_like(xx, (x - C.b[0]) * K), ((yy - C.b[1]) * K - .5).astype(np.float32), cv2.INTER_LINEAR); tw = soft(tip, .3)[..., None]; lc = lc * (1 - tw) + (col(x0 - .6) * (1 - u) + col(x1 + .6) * u) * tw
    # white of the eye: picture where it is visible, its two flat tones behind the iris; soft towards the nose where it fades into the skin
    sh = soft(C.poly([*SHADE, (SHADE[-1][0], 180), (SHADE[0][0], 180)], False), .5)[..., None]; flat = np.array([253,253,254], np.float32) * (1 - sh) + np.array([215,214,224], np.float32) * sh
    near_ = np.clip((-s * (xx - cx) - rx * .55) / 5, 0, 1); wa = soft(Op, .3) * (1 - near_) + soft(Op, 1.5) * near_; wv = soft((dp > 1.5) & ~C.grow(Lp, .9) & C.grow(Op, 3) & (hair < .02), .4)[..., None]; wh = flat * (1 - wv) + im * wv
    # iris: visible part from the picture; what the lids hide is completed (dark above, mirrored light below, dark rim)
    lidy = np.interp(xx, *np.array(sorted([(p[0], p[1]) for p in LID])).T); vis = (Op > .5) & ~C.grow(Lp, .5) & (yy < lidy - .9); ell = np.clip(.5 - dp * K / 1.2, 0, 1); band = vis & (dp > -.7) & (dp < 1.3); ia = np.where(band, np.maximum(step(Lm, 236, 110), dp < -.4), ell)
    lim = lidy - 2.2; ym = np.where(yy > lim, 2 * lim - yy, yy); mir = cv2.remap(im, ((xx - C.b[0]) * K - .5).astype(np.float32), ((ym - C.b[1]) * K - .5).astype(np.float32), cv2.INTER_LINEAR); ring = np.clip((dp + 1.6) / .7, 0, 1)[..., None]
    low = mir * (1 - ring) + np.array([26,48,108], np.float32) * ring; up = np.zeros_like(im) + np.array([20,26,62], np.float32); hidT = soft((yy < cy) & ~vis & (dp < 1.4), .5)[..., None]; hidB = soft((yy >= cy) & ~vis & (dp < 1.4), .35)[..., None]
    ic = np.where((dp > -.5)[..., None], nearest(im, vis & (dp < -.6) & (dp > -2.2)), im); ic = ic * (1 - hidT) + up * hidT; ic = ic * (1 - hidB) + low * hidB
    # fold of the lid with the light above the lash, and the thin line of the lower lid: patches of the picture
    fz = C.poly([*[(p[0], p[1] - 1.8) for p in CREASE], *([(650,196.6),(646,201),(640,199),(628,197),(614,198),(604,200)] if s < 0 else [(744,191.6),(740,192),(728,191),(712,193),(703.6,197),(698.6,194)])], False); hz = C.grow(hair, 2.2)[..., None]; cr = (C.strand(CREASE) * .55 * C.grow(hair, 2.4))[..., None]; fcol = np.where(hz, skin, im); fcol = fcol * (1 - cr) + np.array([190,134,124], np.float32) * cr; fa = soft(fz, .5)
    lz = np.clip((yy - lidy + 1.2) / .5, 0, 1) * np.clip((lidy + 2.6 - yy) / 1.2, 0, 1) * soft(C.poly([(606.4,216),(643.4,216),(643.4,232),(606.4,232)] if s < 0 else [(709.4,212),(742,212),(742,226),(709.4,226)], False), .6)
    for n, r_, a_ in (('eyeWhite', wh, wa), ('iris', ic, ia), ('eyeFold', fcol, fa), ('eyeLow', im, lz), ('eyeLash', lc, la)): write(n + S, r_, a_, C, .75, box if n != 'iris' else (cx - 18, cy - 20, cx + 18, cy + 20))
    put(fcol, fa); put(wh, wa); put(ic, ia * (wa > .5)); put(im, lz); put(lc, la); show('iris' + S, ic, ia); show('white' + S, wh, wa); show('lash' + S, lc, la)
eye(-1, LASH_L, OPEN_L, LID_L, IRIS_L, CREASE_L, SHADE_L, TIP_L, (592, 184, 654, 232)); eye(1, LASH_R, OPEN_R, LID_R, IRIS_R, CREASE_R, SHADE_R, TIP_R, (694, 178, 756, 226))
EB = (('L', (592, 184, 654, 232)), ('R', (694, 178, 756, 226)))
def cutb(a, b): return a[int((b[1] - C.b[1]) * K):int((b[3] - C.b[1]) * K), int((b[0] - C.b[0]) * K):int((b[2] - C.b[0]) * K)]
Image.fromarray(np.vstack([np.hstack([cutb(im, b), cutb(rest, b)]) for S, b in EB] + [np.hstack([cutb(np.asarray(Image.open(WORK + n + S + '.png')).astype(np.float32), b) for S, b in EB]) for n in ('iris', 'white', 'lash')]).clip(0, 255).astype(np.uint8)).save(WORK + 'eyes_cmp.png')
# ------------------------------------------------ warm shade that the hair throws on the skin next to it (moves with the hair)
sc = np.array([238,166,148], np.float32); sv = skin - sc; amt = np.clip(((skin - im) * sv).sum(-1) / (sv * sv).sum(-1), 0, 1); shz = (face > .5) & C.grow(hair, 6) & ~np.maximum.reduce([C.grow(lashP, .6), C.grow(openP, .6), rims > .3, C.grow(hinge, .4), browM > .3, C.grow(lidZ, .2)]) & (hair < .6)
shade = np.where(shz, amt, 0); shade = np.where(C.grow(hair, .8), np.maximum(shade, nearest(shade[..., None], shz & ~C.grow(hair, .9) & (shade > .02))[..., 0] * (C.grow(face, 1.5))), shade); shade = shade * soft(C.grow(hair, 5), .8) * (1 - soft(C.grow(earZ, .6), .6)); write('hairShade', np.zeros_like(im) + sc, shade, C, .5, (590, 104, 756, 262))
# ------------------------------------------------ front hair over the skin, with the wisps over the cheeks
wz = np.maximum(lines(WISPS, 3), C.poly([(697.6,186.6),(701.4,188.4),(703.6,190.6),(703.4,193.4),(700,194),(697.8,191)])) * (hair < .9) * (1 - C.grow(np.maximum(lashP, openP), .3)); wc = np.array([62,46,64], np.float32); wv_ = skin - wc; wa_ = np.clip(((skin - im) * wv_).sum(-1) / (wv_ * wv_).sum(-1) * 1.05 - .06, 0, 1) * soft(wz > .3, .2)
bars = np.maximum.reduce([C.poly(p) for p in (BAR_L, BAR_R, PIN_L, PIN_R)]); im3 = inpaint(im2, (bars > .1) | (lines([RIM_L[:7], RIM_R[:7]], 2.6) > .3), 2.5)
for mk, rr in ((browM > .3, .6), (bars > .1, .9)): hb = C.grow(mk, rr) & (hair > .05); q = cv2.GaussianBlur(nearest(im, (hair > .97) & ~C.grow(mk, rr + .5) & C.shrink(hair, .7) & ~(lines([RIM_L[:7], RIM_R[:7]], 2.8) > .3)), (0, 0), 3); im3 = np.where(hb[..., None], q, im3)   # hair without brows, hinges and rims
ha = np.maximum(hair, wa_); hc = np.where((hair > .92)[..., None], im3, nearest(im3, hair > .95)); hc = np.where((wa_ > hair)[..., None], nearest(im, wa_ > .75) * .5 + wc * .5, hc)
put(np.zeros_like(im) + sc, shade); put(hc, ha)
# ------------------------------------------------ brows (drawn over the hair in the picture too), mouth
def matte(bg, colour, zone, gain=1.0):   # how much of a dark mark lies over a known background
    v = bg - colour; a = np.clip(((bg - im) * v).sum(-1) / np.maximum((v * v).sum(-1), 1) * gain, 0, 1); return a * zone
for S, BR, box in (('L', BROW_L, (592, 160, 652, 186)), ('R', BROW_R, (686, 156, 756, 180))):
    zone = soft(C.strand([(p[0], p[1], p[2] + 2.6) for p in BR]), .25); c_ = np.array([33,38,66], np.float32); a_ = np.where(C.strand([(p[0], p[1], p[2] + 2.6) for p in BR]) > .02, matte(im2, c_, zone, 1.05), 0); a_ = np.where(a_ < .05, 0, a_); write('brow' + S, np.zeros_like(im) + c_, a_, C, .75, box); put(np.zeros_like(im) + c_, a_)
mz = soft(C.poly([(666.6,267.4),(689.4,267.2),(689.6,273.6),(666.6,274)], False), .6); mc = np.array([140,84,82], np.float32); ma = matte(skin, mc, mz); ma = np.where(ma < .03, 0, ma); write('mouthRef', np.zeros_like(im) + mc, ma, C, 1, (662, 262, 694, 280)); put(np.zeros_like(im) + mc, ma)
# ------------------------------------------------ glasses: the drawn lines as they are; and a complete pair for the moments when they slip or sit askew
gc = np.array([112,124,144], np.float32); under = np.where((hair > .5)[..., None], im3, skin); eyeM = C.grow(np.maximum(lashP, openP), .7)
gz = soft(np.maximum(lines(RIMS, 3.4), C.grow(hinge, .5)) > .3, .25) * (1 - eyeM) * (1 - soft(lines(WISPS[:3], 1.6) > .3, .2)); ga = matte(skin, gc, gz) * (hair < .5); gcol = skin + (im - skin) / np.maximum(ga, .1)[..., None]; gcol = np.where((ga > .3)[..., None], gcol, nearest(gcol, ga > .3)).clip(60, 215)
um = under.mean(-1); im_ = im.mean(-1); bz = soft(C.grow(np.maximum(C.poly(BAR_L), C.poly(BAR_R)), .6), .3); la_ = np.clip((im_ - um) / np.maximum(238 - um, 40), 0, 1) * np.maximum(bz, soft(lines([RIM_L[:6], RIM_R[:6]], 2.2) > .3, .2) * (hair >= .5))   # light metal over dark hair
pz = np.clip((um - im_) / np.maximum(um - 34, 12), 0, 1) * soft(C.grow(np.maximum(C.poly(PIN_L), C.poly(PIN_R)), .5), .3) * (hair >= .5) * (1 - C.grow(lashP, .3))
grgb, gal = over(gcol, ga, np.zeros_like(im) + np.array([232,234,244], np.float32), la_); grgb, gal = over(grgb, gal, np.zeros_like(im) + np.array([26,26,56], np.float32), pz * (1 - la_)); gal = np.where(gal < .04, 0, gal)
GB = (584, 180, 764, 256); write('glassesRef', grgb, gal, C, .75, GB); put(grgb, gal)
TOP_L = [(641,195.2),(636,193.4),(630,192.3),(623,192.4),(616,194),(609,197.6),(603,202.6),(599.2,208),(597.8,213)]; TOP_R = [(702.4,193.8),(707,190.8),(712,188.6),(718,187.3),(725,187.4),(732,189.2),(738.6,192.6),(744.4,197.4),(748,202.4),(749.3,206.4)]
full = np.maximum(C.strand([(x, y, 1.5) for x, y in TOP_L]), C.strand([(x, y, 1.5) for x, y in TOP_R])) * .72; frgb, fal = over(np.zeros_like(im) + gc, full, grgb, gal); write('glassesFull', frgb, fal, C, .75, GB)
lens = np.maximum(C.poly([*[p[:2] for p in RIM_L], (661.4,221), *RIM_L2, *TOP_L[1:]]), C.poly([*[p[:2] for p in RIM_R], (689.4,222), *RIM_R2, *TOP_R[1:]])); write('fxLens', np.zeros_like(im) + 255, lens, C, .5, GB)
# ------------------------------------------------ comparison: picture | layers put together | difference x4
j = [int((v - C.b[i % 2]) * K) for i, v in enumerate((590, 105, 760, 290))]; A = im[j[1]:j[3], j[0]:j[2]]; B_ = rest[j[1]:j[3], j[0]:j[2]]; D_ = np.clip(np.abs(A - B_) * 4, 0, 255); Image.fromarray(np.hstack([A, B_, D_]).clip(0, 255).astype(np.uint8)).save(WORK + 'face_cmp.png'); print('mean difference in the face window', np.abs(A - B_).mean().round(2))
show('glasses', grgb, gal); show('glassesFull', frgb, fal)
np.savez_compressed(WORK + 'face.npz', hair=hair.astype(np.float32), im3=im3.astype(np.float32), skin=skin.astype(np.float32), hc=hc.astype(np.float32), ha=ha.astype(np.float32)); json.dump(BOX, open(WORK + 'box_face.json', 'w'))
