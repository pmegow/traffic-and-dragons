// editor/tools/label.js — LABEL: write a name on the map. The name is the size it looks now and keeps that size.
import { LABELS } from "../../core/index.js";
import { h, row } from "../dom.js";

export const label = {
  id: "label", name: "Label", hotkey: "t",
  hint: "Type the name, choose how it is written, then click where it goes.",
  down(app, ev) {
    const text = app.opts.labelText.trim();
    if (!text) { app.status("Type the name first, in the panel on the right."); return; }
    const [id] = app.store.apply({ op: "add", object: { type: "label", geometry: { x: ev.x, y: ev.y }, scale: 1 / app.cam.ppm, props: { text, style: app.opts.labelStyle } } });
    app.select(id);
  },
  options(app) {
    return [
      row("Name", h("input", { type: "text", value: app.opts.labelText, maxLength: 80, placeholder: "Millbrook", oninput: e => { app.opts.labelText = e.target.value; } })),
      h("div", { class: "chips" }, Object.entries(LABELS).map(([k, v]) => h("button", { class: k === app.opts.labelStyle ? "on" : "", onclick: () => { app.opts.labelStyle = k; app.refresh(); } }, v.word)))
    ];
  }
};
