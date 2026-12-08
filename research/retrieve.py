"""Cross-specimen retrieval and query-deletion stability. No network access."""

from collections import Counter
import csv
import hashlib
import json
from pathlib import Path
import re

import numpy as np
from scipy.optimize import minimize
from scipy.spatial.distance import cdist
from scipy.stats import rankdata

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "research/data"
UI = ROOT / "public/data/transfer.json"
NAMES = {
    "degree": "Counts and strengths",
    "fixed": "Equal-weight transport",
    "learned": "Learned transport",
    "nblast": "NBLAST morphology",
    "shapeDegree": "NBLAST + counts",
    "primary": "NBLAST + counts + transport",
}


def family(label):
    for prefix in ("hDelta", "EPG", "PEN", "PFN", "PFL"):
        if label.startswith(prefix):
            return prefix
    return re.match(r"[a-zA-Z]+", label).group()


def cdf(hist):
    total = hist.sum(axis=(2, 3))[:, :, None]
    marginal = np.concatenate(
        [hist.sum(axis=3) / total, hist.sum(axis=2) / total], axis=1
    )
    return np.cumsum(marginal, axis=2)[:, :, :-1]


def components(a, b):
    return np.stack(
        [
            cdist(a[:, j], b[:, j], metric="cityblock") / a.shape[2]
            for j in range(a.shape[1])
        ],
        axis=-1,
    )


def blend(channels, weights):
    return np.einsum("...k,k->...", channels, weights)


def fit_metric(dist, query, ref, cal):
    use_q = np.array([family(t) not in cal for t in query])
    use_r = np.array([family(t) not in cal for t in ref])
    ix = np.flatnonzero(use_q)
    same = query[ix, None] == ref
    fixed = dist[ix].mean(2)
    # Mine the closest eligible positive and three closest competing bodies.
    pos = np.where(same & use_r, fixed, np.inf).argmin(1)
    neg = np.argsort(np.where(~same & use_r, fixed, np.inf), axis=1, kind="stable")[
        :, :3
    ]
    assert np.all(ref[pos] == query[ix]) and np.all(ref[neg] != query[ix, None])
    diff = dist[ix, pos][:, None, :] - dist[ix[:, None], neg]
    counts = Counter(query[ix])
    weight = np.array([1 / counts[t] for t in query[ix]])
    weight /= weight.sum()

    def objective(w):
        gap = np.maximum(0, 0.03 + blend(diff, w))
        loss = np.sum(weight * (gap**2).mean(1))
        grad = 2 * np.einsum("i,ij,ijk->k", weight, gap, diff) / gap.shape[1]
        return loss + 0.001 * np.sum((w - 0.25) ** 2), grad + 0.002 * (w - 0.25)

    fit = minimize(
        objective,
        np.full(4, 0.25),
        jac=True,
        method="SLSQP",
        bounds=[(0, 1)] * 4,
        constraints=[
            dict(type="eq", fun=lambda w: w.sum() - 1, jac=lambda w: np.ones(4))
        ],
        options={"ftol": 1e-14, "maxiter": 500},
    )
    if not fit.success:
        raise ValueError(fit.message)
    w = np.maximum(0, fit.x)
    return w / w.sum(), int(use_q.sum())


def rank_dist(dist):
    return 1 / (60 + rankdata(dist, method="average", axis=1))


def select(dist, ref):
    idx = dist.argmin(1)
    alt = np.where(ref[None, :] != ref[idx, None], dist, np.inf).argmin(1)
    rows = np.arange(len(idx))
    return idx, alt, dist[rows, alt] - dist[rows, idx]


