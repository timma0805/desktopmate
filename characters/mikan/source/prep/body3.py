import os; HERE=os.path.dirname(os.path.abspath(__file__)).replace(chr(92),'/')+'/'; WORK=HERE+'work/'; os.makedirs(WORK,exist_ok=True)
exec(open(HERE+'body.py',encoding='utf8').read())
def b(m): return m>0.5
def dil(m,r): return cv2.dilate(m.astype(np.uint8),el(r))>0
for n,box,l in (('sleeveL',(225,375,565,1010),['sleeveL']),('sleeveR',(800,465,1130,1010),['sleeveR']),('panelL',(385,375,590,1060),['panelL']),('panelR',(795,535,960,1060),['panelR']),('shoulder',(775,390,875,560),['shoulder']),
    ('handL',(168,935,300,1080),['handL']),('handR',(1055,935,1195,1080),['handR']),('legL',(470,960,665,1850),['thighL','sockL']),('legR',(700,960,910,1850),['thighR','sockR']),('shoeL',(478,1770,612,2015),['shoeL']),('shoeR',(782,1770,916,2015),['shoeR'])):
    rgb,a=cut(L(*l),box,grow=0.8); P[n]=(box,rgb,a)
import pickle
if __name__=='__main__':
    ims=[]
    for n in P:
        bx,rgb,a=P[n]; show(WORK+f'b_{n}.png',rgb,a); ims.append(Image.open(WORK+f'b_{n}.png'))
    pickle.dump(P,open(WORK+'P3.pkl','wb'))
    def sheet(names,out):
        I=[Image.open(WORK+f'b_{n}.png') for n in names]; O=Image.new('RGB',(sum(i.width for i in I),max(i.height for i in I))); x=0
        for i in I: O.paste(i,(x,0)); x+=i.width
        O.save(out); print(O.size)
    sheet(['sleeveL','sleeveR','panelL','panelR','shoulder'],WORK+'v1.png'); sheet(['legL','legR','shoeL','shoeR','handL','handR'],WORK+'v2.png')
