// editor/tools/fog.js — FOG OF WAR tool (Format 13, TODO rows 66, 109):
// Paint reveal or hide circles on the current sheet, reveal a selected area/room polygon, auto-reveal line-of-sight
// from the Party marker across masonry walls, caverns & open doors, or reset fog.
// Every change goes through the undoable `fog` op; a drag stroke groups into one undo step.
import { TYPES, outlineOf, fogForSheet, markersOf, levelOf, revealPartyLosOps, MapError } from "../../core/index.js";
import { h, row, metres } from "../dom.js";

let run = null;   // { group, sx, sy } while dragging

function currentFog(app) {
  return app.store.doc.fog || { enabled: false, revealed: [] };
}

function applyFog(app, next, group) {
  app.store.apply({ op: "fog", fog: next }, group ? { group } : undefined);
}

// Reveal 360° line-of-sight fog around party marker(s) on the active sheet (row 109).
// When `force` is false, only runs if Fog of war is enabled AND Party LOS auto-reveal is toggled on.
export function maybeRevealPartyLos(app, { group, force = false, partyId } = {}) {
  if (!app.store) return false;
  const doc = app.store.doc;
  if (!force && (!doc.fog || !doc.fog.enabled || !app.opts.fogAutoLos)) return false;
  const onSheet = markersOf(doc, app.env, { kind: "party" }).filter(m => levelOf(m) === app.level);
  const targets = partyId ? onSheet.filter(m => m.id === partyId) : onSheet;
  if (!targets.length) {
    if (force) app.status("Place a Party marker on this sheet first (Marker → Party) to reveal party line of sight.");
    return false;
  }
  const radius = Math.max(2, Number(app.opts.fogLosRadius) || 18);
  const g = group || {};
  for (const m of targets) {
    try {
      const plan = revealPartyLosOps(app.store.doc, app.env, { party: m.id, radius });
      app.store.apply(plan.ops, { group: g });
    } catch (e) {
      if (!(e instanceof MapError)) throw e;
      if (force) app.status(e.reason);
      return false;
    }
  }
  if (force) {
    app.refresh();
    app.status(`Revealed ${radius} m (${Math.round(radius * 3.28084)} ft) line of sight from the party. Ctrl+Z undoes.`);
  }
  return true;
}

function drop(app, ev) {
  const f = currentFog(app);
  const r = app.opts.fogPx / app.cam.ppm;
  if (!(r > 0)) return;
  const shape = {
    x: ev.x,
    y: ev.y,
    r,
    ...(app.opts.fogMode === "hide" ? { hide: true } : {}),
    ...(app.level !== null ? { level: app.level } : {})
  };
  applyFog(app, { enabled: true, revealed: [...f.revealed, shape] }, run.group);
  run.sx = ev.sx; run.sy = ev.sy;
}

// Reveal the polygon (or bounding box) of each currently selected object on this sheet.
function revealSelected(app) {
  const objs = app.selectedAll();
  if (!objs.length) return app.status("Select an area, room, or thing first.");
  const f = currentFog(app), added = [];
  for (const o of objs) {
    let pts = null;
    if (o.geometry && Array.isArray(o.geometry.pts) && o.geometry.pts.length >= 3) {
      pts = outlineOf(o.geometry).pts;
    } else {
      const b = TYPES[o.type].bounds(o, app.env);
      if (b[0] < b[2] && b[1] < b[3]) pts = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
    }
    if (!pts || pts.length < 3) continue;
    added.push({ pts, ...(app.level !== null ? { level: app.level } : {}) });
  }
  if (!added.length) return app.status("Nothing selected has a shape to reveal.");
  applyFog(app, { enabled: true, revealed: [...f.revealed, ...added] });
  app.refresh();
  app.status("Revealed " + added.length + (added.length === 1 ? " shape." : " shapes."));
}

// Clear all revealed/hidden fog shapes on the current sheet (leaving other levels intact).
function resetSheet(app) {
  const f = currentFog(app), target = app.level;
  const kept = f.revealed.filter(s => (s.level === undefined ? null : s.level) !== target);
  applyFog(app, { enabled: f.enabled, revealed: kept });
  app.refresh();
  app.status("Fog reset on this sheet.");
}

