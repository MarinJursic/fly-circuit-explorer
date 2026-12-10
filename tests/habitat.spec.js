import { test, expect } from "@playwright/test";
import { canOccupy, initialBaits, newRoam, obstacles, odorAt, stepRoam, tapRoam } from "../src/training/roam.js";

test.use({ launchOptions: { args: ["--enable-unsafe-swiftshader"] } });

const settings = { positions: initialBaits, enabled: [true, true], wind: 1 };
const exactButton = (page, name) => page.getByRole("button", { name, exact: true });
const transform = (marker) => marker.evaluate((node) => node.style.transform);

function walk(options, steps) {
  const state = newRoam();
  for (let i = 0; i < steps; i++) {
    stepRoam(state, options);
    expect(canOccupy(state.x, state.z, .12, options.obstacles)).toBe(true);
  }
  return state;
}

async function topView(page, marker) {
  await expect(marker).toHaveAttribute("style", /translate/);
  const angled = await transform(marker);
  await exactButton(page, "Top view").click();
  await expect(marker).not.toHaveAttribute("style", `transform: ${angled};`);
}

test("airflow advects odor, removal clears it, and walking is bounded and repeatable", () => {
  const options = { ...settings, positions: [[0, 0], [0, 0]], enabled: [true, false] };
  expect(odorAt(1.2, 0, options)).toBeGreaterThan(odorAt(-1.2, 0, options));
  expect(odorAt(1.2, 0, { ...options, wind: -1 })).toBeCloseTo(odorAt(-1.2, 0, options));
  expect(odorAt(0, 0, { ...options, enabled: [false, false] })).toBe(0);
  const control = walk(settings, 180);
  expect(control.feeds).toBeGreaterThan(0);
  expect(control).toEqual(walk(settings, 180));
  expect(walk({ ...settings, enabled: [false, false] }, 1500).feeds).toBe(0);
  expect(walk({ ...settings, wind: -1 }, 180).feeds).toBe(0);
});

test("a rock moved into the route changes motion and a nearby tap changes behavior", () => {
  const terrain = obstacles.map((rock) => [...rock]);
  terrain[0] = [-.52, .99, .66];
  const normal = walk(settings, 31);
  const rearranged = walk({ ...settings, obstacles: terrain }, 31);
  expect(Math.hypot(normal.x - rearranged.x, normal.z - rearranged.z)).toBeGreaterThan(.1);
  const close = newRoam();
  const far = newRoam();
  tapRoam(close, [close.x + .26, close.z + .16]);
  tapRoam(far, [far.x + 3, far.z]);
  stepRoam(close, settings);
  stepRoam(far, settings);
  expect(close.phase).toBe("Moving away");
  expect(far.phase).toBe("Following scent");
  for (let i = 0; i < 28; i++) stepRoam(close, settings);
  expect(close.tap).toBeNull();
});

test("the full-viewport habitat and its HUD stay live with reduced motion", async ({ page }) => {
  await page.goto("/training.html");
  const arena = page.locator("#arena");
  await expect(arena).toHaveAttribute("data-workspace", "habitat");
  await expect(arena).toHaveAttribute("data-renderer", "webgl");
  const bounds = await arena.boundingBox();
  expect(bounds.x).toBe(0);
  expect(bounds.y).toBe(0);
  expect(bounds.width).toBe(1440);
  expect(bounds.height).toBe(900);
  await expect(page.locator("#brain-panel")).toBeHidden();
  await expect(page.locator("#fly-hud")).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#habitat-tools button")).toHaveCount(1);
  for (const action of ["Pause", "Start", "Resume", "Step forward", "Reset experiment"]) {
    await expect(exactButton(page, action)).toBeHidden();
  }
  await expect(page.locator("#visit-count")).not.toHaveText("0", { timeout: 15000 });
  await expect(page.locator("#habitat-scent")).not.toBeEmpty();
});

