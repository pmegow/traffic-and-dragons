// view/painter.js — the PAINTER a type's draw functions are handed: the canvas behind a few verbs in WORLD terms.
//
// Why every coordinate is turned into screen pixels HERE, in JavaScript, and never by the canvas transform: a canvas
// keeps its matrix in 32-bit floats. A world point a thousand kilometres from the origin, at a zoom where a metre is
// 200 pixels, is 2 × 10^8 pixels away — past what a float holds to the pixel — and the drawing would shake as it pans.
// JavaScript numbers are doubles, so (x − cam.x) × ppm is exact enough at both ends of the zoom range.
import { toScreen, viewBox } from "./camera.js";
import { SLIP_WEAR, TINTS } from "../core/tables.js";
import { poseOf, bentPoint, bentPath } from "../core/motion.js";
import { slipOf, SHADOW } from "./slips.js";
import { sizeStep, spriteBox } from "./sprites.js";

// What an icon's outline is built in: a canvas's Path2D, or the path class of the surface being painted on when it is
// not a canvas (view/svg.js; handed down as `Path`). Paths made for one are never handed to the other: each has its
// own store.
const STORES = new Map();   // Path → { compiled, bent }
function storeOf(Path) {
  if (!STORES.has(Path)) STORES.set(Path, { compiled: new Map(), bent: new Map() });
  return STORES.get(Path);
}
// The compiled paths of an icon's variants, in the icon's own units: [[{ path, pen }]].
function compiled(icon, Path) {
  const COMPILED = storeOf(Path).compiled;
  let c = COMPILED.get(icon.id);
  if (!c) {
    c = icon.variants.map(v => v.map(cmd => {
      const path = new Path();
      if (cmd.t === "circle") path.arc(cmd.x, cmd.y, cmd.r, 0, Math.PI * 2);
      else { cmd.pts.forEach((p, i) => i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1])); if (cmd.closed) path.closePath(); }
      return { path, pen: cmd.pen };
    }));
    COMPILED.set(icon.id, c);
  }
  return c;
}
// The same paths BENT (a pose's `bend`, core/motion.js): a wave run through an icon moves its every point, so it
// cannot be drawn with the path made once. But a wave is the same after one whole turn — so a turn is cut into BENDS
// moments and each is made once per variant, when it is first wanted. A bent icon then costs what a still one does
// to draw, whatever the number on screen (measured: TODO row 29).
const BENDS = 64;
// a store's bent: icon id → { amp, freq, variants: [variant → [moment → [{ path, pen }]]] }
function bent(icon, variant, bend, Path) {
  const BENT = storeOf(Path).bent;
  let c = BENT.get(icon.id);
  if (!c || c.amp !== bend.amp || c.freq !== bend.freq) BENT.set(icon.id, c = { amp: bend.amp, freq: bend.freq, variants: icon.variants.map(() => new Array(BENDS)) });
  const moment = Math.floor((bend.turn - Math.floor(bend.turn)) * BENDS) % BENDS;
  let made = c.variants[variant][moment];
  if (!made) {
    const cmds = icon.variants[variant], box = [Infinity, Infinity, -Infinity, -Infinity], at = { amp: bend.amp, freq: bend.freq, turn: moment / BENDS };
    for (const cmd of cmds) for (const p of cmd.t === "circle" ? [[cmd.x - cmd.r, cmd.y - cmd.r], [cmd.x + cmd.r, cmd.y + cmd.r]] : cmd.pts) { box[0] = Math.min(box[0], p[0]); box[1] = Math.min(box[1], p[1]); box[2] = Math.max(box[2], p[0]); box[3] = Math.max(box[3], p[1]); }
    made = c.variants[variant][moment] = cmds.map(cmd => {
      const path = new Path();
      if (cmd.t === "circle") { const p = bentPoint(cmd.x, cmd.y, box, at); path.arc(p[0], p[1], cmd.r, 0, Math.PI * 2); }   // a circle stays round: it is moved by the wave at its middle
      else { bentPath(cmd.pts, cmd.closed, box, at).forEach((p, i) => i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1])); if (cmd.closed) path.closePath(); }
      return { path, pen: cmd.pen };
    });
  }
  return made;
}
const KEPT = new WeakMap();   // a kept shape (core/shape.js) → its path on a canvas
let fogLayer = null;          // reusable offscreen canvas for fog-of-war compositing (row 66)
const FAINT = { ink: "faint" };   // the terrain an area grows is the ground's own: drawn faint, so what the author placed stands out

