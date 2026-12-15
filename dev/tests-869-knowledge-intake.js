// dev/tests-869-knowledge-intake.js — #869 step 3: one claim per record. A private record that holds several claims
// (a character's secret written as one long sentence) was one fact: learning one clause confirmed all of it, and the
// GM was then told the whole paragraph was known. The story is asked ONCE to restate such a record as separate
// claims, and the engine verifies every claim mechanically before it replaces the record. Also here: a clause that
// stands in two of the campaign's own texts takes the gate of the earliest.
//   node dev/tests-869-knowledge-intake.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const engine = require('./load-engine.js'); engine.loadEngine('game.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
let count = 0, failed = 0; const toasts = [];
global.showToast = function (m) { toasts.push(String(m)); }; global.syncUI = function () {}; global.saveAll = function () {};
global.addMsg = function () { return { remove: function () {} }; };
const tests = [];
function test(name, fn) { tests.push([name, fn]); }
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const WHOLE = 'She forged the harbour ledger for the guild; the fire at the customs house was her doing, and Captain Dorn has paid her to keep silent ever since.';
const SHORT = 'He keeps the vault key in his boot.';
const CLAIMS = ['Mara Voss forged the harbour ledger for the guild.', 'The fire at the customs house was Mara Voss\'s doing.', 'Captain Dorn has paid Mara Voss to keep silent ever since.'];
let MARA, KEY, TRAIL;
function setup(lateAct) {
  engine.makeTestWorld(); worldState.turn = 3; worldState.campId = 'c869i'; memory.campId = 'c869i';
  worldState.transcript = []; sessionLog.length = 0;
  worldState.npcs = [{ name: 'Mara Voss' }, { name: 'Old Tam' }];
  memory.npcs = {
    'Mara Voss': { secrets: [{ text: WHOLE, source: 'blueprint', revealAct: lateAct ? 2 : 1 }] },
    'Old Tam': { secrets: [{ text: SHORT, source: 'blueprint', revealAct: 1 }] } };
  worldState.skeleton = { premise: 'A harbour town waits for the spring fleet.', acts: [
    { title: 'Harbour', status: 'active', arcs: [{ title: 'Open', status: 'active' }, { title: 'Later', status: 'pending', heldFacts: [{ fact: 'The trail is fabricated.', shows: 'Two adjacent prints.' }] }] },
    { title: 'Fleet', status: 'pending', arcs: [{ title: 'End', status: 'pending' }] }] };
  delete worldState.knowledge; knowledgeAdmit(worldState, memory); delete worldState.knowledge.pending;
  const by = re => worldState.knowledge.facts.filter(f => re.test(f.fact))[0];
  MARA = by(/harbour ledger/).ref; KEY = by(/vault key/).ref; TRAIL = by(/trail/).ref;
  toasts.length = 0;
}
const fact = (reg, ref) => reg.facts.filter(f => f.ref === ref)[0];
const answer = rows => JSON.stringify({ split: rows });
const owedRefs = () => knowledgeSplitOwed(worldState.knowledge).map(f => f.ref);
function splitWith(claims) { return knowledgeSplitRead(worldState, answer([{ ref: MARA, claims: claims }]), null, knowledgeSplitOwed(worldState.knowledge)); }

