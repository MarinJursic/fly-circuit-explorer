# Specimen view

The opening view has two objects. The left stays on a FlyWire query. The right changes to the exact hemibrain reference retrieved by the selected method. A shared camera gesture turns both. On phones the same pair stacks vertically. Labels remain available to screen readers, and each drawing can be rotated with a keyboard. The label-free mode has no automatic rotation.

The white field, quiet edge controls and emphasis on the specimen follow the published Cortex viewer. The split uses separate physical reconstructions on a common scale. There is no spatial connection between the two flies. The charcoal circuit view retains the original spatial context and directed connections. Its summary cards were removed.

| Reference | Choice |
| --- | --- |
| [Marin’s Cortex](https://github.com/MarinJursic/Cortex) and [its deployed viewer](https://cortex-next.vercel.app) | The actual object occupies most of the viewport. The camera and method controls sit outside it. |
| [Online Collection, Qatar Museums](https://www.awwwards.com/sites/online-collection) | The object and its identity stay together as the visitor rotates it. |
| [Sculpture Museum](https://dribbble.com/shots/14345005-Sculpture-museum-desktop-app-UI) | Isolated silhouettes and ample space make it easier to compare contours. |
| [Neurological data visualization](https://dribbble.com/shots/27774544-Healthcare-Dashboard-Design-for-Neurological-Data-Visualization) | One accent draws attention to the prediction. Supporting measurements live in the Study view. |

## Illustrated queries

The four cases illustrate two shape-only wins (EPG and hDeltaJ), a wiring-assisted recovery (PFNa) and agreement (PEG). They have no role in estimating accuracy. The coordinates come from FlyWire v783 precomputed skeletons and hemibrain v1.2 SWCs. Each source URL and SHA-256 digest is in the [specimen data](../public/data/specimens.json). The original query and reference IDs join directly to the locked predictions.

The converter keeps all vertices and edges, converts both sources to micrometres, and rounds positions to 0.01 µm about each body's bounding-box center. Drawing uses a separate principal-axis orientation for each skeleton, with the same physical scale for both methods on the same query. Centering and orientation are display choices. Matching uses the published registered NBLAST scores. The four pairs, screenshots and recording use the same bundled geometry.

To recreate the pictures, run `npm run capture`. For the silent 1280 × 720 video and specimen loop, install FFmpeg with H.264 and GIF support, then run `npm run showcase`. Set `FFMPEG` if the executable is outside the shell search path. The recording drives the real offline application with pointer drags and keyboard controls and captures only its specimen field.

## Verification

The browser suite passed all 14 scenarios, including keyboard rotation and zoom, exact body IDs in both rankings, offline use, accessibility checks and 320–1440 px layouts. Nine Python tests passed with the source cache present. The specimen-only film contains 216 frames at 24 fps and a single H.264 video stream.

The design-taste-frontend checker finished with 28 open layout findings and nine warnings. It evaluated the interactive viewer using its landing-page rules. Its open checks were hero-fill (1), flush (3), overlap-text (1), cta (2), copy-headline (1), copy-headings (1), visual-caption (2), moment-none (1), hero-screen (2), section-height (1), one-section (2), one-heading (1), container-edges (6), spill (2), screen-short (1), hero-fold (1). No waivers were applied. The desktop and phone captures show the visible bounds of the specimen plates and the controls below them.

The README walkthrough captures the normal interface and its Study view. It records a drag, a click on Shape + wiring and a click on Study. The pointer follows actual input events and appears only in the recording. The closing shot magnifies the original results table for README viewing. Run `npm run walkthrough` with FFmpeg to generate the 16-second MP4 and looping GIF. The original nine-second specimen film remains available without interface text.
