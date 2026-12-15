// editor/tools/marker.js — MARKER: put the party, an NPC, a note or a thing on the map (core: MARKERS; a marker is a
// placed icon with a kind). One click, one marker; its name can be typed first.
import { MARKERS } from "../../core/index.js";
import { h, row } from "../dom.js";
import { make } from "../names.js";
import { iconGrid } from "../icongrid.js";

const iconOf = app => app.opts.markerIcon || MARKERS[app.opts.markerKind].icon;

export const marker = {
  id: "marker", name: "Marker", hotkey: "p",
  hint: "Choose what it is — the party, an NPC, a note, a thing — type its name if it has one, then click where it stands. A marker is a pin: it stays this size on screen however far out you zoom, and is its real size close in. A note goes on the GM notes layer. Tags, notes and anything else about it are on its card, on the right.",
  down(app, ev) {
    const kind = app.opts.markerKind, m = MARKERS[kind], name = app.opts.markerName.trim();
    const id = make(app, { type: "stamp", geometry: { x: ev.x, y: ev.y }, props: { icon: iconOf(app), variant: 0, size: m.size, kind }, ...(name ? { meta: { name } } : {}) });
    app.opts.markerName = "";
    app.select(id);
    const o = app.store.doc.objects[id], layer = app.store.doc.layers.find(l => l.id === o.layer);
    // said, because it would otherwise seem that nothing was placed
    if (app.hidden.has(o.layer)) app.status("The marker is placed, and selected — but its layer (" + layer.name + ") is switched off, so it is not drawn. Switch the layer on to see it.");
  },
  options(app) {
    const icons = app.env.icons;
    return [
      h("div", { class: "chips" }, Object.entries(MARKERS).map(([k, v]) => h("button", { class: k === app.opts.markerKind ? "on" : "", onclick: () => { app.opts.markerKind = k; app.opts.markerIcon = null; app.refresh(); } }, v.word))),
      row("Name", h("input", { type: "text", value: app.opts.markerName, maxLength: 80, placeholder: "Old Marta", oninput: e => { app.opts.markerName = e.target.value; } })),
      iconGrid(icons, icons.inGroup("marker"), iconOf(app), id => { app.opts.markerIcon = id; app.refresh(); }, app.pal)
    ];
  }
};
