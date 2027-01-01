// dev/tests-912-player-suggestions.js — #912 (owner ruling 2027-01-01):
//   1. Player-Eyes-Only suggestion generator (suggestions.js): strictly firewalled from every GM-only store
//      (skeleton, premise GM truth, acts/arcs/dnaHint/heldFacts, unconfirmed knowledge, hidden module map,
//      blueprint node descriptions, unmet NPCs & secrets, ungiven NPC names, unidentified item powers,
//      disguised foe true names, offered quests, engine notes, raw tags).
//   2. Per-provider fastModelFor() (3B): gemini -> gemini-3.8-flash, openai -> gpt-5.6-luna, anthropic -> null (never Haiku).
//   3. In-band [SUGGEST:] retired (suggestInband defaults false); Anthropic never writes a wasted volatile breakpoint.
//   4. Button 4 (engineFourthAction): accept rung retired (no more "Accept the offer: A Story Reframed."),
//      buy rung gated off in combat, Button 4 masked & disclosure-checked.
//   node dev/tests-912-player-suggestions.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const quiet = function () {};
const log = console.log, err = console.error;
console.log = quiet; console.warn = quiet; console.info = quiet;
const engine = require('./load-engine.js');
engine.loadEngine();
console.log = log;

const ROOT = path.join(__dirname, '..');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

function stubEl() {
  return {
    className: '', textContent: '', innerHTML: '', disabled: false, style: {}, parentNode: null, children: [], attrs: {},
    appendChild: function (c) { c.parentNode = this; this.children.push(c); return c; },
    removeChild: function (c) { c.parentNode = null; var i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); },
    setAttribute: function (k, v) { this.attrs[k] = String(v); },
    getAttribute: function (k) { return this.attrs[k]; },
    removeAttribute: function (k) { delete this.attrs[k]; },
    insertAdjacentHTML: function () {}
  };
}
global.document = { createElement: function () { return stubEl(); } };
global.showToast = quiet;
global.saveAll = quiet;
global.syncUI = quiet;
global.reportError = quiet;

// Every canary string below sits ONLY in a GM-private store and MUST NEVER reach buildPlayerSuggestionRequest().
const CANARIES = [
  'CANARY_GM_TRUTH_CULPRIT',
  'CANARY_ACT1_TURNING_POINT',
  'CANARY_ACT2_GOAL_SECRET',
  'CANARY_ACTIVE_ARC_DNAHINT_SEALED_MINE',
  'CANARY_UPCOMING_ARC_TITLE_STORY_REFRAMED',
  'CANARY_UPCOMING_ARC_OBJECTIVE',
  'CANARY_HELD_FACT_FORGERY',
  'CANARY_HELD_FACT_SHOWS',
  'CANARY_UNCONFIRMED_KNOWLEDGE_SECRET',
  'CANARY_LOCKED_KNOWLEDGE_SECRET',
  'CANARY_UNMET_NPC_GRIST',
  'CANARY_NPC_SECRET_BETRAYAL',
  'CANARY_NPC_AUTH_NOTES_HIDDEN',
  'Valcor Reedcloak',
  'CANARY_STANCE_SECRET_HOSTILE',
  'CANARY_NODE_BLUEPRINT_DESC_WILLOW',
  'CANARY_OFFERED_QUEST_TITLE',
  'CANARY_OFFERED_QUEST_DESC',
  'CANARY_ENGINE_NOTE_STAGE_ARC',
  'CANARY_RAW_TAG_SECRET',
  'CANARY_UNIDENTIFIED_POWER_TELEPORT',
  'CANARY_ITEM_PRIVATE_NOTES',
  'CANARY_DISGUISED_FOE_TRUE_NAME',
  'CANARY_SPLIT_COMPANION_KARA',
  'CANARY_MODULE_HIDDEN_VAULT'
];

