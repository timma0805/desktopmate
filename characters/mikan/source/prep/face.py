"""The face, cut straight from the design picture: skin with nose, blush and jaw line; brows; for each eye white, iris, lashes and the fold above
the lid; the open mouth. Every movable feature is lifted off the skin as (colour, opacity) such that putting it back gives exactly the picture again."""
import os; HERE=os.path.dirname(os.path.abspath(__file__)).replace(chr(92),'/')+'/'; WORK=HERE+'work/'; os.makedirs(WORK,exist_ok=True)
exec(open(HERE+'common.py',encoding='utf8').read())
import sys
K=8; C=Canvas(556,84,786,362,K); im=C.img.astype(np.float32); yy,xx=np.mgrid[0:C.H,0:C.W].astype(np.float32); xx=(xx+.5)/K+C.b[0]; yy=(yy+.5)/K+C.b[1]
el=lambda r:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(int(2*r*K)+1,)*2)
def dil(m,r): return cv2.dilate((m>.5).astype(np.uint8),el(r))>0
def ero(m,r): return cv2.erode((m>.5).astype(np.uint8),el(r))>0
def fill(img,known):   # smooth continuation of the known pixels (push-pull pyramid)
    c=img*known[...,None]; w=known.astype(np.float32); L=[(c,w)]
    while min(c.shape[:2])>4: c,w=cv2.pyrDown(c),cv2.pyrDown(w); L.append((c,w))
    est=L[-1][0]/np.maximum(L[-1][1],1e-4)[...,None]
    for c,w in L[-2::-1]: up=cv2.resize(est,(c.shape[1],c.shape[0]),interpolation=cv2.INTER_LINEAR); k=np.clip(w*1.0,0,1)[...,None]; est=np.where(w[...,None]>1e-3,c/np.maximum(w,1e-3)[...,None],0)*k+up*(1-k)
    return est
def near(img,core): idx=ndi.distance_transform_edt(~core,return_distances=False,return_indices=True); return img[idx[0],idx[1]]
def matte(B,F,px=None):   # opacity of colour F over B that explains the picture
    d=F-B; return np.clip(((im if px is None else px)-B)*d,-1e9,1e9).sum(-1)/np.maximum((d*d).sum(-1),60)
def over(B,F,a): return B*(1-a[...,None])+F*a[...,None]
# ------------------------------------------------ guides: outlines traced on the picture
JAW=[(590.9,286.1),(594.3,293.6),(598.6,301.4),(603.6,310.7),(606.4,314.6),(610.7,319.6),(615,323.2),(620,326.8),(625,329.3),(630,331.4),(635,333.4),(640,335.4),(645,337.5),(650,339.1),(655,340.7),(660,342.1),(665,343.6),(670,344.9),(674.3,346.1),(678.2,347.2),(680.7,347),(683.6,345.4),(687.9,342.7),(692.1,340),(696.4,337),(700,334.6),
     (706,330.2),(710,327.2),(713.3,324.7),(720,319.6),(725,315),(730,310.4),(735,305),(739.2,299.2),(742.1,294.2),(744.2,288.3),(745.8,281.7),(746.5,277.5),(747.9,271.7),(749.2,266.7),(750.4,262.5),(750.9,257.5)]
