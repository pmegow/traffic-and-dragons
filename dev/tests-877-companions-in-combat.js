// dev/tests-877-companions-in-combat.js — #877 (owner 2026-12-14): the party's companions were not listed in the combat panel,
// and the GM gave them no actions in the fight. Two mechanisms, one list. The panel painted the foes and ONE player row: a
// companion had no row since the first commit. The GM is told companions act in the PARTY MEMBER SHEETS header, far above
// the COMBAT ACTIVE block, which listed the enemies alone. `combatAllies()` is the ONE list of who fights beside the player
// (living, with a sheet, present, not the character being played); the panel's rows and the combat block's line both read it.
//   node dev/tests-877-companions-in-combat.js [--only "<words of a test's name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const engine = require('./load-engine.js'); engine.loadEngine('game.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let passed = 0, ran = 0;
function test(name, fn) {
  if (only && name.indexOf(only) < 0) return;
  ran++;
  try { fn(); passed++; console.log('PASS #877 ' + name); } catch (e) { process.exitCode = 1; console.error('FAIL #877 ' + name + ' — ' + e.stack); }
}
function fight() {
  engine.makeTestWorld();
  worldState.character.name = 'Kaelon'; worldState.character.hp = 30; worldState.character.maxHp = 40;
  worldState.combat = { round: 2, foes: [{ name: 'Mire Stalker', hp: 22, maxHp: 30, ac: 13, atk: 4, dmg: '1d8+2', morale: 'steady' }] };
}
function companion(name, hp, maxHp, extra) {
  worldState.npcs.push(Object.assign({ name: name, status: 'ally', partyMember: true }, (extra && extra.npc) || {}));
  attachCompanionSheet(name, buildCompanionSheetStub(name));
  const s = wsNpcByName(name).charSheet; s.hp = hp; s.maxHp = maxHp; Object.assign(s, (extra && extra.sheet) || {});
  return s;
}
const block = () => { const v = buildSysPrompt().volatile, at = v.indexOf('COMBAT ACTIVE'); assert.ok(at >= 0, 'no COMBAT ACTIVE block'); return v.slice(at, v.indexOf('\n\n', at) + 2); };

test('the panel\'s list: living companions with a sheet who are present; never the dead, the away, a sheetless ally or the character being played', () => {
  fight();
  assert.deepEqual(combatAllies(), [], 'a hero alone has no one beside them');
  companion('Sable', 14, 20); companion('Brakka', 0, 12);
  companion('Old Wen', 9, 9, { sheet: { splitLoc: { location: 'The Ford' } } });
  companion('Tam', 5, 5, { npc: { dead: true } });
  worldState.npcs.push({ name: 'Ferryman', status: 'ally', partyMember: true });
  assert.deepEqual(combatAllies(), [{ name: 'Sable', hp: 14, maxHp: 20, down: false }, { name: 'Brakka', hp: 0, maxHp: 12, down: true }]);
  wsNpcByName('Sable').isPC = true; worldState.activePC = 'Sable';
  assert.deepEqual(combatAllies().map(a => a.name), ['Kaelon', 'Brakka'], 'with the spotlight on Sable, the hero fights beside her and she has the player row');
});

test('the GM: the combat block names who fights beside the player, with their health, and says each acts every round', () => {
  fight(); companion('Sable', 14, 20); companion('Brakka', 0, 12);
  const b = block();
  assert.match(b, /Enemy: Mire Stalker[^\n]*\nFighting beside the player: Sable \(HP 14\/20\), Brakka \(down, HP 0\/12\) — /, b);
  assert.match(b, /each one still standing ACTS every round/);
  assert.match(b, /PARTY MEMBER SHEETS/, 'the line points at the sheets the GM already has');
  assert.equal(b.split('Fighting beside the player').length, 2, 'once');
});

