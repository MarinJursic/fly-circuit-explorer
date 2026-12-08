import "@fontsource/ibm-plex-mono/latin-400.css";
import "./style.css";
import { mountStudy } from "./study.js";
import { mountSpecimens } from "./specimens.js";
import "./specimens.css";
import { Viewer } from "./viewer.js";
import { icon, hydrateIcons } from "./icons.js";

const $ = (id) => document.getElementById(id);
const pct = (x) => (x * 100).toFixed(1) + "%";
const shortType = (t) => t.split("(")[0];
const column = (n) => n.instance.split("_").at(-1);
const name = (n) => shortType(n.type) + " · " + column(n);
const dot = (c) => '<em class="dot ' + c + '"></em>';
const release = "https://male-cns.janelia.org/download/";
const manifestUrl = window.atlasBundle
  ? URL.createObjectURL(
      new Blob([JSON.stringify(window.atlasBundle.sources, null, 2)], {
        type: "application/json",
      }),
    )
  : import.meta.env.BASE_URL + "data/sources.json";
const swc =
  "https://storage.googleapis.com/flyem-male-cns/v1.0/segmentation/skeletons-malecns/skeletons-swc/";
async function load(file) {
  if (window.atlasBundle) return window.atlasBundle[file];
  const res = await fetch(import.meta.env.BASE_URL + "data/" + file + ".json");
  if (!res.ok) throw new Error("Data request failed");
  return res.json();
}
hydrateIcons();

