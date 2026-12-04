// dev/tests-826-designer-map-ops.js — THE DESIGNER'S AI ASSISTANT MAY CHANGE THE MAP (#826, owner 2026-12-03: asked to make
// The Old Mine Road lead to The Down Below and to give the mine an exit onto the road, the assistant rewrote two
// descriptions, said the connection was now "unmistakably clear on both sides", and the map did not change. "Ideally the
// AI assistant CAN change the map"). The assistant now returns map operations beside its patches: applied to a copy, the
// whole map checked, refused whole with every reason, shown for review, and applied on the author's word.
//   node dev/tests-826-designer-map-ops.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const log = console.log; console.log = function () {}; console.warn = function () {}; console.info = function () {};
const engine = require('./load-engine.js'); engine.loadEngine('game.js'); console.log = log;
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const M = require('../module-map.js'), O = require('../designer-map-ops.js'), A = require('../designer-assistant.js');
const RAW = read('samples/the_silence_between_leaves.blueprint'), FIXTURE = read('dev/fixture-806-silence-map.json');
const page = read('blueprint-designer.html'), ctx = { DesignerCreatures: require('../designer-creatures.js'), DesignerActs: require('../designer-acts.js'), console }; vm.createContext(ctx);
vm.runInContext(page.slice(page.indexOf('var _PATCH_PRESERVE='), page.indexOf('async function applyFinding(')), ctx);
const tests = []; function test(name, fn) { tests.push([name, fn]); }
function fresh() { const bp = normalizeBlueprint(JSON.parse(RAW), { preserveProse: true }); bp.moduleMap = JSON.parse(FIXTURE); return bp; }
const pid = (m, n) => m.places.find(p => p.name === n).id, thing = (m, place, n) => m.things.find(t => t.place === pid(m, place) && t.name === n);
const way = (m, a, b) => m.ways.find(w => (w.from === pid(m, a) && w.to === pid(m, b)) || (w.to === pid(m, a) && w.from === pid(m, b)));
const ROAD = 'The Old Mine Road', MINE = 'The Down Below', MARSH = 'The Twilight Marsh', CLEARING = 'The Boundary Clearing', HEART = 'The Ironwood Heart';
function host(b, reply) { return { current: () => b, key: BlueprintEdition.key, merge: (c, p, d) => ctx.applyPatches(c, p, d), normalize: c => normalizeBlueprint(c, { preserveProse: true }), validate: validateBlueprint, fields: blueprintTextFields, caps: IMPORT_CAPS, repair: s => s,
  mapOps: (c, ops) => O.into(c, ops), mapSays: s => O.saysFor(s), ask: async () => JSON.stringify(reply) }; }
const refused = (bp, ops, re) => { const before = JSON.stringify(bp); assert.throws(() => O.prepare(bp, ops), re); assert.equal(JSON.stringify(bp), before, 'a refusal writes nothing'); };

test('the owner\'s request: the road is given its direction to the mine and a way into the mine opens onto the marsh, on a copy', () => {
  const bp = fresh(), before = JSON.stringify(bp);
  assert.equal(way(bp.moduleMap, ROAD, MINE).bearing, undefined); assert.equal(thing(bp.moduleMap, MINE, 'marsh drainage culvert').leads, undefined);
  const r = O.prepare(bp, [{ op: 'way', from: ROAD, to: MINE, direction: 'E' }, { op: 'thing', place: MINE, name: 'marsh drainage culvert', opensOnto: MARSH }]);
  assert.equal(JSON.stringify(bp), before, 'the blueprint and its map are not written');
  const w = way(r.map, ROAD, MINE), t = thing(r.map, MINE, 'marsh drainage culvert');
  assert.equal(w.bearing, 'E'); assert.deepEqual(w.src, { by: 'author' }, 'the changed way is the author\'s and carries no quote');
  assert.equal(t.leads, pid(r.map, MARSH)); assert.deepEqual(t.src, { by: 'author' });
  assert.deepEqual(r.changes.map(c => c.label), ['Map: the way from The Old Mine Road to The Down Below (update)', 'Map: marsh drainage culvert in The Down Below (update)']);
  assert.equal(r.changes[0].before.Direction, 'none: the layout chooses'); assert.equal(r.changes[0].after.Direction, 'E from The Old Mine Road');
  assert.match(r.changes[1].after['A way in from outside'], /opens onto The Twilight Marsh/);
  assert.equal(M.check(Object.assign({}, bp, { moduleMap: r.map })).ok, true, 'the map that comes back passes the checker');
  assert.notEqual(M.key(r.map), M.key(bp.moduleMap), 'and its key changed: it waits for approval again');
});

