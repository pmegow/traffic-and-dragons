// dev/tests-915-gift-action-buttons.js — #915 (owner ruling 2027-01-02, Turn 59-60 field report):
//   1. Standalone unconfirmed item gains (offers/gifts) defer to Player-Eyes-Only action buttons instead
//      of popping up chooseStoryTransfer() before the player reads the turn.
//   2. Coupled trades ([GOLD:], [ITEM_LOST:], [QUEST:...|completed], [XP:], [ITEM_OP:]), #905 unique-item
//      losses, and duplicate-copy ambiguities stay on the confirmation card.
//   3. chooseStoryTransfer() no longer clips long turns behind a 240px scroll box and formats gain lines
//      clearly ("Receive · X" / "<Name> receives · X").
//   4. Phantom / unmentioned gains and disclosure-risk items are stripped without entering offers or
//      suggestions; a one-shot GM engine note (buildPendingItemOfferNote) carries the held offer into
//      the next turn with full latch snapshot/restore.
//   5. suggestionFallback() checks waresOfferedHere() (present seller / shop, out of combat) instead of
//      settlement-wide nodeWaresLive() so "Look over what's for sale here." never fires in a throne room.
//   node dev/tests-915-gift-action-buttons.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const quiet = function () {};
const log = console.log, err = console.error;
console.log = quiet; console.warn = quiet; console.info = quiet;
const engine = require('./load-engine.js');
engine.loadEngine();
console.log = log;

const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

function makeEl(tag) {
  const el = {
    tagName: String(tag || 'div').toUpperCase(),
    className: '', textContent: '', innerHTML: '', disabled: false, type: '',
    style: { cssText: '' }, parentNode: null, children: [], attrs: {},
    appendChild: function (c) { c.parentNode = this; this.children.push(c); return c; },
    removeChild: function (c) { c.parentNode = null; var i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); },
    remove: function () { if (this.parentNode) this.parentNode.removeChild(this); },
    setAttribute: function (k, v) { this.attrs[k] = String(v); },
    getAttribute: function (k) { return this.attrs[k]; },
    removeAttribute: function (k) { delete this.attrs[k]; },
    insertAdjacentHTML: function () {}
  };
  return el;
}

function setupTurn60World(withRegistry) {
  engine.makeTestWorld({ kind: 'adventure' });
  worldState.turn = 59;
  worldState.nameGate = true;
  worldState.world = { location: 'Fen Court', sublocation: 'Hall of Reflections', time: 'afternoon', weather: 'mist' };
  worldState.character.name = 'Steeg';
  worldState.character.cls = 'Warrior';
  worldState.character.level = 5;
  worldState.character.hp = 40;
  worldState.character.maxHp = 44;
  worldState.character.coin = 1200;
  worldState.character.inventory = [
    { name: 'Ring of Truth', qty: 1, equipped: true },
    { name: 'Short blade', qty: 1, equipped: true },
    { name: 'Stamped Iron Fitting', qty: 1, equipped: false }
  ];
  worldState.npcs = [
    {
      name: 'Sable', partyMember: true, status: 'alert', rel: 'ally', met: 1, nameGiven: 1,
      charSheet: { name: 'Sable', cls: 'Cleric', level: 5, hp: 30, maxHp: 30, spells: [], abilities: [], inventory: [{ name: 'Ash Spear', qty: 1, equipped: true }] }
    },
    { name: 'King Stillwater', partyMember: false, status: 'grim', rel: 'neutral', met: 55, nameGiven: 55 },
    { name: 'Herbalist Moss', partyMember: false, status: 'calm', rel: 'neutral', met: 40, nameGiven: 40 }
  ];
  memory.npcs = {
    'Sable': { attitude: 'trusting', knowledge: [], events: [] },
    'King Stillwater': { attitude: 'cautious', lastSeenAt: 'Fen Court|Hall of Reflections', knowledge: [], events: [] },
    'Herbalist Moss': { attitude: 'friendly', lastSeenAt: 'Fen Court|Herb Stall', knowledge: [], events: [] }
  };
  memory.map = {
    nodes: {
      'Fen Court': {
        firstVisit: 50, visits: 2, description: 'A court of reeds.',
        wares: [{ item: 'Marsh-Lily Tincture', price: '1 gp 2 sp', note: 'sold by Herbalist Moss', at: 'Herb Stall', min: (typeof clockNow === 'function' ? clockNow() : 0) }]
      },
      'Fen Court|Hall of Reflections': { firstVisit: 55, visits: 1, description: 'Mirrored floor.' },
      'Fen Court|Herb Stall': { firstVisit: 40, visits: 1, description: 'Dried bundles.' }
    },
    edges: []
  };
  worldState.sceneRefs = {
    active: {
      node: 'Fen Court|Hall of Reflections',
      startTurn: 55,
      observed: [{ entity: 'King Stillwater', lastTurn: 59 }, { entity: 'Sable', lastTurn: 59 }]
    }
  };
  worldState.questLog = [
    { title: 'The Door Between Leaves', status: 'active', desc: 'Prove both kings are being deceived.', objectives: [{ text: 'Show the forged fitting', done: false }], started: 20 }
  ];
  worldState.transcript = [
    { t: 58, r: 'player', x: 'Enter the Hall of Reflections.' },
    { t: 59, r: 'gm', x: 'King Stillwater sits upon the slate dais across the mirrored floor.' }
  ];
  if (withRegistry) itemRegistryAdmit(worldState);
}