// One icon, its spot at the screen point (sx, sy), its longest side `px` pixels. A line keeps the weight of a pen on
// paper at every size: it thickens with the icon up to twice its drawn weight and no further. `pose` (core/motion.js)
// is how it stands at this moment when the map is animated: moved, leaning from its spot, stretched, bent. opts.turn:
// radians it is turned about its spot, clockwise (a quarter turn is a quarter turn to the last digit: no 6e-17).
export function drawIcon(ctx, dpr, icons, pal, iconId, variant, sx, sy, px, opts = {}, pose, Path = Path2D) {
  const icon = icons.get(iconId), k = px / icon.extent, alpha = opts.alpha === undefined ? 1 : opts.alpha;
  const whole = v => Math.round(v * 1e12) / 1e12, c = opts.turn ? whole(Math.cos(opts.turn)) : 1, s = opts.turn ? whole(Math.sin(opts.turn)) : 0;
  const m = pose ? [k * pose.wide, 0, -k * pose.lean, k * pose.tall] : [k, 0, 0, k];   // as it stands, before it is turned
  ctx.setTransform((c * m[0] - s * m[1]) * dpr, (s * m[0] + c * m[1]) * dpr, (c * m[2] - s * m[3]) * dpr, (s * m[2] + c * m[3]) * dpr, (sx + (pose ? pose.dx * px : 0)) * dpr, (sy + (pose ? pose.dy * px : 0)) * dpr);
  for (const cmd of pose && pose.bend ? bent(icon, variant, pose.bend, Path) : compiled(icon, Path)[variant]) {
    const pen = icons.pens[cmd.pen];
    ctx.globalAlpha = alpha * (pen.alpha === undefined ? 1 : pen.alpha);
    if (pen.fill) { ctx.fillStyle = pal[opts.faint && FAINT[pen.fill] || pen.fill]; ctx.fill(cmd.path); }
    if (pen.stroke) {
      ctx.strokeStyle = pal[opts.faint && FAINT[pen.stroke] || pen.stroke];
      ctx.lineWidth = Math.max(0.45, Math.min(pen.width * k, pen.width * 2)) / k;
      ctx.lineCap = pen.cap || "butt"; ctx.lineJoin = pen.join || "miter";
      ctx.setLineDash(pen.dash || []);
      ctx.stroke(cmd.path);
    }
  }
  ctx.globalAlpha = 1;
}

