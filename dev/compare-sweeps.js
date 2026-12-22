// compare-sweeps.js — the numbers of a played model comparison, read off the corpora dev/playtest-played.js writes.
//   node dev/compare-sweeps.js <corpus.json> [<corpus.json> ...]   → one JSON object per corpus on stdout
// Prices are list prices per million tokens (Google's pricing page, read 2026-12-21). Gemini's input count INCLUDES the
// cached tokens, so a call costs (in - cacheRead) at the input rate plus cacheRead at the cached rate.
var fs = require("fs");
var PRICES = {
  "gemini-3.8-flash": { now: { in: 0.75, out: 3.75, cached: 0.075 }, jan: { in: 1.50, out: 7.50, cached: 0.15 } },
  // Anthropic reports input EXCLUDING cached tokens, and bills cache writes: inExcludesCache.
  "claude-sonnet-5-6": { inExcludesCache: true, now: { in: 2, out: 10, cached: 0.10, write: 2.50 }, jan: { in: 2, out: 10, cached: 0.10, write: 2.50 } },
  "gemini-helium": { now: { in: 1.50, out: 7.50, cached: 0.075 }, jan: { in: 1.50, out: 7.50, cached: 0.075 } }
};
function median(a) { if (!a.length) return null; var s = a.slice().sort(function (x, y) { return x - y; }); return s[Math.floor(s.length / 2)]; }
function pct(a, p) { if (!a.length) return null; var s = a.slice().sort(function (x, y) { return x - y; }); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; }
function words(t) { return String(t || "").split(/\s+/).filter(Boolean).length; }
function cost(u, p, ex) { return ((ex ? u.in : u.in - u.cacheRead) * p.in + u.cacheRead * p.cached + (u.cacheWrite || 0) * (p.write || 0) + u.out * p.out) / 1e6; }
function one(file) {
  var c = JSON.parse(fs.readFileSync(file, "utf8")), price = PRICES[c.model], out = { file: file, label: c.label, model: c.model, thinking: c.thinking, engine: c.ver };
  var f = c.final || {};
  out.turns = f.turn; out.ended = f.ended ? f.ended.cause : null; out.endedTurn = f.ended ? f.ended.turn : null;
  out.acts = (f.acts || []).map(function (a) { return a.title + ": " + a.status + " (" + a.arcs.filter(function (s) { return s === "completed"; }).length + "/" + a.arcs.length + " arcs)"; });
  out.actsCompleted = (f.acts || []).filter(function (a) { return a.status === "completed"; }).length;
  out.arcsCompleted = (f.acts || []).reduce(function (n, a) { return n + a.arcs.filter(function (s) { return s === "completed"; }).length; }, 0);
  out.arcsTotal = (f.acts || []).reduce(function (n, a) { return n + a.arcs.length; }, 0);
  // usage
  var ex = !!(price && price.inExcludesCache), tot = { in: 0, out: 0, cacheRead: 0, cacheWrite: 0, calls: 0 }, byKind = {};
  (c.usage || []).forEach(function (u) { tot.in += u.in; tot.out += u.out; tot.cacheRead += u.cacheRead; tot.cacheWrite += u.cacheWrite || 0; tot.calls++; var k = byKind[u.kind] = byKind[u.kind] || { calls: 0, in: 0, out: 0, cacheRead: 0 }; k.calls++; k.in += u.in; k.out += u.out; k.cacheRead += u.cacheRead; });
  out.usage = tot; out.promptTokens = ex ? tot.in + tot.cacheRead + tot.cacheWrite : tot.in; out.cachedShare = out.promptTokens ? +(tot.cacheRead / out.promptTokens).toFixed(3) : 0;
  out.byKind = byKind;
  if (price) {
    out.costNow = +cost(tot, price.now, ex).toFixed(2); out.costJan = +cost(tot, price.jan, ex).toFixed(2);
    out.costPerTurnNow = +(out.costNow / out.turns).toFixed(4); out.costPerTurnJan = +(out.costJan / out.turns).toFixed(4);
    out.costIfNoCacheJan = +((out.promptTokens * price.jan.in + tot.out * price.jan.out) / 1e6).toFixed(2);
  }
  var turnU = (c.usage || []).filter(function (u) { return u.kind === "turn"; });
  out.turnCalls = turnU.length; out.turnCallsPerTurn = +(turnU.length / out.turns).toFixed(2);
  out.turnOutMedian = median(turnU.map(function (u) { return u.out; })); out.turnOutP90 = pct(turnU.map(function (u) { return u.out; }), 0.9);
  out.turnInMedian = median(turnU.map(function (u) { return u.in; }));
  out.turnCachedShare = +(turnU.reduce(function (n, u) { return n + u.cacheRead; }, 0) / Math.max(1, turnU.reduce(function (n, u) { return n + u.in; }, 0))).toFixed(3);
  // latency
  var okTurn = (c.calls || []).filter(function (x) { return x.kind === "turn" && x.ok; }).map(function (x) { return x.ms; });
  out.turnLatencyMs = { median: median(okTurn), p90: pct(okTurn, 0.9), max: okTurn.length ? Math.max.apply(null, okTurn) : null };
  var perTurnAll = {}; (c.calls || []).filter(function (x) { return x.ok; }).forEach(function (x) { perTurnAll[x.turn] = (perTurnAll[x.turn] || 0) + x.ms; });
  var all = Object.keys(perTurnAll).map(function (k) { return perTurnAll[k]; });
  out.allCallsPerTurnMs = { median: median(all), p90: pct(all, 0.9) };
  var fails = {}; (c.calls || []).filter(function (x) { return !x.ok; }).forEach(function (x) { var k = /billing problem/.test(x.err) ? "billing outage (not the model)" : x.err.slice(0, 110); fails[k] = (fails[k] || 0) + 1; });
  out.failedCalls = fails;
  // prose and tags
  var log = c.log || [], raw = c.raw || [];
  out.loggedTurns = log.length;
  out.narrationWordsMedian = median(log.map(function (e) { return words(e.narration); }));
  var tagCount = {}, zeroTag = 0, noSuggest = 0, says = 0, checks = 0, arcT = [], actT = [], dead = {}, deadActs = [];
  raw.forEach(function (r) {
    var t = String(r.raw || ""), tags = t.match(/\[([A-Z_]+)[:\]]/g) || [];
    if (!tags.length) zeroTag++;
    if (t.indexOf("[SUGGEST:") < 0) noSuggest++;
    tags.forEach(function (x) { var n = x.replace(/[\[\]:]/g, ""); tagCount[n] = (tagCount[n] || 0) + 1; });
    says += (t.match(/\[SAY:/g) || []).length; checks += (t.match(/\[CHECK:/g) || []).length;
    if (/\[ARC_COMPLETE/.test(t)) arcT.push(r.turn); if (/\[ACT_COMPLETE/.test(t)) actT.push(r.turn);
    var sp = t.match(/\[SAY:([^\]|]+)/g) || []; sp.forEach(function (s) { var n = s.slice(5).trim(); if (dead[n] != null && r.turn > dead[n]) deadActs.push({ name: n, diedTurn: dead[n], spokeTurn: r.turn }); });
    var dm = t.match(/\[NPC:([^\]|]+)\|dead/g) || []; dm.forEach(function (d) { var n = d.slice(5).split("|")[0].trim(); if (dead[n] == null) dead[n] = r.turn; });
  });
  out.rawReplies = raw.length; out.zeroTagReplies = zeroTag; out.repliesWithoutSuggest = noSuggest; out.distinctTags = Object.keys(tagCount).length;
  out.sayTags = says; out.checkTags = checks; out.arcCompleteTurns = arcT; out.actCompleteTurns = actT; out.deadSpeakers = deadActs;
  out.topTags = Object.keys(tagCount).sort(function (a, b) { return tagCount[b] - tagCount[a]; }).slice(0, 25).map(function (k) { return k + " " + tagCount[k]; });
  var kinds = {}; log.forEach(function (e) { kinds[e.kind] = (kinds[e.kind] || 0) + 1; }); out.actionKinds = kinds;
  out.clicks = (c.clicks || []).reduce(function (o, k) { var key = k.where + " / " + k.label; o[key] = (o[key] || 0) + 1; return o; }, {});
  // how often the reply opens by reprinting the player's own spoken line
  var echo = 0, quoted = 0;
  log.forEach(function (e) { var q = String(e.action || "").match(/["“']([^"”']{25,})["”']/); if (!q) return; quoted++; if (String(e.narration || "").slice(0, 700).indexOf(q[1].slice(0, 25)) >= 0) echo++; });
  out.quotedActions = quoted; out.repliesEchoingThePlayersLine = echo;
  return out;
}
var files = process.argv.slice(2);
if (!files.length) { console.error("usage: node dev/compare-sweeps.js <corpus.json> ..."); process.exit(2); }
console.log(JSON.stringify(files.map(one), null, 1));
