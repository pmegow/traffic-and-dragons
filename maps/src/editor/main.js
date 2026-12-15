// editor/main.js — the EDITOR: the canvas, the pointer, the keyboard, and the panels round the library.
// The map is drawn once into a buffer when the document or the camera changes; a tool's own marks (a selection, a
// path being drawn, the brush's ghost) are drawn over a copy of it, so moving the pointer never redraws the map.
import { createDoc, createStore, makeIconLib, TYPES, VERSION, MapError, descendantsOf, rootsOf, linksOf, sheetOf, isCamera, portalsOf } from "../core/index.js";
import { createCamera, toScreen, toWorld, zoomAt, fitBox, scaleBar, zoomText } from "../view/camera.js";
import { render } from "../view/render.js";
import { drawPortals, portalHitAt } from "../view/portals.js";
import { $, h } from "./dom.js";
import { inspector, layers } from "./panels.js";
import { logPanel } from "./state.js";
import { createFiles } from "./file.js";
import { select } from "./tools/select.js";
import { pan } from "./tools/pan.js";
import { brush } from "./tools/brush.js";
import { area, line, region } from "./tools/path.js";
import { label } from "./tools/label.js";
import { measure as measureTool } from "./tools/measure.js";
import { look } from "./tools/look.js";
import { marker } from "./tools/marker.js";
import { room } from "./tools/room.js";
import { door, windowTool } from "./tools/door.js";
import { pen } from "./tools/pen.js";
import { fog } from "./tools/fog.js";
import { wheelTurn } from "./tools/turnbox.js";
import { palette, drawGhost } from "./palette.js";
import { loadSession } from "./session.js";
import { createOutliner } from "./outliner.js";
import { copy, paste } from "./clip.js";
import { group, ungroup } from "./group.js";
import { exportSvg, viewSvg } from "./export.js";
import { exportPlayers } from "./share.js";
import { drawRoute } from "./route.js";
import { markOf } from "./mark.js";
import { createTip } from "./tip.js";
import { createGauge } from "./gauge.js";
import { pauseOf } from "./pace.js";
import { interiorPanel } from "./interior.js";
import { createPrefs } from "./prefs.js";
import { pageSprites } from "../view/sprites.js";
import { pageTiles } from "../view/tiles.js";
import { createTouchNav } from "../view/viewport.js";
import { wireDrawer } from "./drawer.js";
import { wireMenu } from "./menu.js";
import { createAssistant } from "./assistant.js";
import { createCameraRenderer } from "./render-camera.js";
import { createSubterraneanGenerator } from "./subterranean.js";
import { sheetView, onSheet, levelsPanel, step, ghostsOf, sheetName, goTo, jumpTo, embedMapFile } from "./levels.js";
import { importTndFile, importTndText, wireDropImport } from "./tnd-import.js";

const TOOLS = [select, pan, brush, area, line, pen, label, marker, region, room, door, windowTool, fog, measureTool, look];

const canvas = $("map"), ctx = canvas.getContext("2d"), buffer = document.createElement("canvas"), bctx = buffer.getContext("2d");
// THE GHOSTS (TODO rows 18, 102): optional overlays of the floor above and/or floor below at independent opacities
// (default 0 = fully transparent), each drawn on its own canvas and laid on as one picture, evenly faint.
const ghostBuffer = document.createElement("canvas"), gctx = ghostBuffer.getContext("2d");
const size = { w: 1, h: 1, dpr: 1 };
const tip = createTip($("tip"), $("stage"));
let mapStale = true, camStale = false, queued = false, spaceDown = false, panning = null, stats = { objects: 0, stamps: 0 };
let drawnCam = null, drawnMs = 0, lastCamMove = 0, settle = null;   // the camera the buffer was drawn for, and how long that took
const SLOW_MS = 14, SETTLE_MS = 90;
// ANIMATION (core/motion.js): while it is on and something in view moves, the map is drawn again and again, at the
// pace editor/pace.js sets.
let animStale = false, animTimer = null;