SKULL=[(753.5,250),(757.5,238),(760.6,220),(761.5,198),(758.5,176),(751.5,156),(739.5,138),(722,124),(700,116),(672,113.6),(645,119),(622,131),(602,149),(586,169),(574,190),(566.6,210),(564,228),(564.6,244),(568,257),(574.4,269),(582,279),(587.6,283.6)]
EAR=[(570,279.5,1),(577,280.6),(584,281.6),(588.6,284.6),(592,288),(595.6,294.6),(599.4,302.6),(599.8,304.8),(597.4,305.4),(593,305.4),(587,303.2),(581,298),(575,291.6),(570,287,1)]; LOBE=[(744.6,280.6,1),(748.6,281),(753.4,280),(757.6,276),(759.4,268),(758,259,1),(752.4,258,1),(748,262),(746,272)]
EYE={'L':dict(c=(614.1,246.8),r=(16.8,20.9),tilt=-13.2,
      white=[(602,229.5),(596.5,232.9),(592,236.8),(588.4,241.5),(586.1,245.6),(584.7,248.4),(585,251.1),(586.1,254.3),(587.9,257.5),(590.2,260.2),(593.4,262.5),(596.5,264.2),(600.2,265.3),(604.3,265.8),(608,265.4),(612,264.3),(615.6,263.2),(619.7,261.4),(623.8,259.9),(627,259.1),(629.5,257.7),(631.7,254),(632.4,249),(632.2,243),(631,238.5),(629.2,235),(626.6,231.6),(623,228.8),(618,226.6),(612,226),(606,227)],
      lid=[(607.6,265.4),(610.4,265.1),(615.6,263.1),(619.7,261.4),(623.8,259.9),(627,259.2),(629.6,257.8)],
      mark=[[(596,265.2),(599.8,266)],[(601.8,266.2),(604.4,266.4)]],
      lash=[(566.4,251.4,1),(571.6,249.4),(574.4,247),(577.4,243),(580.5,238.6),(582.4,235,1),(577,234.2),(575.8,233.4,1),(582.8,232,1),(586,229),(590,226.2),(592.8,224.4,1),(587.6,222.8),(586.8,222,1),(592,222.3),(594.4,222.7,1),(598,221.8),(602,220.7),(605.6,219.8),(608,219.7),(612,220.5),(617.6,221.7),(622,223.1),(626.5,225.5),(630,227.6,1),(627.4,227.8,1),(631,231),(633.4,235.4,1),(629.4,232.7),(625.6,230.1),(621,227.9),(616,226.7),(611,226.4),(606,227.1),(601.5,229),(597,231.6),(592.5,235),(588.5,239),(585.6,243.4),(584.5,248),(585.8,253),(588,257.4),(592.4,262.4,1),(587.6,259.3),(582,255.7),(577,252.7),(573.6,251.5)],
      fold=[[(593.4,221.2),(597,219.4),(601,217.7),(606,216.6),(612,216),(619,216.6),(624.5,218.3),(629.4,220.6)],[(591.6,222.6),(586,225.6),(582,228.2),(579.4,230.4)]]),
     'R':dict(c=(713.4,227.0),r=(16.9,20.9),tilt=2.0,
      white=[(720.5,208.6),(725.2,209.5),(730,211.4),(734.3,214.3),(738.1,217.6),(740.5,220.5),(741.2,223.3),(740.5,227.1),(739,231.4),(737.1,235.2),(734.8,238.1),(731.9,240.5),(728.6,242.4),(725.7,243.4),(722.9,244),(720,244.5),(717.1,244.1),(713.3,243.6),(708.6,243.8),(705.7,244.3),(703.3,244.1),(701,242.4),(698.1,240),(695.2,235.7),(693.8,231.4),(693.3,227.1),(693.8,223.3),(695.7,219),(699,215.2),(703,212),(708,209.6),(714,208)],
      lid=[(702.6,244.2),(705.7,244.6),(708.6,244),(713.3,243.7),(717.1,244.3),(720,244.9),(723,244.7),(725.4,245.8)],
      mark=[[(727.8,243.5),(730.6,243.4)],[(731.4,241.3),(733.6,240.1)],[(734.8,238.8),(736.2,237.8)]],
      lash=[(688.6,223.8,1),(690.4,218),(693,213),(697,208.6),(701.5,204.9),(706,202.1),(710,200.9),(716,200.2),(720,199.6,1),(722.4,196.2,1),(724,196.6,1),(723.2,200.3,1),(727,201.3),(732,202.6,1),(734.6,201.4),(739,201.6,1),(736.8,204.5,1),(740.5,205.8,1),(749.6,206.2,1),(741.6,207.4,1),(743.6,209.6),(746.8,213.3,1),(749.2,214.6),(756,216.3,1),(750,218.6),(747.8,219.7,1),(747.4,222.4),(745,226.5),(742,231),(738,235.8,1),(739.7,231.5),(741.1,226),(741.3,220.5),(739.3,216.5),(736,213.3),(731.5,210.5),(726.5,208.8),(721,208.3),(716,208.6),(711,209),(706,210.4),(701.5,212.8),(697.5,216),(694,219.5)],
      fold=[[(686.8,210),(687.6,207.6),(689.5,205.4),(694.3,201.9),(700,199.5),(706.7,198.2),(713.3,197.4),(719,197.3)],[(725.4,197.8),(729,198.8),(733.6,200.8)]])}
