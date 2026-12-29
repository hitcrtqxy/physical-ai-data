"""Noise on T pose only. Waiting for multiple measurements costs control steps."""
from experiment import *
from dynamics import Local,train as fit
from ablation import rollout
class Observed:
 def __init__(self,f,seed,sigma,wait):
    self.base=Local(f)
    self.sigma=sigma
    self.wait=wait
    self.seq=np.random.default_rng(seed+20000)
    self.history=[]
 def __call__(self,x):
    z=x.copy()
    z[2:]+=self.seq.standard_normal(3)*[self.sigma,self.sigma,self.sigma*np.pi/180]
    if self.wait and self.base.q==[]:
        self.history.append(z)
        if len(self.history)<4:return np.clip(z[:2],16,496)
        v=np.stack(self.history)
        self.history=[]
        z[2:4]=v[:,2:4].mean(axis=0)
        z[4]=np.angle(np.mean(np.exp(1j*v[:,4])))%(2*np.pi)
    return self.base(z)
def run_one(args):
    sigma,delay=args
    f=fit()
    env=gym.make('gym_pusht/PushT-v0',obs_type='state',max_episode_steps=300)
    rows=[]
    for i in range(6000,6100):
        row,tr=rollout(Observed(f,i,sigma,delay),env,i)
        rows.append([sigma,delay,*row])
    print(sigma,delay,sum(r[3] for r in rows),np.mean([r[4] for r in rows]),flush=True)
    env.close()
    return rows
if __name__=='__main__':
 with ProcessPoolExecutor(max_workers=4) as pool:
    runs=list(pool.map(run_one,[(i,d) for i in [0,1,3,5,8,12,16] for d in [0,1]]))
 with open('stress.csv','w',newline='') as f:
    w=csv.writer(f);w.writerow(['noise_std_xy_and_degrees','use_four','reset_seed','success','steps','max_coverage','end_coverage'])
    for rows in runs:w.writerows(rows)
