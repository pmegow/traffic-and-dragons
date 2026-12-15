// player/main.js — THE PLAYERS' PAGE (TODO row 20, row 65): a campaign's players' copy (core/share.js), to LOOK AT.
// Nothing here changes a campaign: there is no store, no tool, no saving. Built on the shared embeddable viewport
// (view/viewport.js): drag to move, wheel or pinch to zoom, click a thing for its name, go up and down levels.
//   play.html?map=maps/kestrel.players.json   the map: a file beside this page, on this site (never another site's)
// A file that is NOT a players' copy — a GM's campaign put here by mistake — is refused and not shown.
import { parse, makeIconLib, isPlayerCopy, isRevealed, sheetOf, levelsOf, levelOf, neighbourOf, linksOf, conduitOf, portalsOf, objectsAt, TYPES, VERSION, MapError } from "../core/index.js";
import { scaleBar } from "../view/camera.js";
import { createViewport } from "../view/viewport.js";
import { openLightbox } from "../view/lightbox.js";
import { drawPortals, portalHitAt } from "../view/portals.js";

const $ = id => document.getElementById(id);
const view = { env: null, doc: null, level: null, place: undefined, portal: null, handout: null, portalBadges: [], hoverPortal: null, sheetCams: new Map() };

function fail(e) {
  console.error(e);
  $("errorText").textContent = e instanceof MapError ? e.message : (e && e.message) || String(e);
  $("error").hidden = false;
}
window.addEventListener("error", e => fail(e.error || e.message));
window.addEventListener("unhandledrejection", e => fail(e.reason));
$("errorClose").onclick = () => { $("error").hidden = true; };
const guard = fn => e => { try { fn(e); } catch (err) { fail(err); } };
const status = text => { $("status").textContent = text || ""; };

const sheet = () => view.doc ? sheetOf(view.doc, view.level) : null;
const env = () => ({ icons: view.env.icons, doc: view.doc, ppm: vp.cam.ppm });
const called = o => o.meta.name || TYPES[o.type].title(o, env());
const levelTitle = lvl => lvl === null ? "the surface" : (view.doc.levels[lvl] ? view.doc.levels[lvl].name : lvl);

function crossLinkOf(o) {
  if (!o || !view.doc) return null;
  const here = levelOf(o);
  for (const l of linksOf(view.doc, env(), o.id, { gm: false })) {
    const other = view.doc.objects[l.other];
    if (other && levelOf(other) !== here) return { link: l, other, targetLevel: levelOf(other) };
  }
  return null;
}

function setPortal(entry) {
  view.portal = entry || null;
  const btn = $("portal");
  if (!btn) return;
  if (!entry) { btn.hidden = true; btn.textContent = ""; return; }
  const target = entry.targetLevel;
  const fromFloor = view.level === null ? 0 : view.doc.levels[view.level].floor;
  const toFloor = target === null ? 0 : view.doc.levels[target].floor;
  const arrow = toFloor < fromFloor ? "▼ " : toFloor > fromFloor ? "▲ " : "⇄ ";
  btn.textContent = arrow + (target === null ? "Exit to surface" : "Enter " + levelTitle(target));
  btn.hidden = false;
}

function setHandout(hit) {
  const imgs = hit && hit.meta && Array.isArray(hit.meta.images) ? hit.meta.images.filter(im => im.public === true) : [];
  view.handout = imgs.length ? { title: called(hit), images: imgs } : null;
  const btn = $("handout");
  if (!btn) return;
  if (!view.handout) { btn.hidden = true; btn.textContent = ""; return; }
  btn.textContent = imgs.length === 1 ? "Scene artwork" : `Scenes (${imgs.length})`;
  btn.hidden = false;
}

