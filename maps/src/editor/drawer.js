// editor/drawer.js — RESIZABLE SIDE DRAWERS WITH PULL HANDLES (row 70, after TnD's mobile.css / ui-mobile.js):
// Drag the pull handle to resize smoothly (snapping shut below snapClose); click/tap without dragging (or press
// Enter/Space on the handle) to toggle open or closed. Width & open state persist in `prefs`.

export const DRAWER_DEFAULTS = { min: 170, max: 460, snapClose: 72 };

// Pure width resolver (testable in Node without DOM):
//   raw: candidate width in px during drag or toggle
//   opts: { min, max, snapClose, dragging }
export function clampDrawer(raw, { min = DRAWER_DEFAULTS.min, max = DRAWER_DEFAULTS.max, snapClose = DRAWER_DEFAULTS.snapClose, dragging = false } = {}) {
  const hi = Math.max(min, max);
  if (raw <= 0) return 0;
  if (dragging) return raw < snapClose ? 0 : Math.min(hi, Math.round(raw));
  return Math.max(min, Math.min(hi, Math.round(raw)));
}

// Mount a resizable drawer on `pane` controlled by pull handle button `grab`.
//   side: "left" (dragging right widens) or "right" (dragging left widens)
export function wireDrawer({ pane, grab, side, defaultWidth, prefs, key, startClosed = false }) {
  const openKey = key + "Open", widthKey = key + "Width";
  let lastOpen = clampDrawer(Number(prefs.get(widthKey, defaultWidth)) || defaultWidth);
  let width = prefs.get(openKey, !startClosed) === true ? lastOpen : 0;

  const maxNow = () => Math.max(DRAWER_DEFAULTS.min, Math.min(DRAWER_DEFAULTS.max, Math.round(window.innerWidth * 0.48)));

  function apply(next, { save = true, dragging = false } = {}) {
    width = clampDrawer(next, { max: maxNow(), dragging });
    if (width > 0) lastOpen = Math.max(DRAWER_DEFAULTS.min, width);
    pane.style.setProperty("--drawer-w", width + "px");
    pane.classList.toggle("closed", width === 0);
    grab.setAttribute("aria-valuenow", String(width));
    grab.setAttribute("aria-valuemax", String(maxNow()));
    grab.setAttribute("aria-expanded", width > 0 ? "true" : "false");
    if (save) {
      prefs.set(openKey, width > 0);
      if (width > 0) prefs.set(widthKey, lastOpen);
    }
  }

  function toggle() {
    apply(width > 0 ? 0 : lastOpen);
  }

  let drag = null;
  const sign = side === "left" ? 1 : -1;

  grab.addEventListener("pointerdown", e => {
    if (e.isPrimary === false || e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, start: width, moved: false };
    grab.setPointerCapture(e.pointerId);
    grab.classList.add("dragging");
    e.preventDefault();
  });
  grab.addEventListener("pointermove", e => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = (e.clientX - drag.x) * sign, dy = Math.abs(e.clientY - drag.y);
    if (!drag.moved && (Math.abs(dx) > 6 || dy > 6)) drag.moved = true;
    if (drag.moved) apply(drag.start + dx, { save: false, dragging: true });
  });
  function endDrag(e, cancelled) {
    if (!drag || drag.id !== e.pointerId) return;
    const wasMoved = drag.moved;
    drag = null;
    grab.classList.remove("dragging");
    if (grab.hasPointerCapture(e.pointerId)) grab.releasePointerCapture(e.pointerId);
    if (cancelled) return;
    if (!wasMoved) toggle();
    else apply(width < DRAWER_DEFAULTS.snapClose ? 0 : Math.max(DRAWER_DEFAULTS.min, width), { save: true });
  }
  grab.addEventListener("pointerup", e => endDrag(e, false));
  grab.addEventListener("pointercancel", e => endDrag(e, true));
  grab.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const step = (e.key === "ArrowRight" ? 20 : -20) * sign;
      apply((width || 0) + step, { dragging: true });
    } else if (e.key === "Home") { e.preventDefault(); apply(0); }
    else if (e.key === "End") { e.preventDefault(); apply(defaultWidth); }
  });

  apply(width, { save: false });
  return { toggle, open: () => apply(lastOpen), close: () => apply(0), get width() { return width; } };
}
