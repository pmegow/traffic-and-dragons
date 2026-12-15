// dev/tests-872-usage-units.js — #872 (the meter half): ONE unit for recorded usage. `in` is UNCACHED input for every provider,
// so `in + cacheRead` is the whole prompt (the unit UA13 declared at v1.280 and the OpenAI adapter keeps). The Gemini adapter
// stored promptTokenCount, which already holds the cached tokens, so the Usage modal divided cache reads by a total that counted
// them twice: the v1.1561 Silence playtest reused 36.7% of its turn input and the modal said 27%. The pricing table was written
// for the inclusive unit (cache reads at $0), which the normalized OpenAI adapter had turned into an undercount.
//   node dev/tests-872-usage-units.js [--only "<words of a test's name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const engine = require('./load-engine.js'); engine.loadEngine('game.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let passed = 0, ran = 0;
function test(name, fn) {
  if (only && name.indexOf(only) < 0) return;
  ran++;
  try { const r = fn(); if (r && typeof r.then === 'function') throw new Error('a test of this suite is synchronous'); passed++; console.log('PASS #872 ' + name); } catch (e) { process.exitCode = 1; console.error('FAIL #872 ' + name + ' — ' + e.stack); }
}
// One turn of the v1.1561 Silence playtest (the review's average prompt and its cached part), as Google reports it.
const TURN = { usageMetadata: { promptTokenCount: 36757, candidatesTokenCount: 200, cachedContentTokenCount: 23040 } };
// The whole playtest's turn input and cache reads (the review page's totals): 755,982 of 2,058,372 = 36.73%.
const SILENCE = { usageMetadata: { promptTokenCount: 2058372, candidatesTokenCount: 1000, cachedContentTokenCount: 755982 } };

test('gemini: `in` is the uncached input, never the whole prompt and never below zero', () => {
  const u = PROVIDERS.gemini.parseUsage(TURN);
  assert.equal(u.in, 13717, 'promptTokenCount holds the cached tokens; `in` must not');
  assert.equal(u.cacheRead, 23040);
  assert.equal(u.out, 200);
  assert.equal(u.cacheWrite, 0);
  assert.equal(u.in + u.cacheRead, 36757, 'in + cacheRead is the whole prompt');
  assert.equal(PROVIDERS.gemini.parseUsage({ usageMetadata: { promptTokenCount: 10, cachedContentTokenCount: 50 } }).in, 0, 'a cached count above the prompt is not a negative input');
  assert.equal(PROVIDERS.gemini.parseUsage({ usageMetadata: { promptTokenCount: 700, candidatesTokenCount: 5, thoughtsTokenCount: 7 } }).in, 700, 'no cache read: the whole prompt is uncached');
  assert.equal(PROVIDERS.gemini.parseUsage({ usageMetadata: { promptTokenCount: 700, candidatesTokenCount: 5, thoughtsTokenCount: 7 } }).out, 12, 'thinking tokens stay in the output');
});

test('one unit: every provider reports in + cacheRead as the whole prompt', () => {
  const raw = {
    anthropic: { usage: { input_tokens: 400, output_tokens: 9, cache_read_input_tokens: 600 } },
    gemini: { usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 9, cachedContentTokenCount: 600 } }
  };
  const openai = { usage: { prompt_tokens: 1000, completion_tokens: 9, prompt_tokens_details: { cached_tokens: 600 } } };
  let seen = 0;
  Object.keys(PROVIDERS).forEach(id => {
    const p = PROVIDERS[id]; if (typeof p.parseUsage !== 'function') return;
    const u = p.parseUsage(raw[id] || openai);
    assert.ok(u, id + ' read no usage from its own shape (add its raw shape to this test)');
    assert.equal(u.in, 400, id + ': `in` is the uncached input');
    assert.equal(u.cacheRead, 600, id);
    seen++;
  });
  assert.ok(seen >= 3, 'the provider table was not read: ' + seen);
});

