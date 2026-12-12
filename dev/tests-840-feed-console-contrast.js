// dev/tests-840-feed-console-contrast.js — #840 (owner ruling 2026-12-11): internal bookkeeping
// lines (Sub:, Exit:, Pronouns:, Seen as:, etc.) move from the story feed into the Console while
// player-facing mechanics and Here: stay in the feed; milestone modals use theme-adaptive tokens
// instead of hardcoded dark boxBg:"#181818" that caused dark-on-dark contrast on light theme.
//   node dev/tests-840-feed-console-contrast.js [--only "<substr>"]
'use strict';
var assert = require('assert/strict'), fs = require('fs'), path = require('path');
var LE = require('./load-engine.js');
var ROOT = path.join(__dirname, '..');
var realLog = console.log, realErr = console.error;
console.warn = console.info = console.log = console.debug = function () {};
LE.loadEngine('game.js');
function src(f) { return fs.readFileSync(path.join(ROOT, f), 'utf8'); }

var cases = [];
function test(name, fn) { cases.push([name, fn]); }

test('mutsSummaryEmit routes Sub/Exit/Pronouns/Seen as bookkeeping to Console and keeps mechanics in story feed', function () {
  LE.makeTestWorld();
  worldState.turn = 7;
  consoleClear();
  var feed = [];
  var origAdd = global.addMsg;
  global.addMsg = function (kind, html) { feed.push({ kind: kind, html: String(html) }); };
  try {
    var R = {
      muts: [
        'Sub: Cellar',
        'Exit: Tavern Door',
        'Pronouns: Mara (she/her)',
        'Seen as: Mara (a hooded woman)',
        'Gold +10',
        'XP +25',
        '⚠ Overspend — refused'
      ],
      turn: 7
    };
    mutsSummaryEmit(R);
    // R.muts itself must remain intact for provenance ring & callers
    assert.equal(R.muts.length, 7, 'R.muts must stay untouched');
    // Story feed gets ONLY player-facing mechanics + warnings
    assert.equal(feed.length, 1, 'mechanics must still emit one summary line');
    assert.ok(feed[0].html.indexOf('Gold +10') >= 0 && feed[0].html.indexOf('XP +25') >= 0, 'mechanics missing: ' + feed[0].html);
    assert.ok(feed[0].html.indexOf('Overspend') >= 0, 'warning missing from feed: ' + feed[0].html);
    assert.ok(!/Sub:|Exit:|Pronouns:|Seen as:/i.test(feed[0].html), 'bookkeeping leaked into story feed: ' + feed[0].html);
    // Console gets the bookkeeping lines (non-popped)
    var entries = consoleEntries();
    assert.equal(entries.length, 1, 'bookkeeping lines should be filed in Console: ' + JSON.stringify(entries));
    assert.equal(entries[0].popped, false, 'Console bookkeeping line must not pop');
    assert.ok(entries[0].msg.indexOf('Sub: Cellar') >= 0 && entries[0].msg.indexOf('Exit: Tavern Door') >= 0 && entries[0].msg.indexOf('Pronouns:') >= 0 && entries[0].msg.indexOf('Seen as:') >= 0,
      'Console missing bookkeeping lines: ' + entries[0].msg);

    // Bookkeeping-only turn writes nothing to story feed at all (no empty strip!)
    feed.length = 0; consoleClear();
    mutsSummaryEmit({ muts: ['Sub: Hearth Room', 'Exit: Back Alley', 'Pronouns: Bram (he/him)'], turn: 7 });
    assert.equal(feed.length, 0, 'a bookkeeping-only turn must emit NO system strip in story feed: ' + JSON.stringify(feed));
    assert.equal(consoleEntries().length, 1, 'bookkeeping-only turn must still record in Console');
  } finally {
    global.addMsg = origAdd;
  }
});

test('Console-routed bookkeeping still masks unrevealed NPC names (#786)', function () {
  LE.makeTestWorld();
  worldState.nameGate = 1;
  worldState.turn = 3;
  worldState.npcs.push({ name: 'Farren Rushmere', seenAs: 'the heron-crested guard', met: 3, partyMember: false, aliases: [] });
  consoleClear();
  var origAdd = global.addMsg;
  global.addMsg = function () {};
  try {
    mutsSummaryEmit({ muts: ['Seen as: Farren Rushmere (the heron-crested guard)', 'Pronouns: Farren Rushmere (he/him)'], turn: 3 });
    var entries = consoleEntries();
    assert.equal(entries.length, 1);
    assert.ok(entries[0].msg.indexOf('Farren') < 0 && entries[0].msg.indexOf('Rushmere') < 0,
      'unrevealed NPC name leaked into Console bookkeeping line: ' + entries[0].msg);
  } finally {
    global.addMsg = origAdd;
  }
});

test('milestone modals (Archetype, Stat Bump, Spell Unlock) use theme-adaptive modal background instead of hardcoded #181818', function () {
  var g = src('game.js');
  var archFn = g.slice(g.indexOf('function showArchetypeModal('), g.indexOf('function archetypeSpellGrant('));
  var sbFn = g.slice(g.indexOf('function showStatBumpModal('), g.indexOf('function sbPick('));
  var spuFn = g.slice(g.indexOf('function showSpellUnlockModal('), g.indexOf('function spuToggle('));
  assert.ok(!/boxBg\s*:\s*["']#181818["']/.test(archFn), 'showArchetypeModal still hardcodes dark boxBg:#181818');
  assert.ok(!/boxBg\s*:\s*["']#181818["']/.test(sbFn), 'showStatBumpModal still hardcodes dark boxBg:#181818');
  assert.ok(!/background:#222/.test(sbFn), 'showStatBumpModal buttons still hardcode dark background:#222');
  assert.ok(!/boxBg\s*:\s*["']#181818["']/.test(spuFn), 'showSpellUnlockModal still hardcodes dark boxBg:#181818');
});

var only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
var passed = 0, failed = 0;
cases.forEach(function (c) {
  if (only && c[0].indexOf(only) < 0) return;
  try { c[1](); passed++; realLog.call(console, 'PASS #840 ' + c[0]); }
  catch (e) { failed++; realErr.call(console, 'FAIL #840 ' + c[0] + ': ' + e.message); }
});
if (only && !passed && !failed) { realErr.call(console, '--only matched 0 tests'); process.exit(1); }
realLog.call(console, passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
