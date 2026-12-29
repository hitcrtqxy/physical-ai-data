"""Evaluate local PushT planning with image-only object pose estimation.
Run in a fresh folder alongside vision.py, dynamics.py, refine.py,
experiment.py and requirements.txt (see page). No changes to gym-pusht.
The separate acquisition function sees robot proprioception (first two
coordinates) and a rendered observation, never the ground-truth object pose.
"""
import csv
from math import pi,hypot
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
from experiment import download, gym, np
from dynamics import Local,train
from vision import W,locate,size
import cv2,json
WIDTH=16
THRESH=395
METHODS=['clear','single','always','selective','periodic']
def mask(img,col):
    a=img.copy()
    if col>=0:a[:,col:col+WIDTH]=[20,34,49]
    return a
def want(method,n):
    return method=='always' or (method=='selective' and n<THRESH)
def join(a,b,col):
    c=a.copy();c[:,col:col+WIDTH]=b[:,col:col+WIDTH]
    return c
def action(model,proprio,rgb):
    # No object state, calibration seed or goal score input.
    pose=locate(rgb)
    if pose is None:return proprio.copy(),None,None
    model.plan(np.r_[proprio,pose])
    return model(np.r_[proprio,pose]),pose,model.decisions[-1][1]
def run(env,forward,seed,method):
    x,_=env.reset(seed=seed)
    col=int(np.random.default_rng(seed+90000).integers(9,104))
    a0=-1 if method=='clear' else col
    b0=col+44 if col<60 else col-44
    model=Local(forward)
    steps=0;best=0.;success=timeout=False
    coverage=env.unwrapped._get_coverage()
    track=[[0,*x,coverage]]
    decisions=[];shots=[]
    def advance(u):
        nonlocal x,steps,coverage,best,success,timeout
        x,_,success,timeout,info=env.step(u)
        steps+=1
        coverage=info['coverage']
        best=max(best,coverage)
        track.append([steps,*x,coverage])
    # Same 3-step settling phase as the dynamics experiment.
    for _ in range(3):
        advance(np.clip(x[:2],16,496))
        if timeout or success:break
    model.q=[]
    while not (success or timeout):
        if model.q:
            advance(np.clip(model.q.pop(0),16,496));continue
        begin=steps
        front=mask(env.unwrapped._render(),a0)
        shots.append(front)
        n=size(front)
        more=want(method,n) or (method=='periodic' and len(decisions)%3==0)
        visible=front
        if more:
            # Spend one step holding the current pusher target for B.
            advance(np.clip(x[:2],16,496))
            if success or timeout:
                decisions.append([begin,steps,n,-1,None,-1,None,None])
                break
            extra=mask(env.unwrapped._render(),b0)
            shots.append(extra)
            visible=join(front,extra,a0)
        u,pose,point=action(model,x[:2],visible)
        err=abs((pose[2]-x[4]+pi)%(2*pi)-pi)*180/pi if pose is not None else None
        dist=hypot(*((pose[:2]-x[2:4])/4)) if pose is not None else None
        decisions.append([begin,steps,n,int(more),None if pose is None else np.round(pose,6).tolist(),
                          int(point) if point is not None else -1,dist,err])
        advance(np.clip(u,16,496))
    row=[seed,method,a0,int(success),steps,best,coverage,len(decisions),len(shots),sum(d[1]-d[0] for d in decisions)]
    return row,track,decisions,shots
def batch(args):
    method,start,end,save=args
    f=train()
    env=gym.make('gym_pusht/PushT-v0',obs_type='state',max_episode_steps=300,observation_width=W,observation_height=W)
    rows=[];turns=[];err=[];dist=[]
    for seed in range(start,end):
        row,track,decisions,shots=run(env,f,seed,method)
        rows.append(row)
        err.extend(x[7] for x in decisions if x[7]!=None)
        dist.extend(x[6] for x in decisions if x[6]!=None)
        if save:
            # Preserve every RGB exposure, exactly, in 16-column PNG sheets.
            d=Path('frames');d.mkdir(exist_ok=True)
            pixels=np.array(shots)
            key=method+'-'+str(seed)
            sheet=np.zeros((int(np.ceil(len(shots)/16))*W,W*16,3),np.uint8)
            for i,s in enumerate(shots):sheet[i//16*W:(i//16+1)*W,i%16*W:(i%16+1)*W,:]=s
            if shots:cv2.imwrite(str(d/(key+'.png')),sheet[:,:,::-1],[cv2.IMWRITE_PNG_COMPRESSION,4])
            (d/(key+'.json')).write_text(json.dumps([row,list(map(lambda x:np.round(x,6).tolist(),track)),decisions],separators=(',',':')))
    env.close()
    print(method,start,end,'ok',sum(x[3] for x in rows),'steps/shots/wait',np.mean([[x[4],x[8],x[9]] for x in rows],axis=0),'error',np.percentile(err,[50,95]),np.percentile(dist,[50,95]),flush=True)
    return rows
if __name__=='__main__':
    download()
    with ProcessPoolExecutor(3) as p:
        results=list(p.map(batch,[(method,begin,begin+20,True) for method in METHODS for begin in range(8000,8100,20)]))
    with open('vision.csv','w',newline='') as fp:
        w=csv.writer(fp);w.writerow(['reset','method','mask_start','success','steps','peak','last','decisions','exposures','waiting'])
        for group in results:w.writerows(group)