def summarize(dist, query, ref):
    win, alt, margin = select(dist, ref)
    ranks = np.argsort(dist, axis=1, kind="stable")
    top5 = []
    for i, ranking in enumerate(ranks):
        distinct = list(dict.fromkeys(ref[ranking]))
        top5.append(query[i] in distinct[:5])
    correct = ref[win] == query
    top5 = np.array(top5)
    per = {
        t: dict(
            n=int((query == t).sum()),
            hits=int(correct[query == t].sum()),
            top5=int(top5[query == t].sum()),
        )
        for t in sorted(set(query))
    }
    return (
        dict(
            hits=int(correct.sum()),
            n=len(query),
            macro=float(np.mean([r["hits"] / r["n"] for r in per.values()])),
            macro5=float(np.mean([r["top5"] / r["n"] for r in per.values()])),
            perType=per,
        ),
        win,
        alt,
        margin,
    )


def envelope(distributions, delta):
    """Bound each channel's exact W1 after deleting at most delta query mass."""
    if not 0 <= delta < 1:
        raise ValueError("deletion fraction must lie in [0,1)")
    lower = np.maximum(0, (distributions - delta) / (1 - delta))
    upper = np.minimum(1, distributions / (1 - delta))
    return np.minimum(
        delta, np.maximum(distributions - lower, upper - distributions).mean(axis=-1)
    )


def targeted(hist, delta):
    """Remove at most the allowed mass, highest combined degree bin first."""
    a = hist.copy().reshape(len(hist), 2, -1)
    amount = np.floor(a.sum(2) * delta).astype("int64")
    order = np.argsort(-np.indices(hist.shape[2:]).sum(axis=0).ravel(), kind="stable")
    for j in order:
        take = np.minimum(a[:, :, j], amount)
        a[:, :, j] -= take
        amount -= take
    return a.reshape(hist.shape)


def paired(a, b, good_a, good_b):
    types = list(a["perType"])
    delta = np.array(
        [
            b["perType"][t]["hits"] / b["perType"][t]["n"]
            - a["perType"][t]["hits"] / a["perType"][t]["n"]
            for t in types
        ]
    )
    boots = np.random.default_rng(20261208).choice(delta, (10000, len(delta))).mean(1)
    return {
        "gained": int((~good_a & good_b).sum()),
        "lost": int((good_a & ~good_b).sum()),
        "macroDelta": float(delta.mean()),
        "typeResampling95": np.quantile(boots, [0.025, 0.975]).tolist(),
    }


