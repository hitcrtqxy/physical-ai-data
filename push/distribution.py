"""Materialize actual training input coordinates and fitted responses."""
from distill import synthetic,OP
from dynamics import train
import numpy as np,json
from pathlib import Path
samples=[]
for k in ['wide','mixed']:
 x,_,_=synthetic(k,17)
 # Stored as tilt-relative components in the object's coordinate frame.
 samples.append(np.rint(x[:,:2]*1000).astype('<i2'))
assert np.array_equal(samples[0][::2],samples[1][::2])
Path('poses.bin').write_bytes(np.stack(samples).tobytes())
Path('responses.json').write_text(json.dumps(np.c_[OP[:,:4],train()].round(9).tolist(),separators=(',',':')))