test("food can move from its marker, airflow can reverse, and settings survive switching workspaces", async ({ page }) => {
  await page.goto("/training.html");
  const marker = exactButton(page, "Edit fruit");
  await expect(marker).toHaveAttribute("style", /translate/);
  const original = await transform(marker);
  await marker.click();
  await expect(page.getByRole("checkbox", { name: "Yeast", exact: true })).toBeHidden();
  await expect(exactButton(page, "Move rock")).toBeHidden();
  await exactButton(page, "Move fruit").click();
  await exactButton(page, "Move closer").click();
  await expect(marker).not.toHaveAttribute("style", `transform: ${original};`);
  await exactButton(page, "Done").click();
  await exactButton(page, "Close fruit").click();
  await exactButton(page, "Wind: West to east").click();
  await exactButton(page, "Methods and credits").click();
  await exactButton(page, "Habitat controls").click();
  await page.getByRole("checkbox", { name: "Yeast", exact: true }).uncheck();
  await page.getByLabel("Odor plume").uncheck();
  await page.getByLabel("Trail", { exact: true }).uncheck();
  await page.getByLabel("Shade").check();
  await exactButton(page, "Close habitat").click();
  await expect(exactButton(page, "Methods and credits")).toBeFocused();
  await expect(page.locator("#wind-badge")).toHaveAttribute("aria-label", "Wind: East to west");
  await expect(page.locator("#wind-badge use")).toHaveAttribute("href", "#icon-wind-left");
  await expect(page.locator("#marker-b")).toBeHidden();
  await exactButton(page, "Train").click();
  await expect(exactButton(page, "Run trial")).toBeVisible();
  await exactButton(page, "Explore").click();
  await expect(exactButton(page, "Wind: East to west")).toBeVisible();
  await exactButton(page, "Methods and credits").click();
  await exactButton(page, "Habitat controls").click();
  await expect(page.getByLabel("Odor plume")).not.toBeChecked();
  await expect(page.getByLabel("Trail", { exact: true })).not.toBeChecked();
  await expect(page.getByLabel("Shade")).toBeChecked();
});

test("the HUD plays measured recording windows while the habitat responds independently", async ({ page }) => {
  await page.goto("/training.html");
  const { default: recording } = await import("../src/training/lfp.json", { with: { type: "json" } });
  const panel = page.getByRole("complementary", { name: "Fly brain LFP" });
  const waveform = page.getByRole("img", { name: /one second of recorded electrical activity/i });
  const initial = await panel.getAttribute("data-window");
  const initialPixels = await waveform.evaluate((node) => node.toDataURL());
  await expect(panel).not.toHaveAttribute("data-window", initial);
  await expect.poll(() => waveform.evaluate((node) => node.toDataURL())).not.toBe(initialPixels);
  const state = await panel.evaluate((node) => ({
    index: Number(node.dataset.window),
    rms: node.querySelector("#lfp-rms").textContent,
    frequency: node.querySelector("#lfp-peak").textContent,
  }));
  expect([state.rms, state.frequency]).toEqual([
    recording.windows[state.index][0].toFixed(1), String(recording.windows[state.index][1]),
  ]);
  await expect(panel.getByRole("link", { name: /recorded fly brain signal source/i }))
    .toHaveAttribute("href", recording.source);
  await exactButton(page, "Methods and credits").click();
  await exactButton(page, "Habitat controls").click();
  await exactButton(page, "Tap near the fly").click();
  await expect(page.locator("#habitat-state")).toHaveText("Moving away");
  await page.getByRole("checkbox", { name: "Fruit", exact: true }).uncheck();
  await page.getByRole("checkbox", { name: "Yeast", exact: true }).uncheck();
  await expect(page.locator("#habitat-scent")).toHaveText("None");
  const afterRemovingSources = await panel.getAttribute("data-window");
  await expect(panel).not.toHaveAttribute("data-window", afterRemovingSources);
});

