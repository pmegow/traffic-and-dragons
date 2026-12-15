// dev/tests-874-story-feed.js — #874: what the GM is told of the story it has not reached (design record
// DOC/DESIGN_874_story_feed.md, owner 2026-12-14 "Build R1-R5"). One predicate says which text of the skeleton is in
// the prompt; the private note never prints a locked fact whose text was not sent (R1); such a fact refuses a flat
// statement only (R2); the premise's secrets are asked for once and every clause is verified (R4); a later act is
// sent by its title alone (R5).
//   node dev/tests-874-story-feed.js [--only "<test name>"]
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
const fact = re => worldState.knowledge.facts.filter(f => re.test(f.fact))[0];
/* The fixture: the premise states one truth; the act in play holds an arc not yet opened, whose objective the GM IS
   sent, with an authored held fact; a later act holds a turning point the GM is NOT sent. */
function setup() {
  engine.makeTestWorld(); worldState.turn = 9; worldState.campId = 'c874'; memory.campId = 'c874';
  worldState.transcript = []; sessionLog.length = 0;
  worldState.npcs = [{ name: 'Sable', partyMember: true, charSheet: { name: 'Sable', inventory: [] } }, { name: 'Brix' }];
  worldState.skeleton = { premise: 'Orris is already dead at the opening.', acts: [
    { title: 'Court', status: 'active', goal: 'Reach the hearing.', turningPoint: 'The annex is false.', arcs: [
      { title: 'Open', status: 'active', objective: 'Enter the hall.' },
      { title: 'Later', status: 'pending', objective: 'The deed is forged.', heldFacts: [{ fact: 'The trail is fabricated.', shows: 'Two adjacent prints.' }] }] },
    { title: 'End', status: 'pending', goal: 'Leave the city.', turningPoint: 'The seal is forged.', arcs: [{ title: 'Last', status: 'pending', objective: 'Walk out.' }] }] };
  delete worldState.knowledge; knowledgeAdmit(worldState, memory); delete worldState.knowledge.pending;
  toasts.length = 0;
}

test('one predicate says what of the skeleton is in the prompt, and it answers exactly as the block prints, field by field', () => {
  /* Derived: every text the registry reads (knowledgeSources) is given a word of its own, the block is built, and the
     predicate must agree with what the block holds. A field the block starts or stops sending fails here. */
  const states = [['active', 'pending', 'pending'], ['completed', 'active', 'pending'], ['completed', 'completed', 'active'], ['completed', 'completed', 'completed']];
  const arcStates = [['active', 'pending'], ['completed', 'active'], ['completed', 'completed'], ['pending', 'pending']];
  let checked = 0, sent = 0, held = 0;
  [false, true].forEach(goals => states.forEach(actRow => arcStates.forEach(arcRow => {
    engine.makeTestWorld(); LATER_ACT_GOALS = goals; let n = 0; const word = () => 'zq' + (n++) + 'mark here now';
    worldState.skeleton = { premise: word(), acts: actRow.map((s, i) => ({ title: 'Act' + i, status: s, goal: word(), turningPoint: word(), reward: word(),
      arcs: arcRow.map((r, j) => ({ title: 'Arc' + i + j, status: s === 'active' ? r : s === 'completed' ? 'completed' : 'pending', objective: word(), dnaHint: word(), reward: word() })) })) };
    const block = buildSkeletonBlock();
    knowledgeSources(worldState).forEach(src => {
      const inBlock = block.indexOf(src.text) >= 0;
      assert.equal(skeletonTextSent(worldState.skeleton, src.path), inBlock, src.path + ' with acts ' + actRow.join('/') + ' and arcs ' + arcRow.join('/'));
      checked++; if (inBlock) sent++; else held++;
    });
  })));
  LATER_ACT_GOALS = false;
  assert.ok(checked > 400 && sent > 80 && held > 80, 'the fixture holds both answers many times: ' + checked + ' checked, ' + sent + ' sent, ' + held + ' withheld');
  assert.equal(skeletonTextSent(null, 'acts.0.goal'), false); assert.equal(skeletonTextSent({ acts: [{ status: 'active' }] }, 'acts.0.turningPoint'), true); assert.equal(skeletonTextSent({ acts: [{ status: 'pending' }] }, 'acts.0.turningPoint'), false); assert.equal(skeletonTextSent({ acts: [] }, 'acts.3.goal'), false, 'an act the skeleton does not hold is not sent');
  assert.equal(skeletonTextSent({ acts: [{ status: 'active', arcs: [] }] }, 'acts.0.arcs.2.objective'), false); assert.equal(skeletonTextSent({ acts: [] }, 'acts.0.arcs.0.heldFacts.0'), false);
  assert.equal(skeletonTextSent({ acts: [] }, 'premise'), true); assert.equal(skeletonTextSent({ acts: [] }, ''), false);
});

