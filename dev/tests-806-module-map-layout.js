// dev/tests-806-module-map-layout.js — #806 step 3: THE LAYOUT of a module's map (module-map-layout.js). The facts and
// the seed in, what the library draws out: where each place is set on the region, what each sheet holds, what is left
// story-led. Proven on the stage 0 answer key for The Silence Between Leaves (dev/fixture-806-silence-map.json).
//   node dev/tests-806-module-map-layout.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const log = console.log; console.log = function () {}; console.warn = function () {};
const engine = require('./load-engine.js'); engine.loadEngine('game.js'); console.log = log;
const M = require('../module-map.js'), L = require('../module-map-layout.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const RAW = read('samples/the_silence_between_leaves.blueprint'), FIXTURE = read('dev/fixture-806-silence-map.json');
const tests = []; function test(name, fn) { tests.push([name, fn]); }
function fresh() { const bp = JSON.parse(RAW); bp.moduleMap = JSON.parse(FIXTURE); return bp; }
const place = (bp, name) => bp.moduleMap.places.find(p => p.name === name), id = (bp, name) => place(bp, name).id;
const thing = (bp, name) => bp.moduleMap.things.find(t => t.name === name);
const author = { by: 'author' };
const feat = (sheet, name) => sheet.features.find(f => f.name === name);
// the stage 0 Gemini draft's shape: no north way, none from the mine road to the mine
function cutOff(bp) { const road = id(bp, 'The Old Mine Road'), mine = id(bp, 'The Down Below'); bp.moduleMap.ways = bp.moduleMap.ways.filter(w => w.to !== road && w.to !== mine); return bp; }

test('the region: the start in the middle, each stated direction where the text has it, a way with none set beside', () => {
  const bp = fresh(), plan = L.plan(bp), s = plan.region.spots, at = n => s[id(bp, n)].at;
  assert.equal(plan.ok, true); assert.equal(plan.start, id(bp, 'The Boundary Clearing'));
  assert.deepEqual(plan.region.order.map(x => bp.moduleMap.places.find(p => p.id === x).name), ['The Boundary Clearing', 'The Ironwood Heart', 'The Twilight Marsh', 'The Old Mine Road', 'The Down Below', 'The Waystone Arch'], 'the six places of the world, the start first');
  const c = at('The Boundary Clearing'); assert.ok(Math.abs(c[0] - 800) < 40 && Math.abs(c[1] - 550) < 40, 'the start is in the middle of the 1600 by 1100 sheet: ' + c);
  assert.ok(at('The Ironwood Heart')[0] < c[0] - 50, 'west'); assert.ok(at('The Twilight Marsh')[0] > c[0] + 50, 'east');
  assert.ok(at('The Old Mine Road')[1] < c[1] - 50, 'north is up the sheet'); assert.ok(at('The Waystone Arch')[1] > c[1] + 50, 'south');
  for (const n of ['The Ironwood Heart', 'The Twilight Marsh', 'The Old Mine Road', 'The Waystone Arch']) assert.equal(s[id(bp, n)].bearingKept, true, n + ': the library kept the stated direction');
  const mine = s[id(bp, 'The Down Below')]; assert.deepEqual([mine.from, mine.bearing, mine.why], [id(bp, 'The Old Mine Road'), null, 'a way with no stated direction: set beside']);
  assert.deepEqual(plan.region.unset, []); assert.deepEqual(plan.notes, []);
  const story = plan.region.params.story;
  assert.deepEqual(story.places.map(p => [p.id, p.name]), plan.region.order.map(x => [x, bp.moduleMap.places.find(p => p.id === x).name]), 'the region\'s places carry the map\'s ids');
  assert.deepEqual(story.links.map(l => l.sure), [true, true, true, true, false], 'a stated direction is a sure way, an unstated one a dotted way');
  assert.ok(story.links.every(l => bp.moduleMap.ways.some(w => w.id === l.id)), 'a link carries its way\'s id');
  assert.deepEqual([plan.region.params.seed, plan.region.params.width, plan.region.params.height, plan.region.params.title], ['silence-between-leaves/region', 1600, 1100, bp.startingRegion]);
  assert.deepEqual([plan.region.params.landmass, plan.region.params.relief, plan.region.params.moisture], ['inland', 0.3, 0.7], 'the region\'s own facts shape the ground');
  assert.equal(story.places.find(p => p.name === 'The Twilight Marsh').ground, 'marsh'); assert.ok(!('ground' in story.places.find(p => p.name === 'The Down Below')), 'a place with no ground asks for none');
});

test('a place of the world with no way back to the start is not set: no spot, no sheet, and it is said', () => {
  const bp = cutOff(fresh()), plan = L.plan(bp), road = id(bp, 'The Old Mine Road'), mine = id(bp, 'The Down Below');
  assert.equal(plan.ok, true); assert.deepEqual(plan.region.unset, [road, mine]);
  assert.ok(!(road in plan.region.spots) && !(mine in plan.region.spots)); assert.ok(plan.region.params.story.places.every(p => p.id !== road && p.id !== mine), 'neither is on the region');
  for (const n of ['The Old Mine Road', 'The Down Below', 'The Iron Cells', 'The Counterfeit Workshop']) assert.match(plan.sheets[id(bp, n)].skipped, /no way back to the starting place: story-led/, n + ' has no sheet, and what lies inside it has none');
  assert.equal(plan.notes.length, 2); assert.match(plan.notes[0], /"The Old Mine Road" has no way back to the starting place\. It is not set before play and stays story-led\./);
  assert.deepEqual(plan.sheets[plan.start].exits.map(e => e.bearing).sort(), ['E', 'S', 'W'], 'and the start has no way drawn to a place that is not set');
  const far = fresh(); far.startingLocation = 'Reedglass Keep';
  assert.equal(L.plan(far).start, id(far, 'The Twilight Marsh'), 'a start that lies inside another place starts at its outermost place');
});

test('a sheet: its ground, a way at the edge for each way, each thing toward a direction, the places inside it as marks', () => {
  const bp = fresh(), plan = L.plan(bp), sh = n => plan.sheets[id(bp, n)];
  const c = sh('The Boundary Clearing');
  assert.deepEqual([c.generator, c.ground, c.groundFrom], ['wild', 'heath', 'the map']);
  assert.deepEqual(c.exits.map(e => [e.to, e.bearing]), [['The Ironwood Heart', 'W'], ['The Twilight Marsh', 'E'], ['The Old Mine Road', 'N'], ['The Waystone Arch', 'S']], 'four ways, each from the start\'s side');
  assert.deepEqual(sh('The Ironwood Heart').exits.map(e => [e.to, e.bearing]), [['The Boundary Clearing', 'E']], 'the same way read from its other end');
  assert.deepEqual(c.features.map(f => f.id), [thing(bp, 'Mossy stones').id], 'a thing keeps its id on the sheet');
  const marsh = sh('The Twilight Marsh');
  assert.deepEqual(marsh.features.map(f => f.name), ['reed villages', 'raised causeways', 'Reedglass Keep', 'The Willow Mother\'s Bower'], 'its things, then the places that lie in it');
  assert.equal(feat(marsh, 'Reedglass Keep').id, id(bp, 'Reedglass Keep'), 'a place inside is a mark under the place\'s own id');
  const keep = sh('Reedglass Keep'); assert.equal(keep.generator, 'interior'); assert.deepEqual(keep.exits.map(e => [e.to, e.bearing]), [['The Twilight Marsh', null]], 'a place inside open country has a sheet of its own and the way back out');
  assert.equal(sh('The Willow Mother\'s Bower').ground, 'marsh');
  for (const n of ['The Iron Cells', 'The Counterfeit Workshop']) assert.equal(sh(n).skipped, 'a chamber of "The Down Below": drawn on that sheet', n);
  const mine = sh('The Down Below'); assert.ok(feat(mine, 'The Iron Cells') && feat(mine, 'The Counterfeit Workshop'), 'a place inside a cave is a chamber of its parent');
  assert.equal(sh('The Old Mine Road').groundFrom, 'the region where it stands', 'a place with no ground takes the region\'s');
  assert.ok(M.GROUNDS.indexOf(sh('The Old Mine Road').ground) >= 0);
  assert.equal(c.params.title, 'The Boundary Clearing'); assert.notEqual(JSON.stringify(c.params.seed || c.params), JSON.stringify(marsh.params.seed || marsh.params), 'each sheet is its own drawing');
  const streets = fresh(); place(streets, 'The Ironwood Heart').form = 'streets';
  assert.match(L.plan(streets).sheets[id(streets, 'The Ironwood Heart')].skipped, /streets: that form is not built yet/);
  const named = fresh(); delete place(named, 'The Twilight Marsh').ground; place(named, 'The Twilight Marsh').src = author;
  assert.deepEqual([L.plan(named).sheets[id(named, 'The Twilight Marsh')].ground, L.plan(named).sheets[id(named, 'The Twilight Marsh')].groundFrom], ['marsh', 'its name'], 'a name that says its ground is believed');
});

test('a direction: stated is kept; unstated takes the least crowded one, beside its near thing; every thing has a place', () => {
  const bp = fresh(), heart = L.plan(bp).sheets[id(bp, 'The Ironwood Heart')];
  assert.deepEqual(heart.features.map(f => f.bearing), ['NE', 'SW', 'NW'], 'free directions first, in the layout\'s order, never the way\'s own');
  assert.deepEqual(heart.byLayout.map(b => [b.name, b.how]), [['living halls', 'the layout'], ['suspended walks', 'the layout'], ['public court', 'the layout']], 'what the layout chose is listed as its choice');
  const stated = fresh(); thing(stated, 'suspended walks').bearing = 'S'; thing(stated, 'suspended walks').src = author;
  const hs = L.plan(stated).sheets[id(stated, 'The Ironwood Heart')];
  assert.equal(feat(hs, 'suspended walks').bearing, 'S'); assert.ok(hs.byLayout.every(b => b.name !== 'suspended walks'), 'a stated direction is not the layout\'s choice');
  const near = fresh(); thing(near, 'public court').near = thing(near, 'living halls').id; thing(near, 'public court').src = author;
  const hn = L.plan(near).sheets[id(near, 'The Ironwood Heart')];
  assert.equal(feat(hn, 'living halls').bearing, 'NE'); assert.equal(feat(hn, 'public court').bearing, 'N', 'beside: the neighbouring direction with the most room (E is the way\'s)');
  assert.match(hn.byLayout.find(b => b.name === 'public court').how, /^the layout, beside living halls$/);
  const inner = fresh(); inner.moduleMap.ways.find(w => w.to === id(inner, 'Reedglass Keep')).bearing = 'N'; inner.moduleMap.ways.find(w => w.to === id(inner, 'Reedglass Keep')).src = author;
  const pi = L.plan(inner); assert.equal(feat(pi.sheets[id(inner, 'The Twilight Marsh')], 'Reedglass Keep').bearing, 'N', 'a way from a place to a place inside it says where the inner place lies');
  assert.deepEqual(pi.sheets[id(inner, 'Reedglass Keep')].exits.map(e => e.bearing), ['S'], 'and the way back out of it leads the other way');
  const crowd = fresh(), cl = id(crowd, 'The Boundary Clearing');
  for (let i = 0; i < M.THINGS_MAX - 1; i++) crowd.moduleMap.things.push({ id: M.newId(crowd.moduleMap), place: cl, name: 'marker ' + i, src: author });
  const cs = L.plan(crowd).sheets[cl], per = {}; cs.features.forEach(f => { per[f.bearing] = (per[f.bearing] || 0) + 1; });
  assert.equal(cs.features.length, M.THINGS_MAX); assert.ok(cs.features.every(f => M.BEARINGS.indexOf(f.bearing) >= 0), 'a full sheet of four ways and eight things: every thing has a direction');
  assert.deepEqual(cs.features.slice(0, 4).map(f => f.bearing).sort(), ['NE', 'NW', 'SE', 'SW'], 'the four free directions go first'); assert.ok(Math.max.apply(null, Object.keys(per).map(k => per[k])) <= 2, 'and no direction holds more than two');
  assert.deepEqual(L.listed(L.draw(L.plan(crowd), cl)), [], 'the library finds room for all eight');
});

test('the same facts and seed give the same plan; the seed is the drawing; laying out writes nothing', () => {
  const bp = fresh(), before = JSON.stringify(bp), a = L.plan(bp), b = L.plan(fresh());
  assert.equal(JSON.stringify(bp), before, 'the blueprint is not touched'); assert.equal(JSON.stringify(a), JSON.stringify(b), 'two runs agree to the byte');
  const other = fresh(); other.moduleMap.seed = 'another-ground'; const o = L.plan(other);
  assert.equal(o.region.params.seed, 'another-ground/region'); assert.notEqual(JSON.stringify(o.region.spots), JSON.stringify(a.region.spots), 'another seed is another ground, so the places land elsewhere');
  assert.notEqual(JSON.stringify(o.sheets[o.start].params), JSON.stringify(a.sheets[a.start].params), 'and every sheet is drawn anew');
  assert.deepEqual(Object.keys(o.sheets), Object.keys(a.sheets), 'the same places either way');
  const renamed = fresh(); const cl = place(renamed, 'The Boundary Clearing'); renamed.locations[0].name = cl.name = 'The Border Glade'; renamed.startingLocation = 'The Border Glade';
  assert.equal(JSON.stringify(L.plan(renamed).region.spots), JSON.stringify(a.region.spots), 'a renamed place stays where it was: the drawing follows ids and the seed, not names');
});

test('a map with a problem, no map, and a place the library refuses are each said; nothing is guessed', () => {
  const none = JSON.parse(RAW); assert.deepEqual([L.plan(none).ok, L.plan(none).why], [false, 'This blueprint has no map.']);
  const bad = fresh(); place(bad, 'The Ironwood Heart').kind = 'town'; const r = L.plan(bad);
  assert.equal(r.ok, false); assert.match(r.why, /The map has problems/); assert.ok(r.problems.some(p => /its kind must be one of/.test(p.text)));
  const unapproved = fresh(); delete unapproved.moduleMap.approved; assert.equal(L.plan(unapproved).ok, true, 'an unapproved map with no problem is laid out, so the author can look before approving');
  const plan = L.plan(fresh()), bp = fresh();
  assert.throws(() => L.draw(plan, id(bp, 'The Iron Cells')), /This place is not drawn before play: a chamber of "The Down Below"/);
  assert.throws(() => L.draw(plan, 'm999'), /The plan has no sheet for m999/); assert.throws(() => L.draw({ ok: false }, 'region'), /There is no plan to draw/);
});

test('the drawings: the region carries each place at its spot under its id; each sheet draws, in the library\'s own format', () => {
  const bp = fresh(), plan = L.plan(bp), region = L.draw(plan, 'region');
  assert.equal(region.generator.name, 'region'); assert.equal(region.title.name, bp.startingRegion);
  plan.region.order.forEach(pid => { const p = region.places.find(x => x.id === pid); assert.ok(p, 'on the region: ' + pid); assert.deepEqual([p.x, p.y], plan.region.spots[pid].at); });
  assert.equal(region.places.length, plan.region.order.length, 'and nothing the map does not name');
  const drawn = {};
  Object.keys(plan.sheets).forEach(pid => { if (!plan.sheets[pid].skipped) drawn[bp.moduleMap.places.find(p => p.id === pid).name] = L.draw(plan, pid).generator.name; });
  assert.deepEqual(drawn, { 'The Boundary Clearing': 'wild', 'The Ironwood Heart': 'wild', 'The Twilight Marsh': 'wild', 'Reedglass Keep': 'interior', 'The Willow Mother\'s Bower': 'wild', 'The Old Mine Road': 'wild', 'The Down Below': 'dungeon', 'The Waystone Arch': 'wild' });
  const drawing = doc => { const d = JSON.parse(JSON.stringify(doc)); delete d.stats; return JSON.stringify(d); };/* the library times its own stages; a timing is not the drawing */
  assert.equal(drawing(L.draw(plan, plan.start)), drawing(L.draw(L.plan(fresh()), plan.start)), 'the same plan draws the same sheet to the byte');
  assert.equal(drawing(L.draw(plan, 'region')), drawing(region), 'and the same region');
});

test('the file names the map library, the game\'s sheet recipe and ModuleMap, and nothing of a campaign; plain ASCII, ES5', () => {
  const src = read('module-map-layout.js');
  assert.equal(src.match(/\b(worldState|memory|sessionLog|document|window|localStorage|callGM|showToast|normalizeBlueprint)\b/g), null);
  assert.deepEqual(Array.from(new Set(src.match(/\batlas[A-Z]\w*\b/g))).sort(), ['atlasSheetNameKind', 'atlasSheetRecipe'], 'two functions of the game, by name');
  assert.ok(!/[^\x09\x0a\x0d\x20-\x7e]/.test(src), 'plain ASCII'); assert.deepEqual(require('./check-es5.js').scanEs5(src), []);
  assert.ok(!/moduleMap\.approved|\.approved\s*=|known\s*=/.test(src), 'the layout approves nothing and marks nothing');
});

(async function () {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #806 map layout ' + name); } catch (e) { failed++; console.error('FAIL #806 map layout ' + name + ': ' + e.message); }
  }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})();
