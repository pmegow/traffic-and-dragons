// dev/tests-832-map-bad-bearing.js — #832: one map declaration the map cannot read no longer costs the reply's others.
// Found on live turns 2026-12-05 (audits/AUDIT_2026-12-05_live_turns_756_766_769.md): the GM wrote `center` for a
// signpost at a crossroads and for a brazier in a room, and every declaration of both replies was thrown away.
//   node dev/tests-832-map-bad-bearing.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), engine = require('./load-engine.js'); engine.loadEngine('game.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
let count = 0, failed = 0;
const said = []; global.showToast = function (m) { said.push(String(m)); }; global.syncUI = function () {}; global.saveAll = global.saveAll || function () {};
function test(name, fn) {
  if (only && name !== only) return;
  try { fn(); count++; console.log('PASS #832 ' + name); } catch (e) { failed++; console.error('FAIL #832 ' + name + ': ' + e.message); }
}
const HERE = 'The Crossroads of Ashenveil';
function setup() {
  engine.makeTestWorld(); worldState.world.location = HERE; worldState.world.sublocation = null; worldState.turn = 5;
  worldState.atlas = { v: ATLAS_VER, seed: 'k832', knowledge: 1 }; memory.map.nodes[HERE] = newMapNode(0, null); memory.map.nodes[HERE].visits = 1;
  memory.map.geography = MapKnowledge.create(); said.length = 0;
}
function commit(text, parsed) { return atlasKnowledgeCommitResult(text, parsed || null, { commit: 'gm:' + worldState.turn + ':' + Math.random() }); }
const feats = () => atlasKnowledgeProjection(HERE).features;
const byLabel = l => feats().filter(f => f.label === l)[0];
const bearings = () => { const o = {}; feats().forEach(f => { o[f.label] = f.bearing; }); return o; };

test('the field reply: four directions are filed and the signpost in the middle stays listed', () => {
  setup();
  let r = commit('[MAP_REVEAL:new|Granary Gate|unknown|reported] [MAP_REVEAL:new|cart ruts|unknown|observed] [MAP_REVEAL:new|weathered signpost|unknown|observed] [MAP_REVEAL:new|southern salt trail|unknown|reported] [MAP_REVEAL:new|gatehouse brazier|unknown|observed]');
  assert.equal(r.refusal, null, r.refusal && r.refusal.reason);
  const id = l => byLabel(l).id; worldState.turn = 6; said.length = 0;
  r = commit('The road forks. [MAP_REVEAL:' + id('Granary Gate') + '|Granary Gate|NE|observed] [MAP_REVEAL:' + id('cart ruts') + '|cart ruts|S|observed] [MAP_REVEAL:' + id('weathered signpost') + '|weathered signpost|center|observed] [MAP_REVEAL:' + id('southern salt trail') + '|southern salt trail|S|reported] [MAP_REVEAL:' + id('gatehouse brazier') + '|gatehouse brazier|NE|observed]');
  assert.equal(r.refusal, null, 'the reply is not refused: ' + (r.refusal && r.refusal.reason));
  assert.deepEqual(bearings(), { 'Granary Gate': 'NE', 'cart ruts': 'S', 'weathered signpost': 'unknown', 'southern salt trail': 'S', 'gatehouse brazier': 'NE' });
  assert.equal(r.skipped.length, 0, 'the middle is read, not dropped');
  assert.ok(!said.some(m => /unknown bearing|not filed/.test(m)), said.join('\n'));
});

test('the field reply in the gatehouse: a new thing in the middle is filed without a direction beside its neighbours', () => {
  setup();
  const r = commit('Heat rolls off the coals. [MAP_REVEAL:new|heavy iron brazier|center|observed] [MAP_REVEAL:new|iron weapon racks|W|observed] [MAP_REVEAL:new|battered trestle table|E|observed]');
  assert.equal(r.refusal, null, r.refusal && r.refusal.reason);
  assert.deepEqual(bearings(), { 'heavy iron brazier': 'unknown', 'iron weapon racks': 'W', 'battered trestle table': 'E' });
  assert.equal(byLabel('heavy iron brazier').mode, 'observed');
  assert.equal(r.accepted.length, 3);
});

