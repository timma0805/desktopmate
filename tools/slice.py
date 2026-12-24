"""Cut a transparent parts sheet into single PNG layers.
   python tools/slice.py sheet.png out_dir "torso,skirt,bow/sleeve,arm,hand"     rows separated by /, names left to right ("-" skips a part)"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
src, out, spec = sys.argv[1:4]
rows = [[n.strip() for n in r.split(',')] for r in spec.split('/')]; total = sum(map(len, rows))
im = Image.open(src).convert('RGBA'); a = np.asarray(im).copy(); al = a[..., 3].astype(int)
al = np.clip((al - 14) * 255 // (250 - 14), 0, 255); a[..., 3] = al            # remove faint background noise
lab, n = nd.label(nd.binary_dilation(al > 40, iterations=int(sys.argv[4]) if len(sys.argv) > 4 else 5))
size = nd.sum(al > 40, lab, range(1, n + 1)); keep = [i + 1 for i in np.argsort(size)[::-1][:total]]
objs = nd.find_objects(lab); boxes = [(k, objs[k - 1]) for k in keep]
for k in range(1, n + 1):                                                         # small loose bits (stray hairs) join the nearest part
    if k in keep or size[k - 1] < 30: continue
    cy, cx = nd.center_of_mass(lab == k)
    d = [max(b[1][0].start - cy, cy - b[1][0].stop, 0) + max(b[1][1].start - cx, cx - b[1][1].stop, 0) for b in boxes]
    if min(d) < 25: lab[lab == k] = boxes[int(np.argmin(d))][0]
if len(keep) != total: sys.exit(f'found {len(keep)} parts, expected {total}')
objs = nd.find_objects(lab); boxes = sorted([(k, objs[k - 1]) for k in keep], key=lambda b: (b[1][0].start + b[1][0].stop) / 2)
os.makedirs(out, exist_ok=True); i = 0
for r in rows:
    for name, (k, s) in zip(r, sorted(boxes[i:i + len(r)], key=lambda b: b[1][1].start + b[1][1].stop)):
        if name == '-': continue
        part = a[s].copy(); part[..., 3] = np.where(lab[s] == k, part[..., 3], 0)
        # bleed colour under transparent pixels so edges stay clean when scaled
        m = part[..., 3] > 0; ix = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); part[..., :3] = part[..., :3][tuple(ix)]
        ys, xs = np.where(part[..., 3] > 20); part = part[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        Image.fromarray(part).save(os.path.join(out, name + '.png')); print(f'{name:10s} {part.shape[1]}x{part.shape[0]}  at {s[1].start},{s[0].start}')
    i += len(r)
