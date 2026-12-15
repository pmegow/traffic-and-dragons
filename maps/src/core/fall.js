// core/fall.js — WHAT FALLS on a fill when the map is animated: snow on tundra. A fill that has something falling on
// it says so in its `falls` (core/tables.js: FILLS → FALLS); a still map has nothing in the air.
//
// Nothing of it is stored and no flake is remembered from one frame to the next: where every flake is, is worked out
// from the time alone. Each layer of a fall is a LATTICE on the ground — columns a gap apart, and in every column a
// flake to every gap, each somewhere in its own cell — and the whole lattice goes down (and a little along, with the
// wind) as time passes. So a flake is always the same flake: it comes in at the top of the view and leaves at the
// bottom, and never appears or vanishes in between; and panned, it is where it was on the ground.
//
// The gap is a power of two of metres, so the lattice holds still while the zoom changes within an octave. On screen
// that gap is between half the layer's and the whole of it — so of the lattice's flakes only the share is kept that
// makes the snow as thick on the screen at every zoom.
import { hash4, boxesMeet } from "./geom.js";
import { FALLS } from "./tables.js";

const TAU = Math.PI * 2, unit = h => h / 4294967296;
const MID = 0.75;   // a lattice's gap on screen, as a share of its layer's: between a half and one, about this

// The flakes of one layer about `view` ([x0, y0, x1, y1], metres) at `ppm` pixels a metre and time t seconds:
// [{ c, k, x, y, r }] — (c, k) is which flake it is (its column, its place in the column), x, y where it is in
// metres, r its radius in pixels. layer: { gap, r: [least, most], speed, sway, alpha } in screen pixels (and pixels a
// second); salt: which layer (two layers do not fall in step); wind: how far it goes along for what it falls.
export function flakesOf(layer, salt, wind, view, ppm, t) {
  const level = Math.floor(Math.log2(layer.gap / ppm)), gap = Math.pow(2, level), keep = (gap * ppm / layer.gap) ** 2;
  const rate = layer.speed / (layer.gap * MID), across = wind * rate * t, mix = salt * 97 + level;   // gaps a second; gaps it has gone along
  const out = [];
  for (let c = Math.floor(view[0] / gap - across) - 1, c1 = Math.ceil(view[2] / gap - across) + 1; c <= c1; c++) {
    const fallen = rate * (0.75 + 0.5 * unit(hash4(c, 1, mix, 0x51))) * t;   // a column falls at its own speed
    for (let k = Math.floor(view[1] / gap - fallen) - 1, k1 = Math.ceil(view[3] / gap - fallen) + 1; k <= k1; k++) {
      if (unit(hash4(c, k, mix, 0x52)) >= keep) continue;
      const own = unit(hash4(c, k, mix, 0x53));
      out.push({
        c, k,
        x: (c + unit(hash4(c, k, mix, 0x54)) + across) * gap + layer.sway / ppm * Math.sin((t / (2.5 + 2 * own) + own) * TAU),   // it wavers as it falls
        y: (k + unit(hash4(c, k, mix, 0x55)) + fallen) * gap,
        r: layer.r[0] + (layer.r[1] - layer.r[0]) * own
      });
    }
  }
  return out;
}

// Draw what falls on the outline `path` on a painter g: nothing on a still map. Kept inside the outline, and counted
// in g.moving so whoever draws the map knows to draw it again. name: a FALLS entry.
export function drawFall(path, name, g) {
  if (g.time === null || g.time === undefined) return;
  const rule = FALLS[name], look = rule.look[g.sheet], b = path.bbox;
  const fade = g.band(Math.min(b[2] - b[0], b[3] - b[1]) * g.ppm, 30, 70, Infinity, Infinity);   // ground too small to see snow fall on has none
  if (fade <= 0.01 || !boxesMeet(b, g.view)) return;
  const reach = rule.layers.reduce((m, l) => Math.max(m, l.r[1] + l.sway), 0) / g.ppm;
  const box = [Math.max(b[0], g.view[0]) - reach, Math.max(b[1], g.view[1]) - reach, Math.min(b[2], g.view[2]) + reach, Math.min(b[3], g.view[3]) + reach];
  g.moving++;
  g.inside(path.pts, () => rule.layers.forEach((layer, i) => {
    g.dots(flakesOf(layer, i, rule.wind, box, g.ppm, g.time));
    g.paint({ fill: look.fill, fillAlpha: fade * layer.alpha, stroke: look.stroke, width: look.width, alpha: fade * layer.alpha * (look.edge === undefined ? 1 : look.edge) });
  }));
}
