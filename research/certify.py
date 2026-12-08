"""Pairwise robustness certificate and exact small-deletion searches."""

from itertools import combinations_with_replacement
import json

import numpy as np

if __package__:
    from . import retrieve
else:
    import retrieve


def pair_certificate(x, gallery, w, ref, winner, delta):
    """Lower bound on every rival minus winner distance in the trimming box."""
    low = np.maximum(0, (x - delta) / (1 - delta))
    high = np.minimum(1, x / (1 - delta))
    incumbent = gallery[winner]
    others = gallery[ref != ref[winner]]
    a = np.abs(low - others) - np.abs(low - incumbent)
    b = np.abs(high - others) - np.abs(high - incumbent)
    return float(retrieve.blend(np.minimum(a, b).mean(2), w).min())


def exact_two(hist, gallery, w, ref, winner):
    occupied = np.argwhere(hist > 0)
    for count in (1, 2):
        changes = []
        witnesses = []
        for choices in combinations_with_replacement(range(len(occupied)), count):
            h = hist.copy()
            for j in choices:
                h[tuple(occupied[j])] -= 1
            if h.min() < 0 or h.sum((1, 2)).min() == 0:
                continue
            changes.append(h)
            witnesses.append(choices)
        if not changes:
            continue
        tests = retrieve.blend(
            retrieve.components(retrieve.cdf(np.stack(changes)), gallery), w
        ).argmin(1)
        flips = np.flatnonzero(ref[tests] != ref[winner])
        if flips.size:
            i = flips[0]
            return {
                "minimumContacts": count,
                "newType": str(ref[tests[i]]),
                "removedBins": [occupied[j].tolist() for j in witnesses[i]],
            }
    return {"minimumContacts": None, "testedThrough": 2}


def evaluate():
    results = json.loads((retrieve.OUT / "metrics.json").read_text())
    w = np.array(results["weights"])
    with np.load(retrieve.OUT / "benchmark.npz") as pack:
        q = retrieve.cdf(pack["fly_hist"])
        g = retrieve.cdf(pack["hemi_hist"])
        ref = pack["hemi_label"]
        win, _, margin = retrieve.select(
            retrieve.blend(retrieve.components(q, g), w), ref
        )
        summary = []
        for row in results["stability"]:
            delta = row["delta"]
            pair = np.array(
                [
                    pair_certificate(x, g, w, ref, j, delta) > 1e-12
                    for x, j in zip(q, win)
                ]
            )
            simple = margin > 2 * retrieve.blend(retrieve.envelope(q, delta), w) + 1e-12
            assert np.all(pair[simple])
            after = retrieve.cdf(retrieve.targeted(pack["fly_hist"], delta))
            changed = (
                ref[retrieve.blend(retrieve.components(after, g), w).argmin(1)]
                != ref[win]
            )
            assert not (pair & changed).any()
            summary.append(
                dict(
                    delta=delta,
                    pairwise=int(pair.sum()),
                    pairwiseWrong=int((pair & (ref[win] != pack["fly_label"])).sum()),
                )
            )
        exact = []
        for i in np.argsort(margin, kind="stable")[:3]:
            record = exact_two(pack["fly_hist"][i], g, w, ref, win[i])
            record.update(
                id=str(pack["fly_id"][i]),
                published=str(pack["fly_label"][i]),
                initial=str(ref[win[i]]),
            )
            exact.append(record)
    return dict(certificates=summary, exactCases=exact)


if __name__ == "__main__":
    result = evaluate()
    (retrieve.OUT / "certificates.json").write_text(json.dumps(result, indent=2) + "\n")
    print(result)