test('a direction is the way\'s direction from the place named first, whichever end the row was written from; "" clears it', () => {
  const bp = fresh(), stored = way(bp.moduleMap, ROAD, MINE);
  assert.equal(stored.from, pid(bp.moduleMap, ROAD), 'the fixture stores the way from the road');
  let r = O.prepare(bp, [{ op: 'way', from: MINE, to: ROAD, direction: 'W' }]);
  assert.equal(way(r.map, ROAD, MINE).bearing, 'E', 'west from the mine is east from the road'); assert.equal(r.changes[0].after.Direction, 'W from The Down Below');
  r = O.prepare(bp, [{ op: 'way', from: CLEARING, to: HEART, direction: '' }]);
  assert.equal(way(r.map, CLEARING, HEART).bearing, undefined); assert.equal(r.changes[0].before.Direction, 'W from The Boundary Clearing');
});

test('a way is added with a new id below the counter, and a way is removed', () => {
  const bp = fresh(), n = bp.moduleMap.next;
  assert.equal(way(bp.moduleMap, HEART, MARSH), undefined);
  const r = O.prepare(bp, [{ op: 'way', from: HEART, to: MARSH, known: 'common' }, { op: 'removeWay', from: ROAD, to: MINE }]);
  const w = way(r.map, HEART, MARSH);
  assert.deepEqual([w.id, w.known, w.src], ['m' + n, 'common', { by: 'author' }]); assert.equal(r.map.next, n + 1); assert.equal(bp.moduleMap.next, n, 'the blueprint\'s counter is not moved');
  assert.equal(way(r.map, ROAD, MINE), undefined);
  assert.deepEqual(r.changes.map(c => c.label), ['Map: the way from The Ironwood Heart to The Twilight Marsh (add)', 'Map: the way from The Old Mine Road to The Down Below (delete)']);
  assert.equal(r.changes[0].before, null); assert.equal(r.changes[1].after, null);
});

test('a thing is added, renamed, set beside another, and removed with every mention of it', () => {
  const bp = fresh();
  let r = O.prepare(bp, [{ op: 'thing', place: CLEARING, name: 'Old well', direction: 'SW', beside: 'Mossy stones', known: 'arrival' }]);
  const t = thing(r.map, CLEARING, 'Old well');
  assert.deepEqual([t.bearing, t.near, t.known, t.src], ['SW', thing(r.map, CLEARING, 'Mossy stones').id, 'arrival', { by: 'author' }]);
  assert.match(r.changes[0].label, /Old well in The Boundary Clearing \(add\)/);
  r = O.prepare(bp, [{ op: 'thing', place: CLEARING, name: 'Mossy stones', rename: 'Pact stones' }]);
  assert.ok(thing(r.map, CLEARING, 'Pact stones')); assert.equal(thing(r.map, CLEARING, 'Mossy stones'), undefined);
  const hall = thing(bp.moduleMap, MINE, 'central haulage chamber'), joined = bp.moduleMap.things.filter(x => Array.isArray(x.joins) && x.joins.indexOf(hall.id) >= 0).length;
  assert.ok(joined >= 3, 'the fixture joins three ways in to the central chamber');
  r = O.prepare(bp, [{ op: 'removeThing', place: MINE, name: 'central haulage chamber' }]);
  assert.equal(thing(r.map, MINE, 'central haulage chamber'), undefined);
  assert.equal(r.map.things.filter(x => Array.isArray(x.joins) && x.joins.indexOf(hall.id) >= 0).length, 0, 'no thing still joins what was removed');
});

test('what the player knows is the author\'s mark: it changes no fact and leaves a drafted row\'s words', () => {
  const bp = fresh(), src = JSON.parse(JSON.stringify(thing(bp.moduleMap, CLEARING, 'Mossy stones').src));
  assert.equal(src.by, 'draft');
  const r = O.prepare(bp, [{ op: 'thing', place: CLEARING, name: 'Mossy stones', known: 'arrival' }, { op: 'way', from: CLEARING, to: HEART, known: 'common' }]);
  assert.deepEqual(thing(r.map, CLEARING, 'Mossy stones').src, src); assert.equal(thing(r.map, CLEARING, 'Mossy stones').known, 'arrival');
  assert.equal(way(r.map, CLEARING, HEART).src.by, 'draft'); assert.equal(way(r.map, CLEARING, HEART).bearing, 'W');
});