function fail(e) {
  console.error(e);
  $("errorText").textContent = e instanceof MapError ? e.message : (e && e.message) || String(e);
  $("error").hidden = false;
}
window.addEventListener("error", e => fail(e.error || e.message));
window.addEventListener("unhandledrejection", e => fail(e.reason));
$("errorClose").onclick = () => { $("error").hidden = true; };

const sprites = pageSprites();   // each icon is drawn once and laid on the map wherever it stands (view/sprites.js)
const tiles = pageTiles();       // static fill tiles cached in world space (view/tiles.js; rows 24, 63)

// what is remembered between visits (editor/prefs.js); a browser that keeps nothing says so in the bar
const prefs = createPrefs(() => window.localStorage, text => { console.warn(text); $("status").textContent = text; });

const app = {
  env: null, store: null, cam: createCamera(), hidden: new Set(), selection: [], point: null, pointer: null, clip: null, ghost: null, holding: false, tool: select, pal: null, palName: "ink",
  level: null,       // THE SHEET being looked at (editor/levels.js): a level's id, or null for the surface
  levelPlace: null,  // the place whose levels were last looked at: Down from the surface goes back into it
  ghostAbove: 0,     // opacity (0..1) of the floor above the active sheet (0 = fully transparent)
  ghostBelow: 0,     // opacity (0..1) of the floor below the active sheet (0 = fully transparent)
  locked: false,   // LOCK POSITIONS: things cannot be dragged to another place (tools/select.js); their points still can
  // flames flicker, trees sway, water moves: as it was left last visit — the first time, off where the system asks for reduced motion
  animated: prefs.get("animated", !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) === true,
  grid: prefs.get("grid", false) === true,   // optional 1.5 m (5 ft) tactical grid overlay (row 67)
  prefs,
  opts: { icon: "terrain.tree", brushPx: 36, brushTurn: 0, trueSize: false, fill: "forest", density: 0.5, spottiness: 0, interior: "home", lineStyle: "river", loreKind: "territory", markerKind: "npc", markerIcon: null, markerName: "", straight: false, labelStyle: "plank", labelText: "", roomGrid: 0.5, roomWalls: true, roomFill: "floor", penStyle: "pen", fogMode: "reveal", fogPx: 48, fogPreview: false, fogAutoLos: prefs.get("fogAutoLos", true) === true, fogLosRadius: Number(prefs.get("fogLosRadius", 18)) || 18 },
  toScreen: (x, y) => toScreen(app.cam, size, x, y),
  toWorld: (sx, sy) => toWorld(app.cam, size, sx, sy),
  size,
  sheetCams: new Map(),
  portalBadges: [],
  hoverPortal: null,
  fitSheet: () => fitSheet(),
  // THE SELECTION: the ids picked, in the order they were picked (app.selection). selectedAll() is the things
  // themselves; selected() is the thing when exactly ONE is selected — what can be reshaped and inspected in full.
  selectedAll: () => app.selection.map(id => app.sheet.objects[id]).filter(Boolean),
  selected: () => { const all = app.selectedAll(); return all.length === 1 ? all[0] : null; },
  select(ids) { app.selection = ids === null || ids === undefined ? [] : [...new Set([].concat(ids))]; app.point = null; refresh(); },   // an id, several, or null for none
  toggle(id) { app.select(app.selection.includes(id) ? app.selection.filter(x => x !== id) : [...app.selection, id]); },   // add it, or take it away
  pick(ids) {
    const list = ids === null || ids === undefined ? [] : [].concat(ids);
    if (list.length === 1 && app.store) {
      const o = app.store.doc.objects[list[0]], target = o && o.level !== undefined ? o.level : null;
      if (o && target !== app.level) goTo(app, target);
    }
    if (app.tool !== select) setTool(select);
    app.select(list);
  },   // select, switching sheets if needed, with the tool that can reshape it
  setCamera(cam) { Object.assign(app.cam, { x: cam.x, y: cam.y, ppm: cam.ppm }); redraw(true); },
  panBy(dsx, dsy) { app.cam.x -= dsx / app.cam.ppm; app.cam.y -= dsy / app.cam.ppm; redraw("cam"); },
  status(text) { $("status").textContent = text || ""; },
  cursor(name) { canvas.style.cursor = name || (app.tool === pan ? "grab" : app.tool === select ? "default" : "crosshair"); },   // a tool's own, or (nothing said) the tool's usual one
  redraw, refresh, fail,
  measure: runs => gauge.measure(runs),   // how long the view takes to draw, now (editor/gauge.js)
  fileChanged() { $("saved").textContent = app.files.status(); },
  setDoc(doc) {
    app.store = onSheet(app, createStore(doc, app.env));
    app.store.on(() => { app.files.touched(); changed(); });
    app.level = null; app.levelPlace = null; app.ghostAbove = 0; app.ghostBelow = 0; app.sheetCams.clear();
    app.selection = []; app.point = null; $("name").value = doc.name;
    fitAll(); refresh();
  }
};