function followPortal(fromObj, other) {
  const fromLevel = view.level, target = levelOf(other);
  view.sheetCams.set(fromLevel, { x: vp.cam.x, y: vp.cam.y, ppm: vp.cam.ppm });
  view.level = target;
  if (target !== null) view.place = view.doc.levels[target].of;
  setPortal(null);
  setHandout(null);
  showSheet();
  const targetSheet = sheet();
  const envDoc = { icons: view.env.icons, doc: view.doc };
  const targetObjs = Object.values(targetSheet.objects).filter(x => !TYPES[x.type].gathers);
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const x of targetObjs) {
    const b = TYPES[x.type].bounds(x, envDoc);
    if (b[0] <= b[2] && b[1] <= b[3]) {
      bx0 = Math.min(bx0, b[0]); by0 = Math.min(by0, b[1]);
      bx1 = Math.max(bx1, b[2]); by1 = Math.max(by1, b[3]);
    }
  }
  const spanPx = bx0 <= bx1 ? Math.max(bx1 - bx0, by1 - by0) * vp.cam.ppm : Infinity;
  const saved = view.sheetCams.get(target);
  const [ox, oy] = TYPES[other.type].centre ? TYPES[other.type].centre(other, envDoc) : [vp.cam.x, vp.cam.y];
  const [sx, sy] = vp.toScreen(ox, oy);
  const offScreen = sx < 24 || sx > vp.size.w - 24 || sy < 24 || sy > vp.size.h - 24;
  if (target !== null && (spanPx < 110 || offScreen)) {
    vp.fit(null, { icons: view.env.icons, doc: targetSheet });
  } else if (target === null && saved && (saved.ppm < vp.cam.ppm / 2.5 || saved.ppm > vp.cam.ppm * 2.5)) {
    Object.assign(vp.cam, { x: ox, y: oy, ppm: saved.ppm });
    vp.redraw();
  } else if (offScreen) {
    Object.assign(vp.cam, { x: ox, y: oy });
    vp.redraw();
  } else {
    vp.redraw();
  }
  status("Followed " + called(fromObj) + " to " + levelTitle(target) + ".");
}

const vp = createViewport($("map"), {
  getDoc: sheet,
  renderOpts: () => ({ gm: false }),
  onError: fail,
  onFrame({ ctx, cam, size }) {
    const bar = scaleBar(cam);
    $("scaleLine").style.width = bar.px + "px";
    $("scaleText").textContent = bar.text;
    const list = portalsOf(view.doc, env(), view.level, { gm: false })
      .filter(p => isRevealed(view.doc.fog, p.x, p.y, view.level));
    view.portalBadges = drawPortals(ctx, list, vp.toScreen, size, {
      pal: view.env.icons.palettes[vp.palName],
      hoverId: view.hoverPortal,
      selectedIds: view.portal ? [view.portal.from.id] : null
    });
  },
  onTap({ sx, sy, x, y }) {
    const pHit = portalHitAt(view.portalBadges, sx, sy);
    if (pHit && pHit.portal.targets.length) {
      const fromObj = view.doc.objects[pHit.portal.id], otherObj = view.doc.objects[pHit.portal.targets[0].id];
      if (fromObj && otherObj) { view.hoverPortal = null; return followPortal(fromObj, otherObj); }
    }
    if (!isRevealed(view.doc.fog, x, y, view.level)) { setPortal(null); setHandout(null); return status(""); }
    const hit = objectsAt(sheet(), x, y, 5 / vp.cam.ppm, env(), { shown: true })[0];
    if (!hit) { setPortal(null); setHandout(null); return status(""); }
    const cross = crossLinkOf(hit);
    setPortal(cross ? { from: hit, ...cross } : null);
    setHandout(hit);
    const floors = view.level === null ? levelsOf(view.doc, hit.id).length : 0;
    if (floors) { view.place = hit.id; showSheet(); }
    const notes = hit.meta.publicNotes ? " — " + hit.meta.publicNotes : "";
    const artHint = view.handout ? " (click Scene artwork in the bar to view)" : "";
    const hint = cross
      ? ". Double-click (or use the bar button) to go to " + levelTitle(cross.targetLevel) + "."
      : floors ? ". It has " + floors + (floors === 1 ? " level" : " levels") + ": ▲ and ▼ go through them." : "";
    status(called(hit) + (hit.meta.name ? " — " + TYPES[hit.type].title(hit, env()).toLowerCase() : "") + notes + artHint + hint);
  },
  onDoubleTap({ x, y }) {
    if (!isRevealed(view.doc.fog, x, y, view.level)) return;
    const hit = objectsAt(sheet(), x, y, 5 / vp.cam.ppm, env(), { shown: true })[0];
    if (!hit) return;
    const cross = crossLinkOf(hit);
    if (cross) return followPortal(hit, cross.other);
    const dir = conduitOf(hit);
    if (dir !== null) {
      if (dir !== 0) return step(dir);
      const place = placeNow(), up = neighbourOf(view.doc, view.level, 1, place), down = neighbourOf(view.doc, view.level, -1, place);
      if (up !== undefined && down === undefined) return step(1);
      if (down !== undefined && up === undefined) return step(-1);
    }
  }
});

