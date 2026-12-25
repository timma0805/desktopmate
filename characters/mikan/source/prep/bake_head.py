import os; HERE=os.path.dirname(os.path.abspath(__file__)).replace(chr(92),'/')+'/'; WORK=HERE+'work/'; os.makedirs(WORK,exist_ok=True)
exec(open(HERE+'bake.py',encoding='utf8').read())
# ---------------- front hair (with the side hair that is pulled to the ponytail)
z=np.load(WORK+'hairF0.npz'); hrgb,ha=z['rgb'].astype(np.float32),z['a']; hp=prem(hrgb,ha); FC=np.load(WORK+'face.npz'); fb,fk=FC['b'],int(FC['K'])
w8=prem(FC['hr'].astype(np.float32),FC['ha']); w4=cv2.resize(w8,None,fx=4/fk,fy=4/fk,interpolation=cv2.INTER_AREA); hp[fb[1]*4:fb[1]*4+w4.shape[0],(fb[0]-460)*4:(fb[0]-460)*4+w4.shape[1]]=w4   # with the outlines of the fringe against the skin
# behind the ribbon the hair goes on for a few pixels, so nothing opens between them when she turns
sg=np.load(WORK+'seg.npy'); rb_=np.isin(sg,[ID['loops'],ID['rtail']]).astype(np.uint8)[:hp.shape[0]//2,920:920+hp.shape[1]//2]; rb_=cv2.dilate(cv2.resize(rb_,(hp.shape[1],hp.shape[0]),interpolation=cv2.INTER_NEAREST),np.ones((7,7),np.uint8))>0
ho=hp[:,:,3]>240; core=cv2.erode(ho.astype(np.uint8),np.ones((9,9),np.uint8))>0; ds,ix=ndi.distance_transform_edt(~core,return_indices=True); wd=np.interp(np.arange(hp.shape[0])/4,[60,150,195,222],[6.5,6.5,3,0])[:,None]*4   # width of the hidden part, running out towards the ear
ext=((ds<4+wd)&rb_&(wd>0))|ho; ext=cv2.GaussianBlur(ext.astype(np.float32),(0,0),3.2); more=np.clip((ext-.5)*3+.5,0,1)*(cv2.GaussianBlur(rb_.astype(np.float32),(0,0),2)>.3)*(wd>0); cN=hp[ix[0],ix[1]][:,:,:3]; edge=np.clip((ds-wd+1)/3,0,1)[...,None]; cN=cv2.GaussianBlur(cN.astype(np.float32),(0,0),2)*(1-edge)+np.array([104,72,54],np.float32)*edge; put_=(more>hp[:,:,3]/255)|((more>.5)&(ds>2))
hp=np.where(put_[...,None],np.dstack([cN*more[...,None],more*255]),hp).astype(np.float32)
box=(-47,-47,45,64); X,Y=grid(box,9); PX,PY=head_px(X,Y,GRAV); write('hairFront',sample(hp,(460,0),4,PX,PY),box)
box=(-31,-32,29,22); X,Y=grid(box,8); PX,PY=head_px(X,Y,GRAV); write('hairShade',sample(prem(np.zeros(FC['sh'].shape+(3,),np.float32)+np.array([232,160,140],np.float32),FC['sh']),(fb[0],fb[1]),fk,PX,PY),box)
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
nk=hpoly(box,X.shape,[(-25,4),(-23,24),(-18,34),(-11,38.5),(3,39.5),(11,36),(16,27),(19,6),(0,-10)]); fill=np.dstack([nk*c for c in (188,138,106)]+[nk*255]).astype(np.float32); hb=over(fill,hb); c3=hb[:,:,:3]/np.maximum(hb[:,:,3:4],1)*255; lu=c3.mean(-1); st_=np.array([(60,92,58,44),(110,150,102,76),(160,205,153,112),(205,243,200,150),(232,253,229,188),(250,255,243,216)],np.float32); warm=np.dstack([np.interp(lu,st_[:,0],st_[:,i]) for i in (1,2,3)]); c3=c3*.25+warm*.75; hb[:,:,:3]=c3*hb[:,:,3:4]/255   # one warm blonde, no grey patches
ins=np.clip((25-np.abs(X))/3,0,1)*np.clip((Y-2)/6,0,1); hb[:,:,:3]*=1-ins[...,None]*(1-np.array([.90,.86,.86],np.float32)); write('hairBack',hb,box)   # inside, behind the jaw, it lies in shade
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
c,s=math.cos(TH),math.sin(TH); KX,KY=779,86; PX=KX+(X*c-Y*s)*HS; PY=KY+(X*s+Y*c)*HS
def clean_edge(t,rad=2.2,thr=150):   # one smooth outline instead of cut-out crumbs; colours bled outwards from the solid part
    a0=t[:,:,3]; c3=t[:,:,:3]/np.maximum(a0,1)[...,None]*255; so=cv2.erode((a0>thr).astype(np.uint8),np.ones((3,3),np.uint8))>0; ix=ndi.distance_transform_edt(~so,return_distances=False,return_indices=True); c3=np.where(so[...,None],c3,c3[ix[0],ix[1]]); lb,n=ndi.label(a0>110); big=lb==(1+int(np.argmax(ndi.sum(np.ones_like(a0),lb,range(1,n+1))))); return prem(c3,np.clip((cv2.GaussianBlur(big.astype(np.float32),(0,0),rad)-.5)*2.6+.5,0,1))
write('ribbonLoops',clean_edge(sample(pl,(bx[0],bx[1]),2,PX,PY)),box)
pt,bx=piece('rtail',(780,125,848,250)); rgbt=pt.copy()
# the tail starts under the loop: carry its upper edge up to the knot
box=(-3,-2,17,41); X,Y=grid(box,12); PX,PY=KX+X*HS,KY+Y*HS
t=sample(pt,(bx[0],bx[1]),2,PX,PY); top=sample(pt,(bx[0],bx[1]),2,PX*0+np.interp(PY,[KY,158],[0,0])+ (PX-(KX+(PY-KY)*0.31))*1.0+801.5,PY*0+160.0)
wtop=np.clip((160-PY)/2,0,1)[...,None]*np.clip((PY-KY+4)/6,0,1)[...,None]; t=t*(1-wtop)+top*wtop; c3=t[:,:,:3]/np.maximum(t[:,:,3:4],1)*255; pale=((c3.max(-1)-c3.min(-1))<78)&(c3.mean(-1)>120)&(t[:,:,3]>3); pale=cv2.dilate(pale.astype(np.uint8),np.ones((3,3),np.uint8))>0; t[pale]=0; t[(X<3.0+(Y-17.7)*0.101-0.3)&(Y>20)]=0; t=tidy(t,700); a0=t[:,:,3]; c3=t[:,:,:3]/np.maximum(a0,1)[...,None]*255; so=a0>150; ix=ndi.distance_transform_edt(~so,return_distances=False,return_indices=True); c3=np.where(so[...,None],c3,c3[ix[0],ix[1]]); a1=np.clip((cv2.GaussianBlur((a0>110).astype(np.float32),(0,0),2.6)-.5)*3+.5,0,1); a1=np.where(Y<1.5,np.minimum(a1,a0/255),a1); write('ribbonTail',prem(c3,a1),box)   # smooth edge
print('knot local',px_head(KX,KY),'pony knot',px_head(790,84),'ahoge root',px_head(634,60))
# ---------------- the face: everything from face.py, warped into the head's frame
def piece8(n): return prem(FC[n+'_c'].astype(np.float32),FC[n+'_a'])
def lift(name,src,box,res): X,Y=grid(box,res); PX,PY=head_px(X,Y); write(name,sample(src,(fb[0],fb[1]),fk,PX,PY),box)
lift('faceBase',prem(FC['S'].astype(np.float32),FC['FA']),(-34,-30,34,38),12)
for S_,(cx,cy) in (('L',(614.1,246.8)),('R',(713.4,227.0))):
    lx,ly=px_head(cx,cy); print('eye',S_,round(lx,2),round(ly,2)); lift('eyeWhite'+S_,piece8('eyeWhite'+S_),(lx-12,ly-10,lx+12,ly+8),22); lift('eyeLash'+S_,piece8('eyeLash'+S_),(lx-14,ly-10,lx+13,ly+8),22); lift('eyeMask'+S_,piece8('eyeMask'+S_),(lx-12,ly-10,lx+12,ly+8),10); lift('iris'+S_,piece8('iris'+S_),(lx-6,ly-7,lx+6,ly+7),28); lift('eyeFold'+S_,piece8('eyeFold'+S_),(lx-12,ly-10,lx+12,ly-1),22)
lift('mouthRef',piece8('mouthRef'),(-7.6,17,6.8,28),24)
for S_,(mx,my) in (('L',(593,193.5)),('R',(702,170.5))): lx,ly=px_head(mx,my); lift('brow'+S_,piece8('brow'+S_),(lx-10,ly-5,lx+10,ly+5),20)
json.dump(BOX,open(WORK+'box_head.json','w')); print(json.dumps(BOX))
