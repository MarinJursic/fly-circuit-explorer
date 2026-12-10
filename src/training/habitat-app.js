import "./training.css";
import "./habitat.css";
import { createHabitatController } from "./habitat-controller.js";
import { installControlTooltips } from "./control-tooltips.js";
import { createRecordingHud } from "./recording-hud.js";
import { baitNames, canOccupy, habitatRadius, movableRocks } from "./roam.js";
import { createWorld, flatWorld } from "./world.js";

const get = (id) => document.getElementById(id);
const arena = get("arena");
const markers = ["marker-a", "marker-b"].map(get);
const toggles = ["enable-a", "enable-b"].map(get);
const moveButtons = ["move-a", "move-b"].map(get);
const moveControls = get("move-controls");
const settings = get("scent-settings");
const dialog = get("methods");
const infoButton = get("open-method");
const viewButton = get("view-toggle");
const followButton = get("follow-view");
const windButton = get("wind-badge");
const rockButton = get("move-rock");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const movementScale = 1.45;
const phases = {
  Exploring: "Walking",
  "Following scent": "Smelling food",
  "Searching nearby": "Looking for food",
  "Moving away": "Moving away",
};
const winds = [
  { speed: 1, glyph: "wind-right", label: "West to east" },
  { speed: -1, glyph: "wind-left", label: "East to west" },
  { speed: 0, glyph: "wind-off", label: "Still air" },
];

let placing = null;
let trigger = null;
let windIndex = 0;
let feedbackTimer;

const configuration = {
  habitatScale: .55,
  gaitScale: 1.25,
  reducedMotion,
  onPlace: place,
  direct: {
    enabled: () => placing === null && !dialog.open,
    position: objectPosition,
    move(index, point) {
      if (!moveObject(index, point)) return false;
      world.updateHabitat(habitat.options);
      return true;
    },
    hover(index) {
      arena.toggleAttribute("data-object-hover", index !== null);
      world.highlight(index);
    },
    grab(active) {
      arena.toggleAttribute("data-dragging", active);
      world.grab(active);
      if (active) dismissHint();
    },
    drop(index, moved, valid) {
      const name = sourceName(index);
      if (valid) report(name + " moved.");
      else if (moved) report(name + " kept at the last clear spot.");
      else report("Choose a clear spot.");
    },
    tap,
  },
};

let world;
try {
  world = createWorld(get("world"), markers, configuration);
} catch {
  world = flatWorld(get("world"), markers, configuration);
  viewButton.hidden = true;
  followButton.hidden = true;
  get("world").setAttribute("aria-label", "Fly habitat. Drag food and rocks, or tap near the fly.");
}
arena.dataset.renderer = world.mode;
const habitat = createHabitatController(world, updateReadout, { reducedMotion, movementScale });
world.habitatMode(true);
world.updateHabitat(habitat.options);
habitat.view(true);
createRecordingHud(get("fly-hud"), { reducedMotion }).show(true);

function sourceName(index) {
  return baitNames[index] ?? movableRocks.find((rock) => rock.index === index - baitNames.length).name;
}

function objectPosition(index) {
  return index < baitNames.length ? habitat.options.positions[index] : habitat.options.obstacles[index - baitNames.length];
}

function moveObject(index, [x, z]) {
  const { obstacles, enabled, positions } = habitat.options;
  const { x: flyX, z: flyZ } = habitat.state;
  const distanceToFly = Math.hypot(x - flyX, z - flyZ);
  if (index >= baitNames.length) {
    const rock = index - baitNames.length;
    const radius = obstacles[rock][2];
    if (Math.hypot(x, z) >= habitatRadius - radius || distanceToFly < radius + .22
      || obstacles.some(([rx, rz, r], i) => i !== rock && Math.hypot(x - rx, z - rz) < radius + r + .02)
      || positions.some(([fx, fz], i) => enabled[i] && Math.hypot(x - fx, z - fz) < radius + .4)) return false;
  } else {
    const [otherX, otherZ] = positions[1 - index];
    if (Math.hypot(x, z) > habitatRadius - .28 || distanceToFly < .33
      || (enabled[1 - index] && Math.hypot(x - otherX, z - otherZ) < .85)
      || !canOccupy(x, z, .24, obstacles)) return false;
  }
  const location = objectPosition(index);
  [location[0], location[1]] = [x, z];
  return true;
}

function updateReadout(state) {
  const label = state.contact >= 0
    ? "Eating " + baitNames[state.contact].toLowerCase()
    : phases[state.phase];
  const activity = get("habitat-state");
  if (activity.textContent !== label) activity.textContent = label;
  const scent = state.smell < .08 ? "None" : state.smell < .43 ? "Faint" : "Strong";
  if (get("habitat-scent").textContent !== scent) get("habitat-scent").textContent = scent;
  const count = String(state.feeds);
  if (get("visit-count").textContent !== count) {
    get("visit-count").textContent = count;
    get("visit-label").textContent = state.feeds === 1 ? "food visit" : "food visits";
  }
}

function report(message, visible = message) {
  get("trial-status").textContent = message;
  const feedback = get("habitat-feedback");
  feedback.textContent = visible;
  feedback.hidden = !visible;
  clearTimeout(feedbackTimer);
  if (visible) feedbackTimer = setTimeout(() => { feedback.hidden = true; }, 2450);
}

function dismissHint() {
  get("habitat-hint").hidden = true;
}

function tap(point) {
  if (Math.hypot(...point) > habitatRadius) return;
  dismissHint();
  habitat.tap(point);
}

