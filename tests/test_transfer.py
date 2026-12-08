"""Empirical contracts and clearly separate finite synthetic math checks."""

import csv
from itertools import product
import json
import unittest

import numpy as np
import pyarrow as pa
import pyarrow.feather as pf
import pyarrow.ipc as ipc
from scipy.stats import wasserstein_distance

from research import certify, prepare, retrieve, search


class CrossBrainContracts(unittest.TestCase):
    def test_release_metrics_against_each_query_and_reference(self):
        with np.load(retrieve.OUT / "benchmark.npz") as pack:
            metrics, rows = retrieve.evaluate(pack)
            scores = json.loads(retrieve.UI.read_text())
            self.assertEqual(len(set(pack["fly_id"])), 843)
            self.assertEqual(len(set(pack["hemi_id"])), 852)
            self.assertEqual(len(set(pack["fly_label"])), 61)
            self.assertEqual(set(pack["hemi_label"]), set(pack["fly_label"]))
            with (retrieve.OUT / "predictions.csv").open() as f:
                saved = list(csv.DictReader(f))
            for method, m in metrics["models"].items():
                self.assertEqual(m["hits"], scores["models"][method]["hits"])
                self.assertAlmostEqual(
                    m["macro"], scores["models"][method]["macro"], places=9
                )
                self.assertEqual([r[method] for r in rows], [r[method] for r in saved])
            self.assertEqual([r["id"] for r in saved], [str(i) for i in pack["fly_id"]])
            for k in ("male", "fly", "hemi"):
                np.testing.assert_array_equal(
                    pack[k + "_hist"].sum((2, 3)), pack[k + "_degree"][:, 2:]
                )
            for r in metrics["stability"]:
                self.assertLessEqual(r["uniform"], r["certified"])
            self.assertEqual(metrics["models"]["nblast"]["hits"], 726)

    def test_exact_search_and_exploratory_scope(self):
        with np.load(retrieve.OUT / "benchmark.npz") as p:
            a, b = retrieve.cdf(p["fly_hist"]), retrieve.cdf(p["hemi_hist"])
            w = np.array(
                json.loads((retrieve.OUT / "metrics.json").read_text())["weights"]
            )
            filtered, candidates = search.filtered(a, b, w)
            brute = retrieve.blend(retrieve.components(a, b), w).argmin(1)
            np.testing.assert_array_equal(filtered, brute)
            self.assertLess(candidates, len(a) * len(b))
        d = json.loads((retrieve.ROOT / "public/data/diagnostics.json").read_text())
        s = d["regions"]["regionalDeletion"]
        self.assertEqual(s["defined"] + s["emptyDirection"], 843)
        o = d["kernel"]["openSet"]
        self.assertFalse(
            set(o["calibrationUnknownFamilies"]) & set(o["testUnknownFamilies"])
        )
        self.assertGreater(o["unknown"], 0)
        self.assertEqual(d["certificates"]["certificates"][1]["pairwise"], 352)

    @unittest.skipUnless(
        (prepare.CACHE / "nblast.feather").exists(),
        "optional raw NBLAST integration check",
    )
    def test_nblast_against_individual_named_source_columns(self):
        with np.load(retrieve.OUT / "benchmark.npz") as p:
            subset = np.linspace(0, len(p["fly_id"]) - 1, 17, dtype=int)
            expected = np.full((len(subset), len(p["hemi_id"])), np.nan)
            for name in ("nblast.feather", "nblast-mirror.feather"):
                f = str(prepare.CACHE / name)
                with pa.memory_map(f) as mmap:
                    mapping = {
                        int(k.split(",")[0]): k
                        for k in ipc.open_file(mmap).schema.names[1:]
                    }
                index = {
                    n: i
                    for i, n in enumerate(
                        pf.read_table(f, columns=["query"])["query"].to_numpy()
                    )
                }
                take = [index[n] for n in p["hemi_id"]]
                for i, j in enumerate(subset):
                    field = mapping.get(p["fly_id"][j])
                    if field:
                        vals = pf.read_table(f, columns=[field])[field].to_numpy()[take]
                        expected[i] = np.fmax(expected[i], vals)
            np.testing.assert_array_equal(expected, p["nblast"][subset])


class SyntheticMathContracts(unittest.TestCase):
    def test_every_integer_trimming_on_three_bins(self):
        support = np.linspace(0, 1, 3)
        w = np.full(4, 0.25)
        refs = np.array([[4, 2, 1], [1, 1, 5], [2, 4, 1]])
        g = np.cumsum(refs / refs.sum(1, keepdims=True), axis=1)[:, :-1]
        g = np.repeat(g[:, None, :], 4, axis=1)
        types = np.array(["A", "B", "C"])
        for hist in ([3, 2, 2], [4, 2, 1], [1, 4, 2], [2, 2, 3]):
            h = np.array(hist)
            x = np.cumsum(h / h.sum())[:-1]
            spread = np.tile(x, (4, 1))
            base = retrieve.blend(retrieve.components(spread[None], g), w)[0]
            win = base.argmin()
            for removed in product(*(range(v + 1) for v in h)):
                keep = h - np.array(removed)
                if keep.sum() == 0:
                    continue
                delta = sum(removed) / h.sum()
                changed = np.cumsum(keep / keep.sum())[:-1]
                dist = wasserstein_distance(support, support, h, keep)
                self.assertAlmostEqual(dist, np.abs(changed - x).mean())
                self.assertLessEqual(dist, retrieve.envelope(x, delta) + 1e-12)
                if certify.pair_certificate(spread, g, w, types, win, delta) > 1e-12:
                    actual = np.abs(g - changed).mean((1, 2)).argmin()
                    self.assertEqual(actual, win)
