"""Learn a bank of 36 local linear models from adjacent demonstration states.
Known object geometry, COM, PD model and goal. No simulator calls to choose actions.
"""
from refine import *
import numpy as np
import zarr
from math import pi
def local(d,t):
    c,s=np.cos(t),np.sin(t)
    return np.stack([d[...,0]*c+d[...,1]*s,-d[...,0]*s+d[...,1]*c],axis=-1)
def read():
 d=zarr.open('pusht/pusht_cchi_v7_replay.zarr', mode='r')
 e=d['meta/episode_ends'][:].astype(int)
 x=d['data/state'][:].astype('float64')
 j=np.arange(len(x)-1)
 j=j[~np.isin(j+1,e)]
 z,w=x[j],x[j+1]
 p=local(z[:,:2]-z[:,2:4],z[:,4]);p1=local(w[:,:2]-w[:,2:4],w[:,4])
 angle=(w[:,4]-z[:,4]+pi)%(2*pi)-pi
 disp=local(w[:,2:4]-z[:,2:4],z[:,4]+angle/2)
 return (p+p1)/2,angle,disp,np.searchsorted(e,j,side='right'),d['data/n_contacts'][:].ravel()[j],p,p1,local(w[:,:2]-z[:,:2],z[:,4]+angle/2)
class Local(Refiner):
 def __init__(self,forward):
  super().__init__(); self.forward=forward; self.calls=0; self.decisions=[]
 def __call__(self,x):
  self.calls+=1
  return super().__call__(x)
 def plan(self,x):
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
  # Estimated COM displacement and scaled yaw per unit push.
  # Score progress toward target COM and wrapped yaw by a first-order
  # projection, mildly discounting long repositioning routes.
  w=52.
  C=self.forward
  target=np.array([*d,w*err])
  norm=np.linalg.norm(C,axis=1);dot=C@target
  merit=dot/norm/(1+abs(ds)/1500)
  j=merit.argmax()
  point,n=OP[j,:2],OP[j,2:4]
  self.decisions.append([self.calls,int(j)])
  advance=np.clip(dot[j]/norm[j]**2*.97,.5,35.)
  # Route around the shorter side, then push inwards by the stroke.
  # Clearance is a nominal allowance, not a proof of collision avoidance.
  way=[pts[i]]
  if ds[j]>=0:
   way.extend(P[z%8] for z in range(16) if s+1e-6<S[z%8]+(z//8)*S[-1]<s+ds[j]-1e-6)
  else:
   way.extend(P[z%8] for z in reversed(range(-8,8)) if s+ds[j]+1e-6<S[z%8]+(z//8)*S[-1]<s-1e-6)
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
def train(dist=6,count=206):
 p,t,d,idx,c,a,b,u=read()
 # change of origin to COM, in the average orientation frame
 d[:,0]-=90*np.sin(t/2)
 y=np.c_[d,52*t]
 out=[]
 for pt,n in zip(OP[:,:2],OP[:,2:4]):
  anchor=pt+8*n
  err=np.linalg.norm(p-anchor,axis=1)
  stride=u@n
  ok=(stride>1)&(stride<18)&(np.linalg.norm(d,axis=1)>.25)&(abs(t)<.18)&(idx<count)
  weights=np.exp(-.5*(err/dist)**2)*ok
  # weighted linear regression
  out.append((weights*stride)@y/np.sum(weights*stride**2))
 return np.array(out)
