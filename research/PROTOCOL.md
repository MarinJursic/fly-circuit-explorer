# Cross-brain retrieval protocol

Fixed before scoring the FlyWire endpoint. The earlier atlas explored four compass types in MaleCNS. This study asks whether anonymous partner-network information improves curated-type retrieval in another specimen beyond full-skeleton morphology and simple wiring measurements.

## Specimens and eligibility

- Gallery: Janelia hemibrain traced adjacency v1.2 and Schlegel v2.1.0 body metadata. Development queries: traced MaleCNS v1.0 cells. Final queries: FlyWire materialization 783, Schlegel annotation v2.1.0. This reverses the originally proposed reference/development roles to use the published FlyWire–hemibrain NBLAST comparator. Metadata coverage was inspected before the lock.
- Restrict to central complex (CX) annotations. Use exact single curated names shared across all three tables (MaleCNS type, hemibrain type, FlyWire hemibrain_type). Exclude comma- or semicolon-separated mappings, cropped hemibrain references and FlyWire flagged outliers. Require four usable cells per specimen per label. Report all exclusions and the eligible denominator. Exact-string agreement is an operational mapping. Curators used anatomy and connectivity when assigning labels.
- Include all non-self directed body pairs with summed weight at least ten, independently of labels. Require at least one qualifying incoming and outgoing partner. The FlyWire export counts proofread pairs by neuropil and must first be summed by ordered body pair. Partner features use the strong-edge graph available in each release. All inputs are structural. Labels only define cohort, scoring and supervised training pairs. Body IDs are transport keys and deterministic tie breakers.
- Compare on identical queries and reference gallery. For morphology take the maximum available published direct or mirrored NBLAST score for each pair, dropping FlyWire queries absent from both archives and references absent from the score rows. Keep published clipped zeros; break remaining ties by lower gallery body ID.

## Models and selection

1. Four-number baseline: log incoming/outgoing partner counts and strengths, standardized on the gallery, Euclidean 1-NN.
2. Anonymous partner model: represent incoming and outgoing wiring as synaptic-weight distributions over external-to-the-edge partner in-degree and out-degree. Bin each degree by floor(log2(1+degree)), clipped to 15. Use four exact one-dimensional Wasserstein distances on unit-diameter equally spaced supports. Equal weights form the fixed control.
3. Learn four nonnegative weights summing to one from development queries matched to the gallery. Select hard positives and negatives under the fixed model, optimize a regularized margin loss with class balancing. Reserve entire leading alphabetic type families for development calibration via deterministic SHA-256 ordering, holding out every third family. These families receive no metric-fitting examples. Use their median nearest competing-type margin as the abstention threshold. No FlyWire scores or outcomes select parameters.
4. Evaluate released NBLAST, equal reciprocal-rank fusion (constant 60) of NBLAST and degree, and the same fusion with learned transport. The primary comparison adds learned transport to the NBLAST-plus-degree fusion with equal per-method weight. Report top-1 and top-5 distinct-type macro recall, per-type scores, hit counts, paired flips and a type-resampling sensitivity interval. Report learned versus fixed transport and performance on held-out families. All claims are conditional on these reconstructed animals.

## Stability and failure analysis

For the learned wiring distance certify the returned type under independent removal of a bounded fraction of each direction's query weight, with fixed partner descriptors and a fixed gallery. Evaluate the uniform diameter bound and a query-dependent CDF envelope at 1%, 5%, 10% and 20%. Test actual predictions after targeted high-degree mass removal and report stable-but-wrong cases. Check the bound by exhaustive small integer examples. Publish selective accuracy and coverage under the development threshold. Inspect the first wrong query in ID order and retain all predictions. No guarantee is claimed for a fusion score, anatomical misregistration or changes to partner descriptors.

## Reproducibility

Publish the compact derived inputs, per-query results, software and source checksums. Keep upstream archives in an ignored cache. The three release roles, feature bins, baseline list and endpoint are fixed here. Report deviations explicitly. This is a timestamped project protocol, independent peer review has not been performed.