function setupRichLeakWorld() {
  engine.makeTestWorld({ kind: 'adventure' });
  worldState.turn = 53;
  worldState.nameGate = true;
  worldState.world = { location: 'The Long Bloom', sublocation: null, time: 'midday', weather: 'cold mist' };
  worldState.character.name = 'Steeg';
  worldState.character.cls = 'Warrior';
  worldState.character.level = 5;
  worldState.character.hp = 38;
  worldState.character.maxHp = 44;
  worldState.character.coin = 2500;
  worldState.character.conditions = [{ name: 'Hidden', duration: 'until seen' }];
  worldState.character.spells = [{ nm: 'Message', used: false }, { nm: 'Invisibility', used: true }];
  worldState.character.abilities = [{ nm: 'Shield Wall', ds: 'Brace your shield.' }];
  worldState.character.inventory = [
    { name: 'Iron Greatsword', qty: 1, equipped: true },
    { name: 'Plain Silver Ring', qty: 1, equipped: false, instance: { uuid: 'u1', ref: 'I1', kind: 'item', owner: 'Steeg', identified: false, customNotes: 'CANARY_ITEM_PRIVATE_NOTES' } },
    { name: 'Healing Potion', qty: 2, equipped: false }
  ];
  worldState.itemBible = {
    'plain silver ring': { category: 'jewelry', description: 'A dull silver band.', effect: 'CANARY_UNIDENTIFIED_POWER_TELEPORT', magical: true, uses: 'unidentified' },
    'marsh tonic': { category: 'consumable', description: 'Amber glass vial.', effect: 'Restores 2d4+2 HP and clears chill.', magical: true, uses: 'single use' }
  };

  // Skeleton packed with GM-only secrets
  worldState.skeleton = {
    premise: 'Public premise. GM truth: CANARY_GM_TRUTH_CULPRIT.',
    acts: [
      {
        title: 'Act One', goal: 'Cross the mire.', turningPoint: 'CANARY_ACT1_TURNING_POINT', status: 'active',
        arcs: [
          { title: 'Into the Swamp', objective: 'Cross the bog.', dnaHint: 'CANARY_ACTIVE_ARC_DNAHINT_SEALED_MINE', status: 'active', heldFacts: [] },
          { title: 'CANARY_UPCOMING_ARC_TITLE_STORY_REFRAMED', objective: 'CANARY_UPCOMING_ARC_OBJECTIVE', status: 'pending', heldFacts: [{ fact: 'CANARY_HELD_FACT_FORGERY', shows: 'CANARY_HELD_FACT_SHOWS' }] }
        ]
      },
      {
        title: 'Act Two', goal: 'CANARY_ACT2_GOAL_SECRET', turningPoint: 'Late twist.', status: 'pending',
        arcs: [{ title: 'A Story Reframed', objective: 'Hear King Stillwater.', status: 'pending' }]
      }
    ]
  };

  // Knowledge registry: 1 hero-confirmed (allowed), 1 open-unconfirmed with empty observers (forbidden), 1 hero-unknown observer (forbidden), 1 locked (forbidden)
  worldState.knowledge = {
    version: 1,
    facts: [
      { uuid: 'k1', ref: 'F1', fact: 'The marsh birds have gone silent.', shows: '', source: { kind: 'witnessed', turn: 10 }, gate: null, links: [], observers: { hero: { state: 'confirmed', turn: 10, quote: 'No birds sing.' } } },
      { uuid: 'k2', ref: 'F2', fact: 'CANARY_UNCONFIRMED_KNOWLEDGE_SECRET', shows: '', source: { kind: 'extracted', path: 'premise' }, gate: null, links: [], observers: { hero: { state: 'unknown' } } },
      { uuid: 'k3', ref: 'F3', fact: 'CANARY_LOCKED_KNOWLEDGE_SECRET', shows: '', source: { kind: 'authored', path: 'acts.0.arcs.1.heldFacts.0' }, gate: { act: 0, arc: 1 }, links: [], observers: {} }
    ]
  };

  // NPCs: present companion, split companion, present unnamed NPC, unmet blueprint NPC
  worldState.npcs = [
    {
      name: 'Sable', partyMember: true, status: 'alert', rel: 'ally', met: 1, nameGiven: 1,
      charSheet: {
        name: 'Sable', cls: 'Cleric', level: 5, hp: 30, maxHp: 30, conditions: [],
        spells: [{ nm: 'Sacred Flame', used: false }, { nm: 'Bless', used: true }],
        abilities: [{ nm: 'Turn Undead', ds: 'Repel undead.' }],
        inventory: [{ name: 'Ash Spear', qty: 1, equipped: true }]
      }
    },
    {
      name: 'CANARY_SPLIT_COMPANION_KARA', partyMember: true, status: 'resting', rel: 'ally', met: 1, nameGiven: 1,
      charSheet: { name: 'CANARY_SPLIT_COMPANION_KARA', cls: 'Rogue', level: 5, hp: 28, maxHp: 28, splitLoc: { location: 'Distant Town', sublocation: null }, spells: [], abilities: [], inventory: [] }
    },
    {
      name: 'Valcor Reedcloak', partyMember: false, status: 'watching', rel: 'CANARY_STANCE_SECRET_HOSTILE', met: 53,
      seenAs: 'Stillwaters boatman in reed mantle'
    },
    {
      name: 'CANARY_UNMET_NPC_GRIST', partyMember: false, status: '', rel: 'hostile', met: 0
    }
  ];
  memory.npcs = {
    'Sable': { attitude: 'trusting', knowledge: [], events: [] },
    'Valcor Reedcloak': {
      attitude: 'guarded', lastSeenAt: 'The Long Bloom',
      knowledge: ['CANARY_NPC_AUTH_NOTES_HIDDEN'],
      secrets: [{ text: 'CANARY_NPC_SECRET_BETRAYAL', revealAct: 2, source: 'blueprint' }]
    },
    'CANARY_UNMET_NPC_GRIST': {
      attitude: '', knowledge: ['Mastermind behind the war.'],
      secrets: [{ text: 'Hidden king.', revealAct: 3, source: 'blueprint' }]
    }
  };
  worldState.sceneRefs = { active: { node: 'The Long Bloom', startTurn: 50, observed: [{ entity: 'Valcor Reedcloak', lastTurn: 53 }, { entity: 'Sable', lastTurn: 53 }] } };

  // Map node with blueprint-seeded spoiler description, an exit, and a ware from a present seller
  memory.map = {
    nodes: {
      'The Long Bloom': {
        firstVisit: 50, visits: 1,
        description: 'CANARY_NODE_BLUEPRINT_DESC_WILLOW',
        blueprintSeeded: true,
        exits: [{ name: 'the willow-bough landing', note: 'leads to the channel' }],
        items: [{ name: 'Dropped Lantern', qty: 1, taken: false }],
        wares: [{ item: 'Oiled Reed Cloak', price: '4 gp', note: 'sold by Sable', min: (typeof clockNow === 'function' ? clockNow() : 0) }]
      },
      'The Gatehouse': { firstVisit: 45, visits: 1, description: 'Old gatehouse.' }
    },
    edges: [{ from: 'The Long Bloom', to: 'The Gatehouse' }]
  };

  // Module map with a hidden vault + real MapKnowledge v2 disclosed feature
  worldState.atlas = {
    v: 3, knowledge: 1, seed: 'test-912', at: 'The Long Bloom',
    module: {
      v: 1, stamp: 's', start: 'The Long Bloom', title: 'Test', name: 'The Long Bloom',
      map: {
        places: [{ id: 'p1', name: 'The Long Bloom', kind: 'wild', src: { by: 'author' } }],
        ways: [],
        things: [{ id: 't1', place: 'p1', name: 'CANARY_MODULE_HIDDEN_VAULT', bearing: 'E', src: { by: 'author' } }]
      },
      spots: { p1: { x: 0, y: 0 } }
    }
  };
  memory.map.geography = MapKnowledge.create();
  atlasKnowledgeCommitResult('[MAP_REVEAL:new|sunken granite flags|E|observed]', null, { commit: 'test-912-flags' });
  worldState.sceneRefs = { active: { node: 'The Long Bloom', startTurn: 50, observed: [{ entity: 'Valcor Reedcloak', lastTurn: 53 }, { entity: 'Sable', lastTurn: 53 }] } };

  // Quests: 1 active (allowed), 1 offered (FORBIDDEN in suggestions!)
  worldState.questLog = [
    { title: 'Cross the Mire', status: 'active', desc: 'Reach the Fen Court landing.', objectives: [{ text: 'Find a boat across the channel', done: false }], started: 40 },
    { title: 'CANARY_OFFERED_QUEST_TITLE', status: 'offered', desc: 'CANARY_OFFERED_QUEST_DESC', objectives: [], started: 52 }
  ];

  // Player-known synopsis
  worldState.synopsis = { about: 'You woke in a silent fae marsh seeking a way home.', now: 'Wading east toward a riverboat landing.', turn: 50 };

  // Transcript (clean player-visible narration) vs sessionLog (polluted with engine notes & raw tags)
  worldState.transcript = [
    { t: 52, r: 'player', x: 'We leave the gatehouse and wade east.' },
    { t: 53, r: 'gm', x: 'You wade east across sunken granite flags. Beside you, Sable holds her spear high. At the landing, Valcor Reedcloak looks up from a pale skiff beside an otter.' }
  ];
  sessionLog = [
    { role: 'user', content: '[ENGINE NOTE — STAGE THIS ARC: CANARY_ENGINE_NOTE_STAGE_ARC]\n\nWe leave the gatehouse and wade east.' },
    { role: 'assistant', content: '[KNOW:create|CANARY_RAW_TAG_SECRET|clue]\n[QUEST:CANARY_OFFERED_QUEST_TITLE|offered|CANARY_OFFERED_QUEST_DESC]\nYou wade east across sunken granite flags.' }
  ];
}

