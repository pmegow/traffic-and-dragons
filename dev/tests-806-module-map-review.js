// dev/tests-806-module-map-review.js — #806, the game side, step 5: THE FIXES OF THE INDEPENDENT REVIEW (2026-12-01,
// one reviewer, before the switch; DOC/DESIGN_806_module_maps_in_play.md section 23). One test for each finding that was
// fixed, each the reviewer's own scenario: the two leaks (the places within a place; a way known under another name),
// a rename that refused a turn, a failed read that moved the region for good, the reach of a sub-location tag, a place
// of the world written loosely, hearsay inside a place the story made, the plan kept across a copy of the world, the
// cap's order, a skipped place inside open country, the checkpoint door, and an author's mark said once.
//   node dev/tests-806-module-map-review.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const log = console.log; console.log = function () {}; const warned = []; console.warn = function () { warned.push(Array.prototype.join.call(arguments, ' ')); }; console.info = function () {}; console.error = function () {};
const engine = require('./load-engine.js'); engine.loadEngine('game.js'); console.log = log;
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const RAW = read('samples/the_silence_between_leaves.blueprint'), FIXTURE = read('dev/fixture-806-silence-map.json');
const tests = []; function test(name, fn) { tests.push([name, fn]); }
function fresh(edit) {
  const bp = JSON.parse(RAW); if (edit === false) return bp;
  bp.moduleMap = JSON.parse(FIXTURE);
  if (edit) { edit(bp.moduleMap, bp); delete bp.moduleMap.approved; assert.deepEqual(ModuleMap.check(bp).problems, []); bp.moduleMap.approved = ModuleMap.stamp(bp); }
  return bp;
}
const said = []; global.showToast = function (m) { said.push(String(m)); };
let asked = 0; global.callGM = function () { asked++; throw new Error('a model was called'); };
global.saveAll = function () {}; global.atlasDoorPaint = function () {};
function begin(bp, on) {
  engine.makeTestWorld(); said.length = 0; warned.length = 0; asked = 0; MODULE_MAP_IN_PLAY = !!on; bp = normalizeBlueprint(bp);
  const admitted = moduleMapAdmit(bp); applyBlueprint(bp);
  if (admitted && admitted.ok) moduleMapFileInside(admitted.store);
  startNodeStamp(); atlasCreate('fixed-806', { knowledge: true }); atlasFollow(); moduleMapInstall(admitted);
  MODULE_MAP_IN_PLAY = false; begin.said = said.slice(); begin.warned = warned.slice(); said.length = 0; return admitted;
}
let commits = 0;
const A = () => worldState.atlas, here = () => A().at, regionId = () => atlasRegionId(A());
function go(tags) { worldState.turn = (worldState.turn || 0) + 1; applyMuts(tags); atlasFollow(); atlasRegionSettle(); return here(); }
function commit(tags) { return atlasKnowledgeCommitResult(tags, null, { commit: 'rev-' + (++commits) }); }
function reveal(handle, label, bearing, mode) { const r = commit('[MAP_REVEAL:' + handle + '|' + label + '|' + bearing + '|' + (mode || 'observed') + ']'); assert.equal(r.refusal, null, 'the map took the disclosure: ' + label + ' ' + JSON.stringify(r.refusal)); return r; }
const geo = () => memory.map.geography, feats = () => Object.keys(geo().features).map(k => geo().features[k]), rec = label => feats().find(f => f.label === label);
const map = () => worldState.atlas.module.map, pid = n => map().places.find(p => p.name === n).id, tid = n => map().things.find(t => t.name === n).id;
const wid = (a, b) => map().ways.find(w => (w.from === pid(a) && w.to === pid(b)) || (w.to === pid(a) && w.from === pid(b))).id;
const spot = n => worldState.atlas.module.spots[pid(n)], plan = () => moduleMapPlan(), sheet = n => plan().sheets[pid(n)];
const other = b => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].find(x => x !== b);
const ways = () => waysFromHere(worldState, memory).ways.map(w => w.kind + ':' + w.label + (w.unexplored ? ' (unexplored)' : ''));
function holds(o, s) { if (typeof o === 'string') return o.indexOf(s) >= 0; if (!o || typeof o !== 'object') return false; return (Array.isArray(o) ? o : Object.keys(o).map(k => o[k])).some(v => holds(v, s)); }
const regionBearing = (a, b) => TnDMaps.geom.bearing(spot(a), spot(b)).name;

