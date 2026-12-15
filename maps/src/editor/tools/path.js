// editor/tools/path.js — drawing a PATH of points, shared by the tools that make one: an area (closed), a line, and a
// lore region (closed).
// Click to place points, or press and drag to draw freehand. Double-click or Enter finishes; Backspace takes the
// last point back; Escape abandons it. A drag that starts the path finishes it on release (a lasso).
// A CTRL+CLICK snaps its point to a line or an area's edge beside it (editor/snap.js): a wall then ends ON the wall
// it meets.
import { geom, FILLS, LINES, LORE } from "../../core/index.js";
import { h, percent } from "../dom.js";
import { make } from "../names.js";
import { snapOf, snapSays, drawSnap } from "../snap.js";
import { straightOf, setStraight } from "../edges.js";

function pathTool(spec) {
  let pts = [], press = null;   // press: { sx, sy, started: the path was empty when the button went down, free: dragging }
  const near = (app, p, sx, sy, px) => { const s = app.toScreen(p[0], p[1]); return Math.hypot(s[0] - sx, s[1] - sy) < px; };
  function finish(app) {
    const min = spec.closed ? 3 : 2;
    if (pts.length < min) { app.status("That needs at least " + min + " points."); return; }
    const id = make(app, spec.make(app, straightOf(app, spec.picked(app)) ? { pts, straight: true } : { pts }));
    pts = []; press = null;
    app.select(id);
    if (spec.made) spec.made(app, id);
  }
  return {
    id: spec.id, name: spec.name, hotkey: spec.hotkey, hint: spec.hint, options: spec.options, picked: spec.picked,
    down(app, ev) { press = { sx: ev.sx, sy: ev.sy, started: pts.length === 0, free: false }; },
    move(app, ev) {
      if (press && ev.dragging) {
        const last = pts[pts.length - 1];
        if (!press.free && Math.hypot(ev.sx - press.sx, ev.sy - press.sy) > 6) { press.free = true; if (!last || !near(app, last, press.sx, press.sy, 3)) pts.push(app.toWorld(press.sx, press.sy)); }
        if (press.free && !near(app, pts[pts.length - 1], ev.sx, ev.sy, 4)) pts.push([ev.x, ev.y]);
      }
      app.redraw();
    },
    up(app, ev) {
      if (!press) return;
      const p = press; press = null;
      if (p.free) { pts = geom.simplify(pts, 1.5 / app.cam.ppm); if (p.started) finish(app); }
      else {
        const spot = snapOf(app, ev), at = spot ? [spot.x, spot.y] : [ev.x, ev.y], s = app.toScreen(at[0], at[1]);
        if (!pts.length || !near(app, pts[pts.length - 1], s[0], s[1], 4)) { pts.push(at); if (ev.ctrl) app.status(snapSays(app, spot)); }   // a double-click's second click adds nothing
      }
      app.redraw();
    },
    dbl(app) { finish(app); },
    key(app, e) {
      if (e.key === "Enter") { finish(app); return true; }
      if (e.key === "Escape" && pts.length) { pts = []; press = null; app.redraw(); return true; }
      if (e.key === "Backspace" && pts.length) { pts.pop(); app.redraw(); return true; }
      return false;
    },
    leave() { pts = []; press = null; },
    overlay(app, o) {
      const spot = press && press.free ? null : snapOf(app, app.pointer);   // Ctrl held: where the next point will go
      if (spot) drawSnap(app, o, spot);
      if (!pts.length) return;
      const c = o.ctx, all = app.pointer && !(press && press.free) ? pts.concat([spot ? [spot.x, spot.y] : [app.pointer.x, app.pointer.y]]) : pts;
      // the shape as it will be: every edge, the closing one too, curved if it will be curved
      const shape = straightOf(app, spec.picked(app)) ? all : geom.smoothPath(all, spec.closed && all.length > 2);
      c.beginPath();
      shape.forEach((p, i) => { const s = app.toScreen(p[0], p[1]); if (i) c.lineTo(s[0], s[1]); else c.moveTo(s[0], s[1]); });
      if (spec.closed && all.length > 2) c.closePath();
      c.strokeStyle = o.mark; c.lineWidth = 1.5; c.setLineDash([]); c.stroke();
      for (const p of pts) { const s = app.toScreen(p[0], p[1]); c.fillStyle = o.mark; c.fillRect(s[0] - 2.5, s[1] - 2.5, 5, 5); }
    }
  };
}

