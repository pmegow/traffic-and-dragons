// dev/tests-806-module-map-play.js — #806, the game side, step 1: BEGIN AND THE STORE (module-map-play.js). An
// approved map in the blueprint is copied into the campaign with no model call; what the module puts inside what is
// filed; a record that no longer matches its stamp is set aside at the load door; a place the map puts inside another
// arrives where the map has it. Everything is behind MODULE_MAP_IN_PLAY, which is off.
//   node dev/tests-806-module-map-play.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path'), cp = require('child_process');
const log = console.log; console.log = function () {}; const warns = []; console.warn = function () { warns.push(Array.prototype.join.call(arguments, ' ')); };
const engine = require('./load-engine.js'); engine.loadEngine('game.js'); console.log = log;
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const RAW = read('samples/the_silence_between_leaves.blueprint'), FIXTURE = read('dev/fixture-806-silence-map.json');
const tests = []; function test(name, fn) { tests.push([name, fn]); }
function fresh(withMap) { const bp = JSON.parse(RAW); if (withMap !== false) bp.moduleMap = JSON.parse(FIXTURE); return bp; }
const said = []; global.showToast = function (m) { said.push(String(m)); };
let asked = 0; global.callGM = function () { asked++; throw new Error('a model was called'); };
// BEGIN, as startGame runs it (the source test below holds startGame to this order)
function begin(bp, on) {
  engine.makeTestWorld(); said.length = 0; asked = 0; MODULE_MAP_IN_PLAY = !!on;
  bp = normalizeBlueprint(bp);
  const admitted = moduleMapAdmit(bp);
  applyBlueprint(bp);
  if (admitted && admitted.ok) moduleMapFileInside(admitted.store);
  startNodeStamp();
  atlasCreate(null, { knowledge: true }); atlasFollow(); moduleMapInstall(admitted);
  MODULE_MAP_IN_PLAY = false; begin.bp = bp;
  return admitted;
}
const snapshot = () => ({ world: JSON.stringify(Object.assign({}, worldState, { atlas: Object.assign({}, worldState.atlas, { seed: 0, zones: 0, at: 0, publicPlaces: 0 }) })), memory: JSON.stringify(memory), prompt: JSON.stringify(buildSysPrompt()) });
const lines = () => said.filter(s => /^Map: /.test(s));
const idOf = (bp, name) => bp.moduleMap.places.find(p => p.name === name).id;
function moduleMapAdmitFor(bp) { MODULE_MAP_IN_PLAY = true; try { const a = moduleMapAdmit(normalizeBlueprint(bp)); assert.equal(a.ok, true); return a.store; } finally { MODULE_MAP_IN_PLAY = false; } }

test('the switch is off: a blueprint that carries an approved map begins exactly as one that carries none', () => {
  assert.equal(MODULE_MAP_IN_PLAY, true, 'the build ships with admission on since v1.1526');
  const a = begin(fresh(), false); const withMap = snapshot(); assert.deepEqual([a.ok, a.quiet], [false, true]); assert.equal(moduleMapStore(), null); assert.deepEqual(lines(), [], 'and nothing is said');
  begin(fresh(false), false); const without = snapshot();
  assert.ok(withMap.prompt.length > 1000 && withMap.world.length > 1000, 'the comparison is over a real world and prompt');
  assert.equal(withMap.world, without.world, 'the same world'); assert.equal(withMap.memory, without.memory, 'the same memory'); assert.equal(withMap.prompt, without.prompt, 'the same prompt, both halves');
  const none = begin(fresh(false), true); assert.deepEqual([none.ok, none.quiet], [false, true], 'switched on, a blueprint with no map says nothing'); assert.deepEqual(lines(), []);
  assert.equal(snapshot().prompt, without.prompt, 'and begins as it always did');
});

