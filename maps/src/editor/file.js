// editor/file.js — a campaign is ONE FILE ON DISK. Open it, save it, and once it has a file, autosave to it.
// Uses the File System Access API (Chrome, Edge). Without it: open by a file input, save by a download, no autosave —
// and the status says so. A save that fails is shown, never swallowed.
// Beside the file, the work is KEPT in the browser at every change (session.js), so a reload brings it back.
import { serialize, parse, createDoc, detectTndSource } from "../core/index.js";
import { saveSession } from "./session.js";

const PICK = { types: [{ description: "TnD Maps campaign", accept: { "application/json": [".json"] } }] };
const AUTOSAVE_MS = 1500, KEEP_MS = 250;

// file: { handle, name, dirty, saving, locked, kept }
//   locked: the file was reopened from the session and the browser has not yet been allowed to write to it again
//   kept: the session in the browser holds the document as it stands
export function createFiles(app) {
  const file = { handle: null, name: null, dirty: false, saving: false, locked: false, kept: true, ephemeral: false };
  let timer = null, keepTimer = null, warned = false;

  // Read a campaign's text (core: parse — an older format is migrated). What a migration could not carry over is
  // never dropped in silence: it goes to the console in full, and told() puts it in the status line once the campaign
  // is on screen.
  let unsaid = null;
  function read(text) {
    const notes = [], doc = parse(text, app.env, notes);
    if (notes.length) { console.warn("tnd-maps2: this campaign was of an older format; not everything could be kept", notes); unsaid = notes; }
    return doc;
  }
  function told() {
    if (!unsaid) return;
    app.status("This file was of an older format. " + (unsaid.length === 1 ? unsaid[0] : unsaid.length + " things could not be kept (listed in the browser's console); the first: " + unsaid[0]));
    unsaid = null;
  }

  function keepNow() {
    clearTimeout(keepTimer);
    if (!app.store || file.ephemeral) return;
    const text = serialize(app.store.doc);
    saveSession({ text, handle: file.handle, name: file.name, dirty: file.dirty, cam: { ...app.cam }, at: Date.now() })
      .then(() => { file.kept = serialize(app.store.doc) === text; })
      .catch(e => { if (!warned) { warned = true; app.fail(new Error("Your work is NOT being kept across a reload (" + e.message + "). Save it to a file.")); } });
  }
  function keep() { if (file.ephemeral) return; file.kept = false; clearTimeout(keepTimer); keepTimer = setTimeout(keepNow, KEEP_MS); }
  const canPick = typeof window !== "undefined" && "showOpenFilePicker" in window;

  async function write({ userGesture = false } = {}) {
    if (!file.handle || file.saving || file.locked) return;
    if (!userGesture && typeof file.handle.queryPermission === "function") {
      try {
        if ((await file.handle.queryPermission({ mode: "readwrite" })) !== "granted") {
          file.locked = true;
          app.fileChanged();
          return;
        }
      } catch {
        file.locked = true;
        app.fileChanged();
        return;
      }
    }
    file.saving = true; app.fileChanged();
    const text = serialize(app.store.doc);
    let ok = false;
    try {
      const w = await file.handle.createWritable(); await w.write(text); await w.close();
      file.dirty = serialize(app.store.doc) !== text;   // an edit made while it was writing is not yet on disk
      ok = true;
    } catch (e) {
      const isPerm = e && (e.name === "NotAllowedError" || e.name === "SecurityError" || /user activation|permission/i.test(e.message || ""));
      if (isPerm) {
        file.locked = true;
        app.status("Press Ctrl+S or click File → I/O → Save to allow autosaving to " + file.name + ".");
      } else {
        app.fail(new Error("The campaign was NOT saved to " + file.name + ": " + e.message));
      }
    } finally {
      file.saving = false; app.fileChanged(); keep();
      if (ok && file.dirty) schedule();
    }
  }
  function schedule() { clearTimeout(timer); if (file.handle && !file.locked) timer = setTimeout(() => write(), AUTOSAVE_MS); }

  function adopt(doc, handle, name, locked = false) { file.handle = handle; file.name = name; file.dirty = false; file.locked = !!handle && !!locked; file.ephemeral = false; clearTimeout(timer); app.setDoc(doc); app.fileChanged(); keep(); }

  return {
    file,
    status() {
      if (file.saving) return "Saving…";
      if (file.handle && file.locked) return "Click Save (Ctrl+S) to save to " + file.name;
      if (!file.handle) return file.dirty ? (canPick ? "Not saved to a file yet" : "Unsaved (this browser cannot autosave)") : "";
      return file.dirty ? "Unsaved changes" : "Saved to " + file.name;
    },
    touched() { file.ephemeral = false; file.dirty = true; app.fileChanged(); schedule(); keep(); },
    keepNow,
    // pick up a kept session: the document, its file and the view. A browser must be asked again before it writes to
    // a file it was given in an earlier visit, and may only be asked on a click: until then the file is `locked`.
    async resume(kept) {
      const doc = read(kept.text);
      file.handle = kept.handle || null; file.name = kept.name || null; file.ephemeral = false; clearTimeout(timer);
      app.setDoc(doc);
      file.dirty = !!kept.dirty; file.kept = true;
      if (kept.cam) app.setCamera(kept.cam);
      file.locked = !!file.handle && (await file.handle.queryPermission({ mode: "readwrite" })) !== "granted";
      if (file.dirty) schedule();
      app.fileChanged();
      told();
    },
    confirmLoss: () => !file.dirty || window.confirm("This campaign has changes that are not saved. Discard them?"),
    fresh() { adopt(createDoc(), null, null); },
    // An imported TnD campaign or blueprint starts as a fresh unsaved map (handle: null) so Save never overwrites it
    adoptImported(doc) { file.handle = null; file.name = null; file.dirty = true; file.locked = false; file.ephemeral = false; clearTimeout(timer); app.setDoc(doc); app.fileChanged(); keep(); },
    openText(text, name) { adopt(read(text), null, name || null); told(); },
    // a campaign served beside the app (?open=…): shown without overwriting the saved session until it is edited
    show(text) { file.handle = null; file.name = null; file.dirty = false; file.locked = false; file.ephemeral = true; file.kept = true; clearTimeout(timer); clearTimeout(keepTimer); app.setDoc(read(text)); app.fileChanged(); told(); },
    async open() {
      try {
        if (canPick) {
          const [handle] = await window.showOpenFilePicker(PICK);
          const text = await (await handle.getFile()).text();
          if (detectTndSource(text) && app.importTnd) { app.importTnd(text); return; }
          // showOpenFilePicker only grants "read" permission initially; lock until user explicitly clicks Save (Ctrl+S)
          const locked = typeof handle.queryPermission === "function"
            ? (await handle.queryPermission({ mode: "readwrite" })) !== "granted"
            : false;
          adopt(read(text), handle, handle.name, locked); told();
        } else {
          const input = Object.assign(document.createElement("input"), { type: "file", accept: ".json,.blueprint,.tnd" });
          input.onchange = async () => { try { const f = input.files[0]; if (f) { const text = await f.text(); if (detectTndSource(text) && app.importTnd) app.importTnd(text); else { adopt(read(text), null, f.name); told(); } } } catch (e) { app.fail(e); } };
          input.click();
        }
      } catch (e) { if (e.name !== "AbortError") app.fail(e); }
    },
    async save() {
      try {
        if (canPick) {
          if (file.handle && (file.locked || (typeof file.handle.queryPermission === "function" && (await file.handle.queryPermission({ mode: "readwrite" })) !== "granted"))) {
            if ((await file.handle.requestPermission({ mode: "readwrite" })) !== "granted") throw new Error("The browser was not allowed to write to " + file.name + ", so nothing was saved.");
            file.locked = false;
          }
          if (!file.handle) { file.handle = await window.showSaveFilePicker({ ...PICK, suggestedName: (app.store.doc.name || "campaign").replace(/[^\w -]+/g, "").trim() + ".json" }); file.name = file.handle.name; }
          await write({ userGesture: true });
        } else {
          const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([serialize(app.store.doc)], { type: "application/json" })), download: (app.store.doc.name || "campaign") + ".json" });
          a.click(); URL.revokeObjectURL(a.href); file.dirty = false; app.fileChanged();
        }
      } catch (e) { if (e.name !== "AbortError") app.fail(e); }
    }
  };
}
