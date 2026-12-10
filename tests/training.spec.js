import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { initialState, finishTrial, probabilities, recording } from "../src/training/model.js";

test.use({ launchOptions: { args: ["--enable-unsafe-swiftshader"] } });

test("the fitted model only learns from outcomes it has seen", () => {
  const prior = initialState();
  const outcome = { choice: 1, reward: 1 };
  const neutral = finishTrial(prior, { ...outcome, reward: 0 }, true);
  const learned = finishTrial(prior, outcome, true);
  const replay = finishTrial(prior, outcome, false);
  expect(prior.values).toEqual([.5, .5]);
  expect(learned.values).toEqual([.5, .55]);
  expect(replay.values).toEqual(prior.values);
  expect(probabilities(learned, [true, true])[1]).toBeGreaterThan(probabilities(neutral, [true, true])[1]);
});

test("place, remove, reward and learn with matching app state", async ({ page }) => {
  await page.goto("/training.html");
  await page.getByRole("button", { name: "Train", exact: true }).click();
  await expect(page.locator("#arena")).toHaveAttribute("data-renderer", "webgl");
  const marker = page.locator("#marker-a");
  await expect(marker).toHaveAttribute("style", /translate/);
  const original = await marker.evaluate((node) => node.style.transform);
  await page.getByRole("button", { name: "Scents", exact: true }).click();
  await page.getByRole("button", { name: "Move scent A", exact: true }).click();
  await page.getByRole("button", { name: "Move right" }).focus();
  await page.keyboard.press("Enter");
  await expect(marker).not.toHaveAttribute("style", `transform: ${original};`);
  await page.getByRole("button", { name: "Done" }).click();
  const afterKeyboard = await marker.evaluate((node) => node.style.transform);
  await page.getByRole("button", { name: "Top view" }).click();
  await expect(page.getByRole("button", { name: "Angled view" })).toHaveAttribute("aria-pressed", "true");
  await expect(marker).not.toHaveAttribute("style", `transform: ${afterKeyboard};`);
  await page.getByRole("button", { name: "Edit scent A" }).click();
  await expect(marker).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("button", { name: "Move scent A", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Move scent A", exact: true }).click();
  const frame = await page.locator("#world").boundingBox();
  await page.locator("#world").click({ position: { x: frame.width * .42, y: frame.height * .25 } });
  await expect(page.getByRole("status")).toHaveText("Scent A moved.");
  await expect(page.locator("#scent-settings")).toBeHidden();
  await expect(marker).toBeFocused();
  await page.getByRole("button", { name: "Scents", exact: true }).click();
  await page.locator("#reward-a").selectOption("1");
  await page.locator("#reward-b").selectOption("0");
  await page.locator("#enable-b").uncheck();
  await expect(page.locator("#marker-b")).toBeHidden();
  await page.getByRole("button", { name: "Close scents" }).click();
  await page.getByRole("button", { name: "Run trial" }).click();
  await expect(page.getByRole("status")).toHaveText("Trial 1 · Scent A · Rewarded.");
  await expect(page.locator("#signal-odor")).toHaveAttribute("value", "1");
  await expect(page.locator("#signal-reward")).toHaveAttribute("value", "1");
  await expect(page.locator("#signal-output")).toHaveAttribute("value", "0.55");
  await page.locator("[data-signal=reward]").click();
  await expect(page.locator("[data-signal=reward]")).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Scents", exact: true }).click();
  await page.locator("#enable-a").uncheck();
  await expect(page.getByRole("button", { name: "Run trial" })).toBeDisabled();
  await page.getByRole("button", { name: "Reset experiment" }).click();
  await expect(page.locator("#pref-a")).toHaveText("A 55%");
});

test("the reward switch preserves memory and replay retains original outcomes", async ({ page }) => {
  await page.goto("/training.html");
  await page.getByRole("button", { name: "Train", exact: true }).click();
  await page.getByRole("button", { name: "Scents", exact: true }).click();
  await page.locator("#reward-a").selectOption("1");
  await page.locator("#enable-b").uncheck();
  await page.getByRole("button", { name: "Close scents" }).click();
  await page.getByRole("button", { name: "Run 5 trials" }).click();
  await expect(page.getByRole("status")).toHaveText(/Trial 5/);
  const output = page.locator("#signal-output");
  const memory = await output.getAttribute("value");
  await page.getByRole("button", { name: "Scents", exact: true }).click();
  await page.locator("#swap").click();
  await expect(output).toHaveAttribute("value", memory);
  await expect(page.locator("#reward-b")).toHaveValue("1");
  await page.getByRole("button", { name: "Replay" }).click();
  await expect(page.getByRole("heading", { name: "Reconstructed neurons" })).toBeVisible();
  await page.getByRole("button", { name: "Play 5 choices" }).click();
  const [choice, reward] = [recording.choice[4] ? "B" : "A", recording.reward[4] ? "Rewarded" : "No reward"];
  await expect(page.getByRole("status")).toHaveText(`Recorded choice 5 · Scent ${choice} · ${reward}.`);
  const aShare = recording.choice.slice(0, 5).filter((value) => value === 0).length * 20;
  await expect(page.locator("#pref-a")).toHaveText(`A ${aShare}%`);
  await expect(page.locator("#signals")).toBeHidden();
  await expect(page.locator("#scents-toggle")).toBeHidden();
  await page.getByRole("button", { name: "Replay" }).click();
  await expect(page.getByRole("button", { name: "Run trial" })).toBeVisible();
});

test("works offline and stays accessible at phone width", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(pathToFileURL(path.resolve("outputs/Teach-a-Fly.html")).href);
  await expect(page.getByRole("heading", { name: "Fruit fly lab" })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to the experiment" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#lab")).toBeFocused();
  expect(await page.locator("#lab").evaluate((node) => getComputedStyle(node).outlineStyle)).toBe("solid");
  await page.getByRole("button", { name: "Train", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await expect(page.locator("#scent-settings")).toBeHidden();
  await expect(page.locator("#world")).toBeInViewport();
  await expect(page.locator("#brain")).toBeInViewport({ ratio: 1 });
  const settings = page.getByRole("button", { name: "Scents", exact: true });
  await settings.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("checkbox", { name: "Scent A" })).toBeFocused();
  const tooltip = page.locator("#control-tooltip");
  await expect(tooltip).toHaveText("Scent A");
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip).toBeHidden();
  await expect(page.locator("#scent-settings")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(settings).toBeFocused();
  await expect(page.locator("#scent-settings")).toBeHidden();
  await page.getByRole("button", { name: "Run trial" }).click();
  await expect(page.getByRole("status")).toHaveText(/Trial 1/);
  await page.getByRole("button", { name: "Methods and credits" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("4,283 choices across 18 recorded sessions");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("button", { name: "Methods and credits" })).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(errors).toEqual([]);
});

test("falls back to a functional 2D arena without WebGL", async ({ baseURL }) => {
  const browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    args: ["--disable-webgl"],
  });
  try {
    const page = await browser.newPage({ baseURL, reducedMotion: "reduce" });
    await page.goto("/training.html");
    await page.getByRole("button", { name: "Train", exact: true }).click();
    await expect(page.locator("#arena")).toHaveAttribute("data-renderer", "2d");
    await expect(page.getByRole("button", { name: "Top view" })).toBeHidden();
    await page.getByRole("button", { name: "Scents", exact: true }).click();
    await page.locator("#enable-a").uncheck();
    await page.locator("#reward-b").selectOption("1");
    await page.getByRole("button", { name: "Close scents" }).click();
    await page.getByRole("button", { name: "Run trial" }).click();
    await expect(page.getByRole("status")).toHaveText("Trial 1 · Scent B · Rewarded.");
  } finally {
    await browser.close();
  }
});
