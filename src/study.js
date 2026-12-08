const pct = (n) => (100 * n).toFixed(1) + "%";
const node = (id) => document.getElementById(id);
const fmt = (n) => n.toFixed(4);
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const table = (caption, cols, rows) =>
  "<table><caption>" +
  escape(caption) +
  "</caption><thead><tr>" +
  cols.map((c) => '<th scope="col">' + escape(c) + "</th>").join("") +
  "</tr></thead><tbody>" +
  rows
    .map(
      (r) =>
        '<tr><th scope="row">' +
        escape(r[0]) +
        "</th>" +
        r
          .slice(1)
          .map((c) => "<td>" + escape(c) + "</td>")
          .join("") +
        "</tr>",
    )
    .join("") +
  "</tbody></table>";

export function mountStudy(study, extra, pilot, mountPilot) {
  const panel = node("dlg-content");
  const queries = study.queries.map((row) =>
    Object.fromEntries(study.columns.map((k, i) => [k, row[i]])),
  );
  let current = queries.find((q) => q.primaryType !== q.type) || queries[0];
  const pages = {
    overview: "Results",
    match: "Inspect a match",
    stability: "Stability",
    pilot: "MaleCNS pilot",
  };
  panel.innerHTML =
    '<h2 id="dialog-title">Cross-brain retrieval</h2><p class="dlg-lead">Can wiring identify the same published neuron type in another fly?</p>' +
    '<div class="study-nav" role="group" aria-label="Study sections">' +
    Object.entries(pages)
      .map(
        ([v, label]) =>
          '<button type="button" data-study="' +
          v +
          '" aria-pressed="false">' +
          label +
          "</button>",
      )
      .join("") +
    '</div><div id="study-page"></div>';
  function show(key) {
    panel
      .querySelectorAll("[data-study]")
      .forEach((b) => b.setAttribute("aria-pressed", b.dataset.study === key));
    const page = node("study-page");
    if (key === "pilot") {
      page.innerHTML =
        pilot().replace(
          '<h2 id="dialog-title">Neuron-type retrieval</h2>',
          "<h3>Within one male fly</h3>",
        ) +
        "<p>Four counts and strengths alone reached " +
        pct(extra.pilot["counts + total strength only"].macro) +
        " macro top-1 in this pilot.</p>";
      mountPilot();
    } else if (key === "overview") {
      const m = study.models,
        p = study.primaryComparison;
      page.innerHTML =
        '<p class="study-kicker">FlyWire queries → hemibrain gallery</p><p>' +
        study.test +
        " queries searched " +
        study.gallery +
        " reference neurons across " +
        study.types +
        " curated types. " +
        study.development +
        " MaleCNS neurons supplied development data.</p>" +
        table(
          "Held-out FlyWire performance",
          ["Method", "Macro top-1", "Macro top-5"],
          [
            "nblast",
            "shapeDegree",
            "primary",
            "degree",
            "fixed",
            "learned",
          ].map((k) => [
            study.methodNames[k],
            pct(m[k].macro),
            pct(m[k].macro5),
          ]),
        ) +
        "<h3>What changed when wiring was added?</h3><p>Full-skeleton morphology gave the strongest first matches. Adding learned transport to the morphology-and-counts baseline gained " +
        p.gained +
        " matches and lost " +
        p.lost +
        ". The macro change was " +
        (p.macroDelta * 100).toFixed(1) +
        " points. Resampling types gave a 95% range from " +
        (p.typeResampling95[0] * 100).toFixed(1) +
        " to " +
        (p.typeResampling95[1] * 100).toFixed(1) +
        " points.</p>" +
        "<details><summary>Exploratory models and scope</summary><p>A supervised kernel classifier on anonymous graph features reached " +
        pct(extra.kernel.kernel.macro) +
        ". Combining morphology with regional wiring profiles reached " +
        pct(extra.regions.models.shapeRegions.macro) +
        ". These analyses followed the locked comparison.</p><p>Retrieval measures agreement with curated labels. The specimens differ in coverage, reconstruction and synapse detection. Three animals provide limited evidence about other flies.</p></details>";
    } else if (key === "match") {
      page.innerHTML =
        '<label class="filter-label" for="match-filter">Show queries <select id="match-filter"><option value="errors">False matches · combined model</option><option value="all">All FlyWire queries</option></select></label>' +
        '<label class="query-label" for="match-query">FlyWire query neuron</label><select class="query-select" id="match-query"></select><div id="match-data" aria-live="polite"></div>';
      const filter = node("match-filter"),
        select = node("match-query");
      function inspect() {
        const q = queries.find((r) => r.id === select.value);
        if (!q) return;
        current = q;
        node("match-data").innerHTML =
          '<p class="study-kicker">Published type · ' +
          escape(q.type) +
          "</p>" +
          table(
            "First match by model",
            ["Method", "Retrieved type"],
            [
              ["Full-skeleton NBLAST", q.nblastType],
              ["Combined ranking", q.primaryType],
              ["Anonymous transport", q.learnedType],
            ],
          ) +
          table(
            "Nearest transport matches of different types",
            ["Hemibrain body", "Type", "Distance"],
            [
              [q.learned, q.learnedType, fmt(q.distance)],
              [q.alt, q.altType, fmt(q.altDistance)],
            ],
          ) +
          "<p>The learned wiring model " +
          (q.accepted ? "accepted" : "abstained on") +
          " this query at the development threshold. Its distance margin is " +
          fmt(q.altDistance - q.distance) +
          '.</p><div class="source-links"><a href="https://codex.flywire.ai/app/cell_details?data_version=783&amp;root_id=' +
          encodeURIComponent(q.id) +
          '">FlyWire neuron record · sign-in</a></div>';
      }
      function options() {
        const shown =
          filter.value === "all"
            ? queries
            : queries.filter((q) => q.primaryType !== q.type);
        select.replaceChildren(
          ...shown.map((q) => new Option(q.type + " · " + q.id, q.id)),
        );
        if (shown.includes(current)) select.value = current.id;
        inspect();
      }
      filter.onchange = options;
      select.onchange = inspect;
      options();
    } else {
      const region = extra.regions.regionalDeletion;
      page.innerHTML =
        "<h3>How much missing wiring changes a match?</h3><p>A certificate guarantees the same predicted type after deleting up to the stated fraction of input and output weight. Reference neurons and partner descriptions stay fixed.</p>" +
        table(
          "Guaranteed stable queries out of " + study.test,
          [
            "Weight removed",
            "Diameter bound",
            "Pairwise bound",
            "Stable but wrong¹",
          ],
          study.stability.map((s, i) => [
            pct(s.delta),
            s.uniform,
            extra.certificates.certificates[i].pairwise,
            extra.certificates.certificates[i].pairwiseWrong,
          ]),
        ) +
        '<p class="muted">¹ Among the queries certified by the pairwise bound.</p><h3>Removing an anatomical region</h3><p>Removing each query’s busiest named region changed ' +
        region.changed +
        " of " +
        region.defined +
        " defined predictions. Another " +
        region.emptyDirection +
        " queries lost every input or every output.</p>" +
        "<h3>Abstention under transfer</h3><p>The development threshold accepted " +
        study.accepted +
        " of " +
        study.test +
        " queries. " +
        study.acceptedCorrect +
        " accepted predictions matched the published type.</p>";
    }
  }
  panel
    .querySelectorAll("[data-study]")
    .forEach((b) => (b.onclick = () => show(b.dataset.study)));
  show("overview");
}
