// dev/tests-878-lasting-appearance.js — #878: a sheet's Appearance and Distinguishing Mark hold what LASTS. The "Generate sheet"
// request (generateNpcSheet, ui-sheets.js) asked for a "full physical description" and a "distinguishing mark" with the live
// scene in front of it and no rule, so a wound of the hour was written into a field every later prompt and picture reads as
// permanent (Sable Kestrelwick's sheet at turn 15 of the Silence campaign carried a wound that had healed). The companion
// sheet request (buildCompanionSheetPrompt, game.js) ran the same risk. The portrait describer already had the rule (#539).
// One constant, SHEET_LASTING_RULE, now rides both requests; the mark can be corrected by hand like the appearance.
//   node dev/tests-878-lasting-appearance.js [--only "<words of a test's name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const engine = require('./load-engine.js'); engine.loadEngine('game.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let passed = 0, ran = 0;
function test(name, fn) {
  if (only && name.indexOf(only) < 0) return;
  ran++;
  try { fn(); passed++; console.log('PASS #878 ' + name); } catch (e) { process.exitCode = 1; console.error('FAIL #878 ' + name + ' — ' + e.stack); }
}

test('the rule: lasting features only, and each class of passing condition is named', () => {
  assert.equal(typeof SHEET_LASTING_RULE, 'string');
  ['"appear"', '"mark"', 'PERMANENT', 'old scar'].forEach(w => assert.ok(SHEET_LASTING_RULE.indexOf(w) >= 0, 'the rule must say ' + w));
  ['wound', 'blood', 'bandage', 'bruise', 'exhaustion', 'mood', 'garment'].forEach(w => assert.ok(SHEET_LASTING_RULE.indexOf(w) >= 0, 'the rule must name ' + w + ' as a passing condition'));
  assert.ok(/just taken is not a distinguishing mark/.test(SHEET_LASTING_RULE), 'a fresh wound is not a mark');
  assert.ok(/"mark" is an empty string/.test(SHEET_LASTING_RULE), 'no permanent mark known: an empty mark, never an invented one');
  assert.ok(SHEET_LASTING_RULE.length < 900, 'a utility prompt line, not an essay: ' + SHEET_LASTING_RULE.length);
});

test('the companion sheet request carries the rule, after what is known and before the fields', () => {
  engine.makeTestWorld();
  worldState.npcs.push({ name: 'Sable Kestrelwick', status: 'wounded, bleeding from the shoulder', rel: 'ally' });
  const p = buildCompanionSheetPrompt('Sable Kestrelwick').msg;
  const at = p.indexOf(SHEET_LASTING_RULE);
  assert.ok(at >= 0, 'the companion sheet request does not carry the rule');
  assert.ok(at > p.indexOf('WHAT IS KNOWN ABOUT'), 'the rule comes after the known facts it speaks of');
  assert.ok(at < p.indexOf('"appear"', at + SHEET_LASTING_RULE.length), 'the rule comes before the fields');
  assert.equal(p.split(SHEET_LASTING_RULE).length, 2, 'once');
});

test('the Generate sheet request carries the rule (ui-sheets.js), once, before the fields', () => {
  const src = read('ui-sheets.js');
  const fn = /async function generateNpcSheet\(name,doneCb\)\{[\s\S]*?\n\}\n/.exec(src);
  assert.ok(fn, 'generateNpcSheet was not found');
  const at = fn[0].indexOf('+SHEET_LASTING_RULE');
  assert.ok(at >= 0, 'the Generate sheet request does not carry the rule');
  assert.ok(at > fn[0].indexOf('Known information:'), 'after the known facts');
  assert.ok(at < fn[0].indexOf('"appear":'), 'before the fields');
  assert.equal(fn[0].split('SHEET_LASTING_RULE').length, 2, 'once');
  assert.ok(fn[0].indexOf('"appear":"lasting physical description') >= 0, 'the field itself asks for what lasts');
  assert.ok(fn[0].indexOf('"mark":"a PERMANENT distinguishing mark or empty string"') >= 0, 'the mark field asks for a permanent mark');
});

test('the portrait describer keeps its own durable rule (the wording the sheet rule follows)', () => {
  assert.ok(PORTRAIT_DESC_SYS.indexOf('DESCRIBE ONLY WHAT IS DURABLE') >= 0);
});

test('the sheet edits its text fields through one table: the appearance and the mark', () => {
  const src = read('ui-sheets.js');
  const m = /var CS_TEXT_EDITS=\{[\s\S]*?\};/.exec(src);
  assert.ok(m, 'CS_TEXT_EDITS was not found');
  const table = new Function(m[0] + '\nreturn CS_TEXT_EDITS;')();
  assert.deepEqual(Object.keys(table), ['appear', 'mark']);
  assert.equal(table.appear.cls, 'cs-appear'); assert.equal(table.mark.cls, 'cs-mark');
  assert.equal(table.mark.label, 'Distinguishing Mark');
  assert.ok(src.indexOf('csKv(CS_TEXT_EDITS.mark.label,"<span class=\'cs-mark\'>"+csTextViewHtml(c,"mark")+"</span>")') >= 0, 'a live sheet shows the mark row with its Edit');
  assert.equal(appearanceEditText('  a pale   scar\n\nacross the brow '), 'a pale scar across the brow', 'the mark is kept as the appearance is: one trimmed paragraph');
});

