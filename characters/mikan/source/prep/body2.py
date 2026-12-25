import os; HERE=os.path.dirname(os.path.abspath(__file__)).replace(chr(92),'/')+'/'; WORK=HERE+'work/'; os.makedirs(WORK,exist_ok=True)
exec(open(HERE+'body1.py',encoding='utf8').read().split("if __name__=='__main__':")[0])
P={}
def flatfill(rgb,a,mask,rad=7):   # inpaint inside an rgb crop
    return np.where(mask[...,None],cv2.inpaint(rgb.clip(0,255).astype(np.uint8),mask.astype(np.uint8),rad,cv2.INPAINT_TELEA).astype(np.float32),rgb)
# ------------------------------------------------ apron without its brown bow; bow and its two tails on their own
box=(500,655,862,950); ab=L('abow'); 
br=cv2.GaussianBlur(F,(0,0),.8).mean(-1)<158; bz=b(pm([(725,674),(762,676),(801,673),(803.4,704),(797,709),(814.6,790),(811,800),(797,800),(773,728),(774,790),(757,792),(757,712),(740,709),(726.6,706)],False)); ab=(ab|br)&bz; ab=cv2.morphologyEx(ab.astype(np.uint8),cv2.MORPH_OPEN,el(.8))>0
ap=(L('apron')|(ab&b(pm([(735,690),(830,690),(830,810),(735,810)],False))))&~L('waist')&b(pm([(500,684),(556,684),(578,694),(779,696.6),(804,700),(812,698),(862,700),(862,950),(500,950)],False))
rgb,a=cut(ap,box,grow=0.9); m=sub(dil(ab,1.6),box)&(a>0); rgb=flatfill(rgb,a,m,9)
P['apron']=(box,rgb,a)
box=(718,664,820,806); rgb,a=cut(ab,box,grow=0.5); P['abowAll']=(box,rgb,a)
# ------------------------------------------------ skirt as far as it shows
box=(415,690,930,1032); rgb,a=cut(L('skirt'),box,grow=0.8); P['skirtRef']=(box,rgb,a)
if __name__=='__main__':
    ims=[]
    for n in P:
        bx,rgb,a=P[n]; show(WORK+f'b_{n}.png',rgb,a); ims.append(Image.open(WORK+f'b_{n}.png'))
    O=Image.new('RGB',(max(i.width for i in ims),sum(i.height for i in ims))); y=0
    for i in ims: O.paste(i,(0,y)); y+=i.height
    O.save(WORK+'v2.png'); pickle.dump(P,open(WORK+'P2.pkl','wb')); print(O.size)
