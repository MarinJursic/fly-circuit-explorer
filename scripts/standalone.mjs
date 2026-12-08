// Bundle the tested distribution for local file:// use, including font licences.
import fs from "node:fs/promises";
import path from "node:path";
const dir = "dist";
let html = await fs.readFile(path.join(dir, "index.html"), "utf8");
const readAsset = (url) => fs.readFile(path.join(dir, url.replace(/^\//, "")));
const script = html.match(/<script\b[^>]+src="([^"]+)"[^>]*><\/script>/)[0];
const style = html.match(/<link\b[^>]+href="([^"]+\.css)"[^>]*>/)[0];
const js = (await readAsset(script.match(/src="([^"]+)"/)[1])).toString();
let css = (await readAsset(style.match(/href="([^"]+)"/)[1])).toString();
for (const m of [...css.matchAll(/url\((["']?)([^)'"]+)\1\)/g)]) {
  const url = m[2];
  if (url.startsWith("data:")) continue;
  const data = await readAsset(url);
  css = css.replace(
    m[0],
    () =>
      "url(data:font/" +
      path.extname(url).slice(1) +
      ";base64," +
      data.toString("base64") +
      ")",
  );
}
const mark = await readAsset("/mark.svg");
html = html.replaceAll(
  "/mark.svg",
  "data:image/svg+xml;base64," + mark.toString("base64"),
);
const data = {};
for (const name of [
  "circuit",
  "results",
  "sources",
  "transfer",
  "diagnostics",
  "specimens",
])
  data[name] = JSON.parse(
    await fs.readFile("public/data/" + name + ".json", "utf8"),
  );
const licenses = [];
for (const pkg of ["@fontsource-variable/inter", "@fontsource/ibm-plex-mono"])
  licenses.push(await fs.readFile("node_modules/" + pkg + "/LICENSE", "utf8"));
html = html
  .replace(script, "")
  .replace(style, () => "<style>" + css + "</style>");
const inline = js.replace(/<\/script/gi, "<\\/script");
html = html.replace(
  "</body>",
  () =>
    '<script type="application/json" id="font-licenses">' +
    JSON.stringify(licenses) +
    "</script><script>window.atlasBundle=" +
    JSON.stringify(data).replaceAll("<", "\\u003c") +
    '</script><script type="module">' +
    inline +
    "</script></body>",
);
await fs.mkdir("outputs", { recursive: true });
await fs.writeFile("outputs/Neural-Circuit-Atlas.html", html);