test('finding 1, the places within a place: a declared place the party has not been shown is on no ways row, in no list of known sub-locations and among no exit\'s siblings; shown under its own name, or entered, it is', () => {
  begin(fresh(), true); go('[LOCATION:The Twilight Marsh]');
  assert.deepEqual(ways(), ['road:The Boundary Clearing'], 'the ways row on arrival: the way travelled, and no place the map holds inside');
  assert.ok(!holds(buildGeoBlock(), 'Reedglass Keep') && !holds(buildGeoBlock(), 'Known sub-locations'), 'the GM\'s geography names it as known nowhere: the MODULE MAP lines tell it'); assert.deepEqual(exitSiblingPlaces(atlasKnowledgeContext()).sort(), ['The Boundary Clearing']);
  assert.equal(moduleMapNodeHidden('The Twilight Marsh|Reedglass Keep'), true); assert.equal(moduleMapNodeHidden('The Twilight Marsh'), false); assert.equal(moduleMapNodeHidden('The Waystone Arch'), false, 'a place of the world is never hidden by this, visited or not'); assert.equal(moduleMapNodeHidden('Nowhere'), false);
  // shown under the party\'s own name for it: the row would print the map\'s name, so it stays off
  reveal(pid('Reedglass Keep'), 'a pale keep', 'unknown'); assert.deepEqual(ways(), ['road:The Boundary Clearing'], 'known under another name: the map\'s name is not printed');
  // shown under its own name: a way, unexplored
  reveal(pid('Reedglass Keep'), 'Reedglass Keep', 'unknown'); assert.deepEqual(ways(), ['sub:Reedglass Keep (unexplored)', 'road:The Boundary Clearing']); assert.ok(holds(exitSiblingPlaces(atlasKnowledgeContext()), 'Reedglass Keep'));
  // entered and left: explored, and the other stays hidden
  go('[SUBLOCATION:The Willow Mother\'s Bower]'); go('[SUBLOCATION_LEAVE]'); assert.deepEqual(ways(), ['sub:The Willow Mother\'s Bower', 'sub:Reedglass Keep (unexplored)', 'road:The Boundary Clearing']);
  // a place the story makes here is a way at once, as it always was
  go('[SUBLOCATION:The Eel Trap]'); go('[SUBLOCATION_LEAVE]'); assert.ok(ways().indexOf('sub:The Eel Trap') >= 0);
  // the mine: its chambers are hidden the same way
  begin(fresh(), true); go('[LOCATION:The Old Mine Road]'); go('[LOCATION:The Down Below]'); assert.deepEqual(ways(), ['road:The Old Mine Road']);
  // with no module\'s map nothing is asked and nothing changes
  begin(fresh(false), true); go('[LOCATION:The Twilight Marsh]'); assert.deepEqual(ways(), ['road:The Boundary Clearing']); assert.equal(moduleMapNodeHidden('The Twilight Marsh|Reedglass Keep'), false); assert.equal(asked, 0);
});