// app.sheet: the campaign as the sheet being looked at — what is drawn, clicked and listed
Object.defineProperty(app, "sheet", { get: sheetView(app) });

// redraw()        the tool's marks only          redraw(true)   the map too (the document or what is shown changed)
// redraw("cam")   the camera moved
function redraw(what) {
  if (!app.store) return;
  if (what === "cam") { camStale = true; lastCamMove = performance.now(); } else if (what) mapStale = true;
  if (!queued) { queued = true; requestAnimationFrame(frame); }
}

// THE MAP as the camera sees it, on a canvas the size of the buffer: the sheet — and, on a level, the ghost of the
// sheet beside it laid over it. now: the clock (ms), for what moves on an animated map. → what render() says of it.
function drawMap(c, now) {
  if (!app.store) return { objects: 0, stamps: 0, moving: 0 };
  const drawn = render(c, app.sheet, app.cam, size, { pal: app.pal, icons: app.env.icons, hidden: app.hidden, sprites, tiles, grid: app.grid, fogAlpha: app.opts.fogPreview ? 0.96 : 0.48, time: app.animated ? now / 1000 : undefined });
  for (const g of ghostsOf(app)) {
    gctx.setTransform(1, 0, 0, 1, 0, 0); gctx.clearRect(0, 0, ghostBuffer.width, ghostBuffer.height);
    render(gctx, sheetOf(app.store.doc, g.level), app.cam, size, { pal: app.pal, icons: app.env.icons, hidden: app.hidden, sprites, tiles, over: true });
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = g.alpha; c.drawImage(ghostBuffer, 0, 0); c.globalAlpha = 1;
  }
  return drawn;
}
// how long that really takes (editor/gauge.js), beside the zoom
const gauge = createGauge($("drawText"), c => drawMap(c, performance.now()), () => ({ width: buffer.width, height: buffer.height }));

// A frame. When the map is quick to draw it is drawn afresh at every camera move. When it is slow (a screen full of
// forest), a moving camera shows the LAST drawing shifted and scaled to where it now belongs, and the map is drawn
// crisp once the camera has been still for a moment — so a gesture is smooth whatever is on the map.
function frame() {
  queued = false;
  if (!app.store) return;
  const still = performance.now() - lastCamMove >= SETTLE_MS;
  if (mapStale || (camStale && (drawnMs < SLOW_MS || still || !drawnCam)) || (animStale && !camStale)) {
    const t = performance.now();
    stats = drawMap(bctx, t);
    if (mapStale || camStale) gauge.touched();   // not for the next moment of an animated map: the view is the same one
    drawnMs = performance.now() - t; drawnCam = { ...app.cam }; mapStale = camStale = animStale = false;
    again();
  } else if (camStale) { clearTimeout(settle); settle = setTimeout(() => redraw(), SETTLE_MS); }
  const reset = () => { ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0); ctx.globalAlpha = 1; ctx.setLineDash([]); };
  if (camStale) {
    const k = app.cam.ppm / drawnCam.ppm, d = size.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = app.pal.paper; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, ((drawnCam.x - app.cam.x) * app.cam.ppm + size.w / 2 * (1 - k)) * d, ((drawnCam.y - app.cam.y) * app.cam.ppm + size.h / 2 * (1 - k)) * d);
    ctx.drawImage(buffer, 0, 0);
  } else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(buffer, 0, 0); }
  reset();
  const o = { ctx, dpr: size.dpr, reset, mark: markOf(app.pal), paper: app.pal.paper };
  drawSelection(o);
  const visLayers = new Set(app.store.doc.layers.map(l => l.id).filter(id => !app.hidden.has(id)));
  app.portalBadges = drawPortals(ctx, portalsOf(app.store.doc, app.env, app.level, { gm: true, layers: visLayers }), app.toScreen, size, { pal: app.pal, hoverId: app.hoverPortal, selectedIds: app.selection });
  reset();
  if (app.tool.overlay) { app.tool.overlay(app, o); reset(); }
  if (app.subterraneanGen) { app.subterraneanGen.drawOverlay(o); reset(); }
  if (app.ghost) { drawGhost(app, o); reset(); }
  const bar = scaleBar(app.cam);
  $("scaleLine").style.width = bar.px + "px"; $("scaleText").textContent = bar.text; $("zoomText").textContent = zoomText(app.cam);
}

