// editor/state.js — STATE in the editor (core/states.js): what has happened to the selected thing, as ticks on its
// card; "the party is here" (core/party.js); and the SESSION LOG (core/log.js) as a panel — the newest entry first,
// with a box to write a note down. Every tick is said in the log; Ctrl+Z takes back the tick and what it said.
import { STATES, LOG_LIMITS, MapError, statesOf, logOf, partyHere, markersOf } from "../core/index.js";
import { maybeRevealPartyLos } from "./tools/fog.js";
import { h, row } from "./dom.js";

const SHOWN = 40;   // entries the panel shows: the latest

// a change the map may refuse: said, never silent
function attempt(app, what, fn) {
  try { fn(); return true; } catch (e) {
    if (!(e instanceof MapError)) throw e;
    app.status(what + ": " + e.reason + ".");
    return false;
  }
}

// Move the party to a place (a thing's id, or a point { x, y }) and say so in the log.
export function partyTo(app, where) {
  attempt(app, "The party was not moved", () => {
    const n = app.store.doc.log.length;
    const revealLos = Boolean(app.store.doc.fog && app.store.doc.fog.enabled && app.opts.fogAutoLos);
    app.store.apply(partyHere(app.store.doc, app.env, where, { level: app.level, revealLos, sightRadius: app.opts.fogLosRadius }));   // a bare point is a point of the sheet being looked at
    app.status(logOf(app.store.doc, app.env).slice(n).map(e => e.says).join(" ") + (revealLos ? " LOS fog revealed." : "") + " Ctrl+Z takes it back.");
  });
}
const hasParty = app => markersOf(app.store.doc, app.env, { kind: "party" }).length > 0;

// ONE thing: the states it is offered (its type's row) and any other it is in, each a tick — and "the party is here".
export function stateRows(app, o) {
  const keys = [...new Set([...statesOf(o), ...Object.keys(STATES).filter(k => o.state[k] === true)])];
  const isParty = markersOf(app.store.doc, app.env, { kind: "party" }).some(m => m.id === o.id);
  return [
    keys.length ? h("div", { class: "states", title: "What has happened to it in the game. Each tick is written in the session log, with its time." },
      keys.map(k => h("label", { class: "layer" }, h("input", { type: "checkbox", checked: o.state[k] === true, onchange: e => {
        const grp = {};
        if (!attempt(app, "Not changed", () => {
          app.store.apply({ op: "set", id: o.id, changes: { ["state." + k]: e.target.checked ? true : null } }, { group: grp });
          if (k === "open" && e.target.checked && app.store.doc.fog && app.store.doc.fog.enabled && app.opts.fogAutoLos) {
            maybeRevealPartyLos(app, { group: grp });
          }
        })) e.target.checked = !e.target.checked;
      } }), STATES[k].word))) : null,
    hasParty(app) && !isParty ? row("", h("button", { title: "Move the party's marker here, and write it in the session log. A place the party was never at before is then Visited.", onclick: () => partyTo(app, o.id) }, "The party is here")) : null
  ];
}

const when = at => { const d = new Date(at); return d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + " " + d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }); };

// The session log: a box to write a note down, and the latest entries, the newest first. An entry of a thing that is
// still on the map selects it.
export function logPanel(app) {
  const all = logOf(app.store.doc, app.env), shown = all.slice(-SHOWN).reverse();
  const box = h("input", { type: "text", maxLength: LOG_LIMITS.note, placeholder: "Write a note in the log…", title: "Anything worth keeping: “Session 4 began”, “They let the spy go”. Enter writes it, with the time.",
    onkeydown: e => {
      if (e.key !== "Enter") return;
      const note = box.value.trim();
      if (note && attempt(app, "Not written", () => app.store.apply({ op: "say", note }))) app.status("Written in the log. Ctrl+Z takes it back.");
    } });
  return [
    h("div", { class: "row" }, box),
    shown.length ? null : h("p", { class: "quiet" }, "Nothing has happened yet. What happens to a thing — it burned, it died, the party came — is written here with its time."),
    shown.map(e => h("div", { class: "entry" + (e.there ? " there" : ""), title: e.there ? "Select " + e.name : e.id ? e.name + " is no longer on the map" : null, onclick: e.there ? () => app.pick([e.id]) : null },
      h("time", { class: "quiet", dateTime: e.at, title: new Date(e.at).toLocaleString() }, when(e.at)), h("span", {}, e.says))),
    all.length > shown.length ? h("p", { class: "quiet" }, "… and " + (all.length - shown.length) + " earlier, in the file.") : null
  ];
}
