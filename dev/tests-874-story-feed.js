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
