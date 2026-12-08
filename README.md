# Fly Circuit Explorer

Compare a neuron from one fruit fly with its closest match in another. Rotate the two reconstructions together, then switch between **Shape** and **Shape + wiring** to see which neuron each method picks.

[![Silent recording of two reconstructed neurons rotating together. The amber reference changes when the prediction method changes.](docs/media/Neuron-matches.gif)](https://github.com/MarinJursic/fly-circuit-explorer/releases/download/v1.2.0/Neuron-matches.mp4)

[Download the offline explorer](https://github.com/MarinJursic/fly-circuit-explorer/releases/latest/download/Neural-Circuit-Atlas.html) · [Watch the 9-second video](https://github.com/MarinJursic/fly-circuit-explorer/releases/download/v1.2.0/Neuron-matches.mp4)

## What the results show

**Shape gave the best first match.** Of 843 FlyWire neurons, 726 retrieved a hemibrain neuron with the same published type using shape alone. Adding connection counts and learned wiring patterns brought that down to 330. The wiring features in this experiment made matching across these two flies harder.

| Information used to find the match | Correct first matches | Average accuracy by type |
| --- | ---: | ---: |
| Shape alone (NBLAST) | 726 / 843 | **88.6%** |
| Shape + connection counts | 343 / 843 | 40.0% |
| Shape + counts + learned wiring patterns | 330 / 843 | 42.5% |
| Learned wiring patterns alone | 102 / 843 | 10.4% |

Each of the 61 types gets equal weight in the last column. A correct match means the two published type labels agree. These scores come from one held-out fly and measure agreement with its annotations. They do not establish what a neuron does.

**Try the first pair.** The grey FlyWire neuron is an EPG. Shape picks another EPG. Switch on wiring and the amber neuron changes to an FC2A, a different type. The third pair shows the opposite outcome. Wiring recovers a PFNa that shape alone missed. The four illustrated cases were chosen to show different outcomes. The table covers all 843 queries.

## How a prediction works

```text
FlyWire query                       852 hemibrain reference neurons
      |                                          |
      +--------------- compare each pair --------+
                               |
                +--------------+---------------+
                |                              |
         rank by 3D shape              rank by counts and
             (NBLAST)                  wiring differences
                |                              |
                +--> Shape                     |
                |                              |
                +------ combine all ranks -----+--> Shape + wiring
                Both methods return the top reference neuron.
```

A third fly, Janelia MaleCNS, supplied 891 neurons for fitting and calibration. The final FlyWire test was scored after the protocol was fixed. Type labels guided training and scored the final matches. They never entered the input features. **Circuit** opens seven MaleCNS compass neurons and their measured, directed connections. **Study** shows the full comparison and lets you inspect any query. [Frozen protocol](research/PROTOCOL.md) · [Full study](docs/CROSS-BRAIN.md) · [Mathematics and stability tests](docs/STABILITY.md)

## Run it

Open the downloaded HTML file in a browser to use it offline. To run from source, use Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Open [the viewer on localhost](http://127.0.0.1:4173). Drag either neuron to rotate both. With a drawing focused, use the arrows to rotate, + and − to zoom, Home to reset, M to change methods and F to hide labels. Escape restores them.

## Reproduce the results

Use Python 3.9–3.12. The compact inputs are included.

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python analysis/evaluate.py
python -m research.run
python -m unittest discover -s tests -p 'test_*.py'
npx playwright install chromium
npm test
```

For the illustrated pairs, run `python -m analysis.specimens` to fetch the 12 source skeletons and verify their hashes. The study also includes source rebuild commands, figure generation and exact search timings. [Build and verification guide](AGENTS.md)

## Sources

- FlyWire v783 provided the query reconstructions and their connections. [Whole-brain connectome](https://doi.org/10.1038/s41586-024-07558-y) · [Connectivity release](https://zenodo.org/records/10676866)
- Janelia FlyEM provided the reference neurons and the male compass circuit. [Hemibrain v1.2](https://dvid.io/blog/release-v1.2/) · [MaleCNS v1.0](https://male-cns.janelia.org/download/)
- Schlegel and colleagues published the cross-brain type annotations and shape scores used here. [Cell-typing paper](https://doi.org/10.1038/s41586-024-07686-5) · [Released NBLAST scores](https://zenodo.org/records/10877326) · [NBLAST method](https://doi.org/10.1016/j.neuron.2016.06.012)

[Data and asset licenses](NOTICE.md) · [Software license](LICENSE) · [Citation](CITATION.cff)
