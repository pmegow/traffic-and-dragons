// dev/tests-806-module-map-sheets.js — #806, the game side, step 2: THE PLAYER'S MAP IN PLAY. In a campaign that
// carries a module's map the public map draws a declared place from that map, with only what the player has been
// shown; the region is the module's ground; a mine is shown room by room; a place only heard of is on the region; and
// no name of a hidden thing reaches any player surface. A campaign with no module's map draws exactly as before.
//   node dev/tests-806-module-map-sheets.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const log = console.log; console.log = function () {}; console.warn = function () {}; console.info = function () {};
const engine = require('./load-engine.js'); engine.loadEngine('game.js'); console.log = log;
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const RAW = read('samples/the_silence_between_leaves.blueprint'), FIXTURE = read('dev/fixture-806-silence-map.json');
const tests = []; function test(name, fn) { tests.push([name, fn]); }
function fresh(withMap) { const bp = JSON.parse(RAW); if (withMap !== false) bp.moduleMap = JSON.parse(FIXTURE); return bp; }
const said = []; global.showToast = function (m) { said.push(String(m)); };
let asked = 0; global.callGM = function () { asked++; throw new Error('a model was called'); };
global.saveAll = function () {}; global.atlasDoorPaint = function () {};
// BEGIN as startGame runs it, on a fixed campaign seed so two campaigns can be compared
function begin(bp, on) {
  engine.makeTestWorld(); said.length = 0; asked = 0; MODULE_MAP_IN_PLAY = !!on; bp = normalizeBlueprint(bp);
  const admitted = moduleMapAdmit(bp); applyBlueprint(bp);
  if (admitted && admitted.ok) moduleMapFileInside(admitted.store);
  startNodeStamp(); atlasCreate('fixed-806', { knowledge: true }); atlasFollow(); moduleMapInstall(admitted);
  MODULE_MAP_IN_PLAY = false; begin.bp = bp; return admitted;
}
let commits = 0;
const A = () => worldState.atlas, here = () => A().at, regionId = () => atlasRegionId(A());
function turn() { worldState.turn = (worldState.turn || 0) + 1; }
function go(tags) { turn(); applyMuts(tags); atlasFollow(); atlasRegionSettle(); return here(); }
function tell(label, bearing, mode) { const r = atlasKnowledgeCommitResult('[MAP_REVEAL:new|' + label + '|' + bearing + '|' + (mode || 'observed') + ']', null, { commit: 'test-' + (++commits) }); assert.equal(r.refusal, null, 'the map took the disclosure: ' + label); }
const map = () => worldState.atlas.module.map, pid = n => map().places.find(p => p.name === n).id, tid = n => map().things.find(t => t.name === n).id;
const wid = (a, b) => map().ways.find(w => (w.from === pid(a) && w.to === pid(b)) || (w.to === pid(a) && w.from === pid(b))).id;
const spot = n => worldState.atlas.module.spots[pid(n)];
function holds(o, s) { if (typeof o === 'string') return o.indexOf(s) >= 0; if (!o || typeof o !== 'object') return false; return (Array.isArray(o) ? o : Object.keys(o).map(k => o[k])).some(v => holds(v, s)); }
const feat = (doc, fid) => (doc.features || []).find(f => f.id === fid), portal = (doc, id2) => (doc.portals || []).find(p => p.id === id2);
const strip = d => { const x = JSON.parse(JSON.stringify(d)); delete x.stats; return JSON.stringify(x); };
const plan = () => moduleMapPlan(), fullDoc = n => ModuleMapLayout.draw(plan(), pid(n));
function withMapOwed() { begin(fresh(), true); go('[LOCATION:The Ironwood Heart]'); return JSON.stringify(atlasGroundOwed()); }

