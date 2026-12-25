import os; HERE=os.path.dirname(os.path.abspath(__file__)).replace(chr(92),'/')+'/'; WORK=HERE+'work/'; os.makedirs(WORK,exist_ok=True)
exec(open(HERE+'bake.py',encoding='utf8').read())
# ---------------- front hair (with the side hair that is pulled to the ponytail)
z=np.load(WORK+'hairF0.npz'); hrgb,ha=z['rgb'].astype(np.float32),z['a']; hp=prem(hrgb,ha)
box=(-47,-47,45,64); X,Y=grid(box,9); PX,PY=head_px(X,Y,GRAV); hf=sample(hp,(460,0),4,PX,PY); write('hairFront',hf,box)
sh=hf.copy(); sh[:,:,:3]=np.array([240,184,170],np.float32)*sh[:,:,3:4]/255; write('hairShade',cv2.resize(sh,None,fx=.55,fy=.55,interpolation=cv2.INTER_AREA),box)
hairpix=hrgb[(ha>0.95)]; hairpix=hairpix[(hairpix[:,0]-hairpix[:,2]>25)&(hairpix.mean(1)>90)]
# ---------------- back hair from the supplied layer, recoloured, a little shorter, tilted like the picture
r_,a_=layer('hairB'); r_=match(r_,a_,hairpix[::7]); src=prem(r_,a_); h,w=a_.shape
sx,sy,rot=0.6,0.545,math.radians(-8.5); ax,ay,px,py=0.5,0.0,634.0,46.0
def lay(src,w,h,sx,sy,rot,ax,ay,px,py,PX,PY):
    c,s=math.cos(rot),math.sin(rot); dx,dy=PX-px,PY-py; u=ax*w+(dx*c+dy*s)/sx; v=ay*h+(-dx*s+dy*c)/sy
    return cv2.remap(cv2.GaussianBlur(src,(0,0),0.5),(u-.5).astype(np.float32),(v-.5).astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT,borderValue=(0,0,0,0))
box=(-52,-45,52,60); X,Y=grid(box,8); PX,PY=head_px(X,Y,0.0); hb=lay(src,w,h,sx,sy,rot,ax,ay,px,py,PX,PY)
# the hair on the ponytail's side is combed up: nothing of the back layer may stand out there
xx=np.interp(Y,[-45,-36,-30,-20,-10,0,8,14,20,26,34],[14,22,26,30,32,33,33.6,34.6,37,43,60]); cutm=np.clip((xx-X)*3+.5,0,1); hb=hb*cutm[...,None]
def tidy(w,k):  # drops crumbs that are not attached to anything
    lb,n=ndi.label(w[:,:,3]>25,structure=np.ones((3,3))); sz=ndi.sum(np.ones(lb.shape),lb,range(n+1)); small=np.isin(lb,[i for i in range(1,n+1) if sz[i]<k]); small=cv2.dilate(small.astype(np.uint8),np.ones((3,3),np.uint8))>0; w=w.copy(); w[small&(np.isin(lb,[0])|small)]=0; return w
