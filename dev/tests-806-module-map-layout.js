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
  assert.deepEqual(plan.region.unset, []);
  assert.deepEqual(plan.notes, ['"drain" is in "The Iron Cells", a chamber of "The Down Below". A chamber\'s own things are not drawn.', '"iron ward anchors" is in "The Iron Cells", a chamber of "The Down Below". A chamber\'s own things are not drawn.'], 'the only things the answer key\'s map cannot draw are said (review finding 10)');
  const story = plan.region.params.story;
  assert.deepEqual(story.places.map(p => [p.id, p.name]), plan.region.order.map(x => [x, bp.moduleMap.places.find(p => p.id === x).name]), 'the region\'s places carry the map\'s ids');
  assert.deepEqual(story.links.map(l => l.sure), [true, true, true, true, true], 'a way between two places that are set is drawn as a way, its direction stated or the map\'s own (#824)');
  assert.ok(story.links.every(l => bp.moduleMap.ways.some(w => w.id === l.id)), 'a link carries its way\'s id');
  assert.deepEqual([plan.region.params.seed, plan.region.params.width, plan.region.params.height, plan.region.params.title], ['silence-between-leaves/region', 1600, 1100, bp.startingRegion]);
  assert.deepEqual([plan.region.params.landmass, plan.region.params.relief, plan.region.params.moisture], ['inland', 0.3, 0.7], 'the region\'s own facts shape the ground');
  assert.equal(story.places.find(p => p.name === 'The Twilight Marsh').ground, 'marsh'); assert.ok(!('ground' in story.places.find(p => p.name === 'The Down Below')), 'a place with no ground asks for none');
  const rev = fresh(), west = rev.moduleMap.ways.find(w => w.bearing === 'W'); west.from = id(rev, 'The Ironwood Heart'); west.to = id(rev, 'The Boundary Clearing'); west.bearing = 'E'; west.src = author;
  const rp = L.plan(rev); assert.ok(rp.region.spots[id(rev, 'The Ironwood Heart')].at[0] < rp.region.spots[rp.start].at[0] - 50, 'a way written from its far end ("east from the Heart to the Clearing") still sets the Heart west');
});

test('a place of the world with no way back to the start is not set: no spot, no sheet, and it is said', () => {
  const bp = cutOff(fresh()), plan = L.plan(bp), road = id(bp, 'The Old Mine Road'), mine = id(bp, 'The Down Below');
  assert.equal(plan.ok, true); assert.deepEqual(plan.region.unset, [road, mine]);
  assert.ok(!(road in plan.region.spots) && !(mine in plan.region.spots)); assert.ok(plan.region.params.story.places.every(p => p.id !== road && p.id !== mine), 'neither is on the region');
  for (const n of ['The Old Mine Road', 'The Down Below', 'The Iron Cells', 'The Counterfeit Workshop']) assert.match(plan.sheets[id(bp, n)].skipped, /no way back to the starting place: story-led/, n + ' has no sheet, and what lies inside it has none');
  assert.equal(plan.notes.length, 2); assert.match(plan.notes[0], /"The Old Mine Road" has no way back to the starting place\. It is not set before play and stays story-led\./);
  assert.deepEqual(plan.sheets[plan.start].exits.map(e => e.bearing).sort(), ['E', 'S', 'W'], 'and the start has no way drawn to a place that is not set');
  const side = cutOff(fresh()); side.moduleMap.ways.push({ id: M.newId(side.moduleMap), from: id(side, 'Reedglass Keep'), to: id(side, 'The Old Mine Road'), src: author });
  assert.deepEqual(L.plan(side).sheets[id(side, 'Reedglass Keep')].exits.map(e => e.to), ['The Twilight Marsh'], 'a way from a place inside another to a place that is not set is not drawn either');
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
  assert.deepEqual(marsh.exits.map(e => [e.to, e.bearing]), [['The Boundary Clearing', 'W']], 'and is not led to: the way to a place inside is not an exit at the edge');
  const keep = sh('Reedglass Keep'); assert.equal(keep.generator, 'interior'); assert.deepEqual(keep.exits.map(e => e.to), ['The Twilight Marsh'], 'a place inside open country has a sheet of its own and the way back out');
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
  const rn = L.plan(renamed); assert.equal(JSON.stringify(rn.region.spots), JSON.stringify(a.region.spots), 'a renamed place stays where it was: the drawing follows ids and the seed, not names');
  assert.equal(rn.sheets[rn.start].params.seed, a.sheets[a.start].params.seed, 'and its sheet is the same drawing under the new name'); assert.equal(rn.sheets[rn.start].params.title, 'The Border Glade');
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
  assert.deepEqual(Array.from(new Set(src.match(/\batlas[A-Z]\w*\b/g))).sort(), ['atlasSheetMarkKind', 'atlasSheetNameKind', 'atlasSheetRecipe'], 'three functions of the game, by name (#809 added the mark a name says)');
  assert.ok(!/[^\x09\x0a\x0d\x20-\x7e]/.test(src), 'plain ASCII'); assert.deepEqual(require('./check-es5.js').scanEs5(src), []);
  assert.ok(!/moduleMap\.approved|\.approved\s*=|known\s*=/.test(src), 'the layout approves nothing and marks nothing');
});

