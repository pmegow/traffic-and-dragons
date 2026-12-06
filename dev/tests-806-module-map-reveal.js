// dev/tests-806-module-map-reveal.js — #806, the game side, step 3: HOW A DECLARED THING IS REVEALED. Every caller of
// the player's map record's writer hands its events to ONE step first (moduleMapStep). The step turns a module handle
// or an exact name into the record of a declared thing, files it with the map's direction under the story's name, and
// writes the declared id into the record's private provenance: that is the link, and the read follows nothing else.
// The author's marks are filed as records by the engine. A campaign with no module's map is untouched.
//   node dev/tests-806-module-map-reveal.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const log = console.log; console.log = function () {}; console.warn = function () {}; console.info = function () {};
const engine = require('./load-engine.js'); engine.loadEngine('game.js'); console.log = log;
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const RAW = read('samples/the_silence_between_leaves.blueprint'), FIXTURE = read('dev/fixture-806-silence-map.json');
const tests = []; function test(name, fn) { tests.push([name, fn]); }
// a blueprint with the fixture map; `edit` changes the map (an author's marks), and the map is approved again
function fresh(edit) {
  const bp = JSON.parse(RAW); if (edit === false) return bp;
  bp.moduleMap = JSON.parse(FIXTURE);
  if (edit) { edit(bp.moduleMap, bp); delete bp.moduleMap.approved; assert.deepEqual(ModuleMap.check(bp).problems, []); bp.moduleMap.approved = ModuleMap.stamp(bp); }
  return bp;
}
const said = []; global.showToast = function (m) { said.push(String(m)); };
let asked = 0; global.callGM = function () { asked++; throw new Error('a model was called'); };
let saves = 0; global.saveAll = function () { saves++; }; global.atlasDoorPaint = function () {};
function begin(bp, on) {
  engine.makeTestWorld(); said.length = 0; asked = 0; MODULE_MAP_IN_PLAY = !!on; bp = normalizeBlueprint(bp);
  const admitted = moduleMapAdmit(bp); applyBlueprint(bp);
  if (admitted && admitted.ok) moduleMapFileInside(admitted.store);
  startNodeStamp(); atlasCreate('fixed-806', { knowledge: true }); atlasFollow(); moduleMapInstall(admitted);
  MODULE_MAP_IN_PLAY = false; said.length = 0; return admitted;
}
let commits = 0;
const A = () => worldState.atlas, here = () => A().at, regionId = () => atlasRegionId(A());
function go(tags) { worldState.turn = (worldState.turn || 0) + 1; applyMuts(tags); atlasFollow(); atlasRegionSettle(); return here(); }
// a GM turn's map directives, through the turn's own commit
function commit(tags) { return atlasKnowledgeCommitResult(tags, null, { commit: 'test-' + (++commits) }); }
function reveal(handle, label, bearing, mode) { const r = commit('[MAP_REVEAL:' + handle + '|' + label + '|' + bearing + '|' + (mode || 'observed') + ']'); assert.equal(r.refusal, null, 'the map took the disclosure: ' + label); return r; }
// the reader of the narration, as the turn runs it: literal quotes out of public text
function narrate(raw, events) {
  const src = atlasExtractionSource(raw); assert.equal(src.ok, true, src.reason);
  const p = atlasExtractionPrepare(src, events.map(e => Object.assign({ source: 's1', mode: 'observed', bearing: 'unknown', bearingQuote: '' }, e)), memory.map.geography, { commit: 'read-' + (++commits), turn: worldState.turn, explicit: [] });
  if (p.ok) memory.map.geography = p.state; return p;
}
const geo = () => memory.map.geography, feats = () => Object.keys(geo().features).map(k => geo().features[k]);
const rec = label => feats().find(f => f.label === label), prov = f => geo().receipts[f.receipt].events[f.event].proposalKind;
const map = () => worldState.atlas.module.map, pid = n => map().places.find(p => p.name === n).id, tid = n => map().things.find(t => t.name === n).id;
const wid = (a, b) => map().ways.find(w => (w.from === pid(a) && w.to === pid(b)) || (w.to === pid(a) && w.from === pid(b))).id;
const spot = n => worldState.atlas.module.spots[pid(n)];
const plan = () => moduleMapPlan(), fullDoc = n => ModuleMapLayout.draw(plan(), pid(n));
const mapBearing = (place, thing) => plan().sheets[pid(place)].features.find(f => f.id === tid(thing)).bearing;
const other = b => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].find(x => x !== b);
const feat = (doc, fid) => (doc.features || []).find(f => f.id === fid);
function holds(o, s) { if (typeof o === 'string') return o.indexOf(s) >= 0; if (!o || typeof o !== 'object') return false; return (Array.isArray(o) ? o : Object.keys(o).map(k => o[k])).some(v => holds(v, s)); }

