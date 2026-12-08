"""Rebuild the four illustrated cross-brain predictions from public per-body skeletons."""

import base64
import csv
from hashlib import sha256
import io
import json
from pathlib import Path
import subprocess

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/data/specimens.json"
CACHE = ROOT / "work/raw/specimens"
FLY = "https://flyem.mrc-lmb.cam.ac.uk/flyconnectome/flywire_skeletons_783/{}"
HEMI = (
    "https://hemibrain-dvid.janelia.org/api/node/31597d95bd844060b0ccc928a1a8a0a4/"
    "segmentation_skeletons/key/{}_swc"
)
CASES = [
    "720575940604801993",
    "720575940602747360",
    "720575940603747360",
    "720575940620024534",
]


def pack(array, dtype):
    return base64.b64encode(np.ascontiguousarray(array, dtype=dtype).tobytes()).decode()


def skeleton(body, query, expected):
    url = (FLY if query else HEMI).format(body)
    path = CACHE / body
    if not path.exists():
        temp = path.with_suffix(".part")
        subprocess.run(
            ["curl", "-fsSL", "--retry", "3", url, "-o", str(temp)], check=True
        )
        temp.replace(path)
    blob = path.read_bytes()
    digest = sha256(blob).hexdigest()
    if expected and digest != expected:
        raise ValueError(f"Source skeleton changed for {body}")
    if query:
        n, m = map(int, np.frombuffer(blob, "<u4", 2))
        points = np.frombuffer(blob, "<f4", n * 3, 8).reshape(-1, 3) / 1000.0
        edges = np.frombuffer(blob, "<u4", m * 2, 8 + n * 12).reshape(-1, 2)
        radii = np.frombuffer(blob, "<f4", n, 8 + n * 12 + m * 8) / 1000.0
        assert len(blob) == 8 + n * 16 + m * 8
    else:
        swc = np.loadtxt(io.BytesIO(blob))
        points, radii = swc[:, 2:5] * 0.008, swc[:, 5] * 0.008
        ids = {int(v): i for i, v in enumerate(swc[:, 0])}
        edges = np.array([(ids[int(p)], i) for i, p in enumerate(swc[:, 6]) if p >= 0])
    assert np.isfinite(points).all() and np.isfinite(radii).all()
    assert 0 <= edges.min() <= edges.max() < len(points) < 65536
    points = points.astype(float)
    origin = (points.min(0) + points.max(0)) / 2
    offsets = np.rint((points - origin) * 100)
    assert np.abs(offsets).max() < 32768
    # Each specimen has a reproducible display orientation. No registration or scoring uses it.
    axis = np.linalg.eigh(np.cov(points.T))[1][:, ::-1]
    projected = (points - points.mean(0)) @ axis
    axis[:, :2] *= np.where(np.sum(projected[:, :2] ** 3, axis=0) < 0, -1, 1)
    axis[:, 2] = np.cross(axis[:, 0], axis[:, 1])
    return {
        "source": url,
        "sha256": digest,
        "vertices": len(points),
        "edgeCount": len(edges),
        "originUm": origin.round(6).tolist(),
        "viewBasis": axis.T.round(8).tolist(),
        "xyz": pack(offsets, "<i2"),
        "edges": pack(edges, "<u2"),
        "radii": pack(np.rint(radii * 100).clip(0, 65535), "<u2"),
    }


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    old = json.loads(OUT.read_text())["bodies"] if OUT.exists() else {}
    with (ROOT / "research/data/predictions.csv").open() as f:
        rows = {r["id"]: r for r in csv.DictReader(f)}
    cases, bodies = [], {}
    for body in CASES:
        row = rows[body]
        case = {
            k: row[k]
            for k in ("id", "type", "nblast", "nblastType", "primary", "primaryType")
        }
        cases.append(case)
        for key in ("id", "nblast", "primary"):
            target = case[key]
            if target not in bodies:
                bodies[target] = skeleton(
                    target, key == "id", old.get(target, {}).get("sha256")
                )
    OUT.write_text(
        json.dumps({"cases": cases, "bodies": bodies}, separators=(",", ":")) + "\n"
    )
    print(
        f"{len(cases)} queries; {len(bodies)} source skeletons; {sum(b['vertices'] for b in bodies.values())} vertices"
    )


if __name__ == "__main__":
    main()
