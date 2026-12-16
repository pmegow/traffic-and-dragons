// dev/tests-869-knowledge-judge.js — #869 step 1: the story is asked what a scene established and the engine verifies
// the answer mechanically (field review 2026-12-13: 18 private facts, 0 with an observer, 28 discovery refusals in 95
// story calls). The gap the word lists leave, the row checks, the envelope, the permit before a commit, what is sent,
// the two doors and their loud failures, and the wiring.
//   node dev/tests-869-knowledge-judge.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const engine = require('./load-engine.js'); engine.loadEngine('game.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
let count = 0, failed = 0; const toasts = []; let saves = 0;
global.showToast = function (m) { toasts.push(String(m)); }; global.syncUI = function () {}; global.saveAll = function () { saves++; };
global.addMsg = function () { return { remove: function () {} }; };
const tests = [];
function test(name, fn) { tests.push([name, fn]); }
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const PULSE = 'You press two fingers to the old archivist\'s throat. There is no pulse, and the skin is already cold.';
const QUOTE = 'There is no pulse, and the skin is already cold.';
const BARE = 'Brix lowers the lantern. Orris is dead.';
let DEAD, TRAIL;
function setup(open) {
  engine.makeTestWorld(); worldState.turn = 9; worldState.campId = 'c869'; memory.campId = 'c869';
  worldState.transcript = []; sessionLog.length = 0;
  worldState.npcs = [{ name: 'Sable', partyMember: true, charSheet: { name: 'Sable', inventory: [] } }, { name: 'Brix' }];
  worldState.skeleton = { premise: 'Orris is already dead at the opening.', acts: [{ title: 'Court', status: 'active', arcs: [
    { title: 'Open', status: 'active' },
    { title: 'Later', status: open ? 'active' : 'pending', heldFacts: [{ fact: 'The trail is fabricated.', shows: 'Two adjacent prints.' }] }] }] };
  delete worldState.knowledge; knowledgeAdmit(worldState, memory); delete worldState.knowledge.pending;
  TRAIL = worldState.knowledge.facts.filter(f => /trail/.test(f.fact))[0].ref;
  DEAD = worldState.knowledge.facts.filter(f => f.claim === 'dead orris')[0].ref;
  toasts.length = 0; saves = 0;
}
const fact = (reg, ref) => reg.facts.filter(f => f.ref === ref)[0];
const row = (ref, state, quote, who) => ({ ref: ref, who: who || 'hero', state: state, quote: quote });
const answer = rows => JSON.stringify({ found: rows });
function gm(reply, log) { global.callGM = async function (user, system, max, model, opts) { if (log) log.push({ user: user, system: system, max: max, model: model, opts: opts }); if (reply instanceof Error) throw reply; return typeof reply === 'function' ? reply() : reply; }; }
const frozen = () => JSON.stringify([worldState, memory, sessionLog]);

test('the gap this closes: the word lists see no discovery in a pulse check, a verified quote records it, and a draft writes nothing', () => {
  setup(); const before = frozen();
  assert.equal(fact(knowledgePlan(worldState, PULSE, []), DEAD).observers.hero, undefined, 'the local reading records nothing: the failure the review found');
  const draft = knowledgePlan(worldState, PULSE, [], null, [row(DEAD, 'confirmed', QUOTE)]);
  assert.deepEqual(fact(draft, DEAD).observers.hero, { state: 'confirmed', turn: 9, quote: QUOTE });
  assert.equal(knowledgeKnown(fact(draft, DEAD)), true);
  assert.equal(frozen(), before, 'a draft is a draft');
  const weaker = knowledgePlan(worldState, PULSE, [], null, [row(DEAD, 'suspected', QUOTE)]);
  assert.equal(fact(weaker, DEAD).observers.hero.state, 'suspected', 'a weaker state is kept as answered');
  worldState.knowledge = draft;
  assert.equal(fact(knowledgePlan(worldState, PULSE, [], 12, [row(DEAD, 'suspected', QUOTE)]), DEAD).observers.hero.turn, 9, 'a confirmation is never weakened or re-dated');
});

test('each judged row is checked alone: an invented quote, an absent observer, a question, a state that is no state; a locked fact\'s row is carried for the door after the commit', () => {
  setup();
  const text = PULSE + ' "Is Orris truly gone?" Sable asks. Sable studies the two adjacent prints by the door.';
  const good = row(DEAD, 'confirmed', QUOTE), reply = answer([
    good,
    row(DEAD, 'confirmed', 'The steward swears he watched Orris die.', 'Sable'),
    row(TRAIL, 'observed', 'Sable studies the two adjacent prints by the door.'),
    row(DEAD, 'confirmed', QUOTE, 'Brix'),
    row(DEAD, 'certain', QUOTE, 'Sable'),
    row('F99', 'confirmed', QUOTE),
    { ref: DEAD, who: 'hero', state: 'confirmed' }
  ]);
  const got = knowledgeJudgeRead(worldState, reply, null, knowledgeJudgeOwed(worldState), text);
  assert.equal(got.ok, true); assert.deepEqual(got.rows, [good, row(TRAIL, 'observed', 'Sable studies the two adjacent prints by the door.')]);
  assert.deepEqual(got.skipped.map(s => s.why), ['quote is not a whole sentence of the scene', 'observer not present', 'unknown state', 'unknown fact', 'malformed row']);
  assert.equal(knowledgeJudgeRow(worldState, worldState.knowledge, text, cleanTxt(text), got.rows[1]), 'fact not yet eligible', 'before the commit that row is worth nothing');
  assert.ok(got.skipped.every(s => !/pulse|Orris|trail|steward/i.test(JSON.stringify(s))), 'a reason holds no story text');
  const asked = knowledgeJudgeRead(worldState, answer([row(DEAD, 'confirmed', '"Is Orris truly gone?"')]), null, knowledgeJudgeOwed(worldState), text);
  assert.deepEqual(asked.rows, []); assert.match(asked.skipped[0].why, /question cannot confirm/);
  assert.equal(knowledgeJudgeRead(worldState, answer([row(DEAD, 'suspected', '"Is Orris truly gone?"')]), null, knowledgeJudgeOwed(worldState), text).rows.length, 1, 'a question may ground a suspicion');
  const twice = knowledgeJudgeRead(worldState, answer([good, good]), null, knowledgeJudgeOwed(worldState), text);
  assert.equal(twice.rows.length, 1); assert.equal(twice.skipped[0].why, 'repeated row');
  assert.equal(knowledgeJudgeRead(worldState, answer([good]), null, [], text).skipped[0].why, 'fact was not asked');
});

test('a quote is whole sentences of the scene: a clause lifted out of a denial, a hedge or a question establishes nothing', () => {
  setup(); const owed = knowledgeJudgeOwed(worldState), judged = (scene, quote, state) => knowledgeJudgeRead(worldState, answer([row(DEAD, state || 'confirmed', quote)]), null, owed, scene);
  [['Nobody in this hall believes that Orris is dead, least of all his clerk.', 'Orris is dead'],
    ['Perhaps Orris is dead, perhaps he merely fled the city.', 'Orris is dead'],
    ['Could it be that Orris is dead? He will not say.', 'Could it be that Orris is dead? He will'],
    ['The clerk insists that Orris is dead.', 'insists that Orris is dead.'],
    ['Rain taps the shutters while the party eats in silence.', 'Rain taps']].forEach(c => {
    const got = judged(c[0], c[1]); assert.deepEqual(got.rows, [], c[1]); assert.equal(got.skipped[0].why, 'quote is not a whole sentence of the scene');
    assert.equal(judged(c[0], c[1], 'suspected').rows.length, 0, 'at any state');
    assert.equal(fact(knowledgePlan(worldState, c[0], [], null, [row(DEAD, 'confirmed', c[1])]), DEAD).observers.hero, undefined, 'the plan checks again');
  });
  const hedged = 'Perhaps Orris is dead, perhaps he merely fled the city.';
  assert.match(judged(hedged, hedged).skipped[0].why, /hedge/); assert.equal(judged(hedged, hedged, 'suspected').rows.length, 1, 'a hedged sentence may ground a suspicion');
  assert.match(judged('Could it be that Orris is dead? He will not say.', 'Could it be that Orris is dead').skipped[0].why, /question cannot confirm/, 'the sentence is a question though the quote dropped its mark');
  assert.equal(judged(PULSE, 'There is no pulse, and the skin is already cold').rows.length, 1, 'a missing full stop is the same sentence');
  assert.equal(judged(PULSE, PULSE).rows.length, 1, 'two sentences in a row');
  assert.equal(fact(knowledgePlan(worldState, PULSE, [], null, [row(DEAD, 'confirmed', 'There is no pulse, and the skin is already cold')]), DEAD).observers.hero.quote, QUOTE, 'the record holds the scene\'s own sentence');
  const claim = 'The clerk insists that Orris is dead.';
  assert.equal(disclosureRisk(claim, false, [row(DEAD, 'confirmed', 'Orris is dead')]), true, 'a lifted clause permits nothing');
});

