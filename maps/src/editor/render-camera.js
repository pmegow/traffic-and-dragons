// editor/render-camera.js — CAMERA VIEWPOINT RENDERER (TODO rows 79, 105, 107, 112):
// Captures a rotated top-down spatial reference crop around the selected GM Camera marker (oriented so UP = forward),
// builds a first-person eye-level scene prompt via core/camera-view.js, and renders it through IMAGE_PROVIDERS
// (Google Gemini or fal.ai — BYOK in browser localStorage, or optional local GEMINI_API_KEY / FAL_KEY dev proxy).
import { isCamera, cameraRay, describeCameraView, buildCameraPrompt, CAMERA_STYLES, META_LIMITS, TYPES, sheetOf, levelOf } from "../core/index.js";
import { render } from "../view/render.js";
import { openLightbox, compressImage } from "../view/lightbox.js";
import {
  IMAGE_PROVIDERS, loadLlmConfig, saveLlmConfig, keyFor, probeLocalProxy,
  callImageProvider, detectImageKeyProvider, resolveImageProvider, imageModelFor
} from "./llm.js";
import { makeFloating } from "./float.js";
import { h } from "./dom.js";

// Render a 512×512 top-down reference PNG centered ahead of the camera and rotated so UP = camera's forward look ray.
// Excludes GM notes, labels, and lore layers so floating text or GM markers never confuse Nano Banana 3.
// A crop that cannot be made is thrown, with why: the render that asked for it must not go out without it in silence.
function captureMapReference(app, view) {
  try {
    const W = 512, H = 512;
    const raw = document.createElement("canvas");
    raw.width = W; raw.height = H;
    const rctx = raw.getContext("2d");

    // Scale the spatial reference crop to match what the camera actually sees (and the on-screen 148px FOV cone).
    const screenConeM = (app.cam && app.cam.ppm && app.level === view.level.id) ? (148 / app.cam.ppm) : (view.indoors ? 14 : 60);
    const nearestDist = view.visible.length ? view.visible[0].dist : 0;
    const secondDist = view.visible.length > 1 ? view.visible[1].dist : nearestDist;
    const spanM = view.indoors
      ? Math.max(14, Math.min(30, screenConeM * 1.4))
      : Math.max(44, Math.min(900, Math.max(screenConeM * 2.1, secondDist * 2.4)));
    const ppm = W / spanM;
    const ahead = spanM * 0.26;
    const cx = view.camera.x + view.camera.fx * ahead;
    const cy = view.camera.y + view.camera.fy * ahead;

    // Render larger scratch canvas (724×724) so rotating by any angle fills 512×512 without corner gaps
    const BIG = 724;
    const big = document.createElement("canvas");
    big.width = BIG; big.height = BIG;
    const bctx = big.getContext("2d");
    const sheet = sheetOf(app.store.doc, view.level.id);
    const hidden = new Set([...app.hidden, "notes", "labels", "lore"]);
    render(bctx, sheet, { x: cx, y: cy, ppm }, { w: BIG, h: BIG, dpr: 1 }, {
      pal: app.env.icons.palettes.ink,
      icons: app.env.icons,
      hidden
    });

    // Rotate so camera forward vector points straight UP (-Y)
    rctx.fillStyle = app.env.icons.palettes.ink.paper;
    rctx.fillRect(0, 0, W, H);
    rctx.save();
    rctx.translate(W / 2, H / 2);
    rctx.rotate(-view.camera.rad);
    rctx.drawImage(big, -BIG / 2, -BIG / 2);
    rctx.restore();

    // Draw a crisp red chevron at the camera's exact spot (lower-center) pointing straight UP
    const camScreenY = H / 2 + ahead * ppm;
    rctx.save();
    rctx.translate(W / 2, camScreenY);
    rctx.strokeStyle = "rgba(180, 35, 24, 0.45)";
    rctx.lineWidth = 1.5;
    rctx.setLineDash([5, 4]);
    const coneLen = 130, halfRad = (view.fovDeg / 2) * Math.PI / 180;
    rctx.beginPath();
    rctx.moveTo(0, 0); rctx.lineTo(-Math.sin(halfRad) * coneLen, -Math.cos(halfRad) * coneLen);
    rctx.moveTo(0, 0); rctx.lineTo(Math.sin(halfRad) * coneLen, -Math.cos(halfRad) * coneLen);
    rctx.stroke();
    rctx.setLineDash([]);
    rctx.fillStyle = "#b42318";
    rctx.beginPath();
    rctx.moveTo(0, -11); rctx.lineTo(8, 6); rctx.lineTo(0, 2); rctx.lineTo(-8, 6); rctx.closePath();
    rctx.fill();
    rctx.restore();

    const dataUrl = raw.toDataURL("image/png");
    return dataUrl.replace(/^data:image\/png;base64,/, "");
  } catch (e) {
    throw new Error("The map crop could not be made (" + (e && e.message ? e.message : String(e)) + "), so nothing was rendered. Untick the map-crop box to render without it.");
  }
}