test('turn 1: the region is the module\'s ground with the starting place alone, and its sheet is drawn as declared with nothing of the module\'s on it', () => {
  begin(fresh(), true); const s = worldState.atlas.module, region = atlasPublicDoc(regionId()), c = here(), sheet = atlasPublicDoc(c);
  assert.equal(region.seed, s.map.seed + '/region', 'the module\'s seed, not the campaign\'s'); assert.equal(region.title.name, 'The Tanglewood Borderlands'); assert.equal(atlasPublicTitle(regionId()), 'The Tanglewood Borderlands'); assert.equal(atlasPublicOverview(A()).title, 'The Tanglewood Borderlands');
  assert.deepEqual(region.places.map(p => [p.id, p.name, p.x, p.y]), [[c, 'The Boundary Clearing', spot('The Boundary Clearing')[0], spot('The Boundary Clearing')[1]]], 'the starting place alone, on its kept spot, under its own sheet\'s id');
  assert.deepEqual(region.ways, []); assert.deepEqual(atlasPublicReveal(regionId()).points, [spot('The Boundary Clearing')], 'the fog is the region\'s own, round the one place');
  assert.equal(sheet.generator.name, 'wild'); assert.deepEqual([sheet.features.length, sheet.portals.length], [0, 0]); assert.deepEqual(sheet.relief, fullDoc('The Boundary Clearing').relief, 'the ground the author approved');
  assert.equal(atlasPublicReveal(c), null, 'open country is whole'); assert.equal(atlasGroundOwed(), null, 'the story is not asked what ground a declared place stands on'); assert.equal(asked, 0);
  assert.deepEqual(A().spots || {}, {}, 'nothing is kept for a declared place: its spot is the module\'s');
  for (const n of map().things.map(t => t.name).concat(map().places.map(p => p.name)).filter(x => x !== 'The Boundary Clearing')) assert.ok(!holds(sheet, n) && !holds(region, n), n + ' is on no sheet');
  const party = atlasPublicParty(regionId()); assert.deepEqual([party.x, party.y], spot('The Boundary Clearing'));
});

test('travel: a declared place appears on its kept spot when visited, the way travelled has the map\'s direction, and a place the story makes is set clear of every reserved spot', () => {
  begin(fresh(), true); const c = here(), heart = go('[LOCATION:The Ironwood Heart]'), w = wid('The Boundary Clearing', 'The Ironwood Heart');
  let region = atlasPublicDoc(regionId());
  assert.deepEqual(region.places.map(p => [p.id, p.x, p.y]), [[c, spot('The Boundary Clearing')[0], spot('The Boundary Clearing')[1]], [heart, spot('The Ironwood Heart')[0], spot('The Ironwood Heart')[1]]]);
  assert.deepEqual(region.ways.map(x => [x.from, x.to, x.sure, x.mode]), [[c, heart, true, undefined]], 'the way travelled: sure, because the map states its direction');
  assert.deepEqual(region.places.map(p => p.ground), ['heath', 'forest'], 'each on the ground the map declares, not a ground guessed from its name');
  const cs = atlasPublicDoc(c), hs = atlasPublicDoc(heart);
  assert.deepEqual(cs.portals.map(p => [p.id, p.name, p.bearing, p.x, p.y]), [[w, 'The Ironwood Heart', 'W', portal(fullDoc('The Boundary Clearing'), w).x, portal(fullDoc('The Boundary Clearing'), w).y]], 'the exit the party left by, where the whole layout has it');
  assert.deepEqual(hs.portals.map(p => [p.name, p.bearing]), [['The Boundary Clearing', 'E']]); assert.equal(hs.generator.name, 'wild'); assert.equal(hs.params.terrain, 'forest', 'a scattered settlement on its declared ground');
  const card = atlasPublicCard(c, { id: w }); assert.deepEqual([card.title, card.word, card.opens], ['The way to The Ironwood Heart', 'It leads west.', heart]);
  assert.deepEqual(A().spots || {}, {}, 'still nothing kept: both places are the module\'s');
  // a place the story makes: set by today's rule, and never on a spot the map holds
  const marsh2 = go('[LOCATION:Hollow Marsh]'); region = atlasPublicDoc(regionId()); const own = region.places.find(p => p.id === marsh2);
  assert.ok(own, 'the story\'s own place is on the region'); assert.ok(A().spots && A().spots['Hollow Marsh'], 'and its spot is kept, as for any story-led place');
  for (const k of Object.keys(worldState.atlas.module.spots)) { const s = worldState.atlas.module.spots[k]; assert.ok(Math.abs(s[0] - own.x) + Math.abs(s[1] - own.y) > 20, 'clear of the spot the map holds for ' + k); }
  assert.equal(atlasPublicDoc(marsh2).generator.name, 'wild', 'and its own sheet is story-led, as today'); assert.equal(moduleMapSheetOf(A(), atlasPublicPlace(A(), marsh2)), undefined);
  // the hard case: the story sends the party east from the clearing to a marsh of its own, which is exactly where the map holds The Twilight Marsh, unvisited
  begin(fresh(), true); tell('Sedge Marsh', 'E'); const sedge = go('[LOCATION:Sedge Marsh]'), sp = atlasPublicDoc(regionId()).places.find(p => p.id === sedge), held = spot('The Twilight Marsh');
  assert.ok(sp, 'it is set down'); assert.ok(Math.abs(sp.x - held[0]) + Math.abs(sp.y - held[1]) > 20, 'beside the spot the map holds for a place the party has not seen, never on it: ' + [sp.x, sp.y] + ' against ' + held);
  assert.ok(!atlasPublicDoc(regionId()).places.some(p => p.name === 'The Twilight Marsh'), 'and the held place is still not shown');
});

