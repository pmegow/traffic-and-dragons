// core/handle.js — a HANDLE: a mark at a thing's spot that is the same size on screen at every zoom it is drawn at,
// over everything, so the thing can be found and picked when it is too small to see (a hamlet, a lone tower, on a map of
// a kingdom). A mark is { icon, px } (tables: HANDLE). It is an ATTRIBUTE of a thing, props.handle: true, false, or
// not said — then it is as its kind usually is: on for an area whose fill has a `marker` (a settlement), off for
// any other area and for a placed icon. An area shows it at its middle, an icon at its spot. A type that has one
// uses what is here and nothing else.
// How far a handle reaches in metres depends on the zoom, which a caller that has one says in env.ppm (the renderer,
// a click); without it there is no handle to bound or to hit.

// A handle GIVES WAY to the thing itself (TODO row 3; the brief: "A settlement has an icon that shows at world
// scale and disappears once the settlement itself is large enough to draw"): it is for a thing too small to see,
// so as the thing's own size on screen grows from mark.gives[0] pixels to mark.gives[1] the mark thins out and is
// gone. → how much of it there is, 0 to 1. across: the thing's own size in metres (not said: it never gives way).
export function handleShown(mark, across, ppm) {
  if (!mark || !ppm) return 0;
  if (!mark.gives || across === undefined) return 1;
  const px = across * ppm, [from, gone] = mark.gives;
  return px <= from ? 1 : px >= gone ? 0 : (gone - px) / (gone - from);
}
// how far the mark reaches from its spot, in metres at env's zoom — 0 when there is no mark or no zoom, and when
// the mark has mostly given way: what is hardly drawn is not there to click or to point at
export const handleReach = (mark, env, across) => mark && env && env.ppm && handleShown(mark, across, env.ppm) >= 0.5 ? mark.px / 2 / env.ppm : 0;
// the box b, grown to take in a handle reaching r round the spot c
export const withHandle = (b, c, r) => r ? [Math.min(b[0], c[0] - r), Math.min(b[1], c[1] - r), Math.max(b[2], c[0] + r), Math.max(b[3], c[1] + r)] : b;
// is (x, y) on a handle reaching r round the spot c
export const onHandle = (c, r, x, y, tol) => r > 0 && Math.hypot(x - c[0], y - c[1]) <= r + tol;
// draw the mark at the spot c on a painter g: px pixels at this zoom, over everything — as much of it as has not
// given way to the thing (across: the thing's own size, metres)
export function drawHandle(mark, c, g, across) {
  const alpha = handleShown(mark, across, g.ppm);
  if (alpha > 0.01) g.stamp(mark.icon, 0, c[0], c[1], mark.px / g.ppm, { alpha, top: true });
}

// what may be written in props.handle
export const isHandle = v => v === undefined || typeof v === "boolean";
// is a thing's handle on: what it says, or — when it says nothing — what is usual for its kind
export const handleOn = (said, usual) => said === undefined ? !!usual : said;