test('buildPlayerSuggestionRequest exists and leaks ZERO GM-private canaries', () => {
  assert.equal(typeof buildPlayerSuggestionRequest, 'function', 'buildPlayerSuggestionRequest must be defined (suggestions.js)');
  setupRichLeakWorld();
  // Also plant a disguised foe in combat for one check, then test non-combat
  worldState.bestiary = [{ name: 'CANARY_DISGUISED_FOE_TRUE_NAME', displayName: 'Mire-Cloaked Stalker', altDesc: 'A hulking reed shadow.' }];
  worldState.combat = { round: 2, foes: [{ name: 'CANARY_DISGUISED_FOE_TRUE_NAME', hp: 18, maxHp: 22, form: 'alternate' }] };
  const reqCombat = buildPlayerSuggestionRequest({ prevActs: ['Wait in the reeds'] });
  const blobCombat = reqCombat.system + '\n' + reqCombat.user;
  for (const c of CANARIES) {
    assert.ok(blobCombat.indexOf(c) < 0, 'COMBAT player suggestion request leaked private canary: ' + c);
  }
  assert.ok(blobCombat.indexOf('Mire-Cloaked Stalker') >= 0, 'disguised foe should appear under its public displayName');
  assert.ok(blobCombat.indexOf('Oiled Reed Cloak') < 0, 'wares must not be offered during combat');

  // Non-combat check
  worldState.combat = null;
  const req = buildPlayerSuggestionRequest({ prevActs: ['Wait in the reeds'] });
  const blob = req.system + '\n' + req.user;
  for (const c of CANARIES) {
    assert.ok(blob.indexOf(c) < 0, 'player suggestion request leaked private canary: ' + c);
  }
  // Control: verify the unidentified item's hidden power IS live on itemDetails(), proving itemKnownDetails() redacted it
  assert.equal(itemDetails(worldState.character.inventory[1]).effect, 'CANARY_UNIDENTIFIED_POWER_TELEPORT', 'control: hidden effect exists on raw itemDetails');
  // Positive grounding checks — proves the view is rich, not starved (the v1.110 lesson)
  assert.ok(blob.indexOf('Message') >= 0 && /120\s*f/i.test(blob), 'ready spell must include its canonical range');
  assert.ok(blob.indexOf('Invisibility') < 0, 'already-used spell should not be listed as available');
  assert.ok(blob.indexOf('Shield Wall') >= 0, 'active PC abilities included');
  assert.ok(blob.indexOf('Hidden') >= 0 && /conceal|reveal/i.test(blob), 'concealment tactical warning included');
  assert.ok(blob.indexOf('Iron Greatsword') >= 0 && blob.indexOf('Healing Potion') >= 0 && blob.indexOf('Plain Silver Ring') >= 0, 'carried items listed');
  assert.ok(/restores 2d4\+2 HP/i.test(blob), 'identified item effect included');
  assert.ok(blob.indexOf('Sable') >= 0 && blob.indexOf('Sacred Flame') >= 0, 'present companion and their ready spells included');
  assert.ok(blob.indexOf('Stillwaters boatman in reed mantle') >= 0, 'unnamed present NPC shown by description, not true name');
  assert.ok(blob.indexOf('the willow-bough landing') >= 0 && blob.indexOf('The Gatehouse') >= 0, 'waysFromHere exits/roads included');
  assert.ok(blob.indexOf('sunken granite flags') >= 0, 'public disclosed map feature included');
  assert.ok(blob.indexOf('Dropped Lantern') >= 0, 'items lying here included');
  assert.ok(blob.indexOf('Oiled Reed Cloak') >= 0, 'live ware from present seller included out of combat (with seller masked)');
  assert.ok(blob.indexOf('Cross the Mire') >= 0 && blob.indexOf('Find a boat across the channel') >= 0, 'active quest and open objective included');
  assert.ok(blob.indexOf('You woke in a silent fae marsh') >= 0, 'player-known synopsis included');
  assert.ok(blob.indexOf('The marsh birds have gone silent.') >= 0, 'hero-confirmed knowledge included');
  assert.ok(blob.indexOf('Wait in the reeds') >= 0, 'previous suggestions included for variety');
  assert.ok(blob.indexOf('"present"') >= 0 && blob.indexOf('"actions"') >= 0, '#141 checking-space JSON object demanded');
  assert.ok(req.user.length < 12000, 'player suggestion prompt stays compact (got ' + req.user.length + ' chars)');
  // sessionLog fallback when transcript is empty still strips ENGINE NOTES and raw GM tags
  worldState.transcript = [];
  const reqFallback = buildPlayerSuggestionRequest({});
  const fbBlob = reqFallback.system + '\n' + reqFallback.user;
  for (const c of CANARIES) {
    assert.ok(fbBlob.indexOf(c) < 0, 'sessionLog fallback leaked private canary: ' + c);
  }
  assert.ok(fbBlob.indexOf('sunken granite flags') >= 0, 'sessionLog fallback still carries clean story prose');

  // Synopsis carrying an undiscovered held fact must be suppressed by publicRecapText()
  worldState.knowledge.facts.push({ uuid: 'k4', ref: 'F4', fact: 'The royal warrant is a forged parcel.', shows: '', source: { kind: 'authored', path: 'acts.0.arcs.1.heldFacts.2' }, gate: { act: 0, arc: 1 }, links: [], observers: {} });
  worldState.synopsis = { about: 'The royal warrant is a forged parcel.', now: 'Heading east.', turn: 51 };
  const reqSyn = buildPlayerSuggestionRequest({});
  assert.ok((reqSyn.system + reqSyn.user).indexOf('forged parcel') < 0, 'synopsis carrying a held fact must be redacted via publicRecapText');
});