test('a public record that bears a declared thing\'s name is that thing: drawn where the map has it, with the record\'s own card; the story\'s own thing stands beside', () => {
  begin(fresh(), true); const c = here(), stones = tid('Mossy stones'), full = fullDoc('The Boundary Clearing');
  tell('Mossy stones', 'S'); tell('a leaning signpost', 'NE');
  const doc = atlasPublicDoc(c), m = feat(doc, stones);
  assert.ok(m, 'drawn under the map\'s own id'); assert.deepEqual([m.name, m.x, m.y], ['Mossy stones', feat(full, stones).x, feat(full, stones).y], 'where the map has it, whatever direction the disclosure stated');
  const post = doc.features.find(f => f.name === 'a leaning signpost'); assert.ok(post && Math.abs(post.x - m.x) + Math.abs(post.y - m.y) > 20, 'the story\'s own thing stands clear of it');
  assert.equal(doc.features.length, 2, 'one mark for the one thing: the record is not drawn a second time');
  const byMap = atlasPublicCard(c, { id: stones }), rec = Object.keys(memory.map.geography.features).map(k => memory.map.geography.features[k]).find(f => f.label === 'Mossy stones');
  assert.deepEqual([byMap.id, byMap.title, byMap.x, byMap.y], [rec.id, 'Mossy stones', m.x, m.y], 'a tap on the mark opens the record\'s card');
  assert.deepEqual(atlasPublicCard(c, { id: rec.id }).title, 'Mossy stones'); assert.equal(atlasPublicCard(c, { id: tid('public court') }), null, 'a thing of another place has no card here');
  // the record that names where a declared way leads is that way
  tell('The Twilight Marsh', 'N', 'reported'); const w = wid('The Boundary Clearing', 'The Twilight Marsh'), d2 = atlasPublicDoc(c);
  assert.deepEqual(d2.portals.map(p => [p.id, p.bearing]), [[w, 'E']], 'the way is on the sheet, at the map\'s edge'); assert.ok(!d2.features.some(f => /Twilight/.test(f.name)), 'and is not also a pin');
});

test('a mine in play: nothing on entry, a chamber the story names is drawn in its chamber, and standing in the cells shows the mine with the party in that chamber', () => {
  begin(fresh(), true); go('[LOCATION:The Old Mine Road]'); const mine = go('[LOCATION:The Down Below]'), full = fullDoc('The Down Below');
  let doc = atlasPublicDoc(mine); assert.ok(doc.keyed, 'the keyed cave the author approved'); assert.deepEqual(atlasPublicReveal(mine), [], 'nothing is shown on entry'); assert.deepEqual(atlasPublicRevealNone(mine), []);
  assert.equal(JSON.stringify(doc.rooms.map(r => r.poly)), JSON.stringify(full.rooms.map(r => r.poly)), 'the rock is the whole layout\'s');
  for (const n of ['haulage', 'Grist', 'culvert', 'Iron Cells', 'Workshop', 'cart entrance']) assert.ok(!holds(doc, n), 'no name of it: ' + n);
  assert.equal(atlasGroundOwed(), null);
  tell('cart entrance', 'S'); tell('central haulage chamber', 'N');
  doc = atlasPublicDoc(mine); const rev = atlasPublicReveal(mine), hub = feat(doc, tid('central haulage chamber'));
  assert.deepEqual(rev.slice().sort(), [tid('cart entrance'), hub.room, full.keyed.joins.find(j => j.a === tid('cart entrance') || j.b === tid('cart entrance')).passage].sort(), 'the way in, the chamber, and the passage between them');
  assert.doesNotThrow(() => TnDMaps.scene.build(doc, 'ink', { reveal: rev }));
  A().fog = false; assert.equal(atlasPublicReveal(mine), null, 'the campaign\'s fog switch shows it whole'); delete A().fog;
  const cells = go('[SUBLOCATION:The Iron Cells]'); assert.notEqual(cells, mine, 'the cells are a visited place of their own in the list');
  const cdoc = atlasPublicDoc(cells), cell = feat(cdoc, pid('The Iron Cells')), party = atlasPublicParty(cells);
  assert.ok(cdoc.keyed && cell && cell.name === 'The Iron Cells', 'their sheet is the mine\'s, with their chamber named'); assert.deepEqual([party.x, party.y], [cell.x, cell.y], 'and the party stands in that chamber');
  assert.ok(atlasPublicReveal(cells).indexOf(cell.room) >= 0); assert.equal(atlasGroundOwed(), null, 'a chamber of a declared mine is not asked its ground');
  // what the party finds while it stands in the cells is filed under the cells, which have no sheet of their own: it is listed on their view of the mine
  tell('drain', 'unknown'); tell('a rusted lantern hook', 'N'); const listedNow = (atlasPublicDoc(cells).unplaced || []).map(u => u.name);
  assert.deepEqual(listedNow.sort(), ['a rusted lantern hook', 'drain'], 'in the list of what has no position'); assert.deepEqual((atlasPublicDoc(mine).unplaced || []).map(u => u.name), [], 'and not on the mine\'s own view');
  // a building is whole: ordinary nameless rooms
  begin(fresh(), true); go('[LOCATION:The Twilight Marsh]'); const keep = go('[SUBLOCATION:Reedglass Keep]'), kd = atlasPublicDoc(keep);
  assert.equal(kd.generator.name, 'interior'); assert.equal(atlasPublicReveal(keep), null); assert.equal(kd.portals[0].name, 'to The Twilight Marsh'); assert.ok(!holds(kd, 'prison') && !holds(kd, 'translucent'));
  const marsh = atlasPublicPlacesList(A()).find(r => r.name === 'The Twilight Marsh').id, md = atlasPublicDoc(marsh);
  assert.deepEqual(md.features.map(f => f.name), ['Reedglass Keep'], 'entered: the keep is a mark on the marsh');
});

