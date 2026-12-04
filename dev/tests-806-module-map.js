// dev/tests-806-module-map.js — #806 step 1: a module's map, made before play. The format, the checker and the approval
// key (module-map.js), proven on the stage 0 answer key for The Silence Between Leaves (dev/fixture-806-silence-map.json,
// the answer key of audits/module-map-stage0-2026-11-29/ in the stored format), and the proof that a blueprint carrying
// the field changes nothing in the game until the game side is built.
//   node dev/tests-806-module-map.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path'), cp = require('child_process');
const engine = require('./load-engine.js'); engine.loadEngine('game.js');
const M = require('../module-map.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
global.showToast = function () {}; global.syncUI = function () {}; global.saveAll = function () {}; global.addMsg = function () { return { remove: function () {} }; };
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const RAW = read('samples/the_silence_between_leaves.blueprint'), FIXTURE = read('dev/fixture-806-silence-map.json');
const tests = []; function test(name, fn) { tests.push([name, fn]); }
// a fresh blueprint carrying the answer key; the helpers find a row by what it names, never by a hard-coded id
function fresh() { const bp = JSON.parse(RAW); bp.moduleMap = JSON.parse(FIXTURE); return bp; }
const place = (bp, name) => bp.moduleMap.places.find(p => p.name === name);
const way = (bp, from, to) => bp.moduleMap.ways.find(w => w.from === place(bp, from).id && w.to === place(bp, to).id);
const thing = (bp, name) => bp.moduleMap.things.find(t => t.name === name);
const loc = (bp, name) => bp.locations.find(l => l.name === name);
const author = { by: 'author' };
function problem(bp, re, id) {
  const r = M.check(bp), hit = r.problems.filter(p => re.test(p.text) && (id === undefined || p.id === id));
  assert.equal(r.ok, false, 'refused: ' + re);
  assert.ok(hit.length, 'a problem matching ' + re + (id === undefined ? '' : ' on ' + id) + '; got: ' + JSON.stringify(r.problems));
  return r;
}
function warning(bp, re, id) {
  const r = M.check(bp), hit = r.warnings.filter(w => re.test(w.text) && (id === undefined || w.id === id));
  assert.ok(hit.length, 'a warning matching ' + re + (id === undefined ? '' : ' on ' + id) + '; got: ' + JSON.stringify(r.warnings));
  return r;
}
// every case starts from the accepted answer key, so a refusal is the mutation's and nothing else's
function refused(mutate, re, idOf) { const bp = fresh(), id = idOf ? idOf(bp) : undefined; mutate(bp); return problem(bp, re, id); }

test('the answer key is accepted with no problem and no warning, and reads as approved', () => {
  const bp = fresh(), r = M.check(bp);
  assert.deepEqual(r.problems, []); assert.deepEqual(r.warnings, []); assert.equal(r.ok, true);
  assert.deepEqual(r.stats, { places: 10, ways: 7, things: 16, drafted: 34, authored: 0, unset: 0 });
  assert.equal(M.state(bp).state, 'approved'); assert.equal(M.usable(bp), true);
  assert.deepEqual(bp.moduleMap.places.map(p => p.name), bp.locations.map(l => l.name), 'the fixture covers every location, in the blueprint\'s order');
});

test('a missing blueprint, a missing map, a map that is no object and a map of another format are each said in words', () => {
  assert.match(M.check(null).problems[0].text, /no blueprint/);
  const none = JSON.parse(RAW); assert.match(M.check(none).problems[0].text, /has no map/); assert.equal(M.state(none).state, 'none'); assert.equal(M.usable(none), false);
  refused(bp => { bp.moduleMap = []; }, /not an object/);
  const newer = refused(bp => { bp.moduleMap.v = 2; }, /newer Designer \(format 2\)/); assert.equal(newer.problems.length, 1, 'a newer format is not read further');
  refused(bp => { bp.moduleMap.v = '1'; }, /format number must be 1/);
  refused(bp => { delete bp.moduleMap.v; }, /format number must be 1/);
  refused(bp => { bp.moduleMap.seed = '  '; }, /needs a seed/);
  refused(bp => { bp.moduleMap.seed = 'x'.repeat(M.SEED_MAX + 1); }, /needs a seed/);
  for (const n of [0, 1.5, '34', null]) refused(bp => { bp.moduleMap.next = n; }, /counter must be a whole number/);
  refused(bp => { bp.moduleMap.approved = 5; }, /approval must be a key or nothing/);
  for (const k of ['places', 'ways', 'things']) refused(bp => { bp.moduleMap[k] = {}; }, new RegExp('map\'s ' + k + ' must be a list'));
});

test('a field the format does not know is a problem on its row, a mark on a place included', () => {
  refused(bp => { bp.moduleMap.extra = 1; }, /The map carries a field this format does not know: extra\./, () => null);
  refused(bp => { bp.moduleMap.region.climate = 'wet'; }, /does not know: climate\./, () => 'region');
  refused(bp => { place(bp, 'The Twilight Marsh').size = 3; }, /does not know: size\./, bp => place(bp, 'The Twilight Marsh').id);
  refused(bp => { place(bp, 'The Twilight Marsh').known = 'common'; }, /The place "The Twilight Marsh" carries a field this format does not know: known\./);
  refused(bp => { way(bp, 'The Boundary Clearing', 'The Ironwood Heart').length = 2; }, /does not know: length\./, bp => way(bp, 'The Boundary Clearing', 'The Ironwood Heart').id);
  refused(bp => { thing(bp, 'Mossy stones').kind = 'stone'; }, /does not know: kind\./, bp => thing(bp, 'Mossy stones').id);
  refused(bp => { thing(bp, 'Mossy stones').src.page = 4; }, /does not know: page\./, bp => thing(bp, 'Mossy stones').id);
});

test('places: a location of the blueprint, once, of a known kind, ground and form, inside a place and never itself', () => {
  refused(bp => { place(bp, 'The Waystone Arch').name = 'The Waystone Gate'; }, /is not a location of this blueprint/);
  refused(bp => { const p = place(bp, 'The Waystone Arch'); bp.moduleMap.places.push(Object.assign({}, p, { id: M.newId(bp.moduleMap) })); }, /The place "The Waystone Arch" appears twice/);
  refused(bp => { place(bp, 'The Ironwood Heart').kind = 'town'; }, /its kind must be one of country, settlement, cave, building/);
  refused(bp => { place(bp, 'The Twilight Marsh').ground = 'swamp'; }, /its ground must be one of/);
  refused(bp => { place(bp, 'The Ironwood Heart').form = 'ring'; }, /its form must be one of streets, scattered/);
  refused(bp => { place(bp, 'The Twilight Marsh').form = 'scattered'; }, /a form is for a settlement, and this is a country/);
  refused(bp => { place(bp, 'Reedglass Keep').inside = 'm999'; }, /lies inside something that is not a place/);
  refused(bp => { const p = place(bp, 'Reedglass Keep'); p.inside = p.id; }, /"Reedglass Keep" lies inside itself\./);
  refused(bp => { place(bp, 'The Twilight Marsh').inside = place(bp, 'Reedglass Keep').id; }, /lies inside itself through a chain/);
  refused(bp => { bp.locations.push({ name: 'The Waystone Arch', description: 'A second one.' }); }, /Two locations are named "The Waystone Arch"/);
  const odd = fresh(); odd.locations.push({ name: 'constructor', description: 'A place with an awkward name.' });
  assert.equal(M.check(odd).ok, true, 'a location may bear any name: no inherited key is ever read');
  refused(bp => { place(bp, 'The Waystone Arch').name = 'constructor'; }, /is not a location of this blueprint/);
});

test('ways: two places, never one to itself, each pair once in either direction, a compass point and a known mark', () => {
  refused(bp => { way(bp, 'The Boundary Clearing', 'The Ironwood Heart').to = 'm999'; }, /does not join two places/);
  refused(bp => { const w = way(bp, 'The Boundary Clearing', 'The Ironwood Heart'); w.to = w.from; }, /joins a place to itself/);
  refused(bp => { const w = way(bp, 'The Boundary Clearing', 'The Ironwood Heart'); bp.moduleMap.ways.push({ id: M.newId(bp.moduleMap), from: w.to, to: w.from, src: author }); }, /is stated twice/);
  refused(bp => { way(bp, 'The Boundary Clearing', 'The Ironwood Heart').bearing = 'west'; }, /its direction must be one of N, NE, E, SE, S, SW, W, NW/);
  refused(bp => { way(bp, 'The Boundary Clearing', 'The Ironwood Heart').known = 'always'; }, /its mark must be one of arrival, common/);
  const marked = fresh(); way(marked, 'The Boundary Clearing', 'The Ironwood Heart').known = 'arrival'; thing(marked, 'Mossy stones').known = 'common';
  assert.equal(M.check(marked).ok, true, 'the author\'s marks on a way and a thing are accepted');
});

test('things: in a place, named in 1 to 40 characters, never a character or a location, once per place, no more than a sheet holds', () => {
  refused(bp => { thing(bp, 'Mossy stones').place = 'm999'; }, /is in something that is not a place/);
  refused(bp => { thing(bp, 'Mossy stones').name = '   '; }, /needs a name of 1 to 40 characters/);
  refused(bp => { thing(bp, 'Mossy stones').name = 'x'.repeat(M.NAME_MAX + 1); }, /needs a name of 1 to 40 characters/);
  refused(bp => { const t = thing(bp, 'ivy-covered ore carts'); t.name = 'SlumberCrag'; t.src = author; }, /"SlumberCrag" in "The Old Mine Road" is a character, not a thing/);
  refused(bp => { const t = thing(bp, 'ivy-covered ore carts'); t.name = 'slumbercrag'; t.src = author; }, /is a character, not a thing/);
  refused(bp => { const t = thing(bp, 'Mossy stones'); t.name = 'Waystone Arch'; t.src = author; }, /is a location, not a thing/);
  refused(bp => { const t = thing(bp, 'living halls'); bp.moduleMap.things.push({ id: M.newId(bp.moduleMap), place: t.place, name: 'The Living Halls', src: author }); }, /appears twice/);
  const full = fresh(), heart = place(full, 'The Ironwood Heart');
  for (let i = 0; i < M.THINGS_MAX - 3; i++) full.moduleMap.things.push({ id: M.newId(full.moduleMap), place: heart.id, name: 'bower ' + i, src: author });
  assert.equal(M.check(full).ok, true, 'exactly what a sheet holds is accepted');
  full.moduleMap.things.push({ id: M.newId(full.moduleMap), place: heart.id, name: 'one more', src: author });
  problem(full, new RegExp('"The Ironwood Heart" has ' + (M.THINGS_MAX + 1) + ' things\\. A sheet holds ' + M.THINGS_MAX), heart.id);
  const near = fresh(), t = thing(near, 'ivy-covered ore carts'); t.name = 'SlumberCrag\'s rest'; t.src = author;
  warning(near, /names the character SlumberCrag\./, t.id); assert.equal(M.check(near).ok, true, 'naming a character is a warning, not a refusal');
});

test('a drafted row needs its quote in the module\'s text, character for character; an author\'s row carries none', () => {
  refused(bp => { delete thing(bp, 'Mossy stones').src; }, /has no source: the draft's quote, or the author/);
  refused(bp => { thing(bp, 'Mossy stones').src = 'draft'; }, /its source is not an object/);
  refused(bp => { thing(bp, 'Mossy stones').src.by = 'model'; }, /its source must be the draft or the author/);
  refused(bp => { delete thing(bp, 'Mossy stones').src.quote; }, /is drafted and has no quote/);
  refused(bp => { thing(bp, 'Mossy stones').src.quote = 'Mossy stones mark the Second Pact'; }, /its quote is not in the module's text: "Mossy stones mark the Second Pact"/);
  const clearing = loc(fresh(), 'The Boundary Clearing').description, long = clearing.slice(0, M.QUOTE_MAX + 1);
  assert.equal(M.norm(long).length, M.QUOTE_MAX + 1, 'the long quote is a real span of the text');
  refused(bp => { place(bp, 'The Boundary Clearing').src.quote = long; }, /its quote is longer than 200 characters/);
  const exact = fresh(); place(exact, 'The Boundary Clearing').src.quote = clearing.slice(0, M.QUOTE_MAX);
  assert.equal(M.check(exact).ok, true, 'a quote of exactly the cap is accepted');
  refused(bp => { const a = bp.locations[0].description, b = bp.locations[1].description; thing(bp, 'Mossy stones').src.quote = a.slice(-30) + ' ' + b.slice(0, 30); }, /its quote is not in the module's text/);
  const bent = fresh(), hall = thing(bent, "Grist's hall");
  hall.src.quote = hall.src.quote.replace("'", String.fromCharCode(8217)).replace(/ /g, '  \n');
  assert.equal(M.check(bent).ok, true, 'a curled apostrophe and loose white space are the same words');
  refused(bp => { thing(bp, 'Mossy stones').src = { by: 'author', quote: 'Mossy stones mark the First Pact' }; }, /is the author's and carries no quote/);
  const mine = fresh(); thing(mine, 'Mossy stones').src = { by: 'author' };
  const r = M.check(mine); assert.equal(r.ok, true); assert.deepEqual([r.stats.drafted, r.stats.authored], [33, 1]);
  refused(bp => { delete bp.moduleMap.region.src; }, /The region has no source/, () => 'region');
  const bare = fresh(); bare.moduleMap.region = { landmass: null, relief: null, moisture: null };
  assert.equal(M.check(bare).ok, true, 'a region that states nothing needs no source');
  refused(bp => { bp.moduleMap.region.relief = 'steep'; }, /region's relief must be one of low, medium, high/, () => 'region');
  refused(bp => { bp.moduleMap.region.landmass = 'peninsula'; }, /region's landmass must be one of/, () => 'region');
  const premise = fresh(), words = M.norm(premise.premise).slice(0, 60); thing(premise, 'Mossy stones').src.quote = words;
  assert.equal(M.check(premise).problems.length, 0, 'the premise is a text a quote may come from');
});

test('a drafted direction needs a word of its axis in its quote; an author\'s direction needs none', () => {
  refused(bp => { way(bp, 'The Old Mine Road', 'The Down Below').bearing = 'N'; }, /is drafted N, and its quote states no such direction/);
  refused(bp => { way(bp, 'The Boundary Clearing', 'The Old Mine Road').bearing = 'NE'; }, /is drafted NE, and its quote states no such direction/);
  refused(bp => { thing(bp, 'Mossy stones').bearing = 'E'; }, /is drafted E, and its quote states no such direction/);
  const other = fresh(); way(other, 'The Boundary Clearing', 'The Old Mine Road').bearing = 'S';
  assert.equal(M.check(other).ok, true, 'the checker cannot tell which end a direction belongs to: north and south are one axis');
  const mine = fresh(), w = way(mine, 'The Old Mine Road', 'The Down Below'); w.bearing = 'NE'; w.src = { by: 'author' };
  assert.equal(M.check(mine).ok, true, 'the author states a direction on their own word');
  const yes = [['E', 'reached westward from the clearing'], ['NE', 'north-east of the keep'], ['NE', 'lies northeast'], ['SW', 'south west of it'], ['N', 'A disused Northern branch'], ['W', 'East road'], ['S', 'on the southern hill']];
  const no = [['E', 'the beast lair'], ['E', 'at least a day'], ['N', 'east of the ford'], ['NE', 'north of the ford'], ['SE', 'the feast hall to the south']];
  yes.forEach(c => assert.equal(M.statesBearing(c[0], c[1]), true, c.join(' / ')));
  no.forEach(c => assert.equal(M.statesBearing(c[0], c[1]), false, c.join(' / ')));
});

test('a cave or a building: an entrance, where it leads and what it joins; none of it outside one', () => {
  const bp = fresh(), hub = thing(bp, 'central haulage chamber'), cells = place(bp, 'The Iron Cells'), mine = place(bp, 'The Down Below');
  assert.deepEqual(bp.moduleMap.things.filter(t => t.entrance).map(t => t.name), ['cart entrance', 'marsh drainage culvert', 'forest ventilation stair'], 'the fixture\'s mine has three entrances');
  assert.ok(hub.joins.indexOf(cells.id) >= 0 && cells.inside === mine.id, 'and its hub joins a place inside it');
  refused(b => { thing(b, 'Mossy stones').entrance = true; }, /is an entrance, and its place is not a cave or a building/);
  refused(b => { thing(b, 'cart entrance').entrance = 'yes'; }, /entrance must be true or false/);
  refused(b => { thing(b, "Grist's hall").leads = place(b, 'The Old Mine Road').id; }, /leads somewhere and is not an entrance/);
  refused(b => { thing(b, 'cart entrance').leads = 'm999'; }, /leads to something that is not a place/);
  refused(b => { thing(b, 'cart entrance').leads = place(b, 'The Down Below').id; }, /leads to its own place/);
  const led = fresh(); thing(led, 'cart entrance').leads = place(led, 'The Old Mine Road').id; assert.equal(M.check(led).ok, true, 'an entrance may say which outside place it opens onto');
  refused(b => { thing(b, 'cart entrance').joins = thing(b, 'central haulage chamber').id; }, /what it joins must be a list/);
  refused(b => { thing(b, 'living halls').joins = [thing(b, 'public court').id]; }, /joins something, and its place is not a cave or a building/);
  refused(b => { const t = thing(b, 'cart entrance'); t.joins = [t.id]; }, /joins itself/);
  refused(b => { const t = thing(b, 'cart entrance'); t.joins = [t.joins[0], t.joins[0]]; }, /joins the same thing twice/);
  refused(b => { thing(b, 'cart entrance').joins = [thing(b, 'drain').id]; }, /joins something that is neither a thing of its place nor a place inside it/);
  refused(b => { thing(b, 'cart entrance').joins = [place(b, 'The Old Mine Road').id]; }, /neither a thing of its place nor a place inside it/);
  refused(b => { thing(b, 'cart entrance').joins = [7]; }, /neither a thing of its place nor a place inside it/);
});

test('near names a thing of the same place, or a place', () => {
  const bp = fresh(); assert.equal(thing(bp, "Grist's hall").near, place(bp, 'The Counterfeit Workshop').id, 'the fixture\'s hall is beside a place');
  const same = fresh(); thing(same, 'suspended walks').near = thing(same, 'living halls').id; assert.equal(M.check(same).ok, true);
  refused(b => { const t = thing(b, 'living halls'); t.near = t.id; }, /is near itself/);
  refused(b => { thing(b, 'living halls').near = thing(b, 'drain').id; }, /is near something that is neither a thing of its place nor a place/);
  refused(b => { thing(b, 'living halls').near = 'm999'; }, /is near something that is neither a thing of its place nor a place/);
});

test('ids: m1, m2, ..., each used once, each below the counter; newId advances the counter and never repeats', () => {
  refused(bp => { thing(bp, 'Mossy stones').id = 'x1'; }, /has no valid id \(m1, m2, \.\.\.\)/);
  refused(bp => { thing(bp, 'Mossy stones').id = 'm01'; }, /has no valid id/);
  refused(bp => { delete way(bp, 'The Boundary Clearing', 'The Ironwood Heart').id; }, /has no valid id/);
  refused(bp => { thing(bp, 'Mossy stones').id = place(bp, 'The Waystone Arch').id; }, /The id m10 is used twice/);
  refused(bp => { thing(bp, 'Mossy stones').id = 'm' + bp.moduleMap.next; }, /is not below the map's counter/);
  const bp = fresh(), was = bp.moduleMap.next, a = M.newId(bp.moduleMap), b = M.newId(bp.moduleMap);
  assert.deepEqual([a, b, bp.moduleMap.next], ['m' + was, 'm' + (was + 1), was + 2]);
  assert.throws(() => M.newId({}), /no usable counter/); assert.throws(() => M.newId({ next: 0 }), /no usable counter/);
  const blank = M.empty('a seed'); assert.deepEqual(blank, { v: 1, seed: 'a seed', next: 1, places: [], ways: [], things: [] });
});

test('the warnings: what the layout cannot set, and what the author should look at; none of them refuses the map', () => {
  // the Gemini draft of stage 0: no north way, and no way from the mine road to the mine
  const cut = fresh(), road = place(cut, 'The Old Mine Road'), mine = place(cut, 'The Down Below');
  cut.moduleMap.ways = cut.moduleMap.ways.filter(w => w.to !== road.id && w.to !== mine.id);
  let r = warning(cut, /"The Old Mine Road" has no way\. It is not set before play and stays story-led\./, road.id);
  warning(cut, /"The Down Below" has no way\. It is not set before play and stays story-led\./, mine.id);
  assert.equal(r.ok, true); assert.equal(r.stats.unset, 2); assert.equal(r.warnings.length, 2, 'a place inside another is not counted: it has no spot of its own');
  const island = fresh(), road2 = place(island, 'The Old Mine Road'); island.moduleMap.ways = island.moduleMap.ways.filter(w => !(w.from === place(island, 'The Boundary Clearing').id && w.to === road2.id));
  r = warning(island, /"The Old Mine Road" has no way that leads back to the starting place\. It is not set before play/, road2.id);
  warning(island, /"The Down Below" has no way that leads back to the starting place/); assert.equal(r.stats.unset, 2);
  const formless = fresh(); delete place(formless, 'The Ironwood Heart').form; assert.equal(warning(formless, /is a settlement with no form/, place(formless, 'The Ironwood Heart').id).ok, true);
  const streets = fresh(); place(streets, 'The Ironwood Heart').form = 'streets'; assert.equal(warning(streets, /has streets\. That form is not built yet, so it stays story-led/).ok, true);
  const sealed = fresh(); sealed.moduleMap.things.forEach(t => { delete t.entrance; delete t.leads; });
  assert.equal(warning(sealed, /"The Down Below" has joined chambers and no entrance/, place(sealed, 'The Down Below').id).ok, true);
  const plain = fresh(); assert.equal(M.check(plain).warnings.filter(w => /Reedglass Keep/.test(w.text)).length, 0, 'a building with rooms and no joins needs no entrance');
  const off = fresh(), arch = place(off, 'The Waystone Arch');
  off.moduleMap.places = off.moduleMap.places.filter(p => p !== arch); off.moduleMap.ways = off.moduleMap.ways.filter(w => w.to !== arch.id);
  assert.equal(warning(off, /The location "The Waystone Arch" is not on the map/, null).ok, true);
  const across = fresh(); across.moduleMap.ways.push({ id: M.newId(across.moduleMap), from: place(across, 'Reedglass Keep').id, to: place(across, 'The Iron Cells').id, src: author });
  assert.equal(warning(across, /joins places that share no sheet\. It is not drawn/).ok, true);
  const renamed = fresh(); thing(renamed, 'living halls').name = 'great hall';
  assert.equal(warning(renamed, /"great hall" in "The Ironwood Heart": its quote does not hold its name/).ok, true);
});

test('a way into a cave that no entrance leads to is said: the map cannot show which way in the party came by', () => {
  const key = fresh(); assert.equal(M.check(key).warnings.length, 0, 'the answer key: the cart entrance leads to the Old Mine Road');
  const cart = bp => bp.moduleMap.things.find(t => t.name === 'cart entrance');
  const blind = fresh(), mine = place(blind, 'The Down Below'); delete cart(blind).leads;
  const r = warning(blind, /^No entrance of "The Down Below" leads to "The Old Mine Road"\. The map cannot show which way in a party from there comes by; on one of its ways in, set "opens onto" to that place\.$/, mine.id);
  assert.equal(r.ok, true, 'a warning, never a refusal'); assert.equal(r.warnings.length, 1, 'one warning for the one way in');
  const wrong = fresh(); cart(wrong).leads = place(wrong, 'The Twilight Marsh').id;
  assert.equal(warning(wrong, /No entrance of "The Down Below" leads to "The Old Mine Road"/).warnings.length, 1, 'an entrance that leads elsewhere does not answer for this way');
  // the way to a place that lies inside the cave is no way in
  const within = fresh(); within.moduleMap.ways.push({ id: M.newId(within.moduleMap), from: place(within, 'The Down Below').id, to: place(within, 'The Iron Cells').id, src: { by: 'author' } });
  assert.deepEqual(M.check(within).warnings, [], 'a place inside is reached by a join, not by an entrance');
  // a cave with no entrance at all has the other warning, and not this one
  const sealed = fresh(); sealed.moduleMap.things.forEach(t => { delete t.entrance; delete t.leads; });
  assert.deepEqual(M.check(sealed).warnings.map(w => w.text), ['The place "The Down Below" has joined chambers and no entrance.']);
  // a second way in from another place is asked for by name
  const two = fresh(); two.moduleMap.ways.push({ id: M.newId(two.moduleMap), from: place(two, 'The Twilight Marsh').id, to: place(two, 'The Down Below').id, src: { by: 'author' } });
  assert.deepEqual(M.check(two).warnings.map(w => w.text), ['No entrance of "The Down Below" leads to "The Twilight Marsh". The map cannot show which way in a party from there comes by; on one of its ways in, set "opens onto" to that place.']);
});

test('the starting place: a location inside another starts at its outermost place; a start off the map is said', () => {
  const inner = fresh(); inner.startingLocation = 'Reedglass Keep';
  let r = M.check(inner); assert.deepEqual(r.warnings, [], 'the keep lies in the marsh, and every place has a way back to the marsh');
  const none = fresh(); none.startingLocation = 'Nowhere';
  r = warning(none, /The starting location is not a place on the map\. "The Boundary Clearing" is set in the middle instead\./, null); assert.equal(r.ok, true);
  const blank = fresh(); blank.startingLocation = ''; warning(blank, /The starting location is not a place on the map/);
  const far = fresh(); far.startingLocation = 'The Waystone Arch';
  assert.equal(M.check(far).stats.unset, 0, 'reach is counted from wherever the module starts');
});

test('the key: field order and values that say nothing do not count; a fact, the seed and the order of rows do', () => {
  const base = fresh(), k = M.key(base.moduleMap);
  assert.match(k, /^[0-9a-f]{16}$/); assert.equal(M.stamp(base), base.moduleMap.approved, 'the fixture is approved under the stamp of its facts, its seed, the start and the region\'s name'); assert.notEqual(M.stamp(base), k, 'the stamp is not the bare key');
  const flipped = fresh(); flipped.moduleMap.things = flipped.moduleMap.things.map(t => { const o = {}; Object.keys(t).reverse().forEach(f => { o[f] = t[f]; }); return o; });
  assert.equal(M.key(flipped.moduleMap), k, 'the order of a row\'s fields');
  const padded = fresh(); padded.moduleMap.things.forEach(t => { if (!t.near) t.near = null; if (!t.joins) t.joins = []; if (!t.entrance) t.entrance = false; if (!t.bearing) t.bearing = null; t.known = null; });
  padded.moduleMap.places.forEach(p => { if (!p.inside) p.inside = null; if (!p.form) p.form = null; });
  assert.equal(M.key(padded.moduleMap), k, 'null, false and an empty list are a field that is not there');
  const counted = fresh(); counted.moduleMap.next += 5; counted.moduleMap.approved = 'something else'; assert.equal(M.key(counted.moduleMap), k, 'the counter and the approval are not facts');
  const edits = [
    bp => { way(bp, 'The Boundary Clearing', 'The Ironwood Heart').bearing = 'E'; },
    bp => { bp.moduleMap.seed += '-2'; },
    bp => { thing(bp, 'Mossy stones').src.quote = 'Mossy stones'; },
    bp => { thing(bp, 'Mossy stones').src = { by: 'author' }; },
    bp => { thing(bp, 'Mossy stones').known = 'arrival'; },
    bp => { bp.moduleMap.region.relief = 'high'; },
    bp => { bp.moduleMap.things.pop(); },
    bp => { const p = bp.moduleMap.places; const t = p[0]; p[0] = p[1]; p[1] = t; }
  ];
  const seen = new Set([k]);
  edits.forEach((edit, i) => { const bp = fresh(); edit(bp); const kk = M.key(bp.moduleMap); assert.ok(!seen.has(kk), 'edit ' + i + ' changes the key to one not seen before'); seen.add(kk); });
  assert.equal(M.key(null), ''); assert.equal(M.key([]), '');
});

test('state: none, unapproved, approved, and stale when the module\'s text changes under an approved map', () => {
  const bp = fresh(); delete bp.moduleMap.approved; assert.equal(M.state(bp).state, 'unapproved'); assert.equal(M.usable(bp), false);
  bp.moduleMap.approved = M.state(bp).key; assert.equal(M.state(bp).state, 'approved');
  const edited = fresh(); way(edited, 'The Boundary Clearing', 'The Ironwood Heart').known = 'arrival';
  assert.equal(M.state(edited).state, 'unapproved', 'any edit to a fact drops the approval');
  const stale = fresh(), clearing = loc(stale, 'The Boundary Clearing'); assert.ok(clearing.description.indexOf('Forest road west') >= 0);
  clearing.description = clearing.description.replace('Forest road west', 'A forest road leads away');
  const s = M.state(stale); assert.equal(s.state, 'stale'); assert.equal(M.usable(stale), false);
  assert.ok(s.check.problems.some(p => p.id === way(stale, 'The Boundary Clearing', 'The Ironwood Heart').id && /its quote is not in the module's text/.test(p.text)), 'the row whose words are gone is named');
  way(stale, 'The Boundary Clearing', 'The Ironwood Heart').src = { by: 'author' };
  assert.equal(M.state(stale).state, 'unapproved', 'taking the row as the author\'s clears the problem and asks for approval again');
  const warned = fresh(); delete place(warned, 'The Ironwood Heart').form; warned.moduleMap.approved = M.stamp(warned);
  assert.equal(M.state(warned).state, 'approved', 'a warning does not stand in the way of approval');
  const broken = fresh(); place(broken, 'The Ironwood Heart').kind = 'town'; broken.moduleMap.approved = M.stamp(broken);
  assert.equal(M.state(broken).state, 'stale', 'a key that matches a map with a problem is not approved');
});

test('the approval covers where the module starts and the name on the region: change either and it must be given again', () => {
  // review 2026-11-29, finding 7: the layout sets the starting place in the middle and titles the sheet, so both move the drawing
  const base = fresh(); assert.equal(M.state(base).state, 'approved');
  const moved = fresh(); moved.startingLocation = 'The Waystone Arch'; assert.equal(M.state(moved).state, 'unapproved', 'another starting place is another drawing');
  const titled = fresh(); titled.startingRegion = 'The Far Marches'; assert.equal(M.state(titled).state, 'unapproved', 'another name on the region\'s sheet too');
  const spaced = fresh(); spaced.startingLocation = '  The  Boundary Clearing '; assert.equal(M.stamp(spaced), M.stamp(base), 'loose white space is not a change');
  const untitled = fresh(); untitled.startingRegion = ''; const named = fresh(); named.startingRegion = ''; named.name = 'Another Name';
  assert.notEqual(M.stamp(untitled), M.stamp(named), 'with no region named the sheet bears the module\'s name, so that name counts');
  const other = fresh(); other.premise += ' More.'; other.npcs.push({ name: 'A newcomer' }); assert.equal(M.state(other).state, 'approved', 'nothing else in the blueprint touches the approval');
  assert.equal(M.stamp({}), ''); assert.equal(M.stamp(null), '');
});

test('the map library\'s limits are the checker\'s: a place\'s name, a chamber\'s name, the chambers of one cave', () => {
  // review 2026-11-29, findings 23 and 25: the checker accepted what the library then refused to draw
  const long = n => 'The ' + 'x'.repeat(n - 4), rename = (bp, from, to) => { place(bp, from).name = to; loc(bp, from).name = to; };
  refused(bp => { rename(bp, 'The Waystone Arch', long(M.PLACE_MAX + 1)); }, /a place's name holds 80 characters on the map, and this one has 81/);
  const edge = fresh(); rename(edge, 'The Waystone Arch', long(M.PLACE_MAX)); assert.equal(M.check(edge).ok, true, 'exactly the limit is accepted');
  refused(bp => { rename(bp, 'The Iron Cells', long(M.NAME_MAX + 1)); }, /lies inside a cave or a building, where a name holds 40 characters; this one has 41/);
  const outside = fresh(); rename(outside, 'Reedglass Keep', long(M.NAME_MAX + 1)); assert.equal(M.check(outside).ok, true, 'a place inside open country is not a chamber');
  const crowd = fresh(), mine = place(crowd, 'The Down Below');
  for (let i = 0; i < M.CHAMBERS_MAX - 7; i++) { crowd.locations.push({ name: 'Gallery ' + i, description: 'A dug gallery.' }); crowd.moduleMap.places.push({ id: M.newId(crowd.moduleMap), name: 'Gallery ' + i, kind: 'cave', inside: mine.id, src: author }); }
  assert.equal(M.check(crowd).ok, true, 'five things and nineteen places inside: twenty-four chambers fit');
  crowd.locations.push({ name: 'One more', description: 'A gallery.' }); crowd.moduleMap.places.push({ id: M.newId(crowd.moduleMap), name: 'One more', kind: 'cave', inside: mine.id, src: author });
  problem(crowd, /"The Down Below" has 25 things and places inside it\. A cave or a building holds 24\./, mine.id);
});

test('a read writes nothing, and the lists cannot be changed from outside', () => {
  const bp = fresh(), before = JSON.stringify(bp);
  M.check(bp); M.key(bp.moduleMap); M.state(bp); M.usable(bp); M.source(bp);
  assert.equal(JSON.stringify(bp), before);
  for (const k of ['KINDS', 'GROUNDS', 'FORMS', 'BEARINGS', 'KNOWN', 'LANDMASS', 'LEVELS', 'SITE_KINDS']) { assert.ok(Object.isFrozen(M[k]), k); assert.throws(() => { M[k].push('x'); }); }
  assert.deepEqual([M.V, M.NAME_MAX, M.QUOTE_MAX, M.THINGS_MAX], [1, 40, 200, 8]);
});

test('a reference is the id of a row, as text: a list, a number or an object is a problem, never a throw and never an alias', () => {
  // review 2026-11-29, finding 22: ["m1"] read as "m1" through a property lookup, and {toString:1} made the checker throw
  const clearing = fresh().moduleMap.places[0].id, hostile = { toString: 1 };
  refused(bp => { way(bp, 'The Boundary Clearing', 'The Ironwood Heart').to = [bp.moduleMap.places[1].id]; }, /does not join two places/);
  refused(bp => { bp.moduleMap.ways[0].from = hostile; }, /does not join two places/);
  refused(bp => { place(bp, 'Reedglass Keep').inside = [place(bp, 'The Twilight Marsh').id]; }, /lies inside something that is not a place/);
  refused(bp => { place(bp, 'Reedglass Keep').inside = hostile; }, /lies inside something that is not a place/);
  refused(bp => { thing(bp, 'Mossy stones').place = [clearing]; }, /is in something that is not a place/);
  refused(bp => { thing(bp, 'Mossy stones').place = hostile; }, /is in something that is not a place/);
  refused(bp => { thing(bp, 'Mossy stones').near = [clearing]; }, /is near something that is neither a thing of its place nor a place/);
  refused(bp => { thing(bp, 'Mossy stones').near = hostile; }, /is near something/);
  refused(bp => { const t = thing(bp, 'cart entrance'); t.leads = [place(bp, 'The Old Mine Road').id]; }, /leads to something that is not a place/);
  refused(bp => { thing(bp, 'cart entrance').leads = 7; }, /leads to something that is not a place/);
  refused(bp => { thing(bp, 'cart entrance').joins = [hostile]; }, /neither a thing of its place nor a place inside it/);
  const b = fresh(); b.moduleMap.places.push(null); b.moduleMap.things.push(7); b.moduleMap.ways.push('m1');
  assert.equal(M.check(b).ok, false, 'a row that is no object is a problem, not a crash'); assert.equal(M.usable(b), false); assert.equal(typeof M.key(b.moduleMap), 'string');
});

test('portable: the file names nothing of the game or the page, is plain ASCII and ES5, and loads in Node', () => {
  const src = read('module-map.js');
  const named = src.match(/\b(worldState|memory|sessionLog|document|window|localStorage|callGM|TnDMaps|showToast|atlas[A-Z]\w*|normalizeBlueprint)\b/g);
  assert.equal(named, null, 'no game or page name');
  assert.ok(!/[^\x09\x0a\x0d\x20-\x7e]/.test(src), 'plain ASCII');
  assert.deepEqual(require('./check-es5.js').scanEs5(src), [], 'ES5');
  assert.ok(src.indexOf('if(typeof module!=="undefined"&&module.exports)module.exports=ModuleMap;') >= 0);
  assert.equal(typeof M.check, 'function');
});

// THE READERS of the blueprint's map field. A new reader is an entry here, added on purpose: the game reading the map
// is the drift surface (a prompt block, a store, the reveal) and takes its review first (CLAUDE.md, the drift decree).
const READERS = ['module-map.js', 'module-map-draft.js', 'module-map-layout.js', 'designer-map.js', 'module-map-view.js', 'module-map-play.js', 'designer-map-ops.js'/* #826: the operations the Designer's AI assistant may make on the map */];
test('only the listed files name the field: nothing of the game or the Designer reads a module\'s map yet', () => {
  const tracked = cp.execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(f => /^[^/]+\.(js|html)$/.test(f));
  assert.ok(tracked.indexOf('game.js') >= 0 && tracked.indexOf('blueprint-designer.html') >= 0 && tracked.length > 100, 'the scan sees the game and the Designer');
  const readers = tracked.filter(f => fs.existsSync(path.join(ROOT, f)) && /\bmoduleMap\b/.test(read(f)));
  assert.deepEqual(readers.sort(), READERS.slice().sort());
});

test('no effect on the game: the field survives normalizing byte for byte, counts as content, and changes no world, memory or prompt', () => {
  function run(withMap, opts) {
    engine.makeTestWorld();
    let bp = JSON.parse(RAW); if (withMap) bp.moduleMap = JSON.parse(FIXTURE);
    const verdict = validateBlueprint(bp); bp = normalizeBlueprint(bp, opts);
    applyBlueprint(bp);
    return { verdict: verdict, bp: bp, world: JSON.stringify(worldState), memory: JSON.stringify(memory), prompt: JSON.stringify(buildSysPrompt()), key: BlueprintEdition.key(bp) };
  }
  const a = run(false), again = run(false), b = run(true), kept = run(true, { preserveProse: true });
  assert.ok(a.prompt.length > 1000 && a.world.length > 1000, 'the comparison is over a real world and prompt');
  assert.equal(again.world, a.world); assert.equal(again.memory, a.memory); assert.equal(again.prompt, a.prompt, 'the control: two runs without a map are identical');
  assert.equal(b.verdict, a.verdict, 'validation says the same with a map as without'); assert.ok(!a.verdict, 'and accepts the blueprint');
  assert.equal(JSON.stringify(b.bp.moduleMap, null, 1) + '\n', FIXTURE, 'normalizing keeps the map byte for byte');
  assert.equal(JSON.stringify(kept.bp.moduleMap, null, 1) + '\n', FIXTURE, 'and so does the Designer\'s normalizing, which keeps prose whole');
  assert.equal(b.world, a.world, 'the same world'); assert.equal(b.memory, a.memory, 'the same memory'); assert.equal(b.prompt, a.prompt, 'the same prompt, both halves');
  assert.notEqual(b.key, a.key, 'a map is content: adding one advances the edition');
  const absent = JSON.parse(RAW); assert.ok(!('moduleMap' in normalizeBlueprint(absent)), 'absent stays absent: no blueprint grows the field');
  assert.equal(M.state(b.bp).state, 'approved', 'and the map the game was handed is still the approved one');
});

(async function () {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #806 module map ' + name); } catch (e) { failed++; console.error('FAIL #806 module map ' + name + ': ' + e.message); }
  }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})();
