"""Recompute PushT from first.csv, holdout.csv and optional ablation.csv.

Python 3.10+ and NumPy. No simulator, model, network access or output files.
Run next to the CSVs with python analysis.py. Positive differences save
control steps. Bootstrap resampling units are initial states, never branches.
"""
from pathlib import Path
from math import comb

import numpy as np


HERE = Path(__file__).resolve().parent
N_RESAMPLES, RNG_SEED = 20_000, 2026


def check(condition, msg):
    if not np.all(condition):
        raise ValueError(msg)


def read(name, header, count):
    with (HERE / name).open(encoding="utf-8") as f:
        check(f.readline().strip() == header, f"{name}: unexpected header")
        a = np.loadtxt(f, delimiter=",", ndmin=2)
    check(a.shape == (count, len(header.split(","))), f"{name}: wrong dimensions")
    check(np.isfinite(a), f"{name}: nonfinite number")
    return a


def resample(x, stat):
    """Percentile 95% interval. Reuse identical resamples for equal-length data."""
    rng = np.random.Generator(np.random.PCG64(RNG_SEED))
    out = np.empty(N_RESAMPLES)
    for i in range(0, len(out), 500):
        dest = out[i:i + 500]
        ids = rng.integers(0, len(x), size=(len(dest), len(x)))
        dest[:] = stat(x[ids], axis=1)
    l, u = np.quantile(out, [.025, .975], method="linear")
    return f"{stat(x):.4f} [{l:.4f}, {u:.4f}]"


def first_push():
    a = read("first.csv", "seed,point,after_first,first_steps,end,success,steps", 10_800)
    seed, point, cover, prefix, end, ok, steps = a.T.reshape(7, 300, 36)
    check(seed == np.arange(5000, 5300)[:, None], "training seeds or order")
    check(point == np.arange(1, 37), "point IDs or order")
    check((cover >= 0) & (cover <= 1) & (end >= 0) & (end <= 1), "coverage")
    check((prefix == np.floor(prefix)) & (steps == np.floor(steps)), "noninteger step")
    check((prefix > 0) & (prefix <= steps) & (steps <= 300), "invalid duration")
    check(ok == (end > .95), "success flags do not match threshold")
    # Avoid silently counting a timeout as a successful 300-step trajectory.
    check(ok == 1, "First-push comparison requires all recorded branches to finish")
    prefix, steps = prefix.astype(int), steps.astype(int)
    print("First pushes")
    print(f"  successes {ok.sum():.0f}/{ok.size}, controls {steps.sum():,}")
    maxima = cover == cover.max(axis=1, keepdims=True)  # equality at exported precision
    unique = maxima.sum(axis=1) == 1
    print("  unique maximum", unique.sum(), "ties", (~unique).sum(),
          "all 36 scores zero", (cover.max(axis=1) == 0).sum())
    # Smallest point ID breaks ties for the illustrations and the decomposition.
    i = np.arange(len(seed))
    peak, best = cover.argmax(axis=1), steps.argmin(axis=1)
    diff = steps[i, peak] - steps[i, best]
    gap = diff[unique]
    first = (prefix[i, peak] - prefix[i, best])[unique]
    print("  among unique maxima: also fastest", (gap == 0).sum(),
          "slower", (gap > 0).sum(), ">=10 extra", (gap >= 10).sum(),
          ">=30 extra", (gap >= 30).sum())
    print("  extra steps, mean", resample(gap, np.mean), "median", resample(gap, np.median))
    print(f"  mean split: through first push {first.mean():.4f}, remaining {(gap-first).mean():.4f}")
    print("  including ties (lowest ID): also fastest", (diff == 0).sum(),
          "median extra", np.median(diff))
    for j in (6, 169, 66):
        print(f"  {5000+j}", end="")
        for col in (peak[j], best[j]):
            print(f" | #{col+1} {cover[j,col]:.4%}, {prefix[j,col]} + "
                  f"{steps[j,col]-prefix[j,col]} = {steps[j,col]}", end="")
        print()
    return seed[:, 0]