test('a place changed to open country loses its ways in and joins; a place cannot be added', () => {
  const bp = fresh(), door = [{ op: 'thing', place: 'Reedglass Keep', name: 'hall of translucent reeds', entrance: true, opensOnto: MARSH, joins: ['dry prison rooms'] }];
  const made = thing(O.prepare(bp, door).map, 'Reedglass Keep', 'hall of translucent reeds'); assert.equal(made.entrance, true); assert.ok(made.leads && made.joins.length === 1, 'the keep has a way in, joined to its prison rooms');
  const r = O.prepare(bp, door.concat([{ op: 'place', name: 'Reedglass Keep', kind: 'country', ground: 'marsh' }]));
  const keep = r.map.places.find(p => p.name === 'Reedglass Keep');
  assert.deepEqual([keep.kind, keep.ground, keep.src], ['country', 'marsh', { by: 'author' }]);
  assert.equal(r.map.things.filter(t => t.place === keep.id && (t.entrance || t.leads || t.joins)).length, 0);
  refused(bp, [{ op: 'place', name: 'Nowhere Yet', kind: 'cave' }], /the map has no place named/);
});

test('one bad operation refuses every operation, and says which and why', () => {
  const bp = fresh(), good = { op: 'way', from: ROAD, to: MINE, direction: 'E' };
  refused(bp, [good, { op: 'paint', from: ROAD }], /Map operation 2 needs an op/);
  refused(bp, [good, { op: 'way', from: ROAD, to: MINE, bearing: 'E' }], /Map operation 2 \(way\): unsupported field bearing/);
  refused(bp, [good, { op: 'way', from: ROAD, to: 'The Moon', direction: 'E' }], /Map operation 2, to: the map has no place named/);
  refused(bp, [good, { op: 'way', from: ROAD, to: MINE, direction: 'up' }], /is not a direction/);
  refused(bp, [good, { op: 'way', from: ROAD, to: ROAD }], /two different places/);
  refused(bp, [good, { op: 'removeWay', from: HEART, to: MARSH }], /has no way between/);
  refused(bp, [good, { op: 'thing', place: CLEARING, name: 'Mossy stones', known: 'everyone' }], /is not one of arrival, common/);
  refused(bp, [good, { op: 'thing', place: MINE, name: 'central haulage chamber', opensOnto: ROAD }], /only a way in from outside opens onto a place/);
  refused(bp, [good, { op: 'removeThing', place: CLEARING, name: 'A dragon' }], /has no thing named/);
  refused(bp, Array.from({ length: 41 }, () => good), /at most 40 map operations/);
  refused(bp, [], /No map operation/);
  const none = fresh(); delete none.moduleMap; refused(none, [good], /has no map to change\. Draft the map in the Maps tab first/);
});

test('the checker has the last word: operations that are each well formed but leave a map with a problem are refused whole, in its words', () => {
  const bp = fresh();
  // a way in from outside, on a thing of open country: every field is valid, the map is not
  refused(bp, [{ op: 'way', from: ROAD, to: MINE, direction: 'E' }, { op: 'thing', place: CLEARING, name: 'Mossy stones', entrance: true }], /The map would have a problem, so nothing of it changes: .*Mossy stones/);
  // two things of one place with one name
  refused(bp, [{ op: 'thing', place: MINE, name: 'cart entrance', rename: 'marsh drainage culvert' }], /The map would have (a problem|\d+ problems), so nothing of it changes/);
});

test('words a proposal\'s own text change took away do not refuse the map, and the rows that quoted them are left for the Maps tab to take over', () => {
  const bp = fresh(), loc = bp.locations.find(l => l.name === ROAD); loc.description = 'An overgrown track that climbs north out of the marsh.';
  assert.equal(M.check(bp).ok, false, 'on its own this blueprint\'s map is refused: rows quote words that are gone');
  const r = O.prepare(bp, [{ op: 'way', from: CLEARING, to: HEART, known: 'common' }]);
  const road = r.map.places.find(p => p.name === ROAD);
  assert.equal(road.src.by, 'draft', 'the row still carries its quote: the Maps tab takes it over and says so (#822)'); assert.equal(way(r.map, CLEARING, HEART).known, 'common');
});

