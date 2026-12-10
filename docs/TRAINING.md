# Train a fruit fly

Change which scent pays off, then watch the fly’s next choice. If you swap the rewards, its old expectations carry over and gradually adapt. Use this experiment to ask whether a fly is repeating its previous choice or responding to what paid off.

Open `/training.html` from `npm run dev`, or run `npm run standalone` and open `outputs/Teach-a-Fly.html`. The two offline editions link to each other when kept in the same folder.

## Explore the habitat

Explore fills the viewport and the fly starts walking as soon as the habitat opens. Drag fruit, yeast, or a rock to change the environment while it forages. Tap the ground near the fly to send it briefly away. Click **Wind** to cycle between directions and still air. Drag empty ground to orbit, right-drag to pan, and scroll or pinch to zoom.

The **Fly brain LFP** HUD loops an 18-second recording from the most central bipolar channel of the first awake fly in the Monash release. The waveform shows one second at a time, centered on its mean voltage. The numeric readouts give its root-mean-square voltage in microvolts and the strongest frequency bin between 1 and 80 Hz. The spectrum uses a linear detrend and a Hann window. The measurements come from a tethered fly during the rest period between air puffs and visual stimulation. The habitat fly moves independently of the recording. [Monash source data](https://doi.org/10.26180/5ebe420ae8d89) · [Recording methods](https://doi.org/10.1371/journal.pcbi.1008722)

Run `python -m analysis.recording` with the project Python dependencies to rebuild the HUD data. It verifies the source SHA-256 and extracts 18,000 samples at 1 kHz from the published array. The compact copy stores samples at 0.01 µV resolution and uses a 125 ms step between windows. Reduced motion updates the display every 500 ms. This excerpt describes one recording and one channel.

Select a food marker to move or remove that food. Open **Info → Habitat controls** for keyboard placement, food switches, a nearby ground tap, or the plume, trail, and shade overlays. Wind cycles through both directions and still air. Hover over an icon or focus it with the keyboard to read its name. Reduced-motion mode uses steadier visual updates and starts with scent particles off.

The browser model uses a simple odor field in scene units. Wind carries odor downwind. Odor detection biases walking upwind, and odor loss triggers a short search. The fly turns around rocks and the boundary, and pauses when it reaches food. Food visits include repeat visits. The airflow and source controls change the model inputs. Shade and the optional overlays change the view. A ground tap is a short-range steering rule in the habitat model.

With the evaluation seed and starting food placement, the fly made two food visits in the first eight simulated seconds with west-to-east wind. It made zero in the same interval with still air or reversed wind. This checks that the controls produce different routes in the model. The habitat is an interactive illustration, with no fitted locomotion, airflow measurements, or live recordings. [Odor onset and loss in walking flies](https://doi.org/10.7554/eLife.37815) · [Navigation in intermittent odor plumes](https://doi.org/10.7554/eLife.57524) · [NeuroMechFly v2 context](https://doi.org/10.1038/s41592-024-02497-y)

## What each view shows

| Layer | What you see | Where it comes from |
| --- | --- | --- |
| Explore | Current activity, food scent, and food visits | The walking rules use an illustrative odor field and collision geometry that updates as you move rocks. |
| Replay | The sequence of odor choices and reward outcomes for a 240-choice session | Rajagopalan et al.’s Y-arena archive. The first complete session by archive path is replayed. A and B are the archive’s two action codes. |
| Train | Choices sampled from a fitted model as you control the two reward chances | An incremental reward learner fit to the archived choices. Moving a scent changes the on-screen route. Removing it changes the choice set. |
| Simulated activity | Three reconstructed mushroom-body neurons and three model signals | FlyWire v783 skeletons in their shared source coordinate frame. Brightness in Train mode illustrates odor, reward, and updated expected reward. The replay shows anatomy with activation turned off. |

The circular arena, scent particles, fly body and paths are illustrations. The original experiment used a Y-arena. The simulator makes one decision per trial and has no physical odor-plume or locomotion model. The projected signals are explanatory overlays. They do not measure spiking, simulate synaptic propagation or locate memories in an individual cell.

## Behavioral check

| Held-out next-choice model | Mean log loss |
| --- | ---: |
| Constant probability | 0.69304 |
| Previous choice and intercept | 0.66647 |
| Reward learning and previous choice | **0.64772** |

Each fold holds out one of 18 archived sessions (4,283 choices total). The models score each choice using the earlier outcomes of that session, then update their state. The mean gives each session equal weight. The reward learner beats the previous-choice baseline in 14 of the 18 sessions. It also scores lower when training on the 2021 filenames and testing on the 2020 filenames (0.64853 vs. 0.66837), and vice versa (0.64310 vs. 0.66378). These are exploratory checks of two archive batches. Individual flies across recordings were not independently linked and there is no separate lab validation.

For the chosen scent (a), the learner updates `Q[a] ← Q[a] + α(reward − Q[a])` from an initial value of 0.5. The logistic readout uses an intercept, the previous choice, and `Q[B] − Q[A]`. Each fold fits these terms and chooses the learning rate on the other sessions. Train mode uses the demonstrator fit on all 18 sessions with `α = 0.1`.

## Verify the inputs and rebuild

```sh
python -m research.training_source
python -m research.training
python -m analysis.training_brain
npm run standalone
npm test
```

The optional source verifier uses byte ranges against Zenodo 7449214 to read the ZIP directory and the 36 small MATLAB members. Use `--archive /path/to/Rajagopalan_2022_publicData.zip` if byte ranges are unavailable. The bundled records contain only choice and reward codes plus archive paths and source checksums. Arrays preserve three 80-choice blocks per session, with 37 trailing missing choices excluded from the fit. The ZIP, camera data and HTTP cache stay outside Git.

| FlyWire v783 cell | Body ID | Points | Edges |
| --- | --- | ---: | ---: |
| KCab | 720575940603688224 | 1,685 | 1,684 |
| PAM11 | 720575940634953079 | 3,944 | 3,943 |
| MBON07 | 720575940623381956 | 11,732 | 11,731 |

The rebuild re-fetches per-body skeletons when needed and checks their SHA-256 digests. The view retains every vertex and edge, rounds offsets to 0.01 µm and shares one camera across all bodies. Click a signal to isolate its representative cell, then drag or use the arrow keys to rotate. The cells belong to three annotated groups associated with mushroom-body learning. Choosing these examples does not establish a causal or exclusive pathway between them.

## Design

- Cortex puts its 3D specimen on a pale field and keeps the primary action in a low dock. The training lab uses that composition for two views on one canvas, with neutral UI and amber for rewards and model activity. [Cortex](https://cortex-next.vercel.app/) · [Cortex repository](https://github.com/MarinJursic/Cortex)
- Qatar Museums’ object inspection and Orbit Explorer’s scene-led visualization informed the clickable scent dishes and the compact activity readout. The chamber, fly and interface are original to this project. [Qatar Museums Online Collection](https://www.awwwards.com/sites/online-collection) · [Orbit Explorer](https://www.awwwards.com/sites/exolaunch-orbit-explorer)
- Explore keeps the scene in view with a small calibrated recording display and a direct wind control. Selecting a food source opens its own controls. Less-used options live in Info. [Open Ephys LFP Viewer](https://open-ephys.github.io/gui-docs/User-Manual/Plugins/LFP-Viewer.html) · [OpenBCI display references](https://github.com/OpenBCI/OpenBCI_GUI/wiki/GUI-Release-QA-Checklist)

- Mission Biomonitoring informed the idea of exploring a small biological setting directly. The habitat uses original procedural geometry for its terrain, foliage, rocks, and food. The fly and the measured FlyWire skeletons share the same workspace. [Mission Biomonitoring](https://www.awwwards.com/sites/https-game-planet-schule-de-mission-biomonitoring) · [Bruno Simon Portfolio](https://www.awwwards.com/sites/bruno-simon-portfolio)

Refresh both sets of screenshots with `npm run capture:training`. Add `-- --habitat-film` for the text-free habitat clip or `-- --film` for the scent-learning clip. Both use FFmpeg on the path or from `FFMPEG`.

## Sources

- Rajagopalan et al., *Reward expectations direct learning and drive operant matching in Drosophila*. [PNAS](https://doi.org/10.1073/pnas.2221415120) · [Source data, CC BY 4.0](https://zenodo.org/records/7449214)
- Dorkenwald, Schlegel and the FlyWire Consortium. [Connectome paper](https://doi.org/10.1038/s41586-024-07558-y) · [Skeletons release, CC BY 4.0](https://zenodo.org/records/10877326)
- Li et al., mushroom-body wiring and annotated α1 cell classes. [eLife](https://doi.org/10.7554/eLife.62576)
