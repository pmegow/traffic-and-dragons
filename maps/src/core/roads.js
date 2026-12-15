// core/roads.js — DISTANCE BY ROAD (TODO row 34): how far it is from one place to another ALONG the ways, and how
// long that takes — not in a straight line (core/where.js: between). No DOM.
// THE NETWORK is read off the map, never stored: every thing a party can travel along (a type's `way`: a road, a
// track) is a stretch of it, and two of them are JOINED where they cross, and where the end of one is drawn up to
// the other (within TRAVEL.join sheet units of the zoom it was drawn at: where a hand stops when it means "here").
// A PLACE joins the network at the nearest point of each way: from its middle the party goes across country to a
// way, along the ways, and across country to the other place. Across country is slower (TRAVEL.rough), so the
// route is the QUICKEST, not the shortest: a road round a wood beats a line through it.
import { TYPES, inDoc } from "./types.js";
import { TRAVEL } from "./tables.js";
import { spotOf } from "./where.js";
import { secretsOf } from "./list.js";
import { sheetFor, levelOf } from "./levels.js";
import { lengthsOf } from "./outline.js";
import { boxesMeet } from "./geom.js";
import { must } from "./errors.js";

// the point of a way nearest (x, y): { d: how far off, at: metres along the way, x, y }
function nearestOn(way, x, y) {
  const pts = way.pts, lens = way.lens;
  let best = { d: Infinity, at: 0, x: pts[0][0], y: pts[0][1] };
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy;
    const t = len2 ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / len2)) : 0, px = a[0] + dx * t, py = a[1] + dy * t, d = Math.hypot(x - px, y - py);
    if (d < best.d) best = { d, at: lens[i] + (lens[i + 1] - lens[i]) * t, x: px, y: py };
  }
  return best;
}
// where two pieces cross: [t along a→b, u along c→d], or null
function crossing(a, b, c, d) {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx;
  if (!den) return null;
  const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
}
// the piece of a way from `from` metres along it to `to` (either way round), as points
function piece(way, from, to) {
  const lo = Math.min(from, to), hi = Math.max(from, to), pts = way.pts, lens = way.lens, out = [];
  const at = d => { let i = 0; while (i + 2 < lens.length && lens[i + 1] < d) i++; const len = lens[i + 1] - lens[i], t = len ? (d - lens[i]) / len : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]; };
  out.push(at(lo));
  for (let i = 1; i + 1 < pts.length; i++) if (lens[i] > lo && lens[i] < hi) out.push([pts[i][0], pts[i][1]]);
  out.push(at(hi));
  return from <= to ? out : out.reverse();
}