test('the GM\'s list never follows the on-screen spotlight and never names a character another player plays (review of 7511a00b)', () => {
  fight(); companion('Sable', 14, 20); companion('Brakka', 7, 12);
  const names = () => combatCompanions().map(a => a.name);
  assert.deepEqual(names(), ['Sable', 'Brakka']);
  const plain = buildSysPrompt();
  wsNpcByName('Sable').isPC = true;
  assert.deepEqual(names(), ['Brakka'], 'a character another player plays acts on that player\'s word, not the GM\'s');
  const hotSeat = buildSysPrompt(); worldState.activePC = 'Sable';
  assert.deepEqual(names(), ['Brakka'], 'the spotlight changes nothing the GM is told');
  assert.equal(combatAlliesLine().indexOf('Kaelon'), -1, 'the hero is never listed as a companion the GM acts for');
  const spot = buildSysPrompt();
  assert.equal(spot.stable, hotSeat.stable); assert.equal(spot.volatile, hotSeat.volatile, 'the display pointer leaked into the prompt of a fight (MP-P2)');
  assert.equal(worldState.activePC, 'Sable', 'building the prompt did not touch the spotlight');
  worldState.activePC = 'Nobody'; combatCompanions(); combatAlliesLine(); assert.equal(worldState.activePC, 'Nobody', 'the GM\'s list reads the spotlight not at all, so it cannot heal or clear it');
  delete worldState.activePC; assert.ok(plain.volatile.indexOf('Fighting beside the player: Sable (HP 14/20), Brakka (HP 7/12)') >= 0);
  assert.deepEqual(combatAllies().map(a => a.name), ['Sable', 'Brakka'], 'the panel still shows every companion beside the player');
});

test('the GM: a hero alone gets the block byte for byte as before, and no fight means no line anywhere', () => {
  fight();
  const solo = block();
  assert.equal(solo, 'COMBAT ACTIVE (Round 2):\nEnemy: Mire Stalker HP:22/30 AC:13 Atk:+4 Dmg:1d8+2 Morale:steady\n\n', 'the solo block, to the byte');
  assert.equal(solo.indexOf('Fighting beside'), -1);
  companion('Sable', 14, 20); worldState.combat = null;
  assert.equal(buildSysPrompt().volatile.indexOf('Fighting beside the player'), -1, 'outside a fight the line is not in the prompt');
  assert.equal(combatAlliesLine().indexOf('Fighting beside the player: Sable (HP 14/20) — each one still standing ACTS every round'), 0, 'the line itself is a read of the party, fight or no fight');
});

test('the GM: the stable half of the prompt does not move when a companion joins a fight', () => {
  fight();
  const before = buildSysPrompt().stable;
  companion('Sable', 14, 20);
  assert.equal(buildSysPrompt().stable, before, 'the cached half changed');
});

test('the GM: while the player rolls, the line says a reply that only asks for a roll narrates no one', () => {
  fight(); companion('Sable', 14, 20);
  const keep = playerRollsDice;
  try {
    playerRollsDice = true; assert.match(combatAlliesLine(), /only a \[CHECK:\] request narrates no one/);
    playerRollsDice = false; assert.equal(/\[CHECK:\]/.test(combatAlliesLine()), false, 'with the GM rolling there is no such reply to speak of');
  } finally { playerRollsDice = keep; }
});

test('the panel: one row per ally, name escaped, the bar at its share, a downed ally dimmed with no bar', () => {
  const html = combatAllyRowsHtml([{ name: 'Sable <b>K</b>', hp: 14, maxHp: 20, down: false }, { name: 'Brakka', hp: 0, maxHp: 12, down: true }]);
  assert.equal(html.split("class='crow").length - 1, 2);
  assert.ok(html.indexOf('Sable &lt;b&gt;K&lt;/b&gt;') >= 0 && html.indexOf('<b>K</b>') < 0, 'the name is text, never markup');
  assert.match(html, /class='hb ab' style='width:70%'/);
  assert.match(html, /14\/20/);
  assert.match(html, /opacity:\.45[^>]*>[^]*Brakka[^]*down/);
  assert.equal(html.split("class='hb ab'").length - 1, 1, 'a downed ally has no bar');
  assert.equal(combatAllyRowsHtml([]), '');
  const noMax = combatAllyRowsHtml([{ name: 'Wisp', hp: 5, maxHp: 0, down: false }]);
  assert.ok(noMax.indexOf('NaN') < 0 && noMax.indexOf('5/5') >= 0 && noMax.indexOf('5/0') < 0 && noMax.indexOf("width:100%") >= 0, 'a sheet with no maximum reads as full at what it has, never 5/0: ' + noMax);
});

