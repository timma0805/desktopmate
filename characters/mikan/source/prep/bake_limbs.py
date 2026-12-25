import os; HERE=os.path.dirname(os.path.abspath(__file__)).replace(chr(92),'/')+'/'; WORK=HERE+'work/'; os.makedirs(WORK,exist_ok=True)
exec(open(HERE+'bake.py',encoding='utf8').read())
P3=pickle.load(open(WORK+'P3.pkl','rb'))
def limb(A,B,C,h,t,d):
    """same curve as in the rig: A shoulder/hip, B elbow/knee, C wrist/ankle (px); h half length of the soft bend (u); t along, d across (u)"""
    A,B,C=[np.array(p,float)*U for p in (A,B,C)]; L1=np.hypot(*(B-A)); L2=np.hypot(*(C-B)); T1=(B-A)/L1; T2=(C-B)/L2
    P=B-T1*h; Q=B+T2*h; u=np.clip((t-(L1-h))/(2*h),0,1)[...,None]
    c1=A+T1*t[...,None]; c2=B+T2*(t-L1)[...,None]; cb=(1-u)**2*P+2*u*(1-u)*B+u**2*Q; c=np.where((t<L1-h)[...,None],c1,np.where((t>L1+h)[...,None],c2,cb))
    T=(1-u)*(B-P)+u*(Q-B); T=T/np.hypot(T[...,0],T[...,1])[...,None]; N=np.stack([T[...,1],-T[...,0]],-1); p=c+N*d[...,None]; return p[...,0]/U,p[...,1]/U,L1,L2
def extent(PXf,src,org,box,res=2):   # tight box around the visible pixels
    X,Y=grid(box,res); PX,PY=PXf(X,Y); w=sample(src,org,2,PX,PY); ys,xs=np.where(w[:,:,3]>30); x0=box[0]+xs.min()/res-1; x1=box[0]+xs.max()/res+1.5; y0=box[1]+ys.min()/res-1; y1=box[1]+ys.max()/res+1.5; return (x0,y0,x1,y1)
def P(n): bx,rgb,a=P3[n]; return prem(rgb,a),(bx[0],bx[1])
ARM={'L':((528,452),(292,965)),'R':((832,452),(1068,965))}
def armf(S):
    a,c=[np.array(p,float) for p in ARM[S]]; T=(c-a)/np.hypot(*(c-a)); N=np.array([T[1],-T[0]])
    return lambda d,t:(a[0]+(T[0]*t+N[0]*d)/U, a[1]+(T[1]*t+N[1]*d)/U)
def fmask(box,shape,pts,sm=False):   # antialiased polygon in frame coordinates
    q=smooth(pts,True) if sm else pts; q=np.array([[(p[0]-box[0])/(box[2]-box[0])*shape[1],(p[1]-box[1])/(box[3]-box[1])*shape[0]] for p in q]); m=np.zeros(shape,np.uint8); cv2.fillPoly(m,[np.round(q*16).astype(np.int32)],255,cv2.LINE_AA,4); return m.astype(np.float32)/255
def fline(box,shape,pts,w):
    P=smooth(pts); L=[];R=[]; n=len(P)
    for i,p in enumerate(P):
        a=P[max(0,i-1)]; b_=P[min(n-1,i+1)]; dx,dy=b_[0]-a[0],b_[1]-a[1]; d=math.hypot(dx,dy) or 1; L.append((p[0]-dy/d*w/2,p[1]+dx/d*w/2)); R.append((p[0]+dy/d*w/2,p[1]-dx/d*w/2))
    return fmask(box,shape,L+R[::-1])