def paired(seed, ref, new, name):
    d = ref - new
    w, l = int((d > 0).sum()), int((d < 0).sum())
    n = w + l
    # Two-sided exact binomial sign test under equal win/loss probability,
    # conditioning on the number of non-tied pairs. No multiplicity adjustment.
    p = min(1., 2 * sum(comb(n, i) for i in range(min(w, l)+1)) / (2**n))
    print(f"  {name} | W/T/L {w}/{len(seed)-n}/{l}, two-sided sign p={p:.6g}")
    print(f"    saved total {d.sum()} ({d.sum()/ref.sum():.4%}), paired mean {resample(d, np.mean)},"
          f" median {np.median(d):.1f}")
    print(f"    best {d.max():+d} on {seed[d.argmax()]}, worst {d.min():+d} on {seed[d.argmin()]}")


def evaluate(train):
    a = read("holdout.csv", "seed,local_ok,local_steps,rank_ok,rank_steps,"
             "lookahead_ok,lookahead_steps,lookahead_simulated_steps", 300)
    check(a == np.floor(a), "holdout entries must be integers")
    seed, a_ok, base, b_ok, rank, c_ok, four, cost = a.astype(int).T
    check(seed == np.arange(10_000, 10_300), "test seeds or order")
    check(np.intersect1d(seed, train).size == 0, "split overlap")
    check((cost >= four * 4) & (cost <= 4 * 300), "inconsistent four-rollout cost")
    check(four <= base, "lookahead must include the original policy")
    check(cost >= base + 3 * four, "inconsistent original rollout cost")
    print("\nNew starts")
    for label, ok, x in (("local", a_ok, base), ("rank", b_ok, rank), ("four", c_ok, four)):
        check((x > 0) & (x <= 300), "holdout control budget")
        check(ok == 1, "Step comparisons require all evaluated methods to finish")
        print(f"  {label}: {ok.sum()}/{len(ok)}, controls {x.sum():,}, mean {x.mean():.4f},"
              f" median {np.median(x):.1f}, p90 {np.quantile(x,.9):.2f}")
    print(f"  four simulated: {cost.sum():,} total, {cost.mean():.4f} per start,"
          f" {cost.sum()/four.sum():.4f}x selected steps (selected path included)")
    print("  four slower than local on", seed[four > base].tolist())
    paired(seed, base, rank, "rank vs local")
    paired(seed, base, four, "four vs local")
    paired(seed, rank, four, "four vs rank")
    return a[:, :5].astype(int)


def ablation(test):
    """Set the fitted score to zero; keep all other ranking logic identical."""
    a = read("ablation.csv", "seed,local_ok,local_steps,rule_ok,rule_steps,rank_ok,rank_steps,"
             "rule_vs_local_change,rank_vs_rule_change", 600)
    check(a == np.floor(a), "ablation entries must be integers")
    a = a.astype(int)
    check(a[:300, [0, 1, 2, 5, 6]] == test, "original test results not reproduced")
    check(a[300:, 0] == np.arange(20_000, 20_300), "replication seeds or order")
    check(a[:, [1, 3, 5]] == 1, "step comparisons require all methods to finish")
    controls = a[:, [2, 4, 6]]
    check((controls > 0) & (controls <= 300), "ablation control budget")
    for x, y, k in [(2, 4, 7), (4, 6, 8)]:
        start = a[:, k]
        check((start == 0) | ((start >= 4) & (start <= np.minimum(a[:, x], a[:, y]))),
              "invalid first change")
        check((start != 0) | (a[:, x] == a[:, y]), "same actions but different steps")
    for group, subset in [("Holdout", a[:300]), ("Replication", a[300:]), ("Combined", a)]:
        seed, _, base, _, rule, _, rank, rb, rr = subset.T
        print(f"\n{group} ablation ({len(seed)} starts, all successful)")
        print(f"  mean steps local {base.mean():.4f}, rule {rule.mean():.4f}, rank {rank.mean():.4f}")
        print(f"  changed push sequences vs local: rule {np.count_nonzero(rb)};"
              f" vs rule: rank {np.count_nonzero(rr)}")
        paired(seed, base, rule, "rule vs local")
        paired(seed, rule, rank, "rank vs rule")
        if not np.array_equal(rule, base):
            paired(seed, base, rank, "rank vs local")


if __name__ == "__main__":
    print(f"Bootstrap 95% percentile intervals: {N_RESAMPLES} draws, PCG64 seed {RNG_SEED}")
    test = evaluate(first_push())
    if (HERE / "ablation.csv").is_file():
        ablation(test)
    else:
        print("No ablation.csv; skipped the additional comparison.")
