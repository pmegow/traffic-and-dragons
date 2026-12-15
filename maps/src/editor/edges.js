// editor/edges.js — HOW A NEW SHAPE RUNS between its points: a smooth curve through them, or straight from one to the
// next. It is the author's choice (app.opts.straight), one for every tool that lays points — but a style may have a
// way of its own (its table entry's `straight`: a building's wall is laid straight; the owner, 2026-12-10: "Masonry
// lines should default to 'straight'"). While such a style is picked the choice shown is that style's, and a choice
// made then is kept for that style alone (app.opts.edgesOf): a wall does not straighten the rivers drawn after it.
// picked: { key, entry } — what a new one will be made from: a name for it, and its table entry. No DOM.

export function straightOf(app, picked) {
  const own = (app.opts.edgesOf || {})[picked.key];
  return picked.entry.straight === undefined ? !!app.opts.straight : own === undefined ? picked.entry.straight : own;
}
export function setStraight(app, picked, straight) {
  if (picked.entry.straight === undefined) app.opts.straight = straight;
  else app.opts.edgesOf = { ...app.opts.edgesOf, [picked.key]: straight };
}
