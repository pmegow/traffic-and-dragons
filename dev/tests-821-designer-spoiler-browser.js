// dev/tests-821-designer-spoiler-browser.js — THE DESIGNER WARNS WHEN AN APPEARANCE GIVES A FORM AWAY (#821, owner
// 2026-12-03: an alternate appearance written "Disguised initially as a squirrel fey messenger" was narrated as "a
// courier wearing a squirrel disguise"). An appearance is read by the player and narrated from by the GM. Under each of
// the three appearance fields (a creature's, an NPC's, the alternate's) the page says which word gives the other form
// away, while the author types, and refuses nothing.
// The real page in headless Chrome through dev/cdp-browser.js.
//   node dev/tests-821-designer-spoiler-browser.js [--only "<test name>"]
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium } = require('./cdp-browser.js');
const root = path.resolve(__dirname, '..'), shots = process.env.SPOILER_SCREENSHOTS || path.join(root, 'testRuns/designer-spoiler-821');
fs.mkdirSync(shots, { recursive: true });
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const OWNERS = 'Disguised initiallly as a squirrel fey messenger.', CLEAN = 'A russet squirrel fey in a messenger\'s sash, bright-eyed and quick.';
const BP = { format: 'tnd-blueprint-v1', name: 'Fen', premise: 'A marsh patrol.', acts: [{ title: 'One', goal: 'Cross the fen.', arcs: [{ title: 'Arc', objective: 'Find the ford.' }] }],
  npcs: [{ name: 'The Courier', role: 'messenger', notes: 'Carries the sealed letter.', altDesc: OWNERS, altWhen: 'Drops it when cornered.', startsAs: 'alternate' }, { name: 'Pell', role: 'cook', notes: 'A cook.' }],
  creatures: [{ name: 'Marsh Hag', kind: 'fey crone', threat: 'deadly', notes: 'Hunts the ford.', desc: 'A bent crone in reeds.' }], locations: [] };
const tests = []; function test(name, fn) { tests.push([name, fn]); }

