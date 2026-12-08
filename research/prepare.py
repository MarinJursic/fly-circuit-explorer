"""Rebuild the compact three-specimen input pack from public releases."""

import csv
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tarfile
from collections import Counter

import numpy as np
import pyarrow as pa
import pyarrow.csv as pcsv
import pyarrow.feather as pf
import pyarrow.ipc as ipc

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from analysis import build

CACHE = ROOT / "work/research-protocol"
OUT = ROOT / "research/data"
SUPP = "https://raw.githubusercontent.com/flyconnectome/flywire_annotations/ebd66db2596fcc39c6950fb54ea3efa00f7fe8a0/supplemental_files/"
ZEN = "https://zenodo.org/records/"
SOURCES = {
    "fafb-v2.1.0.tsv": (
        SUPP + "Supplemental_file1_neuron_annotations.tsv",
        "30be6c73975a70c56d930e27911f36455d3886e15abf383b78edd2a5d679e0b6",
    ),
    "hemibrain-v2.1.0.csv": (
        SUPP + "Supplemental_file5_hemibrain_meta.csv",
        "cf1c6d1821cf9179584e2ba89a614bd1b184234e547b660d378c964ed46fd9e1",
    ),
    "hemi.tar.gz": (
        "https://storage.googleapis.com/hemibrain/v1.2/exported-traced-adjacencies-v1.2.tar.gz",
        "07d8946eb0c4e3a5cb23d5769c9817847494f9fcadbc0ca239eed7bbd5555cf7",
    ),
    "flywire-edges.feather": (
        ZEN + "10676866/files/proofread_connections_783.feather?download=1",
        "f48f972d262323a102aed49af1396b8a",
    ),
    "nblast.feather": (
        ZEN + "10877326/files/nblast_flywire_hemibrain_min_comp.feather?download=1",
        "3ca6d79615e1cd30b37f32a8ae845f32",
    ),
    "nblast-mirror.feather": (
        ZEN
        + "10877326/files/nblast_flywire_mirrored_hemibrain_min_comp.feather?download=1",
        "a0e2089764911fc5fd2d2d14c6aaa6a0",
    ),
}


def files():
    CACHE.mkdir(parents=True, exist_ok=True)
    for name, (url, expected) in SOURCES.items():
        path = CACHE / name
        if not path.exists():
            tmp = path.with_suffix(".part")
            subprocess.run(
                ["curl", "-fLsS", "--retry", "4", url, "-o", str(tmp)], check=True
            )
            tmp.replace(path)
        h = hashlib.sha256() if len(expected) == 64 else hashlib.md5()
        with path.open("rb") as f:
            for block in iter(lambda: f.read(1024 * 1024), b""):
                h.update(block)
        if h.hexdigest() != expected:
            raise ValueError(f"Checksum mismatch: {path.name}")


def metadata():
    counts = {}
    meta = {}

    def retain(key, rows, ident, label, ok):
        rows = list(rows)
        eligible = [
            r
            for r in rows
            if ok(r) and r[label] and not any(s in r[label] for s in ",;")
        ]
        cells = {int(r[ident]): r[label] for r in eligible}
        assert len(cells) == len(eligible)
        meta[key] = cells
        counts[key] = {"cxRows": len(rows), "afterAnnotationFilters": len(cells)}

    path = build.fetch("annotations.feather", build.TABLES + build.ANNOTATIONS)
    lock = json.loads((build.OUT / "sources.json").read_text())
    assert build.digest(path) == lock["annotationSha256"]
    male = pf.read_table(
        path, columns=["bodyId", "type", "class", "status"]
    ).to_pylist()
    retain(
        "male",
        (r for r in male if r["class"] == "CX"),
        "bodyId",
        "type",
        lambda r: r["status"] == "Traced",
    )
    for key, file, sep, ident, label in [
        ("hemi", "hemibrain-v2.1.0.csv", ",", "bodyId", "type"),
        ("fly", "fafb-v2.1.0.tsv", "\t", "root_id", "hemibrain_type"),
    ]:
        with (CACHE / file).open() as f:
            rows = (
                r for r in csv.DictReader(f, delimiter=sep) if r["cell_class"] == "CX"
            )
            retain(
                key,
                rows,
                ident,
                label,
                (
                    (lambda r: r["cropped"] == "False")
                    if key == "hemi"
                    else (lambda r: not r["status"])
                ),
            )
    common = set.intersection(*(set(Counter(v.values())) for v in meta.values()))
    tallies = [Counter(v.values()) for v in meta.values()]
    common = {s for s in common if all(t[s] >= 4 for t in tallies)}
    for k in meta:
        meta[k] = {i: t for i, t in sorted(meta[k].items()) if t in common}
        counts[k]["sharedNamesFourPlus"] = len(meta[k])
    return meta, counts


