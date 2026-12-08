# Neural Circuit Atlas

Explore the fruit fly’s compass circuit in 3D, follow a directed synaptic connection, and inspect how a neuron from another fly was matched to its published type.

**Cross-brain result.** Full-skeleton NBLAST reached **88.6% macro top-1** on 843 FlyWire neurons across 61 types. Combining morphology, connection counts and learned wiring distances reached **42.5%**. The original, easier within-fly pilot had reached 100% with shared partner identities.

[Download the offline atlas](https://github.com/MarinJursic/neural-circuit-atlas/releases/latest/download/Neural-Circuit-Atlas.html) · [Study and limitations](docs/CROSS-BRAIN.md) · [Mathematical derivation](docs/STABILITY.md) · [Per-query results](research/data/predictions.csv)

![The compass-circuit explorer with a selected reconstructed EPG neuron, directed partners and measured cross-brain retrieval scores](docs/screens/Desktop.png)

## Inspect the evidence

1. Select any of seven reconstructed MaleCNS neurons in the canvas, list or inspector. Open an upstream or downstream partner to see the direction and published synapse count. Drag to rotate, or focus the canvas and use the arrow keys, +, − and Home.
2. Open **View experiment → Inspect a match**. The first example is a FlyWire hDeltaJ neuron. Morphology retrieves hDeltaJ, while the combined ranking retrieves hDeltaH. The inspector exposes hemibrain reference IDs and the distance to the nearest competing transport type.
3. Open **Stability** to examine guarantees under missing connections, then **MaleCNS pilot** to inspect the earlier lineage-held-out experiment. Escape closes the dialog and restores keyboard focus.

[Match inspector](docs/screens/Cross-brain-match.png) · [Directed pair](docs/screens/Directed-connection.png) · [Mobile workspace](docs/screens/Mobile.png)

## Research design

| Specimen | Role | Neurons |
| --- | --- | ---: |
| Janelia hemibrain | Labeled gallery and supervised reference examples | 852 |
| Janelia MaleCNS | Metric fitting and calibration on separate type-name families | 891 |
| FlyWire 783 | Held-out query specimen | 843 |

The protocol was committed before scoring the FlyWire endpoint. Each query retrieved among the same 852 references. The study also tests anatomical region controls, kernel ridge classification, unknown-type rejection, missing connection weight and exact nearest-neighbor pruning. The exploratory analyses are identified in the report. These results measure curated-label agreement under three reconstruction pipelines. Physiological function and population-level performance require further evidence. [Frozen protocol](research/PROTOCOL.md) · [Coverage and pinned sources](research/data/coverage.json)

![Cross-brain baseline comparison and numbers of correct and incorrect stable predictions](docs/screens/Study-results.png)

## Run the application

Download the HTML release asset and open it locally, or use Node.js 22.12 or later.

~~~sh
npm ci
npm run dev
~~~

Open [the local workspace](http://127.0.0.1:4173). The checked-in derivatives support an offline session. Run `npm run build` for the static distribution or `npm run standalone` for the portable HTML.

## Reproduce the research

Use Python 3.9–3.12. The two compressed cross-brain input packs together occupy less than 1 MB. All ordinary evaluation runs work offline after dependency installation.

~~~sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python analysis/evaluate.py
python -m research.run
python -m unittest discover -s tests -p 'test_*.py'
python -m research.search
~~~

For an independent source rebuild, run `python analysis/build.py` followed by `python -m research.run --from-source`. The latter verifies checksums, reads the public FlyWire and NBLAST archives and constructs the compact inputs. Allow about 1.4 GB of downloads plus temporary working memory. Full source files stay under ignored `work/`. For the figure, install `matplotlib==3.9.4` and run `python -m research.figure`.

~~~sh
npx playwright install chromium
npm test
npm run capture
~~~

The browser suite builds the offline edition, checks the app against the measured results, tests keyboard interaction and accessible names, and exercises six viewport widths. To use an installed Google Chrome, set `PLAYWRIGHT_CHANNEL=chrome`. Raw-source integration tests run when the corresponding cache is present.

## Project guide

| Question | Start here |
| --- | --- |
| What did each method learn? | [Study report](docs/CROSS-BRAIN.md) and [retrieval code](research/retrieve.py) |
| What is mathematically guaranteed? | [Proofs and counterexamples](docs/STABILITY.md) |
| Where do the 3D geometry and synaptic counts come from? | [Pilot methods](docs/METHODS.md) and [data attribution](NOTICE.md) |
| How can I reuse or cite the case study? | [Product and results summary](docs/SUMMARY.md), [citation](CITATION.cff) and [terms](LICENSE) |
| What changed in this version? | [Changelog](CHANGELOG.md) and [release notes](docs/RELEASE.md) |
