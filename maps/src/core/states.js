// core/states.js — STATE (TODO row 15): what has HAPPENED to a thing in the game — it burned, it died, the party has
// been there — beside `props`, which is what the thing is. `state` holds the states that are so, each `true`; a state
// that is not so is not there:   state: { burned: true }
// The states there are is the STATES table. Any thing may be in any of them; which of them a type's things are
// OFFERED, and how a thing in one is DRAWN, is the type's own row (`states`, `takes`: core/types.js).
// A state is changed by a `set` operation, and every change is said in the session log (core/log.js). No DOM.
import { STATES } from "./tables.js";
import { must } from "./errors.js";

// Loud on a state the map does not know, or one that is anything but true.
export function validateState(o) {
  for (const [key, value] of Object.entries(o.state)) {
    must(Object.hasOwn(STATES, key), "unknown state", { id: o.id, state: key, known: Object.keys(STATES) });
    must(value === true, "a state is true, or not there", { id: o.id, state: key, value });
  }
}

// How a thing looks for what has happened to it: its type's rows (`rows`: { state: how, or null — not drawn }) for the
// states it is in, laid together — the alphas multiplied, the rest as the rows say. null: it looks as it is.
export function lookFrom(rows, state) {
  let look = null;
  for (const key of Object.keys(STATES)) {
    const row = state[key] === true ? rows[key] : null;
    if (!row) continue;
    look = look || { alpha: 1 };
    for (const [k, v] of Object.entries(row)) if (k === "alpha") look.alpha *= v; else look[k] = v;
  }
  return look;
}