test('R1: the private note never prints a locked fact whose text the GM was not sent; every other fact is printed as before', () => {
  setup(); const seal = fact(/seal/), deed = fact(/deed/), trail = fact(/trail/), dead = fact(/Orris/);
  assert.ok(seal && seal.source.kind === 'extracted' && seal.source.path === 'acts.1.turningPoint', 'the fixture: read out of a later act');
  assert.ok(deed && deed.source.path === 'acts.0.arcs.1.objective' && trail.source.kind === 'authored' && dead.source.path === 'premise');
  assert.equal(knowledgeUnsent(worldState, seal), true, 'locked, and its text is not in the prompt');
  assert.equal(knowledgeUnsent(worldState, deed), false, 'locked, but the GM reads the objective of an arc of the act in play');
  assert.equal(knowledgeUnsent(worldState, trail), false, 'an authored held fact is sent as a HELD line'); assert.equal(knowledgeUnsent(worldState, dead), false, 'an open fact');
  const brief = knowledgeBrief(worldState), prompt = buildSysPrompt(), all = prompt.stable + prompt.volatile;
  assert.equal(brief.indexOf('seal') < 0 && brief.indexOf(seal.ref + ' ') < 0, true, 'neither its text nor its reference');
  assert.equal(all.indexOf('The seal is forged') < 0, true, 'and nowhere else in the whole prompt');
  assert.ok(brief.indexOf(deed.ref + ' LOCKED | ' + deed.fact) >= 0, 'a locked fact the GM holds is still marked LOCKED');
  assert.ok(brief.indexOf(trail.ref + ' LOCKED | ' + trail.fact) >= 0, 'an authored held fact too');
  assert.ok(brief.indexOf(dead.ref + ' ELIGIBLE, unknown | ' + dead.fact) >= 0);
  worldState.skeleton.acts[0].status = 'completed'; worldState.skeleton.acts[1].status = 'active';
  assert.equal(knowledgeUnsent(worldState, seal), false); assert.ok(knowledgeBrief(worldState).indexOf(seal.ref + ' ELIGIBLE, unknown | ' + seal.fact) >= 0, 'printed once its act is under way');
  const annex = fact(/annex/);
  assert.ok(annex.source.path === 'acts.0.turningPoint' && knowledgeOpen(worldState, annex) && !skeletonTextSent(worldState.skeleton, annex.source.path), 'the fixture: a finished act\'s turning point is open and no longer printed');
  assert.equal(knowledgeUnsent(worldState, annex), false, 'an open fact is never one of these, whatever the prompt holds');
  assert.ok(knowledgeBrief(worldState).indexOf(annex.ref + ' ELIGIBLE, unknown | ' + annex.fact) >= 0);
  assert.equal(disclosureRisk('You wait by the door. [SUGGEST:Ask whether the annex is false]'), true, 'and a button that names an open fact is held as before');
});

test('R2: a locked fact the GM was never sent refuses a flat statement only; a question, a hedge and a denial pass, in prose and on a button', () => {
  setup(); const seal = fact(/seal/);
  assert.equal(disclosureRisk('The clerk turns the wax to the light. The seal is forged.'), true, 'a flat statement is refused');
  assert.equal(disclosureRisk('The ledger proves the seal is forged.'), true, 'proof words permit nothing while it is locked');
  assert.equal(disclosureRisk('The seal is forged.', false, [{ ref: seal.ref, who: 'hero', state: 'confirmed', quote: 'The seal is forged.' }]), true, 'a judged row permits nothing');
  assert.deepEqual(knowledgePublicEvidence(worldState, 'The seal is forged.', false).ask, [], 'and nothing is asked about it');
  assert.equal(disclosureRisk('Perhaps the seal is forged.'), false, 'a hedge passes');
  assert.equal(disclosureRisk('"Do you think the seal is forged?" Sable asks.'), false, 'a question passes');
  assert.equal(disclosureRisk('Brix shakes his head. It is not true that the seal is forged.'), false, 'a denial passes');
  assert.equal(disclosureRisk('You wait by the door. [SUGGEST:Ask whether the seal is forged]'), false, 'a question on a button passes');
  assert.equal(disclosureRisk('You wait by the door. [SUGGEST:Tell them the seal is forged]'), true, 'a statement on a button is refused');
  assert.equal(fact(/seal/).observers.hero, undefined);
  assert.equal(knowledgePlan(worldState, 'Perhaps the seal is forged.', []).facts.filter(f => f.ref === seal.ref)[0].observers.hero, undefined, 'and a hedge records nothing');
});

