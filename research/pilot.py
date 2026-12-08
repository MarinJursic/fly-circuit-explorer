"""Independent information-removal controls on the original MaleCNS pilot."""

from collections import defaultdict
from pathlib import Path
import json
import sys

import numpy as np

repo = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(repo))
from analysis.evaluate import euclidean, median_scale, unit_rows  # noqa: E402

data_dir = repo / "public" / "data"
data = json.loads((data_dir / "benchmark.json").read_text())
published = json.loads((data_dir / "results.json").read_text())
samples = sorted(data["samples"], key=lambda sample: sample["id"])
ids = np.array([s["id"] for s in samples])
labels = np.array([s["type"] for s in samples])
lineage = np.array([s["lineage"] for s in samples])
morphology = np.array([s["morphology"] for s in samples])
body_set = set(ids)
edges = defaultdict(dict)
for pre, post, weight in data["edges"]:
    assert (pre in body_set) != (post in body_set)
    cell, direction, partner = (pre, 1, post) if pre in body_set else (post, 0, pre)
    assert (direction, partner) not in edges[cell]
    edges[cell][direction, partner] = weight

# Ranked directions represent zero-padded sequences. Extra zero coordinates never
# affect dot products or lengths. No identity channel is shared across neurons.
ranked_parts, simple_parts = [], []
for direction in (0, 1):
    rows = [
        sorted((w for (d, _), w in edges[i].items() if d == direction), reverse=True)
        for i in ids
    ]
    padded = np.zeros((len(ids), max(map(len, rows))))
    for j, weights in enumerate(rows):
        padded[j, : len(weights)] = np.log1p(weights)
    ranked_parts.append(padded)
    simple_parts.extend(
        [[len(weights) for weights in rows], [sum(weights) for weights in rows]]
    )
ranked = np.column_stack(ranked_parts)
simple = np.log1p(np.array(simple_parts).T)


def scaled_euclidean(features, train, query):
    sd = features[train].std(axis=0)
    z = (features - features[train].mean(axis=0)) / np.where(sd > 0, sd, 1)
    return euclidean(z[query], z[train]) / median_scale(euclidean(z[train], z[train]))


def scaled_cosine(features, train, query):
    vec = unit_rows(features)

    def distance(a, b):
        return np.clip(1 - np.einsum("ik,jk->ij", vec[a], vec[b]), 0, 2)

    return distance(query, train) / median_scale(distance(train, train))


pred = defaultdict(dict)
for group in sorted(set(lineage)):
    train, query = np.flatnonzero(lineage != group), np.flatnonzero(lineage == group)
    vocab = sorted(set().union(*(edges[ids[i]] for i in train)))
    channel_index = {key: k for k, key in enumerate(vocab)}
    features = np.zeros((len(ids), len(vocab)))
    for i, body in enumerate(ids):
        for key, weight in edges[body].items():
            if key in channel_index:
                features[i, channel_index[key]] = np.log1p(weight)
    shape = scaled_euclidean(morphology, train, query)
    wired = scaled_cosine(features, train, query)
    anon = scaled_cosine(ranked, train, query)
    degree = scaled_euclidean(simple, train, query)
    for name, distance in {
        "shape": shape,
        "partner IDs only": wired,
        "combined": (shape + wired) / 2,
        "ranked weights only": anon,
        "shape + ranked weights": (shape + anon) / 2,
        "counts + total strength only": degree,
    }.items():
        for i, winner in zip(query, train[distance.argmin(axis=1)]):
            pred[name][ids[i]] = winner

for q in published["predictions"]:
    for name in ("shape", "combined"):
        assert ids[pred[name][q["id"]]] == q[name]["id"]
print("Method | hits / queries | macro top-1 | hits by type")
scores = {}
for name, selected in pred.items():
    correct = labels[np.array([selected[i] for i in ids])] == labels
    per_type = [
        (t, int(correct[labels == t].sum()), int((labels == t).sum()))
        for t in sorted(set(labels))
    ]
    macro = np.mean([k / n for _, k, n in per_type])
    scores[name] = dict(hits=int(correct.sum()), n=len(ids), macro=float(macro))
    print(f"{name} | {sum(correct)} / {len(ids)} | {100*macro:.1f}% | {per_type}")

(repo / "research/data/pilot.json").write_text(json.dumps(scores, indent=2) + "\n")