(async () => {
  const browser = await chromium.launch({ headless: true }); let count = 0, failed = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, serviceWorkers: 'block' });
    await ctx.route('**/*', async route => {
      const u = new URL(route.request().url()); if (u.hostname !== 'spoiler.test') return route.abort();
      const file = path.resolve(root, '.' + decodeURIComponent(u.pathname)); if (!file.startsWith(root + path.sep)) return route.abort();
      try { return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }); }
      catch (e) { return route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing' }); }
    });
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://spoiler.test/blueprint-designer.html'); await page.waitForFunction(() => window.__bpdTest);
    const fresh = tab => page.evaluate(a => { var m = document.getElementById('bo-modal'); if (m) m.remove(); __bpdTest.load(JSON.parse(a[0])); bp.npcs.concat(bp.creatures).forEach(function (o) { delete o._c; }); /* a loaded card is folded: open them */ __bpdTest.tab(a[1]); render(); }, [JSON.stringify(BP), tab]);
    // What the author sees under a field: null when no note is there, else its words and whether it shows.
    const note = key => page.evaluate(k => { var el = document.querySelector("[data-spoil='" + k + "']"); if (!el) return null; var r = el.getBoundingClientRect(); return { text: el.textContent, shown: !el.hidden && r.height > 0 && getComputedStyle(el).display !== 'none' }; }, key);
    const field = (sec, i, k) => page.locator("textarea[data-sec='" + sec + "'][data-i='" + i + "'][data-k='" + k + "']:not(#bo-ta)");

    test('an alternate appearance that says "Disguised" is warned about when the card is drawn, under that field', async () => {
      await fresh('npcs');
      const n = await note('npc-0-altDesc'); assert.ok(n && n.shown, 'the note shows: ' + JSON.stringify(n));
      assert.equal(n.text, 'The player reads this, and the GM narrates from it. “Disguised” gives the other form away: describe only what the hero would see.');
      const under = await page.evaluate(() => { var ta = document.querySelector("textarea[data-sec='npc'][data-i='0'][data-k='altDesc']").getBoundingClientRect(), p = document.querySelector("[data-spoil='npc-0-altDesc']").getBoundingClientRect(); return { below: p.top >= ta.bottom - 1, near: p.top - ta.bottom < 40, colour: getComputedStyle(document.querySelector("[data-spoil='npc-0-altDesc']")).color, plain: getComputedStyle(document.querySelector('.creature-help') || document.body).color }; });
      assert.ok(under.below && under.near, 'right under its field: ' + JSON.stringify(under));
      assert.deepEqual([await note('npc-0-desc'), await note('npc-1-altDesc')].map(x => x && x.shown), [false, false], 'a field with nothing to warn about shows nothing');
      await page.evaluate(() => document.querySelector("[data-spoil='npc-0-altDesc']").scrollIntoView({ block: 'center' })); await new Promise(r => setTimeout(r, 150));
      await page.screenshot({ path: path.join(shots, 'spoiler-warning.png') });
    });

    test('the warning follows the typing, and the text is kept as written', async () => {
      await fresh('npcs');
      await field('npc', 0, 'altDesc').fill(CLEAN); assert.equal((await note('npc-0-altDesc')).shown, false, 'a plain look: no warning');
      await field('npc', 0, 'altDesc').fill('A messenger, secretly a hag in her true form.');
      const n = await note('npc-0-altDesc'); assert.ok(n.shown); assert.match(n.text, /“secretly”, “true form” give the other form away/);
      assert.equal(await page.evaluate(() => bp.npcs[0].altDesc), 'A messenger, secretly a hag in her true form.', 'nothing is refused or rewritten');
      assert.ok(!(await page.evaluate(() => designerValidate())), 'the blueprint still saves: a warning, not a problem');
      await field('npc', 0, 'desc').fill('A hag posing as a messenger.'); const d = await note('npc-0-desc'); assert.ok(d.shown, 'the true appearance is watched too'); assert.match(d.text, /“posing as” gives/);
      await field('npc', 0, 'desc').fill(''); assert.equal((await note('npc-0-desc')).shown, false, 'an emptied field has no warning');
    });

    test('a creature\'s appearance and its alternate are watched the same way', async () => {
      await fresh('creatures');
      assert.equal((await note('creature-0-desc')).shown, false);
      await field('creature', 0, 'desc').fill('A kindly old woman; actually a hag.');
      const n = await note('creature-0-desc'); assert.ok(n.shown); assert.match(n.text, /“actually a hag” gives/);
      await page.evaluate(() => { var d = document.querySelector("details[data-form='creature']"); if (d) d.open = true; });
      await field('creature', 0, 'altDesc').fill('An illusion of a washerwoman.'); const a = await note('creature-0-altDesc'); assert.ok(a.shown); assert.match(a.text, /“illusion” gives/);
      assert.deepEqual(await page.evaluate(() => [bp.creatures[0].desc, bp.creatures[0].altDesc]), ['A kindly old woman; actually a hag.', 'An illusion of a washerwoman.']);
    });

    test('the large editor writes through to the same warning', async () => {
      await fresh('npcs'); await field('npc', 0, 'altDesc').fill(CLEAN); assert.equal((await note('npc-0-altDesc')).shown, false);
      await page.evaluate(() => document.querySelector("button[data-op='breakout'][data-bsec='npc'][data-i='0'][data-bk='altDesc']").click());
      await page.locator('#bo-ta').fill('A glamoured fey.');
      const n = await page.evaluate(() => { var el = document.querySelector("[data-spoil='npc-0-altDesc']"); return { text: el.textContent, hidden: el.hidden }; });
      assert.equal(n.hidden, false, 'the note is ready under the field while the large editor is open'); assert.match(n.text, /“glamoured” gives/);
      await page.evaluate(() => document.getElementById('bo-done').click()); assert.ok((await note('npc-0-altDesc')).shown, 'and shows when it closes');
    });

    for (const [name, fn] of tests) {
      if (only && name !== only) continue;
      const seen = errors.length;
      try { await fn(); assert.deepEqual(errors.slice(seen), [], 'no page error'); count++; console.log('PASS #821 designer spoiler ' + name); }
      catch (e) { failed++; console.error('FAIL #821 designer spoiler ' + name + ': ' + e.message); }
    }
  } finally { await browser.close(); }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})().catch(e => { console.error('FAIL #821 designer spoiler: ' + e.stack); process.exit(1); });
