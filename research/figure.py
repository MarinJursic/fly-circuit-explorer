"""Generate the study figure from checked-in result files (Matplotlib 3.9.4)."""

import json
from pathlib import Path
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

ROOT = Path(__file__).resolve().parents[1]


def read(name):
    return json.loads((ROOT / "research/data" / (name + ".json")).read_text())


m = read("metrics")
c = read("certificates")
x = read("regional-results")
plt.rcParams.update(
    {
        "font.family": "DejaVu Sans",
        "font.size": 10,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.spines.left": False,
        "axes.labelcolor": "#24302d",
        "text.color": "#24302d",
        "axes.edgecolor": "#a8b1ac",
    }
)
fig, axes = plt.subplots(
    1, 2, figsize=(11.8, 4.7), gridspec_kw={"width_ratios": [1.25, 1]}
)
fig.subplots_adjust(left=0.22, right=0.98, bottom=0.18, top=0.75, wspace=0.33)
fig.text(0.035, 0.94, "Neuron-type retrieval across flies", fontsize=19, weight="bold")
fig.text(
    0.035,
    0.87,
    "843 FlyWire queries  /  852 hemibrain references  /  61 published types",
    fontsize=10,
    color="#54645e",
)
ax = axes[0]
order = ["nblast", "primary", "shapeDegree", "fixed", "learned", "degree"]
names = [
    "NBLAST morphology",
    "Morphology + counts + transport",
    "Morphology + counts",
    "Fixed transport",
    "Learned transport",
    "Counts and strengths",
]
values = [100 * m["models"][k]["macro"] for k in order]
y = np.arange(6)
ax.barh(y, values, color=["#967124"] + ["#647670"] * 5, height=0.55)
ax.set_yticks(y, names, fontsize=9)
ax.invert_yaxis()
ax.set_xlim(0, 104)
for i, n in enumerate(values):
    ax.text(n + 1, i, f"{n:.1f}", va="center", fontsize=9)
ax.set_xlabel("Macro top-1 (%)")
ax.set_title("Held-out retrieval", loc="left", weight="bold")
ax.tick_params(axis="y", length=0)
ax.grid(axis="x", alpha=0.12)
ax.set_axisbelow(True)
ax = axes[1]
rows = c["certificates"]
ds = [round(a["delta"] * 100) for a in rows]
right = [a["pairwise"] - a["pairwiseWrong"] for a in rows]
wrong = [a["pairwiseWrong"] for a in rows]
ax.bar(range(4), right, color="#497264", label="Correct", width=0.58)
ax.bar(range(4), wrong, bottom=right, color="#c8c0ab", label="Wrong", width=0.58)
for i, t in enumerate(rows):
    ax.text(i, t["pairwise"] + 13, str(t["pairwise"]), ha="center", fontsize=9)
ax.set_xticks(range(4), [str(n) + "%" for n in ds])
ax.set_xlabel("Allowed query-weight deletion")
ax.set_ylabel("Certified queries", labelpad=1)
ax.set_ylim(0, 850)
ax.set_title("Stable wiring predictions", loc="left", weight="bold")
ax.grid(axis="y", alpha=0.15)
ax.set_axisbelow(True)
ax.legend(frameon=False, loc="upper right", fontsize=9)
fig.savefig(
    ROOT / "docs/screens/Study-results.png",
    dpi=160,
    facecolor="white",
    metadata={"Title": "Held-out retrieval and deletion stability"},
)
