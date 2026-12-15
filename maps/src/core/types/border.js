// core/types/border.js — THE BORDER a thing may have: props.border { style (BORDERS), width (metres) }. Round an area
// it lies outside the outline (core/types/area.js); along a line, on both its sides (core/types/line.js).
import { BORDERS } from "../tables.js";
import { must, isNum } from "../errors.js";

export function validBorder(o) {
  const b = o.props.border;
  must(b === undefined || (b !== null && typeof b === "object" && Object.hasOwn(BORDERS, b.style) && isNum(b.width) && b.width > 0 && Object.keys(b).every(k => k === "style" || k === "width")), "a border is { style, width }, and nothing else: a border style and a width in metres", { id: o.id, border: b, known: Object.keys(BORDERS) });
}
