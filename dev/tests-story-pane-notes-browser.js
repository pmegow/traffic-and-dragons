// dev/tests-story-pane-notes-browser.js — the owner's notes of 2026-12-14 in a real browser, desktop and a 375 px phone,
// with screenshots:
//   the jump to the latest — hidden at the end of the story, shown once the reader scrolls back, one click returns to
//   the end, it follows the pane on screen (the story or Table Talk) and sits in the middle of that pane.
//   an action button — a finger's tap puts its words in the story box and leaves the box unfocused, so no keyboard
//   rises; a mouse click and a button worked from the keyboard focus the box as before.
// Separate headless context; no owner profile, remote services or model requests.
//   node dev/tests-story-pane-notes-browser.js
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert/strict');
const { chromium } = require('./cdp-browser.js');
const root = path.resolve(__dirname, '..'), shots = process.env.TND_SHOT_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'tnd-story-pane-notes-'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf' };
function world() {
  const engine = require('./load-engine.js'); engine.loadEngine(); engine.makeTestWorld();
  worldState.campId = 'cnotes'; worldState.campName = 'Story pane notes'; worldState.turn = 5; memory.campId = 'cnotes';
  return JSON.parse(JSON.stringify({ worldState: worldState, memory: memory }));
}
let passed = 0, failed = 0;
async function test(name, fn) { try { await fn(); passed++; console.log('PASS story pane notes browser ' + name); } catch (e) { failed++; console.error('FAIL story pane notes browser ' + name + ' — ' + e.stack); } }