test('a place only heard of: on the region at its spot as heard of, with a card and no sheet; the ground round it is not shown; a visit makes it a visited place on the same spot', () => {
  begin(fresh(), true); const c = here(); tell('The Twilight Marsh', 'E', 'reported'); tell('The Waystone Arch', 'unknown', 'reported');
  // a place named from somewhere no declared way leads to it: heard of by its name alone, with no way drawn
  tell('The Down Below', 'unknown', 'reported'); { const r0 = atlasPublicDoc(regionId()), mineP = r0.places.find(p => p.name === 'The Down Below'); assert.deepEqual([mineP.id, mineP.mode], ['heard:' + pid('The Down Below'), 'reported']); assert.ok(!r0.ways.some(w => w.to === mineP.id || w.from === mineP.id)); }
  let region = atlasPublicDoc(regionId()); const marsh = region.places.find(p => p.name === 'The Twilight Marsh'), arch = region.places.find(p => p.name === 'The Waystone Arch');
  assert.deepEqual([marsh.id, marsh.mode, marsh.x, marsh.y], ['heard:' + pid('The Twilight Marsh'), 'reported', spot('The Twilight Marsh')[0], spot('The Twilight Marsh')[1]]); assert.equal(arch.mode, 'reported');
  assert.deepEqual(region.places.map(p => p.name).sort(), ['The Boundary Clearing', 'The Down Below', 'The Twilight Marsh', 'The Waystone Arch'], 'the place visited and the three heard of, and no other place of the module');
  assert.deepEqual(region.ways.map(w => [w.from, w.to, w.mode]).sort(), [[c, arch.id, 'reported'], [c, marsh.id, 'reported']].sort(), 'each named from the place a declared way leaves: the way is heard of too');
  const rev = atlasPublicReveal(regionId()); assert.deepEqual(rev.points, [spot('The Boundary Clearing')], 'the ground is shown round the visited place only'); assert.deepEqual(rev.paths, [], 'and along no way that was only heard of');
  const card = atlasPublicCard(regionId(), { id: marsh.id }); assert.deepEqual([card.title, card.opens, card.unvisited], ['The Twilight Marsh', null, true]); assert.match(card.word, /^Heard of, not visited\./);
  assert.ok(!atlasPublicPlacesList(A()).some(r => r.name === 'The Twilight Marsh'), 'it is not among the visited sheets');
  const scene = TnDMaps.scene.build(region, 'ink', { reveal: rev }); assert.ok(scene.layers.some(L => L.name === 'heard'), 'drawn over the fog');
  const there = go('[LOCATION:The Twilight Marsh]'); region = atlasPublicDoc(regionId()); const now = region.places.find(p => p.name === 'The Twilight Marsh');
  assert.deepEqual([now.id, now.mode, now.x, now.y], [there, undefined, marsh.x, marsh.y], 'visited: the same spot, now a place with a sheet'); assert.equal(region.places.filter(p => p.name === 'The Twilight Marsh').length, 1);
  // a place the story makes is never drawn as heard of: nobody knows where it lies
  tell('Hollow Ford', 'W', 'reported'); assert.ok(!atlasPublicDoc(regionId()).places.some(p => p.name === 'Hollow Ford'));
});

