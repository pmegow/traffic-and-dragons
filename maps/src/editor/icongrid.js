// editor/icongrid.js — a GRID OF ICONS to pick one from, each drawn as it is on the map (the brush's, the marker tool's).
import { h } from "./dom.js";
import { drawIcon } from "../view/painter.js";

// list: the icons offered (the library's entries); picked: the id of the one chosen; pick(id) when one is clicked
export function iconGrid(icons, list, picked, pick, pal = icons.palettes.ink) {
  return h("div", { class: "icons" }, list.map(ic => {
    const c = h("canvas", { width: 76, height: 76 }), b = ic.bbox, k = 28 / ic.extent;
    drawIcon(c.getContext("2d"), 2, icons, pal, ic.id, 0, 19 - (b[0] + b[2]) / 2 * k, 19 - (b[1] + b[3]) / 2 * k, 28);
    return h("button", { class: ic.id === picked ? "on" : "", title: ic.name + (ic.word && ic.word !== ic.name ? " — " + ic.word : ""), onclick: () => pick(ic.id) }, c);
  }));
}
