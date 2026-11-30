// dev/tests-806-designer-tabs-browser.js — the Blueprint Designer's panes are TABS (v0.85, owner 2026-11-29: "convert
// those into tabs"): one tab per pane with a short name, one pane showing at a time and only that one built, the strip
// in the sticky top bar, the keyboard walking it, the Review as a tab of its own, and none of it reaching the file.
// The real page in headless Chrome through dev/cdp-browser.js; no model call, no network.
//   node dev/tests-806-designer-tabs-browser.js [--only "<test name>"]
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium } = require('./cdp-browser.js');
const root = path.resolve(__dirname, '..'), shots = process.env.TABS_SCREENSHOTS || path.join(root, 'testRuns/designer-tabs-806');
fs.mkdirSync(shots, { recursive: true });
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const SILENCE = JSON.parse(fs.readFileSync(path.join(root, 'samples/the_silence_between_leaves.blueprint'), 'utf8'));
// THE TABS, in the order the strip shows them. A new tab is a row in the page's DESIGNER_TABS and a line here.
const TABS = [['meta', 'Main'], ['story', 'Story'], ['npcs', 'NPCs'], ['creatures', 'Creatures'], ['locs', 'Locations'], ['maps', 'Maps'], ['cclasses', 'Custom Classes'], ['avcls', 'Class Roster'], ['dt', 'World Ages'], ['rules', 'Rules']];
const tests = []; function test(name, fn) { tests.push([name, fn]); }