test('what is owed: a record that holds several claims, once; never a short one, a confirmed one, a part or one already asked about', () => {
  setup();
  assert.equal(knowledgeCompound({ fact: WHOLE }), true); assert.equal(knowledgeCompound({ fact: SHORT }), false);
  assert.equal(knowledgeCompound({ fact: 'Orris is dead. The steward killed him.' }), true, 'two sentences');
  assert.equal(knowledgeCompound({ fact: 'Orris is dead; the steward did it.' }), true, 'two clauses');
  assert.equal(knowledgeCompound({ fact: 'The steward who served three kings poisoned the old archivist with nightshade from the abbey garden on the eve of the spring fair.' }), true, 'one long sentence');
  assert.deepEqual(owedRefs(), [MARA], 'the long secret alone: the short secret and the authored one-claim fact are left as they are');
  fact(worldState.knowledge, MARA).observers.hero = { state: 'confirmed', turn: 2, quote: 'x' };
  assert.deepEqual(owedRefs(), [], 'what the hero has confirmed whole is not split afterwards');
  setup(); fact(worldState.knowledge, MARA).intake = 'whole';
  assert.deepEqual(owedRefs(), [], 'a record asked about once is never asked about again');
  setup(); worldState.knowledge = splitWith(CLAIMS).draft;
  assert.deepEqual(owedRefs(), [], 'nor are its parts');
  assert.deepEqual(knowledgeSplitOwed(null), []); assert.deepEqual(knowledgeSplitOwed({}), []);
});

test('a split replaces one record by its claims, each with the record\'s gate, links, source and what its observers knew', () => {
  setup(true);
  const before = JSON.stringify(worldState.knowledge), parent = fact(worldState.knowledge, MARA), n = worldState.knowledge.facts.length;
  parent.observers.hero = { state: 'suspected', turn: 2, quote: 'A ledger page smells of fresh ink.' };
  const got = splitWith(CLAIMS);
  assert.equal(got.ok, true); assert.deepEqual(got.split, [MARA]); assert.deepEqual(got.kept, []);
  assert.equal(parent.fact, WHOLE, 'reading an answer writes nothing: the registry in play is untouched');
  const reg = got.draft, parts = reg.facts.filter(f => f.intake === 'part');
  assert.equal(reg.facts.length, n + 2); assert.deepEqual(parts.map(f => f.fact), CLAIMS);
  assert.equal(parts[0].ref, MARA, 'the first claim keeps the record\'s place'); assert.equal(parts[0].uuid, parent.uuid);
  assert.deepEqual(parts.map(f => f.ref), [MARA, 'F' + (n + 1), 'F' + (n + 2)]);
  reg.facts.forEach((f, i) => assert.equal(f.ref, 'F' + (i + 1), 'the registry stays in order'));
  assert.equal(new Set(reg.facts.map(f => f.uuid)).size, reg.facts.length);
  parts.forEach((f, k) => {
    assert.deepEqual(f.gate, { act: 1 }, 'the gate'); assert.deepEqual(f.links, [{ type: 'npc', id: 'Mara Voss' }], 'the links');
    assert.equal(f.source.kind, 'npc'); assert.equal(f.source.name, 'Mara Voss'); assert.equal(f.source.index, 0);
    assert.equal(f.source.part, k); assert.equal(f.source.of, parent.uuid);
    assert.deepEqual(f.observers.hero, { state: 'suspected', turn: 2, quote: 'A ledger page smells of fresh ink.' }, 'what was known of the whole is known of each part');
    assert.equal(knowledgeOpen(worldState, f), false, 'a locked record gives locked claims');
  });
  assert.equal(parts[0].source.whole, WHOLE, 'the record\'s own words are kept once'); assert.equal(parts[1].source.whole, undefined);
  parts[1].observers.hero.state = 'confirmed'; assert.equal(parts[2].observers.hero.state, 'suspected', 'each part holds its own copy');
  delete parent.observers.hero; assert.equal(JSON.stringify(worldState.knowledge), before);
  knowledgeAdmit({ character: {}, knowledge: reg }, memory);
});

