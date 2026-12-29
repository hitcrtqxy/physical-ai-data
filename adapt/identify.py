"""Gym-PushT experiment on adaptation to unobserved rotational inertia.

Place refine.py from the neighbouring push/ directory beside this file. Install
numpy, gymnasium, gym-pusht, pymunk, pygame, opencv-python-headless and shapely
at the versions in push/requirements.txt. Run python identify.py with CPython
3.12. No demonstration download, learned weights or GPU needed.

K = I / mass, in squared simulation distance units. The simulator modification
is one setting of the block moment, AFTER the normal reset. All six policies
see only the standard five-dimensional observation. Only the deliberately
informed control gets the true K as an extra constructor argument.
"""
import os
for name in ["OPENBLAS_NUM_THREADS","MKL_NUM_THREADS","OMP_NUM_THREADS"]:
    os.environ[name]="1"
os.environ["PYGAME_HIDE_SUPPORT_PROMPT"]="1"
import csv
import struct
from concurrent.futures import ProcessPoolExecutor
from math import ceil, cos, pi, sin, log, exp
import gymnasium as gym
import gym_pusht
import numpy as np
from refine import Refiner, OP, P, L, S, U, INV, D

# Calibration on the same development starts as the exploratory pilot.
LEVELS = (150,300,750,1500,3000)
DEV = range(7100,7130)
FIXED = range(7300,7400)
FRESH = range(7400,7500)
METHODS = ('base36','learn36','base44','tuned44','learn44','known44')

def extended():
    # New sites on the stem get the existing corner as an extra waypoint.
    extras=[]
    for q in OP:
        if q[1]==54:
            for y in (45.5,48):
                p=q.copy()
                p[1]=y
                p[4]=-(y-45)*p[2]
                p[5]+=p[2]*(54-53)
                extras.append(p)
        if q[0]==0 and abs(q[3])==1:
            for x in (-3,3):
                p=q.copy()
                p[0]=x
                p[4]=x*p[3]
                p[5]+=x*p[3]
                extras.append(p)
    return np.vstack([OP,extras])

MORE=extended()
assert MORE.shape==(44,6)

def center(x):
    return x[2:4]+[-45*sin(x[4]),45*cos(x[4])]

def estimate(z,x):
    # Approximate one frictionless push and small, damped rotation.
    # Average lever (COM to pusher center) crossed with COM displacement,
    # divided by wrapped angle change. Reject tiny motion or wild estimates.
    u,v=center(z),center(x)
    d=v-u
    yaw=(x[4]-z[4]+pi)%(2*pi)-pi
    lever=(x[:2]+z[:2]-v-u)/2
    if np.linalg.norm(d)>.15 and abs(yaw)>.005:
        k=(lever[0]*d[1]-lever[1]*d[0])/yaw
        if 10<k<10000:
            return k
    return None

