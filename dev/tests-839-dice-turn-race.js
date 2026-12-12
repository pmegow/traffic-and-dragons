// dev/tests-839-dice-turn-race.js — #839: player-rolled 3D dice turns must increment worldState.turn
// once (not twice across the [CHECK:] pause and its silent roll continuation), and toggling
// playerRollsDice OFF mid-flight or with a waiting check must not strand an unrolled check.
//   node dev/tests-839-dice-turn-race.js [--only "<substr>"]
'use strict';
var assert = require('assert/strict'), fs = require('fs'), path = require('path');
var LE = require('./load-engine.js');
var ROOT = path.join(__dirname, '..');
var realLog = console.log, realErr = console.error;
console.warn = console.info = console.log = console.debug = function () {};
LE.loadEngine();
function src(f) { return fs.readFileSync(path.join(ROOT, f), 'utf8'); }

var cases = [];
function test(name, fn) { cases.push([name, fn]); }

function setupDomAndStubs() {
  global.showToast = function () {};
  global.syncUI = function () {};
  global.saveAll = function () { return true; };
  global.saveLocal = function () { return true; };
  global.addMsg = function () { return { remove: function () {}, contains: function () { return false; } }; };
  global.generateActions = function () {};
  global.processPendingCompanionSheets = function () {};
  global.audioScenePublish = function () {};
  global.speakNarration = function () {};
  global.maybeRefreshSynopsis = function () {};
  global.atlasFollow = function () {};
  global.atlasRegionSettle = function () {};
  global.moduleMapMarksSettle = function () {};
  global.atlasDiscoveryRequest = async function () { return null; };
  global.atlasDirectionsSettle = async function () {};
  global.atlasGroundSettle = async function () {};
  global.itemKindsSettle = async function () {};
  global.diceRevealWait = async function () {};
  global.diceRevealLive = function () { return false; };
  global.showRollModal = function () {};
  global.document = {
    hidden: false,
    getElementById: function (id) {
      if (id === 'action-input') return { value: '', placeholder: '', focus: function () {} };
      if (id === 'sendbtn') return { disabled: false };
      return null;
    },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; }
  };
}

test('player-rolled check + silent continuation increments worldState.turn and nameIdx ONCE, not twice', async function () {
  setupDomAndStubs();
  LE.makeTestWorld();
  worldState.turn = 0;
  memory.nameIdx = 0;
  playerRollsDice = true;
  busy = false;
  var replyIdx = 0;
  var replies = [
    '[CHECK:Intimidation|+1|DC 14|the captain calls his guards]',
    'He steps back, hand off his hilt. [XP:+25]'
  ];
  global.callGM = async function () { return replies[replyIdx++]; };

  // Step 1: player sends action -> GM stops at [CHECK:] -> turn 0 -> 1
  await sendAction('I glare down the captain.');
  assert.equal(worldState.turn, 1, 'check request turn should increment 0 -> 1');
  assert.equal(memory.nameIdx, 10, 'nameIdx should rotate once on check turn');
  assert.ok(worldState.pendingCheck && worldState.pendingCheck.label === 'Intimidation', 'check must be armed');

  // Step 2: player rolls die -> silent continuation resolves -> turn MUST stay 1 (not 2!)
  var r = resolveCheck(worldState.pendingCheck, 16, null);
  delete worldState.pendingCheck;
  await sendAction(r.note, { silent: true, rollTag: r.diceTag });
  assert.equal(worldState.turn, 1, 'roll continuation must NOT double-increment worldState.turn (got ' + worldState.turn + ')');
  assert.equal(memory.nameIdx, 10, 'roll continuation must NOT double-rotate nameIdx (got ' + memory.nameIdx + ')');

  // Step 3: next normal player turn increments 1 -> 2
  replies.push('You stride through the gate.');
  await sendAction('I walk through the gate.');
  assert.equal(worldState.turn, 2, 'next ordinary turn should advance 1 -> 2');
});

test('toggling playerRollsDice OFF while a check request is in flight still arms the [CHECK:] returned for that turn', async function () {
  setupDomAndStubs();
  LE.makeTestWorld();
  worldState.turn = 4;
  playerRollsDice = true;
  busy = false;
  global.callGM = async function () {
    // Player toggles playerRollsDice OFF mid-flight after GM was already asked for [CHECK:]
    playerRollsDice = false;
    return '[CHECK:Athletics|+3|DC 13|you slip into the trench]';
  };

  await sendAction('I leap across the trench.');
  assert.ok(worldState.pendingCheck && worldState.pendingCheck.label === 'Athletics',
    'in-flight [CHECK:] must still arm when playerRollsDice was ON at send time (was dropped: ' + JSON.stringify(worldState.pendingCheck) + ')');

  // Next turn sent with playerRollsDice OFF ignores any stray [CHECK:]
  delete worldState.pendingCheck;
  global.callGM = async function () { return 'You land cleanly. [CHECK:Stray|+0|DC 10]'; };
  await sendAction('I dust myself off.');
  assert.equal(worldState.pendingCheck, undefined, 'a turn sent with playerRollsDice OFF must still ignore [CHECK:]');
});

test('togglePlayerDice OFF while a check is waiting warns the player and surfaces the roll modal', function () {
  setupDomAndStubs();
  var geval = eval;
  geval(src('ui-modals.js'));
  LE.makeTestWorld();
  worldState.pendingCheck = { label: 'Stealth', mod: 2, dc: 14, turn: 3 };
  playerRollsDice = true;
  var toasts = [], modalOpened = 0;
  global.showToast = function (m) { toasts.push(String(m)); };
  global.eachMenuEl = function () {};
  global.showRollModal = function () { modalOpened++; };

  togglePlayerDice();
  assert.equal(playerRollsDice, false, 'setting still toggles off for future turns');
  assert.ok(worldState.pendingCheck && worldState.pendingCheck.label === 'Stealth', 'waiting check stays intact until rolled or withdrawn');
  assert.equal(modalOpened, 1, 'roll modal must surface so the waiting check is not stranded');
  assert.ok(toasts.some(function (m) { return /waiting roll|finish or withdraw/i.test(m); }),
    'toast must tell the player to resolve the waiting roll: ' + JSON.stringify(toasts));
});

(async function () {
  var only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
  var passed = 0, failed = 0;
  for (var i = 0; i < cases.length; i++) {
    if (only && cases[i][0].indexOf(only) < 0) continue;
    try { await cases[i][1](); passed++; realLog.call(console, 'PASS #839 ' + cases[i][0]); }
    catch (e) { failed++; realErr.call(console, 'FAIL #839 ' + cases[i][0] + ': ' + e.message); }
  }
  if (only && !passed && !failed) { realErr.call(console, '--only matched 0 tests'); process.exit(1); }
  realLog.call(console, passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();
