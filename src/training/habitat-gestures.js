const threshold = 6;

// Empty-canvas drags and pinches stay with OrbitControls.
export function bindHabitatGestures(canvas, markers, { direct, groundAt, objectAt }) {
  let gesture;
  let suppressClick;

  function begin(event, markerIndex) {
    if (!direct.enabled()) return;
    if (gesture && gesture.id !== event.pointerId) {
      if (gesture.index === null) gesture = null;
      else event.stopImmediatePropagation();
      return;
    }
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick = null;
    const index = markerIndex ?? objectAt(event.clientX, event.clientY);
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, index, markerIndex };
    if (index === null) return;
    const origin = groundAt(event.clientX, event.clientY);
    const bait = direct.position(index);
    if (!origin || !bait) return;
    gesture.offset = [bait[0] - origin[0], bait[1] - origin[1]];
    event.stopImmediatePropagation();
    direct.hover(index);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event) {
    if (gesture?.id !== event.pointerId) {
      if (!gesture && direct.enabled() && event.pointerType === "mouse") {
        direct.hover(event.currentTarget === canvas ? objectAt(event.clientX, event.clientY) : markers.indexOf(event.currentTarget));
      }
      return;
    }
    if (!gesture.dragging && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) <= threshold) return;
    if (!gesture.dragging && gesture.offset) direct.grab(true, gesture.index);
    gesture.dragging = true;
    if (!gesture.offset || !direct.enabled()) return;
    const point = groundAt(event.clientX, event.clientY);
    if (!point) return;
    const [dx, dz] = gesture.offset;
    gesture.valid = direct.move(gesture.index, [point[0] + dx, point[1] + dz]);
    gesture.moved ||= gesture.valid;
  }

  function end(event, cancelled = false) {
    if (gesture?.id !== event.pointerId) return;
    const current = gesture;
    gesture = null;
    if (current.dragging && current.offset) {
      direct.grab(false, current.index);
      if (event.pointerType !== "mouse" || cancelled) direct.hover(null);
      suppressClick = current.markerIndex;
      if (!cancelled) direct.drop(current.index, current.moved, current.valid);
      return;
    }
    if (cancelled || current.dragging || !direct.enabled()) return;
    if (current.index !== null) {
      if (current.markerIndex === null) markers[current.index]?.click();
      return;
    }
    const point = groundAt(event.clientX, event.clientY);
    if (point) direct.tap(point);
  }

  for (const [i, element] of [canvas, ...markers].entries()) {
    element.addEventListener("pointerdown", (event) => begin(event, i ? i - 1 : null), { capture: true });
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerleave", () => { if (!gesture) direct.hover(null); });
    element.addEventListener("pointerup", (event) => end(event));
    for (const type of ["pointercancel", "lostpointercapture"]) {
      element.addEventListener(type, (event) => end(event, true));
    }
    if (i) element.addEventListener("click", (event) => {
      if (event.detail === 0 || suppressClick !== i - 1) return;
      suppressClick = null;
      event.stopImmediatePropagation();
      event.preventDefault();
    }, { capture: true });
  }
}
