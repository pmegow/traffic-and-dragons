// dev/tests-821-form-secret.js — A FORM IS NOT GIVEN AWAY (#821, owner 2026-12-03, turn 19 of The Silence Between Leaves:
// "A courier wearing a squirrel disguise leaps from an overhead bough" - "jeeze. Talk about a SPOILER").
// The GM was handed a character's two looks and told not to describe the OTHER one; nothing told it not to say that
// there IS another. These tests hold what it is told now: which look the player sees, which is hidden, and the rule
// that a form is narrated as what it simply is until the player has seen it change. And the Designer's word list, which
// warns an author whose appearance text gives the secret away.
//   node dev/tests-821-form-secret.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const engine = require('./load-engine.js'); engine.loadEngine('game.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
let count = 0, failed = 0;
global.syncUI = function () {}; global.saveAll = global.saveAll || function () {};
function test(name, fn) {
  if (only && name !== only) return;
  try { fn(); count++; console.log('PASS #821 ' + name); } catch (e) { failed++; console.error('FAIL #821 ' + name + ': ' + e.message); }
}
const PIC = 'data:image/jpeg;base64,/9j/TRUETRUETRUETRUE';
function hag(extra) { return Object.assign({ name: 'Marsh Hag', kind: 'fey crone', threat: 'deadly', notes: 'GM_NOTES', desc: 'TRUE_DESC', displayName: 'Woman', altDesc: 'ALT_DESC', altWhen: 'ALT_WHEN', portrait: PIC }, extra || {}); }
function blueprint(creatures, npc) {
  return normalizeBlueprint({ format: 'tnd-blueprint-v1', name: 'Fen', premise: 'A marsh patrol.', acts: [],
    npcs: [Object.assign({ name: 'Mara', notes: 'A guide.' }, npc || {})], creatures: creatures }, { preserveProse: true });
}
function fresh(bp) { engine.makeTestWorld(); applyBlueprint(bp); }
function formsBlock() { const v = buildSysPrompt().volatile, at = v.indexOf('FORMS (GM-only'); return at < 0 ? '' : v.slice(at, v.indexOf('\n\n', at)); }
const NPC = { desc: 'NPC_TRUE', altDesc: 'NPC_ALT', altWhen: 'NPC_WHEN' };
const WOLF = { name: 'Wolf', kind: 'beast', threat: 'low', notes: 'n', desc: 'A grey wolf.' };

test('a character in its alternate form: the GM is told that look is what the player sees, and the true one is hidden', () => {
  fresh(blueprint([WOLF], Object.assign({ startsAs: 'alternate' }, NPC)));
  const b = formsBlock();
  assert.ok(b.indexOf('Mara — now in the alternate form. The player sees: NPC_ALT. Hidden until they change (the true form): NPC_TRUE. Cue: NPC_WHEN.') >= 0, b);
  assert.equal(b.indexOf('Alternate appearance:'), -1, 'the look in use is not handed over under the word "alternate"'); assert.equal(b.indexOf('True appearance:'), -1);
  assert.ok(b.indexOf('[FORM:Mara|true] or [FORM:Mara|alternate]') >= 0, 'the tags are told as before');
});

test('a character in its true form: the alternate is the hidden one, and a change swaps them', () => {
  fresh(blueprint([WOLF], NPC));
  assert.ok(formsBlock().indexOf('Mara — now in the true form. The player sees: NPC_TRUE. Hidden until they change (the alternate form): NPC_ALT.') >= 0, formsBlock());
  applyMuts('[FORM:Mara|alternate]');
  assert.ok(formsBlock().indexOf('Mara — now in the alternate form. The player sees: NPC_ALT. Hidden until they change (the true form): NPC_TRUE.') >= 0, formsBlock());
});

test('a look that was never written is not invented: only what the entry holds is told', () => {
  fresh(blueprint([WOLF], { altDesc: 'NPC_ALT', startsAs: 'alternate' }));
  const b = formsBlock();
  assert.ok(b.indexOf('now in the alternate form. The player sees: NPC_ALT. Emit ') >= 0, b); assert.equal(b.indexOf('Hidden until'), -1, 'no true look on record, so none is named');
});

test('a form the story has not stated yet keeps both looks under their own names', () => {
  fresh(blueprint([WOLF], Object.assign({ startsAs: 'story' }, NPC)));
  const b = formsBlock();
  assert.ok(b.indexOf('Mara — now in the unstated form. True appearance: NPC_TRUE. Alternate appearance: NPC_ALT. Cue: NPC_WHEN.') >= 0, b);
  assert.equal(b.indexOf('The player sees:'), -1, 'nothing is called seen before a form is stated');
});

