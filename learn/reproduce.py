"""
Visual trajectory regression for two ACT simulation tasks. No ACT network used.
Reproduction: Python 3.12, Debian 13, EGL (Mesa), Linux x86_64, FFmpeg 7.1.6
pip install numpy==2.3.5 pyarrow==25.0.1 mujoco==3.3.7 pillow
MUJOCO_GL=egl OPENBLAS_NUM_THREADS=1 python reproduce.py
Use a new empty folder. Downloads MIT/Apache-2.0 public sources from ACT & LeRobot.
Expect ~1 GB scratch including local pose caches; about 6-12 min on five CPU cores.
Results: runs.csv, per-task quantized/deflated poses (*.dat), held out action errors.
Published CSV contains both start and delayed observations for all ablation rows;
the control branches only use the observations specified in the algorithm.
Camera, codec or physics versions can vary across systems. Reuse published u,v columns
by saving the published CSV as reference.csv to isolate the policy & physics rerun.
"""
import urllib.request, hashlib, subprocess, zipfile, os, sys
os.environ.setdefault('MUJOCO_GL','egl')
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np,pyarrow.parquet as pq,mujoco as mj
from pathlib import Path
import time
q0=[0,-.96,1.16,0,-.3,0,.02239,-.02239]*2
def read(t):
 a=np.concatenate([np.array(pq.read_table(p)['action'].to_pylist()) for p in sorted(Path('.').glob(t+'*.parquet'))])
 v=np.fromfile(t+'.raw',np.uint8).reshape(50,480,640,3)
 return a.reshape(50,400,14),np.array([color(im,t) for im in v])
def color(im,t):
 r,g,b=im.astype('int16').transpose(2,0,1)
 def find(c):
  y,x=np.where(c>100)
  return [x.mean()+.5,y.mean()+.5]
 return np.array([find(r-b),find(b-r) if t=='insertion' else [320,240]])
def controls(a):
 b=a[:,[0,1,2,3,4,5,6,6,7,8,9,10,11,12,13,13]].copy()
 b[:,[6,14]]=b[:,[6,14]]*.03956+.01844
 b[:,[7,15]]=-b[:,[6,14]]
 return b
def initial(t,seed):
 r=np.random.default_rng(seed);return np.array([[r.uniform(.1 if t=='insertion' else 0,.2),r.uniform(.4,.6)],[r.uniform(-.2,-.1),r.uniform(.4,.6)] if t=='insertion' else [0,.6]])
def vis(x):
 return (x-[0,.6])*[1,-1]*240/(np.tan(np.radians(39))*.75)+[320,240]
def model(t):
 return mj.MjModel.from_xml_path(f'act-main/assets/bimanual_viperx_{t}.xml')
def reset(m,d,x):
 mj.mj_resetData(m,d)
 d.qpos[:16]=q0;d.ctrl[:]=q0
 d.qpos[16:19]=[*x[0],.05]
 if m.nq==30:d.qpos[23:26]=[*x[1],.05]
 mj.mj_forward(m,d)
def Phi(z,p):
 i,j=((z-[320,240])/50).T
 return np.stack([i**k*j**(n-k) for n in range(p+1) for k in range(n+1)],axis=-1)
def train(x,a,p):
 w=[]
 for i in [1,0]:
  f=Phi(x[:,i],p); w.append(np.linalg.solve(f.T@f+np.eye(f.shape[1])*.00001,f.T@a[:,:,7*(1-i):7*(2-i)].reshape(len(a),-1)))
 def predict(u):
  return np.concatenate([(Phi(u[i],p)@w[1-i]).reshape(400,7) for i in [1,0]],axis=1)
 return predict