test('a mine whose things are joined is the keyed cave: its entrances, its chambers, each join as one passage, the hub in the middle', () => {
  const bp = fresh(), plan = L.plan(bp), mine = id(bp, 'The Down Below'), sh = plan.sheets[mine], k = sh.params.site.keyed, tid = n => thing(bp, n).id;
  assert.equal(sh.keyed, true); assert.deepEqual([sh.generator, sh.params.seed, sh.params.width, sh.params.height, sh.params.title], ['dungeon', 'silence-between-leaves/' + mine + '/sheet', 700, 700, 'The Down Below']);
  assert.deepEqual(k.entrances, [{ id: tid('cart entrance'), name: 'cart entrance' }, { id: tid('marsh drainage culvert'), name: 'marsh drainage culvert' }, { id: tid('forest ventilation stair'), name: 'forest ventilation stair' }]);
  assert.deepEqual(k.chambers.map(c => c.name), ['central haulage chamber', 'Grist\'s hall', 'The Iron Cells', 'The Counterfeit Workshop'], 'its own things, then the places that lie inside it, under their own ids');
  assert.deepEqual(k.chambers.slice(2).map(c => c.id), [id(bp, 'The Iron Cells'), id(bp, 'The Counterfeit Workshop')]);
  const hub = tid('central haulage chamber');
  assert.deepEqual(k.joins, [[tid('cart entrance'), hub], [tid('marsh drainage culvert'), hub], [tid('forest ventilation stair'), hub], [hub, id(bp, 'The Iron Cells')], [hub, id(bp, 'The Counterfeit Workshop')], [hub, tid('Grist\'s hall')]], 'each stated join, once');
  assert.deepEqual(k.beside, [[tid('Grist\'s hall'), id(bp, 'The Counterfeit Workshop')]], 'beside is the map\'s near'); assert.equal(k.spare, 2, 'two nameless chambers of headroom');
  assert.ok(!('portals' in sh.params.site) && !('heading' in sh.params.site) && !('story' in sh.params.site), 'nothing of the one-mouth cave is passed with it');
  const doc = L.draw(plan, mine);
  assert.equal(doc.keyed.hub, hub, 'the chamber with the most joins is the hub'); assert.deepEqual(doc.story.at, [350, 350], 'at the middle of the sheet');
  assert.deepEqual(doc.keyed.joins.map(j => [j.a, j.b]), k.joins); assert.ok(doc.keyed.joins.every(j => typeof j.passage === 'string' && j.passage), 'every join is one passage of the drawing');
  assert.deepEqual(doc.portals.map(p => p.id).sort(), k.entrances.map(e => e.id).sort(), 'each entrance is a way in under the map\'s own id');
  assert.equal(doc.keyed.beside[0].kept, true, 'the workshop is beside the hall'); assert.equal(doc.keyed.spares.length, 2); assert.deepEqual(L.listed(doc), []);
  assert.deepEqual(doc.features.map(f => f.id).sort(), k.chambers.map(c => c.id).sort(), 'every chamber is drawn under its id');
  const both = fresh(); thing(both, 'Grist\'s hall').joins = [hub]; thing(both, 'Grist\'s hall').src = author;
  assert.deepEqual(L.plan(both).sheets[mine].params.site.keyed.joins, k.joins, 'a join stated from both ends is one join');
  const led = fresh(); thing(led, 'cart entrance').leads = id(led, 'The Old Mine Road'); thing(led, 'cart entrance').bearing = 'S'; thing(led, 'cart entrance').src = author;
  const ls = L.plan(led).sheets[mine]; assert.deepEqual(ls.exits[0], { id: tid('cart entrance'), to: 'The Old Mine Road', bearing: 'S' }, 'where an entrance leads rides the plan'); assert.equal(ls.params.site.keyed.entrances[0].bearing, 'S', 'and its stated direction goes to the library');
});