// ── levels: up and down in one place, staying put ──
function placeNow() {
  if (view.level !== null) return view.doc.levels[view.level].of;
  if (view.place !== undefined) return view.place;
  const places = [...new Set(levelsOf(view.doc).map(l => l.of))];
  return places.length === 1 ? places[0] : undefined;
}
function showSheet() {
  const l = view.level === null ? null : view.doc.levels[view.level], any = levelsOf(view.doc).length > 0;
  $("sheetName").hidden = !l;
  if (l) $("sheetName").textContent = l.name + " — " + Math.abs(l.floor) + (l.floor > 0 ? " above " : " below ") + called(view.doc.objects[l.of]);
  $("up").hidden = $("down").hidden = !any;
}
function step(dir) {
  const place = placeNow(), next = neighbourOf(view.doc, view.level, dir, place);
  if (next === undefined) return status(place === undefined ? "Click the place whose levels you want to see, then go up or down." : "There is no level " + (dir > 0 ? "above" : "below") + " this one.");
  view.level = next;
  if (next !== null) view.place = view.doc.levels[next].of;
  setPortal(null);
  setHandout(null);
  status(next === null ? "On the surface." : "");
  showSheet(); vp.redraw();
}

// ── the map that is shown ──
function show(text, from) {
  const notes = [], doc = parse(text, view.env, notes);
  if (notes.length) console.warn("tnd-maps2: this map was of an older format; not everything could be kept", notes);
  if (!isPlayerCopy(doc, view.env)) {
    throw new Error("This is a GM's campaign file, not a players' copy, so it was not opened (" + from + "). In the editor, “Players' copy” saves the file that belongs here: the map with everything that is the GM's taken out.");
  }
  view.doc = doc; view.level = null; view.place = undefined; view.sheetCams.clear(); setPortal(null); setHandout(null);
  document.title = doc.name; $("title").textContent = doc.name;
  $("empty").hidden = true; $("error").hidden = true; $("hud").hidden = false;
  showSheet(); vp.fit(null, { icons: view.env.icons, doc });
  status("Drag to move, wheel or pinch to zoom, click a thing for its name.");
}
async function load(map) {
  const url = new URL(map, location.href);
  if (url.origin !== location.origin) throw new Error("This page only shows maps kept on this site. The link asks for one from " + url.origin + ": it was not opened.");
  const res = await fetch(url);
  if (!res.ok) throw new Error("The map this link asks for is not here: " + map + " (" + res.status + ").");
  show(await res.text(), map);
}

window.addEventListener("keydown", guard(e => {
  if (!view.doc || e.ctrlKey || e.metaKey) return;
  if (e.key === "PageUp" || e.key === "PageDown") { e.preventDefault(); step(e.key === "PageUp" ? 1 : -1); }
  else if (e.key.toLowerCase() === "f" || e.key === "0") vp.fit(null, { icons: view.env.icons, doc: view.doc });
}));

// ── the bar ──
$("fit").onclick = guard(() => { if (view.doc) vp.fit(null, { icons: view.env.icons, doc: view.doc }); });
$("night").onclick = guard(() => {
  const next = vp.palName === "ink" ? "night" : "ink";
  vp.setPal(next);
  document.documentElement.dataset.theme = next === "night" ? "night" : "";
  $("night").classList.toggle("on", next === "night");
});
$("up").onclick = guard(() => step(1));
$("down").onclick = guard(() => step(-1));
$("portal").onclick = guard(() => { if (view.portal) followPortal(view.portal.from, view.portal.other); });
$("handout").onclick = guard(() => { if (view.handout) openLightbox(view.handout.images, 0, { title: view.handout.title }); });
$("map").addEventListener("pointermove", guard(e => {
  if (!view.doc || (e.buttons & 1)) return;
  const r = $("map").getBoundingClientRect();
  const hit = portalHitAt(view.portalBadges, e.clientX - r.left, e.clientY - r.top);
  const next = hit ? hit.portal.id : null;
  if (next !== view.hoverPortal) {
    view.hoverPortal = next;
    $("map").style.cursor = hit ? "pointer" : "";
    vp.redraw();
  }
}));
$("file").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) f.text().then(text => show(text, f.name)).catch(fail); };
$("open").onclick = () => $("file").click();

(async () => {
  const res = await fetch("icons/icons.json");
  if (!res.ok) throw new Error("could not load icons/icons.json (" + res.status + ")");
  view.env = { icons: makeIconLib(await res.json()) };
  vp.setIcons(view.env.icons);
  $("version").textContent = "v" + VERSION;
  window.tndPlay = { view, cam: vp.cam, redraw: vp.redraw, show, viewport: vp };
  const map = new URLSearchParams(location.search).get("map");
  if (map) await load(map);
})().catch(fail);
