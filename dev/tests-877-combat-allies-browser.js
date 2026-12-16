// dev/tests-877-combat-allies-browser.js — #877 in the real page: the combat panel lists who fights beside the player, on a
// phone and on a desktop, each bar starting where the foes' bars start, a downed companion dimmed, and nothing there for a
// hero alone. Screenshots land in COMBAT_ALLY_SHOTS when it is set.
//   node dev/tests-877-combat-allies-browser.js
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium } = require('./cdp-browser.js');
const root = path.resolve(__dirname, '..'), shots = process.env.COMBAT_ALLY_SHOTS;
let passed = 0, failed = 0;
async function test(name, fn) { try { await fn(); passed++; console.log('PASS #877 browser ' + name); } catch (e) { failed++; console.error('FAIL #877 browser ' + name + ' — ' + (e && e.stack || e)); } }
function fixture() {
  const e = require('./load-engine.js'); e.loadEngine('game.js'); e.makeTestWorld();
  Object.assign(worldState.character, { name: 'Kaelon Sky-Breaker', hp: 30, maxHp: 40 });
  worldState.spineComplete = true;
  worldState.combat = { round: 2, foes: [{ name: 'Mire Stalker', hp: 22, maxHp: 30, ac: 13, atk: 4, dmg: '1d8+2', morale: 'steady' }, { name: 'Bog Wight', hp: 40, maxHp: 40, ac: 12, atk: 5, dmg: '2d6', morale: 'fearless' }] };
  [['Sable Kestrelwick', 14, 20], ['Brakka', 0, 12], ['Old Wen of the Seven Fords', 9, 9]].forEach(c => {
    worldState.npcs.push({ name: c[0], status: 'ally', partyMember: true });
    attachCompanionSheet(c[0], buildCompanionSheetStub(c[0]));
    const s = wsNpcByName(c[0]).charSheet; s.hp = c[1]; s.maxHp = c[2];
  });
  worldState.transcript = [{ r: 'gm', x: 'The mire heaves. Two shapes rise from the reeds.', t: 3 }];
  return JSON.parse(JSON.stringify({ world: worldState, memory: memory }));
}
(async () => {
  const fx = fixture();
  for (const view of [{ name: 'phone', width: 382, height: 810 }, { name: 'desktop', width: 1280, height: 800 }]) {
    const browser = await chromium.launch({ headless: true });   /* one browser a view, as the other two-view suites do */
    try {
      const ctx = await browser.newContext({ viewport: { width: view.width, height: view.height }, serviceWorkers: 'block' });
      await ctx.route('**/*', async r => {
        const u = new URL(r.request().url()); if (u.hostname !== 'allies.test') return r.abort();
        const f = path.resolve(root, '.' + decodeURIComponent(u.pathname)); if (!f.startsWith(root + path.sep)) return r.abort();
        try { return r.fulfill({ status: 200, contentType: /\.js$/.test(f) ? 'application/javascript' : /\.css$/.test(f) ? 'text/css' : /\.html$/.test(f) ? 'text/html' : 'application/octet-stream', body: fs.readFileSync(f) }); } catch (e) { return r.fulfill({ status: 404, body: '' }); }
      });
      await ctx.addInitScript(() => localStorage.setItem('tnd_ambient_enabled_v1', '0'));
      const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto('http://allies.test/index.html'); await page.waitForFunction(() => typeof syncUI === 'function');
      await page.evaluate(f => { worldState = f.world; memory = f.memory; sessionLog = []; document.getElementById('api-screen').style.display = 'none'; showGame(); syncUI(); rebuildNarrativeFromTranscript(20, true); }, fx);
      await page.waitForTimeout(200);
      const rows = () => page.evaluate(() => {
        const box = r => { const b = r.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
        const panel = document.getElementById('cpanel'), al = document.getElementById('al-rows');
        const list = sel => [].map.call(document.querySelectorAll(sel), r => ({ name: r.querySelector('.cname').textContent, bar: r.querySelector('.hbw') ? box(r.querySelector('.hbw')) : null, hp: (r.querySelector('.hpt') || {}).textContent, row: box(r), dim: r.style.opacity }));
        return { shown: getComputedStyle(panel).display !== 'none', panel: box(panel), allies: list('#al-rows .crow'), foes: list('#en-rows .crow'), player: box(document.getElementById('pl-hpbar').parentNode), plRow: box(document.getElementById('pl-name').parentNode), alAfterPlayer: !!(al && al.previousElementSibling && al.previousElementSibling.querySelector('#pl-name')), story: box(document.getElementById('story-narrative')), vw: innerWidth };
      });
      await test(view.name + ': the panel lists the three companions under the player row, in party order', async () => {
        const r = await rows();
        assert.equal(r.shown, true); assert.equal(r.alAfterPlayer, true, 'the allies are not under the player row');
        assert.deepEqual(r.allies.map(a => a.name), ['Sable Kestrelwick', 'Brakka', 'Old Wen of the Seven Fords']);
        assert.deepEqual(r.allies.map(a => a.hp), ['14/20', 'down', '9/9']);
        assert.ok(r.allies[0].row.y > r.plRow.y, 'the first ally row is not below the player row');
      });
      await test(view.name + ': every bar starts on one edge (foes, the player, the allies), and nothing runs off the panel', async () => {
        const r = await rows(), xs = r.foes.filter(f => f.bar).map(f => f.bar.x).concat([r.player.x], r.allies.filter(a => a.bar).map(a => a.bar.x));
        assert.ok(xs.length >= 5, 'bars found: ' + xs.length);
        assert.ok(Math.max.apply(null, xs) - Math.min.apply(null, xs) <= 1, 'the bars start at ' + xs.join(', '));
        r.allies.forEach(a => { assert.ok(a.row.x >= r.panel.x && a.row.x + a.row.w <= r.panel.x + r.panel.w + 1, a.name + ' runs off the panel'); assert.ok(a.row.h > 0, a.name + ' has no height'); });
        assert.ok(r.allies[0].bar.w > 20, 'the ally bar is ' + r.allies[0].bar.w + 'px wide');
        const spill = await page.evaluate(() => [].map.call(document.querySelectorAll('#al-rows .cname'), n => n.textContent + ':' + (n.scrollWidth - n.clientWidth)).filter(x => Number(x.split(':').pop()) > 1));
        assert.deepEqual(spill, [], 'a companion\'s name runs over its bar (the longest name here is a companion\'s)');
        const share = await page.evaluate(() => { const b = document.querySelector('#al-rows .hb.ab'); return Math.round(100 * b.getBoundingClientRect().width / b.parentNode.getBoundingClientRect().width); });
        assert.ok(Math.abs(share - 70) <= 2, 'Sable at 14 of 20 shows ' + share + '%');
      });
      await test(view.name + ': a downed companion is dimmed with no bar, and the story keeps room to read', async () => {
        const r = await rows();
        assert.equal(r.allies[1].bar, null); assert.equal(r.allies[1].dim, '0.45');
        assert.ok(r.story.h >= 200, 'the story pane is ' + r.story.h + 'px tall under the panel');
        if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, view.name + '-allies.png') }); }
      });
      await test(view.name + ': a companion\'s conditions are read beside their health, inside the panel, and the bars keep their edge', async () => {
        await page.evaluate(() => { wsNpcByName('Sable Kestrelwick').charSheet.conditions = [{ name: 'Poisoned' }, { name: 'Stunned' }]; updateCombat(); });
        const r = await rows(), c = await page.evaluate(() => { const e = document.querySelector('#al-rows .ccond'), b = e.getBoundingClientRect(), p = document.getElementById('cpanel').getBoundingClientRect(); return { text: e.textContent, w: b.width, h: b.height, cut: e.scrollWidth - e.clientWidth, right: p.right - b.right, n: document.querySelectorAll('#al-rows .ccond').length }; });
        assert.equal(c.n, 1); assert.equal(c.text, 'Poisoned, Stunned'); assert.ok(c.w > 40 && c.h > 6 && c.cut <= 1, 'it can be read whole: ' + JSON.stringify(c)); assert.ok(c.right >= 0, 'and runs off the panel: ' + JSON.stringify(c));
        assert.ok(Math.abs(r.allies[0].bar.x - r.allies[2].bar.x) <= 1 && r.allies[0].bar.w > 20, 'its bar is ' + JSON.stringify(r.allies[0].bar));
        if (shots) await page.screenshot({ path: path.join(shots, view.name + '-conditions.png') });
      });
      await test(view.name + ': a tap on a companion\'s row opens that companion\'s sheet, and so does Enter on the name', async () => {
        const open = () => page.evaluate(() => { const m = document.getElementById('npc-modal'), t = m ? m.textContent : ''; if (m) m.remove(); return t; });
        const tap = sel => page.locator(sel).click();
        await tap('#al-rows .crow:nth-child(1) .hbw'); assert.match(await open(), /Sable Kestrelwick/, 'the bar of the row');
        await tap('#al-rows .crow:nth-child(2)'); assert.match(await open(), /Brakka/, 'a downed companion');
        await page.evaluate(() => { const n = document.querySelector('#al-rows .crow:nth-child(3) .cname'); n.focus(); if (document.activeElement !== n) throw new Error('the name takes no focus'); n.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); }); assert.match(await open(), /Old Wen/);
        await page.evaluate(() => { updateCombat(); }); await tap('#al-rows .crow:nth-child(1) .cname'); assert.match(await open(), /Sable/, 'and after the panel is painted again, once');
      });
      await test(view.name + ': a hit on a companion moves its bar at the next paint; a companion who leaves the party leaves the panel', async () => {
        await page.evaluate(() => { wsNpcByName('Sable Kestrelwick').charSheet.hp = 5; updateCombat(); });
        let r = await rows(); assert.equal(r.allies[0].hp, '5/20');
        await page.evaluate(() => { wsNpcByName('Old Wen of the Seven Fords').partyMember = false; updateCombat(); });
        r = await rows(); assert.deepEqual(r.allies.map(a => a.name), ['Sable Kestrelwick', 'Brakka']);
      });
      await test(view.name + ': a hero alone has no ally rows and the panel is no taller than its foes and its own row', async () => {
        const withAllies = (await rows()).panel.h;
        await page.evaluate(() => { worldState.npcs.forEach(n => { n.partyMember = false; }); updateCombat(); });
        const r = await rows(); assert.equal(r.allies.length, 0); assert.ok(r.panel.h < withAllies, 'the panel did not shrink: ' + r.panel.h + ' vs ' + withAllies);
        assert.equal(await page.evaluate(() => document.getElementById('al-rows').innerHTML), '');
      });
      await test(view.name + ': no page error', async () => { assert.deepEqual(errors, []); });
    } finally { await browser.close(); }
  }
  console.log('#877 combat allies browser: ' + passed + ' passed, ' + failed + ' failed' + (shots ? ' (screenshots: ' + shots + ')' : ''));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
