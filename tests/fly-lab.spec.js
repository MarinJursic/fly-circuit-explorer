import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { initialBaits, newRoam, odorAt, rampWind, stepRoam, windTransitionSeconds } from "../src/training/roam.js";

test.use({ launchOptions: { args: ["--enable-unsafe-swiftshader"] } });

test("the public site opens straight into the 3D habitat and redirects the old link", async ({ page }) => {
  await page.goto("/training.html");
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Fly Lab", exact: true })).toBeVisible();
  const arena = page.locator("#arena");
  await expect(arena).toHaveAttribute("data-renderer", "webgl");
  await expect(arena).toBeInViewport({ ratio: 1 });
  for (const name of ["Back to Atlas", "Explore", "Train", "Replay"]) {
    await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name, exact: true })).toHaveCount(0);
  }
  const camera = page.getByRole("group", { name: "View controls" });
  for (const name of ["Follow the fly", "Top view", "Methods and credits"]) {
    const button = camera.getByRole("button", { name });
    await expect(button).toBeVisible();
    expect(await button.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
  }
  await expect(page.locator("#habitat-state")).toHaveText(/Smelling food|Eating fruit|Walking|Looking for food/);
  await expect(page.locator("#habitat-state")).toHaveText("Eating fruit", { timeout: 8000 });
});

test("pace increases and reversing wind moves continuously through still air", () => {
  const base = { positions: initialBaits, enabled: [false, false], wind: 1 };
  const normal = newRoam();
  const faster = newRoam();
  for (let step = 0; step < 15; step++) {
    stepRoam(normal, base);
    stepRoam(faster, { ...base, movementScale: 1.45 });
  }
  const distance = (state) => Math.hypot(state.x - .42, state.z - 1.28);
  expect(distance(faster)).toBeGreaterThan(distance(normal) * 1.35);

  const duration = windTransitionSeconds;
  expect(rampWind(1, -1, 0)).toBe(1);
  expect(rampWind(1, -1, duration / 4)).toBeGreaterThan(0);
  expect(rampWind(1, -1, duration / 2)).toBe(0);
  expect(rampWind(1, -1, duration * .75)).toBeLessThan(0);
  expect(rampWind(1, -1, duration)).toBe(-1);
  const interrupted = rampWind(1, -1, duration / 4);
  expect(rampWind(interrupted, 0, 0)).toBe(interrupted);
  const atWind = (wind) => odorAt(-.6, .68, { ...base, enabled: [true, false], wind });
  expect(atWind(.001)).toBeCloseTo(atWind(0), 3);
  expect(atWind(-.001)).toBeCloseTo(atWind(0), 3);
});

test("the public habitat accepts a direct food drag", async ({ page }) => {
  await page.goto("/");
  const marker = page.getByRole("button", { name: "Edit fruit", exact: true });
  await expect(marker).toHaveAttribute("style", /translate/);
  const angled = await marker.getAttribute("style");
  await page.getByRole("button", { name: "Top view" }).click();
  await expect(marker).not.toHaveAttribute("style", angled);
  const original = await marker.getAttribute("style");
  const box = await marker.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height + 8);
  await page.mouse.down();
  await page.mouse.move(1440 * .35, 900 * .70, { steps: 10 });
  await page.mouse.up();
  await expect(marker).not.toHaveAttribute("style", original);
  await expect(page.locator("#trial-status")).toHaveText("Fruit moved.");
});

test("the mobile lab fits and displays a live response while the recording plays", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await context.setOffline(true);
  await page.goto(pathToFileURL(resolve("outputs/Fly-Lab.html")).href);
  const wind = page.getByRole("button", { name: "Wind: West to east", exact: true });
  await wind.click();
  await expect(page.getByRole("button", { name: "Wind: East to west", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Methods and credits" }).click();
  await page.getByRole("button", { name: "Habitat controls" }).click();
  const panel = page.getByRole("complementary", { name: "Fly brain LFP" });
  const before = await panel.getAttribute("data-window");
  await page.getByRole("button", { name: "Tap near the fly" }).click();
  await expect(page.locator("#habitat-state")).toHaveText("Moving away");
  await expect(panel).not.toHaveAttribute("data-window", before);
  await page.getByRole("button", { name: "Close habitat" }).click();
  await expect(page.locator("#habitat-state")).toBeInViewport({ ratio: 1 });
  await expect(panel).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