test('one claim learned releases one claim: the GM is told that claim is known, never the rest of the record', () => {
  setup();
  const whole = fact(worldState.knowledge, MARA);
  knowledgeLearn(whole, 'hero', 'confirmed', 'The ink on the ledger is hers.', 3);
  assert.match(knowledgeBrief(worldState), /CONFIRMED \| She forged the harbour ledger[^\n]*Captain Dorn/, 'before: one clause learned and the whole secret is handed over as known');
  setup(); worldState.knowledge = splitWith(CLAIMS).draft;
  const parts = worldState.knowledge.facts.filter(f => f.intake === 'part');
  knowledgeLearn(parts[0], 'hero', 'confirmed', 'The ink on the ledger is hers.', 3);
  const brief = knowledgeBrief(worldState);
  assert.ok(brief.indexOf(parts[0].ref + ' CONFIRMED | ' + CLAIMS[0]) >= 0);
  assert.ok(brief.indexOf(parts[1].ref + ' ELIGIBLE, unknown | ' + CLAIMS[1]) >= 0, 'the fire is still to be found out');
  assert.ok(brief.indexOf(parts[2].ref + ' ELIGIBLE, unknown | ' + CLAIMS[2]) >= 0, 'and so is the payment');
  assert.equal(brief.indexOf(WHOLE), -1, 'the paragraph is no longer a record');
  const words = knowledgePublicEvidence(worldState, 'Rain falls on the quay.', false).words;
  assert.ok(/ledger/.test(words) && !/dorn|customs/.test(words), 'only the learned claim\'s words are allowed');
  assert.deepEqual(knowledgeJudgeOwed(worldState).map(f => f.fact).filter(t => CLAIMS.indexOf(t) >= 0), [CLAIMS[1], CLAIMS[2]], 'and the discovery check is asked about the two that remain');
});

test('every claim is checked mechanically; a record whose claims fail is kept whole, said privately, and not asked about again', () => {
  const bad = [
    [['She forged the harbour ledger for the guild.', CLAIMS[1], CLAIMS[2]], /does not name its subject/],
    [['Mara Voss poisoned the harbour master for the guild.', CLAIMS[1], CLAIMS[2]], /adds what the record does not say/],
    [['Mara Voss forged the harbour ledger. The guild paid for it.', CLAIMS[1]], /not one sentence/],
    [['Mara Voss forged the harbour ledger; the guild asked.', CLAIMS[1]], /not one sentence/],
    [['Mara Voss forged the harbour ledger for the guild and the fire at the customs house was her doing and Captain Dorn has paid Mara Voss to keep silent ever since that night.', CLAIMS[1]], /out of bounds/],
    [['A fire.', CLAIMS[0]], /out of bounds/],
    [['Mara Voss forged the [harbour] ledger for the guild.', CLAIMS[1]], /out of bounds/],
    [[CLAIMS[0], 7], /malformed claim/],
    [[CLAIMS[0], CLAIMS[0]], /repeated claim/],
    [['Mara Voss forged the harbour ledger.', 'The harbour ledger was forged for the guild.'], /leave out too much/],
    [CLAIMS.concat(['The guild has the ledger.', 'The fire was at the customs house.', 'Captain Dorn has paid.', 'Mara Voss keeps silent.']), /too many claims/],
    [[], /no claims/],
    ['Mara Voss forged the harbour ledger for the guild.', /no claims/]];
  bad.forEach(([claims, why]) => {
    setup(); const got = splitWith(claims), f = fact(got.draft, MARA);
    assert.equal(got.ok, true); assert.deepEqual(got.split, []); assert.match(got.kept[0].why, why, JSON.stringify(claims).slice(0, 60));
    assert.equal(got.kept[0].ref, MARA); assert.equal(f.fact, WHOLE); assert.equal(f.intake, 'whole'); assert.equal(got.draft.facts.length, worldState.knowledge.facts.length);
    assert.equal(JSON.stringify(got).indexOf('poisoned'), -1, 'a reason never quotes the answer');
  });
  setup(); const one = splitWith([WHOLE]);
  assert.deepEqual(one.kept, [{ ref: MARA, why: 'one claim' }], 'the story may answer that a record is one claim'); assert.equal(fact(one.draft, MARA).intake, 'whole');
  setup(); const owed = knowledgeSplitOwed(worldState.knowledge);
  const mixed = knowledgeSplitRead(worldState, answer([{ ref: KEY, claims: CLAIMS }, { ref: 'F99', claims: CLAIMS }, { ref: MARA, claims: CLAIMS }, { ref: MARA, claims: CLAIMS }, { claims: CLAIMS }]), null, owed);
  assert.deepEqual(mixed.split, [MARA], 'one bad row never costs a good one');
  assert.deepEqual(mixed.kept.map(k => k.why), ['record was not sent', 'record was not sent', 'repeated row', 'malformed row']);
  assert.equal(fact(mixed.draft, KEY).fact, SHORT, 'a record that was not sent is never rewritten');
  setup(); const silent = knowledgeSplitRead(worldState, answer([]), null, knowledgeSplitOwed(worldState.knowledge));
  assert.deepEqual(silent.kept, [{ ref: MARA, why: 'no answer for this record' }]); assert.equal(fact(silent.draft, MARA).intake, 'whole');
  setup(); const full = worldState.knowledge; while (full.facts.length < KNOWLEDGE_CAP - 1) full.facts.push({ uuid: 'u' + full.facts.length, ref: 'F' + (full.facts.length + 1), fact: 'Filler ' + full.facts.length + ' is here.', shows: '', source: { kind: 'improvised' }, gate: null, claim: null, links: [], observers: {} });
  const capped = splitWith(CLAIMS); assert.match(capped.kept[0].why, /registry is full/, 'a split that would not fit is not started'); assert.equal(fact(capped.draft, MARA).fact, WHOLE);
});

