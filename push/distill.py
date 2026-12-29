"""Supervised distillation of discrete PushT contact and continuous travel.

Each label is a contact index and stroke length, generated from a synthetic
pose query of the analytic teacher. These are neither trajectories nor
independent successful robot demonstrations. The student has no access to
the teacher scores, simulator internals, coverage or future states at test
time. A known-geometry perimeter route and inverse-PD executor remain in
both policies. No random seeds in the validation environment are used for
sampling synthetic poses. See refine.py for full baseline and dependencies.
"""
import os
for k in ['OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','NUMEXPR_NUM_THREADS']:
    os.environ[k]='1'
os.environ['PYGAME_HIDE_SUPPORT_PROMPT']='1'
from math import ceil, pi, sin, cos
import numpy as np
import torch
from torch import nn
torch.set_num_threads(1)
from refine import Refiner, P, U, L, S, OP, INV, D

CENTER=np.array([256.,256.])+np.array([-45.,45.])*.5**.5
def encode(d,angle,s):
    phase=2*pi*s/S[-1]
    return np.stack((d[...,0]/100,d[...,1]/100,angle*.52,np.sin(phase),np.cos(phase)),axis=-1)

def synthetic(method,seed,count=4096):
    """Generate candidate poses in the interior, using rejection at boundaries."""
    if method not in ('wide','mixed'): raise KeyError(method)
    rng=np.random.default_rng(seed)
    def batch(local):
        parts=[]
        while sum(len(a[0]) for a in parts)<count:
            s=rng.uniform(0,S[-1],count)
            if local:
                # isotropic perturbations of the target COM and yaw, in
                # the weighted metric ||(dx,dy,52*dyaw)||, radii 4..45.
                e=rng.normal(size=(count,3))
                e*=rng.uniform(4,45,size=(count,1))/np.linalg.norm(e,axis=1)[:,None]
                com=CENTER-e[:,:2];t=pi/4-e[:,2]/52
            else:
                com=rng.uniform(100,400,size=(count,2));t=rng.uniform(-pi,pi,count)
            c=np.cos(t);v=np.sin(t)
            goal=CENTER-com
            d=np.stack((goal[:,0]*c+goal[:,1]*v,-goal[:,0]*v+goal[:,1]*c),axis=1)
            angle=(pi/4-t+pi)%(2*pi)-pi
            # Keep the expanded perimeter (and hence T block and query
            # pusher position) inside the simulator workspace.
            shifts=P-[0,45]
            px=com[:,0,None]+c[:,None]*shifts[:,0]-v[:,None]*shifts[:,1]
            py=com[:,1,None]+v[:,None]*shifts[:,0]+c[:,None]*shifts[:,1]
            mask=((px>=16)&(px<=496)&(py>=16)&(py<=496)).all(1)
            parts.append([s[mask],d[mask],angle[mask]])
        return [np.concatenate(a)[:count] for a in zip(*parts)]
    broad=batch(False);fine=batch(True)
    if method=='mixed':
        for x,y in zip(broad,fine):x[1::2]=y[1::2]
    s,d,angle=broad
    # Same discrete candidate poses, lever arms, objective and clipping as
    # Refiner, vectorized across the synthetic queries. Teacher only.
    ds=(OP[:,5]-s[:,None]+S[-1]/2)%S[-1]-S[-1]/2
    C=np.column_stack([OP[:,2:4],OP[:,4]*52/3000])
    target=np.column_stack([d,52*angle])
    norm=np.linalg.norm(C,axis=1);dot=target@C.T
    merit=dot/norm/(1+abs(ds)/1500)
    j=merit.argmax(1)
    m=OP[j,4]
    length=np.clip(dot[np.arange(count),j]/norm[j]**2*(1+m*m/3000)*.97,.5,35.)
    return encode(d,angle,s),j,length/35

class Net(nn.Sequential):
    def __init__(self):
        super().__init__(nn.Linear(5,96),nn.SiLU(),nn.Linear(96,96),nn.SiLU(),nn.Linear(96,37))

def fit(method,seed,steps=3200,count=4096):
    x,j,stroke=synthetic(method,seed,count)
    x=torch.as_tensor(x,dtype=torch.float32)
    j=torch.as_tensor(j,dtype=torch.long)
    stroke=torch.as_tensor(stroke,dtype=torch.float32)
    torch.manual_seed(seed)
    net=Net()
    opt=torch.optim.AdamW(net.parameters(),lr=.003)
    scheduler=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.0001)
    for step in range(steps):
        i=torch.randint(count,(256,))
        out=net(x[i])
        loss=nn.functional.cross_entropy(out[:,:36],j[i])+6*nn.functional.mse_loss(out[:,36],stroke[i])
        opt.zero_grad(set_to_none=True)
        loss.backward();opt.step();scheduler.step()
    return net.eval()

class Student(Refiner):
    """Use only learned stroke decisions; reuse static geometry and controller."""
    def __init__(self,net):
        super().__init__()
        self.net=net
        self.plans=[]
    @torch.no_grad()
    def plan(self,x):
        p,b,t=x[:2],x[2:4],x[4]
        R=np.array([[cos(t),-sin(t)],[sin(t),cos(t)]])
        a=(p-b)@R
        err=(pi/4-t+pi)%(2*pi)-pi
        d=(CENTER-b)@R-[0,45]
        h=np.clip(((a-P)*U).sum(1),0,L)
        pts=P+U*h[:,None];i=np.argmin(np.linalg.norm(pts-a,axis=1))
        s=S[i]+h[i]
        out=self.net(torch.as_tensor(encode(d,err,s),dtype=torch.float32))
        j=int(out[:36].argmax())
        advance=float(np.clip(out[36].item()*35,.5,35.))
        self.plans.append((j,advance))
        point,n=OP[j,:2],OP[j,2:4]
        ds=(OP[j,5]-s+S[-1]/2)%S[-1]-S[-1]/2
        way=[pts[i]]
        if ds>=0:
            way.extend(P[z%8] for z in range(16) if s+1e-6<S[z%8]+(z//8)*S[-1]<s+ds-1e-6)
        else:
            way.extend(P[z%8] for z in reversed(range(-8,8)) if s+ds+1e-6<S[z%8]+(z//8)*S[-1]<s-1e-6)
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
