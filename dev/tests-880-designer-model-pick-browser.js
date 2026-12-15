// dev/tests-880-designer-model-pick-browser.js — THE AUTHOR PICKS THE MODEL IN THE AI ASSISTANT'S DIALOG (#880, owner
// 2026-12-15: "add the AI model the user would like to leverage in a dropdown (offer Neon, Fable5.2 and Astra6.3)").
// The dialog's picker and the File menu's are ONE choice: three models, in the owner's order, under the owner's names;
// a pick in either shows in the other, is kept for the next visit, and is the model the next request is sent to.
// The real page in headless Chrome through dev/cdp-browser.js; the model's replies are fixtures, nothing is paid for.
//   node dev/tests-880-designer-model-pick-browser.js [--only "<test name>"]
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium } = require('./cdp-browser.js');
const root = path.resolve(__dirname, '..'), shots = process.env.MODEL_PICK_SCREENSHOTS || path.join(root, 'testRuns/designer-model-pick-880');
fs.mkdirSync(shots, { recursive: true });
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const BP = { format: 'tnd-blueprint-v1', name: 'Fen', premise: 'Two courts need peace.', acts: [{ title: 'One', goal: 'Seek peace.', arcs: [{ title: 'Road', objective: 'Travel.' }] }], npcs: [], creatures: [], locations: [], rules: [] };
const WANT = [['gemini|gemini-4-neon', 'Neon'], ['anthropic|claude-fable-5-2', 'Fable5.2'], ['openai|gpt-6.3-astra', 'Astra6.3']];
const tests = []; function test(name, fn) { tests.push([name, fn]); }

