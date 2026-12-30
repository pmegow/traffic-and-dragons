// dev/tests-819-render-others.js — #819 (owner 2026-12-03, a render of Kaelon and Sable Kestrelwick: "Kaelon looks good,
// however Sable looks like a human that she isn't. Let's make sure that if a character is in a render that the gm checks
// their character sheet for a description, and if found includes it in the prompt").
// The render request described the hero and the party and nobody else. A character who stands in the scene without
// being of the party is now described from their own record: the sheet, else the form they are in, else the words the
// story has called them by.
//   node dev/tests-819-render-others.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path'), engine = require('./load-engine.js'); engine.loadEngine('game.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
let count = 0, failed = 0;
global.showToast = function () {}; global.syncUI = function () {}; global.saveAll = global.saveAll || function () {};
function test(name, fn) {
  if (only && name !== only) return;
  try { fn(); count++; console.log('PASS #819 ' + name); } catch (e) { failed++; console.error('FAIL #819 ' + name + ': ' + e.message); }
}
const SABLE = 'Sable Kestrelwick', LOOK = 'A lithe, stoic border scout standing over six feet tall, Sable bears sweeping velvet-furred stag antlers that crest through braided russet hair. Her skin is weathered like dried birchbark.', MARK = 'A fresh jagged puncture through her living bark cuirass that seeps pale amber sap.';
function setup() { engine.makeTestWorld(); worldState.turn = 15; worldState.npcs = []; memory.npcs = memory.npcs || {}; worldState.sceneRefs = { active: null }; worldState.castLast = null; delete worldState.nameGate; }
// a character on the roster; `here` puts them in the scene now (last seen at this very spot, this turn or `seen`)
function npc(name, o) {
  o = o || {}; const row = Object.assign({ name: name, status: 'neutral', met: 1, pronouns: 'she/her' }, o.row || {}); worldState.npcs.push(row);
  memory.npcs[name] = Object.assign({ events: [], aliases: [] }, o.here === false ? { lastSeenAt: 'Somewhere Else', lastSeenTurn: 3 } : { lastSeenAt: currentNodeKey(), lastSeenTurn: typeof o.seen === 'number' ? o.seen : worldState.turn });
  return row;
}
const sheet = extra => Object.assign({ name: SABLE, gender: 'F', age: 42, ancestry: 'Elf', cls: 'Ranger', appear: LOOK, mark: MARK, inventory: [] }, extra || {});
const hero = () => JSON.parse(JSON.stringify(worldState.character));
const texts = ctx => renderOthersFor(ctx || null).map(o => o.text);
const request = (party, others) => buildSceneRenderRequest(hero(), party || [], { location: 'Forest Road', region: 'The Tanglewood', weather: 'frost' }, undefined, others);

test('the owner\'s case: a character in the scene with a sheet of her own, not of the party, is described from that sheet', () => {
  setup(); npc(SABLE, { row: { charSheet: sheet(), partyMember: false, nameGiven: 5 } });
  const got = renderOthersFor(null); assert.deepEqual(got.map(o => o.name), [SABLE]);
  assert.equal(got[0].text, SABLE + ', a female 42 Elf Ranger, ' + LOOK + ', ' + MARK, 'her sheet, in the words a party member gets');
  const rq = request([], texts());
  assert.ok(rq.indexOf('Others in the scene, not of the party — paint each one the scene has in view, describe each exactly as written, do not invent appearance: ' + got[0].text + '. ') >= 0, 'the request carries her to the writer');
  assert.match(rq, /stag antlers/); assert.match(rq, /birchbark/); assert.match(rq, /braided russet hair/);
  assert.ok(rq.indexOf('Others in the scene') > rq.indexOf('Protagonist (') && rq.indexOf('Others in the scene') < rq.indexOf('Spell out each character'), 'after the protagonist, before the spell-out rule');
});

