const byId = (id) => document.getElementById(id);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

function unpack(encoded, ArrayType) {
  const bytes = Uint8Array.from(atob(encoded), (ch) => ch.charCodeAt(0));
  return new ArrayType(bytes.buffer);
}

// Coordinates and diameters stay in physical units. PCA only sets each camera's initial pose.
function prepare(body) {
  const xyz = unpack(body.xyz, Int16Array);
  const position = new Float32Array(xyz.length);
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < xyz.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const axis = body.viewBasis[k];
      const v =
        (xyz[i] * axis[0] + xyz[i + 1] * axis[1] + xyz[i + 2] * axis[2]) / 100;
      position[i + k] = v;
      low[k] = Math.min(low[k], v);
      high[k] = Math.max(high[k], v);
    }
  }
  let radius = 0;
  for (let i = 0; i < position.length; i += 3) {
    for (let k = 0; k < 3; k++) position[i + k] -= (low[k] + high[k]) / 2;
    radius = Math.max(
      radius,
      Math.hypot(position[i], position[i + 1], position[i + 2]),
    );
  }
  return {
    position,
    radius,
    edges: unpack(body.edges, Uint16Array),
    radii: unpack(body.radii, Uint16Array),
  };
}

function drawBody(canvas, body, radius, camera, amber, focus) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const pixelWidth = Math.round(width * ratio),
    pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const g = canvas.getContext("2d");
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, width, height);
  const compact = matchMedia("(max-width:640px)").matches;
  const scale =
    (Math.min(width * 0.93, height * (focus ? 0.94 : compact ? 0.85 : 0.87)) /
      (2 * radius)) *
    camera.zoom;
  const { yaw, pitch } = camera;
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch);
  const angle = compact ? -0.34 : -0.7;
  const ca = Math.cos(angle),
    sa = Math.sin(angle);
  const positions = body.position,
    projected = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i],
      y = positions[i + 1],
      z = positions[i + 2];
    const u = cy * x + sy * z,
      depth = -sy * x + cy * z,
      v = cp * y - sp * depth;
    projected[i] = width * 0.5 + (u * ca - v * sa) * scale;
    projected[i + 1] =
      height * (focus ? 0.5 : 0.55) + (u * sa + v * ca) * scale;
    projected[i + 2] = sp * y + cp * depth;
  }
  // Draw farther centerlines first. Group by depth and physical radius to keep rotation responsive.
  const paths = Array.from({ length: 32 }, () => new Path2D());
  for (let i = 0; i < body.edges.length; i += 2) {
    const a = body.edges[i],
      b = body.edges[i + 1],
      u = a * 3,
      v = b * 3;
    const depth = clamp(
      Math.floor(4 + (2 * (projected[u + 2] + projected[v + 2])) / radius),
      0,
      7,
    );
    const thickness = clamp(
      Math.floor(((body.radii[a] + body.radii[b]) * scale) / 75),
      0,
      3,
    );
    const path = paths[depth * 4 + thickness];
    path.moveTo(projected[u], projected[u + 1]);
    path.lineTo(projected[v], projected[v + 1]);
  }
  const color = amber ? [153, 77, 24] : [41, 52, 48];
  g.lineCap = "round";
  for (let i = 0; i < paths.length; i++) {
    g.strokeStyle =
      "rgba(" +
      color.join(",") +
      "," +
      (0.57 + Math.floor(i / 4) * 0.058) +
      ")";
    g.lineWidth = 0.78 + (i % 4) * 0.54;
    g.stroke(paths[i]);
  }
}

