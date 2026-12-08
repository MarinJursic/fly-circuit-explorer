"""Rebuild the small MaleCNS v1.0 derivative from anonymous release objects."""

from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import io
import json
import re
import subprocess

import numpy as np
import pyarrow as pa
import pyarrow.feather as feather
import pyarrow.ipc as ipc

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "work/raw"
OUT = ROOT / "public/data"
BASE = "https://storage.googleapis.com/flyem-male-cns/v1.0"
TABLES = BASE + "/connectome-data/flat-connectome/"
SKEL = BASE + "/segmentation/skeletons-malecns/skeletons-swc/"
ANNOTATIONS = "body-annotations-male-cns-v1.0-minconf-0.5.feather"
WEIGHTS = "connectome-weights-male-cns-v1.0-minconf-0.5.feather"
TYPES = ["EPG", "PEG", "PEN_a(PEN1)", "PEN_b(PEN2)"]
MIN_WEIGHT = 10
CHUNK = 4 * 1024 * 1024


def write_json(name, content):
    path = OUT / name
    path.write_text(json.dumps(content, separators=(",", ":"), allow_nan=False) + "\n")


def fetch(name, url, byte_range=None):
    path = CACHE / name
    if not path.exists():
        target = path.with_suffix(path.suffix + ".part")
        args = [
            "curl",
            "--fail",
            "--silent",
            "--show-error",
            "--location",
            "--retry",
            "4",
        ]
        if byte_range:
            args.extend(["--range", byte_range])
        subprocess.run(args + [url, "--output", str(target)], check=True)
        target.replace(path)
    return path


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


class PrefixReader(io.RawIOBase):
    """Supply Arrow's streaming reader with bounded, cached HTTP byte ranges."""

    def __init__(self):
        self.pos = 0
        self.chunk = b""
        self.paths = []

    def readable(self):
        return True

    def readinto(self, dest):
        if not len(dest):
            return 0
        offset = self.pos % CHUNK
        if not offset:
            path = fetch(
                f"weights-{self.pos}.range",
                TABLES + WEIGHTS,
                f"{self.pos}-{self.pos + CHUNK - 1}",
            )
            self.chunk = path.read_bytes()
            if len(self.chunk) != CHUNK:
                raise ValueError("Server returned a different byte range")
            self.paths.append(path)
        count = min(CHUNK - offset, len(dest))
        dest[:count] = self.chunk[offset : offset + count]
        self.pos += count
        return count


def edge_subset(body_ids):
    raw = PrefixReader()
    source = io.BufferedReader(raw)
    assert source.read(8) == b"ARROW1\0\0"
    edges = []
    previous = float("inf")
    scanned = 0
    for batch in ipc.open_stream(source):
        pre, post, weight = (col.to_numpy() for col in batch.columns)
        assert weight[0] <= previous and np.all(weight[1:] <= weight[:-1])
        previous = weight[-1]
        scanned += len(weight)
        keep = (weight >= MIN_WEIGHT) & (
            np.isin(pre, body_ids) | np.isin(post, body_ids)
        )
        edges.extend(
            zip(pre[keep].tolist(), post[keep].tolist(), weight[keep].tolist())
        )
        if previous < MIN_WEIGHT:
            break
    assert previous < MIN_WEIGHT
    print(f"Scanned {scanned:,} sorted rows in {len(raw.paths)} ranges", flush=True)
    return sorted(edges), raw.paths, scanned


