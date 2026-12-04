// dev/tests-824-way-direction-from-map.js — A WAY WITH NO STATED DIRECTION TAKES IT FROM THE MAP (#824, owner 2026-12-03,
// the Designer's region of The Silence Between Leaves, where the way from The Old Mine Road to The Down Below was a faint
// dotted line under a label: "If no direction is given, and the two locations are on the map. Set the direction from the
// map."). The layout already read such a way's direction off the two spots, and the GM was already told that direction;
// only the DRAWING still called it unsure and drew it dotted, which read as no road at all. A way between two places
// that are set is drawn as a way, in the Designer and on the player's map. What the text itself stated is still kept.
//   node dev/tests-824-way-direction-from-map.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const log = console.log; console.log = function () {}; console.warn = function () {}; console.info = function () {};
const engine = require('./load-engine.js'); engine.loadEngine('game.js'); console.log = log;
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const RAW = read('samples/the_silence_between_leaves.blueprint'), FIXTURE = read('dev/fixture-806-silence-map.json');
const L = ModuleMapLayout, OPP = { N: 'S', NE: 'SW', E: 'W', SE: 'NW', S: 'N', SW: 'NE', W: 'E', NW: 'SE' };
const tests = []; function test(name, fn) { tests.push([name, fn]); }
function fresh() { const bp = JSON.parse(RAW); bp.moduleMap = JSON.parse(FIXTURE); return bp; }
global.showToast = function () {}; global.callGM = function () { throw new Error('a model was called'); }; global.saveAll = function () {}; global.atlasDoorPaint = function () {};
// BEGIN as startGame runs it (the shape dev/tests-806-module-map-sheets.js uses)
function begin(bp) {
  engine.makeTestWorld(); MODULE_MAP_IN_PLAY = true; bp = normalizeBlueprint(bp);
  const admitted = moduleMapAdmit(bp); applyBlueprint(bp);
  if (admitted && admitted.ok) moduleMapFileInside(admitted.store);
  startNodeStamp(); atlasCreate('fixed-824', { knowledge: true }); atlasFollow(); moduleMapInstall(admitted);
  MODULE_MAP_IN_PLAY = false; return admitted;
}
const A = () => worldState.atlas, regionId = () => atlasRegionId(A());
function go(tags) { worldState.turn = (worldState.turn || 0) + 1; applyMuts(tags); atlasFollow(); atlasRegionSettle(); return A().at; }
const pid = (bp, n) => bp.moduleMap.places.find(p => p.name === n).id;
const ROAD = 'The Old Mine Road', MINE = 'The Down Below';

test('the fixture: the way from the road to the mine states no direction', () => {
  const bp = fresh(), w = bp.moduleMap.ways.find(x => x.from === pid(bp, ROAD) && x.to === pid(bp, MINE));
  assert.ok(w, 'the way is in the map'); assert.equal(w.bearing, undefined, 'and it has no direction of its own');
});

test('the Designer\'s region: a way with no stated direction is drawn as a way, and every way between two set places is', () => {
  const bp = fresh(), plan = L.plan(bp), links = plan.region.params.story.links, w = bp.moduleMap.ways.find(x => x.from === pid(bp, ROAD) && x.to === pid(bp, MINE));
  assert.equal(links.length, 5); assert.equal(links.find(l => l.id === w.id).sure, true, 'the road to the mine is drawn as a way');
  assert.ok(links.every(l => l.sure === true), 'no way of the region is dotted');
  const doc = L.draw(plan, 'region'), drawn = (doc.links || doc.ways || []).find(l => l.id === w.id);
  assert.ok(drawn, 'the drawing has the way'); assert.equal(drawn.sure, true, 'and draws it as a way');
});

test('the road\'s sheet and the mine\'s: the way leaves by the direction the map has, drawn as a way, and the plan still says the text did not state it', () => {
  const bp = fresh(), plan = L.plan(bp), road = pid(bp, ROAD), mine = pid(bp, MINE), w = bp.moduleMap.ways.find(x => x.from === road && x.to === mine);
  const dir = TnDMaps.geom.bearing(plan.region.spots[road].at, plan.region.spots[mine].at).name, out = plan.sheets[road].exits.find(e => e.to === MINE);
  assert.deepEqual([out.bearing, out.stated], [dir, false], 'the direction is the map\'s, and the plan says the text gave none');
  assert.equal(plan.sheets[road].exits.find(e => e.to === 'The Boundary Clearing').stated, true, 'a way the text states is still called the text\'s own');
  const portal = L.draw(plan, road).portals.find(p => p.id === w.id);
  assert.deepEqual([portal.bearing, portal.sure], [dir, true], 'on the road\'s sheet it is a way at that edge');
});

test('the way out of a place inside open country has the direction its parent\'s sheet gives it, and is drawn as a way', () => {
  const bp = fresh(), plan = L.plan(bp), bower = pid(bp, 'The Willow Mother\'s Bower'), marsh = plan.sheets[pid(bp, 'The Twilight Marsh')];
  const mark = marsh.features.find(f => f.name === 'The Willow Mother\'s Bower').bearing, ex = plan.sheets[bower].exits[0];
  assert.deepEqual([ex.to, ex.bearing, ex.stated], ['The Twilight Marsh', OPP[mark], false]);
  const portal = L.draw(plan, bower).portals.find(p => p.id === 'back-' + bower);
  assert.ok(portal, 'the way back out is on the bower\'s sheet'); assert.deepEqual([portal.bearing, portal.sure], [OPP[mark], true]);
});

test('in play: the party travels the road to the mine, and the player\'s region and the road\'s sheet draw that way as a way', () => {
  const bp = fresh(); begin(bp); const road = go('[LOCATION:' + ROAD + ']'), mine = go('[LOCATION:' + MINE + ']');
  const region = atlasPublicDoc(regionId()), way = region.ways.find(x => (x.from === road && x.to === mine) || (x.from === mine && x.to === road));
  assert.ok(way, 'the way travelled is on the player\'s region'); assert.equal(way.sure, true, 'drawn as a way, not dotted');
  assert.ok(region.ways.every(x => x.sure === true), 'and so is every way the party travelled between declared places');
  const store = A().module, m = store.map, rid = m.places.find(p => p.name === ROAD).id, mid = m.places.find(p => p.name === MINE).id;
  const dir = TnDMaps.geom.bearing(store.spots[rid], store.spots[mid]).name, w = m.ways.find(x => x.from === rid && x.to === mid);
  const portal = (atlasPublicDoc(road).portals || []).find(p => p.id === w.id);
  assert.ok(portal, 'the road\'s sheet shows the way the party left by'); assert.deepEqual([portal.bearing, portal.sure], [dir, true], 'at the direction the map has, as a way');
});

(async () => {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #824 way direction ' + name); } catch (e) { failed++; console.error('FAIL #824 way direction ' + name + ': ' + e.message); if (process.env.TRACE) console.error(e.stack); }
  }
  if (only && !count && !failed) { console.error('matched 0 tests'); process.exit(1); }
  console.log(count + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
})();
