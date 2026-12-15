// editor/outliner.js — the OUTLINER: the map's things as a tree, whole above part, after Maya's.
//   click a row            select it (a bunch of loose icons: all of them)
//   Ctrl-click             add it to the selection, or take it away
//   Shift-click            select the run of rows from the last one clicked to this one
//   the arrow              fold or unfold its parts
//   double-click           rename it
//   drag onto a thing      make what is dragged (the row, or the whole selection if the row is in it) part of it;
//   drag to the empty space below the list: part of nothing
// The selection is the editor's own (app.selection), so the list and the map always show the same.
// The rows come from editor/tree.js; this file is their DOM.
import { h } from "./dom.js";
import { TYPES } from "../core/index.js";
import { nameOf, treeRows, idsBetween, withinOf, reparent, eyeOf } from "./tree.js";
import { rename as giveName, named } from "./names.js";

const GLYPHS = { area: "◇", line: "∿", label: "T", stamp: "•", region: "◌", group: "▣", bunch: "⁘" };
const DRAG_PX = 5;

export function createOutliner(app, host, filterInput) {
  const fold = { closed: new Set(), opened: new Set() };
  let rows = [], shape = null, seen = "", anchor = null, press = null, renaming = false, own = false, query = "";

  if (filterInput) {
    filterInput.addEventListener("input", () => { query = filterInput.value; shape = null; if (app.store) update(); });
    filterInput.addEventListener("keydown", e => {
      if (e.key === "Escape" && filterInput.value) { filterInput.value = ""; query = ""; shape = null; if (app.store) update(); e.stopPropagation(); }
    });
  }

  // THE EYE at the end of a row (editor/tree.js: eyeOf): is it on the map, and a click hides or shows it
  const eye = r => eyeOf(app.store.doc, r.ids).state;
  const eyes = {
    shown: { glyph: "●", lit: true, title: "On the map. Click to hide it (it stays in the map and in this list)." },
    hidden: { glyph: "○", lit: false, title: "Hidden: not drawn on the map. Click to show it." },
    with: { glyph: "◌", lit: false, title: "Hidden with the thing it is part of. Show that one." }
  };
  function blink(r) {
    const e = eyeOf(app.store.doc, r.ids);
    if (!e.ops.length) { app.status("It is hidden with " + nameOf(app, app.store.doc.objects[e.by]) + ", which it is part of: show that one."); return; }
    app.store.apply(e.ops);
    app.status(e.state === "shown" ? "Hidden: " + text(r) + " is not drawn on the map. It is still in the map and in this list; Ctrl+Z, or its eye, shows it again." : "Shown again: " + text(r) + ".");
  }
  const text = r => r.kind === "bunch" ? r.ids.length + " " + TYPES[r.type].word + "s" : nameOf(app, r.o);   // "12 icons", as the inspector says it
  function rowEl(r) {
    return h("div", { class: "node" + (r.hidden ? " hidden" : ""), title: r.hidden ? "Hidden: not drawn on the map" : null, role: "treeitem", style: "padding-left:" + (6 + r.depth * 14) + "px" },
      h("span", { class: "twist", title: r.has ? (r.open ? "Fold" : "Unfold") : null }, r.has ? (r.open ? "▾" : "▸") : ""),
      h("span", { class: "glyph" }, GLYPHS[r.kind === "bunch" ? "bunch" : r.o.type]),
      h("span", { class: "name" + (r.kind === "thing" && r.o.meta.name ? "" : " unnamed") }, text(r)),
      r.kind === "thing" ? h("span", { class: "id" }, r.o.id) : null,
      h("span", { class: "eye" + (eyes[eye(r)].lit ? "" : " off"), title: eyes[eye(r)].title }, eyes[eye(r)].glyph));
  }
  const rowAt = el => { const node = el && el.closest && el.closest(".node"); return node && node.parentNode === host ? rows[[...host.children].indexOf(node)] : null; };
  const under = e => document.elementFromPoint(e.clientX, e.clientY);
  const inside = e => { const b = host.getBoundingClientRect(); return e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom; };

  // what is selected, on the rows: a row all of whose things are selected is marked; a folded row with something
  // selected inside it is marked as holding it. A selection made on the map is scrolled into view.
  function mark() {
    const doc = app.store.doc, picked = new Set(app.selection), above = new Set();
    for (const id of picked) for (let p = doc.objects[id] && doc.objects[id].parent; p !== undefined && !above.has(p); p = doc.objects[p] && doc.objects[p].parent) above.add(p);
    let lead = -1;
    const last = app.selection[app.selection.length - 1];
    rows.forEach((r, i) => {
      const n = r.ids.filter(id => picked.has(id)).length, all = n === r.ids.length, holds = !all && (n > 0 || (r.kind === "thing" && !r.open && above.has(r.key)));
      host.children[i].classList.toggle("sel", all);
      host.children[i].classList.toggle("holds", holds);
      if (last !== undefined && (r.ids.includes(last) || (holds && lead < 0 && withinOf(doc, r.ids).has(last)))) lead = i;
    });
    const now = app.selection.join(",");
    if (now !== seen && !own && lead >= 0) host.children[lead].scrollIntoView({ block: "nearest" });
    seen = now;
  }

  function update() {
    if (renaming) return;   // the row being renamed is not rebuilt under the typing; it is when the name is given
    const q = query.trim();
    rows = treeRows(app.sheet, fold, q ? { query: q, env: app.env } : null);   // the sheet being looked at (editor/levels.js)
    const next = q + "\n" + rows.map(r => r.key + ":" + r.depth + (r.has ? (r.open ? "v" : ">") : "") + ":" + text(r) + (r.kind === "thing" && r.o.meta.name ? "!" : "") + (r.hidden ? "-" : "") + eye(r)).join("\n");
    if (next !== shape) {
      shape = next;
      const empty = q ? "No matching things." : (app.level === null ? "Nothing on the map yet." : "Nothing on this level yet.");
      host.replaceChildren(...(rows.length ? rows.map(rowEl) : [h("p", { class: "quiet empty" }, empty)]));
    }
    if (rows.length) mark();
  }

  // a change made here: the list does not scroll to follow its own clicks
  const mine = fn => { own = true; try { fn(); } finally { own = false; } };

  function click(r, e) {
    if (e.ctrlKey || e.metaKey) {
      const have = r.ids.every(id => app.selection.includes(id));
      mine(() => app.pick(have ? app.selection.filter(id => !r.ids.includes(id)) : [...app.selection, ...r.ids]));
    } else if (e.shiftKey && anchor !== null) { mine(() => app.pick(idsBetween(rows, anchor, r.key))); return; }   // the run grows from where it began
    else mine(() => app.pick(r.ids));
    anchor = r.key;
  }

  function rename(r) {
    const node = host.children[rows.indexOf(r)], name = node.querySelector(".name");
    const whose = named(app, r.o);   // a name label's row names its thing
    const input = h("input", { type: "text", value: whose.meta.name || "", maxLength: 80, placeholder: nameOf(app, { ...whose, meta: {} }), spellcheck: false });
    let over = false;
    const end = keep => {
      if (over) return;
      over = true; renaming = false; shape = null;   // rebuilt whatever happens: the input goes
      const given = input.value.trim() || null;
      if (keep && given !== (whose.meta.name || null)) giveName(app, whose, given);
      else update();
    };
    input.addEventListener("keydown", e => { if (e.key === "Enter") end(true); else if (e.key === "Escape") end(false); e.stopPropagation(); });
    input.addEventListener("blur", () => end(true));
    renaming = true;
    name.replaceWith(input);
    input.focus(); input.select();
  }

  const clearDrop = () => { for (const el of host.querySelectorAll(".drop")) el.classList.remove("drop"); host.classList.remove("droproot"); };
  // where a drag would land: { whole: id | null } or null (nowhere, or somewhere it may not)
  function target(e, ids) {
    if (!inside(e)) return null;
    const r = rowAt(under(e));
    if (!r) return { whole: null };
    if (r.kind !== "thing" || withinOf(app.store.doc, ids).has(r.key)) return null;
    return { whole: r.key, row: r };
  }

  host.addEventListener("pointerdown", e => {
    if (e.button !== 0 || e.target.tagName === "INPUT") return;
    const r = rowAt(e.target);
    if (!r) return;
    if (e.target.classList.contains("twist") && r.has) {
      const set = r.kind === "bunch" ? fold.opened : fold.closed;
      if (set.has(r.key)) set.delete(r.key); else set.add(r.key);
      update();
      return;
    }
    if (e.target.classList.contains("eye")) { try { blink(r); } catch (err) { app.fail(err); } return; }
    e.preventDefault();
    host.setPointerCapture(e.pointerId);
    press = { r, x: e.clientX, y: e.clientY, drag: false, ids: null };
  });
  host.addEventListener("pointermove", e => {
    if (!press) return;
    if (!press.drag && Math.hypot(e.clientX - press.x, e.clientY - press.y) > DRAG_PX) {
      press.drag = true;
      press.ids = press.r.ids.every(id => app.selection.includes(id)) ? [...app.selection] : press.r.ids;   // a selected row takes the selection with it
      host.classList.add("dragging");
    }
    if (!press.drag) return;
    clearDrop();
    const t = target(e, press.ids);
    if (t && t.row) host.children[rows.indexOf(t.row)].classList.add("drop"); else if (t) host.classList.add("droproot");
  });
  const release = e => {
    if (!press) return;
    const p = press;
    press = null; clearDrop(); host.classList.remove("dragging");
    if (e.type === "pointercancel") return;
    try {
      if (!p.drag) { click(p.r, e); return; }
      const t = target(e, p.ids);
      if (!t) { app.status(inside(e) ? "A thing cannot be part of itself, of one of its own parts, or of a bunch of loose icons." : "Dropped outside the outliner: nothing changed."); return; }
      const was = t.row ? t.row.o.meta.name : undefined, n = reparent(app, p.ids, t.whole);
      const whole = t.whole === null ? null : app.store.doc.objects[t.whole];   // as it is now: a label dropped on a thing with no name has named it
      if (n) app.status(n + (n === 1 ? " thing is" : " things are") + " now part of " + (whole ? nameOf(app, whole) : "nothing") + "." + (whole && whole.meta.name && whole.meta.name !== was ? " The label is its name now." : "") + " Ctrl+Z puts " + (n === 1 ? "it" : "them") + " back.");
    } catch (err) { app.fail(err); }
  };
  host.addEventListener("pointerup", release);
  host.addEventListener("pointercancel", release);
  host.addEventListener("dblclick", e => {
    const r = rowAt(under(e));
    if (r && r.kind === "thing" && !renaming && !(e.ctrlKey || e.metaKey || e.shiftKey)) rename(r);
  });

  return { update };
}