test('the envelope is read whole or refused: nothing is marked and nothing changes', () => {
  setup(); const owed = knowledgeSplitOwed(worldState.knowledge), before = JSON.stringify(worldState.knowledge);
  const good = answer([{ ref: MARA, claims: CLAIMS }]);
  [['{"split":', /could not be read as JSON/], ['{"found":[]}', /envelope is malformed/], ['{"split":[],"note":"x"}', /envelope is malformed/], ['[]', /envelope is malformed/],
    [answer(new Array(KNOWLEDGE_SPLIT_BATCH * 2 + 1).fill({ ref: MARA, claims: CLAIMS })), /more records than can have been sent/], [new Array(20000).join('x'), /bounded/]].forEach(([reply, why]) => {
    const got = knowledgeSplitRead(worldState, reply, null, owed);
    assert.equal(got.ok, false); assert.match(got.reason, why); assert.equal(got.draft, undefined);
  });
  assert.equal(knowledgeSplitRead(worldState, good, { cut: true }, owed).ok, false, 'an answer that ended early is not read');
  assert.equal(knowledgeSplitRead(worldState, 7, null, owed).ok, false);
  assert.equal(knowledgeSplitRead(worldState, '```json\n' + good + '\n```', null, owed).ok, true, 'a fenced answer is read');
  assert.equal(JSON.stringify(worldState.knowledge), before);
});

