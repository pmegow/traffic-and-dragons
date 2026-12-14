// dev/live-869-knowledge-judge.js — THE LIVE CHECK of the discovery judge (#869 step 1): replay a save's own narration
// through the request the game sends, on a real model, and count the facts that gain an observer. The field review of
// 2026-12-13 found 0 of 18 across two campaigns; this is the run that says whether the judge changes that.
//   PowerShell:  $env:GEMINI_API_KEY="..."; node dev/live-869-knowledge-judge.js <save.tnd> [--turns 12] [--model <id>] [--fresh] [--dry]
// One request per replayed scene (the last --turns GM entries; a refusal or a bookkeeping entry is skipped). --fresh
// clears the save's recorded observers first, in memory. The key stays in the shell. The save is never written.
// Exit 0 = every request was answered and read.
'use strict';
const fs = require('fs');
const args = process.argv.slice(2), val = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const save = args[0], turns = Number(val('--turns') || 12), model = val('--model'), fresh = args.indexOf('--fresh') >= 0, dry = args.indexOf('--dry') >= 0, key = process.env.GEMINI_API_KEY || '';
if (!save || /^--/.test(save)) { console.error('usage: node dev/live-869-knowledge-judge.js <save.tnd> [--turns 12] [--model <id>] [--fresh]'); process.exit(2); }
if (!dry && !key) { console.error('GEMINI_API_KEY is not set in this shell. PowerShell: $env:GEMINI_API_KEY="..."'); process.exit(2); }
if (!dry && /[^\x21-\x7e]/.test(key)) { console.error('GEMINI_API_KEY holds a character that cannot go in an HTTP header: a pasted placeholder?'); process.exit(2); }
const log = console.log, quiet = function () {}; console.log = quiet; console.warn = quiet; console.info = quiet;
require('./load-engine.js').loadEngine('game.js');
global.showToast = function (m) { log('  SAID ' + m); }; global.addMsg = function () { return { remove: quiet }; }; global.saveAll = quiet;
if (dry) global.callGM = async function () { return '{"found":[]}'; };/* --dry: no request leaves the machine; proves the save loads and the loop runs */
activeProvider = 'gemini'; providerKeys.gemini = key; if (model) providerModels.gemini = model;
const raw = JSON.parse(fs.readFileSync(save, 'utf8'));
worldState = inflateWorldStateSnapshot(raw.worldState); memory = raw.memory || memory; sessionLog = raw.sessionLog || [];
if (typeof campaignEpochBump === 'function') campaignEpochBump();
knowledgeAdmit(worldState, memory);
const reg = () => worldState.knowledge, seen = () => reg().facts.filter(f => Object.keys(f.observers).length).length;
if (fresh) reg().facts.forEach(f => { f.observers = {}; });
const scenes = (worldState.transcript || []).filter(t => t && t.r === 'gm' && !t.rf && !t.bk && t.x).slice(-turns);
log('model ' + (providerModels.gemini || PROVIDERS.gemini.defaultModel) + '; ' + reg().facts.length + ' facts, ' + seen() + ' with an observer, ' + knowledgeJudgeOwed(worldState).length + ' eligible and unconfirmed; ' + scenes.length + ' scenes');
(async function () {
  let asked = 0, failedAsks = 0, found = 0;
  for (const t of scenes) {
    if (!knowledgeJudgeOwed(worldState).length) { log('t' + t.t + ': nothing left to ask'); break; }
    asked++;
    const rows = await knowledgeJudge(worldState, t.x, null);
    if (!rows) { failedAsks++; log('t' + t.t + ': NO ANSWER'); continue; }
    found += rows.length;
    log('t' + t.t + ': ' + (rows.length ? rows.map(r => r.ref + ' ' + r.state + ' by ' + r.who + ' — "' + r.quote.slice(0, 90) + '"').join('\n      ') : 'nothing established'));
    if (rows.length) worldState.knowledge = knowledgePlan(worldState, t.x, [], t.t, rows);
  }
  log(asked + ' requests, ' + failedAsks + ' unanswered, ' + found + ' verified rows; facts with an observer now: ' + seen() + ' of ' + reg().facts.length);
  reg().facts.forEach(f => { const h = f.observers.hero; log('  ' + f.ref + ' ' + (h ? h.state + ' at t' + h.turn : knowledgeOpen(worldState, f) ? 'eligible, unknown' : 'locked') + ' | ' + f.fact.slice(0, 100)); });
  process.exit(failedAsks ? 1 : 0);
})();
