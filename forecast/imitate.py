"""Train real demonstration imitation baselines, offline. Use study.py in this folder.
python -B imitate.py raw outputs    # same requirements & pinned sources as study.py
Derived state windows, action traces and residuals from LeRobot's ALOHA & Mobile ALOHA.
Apache-2.0, see ../credits/apache.txt. These predictions must not be run on a robot.
"""
from study import SOURCES,read,Path,sys,np,pq,json,csv
from sklearn.neural_network import MLPRegressor
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import Ridge
import warnings
from sklearn.exceptions import ConvergenceWarning
# Identical, pre-specified epoch budget for the two networks. No early stopping.
warnings.filterwarnings("ignore",category=ConvergenceWarning)
tasks=list(SOURCES)
cols=[0,1,2,3,4,5,7,8,9,10,11,12]
def windows(base,k):
    read(k,base)
    name,rev,sha,start,length=SOURCES[k]
    d=pq.read_table(base/(name+'.parquet'))
    X,A=[np.array(d[s].to_pylist(),dtype=np.float64)[:,:14] for s in ['observation.state','action']]
    e,f=[np.array(d[s]) for s in ['episode_index','frame_index']]
    i=np.where((e[:-50]==e[50:])&(f[25:-25]%5==0))[0]+25
    assert (f[i+25]-f[i-25]==50).all()
    ids=np.full(len(i),tasks.index(k))
    phase=np.column_stack([ids,e[i],f[i]])
    # Task identity and proprioception only. No clock, images or commands as input.
    obs=np.hstack([np.eye(len(tasks))[ids],X[i]]+[X[i]-X[i-j] for j in [1,3,5,10,15,25]])
    target=A[i[:,None]+np.arange(0,26,5)]-X[i,None]
    return phase,obs,target
def run(base,out):
    base.mkdir(parents=True,exist_ok=True);out.mkdir(parents=True,exist_ok=True)
    phase,x,y=[np.concatenate(arr) for arr in zip(*[windows(base,k) for k in tasks])]
    test=phase[:,1]%5==0
    z=y.reshape(len(y),-1)
    sx=StandardScaler().fit(x[~test]);sy=StandardScaler().fit(z[~test])
    xt=sx.transform(x);yt=sy.transform(z)
    base_x=x[test,5:19]
    def fit(model,w):
        model.fit(xt[~test,:w],yt[~test])
        return sy.inverse_transform(model.predict(xt[test,:w])).reshape((-1,6,14))
    preds=[np.zeros_like(y[test]),fit(Ridge(alpha=40.),x.shape[1])]
    for w in [19,x.shape[1]]:
        ensemble=[]
        for seed in [14,91,107]:
            m=MLPRegressor(hidden_layer_sizes=(128,128),learning_rate_init=.001,
               max_iter=30,batch_size=512,n_iter_no_change=31,random_state=seed)
            ensemble.append(fit(m,w)); print('fit',w,seed,m.n_iter_,m.loss_,flush=True)
        preds.append(np.mean(ensemble,axis=0))
    errs=np.abs(np.array(preds)-y[test])
    per=np.stack([errs[:,:,:,cols].mean(-1),errs[:,:,:,[6,13]].mean(-1)],axis=-1)
    fields=['hold','ridge','pose','motion']
    stats=dict(models=fields,groups=['12_rotations','2_grippers'],test=int(test.sum()),train=int((~test).sum()),tasks={})
    tt,ep,f=phase[test].T
    with open(out/'imitation.csv','w',newline='') as s:
        writer=csv.writer(s)
        writer.writerow(['task','episode','windows']+[n+'_'+a for n in fields for a in ['arm','grip']])
        for j,k in enumerate(tasks):
            series=[]
            for e in np.unique(ep[tt==j]):
                mask=(tt==j)&(ep==e)
                rates=per[:,mask].mean(1)
                writer.writerow([k,e,int(mask.sum()),*rates.mean(1).flatten()])
                series.append(rates)
            start,length=SOURCES[k][-2:]
            sub=(tt==j)&(ep==0)&(f>=start)&(f+25<start+length)
            stats['tasks'][k]=dict(count=len(series),train=len(np.unique(phase[~test&(phase[:,0]==j),1])),
                scores=np.mean(series,axis=0).tolist(),wins=(np.mean(series,axis=2)[:,2,:]>np.mean(series,axis=2)[:,3,:]).sum(0).tolist())
            # Only the excerpt from held-out episode 0 is used for the inspector.
            # Shape T x 5 x 6 x 14. First lane is the recorded demonstration.
            bundle=np.stack([y[test][sub],*[p[sub] for p in preds]],axis=1)+base_x[sub,None,None,:]
            (out/(k+'.json')).write_text(json.dumps(dict(start=start,frames=(f[sub]-start).tolist(),values=bundle.round(5).tolist()),separators=(',',':')))
    stats['macro']=np.mean([q['scores'] for q in stats['tasks'].values()],axis=0).tolist()
    (out/'imitation.json').write_text(json.dumps(stats,separators=(',',':')))
    print('arm/grip MAE per condition',np.mean(stats['macro'],axis=1),flush=True)
if __name__=='__main__':run(Path(sys.argv[1]),Path(sys.argv[2]))
