"""Deterministic state-feedback controller for the standard gym-pusht simulator.

Instantiate Refiner() once per episode, then call it with the current 5-vector
[agent_x, agent_y, block_x, block_y, block_angle]. It returns a 2-D absolute
PD target. The analytic baseline uses known simulator geometry, dynamics,
and fixed goal, but does not inspect simulator internals or score rollouts.
It replans after each push. Intermediate targets run open-loop. This is a
task-specific controller, not a trained policy or a transferable robot skill.
"""
import numpy as np
from math import pi, sin, cos, ceil
# Pusher center path around Minkowski-expanded T, with 8 px clearance
D=23.
P=np.array([[-60-D,-D],[60+D,-D],[60+D,30+D],[15+D,30+D],[15+D,120+D],[-15-D,120+D],[-15-D,30+D],[-60-D,30+D]])
T=np.roll(P,-1,axis=0)-P
L=np.linalg.norm(T,axis=1)
U=T/L[:,None]
S=np.r_[0,L.cumsum()]
N=np.column_stack([-U[:,1],U[:,0]])
# Choose 36 candidate centerline approaches along the eight sides. Each
# tuple stores its precontact waypoint, inward normal, moment arm about
# the center of mass (0,45), and arc length along the expanded perimeter.
opts=[]
for k,positions in enumerate([[-55,-45,-30,-15,0,15,30,45,55],[4,16,26],[40,48,55],[54,65,80,95,105,115],[-11,0,11],[54,65,80,95,105,115],[-55,-48,-40],[4,16,26]]):
 for v in positions:
  pt=P[k].copy();pt[k%2]=v
  rel=pt-[0,45]
  n=N[k];m=rel[0]*n[1]-rel[1]*n[0]
  opts.append([*pt,*n,m,S[k]+(pt-P[k])@U[k]])
OP=np.asarray(opts)
# Exact linear PD update of a kinematic pusher over 10 internal substeps.
# From rest, two consecutive targets p + INV[i]*delta should end at p+delta
# with zero velocity before clipping. The approximation deteriorates near
# walls, after clipped targets, and after a handover with residual velocity.
M=np.linalg.matrix_power([[.99,.008,.01],[-1,.8,1],[0,0,1]],10)
A=M[:2,:2];B=M[:2,2]
INV=np.linalg.inv(np.stack([A@B,B],axis=1))[:,0]
class Refiner:
 def __init__(self):
  self.q=None
 def __call__(self,x):
  x=np.asarray(x)
  # Brief initial hold also permits handover from a running controller.
  if self.q is None:
   self.q=[x[:2]]*3
  if not self.q:self.plan(x)
  return np.clip(self.q.pop(0),16.,496.)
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
  # For a frictionless normal impulse, yaw / translation = moment / I.
  # Score progress toward target COM and wrapped yaw by a first-order
  # projection, mildly discounting long repositioning routes.
  w=52.
  C=np.column_stack([OP[:,2:4],OP[:,4]*w/3000])
  target=np.array([*d,w*err])
  norm=np.linalg.norm(C,axis=1); dot=C@target
  merit=dot/norm/(1+abs(ds)/1500)
  j=merit.argmax()
  point,n,m=OP[j,:2],OP[j,2:4],OP[j,4]
  # Contact-point translation adds the rotational contribution m² / I.
  advance=np.clip(dot[j]/norm[j]**2*(1+m*m/3000)*.97,.5,35.)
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
