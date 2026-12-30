// dev/tests-910-age-statement.js — #910 (owner rulings 2026-12-30: "let's do the age verification on signup", as a
// checkbox; an account with no statement is asked once, and is served no turns or pictures until it answers).
// The image provider's terms make the operator answerable for every player being 18 or older, and the game's only
// "18+" was a checkbox on the device that the server never saw. The statement, "I am 18 or older", is made on the
// sign-up page and recorded by the server; the game asks an account that has none. These are the rules a machine can
// hold without a browser; the dialog itself is in dev/tests-818-connect-modal-browser.js (the "#910" tests).
//   node dev/tests-910-age-statement.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm'), engine = require('./load-engine.js'); engine.loadEngine();
const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const tests = []; function test(name, fn) { tests.push([name, fn]); }

// ── the game's side ──────────────────────────────────────────────────────────────────────────────────────────────
// the picture doors, with the adapter, the account and the network as recorders
function doors(account, key) {
  const sent = [], asked = [];
  global.falKey = key || ''; global.gmRouting = 'server'; global.serverAccount = account;
  storageAdapter.isServerMode = () => true; storageAdapter.authHeader = () => ({ Authorization: 'Bearer t' }); storageAdapter.getServerUrl = () => 'https://srv.test';
  global.fetch = (url, o) => { sent.push(String(url)); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ status_url: 's', response_url: 'r', status: 'COMPLETED', images: [] }), text: () => Promise.resolve('') }); };
  global.ageStatementAsk = () => { asked.push(1); return true; };
  return { sent, asked };
}

test('the statement is owed only on an explicit no from the server', () => {
  assert.equal(ageStatementOwed({ entitled: true, ageConfirmed: false }), true);
  for (const a of [{ entitled: true, ageConfirmed: true }, { entitled: true }, { ageConfirmed: null }, { ageConfirmed: 0 }, { ageConfirmed: 'false' }, null, undefined])
    assert.equal(ageStatementOwed(a), false, 'not owed: ' + JSON.stringify(a) + ' (a server that predates the statement sends no field)');
  assert.equal(AGE_STATEMENT_LABEL, 'I am 18 or older');
});

test('a turn refused for the statement is said in its own words, never as a missing subscription or a sign-in', () => {
  const said = gmServerRefusalMessage(402, { error: 'subscription', reason: 'age' });
  assert.equal(said, AGE_REFUSAL_TEXT); assert.match(said, /18 or older/); assert.match(said, /your story is safe/);
  assert.ok(!/key|401|subscription|operator/i.test(said), 'not auth-shaped and not about access: ' + said);
  assert.notEqual(gmServerRefusalMessage(402, { reason: 'none' }), said); assert.notEqual(gmServerRefusalMessage(402, { reason: 'lapsed' }), said);
  assert.match(gmServerRefusalMessage(401, { reason: 'age' }), /sign-in has expired/, 'an expired sign-in is still said as one');
});

test('a picture on the operator\'s account waits for the statement: no request leaves, the player is asked', async () => {
  let d = doors({ entitled: true, ageConfirmed: false });
  await assert.rejects(() => falFetch('fal-ai/nano-banana-2', { prompt: 'p' }), e => e.message === AGE_REFUSAL_TEXT);
  await assert.rejects(() => falQueueRender('bytedance/seedream/v5/pro/text-to-image', { prompt: 'p' }), e => e.message === AGE_REFUSAL_TEXT);
  assert.deepEqual(d.sent, [], 'nothing was sent'); assert.equal(d.asked.length, 2, 'each refusal asks');
  assert.ok(falFetch('x', {}) instanceof Promise, 'the door still answers with a promise, as its callers expect');
});

test('a picture is sent as before for an account that has made it, a server that predates it, and a player on their own key', async () => {
  for (const account of [{ entitled: true, ageConfirmed: true }, { entitled: true }]) {
    const d = doors(account); const r = await falFetch('fal-ai/nano-banana-2', { prompt: 'p' });
    assert.equal(r.ok, true); assert.deepEqual(d.sent, ['https://srv.test/api/render/fal-ai/nano-banana-2']); assert.deepEqual(d.asked, []);
  }
  const own = doors({ entitled: true, ageConfirmed: false }, 'own-fal-key'); await falFetch('fal-ai/nano-banana-2', { prompt: 'p' });
  assert.deepEqual(own.sent, ['https://fal.run/fal-ai/nano-banana-2'], 'their own key, their own account with the provider'); assert.deepEqual(own.asked, []);
});

test('the adapter posts the statement in so many words, takes only a confirmation for a yes, and asks after every account readout', () => {
  const s = read('storage-adapter.js'), a = s.indexOf('function confirmAge(cb) {'), fn = s.slice(a, s.indexOf('\n  }\n', a));
  assert.ok(a > 0, 'confirmAge exists');
  assert.ok(fn.indexOf('_apiJson("/api/account/age", "POST", { adult: true }, function(err, data) {') > 0, 'POST /api/account/age {adult:true}');
  assert.ok(fn.indexOf('if (!err && !(data && data.ageConfirmed === true)) err = "the server did not confirm the statement";') > 0, 'a reply that does not confirm it is a failure');
  assert.ok(fn.indexOf('serverAccount.ageConfirmed = true;') > fn.indexOf('the server did not confirm'), 'the account in hand is marked only after that');
  assert.ok(fn.indexOf('if (cb) cb(err || null, data);') > 0, 'and the caller is told either way');
  assert.ok(s.indexOf('    confirmAge:            confirmAge,') > 0, 'exported');
  const f = s.indexOf('function fetchAccount(cb) {'), ff = s.slice(f, s.indexOf('\n  }\n', f));
  assert.ok(ff.indexOf('if (!err && data && typeof ageStatementAsk === "function") ageStatementAsk();') > 0, 'every readout that arrives asks when the statement is owed');
  assert.ok(ff.indexOf('ageStatementAsk();') > ff.indexOf('serverAccount = data;'), 'after the account in hand is the one just read');
});

