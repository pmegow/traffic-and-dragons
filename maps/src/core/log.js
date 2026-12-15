// core/log.js — THE SESSION LOG (TODO row 15): doc.log, what has happened in the game, in the order it happened, each
// entry with its time. Two kinds of entry:
//   { at, id, name, state, value }   a thing's state changed (core/states.js): `value` true — it came — or false — it went
//   { at, note, id?, name? }         a note the GM (or the game) wrote down — of a thing, or of nothing
// `at`: the time, as Date.toISOString() writes it. `name`: what the thing was called THEN — the log is history: it
// keeps saying "Old Marta is dead" after she is renamed, and after she is taken off the map.
// The log is READ, NOT REWOUND: it is only ever added to (core/ops.js: a `set` that changes a state, `say`), and the
// one thing that takes an entry away is undoing the very change that wrote it (`unsay`: the last entries only).
// No DOM.
import { STATES } from "./tables.js";
import { TYPES, inDoc } from "./types.js";
import { secretsOf } from "./list.js";
import { must } from "./errors.js";

export const LOG_LIMITS = { note: 400 };
export const LOG_KEYS = ["at", "id", "name", "state", "value", "note"];   // an entry's fields, in the order they are written
const isBag = v => v !== null && typeof v === "object" && !Array.isArray(v);
const isTime = v => typeof v === "string" && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString() === v;

// when an operation happened: it says so itself (`at`), or the clock it is given does (env.now), or it is now
export function timeOf(op, env) {
  const at = op.at !== undefined ? op.at : env && env.now ? env.now() : new Date().toISOString();
  must(isTime(at), "a time is an ISO date and time, as Date.toISOString() writes it (2026-12-08T20:00:00.000Z)", { at });
  return at;
}
// what a thing is called in the log: its name, or what it is
export const nameThen = (doc, env, o) => o.meta.name || TYPES[o.type].title(o, inDoc(env, doc));

// Loud on an entry nothing could read. n: where it is in the log, for the message.
export function validateEntry(e, n) {
  must(isBag(e), "a log entry is { at, id, name, state, value } or { at, note, id?, name? }", { entry: n });
  const extra = Object.keys(e).filter(k => !LOG_KEYS.includes(k));
  must(!extra.length, "the format does not know this of a log entry", { entry: n, fields: extra, known: LOG_KEYS });
  must(isTime(e.at), "a time is an ISO date and time, as Date.toISOString() writes it (2026-12-08T20:00:00.000Z)", { entry: n, at: e.at });
  const named = typeof e.id === "string" && e.id.length > 0 && typeof e.name === "string" && e.name.length > 0;
  if (e.state !== undefined) {
    must(e.note === undefined && named, "a log entry of a state says whose it is (id, name) and has no note", { entry: n });
    must(Object.hasOwn(STATES, e.state), "unknown state", { entry: n, state: e.state, known: Object.keys(STATES) });
    must(typeof e.value === "boolean", "a log entry of a state says whether it came (true) or went (false)", { entry: n, value: e.value });
  } else {
    must(typeof e.note === "string" && e.note.length > 0 && e.note.length <= LOG_LIMITS.note && e.note === e.note.trim(), "a log entry's note is 1 to " + LOG_LIMITS.note + " characters with no space at its ends", { entry: n, note: e.note });
    must(e.value === undefined && (named || (e.id === undefined && e.name === undefined)), "a note in the log is of a thing (id and name) or of nothing (neither)", { entry: n });
  }
  return e;
}

// The log, to read: the oldest entry first.
//   → [{ n, at, id, name, state, value, note, says, there, gm }]
//   n: where it is in the log (0: the first); id, name, state, value, note: the entry's, null where it has none;
//   says: the entry in words — "Old Marta is dead.", "The party is at Ashfall.";
//   there: the thing it is of is still on the map;
//   gm: it is not for the players — it is of a thing that is the GM's alone (core/list.js), or of a thing that is gone
//       (nobody can say any more whose it was), or a note of nothing (the GM's own).
// opts.id: only what is said of this thing. opts.since: only from this time on. opts.gm === false: not the GM's.
export function logOf(doc, env, opts = {}) {
  const isSecret = secretsOf(doc);
  return doc.log.map((e, n) => {
    const o = e.id === undefined ? null : doc.objects[e.id] || null;
    const says = e.state !== undefined ? e.name + " " + STATES[e.state][e.value ? "done" : "undone"] + "."
      : e.id === undefined ? e.note : e.name + " " + e.note + (/[.!?]$/.test(e.note) ? "" : ".");
    return { n, at: e.at, id: e.id === undefined ? null : e.id, name: e.name === undefined ? null : e.name, state: e.state === undefined ? null : e.state, value: e.value === undefined ? null : e.value, note: e.note === undefined ? null : e.note, says, there: !!o, gm: !o || isSecret(o) };
  }).filter(e => (opts.id === undefined || e.id === opts.id) && (opts.since === undefined || e.at >= opts.since) && !(opts.gm === false && e.gm));
}
