// dev/tests-811-designer-signin-browser.js — the Blueprint Designer OPENS THE SIGN-IN ITSELF (#811, owner 2026-12-01, the
// phone: "it's asking me to sign in and reload the page. Rather than that... rig it so it just opens the sign in modal").
// A page that is not signed in used to print "Sign in from the game, then reload this page"; every such refusal now opens
// one dialog with the two doors, and a door signs in on the click through the adapter the game uses. No reload.
// The real page in headless Chrome through dev/cdp-browser.js, signed out; the adapter's door is replaced by a recorder,
// so no window opens and no server is reached.
//   node dev/tests-811-designer-signin-browser.js [--only "<test name>"]
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium } = require('./cdp-browser.js');
const root = path.resolve(__dirname, '..'), shots = process.env.SIGNIN_SCREENSHOTS || path.join(root, 'testRuns/designer-signin-811');
fs.mkdirSync(shots, { recursive: true });
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const SILENCE = JSON.parse(fs.readFileSync(path.join(root, 'samples/the_silence_between_leaves.blueprint'), 'utf8'));
const GAME_SERVER = (/var TND_SERVER_URL = "([^"]+)";/.exec(fs.readFileSync(path.join(root, 'ui-campaigns.js'), 'utf8')) || [])[1];
const tests = []; function test(name, fn) { tests.push([name, fn]); }

