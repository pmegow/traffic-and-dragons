// core/doc.js — the DOCUMENT: one campaign, one JSON file.
//   { app, format, name, nextId, nextOrder, layers, objects: { id: object }, links: { id: link }, levels: { id: level }, log: [] }
//   level: { name, of, floor } — another sheet at the same coordinates, of a place (core/levels.js)
//   link: { from, to, label, back? } — a record between two things (core/links.js)
//   log: the session log — what has happened in the game, each entry with its time (core/log.js)
// `state`: what has happened to the thing in the game — { burned: true } (core/states.js) — beside `props`, what it is.
//   object: { id, type, parent?, level?, layer, visible?, order, geometry, scale?, props, state, meta }
// `level`: the id of the level the thing is on; not there: it is on the surface. Its parts are on the same sheet.
// `visible: false` — the thing is not drawn on the sheet, nor is anything that is part of it (core/query.js:
// hiddenOf). It is still there: in the file, in every answer the library gives, and it still clears what it cleared.
// `parent` is the id of the object this one is PART OF (a town of its island, a house of its town): the campaign is
// a tree, and moving a thing moves its parts (core/ops.js). It says nothing about where a thing is drawn.
// ids ("o1", "o2" …) come from a counter that is saved and never goes back, so an id is never reused: a note, a link
// or the game can point at one for ever.
// THE FORMAT IS FROZEN (docs/FORMAT.md; it is FORMAT 14 now): a file written by it is read for ever. A change to what is
// stored is a new format number, an entry in MIGRATIONS that takes the format before it there, and a fixture of that
// older format in test/fixtures (test/format.test.js). What a type stores is its entry's `shape`; anything a file
// holds beyond the format is refused in words, never carried along unread.
import { LAYERS, LABELS } from "./tables.js";
import { typeOf, TYPES } from "./types.js";
import { validateLink, linkNumber, LINK_KEYS } from "./links.js";
import { validateState } from "./states.js";
import { validateEntry, LOG_KEYS } from "./log.js";
import { validateLevel, levelNumber, LEVEL_KEYS } from "./levels.js";
import { validateFog, canonicalFog } from "./fog.js";
import { STATES } from "./tables.js";
import { must, isNum, MapError } from "./errors.js";

export const APP = "tnd-maps2", FORMAT = 16;
const KEYS = ["id", "type", "parent", "level", "layer", "visible", "order", "geometry", "scale", "props", "state", "meta"];   // an object's fields, in the order they are written
// what is said ABOUT a thing, the same for every type (TODO rows 13, 66, 107): its name, the GM's notes on it,
// player-facing publicNotes (kept in players' copies), attached scene images/handouts, whether it is the GM's alone,
// its TAGS and its free FIELDS.
export const META_LIMITS = { tags: 30, tag: 40, fields: 40, key: 40, value: 400, images: 12, imageCaption: 160, imageData: 4_000_000 };
const IMAGE_KEYS = ["src", "caption", "public", "at"];
const DATA_IMG_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const isIsoTime = v => typeof v === "string" && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString() === v;
const words = (v, max) => typeof v === "string" && v.length > 0 && v.length <= max && v === v.trim();
const isMetaImage = im => isBag(im)
  && !strays(im, IMAGE_KEYS).length
  && typeof im.src === "string" && im.src.length <= META_LIMITS.imageData && DATA_IMG_RE.test(im.src)
  && (im.caption === undefined || (typeof im.caption === "string" && im.caption.length > 0 && im.caption.length <= META_LIMITS.imageCaption))
  && (im.public === undefined || im.public === true)
  && (im.at === undefined || isIsoTime(im.at));
