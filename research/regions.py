"""Exploratory regional controls and anatomical deletion stress on the locked cohort."""

import json
import tarfile

import numpy as np
import pyarrow as pa
import pyarrow.csv as pcsv
import pyarrow.feather as pf
from scipy.spatial.distance import cdist

if __package__:
    from . import prepare, retrieve
else:
    import prepare, retrieve

OUT = retrieve.OUT
REGIONS = ("EB", "FB", "PB", "NO", "LAL", "GA", "CRE", "SMP", "other")


def region(name):
    key = str(name).split("(")[0].split("_")[0]
    return REGIONS.index(key) if key in REGIONS[:-1] else len(REGIONS) - 1


def regional_inputs(k, sample, base_hist):
    p, q, w = prepare.graph(k)
    nonself = p != q
    p, q, w = p[nonself], q[nonself], w[nonself]
    ids = np.unique(np.r_[p, q])
    p, q = np.searchsorted(ids, p), np.searchsorted(ids, q)
    order = np.argsort(p * len(ids) + q)
    p, q, w = p[order], q[order], w[order]
    keys = p * len(ids) + q
    ix = np.searchsorted(ids, sample)
    row = np.full(len(ids), -1)
    row[ix] = np.arange(len(sample))
    deg = np.column_stack([np.bincount(v, minlength=len(ids)) for v in (q, p)])
    bins = np.minimum(15, np.floor(np.log2(1 + deg)).astype(int))
    if k == "fly":
        tab = pf.read_table(
            prepare.CACHE / "flywire-edges.feather",
            columns=["pre_pt_root_id", "post_pt_root_id", "neuropil", "syn_count"],
        )
        tab = tab.select(["pre_pt_root_id", "post_pt_root_id", "neuropil", "syn_count"])
    else:
        with tarfile.open(prepare.CACHE / "hemi.tar.gz") as tar:
            f = tar.extractfile(
                "exported-traced-adjacencies-v1.2/traced-roi-connections.csv"
            )
            tab = pcsv.read_csv(f)
    # Unlisted and out-of-ROI contacts stay in 'other'. Only eight named regions
    # require individual accumulator columns.
    regional = np.zeros((len(w), len(REGIONS)), dtype="int32")
    for batch in tab.to_batches(max_chunksize=120000):
        pre, post, roi, count = batch.columns
        code = roi.dictionary_encode()
        lut = np.array([region(v) for v in code.dictionary.to_pylist()])
        rc = lut[code.indices.fill_null(len(lut) - 1).to_numpy()]
        if roi.null_count:
            rc[roi.is_null().to_numpy(zero_copy_only=False)] = len(REGIONS) - 1
        a, b, count = pre.to_numpy(), post.to_numpy(), count.to_numpy()
        take = rc < len(REGIONS) - 1
        a, b, rc, count = a[take], b[take], rc[take], count[take]
        x = np.minimum(np.searchsorted(ids, a), len(ids) - 1)
        y = np.minimum(np.searchsorted(ids, b), len(ids) - 1)
        key = x * len(ids) + y
        at = np.minimum(np.searchsorted(keys, key), len(keys) - 1)
        keep = (ids[x] == a) & (ids[y] == b) & (keys[at] == key)
        np.add.at(regional, (at[keep], rc[keep]), count[keep])
    regional[:, -1] = w - regional.sum(1)
    assert np.all(regional >= 0)
    # The dominant region of a partner uses all retained incident contact weight.
    inc = np.zeros((len(ids), len(REGIONS)), dtype="int64")
    np.add.at(inc, p, regional)
    np.add.at(inc, q, regional)
    dominant = inc.argmax(1)
    direct = np.zeros((len(ix), 2, len(REGIONS)), dtype="int64")
    partner = np.zeros_like(direct)
    dropped = np.zeros_like(base_hist)
    remove = inc[ix, :-1].argmax(1)
    for d, (focal, other) in enumerate(((q, p), (p, q))):
        i = row[focal]
        keep = i >= 0
        i = i[keep]
        other = other[keep]
        np.add.at(direct[:, d], i, regional[keep])
        np.add.at(partner[:, d], (i, dominant[other]), w[keep])
        a, b = bins[other].T
        np.add.at(dropped, (i, d, a, b), regional[keep, remove[i]])
    assert np.array_equal(direct.sum(2), base_hist.sum((2, 3)))
    assert np.array_equal(partner.sum(2), direct.sum(2))
    assert np.all(base_hist >= dropped)
    return direct, partner, dropped, remove