test('what the joins do not reach is routed, never dropped: a spare chamber by direction, an entrance listed and said, the one-mouth cave, a plain building', () => {
  const loose = fresh(), mine = id(loose, 'The Down Below');
  loose.moduleMap.things.push({ id: M.newId(loose.moduleMap), place: mine, name: 'old shaft', src: author });
  // two loose things: handed NE and SW as they come, the first finds no spare chamber that way and must be turned
  const two = fresh(); for (const n of ['old shaft', 'air vent']) two.moduleMap.things.push({ id: M.newId(two.moduleMap), place: mine, name: n, src: author });
  const tp = L.plan(two), td = L.draw(tp, mine);
  assert.deepEqual(L.listed(td), [], 'every loose thing ends in a chamber'); assert.ok(['old shaft', 'air vent'].every(n => td.features.some(f => f.name === n)));
  assert.equal(tp.sheets[mine].params.site.keyed.spare, 4, 'a spare chamber for each loose thing beside the two of headroom');
  delete thing(loose, 'marsh drainage culvert').joins; thing(loose, 'marsh drainage culvert').src = author;
  const p = L.plan(loose), sh = p.sheets[mine];
  assert.equal(sh.keyed, true); assert.deepEqual(sh.params.site.story.map(x => [x.name, x.mode]), [['old shaft', 'observed']], 'a thing no join reaches takes a spare chamber');
  assert.ok(M.BEARINGS.indexOf(sh.params.site.story[0].bearing) >= 0); assert.match(sh.byLayout[0].how, /no join reaches it/);
  assert.deepEqual(sh.params.site.keyed.entrances.map(e => e.name), ['cart entrance', 'forest ventilation stair']); assert.deepEqual(sh.listed, ['marsh drainage culvert']);
  assert.ok(p.notes.some(n => /"marsh drainage culvert" in "The Down Below" is an entrance that joins nothing\. It is not drawn; join it to a chamber\./.test(n)), 'and it is said');
  const doc = L.draw(p, mine); assert.ok(doc.features.some(f => f.name === 'old shaft'), 'the loose thing is on the drawing'); assert.equal(doc.portals.length, 2);
  const plain = fresh(); plain.moduleMap.things.forEach(t => { if (t.place === mine) { delete t.entrance; delete t.leads; delete t.joins; t.src = author; } });
  const ps = L.plan(plain).sheets[mine]; assert.ok(!ps.keyed, 'a cave that states no joined entrance is today\'s one-mouth cave'); assert.equal(ps.generator, 'dungeon'); assert.ok(ps.params.site.story && ps.params.site.portals, 'drawn by the game\'s own recipe, its mouth the way to the mine road');
  const hall = fresh(), keep = id(hall, 'Reedglass Keep'); thing(hall, 'hall of translucent reeds').joins = [thing(hall, 'dry prison rooms').id]; thing(hall, 'hall of translucent reeds').src = author;
  const ph = L.plan(hall); assert.equal(ph.sheets[keep].generator, 'interior'); assert.ok(ph.notes.some(n => /"Reedglass Keep" is a building whose rooms are joined\. A joined building is not built yet: it is drawn as a plain one\./.test(n)), 'a joined building is said, not silently flattened');
});

