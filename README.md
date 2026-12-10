# Fly Circuit Explorer

**Can you recognize the same kind of brain cell in two different fruit flies?** Open one of four examples to see a cell from one fly beside its closest match in another. You can rotate them together, then ask for a second match that also takes their wiring into account.

Researchers comparing two brain maps need to decide which cells correspond. This tool lets them inspect a proposed match and see when two methods disagree. We tested the methods on cells that scientists had already labeled, so we could check how often each method picked the right kind.

[![Walkthrough of the live explorer. An EPG cell stays on the left. Switching from Shape to Shape + wiring changes the match on the right from EPG to FC2A. Study opens the results for all 843 cells.](docs/media/How-it-works.gif)](https://github.com/MarinJursic/fly-circuit-explorer/releases/download/v1.2.1/How-it-works.mp4)

In the clip, **EPG** and **FC2A** are names for two different kinds of cells. Watch the cell on the right when the pointer clicks **Shape + wiring**. The cell on the left stays the same, but its suggested match changes from the correct type to a different one.

[Watch the 16-second walkthrough](https://github.com/MarinJursic/fly-circuit-explorer/releases/download/v1.2.1/How-it-works.mp4) · [Download the offline explorer](https://github.com/MarinJursic/fly-circuit-explorer/releases/latest/download/Neural-Circuit-Atlas.html)

## Explore a fly habitat

Explore opens into a full-screen habitat. Drag food or rocks, change the wind, or tap near the fly while it forages. The dark HUD replays electrical activity recorded inside a fruit fly's brain. It shows the voltage strength and strongest frequency in the displayed second while the simulated fly continues to explore.

[![Silent demo. The fly moves while the brain recording plays. The pointer moves a food source and switches the wind.](public/media/Fly-Brain-Recording.gif)](https://neural-circuit-atlas.vercel.app/media/Fly-Brain-Recording.mp4)

[Open the live fly lab](https://neural-circuit-atlas.vercel.app/training.html) · [Play the silent MP4](https://neural-circuit-atlas.vercel.app/media/Fly-Brain-Recording.mp4) · [Habitat controls and recording source](docs/TRAINING.md#explore-the-habitat)

## Train a fruit fly

Run a trial to see which scent the fly chooses. Open **Scents** or select either dish to move it, remove it or change its reward. Swap the rewards and run more trials to see how its next choice changes. The brain view highlights model signals on real FlyWire neurons. **Replay** shows one fly’s 240 recorded choices.

![A scent moves, the fly follows a reward, and reconstructed neurons brighten as the model updates.](docs/media/Training-Showcase.gif)

The reward learner predicted the next choice better than the previous-choice baseline on 14 of 18 held-out sessions. Average log loss dropped from **0.666** to **0.648**. Lower is better. [Open the live fly lab](https://neural-circuit-atlas.vercel.app/training.html) · [Methods and sources](docs/TRAINING.md)

## What the results show

**Shape alone picked the right kind for 726 of 843 cells.** When we added connection counts and wiring patterns, the number fell to **330 of 843**. For these two flies, shape was the more reliable guide.

| Information used to find the match | Correct first matches | Average accuracy by type |
| --- | ---: | ---: |
| Shape alone (NBLAST) | 726 / 843 | **88.6%** |
| Shape + connection counts | 343 / 843 | 40.0% |
| Shape + counts + learned wiring patterns | 330 / 843 | 42.5% |
| Learned wiring patterns alone | 102 / 843 | 10.4% |

Each of the 61 types gets equal weight in the last column. A correct match means the two published type labels agree. These scores come from one held-out fly and measure agreement with its annotations. They do not establish what a neuron does.

Wiring helped in some individual cases. In the third pair, it correctly matched a PFNa cell that shape alone missed. The four pairs in the viewer illustrate different outcomes. The table counts every test cell.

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
