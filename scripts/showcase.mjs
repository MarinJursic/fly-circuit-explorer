// Record the shipped offline app. FFMPEG may point to a local FFmpeg binary.
import { chromium } from "playwright";
import { mkdir, mkdtemp, copyFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const ffmpeg = process.env.FFMPEG || "ffmpeg";
execFileSync(ffmpeg, ["-version"], { stdio: "ignore" });
const frames = await mkdtemp(join(tmpdir(), "fly-neuron-frames-"));
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
});
const movie = "docs/media/Neuron-matches.mp4",
  loop = "docs/media/Neuron-matches.gif";
const run = (args) =>
  execFileSync(ffmpeg, ["-y", "-loglevel", "error", ...args], {
    stdio: "inherit",
  });
try {
  const page = await browser.newPage({
    viewport: { width: 1288, height: 840 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
  });
  await page.goto(
    pathToFileURL(resolve("outputs/Neural-Circuit-Atlas.html")).href,
  );
  await page.locator("#specimens[data-query]").waitFor();
  await page.locator("#focus-plates").click();
  const framesPerShot = [72, 66, 78],
    switches = [null, "m", "]"];
  let frame = 0;
  for (let shot = 0; shot < framesPerShot.length; shot++) {
    if (switches[shot]) await page.keyboard.press(switches[shot]);
    if (shot === 2) await page.keyboard.press("m");
    const startX = shot === 1 ? 912 : 282;
    await page.mouse.move(startX, 360);
    await page.mouse.down();
    for (let i = 0; i < framesPerShot[shot]; i++) {
      const t = i / (framesPerShot[shot] - 1),
        ease = 0.5 - 0.5 * Math.cos(t * Math.PI);
      const dx = shot === 1 ? -103 : shot === 2 ? 152 : 96;
      await page.mouse.move(
        startX + dx * ease,
        360 + (shot === 2 ? -28 : 19) * ease,
      );
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
      // Crop only the specimen field, inside the actual focus-mode viewport.
      await page.screenshot({
        path: join(frames, String(frame++).padStart(4, "0") + ".png"),
        clip: { x: 4, y: 42, width: 1280, height: 720 },
      });
    }
    await page.mouse.up();
  }
  await mkdir("docs/media", { recursive: true });
  run([
    "-framerate",
    "24",
    "-i",
    join(frames, "%04d.png"),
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
  const filter =
    "fps=12,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4";
  run(["-i", movie, "-filter_complex", filter, "-loop", "0", loop]);
  await copyFile(movie, "outputs/Neuron-matches.mp4");
  await copyFile(loop, "outputs/Neuron-matches.gif");
} finally {
  await browser.close();
  await rm(frames, { recursive: true, force: true });
}
