// dev/tests-822-designer-map-stale-quote-browser.js — A MAP SURVIVES ITS MODULE BEING REWRITTEN (#822, owner 2026-12-03,
// The Silence Between Leaves in the Designer: "uh oh. The maps aren't drawing"). A drafted row carries the words it was
// read from, and the checker refuses the map when they are not in the module's text. The author rewrote one location's
// description after the draft; two rows quoted a sentence that was gone, so the whole map stopped drawing, with no way
// on. The ruling: such a row is kept and becomes the author's, the Maps tab says which rows, and the map then needs
// approving again. A model's draft with words that are not in the module is still refused whole.
// The real page in headless Chrome through dev/cdp-browser.js; the model call is a stub.
//   node dev/tests-822-designer-map-stale-quote-browser.js [--only "<test name>"]
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium } = require('./cdp-browser.js');
const root = path.resolve(__dirname, '..'), shots = process.env.STALE_SCREENSHOTS || path.join(root, 'testRuns/designer-map-stale-822');
fs.mkdirSync(shots, { recursive: true });
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const SILENCE = JSON.parse(read('samples/the_silence_between_leaves.blueprint')), KEY = JSON.parse(read('dev/fixture-806-silence-map.json')), SONNET = read('dev/fixture-806-draft-sonnet.json');
const ROAD = SILENCE.locations.findIndex(l => l.name === 'The Old Mine Road'), NEW_ROAD = 'An overgrown track that climbs north out of the marsh.';
// the rows of the answer key that were read from the road's description: its place, its way to the mine, its ore carts
const QUOTING = ['places', 'ways', 'things'].reduce((out, k) => out.concat(KEY[k].filter(r => r.src && r.src.by === 'draft' && SILENCE.locations[ROAD].description.indexOf(r.src.quote) >= 0).map(r => r.id)), []);
const tests = []; function test(name, fn) { tests.push([name, fn]); }