MOUTH=[(648,295.2),(648.8,293.6),(652,291.8),(656,290.2),(660,288),(665,286.6),(671,285.2),(677,284.4),(683,284.2),(686,284.8),(690,285),(693.6,285),(695,286.4),(695.8,290),(695.9,295),(694.9,300),(692.6,305),(689.4,309.6),(685,313.2),(680,315.6),(675,316.9),(669.5,317.2),(664.5,316),(660,313.8),(656,310.6),(652.6,306),(650,300.6),(648.4,297)]
BROW={'L':[(563.6,207.6),(567,204.6),(571,201.2),(578,195.7),(585,190.8),(592,186.8),(600,183.8),(607,182.1),(614,181.8),(622.6,183)],'R':[(674.4,173.6),(680,169.9),(686,167.1),(693,165.8),(700,165.4),(707,165.6),(714,166.8),(721,168.6),(729.4,171.4)]}
st=lambda pts,w:C.strand([(p[0],p[1],w) for p in pts])
# ------------------------------------------------ hair as the rig draws it (brows and lashes painted out)
z=np.load(WORK+'hairF0.npz'); s=(slice(C.b[1]*4,C.b[3]*4),slice((C.b[0]-460)*4,(C.b[2]-460)*4)); ha=cv2.resize(z['a'][s],(C.W,C.H),interpolation=cv2.INTER_LINEAR); hr=cv2.resize(z['rgb'][s],(C.W,C.H),interpolation=cv2.INTER_LINEAR).astype(np.float32)
# ------------------------------------------------ skin
face=C.poly(JAW+SKULL); ear=np.maximum(C.poly(EAR),C.poly(LOBE)); feat=np.zeros((C.H,C.W),bool); eyes=feat.copy()
for e in EYE.values(): eyes|=dil(C.poly(e['lash']),.8)|dil(C.poly(e['white']),.8); feat|=dil(C.poly(e['lash']),1.6)|dil(C.poly(e['white']),2.6)|dil(st(e['lid'],1.6),1.0)|dil(np.maximum.reduce([st(p,1.6) for p in e['fold']]),1.3)
for p in BROW.values(): feat|=dil(st(p,2.2),1.5)
feat|=dil(C.poly(MOUTH),1.5); hair=dil(ha>.03,2.2); known=(face>.99)&~feat&~hair&(yy>126); inner=known&ero(face,2.6)
lum=im.mean(-1); inner&=lum>cv2.GaussianBlur(fill(im,inner),(0,0),2).mean(-1)-26          # stray thin hairs and dots stay out of the filled part
base=fill(im,inner); wk=cv2.GaussianBlur(inner.astype(np.float32),(0,0),2.4*K)[...,None]; low=cv2.GaussianBlur(base*inner[...,None],(0,0),2.4*K)/np.maximum(wk,1e-3); low=np.where(wk>.02,low,base)   # near the hair only the soft shade, no sharp edges that would stay behind when the hair moves
far=np.clip((ndi.distance_transform_edt(~dil(ha>.03,1.0))/K-5)/4,0,1)[...,None]; S=np.where(known[...,None],im*far+low*(1-far),base); soft=cv2.GaussianBlur((known&(~dil((~known)&(face>.5),.6))).astype(np.float32),(0,0),2.5)[...,None]; S=base*(1-soft)+S*soft
# forehead: clean smooth skin; what is darker in the picture is the shade of the fringe and becomes a layer that moves with the hair
dh=ndi.distance_transform_edt(~dil(ha>.03,.6))/K; cl=known&(dh>2.6)&(im[:,:,0]>250)&(im[:,:,1]>226)&(im[:,:,2]>213)&(yy<246); cl=cv2.erode(cl.astype(np.uint8),el(.5))>0; up=cl|(inner&(yy>=238)); CLN=fill(S,up); CLN=cv2.GaussianBlur(CLN,(0,0),5*K); wu=np.clip((240-yy)/12,0,1); wu=(wu*wu*(3-2*wu))[...,None]; S0=S.copy(); S=S*(1-wu)+CLN*wu
vis=((face>.02)&~hair&~feat&(yy>262)); rim=vis&~ero(face,3.0); S=np.where(rim[...,None],np.where(ero(face,.55)[...,None],im,near(im,ero(face,.55)&vis)),S)      # jaw line, its outer rim cleaned from hair and neck
ek=(ha<.03)&(ear>.5); ec=ek&ero(ear,.5)&~dil(ha>.03,1.0); en=near(im,ec); eb=cv2.GaussianBlur(en,(0,0),2.2*K); far_=np.clip(ndi.distance_transform_edt(~ec)/K/2.5,0,1)[...,None]; S=np.where(((ear>.5)&~(face>.5))[...,None],en*(1-far_)+eb*far_,S); FA=np.maximum(face,ear)
zone=dil(ear,1.2)&(yy>250); S=np.where(zone[...,None],cv2.medianBlur(S.clip(0,255).astype(np.uint8),9).astype(np.float32),S)
lb=C.poly(LOBE)*(face<.5); S=np.where((lb>.02)[...,None],np.array([249,208,194],np.float32),S); ln=C.strand([(745.2,279.8,.9),(746.8,280.9,1.5),(750,281.1,1.5),(754,279.8,1.4),(757.8,276,1.3),(759.6,268,1.1)])*(face<.6); S=S*(1-ln[...,None])+np.array([92,50,46],np.float32)*ln[...,None]; FA=np.maximum(FA*(1-(C.poly(LOBE)>.5)*(face<.02)*0),ln)
# the dark outline of the fringe against the skin belongs to the hair
B0=over(S,hr,ha); SHD=np.zeros_like(im)+np.array([232,160,140],np.float32); tip=C.poly([(728,276),(736,274.5),(744,268),(748,258),(744,256),(738,264),(730,270)]); hs=np.clip(cv2.GaussianBlur(dil(tip,.6).astype(np.float32),(0,0),K)*1.2,0,1); sw=np.maximum(np.clip((238-yy)/8,0,1),hs)*np.clip(1.6-dh/9,0,1)*(face>.5)*(~eyes); sw=sw*(1-cv2.GaussianBlur(C.poly([(632,222),(662,227),(690,221),(692,231),(668,238),(640,240)]),(0,0),4)); sh=np.clip(matte(S,SHD),0,1)*cv2.GaussianBlur(sw.astype(np.float32),(0,0),3); sh=np.where(ha>.5,0,sh); sh=np.where((dil(ha>.03,1.6)|feat),0,sh); ks=(~dil(ha>.03,1.6))&~feat; sh=np.where(ks,sh,fill(np.repeat((sh*ks)[...,None],3,2).astype(np.float32),ks&(face>.5))[:,:,0]); sh=cv2.GaussianBlur(sh.astype(np.float32),(0,0),.5*K)*np.clip(1.4-ndi.distance_transform_edt(~ks)/K/6,0,1); sh[sh<.02]=0
B0=over(over(S,SHD,sh),hr,ha); LINE=np.zeros_like(im)+np.array([104,76,62],np.float32); hb=(dil(ha>.3,3.0)|(C.poly([(632,222),(662,227),(690,221),(692,231),(668,238),(640,240)])>.5))&(FA>.5)&~eyes; hx=np.clip(matte(B0,LINE),0,1)*np.clip(cv2.GaussianBlur(hb.astype(np.float32),(0,0),2)*1.2-.1,0,1); hx[hx<.05]=0
for p in BROW.values(): hx=np.where(dil(st(p,2.4),.6)&(ha>.6),0,hx)
B0=over(B0,LINE,hx); ha2=1-(1-ha)*(1-hx); hr2=(hr*(ha*(1-hx))[...,None]+LINE*hx[...,None])/np.maximum(ha2,1e-3)[...,None]
out={}
# ------------------------------------------------ brows, over the hair
for s_,p in BROW.items():
    R=cv2.GaussianBlur(dil(st(p,2.4),1.0).astype(np.float32),(0,0),3); F=np.zeros_like(im)+np.array([112,82,68],np.float32); a=np.clip(matte(B0,F),0,1); ok=(~dil(hx>.12,.5))&(B0.mean(-1)>150); g=cv2.GaussianBlur((a*ok).astype(np.float32),(0,0),1.6*K)/np.maximum(cv2.GaussianBlur(ok.astype(np.float32),(0,0),1.6*K),.05); core_=cv2.GaussianBlur((st(p,1.3)>.5).astype(np.float32),(0,0),2); a=np.maximum(np.where(ok,a,0),np.where(ok,0,1)*np.clip(g*2.6,0,.75)*core_)*R; a=cv2.GaussianBlur(a.astype(np.float32),(0,0),1.5); a[a<.03]=0; out['brow'+s_]=(F,a)   # one unbroken line, also where a dark strand crosses it
