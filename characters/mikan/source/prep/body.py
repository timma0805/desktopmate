exec(open(HERE+'common.py',encoding='utf8').read())
exec(open(HERE+'markers.py',encoding='utf8').read())
from PIL import Image
K=2; seg=np.load(WORK+'seg.npy'); ID={n:i+1 for i,n in enumerate(NAMES)}
R=cv2.resize(ref,None,fx=K,fy=K,interpolation=cv2.INTER_CUBIC); H2,W2=R.shape[:2]; F=R.astype(np.float32)
mn=R.min(-1).astype(np.float32); f_=cv2.erode(mn,np.ones((2*K+1,2*K+1),np.uint8)); AL=np.clip((253-mn)/(253-np.minimum(150,f_)),0,1)
UN=((F-(1-np.maximum(AL,.02))[...,None]*254)/np.maximum(AL,.02)[...,None]).clip(0,255)
BGM=(seg==1)
el=lambda r:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(int(2*r*K)+1,int(2*r*K)+1))
class FC(Canvas):
    def __init__(s): s.b=(0,0,W2//K,H2//K); s.K=K; s.W=W2; s.H=H2; s.img=R
FULL=FC()
def cut(m,box,grow=0.9,paper=1.8,blur=1.0):
    """m: bool mask on the 2x picture -> rgb, alpha inside box (reference px)"""
    x0,y0,x1,y1=[int(v*K) for v in box]; sl=(slice(y0,y1),slice(x0,x1)); M=m[sl].astype(np.uint8); bg=BGM[sl]
    s=cv2.GaussianBlur(cv2.dilate(M,el(grow)).astype(np.float32),(0,0),blur); s=np.clip((s-.5)*2.2+.5,0,1)
    d=cv2.dilate(M,el(paper)).astype(np.float32); near=cv2.dilate(bg.astype(np.uint8),el(1.2))>0
    a=np.where(bg|near,np.minimum(np.maximum(s,d*bg),np.where(bg,AL[sl],np.maximum(AL[sl],1-near*1.0*(cv2.GaussianBlur(bg.astype(np.float32),(0,0),1.2)>0.02)))),s)
    a=np.where(bg,d*AL[sl],s); rgb=np.where((bg)[...,None],UN[sl],F[sl]); return rgb.copy(),a.copy()
def L(*names): return np.isin(seg,[ID[n] for n in names])
def pm(pts,sm=True): return FULL.poly(pts,sm)
def line(pts,w,col,rgb,box,al=1.0):   # painted line on an rgb crop
    m=FULL.strand([(p[0],p[1],p[2] if len(p)>2 else w) for p in pts]); x0,y0,x1,y1=[int(v*K) for v in box]; m=m[y0:y1,x0:x1,None]*al; return rgb*(1-m)+np.array(col,np.float32)*m
def sub(m,box): x0,y0,x1,y1=[int(v*K) for v in box]; return m[y0:y1,x0:x1]
P={}   # name -> (box, rgb, alpha)
