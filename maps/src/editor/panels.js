// editor/panels.js — the side panel: the INSPECTOR of what is selected and the LAYERS list.
// What the inspector offers for a type is one entry of FIELDS; a new type's fields are a new entry. Several things
// selected are offered what can be done to them together.
import { flipped, FILLS, LINES, BORDERS, LABELS, LORE, TINTS, MARKERS, META_LIMITS, MapError, TYPES, DENSITY, SPOT_SCALE, areaOverwrites, regionOverwrites, descendantsOf, outlineOf, handleOn, hiddenOf, WAYS, unsaid, builtInConduitOf, isCamera } from "../core/index.js";
import { openLightbox, compressImage } from "../view/lightbox.js";
import { h, row, select, slide, metres, metresExact } from "./dom.js";
import { reorder, remove } from "./tools/select.js";
import { maybeRevealPartyLos } from "./tools/fog.js";
import { nameOf, withinOf, reparent } from "./tree.js";
import { rename, named, unwritten, label as writeName } from "./names.js";
import { linkRows, linkTwo } from "./links.js";
import { stateRows } from "./state.js";
import { group, ungroup } from "./group.js";
import { apart } from "./route.js";

const set = (app, o, changes) => app.store.apply({ op: "set", id: o.id, changes });

// ── rows that more than one type shows ──
// A prop on a LIVE slider: the map follows the drag, and the whole drag undoes as one step (`group`). While it
// is dragged the inspector is not rebuilt (app.holding) — that would take the slider from under the hand — and it
// is when the slider is let go, so what depends on the value (the count of buildings) catches up then.
// How a value sits on the slider is a SCALE: { pos(value) → 0 to 1, value(pos), text(value) }.
const SHARE = { pos: v => v, value: p => p, text: v => Math.round(v * 100) + "%" };
// a multiplier: as far to the left for a quarter as to the right for four times
const span = Math.log(SPOT_SCALE.max / SPOT_SCALE.min);
const TIMES = { pos: v => Math.log(v / SPOT_SCALE.min) / span, value: p => Math.round(SPOT_SCALE.min * Math.exp(p * span) * 100) / 100, text: v => "×" + (v < 1 ? v.toFixed(2) : v.toFixed(1)) };
function live(app, o, label, key, value, title, scale = SHARE) {
  const group = {};
  const r = slide(label, scale.pos(value), p => scale.text(scale.value(p)), p => {
    app.holding = true;
    try { app.store.apply({ op: "set", id: o.id, changes: { ["props." + key]: scale.value(p) } }, { group }); } finally { app.holding = false; }
  }, () => app.refresh());
  if (title) r.title = title;
  return r;
}
const density = (app, o) => live(app, o, "Density", "density", o.props.density === undefined ? DENSITY : o.props.density, "How close together its stamps stand");
const spottiness = (app, o) => live(app, o, "Spottiness", "spottiness", o.props.spottiness || 0, "How much of it is left empty, in patches: glades in a wood, open ground in a town");
const spotSize = (app, o) => live(app, o, "Spot size", "spotScale", o.props.spotScale || 1, "How wide those patches are: at ×1 about eight fit across it", TIMES);
// a placed icon's TURN: degrees clockwise about its spot, in steps of five; at none the prop is not there
const DEGREES = { pos: v => (v || 0) / 360, value: p => (Math.round(p * 72) * 5) % 360 || null, text: v => (v || 0) + "°" };
const turn = (app, o) => live(app, o, "Turn", "turn", o.props.turn || 0, "Turned about its spot, clockwise: a bed against the wall it stands against", DEGREES);
// what a thing of stamps offers: how close, how patchy, how large the patches, and another deal of them
const stampRows = (app, o) => [density(app, o), spottiness(app, o), spotSize(app, o)];
// REROLL: another deal of its stamps and patches (props.seed), for when a glade has landed where it is not wanted.
// The seed counts up from none, so undo steps back through the deals.
const reroll = (app, o) => row("Seed",
  h("button", { onclick: () => set(app, o, { "props.seed": (o.props.seed === undefined ? 0 : o.props.seed) + 1 }), title: "Deal its stamps and its patches afresh. Nothing else about it changes; Undo brings the last deal back." }, "Reroll"),
  h("output", { style: "width:auto" }, o.props.seed === undefined ? "" : "deal " + o.props.seed));
