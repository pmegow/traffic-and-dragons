// dev/tests-b61-refresh-suggestions.js — #914 / B61: "Refresh suggestions" control beside action chips.
//   1. Live-state eligibility (canRefreshSuggestions): hidden on deathScene, pendingCheck, downed,
//      unappliedRefusalNow, campaignEnded; visible on normal scenes; never stored in worldState.lastActions.
//   2. Per-turn variety accumulation across multiple refreshes (shown sets accumulate across clicks so
//      refresh 2 and 3 pass ALL prior sets to buildPlayerSuggestionRequest -> suggestionVarietyLine).
//   3. Per-turn cap (SUGGEST_REFRESH_MAX = 3): refuses 4th click with a toast; resets on turn advance
//      or campaign switch.
//   4. Concurrency & busy guards: refuses during active GM turn (`busy`) with toast, refuses concurrent
//      double-click refresh while in flight, and discards stale result on campaign switch / turn advance.
//   5. Failure resilience: a failed refresh restores the previous visible buttons, shows a toast,
//      and does NOT consume one of the turn's refresh slots.
//   6. Reload repaint (buildActionButtons) and Car Mode isolation (_carActions ignores .qa-refresh).
//   node dev/tests-b61-refresh-suggestions.js [--only "<test name>"]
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

function makeEl(tag) {
  const el = {
    tagName: String(tag || 'DIV').toUpperCase(),
    className: '', textContent: '', _innerHTML: '', disabled: false, title: '', type: '',
    style: {}, parentNode: null, children: [], attrs: {}, onclick: null,
    get innerHTML() { return this._innerHTML; },
    set innerHTML(v) { this._innerHTML = String(v || ''); },
    appendChild: function (c) { c.parentNode = this; this.children.push(c); return c; },
    removeChild: function (c) { c.parentNode = null; const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); },
    setAttribute: function (k, v) {
      this.attrs[k] = String(v);
      if (k === 'title') this.title = String(v);
      if (k === 'class') this.className = String(v);
    },
    getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
    removeAttribute: function (k) { delete this.attrs[k]; },
    insertAdjacentHTML: function (_pos, html) { this._innerHTML += String(html || ''); },
    querySelectorAll: function (sel) {
      const out = [];
      function hasCls(node, c) { return (' ' + String(node.className || '') + ' ').indexOf(' ' + c + ' ') >= 0; }
      function match(node) {
        if (sel === '.msg.narrator') return hasCls(node, 'msg') && hasCls(node, 'narrator');
        if (sel === '.qa-wrap') return hasCls(node, 'qa-wrap');
        if (sel === 'button.qa') return node.tagName === 'BUTTON' && hasCls(node, 'qa');
        if (sel === '.qa-refresh') return hasCls(node, 'qa-refresh');
        return false;
      }
      function walk(node) {
        for (const ch of node.children || []) {
          if (match(ch)) out.push(ch);
          walk(ch);
        }
      }
      walk(this);
      return out;
    }
  };
  return el;
}

const storyEl = makeEl('div');
const toasts = [];
let saveCount = 0;
global.document = {
  createElement: function (tag) { return makeEl(tag); },
  getElementById: function (id) { return id === 'story-narrative' ? storyEl : null; }
};
global.showToast = function (m) { toasts.push(String(m)); };
global.saveAll = function () { saveCount++; };
global.syncUI = quiet;
global.reportError = quiet;

function setupWorld(turn, campId) {
  engine.makeTestWorld({ kind: 'adventure' });
  worldState.campId = campId || 'camp-b61';
  worldState.turn = turn == null ? 10 : turn;
  worldState.world = { location: 'The Long Bloom', sublocation: null, time: 'midday', weather: 'clear' };
  worldState.character.hp = worldState.character.maxHp;
  worldState.character.conditions = [];
  worldState.combat = null;
  worldState.questLog = [];
  worldState.transcript = [{ t: worldState.turn, r: 'gm', x: 'You stand beside the reed landing.' }];
  storyEl.children = [];
  toasts.length = 0;
  saveCount = 0;
  busy = false;
  if (typeof _suggestRefreshBusy !== 'undefined') _suggestRefreshBusy = false;
  const nar = makeEl('div');
  nar.className = 'msg narrator';
  nar.setAttribute('data-turn', worldState.turn);
  storyEl.appendChild(nar);
  return nar;
}

