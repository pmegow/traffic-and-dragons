// dev/tests-818-connect-modal-browser.js — #818 (owner 2026-12-03: "I was trying to load a campaign, and it simply wouldn't
// work... turns out I wasn't 'connected'. We need a warning modal for that case which will allow the user to connect and
// login if needed. Make the modal general so if there's another usecase the work is already done").
// Load on a "Cloud only" campaign used to close the picker and say "Connect to server to load it" in a toast, which with
// a game on screen goes to the Console (#772): nothing appeared. ONE dialog now asks for the connection, signs in, and
// lets the action go on by itself. The real game page in headless Chrome; the adapter's door, the campaign fetch and
// the library are recorders, so no window opens and no server is reached.
//   node dev/tests-818-connect-modal-browser.js [--only "<test name>"]
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert/strict');
const { chromium } = require('./cdp-browser.js');
const root = path.resolve(__dirname, '..'), shots = process.env.CONNECT_SCREENSHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'tnd-818-connect-'));
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf' };
const GAME_SERVER = (/var TND_SERVER_URL = "([^"]+)";/.exec(fs.readFileSync(path.join(root, 'ui-campaigns.js'), 'utf8')) || [])[1];
function world() {
  const engine = require('./load-engine.js'); engine.loadEngine(); engine.makeTestWorld();
  worldState.campId = 'c818live'; worldState.campName = 'The campaign on screen'; worldState.turn = 5; memory.campId = 'c818live';
  return JSON.parse(JSON.stringify({ worldState: worldState, memory: memory }));
}
const tests = []; function test(name, fn) { tests.push([name, fn]); }

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const save = world(), browser = await chromium.launch({ headless: true }); let count = 0, failed = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
    const ageCalls = [], AGE_OK = { status: 200, contentType: 'application/json', body: '{"ageConfirmed":true,"ageConfirmedAt":"2026-12-30T00:00:00.000Z"}' }; let ageReply = AGE_OK;/* #910 */
    await ctx.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.hostname === 'srv910.test') { ageCalls.push({ path: u.pathname, method: r.request().method(), auth: r.request().headers().authorization || null, body: r.request().postData() }); return r.fulfill(ageReply); }/* #910: the server the age statement is posted to */
      if (u.hostname !== 'connect818.test') return r.abort();
      const file = path.resolve(root, '.' + decodeURIComponent(u.pathname)); if (!file.startsWith(root + path.sep)) return r.abort();
      try { return r.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }); } catch (e) { return r.fulfill({ status: 404, body: '' }); }
    });
    await ctx.addInitScript(() => { localStorage.setItem('tnd_ambient_enabled_v1', '0'); });
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://connect818.test/index.html');
    await page.waitForFunction(() => typeof showConnectModal === 'function' && typeof showGame === 'function' && typeof campLoad === 'function');
    await page.evaluate(s => {
      generateActions = function () {}; speakNarration = function () {}; processPendingCompanionSheets = function () {};
      worldState = s.worldState; memory = s.memory; sessionLog = []; migrateWorldState(worldState);
      document.getElementById('api-screen').style.display = 'none'; showGame(); syncUI();
      // the recorders: what the game asked of the adapter, in order
      window.__conn = false; window.__last = null; window.__stateErr = 'stopped by the test'; window.__log = []; window.__warns = [];
      var warn = console.warn; console.warn = function () { window.__warns.push([].join.call(arguments, ' ')); return warn.apply(console, arguments); };
      storageAdapter.isServerMode = function () { return window.__conn; }; storageAdapter.hasToken = function () { return window.__conn; };
      storageAdapter.lastLoginProvider = function () { return window.__last; };
      storageAdapter.loginWithServer = function (url, cb, provider) { window.__log.push('login:' + provider + '@' + url); window.__answer = cb; };
      storageAdapter.fetchAccount = function (cb) { if (cb) cb(null, { entitled: true }); };
      storageAdapter.syncCampaignList = function (cb) { window.__log.push('list'); cb(true); };
      storageAdapter.getCampaignState = function (id, cb) { window.__log.push('state:' + id); cb(window.__stateErr); };
      storageAdapter.listCharacterLibrary = function (cb) { window.__log.push('library'); cb('stopped by the test'); };
      campCloudPushSilent = function (id, cb) { window.__log.push('push:' + id); if (cb) cb(true); };
      updateServerUI = function () {}; snapshotActiveCamp = function () {};
    }, save);
    // a campaign the server holds and this device does not, and one this device alone holds
    const fresh = () => page.evaluate(() => {
      ['connect-modal', 'camp-modal', 'account-modal'].forEach(function (id) { var m = document.getElementById(id); if (m) m.remove(); });
      [].forEach.call(document.querySelectorAll('.tnd-toast'), function (t) { t.remove(); }); consoleClear();
      window.__conn = false; window.__last = null; window.__stateErr = 'stopped by the test'; window.__log = []; window.__warns = []; window.__answer = null; busy = false;
      setCampMeta([{ id: 'c818cloud', campName: 'The Cloud Campaign', charName: 'Mira', savedAt: Date.now() - 5000, onServer: true }, { id: 'c818local', campName: 'Only on this device', charName: 'Tam', savedAt: Date.now() - 9000, onServer: false }]);
      store.set(campSlotKey('c818local', 'ws'), JSON.stringify({ turn: 3 })); store.remove && store.remove(campSlotKey('c818cloud', 'ws'));
    });
    const dialog = () => page.evaluate(() => { const m = document.getElementById('connect-modal'); if (!m) return null; const box = m.firstChild.getBoundingClientRect(), d = m.querySelector('.btn-p'), r = d.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { title: document.getElementById('cn-title').textContent.replace(/^\S+\s/, ''), why: document.getElementById('cn-why').textContent, buttons: Array.from(m.querySelectorAll('button')).map(b => b.textContent.trim()), status: document.getElementById('cn-status').textContent, focusIn: m.contains(document.activeElement), focus: document.activeElement && document.activeElement.id, onTop: !!top && m.contains(top), fits: box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight, role: m.getAttribute('role') }; });
    const log = () => page.evaluate(() => window.__log.slice());
    const has = id => page.evaluate(id => !!document.getElementById(id), id);
    const popped = () => page.evaluate(() => [].map.call(document.querySelectorAll('.tnd-toast'), t => t.firstChild.textContent));
    const answer = (err, info) => page.evaluate(({ err, info }) => { if (!err) window.__conn = true; window.__answer(err, info); }, { err: err || null, info: info || { username: 'Mira Vale' } });
    const loadCloud = () => page.evaluate(() => { const b = Array.from(document.querySelectorAll('#camp-list button')).find(x => /campLoad\(/.test(x.getAttribute('onclick') || '') && /c818cloud/.test(x.getAttribute('onclick'))); if (!b) throw new Error('the cloud-only row has no Load button'); b.click(); });

    test('the owner\'s case: Load on a campaign this device has no copy of, not connected, opens the dialog over the picker and says why', async () => {
      await fresh(); await page.evaluate(() => showCampaignPicker()); assert.equal(await has('camp-modal'), true);
      assert.match(await page.evaluate(() => document.getElementById('camp-list').textContent), /Cloud only/, 'the picker lists the campaign as cloud only');
      await loadCloud(); const d = await dialog();
      assert.ok(d, 'the dialog opens'); assert.equal(d.title, 'Not connected'); assert.equal(d.why, 'This campaign is kept on the server, and this device has no copy of it. Sign in to load this campaign.');
      assert.deepEqual(d.buttons, ['×', 'Sign in with GitHub', 'Sign in with Google', 'Not now']); assert.deepEqual([d.focusIn, d.focus, d.onTop, d.fits, d.role], [true, 'cn-github', true, true, 'dialog'], 'the keyboard is on the first door, the dialog is on top and fits');
      assert.equal(await has('camp-modal'), true, 'the picker is still there under it'); assert.deepEqual(await log(), [], 'nothing was asked of the server');
      await page.screenshot({ path: path.join(shots, 'connect-desktop.png') });
    });

    test('a door signs in on the click, at the game\'s server, by the door pressed; then the load goes on by itself', async () => {
      assert.ok(GAME_SERVER, 'the game\'s server address was read');
      for (const [id, provider, label] of [['cn-google', 'google', 'Google'], ['cn-github', 'github', 'GitHub']]) {
        await fresh(); await page.evaluate(() => showCampaignPicker()); await loadCloud();
        const during = await page.evaluate(id => { document.getElementById(id).click(); return window.__log.slice(); }, id);
        assert.deepEqual(during, ['login:' + provider + '@' + GAME_SERVER], 'one call, inside the click (a window opened later is blocked on a phone)');
        assert.equal((await dialog()).status, 'Finish the ' + label + ' sign-in in the window that opened.');
        await answer(null); assert.equal(await dialog(), null, 'signed in: the dialog closes');
        // what a connect does first (the campaign list, then this device's own campaigns go up), and only then the action that asked
        assert.deepEqual(await log(), ['login:' + provider + '@' + GAME_SERVER, 'list', 'push:c818local', 'state:c818cloud'], 'the load is asked of the server, after the connect\'s own steps');
        assert.equal(await has('camp-modal'), false, 'the load itself closes the picker');
      }
    });

    test('a sign-in that fails says why in the dialog and leaves the doors; Not now and Escape close it, leave the picker and ask nothing', async () => {
      await fresh(); await page.evaluate(() => showCampaignPicker()); await loadCloud();
      await page.evaluate(() => document.getElementById('cn-github').click()); await answer('Popup blocked — allow popups for this site and try again.');
      let d = await dialog(); assert.ok(d, 'the dialog stays'); assert.equal(d.status, 'Popup blocked — allow popups for this site and try again.'); assert.equal(d.buttons.length, 4, 'the doors are still there');
      assert.deepEqual((await log()).filter(x => /^state|^list|^push/.test(x)), [], 'nothing went on'); assert.deepEqual(await popped(), [], 'and the reason is in the dialog, not in a popup beside it');
      await page.evaluate(() => document.getElementById('cn-google').click()); await answer({ code: 500 }); assert.equal((await dialog()).status, 'Server login failed.', 'an answer that is not words is still said');
      // a failure that lands after the dialog was closed is said the old way
      await page.evaluate(() => { document.getElementById('cn-github').click(); document.getElementById('cn-later').click(); }); assert.equal(await dialog(), null); assert.equal(await has('camp-modal'), true, 'Not now leaves the picker where it was');
      await answer('The server did not answer.'); assert.ok((await page.evaluate(() => consoleEntries().map(l => l.msg))).some(t => /Sign-in failed: The server did not answer\./.test(t)), 'a late failure is on record');
      // Escape: the dialog on top goes, the picker stays
      await fresh(); await page.evaluate(() => showCampaignPicker()); await loadCloud();
      await page.evaluate(() => document.getElementById('connect-modal').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
      assert.equal(await dialog(), null, 'Escape closes it'); assert.equal(await has('camp-modal'), true); assert.deepEqual(await log(), []);
      await loadCloud(); assert.ok(await dialog(), 'and Load asks again');
    });

    test('the door used last comes first; a session the server no longer takes opens the same dialog, and the load goes on after a new sign-in', async () => {
      await fresh(); await page.evaluate(() => { window.__last = 'google'; showCampaignPicker(); }); await loadCloud();
      const g = await dialog(); assert.deepEqual(g.buttons, ['×', 'Sign in with Google', 'Sign in with GitHub', 'Not now']); assert.equal(g.focus, 'cn-google', 'and has the keyboard');
      // connected as far as this device knows, and the server answers 401
      await fresh(); await page.evaluate(() => { window.__conn = true; window.__stateErr = 'HTTP 401'; campLoad('c818cloud'); });
      const d = await dialog(); assert.ok(d, 'the dialog opens on a 401'); assert.equal(d.title, 'Your sign-in has expired'); assert.equal(d.why, 'This campaign is kept on the server, and this device has no copy of it. Sign in again to load this campaign.');
      assert.deepEqual(await log(), ['state:c818cloud']);
      await page.evaluate(() => { window.__stateErr = 'stopped by the test'; document.getElementById('cn-github').click(); }); await answer(null);
      assert.equal(await dialog(), null); assert.deepEqual((await log()).filter(x => /^state/.test(x)), ['state:c818cloud', 'state:c818cloud'], 'the load is tried again with the new session');
      // any other failure of the fetch is not a sign-in matter
      await fresh(); await page.evaluate(() => { window.__conn = true; window.__stateErr = 'HTTP 503'; campLoad('c818cloud'); }); assert.equal(await dialog(), null, 'a 503 opens no sign-in');
    });

    test('the dialog is general: a use is a row of the table, connected it stands aside, and the other actions that need the server ask through it', async () => {
      await fresh();
      // connected: true, no dialog, and the action is the caller's to go on with
      let ran = await page.evaluate(() => { window.__conn = true; var n = 0, r = needConnection('library', function () { n++; }); return [r, n, !!document.getElementById('connect-modal')]; }); assert.deepEqual(ran, [true, 0, false]);
      // not connected: false, the dialog, in that use's own words; after the sign-in the action runs once
      ran = await page.evaluate(() => { window.__conn = false; window.__ran = 0; return needConnection('library', function () { window.__ran++; }); }); assert.equal(ran, false);
      assert.equal((await dialog()).why, 'The character library is kept with your account. Sign in to use the character library.');
      await page.evaluate(() => document.getElementById('cn-github').click()); await answer(null); assert.equal(await page.evaluate(() => window.__ran), 1, 'the action that asked ran once');
      // every row reads as a sentence
      const rows = await page.evaluate(() => Object.keys(CONNECT_USES).map(k => [k, CONNECT_USES[k].what, CONNECT_USES[k].why])); assert.ok(rows.length >= 5);
      for (const [k, what, why] of rows) { assert.match(why, /^[A-Z].*\.$/, k + ': why is a sentence'); assert.match(what, /^[a-z].*[^.]$/, k + ': what finishes "Sign in to …"'); }
      // a use with no row is said in general words, and said out loud on the console
      await fresh(); await page.evaluate(() => needConnection('no-such-use', function () {})); assert.equal((await dialog()).why, 'That needs your account. Sign in to do that.'); assert.ok((await page.evaluate(() => window.__warns)).some(w => /no row in CONNECT_USES for "no-such-use"/.test(w)), 'and warned');
      // the other actions: each opens the dialog in its own words, and goes on after the sign-in
      for (const [call, why, went] of [
        ['campRemoveLocal("c818local")', 'The cloud copy is what makes removing the local copy safe. Sign in to remove this device\'s copy.', null],
        ['campCloudPush("c818local")', 'The cloud copy is kept with your account. Sign in to push this campaign to the cloud.', 'push:c818local'],
        ['campCloudPull("c818cloud")', 'The cloud copy is kept with your account. Sign in to pull this campaign from the cloud.', 'state:c818cloud'],
        ['uploadPartyToLibrary()', 'The character library is kept with your account. Sign in to use the character library.', 'library'],
        ['showLibraryUpdateModal(worldState.character,function(){})', 'The character library is kept with your account. Sign in to use the character library.', 'library'],
        ['showLibraryReplaceModal(worldState.character,function(){})', 'The character library is kept with your account. Sign in to use the character library.', 'library']]) {
        await fresh(); await page.evaluate(c => { (0, eval)(c); }, call); const d = await dialog(); assert.ok(d, call + ' opens the dialog'); assert.equal(d.why, why, call);
        if (went) { await page.evaluate(() => document.getElementById('cn-github').click()); await answer(null); const after = (await log()).slice(3); assert.ok(after.indexOf(went) >= 0, call + ' goes on after the sign-in: ' + JSON.stringify(await log())); }
      }
    });

    test('a campaign this device holds loads without asking; the plain Connect still ends at the picker and says a failure as before', async () => {
      await fresh(); const went = await page.evaluate(() => { var took = null, was = switchToCampaign; switchToCampaign = function (id) { took = id; return false; }; campLoad('c818local'); switchToCampaign = was; return took; });
      assert.equal(went, 'c818local', 'a local campaign is loaded from this device'); assert.equal(await dialog(), null, 'and no dialog asks for a connection');
      await fresh(); await page.evaluate(() => connectToServer('github')); await answer(null); assert.equal(await has('camp-modal'), true, 'Connect ends at the campaign picker'); assert.deepEqual(await log(), ['login:github@' + GAME_SERVER, 'list', 'push:c818local', 'list'], 'the steps of a connect, then the picker reads the list for itself');
      await fresh(); await page.evaluate(() => connectToServer('github')); await answer('Popup blocked.'); assert.equal(await has('camp-modal'), false); assert.equal(await dialog(), null);
      assert.ok((await page.evaluate(() => consoleEntries().map(l => l.msg))).some(t => /Popup blocked\./.test(t)), 'the plain Connect says its failure as before');
    });

    test('on a phone the dialog fits the screen and its doors are a thumb high', async () => {
      await page.setViewportSize({ width: 375, height: 812 });
      try {
        await fresh(); await page.evaluate(() => showCampaignPicker()); await loadCloud(); const d = await dialog(); assert.deepEqual([d.fits, d.onTop], [true, true]);
        assert.ok((await page.evaluate(() => Array.from(document.querySelectorAll('#connect-modal .btn-p,#cn-later')).map(b => b.getBoundingClientRect().height))).every(h => h >= 34), 'doors and Not now are tall enough'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.screenshot({ path: path.join(shots, 'connect-phone.png') });
      } finally { await page.setViewportSize({ width: 1280, height: 800 }); }
    });

    // ── #910: the age statement's dialog (owner rulings 2026-12-30). The REAL adapter posts to a server this suite answers. ──
    const ageFresh = account => page.evaluate(a => {
      ['age-modal', 'connect-modal', 'camp-modal', 'account-modal'].forEach(function (id) { var m = document.getElementById(id); if (m) m.remove(); });
      [].forEach.call(document.querySelectorAll('.tnd-toast'), function (t) { t.remove(); }); consoleClear(); window.__warns = [];
      serverAccount = a; localStorage.setItem('tnd_server_url_v1', 'http://srv910.test'); localStorage.setItem('tnd_server_tok_v1', 'tok910'); storageAdapter.reloadSession();
    }, account).then(() => { ageCalls.length = 0; ageReply = AGE_OK; });
    const ageDialog = () => page.evaluate(() => { const all = document.querySelectorAll('#age-modal'), m = all[0]; if (!m) return null; const ok = document.getElementById('ag-ok'), box = m.firstChild.getBoundingClientRect(), r = ok.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { count: all.length, title: document.getElementById('ag-title').textContent, why: document.getElementById('ag-why').textContent, label: m.querySelector('label').textContent.trim(), ticked: document.getElementById('ag-box').checked, boxOff: document.getElementById('ag-box').disabled, okOff: ok.disabled, status: document.getElementById('ag-status').textContent, buttons: Array.from(m.querySelectorAll('button')).map(b => b.textContent.trim()), focusOn: document.activeElement && document.activeElement.id, onTop: m.contains(top), fits: box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight }; });
    const ask = () => page.evaluate(() => ageStatementAsk());
    const said = () => page.evaluate(() => consoleEntries().map(l => l.msg).concat([].map.call(document.querySelectorAll('.tnd-toast'), t => t.firstChild.textContent)));

    test('#910 the age dialog: an account with no statement is asked; Continue waits for the box; the answer is posted and the dialog goes', async () => {
      await ageFresh({ entitled: true, ageConfirmed: false }); assert.equal(await ask(), true, 'the statement is owed');
      let d = await ageDialog(); assert.ok(d, 'the dialog is open');
      assert.deepEqual([d.title, d.label, d.buttons, d.ticked, d.okOff], ['One thing before you play', 'I am 18 or older', ['Continue', 'Not now'], false, true], 'the same words as the sign-up page, unticked, Continue waiting');
      assert.match(d.why, /for adults/); assert.match(d.why, /campaigns and saves are untouched/); assert.deepEqual([d.focusOn, d.onTop, d.fits], ['ag-box', true, true], 'the keyboard starts on the box; the dialog is on top and on screen');
      await page.evaluate(() => document.getElementById('ag-ok').click()); assert.deepEqual(ageCalls, [], 'Continue without the box sends nothing');
      assert.equal(await ask(), true); assert.equal((await ageDialog()).count, 1, 'asking again while it is open opens no second one');
      await page.locator('#ag-box').click(); d = await ageDialog(); assert.deepEqual([d.ticked, d.okOff], [true, false], 'ticking the box frees Continue');
      await page.locator('#ag-ok').click(); await page.waitForFunction(() => !document.getElementById('age-modal'));
      assert.deepEqual(ageCalls, [{ path: '/api/account/age', method: 'POST', auth: 'Bearer tok910', body: '{"adult":true}' }], 'one POST, the statement in so many words, as this account');
      assert.equal(await page.evaluate(() => serverAccount.ageConfirmed), true, 'the account in hand has it'); assert.equal(await ask(), false, 'and is not asked again'); assert.equal(await ageDialog(), null);
      assert.ok((await said()).some(t => /Thank you\. You can keep playing\./.test(t)), 'the player is told: ' + JSON.stringify(await said()));
    });

    test('#910 the age dialog: an answer that could not be saved is said in the dialog, which stays open for another try', async () => {
      for (const [reply, why] of [[{ status: 500, contentType: 'application/json', body: '{"error":"down"}' }, /could not be saved: HTTP 500\. Try again\./], [{ status: 200, contentType: 'application/json', body: '{}' }, /could not be saved: the server did not confirm the statement\. Try again\./]]) {
        await ageFresh({ entitled: true, ageConfirmed: false }); ageReply = reply; await ask(); await page.locator('#ag-box').click(); await page.locator('#ag-ok').click();
        await page.waitForFunction(() => /could not be saved/.test((document.getElementById('ag-status') || {}).textContent || ''));
        const d = await ageDialog(); assert.match(d.status, why); assert.deepEqual([d.ticked, d.boxOff, d.okOff], [true, false, false], 'the box and Continue are live again');
        assert.equal(await page.evaluate(() => serverAccount.ageConfirmed), false, 'nothing is assumed'); assert.ok((await page.evaluate(() => window.__warns)).some(w => /\[age\]/.test(w)), 'and it is on the console');
        ageReply = AGE_OK; await page.locator('#ag-ok').click(); await page.waitForFunction(() => !document.getElementById('age-modal')); assert.equal(ageCalls.length, 2, 'the second try goes through');
      }
    });

    test('#910 the age dialog: nobody else is asked; Not now closes it and the next ask opens it again; it fits a phone', async () => {
      for (const account of [{ entitled: true, ageConfirmed: true }, { entitled: true }, { entitled: false, reason: 'none' }, null]) { await ageFresh(account); assert.equal(await ask(), false, JSON.stringify(account)); assert.equal(await ageDialog(), null, 'no dialog for ' + JSON.stringify(account)); }
      await ageFresh({ entitled: true, ageConfirmed: false }); await ask(); await page.locator('#ag-later').click(); assert.equal(await ageDialog(), null, 'Not now closes it'); assert.deepEqual(ageCalls, [], 'and records nothing');
      assert.equal(await page.evaluate(() => serverAccount.ageConfirmed), false); assert.equal(await ask(), true); assert.ok(await ageDialog(), 'the next ask opens it again');
      await page.setViewportSize({ width: 375, height: 812 });
      try { await ageFresh({ entitled: true, ageConfirmed: false }); await ask(); const d = await ageDialog(); assert.deepEqual([d.fits, d.onTop], [true, true]); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await page.screenshot({ path: path.join(shots, 'age-phone.png') }); }
      finally { await page.setViewportSize({ width: 1280, height: 800 }); await page.evaluate(() => { var m = document.getElementById('age-modal'); if (m) m.remove(); }); }
    });

    for (const [name, fn] of tests) {
      if (only && name !== only) continue;
      const seen = errors.length;
      try { await fn(); assert.deepEqual(errors.slice(seen), [], 'no page error'); count++; console.log('PASS #818 connect ' + name); }
      catch (e) { failed++; console.error('FAIL #818 connect ' + name + ': ' + e.message); }
    }
  } finally { await browser.close(); }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})().catch(e => { console.error('FAIL #818 connect: ' + e.stack); process.exit(1); });
