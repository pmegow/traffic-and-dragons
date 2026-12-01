// dev/tests-810-home-parcel.js — #810 (owner 2026-11-30/12-01): "Play" on the Home shelf hands the blueprint to the game as
// a PARCEL in IndexedDB (blueprint-designer-parcel.js), because localStorage has no room for a blueprint with portraits
// beside the campaigns' saves. The game reads the parcel ONCE before its start-up looks at the hand-offs
// (homeParcelStage, with a time limit) and keeps it in the page; the readers then work in step, as they always did.
// The real ui-browsers.js in node, with a localStorage fake and a parcel-store fake. The page-to-page run, with the
// small store full, is in dev/tests-725-designer-drafts-browser.js (the #810 checks).
//   node dev/tests-810-home-parcel.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path'), loader = require('./load-engine.js');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const log = console.log, warned = []; console.log = function () {}; console.warn = function () { warned.push(Array.prototype.join.call(arguments, ' ')); }; console.info = function () {};
loader.loadEngine(); loader.makeTestWorld(); console.log = log; worldState.campName = 'Existing review campaign';
let mem = {};
global.localStorage = { getItem: k => Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
global.window = global;
global.document = { getElementById: () => null, createElement: () => ({ style: {}, appendChild() {}, setAttribute() {}, addEventListener() {} }), body: { appendChild() {} } };
const geval = eval; geval(read('ui-browsers.js'));
const applied = [], toasts = [], removed = []; let large = {}, answer = 'ok';
global.cs = {}; global.goStep = function () {}; global.showToast = m => { toasts.push(String(m)); };
const realApply = _applyBlueprint; _applyBlueprint = function (bp) { applied.push(bp); };
// the large store, as blueprint-designer-parcel.js answers: get, and remove(slot, at) only for the parcel that was read
global.BlueprintParcel = { create: () => ({
  get: slot => answer === 'never' ? new Promise(() => {}) : answer === 'refuses' ? Promise.reject(new Error('Fixture: store locked')) : Promise.resolve(Object.prototype.hasOwnProperty.call(large, slot) ? large[slot] : null),
  remove: (slot, at) => { removed.push([slot, at]); if (large[slot] && (at === undefined || large[slot].at === at)) delete large[slot]; return answer === 'refuses' ? Promise.reject(new Error('Fixture: store locked')) : Promise.resolve(true); }
}) };
const BP = JSON.parse(read('samples/the_silence_between_leaves.blueprint'));
const named = n => Object.assign({}, BP, { name: n });
function fresh() { mem = {}; large = {}; answer = 'ok'; applied.length = 0; toasts.length = 0; removed.length = 0; warned.length = 0; for (const k of Object.keys(_homeParcels)) delete _homeParcels[k]; busy = false; }
const tests = []; function test(name, fn) { tests.push([name, fn]); }

test('the parcel is read once before start-up: staged when it is there, and start-up goes on when there is none, when the store refuses, and when it never answers', async () => {
  fresh(); large[HOME_PENDING_BP_K] = { bp: named('From the large store'), at: Date.now() };
  assert.equal(await homeParcelStage(), true); assert.equal(_homeParcels[HOME_PENDING_BP_K].bp.name, 'From the large store'); assert.deepEqual(removed, [], 'reading it removes nothing');
  fresh(); assert.equal(await homeParcelStage(), false, 'an empty store: nothing staged'); assert.deepEqual(Object.keys(_homeParcels), []);
  fresh(); large[HOME_PENDING_BP_K] = 'not a parcel'; assert.equal(await homeParcelStage(), false, 'what is not a record with a blueprint is not staged');
  fresh(); answer = 'refuses'; assert.equal(await homeParcelStage(), false); assert.ok(warned.some(w => /the large store could not be read for a blueprint from the Home shelf: Fixture: store locked/.test(w)), 'a store that refuses is said: ' + warned.join(' | '));
  fresh(); answer = 'never'; const was = HOME_PARCEL_WAIT_MS; HOME_PARCEL_WAIT_MS = 40; const t0 = Date.now();
  // raced against a limit of the test's own, so a start-up held for ever is a failure here and not a hung run
  try { assert.equal(await Promise.race([homeParcelStage(), new Promise((yes, no) => setTimeout(() => no(new Error('start-up was held past the limit')), 800))]), false); } finally { HOME_PARCEL_WAIT_MS = was; }
  assert.ok(Date.now() - t0 < 1000, 'a store that never answers holds start-up for the limit and no longer'); assert.ok(warned.some(w => /the large store did not answer in 40 ms/.test(w)), warned.join(' | '));
  assert.equal(was, 1500, 'the limit a player waits at most');
  const keep = global.BlueprintParcel; global.BlueprintParcel = undefined; try { fresh(); assert.equal(await homeParcelStage(), false, 'a page whose parcel file did not load starts up all the same'); } finally { global.BlueprintParcel = keep; }
});

test('the wizard takes a staged parcel as it takes a hand-off in the small store: validated, applied once, and cleared in the page and in both stores', async () => {
  fresh(); const at = Date.now(); large[HOME_PENDING_BP_K] = { bp: named('From the large store'), at: at }; await homeParcelStage();
  assert.equal(consumeHomeBlueprint(), true); assert.deepEqual(applied.map(b => b.name), ['From the large store']);
  assert.deepEqual([Object.keys(_homeParcels), removed, Object.keys(mem)], [[], [[HOME_PENDING_BP_K, at]], []], 'cleared in the page, and in the large store by the parcel\'s own time');
  assert.equal(consumeHomeBlueprint(), false, 'one-shot: there is nothing to take a second time'); assert.equal(applied.length, 1);
  // the small store alone, as before
  fresh(); mem[HOME_PENDING_BP_K] = JSON.stringify({ bp: named('From the small store'), at: Date.now() }); assert.equal(consumeHomeBlueprint(), true); assert.deepEqual([applied.map(b => b.name), Object.keys(mem), removed], [['From the small store'], [], []]);
  // a stale parcel and a parcel that is not a blueprint are dropped, and said
  fresh(); _homeParcels[HOME_PENDING_BP_K] = { bp: named('Stale'), at: Date.now() - 2 * 3600 * 1000 }; assert.equal(consumeHomeBlueprint(), false); assert.deepEqual([applied.length, Object.keys(_homeParcels)], [0, []]); assert.ok(warned.some(w => /stale/.test(w)));
  fresh(); _homeParcels[HOME_PENDING_BP_K] = { bp: { format: 'tnd-blueprint', name: '' }, at: Date.now() }; assert.equal(consumeHomeBlueprint(), false); assert.ok(toasts.some(t => /^Blueprint refused: /.test(t)), toasts.join(' | '));
  // a parcel that cannot be cleared from the large store is said, and is still taken
  fresh(); _homeParcels[HOME_PENDING_BP_K] = { bp: named('Kept in the store'), at: 5 }; _homeParcels[HOME_PENDING_BP_K].at = Date.now(); answer = 'refuses';
  assert.equal(consumeHomeBlueprint(), true); await new Promise(r => setTimeout(r, 10)); assert.ok(warned.some(w => /could not clear the blueprint handoff from the large store — it may be offered again: Fixture: store locked/.test(w)), warned.join(' | '));
});

test('of a parcel and a hand-off in the small store, the later one counts', () => {
  const now = Date.now();
  fresh(); _homeParcels[HOME_PENDING_BP_K] = { bp: named('Parcel, later'), at: now }; mem[HOME_PENDING_BP_K] = JSON.stringify({ bp: named('Small, earlier'), at: now - 5000 });
  assert.equal(homeHandoffPending().name, 'Parcel, later'); assert.equal(consumeHomeBlueprint(), true); assert.deepEqual([applied.map(b => b.name), Object.keys(mem), Object.keys(_homeParcels)], [['Parcel, later'], [], []], 'and both are cleared');
  fresh(); _homeParcels[HOME_PENDING_BP_K] = { bp: named('Parcel, earlier'), at: now - 5000 }; mem[HOME_PENDING_BP_K] = JSON.stringify({ bp: named('Small, later'), at: now });
  assert.equal(homeHandoffPending().name, 'Small, later'); assert.equal(consumeHomeBlueprint(), true); assert.deepEqual(applied.map(b => b.name), ['Small, later']);
  // a small-store text that cannot be read does not hide a parcel
  fresh(); _homeParcels[HOME_PENDING_BP_K] = { bp: named('Parcel'), at: now }; mem[HOME_PENDING_BP_K] = '{broken'; assert.equal(homeHandoffPending().name, 'Parcel');
});

test('with a campaign saved, a staged parcel is offered by its name; Continue clears it everywhere, and Start takes it', () => {
  const now = Date.now();
  fresh(); _homeParcels[HOME_PENDING_BP_K] = { bp: named('Offered story'), at: now }; large[HOME_PENDING_BP_K] = _homeParcels[HOME_PENDING_BP_K];
  assert.deepEqual(homeHandoffPending(), { kind: 'bp', name: 'Offered story', key: HOME_PENDING_BP_K });
  assert.equal(homeHandoffChoose('continue'), 'continued'); assert.deepEqual([Object.keys(_homeParcels), Object.keys(large), homeHandoffPending()], [[], [], null], 'not offered again at the next opening'); assert.ok(toasts.some(t => /Offered story is still on the Home shelf/.test(t)));
  fresh(); _homeParcels[HOME_PENDING_BP_K] = { bp: named('Chosen story'), at: now }; global.campNew = () => true;
  assert.equal(homeHandoffChoose('start'), 'started'); assert.deepEqual(applied.map(b => b.name), ['Chosen story']);
  fresh(); _homeParcels[HOME_PENDING_BP_K] = { bp: named('Old'), at: now - 2 * 3600 * 1000 }; assert.equal(homeHandoffPending(), null, 'a stale parcel is not offered');
});

test('the wiring: start-up waits for the parcel before it reads the hand-offs; the Home shelf sends a parcel first; the game loads the file before its reader', () => {
  const boot = read('ui-boot.js'), home = read('home.html'), index = read('index.html'), sw = read('sw.js');
  assert.ok(/function init\(\)\{initSettings\(\);var go=function\(\)\{storageAdapter\.load\(initState\);\};if\(typeof homeParcelStage==="function"\)homeParcelStage\(\)\.then\(go\);else go\(\);\}/.test(boot), 'init stages the parcel, then loads the state');
  assert.ok(index.indexOf('<script src="blueprint-designer-parcel.js"></script>') > 0 && index.indexOf('<script src="blueprint-designer-parcel.js"></script>') < index.indexOf('<script src="ui-browsers.js"></script>'), 'the parcel file loads before the hand-off readers');
  assert.ok(sw.indexOf('"/blueprint-designer-parcel.js"') > 0, 'and is in the app shell, so the game has it offline');
  // ONE sender on the Home shelf; Play is its game row
  const send = home.slice(home.indexOf('function sendBlueprint(bp,send){'), home.indexOf('function handoff(bp){'));
  assert.ok(send.indexOf('BlueprintParcel.create().put(send.slot,payload)') > 0 && send.indexOf('BlueprintParcel.create().put(send.slot,payload)') < send.indexOf('localStorage.setItem(send.slot,text)'), 'the sender puts a parcel first, the small store only after');
  assert.ok(home.indexOf('function handoff(bp){return sendBlueprint(bp,HOME_SENDS.game);}') > 0 && home.indexOf('game:{slot:HOME_PENDING_BP_K,page:"index.html",could:"Could not hand",to:"the game",') > 0, 'Play is the sender\'s game row: the slot the game reads, and the game\'s page');
  assert.equal(home.split('localStorage.setItem(').length - 1, 1, 'the sender\'s fallback is the only write to the small store on this page');
  // the owner's report is quoted in a comment of the page; what counts is that no line that SAYS something holds the guess
  assert.ok(home.split('\n').every(line => /^\s*\/\//.test(line) || line.indexOf('storage full?') < 0), 'no line of the page that is not a comment guesses any more');
});

(async function () {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #810 home parcel ' + name); } catch (e) { failed++; console.error('FAIL #810 home parcel ' + name + ': ' + e.message); if (process.env.TRACE) console.error(e.stack); }
  }
  if (only && !count && !failed) { console.error('matched 0 tests'); process.exit(1); }
  console.log(count + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
})();
