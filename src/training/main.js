import "./training.css";
import behavior from "./behavior.json";
import { initialState, initialPositions, probabilities, previewTrial, finishTrial, recording } from "./model.js";
import { createBrain, showSources } from "./brain.js";
import { createWorld, flatWorld, arenaRadius, roost } from "./world.js";
import { createHabitatController } from "./habitat-controller.js";
import { installControlTooltips } from "./control-tooltips.js";
import { createRecordingHud } from "./recording-hud.js";
import { baitNames, canOccupy, habitatRadius, movableRocks } from "./roam.js";

const get = (id) => document.getElementById(id);
const buttons = ["move-a", "move-b"].map(get);
const toggles = ["enable-a", "enable-b"].map(get);
const rewardInputs = ["reward-a", "reward-b"].map(get);
const markers = ["marker-a", "marker-b"].map(get);
const status = get("trial-status");
const outcomeText = get("outcome");
const arena = get("arena");
const moveControls = get("move-controls");
const viewButton = get("view-toggle");
const followButton = get("follow-view");
const dialog = get("methods");
const methodsButton = get("open-method");
const settings = get("scent-settings");
const scentsButton = get("scents-toggle");
const habitatButton = get("habitat-toggle");
const rockButton = get("move-rock");
const signalButtons = [...document.querySelectorAll("[data-signal]")];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const brain = createBrain(get("brain"));
const recordingHud = createRecordingHud(get("fly-hud"), { reducedMotion: reduced });

let mode = "train";
let exploring = true;
let directHint = true;
let following = false;
let state = initialState();
let positions = initialPositions.map((point) => [...point]);
let odds = [.8, .2];
let enabled = [true, true];
let placing = null;
let controller = null;
let isTop = false;
let signals = {};
let lastChoice = null;
let focusRole = null;
let settingsTrigger = null;
let feedbackTimer;
let world;
const direct = {
  enabled: () => exploring && placing === null && !dialog.open,
  position: objectPosition,
  move(index, point) {
    if (!placeable(index, point)) return false;
    moveObject(index, point);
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
    else if (moved) report(name + " kept at the last clear spot.", name + " kept at the last clear spot");
    else report("Choose a clear spot.", "Choose a clear spot");
  },
  tap: tapHabitat,
};
try {
  world = createWorld(get("world"), markers, { onPlace: placeScent, reducedMotion: reduced, direct });
} catch {
  world = flatWorld(get("world"), markers, { onPlace: placeScent, direct });
  viewButton.hidden = true;
}
arena.dataset.renderer = world.mode;
const habitat = createHabitatController(world, updateHabitatReadout, { reducedMotion: reduced });
const nextButton = get("next-trial");
const batchButton = get("batch");
const windModes = {
  1: { next: -1, glyph: "wind-right", label: "West to east" },
  "-1": { next: 0, glyph: "wind-left", label: "East to west" },
  0: { next: 1, glyph: "wind-off", label: "Still air" },
};
const habitatToggles = ["plume", "trail", "shade"];
const sourceGlyphs = ["fruit", "yeast"];

for (let index = 0; index < 2; index++) {
  for (let percent = 0; percent <= 100; percent += 10) {
    rewardInputs[index].add(new Option(percent + "%", percent / 100));
  }
  toggles[index].addEventListener("change", () => {
    const choices = activeEnabled();
    choices[index] = toggles[index].checked;
    if (placing === index && !choices[index]) placing = null;
    const name = sourceName(index);
    report(choices[index] ? name + " added." : name + " removed.");
    render();
  });
  buttons[index].addEventListener("click", () => startPlacement(index));
  rewardInputs[index].addEventListener("change", () => {
    odds[index] = +rewardInputs[index].value;
    report("Scent " + letter(index) + " now rewards " + percent(odds[index]) + " of choices.", "");
    render();
  });
  markers[index].addEventListener("click", () => {
    if (exploring) dismissHint();
    openSettings(markers[index]);
    buttons[index].focus({ preventScroll: true });
  });
}

scentsButton.addEventListener("click", () => {
  if (settings.matches(":popover-open")) closeSettings(true);
  else openSettings(scentsButton);
});
habitatButton.addEventListener("click", () => {
  dialog.close();
  openSettings(habitatButton);
});
rockButton.addEventListener("click", () => startPlacement(baitNames.length + Number(get("rock-choice").value)));
get("scents-close").addEventListener("click", () => closeSettings(true));
document.addEventListener("pointerdown", (event) => {
  if (placing !== null || !settings.matches(":popover-open")) return;
  if (settings.contains(event.target) || scentsButton.contains(event.target)
    || markers.some((marker) => marker.contains(event.target))) return;
  closeSettings();
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !settings.matches(":popover-open") || dialog.open) return;
  if (placing !== null) finishPlacement();
  else closeSettings(true);
  event.preventDefault();
});

