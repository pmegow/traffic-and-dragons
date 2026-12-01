// dev/tests-806-module-map-gm.js — #806, the game side, step 4: WHAT THE GM IS TOLD. In a campaign that carries a
// module's map the GM's prompt gains the map of the place the party stands in (module-map-block.js), the module's
// rule in place of one sentence, and, the turn after it stated another direction than the map's, one correction note.
// The cached half of the prompt never moves, a campaign with no module's map gets today's prompt byte for byte, and
// Table Talk never gets the lines.
//   node dev/tests-806-module-map-gm.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const log = console.log; console.log = function () {}; console.warn = function () {}; console.info = function () {};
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
  engine.makeTestWorld(); said.length = 0; asked = 0; MODULE_MAP_IN_PLAY = !!on; bp = normalizeBlueprint(bp);
  const admitted = moduleMapAdmit(bp); applyBlueprint(bp);
  if (admitted && admitted.ok) moduleMapFileInside(admitted.store);
  startNodeStamp(); atlasCreate('fixed-806', { knowledge: true }); atlasFollow(); moduleMapInstall(admitted);
  MODULE_MAP_IN_PLAY = false; said.length = 0; return admitted;
}
let commits = 0;
const A = () => worldState.atlas, here = () => A().at;
function go(tags) { worldState.turn = (worldState.turn || 0) + 1; applyMuts(tags); atlasFollow(); atlasRegionSettle(); return here(); }
function commit(tags) { return atlasKnowledgeCommitResult(tags, null, { commit: 'gm-' + (++commits) }); }
function reveal(handle, label, bearing, mode) { const r = commit('[MAP_REVEAL:' + handle + '|' + label + '|' + bearing + '|' + (mode || 'observed') + ']'); assert.equal(r.refusal, null, 'the map took the disclosure: ' + label); return r; }
const geo = () => memory.map.geography, feats = () => Object.keys(geo().features).map(k => geo().features[k]);
const rec = label => feats().find(f => f.label === label), prov = f => geo().receipts[f.receipt].events[f.event].proposalKind;
const map = () => worldState.atlas.module.map, pid = n => map().places.find(p => p.name === n).id, tid = n => map().things.find(t => t.name === n).id;
const wid = (a, b) => map().ways.find(w => (w.from === pid(a) && w.to === pid(b)) || (w.to === pid(a) && w.from === pid(b))).id;
const plan = () => moduleMapPlan(), sheet = n => plan().sheets[pid(n)];
const mapBearing = (place, thing) => sheet(place).features.find(f => f.id === tid(thing)).bearing;
const other = b => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].find(x => x !== b);
const lines = () => moduleMapGmLines(), block = () => lines().block, row = head => (block().split('\n').find(l => l.indexOf(head) === 0) || '');
const DIR = { N: 'north', NE: 'northeast', E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest' };
function holds(o, s) { if (typeof o === 'string') return o.indexOf(s) >= 0; if (!o || typeof o !== 'object') return false; return (Array.isArray(o) ? o : Object.keys(o).map(k => o[k])).some(v => holds(v, s)); }

test('the lines of each kind of place: open country, a settlement, a place inside another, a mine with its ways in and its joins, a chamber', () => {
  begin(fresh(), true);
  let b = block().split('\n');
  assert.equal(b[0], 'MODULE MAP (the map this module was published with). What it lists is fact, and so is where each thing lies.');
  assert.equal(b[1], 'You stand in The Boundary Clearing: open country, heath.');
  assert.equal(b[2], 'Ways out: ' + wid('The Boundary Clearing', 'The Ironwood Heart') + ' The Ironwood Heart, W. ' + wid('The Boundary Clearing', 'The Twilight Marsh') + ' The Twilight Marsh, E. ' + wid('The Boundary Clearing', 'The Old Mine Road') + ' The Old Mine Road, N. ' + wid('The Boundary Clearing', 'The Waystone Arch') + ' The Waystone Arch, S.', 'every declared way, by its handle, with the direction from here');
  assert.equal(b[3], 'Here: ' + tid('Mossy stones') + ' Mossy stones, ' + mapBearing('The Boundary Clearing', 'Mossy stones') + '.', 'a thing with the direction the layout gave it');
  assert.ok(/^Elsewhere on this map, from here: The Down Below, (N|NE|E|SE|S|SW|W|NW)\.$/.test(b[4]), 'the places of the world that are no way out of this one, names and directions only: ' + b[4]);
  assert.equal(b[5], 'A listed thing without the mark (on the player\'s map) is not on that map yet. This is what the module declares, not everything that is here: you may still create places and things of your own.');
  assert.deepEqual(b.slice(6), ['', ''], 'the lines end with a blank line');
  assert.ok(block().length < 700, 'short: ' + block().length);
  // a settlement: the way travelled is on the player's map
  go('[LOCATION:The Ironwood Heart]');
  assert.equal(row('You stand'), 'You stand in The Ironwood Heart: a settlement, forest.');
  assert.equal(row('Ways out'), 'Ways out: ' + wid('The Boundary Clearing', 'The Ironwood Heart') + ' The Boundary Clearing, E (on the player\'s map).');
  const s0 = worldState.atlas.module, d2 = n => Math.pow(s0.spots[pid(n)][0] - s0.spots[pid('The Ironwood Heart')][0], 2) + Math.pow(s0.spots[pid(n)][1] - s0.spots[pid('The Ironwood Heart')][1], 2), farFromHeart = ['The Twilight Marsh', 'The Old Mine Road', 'The Down Below', 'The Waystone Arch'].sort((x, y) => d2(x) - d2(y));
  assert.equal(row('Elsewhere'), 'Elsewhere on this map, from here: ' + farFromHeart.map(n => n + ', ' + TnDMaps.geom.bearing(s0.spots[pid('The Ironwood Heart')], s0.spots[pid(n)]).name).join('. ') + '.', 'nearest first, each with the region\'s direction'); assert.notDeepEqual(farFromHeart, ['The Twilight Marsh', 'The Old Mine Road', 'The Down Below', 'The Waystone Arch'], 'the fixture: nearest first is not the map\'s own order');
  assert.equal(row('Here'), 'Here: ' + ['living halls', 'suspended walks', 'public court'].map(n => tid(n) + ' ' + n + ', ' + mapBearing('The Ironwood Heart', n)).join('. ') + '.');
  // open country with places inside it: each is listed with the tag that enters it
  go('[LOCATION:The Twilight Marsh]');
  assert.ok(row('Here').indexOf(pid('Reedglass Keep') + ' Reedglass Keep, ' + sheet('The Twilight Marsh').features.find(f => f.id === pid('Reedglass Keep')).bearing + ' (a place of its own: enter it with [SUBLOCATION:Reedglass Keep])') > 0, row('Here'));
  // a place inside another: the way back out by the way's handle, with the direction its own sheet drew
  go('[SUBLOCATION:Reedglass Keep]'); const back = sheet('Reedglass Keep').exits.find(e => e.id === 'back-' + pid('Reedglass Keep')).bearing;
  assert.equal(row('You stand'), 'You stand in Reedglass Keep, inside The Twilight Marsh: a building.'); assert.ok(/^(N|NE|E|SE|S|SW|W|NW)$/.test(back));
  assert.equal(row('Ways out'), 'Ways out: ' + wid('The Twilight Marsh', 'Reedglass Keep') + ' The Twilight Marsh, ' + back + ' (on the player\'s map).');
  assert.ok(row('Inside').indexOf(tid('dry prison rooms') + ' dry prison rooms, ') > 0, 'a building lists what is inside: ' + row('Inside'));
  assert.ok(row('Elsewhere').indexOf('The Boundary Clearing, ') > 0 && row('Elsewhere').indexOf('The Twilight Marsh') < 0, 'from a place inside, the neighbours of the place it lies in are elsewhere; that place itself is the way out: ' + row('Elsewhere'));
  go('[SUBLOCATION_LEAVE]'); assert.ok(row('Here').indexOf(' Reedglass Keep, ' + sheet('The Twilight Marsh').features.find(f => f.id === pid('Reedglass Keep')).bearing + ' (a place of its own: enter it with [SUBLOCATION:Reedglass Keep]; on the player\'s map)') > 0, 'a place inside the party has entered is on the player\'s map: ' + row('Here'));
  // the mine: the ways in, where each leads from, and what joins what, both ways round
  go('[LOCATION:The Old Mine Road]'); go('[LOCATION:The Down Below]'); const hub = tid('central haulage chamber'), cart = tid('cart entrance');
  assert.equal(row('You stand'), 'You stand in The Down Below: a cave.');
  assert.equal(row('Ways in'), 'Ways in: ' + cart + ' cart entrance, a way in from The Old Mine Road, joined to ' + hub + '. ' + tid('marsh drainage culvert') + ' marsh drainage culvert, a way in, joined to ' + hub + '. ' + tid('forest ventilation stair') + ' forest ventilation stair, a way in, joined to ' + hub + '.');
  assert.ok(row('Inside').indexOf('Inside: ' + hub + ' central haulage chamber, joined to ' + [cart, tid('marsh drainage culvert'), tid('forest ventilation stair'), pid('The Iron Cells'), pid('The Counterfeit Workshop'), tid('Grist\'s hall')].join(', ') + '. ') === 0, row('Inside'));
  assert.ok(row('Inside').indexOf(pid('The Iron Cells') + ' The Iron Cells, joined to ' + hub + ' (a place of its own: enter it with [SUBLOCATION:The Iron Cells])') > 0, row('Inside'));
  // a chamber: its own things with no position, and what it is joined to by name, with no handle
  go('[SUBLOCATION:The Iron Cells]');
  assert.equal(row('You stand'), 'You stand in The Iron Cells, a chamber of The Down Below: a cave.');
  assert.equal(row('Here'), 'Here (the map gives these no position): ' + tid('drain') + ' drain. ' + tid('iron ward anchors') + ' iron ward anchors.');
  assert.equal(row('Joined to'), 'Joined to (things of The Down Below: no handle means them from here): central haulage chamber.'); assert.ok(block().indexOf(hub + ' ') < 0, 'the chamber\'s neighbour has no handle here');
  assert.equal(row('Ways'), '', 'a chamber lists no way of its own'); assert.equal(asked, 0);
});

test('one handle for one thing: a record that is a declared thing leaves the GM\'s list of the player\'s map and is marked in the module\'s, under the name the player has; the player\'s own block and Table Talk keep it and never get the lines', () => {
  begin(fresh(), true); const stones = tid('Mossy stones'), mb = mapBearing('The Boundary Clearing', 'Mossy stones');
  reveal(stones, 'old stones', 'unknown'); reveal('new', 'a leaning signpost', 'SE'); const f = rec('old stones'), post = rec('a leaning signpost');
  const gm = atlasKnowledgePrompt(), L = lines();
  assert.deepEqual(Object.keys(L.listed), [f.id], 'the lines say which records they printed');
  assert.ok(gm.indexOf(stones + ' Mossy stones, ' + mb + ' (on the player\'s map as "old stones")') > 0, 'marked, with the name the player has for it');
  assert.ok(gm.indexOf(post.id + ': a leaning signpost (observed, SE).') > 0, 'the story\'s own thing keeps its place in the player\'s list'); assert.ok(gm.indexOf(f.id + ': ') < 0, 'the declared thing\'s record is not listed a second time under its own handle');
  assert.ok(gm.indexOf('PLAYER-KNOWN GEOGRAPHY') < gm.indexOf('MODULE MAP (') && gm.indexOf('MODULE MAP (') < gm.indexOf('PUBLIC MAP DISCLOSURES'), 'the lines ride between the player\'s list and the rules');
  // a second reveal under the map\'s own name: marked plainly
  reveal(stones, 'Mossy stones', 'unknown'); assert.ok(block().indexOf(stones + ' Mossy stones, ' + mb + ' (on the player\'s map).') > 0, block());
  // every record here is the module\'s: the player\'s list says where they are listed
  begin(fresh(), true); reveal(tid('Mossy stones'), 'old stones', 'unknown');
  assert.ok(atlasKnowledgePrompt().indexOf('Everything on the player\'s map here is listed under MODULE MAP below.\n') > 0); assert.ok(atlasKnowledgePrompt().indexOf('No landmarks have been disclosed here.') < 0);
  // the player\'s block as every other caller reads it, and Table Talk: the record under its own handle, no lines, no hidden name
  const f2 = rec('old stones'), mine = atlasKnowledgePlayerBlock(), talk = buildTableTalkPrompt('Where can I go from here?'), tt = buildGeoBlock('player');
  assert.ok(mine.indexOf(f2.id + ': old stones (observed, ' + mb + ').') > 0, mine);
  for (const [what, v] of [['the player\'s block', mine], ['Table Talk\'s geography', tt], ['Table Talk\'s prompt', talk]]) { assert.ok(!holds(v, 'MODULE MAP'), what + ' has no lines'); assert.ok(!holds(v, 'Mossy'), what + ' has no hidden name'); assert.ok(!holds(v, 'THE MODULE\'S MAP IS THE AUTHORITY'), what + ' has no module rule'); }
  assert.ok(holds(talk, 'old stones'), 'Table Talk knows what the player knows');
});

test('every handle the lines print is one the step takes there, and a reveal by it that states no direction files the direction the lines gave: one function tells the GM and files the record', () => {
  begin(fresh(), true); const world = map().places.filter(p => p.inside === undefined || p.inside === null); let handles = 0, withDirection = 0, backs = 0;
  for (const w of world) {
    go('[LOCATION:' + w.name + ']');
    for (const p of [w].concat(map().places.filter(x => x.inside === w.id))) {
      if (p !== w) go('[SUBLOCATION:' + p.name + ']');
      const V = moduleMapGmView(), T = moduleMapTargets(worldState.atlas.module, p.id), text = block();
      assert.equal(V.place.name, p.name);
      for (const e of V.ways.concat(V.things)) {
        if (!e.handle) continue; handles++;
        assert.ok(T.handle[e.handle], e.handle + ' is a handle of ' + p.name); assert.ok(text.indexOf(e.handle + ' ' + e.name) > 0, 'printed: ' + e.handle + ' ' + e.name);
        if (e.on) continue;
        const label = 'thing ' + handles; reveal(e.handle, label, 'unknown'); const f = rec(label);
        assert.ok(f, e.handle + ' in ' + p.name + ' was filed'); assert.equal(prov(f), 'module:' + T.handle[e.handle]);
        assert.equal(f.bearing, e.bearing || 'unknown', 'the direction of ' + e.name + ' in ' + p.name + ': told ' + e.bearing + ', filed ' + f.bearing);
        if (e.bearing) withDirection++;
      }
      // what the text prints as a handle is a handle of this place, whatever the view said
      for (const m of text.match(/\bm[1-9][0-9]*\b/g) || []) assert.ok(T.handle[m], m + ', printed in ' + p.name + ', is a handle the step takes there');
      const way = V.ways.find(e => e.name === w.name && p !== w); if (way && way.handle) { backs++; assert.equal(way.bearing, sheet(p.name).exits.find(x => x.id === 'back-' + p.id).bearing, 'the way back out of ' + p.name + ' is where its own sheet drew it'); }
      if (p !== w) go('[SUBLOCATION_LEAVE]');
    }
  }
  assert.ok(handles > 25 && withDirection > 12 && backs === 2, 'the walk read the module: ' + [handles, withDirection, backs]);
  // the way back out, revealed stating another direction: the sheet\'s direction is filed (the step had none for it before)
  begin(fresh(), true); go('[LOCATION:The Twilight Marsh]'); go('[SUBLOCATION:The Willow Mother\'s Bower]'); const w = wid('The Twilight Marsh', 'The Willow Mother\'s Bower'), back = sheet('The Willow Mother\'s Bower').exits.find(x => x.id === 'back-' + pid('The Willow Mother\'s Bower')).bearing;
  reveal(w, 'the marsh path', other(back)); assert.equal(rec('the marsh path').bearing, back);
});

test('the cap: items are left out from the end, the cut is said with its count, the lines stay whole, and a record cut from the lines stays in the player\'s list', () => {
  const entry = (i, on) => ({ handle: 'm' + (100 + i), name: 'a thing with a long descriptive name number ' + i, bearing: 'NE', on: !!on, as: on ? 'f' + i : null, known: null, enter: false, entrance: false, from: null, joins: [] });
  const V = { place: { name: 'The Wide Field', kind: 'country', ground: 'heath', inside: null, chamber: false, drawn: true }, ways: [entry(1), entry(2)], things: [], joined: [], elsewhere: [] };
  for (let i = 3; i < 40; i++) V.things.push(entry(i, true)); for (let i = 0; i < 20; i++) V.elsewhere.push({ name: 'Far Place ' + i, bearing: 'S' });
  const T = moduleMapGmText(V), printed = (T.block.match(/\bm1[0-9][0-9] /g) || []).length, cut = /\(Cut to fit: (\d+) more of what the module declares are not listed this turn\.\)\n/.exec(T.block);
  assert.ok(T.block.length <= MODULE_MAP_BLOCK_CAP, 'within the cap: ' + T.block.length); assert.ok(T.block.length > MODULE_MAP_BLOCK_CAP - 250, 'and filled to it');
  assert.ok(cut, 'the cut is said'); assert.equal(printed + Number(cut[1]), 39 + MODULE_MAP_ELSEWHERE_MAX, 'every item is printed or counted: ' + printed + ' + ' + cut[1]);
  assert.ok(T.block.indexOf('Elsewhere') < 0, 'the far places go first'); assert.ok(T.block.indexOf(MODULE_MAP_BLOCK_HEAD) === 0 && T.block.slice(-MODULE_MAP_BLOCK_FOOT.length) === MODULE_MAP_BLOCK_FOOT, 'the head and the closing line stand');
  assert.ok(/\.\n\(Cut to fit/.test(T.block), 'cut at an item, never inside one');
  assert.equal(Object.keys(T.listed).length, printed - 2, 'the records listed are exactly the printed ones'); assert.ok(!T.listed.f39 && T.listed.f3, 'a record that was cut is not called listed, so the player\'s list keeps it');
  // one too many: said in the singular; nothing cut: nothing said; at most twelve far places
  V.things = []; V.elsewhere = V.elsewhere.slice(0, 14); const few = moduleMapGmText(V);
  assert.ok(few.block.indexOf('Cut to fit') < 0); assert.equal((few.block.match(/Far Place/g) || []).length, MODULE_MAP_ELSEWHERE_MAX, 'the twelve nearest');
  assert.equal(MODULE_MAP_BLOCK_CAP, 1600);
});

test('the rule and the bytes: with a module\'s map the GM gets the module\'s rule in place of one sentence; without one the prompt is today\'s; the cached half is the same with a map and without', () => {
  begin(fresh(), true); const withMap = buildSysPrompt(), store = worldState.atlas.module;
  assert.ok(withMap.volatile.indexOf(MODULE_MAP_RULE) > 0, 'the module\'s rule'); assert.ok(withMap.volatile.indexOf('a generated layout never overrules the story') < 0, 'in place of the sentence it replaces');
  assert.ok(withMap.volatile.indexOf(block()) > 0, 'the lines ride the half that is not cached'); assert.ok(withMap.stable.indexOf('MODULE MAP') < 0 && withMap.stable.indexOf('THE MODULE\'S MAP') < 0, 'and never the cached half');
  assert.ok(MODULE_MAP_RULE.indexOf('never state another direction for a listed thing or way') > 0 && MODULE_MAP_RULE.indexOf('[MAP_REVEAL:<its handle>|the name the party learns|<its listed direction, or unknown where none is listed>|observed]') > 0 && MODULE_MAP_RULE.indexOf('keep it out of the narration and the buttons until then') > 0 && MODULE_MAP_RULE.indexOf('A place named under Elsewhere has no handle') > 0);
  // the same campaign with the record taken away: the cached half does not move, and the rest is the story-led prompt
  delete worldState.atlas.module; const without = buildSysPrompt();
  assert.equal(without.stable, withMap.stable, 'the cached half, byte for byte');
  assert.ok(without.volatile.indexOf('PUBLIC MAP DISCLOSURES: world facts and accepted changes constrain the map; a generated layout never overrules the story.\n') > 0); assert.ok(without.volatile.indexOf('MODULE MAP') < 0);
  assert.equal(lines(), null, 'no record, no lines'); worldState.atlas.module = store;
  // a campaign begun with no module\'s map: nothing of this build is in its prompt, and the player\'s block is the one function for both
  begin(fresh(false), true); reveal('new', 'a leaning signpost', 'SE'); const plain = buildSysPrompt();
  assert.equal(lines(), null); assert.ok(plain.volatile.indexOf('MODULE') < 0, 'no word of a module'); assert.ok(plain.volatile.indexOf(atlasKnowledgePlayerBlock() + 'PUBLIC MAP DISCLOSURES: world facts and accepted changes constrain the map; a generated layout never overrules the story.\n') > 0, 'the player\'s block and the rule, as before');
  assert.equal(asked, 0);
});

test('a slip: a direction the GM states against the map files the map\'s, is counted once the turn\'s record is installed, and arms one note; unknown, the reader of the narration, an author\'s mark and a thing of a mine are no slip; a refused turn counts nothing', () => {
  begin(fresh(m => { Object.assign(m.things.find(t => t.name === 'Mossy stones'), { known: 'arrival', src: { by: 'author' } }); }), true); const stones = tid('Mossy stones');
  moduleMapMarksSettle(); assert.equal(worldState.atlas.module.slips, undefined, 'an author\'s mark is no slip'); assert.equal(worldState.mapSlipPing, undefined);
  go('[LOCATION:The Ironwood Heart]'); const court = tid('public court'), cb = mapBearing('The Ironwood Heart', 'public court'), wrong = other(cb);
  reveal(court, 'the public court', 'unknown'); assert.equal(worldState.atlas.module.slips, undefined, 'unknown is no slip: the map fills it in');
  reveal(court, 'the public court', cb); assert.equal(worldState.atlas.module.slips, undefined, 'the map\'s own direction is no slip');
  // the slip, by the handle
  reveal(court, 'the public court', wrong);
  assert.equal(rec('the public court').bearing, cb, 'nothing moved'); assert.deepEqual(worldState.atlas.module.slips, { [court]: 1 }, 'counted in the record, by the declared id');
  assert.deepEqual(worldState.mapSlipPing, { turn: worldState.turn, slips: [{ label: 'the public court', wrote: wrong, map: cb }] }, 'the note is armed with what the GM wrote and what the map has');
  assert.equal(ModuleMap.stamp({ name: worldState.atlas.module.name, startingLocation: worldState.atlas.module.start, startingRegion: worldState.atlas.module.title, moduleMap: worldState.atlas.module.map }), worldState.atlas.module.stamp, 'the count is no part of the stamp'); assert.equal(moduleMapHeal(worldState, 'test'), null, 'and the load door keeps the record');
  // by the record\'s own handle and by the exact name: the same thing, the same count
  delete worldState.mapSlipPing; reveal(rec('the public court').id, 'the public court', wrong); assert.deepEqual(worldState.atlas.module.slips, { [court]: 2 });
  // the reader of the narration is not policed
  const halls = tid('living halls'), hb = mapBearing('The Ironwood Heart', 'living halls'), raw = 'The living halls rise to the ' + DIR[other(hb)] + ', grown rather than built.';
  const src = atlasExtractionSource(raw), p = atlasExtractionPrepare(src, [{ source: 's1', mode: 'observed', label: 'living halls', quote: 'The living halls rise to the ' + DIR[other(hb)], bearing: other(hb), bearingQuote: 'to the ' + DIR[other(hb)] }], geo(), { commit: 'read-1', turn: worldState.turn, explicit: [] });
  assert.equal(p.ok, true, p.reason); memory.map.geography = p.state; assert.equal(rec('living halls').bearing, hb); assert.equal(prov(rec('living halls')), 'module:' + halls); assert.deepEqual(moduleMapSlipsFile(undefined), []); assert.deepEqual(worldState.atlas.module.slips, { [court]: 2 }, 'prose with no tag is not policed: a step with no commit token keeps no slip');
  // a refused turn counts nothing: one bad directive beside the slip refuses the turn\'s declarations
  const walks = tid('suspended walks'), wb = mapBearing('The Ironwood Heart', 'suspended walks'), before = JSON.stringify(worldState.atlas.module.slips); delete worldState.mapSlipPing;
  const refused = commit('[MAP_REVEAL:' + walks + '|the suspended walks|' + other(wb) + '|observed] [MAP_REVEAL:f999|a thing that is not there|N|observed]');
  assert.ok(refused.refusal, 'the turn\'s declarations were refused'); assert.equal(JSON.stringify(worldState.atlas.module.slips), before, 'and nothing was counted'); assert.equal(worldState.mapSlipPing, undefined);
  // the next commit does not inherit the refused one\'s slip
  reveal('new', 'a rope bridge', 'S'); assert.equal(JSON.stringify(worldState.atlas.module.slips), before); assert.equal(worldState.mapSlipPing, undefined);
  // a thing of a joined mine has a chamber, not a direction: whatever the GM states is no slip
  go('[LOCATION:The Old Mine Road]'); go('[LOCATION:The Down Below]'); reveal(tid('central haulage chamber'), 'a wide chamber', 'N');
  assert.equal(JSON.stringify(worldState.atlas.module.slips), before); assert.equal(asked, 0);
});

test('two notes for one thing, then the Console once, then only the count; the note is one shot, silent in combat, registered, and says what the GM wrote in the GM\'s own words', () => {
  begin(fresh(), true); go('[LOCATION:The Ironwood Heart]'); const court = tid('public court'), cb = mapBearing('The Ironwood Heart', 'public court'), wrong = other(cb);
  reveal(court, 'a mossy court', wrong);
  // silent in combat: the latch waits
  worldState.combat = { round: 1, foes: [] }; assert.equal(buildMapSlipNote(), ''); assert.ok(worldState.mapSlipPing, 'the latch waits out the fight'); worldState.combat = null;
  const note = buildMapSlipNote();
  assert.equal(note, '[ENGINE NOTE - MAP CORRECTION (not a player action): your last response placed "a mossy court" to the ' + DIR[wrong] + ' (the module\'s map has it to the ' + DIR[cb] + '). The module\'s map is the authority for what it lists, and nothing moved: the player\'s map shows it where the module\'s map has it. Narrate to the module\'s map from here on, and in a MAP_REVEAL write a listed thing\'s listed direction, or unknown. Never mention this note.]\n');
  assert.ok(note.indexOf('public court') < 0, 'the GM\'s own label, never the map\'s name'); assert.equal(worldState.mapSlipPing, undefined); assert.equal(buildMapSlipNote(), '', 'one shot');
  assert.ok(NOTE_BUILDERS.indexOf(buildMapSlipNote) === NOTE_BUILDERS.indexOf(buildNameSlipNote) + 1 && NOTE_SHAPES.buildMapSlipNote && NOTE_SHAPES.buildMapSlipNote.combat === 'silent' && NOTE_LATCH_FIELDS.indexOf('mapSlipPing') >= 0, 'registered beside the name correction, its latch restored when a call dies');
  // the second slip: a second note. The third: the Console, once, and no note. The fourth: only the count
  reveal(court, 'a mossy court', wrong); assert.ok(worldState.mapSlipPing, 'a second note'); delete worldState.mapSlipPing; said.length = 0;
  reveal(court, 'a mossy court', wrong); assert.equal(worldState.mapSlipPing, undefined, 'no third note');
  assert.deepEqual(said.filter(s => /keeps placing/.test(s)), ['Map: the GM keeps placing "a mossy court" elsewhere than the module\'s map has it. It stays where the map has it, and no more corrections are sent for it']); said.length = 0;
  reveal(court, 'a mossy court', wrong); assert.equal(worldState.mapSlipPing, undefined); assert.deepEqual(said.filter(s => /keeps placing/.test(s)), [], 'said once'); assert.deepEqual(worldState.atlas.module.slips, { [court]: 4 }, 'still counted');
  assert.equal(MODULE_MAP_SLIP_NOTES, 2);
  // two things in one turn: one note for both; a note that waited is carried with the new one; never more than four
  const halls = tid('living halls'), hb = mapBearing('The Ironwood Heart', 'living halls'), walks = tid('suspended walks'), wb = mapBearing('The Ironwood Heart', 'suspended walks');
  commit('[MAP_REVEAL:' + halls + '|the halls|' + other(hb) + '|observed] [MAP_REVEAL:' + walks + '|the walks|' + other(wb) + '|observed]');
  assert.deepEqual(worldState.mapSlipPing.slips.map(s => s.label), ['the halls', 'the walks']);
  const both = buildMapSlipNote(); assert.ok(both.indexOf('"the halls" to the ' + DIR[other(hb)] + ' (the module\'s map has it to the ' + DIR[hb] + '); "the walks" to the ') > 0 && both.indexOf('shows each where') > 0, both);
  worldState.mapSlipPing = { turn: 1, slips: [{ label: 'a', wrote: 'N', map: 'S' }, { label: 'b', wrote: 'N', map: 'S' }, { label: 'c', wrote: 'N', map: 'S' }, { label: 'the halls', wrote: 'N', map: 'S' }, { label: 'd', wrote: 'N', map: 'S' }] };
  reveal(halls, 'the halls', other(hb)); assert.deepEqual(worldState.mapSlipPing.slips.map(s => s.label), ['b', 'c', 'd', 'the halls'], 'a note that waited is carried; one line for one label, the newest; four at most'); assert.equal(worldState.mapSlipPing.slips[3].map, hb);
  // a campaign whose map was set aside sends no note
  worldState.mapSlipPing = { turn: 1, slips: [{ label: 'x', wrote: 'N', map: 'S' }] }; const kept = worldState.atlas.module; delete worldState.atlas.module; assert.equal(buildMapSlipNote(), ''); worldState.atlas.module = kept;
  assert.equal(moduleMapSlipNoteText({ slips: [{ label: 'x', wrote: 'up', map: 'S' }, null] }), '', 'a slip that cannot be read is left out');
});

test('hearsay: a declared place of the world told of with another direction than the region\'s is a slip like any other, and takes the region\'s direction', () => {
  begin(fresh(), true); const s = worldState.atlas.module, far = TnDMaps.geom.bearing(s.spots[pid('The Boundary Clearing')], s.spots[pid('The Down Below')]).name;
  assert.ok(block().indexOf('Elsewhere on this map, from here: The Down Below, ' + far + '.') > 0, 'the GM is told where it lies');
  reveal('new', 'The Down Below', other(far), 'reported');
  assert.equal(rec('The Down Below').bearing, far, 'the region\'s direction is filed'); assert.deepEqual(s.slips, { [pid('The Down Below')]: 1 }, 'counted by the place\'s id');
  assert.deepEqual(worldState.mapSlipPing.slips, [{ label: 'The Down Below', wrote: other(far), map: far }]);
  delete worldState.mapSlipPing; const twice = commit('[MAP_REVEAL:new|the Down Below mine|' + other(far) + '|reported] [MAP_REVEAL:new|Down Below|' + other(far) + '|reported] [MAP_REVEAL:new|The  Down  Below!|' + other(far) + '|reported]');
  assert.equal(twice.refusal, null, JSON.stringify(twice.refusal)); assert.ok(rec('Down Below') && rec('The  Down  Below!'), 'the fixture: two records that name the one place'); assert.deepEqual(s.slips, { [pid('The Down Below')]: 2 }, 'one turn counts one slip for one place, however often it names it');
  // from the Heart the marsh is no way out: told of with no direction it takes the region's, and that is no slip
  go('[LOCATION:The Ironwood Heart]'); delete worldState.mapSlipPing; reveal('new', 'the Twilight Marsh', 'unknown', 'reported');
  assert.equal(rec('the Twilight Marsh').bearing, TnDMaps.geom.bearing(s.spots[pid('The Ironwood Heart')], s.spots[pid('The Twilight Marsh')]).name); assert.equal(worldState.mapSlipPing, undefined, 'unknown is no slip'); assert.deepEqual(Object.keys(s.slips), [pid('The Down Below')]);
});

test('a place the map does not declare and a place it does not draw say so; lines that cannot be built are said once and the GM gets today\'s rule', () => {
  begin(fresh(), true); go('[LOCATION:A Roadside Camp]');
  assert.equal(block(), MODULE_MAP_BLOCK_HEAD + 'You stand in a place this module\'s map does not declare: nothing of it is listed, and the story decides what is here.\n\n'); assert.deepEqual(Object.keys(lines().listed), []);
  assert.ok(atlasKnowledgePrompt().indexOf(MODULE_MAP_RULE) > 0, 'the rule stands everywhere in the campaign');
  // a settlement with streets is not drawn by the map: its ways are listed, its things are not
  begin(fresh(m => { m.places.find(p => p.name === 'The Ironwood Heart').form = 'streets'; }), true); go('[LOCATION:The Ironwood Heart]');
  assert.ok(sheet('The Ironwood Heart').skipped, 'the fixture: the map does not draw this place');
  assert.ok(block().indexOf('You stand in The Ironwood Heart: a settlement, forest.\nThe module\'s map does not draw the inside of this place: the story decides what is in it.\nWays out: ' + wid('The Boundary Clearing', 'The Ironwood Heart') + ' The Boundary Clearing, E (on the player\'s map).\n') > 0, block());
  assert.ok(block().indexOf('public court') < 0 && block().indexOf('Here:') < 0, 'its things have no position: not listed');
  // a place inside another with no way row: the way back out is listed with no handle, where its own sheet drew it
  begin(fresh(m => { m.ways = m.ways.filter(w => !(w.to === m.places.find(p => p.name === 'The Willow Mother\'s Bower').id || w.from === m.places.find(p => p.name === 'The Willow Mother\'s Bower').id)); }), true); go('[LOCATION:The Twilight Marsh]'); go('[SUBLOCATION:The Willow Mother\'s Bower]');
  const out = sheet('The Willow Mother\'s Bower').exits.find(x => x.id === 'back-' + pid('The Willow Mother\'s Bower')).bearing; assert.ok(/^(N|NE|E|SE|S|SW|W|NW)$/.test(out));
  assert.equal(row('Ways out'), 'Ways out: the way back out to The Twilight Marsh, ' + out + '.'); assert.ok(!/\bm[1-9][0-9]* The Twilight Marsh/.test(block()), 'no handle is offered for it');
  // the record cannot be read: said once however often the prompt is built, no lines, and the story-led rule
  begin(fresh(), true); worldState.atlas.module.stamp = 'tampered'; said.length = 0;
  assert.equal(lines(), null); const p = atlasKnowledgePrompt(); atlasKnowledgePrompt();
  assert.ok(p.indexOf('a generated layout never overrules the story') > 0 && p.indexOf('MODULE MAP') < 0, 'today\'s prompt for that turn');
  assert.equal(said.filter(s => /could not be told of the module's map/.test(s)).length, 1, 'said once: ' + said.join(' / '));
});

test('the load door reads the count of slips on its own: one it cannot read is dropped and said, and the map stays; one it can read is kept', () => {
  begin(fresh(), true); const s = worldState.atlas.module, court = tid('public court');
  s.slips = { [court]: 3, [pid('The Down Below')]: 1 }; said.length = 0; assert.equal(moduleMapHeal(worldState, 'test'), null); assert.deepEqual(s.slips, { [court]: 3, [pid('The Down Below')]: 1 }); assert.deepEqual(said, []);
  for (const bad of [{ m999: 1 }, { [court]: 0 }, { [court]: 1.5 }, { [court]: '2' }, [], 'many']) {
    s.slips = bad; said.length = 0; assert.equal(moduleMapHeal(worldState, 'test'), null, 'the map is not set aside for its count');
    assert.ok(worldState.atlas.module === s && !('slips' in s), 'the count is dropped: ' + JSON.stringify(bad)); assert.deepEqual(said, ['Map: the module\'s map kept a count of corrections that could not be read; the count starts again']);
  }
  // counting starts again on the next slip
  go('[LOCATION:The Ironwood Heart]'); reveal(court, 'the court', other(mapBearing('The Ironwood Heart', 'public court'))); assert.deepEqual(s.slips, { [court]: 1 });
});

test('one caller each: the reader that returns every name is called by the lines alone, the lines by the GM\'s prompt alone, the count by the turn\'s commit alone; the game loads the file where it loads the store', () => {
  const cp = require('child_process'), tracked = cp.execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(f => /^[^/]+\.js$/.test(f) && fs.existsSync(path.join(ROOT, f)));
  const code = f => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''), who = name => tracked.filter(f => new RegExp('\\b' + name + '\\b').test(code(f))).sort();
  assert.ok(tracked.indexOf('module-map-block.js') >= 0 && tracked.length > 80, 'the scan sees the game');
  assert.deepEqual(who('moduleMapGmView'), ['module-map-block.js', 'module-map-play.js'], 'the one reader of hidden names: defined in the store, called by the lines');
  assert.deepEqual(who('moduleMapGmLines'), ['atlas-knowledge.js', 'module-map-block.js'], 'the lines: called by the GM\'s prompt');
  assert.deepEqual(who('moduleMapGmText'), ['module-map-block.js']); assert.deepEqual(who('moduleMapSlipsFile'), ['atlas-knowledge.js', 'module-map-play.js']); assert.deepEqual(who('moduleMapSlipNoteText'), ['api.js', 'module-map-block.js']);
  assert.deepEqual(who('MODULE_MAP_RULE'), ['module-map-block.js'], 'the rule reaches the prompt through the lines');
  const ak = code('atlas-knowledge.js'); assert.equal(ak.split('moduleMapGmLines').length - 1, 2, 'one call (and its guard) in the GM\'s prompt'); assert.ok(/function atlasKnowledgePrompt\(\)\{[^}]*moduleMapGmLines\(\)/.test(ak), 'inside atlasKnowledgePrompt');
  assert.ok(/atlasKnowledgePlayerBlock\(\)/.test(code('api.js')) && !/atlasKnowledgePlayerBlock\([^)]/.test(code('api.js')), 'Table Talk asks the player\'s block with no argument');
  assert.equal(code('module-map-play.js').split('moduleMapSlipNoted(').length - 1, 3, 'two places notice a slip, one function keeps it');
  const html = read('index.html'), sw = read('sw.js'), man = read('dev/engine-manifest.js');
  assert.ok(html.indexOf('<script src="module-map-play.js"></script>\n<script src="module-map-block.js"></script>') > 0 && sw.indexOf('"/module-map-block.js",') > 0 && man.indexOf('"module-map-block.js"') > 0);
});

(async function () {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #806 map gm ' + name); } catch (e) { failed++; console.error('FAIL #806 map gm ' + name + ': ' + e.message); if (process.env.TRACE) console.error(e.stack); }
  }
  if (only && !count && !failed) { console.error('matched 0 tests'); process.exit(1); }
  console.log(count + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
})();
