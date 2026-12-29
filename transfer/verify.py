"""Audit paired trials and the quantized browser replay, independent of MuJoCo.
Run in the directory containing both CSVs and the eleven .bin files. Verifies
stored results against all six available frames of the last 250 ms. Re-running
transfer.py is needed to check the complete 100 Hz success condition.
"""
from pathlib import Path
import csv
import numpy as np

ROOT = Path(__file__).parent
# Per frame: L arm 5 joint angles (rad) + 2 slides (m), then R, baton center
# (xyz in m), quaternion (wxyz), contacts (L+, L-, R+, R-, desk, all in N).
SCALE = np.array(([6000]*5 + [250000]*2)*2 + [10000]*3 + [30000]*4 + [50]*5)
def rows(name):
    with (ROOT / (name+'.csv')).open() as f:
        return list(csv.DictReader(f))

def load(name, data):
    z = np.fromfile(ROOT / (name+'.bin'), dtype='<i2').reshape(len(data),136,26)
    x = z / SCALE
    assert np.all(np.abs(np.linalg.norm(x[:,:,17:21],axis=2)-1) < .0001)
    assert abs(x[:,0,16]-.030).max() < .001
    assert x[:,57,16].min() > .14
    assert x[:,57,23:25].min() > 1
    end = x[:,-6:]
    ok = ((np.abs(end[:,:,14]+.224) < .037) & (np.abs(end[:,:,15]) < .035) &
          (end[:,:,16] > .14) & (end[:,:,21:23].min(axis=2) > 1) &
          (end[:,:,23:25].min(axis=2) <= 1) & (end[:,:,25] < .1)).all(axis=1)
    np.testing.assert_array_equal(ok, [int(r['success']) for r in data])
    for r, prefix in zip(data, z[:,:58]):
        seed = int(r['seed'])
        shifts = tuple(float(r[k]) for k in ['shift_x_m','shift_y_m','delay_s'])
        assert prior.setdefault(seed, shifts)==shifts
        np.testing.assert_array_equal(initial.setdefault(seed,prefix.copy()),prefix)
    rel = np.array([float(r['release_s']) for r in data])
    print(f'{name:15s} {ok.sum():3d}/{len(ok)} passed, mean release {rel.mean():.4f} s')
    return rel

prior = {}
initial = {}
cases = rows('results')
assert len(cases)==1000
for key, first in [('test',12000),('wide',13000)]:
    release = {}
    for mode in ['fixed','aim','wait','teacher','learn']:
        batch = [r for r in cases if first<=int(r['seed'])<first+100 and r['mode']==mode]
        assert [int(r['seed']) for r in batch]==list(range(first,first+100))
        release[mode] = load(f'{mode}-{key}',batch)
    saved = (release['wait'] - release['learn'])*1000
    print(f'Change in release time vs waiting (positive = earlier) {saved.mean():.1f} ms')
assert len(prior)==200
manual = rows('timing')
assert [(int(r['seed']),int(r['release_tick'])) for r in manual] == [
    (seed,tick) for seed in [12001,12006,12000,13016] for tick in range(300,421,4)]
assert all(abs(100*float(r['release_s'])-int(r['release_tick']))<1e-6 for r in manual)
load('timing',manual)
print('All paired initial conditions, labels and 25 Hz replay checks passed.')
