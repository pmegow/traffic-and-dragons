// view/svg.js — a VIEW AS AN SVG DOCUMENT. Not a second renderer: the one there is (view/render.js) paints the frame
// on a SURFACE that has the verbs of a 2D canvas context the painter uses, and writes SVG for each. So an export is the
// frame the screen shows — the same passes, the same fill, the same bands — and it cannot fall behind the canvas.
// No DOM: it runs in Node. The map is still in it (no animation).
//
// What keeps the document small: an icon's outline is written once (<defs>), a stamp painted like another shares its
// group, and every stamp is then one <use>. Two things are done so that stamps ARE painted alike, though each of a
// fill's has a size and a strength of its own:
//   - a stamp's strength is said on its <use> and inherited by its parts, not written into them;
//   - a part's line weight (in the icon's units, so it depends on the stamp's size) is held to steps of WEIGHT_STEP.
//     That is the one place the document is not the canvas to the digit: a line up to 2.5 % heavier or lighter.
import { render } from "./render.js";
import { must } from "../core/errors.js";

const num = (v, places) => { const k = Math.pow(10, places), r = Math.round(v * k) / k; return r === 0 ? "0" : String(r); };
const px = v => num(v, 2);      // screen pixels
const unit = v => num(v, 3);    // an icon's own units
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ring = (x, y, r, n) => "M" + n(x + r) + " " + n(y) + "A" + n(r) + " " + n(r) + " 0 1 0 " + n(x - r) + " " + n(y) + "A" + n(r) + " " + n(r) + " 0 1 0 " + n(x + r) + " " + n(y) + "Z";
const whole = (a0, a1) => must(a0 === 0 && Math.abs(a1 - Math.PI * 2) < 1e-9, "the SVG surface draws whole circles only", { from: a0, to: a1 });

// A path being built: the verbs of a canvas path, kept as the `d` of an SVG one.
function pathData(n) {
  return class {
    constructor() { this.d = ""; }
    moveTo(x, y) { this.d += "M" + n(x) + " " + n(y); }
    lineTo(x, y) { this.d += "L" + n(x) + " " + n(y); }
    closePath() { this.d += "Z"; }
    rect(x, y, w, h) { this.d += "M" + n(x) + " " + n(y) + "h" + n(w) + "v" + n(h) + "h" + n(-w) + "Z"; }
    arc(x, y, r, a0, a1) { whole(a0, a1); this.d += ring(x, y, r, n); }
  };
}
const WEIGHT_STEP = 0.05;   // of a line's weight, as a share of it
const stepped = w => +Math.exp(Math.round(Math.log(w) / WEIGHT_STEP) * WEIGHT_STEP).toPrecision(3);
const IconPath = pathData(unit), ScreenPath = pathData(px);   // an icon's outline is in its own units; the rest is in pixels

// about how wide a string is, where there is no canvas to ask (the same guess a label's hit box is made with)
const guess = (font, spacing, str) => str.length * (font.size * 0.56 + spacing);
const FONT = /^(italic )?(\S+) ([0-9.]+)px (.+)$/;
function fontOf(text) {
  const m = FONT.exec(text);
  must(m, "the SVG surface does not understand this font", { font: text });
  return { italic: !!m[1], weight: m[2], size: +m[3], family: m[4] };
}
const ANCHOR = { center: "middle", start: "start", left: "start", end: "end", right: "end" };

