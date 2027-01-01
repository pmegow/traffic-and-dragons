// dev/tests-806-module-map-leak.js — #806, the game side, step 5: THE LEAK TEST OVER EVERYTHING. A module's map holds
// names the player has not been shown. The player's map is covered by the sheets suite's leak test (every document,
// drawing, card and reader of the store). This suite covers the rest of the design's rows 1, 12 and 16: every request
// the game sends a model that is NOT the GM's own turn, what the memory tiers are given, the engine's own notes,
// and the GM's turn itself, which may hold only the names of the place the party stands in.
//   node dev/tests-806-module-map-leak.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const log = console.log; console.log = function () {}; console.warn = function () {}; console.info = function () {};
const engine = require('./load-engine.js'); engine.loadEngine(); console.log = log;
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const RAW = read('samples/the_silence_between_leaves.blueprint'), FIXTURE = read('dev/fixture-806-silence-map.json');
const tests = []; function test(name, fn) { tests.push([name, fn]); }
const said = []; global.showToast = function (m) { said.push(String(m)); };
global.saveAll = function () {}; global.atlasDoorPaint = function () {}; global.addMsg = function () { return { remove: function () {} }; };
// every request the game sends a model is kept, then refused: no model answers in this suite
const requests = []; global.callGM = async function (msg, sys, maxTok, model, opts) { requests.push({ kind: (opts && opts.kind) || (sys ? 'other' : 'turn'), msg: String(msg), sys: sys === undefined || sys === null ? '' : (typeof sys === 'string' ? sys : JSON.stringify(sys)) }); throw new Error('no model answers in this suite'); };
function holds(o, s) { if (typeof o === 'string') return o.indexOf(s) >= 0; if (!o || typeof o !== 'object') return false; return (Array.isArray(o) ? o : Object.keys(o).map(k => o[k])).some(v => holds(v, s)); }
let commits = 0;
const A = () => worldState.atlas, here = () => A().at;
function go(tags) { worldState.turn = (worldState.turn || 0) + 1; applyMuts(tags); atlasFollow(); atlasRegionSettle(); return here(); }
function commit(tags) { const r = atlasKnowledgeCommitResult(tags, null, { commit: 'leak-' + (++commits) }); assert.equal(r.refusal, null, 'the map took: ' + tags); return r; }
const map = () => worldState.atlas.module.map, pid = n => map().places.find(p => p.name === n).id, tid = n => map().things.find(t => t.name === n).id;
// THE SECRETS: two things of the starting place (one stays hidden, one is revealed under another name), a thing of the
// mine, and a place inside the mine. None is ever shown to the player under its own name in this suite.
const SECRETS = ['Zyxqel Vault', 'Oskrell Door', 'Quorrim', 'Vharn Deep'];
function begin() {
  const bp0 = JSON.parse(RAW); bp0.moduleMap = JSON.parse(FIXTURE); const m = bp0.moduleMap;
  const clearing = m.places.find(p => p.name === 'The Boundary Clearing').id, mineId = m.places.find(p => p.name === 'The Down Below').id, hub = m.things.find(t => t.name === 'central haulage chamber');
  bp0.locations.push({ name: 'Vharn Deep', description: 'A sealed gallery below the haulage chamber.' });
  const deep = ModuleMap.newId(m); m.places.push({ id: deep, name: 'Vharn Deep', inside: mineId, kind: 'cave', src: { by: 'author' } });
  m.things.push({ id: ModuleMap.newId(m), place: clearing, name: 'Zyxqel Vault', bearing: 'SE', src: { by: 'author' } });
  m.things.push({ id: ModuleMap.newId(m), place: clearing, name: 'Oskrell Door', bearing: 'NW', src: { by: 'author' } });
  const hoard = ModuleMap.newId(m); m.things.push({ id: hoard, place: mineId, name: 'Quorrim\'s Hoard', src: { by: 'author' } }); hub.joins = (hub.joins || []).concat([hoard, deep]); hub.src = { by: 'author' };
  delete m.approved; assert.deepEqual(ModuleMap.check(bp0).problems, []); m.approved = ModuleMap.stamp(bp0);
  engine.makeTestWorld(); said.length = 0; requests.length = 0; MODULE_MAP_IN_PLAY = true; const bp = normalizeBlueprint(bp0), admitted = moduleMapAdmit(bp); applyBlueprint(bp);
  assert.equal(admitted.ok, true, admitted.reason); moduleMapFileInside(admitted.store); startNodeStamp(); atlasCreate('fixed-806', { knowledge: true }); atlasFollow(); moduleMapInstall(admitted); MODULE_MAP_IN_PLAY = false;
}
// a stretch of play in the starting place: a thing of the story's with no direction (the map owes it one), a secret
// revealed by its handle under the name the party learns, and a GM slip on that secret
function play() {
  commit('[MAP_REVEAL:new|a leaning signpost|unknown|observed]'); commit('[MAP_REVEAL:' + tid('Oskrell Door') + '|a sealed door|unknown|observed]');
  commit('[MAP_REVEAL:' + tid('Oskrell Door') + '|a sealed door|S|observed]'); assert.ok(worldState.mapSlipPing, 'the fixture: the GM slipped on the secret door');
}
const NARRATION = 'A sealed door stands in the bank to the northwest, and a leaning signpost marks the track. [MAP_REVEAL:new|a leaning signpost|unknown|observed]';
function clean(what, v) { for (const s of SECRETS) assert.ok(!holds(v, s), what + ' holds ' + s); }