test('the assistant: a reply with map operations is a proposal that changes nothing, lists them for review, and applies them with its patches', async () => {
  const bp = fresh(), before = JSON.stringify(bp), h = host(bp, { reply: 'The road now leads east to the mine. Approve the map again.', patches: [{ action: 'update', section: 'locations', name: ROAD, item: { notes: 'Leads to the mine.' } }], map: [{ op: 'way', from: ROAD, to: MINE, direction: 'E' }] });
  let sent = null; const ask = h.ask; h.ask = async (msg, sys) => { sent = { msg, sys }; return ask(); };
  const p = await A.request(bp, 'Make the old mine road lead to the down below.', h);
  assert.equal(JSON.stringify(bp), before, 'the draft has not changed');
  assert.ok(sent.sys.indexOf(O.says) >= 0, 'the assistant is told the map operations'); assert.ok(sent.msg.indexOf('"moduleMap"') >= 0, 'and is sent the map');
  assert.equal(p.map.length, 1); assert.deepEqual(p.changes.map(c => c.label), ['Location: The Old Mine Road (update)', 'Map: the way from The Old Mine Road to The Down Below (update)']);
  const next = A.apply(p, bp, h);
  assert.equal(way(next.moduleMap, ROAD, MINE).bearing, 'E'); assert.equal(next.locations.find(l => l.name === ROAD).notes, 'Leads to the mine.');
  assert.equal(JSON.stringify(bp), before, 'apply returns a new blueprint and leaves the old one');
});

test('the assistant: map operations alone are a proposal; a refused one fails the whole reply; a Designer with no map door says so', async () => {
  const bp = fresh();
  let p = await A.request(bp, 'Point the road at the mine.', host(bp, { reply: 'Done on review.', patches: [], map: [{ op: 'way', from: ROAD, to: MINE, direction: 'E' }] }));
  assert.equal(p.patches.length, 0); assert.equal(p.changes.length, 1); assert.equal(way(A.apply(p, bp, host(bp)).moduleMap, ROAD, MINE).bearing, 'E');
  await assert.rejects(A.request(bp, 'x', host(bp, { reply: 'r', patches: [{ action: 'update', section: 'locations', name: ROAD, item: { notes: 'n' } }], map: [{ op: 'way', from: ROAD, to: 'The Moon' }] })), /the map has no place named/);
  await assert.rejects(A.request(bp, 'x', host(bp, { reply: 'r', patches: [], map: 'east' })), /map operations must be a list/);
  const bare = host(bp, { reply: 'r', patches: [], map: [{ op: 'way', from: ROAD, to: MINE, direction: 'E' }] }); delete bare.mapOps;
  await assert.rejects(A.request(bp, 'x', bare), /This Designer cannot change the map\. Edit it in the Maps tab/);
  p = await A.request(bp, 'Any ideas?', host(bp, { reply: 'Advice.', patches: [] }));
  assert.equal(p.map.length, 0); assert.throws(() => A.apply(p, bp, host(bp)), /advice only/);
});

test('the assistant: a blueprint with no map is told it cannot make one, and the operations are not offered', async () => {
  const bp = fresh(); delete bp.moduleMap; const h = host(bp, { reply: 'Draft the map in the Maps tab.', patches: [] }); let sys = '';
  h.ask = async (msg, s) => { sys = s; return JSON.stringify({ reply: 'Draft the map in the Maps tab.', patches: [] }); };
  await A.request(bp, 'Make the road lead to the mine on the map.', h);
  assert.ok(sys.indexOf(O.none) >= 0); assert.match(O.none, /no map yet.*Draft the map in the Maps tab.*A changed description changes no map/); assert.equal(sys.indexOf(O.says), -1);
});

test('what the assistant is told: every operation and field the reader takes, and that a description changes no map', () => {
  ['"op":"way"', '"op":"removeWay"', '"op":"thing"', '"op":"removeThing"', '"op":"place"', 'direction', 'opensOnto', 'joins', 'beside', 'rename', 'known', 'a changed description changes no map', 'approve the map again'].forEach(x => assert.ok(O.says.indexOf(x) >= 0, 'the words hold: ' + x));
  M.BEARINGS.forEach(b => assert.ok(O.says.indexOf(b) >= 0));
});

(async () => {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #826 map ops ' + name); } catch (e) { failed++; console.error('FAIL #826 map ops ' + name + ': ' + e.message); if (process.env.TRACE) console.error(e.stack); }
  }
  if (only && !count && !failed) { console.error('matched 0 tests'); process.exit(1); }
  console.log(count + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
})();