B1=over(over(B0,*out['browL']),*out['browR'])
# ------------------------------------------------ eyes
for s_,e in EYE.items():
    O=C.poly(e['white']); L=C.poly(e['lash']); cx,cy=e['c']; rx,ry=e['r']; t=math.radians(e['tilt']); dx,dy=math.sin(-t),math.cos(t); X,Y=xx-cx,yy-cy; v=(X*dx+Y*dy)/ry; h=(X*dy-Y*dx)/rx; d=np.sqrt(h*h+v*v)
    I=np.clip((1-d)*rx*K/1.4+.5,0,1); lash=dil(L,.7); lidl=dil(st(e['lid'],1.4),.7)
    # white of the eye: picture where it shows, continued under iris and lashes; towards the nose it fades into the skin
    nose=1. if s_=='L' else -1.; un=(xx-cx)*nose; wc=np.array([253,250,251],np.float32); wv=ero(O,.8)&(d>1.10)&~dil(L,.9)&~lidl; W=fill(im,wv&(un<4)); kn=np.clip((un+7)/9,0,1)[...,None]; W=W*(1-kn)+wc*kn; sm_=cv2.GaussianBlur(wv.astype(np.float32),(0,0),1)[...,None]; W=np.where(sm_>.9,np.maximum(im,W*(un>6)[...,None]),W); W=cv2.GaussianBlur(W,(0,0),1.5)
    band=dil(O,3.0)&~ero(O,1.6)&~lash&(d>1.05)&~lidl; m=np.clip(matte(S,W),0,1); wa=np.where(band,m*np.clip(cv2.GaussianBlur(dil(O,2.2).astype(np.float32),(0,0),4)*1.3-.15,0,1),O); wa=cv2.GaussianBlur(wa.astype(np.float32),(0,0),1.4); wa=np.where(dil(L,.2)&dil(O,2.0)&(v<.2),1,wa); wa=np.clip(wa,0,1)
    # where the iris hides it at rest, the eyeball right under the upper lash lies in the lash's shade: no white sliver when the iris moves
    dl=ndi.distance_transform_edt(L<.5)/K; ks=np.clip(1-(dl-.9)/1.5,0,1)*np.clip((.985-d)/.03,0,1)*(v<-.2); ks=cv2.GaussianBlur(ks.astype(np.float32),(0,0),1.0)[...,None]*(d<.99)[...,None]; W=W*(1-ks)+np.array([58,44,58],np.float32)*ks
    kr=cv2.GaussianBlur(((d>.95)&(d<1.12)&(dl<1.8)&(v<-.1)&(im.mean(-1)<165)).astype(np.float32),(0,0),1.0)[...,None]; W=W*(1-kr)+np.minimum(im,np.array([92,74,96],np.float32))*kr   # its dark rim too, where it meets the lash
    # iris: picture inside the visible ellipse; the hidden rest is the mirror image (below) or deep navy (above) with the dark ring
    iv=(d<.985)&ero(O,.55)&~dil(L,.9)&~dil(st(e['lid'],1.0),.7); lim=.60 if s_=='L' else .66; v2=np.clip(2*lim-v,-1,1); PX=cx+(h*rx*.98)*dy+(v2*ry)*dx; PY=cy-(h*rx*.98)*dx+(v2*ry)*dy
    mir=cv2.remap(im,((PX-C.b[0])*K-.5).astype(np.float32),((PY-C.b[1])*K-.5).astype(np.float32),cv2.INTER_LINEAR); ring=np.clip((d-.88)/.05,0,1)[...,None]; mir=mir*(1-ring)+np.array([38,40,84],np.float32)*ring
    hid=np.where((v<0)[...,None],np.array([33,30,56],np.float32),mir); di=np.clip(ndi.distance_transform_edt(~iv)/K/3-.35,0,1)[...,None]; hid=cv2.GaussianBlur(near(im,iv),(0,0),2)*(1-di)+hid*di; wI=cv2.GaussianBlur(iv.astype(np.float32),(0,0),1.5)[...,None]; wI=np.clip(wI*2-1,0,1); ir=im*wI+hid*(1-wI)
    rim=(d>.94)&(d<1.12)&ero(O,.8)&~dil(L,1.0)&~lidl; F=near(ir,(d<.94)&iv); ia=np.where(rim,np.clip(matte(W,F),0,1),I); ia=cv2.GaussianBlur(ia.astype(np.float32),(0,0),1.0)*(d<1.14); ir=np.where((d>.94)[...,None],F,ir)
    B2=over(over(B1,W,wa),ir,ia*np.clip(wa*1.0,0,1))
    # lashes and the line of the lower lid
    fold=np.maximum.reduce([st(p,1.8) for p in e['fold']]); rf=dil(fold,1.0)&~dil(L,.5); FF=np.zeros_like(im)+np.array([198,120,102],np.float32); fa=np.clip(matte(B2,FF),0,1)*np.clip(cv2.GaussianBlur(rf.astype(np.float32),(0,0),3)*1.4,0,1); fa[fa<.03]=0; B3=over(B2,FF,fa)
    core=ero(L,.9); core|=ero(L,.45)&(im.mean(-1)<150); rl=dil(L,1.7)&~(dil(fold,.3)&~dil(L,.3)); F=near(im,core); la=np.where(core,1,np.clip(matte(B3,F),0,1))*np.clip(cv2.GaussianBlur(rl.astype(np.float32),(0,0),2.5)*1.3,0,1); lc=np.where(core[...,None],im,F)
    rd=dil(st(e['lid'],1.2),.8)&~dil(L,.4); mk=dil(np.maximum.reduce([st(p,1.4) for p in e['mark']]),1.0); G=np.where(mk[...,None],np.array([214,120,104],np.float32),np.array([128,66,70],np.float32)); rd=rd|mk; ld=np.clip(matte(B3,G),0,1)*cv2.GaussianBlur(rd.astype(np.float32),(0,0),2); use=ld>la; lc=np.where(use[...,None],G,lc); la=np.maximum(la,ld); la[la<.03]=0
    # the iris may slide a little over the soft inner corner, never over the lid lines
    grow=dil(O,1.3)&(un>9)&~dil(L,.2)&(yy<cy+15); out['eyeMask'+s_]=(np.zeros_like(im)+255,cv2.GaussianBlur(((O>.5)|grow|(dil(L,.1)&dil(O,1.5)&(v<0))).astype(np.float32),(0,0),2))
    out['eyeWhite'+s_]=(W,wa); out['iris'+s_]=(ir,ia); out['eyeFold'+s_]=(FF,fa); out['eyeLash'+s_]=(lc,la); B1=over(B3,lc,la)