// the next moment of an animated map: only when what was just drawn has something moving in it
function again() {
  clearTimeout(animTimer);
  if (!app.animated || !stats.moving) return;
  animTimer = setTimeout(() => { animStale = true; redraw(); }, pauseOf(drawnMs, gauge.last ? gauge.last.ms : undefined));   // the gauge's figure, once the view has been measured
}

function drawSelection(o) {
  const all = app.selectedAll(), sel = all.length === 1 ? all[0] : null;
  if (!all.length) return;
  const picked = new Set(app.selection);
  const seen = { ...app.env, ppm: app.cam.ppm };   // as it is on the sheet at this zoom: a marker is a pin, a handle has a size
  const box = (thing, pad) => { const b = TYPES[thing.type].bounds(thing, seen); if (b[0] > b[2] || b[1] > b[3]) return; const p = app.toScreen(b[0], b[1]), q = app.toScreen(b[2], b[3]); ctx.strokeRect(p[0] - pad, p[1] - pad, q[0] - p[0] + pad * 2, q[1] - p[1] + pad * 2); };
  if (all.length === 2) { drawRoute(app, o, all[0], all[1]); o.reset(); }   // the way from the one to the other, by road
  ctx.strokeStyle = o.mark; ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]);
  for (const thing of all) box(thing, 3);
  ctx.lineWidth = 1; ctx.setLineDash([2, 3]);   // what is part of them, and so moves with them
  for (const root of rootsOf(app.store.doc, app.selection)) for (const d of descendantsOf(app.store.doc, root.id)) if (!picked.has(d.id)) box(d, 2);
  ctx.setLineDash([]); ctx.lineWidth = 1.5;
  for (const thing of all) {   // the edges that join its points, as they are drawn: a fill of stamps shows no outline of its own
    const entry = TYPES[thing.type];
    if (!entry.path) continue;
    const path = entry.path(thing);
    ctx.beginPath();
    path.pts.forEach((p, i) => { const s = app.toScreen(p[0], p[1]); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); });
    if (path.closed) ctx.closePath();
    ctx.stroke();
  }
  if (sel) {   // its links (core/links.js): a dotted line to each thing it is linked with
    const doc = app.store.doc, at = thing => app.toScreen(...TYPES[thing.type].centre(thing, app.env)), a = at(sel);
    ctx.lineWidth = 1.5; ctx.setLineDash([2, 5]);
    for (const l of linksOf(doc, app.env, sel.id)) { const b = at(doc.objects[l.other]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.beginPath(); ctx.arc(b[0], b[1], 3, 0, Math.PI * 2); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  ctx.lineWidth = 1.2;
  const entry = sel && TYPES[sel.type];
  if (sel && entry.handles && app.tool === select) entry.handles(sel).forEach((p, i) => {
    const s = app.toScreen(p[0], p[1]), r = i === app.point ? 4.5 : 3.5;
    ctx.fillStyle = i === app.point ? o.mark : "#fff"; ctx.fillRect(s[0] - r, s[1] - r, r * 2, r * 2); ctx.strokeRect(s[0] - r, s[1] - r, r * 2, r * 2);
  });
}

// FIT: the whole active sheet fills the view (used when entering an embedded level from overworld scale)
function fitSheet() {
  const objs = Object.values(app.sheet.objects);
  if (!objs.length) { Object.assign(app.cam, createCamera()); return redraw(true); }
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const o of objs) { const b = TYPES[o.type].bounds(o, app.env); box[0] = Math.min(box[0], b[0]); box[1] = Math.min(box[1], b[1]); box[2] = Math.max(box[2], b[2]); box[3] = Math.max(box[3], b[3]); }
  fitBox(app.cam, size, box); redraw(true);
}
// FIT: the selected things and their parts fill the view; with nothing selected, the whole map does
function fitAll() {
  const all = app.selectedAll(), objs = all.length ? [...new Set(all.flatMap(o => [o, ...descendantsOf(app.store.doc, o.id)]))] : Object.values(app.sheet.objects);
  if (!objs.length) { Object.assign(app.cam, createCamera()); return redraw(true); }
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const o of objs) { const b = TYPES[o.type].bounds(o, app.env); box[0] = Math.min(box[0], b[0]); box[1] = Math.min(box[1], b[1]); box[2] = Math.max(box[2], b[2]); box[3] = Math.max(box[3], b[3]); }
  fitBox(app.cam, size, box); redraw(true);
}