test('the panel: updateCombat paints the allies under the player row and measures their names with the others', () => {
  const src = read('ui-panels.js'), fn = /function updateCombat\(\)\{[\s\S]*?\n\}\n/.exec(src);
  assert.ok(fn, 'updateCombat was not found');
  assert.ok(fn[0].indexOf('combatAllyRowsHtml(allies)') >= 0, 'updateCombat must paint the allies through the pure renderer');
  assert.ok(fn[0].indexOf('var allies=combatAllies()') >= 0, 'and read the one list');
  assert.ok(/for\(_mi=0;_mi<allies\.length;_mi\+\+\)_mn\.push\(allies\[_mi\]\.name\)/.test(fn[0]), 'an ally\'s name must count toward the shared name column, or its bar starts elsewhere');
  assert.ok(read('index.html').indexOf('<div id="al-rows"></div></div>') >= 0, 'the combat panel has no place for the allies');
});

test('the GM: an order from the player wins, the others act on their own (owner 2026-12-15)', () => {
  fight(); companion('Sable', 14, 20); companion('Brakka', 7, 12);
  const l = combatAlliesLine();
  assert.match(l, /You decide what each does, but an order wins: when the player's message tells one of them what to do, that one does exactly that this round, and the others act on their own\./);
  assert.ok(l.indexOf('ACTS every round') < l.indexOf('an order wins'), 'after the rule that they act');
});

test('the panel: a companion\'s conditions stand with their health, as text; the GM\'s line does not change (owner 2026-12-15)', () => {
  fight(); const s = companion('Sable', 14, 20); companion('Brakka', 0, 12, { sheet: { conditions: [{ name: 'Broken <i>arm</i>' }] } });
  const line = combatAlliesLine();
  s.conditions = [{ name: 'Poisoned', effect: 'x' }, null, { name: '  ' }, 'Stunned', { name: 'Blessed' }];
  const a = combatAllies();
  assert.deepEqual(a[0].conditions, ['Poisoned', 'Stunned', 'Blessed']); assert.deepEqual(a[1].conditions, ['Broken <i>arm</i>']);
  assert.equal(combatAlliesLine(), line, 'the GM reads conditions on the party sheets');
  const html = combatAllyRowsHtml(a);
  assert.match(html, /14\/20<\/span><span class='ccond' title='Poisoned, Stunned, Blessed'>Poisoned, Stunned, Blessed<\/span>/);
  assert.match(html, /down<\/span><span class='ccond'[^>]*>Broken &lt;i&gt;arm/, 'a downed companion\'s too, and never as markup'); assert.equal(html.indexOf('<i>'), -1);
  delete s.conditions; assert.equal(combatAllies()[0].conditions, undefined); assert.equal(combatAllyRowsHtml([combatAllies()[0]]).indexOf('ccond'), -1, 'none: nothing is shown');
});

test('the panel: a row names its companion for the tap, and the name is a button for the keyboard', () => {
  fight(); companion("Sa'ble \"K\"", 14, 20); companion('Brakka', 0, 12);
  const html = combatAllyRowsHtml(combatAllies());
  assert.equal(html.split(" data-ally='").length - 1, 2, 'a downed companion has a sheet too');
  assert.equal(html.split("class='cname al' role='button' tabindex='0'").length - 1, 2);
  assert.ok(html.indexOf("data-ally='" + escHtml("Sa'ble \"K\"") + "'") >= 0);
});

if (only && !ran) { console.error('matched 0 tests for ' + JSON.stringify(only)); process.exit(1); }
if (!process.exitCode) console.log('ALL GREEN — ' + passed + ' #877 companions in combat assertions');
