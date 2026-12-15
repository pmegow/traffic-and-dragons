// dev/tests-874-designer-tips-browser.js — THE AI ASSISTANT'S DIALOG: AN X TO CLOSE, TIPS IN THE BOTTOM RIGHT CORNER,
// AND THE ONE RULE ON SECRETS IN EVERY REQUEST (#874, owner 2026-12-15: "add a 'Tips' to the bottom right hand corner
// ... replace the 'Close' button with a simple 'X'"). The real page in headless Chrome through dev/cdp-browser.js; the
// model's replies are fixtures, nothing is paid for and nothing is saved.
//   node dev/tests-874-designer-tips-browser.js [--only "<test name>"]
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium } = require('./cdp-browser.js');
const root = path.resolve(__dirname, '..'), shots = process.env.TIPS_SCREENSHOTS || path.join(root, 'testRuns/designer-tips-874');
fs.mkdirSync(shots, { recursive: true });
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const BP = { format: 'tnd-blueprint-v1', name: 'Fen', premise: 'Two courts need peace.', acts: [{ title: 'One', goal: 'Seek peace.', arcs: [{ title: 'Road', objective: 'Travel.' }] }], npcs: [], creatures: [], locations: [], rules: [] };
const tests = []; function test(name, fn) { tests.push([name, fn]); }

