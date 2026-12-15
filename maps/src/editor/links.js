// editor/links.js — LINKS in the inspector (core/links.js). One thing selected: its links as they are read from it —
// "opens Door A" — each with its words to change, the far end to go to, and a × to take it away. Two things selected:
// the boxes that link the first to the second. A link is a record: nothing here opens a door.
import { linksOf, LINK_WORDS, LINK_LIMITS, levelsOf, levelOf, conduitOf, addExitOps, TYPES, MapError } from "../core/index.js";
import { h, row } from "./dom.js";
import { nameOf } from "./tree.js";
import { jumpTo, sheetName } from "./levels.js";

// a change the map may refuse (a label too long, two things linked twice the same way): said, never silent
function attempt(app, what, fn) {
  try { fn(); return true; } catch (e) {
    if (!(e instanceof MapError)) throw e;
    app.status(what + ": " + e.reason + ".");
    return false;
  }
}
const unlink = (app, l) => h("button", { title: "Take this link away (both things stay)", onclick: () => app.store.apply({ op: "unlink", id: l.id }) }, "×");

const floorOfLevel = (doc, lvl) => lvl === null ? 0 : (doc.levels[lvl] ? doc.levels[lvl].floor : 0);
const shortSheet = (doc, lvl) => lvl === null ? "Surface" : (doc.levels[lvl] ? doc.levels[lvl].name + " (" + (doc.levels[lvl].floor > 0 ? "+" : "") + doc.levels[lvl].floor + ")" : lvl);

// Build cross-sheet link candidates grouped by sheet (entrances/conduits first, then named/other objects).
function crossSheetPicker(app, o, existingIds) {
  const doc = app.store.doc, allLevels = levelsOf(doc);
  if (!allLevels.length) return null;
  const here = levelOf(o);
  const sheets = [
    { id: null, label: "The surface" },
    ...allLevels.map(l => ({ id: l.id, label: l.name + " (" + (l.floor > 0 ? "+" : "") + l.floor + ")" }))
  ].filter(s => s.id !== here);

  const groups = [];
  for (const s of sheets) {
    const items = Object.values(doc.objects)
      .filter(x => {
        if (levelOf(x) !== s.id || x.id === o.id || existingIds.has(x.id)) return false;
        const e = TYPES[x.type];
        if (e.gathers || (e.bound && e.bound(x))) return false;
        return conduitOf(x) !== null || Boolean(x.meta && x.meta.name) || x.type === "stamp";
      })
      .sort((a, b) => (conduitOf(b) !== null ? 1 : 0) - (conduitOf(a) !== null ? 1 : 0) || (a.meta.name ? 0 : 1) - (b.meta.name ? 0 : 1) || a.order - b.order);
    if (!items.length) continue;
    groups.push(h("optgroup", { label: s.label }, items.map(x => {
      const mark = conduitOf(x) !== null ? "⇄ " : "";
      return h("option", { value: x.id }, mark + nameOf(app, x));
    })));
  }
  if (!groups.length) return null;

  const sel = h("select", { title: "Pick an entrance or place on another sheet to link both ways" },
    h("option", { value: "" }, "another sheet…"),
    groups);
  const doLink = () => {
    const toId = sel.value;
    if (!toId || !doc.objects[toId]) return;
    const toObj = doc.objects[toId];
    const df = floorOfLevel(doc, levelOf(toObj)) - floorOfLevel(doc, here);
    const label = df < 0 ? "leads down to" : df > 0 ? "leads up to" : "leads to";
    const back = df < 0 ? "leads up to" : df > 0 ? "leads down to" : "leads to";
    if (attempt(app, "Not linked", () => app.store.apply({ op: "link", link: { from: o.id, to: toId, label, back } }))) {
      app.status("Linked: " + nameOf(app, o) + " " + label + " " + nameOf(app, toObj) + " (" + shortSheet(doc, levelOf(toObj)) + "). Double-click either end to jump; Ctrl+Z takes it away.");
    }
  };
  return row("Link to", sel, h("button", { title: "Create a two-way link across sheets (double-click either end to jump)", onclick: doLink }, "Link"));
}

// One-click multi-exit creation (row 108): stamp a matching exit on another sheet at the same world coords & link both ways.
function addExitRow(app, o) {
  const doc = app.store.doc, allLevels = levelsOf(doc);
  if (!allLevels.length) return null;
  const e = TYPES[o.type];
  if (e.gathers || (e.bound && e.bound(o))) return null;
  const here = levelOf(o);
  const sheets = [
    { id: null, label: "The surface" },
    ...allLevels.map(l => ({ id: l.id, label: l.name + " (" + (l.floor > 0 ? "+" : "") + l.floor + ")" }))
  ].filter(s => s.id !== here);
  if (!sheets.length) return null;
  const sel = h("select", { title: "Sheet to place a matching linked exit on at this exact location" },
    sheets.map(s => h("option", { value: s.id === null ? "surface" : s.id }, s.label)));
  const create = () => {
    const targetLevel = sel.value === "surface" ? null : sel.value;
    let plan = null;
    if (attempt(app, "Exit not created", () => { plan = addExitOps(app.store.doc, app.env, { fromId: o.id, targetLevel }); app.store.apply(plan.ops); }) && plan) {
      jumpTo(app, plan.exitId);
      app.status("Created linked exit on " + sheetName(app, targetLevel) + " and linked both ends. Ctrl+Z undoes all.");
    }
  };
  return row("Add exit", sel, h("button", { title: "Create a matching entrance/exit on the chosen sheet at these exact coordinates and link both ways", onclick: create }, "Create & link"));
}

