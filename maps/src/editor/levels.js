// editor/levels.js — LEVELS in the editor (core/levels.js): the sheet being looked at (app.level: a level's id, or
// null for the surface), going up and down while staying put, the Levels panel, and the one place where a thing made
// here is put on the sheet being looked at. Drawing the ghost of the sheet beside it is main.js's.
import { sheetOf, isSubterranean, levelsOf, levelOf, neighbourOf, levelRemovalOps, conduitOf, levelAddOps, embedAsLevelOps, extractLevelDoc, parse, serialize, rootsOf, linksOf, TYPES, MapError, LEVEL_LIMITS } from "../core/index.js";
import { h, row, percent } from "./dom.js";

const floorWord = n => Math.abs(n) + (n > 0 ? " above" : " below");
const nameOfThing = (app, id) => { const o = app.store.doc.objects[id]; return o ? o.meta.name || TYPES[o.type].title(o, app.env) + " " + id : id; };
// what a sheet is called: "the surface", or "Cellar — 1 below The Wyvern Inn"
export function sheetName(app, level) {
  if (level === null) return "the surface";
  const l = app.store.doc.levels[level];
  return l.name + " — " + floorWord(l.floor) + " " + nameOfThing(app, l.of);
}

// a change the map may refuse: said, never silent
function attempt(app, what, fn) {
  try { return fn(); } catch (e) {
    if (!(e instanceof MapError)) throw e;
    app.status(what + ": " + e.reason + ".");
    return undefined;
  }
}

// THE SHEET being looked at, as the library reads one (cached until the campaign or the level changes).
export function sheetView(app) {
  let key = null, view = null;
  return () => {
    if (!app.store) return null;
    const doc = app.store.doc;
    if (app.level !== null && !Object.hasOwn(doc.levels, app.level)) app.level = null;   // undo took the level away
    const now = app.store.rev + "/" + app.level;
    if (!view || key !== now || view.levels !== doc.levels || view.layers !== doc.layers) { key = now; view = sheetOf(doc, app.level); }
    return view;
  };
}

// A thing MADE in the editor is made on the sheet being looked at — or, a part of a thing, on that thing's sheet.
// This is the one place that says so: every tool adds through the store.
export function onSheet(app, store) {
  const apply = store.apply;
  const here = op => {
    if (op.op !== "add" || op.id !== undefined || !op.object || op.object.level !== undefined) return op;
    const whole = op.object.parent === undefined ? null : store.doc.objects[op.object.parent], level = whole ? (whole.level === undefined ? null : whole.level) : app.level;
    return level === null ? op : { ...op, object: { ...op.object, level } };
  };
  store.apply = (ops, opts) => apply([].concat(ops).map(here), opts);
  return store;
}

