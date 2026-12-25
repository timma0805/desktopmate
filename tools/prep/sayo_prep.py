import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
SP=sys.argv[1]; P='characters/sayo/parts/'
def poly(size,pts,blur=0.7):
    s=3; m=Image.new('L',(size[0]*s,size[1]*s),0); ImageDraw.Draw(m).polygon([(x*s,y*s) for x,y in pts],fill=255)
    return np.asarray(m.resize(size,Image.LANCZOS).filter(ImageFilter.GaussianBlur(blur))).astype(float)/255
# --- cardigan: front panels = everything outside the opening. The dark edge line is searched near a hand-drawn guess.
c=Image.open(P+'cardigan.png').convert('RGBA'); a=np.asarray(c).astype(float); lum=a[...,:3].mean(2); lum=np.asarray(Image.fromarray(lum.astype('uint8')).filter(ImageFilter.GaussianBlur(1.2))).astype(float)
gl=[(0,222),(30,216),(100,206),(200,196),(300,197),(400,188),(500,183),(628,177)]; gr=[(0,338),(30,346),(130,362),(300,370),(400,375),(500,384),(628,391)]
def edge(g,inner):
    ys=np.arange(629); x0=np.interp(ys,[p[0] for p in g],[p[1] for p in g]); out=[]
    for y in ys:
        xs=np.arange(int(x0[y])-9,int(x0[y])+10); s=lum[y,xs]+0.9*np.abs(xs-x0[y]); out.append(xs[np.argmin(s)])
    out=np.array(out,float); w=np.ones(len(ys))
    for _ in range(12): o=np.polyval(np.polyfit(ys/629,out,5,w=w),ys/629); w=1/(1+((out-o)/1.0)**2)
    return o+inner
L=edge(gl,1.0); R=edge(gr,-1.0)
L=np.where(np.arange(629)>588,L-4,L); R=np.where(np.arange(629)>588,R+4,R)
m=poly(c.size,[(L[y],y-3) for y in range(0,629,4)]+[(L[-1],640),(R[-1],640)]+[(R[y],y-3) for y in range(628,-1,-4)]+[(R[0],-9),(L[0],-9)])
f=a.copy(); f[...,3]*=1-m; Image.fromarray(f.clip(0,255).astype('uint8')).save(P+'cardiganFront.png')
# --- torso: front ruffle of the collar without the back ruffle, so the neck can stand between them
t=Image.open(P+'torso.png').convert('RGBA'); a=np.asarray(t).astype(float)
z=[(118,-20),(118,88),(130,133),(195,148),(206,178),(260,183),(280,198),(340,188),(378,232),(430,228),(484,232),(488,200),(520,190),(560,184),(590,190),(600,170),(650,163),(664,143),(716,128),(738,90),(738,-20)]
m=poly(t.size,[(90+x/5,y/5) for x,y in z],0.5); f=a.copy(); f[...,3]*=1-m; Image.fromarray(f.clip(0,255).astype('uint8')).save(P+'torsoFront.png')
# --- front hair: no ear skin, no pink on the tips
h=np.asarray(Image.open(P+'hairF.png').convert('RGBA')).astype(float); r,g,b,al=[h[...,i] for i in range(4)]
lum=(r+g+b)/3; skin=np.clip((r-168)/22,0,1)*np.clip((r-b-4)/10,0,1)
H,W=al.shape; yy,xx=np.mgrid[0:H,0:W]; side=((xx<100)|(xx>W-85))&(yy>360)&(yy<490)
sk=Image.fromarray((np.where(side,skin,skin*0.0)*255).astype('uint8')).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(0.8)); al=al*(1-np.asarray(sk)/255.)
w=np.clip((r/np.maximum(b,1)-0.76)/0.28,0,1); L2=lum*(1-w*0.32); tgt=np.stack([L2*0.86,L2*0.89,L2*1.27],2)
o=h.copy(); o[...,:3]=h[...,:3]*(1-w[...,None])+tgt*w[...,None]; o[...,3]=al; Image.fromarray(o.clip(0,255).astype('uint8')).save(P+'hairFront.png')
# --- neck: skin sampled from the face, chin shadow on top, soft side shading and thin outline
sk=np.asarray(Image.open(P+'head.png').convert('RGBA')).astype(float)[90:210,170:300,:3].mean((0,1)); W,H=140,160; yy,xx=np.mgrid[0:H,0:W]; u=np.abs(xx-(W-1)/2)/(W/2); v=yy/H
half=0.80+0.16*np.clip((v-0.62)/0.38,0,1)**2; k=np.clip(1-(v-0.56)/0.2,0,1); k=k*k*(3-2*k); sh=np.array([0.905,0.79,0.785]); e=np.clip((u/half-0.72)/0.28,0,1)**2
col=sk[None,None]*(1-(1-sh)*np.maximum(k,e*0.55)[...,None]); ln=np.clip((u-(half-0.035))/0.02,0,1)[...,None]; col=col*(1-ln)+np.array([150,98,100])*ln
al=np.clip((half-u)*W/2,0,1)*255; Image.fromarray(np.dstack([col,al]).clip(0,255).astype('uint8')).save(P+'neck.png')

