// core/types/stamp.js — a STAMP: one icon the author placed. geometry { x, y } is the icon's spot, in metres;
// props { icon, variant, size, turn?, handle?, kind? } — size is the icon's longest side in metres, so a stamp is a thing of a
// real size. turn: degrees it is TURNED about its spot, clockwise on the sheet, above 0 and below 360 (not there: as
// the icon was drawn) — a bed against the east wall, a door along its wall. handle: it shows a HANDLE at its spot (core/handle.js), to be found and picked by from any distance; off
// when nothing is said. kind (MARKERS): it is a MARKER — the party, an NPC, a note, a thing. A marker is a pin: on
// screen it is never smaller than its kind's `px`, whatever the zoom (which whoever asks says in env.ppm, as for a
// handle); it is drawn over the other stamps and does not fade far out.
import { must, isNum } from "../errors.js";
import { HANDLE, MARKERS, ICON_LOOKS, CONDUIT_ICONS, ICON_PINS } from "../tables.js";
import { lookFrom } from "../states.js";
import { STATES } from "../tables.js";
import { carried } from "../plan.js";
import { turnAbout, wholeTurn } from "../geom.js";
import { handleReach, withHandle, onHandle, drawHandle, handleOn, isHandle } from "../handle.js";

const pin = o => o.props.kind === undefined ? null : MARKERS[o.props.kind];
const iconPin = o => o.props.kind === undefined ? (ICON_PINS[o.props.icon] || null) : null;
// its longest side in metres as it is on a sheet at `ppm` pixels a metre: its own size — and a marker's or entrance
// pin's never less than its pin (without a zoom: its own). An oversized entrance pin that faded out past 900 px
// shrinks its hit/bounds box down to its crisp `px` pin so it stays clickable without swallowing distant clicks.
const sizeAt = (o, ppm) => {
  const m = pin(o);
  if (m && ppm) return Math.max(o.props.size, m.px / ppm);
  const ip = iconPin(o);
  if (ip && ppm) return o.props.size * ppm > 900 ? ip.px / ppm : Math.max(o.props.size, ip.px / ppm);
  return o.props.size;
};
const turnOf = o => (o.props.turn || 0) * Math.PI / 180;
// the icon's own box round its spot, in metres, as the icon was drawn (not turned)
function frame(o, env) {
  const ic = env.icons.get(o.props.icon), k = sizeAt(o, env.ppm) / ic.extent, b = ic.bbox;
  return [b[0] * k, b[1] * k, b[2] * k, b[3] * k];
}
// the box round it as it stands: turned, the box round its turned corners
function body(o, env) {
  const f = frame(o, env), a = turnOf(o), x = o.geometry.x, y = o.geometry.y;
  if (!a) return [x + f[0], y + f[1], x + f[2], y + f[3]];
  const c = Math.cos(a), s = Math.sin(a), xs = [], ys = [];
  for (const [u, v] of [[f[0], f[1]], [f[2], f[1]], [f[2], f[3]], [f[0], f[3]]]) { xs.push(x + c * u - s * v); ys.push(y + s * u + c * v); }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
// is the point on it — on the icon's own box as it stands, not the box round that (a turned bench has empty corners)
function onBody(o, x, y, tol, env) {
  const f = frame(o, env), a = turnOf(o), dx = x - o.geometry.x, dy = y - o.geometry.y, c = Math.cos(a), s = Math.sin(a), u = c * dx + s * dy, v = c * dy - s * dx;
  return u >= f[0] - tol && u <= f[2] + tol && v >= f[1] - tol && v <= f[3] + tol;
}
const spot = o => [o.geometry.x, o.geometry.y];
// what it is drawn as: its own icon — or, when something has happened to it that its icon has a look for (ICON_LOOKS),
// that icon, at the SCALE of its own (a door that is open is still the door's size). → [icon, variant, size in metres]
function drawnAs(o, icons, size) {
  const looks = ICON_LOOKS[o.props.icon], state = looks && Object.keys(looks).find(k => o.state[k] === true);
  if (!state) return [o.props.icon, o.props.variant, size];
  const own = icons.get(o.props.icon), other = icons.get(looks[state]);
  return [other.id, Math.min(o.props.variant, other.variants.length - 1), size * other.extent / own.extent];
}
const markOf = o => handleOn(o.props.handle, false) ? HANDLE : null;
const reach = (o, env) => handleReach(markOf(o), env, sizeAt(o, env && env.ppm));   // its handle gives way to the icon itself (core/handle.js)

export const stamp = {
  word: "icon",
  // a DEAD one is faint and struck through; a burned one faint. What one is offered: a marker's kind says (MARKERS);
  // a picture can be visited or burn.
  // What has a look of its own for a state is drawn as that (ICON_LOOKS: a door open, locked, barred, secret).
  states: { visited: null, burned: { alpha: 0.5 }, dead: { alpha: 0.5, struck: true }, open: null, locked: null, barred: null, secret: null },
  takes: o => pin(o) ? pin(o).states : ICON_LOOKS[o.props.icon] ? Object.keys(STATES).filter(k => ICON_LOOKS[o.props.icon][k]) : ["visited", "burned"],
  shape: { geometry: ["x", "y"], props: ["icon", "variant", "size", "turn", "handle", "kind"] },
  title: (o, env) => pin(o) ? pin(o).word : env.icons.get(o.props.icon).name,
  layerOf: (o, env) => pin(o) ? pin(o).layer : env.icons.get(o.props.icon).group === "terrain" ? "terrain" : "places",
  validate(o, env) {
    must(o.geometry && isNum(o.geometry.x) && isNum(o.geometry.y), "a stamp needs a spot { x, y }", { id: o.id });
    must(o.props.kind === undefined || Object.hasOwn(MARKERS, o.props.kind), "unknown kind of marker", { id: o.id, kind: o.props.kind, known: Object.keys(MARKERS) });
    const ic = env.icons.get(o.props.icon);
    must(Number.isInteger(o.props.variant) && o.props.variant >= 0 && o.props.variant < ic.variants.length, "no such variant of this icon", { id: o.id, icon: ic.id, variant: o.props.variant, variants: ic.variants.length });
    must(isNum(o.props.size) && o.props.size > 0, "a stamp's size is a positive number of metres", { id: o.id, size: o.props.size });
    must(o.props.turn === undefined || (isNum(o.props.turn) && o.props.turn > 0 && o.props.turn < 360), "a stamp's turn is degrees above 0 and below 360 (not there: as the icon was drawn)", { id: o.id, turn: o.props.turn });
    must(isHandle(o.props.handle), "a handle is on (true) or off (false)", { id: o.id, handle: o.props.handle });
  },
  // the kind of marker it is (MARKERS), or null: it is a picture
  marker: o => o.props.kind === undefined ? null : o.props.kind,
  // any elevation conduit icon (stairs, shaft, grate, well, hole) can be climbed by double-clicking it (rows 60, 73)
  climb: o => CONDUIT_ICONS.has(o.props.icon) ? 0 : null,
  bounds: (o, env) => withHandle(body(o, env), spot(o), reach(o, env)),
  centre: spot,
  nameAs: (o, env) => ({ style: "plank", x: o.geometry.x, y: body(o, env)[1], above: true }),
  covers(o, x, y, env) {
    return onBody(o, x, y, 0, env) ? [{ part: "icon", kind: "icon", what: o.props.icon, word: env.icons.get(o.props.icon).name, order: o.order }] : [];
  },
  translate: (g, dx, dy) => ({ x: g.x + dx, y: g.y + dy }),
  // what it is part of was RESHAPED: a door, a window stays in its wall (core/plan.js: carried)
  rides: (o, before, after) => carried(o, before, after),
  // SCALED: its spot goes, and its size by as much as the AREA of the pull (an icon has one size: it is not stretched)
  scaled: (o, sx, sy, ax, ay) => ({ geometry: { x: ax + (o.geometry.x - ax) * sx, y: ay + (o.geometry.y - ay) * sy }, "props.size": o.props.size * Math.sqrt(sx * sy) }),
  // TURNED: its spot goes round, and it turns by as much about its spot (no turn at all is not said: props.turn goes)
  turned(o, deg, ax, ay) {
    const [x, y] = turnAbout(deg, ax, ay)(o.geometry.x, o.geometry.y), turn = wholeTurn((o.props.turn || 0) + deg);
    return { geometry: { ...o.geometry, x, y }, "props.turn": turn || null };
  },
  frame: (o, env) => body(o, { icons: env.icons }),   // at its real size: a marker's pin is a size on screen, not the thing's
  hit(o, x, y, tol, env) {
    return onBody(o, x, y, tol, env) || onHandle(spot(o), reach(o, env), x, y, tol);
  },
  handle(o, env) { const r = reach(o, env); return r ? { at: spot(o), reach: r } : null; },
  draw: {
    stamp(o, g) {
      const ip = iconPin(o), look = lookFrom(stamp.states, o.state), lookAlpha = look ? look.alpha : 1;
      const baseSize = ip && g.ppm ? Math.max(o.props.size, ip.px / g.ppm) : sizeAt(o, g.ppm);
      const rawPx = baseSize * g.ppm;
      const fade = g.band(rawPx, 2, 5, 420, 900);
      const alpha = fade * lookAlpha;
      const [icon, variant, shown] = drawnAs(o, g.icons, baseSize);
      const baseOpts = { ...(look && look.struck ? { struck: true } : {}), ...(o.props.turn ? { turn: turnOf(o) } : {}) };
      if (alpha > 0.01) g.stamp(icon, variant, o.geometry.x, o.geometry.y, shown, { alpha, ...(pin(o) ? { top: true } : {}), ...baseOpts });
      // Pinned entrance icons (e.g. cave mouths dropped oversized from world zoom) cross-fade to their crisp `px` pin
      // instead of disappearing when zoomed close past 420–900 px!
      if (ip && rawPx > 420) {
        const pinAlpha = (1 - fade) * lookAlpha;
        if (pinAlpha > 0.01) {
          const [, , pinShown] = drawnAs(o, g.icons, ip.px / g.ppm);
          g.stamp(icon, variant, o.geometry.x, o.geometry.y, pinShown, { alpha: pinAlpha, top: true, ...baseOpts });
        }
      }
      if (markOf(o)) drawHandle(HANDLE, spot(o), g, baseSize);   // also when the icon itself is too small to be drawn: that is what it is for
    }
  }
};