test('every word for the middle is read as no direction, whatever its case', () => {
  ['center', 'Center', 'CENTRE', 'centre', 'central', 'middle', 'Middle', 'mid', 'midst'].forEach(w => {
    setup();
    const r = commit('[MAP_REVEAL:new|old well|' + w + '|observed] [MAP_REVEAL:new|mill|N|observed]');
    assert.equal(r.refusal, null, w + ': ' + (r.refusal && r.refusal.reason));
    assert.deepEqual(bearings(), { 'old well': 'unknown', 'mill': 'N' }, w);
  });
  setup();
  commit('[MAP_REVEAL:new|Centre Court|E|observed]');
  assert.equal(byLabel('Centre Court').bearing, 'E', 'a label that holds the word is a label');
});

test('a bearing the map does not know drops that declaration alone, and it is said by name', () => {
  setup();
  const r = commit('[MAP_REVEAL:new|rope bridge|up|observed] [MAP_REVEAL:new|mill|N|observed] [MAP_REVEAL:new|ford|SW|reported]');
  assert.equal(r.refusal, null, 'not a refusal: ' + (r.refusal && r.refusal.reason));
  assert.deepEqual(bearings(), { 'mill': 'N', 'ford': 'SW' });
  assert.deepEqual(r.skipped.map(x => x.label), ['rope bridge']);
  assert.equal(r.accepted.length, 2);
  const line = said.filter(m => /rope bridge/.test(m))[0];
  assert.ok(line, 'the dropped declaration is said: ' + said.join('\n'));
  assert.ok(/unknown bearing/.test(line) && /up/.test(line), line);
  assert.ok(/other map declarations/.test(line), 'and that the others stand: ' + line);
});

test('a declaration with another unreadable field is dropped alone too', () => {
  setup();
  const r = commit('[MAP_REVEAL:new|mill|N|seen] [MAP_REVEAL:gate|old gate|E|observed] [MAP_REVEAL:new|ford|SW|observed]');
  assert.equal(r.refusal, null, r.refusal && r.refusal.reason);
  assert.deepEqual(bearings(), { 'ford': 'SW' });
  assert.deepEqual(r.skipped.map(x => x.reason), ['unknown knowledge mode', 'invalid feature handle']);
});

test('a reply whose only declaration is unreadable files nothing, says so, and is not a refusal', () => {
  setup();
  const before = JSON.stringify(memory.map.geography);
  const r = commit('A bridge sways overhead. [MAP_REVEAL:new|rope bridge|above|observed]');
  assert.equal(r.refusal, null, 'the landmark reader is not withheld by a refusal');
  assert.deepEqual(r.accepted, []);
  assert.equal(JSON.stringify(memory.map.geography), before);
  assert.ok(said.some(m => /rope bridge/.test(m) && /not filed/.test(m)), said.join('\n'));
  assert.ok(!said.some(m => /other map declarations/.test(m)), 'no others stood: ' + said.join('\n'));
});

test('the middle stated for a thing whose direction the map holds is dropped alone; the direction stays', () => {
  setup();
  commit('[MAP_REVEAL:new|weathered signpost|N|observed]');
  const id = byLabel('weathered signpost').id; worldState.turn = 6; said.length = 0;
  let r = commit('[MAP_REVEAL:' + id + '|weathered signpost|center|observed] [MAP_REVEAL:new|mill|E|observed]');
  assert.equal(r.refusal, null, r.refusal && r.refusal.reason);
  assert.deepEqual(bearings(), { 'weathered signpost': 'N', 'mill': 'E' });
  assert.deepEqual(r.skipped.map(x => x.label), ['weathered signpost']);
  assert.ok(said.some(m => /weathered signpost/.test(m) && /already/.test(m)), said.join('\n'));
  worldState.turn = 7;
  r = commit('[MAP_REVEAL:new|Weathered Signpost|middle|observed] [MAP_REVEAL:new|ford|S|observed]');
  assert.equal(r.refusal, null, 'by its name too: ' + (r.refusal && r.refusal.reason));
  assert.equal(byLabel('weathered signpost').bearing, 'N'); assert.equal(byLabel('ford').bearing, 'S');
});

test('a dropped declaration does not silence the exit of the same name', () => {
  setup();
  const raw = 'A gate stands ahead. [EXIT:Old Gate] [MAP_REVEAL:new|Old Gate|ahead|observed]';
  const R = applyMuts(raw, { deferSave: true });
  const r = commit(raw, R.mapReveals);
  assert.equal(r.refusal, null, r.refusal && r.refusal.reason);
  assert.ok(byLabel('Old Gate'), 'the exit filed its label: ' + JSON.stringify(bearings()));
  assert.deepEqual(r.skipped.map(x => x.label), ['Old Gate']);
});

