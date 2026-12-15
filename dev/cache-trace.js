// dev/cache-trace.js — DEV TOOL (#872): print a save's cache trace, one line per story turn on the health ring
// (worldState.healthLog, the last 40 turns): uncached input, cache reads, the share read from cache, what the server said of
// the turn's cache (cached, bypass, cooldown), and the stable prompt's hash and length. A hash that differs from the turn
// before is marked: that turn's stable prompt was not the one the cache held. No prompt text is in a save's ring or printed here.
//   node dev/cache-trace.js <save.tnd>
// Exit 0 with the table; 1 when the ring holds no story turn; 2 on a missing or unreadable save.
"use strict";
var fs = require("fs");
var save = process.argv[2];
if (!save) { console.error("usage: node dev/cache-trace.js <save.tnd>"); process.exit(2); }
var data;
try { data = JSON.parse(fs.readFileSync(save, "utf8")); }
catch (e) { console.error("cache-trace: cannot read " + save + " — " + e.message); process.exit(2); }
var ws = data.worldState || {}, ring = (ws.healthLog || []).filter(function (he) { return he && typeof he === "object"; });
if (!ring.length) { console.error("cache-trace: no story turn on the health ring of this save"); process.exit(1); }
var WORD = /^[a-z][a-z0-9_-]{0,23}$/, HASH = /^[0-9a-z]{1,8}$/;
function pad(v, n) { v = String(v); while (v.length < n) v += " "; return v; }
console.log("# " + (ws.campName || "?") + " — turn " + (ws.turn || 0) + " — " + ring.length + " story turns on the ring");
console.log(pad("turn", 6) + pad("uncached", 10) + pad("cached", 9) + pad("share", 7) + pad("server", 10) + pad("stable", 9) + pad("length", 8) + "provider");
var prev = null, traced = 0, moved = 0;
ring.forEach(function (he) {
  var inTok = Number(he.in) || 0, cr = Number(he.cr) || 0, all = inTok + cr;
  var word = typeof he.cs === "string" && WORD.test(he.cs) ? he.cs : "-";
  var hash = typeof he.sh === "string" && HASH.test(he.sh) ? he.sh : "-";
  var changed = hash !== "-" && prev !== null && hash !== prev;
  if (hash !== "-") { traced++; prev = hash; }
  if (changed) moved++;
  console.log(pad("t" + (Number(he.t) || 0), 6) + pad(inTok, 10) + pad(cr, 9) + pad(all ? Math.round(100 * cr / all) + "%" : "-", 7) + pad(word, 10) + pad(hash, 9)
    + pad(hash === "-" ? "-" : (Number(he.sl) || 0), 8) + String(he.prov || "?").replace(/[^a-z0-9_-]/gi, "") + (he.gw ? " (server)" : "") + (he.rt ? " retries " + (Number(he.rt) || 0) : "") + (changed ? "  STABLE CHANGED" : ""));
});
console.log(traced ? traced + " of " + ring.length + " turns carry a trace; the stable prompt changed " + moved + " time" + (moved === 1 ? "" : "s") + " between them."
  : "No turn carries a trace: this save was last played on a build before the trace (#872).");
