"""Verify the bundled choice/outcome subset against the published Zenodo archive."""

import argparse
from hashlib import sha256
from io import BytesIO, RawIOBase
import json
from pathlib import Path
from urllib.request import Request, urlopen
from zipfile import ZipFile

import numpy as np
from scipy.io import loadmat

from research.training import INPUT, ROOT

URL = "https://zenodo.org/records/7449214/files/Rajagopalan_2022_publicData.zip?download=1"
SIZE = 6492509340
CACHE = ROOT / "work/fly-training"


class RangedArchive(RawIOBase):
    """Provide zipfile only the exact byte ranges needed for selected members."""

    def __init__(self):
        self.cursor = 0

    def seekable(self):
        return True

    def tell(self):
        return self.cursor

    def seek(self, offset, whence=0):
        self.cursor = (0, self.cursor, SIZE)[whence] + offset
        return self.cursor

    def read(self, length=-1):
        end = SIZE if length < 0 else min(SIZE, self.cursor + length)
        if end <= self.cursor:
            return b""
        if end - self.cursor > 12_000_000:
            raise ValueError("Unexpectedly large range. Use --archive with a local copy.")
        name = CACHE / f"range-{self.cursor}-{end}"
        if not name.exists():
            byte_range = f"{self.cursor}-{end - 1}"
            request = Request(URL + "&slice=" + byte_range, headers={"Range": "bytes=" + byte_range})
            with urlopen(request, timeout=30) as reply:
                if reply.headers.get("Content-Range") != f"bytes {byte_range}/{SIZE}":
                    raise IOError("Zenodo did not return the requested partial archive.")
                raw = reply.read(end - self.cursor + 1)
            if len(raw) != end - self.cursor:
                raise IOError("Truncated or oversized archive response.")
            name.write_bytes(raw)
        self.cursor = end
        return name.read_bytes()


def verify(archive, records):
    paths = sorted(
        member.rsplit("/", 1)[0] for member in archive.namelist()
        if "/Fig2_Fig4_" in member and member.endswith("/reward_order.mat")
    )
    if paths != [row["path"] for row in records]:
        raise ValueError("Archived sessions do not match the recorded selection.")
    for row in records:
        arrays = {}
        for name, expected in row["hash"].items():
            raw = archive.read(f"{row['path']}/{name}.mat")
            if sha256(raw).hexdigest() != expected:
                raise ValueError(f"Source changed: {row['path']}/{name}.mat")
            arrays[name] = loadmat(BytesIO(raw))[name].T
        choice, reward = arrays["choice_order"], arrays["reward_order"]
        if not np.all(reward[reward != 0] == choice[reward != 0]):
            raise ValueError(f"Invalid source outcome: {row['path']}")
        if (choice.astype(int) - 1).tolist() != row["choice"] or (reward != 0).astype(int).tolist() != row["reward"]:
            raise ValueError(f"Choices or rewards changed: {row['path']}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, help="Local copy of Rajagopalan_2022_publicData.zip")
    args = parser.parse_args()
    records = json.loads(INPUT.read_text())
    CACHE.mkdir(parents=True, exist_ok=True)
    with ZipFile(args.archive or RangedArchive()) as archive:
        verify(archive, records)
    print(f"Verified {len(records)} archived sessions and {2 * len(records)} MAT checksums.")


if __name__ == "__main__":
    main()