test('a campaign with no module\'s map draws exactly as before: the same region, the same sheets, the same asks', () => {
  function play(bp, on) { begin(bp, on); const c = here(); tell('a standing stone', 'N'); const h = go('[LOCATION:The Ironwood Heart]'); tell('a rope bridge', 'E');
    return { region: strip(atlasPublicDoc(regionId())), start: strip(atlasPublicDoc(c)), heart: strip(atlasPublicDoc(h)), reveal: JSON.stringify(atlasPublicReveal(regionId())), owed: JSON.stringify(atlasGroundOwed()), spots: JSON.stringify(A().spots || {}), title: atlasPublicTitle(regionId()), store: moduleMapStore() }; }
  const none = play(fresh(false), false), off = play(fresh(), false), onNoMap = play(fresh(false), true);
  assert.equal(off.store, null); assert.deepEqual(off, none, 'a blueprint with a map, the switch off: story-led, byte for byte');
  // and it does the same WORK: without a module's map the fog and the party's marker of a place sheet never build a sheet to ask
  begin(fresh(false), false); const z = here(), real = atlasSheetOf; let built = 0; atlasSheetOf = function () { built++; return real.apply(this, arguments); };
  try { assert.equal(atlasPublicReveal(z), null); assert.equal(atlasPublicRevealNone(z), null); built = 0; atlasPublicParty(z); const forParty = built; built = 0; atlasPublicDoc(z); atlasPublicDoc(z); assert.equal(forParty, built, 'the party\'s marker reads the drawing twice and builds no sheet of its own'); built = 0; atlasPublicReveal(z); atlasPublicRevealNone(z); assert.equal(built, 0, 'the fog of a story-led sheet builds nothing'); }
  finally { atlasSheetOf = real; }
  const realPlace = atlasPublicPlace; atlasPublicPlace = function () { throw new Error('unreadable'); }; try { assert.equal(atlasPublicRevealNone(z), null, 'and a read that fails leaves a story-led sheet whole, as before'); } finally { atlasPublicPlace = realPlace; } assert.deepEqual(onNoMap, none, 'the switch on, a blueprint with no map: the same');
  assert.equal(none.title, 'The region'); assert.ok(JSON.parse(none.region).places.length >= 1 && JSON.parse(none.start).generator && JSON.parse(none.heart).generator, 'the comparison is over real drawings');
  assert.equal(JSON.parse(none.owed).place, 'The Ironwood Heart', 'story-led, the story is asked what ground the heart stands on'); assert.equal(withMapOwed(), 'null', 'with the module\'s map it is not');
  const withMap = play(fresh(), true); assert.notEqual(withMap.region, none.region, 'and with a module\'s map the region is the module\'s'); assert.equal(withMap.title, 'The Tanglewood Borderlands');
});