// a WIDTH in metres: typed, or stepped by a quarter (the same step at every zoom). What cannot be a width is said
// and the box put back. `from`: said for a width that may be NONE (0 — a border that is not there): what the first
// step up from none gives.
const width = (app, value, put, from) => {
  const shown = String(+value.toPrecision(4)), least = from ? "zero or more" : "above zero";
  return row("Width",
    h("button", { disabled: !value, onclick: () => put(value / 1.25), title: "Thinner" }, "−"),
    h("input", { type: "number", min: 0, step: "any", value: shown, style: "width:6em", title: "Its width, in metres", onchange: e => {
      const v = Number(e.target.value);
      if (e.target.value.trim() === "" || !(from ? v >= 0 : v > 0) || !isFinite(v)) { e.target.value = shown; return app.status("A width is a number of metres, " + least + ": it stays " + shown + " m."); }
      put(v);
    } }),
    h("button", { onclick: () => put(value ? value * 1.25 : from), title: "Wider" }, "+"),
    h("output", { style: "width:auto" }, "m"));
};
// its LENGTH (a type's `length`): how long a line is, how far it is round an area — shown under what the thing is. Live: the card is rebuilt at
// every change to the map, so it follows a point as it is dragged.
const length = o => TYPES[o.type].length ? row(TYPES[o.type].lengthWord, h("output", { style: "width:auto; flex:1; text-align:left", title: "In metres, along the line that is drawn. It follows the shape as it changes." }, metresExact(TYPES[o.type].length(o)))) : null;
// a placed icon's SIZE: its longest side in metres, typed. (An icon is dropped at the size it is seen at under the
// brush, which far out is a tree 258 m tall: this is where it is put right.) What cannot be a size is said and undone.
const size = (app, o) => {
  const shown = String(+o.props.size.toFixed(3));
  return row("Size",
    h("input", { type: "number", min: 0, step: "any", value: shown, style: "width:7em", title: "Its longest side, in metres", onchange: e => {
      const v = Number(e.target.value);
      if (e.target.value.trim() === "" || !(v > 0) || !isFinite(v)) { e.target.value = shown; return app.status("A size is a number of metres above zero: it stays " + metres(o.props.size) + "."); }
      set(app, o, { "props.size": v });
    } }),
    h("output", { style: "width:auto" }, "m"));
};
// its HANDLE (core/handle.js). `usual`: whether a thing of its kind has one when nothing is said — only a choice
// that differs from that is written into the map.
const handle = (app, o, usual) => h("label", { class: "layer", title: "A bullseye on it that is the same size on screen at every zoom: to find it and pick it by when it is too small to see." },
  h("input", { type: "checkbox", checked: handleOn(o.props.handle, usual), onchange: e => set(app, o, { "props.handle": e.target.checked === !!usual ? null : e.target.checked }) }), "Handle");
const EDGES = { curved: { word: "Curved" }, straight: { word: "Straight" } };
const edges = (app, o) => {
  const r = row("Edges", select(EDGES, o.geometry.straight ? "straight" : "curved", v => {
    const { straight, ...rest } = o.geometry;
    set(app, o, { geometry: v === "straight" ? { ...rest, straight: true } : rest });
  }));
  r.title = "How it runs between its points: a smooth curve through them, or straight from one to the next. It is the thing's own shape, and its border follows it.";
  return r;
};
// a SECTION of the card: a heading, and the rows that belong under it
const part = (title, ...rows) => h("div", { class: "part" }, h("h3", {}, title), ...rows);
// over: the kinds it clears now; own: what its fill or style clears when nothing is said
const clears = (app, o, over, own) => h("label", { class: "layer", title: "It clears the kinds it overwrites from what lies beneath it. Unticked, it blends with them." },
  h("input", { type: "checkbox", checked: over.length > 0, onchange: e => set(app, o, { "props.overwrites": !e.target.checked ? [] : own.length ? null : ["terrain"] }) }),
  "Clears beneath it: " + (over.length ? over.join(", ") : "nothing"));

