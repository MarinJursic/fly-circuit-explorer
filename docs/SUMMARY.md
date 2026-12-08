# Fly Circuit Explorer

Two fruit flies have brain cells of many of the same kinds. When comparing their brain maps, a researcher wants to know which cell in one fly corresponds to a cell in the other. The explorer shows both cells and lets you see whether shape and wiring suggest the same match. The [walkthrough](https://github.com/MarinJursic/fly-circuit-explorer/releases/download/v1.2.1/How-it-works.mp4) follows one EPG cell from a correct match to a wrong one, then opens the results across all 843 cells.

**Result.** Shape alone found the correct type for 726 of 843 held-out neurons. Combining shape, counts and learned wiring found 330. Giving each of the 61 types equal weight, the two methods scored 88.6% and 42.5%. The ranking change sometimes helped individual neurons, including the PFNa example in the viewer.

**Method.** Each query searched 852 hemibrain references. Another 891 MaleCNS neurons supplied development data. The four illustrated cases use the actual query and winning reference IDs. The full study reports every query, checks the effect of deleting connections and identifies matches that remain stable even when their predicted type is wrong. The findings describe label agreement in these specimens.

[Sources](../NOTICE.md) · [Study](CROSS-BRAIN.md) · [Proofs and counterexamples](STABILITY.md)
