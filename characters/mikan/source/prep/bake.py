# Bakes all pieces into the rig's own frames. Units: 1 u = 1/440 of the figure; body frame origin = floor under her, y up is negative.
exec(open(HERE+'body.py',encoding='utf8').read())
import pickle, json, sys, os
OUT=os.environ.get('MIKAN_OUT',HERE+'../../parts/'); RAW=HERE+'../raw/'
U=0.2239; X0,Y0=680.0,2003.0          # px -> units of the body
HK_=1.12; HS=1/(U*HK_)                # px per unit inside the (slightly enlarged) head
TH=math.radians(-9.5); CHIN=(683.0,347.0)
BOX={}
def b(m): return m>0.5
def dil(m,r): return cv2.dilate(m.astype(np.uint8),el(r))>0
def prem(rgb,a): return np.dstack([rgb.astype(np.float32)*a[...,None],a.astype(np.float32)*255])
def sample(src,origin,k,PX,PY):       # src: premultiplied, pixel (0,0) at reference px `origin`, k source px per reference px
    return cv2.remap(src,((PX-origin[0])*k-0.5).astype(np.float32),((PY-origin[1])*k-0.5).astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT,borderValue=(0,0,0,0))
def grid(box,res): x0,y0,x1,y1=box; w=int(round((x1-x0)*res)); h=int(round((y1-y0)*res)); X=x0+(np.arange(w)+.5)/w*(x1-x0); Y=y0+(np.arange(h)+.5)/h*(y1-y0); return np.meshgrid(X,Y)
def write(name,pm,box):
    a=np.clip(pm[:,:,3:4],0,255); rgb=np.where(a>1,pm[:,:,:3]/np.maximum(a,1)*255,0); 
    # bleed colours outwards so that mipmaps never pick up black
    al=a[:,:,0]; hard=al>40; 
    if hard.any(): idx=ndi.distance_transform_edt(~hard,return_distances=False,return_indices=True); rgb=np.where(hard[...,None],rgb,rgb[idx[0],idx[1]])
    im=np.dstack([rgb.clip(0,255),al]).astype(np.uint8); Image.fromarray(im).save(OUT+name+'.png'); BOX[name]=[round(float(v),2) for v in box]
def over(dst,src): return src+dst*(1-src[:,:,3:4]/255)
# ---- frames
def head_px(x,y,grav=0.0):
    c,s=math.cos(TH),math.sin(TH); X=x*c-(y-34)*s; Y=x*s+(y-34)*c
    if grav:
        y0,w=GY0,GW; t=np.linspace(-80,90,3401); ph=TH*(1-grav*np.where(t<y0,0,np.where(t>y0+w,1,((t-y0)/w)**2*(3-2*(t-y0)/w)))); dx=np.cumsum((-np.sin(ph)+math.sin(TH)))*(t[1]-t[0]); dy=np.cumsum((np.cos(ph)-math.cos(TH)))*(t[1]-t[0]); X=X+np.interp(y,t,dx); Y=Y+np.interp(y,t,dy)
    return CHIN[0]+X*HS, CHIN[1]+Y*HS
GY0,GW,GRAV=2.0,24.0,0.9
def px_head(px,py): dx,dy=(px-CHIN[0])/HS,(py-CHIN[1])/HS; c,s=math.cos(TH),math.sin(TH); return dx*c+dy*s, -dx*s+dy*c+34
def layer(name): a=np.array(Image.open(RAW+name+'.png').convert('RGBA')).astype(np.float32); return a[:,:,:3],a[:,:,3]/255
def match(rgb,a,target,strength=1.0,lo=2,hi=98):   # quantile colour matching of a supplied layer to pixels of the reference
    q=np.linspace(lo,hi,33); m=a>0.8; o=rgb.copy()
    for c in range(3): s=np.percentile(rgb[m][:,c],q); t=np.percentile(target[:,c],q); s=s+np.arange(33)*1e-3; o[:,:,c]=rgb[:,:,c]*(1-strength)+np.interp(rgb[:,:,c],s,t,left=None,right=None)*strength
    return o.clip(0,255)
