// editor/tools/brush.js — the ICON BRUSH: click to drop an icon, drag to drop a run of them.
import { h, row, metres } from "../dom.js";
import { drawIcon } from "../../view/painter.js";
import { label } from "../names.js";
import { iconGrid } from "../icongrid.js";
import { roomAt, geom, ICON_PINS } from "../../core/index.js";

const NOTCH = 5;    // degrees one notch of the wheel turns the icon, with Shift
let run = null;   // { sx, sy, group, ids: what it has dropped } while the button is down

// the size a stamp is dropped at, in metres: an entrance pin's real size (always real metres so it works at every
// zoom), else the icon's real size if asked for and it has one, else the brush's size on screen turned into metres
function sizeOf(app) {
  const icon = app.env.icons.get(app.opts.icon);
  const ip = ICON_PINS[icon.id];
  if (ip) return ip.size;
  return app.opts.trueSize && icon.trueSize ? icon.trueSize : app.opts.brushPx / app.cam.ppm;
}
function screenPxOf(app) {
  const ip = ICON_PINS[app.opts.icon];
  return Math.max(sizeOf(app) * app.cam.ppm, ip ? ip.px : 0);
}
function drop(app, ev) {
  const icon = app.env.icons.get(app.opts.icon);
  const room = roomAt(app.sheet, ev.x, ev.y);   // dropped in a room, it is part of that room: it goes where the room goes
  run.ids.push(...app.store.apply({ op: "add", object: { type: "stamp", ...(room ? { parent: room } : {}), geometry: { x: ev.x, y: ev.y }, props: { icon: icon.id, variant: Math.floor(Math.random() * icon.variants.length), size: sizeOf(app), ...(app.opts.brushTurn ? { turn: app.opts.brushTurn } : {}) } } }, { group: run.group }));
  run.sx = ev.sx; run.sy = ev.sy;
}

export const brush = {
  id: "brush", name: "Brush", hotkey: "b",
  hint: "Pick an icon, then click to drop one or drag to drop a run of them. An icon is dropped at the size you see it and keeps that size on the map. Hold Shift and roll the mouse wheel to turn it before it is dropped. Dropped in a room, it is part of that room: it moves and is removed with it.",
  down(app, ev) { run = { group: {}, ids: [] }; drop(app, ev); },
  move(app, ev) { if (run && ev.dragging && Math.hypot(ev.sx - run.sx, ev.sy - run.sy) >= screenPxOf(app) * 0.8) drop(app, ev); },
  // ONE icon set down by a click is a thing placed: it is given its name label, as every thing made is. A drag is a
  // run of trees: they are not (one is given its label when it is named).
  up(app) { const r = run; run = null; if (r && r.ids.length === 1 && app.store.doc.objects[r.ids[0]]) label(app, r.ids[0], r.group); },
  // SHIFT AND THE WHEEL turn the icon that will be dropped (the owner, 2026-12-09), a notch a step; without Shift the
  // wheel is the zoom's (false: not taken). ev.delta: the wheel's, above zero toward the user — clockwise.
  wheel(app, ev) {
    if (!ev.shift) return false;
    if (ev.delta) { app.opts.brushTurn = geom.wholeTurn((app.opts.brushTurn || 0) + Math.sign(ev.delta) * NOTCH); app.refresh(); app.redraw(); }
    return true;
  },
  overlay(app, o) {
    if (!app.pointer) return;
    const px = screenPxOf(app);
    if (px > 2 && px < 2000) drawIcon(o.ctx, o.dpr, app.env.icons, app.pal, app.opts.icon, 0, app.pointer.sx, app.pointer.sy, px, { alpha: 0.45, ...(app.opts.brushTurn ? { turn: app.opts.brushTurn * Math.PI / 180 } : {}) });
    o.reset();
  },
  options(app) {
    const icons = app.env.icons, groupOf = icons.get(app.opts.icon).group, picked = icons.get(app.opts.icon), ip = ICON_PINS[picked.id];
    const grid = iconGrid(icons, icons.inGroup(groupOf), app.opts.icon, id => { app.opts.icon = id; app.refresh(); }, app.pal);
    const size = h("output", {}, ip ? metres(ip.size) : picked.trueSize && app.opts.trueSize ? metres(picked.trueSize) : app.opts.brushPx + " px");
    return [
      row("Set", h("select", { onchange: e => { app.opts.icon = icons.inGroup(e.target.value)[0].id; app.refresh(); } }, icons.groups.map(g => h("option", { value: g.id, selected: g.id === groupOf }, g.id + " (" + g.count + ")")))),
      grid,
      row("Size", h("input", { type: "range", min: 10, max: 200, value: app.opts.brushPx, disabled: !!(ip || (picked.trueSize && app.opts.trueSize)), title: ip ? "Entrance pins drop at their real size (" + metres(ip.size) + ") and stay at least " + ip.px + " px across every zoom" : undefined, oninput: e => { app.opts.brushPx = +e.target.value; size.textContent = app.opts.brushPx + " px"; app.redraw(); } }), size),
      row("Turn", h("input", { type: "range", min: 0, max: 355, step: NOTCH, value: app.opts.brushTurn || 0, title: "Turned clockwise before it is dropped. Shift and the mouse wheel turn it too, over the map", oninput: e => { app.opts.brushTurn = +e.target.value; app.refresh(); } }), h("output", {}, (app.opts.brushTurn || 0) + "°")),
      !ip && picked.trueSize ? h("label", { class: "layer" }, h("input", { type: "checkbox", checked: app.opts.trueSize, onchange: e => { app.opts.trueSize = e.target.checked; app.refresh(); } }), "Real size (" + metres(picked.trueSize) + ")") : null
    ];
  }
};
