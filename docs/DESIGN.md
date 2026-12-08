# Interface references and verification

The first desktop view gives the reconstruction most of the width. The inspector sits beside it, with the retrieval comparison directly below both. On phones the comparison follows the reconstruction and the full inspector follows the comparison. Inter handles prose, IBM Plex Mono handles identifiers and measured values. Amber marks the selected centerline, keyboard focus and the connectivity result. The partner’s name, pre/post role and numerical weight remain readable without color. The viewer stays still until the user moves it.

## References

| Reference | Choice in this interface |
| --- | --- |
| [Qatar Museums Online Collection on Awwwards](https://www.awwwards.com/sites/online-collection) | The Awwwards listing describes inspecting collection objects in 2D and 3D. A persistent specimen identity connects the atlas’s spatial and list views. The Awwwards connector returned the listing metadata. Its optional live-layout capture was unavailable. |
| [Lina Ghimp’s neurological dashboard](https://dribbble.com/shots/27774544-Healthcare-Dashboard-Design-for-Neurological-Data-Visualization) | One dark field contains the main anatomical view. A quieter panel holds the supporting values. Its clinical imagery and metrics have no role in the fly data. |
| [neuPrintExplorer and its connectivity workflows](https://www.frontiersin.org/journals/neuroinformatics/articles/10.3389/fninf.2022.896292/full) | A body ID follows the user from the reconstruction into a directed partner list. Inspecting a partner can start a new query from that body. |
| [Janelia MaleCNS gallery](https://male-cns.janelia.org/media/) | The official gallery provides organism and anatomical context. All geometry in this release is rendered locally from the selected MaleCNS SWCs. |

## Checks

Four Python tests passed, including regeneration of every evaluation prediction, lineage isolation and label permutation, cycle checks, and direct comparison of geometry, radii, labels and weights to cached source objects. Eleven browser tests passed in Chrome against the production build and the offline HTML. The suite exercised pointer picking, keyboard orbit, zoom/reset, list selection, upstream/downstream paths, partner navigation, per-lineage scores and dialog focus restoration.

No horizontal overflow occurred at 320, 390, 768, 820, 1024 or 1440 px. Axe returned zero WCAG 2 A/AA and 2.1 A/AA violations in the initial view, source dialog, isolated pair and experiment dialog. The suite uses reduced motion. The mobile capture uses touch emulation with 44 px camera controls. Desktop, pair-detail and full mobile captures were visually inspected. These are browser and automated accessibility checks; an assistive-technology user study was outside this release.

## Design-taste-frontend check

`GATE: OPEN 29 (rounds used up)`. The final run also emitted 20 non-blocking warnings. No check was waived. The skill’s company-website rules expect full-screen hero chapters, a marketing CTA, staged visual moments and a particular container system. The requested product opens directly into a scientific workspace and keeps its comparison next to the circuit.

The open findings were the hero fill, two hero-screen checks, the masthead CTA, the experiment CTA, absence of a staged moment, one-section/one-heading, footer section height, two heading-scale checks, missing kit container, seven container-edge checks (header, masthead, grid, skip link, inspector title, footer separator and scene), two off-grid checks (footer and compact neuron count), three flush checks (view selector, legend and compact threshold), two section gaps, canvas text overlay, and the inspector/experiment visual classifications on mobile. Canvas controls and labels intentionally overlay its drawing surface. The product screenshots and the layout/interaction tests document the delivered layout.

## Cross-brain release

The first comparison now names both methods and gives the held-out specimen and type count. The experiment opens on the six locked comparisons. Separate controls show any FlyWire query, its different-type transport competitor, missing-data stability and the original lineage-held-out pilot. Long FlyWire IDs stay strings throughout browser rendering. The same dataset drives the served and single-file editions.

The release is checked against 12 Playwright scenarios, including 320–1440 px layouts, focus return, the match filter and automated accessibility checks on the stability view. The eight Python tests include a raw NBLAST column-order integration check and exhaustive finite synthetic examples. Both integrations ran locally with the source cache. The scientific workspace retains the documented company-website design-gate exceptions.

Final 1.1.0 design-taste-frontend result: **GATE: OPEN 31 (rounds used up)**, with 21 warnings and zero waivers. The findings comprised seven container-edge, two left-edge, one line-alignment, three flush, two off-grid, two heading-scale, two section-gap, one footer-height, one canvas-overlay, two CTA, one hero-fill, two hero-screen, one moment, one section, one heading, one no-visual and one text-only finding. The software opens into the instrument and its measurements. The visual review covers desktop, the match inspector, the full mobile page and the study figure. Browser checks and the design checker assess different properties.
