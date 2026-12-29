"""Reference check for the browser simulation. See README.md for commands.

Replay exactly the same *actions* from every raw Gym start. The prerecorded
control inputs are not supplied to the interactive simulator. No browser-policy
accuracy is implied by matching the two physics backends.
"""
import json, subprocess, sys
from pathlib import Path
import gymnasium as gym
import gym_pusht
import numpy as np

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parents[1]/'push'))
from dynamics import Local, train


def initializers():
    for seed in range(5000, 5300):
        rng = gym.utils.seeding.np_random(seed)[0]
        yield [int(rng.integers(50,450)), int(rng.integers(50,450)),
               int(rng.integers(100,400)), int(rng.integers(100,400)),
               float(rng.uniform(-np.pi,np.pi))]


def make_runs():
    raw = list(initializers())
    assert raw == json.loads((HERE/'starts.json').read_text())
    model = train()
    env = gym.make('gym_pusht/PushT-v0', obs_type='state', max_episode_steps=300)
    assert env.spec.id.endswith('PushT-v0')
    for inertia, cases in [(3000, 300), (150, 12), (300, 12), (500, 12), (750, 12), (1500, 12)]:
        for i in range(cases):
            x, _ = env.reset(seed=5000+i)
            assert env.unwrapped.block.moment == 3000
            if inertia != 3000:
                env.unwrapped.block.moment = inertia
            g=env.unwrapped
            def record(arbiter, space, data):
                g._handle_collision(arbiter, space, data)
                a,b = [shape.body for shape in arbiter.shapes]
                if g.agent not in (a,b) or g.block not in (a,b):
                    return
                dp=arbiter.total_impulse
                hits=arbiter.contact_point_set.points
                hit=hits[-1].point_a if a is g.block else hits[-1].point_b
                measure[0] += len(hits)
                measure[1] += dp.x if a is g.block else -dp.x
                measure[2] += dp.y if a is g.block else -dp.y
                measure[3:]=[hit.x,hit.y]
            g.collision_handeler.post_solve=record
            local = Local(model)
            steps = []
            start = x.tolist()
            for _ in range(300):
                measure=[0,0.,0.,0.,0.]
                a = local(x)
                x, _, success, limit, _ = env.step(a)
                steps.append([a.tolist(), x.tolist(), env.unwrapped.n_contact_points,measure])
                if success or limit:
                    break
            yield dict(seed=5000+i, initial=raw[i], inertia=inertia, start=start, steps=steps)
    env.close()


if __name__ == '__main__':
    if '--starts' in sys.argv:
        (HERE/'starts.json').write_text(json.dumps(list(initializers()), separators=(',',':'))+'\n')
    else:
        with subprocess.Popen(['node', str(HERE/'verify.mjs')], stdin=subprocess.PIPE, text=True) as p:
            for run in make_runs():
                print(json.dumps(run,separators=(',',':'),allow_nan=False), file=p.stdin)
            p.stdin.close()
            sys.exit(p.wait())
