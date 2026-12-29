"""Two-arm handover in MuJoCo. Python 3.12, mujoco 3.3.7 and numpy 2.3.5.
No trajectories, classifiers or model files required as inputs.
"""
from pathlib import Path
from math import atan2, hypot, acos, pi
import numpy as np
import mujoco as mj
import csv, sys
BASE_X=.545; BASE_Y=.124; BASE_Z=.135
LINK=.326; WRIST=.131; H=.186; OFFSET=.068; PICK_X=.224
CLOSE=.028; OPEN=.06; DT=.002
ROOT=Path(__file__).parent

def arm(k):
    x=(-1 if k=='L' else 1)*BASE_X
    return f"""
    <body name="{k}base" pos="{x} {BASE_Y} {BASE_Z}" gravcomp="1">
      <joint name="{k}0" axis="0 0 1"/>
      <geom type="cylinder" size=".057 .044" mass=".3"/>
      <body name="{k}upper" gravcomp="1">
       <joint name="{k}1" axis="0 -1 0"/>
       <geom type="capsule" fromto="0 0 0 {LINK} 0 0" size=".029" mass=".4"/>
       <body name="{k}lower" pos="{LINK} 0 0" gravcomp="1">
        <joint name="{k}2" axis="0 -1 0"/>
        <geom type="capsule" fromto="0 0 0 {LINK} 0 0" size=".026" mass=".31"/>
        <body name="{k}tool" pos="{LINK} 0 0" gravcomp="1">
         <joint name="{k}3" axis="0 -1 0"/>
         <geom type="cylinder" size=".035 .026" mass=".10"/>
         <body name="{k}hand" gravcomp="1">
          <joint name="{k}4" axis="0 0 1"/>
          <geom type="box" size=".026 .073 .018" pos="0 0 -.062" mass=".148"/>
          <body name="{k}a" gravcomp="1">
           <joint name="{k}5" axis="0 1 0" type="slide" armature=".01" damping=".4" range=".018 .067"/>
           <geom name="{k}fp" type="box" size=".017 .008 .021" pos="0 0 -{WRIST}" mass=".052" friction="1.3 .002 .0001"/>
          </body>
          <body name="{k}b" gravcomp="1">
           <joint name="{k}6" axis="0 -1 0" type="slide" armature=".01" damping=".4" range=".018 .067"/>
           <geom name="{k}fn" type="box" size=".017 .008 .021" pos="0 0 -{WRIST}" mass=".052" friction="1.3 .002 .0001"/>
          </body>
         </body>
        </body>
       </body>
      </body>
    </body>"""
def controls(k):
    return ''.join(f'<position joint="{k}{i}" kp="{p}" kv="{d}"/>' for i,(p,d) in enumerate([
        (720,18),(860,21),(560,11),(110,2.8),(50,1.4),(1200,12),(1200,12)]))
def xml():
    return f"""<mujoco model="relay">
  <compiler angle="radian"/>
  <option timestep="{DT}" integrator="implicitfast" cone="elliptic" impratio="10" tolerance="1e-9"/>
  <default>
    <joint damping=".18" armature=".01"/>
    <geom friction=".95 .003 .0001" solref=".006 1" solimp=".96 .995 .001" condim="4"/>
  </default>
  <worldbody>
    <geom name="desk" type="box" size=".64 .32 .025" pos="0 0 -.025"/>
    {arm("L")}
    {arm("R")}
    <body name="baton" pos="0 0 .03">
      <freejoint/>
      <geom name="part" type="box" size=".119 .026 .03" mass=".095"/>
    </body>
  </worldbody>
  <actuator>{controls("L")}{controls("R")}</actuator>
</mujoco>"""

def joint(x,y,z,k):
    dx=x-(-1 if k=='L' else 1)*BASE_X
    dy=y-BASE_Y
    dz=z+WRIST-BASE_Z
    yaw=atan2(dy,dx)
    if k=='R' and yaw>0: yaw-=2*pi
    radius=hypot(dx,dy)
    bend=acos(hypot(radius,dz)/(2*LINK))
    upper=atan2(dz,radius)+bend
    return np.array([yaw,upper,-2*bend,2*bend-upper,-yaw])

def blend(a,b,t,start,end):
    if t<=start: return a
    if t>=end: return b
    s=(t-start)/(end-start)
    return a+(b-a)*s*s*s*(10+s*(6*s-15))