from PIL import Image
def seq(t,start,n,save=False):
 m=model(t);d=mj.MjData(m);m.vis.quality.offsamples=0;m.vis.quality.shadowsize=0;m.light_castshadow[:]=False
 arr=[]
 with mj.Renderer(m,480,640) as rt:
  trainA,trainX=read(t);P=train(trainX[:40],trainA[:40],4)
  for seed in range(start,start+n):
   x=initial(t,seed)
   reset(m,d,x);rt.update_scene(d,camera='top');b=rt.render();a=color(b,t)
   c=controls(P(a))
   for i in range(35):
    if i==25:
     d.qpos[17]+=.035*(1 if x[0,1]<.5 else -1)
     mj.mj_forward(m,d)
    d.ctrl[:]=c[i];mj.mj_step(m,d,nstep=10)
   rt.update_scene(d,camera='top');b=rt.render()
   after=(color(b,t)-[320,240])*np.array([.79/.75 if t=='insertion' else .78/.75,.778/.75])[:,None]+[320,240]
   if save and seed%10==0:Image.fromarray(b).save(t+str(seed)+'.jpg')
   x[0,1]+=.035*(1 if x[0,1]<.5 else -1)
   arr.append([a,after,vis(x)])
 print(t,'RMS, max',np.sqrt(np.mean(np.square(np.array(arr)[:,1]-np.array(arr)[:,2]),axis=0)),np.max(np.abs(np.array(arr)[:,1]-np.array(arr)[:,2]),axis=0))
 np.save(t+str(start)+'.npy',arr)

import csv,multiprocessing as mp
def nearest(x,a,u):
 return np.hstack([a[np.argmin(((x[:,i]-u[i])**2).sum(axis=1)),:,sl] for i,sl in [(1,slice(7)),(0,slice(7,14))]])
def score(m,d,x,a,t,move):
 reset(m,d,x)
 c=controls(a);q=[d.qpos.copy()]
 if t=='insertion':
  pin=m.geom('pin').id; peg=m.geom('red_peg').id
 else:
  peg=m.geom('red_box').id;pin=m.geom('vx300s_left/10_left_gripper_finger').id
 desk=m.geom('table').id
 ht=0;first=-1;strict=0; lift=-1
 for i in range(400):
  if i==25 and move:
   d.qpos[17]+=.035*(1 if x[0,1]<.5 else -1)
   mj.mj_forward(m,d)
  d.ctrl[:]=c[i];mj.mj_step(m,d,nstep=10);mj.mj_forward(m,d)
  q.append(d.qpos.copy())
  if i>=130 and d.qpos[18]>.08 and (m.nq==23 or d.qpos[25]>.08) and lift<0: lift=i+1
  if i<130: continue
  if first<0:
   hit=any((a1==peg and b1==pin) or (a1==pin and b1==peg) for a1,b1 in d.contact.geom)
   if hit and (t=='insertion' or not any({a1,b1}=={peg,desk} for a1,b1 in d.contact.geom)):
    first=i+1
  if i>=375 and d.qpos[18]>.08:
   if t=='insertion' and d.qpos[25]>.08:
    # Express the centre of the peg tip in socket frame
    diff=d.xmat[m.body('socket').id].reshape(3,3).T@(d.qpos[16:19]-d.qpos[23:26]-.06*d.xmat[m.body('peg').id].reshape(3,3)[:,0])
    strict+=bool(.025<diff[0]<.05 and np.max(np.abs(diff[1:]))<.009)
   elif t=='transfer_cube': strict+=bool(d.qpos[16]<-.04 and any({a1,b1}=={peg,pin} for a1,b1 in d.contact.geom))
 return [lift,first,int(first>=0),strict,int(strict>=20)],np.array(q)