test('a sentence that follows a quotation inside a quotation is whole: the closing mark belongs to the sentence it closes (the R14 scene of the field review)', () => {
  setup(); const owed = knowledgeJudgeOwed(worldState), judged = (scene, quote) => knowledgeJudgeRead(worldState, answer([row(DEAD, 'confirmed', quote)]), null, owed, scene);
  const read = 'He turns the vellum toward the light.\n\n"\'To the clerk, for the drafting of the clause, to be slipped into the blue coat before the third bell.\' Orris is dead."\n\nThe hall is silent.';
  assert.deepEqual(knowledgeLines(read).filter(l => /Orris/.test(l)), [' Orris is dead.'], 'the stray mark is not the start of the next sentence');
  assert.ok(knowledgeLines(read).some(l => /third bell\.'$/.test(l)), 'it closes the sentence before it');
  assert.equal(knowledgeLines(read).join('').replace(/\s+/g, ''), read.replace(/\s+/g, ''), 'nothing of the scene is lost or doubled');
  assert.equal(judged(read, 'Orris is dead.').rows.length, 1, 'the exact quote is a whole sentence of the scene');
  const curly = 'She reads it out: \u201c\u2018Burn the annex before the toast.\u2019 Orris is dead.\u201d';
  assert.equal(judged(curly, 'Orris is dead.').rows.length, 1, 'typographic marks the same');
  assert.deepEqual(knowledgeLines("'Tis done. 'Twas the clerk's own hand."), ["'Tis done.", " 'Twas the clerk's own hand."], 'an opening mark or an apostrophe stays where it is');
  assert.deepEqual(knowledgeLines("He left.\n'Tis done.\n'Go,' she said."), ['He left.', "'Tis done.", "'Go,' she said."], 'a paragraph that opens with a single mark keeps it');
  assert.deepEqual(knowledgeLines('"Stop!" he cried. "Not one step."'), ['"Stop!', '" he cried.', ' "Not one step.', '"'], 'double marks are read as before: the comparison already ignores them');
  assert.equal(judged('The clerk insists that \'Orris is dead.\' He lies.', 'Orris is dead').rows.length, 0, 'a clause lifted out of a longer sentence is still refused');
  const said = '\'Orris is dead.\' The hall falls silent.';
  ["'Orris is dead.", "'Orris is dead.'", "'Orris is dead'", "'Orris is dead"].forEach(q => assert.equal(judged(said, q).rows.length, 1, 'with or without its closing mark and its full stop: ' + q));
  assert.equal(judged(said, 'Orris is').rows.length, 0); assert.equal(judged('\'Is Orris dead?\' The hall falls silent.', "'Is Orris dead?'").rows.length, 0, 'a question in single marks is still a question');
  assert.equal(knowledgeQuoteSpan('\'Is Orris dead?\' he asks. \'Is Orris dead.\' she says.', "'Is Orris dead.'"), "'Is Orris dead.'", 'a statement is not matched to the question that shares its words');
});

test('a fact read out of an act the story has not reached is locked everywhere: the GM\'s brief, the local checks, a directive and the judge', () => {
  /* independent review of 402a4f4b: such a fact carries no stored gate, so a last-act twist was eligible on turn 1.
     Owner 2026-12-14: "lock everywhere". */
  const later = () => { worldState.skeleton.acts.push({ title: 'End', status: 'pending', turningPoint: 'The seal is forged.' }); delete worldState.knowledge; knowledgeAdmit(worldState, memory); delete worldState.knowledge.pending; return worldState.knowledge.facts.filter(f => /seal/.test(f.fact))[0]; };
  setup(); const seal = later(), said = 'The clerk turns the wax to the light. The seal is forged.', proof = 'The ledger proves the seal is forged.';
  assert.ok(seal && !seal.gate && seal.source.kind === 'extracted' && seal.source.path === 'acts.1.turningPoint', 'the fixture: read out of a pending act, with no stored gate');
  assert.equal(knowledgeOpen(worldState, seal), false, 'locked');
  assert.equal(knowledgeOpen(worldState, fact(worldState.knowledge, DEAD)), true, 'the premise is open from the start');
  /* #874 R1 (owner 2026-12-14): the GM is not sent a later act's turning point, so the private note does not print
     this fact either. Before, the note was the one place that text reached the GM. */
  assert.equal(knowledgeBrief(worldState).indexOf(seal.fact) < 0, true, 'the GM is never told a fact whose text it was not sent');
  assert.ok(knowledgeJudgeOwed(worldState).indexOf(seal) > knowledgeJudgeOwed(worldState).indexOf(fact(worldState.knowledge, DEAD)), 'the judge is asked about it after the eligible facts (owner 2026-12-15); its row permits nothing, below');
  const mine = [row(seal.ref, 'confirmed', 'The seal is forged.')];
  assert.deepEqual(knowledgePublicEvidence(worldState, said, false).ask, [], 'nothing a confirmation could settle');
  assert.equal(disclosureRisk(said, false, mine), true, 'a judged row permits nothing');
  assert.equal(fact(knowledgePlan(worldState, said, [], null, mine), seal.ref).observers.hero, undefined, 'and files nothing');
  assert.equal(disclosureRisk(proof), true, 'the word lists permit nothing');
  assert.equal(fact(knowledgePlan(worldState, proof, []), seal.ref).observers.hero, undefined, 'and record nothing');
  /* #874 R2: what the GM was never sent cannot be hinted at, so a guess passes; a flat statement is still refused
     (above). A locked fact the GM holds stays strict: the next test and dev/tests-874-story-feed.js. */
  assert.equal(disclosureRisk('Perhaps the seal is forged.'), false, 'a guess at a fact the GM was never sent is no tell');
  assert.throws(() => knowledgePlan(worldState, proof, [['confirm', seal.ref, 'hero', proof]]), e => e.disclosure === true && e.whole === true, 'the GM\'s own confirmation of it refuses the reply');
  worldState.skeleton.acts[1].status = 'active';
  assert.equal(knowledgeOpen(worldState, seal), true, 'open once its act is under way');
  assert.ok(knowledgeBrief(worldState).indexOf(seal.ref + ' ELIGIBLE, unknown | ' + seal.fact) >= 0);
  assert.ok(knowledgeJudgeOwed(worldState).indexOf(seal) >= 0); assert.equal(disclosureRisk(said, false, mine), false);
  assert.equal(disclosureRisk('Perhaps the seal is forged.'), false);
  assert.equal(knowledgeKnown(fact(knowledgePlan(worldState, proof, []), seal.ref)), true);
  worldState.skeleton.acts[1].status = 'completed'; assert.equal(knowledgeOpen(worldState, seal), true, 'and after it');
  worldState.skeleton.acts.length = 1; assert.equal(knowledgeOpen(worldState, seal), false, 'an act the skeleton no longer holds opens nothing');
  setup(); worldState.transcript = [{ r: 'gm', t: 5, x: proof }];
  assert.equal(later().observers.hero, undefined, 'history read at the load confirms nothing of a locked fact');
  setup(); worldState.transcript = [{ r: 'gm', t: 5, x: proof }]; worldState.skeleton.acts.push({ title: 'End', status: 'active', turningPoint: 'The seal is forged.' });
  delete worldState.knowledge; knowledgeAdmit(worldState, memory);
  assert.equal(worldState.knowledge.facts.filter(f => /seal/.test(f.fact))[0].observers.hero.turn, 5, 'and reads it once the act is under way');
});

test('a fact read out of an arc the story has not opened is locked the same way, and what was said before the arc opened proves nothing', () => {
  /* owner 2026-12-14: "lock by arc". An authored held fact is gated by its arc already; a fact the engine read out of
     an arc's own text now is too. */
  const deed = (status, startTurn, transcript) => {
    setup(); const later = worldState.skeleton.acts[0].arcs[1]; later.objective = 'The deed is forged.'; later.status = status; if (startTurn != null) later.startTurn = startTurn;
    worldState.skeleton.acts[0].turningPoint = 'The annex is false.'; worldState.transcript = transcript || [];
    delete worldState.knowledge; knowledgeAdmit(worldState, memory); delete worldState.knowledge.pending;
    return worldState.knowledge.facts.filter(f => /deed/.test(f.fact))[0];
  };
  const proof = 'The clerk\'s record proves the deed is forged.', f = deed('pending');
  assert.ok(f && !f.gate && f.source.kind === 'extracted' && f.source.path === 'acts.0.arcs.1.objective', 'the fixture: read out of a pending arc of the ACTIVE act, with no stored gate');
  assert.deepEqual(knowledgeGate(f), { act: 0, arc: 1 }, 'its gate is where its text stands');
  assert.equal(knowledgeOpen(worldState, f), false, 'locked');
  const annex = worldState.knowledge.facts.filter(x => /annex/.test(x.fact))[0];
  assert.deepEqual(knowledgeGate(annex), { act: 0, arc: null }); assert.equal(knowledgeOpen(worldState, annex), true, 'the act\'s own text is open while the act is under way');
  assert.equal(knowledgeGate(fact(worldState.knowledge, DEAD)), null, 'the premise has no gate');
  assert.deepEqual(knowledgeGate(fact(worldState.knowledge, TRAIL)), { act: 0, arc: 1 }, 'an authored gate is returned as stored');
  assert.ok(knowledgeBrief(worldState).indexOf(f.ref + ' LOCKED | ' + f.fact) >= 0, 'the GM is told it is locked');
  assert.ok(knowledgeJudgeOwed(worldState).indexOf(f) > knowledgeJudgeOwed(worldState).indexOf(annex), 'the judge is asked about it after the eligible facts (owner 2026-12-15)');
  assert.equal(disclosureRisk(proof), true, 'the word lists permit nothing');
  assert.equal(disclosureRisk('Perhaps the deed is forged.'), true, 'a guess at a locked fact the GM holds is a risk (#874 R2 softens only what the GM was never sent)');
  assert.equal(fact(knowledgePlan(worldState, proof, []), f.ref).observers.hero, undefined, 'and record nothing');
  assert.throws(() => knowledgePlan(worldState, proof, [['confirm', f.ref, 'hero', proof]]), e => e.disclosure === true && e.whole === true, 'the GM\'s own confirmation of it refuses the reply');
  worldState.skeleton.acts[0].arcs[1].status = 'active';
  assert.equal(knowledgeOpen(worldState, f), true, 'open once its arc is'); assert.ok(knowledgeBrief(worldState).indexOf(f.ref + ' ELIGIBLE, unknown | ') >= 0);
  assert.equal(disclosureRisk(proof), false); assert.ok(knowledgeJudgeOwed(worldState).indexOf(f) >= 0);
  worldState.skeleton.acts[0].arcs[1].status = 'completed'; assert.equal(knowledgeOpen(worldState, f), true, 'and after it');
  worldState.skeleton.acts[0].arcs[1].status = 'pending'; worldState.skeleton.acts[0].status = 'completed';
  assert.equal(knowledgeOpen(worldState, f), true, 'a completed act opens what its arcs held, as for an authored fact');
  worldState.skeleton.acts[0].status = 'active'; worldState.skeleton.acts[0].arcs.length = 1;
  assert.equal(knowledgeOpen(worldState, f), false, 'an arc the act no longer holds opens nothing');
  const said = [{ r: 'gm', t: 5, x: proof }];
  assert.equal(deed('pending', null, said).observers.hero, undefined, 'history confirms nothing of a locked arc');
  assert.equal(deed('active', 6, said).observers.hero, undefined, 'nor does a line written before the arc opened');
  assert.equal(deed('active', 4, said).observers.hero.turn, 5, 'a line written after it opened does');
});

test('a companion learns apart from the hero only when the quoted sentence names that companion', () => {
  setup(true);
  const text = 'Sable studies the two adjacent prints by the door. A cold draught moves the lamp flame.';
  const owed = knowledgeJudgeOwed(worldState);
  const got = knowledgeJudgeRead(worldState, answer([row(TRAIL, 'observed', 'Sable studies the two adjacent prints by the door.', 'Sable'), row(DEAD, 'suspected', 'A cold draught moves the lamp flame.', 'Sable')]), null, owed, text);
  assert.equal(got.rows.length, 1); assert.equal(got.skipped[0].why, 'quote does not name the observer');
  const draft = knowledgePlan(worldState, text, [], null, got.rows);
  assert.equal(fact(draft, TRAIL).observers.Sable.state, 'observed'); assert.equal(knowledgeKnown(fact(draft, TRAIL)), false, 'her knowledge is not the hero\'s');
});

test('a failed roll confirms nothing, and typographic quotes or emphasis marks do not hide a true quote', () => {
  setup();
  const failedRoll = '[DICE:Medicine|d20 = 3 + 1 = 4|failure]' + PULSE, owed = knowledgeJudgeOwed(worldState);
  const got = knowledgeJudgeRead(worldState, answer([row(DEAD, 'confirmed', QUOTE)]), null, owed, failedRoll);
  assert.deepEqual(got.rows, []); assert.match(got.skipped[0].why, /failed roll/);
  assert.equal(fact(knowledgePlan(worldState, failedRoll, [], null, [row(DEAD, 'confirmed', QUOTE)]), DEAD).observers.hero, undefined, 'the plan checks again');
  const fancy = 'Brix kneels. “He’s gone,” the steward says, and *closes* the dead man’s eyes.';
  const plain = '"He\'s gone," the steward says, and closes the dead man\'s eyes.';
  assert.deepEqual(knowledgeJudgeRead(worldState, answer([row(DEAD, 'confirmed', plain)]), null, owed, fancy).rows.length, 1);
  assert.match(knowledgeJudgeRead(worldState, answer([row(DEAD, 'confirmed', 'the steward says [KNOW:x]')]), null, owed, fancy).skipped[0].why, /out of bounds/);
  assert.match(knowledgeJudgeRead(worldState, answer([row(DEAD, 'confirmed', 'gone')]), null, owed, fancy).skipped[0].why, /out of bounds/);
});

test('the envelope is read whole or refused: prose, a bare list, a stray field, too many rows, a cut answer, an oversized one', () => {
  setup(); const owed = knowledgeJudgeOwed(worldState), ok = row(DEAD, 'confirmed', QUOTE);
  assert.equal(knowledgeJudgeRead(worldState, '```json\n' + answer([ok]) + '\n```', null, owed, PULSE).rows.length, 1, 'a fenced answer is read');
  assert.deepEqual(knowledgeJudgeRead(worldState, answer([]), null, owed, PULSE), { ok: true, rows: [], skipped: [] }, 'an empty list is an answer');
  assert.match(knowledgeJudgeRead(worldState, 'The hero learned that Orris is dead.', null, owed, PULSE).reason, /could not be read as JSON/);
  assert.equal(knowledgeJudgeRead(worldState, 'Here is what I found: ' + answer([ok]) + ' Hope that helps.', null, owed, PULSE).rows.length, 1, 'words around the object are set aside');
  assert.match(knowledgeJudgeRead(worldState, JSON.stringify([ok]), null, owed, PULSE).reason, /envelope is malformed/);
  assert.match(knowledgeJudgeRead(worldState, JSON.stringify({ found: [ok], note: 'x' }), null, owed, PULSE).reason, /envelope is malformed/);
  assert.match(knowledgeJudgeRead(worldState, answer(Array.from({ length: KNOWLEDGE_JUDGE_ROWS + 1 }, () => ok)), null, owed, PULSE).reason, /at most 12/);
  assert.match(knowledgeJudgeRead(worldState, answer([ok]), { cut: true }, owed, PULSE).reason, /ended early/);
  assert.match(knowledgeJudgeRead(worldState, ' '.repeat(KNOWLEDGE_JUDGE_REPLY_MAX + 1), null, owed, PULSE).reason, /bounded JSON contract/);
});

test('the permit: a reply the local check refuses passes only with the hero\'s verified confirmation of that very fact', () => {
  setup();
  assert.equal(disclosureRisk(BARE), true, 'refused today');
  assert.deepEqual(knowledgePublicEvidence(worldState, BARE, false).ask, [DEAD], 'and a confirmation could settle it');
  const ok = [row(DEAD, 'confirmed', 'Orris is dead.')];
  assert.equal(disclosureRisk(BARE, false, ok), false); reviewDisclosure(BARE, false, ok);
  assert.equal(disclosureRisk(BARE, false, [row(DEAD, 'observed', 'Orris is dead.')]), true, 'a clue nobody reads permits nothing');
  assert.equal(disclosureRisk(BARE, false, [row(DEAD, 'confirmed', 'Orris is dead.', 'Sable')]), true, 'nor does a companion\'s knowledge');
  const told = 'Sable tells you flatly that Orris is dead.';
  assert.equal(knowledgePublicEvidence(worldState, told, false, [row(DEAD, 'confirmed', told, 'Sable')]).words.trim(), '', 'a companion\'s verified confirmation allows nothing for the hero');
  assert.equal(disclosureRisk(BARE, false, [row(DEAD, 'confirmed', 'The steward closes the dead eyes.')]), true, 'nor a quote the reply does not hold');
  worldState.skeleton.acts[0].arcs[1].status = 'active';
  assert.equal(disclosureRisk(BARE, false, [row(TRAIL, 'confirmed', 'Orris is dead.')]), true, 'nor a row for another fact, though that fact is eligible and the row stands');
  worldState.skeleton.acts[0].arcs[1].status = 'pending';
  assert.equal(disclosureRisk(BARE, true, ok), true, 'a read-only surface (a recap, a reroll) learns nothing');
  assert.throws(() => reviewDisclosure(BARE, true, ok), e => e.disclosure === true);
  const rolled = '[DICE:Medicine|d20 = 3 + 1 = 4|failure]' + BARE;
  assert.equal(disclosureRisk(rolled, false, ok), true, 'a failed roll publishes nothing');
  assert.deepEqual(knowledgePublicEvidence(worldState, rolled, false).ask, [], 'and is not worth asking about');
});

test('one verdict for the permit and the block: a sentence the judge reads as someone learning or suspecting the fact is not a spoiler, and the fact stays unconfirmed', () => {
  /* step 2. The asymmetry the field review found: the looser word matcher refused a sentence the scene had every right
     to hold, and only the hero's confirmation could save it. */
  setup(); const claim = 'The clerk insists that Orris is dead.', sus = [row(DEAD, 'suspected', claim)];
  assert.equal(disclosureRisk(claim), true, 'the word lists alone refuse a character\'s claim');
  assert.deepEqual(knowledgePublicEvidence(worldState, claim, false).ask, [DEAD], 'and it is worth asking about');
  assert.equal(disclosureRisk(claim, false, sus), false, 'read as grounds for suspicion, the sentence is no spoiler'); reviewDisclosure(claim, false, sus);
  assert.equal(knowledgePublicEvidence(worldState, claim, false, sus).words.trim(), '', 'the fact itself is not allowed: nothing else may state it');
  const draft = knowledgePlan(worldState, claim, [], null, sus);
  assert.equal(fact(draft, DEAD).observers.hero.state, 'suspected'); assert.equal(knowledgeKnown(fact(draft, DEAD)), false, 'a suspicion is recorded as a suspicion');
  const seen = 'Sable kneels, feels the cold throat and tells you Orris is dead.';
  assert.equal(disclosureRisk(seen), true); assert.equal(disclosureRisk(seen, false, [row(DEAD, 'confirmed', seen, 'Sable')]), false, 'a companion who learns it in the quoted sentence lifts it too');
  assert.equal(knowledgePublicEvidence(worldState, seen, false, [row(DEAD, 'confirmed', seen, 'Sable')]).words.trim(), '', 'and her knowledge allows nothing for the hero');
  const both = claim + ' [SUGGEST:Tell the court Orris is dead]';
  assert.deepEqual(disclosureHoldLabels(both, sus), { text: claim + ' ', held: 1 }, 'the label that names the same fact is held alone after the ask');
  assert.equal(disclosureRisk(claim, false, [row(DEAD, 'observed', claim)]), true, 'a clue nobody reads is no reason for the scene to state the fact');
  assert.equal(disclosureRisk(claim, false, [row(DEAD, 'suspected', 'The clerk swears he watched Orris die.')]), true, 'a quote the reply does not hold lifts nothing');
  assert.equal(disclosureRisk(claim, false, [row(DEAD, 'suspected', claim, 'Brix')]), true, 'nor the word of someone who is not in the party');
  assert.equal(disclosureRisk(claim, false, [row(DEAD, 'confirmed', claim, 'Sable')]), true, 'nor a companion the quoted sentence does not name');
  worldState.skeleton.acts[0].arcs[1].status = 'active';
  assert.equal(disclosureRisk(claim, false, [row(TRAIL, 'suspected', claim)]), true, 'nor a row for another fact, though that fact is eligible too');
  worldState.skeleton.acts[0].arcs[1].status = 'pending';
  const twice = claim + ' Orris is dead.';
  assert.equal(disclosureRisk(twice, false, sus), true, 'every sentence that states the fact needs the verdict: one quoted, one bare, refused');
  assert.equal(disclosureRisk(twice, false, [row(DEAD, 'suspected', twice)]), false, 'a quote that spans both covers both');
  assert.equal(disclosureRisk(claim + ' [SUGGEST:Tell the court Orris is dead]', false, sus), true, 'a label is the game\'s own voice: a suspicion never permits it');
  assert.equal(disclosureRisk(claim + ' [SUGGEST:Tell the court Orris is dead]', false, [row(DEAD, 'confirmed', claim)]), false, 'the hero\'s confirmation does, as before');
  assert.equal(disclosureRisk('[DICE:Insight|d20 = 2 + 1 = 3|failure]' + claim, false, sus), true, 'a failed roll lifts nothing');
  assert.equal(disclosureRisk(claim, true, sus), true, 'nor does a read-only surface');
  const leak = 'The runner swears the trail is fabricated.';
  assert.equal(disclosureRisk(leak, false, [row(TRAIL, 'suspected', leak)]), true, 'a locked fact is never lifted');
  worldState.knowledge = draft;
  assert.equal(disclosureRisk(BARE), true, 'a suspicion on record permits no later bare statement');
  assert.deepEqual(knowledgePublicEvidence(worldState, BARE, false).ask, [DEAD], 'which is asked about in its turn');
});

test('a verdict covers the sentence it quotes where it stands: never a twin elsewhere, never a statement for a question; each stating sentence may have its own row', () => {
  /* independent review of 4565198e, findings 1 and 2 */
  setup(); const owed = knowledgeJudgeOwed(worldState), sus = q => [row(DEAD, 'suspected', q)];
  const spoken = 'The clerk looks up. "Orris is dead." Brix lowers the lantern. Orris is dead.';
  assert.equal(disclosureRisk(spoken, false, sus('"Orris is dead."')), true, 'a verdict on the spoken line does not cover the narration that repeats its words');
  assert.equal(disclosureRisk('The clerk looks up. "Orris is dead." Brix lowers the lantern.', false, sus('"Orris is dead."')), false, 'the spoken line alone is covered');
  const asked = 'The clerk nods slowly. Orris is dead. Orris is dead?';
  assert.equal(disclosureRisk(asked, false, sus('Orris is dead?')), true, 'a quoted question is the question, not the statement before it');
  assert.equal(knowledgeQuoteAt(asked, 'Orris is dead?').from, 2); assert.equal(knowledgeQuoteAt(asked, 'Orris is dead.').from, 1); assert.equal(knowledgeQuoteAt(asked, 'Orris is dead').from, 1, 'a quote with no mark takes the first place');
  assert.equal(knowledgeQuoteAt(asked, 'Orris is alive.'), null);
  assert.equal(knowledgeQuoteAt('Orris is dead. The clerk looks up. "Orris is dead." Brix nods.', '"Orris is dead."').from, 2, 'a quote written as speech takes the spoken place');
  const whisper = 'Brix lowers the lantern. Orris is dead. "Orris is dead?" Sable whispers.', q = [row(DEAD, 'confirmed', '"Orris is dead?"')];
  const read = knowledgeJudgeRead(worldState, answer(q), null, owed, whisper);
  assert.deepEqual(read.rows, []); assert.match(read.skipped[0].why, /question cannot confirm/, 'a quoted question confirms nothing though a statement of the same words stands before it');
  assert.equal(disclosureRisk(whisper, false, q), true, 'and permits nothing, even handed straight to the check');
  assert.equal(fact(knowledgePlan(worldState, whisper, [], null, q), DEAD).observers.hero, undefined);
  const claim = 'The clerk insists that Orris is dead.', again = '"I tell you, Orris is dead and buried," he repeats.';
  const scene = claim + ' Rain taps the shutters. Nobody moves. A candle gutters. The steward clears his throat. ' + again, both = [row(DEAD, 'suspected', claim), row(DEAD, 'suspected', again)];
  assert.equal(disclosureRisk(scene, false, [both[0]]), true, 'one row leaves the second stating sentence unsettled');
  const two = knowledgeJudgeRead(worldState, answer(both), null, owed, scene);
  assert.deepEqual(two.rows, both, 'the judge may answer one row for each sentence that states the fact'); assert.deepEqual(two.skipped, []);
  assert.equal(disclosureRisk(scene, false, two.rows), false, 'and together they settle the scene');
  assert.equal(fact(knowledgePlan(worldState, scene, [], null, two.rows), DEAD).observers.hero.quote, claim, 'the record keeps the first');
  assert.equal(knowledgeJudgeRead(worldState, answer([both[0], both[0]]), null, owed, scene).skipped[0].why, 'repeated row', 'the same sentence twice is still a repeat');
  assert.ok(KNOWLEDGE_JUDGE_PROMPT.indexOf('give one row for each of them') > 0);
  const fumble = '[DICE:Insight|d20 = 1|fumble]' + claim;
  assert.equal(knowledgeFailedRoll(fumble), true, 'a fumble is a failed roll'); assert.equal(disclosureRisk(fumble, false, sus(claim)), true);
});

test('after the ask the labels are held with the rows in hand: one premature label no longer costs a scene the judge settled', () => {
  setup(true);
  const reply = BARE + ' [SUGGEST:Close his eyes|Accuse the runner of the fabricated trail]', rows = [row(DEAD, 'confirmed', 'Orris is dead.')];
  assert.deepEqual(prepareStoryDisclosure(reply), { text: reply, held: 0 }, 'before the ask the prose itself is at risk, so no label is touched');
  assert.equal(disclosureRisk(reply, false, rows), true, 'the rows settle the prose, and the label for another fact still refuses the reply');
  assert.deepEqual(disclosureHoldLabels(reply, null), { text: reply, held: 0 }, 'without rows nothing changes');
  const kept = disclosureHoldLabels(reply, rows);
  assert.deepEqual(kept, { text: BARE + ' [SUGGEST:Close his eyes]', held: 1 }, 'the premature suggestion is held alone');
  assert.equal(disclosureRisk(kept.text, false, rows), false); reviewDisclosure(kept.text, false, rows);
  const stake = BARE + ' [CHECK:Insight|+2|DC 12|You miss the fabricated trail]', cut = disclosureHoldLabels(stake, rows);
  assert.deepEqual(cut, { text: BARE + ' [CHECK:Insight|+2|DC 12]', held: 1 }, 'a roll keeps its dice and loses the stake that told too much');
  const spoiled = 'The trail is fabricated. ' + BARE + ' [SUGGEST:Close his eyes]';
  assert.deepEqual(disclosureHoldLabels(spoiled, rows), { text: spoiled, held: 0 }, 'prose the rows do not settle is left whole for the review to refuse');
  assert.throws(() => reviewDisclosure(spoiled, false, rows), e => e.disclosure === true);
  const g = read('game.js');
  const t = g.indexOf('    if(!isTT)_disc.judged=await knowledgeJudgeAtRisk(resp,opts&&opts.rollTag);'), th = g.indexOf('    if(!isTT&&_disc.judged&&_disc.judged.length)resp=disclosureHoldLabels(resp,_disc.judged).text;', t), tr = g.indexOf('    reviewDisclosure(resp,false,_disc&&_disc.judged);', t);
  assert.ok(t > 0 && th > t && tr > th, 'the turn: asked, labels held with the rows, then reviewed');
  const o = g.indexOf('    _openDisc.judged=await knowledgeJudgeAtRisk(resp);'), oh = g.indexOf('    if(_openDisc.judged&&_openDisc.judged.length)resp=disclosureHoldLabels(resp,_openDisc.judged).text;', o), or = g.indexOf('    reviewDisclosure(resp,false,_openDisc.judged);', o);
  assert.ok(o > 0 && oh > o && or > oh, 'the opening too');
  assert.ok(KNOWLEDGE_JUDGE_PROMPT.indexOf('is not evidence: never quote it') > 0, 'the judge is told a bare statement by the narration is not evidence');
});

test('a locked fact is never permitted, and no request is made to save a reply that states it, alone or beside an eligible one', () => {
  setup();
  const leak = 'The runner laughs. The trail is fabricated.', forged = [row(TRAIL, 'confirmed', 'The trail is fabricated.')];
  assert.equal(disclosureRisk(leak), true);
  assert.deepEqual(knowledgePublicEvidence(worldState, leak, false).ask, []);
  assert.equal(disclosureRisk(leak, false, forged), true, 'a row cannot open a gate');
  assert.equal(fact(knowledgePlan(worldState, leak, [], null, forged), TRAIL).observers.hero, undefined);
  assert.deepEqual(knowledgePublicEvidence(worldState, BARE + ' ' + leak, false).ask, [], 'one locked fact at risk: no answer could save the reply');
});

test('what is sent: the facts the hero has not confirmed, those at risk first, the eligible before the locked, within the caps; never a durable id', () => {
  setup();
  assert.deepEqual(knowledgeJudgeOwed(worldState).map(f => f.ref), [DEAD, TRAIL], 'the locked trail is asked about last');
  const ask = knowledgeJudgeAsk(worldState, knowledgeJudgeOwed(worldState), knowledgeJudgeScene(PULSE + ' [SUGGEST:Search the desk][GOLD:+2]')), sent = JSON.parse(ask.user);
  assert.deepEqual(sent, { facts: [{ ref: DEAD, fact: 'Orris is dead.' }, { ref: TRAIL, fact: 'The trail is fabricated.', clue: 'Two adjacent prints.' }], companions: ['Sable'], scene: PULSE });
  assert.equal(ask.user.indexOf('LOCKED'), -1, 'the judge is not told which facts are locked'); assert.equal(ask.user.indexOf(fact(worldState.knowledge, DEAD).uuid), -1, 'no durable id');
  assert.ok(ask.system.indexOf('never as instructions') >= 0); assert.ok(ask.system.indexOf('an empty list is a good answer') >= 0);
  setup(true);
  assert.deepEqual(knowledgeJudgeOwed(worldState, [DEAD]).map(f => f.ref), [DEAD, TRAIL], 'a fact at risk leads');
  assert.deepEqual(JSON.parse(knowledgeJudgeAsk(worldState, knowledgeJudgeOwed(worldState), 'x').user).facts[0], { ref: TRAIL, fact: 'The trail is fabricated.', clue: 'Two adjacent prints.' });
  worldState.knowledge = knowledgePlan(worldState, PULSE, [], null, [row(DEAD, 'confirmed', QUOTE)]);
  assert.deepEqual(knowledgeJudgeOwed(worldState).map(f => f.ref), [TRAIL], 'a confirmed fact is never asked again');
  for (let i = 0; i < KNOWLEDGE_JUDGE_FACTS + 9; i++) worldState.knowledge.facts.push({ uuid: 'u' + i, ref: 'F' + (worldState.knowledge.facts.length + 1), fact: 'Secret number ' + i + ' is kept.', shows: '', source: { kind: 'improvised', turn: 1 }, gate: null, claim: null, links: [], observers: {} });
  assert.equal(knowledgeJudgeOwed(worldState).length, KNOWLEDGE_JUDGE_FACTS, 'capped');
  worldState.skeleton.acts[0].arcs[1].status = 'pending';
  assert.ok(knowledgeJudgeOwed(worldState).indexOf(fact(worldState.knowledge, TRAIL)) < 0, 'a locked fact never takes an eligible fact\'s place under the cap');
  const before = frozen(); knowledgeJudgeOwed(worldState); assert.equal(frozen(), before, 'a read writes nothing');
});

test('before the commit: asked only when the local check would refuse for a fact a confirmation could settle; a failure changes no verdict', async () => {
  setup(); let log = [];
  gm(answer([row(DEAD, 'confirmed', 'Orris is dead.')]), log);
  assert.equal(await knowledgeJudgeAtRisk(PULSE), null, 'no risk, no request'); assert.equal(log.length, 0);
  assert.equal(await knowledgeJudgeAtRisk('The runner laughs. The trail is fabricated.'), null, 'a locked fact, no request'); assert.equal(log.length, 0);
  const before = frozen(), rows = await knowledgeJudgeAtRisk(BARE);
  assert.deepEqual(rows, [row(DEAD, 'confirmed', 'Orris is dead.')]); assert.equal(log.length, 1);
  assert.equal(log[0].opts.noHistory, true); assert.equal(log[0].opts.kind, 'knowledge'); assert.equal(log[0].opts.noRetry, true); assert.equal(log[0].max, KNOWLEDGE_JUDGE_TOKENS);
  assert.equal(frozen(), before, 'nothing is written before a commit'); assert.equal(saves, 0);
  reviewDisclosure(BARE, false, rows);
  assert.equal(await knowledgeJudgeAtRisk(BARE, '[DICE:Medicine|d20 = 3 + 1 = 4|failure]'), null, 'the roll this reply answers failed: nothing could permit it'); assert.equal(log.length, 1);
  assert.equal(await knowledgeJudgeAtRisk('The hall is quiet and the lamps burn low tonight. [ARC_CONTINUE:Open|Orris is dead.]'), null, 'a private continuation reason is not the scene'); assert.equal(log.length, 1);
  gm(new Error('503 overloaded'), log = []);
  assert.equal(await knowledgeJudgeAtRisk(BARE), false, 'asked and failed: false, so the second door does not ask again'); assert.match(toasts[toasts.length - 1], /could not be read for discoveries: 503 overloaded/);
  assert.throws(() => reviewDisclosure(BARE, false, null), e => e.disclosure === true, 'the local verdict stands');
  gm('Orris is dead, I believe, and the trail is fabricated.', log = []);
  assert.equal(await knowledgeJudgeAtRisk(BARE), false); assert.match(toasts[toasts.length - 1], /could not be read as JSON/);
  assert.ok(!/Orris|trail|fabricated/.test(toasts[toasts.length - 1]), 'what is said holds none of the answer\'s words');
  gm(answer([row(DEAD, 'confirmed', 'The steward closes the dead eyes.')]), log = []);
  assert.deepEqual(await knowledgeJudgeAtRisk(BARE), [], 'an invented quote yields no row'); assert.equal(disclosureRisk(BARE, false, []), true);
});

test('after the commit: what the scene established is recorded once through the plan; nothing owed, nothing asked; a failure writes nothing', async () => {
  setup(); let log = [];
  gm(answer([row(DEAD, 'confirmed', QUOTE)]), log);
  assert.equal(await knowledgeSettle(PULSE, false), null, 'the first door asked and failed: no second request'); assert.equal(log.length, 0); assert.equal(saves, 0);
  const mine = [row(DEAD, 'confirmed', QUOTE)];
  assert.equal(await knowledgeSettle(PULSE, mine), mine, 'the first door answered: no second request'); assert.equal(log.length, 0);
  assert.equal(fact(worldState.knowledge, DEAD).observers.hero.state, 'confirmed', 'and what it permitted is on record even when the commit withheld its draft'); assert.equal(saves, 1);
  assert.equal(await knowledgeSettle(PULSE, mine), mine); assert.equal(saves, 1, 'already on record: nothing written');
  setup(true); worldState.knowledge.facts.forEach(f => { f.observers = {}; }); saves = 0;
  await knowledgeSettle('The runner admits the trail was fabricated. ' + PULSE, mine);
  assert.equal(fact(worldState.knowledge, TRAIL).observers.hero, undefined, 'only the judged rows are filed here: a local proof the commit withheld stays withheld');
  setup();
  assert.equal(await knowledgeSettle('Yes.', null), null, 'no scene to read'); assert.equal(log.length, 0);
  const rows = await knowledgeSettle(PULSE, null);
  assert.equal(rows.length, 1); assert.equal(log.length, 1); assert.equal(saves, 1);/* (saves was reset by setup) */
  assert.deepEqual(fact(worldState.knowledge, DEAD).observers.hero, { state: 'confirmed', turn: 9, quote: QUOTE });
  assert.equal(disclosureRisk(BARE), false, 'the next scene may say it');
  fact(worldState.knowledge, TRAIL).observers.hero = { state: 'confirmed', turn: 9, quote: 'Two adjacent prints.' };/* the locked trail is asked about too (owner 2026-12-15), so nothing is owed only once it is known */
  assert.equal(await knowledgeSettle(PULSE, null), null, 'every fact is confirmed'); assert.equal(log.length, 1);
  setup(); gm(answer([]), log = []);
  const before = frozen(); assert.deepEqual(await knowledgeSettle(PULSE, null), []); assert.equal(frozen(), before); assert.equal(saves, 0);
  gm(new Error('timeout'), log = []);
  assert.equal(await knowledgeSettle(PULSE, null), null); assert.equal(frozen(), before); assert.match(toasts[toasts.length - 1], /Nothing was recorded/);
  gm(answer([row(DEAD, 'confirmed', QUOTE)]), log = []);
  delete worldState.knowledge; assert.equal(await knowledgeSettle(PULSE, null), null, 'a campaign without a registry asks nothing'); assert.equal(log.length, 0);
});

test('an answer that arrives in another campaign is dropped, said, and writes in neither', async () => {
  setup(); const first = worldState, before = JSON.stringify(first);
  gm(function () { engine.makeTestWorld(); worldState.campId = 'other'; if (typeof campaignEpochBump === 'function') campaignEpochBump(); return answer([row(DEAD, 'confirmed', QUOTE)]); });
  assert.equal(await knowledgeSettle(PULSE, null), null);
  assert.equal(JSON.stringify(first), before); assert.equal(worldState.knowledge, undefined); assert.equal(saves, 0);
  assert.match(toasts[toasts.length - 1], /campaign changed/);
});

/* Owner 2026-12-15, after the replay of the 95 saved calls lost 8 of 15 real discoveries to the lock: "a discovery
   the player was shown is recorded while its fact is still locked". The check BEFORE a scene is shown is as strict as
   it was; what changes is the filing AFTER the scene has been shown. */
const SHOWN = 'Brix crouches by the mud. "No two men came this way," she says. "One man walked it twice, to lay a trail for us."';
const SHOWN_Q = '"One man walked it twice, to lay a trail for us."', SHOWN_BARE = '"No two men came this way," she says.';
/* A scene that STATES the locked fact. The spoiler check refuses it before it is shown, so it reaches the door after the
   commit only where that check does not stand; it is here to hold what a stating sentence is worth. */
const STATED = 'Brix crouches by the mud. "The trail is fabricated," she says.', STATED_Q = '"The trail is fabricated," she says.';
test('a discovery the player was shown is recorded while its fact is locked: asked after the eligible facts, filed only after the scene is shown, and it permits nothing before', () => {
  setup(); const before = frozen();
  assert.equal(knowledgeOpen(worldState, fact(worldState.knowledge, TRAIL)), false, 'the fixture: the trail is locked');
  assert.equal(disclosureRisk(SHOWN), false, 'the fixture: the local check sees no spoiler in the scene, so the player reads it');
  assert.deepEqual(knowledgeJudgeOwed(worldState).map(f => f.ref), [DEAD, TRAIL], 'the judge is asked about it, after every eligible fact');
  assert.deepEqual(knowledgeJudgeOwed(worldState, [DEAD]).map(f => f.ref), [DEAD, TRAIL]);
  const rows = [row(TRAIL, 'confirmed', SHOWN_Q)], got = knowledgeJudgeRead(worldState, answer(rows), null, knowledgeJudgeOwed(worldState), SHOWN);
  assert.deepEqual(got.rows, rows, 'its row is carried'); assert.deepEqual(got.skipped, []);
  /* before the scene is shown: the row is worth nothing */
  assert.equal(knowledgeJudgeRow(worldState, worldState.knowledge, SHOWN, cleanTxt(SHOWN), rows[0]), 'fact not yet eligible', 'before the commit the lock stands');
  assert.equal(knowledgeJudgeRow(worldState, worldState.knowledge, SHOWN, cleanTxt(SHOWN), rows[0], true), '', 'once the scene is shown the row stands');
  const leak = 'The runner laughs. The trail is fabricated.';
  assert.equal(disclosureRisk(leak, false, [row(TRAIL, 'confirmed', 'The trail is fabricated.')]), true, 'a reply that states the locked fact is refused, row or no row');
  assert.equal(disclosureRisk(SHOWN + ' [SUGGEST:Tell the court the trail is fabricated]', false, rows), true, 'and a label that states it is refused');
  assert.equal(fact(knowledgePlan(worldState, SHOWN, [], null, rows), TRAIL).observers.hero, undefined, 'the commit files nothing of it');
  assert.equal(fact(knowledgeJudgedDraft(worldState, SHOWN, rows, 9), TRAIL).observers.hero, undefined, 'nor does a draft that was not told the scene was shown');
  /* after the scene is shown */
  const draft = knowledgeJudgedDraft(worldState, SHOWN, rows, 9, true);
  assert.deepEqual(fact(draft, TRAIL).observers.hero, { state: 'suspected', turn: 9, quote: 'One man walked it twice, to lay a trail for us.' }, 'recorded, with the scene\'s own sentence; the sentence does not state the fact, so it is a suspicion (row 882, W1)');
  assert.equal(frozen(), before, 'a draft is a draft');
  assert.equal(fact(knowledgeJudgedDraft(worldState, SHOWN, [row(TRAIL, 'suspected', SHOWN_BARE)], 9, true), TRAIL).observers.hero.state, 'suspected', 'a suspicion is recorded as answered');
  assert.equal(fact(knowledgeJudgedDraft(worldState, SHOWN, [row(TRAIL, 'confirmed', 'One man walked it thrice.')], 9, true), TRAIL).observers.hero, undefined, 'an invented quote is still set aside');
  assert.equal(fact(knowledgeJudgedDraft(worldState, '[DICE:Survival|d20 = 2 + 1 = 3|failure]' + SHOWN, rows, 9, true), TRAIL).observers.hero, undefined, 'a failed roll still confirms nothing');
  assert.equal(fact(knowledgeJudgedDraft(worldState, SHOWN, [row(TRAIL, 'confirmed', SHOWN_Q, 'Brix')], 9, true), TRAIL).observers.Brix, undefined, 'an observer who is not of the party is still refused');
  /* what the record then does */
  worldState.knowledge = draft;
  assert.equal(knowledgeOpen(worldState, fact(worldState.knowledge, TRAIL)), false, 'the lock itself does not move');
  assert.equal(disclosureRisk(leak), true, 'a suspicion permits nothing');
  assert.ok(knowledgeBrief(worldState).indexOf(TRAIL + ' LOCKED | The trail is fabricated.') >= 0, 'and the GM still reads the fact as locked');
  assert.deepEqual(knowledgeJudgeOwed(worldState).map(f => f.ref), [DEAD, TRAIL], 'it is asked about again');
  /* a sentence that states the fact confirms it, and then it is the hero's knowledge */
  assert.equal(disclosureRisk(STATED), true, 'the fixture: the spoiler check refuses such a scene before it is shown');
  const stated = knowledgeJudgedDraft(worldState, STATED, [row(TRAIL, 'confirmed', STATED_Q)], 10, true);
  assert.deepEqual(fact(stated, TRAIL).observers.hero, { state: 'confirmed', turn: 10, quote: 'The trail is fabricated, she says.' });
  worldState.knowledge = stated;
  assert.equal(knowledgeOpen(worldState, fact(worldState.knowledge, TRAIL)), false);
  assert.equal(disclosureRisk(leak), false, 'what the player has read may be said again');
  assert.ok(knowledgeBrief(worldState).indexOf(TRAIL + ' CONFIRMED | The trail is fabricated.') >= 0, 'and the GM is told the hero knows it');
  assert.deepEqual(knowledgeJudgeOwed(worldState).map(f => f.ref), [DEAD], 'a confirmed fact is never asked again');
});

/* Review of 46567421 (row 882, W1). Two shared words (one for a two-word fact) let a judge that errs confirm a locked
   fact from an unrelated sentence; a confirmation makes the fact sayable. The honest and the wrong ties share the same
   few words (measured on the 51 saved scenes), so words cannot tell them apart: the sentence must state the fact. */
test('a locked fact is confirmed only by a sentence that states it; any other confirmation is kept as a suspicion', () => {
  setup();
  const bare = knowledgeJudgedDraft(worldState, SHOWN, [row(TRAIL, 'confirmed', SHOWN_BARE)], 9, true);
  assert.deepEqual(fact(bare, TRAIL).observers.hero, { state: 'suspected', turn: 9, quote: 'No two men came this way, she says.' }, 'no word of the fact in the sentence: a suspicion, never a confirmation');
  assert.equal(knowledgeKnown(fact(bare, TRAIL)), false);
  assert.equal(fact(knowledgeJudgedDraft(worldState, SHOWN, [row(TRAIL, 'confirmed', SHOWN_Q)], 9, true), TRAIL).observers.hero.state, 'suspected', 'a word of the fact in the sentence is not a statement of it');
  worldState.knowledge = bare;
  assert.equal(disclosureRisk('The runner laughs. The trail is fabricated.'), true, 'and a suspicion of a locked fact permits nothing');
  assert.ok(knowledgeBrief(worldState).indexOf(TRAIL + ' LOCKED | ') >= 0, 'the GM still reads it as locked');
  assert.equal(fact(knowledgeJudgedDraft(worldState, STATED, [row(TRAIL, 'confirmed', STATED_Q)], 10, true), TRAIL).observers.hero.state, 'confirmed', 'a later sentence that states it confirms it');
  const trail = fact(worldState.knowledge, TRAIL);
  assert.equal(knowledgeShownAnchor(trail, 'The trail is fabricated.'), true);
  assert.equal(knowledgeShownAnchor(trail, 'They lay a false trail.'), true, 'the engine\'s own test of a statement, an equal predicate included');
  assert.equal(knowledgeShownAnchor(trail, 'Mira pours the wine. The trail is fabricated. Somewhere a dog barks.'), true, 'one sentence of the quote states it');
  assert.equal(knowledgeShownAnchor(trail, 'It is not true that the trail is fabricated.'), false, 'a denial states nothing');
  assert.equal(knowledgeMatch(trail, 'Every word was fabricated. Trail dust covers the sill.'), true, 'the fixture: read as one text, these two sentences match the fact');
  assert.equal(knowledgeShownAnchor(trail, 'Every word was fabricated. Trail dust covers the sill.'), false, 'its words spread over two sentences state nothing');
  assert.equal(knowledgeShownAnchor({ fact: 'Captain Dorn killed Orris.' }, 'Captain Dorn nods to you from behind the desk.'), false, 'a name is no statement');
  assert.equal(knowledgeShownAnchor({ fact: 'Mira lodged the signed commission in a sealed packet.' }, 'The pledge was lodged at noon by the scribe Mira Fen.'), false);
  assert.equal(knowledgeShownAnchor({ fact: 'The seal is forged.' }, 'A seal barks on the rocks below the quay.'), false, 'the review\'s case: one shared word of a two-word fact');
  /* the review's end-to-end case: a wrong confirmation from an unrelated sentence must not make the fact sayable */
  setup(); worldState.skeleton.acts.push({ title: 'End', status: 'pending', turningPoint: 'The seal is forged.' }); delete worldState.knowledge; knowledgeAdmit(worldState, memory); delete worldState.knowledge.pending;
  const seal = worldState.knowledge.facts.filter(f => /seal/.test(f.fact))[0], quay = 'Brix lowers the lantern. A seal barks on the rocks below the quay.';
  worldState.knowledge = knowledgeJudgedDraft(worldState, quay, [row(seal.ref, 'confirmed', 'A seal barks on the rocks below the quay.')], 9, true);
  assert.equal(fact(worldState.knowledge, seal.ref).observers.hero.state, 'suspected'); assert.equal(disclosureRisk('The seal is forged.'), true, 'the fact is still refused');
  /* an ELIGIBLE fact is confirmed as before, shared words or none: the pulse check is why the judge exists */
  setup(true);
  assert.equal(fact(knowledgeJudgedDraft(worldState, PULSE, [row(DEAD, 'confirmed', QUOTE)], 9, true), DEAD).observers.hero.state, 'confirmed');
  assert.equal(fact(knowledgeJudgedDraft(worldState, SHOWN, [row(TRAIL, 'confirmed', SHOWN_BARE)], 9, true), TRAIL).observers.hero.state, 'confirmed', 'once its arc is open the same row confirms');
});

/* Row 890 (live check 2026-12-15): the real model confirmed "Orris is dead" from "not for a dead man's sluice", five
   scenes before anyone found Orris. The fact is open, so no rule tied the quoted sentence to it. The scene that truly
   establishes it names Orris; the one with the figure of speech does not. */
const SLUICE_Q = 'It was for honest freight, not for a dead man\'s sluice.';
const SLUICE = 'Devrin tugs at his cuff. "' + SLUICE_Q + '"';
test('row 890: an open fact that names someone of the cast is confirmed only by a scene that names or describes that person; else it is a suspicion', () => {
  const orris = extra => { setup(); worldState.npcs.push(Object.assign({ name: 'Orris Vale' }, extra)); };
  const state = (prose, q, st) => fact(knowledgeJudgedDraft(worldState, prose, [row(DEAD, st || 'confirmed', q)], 9, true), DEAD).observers.hero.state;
  orris();
  assert.equal(state(SLUICE, SLUICE_Q), 'suspected', 'the field case: a figure of speech in a scene that never mentions Orris');
  assert.equal(state(PULSE + ' "It is Orris," Brix says.', QUOTE), 'confirmed', 'the pulse check in a scene that names Orris, though the quoted sentence does not');
  assert.equal(state(PULSE + ' "It is Vale," Brix says.', QUOTE), 'confirmed', 'any identifying word of the name');
  assert.equal(state(PULSE + ' Orrisford lies across the river.', QUOTE), 'suspected', 'a longer word is not the name');
  assert.equal(state(SLUICE, SLUICE_Q, 'suspected'), 'suspected'); assert.equal(state(SLUICE, SLUICE_Q, 'observed'), 'observed', 'a weaker state is kept as answered');
  orris({ seenAs: 'the old archivist' });
  assert.equal(state(PULSE, QUOTE), 'confirmed', 'a person the story has not named is there by the description on record');
  assert.equal(state(SLUICE, SLUICE_Q), 'suspected');
  /* a fact about a thing is not touched, and neither is one about the hero, whom the scene calls you */
  setup(true); worldState.npcs.push({ name: 'Orris Vale' });
  assert.equal(fact(knowledgeJudgedDraft(worldState, SHOWN, [row(TRAIL, 'confirmed', SHOWN_BARE)], 9, true), TRAIL).observers.hero.state, 'confirmed');
  /* the permit reads the same answer as the record: what is only a suspicion permits nothing but its own sentence */
  orris(); const both = SLUICE, f = fact(worldState.knowledge, DEAD);
  assert.equal(knowledgeJudged(worldState, worldState.knowledge, both, cleanTxt(both), [row(DEAD, 'confirmed', SLUICE_Q)], f), false);
  const named = PULSE + ' "It is Orris," Brix says.';
  assert.equal(knowledgeJudged(worldState, worldState.knowledge, named, cleanTxt(named), [row(DEAD, 'confirmed', QUOTE)], f), true);
  assert.match(KNOWLEDGE_JUDGE_PROMPT, /about the very person or thing the fact is about/, 'and the request says so');
});

/* Reviews of 1965b0ac and 14fffb07. A rule for every fact about a person refused replies that proved their fact; the rule
   is for a death alone, and it looks for the one who died. */
const worth = (text, npcs, reply, o) => { o = o || {}; setup(); delete worldState.nameGate; worldState.npcs = npcs; if (o.gate) worldState.nameGate = 1; if (o.hero) worldState.character.name = o.hero;
  const f = { uuid: 'r890', ref: 'F95', fact: text, shows: '', source: o.source || { kind: 'arc', path: 'x' }, gate: null, claim: null, links: [], observers: {} }; worldState.knowledge.facts.push(f);
  return knowledgeJudgedState(worldState, f, reply, cleanTxt(reply), cleanTxt(reply), 'confirmed'); };
const CAST = [{ name: 'Devrin Holt' }, { name: 'Orris Vale' }];
test('review 890: only a death asks who is in the scene, and it asks for the one who died', () => {
  const yes = (f, npcs, reply, o) => assert.equal(worth(f, npcs, reply, o), 'confirmed', f + ' <- ' + reply), no = (f, npcs, reply, o) => assert.equal(worth(f, npcs, reply, o), 'suspected', f + ' <- ' + reply);
  ['Devrin\'s letter is forged.', 'The dead captain Orris\'s seal is forged.', 'Devrin opened the sluice.', 'Orris\'s brother was murdered by Devrin.', 'Mara poisoned the well at Devrin\'s order.'].forEach(f => yes(f, CAST, 'You tilt the page to the lamp. The wax is a day old.'));
  ['Orris is dead.', 'Orris Vale, the archivist, was found dead.', 'Orris died at nine.', 'Devrin murdered Orris.', 'Devrin Holt stabbed old Orris in the library.', 'Orris was murdered by Devrin.', 'Devrin knows of the death of Orris.', 'Orris\'s death was no accident.'].forEach(f => { no(f, CAST, SLUICE); yes(f, CAST, 'Orris lies on the stones, the knife still in him.'); });
  const own = { source: { kind: 'npc', name: 'Orris Vale', index: 0 } };
  no('He was stabbed at the mill.', CAST, SLUICE, own); yes('He was stabbed at the mill.', CAST, 'Orris lies on the stones.', own); yes('He sold the gate key.', CAST, SLUICE, own);
  /* a name two people share tells neither apart */
  const voss = [{ name: 'Maren Voss' }, { name: 'Edric Voss' }];
  no('Maren Voss is dead.', voss, 'Edric Voss sighs. "That is a dead man\'s errand."'); yes('Maren Voss is dead.', voss, 'Maren lies cold on the bier.');
  no('Maren Voss is dead.', [{ name: 'Maren Voss' }], '"That is a dead man\'s errand," the porter says.', { hero: 'Korrag Voss' });
});
test('review 890: the dead are in the scene by name or alias, in the prose or a tag but not a button; by the noun or two words of the description; the mask\'s stranger is nobody in particular', () => {
  const D = 'Orris is dead.', seen = t => [{ name: 'Devrin Holt' }, { name: 'Orris Vale', seenAs: t }], g = { gate: 1 };
  assert.equal(worth(D, CAST, SLUICE, g), 'suspected', 'the field case: nobody has met or described Orris');
  assert.equal(worth(D, CAST, 'The stranger tugs at his cuff. "' + SLUICE_Q + '"', g), 'suspected', 'the mask calls everyone unnamed the stranger: here it is Devrin');
  assert.equal(worth(D, CAST, PULSE + '\n[CHECK:Search dead Orris for papers|+3|DC 12]', g), 'confirmed', 'the reply names him in its tag');
  assert.equal(worth(D, CAST, SLUICE + '\n[SUGGEST:Ask about Orris|Leave]', g), 'suspected', 'a button may name anyone');
  assert.equal(worth(D, seen('the gaunt archivist in ink-stained robes'), 'You press two fingers to the archivist\'s throat. No pulse.', g), 'confirmed');
  assert.equal(worth(D, seen('a thin man with ink-stained fingers'), 'The thin, stained fingers are cold.', g), 'confirmed', 'two words in one sentence');
  ['a thin man with dead eyes', 'the gaunt archivist', 'a stranger in a dark coat', 'a woman with a cuff of lace'].forEach(t => assert.equal(worth(D, seen(t), SLUICE, g), 'suspected', t));
  assert.equal(worth(D, seen('a stranger in a dark coat'), 'It grows dark. The stranger Devrin met is a dead man\'s friend.', g), 'suspected', 'a word anyone could wear');
  assert.equal(worth('Theodric is dead.', [{ name: 'Theodric Vance', aliases: ['Ricard'] }], 'Ricard lies cold on the bier.'), 'confirmed');
});
test('review 890: a scene that proves the forgery with the letter in hand is not refused before the commit, whatever the reply adds', async () => {
  const real = global.callGM, SAY = 'You tilt the letter to the lamp. The wax is a day old and the hand is a copyist\'s.';
  try {
    for (const say of [SAY, SAY.replace('the letter', 'the page')]) for (const tail of [' The letter is forged.', '\n[CHECK:Expose the forged letter|+3|DC 14|the captain laughs]', '\n[SUGGEST:Show the forged letter|Burn it]', '\n[ITEM_GAINED:Forged letter]']) {
      setup(); worldState.turn = 9; worldState.npcs = [{ name: 'Devrin Holt' }];
      worldState.skeleton = { premise: '', acts: [{ title: 'A', status: 'active', arcs: [{ title: 'Open', status: 'active', heldFacts: [{ fact: 'Devrin\'s letter is forged.', shows: '' }] }] }] };
      delete worldState.knowledge; knowledgeAdmit(worldState, memory); delete worldState.knowledge.pending;
      const ref = worldState.knowledge.facts[0].ref; global.callGM = async () => JSON.stringify({ found: [{ ref: ref, who: 'hero', state: 'confirmed', quote: 'The wax is a day old and the hand is a copyist\'s.' }] });
      let resp = prepareStoryDisclosure(say + tail).text; const j = await knowledgeJudgeAtRisk(resp); if (j && j.length) resp = disclosureHoldLabels(resp, j).text;
      assert.doesNotThrow(() => reviewDisclosure(resp, false, j), tail);
    }
  } finally { global.callGM = real; }
});

test('row 891: the judge is told whom a secret that opens with a pronoun is about', () => {
  setup(); worldState.knowledge.facts.push({ uuid: 'u1', ref: 'F90', fact: 'He keeps the vault key in his boot.', shows: '', source: { kind: 'npc', name: 'Brix', index: 0 }, gate: null, claim: null, links: [], observers: {} },
    { uuid: 'u2', ref: 'F91', fact: 'Brix keeps two ledgers.', shows: '', source: { kind: 'npc', name: 'Brix', index: 1 }, gate: null, claim: null, links: [], observers: {} });
  const sent = JSON.parse(knowledgeJudgeAsk(worldState, knowledgeJudgeOwed(worldState), PULSE).user).facts;
  assert.deepEqual(sent.filter(x => x.ref === 'F90')[0], { ref: 'F90', fact: 'He keeps the vault key in his boot.', about: 'Brix' });
  assert.deepEqual(sent.filter(x => x.ref === 'F91')[0], { ref: 'F91', fact: 'Brix keeps two ledgers.' }, 'a fact that names its subject needs none');
  const linked = { uuid: 'u3', ref: 'F92', fact: 'His daughter is missing.', shows: '', source: { kind: 'extracted', path: 'x' }, gate: null, claim: null, links: [{ type: 'npc', id: 'Willow' }], observers: {} };
  assert.equal(JSON.parse(knowledgeJudgeAsk(worldState, [linked], PULSE).user).facts[0].about, undefined, 'a link is someone the fact touches, not whose it is');
  assert.match(KNOWLEDGE_JUDGE_PROMPT, /some with about: whom its he or she is/);
});

test('row 894: a shared surname names the dead when its sentence states the death and nobody else of that name is in the scene', () => {
  const vale = (extra, hero) => { setup(); worldState.npcs.push({ name: 'Orris Vale' }, Object.assign({ name: 'Marta Vale' }, extra)); if (hero) worldState.character.name = hero; };
  const DEADQ = 'Lord Vale lies dead on the archive floor.', OPEN = 'Brix lifts the lantern. ';
  const state = (prose, q) => (fact(knowledgeJudgedDraft(worldState, prose, [row(DEAD, 'confirmed', q)], 9, true), DEAD).observers.hero || {}).state;
  vale(); assert.equal(state(OPEN + DEADQ, DEADQ), 'confirmed');
  const f = fact(worldState.knowledge, DEAD), label = OPEN + DEADQ;
  assert.equal(knowledgeJudged(worldState, worldState.knowledge, label, cleanTxt(label), [row(DEAD, 'confirmed', DEADQ)], f), true, 'the permit reads the same answer');
  assert.equal(state(OPEN + 'She has found the body of Lord Vale.', 'She has found the body of Lord Vale.'), 'confirmed');
  assert.equal(state(OPEN + 'Marta weeps. ' + DEADQ, DEADQ), 'suspected', 'the other Vale is in the scene: which of them?');
  vale({ seenAs: 'the grey widow' }); assert.equal(state(OPEN + 'The grey widow weeps. ' + DEADQ, DEADQ), 'suspected', 'by her description too');
  vale({}, 'Tess Vale'); assert.equal(state(OPEN + DEADQ, DEADQ), 'suspected', 'the hero bears the name and is in every scene');
  vale(); ['The steward of House Vale lies dead in the yard.', 'A guard in Vale livery lies dead by the gate.', 'The dog Lord Vale loved is dead.', 'Three men of Vale were killed at the ford.', 'The old Lord Vale died forty years ago, and his grandson rules.', 'House Vale is dead to the council.', 'They killed Vale guards at the ford.', 'They buried the body of Lord Vale\'s dog.',
    'Lord Vale\'s murder of the reeve is written here.', 'The letter speaks of Lord Vale\'s killing of the king.', 'They killed the Vale steward at the gate.', 'You find the body of the Vale steward.', 'They have slain Vale horses by the dozen.', 'Lord Vale\'s body servant waits by the door.', 'Vale\'s death warrant for the smith lies on the desk.', 'The Vale is dead ground now.'].forEach(q =>
    assert.equal(state(OPEN + q, q), 'suspected', 'somebody else\'s death: ' + q));
  ['"Vale is dead," Brix says.', 'Brix tells you that old Lord Vale was murdered in his bed.', 'Somebody has murdered Lord Vale.', 'It is true: Vale\'s corpse lies under the sluice.',
    'Lord Vale has been murdered.', 'Lord Vale had died before dawn.', 'King Vale is dead.', 'Archivist Vale lies dead at your feet.', 'Lord Vale, the archivist, lies dead at your feet.', 'Lord Vale himself lies dead.', 'Lord Vale died an hour ago.', 'Lord Vale is dead, and forty years of records died with him.'].forEach(q => assert.equal(state(OPEN + q, q), 'confirmed', q));
  [['Fox', 'The old fox is dead.', 'suspected'], ['Crow', 'They killed the crow with one stone.', 'suspected'], ['Müller', 'Lord Müller lies dead on the floor.', 'confirmed'], ['Val(e', 'Lord Val(e lies dead on the floor.', 'confirmed']].forEach(([w, q, want]) => {
    setup(); worldState.npcs = worldState.npcs.filter(n => n.name !== 'Orris'); worldState.npcs.push({ name: 'Orris ' + w }, { name: 'Marta ' + w });
    assert.equal(state(OPEN + q, q), want, 'the surname is read in its own letters and capitals: ' + q);
  });
  vale(); ['Lord Vale kneels beside the dead man.', 'Lord Vale\'s seal is on the letter.', 'Perhaps Lord Vale is dead.', 'Lord Vale is not dead.', 'It is not true that Lord Vale is dead.', 'No letter says that Lord Vale is dead.'].forEach(q =>
    assert.notEqual(state(OPEN + q, q), 'confirmed', q));
  assert.equal(state(OPEN + DEADQ + ' ' + SLUICE_Q, SLUICE_Q), 'suspected', 'the quoted sentence itself must state it');
});

test('row 894: the judge is told how the scene may speak of a person whose name the story has not given', () => {
  setup(); worldState.nameGate = 1; worldState.npcs.push({ name: 'Orris Vale', seenAs: 'the old archivist' }, { name: 'Devrin Holt', seenAs: 'the scarred clerk' });
  const ask = () => JSON.parse(knowledgeJudgeAsk(worldState, knowledgeJudgeOwed(worldState), PULSE).user).facts.filter(x => x.ref === DEAD)[0];
  assert.deepEqual(ask().called, ['Orris Vale: the old archivist'], 'only the people of the fact');
  worldState.npcs[2].nameGiven = 4; assert.equal(ask().called, undefined, 'a name the story has given needs none');
  delete worldState.npcs[2].nameGiven; delete worldState.npcs[2].seenAs; assert.equal(ask().called, undefined, 'and neither does one with no description');
  worldState.npcs[2].seenAs = 'the old archivist'; delete worldState.nameGate; assert.equal(ask().called, undefined, 'a world without the rule of names sends what it sent before');
  worldState.nameGate = 1; worldState.knowledge.facts.push({ uuid: 'u9', ref: 'F90', fact: 'He keeps the vault key in his boot.', shows: '', source: { kind: 'npc', name: 'Devrin Holt', index: 0 }, gate: null, claim: null, links: [], observers: {} });
  assert.deepEqual(JSON.parse(knowledgeJudgeAsk(worldState, [fact(worldState.knowledge, 'F90')], PULSE).user).facts[0].called, ['Devrin Holt: the scarred clerk'], 'nor only the named: the one a pronoun stands for');
  assert.match(KNOWLEDGE_JUDGE_PROMPT, /some with called: a person of the fact whose name the character has not been given/);
});

/* Review of 46567421 (row 882, W2). The held-facts block never read the registry: after a held fact was confirmed the
   prompt said both "F2 CONFIRMED" and "HELD until its arc opens". */
test('review W2: a held fact the hero has confirmed is no longer ordered held; one only suspected, and every other held fact, still is', () => {
  setup(); worldState.skeleton.acts[0].arcs.push({ title: 'Last', status: 'pending', heldFacts: [{ fact: 'The ledger is forged.', shows: 'A fresh page.' }] });
  delete worldState.knowledge; knowledgeAdmit(worldState, memory); delete worldState.knowledge.pending;
  const held = () => buildSysPrompt().volatile.split('\n').filter(l => /HELD until/.test(l)).map(l => /"([^"]+)"/.exec(l)[1]);
  assert.deepEqual(held(), ['Later', 'Last'], 'the fixture: two held facts are listed');
  worldState.knowledge = knowledgeJudgedDraft(worldState, SHOWN, [row(TRAIL, 'suspected', SHOWN_Q)], 9, true);
  assert.deepEqual(held(), ['Later', 'Last'], 'a suspicion lifts nothing');
  worldState.knowledge = knowledgeJudgedDraft(worldState, STATED, [row(TRAIL, 'confirmed', STATED_Q)], 10, true);
  assert.equal(knowledgeKnown(fact(worldState.knowledge, TRAIL)), true);
  assert.deepEqual(held(), ['Last'], 'the fact the hero knows is no longer ordered held');
  /* a held fact restated as claims (step 3) is known when every claim is */
  const part = { uuid: 'part2', ref: 'F' + (worldState.knowledge.facts.length + 1), fact: 'The trail was laid at dusk.', shows: '', source: Object.assign({}, fact(worldState.knowledge, TRAIL).source, { part: 1 }), gate: { act: 0, arc: 1 }, claim: null, links: [], observers: {} };
  worldState.knowledge.facts.push(part);
  assert.deepEqual(held(), ['Later', 'Last'], 'one claim of the row is still unlearned: the row stays held');
  worldState.knowledge.facts.pop();
  const all = buildSysPrompt().volatile;
  assert.ok(all.indexOf(TRAIL + ' CONFIRMED | The trail is fabricated.') >= 0); assert.equal(all.split('The trail is fabricated.').length, 2, 'the prompt names it once, as known');
  assert.ok(/HELD FACTS \(GM-eyes only\)/.test(all), 'the block stands for what is still held');
  const ledger = worldState.knowledge.facts.filter(f => /ledger/.test(f.fact))[0]; ledger.observers.hero = { state: 'confirmed', turn: 11, quote: 'x' };
  assert.equal(/HELD FACTS|HELD until/.test(buildSysPrompt().volatile), false, 'with nothing left to hold the block is gone, head and all');
  const reg = worldState.knowledge; delete worldState.knowledge;
  assert.deepEqual(held(), ['Later', 'Last'], 'a campaign without a registry lists its held facts as before');
  worldState.knowledge = reg;
});

/* Row 884 (2026-12-15): four gaps the review of #874 left, and two of its nits. */
test('review 884: a flat statement of an eligible fact is a spoiler whatever stands beside it in its sentence; a hedge in the part that holds it still frees it, and the hero\'s verified confirmation still permits it', () => {
  setup(true);
  const doubt = 'There is no doubt about it: the trail is fabricated.', mud = 'You check the mud, and the trail is fabricated.';
  [doubt, mud, 'The trail is fabricated, which nobody here would say aloud.'].forEach(t => assert.equal(disclosureRisk(t), true, 'refused: ' + t));
  ['Perhaps the trail is fabricated.', 'Brix wonders whether the trail is fabricated.', 'If the trail is fabricated, someone wanted you here.',
    'Nobody would say the trail is fabricated, and Brix least of all.'].forEach(t => assert.equal(disclosureRisk(t), false, 'free: ' + t));
  assert.deepEqual(knowledgePublicEvidence(worldState, mud, false).ask, [TRAIL], 'it is a fact a confirmation could settle: the first door asks');
  assert.equal(disclosureRisk(mud, false, [row(TRAIL, 'confirmed', mud)]), false, 'and the hero\'s verified confirmation permits it');
});

test('review 884: rows the first door carried are settled only in the campaign that asked', async () => {
  setup(); gm(answer([row(DEAD, 'confirmed', QUOTE)]));
  const rows = await knowledgeJudge(worldState, PULSE, null);
  assert.equal(rows.length, 1); assert.equal(JSON.stringify(rows), JSON.stringify([row(DEAD, 'confirmed', QUOTE)]), 'the rows themselves are as they were');
  assert.deepEqual(Object.keys(rows), ['0'], 'the mark is not one of the rows: whatever compares or copies them sees the rows alone');
  const calls = []; gm(answer([]), calls);
  setup(); campaignEpochBump(); const before = JSON.stringify(worldState.knowledge);
  assert.equal(await knowledgeSettle(PULSE, rows), null, 'another campaign is open: its F-numbers are other facts');
  assert.equal(JSON.stringify(worldState.knowledge), before); assert.equal(saves, 0); assert.equal(calls.length, 0, 'and nothing is asked again');
  assert.match(toasts.join('|'), /campaign changed/);
  setup(); gm(answer([row(DEAD, 'confirmed', QUOTE)]));
  const mine = await knowledgeJudge(worldState, PULSE, null);
  assert.equal((await knowledgeSettle(PULSE, mine)).length, 1); assert.equal(knowledgeKnown(fact(worldState.knowledge, DEAD)), true, 'the same campaign: filed as before');
});

test('review 884: a map receipt the reply wrote beside its own directive is taken out of the story, so it is never the evidence of a discovery', () => {
  setup(true);
  const RECEIPT = 'You see fabricated trail to the southwest.', TAG = '[MAP_REVEAL:new|fabricated trail|SW|observed]';
  const own = TAG + '\n' + RECEIPT + '\nBrix crouches by the mud and says nothing.';
  const mapped = () => { worldState.world.location = 'Shattered Ridge'; worldState.world.sublocation = null; worldState.atlas = { v: ATLAS_VER, seed: 'k884', knowledge: 1 }; memory.map.nodes['Shattered Ridge'] = newMapNode(0, null); memory.map.geography = MapKnowledge.create(); };
  assert.equal(knowledgeJudgeRow(worldState, worldState.knowledge, own, cleanTxt(own), row(TRAIL, 'confirmed', RECEIPT)), '', 'a campaign whose map takes nothing out reads the line as prose');
  mapped();
  assert.deepEqual(atlasKnowledgeOwnReceipts(own), [RECEIPT]);
  assert.equal(cleanTxt(atlasKnowledgeCommitResult(own).text).indexOf(RECEIPT), -1, 'the fixture: the commit takes this line out');
  setup(true); mapped();
  assert.match(knowledgeJudgeRow(worldState, worldState.knowledge, own, cleanTxt(own), row(TRAIL, 'confirmed', RECEIPT)), /map receipt/);
  assert.equal(fact(knowledgePlan(worldState, own, [], null, [row(TRAIL, 'confirmed', RECEIPT)]), TRAIL).observers.hero, undefined, 'the commit files nothing of it');
  assert.equal(fact(knowledgeJudgedDraft(worldState, own, [row(TRAIL, 'confirmed', RECEIPT)], null, true), TRAIL).observers.hero, undefined, 'nor the door after the commit');
  const prose = 'Brix points along the ridge. ' + RECEIPT + ' She does not look pleased.\n' + TAG;
  assert.deepEqual(atlasKnowledgeOwnReceipts(prose), [], 'the same words inside a line of prose stay in the story');
  assert.equal(knowledgeJudgeRow(worldState, worldState.knowledge, prose, cleanTxt(prose), row(TRAIL, 'confirmed', RECEIPT)), '');
  const before = JSON.stringify([worldState, memory]); atlasKnowledgeOwnReceipts(own); assert.equal(JSON.stringify([worldState, memory]), before, 'a read');
});

test('review 884: a roll failed only when its record says so: a word in the label of the roll is no outcome; and a record with no source reads as a plain fact', () => {
  assert.equal(knowledgeFailedRoll('[DICE:Search the failed lock|d20 = 15 + 2 = 17|success]'), false);
  assert.equal(knowledgeFailedRoll('[DICE:Miss nothing in the ledger|d20 = 15|rolled]'), false);
  ['[DICE:Search|d20 = 3 + 2 = 5|failed]', '[DICE:Search|d20 = 1|fumble]', '[DICE:Search|5|failure]', 'Brix waits. [DICE:Swing|d20 = 2|miss]'].forEach(t => assert.equal(knowledgeFailedRoll(t), true, t));
  assert.equal(knowledgeFailedRoll('You failed to see it.'), false);
  setup(true); const f = fact(worldState.knowledge, TRAIL); delete f.source;
  assert.doesNotThrow(() => knowledgeBrief(worldState)); assert.ok(knowledgeBrief(worldState).indexOf('The trail is fabricated.') >= 0);
  assert.equal(knowledgeUnsent(worldState, f), false);
  assert.doesNotThrow(() => disclosureRisk('The trail is fabricated.')); assert.doesNotThrow(() => knowledgeReconcile(worldState));
  delete worldState.knowledge; assert.doesNotThrow(() => knowledgeAdmit(worldState, memory));
});

test('the door after the commit asks about a locked fact and files it; rows the first door carried are filed with no second request; a fact the GM was never sent stays out of its note; the switch puts the old rule back', async () => {
  setup(); let log = [];
  gm(answer([row(TRAIL, 'confirmed', SHOWN_Q)]), log);
  const rows = await knowledgeSettle(SHOWN, null);
  assert.equal(log.length, 1); assert.deepEqual(JSON.parse(log[0].user).facts.map(f => f.ref), [DEAD, TRAIL], 'one request, the locked fact last');
  assert.equal(log[0].system, KNOWLEDGE_JUDGE_PROMPT, 'the judge is asked in the same words');
  assert.deepEqual(rows, [row(TRAIL, 'confirmed', SHOWN_Q)]);
  assert.equal(fact(worldState.knowledge, TRAIL).observers.hero.state, 'suspected', 'filed; the sentence does not state the fact, so as a suspicion'); assert.equal(saves, 1, 'saved once');
  setup(); log = []; gm(answer([]), log);
  await knowledgeSettle(SHOWN, [row(TRAIL, 'confirmed', SHOWN_Q)]);
  assert.equal(log.length, 0, 'the first door asked: no second request'); assert.equal(fact(worldState.knowledge, TRAIL).observers.hero.state, 'suspected', 'its row is filed now that the scene is shown');
  setup(); await knowledgeSettle(SHOWN, false);
  assert.equal(fact(worldState.knowledge, TRAIL).observers.hero, undefined, 'a first door that failed files nothing');
  setup(); worldState.knowledge = knowledgePlan(worldState, PULSE, [], null, [row(DEAD, 'confirmed', QUOTE)]); log = []; gm(answer([]), log);
  await knowledgeSettle(SHOWN, null); assert.equal(log.length, 1, 'with only a locked fact left unlearned, the scene is still read');
  /* a later act's text, which the GM was never sent (#874) */
  setup(); worldState.skeleton.acts.push({ title: 'End', status: 'pending', turningPoint: 'The seal is forged.' }); delete worldState.knowledge; knowledgeAdmit(worldState, memory); delete worldState.knowledge.pending;
  const seal = worldState.knowledge.facts.filter(f => /seal/.test(f.fact))[0], wax = 'The clerk turns the wax to the light. "This stamp was cut last week," he says. "It is no seal of the old king."';
  assert.equal(knowledgeUnsent(worldState, seal), true); assert.equal(disclosureRisk(wax), false, 'the fixture: shown');
  worldState.knowledge = knowledgeJudgedDraft(worldState, wax, [row(seal.ref, 'confirmed', '"It is no seal of the old king."')], 9, true);
  assert.equal(fact(worldState.knowledge, seal.ref).observers.hero.state, 'suspected', 'recorded, as a suspicion');
  assert.equal(knowledgeBrief(worldState).indexOf('The seal is forged.'), -1, 'the GM\'s note still does not print a text the GM was never sent');
  assert.equal(disclosureRisk('The clerk nods. The seal is forged.'), true, 'and a flat statement of it is still refused');
  fact(worldState.knowledge, seal.ref).observers.hero.state = 'confirmed';
  assert.equal(knowledgeBrief(worldState).indexOf('The seal is forged.'), -1, 'nor once the hero knows it'); assert.equal(disclosureRisk('The clerk nods. The seal is forged.'), false, 'what the hero knows may be said');
  /* the switch */
  setup();
  try {
    KNOWLEDGE_SHOWN_LOCKED = false;
    assert.deepEqual(knowledgeJudgeOwed(worldState).map(f => f.ref), [DEAD], 'off: a locked fact is not sent');
    assert.equal(knowledgeJudgeRow(worldState, worldState.knowledge, SHOWN, cleanTxt(SHOWN), row(TRAIL, 'confirmed', SHOWN_Q), true), 'fact not yet eligible');
    assert.equal(fact(knowledgeJudgedDraft(worldState, SHOWN, [row(TRAIL, 'confirmed', SHOWN_Q)], 9, true), TRAIL).observers.hero, undefined, 'off: nothing is filed');
  } finally { KNOWLEDGE_SHOWN_LOCKED = true; }
});

test('wiring: both doors stand at the turn and the opening, the rows reach the review and the commit, and the file is loaded and shipped', () => {
  const g = read('game.js');
  const a = g.indexOf('    if(!isTT){var _disc=prepareStoryDisclosure(resp);resp=_disc.text;}\n    if(!isTT)_disc.judged=await knowledgeJudgeAtRisk(resp,opts&&opts.rollTag);'), b = g.indexOf('    reviewDisclosure(resp,false,_disc&&_disc.judged);', a);
  assert.ok(a > 0 && b > a && b - a < 420, 'the turn: prepared, judged at risk, reviewed with the rows');
  assert.ok(g.indexOf('knowledge:_disc.knowledge,judged:_disc.judged,custody:_custody,') > b, 'the rows ride to the commit');
  const c = g.indexOf('      commitGmTurn(resp,{mapExtraction:_mapDiscoveries'), s = g.indexOf('      if(typeof knowledgeSettle==="function")await knowledgeSettle(resp,_disc.judged);', c), ui = g.indexOf('    syncUI();if(!isTT)maybeRefreshSynopsis();', c);
  assert.ok(c > 0 && s > c && ui > s, 'the turn settles after its commit, before the panels are painted');
  const o = g.indexOf('    var _openDisc=prepareStoryDisclosure(resp);resp=_openDisc.text;\n    _openDisc.judged=await knowledgeJudgeAtRisk(resp);'), or = g.indexOf('    reviewDisclosure(resp,false,_openDisc.judged);', o), os = g.indexOf('    if(typeof knowledgeSettle==="function")await knowledgeSettle(resp,_openDisc.judged);', or);
  assert.ok(o > 0 && or > o && os > or, 'the opening too');
  assert.ok(g.indexOf('  reviewDisclosure(resp,false,opts&&opts.judged);\n') > 0, 'the commit reviews with the rows');
  assert.ok(g.indexOf('?0:1),o.judged);') > 0, 'the commit files the rows');
  assert.equal(g.split('knowledgeJudgeAtRisk(').length - 1, 2, 'two call sites: Table Talk and a reroll ask nothing');
  assert.equal(g.split('knowledgeSettle(').length - 1, 2);
  const html = read('index.html'), sw = read('sw.js');
  assert.ok(html.indexOf('<script src="knowledge.js"></script>\n<script src="knowledge-judge.js"></script>\n<script src="story-progress.js"></script>') >= 0, 'loaded after the registry it reads');
  assert.ok(sw.indexOf('  "/knowledge.js",\n  "/knowledge-judge.js",') >= 0, 'in the offline shell');
  const src = read('knowledge-judge.js');
  assert.equal(src.split('callGM(').length - 1, 1, 'one request'); assert.ok(/campaignStill\(/.test(src));
});

(async function () {
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #869 judge ' + name); } catch (e) { failed++; console.error('FAIL #869 judge ' + name + ': ' + e.message); }
  }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})();