test('canRefreshSuggestions gates strictly on live state and buildActionButtons paints .qa-refresh only when eligible', () => {
  assert.equal(typeof canRefreshSuggestions, 'function', 'canRefreshSuggestions must be defined');
  assert.equal(typeof refreshSuggestions, 'function', 'refreshSuggestions must be defined');
  assert.equal(SUGGEST_REFRESH_MAX, 3, 'SUGGEST_REFRESH_MAX must be 3');

  setupWorld(10);
  assert.equal(canRefreshSuggestions(), true, 'normal scene is eligible');
  const htmlNormal = buildActionButtons(['Look north.', 'Speak to the guard.', 'Wait quietly.']);
  assert.ok(/class="qa-wrap"/.test(htmlNormal), 'buildActionButtons wraps chips in .qa-wrap');
  assert.ok(/class="qa-refresh"/.test(htmlNormal) && /refreshSuggestions\(\)/.test(htmlNormal), 'normal reload paints refresh button');
  assert.equal(/qa-refresh[^>]*data-action/.test(htmlNormal), false, 'refresh button must NEVER carry data-action');
  assert.equal(/class="qa[^"]*qa-refresh/.test(htmlNormal), false, 'refresh button must NOT carry .qa class (Car Mode isolation)');

  // Fixed-choice opts.noRefresh omits refresh button
  const htmlNoRef = buildActionButtons(['Look north.'], { noRefresh: true });
  assert.equal(/qa-refresh/.test(htmlNoRef), false, 'noRefresh option omits refresh button');

  // Pending check -> ineligible
  worldState.pendingCheck = { label: 'Perception', mod: 2, dc: 12, turn: 10 };
  assert.equal(canRefreshSuggestions(), false, 'pendingCheck must hide refresh');
  assert.equal(/qa-refresh/.test(buildActionButtons(['Look north.'])), false);
  delete worldState.pendingCheck;

  // Death scene -> ineligible
  worldState.deathScene = { stage: 'choose' };
  assert.equal(canRefreshSuggestions(), false, 'deathScene must hide refresh');
  delete worldState.deathScene;

  // Downed -> ineligible
  worldState.downed = true;
  assert.equal(canRefreshSuggestions(), false, 'downed must hide refresh');
  delete worldState.downed;

  // Unapplied refusal -> ineligible
  worldState.unappliedRefusal = { turn: 10, txt: 'I open the door.' };
  worldState.transcript.push({ t: 10, r: 'gm', x: 'Refused.', rf: 1 });
  assert.equal(canRefreshSuggestions(), false, 'unappliedRefusalNow must hide refresh');
  delete worldState.unappliedRefusal;
  worldState.transcript.pop();

  // Campaign ended -> ineligible
  worldState.ended = true;
  assert.equal(canRefreshSuggestions(), false, 'campaignEnded must hide refresh');
  delete worldState.ended;
});

test('multi-refresh accumulates all shown sets on the turn, enforces the 3-refresh cap, and resets on turn advance or campaign switch', async () => {
  const nar = setupWorld(10, 'camp-a');
  const origCallGM = callGM;
  const prompts = [];
  const sets = [
    ['Inspect the landing.', 'Call out to the boatman.', 'Check the reeds.'],
    ['Search the shoreline.', 'Study the sunken stones.', 'Wait behind the willows.'],
    ['Test the water depth.', 'Signal Sable forward.', 'Scan the far bank.'],
    ['Climb the low ridge.', 'Listen for oars.', 'Light a hooded lantern.']
  ];
  let idx = 0;
  callGM = async function (msg, sys, maxTok, model, opts) {
    prompts.push({ msg: msg, sys: sys, model: model, opts: opts });
    const pick = sets[idx++] || sets[sets.length - 1];
    return JSON.stringify({ present: 'Steeg, Sable, boatman', actions: pick });
  };
  try {
    // Initial turn generation
    await generateActions(nar);
    assert.equal(prompts.length, 1);
    assert.deepEqual(worldState.lastActions.slice(0, 3), sets[0]);
    assert.equal(nar.querySelectorAll('.qa-refresh').length, 1, 'refresh button rendered beside initial chips');
    assert.equal(suggestRefreshesLeft(), 3, 'initial generation does not spend a refresh');
    assert.equal(worldState.lastActions.some(a => /refresh|↻|\u21bb/i.test(a)), false, 'refresh button never stored in lastActions');

    // Refresh #1: avoids set 0
    await refreshSuggestions();
    assert.equal(prompts.length, 2);
    assert.ok(prompts[1].msg.indexOf('Inspect the landing.') >= 0, 'refresh 1 passes set 0 in PREVIOUS SUGGESTIONS');
    assert.deepEqual(worldState.lastActions.slice(0, 3), sets[1]);
    assert.equal(suggestRefreshesLeft(), 2);

    // Refresh #2: avoids BOTH set 0 AND set 1 (no cycling back to set 0!)
    await refreshSuggestions();
    assert.equal(prompts.length, 3);
    assert.ok(prompts[2].msg.indexOf('Inspect the landing.') >= 0, 'refresh 2 still remembers set 0');
    assert.ok(prompts[2].msg.indexOf('Search the shoreline.') >= 0, 'refresh 2 also includes set 1');
    assert.deepEqual(worldState.lastActions.slice(0, 3), sets[2]);
    assert.equal(suggestRefreshesLeft(), 1);

    // Refresh #3: avoids sets 0, 1, AND 2; button disables at cap 0
    await refreshSuggestions();
    assert.equal(prompts.length, 4);
    assert.ok(prompts[3].msg.indexOf('Inspect the landing.') >= 0 && prompts[3].msg.indexOf('Search the shoreline.') >= 0 && prompts[3].msg.indexOf('Test the water depth.') >= 0, 'refresh 3 avoids all three prior sets');
    assert.deepEqual(worldState.lastActions.slice(0, 3), sets[3]);
    assert.equal(suggestRefreshesLeft(), 0);
    const refBtns = nar.querySelectorAll('.qa-refresh');
    assert.equal(refBtns.length, 1);
    assert.equal(refBtns[0].disabled, true, 'refresh button disables when per-turn cap is reached');

    // Refresh #4: refused with toast, no model call
    toasts.length = 0;
    const r4 = await refreshSuggestions();
    assert.equal(r4, false, '4th refresh must be refused');
    assert.equal(prompts.length, 4, '4th refresh makes no API call');
    assert.ok(toasts.some(t => /limit|turn/i.test(t)), 'cap refusal toasts the player: ' + JSON.stringify(toasts));

    // Turn advance resets cap and shown memory
    worldState.turn = 11;
    assert.equal(suggestRefreshesLeft(), 3, 'turn advance resets refresh cap');

    // Campaign switch resets cap and shown memory even at same turn number
    worldState.turn = 10;
    worldState.campId = 'camp-b';
    assert.equal(suggestRefreshesLeft(), 3, 'campaign switch resets refresh cap');
  } finally {
    callGM = origCallGM;
  }
});

