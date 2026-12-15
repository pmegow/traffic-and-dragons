// editor/tools/select.js — SELECT: pick a thing or several, move them, reshape one point by point, delete them, raise
// and lower them. Points follow Inkscape's node tool: double-click an edge to add a point, click a point and press
// Delete to remove it. Several follow every drawing program: Shift-click adds a thing to the selection or takes it away,
// and Shift with a drag draws a BOX: what lies wholly inside it joins the selection. The box may begin ON a thing — on
// a real map there is no empty ground, there is always the island underneath — unless that thing is selected: a drag
// that begins on what is selected moves the selection, as it does without Shift.
// A double-click on what STANDS IN a thing (a building of a town's plan) makes it a thing of its own (a type's partAt).
// SCALE (tools/scalebox.js): what is selected has a box with grips; pull a corner to scale it, the middle of a side
// to stretch it. Its parts are scaled with it.
// A GROUP (a type that `gathers`: core/types/group.js) is picked by a click on any of its parts; a second click picks
// the part itself, and while a part of a group is selected a click on another of its parts picks that. Alt-click is
// always the thing under the pointer. A box catches the group when it holds all of it — otherwise the parts it holds.
// TURN (tools/turnbox.js): just outside a corner of that box the drag turns what is selected about the box's middle.
// LOCK POSITIONS (app.locked, the Lock button): a drag does not move a thing to another place, nor scale it — a map
// that is laid out is not nudged by a careless click. Its points can still be dragged, added and removed.
import { TYPES, objectsAt, objectsIn, masksOf, stepOrder, descendantsOf, childrenOf, rootsOf, gatheredOf, razed, isCamera, cameraRay, conduitOf } from "../../core/index.js";
import { gripAt, pull, pulled, pullOps, drawGrips } from "./scalebox.js";
import { turnAt, spin, spun, spinOps, turnedSays, TURN_CURSOR } from "./turnbox.js";
import { snapOf, drawSnap } from "../snap.js";
import { takeStairs } from "../levels.js";
import { maybeRevealPartyLos } from "./fog.js";

let drag = null;
const GRAB = 8;   // pixels: how near a point or an edge counts as on it
const SLACK = 4;  // pixels a pointer may wander and it is still a click, not a drag

const visible = app => new Set(app.store.doc.layers.map(l => l.id).filter(id => !app.hidden.has(id)));
const onEdge = (app, obj, ev) => { const entry = TYPES[obj.type]; return !!entry.edge && entry.edge(obj, ev.x, ev.y).d <= GRAB / app.cam.ppm; };

// What a click on `hit` PICKS: the group it is in — or `hit` itself, when it is in none, or when what is selected is
// already inside that group (the click before picked the group, and this one goes into it).
function pickOf(app, hit) {
  if (!hit) return hit;
  const doc = app.store.doc, whole = gatheredOf(doc, hit);
  if (whole === hit) return hit;
  const inside = id => { for (let p = doc.objects[id] && doc.objects[doc.objects[id].parent]; p; p = doc.objects[p.parent]) if (p === whole) return true; return false; };
  return app.selection.some(inside) ? hit : whole;
}

// one step up (+1) or down (−1) among the things each is stacked with. Several go as one undo step, the one in front
// first (so those behind it have room to follow).
export function reorder(app, objs, dir) {
  const group = {};
  let stepped = 0;
  for (const o of [].concat(objs).sort((a, b) => (b.order - a.order) * dir)) {
    const order = stepOrder(app.store.doc, app.store.doc.objects[o.id], dir, app.env);
    if (order === null) continue;
    app.store.apply({ op: "set", id: o.id, changes: { order } }, { group });
    stepped++;
  }
  if (!stepped) app.status(dir > 0 ? "Nothing above to pass." : "Nothing beneath to pass.");
}

