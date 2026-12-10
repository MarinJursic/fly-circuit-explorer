# Fly Lab

Explore a fruit fly's habitat in 3D. Move food and rocks, change the wind, or tap near the fly. It keeps walking, smelling, searching, and eating while you change the scene.

[Open Fly Lab](https://neural-circuit-atlas.vercel.app/)

[![Silent demo showing the live fly and its activity label as food moves and the wind changes.](public/media/Fly-Brain-Recording.gif)](https://neural-circuit-atlas.vercel.app/media/Fly-Brain-Recording.mp4)

[Play the silent MP4](https://neural-circuit-atlas.vercel.app/media/Fly-Brain-Recording.mp4)

## What you see

- **Live activity** tells you what the simulated fly is doing, from walking and smelling food to eating or moving away.
- **Wind** cycles through west to east, east to west, and still air. The plume, foliage, and the fly's odor cues respond over a short transition.
- **Recorded brain activity** replays electrical measurements from the central brain of an awake fly in a separate lab experiment. The dark HUD shows one second of voltage and its peak frequency. [Recording data](https://doi.org/10.26180/5ebe420ae8d89)

The foraging rules illustrate how flies can follow an odor and search when they lose it. The walking speed and terrain are chosen for the interactive habitat. [Odor-guided walking](https://doi.org/10.7554/eLife.37815) · [Navigation in odor plumes](https://doi.org/10.7554/eLife.57524)

## Controls

Drag empty ground to orbit, right-drag to pan, and scroll or pinch to zoom. Use the corner icons to follow the fly, look down from above, or open methods and keyboard placement controls.

## Run locally

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Open [localhost:4173](http://127.0.0.1:4173/). Run `npm run standalone` to make `outputs/Fly-Lab.html` for offline use. Run `npm test` for browser verification.

[Methods and recording rebuild](docs/TRAINING.md#explore-the-habitat) · [Data and asset licenses](NOTICE.md)
