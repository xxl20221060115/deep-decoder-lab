"""Build all web assets, independent CSV logs and paired comparisons from saved fits."""
from pathlib import Path
import json,csv
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from skimage.metrics import structural_similarity

ROOT=Path(__file__).resolve().parent.parent
A=ROOT/'assets'
A.mkdir(exist_ok=True)
data={}
validation={}
log=[]
def save(a,name):
    im=Image.fromarray(a if a.dtype==np.uint8 else np.round(np.clip(a,0,1)*255).astype('uint8'))
    im.save(A/(name+'.png'),optimize=True)
def table(name,cols,rows):
    with (A/(name+'.csv')).open('w',newline='',encoding='utf8') as f:
        w=csv.writer(f)
        w.writerow(cols.split())
        w.writerows(rows)
def db(a,b):
    return float(-10*np.log10(np.mean((a-b)**2)))
for f in sorted((ROOT/'research/results').glob('*.npz')):
    n,k,s,r,mode,size=f.stem.split('_')
    k,s,r,size=map(int,(k,s,r,size))
    with np.load(f) as z:
        stat=z['stats']
        if mode=='validation':
            validation[f.stem]=stat
            continue
        x,y,frames=z['x'],z['y'],z['frames']
        for t,p,l in stat: log.append([f.stem,int(t),p,l])
        if size>128:
            save(y,'noise'+str(size))
            save(frames[-1],'out'+str(size))
            save(x,'clean'+str(size))
            print('hero',size,stat[-1],db(x,y))
            continue
        d=dict(n=n,k=k,s=s,r=r,mode=mode,p=stat[:,1].round(5).tolist(),loss=stat[:,2].round(8).tolist())
        data[f.stem]=d
        save(x,n)
        if mode=='denoise':
            d['raw']=db(x,y)
            d['blur']=db(x,gaussian_filter(y,(1,1,0),mode='reflect').clip(0,1))
            d['ssim']=float(structural_similarity(x,frames[-1]/255,data_range=1,channel_axis=2))
            save(y,f'{n}_{s}_{r}')
            Image.fromarray(np.vstack(frames)).save(A/(f.stem+'.webp'),lossless=True,method=2)
        else:
            save(y,f.stem+'_in')
            save(frames[-1],f.stem)
            d['missing']=float(1-z['mask'].mean())
assert len(validation)==108 and len(data)==124
steps=stat[:,0].astype(int).tolist()
table('history','run step psnr_db observed_mse',log)
table('validation','run step heldout_mse observed_mse',([key,int(t),v,l] for key,a in validation.items() for t,v,l in a))
runs=[d for d in data.values() if d['mode']=='denoise']
def group(s,k):
    return [d for d in runs if d['s']==s and d['k']==k]
def mean(g,f):
    return float(np.mean([f(d) for d in g]))
pairs=[]
for s in [15,50,85]:
    for k in [16,32,64]:
        g=group(s,k)
        print(s,k,*[round(mean(g,fn),4) for fn in (lambda d:d['raw'],lambda d:d['blur'],lambda d:d['p'][-1],lambda d:d['ssim'])])
    for d in group(s,32):
        n,r=d['n'],d['r']
        vals=[validation[f'{n}_{k}_{s}_{r}_validation_128'][:,1] for k in [16,32,64]]
        i,j=np.unravel_index(np.argmin(vals),np.shape(vals))
        k=[16,32,64][i]
        pred=data[f'{n}_{k}_{s}_{r}_denoise_128']['p'][j]
        oracle=max(max(data[f'{n}_{w}_{s}_{r}_denoise_128']['p']) for w in [16,32,64])
        pairs.append([n,s,r,k,steps[j],pred,d['p'][-1],oracle])
    sub=np.array([a[3:] for a in pairs if a[1]==s])
    print('selected, fixed, oracle',sub.mean(0),'wins',sum(sub[:,2]>sub[:,3]))
table('selection','image sigma seed k step selected_db fixed32_db oracle_db',pairs)
table('scores','image sigma seed k input_db gaussian_db output_db ssim_u8',([d['n'],d['s'],d['r'],d['k'],d['raw'],d['blur'],d['p'][-1],d['ssim']] for d in runs))
for mode in ['quarter','hole','dots','nearest']:
    print(mode,mean([d for d in data.values() if d['mode']==mode],lambda d:d['p'][-1]))
print('matched',mean([d for d in group(50,32) if d['r']==17],lambda d:d['p'][-1]))
from pack_frames import pack
pack()
(A/'data.js').write_text('const DB='+json.dumps(dict(steps=steps,runs=data,pairs=pairs),separators=(',',':'))+';',encoding='utf8')
