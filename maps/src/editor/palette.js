// editor/palette.js — the PALETTE of places: drag one onto the map. While it is dragged over the map its footprint
// is drawn at its real size, so how big a village is can be seen before it is dropped.
import { PLACES } from "../core/index.js";
import { h, metres } from "./dom.js";
import { dropPlace, radiusOf } from "./places.js";

export function palette(app, canvas) {
  const at = e => { const r = canvas.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top; return { sx, sy, over: sx >= 0 && sy >= 0 && sx <= r.width && sy <= r.height }; };
  return Object.entries(PLACES).map(([key, p]) => {
    const chip = h("button", { class: "place", title: "Drag onto the map: " + p.word.toLowerCase() + ", " + p.note }, h("strong", {}, p.word), h("small", {}, p.note));
    let from = null;
    const end = () => { from = null; app.ghost = null; chip.classList.remove("on"); app.redraw(); };
    chip.addEventListener("pointerdown", e => { if (e.button !== 0) return; e.preventDefault(); chip.setPointerCapture(e.pointerId); from = { x: e.clientX, y: e.clientY }; chip.classList.add("on"); });
    chip.addEventListener("pointermove", e => { if (!from) return; const p2 = at(e); app.ghost = p2.over ? { key, sx: p2.sx, sy: p2.sy } : null; app.redraw(); });
    chip.addEventListener("pointerup", e => {
      if (!from) return;
      const p2 = at(e), moved = Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4;
      end();
      try {
        if (p2.over) { const [x, y] = app.toWorld(p2.sx, p2.sy); dropPlace(app, key, x, y); }
        else app.status(moved ? "Dropped outside the map: nothing was added." : "Drag it onto the map.");
      } catch (err) { app.fail(err); }
    });
    chip.addEventListener("pointercancel", end);
    return chip;
  });
}

// the footprint under the pointer while a place is dragged
export function drawGhost(app, o) {
  const g = app.ghost;
  if (!g) return;
  const c = o.ctx, p = PLACES[g.key], r = radiusOf(g.key), px = r * app.cam.ppm;
  c.strokeStyle = o.mark; c.lineWidth = 1.5; c.setLineDash([5, 4]);
  c.beginPath(); c.arc(g.sx, g.sy, Math.max(px, 1), 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
  if (px < 6) { c.beginPath(); c.moveTo(g.sx - 10, g.sy); c.lineTo(g.sx - 3, g.sy); c.moveTo(g.sx + 3, g.sy); c.lineTo(g.sx + 10, g.sy); c.moveTo(g.sx, g.sy - 10); c.lineTo(g.sx, g.sy - 3); c.moveTo(g.sx, g.sy + 3); c.lineTo(g.sx, g.sy + 10); c.stroke(); }
  const text = p.word + " · " + metres(r * 2) + " across";
  c.font = "bold 12px Georgia, serif"; c.textBaseline = "middle";
  const w = c.measureText(text).width + 12, x = g.sx + Math.max(px, 10) + 8;
  c.fillStyle = "rgba(255, 255, 255, 0.92)"; c.fillRect(x, g.sy - 10, w, 20);
  c.strokeStyle = o.mark; c.lineWidth = 1; c.strokeRect(x, g.sy - 10, w, 20);
  c.fillStyle = "#2a2219"; c.fillText(text, x + 6, g.sy + 0.5);
}
