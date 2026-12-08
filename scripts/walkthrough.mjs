// Film the public controls of the offline explorer. The pointer is visible only in this recording.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, link, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const ffmpeg = process.env.FFMPEG || "ffmpeg";
execFileSync(ffmpeg, ["-version"], { stdio: "ignore" });
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
});
const frames = await mkdtemp(join(tmpdir(), "fly-workflow-"));
const fps = 20;
try {
  const page = await browser.newPage({
    viewport: { width: 960, height: 680 },
    deviceScaleFactor: 1.5,
    reducedMotion: "reduce",
    offline: true,
  });
  await page.goto(
    pathToFileURL(resolve("outputs/Neural-Circuit-Atlas.html")).href,
  );
  await page.locator("#specimens[data-query]").waitFor();
  await page.evaluate(() => document.fonts.ready);
  // Browser screenshots omit the OS pointer. Draw it at the real pointer position, including in the modal.
  await page.evaluate(() => {
    const marker = document.createElement("div");
    marker.setAttribute("aria-hidden", "true");
    marker.style.cssText =
      "position:fixed;inset:0 auto auto 0;width:20px;height:26px;pointer-events:none;z-index:2147483647;filter:drop-shadow(0 1px 1px #0007)";
    marker.innerHTML =
      '<svg width="20" height="26" viewBox="0 0 20 26"><path d="M2 2l15 13-7 .6 3.8 7.1-3.4 1.6-3.4-7.5L2 21z" fill="#222622" stroke="white" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    window.addEventListener(
      "pointermove",
      (e) => {
        const host = document.querySelector("dialog[open]") || document.body;
        if (marker.parentNode !== host) host.appendChild(marker);
        marker.style.transform =
          "translate(" + (e.clientX - 2) + "px," + (e.clientY - 2) + "px)";
      },
      true,
    );
  });
  let frame = 0,
    pointer = { x: 254, y: 358 };
  const path = (index) => join(frames, String(index).padStart(4, "0") + ".png");
  async function capture() {
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const file = path(frame++);
    await page.screenshot({ path: file });
    return file;
  }
  async function hold(count) {
    const file = await capture();
    for (let i = 1; i < count; i++) await link(file, path(frame++));
  }
  async function move(target, count) {
    const start = pointer;
    for (let i = 1; i <= count; i++) {
      const t = (1 - Math.cos((i / count) * Math.PI)) / 2;
      await page.mouse.move(
        start.x + (target.x - start.x) * t,
        start.y + (target.y - start.y) * t,
      );
      await capture();
    }
    pointer = target;
  }
  async function center(locator) {
    const box = await locator.boundingBox();
    assert.ok(box, "Recording target is outside the view");
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }
  await page.mouse.move(pointer.x, pointer.y);
  assert.equal(await page.locator("#query-type").innerText(), "EPG");
  assert.equal(await page.locator("#match-type").innerText(), "EPG");
  await hold(36);
  await page.mouse.down();
  await move({ x: 340, y: 376 }, 34);
  await page.mouse.up();
  const wiring = page.getByRole("button", {
    name: "Shape + wiring",
    exact: true,
  });
  await move(await center(wiring), 20);
  await page.mouse.click(pointer.x, pointer.y);
  assert.equal(await wiring.getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator("#match-type").innerText(), "FC2A");
  await hold(20);
  const label = await center(page.locator("#match-type"));
  await move({ x: label.x + 30, y: label.y + 34 }, 18);
  await hold(36);
  const study = page.getByRole("button", { name: "Study", exact: true });
  await move(await center(study), 18);
  await page.mouse.click(pointer.x, pointer.y);
  await page.locator("dialog[open]").waitFor();
  // Bring the pointer back into the modal's top layer after opening it.
  await page.mouse.move(pointer.x - 1, pointer.y);
  const studyFrame = frame;
  await hold(21);
  for (const [percent, pause] of [
    ["88.6%", 47],
    ["42.5%", 45],
  ]) {
    const cell = page.getByRole("cell", { name: percent, exact: true });
    const box = await cell.boundingBox();
    assert.ok(box && box.y + box.height <= 680);
    await move({ x: box.x + box.width - 49, y: box.y + box.height * 0.65 }, 17);
    await hold(pause);
  }
  assert.equal(frame, 329);
  await mkdir("docs/media", { recursive: true });
  const movie = "docs/media/How-it-works.mp4",
    loop = "docs/media/How-it-works.gif";
  const encode = (args) =>
    execFileSync(ffmpeg, ["-y", "-loglevel", "error", ...args], {
      stdio: "inherit",
    });
  // Magnify the real results table as the pointer reaches it, so it reads at README width.
  const tableZoom =
    "zoompan=z='1+0.42*(1-cos(PI*clip((on-" +
    studyFrame +
    ")/28,0,1)))/2':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)*0.36':d=1:s=1440x1020:fps=" +
    fps;
  encode([
    "-framerate",
    String(fps),
    "-i",
    join(frames, "%04d.png"),
    "-vf",
    tableZoom,
    "-an",
    "-c:v",
    "libx264",
    "-crf",
    "17",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    movie,
  ]);
  encode([
    "-i",
    movie,
    "-filter_complex",
    "fps=10,scale=864:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=bayer:bayer_scale=4",
    "-loop",
    "0",
    loop,
  ]);
  await copyFile(movie, "outputs/How-it-works.mp4");
  await copyFile(loop, "outputs/How-it-works.gif");
  console.log(frame + " frames, " + frame / fps + " s, recorded offline.");
} finally {
  await browser.close();
  await rm(frames, { recursive: true, force: true });
}