def skeleton(body):
    path = fetch(f"{body}.swc", SKEL + f"{body}.swc")
    swc = np.loadtxt(path)
    coords = swc[:, 2:5] * 0.008  # release voxels to micrometres
    idx = {int(n): i for i, n in enumerate(swc[:, 0])}
    parents = np.array([idx[int(n)] if n >= 0 else -1 for n in swc[:, 6]])
    assert len(idx) == len(coords) and np.isfinite(coords).all()
    children = np.flatnonzero(parents >= 0)
    start, end = coords[parents[children]], coords[children]
    lengths = np.linalg.norm(end - start, axis=1)
    centers = (start + end) / 2
    mean = np.average(centers, axis=0, weights=lengths)
    # Continuous uniform mass along each line segment, independent of node density.
    dc = centers - mean
    delta = end - start
    cov = (
        np.einsum("ni,nj,n->ij", dc, dc, lengths)
        + np.einsum("ni,nj,n->ij", delta, delta, lengths) / 12
    ) / lengths.sum()
    features = np.r_[
        mean,
        np.ptp(coords, axis=0),
        np.sqrt(np.maximum(np.linalg.eigvalsh(cov), 0)),
        np.log1p(lengths.sum()),
    ]
    return (
        features.round(6).tolist(),
        coords,
        parents,
        np.round(swc[:, 5] * 0.008, 3),
        digest(path),
    )


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    ann = fetch("annotations.feather", TABLES + ANNOTATIONS)
    columns = ["bodyId", "type", "instance", "somaSide", "status", "itoleeHl"]
    rows = [
        r
        for r in feather.read_table(ann, columns=columns).to_pylist()
        if r["type"] in TYPES and r["status"] == "Traced"
    ]
    rows.sort(key=lambda r: r["bodyId"])
    ids = [r["bodyId"] for r in rows]
    edges, ranges, scanned = edge_subset(ids)
    with ThreadPoolExecutor(max_workers=8) as pool:
        trees = dict(zip(ids, pool.map(skeleton, ids)))
    samples = []
    for r in rows:
        body = r["bodyId"]
        group = re.fullmatch(r"(DM[1-4])_CX_.*", r["itoleeHl"]).group(1)
        samples.append(
            dict(
                id=body,
                type=r["type"],
                instance=r["instance"],
                side=r["somaSide"],
                lineage=group,
                morphology=trees[body][0],
            )
        )
    inside = set(ids)
    internal = [e for e in edges if e[0] in inside and e[1] in inside and e[0] != e[1]]
    # Select an EPG with strong reciprocal local coverage; deterministic, independent of retrieval.
    anchor = max(
        (r["bodyId"] for r in rows if r["type"] == "EPG"),
        key=lambda b: (
            min(
                sum(w for p, q, w in internal if p == b),
                sum(w for p, q, w in internal if q == b),
            ),
            -b,
        ),
    )
    upstream = sorted(((-w, p) for p, q, w in internal if q == anchor))
    downstream = sorted(((-w, q) for p, q, w in internal if p == anchor))
    chosen = list(
        dict.fromkeys(
            [anchor] + [n for _, n in upstream[:5]] + [n for _, n in downstream[:5]]
        )
    )
    neurons = []
    for b in chosen:
        _, xyz, par, radii, _ = trees[b]
        info = next(s for s in samples if s["id"] == b)
        neurons.append(
            {k: info[k] for k in ("id", "type", "instance", "side", "lineage")}
            | {
                "xyz": np.round(xyz, 3).tolist(),
                "parents": par.tolist(),
                "radii": radii.tolist(),
            }
        )
    shown = [e for e in internal if e[0] in chosen and e[1] in chosen]
    manifest = dict(
        release="male-cns:v1.0",
        annotationUrl=TABLES + ANNOTATIONS,
        annotationSha256=digest(ann),
        weightUrl=TABLES + WEIGHTS,
        rangeBytes=CHUNK,
        rangeHashes=[digest(p) for p in ranges],
        rowsScanned=scanned,
        minWeight=MIN_WEIGHT,
        skeletonBase=SKEL,
        skeletonSha256={str(b): trees[b][4] for b in ids},
    )
    lock = OUT / "sources.json"
    if lock.exists() and json.loads(lock.read_text()) != manifest:
        raise ValueError("Source provenance differs from the checked-in v1.0 manifest")
    write_json(
        "circuit.json",
        dict(
            release="male-cns:v1.0",
            units="µm",
            threshold=MIN_WEIGHT,
            anchor=anchor,
            neurons=neurons,
            edges=shown,
        ),
    )
    # Label-free external partner IDs identify adjacency channels, never numerical covariates.
    write_json(
        "benchmark.json",
        dict(
            samples=samples,
            edges=[e for e in edges if (e[0] in inside) != (e[1] in inside)],
        ),
    )
    write_json("sources.json", manifest)
    print(
        f"{len(samples)} evaluation bodies; {len(chosen)} displayed; {len(shown)} directed edges"
    )
    print(Counter(r["type"] for r in samples))


if __name__ == "__main__":
    main()