const movement = { left: [-.37, 0], right: [.37, 0], forward: [0, .37], back: [0, -.37] };
for (const button of moveControls.querySelectorAll("[data-move]")) {
  button.addEventListener("click", () => {
    if (placing === null) return;
    const [dx, dz] = movement[button.dataset.move];
    const [x, z] = objectPosition(placing);
    placeScent([x + dx, z + dz], false);
  });
}
get("place-done").addEventListener("click", finishPlacement);
get("swap").addEventListener("click", () => {
  odds.reverse();
  report("Rewards swapped. The fly keeps what it learned.", "Rewards swapped");
  render();
});
viewButton.addEventListener("click", () => {
  isTop = !isTop;
  world.top(isTop);
  viewButton.setAttribute("aria-pressed", isTop);
  viewButton.setAttribute("aria-label", isTop ? "Angled view" : "Top view");
});
followButton.addEventListener("click", () => {
  following = !following;
  followButton.setAttribute("aria-pressed", following);
  world.follow(following);
});
get("mode-explore").addEventListener("click", () => switchWorkspace(true));
get("mode-train").addEventListener("click", () => switchWorkspace(false));
get("wind-badge").addEventListener("click", () => {
  habitat.options.wind = windModes[habitat.options.wind].next;
  dismissHint();
  refreshHabitat();
  const { label } = windModes[habitat.options.wind];
  report("Wind: " + label);
});
get("habitat-tap").addEventListener("click", () => {
  const { x, z, heading } = habitat.state;
  const point = [x + Math.cos(heading) * .43, z + Math.sin(heading) * .43];
  tapHabitat(Math.hypot(...point) <= habitatRadius ? point : [x, z]);
});
for (const name of habitatToggles) {
  const input = get("habitat-" + name);
  input.checked = habitat.options[name];
  input.addEventListener("change", () => {
    habitat.options[name] = input.checked;
    refreshHabitat();
  });
}

get("brain-reset").addEventListener("click", () => {
  focusRole = null;
  brain.reset();
  render();
});
for (const button of signalButtons) {
  button.addEventListener("click", () => {
    const role = button.dataset.signal;
    focusRole = focusRole === role ? null : role;
    render();
  });
}
get("mode-recording").addEventListener("click", () => {
  mode = mode === "train" ? "replay" : "train";
  reset();
});
nextButton.addEventListener("click", () => run(1));
batchButton.addEventListener("click", () => run(5));
get("restart").addEventListener("click", reset);
methodsButton.addEventListener("click", () => {
  closeSettings();
  dialog.showModal();
});
showSources(get("body-sources"));
get("method-scores").textContent =
  `${behavior.recordedChoices.toLocaleString("en")} choices across ${behavior.sessionCount} recorded sessions. ` +
  `Holding out each session, average log loss was ${behavior.average.rewardLearning.toFixed(3)} for the reward learner, ` +
  `${behavior.average.lastChoice.toFixed(3)} for a model using only the preceding choice, ` +
  `and ${behavior.average.constant.toFixed(3)} for a constant baseline. Lower is better.`;

function letter(index) { return index === 0 ? "A" : "B"; }
function percent(number) { return Math.round(number * 100) + "%"; }
function sourceName(index) {
  if (!exploring) return "Scent " + letter(index);
  return baitNames[index] ?? movableRocks.find((rock) => rock.index === index - baitNames.length).name;
}
function activePositions() { return exploring ? habitat.options.positions : positions; }
function activeEnabled() { return exploring ? habitat.options.enabled : enabled; }
function objectPosition(index) {
  if (exploring && index >= baitNames.length) return habitat.options.obstacles[index - baitNames.length];
  return activePositions()[index];
}
function moveObject(index, point) {
  if (exploring && index >= baitNames.length) {
    const rock = habitat.options.obstacles[index - baitNames.length];
    [rock[0], rock[1]] = point;
  } else {
    activePositions()[index] = point;
  }
}
function report(message, visible = message) {
  status.textContent = message;
  if (exploring) {
    const feedback = get("habitat-feedback");
    feedback.textContent = visible;
    feedback.hidden = !visible;
    clearTimeout(feedbackTimer);
    if (visible) feedbackTimer = setTimeout(() => { feedback.hidden = true; }, 2450);
  } else {
    outcomeText.textContent = visible;
    outcomeText.hidden = !visible;
  }
}