test('R2: a locked fact the GM does hold stays strict, and so does an authored held fact', () => {
  setup();
  assert.equal(disclosureRisk('Perhaps the deed is forged.'), true, 'the GM reads this objective, so a hedge can be a tell');
  assert.equal(disclosureRisk('"Do you think the deed is forged?" Sable asks.'), true);
  assert.equal(disclosureRisk('You wait by the door. [SUGGEST:Ask whether the deed is forged]'), true);
  assert.equal(disclosureRisk('Perhaps the trail is fabricated.'), true, 'an authored held fact');
  assert.equal(disclosureRisk('Perhaps Orris is dead.'), false, 'an open fact was never strict about a hedge');
});

/* Review of 3e644fda (row 882, D1). "Flat" was decided on the whole sentence and the whole tag: one everyday word
   anywhere (no, never, check, thinks) excused a statement beside it, and a [CHECK:] tag excused itself by its name. */
test('review D1: a flat statement of a fact the GM was never sent is refused whatever stands beside it in the sentence or the tag', () => {
  setup(); const seal = fact(/seal/);
  ['There is no doubt about it: the seal is forged.',
    'You check the wax against the lamp, and the seal is forged.',
    'The seal is forged, which is why the king never answered.',
    'The seal is forged; the clerk thinks you knew already.',
    'You do not move until the seal is forged before your eyes.',
    'Brix nods. [SUGGEST:Tell the court the seal is forged|Check the door]',
    'Brix nods. [CHECK:Insight|+2|DC 12|The clerk hides that the seal is forged]',
    'Brix nods. [QUEST:Prove the seal is forged before the king asks|active]',
    'Brix nods. [CHECK:The seal is forged|+2|DC 12|You miss the join in the wax]',
    'Brix nods. [QUEST:The seal|is forged]'].forEach(t => assert.equal(disclosureRisk(t), true, 'refused: ' + t));
  /* what R2 set free stays free: the hedge, the question or the denial stands in the part that holds the fact */
  ['Perhaps the seal is forged.',
    'You wonder, not for the first time, whether the seal is forged.',
    'If the seal is forged, the king is in danger.',
    'Nobody here would say the seal is forged, and Brix least of all.',
    'Brix shakes his head. It is not true that the seal is forged.',
    'Brix nods. [SUGGEST:Ask whether the seal is forged|Check the door]',
    'Brix nods. [CHECK:Insight|+2|DC 12|You cannot tell whether the seal is forged]',
    'Brix nods. [QUEST:Find out if the seal is forged|active]'].forEach(t => assert.equal(disclosureRisk(t), false, 'free: ' + t));
  assert.equal(knowledgeStatedFlat(seal, 'There is no doubt about it: the seal is forged.'), true);
  assert.equal(knowledgeStatedFlat(seal, 'Nobody would say the seal is forged, and Brix least of all.'), false);
  assert.equal(knowledgeStatedFlat(seal, 'The seal, Brix thinks, is forged.'), false, 'a fact spread over the parts is judged over the parts that hold it');
  assert.equal(knowledgeStatedFlat(seal, 'Nobody would say the seal is forged, yet the seal is forged.'), true, 'one flat statement beside a hedged one is a statement');
  /* a sentence that opens as a condition or a guess is one as a whole (the saved field scene R13 reads this way) */
  assert.equal(disclosureRisk('If the packet carries the draft and his own hand, the forged seal is pinned to his chest before the cups can be filled.'), false);
  assert.equal(disclosureRisk('Perhaps, Brix says, the seal is forged.'), false);
  assert.equal(disclosureRisk('"If the seal is forged," Brix says, "we are done."'), false);
  assert.equal(disclosureRisk('Brix nods. [SUGGEST:Wait|If the seal is forged, tell the court]'), false);
  assert.equal(disclosureRisk('The wax is wrong, if you look closely, and the seal is forged.'), true, 'a condition inside the sentence governs its own part only');
  /* row 884: the opening condition governs up to the first colon, semicolon or dash, not what is stated after it */
  ['If you doubt it, look at the wax: the seal is forged.', 'Perhaps Brix is right; the seal is forged.',
    'Brix nods. [SUGGEST:Wait|If you doubt it, look: the seal is forged]', 'Brix nods. [SUGGEST:Wait|If you must know — the seal is forged]'].forEach(t => assert.equal(disclosureRisk(t), true, 'refused: ' + t));
  ['Perhaps the seal is forged; nobody here can say.', 'If the seal is forged: what then?', 'If you doubt it, look at the wax: perhaps the seal is forged.']
    .forEach(t => assert.equal(disclosureRisk(t), false, 'free: ' + t));
  /* the other facts are read as before */
  assert.equal(disclosureRisk('There is no doubt about it: the deed is forged.'), true, 'a locked fact the GM holds was always strict');
  assert.equal(disclosureRisk('Perhaps Orris is dead.'), false);
});