const NONE = "(none)", MIXED = "(mixed)";

// ── what is said ABOUT any thing: its tags and its free fields (meta; TODO row 13) ──
// A change the map refuses (a tag too long, a field with no name) is said in the status line and the box put back.
function attempt(app, input, was, fn) {
  try { fn(); } catch (e) {
    if (!(e instanceof MapError)) throw e;
    input.value = was;
    app.status("Not changed: " + e.reason + ".");
  }
}
const tags = (app, o) => {
  const was = (o.meta.tags || []).join(", ");
  return row("Tags", h("input", { type: "text", value: was, placeholder: "ally, walled", title: "Words to find it by, with commas between them", onchange: e => attempt(app, e.target, was, () => {
    const list = [...new Set(e.target.value.split(",").map(t => t.trim()).filter(Boolean))];
    set(app, o, { "meta.tags": list.length ? list : null });
  }) }));
};
// its FIELDS: anything else the GM keeps of it, a name and a text each. The last row is empty: fill both of its boxes
// and it is a new field.
function fields(app, o) {
  const all = o.meta.fields || {}, put = next => set(app, o, { "meta.fields": Object.keys(next).length ? next : null });
  const without = key => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key));
  let key = null, value = null;   // the two boxes of the empty row
  const add = () => {
    const k = key.value.trim(), v = value.value;
    if (!k || !v) return;
    if (Object.hasOwn(all, k)) { app.status("It already has a field called “" + k + "”."); return; }
    attempt(app, key, "", () => put({ ...all, [k]: v }));
  };
  return [
    h("p", { class: "quiet", title: "Anything else you keep of it: population, ruler, price, password…" }, "Fields: a name and what it says."),
    Object.entries(all).map(([k, v]) => h("div", { class: "row field" },
      h("input", { type: "text", class: "key", value: k, maxLength: META_LIMITS.key, title: "The field's name", onchange: e => {
        const next = e.target.value.trim();
        if (!next || (next !== k && Object.hasOwn(all, next))) { e.target.value = k; return app.status(next ? "It already has a field called “" + next + "”." : "A field needs a name: it stays “" + k + "”. The × removes it."); }
        attempt(app, e.target, k, () => put(Object.fromEntries(Object.entries(all).map(([a, b]) => [a === k ? next : a, b]))));
      } }),
      h("input", { type: "text", value: v, maxLength: META_LIMITS.value, title: "What it says", onchange: e => {
        if (!e.target.value) { e.target.value = v; return app.status("A field says something: it stays “" + v + "”. The × removes it."); }
        attempt(app, e.target, v, () => put({ ...all, [k]: e.target.value }));
      } }),
      h("button", { title: "Remove this field", onclick: () => put(without(k)) }, "×"))),
    h("div", { class: "row field" },
      key = h("input", { type: "text", class: "key", maxLength: META_LIMITS.key, placeholder: "new field", title: "A new field's name", onchange: add }),
      value = h("input", { type: "text", maxLength: META_LIMITS.value, placeholder: "what it says", title: "What the new field says", onchange: add }),
      h("button", { title: "Add this field", onclick: add }, "+"))
  ];
}