// Look at another sheet, staying put. The selection is of the sheet that is left: it is let go.
export function goTo(app, level) {
  app.level = level;
  if (level !== null) app.levelPlace = app.store.doc.levels[level].of;
  app.selection = []; app.point = null;
  app.status(level === null ? "On the surface." : "On " + sheetName(app, level) + ". What is made now is made here.");
  app.refresh();
}
// Go to a thing on any sheet (rows 60, 103): switch to its level if needed, frame smartly if the scale jumped
// dramatically (e.g. overworld cave mouth -> tactical dungeon), then pick it.
export function jumpTo(app, id) {
  const o = app.store.doc.objects[id];
  if (!o) return false;
  const fromLevel = app.level;
  const target = o.level === undefined ? null : o.level;
  if (target !== fromLevel) {
    if (!app.sheetCams) app.sheetCams = new Map();
    if (app.cam) app.sheetCams.set(fromLevel, { x: app.cam.x, y: app.cam.y, ppm: app.cam.ppm });
    goTo(app, target);
    // Smart camera framing when jumping across drastically different scales (e.g. overworld <-> embedded dungeon)
    if (app.cam && app.size && app.env) {
      const envDoc = { ...app.env, doc: app.store.doc };
      const targetObjs = Object.values(app.sheet.objects).filter(x => !TYPES[x.type].gathers);
      let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
      for (const x of targetObjs) {
        const b = TYPES[x.type].bounds(x, envDoc);
        if (b[0] <= b[2] && b[1] <= b[3]) {
          bx0 = Math.min(bx0, b[0]); by0 = Math.min(by0, b[1]);
          bx1 = Math.max(bx1, b[2]); by1 = Math.max(by1, b[3]);
        }
      }
      const spanPx = bx0 <= bx1 ? Math.max(bx1 - bx0, by1 - by0) * app.cam.ppm : Infinity;
      const saved = app.sheetCams.get(target);
      const [ox, oy] = TYPES[o.type].centre ? TYPES[o.type].centre(o, envDoc) : [app.cam.x, app.cam.y];
      const [sx, sy] = app.toScreen ? app.toScreen(ox, oy) : [app.size.w / 2, app.size.h / 2];
      const offScreen = sx < 24 || sx > app.size.w - 24 || sy < 24 || sy > app.size.h - 24;
      if (target !== null && (spanPx < 110 || offScreen)) {
        if (app.fitSheet) app.fitSheet();
      } else if (target === null && saved && (saved.ppm < app.cam.ppm / 2.5 || saved.ppm > app.cam.ppm * 2.5)) {
        app.setCamera({ x: ox, y: oy, ppm: saved.ppm });
      } else if (offScreen && app.setCamera) {
        app.setCamera({ x: ox, y: oy, ppm: app.cam.ppm });
      }
    }
  }
  app.pick([id]);
  return true;
}
// the place whose levels Up and Down go through: the level's own; on the surface, the selected thing (or an ancestor
// of it) if it has levels, else the place last visited, else the only place that has any
function placeOf(doc, o) {
  for (let p = o; p; p = p.parent !== undefined ? doc.objects[p.parent] : null) if (levelsOf(doc, p.id).length) return p.id;
  return undefined;
}
function placeNow(app, from) {
  const doc = app.store.doc;
  if (app.level !== null) return doc.levels[app.level].of;
  const ofFrom = from && placeOf(doc, from);
  if (ofFrom) return ofFrom;
  const sel = app.selected();
  const ofSel = sel && placeOf(doc, sel);
  if (ofSel) return ofSel;
  if (app.levelPlace && doc.objects[app.levelPlace] && levelsOf(doc, app.levelPlace).length) return app.levelPlace;
  const places = [...new Set(levelsOf(doc).map(l => l.of))];
  return places.length === 1 ? places[0] : undefined;
}
// one floor up (1) or down (-1)
export function step(app, dir, from) {
  const doc = app.store.doc, place = placeNow(app, from), next = neighbourOf(doc, app.level, dir, place);
  if (next === undefined) return app.status(place === undefined ? (levelsOf(doc).length ? "Select the place whose levels you want to see, then go up or down." : "No place has levels yet: select a place and add one in the Levels panel.") : "There is no level " + (dir > 0 ? "above" : "below") + " this one.");
  goTo(app, next);
}
// Double-click any linked cross-sheet entrance (cave mouth, stairs, door, ruin, etc.) OR any elevation conduit
// (stairs, cave, shaft, grate, well, hole, or object tagged "conduit"; rows 60, 73, 103):
// follow a cross-level link on it first if one exists, else step up/down via `goes` (or to the sole neighbouring floor).
export function takeStairs(app, o) {
  if (!o) return false;
  const doc = app.store.doc, here = levelOf(o);
  const cross = linksOf(doc, app.env, o.id).find(l => {
    const other = doc.objects[l.other];
    return other && levelOf(other) !== here;
  });
  if (cross) {
    const other = doc.objects[cross.other], target = levelOf(other);
    jumpTo(app, cross.other);
    app.status("Followed " + nameOfThing(app, o.id) + " to " + sheetName(app, target) + ".");
    return true;
  }
  const dir = conduitOf(o);
  if (dir === null) return false;
  if (dir !== 0) { step(app, dir, o); return true; }
  const place = placeNow(app, o), up = neighbourOf(doc, app.level, 1, place), down = neighbourOf(doc, app.level, -1, place);
  if (up !== undefined && down === undefined) { goTo(app, up); return true; }
  if (down !== undefined && up === undefined) { goTo(app, down); return true; }
  app.status("Set Goes (Up/Down) or link this conduit to another floor to switch levels on double-click.");
  return true;
}
// Adjacent floor sheets drawn over the active sheet according to the Floor above / Floor below opacity sliders
// (default 0 = fully transparent). Below is painted first, then above. → [{ level, alpha }]
export function ghostsOf(app) {
  const doc = app.store && app.store.doc;
  if (!doc) return [];
  const place = placeNow(app);
  if (place === undefined) return [];
  const clamp01 = v => Math.max(0, Math.min(1, Number(v) || 0));
  const out = [];
  const belowAlpha = clamp01(app.ghostBelow);
  const aboveAlpha = clamp01(app.ghostAbove);
  if (belowAlpha > 0) {
    const below = neighbourOf(doc, app.level, -1, place);
    if (below !== undefined) out.push({ level: below, alpha: belowAlpha });
  }
  if (aboveAlpha > 0) {
    const above = neighbourOf(doc, app.level, 1, place);
    if (above !== undefined) out.push({ level: above, alpha: aboveAlpha });
  }
  return out;
}

