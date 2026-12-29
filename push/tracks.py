"""Pack all 2700 evaluations as 9 little-endian trajectory files. Validate
coverage and termination. Each file starts with 301 uint32 byte offsets."""
import csv,json,struct
import numpy as np
from pathlib import Path
rows=list(csv.DictReader(open("scores.csv")))
assert len(rows)==2700
starts={}
sets=np.array([int(r['success']) for r in rows]).reshape(9,-1)
diff=(sets[4::2]-sets[3::2]).mean(0)
print('mixed - wide',diff.mean(),np.quantile(np.random.default_rng(42).choice(diff,(10000,300)).mean(1),[.025,.975]))
for j in range(9):
 x=rows[300*j:300*(j+1)]
 name=x[0]['method']+'-'+x[0]['train_seed']
 data=json.loads(Path(name+'.json').read_text())
 parts=[]; offsets=[0]
 for r in x:
  key=r['reset_seed']; path=np.array(data[key])
  a=path[1:,5]
  assert np.all(path[0]==starts.setdefault(key,path[0]))
  assert int(key)==4999+len(offsets)
  assert len(a)==int(r['steps'])<=300
  assert int(r['success'])==int(float(r['end_coverage'])>.95)
  assert int(r['success']) or len(a)==300
  assert abs(a.max()-float(r['max_coverage']))<1e-6 and abs(a[-1]-float(r['end_coverage']))<1e-6
  assert (a[:-1]<=.950001).all()
  b=np.rint(path*[32,32,32,32,10000,60000])
  assert np.max(np.abs(b[:,:4]))<32767 and b[:,4:].min()>=0 and b[:,4:].max()<65536
  parts.append(b.astype('<u2').tobytes());offsets.append(offsets[-1]+len(parts[-1]))
 print(name,sets[j].sum(),np.mean([int(r['steps']) for r in x]))
 Path(name+'.bin').write_bytes(struct.pack('<301I',*offsets)+b''.join(parts))