// Attached scene images & player handouts on any object (Format 16, TODO row 107).
function imageRows(app, o) {
  const list = Array.isArray(o.meta.images) ? o.meta.images : [];
  const put = next => set(app, o, { "meta.images": next.length ? next : null });
  const upload = () => {
    if (list.length >= META_LIMITS.images) {
      app.status(`At most ${META_LIMITS.images} images can be attached to one object.`);
      return;
    }
    const picker = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp" });
    picker.onchange = async () => {
      const f = picker.files && picker.files[0];
      if (!f) return;
      try {
        const src = await compressImage(f);
        const cap = f.name.replace(/\.[^.]+$/, "").slice(0, META_LIMITS.imageCaption).trim();
        const entry = { src, ...(cap ? { caption: cap } : {}), at: new Date().toISOString() };
        put([...list, entry]);
        app.status("Attached image to " + nameOf(app, o) + ". Ctrl+Z undoes.");
      } catch (err) {
        app.fail(err);
      }
    };
    picker.click();
  };
  return part("Scenes & handouts",
    list.length
      ? h("div", { class: "img-list" }, list.map((im, i) => h("div", { class: "img-card" },
          h("button", { type: "button", class: "img-thumb-btn", title: "View full size", onclick: () => openLightbox(list, i, { title: nameOf(app, o) }) },
            h("img", { src: im.src, alt: im.caption || "Attached scene" })),
          h("div", { class: "img-meta" },
            h("input", { type: "text", value: im.caption || "", maxLength: META_LIMITS.imageCaption, placeholder: "Caption…", title: "Scene caption", onchange: e => {
              const cap = e.target.value.trim();
              put(list.map((x, k) => {
                if (k !== i) return x;
                const { caption: _c, ...rest } = x;
                return cap ? { ...rest, caption: cap } : rest;
              }));
            } }),
            h("div", { class: "img-controls" },
              h("label", { class: "layer", title: "Kept in Players' copy exports so players can view this image on play.html" },
                h("input", { type: "checkbox", checked: im.public === true, onchange: e => {
                  put(list.map((x, k) => {
                    if (k !== i) return x;
                    const { public: _p, ...rest } = x;
                    return e.target.checked ? { ...rest, public: true } : rest;
                  }));
                } }), "Player handout"),
              h("button", { type: "button", title: "Remove this image", onclick: () => put(list.filter((_, k) => k !== i)) }, "×"))))))
      : h("p", { class: "quiet" }, "Attach rendered Camera views or custom artwork as GM references or player handouts."),
    row("", h("button", { type: "button", title: "Attach a PNG, JPEG, or WebP image file to this object", onclick: upload }, "Attach image…"))
  );
}

// ── a lore region's rows (core/types/region.js) ──
// its ENCOUNTERS: what may be met there, and how heavily each weighs against the others. Data only: nothing is rolled.
function encounters(app, o) {
  const list = o.props.encounters || [], total = list.reduce((sum, e) => sum + e.weight, 0);
  const put = next => set(app, o, { "props.encounters": next.length ? next : null });
  const change = (i, key, value) => put(list.map((e, k) => k === i ? { ...e, [key]: value } : e));
  return [
    h("p", { class: "quiet" }, list.length ? "Encounters: what may be met here, and its weight against the others." : "No encounters are listed for it."),
    list.map((e, i) => h("div", { class: "row encounter" },
      h("input", { type: "text", value: e.what, maxLength: 80, title: "What is met", onchange: ev => {
        const what = ev.target.value.trim();
        if (!what) { ev.target.value = e.what; return app.status("An encounter needs words: it stays “" + e.what + "”. The × removes it."); }
        change(i, "what", what);
      } }),
      h("input", { type: "number", class: "weight", min: 0, step: "any", value: String(e.weight), title: "Its weight", onchange: ev => {
        const v = Number(ev.target.value);
        if (ev.target.value.trim() === "" || !(v > 0) || !isFinite(v)) { ev.target.value = String(e.weight); return app.status("A weight is a number above zero: it stays " + e.weight + "."); }
        change(i, "weight", v);
      } }),
      h("output", { title: "Its share of the weights" }, Math.round(e.weight / total * 100) + "%"),
      h("button", { title: "Remove this encounter", onclick: () => put(list.filter((_, k) => k !== i)) }, "×"))),
    row("", h("button", { onclick: () => put([...list, { what: "New encounter", weight: 1 }]), title: "Add an encounter to the list" }, "Add an encounter"))
  ];
}
// what it clears from the regions beneath it: a tick for each lore kind. Only a choice that differs from what its kind
// usually clears is written into the map.
function regionClears(app, o) {
  const over = regionOverwrites(o), own = LORE[o.props.kind].overwrites, same = (a, b) => a.length === b.length && a.every(k => b.includes(k));
  return [
    h("p", { class: "quiet", title: "Regions overlap and all apply — unless the one on top clears a kind: a safe zone in a haunted wood clears the wood's encounters inside itself." }, "Inside it, it clears from the regions beneath it:"),
    Object.entries(LORE).map(([k, v]) => h("label", { class: "layer" },
      h("input", { type: "checkbox", checked: over.includes(k), onchange: e => { const next = Object.keys(LORE).filter(x => x === k ? e.target.checked : over.includes(x)); set(app, o, { "props.overwrites": same(next, own) ? null : next }); } }), v.word))
  ];
}