def run(task):
 t,start,n,obs0=task; a,x=read(t);m=model(t);d=mj.MjData(m); rows=[]; paths=[]
 P=train(x[:40],a[:40],4);L=train(x[:40],a[:40],1)
 obs=np.load(t+str(obs0)+'.npy')
 for seed in range(start,start+n):
  xy=initial(t,seed);u,v=obs[seed-obs0,:2]
  a0=P(u);a1=P(v)
  for mode in ['nearest','affine','poly','blind','fresh','delay60','delay100','delay125']:
   if mode=='nearest':action=nearest(x[:40],a[:40],u)
   elif mode=='affine':action=L(u)
   elif mode in ('poly','blind'):action=a0
   else:
    delay=0 if mode=='fresh' else int(mode[5:])
    f=np.clip((np.arange(400)-35-delay+1)/20.,0,1)[:,None]
    action=a0+(a1-a0)*(f*f*(3-2*f))
   res,q=score(m,d,xy,action,t,mode not in ('nearest','affine','poly'))
   rows.append([t,seed,mode,*xy.flatten(),*u.flatten(),*v.flatten(),*res]);paths.append(q)
 return rows,np.stack(paths)
def sweep(start,n,workers):
 tasks=[(t,s,5,start) for t in ('insertion','transfer_cube') for s in range(start,start+n,5)]
 with mp.Pool(workers) as pool,open('runs.csv','w',newline='') as f:
  w=csv.writer(f,lineterminator='\n'); w.writerow('task seed policy redX redY blueX blueY uRed vRed uBlue vBlue uRed35 vRed35 uBlue35 vBlue35 liftFrame hitFrame hit stableFrames stable'.split())
  for (t,s,_,_),(rows,paths) in zip(tasks,pool.imap(run,tasks)):
   w.writerows(rows);f.flush();np.save(t+'_'+str(s)+'.npy',paths);print(t,s,paths.shape,np.array([r[-3] for r in rows]).reshape(-1,8).sum(axis=0),np.array([r[-1] for r in rows]).reshape(-1,8).sum(axis=0),flush=True)

import csv,json,zlib
out=Path('.')
def convert():
 m=model('insertion')
 arrays=[]
 desc={}
 for i in range(1,12):
  p=m.mesh_vert[m.mesh_vertadr[i]:m.mesh_vertadr[i]+m.mesh_vertnum[i]]
  f=m.mesh_face[m.mesh_faceadr[i]:m.mesh_faceadr[i]+m.mesh_facenum[i]]
  arrays.extend([np.rint(p*100000).astype('<i2').tobytes(),f.astype('<u2').tobytes()]);desc[i]=[len(p),len(f)]
 meta=dict(mesh=desc,bodies=[],geoms=[])
 for i in range(3,25):
  j=int(m.body_jntadr[i]); meta['bodies'].append([i,int(m.body_parentid[i]),m.body_pos[i].tolist(),m.body_quat[i].tolist(),j,m.jnt_axis[j].tolist()])
 for i in range(1,23):
  meta['geoms'].append([i,int(m.geom_bodyid[i]),m.geom_pos[i].tolist(),m.geom_quat[i].tolist(),int(m.geom_dataid[i])])
 blob=json.dumps(meta,separators=(',',':')).encode()
 (out/'robot.dat').write_bytes(len(blob).to_bytes(4,'little')+blob+b' '*(len(blob)%2)+b''.join(arrays))
def pack(task):
 traces=np.concatenate([np.load(f'{task}_{s}.npy') for s in range(8000,8100,5)])
 # 0.5 s shift t=25, keep frames 25 & 26 separate
 idx=sorted(set(range(0,401,4))|{25,26})
 traces=traces[:,idx]
 scales=np.array(([10000]*6+[250000]*2)*2+[10000]*3+[30000]*4+([10000]*3+[30000]*4 if task=='insertion' else []))
 q=np.rint(traces*scales)
 print(task,q.shape,np.abs(q).max(),np.abs(q).max(axis=(0,1)))
 assert np.abs(q).max()<=32767
 q=q.astype('<i2')
 delta=np.diff(q,axis=1,prepend=np.zeros_like(q[:,:1]))
 assert np.all(np.cumsum(delta,axis=1).astype('<i2')==q)
 (out/f'{task}.dat').write_bytes(zlib.compress(delta.transpose(0,2,1).tobytes(),9))

