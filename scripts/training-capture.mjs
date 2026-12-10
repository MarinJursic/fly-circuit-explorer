import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const output = "outputs";
const screenshotDir = "docs/screens";
const activeUrl = pathToFileURL(resolve(output, "Fly-Lab.html")).href;
const archiveUrl = pathToFileURL(resolve(output, "Teach-a-Fly.html")).href;
const recordingFilm = process.argv.includes("--recording-film");
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  args: ["--enable-unsafe-swiftshader"],
});
const ready = async (page, workspace = "habitat") => {
  await page.goto(workspace === "habitat" ? activeUrl : archiveUrl);
  if (workspace === "train") await page.getByRole("button", { name: "Train", exact: true }).click();
  await page.locator(`#arena[data-renderer="webgl"][data-workspace="${workspace === "train" ? "train" : "habitat"}"]`).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
};
const shot = async (page, name, fullPage = false) => {
  await page.screenshot({ path: join(output, name), fullPage, animations: "disabled" });
  await copyFile(join(output, name), join(screenshotDir, name));
};
try {
  await mkdir(screenshotDir, { recursive: true });
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await ready(desktop);
  await shot(desktop, "Habitat-Desktop.png", true);
  await desktop.locator("#habitat-state").filter({ hasText: "Eating fruit" }).waitFor();
  await desktop.mouse.move(0, 0);
  await shot(desktop, "Habitat-Feeding.png", true);
  if (!recordingFilm) {
    await desktop.emulateMedia({ reducedMotion: "reduce" });
    await ready(desktop, "train");
    await shot(desktop, "Training-Desktop.png", true);
    await desktop.locator("#scents-toggle").click();
    await desktop.locator("#reward-a").selectOption("1");
    await desktop.locator("#scents-close").click();
    // Select A and show a rewarded trial without removing the alternate option.
    await desktop.evaluate(() => { Math.random = () => 0.1; });
    await desktop.locator("#next-trial").click();
    await desktop.getByRole("status").filter({ hasText: "Scent A · Rewarded" }).waitFor();
    await desktop.mouse.move(0, 0);
    await shot(desktop, "Training-Activation.png", true);
  }
  await desktop.close();
  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  await ready(mobile);
  await shot(mobile, "Habitat-Mobile.png", true);
  if (!recordingFilm) {
    await ready(mobile, "train");
    await shot(mobile, "Training-Mobile.png", true);
  }
  await mobile.close();

  const habitatFilm = process.argv.includes("--habitat-film");
  if (habitatFilm || recordingFilm || process.argv.includes("--film")) {
    const temp = await mkdtemp(join(tmpdir(), "training-capture-"));
    const ffmpeg = process.env.FFMPEG || "ffmpeg";
    try {
      const viewport = recordingFilm ? { width: 1152, height: 720 } : { width: 1120, height: 460 };
      const page = await browser.newPage({ viewport, recordVideo: { dir: temp, size: viewport } });
      await ready(page, recordingFilm ? "habitat" : habitatFilm ? "archived-habitat" : "train");
      if (!recordingFilm) await page.addStyleTag({ content: `
        html, body, #lab { margin: 0; width: 100%; }
        .lab-header, .dock-zone, .view-button, .follow-button, .wind-badge, .fly-hud, .habitat-tools, .habitat-hint, .scent-marker, .brain-heading, .brain-readouts {
          display: none;
        }
        #scent-settings { visibility: hidden; }
        .workbench { width: 100vw; height: 100vh; min-height: 100vh; grid-template-columns: 2fr 1fr; }
        .scene, .brain-panel { height: 100vh; }
        .brain-panel { display: block; padding: 0; }
        .brain-stage { height: 100vh; }
      ` });
      if (recordingFilm) {
        await page.locator("#fly-hud[data-window]").waitFor();
        await page.evaluate(() => {
          const pointer = document.createElement("div");
          pointer.setAttribute("aria-hidden", "true");
          pointer.style.cssText = "position:fixed;inset:0 auto auto 0;pointer-events:none;z-index:9";
          pointer.innerHTML = '<svg width="20" height="24" viewBox="0 0 20 24"><path d="M2 2l15 13-7 .6 3.8 7.1-3.4 1.6-3.4-7.5L2 21z" fill="#222622" stroke="white" stroke-width="1.5" stroke-linejoin="round"/></svg>';
          document.body.append(pointer);
          pointer.hidden = true;
          window.addEventListener("pointermove", (event) => {
            pointer.hidden = event.clientX === 0 && event.clientY === 0;
            pointer.style.transform = `translate(${event.clientX - 2}px, ${event.clientY - 2}px)`;
          });
        });
        await page.waitForTimeout(1700);
        const marker = await page.locator("#marker-a").boundingBox();
        await page.mouse.move(marker.x + marker.width / 2, marker.y + marker.height / 2);
        await page.mouse.down();
        await page.mouse.move(viewport.width * .35, viewport.height * .58, { steps: 18 });
        await page.mouse.up();
        await page.locator("#trial-status").filter({ hasText: /^Fruit (moved|kept)/ }).waitFor({ timeout: 5000 });
        await page.waitForTimeout(2400);
        await page.getByRole("button", { name: "Wind: West to east", exact: true }).click();
        await page.mouse.move(0, 0);
        await page.waitForTimeout(3600);
      } else if (habitatFilm) {
        await page.locator("#habitat-state").filter({ hasText: "Feeding at fruit" }).waitFor({ state: "attached" });
        await page.waitForTimeout(850);
        await page.locator("#wind-badge").evaluate((node) => node.click());
        await page.waitForTimeout(4000);
      } else {
        await page.waitForTimeout(1250);
        await page.locator("#scents-toggle").evaluate((node) => node.click());
        await page.locator("#move-a").evaluate((node) => node.click());
        await page.locator("#world").click({ position: { x: 243, y: 244 } });
        await page.getByRole("status", { includeHidden: true }).filter({ hasText: "Scent A moved." }).waitFor({ state: "attached" });
        await page.waitForTimeout(550);
        await page.evaluate(() => { Math.random = () => .1; document.getElementById("next-trial").click(); });
        await page.waitForTimeout(2530);
        await page.locator("#scents-toggle").evaluate((node) => node.click());
        await page.locator("#swap").evaluate((node) => node.click());
        await page.locator("#scents-close").evaluate((node) => node.click());
        await page.waitForTimeout(570);
        await page.evaluate(() => {
          let turn = 0;
          Math.random = () => turn++ % 2 === 0 ? .9 : .1;
          document.getElementById("next-trial").click();
        });
        await page.waitForTimeout(2760);
      }
      const video = page.video();
      await page.close();
      const raw = await video.path();
      const name = recordingFilm ? "Fly-Brain-Recording" : habitatFilm ? "Habitat-Showcase" : "Training-Showcase";
      const movie = join(output, name + ".mp4");
      const gif = join(recordingFilm ? "public/media" : "docs/media", name + ".gif");
      const encode = (args) => execFileSync(ffmpeg, ["-y", "-loglevel", "error", ...args], { stdio: "inherit" });
      encode(["-ss", "0.7", "-i", raw, "-an", "-c:v", "libx264", "-crf", "19", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", movie]);
      if (recordingFilm) {
        await mkdir("public/media", { recursive: true });
        await copyFile(movie, join("public/media", name + ".mp4"));
      }
      const gifScale = recordingFilm ? "fps=9,scale=760:-2:flags=lanczos" : "fps=11,scale=810:-2:flags=lanczos";
      encode(["-i", movie, "-filter_complex",
        gifScale + ",split[a][b];[a]palettegen=max_colors=92:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle",
        gif]);
    } finally {
      await rm(temp, { force: true, recursive: true });
    }
  }
} finally {
  await browser.close();
}