def nblast(meta):
    rows = np.array(sorted(meta["hemi"]))
    cols = np.array(sorted(meta["fly"]))
    output = np.full((len(cols), len(rows)), np.nan, dtype="float32")
    for file in ("nblast.feather", "nblast-mirror.feather"):
        path = str(CACHE / file)
        with pa.memory_map(path) as mmap:
            names = ipc.open_file(mmap).schema.names
        index = {int(s.split(",")[0]): s for s in names[1:]}
        qids = pf.read_table(path, columns=["query"])["query"].to_numpy()
        assert len(np.unique(qids)) == len(qids)
        qmap = {n: i for i, n in enumerate(qids)}
        keep = np.array([j for j, n in enumerate(rows) if n in qmap])
        get = pa.array([qmap[rows[j]] for j in keep])
        use = [i for i, n in enumerate(cols) if n in index]
        for start in range(0, len(use), 40):
            ix = use[start : start + 40]
            fields = [index[cols[i]] for i in ix]
            tab = pf.read_table(path, columns=fields).take(get)
            values = np.stack([tab[field].to_numpy() for field in fields])
            output[np.ix_(ix, keep)] = np.fmax(output[np.ix_(ix, keep)], values)
    return output


def graph(specimen):
    if specimen == "male":
        stream = build.PrefixReader()
        f = io.BufferedReader(stream)
        assert f.read(8) == b"ARROW1\0\0"
        batches = []
        for batch in ipc.open_stream(f):
            a = np.column_stack([c.to_numpy() for c in batch.columns])
            batches.append(a[a[:, 2] >= 10])
            if a[-1, 2] < 10:
                break
        lock = json.loads((build.OUT / "sources.json").read_text())
        assert [build.digest(p) for p in stream.paths] == lock["rangeHashes"]
        return np.concatenate(batches).T
    if specimen == "hemi":
        with tarfile.open(CACHE / "hemi.tar.gz") as tar:
            f = tar.extractfile(
                "exported-traced-adjacencies-v1.2/traced-total-connections.csv"
            )
            tab = pcsv.read_csv(f)
    else:
        tab = pf.read_table(
            CACHE / "flywire-edges.feather",
            columns=["pre_pt_root_id", "post_pt_root_id", "syn_count"],
        )
        tab = tab.group_by(["pre_pt_root_id", "post_pt_root_id"]).aggregate(
            [("syn_count", "sum")]
        )
        tab = tab.select(["pre_pt_root_id", "post_pt_root_id", "syn_count_sum"])
    tab = tab.filter(pa.compute.greater_equal(tab.column(2), 10))
    return [c.to_numpy().astype("int64") for c in tab.columns]


def profiles(p, q, w, sample):
    keep = p != q
    p, q, w = p[keep], q[keep], w[keep]
    ids = np.unique(np.r_[p, q])
    p, q = np.searchsorted(ids, p), np.searchsorted(ids, q)
    deg = np.column_stack([np.bincount(x, minlength=len(ids)) for x in (q, p)])
    strength = np.column_stack(
        [np.bincount(x, weights=w, minlength=len(ids)) for x in (q, p)]
    )
    bins = np.minimum(15, np.floor(np.log2(1 + deg)).astype(int))
    ix = {int(i): j for j, i in enumerate(sample)}
    lookup = np.array([ix.get(int(i), -1) for i in ids])
    hist = np.zeros((len(sample), 2, 16, 16), dtype="int32")
    simple = np.zeros((len(sample), 4), dtype="int64")
    valid = lookup >= 0
    simple[lookup[valid]] = np.column_stack([deg, strength])[valid]
    for d, (focal, other) in enumerate(((q, p), (p, q))):
        j = lookup[focal]
        k = j >= 0
        a, b = bins[other[k]].T
        np.add.at(hist, (j[k], d, a, b), w[k])
    assert np.array_equal(hist.sum((2, 3)), simple[:, 2:])
    return hist, simple


def main():
    files()
    OUT.mkdir(parents=True, exist_ok=True)
    build.CACHE.mkdir(parents=True, exist_ok=True)
    meta, counts = metadata()
    nb = nblast(meta)
    arrays = {}
    for k, v in meta.items():
        ids = np.array(list(v), dtype="int64")
        labels = np.array(list(v.values()))
        hist, simple = profiles(*graph(k), ids)
        ok = (simple[:, :2] > 0).all(1)
        counts[k]["twoDirections"] = int(ok.sum())
        if k == "fly":
            ok &= np.isfinite(nb).any(1)
        if k == "hemi":
            ok &= np.isfinite(nb).any(0)
        counts[k]["afterGeometryCoverage"] = int(ok.sum())
        arrays[k] = (ids, labels, hist, simple, ok)
    common = set.intersection(*(set(t[1][t[4]]) for t in arrays.values()))
    common = sorted(
        s
        for s in common
        if all(np.sum((t[1] == s) & t[4]) >= 4 for t in arrays.values())
    )
    pack = {}
    masks = {}
    for k, (ids, labels, hist, simple, ok) in arrays.items():
        use = ok & np.isin(labels, common)
        masks[k] = use
        for name, val in zip(
            ("id", "label", "hist", "degree"), (ids, labels, hist, simple)
        ):
            pack[k + "_" + name] = val[use]
        counts[k]["final"] = int(use.sum())
    score = nb[np.ix_(masks["fly"], masks["hemi"])]
    assert np.isfinite(score).all()
    np.savez_compressed(OUT / "benchmark.npz", nblast=score, **pack)
    (OUT / "coverage.json").write_text(
        json.dumps({"specimens": counts, "types": common, "sources": SOURCES}, indent=2)
        + "\n"
    )
    print(counts, len(common), flush=True)


if __name__ == "__main__":
    main()
