"""Rebuild the three FlyWire neurons used in the training lab."""

import json

from analysis.specimens import CACHE, ROOT, skeleton

OUT = ROOT / "src/training/brain.json"
CELLS = (
    ("odor", "KCab", "720575940603688224"),
    ("reward", "PAM11", "720575940634953079"),
    ("output", "MBON07", "720575940623381956"),
)


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    cells = {}
    for role, name, body in CELLS:
        geometry = skeleton(body, True, old.get(role, {}).get("sha256"))
        for key in ("viewBasis", "radii"):
            del geometry[key]
        cells[role] = {"body": body, "name": name, **geometry}
    OUT.write_text(json.dumps(cells, separators=(",", ":")) + "\n")
    for role, cell in cells.items():
        print(f"{role}: {cell['name']} {cell['body']} · {cell['vertices']} points · {cell['edgeCount']} edges")


if __name__ == "__main__":
    main()