test('finding 2, a way known under another name: the exit and its card bear the name the party learned, the place it leads to is on no sheet and not heard of; named by its own name or travelled, it is as before', () => {
  begin(fresh(), true); const c = here(), w = wid('The Boundary Clearing', 'The Twilight Marsh'), full = ModuleMapLayout.draw(plan(), pid('The Boundary Clearing')), at = full.portals.find(p => p.id === w);
  reveal(w, 'a boggy trail', 'E');
  let doc = atlasPublicDoc(c), region = atlasPublicDoc(regionId()), exit = doc.portals.find(p => p.id === w);
  assert.ok(exit, 'the way is on the sheet'); assert.deepEqual([exit.name, exit.x, exit.y], ['a boggy trail', at.x, at.y], 'under the party\'s name, where the map has it');
  for (const [what, v] of [['the sheet', doc], ['the region', region], ['the sheet\'s drawing', TnDMaps.renderSVG(TnDMaps.scene.build(doc, 'ink', {}), { width: 600 })], ['the store\'s sheet', moduleMapSheetOf(A(), atlasPublicPlacesList(A())[0])], ['the region part', moduleMapRegion(A())]]) assert.ok(!holds(v, 'Twilight Marsh'), what + ' does not name where the way leads');
  const card = atlasPublicCard(c, { id: w }); assert.deepEqual([card.title, card.opens], ['a boggy trail', null], 'the card is the way\'s, not the place\'s: ' + JSON.stringify(card)); assert.ok(!holds(card, 'Twilight Marsh'));
  assert.deepEqual(moduleMapRegion(A()).heard, [], 'the far end is not heard of');
  // the GM names it: now the party knows where it leads, and the place is heard of where it lies
  reveal(w, 'The Twilight Marsh', 'unknown'); doc = atlasPublicDoc(c); region = atlasPublicDoc(regionId());
  assert.equal(doc.portals.find(p => p.id === w).name, 'The Twilight Marsh'); assert.deepEqual(moduleMapRegion(A()).heard.map(h => h.name), ['The Twilight Marsh']); assert.equal(atlasPublicCard(c, { id: w }).title, 'The way to The Twilight Marsh');
  // an author\'s mark names the way: commonly known, its far end is heard of from the start; seen on arrival, the exit bears the place\'s name
  begin(fresh(m => { Object.assign(m.ways.find(x => x.bearing === 'E'), { known: 'common', src: { by: 'author' } }); Object.assign(m.ways.find(x => x.bearing === 'S'), { known: 'arrival', src: { by: 'author' } }); }), true);
  assert.deepEqual(moduleMapRegion(A()).heard.map(h => h.name).sort(), ['The Twilight Marsh', 'The Waystone Arch']); assert.deepEqual(atlasPublicDoc(here()).portals.map(p => p.name).sort(), ['The Twilight Marsh', 'The Waystone Arch']);
  // a building of the world entered another way: its door is drawn, and is called only what the party knows of the way behind it
  begin(fresh(m => { const a = m.places.find(p => p.name === 'The Waystone Arch'); a.kind = 'building'; delete a.ground; }), true); go('[LOCATION:The Ironwood Heart]'); const hall = go('[LOCATION:The Waystone Arch]'), door = wid('The Boundary Clearing', 'The Waystone Arch');
  let inside = atlasPublicDoc(hall); assert.equal(inside.generator.name, 'interior', 'the building is drawn: ' + said.join(' / ')); assert.ok(!holds(inside, 'Boundary Clearing'), 'its door does not name a place the party has not heard of'); assert.ok(holds(inside, 'a way out'));
  reveal(door, 'a goat track', 'unknown'); inside = atlasPublicDoc(hall); assert.ok(holds(inside, 'a goat track') && !holds(inside, 'Boundary Clearing'), 'known under the party\'s name for it');
  reveal(door, 'The Boundary Clearing', 'unknown'); assert.ok(holds(atlasPublicDoc(hall), 'to The Boundary Clearing'), 'and named once the party knows where it leads');
  // a way travelled is named whatever the party once called it
  begin(fresh(), true); const c2 = here(), w2 = wid('The Boundary Clearing', 'The Ironwood Heart'); reveal(w2, 'a deer path', 'W'); go('[LOCATION:The Ironwood Heart]');
  assert.equal(atlasPublicDoc(c2).portals.find(p => p.id === w2).name, 'The Ironwood Heart'); assert.equal(asked, 0);
});

