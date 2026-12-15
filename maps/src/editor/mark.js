// editor/mark.js — THE MARK: the one colour the editor draws its own marks in — the box round what is selected, a
// tool's guide lines, a measured route. It is the sheet's INK: dark on the day sheet, light on the night sheet.
// A canvas IGNORES a colour it cannot read and keeps the last one it was given, so a wrong value here shows as marks
// in whatever colour was used before (until v0.53.1 it was "rgb(undefined)": black by luck, then white once the scale
// grips had drawn in white). So this refuses instead of handing on a value that is no colour.
export function markOf(pal) {
  if (!pal || !/^#[0-9a-f]{6}$/i.test(pal.ink || "")) throw new Error("This sheet's palette has no ink (#rrggbb) to draw the editor's marks in.");
  return pal.ink;
}