test('the meter: the Silence playtest reads 37% of its turn input from cache, not 27%', () => {
  engine.makeTestWorld(); worldState.usage = blankUsage(); worldState.healthLog = [];
  recordUsage(PROVIDERS.gemini.parseUsage(SILENCE), 'turn', 'gemini-3.8-flash');
  const turn = worldState.usage.byKind.turn;
  assert.equal(turn.in + turn.cacheRead, 2058372, 'the bucket holds the whole prompt once');
  assert.equal(cacheShare(turn), 37);
  assert.equal(cacheShare({ in: 400, cacheRead: 600 }), 60);
  assert.equal(cacheShare({ in: 1000, cacheRead: 0 }), 0);
  assert.equal(cacheShare({ in: 0, cacheRead: 0 }), null, 'nothing recorded is no share, not 0%');
  assert.equal(cacheShare(null), null);
  const modal = read('ui-modals.js');
  assert.ok(modal.indexOf('cacheShare(tb)') >= 0, 'the Usage modal must print the shared helper\'s figure');
  assert.ok(modal.indexOf('tb.cacheRead/(tb.in+tb.cacheRead)') < 0, 'the Usage modal still computes its own share');
});

test('cost: a Gemini turn costs what it cost before (the whole prompt at the input rate, an upper bound)', () => {
  const cost = usageCost(PROVIDERS.gemini.parseUsage(TURN), 'gemini-3.8-flash');
  assert.ok(Math.abs(cost - (36757 * 0.75 + 200 * 3.75) / 1000000) < 1e-12, 'cost ' + cost);
});

test('cost: a cached OpenAI prompt is not priced at $0 (the whole prompt at the input rate, an upper bound)', () => {
  const u = PROVIDERS.openai.parseUsage({ usage: { prompt_tokens: 900, completion_tokens: 120, prompt_tokens_details: { cached_tokens: 600 } } });
  const cost = usageCost(u, 'gpt-5.6-sol');
  assert.ok(Math.abs(cost - (900 * 5 + 120 * 30) / 1000000) < 1e-12, 'cost ' + cost + ': 600 cached tokens must not be free');
});

test('the class: no pricing row prices a cache read at $0, and none above its input rate', () => {
  const rows = Object.keys(MODEL_PRICING);
  assert.ok(rows.length >= 6, 'the pricing table was not read');
  rows.forEach(id => {
    const p = MODEL_PRICING[id];
    assert.ok(p.cacheRead > 0, id + ' prices a cache read at $0: every adapter reports cached tokens apart from `in`, so they would be free');
    assert.ok(p.cacheRead <= p.in, id + ' prices a cache read above its input rate');
  });
});

test('the health dot: a Gemini turn through the server is judged by its whole prompt, cached part included', () => {
  const judge = CACHE_JUDGES['gemini-server'];
  assert.equal(judge.counts({ in: 400, cr: 30000 }), true, 'a turn that is nearly all cache read is still a turn to judge');
  assert.equal(judge.counts({ in: 13717, cr: 0 }), true);
  assert.equal(judge.counts({ in: 300, cr: 200 }), false, 'a small utility-sized call is not judged');
});

test('the operator console: a server row for Gemini (its input count holds the cached tokens) is priced once', () => {
  const html = read('admin_console.html');
  const m = /function summarizeUsage\(rows\)\{[\s\S]*?\n  \}\n/.exec(html);
  assert.ok(m, 'summarizeUsage was not found in admin_console.html');
  const summarizeUsage = new Function('MODEL_PRICING', m[0] + '\nreturn summarizeUsage;')(MODEL_PRICING);
  const one = summarizeUsage([{ provider: 'gemini', model: 'gemini-3.8-flash', tokIn: 100, tokOut: 0, cacheRead: 90, cacheWrite: 0, calls: 1 }]);
  assert.ok(Math.abs(one.usd - 100 * 0.75 / 1000000) < 1e-12, 'a 100-token prompt, 90 of it cached, is 100 tokens of input: ' + one.usd);
  assert.equal(one.tokens, 100);
  const claude = summarizeUsage([{ provider: 'anthropic', model: 'claude-sonnet-4-6', tokIn: 100, tokOut: 0, cacheRead: 300, cacheWrite: 0, calls: 1 }]);
  assert.ok(Math.abs(claude.usd - (100 * 3 + 300 * 0.3) / 1000000) < 1e-12, 'an Anthropic row keeps its own unit: ' + claude.usd);
  assert.equal(claude.tokens, 400);
});