test('static firewall contract: suggestions.js never references GM-private fields or builders', () => {
  const src = fs.readFileSync(path.join(ROOT, 'suggestions.js'), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const forbidden = ['skeleton', 'dnaHint', 'heldFacts', 'turningPoint', 'moduleMapGmLines', 'moduleMapGmView', 'knowledgeBrief', 'buildSysPrompt', 'buildSkeletonBlock', 'lastTurnSys', '.secrets', '.description', 'blueprintSeeded'];
  for (const sym of forbidden) {
    assert.ok(code.indexOf(sym) < 0, 'suggestions.js must never touch GM-private symbol: ' + sym);
  }
});

test('fastModelFor (3B): Gemini uses gemini-3.8-flash, OpenAI uses gpt-5.6-luna, Anthropic stays on active model (never Haiku)', () => {
  assert.equal(typeof fastModelFor, 'function', 'fastModelFor must be defined');
  const origProv = activeProvider, origModels = Object.assign({}, providerModels);
  try {
    activeProvider = 'gemini'; providerModels.gemini = 'gemini-helium';
    assert.equal(fastModelFor(), 'gemini-3.8-flash', 'Gemini Helium drops to gemini-3.8-flash for suggestions');
    providerModels.gemini = 'gemini-3.8-flash';
    assert.equal(fastModelFor(), 'gemini-3.8-flash');

    activeProvider = 'openai'; providerModels.openai = 'gpt-5.6-sol';
    assert.equal(fastModelFor(), 'gpt-5.6-luna', 'OpenAI Sol drops to gpt-5.6-luna for suggestions');

    activeProvider = 'anthropic'; providerModels.anthropic = 'claude-sonnet-5-6';
    assert.equal(fastModelFor(), null, 'Anthropic stays on active model — never Haiku');
    assert.ok(!/haiku/i.test(String(PROVIDERS.anthropic.fastModel || '')), 'PROVIDERS.anthropic.fastModel must never name Haiku');
  } finally {
    activeProvider = origProv; providerModels = origModels;
  }
});

test('in-band [SUGGEST:] is retired: suggestInband defaults false, GM prompt asks for no suggestions, Anthropic drops volatile breakpoint', () => {
  assert.equal(suggestInband, false, 'suggestInband must default to false (Player-Eyes-Only replaces in-band)');
  assert.ok(buildStateTagsDoc().indexOf('[SUGGEST:') < 0, 'buildStateTagsDoc must not teach [SUGGEST:] by default');
  assert.equal(cleanTxt('Hello. [SUGGEST:a|b|c]'), 'Hello.', 'cleanTxt still strips any stray [SUGGEST:] tag');
  engine.makeTestWorld({ kind: 'adventure' });
  const sys = buildSysPrompt();
  assert.ok(sys.volatile.indexOf('Do NOT end your response with suggested actions') >= 0, 'STYLE must tell GM not to emit suggestions');
  assert.ok(sys.volatile.indexOf('End EVERY narrative response with the [SUGGEST:a|b|c]') < 0, 'STYLE must not ask GM for [SUGGEST:]');
  worldState.suggestMissPing = { turn: 53 };
  assert.equal(buildSuggestMissNote(), '', 'buildSuggestMissNote stays silent when in-band is off');
  // Anthropic never writes a volatile cache breakpoint now (nothing reads it)
  const b = PROVIDERS.anthropic.buildBody([{ role: 'user', content: 'hi' }], { stable: 'S', volatile: 'V' }, 100, 'claude-sonnet-5-6');
  assert.equal(b.system.filter(x => !!x.cache_control).length, 1, 'Anthropic must place only ONE cache breakpoint (stable only)');
  assert.ok(b.system[0].cache_control && !b.system[1].cache_control, 'only stable is cached, never volatile');
  // loadSuggestInband in ui-modals.js forces suggestInband = false
  const um = fs.readFileSync(path.join(ROOT, 'ui-modals.js'), 'utf8');
  assert.ok(um.indexOf('function loadSuggestInband(){suggestInband=false;') >= 0, 'loadSuggestInband must force suggestInband=false');
});

test('engineFourthAction: accept rung is retired (no "Accept the offer: A Story Reframed."), buy rung is gated off in combat', () => {
  setupRichLeakWorld();
  worldState.character.hp = worldState.character.maxHp;
  worldState.character.conditions = [];
  worldState.combat = null;
  // Remove wares & keep turn off-wildcard so ONLY the offered quest is in state
  memory.map.nodes['The Long Bloom'].wares = [];
  worldState.turn = 53; // 53 % 7 !== 0
  worldState.questLog = [{ title: 'A Story Reframed', status: 'offered', desc: 'Hear King Stillwater.', objectives: [], started: 52 }];
  const fa = engineFourthAction();
  assert.ok(!fa || fa.kind !== 'accept', 'accept rung must be retired — got: ' + JSON.stringify(fa));
  assert.equal(fa, null, 'only an offered quest in state should yield null fourth button');

  // Buy rung gated off during combat
  memory.map.nodes['The Long Bloom'].wares = [{ item: 'Oiled Reed Cloak', price: '4 gp', note: 'sold by Sable', min: (typeof clockNow === 'function' ? clockNow() : 0) }];
  const outCombat = engineFourthAction();
  assert.ok(outCombat && outCombat.kind === 'buy', 'out of combat with present seller, buy still works');
  worldState.combat = { round: 1, foes: [{ name: 'Fen Lancer', hp: 10, maxHp: 10 }] };
  const inCombat = engineFourthAction();
  assert.ok(!inCombat || inCombat.kind !== 'buy', 'buy must never fire during combat: ' + JSON.stringify(inCombat));
});

test('generateActions uses Player-Eyes-Only request + fastModelFor, ignores stray suggestInband, and guards Button 4 against names and spoilers', async () => {
  setupRichLeakWorld();
  worldState.character.hp = worldState.character.maxHp;
  worldState.character.conditions = [];
  worldState.combat = null;
  // Plant a stray suggestInband tag — generateActions must ignore it and call Player-Eyes-Only!
  worldState.suggestInband = { turn: 53, acts: ['Ask about CANARY_GM_TRUTH_CULPRIT', 'Sneak into sealed mine', 'Accept A Story Reframed'] };
  const origCallGM = callGM, origProv = activeProvider, origModels = Object.assign({}, providerModels);
  const calls = [];
  activeProvider = 'gemini'; providerModels.gemini = 'gemini-helium';
  callGM = async function (msg, sys, maxTok, model, opts) {
    calls.push({ msg: msg, sys: sys, maxTok: maxTok, model: model, opts: opts });
    return JSON.stringify({
      present: 'Steeg, Sable, the boatman in reed mantle, river otter, skiff',
      actions: ['Step onto the landing and greet the boatman', 'Inspect the reeds for tracks', 'Confer quietly with Sable']
    });
  };
  try {
    const nar = stubEl();
    await generateActions(nar);
    assert.equal(calls.length, 1, 'generateActions must run the Player-Eyes-Only call instead of consuming GM suggestInband');
    assert.equal(worldState.suggestInband, undefined, 'stray suggestInband must be cleared');
    assert.equal(calls[0].model, 'gemini-3.8-flash', 'generateActions must pass fastModelFor()');
    assert.equal(calls[0].opts.kind, 'actions');
    assert.equal(calls[0].opts.noHistory, true);
    assert.equal(typeof calls[0].sys, 'string', 'Player-Eyes-Only system prompt is a compact string, never the full GM {stable,volatile}');
    for (const c of CANARIES) {
      assert.ok((calls[0].sys + calls[0].msg).indexOf(c) < 0, 'sent request leaked canary: ' + c);
    }
    assert.equal(worldState.lastActions.length, 4, '3 actions + 1 buy button');
    // Verify Button 4 was masked if it carried an ungiven name, and suppress Button 4 if it carries a spoiler!
    worldState.character.inventory = [{ name: 'Valcor Reedcloak Tonic', qty: 1, equipped: false }];
    worldState.itemBible['valcor reedcloak tonic'] = { category: 'consumable', effect: 'Restores 5 HP.' };
    worldState.character.hp = 35; // wounded, > half
    const nar2 = stubEl();
    await generateActions(nar2);
    const fourth = worldState.lastActions[3] || '';
    assert.ok(fourth.indexOf('Valcor') < 0 && fourth.indexOf('Reedcloak') < 0, 'Button 4 must pass through nameMaskText: ' + fourth);
    assert.ok(/stillwaters boatman/i.test(fourth), 'Button 4 masked name replaced with seenAs description: ' + fourth);

    // Button 4 carrying a disclosure spoiler is suppressed!
    worldState.character.inventory = [{ name: 'forged parcel potion', qty: 1, equipped: false }];
    worldState.itemBible['forged parcel potion'] = { category: 'consumable', effect: 'Restores 5 HP.' };
    worldState.knowledge.facts.push({ uuid: 'k9', ref: 'F9', fact: 'The parcel is forged.', shows: '', source: { kind: 'authored', path: 'acts.0.arcs.1.heldFacts.1' }, gate: { act: 0, arc: 1 }, links: [], observers: {} });
    const nar3 = stubEl();
    await generateActions(nar3);
    assert.equal(worldState.lastActions.length, 3, 'Button 4 tripping disclosureRisk must be suppressed: ' + JSON.stringify(worldState.lastActions));
  } finally {
    callGM = origCallGM; activeProvider = origProv; providerModels = origModels;
  }
});

(async function () {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; log('PASS #912 ' + name); }
    catch (e) { failed++; err('FAIL #912 ' + name + ': ' + e.message); }
  }
  log('#912 player suggestions: ' + count + ' passed, ' + failed + ' failed');
  if (only && !count && !failed) { err('matched 0 tests'); process.exit(2); }
  process.exit(failed ? 1 : 0);
})();
