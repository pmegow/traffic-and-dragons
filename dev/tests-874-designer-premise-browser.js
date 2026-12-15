// dev/tests-874-designer-premise-browser.js — THE DESIGNER WARNS WHEN A PREMISE NAMES A LATER ACT (#874 R3, owner
// 2026-12-14: "Build R1-R5"). The GM is sent the premise whole from the first turn, so an act's plan written there is
// known from the start, whatever the game holds back of the act itself. Under the premise field the page says which
// acts the premise names and why it matters, while the author types, and refuses nothing.
// The real page in headless Chrome through dev/cdp-browser.js.
//   node dev/tests-874-designer-premise-browser.js [--only "<test name>"]
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium } = require('./cdp-browser.js');
const root = path.resolve(__dirname, '..'), shots = process.env.PREMISE_SCREENSHOTS || path.join(root, 'testRuns/designer-premise-874');
fs.mkdirSync(shots, { recursive: true });
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const PUBLIC = 'Two courts keep an uneasy peace, and the prince is missing.';
const SYNOPSIS = PUBLIC + '\n\nAct I: The Green Crown. Meet the king.\n\nAct II: Two Crowns. The second king denies it.\n\nAct III: The Crown Below. The goblin king holds both heirs.';
const WHY = ' The storyteller reads the whole premise from the first turn, so what it says of a later act is known from the start. Keep each act’s plan in that act’s own fields: the game holds those back until the story gets there.';
const BP = { format: 'tnd-blueprint-v1', name: 'Fen', premise: SYNOPSIS,
  acts: [{ title: 'The Green Crown', goal: 'Meet the king.', arcs: [{ title: 'Arc', objective: 'Reach the court.' }] }, { title: 'Two Crowns', goal: 'Hear the second king.', arcs: [{ title: 'Arc', objective: 'Cross the fen.' }] },
    { title: 'The Crown Below', goal: 'Free the heirs.', arcs: [{ title: 'Arc', objective: 'Enter the mine.' }] }], npcs: [], creatures: [], locations: [] };
const tests = []; function test(name, fn) { tests.push([name, fn]); }