function openSettings(trigger) {
  settingsTrigger = trigger;
  settings.showPopover();
  render();
  if (trigger === scentsButton || trigger === habitatButton) toggles[0].focus({ preventScroll: true });
}

function closeSettings(restoreFocus = false) {
  if (!settings.matches(":popover-open")) return;
  settings.hidePopover();
  placing = null;
  const trigger = settingsTrigger;
  settingsTrigger = null;
  render();
  if (restoreFocus) {
    const target = trigger === habitatButton || (exploring && trigger?.hidden)
      ? methodsButton : trigger?.hidden ? scentsButton : trigger;
    target?.focus({ preventScroll: true });
  }
}

function startPlacement(index) {
  placing = index;
  report("Click the arena or use the arrow buttons to move " + sourceName(index).toLowerCase() + ".", "");
  render();
  moveControls.querySelector("button").focus();
}

function finishPlacement() {
  const index = placing;
  if (index === null) return;
  placing = null;
  report(sourceName(index) + " placed.");
  render();
  (buttons[index] ?? rockButton).focus({ preventScroll: true });
}

function placeable(index, [x, z]) {
  if (exploring && index >= baitNames.length) {
    const { obstacles: terrain, enabled: baits, positions: food } = habitat.options;
    const selected = index - baitNames.length;
    const radius = terrain[selected][2];
    return Math.hypot(x, z) < habitatRadius - radius
      && Math.hypot(x - habitat.state.x, z - habitat.state.z) >= radius + .22
      && terrain.every(([rx, rz, r], i) => i === selected || Math.hypot(x - rx, z - rz) >= radius + r + .02)
      && food.every(([fx, fz], i) => !baits[i] || Math.hypot(x - fx, z - fz) >= radius + .40);
  }
  const limit = exploring ? habitatRadius - .28 : arenaRadius - .52;
  if (Math.hypot(x, z) > limit) return false;
  const [otherX, otherZ] = activePositions()[1 - index];
  const [flyX, flyZ] = exploring ? [habitat.state.x, habitat.state.z] : roost;
  return !(activeEnabled()[1 - index] && Math.hypot(x - otherX, z - otherZ) < (exploring ? .85 : 1.08))
    && Math.hypot(x - flyX, z - flyZ) >= (exploring ? .33 : 1.42)
    && (!exploring || canOccupy(x, z, .24, habitat.options.obstacles));
}

function placeScent(point, finish = true) {
  if (placing === null) return;
  if (!placeable(placing, point)) {
    report("Choose a clear spot away from the other source and the fly.", "Choose a clear spot");
    return;
  }
  moveObject(placing, point);
  if (exploring) dismissHint();
  if (finish) {
    report(sourceName(placing) + " moved.");
    closeSettings(true);
  } else {
    report(sourceName(placing) + " moved.", "");
    render();
  }
}

function dismissHint() {
  directHint = false;
  get("habitat-hint").hidden = true;
}

function tapHabitat(point) {
  if (Math.hypot(...point) > habitatRadius) return;
  dismissHint();
  habitat.tap(point);
}

function switchWorkspace(next, first = false) {
  if (next === exploring && !first) return;
  if (controller) controller.abort();
  controller = null;
  closeSettings();
  placing = null;
  exploring = next;
  document.body.dataset.labView = exploring ? "habitat" : "train";
  arena.removeAttribute("data-object-hover");
  arena.removeAttribute("data-dragging");
  get("habitat-feedback").hidden = true;
  following = false;
  isTop = false;
  focusRole = null;
  followButton.setAttribute("aria-pressed", "false");
  viewButton.setAttribute("aria-pressed", "false");
  viewButton.setAttribute("aria-label", "Top view");
  world.reset();
  world.habitatMode(exploring);
  const sceneName = exploring ? "Fly habitat" : "Scent arena";
  get("arena-title").textContent = sceneName;
  get("world").setAttribute("aria-label",
    (world.mode === "webgl" ? "3D " : "2D ") + sceneName.toLowerCase() + ". "
    + (exploring ? "Drag food or rocks. Tap the ground near the fly. " : "")
    + (world.mode === "webgl" ? "Drag empty ground to orbit. Scroll or pinch to zoom." : "")
    + (exploring && world.mode === "webgl" ? "Right-drag to pan." : ""));
  get("mode-explore").setAttribute("aria-pressed", exploring);
  get("mode-train").setAttribute("aria-pressed", !exploring);
  arena.dataset.workspace = exploring ? "habitat" : "train";
  settings.dataset.workspace = arena.dataset.workspace;
  habitat.view(exploring);
  render();
  recordingHud.show(exploring);
  if (!exploring) report("Ready for trial " + (state.count + 1) + ".", "");
  else status.textContent = "";
}