function specimenSources(gallery) {
  const panel = document.getElementById("specimens");
  const source = (key) => gallery.bodies[panel.dataset[key]].source;
  return (
    '<h2 id="dialog-title">Specimen sources</h2><p>The query is a FlyWire v783 skeleton. The prediction is the exact body retrieved from Janelia’s hemibrain v1.2 gallery. Each drawing uses its own principal axes and shares a scale with the other body. Drag either to rotate the pair.</p><div class="source-links"><a href="' +
    source("query") +
    '">Selected FlyWire skeleton</a><a href="' +
    source("match") +
    '">Selected hemibrain SWC</a></div><p>FlyWire Consortium, Schlegel and colleagues, and Janelia FlyEM. Coordinates converted to micrometres and rendered under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>'
  );
}
async function run() {
  const [data, results, study, extra, gallery] = await Promise.all([
    load("circuit"),
    load("results"),
    load("transfer"),
    load("diagnostics"),
    load("specimens"),
  ]);
  const bodies = new Map(data.neurons.map((n) => [n.id, n]));
  let selected = data.anchor,
    direction = "in",
    partner = null,
    mode = "spatial";
  const viewer = new Viewer($("canvas"), data.neurons, (id) =>
    selectNeuron(id),
  );
  const select = $("neuron-select");
  for (const n of data.neurons) {
    select.add(new Option(name(n) + "  /  " + n.id, n.id));
  }
  $("n-neurons").textContent = String(bodies.size).padStart(2, "0");
  $("n-edges").textContent = data.edges.length;
  const metric = (title, val, cls) =>
    '<div class="metric ' +
    cls +
    '"><span>' +
    title +
    "</span><strong>" +
    pct(val) +
    '</strong><div class="track"><div style="width:' +
    val * 100 +
    '%"></div></div></div>';
  function rows(dir = direction) {
    return data.edges
      .filter(([a, b]) => (dir === "in" ? b === selected : a === selected))
      .map(([a, b, w]) => ({ id: dir === "in" ? a : b, w }))
      .sort((a, b) => b.w - a.w || a.id - b.id);
  }
  function selectNeuron(id) {
    selected = id;
    partner = null;
    if (!rows().length && rows(direction === "in" ? "out" : "in").length)
      direction = direction === "in" ? "out" : "in";
    render();
    $("status").textContent =
      "Selected " + name(bodies.get(id)) + ", body " + id + ".";
  }
  function renderList() {
    $("neuron-list").innerHTML =
      '<div class="list-title eyebrow">Reconstructed neurons</div><div class="list-table" role="group" aria-label="Select a reconstructed neuron">' +
      data.neurons
        .map(
          (n) =>
            '<button data-body="' +
            n.id +
            '" aria-pressed="' +
            (n.id === selected) +
            '"><span>' +
            dot(n.id === selected ? "gold" : "silver") +
            name(n) +
            '</span><span class="mono">#' +
            n.id +
            "</span><span>" +
            n.lineage +
            "</span></button>",
        )
        .join("") +
      "</div>";
  }
  function render() {
    const n = bodies.get(selected);
    select.value = String(selected);
    $("identity").innerHTML =
      "<span>Body <b>" +
      n.id +
      "</b></span><span>Lineage <b>" +
      n.lineage +
      "</b></span><span>Soma <b>" +
      (n.side === "L" ? "Left" : "Right") +
      "</b></span>";
    $("visible-count").textContent = (partner ? 2 : bodies.size) + " skeletons";
    $("legend-context").innerHTML =
      dot("silver") + (partner ? "Connection partner" : "Circuit context");
    $("scene-caption").textContent = partner
      ? "ISOLATED PAIR / SWC"
      : "MALE CNS / SWC";
    const panel = $("connections");
    if (partner) {
      const other = bodies.get(partner),
        edge = rows().find((r) => r.id === partner);
      const pre = direction === "in" ? other : n,
        post = direction === "in" ? n : other;
      panel.innerHTML =
        '<button class="back text-btn" id="back-pairs">' +
        icon("back") +
        'All connections</button><div class="pair"><p class="eyebrow">Directed connection</p>' +
        '<div class="pair-path"><span><small>Presynaptic</small>' +
        name(pre) +
        "<small>#" +
        pre.id +
        "</small></span>" +
        icon("arrow") +
        "<span><small>Postsynaptic</small>" +
        name(post) +
        "<small>#" +
        post.id +
        "</small></span></div>" +
        '<div class="weight"><strong>' +
        edge.w +
        "</strong> synaptic contacts</div><p>Published body-pair weight at confidence cutoff 0.5. The reconstruction shows the two centerlines.</p>" +
        '<button class="action" id="inspect-partner">Inspect partner ' +
        icon("arrow") +
        "</button></div>";
      $("back-pairs").onclick = () => {
        partner = null;
        render();
        panel.querySelector("[data-pair]")?.focus();
      };
      $("inspect-partner").onclick = () => {
        selectNeuron(partner);
        select.focus();
      };
    } else {
      const items = rows();
      const directionBtn = (dir, text, ico) =>
        '<button data-dir="' +
        dir +
        '" aria-pressed="' +
        (direction === dir) +
        '">' +
        icon(ico) +
        text +
        " <span>" +
        rows(dir).length +
        "</span></button>";
      panel.innerHTML =
        '<div class="dir-group" aria-label="Connection direction">' +
        directionBtn("in", "Upstream", "incoming") +
        directionBtn("out", "Downstream", "outgoing") +
        "</div>" +
        '<div class="colheads"><span>Partner neuron</span><span>Synapses</span></div><div class="pair-rows">' +
        (items.length
          ? items
              .map(
                (r) =>
                  '<button class="edge-row" data-pair="' +
                  r.id +
                  '"><span class="edge-name">' +
                  name(bodies.get(r.id)) +
                  "<small>#" +
                  r.id +
                  '</small></span><span class="microbar"><b style="width:' +
                  (r.w / items[0].w) * 100 +
                  '%"></b></span><span class="num">' +
                  r.w +
                  "</span>" +
                  icon("chev") +
                  '<span class="sr">synapses. Inspect ' +
                  (direction === "in" ? "upstream" : "downstream") +
                  " connection.</span></button>",
              )
              .join("")
          : "<p>No connections meet the threshold in this view.</p>") +
        '</div><div class="threshold">Displayed pairs · ≥ ' +
        data.threshold +
        " synapses</div>";
    }
    viewer.setSelection(selected, partner);
    renderList();
  }
  function view(next) {
    mode = next;
    $("stage").hidden = mode !== "spatial";
    $("neuron-list").hidden = mode === "spatial";
    $("spatial").setAttribute("aria-pressed", mode === "spatial");
    $("list").setAttribute("aria-pressed", mode === "list");
    if (mode === "spatial") viewer.schedule();
  }
  select.onchange = () => selectNeuron(Number(select.value));
  $("connections").addEventListener("click", (e) => {
    const dir = e.target.closest("[data-dir]"),
      edge = e.target.closest("[data-pair]");
    if (dir) {
      direction = dir.dataset.dir;
      render();
      $("connections")
        .querySelector('[data-dir="' + direction + '"]')
        .focus();
    }
    if (edge) {
      partner = Number(edge.dataset.pair);
      view("spatial");
      render();
      $("back-pairs").focus();
      $("status").textContent =
        "Isolated a directed pair. " +
        $("connections").querySelector(".weight").textContent;
    }
  });
  $("neuron-list").addEventListener("click", (e) => {
    const b = e.target.closest("[data-body]");
    if (b) {
      selectNeuron(Number(b.dataset.body));
      $("neuron-list")
        .querySelector('[data-body="' + selected + '"]')
        .focus();
    }
  });
  $("spatial").onclick = () => view("spatial");
  $("list").onclick = () => {
    partner = null;
    render();
    view("list");
  };
  $("zoom-in").onclick = () => viewer.scale(1.2);
  $("zoom-out").onclick = () => viewer.scale(1 / 1.2);
  $("reset-camera").onclick = () => viewer.reset();
  mountSpecimens(gallery, () => viewer.schedule());
  const dialog = $("dialog");
  $("dismiss").onclick = () => dialog.close();
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) {
      const b = dialog.getBoundingClientRect();
      if (
        e.clientX < b.left ||
        e.clientX > b.right ||
        e.clientY < b.top ||
        e.clientY > b.bottom
      )
        dialog.close();
    }
  });
  function experiment() {
    const f = results.falseMatch,
      m = results.falseModel;
    return (
      '<h2 id="dialog-title">Neuron-type retrieval</h2><p class="dlg-lead">Does adding a neuron’s connection pattern help recover its published type from a different developmental lineage?</p>' +
      '<label class="filter-label">Evaluation group <select id="fold"><option value="">All held-out neurons</option>' +
      results.folds.map((f) => "<option>" + f.group + "</option>").join("") +
      '</select></label><div id="fold-data"></div>' +
      "<h3>A false match</h3><p>Using " +
      (m === "shape" ? "shape and location" : "the combined distance") +
      ", body <b>" +
      f.id +
      "</b> (" +
      f.expected +
      ", " +
      f.lineage +
      ") retrieved <b>" +
      f[m].id +
      "</b> (" +
      f[m].type +
      "). " +
      (m === "shape"
        ? "With connectivity, its nearest match was " +
          f.combined.id +
          " (" +
          f.combined.type +
          ")."
        : "") +
      "</p>" +
      "<h3>Method &amp; scope</h3><p>Each query retrieves one reference neuron. Each of four folds holds out an entire DM lineage, including its left and right neurons. All four published types occur on both sides of every split.</p>" +
      "<p>The baseline uses cable centroid, extent, principal spreads and total length. The combined model gives equal weight to morphology distance and cosine distance between directed external-partner profiles. Each profile uses log-weighted body pairs with ≥10 contacts. Scaling and partner vocabulary are fitted on reference neurons only.</p>" +
      "<p>Type labels score the matches. This experiment measures similarity within one adult male fly and shares external partners across folds. Behavioral function and transfer to other specimens require independent evidence.</p>"
    );
  }
  function foldData() {
    const fold = results.folds.find((f) => f.group === $("fold").value);
    const v = fold || results;
    $("fold-data").innerHTML =
      '<div class="dialog-metrics">' +
      metric("Shape + location", v.shape.macro, "base") +
      metric("With connectivity", v.combined.macro, "combined") +
      "</div>" +
      '<p class="muted">Macro top-1 accuracy · ' +
      (fold
        ? fold.test + " query neurons / " + fold.train + " reference neurons"
        : results.n + " queries pooled across four held-out folds") +
      "</p>" +
      "<table><caption>Correct top-1 matches by published type</caption><thead><tr><th>Type</th><th>Shape + location</th><th>With connectivity</th></tr></thead><tbody>" +
      Object.keys(v.shape.perType)
        .map(
          (t) =>
            "<tr><th>" +
            t +
            "</th><td>" +
            v.shape.perType[t].hits +
            " / " +
            v.shape.perType[t].n +
            "</td><td>" +
            v.combined.perType[t].hits +
            " / " +
            v.combined.perType[t].n +
            "</td></tr>",
        )
        .join("") +
      "</tbody></table>";
  }
  function sources() {
    return (
      '<h2 id="dialog-title">Data &amp; attribution</h2><p class="dlg-lead">MaleCNS v1.0 · Adult male <i>Drosophila melanogaster</i></p>' +
      '<h3>Reconstruction &amp; connectivity</h3><p>FlyEM at HHMI Janelia, the University of Cambridge, the MRC Laboratory of Molecular Biology and Google Research released the MaleCNS data under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. This atlas converts original SWC coordinates and radii to micrometres, extracts directed weights and evaluates derived features.</p>' +
      "<p>" +
      bodies.size +
      " neurons and " +
      data.edges.length +
      " directed pairs are on display. The selected EPG and its strongest available compass partners define the view. Each weight counts contacts between whole bodies in the minconf-0.5 release table. Exact contact sites are outside this viewer.</p>" +
      '<div class="source-links"><a href="' +
      release +
      '">Janelia release files ' +
      icon("external") +
      '</a><a href="' +
      swc +
      selected +
      '.swc">Selected SWC · ' +
      selected +
      " " +
      icon("external") +
      '</a><a href="https://male-cns.janelia.org/media/">MaleCNS gallery ' +
      icon("external") +
      '</a><a href="https://elifesciences.org/articles/66039">Compass-circuit anatomy · Hulse et al. ' +
      icon("external") +
      '</a><a href="' +
      manifestUrl +
      '">Source checksums ' +
      icon("external") +
      "</a></div>"
    );
  }
  document.querySelectorAll("[data-dialog]").forEach(
    (b) =>
      (b.onclick = () => {
        const exp = b.dataset.dialog === "experiment";
        $("dlg-category").textContent = exp
          ? "Retrieval experiment"
          : "Dataset";
        if (exp)
          mountStudy(study, extra, experiment, () => {
            foldData();
            $("fold").onchange = foldData;
          });
        else {
          $("dlg-content").innerHTML =
            (document.getElementById("specimens").hidden
              ? sources()
              : specimenSources(gallery)) +
            '<h3>Cross-brain benchmark</h3><p>FlyWire Consortium and Schlegel et al. supplied the connectivity, curated annotations and NBLAST scores. The reference wiring comes from Janelia FlyEM.</p><div class="source-links"><a href="https://zenodo.org/records/10676866">FlyWire connectivity</a><a href="https://zenodo.org/records/10877326">Published NBLAST scores</a><a href="https://www.janelia.org/project-team/flyem/hemibrain">Hemibrain release</a><a href="https://github.com/flyconnectome/flywire_annotations/releases/tag/v2.1.0">Annotation revision</a></div>';
        }
        dialog.showModal();
        dialog.scrollTop = 0;
        $("dismiss").focus({ preventScroll: true });
      }),
  );
  render();
}
run().catch((error) => {
  $("status").className = "load-error";
  $("status").textContent =
    "The atlas data could not be loaded. Reload the page to try again.";
  $("specimen-status").className = "load-error";
  $("specimen-status").textContent =
    "The neuron data could not be loaded. Reload to try again.";
  console.error(error);
});
