import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";

const read = (name) =>
  JSON.parse(fs.readFileSync("public/data/" + name + ".json", "utf8"));
const c = read("circuit"),
  r = read("results");
async function enter(page) {
  await page.goto("/#circuit");
  await expect(page.locator("#canvas")).toHaveAttribute(
    "data-visible",
    String(c.neurons.length),
  );
}
test("all displayed directions, sorted weights, pair focus and partner navigation", async ({
  page,
}) => {
  await enter(page);
  for (const n of c.neurons) {
    await page.selectOption("#neuron-select", String(n.id));
    for (const dir of ["in", "out"]) {
      await page.locator('[data-dir="' + dir + '"]').click();
      const expected = c.edges
        .filter(([a, b]) => (dir === "in" ? b === n.id : a === n.id))
        .map(([a, b, w]) => [dir === "in" ? a : b, w])
        .sort((a, b) => b[1] - a[1] || a[0] - b[0]);
      const rows = page.locator(".edge-row");
      await expect(rows).toHaveCount(expected.length);
      expect(
        await rows.evaluateAll((items) =>
          items.map((b) => [
            Number(b.dataset.pair),
            Number(b.querySelector(".num").textContent),
          ]),
        ),
      ).toEqual(expected);
      if (expected.length) {
        await rows.first().click();
        await expect(page.locator("#canvas")).toHaveAttribute(
          "data-visible",
          "2",
        );
        await expect(page.locator(".weight strong")).toHaveText(
          String(expected[0][1]),
        );
        const route = page.locator(".pair-path > span");
        const ids =
          dir === "in" ? [expected[0][0], n.id] : [n.id, expected[0][0]];
        for (let i = 0; i < 2; i++)
          await expect(route.nth(i)).toContainText("#" + ids[i]);
        await page.locator("#back-pairs").click();
      }
    }
  }
  await page.locator(".edge-row").first().click();
  const next = (await page.locator(".pair-path>span").last().innerText())
    .split("#")
    .at(-1);
  await page.locator("#inspect-partner").click();
  await expect(page.locator("#neuron-select")).toHaveValue(next);
});
test("2D list, keyboard, camera reset and canvas picking", async ({ page }) => {
  await enter(page);
  await page.locator("#list").focus();
  await page.keyboard.press("Enter");
  const next = c.neurons[1].id;
  await page.locator('[data-body="' + next + '"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#neuron-select")).toHaveValue(String(next));
  await expect(page.locator('[data-body="' + next + '"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator("#spatial").click();
  const canvas = page.locator("#canvas");
  await canvas.focus();
  const before = await canvas.getAttribute("data-camera");
  await page.keyboard.press("ArrowRight");
  await expect(canvas).not.toHaveAttribute("data-camera", before);
  await page.keyboard.press("+");
  await page.keyboard.press("Home");
  await expect(canvas).toHaveAttribute("data-camera", before);
  // Hit a rendered amber stroke while another body is selected through the inspector.
  await page.selectOption("#neuron-select", String(c.anchor));
  const xy = await canvas.evaluate((node) => {
    const pix = node
      .getContext("2d")
      .getImageData(0, 0, node.width, node.height).data;
    const rect = node.getBoundingClientRect();
    for (let y = Math.floor(node.height * 0.2); y < node.height * 0.7; y++) {
      for (let x = Math.floor(node.width * 0.15); x < node.width * 0.8; x++) {
        const i = (y * node.width + x) * 4;
        if (pix[i] > 170 && pix[i] > pix[i + 2] * 1.65 && pix[i + 3] === 255)
          return [
            rect.left + (x * rect.width) / node.width,
            rect.top + (y * rect.height) / node.height,
          ];
      }
    }
  });
  expect(xy).toBeTruthy();
  await page.selectOption("#neuron-select", String(next));
  await page.mouse.click(...xy);
  await expect(page.locator("#neuron-select")).not.toHaveValue(String(next));
});
test("rendered accuracy, all folded scores, false match and modal focus", async ({
  page,
}) => {
  await enter(page);
  const percent = (x) => (x * 100).toFixed(1) + "%";
  await page.locator('nav [data-dialog="experiment"]').click();
  const measured = read("transfer").models;
  for (const [index, method] of [
    "nblast",
    "shapeDegree",
    "primary",
    "degree",
    "fixed",
    "learned",
  ].entries())
    await expect(
      page.locator("#study-page tbody tr").nth(index).locator("td").first(),
    ).toHaveText(percent(measured[method].macro));
  await page.getByRole("button", { name: "MaleCNS pilot" }).click();
  for (const f of r.folds) {
    await page.selectOption("#fold", f.group);
    await expect(page.locator(".dialog-metrics strong")).toHaveText([
      percent(f.shape.macro),
      percent(f.combined.macro),
    ]);
    await expect(page.locator("tbody tr")).toHaveCount(4);
  }
  await expect(page.locator("#dlg-content")).toContainText(
    String(r.falseMatch.id),
  );
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).not.toBeVisible();
  await expect(page.locator('nav [data-dialog="experiment"]')).toBeFocused();
});
test("source attribution and accessible interactive states", async ({
  page,
}) => {
  await enter(page);
  const check = async () =>
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
  await check();
  await page.locator('#workspace [data-dialog="sources"]').click();
  await check();
  await expect(
    page.getByRole("link", { name: /Selected SWC/ }),
  ).toHaveAttribute("href", new RegExp(c.anchor + "\\.swc$"));
  await page.locator("#dismiss").click();
  await page.locator(".edge-row").first().click();
  await check();
  await page.locator('nav [data-dialog="experiment"]').click();
  await check();
});
for (const width of [320, 390, 768, 820, 1024, 1440]) {
  test(
    "layout and primary interaction at " + width + "px",
    async ({ page }) => {
      await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
      await enter(page);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      const canvas = await page.locator("#canvas").boundingBox();
      expect(canvas.width).toBeGreaterThan(240);
      expect(canvas.height).toBeGreaterThan(210);
      await page.locator(".edge-row").first().click();
      await expect(page.locator(".pair-path")).toBeVisible();
      await expect(page.locator("#canvas")).toHaveAttribute(
        "data-visible",
        "2",
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    },
  );
}
test("standalone opens offline with inline fonts, data and evidence", async ({
  page,
  context,
}) => {
  await context.setOffline(true);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(
    pathToFileURL(path.resolve("outputs/Neural-Circuit-Atlas.html")).href,
  );
  await expect(page.locator("#specimens")).toHaveAttribute(
    "data-query",
    read("specimens").cases[0].id,
  );
  await page.locator("#navExplorer").click();
  await expect(page.locator("#canvas")).toHaveAttribute("data-visible", "7");
  await page.locator(".edge-row").first().click();
  await expect(page.locator(".weight strong")).toHaveText("133");
  await page.locator('#workspace [data-dialog="sources"]').click();
  await expect(
    page.getByRole("link", { name: "Source checksums" }),
  ).toHaveAttribute("href", /^blob:/);
  expect(errors).toEqual([]);
});

test("cross-brain evidence, precise root IDs, uncertainty and keyboard access", async ({
  page,
}) => {
  await enter(page);
  const study = read("transfer"),
    diagnostics = read("diagnostics");
  await page.locator('nav [data-dialog="experiment"]').click();
  await expect(page.locator("#study-page")).toContainText(
    study.test + " queries",
  );
  await page.getByRole("button", { name: "Inspect a match" }).click();
  const first = Object.fromEntries(
    study.columns.map((k, i) => [k, study.queries[0][i]]),
  );
  await expect(page.locator("#match-query")).toHaveValue(first.id);
  await expect(page.locator("#match-data")).toContainText(first.alt);
  await page.selectOption("#match-filter", "all");
  await expect(page.locator("#match-query option")).toHaveCount(study.test);
  await page.locator("#match-query").selectOption(study.queries.at(-1)[0]);
  await page.getByRole("button", { name: "Stability", exact: true }).click();
  await expect(page.locator("#study-page")).toContainText(
    String(diagnostics.certificates.certificates[1].pairwiseWrong),
  );
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(page.locator('nav [data-dialog="experiment"]')).toBeFocused();
});

test("gallery displays the exact ranked bodies and offers a text-free camera", async ({
  page,
}) => {
  await page.goto("/");
  const cases = read("specimens").cases;
  for (const c of cases) {
    await expect(page.locator("#query-id")).toHaveText(c.id);
    for (const method of ["nblast", "primary"]) {
      await page.locator('button[data-method="' + method + '"]').click();
      await expect(page.locator("#match-id")).toHaveText(c[method]);
      await expect(page.locator("#match-type")).toHaveText(c[method + "Type"]);
    }
    await page.locator("#case-next").click();
  }
  await expect(page.locator("#query-id")).toHaveText(cases[0].id);
  const queryCanvas = page.locator("#query-drawing");
  const pixelDigest = () =>
    queryCanvas.evaluate((canvas) => canvas.toDataURL());
  await queryCanvas.focus();
  await page.keyboard.press("Home");
  await page.evaluate(() => new Promise(requestAnimationFrame));
  const resting = await pixelDigest();
  await page.keyboard.press("ArrowRight");
  await expect.poll(pixelDigest).not.toBe(resting);
  await page.keyboard.press("Home");
  await expect.poll(pixelDigest).toBe(resting);
  await page.keyboard.press("+");
  await expect.poll(pixelDigest).not.toBe(resting);
  await page.keyboard.press("Home");
  await page.locator("#focus-plates").click();
  await expect(page.locator("figcaption").first()).toBeHidden();
  await expect(page.locator(".folio-head")).toBeHidden();
  await page.keyboard.press("m");
  await expect(page.locator("#specimens")).toHaveAttribute(
    "data-method",
    "nblast",
  );
  await page.keyboard.press("]");
  await expect(page.locator("#specimens")).toHaveAttribute(
    "data-query",
    cases[1].id,
  );
  await page.keyboard.press("Escape");
  await expect(page.locator("#focus-plates")).toBeFocused();
  await page.locator(".credits").click();
  await expect(
    page.getByRole("link", { name: "Selected hemibrain SWC" }),
  ).toHaveAttribute("href", new RegExp(cases[1].nblast + "_swc$"));
});

test("prediction gallery fits mobile and passes accessible names and contrast checks", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("#query-type")).toHaveText("EPG");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    const q = await page.locator("#query-drawing").boundingBox(),
      r = await page.locator("#match-drawing").boundingBox();
    if (width < 640) expect(r.y).toBeGreaterThan(q.y);
    else expect(r.x).toBeGreaterThan(q.x);
  }
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
});
