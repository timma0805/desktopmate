"""Rebuilds MIKAN's runtime layers (characters/mikan/parts) from the design picture and the supplied layers.

    python characters/mikan/source/prep/rebuild.py        (numpy, opencv, scipy, scikit-image, Pillow; about a minute)

design.png   the picture the user chose; everything that is visible in it is cut out of it
raw/         the supplied layers; used for what the picture hides (back hair, ponytail, head under the hair, other hand shapes)
seg          regions of the picture (hand-placed markers + watershed)          head1, face   front hair; skin, eyes, brows, mouth
body1..3     blouse and tie, apron and skirt, cardigan, arms, legs, shoes      bake_*        warp every piece into its own frame
The box of every layer (which part of its frame it covers) is printed at the end: it must match BOX in renderer/live/mikan.js.
"""
import os, sys, json, glob, shutil, subprocess
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)).replace(chr(92), '/') + '/'; WORK = HERE + 'work/'; OUT = os.environ.get('MIKAN_OUT', HERE + '../../parts/'); os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)
for step in ('seg', 'head1', 'face', 'body1', 'body2', 'body3', 'bake_head', 'bake_body', 'bake_limbs', 'bake_card'):
    print('--', step, flush=True); subprocess.run([sys.executable, HERE + step + '.py'], check=True, stdout=subprocess.DEVNULL)
# two small flat pictures: blush with short strokes, cloth inside a folded elbow
im = Image.new('RGBA', (1024, 560), (255, 168, 158, 0)); d = ImageDraw.Draw(im); d.ellipse((20, 20, 1003, 539), fill=(255, 172, 162, 165))
for x in (330, 510, 690): d.line((x + 40, 190, x - 40, 370), fill=(232, 112, 104, 255), width=32)
im.resize((256, 140), Image.LANCZOS).save(OUT + 'blushFit.png')
im = Image.new('RGBA', (512, 512), (239, 215, 189, 0)); ImageDraw.Draw(im).ellipse((12, 12, 499, 499), fill=(239, 215, 189, 255)); im.resize((128, 128), Image.LANCZOS).save(OUT + 'foldFit.png')
box = {}
for f in sorted(glob.glob(WORK + 'box_*.json')): box.update(json.load(open(f)))
print(json.dumps(box))
if not os.environ.get('MIKAN_KEEP'): shutil.rmtree(WORK)   # MIKAN_KEEP=1 keeps work/, then single steps can be repeated