const META = {
  name: { is: v => typeof v === "string", says: "meta.name is a string" },
  notes: { is: v => typeof v === "string", says: "meta.notes is a string" },
  publicNotes: { is: v => typeof v === "string", says: "meta.publicNotes is a string" },
  images: { is: v => Array.isArray(v) && v.length > 0 && v.length <= META_LIMITS.images && v.every(isMetaImage),
    says: "meta.images is a list of 1 to " + META_LIMITS.images + " image entries { src (png/jpeg/webp base64 data URI), caption?, public?: true, at? } (no list at all when there are none)" },
  gm: { is: v => typeof v === "boolean", says: "meta.gm is a boolean" },
  tags: { is: v => Array.isArray(v) && v.length > 0 && v.length <= META_LIMITS.tags && v.every(t => words(t, META_LIMITS.tag) && !t.includes(",")) && new Set(v).size === v.length,
    says: "meta.tags is a list of 1 to " + META_LIMITS.tags + " different tags, each 1 to " + META_LIMITS.tag + " characters with no comma and no space at its ends (no list at all when there are none)" },
  fields: { is: v => isBag(v) && Object.keys(v).length > 0 && Object.keys(v).length <= META_LIMITS.fields && Object.entries(v).every(([k, x]) => words(k, META_LIMITS.key) && typeof x === "string" && x.length > 0 && x.length <= META_LIMITS.value),
    says: "meta.fields is 1 to " + META_LIMITS.fields + " fields, each a name of 1 to " + META_LIMITS.key + " characters with no space at its ends and a text of 1 to " + META_LIMITS.value + " (no fields at all when there are none)" }
};
const TOP = ["app", "format", "name", "nextId", "nextOrder", "layers", "objects", "links", "levels", "log", "fog", "subterranean"];
function isBag(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
// the keys of `bag` the format has no place for
const strays = (bag, known) => Object.keys(bag).filter(k => !known.includes(k));

export function createDoc(name = "Untitled campaign") {
  return { app: APP, format: FORMAT, name, nextId: 1, nextOrder: 1, layers: LAYERS.map(l => ({ ...l })), objects: {}, links: {}, levels: {}, log: [] };
}


// Loud on anything a renderer or a reader could not act on. env: { icons }.
export function validateObject(doc, obj, env) {
  const entry = typeOf(obj);
  must(typeof obj.id === "string" && obj.id.length > 0, "an object needs an id", { id: obj.id });
  must(!strays(obj, KEYS).length, "an object has a field the format does not know", { id: obj.id, fields: strays(obj, KEYS) });
  must(doc.layers.some(l => l.id === obj.layer), "unknown layer", { id: obj.id, layer: obj.layer, known: doc.layers.map(l => l.id) });
  must(isNum(obj.order), "an object needs an order", { id: obj.id, order: obj.order });
  must(obj.visible === undefined || typeof obj.visible === "boolean", "visible is true or false", { id: obj.id, visible: obj.visible });
  must(isBag(obj.props) && isBag(obj.state) && isBag(obj.meta), "props, state and meta are objects", { id: obj.id });
  for (const part of ["props", "geometry", "meta"]) {
    const known = part === "meta" ? Object.keys(META) : entry.shape[part], extra = isBag(obj[part]) ? strays(obj[part], known) : [];
    must(!extra.length, "the format does not know this of " + (entry.word === "icon" ? "an " : "a ") + entry.word + "'s " + part, { id: obj.id, [part]: extra, known });
  }
  for (const [key, rule] of Object.entries(META)) must(obj.meta[key] === undefined || rule.is(obj.meta[key]), rule.says, { id: obj.id, [key]: obj.meta[key] });
  validateState(obj);
  must(obj.level === undefined || (typeof obj.level === "string" && Object.hasOwn(doc.levels, obj.level)), "no level with this id", { id: obj.id, level: obj.level, known: Object.keys(doc.levels) });
  if (obj.parent !== undefined) {
    must(typeof obj.parent === "string", "parent is the id of the object this one is part of", { id: obj.id, parent: obj.parent });
    for (let up = obj.parent, n = 0; up !== undefined; n++) {   // up the tree: it must end, and not at this object
      must(up !== obj.id && n < 100000, "a thing cannot be part of itself or of one of its own parts", { id: obj.id, parent: obj.parent });
      const p = doc.objects[up];
      must(p, "no object with this id", { id: up, parentOf: obj.id });
      up = p.parent;
    }
    must(doc.objects[obj.parent].level === obj.level, "a thing is on the sheet of what it is part of: the two are on different levels", { id: obj.id, level: obj.level === undefined ? null : obj.level, parent: obj.parent, parentLevel: doc.objects[obj.parent].level === undefined ? null : doc.objects[obj.parent].level });
  }
  entry.validate(obj, env);
  return obj;
}

export function validateDoc(doc, env) {
  must(isBag(doc) && doc.app === APP, "not a tnd-maps2 campaign file", { app: doc && doc.app });
  must(doc.format === FORMAT, "a campaign in memory is of the format this program writes", { format: doc.format, writes: FORMAT });
  must(typeof doc.name === "string" && Number.isInteger(doc.nextId) && Number.isInteger(doc.nextOrder) && Array.isArray(doc.layers) && isBag(doc.objects), "the campaign file is damaged: a top-level field is missing or of the wrong kind");
  must(!strays(doc, TOP).length, "the format does not know this field of a campaign", { fields: strays(doc, TOP) });
  must(doc.layers.every(l => isBag(l) && typeof l.id === "string" && typeof l.name === "string" && !strays(l, ["id", "name", "gm"]).length) && new Set(doc.layers.map(l => l.id)).size === doc.layers.length, "a layer is { id, name, gm? } and no two layers share an id", { layers: doc.layers });
  must(isBag(doc.links), "links is an object: the links between things, by id", { links: doc.links });
  must(isBag(doc.levels), "levels is an object: the levels of places, by id", { levels: doc.levels });
  must(Array.isArray(doc.log), "log is a list: the session log", { log: doc.log });
  doc.log.forEach(validateEntry);
  for (const [id, obj] of Object.entries(doc.objects)) {
    must(obj.id === id, "an object's id does not match its key", { key: id, id: obj && obj.id });
    validateObject(doc, obj, env);
    const n = /^o(\d+)$/.exec(id);
    must(!n || +n[1] < doc.nextId, "an object's id is ahead of the id counter", { id, nextId: doc.nextId });
  }
  for (const [id, link] of Object.entries(doc.links)) validateLink(doc, id, link);
  for (const [id, level] of Object.entries(doc.levels)) validateLevel(doc, id, level);
  if (doc.fog !== undefined) validateFog(doc, doc.fog);
  must(doc.subterranean === undefined || doc.subterranean === true, "subterranean is true, or not there", { subterranean: doc.subterranean });
  return doc;
}

// CANONICAL text: objects and links in the order they were made, the keys of each in one fixed order. The same document is
// the same bytes whatever was done and undone on the way to it, so a save is stable and a diff shows what changed.
const idNumber = id => { const n = /^o(\d+)$/.exec(id); return n ? +n[1] : Infinity; };
export function serialize(doc) {
  const objects = {};
  for (const id of Object.keys(doc.objects).sort((a, b) => idNumber(a) - idNumber(b) || (a < b ? -1 : 1))) {
    const o = doc.objects[id], out = {};
    for (const k of KEYS) if (o[k] !== undefined) out[k] = k === "meta" && o.meta && o.meta.images !== undefined
      ? { ...o.meta, images: o.meta.images.map(im => { const c = {}; for (const ik of IMAGE_KEYS) if (im[ik] !== undefined) c[ik] = im[ik]; return c; }) }
      : o[k];
    for (const k of Object.keys(o)) must(KEYS.includes(k), "an object has a field the format does not know", { id, field: k });
    objects[id] = out;
  }
  const links = {};
  for (const id of Object.keys(doc.links).sort((a, b) => linkNumber(a) - linkNumber(b) || (a < b ? -1 : 1))) {
    links[id] = {};
    for (const k of LINK_KEYS) if (doc.links[id][k] !== undefined) links[id][k] = doc.links[id][k];
  }
  const levels = {};
  for (const id of Object.keys(doc.levels).sort((a, b) => levelNumber(a) - levelNumber(b) || (a < b ? -1 : 1))) {
    levels[id] = {};
    for (const k of LEVEL_KEYS) if (doc.levels[id][k] !== undefined) levels[id][k] = doc.levels[id][k];
  }
  const log = doc.log.map(e => { const out = {}; for (const k of LOG_KEYS) if (e[k] !== undefined) out[k] = e[k]; return out; });
  const { log: _log, fog: _fog, subterranean: _sub, ...rest } = doc;   // levels before log; optional fog and subterranean after log
  return JSON.stringify({ ...rest, objects, links, levels, log, ...(doc.fog !== undefined ? { fog: canonicalFog(doc.fog) } : {}), ...(doc.subterranean === true ? { subterranean: true } : {}) });
}
// MIGRATIONS[n] takes a document of format n to format n + 1, in place. A migration SAYS what it could not carry
// over (notes: lines for the person opening the file); it never drops a thing in silence.
// THE LABEL STYLES OF FORMATS 1 TO 11, and what each became in format 12: the style, and how much larger the label is
// made (`by`: its old letter height over the new style's) so that it looks the size it did. said: what of its look
// is not carried, in words.
export const LABELS_WERE = {
  city: { style: "plank", by: 1.2, said: "large plank, its words in bold capitals" },   // 15 / 12.5
  town: { style: "plank", by: 1 },
  village: { style: "plank", by: 0.84 },                                                // 10.5 / 12.5
  banner: { style: "banner", by: 1 },
  bannerSmall: { style: "banner", by: 0.8 },                                            // 10 / 12.5
  slip: { style: "slip", by: 1 },
  slipSmall: { style: "slip", by: 0.8 },
  feature: { style: "italic", by: 1 },
  sea: { style: "italic", by: 17 / 12 },
  note: { style: "italic", by: 10 / 12 }
};
const MIGRATIONS = {
  // Format 0 was the unstable format of Milestone 1: it changed shape without notice while the program was built.
  // Its last shape is format 1's. What an earlier build left in a thing and format 1 has no place for is dropped.
  0(doc, env, notes) {
    for (const o of Object.values(isBag(doc.objects) ? doc.objects : {})) {
      const shape = isBag(o) && Object.hasOwn(TYPES, o.type) ? { ...TYPES[o.type].shape, meta: Object.keys(META) } : null;
      if (!shape) continue;   // validation says what is wrong with it
      for (const part of ["props", "geometry", "meta"]) for (const key of isBag(o[part]) ? strays(o[part], shape[part]) : []) {
        notes.push("An older build left \"" + key + "\" in the " + part + " of " + o.id + "; the format has no place for it and it was not kept.");
        delete o[part][key];
      }
    }
    if (doc.links === undefined) doc.links = {};
    if (doc.log === undefined) doc.log = [];
    doc.format = 1;
    return doc;
  },
  // Format 2 (TODO row 35): any thing may be hidden (`visible`), and a label that is part of a thing can be that
  // thing's NAME — a label with no text of its own (core/types/label.js). In format 1 a label always had text, and
  // nothing said that the "Ashfall" written beside a town was the town's name. Here they are joined: a label that
  // is part of a thing with no name, or with the very name the label says, becomes its name label, and the thing
  // takes the name. A label that says anything else stays a label of its own words. Nothing is lost by it.
  1(doc) {
    const objects = isBag(doc.objects) ? doc.objects : {};
    for (const o of Object.values(objects)) {
      if (!isBag(o) || o.type !== "label" || !isBag(o.props) || typeof o.props.text !== "string" || typeof o.parent !== "string") continue;
      const whole = objects[o.parent], text = o.props.text.trim();
      if (!isBag(whole) || whole.type === "label" || !isBag(whole.meta) || !text) continue;   // validation says what is wrong with it
      if (whole.meta.name === undefined) whole.meta.name = text;
      if (whole.meta.name === text) delete o.props.text;
    }
    doc.format = 2;
    return doc;
  },
  // Format 3 (TODO row 12): a new type of thing, the lore REGION (core/types/region.js). Nothing a format 2 file
  // holds is stored differently: only the number changes.
  2(doc) { doc.format = 3; return doc; },
  // Format 4 (TODO row 13): a thing may have tags and free fields (meta.tags, meta.fields), and a placed icon may be
  // a marker (props.kind). Nothing a format 3 file holds is stored differently: only the number changes.
  3(doc) { doc.format = 4; return doc; },
  // Format 5 (TODO row 14): `links`, always there and always empty until now, holds the links between things
  // (core/links.js). Nothing a format 4 file holds is stored differently: only the number changes.
  4(doc) { doc.format = 5; return doc; },
  // Format 6 (TODO row 15): `state` holds the states of the STATES table, each `true` (core/states.js), and `log`,
  // always there and always empty until now, is the session log (core/log.js). Until here the format did not say
  // what a state may hold: a state that is so (true) and that the table knows is kept; one that was false is the
  // same as one that is not there; anything else has no place, and that is said.
  5(doc, env, notes) {
    for (const o of Object.values(isBag(doc.objects) ? doc.objects : {})) {
      if (!isBag(o) || !isBag(o.state)) continue;   // validation says what is wrong with it
      for (const [key, value] of Object.entries(o.state)) {
        if (Object.hasOwn(STATES, key) && value === true) continue;
        if (!(Object.hasOwn(STATES, key) && value === false)) notes.push("The state \"" + key + "\" of " + o.id + " (" + JSON.stringify(value) + ") is not one the format knows, and it was not kept.");
        delete o.state[key];
      }
    }
    doc.format = 6;
    return doc;
  },
  // Format 7 (TODO row 16): a placed icon may be turned (a stamp's props.turn). Nothing a format 6 file holds is
  // stored differently: only the number changes.
  6(doc) { doc.format = 7; return doc; },
  // Format 8 (TODO row 18): `levels` — the levels of places, other sheets at the same coordinates (core/levels.js)
  // — and a thing's `level`, the level it is on. A format 7 file has no levels: everything in it is on the surface.
  7(doc) {
    const { log, ...rest } = doc;
    return { ...rest, levels: {}, log, format: 8 };
  },
  // Format 9 (TODO row 26): a new type of thing, the GROUP (core/types/group.js) — a thing with no shape of its own,
  // that is where its parts are. Nothing a format 8 file holds is stored differently: only the number changes.
  8(doc) { doc.format = 9; return doc; },
  // Format 10 (TODO row 7): a LINE may have a `border`, as an area has (core/types/line.js) — and a border may be of
  // the style `none`. Nothing a format 9 file holds is stored differently: only the number changes.
  9(doc) { doc.format = 10; return doc; },
  // Format 11 (TODO row 51): a flight of stairs may say whether it goes up or down (an area's props.goes). Nothing a
  // format 10 file holds is stored differently: only the number changes.
  10(doc) { doc.format = 11; return doc; },
  // Format 12 (TODO row 52): the label styles are FOUR — plank, banner, slip, italic. The ten there were differed
  // mostly in size, and a label has a size of its own (its `scale`). Each label takes the style its own became and
  // is scaled so that its letters are as tall as they were (LABELS_WERE). What is not carried is SAID: the large
  // plank wrote its words in bold capitals; they are now as they are written.
  11(doc, env, notes) {
    for (const o of Object.values(isBag(doc.objects) ? doc.objects : {})) {
      const was = isBag(o) && o.type === "label" && isBag(o.props) && typeof o.props.style === "string" && Object.hasOwn(LABELS_WERE, o.props.style) ? LABELS_WERE[o.props.style] : null;
      if (!was) continue;   // validation says what is wrong with it
      o.props.style = was.style;
      if (was.by !== 1 && typeof o.scale === "number") o.scale = Number((o.scale * was.by).toPrecision(12));
      if (was.said) notes.push("The label " + o.id + " was a " + was.said + ": that style is gone. It is a " + LABELS[was.style].word + " of the same size now.");
    }
    doc.format = 12;
    return doc;
  },
  // Format 13 (TODO row 66): optional `doc.fog` (stored fog-of-war) and `meta.publicNotes` (player-facing notes kept in
  // players' copies). Nothing a format 12 file holds is stored differently: only the number changes.
  12(doc) { doc.format = 13; return doc; },
  // Format 14 (TODO row 69): optional `across: true` on an `area` (rotates stair steps 90° so treads run along the
  // longest edge). Nothing a format 13 file holds is stored differently: only the number changes.
  13(doc) { doc.format = 14; return doc; },
  // Format 15 (TODO row 96): optional `subterranean: true` on the campaign (surface sheet) and on a level. Existing
  // underground levels (`floor < 0`) become subterranean on migration.
  14(doc) {
    if (isBag(doc.levels)) for (const l of Object.values(doc.levels)) if (isBag(l) && Number.isInteger(l.floor) && l.floor < 0) l.subterranean = true;
    doc.format = 15;
    return doc;
  },
  // Format 16 (TODO row 107): optional `meta.images` on any object (attached scene renders / player handouts).
  // Nothing a format 15 file holds is stored differently: only the number changes.
  15(doc) { doc.format = 16; return doc; }
};

// Read a campaign file: its text → a document of the format this program writes, migrated if it is older.
// notes: a list that is given a line for everything a migration could not carry over.
export function parse(text, env, notes = []) {
  let doc;
  try { doc = JSON.parse(text); } catch (e) { throw new MapError("the file is not JSON: " + e.message); }
  must(isBag(doc) && doc.app === APP, "not a tnd-maps2 campaign file", { app: doc && doc.app });
  must(Number.isInteger(doc.format), "the campaign file does not say what format it is", { format: doc.format });
  must(doc.format <= FORMAT, "this file was written by a newer version of tnd-maps2", { format: doc.format, reads: FORMAT });
  while (doc.format < FORMAT) {
    const up = MIGRATIONS[doc.format];
    must(up, "this file is of an older format and there is no migration for it", { format: doc.format, reads: FORMAT });
    doc = up(doc, env, notes);
  }
  return validateDoc(doc, env);
}
