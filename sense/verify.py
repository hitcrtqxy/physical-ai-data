"""Recompute all held-out metrics from the precision used in the browser.
python verify.py path/to/sense [path/to/source-h5]
Requires NumPy, scikit-learn, and optionally h5py if checking source files.
"""
import numpy as np,json,sys
from pathlib import Path
from sklearn.metrics import average_precision_score as ap,roc_auc_score as auc

def compute(root,source=None):
    trials=json.loads((root/'trials.json').read_bytes())
    dtype=np.dtype([('t','<u4'),('y','<u2'),('z','<u2'),('xy','<u2'),('amp','<u2')])
    a=np.fromfile(root/'scores.bin',dtype=dtype)
    row=[]; idx=0; observed=set()
    for number,trial in enumerate(trials):
        n,p,e=trial['group'],trial['pose'],trial['exp']
        size=trial['n']
        assert (n,p,e) not in observed
        observed.add((n,p,e))
        assert trial['start']==idx
        pad=np.fromfile(root/('pad%d.bin'%trial['file']),dtype='<u2',count=54*size,offset=108*trial['offset']).reshape(size,18,3)
        window=a[idx:idx+size]
        assert np.all(np.diff(window['t'].astype(float))>0)
        if source:
            import h5py
            obj=('SpoolSolder','brush','screwDriver')[n]
            with h5py.File(source/f'slipDataset_{obj}_tactile.h5') as hf:
                g=hf[f'GGCNN2/{obj}/Pose{p}/Exp{e}']
                raw=g['tactile_data_raw'][...].transpose(2,0,1)
                assert np.array_equal(raw[36::6],pad)
                assert np.array_equal(np.median(raw[:24],axis=0).ravel(),trial['baseline'])
                assert np.array_equal(np.rint(g['tactile_timestamps'][36::6]*1000),window['t'])
                assert np.array_equal(g['tactile_slips_label'][36::6],window['y'])
        row.extend([(n,p,e,number)]*size)
        idx+=size
    assert len(row)==len(a) and len(observed)==90
    print('total records:',len(a),'across',len(observed),'grasps')
    n,p,e,number=np.array(row).T
    valid=np.isin(a['y'],[0,1,4,5]); motion=np.isin(a['y'],[4,5]); positive=np.isin(a['y'],[1,5])
    test=valid&(e%2==0)
    z=a['z']/10000.; xy=a['xy']/10000.
    scores={'snapshot':a['amp']/10000.,'normal':z,'shear':xy,'both':(a['z']+a['xy'])/20000.}
    for k,m in [('test',test),('test-motion',test&motion),('spool',test&(n==0)),('brush',test&(n==1)),('driver',test&(n==2)),('dev',valid&~test)]:
        y=positive[m]
        print(k, sum(m), 'positive',sum(y),'negative',sum(~y))
        for j,val in scores.items():
            x=val[m];r=x>=.5
            tp,fp,fn,tn=[int(v.sum()) for v in (r&y,r&~y,~r&y,~r&~y)]
            print(j, f'AP {ap(y,x):.4f} ROC {auc(y,x):.4f} F1 {2*tp/(2*tp+fp+fn):.4f} balanced {0.5*(tp/(tp+fn)+tn/(tn+fp)):.4f}',tp,fp,fn,tn)
    # Resample to 30 Hz before segmenting. Threshold logic never reads labels.
    for steps in (1,3,6,12):
        timely=covered=events=false=0
        for trial,meta in enumerate(trials):
            if meta['exp']%2:
                continue
            mask=number==trial
            slip=positive[mask]
            clock=a['t'][mask].astype(np.int64)
            raw=scores['both'][mask]>=.5
            response=np.convolve(raw.astype(int),np.ones(steps),mode='full')[:len(raw)]==steps
            false+=int((response&~slip&valid[mask]).sum())
            edges=np.diff(slip.astype(int),prepend=0,append=0)
            for begin,end in zip(np.where(edges==1)[0],np.where(edges==-1)[0]):
                events+=1
                if response[begin:end].any():
                    covered+=1
                    lag=clock[begin+np.argmax(response[begin:end])]-clock[begin]
                    timely+=int(lag<=200000)
        print(f'wait {steps} consecutive: {covered}/{events} segments overlap, {timely} overlap within 200 ms, {false}/{(test&~positive).sum()} nonslip samples active')
    # Resample entire grasps within each object x pose cell. One draw shared across models.
    ids=np.unique(number[test]).reshape(9,5)
    rng=np.random.default_rng(131)
    draw=ids[np.arange(9)[None,:,None],rng.integers(0,5,(10000,9,5))]
    stats={}
    for name,v in scores.items():
        r=v>=.5
        counts=np.array([np.bincount(number[u&test],minlength=90) for u in (positive,~positive,r&positive,~r&~positive)]).T
        pos,neg,tp,tn=counts[draw].sum((1,2)).T
        stats[name]=.5*(tp/pos+tn/neg)
    for name in scores:
        if name!='both':
            print('95% paired bootstrap interval (balanced acc. gain vs '+name+')', np.quantile(stats['both']-stats[name],[.025,.975]))

if __name__=='__main__':
    compute(Path(sys.argv[1]) if len(sys.argv)>1 else Path('.'),Path(sys.argv[2]) if len(sys.argv)>2 else None)
