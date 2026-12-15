// editor/dom.js — a few lines of DOM so the panels read as what they build.
export const $ = id => document.getElementById(id);

// h("button", { class: "on", onclick: fn, title: "…" }, "text", child, …)
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== "list") el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid !== undefined && kid !== null && kid !== false) el.append(kid);
  return el;
}

// a labelled row: row("Size", input, output)
export const row = (label, ...kids) => h("div", { class: "row" }, h("label", {}, label), ...kids);

// a <select> over a table's entries, showing each entry's `word`
export function select(table, value, onchange) {
  return h("select", { onchange: e => onchange(e.target.value) }, Object.entries(table).map(([k, v]) => h("option", { value: k, selected: k === value }, v.word || v.name || k)));
}

// a 0-to-1 value on a LIVE slider: percent("Density", 0.5, v => …, () => …) — `set` is told at every step of the
// drag, `done` (if given) once when the slider is let go
export const percent = (label, value, set, done) => slide(label, value, p => Math.round(p * 100) + "%", set, done);
// the slider itself: `pos` is where the knob stands, 0 to 1; text(pos) is what is written beside it
export function slide(label, pos, text, set, done) {
  const out = h("output", {}, text(pos));
  return row(label, h("input", { type: "range", min: 0, max: 100, value: pos * 100, oninput: e => { const p = e.target.value / 100; out.textContent = text(p); set(p); }, onchange: () => { if (done) done(); } }), out);
}

// "16 km (16,204 m)": the round figure a person says, and the metres
export const metresExact = len => len >= 1000 ? metres(len) + " (" + Math.round(len).toLocaleString("en") + " m)" : metres(len);
// metres, as a person says them
export function metres(m) { return m >= 10000 ? Math.round(m / 1000) + " km" : m >= 1000 ? (m / 1000).toFixed(1) + " km" : m >= 10 ? Math.round(m) + " m" : m >= 1 ? m.toFixed(1) + " m" : Math.round(m * 100) + " cm"; }
