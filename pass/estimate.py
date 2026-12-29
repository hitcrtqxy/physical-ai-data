"""Run from this directory with NumPy + SciPy. All distances in metres.
Input: HO-Cap Right-to-world camera transform and HAND prediction sequence.
One object pose at f65, then only hand joints drive the virtual bottle.
All other reference object poses are used solely for diagnostics."""
from pathlib import Path
import json, numpy as np
from scipy.spatial.transform import Rotation as R
root=Path(__file__).resolve().parent
j=json.loads((root/'../hand-motion.json').read_text())['rows']
k=json.loads((root/'../data/hand/sample.json').read_text())['rows']
start=65
end=240
def pose(q,v):
    t=np.eye(4)
    t[:3,:3]=R.from_quat(q).as_matrix()
    t[:3,3]=v
    return t
r=k[start]
ref=np.stack([pose(x['objectWorld'][:4],x['objectWorld'][4:]) for x in k])
camera=ref[start]@np.linalg.inv(pose(r['objectQuat'],r['object']))
hands=np.array([[x[s] for s in ['left','right']] for x in j])@camera[:3,:3].T+camera[:3,3]
def rigid(hand,frame,ids):
    p=hand[:,ids]
    z=p.mean(axis=1)
    v=p-z[:,None]
    u,_,vt=np.linalg.svd(v.transpose(0,2,1)@v[frame])
    u[:,:,2]*=np.linalg.det(u@vt)[:,None]
    rot=u@vt
    out=np.zeros((len(hand),4,4))
    out[:,:3,:3]=rot
    out[:,:3,3]=z-rot@z[frame]
    out[:,3,3]=1
    return out
def predict(swap,ids):
    right=rigid(hands[:,1],start,ids)@ref[start]
    left=rigid(hands[:,0],swap,ids)@right[swap]
    return np.concatenate([right[:swap],left[swap:]])
def report(p):
    d=np.linalg.norm((p-ref)[:,:3,3],axis=1)*1000
    a=np.rad2deg(R.from_matrix(ref[:,:3,:3].transpose(0,2,1)@p[:,:3,:3]).magnitude())
    return np.round([d[start:end+1].mean(),np.median(d[start:end+1]), d[end], a[start:end+1].mean()],2)
ids=[4,8,12,16,20]
def detect():
    for i in range(start+5,end):
        f=hands[i-5:i+1,:,ids]
        c=f.mean(axis=2)[-1]
        pairs=np.linalg.norm(f[:,0,:,None]-f[:,1,None,:],axis=3)
        if np.linalg.norm(c[0]-c[1])<.12 and pairs.std(axis=0).mean()<.002:
            return i
    raise ValueError()
def dump(t):
    return np.column_stack((t[:,:3,3],R.from_matrix(t[:,:3,:3]).as_quat())).round(9).tolist()
if __name__=='__main__':
    # L(f) @ inv(L(s)) moves the left fingertip frame from swap s to f.
    L,R0=[rigid(h,start,ids) for h in hands.transpose(1,0,2,3)]
    # Use a reference with flexed left hand to keep shape match in this chart.
    L=rigid(hands[:,0],detect(),ids)
    right=R0@ref[start]
    swap=detect()
    left=L@np.linalg.inv(L[swap])@right[swap]
    combined=np.concatenate([right[:swap],left[swap:]])
    d=np.linalg.norm(hands[:,0,ids].mean(1)-hands[:,1,ids].mean(1),axis=1)
    print('co-motion',swap,report(combined))
    print('right only',report(right))
    for n in [128,140,160,175,192,205]:
        print(n,report(np.concatenate([right[:n],(L@np.linalg.inv(L[n])@right[n])[n:]])))
    print('world',ref[160])
    (root/'poses.json').write_text(json.dumps({'camera':dump(camera[None])[0], 'switch':swap,'left':dump(L),'right':dump(right),'reference':dump(ref)},separators=(',',':')))