test('an approved map is copied into the campaign: the facts, the stamp, the kept spots; one line is said; no model is called', () => {
  const bp = fresh(), a = begin(bp, true), s = moduleMapStore(), plan = ModuleMapLayout.plan(normalizeBlueprint(fresh()));
  assert.equal(a.ok, true); assert.ok(s, 'the campaign carries the record'); assert.equal(asked, 0, 'Begin called no model for the map');
  assert.deepEqual(Object.keys(s).sort(), ['lib', 'map', 'name', 'spots', 'stamp', 'start', 'title', 'v']);
  assert.deepEqual(s.map, JSON.parse(FIXTURE), 'the facts as approved, quotes included'); assert.notEqual(s.map, begin.bp.moduleMap, 'a copy: the object of the blueprint Begin was handed is not shared'); assert.deepEqual(s.map, begin.bp.moduleMap);
  assert.deepEqual([s.v, s.start, s.title, s.name, s.lib], [1, 'The Boundary Clearing', 'The Tanglewood Borderlands', 'The Silence Between Leaves', TnDMaps.VERSION]);
  assert.equal(s.stamp, ModuleMap.stamp(bp)); assert.equal(s.stamp, JSON.parse(FIXTURE).approved);
  assert.deepEqual(Object.keys(s.spots), plan.region.order, 'a kept spot for every place the layout set'); for (const k of plan.region.order) assert.deepEqual(s.spots[k], plan.region.spots[k].at);
  assert.deepEqual(lines(), ['Map: this campaign uses the module\'s map. All 10 of its places are on it.'], 'the one line: a place inside another is on the map with the place it lies in');
  // a map that leaves a place of the world with no way back to the start: it and what lies inside it are named
  { const cut = fresh(), road = idOf(cut, 'The Old Mine Road'), mineId = idOf(cut, 'The Down Below'); cut.moduleMap.ways = cut.moduleMap.ways.filter(w => w.to !== road && w.to !== mineId); cut.moduleMap.things.forEach(t => { delete t.leads; }); cut.moduleMap.approved = ModuleMap.stamp(cut);
    assert.equal(begin(cut, true).ok, true); assert.deepEqual(lines(), ['Map: this campaign uses the module\'s map. 6 of its 10 places are on it; 4 stay story-led.'], 'counted, never named: a place the party has not seen is not put on screen at turn 0 (review 2026-12-01, finding 8)'); begin(bp, true); }
  assert.equal(moduleMapProblem(s), '');
  // the campaign's plan is the author's plan: the same region and the same sheets
  const mine = moduleMapPlan(); assert.equal(mine.ok, true); assert.deepEqual(mine.region.params, plan.region.params);
  for (const k of Object.keys(plan.sheets)) assert.deepEqual(mine.sheets[k].params || mine.sheets[k].skipped, plan.sheets[k].params || plan.sheets[k].skipped, 'sheet ' + k);
  assert.equal(moduleMapPlan(), mine, 'worked out once for the record');
});

test('a map that is not used is said with its reason, and the campaign begins story-led: unapproved, stale, an unknown format, unreadable', () => {
  const story = () => { assert.equal(moduleMapStore(), null); assert.ok(!('module' in worldState.atlas)); assert.ok(worldState.atlas.knowledge === 1, 'the public map is there as for any campaign'); assert.equal(asked, 0); };
  const un = fresh(); delete un.moduleMap.approved; assert.equal(begin(un, true).ok, false); story();
  assert.deepEqual(lines(), ['Map: this module\'s map is not used: its map is not approved by its author. The campaign plays story-led.']);
  const stale = fresh(); stale.locations.find(l => l.name === 'The Boundary Clearing').description = 'A clearing.'; assert.equal(begin(stale, true).ok, false); story();
  assert.equal(lines()[0], 'Map: this module\'s map is not used: its map was approved before the module\'s text changed. The campaign plays story-led.', 'the reason, without the checker\'s line: that names rows of the map (review 2026-12-01, finding 8)');
  const newer = fresh(); newer.moduleMap.v = 2; assert.equal(begin(newer, true).ok, false); story(); assert.match(lines()[0], /its map is of a format this build does not know/);
  const broken = fresh(); broken.moduleMap = { v: 1, seed: 's', next: 1, places: null }; assert.equal(begin(broken, true).ok, false); story(); assert.equal(lines().length, 1);
  const junk = fresh(); junk.moduleMap = 'a map'; assert.equal(begin(junk, true).ok, false); story(); assert.match(lines()[0], /of a format this build does not know/);
  // an error inside is caught: it is a reason, never a throw out of Begin
  const trap = fresh(); Object.defineProperty(trap.moduleMap, 'places', { get() { throw new Error('boom'); } }); MODULE_MAP_IN_PLAY = true;
  let caught; try { caught = moduleMapAdmit(trap); } finally { MODULE_MAP_IN_PLAY = false; }
  assert.deepEqual([caught.ok, caught.reason, caught.detail], [false, 'its map could not be read', 'boom']); said.length = 0; assert.equal(moduleMapInstall(caught), false); assert.deepEqual(lines(), ['Map: this module\'s map is not used: its map could not be read. The campaign plays story-led.']);
  const moved = fresh(); moved.startingLocation = 'The Waystone Arch'; assert.equal(begin(moved, true).ok, false); story(); assert.match(lines()[0], /not approved by its author/, 'another starting place is another drawing: the approval does not cover it');
});

