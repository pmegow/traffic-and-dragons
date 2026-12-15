// editor/tools/pen.js — PEN: press, draw, let go (core/pen.js: inkObject). Each stroke is a line of plain ink, kept
// as the few points that say it and curved through them; it clears nothing beneath it. Strokes follow one another
// without anything being selected, so a cliff can be hatched by hand; Ctrl+Z takes the last one back. A stroke is a
// line like any other afterwards: Select picks it, its card changes its pen, its width and its points.
import { inkObject, PENS, LINES, MapError } from "../../core/index.js";
import { h } from "../dom.js";

const STEP_PX = 3;   // the hand's stroke is noted every this many pixels
let hand = null;     // the stroke being drawn: { pts: [[x, y]…] in metres, sx, sy: where its last point is on screen }

export const pen = {
  id: "pen", name: "Pen", hotkey: "i",
  hint: "Choose a pen, then press and draw: a cliff, a border, anything the stamps do not cover. Let go and the stroke is kept, smoothed. A cliff's hachures fall to the left of the way you draw it (Flip, on its card, turns them over). Ink lies on the map and clears nothing. Ctrl+Z takes the last stroke back.",
  down(app, ev) { hand = { pts: [[ev.x, ev.y]], sx: ev.sx, sy: ev.sy }; },
  move(app, ev) {
    if (!hand || !ev.dragging || Math.hypot(ev.sx - hand.sx, ev.sy - hand.sy) < STEP_PX) return;
    hand.pts.push([ev.x, ev.y]); hand.sx = ev.sx; hand.sy = ev.sy;
    app.redraw();
  },
  up(app, ev) {
    if (!hand) return;
    const pts = hand.pts.concat([[ev.x, ev.y]]);
    hand = null;
    let made;
    try { made = inkObject(pts, { style: app.opts.penStyle, scale: 1 / app.cam.ppm }); }
    catch (e) { if (!(e instanceof MapError)) throw e; app.status("Press and drag to draw a stroke."); app.redraw(); return; }
    app.store.apply({ op: "add", object: made });
    app.status(LINES[made.props.style].word + ": a stroke of " + made.geometry.pts.length + " points (the hand drew " + pts.length + "). Ctrl+Z takes it back; Select picks it.");
    app.redraw();
  },
  key(app, e) {
    if (e.key === "Escape" && hand) { hand = null; app.redraw(); return true; }
    return false;
  },
  leave() { hand = null; },
  options: app => [h("div", { class: "chips" }, Object.entries(PENS).map(([k, v]) => h("button", { class: k === app.opts.penStyle ? "on" : "", onclick: () => { app.opts.penStyle = k; app.refresh(); } }, v.word)))],
  overlay(app, o) {
    if (!hand || hand.pts.length < 2) return;
    const c = o.ctx;
    c.beginPath();
    hand.pts.forEach((p, i) => { const s = app.toScreen(p[0], p[1]); if (i) c.lineTo(s[0], s[1]); else c.moveTo(s[0], s[1]); });
    c.strokeStyle = o.mark; c.lineWidth = Math.max(1, LINES[app.opts.penStyle].width); c.lineJoin = c.lineCap = "round"; c.setLineDash([]); c.stroke();
    c.lineCap = "butt";
  }
};
