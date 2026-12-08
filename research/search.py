"""Measure exact retrieval with a conservative coarse-to-fine candidate filter."""

import json
from time import perf_counter
import numpy as np
from scipy.spatial.distance import cdist

if __package__:
    from . import retrieve
else:
    import retrieve


def flattened(cdf, w):
    return (cdf * w[None, :, None] / cdf.shape[-1]).reshape(len(cdf), -1)


def filtered(query, gallery, w):
    # Summing triples before taking absolute values gives a lower bound by the
    # triangle inequality. Start with one feasible neighbor as an upper bound.
    def coarse(a):
        return a.reshape(len(a), 4, 5, 3).sum(3).reshape(len(a), -1)

    q, g = flattened(query, w), flattened(gallery, w)
    lower = cdist(coarse(q), coarse(g), "cityblock")
    seed = lower.argmin(1)
    upper = np.abs(q - g[seed]).sum(1)
    best = []
    count = 0
    for i, r in enumerate(q):
        keep = np.flatnonzero(lower[i] <= upper[i] + 1e-12)
        scores = cdist(r[None], g[keep], "cityblock")[0]
        best.append(keep[scores.argmin()])
        count += len(keep)
    return np.array(best), count


def measure():
    with np.load(retrieve.OUT / "benchmark.npz") as p:
        q, g = retrieve.cdf(p["fly_hist"]), retrieve.cdf(p["hemi_hist"])
    w = np.array(json.loads((retrieve.OUT / "metrics.json").read_text())["weights"])
    full = lambda: cdist(flattened(q, w), flattened(g, w), "cityblock").argmin(1)
    direct = full()
    answer, count = filtered(q, g, w)
    np.testing.assert_array_equal(answer, direct)
    result = {
        "queries": len(q),
        "references": len(g),
        "pairs": len(q) * len(g),
        "exactAfterFilter": count,
        "identicalWinners": int((answer == direct).sum()),
    }
    for key, run in [
        ("bruteSeconds", full),
        ("filteredSeconds", lambda: filtered(q, g, w)),
    ]:
        elapsed = []
        for _ in range(5):
            start = perf_counter()
            run()
            elapsed.append(perf_counter() - start)
        result[key] = float(np.median(elapsed))
    return result


if __name__ == "__main__":
    print(json.dumps(measure(), indent=2))
