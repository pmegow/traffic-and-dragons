// editor/interior.js — THE INTERIOR SECTION of the side panel: what a building is worked on with, in one place (the
// owner, 2026-12-09: "Right now we have door and window and room just thrown in there with the other tools. Put a
// new section on the right panel for these").
//   its TOOLS: every tool that says `section: "interior"` (Room, Door, Window) — they are not in the tool bar;
//   the KIND OF BUILDING being furnished (core/tables.js: INTERIORS), an Auto set-dress button (core/dress.js), and
//   that kind's furniture: a click on a piece takes up the Brush with it, at its real size.
// Another tool of the section is a tool that names it; another kind of building is an entry of INTERIORS.
import { INTERIORS, dressOps, setDressPrompt } from "../core/index.js";
import { h, row, select } from "./dom.js";
import { iconGrid } from "./icongrid.js";

export const SECTION = "interior";

// tools: the editor's; setTool(tool); brush: the tool that drops an icon. → the nodes of the section
export function interiorPanel(app, { tools, setTool, brush }) {
  const kind = Object.hasOwn(INTERIORS, app.opts.interior) ? app.opts.interior : Object.keys(INTERIORS)[0], icons = app.env.icons;
  const take = id => { app.opts.icon = id; app.opts.trueSize = true; setTool(brush); app.status(icons.get(id).word.replace(/^./, c => c.toUpperCase()) + ": click in a room to put one down, at its real size. Turn it on its card."); };
  const autoDress = () => {
    const sel = app.selected();
    if (!sel || sel.type !== "area") {
      app.status("Select a building or room area first, then click Auto set-dress.");
      return;
    }
    app.opts.dressSeed = (app.opts.dressSeed || 0) + 1;
    const res = dressOps(app.sheet, app.env, sel.id, kind, app.opts.dressSeed);
    if (!res || !res.ops.length) {
      app.status("This area is too small to fit " + INTERIORS[kind].word.toLowerCase() + " furnishings.");
      return;
    }
    app.store.apply(res.ops);
    app.status("Auto set-dressed as " + INTERIORS[kind].word + " (" + res.count + " furnishings placed). Ctrl+Z undoes.");
  };
  const aiDress = () => {
    if (!app.openAssistant) return;
    const sel = app.selected();
    app.openAssistant({ seedPrompt: setDressPrompt(app.store.doc, app.env, sel, kind), kind });
  };
  return [
    h("div", { class: "toolrow" }, tools.filter(t => t.section === SECTION).map(t => h("button", { class: t === app.tool ? "on" : "", title: t.name + " (" + t.hotkey.toUpperCase() + ")", onclick: () => setTool(t) }, t.name, h("kbd", {}, t.hotkey.toUpperCase())))),
    row("Building", select(INTERIORS, kind, v => { app.opts.interior = v; app.refresh(); })),
    row("",
      h("button", { title: "Procedurally furnish the selected building or room for this Building type (one Ctrl+Z undoes)", onclick: autoDress }, "Auto set-dress"),
      h("button", { title: "Open the AI Assistant pre-filled to set-dress the selected building as a " + INTERIORS[kind].word, onclick: aiDress }, "AI set-dress…")),
    iconGrid(icons, INTERIORS[kind].things.map(id => icons.get(id)), app.tool === brush ? app.opts.icon : null, take, app.pal)
  ];
}
