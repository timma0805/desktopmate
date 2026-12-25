import os; HERE=os.path.dirname(os.path.abspath(__file__)).replace(chr(92),'/')+'/'; WORK=HERE+'work/'; os.makedirs(WORK,exist_ok=True)
# Marker watershed over the reference picture. Regions are scribbled (polylines with a radius) and grow until they meet on the dark outlines.
import numpy as np, cv2, sys, json
from skimage.segmentation import watershed
from scipy import ndimage as ndi
K=2
ref=cv2.imread(HERE+'../design.png'); H,W=ref.shape[:2]
big=cv2.resize(ref,(W*K,H*K),interpolation=cv2.INTER_CUBIC)
L=cv2.cvtColor(big,cv2.COLOR_BGR2LAB).astype(np.float32)
# elevation: how much darker a pixel is than its surroundings, plus colour edges
lum=L[:,:,0]; dark=np.clip(cv2.GaussianBlur(lum,(0,0),5*K)-cv2.GaussianBlur(lum,(0,0),0.7*K),0,None)
g=np.zeros_like(lum)
for c in range(3):
    b=cv2.GaussianBlur(L[:,:,c],(0,0),0.8*K); g=np.maximum(g,np.hypot(cv2.Sobel(b,cv2.CV_32F,1,0),cv2.Sobel(b,cv2.CV_32F,0,1)))
elev=dark*2.0+g*0.35
exec(open(HERE+'markers.py',encoding='utf8').read())   # defines NAMES (list) and M {name: [ [r, (x,y),(x,y)...], ... ]}
mk=np.zeros((H*K,W*K),np.int32)
# background: white connected to the border
near=(np.abs(big.astype(int)-255).max(-1)<9).astype(np.uint8); near=cv2.morphologyEx(near,cv2.MORPH_ERODE,np.ones((3,3),np.uint8))
lab,n=ndi.label(near); ids=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))-{0}
bg=np.isin(lab,list(ids)); mk[bg]=1
for i,nm in enumerate(NAMES):
    for s in M.get(nm,[]):
        r=s[0]; pts=np.array([[int(p[0]*K),int(p[1]*K)] for p in s[1:]],np.int32)
        if len(pts)==1: cv2.circle(mk_ if False else mk,tuple(int(v) for v in pts[0]),int(r*K),i+1,-1)
        else: cv2.polylines(mk,[pts],False,i+1,max(1,int(2*r*K)))
seg=watershed(elev,mk)
np.save(WORK+'seg.npy',seg.astype(np.uint8)); print('regions',{nm:int((seg==i+1).sum()/K/K) for i,nm in enumerate(NAMES)})