test('what the module puts inside what is filed at Begin: the seed moves under its parent with its description, and a start inside a place is entered as one', () => {
  const bp = fresh(); begin(bp, true); const nodes = memory.map.nodes, desc = n => bp.locations.find(l => l.name === n).description;
  for (const [child, parent] of [['The Iron Cells', 'The Down Below'], ['The Counterfeit Workshop', 'The Down Below'], ['Reedglass Keep', 'The Twilight Marsh'], ['The Willow Mother\'s Bower', 'The Twilight Marsh']]) {
    const n = nodes[parent + '|' + child]; assert.ok(n, child + ' is filed under ' + parent); assert.equal(n.parent, parent); assert.equal(n.description, desc(child), 'with the module\'s own paragraph'); assert.equal(n.blueprintSeeded, true);
    assert.ok(!nodes[child], 'and is no longer a place of the world'); assert.ok(!memory.locations[child]);
  }
  for (const w of ['The Boundary Clearing', 'The Ironwood Heart', 'The Twilight Marsh', 'The Old Mine Road', 'The Down Below', 'The Waystone Arch']) assert.ok(nodes[w] && !nodes[w].parent, w + ' stays a place of the world');
  assert.deepEqual([worldState.world.location, worldState.world.sublocation || null], ['The Boundary Clearing', null]);
  const inner = fresh(); inner.startingLocation = 'Reedglass Keep'; inner.moduleMap.approved = ModuleMap.stamp(inner); assert.equal(begin(inner, true).ok, true);
  assert.deepEqual([worldState.world.location, worldState.world.sublocation], ['The Twilight Marsh', 'Reedglass Keep'], 'the party starts in the keep, in the marsh');
  assert.equal(moduleMapPlaceId(atlasKnowledgeContext()), idOf(inner, 'Reedglass Keep'));
  // a place the story has already made its own is never moved: only the blueprint's untouched seed is
  begin(fresh(), false); const store = moduleMapAdmitFor(fresh()); memory.map.nodes['The Iron Cells'].visits = 1; memory.map.nodes['Reedglass Keep'].parent = 'Somewhere';
  assert.equal(moduleMapFileInside(store), 2, 'the two untouched seeds'); assert.ok(memory.map.nodes['The Iron Cells'] && !memory.map.nodes['The Down Below|The Iron Cells'], 'a visited place stays where the story put it'); assert.ok(memory.map.nodes['Reedglass Keep'] && !memory.map.nodes['The Twilight Marsh|Reedglass Keep']);
  assert.ok(memory.map.nodes['The Down Below|The Counterfeit Workshop'] && memory.map.nodes['The Twilight Marsh|The Willow Mother\'s Bower']);
  assert.equal(moduleMapFileInside(store), 0, 'and filing twice moves nothing more');
  // story-led (the switch off): nothing is moved
  begin(fresh(), false); assert.ok(memory.map.nodes['The Iron Cells'] && !memory.map.nodes['The Down Below|The Iron Cells']);
});