// ONE thing: its links. The words are the link's at this end — its label where it is from, its way back where it is to.
export function linkRows(app, o) {
  const doc = app.store.doc, links = linksOf(doc, app.env, o.id);
  const existingIds = new Set(links.map(l => l.other));
  const crossRow = crossSheetPicker(app, o, existingIds);
  const exitRow = addExitRow(app, o);
  return [
    h("p", { class: "quiet", title: "A link is a record between two things — a switch opens a door, or a cave mouth leads down to a subterranean stair. It is read on both ends, and goes when either is removed." },
      links.length ? "Links: double-click a cross-sheet entrance or click its button to jump." : "No links. Shift-click two things on this sheet, or link to another sheet below."),
    links.map(l => {
      const other = doc.objects[l.other], otherLevel = other && other.level !== undefined ? other.level : null;
      const onOther = otherLevel !== app.level;
      return h("div", { class: "row link" },
        h("input", { type: "text", value: l.words || "", maxLength: LINK_LIMITS.label, placeholder: l.words ? "" : "(" + l.says + ")",
          title: l.end === "from" ? "What it is to " + l.name : "What it is to " + l.name + ", read from here. Empty: “" + l.name + " … this”.",
          onchange: e => {
            const said = e.target.value.trim();
            if (l.end === "from" && !said) { e.target.value = l.words; return app.status("A link needs its words: it stays “" + l.words + "”. The × takes it away."); }
            if (!attempt(app, "Not changed", () => app.store.apply({ op: "relink", id: l.id, changes: l.end === "from" ? { label: said } : { back: said || null } }))) e.target.value = l.words || "";
          } }),
        h("button", { class: "far", title: (onOther ? "Go to " + l.name + " on " + sheetName(app, otherLevel) : "Select " + l.name) + " (" + l.other + ")", onclick: () => jumpTo(app, l.other) },
          onOther ? l.name + " · " + shortSheet(doc, otherLevel) : l.name),
        unlink(app, l));
    }),
    crossRow,
    exitRow
  ];
}

// TWO things: link the first picked to the second. The words are typed or picked from the list (LINK_WORDS); picking
// one that has a way back fills that in too.
export function linkTwo(app, a, b) {
  let from = a, to = b;
  // the links there already are between the two, each as it is read on the thing it is from
  const doc = app.store.doc, ofB = linksOf(doc, app.env, b.id);
  const joined = linksOf(doc, app.env, a.id).filter(l => l.other === b.id).map(l => ({ l, text: l.end === "from" ? nameOf(app, a) + " " + l.says : nameOf(app, b) + " " + ofB.find(x => x.id === l.id).says }));
  const fromOut = h("output", { class: "wide" }, nameOf(app, from)), toOut = h("output", { class: "wide" }, nameOf(app, to));
  const back = h("input", { type: "text", maxLength: LINK_LIMITS.label, placeholder: "opened by (optional)", title: "The same link read from the other thing: “opened by”. Left empty, it reads “… opens this”." });
  let filled = "";   // the way back this put there itself: it follows the label until something else is typed
  const label = h("input", { type: "text", maxLength: LINK_LIMITS.label, placeholder: "opens", list: "linkwords", title: "What the first is to the second: “opens”, “leads to”, anything.",
    oninput: e => { const known = Object.values(LINK_WORDS).find(w => w.word === e.target.value.trim()); if (known && (!back.value || back.value === filled)) back.value = filled = known.back; } });
  const swap = () => { [from, to] = [to, from]; fromOut.textContent = nameOf(app, from); toOut.textContent = nameOf(app, to); };
  const link = () => {
    const said = label.value.trim(), way = back.value.trim();
    if (!said) { label.focus(); return app.status("Say what " + nameOf(app, from) + " is to " + nameOf(app, to) + ": “opens”, “leads to”…"); }
    const f = nameOf(app, from), t = nameOf(app, to);
    if (attempt(app, "Not linked", () => app.store.apply({ op: "link", link: { from: from.id, to: to.id, label: said, ...(way ? { back: way } : {}) } }))) app.status("Linked: " + f + " " + said + " " + t + ". It is read on both; Ctrl+Z takes it away.");
  };
  const enter = e => { if (e.key === "Enter") link(); };
  label.addEventListener("keydown", enter); back.addEventListener("keydown", enter);
  return [
    h("p", { class: "quiet", title: "A link is a record between two things, read on both. It goes when either is removed. The map opens no door." }, "Link them: what the first is to the second."),
    h("datalist", { id: "linkwords" }, Object.values(LINK_WORDS).map(w => h("option", { value: w.word }))),
    row("From", fromOut, h("button", { title: "The other way round", onclick: swap }, "⇄")),
    row("Words", label),
    row("To", toOut),
    row("Back", back),
    row("", h("button", { onclick: link }, "Link")),
    joined.map(({ l, text }) => h("div", { class: "row link" }, h("output", { class: "wide" }, text), unlink(app, l)))
  ];
}
