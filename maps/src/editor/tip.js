// editor/tip.js — THE TIP: a line of words that comes up beside the pointer when it rests on a HANDLE (the owner,
// 2026-12-08: "Hovering over a handle should pop up a tool tip to tell you what the handle is."). What it says is
// core/tip.js's; this is only where it is put: just off the pointer, turned to the other side of it where it would
// run off the stage. It never takes the pointer (pointer-events: none), so it cannot get between it and the map.
import { handleAt, tipOf } from "../core/index.js";

const OFF = 14;   // pixels from the pointer to the tip

// el: the tip's element, inside `stage` (both positioned). → { at(app, ev), hide() }
export function createTip(el, stage) {
  const hide = () => { el.hidden = true; };
  return {
    hide,
    // ev: a pointer on the map { sx, sy, x, y, dragging } — or null (it has left)
    at(app, ev) {
      if (!ev || ev.dragging || !app.store) return hide();
      const o = handleAt(app.sheet, ev.x, ev.y, 3 / app.cam.ppm, { ...app.env, ppm: app.cam.ppm }, { layers: new Set(app.store.doc.layers.map(l => l.id).filter(id => !app.hidden.has(id))), shown: true });
      if (!o) return hide();
      el.textContent = tipOf(app.store.doc, app.env, o);
      el.hidden = false;
      const w = el.offsetWidth, ht = el.offsetHeight, right = ev.sx + OFF + w <= stage.clientWidth, below = ev.sy + OFF + ht <= stage.clientHeight;
      el.style.left = Math.max(0, right ? ev.sx + OFF : ev.sx - OFF - w) + "px";
      el.style.top = Math.max(0, below ? ev.sy + OFF : ev.sy - OFF - ht) + "px";
    }
  };
}
