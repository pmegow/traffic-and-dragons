// editor/share.js — hand over THE PLAYERS' COPY of the campaign (core/share.js): a file with everything that is the
// GM's taken out of it, to put where the players can open it (play.html?map=…). The campaign itself is not changed.
import { playerCopy, leftOut, serialize } from "../core/index.js";

const many = (n, one, more) => n + " " + (n === 1 ? one : more);

export function exportPlayers(app) {
  const doc = app.store.doc, text = serialize(playerCopy(doc, app.env)), out = leftOut(doc, app.env);
  const name = ((doc.name || "campaign").replace(/[^\w -]+/g, "").trim() || "campaign") + ".players.json";
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type: "application/json" })), download: name });
  a.click(); URL.revokeObjectURL(a.href);
  app.status("Saved the players' copy as " + name + ": " + many(out.of - out.things, "thing", "things") + " of " + out.of + ". Left out: "
    + many(out.things, "thing that is yours alone, hidden or secret", "things that are yours alone, hidden or secret") + (out.levels ? ", " + many(out.levels, "level", "levels") : "")
    + ", and all notes, tags, fields, links and the log. Your campaign is unchanged.");
}
