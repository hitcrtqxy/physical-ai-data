"""Rebuild the HO-Cap / HAND Witness proximity trace. Requires Python 3, numpy, scipy.
Usage: python3 generate_dist.py [site-directory]
No learned contact inference. Each hand is evaluated independently; missing = null.
"""
import json
import sys
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation


TIPS = [4, 8, 12, 16, 20]

def dot(a,b):
    return np.einsum("...i,...i->...",a,b)

def closest(points, triangles):
    """Exact unsigned point-to-triangle distance, in mesh coordinates (m).
    Test the perpendicular projection when inside; otherwise the closest point
    lies on one of the closed edges. No vertex-only approximation.
    """
    a,b,c = np.moveaxis(triangles,1,0)
    ab,ac = b-a,c-a
    n = np.cross(ab,ac)
    n2 = dot(n,n)
    assert (n2>0).all(), "Degenerate triangle"
    starts = (a,b,c)
    ends = (b,c,a)
    answer = []
    for i in range(0,len(points),32):
        p = points[i:i+32,None,:]
        v = p-a
        h = dot(v,n)/n2
        u = dot(np.cross(v,ac),n)/n2
        w = dot(np.cross(ab,v),n)/n2
        inside = (u>=0)&(w>=0)&(u+w<=1)
        dist2 = np.where(inside,h*h*n2,np.inf)
        best = p-h[:,:,None]*n
        for s,e in zip(starts,ends):
            edge = e-s
            t = np.clip(dot(p-s,edge)/dot(edge,edge),0,1)
            q = s + t[:,:,None]*edge
            d2 = dot(q-p,q-p)
            best = np.where((d2<dist2)[:,:,None],q,best)
            dist2 = np.minimum(dist2,d2)
        answer.append(best[np.arange(len(p)),dist2.argmin(axis=1)])
    return np.concatenate(answer,axis=0)

def build(site):
    folder = site/'data'/'hand'
    data = json.loads((folder/'sample.json').read_text(encoding='utf8'))
    mesh = json.loads((folder/'bottle.json').read_text(encoding='utf8'))
    tri = np.asarray(mesh['vertices'])[mesh['faces']]
    rows = data['rows']
    assert len(rows)==360 and all(r['src']==i for i,r in enumerate(rows))
    out = [dict(l=None,r=None) for _ in rows]
    for side in ('left','right'):
        ids = [i for i,r in enumerate(rows) if r[side] is not None]
        R = Rotation.from_quat([rows[i]['objectQuat'] for i in ids]).as_matrix()
        t = np.asarray([rows[i]['object'] for i in ids])
        x = np.asarray([rows[i][side] for i in ids])[:,TIPS,:]
        assert np.isfinite(x).all()
        local = (x-t[:,None,:])@R
        q = closest(local.reshape(-1,3),tri).reshape(local.shape)
        world = q@np.swapaxes(R,1,2)+t[:,None,:]
        surface = np.linalg.norm(x-world,axis=2)*1000
        origin = np.linalg.norm(x-t[:,None,:],axis=2)*1000
        for h,f in enumerate(ids):
            i = surface[h].argmin()
            j = origin[h].argmin()
            out[f][side[0]] = dict(d=round(float(surface[h,i]),3),i=TIPS[i],
                                   p=world[h,i].round(7).tolist(),
                                   o=round(float(origin[h,j]),3),j=TIPS[j])
    target = site/'relay-data.json'
    target.write_text(json.dumps(out,allow_nan=False,separators=(',',':'))+'\n',encoding='utf8')
    print(f'{target} · {len(out)} frames · {sum(x is not None for r in out for x in r.values())} hands')

if __name__=='__main__':
    build(Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parent)