// THE GAME SIDE, step 0 (DOC/DESIGN_806_module_maps_in_play.md, section 9): the map is the authority in play, the positions
// the layout chose included. So a way the text gives no direction must leave each sheet where the region drew it.
test('a way with no stated direction takes the direction the region drew, on both sheets, and is drawn as any other way', () => {
  const OPP = { N: 'S', NE: 'SW', E: 'W', SE: 'NW', S: 'N', SW: 'NE', W: 'E', NW: 'SE' };
  const bp = fresh(), clearing = id(bp, 'The Boundary Clearing'), arch = id(bp, 'The Waystone Arch'), way = bp.moduleMap.ways.find(w => w.to === arch); delete way.bearing; way.src = author;
  const plan = L.plan(bp), drawn = TnDMaps.geom.bearing(plan.region.spots[clearing].at, plan.region.spots[arch].at).name;
  const out = plan.sheets[clearing].exits.find(e => e.to === 'The Waystone Arch'), back = plan.sheets[arch].exits.find(e => e.to === 'The Boundary Clearing');
  assert.deepEqual([out.bearing, out.stated], [drawn, false], 'from the clearing: the direction of the arch on the region');
  assert.deepEqual([back.bearing, back.stated], [OPP[drawn], false], 'and from the arch: the same way, turned round');
  assert.equal(plan.sheets[clearing].exits.filter(e => e.stated).length, 3, 'the three ways the text states are still its own');
  const doc = L.draw(plan, clearing), portal = doc.portals.find(p => p.id === way.id), stated = doc.portals.find(p => p.name === 'The Ironwood Heart');
  assert.deepEqual([portal.bearing, portal.sure], [drawn, true], 'on the drawing: at that edge, and drawn as a way (#824, owner 2026-12-03: the direction is set from the map)'); assert.deepEqual([stated.bearing, stated.sure], ['W', true]);
  // the answer key: the mine road's way to the mine has no stated direction, and the mine lies where the region set it
  const key = fresh(), kp = L.plan(key), road = id(key, 'The Old Mine Road'), mine = id(key, 'The Down Below'), toMine = kp.sheets[road].exits.find(e => e.to === 'The Down Below');
  assert.deepEqual([toMine.bearing, toMine.stated], [TnDMaps.geom.bearing(kp.region.spots[road].at, kp.region.spots[mine].at).name, false]);
});

