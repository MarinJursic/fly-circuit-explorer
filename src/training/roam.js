export const stepSeconds = 1 / 30;
export const habitatRadius = 3.64;
export const tapDuration = .85;
export const windTransitionSeconds = .9;
export const habitatStart = [.42, 1.28];
export const initialBaits = [[-1.68, .68], [1.97, -1.26]];
export const baitNames = ["Fruit", "Yeast"];
export const obstacles = [
  [-2.26, -1.55, .66],
  [-.48, -2.98, .36],
  [.02, -2.8, .37],
  [.52, -2.63, .34],
  [2.28, .72, .58],
  [-.34, -.62, .43],
];
export const movableRocks = [
  { index: 0, name: "West rock" },
  { index: 4, name: "East rock" },
  { index: 5, name: "Middle rock" },
];

export function newRoam(seed = 27123) {
  return {
    x: habitatStart[0], z: habitatStart[1], heading: -2.6, time: 0,
    turn: .18, turnAt: 0, smell: 0, contact: -1, feeds: 0,
    until: 0, searchUntil: 0, contactCooldown: 0, tap: null,
    seed: seed >>> 0 || 1, phase: "Exploring",
    trail: [[...habitatStart]], nextTrail: .14,
  };
}

export function canOccupy(x, z, padding = .12, terrain = obstacles) {
  return Math.hypot(x, z) <= habitatRadius - padding
    && terrain.every(([ox, oz, radius]) => Math.hypot(x - ox, z - oz) >= radius + padding);
}

export function rampWind(from, to, elapsed) {
  const progress = Math.max(0, Math.min(1, elapsed / windTransitionSeconds));
  return from + (to - from) * progress * progress * (3 - 2 * progress);
}

// An illustrative downwind plume in scene units. This is not a fluid simulation.
export function odorAt(x, z, { positions, enabled, wind }, time = 0) {
  const strength = Math.abs(wind);
  let total = 0;
  for (let i = 0; i < positions.length; i++) {
    if (!enabled[i]) continue;
    const [sx, sz] = positions[i];
    const dx = x - sx;
    const dz = z - sz;
    const r2 = dx * dx + dz * dz;
    let odor = (1 - strength) * Math.exp(-r2 / 1.46);
    if (strength) {
      const along = dx * Math.sign(wind);
      const cross = dz - Math.sin(time * 1.6 - along * 2.4 + i) * .17 * Math.max(0, Math.min(1, along));
      const spread = .24 + Math.max(0, along) * .31;
      const puff = .84 + .16 * Math.sin(time * 4 - along * 4 + i);
      odor += strength * (.69 * Math.exp(-r2 / .62)
        + (along > 0 ? .57 * puff * Math.exp(-along / 2.15 - (cross / spread) ** 2 / 2) : 0));
    }
    total = Math.max(total, odor * (i === 0 ? 1 : .82));
  }
  return Math.min(1, total);
}

function random(state) {
  let value = state.seed;
  value ^= value << 13;
  value ^= value >>> 17;
  value ^= value << 5;
  state.seed = value >>> 0;
  return state.seed / 0x100000000;
}

export function tapRoam(state, [x, z]) {
  state.tap = { x, z, time: state.time };
}

export function stepRoam(state, settings) {
  const dt = stepSeconds;
  state.time += dt;
  const { x, z, time } = state;
  const raw = odorAt(x, z, settings, time);
  const previous = state.smell;
  state.smell += (raw - previous) * .16;
  if (state.tap && time - state.tap.time >= tapDuration) state.tap = null;
  const tap = state.tap;
  const tapDistance = tap ? Math.hypot(x - tap.x, z - tap.z) : Infinity;
  const disturbed = tapDistance < 1.48;

  if (state.contact !== -1) {
    const [sx, sz] = settings.positions[state.contact];
    if (!disturbed && time < state.until && settings.enabled[state.contact] && Math.hypot(x - sx, z - sz) < .68) return;
    state.contact = -1;
    state.searchUntil = time + 1.4;
    state.contactCooldown = time + (disturbed ? 1.0 : 3.2);
    if (!disturbed) state.heading += 1.7;
  }
  if (!disturbed && time > state.contactCooldown) {
    const found = settings.positions.findIndex(([sx, sz], i) =>
      settings.enabled[i] && Math.hypot(x - sx, z - sz) < .53);
    if (found !== -1) {
      state.contact = found;
      state.feeds++;
      state.until = time + 1.3;
      state.phase = "Feeding";
      return;
    }
  }
  if (raw < .095 && previous >= .13) state.searchUntil = Math.max(state.searchUntil, time + 1.65);
  if (time >= state.turnAt) {
    state.turn = (random(state) - .5) * 2.2;
    state.turnAt = time + .37 + random(state) * .48;
  }

  let desired = state.heading + state.turn * .41;
  let speed = .91;
  const following = raw > .115 && time >= state.contactCooldown;
  if (disturbed) {
    desired = tapDistance > .001 ? Math.atan2(z - tap.z, x - tap.x) : state.heading + Math.PI;
    speed = 1.78;
    state.phase = "Moving away";
  } else if (following) {
    const gap = .14;
    const gradientX = odorAt(x + gap, z, settings, time) - odorAt(x - gap, z, settings, time);
    const gradientZ = odorAt(x, z + gap, settings, time) - odorAt(x, z - gap, settings, time);
    const upwind = settings.wind * .056;
    desired = Math.atan2(gradientZ, gradientX - upwind);
    speed = 1.12;
    state.phase = "Following scent";
  } else if (time < state.searchUntil) {
    desired = state.heading + (state.turn > 0 ? 1.1 : -1.1);
    speed = .58;
    state.phase = "Searching nearby";
  } else {
    state.phase = "Exploring";
  }

  let tx = Math.cos(desired);
  let tz = Math.sin(desired);
  const r = Math.hypot(x, z);
  if (r > habitatRadius - .76) {
    const force = (r - habitatRadius + .76) * 2.9;
    tx -= (x / r) * force;
    tz -= (z / r) * force;
  }
  const terrain = settings.obstacles ?? obstacles;
  for (const [ox, oz, radius] of terrain) {
    const dx = x - ox;
    const dz = z - oz;
    const distance = Math.hypot(dx, dz);
    if (distance > radius + .56 || distance < .001) continue;
    const force = (radius + .56 - distance) * 2.4;
    // Slide around the rock as well as away from its center.
    const side = tx * dz - tz * dx > 0 ? 1 : -1;
    tx += (dx - dz * .72 * side) / distance * force;
    tz += (dz + dx * .72 * side) / distance * force;
  }
  const angle = Math.atan2(tz, tx) - state.heading;
  const difference = Math.atan2(Math.sin(angle), Math.cos(angle));
  const movement = dt * (settings.movementScale ?? 1);
  state.heading += Math.max(-4.2 * movement, Math.min(4.2 * movement, difference));
  const nx = x + Math.cos(state.heading) * speed * movement;
  const nz = z + Math.sin(state.heading) * speed * movement;
  if (canOccupy(nx, nz, .12, terrain)) {
    state.x = nx;
    state.z = nz;
  } else {
    state.heading += 1.3;
  }

  if (time >= state.nextTrail) {
    state.trail.push([state.x, state.z]);
    if (state.trail.length > 128) state.trail.shift();
    state.nextTrail = time + .14;
  }
}
