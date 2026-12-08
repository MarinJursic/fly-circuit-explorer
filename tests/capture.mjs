import { chromium } from "playwright";
import fs from "node:fs/promises";
import { pathToFileURL } from "node:url";
import path from "node:path";

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
});
const output = "outputs";
await fs.mkdir(output, { recursive: true });
await fs.mkdir("docs/screens", { recursive: true });
const url = pathToFileURL(
  path.resolve(output, "Neural-Circuit-Atlas.html"),
).href;
const open = async (options) => {
  const page = await browser.newPage({
    ...options,
    reducedMotion: "reduce",
    deviceScaleFactor: 2,
  });
  await page.goto(url);
  await page.locator("#specimens[data-query]").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  return page;
};
const capture = async (page, name, fullPage = false) => {
  const file = output + "/" + name + ".png";
  await page.screenshot({ path: file, fullPage, animations: "disabled" });
  await fs.copyFile(file, "docs/screens/" + name + ".png");
};
try {
  const desktop = await open({ viewport: { width: 1440, height: 900 } });
  await capture(desktop, "Desktop");
  await desktop.locator('button[data-method="primary"]').click();
  await capture(desktop, "Prediction");
  await desktop.locator("#navExplorer").click();
  await desktop.locator(".edge-row").first().click();
  await desktop.locator('canvas[data-visible="2"]').waitFor();
  await desktop.locator("#canvas").press("ArrowRight");
  await desktop.locator("#canvas").press("ArrowRight");
  await desktop.locator("#canvas").evaluate((canvas) => canvas.blur());
  await desktop.mouse.move(0, 0);
  await desktop.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  await capture(desktop, "Directed-connection");
  await desktop.locator('nav [data-dialog="experiment"]').click();
  await desktop.getByRole("button", { name: "Inspect a match" }).click();
  await desktop.mouse.move(0, 0);
  await capture(desktop, "Cross-brain-match");
  const mobile = await open({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await capture(mobile, "Mobile", true);
} finally {
  await browser.close();
}
