import cells from "./brain.json";

function unpack(text, signed) {
  const bytes = Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  return Array.from({ length: bytes.length / 2 }, (_, index) =>
    signed ? view.getInt16(index * 2, true) : view.getUint16(index * 2, true));
}

export function createBrain(canvas) {
  const ctx = canvas.getContext("2d");
  const roles = Object.keys(cells);
  const sources = roles.map((role) => {
    const { xyz, edges, originUm: origin, vertices } = cells[role];
    const raw = unpack(xyz, true);
    const points = Array.from({ length: vertices }, (_, i) =>
      origin.map((center, axis) => center + raw[3 * i + axis] / 100));
    return { points, edges: unpack(edges, false) };
  });
  const all = sources.flatMap(({ points }) => points);
  const center = [0, 1, 2].map((axis) => {
    const values = all.map((point) => point[axis]);
    return (Math.min(...values) + Math.max(...values)) / 2;
  });
  const radius = Math.max(...all.map(([x, y, z]) => Math.hypot(
    x - center[0], y - center[1], z - center[2])));
  for (const body of sources) {
    body.points = body.points.map(([x, y, z]) => [
      (x - center[0]) / radius, (y - center[1]) / radius, (z - center[2]) / radius,
    ]);
  }

  const defaultYaw = -.64;
  const defaultPitch = .34;
  const roll = -.33;
  const sinRoll = Math.sin(roll);
  const cosRoll = Math.cos(roll);
  let yaw = defaultYaw;
  let pitch = defaultPitch;
  let zoom = 1;
  let values = [0, 0, 0];
  let focusRole = null;
  let drag;

  function draw() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h * 0.51;
    const radius = Math.min(w * .37, h * .45);
    ctx.strokeStyle = "rgba(83,91,103,.20)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.07, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    for (const [x, y] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(cx + x * radius * 1.03, cy + y * radius * 1.03);
      ctx.lineTo(cx + x * radius * 1.13, cy + y * radius * 1.13);
    }
    ctx.stroke();

    const sy = Math.sin(yaw);
    const py = Math.cos(yaw);
    const sp = Math.sin(pitch);
    const pp = Math.cos(pitch);
    const scale = radius * 1.3 * zoom;
    const sorted = [0, 1, 2].sort((a, b) =>
      Number(roles[a] === focusRole) - Number(roles[b] === focusRole) || values[a] - values[b]);
    for (const index of sorted) {
      const { points, edges } = sources[index];
      const projected = points.map(([x, y, z]) => {
        const depth = z * py + x * sy;
        const across = x * py - z * sy;
        const down = y * pp - depth * sp;
        return [cx + (across * cosRoll - down * sinRoll) * scale,
          cy + (across * sinRoll + down * cosRoll) * scale];
      });
      const intensity = values[index];
      const tone = ["80,86,95", "92,98,106", "66,72,81"][index];
      ctx.strokeStyle = intensity
        ? `rgba(161, ${Math.round(101 - 10 * intensity)}, 43, ${.69 + .29 * intensity})`
        : `rgba(${tone},.58)`;
      const isFocused = focusRole === roles[index];
      if (focusRole && !isFocused) ctx.strokeStyle = "rgba(84,91,102,.14)";
      ctx.lineWidth = .65 + intensity * .83 + (isFocused ? .35 : 0);
      ctx.lineCap = "round";
      ctx.shadowColor = intensity ? "rgba(198,135,70,.34)" : "transparent";
      ctx.shadowBlur = !focusRole || isFocused ? intensity * 6 : 0;
      ctx.beginPath();
      for (let i = 0; i < edges.length; i += 2) {
        ctx.moveTo(...projected[edges[i]]);
        ctx.lineTo(...projected[edges[i + 1]]);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }

  function reset() {
    yaw = defaultYaw;
    pitch = defaultPitch;
    zoom = 1;
    draw();
  }

  canvas.addEventListener("pointerdown", (event) => {
    drag = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag) return;
    yaw += (event.clientX - drag.x) * .011;
    pitch += (event.clientY - drag.y) * .011;
    drag = { x: event.clientX, y: event.clientY };
    draw();
  });
  for (const type of ["pointerup", "pointercancel"]) {
    canvas.addEventListener(type, () => { drag = null; });
  }
  canvas.addEventListener("keydown", (event) => {
    switch (event.key) {
      case "ArrowLeft": yaw -= .14; break;
      case "ArrowRight": yaw += .14; break;
      case "ArrowUp": pitch -= .14; break;
      case "ArrowDown": pitch += .14; break;
      case "+": case "=": zoom = Math.min(1.65, zoom + .12); break;
      case "-": zoom = Math.max(.54, zoom - .12); break;
      case "Home": reset(); break;
      default: return;
    }
    event.preventDefault();
    draw();
  });
  new ResizeObserver(draw).observe(canvas);
  return {
    reset,
    update(signals, focus) {
      focusRole = focus;
      values = roles.map((role) => signals[role] || 0);
      draw();
    },
  };
}

export function showSources(element) {
  for (const { body, name, source, vertices } of Object.values(cells)) {
    const link = document.createElement("a");
    const item = document.createElement("li");
    link.href = source;
    link.textContent = `${name} · ${body}`;
    item.append(link, ` · ${vertices.toLocaleString("en")} points`);
    element.append(item);
  }
}