// a new level of a place, above its highest or below its lowest — auto-adding and linking complements for any
// elevation conduits on the adjacent floor, all in one undoable batch (row 73) — and go there
function addLevel(app, of, dir) {
  const res = attempt(app, "No level was added", () => {
    const plan = levelAddOps(app.store.doc, app.env, { of, dir });
    app.store.apply(plan.ops);
    return plan;
  });
  if (res) {
    goTo(app, res.levelId);
    const n = res.complements.length;
    if (n) app.status("Added " + sheetName(app, res.levelId) + " with " + n + " linked " + (n === 1 ? "conduit" : "conduits") + " from the floor " + (dir > 0 ? "below" : "above") + ". Ctrl+Z undoes all.");
  }
}
// Embed a standalone `.json` map file (such as a subterranean dungeon/cavern) as a new stacked level beneath
// surface place `of` (anchored to `anchorId`, defaulting to `of`), aligning entrances and linking both ends.
export function embedMapFile(app, of, anchorId, dir = -1) {
  const doc = app.store && app.store.doc;
  if (!doc) return;
  const targetOf = of !== undefined ? of : (app.level !== null ? doc.levels[app.level].of : (app.selected() ? app.selected().id : placeNow(app)));
  if (!targetOf || !doc.objects[targetOf]) {
    app.status("Select a cave mouth, building, or place on the surface first, then embed a map beneath it.");
    return;
  }
  const targetAnchor = anchorId !== undefined ? anchorId : (app.selected() ? app.selected().id : targetOf);
  const picker = h("input", { type: "file", accept: ".json,application/json" });
  picker.onchange = async () => {
    const f = picker.files && picker.files[0];
    if (!f) return;
    try {
      const notes = [];
      const srcDoc = parse(await f.text(), app.env, notes);
      const plan = attempt(app, "Map was not embedded", () => embedAsLevelOps(app.store.doc, srcDoc, app.env, { of: targetOf, anchorId: targetAnchor, dir }));
      if (!plan) return;
      app.store.apply(plan.ops);
      goTo(app, plan.levelId);
      if (app.fitSheet) app.fitSheet();
      app.select(plan.entranceId);
      app.status("Embedded “" + plan.name + "” (" + plan.count + " things) as floor " + (plan.floor > 0 ? "+" + plan.floor : plan.floor) + " beneath " + nameOfThing(app, plan.surfaceId) + " and linked both entrances. Ctrl+Z undoes all.");
    } catch (e) {
      app.fail(e);
    }
  };
  picker.click();
}