test('by handle: the record is filed under the story\'s name with the map\'s direction, linked in its private provenance; a second reveal and a rename are the same record', () => {
  begin(fresh(), true); const c = here(), stones = tid('Mossy stones'), mb = mapBearing('The Boundary Clearing', 'Mossy stones'), full = fullDoc('The Boundary Clearing');
  assert.ok(/^(N|NE|E|SE|S|SW|W|NW)$/.test(mb), 'the layout gave the stones a direction: ' + mb);
  reveal(stones, 'old stones', other(mb));
  let f = rec('old stones'); assert.ok(f, 'under the name the party learned, not the module\'s'); assert.ok(!rec('Mossy stones'));
  assert.deepEqual([f.bearing, f.mode, prov(f)], [mb, 'observed', 'module:' + stones], 'the map\'s direction whatever the disclosure stated, and the link in the private field');
  const m = feat(atlasPublicDoc(c), stones); assert.deepEqual([m.name, m.x, m.y], ['old stones', feat(full, stones).x, feat(full, stones).y], 'drawn where the map has it');
  assert.equal(atlasPublicCard(c, { id: stones }).id, f.id, 'a tap on the mark opens the record\'s card');
  assert.ok(said.some(s => /old stones lies to the/.test(s)), 'the Console says what the map gained: ' + said.join(' / ')); assert.ok(!holds(said, 'Mossy'), 'and never the module\'s own name for it');
  // a second reveal by the handle, under the name the party now learns: the same record, renamed
  reveal(stones, 'Mossy stones', 'unknown'); assert.equal(feats().length, 1, 'one record for the one thing'); f = rec('Mossy stones');
  assert.deepEqual([f.bearing, prov(f)], [mb, 'module:' + stones]);
  // a change by the record's own handle keeps the link, and a direction that differs from the map's is not a refusal: the map's stands
  const r = commit('[MAP_REVEAL:' + f.id + '|the Moss Ring|' + other(mb) + '|observed]'); assert.equal(r.refusal, null, 'not refused: ' + JSON.stringify(r.refusal));
  f = rec('the Moss Ring'); assert.deepEqual([feats().length, f.bearing, prov(f)], [1, mb, 'module:' + stones]);
  assert.equal(feat(atlasPublicDoc(c), stones).name, 'the Moss Ring'); assert.equal(asked, 0);
});

test('by its exact name, in its own place: a new disclosure, the reader of the narration and a way\'s far end are linked at the write; a looser name is the story\'s own thing', () => {
  begin(fresh(), true); const c = here(); go('[LOCATION:The Ironwood Heart]'); const heart = here(), court = tid('public court'), cb = mapBearing('The Ironwood Heart', 'public court');
  reveal('new', 'the Public Court', other(cb)); let f = rec('the Public Court');
  assert.deepEqual([f.bearing, prov(f)], [cb, 'module:' + court], 'case and a leading article folded: it is the court, where the map has it');
  reveal('new', 'The king\'s court', 'N'); f = rec('The king\'s court'); assert.deepEqual([f.bearing, prov(f)], ['N', ''], 'nothing looser: a thing of the story\'s, where the story put it');
  // the reader of the narration
  const walks = tid('suspended walks'), p = narrate('Above you the suspended walks sway between the trunks.', [{ label: 'suspended walks', quote: 'the suspended walks sway between the trunks' }]);
  assert.equal(p.ok, true, p.reason); f = rec('suspended walks'); assert.deepEqual([f.bearing, prov(f)], [mapBearing('The Ironwood Heart', 'suspended walks'), 'module:' + walks], 'read out of the prose: linked, with the map\'s direction');
  const doc = atlasPublicDoc(heart); assert.ok(feat(doc, court) && feat(doc, walks) && !feat(doc, tid('living halls')), 'the two shown are drawn under the map\'s ids; the halls stay hidden');
  assert.equal(doc.features.filter(x => /court/i.test(x.name)).length, 2, 'the declared court and the story\'s own, each once');
  // a way, from its far end: the map states it from the clearing westward, so from here it leads east
  reveal('new', 'The Boundary Clearing', 'unknown', 'reported'); f = rec('The Boundary Clearing');
  assert.deepEqual([f.bearing, prov(f)], ['E', 'module:' + wid('The Boundary Clearing', 'The Ironwood Heart')], 'the stated direction, turned round');
  // a way: the record that names where it leads
  go('[LOCATION:The Boundary Clearing]'); reveal('new', 'The Twilight Marsh', 'N', 'reported'); f = rec('The Twilight Marsh'); const w = wid('The Boundary Clearing', 'The Twilight Marsh');
  assert.deepEqual([f.bearing, f.mode, prov(f)], ['E', 'reported', 'module:' + w], 'the way\'s own direction from here'); assert.deepEqual(atlasPublicDoc(c).portals.map(x => [x.id, x.bearing]).filter(x => x[0] === w), [[w, 'E']]);
  // and by the way's handle, under another name: the same record
  reveal(w, 'the marsh road', 'unknown', 'reported'); assert.equal(feats().filter(x => prov(x) === 'module:' + w).length, 1); assert.ok(rec('the marsh road') && !rec('The Twilight Marsh'));
});