// Curved or Straight: the author's choice — or, for a style with a way of its own, that style's (editor/edges.js)
const EDGES = { curved: { word: "Curved" }, straight: { word: "Straight" } };
const edges = (app, picked) => chips(EDGES, straightOf(app, picked) ? "straight" : "curved", k => { setStraight(app, picked, k === "straight"); app.refresh(); });
const density = app => percent("Density", app.opts.density, v => { app.opts.density = v; });
const spottiness = app => percent("Spottiness", app.opts.spottiness, v => { app.opts.spottiness = v; });
// what a new thing of stamps is given: its density, and its spottiness when there is some
const stampProps = app => app.opts.spottiness > 0 ? { density: app.opts.density, spottiness: app.opts.spottiness } : { density: app.opts.density };

const chips = (table, value, pick) => h("div", { class: "chips" }, Object.entries(table).map(([k, v]) => h("button", { class: k === value ? "on" : "", onclick: () => pick(k) }, v.word)));

export const area = pathTool({
  id: "area", name: "Area", hotkey: "a", closed: true,
  hint: "Choose what the area is flooded with, then click its corners or drag its outline. Double-click or Enter finishes. Ctrl+click snaps a corner onto a line or another area's edge beside it. A new area goes on top and clears the terrain beneath it.",
  picked: app => ({ key: "fill:" + app.opts.fill, entry: FILLS[app.opts.fill] }),
  make: (app, geometry) => ({ type: "area", geometry, props: { fill: app.opts.fill, ...stampProps(app) } }),
  options: app => [chips(FILLS, app.opts.fill, k => { app.opts.fill = k; app.refresh(); }), FILLS[app.opts.fill].stamps ? [density(app), spottiness(app)] : null, edges(app, area.picked(app))]
});

export const line = pathTool({
  id: "line", name: "Line", hotkey: "l", closed: false,
  hint: "Choose a river, a road or a wall — or trees, mountains, anything an area can hold — then click along it or drag it. Double-click or Enter finishes. Ctrl+click snaps a point onto a line or an area's edge beside it, so a wall ends on the wall it meets. A river is 25 m wide, a road 6 m, a stream 3 m, a wall 2.5 m and a track 2 m, at whatever zoom they are drawn: far out each is its line of ink, a sign wider than the thing; close in it is the thing. Any other line is as wide as it looks now and keeps that width on the map. Its Width, on the right, changes it; its Border lays something along both its sides, or keeps a bank clear. A new line goes on top and clears the terrain beneath it.",
  picked: app => ({ key: "line:" + app.opts.lineStyle, entry: LINES[app.opts.lineStyle] }),
  make: (app, geometry) => ({ type: "line", geometry, scale: 1 / app.cam.ppm, props: LINES[app.opts.lineStyle].fill ? { style: app.opts.lineStyle, ...stampProps(app) } : { style: app.opts.lineStyle } }),
  options: app => [chips(LINES, app.opts.lineStyle, k => { app.opts.lineStyle = k; app.refresh(); }), LINES[app.opts.lineStyle].fill ? [density(app), spottiness(app)] : null, edges(app, line.picked(app))]
});

// a LORE REGION (core/types/region.js): what a stretch of country is for the story. It goes on the GM's lore layer.
export const region = pathTool({
  id: "region", name: "Region", hotkey: "r", closed: true,
  hint: "Choose what the region is for the story, then click its corners or drag its outline. Double-click or Enter finishes. It lies over the country as a tint and changes nothing of it; it goes on the Lore layer, which is the GM's. Give it a name, a faction, encounters and notes on the right. A region is picked by its edge — or in the list on the left, or with Look.",
  picked: app => ({ key: "lore:" + app.opts.loreKind, entry: LORE[app.opts.loreKind] }),
  make: (app, geometry) => ({ type: "region", geometry, props: { kind: app.opts.loreKind } }),
  // said, because it would otherwise seem that nothing was made
  made(app, id) { const o = app.store.doc.objects[id], layer = app.store.doc.layers.find(l => l.id === o.layer); if (app.hidden.has(o.layer)) app.status("The region is made, and selected — but its layer (" + layer.name + ") is switched off, so it is not drawn. Switch the layer on to see it."); },
  options: app => [chips(LORE, app.opts.loreKind, k => { app.opts.loreKind = k; app.refresh(); }), edges(app, region.picked(app))]
});