function exportLevelFile(app, id) {
  const res = attempt(app, "The level was not exported", () => extractLevelDoc(app.store.doc, app.env, id));
  if (!res) return;
  const safe = res.doc.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "level";
  const url = URL.createObjectURL(new Blob([serialize(res.doc)], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: safe + ".json" });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  app.status("Exported “" + res.doc.name + "” (" + res.count + " things) as standalone map " + safe + ".json.");
}

function removeLevel(app, id) {
  const l = app.store.doc.levels[id], n = levelsOf(app.store.doc, l.of).find(x => x.id === id).count;
  attempt(app, "The level was not removed", () => { app.level = null; app.store.apply(levelRemovalOps(app.store.doc, id)); app.status("Removed " + l.name + (n ? " and the " + n + (n === 1 ? " thing" : " things") + " on it" : "") + ". Ctrl+Z brings it back."); app.refresh(); });
}
// the selected things, and their parts, to another sheet
function shiftTo(app, level) {
  const roots = rootsOf(app.store.doc, app.selection);
  const done = attempt(app, "They were not moved", () => app.store.apply(roots.map(o => ({ op: "shift", id: o.id, level }))));
  if (done) { const n = roots.length; app.select(null); app.status((n === 1 ? "1 thing is" : n + " things are") + " now on " + sheetName(app, level) + ". Ctrl+Z brings " + (n === 1 ? "it" : "them") + " back."); }
}

