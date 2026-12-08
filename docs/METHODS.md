# Dataset and retrieval experiment

## Scientific question

Within one reconstructed adult male fly, can its strongest directed connections to other bodies improve retrieval of a neuron’s curated type beyond simple descriptors of shape and location? Hulse and colleagues describe the recurrent EPG, PEG and PEN compass network in the central complex. That biological context motivated the four-type cohort. All measurements here come from MaleCNS v1.0. [Compass-circuit anatomy](https://elifesciences.org/articles/66039) · [MaleCNS release](https://male-cns.janelia.org/download/)

## Acquisition

The public release is pinned in `public/data/sources.json`. It records the HTTPS origins, range size, ordered SHA-256 digests of the ranges, and individual skeleton hashes. Running `python analysis/build.py` checks the regenerated manifest against the checked-in one before writing the derivatives. Release objects are public and downloaded without credentials. [Release notes](https://male-cns.janelia.org/release/)

1. Read the annotation table. Keep every body with `status == Traced` and an exact published `type` of EPG, PEG, PEN_a(PEN1) or PEN_b(PEN2). All 106 have a usable SWC and a DM1–DM4 prefix in `itoleeHl`.
2. Read Arrow batches of the weight-ranked body-pair table. Check descending weight within and between batches, retaining pairs involving the cohort with weight ≥10. Stop in the first batch containing a weight below ten. This read 2,818,048 rows in 24 MiB of byte ranges from the 1.05 GB table. The release filename specifies minconf-0.5. Its exporter counts rows per pre/post pair in descending order. [Export implementation](https://github.com/janelia-flyem/flyem-snapshot/blob/c5e9535df405da51d9b5b121d85c750eb36bfc53/flyem_snapshot/outputs/flat.py#L244)
3. Fetch one original, unmirrored SWC per body. Convert coordinates and radii from 8 nm voxels to µm. Keep every SWC node and parent index in the display subset, rounding coordinates and radii to 0.001 µm. Orthographic rotation and scaling preserve the common frame. Line widths emphasize centerlines, the camera scale bar uses the projected µm scale, and X/Y/Z refer to the release axes.
4. Choose the EPG with the largest minimum of its total incoming and outgoing cohort weights. Break ties by lower body ID. Include its five strongest upstream and five strongest downstream cohort partners, deduplicated. This yields seven neurons across all four types, 10,820 skeleton nodes and 35 non-self directed pairs carrying 2,197 contacts. Rows include all qualifying edges **between the seven bodies**, including connections outside the anchor’s initial ten selections. The pair view isolates two real skeletons. Weights are whole-body sums with no neuropil restriction. A physical synapse position cannot be inferred from the apparent intersection of lines.

The default anchor is EPG body 15616. PEN_a body 513283 contributes 133 contacts onto it. The reciprocal edge has 35. These are separate rows in the source.

## Grouped evaluation

The sampling frame is the 106 traced bodies of the four chosen types. The biggest related groups that leave all labels comparable here are the developmental DM lineage groups. The annotated broad group ID can itself identify a type. We use `itoleeHl` only to hold out a DM prefix across both sides and all its sublineages. Exact types define the cohort and score retrieval. Published type IDs, aliases, instances, cortical/hemilineage annotations, side labels and numerical body ID values are excluded from the feature vectors.

| Held-out group | References | Queries | Reference connection channels | Anatomy macro top-1 | Combined macro top-1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| DM1 | 86 | 20 | 702 | 75.0% | 100.0% |
| DM2 | 78 | 28 | 692 | 66.7% | 100.0% |
| DM3 | 78 | 28 | 698 | 83.3% | 100.0% |
| DM4 | 76 | 30 | 683 | 70.8% | 100.0% |

Each body appears once as a query. Its own lineage and its body ID are absent from its reference set. Each split contains all four types in the references and in the queries. The task is closed-set retrieval of known labels. Held-out types, new animals and unselected families have no evaluation coverage.

## Features and distance

- **Anatomy.** Ten real-valued features comprise cable-length-weighted centroid (3), axis-aligned ranges (3), principal spreads from continuous cable covariance (3), and log(1 + total cable length) (1). Each straight SWC segment contributes its length and its within-segment covariance. Z-score each feature using reference-set means and population deviations. Compute Euclidean distance.
- **Connectivity.** Keep directed pairs between a cohort neuron and an external body. Remove every within-cohort edge, including all query-to-reference links. The derivative retains 10,850 weighted pairs incident on 567 distinct external partners. Each channel represents direction and the identity of an external body. IDs index literal partners and carry no numeric meaning. Encode log(1 + weight) in the channels observed in the reference set, L2-normalize each row, and compute cosine distance. A zero row has unit distance to references.
- **Combination.** Divide each distance by its median positive off-diagonal reference-pair distance for that fold and average the two distances with equal weights. There is no parameter search. Each query inherits the type of its nearest reference. Exact distance ties go to the lower reference body ID.
- **Scoring.** Report correct first matches within each type. Pool queries across folds, compute each type’s hit rate, and take their unweighted mean. This gives rare types equal influence and differs from the overall fraction of correct queries. The per-query references, distances and fold scores are in `public/data/results.json`.

| Published type | Query support | Anatomy hits | Combined hits |
| --- | ---: | ---: | ---: |
| EPG | 46 | 46 | 46 |
| PEG | 18 | 17 | 18 |
| PEN_a(PEN1) | 20 | 12 | 20 |
| PEN_b(PEN2) | 22 | 8 | 22 |

Anatomy retrieved 83/106 (78.3% overall, 72.7% macro). Adding connectivity retrieved 106/106 (100.0% overall and macro). The combined method corrected 23 first choices. Its largest numerical gain was for PEN_b, from 8/22 to 22/22. The smallest-ID baseline error was body **15176**, a DM4 PEN_b. Anatomy retrieved **18504**, a PEN_a. The combined method retrieved **40390**, a PEN_b.

## Interpretation

The gain is descriptive for four related types in a single annotated animal. External partner identities can recur in both query and reference profiles. That shared coordinate system is central to this within-specimen experiment and would require alignment or different features for a new animal. Published types can also reflect morphology and wiring, so retrieval measures agreement with an existing annotation. The baseline uses compact summary features and does not exhaust shape-matching methods. The weight cutoff removes weak connections, and the cohort selects traced cells from one network. Four related folds do not support specimen-level confidence intervals. Behavioral function, causal influence, and the strength of a physiological response were not measured here.

The cited motif paper analyzes directed patterns in a FlyWire brain. It motivates keeping edge direction explicit and treating anatomical paths as structural evidence. Its dataset and motif statistics were not used for this benchmark. [Curcio et al. (2026)](https://link.springer.com/article/10.1007/s41109-026-00849-5)
