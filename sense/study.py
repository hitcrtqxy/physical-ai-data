"""Offline slip detection on BSD-3-Clause public UR5 records.

Authors of source data: Zenha, Denoun, Coppola & Jamone (IROS 2021).
See NOTICE.txt. This is an independent analysis, not the original benchmark.
Python 3.12, pip install numpy==2.3.5 scipy==1.17.0 scikit-learn==1.8.0 h5py==3.16.0
usage: python study.py PATH_TO_FOLDER_CONTAINING_THREE_H5_FILES NEW_OUTPUT_DIR
Run verify.py NEW_OUTPUT_DIR afterwards. No network or pickles are needed.
"""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['OMP_NUM_THREADS']='1'
os.environ['MKL_NUM_THREADS']='1'
import sys, hashlib, json
from pathlib import Path
import numpy as np, h5py
from sklearn.ensemble import ExtraTreesClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from scipy.ndimage import uniform_filter1d as avg

FILES={
 'SpoolSolder': 'a8c4f14e71c0b4d7da738997c965e745f75123fea7f5c6d338810ba4adfdeeff',
 'brush': 'a2aef56bf4cfc5e2d17ae09772295cb207c733e3a73059913939ba5a7a1e2139',
 'screwDriver': 'c8124b295a6faf42c750c75e8dcd49dcc45289e06fa7cb4047476af2f570309a'
}

def trials(path):
    seen=set()
    for n,(obj,checksum) in enumerate(FILES.items()):
        fp=path/('slipDataset_'+obj+'_tactile.h5')
        with fp.open('rb') as f:
            if hashlib.file_digest(f,'sha256').hexdigest()!=checksum:
                raise ValueError(f'Check your source file {fp.name}.')
        with h5py.File(fp,'r') as d:
            for p in range(1,4):
                for e in range(1,11):
                    ds=d[f'GGCNN2/{obj}/Pose{p}/Exp{e}']
                    a=ds['tactile_data_raw'][...].transpose(2,0,1)
                    y=ds['tactile_slips_label'][...]
                    t=ds['tactile_timestamps'][...]
                    # Model training consumes only the raw sensor channels and training labels.
                    # Ground-truth change tags, time and progress through a trial are not features.
                    fingerprint=hashlib.sha256(a.tobytes()).hexdigest()
                    assert fingerprint not in seen
                    seen.add(fingerprint)
                    assert len(a)==len(y)==len(t) and np.all(np.diff(t)>0)
                    assert np.all((a>=0)&(a<=65535)&(np.floor(a)==a))
                    yield n,p,e,t,a,y

def mean(a,w):
    return avg(a,w,mode='nearest',axis=0,origin=(w-1)//2)

def improved(raw,pins,idx):
 # Calibrate the sensor once per trial. Use no object, repetition, future, action, global timestamp or label data.
 x=raw[:,:,pins]
 x=x-np.median(x[:24],axis=0)
 def lag(x,k):
  return np.concatenate((np.repeat(x[:1],k,axis=0),x[:-k]))
 def norm(x):
  return np.sqrt(np.mean(x*x,axis=-1))
 def mag(q):return np.sqrt(np.mean(q**2,axis=1))
 amp=norm(x)
 out={}
 def summary(key,a):
  b=a[idx]
  out[key]=np.stack([b.max(1),b.mean(1),mag(b),np.partition(b,-4,axis=1)[:,-4]],1)
 summary("amp",amp)
 vel=norm(x-lag(x,1)); ref=mag(amp)
 for w in [6,18,54,108]:
  prev=lag(x,w)
  diff=norm(x-prev)
  a=mean(amp,w);u=mean(vel,w)
  sd=np.sqrt(np.maximum((mean(x**2,w)-mean(x,w)**2).mean(axis=-1),0))
  v2=np.sqrt(np.maximum(mean(vel**2,w),0))
  summary("diff%d"%w,diff)
  summary("speed%d"%w,u)
  summary("change%d"%w,sd)
  summary("avg%d"%w,a)
  summary("ratio%d"%w,sd/(u+2))
  summary("dir%d"%w,diff/(u+2))
  # velocities relative to signal size
  for j,z in enumerate([u,sd,v2]):
   summary(f'local{j}_{w}',z/(a+50))
   summary(f'global{j}_{w}',z/(mag(a)[:,None]+50))
  summary("vol%d"%w,v2/(u+1))
  summary("share%d"%w,np.abs(amp/(ref[:,None]+40)-a/(mag(a)[:,None]+40)))
 return out

def train(xs,ys,z):
    models=[make_pipeline(StandardScaler(), LogisticRegression(
                C=.03,class_weight='balanced',max_iter=500)),
            ExtraTreesClassifier(n_estimators=80,min_samples_leaf=12,
                random_state=42,n_jobs=2,class_weight='balanced')]
    scores=[m.fit(xs,ys).predict_proba(z)[:,1] for m in models]
    return np.round(np.mean(scores,axis=0)*10000).astype(int)

def main(src,dst):
    dst.mkdir(parents=True,exist_ok=True)
    frames=[]; steps=[]; summary=[]; records=[]; parts={}
    for n,p,e,t,a,y in trials(src):
        idx=np.arange(36,len(y),6)
        z=improved(a,[2],idx)
        xy=improved(a,[0,1],idx)
        # Last model sees only the current imprint magnitudes without history.
        frames.append(np.concatenate([*z.values(),*xy.values(),z['amp'],xy['amp']],axis=1))
        steps.extend(np.stack([np.full_like(idx,n),np.full_like(idx,e),y[idx]],axis=-1))
        part=n*3+p-1
        pack=parts.setdefault(part,bytearray())
        summary.append(dict(group=n,pose=p,exp=e,n=len(idx),start=len(records),
                            file=part,offset=len(pack)//108,
                            baseline=np.median(a[:24],axis=0).flatten().tolist()))
        # One unmodified 18x3 u16 imprint every six source frames.
        pack.extend(a[idx].astype('<u2').tobytes())
        records.extend(zip(t[idx],y[idx]))
    f=np.log(np.maximum(np.concatenate(frames),0)+.1)
    assert f.shape[1]==464
    obj,exp,tags=np.stack(steps).T
    scoreable=np.isin(tags,[0,1,4,5])
    positive=np.isin(tags,[1,5])
    scores=np.zeros((len(f),3),dtype=int)
    for n in range(3):
        holdout=obj==n
        trainrow=(obj!=n)&(exp%2==1)&scoreable
        for j,features in enumerate((f[:,:228],f[:,228:456],f[:,456:])):
            print('excluded:',list(FILES)[n],'channel group:',j,'training rows:',sum(trainrow),flush=True)
            scores[holdout,j]=train(features[trainrow],positive[trainrow],features[holdout])
    dtype=np.dtype([('t','<u4'),('label','<u2'),('normal','<u2'),('shear','<u2'),('snapshot','<u2')])
    blob=np.empty(len(scores),dtype=dtype)
    for k,((t,y),pred) in enumerate(zip(records,scores)):
        blob[k]=(round(float(t)*1000),int(y),*pred)
    for part,pack in parts.items():
        (dst/f'pad{part}.bin').write_bytes(pack)
    (dst/'trials.json').write_text(json.dumps(summary,separators=(',',':'))+'\n')
    (dst/'scores.bin').write_bytes(blob.tobytes())
    print('Trial list, scores, tactile observations written. Run verify.py to recompute metrics.')

if __name__=='__main__':
    main(Path(sys.argv[1]),Path(sys.argv[2]))

