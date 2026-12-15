// editor/tools/look.js — LOOK: click a spot and read what is there — the country (core/environment.js) and the lore
// regions that apply (core/lore.js), with what the GM wrote on each: its faction, its encounters, its notes. This is
// "what happens here?" at the table. It reads the map AS IT IS SHOWN: a layer that is switched off is not read, so
// with the GM's layers off nothing of them is said on a screen the players can see. Nothing is added to the map.
import { h } from "../dom.js";
import { partyTo } from "../state.js";
import { environmentAt, loreAt, TINTS } from "../../core/index.js";

let at = null;   // the spot asked about, { x, y } in metres

const shown = app => new Set(app.store.doc.layers.map(l => l.id).filter(id => !app.hidden.has(id)));
const share = e => (e.share >= 0.1 ? Math.round(e.share * 100) : Math.round(e.share * 1000) / 10) + "%";

function answer(app) {
  if (!at) return [];
  const doc = app.sheet, layers = shown(app), off = doc.layers.filter(l => app.hidden.has(l.id));   // the sheet being looked at
  const lore = loreAt(doc, app.env, at, { layers });
  return [
    h("p", { class: "here" }, environmentAt(doc, app.env, at, { layers }).text + "."),
    h("button", { title: "Move the party's marker to this spot, and write it in the session log", onclick: () => partyTo(app, { x: at.x, y: at.y }) }, "The party is here"),
    lore.length
      ? lore.map(r => h("div", { class: "lore", style: "border-left-color:" + TINTS[r.colour][app.palName] },
        h("div", { class: "lorehead" }, h("strong", {}, r.name || r.word), r.name ? h("span", { class: "quiet" }, r.word) : null,
          h("button", { title: "Select this region, to change it", onclick: () => app.pick(r.id) }, "Select")),
        r.faction ? h("div", {}, "Faction: " + r.faction) : null,
        r.encounters.length ? h("ul", {}, r.encounters.map(e => h("li", {}, e.what, h("span", { class: "quiet" }, " " + share(e))))) : null,
        r.notes ? h("p", { class: "notes" }, r.notes) : null))
      : h("p", { class: "quiet" }, "No lore region applies here."),
    off.length ? h("p", { class: "quiet" }, "Not read, being switched off: " + off.map(l => l.name).join(", ") + ".") : null
  ];
}

export const look = {
  id: "look", name: "Look", hotkey: "k",
  hint: "Click a spot to read what is there: the country, and the lore regions that apply to it — whose land it is, what may be met, what the notes say. A region that is cleared by one above it (a chapel in a haunted wood) is not listed. Only the layers that are switched on are read. Escape clears.",
  up(app, ev) { at = { x: ev.x, y: ev.y }; app.refresh(); },
  key(app, e) {
    if (e.key === "Escape" && at) { at = null; app.refresh(); return true; }
    return false;
  },
  leave() { at = null; },
  options: answer,
  overlay(app, o) {
    if (!at) return;
    const c = o.ctx, [sx, sy] = app.toScreen(at.x, at.y);
    c.strokeStyle = o.mark; c.lineWidth = 1.5; c.setLineDash([]);
    c.beginPath(); c.arc(sx, sy, 7, 0, Math.PI * 2);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(sx + dx * 4, sy + dy * 4); c.lineTo(sx + dx * 13, sy + dy * 13); }
    c.stroke();
  }
};