def trial(seed,split='test'):
    gen=np.random.default_rng(seed)
    sx=gen.uniform(.186,.262)
    sy=gen.uniform(-.055,.055)
    x=gen.uniform(-.034,.034)
    y=gen.uniform(-.042,.042)
    delay=gen.uniform(0,.42)
    if split=='wide':
        x*=1.3
        y*=1.28
        delay*=1.72
    return np.array([sx,sy,x,y,delay])

def phi(x,y,z):
    a=x/.03
    b=y/.04
    c=(z-H)/.01
    return np.array([1.,a,b,c,a*b,b*c,c*a,a*a,b*b,c*c])

def expert(s):
    return joint(s[0]-OFFSET,s[1],s[2],'L')

def fit():
    r=np.random.default_rng(41)
    dataset=r.uniform([-.041,-.05,H-.01],[.041,.05,H+.01],(160,3))
    X=np.array([phi(*s) for s in dataset])
    Y=np.array([expert(s) for s in dataset])
    return np.linalg.solve(X.T@X+np.eye(X.shape[1])*.0001,X.T@Y)

MODES=('fixed','aim','wait','teacher','learn')
def static_features(history):
    return np.array([1]+[min(1,f/6) for f in history[-10:]])
def learn_gate(samples):
    # Supervised fit of the release command using the past 100 ms of contact signals.
    x,y=map(np.stack,zip(*samples)); v=np.zeros(x.shape[1])
    for _ in range(28):
        pred=1/(1+np.exp(-np.clip(x@v,-45,45)))
        v-=np.linalg.solve(x.T@((pred*(1-pred))[:,None]*x)+np.eye(v.size)*.01,x.T@(pred-y)+.01*v)
    return v

def run(m,d,w,seed,mode='sense',split='test',debug=False,gate=None,collect=None):
    mj.mj_resetData(m,d)
    sx,sy,x,y,delay=trial(seed,split)
    near=(sx+OFFSET,sy)
    reach=joint(-OFFSET,0,H+.145,'L')
    goal=expert([0,0,H])
    rstart=joint(*near,.185,'R')
    rpick=joint(*near,.03,'R')
    rup=joint(*near,H,'R')
    rhold=joint(x+OFFSET,y,H,'R')
    rback=joint(x+OFFSET,y,H+.15,'R')
    q0=np.r_[reach,OPEN,OPEN,rstart,OPEN,OPEN,sx,sy,.0301,1,0,0,0]
    d.qpos[:]=q0
    d.ctrl[:]=q0[:14]
    mj.mj_forward(m,d)
    ids={m.geom(k).id:i for i,k in enumerate(['Lfp','Lfn','Rfp','Rfn','desk'])}
    part=m.geom('part').id
    forces=np.zeros(5)
    force=np.zeros(6)
    release=None; consecutive=0; confirm=None; shared=None; delivered=0; collisions=set()
    target=joint(-PICK_X-OFFSET,0,H,'L')
    frames=[]
    measured=None
    history=[0.]*10
    for tick in range(544):
        t=tick/100
        if tick==232:
            measured=d.qpos[14:17].copy()
            if mode=='teacher':goal=expert(measured)
            elif mode!='fixed':
                goal=phi(*measured)@w
        if t<=.9:
            r=blend(rstart,rpick,t,.03,.54)
        elif t<1.51:
            r=blend(rpick,rup,t,.9,1.46)
        else:
            r=blend(rup,rhold,t,1.51,2.22)
        tt=t-delay
        l=blend(reach,goal,tt,2.37,2.93)
        lg=blend(OPEN,CLOSE,tt,2.98,3.20)
        rg=blend(OPEN,CLOSE,t,.59,.8)
        if release is None:
            if mode=='teacher':
                should=confirm is not None
                if collect is not None and t>=2.9:
                    collect.append((static_features(history),float(should)))
            elif mode=='learn':
                should=static_features(history)@gate>=0
            else:
                should=tick>=mode if isinstance(mode,int) else t>=(3.72 if mode=='wait' else 3.27)
            if should: release=t
        if release is not None:
            u=t-release
            rg=blend(CLOSE,OPEN,u,0,.17)
            r=blend(rhold,rback,u,.225,.60)
            if u>.345:
                l=blend(goal,target,u,.345,1.075)
        for i,q,g in [(0,l,lg),(7,r,rg)]:
            d.ctrl[i:i+5]=q
            d.ctrl[i+5:i+7]=g
        mj.mj_step(m,d,nstep=5)
        forces[:]=0
        for j,contact in enumerate(d.contact):
            g1,g2=contact.geom
            if g1!=part and g2!=part:
                if debug: collisions.add((int(g1),int(g2)))
                continue
            other=g1 if g2==part else g2
            if other in ids:
                mj.mj_contactForce(m,d,j,force)
                forces[ids[other]]+=force[0]
        left=min(forces[0],forces[1])>1.
        right=min(forces[2],forces[3])>1.
        overlap=left and right and d.qpos[16]>.1
        history.append(min(forces[:4]))
        if overlap:
            consecutive+=1
            if shared is None:shared=t+.01
            if consecutive==8 and confirm is None:confirm=t+.01
        else: consecutive=0
        valid=left and not right and abs(d.qpos[14]+PICK_X)<.037 and abs(d.qpos[15])<.035 and d.qpos[16]>.14 and forces[4]<.1
        delivered=(delivered+1) if valid else 0
        if tick%4==3:
            frames.append(np.r_[d.qpos.copy(),forces.copy()])
        if debug and (tick%20==0 or (305<tick<330 and tick%5==0)):
            print('%4.2f'%t,np.round(d.qpos[14:17],3),np.round(forces,2),d.qpos[5:7].round(3),d.qpos[12:14].round(3))
    if debug: print('collisions',collisions)
    return np.stack(frames), (seed,mode,x,y,delay,int(delivered>=25),shared,confirm,release)

