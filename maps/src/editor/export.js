// editor/export.js — EXPORT THE VIEW as an SVG file: what is on screen, framed and zoomed as it is, with the layers
// that are shown and on the sheet (ink or night) that is shown. (view/svg.js makes the document; this hands it over.)
import { renderSvg } from "../view/svg.js";

// the SVG of the editor's view, as text. size: { w, h } of the map on screen, in pixels.
export function viewSvg(app, size) {
  const c = document.createElement("canvas").getContext("2d");
  // how wide a name is, asked of a real canvas, so a plank fits its name as it does on screen
  const measure = (font, spacing, str, text) => { c.font = text; if ("letterSpacing" in c) c.letterSpacing = spacing + "px"; return c.measureText(str).width; };
  return renderSvg(app.sheet, app.cam, { w: size.w, h: size.h }, { pal: app.pal, icons: app.env.icons, hidden: app.hidden, grid: app.grid, fogAlpha: app.opts && app.opts.fogPreview ? 0.96 : 0.48, measure });
}

export function exportSvg(app, size) {
  const text = viewSvg(app, size), name = ((app.store.doc.name || "campaign").replace(/[^\w -]+/g, "").trim() || "campaign") + ".svg";
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type: "image/svg+xml" })), download: name });
  a.click(); URL.revokeObjectURL(a.href);
  app.status("Exported the view as " + name + " (" + size.w + " × " + size.h + " px, " + Math.max(1, Math.round(text.length / 1024)) + " KB).");
}
