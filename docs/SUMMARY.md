# Neural Circuit Atlas

**Product description.** Neural Circuit Atlas is an interactive 3D explorer of the adult fruit fly’s compass circuit. It pairs seven reconstructed MaleCNS neurons with a keyboard-accessible list of 35 directed connections. Selecting a pair reveals its direction, published synapse count and both skeletons.

**Result.** Across 106 neurons of four published types, shape and location retrieved the correct type in 83 cases. Adding directed connections to external partners recovered all 106. Macro top-1 accuracy rose from 72.7% to 100.0%. For example, anatomy matched PEN_b body 15176 to PEN_a body 18504. Adding wiring matched it to PEN_b body 40390.

**Method and scope.** Each query searched neurons from the other three developmental lineage groups. All feature scaling and partner vocabularies were fit on reference bodies. Type names and lineage labels served only for cohort definition, grouping and scoring. This experiment evaluates similarity to published labels within one male fly. It shares external partners across folds and provides no independent evidence of behavioral function or cross-animal accuracy.

**Credit.** MaleCNS v1.0, FlyEM at HHMI Janelia, University of Cambridge, MRC Laboratory of Molecular Biology and Google Research. The atlas converts and renders SWC centerlines, selects weighted pairs and computes the reported results. [Source files](https://male-cns.janelia.org/download/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
