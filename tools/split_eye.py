"""Split the painted open eye (white + lashes) into eyeWhite.png and eyeLash.png so the iris can move between them.  python tools/split_eye.py parts_dir [shellName]"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
d = sys.argv[1]; shell = sys.argv[2] if len(sys.argv) > 2 else 'eyeShell'; pre = shell[:-5] if shell.endswith('Shell') else shell  # eyeShell -> eyeWhite/eyeLash, eyeSleepyShell -> eyeSleepyWhite/eyeSleepyLash
a = np.asarray(Image.open(os.path.join(d, shell + '.png')).convert('RGBA')).astype(float); rgb, al = a[..., :3], a[..., 3] / 255
lum = rgb.mean(2) / 255
bright = (lum > 0.62) & (al > 0.5); lab, n = nd.label(nd.binary_opening(bright, iterations=2)); big = lab == (1 + np.argmax(nd.sum(bright, lab, range(1, n + 1))))
region = nd.binary_fill_holes(nd.binary_dilation(big, iterations=5)) & (al > 0.4)                      # reaches a little under the lashes
ix = nd.distance_transform_edt(~big, return_distances=False, return_indices=True); w = rgb[tuple(ix)]
white = np.dstack([w, np.clip(nd.gaussian_filter(region.astype(float), 1.2) * 1.0, 0, 1) * 255])
base = nd.gaussian_filter(lum[tuple(ix)], 3); inside = region
k = np.clip((base - 0.03 - lum) / np.maximum(base - 0.36, 0.2), 0, 1)                                  # how much lash covers the white
la = np.where(inside, k, 1) * al; col = np.where(inside[..., None] & (k[..., None] > 0.02), np.clip((rgb - w * (1 - k[..., None])) / np.maximum(k[..., None], 0.05), 0, 255), rgb)
Image.fromarray(white.astype('uint8')).save(os.path.join(d, pre + 'White.png')); Image.fromarray(np.dstack([col, la * 255]).astype('uint8')).save(os.path.join(d, pre + 'Lash.png')); os.remove(os.path.join(d, shell + '.png')); print(pre + 'White.png,', pre + 'Lash.png', a.shape[1], a.shape[0])