test('the way out of a place inside open country is where its parent\'s sheet set it, turned round, whatever the order of the rows', () => {
  const OPP = { N: 'S', NE: 'SW', E: 'W', SE: 'NW', S: 'N', SW: 'NE', W: 'E', NW: 'SE' };
  const bp = fresh(), plan = L.plan(bp), marsh = plan.sheets[id(bp, 'The Twilight Marsh')];
  for (const n of ['Reedglass Keep', 'The Willow Mother\'s Bower']) {
    const mark = feat(marsh, n).bearing, ex = plan.sheets[id(bp, n)].exits;
    assert.ok(M.BEARINGS.indexOf(mark) >= 0); assert.deepEqual(ex.map(e => [e.to, e.bearing, e.stated]), [['The Twilight Marsh', OPP[mark], false]], n + ' lies ' + mark + ' in the marsh, so its way out leads ' + OPP[mark]);
  }
  // the keep's door is in the wall toward the marsh
  const want = OPP[feat(marsh, 'Reedglass Keep').bearing], walls = plan.sheets[id(bp, 'Reedglass Keep')].params.site.footprint;
  assert.deepEqual(walls, atlasSheetFootprint(18, 17, want), 'the keep\'s walls are turned so its door stands in the wall toward ' + want);
  assert.notDeepEqual(walls, atlasSheetFootprint(18, 17, 'S'), 'and not toward the south, where a way with no direction used to be laid');
  // the rows in another order: the place inside written before the place it lies in
  const turned = fresh(), ps = turned.moduleMap.places, ki = ps.findIndex(p => p.name === 'Reedglass Keep'), mi = ps.findIndex(p => p.name === 'The Twilight Marsh'), k = ps.splice(ki, 1)[0]; ps.splice(mi, 0, k);
  assert.ok(ps.findIndex(p => p.name === 'Reedglass Keep') < ps.findIndex(p => p.name === 'The Twilight Marsh'));
  const tp = L.plan(turned), tm = feat(tp.sheets[id(turned, 'The Twilight Marsh')], 'Reedglass Keep').bearing;
  assert.deepEqual(tp.sheets[id(turned, 'Reedglass Keep')].exits.map(e => [e.bearing, e.stated]), [[OPP[tm], false]], 'the parent is read first, wherever its row stands');
  // a way the author states between the marsh and the keep is the text's own, from both ends
  const said = fresh(), inWay = said.moduleMap.ways.find(w => w.from === id(said, 'The Twilight Marsh') && w.to === id(said, 'Reedglass Keep')); inWay.bearing = 'N'; inWay.src = author;
  const sp = L.plan(said); assert.equal(feat(sp.sheets[id(said, 'The Twilight Marsh')], 'Reedglass Keep').bearing, 'N');
  assert.deepEqual(sp.sheets[id(said, 'Reedglass Keep')].exits.map(e => [e.bearing, e.stated]), [['S', true]]);
});

test('the game\'s sheet recipe: a way may be set at a direction and still say the direction is not the story\'s own; a way of the story\'s is read as before', () => {
  const place0 = { id: 's/1', container: 'Ashen Forest', name: 'Ashen Forest' }, way = (o) => Object.assign({ id: 'w1', key: 'Far Hill', name: 'Far Hill', lean: null, to: null }, o);
  const exits = w => atlasSheetRecipe(place0, [], [w], []).params.site.exits.map(e => [e.bearing, e.sure]);
  assert.deepEqual(exits(way({ bearing: 'NE', sure: false })), [['NE', false]], 'a module\'s way the layout drew: at its direction, dotted');
  assert.deepEqual(exits(way({ bearing: 'NE', sure: true })), [['NE', true]]);
  assert.deepEqual(exits(way({ bearing: 'NE' })), [['NE', true]], 'a way of the story\'s with a direction: sure, as before');
  assert.deepEqual(exits(way({ bearing: null, lean: 'S' })), [['S', false]], 'a way of the story\'s with none: laid down the sheet and dotted, as before');
});

