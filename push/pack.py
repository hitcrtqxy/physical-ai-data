"""Run in the experiment output directory. All 600 rollouts, no raw demonstrations.
Little-endian. 200 offsets (plus sentinel), then 6 16-bit values per step
[agent x, agent y, T x, T y, angle, coverage]. See replay.mjs for decoder.
"""
from pathlib import Path
import csv,json,struct
import numpy as np
results=list(csv.DictReader(open('results.csv')))
assert len(results)==600
for rep in [17,43,89]:
    sets=[json.loads(Path(f'{name}-{rep}.json').read_text()) for name in ['uniform','edge']]
    chunks=[];ofs=[0]
    for k in range(3000,3100):
        assert sets[0][str(k)][0]==sets[1][str(k)][0]
        for m,j in enumerate(sets):
            traj=np.array(j[str(k)])
            a=next(v for v in results if int(v['train_seed'])==rep and int(v['reset_seed'])==k and v['method']==['uniform','edge'][m])
            assert len(traj)==1+int(a['steps'])
            assert abs(np.max(traj[1:,-1])-float(a['max_coverage']))<1e-6
            assert (float(a['max_coverage'])>.95)==bool(int(a['success']))
            vals=np.rint(traj*np.array([32,32,32,32,10000,60000]))
            assert vals[:,:4].min()>-32768 and vals[:,:4].max()<32768
            assert vals[:,4:].min()>=0 and vals[:,4:].max()<=65535
            chunks.append(vals.astype('<u2').tobytes())
            ofs.append(ofs[-1]+len(chunks[-1]))
    Path(f'{rep}.bin').write_bytes(struct.pack('<201I',*ofs)+b''.join(chunks))
