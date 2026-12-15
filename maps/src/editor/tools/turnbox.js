// editor/tools/turnbox.js — TURNING what is selected, the way Illustrator does it (the owner, 2026-12-09: "we need a way
// to rotate the selection. Emulate however illustrator does it"): the pointer JUST OUTSIDE a corner of the box round
// the selection becomes a bent arrow, and a drag from there turns the selection about the box's middle. Shift holds
// the turn to steps of 45°. Used by the Select tool, beside the grips that scale (tools/scalebox.js); no DOM.
// And with ANY tool that does not take the wheel for itself, SHIFT AND THE WHEEL turn it, a notch a step (wheelTurn).
import { rootsOf } from "../../core/index.js";
import { gripsOf, frameOf } from "./scalebox.js";

const ON = 7, OUT = 24;   // pixels from a corner's grip: nearer than ON is the grip itself; the turning is as far out as OUT
const STEP = 45;          // degrees Shift holds a turn to
const NOTCH = 5;          // degrees one notch of the wheel turns it, with Shift (the Brush's icon turns as much: tools/brush.js)
// a turn as it is said: from −180 up to 180
const half = deg => { const t = ((deg + 180) % 360 + 360) % 360 - 180; return t === -180 ? 180 : t; };
const degrees = deg => (Number.isInteger(deg) ? deg : deg.toFixed(1)) + "°";

// the pointer's shape there: a bent arrow with a head at each end
export const TURN_CURSOR = "url(\"data:image/svg+xml;utf8," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'><g fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M5 17a10 10 0 0 1 12-12M5 17l-1-5M5 17l5-1M17 5l-5-1M17 5l-1 5' stroke='white' stroke-width='4.5'/><path d='M5 17a10 10 0 0 1 12-12M5 17l-1-5M5 17l5-1M17 5l-5-1M17 5l-1 5' stroke='black' stroke-width='1.8'/></g></svg>") + "\") 12 12, alias";

// the corner the pointer is just outside of — beyond its grip, away from the box — or null
export function turnAt(app, ev) {
  return gripsOf(app).find(g => {
    if (!g.hx || !g.hy) return false;
    const dx = (ev.sx - g.sx) * g.hx, dy = (ev.sy - g.sy) * g.hy;   // how far beyond the grip, each way
    return dx > -ON && dy > -ON && dx <= OUT && dy <= OUT && (dx > ON || dy > ON);
  }) || null;
}
// A TURN begun there: the point it goes round (the middle of the box), and where the pointer was when it began
export function spin(app, ev) {
  const box = frameOf(app), about = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
  return { about, from: Math.atan2(ev.y - about[1], ev.x - about[0]), done: 0 };
}
// how far the pointer has turned it by now: degrees clockwise, from −180 up to 180 — to a tenth of one, or (Shift) to steps of 45°
export function spun(s, ev) {
  const raw = (Math.atan2(ev.y - s.about[1], ev.x - s.about[0]) - s.from) * 180 / Math.PI, deg = ev.shift ? Math.round(raw / STEP) * STEP : Math.round(raw * 10) / 10;
  return half(deg);
}
// the operations that turn what is selected by `deg` from how it stood when the turn began: one for each thing
// selected (its parts go with it)
export const spinOps = (app, s, deg) => rootsOf(app.store.doc, app.selection).map(o => ({ op: "turn", id: o.id, by: deg, x: s.about[0], y: s.about[1] }));

// what is said of a turn that has been made
export const turnedSays = (deg, more = "") => "Turned " + degrees(deg) + more + ".";

// SHIFT AND THE WHEEL TURN WHAT IS SELECTED about the middle of its box (the owner, 2026-12-10: "let's just make it
// general that shift-mousewheel rotates the current selection around it's center", refined to 5° increments): a notch
// toward the user is 5° clockwise. → was the wheel taken (false: it is the zoom's — no Shift, or nothing is selected).
// A RUN of notches is ONE turn: about the middle of the box as it was when the run began (a turned shape has another
// box: notch by notch about that, it would creep across the sheet), made afresh from how the selection then stood
// (eighteen notches are exactly a quarter turn) and undone as one. Anything else done to the map, or another selection,
// ends the run.
let run = null;
export function wheelTurn(app, ev) {
  if (!ev.shift || !app.selection.length) return false;
  if (!ev.delta) return true;
  if (app.locked) { app.status("Positions are locked (Lock, in the bar): nothing was turned."); return true; }
  const key = app.selection.join(" ");
  if (!run || run.store !== app.store || run.rev !== app.store.rev || run.key !== key) {
    const box = frameOf(app);
    if (!box) { app.status("What is selected is a single point: there is nothing to turn."); return true; }
    run = { store: app.store, key, about: [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], done: 0, group: {} };
  }
  const deg = half(run.done + Math.sign(ev.delta) * NOTCH);
  if (run.done) app.store.undo();
  if (deg) app.store.apply(spinOps(app, run, deg), { group: run.group });
  run.done = deg; run.rev = app.store.rev;
  app.status(turnedSays(deg));
  app.redraw();
  return true;
}
