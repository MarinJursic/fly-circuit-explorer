export function installControlTooltips(bubble) {
  let hover = null;
  let focus = null;
  let current = null;
  let timer;
  const open = () => bubble.matches(":popover-open");
  const controls = [...document.querySelectorAll("[data-tooltip]")];

  function close() {
    clearTimeout(timer);
    current = null;
    if (open()) bubble.hidePopover();
  }

  function place() {
    const target = current?.getBoundingClientRect();
    if (!target?.width || !target.height) {
      close();
      return;
    }
    const half = bubble.offsetWidth / 2;
    const inset = 8;
    const gap = 5;
    const above = target.bottom > window.innerHeight * .58;
    const top = above ? target.top - bubble.offsetHeight - gap : target.bottom + gap;
    const center = Math.max(inset + half, Math.min(window.innerWidth - inset - half, target.left + target.width / 2));
    bubble.style.left = `${center - half}px`;
    bubble.style.top = `${Math.max(inset, Math.min(top, window.innerHeight - bubble.offsetHeight - inset))}px`;
  }

  function show(control) {
    const label = control.dataset.tooltip || control.getAttribute("aria-label")
      || control.querySelector("[aria-label]")?.getAttribute("aria-label");
    if (!label || !control.getClientRects().length || control.matches(":disabled")) {
      close();
      return;
    }
    current = control;
    bubble.textContent = label;
    if (!open()) bubble.showPopover();
    place();
  }

  function select(delay) {
    clearTimeout(timer);
    const target = hover ?? focus;
    timer = setTimeout(() => {
      if (target) show(target);
      else close();
    }, delay);
  }

  for (const control of controls) {
    control.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "touch") return;
      hover = control;
      select(current === control ? 0 : 240);
    });
    control.addEventListener("pointerleave", (event) => {
      if (event.relatedTarget === bubble) return;
      if (hover === control) hover = null;
      select(140);
    });
    control.addEventListener("focusin", (event) => {
      if (!event.target.matches(":focus-visible")) return;
      focus = control;
      select(150);
    });
    control.addEventListener("focusout", () => {
      if (focus === control) focus = null;
      select(80);
    });
  }

  bubble.addEventListener("pointerenter", () => {
    clearTimeout(timer);
    hover = current;
  });
  bubble.addEventListener("pointerleave", (event) => {
    if (current?.contains(event.relatedTarget)) return;
    hover = null;
    select(140);
  });
  document.addEventListener("pointerdown", (event) => {
    if (event.target === bubble) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    hover = null;
    focus = null;
    close();
  }, true);
  document.addEventListener("keydown", (event) => {
    if (!current) return;
    const dismiss = event.key === "Escape";
    if (!dismiss && event.key !== "Enter" && event.key !== " ") return;
    hover = null;
    focus = null;
    close();
    if (!dismiss) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  document.addEventListener("toggle", (event) => {
    if (event.target !== bubble && current) place();
  }, true);
  window.addEventListener("resize", () => { if (current) place(); });
  window.addEventListener("scroll", () => { if (current) place(); }, true);
}
