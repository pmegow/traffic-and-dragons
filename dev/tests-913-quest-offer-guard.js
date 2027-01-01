// dev/tests-913-quest-offer-guard.js — #913: upstream [QUEST:|offered] leak guards.
//   1. Pending act/arc titles (Turn 53 screenshot class: "A Story Reframed" = Act II Arc 1)
//      are held by prepareStoryProgress() so the scene plays once without filing a blueprint
//      chapter/arc title into worldState.questLog (and reviewProgress() fails closed as backstop).
//   2. [QUEST:...|offered|...] naming a zero-presence unintroduced roster NPC who does NOT
//      appear in this turn's clean prose is held quietly (and never echoes the NPC's name in
//      held receipts); offers naming introduced NPCs or NPCs introduced in this turn's prose pass,
//      and common-noun prose ("willow boughs") never false-positives on an NPC named Willow.
//   3. buildArcStagingNudge() and buildQuestBlock() explicitly forbid silent-bookkeeping
//      [QUEST:|offered] tags and copying blueprint act/arc titles.
//   node dev/tests-913-quest-offer-guard.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict');
const quiet = function () {};
const log = console.log, err = console.error;
console.log = quiet; console.warn = quiet; console.info = quiet;
const engine = require('./load-engine.js');
engine.loadEngine();
console.log = log;

const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

function setupSilenceTurn53() {
  engine.makeTestWorld({ kind: 'adventure' });
  worldState.turn = 53;
  worldState.world = { location: 'The Long Bloom', sublocation: null, time: 'midday', weather: 'cold mist' };
  worldState.questLog = [];
  memory.quests = keyedDict();
  worldState.transcript = [
    { t: 52, r: 'gm', x: 'You wade east across sunken granite flags beside Sable.' }
  ];
  worldState.skeleton = {
    premise: 'A silent marsh hides an old bargain.',
    acts: [
      {
        title: 'Act I: Into the Reeds', status: 'active',
        arcs: [
          { title: 'Crossing the Long Bloom', status: 'active', objective: 'Find a boat across the mire.' },
          { title: 'The Sunken Weir', status: 'pending', objective: 'Investigate the flooded locks.' }
        ]
      },
      {
        title: 'Act II: The Court of Reeds', status: 'pending',
        arcs: [
          { title: 'A Story Reframed', status: 'pending', objective: 'Hear King Stillwater at the Fen Court.' }
        ]
      }
    ]
  };
  worldState.npcs = [
    { name: 'Sable', partyMember: true, status: 'alert', rel: 'ally', met: 1, introduced: 1 },
    { name: 'Boatman Merek', partyMember: false, status: 'calm', rel: 'neutral', met: 53, introduced: 53 },
    { name: 'Princess Willow', partyMember: false, status: '', rel: 'neutral', met: 0 },
    { name: 'King Stillwater', partyMember: false, status: '', rel: 'neutral', met: 0 },
    { name: 'Willow', partyMember: false, status: '', rel: 'neutral', met: 0 }
  ];
  memory.npcs = {
    'Sable': { attitude: 'loyal', knowledge: [], events: [], lastSeenAt: 'The Long Bloom' },
    'Boatman Merek': { attitude: 'guarded', knowledge: [], events: [], lastSeenAt: 'The Long Bloom', firstEncounter: 'A boatman at the landing.' },
    'Princess Willow': { attitude: '', knowledge: [], events: [] },
    'King Stillwater': { attitude: '', knowledge: [], events: [] },
    'Willow': { attitude: '', knowledge: [], events: [] }
  };
}