// remove a thing or several; `parts` takes everything that is part of them too. Said, because parts are not always in view.
export function remove(app, objs, parts) {
  const doc = app.store.doc, all = [].concat(objs), ids = all.map(o => o.id);
  const roots = rootsOf(doc, ids), n = new Set(roots.flatMap(o => descendantsOf(doc, o.id).map(d => d.id)).filter(id => !ids.includes(id))).size;
  // A BUILDING OF A TOWN is not removed: its lot is left empty (core/town.js: razed), or the plan would build the
  // same house there again at once. What is inside it goes with it. Deleting the lot removes it.
  const lots = new Map(all.map(o => [o.id, razed(doc, o)]).filter(([, changes]) => changes));
  // what goes with its parts: everything, when that was asked — and always a thing that is nothing but its parts (a
  // group: a type that `gathers`), and a building that is razed. A thing that goes with a selected whole is not
  // asked for again: it would fail.
  const takes = o => !!parts || !!TYPES[o.type].gathers || lots.has(o.id);
  const gone = new Set(all.filter(takes).flatMap(o => descendantsOf(doc, o.id).map(d => d.id)));
  const ops = [];
  for (const o of all) {
    if (gone.has(o.id)) continue;
    if (!lots.has(o.id)) { ops.push({ op: "remove", id: o.id, parts: takes(o) }); continue; }
    for (const part of childrenOf(doc, o.id)) ops.push({ op: "remove", id: part.id, parts: true });
    ops.push({ op: "set", id: o.id, changes: lots.get(o.id) });
  }
  app.store.apply(ops);
  const left = [...lots.keys()].filter(id => !gone.has(id));
  app.select(left.length ? left : null);
  const went = [...gone].filter(id => !ids.includes(id)).length, kept = n - went, some = k => k + (k === 1 ? " part" : " parts");
  if (left.length) {
    return app.status((left.length === 1 ? "The building is gone" : left.length + " buildings are gone") + (went ? ", with " + some(went) : "") + ": " + (left.length === 1 ? "an empty lot is left" : "empty lots are left")
      + ", so the town builds nothing there. Draw over " + (left.length === 1 ? "it" : "them") + ", or press Delete again to give the ground back to the town. Ctrl+Z brings " + (left.length === 1 ? "the building" : "them") + " back.");
  }
  const what = all.length === 1 ? "Removed" : "Removed " + all.length + " things";
  if (n) app.status(what + (went ? " with " + some(went) : "") + "." + (kept ? " " + some(kept) + (kept === 1 ? " was kept." : " were kept.") : "") + (went ? " Ctrl+Z brings them back." : ""));
  else app.status(what + ". Ctrl+Z brings " + (all.length > 1 ? "them" : "it") + " back.");   // always said: the line before it (a building razed) is not left standing
}