hb=tidy(hb,2600)
def hpoly(box,shape,pts): q=smooth(pts,True); q=np.array([[(p[0]-box[0])/(box[2]-box[0])*shape[1],(p[1]-box[1])/(box[3]-box[1])*shape[0]] for p in q]); m=np.zeros(shape,np.uint8); cv2.fillPoly(m,[np.round(q*16).astype(np.int32)],255,cv2.LINE_AA,4); return m.astype(np.float32)/255
nk=hpoly(box,X.shape,[(-25,4),(-23,24),(-18,34),(-11,38.5),(3,39.5),(11,36),(16,27),(19,6),(0,-10)]); fill=np.dstack([nk*c for c in (188,138,106)]+[nk*255]).astype(np.float32); hb=over(fill,hb); write('hairBack',hb,box)
# ---------------- ponytail (supplied layer, recoloured), upright, origin = knot
r_,a_=layer('ponytail'); r_=match(r_,a_,hairpix[::7]); h,w=a_.shape
box=(-9,-16,44,94); X,Y=grid(box,8.5); PX,PY=790+X*HS,84+Y*HS; write('pony',tidy(lay(prem(r_,a_),w,h,.58,.58,0,.05,.12,790,85,PX,PY),1500),box)
# ---------------- ahoge
r_,a_=layer('ahoge'); r_=match(r_,a_,hairpix[::7]); h,w=a_.shape
box=(-24,-14.5,2,3); X,Y=grid(box,16); PX,PY=634+X*HS,60+Y*HS; write('ahogeFit',lay(prem(r_,a_),w,h,.335,.30,0,.985,.97,634,60,PX,PY),box)
# ---------------- ribbon: loops with knot (turn with the head) and the tail (hangs)
seg=np.load(WORK+'seg.npy')
def piece(label,bx,g=.7): rr,aa=cut(np.isin(seg,[ID[label]]),bx,grow=g); return prem(rr,aa),bx
pl,bx=piece('loops',(735,10,850,165)); box=(-16,-24,17,20); X,Y=grid(box,14)
c,s=math.cos(TH),math.sin(TH); KX,KY=779,86; PX=KX+(X*c-Y*s)*HS; PY=KY+(X*s+Y*c)*HS; write('ribbonLoops',sample(pl,(bx[0],bx[1]),2,PX,PY),box)
pt,bx=piece('rtail',(780,125,848,250)); rgbt=pt.copy()
# the tail starts under the loop: carry its upper edge up to the knot
box=(-3,-2,17,41); X,Y=grid(box,12); PX,PY=KX+X*HS,KY+Y*HS
t=sample(pt,(bx[0],bx[1]),2,PX,PY); top=sample(pt,(bx[0],bx[1]),2,PX*0+np.interp(PY,[KY,158],[0,0])+ (PX-(KX+(PY-KY)*0.31))*1.0+801.5,PY*0+160.0)
wtop=np.clip((160-PY)/2,0,1)[...,None]*np.clip((PY-KY+4)/6,0,1)[...,None]; t=t*(1-wtop)+top*wtop; c3=t[:,:,:3]/np.maximum(t[:,:,3:4],1)*255; pale=((c3.max(-1)-c3.min(-1))<78)&(c3.mean(-1)>120)&(t[:,:,3]>3); pale=cv2.dilate(pale.astype(np.uint8),np.ones((3,3),np.uint8))>0; t[pale]=0; t[(X<3.0+(Y-17.7)*0.101-0.3)&(Y>20)]=0; write('ribbonTail',tidy(t,700),box)
print('knot local',px_head(KX,KY),'pony knot',px_head(790,84),'ahoge root',px_head(634,60))
# ---------------- face from the supplied head, skin tone of the picture
r_,a_=layer('head'); h,w=a_.shape; X,Y=grid((-34,-42,34,38),10); PX,PY=head_px(X,Y); f=lay(prem(r_,a_),w,h,.6,.6,math.radians(-8.5),.5,1,683,347,PX,PY)
img=np.dstack([ref.astype(np.float32),np.full(ref.shape[:2],255,np.float32)]); R0=sample(img,(0,0),1,PX,PY)[:,:,:3]
def at(x,y,r=1.2): m=(np.hypot(X-x,Y-y)<r); return m
fr=f[:,:,:3]/np.maximum(f[:,:,3:4],1)*255
pts=[(0,26),(-10,27),(10,27),(0,16),(-20,14),(20,14),(6,-4),(-6,-6),(-14,22),(14,22),(0,31),(-1,2)]
S=np.array([np.median(fr[at(x,y)],0) for x,y in pts]); T=np.array([np.median(R0[at(x,y)],0) for x,y in pts]); print('skin supplied',S.round().tolist()); print('skin reference',T.round().tolist())
np.save(WORK+'skin.npy',np.stack([S,T]))
gain=np.array([1.002,1.017,1.038],np.float32); lum=fr.mean(-1,keepdims=True); k=np.clip((lum-150)/60,0,1); fr=np.where(True,fr*(1+(gain-1)*k),fr).clip(0,255); ear=np.clip((np.interp(Y,[-42,-14,-6,0,5,10,15,19,38],[60,60,27.6,26.6,25.4,23.8,21.8,40,60])-X)*4+.5,0,1); f=f*ear[...,None]; f2=np.dstack([fr*f[:,:,3:4]/255,f[:,:,3]])
# her right ear exactly as in the picture
C=Canvas(565,265,615,320,8); E=cv2.GaussianBlur(C.poly([(577,281,1),(584,281.6),(588.6,284.6),(592,288),(595.6,294.6),(598.4,301.4),(597.6,304.6),(593,305.6),(587,303.2),(581,298),(577,294,1)]),(0,0),1.6); im=C.img.astype(np.float32); f2=over(f2,sample(prem(im,E),(565,265),8,PX,PY)); write('faceBase',f2,(-34,-42,34,38))
# ---------------- eyes and mouth
for S_ in 'LR':
    e=np.load(WORK+f'eye{S_}.npz'); K_=int(e['K']); bx=e['b']; cx,cy=(713.4,227.0) if S_=='R' else (614.1,246.8); lx,ly=px_head(cx,cy); print('eye',S_,lx,ly)
    box=(lx-12,ly-10,lx+12,ly+8); X,Y=grid(box,22); PX,PY=head_px(X,Y)
    write('eyeWhite'+S_,sample(prem(e['wh'].astype(np.float32),e['O']),(bx[0],bx[1]),K_,PX,PY),box); write('eyeLash'+S_,sample(prem(e['lr'].astype(np.float32),e['la']),(bx[0],bx[1]),K_,PX,PY),box); write('eyeFold'+S_,sample(prem(e['fr'].astype(np.float32),e['cr']),(bx[0],bx[1]),K_,PX,PY)[:int(8.6*22)],(box[0],box[1],box[2],box[1]+int(8.6*22)/22))
    box=(lx-6,ly-7,lx+6,ly+7); X,Y=grid(box,28); PX,PY=head_px(X,Y); write('iris'+S_,sample(prem(e['ir'].astype(np.float32),e['I']),(bx[0],bx[1]),K_,PX,PY),box)