test('through the turn\'s own parser the reply keeps its readable declarations', () => {
  setup();
  const raw = 'Heat rolls off the coals.\n[MAP_REVEAL:new|heavy iron brazier|center|observed]\n[MAP_REVEAL:new|rope bridge|up|observed]\n[MAP_REVEAL:new|iron weapon racks|W|observed]';
  const R = applyMuts(raw, { deferSave: true });
  assert.ok(R.mapReveals && !R.mapReveals.reason, 'the parser does not refuse the batch: ' + (R.mapReveals && R.mapReveals.reason));
  const r = commit(raw, R.mapReveals);
  assert.equal(r.refusal, null, r.refusal && r.refusal.reason);
  assert.deepEqual(bearings(), { 'heavy iron brazier': 'unknown', 'iron weapon racks': 'W' });
});

test('the middle after a direction in the same reply is dropped alone', () => {
  setup();
  let r = commit('[MAP_REVEAL:new|well|N|observed] [MAP_REVEAL:new|Well|center|observed] [MAP_REVEAL:new|mill|E|observed]');
  assert.equal(r.refusal, null, r.refusal && r.refusal.reason);
  assert.deepEqual(bearings(), { 'well': 'N', 'mill': 'E' }); assert.deepEqual(r.skipped.map(x => x.label), ['Well']);
  const id = byLabel('mill').id; worldState.turn = 6;
  setup(); commit('[MAP_REVEAL:new|mill|unknown|observed]'); worldState.turn = 6;
  r = commit('[MAP_REVEAL:' + byLabel('mill').id + '|mill|E|observed] [MAP_REVEAL:' + byLabel('mill').id + '|mill|middle|observed] [MAP_REVEAL:new|ford|S|observed]');
  assert.equal(r.refusal, null, 'by its handle too: ' + (r.refusal && r.refusal.reason));
  assert.deepEqual(bearings(), { 'mill': 'E', 'ford': 'S' }); assert.ok(id);
  setup();
  r = commit('[MAP_REVEAL:new|well|center|observed] [MAP_REVEAL:new|well|N|observed]');
  assert.equal(r.refusal, null); assert.deepEqual(bearings(), { 'well': 'N' }, 'the middle first, then a direction: the direction is filed');
});

test('a handle of another place with the middle is the core\'s refusal, as any handle of another place is', () => {
  setup();
  commit('[MAP_REVEAL:new|well|N|observed]'); const id = byLabel('well').id;
  worldState.world.location = 'Elsewhere'; memory.map.nodes.Elsewhere = newMapNode(0, null); worldState.turn = 6; said.length = 0;
  const r = atlasKnowledgeCommitResult('[MAP_REVEAL:' + id + '|well|center|observed]', null, { commit: 'gm:6:else' });
  assert.ok(r.refusal && /unknown feature handle in this place/.test(r.refusal.reason), JSON.stringify(r.refusal) + ' ' + JSON.stringify(r.skipped));
  assert.deepEqual(r.skipped, []);
});

test('what was dropped is said even when the rest is then refused', () => {
  setup();
  commit('[MAP_REVEAL:new|mill|N|observed]'); worldState.turn = 6; said.length = 0;
  const r = commit('[MAP_REVEAL:new|rope bridge|up|observed] [MAP_REVEAL:' + byLabel('mill').id + '|mill|S|observed]');
  assert.ok(r.refusal && /established bearing/.test(r.refusal.reason));
  assert.ok(said.some(m => /rope bridge/.test(m) && /not filed/.test(m)), said.join('\n'));
  assert.ok(!said.some(m => /other map declarations stand/.test(m)), 'nothing stood: ' + said.join('\n'));
});

test('hearsay in the middle, a label the map cannot read, and an old five-field directive', () => {
  setup();
  let r = commit('[MAP_REVEAL:new|a shrine|centre|reported] [MAP_REVEAL:new||N|observed] [MAP_REVEAL:new|' + 'x'.repeat(200) + '|N|observed] [MAP_REVEAL:new|well|landmark|center|observed] [MAP_REVEAL:new|mill|center|N|observed]');
  assert.equal(r.refusal, null, r.refusal && r.refusal.reason);
  assert.deepEqual(bearings(), { 'a shrine': 'unknown', 'well': 'unknown', 'mill': 'N' });
  assert.equal(byLabel('a shrine').mode, 'reported');
  assert.deepEqual(r.skipped.map(x => x.reason), ['invalid public label', 'invalid public label']);
  assert.ok(said.some(m => /\(no label\)/.test(m)) && !said.some(m => m.length > 400), 'a label is cut for the Console: ' + said.join('\n'));
});