// ── the trace (#872): what the server said of each turn's cache, and whether the stable prompt moved, with no prompt text ──
const SYS = { stable: 'RULES '.repeat(400), volatile: 'the scene' };

test('the trace: the cache outcome of a turn, the hash and length of the stable prompt, never its text', () => {
  const tr = cacheTraceOf(SYS, 'cached');
  assert.deepEqual(Object.keys(tr).sort(), ['cs', 'sh', 'sl']);
  assert.equal(tr.cs, 'cached'); assert.equal(tr.sl, 2400);
  assert.match(tr.sh, /^[0-9a-z]{1,7}$/, 'a short hash: ' + tr.sh);
  assert.equal(cacheTraceOf({ stable: SYS.stable, volatile: 'another scene' }, 'cached').sh, tr.sh, 'the scene does not move the hash');
  assert.notEqual(cacheTraceOf({ stable: SYS.stable + 'x', volatile: '' }, 'cached').sh, tr.sh, 'one more character of the stable half does');
  assert.equal(cacheTraceOf(SYS, 'cooldown').cs, 'cooldown'); assert.equal(cacheTraceOf(SYS, 'bypass').cs, 'bypass');
  assert.equal(cacheTraceOf(SYS, null).cs, undefined, 'no header (an own-key call): no word, the hash still');
  ['<script>alert(1)</script>', 'Cached and more words here', 'x'.repeat(40), '', 7, {}].forEach(bad => {
    assert.equal(cacheTraceOf(SYS, bad).cs, undefined, 'a header that is not one short lower-case word is not stored: ' + JSON.stringify(bad));
  });
  assert.equal(cacheTraceOf('a flat prompt', 'cached'), null, 'a prompt with no stable half has nothing to trace');
  assert.equal(JSON.stringify(tr).indexOf('RULES'), -1, 'no prompt text in the trace');
});

test('the trace: the health ring keeps it on a story turn alone, and the ring stays capped', () => {
  engine.makeTestWorld(); worldState.usage = blankUsage(); worldState.healthLog = []; worldState.turn = 4;
  recordUsage({ in: 13717, out: 200, cacheRead: 23040, cacheWrite: 0 }, 'turn', 'gemini-3.8-flash', 0, true, worldState, cacheTraceOf(SYS, 'cached'));
  recordUsage({ in: 900, out: 20, cacheRead: 0, cacheWrite: 0 }, 'actions', 'gemini-3.8-flash', 0, true, worldState, cacheTraceOf(SYS, 'bypass'));
  recordUsage({ in: 36757, out: 200, cacheRead: 0, cacheWrite: 0 }, 'turn', 'gemini-3.8-flash', 0, true, worldState);
  assert.equal(worldState.healthLog.length, 2, 'one entry per story turn');
  const he = worldState.healthLog[0];
  assert.equal(he.cs, 'cached'); assert.equal(he.sl, 2400); assert.equal(he.sh, cacheTraceOf(SYS, 'cached').sh); assert.equal(he.cr, 23040); assert.equal(he.gw, 1);
  assert.equal('cs' in worldState.healthLog[1], false, 'a turn with no trace keeps the old shape'); assert.equal('sh' in worldState.healthLog[1], false);
  for (let i = 0; i < HEALTH_LOG_CAP + 5; i++) recordUsage({ in: 1, out: 1, cacheRead: 0, cacheWrite: 0 }, 'turn', 'gemini-3.8-flash', 0, true, worldState, cacheTraceOf(SYS, 'cooldown'));
  assert.equal(worldState.healthLog.length, HEALTH_LOG_CAP);
  assert.equal(JSON.stringify(worldState.healthLog).indexOf('RULES'), -1, 'no prompt text reaches the save');
});

