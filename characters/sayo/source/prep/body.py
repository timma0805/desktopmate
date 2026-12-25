"""Cardigan panels, front of the blouse and the small effect pictures. The large layers (cardigan, torso, skirt, sleeve, leg, boot, hands, book) are the supplied ones."""
import sys, numpy as np; sys.path.insert(0, __file__.replace(chr(92), '/').rsplit('/', 1)[0]); from common import HERE, OUT
from PIL import Image, ImageDraw, ImageFilter
ld=lambda n: Image.open(HERE+'../../parts/'+n+'.png').convert('RGBA'); A=lambda i: np.asarray(i).astype(float); P=OUT
def out(n,a): Image.fromarray(a.clip(0,255).astype('uint8')).save(P+n+'.png')
def poly(size,pts,blur=0.6,s=3):
    m=Image.new('L',(size[0]*s,size[1]*s),0); ImageDraw.Draw(m).polygon([(x*s,y*s) for x,y in pts],fill=255); return A(m.resize(size,Image.LANCZOS).filter(ImageFilter.GaussianBlur(blur)))/255
# cardigan front panels
c=ld('cardigan'); a=A(c); lum=A(Image.fromarray(a[...,:3].mean(2).astype('uint8')).filter(ImageFilter.GaussianBlur(0.8)))
gl=[(0,234),(8,232),(35,225),(100,216),(150,209),(200,202),(240,200),(300,203),(350,203),(400,200),(500,193),(577,185),(626,181)]; gr=[(0,347),(8,349),(35,354),(100,364),(150,372),(200,381),(240,383),(300,379),(350,381),(400,386),(500,396),(577,401),(626,404)]
def edge(g):
    ys=np.arange(627); x0=np.interp(ys,[p[0] for p in g],[p[1] for p in g]); o=[]
    for y in ys: xs=np.arange(int(round(x0[y]))-4,int(round(x0[y]))+5); o.append(xs[np.argmin(lum[y,xs]+1.5*np.abs(xs-x0[y]))])
    o=np.array(o,float); w=np.ones(627)
    for _ in range(12): f=np.polyval(np.polyfit(ys/627,o,8,w=w),ys/627); w=1/(1+(o-f)**2)
    return f
L=edge(gl)+1.2; R=edge(gr)-1.2; L[600:]-=1.5; R[600:]+=1.5
m=poly(c.size,[(L[y],y-3) for y in range(0,627,3)]+[(L[-1]-1,640),(R[-1]+1,640)]+[(R[y],y-3) for y in range(626,-1,-3)]+[(R[0],-9),(L[0],-9)])
f=a.copy(); f[...,3]*=1-m; out('cardiganFront',f); s=f.copy(); s[...,:3]=(128,124,178); out('fxCardShade',s)
# collar front
t=ld('torso'); a=A(t); z=[(150,-20),(150,99),(188,101),(268,106),(276,190),(343,187),(350,198),(385,203),(443,232),(432,243),(490,240),(548,249),(552,232),(605,206),(652,202),(640,188),(738,185),(721,108),(785,99),(830,99),(830,-20)]
m=poly(t.size,[(90+x/5,y/5) for x,y in z],0.4); f=a.copy(); f[...,3]*=1-m; out('torsoFront',f)
# flat effects
def big(n,S=4): return Image.new('RGBA',(n[0]*S,n[1]*S),(0,0,0,0))
im=big((128,80)); d=ImageDraw.Draw(im); d.ellipse((8,16,504,304),fill=(255,150,150,120)); 
for x in (170,256,342): d.line((x+26,100,x-26,220),fill=(226,84,96,230),width=15)
im.resize((128,80),Image.LANCZOS).save(P+'fxBlush.png')
im=big((128,128)); 
for rr,aa in ((250,46),(190,60),(120,90)): l=big((128,128)); ImageDraw.Draw(l).ellipse((256-rr,256-rr,256+rr,256+rr),fill=(255,240,180,aa)); im.alpha_composite(l)
im.resize((128,128),Image.LANCZOS).save(P+'fxGlow.png')
rg=np.random.RandomState(7); S=1024; im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im); d.ellipse((6,6,S-6,S-6),fill=(150,178,250,255)); d.ellipse((26,26,S-26,S-26),fill=(38,52,122,255)); clip=Image.new('L',(S,S),0); ImageDraw.Draw(clip).ellipse((26,26,S-26,S-26),fill=255)
l=Image.new('RGBA',(S,S),(0,0,0,0)); q=ImageDraw.Draw(l); q.ellipse((-160,430,760,1500),fill=(52,72,158,255)); q.ellipse((330,560,1300,1500),fill=(66,92,186,255)); q.ellipse((-300,-420,900,220),fill=(28,38,98,255)); im=Image.composite(Image.alpha_composite(im,l),im,clip); d=ImageDraw.Draw(im)
for _ in range(46):
    x,y=rg.uniform(110,914,2); q=rg.uniform(3,8)
    if (x-512)**2+(y-512)**2<440**2: d.ellipse((x-q,y-q,x+q,y+q),fill=(236,242,255,235))
im.resize((512,512),Image.LANCZOS).save(P+'fxSky.png')
# light on the lenses and the white flash
def save(n,rgb,al): H,W=al.shape; o=np.zeros((H,W,4)); o[...,:3]=rgb; o[...,3]=al*255; Image.fromarray(o.clip(0,255).astype('uint8')).save(P+n+'.png')
s=lambda t:(lambda q:q*q*(3-2*q))(np.clip(t,0,1))
save('fxWhite',(255,255,255),np.ones((128,128)))
yy,xx=np.mgrid[0:128,0:160]; q=(xx-80+(yy-64)*0.55); save('fxGlint',(255,255,255),np.maximum(s((17-np.abs(q+10))/7)*0.8,s((5-np.abs(q-20))/4)*0.6)*s((64-np.abs(yy-64))/6))