test('holds [QUEST:] opening a pending later-act arc title ("A Story Reframed"), keeps scene prose, and strips accompanying QUEST_STEP', () => {
  setupSilenceTurn53();
  const raw = 'At the willow-bough landing, a boatman in reed-woven mantle rests a hand on his pole. [TIME_ADVANCE:10m] [QUEST:A Story Reframed|offered|Hear the truth at the court.] [QUEST_STEP:A Story Reframed|Reach the hall|false]';
  const p = prepareStoryProgress(raw, 'We wade east toward the landing.');
  assert.ok(p.held.length >= 1, 'pending Act II arc title must be held: ' + JSON.stringify(p));
  assert.equal(/\[QUEST:/i.test(p.text), false, 'held QUEST tag must be stripped: ' + p.text);
  assert.equal(/\[QUEST_STEP:/i.test(p.text), false, 'accompanying QUEST_STEP for held quest must also be stripped: ' + p.text);
  assert.ok(cleanTxt(p.text).indexOf('boatman in reed-woven mantle') >= 0, 'scene prose stays intact');
  assert.ok(p.text.indexOf('[TIME_ADVANCE:10m]') >= 0, 'unrelated tags stay intact');
  // reviewProgress fails closed on the raw (unsanitized) pending-arc opening, and passes on p.text
  assert.throws(() => reviewProgress(raw, 'We wade east.'), /pending act or arc/i, 'reviewProgress backstop must refuse raw pending-arc quest');
  assert.doesNotThrow(() => reviewProgress(p.text, 'We wade east.'), 'sanitized reply passes reviewProgress');
  applyMuts(p.text);
  assert.equal(worldState.questLog.length, 0, 'no premature quest filed in questLog');
});

test('holds pending same-act arc titles and pending act titles (with or without Act/Roman prefix), but allows active arc titles and already-logged quests', () => {
  setupSilenceTurn53();
  const pendingCases = [
    '[QUEST:The Sunken Weir|offered|Inspect the flooded locks.]',
    '[QUEST:The Sunken Weir|active|Inspect the flooded locks.]',
    '[QUEST:Act II: The Court of Reeds|offered|Enter the court.]',
    '[QUEST:The Court of Reeds|offered|Enter the court.]',
    '[QUEST:Act 2: The Court of Reeds|offered|Enter the court.]'
  ];
  for (const tag of pendingCases) {
    setupSilenceTurn53();
    const p = prepareStoryProgress('You watch the mist drift across the water. ' + tag, 'I look around.');
    assert.ok(p.held.length >= 1, 'must hold pending blueprint title: ' + tag);
    assert.equal(/\[QUEST:/i.test(p.text), false, 'tag must be stripped: ' + tag);
  }
  // Active arc title is allowed (legitimate active arc!)
  setupSilenceTurn53();
  const activeRaw = 'The boatman offers passage across the Long Bloom. [QUEST:Crossing the Long Bloom|offered|Secure passage across the mire.]';
  const pActive = prepareStoryProgress(activeRaw, 'I ask for passage.');
  assert.equal(pActive.held.length, 0, 'active arc title must NOT be held: ' + JSON.stringify(pActive));
  assert.ok(pActive.text.indexOf('[QUEST:Crossing the Long Bloom|offered|') >= 0);

  // Already-existing quest in worldState.questLog (e.g. legacy save) can still transition cleanly
  setupSilenceTurn53();
  worldState.questLog.push({ title: 'A Story Reframed', status: 'offered', desc: 'Legacy offer.', objectives: [], started: 40 });
  const existingRaw = 'You agree to hear them out. [QUEST:A Story Reframed|active]';
  const pExisting = prepareStoryProgress(existingRaw, 'I accept.');
  assert.equal(pExisting.held.length, 0, 'existing questLog entry must not be blocked from updating');
  assert.ok(pExisting.text.indexOf('[QUEST:A Story Reframed|active]') >= 0);
});

test('holds [QUEST:|offered] naming a zero-presence unintroduced NPC absent from prose, without leaking the NPC name in held receipts', () => {
  setupSilenceTurn53();
  // Unintroduced NPC in title, NOT mentioned in prose
  const rawTitle = 'The boatman polls steadily through the reeds. [QUEST:Find Princess Willow|offered|Search the eastern bog.]';
  const p1 = prepareStoryProgress(rawTitle, 'We board the skiff.');
  assert.ok(p1.held.length >= 1, 'offer naming unintroduced NPC absent from prose must be held');
  assert.equal(/\[QUEST:/i.test(p1.text), false, 'held QUEST tag must be stripped');
  assert.equal(p1.held.join(' ').indexOf('Princess Willow'), -1, 'held diagnostic must NOT leak unintroduced NPC name');

  // Unintroduced NPC in description, NOT mentioned in prose
  setupSilenceTurn53();
  const rawDesc = 'The boatman polls steadily through the reeds. [QUEST:An Audience on the Water|offered|Speak with King Stillwater about the treaty.] [QUEST_STEP:An Audience on the Water|Cross the marsh|false]';
  const p2 = prepareStoryProgress(rawDesc, 'We board the skiff.');
  assert.ok(p2.held.length >= 1, 'offer whose desc names unintroduced NPC absent from prose must be held');
  assert.equal(/\[QUEST:/i.test(p2.text), false);
  assert.equal(/\[QUEST_STEP:/i.test(p2.text), false);
  assert.equal(p2.held.join(' ').indexOf('King Stillwater'), -1, 'held diagnostic must NOT leak unintroduced NPC name');

  // Single-word capitalized unintroduced NPC ("Willow") in quest title when prose only mentions lowercase "willow boughs"
  setupSilenceTurn53();
  const rawSingle = 'A low landing of woven willow boughs rises from the mire. [QUEST:Find Willow|offered|Locate Willow in the reeds.]';
  const p3 = prepareStoryProgress(rawSingle, 'I look at the landing.');
  assert.ok(p3.held.length >= 1, 'capitalized single-word unintroduced NPC absent as a name in prose must be held');
  assert.equal(/\[QUEST:/i.test(p3.text), false);
});

test('allows legitimate [QUEST:|offered] when the NPC is introduced, in prose this turn, or when lowercase common noun matches an NPC name', () => {
  // 1. Unintroduced NPC explicitly named in THIS turn's prose (story just introduced them on screen!)
  setupSilenceTurn53();
  const inProse = 'The boatman lowers his voice. "Princess Willow was taken east before the frost," he says. "Will you help find her?" [QUEST:Find Princess Willow|offered|Help the boatman locate Princess Willow.]';
  const p1 = prepareStoryProgress(inProse, 'I ask what troubles him.');
  assert.equal(p1.held.length, 0, 'NPC introduced in this turn prose must be allowed: ' + JSON.stringify(p1));
  assert.ok(p1.text.indexOf('[QUEST:Find Princess Willow|offered|') >= 0);

  // 2. Already-introduced NPC (met > 0 / introduced) allowed even if not re-named in prose
  setupSilenceTurn53();
  const metNpc = 'He points east across the reeds. [QUEST:Escort Boatman Merek|offered|Guard Boatman Merek across the channel.]';
  const p2 = prepareStoryProgress(metNpc, 'I nod.');
  assert.equal(p2.held.length, 0, 'introduced NPC must be allowed: ' + JSON.stringify(p2));
  assert.ok(p2.text.indexOf('[QUEST:Escort Boatman Merek|offered|') >= 0);

  // 3. Common lowercase noun ("willow") in quest text must NOT false-positive on single-word NPC named "Willow" (even when prose doesn't say "willow")
  setupSilenceTurn53();
  const commonNoun = 'The boatman asks you to repair the sagging jetty before dark. [QUEST:Mend the willow landing|offered|Bind the loose willow boughs along the jetty.]';
  const p3 = prepareStoryProgress(commonNoun, 'I offer to help.');
  assert.equal(p3.held.length, 0, 'lowercase "willow" common noun must NOT false-positive on NPC "Willow": ' + JSON.stringify(p3));
  assert.ok(p3.text.indexOf('[QUEST:Mend the willow landing|offered|') >= 0);

  // 4. Transcript-introduced NPC (mentioned earlier in play, even without met/introduced flag) allowed
  setupSilenceTurn53();
  worldState.transcript.push({ t: 48, r: 'gm', x: 'An old signboard mentions King Stillwater.' });
  const trNpc = 'The boatman beckons east. [QUEST:Seek King Stillwater|offered|Travel to King Stillwater.]';
  const p4 = prepareStoryProgress(trNpc, 'I ask where the road leads.');
  assert.equal(p4.held.length, 0, 'transcript-known NPC must be allowed: ' + JSON.stringify(p4));
});

test('buildArcStagingNudge and buildQuestBlock forbid preemptive [QUEST:|offered] bookkeeping and copying blueprint act/arc titles', () => {
  setupSilenceTurn53();
  worldState.arcStaged = null;
  worldState.combat = null;
  const nudge = buildArcStagingNudge();
  assert.ok(nudge.indexOf('Crossing the Long Bloom') >= 0, 'nudge names active arc');
  assert.ok(/in THIS scene's prose/i.test(nudge), 'nudge requires an actual in-scene offer/hook in prose: ' + nudge);
  assert.ok(/NEVER file \[QUEST:\|offered\] preemptively|never .*bookkeeping/i.test(nudge), 'nudge forbids preemptive bookkeeping: ' + nudge);
  assert.ok(/NEVER copy a blueprint act or arc title/i.test(nudge), 'nudge forbids copying blueprint act/arc titles: ' + nudge);

  const qb = buildQuestBlock();
  assert.ok(/Active crises ARE quests/i.test(qb), 'keeps crisis anchor');
  assert.ok(/only emit \|offered when/i.test(qb) && /in this scene's prose/i.test(qb), 'quest block gates |offered on an actual in-scene offer: ' + qb);
  assert.ok(/never .*blueprint act\/arc title|never .*blueprint act or arc title/i.test(qb), 'quest block forbids copying blueprint act/arc titles: ' + qb);
});

(async function () {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; log('PASS #913 ' + name); }
    catch (e) { failed++; err('FAIL #913 ' + name + ': ' + e.message); }
  }
  log('#913 quest offer guard: ' + count + ' passed, ' + failed + ' failed');
  if (only && !count && !failed) { err('matched 0 tests'); process.exit(2); }
  process.exit(failed ? 1 : 0);
})();
