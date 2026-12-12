// dev/tests-841-creation-polish.js — #841: character creation, starting gear, HUD ancestry label,
// Review XP curve & tester override visibility, collapsed wizard voice drawer, unified Prose Voice
// list, and expired-session / Designer 401 messaging.
//   node dev/tests-841-creation-polish.js [--only "<substr>"]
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

test('ancestryLabel avoids duplicating ancestry word ("Mountain Dwarf" + "Dwarf" -> "Mountain Dwarf") while combining distinct subraces', function () {
  assert.equal(typeof ancestryLabel, 'function', 'ancestryLabel helper must exist');
  assert.equal(ancestryLabel({ subraceNm: 'Mountain Dwarf', ancestry: 'Dwarf' }), 'Mountain Dwarf');
  assert.equal(ancestryLabel({ subraceNm: 'Hill Dwarf', ancestry: 'Dwarf' }), 'Hill Dwarf');
  assert.equal(ancestryLabel({ subraceNm: 'High Elf', ancestry: 'Elf' }), 'High Elf');
  assert.equal(ancestryLabel({ subraceNm: 'Timberline', ancestry: 'Human' }), 'Timberline Human');
  assert.equal(ancestryLabel({ subraceNm: '', ancestry: 'Human' }), 'Human');
  assert.equal(ancestryLabel({ subraceNm: null, ancestry: 'Gnome' }), 'Gnome');
  // Every HUD/sheet/export display site uses ancestryLabel
  assert.ok(src('ui-panels.js').indexOf('ancestryLabel(c)') >= 0, 'ui-panels.js HUD must use ancestryLabel(c)');
  assert.ok(src('ui-sheets.js').indexOf('ancestryLabel(c)') >= 0 && src('ui-sheets.js').indexOf('ancestryLabel(sheet)') >= 0, 'ui-sheets.js must use ancestryLabel');
  assert.ok(src('ui-files.js').indexOf('ancestryLabel(c)') >= 0, 'ui-files.js must use ancestryLabel');
  assert.ok(src('ui-browsers.js').indexOf('ancestryLabel(char)') >= 0, 'ui-browsers.js must use ancestryLabel');
});

test('starting gear has no "first aide kit." typo, rations stack as travel rations x3, and Warrior does not double-receive a first aid kit', function () {
  var cb = src('class_bible.js');
  assert.ok(!/first aide/i.test(cb), 'class_bible.js still contains "first aide" typo');
  assert.ok(!/travel rations \(3 days\)/i.test(cb), 'class_bible.js still contains non-stacking "travel rations (3 days)"');
  var w = classDef('Warrior');
  assert.ok(w && /travel rations x3/.test(w.gear), 'Warrior gear must use stackable "travel rations x3": ' + (w && w.gear));
  assert.ok(!/first aid kit\./i.test(w.gear), 'Warrior gear must not have trailing period on first aid kit: ' + w.gear);
  // Confirm invRows stacks starting rations with looted travel rations
  var res = invRows(w.gear.split(', ').concat(['travel rations x2']));
  assert.ok(res.ok, res.reason);
  var rationRows = res.rows.filter(function (r) { return /ration/i.test(r.name); });
  assert.equal(rationRows.length, 1, 'starting rations and looted rations must stack into one row: ' + JSON.stringify(rationRows));
  assert.equal(rationRows[0].qty, 5, '3 starting + 2 looted rations must sum to 5');
  // Confirm startingGearList helper does not double-grant First aid kit when class gear already includes one
  assert.equal(typeof startingGearList, 'function', 'startingGearList helper must exist');
  var wGear = startingGearList(w.gear);
  var kits = wGear.filter(function (x) { return /first aid/i.test(x); });
  assert.equal(kits.length, 1, 'Warrior must start with exactly 1 first aid kit, not 2: ' + JSON.stringify(kits));
  var rGear = startingGearList(classDef('Ranger').gear);
  assert.equal(rGear.filter(function (x) { return /first aid/i.test(x); }).length, 1, 'classes without first aid kit in gear still receive one');
});

test('Review step hides tester XP override for non-admin players and matches CLASS_XP_LEVELS in #rv-start-level', function () {
  var html = src('index.html');
  assert.ok(/class="field fm-dev-only"[^>]*id="rv-xp-wrap"|id="rv-xp-wrap"[^>]*class="field fm-dev-only"/.test(html),
    '#rv-xp-wrap must carry fm-dev-only class so prod players do not see tester override');
  assert.ok(html.indexOf('Level 2 (300 XP)') < 0, 'index.html still has stale Level 2 (300 XP) label');
  assert.ok(html.indexOf('Level 2 (150 XP)') >= 0 && html.indexOf('Level 3 (500 XP, archetype)') >= 0,
    'index.html #rv-start-level options must match CLASS_XP_LEVELS (150 XP / 500 XP)');
  assert.ok(src('char-creation.js').indexOf('syncStartLevelLabels') >= 0, 'char-creation.js must sync #rv-start-level labels from classXpLevels()');
});

test('Finishing Touches collapses voice dropdowns behind an optional disclosure drawer', function () {
  var html = src('index.html');
  assert.ok(/<details\b[^>]*id="ft-voice-drawer"[^>]*>[\s\S]*?<summary\b[^>]*>[^<]*Customize voice[^<]*<\/summary>[\s\S]*?<div id="ft-voice"/.test(html),
    '#ft-voice must live inside a closed <details id="ft-voice-drawer"> disclosure in Finishing Touches');
  assert.ok(!/<details\b[^>]*id="ft-voice-drawer"[^>]*\bopen\b/.test(html),
    '#ft-voice-drawer must start closed so 250+ voice options do not clutter first-time setup');
});

test('Campaign DNA Prose Voice picker uses visibleAuthors(AUTHORS, ...) matching Blueprint Designer', function () {
  var cc = src('char-creation.js');
  var fn = cc.slice(cc.indexOf('function buildDnaStep('), cc.indexOf('function _syncDnaBlurb('));
  assert.ok(fn.indexOf('visibleAuthors(AUTHORS,') >= 0, 'buildDnaStep must filter AUTHORS through visibleAuthors() to match blueprint-designer.html');
});

test('expired-session toast omits missing cloud badge reference off #game-screen and Designer surfaces HTTP 401s loudly', function () {
  var sa = src('storage-adapter.js');
  assert.ok(sa.indexOf('getElementById("sync-badge")') >= 0,
    'storage-adapter.js must check whether #sync-badge is visible before telling the player to tap it');
  var bd = src('blueprint-designer.html');
  assert.ok(bd.indexOf('function designerAuthExpired(') >= 0,
    'blueprint-designer.html must classify 401/expired auth errors explicitly');
  var uca = bd.slice(bd.indexOf('function updateCatalogAccess('), bd.indexOf('function openCatalogPublish('));
  assert.ok(uca.indexOf('designerAuthExpired(err)') >= 0 && uca.indexOf('setStatus(') >= 0,
    'updateCatalogAccess must surface expired-session 401s visibly instead of console.warn-only');
});

var only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
var passed = 0, failed = 0;
cases.forEach(function (c) {
  if (only && c[0].indexOf(only) < 0) return;
  try { c[1](); passed++; realLog.call(console, 'PASS #841 ' + c[0]); }
  catch (e) { failed++; realErr.call(console, 'FAIL #841 ' + c[0] + ': ' + e.message); }
});
if (only && !passed && !failed) { realErr.call(console, '--only matched 0 tests'); process.exit(1); }
realLog.call(console, passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
