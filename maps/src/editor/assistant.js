// editor/assistant.js — AI MAP ASSISTANT MODAL (TODO row 74, modeled on TnD's designer-assistant-ui.js):
// reviewable detached proposal workflow. Captures app.store.rev before calling the LLM, dry-runs every proposed op on
// a detached clone via core/assistant.js (`prepareProposal`), shows a readable diff list, refuses stale applies, and
// applies the entire proposal in ONE undoable transaction (`Ctrl+Z` undoes everything).
// Includes a '?' help button in the BYOK settings panel walking users step-by-step through creating & pasting a key.
import { runAssistantBuild, setDressPrompt, isSubterranean, TYPES } from "../core/index.js";
import { PROVIDERS, loadLlmConfig, saveLlmConfig, modelFor, keyFor, probeLocalProxy, fetchProviderModels, callLlm } from "./llm.js";
import { makeFloating } from "./float.js";
import { h } from "./dom.js";

const KEY_HELP = {
  anthropic: {
    site: "console.anthropic.com",
    url: "https://console.anthropic.com/settings/keys",
    steps: [
      "Sign in at console.anthropic.com (create an account and add a small API credit balance if prompted).",
      "Open Settings → API Keys and click “Create Key”.",
      "Copy the key (it starts with sk-ant-…) and paste it into the API key box above."
    ]
  },
  openai: {
    site: "platform.openai.com",
    url: "https://platform.openai.com/api-keys",
    steps: [
      "Sign in at platform.openai.com and open API Keys in your dashboard.",
      "Click “Create new secret key” and copy it (it starts with sk-…).",
      "Paste the key into the API key box above (note: ChatGPT Plus and API billing are separate)."
    ]
  },
  gemini: {
    site: "aistudio.google.com",
    url: "https://aistudio.google.com/apikey",
    steps: [
      "Sign in with a Google account at aistudio.google.com/apikey.",
      "Click “Create API key” and copy the generated key (it starts with AIza…).",
      "Paste the key into the API key box above."
    ]
  }
};