// THE NETWORK of one sheet: its ways, and on each the CUTS where it meets another — { ways: [{ id, name, word, pts,
// lens, total, width, pace, snap, bbox, cuts: [{ at, node }] }], nodes: [[x, y] …], hops: [{ p, q, metres }] } —
// hops: the gaps a party crosses on foot between ways that do not meet. Kept until a way changes.
const NETS = new WeakMap();   // the campaign's objects table → { key, net } per sheet and audience
export function networkOf(doc, env, opts = {}) {
  env = inDoc(env, doc);
  const sheet = sheetFor(doc, null, opts.level === null ? undefined : opts.level), secret = opts.gm === false ? secretsOf(doc) : () => false;
  const things = Object.values(sheet.objects).filter(o => TYPES[o.type].way && !secret(o) && TYPES[o.type].way(o));
  const slot = (opts.level || "") + "/" + (opts.gm === false ? "players" : "gm");
  let kept = NETS.get(doc);
  if (!kept) NETS.set(doc, kept = {});
  // an operation replaces the object it changes, so the same objects are the same ways
  if (kept[slot] && kept[slot].things.length === things.length && kept[slot].things.every((o, i) => o === things[i])) return kept[slot].net;
  const nodes = [];
  const nodeAt = (x, y, tol) => { let i = nodes.findIndex(n => Math.hypot(n[0] - x, n[1] - y) <= tol); if (i < 0) i = nodes.push([x, y]) - 1; return i; };
  const ways = things.map(o => {
    const w = TYPES[o.type].way(o), lens = lengthsOf(w.path), pts = w.path.pts;
    return { id: o.id, name: o.meta.name || null, word: TYPES[o.type].title(o, env), pts, lens, total: lens.at(-1), width: w.width, pace: w.pace, snap: TRAVEL.join * w.drawnAt, bbox: w.path.bbox, cuts: [] };
  });
  const reach = (a, b) => (a.width + b.width) / 2 + Math.max(a.snap, b.snap);   // how near two ways are joined
  for (const w of ways) for (const at of [0, w.total]) { const p = at ? w.pts.at(-1) : w.pts[0]; w.cuts.push({ at, node: nodeAt(p[0], p[1], w.width / 2 + w.snap) }); }
  for (let i = 0; i < ways.length; i++) for (let j = 0; j < ways.length; j++) {
    const a = ways[i], b = ways[j], tol = reach(a, b);
    if (i === j || !boxesMeet([a.bbox[0] - tol, a.bbox[1] - tol, a.bbox[2] + tol, a.bbox[3] + tol], b.bbox)) continue;
    // an END of a drawn up to b: b is cut there, at the node the end is
    for (const end of [a.cuts[0], a.cuts[1]]) {
      const p = nodes[end.node], near = nearestOn(b, p[0], p[1]);
      if (near.d <= tol) b.cuts.push({ at: near.at, node: end.node });
    }
    if (j < i) continue;
    // where they CROSS: both are cut there
    for (let k = 0; k + 1 < a.pts.length; k++) for (let m = 0; m + 1 < b.pts.length; m++) {
      const hit = crossing(a.pts[k], a.pts[k + 1], b.pts[m], b.pts[m + 1]);
      if (!hit) continue;
      const x = a.pts[k][0] + (a.pts[k + 1][0] - a.pts[k][0]) * hit[0], y = a.pts[k][1] + (a.pts[k + 1][1] - a.pts[k][1]) * hit[0], node = nodeAt(x, y, tol);
      a.cuts.push({ at: a.lens[k] + (a.lens[k + 1] - a.lens[k]) * hit[0], node });
      b.cuts.push({ at: b.lens[m] + (b.lens[m + 1] - b.lens[m]) * hit[1], node });
    }
  }
  // a GAP: a way that stops short of the others is not joined to them — but a party walks on. From each end, across
  // country to the nearest point of the few ways nearest it (TRAVEL.hops).
  const hops = [];
  for (const a of ways) for (const end of [a.cuts[0], a.cuts[1]]) {
    const p = nodes[end.node];
    const near = ways.filter(b => b !== a).map(b => ({ b, to: nearestOn(b, p[0], p[1]) })).filter(c => c.to.d > reach(a, c.b)).sort((c, d) => c.to.d - d.to.d).slice(0, TRAVEL.hops);
    for (const c of near) { const node = nodeAt(c.to.x, c.to.y, 1e-9); c.b.cuts.push({ at: c.to.at, node }); hops.push({ p: end.node, q: node, metres: c.to.d }); }
  }
  const net = { ways, nodes, hops };
  kept[slot] = { things, net };
  return net;
}