def prepare_regions():
    prepare.files()
    arrays = {}
    with np.load(OUT / "benchmark.npz") as pack:
        for k in ("fly", "hemi"):
            direct, partner, cut, reg = regional_inputs(
                k, pack[k + "_id"], pack[k + "_hist"]
            )
            arrays[k + "_direct"] = direct
            arrays[k + "_partner"] = partner
            if k == "fly":
                arrays.update(cut=cut, region=reg)
    np.savez_compressed(OUT / "regions.npz", **arrays)


def evaluate():
    with np.load(OUT / "regions.npz") as data, np.load(OUT / "benchmark.npz") as pack:
        q, ref = pack["fly_label"], pack["hemi_label"]
        models = {}
        for name in ("direct", "partner"):
            x, y = [data[k + "_" + name].astype(float) for k in ("fly", "hemi")]
            x /= x.sum(2, keepdims=True)
            y /= y.sum(2, keepdims=True)
            # Equal input/output weights; categorical W1 equals total variation.
            models[name] = sum(cdist(x[:, d], y[:, d], "cityblock") for d in (0, 1)) / 4
        models["bothRegions"] = -(
            retrieve.rank_dist(models["partner"]) + retrieve.rank_dist(models["direct"])
        )
        models["shapeRegions"] = -(
            retrieve.rank_dist(-pack["nblast"])
            + retrieve.rank_dist(models["bothRegions"])
        )
        metrics = {}
        for k, m in models.items():
            value = retrieve.summarize(m, q, ref)[0]
            metrics[k] = {j: v for j, v in value.items() if j != "perType"}
        h = pack["fly_hist"]
        remaining = h - data["cut"]
        frac = 1 - remaining.sum((2, 3)) / h.sum((2, 3))
        defined = (remaining.sum((2, 3)) > 0).all(1)
        d = retrieve.cdf(h)
        gallery = retrieve.cdf(pack["hemi_hist"])
        w = np.array(json.loads((OUT / "metrics.json").read_text())["weights"])
        original, _, margin = retrieve.select(
            retrieve.blend(retrieve.components(d, gallery), w), ref
        )
        after = retrieve.blend(
            retrieve.components(retrieve.cdf(remaining[defined]), gallery), w
        ).argmin(1)
        # Exact per-direction fractions, with a different allowable loss for each query.
        channels = [0, 1, 0, 1]
        bounds = np.array(
            [
                [
                    retrieve.envelope(d[i, j], frac[i, dr])
                    for j, dr in enumerate(channels)
                ]
                for i in np.flatnonzero(defined)
            ]
        )
        safe = margin[defined] > 2 * retrieve.blend(bounds, w) + 1e-12
        changed = ref[original[defined]] != ref[after]
        assert not np.any(safe & changed)
        stress = dict(
            defined=int(defined.sum()),
            emptyDirection=int((~defined).sum()),
            changed=int(changed.sum()),
            certified=int(safe.sum()),
            correctAfter=int(np.sum(ref[after] == q[defined])),
            correctBefore=int(np.sum(ref[original[defined]] == q[defined])),
            removedRegions={
                r: int(np.sum(data["region"] == i)) for i, r in enumerate(REGIONS[:-1])
            },
        )
    return dict(models=metrics, regionalDeletion=stress, regions=REGIONS)


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--prepare",
        action="store_true",
        help="Rebuild the regional input pack from public archives",
    )
    if parser.parse_args().prepare:
        prepare_regions()
    result = evaluate()
    (OUT / "regional-results.json").write_text(json.dumps(result, indent=2) + "\n")
    print(result)