// ── panels ──
const outliner = createOutliner(app, $("outliner"), $("outlinerFilter"));
// a tool's HELP is folded away until it is asked for (the owner, 2026-12-09: "great for new users, but after a couple
// hours, it's just eating space ... make it collapsible, and collapsed by default") — and stays as it was left
$("toolHelp").open = prefs.get("help", false) === true;
$("toolHelp").addEventListener("toggle", () => prefs.set("help", $("toolHelp").open));
for (const [id, key, def] of [
  ["outlinerPane", "outlinerOpen", true],
  ["toolsPane", "toolsOpen", true],
  ["inspectorBox", "inspectorOpen", true],
  ["toolBox", "toolOpen", true],
  ["placesBox", "placesOpen", true],
  ["interiorBox", "interiorOpen", true],
  ["levelsBox", "levelsOpen", true],
  ["layersBox", "layersOpen", true],
  ["logBox", "logOpen", false]
]) {
  const el = $(id);
  if (!el) continue;
  el.open = prefs.get(key, def) === true;
  el.addEventListener("toggle", () => prefs.set(key, el.open));
}
let loggedAs = null;   // the session log as its panel shows it
function setTool(tool) {
  if (app.tool.leave) app.tool.leave(app);
  app.tool = tool; app.status(""); refresh();
}
function refresh() {
  // the tool bar has the tools of no section; a section of the side panel has its own (editor/interior.js)
  $("interior").replaceChildren(...interiorPanel(app, { tools: TOOLS, setTool, brush }).flat().filter(Boolean));
  $("tools").replaceChildren(...TOOLS.filter(t => !t.section).map(t => h("button", { class: t === app.tool ? "on" : "", title: t.name + " (" + t.hotkey.toUpperCase() + ")", onclick: () => setTool(t) }, t.name, h("kbd", {}, t.hotkey.toUpperCase()))));
  $("toolName").textContent = app.tool.name; $("toolHint").textContent = app.tool.hint;
  $("toolOptions").replaceChildren(...(app.tool.options ? app.tool.options(app) : []).flat().filter(Boolean));
  $("layers").replaceChildren(...layers(app));
  app.cursor();
  changed();
}
// the document changed: the inspector and the undo buttons follow it. (The tool's own options do not depend on the
// document, so a brush drag does not rebuild the icon grid at every stamp.)
function changed() {
  app.selection = app.selection.filter(id => app.sheet.objects[id]);   // what undo or a delete took away — or to another sheet — is no longer selected
  const all = app.selectedAll(), sel = app.selected();
  if (!app.holding) {   // a control of the inspector is being dragged: it is rebuilt when it is let go (panels.js)
    $("inspector").hidden = !all.length;
    $("inspectorBody").replaceChildren(...(all.length ? inspector(app, all) : []).flat(Infinity).filter(Boolean));
  }
  if (sel && app.point !== null && !(TYPES[sel.type].handles && app.point < TYPES[sel.type].handles(sel).length)) app.point = null;   // undo took the point away
  outliner.update();
  $("levels").replaceChildren(...levelsPanel(app).flat(Infinity).filter(Boolean));
  $("sheetName").hidden = app.level === null; $("sheetName").textContent = app.level === null ? "" : sheetName(app, app.level);
  const log = app.store.doc.log, logKey = log.length + "/" + (log.length ? log[log.length - 1].at : "") + "/" + log.filter(e => e.id && app.store.doc.objects[e.id]).length;   // the log only grows, or loses its last entries; a thing it speaks of may go
  if (logKey !== loggedAs) { loggedAs = logKey; $("log").replaceChildren(...logPanel(app).flat().filter(Boolean)); }
  $("copy").disabled = !all.length; $("paste").disabled = !app.clip;
  if (app.cameraRenderer) app.cameraRenderer.sync();
  if (app.assistant) app.assistant.sync();
  if (app.subterraneanGen) app.subterraneanGen.sync();
  redraw(true);
}