test('finding 3, a rename: a thing of the story\'s that already has a direction, renamed to a far declared place, keeps its direction and refuses nothing', () => {
  begin(fresh(), true); go('[LOCATION:The Ironwood Heart]'); const far = regionBearing('The Ironwood Heart', 'The Waystone Arch'), elsewhere = other(far);
  reveal('new', 'a pale arch', elsewhere); const f = rec('a pale arch');
  const r = commit('[MAP_REVEAL:' + f.id + '|The Waystone Arch|' + elsewhere + '|observed] [MAP_REVEAL:new|an old well|N|observed]');
  assert.equal(r.refusal, null, 'the turn\'s disclosures stand: ' + JSON.stringify(r.refusal)); assert.ok(rec('an old well'), 'the other disclosure of the turn is filed');
  assert.deepEqual([rec('The Waystone Arch').id, rec('The Waystone Arch').bearing], [f.id, elsewhere], 'the record keeps the direction it had'); assert.equal(worldState.atlas.module.slips, undefined, 'and it is no slip: nothing was stated against a direction the record could take');
  // a record with no direction yet takes the region\'s, as before
  reveal('new', 'a far glow', 'unknown', 'reported'); reveal(rec('a far glow').id, 'The Down Below', 'unknown', 'reported'); assert.equal(rec('The Down Below').bearing, regionBearing('The Ironwood Heart', 'The Down Below'));
});