test('a handle that names nothing in this place is dropped and said, and the rest of the turn\'s disclosures stand; with no module\'s map a module handle is refused as it always was', () => {
  begin(fresh(), true); const court = tid('public court');
  let r = commit('[MAP_REVEAL:' + court + '|a court|N|observed] [MAP_REVEAL:new|a leaning signpost|NE|observed] [MAP_REVEAL:m999|a door|S|observed]');
  assert.equal(r.refusal, null, 'the turn is not refused'); assert.deepEqual(feats().map(f => f.label), ['a leaning signpost'], 'the signpost is filed; the court of another place and the handle that names nothing are not');
  assert.ok(said.some(s => s.indexOf(court) >= 0 && /names nothing in this place/.test(s)) && said.some(s => s.indexOf('m999') >= 0), 'each is said by its handle: ' + said.join(' / '));
  assert.ok(!holds(said, 'public court'), 'and the Console never names the hidden thing');
  // a record's own handle that is not of this place is the writer's to refuse, as it always was, whatever name it is given
  r = commit('[MAP_REVEAL:f99|Mossy stones|N|observed]'); assert.match(String(r.refusal && r.refusal.reason), /unknown feature handle in this place: f99/); assert.ok(!rec('Mossy stones'));
  // a place the module does not declare: a module handle names nothing there either
  go('[LOCATION:Hollow Marsh]'); r = commit('[MAP_REVEAL:' + court + '|a court|N|observed]'); assert.equal(r.refusal, null); assert.ok(!rec('a court'));
  // no module's map: the handle is not a handle
  begin(fresh(false), false); r = commit('[MAP_REVEAL:m21|a court|N|observed]');
  assert.equal(r.refusal, null, '#832: a handle the map cannot read is dropped alone, never a refusal of the turn'); assert.deepEqual(r.skipped.map(x => x.reason), ['invalid feature handle'], 'not a handle, as before step 3'); assert.equal(feats().length, 0);
  begin(fresh(), false); r = commit('[MAP_REVEAL:m21|a court|N|observed]'); assert.equal(r.refusal, null); assert.deepEqual(r.skipped.map(x => x.reason), ['invalid feature handle'], 'the switch off: the same');
});

test('the private field cannot be forged: a directive that claims to be a declared thing is cleared, and a link to a thing of another place counts for nothing at the read', () => {
  begin(fresh(), true); go('[LOCATION:The Ironwood Heart]'); const heart = here(), court = tid('public court');
  let r = commit('[MAP_REVEAL:new|a cart|module:' + court + '|N|observed]'); assert.equal(r.refusal, null);
  let f = rec('a cart'); assert.deepEqual([f.bearing, prov(f)], ['N', ''], 'the claim is cleared: a thing of the story\'s'); assert.ok(!feat(atlasPublicDoc(heart), court), 'and the court stays hidden');
  r = commit('[MAP_REVEAL:new|a barrow|MODULE:' + court + ' mark|S|observed]'); assert.equal(prov(rec('a barrow')), '', 'in any case');
  // tampering with the stored record: a link to a thing of another place is not a link here
  geo().receipts[f.receipt].events[f.event].proposalKind = 'module:' + tid('Mossy stones'); geo().revision++;
  const doc = atlasPublicDoc(heart); assert.ok(!feat(doc, tid('Mossy stones')) && doc.features.some(x => x.name === 'a cart'), 'it reads as the story\'s own thing');
  // the read follows the record as it stands now: the same record, given a link of this place, is that thing at the next read
  geo().receipts[f.receipt].events[f.event].proposalKind = 'module:' + court; geo().revision++;
  assert.equal(feat(atlasPublicDoc(heart), court).name, 'a cart', 'the link is read off the record at every revision');
});