test('a scene with nobody else in it asks exactly what it asked before', () => {
  setup(); const c = hero(), w = { location: 'X', region: 'Y', weather: 'mist' }, party = [{ name: 'Daeris', charSheet: { gender: 'F', age: 30, ancestry: 'Human', cls: 'Cleric', appear: 'grey-eyed', inventory: [] } }];
  for (const p of [[], party]) { const base = buildSceneRenderRequest(c, p, w); assert.equal(buildSceneRenderRequest(c, p, w, undefined, []), base); assert.equal(buildSceneRenderRequest(c, p, w, undefined, undefined), base); assert.equal(base.indexOf('Others in the scene'), -1); }
  assert.deepEqual(renderOthersFor(null), [], 'an empty roster names nobody');
  const past = { scene: 'A dry room.', timeText: 'Day 1, noon', weatherInProse: false }; assert.equal(buildSceneRenderRequest(c, [], w, past, []), buildSceneRenderRequest(c, [], w, past), 'a past frame too');
  // with a party, the others come after the party
  const rq = buildSceneRenderRequest(c, party, w, undefined, ['A, a guard']); assert.ok(rq.indexOf('Others in the scene') > rq.indexOf('Party members also present'));
});

test('only those in the scene now, alive, and not already listed with the party', () => {
  setup();
  npc('Elsewhere Ell', { here: false, row: { charSheet: sheet({ name: 'Elsewhere Ell' }) } });
  npc('Dead Dunn', { row: { charSheet: sheet({ name: 'Dead Dunn' }), dead: true } });
  npc('Party Pell', { row: { charSheet: sheet({ name: 'Party Pell' }), partyMember: true } });
  npc(SABLE, { row: { charSheet: sheet(), nameGiven: 1 } });
  assert.deepEqual(renderOthersFor(null).map(o => o.name), [SABLE]);
  assert.deepEqual(livingPartyCompanions().map(p => p.name), ['Party Pell'], 'the party member is the party\'s, as before');
  // the cast is the authority on who is in the scene: one a later cast leaves out is gone
  worldState.castLast = { node: locResolve(currentNodeKey()), turn: worldState.turn + 1, names: [] }; assert.deepEqual(renderOthersFor(null), [], 'left out of the latest cast here: not painted');
});

test('with no sheet: the form they are in, never the other one; else the words the story calls them by; else nothing', () => {
  setup();
  const two = npc('The Ash-Masked Courier', { row: { pronouns: 'he/him', desc: 'A gaunt man with a burned jaw.', altDesc: 'A courier in an ash-grey mask and a long waxed coat.', form: 'alternate', nameGiven: 1 } });
  assert.deepEqual(texts(), ['The Ash-Masked Courier, male, A courier in an ash-grey mask and a long waxed coat.'], 'the alternate form\'s look, and not a word of the true one');
  two.form = 'true'; assert.deepEqual(texts(), ['The Ash-Masked Courier, male, A gaunt man with a burned jaw.']);
  setup(); npc('Tallow', { row: { pronouns: 'they/them', seenAs: 'a soot-fingered lamplighter', nameGiven: 1 } });
  assert.deepEqual(texts(), ['Tallow, androgynous, whom the story describes as: a soot-fingered lamplighter']);
  setup(); npc('King Grist', { row: { pronouns: '', nameGiven: 1 } }); assert.deepEqual(texts(), [], 'nothing on record: left to the scene, as before');
  // a sheet with no look on it is no description: the next source is asked
  setup(); npc('Bare Bren', { row: { charSheet: sheet({ name: 'Bare Bren', appear: '', mark: '' }), seenAs: 'a tall reeve', nameGiven: 1 } }); assert.deepEqual(texts(), ['Bare Bren, female, whom the story describes as: a tall reeve']);
  // a mark alone is a look
  setup(); npc('Scar Sel', { row: { charSheet: sheet({ name: 'Scar Sel', appear: '' }), nameGiven: 1 } }); assert.deepEqual(texts(), ['Scar Sel, a female 42 Elf Ranger, ' + MARK]);
});