// ── the pointer ──
function eventOf(e) {
  const r = canvas.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top, [x, y] = app.toWorld(sx, sy);
  return { sx, sy, x, y, alt: e.altKey, shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, dragging: (e.buttons & 1) === 1 };
}
const guard = fn => e => { try { if (!app.store) return; fn(e); } catch (err) { fail(err); } };
const touchNav = createTouchNav({
  cam: app.cam, size, singlePan: false,
  onChange: () => redraw("cam"),
  onPinchStart: () => { panning = null; if (app.tool.leave) app.tool.leave(app); }
});

canvas.addEventListener("pointerdown", guard(e => {
  canvas.focus(); canvas.setPointerCapture(e.pointerId); tip.hide();
  const ev = eventOf(e);
  if (e.pointerType === "touch") {
    if (touchNav.down(e.pointerId, ev.sx, ev.sy)) return;
  }
  if (e.button === 1 || (e.button === 0 && (spaceDown || app.tool === pan))) { panning = { sx: ev.sx, sy: ev.sy }; canvas.style.cursor = "grabbing"; e.preventDefault(); return; }
  if (e.button === 0 && app.tool === select && !ev.shift && !ev.alt) {
    const pHit = portalHitAt(app.portalBadges, ev.sx, ev.sy);
    if (pHit && pHit.portal.targets.length) {
      const target = pHit.portal.targets[0];
      app.hoverPortal = null;
      jumpTo(app, target.id);
      app.status("Followed portal to " + sheetName(app, target.level) + ".");
      return;
    }
  }
  if (e.button === 0 && app.tool.down) app.tool.down(app, ev);
}));
canvas.addEventListener("pointermove", guard(e => {
  const ev = eventOf(e);
  app.pointer = ev;
  if (e.pointerType === "touch" && touchNav.move(e.pointerId, ev.sx, ev.sy)) return;
  if (panning) { app.panBy(ev.sx - panning.sx, ev.sy - panning.sy); panning.sx = ev.sx; panning.sy = ev.sy; return; }
  const pHit = !ev.dragging && app.tool === select ? portalHitAt(app.portalBadges, ev.sx, ev.sy) : null;
  const nextHover = pHit ? pHit.portal.id : null;
  if (nextHover !== app.hoverPortal) {
    app.hoverPortal = nextHover;
    if (!nextHover) app.cursor();
    redraw();
  }
  if (pHit) {
    tip.hide();
    canvas.style.cursor = "pointer";
    return;
  }
  tip.at(app, ev);   // a handle under the pointer says what it is
  if (app.tool.move) app.tool.move(app, ev);
  if (app.tool.overlay) redraw();
}));
const pointerEnd = guard(e => {
  if (e.pointerType === "touch" && touchNav.up(e.pointerId, e.type !== "pointerup")) return;
  if (panning) { panning = null; app.cursor(); return; }
  if (e.button === 0 && app.tool.up) app.tool.up(app, eventOf(e));
});
canvas.addEventListener("pointerup", pointerEnd);
canvas.addEventListener("pointercancel", pointerEnd);
canvas.addEventListener("pointerleave", () => { app.pointer = null; tip.hide(); redraw(); });
canvas.addEventListener("dblclick", guard(e => { if (app.tool.dbl) app.tool.dbl(app, eventOf(e)); }));
canvas.addEventListener("wheel", guard(e => {
  e.preventDefault();
  const ev = eventOf(e);
  // a tool may take the wheel for itself (the Brush, with Shift: it turns its icon). Shift makes some browsers say the
  // wheel went sideways: either way it is the wheel. Otherwise, with Shift, it turns what is selected — whatever the tool
  const rolled = { ...ev, delta: e.deltaY || e.deltaX };
  if (app.tool.wheel && app.tool.wheel(app, rolled)) return;
  if (wheelTurn(app, rolled)) return;   // Shift, and something is selected: it is turned (tools/turnbox.js)
  zoomAt(app.cam, size, ev.sx, ev.sy, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)));
  tip.at(app, ev);   // the map has moved under the pointer
  redraw("cam");
}), { passive: false });