test('finding 4, the region: one failed read of the module\'s part keeps no spot, and a declared place stands on the module\'s spot whatever was kept', () => {
  begin(fresh(), true); const real = ModuleMapView.heard; let fail = true;
  ModuleMapView.heard = function () { if (fail) throw new Error('a read that fails once'); return real.apply(this, arguments); };
  try { go('[LOCATION:The Ironwood Heart]'); go('[LOCATION:Zantir Field]'); } finally { fail = false; ModuleMapView.heard = real; }
  assert.deepEqual(A().spots || {}, {}, 'nothing was kept on the turns the read failed, not even for a place of the story\'s (it would be set without the spots the module holds): ' + JSON.stringify(A().spots)); assert.ok(said.some(s => /module's map/.test(s)), 'and the failure was said: ' + said.join(' / '));
  go('[LOCATION:The Boundary Clearing]'); let region = atlasPublicDoc(regionId());
  assert.deepEqual(region.places.filter(p => p.name === 'The Ironwood Heart').map(p => [p.x, p.y]), [spot('The Ironwood Heart')], 'the Heart stands on the module\'s spot');
  // a spot kept for a declared place by an older fault does not win over the module\'s
  A().spots = keyedDict(); A().spots['The Ironwood Heart'] = { at: [spot('The Ironwood Heart')[0] + 200, spot('The Ironwood Heart')[1] + 90], turn: 1 }; if (typeof atlasPublicForget === 'function') atlasPublicForget();
  worldState.turn++; memory.map.geography.revision = memory.map.geography.revision; go('[LOCATION:The Ironwood Heart]'); region = atlasPublicDoc(regionId());
  assert.deepEqual(region.places.filter(p => p.name === 'The Ironwood Heart').map(p => [p.x, p.y]), [spot('The Ironwood Heart')]);
  // a place of the story\'s is still set down and kept
  go('[LOCATION:Zantir Field]'); assert.ok(A().spots['Zantir Field'], 'a place the story makes is kept as before');
});

test('finding 5, the reach of a sub-location tag: it enters a declared place from the place of the world that holds it or from one declared way away, and from nowhere else; a location tag reaches it from anywhere', () => {
  const withCellar = () => fresh((m, bp) => { bp.locations.push({ name: 'The Cellar', description: 'A cold cellar under the keep.' }); m.places.push({ id: ModuleMap.newId(m), name: 'The Cellar', inside: m.places.find(p => p.name === 'Reedglass Keep').id, kind: 'building', src: { by: 'author' } }); });
  begin(withCellar(), true); go('[LOCATION:The Ironwood Heart]'); go('[SUBLOCATION:The Leaning Stag]'); const edges = memory.map.edges.length;
  go('[SUBLOCATION:cellar]');
  assert.equal(worldState.world.location, 'The Ironwood Heart', 'the party did not cross the world: ' + worldState.world.location + ' | ' + worldState.world.sublocation); assert.ok(/cellar/i.test(worldState.world.sublocation)); assert.equal(memory.map.edges.length, edges, 'no journey was recorded');
  assert.ok(moduleMapNodeHidden('The Twilight Marsh|Reedglass Keep'), 'and the keep is still unseen');
  // from the place of the world that holds it
  begin(withCellar(), true); go('[LOCATION:The Twilight Marsh]'); go('[SUBLOCATION:cellar]'); assert.deepEqual([worldState.world.location, /Reedglass Keep/.test(worldState.world.sublocation) && /The Cellar/.test(worldState.world.sublocation)], ['The Twilight Marsh', true], worldState.world.sublocation);
  // from one declared way away (the GM skipped the location tag)
  begin(fresh(), true); go('[LOCATION:The Old Mine Road]'); go('[SUBLOCATION:The Iron Cells]'); assert.deepEqual([worldState.world.location, worldState.world.sublocation], ['The Down Below', 'The Iron Cells']);
  // a location tag names it from anywhere, as ruled
  begin(withCellar(), true); go('[LOCATION:The Ironwood Heart]'); go('[LOCATION:The Cellar]'); assert.equal(worldState.world.location, 'The Twilight Marsh'); assert.ok(/The Cellar/.test(worldState.world.sublocation));
  assert.equal(moduleMapPlaceCanon('The Iron Cells', 'The Waystone Arch'), null, 'two ways off: not reached'); assert.ok(moduleMapPlaceCanon('The Iron Cells', 'The Down Below')); assert.ok(moduleMapPlaceCanon('The Iron Cells'), 'with no place to judge from, the name alone decides, as before');
});

test('finding 6, a place of the world written loosely: without its article or in another case it is the declared place; a place on record under that very name is that place', () => {
  begin(fresh(), true); go('[LOCATION:Ironwood Heart]');
  assert.equal(worldState.world.location, 'The Ironwood Heart'); assert.equal(atlasKnowledgeContext(), 'The Ironwood Heart'); assert.equal(moduleMapGmView().place.name, 'The Ironwood Heart', 'the GM is told the declared place');
  go('[LOCATION:the waystone ARCH]'); assert.equal(worldState.world.location, 'The Waystone Arch'); assert.ok(!memory.map.nodes['the waystone ARCH'] && !memory.map.nodes['Ironwood Heart'], 'no second place was made');
  assert.deepEqual([moduleMapWorldName('The Ironwood Heart'), moduleMapWorldName('Iron Cells'), moduleMapWorldName('Zantir')], [null, null, null], 'the exact name, a place inside another and a name of the story\'s are left alone');
  // a place the story already made under the loose name is that place
  begin(fresh(), true); memory.map.nodes['Ironwood Heart'] = { visits: 1, firstVisit: 1, lastVisit: 1 }; assert.equal(moduleMapWorldName('Ironwood Heart'), null);
  begin(fresh(false), true); assert.equal(moduleMapWorldName('Ironwood Heart'), null, 'no module\'s map: nothing');
});

test('finding 7, hearsay in a place the story made inside a declared one: the record takes the region\'s direction from the declared place around it, a direction against it is a slip, it is never owed, and the GM is told where the other places lie', () => {
  begin(fresh(), true); go('[LOCATION:The Ironwood Heart]'); go('[SUBLOCATION:The Leaning Stag]'); const far = regionBearing('The Ironwood Heart', 'The Down Below');
  assert.equal(moduleMapPlaceId(atlasKnowledgeContext()), null, 'the fixture: the inn is the story\'s own');
  reveal('new', 'The Down Below', other(far), 'reported');
  assert.equal(rec('The Down Below').bearing, far, 'the region\'s direction, from the settlement the inn stands in'); assert.deepEqual(worldState.atlas.module.slips, { [pid('The Down Below')]: 1 }); assert.equal(moduleMapSettled(rec('The Down Below').id), true);
  const L = moduleMapGmLines().block;
  assert.ok(L.indexOf('You stand in a place of the story\'s own, inside The Ironwood Heart: nothing of it is listed, and the story decides what is here.\nElsewhere on this map, from here: ') > 0, L); assert.ok(L.indexOf('The Down Below, ' + far) > 0 && L.indexOf('The Boundary Clearing, ') > 0, 'every other declared place, the settlement\'s own neighbour too');
  assert.ok(!/\bm[1-9][0-9]* /.test(L), 'no handle is offered there');
  // a place of the story\'s with no declared place around it: as before
  go('[LOCATION:Zantir]'); assert.equal(moduleMapGmLines().block, MODULE_MAP_BLOCK_HEAD + MODULE_MAP_BLOCK_OFF);
  reveal('new', 'The Twilight Marsh', 'N', 'reported'); assert.equal(rec('The Twilight Marsh').bearing, 'N', 'nothing to measure from: the story\'s direction stands (a known limit)');
});

test('finding 8, what Begin says on screen: the count of places not on the map and never their names; the reason a map is not used and never the checker\'s line; both are on the developer\'s console', () => {
  const cut = fresh(m => { m.ways = m.ways.filter(w => !(m.places.find(p => p.id === w.from).name === 'The Old Mine Road' || m.places.find(p => p.id === w.to).name === 'The Old Mine Road')); });
  assert.equal(begin(cut, true).ok, true);
  assert.deepEqual(begin.said, ['Map: this campaign uses the module\'s map. 6 of its 10 places are on it; 4 stay story-led.']); for (const n of ['The Old Mine Road', 'The Down Below', 'The Iron Cells', 'The Counterfeit Workshop']) assert.ok(!holds(begin.said, n), n + ' is not on screen');
  assert.ok(begin.warned.some(w => /not on the map: The Old Mine Road, The Down Below, The Iron Cells, The Counterfeit Workshop/.test(w)), 'the names are on the console: ' + begin.warned.join(' / '));
  const stale = fresh(); stale.locations.find(l => l.name === 'The Boundary Clearing').description = 'Changed after the approval.'; begin(stale, true);
  assert.deepEqual(begin.said, ['Map: this module\'s map is not used: its map was approved before the module\'s text changed. The campaign plays story-led.']);
  const one = fresh(m => { m.ways = m.ways.filter(w => !(m.places.find(p => p.id === w.from).name === 'The Waystone Arch' || m.places.find(p => p.id === w.to).name === 'The Waystone Arch')); }); begin(one, true);
  assert.deepEqual(begin.said, ['Map: this campaign uses the module\'s map. 9 of its 10 places are on it; 1 stays story-led.']);
});

test('finding 9, the plan: laid out once for one map, kept when the live world is replaced by a copy of itself, and laid out again when the record changes', () => {
  begin(fresh(), true); const first = moduleMapPlan();
  worldState = JSON.parse(JSON.stringify(worldState)); assert.ok(moduleMapPlan() === first, 'a copy of the world (a canon transaction, a load, a restore) keeps the plan');
  assert.ok(moduleMapGmLines().block.indexOf('You stand in The Boundary Clearing') > 0, 'and the readers work on the copy');
  const s = worldState.atlas.module, kept = s.spots[pid('The Ironwood Heart')].slice(); s.spots[pid('The Ironwood Heart')] = [kept[0] + 40, kept[1]];
  const moved = moduleMapPlan(); assert.ok(moved !== first, 'other spots: another plan'); const lib0 = s.lib; s.lib = '0.0.0'; assert.ok(moduleMapPlan() !== moved, 'another library: another plan'); s.lib = lib0; assert.deepEqual(moved.region.spots[pid('The Ironwood Heart')].at, [kept[0] + 40, kept[1]]);
  s.spots[pid('The Ironwood Heart')] = kept; const again = moduleMapPlan(); assert.ok(moduleMapPlan() === again, 'kept once more'); s.stamp = 'tampered'; assert.throws(() => moduleMapPlan(), /no longer matches its own stamp/, 'a changed stamp is read afresh, and refused');
});

test('finding 10, the cap\'s order: what the player has not been shown is listed first, so what the cap leaves out is what the player already has', () => {
  const entry = (i, on) => ({ handle: 'm' + (100 + i), name: 'a chamber with a long descriptive name number ' + i, bearing: null, on: !!on, as: on ? 'f' + i : null, known: null, enter: false, entrance: false, from: null, joins: ['m200', 'm201'] });
  const V = { place: { name: 'The Deep Works', kind: 'cave', ground: null, inside: null, chamber: false, drawn: true }, ways: [], things: [], joined: [], elsewhere: [] };
  for (let i = 0; i < 12; i++) V.things.push(entry(i, true)); for (let i = 12; i < 24; i++) V.things.push(entry(i, false));
  const T = moduleMapGmText(V), order = (T.block.match(/\bm1[0-9][0-9] a chamber/g) || []).map(x => Number(x.slice(1, 4)) - 100);
  assert.ok(/Cut to fit/.test(T.block), 'the fixture: the cap cuts this mine'); assert.deepEqual(order.slice(0, 12), [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23], 'every chamber not yet shown is listed, in the map\'s order: ' + order.join(','));
  assert.ok(order.slice(12).every(n => n < 12), 'then the shown ones, as far as the cap allows'); assert.ok(Object.keys(T.listed).length === order.length - 12, 'and a shown one that was cut stays in the player\'s list');
});

test('finding 12, a place the map skips inside open country is not said to be drawn: the story is asked its ground like any place of its own', () => {
  begin(fresh(m => { Object.assign(m.places.find(p => p.name === 'The Willow Mother\'s Bower'), { kind: 'settlement', form: 'streets' }); }), true);
  assert.ok(sheet('The Willow Mother\'s Bower').skipped, 'the fixture: the layout skips it'); go('[LOCATION:The Twilight Marsh]'); go('[SUBLOCATION:The Willow Mother\'s Bower]');
  assert.equal(moduleMapDraws(atlasKnowledgeContext()), false); assert.equal(moduleMapSheetOf(A(), atlasPublicPlacesList(A()).find(r => r.container === atlasKnowledgeContext())), undefined);
  // a chamber of a mine is still drawn on the mine\'s sheet
  begin(fresh(), true); go('[LOCATION:The Old Mine Road]'); go('[LOCATION:The Down Below]'); go('[SUBLOCATION:The Iron Cells]'); assert.equal(moduleMapDraws(atlasKnowledgeContext()), true);
});

test('finding 13, the checkpoint door: a camp whose copy of the module\'s map no longer matches its stamp is restored with that copy set aside, and said; a sound one is restored whole', () => {
  begin(fresh(), true); const snap = checkpointCapture('test'), good = snap.ws;
  let r = checkpointRestore(snap, { cause: 'a test' }); assert.ok(r && r.ok !== false, JSON.stringify(r)); assert.ok(worldState.atlas.module && !worldState.atlas.moduleJunk, 'a sound copy is kept');
  const ws = JSON.parse(good); ws.atlas.module.map.things[0].name = 'Changed in the camp'; snap.ws = JSON.stringify(ws); said.length = 0;
  r = checkpointRestore(snap, { cause: 'a test' }); assert.ok(r && r.ok !== false, JSON.stringify(r));
  assert.ok(!worldState.atlas.module && worldState.atlas.moduleJunk && worldState.atlas.moduleJunk.door === 'checkpoint restore', 'set aside at this door: ' + JSON.stringify(Object.keys(worldState.atlas)));
  assert.ok(said.some(s => /the module's map was set aside/.test(s)), said.join(' / '));
});

test('finding 15, an author\'s mark the map cannot file is said once a session, not on every turn', () => {
  begin(fresh(m => { Object.assign(m.things.find(t => t.name === 'Mossy stones'), { known: 'arrival', src: { by: 'author' } }); }), true);
  const mb = sheet('The Boundary Clearing').features.find(f => f.id === tid('Mossy stones')).bearing; reveal('new', 'a ring of stones', other(mb)); reveal(rec('a ring of stones').id, 'Mossy stones', other(mb));
  said.length = 0; moduleMapMarksSettle(); moduleMapMarksSettle(); moduleMapMarksSettle();
  assert.equal(said.filter(s => /in another spot/.test(s)).length, 1, 'said once: ' + said.join(' / '));
});

(async function () {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #806 map review ' + name); } catch (e) { failed++; log('FAIL #806 map review ' + name + ': ' + e.message); if (process.env.TRACE) log(e.stack); }
  }
  if (only && !count && !failed) { log('matched 0 tests'); process.exit(1); }
  console.log(count + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
})();
