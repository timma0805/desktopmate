# Rebuilds Mikan's derived layers from the raw ones. Run from the project folder.
from PIL import Image, ImageDraw
import numpy as np, cv2
D='characters/mikan/parts/'
def load(n): return np.array(Image.open(D+n+'.png').convert('RGBA'))
def save(n,a): Image.fromarray(a.astype('uint8')).save(D+n+'.png')
PAD=96  # moves the eye opening to the middle of the picture
w=load('eyeWhite'); m=(w[:,:,3]>128).astype(np.uint8); k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(25,25)); m=cv2.morphologyEx(cv2.morphologyEx(m,cv2.MORPH_CLOSE,k),cv2.MORPH_OPEN,k)
core=cv2.erode(m,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(17,17))); rgb=cv2.inpaint(w[:,:,:3].copy(),((core==0)&(cv2.dilate(m,k)>0)).astype(np.uint8),5,cv2.INPAINT_TELEA)
al=cv2.GaussianBlur(m.astype(np.float32),(5,5),1)*255; w=np.dstack([rgb,al]); save('eyeWhiteFit',np.pad(w,((0,0),(PAD,0),(0,0))))
l=load('eyeLash'); save('eyeLashFit',np.pad(l,((0,0),(PAD,0),(0,0))))
r=Image.open(D+'ribbon.png').convert('RGBA'); S=4; cut=Image.new('L',(r.width*S,r.height*S),255); f=S/2
ImageDraw.Draw(cut).polygon([(int(x*f),int(y*f)) for x,y in ((404,203),(415,187),(460,208),(515,229),(580,245),(640,252),(720,256),(720,800),(404,800))],fill=0)
a=np.array(r).astype(float); a[:,:,3]*=np.array(cut.resize(r.size,Image.LANCZOS))/255; save('ribbonSide',a)
for n,q in (('hand',.05),('handOpen',.09),('handFist',.09),('handPoint',.09),('handPeace',.09),('handHold',.09)):
    a=load(n).astype(float); h=int(a.shape[0]*q); t=np.clip((np.arange(a.shape[0])-1)/h,0,1); a[:,:,3]*=(t*t*(3-2*t))[:,None]; save(n+'Soft',a)
a=load('arm'); c=np.median(a[200:240,50:80,:3].reshape(-1,3),0); row=a[260]; e=[i for i in range(110) if row[i,3]>200][:5]; ln=np.median(a[180:300][(a[180:300,:,3]>200)&(a[180:300,:,:3].sum(-1)<520)][:,:3],0); print('skin',c,'line',ln)
im=Image.new('RGBA',(512,512),tuple(int(v) for v in ln)+(0,)); d=ImageDraw.Draw(im); d.ellipse((4,4,507,507),fill=tuple(int(v) for v in ln)+(255,)); d.ellipse((24,24,487,487),fill=tuple(int(v) for v in c)+(255,)); im.resize((128,128),Image.LANCZOS).save(D+'elbow.png')
im=Image.new('RGBA',(1024,560),(255,150,138,0)); d=ImageDraw.Draw(im); d.ellipse((20,20,1003,539),fill=(255,158,146,150)) # flat cel blush with three short strokes
for x in (330,510,690): d.line((x+40,190,x-40,370),fill=(226,96,88,255),width=34)
im.resize((256,140),Image.LANCZOS).save(D+'blush.png')