test('the leak test: a secret thing and a secret place inside, planted in the module\'s map, reach no player surface', () => {
  const SECRETS = ['Zyxqel', 'Quorrim', 'Vharn', 'Oskrell'];
  const bp = fresh(), m = bp.moduleMap, mineId = m.places.find(p => p.name === 'The Down Below').id, clearing = m.places.find(p => p.name === 'The Boundary Clearing').id, hub = m.things.find(t => t.name === 'central haulage chamber');
  bp.locations.push({ name: 'Vharn Deep', description: 'A sealed gallery below the haulage chamber.' });
  const deep = ModuleMap.newId(m); m.places.push({ id: deep, name: 'Vharn Deep', inside: mineId, kind: 'cave', src: { by: 'author' } });
  m.things.push({ id: ModuleMap.newId(m), place: clearing, name: 'Zyxqel Vault', bearing: 'SE', src: { by: 'author' } });
  const door = ModuleMap.newId(m); m.things.push({ id: door, place: clearing, name: 'Oskrell Door', bearing: 'NW', src: { by: 'author' } });
  Object.assign(m.things.find(t => t.name === 'Mossy stones'), { known: 'arrival', src: { by: 'author' } });
  const hoard = ModuleMap.newId(m); m.things.push({ id: hoard, place: mineId, name: 'Quorrim\'s Hoard', src: { by: 'author' } }); hub.joins = (hub.joins || []).concat([hoard, deep]); hub.src = { by: 'author' };
  delete m.approved; assert.deepEqual(ModuleMap.check(bp).problems, []); m.approved = ModuleMap.stamp(bp);
  assert.equal(begin(bp, true).ok, true); const surfaces = [];
  const see = (what, v) => surfaces.push([what, v]);
  see('what was said at Begin', said.slice());
  // play through the places, with the story showing things that are not secret
  const c = here(); see('the marks filed at the start', moduleMapMarksSettle()); tell('Mossy stones', 'N'); tell('The Twilight Marsh', 'E', 'reported'); tell('a leaning signpost', 'SE');
  // step 3: a secret revealed by its handle under the name the party learns shows that name and never the module's (the vault beside it stays hidden); a handle of another place's secret is dropped, and what is said names nothing
  const byHandle = atlasKnowledgeCommitResult('[MAP_REVEAL:' + door + '|a sealed door|N|observed] [MAP_REVEAL:' + hoard + '|a glint|S|observed]', null, { commit: 'leak-handles' }); assert.equal(byHandle.refusal, null); see('the turn the handles were used in', byHandle);
  assert.ok(Object.keys(memory.map.geography.features).some(k => memory.map.geography.features[k].label === 'a sealed door') && !Object.keys(memory.map.geography.features).some(k => memory.map.geography.features[k].label === 'a glint'), 'the door is on the map under the name the party learned; the hoard of another place is not');
  // step 4: the GM is told every name here (the control), and a direction it states against the map is corrected in its own words: the note, the latch and the Console name nothing hidden
  const gm = moduleMapGmLines(); assert.ok(holds(gm.block, 'Zyxqel Vault') && holds(gm.block, 'Oskrell Door'), 'the GM\'s lines hold the secrets: they are the one exception'); assert.ok(holds(atlasKnowledgePrompt(), 'Zyxqel Vault'));
  const slip = atlasKnowledgeCommitResult('[MAP_REVEAL:' + door + '|a sealed door|S|observed]', null, { commit: 'leak-slip' }); assert.equal(slip.refusal, null); assert.ok(worldState.mapSlipPing, 'the fixture: the GM slipped');
  see('the turn of the slip', slip); see('what the slip armed', JSON.parse(JSON.stringify(worldState.mapSlipPing))); see('the correction note', buildMapSlipNote()); see('the count of slips', Object.keys(worldState.atlas.module.slips)); see('what filing no slip returns', moduleMapSlipsFile('none'));
  see('the step, handed a thing the story made', moduleMapStep(memory.map.geography, atlasKnowledgeContext(), [{ op: 'disclose', id: 'new', label: 'a cairn', proposalKind: '', bearing: 'W', mode: 'observed', quote: 'You see a cairn to the west.' }]));
  see('whether a handle is one', [moduleMapHandleShape(door), moduleMapHandleShape(hoard), moduleMapHandleShape('f1')]); see('whether the map settles a record', Object.keys(memory.map.geography.features).map(k => moduleMapSettled(k)));
  const visited = [c, go('[LOCATION:The Twilight Marsh]'), go('[SUBLOCATION:Reedglass Keep]'), go('[LOCATION:The Old Mine Road]'), go('[LOCATION:The Down Below]')];
  tell('cart entrance', 'S'); tell('central haulage chamber', 'N'); tell('Grist\'s hall', 'E'); visited.push(go('[SUBLOCATION:The Iron Cells]'));
  go('[SUBLOCATION_LEAVE]'); see('the marks filed in the mine', moduleMapMarksSettle()); go('[SUBLOCATION:The Iron Cells]');
  for (const z of visited.concat([regionId()])) {
    const doc = atlasPublicDoc(z), rev = atlasPublicReveal(z), scene = TnDMaps.scene.build(doc, 'ink', rev ? { reveal: rev } : {});
    see('the document of ' + z, doc); see('the drawing of ' + z, scene); see('the title of ' + z, atlasPublicTitle(z)); see('the party on ' + z, atlasPublicParty(z));
    scene.layers.filter(L => L.name === 'hits').forEach(L => L.items.forEach(h => see('a card on ' + z, atlasPublicCard(z, { id: h.id }))));
    (doc.features || []).concat(doc.portals || []).concat(doc.places || []).forEach(t => see('a card on ' + z, atlasPublicCard(z, { id: t.id })));
    see('the SVG of ' + z, TnDMaps.renderSVG(scene, { width: 600 }));
  }
  // review 2026-12-01, finding 1: the lists of the places within a place (the ways row, the exits' siblings), and what the store says of them
  see('the ways row in a chamber', waysFromHere(worldState, memory)); see('the places an exit could lead to', exitSiblingPlaces(atlasKnowledgeContext())); see('whether a place on record is hidden', Object.keys(memory.map.nodes).map(k => moduleMapNodeHidden(k))); see('a place of the world written loosely', [moduleMapWorldName('Down Below'), moduleMapWorldName('Nowhere At All')]);
  go('[SUBLOCATION_LEAVE]'); see('the ways row in the mine', waysFromHere(worldState, memory)); see('the places an exit of the mine could lead to', exitSiblingPlaces(atlasKnowledgeContext())); go('[SUBLOCATION:The Iron Cells]');
  see('the list of places', atlasPublicPlacesList(A())); see('the plaque', atlasPublicTrail(A(), here())); see('where the party is', atlasPublicWhere());
  see('the player\'s geography block', atlasKnowledgePlayerBlock()); see('Table Talk\'s geography', buildGeoBlock('player')); see('Table Talk\'s prompt', buildTableTalkPrompt('Where can I go from here?'));
  see('the player\'s record', memory.map.geography); see('the map\'s own campaign store, the record aside', Object.assign({}, A(), { module: null }));
  // every reader of the store another file may call (MODULE_MAP_READERS), asked as those files ask it
  for (const r of atlasPublicPlacesList(A())) { see('the store\'s sheet of ' + r.name, moduleMapSheetOf(A(), r)); see('the store\'s spot of ' + r.name, moduleMapSpot(r.container)); see('the store\'s ground of ' + r.name, moduleMapGroundOf(r.container)); see('whether the store draws ' + r.name, moduleMapDraws(r.container)); see('the store\'s id of ' + r.name, moduleMapPlaceId(r.container)); }
  see('the store\'s region part', moduleMapRegion(A())); see('the store\'s title', moduleMapRegionTitle()); see('whether there is a record', moduleMapActive()); see('a name the store resolves', [moduleMapPlaceCanon('The Iron Cells'), moduleMapPlaceCanon('Reedglass Keep'), moduleMapPlaceCanon('Somewhere')]);
  see('everything said in play', said.slice());
  assert.ok(surfaces.length > 60, 'the test reads the surfaces: ' + surfaces.length);
  for (const [what, v] of surfaces) for (const s of SECRETS) assert.ok(!holds(v, s), what + ' holds ' + s);
  // the control: the secrets are really there, in the record and in the GM's own copy of the drawing
  assert.ok(SECRETS.every(s => holds(worldState.atlas.module, s))); assert.ok(holds(ModuleMapLayout.draw(moduleMapPlan(), mineId), 'Quorrim') && holds(ModuleMapLayout.draw(moduleMapPlan(), clearing), 'Zyxqel'));
  // and shown, each appears: the surfaces are not merely blind
  go('[SUBLOCATION_LEAVE]'); tell('Quorrim\'s Hoard', 'W'); assert.ok(holds(atlasPublicDoc(visited[4]), 'Quorrim'), 'a secret the story shows, where it is, is drawn');
});

