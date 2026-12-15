// editor/subterranean.js — SUBTERRANEAN COMPLEX GENERATOR DIALOG (TODO row 97):
// Compact non-blocking floating panel for stamping and rerolling procedural subterranean complexes
// (worked dungeons, natural caverns, hybrid dungeon+cavern+river layouts) in one atomic undoable batch.
import { SUBTERRANEAN_PRESETS, generateSubterranean, MapError } from "../core/index.js";
import { makeFloating } from "./float.js";
import { h } from "./dom.js";

export function createSubterraneanGenerator(app) {
  let lastRev = null;
  let lastSeed = 42;
  let state = {
    preset: "hybrid",
    name: SUBTERRANEAN_PRESETS.hybrid.name,
    width: 58,
    height: 48,
    dungeonShare: SUBTERRANEAN_PRESETS.hybrid.dungeonShare,
    river: SUBTERRANEAN_PRESETS.hybrid.river,
    pools: SUBTERRANEAN_PRESETS.hybrid.pools,
    furnish: SUBTERRANEAN_PRESETS.hybrid.furnish,
    seed: 42
  };

  const presetSel = h("select", {
    onchange: e => {
      const k = e.target.value, p = SUBTERRANEAN_PRESETS[k];
      state.preset = k;
      state.name = p.name; nameEl.value = p.name;
      state.dungeonShare = p.dungeonShare; mixEl.value = String(Math.round(p.dungeonShare * 100)); mixVal.textContent = mixEl.value + "%";
      state.river = p.river; riverEl.checked = p.river;
      state.pools = p.pools; poolsEl.value = String(Math.round(p.pools * 100)); poolsVal.textContent = poolsEl.value + "%";
      state.furnish = p.furnish; furnishEl.checked = p.furnish;
    }
  }, Object.entries(SUBTERRANEAN_PRESETS).map(([k, p]) => h("option", { value: k }, p.word)));

  const nameEl = h("input", { type: "text", value: state.name, oninput: e => { state.name = e.target.value; } });
  const widthEl = h("input", { type: "number", min: 22, max: 140, step: 2, value: String(state.width), oninput: e => { state.width = +e.target.value || 48; } });
  const heightEl = h("input", { type: "number", min: 22, max: 140, step: 2, value: String(state.height), oninput: e => { state.height = +e.target.value || 52; } });
  const mixVal = h("span", { class: "quiet" }, Math.round(state.dungeonShare * 100) + "%");
  const mixEl = h("input", { type: "range", min: 0, max: 100, step: 5, value: String(Math.round(state.dungeonShare * 100)), oninput: e => { state.dungeonShare = +e.target.value / 100; mixVal.textContent = e.target.value + "%"; } });
  const riverEl = h("input", { type: "checkbox", checked: state.river, onchange: e => { state.river = e.target.checked; } });
  const poolsVal = h("span", { class: "quiet" }, Math.round(state.pools * 100) + "%");
  const poolsEl = h("input", { type: "range", min: 0, max: 100, step: 5, value: String(Math.round(state.pools * 100)), oninput: e => { state.pools = +e.target.value / 100; poolsVal.textContent = e.target.value + "%"; } });
  const furnishEl = h("input", { type: "checkbox", checked: state.furnish, onchange: e => { state.furnish = e.target.checked; } });
  const seedEl = h("input", { type: "number", min: 0, max: 2147483647, value: String(state.seed), oninput: e => { state.seed = (+e.target.value >>> 0); } });
  const statusEl = h("div", { class: "ai-status quiet" }, "Stamps real editable rooms, caverns, tunnels, rivers, doors, stairs & props in one undoable batch.");
  const rerollBtn = h("button", { type: "button", disabled: true, onclick: () => runGenerate(true) }, "Reroll");

  function runGenerate(reroll) {
    if (!app.store) return;
    try {
      // If rerolling right after our last generation, undo the previous batch in place first
      if (reroll && lastRev !== null && app.store.rev === lastRev && app.store.canUndo()) {
        app.store.undo();
      }
      if (reroll) {
        state.seed = ((lastSeed * 1664525 + 1013904223) >>> 0) % 100000;
        seedEl.value = String(state.seed);
      }
      lastSeed = state.seed;
      const res = generateSubterranean(app.store.doc, app.env, {
        preset: state.preset,
        name: state.name,
        center: [app.cam.x, app.cam.y],
        width: state.width,
        height: state.height,
        dungeonShare: state.dungeonShare,
        river: state.river,
        pools: state.pools,
        furnish: state.furnish,
        seed: state.seed,
        level: app.level
      });
      app.store.apply(res.ops);
      lastRev = app.store.rev;
      rerollBtn.disabled = false;
      app.select(null);
      app.refresh();
      const anchorNote = res.anchor ? " Anchored onto existing stairs/conduit." : "";
      statusEl.className = "ai-status quiet";
      statusEl.textContent = res.summary + anchorNote + " Ctrl+Z undoes all.";
      app.status("Generated " + res.summary + anchorNote);
    } catch (e) {
      statusEl.className = "ai-status ai-err";
      statusEl.textContent = e instanceof MapError ? e.message : (e && e.message) || String(e);
    }
  }

  const rowEl = (lbl, ...kids) => h("div", { class: "row" }, h("label", {}, lbl), ...kids);
  const headEl = h("div", { class: "ai-head", title: "Drag to move Subterranean Generator" },
    h("strong", {}, "Generate Subterranean Complex"),
    h("span", { class: "ai-pill quiet" }, "Editable vector layout"),
    h("button", { class: "ai-close", type: "button", title: "Close", onclick: () => close() }, "×")
  );
  const dialog = h("div", { class: "sub-dialog", hidden: true, role: "dialog", "aria-label": "Generate subterranean complex" },
    headEl,
    h("div", { class: "ai-body" },
      h("div", { class: "sub-controls" },
        rowEl("Preset", presetSel),
        rowEl("Name", nameEl),
        rowEl("Size (m)", widthEl, h("span", { class: "quiet" }, "×"), heightEl),
        rowEl("Dungeon", mixEl, mixVal),
        rowEl("Pools", poolsEl, poolsVal),
        rowEl("Seed", seedEl, h("button", { type: "button", title: "Random seed", onclick: () => { state.seed = Math.floor(Math.random() * 100000); seedEl.value = String(state.seed); } }, "🎲")),
        h("div", { class: "chips" },
          h("label", { class: "layer" }, riverEl, "Underground river & bridges"),
          h("label", { class: "layer" }, furnishEl, "Furnish rooms & caverns")
        )
      ),
      h("div", { class: "ai-actions" },
        h("button", { class: "ai-apply", type: "button", onclick: () => runGenerate(false) }, "Generate"),
        rerollBtn,
        h("button", { type: "button", onclick: () => close() }, "Done")
      ),
      statusEl
    )
  );
  document.body.appendChild(dialog);
  const floating = makeFloating(dialog, headEl);

  function open() {
    lastRev = null;
    rerollBtn.disabled = true;
    dialog.hidden = false;
    floating.raise();
    presetSel.focus();
  }
  function close() {
    dialog.hidden = true;
  }
  dialog.addEventListener("keydown", e => {
    if (e.key === "Escape" && !dialog.hidden) { e.preventDefault(); close(); }
  });

  return { open, close, isOpen: () => !dialog.hidden };
}