m=np.load(WORK+'mouth.npz'); bx=m['b']; box=(-7.6,17,6.8,28); X,Y=grid(box,24); PX,PY=head_px(X,Y); write('mouthRef',sample(prem(m['c'].astype(np.float32),m['M']),(bx[0],bx[1]),int(m['K']),PX,PY),box)
# ---------------- brows: the supplied brow, straightened, thinner and in the picture's colour
C=Canvas(560,155,740,215,8)
for S_,st in (('L',[(565.4,206.2,.4),(571,201.2,.9),(578,195.7,1.3),(585,190.8,1.6),(592,186.8,2),(600,183.8,2.3),(607,182.1,2.2),(614,181.8,1.6),(622,182.8,.5)]),('R',[(675.4,173,.5),(680,169.8,1.6),(686,167.1,2.2),(693,165.8,2.3),(700,165.4,2.1),(707,165.6,1.7),(714,166.8,1.3),(721,168.6,.9),(729,171.2,.4)])):
    a=C.strand(st); rgb=np.zeros((C.H,C.W,3),np.float32)+np.array([140,104,82],np.float32); mx=np.mean([p[0] for p in st]); my=np.mean([p[1] for p in st]); lx,ly=px_head(mx,my); box=(lx-9,ly-5,lx+9,ly+5); X,Y=grid(box,20); PX,PY=head_px(X,Y); write('brow'+S_,sample(prem(rgb,a),(560,155),8,PX,PY),box)
json.dump(BOX,open(WORK+'box_head.json','w')); print(json.dumps(BOX))
