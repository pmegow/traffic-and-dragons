// editor/tnd-import.js — IMPORT A TRAFFIC & DRAGONS CAMPAIGN OR BLUEPRINT INTO THE EDITOR (TODO row 32).
// Provides File -> I/O -> Import from TnD…, smart drag-and-drop onto the map stage, and safe non-destructive loading
// (always opens as a fresh unsaved TnD Maps 2 campaign so Save never overwrites the original .blueprint or .tnd file).
import { detectTndSource, extractTndMap } from "../core/index.js";

function formatSummary(report) {
  const bits = [
    report.places + " " + (report.places === 1 ? "place" : "places"),
    report.ways + " " + (report.ways === 1 ? "way" : "ways")
  ];
  if (report.things) bits.push(report.things + " " + (report.things === 1 ? "landmark" : "landmarks"));
  if (report.npcs) bits.push(report.npcs + " NPC" + (report.npcs === 1 ? "" : "s"));
  if (report.levels) bits.push(report.levels + " subterranean " + (report.levels === 1 ? "level" : "levels"));
  if (report.party) bits.push("party at current location");
  let msg = "Extracted “" + report.title + "” (" + report.subtitle + "): " + bits.join(", ") + ".";
  if (report.unplaced.length) msg += " " + report.unplaced.length + " unconnected placed on outer arc — drag any place to arrange.";
  else msg += " Drag any place to arrange; Save writes a new map file.";
  return msg;
}

export function importTndText(app, text) {
  const { doc, report } = extractTndMap(text, app.env);
  if (report.notes.length) console.info("tnd-maps2: TnD extraction notes", report.notes);
  app.files.adoptImported(doc);
  app.status(formatSummary(report));
  return report;
}

export function importTndFile(app) {
  if (!app.files.confirmLoss()) return;
  const input = Object.assign(document.createElement("input"), { type: "file", accept: ".blueprint,.tnd,.json,application/json" });
  input.onchange = async () => {
    try {
      const f = input.files && input.files[0];
      if (f) importTndText(app, await f.text());
    } catch (e) { app.fail(e); }
  };
  input.click();
}

// Drag-and-drop a .blueprint, .tnd, or .json file directly onto the map stage
export function wireDropImport(app, target) {
  if (!target) return;
  let depth = 0;
  const hasFiles = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");
  target.addEventListener("dragenter", e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth++;
    target.classList.add("drop-active");
  });
  target.addEventListener("dragover", e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  });
  target.addEventListener("dragleave", e => {
    if (!hasFiles(e)) return;
    depth = Math.max(0, depth - 1);
    if (!depth) target.classList.remove("drop-active");
  });
  target.addEventListener("drop", async e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0;
    target.classList.remove("drop-active");
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (!file) return;
    try {
      if (!app.files.confirmLoss()) return;
      const text = await file.text();
      if (detectTndSource(text)) importTndText(app, text);
      else app.files.openText(text, file.name);
    } catch (err) {
      app.fail(err);
    }
  });
}