(async () => {
  const browser = await chromium.launch({ headless: true }); let count = 0, failed = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, serviceWorkers: 'block' });
    await ctx.route('**/*', async route => {
      const u = new URL(route.request().url()); if (u.hostname !== 'tabs.test') return route.abort();
      const file = path.resolve(root, '.' + decodeURIComponent(u.pathname)); if (!file.startsWith(root + path.sep)) return route.abort();
      try { return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }); }
      catch (e) { return route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing' }); }
    });
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://tabs.test/blueprint-designer.html'); await page.waitForFunction(() => window.__bpdTest);
    const load = (extra) => page.evaluate(b => { __bpdTest.load(b); }, Object.assign({}, SILENCE, extra || {}));
    const strip = () => page.evaluate(() => Array.from(document.querySelectorAll('#designer-tabs .tab')).map(b => ({ key: b.getAttribute('data-tab'), label: b.firstChild.textContent, n: b.querySelector('.n') ? b.querySelector('.n').textContent : null, on: b.classList.contains('on'), selected: b.getAttribute('aria-selected'), tabindex: b.getAttribute('tabindex'), role: b.getAttribute('role') })));
    const panes = () => page.evaluate(() => Array.from(document.querySelectorAll('#app .sect')).map(d => ({ key: d.getAttribute('data-pane'), hidden: d.hidden, kids: d.children.length, head: d.querySelector('h2') ? d.querySelector('h2').textContent : null })));
    const key = k => page.evaluate(k => { document.getElementById('designer-tabs').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); return { tab: __bpdTest.activeTab(), focus: document.activeElement && document.activeElement.getAttribute('data-tab') }; }, k);
    const REVIEW = { review: { findings: [{ section: 'npcs', severity: 'minor', issue: 'A thin motive', why: 'The courier wants nothing.', fixes: ['Give the courier a debt.'] }, { section: 'locations', severity: 'minor', issue: 'A vague place', why: 'No landmark.', fixes: ['Name a landmark.'], status: 'applied' }], sections: 2, failedSections: 0 } };

    test('the strip lists one tab per pane, in order, with short names and counts; Review only when there is one', async () => {
      await load();
      const s = await strip();
      assert.deepEqual(s.map(t => [t.key, t.label]), TABS);
      assert.deepEqual(await page.evaluate(() => __bpdTest.tabs()), TABS.map(t => t[0]));
      assert.ok(s.every(t => t.role === 'tab'), 'each is a tab'); assert.equal(await page.evaluate(() => document.getElementById('designer-tabs').getAttribute('role')), 'tablist');
      const n = k => s.find(t => t.key === k).n;
      assert.deepEqual([n('npcs'), n('locs'), n('rules')], [String(SILENCE.npcs.length), String(SILENCE.locations.length), String(SILENCE.rules.length)], 'a count beside a list\'s tab');
      assert.equal(n('meta'), null); assert.equal(n('story'), null, 'no count where there is no list');
      await load({ creatures: [] }); assert.equal((await strip()).find(t => t.key === 'creatures').n, null, 'an empty list shows no number');
      await load(REVIEW); const r = await strip();
      assert.deepEqual(r.map(t => t.key), TABS.map(t => t[0]).concat(['review'])); assert.deepEqual([r[r.length - 1].label, r[r.length - 1].n], ['Review', '1'], 'the Review tab counts the open findings');
    });

    test('one pane shows at a time, and only the open one is built', async () => {
      await load();
      assert.equal(await page.evaluate(() => __bpdTest.activeTab()), 'meta');
      for (const [k] of TABS) {
        assert.equal(await page.evaluate(k => __bpdTest.tab(k), k), true);
        const p = await panes(), open = p.filter(x => !x.hidden);
        assert.deepEqual(open.map(x => x.key), [k], 'one pane shows on ' + k); assert.ok(open[0].head && open[0].kids > 1, 'it has its heading and its content');
        assert.ok(p.filter(x => x.hidden).every(x => x.kids === 0), 'the others are not built');
        const s = await strip(); assert.deepEqual(s.filter(t => t.on).map(t => t.key), [k]); assert.deepEqual(s.filter(t => t.selected === 'true').map(t => t.key), [k]); assert.deepEqual(s.filter(t => t.tabindex === '0').map(t => t.key), [k], 'the open tab is the one in the tab order');
      }
      await page.evaluate(() => { bp.npcs.forEach(n => { n._c = false; }); __bpdTest.tab('npcs'); __bpdTest.rerender(); });
      assert.equal(await page.evaluate(() => document.querySelectorAll('#app .card').length), SILENCE.npcs.length, 'the NPCs tab holds the NPC cards and no others');
      assert.equal(await page.evaluate(() => document.querySelectorAll('[data-sec="loc"]').length), 0, 'a location\'s fields are not on the NPCs tab');
      assert.equal(await page.evaluate(() => __bpdTest.tab('nowhere')), false, 'a tab that does not exist is refused');
      assert.equal(await page.evaluate(() => __bpdTest.activeTab()), 'npcs', 'and the open tab stays');
    });

    test('a click opens a tab; the arrow keys, Home and End walk the row and carry the focus', async () => {
      await load();
      await page.locator('#designer-tabs .tab[data-tab="locs"]').click();
      assert.equal(await page.evaluate(() => __bpdTest.activeTab()), 'locs'); assert.match((await panes()).find(x => !x.hidden).head, /^Seeded Locations \(\d+\)$/, 'the pane keeps its full heading');
      assert.deepEqual(await key('ArrowRight'), { tab: 'maps', focus: 'maps' });
      assert.deepEqual(await key('ArrowLeft'), { tab: 'locs', focus: 'locs' });
      assert.deepEqual(await key('Home'), { tab: 'meta', focus: 'meta' });
      assert.deepEqual(await key('ArrowLeft'), { tab: 'rules', focus: 'rules' }, 'left of the first is the last');
      assert.deepEqual(await key('ArrowRight'), { tab: 'meta', focus: 'meta' }, 'right of the last is the first');
      assert.deepEqual(await key('End'), { tab: 'rules', focus: 'rules' });
      assert.equal((await key('a')).tab, 'rules', 'another key does nothing');
    });

    test('a blueprint that is opened or made new starts on Main; the open tab is view state and never reaches the file', async () => {
      await load(); await page.evaluate(() => { __bpdTest.tab('npcs'); });
      await load(); assert.equal(await page.evaluate(() => __bpdTest.activeTab()), 'meta', 'an opened blueprint starts on Main');
      const before = await page.evaluate(() => ({ out: JSON.stringify(__bpdTest.out()), dirty: dirty, key: BlueprintEdition.key(bp) }));
      await page.evaluate(() => { __bpdTest.tab('story'); __bpdTest.tab('rules'); });
      const after = await page.evaluate(() => ({ out: JSON.stringify(__bpdTest.out()), dirty: dirty, key: BlueprintEdition.key(bp) }));
      assert.deepEqual(after, before, 'switching tabs changes no file, no edition, and does not mark the draft unsaved'); assert.equal(before.dirty, false);
      assert.ok(!/activeTab|"_tab"/.test(after.out));
      await page.evaluate(() => { document.getElementById('btn-new').click(); });
      assert.deepEqual(await page.evaluate(() => [__bpdTest.activeTab(), bp.name]), ['meta', ''], 'New starts on Main');
    });

    test('the Review tab holds the findings and hands over to Main when the last one goes', async () => {
      await load(REVIEW);
      assert.equal(await page.evaluate(() => document.getElementById('app').textContent.indexOf('A thin motive')), -1, 'the findings are not under every tab');
      assert.equal(await page.evaluate(() => __bpdTest.tab('review')), true);
      const p = (await panes()).filter(x => !x.hidden); assert.equal(p.length, 1); assert.match(p[0].head, /Review/);
      assert.ok(await page.evaluate(() => document.getElementById('app').textContent.indexOf('A thin motive') >= 0), 'the Review tab shows them');
      assert.equal(await page.evaluate(() => document.querySelectorAll('#app [data-op="togsec"]').length), 0, 'nothing folds a whole pane any more');
      await page.evaluate(() => { delete bp.review; __bpdTest.rerender(); });
      assert.equal(await page.evaluate(() => __bpdTest.activeTab()), 'meta', 'with the review gone the tab hands over to Main');
      assert.ok((await strip()).every(t => t.key !== 'review'), 'and leaves the strip');
      assert.ok((await panes()).some(x => !x.hidden && x.key === 'meta'), 'Main is drawn, not an empty page');
    });

    test('the strip rides the sticky top bar, scrolls sideways on a phone and never widens the page', async () => {
      await load(); await page.evaluate(() => { bp.npcs.forEach(n => { n._c = false; }); __bpdTest.tab('npcs'); __bpdTest.rerender(); });
      assert.ok(await page.evaluate(() => !!document.getElementById('designer-tabs').closest('#topbar')), 'the strip is in the top bar');
      await page.evaluate(() => window.scrollTo(0, 3000));
      const far = await page.evaluate(() => { const r = document.getElementById('designer-tabs').getBoundingClientRect(); return { y: scrollY, top: r.top, bottom: r.bottom }; });
      assert.ok(far.y > 500, 'the page did scroll: ' + JSON.stringify(far)); assert.ok(far.top >= 0 && far.bottom < 400, 'the strip is still in reach after a long scroll: ' + JSON.stringify(far));
      await page.evaluate(() => { __bpdTest.tab('locs'); }); assert.equal(await page.evaluate(() => scrollY), 0, 'opening a tab starts at its top');
      await page.screenshot({ path: path.join(shots, 'tabs-desktop.png') });
      await page.setViewportSize({ width: 390, height: 800 });
      const phone = await page.evaluate(() => { const el = document.getElementById('designer-tabs'); return { page: document.documentElement.scrollWidth <= innerWidth, scrolls: el.scrollWidth > el.clientWidth, oneRow: new Set(Array.from(el.children).map(b => Math.round(b.getBoundingClientRect().top))).size === 1 }; });
      assert.deepEqual(phone, { page: true, scrolls: true, oneRow: true }, 'on a phone the row scrolls and the page does not');
      const inView = () => page.evaluate(() => { const el = document.getElementById('designer-tabs'), a = el.getBoundingClientRect(), b = el.querySelector('.tab.on').getBoundingClientRect(); return b.left >= a.left - 1 && b.right <= a.right + 1; });
      for (const k of ['rules', 'meta', 'locs']) { await page.evaluate(k => { __bpdTest.tab(k); }, k); assert.equal(await inView(), true, 'the open tab is brought into view: ' + k); }
      await page.screenshot({ path: path.join(shots, 'tabs-phone.png') });
      await page.setViewportSize({ width: 1200, height: 900 });
    });

    for (const [name, fn] of tests) {
      if (only && name !== only) continue;
      const seen = errors.length;
      try { await fn(); assert.deepEqual(errors.slice(seen), [], 'no page error'); count++; console.log('PASS #806 designer tabs ' + name); }
      catch (e) { failed++; console.error('FAIL #806 designer tabs ' + name + ': ' + e.message); }
    }
  } finally { await browser.close(); }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})().catch(e => { console.error('FAIL #806 designer tabs: ' + e.stack); process.exit(1); });
