# Neural Circuit Atlas

Explore seven reconstructed neurons in the adult male fruit fly’s compass circuit. Select a skeleton or a row to inspect upstream and downstream partners, isolate a directed connection, and read its published synapse count. The experiment beside the viewer compares anatomy with anatomy plus connectivity for published type retrieval.

![Compass circuit explorer](docs/screens/Desktop.png)

## Run

Use Node.js 22.12 or later and npm. The small, attributed MaleCNS derivatives are included. Running the application uses local files and requires no neuPrint account.

```sh
npm ci
npm run dev
```

Open [the local explorer](http://127.0.0.1:4173). For a deployable static directory, run `npm run build` and serve `dist/`. For a double-clickable offline file, run `npm run standalone` and open `outputs/Neural-Circuit-Atlas.html`. The latter embeds the skeletons, scores, fonts and source manifest.

## Inspect the circuit

- Drag the 3D view to rotate, use the wheel or zoom buttons to magnify, and click a centerline to select its neuron. With the canvas focused, use the arrow keys, +, − (hyphen), and Home.
- The **List** view and **Selected neuron** menu select the same bodies as the canvas. Each instance includes a numerical body ID to distinguish repeated type and column labels.
- Choose **Upstream** or **Downstream**, then a partner. The inspector identifies the presynaptic body, postsynaptic body and weight. **Inspect partner** makes that body the next starting point. Counts apply to the displayed subset at ≥10 synapses per directed pair.
- **View experiment** exposes each held-out lineage, the hit counts per type and one false match. **Sources** links to the original SWC for the active body. Escape closes either dialog.

[Directed connection](docs/screens/Directed-connection.png) · [Mobile explorer](docs/screens/Mobile.png)

## Measured result

| Nearest-neuron retrieval | Correct / 106 | Macro top-1 |
| --- | ---: | ---: |
| Shape and location | 83 | 72.7% |
| Shape, location and directed external partners | 106 | 100.0% |

Each neuron was queried once against neurons from the other three developmental lineage groups. The macro score gives each of the four published types equal weight. On this single connectome, adding wiring improved the score by 27.3 percentage points. The features share external partner identities within the specimen. This is a label-retrieval experiment. Independent functional and cross-specimen validation are outside its scope.

[Methods, counts and limitations](docs/METHODS.md) · [Reusable product and result summary](docs/SUMMARY.md) · [Design references and verification](docs/DESIGN.md)

## Rebuild or rerun the analysis

Use Python 3.9–3.12 and curl. These commands create an isolated environment, verify source hashes, regenerate both data files and recompute every held-out match.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python analysis/build.py
python analysis/evaluate.py
python -m unittest discover -s tests -p 'test_*.py'
```

To rerun only retrieval, start with the checked-in `public/data/benchmark.json` and run `python analysis/evaluate.py` in the same environment. The full rebuild fetches the 14 MB annotation table, six 4 MiB ranges from the weights table, and 106 individual SWCs totalling about 5.4 MB. Downloads are cached under the ignored `work/raw/` directory. The front end fetches only the circuit and results JSON on initial load.

## Browser verification and captures

```sh
npm ci
npx playwright install chromium
npm test
npm run capture
```

On a machine with Google Chrome installed, `PLAYWRIGHT_CHANNEL=chrome npm test` and `PLAYWRIGHT_CHANNEL=chrome npm run capture` use the installed browser. The suite builds the offline edition, serves a production build on loopback port 4184, checks all displayed bodies in both directions, exercises pointer and keyboard selection, verifies the UI against the experiment, audits four interactive states with axe, opens the standalone offline, and checks widths from 320 to 1440 px. Captures are saved to `outputs/` and `docs/screens/`.

## Data and assets

The data come from **MaleCNS v1.0**, released 8 June 2026 by FlyEM at HHMI Janelia, the University of Cambridge, the MRC Laboratory of Molecular Biology and Google Research. The project converts and selects their reconstructed skeletons, filters their body-pair weights, and computes features and retrieval results. Derived data and the rendered reconstructions retain **CC BY 4.0** attribution. [Release files and licence](https://male-cns.janelia.org/download/) · [Release history](https://male-cns.janelia.org/release/) · [Berg et al., Cell (2026)](https://doi.org/10.1016/j.cell.2026.08.015) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

The application mark, control icons and interface are original. Inter and IBM Plex Mono are distributed through Fontsource under the SIL Open Font License 1.1. Their licence texts ship in `public/licenses/`, the static distribution and the offline edition. All screenshots show this application and the attributed MaleCNS data.
