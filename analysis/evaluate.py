"""One-nearest-neuron retrieval, with all tuning constants fixed across folds."""

from collections import Counter, defaultdict
from pathlib import Path
import json

import numpy as np

DATA = Path(__file__).resolve().parents[1] / "public/data"


def euclidean(x, y):
    return np.sqrt(np.sum((x[:, None, :] - y[None, :, :]) ** 2, axis=2))


def unit_rows(matrix):
    norm = np.linalg.norm(matrix, axis=1, keepdims=True)
    return matrix / np.where(norm > 0, norm, 1)


def median_scale(dist):
    upper = dist[np.triu_indices(len(dist), 1)]
    return np.median(upper[upper > 0]) if np.any(upper > 0) else 1.0


def summarize(records, variant):
    correct = [r["expected"] == r[variant]["type"] for r in records]
    types = sorted({r["expected"] for r in records})
    per_type = {}
    for typ in types:
        hits = [v for v, r in zip(correct, records) if r["expected"] == typ]
        per_type[typ] = {"hits": sum(hits), "n": len(hits)}
    return dict(
        hits=sum(correct),
        n=len(records),
        perType=per_type,
        macro=float(np.mean([v["hits"] / v["n"] for v in per_type.values()])),
    )


def evaluate(dataset):
    samples = sorted(dataset["samples"], key=lambda r: r["id"])
    ids = {s["id"] for s in samples}
    profiles = defaultdict(dict)
    for pre, post, weight in dataset["edges"]:
        assert (pre in ids) != (post in ids)
        owner, partner, direction = (
            (pre, post, "out") if pre in ids else (post, pre, "in")
        )
        profiles[owner][direction, partner] = np.log1p(weight)
    morph = np.array([s["morphology"] for s in samples])
    records, folds = [], []
    for group in sorted({s["lineage"] for s in samples}):
        test = [i for i, s in enumerate(samples) if s["lineage"] == group]
        train = [i for i, s in enumerate(samples) if s["lineage"] != group]
        assert {samples[i]["type"] for i in train} == {samples[i]["type"] for i in test}
        ref = morph[train]
        scale = np.std(ref, axis=0)
        x = (morph - ref.mean(axis=0)) / np.where(scale > 0, scale, 1)
        shape = euclidean(x[test], x[train]) / median_scale(
            euclidean(x[train], x[train])
        )
        vocabulary = sorted(set().union(*(profiles[samples[i]["id"]] for i in train)))
        enc = {k: i for i, k in enumerate(vocabulary)}
        matrix = np.zeros((len(samples), len(enc)))
        for i, s in enumerate(samples):
            for k, v in profiles[s["id"]].items():
                if k in enc:
                    matrix[i, enc[k]] = v
        v = unit_rows(matrix)
        conn = np.clip(1 - np.einsum("ik,jk->ij", v[test], v[train]), 0, 2)
        conn /= median_scale(
            np.clip(1 - np.einsum("ik,jk->ij", v[train], v[train]), 0, 2)
        )
        outputs = {"shape": shape, "combined": (shape + conn) / 2}
        fold = []
        for j, i in enumerate(test):
            query = samples[i]
            result = dict(id=query["id"], expected=query["type"], lineage=group)
            for name, distance in outputs.items():
                k = np.argmin(distance[j])
                nearest = samples[train[k]]
                result[name] = dict(
                    id=nearest["id"],
                    type=nearest["type"],
                    distance=round(float(distance[j, k]), 6),
                )
            fold.append(result)
        records.extend(fold)
        folds.append(
            dict(
                group=group,
                train=len(train),
                test=len(test),
                channels=len(enc),
                shape=summarize(fold, "shape"),
                combined=summarize(fold, "combined"),
            )
        )
    records.sort(key=lambda r: r["id"])
    errors = [r for r in records if r["expected"] != r["combined"]["type"]]
    false_model = "combined" if errors else "shape"
    if not errors:
        errors = [r for r in records if r["expected"] != r["shape"]["type"]]
    return dict(
        n=len(samples),
        labels=dict(Counter(s["type"] for s in samples)),
        folds=folds,
        shape=summarize(records, "shape"),
        combined=summarize(records, "combined"),
        falseMatch=errors[0] if errors else None,
        falseModel=false_model,
        predictions=records,
    )


if __name__ == "__main__":
    result = evaluate(json.loads((DATA / "benchmark.json").read_text()))
    (DATA / "results.json").write_text(
        json.dumps(result, separators=(",", ":"), allow_nan=False) + "\n"
    )
    for model in ["shape", "combined"]:
        print(model, result[model])
    print("First false match", result["falseMatch"])