class Policy(Refiner):
    def __init__(self,guess=3000,adaptive=False,extended=True):
        super().__init__()
        self.K=guess
        self.adaptive=adaptive
        self.prev=None
        self.samples=[]
        self.options=MORE if extended else OP
        self.plan_event=0
        self.obtained=False

    def __call__(self,x):
        self.obtained=False
        self.plan_event=0
        if self.adaptive and self.prev is not None:
            v=estimate(self.prev,x)
            if v is not None:
                self.samples.append(v)
                self.obtained=True
                self.K=np.median(self.samples)
        self.prev=x.copy()
        return super().__call__(x)

    # Original analytic planner, with variable K and optional near-axis sites.
    # An existing plan is never interrupted.
    def plan(self,x):
        OP=self.options
        p,b,t=x[:2],x[2:4],x[4];R=np.array([[cos(t),-sin(t)],[sin(t),cos(t)]])
        a=(p-b)@R
        err=((pi/4-t+pi)%(2*pi))-pi
        center=np.array([256-45*.5**.5,256+45*.5**.5])
        d=(center-b)@R-[0,45]
        # Project agent onto the nearest edge of the expanded perimeter.
        h=np.clip(((a-P)*U).sum(1),0,L)
        pts=P+U*h[:,None];i=np.argmin(np.linalg.norm(pts-a,axis=1))
        s=S[i]+h[i]
        ds=(OP[:,5]-s+S[-1]/2)%S[-1]-S[-1]/2
        # For a frictionless normal impulse, yaw / translation = moment / I.
        # Score progress toward target COM and wrapped yaw by a first-order
        # projection, mildly discounting long repositioning routes.
        w=52.
        C=np.column_stack([OP[:,2:4],OP[:,4]*w/self.K])
        target=np.array([*d,w*err])
        norm=np.linalg.norm(C,axis=1); dot=C@target
        merit=dot/norm/(1+abs(ds)/1500)
        j=merit.argmax()
        self.plan_event=int(j)+1
        point,n,m=OP[j,:2],OP[j,2:4],OP[j,4]
        # Contact-point translation adds the rotational contribution m² / I.
        advance=np.clip(dot[j]/norm[j]**2*(1+m*m/self.K)*.97,.5,35.)
        # Route around the shorter side, then push inwards by the stroke.
        # Clearance is a nominal allowance, not a proof of collision avoidance.
        way=[pts[i]]
        if ds[j]>=0:
            way.extend(P[z%8] for z in range(16) if s+1e-6<S[z%8]+(z//8)*S[-1]<s+ds[j]-1e-6)
        else:
            way.extend(P[z%8] for z in reversed(range(-8,8)) if s+ds[j]+1e-6<S[z%8]+(z//8)*S[-1]<s-1e-6)
        if point[1]<53 and point[1]>45 and abs(point[0])==38:
            way.append(np.array([point[0],53]))
        way.extend([point,point+n*(D-15+advance)])
        for wp in way:
            goal=b+R@wp
            delta=goal-p
            if np.linalg.norm(delta)<.01: continue
            m=ceil(np.linalg.norm(delta)/60)
            for _ in range(m):
                v=delta/m
                self.q.extend(p+INV[:,None]*v)
                p=p+v
        self.q.append(goal)

def episode(env,seed,k,agent,collect=True):
    x,_=env.reset(seed=seed)
    block=env.unwrapped.block
    assert block.moment==3000 and block.mass==1
    block.moment=k
    start=x.copy()
    rows=[]
    peak=0.
    observed=-1
    replanned=-1
    previous=env.unwrapped._get_coverage()
    for t in range(300):
        action=agent(x)
        if agent.obtained and observed<0:
            observed=t
        if agent.plan_event and observed>=0 and replanned<0:
            replanned=t
        if collect:
            rows.append([*x,previous,agent.K,agent.plan_event,int(agent.obtained)])
        x,_,ok,end,info=env.step(action)
        previous=info['coverage']
        peak=max(peak,previous)
        if ok or end:
            break
    assert int(ok)==int(previous>.95)
    if collect:
        rows.append([*x,previous,agent.K,0,0])
    # End estimate is that used before the last issued action, no hindsight.
    return start,[int(ok),t+1,round(peak,9),round(previous,9),agent.K,observed,replanned,len(agent.samples)],rows

def environment():
    return gym.make("gym_pusht/PushT-v0",obs_type="state",max_episode_steps=300)

def calibrate(guess):
    env=environment()
    counts=[]
    for k in LEVELS:
        a=[episode(env,seed,k,Policy(guess),False)[1][:2] for seed in DEV]
        counts.append([guess,k,*np.sum(a,axis=0).tolist(),len(a)])
    env.close()
    print('dev',guess,'success,steps',np.sum(np.asarray(counts)[:,2:4],axis=0),flush=True)
    return counts

def pack(rows):
    # 16 bytes per sample: position x4, angle, coverage, estimate, site, sample.
    a=np.array(rows)
    b=np.rint(a[:,:7]*[32,32,32,32,10000,60000,5])
    assert np.abs(b[:,:4]).max()<32767
    assert b[:,4:].min()>=0 and b[:,4:].max()<=65535
    return b''.join(struct.pack('<hhhhHHHBB',*v,int(s[7]),int(s[8]))
                    for v,s in zip(b.astype('int32'),a))

def evaluate(pair):
    method,tuned=pair
    env=environment()
    data=[]
    offsets=[0]
    parts=[]
    for level in (*LEVELS,0):
        starts=FRESH if level==0 else FIXED
        for seed in starts:
            k=level or exp(np.random.default_rng(seed+94000).uniform(log(150),log(3000)))
            # 'known44' is an informed reference only. 'tuned44' uses the
            # same single development-selected value throughout every test.
            prior=k if method=='known44' else tuned if method=='tuned44' else 3000
            agent=Policy(prior,method.startswith('learn'),method.endswith('44'))
            x,summary,rows=episode(env,seed,k,agent)
            data.append([method,level,seed,k,*summary,*x])
            parts.append(pack(rows))
            offsets.append(offsets[-1]+len(parts[-1]))
        print(method,level,np.mean([z[4:6] for z in data[-100:]],axis=0),flush=True)
    env.close()
    with open(method+'.bin','wb') as f:
        f.write(struct.pack('<601I',*offsets))
        f.writelines(parts)
    return data

def write(name,header,rows):
    with open(name,'w',newline='') as f:
        w=csv.writer(f)
        w.writerow(header.split())
        w.writerows(rows)

if __name__=='__main__':
    with ProcessPoolExecutor(max_workers=2) as pool:
        dev=list(pool.map(calibrate,LEVELS))
        write('calibration.csv','assumed_K actual_K successes total_steps trials',
              (r for rows in dev for r in rows))
        # Lowest total steps counting every timeout as 300. Ties by smaller K.
        tuned=min((sum(r[3] for r in rows),rows[0][0]) for rows in dev)[1]
        print('fixed prior selected by mean cost',tuned,flush=True)
        trials=list(pool.map(evaluate,[(method,tuned) for method in METHODS]))
    starts={}
    for rows in trials:
        for r in rows:
            assert starts.setdefault(r[2],r[-5:])==r[-5:]
    write('episodes.csv',
          'policy level seed actual_K success steps peak final estimate first_measure first_replan n_measure pusher_x pusher_y block_x block_y angle',
          (r for rows in trials for r in rows))