export function createCameraRenderer(app) {
  let cfg = loadLlmConfig();
  let proxyStatus = { anthropic: false, openai: false, gemini: false, fal: false };
  let activeProvider = resolveImageProvider(cfg, proxyStatus);
  let probed = false;
  let busy = false;
  let timer = null;
  let activeCamId = null;
  let promptDirty = false;
  let lastImage = null; // { id, url, mimeType, filename, caption, camId, saved, public }
  let sessionGallery = []; // newest first: session renders kept in memory for filmstrip & side-by-side compare
  let compareOn = false;
  let compareB = null; // second gallery entry when compare mode is active
  let renderSeq = 0;

  const titlePill = h("span", { class: "ai-pill quiet" });
  const closeBtn = h("button", { type: "button", class: "ai-close", title: "Close (Escape)", "aria-label": "Close Render UI", onclick: close }, "×");

  const camSel = h("select", { id: "camSelect", "aria-label": "Camera" });
  const styleSel = h("select", { "aria-label": "Art style" },
    Object.entries(CAMERA_STYLES).map(([id, s]) => h("option", { value: id }, s.word)));
  const aspectSel = h("select", { "aria-label": "Aspect ratio" },
    ["16:9", "4:3", "1:1", "3:2"].map(a => h("option", { value: a }, a)));
  const providerSel = h("select", { id: "camProviderSelect", "aria-label": "Image provider" },
    Object.entries(IMAGE_PROVIDERS).map(([id, p]) => h("option", { value: id }, p.word)));
  const modelSel = h("select", { id: "camModelSelect", "aria-label": "Image model" });
  const useRefCb = h("input", { type: "checkbox", checked: false });
  const moodInput = h("input", { type: "text", placeholder: "Optional mood / lighting / details (e.g. rainy dusk, roaring fireplace)…", "aria-label": "Scene mood notes" });

  // Collapsible Render Settings (Provider + Model + Gemini or fal.ai API key, mirroring AI Map Assistant)
  const keyLabelEl = h("label", { for: "camKeyInput" }, "Gemini key");
  const keyInput = h("input", { id: "camKeyInput", type: "password", autocomplete: "off", spellcheck: false, "aria-label": "Image provider API key" });
  const keyHelp = h("div", { class: "ai-help", hidden: true });
  const keyHelpBtn = h("button", {
    type: "button", class: "ai-help-btn", title: "How to get an API key", "aria-label": "How to get an API key", "aria-expanded": "false",
    onclick: () => {
      keyHelp.hidden = !keyHelp.hidden;
      keyHelpBtn.setAttribute("aria-expanded", String(!keyHelp.hidden));
      keyHelpBtn.classList.toggle("on", !keyHelp.hidden);
    }
  }, "?");
  const clearKeyBtn = h("button", {
    type: "button",
    title: "Remove the saved API key for this provider from this browser",
    onclick: () => {
      const p = IMAGE_PROVIDERS[activeProvider];
      delete cfg.keys[activeProvider];
      saveLlmConfig(cfg);
      keyInput.value = "";
      syncProviderUi({ keepOpen: true });
      setStatus(`Cleared saved ${p.word} key.`);
    }
  }, "Clear");
  const keyStatus = h("span", { class: "ai-key-status quiet" });
  const settingsDetails = h("details", { class: "ai-settings cam-settings" },
    h("summary", {}, "Render Settings ", keyStatus),
    h("div", { class: "ai-settings-body" },
      h("div", { class: "row" }, h("label", { for: "camProviderSelect" }, "Provider"), providerSel),
      h("div", { class: "row" }, h("label", { for: "camModelSelect" }, "Model"), modelSel),
      h("div", { class: "row" }, keyLabelEl, keyInput, keyHelpBtn, clearKeyBtn),
      keyHelp
    )
  );

  const promptLabel = h("label", { for: "camPromptInput" }, "Prompt (editable — add details like “Add a swan to the lake”)");
  const genPromptBtn = h("button", {
    type: "button",
    id: "camGenPrompt",
    title: "Rebuild the prompt from the selected camera's 72° FOV scene, style, and mood",
    onclick: () => generatePrompt({ announce: true })
  }, "Generate Prompt");
  const promptInput = h("textarea", {
    id: "camPromptInput",
    class: "cam-prompt-edit",
    rows: 6,
    spellcheck: true,
    placeholder: "Click Generate Prompt to build a first-person scene description from the selected camera, or type/edit your own details…"
  });
  promptInput.addEventListener("input", () => {
    promptDirty = true;
    syncPromptLabel();
  });

  const renderBtn = h("button", { type: "button", class: "ai-apply", onclick: () => runRender() }, "Render with Nano Banana 3");
  const compareBtn = h("button", { type: "button", hidden: true, title: "Compare two rendered or saved scenes side-by-side", onclick: () => toggleCompare() }, "Compare 2-up");
  const downloadBtn = h("button", { type: "button", hidden: true, onclick: downloadImage }, "Download PNG");
  const statusEl = h("span", { class: "ai-status quiet", role: "status", "aria-live": "polite" });

  const imgEl = h("img", { class: "cam-render-img", alt: "Rendered first-person camera scene", title: "Click to view full size", hidden: true, onclick: () => openStageLightbox(0) });
  const imgBEl = h("img", { class: "cam-render-img", alt: "Comparison scene", title: "Click to view full size", hidden: true, onclick: () => openStageLightbox(1) });
  const compareLabelA = h("div", { class: "cam-cmp-lbl quiet" });
  const compareLabelB = h("div", { class: "cam-cmp-lbl quiet" });
  const compareWrap = h("div", { class: "cam-compare", hidden: true },
    h("div", { class: "cam-cmp-slot" }, compareLabelA, h("div", { class: "cam-cmp-frame" }, imgEl)),
    h("div", { class: "cam-cmp-slot" }, compareLabelB, h("div", { class: "cam-cmp-frame" }, imgBEl))
  );
  const singleImgEl = h("img", { class: "cam-render-img", alt: "Rendered first-person camera scene", title: "Click to view full size", hidden: true, onclick: () => openStageLightbox(0) });
  const placeholderEl = h("div", { class: "cam-placeholder quiet" }, "Adjust settings or edit the prompt above, then click Render.");
  const captionEl = h("div", { class: "cam-caption quiet", hidden: true });

  // Attach-to-camera/place bar + session/saved filmstrip (row 107)
  const attachSel = h("select", { "aria-label": "Attach scene to" });
  const attachCap = h("input", { type: "text", maxLength: META_LIMITS.imageCaption, placeholder: "Scene caption (optional)", "aria-label": "Scene caption" });
  const attachPublic = h("input", { type: "checkbox" });
  const attachBtn = h("button", { type: "button", onclick: () => attachCurrent() }, "Attach to map");
  const attachBox = h("div", { class: "cam-attach", hidden: true },
    h("div", { class: "row" }, h("label", {}, "Attach to"), attachSel, attachBtn),
    h("div", { class: "row" }, h("label", {}, "Caption"), attachCap),
    h("label", { class: "layer", title: "Kept in Players' copy exports so players can open this scene artwork on play.html" }, attachPublic, "Share with players (handout)")
  );
  const stripEl = h("div", { class: "cam-strip", hidden: true });

  const headEl = h("div", { class: "ai-head cam-head", title: "Drag to move Render UI" },
    h("strong", {}, "Render UI"),
    titlePill,
    closeBtn
  );
  const dialog = h("div", { id: "renderModal", class: "ai-dialog cam-dialog", role: "dialog", "aria-modal": "false", "aria-label": "Render UI", hidden: true },
    headEl,
    h("div", { class: "ai-body" },
      settingsDetails,
      h("div", { class: "cam-controls" },
        h("div", { class: "row" }, h("label", { for: "camSelect" }, "Camera"), camSel),
        h("div", { class: "row" }, h("label", {}, "Style"), styleSel, h("label", { class: "cam-lbl-sm" }, "Aspect"), aspectSel),
        h("div", { class: "row" }, h("label", {}, "Mood"), moodInput),
        h("label", { class: "layer" }, useRefCb, "Attach top-down map crop as layout guide (experimental — can pull camera overhead)")
      ),
      h("div", { class: "cam-prompt-box" },
        h("div", { class: "cam-prompt-head" }, promptLabel, genPromptBtn),
        promptInput
      ),
      h("div", { class: "ai-actions" }, renderBtn, compareBtn, downloadBtn, statusEl),
      h("div", { class: "cam-stage" }, placeholderEl, singleImgEl, compareWrap),
      captionEl,
      stripEl,
      attachBox
    )
  );
  document.body.append(dialog);
  const floating = makeFloating(dialog, headEl);

  function setStatus(text, isError = false) {
    statusEl.textContent = text || "";
    statusEl.classList.toggle("ai-err", !!isError);
  }

  function hasActiveKey(provider = activeProvider) {
    return Boolean(keyFor(cfg, provider) || proxyStatus[provider]);
  }

  function selectedModelShortName() {
    const opt = modelSel.options[modelSel.selectedIndex];
    return opt ? opt.text.split(" (")[0] : (modelSel.value || IMAGE_PROVIDERS[activeProvider].defaultModel);
  }

  function renderKeyHelp() {
    const p = IMAGE_PROVIDERS[activeProvider], info = p.help;
    keyHelp.replaceChildren(
      h("p", { class: "ai-help-title" }, info.title),
      h("ol", { class: "ai-help-steps" }, info.steps.map(s => h("li", {}, s))),
      h("p", { class: "quiet" },
        "Open ",
        h("a", { href: info.url, target: "_blank", rel: "noopener noreferrer" }, info.site),
        " in a new tab."),
      h("p", { class: "quiet" }, `Tip: running locally via tools/serve.js also reads ${p.envKeys.join(" or ")} from your environment.`)
    );
  }

  function syncKeySummary() {
    const p = IMAGE_PROVIDERS[activeProvider];
    const k = keyFor(cfg, activeProvider);
    const shortModel = selectedModelShortName();
    clearKeyBtn.disabled = !k;
    if (k) keyStatus.textContent = `· ${p.shortWord} (${shortModel}) — key saved`;
    else if (proxyStatus[activeProvider]) keyStatus.textContent = `· ${p.shortWord} (${shortModel}) — local env key`;
    else keyStatus.textContent = `· ${p.shortWord} — no key set`;
    renderBtn.textContent = `Render with ${shortModel}`;
  }

  function syncProviderUi({ keepOpen = false } = {}) {
    const p = IMAGE_PROVIDERS[activeProvider];
    providerSel.value = activeProvider;
    modelSel.replaceChildren(...p.models.map(m => h("option", { value: m.id }, m.label)));
    modelSel.value = imageModelFor(cfg, activeProvider);
    keyLabelEl.textContent = p.keyLabel;
    keyInput.placeholder = p.keyPlaceholder;
    keyInput.setAttribute("aria-label", p.word + " API key");
    keyInput.value = keyFor(cfg, activeProvider);
    keyHelpBtn.title = `How to get a ${p.word} API key`;
    renderKeyHelp();
    syncKeySummary();
    if (!keepOpen) settingsDetails.open = !hasActiveKey();
  }

  providerSel.onchange = () => {
    activeProvider = providerSel.value;
    cfg.imageProvider = activeProvider;
    saveLlmConfig(cfg);
    syncProviderUi({ keepOpen: true });
    if (!hasActiveKey()) setStatus(`Paste your ${IMAGE_PROVIDERS[activeProvider].word} API key above to render.`);
    else setStatus(`Switched image provider to ${IMAGE_PROVIDERS[activeProvider].word}.`);
  };

  modelSel.onchange = () => {
    cfg.imageModels[activeProvider] = modelSel.value;
    saveLlmConfig(cfg);
    syncKeySummary();
  };

  keyInput.oninput = () => {
    const v = keyInput.value.trim();
    const detected = detectImageKeyProvider(v);
    if (detected && detected !== activeProvider && !keyFor(cfg, activeProvider)) {
      activeProvider = detected;
      cfg.imageProvider = detected;
      cfg.keys[detected] = v;
      saveLlmConfig(cfg);
      syncProviderUi({ keepOpen: true });
      setStatus(`Detected ${IMAGE_PROVIDERS[detected].word} key — switched provider to ${IMAGE_PROVIDERS[detected].word}.`);
      return;
    }
    if (v) cfg.keys[activeProvider] = v; else delete cfg.keys[activeProvider];
    saveLlmConfig(cfg);
    syncKeySummary();
    if (detected && detected !== activeProvider) {
      setStatus(`That looks like a ${IMAGE_PROVIDERS[detected].word} key — switch Provider to ${IMAGE_PROVIDERS[detected].word} to use it.`);
    }
  };

  syncProviderUi();

  function listCameras() {
    if (!app.store) return [];
    const doc = app.store.doc, curLevel = app.level;
    return Object.values(doc.objects)
      .filter(isCamera)
      .sort((a, b) => {
        const aCur = levelOf(a) === curLevel ? 0 : 1;
        const bCur = levelOf(b) === curLevel ? 0 : 1;
        if (aCur !== bCur) return aCur - bCur;
        const an = (a.meta && a.meta.name) || ("Camera " + a.id);
        const bn = (b.meta && b.meta.name) || ("Camera " + b.id);
        return an.localeCompare(bn);
      });
  }

  function cameraLabel(cam) {
    const doc = app.store.doc, ray = cameraRay(cam);
    const name = (cam.meta && cam.meta.name) || ("Camera " + cam.id);
    const lvl = levelOf(cam);
    const lvlTag = lvl && doc.levels[lvl] ? ` [${doc.levels[lvl].name}]` : "";
    return `${name}${lvlTag} — facing ${ray.compass} (${ray.turn}°)`;
  }

  function getCam() {
    return activeCamId && app.store ? app.store.doc.objects[activeCamId] : null;
  }

  function syncPromptLabel() {
    promptLabel.textContent = promptDirty
      ? "Prompt (edited — click Generate Prompt to reset from camera)"
      : "Prompt (editable — add details like “Add a swan to the lake”)";
  }

  function populateCameras(preferredCam) {
    const cams = listCameras();
    const prevId = activeCamId;
    camSel.replaceChildren();
    if (!cams.length) {
      activeCamId = null;
      camSel.append(h("option", { value: "", disabled: true, selected: true }, "No cameras placed yet — use Marker (P) → Camera"));
      camSel.disabled = true;
      genPromptBtn.disabled = true;
      renderBtn.disabled = true;
      titlePill.textContent = "No cameras on map";
      return false;
    }
    camSel.disabled = false;
    genPromptBtn.disabled = false;
    renderBtn.disabled = busy;
    for (const c of cams) {
      camSel.append(h("option", { value: c.id }, cameraLabel(c)));
    }
    const wantId = (preferredCam && cams.some(c => c.id === preferredCam.id) && preferredCam.id)
      || (prevId && cams.some(c => c.id === prevId) && prevId)
      || cams[0].id;
    activeCamId = wantId;
    camSel.value = wantId;
    return true;
  }

  function refreshHeader() {
    const cam = getCam();
    if (!cam) {
      titlePill.textContent = "No camera selected";
      return null;
    }
    const view = describeCameraView(app.store.doc, app.env, cam);
    titlePill.textContent = `${view.camera.name} · facing ${view.camera.compass} (${view.camera.turn}°) · ${view.visible.length} visible ${view.visible.length === 1 ? "object" : "objects"}`;
    return view;
  }

  function generatePrompt({ announce = false } = {}) {
    const view = refreshHeader();
    if (!view) {
      if (announce) setStatus("Place a Camera marker first (Marker → Camera) to generate a prompt.", true);
      return null;
    }
    const prompt = buildCameraPrompt(view, {
      style: styleSel.value,
      aspectRatio: aspectSel.value,
      darkmode: app.palName === "night",
      extraNotes: moodInput.value,
      hasMapRef: useRefCb.checked
    });
    promptInput.value = prompt;
    promptDirty = false;
    syncPromptLabel();
    if (announce) {
      setStatus(`Prompt generated for ${view.camera.name} (${view.visible.length} visible ${view.visible.length === 1 ? "object" : "objects"}).`);
    }
    return { view, prompt };
  }

  function downloadImage() {
    if (!lastImage) return;
    const a = document.createElement("a");
    a.href = lastImage.url;
    a.download = lastImage.filename || "scene.png";
    if (!lastImage.url.startsWith("data:")) {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    a.click();
  }

  function galleryItems() {
    const out = [];
    const seen = new Set();
    for (const s of sessionGallery) {
      if (!seen.has(s.url)) { seen.add(s.url); out.push(s); }
    }
    const cam = getCam();
    if (cam && cam.meta && Array.isArray(cam.meta.images)) {
      const name = (cam.meta && cam.meta.name) || ("Camera " + cam.id);
      cam.meta.images.forEach((im, idx) => {
        if (seen.has(im.src)) return;
        seen.add(im.src);
        out.push({
          id: `saved:${cam.id}:${idx}`,
          url: im.src,
          mimeType: im.src.startsWith("data:image/jpeg") ? "image/jpeg" : "image/png",
          filename: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "camera"}-${idx + 1}.jpg`,
          caption: im.caption || `${name} (saved #${idx + 1})`,
          saved: true,
          public: !!im.public
        });
      });
    }
    return out;
  }

  function openStageLightbox(slot) {
    const items = galleryItems().map(it => ({ src: it.url, caption: it.caption }));
    if (!items.length) return;
    const pick = slot === 1 && compareB ? compareB : lastImage;
    const idx = pick ? Math.max(0, items.findIndex(x => x.src === pick.url)) : 0;
    const cam = getCam();
    openLightbox(items, idx, { title: cam ? ((cam.meta && cam.meta.name) || ("Camera " + cam.id)) : "Rendered scenes" });
  }

  function populateAttachTargets() {
    if (!app.store) return;
    const prev = attachSel.value;
    const doc = app.store.doc, cam = getCam(), sel = app.selected && app.selected();
    const opts = [];
    const added = new Set();
    const push = (o, tag) => {
      if (!o || added.has(o.id)) return;
      added.add(o.id);
      const label = (o.meta && o.meta.name) || TYPES[o.type].title(o, app.env) + " " + o.id;
      opts.push([o.id, tag ? `${label} (${tag})` : label]);
    };
    if (cam) push(cam, "this camera");
    if (sel && sel !== cam) push(sel, "selected");
    for (const o of Object.values(app.sheet.objects)) {
      if (added.has(o.id)) continue;
      if (o.meta && o.meta.name && !(TYPES[o.type].bound && TYPES[o.type].bound(o))) push(o, TYPES[o.type].word);
    }
    attachSel.replaceChildren(...opts.map(([id, text]) => h("option", { value: id }, text)));
    if (prev && added.has(prev)) attachSel.value = prev;
    else if (cam) attachSel.value = cam.id;
  }

  function toggleCompare() {
    const items = galleryItems();
    if (items.length < 2) { compareOn = false; syncGalleryUi(); return; }
    compareOn = !compareOn;
    if (compareOn && (!compareB || compareB.url === (lastImage && lastImage.url))) {
      compareB = items.find(x => !lastImage || x.url !== lastImage.url) || items[1];
    }
    syncGalleryUi();
  }

  function syncGalleryUi() {
    const items = galleryItems();
    if (lastImage && !items.some(x => x.url === lastImage.url)) lastImage = items[0] || null;
    if (!lastImage && items.length) lastImage = items[0];
    if (compareB && !items.some(x => x.url === compareB.url)) compareB = null;
    if (items.length < 2) compareOn = false;

    compareBtn.hidden = items.length < 2;
    compareBtn.classList.toggle("on", compareOn);
    downloadBtn.hidden = !lastImage;
    attachBox.hidden = !lastImage;
    if (lastImage) populateAttachTargets();

    if (!lastImage) {
      singleImgEl.hidden = true;
      compareWrap.hidden = true;
      placeholderEl.hidden = false;
      captionEl.hidden = true;
    } else if (compareOn && compareB) {
      placeholderEl.hidden = true;
      singleImgEl.hidden = true;
      compareWrap.hidden = false;
      imgEl.src = lastImage.url; imgEl.hidden = false;
      imgBEl.src = compareB.url; imgBEl.hidden = false;
      compareLabelA.textContent = "A · " + (lastImage.caption || "Render A");
      compareLabelB.textContent = "B · " + (compareB.caption || "Render B");
      captionEl.hidden = true;
    } else {
      placeholderEl.hidden = true;
      compareWrap.hidden = true;
      singleImgEl.src = lastImage.url;
      singleImgEl.hidden = false;
      if (lastImage.caption) { captionEl.textContent = lastImage.caption; captionEl.hidden = false; }
      else captionEl.hidden = true;
    }

    stripEl.hidden = items.length === 0;
    stripEl.replaceChildren(...items.map(it => {
      const isA = lastImage && it.url === lastImage.url;
      const isB = compareOn && compareB && it.url === compareB.url;
      const badge = isA && compareOn ? "A" : isB ? "B" : it.public ? "Player" : it.saved ? "Saved" : "New";
      return h("button", {
        type: "button",
        class: "cam-thumb" + (isA ? " on" : "") + (isB ? " on-b" : ""),
        title: (it.caption || "Scene") + (compareOn ? " — click to set A, Shift-click to set B" : " — click to preview"),
        onclick: e => {
          if (compareOn && e.shiftKey) { compareB = it; }
          else if (compareOn && lastImage && it.url !== lastImage.url && !isA && !isB) { compareB = lastImage; lastImage = it; }
          else { lastImage = it; }
          if (lastImage && !attachCap.value.trim()) attachCap.value = lastImage.caption || "";
          syncGalleryUi();
        }
      },
        h("img", { src: it.url, alt: it.caption || "Scene thumbnail" }),
        h("span", { class: "cam-thumb-tag" }, badge));
    }));
  }

  async function attachCurrent() {
    if (!lastImage || !app.store) return;
    const id = attachSel.value, target = app.store.doc.objects[id];
    if (!target) { setStatus("Pick a camera or place to attach this image to.", true); return; }
    const existing = Array.isArray(target.meta.images) ? target.meta.images : [];
    if (existing.length >= META_LIMITS.images) {
      setStatus(`This object already has the maximum of ${META_LIMITS.images} attached images.`, true);
      return;
    }
    attachBtn.disabled = true;
    try {
      if (!lastImage.url.startsWith("data:")) {
        throw new Error("This image host blocked browser readback — download it and attach the file from the Inspector.");
      }
      const src = await compressImage(lastImage.url);
      const caption = (attachCap.value.trim() || lastImage.caption || "").slice(0, META_LIMITS.imageCaption).trim();
      const entry = {
        src,
        ...(caption ? { caption } : {}),
        ...(attachPublic.checked ? { public: true } : {}),
        at: new Date().toISOString()
      };
      app.store.apply({ op: "set", id, changes: { "meta.images": [...existing, entry] } });
      const targetName = (target.meta && target.meta.name) || TYPES[target.type].title(target, app.env);
      setStatus(`Attached to ${targetName}${attachPublic.checked ? " (shared with players)" : " (GM only)"}. Ctrl+Z undoes.`);
      app.status(`Attached scene image to ${targetName}. Ctrl+Z undoes.`);
      syncGalleryUi();
    } catch (err) {
      setStatus("Could not attach image: " + (err && err.message ? err.message : String(err)), true);
    } finally {
      attachBtn.disabled = false;
    }
  }

  async function runRender() {
    if (busy || !app.store) return;
    cfg = loadLlmConfig();
    syncKeySummary();
    const cam = getCam();
    if (!cam) {
      setStatus("No camera selected — place a Camera marker (Marker → Camera) first.", true);
      return;
    }
    const view = refreshHeader();
    if (!view) { setStatus("Camera no longer exists on the map.", true); return; }

    let finalPrompt = promptInput.value.trim();
    if (!finalPrompt) {
      const gen = generatePrompt({ announce: false });
      finalPrompt = gen ? gen.prompt : "";
    }
    if (!finalPrompt) { setStatus("Prompt is empty — click Generate Prompt or enter a prompt.", true); return; }

    if (!hasActiveKey()) {
      const p = IMAGE_PROVIDERS[activeProvider];
      settingsDetails.open = true;
      keyHelp.hidden = false;
      keyHelpBtn.setAttribute("aria-expanded", "true");
      keyHelpBtn.classList.add("on");
      setStatus(`Paste a ${p.word} API key above (or switch Provider) to render.`, true);
      keyInput.focus();
      return;
    }

    busy = true;
    renderBtn.disabled = true;
    genPromptBtn.disabled = true;
    camSel.disabled = true;
    providerSel.disabled = true;
    modelSel.disabled = true;
    downloadBtn.hidden = true;
    captionEl.hidden = true;
    const startMs = Date.now();
    const providerEntry = IMAGE_PROVIDERS[activeProvider];
    const modelName = selectedModelShortName();
    setStatus(`Rendering with ${modelName} (${providerEntry.shortWord})… 0s`);
    placeholderEl.textContent = `Rendering first-person view with ${modelName} via ${providerEntry.shortWord}…`;
    placeholderEl.hidden = false;
    singleImgEl.hidden = true;
    compareWrap.hidden = true;
    timer = setInterval(() => {
      setStatus(`Rendering with ${modelName} (${providerEntry.shortWord})… ${Math.floor((Date.now() - startMs) / 1000)}s`);
    }, 500);

    try {
      const refB64 = useRefCb.checked ? captureMapReference(app, view) : null;
      const out = await callImageProvider({
        provider: activeProvider,
        model: modelSel.value,
        apiKey: keyFor(cfg, activeProvider),
        useProxy: !!proxyStatus[activeProvider],
        prompt: finalPrompt,
        referencePngBase64: refB64,
        aspectRatio: aspectSel.value
      });
      const url = out.data ? `data:${out.mimeType};base64,${out.data}` : out.url;
      const ext = out.mimeType.includes("jpeg") || out.mimeType.includes("jpg") ? "jpg" : (out.mimeType.includes("webp") ? "webp" : "png");
      const safeName = (view.camera.name || "camera").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "camera";
      const defCaption = (out.caption && out.caption.trim()) || `${view.camera.name} facing ${view.camera.compass}${moodInput.value.trim() ? " — " + moodInput.value.trim() : ""}`;
      const item = {
        id: `session:${++renderSeq}`,
        url,
        mimeType: out.mimeType,
        filename: `${safeName}-${view.camera.compass}.${ext}`,
        caption: defCaption.slice(0, META_LIMITS.imageCaption),
        camId: cam.id,
        saved: false,
        public: false
      };
      sessionGallery.unshift(item);
      if (sessionGallery.length > 16) sessionGallery.pop();
      if (compareOn && lastImage) compareB = lastImage;
      lastImage = item;
      attachCap.value = item.caption;
      syncGalleryUi();
      const secs = ((Date.now() - startMs) / 1000).toFixed(1);
      setStatus(`Rendered in ${secs}s with ${modelName} (${providerEntry.shortWord}). Attach to map below to keep in campaign.`);
      app.status(`Rendered ${view.camera.name} with ${modelName}.`);
    } catch (err) {
      placeholderEl.textContent = "Render failed — see message above.";
      setStatus(err && err.message ? err.message : String(err), true);
    } finally {
      clearInterval(timer);
      timer = null;
      busy = false;
      const hasCam = !!getCam();
      renderBtn.disabled = !hasCam;
      genPromptBtn.disabled = !hasCam;
      camSel.disabled = !hasCam;
      providerSel.disabled = false;
      modelSel.disabled = false;
    }
  }

  // Whenever any Render UI control changes EXCEPT the image model, regenerate the prompt immediately (row 83) —
  // unless the prompt has been edited by hand (row 90): what was typed is never overwritten by a control. Then the
  // prompt stays, and the status says how to rebuild it; Generate Prompt is the one thing that replaces it.
  const onUiChange = () => {
    if (!getCam()) return;
    if (promptDirty && promptInput.value.trim()) {
      refreshHeader();
      setStatus("Your edited prompt was kept, so it does not show this change. Click Generate Prompt to rebuild it from the settings.");
      return;
    }
    generatePrompt({ announce: false });
  };
  camSel.onchange = () => { activeCamId = camSel.value || null; onUiChange(); syncGalleryUi(); };
  styleSel.onchange = onUiChange;
  aspectSel.onchange = onUiChange;
  useRefCb.onchange = onUiChange;
  moodInput.oninput = onUiChange;

  dialog.addEventListener("keydown", e => {
    if (!dialog.hidden && e.key === "Escape") { e.preventDefault(); close(); }
  });

  // Live-sync when the user moves, rotates, adds, or selects a Camera marker on the map while Render UI is floating
  let lastCamSig = null;
  function camSig(c) {
    return c ? `${c.id}@${c.geometry.x.toFixed(2)},${c.geometry.y.toFixed(2)},${c.props.turn || 0},${c.level || ""},${c.meta && c.meta.name || ""}` : "";
  }
  function sync() {
    if (dialog.hidden || busy || !app.store) return;
    const sel = app.selected && app.selected();
    const preferred = isCamera(sel) ? sel : null;
    const hasCam = populateCameras(preferred);
    const cam = getCam();
    const sig = camSig(cam);
    syncGalleryUi();
    if (!hasCam) {
      lastCamSig = "";
      promptInput.value = "";
      promptDirty = false;
      syncPromptLabel();
      return;
    }
    if (sig !== lastCamSig) {
      const hadNone = !lastCamSig;
      lastCamSig = sig;
      onUiChange();
      if (hadNone || statusEl.classList.contains("ai-err")) {
        setStatus("Ready — drag title bar to move; pan/rotate cameras live on the map.");
      }
    }
  }

  async function open(cam = null) {
    if (app.fileMenu) app.fileMenu.close();
    const prevCamId = activeCamId;
    cfg = loadLlmConfig();
    if (!probed) {
      probed = true;
      proxyStatus = await probeLocalProxy();
    }
    activeProvider = resolveImageProvider(cfg, proxyStatus);
    syncProviderUi();
    const hasCam = populateCameras(cam);
    dialog.hidden = false;
    floating.raise();
    lastCamSig = camSig(getCam());
    syncGalleryUi();

    if (!hasCam) {
      promptInput.value = "";
      promptDirty = false;
      syncPromptLabel();
      setStatus("Place a Camera marker first (Marker → Camera) — this window floats so you can drop one right on the map.", true);
      return;
    }

    // Populate the editable prompt automatically if empty, unedited, or switched to a different camera
    if (!promptInput.value.trim() || !promptDirty || activeCamId !== prevCamId) {
      generatePrompt({ announce: false });
    } else {
      refreshHeader();
    }

    if (!hasActiveKey()) {
      keyHelp.hidden = false;
      keyHelpBtn.setAttribute("aria-expanded", "true");
      keyHelpBtn.classList.add("on");
      setStatus(`Add a Gemini or fal.ai API key in Render Settings above, then click Render with ${selectedModelShortName()}.`);
    } else {
      keyHelp.hidden = true;
      keyHelpBtn.setAttribute("aria-expanded", "false");
      keyHelpBtn.classList.remove("on");
      setStatus("Ready — drag title bar to move; pan/rotate cameras live on the map.");
    }
  }

  function close() {
    if (timer) { clearInterval(timer); timer = null; }
    dialog.hidden = true;
  }

  return { open, close, sync, isOpen: () => !dialog.hidden };
}