// WHAT ANOTHER FILE MAY CALL. The store's own functions (the record, its plan, what the player knows in full) hold every
// name by design; these are the only doors out. BEGIN is Begin's and the load door's plumbing; READERS answer the public
// map, each for a name the caller already has, and the leak test above reads every one of them.
const MODULE_MAP_BEGIN = ['moduleMapAdmit', 'moduleMapFileInside', 'moduleMapInstall', 'moduleMapHeal'];
const MODULE_MAP_READERS = ['moduleMapPlaceCanon', 'moduleMapSheetOf', 'moduleMapRegion', 'moduleMapRegionTitle', 'moduleMapSpot', 'moduleMapGroundOf', 'moduleMapDraws', 'moduleMapActive'];
// step 3: the step before the record's writer, the author's marks, and the two questions the directive's reader asks
const MODULE_MAP_REVEAL = ['moduleMapStep', 'moduleMapMarksSettle', 'moduleMapHandleShape', 'moduleMapSettled'];
// step 4: what the GM is told. moduleMapGmView is THE ONE door that returns hidden names; its one caller is the file of
// the GM's lines, whose own functions are listed here because they share the prefix. moduleMapSlipsFile counts a slip.
// step 5, the review's fixes: a place on record the player has not been shown (asked by every list of "the places within"), and a place of the world written loosely
const MODULE_MAP_REVIEW = ['moduleMapNodeHidden', 'moduleMapWorldName'];
const MODULE_MAP_GM = ['moduleMapGmView', 'moduleMapSlipsFile'], MODULE_MAP_BLOCK_OWN = ['moduleMapGmLines', 'moduleMapGmText', 'moduleMapGmEntry', 'moduleMapGmFold', 'moduleMapSlipNoteText'];
test('only the listed doors lead out of the store: Begin\'s plumbing in the two files that run it, and the readers the leak test covers', () => {
  const cp = require('child_process'), tracked = cp.execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(f => /^[^/]+\.js$/.test(f) && f !== 'module-map-play.js' && fs.existsSync(path.join(ROOT, f)));
  assert.ok(tracked.indexOf('game.js') >= 0 && tracked.indexOf('atlas-public-region.js') >= 0 && tracked.length > 80, 'the scan sees the game');
  const code = f => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''), used = {};
  for (const f of tracked) for (const m of code(f).match(/\bmoduleMap[A-Z][A-Za-z]*\b/g) || []) (used[m] = used[m] || []).indexOf(f) < 0 && used[m].push(f);
  assert.deepEqual(Object.keys(used).sort(), MODULE_MAP_BEGIN.concat(MODULE_MAP_READERS).concat(MODULE_MAP_REVEAL).concat(MODULE_MAP_GM).concat(MODULE_MAP_BLOCK_OWN).concat(MODULE_MAP_REVIEW).sort(), 'no file calls a function of the store that is not on the list');
  assert.deepEqual(used.moduleMapGmView, ['module-map-block.js'], 'the reader of hidden names has one caller'); assert.deepEqual(used.moduleMapSlipsFile, ['atlas-knowledge.js']);
  assert.deepEqual(used.moduleMapGmLines, ['atlas-knowledge.js', 'module-map-block.js']); assert.deepEqual(used.moduleMapSlipNoteText, ['api.js', 'module-map-block.js']); for (const o of ['moduleMapGmText', 'moduleMapGmEntry', 'moduleMapGmFold']) assert.deepEqual(used[o], ['module-map-block.js'], o);
  for (const b of ['moduleMapAdmit', 'moduleMapFileInside', 'moduleMapInstall']) assert.deepEqual(used[b], ['game.js'], b + ' is Begin\'s alone');
  assert.deepEqual(used.moduleMapHeal, ['state.js']); assert.deepEqual(used.moduleMapPlaceCanon, ['identity.js']); assert.deepEqual(used.moduleMapSheetOf, ['atlas-public-sheet.js']); assert.deepEqual(used.moduleMapDraws, ['atlas-ground.js']);
  for (const r of ['moduleMapRegion', 'moduleMapRegionTitle', 'moduleMapSpot', 'moduleMapGroundOf']) assert.deepEqual(used[r], ['atlas-public-region.js'], r);
  assert.deepEqual(used.moduleMapActive, ['atlas-knowledge.js'/* #832: a plain unknown is the step's to answer where a module's map is in play; a yes or no, no name */, 'atlas-public-region.js', 'atlas-public.js', 'module-map-block.js']); assert.deepEqual(used.moduleMapNodeHidden, ['api.js', 'game.js', 'memory.js'], 'the three lists of the places within a place'); assert.deepEqual(used.moduleMapWorldName, ['identity.js']);
  assert.deepEqual(used.moduleMapStep, ['atlas-directions.js', 'atlas-knowledge-extract.js', 'atlas-knowledge.js'], 'the three callers of the writer outside the store'); assert.deepEqual(used.moduleMapMarksSettle, ['game.js']);
  assert.deepEqual(used.moduleMapHandleShape, ['atlas-knowledge.js']); assert.deepEqual(used.moduleMapSettled, ['atlas-knowledge.js']);
  const leak = read('dev/tests-806-module-map-sheets.js'), body = leak.slice(leak.indexOf("test('the leak test"), leak.indexOf('// WHAT ANOTHER FILE MAY CALL'));
  for (const r of MODULE_MAP_READERS.concat(MODULE_MAP_REVEAL).concat(['moduleMapSlipsFile', 'moduleMapGmLines']).concat(MODULE_MAP_REVIEW)) assert.ok(body.indexOf(r + '(') >= 0, 'the leak test reads ' + r);
});

(async function () {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #806 map sheets ' + name); } catch (e) { failed++; console.error('FAIL #806 map sheets ' + name + ': ' + e.message); if (process.env.TRACE) console.error(e.stack); }
  }
  if (only && !count && !failed) { console.error('matched 0 tests'); process.exit(1); }
  console.log(count + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
})();