def solid(m,col): return np.dstack([m*col[0],m*col[1],m*col[2],m*255]).astype(np.float32)
SK,SKs,SKl=(253,232,223),(238,190,172),(126,74,62)     # skin, its shade, its line
KN,KNs,KNl=(252,238,219),(238,213,186),(116,88,74)     # knit
SO,SOl=(74,62,62),(34,27,30)                            # stocking
# ------------------------------------------------ sleeves, their hidden inner side, hands
for S in 'LR':
    f=armf(S); m=1 if S=='L' else -1
    src,org=P('sleeve'+S); bx=(-19.5,-17,21.5,133) if S=='L' else (-22,5.5,19.5,133); X,Y=grid(bx,8.6); PX,PY=f(X,Y); sl=sample(src,org,2,PX,PY)
    if S=='R': sl[(X<-11.9)&(Y<19.5)]=0
    write('sleeve'+S,sl,bx)
    bx=(-20,-14,20,90); X,Y=grid(bx,6); sh=X.shape
    if S=='L': pts=[(-2,-8),(3,-10),(8,0),(10,18),(12,38),(13.2,54),(12.2,62),(11.4,72),(10.6,85),(0,86),(-3,50),(-3,20)]; edge=[(3,-10),(8,0),(10,18),(12,38),(13.6,56)]
    else: pts=[(-1,15),(-5,15),(-11.5,23),(-13,34),(-14.5,45),(-15.6,54),(-14.2,62),(-13,72),(-12,85),(0,86),(1,50),(1,26)]; edge=[(-5,15),(-11.5,23),(-13,34),(-14.5,45),(-16.4,55)]
    w=solid(fmask(bx,sh,pts,True),KNs); w=over(w,solid(fline(bx,sh,edge,.9),KNl)); write('sleeve'+S+'in',w,bx)
    if S=='R':
        w=solid(fmask(bx,sh,pts,True),(251,236,217)); w=over(w,solid(fmask(bx,sh,[(-5,15),(-11.5,23),(-13,34),(-14.5,45),(-15.6,54),(-11,56),(-10,40),(-8,26)],True),KNs)); w=over(w,solid(fline(bx,sh,edge,.7),KNl)); w=over(w,solid(np.maximum.reduce([fline(bx,sh,q,.5) for q in ([(-9,42),(-4,38),(2,37)],[(-10,50),(-5,45),(0,44)],[(-3,32),(-4,42),(-7,54)])])*.8,(206,170,144))); write('sleeveRfill',w,bx)
    src,org=P('hand'+S); bx=(-21.5,114,5,156.5) if S=='L' else (-5,114,22,156.5); X,Y=grid(bx,14); PX,PY=f(X,Y); w=sample(src,org,2,PX,PY); sh=X.shape
    # the wrist runs on under the cuff
    q=[(-10.2,114),(-10.4,126.6),(-11,129),(3.2,131),(3,126),(2.2,114)]; q=[(p[0] if S=='L' else -p[0],p[1]) for p in q]
    keep=np.clip((Y-(125.6+(X*m+10)*0.17))*3,0,1); wr=over(solid(fmask(bx,sh,q),SKs),w*keep[...,None]); write('handSpread'+S,wr,bx)