(async () => {
  assert.ok(ROAD >= 0 && QUOTING.length >= 3, 'the fixture has rows read from the road: ' + QUOTING.join(','));
  const browser = await chromium.launch({ headless: true }); let count = 0, failed = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, serviceWorkers: 'block' });
    await ctx.route('**/*', async route => {
      const u = new URL(route.request().url()); if (u.hostname !== 'stale.test') return route.abort();
      const file = path.resolve(root, '.' + decodeURIComponent(u.pathname)); if (!file.startsWith(root + path.sep)) return route.abort();
      try { return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }); }
      catch (e) { return route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing' }); }
    });
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://stale.test/blueprint-designer.html'); await page.waitForFunction(() => window.__bpdTest);
    const open = (bp, reply) => page.evaluate(({ bp, reply }) => { __bpdTest.load(bp); __bpdTest.tab('maps'); window.callGM = function () { return Promise.resolve(reply); }; }, { bp, reply: reply || '' });
    const withMap = extra => Object.assign({}, JSON.parse(JSON.stringify(SILENCE)), { moduleMap: JSON.parse(JSON.stringify(KEY)) }, extra || {});
    const st = () => page.evaluate(() => { var c = ModuleMap.check(bp), note = document.getElementById('map-kept');
      return { state: ModuleMap.state(bp).state, ok: c.ok, problems: c.problems.map(p => p.text), note: note ? note.textContent : null, status: document.getElementById('statusline').textContent, cls: document.getElementById('statusline').className,
        rows: bp.moduleMap ? bp.moduleMap.places.concat(bp.moduleMap.ways, bp.moduleMap.things) : null, region: bp.moduleMap && bp.moduleMap.region, approveOff: !!(document.querySelector('[data-mop="approve"]') || {}).disabled }; });
    const drawn = async () => { await page.waitForFunction(() => { var d = document.getElementById('map-draw'); return d && (d.querySelector('svg') || d.querySelector('canvas') || /problems/.test(d.textContent)); }); return page.evaluate(() => { var d = document.getElementById('map-draw'); return { art: !!(d.querySelector('svg') || d.querySelector('canvas')), words: d.textContent.slice(0, 120) }; }); };
    const rewrite = text => page.evaluate(({ i, text }) => { __bpdTest.fieldSet('loc', i, 0, 'description', text); __bpdTest.rerender(); }, { i: ROAD, text });
    const by = (s, id) => s.rows.find(r => r.id === id);

    test('a description rewritten after the draft: the map still draws, the rows read from it are the author\'s, and the tab says which', async () => {
      await open(withMap()); let s = await st(); assert.equal(s.state, 'approved'); assert.equal(s.note, null, 'an untouched module has no note');
      await rewrite(NEW_ROAD); s = await st();
      assert.equal(s.ok, true, 'the checker finds no problem: ' + s.problems.join(' | '));
      QUOTING.forEach(id => assert.deepEqual(by(s, id).src, { by: 'author' }, id + ' is the author\'s and carries no quote'));
      assert.ok((await drawn()).art, 'the map is drawn');
      assert.match(s.note, /^The module's text changed\. 3 rows of the map were drafted from words that are no longer in it, so they are yours now: /);
      ['the place “The Old Mine Road”', 'the way from “The Old Mine Road” to “The Down Below”', 'the thing “ivy-covered ore carts” in “The Old Mine Road”'].forEach(x => assert.ok(s.note.indexOf(x) >= 0, x + ' is named: ' + s.note));
      assert.match(s.note, /Read them, then approve the map again\.$/);
      assert.match(s.status, /The module’s text changed: 3 rows of the map are yours now\. See the Maps tab, then approve the map again\./); assert.equal(s.cls, 'warn');
      assert.equal(s.state, 'unapproved', 'the approval no longer covers the map'); assert.equal(s.approveOff, false, 'and Approve is offered');
      await page.screenshot({ path: path.join(shots, 'stale-quote-note.png') });
    });

    test('every other row keeps its words, and nothing is taken over twice', async () => {
      await open(withMap()); const before = (await st()).rows; await rewrite(NEW_ROAD); let s = await st();
      before.forEach(r => { if (QUOTING.indexOf(r.id) < 0) assert.deepEqual(by(s, r.id).src, r.src, r.id + ' is untouched'); });
      assert.deepEqual(s.region.src, KEY.region.src, 'the region keeps its quote');
      await page.evaluate(() => { __bpdTest.rerender(); __bpdTest.rerender(); }); s = await st();
      assert.match(s.note, /^The module's text changed\. 3 rows /, 'the note still counts three after more renders: ' + s.note);
      assert.equal(await page.evaluate(() => DesignerMap.kept()), 0, 'and nothing new is counted for the status line');
    });

    test('Approve answers the note, and the saved file carries the rows as the author\'s', async () => {
      await open(withMap()); await rewrite(NEW_ROAD); await page.locator('[data-mop="approve"]').click();
      const s = await st(); assert.equal(s.state, 'approved'); assert.equal(s.note, null, 'the note is gone once the map is approved');
      const out = await page.evaluate(() => fileOut()); assert.equal(out.moduleMap.approved, await page.evaluate(o => ModuleMap.stamp(o), out), 'the approval is the stamp of these facts');
      QUOTING.forEach(id => assert.deepEqual(out.moduleMap.places.concat(out.moduleMap.ways, out.moduleMap.things).find(r => r.id === id).src, { by: 'author' }));
      assert.equal(await page.evaluate(o => ModuleMap.state(o).state, out), 'approved', 'the file reads as approved wherever it is opened');
    });

    test('a blueprint opened with words that are already gone is told the same way, and is never taken as approved', async () => {
      const bp = withMap(); bp.locations[ROAD].description = NEW_ROAD; await open(bp);
      const s = await st(); assert.equal(s.ok, true); assert.match(s.note, /3 rows of the map were drafted from words that are no longer in it/); assert.equal(s.state, 'unapproved', 'its approval is for other facts');
      assert.ok((await drawn()).art); assert.match(s.status, /^Loaded: The Silence Between Leaves. The module’s text changed: 3 rows of the map are yours now./, 'the load says it on its own line'); assert.equal(s.cls, 'warn');
      assert.equal(await page.evaluate(() => dirty), true, 'the document is no longer the file that was opened');
      // another blueprint: the note does not follow it
      await open(withMap({ name: 'Another module' })); const other = await st(); assert.equal(other.note, null); assert.equal(other.status, 'Loaded: Another module'); assert.equal(await page.evaluate(() => dirty), false, 'a file with nothing to take over opens clean');
    });

    test('one row says "it", and a region read from the premise is taken over with its own name', async () => {
      const bp = withMap(), carts = bp.moduleMap.things.find(t => t.name === 'ivy-covered ore carts'); await open(bp);
      await rewrite(SILENCE.locations[ROAD].description.replace(carts.src.quote, 'Raiders wait among rusting carts')); let s = await st();
      const mine = s.rows.filter(r => r.src && r.src.by === 'author' && KEY.things.concat(KEY.ways, KEY.places).find(k => k.id === r.id).src.by === 'draft').map(r => r.id);
      assert.deepEqual(mine, [carts.id], 'only the row whose own words went'); assert.match(s.note, /^The module's text changed\. One row of the map was drafted from words that are no longer in it, so it is yours now: the thing “ivy-covered ore carts” in “The Old Mine Road”\. Read it, then approve the map again\.$/);
      assert.match(s.status, /1 row of the map is yours now/);
      const bp2 = withMap(); bp2.moduleMap.region.src = { by: 'draft', quote: 'a quote the premise never held' }; await open(bp2); s = await st();
      assert.deepEqual(s.region.src, { by: 'author' }); assert.match(s.note, /yours now: the region\./);
    });

    test('only words that are MISSING are taken over: an empty quote and one that is too long stay the checker\'s to name', async () => {
      const bp = withMap(), a = bp.moduleMap.things[0], b = bp.moduleMap.things[1]; a.src = { by: 'draft', quote: '   ' }; b.src = { by: 'draft', quote: 7 }; await open(bp);
      const s = await st(); assert.equal(s.ok, false); assert.equal(s.note, null, 'nothing was taken over');
      assert.deepEqual([by(s, a.id).src, by(s, b.id).src], [{ by: 'draft', quote: '   ' }, { by: 'draft', quote: 7 }]);
      assert.equal(s.problems.filter(p => /is drafted and has no quote/.test(p)).length, 2, s.problems.join(' | '));
      assert.match((await drawn()).words, /The map has problems\. Fix them before it is laid out\./);
    });

    test('a model\'s draft that quotes words the module does not hold is still refused whole', async () => {
      const reply = JSON.parse(SONNET); reply.places[0].quote = 'A meadow of silver bells that no page of this module mentions.';
      await open(JSON.parse(JSON.stringify(SILENCE)), JSON.stringify(reply)); await page.locator('[data-mop="draft"]').click(); await page.waitForFunction(() => !DesignerMap.view().busy);
      const got = await page.evaluate(() => ({ map: bp.moduleMap === undefined, refusal: (document.getElementById('map-refusal') || {}).textContent || '', proposal: !!document.getElementById('map-proposal'), kept: !!document.getElementById('map-kept') }));
      assert.equal(got.map, true, 'nothing is on the blueprint'); assert.equal(got.proposal, false, 'nothing is offered to apply'); assert.match(got.refusal, /its quote is not in the module's text/); assert.equal(got.kept, false);
    });

    test('a module rewritten from end to end: every drafted row is taken over, and the note names twelve and counts the rest', async () => {
      const bp = withMap(); bp.premise = 'A changed premise.'; bp.locations.forEach((l, i) => { l.description = 'Rewritten place ' + i + '.'; });
      const drafted = bp.moduleMap.places.concat(bp.moduleMap.ways, bp.moduleMap.things).filter(r => r.src && r.src.by === 'draft').length + (bp.moduleMap.region && bp.moduleMap.region.src && bp.moduleMap.region.src.by === 'draft' ? 1 : 0);
      assert.ok(drafted > 13, 'the fixture has more drafted rows than the note names: ' + drafted); await open(bp);
      const s = await st(); assert.equal(s.ok, true, s.problems.join(' | ')); assert.equal(s.rows.filter(r => r.src && r.src.by === 'draft').length, 0, 'no drafted row is left');
      assert.ok(s.note.indexOf(drafted + ' rows of the map were drafted from words that are no longer in it') >= 0, s.note);
      assert.ok(s.note.indexOf('; and ' + (drafted - 12) + ' more. Read them, then approve the map again.') >= 0, 'the rest are counted: ' + s.note.slice(-160));
      assert.equal(s.note.split('yours now: ')[1].split('; and ')[0].split('; ').length, 12, 'twelve are named');
      assert.ok(s.status.indexOf(drafted + ' rows of the map are yours now') >= 0, s.status); assert.ok((await drawn()).art, 'and the map is drawn');
    });

    for (const [name, fn] of tests) {
      if (only && name !== only) continue;
      const seen = errors.length;
      try { await fn(); assert.deepEqual(errors.slice(seen), [], 'no page error'); count++; console.log('PASS #822 stale quote ' + name); }
      catch (e) { failed++; console.error('FAIL #822 stale quote ' + name + ': ' + e.message); }
    }
  } finally { await browser.close(); }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})().catch(e => { console.error('FAIL #822 stale quote: ' + e.stack); process.exit(1); });
