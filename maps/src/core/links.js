// core/links.js — LINKS (TODO row 14): a link is a record of its own — from one thing, to another, and the words for
// it — stored ONCE (doc.links) and read on both ends: "opens Door A" on the switch, "opened by Switch A" on the door.
//   doc.links: { "k7": { from: "o3", to: "o5", label: "opens", back?: "opened by" } }
// It points at ids, so it survives a rename; it goes when either end is removed (core/ops.js) and comes back when
// that is undone. Its id is dealt from the same counter as a thing's ("k" + nextId), so it is never reused either.
// A RECORD, NOT BEHAVIOUR: the map opens no door. The GM sets the door's state.
// Changed by operations only (core/ops.js: link, unlink, relink). No DOM.
import { TYPES, inDoc } from "./types.js";
import { secretsOf } from "./list.js";
import { must } from "./errors.js";

export const LINK_LIMITS = { label: 60 };
export const LINK_KEYS = ["from", "to", "label", "back"];   // a link's fields, in the order they are written
const isBag = v => v !== null && typeof v === "object" && !Array.isArray(v);
const words = v => typeof v === "string" && v.length > 0 && v.length <= LINK_LIMITS.label && v === v.trim();
const wordsAre = "1 to " + LINK_LIMITS.label + " characters with no space at its ends";
export const linkNumber = id => { const n = /^k(\d+)$/.exec(id); return n ? +n[1] : Infinity; };

// Loud on a link nothing could act on. Its id is "k" and a number the id counter has passed.
export function validateLink(doc, id, link) {
  must(typeof id === "string" && /^k\d+$/.test(id), "a link's id is \"k\" and a number", { id });
  must(linkNumber(id) < doc.nextId, "a link's id is ahead of the id counter", { id, nextId: doc.nextId });
  must(isBag(link), "a link is { from, to, label, back? }", { id, link });
  const extra = Object.keys(link).filter(k => !LINK_KEYS.includes(k));
  must(!extra.length, "the format does not know this of a link", { id, fields: extra, known: LINK_KEYS });
  for (const end of ["from", "to"]) must(typeof link[end] === "string" && doc.objects[link[end]], "no object with this id", { id: link[end], [end + "Of"]: id });
  must(link.from !== link.to, "a link is between two different things", { id, from: link.from, to: link.to });
  must(words(link.label), "a link's label is " + wordsAre, { id, label: link.label });
  must(link.back === undefined || words(link.back), "a link's back (its words read from the far end) is " + wordsAre + ", or not there", { id, back: link.back });
  const twin = Object.keys(doc.links).find(k => k !== id && doc.links[k].from === link.from && doc.links[k].to === link.to && doc.links[k].label === link.label);
  must(!twin, "these two things are already linked with this label", { id, already: twin, label: link.label });
  return link;
}

// The links of one thing, as they are read FROM IT, in the order they were made:
//   → [{ id, end, other, name, words, says, gm }]
//   id: the link's; end: "from" or "to" — which end of it this thing is; other: the id of the thing at the far end;
//   name: what that is called — its name, or what it is and its id ("Thing o7");
//   words: the link's words at this end — its label at the "from" end, its `back` at the "to" end (null when it has none);
//   says: the whole of it — "opens Door A", "opened by Switch A"; with no words for the way back, "Switch A opens this";
//   gm: the far end is the GM's alone (core/list.js).
// opts.gm === false leaves those out: what may be told to the players.
export function linksOf(doc, env, id, opts = {}) {
  must(doc.objects[id], "no object with this id", { id });
  env = inDoc(env, doc);
  const isSecret = secretsOf(doc), called = o => o.meta.name || TYPES[o.type].title(o, env) + " " + o.id;
  return Object.keys(doc.links).filter(k => doc.links[k].from === id || doc.links[k].to === id).sort((a, b) => linkNumber(a) - linkNumber(b)).map(k => {
    const l = doc.links[k], end = l.from === id ? "from" : "to", other = doc.objects[end === "from" ? l.to : l.from], name = called(other);
    const said = end === "from" ? l.label : l.back || null;
    return { id: k, end, other: other.id, name, words: said, says: said ? said + " " + name : name + " " + l.label + " this", gm: isSecret(other) };
  }).filter(l => !(opts.gm === false && l.gm));
}

// the ids of the links that have this thing at either end
export const linkIdsOf = (doc, id) => Object.keys(doc.links).filter(k => doc.links[k].from === id || doc.links[k].to === id).sort((a, b) => linkNumber(a) - linkNumber(b));