// PART OF: the tree, for one thing or several. Offered as wholes: the areas, anything named, anything that already
// has parts — never the things themselves or their own parts. (The outliner shows the whole tree, and takes a drag.)
function partOf(app, objs) {
  const doc = app.store.doc, ids = objs.map(o => o.id), own = withinOf(doc, ids), has = new Set(Object.values(doc.objects).map(x => x.parent));
  const parents = new Set(objs.map(o => o.parent || NONE)), now = parents.size === 1 ? [...parents][0] : MIXED;
  const wholes = Object.values(app.sheet.objects).filter(x => !own.has(x.id) && (x.type === "area" || TYPES[x.type].gathers || x.meta.name || has.has(x.id) || parents.has(x.id)));
  const table = { ...(now === MIXED ? { [MIXED]: { word: "Different things" } } : {}), [NONE]: { word: "Nothing" }, ...Object.fromEntries(wholes.map(x => [x.id, { word: nameOf(app, x) + " (" + x.id + ")" }])) };
  return row("Part of", select(table, now, v => { if (v !== MIXED) reparent(app, ids, v === NONE ? null : v); }));
}
// ── THE BORDER of an area or a line (props.border; BORDERS) ──
// The style "None" is a border of NOTHING (the owner, 2026-12-08: a river's bank — "I'd just call it 'none'"): at
// no width there is no border at all; given a width, the ground is kept clear that far out.
// the width a border of a style begins at: its real width when it has one (a wall), else as wide as it looks at this zoom
const fixed = v => BORDERS[v].real || 0;
const begin = (app, v) => fixed(v) || BORDERS[v].width / app.cam.ppm;
// a border with stamps or a body of its own is dealt, as a fill is: it can be rerolled
const dealt = b => !!b && !!(BORDERS[b.style].fill || BORDERS[b.style].body);
// over: what the thing clears beneath it — its border clears the same.
// The owner, 2026-12-08: "Let's make a section for 'Border:' then add style, width and edges beneath it."
function border(app, o, over) {
  const b = o.props.border, style = b ? b.style : "none", put = next => set(app, o, { "props.border": next });
  const pick = row("Style", select(BORDERS, style, v => put(v === "none" ? null : { style: v, width: b && !fixed(v) ? b.width : begin(app, v) })));
  pick.title = "What lies along its outside: round an area, along both sides of a line. None draws nothing — give it a width and the ground is kept clear that far out: a river's bank, the edge of a wood.";
  return part("Border",
    pick,
    width(app, b ? b.width : 0, w => put(w > 0 ? { style, width: w } : null), begin(app, style)),
    edges(app, o),
    b && !over.length ? h("p", { class: "quiet" }, "It clears nothing beneath it (below), so its border keeps nothing off.") : null);
}
const FIELDS = {
  area(app, o) {
    const rule = FILLS[o.props.fill], b = o.props.border, box = outlineOf(o.geometry).bbox, holds = TYPES.area.holds(o);
    return [
      // what it IS comes first, under its name (the owner, 2026-12-08: "move 'Style' to directly under 'Name'")
      row("Fill", select(FILLS, o.props.fill, v => set(app, o, { "props.fill": v }))),
      length(o),
      // how big it really is: a town drawn a day's walk across is easy to do without noticing
      row("Size", h("output", { style: "width:auto; flex:1; text-align:left; white-space:normal" }, metres(Math.max(box[2] - box[0], box[3] - box[1])) + " across" + (holds ? " · " + holds : ""))),
      rule.plan ? h("p", { class: "quiet" }, "Close in it is its plan. Double-click one of its " + rule.things + " to make it a thing of its own: one you can name, link, mark and give levels.") : null,
      rule.treads ? row("Stairs",
        h("button", { title: "The flight goes the other way: its arrow is turned end for end, its treads stay", onclick: () => set(app, o, { geometry: flipped(o.geometry) }) }, "Turn round"),
        h("button", { class: o.props.across ? "on" : "", title: "Rotate the steps 90° so the treads run along the long side (wide steps along a wall)", onclick: () => set(app, o, { "props.across": o.props.across ? null : true }) }, "Rotate 90°")) : null,
      // whether the flight climbs or descends: shown as a bold up/down arrow
      rule.treads ? row("Goes", h("select", { title: "Whether the flight climbs or descends: shown as a bold up or down arrow", onchange: e => set(app, o, { "props.goes": e.target.value || null }) }, h("option", { value: "", selected: !o.props.goes }, "(not said)"), Object.entries(WAYS).map(([k, w]) => h("option", { value: k, selected: o.props.goes === k }, w.word + " " + w.mark)))) : null,
      rule.stamps ? stampRows(app, o) : null,
      rule.stamps || dealt(b) ? reroll(app, o) : null,
      border(app, o, areaOverwrites(o)),
      clears(app, o, areaOverwrites(o), rule.overwrites),
      handle(app, o, rule.marker)
    ];
  },
  line(app, o) {
    const st = LINES[o.props.style];
    return [
      row("Style", select(LINES, o.props.style, v => set(app, o, { "props.style": v }))),
      length(o),
      width(app, TYPES.line.width(o), w => set(app, o, { "props.width": w })),
      st.fill ? stampRows(app, o) : null,
      st.fill || dealt(o.props.border) ? reroll(app, o) : null,
      // a line with hachures (a cliff) has them on one side: the same line the other way round has them on the other
      st.ticks || (st.row && !st.row.ends) ? row(st.ticks ? "Hachures" : "Side", h("button", { title: "On its other side (the line is turned end for end)", onclick: () => set(app, o, { geometry: flipped(o.geometry) }) }, "Flip")) : null,
      border(app, o, o.props.overwrites || st.overwrites),
      clears(app, o, o.props.overwrites || st.overwrites, st.overwrites)
    ];
  },
  // a name label has no words of its own: it says its thing's name (the Name above is that name)
  label: (app, o) => [
    TYPES.label.bound(o)
      ? h("p", { class: "quiet" }, "This is the name of " + TYPES[named(app, o).type].word + " " + o.parent + ", written on the map. It says what that is called; where it stands and how it is written are its own.")
      : row("Text", h("input", { type: "text", value: o.props.text, maxLength: 80, onchange: e => set(app, o, { "props.text": e.target.value }) })),
    row("Style", select(LABELS, o.props.style, v => set(app, o, { "props.style": v })))
  ],
  region(app, o) {
    const box = outlineOf(o.geometry).bbox, usual = TINTS[LORE[o.props.kind].colour].word;
    return [
      row("Kind", select(LORE, o.props.kind, v => set(app, o, { "props.kind": v }))),
      length(o),
      row("Size", h("output", { style: "width:auto; flex:1; text-align:left" }, metres(Math.max(box[2] - box[0], box[3] - box[1])) + " across")),
      row("Faction", h("input", { type: "text", value: o.props.faction || "", maxLength: 80, placeholder: "Who holds it", onchange: e => set(app, o, { "props.faction": e.target.value.trim() || null }) })),
      row("Colour", select({ [NONE]: { word: "As its kind (" + usual + ")" }, ...TINTS }, o.props.colour || NONE, v => set(app, o, { "props.colour": v === NONE ? null : v }))),
      edges(app, o),
      encounters(app, o),
      regionClears(app, o)
    ];
  },
  // a group has nothing of its own to change: what it is, and how to take it apart
  group: (app, o) => [
    h("p", { class: "quiet" }, descendantsOf(app.store.doc, o.id).length
      ? "A group has no shape of its own: it is where its parts are. Move it, scale it, hide it, copy it or delete it, and they go with it. Click it again on the map to pick one of its parts; drag a thing onto it in the list to add it."
      : "This group has no parts: it is nowhere on the map. Drag things onto it in the list, or delete it."),
    row("", h("button", { title: "The group goes; its parts stay, on their own again (Ctrl+Shift+G)", onclick: () => ungroup(app) }, "Ungroup"))
  ],
  stamp: (app, o) => [
    row("Icon", h("output", { style: "width:auto" }, app.env.icons.get(o.props.icon).name)),
    // a MARKER says what the icon is for; it is then a pin, never smaller on screen than its kind's size
    row("Marker", select({ [NONE]: { word: "No: a picture" }, ...MARKERS }, o.props.kind || NONE, v => set(app, o, { "props.kind": v === NONE ? null : v }))),
    size(app, o),
    turn(app, o),
    isCamera(o) ? row("", h("button", { class: "primary", title: "Open the Camera Render UI for this camera (also available under File → Render UI)", onclick: () => app.renderCamera && app.renderCamera(o) }, "Open Render UI")) : null,
    o.props.kind === "party" ? row("", h("button", { title: "Reveal wall-occluded line-of-sight fog of war around the party", onclick: () => maybeRevealPartyLos(app, { force: true, partyId: o.id }) }, "Reveal party LOS")) : null,
    isCamera(o)
      ? h("p", { class: "quiet" }, "GM-only scene camera: establishes position and orientation only. Invisible to players and never feeds into narrative. Shift+wheel or Turn aims it.")
      : o.props.kind ? h("p", { class: "quiet" }, "A marker is a pin: never smaller than " + MARKERS[o.props.kind].px + " px on screen, and this size close in.") : handle(app, o, false)
  ]
};