async function open(browser, save, viewport) {
  const ctx = await browser.newContext({ viewport: viewport, serviceWorkers: 'block' });
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname !== 'storynotes.test') return r.abort();
    const file = path.resolve(root, '.' + decodeURIComponent(u.pathname));
    if (!file.startsWith(root + path.sep)) return r.abort();
    try { return r.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }); } catch (e) { return r.fulfill({ status: 404, body: '' }); }
  });
  await ctx.addInitScript(() => { localStorage.setItem('tnd_ambient_enabled_v1', '0'); });
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://storynotes.test/index.html');
  await page.waitForFunction(() => typeof showGame === 'function' && typeof storyJumpPaint === 'function');
  await page.evaluate(s => {
    generateActions = function () {}; speakNarration = function () {}; processPendingCompanionSheets = function () {};
    worldState = s.worldState; memory = s.memory; sessionLog = []; migrateWorldState(worldState);
    document.getElementById('api-screen').style.display = 'none'; showGame(); syncUI();
  }, save);
  return { ctx: ctx, page: page, errors: errors };
}
const fill = (page, n) => page.evaluate(n => { for (let i = 0; i < n; i++) addMsg('narrator', 'Paragraph ' + i + '. The road bends through the pines and the wind carries woodsmoke from a camp you cannot see yet, and the day goes on.'); }, n);
const jump = page => page.evaluate(() => {
  const b = document.getElementById('story-jump'), p = storyJumpPane(), r = b.getBoundingClientRect(), pr = p.getBoundingClientRect();
  return { shown: getComputedStyle(b).display !== 'none' && r.width > 0, pane: p.id, gap: p.scrollHeight - p.scrollTop - p.clientHeight, mid: Math.abs((r.left + r.width / 2) - (pr.left + p.clientLeft + p.clientWidth / 2)), inside: r.bottom <= pr.bottom + 1 && r.top >= pr.top, w: r.width, h: r.height };
});
const offer = (page, text) => page.evaluate(text => {
  const old = document.getElementById('notes-offer'); if (old) old.remove();
  const d = document.createElement('div'); d.id = 'notes-offer';
  d.innerHTML = '<button class="qa" id="notes-qa" onclick="sendSuggestedAction(this,event)" data-action="' + text + '">' + text + '</button>';
  const p = document.getElementById('story-narrative'); p.appendChild(d); p.scrollTop = p.scrollHeight;
  const inp = document.getElementById('action-input'); inp.value = ''; inp.blur(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}, text);
const box = page => page.evaluate(() => { const inp = document.getElementById('action-input'); return { value: inp.value, focused: document.activeElement === inp, sent: sessionLog.length }; });
const settle = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const save = world();
  {
    for (const view of [{ name: 'desktop', viewport: { width: 1280, height: 800 } }, { name: 'phone', viewport: { width: 375, height: 812 } }]) {
      const browser = await chromium.launch({ headless: true });/* one context to a browser in this shim: a browser for each view */
      try {
      const { page, errors } = await open(browser, save, view.viewport);
      await test(view.name + ': the jump is hidden while the story has nothing to scroll', async () => {
        await settle(page); assert.equal((await jump(page)).shown, false);
      });
      await test(view.name + ': it stays hidden at the end of a long story and shows once the reader scrolls back', async () => {
        await fill(page, 60); await settle(page);
        let j = await jump(page); assert.equal(j.shown, false, 'shown at the end (gap ' + j.gap + ')');
        await page.evaluate(() => { document.getElementById('story-narrative').scrollTop = 0; }); await settle(page);
        j = await jump(page); assert.equal(j.shown, true, 'hidden with the reader at the top');
        assert.equal(j.pane, 'story-narrative'); assert.ok(j.mid <= 2, 'not in the middle of the pane: off by ' + j.mid); assert.ok(j.inside, 'outside the pane');
        assert.ok(Math.abs(j.w - 36) <= 1 && Math.abs(j.h - 36) <= 1, 'not a 36 px round button: ' + j.w + ' x ' + j.h);
        await page.screenshot({ path: path.join(shots, view.name + '-jump-shown.png') });
      });
      await test(view.name + ': a small scroll back, within the slack, does not show it', async () => {
        await page.evaluate(() => { const p = document.getElementById('story-narrative'); p.scrollTop = p.scrollHeight - p.clientHeight - 60; }); await settle(page);
        assert.equal((await jump(page)).shown, false);
      });
      await test(view.name + ': a click returns to the end and hides it', async () => {
        await page.evaluate(() => { document.getElementById('story-narrative').scrollTop = 0; }); await settle(page);
        await page.locator('#story-jump').click(); await settle(page);
        const j = await jump(page); assert.ok(j.gap <= 1, 'not at the end: ' + j.gap); assert.equal(j.shown, false);
        await page.screenshot({ path: path.join(shots, view.name + '-jump-gone.png') });
      });
      await test(view.name + ': a reader who scrolled back keeps their place when narration lands, and the jump stays', async () => {
        await page.evaluate(() => { document.getElementById('story-narrative').scrollTop = 200; }); await settle(page);
        await fill(page, 2); await settle(page);
        const j = await jump(page); assert.ok(j.gap > 400, 'pulled to the end: ' + j.gap); assert.equal(j.shown, true);
      });
      await test(view.name + ': it follows the pane on screen', async () => {
        await page.evaluate(() => { switchTab('tabletalk'); }); await settle(page);
        let j = await jump(page); assert.equal(j.pane, 'story-tabletalk'); assert.equal(j.shown, false, 'shown over an empty Table Talk');
        await page.evaluate(() => { switchTab('narrative'); }); await settle(page);
        j = await jump(page); assert.equal(j.pane, 'story-narrative'); assert.equal(j.shown, true, 'the story is still scrolled back');
      });
      await test(view.name + ': a mouse click on an action button fills the box and focuses it', async () => {
        await offer(page, 'Search the camp.'); await settle(page);
        await page.locator('#notes-qa').click(); await settle(page);
        const b = await box(page); assert.equal(b.value, 'Search the camp.'); assert.equal(b.focused, true, 'a mouse click must focus the box'); assert.equal(b.sent, 0, 'a click never sends');
      });
      await test(view.name + ': a button worked from the keyboard focuses the box', async () => {
        await offer(page, 'Search the camp.'); await settle(page);
        await page.evaluate(() => { document.getElementById('notes-qa').click(); }); await settle(page);
        const b = await box(page); assert.equal(b.value, 'Search the camp.'); assert.equal(b.focused, true);
      });
      await test(view.name + ': a finger tap fills the box and leaves it unfocused, so no keyboard rises', async () => {
        await offer(page, 'Search the camp.'); await settle(page);
        await page.locator('#notes-qa').tap(); await page.waitForFunction(() => document.getElementById('action-input').value !== ''); await settle(page);
        const b = await box(page); assert.equal(b.value, 'Search the camp.'); assert.equal(b.focused, false, 'the box was focused: the keyboard would rise'); assert.equal(b.sent, 0, 'a tap never sends');
        await page.screenshot({ path: path.join(shots, view.name + '-tap-no-focus.png') });
      });
      await test(view.name + ': a second tap appends, and a keyboard activation after a tap focuses again', async () => {
        await page.locator('#notes-qa').tap(); await page.waitForFunction(() => document.getElementById('action-input').value.length > 20); await settle(page);
        let b = await box(page); assert.equal(b.value, 'Search the camp. Search the camp.'); assert.equal(b.focused, false);
        await page.evaluate(() => { document.getElementById('notes-qa').click(); }); await settle(page);
        b = await box(page); assert.equal(b.focused, true, 'the finger of the earlier tap was remembered');
      });
      await test(view.name + ': no page error', async () => { assert.deepEqual(errors, []); });
      } finally { await browser.close(); }
    }
  }
  console.log('story pane notes browser: ' + passed + ' passed, ' + failed + ' failed (screenshots: ' + shots + ')');
  process.exitCode = failed ? 1 : 0;
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