test('the trace: the transport hands the word the server sent to the ring, and a missing header is no word', () => {
  const src = read('api.js');
  assert.ok(/cache:\s*_cacheStatusHeader\(r\)/.test(src), '_fetchTextDeadline must return the header it read');
  assert.ok(src.indexOf('cacheTraceOf(sys,res.cache)') >= 0, 'callGM must hand the trace to recordUsage');
  assert.equal(_cacheStatusHeader({ headers: { get: n => (n === 'X-TND-Cache-Status' ? 'cooldown' : null) } }), 'cooldown');
  assert.equal(_cacheStatusHeader({ headers: { get: () => null } }), null);
  assert.equal(_cacheStatusHeader({}), null, 'a bare test response has no headers');
  assert.equal(_cacheStatusHeader({ headers: { get: () => { throw new Error('opaque'); } } }), null, 'a header that cannot be read never fails the turn');
});

test('the trace: a dead cache says what the server answered and whether the stable prompt moved', () => {
  const ring = (words, hashes) => words.map((w, i) => ({ t: i + 1, in: 36757, cr: 0, rag: null, prov: 'gemini', gw: 1, cs: w, sh: hashes ? hashes[i] : 'abc', sl: 2400 }));
  const line = hl => healthIndicators({ healthLog: hl, tagLog: [], transcript: [], questLog: [] }, { npcs: {} }).items.filter(x => x.id === 'cache')[0];
  let c = line(ring(['cooldown', 'cooldown', 'cooldown', 'bypass']));
  assert.equal(c.level, 'bad');
  assert.match(c.detail, /the server answered: cooldown 3, bypass 1/, c.detail);
  assert.match(c.detail, /the stable prompt did not change/, c.detail);
  c = line(ring(['cooldown', 'cooldown', 'cooldown', 'cooldown'], ['a', 'b', 'b', 'c']));
  assert.match(c.detail, /the stable prompt changed 2 times/, c.detail);
  c = line(ring([undefined, undefined, undefined, undefined]).map(e => { delete e.cs; delete e.sh; delete e.sl; return e; }));
  assert.equal(c.level, 'bad'); assert.equal(/the server answered/.test(c.detail), false, 'an older ring with no trace says what it said before: ' + c.detail);
  assert.equal(cacheTraceNote([]), '');
  assert.equal(cacheTraceNote(ring(['<b>x</b>'])), '', 'a word that is not a plain one is never printed');
});

test('the trace: dev/cache-trace.js prints the ring of a save as a table and says when it holds no trace', () => {
  const os = require('os'), cp = require('child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnd872-')), save = path.join(dir, 's.tnd');
  try {
    fs.writeFileSync(save, JSON.stringify({ worldState: { campName: 'Trace', turn: 3, healthLog: [
      { t: 1, in: 13717, cr: 23040, prov: 'gemini', gw: 1, cs: 'cached', sh: 'abc', sl: 2400 },
      { t: 2, in: 36757, cr: 0, prov: 'gemini', gw: 1, cs: 'cooldown', sh: 'abd', sl: 2401 },
      { t: 3, in: 36757, cr: 0, prov: 'gemini', gw: 1 }] } }));
    const out = cp.spawnSync('node', [path.join(__dirname, 'cache-trace.js'), save], { encoding: 'utf8' });
    assert.equal(out.status, 0, out.stderr);
    assert.match(out.stdout, /t1\s+13717\s+23040\s+63%\s+cached\s+abc\s+2400/, out.stdout);
    assert.match(out.stdout, /t2\s+36757\s+0\s+0%\s+cooldown\s+abd\s+2401\s.*STABLE CHANGED/, out.stdout);
    assert.match(out.stdout, /t3\s+36757\s+0\s+0%\s+-\s+-\s+-/, out.stdout);
    assert.equal(/t1 .*STABLE CHANGED/.test(out.stdout), false, 'the first traced turn has nothing to differ from');
    assert.match(out.stdout, /2 of 3 turns carry a trace; the stable prompt changed 1 time/, out.stdout);
    fs.writeFileSync(save, JSON.stringify({ worldState: { healthLog: [] } }));
    const none = cp.spawnSync('node', [path.join(__dirname, 'cache-trace.js'), save], { encoding: 'utf8' });
    assert.equal(none.status, 1); assert.match(none.stdout + none.stderr, /no story turn on the health ring/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

if (only && !ran) { console.error('matched 0 tests for ' + JSON.stringify(only)); process.exit(1); }
if (!process.exitCode) console.log('ALL GREEN — ' + passed + ' #872 usage unit assertions');