// VISIBLE: any thing can be taken off the sheet. It stays in the file and in this list; what is part of it goes with it.
function visible(app, o) {
  const doc = app.store.doc, gone = hiddenOf(doc);
  let by = null;   // the whole it is hidden with, when it is not hidden itself
  if (o.visible !== false) for (let p = doc.objects[o.parent]; p && !by; p = doc.objects[p.parent]) if (p.visible === false) by = p;
  return h("label", { class: "layer", title: "Unticked, it is not drawn — nor is anything that is part of it. It is still on the map: in the list on the left, in the file, and it still clears what is beneath it." },
    h("input", { type: "checkbox", checked: o.visible !== false, onchange: e => set(app, o, { visible: e.target.checked ? null : false }) }),
    "Visible" + (by ? " — but hidden now with " + nameOf(app, by) : gone(o) ? " — hidden" : ""));
}

// FLOOR CONDUIT (row 73): marks any thing (sewer hatch, fireman pole, trapdoor, shaft) as an elevation conduit so
// adding a level above or below automatically clones and links its complement on the new sheet, and double-clicking
// traverses it. Built-in conduits (stairs, shaft, grate, well, hole) are always conduits automatically.
function conduit(app, o) {
  const e = TYPES[o.type];
  if ((e.bound && e.bound(o)) || e.gathers || isCamera(o)) return null;
  const builtIn = builtInConduitOf(o) !== null;
  const list = o.meta.tags || [], tagged = list.includes("conduit");
  return h("label", { class: "layer", title: builtIn
    ? "Built-in elevation conduit: adding a level automatically creates and links its complement, and double-clicking switches floors."
    : "Mark as a floor conduit (e.g. fireman pole, hatch, sewer entry): adding a level automatically clones and links its complement at the same spot, and double-clicking switches floors." },
    h("input", { type: "checkbox", checked: builtIn || tagged, disabled: builtIn, onchange: e => {
      const next = e.target.checked ? [...new Set([...list, "conduit"])] : list.filter(t => t !== "conduit");
      set(app, o, { "meta.tags": next.length ? next : null });
    } }),
    builtIn ? "Floor conduit (built-in)" : "Floor conduit");
}

