import zarr,numpy as np, shapely
from shapely.geometry import Polygon
p=np.array([[-60,0],[-60,30],[-15,30],[-15,120],[15,120],[15,30],[60,30],[60,0]])
def geom(x,y,a):
 c,s=np.cos(a),np.sin(a)
 return Polygon(p@np.array([[c,s],[-s,c]])+[x,y])
g=geom(256,256,np.pi/4)
D=zarr.open('pusht/pusht_cchi_v7_replay.zarr',mode='r')
ends=D['meta/episode_ends'][:]
x=D['data/state'][:].astype(float)
a=np.array([g.intersection(geom(*p[2:])).area/g.area for p in x])
b=np.array([a[i:j].max() for i,j in zip([0,*ends[:-1]],ends)])
print(a.max(),(a>.95).sum(),(b>.95).sum(),len(b),np.quantile(b,[0,.1,.5,.9,1]),(a[ends-1]>.95).sum())
import gymnasium as gym, gym_pusht
env=gym.make('gym_pusht/PushT-v0',obs_type='state')
env.reset(seed=123)
# Compare simulator geometry without resetting / stepping into training states.
p0=env.unwrapped.block
for idx in np.arange(0,len(x),11):
 p0.angle=float(x[idx,4]);p0.position=x[idx,2:4].tolist()
 assert abs(env.unwrapped._get_coverage()-a[idx])<1e-6
print('geometry checked')
import csv
results=list(csv.DictReader(open("results.csv")))
for th in [.75,.80,.85,.90,.95]:
 print(th,(b>th).sum(),(np.array([float(i['max_coverage']) for i in results]).reshape(3,2,100)>th).sum((0,2)))
np.savetxt('demo_max.csv',np.c_[np.arange(len(b)),b],delimiter=',',header='episode,max_recorded_coverage',comments='',fmt=['%d','%.10f'])
scores=np.array([int(r['success']) for r in results]).reshape(3,2,100)
delta=(scores[:,1]-scores[:,0]).mean(0)
print('paired 95% interval, resampling resets only', np.quantile(np.random.default_rng(42).choice(delta,(10000,100)).mean(1),[.025,.975]))
for method in ('uniform','edge'):
 from experiment import select
 n=np.array(D['data/n_contacts'][:]).ravel()
 examples=[]
 for start,stop in zip([0,*ends[:-1]],ends):
  c=n[start:stop]
  switches=np.flatnonzero((c[1:]>0)!=(c[:-1]>0))+1
  examples.extend(np.any(np.abs(switches-j)<=1) for j in select(c,method))
 print(method,'near transitions',sum(examples),'/',len(examples))
