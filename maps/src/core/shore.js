// core/shore.js — SHORE RIPPLES: the lines an old map draws in the water along a coast, each a little further out and
// a little more broken than the last. A fill that has them says so in its `shore` (core/tables.js: water).
//
// A ripple is the shore's outline pushed INTO the water by a distance. Pushed in from every part of the shore, such a
// line crosses itself wherever the water is narrower than twice the push — a creek, the tip of a bay — and comes out
// on the land beyond. So every point of it is kept only if it really is that far from the WHOLE shore; what is left is
// the true ripple, in pieces: where there is no room for a ripple there is none.
import { nearPath, lengthsOf, grown } from "./outline.js";
import { boxesMeet, segmentInBox as clip } from "./geom.js";

const NEAR = 0.98;   // a ripple point must be this share of the push from every part of the shore (1 would refuse its own edge)


// The ripple of a closed path `d` metres inside it, as runs of points: [[[x, y] …] …]. A point about every `step`
// metres; only the shore in `view` ([x0, y0, x1, y1]) is worked out. `broken` leaves gaps in it, fixed to the shore
// (so they do not swim when the map is panned): { every, gap, shift } in metres along the shore — of each `every`
// metres, the first `gap` are left out, counted from `shift`.
export function shoreLines(path, d, step, view, broken) {
  const pts = path.pts, n = pts.length, lens = lengthsOf(path), runs = [], reach = grown(view, d + step);
  let twice = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) twice += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  const side = twice > 0 ? 1 : -1;   // which side of a segment the water is on
  // segment i runs from pts[i] to pts[i + 1]: its length, its direction, and its normal into the water
  const seg = i => {
    const a = pts[(i + n) % n], b = pts[(i + 1 + n) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9, ex = (b[0] - a[0]) / len, ey = (b[1] - a[1]) / len;
    return { a, b, len, ex, ey, nx: -ey * side, ny: ex * side };
  };
  let run = null, first = null, started = false;   // first: the run that began with the very first point, to be joined to the last
  const stop = () => { if (run && run.length > 1) runs.push(run); run = null; };
  // a point of the pushed-in line, `s` metres along the shore: kept if it is in the open water and not in a gap
  const put = (x, y, s) => {
    const begins = !started;
    started = true;
    if ((broken && (((s + broken.shift) % broken.every) + broken.every) % broken.every < broken.gap) || nearPath(path, x, y, d * NEAR)) return stop();
    if (!run) { run = []; if (begins) first = run; }
    run.push([x, y]);
  };
  for (const block of path.runs) {
    if (!boxesMeet(grown(block.box, d + step), view)) { stop(); started = true; continue; }
    for (let i = block.a; i < block.b; i++) {
      const before = seg(i - 1), at = seg(i), after = seg(i + 1), a = at.a;
      // the corner at a: how the line turns there, seen from the water
      const turn = c => ({ cross: (c[0].ex * c[1].ey - c[0].ey * c[1].ex) * side, dot: c[0].nx * c[1].nx + c[0].ny * c[1].ny });
      const ca = turn([before, at]), cb = turn([at, after]);
      // a corner that points OUT of the water (a bay's corner): the two sides' lines meet at one point, the mitre
      // a corner that points INTO it (a cape): the line goes round it, an arc of the push about the corner
      if (Math.abs(ca.cross) < 1e-9 && ca.dot > 0) put(a[0] + at.nx * d, a[1] + at.ny * d, lens[i]);
      else if (ca.cross > 0) { if (ca.dot > -0.999) put(a[0] + (before.nx + at.nx) * d / (1 + ca.dot), a[1] + (before.ny + at.ny) * d / (1 + ca.dot), lens[i]); else stop(); }
      else {
        const from = Math.atan2(before.ny, before.nx);
        let sweep = Math.atan2(at.ny, at.nx) - from;
        while (sweep > Math.PI) sweep -= Math.PI * 2;
        while (sweep < -Math.PI) sweep += Math.PI * 2;
        const pieces = Math.max(1, Math.ceil(Math.abs(sweep) * d / step));
        for (let k = 0; k <= pieces; k++) put(a[0] + Math.cos(from + sweep * k / pieces) * d, a[1] + Math.sin(from + sweep * k / pieces) * d, lens[i]);
      }
      // along the segment, between where its corners' joins end — and only the part of it in view
      const trim = c => c.cross > 0 && c.dot > -0.999 ? d * c.cross / (1 + c.dot) : 0;
      const t0 = trim(ca), t1 = at.len - trim(cb);
      if (t1 <= t0) continue;
      const A = [a[0] + at.nx * d, a[1] + at.ny * d], B = [at.b[0] + at.nx * d, at.b[1] + at.ny * d], seen = clip(A, B, reach);
      if (!seen) continue;
      const lo = Math.max(t0, seen[0] * at.len), hi = Math.min(t1, seen[1] * at.len);
      // points at whole steps along the SHORE (not from where the view begins), so they stay put as the map is panned
      for (let k = Math.floor((lens[i] + lo) / step) + 1; k * step < lens[i] + hi; k++) { const t = k * step - lens[i]; put(A[0] + at.ex * t, A[1] + at.ey * t, lens[i] + t); }
    }
  }
  // round to where it began: the last run and the first are one
  if (run && first && run.length) {
    if (run === first) run.push([run[0][0], run[0][1]]);
    else { const at = runs.indexOf(first); if (at >= 0) { runs[at] = run.concat(first); run = null; } }
  }
  stop();
  return runs;
}

// a length in metres rounded to a power of two, so a pattern holds still while the zoom changes within an octave
export const octave = m => Math.pow(2, Math.round(Math.log2(m)));

// Draw a fill's shore ripples for the outline `path` on a painter g. rule: { stroke, width, step, lines: [{ at,
// alpha, every, gap }] } — at: pixels in from the shore; every: pixels of line to each gap; gap: the share left out.
// The distances are pixels at every zoom, so a coast has its ripples from a continent to a harbour.
// lap: { px, every, lag } — on an animated map (g.time) each line moves in and out by px pixels every `every` seconds,
// each line `lag` of a turn behind the one outside it: the water laps at the shore.
export function drawShore(path, rule, g, alpha) {
  const b = path.bbox, across = Math.min(b[2] - b[0], b[3] - b[1]) * g.ppm;
  const lapping = rule.lap && g.time !== null && g.time !== undefined;
  rule.lines.forEach((line, k) => {
    const at = line.at + (lapping ? rule.lap.px * Math.sin((g.time / rule.lap.every - (rule.lines.length - 1 - k) * rule.lap.lag) * Math.PI * 2) : 0);
    const fade = alpha * line.alpha * g.band(across / line.at, 5, 8, Infinity, Infinity);   // a pond too small for a ripple has none
    if (fade <= 0.01) return;
    const every = octave(line.every / g.ppm);
    if (lapping) g.moving++;
    for (const run of shoreLines(path, at / g.ppm, rule.step / g.ppm, g.view, { every, gap: every * line.gap, shift: every * 0.37 * k })) {
      g.path(run, false);
      g.paint({ stroke: rule.stroke, width: rule.width, alpha: fade, round: true });
    }
  });
}