# --- small effect pictures (soft shapes, no drawing in the canvas needed)
def save(n,rgb,al): H,W=al.shape; o=np.zeros((H,W,4)); o[...,:3]=rgb; o[...,3]=al*255; Image.fromarray(o.clip(0,255).astype('uint8')).save(P+n+'.png')
yy,xx=np.mgrid[0:128,0:128]; r=np.hypot(xx-63.5,yy-63.5)/63.5; s=lambda t:(lambda q:q*q*(3-2*q))(np.clip(t,0,1))
save('fxBlush',(238,120,128),s(1-r)*0.75); save('fxGlow',(255,240,196),s(1-r)**1.5); save('fxWhite',(255,255,255),np.ones((128,128)))
N=512; yy,xx=np.mgrid[0:N,0:N]; r5=np.hypot(xx-255.5,yy-255.5)/255.5; rg=np.random.RandomState(7)
neb=np.asarray(Image.fromarray((rg.rand(9,9)*255).astype('uint8')).resize((N,N),Image.BICUBIC)).astype(float)[...,None]/255; t=s(r5*1.05)[...,None]
col=np.array([20,24,66])*(1-t)+np.array([66,84,160])*t+neb*np.array([34,26,52])*(1-t*0.5); a5=s((1-r5)/0.42)*0.95
for _ in range(70):
    x,y=rg.uniform(60,452,2); q=rg.uniform(1.2,2.8); w5=np.exp(-((xx-x)**2+(yy-y)**2)/(2*q*q))[...,None]*rg.uniform(0.35,0.9); col=col*(1-w5)+np.array([236,240,255])*w5
save('fxSky',col,a5)
g=Image.open(P+'glasses.png'); W,H=g.size; m=Image.new('L',(W*2,H*2),0); d=ImageDraw.Draw(m)
for x0,x1 in [(37,255),(341,555)]: d.ellipse([x0*2,3*2,x1*2,(H-4)*2],fill=255)
save('fxLens',(214,232,255),np.asarray(m.resize((W,H),Image.LANCZOS))/255.)
yy,xx=np.mgrid[0:128,0:160]; q=(xx-80+(yy-64)*0.55); save('fxGlint',(255,255,255),np.maximum(s((17-np.abs(q+10))/7)*0.8,s((5-np.abs(q-20))/4)*0.6)*s((64-np.abs(yy-64))/6))
im=Image.new('RGB',(1500,720),(150,190,150)); x=5
for n in ['cardiganFront','neck','fxLens','fxGlint','fxSky']: p=Image.open(P+n+'.png'); im.paste(p,(x,5),p); x+=p.width+5
g=Image.open(P+'glasses.png');im.paste(g,(5+567+5+145,5),g); im.save(SP+'/sayo/z4.png')
