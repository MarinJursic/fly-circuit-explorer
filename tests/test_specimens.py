import base64
import csv
import json
import unittest

import numpy as np
from analysis import specimens


class SpecimenEvidence(unittest.TestCase):
    def test_gallery_matches_locked_predictions_and_has_valid_geometry(self):
        atlas = json.loads(specimens.OUT.read_text())
        with (specimens.ROOT / "research/data/predictions.csv").open() as f:
            predictions = {r["id"]: r for r in csv.DictReader(f)}
        used = set()
        for case in atlas["cases"]:
            self.assertEqual(case, {k: predictions[case["id"]][k] for k in case})
            used.update([case["id"], case["nblast"], case["primary"]])
        self.assertEqual(used, set(atlas["bodies"]))
        for key, body in atlas["bodies"].items():
            points = np.frombuffer(base64.b64decode(body["xyz"]), "<i2").reshape(-1, 3)
            edges = np.frombuffer(base64.b64decode(body["edges"]), "<u2").reshape(-1, 2)
            self.assertEqual(len(points), body["vertices"])
            self.assertEqual(len(edges), body["edgeCount"])
            self.assertLess(edges.max(), len(points))
            self.assertGreater(np.ptp(points.astype(float), axis=0).min(), 10)
            self.assertEqual(len(body["sha256"]), 64)
            basis = np.array(body["viewBasis"])
            np.testing.assert_allclose(basis @ basis.T, np.eye(3), atol=1e-7)
            if (specimens.CACHE / key).exists():
                rebuilt = specimens.skeleton(
                    key, key in specimens.CASES, body["sha256"]
                )
                self.assertEqual(rebuilt, body)
