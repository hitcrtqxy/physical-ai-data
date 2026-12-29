"""Two clocking rules for supervised examples in PushT. Offline, CPU-only.
Reproduce with CPython 3.12 and requirements.txt. Put pusht.zip in the working
directory or allow a download from the Diffusion Policy project. Run:
    python experiment.py
Outputs per-episode results.csv, training counts and simulator rollouts.
No camera recordings, pre-trained weights or robot hardware are required.
"""
import os
for k in ['OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','NUMEXPR_NUM_THREADS']:
    os.environ[k]='1'
os.environ['PYGAME_HIDE_SUPPORT_PROMPT']='1'
import csv, hashlib, json, zipfile, urllib.request
from pathlib import Path
import numpy as np
import gymnasium as gym
import gym_pusht
import zarr
import torch
from torch import nn
torch.set_num_threads(1)
from concurrent.futures import ProcessPoolExecutor
URL='https://diffusion-policy.cs.columbia.edu/data/training/pusht.zip'
SHA='63d52a114a3f010861f0181309d165b7d69133ccae426ece2fc94caed147bdf9'
DATA=Path('pusht/pusht_cchi_v7_replay.zarr')
REPS=(17,43,89)
EVAL=range(3000,3100)
H=8
def download():
    archive=Path('pusht.zip')
    if not archive.exists(): urllib.request.urlretrieve(URL,archive)
    assert hashlib.sha256(archive.read_bytes()).hexdigest()==SHA
    with zipfile.ZipFile(archive) as z: z.extractall()
def select(c,method):
    # One label = eight consecutive action targets. Weight the first action
    # near a recorded change of contact. No contact is an inference input.
    valid=len(c)-H+1
    weight=np.ones(valid)
    switched=np.flatnonzero((c[1:]>0)!=(c[:-1]>0))+1
    if method=='edge':
        for j in switched:
            weight[max(0,j-1):j+2]=3
    budget=valid//4
    chosen=np.searchsorted(weight.cumsum(),(np.arange(budget)+.5)*weight.sum()/budget)
    assert len(set(chosen))==budget
    return chosen
def local(d,t):
    c,s=np.cos(t),np.sin(t)
    return np.stack([d[...,0]*c+d[...,1]*s,-d[...,0]*s+d[...,1]*c],axis=-1)
def features(x,v):
    agent,block,t=x[...,:2],x[...,2:4],x[...,4]
    # Add smooth local detail near the target.
    g=local(256-block,t)
    diff=np.stack([np.sin(t-np.pi/4),1-np.cos(t-np.pi/4)],axis=-1)
    return np.concatenate([local(agent-block,t)/80,g/110,diff,
           np.tanh(g/35),np.tanh(diff*3),local(v[...,:2],t)/20],axis=-1)
def examples(method):
    data=zarr.open(str(DATA),mode='r')
    x=data['data/state'][:].astype('float64')
    u=data['data/action'][:].astype('float64')
    c=data['data/n_contacts'][:].ravel()
    ends=data['meta/episode_ends'][:]
    assert len(ends)==206 and len(x)==25650
    I=[]; v=np.zeros_like(x); covered=set()
    for a,b in zip([0,*ends[:-1]],ends):
        idx=select(c[a:b],method)+a
        I.extend(idx)
        v[a+1:b]=np.diff(x[a:b],axis=0)
        covered.update((idx[:,None]+np.arange(H)).ravel())
    I=np.asarray(I)
    X=features(x[I],v[I])
    y=local(u[I[:,None]+np.arange(H)]-x[I,None,:2],x[I,None,4]).reshape(len(I),-1)/50
    return X,y,len(covered)
def train(method,seed,steps=12000):
    torch.manual_seed(seed)
    X,y,covered=examples(method)
    print(method,seed,len(X),'starts',covered,'distinct target timesteps',flush=True)
    x,target=[torch.as_tensor(z,dtype=torch.float32) for z in (X,y)]
    net=nn.Sequential(nn.Linear(x.size(1)+2*H+1,192),nn.SiLU(),nn.Linear(192,192),
        nn.SiLU(),nn.Linear(192,192),nn.SiLU(),nn.Linear(192,H*2))
    optimizer=torch.optim.AdamW(net.parameters(),lr=.001)
    lr=torch.optim.lr_scheduler.CosineAnnealingLR(optimizer,steps,eta_min=5e-5)
    for _ in range(steps):
        idx=torch.randint(len(x),(256,))
        u=target[idx]
        noise=torch.randn_like(u)
        t=torch.rand(256,1)
        pred=net(torch.cat([x[idx],noise.lerp(u,t),t],dim=1))
        loss=(pred-(u-noise)).square().mean()
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        optimizer.step()
        lr.step()
    return net.eval()
@torch.no_grad()
def rollout(net,env,seed):
    x,_=env.reset(seed=seed)
    v=np.zeros_like(x)
    track=[[*x,env.unwrapped._get_coverage()]]
    # Paired policies use the same sequence of noise per environment seed.
    rng=torch.Generator().manual_seed(100000+seed)
    while True:
        f=torch.tensor(features(x,v),dtype=torch.float32)
        chunk=torch.randn(H*2,generator=rng)
        for k in range(8):
            chunk+=net(torch.cat([f,chunk,torch.tensor([k/8])]))/8
        u=local(chunk.numpy().reshape(-1,2)*50,-x[4])+x[:2]
        for action in u[:5]:
            x0=x
            x,_,ok,timeout,info=env.step(np.clip(action,16,496))
            track.append([*x,info['coverage']])
            v=x-x0
            if ok or timeout:
                best=max(row[-1] for row in track[1:])
                return [seed,int(ok),len(track)-1,round(best,8),round(info['coverage'],8)],track
def run(pair):
    key,seed=pair
    net=train(key,seed)
    env=gym.make('gym_pusht/PushT-v0',obs_type='state',max_episode_steps=300)
    records=[]; traces={}
    for i in EVAL:
        row,tr=rollout(net,env,i)
        records.append([key,seed,*row]); traces[i]=np.round(tr,6).tolist()
    env.close()
    print(key,seed,sum(r[3] for r in records),np.mean([r[5] for r in records]),flush=True)
    Path(f'{key}-{seed}.json').write_text(json.dumps(traces,separators=(',',':')))
    return records
def main():
    download()
    with ProcessPoolExecutor(max_workers=min(6,os.cpu_count() or 1)) as pool:
        r=list(pool.map(run,[(m,i) for i in REPS for m in ['uniform','edge']]))
    with open('results.csv','w',newline='') as f:
        w=csv.writer(f);w.writerow(['method','train_seed','reset_seed','success','steps','max_coverage','end_coverage'])
        for rows in r:w.writerows(rows)
if __name__=='__main__':main()
