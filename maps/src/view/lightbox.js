// view/lightbox.js — SHARED SCENE IMAGE LIGHTBOX & CLIENT-SIDE COMPRESSION (TODO row 107):
// Used by the editor's Render UI, Inspector, and play.html (bundled by tools/make-site.js). Zero external deps.

let modal = null;

function ensureModal() {
  if (modal) return modal;
  const img = document.createElement("img");
  img.className = "lb-img";
  img.alt = "Scene artwork";
  const titleEl = document.createElement("strong");
  titleEl.className = "lb-title";
  const countEl = document.createElement("span");
  countEl.className = "quiet lb-count";
  const captionEl = document.createElement("div");
  captionEl.className = "lb-caption";
  const prevBtn = document.createElement("button");
  prevBtn.type = "button"; prevBtn.textContent = "‹ Prev";
  const nextBtn = document.createElement("button");
  nextBtn.type = "button"; nextBtn.textContent = "Next ›";
  const closeBtn = document.createElement("button");
  closeBtn.type = "button"; closeBtn.className = "ai-close"; closeBtn.textContent = "×";
  closeBtn.setAttribute("aria-label", "Close image viewer");

  const head = document.createElement("div");
  head.className = "lb-head";
  head.append(titleEl, countEl, prevBtn, nextBtn, closeBtn);

  const stage = document.createElement("div");
  stage.className = "lb-stage";
  stage.append(img);

  const card = document.createElement("div");
  card.className = "lb-card";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-label", "Scene image viewer");
  card.append(head, stage, captionEl);

  const overlay = document.createElement("div");
  overlay.className = "lb-overlay";
  overlay.hidden = true;
  overlay.append(card);
  document.body.append(overlay);

  let items = [], idx = 0, label = "";

  function show() {
    const it = items[idx];
    if (!it) return close();
    img.src = it.src;
    img.alt = it.caption || label || "Scene artwork";
    titleEl.textContent = label || "Scene artwork";
    countEl.textContent = items.length > 1 ? `${idx + 1} / ${items.length}` : "";
    captionEl.textContent = it.caption || "";
    captionEl.hidden = !it.caption;
    prevBtn.hidden = nextBtn.hidden = items.length <= 1;
  }

  function close() { overlay.hidden = true; }
  function step(d) {
    if (items.length <= 1) return;
    idx = (idx + d + items.length) % items.length;
    show();
  }

  prevBtn.onclick = () => step(-1);
  nextBtn.onclick = () => step(1);
  closeBtn.onclick = close;
  overlay.addEventListener("pointerdown", e => { if (e.target === overlay) close(); });
  window.addEventListener("keydown", e => {
    if (overlay.hidden) return;
    if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
  });

  modal = {
    open(list, startIndex = 0, opts = {}) {
      items = Array.isArray(list) ? list.filter(x => x && x.src) : [];
      if (!items.length) return;
      idx = Math.max(0, Math.min(items.length - 1, startIndex | 0));
      label = opts.title || "";
      overlay.hidden = false;
      show();
      closeBtn.focus();
    },
    close
  };
  return modal;
}

export function openLightbox(images, startIndex = 0, opts = {}) {
  ensureModal().open(images, startIndex, opts);
}

// Re-encode a data URL (or image Blob/File) to a compact crisp JPEG data URI suitable for storing inside a single-file
// campaign JSON without bloating it. Preserves already-tiny data URIs (< 90 KB) as-is.
export function compressImage(source, { maxSide = 1280, quality = 0.85 } = {}) {
  return new Promise((resolve, reject) => {
    const fromDataUrl = dataUrl => {
      if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) {
        return reject(new Error("Selected file is not a supported image (PNG, JPEG, or WebP)."));
      }
      if (dataUrl.length < 90_000 && /^data:image\/(png|jpeg|webp);base64,/.test(dataUrl)) {
        return resolve(dataUrl);
      }
      const img = new Image();
      img.onload = () => {
        try {
          const w0 = img.naturalWidth || img.width || 1;
          const h0 = img.naturalHeight || img.height || 1;
          const k = Math.min(1, maxSide / Math.max(w0, h0));
          const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
          const c = document.createElement("canvas");
          c.width = w; c.height = h;
          const ctx = c.getContext("2d");
          ctx.fillStyle = "#111";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const jpg = c.toDataURL("image/jpeg", quality);
          resolve(jpg.length < dataUrl.length ? jpg : dataUrl);
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error("Could not decode image."));
      img.src = dataUrl;
    };

    if (typeof source === "string") {
      fromDataUrl(source);
    } else if (source instanceof Blob) {
      const fr = new FileReader();
      fr.onload = () => fromDataUrl(String(fr.result || ""));
      fr.onerror = () => reject(new Error("Could not read image file."));
      fr.readAsDataURL(source);
    } else {
      reject(new Error("Unsupported image input."));
    }
  });
}
