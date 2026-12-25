import os; HERE=os.path.dirname(os.path.abspath(__file__)).replace(chr(92),'/')+'/'; WORK=HERE+'work/'; os.makedirs(WORK,exist_ok=True)
exec(open(HERE+'common.py',encoding='utf8').read())
from PIL import Image
K=8
def over(dst,da,src,sa):   # straight alpha compositing of src over dst
    oa=sa+da*(1-sa); o=(src*sa[...,None]+dst*(da*(1-sa))[...,None])/np.maximum(oa,1e-4)[...,None]; return o,oa
def eye(side):
    if side=='R':
        C=Canvas(676,186,766,256,K)
        lash=[(688.6,223.8,1),(690.4,218),(693,213),(697,208.6),(701.5,204.9),(706,202.1),(710,200.9),(716,200.2),(720,199.6,1),(722.4,196.2,1),(724,196.6,1),(723.2,200.3,1),(727,201.3),(732,202.6,1),(734.6,201.4),(739,201.6,1),(736.8,204.5,1),(740.5,205.8,1),(749.6,206.2,1),(741.6,207.4,1),(743.6,209.6),(746.8,213.3,1),(749.2,214.6),(756,216.3,1),(750,218.6),(747.8,219.7,1),(747.4,222.4),(745,226.5),(742,231),(738,235.8,1),(739.7,231.5),(741.1,226),(741.3,220.5),(739.3,216.5),(736,213.3),(731.5,210.5),(726.5,208.8),(721,208.3),(716,208.6),(711,209),(706,210.4),(701.5,212.8),(697.5,216),(694,219.5)]
        open_=[(692.4,222),(695,216.6),(699.5,211.6),(706,207.6),(713,205.6),(721,205.4),(728,206.6),(734,209.6),(739,213.6),(742.6,219),(742.8,226),(740.6,232),(737.5,236.4),(734,239.8),(729.5,242.6),(724,244.5),(718,244.7),(711,243.8),(704,244.4),(699,241.5),(695,236.5),(692.6,230)]
        shade=[(716,205,1),(727.6,213.4),(729.6,217.6),(734,221.2),(742.6,227,1),(744,218,1),(736,209,1),(726,204,1)]
        crease=[(687.4,210,0.6),(688.6,206.2,1.7),(692.6,202.8,2),(699,199.7,1.9),(706,198,1.6),(713,197.4,1.3),(719.6,197.5,0.5)]
        lid=[[(701.6,243.6,0.4),(704.6,244.8,1.1),(712,244,0.9),(720,245,1.1),(725.6,246.4,0.5)],[(727.8,243.8,0.3),(729.4,243.6,1.1),(731,243.2,0.3)],[(732.6,241.4,0.3),(734,240.4,0.9),(735.4,239,0.3)]]
        ic,irx,iry,tilt=(713.4,227.0),16.7,20.8,2.0
    else:
        C=Canvas(560,208,642,276,K)
        lash=[(566.4,251.4,1),(571.6,249.4),(574.4,247),(577.4,243),(580.5,238.6),(582.4,235,1),(577,234.2),(575.8,233.4,1),(582.8,232,1),(586,229),(590,226.2),(592.8,224.4,1),(587.6,222.8),(586.8,222,1),(592,222.3),(594.4,222.7,1),(598,221.8),(602,220.7),(605.6,219.8),(608,219.7),(612,220.5),(617.6,221.7),(622,223.1),(626.5,225.5),(630,227.6,1),(627.4,227.8,1),(631,231),(633.4,235.4,1),(629.4,232.7),(625.6,230.1),(621,227.9),(616,226.7),(611,226.4),(606,227.1),(601.5,229),(597,231.6),(592.5,235),(588.5,239),(585.6,243.4),(584.5,248),(585.8,253),(588,257.4),(592.4,262.4,1),(587.6,259.3),(582,255.7),(577,252.7),(573.6,251.5)]
        open_=[(583,249),(584,243),(587,237.6),(591,233),(596,229),(601,226),(606,224),(612,223.4),(618,224),(624,226.4),(629,230),(632.4,236),(633,244),(632.2,251),(630.2,257.4),(626,259.7),(620,261.5),(613,264.3),(608,265.8),(602,265.9),(596,263.8),(591,260.4),(586,255)]
        shade=[(582,250,1),(587.4,252.8),(592,246.6),(598.4,239.8),(605,230,1),(608,222,1),(596,224,1),(586,234,1),(581,242,1)]
        crease=[(593.6,220.6,0.5),(599,218,1.3),(605,216.4,1.7),(612,215.8,1.9),(619,216.6,1.8),(624,218.4,1.5),(628.6,221,0.5)]
        lid=[[(606.6,266,0.4),(610,265.4,1.1),(614,263.8,1.1),(621,261,1),(626,259.8,1),(629.6,258.2,0.5)],[(595.6,264,0.3),(597.6,264.8,1.2),(600,265.6,0.3)]]
        ic,irx,iry,tilt=(614.1,246.8),16.6,20.8,-13.2
    im=C.img.astype(np.float32); L=C.poly(lash); O=C.poly(open_); S=C.poly(shade)*O
    # white of the eye: two flat tones
    wh=np.zeros_like(im)+np.array([253,251,253],np.float32); sh=np.array([216,206,214],np.float32); wh=wh*(1-S[...,None])+sh*S[...,None]
    # iris: ellipse cut from the picture; what lids hide is completed from the visible part
    yy,xx=np.mgrid[0:C.H,0:C.W].astype(np.float32); X=xx/K+C.b[0]-ic[0]; Y=yy/K+C.b[1]-ic[1]; t=math.radians(tilt); u=(X*math.cos(t)+Y*math.sin(t))/irx if False else None
    ax=math.radians(-tilt); ux=X*math.cos(ax)-Y*math.sin(ax)*-1*-1; 
    # axis: down direction is (sin(-tilt), cos(tilt))
    dx,dy=math.sin(math.radians(-tilt)),math.cos(math.radians(tilt)); v=(X*dx+Y*dy)/iry; h=(X*dy-Y*dx)/irx; d=np.sqrt(h*h+v*v); I=np.clip((1-d)*irx*K/1.6+0.5,0,1)
    vis=(cv2.erode((O>0.5).astype(np.uint8),np.ones((5,5),np.uint8))>0)&(cv2.dilate((L>0.3).astype(np.uint8),np.ones((9,9),np.uint8))==0)
    if side=='R': vis&=(Y+ic[1]<241.2)
    else: vis&=((X+ic[0]-610)*0.316+(Y+ic[1]-263.4)<-2.6)
    hid=(I>0)&~vis
    ir=im.copy()
    # below the lid: mirror the rows upwards along the axis; above: deep navy
    top=v<0; vy=np.where(top,0,0)
    # sample point mirrored at the visible limit
    lim=0.64 if side=='R' else 0.60
    v2=np.clip(2*lim-v,-1,1); PX=ic[0]+(h*irx*0.98)*dy+(v2*iry)*dx; PY=ic[1]-(h*irx*0.98)*dx+(v2*iry)*dy
    mir=cv2.remap(im,((PX-C.b[0])*K).astype(np.float32),((PY-C.b[1])*K).astype(np.float32),cv2.INTER_LINEAR)
    ring=np.clip((d-0.86)/0.05,0,1)[...,None]; mir=mir*(1-ring)+np.array([44,52,96],np.float32)*ring
    navy=np.zeros_like(im)+np.array([33,30,56],np.float32)
    fill=np.where(top[...,None],navy,mir); ir=np.where(hid[...,None],fill,im)
    soft=cv2.GaussianBlur(hid.astype(np.float32),(0,0),2)[...,None]; ir=np.where(hid[...,None],ir,im*(1-0)+0)
    # lash with crease and lower lid
    lr=np.zeros_like(im); la=np.zeros((C.H,C.W),np.float32)
    cr=C.strand(crease)*0.9; fr=np.zeros_like(im)+np.array([213,146,130],np.float32)   # the fold above the lid is a layer of its own: it fades when the lid comes down
    for s in lid: lr,la=over(lr,la,np.zeros_like(im)+np.array([176,104,100],np.float32),C.strand(s)*0.9)
    # colours of the lash: from the picture, pulled inwards at the rim so no skin or hair tint stays
    core=(cv2.erode((L>0.9).astype(np.uint8),np.ones((7,7),np.uint8))>0); idx=ndi.distance_transform_edt(~core,return_distances=False,return_indices=True); lc=im[idx[0],idx[1]]
    lc=np.where(core[...,None],lc,np.minimum(lc,np.array([176,112,100],np.float32))); lum=lc.mean(-1,keepdims=True); xw=np.clip((571.5-(xx/K+C.b[0]))/1.5,0,1)[...,None] if side=='L' else 0; lc=lc*(1-xw)+np.array([112,66,58],np.float32)*xw; lr,la=over(lr,la,lc,L)
    return C,wh,O,ir,I,lr,la,fr,cr
