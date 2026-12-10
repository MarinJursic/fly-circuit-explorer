import { initialBaits, obstacles, newRoam, rampWind, stepRoam, stepSeconds, tapRoam, windTransitionSeconds } from "./roam.js";

export function createHabitatController(world, updateReadout, { reducedMotion, movementScale = 1 }) {
  const options = {
    positions: initialBaits.map((point) => [...point]),
    enabled: [true, true],
    obstacles: obstacles.map((rock) => [...rock]),
    wind: 1,
    movementScale,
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
  let gust;

  function draw(force = false) {
    if (!showing) return;
    if (force || !reducedMotion || state.time - lastFrame >= .13) {
      world.wind(options.wind);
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
        if (gust) {
          const elapsed = state.time + stepSeconds - gust.start;
          options.wind = rampWind(gust.from, gust.to, elapsed);
          if (elapsed >= windTransitionSeconds) gust = null;
        }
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
    setWind(target) {
      gust = { from: options.wind, to: target, start: state.time };
    },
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