test('busy, concurrent in-flight refresh, failure restore, and campaign-switch stale guard all hold', async () => {
  const nar = setupWorld(22, 'camp-guards');
  const origCallGM = callGM;
  let calls = 0;
  let releaseCall = null;
  callGM = async function () {
    calls++;
    return JSON.stringify({ present: 'here', actions: ['Action A.', 'Action B.', 'Action C.'] });
  };
  try {
    await generateActions(nar);
    assert.equal(calls, 1);
    assert.deepEqual(worldState.lastActions.slice(0, 3), ['Action A.', 'Action B.', 'Action C.']);

    // 1. Refused while busy
    busy = true; toasts.length = 0;
    assert.equal(await refreshSuggestions(), false, 'refused while busy');
    assert.equal(calls, 1, 'no call made while busy');
    assert.ok(toasts.some(t => /wait|turn/i.test(t)), 'busy refusal toasts player');
    busy = false;

    // 2. Concurrent refresh blocked while one is already in flight
    callGM = function () {
      calls++;
      return new Promise(resolve => { releaseCall = () => resolve(JSON.stringify({ present: 'here', actions: ['Fresh 1.', 'Fresh 2.', 'Fresh 3.'] })); });
    };
    const p1 = refreshSuggestions();
    const p2 = refreshSuggestions();
    assert.equal(p2, false, 'second concurrent click must be ignored while refresh is in flight');
    assert.equal(calls, 2, 'only one call in flight');
    releaseCall();
    await p1;
    assert.deepEqual(worldState.lastActions.slice(0, 3), ['Fresh 1.', 'Fresh 2.', 'Fresh 3.']);
    assert.equal(suggestRefreshesLeft(), 2);

    // 3. Failure restores previous buttons, toasts, and does NOT spend a refresh slot
    toasts.length = 0;
    callGM = async function () { calls++; throw new Error('gateway timeout'); };
    await refreshSuggestions();
    assert.equal(suggestRefreshesLeft(), 2, 'failed refresh must NOT consume a refresh slot');
    assert.deepEqual(worldState.lastActions.slice(0, 3), ['Fresh 1.', 'Fresh 2.', 'Fresh 3.'], 'failed refresh must restore previous lastActions');
    assert.equal(nar.querySelectorAll('button.qa').length, 3, 'previous action buttons restored in DOM');
    assert.equal(nar.querySelectorAll('.qa-refresh').length, 1, 'refresh button restored in DOM');
    assert.ok(toasts.some(t => /refresh|timeout/i.test(t)), 'failed refresh shows a toast with reason: ' + JSON.stringify(toasts));

    // 4. Stale campaign switch while refresh is in flight discards result cleanly
    const camp2Acts = ['Other Camp 1.', 'Other Camp 2.', 'Other Camp 3.'];
    callGM = function () {
      calls++;
      return new Promise(resolve => { releaseCall = () => resolve(JSON.stringify({ present: 'old', actions: ['Stale 1.', 'Stale 2.', 'Stale 3.'] })); });
    };
    const pStale = refreshSuggestions();
    campaignEpochBump();
    worldState.campId = 'camp-other';
    worldState.lastActions = camp2Acts.slice();
    const savesBefore = saveCount;
    releaseCall();
    await pStale;
    assert.deepEqual(worldState.lastActions, camp2Acts, 'stale refresh must never overwrite the newly opened campaign');
    assert.equal(saveCount, savesBefore, 'stale refresh must not save into the newly opened campaign');
  } finally {
    busy = false;
    callGM = origCallGM;
  }
});

(async function () {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; log('PASS #914/B61 ' + name); }
    catch (e) { failed++; err('FAIL #914/B61 ' + name + ': ' + e.message); }
  }
  log('#914/B61 refresh suggestions: ' + count + ' passed, ' + failed + ' failed');
  if (only && !count && !failed) { err('matched 0 tests'); process.exit(2); }
  process.exit(failed ? 1 : 0);
})();
