// core/tip.js — WHAT A HANDLE SAYS when it is pointed at (the owner, 2026-12-08: "Hovering over a handle should pop
// up a tool tip to tell you what the handle is."). A handle (core/handle.js) is a mark the same size on screen at
// every zoom: far out, a map is a scatter of them and nothing says which is which. The tip is the thing's name,
// what it is, and what stands in it — "Ashfall — settlement, about 35 buildings". Words only. No DOM.
import { TYPES, inDoc } from "./types.js";

// doc: the document the thing is in; o: the thing
export function tipOf(doc, env, o) {
  const entry = TYPES[o.type], what = entry.title(o, inDoc(env, doc)), holds = entry.holds ? entry.holds(o) : null;
  const is = (o.meta.name ? what.toLowerCase() : what) + (holds ? ", " + holds : "");
  return o.meta.name ? o.meta.name + " — " + is : is;
}
