// editor/tools/door.js — DOOR and WINDOW: point at a wall and click (core/plan.js: wallSpot). The thing is put IN the
// wall — at its middle, lying along it, its inside toward the room — and lays its own gap, so no hole is cut for it. A
// wall is a room's edge or a line of masonry. One tool for each thing that goes in a wall (core/plan.js: OPENINGS),
// all made by wallTool: another opening is another line at the foot of this file.
// What has happened to a door (open, locked, barred, secret) is ticked on its card, and the door is drawn so.
import { wallSpot, wallObject, PLAN, OPENINGS } from "../../core/index.js";
import { make } from "../names.js";

const REACH_PX = 16;   // how near a wall the pointer must be, on screen

// spec: { id, name, hotkey, opening (an OPENINGS key), hint, made (the status line when one is put in) }
function wallTool(spec) {
  const iconId = OPENINGS[spec.opening].icon;
  let spot = null;   // where a click would put one now, or null
  const sizeOf = app => app.env.icons.get(iconId).trueSize;
  const find = (app, ev) => wallSpot(app.sheet, ev.x, ev.y, REACH_PX / app.cam.ppm, sizeOf(app));
  return {
    id: spec.id, name: spec.name, hotkey: spec.hotkey, hint: spec.hint, section: "interior",   // offered in the side panel's Interior section (editor/interior.js)
    move(app, ev) { spot = find(app, ev); app.redraw(); },
    up(app, ev) {
      spot = find(app, ev);
      if (!spot) return app.status("No wall here: point at the edge of a room, or at a line of masonry, and click.");
      const id = make(app, wallObject(spot, app.env, iconId));
      app.select(id);
      app.status(spec.made);
    },
    leave() { spot = null; },
    overlay(app, o) {
      if (!spot) return;
      // the thing as it would lie: its width along the wall, the wall's depth across
      const c = o.ctx, a = spot.turn * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), hw = sizeOf(app) / 2, hd = PLAN.wall / 2 + 0.05;
      const corner = (u, v) => app.toScreen(spot.x + ux * u - uy * v, spot.y + uy * u + ux * v);
      c.beginPath();
      [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].forEach(([u, v], i) => { const s = corner(u, v); if (i) c.lineTo(s[0], s[1]); else c.moveTo(s[0], s[1]); });
      c.closePath();
      c.strokeStyle = o.mark; c.lineWidth = 1.5; c.setLineDash([]); c.stroke();
      const tip = corner(0, hd + 0.35), foot = corner(0, hd);   // a tick toward its inside
      c.beginPath(); c.moveTo(foot[0], foot[1]); c.lineTo(tip[0], tip[1]); c.stroke();
    }
  };
}

export const door = wallTool({
  id: "door", name: "Door", hotkey: "d", opening: "door",
  hint: "Point at a wall — the edge of a room, or a line of masonry — and click: the door goes in the wall there, along it, and opens the wall. On its card tick what has happened to it (Open, Locked, Barred, Secret); Turn it by 180° to hang it the other way round.",
  made: "A door. On its card: Open, Locked, Barred, Secret — and Turn it by 180° to hang it the other way round."
});
export const windowTool = wallTool({
  id: "window", name: "Window", hotkey: "w", opening: "window",
  hint: "Point at a wall — the edge of a room, or a line of masonry — and click: the window goes in the wall there, along it. Select it and pull a grip of its box to make it wider.",
  made: "A window. Select it and pull a grip of its box to make it wider or narrower."
});