// THE PANEL: where you are, up and down, the levels of the place, adding and removing one, and moving what is
// selected to another sheet.
export function levelsPanel(app) {
  const doc = app.store.doc, place = placeNow(app), all = levelsOf(doc), mine = place === undefined ? [] : levelsOf(doc, place), sel = app.selectedAll();
  const sheetRow = (level, word, count) => h("button", { class: "sheet" + (level === app.level ? " on" : ""), onclick: () => goTo(app, level) }, word, count === undefined ? null : h("span", { class: "quiet" }, " · " + count + (count === 1 ? " thing" : " things")));
  const target = app.level === null && sel.length === 1 ? sel[0] : null;   // a thing on the surface that could be given a level
  const elsewhere = [{ id: null, word: "The surface" }, ...all.map(l => ({ id: l.id, word: sheetName(app, l.id) }))].filter(s => s.id !== app.level);
  const subOn = isSubterranean(doc, app.level);
  const toggleSub = on => {
    const op = app.level === null ? { op: "sheet", subterranean: on ? true : null } : { op: "relevel", id: app.level, changes: { subterranean: on ? true : null } };
    attempt(app, "Could not update sheet mode", () => { app.store.apply(op); app.status((on ? "Subterranean rock enabled on " : "Subterranean rock disabled on ") + sheetName(app, app.level) + "."); app.refresh(); });
  };
  const above = place === undefined ? undefined : neighbourOf(doc, app.level, 1, place);
  const below = place === undefined ? undefined : neighbourOf(doc, app.level, -1, place);
  const ghostSlider = (label, key, target, emptyTip) => {
    const r = percent(label, Number(app[key]) || 0, v => { app[key] = v; app.redraw(true); });
    r.classList.add("ghost-row");
    const inp = r.querySelector("input");
    if (target === undefined) { inp.disabled = true; r.title = emptyTip; }
    else r.title = "Opacity of " + sheetName(app, target) + " drawn over this sheet";
    return r;
  };
  return [
    h("p", { class: "here" }, "You are on " + sheetName(app, app.level) + "."),
    h("div", { class: "chips" }, h("button", { title: "One floor up, staying put (Page Up)", onclick: () => step(app, 1) }, "▲ Up"), h("button", { title: "One floor down, staying put (Page Down)", onclick: () => step(app, -1) }, "▼ Down")),
    h("label", { class: "layer", title: "Render this sheet as subterranean bedrock with crosshatched carved spaces" },
      h("input", { type: "checkbox", checked: subOn, onchange: e => toggleSub(e.target.checked) }), "Subterranean rock"),
    app.openSubterranean ? h("div", { class: "chips" }, h("button", { title: "Generate an editable dungeon / cavern / underground river complex on this sheet", onclick: () => app.openSubterranean() }, "Generate subterranean…")) : null,
    place === undefined ? null : [
      h("p", { class: "quiet" }, "The levels of " + nameOfThing(app, place) + ":"),
      h("div", { class: "sheets" },
        mine.filter(l => l.floor > 0).map(l => sheetRow(l.id, l.name + " (+" + l.floor + ")", l.count)),
        sheetRow(null, "The surface"),
        mine.filter(l => l.floor < 0).map(l => sheetRow(l.id, l.name + " (" + l.floor + ")", l.count))),
      h("div", { class: "chips" },
        h("button", { onclick: () => addLevel(app, place, 1) }, "Add a level above"),
        h("button", { onclick: () => addLevel(app, place, -1) }, "Add a level below"),
        h("button", { title: "Import a standalone .json map (such as a subterranean cavern or dungeon) as a new level below and auto-link its entrance", onclick: () => embedMapFile(app, place, sel.length === 1 ? sel[0].id : place, -1) }, "Embed map as level…")),
      ghostSlider("Floor above", "ghostAbove", above, "There is no floor above this one"),
      ghostSlider("Floor below", "ghostBelow", below, "There is no floor below this one")
    ],
    place === undefined && all.length ? h("p", { class: "quiet" }, "Places with levels: " + [...new Set(all.map(l => l.of))].map(id => nameOfThing(app, id)).join(", ") + ". Select one to see its levels.") : null,
    target && !placeOf(doc, target) ? [
      place !== undefined ? h("p", { class: "quiet" }, "Selected: " + nameOfThing(app, target.id)) : null,
      h("div", { class: "chips" },
        h("button", { title: "A sheet above this place, at the same coordinates", onclick: () => addLevel(app, target.id, 1) }, "Add a level above it"),
        h("button", { title: "A sheet below this place, at the same coordinates", onclick: () => addLevel(app, target.id, -1) }, "Add a level below it"),
        h("button", { title: "Import a standalone .json map as a subterranean level beneath this place and auto-link both entrances", onclick: () => embedMapFile(app, target.id, target.id, -1) }, "Embed map below…"))
    ] : null,
    place === undefined && !target && !all.length ? h("p", { class: "quiet" }, "A level is another sheet at the same coordinates: a cellar, an upper floor, a mine's lower levels. Select a place on the map to give it one.") : null,
    app.level === null ? null : [
      row("Name", h("input", { type: "text", value: doc.levels[app.level].name, maxLength: LEVEL_LIMITS.name, onchange: e => { attempt(app, "The level was not renamed", () => app.store.apply({ op: "relevel", id: app.level, changes: { name: e.target.value.trim() } })); app.refresh(); } })),
      h("div", { class: "chips" },
        h("button", { title: "Save this level as a standalone .json map (recentered, ready to open or embed elsewhere)", onclick: () => exportLevelFile(app, app.level) }, "Export level as map…"),
        h("button", { title: "Remove this level and everything on it", onclick: () => removeLevel(app, app.level) }, "Remove this level"))
    ],
    sel.length && all.length ? row("Move to", h("select", { title: "Put what is selected, and its parts, on another sheet — at the same place on it", onchange: e => { if (e.target.value !== "") shiftTo(app, e.target.value === "surface" ? null : e.target.value); } },
      h("option", { value: "" }, "another sheet…"), elsewhere.map(s => h("option", { value: s.id === null ? "surface" : s.id }, s.word)))) : null
  ];
}