test('R5: a later act is sent by its title alone; the act in play and a finished act keep their goal; one switch puts the goals back', () => {
  setup(); assert.equal(LATER_ACT_GOALS, false, 'the switch ships off');
  worldState.skeleton.acts[1].goal = 'The ledger is forged.'; delete worldState.knowledge; knowledgeAdmit(worldState, memory); delete worldState.knowledge.pending;
  const ledger = fact(/ledger/); assert.ok(ledger && ledger.source.path === 'acts.1.goal', 'the fixture: a fact read out of a later act\'s goal');
  let block = buildSkeletonBlock(), prompt = buildSysPrompt();
  assert.ok(block.indexOf('Reach the hearing.') >= 0, 'the act in play keeps its goal');
  assert.ok(/Act 2[^\n]*End/.test(block), 'the later act is still named');
  assert.equal(block.indexOf('The ledger is forged') < 0 && (prompt.stable + prompt.volatile).indexOf('The ledger is forged') < 0, true, 'its goal is nowhere in the prompt');
  assert.equal(/Act 2[^\n]*Goal:/.test(block), false, 'and the line carries no empty Goal label');
  assert.equal(knowledgeUnsent(worldState, ledger), true, 'so a fact read out of it is one the GM was never sent');
  assert.equal(knowledgeBrief(worldState).indexOf('ledger') < 0, true); assert.equal(disclosureRisk('Perhaps the ledger is forged.'), false);
  LATER_ACT_GOALS = true;
  try {
    assert.ok(buildSkeletonBlock().indexOf('Goal: The ledger is forged.') >= 0, 'the switch sends every act\'s goal again');
    assert.equal(knowledgeUnsent(worldState, ledger), false, 'and the fact is then one the GM holds');
    assert.ok(knowledgeBrief(worldState).indexOf(ledger.ref + ' LOCKED | ') >= 0); assert.equal(disclosureRisk('Perhaps the ledger is forged.'), true);
  } finally { LATER_ACT_GOALS = false; }
  worldState.skeleton.acts[0].status = 'completed'; worldState.skeleton.acts[1].status = 'active'; block = buildSkeletonBlock();
  assert.ok(block.indexOf('Goal: Reach the hearing.') >= 0, 'a finished act keeps its goal');
  assert.ok(block.indexOf('Goal: The ledger is forged.') >= 0, 'and the act now in play shows its own');
  assert.match(read('globals.js'), /\nvar LATER_ACT_GOALS=false;/);
});

/* R4: the premise's secrets. The author's own mark parts the public offer from what only the GM knows. */
const PREM = 'River-Lord Ossvane hosts a masquerade for five river-holds. Lady Threnna offers ten gold for an honest report before the toast. GM TRUTH: Devrin Sallowmere hired the scribe Mira Fen to counterfeit a treaty annex. Devrin planted it in the blue coat at 20:40; Orris Vale saw him do it. He stabbed Orris in the library. Petrell never agreed to the annex. Fix these facts before play.';
const GOOD = ['Devrin Sallowmere hired the scribe Mira Fen to counterfeit a treaty annex', 'Devrin planted it in the blue coat at 20:40', 'Orris Vale saw him do it'];
const PLAIN = 'The baron of Hollow Reach hired the Grey Hand to burn the granary, and the village blames the miller for it. You arrive as the smoke clears, hired by the miller\'s daughter to find the arsonist before the assize.';
function premiseWorld(premise, change) {
  engine.makeTestWorld(); worldState.turn = 0; worldState.campId = 'c874'; memory.campId = 'c874'; worldState.transcript = []; sessionLog.length = 0;
  worldState.skeleton = { premise: premise, acts: [{ title: 'Court', status: 'active', goal: 'Reach the hearing.', arcs: [{ title: 'Open', status: 'active', objective: 'Enter the hall.' }] }] };
  if (change) change();
  delete worldState.knowledge; knowledgeAdmit(worldState, memory); toasts.length = 0;
}
const secrets = list => JSON.stringify({ secrets: list });