// ── the keyboard ──
const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
window.addEventListener("keydown", guard(e => {
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === "s") { e.preventDefault(); app.files.save(); return; }
  if (mod && k === "o") { e.preventDefault(); if (app.files.confirmLoss()) app.files.open(); return; }
  if (typing(e)) return;
  if (mod && k === "z") { e.preventDefault(); if (e.shiftKey) app.store.redo(); else app.store.undo(); return; }
  if (mod && k === "y") { e.preventDefault(); app.store.redo(); return; }
  if (mod && k === "c") { if (String(window.getSelection())) return; e.preventDefault(); copy(app); changed(); return; }   // text marked on the page is the browser's to copy
  if (mod && k === "v") { e.preventDefault(); paste(app); return; }
  if (mod && k === "g") { e.preventDefault(); if (e.shiftKey) ungroup(app); else group(app); return; }
  if (mod) return;
  if (e.key === " ") { spaceDown = true; e.preventDefault(); return; }
  if (app.tool.key && app.tool.key(app, e)) { e.preventDefault(); return; }
  if (k === "f" || k === "0") { fitAll(); return; }
  if (e.key === "PageUp" || e.key === "PageDown") { e.preventDefault(); step(app, e.key === "PageUp" ? 1 : -1); return; }
  const tool = TOOLS.find(t => t.hotkey === k);
  if (tool) setTool(tool);
}));
window.addEventListener("keyup", e => { if (e.key === " ") spaceDown = false; });