test('a place the map puts inside another arrives where the map has it, whichever tag names it and wherever the party stands', () => {
  const at = () => [worldState.world.location, worldState.world.sublocation || null], go = (loc, sub) => { worldState.world.location = loc; worldState.world.sublocation = sub || null; };
  const worlds = () => Object.keys(memory.map.nodes).filter(k => !memory.map.nodes[k].parent).sort();
  begin(fresh(), true); const before = worlds();
  go('The Down Below'); applyMuts('You duck inside. [SUBLOCATION:The Iron Cells]'); assert.deepEqual(at(), ['The Down Below', 'The Iron Cells']); assert.equal(memory.map.nodes['The Down Below|The Iron Cells'].visits, 1);
  go('The Down Below'); applyMuts('[LOCATION:The Iron Cells]'); assert.deepEqual(at(), ['The Down Below', 'The Iron Cells'], 'named as a place of the world from its own parent: it is entered, not refused'); assert.ok(!(worldState.locationTwinConflicts || []).length);
  go('The Old Mine Road'); applyMuts('The ruts lead down. [LOCATION:The Iron Cells]'); assert.deepEqual(at(), ['The Down Below', 'The Iron Cells'], 'from elsewhere: the party arrives in the mine, in the cells');
  go('The Boundary Clearing'); applyMuts('[SUBLOCATION:Reedglass Keep]'); assert.deepEqual(at(), ['The Twilight Marsh', 'Reedglass Keep'], 'a sub-location named from the wrong place: the marsh it stands in, then the keep');
  go('The Boundary Clearing'); applyMuts('[LOCATION:the willow mother\'s bower]'); assert.deepEqual(at(), ['The Twilight Marsh', 'The Willow Mother\'s Bower'], 'case and a leading article are folded, nothing looser');
  assert.deepEqual(worlds(), before, 'and no twin of a place inside was made a place of the world');
  assert.ok(!memory.map.nodes['The Boundary Clearing|Reedglass Keep'], 'nor filed under the place the tag stood in');
  go('The Boundary Clearing'); applyMuts('[LOCATION:The Twilight Marsh]'); assert.deepEqual(at(), ['The Twilight Marsh', null], 'a place of the world is a place of the world');
  go('The Down Below'); applyMuts('[SUBLOCATION:The Flooded Stope]'); assert.deepEqual(at(), ['The Down Below', 'The Flooded Stope'], 'a place the story makes is the story\'s, as always');
  assert.equal(moduleMapPlaceCanon('The Iron Cell'), null); assert.equal(moduleMapPlaceCanon('The Down Below'), null);
  assert.deepEqual(moduleMapPlaceCanon('reedglass keep'), { world: 'The Twilight Marsh', sub: 'Reedglass Keep', key: 'The Twilight Marsh|Reedglass Keep' });
  memory.map.nodes['Reedglass Keep'] = newMapNode(3, null, { visits: 1 }); assert.equal(moduleMapPlaceCanon('Reedglass Keep'), null, 'a real place of the world of that name, made by the story, wins'); delete memory.map.nodes['Reedglass Keep'];
  // story-led: the same tags do what they always did
  begin(fresh(), false); go('The Boundary Clearing'); applyMuts('[SUBLOCATION:Reedglass Keep]'); assert.deepEqual(at(), ['The Boundary Clearing', 'Reedglass Keep'], 'without a module\'s map nothing is rewritten');
});