def mouth():
    C=Canvas(640,276,704,324,K); M=C.poly([(648,295.2),(648.8,293.6),(652,291.8),(656,290.2),(660,288),(665,286.6),(671,285.2),(677,284.4),(683,284.2),(686,284.8),(690,285),(693.6,285),(695,286.4),(695.8,290),(695.9,295),(694.9,300),(692.6,305),(689.4,309.6),(685,313.2),(680,315.6),(675,316.9),(669.5,317.2),(664.5,316),(660,313.8),(656,310.6),(652.6,306),(650,300.6),(648.4,297)])
    M=np.clip((ndi.distance_transform_edt(M>0.5)-0.35*K)/1.5,0,1).astype(np.float32); core=(cv2.erode((M>0.9).astype(np.uint8),np.ones((5,5),np.uint8))>0); idx=ndi.distance_transform_edt(~core,return_distances=False,return_indices=True); c=C.img.astype(np.float32)[idx[0],idx[1]]
    return C,c,M
if __name__=='__main__':
    C,c,M=mouth(); np.savez_compressed(WORK+'mouth.npz',b=np.array(C.b),K=K,c=c.astype(np.uint8),M=M)
    outs=[]
    for side in 'LR':
        C,wh,O,ir,I,lr,la,fr,cr=eye(side); np.savez_compressed(WORK+f'eye{side}.npz',b=np.array(C.b),K=K,wh=wh.astype(np.uint8),O=O,ir=ir.clip(0,255).astype(np.uint8),I=I,lr=lr.clip(0,255).astype(np.uint8),la=la,fr=fr.astype(np.uint8),cr=cr)
        skin=np.zeros_like(wh)+np.array([254,232,224],np.float32); o,oa=over(skin,np.ones_like(O),wh,O); o,oa=over(o,oa,ir,I*O); o,oa=over(o,oa,lr,la)
        a=np.vstack([C.img,o.clip(0,255).astype(np.uint8)]); b=np.zeros_like(wh)+90; b1,_=over(b,np.ones_like(O),ir,I); b2,_=over(b,np.ones_like(O),lr,la); a=np.hstack([a,np.vstack([b1.clip(0,255).astype(np.uint8),b2.clip(0,255).astype(np.uint8)])]); outs.append(a)
    h=max(o.shape[0] for o in outs); W=sum(o.shape[1] for o in outs); O=np.zeros((h,W,3),np.uint8); x=0
    for o in outs: O[:o.shape[0],x:x+o.shape[1]]=o; x+=o.shape[1]
    Image.fromarray(O).save(WORK+'e1.png'); print(O.shape)