test('the link survives every writer: the turn\'s commit, the reader of the narration and the direction ask each change a linked record and leave it linked', () => {
  begin(fresh(), true); go('[LOCATION:The Ironwood Heart]'); const court = tid('public court'), cb = mapBearing('The Ironwood Heart', 'public court');
  reveal(court, 'a court', 'unknown', 'reported'); let f = rec('a court'); assert.deepEqual([f.bearing, f.mode, prov(f)], [cb, 'reported', 'module:' + court]);
  // the reader of the narration: the party now sees it; the prose puts it somewhere the map does not, and that refuses nothing
  const wrong = { N: 'north', NE: 'northeast', E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest' }[other(cb)];
  const p = narrate('You step out and see a court to the ' + wrong + ', open to the sky.', [{ label: 'a court', quote: 'a court to the ' + wrong, bearing: other(cb), bearingQuote: 'to the ' + wrong }]);
  assert.equal(p.ok, true, 'the prose contradicts the map and nothing is refused: ' + p.reason); f = rec('a court'); assert.deepEqual([f.bearing, f.mode, prov(f)], [cb, 'observed', 'module:' + court], 'seen now, where the map has it, still linked');
  // the turn's commit, by the record's own handle; then a name that is another declared thing's: the link wins, and that other thing stays hidden
  reveal(f.id, 'the Court of Leaves', cb); f = rec('the Court of Leaves'); assert.equal(prov(f), 'module:' + court);
  // hearsay about a thing the party has seen: nothing is refused, and it stays seen
  reveal(court, 'the Court of Leaves', 'unknown', 'reported'); f = rec('the Court of Leaves'); assert.deepEqual([f.mode, prov(f)], ['observed', 'module:' + court], 'a record seen is never turned into hearsay');
  reveal(f.id, 'living halls', cb); f = rec('living halls'); assert.equal(prov(f), 'module:' + court, 'one record is never two declared things'); assert.ok(!feat(atlasPublicDoc(here()), tid('living halls')));
  // the direction ask: a chamber of a joined mine has no direction on the map, so its record may have none
  go('[LOCATION:The Old Mine Road]'); go('[LOCATION:The Down Below]'); const hub = tid('central haulage chamber');
  reveal(hub, 'a wide chamber', 'unknown'); f = rec('a wide chamber'); assert.deepEqual([f.bearing, prov(f)], ['unknown', 'module:' + hub]);
  const filed = atlasDirectionsFile([{ id: f.id, bearing: 'N' }], 'directions-test'); assert.equal(filed.ok, true, filed.reason); f = rec('a wide chamber');
  assert.deepEqual([f.bearing, prov(f)], ['N', 'module:' + hub], 'filed by the direction ask, still linked'); assert.equal(feats().filter(x => prov(x) === 'module:' + hub).length, 1);
});

test('the author\'s marks are filed as records by the engine: on arrival, once, with the declared name and the map\'s direction; nothing is written into the story and no model is called', () => {
  const bp = fresh(m => {
    const by = n => m.things.find(t => t.name === n), place = n => m.places.find(p => p.name === n).id, way = (a, b) => m.ways.find(w => w.from === place(a) && w.to === place(b));
    Object.assign(by('Mossy stones'), { known: 'arrival', src: { by: 'author' } }); Object.assign(by('public court'), { known: 'common', src: { by: 'author' } });
    Object.assign(way('The Boundary Clearing', 'The Twilight Marsh'), { known: 'arrival', src: { by: 'author' } });
  });
  begin(bp, true); const c = here(), stones = tid('Mossy stones'), w = wid('The Boundary Clearing', 'The Twilight Marsh'), story = JSON.stringify(worldState.transcript || null);
  saves = 0; let placed = moduleMapMarksSettle(); assert.deepEqual(placed.map(x => x.label).sort(), ['Mossy stones', 'The Twilight Marsh'], 'the thing and the way seen on arrival'); assert.equal(saves, 1, 'and the campaign is saved with them');
  let f = rec('Mossy stones'); assert.deepEqual([f.bearing, f.mode, prov(f)], [mapBearing('The Boundary Clearing', 'Mossy stones'), 'observed', 'module:' + stones + ' mark'], 'marked as the module\'s own in private provenance');
  f = rec('The Twilight Marsh'); assert.deepEqual([f.bearing, f.mode, prov(f)], ['E', 'observed', 'module:' + w + ' mark']);
  assert.ok(!rec('public court'), 'a thing of another place is not filed here');
  assert.equal(atlasPublicCard(c, { id: stones }).title, 'Mossy stones', 'the mark now has a card'); assert.ok(said.some(s => /Mossy stones/.test(s)), 'the Console says what the map gained');
  assert.equal(JSON.stringify(worldState.transcript || null), story, 'the story gains no line'); assert.equal(asked, 0);
  const rev = geo().revision; assert.deepEqual(moduleMapMarksSettle(), [], 'filed once'); assert.equal(geo().revision, rev, 'a second run writes nothing'); assert.equal(saves, 1, 'and saves nothing');
  // a commonly known thing: filed when the party arrives at its place, as hearsay it now stands beside
  go('[LOCATION:The Ironwood Heart]'); placed = moduleMapMarksSettle(); assert.deepEqual(placed.map(x => x.label), ['public court']);
  f = rec('public court'); assert.deepEqual([f.mode, prov(f)], ['reported', 'module:' + tid('public court') + ' mark']);
  // the GM's own reveal of a marked thing is the same record; a campaign with no module's map files nothing
  reveal(tid('public court'), 'the Court of Leaves', 'unknown'); assert.equal(feats().filter(x => prov(x).indexOf('module:' + tid('public court')) === 0).length, 1);
  begin(fresh(false), false); assert.deepEqual(moduleMapMarksSettle(), []); assert.equal(feats().length, 0);
  // a record store that cannot be written: said, nothing filed, and the next turn tries again
  begin(bp, true); const good = memory.map.geography; memory.map.geography = Object.assign({}, good, { v: 99 });
  assert.deepEqual(moduleMapMarksSettle(), []); assert.ok(said.some(s => /the author's marks could not be filed/.test(s)), 'said: ' + said.join(' / '));
  memory.map.geography = good; assert.equal(moduleMapMarksSettle().length, 2, 'tried again');
});

test('never a wrong position: a handle reveal under a name the story already placed elsewhere is dropped and said, the thing stays hidden; a record with no direction is taken up', () => {
  begin(fresh(), true); const c = here(), stones = tid('Mossy stones'), mb = mapBearing('The Boundary Clearing', 'Mossy stones');
  reveal('new', 'old stones', other(mb)); assert.equal(prov(rec('old stones')), '', 'the story\'s own thing, where the story put it');
  const r = commit('[MAP_REVEAL:' + stones + '|old stones|unknown|observed] [MAP_REVEAL:new|a well|W|observed]'); assert.equal(r.refusal, null, 'the turn is not refused');
  assert.deepEqual([rec('old stones').bearing, prov(rec('old stones'))], [other(mb), ''], 'the story\'s record is untouched'); assert.ok(rec('a well'), 'the rest of the turn stands');
  assert.ok(!feat(atlasPublicDoc(c), stones), 'the declared stones stay hidden'); assert.ok(said.some(s => /old stones/.test(s) && /not filed/.test(s)), 'said: ' + said.join(' / '));
  reveal(stones, 'a mossy ring', 'unknown'); assert.equal(prov(rec('a mossy ring')), 'module:' + stones, 'under a name of its own it is revealed'); assert.ok(feat(atlasPublicDoc(c), stones));
  // a record the story filed with no direction, taken up by the handle: it has the map's direction from then on
  begin(fresh(), true); reveal('new', 'old stones', 'unknown', 'reported'); reveal(stones, 'old stones', 'unknown');
  assert.deepEqual([feats().length, rec('old stones').bearing, prov(rec('old stones'))], [1, mb, 'module:' + stones]);
});

test('a record that names a declared place of the world takes the direction the region has from where the party stands, so the sheet and the region agree', () => {
  begin(fresh(), true); const from = spot('The Boundary Clearing'), to = spot('The Down Below'), want = TnDMaps.geom.bearing(from, to).name;
  reveal('new', 'The Down Below', other(want), 'reported'); let f = rec('The Down Below');
  assert.deepEqual([f.bearing, f.mode, prov(f)], [want, 'reported', ''], 'the region\'s direction; not a thing of this place, so no link');
  const region = atlasPublicDoc(regionId()), heardOf = region.places.find(p => p.name === 'The Down Below'); assert.equal(heardOf.mode, 'reported', 'and it is on the region as heard of');
  reveal('new', 'the down below', 'unknown', 'reported'); assert.equal(feats().length, 1, 'said again: the same record');
  reveal('new', 'Hollow Ford', 'W', 'reported'); assert.equal(rec('Hollow Ford').bearing, 'W', 'a place the story makes keeps the story\'s direction');
  // prose that puts it elsewhere refuses nothing: the region's direction stands
  const word = { N: 'north', NE: 'northeast', E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest' }[other(want)];
  const p = narrate('They say The Down Below lies to the ' + word + ', past the old road.', [{ label: 'The Down Below', quote: 'The Down Below lies to the ' + word, mode: 'reported', bearing: other(want), bearingQuote: 'to the ' + word }]);
  assert.equal(p.ok, true, 'not refused: ' + p.reason); assert.equal(rec('the down below').bearing, want, 'the record, under the name it was last given');
  // a way the text gives no direction: from the mine road, the mine lies where the region drew it
  go('[LOCATION:The Old Mine Road]'); reveal('new', 'The Down Below', 'unknown', 'reported'); f = feats().find(x => prov(x) === 'module:' + wid('The Old Mine Road', 'The Down Below'));
  assert.ok(f, 'from a place a declared way leaves, the record is that way'); assert.equal(f.bearing, TnDMaps.geom.bearing(spot('The Old Mine Road'), spot('The Down Below')).name);
  go('[LOCATION:The Boundary Clearing]');
  // from a place inside another: the direction is from the place of the world it lies in
  go('[LOCATION:The Twilight Marsh]'); go('[SUBLOCATION:Reedglass Keep]'); reveal('new', 'The Waystone Arch', 'unknown', 'reported');
  f = feats().find(x => x.label === 'The Waystone Arch'); assert.equal(f.bearing, TnDMaps.geom.bearing(spot('The Twilight Marsh'), spot('The Waystone Arch')).name);
});

test('a thing the module\'s map places is never owed a direction: the GM\'s line and the paid ask leave it out, and the story\'s own things are owed as before', () => {
  begin(fresh(), true); go('[LOCATION:The Old Mine Road]'); go('[LOCATION:The Down Below]'); const hub = tid('central haulage chamber');
  reveal(hub, 'a wide chamber', 'unknown'); reveal('new', 'a dripping seam', 'unknown');
  const k = atlasKnowledgeContext(), list = atlasKnowledgeProjection(k).features;
  assert.deepEqual(atlasKnowledgeOwed(k, list).map(f => f.label), ['a dripping seam']); assert.deepEqual(atlasDirectionsOwed().owed.map(f => f.label), ['a dripping seam'], 'the paid ask');
  const block = atlasKnowledgePlayerBlock(); assert.match(block, /DIRECTION OWED: 1 feature here is known/); assert.ok(block.indexOf('a wide chamber|') < 0, 'the GM is not asked to place the chamber');
  // the control: story-led, both are owed
  begin(fresh(false), false); reveal('new', 'a wide chamber', 'unknown'); reveal('new', 'a dripping seam', 'unknown');
  assert.equal(atlasKnowledgeOwed(atlasKnowledgeContext(), atlasKnowledgeProjection(atlasKnowledgeContext()).features).length, 2);
});

test('a second name for a linked thing renames its record: revealed as a hut, then read by its declared name out of the narration', () => {
  begin(fresh(), true); go('[LOCATION:The Ironwood Heart]'); const court = tid('public court'), heart = here();
  reveal(court, 'a hut', 'unknown'); const id = rec('a hut').id;
  const p = narrate('The hut, you learn, is the public court of the Heart.', [{ label: 'public court', quote: 'the public court of the Heart' }]); assert.equal(p.ok, true, p.reason);
  assert.equal(feats().length, 1, 'one record'); const f = rec('public court'); assert.deepEqual([f.id, prov(f)], [id, 'module:' + court]);
  assert.equal(feat(atlasPublicDoc(heart), court).name, 'public court');
});

test('nothing drawn moves: the story\'s thing and the declared thing stand at the same points whichever was shown first', () => {
  function play(first) {
    begin(fresh(), true); const c = here(), stones = tid('Mossy stones');
    if (first === 'story') { reveal('new', 'a leaning signpost', 'NE'); reveal(stones, 'old stones', 'unknown'); } else { reveal(stones, 'old stones', 'unknown'); reveal('new', 'a leaning signpost', 'NE'); }
    return atlasPublicDoc(c).features.map(f => [f.name, f.x, f.y]).sort();
  }
  const a = play('story'), b = play('module'); assert.equal(a.length, 2); assert.deepEqual(a, b);
});

test('one record for one thing: two disclosures of it in one turn file the first; a name another record bears is not taken; a story\'s record given a declared name elsewhere stays the story\'s', () => {
  begin(fresh(), true); const stones = tid('Mossy stones');
  let r = commit('[MAP_REVEAL:' + stones + '|old stones|N|observed] [MAP_REVEAL:' + stones + '|grey stones|N|observed]'); assert.equal(r.refusal, null);
  assert.deepEqual(feats().map(f => f.label), ['old stones'], 'the first name stands'); assert.ok(said.some(s => /disclosed twice in one turn/.test(s)), 'said: ' + said.join(' / '));
  begin(fresh(), true); r = commit('[MAP_REVEAL:' + stones + '|old stones|N|observed] [MAP_REVEAL:' + stones + '|old stones|N|observed]'); assert.equal(r.refusal, null);
  assert.equal(feats().length, 1); assert.ok(!said.some(s => /disclosed twice/.test(s)), 'a plain repeat says nothing');
  // a name another record of the place bears
  go('[LOCATION:The Ironwood Heart]'); const heart = here(), court = tid('public court'), halls = tid('living halls'), walks = tid('suspended walks'), hb = mapBearing('The Ironwood Heart', 'living halls');
  reveal(court, 'a hut', 'unknown'); reveal('new', 'a shed', 'S'); said.length = 0;
  r = commit('[MAP_REVEAL:' + court + '|a shed|unknown|observed] [MAP_REVEAL:new|a well|W|observed]'); assert.equal(r.refusal, null, 'the turn is not refused: ' + JSON.stringify(r.refusal));
  assert.ok(rec('a hut') && rec('a well') && prov(rec('a shed')) === '', 'the court keeps its name, the shed stays the story\'s, the rest of the turn stands'); assert.ok(said.some(s => /already another thing/.test(s)));
  r = commit('[MAP_REVEAL:' + halls + '|a hut|unknown|observed]'); assert.equal(r.refusal, null); assert.equal(prov(rec('a hut')), 'module:' + court, 'the record of one declared thing is not handed to another');
  assert.ok(!feat(atlasPublicDoc(heart), halls), 'and the halls stay hidden');
  // a handle reveal under a word the map keeps off as scenery: the GM named the thing, so it is filed and drawn
  reveal(walks, 'the rubble', 'unknown'); assert.equal(prov(rec('the rubble')), 'module:' + walks); assert.equal(feat(atlasPublicDoc(heart), walks).name, 'the rubble');
  // a thing of the story's, placed, then given a declared thing's name: never a wrong position, so it stays the story's and the declared one stays hidden
  reveal('new', 'an old hall', other(hb)); const f = rec('an old hall'); reveal(f.id, 'living halls', other(hb));
  assert.deepEqual([rec('living halls').id, rec('living halls').bearing, prov(rec('living halls'))], [f.id, other(hb), '']); assert.ok(!feat(atlasPublicDoc(heart), halls));
  // in a joined mine no direction tells two chambers apart: the record of one is still never handed to another
  go('[LOCATION:The Boundary Clearing]'); go('[LOCATION:The Old Mine Road]'); go('[LOCATION:The Down Below]'); const hub = tid('central haulage chamber'), grist = tid('Grist\'s hall');
  reveal(hub, 'a wide chamber', 'unknown'); said.length = 0; r = commit('[MAP_REVEAL:' + grist + '|a wide chamber|unknown|observed]'); assert.equal(r.refusal, null);
  assert.equal(prov(rec('a wide chamber')), 'module:' + hub, 'the chamber\'s record keeps its own link'); assert.ok(said.some(s => /already another thing/.test(s)), 'said: ' + said.join(' / '));
});

test('a place inside another is a thing of its parent, by its name or by the handle of the way in; the same commit run twice files once; a map that cannot be read files the story\'s own', () => {
  begin(fresh(), true); go('[LOCATION:The Twilight Marsh]'); const marsh = here(), keep = pid('Reedglass Keep');
  reveal('new', 'Reedglass Keep', 'unknown', 'reported'); let f = rec('Reedglass Keep');
  assert.deepEqual([prov(f), f.bearing], ['module:' + keep, plan().sheets[pid('The Twilight Marsh')].features.find(x => x.id === keep).bearing], 'by its name: linked to the place, where its parent\'s sheet has it');
  begin(fresh(), true); go('[LOCATION:The Twilight Marsh]'); reveal(wid('The Twilight Marsh', 'Reedglass Keep'), 'a glass tower', 'unknown');
  assert.equal(prov(rec('a glass tower')), 'module:' + keep, 'by the handle of the way in: the same place'); assert.equal(feat(atlasPublicDoc(here()), keep).name, 'a glass tower');
  // the same commit, run again with its own token
  begin(fresh(), true); const stones = tid('Mossy stones'), tags = '[MAP_REVEAL:' + stones + '|old stones|N|observed] [MAP_REVEAL:new|Mossy Stones|S|observed] [MAP_REVEAL:new|a well|W|observed]';
  let r = atlasKnowledgeCommitResult(tags, null, { commit: 'same-token' }); assert.equal(r.refusal, null); const rev = geo().revision, was = JSON.stringify(geo());
  r = atlasKnowledgeCommitResult(tags, null, { commit: 'same-token' }); assert.equal(r.refusal, null, 'a duplicate, not a change: ' + JSON.stringify(r.refusal)); assert.equal(geo().revision, rev); assert.equal(JSON.stringify(geo()), was);
  // the module's map cannot be read: said, the handle's disclosure is left out, the rest are the story's own
  begin(fresh(), true); const real = moduleMapPlan; moduleMapPlan = function () { throw new Error('unreadable'); };
  try { r = commit('[MAP_REVEAL:' + stones + '|old stones|N|observed] [MAP_REVEAL:new|a well|W|observed] [MAP_REVEAL:new|a cart|module:' + stones + '|S|observed]'); } finally { moduleMapPlan = real; }
  assert.equal(r.refusal, null, 'the turn is not refused: ' + JSON.stringify(r.refusal)); assert.deepEqual(feats().map(x => [x.label, prov(x)]), [['a well', ''], ['a cart', '']]);
  assert.ok(said.some(s => /could not be read against the module's map \(unreadable\)/.test(s)), 'said: ' + said.join(' / '));
});

test('one step before the one door: every call of the record\'s writer has the step before it, and with no module\'s map the step hands back the very array it was given', () => {
  const cp = require('child_process'), tracked = cp.execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(f => /^[^/]+\.js$/.test(f) && f !== 'map-knowledge.js' && f !== 'tndmaps.js' && fs.existsSync(path.join(ROOT, f)));
  const code = f => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''), callers = [];
  for (const f of tracked) {
    const src = code(f); let at = -1;
    while ((at = src.indexOf('MapKnowledge.prepare(', at + 1)) >= 0) {
      const fn = Math.max(src.lastIndexOf('\nfunction ', at), src.lastIndexOf('\nasync function ', at)); assert.ok(fn >= 0, f + ': the call stands in a function');
      // the step stands before the call, or is the call's own argument: from the function's start to the end of the line the call stands on
      let end = src.indexOf('\n', at); if (end < 0) end = src.length;
      const seg = src.slice(fn, end), stepAt = seg.lastIndexOf('moduleMapStep(');
      callers.push(f); assert.ok(stepAt >= 0, f + ': the writer is called without the step before it');
      // and what the step returns is what the writer is given: its own second argument, or the variable the step's answer was put in
      const arg = /MapKnowledge\.prepare\(\s*[A-Za-z_$][\w$]*\s*,\s*(\(typeof moduleMapStep==="function"\)\?moduleMapStep\(|([A-Za-z_$][\w$]*)\s*,)/.exec(src.slice(at, end));
      assert.ok(arg, f + ': the writer\'s events could not be read off the call');
      if (!arg[2]) continue;
      assert.ok(new RegExp('\\b' + arg[2] + '=moduleMapStep\\(').test(seg), f + ': the writer is given ' + arg[2] + ', which is not what the step returned');
    }
  }
  assert.deepEqual(callers.sort(), ['atlas-directions.js', 'atlas-knowledge-extract.js', 'atlas-knowledge.js', 'module-map-play.js'], 'the callers of the writer, each through the step');
  // the author's marks are filed on a story turn and on the opening: after the turn's own asks, inside the turn
  const g = code('game.js'), turnAt = g.indexOf('      if(typeof itemKindsSettle==="function")await itemKindsSettle();\n      if(typeof moduleMapMarksSettle==="function")moduleMapMarksSettle();'), openAt = g.indexOf('\n    if(typeof itemKindsSettle==="function")await itemKindsSettle();\n    if(typeof moduleMapMarksSettle==="function")moduleMapMarksSettle();');
  assert.ok(turnAt >= 0, 'the story turn files the marks'); assert.ok(openAt > turnAt, 'the opening files the marks'); assert.equal(g.split('moduleMapMarksSettle(').length - 1, 2, 'two call sites: Table Talk and a reroll file nothing');
  begin(fresh(false), false); const ev = [{ op: 'disclose', id: 'new', label: 'a gate', proposalKind: 'module:m21', bearing: 'N', mode: 'observed', quote: 'You see a gate to the north.' }];
  assert.equal(moduleMapStep(geo(), atlasKnowledgeContext(), ev), ev, 'the same array, untouched'); assert.equal(ev[0].proposalKind, 'module:m21');
  assert.equal(moduleMapHandleShape('m21'), false); assert.equal(moduleMapSettled('f1'), false);
  // and with one: the caller's events are never written on
  begin(fresh(), true); const mine = [{ op: 'disclose', id: 'new', label: 'Mossy stones', proposalKind: '', bearing: 'unknown', mode: 'observed', quote: 'You see Mossy stones; its precise position is not established.' }], before = JSON.stringify(mine);
  const out = moduleMapStep(geo(), atlasKnowledgeContext(), mine); assert.notEqual(out, mine); assert.equal(JSON.stringify(mine), before, 'detached'); assert.equal(out[0].proposalKind, 'module:' + tid('Mossy stones'));
});

(async function () {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #806 map reveal ' + name); } catch (e) { failed++; console.error('FAIL #806 map reveal ' + name + ': ' + e.message); if (process.env.TRACE) console.error(e.stack); }
  }
  if (only && !count && !failed) { console.error('matched 0 tests'); process.exit(1); }
  console.log(count + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
})();