// THE INDEPENDENT REVIEW of 2026-11-29 (audits/AUDIT_2026-11-29_806_review.md), the layout's findings: row #807.
test('review: a building\'s things each get a room, or it is said; a stated room is never moved', () => {
  // finding 8: directions chosen for open ground were used for rooms, and what found none was kept quiet
  const bp = fresh(), keep = id(bp, 'Reedglass Keep'), plan = L.plan(bp), doc = L.draw(plan, keep), lost = L.listed(doc);
  assert.deepEqual(lost, [], 'both of the keep\'s rooms find a room once the layout turns the one it placed'); assert.ok(['hall of translucent reeds', 'dry prison rooms'].every(n => doc.features.some(f => f.name === n)));
  assert.ok(!plan.notes.some(n => /found no room/.test(n)), 'and nothing is said of a sheet that holds everything');
  // five things: the fifth is first put toward the wall the door stands in, where there is no room, and is turned until it has one
  const five = fresh(); for (let i = 2; i < 5; i++) five.moduleMap.things.push({ id: M.newId(five.moduleMap), place: keep, name: 'room ' + i, src: author });
  const vp = L.plan(five), vd = L.draw(vp, keep), last = vp.sheets[keep].byLayout.find(b => b.name === 'room 4');
  assert.deepEqual(L.listed(vd), [], 'five things in this keep: each has a room, because the layout turned the one it could not seat');
  assert.ok(vd.features.some(f => f.name === 'room 4')); assert.notEqual(last.bearing, 'S', 'it was first handed the south, the least crowded direction, and turned away from it');
  assert.ok(vp.sheets[keep].byLayout.every(b => b.bearing === feat(vp.sheets[keep], b.name).bearing), 'the plan lists where each thing ended, the turned one included');
  const full = fresh(); for (let i = 2; i < 8; i++) full.moduleMap.things.push({ id: M.newId(full.moduleMap), place: keep, name: 'room ' + i, src: author });
  const fp = L.plan(full), fl = L.listed(L.draw(fp, keep)); assert.ok(fl.length >= 1 && fl.length <= 3, 'eight rooms are more than this keep has: ' + fl);
  assert.deepEqual(fp.notes.filter(n => /On the sheet of "Reedglass Keep" these found no room: /.test(n)), ['On the sheet of "Reedglass Keep" these found no room: ' + fl.join(', ') + '.'], 'what found no room is said, by name');
  // a direction the author states is the map's fact: with no room that way the thing is listed and said, never turned
  const stated = fresh(); thing(stated, 'dry prison rooms').bearing = 'S'; thing(stated, 'dry prison rooms').src = author;
  const sp = L.plan(stated); assert.equal(feat(sp.sheets[keep], 'dry prison rooms').bearing, 'S', 'a direction the map states is not turned to find a room');
  assert.deepEqual(L.listed(L.draw(sp, keep)), ['dry prison rooms'], 'this keep has no room to the south of the room its door opens into'); assert.ok(sp.notes.some(n => /On the sheet of "Reedglass Keep" these found no room: dry prison rooms\./.test(n)));
  assert.ok(plan.sheets[keep].byLayout.every(b => b.bearing === feat(plan.sheets[keep], b.name).bearing), 'the plan lists where the layout ended up putting each thing');
});

test('review: a direction the region could not keep, a way across sheets, and beside whatever order the rows come in', () => {
  // finding 12: eight places each north of the last run off the region's edge
  const chain = fresh(); chain.moduleMap = M.empty('edge'); chain.locations = []; let prev = null;
  for (let i = 0; i < 8; i++) { const n = 'North ' + i, pid = M.newId(chain.moduleMap); chain.locations.push({ name: n, description: 'A place.' }); chain.moduleMap.places.push({ id: pid, name: n, kind: 'country', src: author }); if (prev) chain.moduleMap.ways.push({ id: M.newId(chain.moduleMap), from: prev, to: pid, bearing: 'N', src: author }); prev = pid; }
  chain.startingLocation = 'North 0'; const cp = L.plan(chain), off = Object.keys(cp.region.spots).filter(k => cp.region.spots[k].bearingKept === false);
  assert.ok(off.length >= 1, 'the chain does run out of room'); assert.equal(cp.notes.filter(n => /is stated N of "North \d", and the region had no room that way\. It is set elsewhere\./.test(n)).length, off.length, 'each direction that was not kept is said');
  // finding 14: the checker says a way across sheets is not drawn
  const cross = fresh(); cross.moduleMap.ways.push({ id: M.newId(cross.moduleMap), from: id(cross, 'Reedglass Keep'), to: id(cross, 'The Waystone Arch'), bearing: 'S', src: author });
  const xp = L.plan(cross); assert.deepEqual(xp.sheets[id(cross, 'Reedglass Keep')].exits.map(e => e.to), ['The Twilight Marsh']); assert.deepEqual(xp.sheets[id(cross, 'The Waystone Arch')].exits.map(e => e.to), ['The Boundary Clearing'], 'and the layout agrees with it on both sheets');
  // finding 13: `near` did nothing when the near row came later, or was a place inside
  const order = fresh(), heart = id(order, 'The Ironwood Heart'); thing(order, 'living halls').near = thing(order, 'public court').id; thing(order, 'living halls').src = author; thing(order, 'public court').bearing = 'S'; thing(order, 'public court').src = author;
  const hs = L.plan(order).sheets[heart]; assert.ok(['SE', 'SW'].indexOf(feat(hs, 'living halls').bearing) >= 0, 'a thing beside a later row is set beside it: ' + feat(hs, 'living halls').bearing); assert.match(hs.byLayout.find(b => b.name === 'living halls').how, /beside public court/);
  const inner = fresh(), marsh = id(inner, 'The Twilight Marsh'); inner.moduleMap.ways.find(w => w.to === id(inner, 'Reedglass Keep')).bearing = 'W'; inner.moduleMap.ways.find(w => w.to === id(inner, 'Reedglass Keep')).src = author; thing(inner, 'reed villages').near = id(inner, 'Reedglass Keep'); thing(inner, 'reed villages').src = author;
  const ms = L.plan(inner).sheets[marsh]; assert.ok(['NW', 'SW'].indexOf(feat(ms, 'reed villages').bearing) >= 0, 'and beside a place that lies inside: ' + feat(ms, 'reed villages').bearing);
  const ring = fresh(); thing(ring, 'living halls').near = thing(ring, 'public court').id; thing(ring, 'public court').near = thing(ring, 'living halls').id; for (const n of ['living halls', 'public court']) thing(ring, n).src = author;
  const rs = L.plan(ring).sheets[id(ring, 'The Ironwood Heart')]; assert.ok(rs.features.every(f => M.BEARINGS.indexOf(f.bearing) >= 0), 'two things each beside the other still both get a place');
});

