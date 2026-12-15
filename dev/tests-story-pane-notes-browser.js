// dev/tests-story-pane-notes-browser.js — the owner's notes of 2026-12-14 in a real browser, desktop and a 375 px phone,
// with screenshots:
//   the jump to the latest — hidden at the end of the story, shown once the reader scrolls back, one click returns to
//   the end, it follows the pane on screen (the story or Table Talk) and sits in the middle of that pane.
//   an action button — a finger's tap puts its words in the story box and leaves the box unfocused, so no keyboard
//   rises; a mouse click and a button worked from the keyboard focus the box as before.
//   the Appearance on a live sheet — an Edit beside it opens a box; Save keeps one trimmed paragraph on the sheet
//   (the hero's, or a companion's own) and shows it as text, never as markup; Cancel changes nothing.
//   a rendered picture (#875) — its toolbar carries the engine list; choosing sets the global engine and paints
//   nothing; Re-render paints the same turn again on the engine chosen, as a second picture.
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
    /* a sheet's sections open folded: the Appearance is in Character */
    window.openCharacter = function (modal) { [].forEach.call(document.getElementById(modal).querySelectorAll('.cs-sec-tog'), function (h) { if (/^Character/.test(h.textContent) && h.parentNode.querySelector('.cs-sec-body').style.display === 'none') h.click(); }); };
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
const appear = (page, modal) => page.evaluate(modal => {
  const m = document.getElementById(modal), box = m && m.querySelector('.cs-appear'); if (!box) return null;
  const view = box.cloneNode(true), b = view.querySelector('.cs-appear-edit'); if (b) b.remove();
  return { text: view.textContent.trim(), editing: !!box.querySelector('textarea'), hasEdit: !!box.querySelector('.cs-appear-edit'), markup: box.querySelectorAll('b,i,img,script').length, width: box.getBoundingClientRect().width };
}, modal);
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
      await test(view.name + ': the hero\'s sheet shows the Appearance with an Edit, even when nothing is written', async () => {
        await page.evaluate(() => { worldState.character.appear = ''; showCharSheet(); openCharacter('cs-modal'); }); await settle(page);
        let a = await appear(page, 'cs-modal'); assert.ok(a, 'no Appearance row on the live sheet'); assert.equal(a.text, 'Nothing written yet.'); assert.equal(a.hasEdit, true);
        await page.evaluate(() => { worldState.character.appear = 'Tall, grey-eyed, a scar across the left brow.'; showCharSheet(); openCharacter('cs-modal'); }); await settle(page);
        a = await appear(page, 'cs-modal'); assert.equal(a.text, 'Tall, grey-eyed, a scar across the left brow.'); assert.equal(a.editing, false);
      });
      await test(view.name + ': Cancel changes nothing', async () => {
        await page.locator('#cs-modal .cs-appear-edit').click(); await settle(page);
        assert.equal(await page.locator('#cs-modal .cs-appear-box').inputValue(), 'Tall, grey-eyed, a scar across the left brow.');
        await page.locator('#cs-modal .cs-appear-box').fill('Something else entirely.');
        await page.screenshot({ path: path.join(shots, view.name + '-appearance-editing.png') });
        await page.locator('#cs-modal .cs-appear-cancel').click(); await settle(page);
        const a = await appear(page, 'cs-modal'); assert.equal(a.text, 'Tall, grey-eyed, a scar across the left brow.'); assert.equal(a.editing, false);
        assert.equal(await page.evaluate(() => worldState.character.appear), 'Tall, grey-eyed, a scar across the left brow.');
      });
      await test(view.name + ': Save keeps one trimmed paragraph on the sheet, shown as text, and it survives a reopened sheet', async () => {
        await page.locator('#cs-modal .cs-appear-edit').click(); await settle(page);
        await page.locator('#cs-modal .cs-appear-box').fill('  Tall and grey-eyed.\n\nThe scar has <b>healed</b>   to a pale line.  ');
        await page.locator('#cs-modal .cs-appear-save').click(); await settle(page);
        const want = 'Tall and grey-eyed. The scar has <b>healed</b> to a pale line.';
        assert.equal(await page.evaluate(() => worldState.character.appear), want);
        let a = await appear(page, 'cs-modal'); assert.equal(a.text, want); assert.equal(a.markup, 0, 'the text was read as markup'); assert.equal(a.editing, false); assert.equal(a.hasEdit, true);
        await page.screenshot({ path: path.join(shots, view.name + '-appearance-saved.png') });
        await page.evaluate(() => { document.getElementById('cs-modal').remove(); showCharSheet(); openCharacter('cs-modal'); }); await settle(page);
        a = await appear(page, 'cs-modal'); assert.equal(a.text, want);
        const stored = await page.evaluate(() => { const raw = serializeWorldState(worldState); return (typeof raw === 'string' ? raw : JSON.stringify(raw)).indexOf('to a pale line.') >= 0; });
        assert.equal(stored, true, 'the saved world does not carry the new appearance');
      });
      await test(view.name + ': Save with the box emptied clears the appearance', async () => {
        await page.locator('#cs-modal .cs-appear-edit').click(); await settle(page);
        await page.locator('#cs-modal .cs-appear-box').fill('   '); await page.locator('#cs-modal .cs-appear-save').click(); await settle(page);
        assert.equal(await page.evaluate(() => worldState.character.appear), ''); assert.equal((await appear(page, 'cs-modal')).text, 'Nothing written yet.');
        await page.evaluate(() => { document.getElementById('cs-modal').remove(); });
      });
      await test(view.name + ': a companion\'s sheet edits the companion\'s own appearance, not the hero\'s', async () => {
        await page.evaluate(() => {
          worldState.character.appear = 'The hero.'; worldState.npcs.push({ name: 'Brakka', status: 'ally', partyMember: true });
          attachCompanionSheet('Brakka', buildCompanionSheetStub('Brakka')); wsNpcByName('Brakka').charSheet.appear = 'Broad, soot-stained.'; showNpcSheet('Brakka'); openCharacter('npc-modal');
        }); await settle(page);
        let a = await appear(page, 'npc-modal'); assert.ok(a, 'no Appearance row on the companion sheet'); assert.equal(a.text, 'Broad, soot-stained.');
        await page.locator('#npc-modal .cs-appear-edit').click(); await settle(page);
        await page.locator('#npc-modal .cs-appear-box').fill('Broad, clean-shaven now.'); await page.locator('#npc-modal .cs-appear-save').click(); await settle(page);
        const got = await page.evaluate(() => ({ npc: wsNpcByName('Brakka').charSheet.appear, hero: worldState.character.appear }));
        assert.deepEqual(got, { npc: 'Broad, clean-shaven now.', hero: 'The hero.' });
        a = await appear(page, 'npc-modal'); assert.equal(a.text, 'Broad, clean-shaven now.');
        await page.evaluate(() => { document.getElementById('npc-modal').remove(); });
      });
      await test(view.name + ': #878 the Distinguishing Mark is on a live sheet with an Edit, saves as one paragraph, and leaves the appearance alone', async () => {
        await page.evaluate(() => { worldState.character.appear = 'Tall, grey-eyed.'; worldState.character.mark = 'A fresh gash across the left shoulder, still bleeding.'; showCharSheet(); openCharacter('cs-modal'); }); await settle(page);
        const mark = () => page.evaluate(() => { const box = document.querySelector('#cs-modal .cs-mark'); if (!box) return null; const v = box.cloneNode(true), b = v.querySelector('.cs-mark-edit'); if (b) b.remove(); return { text: v.textContent.trim(), hasEdit: !!box.querySelector('.cs-mark-edit'), markup: box.querySelectorAll('b,i,img,script').length }; });
        let m = await mark(); assert.ok(m, 'no Distinguishing Mark row on the live sheet'); assert.equal(m.text, 'A fresh gash across the left shoulder, still bleeding.'); assert.equal(m.hasEdit, true);
        await page.locator('#cs-modal .cs-mark-edit').click(); await settle(page);
        assert.equal(await page.locator('#cs-modal .cs-mark-box').inputValue(), 'A fresh gash across the left shoulder, still bleeding.');
        assert.equal(await page.locator('#cs-modal .cs-appear-box').count(), 0, 'editing the mark opened the appearance box');
        await page.locator('#cs-modal .cs-mark-box').fill('  An old <b>scar</b>\n\nacross the left brow.  '); await page.locator('#cs-modal .cs-mark-save').click(); await settle(page);
        const got = await page.evaluate(() => ({ mark: worldState.character.mark, appear: worldState.character.appear }));
        assert.deepEqual(got, { mark: 'An old <b>scar</b> across the left brow.', appear: 'Tall, grey-eyed.' });
        m = await mark(); assert.equal(m.text, 'An old <b>scar</b> across the left brow.'); assert.equal(m.markup, 0, 'the text was read as markup');
        await page.screenshot({ path: path.join(shots, view.name + '-mark-saved.png') });
        await page.locator('#cs-modal .cs-mark-edit').click(); await settle(page);
        await page.locator('#cs-modal .cs-mark-box').fill(''); await page.locator('#cs-modal .cs-mark-save').click(); await settle(page);
        assert.equal(await page.evaluate(() => worldState.character.mark), ''); assert.equal((await mark()).text, 'Nothing written yet.');
        await page.evaluate(() => { document.getElementById('cs-modal').remove(); });
      });
      await test(view.name + ': #878 Cancel keeps the mark as it was, and a companion\'s sheet edits the companion\'s own mark', async () => {
        await page.evaluate(() => { worldState.character.mark = 'A notched ear.'; showCharSheet(); openCharacter('cs-modal'); }); await settle(page);
        await page.locator('#cs-modal .cs-mark-edit').click(); await settle(page);
        await page.locator('#cs-modal .cs-mark-box').fill('Something else entirely.'); await page.locator('#cs-modal .cs-mark-cancel').click(); await settle(page);
        assert.equal(await page.evaluate(() => worldState.character.mark), 'A notched ear.');
        assert.equal(await page.evaluate(() => { const v = document.querySelector('#cs-modal .cs-mark').cloneNode(true), b = v.querySelector('.cs-mark-edit'); if (b) b.remove(); return v.textContent.trim(); }), 'A notched ear.', 'the row shows the kept text');
        assert.equal(await page.locator('#cs-modal .cs-mark-box').count(), 0, 'the box stayed open after Cancel');
        await page.evaluate(() => { document.getElementById('cs-modal').remove(); const n = wsNpcByName('Brakka'); n.charSheet.mark = 'A bandaged hand.'; showNpcSheet('Brakka'); openCharacter('npc-modal'); }); await settle(page);
        await page.locator('#npc-modal .cs-mark-edit').click(); await settle(page);
        await page.locator('#npc-modal .cs-mark-box').fill('A brand on the right forearm.'); await page.locator('#npc-modal .cs-mark-save').click(); await settle(page);
        assert.deepEqual(await page.evaluate(() => ({ npc: wsNpcByName('Brakka').charSheet.mark, hero: worldState.character.mark })), { npc: 'A brand on the right forearm.', hero: 'A notched ear.' });
        await page.evaluate(() => { document.getElementById('npc-modal').remove(); });
      });
      await test(view.name + ': #878 Generate sheet sends the lasting-features rule with the request, and a wounded character is not asked for a snapshot', async () => {
        const sent = await page.evaluate(async () => {
          const keep = callGM, log = [];
          worldState.npcs.push({ name: 'Sable Kestrelwick', status: 'wounded, bleeding from the shoulder', rel: 'ally' });
          callGM = function (user) { log.push(String(user)); return Promise.reject(new Error('stopped by the test')); };
          try { await generateNpcSheet('Sable Kestrelwick', function () {}); } catch (e) {}
          callGM = keep; busy = false; const m = document.getElementById('npc-modal'); if (m) m.remove();
          return { n: log.length, prompt: log[0] || '', rule: SHEET_LASTING_RULE };
        });
        assert.equal(sent.n, 1, 'Generate sheet made ' + sent.n + ' requests');
        assert.ok(sent.prompt.indexOf('bleeding from the shoulder') >= 0, 'the request no longer carries what is known');
        assert.ok(sent.prompt.indexOf(sent.rule) > sent.prompt.indexOf('bleeding from the shoulder'), 'the rule must follow the events it speaks of');
        assert.ok(sent.prompt.indexOf('full physical description') < 0, 'the field still asks for a full description of the moment');
      });
      await test(view.name + ': a rendered picture carries the engine list, the engine in use selected', async () => {
        await page.evaluate(() => {
          window.__falCalls = []; window.__writerCalls = 0; renderModel = RENDER_MODELS[0].id; store.set(RENDER_MDL_K, renderModel);
          callGM = function () { window.__writerCalls++; return Promise.resolve('A moonlit vault.'); }; falAvailable = function () { return true; };
          const px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
          falFetch = function (endpoint) { window.__falCalls.push(endpoint); return Promise.resolve({ ok: true, json: function () { return Promise.resolve({ images: [{ url: px }] }); } }); };
          falQueueRender = function (endpoint) { window.__falCalls.push(endpoint); return Promise.resolve({ images: [{ url: px }] }); };
          return doRender();
        }); await settle(page);
        const r = await page.evaluate(() => { const s = document.querySelectorAll('select.render-engine'); return { n: s.length, opts: s[0] ? s[0].options.length : 0, value: s[0] && s[0].value, models: RENDER_MODELS.length, first: RENDER_MODELS[0].id, calls: window.__falCalls.slice(), fits: s[0] ? s[0].getBoundingClientRect().right <= document.documentElement.clientWidth : false }; });
        assert.equal(r.n, 1, 'no engine list on the rendered picture'); assert.equal(r.opts, r.models); assert.equal(r.value, r.first); assert.equal(r.calls.length, 1); assert.ok(r.fits, 'the engine list runs off the screen');
        assert.equal(await page.locator('.render-engine').isVisible(), true);
        await page.screenshot({ path: path.join(shots, view.name + '-render-toolbar.png') });
      });
      await test(view.name + ': choosing an engine sets the global setting and paints nothing', async () => {
        await page.locator('select.render-engine').selectOption('google/nano-banana-3'); await settle(page);
        const r = await page.evaluate(() => ({ model: renderModel, stored: store.get(RENDER_MDL_K), calls: window.__falCalls.length, writer: window.__writerCalls, pictures: document.querySelectorAll('select.render-engine').length }));
        assert.deepEqual(r, { model: 'google/nano-banana-3', stored: 'google/nano-banana-3', calls: 1, writer: 1, pictures: 1 });
      });
      await test(view.name + ': Re-render paints the same turn again on the engine chosen, as a second picture, and both lists agree', async () => {
        await page.evaluate(() => { const b = [].filter.call(document.querySelectorAll('button'), x => /Re-render/.test(x.textContent))[0]; b.scrollIntoView({ block: 'center' }); b.id = 'notes-rerender'; }); await settle(page);
        await page.locator('#notes-rerender').click();
        await page.waitForFunction(() => document.querySelectorAll('select.render-engine').length === 2 && !_rendering); await settle(page);
        const r = await page.evaluate(() => ({ calls: window.__falCalls.slice(), values: [].map.call(document.querySelectorAll('select.render-engine'), s => s.value) }));
        assert.equal(r.calls.length, 2); assert.match(r.calls[1], /^google\/nano-banana-3/, 'the second picture was not painted on the engine chosen: ' + r.calls[1]);
        assert.deepEqual(r.values, ['google/nano-banana-3', 'google/nano-banana-3']);
        await page.evaluate(() => { renderEngineChoose(RENDER_MODELS[0].id); });
        const v = await page.evaluate(() => [].map.call(document.querySelectorAll('select.render-engine'), s => s.value));
        assert.deepEqual(v, [await page.evaluate(() => RENDER_MODELS[0].id), await page.evaluate(() => RENDER_MODELS[0].id)], 'a choice made elsewhere did not reach the lists');
      });
      await test(view.name + ': no page error', async () => { assert.deepEqual(errors, []); });
      } finally { await browser.close(); }
    }
  }
  console.log('story pane notes browser: ' + passed + ' passed, ' + failed + ' failed (screenshots: ' + shots + ')');
  process.exitCode = failed ? 1 : 0;
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