def download(url, file, sha=None):
 if not Path(file).is_file():
  print('Downloading', file,flush=True)
  urllib.request.urlretrieve(url,file)
 if sha and hashlib.sha256(Path(file).read_bytes()).hexdigest()!=sha:raise ValueError('source hash mismatch '+file)
def collect():
 revs={'insertion':'8ab660912970111cbb26738b11458e6fc4a4aed1','transfer_cube':'c5467ba9059e4c65f27775ced212076980a173fb'}
 act='742c753c0d4a5d87076c8f69e5628c79a8cc5488'
 download('https://codeload.github.com/tonyzhaozh/act/zip/'+act, 'assets.zip')
 with zipfile.ZipFile('assets.zip') as z:
  for name in z.namelist():
   if name.startswith('act-'+act+'/assets/') and not name.endswith('/'):
    dst=Path('act-main/assets')/Path(name).name
    dst.parent.mkdir(parents=True,exist_ok=True)
    dst.write_bytes(z.read(name))
 hashes={'transfer_cube.mp4': 'e5ec22a4a4a42b7f987231694e32b37148b99e6e063a80d43f8fbfdb2f748024', 'insertion1.parquet': '0515a20b6eb63ab586be69db89e049b3650a987872baa654f59ef72545fa2d6c', 'transfer_cube.parquet': '4c74dc47dd06f33105116031d9024abaa1080847dbff99629be01a2d6367e441', 'insertion.mp4': 'c212a89aa259a37d2f1db854a86c6f988ca69d70f1e8d0a3ac87c16dc89c48c2', 'insertion2.parquet': '351c78b99a4829ce3718aaf6ee91988f59c901071ed785ab0920cb597deb899f', 'insertion.parquet': 'ca1ac794a57aedc45665c7406938790af55371f128dac91a5e2f117b082cc56e'}

 for t,rev in revs.items():
  hf='https://huggingface.co/datasets/lerobot/aloha_sim_'+t+'_scripted/resolve/'+rev+'/'
  for j in range(3 if t=='insertion' else 1):
   name=t+(str(j) if j else '')+'.parquet'
   download(hf+f'data/chunk-000/file-{j:03d}.parquet',name,hashes[name])
  download(hf+'videos/observation.images.top/chunk-000/file-000.mp4',t+'.mp4',hashes[t+'.mp4'])
  subprocess.run(['ffmpeg','-loglevel','error','-threads','3','-i',t+'.mp4','-vf',r'select=not(mod(n\,400))','-fps_mode','passthrough','-f','rawvideo','-pix_fmt','rgb24','-y',t+'.raw'],check=True)
def fit_check(t):
 a,x=read(t)
 for f in [lambda u:nearest(x[:40],a[:40],u), train(x[:40],a[:40],1), train(x[:40],a[:40],4)]:
  err=abs(np.stack([f(u) for u in x[40:]])-a[40:])
  print(t,'held-out radians',err[:,:,[0,1,2,3,4,5,7,8,9,10,11,12]].mean())
def preview_data():
 # Small interactive example: one joint sampled at 10 Hz, never used as a training input in the full evaluation.
 db={}
 for t in ['insertion','transfer_cube']:
  a,x=read(t)
  db[t]={'points':np.round(x[:,0,:],5).tolist(),'angles':np.round(a[:,::5,7],7).tolist()}
 Path('demo.json').write_text(json.dumps(db,separators=(',',':')))
def main():
 if '--prepared' not in sys.argv:collect()
 for t in ['insertion','transfer_cube']:
  fit_check(t)
  if Path('reference.csv').is_file():
   rows=[row for row in csv.DictReader(open('reference.csv')) if row['task']==t and row['policy']=='fresh']
   obs=np.array([list(map(float,list(row.values())[7:15])) for row in rows]).reshape(100,2,2,2)
   np.save(t+'8000.npy',obs)
  else:
   seq(t,8000,100)
 preview_data()
 sweep(8000,100,5)
 convert()
 for t in ['insertion','transfer_cube']:
  pack(t)
if __name__=='__main__': main()
