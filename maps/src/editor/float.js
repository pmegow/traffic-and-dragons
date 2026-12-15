// editor/float.js — SHARED FLOATING PANEL BEHAVIOR (rows 105, 106):
// Makes a non-blocking floating dialog draggable by its title bar, clamped safely inside the viewport (including on
// window resize), and raised above sibling floating panels on pointerdown or open.

let topZ = 96;

export function bringToFront(dialog) {
  dialog.style.zIndex = String(++topZ);
}

export function makeFloating(dialog, handle) {
  handle.classList.add("float-head");
  let drag = null;

  function clampPos(left, top) {
    const w = dialog.offsetWidth || 420;
    const minLeft = Math.min(8, window.innerWidth - 120);
    const maxLeft = Math.max(minLeft, window.innerWidth - Math.min(w, 140));
    const maxTop = Math.max(44, window.innerHeight - 52);
    return [Math.max(minLeft, Math.min(maxLeft, left)), Math.max(44, Math.min(maxTop, top))];
  }

  dialog.addEventListener("pointerdown", () => bringToFront(dialog));

  handle.addEventListener("pointerdown", e => {
    if (e.button !== 0 || e.target.closest("button, input, select, a")) return;
    bringToFront(dialog);
    const r = dialog.getBoundingClientRect();
    drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
    dialog.style.left = r.left + "px";
    dialog.style.top = r.top + "px";
    dialog.style.right = "auto";
    handle.setPointerCapture(e.pointerId);
    e.preventDefault();
  });

  handle.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    const [x, y] = clampPos(e.clientX - drag.dx, e.clientY - drag.dy);
    dialog.style.left = x + "px";
    dialog.style.top = y + "px";
  });

  const endDrag = e => { if (drag && e.pointerId === drag.id) drag = null; };
  handle.addEventListener("pointerup", endDrag);
  handle.addEventListener("pointercancel", endDrag);

  window.addEventListener("resize", () => {
    if (dialog.hidden || !dialog.style.left) return;
    const [x, y] = clampPos(parseFloat(dialog.style.left) || 16, parseFloat(dialog.style.top) || 52);
    dialog.style.left = x + "px";
    dialog.style.top = y + "px";
  });

  return { raise: () => bringToFront(dialog) };
}
