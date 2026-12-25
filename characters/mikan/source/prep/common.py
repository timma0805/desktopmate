import numpy as np, cv2, math
from scipy import ndimage as ndi
ref=cv2.cvtColor(cv2.imread(HERE+'../design.png'),cv2.COLOR_BGR2RGB)
def crop(x0,y0,x1,y1,K):
    return cv2.resize(ref[y0:y1,x0:x1],None,fx=K,fy=K,interpolation=cv2.INTER_CUBIC)
def smooth(pts,closed=False,n=6):   # Catmull-Rom through the points; a point (x,y,1) is a corner
    P=[(p[0],p[1],p[2] if len(p)>2 else 0) for p in pts]; m=len(P); out=[]
    rng=range(m) if closed else range(m-1)
    g=(lambda i:P[i%m]) if closed else (lambda i:P[max(0,min(m-1,i))])
    for i in rng:
        a,b,c,d=g(i-1),g(i),g(i+1),g(i+2)
        t1=(0,0) if b[2] else ((c[0]-a[0])/6,(c[1]-a[1])/6); t2=(0,0) if c[2] else ((d[0]-b[0])/6,(d[1]-b[1])/6)
        p1=(b[0]+t1[0],b[1]+t1[1]); p2=(c[0]-t2[0],c[1]-t2[1])
        for k in range(n):
            u=k/n; v=1-u; out.append((v**3*b[0]+3*v*v*u*p1[0]+3*v*u*u*p2[0]+u**3*c[0], v**3*b[1]+3*v*v*u*p1[1]+3*v*u*u*p2[1]+u**3*c[1]))
    if not closed: out.append(P[-1][:2])
    return out
class Canvas:
    def __init__(s,x0,y0,x1,y1,K): s.b=(x0,y0,x1,y1); s.K=K; s.W=(x1-x0)*K; s.H=(y1-y0)*K; s.img=crop(x0,y0,x1,y1,K)
    def poly(s,pts,sm=True,closed=True):   # antialiased polygon mask 0..1
        S=4; q=smooth(pts,closed) if sm else pts; a=np.array([[((x-s.b[0])*s.K)*16*S/ S,((y-s.b[1])*s.K)*16] for x,y in [p[:2] for p in q]],np.float64)
        m=np.zeros((s.H,s.W),np.uint8); cv2.fillPoly(m,[np.round(a).astype(np.int32)],255,cv2.LINE_AA,4); return m.astype(np.float32)/255
    def strand(s,pts):   # tapered stroke: (x,y,width) ...
        q=[]; n=len(pts); P=smooth([(p[0],p[1]) for p in pts]); W=np.interp(np.linspace(0,n-1,len(P)),range(n),[p[2] for p in pts]); L=[];R=[]
        for i,p in enumerate(P):
            a=P[max(0,i-1)]; b=P[min(len(P)-1,i+1)]; dx,dy=b[0]-a[0],b[1]-a[1]; d=math.hypot(dx,dy) or 1; w=W[i]/2; L.append((p[0]-dy/d*w,p[1]+dx/d*w)); R.append((p[0]+dy/d*w,p[1]-dx/d*w))
        return s.poly(L+R[::-1],False)
    def lab(s,seg,ids,blur=1.3):   # smooth mask of watershed labels (seg at 2x)
        x0,y0,x1,y1=s.b; m=np.isin(seg[y0*2:y1*2,x0*2:x1*2],ids).astype(np.float32); m=cv2.resize(m,(s.W,s.H),interpolation=cv2.INTER_LINEAR); m=cv2.GaussianBlur(m,(0,0),blur*s.K/2); return np.clip((m-0.5)*3+0.5,0,1)
def nonwhite(img,lo=5,K=4):
    mn=img.min(-1).astype(np.float32); f=cv2.erode(mn,np.ones((2*K+1,2*K+1),np.uint8)); a=np.clip((251-mn)/np.maximum(8,251-f),0,1); a[mn>251-lo]=0; return a,f
def save(name,rgb,a,D):
    from PIL import Image
    Image.fromarray(np.dstack([np.clip(rgb,0,255).astype(np.uint8),np.clip(a*255,0,255).astype(np.uint8)])).save(D+name+'.png')
def show(out,rgb,a,bg=(60,110,170)):
    from PIL import Image
    o=rgb.astype(np.float32)*a[...,None]+np.array(bg,np.float32)*(1-a[...,None]); Image.fromarray(o.clip(0,255).astype(np.uint8)).save(out)