// time: seconds, when the map is animated — what moves is then drawn as it stands at that moment, and counted in
// g.moving; without it the map is still. Path: what icons' outlines are built in, when ctx is not a canvas.
// sprites: a store of them (view/sprites.js) when ctx is a canvas that can be laid on — icons are then drawn once each
// and laid down, not drawn again wherever they stand.
export function createPainter(ctx, cam, size, pal, icons, masks, time, Path, sprites, tiles) {
  const dpr = size.dpr, queue = [];
  let tiledStamps = 0;
  const sheet = Object.keys(icons.palettes).find(k => icons.palettes[k] === pal) || "ink";   // which sheet this is
  const wear = SLIP_WEAR[sheet] || SLIP_WEAR.ink;   // what a plank or a banner wears on this sheet
  // a colour by its name: one of the sheet's inks, or a tint (TINTS: a lore region's), which says its own for each sheet
  const colour = name => pal[name] || (TINTS[name] && (TINTS[name][sheet] || TINTS[name].ink));
  const reset = () => { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1; ctx.setLineDash([]); };
  // LAY an icon down as a sprite onto target context `c`; false when it has to be drawn directly
  const PAD = Math.ceil(4 * dpr) + 2;   // room in a sprite for the pen's width and a mitred corner
  function lay(s, p, pose, c = ctx) {
    const o = s.opts || {}, d = s.px * dpr;
    if (o.turn || (pose && pose.bend) || !(d > 0) || d > sprites.max) return false;
    const dq = sizeStep(d);
    const sprite = sprites.get(sprites.sheet(pal) + "|" + s.icon + "|" + s.variant + "|" + dq + "|" + (o.faint ? "f" : ""), () => {
      const icon = icons.get(s.icon), box = spriteBox(icon.bbox, dq / icon.extent, PAD);
      return { ...box, paint: sctx => drawIcon(sctx, dpr, icons, pal, s.icon, s.variant, box.spot[0] / dpr, box.spot[1] / dpr, dq / dpr, { faint: o.faint }) };
    });
    // its spot on the whole pixel nearest — unless its pose has moved it: then where it is, between pixels or not
    const moved = pose && (pose.dx || pose.dy);
    const X = moved ? (p[0] + pose.dx * s.px) * dpr : Math.round(p[0] * dpr), Y = moved ? (p[1] + pose.dy * s.px) * dpr : Math.round(p[1] * dpr);
    if (pose) c.setTransform(pose.wide, 0, -pose.lean, pose.tall, X, Y); else c.setTransform(1, 0, 0, 1, X, Y);
    c.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
    c.drawImage(sprite, -sprite.spot[0], -sprite.spot[1]);
    return true;
  }
  const g = {
    bodies: [],   // the lines drawn as their BODY so far this frame (core/stroke.js keeps it: a later one opens into those it joins)
    ctx, ppm: cam.ppm, view: viewBox(cam, size), icons, masks, pal, sheet, time: time === undefined ? null : time, moving: 0,
    tileFill: tiles ? (region, sizeM, fade, maskers) => {
      const res = tiles.paint(ctx, cam, size, g.doc, region, sizeM, fade, maskers, icons, pal, g.time, (tctx, s, sx, sy, alpha) => {
        const px = s.size * cam.ppm, opts = { alpha, faint: true };
        if (!(sprites && lay({ icon: s.icon, variant: s.variant, px, opts }, [sx, sy], null, tctx))) {
          drawIcon(tctx, dpr, icons, pal, s.icon, s.variant, sx, sy, px, opts, null, Path);
        }
      });
      if (!res) return false;
      tiledStamps += res.stamps;
      return true;
    } : null,
    // the SCALE BAND: 0 below a and above d pixels, 1 between b and c, a ramp between. Everything is world-sized;
    // this is what keeps a region's mountains out of a town and a town's houses off the region.
    band(px, a, b, c, d) { return px <= a || px >= d ? 0 : px < b ? (px - a) / (b - a) : px > c ? (d - px) / (d - c) : 1; },
    path(pts, closed) {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) { const s = toScreen(cam, size, pts[i][0], pts[i][1]); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); }
      if (closed) ctx.closePath();
    },
    // many short strokes as one path: [[from, to]] in metres
    segments(list) {
      ctx.beginPath();
      for (const [a, b] of list) { const p = toScreen(cam, size, a[0], a[1]), q = toScreen(cam, size, b[0], b[1]); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }
    },
    // A KEPT SHAPE (core/shape.js: many closed outlines, the same every frame — a tile of stones, a run of buildings):
    // its path is made ONCE, for as long as the shape lives, and laid down moved and scaled to where the camera has
    // it — no point of it is worked out again, and no path is larger than the shape (a path of a whole screen of
    // stones took seconds: shape.js). p as paint's. Its points are metres from its own spot, small numbers, so the
    // canvas's 32-bit matrix loses nothing of them; the spot itself is turned into pixels here, as every point is.
    // On a surface that is not a canvas (Path: view/svg.js) it is an ordinary path, each point worked out.
    kept(shape, p) {
      const xy = shape.coords, trace = (to, x0, y0, k) => {
        for (let n = 0, at = 0; n < shape.sizes.length; n++) {
          for (let i = 0; i < shape.sizes[n]; i++, at += 2) { if (i) to.lineTo(x0 + xy[at] * k, y0 + xy[at + 1] * k); else to.moveTo(x0 + xy[at] * k, y0 + xy[at + 1] * k); }
          to.closePath();
        }
      };
      const o = toScreen(cam, size, shape.at[0], shape.at[1]);
      if (Path) { ctx.beginPath(); trace(ctx, o[0], o[1], cam.ppm); g.paint(p); return; }
      let path = KEPT.get(shape);
      if (!path) { path = new Path2D(); trace(path, 0, 0, 1); KEPT.set(shape, path); }
      ctx.setTransform(cam.ppm * dpr, 0, 0, cam.ppm * dpr, o[0] * dpr, o[1] * dpr);   // a metre of the path is ppm pixels
      if (p.fill) { ctx.globalAlpha = p.fillAlpha === undefined ? (p.alpha === undefined ? 1 : p.alpha) : p.fillAlpha; ctx.fillStyle = colour(p.fill); ctx.fill(path); }
      if (p.stroke) {
        ctx.globalAlpha = p.alpha === undefined ? 1 : p.alpha; ctx.strokeStyle = colour(p.stroke); ctx.lineWidth = (p.width || 1) / cam.ppm;
        ctx.lineJoin = p.join || "round"; ctx.lineCap = p.round ? "round" : "butt"; ctx.setLineDash((p.dash || []).map(d => d / cam.ppm));
        ctx.stroke(path);
      }
      reset();
    },
    // what draw() paints is kept only OUTSIDE the closed ring pts (a border lies outside its area)
    outside(pts, draw) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, size.w, size.h);
      for (let i = 0; i < pts.length; i++) { const s = toScreen(cam, size, pts[i][0], pts[i][1]); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); }
      ctx.closePath(); ctx.clip("evenodd");
      try { draw(); } finally { ctx.restore(); }
    },
    // what draw() paints is kept only INSIDE the closed ring pts (snow falls on the tundra, not beside it)
    inside(pts, draw) {
      ctx.save();
      g.path(pts, true); ctx.clip();
      try { draw(); } finally { ctx.restore(); }
    },
    // many dots as one path: [{ x, y, r }] — where each is in metres, its radius in screen pixels
    dots(list) {
      ctx.beginPath();
      for (const d of list) { const s = toScreen(cam, size, d.x, d.y); ctx.moveTo(s[0] + d.r, s[1]); ctx.arc(s[0], s[1], d.r, 0, Math.PI * 2); }
    },
    // fill and stroke the current path: colours are names (the sheet's inks, or TINTS), width and dash are screen pixels;
    // join: how its corners are made ("round" when not said)
    paint(p) {
      if (p.fill) { ctx.globalAlpha = p.fillAlpha === undefined ? (p.alpha === undefined ? 1 : p.alpha) : p.fillAlpha; ctx.fillStyle = colour(p.fill); ctx.fill(); }
      if (p.stroke) {
        ctx.globalAlpha = p.alpha === undefined ? 1 : p.alpha; ctx.strokeStyle = colour(p.stroke); ctx.lineWidth = p.width || 1;
        ctx.lineJoin = p.join || "round"; ctx.lineCap = p.round ? "round" : "butt"; ctx.setLineDash(p.dash || []);
        ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.setLineDash([]);
    },
    // stamps are queued and drawn together, back to front by y, so a nearer tree covers a farther one; one marked
    // `top` (an area's marker) is drawn after them all; one marked `struck` (a dead NPC) has a cross drawn over it
    stamp(icon, variant, x, y, sizeM, opts) { queue.push({ icon, variant, x, y, px: sizeM * cam.ppm, opts }); },
    flushStamps() {
      queue.sort((a, b) => (a.opts && a.opts.top ? 1 : 0) - (b.opts && b.opts.top ? 1 : 0) || a.y - b.y || a.x - b.x);
      for (const s of queue) {
        const p = toScreen(cam, size, s.x, s.y), pose = poseOf(s.icon, g.time, s.x, s.y, cam.ppm);
        if (pose) g.moving++;
        if (!(sprites && lay(s, p, pose))) drawIcon(ctx, dpr, icons, pal, s.icon, s.variant, p[0], p[1], s.px, s.opts, pose, Path);
        if (s.opts && s.opts.struck) {   // corner to corner of the icon's own box, in the sheet's red
          const ic = icons.get(s.icon), k = s.px / ic.extent, b = ic.bbox;
          reset();
          ctx.strokeStyle = pal.red; ctx.lineWidth = Math.max(1.6, s.px * 0.07); ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(p[0] + b[0] * k, p[1] + b[1] * k); ctx.lineTo(p[0] + b[2] * k, p[1] + b[3] * k);
          ctx.moveTo(p[0] + b[2] * k, p[1] + b[1] * k); ctx.lineTo(p[0] + b[0] * k, p[1] + b[3] * k);
          ctx.stroke();
          ctx.lineCap = "butt";
        }
      }
      const n = queue.length + tiledStamps; queue.length = 0; tiledStamps = 0; reset();
      return n;
    },
    // a name: (x, y) is the middle of its baseline, px its letter height on screen, st a LABELS entry
    text(str, x, y, px, st, alpha) {
      const [sx, sy] = toScreen(cam, size, x, y), u = px / st.size;
      ctx.font = (st.italic ? "italic " : "") + (st.weight || "normal") + " " + px + "px Georgia, 'Times New Roman', serif";
      if ("letterSpacing" in ctx) ctx.letterSpacing = (st.spacing || 0) * u + "px";
      ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.globalAlpha = alpha;
      if (st.back) {   // a plank or a banner (view/slips.js), in ems: scaled by the letter height
        const slip = slipOf(st.back, ctx.measureText(str).width / px, str);
        const trace = (poly, dx, dy) => { ctx.beginPath(); poly.forEach((p, i) => { const X = sx + (p[0] + dx) * px, Y = sy + (p[1] + dy) * px; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); }); ctx.closePath(); };
        ctx.fillStyle = pal.shade; ctx.globalAlpha = alpha * SHADOW.alpha;
        for (let k = SHADOW.steps; k >= 1; k--) for (const poly of slip.body) { trace(poly, SHADOW.by * k, SHADOW.by * k * 1.15); ctx.fill(); }
        ctx.globalAlpha = alpha; ctx.lineJoin = "round"; ctx.strokeStyle = pal[wear.ink];
        ctx.fillStyle = pal[wear.fill]; ctx.lineWidth = Math.max(0.5, 0.7 * u);
        for (const poly of slip.body) { trace(poly, 0, 0); ctx.fill(); ctx.stroke(); }
        ctx.fillStyle = pal[wear.soft]; ctx.lineWidth = Math.max(0.4, 0.5 * u);
        for (const poly of slip.folds) { trace(poly, 0, 0); ctx.fill(); ctx.stroke(); }
        ctx.fillStyle = pal[wear.ink];
        for (const n of slip.nails) { ctx.beginPath(); ctx.arc(sx + n[0] * px, sy + n[1] * px, n[2] * px, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = pal[wear[st.fill] || wear.ink];
      } else {
        ctx.strokeStyle = pal[st.halo || "paper"]; ctx.lineWidth = px * 0.3; ctx.lineJoin = "round"; ctx.strokeText(str, sx, sy);
        ctx.fillStyle = pal[st.fill];
      }
      ctx.fillText(str, sx, sy);
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
      ctx.globalAlpha = 1;
    },
    // FOG OF WAR (Format 13, row 66): paint shroud of `fill` at `alpha`, punching out reveal shapes and repainting
    // `hide: true` shapes in order so overlapping brush strokes merge cleanly on both Canvas2D and SVG.
    fog(shapes, { fill = "shade", alpha = 1 } = {}) {
      const col = colour(fill) || "#000";
      const screen = shapes.map(s => {
        if (s.pts) return { pts: s.pts.map(p => toScreen(cam, size, p[0], p[1])), hide: !!s.hide };
        const [cx, cy] = toScreen(cam, size, s.x, s.y);
        return { cx, cy, r: s.r * cam.ppm, hide: !!s.hide };
      });
      if (ctx.fogOverlay) { ctx.fogOverlay(screen, col, alpha); return; }
      const pw = Math.max(1, Math.round(size.w * dpr)), ph = Math.max(1, Math.round(size.h * dpr));
      if (typeof document !== "undefined") {
        if (!fogLayer) fogLayer = document.createElement("canvas");
        if (fogLayer.width !== pw || fogLayer.height !== ph) { fogLayer.width = pw; fogLayer.height = ph; }
        const fctx = fogLayer.getContext("2d");
        fctx.setTransform(1, 0, 0, 1, 0, 0);
        fctx.globalCompositeOperation = "source-over";
        fctx.clearRect(0, 0, pw, ph);
        fctx.fillStyle = col;
        fctx.fillRect(0, 0, pw, ph);
        fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        for (const s of screen) {
          fctx.globalCompositeOperation = s.hide ? "source-over" : "destination-out";
          fctx.fillStyle = col;
          fctx.beginPath();
          if (s.pts) { s.pts.forEach((p, i) => i ? fctx.lineTo(p[0], p[1]) : fctx.moveTo(p[0], p[1])); fctx.closePath(); }
          else fctx.arc(s.cx, s.cy, Math.max(0.5, s.r), 0, Math.PI * 2);
          fctx.fill();
        }
        fctx.globalCompositeOperation = "source-over";
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = alpha;
        ctx.drawImage(fogLayer, 0, 0);
        reset();
      } else {
        reset();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = col;
        ctx.fillRect(0, 0, size.w, size.h);
        reset();
      }
    },
    // OPTIONAL TACTICAL GRID (row 67): world-aligned squares (default 1.5 m = 5 ft), fading in smoothly when cell
    // size reaches 12-24 px on screen. Uses standard path calls so Canvas2D and SVG export stay identical.
    grid(stepM = 1.5) {
      if (!(stepM > 0)) return;
      const cellPx = stepM * cam.ppm;
      if (cellPx < 12) return;
      const alpha = Math.min(1, (cellPx - 12) / 12) * 0.22;
      const [x0, y0, x1, y1] = g.view;
      const startX = Math.floor(x0 / stepM) * stepM, startY = Math.floor(y0 / stepM) * stepM;
      ctx.beginPath();
      for (let x = startX; x <= x1 + 1e-6; x += stepM) {
        const sx = toScreen(cam, size, x, 0)[0];
        ctx.moveTo(sx, 0); ctx.lineTo(sx, size.h);
      }
      for (let y = startY; y <= y1 + 1e-6; y += stepM) {
        const sy = toScreen(cam, size, 0, y)[1];
        ctx.moveTo(0, sy); ctx.lineTo(size.w, sy);
      }
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = pal.soft;
      ctx.lineWidth = 0.8;
      ctx.setLineDash([]);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  };
  reset();
  return g;
}
