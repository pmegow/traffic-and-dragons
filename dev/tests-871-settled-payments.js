// dev/tests-871-settled-payments.js — #871 (the v1.1561 Riverlight playtest: the same ten gold paid twice). The fee was paid
// in the reply that closed its quest (R7); the engine kept what the close paid on the archived quest (`paid`), and no reader
// ever told the GM. Eleven turns later the story paid "for the same accounting" again with a bare [GOLD:] tag, which no
// guard reads (the re-pay guard fires only on a re-emitted [QUEST:…|completed]). The quest block now lists what closed
// quests already paid, so the narrator and the buttons it writes both see the settled fee.
//   node dev/tests-871-settled-payments.js [--only "<words of a test's name>"]
'use strict';
const assert = require('assert/strict');
const engine = require('./load-engine.js'); engine.loadEngine('game.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
let passed = 0, ran = 0;
function test(name, fn) {
  if (only && name.indexOf(only) < 0) return;
  ran++;
  try { fn(); passed++; console.log('PASS #871 ' + name); } catch (e) { process.exitCode = 1; console.error('FAIL #871 ' + name + ' — ' + e.stack); }
}
const CRISIS = "If the party is pursuing a significant threat, goal, or job NOT listed above, register it NOW: [QUEST:title|offered|desc] (or |active if they are already committed). Only emit |offered when an NPC or discovery explicitly puts an offer to the player in this scene's prose \u2014 never as silent bookkeeping and never copying a blueprint act or arc title. Active crises ARE quests.\n";
function world() { engine.makeTestWorld(); worldState.questLog = []; memory.quests = keyedDict(); worldState.character.coin = 2500; }
function riverlight() {
  world();
  worldState.questLog.push({ title: 'The Riverlight Warning', status: 'active', desc: 'Deliver an honest report on the annex before the midnight toast', objectives: [{ text: 'Report on the annex', done: true }], started: 1, lastTouch: 1 });
  worldState.turn = 7;
  applyMuts('"Not here," she whispers. [GOLD:+10] [QUEST:The Riverlight Warning|completed]');
}

test('the close records what it paid, and the quest block says so from then on (the R7 reply, replayed)', () => {
  riverlight();
  assert.equal(worldState.character.coin, 3500, 'the purse after R7');
  assert.deepEqual(memory.quests['The Riverlight Warning'].paid, { xp: 0, coin: 1000 });
  const b = buildQuestBlock();
  assert.match(b, /SETTLED PAYMENTS \(/);
  assert.match(b, /\n• The Riverlight Warning — Deliver an honest report on the annex before the midnight toast — received 10 gp at its close\n/);
  assert.ok(b.indexOf('SETTLED PAYMENTS') < b.indexOf('If the party is pursuing'), 'the settled list comes before the standing reminder');
});

test('the wording: never hand over, offer or suggest collecting the same payment again; what was promised beyond it is still owed', () => {
  riverlight();
  const head = /SETTLED PAYMENTS \(([^\n]*)\):\n/.exec(buildQuestBlock());
  assert.ok(head, 'no header');
  assert.match(head[1], /gold the party received in the reply that closed each quest/, 'said as what the engine knows: gold gained at the close, which may be loot');
  assert.match(head[1], /already in the purse/);
  assert.match(head[1], /Never hand the same payment over, offer it or suggest collecting it again/);
  assert.match(head[1], /Anything a quest promised beyond the amount shown is still owed/, 'a purse found at the close must not cancel the reward promised on return (review of 90c7b776)');
  assert.match(head[1], /NEW work is a separate payment/);
  assert.match(head[1], /say in the story what a payment is for/);
  assert.equal(/in full|\bfee\b|\bpaid\b/.test(head[1]), false, 'the engine knows what was gained, not what was owed or why');
});

test('nothing paid: the block is byte for byte what it was, with quests and without', () => {
  world();
  assert.equal(buildQuestBlock(), 'QUESTS: none active.\n' + CRISIS + '\n');
  worldState.questLog.push({ title: 'Find the heir', status: 'offered', desc: 'A missing child', objectives: [] });
  assert.equal(buildQuestBlock(), 'OFFERED QUESTS (awaiting player acceptance — do NOT treat as active or advance objectives):\n• Find the heir — A missing child\n' + CRISIS + '\n');
  memory.quests['Old errand'] = { title: 'Old errand', desc: '', objectives: [], status: 'completed', turn: 3, paid: { xp: 50, coin: 0 } };
  memory.quests['Dropped'] = { title: 'Dropped', desc: '', objectives: [], status: 'abandoned', turn: 4 };
  assert.equal(buildQuestBlock().indexOf('SETTLED'), -1, 'experience alone, or a quest that paid nothing, is no settled fee');
  assert.equal(questSettledBlock(), '');
});

test('with every quest closed the settled fee is still said (the R18 state: nothing active, the fee long paid)', () => {
  riverlight();
  assert.equal(worldState.questLog.length, 0);
  const b = buildQuestBlock();
  assert.ok(b.indexOf('QUESTS: none active.\n' + questSettledBlock() + CRISIS) === 0, b);
});

test('beside a live quest the settled list is still said, after the quests and before the standing reminder', () => {
  riverlight();
  worldState.questLog.push({ title: 'Find the heir', status: 'offered', desc: 'A missing child', objectives: [] });
  assert.equal(buildQuestBlock(), 'OFFERED QUESTS (awaiting player acceptance \u2014 do NOT treat as active or advance objectives):\n\u2022 Find the heir \u2014 A missing child\n' + questSettledBlock() + CRISIS + '\n');
  assert.ok(questSettledBlock().length > 0);
});

test('the list is the newest payments, at most ' + QUEST_SETTLED_MAX + ', and an old save\'s gold is read as gold', () => {
  world();
  for (let i = 1; i <= 6; i++) memory.quests['Job ' + i] = { title: 'Job ' + i, desc: '', objectives: [], status: 'completed', turn: i * 10, paid: { xp: 0, coin: i * 100 } };
  memory.quests['Old job'] = { title: 'Old job', desc: '', objectives: [], status: 'completed', turn: 65, paid: { xp: 0, gold: 7 } };
  const rows = questSettledRows();
  assert.deepEqual(rows.map(r => r.title), ['Old job', 'Job 6', 'Job 5', 'Job 4']);
  assert.equal(rows[0].coin, 700);
  assert.equal(QUEST_SETTLED_MAX, 4);
  assert.equal(questSettledBlock().split('\n• ').length - 1, 4);
  assert.match(questSettledBlock(), /• Old job — received 7 gp at its close\n/);
});

test('a long description is cut, a record with no title uses its key, and only a COMPLETED quest is listed', () => {
  world();
  memory.quests['Long'] = { title: 'Long', desc: 'word '.repeat(60).trim(), objectives: [], status: 'completed', turn: 2, paid: { xp: 0, coin: 250 } };
  memory.quests['Guard the gate'] = { title: 'Guard the gate', desc: '', objectives: [], status: 'failed', turn: 9, paid: { xp: 0, coin: 100 } };
  memory.quests['Walked away'] = { title: 'Walked away', desc: '', objectives: [], status: 'abandoned', turn: 8, paid: { xp: 0, coin: 100 } };
  memory.quests['Keyed'] = { desc: '', objectives: [], status: 'completed', turn: 1, paid: { xp: 0, coin: 5 } };
  const b = questSettledBlock(), long = /• Long — ([^\n]*) — received 2 gp 5 sp at its close\n/.exec(b);
  assert.ok(long, b);
  assert.ok(long[1].length <= QUEST_SETTLED_DESC + 1 && /…$/.test(long[1]), 'the description is ' + long[1].length + ' characters');
  assert.match(b, /• Keyed — received 5 cp at its close\n/);
  assert.equal(/Guard the gate|Walked away/.test(b), false, 'a coin picked up as a quest failed is no payment for it (review of 90c7b776)');
});

test('the prompt: the settled fee is in the half that is not cached, and the cached half does not move', () => {
  world();
  worldState.questLog.push({ title: 'The Riverlight Warning', status: 'active', desc: 'Report on the annex', objectives: [{ text: 'Report', done: true }], started: 1, lastTouch: 1 });
  const before = buildSysPrompt();
  assert.equal(before.volatile.indexOf('SETTLED PAYMENTS'), -1);
  worldState.turn = 7; applyMuts('[GOLD:+10] [QUEST:The Riverlight Warning|completed]');
  const after = buildSysPrompt();
  assert.equal(after.stable, before.stable, 'the cached half changed');
  assert.ok(after.volatile.indexOf('• The Riverlight Warning — Report on the annex — received 10 gp at its close\n') >= 0);
  assert.equal(after.volatile.split('SETTLED PAYMENTS').length, 2, 'once');
});

test('Table Talk reads the same block, so the help desk can say the fee was paid', () => {
  riverlight();
  const state = ttStateBlock();
  assert.ok(state.indexOf(questSettledBlock()) >= 0 && questSettledBlock().length > 0, 'the help desk\'s view of the campaign does not hold the settled list');
});

test('a payment that looks like one already made is applied and noted once in the Console (owner 2026-12-15); play is never stopped', () => {
  const R18 = 'A servant in river livery presses a leather pouch into your hand, payment for an honest accounting given before the wine was poured. [GOLD:+10]';
  const note = (text, raw) => repeatPaymentCheck(cleanTxt(text), raw || text);
  riverlight(); worldState.turn = 18;
  assert.equal(note(R18), '⚠ This may be a repeat payment: 10 gp was received just now, and "The Riverlight Warning" already paid 10 gp at its close (turn 7). The gold is in the purse; if it is the same payment, the Sync button can correct it.');
  const coin = worldState.character.coin, before = JSON.stringify([worldState, memory]); note(R18); assert.equal(JSON.stringify([worldState, memory]), before, 'a read');
  assert.equal(coin, 3500);
  const none = (why, text, turn) => { riverlight(); worldState.turn = turn || 18; assert.equal(note(text), null, why); };
  none('another amount is another payment', R18.replace('+10', '+12'));
  none('money spent is no payment received', R18.replace('+10', '-10'));
  none('gold nobody pays: a purse on the road', 'You find a purse in the reeds. [GOLD:+10]');
  none('a sale: something left the pack', 'The chandler pays you ten gold for the lamp. [GOLD:+10] [ITEM_LOST:Cloud lamp]');
  none('a sale told in the newer tag', 'The chandler pays you ten gold for the lamp. [GOLD:+10] [ITEM_OP:move|I4|hero|Corvus]');
  none('the fee of an arc that ends in the reply', R18 + ' [ARC_COMPLETE:The Riverlight Accord]');
  none('the reply that closes the quest is the payment itself', R18, 7);
  none('its own close told again has its own warning', R18 + ' [QUEST:The Riverlight Warning|completed]');
  world(); assert.equal(note(R18), null, 'nothing was ever paid');
  riverlight(); memory.quests['Find the heir'] = { title: 'Find the heir', desc: '', objectives: [], status: 'completed', turn: 18, paid: { xp: 0, coin: 1000 } }; worldState.turn = 18;
  assert.equal(note(R18), null, 'the fee of a quest that closed in this very reply');
  /* the turn path: one line, and a check that throws never costs the turn */
  riverlight(); worldState.turn = 18; const said = [], toast = global.showToast, warn = console.warn; global.showToast = m => said.push(m); console.warn = () => {};
  try { assert.match(repeatPaymentToast(cleanTxt(R18), R18), /repeat payment/); assert.equal(repeatPaymentToast('You walk on.', 'You walk on.'), null); } finally { global.showToast = toast; console.warn = warn; }
  assert.equal(said.length, 1);
  assert.match(String(commitGmTurn), /if\(!_refusal[^\n]*\{try\{repeatPaymentToast\(clean,resp\);\}catch/);
});

if (only && !ran) { console.error('matched 0 tests for ' + JSON.stringify(only)); process.exit(1); }
if (!process.exitCode) console.log('ALL GREEN — ' + passed + ' #871 settled payments assertions');
