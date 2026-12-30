"""Right-gripper forecasting from past observations on five ALOHA tasks.
Python 3.12; pip install numpy==2.3.5 pyarrow==25.0.1 scikit-learn==1.8.0
Reproduce: python study.py raw result.json
Supply original parquet locally under raw/ as named in SOURCES, or let the
script download the five public files. SHA-256 pinning follows ../forecast/.
Data: ALOHA (Zhao et al.) and Mobile ALOHA (Fu et al.) LeRobot conversions.
Apache 2.0, see ../credits/apache.txt. Derived clips and forecasts only.
No commands, pixels, episode index, time or test-task IDs enter the predictor.
"""
import os
for key in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS'):
    os.environ[key]='1'
from pathlib import Path
import hashlib, json, sys, urllib.request
import numpy as np
import pyarrow.parquet as pq
from sklearn.ensemble import HistGradientBoostingRegressor
SOURCES={
  "battery": [
    "static_battery",
    "06dc3da83c4fd3d1889b00f1dfd3780da8421f64",
    "0e3bd584b8f4f442d84458f3a4f27ed8c6b1fc6557911bcedf55c345ff3a17d4",
    50,
    500
  ],
  "cabinet": [
    "mobile_cabinet",
    "7a752b39f7e69de7e38aee485a6bab07528a061a",
    "a3409d3282b2cf9a94d32b301756fbd15dca5862cc1c32973c7316dd8853c57a",
    550,
    400
  ],
  "fork": [
    "static_fork_pick_up",
    "6fa573d72f1a2d7c42fcbba4c9dd039b716c0161",
    "121dd4438088f04d3ec27f6effecf0f0371df0cdbda6fe5355184f5cce55e76e",
    50,
    500
  ],
  "tape": [
    "static_tape",
    "92955878beb0da15eee5d4d869841577f87e903e",
    "ff4e1640f3ab7586863332f333dc9341e3cf86b919664c6be90110d37e0ad6d4",
    100,
    550
  ],
  "towel": [
    "static_towel",
    "13ad96f5ed0e219e48c72471626a2e3d0eb5aeff",
    "aa61a929598903401e10d9b677bd2f2df480da0c912b6a85a27541028155fa1b",
    0,
    500
  ]
}

HZ=50
LAGS=(1,2,3,5,10,15,20)
AHEAD=(5,10,20)
MODELS=['hold','trend','now','history']
S=max(LAGS)
E=max(AHEAD)
def load(folder,task):
    name,rev,sha,start,count=SOURCES[task]
    file=folder/(name+'.parquet')
    if not file.exists():
        urllib.request.urlretrieve('https://huggingface.co/datasets/lerobot/aloha_'+name+
            '/resolve/'+rev+'/data/chunk-000/file-000.parquet',file)
    if hashlib.sha256(file.read_bytes()).hexdigest()!=sha:
        raise ValueError('Incorrect source hash: '+name)
    data=pq.read_table(file,columns=['episode_index','frame_index','timestamp','observation.state'])
    ep,fr,t=[np.asarray(data[c]) for c in ['episode_index','frame_index','timestamp']]
    x=np.asarray(data['observation.state'].to_pylist(),dtype='float64')[:,13]
    assert np.all(np.isfinite(x)) and np.allclose(t,fr/HZ,atol=.0001)
    assert fr[0]==0 and (np.diff(fr)[np.diff(ep)==0]==1).all()
    assert np.all(np.diff(ep)>=0) and (fr[1:][np.diff(ep)>0]==0).all()
    ix=np.flatnonzero(ep[:-S-E]==ep[S+E:])+S
    assert np.all(fr[ix+E]-fr[ix-S]==S+E)
    features=np.column_stack([x[ix]]+[x[ix]-x[ix-l] for l in LAGS])
    target=np.column_stack([x[ix+h]-x[ix] for h in AHEAD])
    return features,target,ep[ix],fr[ix],x

def estimate(train,target,query):
    reg=HistGradientBoostingRegressor(loss='absolute_error',learning_rate=.13,max_iter=48,
        max_leaf_nodes=15,min_samples_leaf=60,l2_regularization=.1,
        early_stopping=False,random_state=47)
    return reg.fit(train,target).predict(query)