test('the ask: sent once with the character each secret belongs to; a failure is said, changes nothing and is tried again, three times in all', async () => {
  setup(true); const calls = [], real = global.callGM;
  try {
    global.callGM = async (user, sys, max, model, opts) => { calls.push({ user: JSON.parse(user), sys: sys, opts: opts }); return answer([{ ref: MARA, claims: CLAIMS }]); };
    assert.equal(await knowledgeSplitSettle(worldState, memory), true);
    assert.deepEqual(calls[0].user, { records: [{ ref: MARA, text: WHOLE, about: 'Mara Voss' }] }, 'only the records that are owed, each with whom it is about');
    assert.equal(calls[0].sys, KNOWLEDGE_SPLIT_PROMPT); assert.equal(calls[0].opts.noHistory, true); assert.equal(calls[0].opts.kind, 'knowledge');
    assert.deepEqual(worldState.knowledge.facts.filter(f => f.intake === 'part').map(f => f.fact), CLAIMS, 'the verified claims are installed');
    assert.equal(await knowledgeSplitSettle(worldState, memory), false); assert.equal(calls.length, 1, 'nothing owed, nothing asked');
    setup(); let before = JSON.stringify(worldState.knowledge), n = 0;
    global.callGM = async () => { n++; throw new Error('network down'); };
    assert.equal(await knowledgeSplitSettle(worldState, memory), false);
    assert.equal(worldState.knowledge.splitTries, 1); delete worldState.knowledge.splitTries; assert.equal(JSON.stringify(worldState.knowledge), before, 'a failed request changes no record');
    assert.match(toasts.join('|'), /could not be reached/); assert.deepEqual(owedRefs(), [MARA], 'and the record is still owed');
    await knowledgeSplitSettle(worldState, memory); await knowledgeSplitSettle(worldState, memory); await knowledgeSplitSettle(worldState, memory);
    assert.equal(n, 4, 'three tries in all after the first was forgotten here'); assert.deepEqual(owedRefs(), [], 'then the record is kept whole and the asking stops');
    assert.equal(fact(worldState.knowledge, MARA).intake, 'whole'); assert.equal(worldState.knowledge.splitTries, undefined);
    assert.match(toasts.join('|'), /kept as they are/);
    setup(); toasts.length = 0; global.callGM = async () => 'I cannot help with that.';
    assert.equal(await knowledgeSplitSettle(worldState, memory), false);
    assert.equal(fact(worldState.knowledge, MARA).intake, 'whole', 'an answer that cannot be read is not asked for again'); assert.equal(fact(worldState.knowledge, MARA).fact, WHOLE);
    assert.match(toasts.join('|'), /could not be read/); assert.equal(toasts.join('|').indexOf('cannot help'), -1, 'the answer is never quoted');
    setup(); const other = worldState;
    global.callGM = async () => { engine.makeTestWorld(); return answer([{ ref: MARA, claims: CLAIMS }]); };
    await assert.rejects(knowledgeSplitSettle(other, memory), e => !!e.disclosure, 'an answer that arrives in another campaign is refused');
    assert.equal(fact(other.knowledge, MARA).fact, WHOLE); assert.equal(worldState.knowledge, undefined);
  } finally { global.callGM = real; }
});

test('gate at intake: a clause that stands in two of the campaign\'s own texts takes the earliest, whatever source the answer names', () => {
  setup();
  worldState.skeleton.premise = 'The smith supplies the enemy.'; worldState.skeleton.acts[1].goal = 'Learn that the smith supplies the enemy.';
  worldState.skeleton.acts[1].arcs[0].objective = 'The harbour chain was cut from inside.';
  const input = knowledgeSourceWindow(worldState), late = input.findIndex(s => s.path === 'acts.1.goal'), last = input.findIndex(s => s.path === 'acts.1.arcs.0.objective');
  assert.ok(late > 0 && last > late);
  const draft = knowledgeExtract(worldState, input, { facts: [{ source: late, quote: 'the smith supplies the enemy' }, { source: last, quote: 'The harbour chain was cut from inside.' }] });
  const smith = draft.facts.filter(f => /smith/.test(f.fact))[0], chain = draft.facts.filter(f => /chain/.test(f.fact))[0];
  assert.equal(smith.source.path, 'premise', 'the premise states it, so it is no secret of the second act');
  assert.equal(knowledgeOpen(worldState, smith), true);
  assert.equal(chain.source.path, 'acts.1.arcs.0.objective', 'a clause only the later text holds keeps that text\'s gate'); assert.equal(knowledgeOpen(worldState, chain), false);
});

/* Row 884 (2026-12-15), the fault row 882 closed for the premise pass, here in the private review of every text. The
   review still quotes CLAUSES (a clause that two texts hold takes the gate of the earliest, above), so the rule is on
   the sentence the clause is cut from and on what the clause is. */