export const fog = {
  id: "fog", name: "Fog", hotkey: "g",
  hint: "Click or drag to reveal areas through the fog of war, or switch to Hide to shroud them again. Reveal selected uncovers a room or area in one click. Toggle Preview as players to see opaque fog.",
  down(app, ev) { run = { group: {}, sx: ev.sx, sy: ev.sy }; drop(app, ev); },
  move(app, ev) {
    if (run && ev.dragging && Math.hypot(ev.sx - run.sx, ev.sy - run.sy) >= Math.max(4, app.opts.fogPx * 0.35)) drop(app, ev);
  },
  up(app) { run = null; app.refresh(); },
  leave() { run = null; },
  overlay(app, o) {
    if (!app.pointer) return;
    const { ctx } = o;
    ctx.strokeStyle = o.mark;
    ctx.lineWidth = 1.5;
    ctx.setLineDash(app.opts.fogMode === "hide" ? [3, 3] : [6, 4]);
    ctx.beginPath();
    ctx.arc(app.pointer.sx, app.pointer.sy, app.opts.fogPx, 0, Math.PI * 2);
    ctx.stroke();
    o.reset();
  },
  options(app) {
    const f = app.store ? currentFog(app) : { enabled: false, revealed: [] };
    const sizeOut = h("output", {}, metres(app.opts.fogPx / app.cam.ppm));
    const losRad = Math.max(4, Math.min(60, Number(app.opts.fogLosRadius) || 18));
    const radLabel = m => `${m} m (${Math.round(m * 3.28084)} ft)`;
    const losOut = h("output", { style: "width:auto" }, radLabel(losRad));
    return [
      h("label", { class: "layer", title: "Turn the fog of war shroud on or off for this campaign" },
        h("input", { type: "checkbox", checked: !!f.enabled, onchange: e => {
          const on = e.target.checked, grp = {};
          applyFog(app, { enabled: on, revealed: f.revealed }, grp);
          if (on && app.opts.fogAutoLos && !fogForSheet(app.store.doc.fog, app.level).length) {
            maybeRevealPartyLos(app, { group: grp });
          }
          app.refresh();
        } }),
        "Fog of war enabled"),
      h("label", { class: "layer", title: "Preview fog at player opacity (96%) instead of GM see-through (48%)" },
        h("input", { type: "checkbox", checked: !!app.opts.fogPreview, onchange: e => {
          app.opts.fogPreview = e.target.checked;
          app.redraw(true);
        } }),
        "Preview as players"),
      h("label", { class: "layer", title: "Automatically reveal wall-occluded line of sight whenever the Party marker moves or a door opens while Fog of war is enabled" },
        h("input", { type: "checkbox", checked: !!app.opts.fogAutoLos, onchange: e => {
          app.opts.fogAutoLos = e.target.checked;
          if (app.prefs) app.prefs.set("fogAutoLos", app.opts.fogAutoLos);
          app.redraw();
        } }),
        "Party LOS auto-reveal"),
      row("Sight",
        h("input", { type: "range", min: 4, max: 60, step: 1, value: losRad, title: "Party vision / torchlight radius for LOS fog reveal", oninput: e => {
          const v = +e.target.value;
          app.opts.fogLosRadius = v;
          losOut.textContent = radLabel(v);
          if (app.prefs) app.prefs.set("fogLosRadius", v);
          app.redraw();
        } }),
        losOut),
      row("Brush",
        h("button", { class: app.opts.fogMode === "reveal" ? "on" : "", onclick: () => { app.opts.fogMode = "reveal"; app.refresh(); } }, "Reveal"),
        h("button", { class: app.opts.fogMode === "hide" ? "on" : "", onclick: () => { app.opts.fogMode = "hide"; app.refresh(); } }, "Hide")),
      row("Radius",
        h("input", { type: "range", min: 12, max: 180, value: app.opts.fogPx, oninput: e => {
          app.opts.fogPx = +e.target.value;
          sizeOut.textContent = metres(app.opts.fogPx / app.cam.ppm);
          app.redraw();
        } }),
        sizeOut),
      h("div", { class: "chips" },
        h("button", { title: "Reveal wall-occluded 360° line of sight around the Party marker on this sheet", onclick: () => maybeRevealPartyLos(app, { force: true }) }, "Reveal party LOS"),
        h("button", { title: "Reveal the shape of whatever is selected", onclick: () => revealSelected(app) }, "Reveal selected"),
        h("button", { title: "Clear all revealed fog on this sheet", onclick: () => resetSheet(app) }, "Reset sheet"))
    ];
  }
};
