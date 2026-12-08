"""Integration check after analysis/build.py has populated the local release cache."""

import json
from pathlib import Path
import unittest

import numpy as np
import pyarrow as pa
import pyarrow.feather as feather
import pyarrow.ipc as ipc

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "work/raw"
DATA = ROOT / "public/data"


@unittest.skipUnless(
    (CACHE / "annotations.feather").exists(),
    "run the source rebuild for integration checks",
)
class ReleaseRoundTrip(unittest.TestCase):
    def test_skeletons_labels_and_directed_weights(self):
        circuit = json.loads((DATA / "circuit.json").read_text())
        benchmark = json.loads((DATA / "benchmark.json").read_text())
        sources = json.loads((DATA / "sources.json").read_text())
        cohort = {s["id"] for s in benchmark["samples"]}
        shown = {n["id"] for n in circuit["neurons"]}
        annotation = {
            r["bodyId"]: r
            for r in feather.read_table(
                CACHE / "annotations.feather", columns=["bodyId", "type", "itoleeHl"]
            ).to_pylist()
            if r["bodyId"] in cohort
        }
        for sample in benchmark["samples"]:
            r = annotation[sample["id"]]
            self.assertEqual(
                (r["type"], r["itoleeHl"].split("_")[0]),
                (sample["type"], sample["lineage"]),
            )
        for n in circuit["neurons"]:
            swc = np.loadtxt(CACHE / f"{n['id']}.swc")
            index = {int(v): i for i, v in enumerate(swc[:, 0])}
            self.assertEqual(n["parents"], [index.get(int(p), -1) for p in swc[:, 6]])
            np.testing.assert_array_equal(n["xyz"], np.round(swc[:, 2:5] * 0.008, 3))
            np.testing.assert_array_equal(n["radii"], np.round(swc[:, 5] * 0.008, 3))
        size = sources["rangeBytes"]
        prefix = b"".join(
            (CACHE / f"weights-{i*size}.range").read_bytes()
            for i in range(len(sources["rangeHashes"]))
        )
        stream = pa.BufferReader(prefix)
        stream.seek(8)
        external, displayed = [], []
        for batch in ipc.open_stream(stream):
            p, q, w = (col.to_numpy() for col in batch.columns)
            incident = (np.isin(p, list(cohort)) | np.isin(q, list(cohort))) & (w >= 10)
            for a, b, v in zip(p[incident], q[incident], w[incident]):
                row = [int(a), int(b), int(v)]
                if (a in cohort) != (b in cohort):
                    external.append(row)
                if a in shown and b in shown and a != b:
                    displayed.append(row)
            if w.min() < 10:
                break
        self.assertEqual(sorted(displayed), circuit["edges"])
        self.assertEqual(sorted(external), benchmark["edges"])