function reset() {
  if (controller) controller.abort();
  controller = null;
  closeSettings();
  placing = null;
  state = initialState();
  enabled = [true, true];
  positions = initialPositions.map((point) => [...point]);
  odds = mode === "train" ? [.8, .2] : [.5, .5];
  lastChoice = null;
  signals = {};
  focusRole = null;
  world.reset();
  render();
  report(mode === "train" ? "Ready for trial 1." : "Ready to replay recorded choice 1.",
    mode === "train" ? "" : "0 / " + recording.choice.length);
}

function updateHabitatReadout(roamState) {
  const phase = get("habitat-state");
  const description = roamState.contact < 0 ? roamState.phase
    : "Feeding at " + baitNames[roamState.contact].toLowerCase();
  if (phase.textContent !== description) phase.textContent = description;
  const scent = get("habitat-scent");
  const words = roamState.smell < .08 ? "None" : roamState.smell < .43 ? "Faint" : "Strong";
  if (scent.textContent !== words) scent.textContent = words;
  const visits = String(roamState.feeds);
  if (get("visit-count").textContent !== visits) {
    get("visit-count").textContent = visits;
    get("visit-label").textContent = roamState.feeds === 1 ? "food visit" : "food visits";
  }
}

function updateSignals(modelSignals) {
  for (const role of ["odor", "reward", "output"]) get("signal-" + role).value = modelSignals[role] || 0;
  for (const button of signalButtons) {
    button.setAttribute("aria-pressed", focusRole === button.dataset.signal);
  }
  brain.update(modelSignals, focusRole);
}

function refreshHabitat() {
  const badge = get("wind-badge");
  const { glyph, label } = windModes[habitat.options.wind];
  badge.querySelector("use").setAttribute("href", "#icon-" + glyph);
  badge.setAttribute("aria-label", "Wind: " + label);
  world.updateHabitat(habitat.options);
}

