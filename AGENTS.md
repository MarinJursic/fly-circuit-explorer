# Neural Circuit Atlas

- Use Node.js 22.12+ and npm. Run `npm ci && npm run dev` for the local viewer. `npm run standalone` creates the offline edition in `outputs/`.
- Create a Python 3.9–3.12 virtual environment and install `requirements.txt`. Run `python analysis/build.py` to verify the pinned MaleCNS objects and regenerate the subset. Run `python analysis/evaluate.py` to rebuild held-out results.
- Run `python -m unittest discover -s tests -p 'test_*.py'` and `npm test` after changes. Browser setup is `npx playwright install chromium`. Use `npm run capture` to refresh the product screenshots.
- Preserve the original release axes, physical units, body IDs, direction and threshold. Keep the 2D list synchronized with the spatial view. Label-derived features and query-fitted transforms invalidate the benchmark.
- Keep the reconstruction and retrieval comparison visible together. Keep the off-white specimen field, charcoal circuit view and single amber selection accent, local fonts, visible focus, native dialog behavior and reduced-motion support. Keep the source credit accessible from the workspace.
- Commit small attributed derivatives, source checksums and screenshots. Keep caches, environments, full source tables, credentials and generated build directories out of Git.
- For the cross-brain release, use Python 3.9–3.12 and run `python -m research.run` on the checked-in compact inputs. Use `python -m research.run --from-source` to validate and rebuild those inputs. Keep preregistered and exploratory analyses distinct. Run `python -m research.search` for machine-specific timings.
- Update the package version, CITATION.cff, CHANGELOG.md and docs/RELEASE.md together. A main-branch commit titled exactly `Release vX.Y.Z` publishes that package version after CI passes. Change repository visibility only at Marin’s request.

- Run `python -m analysis.specimens` to verify the per-body source skeletons and reproduce the four cross-brain examples. Use `npm run walkthrough` with FFmpeg for the README video and GIF. Use `npm run showcase` for the label-free specimen film. See [display methods](docs/DESIGN.md). Install `matplotlib==3.9.4` and run `python -m research.figure` to rebuild the study chart.
