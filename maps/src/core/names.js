// core/names.js — A THING'S NAME, WRITTEN ON THE MAP. A thing has ONE name: meta.name. What writes it on the sheet is
// its NAME LABEL — a label that is part of the thing and has no text of its own (core/types/label.js), so it says
// whatever the thing is called and the two cannot come apart. Where it stands, how it is written and whether it is
// shown (`visible`) are the label's own. Everything here is operations to apply, or an object to add. No DOM.
import { TYPES } from "./types.js";
import { LABELS } from "./tables.js";
import { childrenOf, rootsOf } from "./query.js";
import { must, isNum } from "./errors.js";

const LIFT = 0.9;    // a name that stands over a thing: its baseline this many letter heights above the thing's top
const DROP = 0.35;   // a name that lies on a spot: its baseline this far below it, so the letters' middle is on it
const cm = v => Math.round(v * 100) / 100;
const isNameLabel = o => { const e = TYPES[o.type]; return !!e.bound && e.bound(o); };
// A name label that says NOTHING YET: its thing has no name. Every thing is given one when it is made; until the thing
// is named it is nowhere on the sheet (core/types/label.js), and is neither listed nor counted among its parts.
export const unsaid = (doc, o) => isNameLabel(o) && !(doc.objects[o.parent] && doc.objects[o.parent].meta.name);

// a thing's name labels (there may be more than one: a long river is named along its length)
export const nameLabelsOf = (doc, id) => childrenOf(doc, id).filter(isNameLabel);

// The object to add for the name label of the thing `id`: where and in what style its type says a name is written
// (TYPES: nameAs) — as the thing is seen at that zoom: a marker is a pin there — the size it looks at `scale` metres
// per sheet unit. The name label of a thing on a GM layer goes on
// that layer too, so switching the GM's layers off takes its name off the sheet with it. It is on its thing's sheet
// (core/levels.js).
export function nameLabel(doc, env, id, scale) {
  const o = doc.objects[id];
  must(o, "no object with this id", { id });
  const entry = TYPES[o.type];
  must(entry.nameAs, "a name label is the name of a thing: a " + entry.word + " has none", { id });
  must(isNum(scale) && scale > 0, "a label needs a scale (metres per sheet unit)", { scale });
  const as = entry.nameAs(o, { ...env, ppm: 1 / scale }), high = LABELS[as.style].size * scale, layer = doc.layers.find(l => l.id === o.layer);
  return { type: "label", parent: id, ...(o.level === undefined ? {} : { level: o.level }), geometry: { x: cm(as.x), y: cm(as.above ? as.y - high * LIFT : as.y + high * DROP) }, scale, props: { style: as.style }, ...(layer && layer.gm ? { layer: o.layer } : {}) };
}

// The operations that give a thing a name (null or "": none). A thing that is named and has no name label is given
// one (`scale`: the size it is to look; core: nameLabel). Asked of a name label, it is its whole that is named.
export function renameOps(doc, env, id, name, scale) {
  const o = doc.objects[id];
  must(o, "no object with this id", { id });
  if (isNameLabel(o)) return renameOps(doc, env, o.parent, name, scale);
  must(name === null || typeof name === "string", "a name is words, or null for none", { id, name });
  const said = (name || "").trim() || null, ops = [{ op: "set", id, changes: { "meta.name": said } }];
  if (said && TYPES[o.type].nameAs && !nameLabelsOf(doc, id).length) ops.push({ op: "add", object: nameLabel(doc, env, id, scale) });
  return ops;
}

// The operations that make the things `ids` part of `wholeId` (null: part of nothing). A thing named together with
// the whole it is part of stays in that whole. A LABEL made part of a thing that has no name — or has the very name
// the label says — becomes its name: the thing takes the name and the label gives up its own text. (The owner,
// 2026-12-08: "connect the name of the label and the place.") A label that says anything else is a note on the
// thing, with its own words.
export function adoptOps(doc, ids, wholeId) {
  const whole = wholeId === null ? null : doc.objects[wholeId];
  must(wholeId === null || whole, "no object with this id", { id: wholeId });
  let name = whole ? whole.meta.name : undefined;
  const ops = [];
  for (const o of rootsOf(doc, ids)) {
    if ((o.parent === undefined ? null : o.parent) === wholeId) continue;
    const text = whole && TYPES[whole.type].nameAs && o.type === "label" && typeof o.props.text === "string" ? o.props.text.trim() : null;
    if (text && (name === undefined || name === text)) {
      if (name === undefined) { ops.push({ op: "set", id: wholeId, changes: { "meta.name": text } }); name = text; }
      ops.push({ op: "set", id: o.id, changes: { parent: wholeId, "props.text": null } });
    } else ops.push({ op: "set", id: o.id, changes: { parent: wholeId } });
  }
  return ops;
}