export function createAssistant(app) {
  let cfg = loadLlmConfig();
  let proxyStatus = { anthropic: false, openai: false, gemini: false };
  let probed = false;
  let busy = false;
  let abortCtrl = null;
  let progressLabel = "Thinking…";
  let timer = null;
  let keyDebounce = null;
  let modelFetchSeq = 0;
  let liveModels = {};     // provider → { keySig, models: [{ id, label }], note }
  let proposal = null;     // { rev, reply, ops, changes, counts }
  let previous = null;     // { prompt, reply, applied } for follow-up continuity
  let buildingKind = null; // optional INTERIORS kind when opened from Interior panel

  // ── DOM nodes ──
  const ctxPill = h("span", { class: "ai-pill quiet" });
  const closeBtn = h("button", { type: "button", class: "ai-close", title: "Close (Escape)", "aria-label": "Close AI Assistant", onclick: close }, "×");

  const providerSel = h("select", { "aria-label": "AI provider" },
    Object.entries(PROVIDERS).map(([id, p]) => h("option", { value: id }, p.word)));
  const modelSel = h("select", { "aria-label": "AI model" });
  const refreshModelsBtn = h("button", {
    type: "button",
    class: "ai-help-btn",
    title: "Fetch currently available models from this provider",
    "aria-label": "Refresh available models",
    onclick: () => refreshModels(true)
  }, "↻");
  const modelNote = h("div", { class: "ai-model-note quiet" });
  const keyInput = h("input", { type: "password", autocomplete: "off", spellcheck: false, "aria-label": "API key" });
  const helpBox = h("div", { class: "ai-help", hidden: true });
  const helpBtn = h("button", {
    type: "button",
    class: "ai-help-btn",
    title: "How to get and add an API key",
    "aria-label": "How to get and add an API key",
    "aria-expanded": "false",
    onclick: () => {
      helpBox.hidden = !helpBox.hidden;
      helpBtn.setAttribute("aria-expanded", String(!helpBox.hidden));
      helpBtn.classList.toggle("on", !helpBox.hidden);
    }
  }, "?");
  const clearKeyBtn = h("button", {
    type: "button",
    title: "Remove the saved API key for this provider from this browser",
    onclick: () => {
      delete cfg.keys[cfg.provider];
      delete liveModels[cfg.provider];
      saveLlmConfig(cfg);
      keyInput.value = "";
      syncSettingsUi();
    }
  }, "Clear");
  const keyStatus = h("span", { class: "ai-key-status quiet" });
  const settingsSummary = h("summary", {}, "AI Settings ", keyStatus);
  const settingsDetails = h("details", { class: "ai-settings" },
    settingsSummary,
    h("div", { class: "ai-settings-body" },
      h("div", { class: "row" }, h("label", {}, "Provider"), providerSel),
      h("div", { class: "row" }, h("label", {}, "Model"), modelSel, refreshModelsBtn),
      modelNote,
      h("div", { class: "row" }, h("label", {}, "API key"), keyInput, helpBtn, clearKeyBtn),
      helpBox
    )
  );

  const promptEl = h("textarea", {
    class: "ai-prompt",
    rows: 4,
    placeholder: "Describe what you want to build, set-dress, or ask about this map… (Ctrl+Enter to send)"
  });
  const quickRow = h("div", { class: "ai-quick" });
  const sendBtn = h("button", { type: "button", class: "ai-send", onclick: send }, "Send request");
  const cancelBtn = h("button", { type: "button", class: "ai-cancel", hidden: true, onclick: cancel }, "Cancel");
  const applyBtn = h("button", { type: "button", class: "ai-apply", hidden: true, onclick: apply }, "Apply changes");
  const resetBtn = h("button", { type: "button", class: "ai-reset", hidden: true, title: "Clear follow-up context", onclick: resetChat }, "New chat");
  const statusEl = h("span", { class: "ai-status quiet", role: "status", "aria-live": "polite" });
  const replyEl = h("div", { class: "ai-reply", hidden: true });
  const diffEl = h("div", { class: "ai-diff", hidden: true });

  const headEl = h("div", { class: "ai-head", title: "Drag to move AI Assistant" },
    h("strong", {}, "AI Map Assistant"),
    ctxPill,
    closeBtn
  );
  const dialog = h("div", { id: "assistantModal", class: "ai-dialog ai-float", role: "dialog", "aria-modal": "false", "aria-label": "AI Map Assistant", hidden: true },
    headEl,
    settingsDetails,
    h("div", { class: "ai-body" },
      quickRow,
      promptEl,
      h("div", { class: "ai-actions" }, sendBtn, cancelBtn, applyBtn, resetBtn, statusEl),
      replyEl,
      diffEl
    )
  );
  document.body.append(dialog);
  const floating = makeFloating(dialog, headEl);

  // ── Settings helpers ──
  function renderHelp() {
    const p = PROVIDERS[cfg.provider], info = KEY_HELP[cfg.provider];
    helpBox.replaceChildren(
      h("p", { class: "ai-help-title" }, "How to add your " + p.word + " API key:"),
      h("ol", { class: "ai-help-steps" }, info.steps.map(s => h("li", {}, s))),
      h("p", { class: "quiet" },
        "Open ",
        h("a", { href: info.url, target: "_blank", rel: "noopener noreferrer" }, info.site),
        " in a new tab. Your key is stored only in this browser (localStorage) and sent directly to " + p.word + " — never to any other server."),
      h("p", { class: "quiet" }, "Tip: when running locally via tools/serve.js, you can also set ANTHROPIC_API_KEY, OPENAI_API_KEY, or GEMINI_API_KEY in your environment instead of pasting a key here.")
    );
  }

  function hasKeyOrProxy(provider = cfg.provider) {
    return Boolean(keyFor(cfg, provider) || proxyStatus[provider]);
  }

  function currentKeySig(provider = cfg.provider) {
    const k = keyFor(cfg, provider);
    return k ? "k:" + k.length + ":" + k.slice(-4) : (proxyStatus[provider] ? "proxy" : "none");
  }

  function modelsListFor(provider = cfg.provider) {
    const cached = liveModels[provider];
    return cached && cached.models && cached.models.length ? cached.models : PROVIDERS[provider].models;
  }

  function syncSettingsUi() {
    const prov = cfg.provider, p = PROVIDERS[prov], list = modelsListFor(prov);
    providerSel.value = prov;
    modelSel.replaceChildren(...list.map(m => h("option", { value: m.id }, m.label)));
    let chosen = modelFor(cfg, prov);
    if (!list.some(m => m.id === chosen)) {
      modelSel.append(h("option", { value: chosen }, chosen));
    }
    modelSel.value = chosen;
    refreshModelsBtn.disabled = !hasKeyOrProxy(prov);
    const cached = liveModels[prov];
    if (cached && cached.note) modelNote.textContent = cached.note;
    else if (hasKeyOrProxy(prov)) modelNote.textContent = "Showing current models (click ↻ to refresh from provider).";
    else modelNote.textContent = "Showing default models — add an API key to load your account's live model list.";
    keyInput.placeholder = p.keyPlaceholder;
    keyInput.value = keyFor(cfg, prov);
    clearKeyBtn.disabled = !keyFor(cfg, prov);
    const k = keyFor(cfg, prov);
    if (k) keyStatus.textContent = "· " + p.word + " (" + chosen + ") — key saved";
    else if (proxyStatus[prov]) keyStatus.textContent = "· " + p.word + " (" + chosen + ") — local env key";
    else keyStatus.textContent = "· No API key set";
    renderHelp();
  }

  async function refreshModels(force = false) {
    const prov = cfg.provider;
    if (!hasKeyOrProxy(prov)) { syncSettingsUi(); return; }
    const sig = currentKeySig(prov);
    if (!force && liveModels[prov] && liveModels[prov].keySig === sig) return;
    const seq = ++modelFetchSeq;
    refreshModelsBtn.disabled = true;
    modelNote.textContent = "Loading live models from " + PROVIDERS[prov].word + "…";
    try {
      const { models, source } = await fetchProviderModels({
        provider: prov,
        apiKey: keyFor(cfg, prov),
        useProxy: !!proxyStatus[prov]
      });
      if (seq !== modelFetchSeq) return;
      liveModels[prov] = {
        keySig: sig,
        models,
        note: `Loaded ${models.length} live ${models.length === 1 ? "model" : "models"} from ${PROVIDERS[prov].word}${source === "proxy" ? " (local env)" : ""}.`
      };
      // If user hasn't explicitly chosen a model (or saved model isn't in live list), keep default if present else pick first live model
      const current = modelFor(cfg, prov);
      if (!models.some(m => m.id === current) && !(cfg.models && cfg.models[prov])) {
        cfg.models[prov] = models[0].id;
        saveLlmConfig(cfg);
      }
      syncSettingsUi();
    } catch (err) {
      if (seq !== modelFetchSeq) return;
      liveModels[prov] = {
        keySig: sig,
        models: null,
        note: "Could not refresh live models (" + (err && err.message ? err.message : String(err)) + ") — using default list."
      };
      syncSettingsUi();
    }
  }

  providerSel.onchange = () => {
    cfg.provider = providerSel.value;
    saveLlmConfig(cfg);
    syncSettingsUi();
    refreshModels(false);
  };
  modelSel.onchange = () => {
    cfg.models[cfg.provider] = modelSel.value;
    saveLlmConfig(cfg);
    syncSettingsUi();
  };
  keyInput.oninput = () => {
    const v = keyInput.value.trim();
    if (v) cfg.keys[cfg.provider] = v; else delete cfg.keys[cfg.provider];
    saveLlmConfig(cfg);
    syncSettingsUi();
    clearTimeout(keyDebounce);
    if (v.length >= 10) keyDebounce = setTimeout(() => refreshModels(false), 450);
  };

  // ── Proposal & UI state ──
  function setStatus(text, isError = false) {
    statusEl.textContent = text || "";
    statusEl.classList.toggle("ai-err", !!isError);
  }

  function clearProposal() {
    proposal = null;
    applyBtn.hidden = true;
    replyEl.hidden = true;
    diffEl.hidden = true;
  }

  function resetChat() {
    previous = null;
    resetBtn.hidden = true;
    clearProposal();
    setStatus("Started a fresh assistant session.");
  }

  function renderContextBanner() {
    const sel = app.selectedAll ? app.selectedAll() : [];
    const sub = isSubterranean(app.store.doc, app.level);
    const sheetWord = (app.level === null ? "Surface" : (app.store.doc.levels[app.level] ? app.store.doc.levels[app.level].name : "Level")) + (sub ? " · Subterranean" : "");
    if (sel.length === 1) {
      const o = sel[0], name = o.meta.name || TYPES[o.type].title(o, app.env);
      ctxPill.textContent = `Selected: ${name} (${o.id}) · ${sheetWord}`;
    } else if (sel.length > 1) {
      ctxPill.textContent = `${sel.length} selected · ${sheetWord}`;
    } else {
      ctxPill.textContent = `Sheet: ${sheetWord}`;
    }

    const chips = [];
    if (sel.length === 1) {
      chips.push(["Set-dress selected", () => { promptEl.value = setDressPrompt(app.store.doc, app.env, sel[0], buildingKind || app.opts.interior); promptEl.focus(); }]);
      chips.push(["Add interior rooms & doors", () => { promptEl.value = `Divide the selected ${sel[0].meta.name || sel[0].id} into practical interior rooms with masonry partition walls, doorways, and room labels.`; promptEl.focus(); }]);
    } else if (sub) {
      chips.push(["Generate dungeon & caverns", () => { promptEl.value = "Generate a hybrid dungeon and cavern complex with worked flagstone chambers, a winding cave labyrinth, an underground river breaching the masonry, bridges, murky and magma pools, explicit up/down stairs, and encounter notes."; promptEl.focus(); }]);
      chips.push(["Flooded river caves", () => { promptEl.value = "Generate flooded subterranean river caves with natural grottos, plank bridges, rapids, crystal pockets, and a hidden smugglers' camp."; promptEl.focus(); }]);
    } else {
      chips.push(["Design a 3-level keep", () => { promptEl.value = "Draw out a Keep for me. Include a throne room, bedchambers, a kitchen, a barracks, a dungeon, and anything else it needs. Make it at least 3 levels in height."; promptEl.focus(); }]);
      chips.push(["Generate dungeon & caverns", () => { promptEl.value = "Create a subterranean dungeon and cavern complex with worked flagstone chambers, winding natural caves, a branching underground river with bridges, a magma pocket, and up/down entrance stairs."; promptEl.focus(); }]);
      chips.push(["Design a tavern floorplan", () => { promptEl.value = "Create a cozy 12m × 9m walled tavern floorplan near the origin with a common room, hearth, bar counter, tables, benches, and front door."; promptEl.focus(); }]);
    }
    chips.push(["Critique & suggest improvements", () => { promptEl.value = "Review the current layout and suggest 3 concrete improvements for tabletop playability (do not modify the map yet)."; promptEl.focus(); }]);
    quickRow.replaceChildren(...chips.map(([label, fn]) => h("button", { type: "button", class: "ai-chip", onclick: fn }, label)));
  }

  function formatUsage(u) {
    if (!u) return "";
    const parts = [];
    if (u.output) parts.push(`${u.output.toLocaleString()} out`);
    if (u.thoughts) parts.push(`${u.thoughts.toLocaleString()} thought`);
    return parts.length ? parts.join(" / ") + " tok" : "";
  }

  function renderProposal(p) {
    const body = p.warnings && p.warnings.length
      ? `${p.reply}\n\nNote: ${p.warnings.join(" ")}`
      : p.reply;
    replyEl.textContent = body;
    replyEl.hidden = false;
    if (!p.ops.length) {
      applyBtn.hidden = true;
      diffEl.hidden = true;
      return;
    }
    applyBtn.textContent = `Apply ${p.ops.length} ${p.ops.length === 1 ? "change" : "changes"}`;
    applyBtn.hidden = false;
    diffEl.replaceChildren(
      h("details", { open: true },
        h("summary", {}, `Proposed changes (${p.changes.length}) — validated on a copy`),
        h("ul", { class: "ai-change-list" }, p.changes.map(c =>
          h("li", {},
            h("div", { class: "ai-change-head" }, c.label),
            c.before !== "—" ? h("div", { class: "ai-change-sub quiet" }, "Before: " + c.before) : null,
            h("div", { class: "ai-change-sub quiet" }, "After: " + c.after)
          )
        ))
      )
    );
    diffEl.hidden = false;
  }

  function cancel() {
    if (abortCtrl) abortCtrl.abort();
  }

  async function send() {
    if (busy || !app.store) return;
    const text = promptEl.value.trim();
    if (!text) { setStatus("Type a request first.", true); promptEl.focus(); return; }
    if (!hasKeyOrProxy()) {
      settingsDetails.open = true;
      helpBox.hidden = false;
      helpBtn.setAttribute("aria-expanded", "true");
      helpBtn.classList.add("on");
      setStatus("Add an API key in AI Settings first (see the ? guide).", true);
      keyInput.focus();
      return;
    }

    busy = true;
    abortCtrl = new AbortController();
    progressLabel = "Planning…";
    sendBtn.disabled = true;
    cancelBtn.hidden = false;
    applyBtn.disabled = true;
    clearProposal();
    const revAtSend = app.store.rev;
    const startMs = Date.now();
    const tick = () => setStatus(`${progressLabel} ${Math.floor((Date.now() - startMs) / 1000)}s`);
    tick();
    timer = setInterval(tick, 500);

    try {
      const checked = await runAssistantBuild(app.store.doc, app.env, {
        prompt: text,
        previous,
        selection: app.selection,
        level: app.level,
        buildingKind,
        signal: abortCtrl.signal,
        onProgress: ({ phase, step, total, title }) => {
          if (phase === "plan") progressLabel = "Planning…";
          else if (phase === "retry") progressLabel = `Step ${step}/${total} · Retrying ${title}…`;
          else progressLabel = `Step ${step}/${total} · ${title}…`;
          tick();
        },
        callModel: ({ system, prompt, signal }) => callLlm({
          provider: cfg.provider,
          model: modelFor(cfg),
          apiKey: keyFor(cfg),
          useProxy: !!proxyStatus[cfg.provider],
          system,
          prompt,
          signal
        })
      });

      proposal = { ...checked, rev: revAtSend };
      previous = { prompt: text, reply: checked.reply, applied: false };
      resetBtn.hidden = false;
      renderProposal(proposal);
      const secs = ((Date.now() - startMs) / 1000).toFixed(1);
      const meta = [];
      if (checked.stepsTotal) meta.push(`${checked.stepsCompleted}/${checked.stepsTotal} steps`);
      const tok = formatUsage(checked.usage);
      if (tok) meta.push(tok);
      const metaStr = meta.length ? ` (${meta.join(" · ")})` : "";
      const changeWord = checked.ops.length === 1 ? "change" : "changes";

      if (checked.cancelled) {
        setStatus(checked.ops.length
          ? `Cancelled after ${secs}s${metaStr} — ${checked.ops.length} validated ${changeWord} from completed steps are ready to review or apply.`
          : `Cancelled after ${secs}s.`);
      } else if (checked.warnings && checked.warnings.length) {
        setStatus(checked.ops.length
          ? `Completed in ${secs}s${metaStr} with ${checked.warnings.length} skipped step(s) — review ${checked.ops.length} validated ${changeWord} below.`
          : `Completed in ${secs}s${metaStr} with errors.`, !checked.ops.length);
      } else if (checked.salvaged || checked.truncated) {
        setStatus(checked.ops.length
          ? `Hit length limit in ${secs}s${metaStr} — salvaged ${checked.ops.length} validated ${changeWord}. Apply these, then send a follow-up to continue!`
          : `Hit length limit in ${secs}s${metaStr} with no complete ops. Ask for one floor or section at a time.`);
      } else {
        setStatus(checked.ops.length
          ? `Ready in ${secs}s${metaStr} — review ${checked.ops.length} validated ${changeWord} below.`
          : `Replied in ${secs}s${metaStr} (no map edits proposed).`);
      }
    } catch (err) {
      if (err && err.name === "AbortError") setStatus("Cancelled.");
      else setStatus(err && err.message ? err.message : String(err), true);
    } finally {
      clearInterval(timer);
      timer = null;
      abortCtrl = null;
      busy = false;
      sendBtn.disabled = false;
      cancelBtn.hidden = true;
      applyBtn.disabled = false;
    }
  }

  function apply() {
    if (!proposal || !proposal.ops.length || !app.store) return;
    if (app.store.rev !== proposal.rev) {
      setStatus("The map changed since this proposal was generated. Re-send your request so changes stay accurate.", true);
      applyBtn.hidden = true;
      return;
    }
    const count = proposal.ops.length;
    try {
      app.store.apply(proposal.ops);
    } catch (err) {
      setStatus("Could not apply changes: " + (err.reason || err.message), true);
      return;
    }
    if (previous) previous.applied = true;
    clearProposal();
    renderContextBanner();
    app.status(`Applied ${count} AI ${count === 1 ? "change" : "changes"}. Ctrl+Z undoes all.`);
    setStatus(`Applied ${count} ${count === 1 ? "change" : "changes"}! Inspect the map or send a follow-up.`);
  }

  function sync() {
    if (dialog.hidden || !app.store) return;
    renderContextBanner();
    if (proposal && proposal.ops.length && app.store.rev !== proposal.rev && !applyBtn.hidden) {
      applyBtn.hidden = true;
      setStatus("The map changed since this proposal was generated. Re-send to update.", true);
    }
  }

  dialog.addEventListener("keydown", e => {
    if (dialog.hidden) return;
    if (e.key === "Escape") { e.preventDefault(); close(); }
    else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); send(); }
  });

  async function open({ seedPrompt = null, kind = null } = {}) {
    if (app.fileMenu) app.fileMenu.close();
    buildingKind = kind;
    cfg = loadLlmConfig();
    syncSettingsUi();
    renderContextBanner();
    if (seedPrompt !== null) promptEl.value = seedPrompt;
    if (!probed) {
      probed = true;
      proxyStatus = await probeLocalProxy();
      syncSettingsUi();
    }
    settingsDetails.open = !hasKeyOrProxy();
    dialog.hidden = false;
    floating.raise();
    promptEl.focus();
    if (hasKeyOrProxy()) refreshModels(false);
  }

  function close() {
    if (abortCtrl) { abortCtrl.abort(); abortCtrl = null; }
    if (timer) { clearInterval(timer); timer = null; }
    dialog.hidden = true;
  }

  return { open, close, sync, isOpen: () => !dialog.hidden };
}