function render() {
  const training = mode === "train";
  const working = controller !== null;
  const complete = !training && state.count === recording.choice.length;
  const settingsOpen = settings.matches(":popover-open");
  const choices = activeEnabled();
  const source = exploring ? markers.indexOf(settingsTrigger) : -1;
  const settingsTitle = exploring ? (source >= 0 ? sourceName(source) : "Habitat") : "Scents";
  settings.dataset.scope = source >= 0 ? "food" : "all";
  settings.querySelector(".palette-symbol use").setAttribute("href", "#icon-" + (source >= 0 ? sourceGlyphs[source] : "sliders"));
  get("mode-recording").hidden = exploring;
  get("mode-recording").setAttribute("aria-pressed", !training);
  get("brain-panel").hidden = exploring;
  get("training-dock").hidden = exploring;
  get("fly-hud").hidden = !exploring;
  get("habitat-tools").hidden = !exploring;
  get("brain-title").textContent = training ? "Simulated activity" : "Reconstructed neurons";
  get("brain-title").title = training
    ? "Illustrative signals shown on FlyWire anatomy" : "Recorded choices do not contain neural activity";
  get("signals").hidden = !training;
  get("pref-title").textContent = training ? "Next choice" : "Recorded choices";
  followButton.hidden = !exploring || world.mode === "2d";
  get("habitat-hint").hidden = !exploring || !directHint;
  habitatButton.hidden = !exploring;
  scentsButton.hidden = !training;
  scentsButton.disabled = working;
  scentsButton.setAttribute("aria-expanded", settingsOpen && settingsTrigger === scentsButton);
  get("scents-close").setAttribute("aria-label", "Close " + settingsTitle.toLowerCase());
  arena.classList.toggle("placing", placing !== null);
  settings.classList.toggle("is-placing", placing !== null);
  moveControls.hidden = placing === null;
  get("place-hint").hidden = placing === null;
  get("swap").hidden = exploring || placing !== null;
  get("habitat-controls").hidden = !exploring || placing !== null || source >= 0;
  get("scent-settings-title").textContent = placing === null ? settingsTitle : "Move " + sourceName(placing).toLowerCase();
  for (let i = 0; i < 2; i++) {
    const name = sourceName(i);
    toggles[i].setAttribute("aria-label", name);
    const sourceGlyph = exploring ? sourceGlyphs[i] : "source-" + letter(i).toLowerCase();
    toggles[i].parentElement.querySelector("use").setAttribute("href", "#icon-" + sourceGlyph);
    toggles[i].checked = choices[i];
    toggles[i].disabled = working;
    rewardInputs[i].value = String(odds[i]);
    rewardInputs[i].parentElement.hidden = exploring;
    rewardInputs[i].disabled = working || !choices[i];
    buttons[i].disabled = working || !choices[i];
    buttons[i].setAttribute("aria-label", "Move " + (exploring ? name.toLowerCase() : "scent " + letter(i)));
    buttons[i].setAttribute("aria-pressed", placing === i);
    markers[i].querySelector("svg").toggleAttribute("hidden", !exploring);
    markers[i].querySelector("span").hidden = exploring;
    const markerName = "Edit " + (exploring ? name.toLowerCase() : "scent " + letter(i));
    markers[i].setAttribute("aria-label", markerName);
    markers[i].dataset.tooltip = exploring ? "Drag " + name.toLowerCase() + " or click for settings" : markerName;
    markers[i].disabled = working || (!exploring && !training);
    markers[i].classList.toggle("visited", !exploring && lastChoice === i);
    markers[i].setAttribute("aria-expanded", settingsOpen && settingsTrigger === markers[i]);
    const row = toggles[i].closest(".scent-row");
    row.hidden = source >= 0 && source !== i;
    row.classList.toggle("selected", !exploring && settingsTrigger === markers[i]);
  }
  get("swap").disabled = working;
  world.place(placing !== null);
  if (exploring) {
    refreshHabitat();
    return;
  }
  const canRun = !working && placing === null && enabled.some(Boolean) && !complete;
  nextButton.disabled = !canRun;
  batchButton.disabled = !canRun;
  nextButton.setAttribute("aria-label", training ? "Run trial" : "Play choice");
  batchButton.setAttribute("aria-label", training ? "Run 5 trials" : "Play 5 choices");
  const scores = training ? probabilities(state, enabled)
    : state.count ? state.picks.map((n) => n / state.count) : [];
  get("pref-a").textContent = "A " + (scores.length && enabled[0] ? percent(scores[0]) : "—");
  get("pref-b").textContent = "B " + (scores.length && enabled[1] ? percent(scores[1]) : "—");
  get("pref-fill").style.width = (scores.length ? scores[0] : .5) * 100 + "%";
  get("preference-track").classList.toggle("unavailable", !scores.length || !enabled.some(Boolean));
  updateSignals(signals);
  world.update(positions, enabled, odds, placing);
}

async function run(count) {
  if (exploring || controller || !enabled.some(Boolean) || placing !== null) return;
  const readyButton = document.activeElement;
  closeSettings();
  const attempt = new AbortController();
  controller = attempt;
  const training = mode === "train";
  for (let trial = 0; trial < count; trial++) {
    if (!training && state.count >= recording.choice.length) break;
    const outcome = training
      ? previewTrial(state, enabled, odds)
      : { choice: recording.choice[state.count], reward: recording.reward[state.count] };
    const id = state.count + 1;
    const scent = letter(outcome.choice);
    const trialName = training ? "Trial" : "Recorded choice";
    lastChoice = outcome.choice;
    signals = training ? { odor: 1, output: outcome.expected } : {};
    report(`${trialName} ${id} · Approaching scent ${scent}.`, `${trialName} ${id} · Scent ${scent}`);
    render();
    await world.travel(positions[outcome.choice]);
    if (attempt.signal.aborted) return;
    state = finishTrial(state, outcome, training);
    signals = training ? { odor: 1, reward: outcome.reward, output: state.values[outcome.choice] } : {};
    render();
    const result = outcome.reward ? "Rewarded" : "No reward";
    report(`${trialName} ${id} · Scent ${scent} · ${result}.`, `${trialName} ${id} · ${scent} · ${result}`);
    if (trial < count - 1 && !reduced) await new Promise((resolve) => setTimeout(resolve, 330));
    if (attempt.signal.aborted) return;
  }
  controller = null;
  render();
  if (document.activeElement === document.body && readyButton instanceof HTMLElement) {
    readyButton.focus({ preventScroll: true });
  }
}

installControlTooltips(get("control-tooltip"));
switchWorkspace(true, true);