test('every request that is not the GM\'s own turn: the reader of the narration, the direction ask, the ground ask, the item filing, the summarizer, the story so far and Table Talk are sent no hidden name', async () => {
  begin(); play(); const gmPrompt = buildSysPrompt();
  // the reader of the narration, and the direction the map is owed for the story's own thing
  await atlasDiscoveryRequest(NARRATION); await atlasDirectionsSettle(NARRATION, 'I look around.');
  // the item filing: one carried thing with no canon
  worldState.character.inventory.push({ name: 'a bent brass key', qty: 1, equipped: false }); await itemKindsSettle();
  // the ground ask, in a place the story makes (its name says no ground)
  go('[LOCATION:Zantir]'); await atlasGroundSettle('The party makes camp at Zantir.', 'We make camp.'); go('[LOCATION:The Boundary Clearing]');
  // the summarizer: a long session whose history carries the engine\'s correction note and the GM\'s raw tags
  const note = buildMapSlipNote(); assert.ok(/MAP CORRECTION/.test(note), 'the fixture: the correction note was sent');
  for (let i = 0; i < 80; i++) sessionLog.push({ role: 'user', content: (i === 0 ? note + '\n\n' : '') + 'I walk the edge of the clearing and study the old track, turn ' + i + '. ' + 'The grass is long. '.repeat(20) }, { role: 'assistant', content: 'The heath rolls away under a pale sky, and a sealed door waits in the bank. ' + 'Wind moves in the heather. '.repeat(20) + '[MAP_REVEAL:' + tid('Oskrell Door') + '|a sealed door|NW|observed]' });
  assert.ok(sessionTokens() >= SUMMARIZE_AT, 'the fixture: the session is long enough to summarize'); try { await summarize(); } catch (e) { /* the model refused: the request is what is read */ }
  // the story so far
  await refreshSynopsis('test', {});
  // Table Talk, as its send builds it
  const talk = buildTableTalkPrompt('Where can I go from here, and what have I seen?'); requests.push({ kind: 'tabletalk', msg: 'Where can I go from here, and what have I seen?', sys: talk });
  // Player-Eyes-Only suggested actions (#912)
  const actReq = buildPlayerSuggestionRequest({}); requests.push({ kind: 'actions', msg: actReq.user, sys: actReq.system });
  const kinds = requests.map(r => r.kind);
  for (const k of ['atlas', 'map-directions', 'item-kind', 'map-ground', 'summarize', 'synopsis', 'tabletalk', 'actions']) assert.ok(kinds.indexOf(k) >= 0, 'the suite read a request of the kind ' + k + ': ' + kinds.join(', '));
  assert.ok(kinds.indexOf('turn') < 0, 'no GM turn was sent');
  for (const r of requests) { clean('the ' + r.kind + ' request', r.msg); clean('the ' + r.kind + ' request\'s system text', r.sys); assert.ok(!holds(r.sys, 'MODULE MAP (') && !holds(r.msg, 'MODULE MAP ('), 'the ' + r.kind + ' request carries no lines of the module\'s map'); }
  clean('everything said in the Console', said.slice());
  // the control: the GM\'s own prompt for this place does hold the secrets of this place
  assert.ok(holds(gmPrompt.volatile, 'Zyxqel Vault') && holds(gmPrompt.volatile, 'Oskrell Door'), 'the GM is told');
  assert.ok(requests.some(r => holds(r.msg, 'a sealed door') || holds(r.sys, 'a sealed door')), 'and the requests are not blind: the name the party learned is in them');
});

