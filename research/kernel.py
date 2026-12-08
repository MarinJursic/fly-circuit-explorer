"""Exploratory supervised transfer and rejection of types absent from the gallery."""

import json
import numpy as np
from scipy.linalg import eigh
from scipy.spatial.distance import cdist
from scipy.stats import rankdata

if __package__:
    from . import retrieve
else:
    import retrieve


def multiply(a, b):
    result = np.einsum("ij,jk->ik", a, b, optimize=False)
    if not np.isfinite(result).all():
        raise ValueError("Nonfinite kernel product")
    return result


def recall(truth, pred):
    return float(np.mean([(pred[truth == t] == t).mean() for t in np.unique(truth)]))


def distances(pack, reference):
    labels = pack["hemi_label"][reference]
    classes, index, counts = np.unique(labels, return_counts=True, return_inverse=True)
    # Normalize blocks with a gallery-only scale. Positive sums of L1 distances
    # produce a positive semidefinite Laplace kernel.
    profiles = {
        k: retrieve.cdf(pack[k + "_hist"]).reshape(len(pack[k + "_id"]), -1)
        for k in ("hemi", "male", "fly")
    }
    degree = {k: np.log1p(pack[k + "_degree"]) for k in profiles}
    sd = degree["hemi"][reference].std(0)
    feat = {
        k: np.column_stack([profiles[k] / 60, degree[k] / np.maximum(sd, 1e-10) / 4])
        for k in profiles
    }
    base = feat["hemi"][reference]
    dist = {k: cdist(x, base, "cityblock") for k, x in feat.items()}
    dist["hemi"] = dist["hemi"][reference]
    med = np.median(dist["hemi"][dist["hemi"] > 0])
    weights = (len(labels) / (len(classes) * counts[index])) ** 0.5
    targets = np.eye(len(classes))[index]
    return {k: x / med for k, x in dist.items()}, classes, weights, targets


def train(pack, reference):
    dist, classes, weight, targets = distances(pack, reference)
    known = np.isin(pack["male_label"], classes)
    grid = []
    winner = None
    for gamma in (0.25, 1.0, 4.0):
        gram = np.exp(-gamma * dist["hemi"]) * weight[:, None] * weight
        values, vectors = eigh(gram)
        if values.min() < -1e-7:
            raise ValueError("Invalid kernel spectrum")
        rhs = multiply(vectors.T, weight[:, None] * targets)
        dev_kernel = np.exp(-gamma * dist["male"])
        for penalty in (0.01, 0.1, 1.0):
            coef = (
                multiply(vectors, rhs / (values[:, None] + penalty)) * weight[:, None]
            )
            scores = multiply(dev_kernel, coef)
            val = recall(pack["male_label"][known], classes[scores[known].argmax(1)])
            grid.append(dict(gamma=gamma, penalty=penalty, devMacro=val))
            if winner is None or val > winner[0]:
                winner = (val, gamma, penalty, coef, scores)
    _, gamma, penalty, coef, dev = winner
    test = multiply(np.exp(-gamma * dist["fly"]), coef)
    return classes, dev, test, dict(gamma=gamma, penalty=penalty, grid=grid)


def evaluate():
    with np.load(retrieve.OUT / "benchmark.npz") as pack:
        labels = pack["fly_label"]
        classes, _, scores, full = train(pack, np.ones(len(pack["hemi_id"]), bool))
        pred = classes[scores.argmax(1)]
        acc = recall(labels, pred)
        top = classes[np.argsort(-scores, axis=1, kind="stable")[:, :5]]
        full.update(
            macro=acc,
            hits=int((pred == labels).sum()),
            n=len(labels),
            macro5=float(
                np.mean([np.any(top[labels == t] == t, axis=1).mean() for t in classes])
            ),
        )
        held = json.loads((retrieve.OUT / "metrics.json").read_text())[
            "calibrationFamilies"
        ]
        val_unknown = set(held[::2])
        test_unknown = set(held[1::2])
        refs = np.array(
            [retrieve.family(t) not in set(held) for t in pack["hemi_label"]]
        )
        classes, dev, test, params = train(pack, refs)
        dev_labels = pack["male_label"]
        known = np.isin(dev_labels, classes)
        novel = np.array([retrieve.family(t) in val_unknown for t in dev_labels])
        confidence = dev.max(1)
        # Lock threshold on development knowns and separate development-only unknown families.
        thresholds = np.r_[-np.inf, np.unique(confidence[known | novel]), np.inf]
        balanced = np.array(
            [
                ((confidence[known] >= t).mean() + (confidence[novel] < t).mean()) / 2
                for t in thresholds
            ]
        )
        threshold = float(thresholds[balanced.argmax()])
        assert np.isfinite(threshold)
        known = np.isin(labels, classes)
        unknown = np.array([retrieve.family(t) in test_unknown for t in labels])
        keep = known | unknown
        strength = test.max(1)
        ranks = rankdata(-strength[keep])
        n = int(unknown.sum())
        m = int(known.sum())
        auc = float((ranks[unknown[keep]].sum() - n * (n + 1) / 2) / (n * m))
        openset = dict(
            known=m,
            unknown=n,
            galleryTypes=len(classes),
            threshold=threshold,
            rocAuc=auc,
            unknownRejected=int((strength[unknown] < threshold).sum()),
            knownAccepted=int((strength[known] >= threshold).sum()),
            knownCorrectAccepted=int(
                (
                    (strength[known] >= threshold)
                    & (classes[test[known].argmax(1)] == labels[known])
                ).sum()
            ),
            calibrationUnknownFamilies=sorted(val_unknown),
            testUnknownFamilies=sorted(test_unknown),
            gamma=params["gamma"],
            penalty=params["penalty"],
        )
    return dict(kernel=full, openSet=openset)


if __name__ == "__main__":
    result = evaluate()
    (retrieve.OUT / "kernel.json").write_text(json.dumps(result, indent=2) + "\n")
    print(result)