# ------------------------------------------------ mouth
M=C.poly(MOUTH); core=ero(M,1.0); F=near(im,core); rm=cv2.GaussianBlur(dil(M,1.4).astype(np.float32),(0,0),2); ma=np.where(ero(M,1.2),1,np.clip(matte(S,F),0,1))*np.clip(rm*1.4,0,1); ma[ma<.04]=0; mc=np.where(ero(M,.5)[...,None],im,F); out['mouthRef']=(mc,ma); B1=over(B1,mc,ma)
np.savez_compressed(WORK+'face.npz',b=np.array(C.b),K=K,hr=hr2.clip(0,255).astype(np.uint8),ha=ha2.astype(np.float32),sh=sh.astype(np.float32),S=S.clip(0,255).astype(np.uint8),FA=FA.astype(np.float32),**{k+'_c':c.clip(0,255).astype(np.uint8) for k,(c,a) in out.items()},**{k+'_a':a.astype(np.float32) for k,(c,a) in out.items()})
if len(sys.argv)>1:   # check picture: skin alone, everything put back, design, difference
    from PIL import Image
    d=np.abs(B1-im).max(-1)*(np.maximum(FA,ha)>.5); G=np.vstack([np.hstack([S*FA[...,None]+90*(1-FA[...,None]),B1]),np.hstack([im,np.repeat((255-np.clip(d*2.2,0,255))[...,None],3,2)])]); I_=Image.fromarray(G.clip(0,255).astype(np.uint8)); I_.resize((I_.width//2,I_.height//2),Image.LANCZOS).save(sys.argv[1]); print(I_.size)