(async () => {
  const browser = await chromium.launch({ headless: true }); let count = 0, failed = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, serviceWorkers: 'block' });
    await ctx.route('**/*', async route => {
      const u = new URL(route.request().url()); if (u.hostname !== 'premise.test') return route.abort();
      const file = path.resolve(root, '.' + decodeURIComponent(u.pathname)); if (!file.startsWith(root + path.sep)) return route.abort();
      try { return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }); }
      catch (e) { return route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing' }); }
    });
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://premise.test/blueprint-designer.html'); await page.waitForFunction(() => window.__bpdTest);
    const fresh = (bp, tab) => page.evaluate(a => { var m = document.getElementById('bo-modal'); if (m) m.remove(); __bpdTest.load(JSON.parse(a[0])); __bpdTest.tab(a[1]); render(); }, [JSON.stringify(bp || BP), tab || 'meta']);
    // What the author sees under the premise: null when no note is there, else its words and whether it shows.
    const note = () => page.evaluate(() => { var el = document.querySelector('[data-premise-acts]'); if (!el) return null; var r = el.getBoundingClientRect(); return { text: el.textContent, shown: !el.hidden && r.height > 0 && getComputedStyle(el).display !== 'none' }; });
    const field = () => page.locator("textarea[data-sec='meta'][data-k='premise']:not(#bo-ta)");

    test('a premise that holds an act-by-act synopsis is warned about when the page is drawn, under that field', async () => {
      await fresh();
      const n = await note(); assert.ok(n && n.shown, 'the note shows: ' + JSON.stringify(n));
      assert.equal(n.text, 'The premise names Act 2 (“Two Crowns”) and Act 3 (“The Crown Below”).' + WHY);
      const under = await page.evaluate(() => { var ta = document.querySelector("textarea[data-sec='meta'][data-k='premise']").getBoundingClientRect(), p = document.querySelector('[data-premise-acts]').getBoundingClientRect(); return { below: p.top >= ta.bottom - 1, near: p.top - ta.bottom < 24, wide: p.width > 300 }; });
      assert.ok(under.below && under.near && under.wide, 'right under its field: ' + JSON.stringify(under));
      assert.deepEqual(await page.evaluate(() => { var p = document.querySelector('[data-premise-acts]'), s = document.querySelectorAll('[data-premise-acts]'), probe = document.createElement('p'); probe.className = 'form-spoil'; document.body.appendChild(probe); var warn = getComputedStyle(probe).color; probe.remove(); return [p.getAttribute('role'), s.length, getComputedStyle(p).color === warn, warn !== getComputedStyle(document.querySelector("textarea[data-sec='meta'][data-k='premise']")).color]; }), ['status', 1, true, true], 'one note, announced, in the warning colour');
      await page.evaluate(() => document.querySelector('[data-premise-acts]').scrollIntoView({ block: 'center' })); await new Promise(r => setTimeout(r, 150));
      await page.screenshot({ path: path.join(shots, 'premise-warning.png') });
    });

    test('the warning follows the typing, and the text is kept as written', async () => {
      await fresh();
      await field().fill(PUBLIC); assert.equal((await note()).shown, false, 'a premise that names no later act: no warning');
      await field().fill(PUBLIC + ' His part is revealed in Act III.');
      let n = await note(); assert.ok(n.shown); assert.equal(n.text, 'The premise names Act 3 (“The Crown Below”).' + WHY);
      assert.equal(await page.evaluate(() => bp.premise), PUBLIC + ' His part is revealed in Act III.', 'nothing is refused or rewritten');
      assert.ok(!(await page.evaluate(() => designerValidate())), 'the blueprint still saves: a warning, not a problem');
      await field().fill(PUBLIC + ' Two champions never came back from the Crown Below.'); assert.equal((await note()).shown, false, 'a place an act is named for is an ordinary name');
      await field().fill(PUBLIC + '\nTwo Crowns: the second king denies it.'); n = await note(); assert.ok(n.shown, 'a title set as a heading'); assert.match(n.text, /^The premise names Act 2 \(“Two Crowns”\)\. /);
      await field().fill(''); assert.equal((await note()).shown, false, 'an emptied field has no warning');
    });

    test('a blueprint whose premise names no later act shows nothing, and the note is drawn afresh with the page', async () => {
      const clean = JSON.parse(JSON.stringify(BP)); clean.premise = PUBLIC + ' Act I begins at the border.';
      await fresh(clean); const n = await note(); assert.ok(n, 'the note is there to be painted'); assert.equal(n.shown, false); assert.equal(n.text, '');
      await fresh(clean, 'story'); assert.equal(await note(), null, 'the Story tab has no premise field');
      await page.evaluate(() => { bp.acts[1].title = 'The Fen'; bp.premise = 'Old peace.\nThe Fen: a drowned road.'; __bpdTest.tab('meta'); });
      const back = await note(); assert.ok(back.shown, 'a title changed on another tab is read when the Main tab is drawn again'); assert.match(back.text, /Act 2 \(“The Fen”\)/);
    });

    test('the large editor writes through to the same warning', async () => {
      await fresh(); await field().fill(PUBLIC); assert.equal((await note()).shown, false);
      await page.evaluate(() => document.querySelector("button[data-op='breakout'][data-bsec='meta'][data-bk='premise']").click());
      await page.locator('#bo-ta').fill(PUBLIC + ' The second act opens in the fen.');
      const n = await page.evaluate(() => { var el = document.querySelector('[data-premise-acts]'); return { text: el.textContent, hidden: el.hidden }; });
      assert.equal(n.hidden, false, 'the note is ready under the field while the large editor is open'); assert.match(n.text, /Act 2 \(“Two Crowns”\)/);
      await page.evaluate(() => document.getElementById('bo-done').click()); assert.ok((await note()).shown, 'and shows when it closes');
    });

    for (const [name, fn] of tests) {
      if (only && name !== only) continue;
      const seen = errors.length;
      try { await fn(); assert.deepEqual(errors.slice(seen), [], 'no page error'); count++; console.log('PASS #874 designer premise ' + name); }
      catch (e) { failed++; console.error('FAIL #874 designer premise ' + name + ': ' + e.message); }
    }
  } finally { await browser.close(); }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})().catch(e => { console.error('FAIL #874 designer premise: ' + e.stack); process.exit(1); });