(async () => {
  const browser = await chromium.launch({ headless: true }); let count = 0, failed = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, serviceWorkers: 'block' });
    await ctx.route('**/*', async route => {
      const u = new URL(route.request().url()); if (u.hostname !== 'signin.test') return route.abort();
      const file = path.resolve(root, '.' + decodeURIComponent(u.pathname)); if (!file.startsWith(root + path.sep)) return route.abort();
      try { return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }); }
      catch (e) { return route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing' }); }
    });
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://signin.test/blueprint-designer.html'); await page.waitForFunction(() => window.__bpdTest);
    // The adapter's door, recorded: what it was called with, and the answer it is owed. The account read after a sign-in is recorded too.
    await page.evaluate(() => {
      window.__doors = []; window.__accountReads = 0; window.__signedIn = false;
      storageAdapter.loginWithServer = function (url, cb, provider) { window.__doors.push({ url: url, provider: provider }); window.__answer = cb; };
      var was = storageAdapter.isServerMode; storageAdapter.isServerMode = function () { return window.__signedIn || was(); };
      storageAdapter.fetchAccount = function (cb) { window.__accountReads++; if (cb) cb(null, { isAdmin: false, entitled: true }); };
    });
    const fresh = () => page.evaluate(b => { var m = document.getElementById('designer-signin-modal'); if (m) m.remove(); window.__doors = []; window.__accountReads = 0; window.__signedIn = false; window.__answer = null; __bpdTest.load(b); setStatus('', ''); }, SILENCE);
    const dialog = () => page.evaluate(() => { var m = document.getElementById('designer-signin-modal'); if (!m) return null; return { why: document.getElementById('dsi-why').textContent, doors: Array.from(m.querySelectorAll('button')).map(b => b.textContent), status: document.getElementById('dsi-status').textContent, focus: document.activeElement && document.activeElement.id }; });
    const line = () => page.evaluate(() => ({ text: document.getElementById('statusline').textContent, cls: document.getElementById('statusline').className }));
    const DOORS = ['Sign in with GitHub', 'Sign in with Google', 'Not now'];

    test('the library asks a page that is not signed in to sign in here: Save to My Library, Load from Library, Publish to Catalog', async () => {
      for (const id of ['btn-publish', 'btn-library']) {
        await fresh(); await page.evaluate(id => document.getElementById(id).click(), id);
        const d = await dialog(), l = await line(); assert.ok(d, id + ' opens the sign-in'); assert.deepEqual(d.doors, DOORS, id);
        assert.match(d.why, /library/i, id + ': the dialog says what the sign-in is for'); assert.equal(d.focus, 'dsi-github', 'the keyboard is in the dialog');
        assert.doesNotMatch(l.text + d.why, /reload|from the game/i, id + ': nothing sends the author to the game or to a reload: ' + l.text); assert.equal(l.cls, 'err');
        assert.equal(await page.evaluate(() => !!document.getElementById('lib-modal')), false, 'the library is not opened signed out');
      }
      await fresh(); await page.evaluate(() => openCatalogPublish()); assert.ok(await dialog(), 'Publish to Catalog opens the sign-in');
    });

    test('an AI action and a portrait ask too, when the page has no key of its own', async () => {
      await fresh();
      assert.equal(await page.evaluate(() => { providerKeys = {}; apiKey = ''; return llmReady(); }), false);
      let d = await dialog(), l = await line(); assert.ok(d, 'an AI action opens the sign-in'); assert.match(d.why, /AI/); assert.doesNotMatch(l.text, /reload this page|sign in from the game/i, l.text);
      await fresh(); await page.evaluate(() => { window.__fal = falAvailable; falAvailable = function () { return false; }; });
      try {
        await page.evaluate(() => renderMissingDesignerPortraits()); d = await dialog(); l = await line();
        assert.ok(d, 'Render all missing portraits opens the sign-in'); assert.match(d.why, /Portraits/); assert.match(l.text, /Sign in.*image key/); assert.doesNotMatch(l.text, /from the game/);
        await fresh(); const one = await page.evaluate(() => generateDesignerPortrait('creature', bp.creatures[0], null, {})); d = await dialog();
        assert.equal(one.status, 'failed'); assert.match(one.reason, /Sign in.*image key/); assert.ok(d, 'one portrait opens the sign-in'); assert.ok(await page.evaluate(() => !!bp.creatures[0]), 'the fixture has a creature');
        await fresh(); await page.evaluate(() => generateDesignerPortrait('creature', bp.creatures[0], null, { quiet: true })); assert.equal(await dialog(), null, 'a quiet call (one of a batch) opens nothing');
      } finally { await page.evaluate(() => { falAvailable = window.__fal; }); }
    });

    test('a door signs in on the click, at the game\'s server, by the door pressed; the dialog closes, the account is read, and the library works without a reload', async () => {
      assert.ok(GAME_SERVER, 'the game\'s server address was read from ui-campaigns.js');
      for (const [id, provider] of [['dsi-google', 'google'], ['dsi-github', 'github']]) {
        await fresh(); await page.evaluate(() => document.getElementById('btn-publish').click());
        // the adapter is called INSIDE the click: a window opened later is blocked on a phone
        const during = await page.evaluate(id => { document.getElementById(id).click(); return window.__doors.slice(); }, id);
        assert.deepEqual(during, [{ url: GAME_SERVER, provider: provider }], id + ': one call, in the click, at the game\'s server');
        assert.match((await dialog()).status, new RegExp('Finish the ' + (provider === 'google' ? 'Google' : 'GitHub') + ' sign-in'));
        await page.evaluate(() => { window.__signedIn = true; window.__answer(null, { username: 'Mira Vale' }); });
        assert.equal(await dialog(), null, 'the dialog closes on a sign-in'); const l = await line();
        assert.match(l.text, /Signed in as Mira Vale/); assert.equal(l.cls, 'ok'); assert.ok(await page.evaluate(() => window.__accountReads) >= 1, 'the account is read once the session lands');
        assert.equal(await page.evaluate(() => cloudReady()), true, 'the library is ready on the same page'); assert.equal(await dialog(), null, 'and asks for nothing more');
      }
    });

    test('a sign-in that fails says why in the dialog and leaves the doors there', async () => {
      await fresh(); await page.evaluate(() => document.getElementById('btn-publish').click());
      await page.evaluate(() => { document.getElementById('dsi-google').click(); window.__answer('Popup blocked — allow popups for this site and try again.'); });
      let d = await dialog(); assert.ok(d, 'the dialog stays'); assert.equal(d.status, 'Popup blocked — allow popups for this site and try again.'); assert.deepEqual(d.doors, DOORS);
      assert.equal(await page.evaluate(() => cloudReady.toString().length > 0 && !storageAdapter.isServerMode()), true, 'nothing is signed in');
      await page.evaluate(() => { document.getElementById('dsi-github').click(); }); assert.equal(await page.evaluate(() => window.__doors.length), 2, 'a door can be pressed again');
      // an answer that is not words is still said
      await page.evaluate(() => window.__answer({ code: 500 })); d = await dialog(); assert.equal(d.status, 'The sign-in failed.');
      // a failure that lands after the dialog was closed is said on the page's own line
      await page.evaluate(() => { document.getElementById('dsi-x').click(); window.__answer('The server did not answer.'); });
      assert.equal(await dialog(), null); const l = await line(); assert.equal(l.text, 'Sign-in failed: The server did not answer.'); assert.equal(l.cls, 'err');
    });

    test('Not now and Escape close it and sign nothing in', async () => {
      await fresh(); await page.evaluate(() => document.getElementById('btn-publish').click()); await page.evaluate(() => document.getElementById('dsi-x').click());
      assert.equal(await dialog(), null); assert.equal(await page.evaluate(() => window.__doors.length), 0);
      await page.evaluate(() => document.getElementById('btn-publish').click());
      await page.evaluate(() => document.getElementById('designer-signin-modal').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
      assert.equal(await dialog(), null, 'Escape closes it'); assert.equal(await page.evaluate(() => cloudReady()), false); assert.ok(await dialog(), 'and the next press asks again');
    });

    test('on a phone the dialog fits the screen, and it sits over a dialog that was already open', async () => {
      await fresh(); await page.setViewportSize({ width: 375, height: 812 });
      try {
        await page.evaluate(() => document.getElementById('btn-publish').click());
        const fit = await page.evaluate(() => { var box = document.getElementById('designer-signin-modal').firstChild.getBoundingClientRect(); return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, w: innerWidth, h: innerHeight, wide: document.documentElement.scrollWidth }; });
        assert.ok(fit.left >= 0 && fit.right <= fit.w && fit.top >= 0 && fit.bottom <= fit.h, 'the dialog is inside the screen: ' + JSON.stringify(fit)); assert.ok(fit.wide <= fit.w, 'the page is no wider than the phone');
        const tall = await page.evaluate(() => Array.from(document.querySelectorAll('#dsi-github,#dsi-google')).map(b => b.getBoundingClientRect().height)); assert.ok(tall.every(h => h >= 32), 'a door is tall enough for a thumb: ' + tall);
        await page.screenshot({ path: path.join(shots, 'signin-phone.png') });
        // over another dialog: the creature generator (a modal of the same shell) is open, and its AI action finds no key
        await fresh(); await page.evaluate(() => { modalShell('creature-gen-modal', '<button id="under">under</button>', { maxWidth: 540 }); providerKeys = {}; apiKey = ''; llmReady(); });
        const top = await page.evaluate(() => { var r = document.getElementById('dsi-google').getBoundingClientRect(), el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return el && el.id; });
        assert.equal(top, 'dsi-google', 'the door is on top and takes the tap');
        await page.evaluate(() => { document.getElementById('designer-signin-modal').remove(); document.getElementById('creature-gen-modal').remove(); });
      } finally { await page.setViewportSize({ width: 1200, height: 900 }); }
    });

    for (const [name, fn] of tests) {
      if (only && name !== only) continue;
      const seen = errors.length;
      try { await fn(); assert.deepEqual(errors.slice(seen), [], 'no page error'); count++; console.log('PASS #811 designer sign-in ' + name); }
      catch (e) { failed++; console.error('FAIL #811 designer sign-in ' + name + ': ' + e.message); }
    }
  } finally { await browser.close(); }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})().catch(e => { console.error('FAIL #811 designer sign-in: ' + e.stack); process.exit(1); });