function renderSettings() {
  const source = markers.indexOf(trigger);
  const name = source >= 0 ? baitNames[source] : "Habitat";
  settings.dataset.scope = source >= 0 ? "food" : "all";
  settings.classList.toggle("is-placing", placing !== null);
  arena.classList.toggle("placing", placing !== null);
  get("scent-settings-title").textContent = placing === null ? name : "Move " + sourceName(placing).toLowerCase();
  get("scents-close").setAttribute("aria-label", "Close " + name.toLowerCase());
  moveControls.hidden = placing === null;
  get("place-hint").hidden = placing === null;
  get("habitat-controls").hidden = placing !== null || source >= 0;
  markers.forEach((marker, index) => {
    marker.setAttribute("aria-expanded", trigger === marker);
    toggles[index].closest(".scent-row").hidden = source >= 0 && source !== index;
    moveButtons[index].disabled = !habitat.options.enabled[index];
  });
  world.place(placing !== null);
}

function openSettings(button, focus) {
  trigger = button;
  renderSettings();
  settings.showPopover();
  focus.focus({ preventScroll: true });
}

function closeSettings(restoreFocus = false) {
  if (!settings.matches(":popover-open")) return;
  const previous = trigger;
  settings.hidePopover();
  trigger = null;
  placing = null;
  renderSettings();
  if (restoreFocus) (markers.includes(previous) && !previous.hidden ? previous : infoButton).focus({ preventScroll: true });
}

function startPlacement(index) {
  placing = index;
  report("Choose a spot or use the arrows to move " + sourceName(index).toLowerCase() + ".", "");
  renderSettings();
  moveControls.querySelector("button").focus();
}

function finishPlacement() {
  if (placing === null) return;
  const index = placing;
  placing = null;
  report(sourceName(index) + " placed.");
  renderSettings();
  (moveButtons[index] ?? rockButton).focus({ preventScroll: true });
}

function place(point, finish = true) {
  if (placing === null) return;
  if (!moveObject(placing, point)) {
    report("Choose a clear spot.");
    return;
  }
  world.updateHabitat(habitat.options);
  dismissHint();
  report(sourceName(placing) + " moved.", finish ? sourceName(placing) + " moved." : "");
  if (finish) closeSettings(true);
}

markers.forEach((marker, index) => {
  marker.addEventListener("click", () => {
    dismissHint();
    openSettings(marker, moveButtons[index]);
  });
  moveButtons[index].addEventListener("click", () => startPlacement(index));
  toggles[index].addEventListener("change", () => {
    habitat.options.enabled[index] = toggles[index].checked;
    world.updateHabitat(habitat.options);
    report(baitNames[index] + (toggles[index].checked ? " added." : " removed."));
    renderSettings();
  });
});
get("habitat-toggle").addEventListener("click", (event) => {
  dialog.close();
  openSettings(event.currentTarget, toggles[0]);
});
rockButton.addEventListener("click", () => startPlacement(baitNames.length + Number(get("rock-choice").value)));
get("scents-close").addEventListener("click", () => closeSettings(true));
get("place-done").addEventListener("click", finishPlacement);
const movement = { left: [-.37, 0], right: [.37, 0], forward: [0, .37], back: [0, -.37] };
for (const button of moveControls.querySelectorAll("[data-move]")) {
  button.addEventListener("click", () => {
    if (placing === null) return;
    const [dx, dz] = movement[button.dataset.move];
    const [x, z] = objectPosition(placing);
    place([x + dx, z + dz], false);
  });
}
document.addEventListener("pointerdown", (event) => {
  if (placing === null && !settings.contains(event.target) && !markers.some((marker) => marker.contains(event.target))) closeSettings();
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || dialog.open || !settings.matches(":popover-open")) return;
  if (placing !== null) finishPlacement();
  else closeSettings(true);
  event.preventDefault();
});

for (const [button, action] of [[viewButton, "top"], [followButton, "follow"]]) {
  button.addEventListener("click", () => {
    const enabled = button.getAttribute("aria-pressed") !== "true";
    button.setAttribute("aria-pressed", enabled);
    if (action === "top") button.setAttribute("aria-label", enabled ? "Angled view" : "Top view");
    world[action](enabled);
  });
}
infoButton.addEventListener("click", () => {
  closeSettings();
  dialog.showModal();
});
windButton.addEventListener("click", () => {
  windIndex = (windIndex + 1) % winds.length;
  const { speed, glyph, label } = winds[windIndex];
  habitat.setWind(speed);
  windButton.setAttribute("aria-label", "Wind: " + label);
  const icon = windButton.querySelector("svg");
  icon.querySelector("use").setAttribute("href", "#icon-" + glyph);
  if (!reducedMotion) {
    icon.getAnimations().forEach((animation) => animation.cancel());
    icon.animate([{ opacity: .4, transform: `translateX(${-4 * speed}px)` }, { opacity: 1, transform: "none" }],
      { duration: 300, easing: "ease-out" });
  }
  dismissHint();
  report("Wind: " + label);
});
for (const name of ["plume", "trail", "shade"]) {
  const input = get("habitat-" + name);
  input.checked = habitat.options[name];
  input.addEventListener("change", () => {
    habitat.options[name] = input.checked;
    world.updateHabitat(habitat.options);
  });
}
get("habitat-tap").addEventListener("click", () => {
  const { x, z, heading } = habitat.state;
  const point = [x + Math.cos(heading) * .43, z + Math.sin(heading) * .43];
  tap(Math.hypot(...point) <= habitatRadius ? point : [x, z]);
});
installControlTooltips(get("control-tooltip"));
