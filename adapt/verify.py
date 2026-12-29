"""Check every replay and recompute costs. Run after identify.py."""
import csv
from pathlib import Path
import numpy as np
from identify import METHODS, LEVELS
rows=list(csv.DictReader(open('episodes.csv')))
assert len(rows)==3600
by_start={}
by_case={}
scores={}
for method in METHODS:
    runs=[row for row in rows if row['policy']==method]
    assert len(runs)==600
    raw=Path(method+'.bin').read_bytes()
    index=np.frombuffer(raw,dtype='<u4',count=601)
    assert index[0]==0 and index[-1]==len(raw)-2404
    for i,r in enumerate(runs):
        seed=int(r['seed'])
        assert (7300 if i<500 else 7400)+i%100==seed
        assert int(r['level'])==(*LEVELS,0)[i//100]
        scores[method,i]=[int(r['success']),int(r['steps'])]
        segment=raw[2404+int(index[i]):2404+int(index[i+1])]
        data=np.frombuffer(segment,dtype='<u2').reshape(-1,8)
        assert len(data)==1+int(r['steps'])
        assert by_start.setdefault(seed,data[0,:6].tolist())==data[0,:6].tolist()
        assert by_case.setdefault(i,r['actual_K'])==r['actual_K']
        assert int(r['success'])==int(float(r['final'])>.95)
        assert int(r['success']) or int(r['steps'])==300
        assert np.max(data[1:-1,5],initial=0)<=57000
        assert abs(float(data[1:,5].max())/60000-float(r['peak']))<1/60000
        assert abs(float(data[-1,5])/60000-float(r['final']))<1/60000
        assert abs(float(data[-1,6])/5-float(r['estimate']))<=.101
        observations=data[:,7]//256
        decisions=data[:,7]%256
        assert decisions.max()<=int(method[-2:])
        assert observations.sum()==int(r['n_measure'])
        assert int(r['first_measure'])==(int(observations.argmax()) if observations.sum() else -1)
        if method.startswith('learn'):
            assert data[0,6]==15000
        elif method=='known44':
            assert float(r['estimate'])==float(r['actual_K'])
        else:
            assert float(r['estimate'])==(1500 if method=='tuned44' else 3000)
    print(method)
    for rng in (range(500),range(500,600)):
        s=np.array([scores[method,i] for i in rng])
        print(s[:,0].sum(),'/',len(s),'mean cost',s[:,1].mean())
for left,right in (('base44','learn44'),('tuned44','learn44')):
    delta=np.array([np.subtract(scores[right,i],scores[left,i]) for i in range(500)])
    # Resample complete reset clusters, retaining all five physical conditions.
    per_start=delta.reshape(5,100,2).mean(axis=0)
    draws=np.random.default_rng(3771).integers(0,100,size=(10000,100))
    print(right,'minus',left,delta.mean(axis=0))
    print(np.quantile(per_start[draws].mean(axis=1),[.025,.975],axis=0))
# Reject an entire cluster if an informative observation was accepted by
# the first planning instant (three initial holding commands) at any level.
early={int(r['seed']) for r in rows if r['policy']=='learn44' and
       int(r['level'])>0 and 0<=int(r['first_measure'])<=3}
print('Informative initial contacts:', sorted(early))
keep=[i for i in range(500) if 7300+i%100 not in early]
for method in ('base44','tuned44','learn44'):
    print(method, sum(scores[method,i][0] for i in keep), '/', len(keep))
print('All 3600 trajectories passed.')
