import { initialBaits, obstacles, newRoam, stepRoam, stepSeconds, tapRoam } from "./roam.js";

export function createHabitatController(world, updateReadout, { reducedMotion }) {
  const options = {
    positions: initialBaits.map((point) => [...point]),
    enabled: [true, true],
    obstacles: obstacles.map((rock) => [...rock]),
    wind: 1,
    shade: false,
    trail: true,
    plume: !reducedMotion,
  };
  const state = newRoam(crypto.getRandomValues(new Uint32Array(1))[0]);
  let showing = false;
  let previousTime;
  let remainder = 0;
  let lastFrame = -1;
  let lastReadout = -1;
  let lastPhase = "";

  function draw(force = false) {
    if (!showing) return;
    if (force || !reducedMotion || state.time - lastFrame >= .13) {
      world.roamFrame(state);
      lastFrame = state.time;
    }
    if (force || state.time - lastReadout >= .16 || state.phase !== lastPhase) {
      updateReadout(state);
      lastReadout = state.time;
      lastPhase = state.phase;
    }
  }

  function tick(now) {
    if (previousTime !== undefined && !document.hidden) {
      remainder += Math.min((now - previousTime) / 1000, .13);
      let changed = false;
      while (remainder >= stepSeconds) {
        stepRoam(state, options);
        remainder -= stepSeconds;
        changed = true;
      }
      if (changed) draw();
    }
    previousTime = now;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  return {
    options,
    state,
    view(visible) {
      showing = visible;
      draw(true);
    },
    tap(point) {
      tapRoam(state, point);
      draw(true);
    },
  };
}