def showcase(task,X,ep,fr,x,pred):
    # Two distinct moments in the existing clip. Only past motion and current
    # opening select the pair. This is a deliberately dynamic illustration.
    a,n=SOURCES[task][-2:]
    r=np.flatnonzero((ep==0)&(fr>=a+S)&(fr<a+n-E))
    idx,jdx=np.meshgrid(r,r)
    mask=(abs(X[idx,0]-X[jdx,0])<.01)&(abs(idx-jdx)>S+E)
    idx,jdx=idx[mask],jdx[mask]
    j=1+LAGS.index(5)
    scores=np.minimum(X[idx,j],-X[jdx,j])
    z=np.argmax(scores)
    assert scores[z]>0
    def example(i):
        f=int(fr[i])
        assert X[i,0]==x[f]
        return dict(frame=f,t=(f-a)/HZ,x=x[f],trace=x[f-S:f+E+1].tolist(),
            truth=x[f+np.array(AHEAD)].tolist(),
            **{k:pred[i,:,q].tolist() for q,k in enumerate(MODELS)})
    return [example(idx[z]),example(jdx[z])]

def stats(groups):
    # Average each episode first, then each task, then average the tasks.
    # Resample whole episodes within each task, keeping models paired.
    rng=np.random.default_rng(307)
    out=[]
    for j,h in enumerate(AHEAD):
        maes=np.mean([v[:,j,:].mean(axis=0) for v,n in groups],axis=0)
        gains=[v[:,j,2]-v[:,j,3] for v,n in groups]
        boot=np.mean([rng.choice(delta,(10000,len(delta))).mean(1) for delta in gains],axis=0)
        out.append(dict(ms=h*20,**dict(zip(MODELS,maes)),gain=maes[2]-maes[3],
            ci=np.quantile(boot,[.025,.975]).tolist(),wins=sum(int((d>0).sum()) for d in gains),
            n=sum(n for v,n in groups)))
    return out

def rounded(v):
    if isinstance(v,(np.floating,float)):return round(float(v),8)
    if isinstance(v,list):return [rounded(a) for a in v]
    if isinstance(v,dict):return {k:rounded(a) for k,a in v.items()}
    return v

def run(folder,path):
    folder.mkdir(exist_ok=True,parents=True)
    sets={k:load(folder,k) for k in SOURCES}
    tasks={};groups=[]
    for k,(X,y,ep,fr,x) in sets.items():
        # Same training windows for now and history, stride 3 to bound compute.
        # Test on all valid frames. No overlap of train/test tasks.
        tr,ty=[np.concatenate([v[j][v[3]%3==0] for q,v in sets.items() if q!=k]) for j in (0,1)]
        lo,hi=tr[:,0].min(),tr[:,0].max()
        preds=[]
        for j,h in enumerate(AHEAD):
            # Constant-velocity baseline uses the previous 100 ms, clipped to
            # the range seen on the training tasks (test values may exceed it).
            trend=np.clip(X[:,0]+X[:,1+LAGS.index(5)]*h/5,lo,hi)
            now=estimate(tr[:,:1],ty[:,j],X[:,:1])+X[:,0]
            hist=estimate(tr,ty[:,j],X)+X[:,0]
            preds.append(np.column_stack((X[:,0],trend,now,hist)))
        pred=np.stack(preds,axis=1)
        err=abs(pred-(X[:,0:1]+y)[:,:,None])
        episodes=np.unique(ep)
        per=np.stack([err[ep==e].mean(axis=0) for e in episodes])
        groups.append((per,len(ep)))
        tasks[k]=dict(episodes=len(episodes),n=len(ep),train=len(tr),
            metrics=stats(groups[-1:]),cases=showcase(k,X,ep,fr,x,pred))
        print(k,rounded(tasks[k]['metrics']),flush=True)
    result=rounded(dict(hz=HZ,horizons=[h*20 for h in AHEAD],models=MODELS,
        overall=stats(groups),tasks=tasks,episodes=sum(t['episodes'] for t in tasks.values())))
    print(result['overall'])
    path.write_text(json.dumps(result,separators=(',',':'))+'\n')
if __name__=='__main__':
    run(Path(sys.argv[1]),Path(sys.argv[2]))
