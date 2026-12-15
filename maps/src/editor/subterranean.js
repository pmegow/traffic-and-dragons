// editor/subterranean.js — SUBTERRANEAN COMPLEX GENERATOR DIALOG (TODO rows 97, 111):
// Compact non-blocking floating panel for stamping, rerolling, and reverting procedural subterranean complexes
// with live canvas footprint preview (Size rectangle or Selected shape polygon fill) in one atomic undoable batch.
import { SUBTERRANEAN_PRESETS, subterraneanBounds, generateSubterranean, TYPES, inDoc, MapError } from "../core/index.js";
import { makeFloating } from "./float.js";
import { h } from "./dom.js";

const isFillableShape = o => !!o && (o.type === "area" || o.type === "region") && o.geometry && Array.isArray(o.geometry.pts) && o.geometry.pts.length >= 3;

export function createSubterraneanGenerator(app) {
  let boundStore = null, unsubStore = null;
  let sessionLevel = null;
  let undoDepth = 0;         // number of store commits since pre-generation baseline
  let lastGenRev = null;     // store.rev right after our last generator apply
  let preSelection = [];     // selection snapshot before first generation (restored on Revert)
  let lockedShape = null;    // { id, name, type, polygon, removeShape } preserved across Reroll/Re-generate
  let lastAnchored = false;  // whether the current previewed generation actually anchored to a pre-existing conduit
  let removeTouched = false; // whether user manually toggled "Replace guide shape"
  let lastSeed = 42;
  let state = {
    mode: "size",            // "size" | "shape"
    removeShape: true,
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

  function bindStore() {
    if (boundStore === app.store) return;
    if (unsubStore) { unsubStore(); unsubStore = null; }
    boundStore = app.store;
    undoDepth = 0; lastGenRev = null; lockedShape = null; preSelection = [];
    if (boundStore) {
      unsubStore = boundStore.on(({ why }) => {
        if (why === "apply" || why === "redo") {
          if (undoDepth > 0) undoDepth++;
        } else if (why === "undo") {
          if (undoDepth > 0) undoDepth--;
          if (undoDepth === 0) { lastGenRev = null; lockedShape = null; }
        }
      });
    }
  }

  function selectedShapeObj() {
    if (!app.store) return null;
    const all = app.selectedAll ? app.selectedAll() : [];
    return all.find(isFillableShape) || null;
  }

  function activeShapeSpec() {
    const sel = selectedShapeObj();
    if (sel) {
      const name = (sel.meta && sel.meta.name) || TYPES[sel.type].title(sel, inDoc(app.env, app.store.doc));
      return { id: sel.id, name, type: sel.type, polygon: sel.geometry };
    }
    if (lockedShape && undoDepth > 0 && app.store && app.store.rev === lastGenRev) {
      return lockedShape;
    }
    return null;
  }

  function currentBoundsOpts() {
    const isFreshGen = undoDepth > 0 && lastGenRev !== null && app.store && app.store.rev === lastGenRev;
    const base = {
      preset: state.preset,
      dungeonShare: state.dungeonShare,
      level: app.level,
      ...(isFreshGen && !lastAnchored ? { anchor: false } : {})
    };
    if (state.mode === "shape") {
      const sp = activeShapeSpec();
      if (!sp) return null;
      return { ...base, polygon: sp.polygon };
    }
    return {
      ...base,
      center: [app.cam.x, app.cam.y],
      width: state.width,
      height: state.height
    };
  }

  const presetSel = h("select", {
    onchange: e => {
      const k = e.target.value, p = SUBTERRANEAN_PRESETS[k];
      state.preset = k;
      state.name = p.name; nameEl.value = p.name;
      state.dungeonShare = p.dungeonShare; mixEl.value = String(Math.round(p.dungeonShare * 100)); mixVal.textContent = mixEl.value + "%";
      state.river = p.river; riverEl.checked = p.river;
      state.pools = p.pools; poolsEl.value = String(Math.round(p.pools * 100)); poolsVal.textContent = poolsEl.value + "%";
      state.furnish = p.furnish; furnishEl.checked = p.furnish;
      app.redraw();
    }
  }, Object.entries(SUBTERRANEAN_PRESETS).map(([k, p]) => h("option", { value: k }, p.word)));

  const nameEl = h("input", { type: "text", value: state.name, oninput: e => { state.name = e.target.value; } });
  const widthEl = h("input", { type: "number", min: 22, max: 140, step: 2, value: String(state.width), oninput: e => { state.width = +e.target.value || 48; app.redraw(); } });
  const heightEl = h("input", { type: "number", min: 22, max: 140, step: 2, value: String(state.height), oninput: e => { state.height = +e.target.value || 52; app.redraw(); } });
  const mixVal = h("span", { class: "quiet" }, Math.round(state.dungeonShare * 100) + "%");
  const mixEl = h("input", { type: "range", min: 0, max: 100, step: 5, value: String(Math.round(state.dungeonShare * 100)), oninput: e => { state.dungeonShare = +e.target.value / 100; mixVal.textContent = e.target.value + "%"; app.redraw(); } });
  const riverEl = h("input", { type: "checkbox", checked: state.river, onchange: e => { state.river = e.target.checked; } });
  const poolsVal = h("span", { class: "quiet" }, Math.round(state.pools * 100) + "%");
  const poolsEl = h("input", { type: "range", min: 0, max: 100, step: 5, value: String(Math.round(state.pools * 100)), oninput: e => { state.pools = +e.target.value / 100; poolsVal.textContent = e.target.value + "%"; } });
  const furnishEl = h("input", { type: "checkbox", checked: state.furnish, onchange: e => { state.furnish = e.target.checked; } });
  const seedEl = h("input", { type: "number", min: 0, max: 2147483647, value: String(state.seed), oninput: e => { state.seed = (+e.target.value >>> 0); } });
  const removeShapeEl = h("input", {
    type: "checkbox", checked: state.removeShape,
    onchange: e => { removeTouched = true; state.removeShape = e.target.checked; }
  });
  const shapeInfoEl = h("div", { class: "quiet sub-shape-info" }, "");
  const statusEl = h("div", { class: "ai-status quiet" }, "Stamps real editable rooms, caverns, tunnels, rivers, doors, stairs & props in one undoable batch.");

  const modeSizeBtn = h("button", { type: "button", class: "on", onclick: () => setMode("size") }, "Size");
  const modeShapeBtn = h("button", { type: "button", onclick: () => setMode("shape") }, "Selected shape");
  const generateBtn = h("button", { class: "ai-apply", type: "button", onclick: () => runGenerate(false) }, "Generate");
  const rerollBtn = h("button", { type: "button", disabled: true, onclick: () => runGenerate(true) }, "Reroll");
  const revertBtn = h("button", { type: "button", disabled: true, title: "Restore what was on the map before generating", onclick: () => runRevert() }, "Revert");

  const rowEl = (lbl, ...kids) => h("div", { class: "row" }, h("label", {}, lbl), ...kids);
  const sizeRow = rowEl("Size (m)", widthEl, h("span", { class: "quiet" }, "×"), heightEl);
  const shapeRow = h("div", { class: "sub-shape-box", hidden: true },
    shapeInfoEl,
    h("label", { class: "layer" }, removeShapeEl, "Replace guide shape")
  );

  function setMode(next) {
    state.mode = next === "shape" ? "shape" : "size";
    updateControls();
    app.redraw();
  }

  function updateControls() {
    modeSizeBtn.classList.toggle("on", state.mode === "size");
    modeShapeBtn.classList.toggle("on", state.mode === "shape");
    sizeRow.hidden = state.mode !== "size";
    shapeRow.hidden = state.mode !== "shape";

    const sp = activeShapeSpec();
    if (state.mode === "shape") {
      if (sp) {
        if (!removeTouched && selectedShapeObj()) {
          state.removeShape = sp.type === "area";
          removeShapeEl.checked = state.removeShape;
        }
        try {
          const isFreshGen = undoDepth > 0 && lastGenRev !== null && app.store && app.store.rev === lastGenRev;
          const b = subterraneanBounds(app.store.doc, app.env, { preset: state.preset, dungeonShare: state.dungeonShare, level: app.level, polygon: sp.polygon, ...(isFreshGen && !lastAnchored ? { anchor: false } : {}) });
          shapeInfoEl.className = "quiet sub-shape-info";
          shapeInfoEl.textContent = `Filling “${sp.name}” (${Math.round(b.width)} × ${Math.round(b.height)} m)` + (b.anchor ? " · anchored to stairs" : "");
          generateBtn.disabled = false;
        } catch (e) {
          shapeInfoEl.className = "ai-err sub-shape-info";
          shapeInfoEl.textContent = e instanceof MapError ? e.message : String(e);
          generateBtn.disabled = true;
        }
      } else {
        shapeInfoEl.className = "quiet sub-shape-info";
        shapeInfoEl.textContent = "Select an Area or Lore Region polygon on the map to fill it.";
        generateBtn.disabled = true;
      }
    } else {
      generateBtn.disabled = false;
    }

    const canStepBack = undoDepth > 0 && app.store && app.store.canUndo();
    const canRerollNow = canStepBack && lastGenRev !== null && app.store.rev === lastGenRev;
    revertBtn.disabled = !canStepBack;
    rerollBtn.disabled = !canRerollNow;
  }

  function runGenerate(reroll) {
    if (!app.store) return;
    bindStore();
    try {
      const replacingInPlace = undoDepth > 0 && lastGenRev !== null && app.store.rev === lastGenRev && app.store.canUndo();
      if (undoDepth === 0) {
        preSelection = [...app.selection];
        sessionLevel = app.level;
      }

      // Capture target shape BEFORE any in-place undo so Reroll keeps the exact polygon even after removal
      let shapeSpec = state.mode === "shape" ? activeShapeSpec() : null;
      if (state.mode === "shape" && !shapeSpec) {
        throw new MapError("Select an Area or Lore Region polygon on the map first, or switch Bounds to Size.");
      }

      if (replacingInPlace) {
        app.store.undo(); // decrements undoDepth via listener
      }

      if (reroll) {
        state.seed = ((lastSeed * 1664525 + 1013904223) >>> 0) % 100000;
        seedEl.value = String(state.seed);
      }
      lastSeed = state.seed;

      const genOpts = {
        preset: state.preset,
        name: state.name,
        dungeonShare: state.dungeonShare,
        river: state.river,
        pools: state.pools,
        furnish: state.furnish,
        seed: state.seed,
        level: app.level
      };
      if (state.mode === "shape") {
        genOpts.polygon = shapeSpec.polygon;
        if (state.removeShape && app.store.doc.objects[shapeSpec.id]) {
          genOpts.removeShapeId = shapeSpec.id;
        }
      } else {
        genOpts.center = [app.cam.x, app.cam.y];
        genOpts.width = state.width;
        genOpts.height = state.height;
      }

      const res = generateSubterranean(app.store.doc, app.env, genOpts);
      const wasZero = undoDepth === 0;
      app.store.apply(res.ops);
      if (wasZero) undoDepth = 1; // listener only increments when undoDepth > 0, so seed first step cleanly
      lastGenRev = app.store.rev;
      lastAnchored = !!res.anchor;
      lockedShape = state.mode === "shape" ? { ...shapeSpec, removeShape: state.removeShape } : null;

      app.select(null);
      app.refresh();
      updateControls();
      const shapeNote = state.mode === "shape" ? ` Fitted to “${shapeSpec.name}”.` : "";
      const anchorNote = res.anchor ? " Anchored onto existing stairs/conduit." : "";
      statusEl.className = "ai-status quiet";
      statusEl.textContent = res.summary + shapeNote + anchorNote + " Click Revert or Ctrl+Z to restore.";
      app.status("Generated " + res.summary + shapeNote + anchorNote);
    } catch (e) {
      statusEl.className = "ai-status ai-err";
      statusEl.textContent = e instanceof MapError ? e.message : (e && e.message) || String(e);
      updateControls();
    }
  }

  function runRevert() {
    if (!app.store || undoDepth <= 0 || !app.store.canUndo()) return;
    while (undoDepth > 0 && app.store.canUndo()) {
      app.store.undo();
    }
    undoDepth = 0;
    lastGenRev = null;
    lockedShape = null;
    const restore = preSelection.filter(id => app.sheet && app.sheet.objects[id]);
    app.selection = restore;
    app.point = null;
    app.refresh();
    updateControls();
    statusEl.className = "ai-status quiet";
    statusEl.textContent = "Reverted to what was there before.";
    app.status("Reverted subterranean generation.");
  }

  // Live footprint preview painted on the canvas overlay while this floating dialog is open
  function drawOverlay(o) {
    if (dialog.hidden || !app.store) return;
    const opts = currentBoundsOpts();
    if (!opts) return;
    let b;
    try { b = subterraneanBounds(app.store.doc, app.env, opts); } catch { return; }
    const ctx = o.ctx;
    ctx.save();
    ctx.strokeStyle = o.mark;
    ctx.fillStyle = o.mark;

    if (b.polygon && b.polygon.length >= 3) {
      ctx.beginPath();
      b.polygon.forEach((p, i) => {
        const s = app.toScreen(p[0], p[1]);
        if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]);
      });
      ctx.closePath();
      ctx.globalAlpha = 0.08;
      ctx.fill();
      ctx.globalAlpha = 0.92;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 5]);
      ctx.stroke();
    } else {
      const p0 = app.toScreen(b.x0, b.y0), p1 = app.toScreen(b.x1, b.y1);
      const rw = p1[0] - p0[0], rh = p1[1] - p0[1];
      ctx.globalAlpha = 0.07;
      ctx.fillRect(p0[0], p0[1], rw, rh);
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([8, 5]);
      ctx.strokeRect(p0[0], p0[1], rw, rh);

      // Crisp corner brackets so the target box reads like an architectural crop frame
      ctx.setLineDash([]);
      ctx.lineWidth = 2.4;
      const tick = Math.min(12, Math.max(5, Math.min(rw, rh) * 0.14));
      for (const [cx, cy, dx, dy] of [
        [p0[0], p0[1], 1, 1], [p1[0], p0[1], -1, 1],
        [p0[0], p1[1], 1, -1], [p1[0], p1[1], -1, -1]
      ]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * tick, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * tick);
        ctx.stroke();
      }

      // Faint Dungeon / Cavern split line when hybrid mix is active
      if (state.dungeonShare >= 0.18 && state.dungeonShare <= 0.85) {
        const sy = app.toScreen(b.x0, b.splitY)[1];
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(p0[0] + 4, sy);
        ctx.lineTo(p1[0] - 4, sy);
        ctx.stroke();
      }
    }

    // Crisp pill badge showing footprint dimensions above top edge
    const topMid = app.toScreen(b.cx, b.y0);
    const sp = state.mode === "shape" ? activeShapeSpec() : null;
    const label = (sp ? `Fill “${sp.name}” · ` : "") + `${Math.round(b.width)} × ${Math.round(b.height)} m` + (b.anchor ? " · anchored" : "");
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.95;
    ctx.font = "600 11.5px system-ui, -apple-system, sans-serif";
    const tw = ctx.measureText(label).width;
    const bw = tw + 14, bh = 20;
    const bx = Math.round(topMid[0] - bw / 2), by = Math.max(8, Math.round(topMid[1] - bh - 6));
    ctx.fillStyle = o.mark;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 4); else ctx.rect(bx, by, bw, bh);
    ctx.fill();
    ctx.fillStyle = o.paper;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5);
    ctx.restore();
  }

  function sync() {
    bindStore();
    if (dialog.hidden) return;
    if (sessionLevel !== null && app.level !== sessionLevel) {
      undoDepth = 0; lastGenRev = null; lockedShape = null; sessionLevel = app.level;
    }
    updateControls();
  }

  const headEl = h("div", { class: "ai-head", title: "Drag to move Subterranean Generator" },
    h("strong", {}, "Generate Subterranean Complex"),
    h("button", { class: "ai-close", type: "button", title: "Close", onclick: () => close() }, "×")
  );
  const dialog = h("div", { class: "sub-dialog", hidden: true, role: "dialog", "aria-label": "Generate subterranean complex" },
    headEl,
    h("div", { class: "ai-body" },
      h("div", { class: "sub-controls" },
        rowEl("Preset", presetSel),
        rowEl("Name", nameEl),
        rowEl("Bounds", h("div", { class: "sub-seg", role: "group", "aria-label": "Generator bounds mode" }, modeSizeBtn, modeShapeBtn)),
        sizeRow,
        shapeRow,
        rowEl("Dungeon", mixEl, mixVal),
        rowEl("Pools", poolsEl, poolsVal),
        rowEl("Seed", seedEl, h("button", { type: "button", title: "Random seed", onclick: () => { state.seed = Math.floor(Math.random() * 100000); seedEl.value = String(state.seed); } }, "🎲")),
        h("div", { class: "chips" },
          h("label", { class: "layer" }, riverEl, "Underground river & bridges"),
          h("label", { class: "layer" }, furnishEl, "Furnish rooms & caverns")
        )
      ),
      h("div", { class: "ai-actions" },
        generateBtn,
        rerollBtn,
        revertBtn,
        h("button", { type: "button", onclick: () => close() }, "Done")
      ),
      statusEl
    )
  );
  document.body.appendChild(dialog);
  const floating = makeFloating(dialog, headEl);

  function open() {
    bindStore();
    undoDepth = 0;
    lastGenRev = null;
    lockedShape = null;
    removeTouched = false;
    sessionLevel = app.level;
    preSelection = [...app.selection];
    // Auto-pick "Selected shape" if an Area/Region polygon is already selected when opening!
    const sel = selectedShapeObj();
    state.mode = sel ? "shape" : "size";
    if (sel) {
      state.removeShape = sel.type === "area";
      removeShapeEl.checked = state.removeShape;
    }
    dialog.hidden = false;
    floating.raise();
    updateControls();
    app.redraw();
    presetSel.focus();
  }
  function close() {
    dialog.hidden = true;
    app.redraw();
  }
  dialog.addEventListener("keydown", e => {
    if (e.key === "Escape" && !dialog.hidden) { e.preventDefault(); close(); }
  });

  return { open, close, sync, drawOverlay, isOpen: () => !dialog.hidden };
}
