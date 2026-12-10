"""Rebuild the annotated fly-brain recording excerpt used by the habitat HUD."""

import argparse
import base64
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from scipy.io import loadmat

SOURCE = "https://api.figshare.com/v2/file/download/22690805"
RECORD = "https://doi.org/10.26180/5ebe420ae8d89"
CHECKSUM = "c1d90525273f45a779719dab879ea4baed620242ec86e062061f8a32d99ba187"
ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "work" / "hud-research" / "split2250_bipolarRerefType1_lineNoiseRemoved_postPuffpreStim.mat"
OUTPUT = ROOT / "src" / "training" / "lfp.json"

SAMPLE_RATE = 1000
WINDOW = SAMPLE_RATE
HOP = 125
BAND = (1, 80)
SCALE = 0.01


def source_file(path):
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        with urlopen(SOURCE, timeout=90) as response:
            data = response.read()
        if hashlib.sha256(data).hexdigest() != CHECKSUM:
            raise ValueError("The downloaded recording does not match the pinned SHA-256.")
        path.write_bytes(data)
    if hashlib.sha256(path.read_bytes()).hexdigest() != CHECKSUM:
        raise ValueError(f"{path.name} does not match the pinned SHA-256.")
    return path


def build(path):
    data = loadmat(source_file(path), variable_names=["fly_data"])["fly_data"]
    if data.shape != (2250, 15, 8, 13, 2):
        raise ValueError(f"Unexpected recording dimensions: {data.shape}")
    # First fly, most central bipolar channel, awake condition, epochs in source order.
    clip = data[:, 0, :, 0, 0].T.ravel()
    quantized = np.rint(clip / SCALE)
    if not np.isfinite(quantized).all() or np.max(np.abs(quantized)) > np.iinfo("<i2").max:
        raise ValueError("The excerpt cannot be represented as signed 16-bit samples.")
    samples = quantized.astype("<i2")
    values = samples * SCALE
    frequencies = np.fft.rfftfreq(WINDOW, 1 / SAMPLE_RATE)
    band = (frequencies >= BAND[0]) & (frequencies <= BAND[1])
    hann = np.hanning(WINDOW)
    time = np.arange(WINDOW) - (WINDOW - 1) / 2
    time_power = np.sum(time**2)
    windows = []
    for offset in range(0, len(values) - WINDOW + 1, HOP):
        centered = values[offset : offset + WINDOW].copy()
        centered -= np.mean(centered)
        rms = np.sqrt(np.mean(centered**2))
        detrended = centered - time * np.sum(time * centered) / time_power
        power = np.abs(np.fft.rfft(detrended * hann)) ** 2
        peak = frequencies[band][np.argmax(power[band])]
        windows.append([round(float(rms), 2), int(peak)])
    return {
        "source": RECORD,
        "sha256": CHECKSUM,
        "license": "CC BY 4.0",
        "sampleRateHz": SAMPLE_RATE,
        "fly": 1,
        "channel": 1,
        "condition": "awake",
        "scaleMicrovolts": SCALE,
        "sampleCount": len(samples),
        "windowSamples": WINDOW,
        "hopSamples": HOP,
        "frequencyBandHz": BAND,
        "windows": windows,
        "samples": base64.b64encode(samples.tobytes()).decode("ascii"),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=CACHE, help="Local copy of the publisher's MAT file")
    args = parser.parse_args()
    result = build(args.source)
    OUTPUT.write_text(json.dumps(result, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{result['sampleCount']} samples, {len(result['windows'])} windows")


if __name__ == "__main__":
    main()