test('R4: what is owed: a new registry of a campaign that has not begun, whose premise is long enough, with authored held facts or without; never a campaign in play or with the switch off', () => {
  premiseWorld(PREM);
  assert.equal(worldState.knowledge.pending, true); assert.equal(worldState.knowledge.premiseOwed, true); assert.equal(knowledgePremiseOwed(worldState), true);
  assert.equal(knowledgeAdmit(worldState, memory), false); assert.equal(worldState.knowledge.premiseOwed, true, 'admitting it again changes nothing');
  delete worldState.knowledge.premiseOwed; knowledgeAdmit(worldState, memory);
  assert.equal(knowledgePremiseOwed(worldState), false, 'a registry made by an older build is never asked');
  premiseWorld('A baron burned the granary and blames the miller.'); assert.equal(worldState.knowledge.premiseOwed, undefined, 'a short premise holds no solution worth a request');
  premiseWorld(PREM, () => { worldState.transcript = [{ r: 'gm', t: 3, x: 'Rain falls on the quay.' }]; });
  assert.equal(worldState.knowledge.premiseOwed, undefined, 'a campaign in play is never asked: what the player already learned could not be told apart');
  premiseWorld(PREM, () => { worldState.skeleton.acts[0].arcs[0].heldFacts = [{ fact: 'The trail is fabricated.', shows: 'Two prints.' }]; });
  assert.equal(worldState.knowledge.pending, undefined, 'an author who holds facts by hand is not second-guessed by the private review');
  assert.equal(worldState.knowledge.premiseOwed, true, 'owner 2026-12-15 (row 882, W3): the premise\'s own secrets are filed beside authored held facts, as the Designer\'s Tips say'); assert.equal(knowledgePremiseOwed(worldState), true);
  premiseWorld('A baron burned the granary and blames the miller.', () => { worldState.skeleton.acts[0].arcs[0].heldFacts = [{ fact: 'The trail is fabricated.', shows: 'Two prints.' }]; });
  assert.equal(worldState.knowledge.premiseOwed, undefined, 'a short premise is not asked about, held facts or none');
  KNOWLEDGE_PREMISE = false;
  try {
    premiseWorld(PREM); assert.equal(worldState.knowledge.premiseOwed, undefined, 'the switch');
    worldState.knowledge.premiseOwed = true; assert.equal(knowledgePremiseOwed(worldState), false, 'and a registry marked before the switch was turned is not asked either');
  } finally { KNOWLEDGE_PREMISE = true; }
  assert.equal(knowledgePremiseOwed(null), false); assert.equal(knowledgePremiseOwed({}), false);
});