export const select = {
  id: "select", name: "Select", hotkey: "q",   // the owner's, 2026-12-09 (it was V): under the left hand, beside the tools' own keys
  hint: "Click a thing to select it; Shift-click adds it to the selection or takes it away; Shift and a drag draws a box, and what lies wholly inside it is selected too (begun on a selected thing, the drag moves the selection). Drag to move what is selected; pull a grip of its box to scale it — a corner keeps its shape, the middle of a side stretches it, Alt scales it about its middle. To turn it, move just outside a corner of the box (the pointer becomes a bent arrow) and drag: it turns about the box's middle, Shift keeps to steps of 45°. Or hold Shift and roll the mouse wheel: 5° a notch, with any tool. With one thing selected: drag a point to reshape it — hold Ctrl and it snaps onto a line or an area's edge it is brought to — double-click an edge to add a point, click a point and press Delete to remove it. Double-click a building of a town to make it a thing of its own: one you can name, link, mark, give levels and furnish — Delete then takes the building away and leaves its lot empty (Delete again gives the lot back to the town). Alt-click reaches what lies underneath. Delete removes; [ and ] lower and raise. Moving a thing moves everything that is part of it (dashed boxes). Lock, in the bar, keeps things where they are: only their points move.",
  down(app, ev) {
    const sel = app.selected(), all = app.selectedAll();
    const hitsAt = () => objectsAt(app.sheet, ev.x, ev.y, 5 / app.cam.ppm, { ...app.env, ppm: app.cam.ppm }, { layers: visible(app), shown: true });   // the zoom goes with the click: a settlement's marker is a size on SCREEN
    const moving = () => ({ kind: "move", x: ev.x, y: ev.y, group: {} }), panning = () => ({ kind: "pan", sx: ev.sx, sy: ev.sy });
    if (ev.shift) {   // SEVERAL: a click adds the thing to the selection or takes it away; a drag draws a box
      const hit = pickOf(app, hitsAt()[0]);
      // on a selected thing: a drag moves the selection, a click takes the thing out of it (on release)
      if (hit && app.selection.includes(hit.id)) { drag = { ...moving(), leave: hit.id }; return; }
      drag = { kind: "box", from: [ev.x, ev.y], to: [ev.x, ev.y], sx: ev.sx, sy: ev.sy, had: [...app.selection], join: hit ? hit.id : null };
      return;
    }
    if (sel && TYPES[sel.type].handles) {
      const i = TYPES[sel.type].handles(sel).findIndex(p => { const s = app.toScreen(p[0], p[1]); return Math.hypot(s[0] - ev.sx, s[1] - ev.sy) < GRAB; });
      if (i >= 0) { app.point = i; drag = { kind: "handle", i, group: {} }; app.redraw(); return; }
    }
    const grip = all.length ? gripAt(app, ev) : null;   // a grip of the box: the pull that scales it
    if (grip) { drag = { kind: "scale", pull: pull(app, grip, ev), group: {} }; return; }
    if (all.length && turnAt(app, ev)) { drag = { kind: "turn", spin: spin(app, ev), group: {} }; return; }   // just outside a corner: the drag that turns it
    const hits = hitsAt();
    // a click on the selected shape's own edge keeps it, whatever lies on top: that is where its points are added
    const under = sel && !ev.alt && onEdge(app, sel, ev) ? sel : ev.alt && sel ? hits[(hits.indexOf(sel) + 1) % Math.max(hits.length, 1)] : hits[0];
    const pick = ev.alt ? under : pickOf(app, under);   // the group it is in; with Alt, the thing itself
    // one of several: a drag moves them all; a click that does not drag selects it alone (on release)
    if (pick && all.length > 1 && all.includes(pick)) { drag = { ...moving(), alone: pick.id }; return; }
    if (pick !== sel || app.point !== null || all.length > 1) app.select(pick ? pick.id : null);
    drag = pick ? moving() : panning();
    if (pick && pick === sel && under !== pick) drag.into = under.id;   // on the selected group again: a click that does not drag goes into it (on release)
  },
  move(app, ev) {
    if (!drag && !ev.dragging && app.cursor) { const grip = app.selection.length ? gripAt(app, ev) : null; app.cursor(grip ? grip.cursor : app.selection.length && turnAt(app, ev) ? TURN_CURSOR : null); }
    if (!drag || !ev.dragging) return;
    if (drag.kind === "scale") {
      if (app.locked) {
        if (!drag.told) { drag.told = true; app.status("Positions are locked (Lock, in the bar): nothing was scaled. Points can still be dragged."); }
        return;
      }
      const to = pulled(app, drag.pull, ev), ops = pullOps(app, drag.pull, to);
      if (!ops.length) return;
      app.store.apply(ops, { group: drag.group });
      drag.pull.done = to;
      app.status(to[0] === to[1] ? "Scaled to " + Math.round(to[0] * 100) + "%." : "Stretched to " + Math.round(to[0] * 100) + "% across, " + Math.round(to[1] * 100) + "% down.");
      return;
    }
    if (drag.kind === "turn") {
      if (app.locked) {
        if (!drag.told) { drag.told = true; app.status("Positions are locked (Lock, in the bar): nothing was turned. Points can still be dragged."); }
        return;
      }
      const deg = spun(drag.spin, ev);
      if (deg === drag.spin.done) return;
      // the turn so far is taken back and the whole turn made afresh, from how the selection stood when it began: a
      // quarter turn is then exactly a quarter turn, however many steps the drag took to get there
      if (drag.spin.done) app.store.undo();
      if (deg) app.store.apply(spinOps(app, drag.spin, deg), { group: drag.group });
      drag.spin.done = deg;
      app.status(turnedSays(deg, ev.shift ? "" : " (Shift keeps to steps of 45°)"));
      return;
    }
    if (drag.kind === "box") {   // what the box holds joins what was selected, as the box is drawn
      if (!drag.open && Math.hypot(ev.sx - drag.sx, ev.sy - drag.sy) < SLACK) return;
      drag.open = true;
      drag.to = [ev.x, ev.y];
      const held = objectsIn(app.sheet, [...drag.from, ...drag.to], { ...app.env, ppm: app.cam.ppm }, { layers: visible(app), shown: true }), ids = new Set(held.map(o => o.id));
      // a group that is wholly in the box is caught as ONE thing: its parts are not counted beside it
      const inside = held.filter(o => { const whole = gatheredOf(app.store.doc, o); return whole === o || !ids.has(whole.id); }).map(o => o.id);
      const now = [...new Set([...drag.had, ...inside])];
      if (now.join() !== app.selection.join()) app.select(now);
      drag.caught = inside.length;
      app.redraw();
      return;
    }
    if (drag.kind === "pan") { app.panBy(ev.sx - drag.sx, ev.sy - drag.sy); drag.sx = ev.sx; drag.sy = ev.sy; return; }
    if (drag.kind === "move") {
      if (ev.x === drag.x && ev.y === drag.y) return;
      if (app.locked) {   // said once a drag, not silently ignored
        if (!drag.told) { drag.told = true; app.status("Positions are locked (Lock, in the bar): nothing was moved. Points can still be dragged."); }
        return;
      }
      // each thing once: a thing selected with the whole it is part of goes with that whole
      const movedRoots = rootsOf(app.store.doc, app.selection);
      const ops = movedRoots.map(o => ({ op: "move", id: o.id, dx: ev.x - drag.x, dy: ev.y - drag.y }));
      if (!ops.length) return;
      app.store.apply(ops, { group: drag.group });
      drag.x = ev.x; drag.y = ev.y; drag.moved = true;
      // Party LOS auto-reveal along the drag (every ~1.5 m moved, grouped into the same undo step; row 109)
      const movedParty = movedRoots.find(o => o.type === "stamp" && o.props.kind === "party")
        || movedRoots.flatMap(o => descendantsOf(app.store.doc, o.id)).find(o => o.type === "stamp" && o.props.kind === "party");
      if (movedParty && app.store.doc.fog && app.store.doc.fog.enabled && app.opts.fogAutoLos) {
        drag.partyId = movedParty.id;
        const p = app.store.doc.objects[movedParty.id];
        if (p && (!drag.lastLos || Math.hypot(p.geometry.x - drag.lastLos[0], p.geometry.y - drag.lastLos[1]) >= 1.5)) {
          drag.lastLos = [p.geometry.x, p.geometry.y];
          maybeRevealPartyLos(app, { group: drag.group, partyId: movedParty.id });
        }
      }
      return;
    }
    const sel = app.selected();
    if (sel) {   // a point is dragged: with Ctrl held it goes onto the line or edge it is brought to (editor/snap.js), never its own
      const spot = snapOf(app, ev, sel.id), at = spot || ev;
      drag.spot = spot;
      app.store.apply({ op: "set", id: sel.id, changes: { geometry: TYPES[sel.type].withHandle(sel.geometry, drag.i, at.x, at.y) } }, { group: drag.group });
    }
  },
  up(app) {
    if (drag && drag.alone && !drag.moved) app.select(drag.alone);
    if (drag && drag.into && !drag.moved) { app.select(drag.into); app.status("Picked a part of the group. Click another of its parts to pick that; click elsewhere and back for the group."); }
    if (drag && drag.leave && !drag.moved) app.toggle(drag.leave);
    if (drag && drag.kind === "box" && !drag.open) { if (drag.join) app.toggle(drag.join); drag = null; return; }   // a click, not a box
    if (drag && drag.kind === "box") {
      app.status(drag.caught ? app.selection.length + (app.selection.length === 1 ? " thing selected." : " things selected.") : "Nothing lies wholly inside the box.");
      if (drag && drag.kind === "move" && drag.moved && drag.partyId) {
      maybeRevealPartyLos(app, { group: drag.group, partyId: drag.partyId });
    }
    drag = null; app.redraw();
      return;
    }
    if (drag && drag.kind === "move" && drag.moved && drag.partyId) {
      maybeRevealPartyLos(app, { group: drag.group, partyId: drag.partyId });
    }
    drag = null;
  },
  // the box being dragged; the grips of the box round what is selected; FOV cone for a selected Camera
  overlay(app, o) {
    if (drag && drag.kind === "box" && drag.open) {
      const c = o.ctx, p = app.toScreen(...drag.from), q = app.toScreen(...drag.to);
      c.fillStyle = o.mark; c.globalAlpha = 0.08; c.fillRect(p[0], p[1], q[0] - p[0], q[1] - p[1]);
      c.globalAlpha = 1; c.strokeStyle = o.mark; c.lineWidth = 1; c.setLineDash([4, 3]); c.strokeRect(p[0], p[1], q[0] - p[0], q[1] - p[1]); c.setLineDash([]);
      return;
    }
    const sel = app.selected();
    if (sel && sel.type === "stamp" && sel.props.kind === "party" && app.store.doc.fog && app.store.doc.fog.enabled && app.opts.fogAutoLos) {
      const c = o.ctx, [sx, sy] = app.toScreen(sel.geometry.x, sel.geometry.y);
      const rPx = Math.max(6, (Number(app.opts.fogLosRadius) || 18) * app.cam.ppm);
      c.save();
      c.strokeStyle = o.mark; c.globalAlpha = 0.42; c.lineWidth = 1.2; c.setLineDash([5, 5]);
      c.beginPath(); c.arc(sx, sy, rPx, 0, Math.PI * 2); c.stroke();
      c.restore();
    }
    if (isCamera(sel)) {
      const c = o.ctx, [sx, sy] = app.toScreen(sel.geometry.x, sel.geometry.y), ray = cameraRay(sel);
      const half = 36 * Math.PI / 180, len = 148;
      // Forward angle in canvas coords (atan2(fy, fx))
      const base = Math.atan2(ray.fy, ray.fx), a1 = base - half, a2 = base + half;
      c.save();
      c.beginPath();
      c.moveTo(sx, sy);
      c.arc(sx, sy, len, a1, a2);
      c.closePath();
      c.fillStyle = o.mark; c.globalAlpha = 0.11; c.fill();
      c.globalAlpha = 0.65; c.strokeStyle = o.mark; c.lineWidth = 1.4; c.setLineDash([5, 4]);
      c.beginPath();
      c.moveTo(sx, sy); c.lineTo(sx + Math.cos(a1) * len, sy + Math.sin(a1) * len);
      c.moveTo(sx, sy); c.lineTo(sx + Math.cos(a2) * len, sy + Math.sin(a2) * len);
      c.stroke();
      // Center aim line + subtle arc at edge of cone
      c.globalAlpha = 0.35; c.setLineDash([2, 4]);
      c.beginPath();
      c.moveTo(sx, sy); c.lineTo(sx + ray.fx * (len * 1.06), sy + ray.fy * (len * 1.06));
      c.stroke();
      c.setLineDash([]);
      c.beginPath();
      c.arc(sx, sy, len, a1, a2);
      c.stroke();
      c.restore();
    }
    if (app.selection.length) drawGrips(app, o);
    if (drag && drag.kind === "handle" && drag.spot) drawSnap(app, o, drag.spot);   // the point is held to this spot (Ctrl)
  },
  dbl(app, ev) {
    const sel = app.selected();
    const hit = objectsAt(app.sheet, ev.x, ev.y, 0, { ...app.env, ppm: app.cam.ppm }, { layers: visible(app), shown: true })[0];
    if (sel && hit === sel && conduitOf(sel) === null && onEdge(app, sel, ev) && TYPES[sel.type].withPoint) {
      const entry = TYPES[sel.type], at = entry.edge(sel, ev.x, ev.y);
      app.store.apply({ op: "set", id: sel.id, changes: { geometry: entry.withPoint(sel.geometry, at.i, ev.x, ev.y) } });
      app.point = at.i; app.redraw();
      return;
    }
    if (hit && takeStairs(app, hit)) return;
    if (sel && onEdge(app, sel, ev)) {
      const entry = TYPES[sel.type], at = entry.edge(sel, ev.x, ev.y);
      app.store.apply({ op: "set", id: sel.id, changes: { geometry: entry.withPoint(sel.geometry, at.i, ev.x, ev.y) } });
      app.point = at.i; app.redraw();
      return;
    }
    // what stands in the thing that was double-clicked, made a thing of its own
    const part = hit && TYPES[hit.type].partAt ? TYPES[hit.type].partAt(hit, ev.x, ev.y, { masks: masksOf(app.sheet), ppm: app.cam.ppm }) : null;
    if (!part) return;
    const [id] = app.store.apply({ op: "add", object: part });
    app.select(id);
    app.status("This " + TYPES[part.type].title(part, app.env).toLowerCase() + " is now a thing of its own, part of " + (hit.meta.name || "its " + TYPES[hit.type].title(hit, app.env).toLowerCase()) + ": name it, link it, mark it, give it levels. Ctrl+Z puts it back.");
  },
  key(app, e) {
    const all = app.selectedAll(), sel = app.selected();
    if (!all.length) return false;
    if (e.key === "Delete" || e.key === "Backspace") {
      if (!sel || app.point === null) { remove(app, all); return true; }
      const entry = TYPES[sel.type], geometry = entry.withoutPoint(sel.geometry, app.point);
      if (!geometry) { app.status("This " + entry.word + " cannot spare a point. Click away from its points and press Delete to remove it whole."); return true; }
      app.point = null;
      app.store.apply({ op: "set", id: sel.id, changes: { geometry } });
      return true;
    }
    if (e.key === "]") { reorder(app, all, 1); return true; }
    if (e.key === "[") { reorder(app, all, -1); return true; }
    if (e.key === "Escape") { app.select(null); return true; }
    return false;
  }
};
