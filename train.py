"""Independent single-image fits. Run from any working directory."""
import argparse, csv, time, os
from pathlib import Path
import numpy as np
import torch
from torch import nn
from PIL import Image, ImageOps

BASE = Path(__file__).resolve().parent
OUT = BASE/'results'
OUT.mkdir(exist_ok=True)
IMAGES = ['astronaut','chelsea','camera','coffee']
STEPS = [0,1,2,4,8,12,16,24,32,48,64,80,100,125,150,200,250,300,400,500,600,700,800,900,1000,1100,1200]
SEEDS = [17,41,83]
DEVICE = 'cuda' if torch.cuda.is_available() else 'cpu'

def decoder(k, mode):
    layers = []
    for i in range(6):
        layers.append(nn.Conv2d(k,k,1,bias=False))
        if i < 5:
            layers.append(nn.Upsample(scale_factor=2,mode=mode,
                         align_corners=False if mode=='bilinear' else None))
        layers.extend([nn.ReLU(),nn.BatchNorm2d(k,track_running_stats=False)])
    layers.extend([nn.Conv2d(k,3,1,bias=False),nn.Sigmoid()])
    model = nn.Sequential(*layers)
    assert sum(p.numel() for p in model.parameters()) == 6*k*k+15*k
    return model

def sample(name,size,sigma,seed,task):
    im = Image.open(BASE/'input'/(name+'.png')).convert('RGB')
    x = np.array(ImageOps.fit(im,(size,size),Image.Resampling.LANCZOS),dtype=np.float32)/255
    rng = np.random.default_rng(seed)
    mask = np.ones((size,size,1),np.float32)
    y = x + rng.standard_normal(x.shape).astype('f')*(sigma/255)
    if task=='dots':
        mask = (rng.random(mask.shape)>.5).astype('f')
    if task=='hole':
        mask[size//4:3*size//4,size//4:3*size//4]=0
    if task in ('quarter','validation'):
        count = size*size//(4 if task=='quarter' else 10)
        mask.reshape(-1)[np.random.default_rng(seed+1000).choice(size*size,count,replace=False)]=0
    return x,y if task=='validation' else y*mask,mask

def fit(name,k,sigma,seed,task='denoise',size=128):
    key = f'{name}_{k}_{sigma}_{seed}_{task}_{size}'
    path = OUT/(key+'.npz')
    if path.exists(): return
    start = time.time()
    x,y,m = sample(name,size,sigma,seed,task)
    tensor = lambda a: torch.tensor(a.transpose(2,0,1)[None],device=DEVICE)
    clean,obs,mask = map(tensor,(x,y,m))
    torch.manual_seed(seed)
    z = torch.rand(1,k,size//32,size//32,device=DEVICE)
    model = decoder(k,'nearest' if task=='nearest' else 'bilinear').to(DEVICE)
    gpu = DEVICE=='cuda'
    opt = torch.optim.Adam(model.parameters(),lr=.01,capturable=gpu,fused=gpu)
    def step():
        opt.zero_grad(set_to_none=True)
        loss = ((model(z)-obs).square()*mask).sum()/(3*mask.sum())
        loss.backward()
        opt.step()
    frames,stats = [],[]
    @torch.no_grad()
    def record(t):
        p = model(z)
        err = (p-clean).square()
        region = 1-mask if task in ('dots','hole','quarter') else torch.ones_like(mask)
        psnr = -10*torch.log10((err*region).sum()/(3*region.sum()))
        loss = ((p-obs).square()*mask).sum()/(3*mask.sum())
        assert torch.isfinite(psnr)
        if task=='validation':
            val=((p-obs).square()*(1-mask)).sum()/(3*(1-mask).sum())
            stats.append((t,val.item(),loss.item()))
            return
        stats.append((t,psnr.item(),loss.item()))
        frames.append(p[0].permute(1,2,0).mul(255).round().byte().cpu().numpy())
    record(0)
    for t in range(1,STEPS[-1]+1):
        if gpu and t==6:
            graph = torch.cuda.CUDAGraph()
            with torch.cuda.graph(graph):
                step()
        if gpu and t>=6:
            graph.replay()
        else:
            step()
        if t in STEPS: record(t)
    tmp = path.with_suffix('.tmp')
    with tmp.open('wb') as f:
        if task=='validation':
            np.savez_compressed(f,stats=np.array(stats))
        else:
            np.savez_compressed(f,stats=np.array(stats),frames=np.array(frames),x=x,y=y,mask=m)
    os.replace(tmp,path)
    print(key,round(time.time()-start,2),'s',stats[-1][1],'MSE' if task=='validation' else 'dB',flush=True)

def jobs():
    for seed in SEEDS:
        for name in IMAGES:
            for std in [50,15,85]:
                for width in [32,64,16]:
                    yield name,width,std,seed
    for name in IMAGES:
        for task in ['dots','hole','nearest']:
            yield name,32,50 if task=='nearest' else 0,17,task
    yield 'astronaut',64,50,17,'denoise',256
    for name in IMAGES:
        yield name,32,0,17,'quarter'
    yield 'astronaut',64,50,17,'denoise',512
    for seed in SEEDS:
        for name in IMAGES:
            for std in [15,50,85]:
                for width in [16,32,64]:
                    yield name,width,std,seed,'validation'

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--one',action='store_true')
    args=parser.parse_args()
    print(torch.__version__,DEVICE,flush=True)
    def run():
        for j in jobs():
            fit(*j)
            if args.one: break
    if DEVICE=='cuda':
        with torch.cuda.stream(torch.cuda.Stream()): run()
    else: run()
