// dev/tests-806-designer-maps-browser.js — the Blueprint Designer's MAPS tab (#806 steps 4 and 5, Designer v0.86): the
// draft that changes nothing until it is applied, the table that edits the facts, the checker panel, the drawing, New
// ground, Approve, and the map following the Locations tab. The real page in headless Chrome through dev/cdp-browser.js;
// the model call is intercepted and answered with the replies real models gave (dev/fixture-806-draft-*.json).
//   node dev/tests-806-designer-maps-browser.js [--only "<test name>"]
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium } = require('./cdp-browser.js');
const root = path.resolve(__dirname, '..'), shots = process.env.MAPS_SCREENSHOTS || path.join(root, 'testRuns/designer-maps-806');
fs.mkdirSync(shots, { recursive: true });
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const SILENCE = JSON.parse(read('samples/the_silence_between_leaves.blueprint')), KEY = JSON.parse(read('dev/fixture-806-silence-map.json'));
const SONNET = read('dev/fixture-806-draft-sonnet.json'), GEMINI = read('dev/fixture-806-draft-gemini.json');
const tests = []; function test(name, fn) { tests.push([name, fn]); }

(async () => {
  const browser = await chromium.launch({ headless: true }); let count = 0, failed = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, serviceWorkers: 'block' });
    await ctx.route('**/*', async route => {
      const u = new URL(route.request().url()); if (u.hostname !== 'maps.test') return route.abort();
      const file = path.resolve(root, '.' + decodeURIComponent(u.pathname)); if (!file.startsWith(root + path.sep)) return route.abort();
      try { return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }); }
      catch (e) { return route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing' }); }
    });
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://maps.test/blueprint-designer.html'); await page.waitForFunction(() => window.__bpdTest);
    // open a blueprint on the Maps tab; `map` true loads the answer key's approved map with it. The model is a stub that
    // records what it was sent and answers with `reply` (a string), fails with `reply.fail`, or waits on `reply.hold`.
    const open = async (map, reply) => page.evaluate(({ bp, reply }) => {
      __bpdTest.load(bp); __bpdTest.tab('maps'); window.__asks = [];
      window.callGM = function (msg, sys, max, model, opts) {
        window.__asks.push({ msg: msg, sys: sys, max: max, opts: opts });
        if (reply && reply.fail) return Promise.reject(new Error(reply.fail));
        if (reply && reply.hold) return new Promise(function (res) { window.__release = function () { res(reply.hold); }; });
        return Promise.resolve(reply);
      };
    }, { bp: map ? Object.assign({}, SILENCE, { moduleMap: KEY }) : SILENCE, reply: reply === undefined ? SONNET : reply });
    const settled = () => page.waitForFunction(() => !DesignerMap.view().busy);
    const st = () => page.evaluate(() => ({ state: ModuleMap.state(bp).state, words: document.getElementById('map-state').textContent, dirty: dirty, status: document.getElementById('statusline').textContent, map: bp.moduleMap ? JSON.stringify(bp.moduleMap) : null }));
    const idOf = name => page.evaluate(n => bp.moduleMap.places.find(p => p.name === n).id, name);
    const setSel = (sel, value) => page.evaluate(({ sel, value }) => { const el = document.querySelector(sel); if (!el) throw new Error('no control: ' + sel); if (el.type === 'checkbox') el.checked = value; else el.value = value; el.dispatchEvent(new Event('change', { bubbles: true })); }, { sel, value });
    const click = sel => page.locator(sel).click();

    test('the Maps tab sits after Locations; with no map it says so and offers the draft alone', async () => {
      await open(false);
      const tabs = await page.evaluate(() => __bpdTest.tabs()); assert.equal(tabs[tabs.indexOf('locs') + 1], 'maps');
      assert.equal(await page.evaluate(() => document.querySelector('#designer-tabs .tab[data-tab="maps"]').firstChild.textContent), 'Maps');
      const s = await st(); assert.equal(s.state, 'none'); assert.match(s.words, /No map yet\. This module plays story-led\./);
      assert.deepEqual(await page.evaluate(() => Array.from(document.querySelectorAll('#map-pane [data-mop]')).map(b => b.getAttribute('data-mop'))), ['draft'], 'nothing to approve, redraw or remove yet');
      assert.match(await page.evaluate(() => document.querySelector('#map-pane .empty').textContent), /Until a map is approved, this module plays as it does today/);
      assert.equal(await page.evaluate(() => document.getElementById('app').className), 'wide', 'the Maps tab takes the wide page');
      await page.evaluate(() => __bpdTest.tab('meta')); assert.equal(await page.evaluate(() => document.getElementById('app').className), '', 'and gives it back');
      for (const f of ['tndmaps.js', 'module-map.js', 'module-map-draft.js', 'module-map-layout.js', 'designer-map.js', 'atlas-public-sheet.js']) assert.ok(await page.evaluate(f => !!document.querySelector('script[src="' + f + '"]'), f), 'the page loads ' + f);
    });

    test('Draft the map: one request holding the module\'s words, then a proposal that changes nothing until it is applied', async () => {
      await open(false, { hold: SONNET });
      await click('[data-mop="draft"]');
      await page.waitForFunction(() => window.__asks.length === 1);
      const waiting = await page.evaluate(() => ({ status: document.getElementById('statusline').textContent, disabled: document.querySelector('[data-mop="draft"]').disabled }));
      assert.match(waiting.status, /^Drafting the map. \d+s$/, 'the wait counts its seconds: ' + waiting.status); assert.equal(waiting.disabled, true, 'a second draft cannot start under the first');
      const ask = await page.evaluate(() => ({ same: window.__asks[0].msg === ModuleMapDraft.request(bp), sys: window.__asks[0].sys, max: window.__asks[0].max, opts: window.__asks[0].opts }));
      assert.equal(ask.same, true, 'the request is the tested one, whole'); assert.deepEqual([ask.max, ask.opts.noHistory, ask.opts.kind], [6000, true, 'map-draft']); assert.match(ask.sys, /extract facts/);
      await page.evaluate(() => window.__release()); await settled();
      let s = await st(); assert.equal(s.map, null, 'nothing is on the blueprint yet'); assert.equal(s.dirty, false); assert.match(s.status, /A draft of the map is ready to read\. Nothing has changed yet\./);
      const box = await page.evaluate(() => document.getElementById('map-proposal').textContent);
      assert.match(box, /A draft is ready\. Nothing has changed yet\./); assert.match(box, /23 new, 0 changed, 0 no longer stated and removed, 0 of yours kept as you wrote them, 0 the same\./); assert.match(box, /"The Willow Mother's Bower" has no way/, 'the draft\'s warnings are shown before it is applied');
      await click('[data-mop="apply"]');
      s = await st(); assert.equal(s.state, 'unapproved'); assert.match(s.words, /Drafted, not approved\. The game ignores it until you approve\./); assert.equal(s.dirty, true);
      const m = JSON.parse(s.map); assert.deepEqual([m.places.length, m.ways.length, m.things.length], [10, 5, 7]); assert.match(m.seed, /^the-silence-between-leaves-[0-9a-z]+$/, 'the map takes a seed of its own');
      assert.equal(await page.evaluate(() => document.querySelectorAll('.map-place').length), 10); assert.equal(await page.evaluate(() => !!document.getElementById('map-proposal')), false, 'the proposal is gone once applied');
      await open(false); await click('[data-mop="draft"]'); await settled(); await click('[data-mop="dismiss"]');
      s = await st(); assert.equal(s.map, null); assert.equal(await page.evaluate(() => !!document.getElementById('map-proposal')), false, 'a discarded draft leaves nothing');
    });

    test('a refused draft, a failed request and a blueprint swapped in mid-draft each change nothing and say why', async () => {
      const bad = JSON.parse(SONNET); bad.places.push({ name: 'The Hidden Vale', inside: null, kind: 'country', quote: bad.places[0].quote });
      await open(true, JSON.stringify(bad)); const before = (await st()).map;
      await click('[data-mop="draft"]'); await settled();
      let s = await st(); assert.equal(s.map, before, 'the map is as it was'); assert.match(s.status, /The draft was refused\. Nothing changed\./);
      assert.match(await page.evaluate(() => document.getElementById('map-refusal').textContent), /names a place that is not a location: "The Hidden Vale"/);
      await click('#map-refusal [data-mop="dismiss"]'); assert.equal(await page.evaluate(() => !!document.getElementById('map-refusal')), false);
      await open(true, { fail: 'HTTP 503: the model is busy' }); await click('[data-mop="draft"]'); await settled();
      s = await st(); assert.equal(s.map, before); assert.match(s.status, /^Drafting the map failed: HTTP 503: the model is busy$/, 'the reason is said and the clock has stopped');
      await open(true, { hold: GEMINI }); await click('[data-mop="draft"]'); await page.waitForFunction(() => window.__asks.length === 1);
      await page.evaluate(b => { __bpdTest.load(b); __bpdTest.tab('maps'); window.__release(); }, Object.assign({}, SILENCE, { name: 'Another module' })); await settled();
      s = await st(); assert.equal(s.map, null, 'the other blueprint got no map'); assert.match(s.status, /another blueprint was opened while its map was being drafted\. The draft was not used\./);
      assert.equal(await page.evaluate(() => !!document.getElementById('map-proposal')), false);
      await open(false); await click('[data-mop="draft"]'); await settled(); assert.equal(await page.evaluate(() => !!document.getElementById('map-proposal')), true);
      await page.evaluate(b => { __bpdTest.load(b); __bpdTest.tab('maps'); }, Object.assign({}, SILENCE, { name: 'A third module' }));
      assert.deepEqual(await page.evaluate(() => [!!document.getElementById('map-proposal'), DesignerMap.view().proposal, !!bp.moduleMap]), [false, null, false], 'a draft waiting to be applied does not follow the author into another blueprint');
      await open(true); await page.evaluate(() => { bp.locations = []; __bpdTest.rerender(); }); await click('[data-mop="draft"]');
      assert.match((await st()).status, /no locations to map/); assert.equal(await page.evaluate(() => window.__asks.length), 0, 'no request is sent for a blueprint with no locations');
    });

    test('the table edits the facts: a changed value makes a drafted row the author\'s, a mark does not, a way reads from either end', async () => {
      await open(true); const clearing = await idOf('The Boundary Clearing'), heart = await idOf('The Ironwood Heart');
      const row = (list, f) => page.evaluate(({ list, f }) => { const r = bp.moduleMap[list].find(new Function('x', 'return ' + f)); return r ? JSON.parse(JSON.stringify(r)) : null; }, { list, f });
      const west = await row('ways', 'x.bearing==="W"'); assert.equal(west.src.by, 'draft');
      assert.equal(await page.evaluate(id => document.querySelector('[data-mset="way|' + id + '|bearing"]').value, west.id), 'W');
      await setSel('[data-mset="way|' + west.id + '|known"]', 'arrival');
      let w = await row('ways', 'x.id==="' + west.id + '"'); assert.deepEqual([w.known, w.src.by, !!w.src.quote], ['arrival', 'draft', true], 'the author\'s mark leaves the row the draft\'s');
      assert.equal((await st()).state, 'unapproved', 'and any edit asks for approval again');
      await setSel('[data-mset="way|' + west.id + '|bearing"]', 'NW');
      w = await row('ways', 'x.id==="' + west.id + '"'); assert.deepEqual([w.bearing, w.src], ['NW', { by: 'author' }], 'a changed fact is the author\'s, and its quote goes');
      await page.evaluate(id => DesignerMap.click('open', id), heart);
      assert.equal(await page.evaluate(id => document.querySelector('[data-mset="way|' + id + '|bearingBack"]').value, west.id), 'SE', 'from the Heart the same way leads the other way');
      await setSel('[data-mset="way|' + west.id + '|bearingBack"]', 'E'); assert.equal((await row('ways', 'x.id==="' + west.id + '"')).bearing, 'W', 'set from the far end, stored from the near one');
      await setSel('[data-mset="way|' + west.id + '|bearingBack"]', ''); assert.ok(!('bearing' in (await row('ways', 'x.id==="' + west.id + '"'))), 'no direction: the field is gone, not empty');
      await setSel('[data-mset="place|' + heart + '|kind"]', 'country'); const h = await row('places', 'x.id==="' + heart + '"'); assert.deepEqual([h.kind, 'form' in h, h.src.by], ['country', false, 'author'], 'open country has no form');
      await click('[data-mop="addthing"][data-id="' + heart + '"]'); let t = await row('things', 'x.name==="new thing 1"'); assert.deepEqual([t.place, t.src], [heart, { by: 'author' }]);
      await setSel('[data-mset="thing|' + t.id + '|name"]', '  the  moon gate '); assert.equal((await row('things', 'x.id==="' + t.id + '"')).name, 'the moon gate');
      const halls = await row('things', 'x.name==="living halls"'); await setSel('[data-mset="thing|' + t.id + '|near"]', halls.id); assert.equal((await row('things', 'x.id==="' + t.id + '"')).near, halls.id);
      await click('[data-mop="delthing"][data-id="' + halls.id + '"]'); assert.equal(await row('things', 'x.name==="living halls"'), null); assert.ok(!('near' in (await row('things', 'x.id==="' + t.id + '"'))), 'a thing that is removed takes the pointers at it');
      const ways = JSON.parse((await st()).map).ways.length; await page.evaluate(id => DesignerMap.click('open', id), clearing); await page.evaluate(id => DesignerMap.click('open', id), clearing);
      await page.evaluate(({ a, b }) => { DesignerMap.click('open', a); document.getElementById('map-addway-' + a).value = b; }, { a: heart, b: await idOf('The Waystone Arch') });
      await click('[data-mop="addway"][data-id="' + heart + '"]'); const added = JSON.parse((await st()).map).ways; assert.equal(added.length, ways + 1); assert.deepEqual(added[added.length - 1].src, { by: 'author' });
      await click('[data-mop="delway"][data-id="' + added[added.length - 1].id + '"]'); assert.equal(JSON.parse((await st()).map).ways.length, ways);
      const mine = await idOf('The Down Below'); await page.evaluate(id => DesignerMap.click('open', id), mine);
      const hall = await row('things', 'x.name==="Grist\'s hall"'), cart = await row('things', 'x.name==="cart entrance"');
      await setSel('[data-mset="thing|' + hall.id + '|entrance"]', true); await setSel('[data-mset="thing|' + hall.id + '|leads"]', await idOf('The Old Mine Road')); await setSel('[data-mset="thing|' + hall.id + '|join:' + cart.id + '"]', true);
      let g = await row('things', 'x.id==="' + hall.id + '"'); assert.deepEqual([g.entrance, g.leads, g.joins], [true, await idOf('The Old Mine Road'), [cart.id]]);
      await setSel('[data-mset="thing|' + hall.id + '|join:' + cart.id + '"]', false); await setSel('[data-mset="thing|' + hall.id + '|entrance"]', false);
      g = await row('things', 'x.id==="' + hall.id + '"'); assert.ok(!('entrance' in g) && !('leads' in g) && !('joins' in g), 'unticked, they leave no empty field behind');
      assert.equal(await page.evaluate(id => !!document.querySelector('[data-mset="thing|' + id + '|entrance"]'), hall.id), true, 'a thing in a mine has the entrance box');
      const stones = (await row('things', 'x.name==="Mossy stones"')).id; await page.evaluate(id => DesignerMap.click('open', id), clearing);
      assert.deepEqual(await page.evaluate(id => [!!document.querySelector('[data-mset="thing|' + id + '|name"]'), !!document.querySelector('[data-mset="thing|' + id + '|entrance"]')], stones), [true, false], 'a thing in open country is shown with no entrance box');
    });

    test('the checker panel names each problem and warning, opens its row, and Approve waits for a map with no problem', async () => {
      await open(true); assert.match(await page.evaluate(() => document.getElementById('map-check').textContent), /The checker finds nothing to fix\./);
      assert.equal(await page.evaluate(() => document.querySelector('[data-mop="approve"]').disabled), true, 'an approved map has nothing to approve');
      const stones = await page.evaluate(() => bp.moduleMap.things.find(t => t.name === 'Mossy stones').id), heart = await idOf('The Ironwood Heart');
      await setSel('[data-mset="thing|' + stones + '|name"]', 'SlumberCrag'); await page.waitForFunction(() => !DesignerMap.view().pending);/* a typed name redraws the pane a moment later, so a click on its way is not lost */
      let s = await st(); assert.equal(s.state, 'unapproved'); assert.equal(await page.evaluate(() => document.querySelector('[data-mop="approve"]').disabled), true, 'a map with a problem cannot be approved');
      assert.match(await page.evaluate(() => document.querySelector('#map-check .p').textContent), /"SlumberCrag" in "The Boundary Clearing" is a character, not a thing/);
      assert.match(await page.evaluate(() => document.querySelector('.map-place .map-bad').textContent), /1 problem/, 'the place\'s head counts it');
      await page.evaluate(() => DesignerMap.click('approve')); s = await st();
      assert.equal(s.state, 'unapproved'); assert.match(s.status, /The map has problems\. Fix them before approving\./, 'asked past the disabled button, Approve still refuses');
      await page.evaluate(id => DesignerMap.click('open', id), heart); await click('#map-check .p');
      assert.deepEqual(await page.evaluate(() => [DesignerMap.view().active, DesignerMap.view().open[DesignerMap.view().active]]), [await idOf('The Boundary Clearing'), true], 'a click on a finding selects and expands the place it is in');
      await setSel('[data-mset="thing|' + stones + '|name"]', 'mossy stones'); await page.evaluate(id => DesignerMap.click('open', id), heart); await setSel('[data-mset="place|' + heart + '|form"]', '');
      assert.match(await page.evaluate(() => document.querySelector('#map-check .w').textContent), /"The Ironwood Heart" is a settlement with no form/);
      assert.equal(await page.evaluate(() => document.querySelector('[data-mop="approve"]').disabled), false, 'a warning does not stand in the way');
      await click('[data-mop="approve"]'); s = await st(); assert.equal(s.state, 'approved'); assert.match(s.words, /^Approved\./); assert.match(s.status, /The map is approved\./);
      assert.equal(JSON.parse(s.map).approved, await page.evaluate(() => ModuleMap.stamp(bp)));
      await page.evaluate(() => { const l = bp.locations[0]; l.description = l.description.replace('Forest road west', 'A forest road leads away'); __bpdTest.rerender(); });
      s = await st(); assert.equal(s.state, 'stale'); assert.match(s.words, /Approved, but something changed under it/);
      assert.match(await page.evaluate(() => document.querySelector('#map-check .p').textContent), /its quote is not in the module's text/, 'a location\'s text edited under the map names the row whose words are gone');
    });

    test('the drawing: the region and a sheet from the facts and the seed; New ground redraws and asks again; a place not drawn says why', async () => {
      await open(true); await page.waitForFunction(() => !!document.querySelector('#map-region svg'));
      assert.equal(await page.evaluate(() => !!document.getElementById('map-sheet')), false, 'the region is the selection first, and it is drawn alone');
      const drawn = await page.evaluate(() => ({ region: document.querySelector('#map-region svg').outerHTML, regionText: document.querySelector('#map-region svg').textContent }));
      await page.evaluate(id => DesignerMap.click('open', id), await idOf('The Boundary Clearing')); await page.waitForFunction(() => !!document.querySelector('#map-sheet svg'));
      Object.assign(drawn, await page.evaluate(() => ({ cap: document.getElementById('map-sheet-cap').textContent, sheet: document.querySelector('#map-sheet svg').textContent, both: !!document.getElementById('map-region') })));
      assert.equal(drawn.cap, 'The Boundary Clearing'); assert.equal(drawn.both, false, 'a place selected: its sheet alone'); assert.match(drawn.sheet, /to The Ironwood Heart/); assert.match(drawn.sheet, /Mossy stones/);
      for (const n of ['The Ironwood Heart', 'The Twilight Marsh', 'The Old Mine Road', 'The Down Below', 'The Waystone Arch']) assert.ok(drawn.regionText.indexOf(n) >= 0, 'on the region: ' + n);
      assert.ok(drawn.regionText.indexOf('Reedglass Keep') < 0, 'a place inside another is not on the region');
      await page.screenshot({ path: path.join(shots, 'maps-tab.png') });
      await page.evaluate(id => DesignerMap.click('open', id), await idOf('The Twilight Marsh')); await page.waitForFunction(() => document.getElementById('map-sheet-cap').textContent === 'The Twilight Marsh');
      assert.match(await page.evaluate(() => document.querySelector('#map-sheet svg').textContent), /Reedglass Keep/);
      await page.evaluate(id => DesignerMap.click('open', id), await idOf('The Iron Cells'));
      assert.match(await page.evaluate(() => document.getElementById('map-sheet-why').textContent), /Not drawn before play: a chamber of "The Down Below": drawn on that sheet\./);
      await page.evaluate(() => DesignerMap.click('open', 'region')); await page.waitForFunction(() => !!document.querySelector('#map-region svg'));
      assert.equal(await page.evaluate(() => document.querySelector('.map-cols').classList.contains('zoom')), false); await click('#map-region');
      assert.equal(await page.evaluate(() => document.querySelector('.map-cols').classList.contains('zoom')), true, 'a click on the drawing enlarges it'); await click('#map-region');
      const seed = await page.evaluate(() => bp.moduleMap.seed); await click('[data-mop="ground"]'); await page.waitForFunction(() => !!document.querySelector('#map-region svg'));
      const s = await st(), m = JSON.parse(s.map); assert.notEqual(m.seed, seed); assert.match(m.seed, /^the-silence-between-leaves-[0-9a-z]+$/); assert.equal(s.state, 'unapproved', 'other ground is another drawing: it needs approving again');
      assert.notEqual(await page.evaluate(() => document.querySelector('#map-region svg').outerHTML), drawn.region, 'and the region is drawn anew');
      await page.evaluate(() => { bp.moduleMap.places[1].kind = 'town'; __bpdTest.rerender(); });
      assert.match(await page.evaluate(() => document.getElementById('map-draw-why').textContent), /The map has problems\. Fix them before it is laid out\./, 'a map with a problem is not drawn, and says so');
    });

    test('the player on arrival: only what the author marked shows; the whole map is one click back', async () => {
      await open(true); const start = await idOf('The Boundary Clearing'), sel = id => page.evaluate(x => DesignerMap.click('open', x), id);
      await click('[data-mop="view"][data-id="arrival"]'); await page.waitForFunction(() => !!document.querySelector('#map-region svg'));
      let a = { region: await page.evaluate(() => document.querySelector('#map-region svg').textContent) };
      await sel(start); await page.waitForFunction(() => !!document.querySelector('#map-sheet svg'));
      Object.assign(a, await page.evaluate(() => ({ sheet: document.querySelector('#map-sheet svg').textContent, cap: document.getElementById('map-sheet-cap').textContent })));
      assert.equal(a.cap, 'The Boundary Clearing, on arrival'); assert.ok(a.region.indexOf('The Boundary Clearing') >= 0 && a.region.indexOf('The Ironwood Heart') < 0, 'the region shows the starting place alone');
      assert.ok(a.sheet.indexOf('to The Ironwood Heart') < 0 && a.sheet.indexOf('Mossy stones') < 0, 'nothing is marked, so nothing of the map shows');
      const west = await page.evaluate(() => bp.moduleMap.ways.find(w => w.bearing === 'W').id), stones = await page.evaluate(() => bp.moduleMap.things.find(t => t.name === 'Mossy stones').id);
      await setSel('[data-mset="way|' + west + '|known"]', 'arrival'); await setSel('[data-mset="thing|' + stones + '|known"]', 'common'); await page.waitForFunction(() => !!document.querySelector('#map-sheet svg'));
      a = await page.evaluate(() => document.querySelector('#map-sheet svg').textContent);
      assert.ok(a.indexOf('to The Ironwood Heart') >= 0 && a.indexOf('Mossy stones') >= 0 && a.indexOf('to The Twilight Marsh') < 0, 'a way seen on arrival and a thing commonly known show; the rest stay hidden');
      await sel('region'); await page.waitForFunction(() => !!document.querySelector('#map-region svg'));
      assert.deepEqual(await page.evaluate(() => [DesignerMap.view().drawn.view, DesignerMap.view().drawn.places, DesignerMap.view().drawn.heard]), ['arrival', 2, 1], 'a way the player knows puts the place it leads to on the region, as heard of (owner 2026-11-30)');
      const reg = await page.evaluate(() => document.querySelector('#map-region svg').textContent); assert.ok(reg.indexOf('The Ironwood Heart') >= 0 && reg.indexOf('The Twilight Marsh') < 0, 'the place heard of is named on the region; no other is');
      assert.match(await page.evaluate(() => document.querySelector('#map-draw .map-cap').textContent), /and 1 place the party has heard of\.$/);
      await page.screenshot({ path: path.join(shots, 'maps-tab-arrival.png') });
      // a place that is not the starting place: as the party first stands in it, with only what the author marked there
      const heartId = await idOf('The Ironwood Heart'), court = await page.evaluate(() => bp.moduleMap.things.find(t => t.name === 'public court').id);
      await sel(heartId); await page.waitForFunction(() => /as the player first sees it$/.test((document.getElementById('map-sheet-cap') || {}).textContent || ''));
      let hs = await page.evaluate(() => document.querySelector('#map-sheet svg').textContent); assert.ok(hs.indexOf('public court') < 0 && hs.indexOf('living halls') < 0, 'nothing of the Heart is marked: nothing of the map shows there');
      assert.ok(hs.indexOf('to The Boundary Clearing') >= 0, 'but the way marked seen on arrival is seen from this end too');
      await setSel('[data-mset="thing|' + court + '|known"]', 'arrival'); await page.waitForFunction(() => /public court/.test((document.querySelector('#map-sheet svg') || {}).textContent || ''));
      hs = await page.evaluate(() => document.querySelector('#map-sheet svg').textContent); assert.ok(hs.indexOf('living halls') < 0, 'the court marked seen on arrival shows; the halls do not');
      await click('[data-mop="view"][data-id="gm"]'); await page.waitForFunction(() => /living halls/.test((document.querySelector('#map-sheet svg') || {}).textContent || ''));
      await sel(start); await page.waitForFunction(() => document.getElementById('map-sheet-cap').textContent === 'The Boundary Clearing');
      assert.match(await page.evaluate(() => document.querySelector('#map-sheet svg').textContent), /to The Twilight Marsh/);
    });

    test('the map follows the Locations tab, rides the saved file and the draft on this device, and can be removed', async () => {
      await open(true); const clearing = await idOf('The Boundary Clearing'), rows = JSON.parse((await st()).map);
      await page.evaluate(() => { __bpdTest.fieldSet('loc', 0, 0, 'name', 'The Border Glade'); __bpdTest.rerender(); });
      let m = JSON.parse((await st()).map); assert.equal(m.places.find(p => p.id === clearing).name, 'The Border Glade', 'a renamed location renames its place');
      assert.deepEqual([m.ways.length, m.things.length], [rows.ways.length, rows.things.length], 'and keeps every row'); assert.equal(await page.evaluate(() => ModuleMap.check(bp).ok), true);
      const out = await page.evaluate(() => __bpdTest.out()); assert.ok(out.moduleMap && out.moduleMap.places.length === 10, 'the saved file carries the map'); assert.ok(out.locations.every(l => !('_mid' in l)), 'and none of the page\'s view state');
      await page.evaluate(() => { bp.locations.splice(2, 1); __bpdTest.rerender(); });
      const s = await st(); m = JSON.parse(s.map);
      assert.ok(!m.places.some(p => p.name === 'The Twilight Marsh') && !m.things.some(t => t.name === 'reed villages'), 'a deleted location takes its place and its things'); assert.ok(m.places.every(p => p.inside !== rows.places[2].id), 'nothing is left inside it');
      assert.match(s.status, /A location was removed, and 6 rows of the map went with it\./, 'and the status line says how much went: ' + s.status);
      await page.evaluate(() => designerDrafts.flush()); await page.reload(); await page.waitForFunction(() => window.__bpdTest);
      assert.equal(await page.evaluate(() => JSON.stringify(bp.moduleMap)), s.map, 'the draft kept on this device holds the map');
      assert.deepEqual(await page.evaluate(() => [DesignerMap.publishNote(bp), DesignerMap.publishNote({ locations: [] })]), ['This module\'s map is not approved, so it will play story-led.', 'This module has no map and will play story-led.']);
      await page.evaluate(b => { __bpdTest.load(b); }, Object.assign({}, SILENCE, { moduleMap: KEY })); assert.equal(await page.evaluate(() => DesignerMap.publishNote(bp)), '', 'an approved map needs no warning at publishing');
      assert.ok(read('blueprint-designer.html').indexOf("<p id='catalog-map-note'") >= 0, 'the publish dialog has the line');
      await page.evaluate(() => { __bpdTest.tab('maps'); window.confirm = function () { return false; }; }); await click('[data-mop="remove"]'); assert.ok((await st()).map, 'Remove asks first');
      await page.evaluate(() => { window.confirm = function () { return true; }; }); await click('[data-mop="remove"]');
      const gone = await st(); assert.equal(gone.map, null); assert.equal(gone.state, 'none'); assert.ok(!('moduleMap' in (await page.evaluate(() => __bpdTest.out()))), 'a removed map leaves no field in the file');
    });

    // THE INDEPENDENT REVIEW of 2026-11-29 found each of these by running the page; every one saved wrong data or lost work.
    test('review: a removed map leaves no link behind, and a review fix that renames a location keeps its place', async () => {
      await open(true); await page.evaluate(() => { window.confirm = function () { return true; }; }); await click('[data-mop="remove"]');
      assert.ok(await page.evaluate(() => bp.locations.every(l => !('_mid' in l))), 'with the map gone no location keeps a link to a place');
      await page.evaluate(() => { const l = bp.locations; const t = l[1]; l[1] = l[2]; l[2] = t; __bpdTest.rerender(); });/* the Marsh moves above the Heart */
      await click('[data-mop="draft"]'); await settled(); await click('[data-mop="apply"]');
      const facts = await page.evaluate(() => bp.moduleMap.places.filter(p => /Marsh$|Heart$/.test(p.name)).map(p => [p.name, p.kind, p.ground || null]).sort());
      assert.deepEqual(facts, [['The Ironwood Heart', 'settlement', null], ['The Twilight Marsh', 'country', 'marsh']], 'the applied draft is the one that was read: no place takes another\'s facts');
      await page.evaluate(({ bp: b, map }) => { const x = Object.assign({}, b, { moduleMap: map }); x.review = { findings: [{ section: 'locations', issue: 'The name of the mine is vague.', fixes: ['Rename The Down Below to Grist\'s Deep.'] }] }; __bpdTest.load(x); __bpdTest.tab('maps'); }, { bp: SILENCE, map: KEY });
      await page.evaluate(() => { window.llmReady = function () { return true; }; const loc = JSON.parse(JSON.stringify(bp.locations.find(l => l.name === 'The Down Below'), (k, v) => k.charAt(0) === '_' ? undefined : v)); loc.name = "Grist's Deep"; window.callGM = function () { return Promise.resolve(JSON.stringify({ patches: [{ section: 'locations', name: 'The Down Below', item: loc }], note: 'renamed' })); }; });
      await page.evaluate(() => __bpdTest.applyFinding(0)); await page.waitForFunction(() => bp.locations.some(l => l.name === "Grist's Deep"));
      await page.evaluate(() => __bpdTest.rerender());
      const after = await page.evaluate(() => ({ n: [bp.moduleMap.places.length, bp.moduleMap.ways.length, bp.moduleMap.things.length], mine: bp.moduleMap.places[6].name }));
      assert.deepEqual(after, { n: [10, 7, 16], mine: "Grist's Deep" }, 'the place is renamed with its location, and every row stays');
    });

    test('review: a waiting draft is applied onto the map as it is now; a map this page cannot read builds no table', async () => {
      await open(true, GEMINI); await click('[data-mop="draft"]'); await settled(); assert.equal(await page.evaluate(() => !!document.getElementById('map-proposal')), true);
      const clearing = await idOf('The Boundary Clearing'); await click('[data-mop="addthing"][data-id="' + clearing + '"]');
      const mine = await page.evaluate(() => bp.moduleMap.things.find(t => t.name === 'new thing 1').id); await setSel('[data-mset="thing|' + mine + '|name"]', 'the hanging tree');
      await click('[data-mop="apply"]');
      assert.ok(await page.evaluate(() => bp.moduleMap.things.some(t => t.name === 'the hanging tree' && t.src.by === 'author')), 'what the author added while the draft waited is still there');
      assert.match((await st()).status, /The draft is applied\./);
      for (const junk of ['junk', {}, { v: 1, seed: 's', next: 3, places: [null], ways: [], things: [] }, { v: 1, seed: 's', next: 3, places: [{ id: "m2'><img src=x onerror=\"window.__xss=1\">", name: 'The Boundary Clearing', kind: 'country', src: { by: 'author' } }], ways: [], things: [{ id: "m1' onmouseover='window.__xss=2", place: 'm2', name: 'x', src: { by: 'author' } }] }]) {
        await page.evaluate(b => { window.__xss = 0; __bpdTest.load(b); __bpdTest.tab('maps'); }, Object.assign({}, SILENCE, { moduleMap: junk })); await page.waitForTimeout(150);
        const seen = await page.evaluate(() => ({ box: !!document.getElementById('map-unreadable'), rows: document.querySelectorAll('.map-place, #map-pane img, #map-pane [onmouseover], #map-pane [onerror]').length, xss: window.__xss, ops: Array.from(document.querySelectorAll('#map-pane [data-mop]')).map(b => b.getAttribute('data-mop')), name: bp.name }));
        assert.deepEqual(seen, { box: true, rows: 0, xss: 0, ops: ['remove'], name: SILENCE.name }, 'nothing of it is built into the page, and the only way on is to remove it: ' + JSON.stringify(junk).slice(0, 50));
      }
      await page.evaluate(() => { window.confirm = function () { return true; }; }); await click('[data-mop="remove"]'); assert.equal((await st()).state, 'none', 'and Remove works on it');
    });

    test('review: rows that go with a deleted location are said whatever ran first; a place that never had a location is kept; the layout\'s words are shown', async () => {
      await open(true); await page.evaluate(() => { window.confirm = function () { return true; }; __bpdTest.tab('locs'); });
      await page.evaluate(() => { document.querySelectorAll('#app [data-op="delloc"]')[2].click(); });/* the page's own delete button on The Twilight Marsh */
      const s = await page.evaluate(() => ({ status: document.getElementById('statusline').textContent, places: bp.moduleMap.places.length }));
      assert.equal(s.places, 9); assert.match(s.status, /A location was removed, and 6 rows of the map went with it\./, 'said after the button, not only after a bare redraw: ' + s.status);
      const cased = JSON.parse(JSON.stringify(SILENCE)); cased.locations[9].name = 'The waystone Arch';
      await page.evaluate(b => { __bpdTest.load(b); __bpdTest.tab('maps'); }, Object.assign(cased, { moduleMap: KEY }));
      const kept = await page.evaluate(() => ({ n: [bp.moduleMap.places.length, bp.moduleMap.ways.length, bp.moduleMap.things.length], dirty: dirty, check: document.getElementById('map-check').textContent }));
      assert.deepEqual(kept.n, [10, 7, 16], 'a file whose location name does not match loses nothing on loading'); assert.equal(kept.dirty, false); assert.match(kept.check, /"The Waystone Arch" is not a location of this blueprint/, 'the checker names it instead');
      await open(true); await page.evaluate(() => { const t = bp.moduleMap.things.find(x => x.name === 'marsh drainage culvert'); delete t.joins; t.src = { by: 'author' }; DesignerMap.click('open', bp.moduleMap.places[6].id); });
      await page.waitForFunction(() => !!document.getElementById('map-notes'));
      assert.match(await page.evaluate(() => document.getElementById('map-notes').textContent), /"marsh drainage culvert" in "The Down Below" is an entrance that joins nothing\. It is not drawn; join it to a chamber\./, 'what the layout says is on the page');
      await page.evaluate(() => DesignerMap.click('open', bp.moduleMap.places[3].id)); await page.waitForFunction(() => document.getElementById('map-sheet-cap').textContent === 'Reedglass Keep');
      assert.deepEqual(await page.evaluate(() => [/dry prison rooms/.test(document.querySelector('#map-sheet svg').textContent), !!document.getElementById('map-lost')]), [true, false], 'both of the keep\'s rooms are drawn (review finding 8), and nothing is listed as lost');
      await page.evaluate(() => { const k = bp.moduleMap.places[3].id; for (let i = 2; i < 8; i++) bp.moduleMap.things.push({ id: ModuleMap.newId(bp.moduleMap), place: k, name: 'room ' + i, src: { by: 'author' } }); __bpdTest.rerender(); }); await page.waitForFunction(() => !!document.getElementById('map-lost'));
      assert.match(await page.evaluate(() => document.getElementById('map-lost').textContent), /Found no room on this sheet: room 6, room 7\./, 'and what a full building has no room for is said');
      await page.evaluate(() => DesignerMap.click('open', 'region')); await page.waitForFunction(() => !!document.querySelector('#map-region svg'));
      const before = await page.evaluate(() => document.querySelector('#map-region svg').outerHTML); await page.evaluate(() => { bp.startingLocation = 'The Waystone Arch'; __bpdTest.rerender(); }); await page.waitForTimeout(200);
      assert.notEqual(await page.evaluate(() => document.querySelector('#map-region svg').outerHTML), before, 'a changed starting location redraws the region');
    });

    test('review (row 807): a click after typing a name lands; an edit takes what no longer applies; on arrival a place inside shows only by a known way', async () => {
      // finding 19: real typing, then one real click. The change fires as the box loses the focus, between mouse down and up.
      await open(true); const stones = await page.evaluate(() => bp.moduleMap.things.find(t => t.name === 'Mossy stones').id);
      await page.locator('[data-mset="thing|' + stones + '|name"]').fill('mossy cairn'); await click('[data-mop="approve"]');
      let s = await st(); assert.equal(JSON.parse(s.map).things.find(t => t.id === stones).name, 'mossy cairn', 'the name is committed');
      assert.equal(s.state, 'approved', 'and the click that took the focus away still approved the map: ' + s.status); assert.equal(s.dirty, true);
      const heartId = await idOf('The Ironwood Heart'); await page.evaluate(id => DesignerMap.click('open', id), heartId);
      const halls = await page.evaluate(() => bp.moduleMap.things.find(t => t.name === 'living halls').id), walks = await page.evaluate(() => bp.moduleMap.things.find(t => t.name === 'suspended walks').id);
      const besideList = () => page.evaluate(id => Array.from(document.querySelector('[data-mset="thing|' + id + '|near"]').options).map(o => o.textContent), walks);
      await page.locator('[data-mset="thing|' + halls + '|name"]').fill('the high halls');
      assert.ok((await besideList()).indexOf('the high halls') < 0, 'while a name is being typed the table is left alone, so the box keeps the focus');
      await page.evaluate(id => { document.querySelector('[data-mset="thing|' + id + '|name"]').dispatchEvent(new Event('change', { bubbles: true })); }, halls);
      assert.equal(await page.evaluate(() => DesignerMap.view().pending), true, 'the box has lost the focus: a redraw is owed'); await page.waitForFunction(() => !DesignerMap.view().pending);
      assert.ok((await besideList()).indexOf('the high halls') >= 0, 'with no click on its way the pane redraws by itself: the new name is in the other rows\' lists');
      // finding 20: the mine becomes open country; its entrances and joins have no control left, so they go with the edit
      await open(true); const mine = await idOf('The Down Below'); await page.evaluate(id => DesignerMap.click('open', id), mine); await setSel('[data-mset="place|' + mine + '|kind"]', 'country');
      s = await st(); const m = JSON.parse(s.map); assert.ok(m.things.filter(t => t.place === mine).every(t => !t.entrance && !t.leads && !t.joins), 'no way in and no join is left on open country');
      assert.match(s.status, /4 things lost a way in or a join that no longer applies\./, s.status); assert.equal(await page.evaluate(() => ModuleMap.check(bp).problems.filter(p => /entrance|joins/.test(p.text)).length), 0, 'so the edit leaves no problem the table cannot fix');
      await open(true); const cells = await idOf('The Iron Cells'); await page.evaluate(id => DesignerMap.click('open', id), cells); await setSel('[data-mset="place|' + cells + '|inside"]', '');
      s = await st(); assert.ok(JSON.parse(s.map).things.every(t => !t.joins || t.joins.indexOf(cells) < 0), 'a place moved out of the mine is no longer joined to its chambers'); assert.match(s.status, /1 thing lost a way in or a join that no longer applies\./);
      // finding 24: the story starts in the marsh; the keep inside it shows on arrival only when a way the player knows leads to it
      await open(true); await page.evaluate(() => { bp.startingLocation = 'The Twilight Marsh'; __bpdTest.rerender(); }); await click('[data-mop="view"][data-id="arrival"]'); await page.evaluate(id => DesignerMap.click('open', id), await idOf('The Twilight Marsh')); await page.waitForFunction(() => !!document.querySelector('#map-sheet svg'));
      let a = await page.evaluate(() => ({ cap: document.getElementById('map-sheet-cap').textContent, text: document.querySelector('#map-sheet svg').textContent }));
      assert.equal(a.cap, 'The Twilight Marsh, on arrival'); assert.ok(a.text.indexOf('Reedglass Keep') < 0 && a.text.indexOf('Bower') < 0, 'an unmarked place inside is not shown');
      const marsh = await idOf('The Twilight Marsh'), toKeep = await page.evaluate(() => bp.moduleMap.ways.find(w => w.to === bp.moduleMap.places.find(p => p.name === 'Reedglass Keep').id).id);
      await page.evaluate(id => DesignerMap.click('open', id), marsh); await setSel('[data-mset="way|' + toKeep + '|known"]', 'arrival'); await page.waitForFunction(() => /Reedglass Keep/.test((document.querySelector('#map-sheet svg') || {}).textContent || ''));
      assert.ok((await page.evaluate(() => document.querySelector('#map-sheet svg').textContent)).indexOf('Bower') < 0, 'the keep shows by its known way; the bower still does not');
      await page.evaluate(() => { bp.startingLocation = 'Reedglass Keep'; __bpdTest.rerender(); }); await page.waitForFunction(() => document.getElementById('map-sheet-cap').textContent === 'The Twilight Marsh, as the player first sees it');
      await page.evaluate(id => DesignerMap.click('open', id), await idOf('Reedglass Keep')); await page.waitForFunction(() => document.getElementById('map-sheet-cap').textContent === 'Reedglass Keep, on arrival');
    });

    test('sections (owner 2026-11-30): the region is the first section; any number are expanded; one is selected, by its title bar, and it alone is drawn', async () => {
      await open(true); const clearing = await idOf('The Boundary Clearing'), heart = await idOf('The Ironwood Heart'), marsh = await idOf('The Twilight Marsh');
      const look = () => page.evaluate(() => ({ secs: Array.from(document.querySelectorAll('.map-sec')).map(x => x.getAttribute('data-place')), active: Array.from(document.querySelectorAll('.map-sec.active')).map(x => x.getAttribute('data-place')), open: Array.from(document.querySelectorAll('.map-sec')).filter(x => x.querySelector('.map-row')).map(x => x.getAttribute('data-place')), region: !!document.querySelector('#map-region svg'), sheet: (document.getElementById('map-sheet-cap') || {}).textContent || null, pressed: Array.from(document.querySelectorAll('.map-ph[aria-pressed="true"]')).length, showButtons: document.querySelectorAll('[data-mop="sheet"]').length }));
      let v = await look(); assert.equal(v.secs[0], 'region', 'the region is the first section'); assert.equal(v.secs.length, 11);
      assert.deepEqual([v.active, v.open, v.region, v.sheet, v.pressed, v.showButtons], [['region'], [clearing], true, null, 1, 0], 'a map just opened: the region selected and drawn, the first place expanded, and no Show its sheet button');
      assert.match(await page.evaluate(() => document.querySelector('[data-place="region"] .map-sum').textContent), /The Tanglewood Borderlands, 6 places of the world/);
      // real clicks on two title bars: both stay expanded, the last is the selection
      await click('[data-place="' + heart + '"] .map-ph b'); await click('[data-place="' + marsh + '"] .map-ph b'); await page.waitForFunction(() => (document.getElementById('map-sheet-cap') || {}).textContent === 'The Twilight Marsh');
      v = await look(); assert.deepEqual([v.active, v.open.sort(), v.region, v.sheet], [[marsh], [clearing, heart, marsh].sort(), false, 'The Twilight Marsh'], 'three sections expanded at once, one selected, its sheet alone drawn');
      assert.deepEqual(await page.evaluate(() => Array.from(document.querySelectorAll('.map-ph[aria-pressed="true"]')).map(x => x.getAttribute('data-id'))), [marsh], 'and the page says which bar is pressed');
      // the selected title bar is the lighter one
      const tone = await page.evaluate(({ a, b }) => [getComputedStyle(document.querySelector('[data-place="' + a + '"] .map-ph')).backgroundColor, getComputedStyle(document.querySelector('[data-place="' + b + '"] .map-ph')).backgroundColor], { a: marsh, b: heart });
      assert.notEqual(tone[0], tone[1], 'the selected bar has its own tone: ' + tone.join(' against '));
      // the triangle expands and collapses, and selects nothing
      await click('[data-place="' + heart + '"] .map-tri'); v = await look(); assert.deepEqual([v.active, v.open.sort()], [[marsh], [clearing, marsh].sort()], 'collapsed by its triangle; the selection stays');
      await click('[data-place="' + marsh + '"] .map-tri'); v = await look(); assert.deepEqual([v.active, v.open, v.sheet], [[marsh], [clearing], 'The Twilight Marsh'], 'a collapsed section may be the selection: it is still drawn');
      await click('[data-place="' + heart + '"] .map-tri'); v = await look(); assert.deepEqual([v.active, v.open.sort()], [[marsh], [clearing, heart].sort()], 'expanded by its triangle, not selected');
      // the keyboard: a title bar is a button
      assert.equal(await page.evaluate(() => document.querySelector('[data-place="region"] .map-ph').tabIndex), 0, 'the bar takes the keyboard\'s focus');
      await page.evaluate(() => { const b = document.querySelector('[data-place="region"] .map-ph'); b.focus(); b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); }); await page.waitForFunction(() => !!document.querySelector('#map-region svg'));
      v = await look(); assert.deepEqual([v.active, v.sheet, v.open.sort()], [['region'], null, [clearing, heart].sort()], 'Enter on the region\'s bar selects it; nothing collapses');
      // a selected place that is deleted hands the selection back to the region
      await page.evaluate(id => DesignerMap.click('open', id), marsh); await page.evaluate(() => { bp.locations.splice(2, 1); __bpdTest.rerender(); }); await page.waitForFunction(() => !!document.querySelector('#map-region svg'));
      v = await look(); assert.deepEqual(v.active, ['region']); assert.ok(v.secs.indexOf(marsh) < 0);
      await page.screenshot({ path: path.join(shots, 'maps-tab-sections.png') });
    });

    test('dark mode (owner 2026-11-30): the File menu has the switch; it flips the page, keeps the game\'s own key, and says so', async () => {
      await open(true); const look = () => page.evaluate(() => ({ theme: document.documentElement.getAttribute('data-theme'), kept: localStorage.getItem('tnd_theme_v1'), label: document.getElementById('btn-dark-mode').textContent, bg: getComputedStyle(document.body).backgroundColor }));
      await page.evaluate(() => { localStorage.removeItem('tnd_theme_v1'); }); await page.reload(); await page.waitForFunction(() => window.__bpdTest);
      const dark = await look(); assert.deepEqual([dark.theme, dark.kept, dark.label], ['dark', null, 'Dark mode: on'], 'dark unless the player chose light, as in the game');
      // the drawing wears the page's scheme: the map library's night style on the dark page, ink on parchment on the light one
      const sheet = () => page.evaluate(() => { const svg = document.querySelector('#map-region svg').outerHTML.toLowerCase(), P = TnDMaps.style.PALETTES; return { style: DesignerMap.view().drawn.style, night: svg.indexOf(P.night.paper) >= 0, ink: svg.indexOf(P.ink.paper) >= 0 }; });
      await page.evaluate(() => __bpdTest.tab('maps')); await page.waitForFunction(() => !!document.querySelector('#map-region svg'));
      assert.deepEqual(await sheet(), { style: 'night', night: true, ink: false }, 'on the dark page the region is drawn on dark paper');
      await page.evaluate(() => document.getElementById('btn-dark-mode').click()); const light = await look();
      await page.waitForFunction(() => DesignerMap.view().drawn.style === 'ink'); assert.deepEqual(await sheet(), { style: 'ink', night: false, ink: true }, 'the switch redraws it at once, ink on parchment');
      assert.deepEqual([light.theme, light.kept, light.label], ['light', 'light', 'Dark mode: off']); assert.notEqual(light.bg, dark.bg, 'the page really changes colour');
      await page.reload(); await page.waitForFunction(() => window.__bpdTest); assert.deepEqual([(await look()).theme, (await look()).label], ['light', 'Dark mode: off'], 'the choice outlives a reload');
      await page.evaluate(() => document.getElementById('btn-dark-mode').click()); const back = await look(); assert.deepEqual([back.theme, back.kept, back.label, back.bg], ['dark', 'dark', 'Dark mode: on', dark.bg]);
      assert.equal(read('index.html').indexOf('"tnd_theme_v1"') >= 0 && read('website/game-theme.js').indexOf('"tnd_theme_v1"') >= 0 && read('designer-menu.js').indexOf('"tnd_theme_v1"') >= 0, true, 'the game, the shared theme script and this switch name one key');
    });

    test('the drawing\'s column is pinned WHOLE (owner 2026-11-30): under the header and inside the window at every scroll position; it follows the window, the header and long lists', async () => {
      await open(true); const clearing = await idOf('The Boundary Clearing');
      await page.evaluate(id => { bp.moduleMap.places.slice(0, 4).forEach(p => DesignerMap.click('open', p.id)); DesignerMap.click('open', id); }, clearing); await page.waitForFunction(() => !!document.querySelector('#map-sheet svg'));
      const at = frac => page.evaluate(f => { const se = document.scrollingElement; window.scrollTo(0, Math.round((se.scrollHeight - se.clientHeight) * f)); const side = document.querySelector('.map-side'), s = side.getBoundingClientRect(), g = document.querySelector('#map-sheet svg'), r = g.getBoundingClientRect(), vb = g.viewBox.baseVal, c = document.getElementById('map-check'); return { f: f, top: Math.round(s.top), bottom: Math.round(s.bottom), head: Math.round(document.getElementById('topbar').getBoundingClientRect().bottom), win: window.innerHeight, pos: getComputedStyle(side).position, ratio: Math.round(100 * r.width / r.height), own: Math.round(100 * vb.width / vb.height), h: Math.round(r.height), boxed: c.scrollHeight > c.clientHeight + 1 }; }, frac);
      const whole = async why => { for (const f of [0.3, 0.6, 1]) { const v = await at(f); assert.equal(v.pos, 'sticky', why); assert.ok(v.top >= v.head, why + ': the column\'s top is under the header at ' + JSON.stringify(v)); assert.ok(v.bottom <= v.win, why + ': the column\'s foot is below the window at ' + JSON.stringify(v)); assert.ok(Math.abs(v.ratio - v.own) <= 1, why + ': the drawing keeps its proportions ' + JSON.stringify(v)); } return at(0.5); };
      const tall = await whole('a tall window');
      await page.setViewportSize({ width: 1400, height: 700 }); await page.waitForTimeout(150);
      const short = await whole('the window made short, with no redraw'); assert.ok(short.h < tall.h, 'the drawing was made smaller to fit: ' + tall.h + ' to ' + short.h);
      // the header grows (a long status line): the pin follows it
      await page.evaluate(() => setStatus(new Array(60).join('a long status line '), 'warn')); await page.waitForTimeout(250);
      const grown = await whole('the header grown'); assert.ok(grown.head > short.head + 15, 'the header really grew: ' + short.head + ' to ' + grown.head); await page.evaluate(() => setStatus('', '')); await page.waitForTimeout(250);
      // a long checker list and long notes: they scroll in their own boxes, and the drawing keeps the larger share
      await page.evaluate(() => { for (let i = 0; i < 14; i++) { const n = 'Outpost ' + (i + 1); bp.locations.push({ name: n, description: 'A lonely outpost.' }); bp.moduleMap.places.push({ id: ModuleMap.newId(bp.moduleMap), name: n, kind: 'country', src: { by: 'author' } }); } __bpdTest.rerender(); }); await page.waitForFunction(() => !!document.querySelector('#map-sheet svg') && document.querySelectorAll('#map-check .w').length >= 14);
      const long = await whole('fourteen warnings and fourteen notes'); assert.equal(long.boxed, true, 'the checker\'s list scrolls inside its own box'); assert.ok(long.h >= 200, 'and the drawing is still a drawing: ' + long.h);
      // enlarged, the drawing has its natural size again
      await page.evaluate(() => { window.scrollTo(0, 0); DesignerMap.click('zoom'); }); await page.waitForFunction(() => !!document.querySelector('.map-cols.zoom #map-sheet svg'));
      assert.deepEqual(await page.evaluate(() => [getComputedStyle(document.querySelector('.map-side')).position, document.querySelector('#map-sheet svg').style.width]), ['static', ''], 'enlarged: not pinned, not shrunk');
      await page.evaluate(() => DesignerMap.click('zoom')); await page.setViewportSize({ width: 1400, height: 1000 }); await page.waitForTimeout(100);
    });

    for (const [name, fn] of tests) {
      if (only && name !== only) continue;
      const seen = errors.length;
      try { await fn(); assert.deepEqual(errors.slice(seen), [], 'no page error'); count++; console.log('PASS #806 designer maps ' + name); }
      catch (e) { failed++; console.error('FAIL #806 designer maps ' + name + ': ' + e.message); }
    }
  } finally { await browser.close(); }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})().catch(e => { console.error('FAIL #806 designer maps: ' + e.stack); process.exit(1); });