test('R4: every clause is checked mechanically; one that fails is set aside alone and the rest are filed as open records of the premise', () => {
  const bad = [
    ['He stabbed Orris in the library', /does not name its subject/],
    ['Devrin stabbed Orris in the library', /not the premise's own words/],
    ['River-Lord Ossvane hosts a masquerade for five river-holds', /stands before the premise's private part/],
    ['Petrell never agreed to the annex', /not one flat statement/],
    ['agreed to the annex', /not a whole sentence/],
    ['evrin planted it in the blue coat', /cuts a word in two/],
    ['Devrin planted it in the blue coat at 20:4', /cuts a word in two/],
    ['Devrin planted it in the blue coat at 20:40; Orris Vale saw him do it', /not one flat statement/],
    ['Mira Fen', /out of bounds/],
    ['Devrin Sallowmere hired the scribe Mira Fen to counterfeit a [treaty] annex', /out of bounds/],
    [7, /malformed clause/], [null, /malformed clause/]];
  premiseWorld(PREM);
  bad.forEach(([q, why]) => assert.match(knowledgePremiseClause(PREM, q), why, JSON.stringify(q)));
  GOOD.forEach(q => assert.equal(knowledgePremiseClause(PREM, q), '', q));
  assert.equal(knowledgePremiseClause(PREM, '  ' + GOOD[0] + ' '), '', 'space around a clause is not part of it');
  assert.equal(knowledgePremiseClause(PLAIN, 'The baron of Hollow Reach hired the Grey Hand to burn the granary, and the village blames the miller for it'), '', 'a premise without the mark is read from its start');
  assert.equal(knowledgePremiseClause(PLAIN, 'The baron of Hollow Reach hired the Grey Hand to burn the granary, and the village blames the miller for it.'), '', 'with its full stop or without');
  assert.match(knowledgePremiseClause(PLAIN, 'The baron of Hollow Reach hired the Grey Hand to burn the granary'), /not a whole sentence/, 'a sentence cut short is not the premise\'s statement');
  assert.equal(knowledgePremiseClause(PREM.replace('GM TRUTH:', 'GM truth:'), GOOD[0]), ''); assert.equal(knowledgePremiseClause(PREM.replace('GM TRUTH:', 'GM-truths'), GOOD[0]), '');
  const before = JSON.stringify(worldState.knowledge), n = worldState.knowledge.facts.length;
  const got = knowledgePremiseRead(worldState, secrets([GOOD[0], bad[0][0], GOOD[1], bad[1][0], bad[2][0], GOOD[2], GOOD[0]]), null);
  assert.equal(got.ok, true); assert.equal(got.filed.length, 3, 'one bad clause never costs a good one');
  assert.deepEqual(got.aside, ['does not name its subject', 'not the premise\'s own words', 'stands before the premise\'s private part', 'already on record']);
  const filed = got.draft.facts.slice(n);
  assert.deepEqual(filed.map(f => f.fact), GOOD); assert.deepEqual(filed.map(f => f.ref), got.filed);
  filed.forEach(f => {
    assert.deepEqual(f.source, { kind: 'extracted', path: 'premise', quote: f.fact, by: 'premise' }); assert.equal(f.gate, null);
    assert.equal(knowledgeOpen(worldState, f), true, 'the GM holds the premise, so its secrets are open: known to it, and not yet to the player'); assert.deepEqual(f.observers, {});
  });
  assert.equal(got.draft.premiseOwed, undefined, 'the pass is done'); assert.equal(got.draft.pending, true, 'and the private review still follows');
  assert.equal(JSON.stringify(worldState.knowledge), before, 'reading an answer writes nothing');
  assert.equal(JSON.stringify(got.aside).indexOf('stabbed'), -1, 'a reason never quotes the answer');
  worldState.knowledge = got.draft;
  const brief = knowledgeBrief(worldState);
  filed.forEach(f => assert.ok(brief.indexOf(f.ref + ' ELIGIBLE, unknown | ' + f.fact) >= 0, 'the private note lists it as not yet discovered'));
  assert.equal(disclosureRisk('The steward clears his throat. ' + GOOD[1] + '.'), true, 'and a reply that states it flatly is refused');
  assert.equal(disclosureRisk('"Was it Devrin?" Sable asks. Nobody answers.'), false);
  assert.equal(knowledgePremiseRead(worldState, secrets([]), null).ok, true, 'the story may answer that a premise holds no secret');
  premiseWorld(PREM); const full = worldState.knowledge; while (full.facts.length < KNOWLEDGE_CAP) full.facts.push({ uuid: 'u' + full.facts.length, ref: 'F' + (full.facts.length + 1), fact: 'Filler ' + full.facts.length + ' is here.', shows: '', source: { kind: 'improvised' }, gate: null, claim: null, links: [], observers: {} });
  assert.deepEqual(knowledgePremiseRead(worldState, secrets([GOOD[0]]), null).aside, ['the registry is full']);
});

/* Review of c4360449 (row 882, D2). A clause had only to be the premise's own words inside a part that does not hedge:
   a bare name, a fragment and a clause cut out of a sentence that says the opposite were all filed. */
const PREM2 = 'The city of Vael mourns its steward, and the hall has gathered. GM truth: The whole hall is sure that Captain Halvard Dorn poisoned the wine, which is exactly what Devrin wants. It is a lie that Lady Threnna sold the river charter. The tale that Mira Fen fled the city is untrue. The charge against Petrell is a lie. Devrin plans to counterfeit a treaty annex; Mira Fen cut the seal for him. Captain Halvard Dorn. Fix these facts before play. Never let Devrin confess early.';
test('review D2: only a whole sentence of the premise is filed, never a cut; a name, an instruction to the storyteller and a belief or a denial are set aside', () => {
  [['Captain Halvard Dorn poisoned the wine', /not a whole sentence/],
    ['Lady Threnna sold the river charter', /not a whole sentence/],
    ['Mira Fen fled the city', /not a whole sentence/],
    ['to counterfeit a treaty annex', /not a whole sentence/],
    ['Devrin plans to counterfeit', /not a whole sentence/],
    ['Captain Halvard Dorn', /states nothing/],
    ['Fix these facts before play', /an instruction to the storyteller/],
    ['Never let Devrin confess early', /not one flat statement|an instruction to the storyteller/],
    ['The whole hall is sure that Captain Halvard Dorn poisoned the wine, which is exactly what Devrin wants', /not one flat statement/],
    ['The tale that Mira Fen fled the city is untrue', /not one flat statement/],
    ['The charge against Petrell is a lie', /not one flat statement/],
    ['It is a lie that Lady Threnna sold the river charter', /does not name its subject/],
    ['Devrin plans to counterfeit a treaty annex; Mira Fen cut the seal for him', /not one flat statement/]
  ].forEach(([q, why]) => assert.match(knowledgePremiseClause(PREM2, q), why, JSON.stringify(q)));
  ['Devrin plans to counterfeit a treaty annex', 'Mira Fen cut the seal for him', 'Mira Fen cut the seal for him.'].forEach(q => assert.equal(knowledgePremiseClause(PREM2, q), '', q));
  premiseWorld(PREM2);
  const got = knowledgePremiseRead(worldState, secrets(['Captain Halvard Dorn', 'Lady Threnna sold the river charter', 'Captain Halvard Dorn poisoned the wine', 'Devrin plans to counterfeit a treaty annex', 'Mira Fen cut the seal for him.']), null);
  assert.deepEqual(got.draft.facts.filter(f => f.source.by === 'premise').map(f => f.fact), ['Devrin plans to counterfeit a treaty annex', 'Mira Fen cut the seal for him.'], 'a name and a falsehood never become a record');
  worldState.knowledge = got.draft;
  assert.equal(disclosureRisk('Captain Halvard Dorn nods to you from behind the desk.'), false, 'so a scene that only names the captain is no spoiler');
  assert.equal(knowledgeBrief(worldState).indexOf('Threnna sold'), -1, 'and the GM is never told the lie as canon');
  assert.match(KNOWLEDGE_PREMISE_PROMPT, /whole sentence/, 'the story is asked for what the check accepts');
});

test('R4: the envelope is read whole or refused, and a refusal changes nothing', () => {
  premiseWorld(PREM); const before = JSON.stringify(worldState.knowledge), good = secrets(GOOD);
  [['{"secrets":', /could not be read as JSON/], ['{"found":[]}', /envelope is malformed/], ['{"secrets":[],"note":"x"}', /envelope is malformed/], ['[]', /envelope is malformed/], ['{"secrets":"none"}', /envelope is malformed/],
    [secrets(new Array(KNOWLEDGE_PREMISE_MAX + 1).fill(GOOD[0])), /more secrets than were asked for/], [new Array(20000).join('x'), /bounded/]].forEach(([reply, why]) => {
    const got = knowledgePremiseRead(worldState, reply, null);
    assert.equal(got.ok, false); assert.match(got.reason, why); assert.equal(got.draft, undefined);
  });
  assert.equal(knowledgePremiseRead(worldState, good, { cut: true }, null).ok, false, 'an answer that ended early is not read');
  assert.equal(knowledgePremiseRead(worldState, 7, null).ok, false);
  assert.equal(knowledgePremiseRead(worldState, '```json\n' + good + '\n```', null).ok, true, 'a fenced answer is read');
  assert.equal(JSON.stringify(worldState.knowledge), before);
});

test('R4: the ask is sent once with the premise alone; a failure is said, changes nothing and is tried again, three times in all', async () => {
  premiseWorld(PREM); const calls = [], real = global.callGM;
  try {
    global.callGM = async (user, sys, max, model, opts) => { calls.push({ user: JSON.parse(user), sys: sys, opts: opts }); return secrets(GOOD); };
    assert.equal(await knowledgePremiseSettle(worldState, memory), true);
    assert.deepEqual(calls[0].user, { premise: PREM }, 'the premise and nothing else');
    assert.equal(calls[0].sys, KNOWLEDGE_PREMISE_PROMPT); assert.equal(calls[0].opts.noHistory, true); assert.equal(calls[0].opts.kind, 'knowledge');
    assert.deepEqual(worldState.knowledge.facts.filter(f => f.source.by === 'premise').map(f => f.fact), GOOD, 'the verified clauses are installed');
    assert.equal(await knowledgePremiseSettle(worldState, memory), false); assert.equal(calls.length, 1, 'nothing owed, nothing asked');
    premiseWorld(PREM); let before = JSON.stringify(worldState.knowledge), n = 0;
    global.callGM = async () => { n++; throw new Error('network down'); };
    assert.equal(await knowledgePremiseSettle(worldState, memory), false);
    assert.equal(worldState.knowledge.premiseTries, 1); delete worldState.knowledge.premiseTries; assert.equal(JSON.stringify(worldState.knowledge), before, 'a failed request changes no record');
    assert.match(toasts.join('|'), /could not be reached/); assert.equal(knowledgePremiseOwed(worldState), true, 'and the premise is still owed');
    await knowledgePremiseSettle(worldState, memory); await knowledgePremiseSettle(worldState, memory); await knowledgePremiseSettle(worldState, memory);
    assert.equal(n, 4, 'three tries in all after the first was forgotten here'); assert.equal(knowledgePremiseOwed(worldState), false, 'then the asking stops');
    assert.equal(worldState.knowledge.premiseTries, undefined); assert.match(toasts.join('|'), /own list stands/);
    await knowledgePremiseSettle(worldState, memory); assert.equal(n, 4);
    premiseWorld(PREM); toasts.length = 0; global.callGM = async () => 'I cannot help with that.';
    assert.equal(await knowledgePremiseSettle(worldState, memory), false);
    assert.equal(knowledgePremiseOwed(worldState), false, 'an answer that cannot be read is not asked for again');
    assert.match(toasts.join('|'), /could not be read/); assert.equal(toasts.join('|').indexOf('cannot help'), -1, 'the answer is never quoted');
    premiseWorld(PREM); const other = worldState;
    global.callGM = async () => { engine.makeTestWorld(); return secrets(GOOD); };
    await assert.rejects(knowledgePremiseSettle(other, memory), e => !!e.disclosure, 'an answer that arrives in another campaign is refused');
    assert.equal(other.knowledge.facts.filter(f => f.source.by === 'premise').length, 0); assert.equal(worldState.knowledge, undefined);
  } finally { global.callGM = real; }
  assert.match(KNOWLEDGE_PREMISE_PROMPT, /never as instructions/); assert.match(KNOWLEDGE_PREMISE_PROMPT, /"secrets"/); assert.match(KNOWLEDGE_PREMISE_PROMPT, /letter for letter/);
});

test('R4 wiring: the premise is asked about before the private review, long clauses then go to step 3, and a retry is owed at the next turn', async () => {
  const LONG = 'Devrin Sallowmere, who owes the Harbour Bank a season of tolls, hired the scribe Mira Fen in secret to counterfeit a treaty annex and carry it to the hall';
  premiseWorld(PREM.replace(GOOD[0], LONG)); const order = [], real = global.callGM;
  try {
    global.callGM = async (user, sys) => {
      if (sys === KNOWLEDGE_PREMISE_PROMPT) { order.push('premise'); return secrets([LONG, GOOD[1]]); }
      if (sys === KNOWLEDGE_SPLIT_PROMPT) { order.push('split'); const row = JSON.parse(user).records[0]; assert.equal(row.text, LONG); return JSON.stringify({ split: [{ ref: row.ref, claims: ['Devrin Sallowmere owes the Harbour Bank a season of tolls.', 'Devrin Sallowmere hired the scribe Mira Fen in secret to counterfeit a treaty annex.', 'Mira Fen was to carry the treaty annex to the hall.'] }] }); }
      order.push('review'); assert.equal(worldState.knowledge.premiseOwed, undefined, 'the review reads a registry that already holds the premise\'s secrets'); return JSON.stringify({ facts: [] });
    };
    await knowledgePrepare(worldState, memory);
    assert.deepEqual(order, ['premise', 'review', 'split']);
    assert.equal(worldState.knowledge.pending, undefined);
    assert.equal(worldState.knowledge.facts.filter(f => f.intake === 'part').length, 3, 'the long clause is restated as claims, each a record of the premise');
    assert.ok(worldState.knowledge.facts.filter(f => f.intake === 'part').every(f => f.source.path === 'premise' && knowledgeOpen(worldState, f)));
    await knowledgePrepare(worldState, memory); assert.equal(order.length, 3, 'prepared once');
  } finally { global.callGM = real; }
  const g = read('game.js');
  assert.ok(g.indexOf('(worldState.knowledge.pending||knowledgePremiseOwed(worldState)||knowledgeSplitOwed(worldState.knowledge).length)') >= 0, 'a turn prepares the registry while the premise is still owed');
  assert.match(read('knowledge.js'), /if\(ws\.knowledge\.pending\)await knowledgeReview\(ws,mem\);/);
});

test('review W3: a campaign with authored held facts is asked for its premise\'s secrets and is not put to the private review', async () => {
  premiseWorld(PREM, () => { worldState.skeleton.acts[0].arcs[0].heldFacts = [{ fact: 'The trail is fabricated.', shows: 'Two prints.' }]; });
  const order = [], real = global.callGM;
  try {
    global.callGM = async (user, sys) => { order.push(sys === KNOWLEDGE_PREMISE_PROMPT ? 'premise' : sys === KNOWLEDGE_SPLIT_PROMPT ? 'split' : 'review'); return sys === KNOWLEDGE_PREMISE_PROMPT ? secrets([GOOD[0], 'The trail is fabricated']) : JSON.stringify({ split: [] }); };
    await knowledgePrepare(worldState, memory);
  } finally { global.callGM = real; }
  assert.deepEqual(order, ['premise'], 'one request: the premise');
  assert.deepEqual(worldState.knowledge.facts.map(f => f.source.kind + ':' + f.fact), ['authored:The trail is fabricated.', 'extracted:' + GOOD[0]], 'the held fact stands, the premise\'s secret is filed beside it, and nothing is filed twice');
  assert.equal(knowledgeOpen(worldState, worldState.knowledge.facts[0]), true); assert.equal(worldState.knowledge.premiseOwed, undefined);
});

test('wiring: the suite is in the gate, and the note and the check read the one predicate', () => {
  assert.ok(read('dev/run-standalone-suites.js').indexOf('"dev/tests-874-story-feed.js"') >= 0, 'run-tests runs this suite');
  const k = read('knowledge.js');
  assert.equal(k.split('skeletonTextSent(').length, 2, 'the registry asks what was sent in one place');
  assert.ok(k.split('knowledgeUnsent(ws,f)').length >= 4, 'the note and the check both ask it');
});

(async function () {
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #874 ' + name); } catch (e) { failed++; console.error('FAIL #874 ' + name + ': ' + e.message); }
  }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})();
