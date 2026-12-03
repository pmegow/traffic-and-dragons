// dev/tests-815-marker-label.js — #815 (the owner's save, 2026-12-02: "That sheet could not be drawn: TnDMaps: marker label
// must be a string of at most 40 characters — {"id":"party","label":"Forest Road (Boundary Clearing–Ironwood Heart)"}").
// The party's marker bears the name of the place it stands in, and the GM may name a place at any length. The library
// takes a marker label of at most 40 characters and refuses the whole sheet for a longer one. The label is cut; the
// sheet is drawn.
//   node dev/tests-815-marker-label.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), engine = require('./load-engine.js'); engine.loadEngine('game.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
let count = 0, failed = 0; const toasts = [];
global.showToast = function (m) { toasts.push(String(m)); }; global.syncUI = function () {}; global.saveAll = global.saveAll || function () {};
function test(name, fn) {
  if (only && name !== only) return;
  try { fn(); count++; console.log('PASS #815 ' + name); } catch (e) { failed++; console.error('FAIL #815 ' + name + ': ' + e.message); }
}
const START = 'The Boundary Clearing', ROAD = 'Forest Road (Boundary Clearing–Ironwood Heart)', MAX = TnDMaps.markers.MAX_LABEL;
function setup(at) {
  engine.makeTestWorld(); toasts.length = 0; atlasForget(); worldState.world.location = at; worldState.world.sublocation = null; worldState.turn = 1;
  worldState.atlas = { v: ATLAS_VER, seed: 'k815', knowledge: 1 }; memory.map.nodes[at] = newMapNode(0, null); memory.map.nodes[at].visits = 1;
  memory.map.edges = []; memory.map.geography = MapKnowledge.create(); atlasFollow();
}
function go(world) {
  const from = worldState.world.location; worldState.turn++; worldState.world.location = world; worldState.world.sublocation = null;
  if (!memory.map.nodes[world]) memory.map.nodes[world] = newMapNode(worldState.turn, null); memory.map.nodes[world].visits++;
  memory.map.edges.push({ from: from, to: world, turn: worldState.turn }); atlasFollow(); return worldState.atlas.at;
}
// what the pane does with a sheet: the document, the markers, and the library's own check of them
function sheet(zone) { const doc = atlasDoc(zone), m = atlasMarkers(zone); TnDMaps.markers.validate(m, doc.frame); return { doc: doc, markers: m }; }

test('the library\'s limit is the one this test was written against', () => { assert.equal(MAX, 40); assert.equal(ROAD.length, 46); });

test('the owner\'s place: the party stands in a place whose name is longer than a marker\'s label may be, and its sheet is drawn', () => {
  setup(START); const zone = go(ROAD); assert.equal(atlasPublicContext(), ROAD, 'the party stands in the long-named place');
  let s; assert.doesNotThrow(() => { s = sheet(zone); }, 'the library takes the markers of that sheet');
  assert.equal(s.markers.length, 1); const label = s.markers[0].label;
  assert.ok(label.length <= MAX, 'the label fits: ' + label.length); assert.equal(label, 'Forest Road (Boundary Clearing–Ironwood…', 'cut at a word, with an ellipsis');
  assert.equal(JSON.stringify(s.doc).indexOf('"name":' + JSON.stringify(ROAD)) >= 0 || atlasPublicPlacesList(worldState.atlas).some(p => p.name === ROAD), true, 'the place itself keeps its whole name');
  assert.deepEqual(toasts.filter(t => /could not be drawn|TnDMaps/.test(t)), [], 'nothing is refused');
});

test('a name that fits is not touched: short, and exactly at the limit', () => {
  const at40 = 'The Long Road Under The Old Black Boughs'; assert.equal(at40.length, 40);
  for (const name of ['Petrified Mire', at40]) { setup(START); const s = sheet(go(name)); assert.equal(s.markers[0].label, name); }
});

test('the cut: at a word when one is near, mid-word when none is, never a dangling bracket or dash, never over the limit', () => {
  assert.equal(atlasMarkerLabel('The Road From The Boundary Clearing To The Ironwood Heart'), 'The Road From The Boundary Clearing To…');
  const one = 'Supercalifragilisticexpialidocious-and-then-some-more'; assert.equal(atlasMarkerLabel(one), 'Supercalifragilisticexpialidocious-and…', 'no word to cut at: the room is used, less the dash the cut left hanging');
  assert.equal(atlasMarkerLabel('x'.repeat(60)), 'x'.repeat(MAX - 1) + '…', 'one unbroken word fills the room');
  assert.equal(atlasMarkerLabel('A Narrow Path Beside The Thundering Waterfalls'), 'A Narrow Path Beside The Thundering…', 'a cut that would fall inside a word steps back to the word before');
  assert.equal(atlasMarkerLabel('The Supercalifragilisticexpialidociousnesses of old'), 'The Supercalifragilisticexpialidociousn…', 'a word break far back is not taken: most of the name would be thrown away');
  assert.equal(atlasMarkerLabel('Forest Road Of The Boundary Clearings (Ironwood Heart)'), 'Forest Road Of The Boundary Clearings…', 'the bracket left open by the cut goes');
  assert.equal(atlasMarkerLabel('The Clearing Beyond The Boundary Stone — Ironwood Heart'), 'The Clearing Beyond The Boundary Stone…', 'so does a dash');
  for (const n of [41, 46, 80, 200, 5000]) { const out = atlasMarkerLabel('The ' + 'word '.repeat(n)); assert.ok(out.length <= MAX && /…$/.test(out), n + ': ' + out.length); }
  assert.equal(atlasMarkerLabel(''), ''); assert.equal(atlasMarkerLabel(null), ''); assert.equal(atlasMarkerLabel('The party (somewhere here)'), 'The party (somewhere here)');
});

test('every label the party\'s marker can bear passes the library\'s check: on the place, on the region, and with nothing known', () => {
  setup(START); const zone = go(ROAD), A = worldState.atlas;
  for (const z of atlasZones().map(z => z.id)) assert.doesNotThrow(() => sheet(z), 'zone ' + z);
  const ov = atlasPublicOverview(A); if (ov && ov.id) assert.doesNotThrow(() => sheet(ov.id), 'the region');
  assert.ok(zone);
});

console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
process.exit(failed || (only && !count) ? 1 : 0);