# ------------------------------------------------ bare arm on the open side
f=armf('R'); C=Canvas(740,380,890,600,8); im=C.img.astype(np.float32)
OUTL=[(766,396.6),(771,398.2),(776.6,400.6),(788,403.2),(800,404.4),(808,405.3),(816,407.3),(824,410.8),(832,416.8),(838,424.6),(843.4,435),(848.4,448),(852,461),(855,474),(858.2,488)]
base=C.poly(OUTL+[(864,506),(856,528),(842,552),(826,556),(806,552),(784,530),(772,480),(764,440),(760,410)]); under=C.poly([(858.4,488,1),(864,506),(856,528),(842,552),(826,556),(806,552),(796,545,1),(813,548,1),(822,530),(832,516),(846,500)])
rgb=np.zeros_like(im)+np.array(SK,np.float32); shade=C.poly([(760,398,1),(776.6,400,1),(788,403,1),(787,408,1),(779,411),(766,409,1)])[...,None]; rgb=rgb*(1-shade)+np.array([243,205,189],np.float32)*shade; rgb=rgb*(1-under[...,None])+np.array(SKs,np.float32)*under[...,None]
T=C.poly([(783.6,404.6,1),(790,404.2),(800,405.2),(808,406.1),(816,408.1),(824,411.6),(831.4,417.4),(837.2,425),(842.6,435.3),(847.5,448.2),(851,461.2),(854,474.2),(856.8,487.6,1),(845,499.4),(831,515.4),(821,529.4),(813.2,545,1),(812.2,540),(810.6,526),(806.8,512),(804.4,503),(803.6,494),(801.8,478),(797.8,462),(793.4,447),(788.4,430),(785,418)])[...,None]; rgb=rgb*(1-T)+im*T
crease=C.strand([(802.4,500,.6),(803.6,493,1.5),(806,485,1.3),(807.6,478,.4)])[...,None]; rgb=rgb*(1-crease)+np.array([140,72,62],np.float32)*crease; ol=C.strand([(p[0],p[1],1.25) for p in OUTL[1:]])[...,None]; rgb=rgb*(1-ol)+np.array([92,58,56],np.float32)*ol
bx=(-16,-16,8,30); X,Y=grid(bx,10); PX,PY=f(X,Y); write('armSkin',sample(prem(cv2.GaussianBlur(rgb,(0,0),1.2),np.maximum(base,ol[...,0])),(740,380),8,PX,PY),bx)
os.remove(OUT+'armSkinRaw.png') if os.path.exists(OUT+'armSkinRaw.png') else None
# ------------------------------------------------ legs
LEG={'L':((567.5,851),(572,1315),(529,1795)),'R':((793,851),(797,1315),(864.5,1795))}
for S in 'LR':
    src,org=P('leg'+S); f=lambda d,t:limb(*LEG[S],20,t,d)[:2]; bx=(-22,-10,22,226); X,Y=grid(bx,7.6); PX,PY=f(X,Y); raw=sample(src,org,2,PX,PY); sh=X.shape
    col=raw[:,:,:3]/np.maximum(raw[:,:,3:4],1)*255; brown=(cv2.GaussianBlur(col[:,:,0]-col[:,:,2],(0,0),1.5)>26)&(Y>200); raw[brown]=0
    vis=raw[:,:,3]>110; first=np.where(vis.any(0),vis.argmax(0),0); al=raw[:,:,3].copy(); res=7.6
    def row(t): r=np.where(al[int((t-bx[1])*res)]>120)[0]; return X[0,r.min()],X[0,r.max()]
    # measured outline of the thigh from just below the skirt, continued upwards
    top=38.0; Lm=[(row(t)[0],t) for t in (40,43,46,50)]; Rm=[(row(t)[1],t) for t in (40,43,46,50)]
    a0=Lm[0][0]; b0=Rm[0][0]; LE=[(a0+1.4,-10),(a0+.5,8),(a0,22),(a0-.05,33)]+Lm; RE=[(b0-1.4,-10),(b0-.5,8),(b0,22),(b0+.05,33)]+Rm
    SS=(239,193,176); base=solid(fmask(bx,sh,LE+RE[::-1]),SS); base=over(base,solid(np.maximum(fline(bx,sh,[(p[0]+.12,p[1]) for p in LE],.42),fline(bx,sh,[(p[0]-.12,p[1]) for p in RE],.42)),(104,70,62)))
    a1,b1=row(207); a2_,b2_=row(209.5); EL=[(a1+1.2,206,1),(a2_+.35,209.5),(a2_+.1,213),(a2_+.7,217),(a2_+2.6,221.4)]; ER=[(b1-1.2,206,1),(b2_-.35,209.5),(b2_-.1,213),(b2_-.7,217),(b2_-2.6,221.4)]
    base=over(base,solid(fmask(bx,sh,EL+[((a1+b1)/2,224.6)]+ER[::-1],True),(70,59,60))); base=over(base,solid(np.maximum(fline(bx,sh,EL,.42),fline(bx,sh,ER,.42)),SOl))
    le=np.interp(Y[:,0],[p[1] for p in LE],[p[0] for p in LE])[:,None]; re=np.interp(Y[:,0],[p[1] for p in RE],[p[0] for p in RE])[:,None]
    rampin=np.clip((np.arange(sh[0])[:,None]-first[None,:]-7)/16,0,1); edge=np.clip((np.minimum(X-le,re-X)-.9)*3,0,1); keep=np.where(Y<top,rampin*edge,1.0); raw=raw*(keep*np.clip((211.2-Y)*1.6,0,1))[...,None]
    leg=over(base,raw)
    c3=leg[:,:,:3]/np.maximum(leg[:,:,3:4],1)*255; mid=(X>le+1.3)&(X<re-1.3); dots=(cv2.GaussianBlur(c3,(0,0),.7).mean(-1)<182)&(Y<52)&(Y>8)&mid&(cv2.GaussianBlur(c3[:,:,0]-c3[:,:,2],(0,0),1)<92); dots=cv2.dilate(dots.astype(np.uint8),np.ones((9,9),np.uint8))
    lim=np.where(np.any(leg[:,:,:3].mean(-1)*mid>0,0))[0]; sock=(c3.mean(-1)<110)&(Y>40); dots=dots*(~cv2.dilate(sock.astype(np.uint8),np.ones((9,9),np.uint8)).astype(bool)).astype(np.uint8)
    c3=cv2.inpaint(c3.clip(0,255).astype(np.uint8),dots,5,cv2.INPAINT_TELEA).astype(np.float32); leg[:,:,:3]=np.where((dots>0)[...,None],c3*leg[:,:,3:4]/255,leg[:,:,:3]); write('leg'+S,leg,bx)
    # thigh that ends in a round knee (used when the shin is folded away)
    tk=103.9; a2,b2=row(tk-4); c_=(a2+b2)/2; hw=(b2-a2)/2; cap=np.clip((1-np.sqrt((np.abs((X-c_)/hw))**2.4+(np.clip(Y-(tk-3),0,None)/13.5)**2.2))*hw*4,0,1); cap=np.where(Y<tk-3,1,cap); rim=np.clip(1.2-np.abs(np.sqrt((np.abs((X-c_)/hw))**2.4+(np.clip(Y-(tk-3),0,None)/13.5)**2.2)-.955)*hw,0,1)*(Y>tk-3)
    bk=(bx[0],bx[1],bx[2],122); n=int(round((122-bx[1])*7.6)); th=leg*cap[...,None]; th=over(th,solid(rim*cap,SOl)); write('thigh'+S,th[:n],(bx[0],bx[1],bx[2],bx[1]+n/7.6))
    if os.path.exists(OUT+'legRaw'+S+'.png'): os.remove(OUT+'legRaw'+S+'.png')
