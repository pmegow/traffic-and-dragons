// editor/clip.js — COPY and PASTE in the editor (core/clip.js does the copying). Copy takes what is selected, with
// its parts, into app.clip; Paste adds it again — under the pointer when the pointer is on the map, otherwise a
// little way from where it was copied, each paste a little further — and selects what was pasted.
import { clipOf, pasteOps } from "../core/index.js";

const BESIDE = 24;   // pixels from the original to a paste made with the pointer off the map, and on to the next

const count = (n, one, many) => n === 1 ? one : n + " " + many;

export function copy(app) {
  const clip = clipOf(app.store.doc, app.selectedAll().map(o => o.id), app.env);
  if (!clip) return app.status("Select something to copy it.");
  const roots = clip.things.filter(t => t.root).length, parts = clip.things.length - roots;
  app.clip = { clip, beside: 0 };
  app.status("Copied " + count(roots, "1 thing", "things") + (parts ? " with " + count(parts, "its part", "parts") : "") + ". Ctrl+V pastes it under the pointer.");
}

export function paste(app) {
  if (!app.clip) return app.status("Nothing has been copied yet: select something and press Ctrl+C.");
  const { clip } = app.clip, p = app.pointer, far = p ? 0 : ++app.clip.beside * BESIDE / app.cam.ppm;
  const ids = app.store.apply(pasteOps(app.store.doc, clip, p ? [p.x, p.y] : [clip.at[0] + far, clip.at[1] + far], app.level));   // onto the sheet being looked at
  app.pick(ids.filter((id, i) => i < clip.things.length && clip.things[i].root));   // after the things' ids come their links'
  app.status("Pasted " + count(clip.things.length, "1 thing", "things") + (p ? " under the pointer." : " beside where it was copied.") + " Undo takes it away.");
}
