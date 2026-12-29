"""Out-of-task forecast of real ALOHA right gripper state. Python 3.12.
python -m pip install numpy==2.3.5 pyarrow==25.0.1 scikit-learn==1.8.0
python study.py raw outputs
Supply original parquet in raw/ with names as below, or allow public download.
Data: ALOHA (Zhao et al.), Mobile ALOHA (Fu et al.), LeRobot dataset conversions,
Apache 2.0. See ../credits/apache.txt. Modifications: extract right gripper,
lagged differences, out-of-task prediction and paired errors. No video input.
"""
import os
for k in ['OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS']: os.environ[k]='1'
from pathlib import Path
import json, csv, sys, hashlib, urllib.request
import numpy as np, pyarrow.parquet as pq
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
H=5
past=[1,2,3,5,10]
models=['hold','command','trend','state','delayed','joint']
def read(k,base):
    name,rev,sha,start,length=SOURCES[k]
    p=base/(name+'.parquet')
    if not p.exists():
        urllib.request.urlretrieve('https://huggingface.co/datasets/lerobot/aloha_'+name+'/resolve/'+rev+'/data/chunk-000/file-000.parquet',p)
    assert hashlib.sha256(p.read_bytes()).hexdigest()==sha
    d=pq.read_table(p)
    ep=np.array(d['episode_index'])
    x,u=[np.asarray(d[c].to_pylist(),dtype=np.float64)[:,13] for c in ['observation.state','action']]
    f=np.array(d['frame_index'])
    assert np.isfinite(x+u).all() and np.allclose(np.array(d['timestamp']),f/50,atol=.0001)
    idx=np.flatnonzero((ep[15:-H]==ep[:-15-H])&(ep[15:-H]==ep[15+H:]))+15
    assert (f[idx+H]-f[idx-15]==H+15).all()
    inputs=[x[idx]-x[idx-j] for j in past]+[x[idx]]
    for delay in [5,0]:
        inputs.extend([u[idx-delay]-u[idx-delay-j] for j in past]+[u[idx-delay]-x[idx]])
    return np.array(inputs).T,x[idx+H]-x[idx],ep[idx],f[idx],x[idx],u[idx]
def run(base,out):
    base.mkdir(parents=True,exist_ok=True);out.mkdir(parents=True,exist_ok=True)
    sets={k:read(k,base) for k in SOURCES}
    summary={};scores=[];clips={};dif=[];failures=[]
    for k,(X,y,e,f,x,u) in sets.items():
        xt,yt=[np.concatenate([v[i] for key,v in sets.items() if key!=k]) for i in [0,1]]
        predictions=[np.zeros_like(y),u-x,X[:,3]]
        for cols in [np.arange(6),np.arange(12),np.r_[0:6,12:18]]:
            model=HistGradientBoostingRegressor(loss='absolute_error',learning_rate=.11,max_iter=80,max_leaf_nodes=19,
                        min_samples_leaf=80,l2_regularization=.1,early_stopping=False,random_state=44)
            model.fit(xt[:,cols],yt)
            predictions.append(model.predict(X[:,cols]))
        pred=np.array(predictions).T
        err=np.abs(pred-y[:,None])
        per=[]
        for j in np.unique(e):
            m=e==j
            per.append(err[m].mean(0))
            if per[-1][5]>=per[-1][3]:
                indices=np.flatnonzero(m)
                q=indices[np.argmax(err[m,5]-err[m,3])]
                seg=indices[(indices>=q-40)&(indices<=q+40)]
                fields=np.stack([x,u,x+y,pred[:,3]+x,pred[:,5]+x],axis=1)
                failures.append(dict(task=k,episode=int(j),frame=int(f[q]),begin=int(f[seg[0]]),
                    values=fields[seg].round(6).tolist()))
            scores.append([k,j,m.sum(),*per[-1]])
        per=np.array(per)
        dif.append(per[:,3]-per[:,5])
        summary[k]=dict(episodes=len(per),n=len(X),train=len(xt),mae=per.mean(0).tolist(),wins=int((per[:,3]>per[:,5]).sum()))
        a,n=SOURCES[k][-2:]
        keep=(e==0)&(f>=a)&(f+H<a+n)
        clips[k]=dict(start=int(f[keep][0]-a),pred=np.round(pred[keep,3:]+x[keep,None],6).tolist())
        print(k,summary[k],flush=True)
    mean=np.mean([s['mae'] for s in summary.values()],axis=0)
    rng=np.random.default_rng(144)
    ci=np.quantile(np.mean([rng.choice(d,size=(10000,len(d))).mean(1) for d in dif],axis=0),[.025,.975])
    with open(out/'episodes.csv','w',encoding='utf-8',newline='') as file:
        writer=csv.writer(file);writer.writerow(['task','episode','windows',*models]);writer.writerows(scores)
    result=dict(horizon=H,models=models,macro=mean.tolist(),gainCI=ci.tolist(),byTask=summary,clips=clips)
    print(mean,ci)
    (out/'errors.json').write_text(json.dumps(failures,separators=(',',':')))
    (out/'results.json').write_text(json.dumps(result,separators=(',',':')))
if __name__=='__main__':
    run(Path(sys.argv[1]),Path(sys.argv[2]))