// The surface: what view/painter.js asks of a canvas context, and no more. document() is what was painted.
// measure(font, spacingPx, str) → pixels: how wide a string is (the editor passes a canvas's own measure).
function svgSurface(size, measure = guess) {
  const defs = [], body = [], ids = new Map(), saves = [];
  let cur = new ScreenPath(), m = [1, 0, 0, 1, 0, 0], dash = [];
  let icon = null;   // the stamp being drawn: the parts painted since the transform was set
  let last = null;   // the element just written, when it is a fill of the current path a stroke can join
  const ctx = {
    globalAlpha: 1, fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, lineCap: "butt", lineJoin: "miter",
    font: "normal 10px serif", letterSpacing: "0px", textAlign: "start", textBaseline: "alphabetic"
  };
  const still = () => m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1 && m[4] === 0 && m[5] === 0;
  const matrix = () => 'transform="matrix(' + [+m[0].toPrecision(6), +m[1].toPrecision(6), +m[2].toPrecision(6), +m[3].toPrecision(6), px(m[4]), px(m[5])].join(" ") + ')"';
  const strength = (name, alpha) => alpha < 1 ? " " + name + '-opacity="' + num(alpha, 3) + '"' : "";
  const fillOf = () => 'fill="' + esc(ctx.fillStyle) + '"';
  const strokeOf = width => 'stroke="' + esc(ctx.strokeStyle) + '" stroke-width="' + width + '"'
    + (ctx.lineCap !== "butt" ? ' stroke-linecap="' + ctx.lineCap + '"' : "") + (ctx.lineJoin !== "miter" ? ' stroke-linejoin="' + ctx.lineJoin + '"' : "")
    + (dash.length ? ' stroke-dasharray="' + dash.map(d => +d.toPrecision(4)).join(" ") + '"' : "");
  const filled = () => fillOf() + strength("fill", ctx.globalAlpha);
  const stroked = () => strokeOf(+ctx.lineWidth.toPrecision(4)) + strength("stroke", ctx.globalAlpha);
  // something written once and used by id
  function defined(key, prefix, make) {
    if (!ids.has(key)) { const id = prefix + ids.size; ids.set(key, id); defs.push(make(id)); }
    return ids.get(key);
  }
  // A stamp is over when the transform changes: it becomes one <use> of a group that is written once for every
  // stamp painted alike (the same icon, colours and weights). The stamp's own strength — the strongest of its parts'
  // — is said on the <use>; a part says its strength only when it is another (a pen fainter than the rest).
  function endIcon() {
    if (!icon) return;
    const { parts, at } = icon, own = Math.max(0, ...parts.flatMap(p => [p.fill && p.fill.alpha, p.stroke && p.stroke.alpha].filter(a => a !== undefined)));
    const said = (name, op) => op.attrs + (Math.abs(op.alpha - own) > 1e-9 ? ' ' + name + '-opacity="' + num(op.alpha, 3) + '"' : "");
    const content = parts.map(p => '<use xlink:href="#' + p.id + '" ' + (p.fill ? said("fill", p.fill) : 'fill="none"') + (p.stroke ? " " + said("stroke", p.stroke) : "") + "/>").join("");
    icon = null;
    if (content) body.push('<use xlink:href="#' + defined(content, "g", id => '<g id="' + id + '">' + content + "</g>") + '" ' + at + strength("fill", own) + strength("stroke", own) + "/>");
  }
  // fill or stroke: of an icon's path (a part of the stamp being drawn), or of the current path (an element of its own)
  function paint(path, isFill) {
    if (path) {
      must(path instanceof IconPath, "the SVG surface was handed a path it did not make");
      if (!icon) icon = { at: matrix(), parts: [] };
      const id = defined(path, "p", made => '<path id="' + made + '" d="' + path.d + '"/>'), before = icon.parts.at(-1);
      const op = { attrs: isFill ? fillOf() : strokeOf(stepped(ctx.lineWidth)), alpha: ctx.globalAlpha };
      if (!isFill && before && before.id === id && !before.stroke) before.stroke = op;   // the outline of what was just filled
      else icon.parts.push(isFill ? { id, fill: op } : { id, stroke: op });
      return;
    }
    endIcon();
    const attrs = isFill ? filled() : stroked();
    const move = still() ? "" : " " + matrix();
    if (!isFill && last && last.at === body.length - 1 && last.d === cur.d) { body[last.at] = '<path d="' + cur.d + '" ' + last.attrs + " " + attrs + move + "/>"; last = null; return; }
    body.push('<path d="' + cur.d + '" ' + (isFill ? attrs : 'fill="none" ' + attrs) + move + "/>");
    last = isFill ? { at: body.length - 1, d: cur.d, attrs } : null;
  }
  function write(str, x, y, paintAttrs) {
    endIcon();
    const f = fontOf(ctx.font), spacing = parseFloat(ctx.letterSpacing) || 0;
    must(ctx.textBaseline === "alphabetic" && ANCHOR[ctx.textAlign], "the SVG surface writes on the alphabetic baseline, from the start, the middle or the end", { baseline: ctx.textBaseline, align: ctx.textAlign });
    body.push('<text x="' + px(x) + '" y="' + px(y) + '" text-anchor="' + ANCHOR[ctx.textAlign] + '" font-family="' + esc(f.family) + '" font-size="' + px(f.size) + '"'
      + (f.italic ? ' font-style="italic"' : "") + (f.weight !== "normal" ? ' font-weight="' + esc(f.weight) + '"' : "") + (spacing ? ' letter-spacing="' + px(spacing) + '"' : "")
      + " " + paintAttrs + (still() ? "" : " " + matrix()) + ">" + esc(str) + "</text>");
  }
  Object.assign(ctx, {
    setTransform(a, b, c, d, e, f) { endIcon(); m = [a, b, c, d, e, f]; },
    setLineDash(list) { dash = list || []; },
    beginPath() { cur = new ScreenPath(); },
    moveTo(x, y) { cur.moveTo(x, y); }, lineTo(x, y) { cur.lineTo(x, y); }, closePath() { cur.closePath(); },
    rect(x, y, w, h) { cur.rect(x, y, w, h); }, arc(x, y, r, a0, a1) { cur.arc(x, y, r, a0, a1); },
    fill(path) { paint(path, true); },
    stroke(path) { paint(path, false); },
    fillRect(x, y, w, h) { endIcon(); body.push('<rect x="' + px(x) + '" y="' + px(y) + '" width="' + px(w) + '" height="' + px(h) + '" ' + filled() + "/>"); },
    // what is painted until the matching restore() is kept only inside the current path
    save() { endIcon(); saves.push(0); },
    clip(rule) {
      endIcon();
      must(saves.length, "the SVG surface clips only between save() and restore()");
      const id = defined({}, "c", made => '<clipPath id="' + made + '"><path d="' + cur.d + '"' + (rule === "evenodd" ? ' clip-rule="evenodd"' : "") + "/></clipPath>");
      body.push('<g clip-path="url(#' + id + ')">'); saves[saves.length - 1]++;
    },
    restore() { endIcon(); must(saves.length, "restore() without a save()"); for (let k = saves.pop(); k > 0; k--) body.push("</g>"); },
    measureText(str) { const f = fontOf(ctx.font); return { width: measure(f, parseFloat(ctx.letterSpacing) || 0, str, ctx.font) }; },
    fillText(str, x, y) { write(str, x, y, filled()); },
    strokeText(str, x, y) { write(str, x, y, 'fill="none" ' + stroked()); },
    fogOverlay(shapes, fill, alpha) {
      endIcon();
      const parts = ['<rect width="' + px(size.w) + '" height="' + px(size.h) + '" fill="white"/>'];
      for (const s of shapes) {
        const ink = s.hide ? "white" : "black";
        if (s.pts) parts.push('<path d="' + s.pts.map((p, i) => (i ? "L" : "M") + px(p[0]) + " " + px(p[1])).join("") + 'Z" fill="' + ink + '"/>');
        else parts.push('<circle cx="' + px(s.cx) + '" cy="' + px(s.cy) + '" r="' + px(Math.max(0.5, s.r)) + '" fill="' + ink + '"/>');
      }
      const id = defined({}, "m", made => '<mask id="' + made + '">' + parts.join("") + "</mask>");
      body.push('<rect width="' + px(size.w) + '" height="' + px(size.h) + '" fill="' + esc(fill) + '"' + strength("fill", alpha) + ' mask="url(#' + id + ')"/>');
    },
    document() {
      endIcon();
      must(!saves.length, "a save() was never restored");
      return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + px(size.w) + '" height="' + px(size.h) + '" viewBox="0 0 ' + px(size.w) + " " + px(size.h) + '">\n'
        + "<defs>" + defs.join("\n") + "</defs>\n" + body.join("\n") + "\n</svg>\n";
    }
  });
  return ctx;
}

// The view of `doc` the camera `cam` has on a sheet of size { w, h } pixels, as the text of an SVG document.
// opts: { pal, icons, hidden?: Set of layer ids not shown, gm?, fog?, fogAlpha?, grid?, measure?(font, spacingPx, str) → pixels }
export function renderSvg(doc, cam, size, opts) {
  const surface = svgSurface(size, opts.measure);
  render(surface, doc, cam, { w: size.w, h: size.h, dpr: 1 }, { pal: opts.pal, icons: opts.icons, hidden: opts.hidden, gm: opts.gm, fog: opts.fog, fogAlpha: opts.fogAlpha, grid: opts.grid, Path: IconPath });
  return surface.document();
}
