// dev/tests-806-module-map-view.js — #806, the game side, step 2: THE PLAYER'S COPY of a module's map
// (module-map-view.js). The whole map is laid out before play; the player is shown a place, a way or a thing only when
// the story shows it. Proven on the answer key for The Silence Between Leaves (dev/fixture-806-silence-map.json).
//   node dev/tests-806-module-map-view.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const log = console.log; console.log = function () {}; console.warn = function () {};
const engine = require('./load-engine.js'); engine.loadEngine('game.js'); console.log = log;
const M = require('../module-map.js'), L = require('../module-map-layout.js'), V = require('../module-map-view.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const RAW = read('samples/the_silence_between_leaves.blueprint'), FIXTURE = read('dev/fixture-806-silence-map.json');
const tests = []; function test(name, fn) { tests.push([name, fn]); }
function fresh() { const bp = JSON.parse(RAW); bp.moduleMap = JSON.parse(FIXTURE); return bp; }
const place = (bp, name) => bp.moduleMap.places.find(p => p.name === name), id = (bp, name) => place(bp, name).id;
const thing = (bp, name) => bp.moduleMap.things.find(t => t.name === name);
const way = (bp, a, b) => bp.moduleMap.ways.find(w => (w.from === id(bp, a) && w.to === id(bp, b)) || (w.to === id(bp, a) && w.from === id(bp, b)));
const author = { by: 'author' };
function mark(row, known) { row.known = known; row.src = author; return row; }
const know = o => Object.assign({ visited: [], shown: [], travelled: [], heard: [], story: {} }, o);
const NAMES = bp => bp.moduleMap.things.map(t => t.name).concat(bp.moduleMap.places.map(p => p.name));
// does any text VALUE in it hold the words (a key of the format is not a name)
function holds(o, s) { if (typeof o === 'string') return o.indexOf(s) >= 0; if (!o || typeof o !== 'object') return false; return (Array.isArray(o) ? o : Object.keys(o).map(k => o[k])).some(v => holds(v, s)); }
const featOf = (doc, fid) => (doc.features || []).find(f => f.id === fid), portalOf = (doc, pid) => (doc.portals || []).find(p => p.id === pid);
const pathOf = (doc, eid) => { const p = (doc.paths || []).find(q => q.exit === eid); return p ? JSON.stringify(p.pts) : null; };
const geometry = d => JSON.stringify({ rooms: d.rooms.map(r => [r.id, r.poly || r.floorPoly, r.x, r.y]), passages: (d.passages || []).map(p => [p.id, p.pts]), doors: (d.doors || []).map(x => [x.id, x.x, x.y]), portals: d.portals.map(p => [p.id, p.x, p.y]) });
const listed = d => (d.unplaced || (d.site && d.site.unplaced) || []).map(u => u.name);

test('turn 1: the party stands in the place the module starts at, and nothing else is known', () => {
  const bp = fresh(); assert.deepEqual(V.arrival(bp), { visited: [id(bp, 'The Boundary Clearing')], shown: [], travelled: [], heard: [], story: {} });
  const inner = fresh(); inner.startingLocation = 'Reedglass Keep'; assert.deepEqual(V.arrival(inner).visited, [id(inner, 'Reedglass Keep')], 'a start inside another place is that place');
  const off = fresh(); off.startingLocation = 'Nowhere'; assert.deepEqual(V.arrival(off).visited, [id(off, 'The Boundary Clearing')], 'a start off the map is the first place of the world, as the layout has it');
  assert.deepEqual(V.on(bp, V.arrival(bp)), { ways: [], things: [], places: [] }, 'the answer key carries no mark: nothing is on the player\'s map');
  assert.throws(() => V.arrival({ name: 'x' }), /no map to show/);
});

test('what is on the player\'s map: the story\'s word, the author\'s marks, and a place inside by a way the player knows', () => {
  const bp = fresh(), c = id(bp, 'The Boundary Clearing'), marsh = id(bp, 'The Twilight Marsh'), keep = id(bp, 'Reedglass Keep');
  mark(thing(bp, 'Mossy stones'), 'arrival'); mark(thing(bp, 'reed villages'), 'arrival'); mark(thing(bp, 'living halls'), 'common');
  mark(way(bp, 'The Boundary Clearing', 'The Ironwood Heart'), 'common'); mark(way(bp, 'The Boundary Clearing', 'The Twilight Marsh'), 'arrival'); mark(way(bp, 'The Old Mine Road', 'The Down Below'), 'arrival');
  const t1 = V.on(bp, V.arrival(bp));
  assert.deepEqual(t1.things, [thing(bp, 'Mossy stones').id], 'seen on arrival: its place is visited. A thing marked in a place not yet visited is not on the map, commonly known or not');
  assert.deepEqual(t1.ways, [way(bp, 'The Boundary Clearing', 'The Ironwood Heart').id, way(bp, 'The Boundary Clearing', 'The Twilight Marsh').id], 'a commonly known way from turn 1; a way seen on arrival once an end is visited; the mine\'s way not yet');
  const inMarsh = V.on(bp, know({ visited: [c, marsh] }));
  assert.ok(inMarsh.things.indexOf(thing(bp, 'reed villages').id) >= 0); assert.ok(inMarsh.things.indexOf(thing(bp, 'living halls').id) < 0, 'the heart is not visited');
  assert.deepEqual(inMarsh.places, [], 'a place inside is not shown by standing in the place around it');
  assert.deepEqual(V.on(bp, know({ visited: [c, marsh], shown: [way(bp, 'The Twilight Marsh', 'Reedglass Keep').id] })).places, [keep], 'it shows by a way the player knows');
  assert.deepEqual(V.on(bp, know({ visited: [c, marsh], shown: [{ id: keep, name: 'a keep on pilings' }] })).places, [keep], 'or when the story shows it');
  assert.deepEqual(V.on(bp, know({ visited: [keep] })).places, [keep], 'or when the party stands in it');
  assert.deepEqual(V.on(bp, know({ visited: [id(bp, 'The Iron Cells')] })).places, [id(bp, 'The Iron Cells')]);
  const told = V.on(bp, know({ visited: [c], shown: [thing(bp, 'public court').id, { id: thing(bp, 'drain').id }], travelled: [way(bp, 'The Boundary Clearing', 'The Old Mine Road').id] }));
  assert.ok(told.things.indexOf(thing(bp, 'public court').id) >= 0 && told.things.indexOf(thing(bp, 'drain').id) >= 0, 'what the story showed is on the map wherever the party stands');
  assert.ok(told.ways.indexOf(way(bp, 'The Boundary Clearing', 'The Old Mine Road').id) >= 0, 'a way the party travelled is on the map');
});

test('places heard of: by a way on the player\'s map, by a commonly known thing, by the story\'s word; never a visited place, never one that is not set', () => {
  const bp = fresh(), plan = L.plan(bp), c = id(bp, 'The Boundary Clearing'), nm = ids => ids.map(x => bp.moduleMap.places.find(p => p.id === x).name);
  assert.deepEqual(V.heard(bp, plan, V.arrival(bp)), [], 'no mark, no word: nothing is heard of');
  assert.deepEqual(nm(V.heard(bp, plan, know({ visited: [c], heard: [id(bp, 'The Waystone Arch'), c] }))), ['The Waystone Arch'], 'the story named it; a place the party has stood in is not "heard of"');
  const m = fresh(); mark(way(m, 'The Boundary Clearing', 'The Ironwood Heart'), 'common'); mark(way(m, 'The Old Mine Road', 'The Down Below'), 'common'); mark(thing(m, 'dry prison rooms'), 'common'); mark(way(m, 'The Boundary Clearing', 'The Waystone Arch'), 'arrival');
  const mp = L.plan(m), n2 = ids => ids.map(x => m.moduleMap.places.find(p => p.id === x).name);
  assert.deepEqual(n2(V.heard(m, mp, V.arrival(m))), ['The Ironwood Heart', 'The Twilight Marsh', 'The Old Mine Road', 'The Down Below', 'The Waystone Arch'],
    'in the map\'s order: both ends of a commonly known way; the place of the world a commonly known thing lies in (the keep is in the marsh); the far end of a way seen on arrival');
  assert.deepEqual(n2(V.heard(m, mp, know({ visited: [id(m, 'The Ironwood Heart')] }))), ['The Boundary Clearing', 'The Twilight Marsh', 'The Old Mine Road', 'The Down Below'], 'the arch is heard of only once an end of its way is visited');
  const cut = fresh(); cut.moduleMap.ways = cut.moduleMap.ways.filter(w => w.to !== id(cut, 'The Old Mine Road') && w.to !== id(cut, 'The Down Below')); const cp = L.plan(cut);
  assert.deepEqual(V.heard(cut, cp, know({ visited: [id(cut, 'The Boundary Clearing')], heard: [id(cut, 'The Down Below')] })), [], 'a place the layout could not set has no spot to be shown at: it stays story-led');
  const shown = V.heard(bp, plan, know({ visited: [c], shown: [way(bp, 'The Boundary Clearing', 'The Twilight Marsh').id] }));
  assert.deepEqual(nm(shown), ['The Twilight Marsh'], 'a way the story showed makes its far end heard of');
});

test('the region for the player: the module\'s ground, a visited place and a place heard of each at the layout\'s spot, a way not travelled drawn as heard of', () => {
  const bp = fresh(), plan = L.plan(bp), c = id(bp, 'The Boundary Clearing'), heart = id(bp, 'The Ironwood Heart'), marsh = id(bp, 'The Twilight Marsh');
  const r1 = V.region(bp, plan, V.arrival(bp));
  assert.deepEqual(r1.story, { places: [{ id: c, name: 'The Boundary Clearing', at: plan.region.spots[c].at, ground: 'heath' }], links: [] }, 'turn 1 with no mark: the starting place alone');
  for (const k of ['seed', 'width', 'height', 'title', 'landmass', 'relief', 'moisture']) assert.deepEqual(r1[k], plan.region.params[k], k + ' is the module\'s own');
  assert.equal(r1.title, 'The Tanglewood Borderlands');
  const wH = way(bp, 'The Boundary Clearing', 'The Ironwood Heart'), wM = way(bp, 'The Boundary Clearing', 'The Twilight Marsh');
  const r2 = V.region(bp, plan, know({ visited: [c, heart], travelled: [wH.id], shown: [wM.id] }));
  assert.deepEqual(r2.story.places.map(p => [p.name, p.mode || 'visited', p.at]), [['The Boundary Clearing', 'visited', plan.region.spots[c].at], ['The Ironwood Heart', 'visited', plan.region.spots[heart].at], ['The Twilight Marsh', 'reported', plan.region.spots[marsh].at]]);
  assert.deepEqual(r2.story.links, [{ id: wH.id, from: c, to: heart, sure: true }, { id: wM.id, from: c, to: marsh, sure: true, mode: 'reported' }], 'the way travelled, and the way only heard of');
  assert.deepEqual(V.region(bp, plan, know({ visited: [c, heart] })).story.links, [], 'two visited places and a way nobody showed or travelled: no way is drawn');
  const doc = TnDMaps.generate('region', r2); assert.equal(doc.places.find(p => p.id === marsh).mode, 'reported'); assert.equal(doc.places.find(p => p.id === heart).mode, undefined);
  assert.ok(!NAMES(bp).filter(n => ['The Boundary Clearing', 'The Ironwood Heart', 'The Twilight Marsh'].indexOf(n) < 0).some(n => holds(doc, n)), 'no other name of the module is in the player\'s region');
  // the story's own places and ways ride with it, and no spot moves as more is known
  const extra = { places: [{ id: 'own/1', name: 'Hollow Ford', at: [300, 300] }], links: [{ id: 'own-way-1', from: c, to: 'own/1', sure: false }] };
  const r3 = V.region(bp, plan, know({ visited: [c] }), extra); assert.deepEqual(r3.story.places.map(p => p.name), ['The Boundary Clearing', 'Hollow Ford']); assert.deepEqual(r3.story.links, extra.links);
  const unstated = fresh(); delete way(unstated, 'The Boundary Clearing', 'The Waystone Arch').bearing; way(unstated, 'The Boundary Clearing', 'The Waystone Arch').src = author;
  const up = L.plan(unstated), wa = way(unstated, 'The Boundary Clearing', 'The Waystone Arch');
  assert.deepEqual(V.region(unstated, up, know({ visited: [id(unstated, 'The Boundary Clearing')] })).story, { places: [{ id: id(unstated, 'The Boundary Clearing'), name: 'The Boundary Clearing', at: up.region.spots[id(unstated, 'The Boundary Clearing')].at, ground: 'heath' }], links: [] }, 'a way nobody showed leads to a place nobody heard of: neither is drawn');
  assert.equal(V.region(unstated, up, know({ visited: [id(unstated, 'The Boundary Clearing'), id(unstated, 'The Waystone Arch')], travelled: [wa.id] })).story.links[0].sure, true, 'a way the text gives no direction has the map\'s and is drawn as a way (#824)');
});

test('open country, everything hidden: the ground and nothing of the module\'s; then each thing and way where the whole layout has it, and nothing drawn moves', () => {
  const bp = fresh(), plan = L.plan(bp), c = id(bp, 'The Boundary Clearing'), full = L.draw(plan, c), stones = thing(bp, 'Mossy stones').id;
  const wW = way(bp, 'The Boundary Clearing', 'The Ironwood Heart').id, wS = way(bp, 'The Boundary Clearing', 'The Waystone Arch').id;
  const s0 = V.sheet(bp, plan, c, V.arrival(bp));
  assert.equal(s0.draws, 'wild'); assert.equal(s0.reveal, null, 'open country is not fogged'); assert.deepEqual([s0.doc.features.length, s0.doc.portals.length, s0.ways.length], [0, 0, 0], 'nothing of the module is on the sheet');
  for (const n of NAMES(bp).filter(x => x !== 'The Boundary Clearing')) assert.ok(!holds(s0.params, n) && !holds(s0.doc, n), 'the player\'s params and document hold no name of it: ' + n);
  assert.equal(s0.doc.title.name, 'The Boundary Clearing'); assert.deepEqual(s0.doc.relief, full.relief, 'the ground is the whole layout\'s, to the point');
  assert.equal(s0.params.seed, plan.sheets[c].params.seed, 'drawn from the module\'s seed');
  // shown: each at the point the whole layout gave it
  const s1 = V.sheet(bp, plan, c, know({ visited: [c], shown: [{ id: stones, name: 'a ring of mossy stones' }, { id: wS, turn: 5 }] }));
  assert.deepEqual([featOf(s1.doc, stones).x, featOf(s1.doc, stones).y], [featOf(full, stones).x, featOf(full, stones).y]); assert.equal(featOf(s1.doc, stones).name, 'a ring of mossy stones', 'under the name the party learned');
  assert.ok(!holds(s1.doc, 'Mossy stones'), 'and the map\'s own name for it is not in the document');
  assert.deepEqual([portalOf(s1.doc, wS).x, portalOf(s1.doc, wS).y], [portalOf(full, wS).x, portalOf(full, wS).y]); assert.deepEqual(s1.ways.map(w => w.id), [wS]);
  // a way shown later is laid after the ways shown before it: the earlier track is the very same line
  const s2 = V.sheet(bp, plan, c, know({ visited: [c], shown: [{ id: stones }, { id: wS, turn: 5 }, { id: wW, turn: 9 }] }));
  assert.deepEqual(s2.params.site.exits.map(e => e.id), [wS, wW], 'in the order shown, not the map\'s order');
  assert.equal(pathOf(s2.doc, wS), pathOf(s1.doc, wS), 'the track shown first did not move'); assert.deepEqual([portalOf(s2.doc, wW).x, portalOf(s2.doc, wW).y], [portalOf(full, wW).x, portalOf(full, wW).y]);
  assert.equal(featOf(s2.doc, stones).name, 'Mossy stones', 'shown with no other name: the map\'s own');
  // two ways leave by one edge: the second, shown alone, keeps the place the whole layout gave it and does not slide into the first
  const two = fresh(), wa = way(two, 'The Boundary Clearing', 'The Waystone Arch'); wa.bearing = 'W'; wa.src = author; const tp = L.plan(two), tc = id(two, 'The Boundary Clearing'), tfull = L.draw(tp, tc), wh = way(two, 'The Boundary Clearing', 'The Ironwood Heart').id;
  assert.ok(Math.abs(portalOf(tfull, wa.id).y - portalOf(tfull, wh).y) > 20, 'the whole layout sets the two apart on the west edge');
  const lone = V.sheet(two, tp, tc, know({ visited: [tc], shown: [wa.id] })); assert.deepEqual([portalOf(lone.doc, wa.id).x, portalOf(lone.doc, wa.id).y], [portalOf(tfull, wa.id).x, portalOf(tfull, wa.id).y]);
  // the author's marks need no word from the story
  const m = fresh(); mark(thing(m, 'Mossy stones'), 'arrival'); mark(way(m, 'The Boundary Clearing', 'The Old Mine Road'), 'common');
  const ms = V.sheet(m, L.plan(m), id(m, 'The Boundary Clearing'), V.arrival(m)); assert.deepEqual([ms.doc.features.map(f => f.name), ms.doc.portals.map(p => p.name)], [['Mossy stones'], ['The Old Mine Road']]);
});

test('the story\'s own things beside the module\'s: a hidden thing keeps its spot, and a reveal moves nothing', () => {
  const bp = fresh(), plan = L.plan(bp), c = id(bp, 'The Boundary Clearing'), stones = thing(bp, 'Mossy stones').id, full = L.draw(plan, c);
  const mine = { things: [{ id: 'f7', label: 'a leaning signpost', bearing: featOf(full, stones).bearing || 'NE', mode: 'observed' }, { id: 'f8', label: 'a far bell', bearing: 'unknown', mode: 'reported' }], ways: [{ id: 'way-9', key: 'Hollow Ford', name: 'Hollow Ford', bearing: null, lean: 'S', to: null }] };
  assert.equal(plan.sheets[c].features.find(f => f.id === stones).bearing, 'NE');
  const hid = V.sheet(bp, plan, c, know({ visited: [c], story: { [c]: mine } })), shown = V.sheet(bp, plan, c, know({ visited: [c], shown: [stones], story: { [c]: mine } }));
  const post0 = featOf(hid.doc, 'f7'), post1 = featOf(shown.doc, 'f7');
  assert.ok(post0 && post0.name === 'a leaning signpost'); assert.deepEqual([post1.x, post1.y], [post0.x, post0.y], 'the story\'s thing stands where it stood before the reveal');
  assert.ok(Math.abs(post0.x - featOf(full, stones).x) + Math.abs(post0.y - featOf(full, stones).y) > 20, 'and it never took the spot the hidden thing holds');
  assert.deepEqual([featOf(shown.doc, stones).x, featOf(shown.doc, stones).y], [featOf(full, stones).x, featOf(full, stones).y]);
  // without the module's thing in the way, the same sheet would have set the story's thing on that very spot: the reservation is real
  const alone = atlasSheetRecipe(plan.sheets[c].recipe.arg, [{ id: 'f7', label: 'a leaning signpost', bearing: 'NE', mode: 'observed', source: { turn: 1 } }], [], []);
  const lone = featOf(TnDMaps.generate(alone.generator, alone.params), 'f7'); assert.deepEqual([lone.x, lone.y], [featOf(full, stones).x, featOf(full, stones).y]);
  assert.deepEqual(listed(hid.doc), ['a far bell'], 'what the story knows without a direction is listed, as today');
  assert.deepEqual(hid.doc.portals.map(p => p.name), ['Hollow Ford'], 'the story\'s own way is drawn; the module\'s four are still hidden'); assert.ok(!holds(hid.doc, 'Mossy'));
  assert.equal(pathOf(shown.doc, 'way-9'), pathOf(hid.doc, 'way-9'));
});

test('a place inside open country is a mark on its parent\'s sheet, hidden like any thing; its own sheet leads back out', () => {
  const bp = fresh(), plan = L.plan(bp), marsh = id(bp, 'The Twilight Marsh'), keep = id(bp, 'Reedglass Keep'), c = id(bp, 'The Boundary Clearing');
  const m0 = V.sheet(bp, plan, marsh, know({ visited: [c, marsh], travelled: [way(bp, 'The Boundary Clearing', 'The Twilight Marsh').id] }));
  assert.deepEqual(m0.doc.features, [], 'the keep, the bower and the marsh\'s things are all hidden'); assert.deepEqual(m0.doc.portals.map(p => p.name), ['The Boundary Clearing'], 'the way the party came by');
  assert.ok(!holds(m0.doc, 'Reedglass') && !holds(m0.doc, 'Bower'));
  const m1 = V.sheet(bp, plan, marsh, know({ visited: [c, marsh, keep] })), fullMarsh = L.draw(plan, marsh);
  assert.deepEqual(m1.doc.features.map(f => [f.id, f.name, f.x, f.y]), [[keep, 'Reedglass Keep', featOf(fullMarsh, keep).x, featOf(fullMarsh, keep).y]], 'entered: its mark is on the marsh, where the whole layout has it');
  const bower = id(bp, 'The Willow Mother\'s Bower'), bs = V.sheet(bp, plan, bower, know({ visited: [bower] }));
  assert.deepEqual([bs.draws, bs.doc.portals.map(p => p.name), bs.ways.length], ['wild', ['The Twilight Marsh'], 1], 'a place inside open country: its own sheet shows the way back out, and nothing else of the module\'s');
  const k = V.sheet(bp, plan, keep, know({ visited: [keep] }));
  assert.equal(k.draws, 'building'); assert.equal(k.reveal, null, 'a building is not fogged: its rooms are ordinary nameless rooms'); assert.equal(k.doc.portals[0].name, 'to The Twilight Marsh', 'the way out is always known');
  assert.deepEqual(k.doc.features.filter(f => f.name).length, 0); assert.ok(!holds(k.params, 'prison') && !holds(k.doc, 'translucent'), 'no name of a hidden room');
  assert.equal(geometry(k.doc), geometry(L.draw(plan, keep)), 'the walls are the whole layout\'s, to the point');
  const k1 = V.sheet(bp, plan, keep, know({ visited: [keep], shown: [{ id: thing(bp, 'dry prison rooms').id, name: 'the cells' }], story: { [keep]: { things: [{ id: 'f3', label: 'a guard post', bearing: 'N', mode: 'observed' }], ways: [] } } }));
  const fullKeep = L.draw(plan, keep), cells = featOf(k1.doc, thing(bp, 'dry prison rooms').id);
  assert.deepEqual([cells.name, cells.room], ['the cells', featOf(fullKeep, thing(bp, 'dry prison rooms').id).room]); assert.ok(featOf(k1.doc, 'f3') && featOf(k1.doc, 'f3').room !== featOf(fullKeep, thing(bp, 'hall of translucent reeds').id).room, 'the story\'s thing takes a free room, never the room a hidden thing holds');
  assert.equal(geometry(k1.doc), geometry(fullKeep));
});

test('a mine is shown room by room: nothing on entry, each thing shown draws its chamber, a passage only when both its ends are shown', () => {
  const bp = fresh(), plan = L.plan(bp), mine = id(bp, 'The Down Below'), full = L.draw(plan, mine), t = n => thing(bp, n).id;
  const s0 = V.sheet(bp, plan, mine, know({ visited: [mine] }));
  assert.equal(s0.draws, 'cave'); assert.deepEqual(s0.reveal, [], 'on entry with nothing shown: nothing is drawn');
  for (const n of NAMES(bp).filter(x => x !== 'The Down Below')) assert.ok(!holds(s0.params, n) && !holds(s0.doc, n), 'no name of the mine\'s things: ' + n);
  assert.equal(geometry(s0.doc), geometry(full), 'the rock is the whole layout\'s, to the point'); assert.deepEqual(s0.doc.keyed, full.keyed);
  const roomOf = (doc, x) => { const f = featOf(doc, x); return f ? f.room : x; }, join = (a, b) => full.keyed.joins.find(j => (j.a === a && j.b === b) || (j.a === b && j.b === a)).passage;
  const s1 = V.sheet(bp, plan, mine, know({ visited: [mine], shown: [{ id: t('cart entrance'), name: 'a cart adit' }] }));
  assert.deepEqual(s1.reveal, [t('cart entrance')], 'the way in the party came by, and no chamber'); assert.equal(portalOf(s1.doc, t('cart entrance')).name, 'a cart adit');
  const s2 = V.sheet(bp, plan, mine, know({ visited: [mine], shown: [t('cart entrance'), t('central haulage chamber'), t('Grist\'s hall')] }));
  assert.deepEqual(s2.reveal.slice().sort(), [t('cart entrance'), roomOf(full, t('central haulage chamber')), roomOf(full, t('Grist\'s hall')), join(t('cart entrance'), t('central haulage chamber')), join(t('central haulage chamber'), t('Grist\'s hall'))].sort(), 'two chambers, the way in, and the two passages between what is shown');
  assert.ok(s2.reveal.indexOf(join(t('marsh drainage culvert'), t('central haulage chamber'))) < 0, 'the passage to a way in not yet shown stays hidden'); assert.ok(!holds(s2.doc, 'culvert') && !holds(s2.doc, 'Iron Cells'));
  // a place that lies inside the mine is one of its chambers: shown when the party stands in it
  const cells = id(bp, 'The Iron Cells'), s3 = V.sheet(bp, plan, mine, know({ visited: [mine, cells], shown: [t('central haulage chamber')] }));
  assert.equal(featOf(s3.doc, cells).name, 'The Iron Cells'); assert.ok(s3.reveal.indexOf(roomOf(full, cells)) >= 0 && s3.reveal.indexOf(join(t('central haulage chamber'), cells)) >= 0);
  // the story's own thing takes a spare chamber, and is seen with the passage to it once the chamber it hangs from is
  const s4 = V.sheet(bp, plan, mine, know({ visited: [mine], shown: [t('central haulage chamber'), t('Grist\'s hall'), t('cart entrance')], story: { [mine]: { things: [{ id: 'f5', label: 'a collapsed drift', bearing: 'N', mode: 'observed' }], ways: [] } } }));
  const drift = featOf(s4.doc, 'f5'); assert.ok(drift && s4.doc.keyed.spares.some(x => x.room === drift.room), 'in a spare chamber'); assert.ok(s4.reveal.indexOf(drift.room) >= 0);
  const spare = s4.doc.keyed.spares.find(x => x.room === drift.room), everything = bp.moduleMap.things.filter(x => x.place === mine).map(x => x.id).concat([id(bp, 'The Iron Cells'), id(bp, 'The Counterfeit Workshop')]);
  const all = V.sheet(bp, plan, mine, know({ visited: [mine, id(bp, 'The Iron Cells'), id(bp, 'The Counterfeit Workshop')], shown: everything, story: { [mine]: { things: [{ id: 'f5', label: 'a collapsed drift', bearing: 'N', mode: 'observed' }], ways: [] } } }));
  assert.ok(all.reveal.indexOf(spare.passage) >= 0, 'the passage to a spare chamber is seen once the chamber it hangs from is'); assert.equal(all.reveal.length, all.doc.rooms.filter(r => r.id !== all.doc.keyed.spares.find(x => x.room !== drift.room).room).length + all.doc.keyed.joins.length + 1, 'everything shown: every chamber but the empty spare, every join, and the one passage to the story\'s chamber');
  assert.equal(geometry(s4.doc), geometry(full));
  // the fog takes the list as it is
  assert.doesNotThrow(() => TnDMaps.scene.build(s2.doc, 'ink', { reveal: s2.reveal })); assert.doesNotThrow(() => TnDMaps.scene.build(s0.doc, 'ink', { reveal: s0.reveal }));
});

test('a cave with one mouth: the way in is known, its things are nameless chambers until shown; a place that is not drawn is said', () => {
  const bp = fresh(), mine = id(bp, 'The Down Below'); bp.moduleMap.things.forEach(t => { if (t.place === mine) { delete t.entrance; delete t.leads; delete t.joins; t.src = author; } });
  const plan = L.plan(bp), s = V.sheet(bp, plan, mine, know({ visited: [mine] })), full = L.draw(plan, mine);
  assert.equal(s.draws, 'cave'); assert.equal(s.doc.portals[0].name, 'to The Old Mine Road'); assert.equal(geometry(s.doc), geometry(full));
  const mouth = s.doc.rooms.find(r => r.portal === s.doc.portals[0].id); assert.deepEqual(s.reveal, [mouth.id], 'the mouth the party came in by, and nothing else');
  assert.ok(!holds(s.doc, 'haulage') && !holds(s.doc, 'Grist'));
  const one = V.sheet(bp, plan, mine, know({ visited: [mine], shown: [thing(bp, 'Grist\'s hall').id] })); assert.ok(one.reveal.indexOf(featOf(one.doc, thing(bp, 'Grist\'s hall').id).room) >= 0); assert.equal(featOf(one.doc, thing(bp, 'Grist\'s hall').id).name, 'Grist\'s hall');
  const cells = id(bp, 'The Iron Cells'); assert.deepEqual(V.sheet(bp, plan, cells, know({ visited: [cells] })), { skipped: 'a chamber of "The Down Below": drawn on that sheet' });
  assert.throws(() => V.sheet(bp, plan, 'm999', know({})), /no sheet for m999/);
});

test('one function for the author and the player: the same blueprint and the same knowledge give the same drawing, and reading writes nothing', () => {
  const bp = fresh(), before = JSON.stringify(bp), plan = L.plan(bp), planBefore = JSON.stringify(plan), c = id(bp, 'The Boundary Clearing'), k = know({ visited: [c], shown: [thing(bp, 'Mossy stones').id] }), kBefore = JSON.stringify(k);
  const strip = d => { const x = JSON.parse(JSON.stringify(d)); delete x.stats; return JSON.stringify(x); };
  assert.equal(strip(V.sheet(bp, plan, c, k).doc), strip(V.sheet(JSON.parse(before), L.plan(JSON.parse(before)), c, JSON.parse(kBefore)).doc)); assert.equal(JSON.stringify(V.region(bp, plan, k)), JSON.stringify(V.region(bp, plan, k)));
  const mine = id(bp, 'The Down Below'), keep = id(bp, 'Reedglass Keep'); V.sheet(bp, plan, mine, know({ visited: [mine] })); V.sheet(bp, plan, keep, know({ visited: [keep] })); V.heard(bp, plan, k); V.on(bp, k);
  assert.equal(JSON.stringify(bp), before, 'the blueprint is not written'); assert.equal(JSON.stringify(plan), planBefore, 'nor the plan, whatever kind of sheet was read'); assert.equal(JSON.stringify(k), kBefore, 'nor what the player knows');
});

test('the file names the map library, the game\'s sheet recipe and the map\'s own files, and nothing of a campaign; plain ASCII, ES5', () => {
  const src = read('module-map-view.js'), code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/[^\x00-\x7f]/.test(src), 'plain ASCII'); assert.ok(!/\b(const|let)\s|=>|`/.test(code), 'ES5');
  for (const word of ['worldState', 'memory', 'document', 'window', 'localStorage', 'callGM', 'atlasLive', 'showToast', 'saveAll']) assert.ok(!new RegExp('\\b' + word + '\\b').test(code), 'it names no ' + word);
  const globals = (code.match(/\b(TnDMaps|atlasSheet[A-Za-z]*|ModuleMap[A-Za-z]*)\b/g) || []).filter((x, i, a) => a.indexOf(x) === i).sort();
  assert.deepEqual(globals, ['ModuleMapView', 'TnDMaps', 'atlasSheetRecipe'], 'the only names from outside it');
});

(async function () {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #806 map view ' + name); } catch (e) { failed++; console.error('FAIL #806 map view ' + name + ': ' + e.message); if (process.env.TRACE) console.error(e.stack); }
  }
  if (only && !count && !failed) { console.error('matched 0 tests'); process.exit(1); }
  console.log(count + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
})();
