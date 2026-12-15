// view/viewport.js — EMBEDDABLE TOUCH-CAPABLE VIEWPORT (TODO row 65):
// Reusable canvas host for both play.html, the editor's touch gestures, and external embedders.
// Handles ResizeObserver sizing, DPR buffer management, injected icons, sprites/tiles, wheel zoom,
// 1-finger/mouse pan, and 2-finger pinch-zoom + midpoint pan. Zero hardcoded fetch() URLs.
import { TYPES } from "../core/types.js";
import { createCamera, toScreen, toWorld, zoomAt, fitBox } from "./camera.js";
import { render } from "./render.js";
import { pageSprites } from "./sprites.js";
import { pageTiles } from "./tiles.js";

// Pure multi-touch / pointer pan+pinch state machine (testable in Node without DOM).
//   singlePan: when true (player / read-only viewport), 1 pointer pans and a short tap fires onTap([sx, sy]).
//              when false (editor), 1 pointer is left to editing tools; 2 pointers always pinch-zoom & pan.
export function createTouchNav({ cam, size, singlePan = true, onChange, onTap, onPinchStart }) {
  const fingers = new Map();
  let moved = 0, pinch = null, active = false;
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
  };
  return {
    get pinching() { return fingers.size >= 2; },
    get count() { return fingers.size; },
    down(id, sx, sy) {
      fingers.set(id, [sx, sy]);
      if (fingers.size === 1) { moved = 0; active = singlePan; }
      if (fingers.size === 2) {
        pinch = spread();
        moved = Infinity;
        active = true;
        if (onPinchStart) onPinchStart();
      }
      return active;
    },
    move(id, sx, sy) {
      if (!fingers.has(id)) return false;
      const was = fingers.get(id), now = [sx, sy];
      fingers.set(id, now);
      if (fingers.size === 2 && pinch) {
        const s = spread();
        zoomAt(cam, size, s.x, s.y, s.d / pinch.d);
        cam.x -= (s.x - pinch.x) / cam.ppm;
        cam.y -= (s.y - pinch.y) / cam.ppm;
        pinch = s; moved = Infinity;
        if (onChange) onChange();
        return true;
      }
      if (singlePan && fingers.size === 1) {
        cam.x -= (now[0] - was[0]) / cam.ppm;
        cam.y -= (now[1] - was[1]) / cam.ppm;
        moved += Math.hypot(now[0] - was[0], now[1] - was[1]);
        if (onChange) onChange();
        return true;
      }
      return false;
    },
    up(id, isCancel = false) {
      if (!fingers.has(id)) return false;
      const pt = fingers.get(id), wasActive = active;
      fingers.delete(id);
      pinch = fingers.size === 2 ? spread() : null;
      if (fingers.size === 0) active = false;
      if (singlePan && !fingers.size && moved <= 4 && !isCancel && onTap) onTap(pt);
      return wasActive;
    }
  };
}

// Mount an interactive read-only or custom-hosted map viewport on `canvas`.
//   opts: { icons?, doc?, getDoc?, palName?, sprites?, tiles?, renderOpts?, onFrame?, onTap?, onError? }
export function createViewport(canvas, opts = {}) {
  const ctx = canvas.getContext("2d");
  const cam = opts.cam || createCamera();
  const size = { w: 1, h: 1, dpr: 1 };
  const sprites = opts.sprites || pageSprites();
  const tiles = opts.tiles || pageTiles();
  const fail = err => (opts.onError ? opts.onError(err) : console.error(err));
  const guard = fn => e => { try { fn(e); } catch (err) { fail(err); } };

  let icons = opts.icons || null;
  let doc = opts.doc || null;
  let palName = opts.palName || "ink";
  let queued = false;
  const currentDoc = () => (opts.getDoc ? opts.getDoc() : doc);

  function redraw() {
    if (!queued) { queued = true; requestAnimationFrame(frame); }
  }
  function frame(now) {
    queued = false;
    const d = currentDoc();
    if (!d || !icons) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    const extra = opts.renderOpts ? opts.renderOpts(now) : {};
    const stats = render(ctx, d, cam, size, { pal: icons.palettes[palName], icons, sprites, tiles, ...extra });
    if (opts.onFrame) opts.onFrame({ ctx, cam, size, stats, doc: d });
  }
  function fit(objs, env) {
    const d = currentDoc();
    if (!d || !icons) return;
    const list = objs || Object.values(d.objects);
    if (!list.length) { Object.assign(cam, createCamera()); return redraw(); }
    const still = env || { icons, doc: d }, box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const o of list) {
      const b = TYPES[o.type].bounds(o, still);
      box[0] = Math.min(box[0], b[0]); box[1] = Math.min(box[1], b[1]);
      box[2] = Math.max(box[2], b[2]); box[3] = Math.max(box[3], b[3]);
    }
    fitBox(cam, size, box);
    redraw();
  }
  function measure() {
    const host = canvas.parentElement || canvas, r = host.getBoundingClientRect();
    size.w = Math.max(1, Math.round(r.width));
    size.h = Math.max(1, Math.round(r.height));
    size.dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size.w * size.dpr);
    canvas.height = Math.round(size.h * size.dpr);
    redraw();
  }

  const at = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const nav = createTouchNav({
    cam, size, singlePan: opts.pan !== false,
    onChange: () => { if (opts.onCamera) opts.onCamera(cam); redraw(); },
    onTap: ([sx, sy]) => {
      const d = currentDoc();
      if (!d || !icons || !opts.onTap) return;
      const [x, y] = toWorld(cam, size, sx, sy);
      opts.onTap({ sx, sy, x, y, doc: d });
    }
  });

  const onDown = guard(e => { canvas.setPointerCapture(e.pointerId); const [sx, sy] = at(e); nav.down(e.pointerId, sx, sy); });
  const onMove = guard(e => { if (!currentDoc()) return; const [sx, sy] = at(e); nav.move(e.pointerId, sx, sy); });
  const onUp = guard(e => { nav.up(e.pointerId, e.type !== "pointerup"); });
  const onWheel = guard(e => {
    e.preventDefault();
    if (!currentDoc()) return;
    const [sx, sy] = at(e);
    zoomAt(cam, size, sx, sy, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)));
    if (opts.onCamera) opts.onCamera(cam);
    redraw();
  });

  const onDbl = guard(e => {
    const d = currentDoc();
    if (!d || !icons || !opts.onDoubleTap) return;
    const [sx, sy] = at(e), [x, y] = toWorld(cam, size, sx, sy);
    opts.onDoubleTap({ sx, sy, x, y, doc: d });
  });

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("dblclick", onDbl);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  const ro = new ResizeObserver(measure);
  ro.observe(canvas.parentElement || canvas);
  measure();

  return {
    cam, size, sprites, tiles,
    toScreen: (x, y) => toScreen(cam, size, x, y),
    toWorld: (sx, sy) => toWorld(cam, size, sx, sy),
    setIcons(lib) { icons = lib; redraw(); },
    setDoc(next) { doc = next; redraw(); },
    setPal(name) { palName = name === "night" ? "night" : "ink"; redraw(); },
    get palName() { return palName; },
    fit, measure, redraw,
    destroy() {
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
    }
  };
}