// ── the sign-up page ─────────────────────────────────────────────────────────────────────────────────────────────
function page(connected) {
  const elements = {}, warns = [], calls = []; let seq = 0;
  const get = id => elements[id] || (elements[id] = { hidden: false, disabled: false, textContent: '', checked: false, addEventListener() {} });
  const adapter = { isServerMode: () => connected, fetchAccount: cb => { calls.push('account'); adapter.identity = cb; },
    loginWithServer: (url, cb, provider) => { calls.push('login:' + provider); adapter.login = err => { if (!err) connected = true; cb(err); }; },
    logoutFromServer: cb => { calls.push('logout'); connected = false; adapter.logout = cb; }, confirmAge: cb => { calls.push('age'); adapter.age = cb; } };
  const box = { document: { getElementById: get }, storageAdapter: adapter, console: { warn: (...a) => warns.push(a.join(' ')) }, window: { addEventListener() {} }, setTimeout: () => ++seq, clearTimeout() {} };
  vm.createContext(box);
  for (const m of read('signup.html').matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) if (m[1].trim()) vm.runInContext(m[1], box);
  return { el: get, adapter, calls, warns, seam: box.window.__signupTest };
}
const ME = extra => Object.assign({ username: 'Mira', entitled: false }, extra);

test('sign-up: without the statement nothing goes on, and the page says why', () => {
  for (const connected of [false, true]) {
    const p = page(connected); p.seam.confirmSignup();
    assert.deepEqual(p.calls, [], 'no account is checked and no provider is asked'); assert.equal(p.el('invitation').hidden, false, 'still at the question');
    assert.equal(p.el('providers').hidden, true); assert.equal(p.el('account').hidden, true);
    assert.match(p.el('status').textContent, /I am 18 or older/); assert.match(p.el('status').textContent, /for adults/); assert.deepEqual(p.warns, [], 'guidance, not an error');
    p.seam.signIn('google'); assert.deepEqual(p.calls, [], 'and the provider door stays shut');
    p.el('signup-adult').checked = true; p.seam.confirmSignup(); assert.equal(p.el('invitation').hidden, true, 'with the statement the page goes on');
  }
  const h = read('signup.html');
  assert.ok(h.indexOf('<label class="age" for="signup-adult"><input id="signup-adult" type="checkbox"> <span>I am 18 or older</span></label>') > h.indexOf('<div id="invitation">'), 'the box is on the page, unticked, with its words');
  assert.ok(h.indexOf('id="signup-adult"') < h.indexOf('id="signup-confirm"'), 'above the affirmative choice');
});

test('sign-up: an account with no statement on the server has it recorded before it is shown as requested or ready', () => {
  for (const entitled of [false, true]) {
    const p = page(true); p.el('signup-adult').checked = true; p.seam.confirmSignup(); p.adapter.identity(null, ME({ entitled, ageConfirmed: false }));
    assert.deepEqual(p.calls, ['account', 'age'], 'the statement is sent'); assert.equal(p.el('account').hidden, true, 'not shown yet');
    assert.match(p.el('status').textContent, /18 or older/);
    p.adapter.age(null, { ageConfirmed: true });
    assert.equal(p.el('account').hidden, false); assert.equal(p.el('account-name').textContent, 'Mira'); assert.equal(p.el('account-home').hidden, !entitled);
    assert.equal(p.el('heading').textContent, entitled ? 'You’re signed in' : 'Account requested — awaiting access');
  }
});

test('sign-up: a statement that could not be recorded is said, and the account is not shown as ready', () => {
  const p = page(true); p.el('signup-adult').checked = true; p.seam.confirmSignup(); p.adapter.identity(null, ME({ entitled: true, ageConfirmed: false }));
  p.adapter.age('HTTP 500');
  assert.equal(p.el('account').hidden, true); assert.equal(p.el('account-home').hidden, true); assert.equal(p.el('recovery').hidden, false, 'the retry is offered');
  assert.match(p.el('status').textContent, /Could not record that you are 18 or older: HTTP 500/); assert.equal(p.warns.length, 1, 'and on the console');
  p.seam.refresh(); p.adapter.identity(null, ME({ entitled: true, ageConfirmed: false })); assert.deepEqual(p.calls, ['account', 'age', 'account', 'age'], 'Try again sends it again');
});

test('sign-up: an account that has made it, and a server that predates it, are shown as before with nothing sent', () => {
  for (const extra of [{ ageConfirmed: true }, {}]) {
    const p = page(true); p.el('signup-adult').checked = true; p.seam.confirmSignup(); p.adapter.identity(null, ME(Object.assign({ entitled: true }, extra)));
    assert.deepEqual(p.calls, ['account']); assert.equal(p.el('account').hidden, false); assert.equal(p.el('account-home').hidden, false);
  }
});

test('sign-up: signing out clears the statement, so another account makes its own', () => {
  const p = page(true); p.el('signup-adult').checked = true; p.seam.confirmSignup(); p.adapter.identity(null, ME({ entitled: true, ageConfirmed: true }));
  p.seam.signOut(); p.adapter.logout(null);
  assert.equal(p.el('signup-adult').checked, false); assert.equal(p.el('invitation').hidden, false);
  p.seam.confirmSignup(); assert.equal(p.el('invitation').hidden, false, 'and the next one is asked');
});

(async () => {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #910 age ' + name); } catch (e) { failed++; console.error('FAIL #910 age ' + name + ': ' + e.message); }
  }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})();