test('the load door: a record that no longer matches its stamp is set aside with its reason; a sound one and a world with none are not touched', () => {
  begin(fresh(), true); const sound = JSON.stringify(worldState.atlas.module);
  assert.equal(moduleMapHeal(worldState, 'load'), null); assert.equal(JSON.stringify(worldState.atlas.module), sound, 'a sound record is left alone');
  // through the real doors: serialize, parse, migrate
  const raw = serializeWorldState(); worldState = parseWorldState(raw); migrateWorldState(); assert.equal(JSON.stringify(worldState.atlas.module), sound, 'and survives a save and a load'); assert.equal(moduleMapProblem(moduleMapStore()), '');
  said.length = 0; worldState.atlas.module.map.things[0].name = 'Something else';
  assert.match(moduleMapHeal(worldState, 'load'), /no longer matches its own stamp/); assert.equal(moduleMapStore(), null); assert.ok(!('module' in worldState.atlas));
  assert.equal(worldState.atlas.moduleJunk.reason, 'the module\'s map no longer matches its own stamp (it was changed after the campaign began)'); assert.equal(worldState.atlas.moduleJunk.store.map.things[0].name, 'Something else', 'kept as evidence');
  assert.deepEqual(lines(), ['Map: the module\'s map was set aside: the module\'s map no longer matches its own stamp (it was changed after the campaign began). The campaign plays story-led from here.']);
  assert.equal(moduleMapHeal(worldState, 'load'), null, 'once: there is no record left to set aside');
  for (const [breakIt, why] of [[s => { s.v = 2; }, /of a format this build does not know \(2\)/], [s => { delete s.spots; }, /has no spots/], [s => { s.spots.m1 = ['x', 1]; }, /a kept spot .* cannot be read/], [s => { s.spots.m999 = [1, 1]; }, /a kept spot .* cannot be read/],
    [s => { s.map.places = 'none'; }, /is not of the format's shape/], [s => { s.start = 'The Waystone Arch'; }, /no longer matches its own stamp/], [s => { s.map.ways[0].to = 'm999'; }, /a way of the module's map does not join two of its places/],
    [s => { s.map.things[0].place = 'm999'; }, /a thing of the module's map stands in none of its places/], [s => { delete s.lib; }, /lacks a field/]]) {
    begin(fresh(), true); breakIt(worldState.atlas.module); assert.match(moduleMapHeal(worldState, 'load') || '', why, 'set aside for its own reason: ' + breakIt); assert.equal(moduleMapStore(), null);
  }
  begin(fresh(), true); migrateWorldState(); assert.ok(moduleMapStore(), 'the load door runs the check and passes a sound record');
  begin(fresh(), true); worldState.atlas.module.title = 'Elsewhere'; migrateWorldState(); assert.equal(moduleMapStore(), null, 'and sets aside one that is not');
  begin(fresh(false), true); const plain = JSON.stringify(worldState.atlas); assert.equal(moduleMapHeal(worldState, 'load'), null); assert.equal(JSON.stringify(worldState.atlas), plain, 'a world with no record is exactly as it was');
});

test('the switch gates admission only: a campaign that has a module\'s map keeps it, and its plan stands on the kept spots', () => {
  begin(fresh(), true); assert.equal(MODULE_MAP_IN_PLAY, false); assert.ok(moduleMapStore(), 'the record is honoured with the switch off');
  const s = worldState.atlas.module, heart = idOf(fresh(), 'The Ironwood Heart'), was = s.spots[heart].slice();
  // a kept spot stands, whatever the library would choose today: move one (and re-stamp nothing: spots are not facts)
  s.spots[heart] = [200, 200]; const raw = serializeWorldState(); worldState = parseWorldState(raw); migrateWorldState();
  const plan = moduleMapPlan(); assert.deepEqual(plan.region.spots[heart].at, [200, 200], 'the place stands on its kept spot'); assert.notDeepEqual(was, [200, 200]);
  assert.deepEqual(plan.region.params.story.places.find(p => p.id === heart).at, [200, 200]);
  delete worldState.atlas.knowledge; assert.equal(moduleMapStore(), null, 'a record is read only through the public map it belongs to');
});

test('one file reads the campaign\'s record, and Begin runs the steps in order: admit, apply, file, stamp the start, install', () => {
  const tracked = cp.execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(f => /^[^/]+\.(js|html)$/.test(f)).concat(['module-map-play.js', 'module-map-view.js']).filter((f, i, a) => a.indexOf(f) === i && fs.existsSync(path.join(ROOT, f)));
  assert.ok(tracked.indexOf('game.js') >= 0 && tracked.indexOf('atlas-public.js') >= 0 && tracked.length > 100, 'the scan sees the game');
  const code = f => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.deepEqual(tracked.filter(f => /\.js$/.test(f) && /\.module(Junk)?\b(?!\.exports)/.test(code(f))), ['module-map-play.js'], 'only the store\'s own file names the record');
  const g = read('game.js'), order = ['moduleMapAdmit(pendingBlueprint)', 'applyBlueprint(pendingBlueprint);', 'moduleMapFileInside(_moduleMap.store)', 'startNodeStamp();', 'atlasCreate(null,{knowledge:true});atlasFollow();', 'moduleMapInstall(_moduleMap)'];
  let at = g.indexOf('function startGame('); assert.ok(at >= 0);
  for (const step of order) { const next = g.indexOf(step, at); assert.ok(next > at, 'startGame runs ' + step + ' after the step before it'); at = next; }
  assert.match(read('state.js'), /moduleMapHeal\(worldState,"load"\)/, 'the load door runs the record\'s check');
  assert.match(read('index.html'), /<script src="atlas-public\.js"><\/script>\s*<script src="module-map\.js"><\/script>\s*<script src="module-map-layout\.js"><\/script>\s*<script src="module-map-view\.js"><\/script>\s*<script src="module-map-play\.js"><\/script>/, 'the game loads the four files, in this order');
});

// SAVE VERSION 15 (step 5). A campaign may carry a module's map only since this version; a build that does not know one
// must refuse it. The older build here is REAL: the last commit that wrote version 14, run from git.
test('save version 15: the last version 14 build refuses a campaign of this build at parse, load and import, before any write; this build loads a version 14 campaign and stamps it', () => {
  const vm = require('vm'), cp = require('child_process'), REF = 'b2eecc5cedf041333c7da3af0335ab502403c835';
  assert.equal(SAVE_VER, 15); begin(fresh(), true); assert.ok(moduleMapStore(), 'the fixture: a campaign that carries a module\'s map'); assert.equal(worldState.ver, 15, 'stamped at Begin');
  const payload = JSON.stringify({ worldState, memory, sessionLog }), world = serializeWorldState(); assert.equal(JSON.parse(world).ver, 15);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))), warnings = [], disk = Object.create(null);
  const old = vm.createContext({ console: { log() {}, info() {}, warn(...v) { warnings.push(v.join(' ')); }, error(...v) { warnings.push(v.join(' ')); } }, localStorage: { getItem: k => Object.prototype.hasOwnProperty.call(disk, k) ? disk[k] : null, setItem: (k, v) => { disk[k] = String(v); }, removeItem: k => { delete disk[k]; } } });
  for (const file of ['globals.js', 'helpers.js', 'state.js']) vm.runInContext(cp.execFileSync('git', ['-c', 'safe.directory=' + ROOT, 'show', REF + ':' + file], { cwd: ROOT, env, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }), old, { filename: REF.slice(0, 8) + '/' + file });
  assert.equal(old.SAVE_VER, 14, 'the older build is really the older build'); old.incomingWorld = world; old.incomingPayload = payload;
  let before = JSON.stringify(disk); assert.throws(() => vm.runInContext('parseWorldState(incomingWorld)', old), e => e.incompatible === true && /save v15/.test(e.message) && /reads v14/.test(e.message)); assert.equal(JSON.stringify(disk), before);
  disk[old.WSK] = world; disk[old.SLK] = '[]'; disk[old.MEM_KEY] = JSON.stringify(memory); before = JSON.stringify(disk);
  assert.equal(vm.runInContext('loadState()', old), false); assert.match(old.versionRefusedLoad(), /save v15/); assert.equal(JSON.stringify(disk), before, 'the older build wrote nothing over it');
  old.worldState = { sentinel: 'the older build\'s own world' }; old.memory = { sentinel: 1 }; old.sessionLog = []; const live = vm.runInContext('JSON.stringify([worldState,memory,sessionLog])', old);
  assert.throws(() => vm.runInContext('importSaveData(JSON.parse(incomingPayload))', old), /save v15/); assert.equal(vm.runInContext('JSON.stringify([worldState,memory,sessionLog])', old), live); assert.equal(JSON.stringify(disk), before);
  // the other way: a version 14 campaign with no module's map is read by this build, changed in nothing but its stamp
  begin(fresh(false), true); inventoryAdmitWorld(worldState, 'load'); worldState.ver = 14; const v14 = JSON.parse(JSON.stringify(worldState)); assert.equal(worldVersionIssue(v14), '', 'not refused');/* the test world's hero is healed first: what is measured is the version alone */
  const healed = JSON.parse(JSON.stringify(v14)); assert.equal(moduleMapHeal(healed, 'load'), null); inventoryAdmitWorld(healed, 'load'); assert.equal(healed.ver, 15, 'stamped by the load door, as at every earlier rise');
  healed.ver = 14; assert.equal(JSON.stringify(healed), JSON.stringify(v14), 'and nothing else in it moved'); assert.ok(!('module' in healed.atlas), 'a campaign begun without a module\'s map never gains one');
});

(async function () {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #806 map play ' + name); } catch (e) { failed++; console.error('FAIL #806 map play ' + name + ': ' + e.message); if (process.env.TRACE) console.error(e.stack); }
  }
  if (only && !count && !failed) { console.error('matched 0 tests'); process.exit(1); }
  console.log(count + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
})();
