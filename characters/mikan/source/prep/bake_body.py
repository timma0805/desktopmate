import os; HERE=os.path.dirname(os.path.abspath(__file__)).replace(chr(92),'/')+'/'; WORK=HERE+'work/'; os.makedirs(WORK,exist_ok=True)
exec(open(HERE+'bake.py',encoding='utf8').read())
P1=pickle.load(open(WORK+'P1.pkl','rb')); P2=pickle.load(open(WORK+'P2.pkl','rb')); P3=pickle.load(open(WORK+'P3.pkl','rb'))
def body(x,y): return X0+x/U, Y0+y/U
def full(P):  # piece -> premultiplied picture and its origin
    bx,rgb,a=P; return prem(rgb,a),(bx[0],bx[1])
def bake_body(name,src,org,box,res=8.9):
    X,Y=grid(box,res); PX,PY=body(X,Y); w=sample(src,org,2,PX,PY); write(name,w,box); return w
ux=lambda x:(x-X0)*U; uy=lambda y:(y-Y0)*U
def ubox(x0,y0,x1,y1): return (ux(x0),uy(y0),ux(x1),uy(y1))
bake_body('blouse',*full(P1['torso']),ubox(536,312,822,703))
# tie: strands under the collar / bow with tails
src,org=full(P1['tieAll']); X,Y=grid(ubox(604,402,752,572),12); PX,PY=body(X,Y); t=sample(src,org,2,PX,PY)
cutl=np.interp(PX,[604,650,664,670,687,694,706,752],[452,452,449,444.6,444.6,449,452,452]); low=np.clip((PY-cutl)*1.2+.5,0,1)[...,None]
write('tieBow',t*low,ubox(604,402,752,572)); write('tieCollar',t*(1-np.clip((PY-cutl-5)*1.2+.5,0,1)[...,None]),ubox(604,402,752,572))
bake_body('apronCloth',*full(P2['apron']),ubox(504,690,860,948))
src,org=full(P2['abowAll'])
def region(src,org,pts,box,name,res=12):
    X,Y=grid(box,res); PX,PY=body(X,Y); w=sample(src,org,2,PX,PY); m=np.zeros(PX.shape,np.uint8); q=np.array([[((x-X0)*U-box[0])/(box[2]-box[0])*PX.shape[1],((y-Y0)*U-box[1])/(box[3]-box[1])*PX.shape[0]] for x,y in pts]); cv2.fillPoly(m,[np.round(q*16).astype(np.int32)],255,cv2.LINE_AA,4); w=w*(m[...,None]/255.); write(name,w,box); return w
region(src,org,[(720,668),(808,668),(808,708),(792,706),(779,697),(771,694),(763,695),(752,703),(740,712),(722,710)],ubox(722,668,808,714),'apronBow')
region(src,org,[(755,692),(768,692),(776,700),(778,795),(752,795),(753,700)],ubox(750,692,782,794),'apronTailA'); region(src,org,[(768,692),(780,692),(800,712),(820,806),(796,806),(776,720)],ubox(766,692,818,804),'apronTailB')
# skirt: what the picture shows, completed under the apron from the supplied skirt
r_,a_=layer('skirt'); h,w=a_.shape; tgt=P2['skirtRef']; tp=tgt[1][tgt[2]>.95]; tp=tp[tp[:,0]-tp[:,2]<60]; m=(a_>.8)&(r_[:,:,0]-r_[:,:,2]<70); g=np.median(tp,0)/np.median(r_[m],0); r2=np.where((r_[:,:,0]-r_[:,:,2]<80)[...,None],r_*g,r_).clip(0,255)
box=ubox(420,668,924,1026); X,Y=grid(box,8.9); PX,PY=body(X,Y)
top,bot=672,1012; v=(PY-top)/(bot-top); xl=np.interp(v,[0,.1,.35,.7,1],[577,570,520,462,430]); xr=np.interp(v,[0,.1,.35,.7,1],[779,786,834,884,912]); f=(PX-xl)/(xr-xl); sl=np.interp(v,[0,.05,.1,.2,.5,.7,1],[109,107,105,85,35,10,8]); sr=np.interp(v,[0,.05,.1,.2,.5,.7,1],[383,384,386,407,457,482,484])
s0=cv2.remap(prem(r2,a_),(sl+f*(sr-sl)).astype(np.float32),(v*h).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=(0,0,0,0)); hidden=np.clip((np.interp(PX,[430,520,560,620,680,740,800,840,910],[846,856,904,950,960,950,904,856,846])-PY)/4,0,1)*np.clip((np.interp(PY,[668,700,790,830],[0,0,0,0])+1),0,1); 
src,org=full(tgt); vis=sample(src,org,2,PX,PY); inner=np.clip((PX-np.interp(PY,[668,700,790,860],[572,566,512,480]))/3,0,1)*np.clip((np.interp(PY,[668,700,790,860],[786,792,846,876])-PX)/3,0,1); write('skirtFull',over(s0*(hidden*inner)[...,None],vis),box)
sk=over(s0*(hidden*inner)[...,None],vis); fl=sk.copy(); fl[:,:,:3]=np.array([236,186,168],np.float32)*fl[:,:,3:4]/255; write('skirtShade',cv2.resize(fl,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA),box)
json.dump(BOX,open(WORK+'box_body.json','w'))