test('no direction stated for a thing the map has placed is dropped alone: the live reply', () => {
  setup();
  commit('[MAP_REVEAL:new|Crumbling stone markers|SE|observed]'); const id = byLabel('Crumbling stone markers').id; worldState.turn = 6; said.length = 0;
  let r = commit('You kneel at the shrine. [MAP_REVEAL:' + id + '|Stone waymarker shrine|unknown|observed]');
  assert.equal(r.refusal, null, 'the reply GM wrote on v1.1539 is not refused: ' + (r.refusal && r.refusal.reason));
  assert.deepEqual(bearings(), { 'Crumbling stone markers': 'SE' }); assert.deepEqual(r.skipped.map(x => x.reason), ['the map already holds its direction']);
  assert.ok(said.some(m => /Stone waymarker shrine/.test(m) && /already holds/.test(m)), said.join('\n'));
  worldState.turn = 7;
  r = commit('[MAP_REVEAL:new|crumbling stone markers|unknown|observed] [MAP_REVEAL:new|mill|E|observed] [MAP_REVEAL:new|mill|unknown|reported] [MAP_REVEAL:new|cairn|unknown|reported]');
  assert.equal(r.refusal, null, r.refusal && r.refusal.reason);
  assert.deepEqual(bearings(), { 'Crumbling stone markers': 'SE', 'mill': 'E', 'cairn': 'unknown' }, 'by name, and after a direction in the same reply; a thing with no direction on file is filed');
  assert.equal(r.skipped.length, 2);
});

test('what was always refused whole is refused whole still', () => {
  [['[MAP_REVEAL:new|mill|N] [MAP_REVEAL:new|ford|S|observed]', /needs handle/], ['[WHISPER:x [MAP_REVEAL:new|vault|N|observed]] [MAP_REVEAL:new|ford|S|observed]', /nested/], ['[MAP_REVEAL:new|ford|S|observed] [MAP_REVEAL:new|mill|N', /truncated|malformed/]].forEach(c => {
    setup();
    const r = commit(c[0]);
    assert.ok(r.refusal && c[1].test(r.refusal.reason), c[0] + ' -> ' + JSON.stringify(r.refusal));
    assert.equal(feats().length, 0, c[0]);
  });
  setup();
  commit('[MAP_REVEAL:new|mill|N|observed]'); worldState.turn = 6;
  const r = commit('[MAP_REVEAL:' + byLabel('mill').id + '|mill|S|observed] [MAP_REVEAL:new|ford|E|observed]');
  assert.ok(r.refusal && /established bearing/.test(r.refusal.reason), 'a stated direction against the map is the core\'s refusal, as before');
});

test('the core\'s closed table of bearings is as it was', () => {
  const e = b => ({ op: 'disclose', id: 'new', label: 'mill', proposalKind: '', bearing: b, mode: 'observed', quote: 'You see mill.' });
  ['center', 'centre', 'middle', 'up', '', 'n'].forEach(b => assert.equal(MapKnowledge.eventProblem(e(b)), 'unknown bearing', b));
  ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'unknown'].forEach(b => assert.equal(MapKnowledge.eventProblem(e(b)), '', b));
});

test('the GM is told what to write for a thing in the middle, and the map\'s own ask leaves it out', () => {
  setup();
  const p = atlasKnowledgePrompt();
  assert.ok(/no bearing for the middle/.test(p), 'the bearings rule names the middle');
  assert.ok(/never write center or middle/i.test(p), 'and the words the map cannot read');
  commit('[MAP_REVEAL:new|weathered signpost|center|observed]');
  const owed = atlasKnowledgePlayerBlock();
  assert.ok(/DIRECTION OWED/.test(owed) && /stands in the middle of this place/.test(owed), 'a thing in the middle may be left alone: ' + owed);
  assert.ok(/middle of the place/.test(ATLAS_DIRECTIONS_PROMPT) && /leave (?:it|that feature) out/i.test(ATLAS_DIRECTIONS_PROMPT), 'the ask leaves the middle out');
});

if (only && !count && !failed) { console.error('matched 0 tests'); process.exit(1); }
console.log('\n#832: ' + count + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
