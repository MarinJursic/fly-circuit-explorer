# How much missing wiring can a match tolerate?

A certificate answers a conditional question. If some recorded contacts of a query disappear, must its nearest published type stay the same? The gallery and the binned partner descriptors are held fixed. Deletions can be adversarial. Each direction must retain positive weight. A certificate applies to the learned transport distance. Rank fusion and physiological accuracy have different semantics.

## From wiring to distance

Each query has four weighted marginal distributions. The two directions are projected onto partner in-degree and out-degree. Each support is the 16 points $0,1/15,\dots,1$. For CDF values $F_j$ and $G_j$ at the first 15 support points, one-dimensional optimal transport gives

$$
W_1(F,G)=\frac{1}{15}\sum_{j=0}^{14}|F_j-G_j|.
$$

The scorer combines these distances with nonnegative channel weights summing to one. It is a metric on the four marginal distributions when all weights are positive. As a representation of whole graphs it is a pseudometric. Different graphs can have identical marginals, and relabeling graph vertices preserves the representation.

## Three sufficient certificates

Let $\delta<1$ be the maximum fraction of input or output weight that can be removed. Normalize the surviving mass separately in each direction.

**Diameter.** If the actual loss is $\eta\leq\delta$, the original distribution decomposes into $(1-\eta)\mu_{\rm keep}+\eta\mu_{\rm lost}$. Couple the shared mass to itself. Moving the rest across unit-diameter support costs at most $\eta$. The triangle inequality bounds the change in each query-to-reference distance by $\delta$. If the best different-type reference trails the winner by more than $2\delta$, its type cannot take over.

**CDF envelope.** At every bin boundary, assigning the removed mass entirely below or above that boundary gives

$$
L_j=\max(0,(F_j-\delta)/(1-\delta)),\qquad
U_j=\min(1,F_j/(1-\delta)).
$$

Every surviving CDF lies inside these intervals. In each channel, average the larger of $F_j-L_j$ and $U_j-F_j$ across bins, and cap that bound at $\delta$. Weight and add the channel bounds to obtain $B$. The same triangle argument certifies any margin above $2B$. Distinct input/output deletion budgets can be substituted in their respective channels.

**Pairwise.** For a winning reference $r$ and a rival $c$ of a different type, the contribution of an unknown surviving CDF coordinate $z$ to their distance gap is $g(z)=|z-c|-|z-r|$. This function is monotone or constant between and outside its two breakpoints. Its minimum on $[L,U]$ is $\min(g(L),g(U))$. Sum those minima across bins and channels with the original nonnegative weights. If the resulting lower bound is strictly positive against every competing type, $r$ stays ahead of every such reference. The predicted type is therefore invariant. This relaxation permits independent movement of CDF coordinates, so a failed certificate is inconclusive.

## Tests on real queries

| Weight removable per direction | Diameter | CDF envelope | Pairwise | Wrong among pairwise-certified | Observed flips under high-degree-first deletion |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1% | 20 | 360 | 688 | 594 | 33 |
| 5% | 0 | 62 | 352 | 280 | 169 |
| 10% | 0 | 16 | 192 | 144 | 276 |
| 20% | 0 | 11 | 81 | 45 | 460 |

All counts are out of 843. No pairwise-certified query flipped under the targeted perturbation. Under removal of the busiest of eight named neuropils, 408 queries lost an entire direction, making the normalized score undefined. Of the 435 still defined, 348 changed predicted type. Those removals often exceed the fixed budgets in the table.

We also exhaustively tried single-contact deletions, then pairs if needed, on the three real queries with the smallest original margins. Each admitted a single-contact flip. For example, FlyWire 720575940623781268, labeled hDeltaC, initially retrieved hDeltaL. Removing one incoming contact in partner degree bins (1, 4) switched its prediction to PFL1. This describes the frozen representation. Recomputing thresholds or partner degrees after a deletion defines a different model. Independent synthetic tests enumerate all allowed integer deletions on small three-bin distributions and compare the CDF formula with SciPy's Wasserstein implementation. [Certificates and witnesses](../research/data/certificates.json) · [Executable derivation](../research/certify.py) · [Tests](../tests/test_transfer.py)

## Exact search cost

The full model uses 60 weighted CDF coordinates. For a lower bound, sum consecutive triples within each channel before computing the L1 distance. The triangle inequality ensures each coarse distance is at most the full distance. Evaluate the best coarse candidate exactly for an upper bound and refine every remaining candidate whose lower bound could beat or tie it.

The filter retained 64,723 of 718,236 pairs for exact refinement and reproduced all 843 winning bodies. It additionally computes one seed distance per query. In one local ARM64 test, median wall times over five warmed runs were 6.7 ms exhaustive and 6.9 ms filtered. The reduction in distance evaluations did not yield a speedup at this gallery size. Rerun on the intended machine with the search module. [Benchmark code](../research/search.py) · [Measured timings](../research/data/search-profile.json)