test("the icon controls show labels on hover and keyboard focus", async ({ page }) => {
  await page.goto("/training.html");
  const train = exactButton(page, "Train");
  const tooltip = page.locator("#control-tooltip");
  await expect(train).toHaveText("");
  await train.hover();
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toHaveText("Train");
  await tooltip.hover();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip).toBeHidden();
  await page.mouse.move(0, 100);
  for (const name of ["Skip to the experiment", "Back to Atlas"]) {
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name })).toBeFocused();
  }
  await page.keyboard.press("Tab");
  await expect(exactButton(page, "Explore")).toBeFocused();
  await expect(tooltip).toHaveText("Explore");
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(train).toBeFocused();
  await expect(tooltip).toHaveText("Train");
  await page.keyboard.press("Enter");
  await expect(exactButton(page, "Run trial")).toBeVisible();
  await expect(tooltip).toBeHidden();
});

test("food and terrain can be dragged directly with the mouse", async ({ page }) => {
  await page.goto("/training.html");
  const arena = page.locator("#arena");
  const marker = exactButton(page, "Edit fruit");
  await topView(page, marker);
  const box = await marker.boundingBox();
  const bounds = await arena.boundingBox();
  const original = await transform(marker);
  // Pick the rendered food below the marker, then move it out into clear ground.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height + 8);
  await page.mouse.down();
  await page.mouse.move(bounds.width * .35, bounds.height * .70, { steps: 10 });
  await expect(arena).toHaveAttribute("data-dragging", "");
  await page.mouse.up();
  await expect(marker).not.toHaveAttribute("style", `transform: ${original};`);
  await expect(page.locator("#trial-status")).toHaveText("Fruit moved.");
  await page.mouse.move(bounds.width * .32, bounds.height * .30);
  await page.mouse.down();
  await page.mouse.move(bounds.width * .32, bounds.height * .392, { steps: 9 });
  await expect(arena).toHaveAttribute("data-dragging", "");
  await page.mouse.up();
  await expect(page.locator("#trial-status")).toHaveText("West rock moved.");
  await expect(page.locator("#scent-settings")).toBeHidden();
});

test.describe("touch gestures", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("touch can drag food and use the palette without covering the HUD", async ({ page }) => {
    await page.goto("/training.html");
    const marker = exactButton(page, "Edit fruit");
    const arena = page.locator("#arena");
    await topView(page, marker);
    const original = await transform(marker);
    const start = await marker.boundingBox();
    const [x, y] = [start.x + start.width / 2, start.y + start.height / 2];
    const client = await page.context().newCDPSession(page);
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - 13, y: y + 29 }] });
    await expect(arena).toHaveAttribute("data-dragging", "");
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(marker).not.toHaveAttribute("style", `transform: ${original};`);
    await expect(arena).not.toHaveAttribute("data-dragging", "");
    const palette = page.locator("#scent-settings");
    await expect(palette).toBeHidden();
    await expect(page.locator("#fly-hud")).toBeInViewport({ ratio: 1 });
    await exactButton(page, "Wind: West to east").tap();
    await expect(exactButton(page, "Wind: East to west")).toBeVisible();
    await expect(palette).toBeHidden();
    await exactButton(page, "Methods and credits").tap();
    await exactButton(page, "Habitat controls").tap();
    const shade = page.getByRole("checkbox", { name: "Shade" });
    await expect(palette).toBeInViewport({ ratio: 1 });
    const paletteBounds = await palette.boundingBox();
    const hudBounds = await page.locator("#fly-hud").boundingBox();
    expect(paletteBounds.y + paletteBounds.height).toBeLessThan(hudBounds.y);
    await shade.tap();
    await expect(shade).toBeChecked();
    await expect(page.getByRole("combobox", { name: "Rock" })).toBeVisible();
    await exactButton(page, "Close habitat").tap();
    await expect(palette).toBeHidden();
    await expect(page.locator("#control-tooltip")).toBeHidden();
  });
});