test('a character whose name the story has not given is labelled as the player knows them', () => {
  setup(); worldState.nameGate = 1; npc(SABLE, { row: { charSheet: sheet(), seenAs: 'stag-antlered spearguard' } });
  const t = texts()[0]; assert.ok(t, 'she is described'); assert.equal(t.indexOf('Kestrelwick'), -1, 'the name is not handed to a prompt the player reads: ' + t.slice(0, 80));
  assert.ok(t.indexOf(npcShownName(SABLE)) === 0, 'labelled as the panels label her'); assert.match(t, /stag antlers/);
  worldState.npcs[0].nameGiven = 9; assert.ok(texts()[0].indexOf(SABLE + ', a female') === 0, 'once the story gives the name, by name');
});

test('at most four, the ones seen most lately first; a long description is cut at a word', () => {
  setup(); ['Ann', 'Bex', 'Cal', 'Dov', 'Eli', 'Fen'].forEach((n, i) => npc(n + ' Row', { seen: 10 + i, row: { seenAs: 'a figure ' + n, nameGiven: 1 } }));
  assert.equal(RENDER_OTHERS_MAX, 4); assert.deepEqual(renderOthersFor(null).map(o => o.name), ['Fen Row', 'Eli Row', 'Dov Row', 'Cal Row']);
  setup(); npc('Long Lin', { row: { charSheet: sheet({ name: 'Long Lin', appear: 'tall and ' + 'very '.repeat(400) + 'thin' }), nameGiven: 1 } });
  const t = texts()[0]; assert.ok(t.length <= RENDER_OTHER_CHARS + 1, 'cut: ' + t.length); assert.match(t, /very…$/, 'at a word, with an ellipsis'); assert.ok(t.indexOf('Long Lin, a female 42 Elf Ranger, tall and very') === 0);
});

test('a past frame: the ones its own prose names, whoever stands in the scene now', () => {
  setup(); npc(SABLE, { here: false, row: { charSheet: sheet(), nameGiven: 1 } }); npc('Tallow', { row: { seenAs: 'a soot-fingered lamplighter', nameGiven: 1 } });
  const ctx = prose => ({ live: false, turn: 4, prose: prose });
  assert.deepEqual(renderOthersFor(ctx('Sable Kestrelwick leans on her spear.')).map(o => o.name), [SABLE], 'named in full; the one who is here now and not named is not in that frame');
  assert.deepEqual(renderOthersFor(ctx('"Hold still," Sable says.')).map(o => o.name), [SABLE], 'by first name');
  assert.deepEqual(renderOthersFor(ctx('The road is empty under the boughs.')), [], 'nobody named: nobody added');
  assert.deepEqual(renderOthersFor(ctx('Unsable ground gives way.')), [], 'a name inside another word is not a mention');
  assert.deepEqual(renderOthersFor({ live: true, turn: 15 }).map(o => o.name), ['Tallow'], 'the live frame asks who is here now');
});

test('the render hands them over on both paths, read before the wait for the writer', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8'), a = src.indexOf('async function doRender('), fn = src.slice(a, src.indexOf('\nasync function ', a + 10) > 0 ? src.indexOf('\nasync function ', a + 10) : a + 6000);
  const read = fn.indexOf('others=renderOthersFor(hist?ctx:null).map(function(o){return o.text;});'), wait = fn.indexOf('await callGM(');
  assert.ok(read > 0 && wait > read, 'the others are read before the writer is asked');
  assert.ok(fn.indexOf('weatherInProse:ctx.weatherInProse},others,adultMode):buildSceneRenderRequest(c,party,w,undefined,others,adultMode);') > 0, 'a past frame and the live one both carry them');
});

console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
process.exit(failed || (only && !count) ? 1 : 0);