test('the rule: a form is narrated as what it simply is, never as a disguise, until the player has seen it change', () => {
  fresh(blueprint([WOLF], Object.assign({ startsAs: 'alternate' }, NPC)));
  const b = formsBlock(), head = b.split('\n')[0];
  assert.equal(head, 'FORMS (GM-only — these characters have a true form and an alternate; the player\'s sheet shows only the current one. ' + FORM_SECRET + '):');
  ['Until the player has seen one change', 'never say or hint that it is a disguise', 'a glamour', 'never describe or name the other form', 'never call it by a word that gives the other form away'].forEach(x => assert.ok(FORM_SECRET.indexOf(x) >= 0, x));
  assert.equal(buildSysPrompt().stable.indexOf(FORM_SECRET), -1, 'the rule rides with the live block, in the half that is not cached');
});

test('a creature with two forms carries the same rule on its own bestiary line, and a plain creature does not', () => {
  fresh(blueprint([hag(), WOLF]));
  const st = buildSysPrompt().stable, at = st.indexOf('FORMS: it has a TRUE form and an ALTERNATE form'), line = st.slice(at, st.indexOf('\n', at));
  assert.ok(at >= 0); assert.ok(line.indexOf('In a fight, use the tag printed on that foe\'s own line.' + FORM_SECRET_CREATURE + ' | ') >= 0, 'the rule closes the forms note: ' + line.slice(-260));
  ['Until the player has seen an individual change', 'never say or hint that it is a disguise', 'never describe the other form'].forEach(x => assert.ok(FORM_SECRET_CREATURE.indexOf(x) >= 0, x));
  assert.equal(st.split(FORM_SECRET_CREATURE).length - 1, 1, 'once: the wolf has no forms and no rule');
});

test('a campaign with no forms is told nothing of them', () => {
  fresh(blueprint([WOLF]));
  const p = buildSysPrompt(), both = p.stable + p.volatile;
  ['FORMS (GM-only', 'FORMS: it has', FORM_SECRET, FORM_SECRET_CREATURE, 'The player sees:', 'Hidden until'].forEach(x => assert.equal(both.indexOf(x), -1, x));
});

test('the Designer\'s word list finds what gives a form away, in the order written', () => {
  assert.deepEqual(formSpoilerWords('Disguised initiallly as a squirrel fey messenger.'), ['Disguised'], 'the owner\'s own entry');
  assert.deepEqual(formSpoilerWords('A cheerful miller, secretly a werewolf in his true form.'), ['secretly', 'true form']);
  assert.deepEqual(formSpoilerWords('An illusion of a merchant; really a hag posing as one.'), ['illusion', 'really a hag', 'posing as']);
  ['A glamoured knight', 'A shapeshifter', 'a shape-changed wolf', 'She pretends to be a nun', 'Masquerading as the duke', 'In truth a demon', 'in the guise of a monk', 'a false face of wax', 'actually an assassin', 'Wears a glamor'].forEach(s => assert.equal(formSpoilerWords(s).length, 1, s + ' -> ' + JSON.stringify(formSpoilerWords(s))));
  assert.deepEqual(formSpoilerWords('Posing as a merchant, a disguised hag.'), ['Posing as', 'disguised'], 'as written, not in the order of the table');
  assert.deepEqual(formSpoilerWords('A disguise, a DISGUISE, a disguise.'), ['disguise'], 'a word is named once');
});

test('the word list is quiet on a plain look', () => {
  ['A russet squirrel fey in a messenger\'s sash, bright-eyed and quick.', 'A handsome woman in a grey travelling cloak', 'She appears to be in her fifties, and wears a wooden mask.',
    'A tall man with a truly enormous beard; his form is stooped.', 'A glamorous woman in silk.', 'A really tall actor in a mask of leaves.', '', null, undefined].forEach(s => assert.deepEqual(formSpoilerWords(s), [], String(s)));
});

test('the Designer warns under every appearance field and refuses nothing', () => {
  const src = fs.readFileSync(path.join(__dirname, '../blueprint-designer.html'), 'utf8');
  assert.equal(src.split('+formSpoilNote(').length - 1, 3, 'a creature\'s appearance, an NPC\'s, and the alternate\'s');
  ['formSpoilNote("creature",i,"desc",C.desc)', 'formSpoilNote(sec,i,"desc",o.desc)', 'formSpoilNote(sec,i,"altDesc",o.altDesc)', 'if((sec==="npc"||sec==="creature")&&(k==="desc"||k==="altDesc"))formSpoilPaint(sec,i,k,v);'].forEach(x => assert.ok(src.indexOf(x) >= 0, x));
  const at = src.indexOf('function formSpoilText('), body = src.slice(at, src.indexOf('function formSpoilPaint(', at) + 400);
  assert.equal(/throw|return false|setStatus\(/.test(body), false, 'a warning only: no refusal and no error line');
});

console.log('#821 form secret: ' + count + ' passed, ' + failed + ' failed');
if (only && !count && !failed) { console.error('matched 0 tests'); process.exit(2); }
process.exitCode = failed ? 1 : 0;