def calibration(args):
    seed,split,subset=args
    samples=[]
    m=mj.MjModel.from_xml_string(xml()); d=mj.MjData(m)
    for i in range(seed,seed+subset):
        r=run(m,d,None,i,'teacher',split,collect=samples)[1]
        if r[8] is None:raise RuntimeError(r)
    return samples

def evaluate(args):
    mode,split,start,count,w,gate=args
    records=[]; paths=[]
    m=mj.MjModel.from_xml_string(xml()); d=mj.MjData(m)
    for seed in range(start,start+count):
        trace,record=run(m,d,w,seed,mode,split,gate=gate)
        records.append(record)
        paths.append(trace)
    return records,np.stack(paths)

def pack(traces,path):
    scales=np.array(([6000]*5+[250000]*2)*2+[10000]*3+[30000]*4+[50]*5)
    steps=np.rint(traces*scales)
    if not np.all(np.isfinite(steps)) or np.abs(steps).max()>32767:
        raise ValueError(np.abs(traces).max(axis=(0,1)))
    path.write_bytes(steps.astype('<i2').tobytes())

def branch(seed):
    rows=[];traces=[]
    m=mj.MjModel.from_xml_string(xml()); d=mj.MjData(m)
    for release_tick in range(300,421,4):
        trace,r=run(m,d,fit(),seed,release_tick,'wide' if seed>=13000 else 'test')
        rows.append(r);traces.append(trace)
    return rows,np.stack(traces)

def branches(workers):
    import multiprocessing as mp
    with mp.Pool(workers) as pool, open(ROOT/'timing.csv','w',newline='') as out:
        writer=csv.writer(out,lineterminator='\n')
        writer.writerow('seed release_tick shift_x_m shift_y_m delay_s success shared_s confirm_s release_s'.split())
        values=[]
        for rows,traces in pool.map(branch,[12001,12006,12000,13016]):
            values.append(traces);writer.writerows(rows)
        pack(np.concatenate(values),ROOT/'timing.bin')

def build(workers):
    import multiprocessing as mp
    with mp.Pool(workers) as pool:
        samples=sum(pool.map(calibration,[(1400+10*i,'train',10) for i in range(12)]),[])
        w=fit()
        gate=learn_gate(samples)
        print('demonstrations',len(samples),'frames')
        trials=[(mode,split,start,100,w,gate) for split,start in [('test',12000),('wide',13000)] for mode in MODES]
        with open(ROOT/'results.csv','w',newline='') as out:
            writer=csv.writer(out,lineterminator='\n')
            writer.writerow('seed mode shift_x_m shift_y_m delay_s success shared_s confirm_s release_s'.split())
            for (mode,split,_,count,_,_),(records,traces) in zip(trials,pool.imap(evaluate,trials)):
                writer.writerows(records)
                out.flush()
                print(split,mode,'successful',sum(r[5] for r in records),'mean release',np.mean([r[8] for r in records if r[8]]))
                pack(traces,ROOT/f'{mode}-{split}.bin')
    branches(workers)
    print('Finished')

if __name__=='__main__':
    build(int(sys.argv[1]) if len(sys.argv)>1 else 1)