export function mountSpecimens(gallery, showCircuit) {
  const panel = byId("specimens"),
    workspace = byId("workspace");
  const canvases = [byId("query-drawing"), byId("match-drawing")];
  const bodies = new Map(
    Object.entries(gallery.bodies).map(([id, b]) => [id, prepare(b)]),
  );
  const camera = { yaw: 0, pitch: 0, zoom: 1 };
  let index = 0,
    method = "nblast",
    drag = null,
    frame = 0;
  const current = () => gallery.cases[index];
  const focused = () => document.body.classList.contains("plate-focus");
  function paint() {
    frame = 0;
    if (panel.hidden) return;
    const c = current();
    const radius = Math.max(
      ...[c.id, c.nblast, c.primary].map((id) => bodies.get(id).radius),
    );
    drawBody(canvases[0], bodies.get(c.id), radius, camera, false, focused());
    drawBody(
      canvases[1],
      bodies.get(c[method]),
      radius,
      camera,
      true,
      focused(),
    );
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(paint);
  }
  const observer = new ResizeObserver(schedule);
  canvases.forEach((canvas) => observer.observe(canvas));
  function update() {
    const c = current(),
      prediction = c[method + "Type"];
    panel.dataset.query = c.id;
    panel.dataset.match = c[method];
    panel.dataset.method = method;
    byId("query-type").textContent = c.type;
    byId("match-type").textContent = prediction;
    byId("query-id").textContent = c.id;
    byId("match-id").textContent = c[method];
    byId("case-count").textContent = index + 1 + " / " + gallery.cases.length;
    byId("specimen-status").textContent =
      "Specimen " +
      (index + 1) +
      ". Published type " +
      c.type +
      ". " +
      (method === "nblast" ? "Shape" : "Shape and wiring") +
      " predicts " +
      prediction +
      ".";
    document
      .querySelectorAll("button[data-method]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", b.dataset.method === method),
      );
    schedule();
  }
  function step(delta) {
    index = (index + delta + gallery.cases.length) % gallery.cases.length;
    camera.yaw = camera.pitch = 0;
    camera.zoom = 1;
    update();
  }
  function focusMode(on) {
    document.body.classList.toggle("plate-focus", on);
    byId("exit-focus").hidden = !on;
    (on ? canvases[0] : byId("focus-plates")).focus({ preventScroll: true });
    schedule();
  }
  function navigate() {
    const circuit = location.hash === "#circuit";
    if (focused()) focusMode(false);
    panel.hidden = circuit;
    workspace.hidden = !circuit;
    byId("navExplorer").toggleAttribute("aria-current", circuit);
    byId("navMatches").toggleAttribute("aria-current", !circuit);
    byId(circuit ? "navExplorer" : "navMatches").setAttribute(
      "aria-current",
      "page",
    );
    document.querySelector(".skip").onclick = (e) => {
      e.preventDefault();
      (circuit ? workspace : panel).focus();
    };
    if (circuit) showCircuit();
    else schedule();
  }
  window.addEventListener("hashchange", navigate);
  byId("navMatches").onclick = () => {
    location.hash = "specimens";
  };
  byId("navExplorer").onclick = () => {
    location.hash = "circuit";
  };
  byId("case-prev").onclick = () => step(-1);
  byId("case-next").onclick = () => step(1);
  byId("focus-plates").onclick = () => focusMode(true);
  byId("exit-focus").onclick = () => focusMode(false);
  document.querySelectorAll("button[data-method]").forEach(
    (b) =>
      (b.onclick = () => {
        method = b.dataset.method;
        update();
      }),
  );
  for (const canvas of canvases) {
    canvas.onpointerdown = (e) => {
      if (drag || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        yaw: camera.yaw,
        pitch: camera.pitch,
      };
    };
    canvas.onpointermove = (e) => {
      if (drag?.id !== e.pointerId) return;
      camera.yaw = drag.yaw + (e.clientX - drag.x) * 0.009;
      camera.pitch = drag.pitch + (e.clientY - drag.y) * 0.009;
      schedule();
    };
    canvas.onlostpointercapture = () => {
      drag = null;
    };
    canvas.addEventListener(
      "wheel",
      (e) => {
        if (e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        camera.zoom = clamp(
          camera.zoom * Math.exp(-e.deltaY * 0.002),
          0.5,
          2.5,
        );
        schedule();
      },
      { passive: false },
    );
    canvas.onkeydown = (e) => {
      const delta = {
        ArrowLeft: [-0.12, 0],
        ArrowRight: [0.12, 0],
        ArrowUp: [0, -0.12],
        ArrowDown: [0, 0.12],
      }[e.key];
      if (delta) {
        camera.yaw += delta[0];
        camera.pitch += delta[1];
      } else if (e.key === "Home") {
        camera.yaw = camera.pitch = 0;
        camera.zoom = 1;
      } else if (["+", "=", "-"].includes(e.key))
        camera.zoom = clamp(
          camera.zoom * (e.key === "-" ? 1 / 1.2 : 1.2),
          0.5,
          2.5,
        );
      else return;
      e.preventDefault();
      schedule();
    };
  }
  document.addEventListener("keydown", (e) => {
    if (
      panel.hidden ||
      byId("dialog").open ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.repeat
    )
      return;
    if (!focused() && !canvases.includes(e.target)) return;
    switch (e.key.toLowerCase()) {
      case "escape":
        if (focused()) focusMode(false);
        break;
      case "f":
        focusMode(!focused());
        break;
      case "m":
        method = method === "primary" ? "nblast" : "primary";
        update();
        break;
      case "]":
        step(1);
        break;
      case "[":
        step(-1);
        break;
    }
  });
  navigate();
  update();
}
