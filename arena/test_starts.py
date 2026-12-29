"""Generate the original and replication sets. Run in arena/."""
import json
import numpy as np


def state(seed):
    rng = np.random.Generator(np.random.PCG64(seed))
    return [int(rng.integers(50, 450)), int(rng.integers(50, 450)),
            int(rng.integers(100, 400)), int(rng.integers(100, 400)),
            float(rng.uniform(-np.pi, np.pi))]


for name, first in (("holdout", 10000), ("replication", 20000)):
    with open(name + ".json", "w", encoding="utf-8") as f:
        json.dump([state(i) for i in range(first, first+300)], f, separators=(",", ":"))
