// editor/tools/measure.js — MEASURE: click along a route and read its length — and, as a GM does at the table, which
// way it went and what the country is where it ends (core/where.js, core/environment.js). Nothing is added to the map.
import { metresExact as words } from "../dom.js";
import { between, environmentAt } from "../../core/index.js";

let pts = [], done = false;   // done: the route is finished and stays on screen until the next click or Escape

const lengthOf = route => route.reduce((sum, p, i) => i ? sum + Math.hypot(p[0] - route[i - 1][0], p[1] - route[i - 1][1]) : 0, 0);
// "Distance: 6 km (6,000 m) west. There: Forest — in The Hollow Wood." One leg has a direction; a route of several does not.
const spot = p => ({ x: p[0], y: p[1] });
function say(app, route) {
  if (route.length < 2) return app.status("");
  const end = spot(route[route.length - 1]), way = route.length === 2 ? between(app.store.doc, app.env, spot(route[0]), end).toward : null;
  app.status("Distance: " + words(lengthOf(route)) + (way ? " " + way : "") + (route.length > 2 ? " over " + (route.length - 1) + " legs" : "") + ". There: " + environmentAt(app.store.doc, app.env, end).text + ".");
}

export const measure = {
  id: "measure", name: "Measure", hotkey: "m",
  hint: "Click along a route to measure it; the length follows the pointer. Double-click or Enter ends the route, Backspace takes the last point back, Escape clears it. Nothing is added to the map.",
  up(app, ev) {
    if (done) { pts = []; done = false; }
    const last = pts[pts.length - 1];
    if (last) { const s = app.toScreen(last[0], last[1]); if (Math.hypot(s[0] - ev.sx, s[1] - ev.sy) < 4) return; }   // a double-click's second click adds nothing
    pts.push([ev.x, ev.y]); say(app, pts); app.redraw();
  },
  dbl(app) { if (pts.length > 1) { done = true; say(app, pts); app.redraw(); } },
  key(app, e) {
    if (e.key === "Enter" && pts.length > 1) { done = true; say(app, pts); app.redraw(); return true; }
    if (e.key === "Escape" && pts.length) { pts = []; done = false; app.status(""); app.redraw(); return true; }
    if (e.key === "Backspace" && pts.length) { pts.pop(); done = false; say(app, pts); app.redraw(); return true; }
    return false;
  },
  leave() { pts = []; done = false; },
  overlay(app, o) {
    if (!pts.length) return;
    const c = o.ctx, route = !done && app.pointer ? pts.concat([[app.pointer.x, app.pointer.y]]) : pts, scr = route.map(p => app.toScreen(p[0], p[1]));
    c.beginPath(); scr.forEach((s, i) => i ? c.lineTo(s[0], s[1]) : c.moveTo(s[0], s[1]));
    c.strokeStyle = o.mark; c.lineWidth = 1.5; c.setLineDash([6, 4]); c.stroke(); c.setLineDash([]);
    for (const s of scr.slice(0, pts.length)) { c.fillStyle = o.mark; c.beginPath(); c.arc(s[0], s[1], 3, 0, Math.PI * 2); c.fill(); }
    if (route.length < 2) return;
    const text = words(lengthOf(route)), end = scr[scr.length - 1];
    c.font = "bold 13px Georgia, serif"; c.textBaseline = "middle";
    const w = c.measureText(text).width + 12;
    c.fillStyle = "rgba(255, 255, 255, 0.92)"; c.fillRect(end[0] + 12, end[1] - 24, w, 20);
    c.strokeStyle = o.mark; c.lineWidth = 1; c.strokeRect(end[0] + 12, end[1] - 24, w, 20);
    c.fillStyle = "#2a2219"; c.fillText(text, end[0] + 18, end[1] - 13.5);
  }
};
