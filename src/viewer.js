// Orthographic projection of SWC centerlines. All scale calculations use release µm.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi));
const basis = [
  [-0.302615, -0.35219, 0.885656],
  [-0.948841, 0.023444, -0.314882],
  [-0.090135, 0.935635, 0.341267],
];
const palette = [
  [
    [83, 92, 92],
    [167, 176, 173],
  ],
  [
    [135, 144, 141],
    [228, 231, 220],
  ],
  [
    [169, 112, 59],
    [255, 206, 125],
  ],
].map(([lo, hi]) =>
  Array.from(
    { length: 32 },
    (_, i) =>
      "rgb(" +
      lo.map((x, j) => Math.round(x + ((hi[j] - x) * i) / 31)).join(",") +
      ")",
  ),
);
const label = (n) =>
  n.type.split("(")[0] + " · " + n.instance.split("_").at(-1);

export class Viewer {
  constructor(canvas, neurons, onSelect) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.neurons = neurons.map((n) => ({
      ...n,
      model: n.xyz.map((p) => basis.map((axis) => dot(axis, p))),
    }));
    this.selected = neurons[0].id;
    this.partner = null;
    this.pickLines = [];
    this.yaw = 0;
    this.pitch = 0;
    this.zoom = 1;
    this.bindInput(onSelect);
    this.resize = new ResizeObserver(() => this.draw());
    this.resize.observe(canvas);
  }
  bindInput(onSelect) {
    const c = this.canvas;
    let drag = null;
    c.addEventListener("pointerdown", (e) => {
      if (drag || e.button !== 0) return;
      c.setPointerCapture(e.pointerId);
      drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        yaw: this.yaw,
        pitch: this.pitch,
        moved: false,
      };
    });
    c.addEventListener("pointermove", (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 3) drag.moved = true;
      if (drag.moved) {
        this.yaw = drag.yaw + dx * 0.009;
        this.pitch = drag.pitch + dy * 0.009;
        this.schedule();
      }
    });
    c.addEventListener("pointerup", (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      if (!drag.moved) {
        const rect = c.getBoundingClientRect();
        const id = this.pick(e.clientX - rect.left, e.clientY - rect.top);
        if (id !== null) onSelect(id);
      }
      drag = null;
    });
    c.addEventListener("pointercancel", () => {
      drag = null;
    });
    c.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.scale(Math.exp(-clamp(e.deltaY, -150, 150) * 0.002));
      },
      { passive: false },
    );
    c.addEventListener("keydown", (e) => {
      const actions = {
        ArrowLeft: () => {
          this.yaw -= 0.12;
        },
        ArrowRight: () => {
          this.yaw += 0.12;
        },
        ArrowUp: () => {
          this.pitch -= 0.12;
        },
        ArrowDown: () => {
          this.pitch += 0.12;
        },
        "+": () => this.scale(1.2),
        "=": () => this.scale(1.2),
        "-": () => this.scale(1 / 1.2),
        Home: () => this.reset(),
      };
      if (actions[e.key]) {
        e.preventDefault();
        actions[e.key]();
        this.schedule();
      }
    });
  }
  pick(x, y) {
    let best = 8 * 8,
      id = null;
    for (const [a, b, body] of this.pickLines) {
      const dx = b[0] - a[0],
        dy = b[1] - a[1];
      const t = clamp(
        ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1),
        0,
        1,
      );
      const d = (x - a[0] - dx * t) ** 2 + (y - a[1] - dy * t) ** 2;
      if (d <= best) {
        best = d;
        id = body;
      }
    }
    return id;
  }
  schedule() {
    if (!this.frame)
      this.frame = requestAnimationFrame(() => {
        this.frame = null;
        this.draw();
      });
  }
  scale(f) {
    this.zoom = clamp(this.zoom * f, 0.55, 4);
    this.schedule();
  }
  reset() {
    this.yaw = 0;
    this.pitch = 0;
    this.zoom = 1;
    this.schedule();
  }
  setSelection(id, partner) {
    this.selected = id;
    this.partner = partner;
    this.schedule();
  }
  rotate(p) {
    const cy = Math.cos(this.yaw),
      sy = Math.sin(this.yaw),
      cp = Math.cos(this.pitch),
      sp = Math.sin(this.pitch);
    const x = cy * p[0] + sy * p[2],
      z = -sy * p[0] + cy * p[2];
    return [x, cp * p[1] - sp * z, sp * p[1] + cp * z];
  }
  draw() {
    const c = this.canvas,
      ctx = this.ctx,
      w = c.clientWidth,
      h = c.clientHeight;
    if (!w || !h || !ctx) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const visible = this.neurons.filter(
      (n) => !this.partner || n.id === this.selected || n.id === this.partner,
    );
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (const n of visible)
      for (const p of n.model)
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], p[k]);
          hi[k] = Math.max(hi[k], p[k]);
        }
    const center = lo.map((v, k) => (v + hi[k]) / 2);
    const scale =
      Math.min(
        (w * (w < 480 ? 0.85 : 0.86)) / (hi[0] - lo[0]),
        (h * (w < 480 ? 0.72 : 0.83)) / (hi[1] - lo[1]),
      ) * this.zoom;
    const edges = [],
      anchors = new Map();
    for (const n of visible) {
      const kind = n.id === this.selected ? 2 : n.id === this.partner ? 1 : 0;
      const pts = n.model.map((p) => {
        const q = this.rotate(p.map((v, k) => v - center[k]));
        return [w * 0.5 + q[0] * scale, h * 0.52 + q[1] * scale, q[2]];
      });
      const root = n.parents.indexOf(-1);
      anchors.set(n.id, pts[root]);
      n.parents.forEach((par, i) => {
        if (par < 0) return;
        const a = pts[par],
          b = pts[i],
          rad = (n.radii[par] + n.radii[i]) * 0.5;
        edges.push({ a, b, kind, id: n.id, z: (a[2] + b[2]) / 2, rad });
      });
    }
    edges.sort((a, b) => a.kind - b.kind || a.z - b.z);
    const zMin = Math.min(...edges.map((e) => e.z)),
      zMax = Math.max(...edges.map((e) => e.z));
    this.pickLines = [];
    ctx.lineCap = "round";
    for (const { a, b, z, rad, kind, id } of edges) {
      const tone = Math.round(6 + (25 * (z - zMin)) / (zMax - zMin || 1));
      ctx.lineWidth = Math.max(kind === 2 ? 0.75 : 0.55, rad * 0.94 * scale);
      ctx.strokeStyle = palette[kind][tone];
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
      this.pickLines.push([a, b, id]);
    }
    const n = visible.find((n) => n.id === this.selected);
    if (this.partner) {
      const other = visible.find((body) => body.id === this.partner);
      this.callout(anchors.get(other.id), label(other), w, h, false);
    }
    this.callout(anchors.get(n.id), label(n), w, h, true);
    this.drawCalibration(w, h, scale);
    c.dataset.camera = [this.yaw, this.pitch, this.zoom]
      .map((x) => x.toFixed(3))
      .join(",");
    c.dataset.visible = String(visible.length);
  }
  callout(point, text, w, h, selected) {
    const [x, y] = point,
      ctx = this.ctx;
    if (x < 4 || y < 5 || x > w - 4 || y > h - 5) return;
    ctx.font = '11px "IBM Plex Mono", monospace';
    const width = ctx.measureText(text).width + 18,
      side = x < w * 0.52 ? -1 : 1;
    const boxX = clamp(x + (side < 0 ? -width - 27 : 27), 10, w - width - 10);
    const boxY = clamp(y + (y < h * 0.45 ? 15 : -37), 35, h - 50);
    const tx = clamp(x, boxX, boxX + width),
      ty = boxY + 11;
    ctx.strokeStyle = selected ? "#bc945f" : "#9aa49c";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo((x + tx) / 2, ty);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.fillStyle = "#171916";
    ctx.fillRect(boxX, boxY, width, 22);
    ctx.strokeStyle = selected ? "#705b3d" : "#63706a";
    ctx.strokeRect(boxX + 0.5, boxY + 0.5, width - 1, 21);
    ctx.fillStyle = selected ? "#f0c283" : "#ced7cb";
    ctx.fillText(text, boxX + 9, boxY + 15);
  }
  drawCalibration(w, h, scale) {
    const ctx = this.ctx,
      x = 37,
      y = h - 33;
    ctx.lineWidth = 1;
    ctx.font = '9px "IBM Plex Mono", monospace';
    for (const [i, name] of ["X", "Y", "Z"].entries()) {
      const q = this.rotate(basis.map((axis) => axis[i]));
      const dx = q[0] * 20,
        dy = q[1] * 20;
      ctx.strokeStyle = "#727b7a";
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.stroke();
      ctx.fillStyle = "#a3aaa6";
      ctx.fillText(name, x + dx * 1.25 - 2, y + dy * 1.25 + 3);
    }
    const um =
      [1, 2, 5, 10, 20, 50, 100].filter((v) => v * scale <= w * 0.14).at(-1) ||
      1;
    const end = w - 20,
      lineY = h - 23,
      start = end - um * scale;
    ctx.strokeStyle = "#939b96";
    ctx.beginPath();
    ctx.moveTo(start, lineY - 4);
    ctx.lineTo(start, lineY);
    ctx.lineTo(end, lineY);
    ctx.lineTo(end, lineY - 4);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillStyle = "#a7aea9";
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.fillText(um + " µm", (start + end) / 2, lineY - 9);
    ctx.textAlign = "left";
  }
}