def evaluate(pack):
    query, ref, dev = [pack[k + "_label"] for k in ("fly", "hemi", "male")]
    families = sorted(
        {family(t) for t in ref}, key=lambda x: hashlib.sha256(x.encode()).digest()
    )
    cal = families[::3]
    q, g, d = [cdf(pack[k + "_hist"]) for k in ("fly", "hemi", "male")]
    train = components(d, g)
    w, nfit = fit_metric(train, dev, ref, cal)
    dev_cal = np.array([family(t) in cal for t in dev])
    threshold = float(np.median(select(blend(train[dev_cal], w), ref)[2]))
    distances = components(q, g)
    x, y = [np.log1p(pack[k + "_degree"]) for k in ("fly", "hemi")]
    sd = y.std(axis=0)
    degree = cdist(x / np.where(sd > 0, sd, 1), y / np.where(sd > 0, sd, 1))
    learned = blend(distances, w)
    nblast = -pack["nblast"]
    base = rank_dist(nblast) + rank_dist(degree)
    models = dict(
        degree=degree,
        fixed=distances.mean(2),
        learned=learned,
        nblast=nblast,
        shapeDegree=-base,
        primary=-(base + rank_dist(learned)),
    )
    metrics = {}
    winners = {}
    alts = {}
    margins = {}
    for k, m in models.items():
        metrics[k], winners[k], alts[k], margins[k] = summarize(m, query, ref)
    correct = {k: ref[i] == query for k, i in winners.items()}
    subgroup = np.array([family(t) in cal for t in query])
    for k in models:
        grouped = metrics[k]["perType"]
        metrics[k]["heldFamilyMacro"] = float(
            np.mean(
                [v["hits"] / v["n"] for t, v in grouped.items() if family(t) in cal]
            )
        )
    stability = []
    margin = margins["learned"]
    for delta in (0.01, 0.05, 0.1, 0.2):
        bound = blend(envelope(q, delta), w)
        safe = margin > 2 * bound + 1e-12
        changed = (
            ref[
                (
                    blend(components(cdf(targeted(pack["fly_hist"], delta)), g), w)
                ).argmin(1)
            ]
            != ref[winners["learned"]]
        )
        assert not (changed & safe).any()
        stability.append(
            dict(
                delta=delta,
                uniform=int(np.sum(margin > 2 * delta + 1e-12)),
                certified=int(safe.sum()),
                certifiedWrong=int((safe & ~correct["learned"]).sum()),
                changed=int(changed.sum()),
            )
        )
    accept = margin >= threshold
    risk = []
    for t in np.quantile(
        select(blend(train[dev_cal], w), ref)[2], [0, 0.25, 0.5, 0.75, 0.9]
    ):
        keep = margin >= t
        risk.append(
            dict(
                threshold=float(t),
                accepted=int(keep.sum()),
                correct=int((keep & correct["learned"]).sum()),
            )
        )
    primary = paired(
        metrics["shapeDegree"],
        metrics["primary"],
        correct["shapeDegree"],
        correct["primary"],
    )
    comparisons = {
        k: paired(metrics["nblast"], metrics[k], correct["nblast"], correct[k])
        for k in ("primary", "shapeDegree")
    }
    results = dict(
        models=metrics,
        methodNames=NAMES,
        primaryComparison=primary,
        againstMorphology=comparisons,
        gallery=len(g),
        development=len(d),
        test=len(q),
        types=len(set(ref)),
        weights=w.tolist(),
        calibrationFamilies=cal,
        fittingQueries=nfit,
        heldFamilyTest=int(subgroup.sum()),
        threshold=threshold,
        accepted=int(accept.sum()),
        acceptedCorrect=int((accept & correct["learned"]).sum()),
        risk=risk,
        stability=stability,
    )
    ids = pack["hemi_id"]
    rows = []
    bound05 = blend(envelope(q, 0.05), w)
    for i, body in enumerate(pack["fly_id"]):
        row = {"id": str(body), "type": str(query[i]), "heldFamily": bool(subgroup[i])}
        for k in models:
            j = winners[k][i]
            row[k] = str(ids[j])
            row[k + "Type"] = str(ref[j])
        j = alts["learned"][i]
        row.update(
            alt=str(ids[j]),
            altType=str(ref[j]),
            distance=float(learned[i, winners["learned"][i]]),
            altDistance=float(learned[i, j]),
            margin=float(margin[i]),
            accepted=bool(accept[i]),
            bound05=float(bound05[i]),
            certified05=bool(margin[i] > 2 * bound05[i] + 1e-12),
        )
        rows.append(row)
    return results, rows


def main():
    with np.load(OUT / "benchmark.npz", allow_pickle=False) as pack:
        results, rows = evaluate(pack)
    with (OUT / "predictions.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=rows[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    (OUT / "metrics.json").write_text(
        json.dumps(results, indent=2, allow_nan=False) + "\n"
    )
    # Compact browser payload; all queries are inspectable without loading training data.
    keys = [
        "id",
        "type",
        "nblastType",
        "learned",
        "learnedType",
        "alt",
        "altType",
        "primaryType",
        "distance",
        "altDistance",
        "accepted",
        "certified05",
    ]
    display = {k: v for k, v in results.items() if k != "models"}
    display["models"] = {
        k: {a: b for a, b in v.items() if a != "perType"}
        for k, v in results["models"].items()
    }
    display.update(columns=keys, queries=[[r[k] for k in keys] for r in rows])
    UI.write_text(json.dumps(display, separators=(",", ":"), allow_nan=False) + "\n")
    print({k: round(v["macro"] * 100, 2) for k, v in results["models"].items()})
    print(json.dumps(results["primaryComparison"]), results["weights"])


if __name__ == "__main__":
    main()