// what can be done to SEVERAL things together
function several(app, objs) {
  const doc = app.store.doc, ids = objs.map(o => o.id), own = withinOf(doc, ids), parts = own.size - new Set(ids).size;
  const counts = {};
  for (const o of objs) counts[o.type] = (counts[o.type] || 0) + 1;
  const said = Object.entries(counts).map(([type, n]) => n + " " + TYPES[type].word + (n === 1 ? "" : "s")).join(", ");
  return [
    h("p", { class: "quiet" }, objs.length + " things selected: " + said + (parts ? " — " + parts + (parts === 1 ? " part moves with them" : " parts move with them") : "")),
    partOf(app, objs),
    row("Group", h("button", { title: "Make them one group: a thing with no shape of its own, that they are parts of (Ctrl+G)", onclick: () => group(app) }, "Group"),
      objs.some(o => TYPES[o.type].gathers) ? h("button", { title: "Take the selected groups apart (Ctrl+Shift+G)", onclick: () => ungroup(app) }, "Ungroup") : null),
    objs.length === 2 ? apart(app, objs[0], objs[1]) : null,
    objs.length === 2 ? linkTwo(app, objs[0], objs[1]) : null,
    row("Order", h("button", { onclick: () => reorder(app, objs, -1), title: "Lower ( [ )" }, "Lower"), h("button", { onclick: () => reorder(app, objs, 1), title: "Raise ( ] )" }, "Raise")),
    row("", h("button", { onclick: () => remove(app, objs) }, "Delete"), parts ? h("button", { onclick: () => remove(app, objs, true), title: "Remove them and everything that is part of them" }, "Delete with parts") : null),
    h("p", { class: "quiet" }, "Select one thing to change what it is.")
  ];
}