(async () => {
  const browser = await chromium.launch({ headless: true }); let count = 0, failed = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { localStorage.setItem('tnd_server_url_v1', 'http://pick.test'); localStorage.setItem('tnd_server_tok_v1', 'fixture'); });
    await ctx.route('**/*', async route => {
      const req = route.request(), u = new URL(req.url()); if (u.hostname !== 'pick.test') return route.abort();
      if (u.pathname === '/api/account') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ isAdmin: false, entitled: true }) });
      if (req.method() !== 'GET') return route.fulfill({ status: 500, contentType: 'text/plain', body: 'this suite writes nothing' });
      const file = path.resolve(root, '.' + decodeURIComponent(u.pathname)); if (!file.startsWith(root + path.sep)) return route.abort();
      try { return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }); }
      catch (e) { return route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing' }); }
    });
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    const load = async () => { await page.goto('http://pick.test/blueprint-designer.html'); await page.waitForFunction(() => window.__bpdTest); };
    const open = async () => {
      await page.evaluate(b => { var m = document.getElementById('ask-modal'); if (m) document.getElementById('ask-x').click(); __bpdTest.load(JSON.parse(b)); window.asked = []; callGM = async function (msg, sys, tokens, model) { asked.push({ model: model, provider: activeProvider }); return JSON.stringify({ reply: 'ok', patches: [], findings: [] }); }; }, JSON.stringify(BP));
      await page.locator('#btn-ask').click(); await page.waitForFunction(() => !!document.getElementById('ask-modal'));
    };
    const options = sel => page.evaluate(s => [].map.call(document.querySelectorAll(s + ' option'), function (o) { return [o.value, o.textContent]; }), sel);
    const state = () => page.evaluate(() => ({ dialog: (document.getElementById('ask-model') || {}).value, menu: document.getElementById('llm-sel').value, kept: localStorage.getItem('bpd_llm_v1'), provider: activeProvider, model: designerModel() }));
    await load();

    test('the dialog offers Neon, Fable5.2 and Astra6.3, in that order, and so does the File menu', async () => {
      await page.evaluate(() => localStorage.removeItem('bpd_llm_v1')); await load(); await open();
      assert.deepEqual(await options('#ask-model'), WANT); assert.deepEqual(await options('#llm-sel'), WANT, 'one list for both');
      const label = await page.evaluate(() => { var s = document.getElementById('ask-model'), l = document.querySelector('label[for="ask-model"]'); return { text: l && l.textContent.replace(s.textContent, '').trim(), inActions: !!s.closest('.assistant-actions') }; });
      assert.deepEqual(label, { text: 'Model', inActions: true }, 'the picker is named and sits beside Send');
      const s = await state(); assert.equal(s.dialog, s.menu, 'the dialog opens on the model already in use'); assert.equal(s.dialog, WANT[0][0], 'with nothing kept, the game\'s own provider decides: Neon');
      const box = await page.evaluate(() => { var r = document.getElementById('ask-model').getBoundingClientRect(), send = document.getElementById('ask-send').getBoundingClientRect(), b = document.querySelector('#ask-modal>div').getBoundingClientRect(); return { sameRow: Math.abs((r.top + r.bottom) / 2 - (send.top + send.bottom) / 2) < 6, inside: r.right <= b.right && r.left > send.right, h: Math.round(r.height) }; });
      assert.ok(box.sameRow && box.inside && box.h >= 30, 'on Send\'s row, right of it, large enough to press: ' + JSON.stringify(box));
      await page.screenshot({ path: path.join(shots, 'assistant-model.png') });
    });

    test('a pick in the dialog is the model the next request goes to, shows in the File menu and is kept', async () => {
      await open();
      await page.locator('#ask-model').selectOption(WANT[2][0]);
      assert.deepEqual(await state(), { dialog: WANT[2][0], menu: WANT[2][0], kept: WANT[2][0], provider: 'openai', model: 'gpt-6.3-astra' });
      assert.match(await page.evaluate(() => document.getElementById('statusline').textContent), /Astra6\.3/, 'the page says which model');
      await page.locator('#ask-inp').fill('Any ideas?'); await page.locator('#ask-send').click(); await page.waitForFunction(() => asked.length === 1);
      assert.deepEqual(await page.evaluate(() => asked[0]), { model: 'gpt-6.3-astra', provider: 'openai' });
      await page.evaluate(() => { var s = document.getElementById('llm-sel'); s.value = 'anthropic|claude-fable-5-2'; s.dispatchEvent(new Event('change', { bubbles: true })); });
      assert.deepEqual(await state(), { dialog: WANT[1][0], menu: WANT[1][0], kept: WANT[1][0], provider: 'anthropic', model: 'claude-fable-5-2' }, 'a pick in the File menu shows in the open dialog');
      await load(); await open();
      assert.deepEqual(await state(), { dialog: WANT[1][0], menu: WANT[1][0], kept: WANT[1][0], provider: 'anthropic', model: 'claude-fable-5-2' }, 'and the next visit opens on it');
    });

    test('a kept pick that is no longer offered goes to the same maker\'s model, and the phone shows the picker whole', async () => {
      await page.evaluate(() => localStorage.setItem('bpd_llm_v1', 'openai|gpt-6-astra')); await load(); await open();
      const s = await state(); assert.deepEqual([s.dialog, s.menu, s.provider, s.model], [WANT[2][0], WANT[2][0], 'openai', 'gpt-6.3-astra'], 'Astra 6 becomes Astra6.3, never another maker\'s model');
      await page.evaluate(() => localStorage.setItem('bpd_llm_v1', 'gemini|gemini-3.8-flash')); await load(); await open();
      assert.equal((await state()).model, 'gemini-4-neon');
      await page.setViewportSize({ width: 390, height: 844 });
      assert.ok(await page.evaluate(() => { var r = document.getElementById('ask-model').getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth && r.left >= 0 && r.right <= innerWidth && r.width > 80; }), 'a phone: the picker is whole and nothing runs off the side');
      await page.screenshot({ path: path.join(shots, 'assistant-model-phone.png') }); await page.setViewportSize({ width: 1100, height: 900 });
    });

    for (const [name, fn] of tests) {
      if (only && name !== only) continue;
      const seen = errors.length;
      try { await fn(); assert.deepEqual(errors.slice(seen), [], 'no page error'); count++; console.log('PASS #880 designer model pick ' + name); }
      catch (e) { failed++; console.error('FAIL #880 designer model pick ' + name + ': ' + String(e.message).slice(0, 700)); }
    }
  } finally { await browser.close(); }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})().catch(e => { console.error('FAIL #880 designer model pick: ' + String(e.stack).slice(0, 800)); process.exit(1); });