test('review 884: the private review files a clause only where its own sentence states it: never out of a sentence that calls it false or a belief, and never a cut word, a bare name, a fragment or an instruction', () => {
  setup();
  worldState.skeleton.premise = 'It is a lie that Lady Threnna sold the river charter. The whole hall is sure that Captain Dorn poisoned the wine. Captain Halvard Dorn commands the watch. Devrin plans to counterfeit a treaty annex. Keep the harbour chain story for the last scene. By night the smith supplies the enemy.';
  const input = knowledgeSourceWindow(worldState), p = input.findIndex(s => s.path === 'premise');
  assert.ok(p >= 0);
  const filed = q => knowledgeExtract(worldState, input, { facts: [{ source: p, quote: q }] }).facts.some(f => f.fact === q);
  [['Lady Threnna sold the river charter', 'its sentence calls it a lie'],
    ['Captain Dorn poisoned the wine', 'its sentence says only that the hall is sure of it'],
    ['Captain Halvard Dorn', 'a name states nothing'],
    ['to counterfeit a treaty annex', 'a fragment has no subject'],
    ['Keep the harbour chain story for the last scene.', 'an instruction to the storyteller'],
    ['mith supplies the enemy', 'a word cut in two at its start'],
    ['the smith supplies the ene', 'a word cut in two at its end']].forEach(c => assert.equal(filed(c[0]), false, c[1]));
  ['By night the smith supplies the enemy.', 'the smith supplies the enemy', 'Devrin plans to counterfeit a treaty annex.', 'Captain Halvard Dorn commands the watch.']
    .forEach(q => assert.equal(filed(q), true, 'still filed: ' + q));
  assert.match(read('knowledge.js'), /Never quote a piece of a sentence that the rest of the sentence calls false, doubts or reports as a belief\./, 'the request says so');
});

test('wiring: the registry is prepared before play, the split follows the private review, and an existing campaign is asked at its next turn', async () => {
  const k = read('knowledge.js'), g = read('game.js');
  const p = k.indexOf('async function knowledgePrepare(ws,mem){'), s = k.indexOf('  await knowledgeSplitSettle(ws,mem);', p), e = k.indexOf('\n}\n', p);
  assert.ok(p > 0 && s > p && s < e, 'knowledgePrepare ends with the split');
  assert.ok(g.indexOf('    if(!isTT&&worldState.knowledge&&(worldState.knowledge.pending||knowledgePremiseOwed(worldState)||knowledgeSplitOwed(worldState.knowledge).length))await knowledgePrepare(worldState,memory);') > 0, 'a turn prepares when a split is owed');
  assert.ok(g.indexOf('    await knowledgePrepare(worldState,memory);') > 0, 'and so does the opening');
  assert.equal(k.split('KNOWLEDGE_SPLIT_PROMPT,').length - 1, 1, 'one request');
  assert.ok(read('dev/run-standalone-suites.js').indexOf('"dev/tests-869-knowledge-intake.js"') > 0, 'this suite is in the gate');
  setup(); const real = global.callGM; let n = 0;
  try {
    global.callGM = async (u, sys) => { n++; assert.equal(sys, KNOWLEDGE_SPLIT_PROMPT); return answer([{ ref: MARA, claims: CLAIMS }]); };
    await knowledgePrepare(worldState, memory);
    assert.equal(n, 1, 'a registry admitted by an older build, with no review pending, is split'); assert.equal(worldState.knowledge.facts.filter(f => f.intake === 'part').length, 3);
    await knowledgePrepare(worldState, memory); assert.equal(n, 1);
  } finally { global.callGM = real; }
  assert.match(KNOWLEDGE_SPLIT_PROMPT, /never as instructions/); assert.match(KNOWLEDGE_SPLIT_PROMPT, /"split"/);
});

(async function () {
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #869 intake ' + name); } catch (e) { failed++; console.error('FAIL #869 intake ' + name + ': ' + e.message); }
  }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})();