export function inspector(app, objs) {
  if (objs.length !== 1) return several(app, objs);
  const o = objs[0], layers = Object.fromEntries(app.store.doc.layers.map(l => [l.id, l])), parts = descendantsOf(app.store.doc, o.id).filter(d => !unsaid(app.store.doc, d)).length;   // a name not yet given is not a part to speak of
  return [
    h("p", { class: "quiet" }, TYPES[o.type].word + " " + o.id + (parts ? " — " + parts + (parts === 1 ? " part moves with it" : " parts move with it") : "")),
    // its NAME: what it is called everywhere — and on the map, by its name label (core/names.js). A name label's
    // name is its thing's.
    row("Name", h("input", { type: "text", value: named(app, o).meta.name || "", maxLength: 80, placeholder: TYPES[named(app, o).type].title(named(app, o), app.env), onchange: e => rename(app, o, e.target.value) })),
    unwritten(app, o) ? row("", h("button", { title: "Its name is not on the map: this writes it there, as a label that is part of it", onclick: () => writeName(app, o.id) }, "Write its name on the map")) : null,
    FIELDS[o.type](app, o),
    stateRows(app, o),
    visible(app, o),
    conduit(app, o),
    partOf(app, [o]),
    row("Layer", select(layers, o.layer, v => set(app, o, { layer: v }))),
    row("Order", h("button", { onclick: () => reorder(app, o, -1), title: "Lower ( [ )" }, "Lower"), h("button", { onclick: () => reorder(app, o, 1), title: "Raise ( ] )" }, "Raise")),
    row("Notes", h("textarea", { value: o.meta.notes || "", title: "GM notes — stripped from players' copies", onchange: e => set(app, o, { "meta.notes": e.target.value || null }) })),
    row("Player notes", h("textarea", { value: o.meta.publicNotes || "", placeholder: "Shown to players on click", title: "Public notes kept in players' copies and shown when players click this thing", onchange: e => set(app, o, { "meta.publicNotes": e.target.value || null }) })),
    imageRows(app, o),
    tags(app, o),
    fields(app, o),
    linkRows(app, o),
    h("label", { class: "layer" }, h("input", { type: "checkbox", checked: !!o.meta.gm, onchange: e => set(app, o, { "meta.gm": e.target.checked ? true : null }) }), "These notes are for the GM only"),
    TYPES[o.type].gathers
      ? row("", h("button", { onclick: () => remove(app, o), title: "Remove the group and everything in it (Ungroup removes the group alone)" }, parts ? "Delete with its parts" : "Delete"))
      : row("", h("button", { onclick: () => remove(app, o) }, "Delete"), parts ? h("button", { onclick: () => remove(app, o, true), title: "Remove it and everything that is part of it" }, "Delete with parts") : null)
  ];
}

export function layers(app) {
  return app.store.doc.layers.map(l => h("label", { class: "layer" },
    h("input", { type: "checkbox", checked: !app.hidden.has(l.id), onchange: e => { if (e.target.checked) app.hidden.delete(l.id); else app.hidden.add(l.id); app.redraw(true); } }),
    l.name, l.gm ? h("span", { class: "gm", title: "For the GM: switch it off before showing the screen" }, "GM") : null));
}