test('the GM\'s own turn is local: it holds the hidden names of the place the party stands in and of no other place, in the half that is not cached; the engine\'s notes and the reroll note hold none', () => {
  begin(); play(); let p = buildSysPrompt();
  assert.ok(holds(p.volatile, 'Zyxqel Vault'), 'the starting place\'s own'); assert.ok(!holds(p.volatile, 'Quorrim'), 'not a thing of the mine'); clean('the cached half', p.stable);
  clean('the engine\'s notes', buildEngineNotes()); clean('the correction note', buildMapSlipNote()); clean('the reroll note', atlasKnowledgeRerollNote()); clean('the turn\'s receipts', atlasKnowledgeTurnReceipts());
  go('[LOCATION:The Old Mine Road]'); go('[LOCATION:The Down Below]'); p = buildSysPrompt();
  assert.ok(holds(p.volatile, 'Quorrim') && holds(p.volatile, 'Vharn Deep'), 'in the mine, the mine\'s own'); assert.ok(!holds(p.volatile, 'Zyxqel Vault') && !holds(p.volatile, 'Oskrell Door'), 'and not the clearing\'s'); clean('the cached half in the mine', p.stable);
  // a place the map does not declare: nothing of the module\'s is told there
  go('[LOCATION:Zantir]'); p = buildSysPrompt(); for (const s of ['Zyxqel Vault', 'Oskrell Door', 'Quorrim']) assert.ok(!holds(p.volatile, s), 'in a place of the story\'s the GM is told no hidden thing: ' + s);
});

test('the memory tiers and the engine\'s own words: the long-term memory, the retrieval over it, the story so far\'s basis and the note latches hold no hidden name', () => {
  begin(); play(); go('[LOCATION:The Old Mine Road]'); go('[LOCATION:The Down Below]'); commit('[MAP_REVEAL:' + tid('Quorrim\'s Hoard') + '|a glint in the dark|unknown|observed]'); go('[SUBLOCATION:The Iron Cells]');
  const mem = JSON.parse(JSON.stringify(memory)); delete mem.map.nodes;/* the location graph\'s nodes are the blueprint\'s own seed, in every campaign: the GM\'s, and no part of this build */
  for (const s of ['Zyxqel Vault', 'Oskrell Door', 'Quorrim']) assert.ok(!holds(mem, s), 'long-term memory holds ' + s);
  clean('the memory\'s table of contents', memoryTOC()); clean('retrieval for the player\'s words', [ragRetrieve('What is behind the sealed door, and what glints in the dark?'), ragChapterRetrieve('the sealed door'), ragCarriedRetrieve('the sealed door')]);
  clean('the basis of the story so far', synopsisBasis()); clean('the story so far\'s request', synopsisPrompt(synopsisBasis()));
  const latches = {}; for (const k of NOTE_LATCH_FIELDS) if (worldState[k] !== undefined) latches[k] = worldState[k]; assert.ok(latches.mapSlipPing, 'the fixture: a latch is set'); clean('the note latches', latches);
  clean('the player\'s geography', buildGeoBlock('player')); clean('the player\'s map record', memory.map.geography);  clean('everything said in the Console', said.slice());
  // the control: the record of the campaign does hold them (the save is not a player surface)
  assert.ok(SECRETS.every(s => holds(worldState.atlas.module, s)));
});

(async function () {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #806 map leak ' + name); } catch (e) { failed++; console.error('FAIL #806 map leak ' + name + ': ' + e.message); if (process.env.TRACE) console.error(e.stack); }
  }
  if (only && !count && !failed) { console.error('matched 0 tests'); process.exit(1); }
  console.log(count + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
})();
