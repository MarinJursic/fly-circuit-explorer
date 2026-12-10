// Bundle the habitat and the historical releases for file:// use.
import fs from "node:fs/promises";
import path from "node:path";

const mark = await fs.readFile("public/mark.svg");
const licenses = await Promise.all(
  ["@fontsource-variable/inter", "@fontsource/ibm-plex-mono"].map((pkg) =>
    fs.readFile("node_modules/" + pkg + "/LICENSE", "utf8")),
);
const threeLicense = await fs.readFile("node_modules/three/LICENSE", "utf8");
const data = {};
for (const name of ["circuit", "results", "sources", "transfer", "diagnostics", "specimens"]) {
  data[name] = JSON.parse(await fs.readFile("public/data/" + name + ".json", "utf8"));
}

async function makeOffline(directory, entry, output, companion, extra = "") {
  const readAsset = (url) => fs.readFile(path.join(directory, url.replace(/^\//, "")));
  let html = await fs.readFile(path.join(directory, entry), "utf8");
  const [script, jsUrl] = html.match(/<script\b[^>]+src="([^"]+)"[^>]*><\/script>/);
  const [style, cssUrl] = html.match(/<link\b[^>]+href="([^"]+\.css)"[^>]*>/);
  const [js, styles] = await Promise.all([readAsset(jsUrl), readAsset(cssUrl)]);
  let css = styles.toString();
  for (const match of [...css.matchAll(/url\((["']?)([^)'"]+)\1\)/g)]) {
    const url = match[2];
    if (url.startsWith("data:")) continue;
    const asset = await readAsset(url);
    const mime = "data:font/" + path.extname(url).slice(1) + ";base64,";
    css = css.replace(match[0], () => "url(" + mime + asset.toString("base64") + ")");
  }
  html = html.replaceAll("/mark.svg", "data:image/svg+xml;base64," + mark.toString("base64"))
    .replaceAll('href="/training.html"', 'href="Teach-a-Fly.html"')
    .replaceAll('href="/"', 'href="' + companion + '"')
    .replace(script, "")
    .replace(style, () => "<style>" + css + "</style>");
  const inline = js.toString().replace(/<\/script/gi, "<\\/script");
  html = html.replace("</body>", () =>
    '<script type="application/json" id="font-licenses">' + JSON.stringify(licenses) +
    '</script>' + extra + '<script type="module">' + inline + "</script></body>");
  await fs.writeFile(path.join("outputs", output), html);
}

await fs.mkdir("outputs", { recursive: true });
const atlasData = '<script>window.atlasBundle=' +
  JSON.stringify(data).replaceAll("<", "\\u003c") + "</script>";
const threeData = '<script type="application/json" id="three-license">' +
  JSON.stringify(threeLicense) + "</script>";
await Promise.all([
  makeOffline("dist", "index.html", "Fly-Lab.html", "Fly-Lab.html", threeData),
  makeOffline("work/archive-dist", "archive/index.html", "Neural-Circuit-Atlas.html", "Neural-Circuit-Atlas.html", atlasData),
  makeOffline("work/archive-dist", "archive/training.html", "Teach-a-Fly.html", "Neural-Circuit-Atlas.html", threeData),
]);
