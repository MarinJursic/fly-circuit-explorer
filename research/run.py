"""Reproduce the full release from the bundled small derivatives."""

import argparse
import json
import subprocess
import sys
from . import retrieve


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--from-source",
        action="store_true",
        help="Fetch and verify upstream archives first",
    )
    source = parser.parse_args().from_source
    root = retrieve.ROOT

    def run(module, *args):
        subprocess.run(
            [sys.executable, "-W", "error", "-m", "research." + module, *args],
            cwd=root,
            check=True,
        )

    if source:
        run("prepare")
    run("pilot")
    run("retrieve")
    run("regions", *(["--prepare"] if source else []))
    run("certify")
    run("kernel")
    names = {
        "regions": "regional-results",
        "certificates": "certificates",
        "kernel": "kernel",
        "pilot": "pilot",
    }
    data = {
        key: json.loads((retrieve.OUT / (file + ".json")).read_text())
        for key, file in names.items()
    }
    (root / "public/data/diagnostics.json").write_text(
        json.dumps(data, separators=(",", ":"), allow_nan=False) + "\n"
    )


if __name__ == "__main__":
    main()
