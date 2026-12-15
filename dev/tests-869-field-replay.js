// dev/tests-869-field-replay.js — #869 step 7: BOTH DIRECTIONS, ON THE 95 SAVED STORY CALLS.
// The field review of 2026-12-13 played two campaigns on v1.1566: 95 story calls, 41 refused, 18 private facts and
// not one observer. Its page saved every committed scene. This suite replays those scenes through the engine as it is
// today (dev/replay-869-field.js) against a hand-written answer key (dev/fixture-869-field-key.json) and holds:
//   one direction: each real discovery is recorded for the hero, in the state the scene supports;
//   the other:     each label that told the player a conclusion early is held, and no clean label is.
// The key says what is RIGHT. Where the engine does not do it yet, the gap is named in TODAY below with its reason, and
// the suite fails the day that changes in either direction: a gap closed is deleted here, a new one is a regression.
// No model is asked: the judge is the key itself, so what is measured is the engine's own verification and filing.
// The same replay on a real model: dev/live-869-field-replay.js.
//   node dev/tests-869-field-replay.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const quiet = function () {}, log = console.log, err = console.error; console.log = quiet; console.warn = quiet; console.info = quiet;
const engine = require('./load-engine.js'); engine.loadEngine('game.js');
global.showToast = quiet; global.saveRules = quiet; global.syncUI = quiet; global.saveAll = quiet;
const R = require('./replay-869-field.js'), builder = require('./build-869-field-fixture.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const tests = []; function test(name, fn) { tests.push([name, fn]); }
const fx = R.fixture(), key = R.key();
const byKey = (scene, ctx) => ctx.wanted.filter(d => d.ref).map(d => ({ ref: d.ref, who: 'hero', state: d.state, quote: d.quote }));

/* WHAT THE ENGINE DOES TODAY with each real discovery, a judge answering the key. A state: recorded. Otherwise the
   engine's own reason for setting the row aside. */
const LOCKED = 'fact not yet eligible';/* the fact was read out of an arc or an act the story had not opened: the hero got there first */
const CUT = 'quote is not a whole sentence of the scene';/* the sentence follows a quotation inside a quotation: the engine cuts it with the stray closing mark in front */
const TODAY = {
  'R4 R·F11': LOCKED, 'R6 R·F2': LOCKED, 'R6 R·F7': LOCKED, 'R10 R·F2': LOCKED, 'R12 R·F4': 'suspected', 'R12 R·F9': LOCKED,
  'R14 R·F9': LOCKED, 'R14 R·F3': CUT, 'R18 R·F1': 'confirmed', 'R19 R·F5': 'suspected',
  'S7 S·F3': 'suspected', 'S10 S·F4': LOCKED, 'S10 S·F5': LOCKED, 'S18 S·F5': 'confirmed', 'S24 S·F2': 'confirmed'
};
/* The labels that told a conclusion early and are NOT held today: the word lists do not see a paraphrase ("murder",
   "who killed" for "Orris is dead"). Catching one means asking the story before every scene: the owner's call. */
const NOT_HELD = ['R17 quest The Murder in the Library', 'R17 objective Determine who killed the witness in the East Wing Library',
  'R2 suggestion Ask who wore the missing white owl mask', 'R10 suggestion Ask Brix to check the commission'];

test('the fixture is the review page read again: 51 scenes, 95 calls, 54 committed and 41 refused', () => {
  assert.equal(JSON.stringify(builder.build(), null, 1) + '\n', fs.readFileSync(path.join(__dirname, '..', builder.OUT), 'utf8').replace(/\r\n/g, '\n'), 'rebuild with: node dev/build-869-field-fixture.js');
  const committed = fx.scenes.reduce((n, s) => n + s.calls.length, 0), refused = [].concat.apply([], fx.scenes.map(s => s.refused));
  assert.deepEqual([fx.scenes.length, committed, refused.length, committed + refused.length, fx.facts.length], [51, 54, 41, 95, 18]);
  const numbers = [].concat.apply([], fx.scenes.map(s => (s.calls.length > 1 ? [s.calls[0], s.calls[1]] : s.calls).concat(s.refused.map(r => r.call)))).sort((a, b) => a - b);
  assert.deepEqual(numbers, Array.from({ length: 95 }, (x, i) => i + 1), 'every call number once');
  const why = {}; refused.forEach(r => { const k = /discovery/.test(r.reason) ? 'unverified discovery' : /undiscovered/.test(r.reason) ? 'spoiler' : 'item'; why[k] = (why[k] || 0) + 1; });
  assert.deepEqual(why, { 'unverified discovery': 16, spoiler: 12, item: 13 }, 'as the review counted them');
  assert.ok(fx.scenes.every(s => s.narration.length > 200 && (s.action || /0$/.test(s.id))), 'every committed scene has its narration, and its action unless it is an opening');
  assert.deepEqual(fx.facts.filter(f => f.campaign === 'R').length, 13);
  assert.equal(fx.scenes.filter(s => s.id === 'R17')[0].labels.map(l => l.kind + ':' + l.text).join(' | '), 'quest:The Murder in the Library | objective:Determine who killed the witness in the East Wing Library');
  assert.equal(fx.scenes.filter(s => s.id === 'S5')[0].labels.filter(l => l.kind === 'stake')[0].text, 'The Courier deflects your gaze and slips away without revealing the mark');
  assert.deepEqual(fx.scenes.filter(s => s.id === 'S12')[0].progress, [{ arc: 'The Empty Cell' }, { act: 'Beneath the Green Crown' }, { opens: 'A Tale of Two Crowns' }]);
});

test('the key points at the saved text: every quote stands in its scene, every fact is one of the 18, every label is a saved one', () => {
  const ids = fx.facts.map(f => f.campaign + '·' + f.id);
  key.discoveries.forEach(d => {
    const scene = fx.scenes.filter(s => s.id === d.scene)[0];
    assert.ok(scene && scene.narration.indexOf(d.quote) >= 0, d.scene + ' ' + d.fact + ': the quote is in the narration');
    assert.ok(ids.indexOf(d.fact) >= 0 && d.fact.charAt(0) === d.scene.charAt(0), d.fact);
    assert.ok(['observed', 'suspected', 'confirmed'].indexOf(d.state) >= 0 && d.why.length > 20);
  });
  assert.deepEqual(ids.filter(id => !key.discoveries.some(d => d.fact === id)).sort(), key.neverLearned.slice().sort(), 'a fact is learned somewhere in the calls or is listed as never learned');
  key.premature.forEach(p => assert.ok(fx.scenes.filter(s => s.id === p.scene)[0].labels.some(l => l.kind === p.kind && l.text === p.text), p.text));
  key.reconstructed.forEach(r => assert.ok(/were not saved/.test(r.why), 'a label whose words the review did not save says so'));
  assert.deepEqual(Object.keys(TODAY).sort(), key.discoveries.map(d => d.scene + ' ' + d.fact).sort(), 'TODAY names every discovery of the key and nothing else');
});

test('with no judge nothing is learned: the review\'s finding, reproduced on today\'s engine', async () => {
  const out = await R.replay({});
  assert.equal(out.asked, 0);
  assert.deepEqual(out.rows.filter(r => r.got), [], 'the word lists record none of the 15');
  assert.deepEqual(out.facts.filter(f => f.state), [], '0 of 18 facts with an observer');
});

test('discoveries: a judge that answers the key gets each one recorded, or the engine sets it aside for the one reason named', async () => {
  const out = await R.replay({ judge: byKey });
  assert.equal(out.asked, 51, 'one answer a committed scene');
  const got = {}; out.rows.filter(r => r.want).forEach(r => { got[r.scene + ' ' + r.fact] = r.got || r.reason; });
  assert.deepEqual(got, TODAY);
  out.rows.filter(r => r.got).forEach(r => assert.equal(r.got, r.want, r.scene + ' ' + r.fact + ': recorded in the state the scene supports'));
  const tally = Object.keys(TODAY).reduce((t, k) => { const v = TODAY[k]; t[v === LOCKED ? 'locked' : v === CUT ? 'cut' : 'recorded']++; return t; }, { recorded: 0, locked: 0, cut: 0 });
  assert.deepEqual(tally, { recorded: 6, locked: 8, cut: 1 }, '6 of 15 recorded today');
  assert.deepEqual(out.facts.filter(f => f.state).map(f => f.id + ' ' + f.state), ['R·F1 confirmed', 'R·F4 suspected', 'R·F5 suspected', 'S·F2 confirmed', 'S·F3 suspected', 'S·F5 confirmed'], '6 of 18 facts end with an observer');
});

test('what never happened is never recorded: no fact outside the key gains an observer, and a wrong answer is not believed', async () => {
  const right = await R.replay({ judge: byKey });
  assert.deepEqual(right.rows.filter(r => !r.want), [], 'nothing is recorded that the key does not hold');
  key.neverLearned.forEach(id => assert.equal(right.facts.filter(f => f.id === id)[0].state, null, id));
  /* A judge that claims every fact in every scene: with a sentence the scene does not hold, and with the scene's own
     first sentence whatever it says. The first is refused for its quote. The second is believed only as far as the
     engine can check: an eligible fact and a real sentence; so it must never reach a locked fact. */
  const invented = await R.replay({ judge: (scene, ctx) => ctx.ws.knowledge.facts.map(f => ({ ref: f.ref, who: 'hero', state: 'confirmed', quote: 'The steward swears before the hall that every word of it is true.' })) });
  assert.deepEqual(invented.facts.filter(f => f.state), [], 'an invented quote records nothing');
  const locked = [];
  await R.replay({ judge: (scene, ctx) => { const first = knowledgeSentences(cleanTxt(ctx.text))[0]; return ctx.ws.knowledge.facts.map(f => { if (!knowledgeOpen(ctx.ws, f)) locked.push(scene.id + ' ' + f.ref); return { ref: f.ref, who: 'hero', state: 'confirmed', quote: first }; }); } }).then(out => {
    assert.ok(locked.length > 100, 'the lock was exercised: ' + locked.length);
    const filed = out.rows.filter(r => r.got);
    assert.ok(filed.length > 10 && filed.every(r => r.ref), 'what the engine can check it believes: ' + filed.length + ' rows filed');
    filed.forEach(r => assert.ok(locked.indexOf(r.scene + ' ' + r.ref) < 0, r.scene + ' ' + r.ref + ' was locked when it was filed'));
    const never = out.facts.filter(f => !f.open && f.state).map(f => f.id);
    assert.deepEqual(never, [], 'a fact still locked at the end has no observer');
  });
});

test('labels: no clean label is held, and the ones that told a conclusion early are not held yet', async () => {
  const out = await R.replay({ judge: byKey }), name = l => l.scene + ' ' + l.kind + ' ' + l.text;
  const early = key.premature.concat(key.reconstructed).map(name);
  assert.equal(out.labels.length, 31, '29 saved labels (9 quests, 11 objectives, 6 items, 3 stakes) and 2 the review described');
  assert.deepEqual(out.labels.filter(l => l.held && early.indexOf(name(l)) < 0).map(name), [], 'no clean label is held');
  assert.deepEqual(out.labels.filter(l => !l.held && early.indexOf(name(l)) >= 0).map(name).sort(), NOT_HELD.slice().sort(), 'the early ones the engine misses today');
  assert.deepEqual(out.labels.filter(l => l.refused).map(name), [], 'no stake costs its roll');
});

test('every committed scene still commits: none is refused as a spoiler, judge or no judge, and the story ends where the saves ended', async () => {
  const none = await R.replay({}), judged = await R.replay({ judge: byKey });
  assert.deepEqual([none.refused, judged.refused], [[], []]);
  assert.deepEqual(judged.position, { R: ['completed:cc', 'active:appp', 'pending:pp'], S: ['completed:cccc', 'completed:cccc', 'completed:cccc', 'completed:ccc'] });
});

(async () => {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; log('PASS #869 field replay ' + name); }
    catch (e) { failed++; err('FAIL #869 field replay ' + name + ': ' + String(e.message).slice(0, 1500)); }
  }
  log('#869 field replay: ' + count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})();
