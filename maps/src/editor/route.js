// editor/route.js — HOW FAR APART two selected things are: in a straight line and which way (core/where.js), and BY
// ROAD — how far, along which ways, and how long it takes (core/roads.js). The route is drawn on the map while the
// two are selected. Nothing is added to the map.
import { between, routeBetween, TRAVEL } from "../core/index.js";
import { h, row, metresExact, metres } from "./dom.js";

// the route between the two selected, worked out once for each state of the map
let kept = null;
function routeOf(app, a, b) {
  const key = app.store.rev + "/" + a.id + "/" + b.id;
  if (!kept || kept.key !== key) kept = { key, route: routeBetween(app.store.doc, app.env, a.id, b.id) };
  return kept.route;
}
// "35 min", "3 h 20 min", "2.5 days" (of `day` hours of going)
function time(hours, day) {
  if (hours * 60 < 1) return "no time";
  if (hours < 1) return Math.round(hours * 60) + " min";
  if (hours > day) return (hours / day).toFixed(1) + " days";
  const mins = Math.round(hours * 12) * 5;
  return Math.floor(mins / 60) + " h" + (mins % 60 ? " " + mins % 60 + " min" : "");
}
const times = route => Object.entries(TRAVEL.modes).map(([k, m]) => time(route.hours[k], m.day) + " " + m.word).join(", ");
// the ways followed, each once, in the order they are first taken: "The King's Road, a track"
const ways = route => [...new Set(route.legs.filter(l => l.way).map(l => l.name || "a " + l.word.toLowerCase()))].join(", ");

export function apart(app, a, b) {
  const line = between(app.store.doc, app.env, a.id, b.id), route = routeOf(app, a, b), wide = { style: "width:auto; flex:1; text-align:left; white-space:normal" };
  if (!line.metres) return [];
  return [
    row("Apart", h("output", wide, metresExact(line.metres) + " " + line.toward + ", in a straight line")),
    route.byWay
      ? row("By road", h("output", { ...wide, title: "The quickest way: across country to a road, along the roads (" + ways(route) + "), and across country from them. A day is " + TRAVEL.modes.foot.day + " hours of going." },
        metresExact(route.metres) + " — " + times(route) + ". " + metres(route.byWay) + " of it by " + ways(route) + (route.rough >= 1 ? ", " + metres(route.rough) + " across country" : "") + "."))
      : row("By road", h("output", { ...wide, title: "No road or track shortens the way between them." }, "No road helps: across country, " + times(route) + "."))
  ];
}

// the route on the map: a broad pale line under a dashed one, the stretches across country dotted
export function drawRoute(app, o, a, b) {
  const route = routeOf(app, a, b), c = o.ctx;
  if (!route.byWay) return;
  for (const leg of route.legs) {
    c.beginPath();
    leg.pts.forEach((p, i) => { const s = app.toScreen(p[0], p[1]); if (i) c.lineTo(s[0], s[1]); else c.moveTo(s[0], s[1]); });
    c.lineJoin = "round"; c.lineCap = "round";
    if (leg.way) { c.setLineDash([]); c.globalAlpha = 0.28; c.lineWidth = 9; c.strokeStyle = o.mark; c.stroke(); }
    c.globalAlpha = 1; c.lineWidth = 2; c.strokeStyle = o.mark; c.setLineDash(leg.way ? [] : [2, 6]); c.stroke();
  }
  c.setLineDash([]); c.globalAlpha = 1;
}