// THE ROUTE from one to the other (each a place's name, a thing's id, or a point { x, y }: core/where.js) →
//   { metres, byWay, rough, straight, hours: { mode: hours }, legs: [{ way, name, word, metres, pace, pts }], path, from, to }
//   metres: the whole way; byWay: of it, along ways; rough: of it, across country; straight: as the crow flies
//   legs:   in order — way: the id of the road followed, or null across country; pts: the points of that stretch
//   hours:  how long it takes by each way of travelling (TRAVEL.modes), at a way's pace and the rough's
// With no way that helps, it is one leg across country. opts.gm === false: ways that are the GM's alone are not used.
export function routeBetween(doc, env, from, to, opts = {}) {
  const a = spotOf(doc, env, from, opts), b = spotOf(doc, env, to, opts);
  // the sheet: the one the things asked about are on; a bare point is on the sheet of the thing it is asked with
  // (or opts.level, or the surface)
  const sheetOfSpot = s => s.id && doc.objects[s.id] ? levelOf(doc.objects[s.id]) : undefined, la = sheetOfSpot(a), lb = sheetOfSpot(b);
  const level = la !== undefined ? la : lb !== undefined ? lb : opts.level === undefined ? null : opts.level;
  must((la === undefined || la === level) && (lb === undefined || lb === level), "the two are on different sheets: there is no road from a cellar to the next town", { from: a.id, to: b.id });
  const net = networkOf(doc, env, { level, gm: opts.gm });
  // the graph: the network's nodes, the two places, and where each place comes onto each way
  const at = net.nodes.map(n => [n[0], n[1]]), edges = [];
  const A = at.push([a.x, a.y]) - 1, B = at.push([b.x, b.y]) - 1;
  const join = (p, q, metres, pace, way, lo, hi) => edges.push({ p, q, metres, cost: metres / pace, pace, way, lo, hi });
  const across = (p, q) => join(p, q, Math.hypot(at[p][0] - at[q][0], at[p][1] - at[q][1]), TRAVEL.rough, null);
  across(A, B);
  for (const hop of net.hops) join(hop.p, hop.q, hop.metres, TRAVEL.rough, null);
  net.ways.forEach((w, k) => {
    const cuts = w.cuts.slice();
    for (const place of [A, B]) {
      const near = nearestOn(w, at[place][0], at[place][1]), node = at.push([near.x, near.y]) - 1;
      cuts.push({ at: near.at, node });
      across(place, node);
    }
    cuts.sort((c, d) => c.at - d.at);
    for (let i = 0; i + 1 < cuts.length; i++) if (cuts[i].node !== cuts[i + 1].node) join(cuts[i].node, cuts[i + 1].node, cuts[i + 1].at - cuts[i].at, w.pace, k, cuts[i].at, cuts[i + 1].at);
  });
  // the quickest way through it (Dijkstra; a map's roads are few)
  const next = at.map(() => []);
  for (const e of edges) { next[e.p].push([e.q, e, false]); next[e.q].push([e.p, e, true]); }
  const cost = at.map(() => Infinity), via = at.map(() => null), done = at.map(() => false);
  cost[A] = 0;
  for (;;) {
    let n = -1;
    for (let i = 0; i < at.length; i++) if (!done[i] && cost[i] < Infinity && (n < 0 || cost[i] < cost[n])) n = i;
    if (n < 0 || n === B) break;
    done[n] = true;
    for (const [q, e, back] of next[n]) if (cost[n] + e.cost < cost[q]) { cost[q] = cost[n] + e.cost; via[q] = [n, e, back]; }
  }
  // back from B: the stretches, in order, each along one way or across country
  const steps = [];
  for (let n = B; n !== A; n = via[n][0]) steps.unshift(via[n]);
  const legs = [];
  for (const [p, e, back] of steps) {
    const w = e.way === null ? null : net.ways[e.way];
    const pts = w ? piece(w, back ? e.hi : e.lo, back ? e.lo : e.hi) : [at[p], at[back ? e.p : e.q]];
    const last = legs[legs.length - 1];
    if (!e.metres) continue;
    if (last && last.way === (w ? w.id : null)) { last.metres += e.metres; last.pts.push(...pts.slice(1).map(q => [q[0], q[1]])); }
    else legs.push({ way: w ? w.id : null, name: w ? w.name : null, word: w ? w.word : "Across country", metres: e.metres, pace: e.pace, pts: pts.map(q => [q[0], q[1]]) });
  }
  const sum = pick => legs.reduce((s, l) => s + pick(l), 0), metres = sum(l => l.metres), byWay = sum(l => l.way ? l.metres : 0);
  const hours = Object.fromEntries(Object.entries(TRAVEL.modes).map(([k, m]) => [k, sum(l => l.metres / l.pace) / (m.kmh * 1000)]));
  return { metres, byWay, rough: metres - byWay, straight: Math.hypot(b.x - a.x, b.y - a.y), hours, legs, path: legs.flatMap((l, i) => i ? l.pts.slice(1) : l.pts), from: a, to: b };
}
