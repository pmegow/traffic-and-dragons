// dev/tests-831-name-mask-places.js — #831 (field playtest 2026-12-05, run G turn 8):
// "King Rowan (The Forest King)" mangled "head east along the Forest Road" into
// "head east along the the crowned sovereign of the ironwoods Road" because parenthetical
// epithets contributed tokens to nameWords/nameMaskText and single-word overlaps with place names
// were replaced.
//   node dev/tests-831-name-mask-places.js [--only "<substr>"]
'use strict';
var assert = require('assert/strict');
var LE = require('./load-engine.js');
var realLog = console.log, realErr = console.error;
console.warn = console.info = console.log = console.debug = function () {};
LE.loadEngine('game.js');

var cases = [];
function test(name, fn) { cases.push([name, fn]); }

function setupRowan() {
  LE.makeTestWorld();
  worldState.nameGate = 1;
  worldState.turn = 8;
  worldState.npcs.push({
    name: 'King Rowan (The Forest King)',
    seenAs: 'the crowned sovereign of the ironwoods',
    met: 6,
    partyMember: false,
    aliases: []
  });
  worldState.npcs.push({
    name: 'Princess Willow',
    seenAs: 'the cloaked maiden',
    met: 4,
    partyMember: false,
    aliases: []
  });
  memory.map.nodes['Forest Road'] = newMapNode(1, null);
  memory.map.nodes['Willow Crossing'] = newMapNode(2, null);
  memory.map.nodes['Old Willow'] = newMapNode(3, null);
}

test('nameWords strips parenthetical epithets so "King Rowan (The Forest King)" yields only ["Rowan"]', function () {
  assert.deepEqual(nameWords('King Rowan (The Forest King)'), ['Rowan'],
    'parenthetical epithet must not contribute identifying words: ' + JSON.stringify(nameWords('King Rowan (The Forest King)')));
  assert.deepEqual(nameWords('(The Forest King)'), [], 'a parenthetical-only epithet has no identifying words');
  assert.deepEqual(nameWords('Farren Rushmere (The Heron Guard)'), ['Farren', 'Rushmere']);
  assert.deepEqual(nameWords('The Forest King'), [], 'leading "The" description remains empty');
});

test('the #831 field case: "head east along the Forest Road" is untouched by unnamed "King Rowan (The Forest King)" while "King Rowan" is still masked', function () {
  setupRowan();
  var btn = 'Accept the bargain and head east along the Forest Road';
  assert.equal(nameMaskText(btn), btn, 'Forest Road must not be mangled: ' + nameMaskText(btn));

  var mixed = 'Ask King Rowan about the Forest Road';
  assert.equal(nameMaskText(mixed), 'Ask the crowned sovereign of the ironwoods about the Forest Road',
    'real name must still be masked while Forest Road stays intact: ' + nameMaskText(mixed));

  // Adjacent epithet word must not be swallowed into the masked run
  var adj = 'Follow King Rowan Forest wardens';
  assert.equal(nameMaskText(adj), 'Follow the crowned sovereign of the ironwoods Forest wardens',
    'epithet token "Forest" beside "King Rowan" must not be swallowed into the masked span: ' + nameMaskText(adj));

  var solo = 'Confront Rowan now';
  assert.equal(nameMaskText(solo), 'Confront the crowned sovereign of the ironwoods now');
});

test('namesObserve does not record a slip or give the name when narration or a button mentions "Forest Road"', function () {
  setupRowan();
  delete worldState.namePing;
  var r = namesObserve(
    'You eye the eastern track. [SUGGEST:Accept the bargain and head east along the Forest Road|Wait here]',
    'You eye the eastern track along the Forest Road. "Follow the Forest Road," the guide says.',
    8
  );
  assert.equal(r.slips.length, 0, 'Forest Road must not trigger a name slip: ' + JSON.stringify(r.slips));
  assert.equal(r.given.length, 0, 'Forest Road in dialogue must not mark King Rowan as named: ' + JSON.stringify(r.given));
  assert.equal(worldState.namePing, undefined, 'no slip correction note may be armed');
  assert.equal(wsNpcByName('King Rowan (The Forest King)').nameGiven, undefined);

  // Saying Rowan aloud STILL marks King Rowan as named
  var r2 = namesObserve('x', '"I am Rowan," he says.', 9);
  assert.deepEqual(r2.given, ['King Rowan (The Forest King)']);
});

test('a single-word character name overlapping a place name (Willow Road / Old Willow) is not masked inside the place name', function () {
  setupRowan();
  assert.equal(nameMaskText('Travel east to Old Willow'), 'Travel east to Old Willow',
    'known multi-word location name in memory.map.nodes must not be masked: ' + nameMaskText('Travel east to Old Willow'));
  assert.equal(nameMaskText('Follow the Willow Road north'), 'Follow the Willow Road north',
    'place head-noun compound must not be masked: ' + nameMaskText('Follow the Willow Road north'));
  assert.equal(nameMaskText('Speak with Princess Willow at Old Willow'), 'Speak with the cloaked maiden at Old Willow',
    'character mention is masked while known place name beside it stays intact');
});

var only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
var passed = 0, failed = 0;
cases.forEach(function (c) {
  if (only && c[0].indexOf(only) < 0) return;
  try { c[1](); passed++; realLog.call(console, 'PASS #831 ' + c[0]); }
  catch (e) { failed++; realErr.call(console, 'FAIL #831 ' + c[0] + ': ' + e.message); }
});
if (only && !passed && !failed) { realErr.call(console, '--only matched 0 tests'); process.exit(1); }
realLog.call(console, passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
