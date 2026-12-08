# Does wiring transfer across flies?

The original compass-circuit pilot classified all 106 MaleCNS neurons when the reference and query could connect to the same external bodies. Four numbers alone recovered 100/106 (93.0% macro). This release asks a harder question. Can a query from a different animal retrieve a published type using wiring features defined without shared partner IDs or partner type annotations?

## Locked evaluation

The [timestamped protocol](https://github.com/MarinJursic/fly-circuit-explorer/commit/28ed8bae0a1e0672cef1373fdb922247bebb3ffe) preceded scoring. A feasibility screen found 74 exact-name candidate types before quality filters. The evaluated subset has 61 types with at least four eligible examples in each specimen. The tissues share a central-complex annotation. The movies and browser skeletons are seven MaleCNS compass neurons. The larger comparative cohort is used for analysis.

| Selection | MaleCNS development | Hemibrain gallery | FlyWire test |
| --- | ---: | ---: | ---: |
| Central-complex metadata rows | 2,950 | 2,826 | 2,869 |
| After single-label and annotation quality filters | 2,950 | 2,825 | 1,492 |
| Shared names with four or more cells in each release | 965 | 932 | 955 |
| At least one retained input and output | 938 | 903 | 861 |
| Registered score coverage where required | 938 | 903 | 861 |
| After the final per-type support filter | **891** | **852** | **843** |

FlyWire v783 with the Schlegel v2.1.0 labels predates the subsequent MaleCNS-based FlyWire label revision. Only exact, non-composite curated names are evaluated. Cropped hemibrain cells and flagged FlyWire outliers are excluded. Both source and target annotations reflect earlier expert use of morphology and connectivity. This benchmark recovers existing labels. [Earlier release](https://github.com/flyconnectome/flywire_annotations/releases/tag/v2.1.0) · [Subsequent revision](https://github.com/flyconnectome/flywire_annotations/releases/tag/v3.0.0)

## Baselines, training and scoring

The graph for each specimen sums all available regional contacts for each directed body pair, drops self-connections, and keeps weights of ten or more. Hemisphere and body ID never enter the transferable wiring features. Hemibrain contains non-cropped traced partners, FlyWire uses proofread partners, and MaleCNS uses the published body-pair table. Observability varies between these releases.

- **Counts and strengths** use four log-transformed features, standardized using gallery variances. Retrieval uses Euclidean distance.
- **Partner transport** builds separate input and output distributions of partners’ in-degrees and out-degrees, weighted by synaptic count. Degree is represented in 16 logarithmic bins. One-dimensional Wasserstein distance compares each of four projections. The equal-weight control and the learned model share these features. Partner descriptors include the focal edge in the observed graph.
- **Learning** uses 598 development queries from fitting families. Under the fixed distance, select the closest same-type gallery body and three closest wrong-type bodies among fitting families. Minimize class-balanced squared hinge loss with margin 0.03 and a 0.001 quadratic penalty toward equal weights on the unit simplex. The four learned weights are 0.252, 0.261, 0.343 and 0.144 for input/partner-in, output/partner-in, input/partner-out and output/partner-out respectively. Another 293 queries from six disjoint type-name families calibrate abstention. These operational families group related names and do not establish developmental lineages.
- **Morphology** uses the published NBLAST matrices in their registered frame. Take the larger available direct/mirrored score per pair. The source clips negative scores to zero and rounds to four decimals. Matrix rows and columns are selected by identifiers. A source-integration test queries individual named columns independently. [Published scores](https://zenodo.org/records/10877326) · [NBLAST method](https://doi.org/10.1016/j.neuron.2016.06.012)
- **Fusion** adds reciprocal body ranks with constant 60 and equal weights. Tied input scores receive average ranks. Final ties use the smaller gallery body ID. Top-5 counts distinct types. Macro performance averages type recall equally.

| Locked method | Correct / 843 | Macro top-1 | Macro top-5 |
| --- | ---: | ---: | ---: |
| Counts and strengths | 91 | 10.3% | 32.4% |
| Equal-weight transport | 115 | 10.7% | 34.1% |
| Learned transport | 102 | 10.4% | 33.8% |
| NBLAST morphology | **726** | **88.6%** | **99.9%** |
| NBLAST + counts | 343 | 40.0% | 94.6% |
| NBLAST + counts + learned transport | 330 | 42.5% | 89.8% |

Adding transport to NBLAST plus counts gained 77 queries and lost 90. Its macro increase was 2.49 percentage points. Resampling the 61 types with replacement 10,000 times gave a descriptive 95% interval of −4.52 to +9.25 points. Relative to NBLAST alone, the full fusion gained 51, lost 447 and dropped 46.13 macro points. On 269 queries from families excluded from metric fitting, morphology reached 88.4% macro and full fusion reached 41.4%. This interval describes sensitivity to type composition in one test fly. It cannot characterize animal-to-animal variability.

**Example.** FlyWire 720575940602747360 is curated hDeltaJ. NBLAST retrieved hDeltaJ body 1320713170. Transport retrieved hDeltaH body 1039081028 at distance 0.03408, only 0.00011 ahead of hDeltaA body 634595283. The calibrated wiring rule abstained. The combined ranking also returned hDeltaH. [Every prediction](../research/data/predictions.csv) · [Per-type scores and risk–coverage points](../research/data/metrics.json)

## Exploratory results

These analyses followed the locked evaluation. They use the same test cohort and require a new specimen for independent confirmation.

| Representation | Correct / 843 | Macro top-1 |
| --- | ---: | ---: |
| Direct synapses by anatomical region | 362 | 38.2% |
| Partners' dominant regions | 362 | 40.5% |
| Fusion of both regional profiles | 402 | 44.6% |
| Regional fusion plus NBLAST | 601 | 72.5% |
| Supervised Laplace-kernel ridge classifier on graph features | 140 | 17.4% |

Regional profiles collapse hemisphere and use eight shared anatomical regions plus a residual compartment. A partner’s dominant region is the compartment containing its greatest incident strong-edge synaptic weight. Unassigned and unlisted contacts enter the residual. Each input/output histogram uses categorical transport distance, equal to total variation for unit cost between distinct compartments. Region summaries are coarse proxies for where a partner connects. Whole-arbor partner centroid alignment was outside this implementation. [Regional methods and results](../research/regions.py)

The kernel classifier fits one-hot targets with class-balanced kernel ridge regression in the hemibrain. The Laplace kernel uses gallery-scaled L1 distances on the degree and CDF blocks. The development grid compared three kernel widths and three ridge penalties. The winning setting reached 73.7% macro on MaleCNS and 17.4% on FlyWire. For example, the median retained EPG input count was 132.5 in the gallery, 158 in development and 39 in the test specimen. This is an observed shift in these products. The comparison cannot identify the contribution of biology, segmentation, synapse detection or cropping. [Training grid](../research/data/kernel.json)

For open-set recognition, remove six entire name families from the gallery. Use three of them to choose a rejection threshold in development. Test on 574 known-type queries and 69 unknown queries from the other three families. Score unknownness by negative maximum classifier output. AUROC was 0.425. The threshold rejected 49/69 unknowns but accepted only 120/574 knowns. The separate closed-set transport margin accepted 240/843 with 54 correct. Neither rule provides a calibrated probability after specimen shift.

## Interpretation and reproducibility

Strong morphology dominates the evaluated fusions in this closed gallery. The experiment evaluates these representations and their fixed combination rule. Other representations, fusion rules or specimens may behave differently. All three annotated datasets are structurally related through research and curation. One male and two females cannot isolate sex effects. A numerical connection weight measures anatomical contacts and does not establish physiology or behavior.

The compact inputs, cohort exclusions, exact matrix provenance, library versions, code, predictions and tests are included. The scored reference gallery can be independently reconstructed anonymously. During source validation we corrected an Arrow column-order error by accessing each NBLAST column by its requested root ID. The scoring protocol and feature definitions stayed fixed. Project development, software implementation, analysis execution and documentation were AI-assisted with Codex. The upstream studies are credited in [NOTICE](../NOTICE.md). No independent peer review or laboratory user study has been conducted.