test('Turn 60 Fae Loop (multi-tag legacy & typed create) defers cleanly with ask:[] and populates offers', () => {
  setupTurn60World(true);
  const action = 'Display the stamped iron fitting from the subterranean forge. Present the Ring of Truth to prove both kings are being deceived.';
  const rawLegacy =
    'You slam the curved plate onto the grey slate dais. King Stillwater crushes the ash-sealed letter in his fist.\n\n'
    + 'He draws a braided silver ring of reeds — a Fae Loop — from his sleeve and holds it out toward you. "Take this token, hunter, if you will walk the hidden paths."\n'
    + '[NPC:King Stillwater|grim|ally][QUEST_STEP:The Door Between Leaves|Show the forged fitting|true]'
    + '[ITEM_GAINED:Fae Loop][ITEM_DEF:Fae Loop|category=jewelry|effect=Lets the wearer see through fae glamours]';

  const plan = prepareStoryCustody(rawLegacy, action);
  assert.equal(plan.ask.length, 0, 'standalone offered gift must NOT open a confirmation card (got ask=' + JSON.stringify(plan.ask) + ')');
  assert.ok(!/\[ITEM_GAINED:Fae Loop\]/.test(plan.text), 'unconfirmed ITEM_GAINED must be stripped');
  assert.ok(!/\[ITEM_DEF:Fae Loop\|/.test(plan.text), 'paired ITEM_DEF for stripped gift must also be stripped');
  assert.ok(/\[NPC:King Stillwater\|grim\|ally\]/.test(plan.text), 'unrelated NPC tag must stay intact');
  assert.ok(/\[QUEST_STEP:The Door Between Leaves\|Show the forged fitting\|true\]/.test(plan.text), 'unrelated QUEST_STEP tag must stay intact');
  assert.equal(cleanTxt(plan.text), cleanTxt(rawLegacy), 'clean narration prose must remain byte-identical');
  assert.ok(Array.isArray(plan.offers) && plan.offers.length === 1, 'plan.offers must carry the offered item');
  assert.equal(plan.offers[0].item, 'Fae Loop');
  assert.equal(plan.offers[0].who, null);
  assert.equal(plan.offers[0].qty, 1);

  // Typed [ITEM_OP:create|hero|Fae Loop|1] path (converted via itemCanonicalText)
  setupTurn60World(true);
  const rawTyped =
    'King Stillwater sets a braided Fae Loop upon the slate dais before you. [NPC:King Stillwater|grim|ally][ITEM_OP:create|hero|Fae Loop|1]';
  const planTyped = prepareStoryCustody(rawTyped, action);
  assert.equal(planTyped.ask.length, 0, 'typed create gift must also defer without popup');
  assert.ok(!/ITEM_GAINED|ITEM_OP/.test(planTyped.text), 'typed create tag must be stripped');
  assert.ok(Array.isArray(planTyped.offers) && planTyped.offers.length === 1 && planTyped.offers[0].item === 'Fae Loop', 'typed create populates offers');

  // Companion standalone offer
  setupTurn60World(true);
  const rawComp = 'King Stillwater holds out an Amber Charm toward Sable. [COMPANION_ITEM_GAINED:Sable|Amber Charm]';
  const planComp = prepareStoryCustody(rawComp, 'I watch what the king does.');
  assert.equal(planComp.ask.length, 0, 'standalone companion offer defers without popup');
  assert.ok(!/COMPANION_ITEM_GAINED/.test(planComp.text), 'unconfirmed companion gain stripped');
  assert.ok(Array.isArray(planComp.offers) && planComp.offers.length === 1 && planComp.offers[0].item === 'Amber Charm' && planComp.offers[0].who === 'Sable');

  // Mixed turn: one confirmed gain + one unconfirmed gift strips ONLY the unconfirmed gift
  setupTurn60World(false);
  const rawMixed = 'You pocket the Iron Key from the ledge. Nearby, Stillwater holds out a Fae Loop. [ITEM_GAINED:Iron Key][ITEM_GAINED:Fae Loop]';
  const planMixed = prepareStoryCustody(rawMixed, 'I pocket the Iron Key.');
  assert.equal(planMixed.ask.length, 0, 'mixed confirmed+offered defers only the offered item');
  assert.ok(/\[ITEM_GAINED:Iron Key\]/.test(planMixed.text), 'confirmed gain must stay intact');
  assert.ok(!/\[ITEM_GAINED:Fae Loop\]/.test(planMixed.text), 'unconfirmed gift must be stripped');
  assert.ok(Array.isArray(planMixed.offers) && planMixed.offers.length === 1 && planMixed.offers[0].item === 'Fae Loop');
});

test('phantom unmentioned gain and disclosure-risk gain are stripped without entering offers; explicit refusal still throws', () => {
  setupTurn60World(true);
  // Phantom tag never mentioned in prose
  const rawPhantom = 'King Stillwater crushes the letter in his fist and stares at the forged iron plate. [ITEM_GAINED:Ruby]';
  const planPhantom = prepareStoryCustody(rawPhantom, 'I wait for the king to answer.');
  assert.equal(planPhantom.ask.length, 0, 'phantom standalone gain does not pop a card');
  assert.ok(!/\[ITEM_GAINED:Ruby\]/.test(planPhantom.text), 'phantom gain must be stripped');
  assert.equal((planPhantom.offers || []).length, 0, 'phantom unmentioned item must NOT enter plan.offers');
  assert.ok(Array.isArray(planPhantom.deferred) && planPhantom.deferred.indexOf('Ruby') >= 0, 'phantom strip is still recorded for Console visibility');

  // Disclosure-risk item (locked held fact: "The royal seal is forged.") never enters offers
  setupTurn60World(true);
  worldState.skeleton = {
    acts: [
      { title: 'Act 1', status: 'active', arcs: [{ title: 'Arc 1', status: 'active', heldFacts: [] }] },
      { title: 'Act 2', status: 'pending', arcs: [{ title: 'Arc 2', status: 'pending', heldFacts: [{ fact: 'The royal seal is forged.' }] }] }
    ]
  };
  const rawSpoiler = 'He sets a forged royal seal before you. [ITEM_GAINED:Forged Royal Seal]';
  const planSpoiler = prepareStoryCustody(rawSpoiler, 'I wait.');
  assert.equal(planSpoiler.ask.length, 0);
  assert.ok(!/ITEM_GAINED:Forged Royal Seal/.test(planSpoiler.text));
  assert.equal((planSpoiler.offers || []).length, 0, 'item tripping disclosureRisk must NOT enter plan.offers');

  // Explicit player refusal still throws custody (never silently deferred)
  setupTurn60World(true);
  assert.throws(() => {
    prepareStoryCustody('He presses a Fae Loop into your hand. [ITEM_GAINED:Fae Loop]', 'I study the Fae Loop without taking it.');
  }, e => e && e.custody === true, 'explicit player refusal must still throw custody');
});

test('Turn 60 commit -> suggestions.js -> buildPendingItemOfferNote (with latch restore) -> Turn 61 acceptance round-trip', () => {
  setupTurn60World(true);
  const action60 = 'Display the stamped iron fitting.';
  const raw60 = 'King Stillwater holds out a silver Fae Loop. "Take it if you wish." [NPC:King Stillwater|grim|ally][ITEM_GAINED:Fae Loop][ITEM_DEF:Fae Loop|category=jewelry|effect=Sees glamour]';
  const plan60 = prepareStoryCustody(raw60, action60);
  assert.equal(plan60.ask.length, 0);

  const origSpeak = speakNarration, origGen = generateActions, origSheets = processPendingCompanionSheets;
  const origSaveLocal = saveLocal, origAddMsg = typeof addMsg === 'function' ? addMsg : null, origConsolePush = typeof consolePush === 'function' ? consolePush : null;
  const sysMsgs = [], consoleLogs = [];
  speakNarration = quiet; generateActions = quiet; processPendingCompanionSheets = quiet; saveLocal = () => true;
  global.addMsg = function (role, html) { if (role === 'system') sysMsgs.push(String(html || '')); return makeEl('div'); };
  global.consolePush = function (msg) { consoleLogs.push(String(msg || '')); };
  try {
    commitGmTurn(plan60.text, { userMsg: action60, playerTxt: action60, logPlayer: true, custody: plan60 });
  } finally {
    speakNarration = origSpeak; generateActions = origGen; processPendingCompanionSheets = origSheets;
    saveLocal = origSaveLocal;
    if (origAddMsg) global.addMsg = origAddMsg; else delete global.addMsg;
    if (origConsolePush) global.consolePush = origConsolePush; else delete global.consolePush;
  }

  assert.equal(worldState.turn, 60);
  assert.ok(!invHolds(worldState.character.inventory, 'Fae Loop'), 'Fae Loop must NOT be in inventory on Turn 60');
  assert.equal((worldState.pendingItemDefs || []).length, 0, 'deferred item must not queue ITEM_DEF modal');
  assert.ok(worldState.pendingItemOffers && worldState.pendingItemOffers.turn === 60, 'commitGmTurn must stamp worldState.pendingItemOffers for Turn 60');
  assert.equal(worldState.pendingItemOffers.items.length, 1);
  assert.equal(worldState.pendingItemOffers.items[0].item, 'Fae Loop');
  assert.ok(!sysMsgs.some(m => /Fae Loop|held|offer|pack/i.test(m)), 'deferred gift stays quiet in the Story stream (no custody system banner): ' + JSON.stringify(sysMsgs));
  assert.ok(consoleLogs.some(m => /Fae Loop/.test(m)), 'held gift must be logged to Console (no silent strip)');

  // Player-Eyes-Only suggestion request includes offered item on Turn 60
  const req60 = buildPlayerSuggestionRequest({});
  assert.ok(/OFFERED ITEM\(S\) IN THIS SCENE[\s\S]*Fae Loop/.test(req60.user), 'suggestions.js must include held Fae Loop offer on Turn 60');
  // Stale offer from an earlier turn is NOT injected into suggestions.js
  worldState.turn = 61;
  const reqStale = buildPlayerSuggestionRequest({});
  assert.ok(!/OFFERED ITEM\(S\) IN THIS SCENE/.test(reqStale.user), 'stale pendingItemOffers must not bleed into later turns');
  worldState.turn = 60;

  // Fallback suggestion also offers accepting the held item (out of combat only)
  const man60 = buildSceneManifest();
  const fbList = [];
  for (let i = 0; i < 6; i++) fbList.push(suggestionFallback(man60, fbList));
  assert.ok(fbList.some(s => /Accept the Fae Loop\./.test(s)), 'suggestionFallback should include Accept the Fae Loop. when offered this turn: ' + JSON.stringify(fbList));

  // Engine note builder registration + latch snapshot/restore + one-shot firing
  assert.equal(typeof buildPendingItemOfferNote, 'function', 'buildPendingItemOfferNote must exist in api.js');
  assert.ok(NOTE_BUILDERS.indexOf(buildPendingItemOfferNote) >= 0, 'buildPendingItemOfferNote must be in NOTE_BUILDERS');
  assert.ok(NOTE_SHAPES.buildPendingItemOfferNote && NOTE_SHAPES.buildPendingItemOfferNote.shape === 'one-shot-ask', 'NOTE_SHAPES row required');
  assert.ok(NOTE_LATCH_FIELDS.indexOf('pendingItemOffers') >= 0, 'pendingItemOffers must be declared in NOTE_LATCH_FIELDS');

  const snap = snapshotNoteLatches();
  const note = buildPendingItemOfferNote();
  assert.ok(/HELD ITEM OFFER[\s\S]*Fae Loop[\s\S]*\[ITEM_GAINED:Fae Loop\]/.test(note), 'note must instruct GM on [ITEM_GAINED:Fae Loop]: ' + note);
  assert.equal(worldState.pendingItemOffers, undefined, 'one-shot note must consume pendingItemOffers');
  assert.equal(buildPendingItemOfferNote(), '', 'second call returns empty');

  // Restoring latch after a failed send brings pendingItemOffers back
  restoreNoteLatches(snap);
  assert.ok(worldState.pendingItemOffers && worldState.pendingItemOffers.items[0].item === 'Fae Loop', 'restoreNoteLatches must restore pendingItemOffers');
  buildPendingItemOfferNote();

  // Turn 61 acceptance lands straight into inventory with ZERO popup
  const raw61 = 'You reach out and accept the braided silver band. King Stillwater nods solemnly. [ITEM_GAINED:Fae Loop]';
  const plan61 = prepareStoryCustody(raw61, 'Accept the Fae Loop from King Stillwater.');
  assert.equal(plan61.ask.length, 0, 'Turn 61 acceptance must NOT pop a card');
  assert.ok(/\[ITEM_GAINED:Fae Loop\]/.test(plan61.text), 'Turn 61 acceptance keeps [ITEM_GAINED:Fae Loop]');
  applyMuts(plan61.text, { deferSave: true });
  assert.ok(invHolds(worldState.character.inventory, 'Fae Loop'), 'Fae Loop lands in inventory on Turn 61');
});

test('coupled trades, #905 unique-item losses, and duplicate copies STAY on confirmation card; card is unclipped and clearly labeled', async () => {
  setupTurn60World(true);
  // Paid trade stays on card
  const paid = prepareStoryCustody('He slides a Fae Loop over for five gold. [GOLD:-5][ITEM_GAINED:Fae Loop]', 'I inspect the Fae Loop.');
  assert.ok(paid.ask.length > 0, 'paid trade must stay on confirmation card');
  // Swap stays on card
  const swap = prepareStoryCustody('He swaps a Fae Loop for your blade. [ITEM_LOST:Short blade][ITEM_GAINED:Fae Loop]', 'I inspect the Fae Loop.');
  assert.ok(swap.ask.length > 0, 'item swap must stay on confirmation card');
  // Quest completion reward stays on card
  const qDone = prepareStoryCustody('The king grants a Fae Loop. [QUEST:Deliver|completed][ITEM_GAINED:Fae Loop]', 'I wait.');
  assert.ok(qDone.ask.length > 0, 'quest completion reward must stay on confirmation card');
  // XP reward stays on card
  const xpGain = prepareStoryCustody('The king grants a Fae Loop. [XP:10][ITEM_GAINED:Fae Loop]', 'I wait.');
  assert.ok(xpGain.ask.length > 0, 'XP coupled gain must stay on confirmation card');
  // #905 unique-item loss stays on card
  const sbRef = Object.keys(itemRegistryIndex(worldState)).find(k => itemRegistryIndex(worldState)[k].name === 'Short blade');
  const loss = prepareStoryCustody('Your short blade shatters. [ITEM_OP:destroy|' + sbRef + '|hero]', 'I strike the stone.');
  assert.ok(loss.ask.length === 1 && loss.ask[0] === 'Lose \u00b7 Short blade', '#905 unique loss stays on card');
  // Duplicate-copy ambiguity (already carrying Ring of Truth) stays on card
  const dup = prepareStoryCustody('He offers a Ring of Truth. [ITEM_GAINED:Ring of Truth]', 'I watch.');
  assert.ok(dup.ask.length === 1 && /1 \u2192 2/.test(dup.ask[0]), 'duplicate-copy ambiguity must stay on card: ' + JSON.stringify(dup.ask));

  // Verify chooseStoryTransfer renders unclipped preview and clear labels ("Receive · X", "Sable receives · X")
  const story = makeEl('div');
  const origDoc = global.document, origAddMsg = typeof addMsg === 'function' ? addMsg : null, origCar = typeof carMode !== 'undefined' ? carMode : false, origTab = typeof activeChatTab !== 'undefined' ? activeChatTab : null;
  let cardEl = null;
  global.document = {
    createElement: makeEl,
    contains: function (node) { return node === cardEl && cardEl.parentNode === story; }
  };
  global.addMsg = function () { cardEl = makeEl('div'); story.appendChild(cardEl); return cardEl; };
  global.carMode = false;
  global.activeChatTab = 'story';
  try {
    const p = chooseStoryTransfer({
      text: 'Paragraph 1.\n\nParagraph 2.\n\nParagraph 3 mentions the Fae Loop at the very end. [GOLD:-5][ITEM_GAINED:Fae Loop]',
      ask: ['You \u2014 Fae Loop', 'Sable \u2014 Amber Charm', 'Lose \u00b7 Short blade'],
      changes: ['[GOLD:-5]']
    }, 'I inspect the Fae Loop.');
    assert.ok(cardEl, 'card element rendered');
    const preview = cardEl.children.find(c => c.className === 'custody-preview');
    assert.ok(preview, 'custody-preview element present');
    assert.ok(!/max-height\s*:\s*240px/i.test(preview.style.cssText), 'custody-preview must NOT clip narration at 240px: ' + preview.style.cssText);
    assert.ok(!/overflow-y\s*:\s*auto/i.test(preview.style.cssText), 'custody-preview must NOT hide bottom of turn behind inner scroll: ' + preview.style.cssText);
    const details = cardEl.children.find(c => /Receive \u00b7 Fae Loop/.test(c.textContent));
    assert.ok(details, 'gain lines must format as "Receive · Fae Loop" instead of "You — Fae Loop"; saw: ' + cardEl.children.map(c => c.textContent).join(' || '));
    assert.ok(/Sable receives \u00b7 Amber Charm/.test(details.textContent), 'companion gain formats as "Sable receives · Amber Charm"');
    assert.ok(/Lose \u00b7 Short blade/.test(details.textContent), '#905 loss label preserved');
    // Cleanly settle the promise so Node does not hang or warn
    const reviseBtn = cardEl.children.find(c => c.tagName === 'BUTTON' && /Revise/.test(c.textContent));
    reviseBtn.onclick();
    await assert.rejects(p, e => e && e.custody === true);
  } finally {
    global.document = origDoc;
    if (origAddMsg) global.addMsg = origAddMsg; else delete global.addMsg;
    global.carMode = origCar;
    if (origTab !== null) global.activeChatTab = origTab; else delete global.activeChatTab;
  }
});

test('suggestionFallback only offers "Look over what\'s for sale here." when a seller or shop is in the scene (Turn 59 throne-room fix)', () => {
  setupTurn60World(false);
  // Hero is in Hall of Reflections with King Stillwater; Herbalist Moss is at Herb Stall (NOT in scene)
  const manThrone = buildSceneManifest();
  const throneFbs = [];
  for (let i = 0; i < 8; i++) throneFbs.push(suggestionFallback(manThrone, throneFbs));
  assert.ok(!throneFbs.some(s => /for sale/i.test(s)), 'throne room with absent seller must NEVER offer shopping fallback: ' + JSON.stringify(throneFbs));

  // Move hero to Herb Stall where Herbalist Moss is present -> shopping fallback IS allowed out of combat
  worldState.world.sublocation = 'Herb Stall';
  worldState.sceneRefs.active = { node: 'Fen Court|Herb Stall', startTurn: 59, observed: [{ entity: 'Herbalist Moss', lastTurn: 59 }] };
  const manShop = buildSceneManifest();
  const shopFbs = [];
  for (let i = 0; i < 8; i++) shopFbs.push(suggestionFallback(manShop, shopFbs));
  assert.ok(shopFbs.some(s => /Look over what's for sale here\./.test(s)), 'shop with present seller should offer shopping fallback: ' + JSON.stringify(shopFbs));

  // During combat at the Herb Stall -> NEVER offer shopping fallback
  worldState.combat = { round: 1, foes: [{ name: 'Bog Stalker', hp: 12, maxHp: 12 }] };
  const combatFbs = [];
  for (let i = 0; i < 6; i++) combatFbs.push(suggestionFallback(buildSceneManifest(), combatFbs));
  assert.ok(!combatFbs.some(s => /for sale/i.test(s)), 'combat must NEVER offer shopping fallback: ' + JSON.stringify(combatFbs));
});

(async function main() {
  let pass = 0, fail = 0;
  for (const [name, fn] of tests) {
    if (only && name.indexOf(only) < 0) continue;
    try {
      await fn();
      pass++;
      log('PASS ' + name);
    } catch (e) {
      fail++;
      err('FAIL ' + name + ': ' + (e && e.message || e));
    }
  }
  if (fail) { err('FAILED ' + fail + ' / ' + (pass + fail)); process.exit(1); }
  log('ALL GREEN (' + pass + ' assertions)');
})();