// ── the bar & File menu ──
app.fileMenu = wireMenu($("fileMenu"));
app.assistant = createAssistant(app);
app.openAssistant = opts => app.assistant.open(opts);
app.cameraRenderer = createCameraRenderer(app);
app.renderCamera = (cam, opts) => app.cameraRenderer.open(cam, opts);
app.subterraneanGen = createSubterraneanGenerator(app);
app.openSubterranean = () => app.subterraneanGen.open();
app.importTnd = text => importTndText(app, text);
wireDropImport(app, $("stage"));
const syncMenuCheck = (el, on) => {
  el.checked = !!on;
  if (el.parentElement) el.parentElement.setAttribute("aria-checked", String(!!on));
};
$("copy").onclick = guard(() => { copy(app); changed(); });
$("paste").onclick = guard(() => paste(app));
$("group").onclick = guard(() => group(app));
$("ungroup").onclick = guard(() => ungroup(app));
$("svg").onclick = guard(() => exportSvg(app, size));
$("players").onclick = guard(() => exportPlayers(app));
$("renderCamera").onclick = guard(() => {
  const sel = app.selected();
  app.renderCamera(isCamera(sel) ? sel : null);
});
$("genSubterranean").onclick = guard(() => app.openSubterranean());
$("embedMap").onclick = guard(() => embedMapFile(app));
app.viewSvg = () => viewSvg(app, size);   // the same document as text, for a script
$("fit").onclick = guard(fitAll);
$("ask").onclick = guard(() => app.openAssistant());
function applyTheme(name) {
  app.palName = name === "night" ? "night" : "ink";
  if (app.env) app.pal = app.env.icons.palettes[app.palName];
  document.documentElement.dataset.theme = app.palName === "night" ? "night" : "";
  syncMenuCheck($("night"), app.palName === "night");
}
$("night").onchange = guard(e => { applyTheme(e.target.checked ? "night" : "ink"); prefs.set("theme", app.palName); refresh(); });
syncMenuCheck($("grid"), app.grid);
$("grid").onchange = guard(e => { app.grid = e.target.checked; prefs.set("grid", app.grid); syncMenuCheck($("grid"), app.grid); redraw(true); app.status(app.grid ? "1.5 m (5 ft) tactical grid on (fades in at battlemap zoom)." : "Tactical grid off."); });
$("lock").onclick = guard(() => { app.locked = !app.locked; $("lock").classList.toggle("on", app.locked); app.status(app.locked ? "Positions locked: things stay where they are; their points can still be moved." : "Positions unlocked."); });
syncMenuCheck($("animate"), app.animated);
$("animate").onchange = guard(e => { app.animated = e.target.checked; prefs.set("animated", app.animated); syncMenuCheck($("animate"), app.animated); redraw(true); });
// resizable Left/Right drawers with pull handles (row 70): narrow screens start closed
const narrow = window.innerWidth <= 960;
app.drawers = {
  left: wireDrawer({ pane: $("left"), grab: $("leftGrab"), side: "left", defaultWidth: 236, prefs, key: "left", startClosed: narrow }),
  side: wireDrawer({ pane: $("side"), grab: $("sideGrab"), side: "right", defaultWidth: 292, prefs, key: "side", startClosed: narrow })
};
$("new").onclick = guard(() => { if (app.files.confirmLoss()) app.files.fresh(); });
$("open").onclick = guard(() => { if (app.files.confirmLoss()) app.files.open(); });
$("save").onclick = guard(() => app.files.save());
$("importTnd").onclick = guard(() => importTndFile(app));
$("name").onchange = guard(e => { app.store.doc.name = e.target.value.trim() || "Untitled campaign"; app.files.touched(); });
// leaving: the session keeps the work, so the browser only asks when it could not be kept
window.addEventListener("pagehide", () => { if (app.files) app.files.keepNow(); });
window.addEventListener("beforeunload", e => { if (app.files && app.files.file.dirty && !app.files.file.kept) e.preventDefault(); });

function measure() {
  const r = $("stage").getBoundingClientRect();
  size.w = Math.max(1, Math.round(r.width)); size.h = Math.max(1, Math.round(r.height)); size.dpr = window.devicePixelRatio || 1;
  for (const c of [canvas, buffer, ghostBuffer]) { c.width = Math.round(size.w * size.dpr); c.height = Math.round(size.h * size.dpr); }
  if (app.store) redraw(true);
}
new ResizeObserver(measure).observe($("stage"));

// ── start ──
(async () => {
  const res = await fetch("icons/icons.json");
  if (!res.ok) throw new Error("could not load icons/icons.json (" + res.status + ")");
  // env: what the library's types are asked with — the icons, and the document the things are in (a name label
  // reads the name of its whole): always the one being edited
  app.env = { icons: makeIconLib(await res.json()), get doc() { return app.store ? app.store.doc : undefined; } };
  applyTheme(prefs.get("theme", "ink"));
  app.files = createFiles(app);
  $("version").textContent = "v" + VERSION;
  measure();   // before the first document: fitting it needs the canvas's real size, and the observer has not fired yet
  $("palette").replaceChildren(...palette(app, canvas));
  // What to start with: an explicit ?open=examples/crater.json (without clobbering the saved session until edited),
  // else the session kept from the last visit (unless ?reset), else an empty campaign.
  const params = new URLSearchParams(location.search), open = params.get("open");
  if (open) {
    const r = await fetch(open);
    if (!r.ok) throw new Error("could not load " + open + " (" + r.status + ")");
    app.files.show(await r.text());
  } else {
    let kept = null;
    if (!params.has("reset")) try { kept = await loadSession(); } catch (e) { fail(new Error("Could not look for the work of your last visit: " + e.message)); }
    if (kept) try { await app.files.resume(kept); if (!$("status").textContent) app.status("Picked up where you left off."); } catch (e) { kept = null; fail(new Error("The work of your last visit could not be restored: " + e.message)); }
    if (!kept) app.setDoc(createDoc());
  }
  window.tnd = app;   // for a look from the console
})().catch(fail);