(async () => {
  const browser = await chromium.launch({ headless: true }); let count = 0, failed = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { localStorage.setItem('tnd_server_url_v1', 'http://tips.test'); localStorage.setItem('tnd_server_tok_v1', 'fixture'); });
    await ctx.route('**/*', async route => {
      const req = route.request(), u = new URL(req.url()); if (u.hostname !== 'tips.test') return route.abort();
      if (u.pathname === '/api/account') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ isAdmin: false, entitled: true }) });
      if (req.method() !== 'GET') return route.fulfill({ status: 500, contentType: 'text/plain', body: 'this suite writes nothing' });
      const file = path.resolve(root, '.' + decodeURIComponent(u.pathname)); if (!file.startsWith(root + path.sep)) return route.abort();
      try { return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }); }
      catch (e) { return route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing' }); }
    });
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://tips.test/blueprint-designer.html'); await page.waitForFunction(() => window.__bpdTest);
    const open = async () => {
      await page.evaluate(b => { var m = document.getElementById('ask-modal'); if (m) document.getElementById('ask-x').click(); __bpdTest.load(JSON.parse(b)); window.asked = []; callGM = async function (msg, sys) { asked.push({ msg: msg, sys: sys }); return JSON.stringify({ reply: 'ok', patches: [], findings: [] }); }; }, JSON.stringify(BP));
      await page.locator('#btn-ask').click(); await page.waitForFunction(() => !!document.getElementById('ask-modal'));
    };
    // Where a control sits in the dialog's box, in pixels from the box's own edges.
    const place = sel => page.evaluate(s => { var box = document.querySelector('#ask-modal>div').getBoundingClientRect(), el = document.querySelector(s).getBoundingClientRect(), pad = parseFloat(getComputedStyle(document.querySelector('#ask-modal>div')).paddingRight); return { fromRight: Math.round(box.right - el.right - pad), fromTop: Math.round(el.top - box.top - pad), fromBottom: Math.round(box.bottom - el.bottom - pad), w: Math.round(el.width), h: Math.round(el.height) }; }, sel);

    test('the dialog closes by an X in its top right corner, named Close for a screen reader', async () => {
      await open();
      const x = await page.evaluate(() => { var b = document.getElementById('ask-x'); return { text: b.textContent, label: b.getAttribute('aria-label'), title: b.title, buttons: [].map.call(document.querySelectorAll('#ask-modal button'), function (n) { return n.textContent; }) }; });
      assert.equal(x.text, '×'); assert.equal(x.label, 'Close'); assert.equal(x.title, 'Close');
      assert.ok(x.buttons.indexOf('Close') < 0, 'no button says Close: ' + JSON.stringify(x.buttons));
      const at = await place('#ask-x'); assert.ok(at.fromRight >= 0 && at.fromRight <= 2 && at.fromTop >= 0 && at.fromTop < 12,/* the box's own 1px rule */ 'top right: ' + JSON.stringify(at)); assert.ok(at.w >= 32 && at.h >= 28, 'large enough to press: ' + JSON.stringify(at));
      await page.locator('#ask-x').click(); assert.equal(await page.evaluate(() => !!document.getElementById('ask-modal')), false, 'it closes the dialog');
      assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'btn-ask', 'and the keyboard goes back to the button that opened it');
    });

    test('Tips sits in the bottom right corner, and a press opens what an author should know', async () => {
      await open();
      const closed = await page.evaluate(() => { var b = document.getElementById('ask-tips-btn'), p = document.getElementById('ask-tips'); return { text: b.textContent, expanded: b.getAttribute('aria-expanded'), controls: b.getAttribute('aria-controls'), hidden: p.hidden, shown: p.getBoundingClientRect().height > 0 }; });
      assert.deepEqual(closed, { text: 'Tips', expanded: 'false', controls: 'ask-tips', hidden: true, shown: false });
      const at = await place('#ask-tips-btn'); assert.ok(at.fromRight >= 0 && at.fromRight <= 2 && at.fromBottom >= 0 && at.fromBottom <= 2, 'the bottom right corner of the dialog: ' + JSON.stringify(at));
      await page.screenshot({ path: path.join(shots, 'assistant-closed.png') });
      await page.locator('#ask-tips-btn').click();
      const opened = await page.evaluate(() => { var b = document.getElementById('ask-tips-btn'), p = document.getElementById('ask-tips'), r = p.getBoundingClientRect(), box = document.querySelector('#ask-modal>div').getBoundingClientRect(); return { expanded: b.getAttribute('aria-expanded'), hidden: p.hidden, titles: [].map.call(p.querySelectorAll('h3'), function (n) { return n.textContent; }), texts: p.querySelectorAll('p').length, want: DesignerGuidance.tips.map(function (t) { return t.title; }), inBox: r.left >= box.left && r.right <= box.right + 1, below: r.top >= b.getBoundingClientRect().bottom - 1, first: p.querySelector('p').textContent }; });
      assert.equal(opened.expanded, 'true'); assert.equal(opened.hidden, false); assert.deepEqual(opened.titles, opened.want, 'every tip, in order'); assert.equal(opened.texts, opened.want.length);
      assert.ok(opened.inBox && opened.below, 'inside the dialog, under the button, so the button does not move: ' + JSON.stringify([opened.inBox, opened.below]));
      assert.match(opened.first, /^The premise and every act’s title are read from the first turn\./);
      assert.ok(await page.evaluate(() => { var r = document.querySelector('#ask-tips h3').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'the first tip is brought into view');
      await page.screenshot({ path: path.join(shots, 'assistant-tips.png') });
      await page.setViewportSize({ width: 390, height: 844 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'a phone: nothing runs off the side');
      await page.screenshot({ path: path.join(shots, 'assistant-tips-phone.png') }); await page.setViewportSize({ width: 1100, height: 900 });
      await page.locator('#ask-tips-btn').click();
      assert.deepEqual(await page.evaluate(() => [document.getElementById('ask-tips').hidden, document.getElementById('ask-tips-btn').getAttribute('aria-expanded')]), [true, 'false'], 'a second press folds them');
      assert.equal(await page.evaluate(() => JSON.stringify(bp.premise)), JSON.stringify(BP.premise), 'reading tips changes nothing');
    });

    test('the Review, the fix writer and the assistant are each sent the one rule on secrets', async () => {
      await open();
      const rule = await page.evaluate(() => DesignerGuidance.secrets);
      await page.locator('#ask-inp').fill('Any ideas for the premise?'); await page.locator('#ask-send').click(); await page.waitForFunction(() => asked.length === 1);
      const sent = await page.evaluate(() => asked[0].sys); assert.ok(sent.indexOf(rule) > 0, 'the assistant\'s instructions');
      const review = await page.evaluate(async () => { asked.length = 0; await reviewChunk(JSON.stringify(bp), REVIEW_CHUNKS[0]); return { msg: asked[0].msg, label: REVIEW_CHUNKS[0].label, contract: ENGINE_CONTRACT }; });
      assert.ok(review.contract.indexOf(rule) > 0 && review.msg.indexOf(rule) > 0, 'the Review\'s request'); assert.equal(review.label, 'Story (premise, acts & arcs)');
      assert.ok(review.msg.indexOf('a premise that names a later act or carries an act-by-act plan') > 0, 'and its story pass reads the premise');
      assert.ok(review.msg.indexOf('visible early') < 0 && sent.indexOf('visible early') < 0, 'the stale sentence is in neither');
    });

    for (const [name, fn] of tests) {
      if (only && name !== only) continue;
      const seen = errors.length;
      try { await fn(); assert.deepEqual(errors.slice(seen), [], 'no page error'); count++; console.log('PASS #874 designer tips ' + name); }
      catch (e) { failed++; console.error('FAIL #874 designer tips ' + name + ': ' + String(e.message).slice(0, 600)); }
    }
  } finally { await browser.close(); }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})().catch(e => { console.error('FAIL #874 designer tips: ' + String(e.stack).slice(0, 800)); process.exit(1); });