test('review: the keyed cave says every stated join it does not draw, and why an entrance is left out', () => {
  // finding 11: a second cave in one place, a join between two entrances, joined chambers with no joined entrance
  const two = fresh(), mine = id(two, 'The Down Below'), add = (bp, name, extra) => { const t = Object.assign({ id: M.newId(bp.moduleMap), place: mine, name: name, src: author }, extra || {}); bp.moduleMap.things.push(t); return t; };
  const hall = add(two, 'south hall'); add(two, 'south gate', { entrance: true, joins: [hall.id] });
  const tp = L.plan(two), ts = tp.sheets[mine];
  assert.deepEqual(ts.listed, ['south gate']); assert.ok(tp.notes.some(n => /"south gate" in "The Down Below" is an entrance to chambers that "cart entrance" does not reach\. A second cave in one place is not drawn/.test(n)), 'an entrance to a second cave is not called an entrance that joins nothing');
  assert.ok(tp.notes.some(n => /In "The Down Below" 1 stated join is not drawn: south gate to south hall\./.test(n)), 'and the join it would have drawn is named');
  assert.ok(ts.params.site.story.some(x => x.name === 'south hall'), 'the chamber it led to still takes a spare chamber');
  const ee = fresh(); thing(ee, 'cart entrance').joins.push(thing(ee, 'marsh drainage culvert').id); thing(ee, 'cart entrance').src = author;
  const ep = L.plan(ee); assert.ok(ep.notes.some(n => /1 stated join is not drawn: cart entrance to marsh drainage culvert \(two entrances are not joined to each other\)\./.test(n))); assert.equal(ep.sheets[mine].params.site.keyed.joins.length, 6, 'the six drawable joins are still drawn');
  const none = fresh(); none.moduleMap.things.forEach(t => { if (t.place === mine) { delete t.entrance; delete t.leads; t.src = author; } });
  const np = L.plan(none); assert.ok(!np.sheets[mine].keyed); assert.ok(np.notes.some(n => /"The Down Below" has joined chambers and no entrance that joins one\. Its 6 stated joins are not drawn; mark a way in and join it\./.test(n)), 'joined chambers with no way in are said, not silently flattened');
  assert.ok(!L.plan(fresh()).notes.some(n => /not drawn:|does not reach|no entrance that joins/.test(n)), 'the answer key\'s mine draws every join, so nothing is said of it');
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
