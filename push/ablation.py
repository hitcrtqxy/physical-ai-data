"""Run from a fresh directory containing distill.py and refine.py.
Example (development only): python ablation.py --first 1500 --episodes 30 --train 17
Set the test interval before starting. Results include failures and timeouts.
"""
from distill import fit, Refiner, Student
import argparse
import csv
import json
from pathlib import Path
import numpy as np
import gymnasium as gym
import gym_pusht

def rollout(policy,env,seed):
    x,_=env.reset(seed=seed)
    tr=[[*x,env.unwrapped._get_coverage()]]
    while True:
        u=policy(x)
        x,_,success,timeout,info=env.step(u)
        tr.append([*x,info['coverage']])
        if timeout or success:
            peak=max(row[-1] for row in tr[1:])
            return [seed,int(success),len(tr)-1,round(peak,8),round(info['coverage'],8)],tr

def evaluate(method,seed,episodes):
    env=gym.make('gym_pusht/PushT-v0',obs_type='state',max_episode_steps=300)
    policy=None if method=='teacher' else fit(method,seed)
    rows=[];traces={}
    for i in episodes:
        row,tr=rollout(Refiner() if policy is None else Student(policy),env,i)
        rows.append([method,seed,*row]);traces[i]=np.round(tr,6).tolist()
    env.close()
    Path(f'{method}-{seed}.json').write_text(json.dumps(traces,separators=(',',':')))
    print(method,seed,sum(r[3] for r in rows),'/',len(rows),np.mean([r[4] for r in rows]),flush=True)
    return rows

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--first',type=int,required=True)
    p.add_argument('--episodes',type=int,required=True)
    p.add_argument('--train',type=int,nargs='+',default=[17,43,89])
    args=p.parse_args()
    episodes=range(args.first,args.first+args.episodes)
    fields=['method','train_seed','reset_seed','success','steps','max_coverage','end_coverage']
    with open('distill.csv','w',newline='') as f:
        out=csv.writer(f);out.writerow(fields)
        out.writerows(evaluate('teacher',0,episodes))
        for seed in args.train:
            for method in ('wide','mixed'):
                out.writerows(evaluate(method,seed,episodes))
                f.flush()