test('health: the story says how hurt they are, in one of four words, and the engine does the sum (owner 2026-12-15)', () => {
  const at = (word, max) => sheetHealthHp(word, max);
  assert.deepEqual([at('healthy', 20), at('wounded', 20), at('critical', 20), at('dying', 20)], [20, 12, 6, 2]);
  assert.deepEqual([at(' Wounded ', 9), at('wounded', 1), at('dying', 4), at('wounded', 2)], [5, 1, 1, 1], 'never full when hurt, never below one');
  const warn = console.warn, said = []; console.warn = m => said.push(m);
  try { ['', undefined, null, 7, 'wounded badly', 'toString', '__proto__'].forEach(w => assert.equal(at(w, 20), 20, 'an answer that is none of the four is full health: ' + w)); } finally { console.warn = warn; }
  assert.equal(said.length, 7, 'and is said');
  ['healthy', 'wounded', 'critical', 'dying'].forEach(w => assert.ok(SHEET_HEALTH_RULE.indexOf('"' + w + '"') >= 0, w));
  assert.ok(/not yet healed/.test(SHEET_HEALTH_RULE) && /tired/.test(SHEET_HEALTH_RULE) && /old scar/.test(SHEET_HEALTH_RULE), 'what does not count is said');
});

test('health: a companion\'s new sheet starts as hurt as the story has them, and at full otherwise', () => {
  engine.makeTestWorld(); worldState.npcs.push({ name: 'Sable', status: 'bleeding', rel: 'ally' });
  const p = buildCompanionSheetPrompt('Sable').msg;
  assert.ok(p.indexOf(SHEET_HEALTH_RULE) > p.indexOf('WHAT IS KNOWN ABOUT') && p.indexOf(SHEET_HEALTH_RULE) < p.indexOf('"health":'), 'the rule, then the field');
  const full = normalizeCompanionSheet({ cls: 'Warrior', stats: { CON: 10 } }, 'Sable'), hurt = normalizeCompanionSheet({ cls: 'Warrior', stats: { CON: 10 }, health: 'wounded' }, 'Sable');
  assert.equal(full.hp, full.maxHp); assert.equal(hurt.maxHp, full.maxHp); assert.equal(hurt.hp, sheetHealthHp('wounded', full.maxHp)); assert.ok(hurt.hp < hurt.maxHp);
  assert.equal('health' in hurt, false, 'the word is not kept on the sheet');
});

test('the companion request is sent what happened, in words (each recent event read "[object Object]" before v1.1605)', () => {
  engine.makeTestWorld(); worldState.npcs.push({ name: 'Sable', status: 'bleeding', rel: 'ally' });
  memory.npcs.Sable = { attitude: 'grim', knowledge: [], events: ['an old entry as plain text', null, { turn: 3 }, { turn: 14, note: 'Took a cleaver to the shoulder' }, { note: 'Was bandaged by Tess' }] };
  const m = buildCompanionSheetPrompt('Sable').msg;
  assert.ok(m.indexOf('Recent events: an old entry as plain text; Turn 14: Took a cleaver to the shoulder; Was bandaged by Tess\n') >= 0, m.slice(m.indexOf('WHAT IS KNOWN'), m.indexOf('WHAT IS KNOWN') + 300));
  memory.npcs.Sable.events = Array.from({ length: 8 }, (_, i) => ({ turn: i + 1, note: 'note ' + i + ' ' + 'x'.repeat(220) + ' end' + i }));
  const long = buildCompanionSheetPrompt('Sable').msg;
  assert.ok(long.indexOf(' end7\n') > 0 && long.indexOf('note 0 ') < 0, 'too long for the request: the oldest go and the newest stays whole');
});

test('health: the Generate sheet request asks the word, not a number, and a sheet made again keeps the health it had', () => {
  const fn = /async function generateNpcSheet\(name,doneCb\)\{[\s\S]*?\n\}\n/.exec(read('ui-sheets.js'))[0];
  assert.ok(fn.indexOf('+SHEET_HEALTH_RULE') > fn.indexOf('Known information:') && fn.indexOf('+SHEET_HEALTH_RULE') < fn.indexOf('"health":'));
  assert.equal(/"hp":20/.test(fn), false, 'the model is not asked for a number');
  const set = fn.indexOf('sheet.hp=sheetHealthHp(sheet.health,sheet.maxHp);delete sheet.health;'), prior = fn.indexOf('sheet.hp=_prior.hp');
  assert.ok(set > 0 && prior > set, 'the earlier sheet\'s health is laid over the new one');
});

if (only && !ran) { console.error('matched 0 tests for ' + JSON.stringify(only)); process.exit(1); }
if (!process.exitCode) console.log('ALL GREEN — ' + passed + ' #878 lasting appearance assertions');
