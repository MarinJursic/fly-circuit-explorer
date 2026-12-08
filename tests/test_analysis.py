import json
from pathlib import Path
import unittest

import numpy as np
from analysis.evaluate import evaluate

DATA = Path(__file__).resolve().parents[1] / "public/data"


def read(name):
    return json.loads((DATA / (name + ".json")).read_text())


class AtlasContracts(unittest.TestCase):
    def test_graph_and_real_geometry(self):
        c = read("circuit")
        self.assertEqual(c["release"], "male-cns:v1.0")
        self.assertEqual((len(c["neurons"]), len(c["edges"])), (7, 35))
        bodies = {n["id"] for n in c["neurons"]}
        self.assertIn(c["anchor"], bodies)
        self.assertEqual(len({(p, q) for p, q, w in c["edges"]}), 35)
        self.assertTrue(
            all(
                p in bodies and q in bodies and p != q and w >= c["threshold"]
                for p, q, w in c["edges"]
            )
        )
        for n in c["neurons"]:
            xyz = np.array(n["xyz"])
            par = n["parents"]
            self.assertEqual(xyz.shape, (len(par), 3))
            self.assertEqual(len(n["radii"]), len(par))
            self.assertTrue(np.all(np.isfinite(xyz)))
            self.assertIn(-1, par)
            self.assertTrue(all(-1 <= p < len(par) for p in par))
            # The export preserves the release's forest, including detached components.
            for i in range(len(par)):
                seen = set()
                while i != -1:
                    self.assertNotIn(i, seen)
                    seen.add(i)
                    i = par[i]

    def test_features_and_nearest_neighbour_isolation(self):
        d, r = read("benchmark"), read("results")
        samples = {s["id"]: s for s in d["samples"]}
        self.assertEqual(len(samples), 106)
        self.assertTrue(all(len(s["morphology"]) == 10 for s in samples.values()))
        self.assertTrue(
            all((p in samples) != (q in samples) and w >= 10 for p, q, w in d["edges"])
        )
        self.assertEqual(len(r["predictions"]), len(samples))
        self.assertEqual({q["id"] for q in r["predictions"]}, set(samples))
        for q in r["predictions"]:
            for key in ["shape", "combined"]:
                ref = samples[q[key]["id"]]
                self.assertNotEqual(ref["lineage"], q["lineage"])
                self.assertEqual(ref["type"], q[key]["type"])
        for f in r["folds"]:
            self.assertEqual(f["train"] + f["test"], 106)
            self.assertEqual(set(f["shape"]["perType"]), set(r["labels"]))

    def test_recompute_published_results(self):
        d, r = read("benchmark"), read("results")
        self.assertEqual(evaluate(d), r)
        for key in ["shape", "combined"]:
            per = r[key]["perType"].values()
            self.assertEqual(sum(v["hits"] for v in per), r[key]["hits"])
            self.assertAlmostEqual(
                sum(v["hits"] / v["n"] for v in per) / len(r["labels"]), r[key]["macro"]
            )
        case = r["falseMatch"]
        self.assertNotEqual(case[r["falseModel"]]["type"], case["expected"])
        # Permuting the type names changes scoring labels, never the retrieved body IDs.
        mapping = dict(zip(r["labels"], reversed(r["labels"])))
        for s in d["samples"]:
            s["type"] = mapping[s["type"]]
        blind = evaluate(d)
        for a, b in zip(r["predictions"], blind["predictions"]):
            self.assertEqual(
                [a[k]["id"] for k in ("shape", "combined")],
                [b[k]["id"] for k in ("shape", "combined")],
            )