# knee seen from the front when the leg is bent: a curved edge with a small light
bx=(-13,-9,13,9); X,Y=grid(bx,14); sh=X.shape; a=np.clip((np.interp(Y,[-8,-3,2],[.75,.55,.1])/2-np.abs(np.hypot(X/8.6,(Y-1)/6.4)-1)*7)*12+.5,0,1)*(Y<2); w=solid(a,SOl); hl=np.clip((1-np.hypot((X+1)/4,(Y+2)/1.1))*14,0,1); w=over(w,solid(hl*.9,(112,95,92))); write('kneeEdge',w,bx)
# ------------------------------------------------ shoes with the stocking in the opening; origin = ankle
for S,bxp in (('L',(480,1784,612,2012)),('R',(784,1784,916,2012))):
    q=4; img=crop(*bxp,q).astype(np.float32); mn_=img.min(-1); paper=mn_>236; n_,lab,st,_=cv2.connectedComponentsWithStats(paper.astype(np.uint8)); brd=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))-{0}; bg=np.isin(lab,[i for i in brd if st[i,4]>300])
    dist=cv2.distanceTransform((~bg).astype(np.uint8),cv2.DIST_L2,5); rim=dist<q*1.6; f=cv2.erode(cv2.GaussianBlur(mn_,(0,0),1.0),np.ones((2*q*2+1,)*2,np.uint8)); a=np.where(bg,0,np.where(rim,np.clip((250-mn_)/np.maximum(40,250-f),0,1),1)); a=cv2.GaussianBlur(a.astype(np.float32),(0,0),.8)
    rgb=np.where((rim&(a>.02))[...,None],(img-(1-a[...,None])*252)/np.maximum(a[...,None],.02),img).clip(0,255); idx=ndi.distance_transform_edt(dist<q*1.7,return_distances=False,return_indices=True); rgb=np.where((dist<q*1.7)[...,None],np.minimum(rgb,rgb[idx[0],idx[1]]),rgb)
    A=LEG[S][2]; box=((bxp[0]-A[0])*U,(bxp[1]-A[1])*U,(bxp[2]-A[0])*U,(bxp[3]-A[1])*U); X,Y=grid(box,12); w=sample(prem(rgb,a),(bxp[0],bxp[1]),q,A[0]+X/U,A[1]+Y/U); write('shoe'+S,w*np.clip((Y+1.2)*2.5,0,1)[...,None],box)
# ------------------------------------------------ supplied hands in the skin tone of the picture
hs=np.concatenate([P3['hand'+S][1][P3['hand'+S][2]>.98] for S in 'LR']); hs=hs[hs.mean(1)>190]; HT=np.percentile(hs,[25,50,75],axis=0); print('hand ref',HT.round())
for n,cut_ in (('hand',.07),('handOpen',.09),('handFist',.10),('handPoint',.10),('handPeace',.10),('handHold',.10)):
    r_,a_=layer(n); m=(a_>.9)&(r_.mean(-1)>190); g=HT[2]/np.percentile(r_[m],75,axis=0); lum=r_.mean(-1,keepdims=True); k=np.clip((lum-120)/70,0,1); r_=(r_*(1+(g-1)*k)).clip(0,255); h=a_.shape[0]; t=np.clip((np.arange(h)-1)/(h*cut_),0,1); a_=a_*(t*t*(3-2*t))[:,None]; write(n+'Fit',prem(r_,a_),(0,0,a_.shape[1],h))
json.dump({k:v for k,v in BOX.items()},open(WORK+'box_limbs.json','w')); print(json.dumps(BOX))
