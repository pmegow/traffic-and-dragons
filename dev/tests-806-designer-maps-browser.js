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
      assert.match(await page.evaluate(() => document.querySelector('.map-place > .map-ph .map-bad').textContent), /1 problem/, 'the place\'s head counts it');/* the head's own count: since #817 a thing's bar carries one too, and the first badge in the place was the thing's (CI, 2026-12-03) */
      await page.evaluate(() => DesignerMap.click('approve')); s = await st();
      assert.equal(s.state, 'unapproved'); assert.match(s.status, /The map has problems\. Fix them before approving\./, 'asked past the disabled button, Approve still refuses');
      await page.evaluate(id => DesignerMap.click('open', id), heart); await click('#map-check .p');
      assert.deepEqual(await page.evaluate(() => [DesignerMap.view().active, DesignerMap.view().open[DesignerMap.view().active]]), [await idOf('The Boundary Clearing'), true], 'a click on a finding selects and expands the place it is in');
      await setSel('[data-mset="thing|' + stones + '|name"]', 'mossy stones'); await page.evaluate(id => DesignerMap.click('open', id), heart); await setSel('[data-mset="place|' + heart + '|form"]', '');
      assert.match(await page.evaluate(() => document.querySelector('#map-check .w').textContent), /"The Ironwood Heart" is a settlement with no form/);
      assert.equal(await page.evaluate(() => document.querySelector('[data-mop="approve"]').disabled), false, 'a warning does not stand in the way');
      await click('[data-mop="approve"]'); s = await st(); assert.equal(s.state, 'approved'); assert.match(s.words, /^Approved\./); assert.match(s.status, /The map is approved\./);
      assert.equal(JSON.parse(s.map).approved, await page.evaluate(() => ModuleMap.stamp(bp)));
      // something changed under an approved map: a character now bears a thing's name. The approval stands; the map does not.
      await page.evaluate(() => { bp.npcs.push({ name: 'Mossy Stones', notes: 'A hermit.' }); __bpdTest.rerender(); });
      s = await st(); assert.equal(s.state, 'stale'); assert.match(s.words, /Approved, but something changed under it/);
      assert.match(await page.evaluate(() => document.querySelector('#map-check .p').textContent), /is a character, not a thing/, 'the panel names what changed under the map');
      await page.evaluate(() => { bp.npcs.pop(); __bpdTest.rerender(); }); assert.equal((await st()).state, 'approved', 'and it is approved again once that is undone');
      // #822 (owner ruling 2026-12-03): a location's text edited under the map no longer stops it. The row whose words are gone
      // is the author's now, the tab says so, and the map waits for its approval again. The whole case: dev/tests-822-designer-map-stale-quote-browser.js.
      await page.evaluate(() => { const l = bp.locations[0]; l.description = l.description.replace('Forest road west', 'A forest road leads away'); __bpdTest.rerender(); });
      s = await st(); assert.equal(s.state, 'unapproved'); assert.equal(await page.evaluate(() => document.querySelectorAll('#map-check .p').length), 0, 'the checker names no problem');
      assert.match(await page.evaluate(() => document.getElementById('map-kept').textContent), /One row of the map was drafted from words that are no longer in it/, 'a location\'s text edited under the map: the row is kept and named');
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
      assert.equal(await page.evaluate(() => document.querySelector('.map-cols').classList.contains('zoom')), false); await click('#map-pane [data-mop="zoom"]');
      assert.equal(await page.evaluate(() => document.querySelector('.map-cols').classList.contains('zoom')), true, 'the Enlarge button enlarges the drawing'); await click('#map-pane [data-mop="zoom"]');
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

    // ---- #809 (owner 2026-11-30): the icon a thing wears, the picker, an icon drawn by the model, SVG files in and out ----
    const ICON = JSON.stringify({ name: 'Leaning signpost', strokes: [{ pts: [[50, 95], [50, 20]] }, { pts: [[30, 25], [75, 20], [78, 35], [32, 40]], closed: true, fill: 'tone' }] });
    const thingId = name => page.evaluate(n => bp.moduleMap.things.find(t => t.name === n).id, name);
    const openPicker = async name => { const clearing = await idOf('The Boundary Clearing'); await page.evaluate(id => DesignerMap.click('open', id), clearing); const t = await thingId(name); await click('[data-mop="icon"][data-id="' + t + '"]'); await page.waitForFunction(() => !!document.getElementById('map-icon-modal')); return t; };
    const drawnKind = (place, id) => page.evaluate(({ place, id }) => { const p = bp.moduleMap.places.find(x => x.name === place).id, f = ModuleMapLayout.draw(ModuleMapLayout.plan(bp), p).features.find(x => x.id === id); return f ? { kind: f.kind, mark: f.mark ? f.mark.strokes.length : 0 } : null; }, { place, id });
    const iconSt = () => page.evaluate(() => { const el = document.getElementById('map-icon-status'); return el ? el.textContent : null; });

    test('icons (#809): a thing\'s row shows the mark it wears, by its name\'s last word, capitals or not; the picker lists the map\'s own marks; a pick is drawn and asks for approval again', async () => {
      await open(true); const clearing = await idOf('The Boundary Clearing'), stones = await thingId('Mossy stones'); await page.evaluate(id => DesignerMap.click('open', id), clearing);
      const btn = () => page.evaluate(id => { const x = document.querySelector('[data-mop="icon"][data-id="' + id + '"]'); return x ? { svg: !!x.querySelector('svg'), title: x.title } : null; }, stones);
      let b = await btn(); assert.equal(b.svg, true, 'the button shows the mark itself'); assert.match(b.title, /a ring of standing stones \(from its name\)/);
      await setSel('[data-mset="thing|' + stones + '|name"]', 'Mossy Stones'); await page.waitForFunction(() => !DesignerMap.view().pending);
      b = await btn(); assert.match(b.title, /a ring of standing stones \(from its name\)/, 'a capital changes nothing: the last word says the mark'); assert.deepEqual(await drawnKind('The Boundary Clearing', stones), { kind: 'stones', mark: 0 });
      await setSel('[data-mset="thing|' + stones + '|name"]', 'Eagle Rock'); await page.waitForFunction(() => !DesignerMap.view().pending);
      assert.match((await btn()).title, /a plain mark/, 'a word the map has no mark for: the plain one'); assert.deepEqual(await drawnKind('The Boundary Clearing', stones), { kind: 'custom', mark: 0 });
      // a chamber of a mine wears no mark: no button
      await page.evaluate(id => DesignerMap.click('open', id), await idOf('The Down Below')); assert.equal(await page.evaluate(id => !!document.querySelector('[data-mop="icon"][data-id="' + id + '"]'), await thingId('cart entrance')), false);
      // the picker
      await click('[data-mop="icon"][data-id="' + stones + '"]'); await page.waitForFunction(() => !!document.getElementById('map-icon-modal'));
      const seen = await page.evaluate(() => ({ head: document.querySelector('#map-icon-modal h2').textContent, built: Array.from(document.querySelectorAll('#map-icons-built [data-mop="iconpick"]')).map(x => x.getAttribute('data-id')), pressed: Array.from(document.querySelectorAll('#map-icon-modal [aria-pressed="true"]')).map(x => x.getAttribute('data-id')), svgs: document.querySelectorAll('#map-icons-built .map-ico-tile svg').length, none: !!document.getElementById('map-icons-none'), marks: ModuleMap.MARKS.slice() }));
      assert.equal(seen.head, 'The icon of Eagle Rock'); assert.deepEqual(seen.built, [''].concat(seen.marks), 'by its name first, then every mark of the map\'s own'); assert.deepEqual(seen.pressed, [''], 'what it wears now is the pressed one');
      assert.equal(seen.svgs, seen.marks.length + 1, 'every tile shows its mark'); assert.equal(seen.none, true, 'this blueprint has no icon of its own yet');
      await page.screenshot({ path: path.join(shots, 'maps-icon-picker.png') });
      await page.evaluate(() => DesignerMap.click('iconpick', 'dragon')); assert.deepEqual(await page.evaluate(id => ['mark' in bp.moduleMap.things.find(t => t.id === id), !!document.getElementById('map-icon-modal')], stones), [false, true], 'a pick that is no mark and no icon picks nothing');
      await click('#map-icons-built [data-mop="iconpick"][data-id="ruin"]');
      let s = await st(); assert.equal(await page.evaluate(() => !!document.getElementById('map-icon-modal')), false, 'a pick closes the picker'); assert.equal(JSON.parse(s.map).things.find(t => t.id === stones).mark, 'ruin');
      assert.equal(s.state, 'unapproved', 'the drawing changed: it needs approving again'); assert.match(s.status, /"Eagle Rock" wears a ruin \(you chose it\)\./); assert.deepEqual(await drawnKind('The Boundary Clearing', stones), { kind: 'ruin', mark: 0 });
      assert.match((await btn()).title, /a ruin \(you chose it\)/); assert.equal(await page.evaluate(() => ModuleMap.check(bp).ok), true);
      await click('[data-mop="icon"][data-id="' + stones + '"]'); await click('#map-icons-built [data-mop="iconpick"][data-id="plain"]'); assert.deepEqual(await drawnKind('The Boundary Clearing', stones), { kind: 'custom', mark: 0 });
      await click('[data-mop="icon"][data-id="' + stones + '"]'); await click('#map-icons-built [data-mop="iconpick"][data-id=""]');
      assert.ok(!('mark' in JSON.parse((await st()).map).things.find(t => t.id === stones)), 'back to its name: the field is gone, not empty');
      // a chamber that wears an icon is said by the checker, not drawn
      await page.evaluate(id => { bp.moduleMap.things.find(t => t.id === id).mark = 'ruin'; __bpdTest.rerender(); }, await thingId('cart entrance'));
      assert.match(await page.evaluate(() => document.getElementById('map-check').textContent), /"cart entrance" in "The Down Below" is in a cave or a building, where a thing is a chamber or a room\. Its icon is not drawn there\./);
    });

    test('icons (#809): a new one is drawn by the model, shown first and added only on the author\'s word; a refusal, a failure and a closed picker add nothing', async () => {
      await open(true, ICON); const stones = await openPicker('Mossy stones');
      await click('[data-mop="icondraw"]'); assert.equal(await iconSt(), 'Say what the icon shows.'); assert.equal(await page.evaluate(() => window.__asks.length), 0, 'no request for no words');
      await page.locator('#map-icon-ask').fill('a leaning signpost'); await click('[data-mop="icondraw"]'); await page.waitForFunction(() => !!document.getElementById('map-icon-draft'));
      const ask = await page.evaluate(() => ({ same: window.__asks[0].msg === ModuleMapIcon.request('a leaning signpost'), sys: window.__asks[0].sys, max: window.__asks[0].max, opts: window.__asks[0].opts }));
      assert.equal(ask.same, true, 'the request is the tested one'); assert.deepEqual([ask.max, ask.opts.noHistory, ask.opts.kind], [4000, true, 'map-icon']); assert.match(ask.sys, /map icons/);
      let d = await page.evaluate(() => ({ icons: bp.moduleMap.icons, name: document.getElementById('map-icon-name').value, big: !!document.querySelector('#map-icon-draft .map-ico-big svg'), dirty: dirty }));
      assert.deepEqual([d.icons, d.name, d.big, d.dirty], [undefined, 'Leaning signpost', true, false], 'drawn and shown; nothing is on the blueprint yet'); assert.match(await iconSt(), /^Drawn\. Look at it, name it, then add it or discard it\.$/);
      await page.screenshot({ path: path.join(shots, 'maps-icon-drawn.png') });
      await page.locator('#map-icon-name').fill('Crooked post'); await click('[data-mop="iconadd"]');
      let s = await st(), m = JSON.parse(s.map); assert.equal(m.icons.length, 1); assert.deepEqual([m.icons[0].name, m.icons[0].strokes.length, m.icons[0].strokes[1].fill, /^m\d+$/.test(m.icons[0].id)], ['Crooked post', 2, 'tone', true]);
      assert.equal(m.things.find(t => t.id === stones).mark, m.icons[0].id, 'made for this thing: it wears it'); assert.equal(s.state, 'unapproved'); assert.equal(await page.evaluate(() => ModuleMap.check(bp).ok), true);
      assert.deepEqual(await drawnKind('The Boundary Clearing', stones), { kind: 'custom', mark: 2 }, 'and the sheet draws its two strokes'); assert.match(await iconSt(), /"Crooked post" is added, and "Mossy stones" wears it\./);
      assert.deepEqual(await page.evaluate(() => Array.from(document.querySelectorAll('#map-icons-own [aria-pressed="true"] span')).map(x => x.textContent)), ['Crooked post'], 'it is in this blueprint\'s section, pressed');
      assert.ok((await page.evaluate(id => document.querySelector('[data-mop="icon"][data-id="' + id + '"]').title, stones)).indexOf('Crooked post (this blueprint\'s)') >= 0);
      // a second one of the same name takes a number; discard adds nothing
      await page.locator('#map-icon-ask').fill('another post'); await click('[data-mop="icondraw"]'); await page.waitForFunction(() => !!document.getElementById('map-icon-draft'));
      await page.locator('#map-icon-name').fill('crooked  POST'); await click('[data-mop="iconadd"]'); assert.deepEqual(await page.evaluate(() => bp.moduleMap.icons.map(i => i.name)), ['Crooked post', 'crooked POST 2']);
      await page.locator('#map-icon-ask').fill('a third'); await click('[data-mop="icondraw"]'); await page.waitForFunction(() => !!document.getElementById('map-icon-draft')); await click('[data-mop="icondiscard"]');
      assert.deepEqual(await page.evaluate(() => [bp.moduleMap.icons.length, !!document.getElementById('map-icon-draft')]), [2, false]);
      // the wait counts its seconds, and a picker closed under it uses nothing
      await open(true, { hold: ICON }); await openPicker('Mossy stones'); await page.locator('#map-icon-ask').fill('a signpost'); await click('[data-mop="icondraw"]'); await page.waitForFunction(() => window.__asks.length === 1);
      await page.waitForFunction(() => /^Drawing the icon. \d+s$/.test(document.getElementById('map-icon-status').textContent)); assert.equal(await page.evaluate(() => document.querySelector('[data-mop="icondraw"]').disabled), true, 'a second drawing cannot start under the first');
      await click('#map-icon-close'); await page.evaluate(() => window.__release()); await page.waitForTimeout(200);
      assert.deepEqual(await page.evaluate(() => [!!document.getElementById('map-icon-modal'), 'icons' in bp.moduleMap, DesignerMap.view().iconDraft, DesignerMap.view().iconBusy]), [false, false, null, false], 'closed under the wait: nothing is shown, nothing is added, and nothing is left waiting');
      // a drawing the checker would refuse, and a request that fails
      await open(true, JSON.stringify({ name: 'x', strokes: [{ pts: [[1, 1], [500, 2]] }] })); await openPicker('Mossy stones'); await page.locator('#map-icon-ask').fill('a thing'); await click('[data-mop="icondraw"]');
      await page.waitForFunction(() => /refused/.test(document.getElementById('map-icon-status').textContent)); assert.match(await iconSt(), /^The drawing was refused: The drawing cannot be used: stroke 1, point 2 is not a point inside the box of 100\.$/); assert.equal(await page.evaluate(() => !!document.getElementById('map-icon-draft')), false);
      assert.equal(await page.evaluate(() => document.getElementById('map-icon-ask').value), 'a thing', 'the words stay in the box, to be changed and tried again');
      await open(true, { fail: 'HTTP 503: the model is busy' }); await openPicker('Mossy stones'); await page.locator('#map-icon-ask').fill('a thing'); await click('[data-mop="icondraw"]');
      await page.waitForFunction(() => /failed/.test(document.getElementById('map-icon-status').textContent)); assert.equal(await iconSt(), 'Drawing the icon failed: HTTP 503: the model is busy');
    });

    test('icons (#809): an SVG file is read as lines and nothing else; an exported icon reads back as it was; a removed icon hands its things back to their names', async () => {
      const FILE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><script>window.__xss=1</script><g transform="translate(2 2)"><circle cx="10" cy="10" r="8" fill="none" stroke="red" onclick="window.__xss=2"/><path d="M4 16 C 8 4, 12 4, 16 16 Z" fill="#000"/></g><rect x="1" y="1" width="6" height="4" fill="white"/><text x="2" y="2">hello</text><image href="http://evil.test/x.png"/></svg>';
      await open(true); const stones = await openPicker('Mossy stones'); await page.evaluate(() => { window.__xss = 0; }); await page.locator('#map-icon-ask').fill('half a thought');
      assert.deepEqual(await page.evaluate(t => DesignerMap.importSvg(t, 'my-eagle.svg'), FILE), { ok: true });
      let d = await page.evaluate(() => ({ name: document.getElementById('map-icon-name').value, strokes: DesignerMap.view().iconDraft.strokes, xss: window.__xss, stray: document.querySelectorAll('body > svg, #map-icon-modal text, #map-icon-modal image, #map-icon-modal script, [onclick]').length, icons: bp.moduleMap.icons }));
      assert.equal(await page.evaluate(() => document.getElementById('map-icon-ask').value), 'half a thought', 'words typed for a drawing are still in their box after the picker is drawn again');
      assert.equal(d.name, 'my eagle', 'named after the file'); assert.equal(d.xss, 0, 'no script of the file ran'); assert.equal(d.stray, 0, 'nothing of the file is in the page'); assert.equal(d.icons, undefined, 'read and shown; not added yet');
      assert.deepEqual(d.strokes.map(s => [s.closed, s.fill]), [[true, 'none'], [true, 'ink'], [true, 'tone']], 'the circle an outline, the black shape ink, the white one the tone; the text and the image are no lines');
      assert.ok(d.strokes.every(s => s.pts.every(p => p[0] >= 0 && p[0] <= 100 && p[1] >= 0 && p[1] <= 100)), 'inside the box'); assert.equal(await page.evaluate(() => ModuleMap.markProblem(DesignerMap.view().iconDraft.strokes)), '');
      const circle = d.strokes[0].pts, xs = circle.map(p => p[0]), ys = circle.map(p => p[1]); assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - 50) < 1.5 && Math.abs(Math.max(...xs) - Math.min(...xs) - 66.7) < 2, 'the group\'s shift is followed, and the file\'s frame is the icon\'s: ' + [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]);
      assert.deepEqual(d.strokes[2].pts, [[4.2, 4.2], [29.2, 4.2], [29.2, 20.8], [4.2, 20.8]], 'a rectangle is read by its corners');
      await page.screenshot({ path: path.join(shots, 'maps-icon-import.png') });
      await click('[data-mop="iconadd"]'); const kept = await page.evaluate(() => JSON.parse(JSON.stringify(bp.moduleMap.icons[0])));
      assert.equal(kept.name, 'my eagle'); assert.deepEqual(await drawnKind('The Boundary Clearing', stones), { kind: 'custom', mark: 3 });
      // export: the file's text, and that very text read back
      await page.evaluate(() => { window.__dl = []; const make = URL.createObjectURL; URL.createObjectURL = function (b) { window.__blob = b; return make.call(URL, b); }; HTMLAnchorElement.prototype.click = function () { window.__dl.push(this.download); }; });
      await click('[data-mop="iconexport"][data-id="' + kept.id + '"]'); const file = await page.evaluate(async () => ({ names: window.__dl, text: await window.__blob.text(), type: window.__blob.type, same: (await window.__blob.text()) === ModuleMapIcon.toSvg(bp.moduleMap.icons[0]) }));
      assert.deepEqual([file.names, file.type, file.same], [['my-eagle.svg'], 'image/svg+xml', true]); assert.match(file.text, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 100 100"/); assert.match(await iconSt(), /"my eagle" was written to my-eagle\.svg\./);
      assert.deepEqual(await page.evaluate(t => DesignerMap.importSvg(t, 'again.svg'), file.text), { ok: true });
      assert.deepEqual(await page.evaluate(() => DesignerMap.view().iconDraft.strokes), kept.strokes, 'an exported icon reads back as the same icon'); await click('[data-mop="icondiscard"]');
      // files that are not icons
      for (const [text, why] of [['<html><body>hi</body></html>', /The file was not imported: The file is not an SVG drawing\./], ['', /The file was not imported: The file is empty\./], ['<svg xmlns="http://www.w3.org/2000/svg"><text>only words</text></svg>', /The file was not imported: The file holds no shape that can be drawn as a line\./],
        ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' + Array.from({ length: 30 }, (x, i) => '<line x1="0" y1="' + (i * 3) + '" x2="100" y2="' + (i * 3 + 1) + '"/>').join('') + '</svg>', /The file was not imported: The file holds 30 lines\. An icon holds 24\./]]) {
        const r = await page.evaluate(t => DesignerMap.importSvg(t, 'x.svg'), text); assert.equal(r.ok, false); assert.match(await iconSt(), why); assert.equal(await page.evaluate(() => DesignerMap.view().iconDraft), null);
      }
      // remove: asked first when a thing wears it; the thing goes back to its name's mark; the field goes with the last icon
      await page.evaluate(() => { window.confirm = function () { return false; }; }); await click('[data-mop="icondel"][data-id="' + kept.id + '"]'); assert.equal(await page.evaluate(() => bp.moduleMap.icons.length), 1, 'Remove asks first');
      await page.evaluate(() => { window.confirm = function () { return true; }; }); await click('[data-mop="icondel"][data-id="' + kept.id + '"]');
      const gone = JSON.parse((await st()).map); assert.ok(!('icons' in gone) && !('mark' in gone.things.find(t => t.id === stones)), 'no icon, no field, and the stones wear their name\'s mark again'); assert.match(await iconSt(), /"my eagle" is removed\. 1 thing went back to its name's mark\./);
      assert.deepEqual(await drawnKind('The Boundary Clearing', stones), { kind: 'stones', mark: 0 }); assert.equal(await page.evaluate(() => ModuleMap.check(bp).ok), true);
      // a map whose icons this page cannot read builds no table
      await page.evaluate(b => { window.__xss = 0; __bpdTest.load(b); __bpdTest.tab('maps'); }, Object.assign({}, SILENCE, { moduleMap: Object.assign({}, KEY, { icons: [{ id: "m90'><img src=x onerror=\"window.__xss=1\">", name: 'x', strokes: [{ pts: [[1, 1], [2, 2]] }] }] }) })); await page.waitForTimeout(150);
      assert.deepEqual(await page.evaluate(() => [!!document.getElementById('map-unreadable'), document.querySelectorAll('.map-place, #map-pane img').length, window.__xss]), [true, 0, 0]);
    });

    test('the Maps tab\'s fields wear the page\'s own field look, on the light page and the dark (owner 2026-11-30)', async () => {
      await open(true); const clearing = await idOf('The Boundary Clearing'); await page.evaluate(id => DesignerMap.click('open', id), clearing);
      const stones = await page.evaluate(() => bp.moduleMap.things.find(t => t.name === 'Mossy stones').id); await click('[data-mop="icon"][data-id="' + stones + '"]'); await page.waitForFunction(() => !!document.getElementById('map-icon-modal'));
      await page.evaluate(t => DesignerMap.importSvg(t, 'x.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect x="1" y="1" width="8" height="8"/></svg>');
      const look = () => page.evaluate(() => { const probe = document.createElement('input'); probe.type = 'text'; document.getElementById('app').appendChild(probe);
        const of = el => { const c = getComputedStyle(el); return [c.backgroundColor, c.color, c.borderTopColor, c.fontSize, c.paddingTop, c.paddingLeft, c.borderTopLeftRadius].join(' | '); };
        const out = { page: of(probe), ground: getComputedStyle(document.body).backgroundColor, bg: getComputedStyle(probe).backgroundColor, fields: {} }; probe.remove();
        const pick = { 'a place\'s kind': '[data-mset^="place|"][data-mset$="|kind"]', 'a way\'s direction': '[data-mset^="way|"]', 'a thing\'s name': 'input.map-name', 'a thing\'s mark': '[data-mset^="thing|"][data-mset$="|known"]', 'the add-a-way list': '[id^="map-addway-"]', 'the picker\'s words': '#map-icon-ask', 'a new icon\'s name': '#map-icon-name' };
        Object.keys(pick).forEach(k => { const el = document.querySelector(pick[k]); out.fields[k] = el ? of(el) : 'MISSING'; }); return out; });
      for (const scheme of ['light', 'dark']) {
        await page.evaluate(s => { document.documentElement.setAttribute('data-theme', s); document.dispatchEvent(new Event('tnd:theme')); }, scheme); const v = await look();
        for (const k of Object.keys(v.fields)) assert.equal(v.fields[k], v.page, scheme + ': ' + k + ' looks like a field of the page');
        assert.notEqual(v.bg, v.ground, scheme + ': a field is not the colour of the page behind everything');
      }
      await page.evaluate(() => { document.documentElement.setAttribute('data-theme', 'light'); document.dispatchEvent(new Event('tnd:theme')); }); await page.screenshot({ path: path.join(shots, 'maps-fields-light.png') });
      await page.evaluate(() => { document.getElementById('map-icon-modal').remove(); window.scrollTo(0, 0); }); await page.screenshot({ path: path.join(shots, 'maps-fields-light-rows.png') });
      await page.evaluate(() => { document.documentElement.setAttribute('data-theme', 'dark'); document.dispatchEvent(new Event('tnd:theme')); });
    });

    // ── #812 (owner 2026-12-01, the phone: "scrolling all the way down to see the map is awkward. let's add swipe left and
    // swipe right to move between the attributes and the map"): on a narrow page the tab shows the facts OR the map.
    // The touches are real ones, sent through the browser's input (Input.dispatchTouchEvent), not events made in the page.
    const PHONE = { width: 390, height: 844 }, WIDE = { width: 1400, height: 1000 };
    const panes = () => page.evaluate(() => { const shown = s => { const el = document.querySelector(s); return !!el && el.offsetParent !== null; }; const bar = document.querySelector('#map-pane .map-panes');
      return { pane: DesignerMap.view().pane, bar: !!bar && getComputedStyle(bar).display !== 'none', tabs: Array.from(document.querySelectorAll('#map-pane .map-panes button')).map(b => [b.textContent, b.getAttribute('aria-selected'), b.classList.contains('on')]), table: shown('#map-pane .map-table'), side: shown('#map-pane .map-side'), drawn: !!document.querySelector('#map-draw svg'), y: Math.round(window.pageYOffset), wide: document.documentElement.scrollWidth <= innerWidth }; });
    // one finger from (x0,y0) to (x1,y1); `ms` is how long it stays down, `fingers` 2 puts a second finger down beside it
    const swipe = async (x0, y0, x1, y1, o) => {
      o = o || {}; const pts = (x, y) => o.fingers === 2 ? [{ x: x, y: y, id: 1 }, { x: x + 60, y: y + 40, id: 2 }] : [{ x: x, y: y, id: 1 }];
      await page._send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(x0, y0) });
      for (let i = 1; i <= 4; i++) await page._send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(x0 + (x1 - x0) * i / 4, y0 + (y1 - y0) * i / 4) });
      if (o.ms) await new Promise(r => setTimeout(r, o.ms));
      await page._send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const phone = async () => { await page.setViewportSize(PHONE); await page._send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 }); await open(true); await page.evaluate(() => window.scrollTo(0, 0)); };
    // On a narrow page the line "Saving draft on this device…" wraps and makes the top bar a line taller until the draft is saved,
    // which moves everything under it. A test that measures a point and then touches it waits for the draft to be saved first.
    const calm = () => page.waitForFunction(() => !/Saving draft/.test(document.getElementById('topbar').textContent) && !document.getAnimations().some(a => a.playState === 'running' || a.playState === 'pending'));/* and for a view that slides in to have arrived */
    const desk = async () => { await page._send('Emulation.setTouchEmulationEnabled', { enabled: false }); await page.setViewportSize(WIDE); };
    // a point of the pane that is on screen and is not a field: the middle of the switch row's gap is not enough room, so the row a place's title makes
    const mid = () => page.evaluate(() => { const r = document.querySelector('#map-pane .map-panes').getBoundingClientRect(); return Math.round(r.bottom + 60); });

    test('the phone: a narrow page shows the facts or the map, the facts first, with a switch between them; a wide page shows both and no switch', async () => {
      await open(true); let v = await panes();
      assert.deepEqual([v.bar, v.table, v.side, v.drawn], [false, true, true, true], 'wide: both, drawn, and no switch');
      try {
        await phone(); v = await panes();
        assert.deepEqual(v.tabs, [['Facts', 'true', true], ['Map', 'false', false]]); assert.deepEqual([v.bar, v.pane, v.table, v.side], [true, 'facts', true, false], 'narrow: the facts alone');
        assert.equal(v.drawn, false, 'the map is not drawn while it is not shown'); assert.equal(v.wide, true, 'the page is no wider than the phone');
        await page.screenshot({ path: path.join(shots, 'maps-phone-facts.png') });
        await page.evaluate(() => document.querySelector('#map-pane .map-panes [data-id="map"]').click()); v = await panes();
        assert.deepEqual(v.tabs, [['Facts', 'false', false], ['Map', 'true', true]]); assert.deepEqual([v.pane, v.table, v.side, v.drawn], ['map', false, true, true], 'the map alone, and drawn');
        assert.ok(await page.evaluate(() => { const r = document.querySelector('#map-draw svg').getBoundingClientRect(); return r.width > 300 && r.left >= 0 && r.right <= innerWidth; }), 'the drawing takes the phone\'s width');
        await page.screenshot({ path: path.join(shots, 'maps-phone-map.png') });
        // which view shows is view state: it is not in the file, and another blueprint starts on the facts
        assert.equal(await page.evaluate(() => JSON.stringify(fileOut()).indexOf('"pane"')), -1); await open(true); assert.equal((await panes()).pane, 'facts');
        // a page made wide while the facts showed draws the map it had not drawn
        await page.setViewportSize(WIDE); await page.evaluate(() => window.dispatchEvent(new Event('resize'))); v = await panes(); assert.deepEqual([v.bar, v.table, v.side, v.drawn], [false, true, true, true], 'wide again: both, and the map drawn');
      } finally { await desk(); }
    });

    test('the phone: a swipe left shows the map and a swipe right the facts', async () => {
      try {
        await phone(); const y = await mid();
        await swipe(300, y, 90, y + 12); let v = await panes(); assert.deepEqual([v.pane, v.side, v.table, v.drawn], ['map', true, false, true], 'left: the map');
        assert.ok(await page.evaluate(() => document.querySelector('#map-pane .map-cols').classList.contains('slide-next')), 'it comes in from the right');
        await swipe(300, y, 90, y); assert.equal((await panes()).pane, 'map', 'left again: there is nothing further');
        await swipe(90, y, 300, y - 10); v = await panes(); assert.deepEqual([v.pane, v.side, v.table], ['facts', false, true], 'right: the facts');
        assert.ok(await page.evaluate(() => document.querySelector('#map-pane .map-cols').classList.contains('slide-prev')), 'they come in from the left');
        await swipe(90, y, 300, y); assert.equal((await panes()).pane, 'facts', 'right again: nothing further');
        // over a dropdown of a row, which a swipe does not open: the rows are mostly fields, and a swipe must work there
        const sel = await page.evaluate(() => { const all = Array.from(document.querySelectorAll('#map-pane .map-row select')).map(s => s.getBoundingClientRect()).filter(r => r.top > 300 && r.bottom < innerHeight).sort((a, b) => b.width - a.width), r = all[0], x = Math.round(r.right - 12), y = Math.round(r.top + r.height / 2); return { x: x, y: y, on: document.elementFromPoint(x, y).tagName }; });
        assert.equal(sel.on, 'SELECT', 'the finger comes down on a dropdown'); await swipe(sel.x, sel.y, sel.x - 150, sel.y); assert.equal((await panes()).pane, 'map', 'a swipe that starts on a dropdown counts');
      } finally { await desk(); }
    });

    test('the phone: a move that is short, slow, mostly down, outside the tab or in a field being typed in is not a swipe; nor is any on a wide page', async () => {
      try {
        await phone(); const y = await mid(), still = async why => assert.equal((await panes()).pane, 'facts', why);
        await swipe(300, y, 260, y); await still('40 across is too short');
        await swipe(300, y, 200, y + 90); await still('as much down as across is a scroll');
        await swipe(300, y, 90, y, { ms: 800 }); await still('a finger that rests is not a swipe');
        // outside the tab: the top bar (the row of tabs scrolls sideways there), and the page's margin at the screen's edge, where the browser has its own gesture
        const bar = await page.evaluate(() => { const r = document.getElementById('topbar').getBoundingClientRect(); return Math.round(r.top + 30); });
        await swipe(300, bar, 90, bar); await still('a swipe on the top bar is not the tab\'s');
        assert.deepEqual(await page.evaluate(y => { const el = document.elementFromPoint(378, y); return [!!el, !!(el && el.closest('#map-pane')), !!(el && el.closest('#app'))]; }, y), [true, false, true], 'the tab does not reach the screen\'s edge; the page\'s margin does'); await swipe(378, y, 160, y); await still('from the screen\'s edge the browser has its own gesture');
        // a field being typed in: the finger moves the caret there
        const f = await page.evaluate(() => { const el = document.querySelector('#map-pane input.map-name'); el.scrollIntoView({ block: 'center' }); el.focus(); const r = el.getBoundingClientRect(); return { x: Math.round(r.left + r.width - 30), y: Math.round(r.top + r.height / 2), w: Math.round(r.width) }; });
        assert.ok(f.w > 120, 'the field is wide enough to swipe across: ' + f.w); await swipe(f.x, f.y, f.x - 110, f.y); await still('a swipe inside the field being typed in');
        // the same field, no longer being typed in, is a place a swipe may start
        await page.evaluate(() => document.activeElement.blur()); await page._send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 }); await swipe(f.x, f.y, f.x - 110, f.y); assert.equal((await panes()).pane, 'map', 'the field at rest lets a swipe through');
        // a page pinched larger is moved across by one finger: a swipe counts only from the side the page already stands at
        await page.evaluate(() => window.scrollTo(0, 0)); await page._send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
        const vv = await page.evaluate(() => ({ scale: visualViewport.scale, left: visualViewport.offsetLeft })); assert.deepEqual(vv, { scale: 2, left: 0 }, 'the page is twice its size and stands at its left edge');
        await swipe(90, 700, 300, 700); assert.equal((await panes()).pane, 'facts', 'pinched, at the left edge: a swipe right shows the facts');
        await page._send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 }); await page.evaluate(() => window.scrollTo(0, 0)); assert.equal(await page.evaluate(() => visualViewport.offsetLeft), 0);
        await swipe(300, 700, 90, 700); await still('pinched, with more of the page to the right: the finger moves the page');
        // The same, with touches made in the page: under a real finger Chrome moves the pinched page and reports no move at all,
        // which hides the rule. A browser that reports the move (the rule is there for it) must still not flip the view.
        await page._send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 }); await page._send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 }); await page.evaluate(() => window.scrollTo(0, 0));/* the real finger above moved the page: back to its left edge */
        const made = await page.evaluate(() => { const fire = (type, x, list) => { const el = document.querySelector('#map-pane .map-panes'), t = new Touch({ identifier: 7, target: el, clientX: x, clientY: 300 }); el.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: list ? [t] : [], changedTouches: [t] })); };/* the switch row is made again at every redraw */
          fire('touchstart', 150, true); fire('touchmove', 60, true); fire('touchend', 40, false); const leftward = DesignerMap.view().pane;
          DesignerMap.click('pane', 'map'); fire('touchstart', 40, true); fire('touchmove', 120, true); fire('touchend', 150, false); return { vv: [visualViewport.scale, visualViewport.offsetLeft], leftward: leftward, rightward: DesignerMap.view().pane }; });
        assert.deepEqual(made, { vv: [2, 0], leftward: 'facts', rightward: 'facts' }, 'pinched at the left edge: a move left is the page\'s, a move right shows the facts');
        await page._send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
        // a wide page has both side by side: a swipe changes nothing it shows
        await open(true); await page.setViewportSize(WIDE); await swipe(900, 500, 500, 500); const v = await panes(); assert.deepEqual([v.pane, v.table, v.side], ['facts', true, true], 'wide: nothing moves');
      } finally { await desk(); }
    });

    test('the phone: the map opens at its top and the facts come back where they were left; a finding of the checker leads to its row in the facts', async () => {
      try {
        await phone();
        // every place expanded, so the facts are several screens long; then down the page
        await page.evaluate(() => { bp.moduleMap.places.forEach(p => { DesignerMap.view().open[p.id] = true; }); DesignerMap.click('fold', '-'); window.scrollTo(0, 1500); });
        const left = (await panes()).y; assert.ok(left >= 1400, 'the facts are long enough to stand far down: ' + left);
        await page.evaluate(() => DesignerMap.click('pane', 'map')); let v = await panes(); assert.equal(v.pane, 'map');
        const top = await page.evaluate(() => ({ bar: Math.round(document.querySelector('#map-pane .map-panes').getBoundingClientRect().top), head: Math.round(document.getElementById('topbar').getBoundingClientRect().bottom), svg: Math.round(document.querySelector('#map-draw svg').getBoundingClientRect().top), h: innerHeight, y: Math.round(pageYOffset), max: Math.round(document.documentElement.scrollHeight - innerHeight), svgb: Math.round(document.querySelector('#map-draw svg').getBoundingClientRect().bottom) }));
        await page.screenshot({ path: path.join(shots, 'maps-phone-map-from-deep.png') });
        assert.ok((top.bar >= top.head - 2 && top.bar <= top.head + 40) || top.y >= top.max - 2, 'the switch stands just under the header, or the page is at its end: ' + JSON.stringify(top)); assert.ok(top.y > 0, 'a shorter view does not throw the page to its start: ' + JSON.stringify(top)); assert.ok(top.svg < top.h, 'and the drawing begins on the screen: ' + JSON.stringify(top));
        await page.evaluate(() => DesignerMap.click('pane', 'facts')); v = await panes(); assert.equal(v.pane, 'facts'); assert.ok(Math.abs(v.y - left) <= 2, 'the facts are where they were left: ' + v.y + ' for ' + left);
        // a finding: the map has none as approved, so a thing is given the name of another in its place
        await page.evaluate(() => { const m = bp.moduleMap, a = m.things.find(x => m.things.some(z => z !== x && z.place === x.place)), b = m.things.find(x => x !== a && x.place === a.place); b.name = a.name; DesignerMap.click('pane', 'map'); });
        const finding = await page.evaluate(() => { const el = document.querySelector('#map-check [data-mop="goto"]'); if (!el) return null; el.click(); return el.getAttribute('data-id'); });
        assert.ok(finding, 'the checker lists a finding in the map view'); v = await panes(); assert.deepEqual([v.pane, v.table, v.side], ['facts', true, false], 'a finding opens the facts');
        assert.ok(await page.evaluate(id => { const el = document.querySelector('[data-row="' + id + '"]'); if (!el) return false; const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, finding), 'and its row is on the screen');
        // another blueprint starts with no place kept: the map view is left at the page's start, then a blueprint is opened and its map shown from far down
        await page.evaluate(() => { DesignerMap.click('pane', 'map'); window.scrollTo(0, 0); DesignerMap.click('pane', 'facts'); }); assert.equal(await page.evaluate(() => DesignerMap.view().scroll.map), 0, 'the map view was left at the start');
        await open(true); await page.evaluate(() => { bp.moduleMap.places.forEach(p => { DesignerMap.view().open[p.id] = true; }); DesignerMap.click('fold', '-'); window.scrollTo(0, 1500); DesignerMap.click('pane', 'map'); });
        assert.ok((await panes()).y > 0, 'a blueprint just opened shows its map by the first-shown rule, not at the place the last one\'s was left');
      } finally { await desk(); }
    });

    // ── #813 (owner 2026-12-02): the drawing zooms and moves. The desktop: "The wheel scrolls the page up and down instead
    // of zooming. doubleclick just toggle full screen twice"; no Alt key. The phone: "there seems to be a maximum zoom ...
    // it's vector art, allow as much zoom as the user wants". The wheel, the mouse and the fingers are real input, sent
    // through the browser (Input.dispatchMouseEvent, Input.dispatchTouchEvent).
    const look = () => page.evaluate(() => { const s = document.querySelector('#map-draw .map-svg svg'), r = s.getBoundingClientRect(), L = DesignerMap.view().look; return { vb: s.getAttribute('viewBox').split(' ').map(Number), base: (s.getAttribute('data-base') || s.getAttribute('viewBox')).split(' ').map(Number), r: [r.left, r.top, r.width, r.height], y: Math.round(window.pageYOffset), zoomed: s.parentNode.classList.contains('zoomed'), k: L ? L.k : null, enlarged: document.querySelector('.map-cols').classList.contains('zoom'), scale: window.visualViewport.scale }; });
    const under = (b, px, py) => [b.vb[0] + (px - b.r[0]) / b.r[2] * b.vb[2], b.vb[1] + (py - b.r[1]) / b.r[3] * b.vb[3]];/* the point of the sheet under a point of the screen */
    const near = (a, b, tol, why) => assert.ok(Math.abs(a - b) <= tol, why + ': ' + a + ' for ' + b);
    const whole = (b, why) => { assert.deepEqual(b.vb, b.base, why + ': the whole sheet'); assert.deepEqual([b.k, b.zoomed], [null, false], why + ': nothing is kept'); };
    const inside = (b, why) => assert.ok(b.vb[0] >= b.base[0] - 1e-6 && b.vb[1] >= b.base[1] - 1e-6 && b.vb[0] + b.vb[2] <= b.base[0] + b.base[2] + 1e-6 && b.vb[1] + b.vb[3] <= b.base[1] + b.base[3] + 1e-6, why + ': the window is on the sheet ' + JSON.stringify(b.vb));
    const wheel = async (x, y, dy, ctrl) => { await page._send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: x, y: y, deltaX: 0, deltaY: dy, modifiers: ctrl ? 2 : 0 }); await page.waitForTimeout(350); };/* a page's scroll lands a moment after the wheel: wait, so "the page stayed" means it */
    const mouse = (type, x, y, n) => page._send('Input.dispatchMouseEvent', { type: type, x: x, y: y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: n || (type === 'mouseMoved' ? 0 : 1) });
    const drag = async (x0, y0, x1, y1) => { await mouse('mousePressed', x0, y0); for (let i = 1; i <= 4; i++) await page._send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + (x1 - x0) * i / 4, y: y0 + (y1 - y0) * i / 4, button: 'left', buttons: 1 }); await mouse('mouseReleased', x1, y1); };
    const long = () => page.evaluate(() => { bp.moduleMap.places.forEach(p => { DesignerMap.view().open[p.id] = true; }); DesignerMap.click('fold', '-'); });/* every place expanded: the page is several screens long */

    test('the desktop: the wheel over the drawing zooms toward the pointer and the page stays; off the drawing, and at the fit turned the other way, the wheel is the page\'s', async () => {
      await open(true); await long(); await page.evaluate(() => window.scrollTo(0, 300));
      const b0 = await look(); whole(b0, 'opened'); assert.ok(b0.y >= 290, 'the page is long enough to scroll: ' + b0.y);
      const px = Math.round(b0.r[0] + b0.r[2] * 0.25), py = Math.round(b0.r[1] + b0.r[3] * 0.3), p0 = under(b0, px, py);/* whole pixels: the browser reports a pointer at no finer */
      await wheel(px, py, -300); const b1 = await look();
      near(b1.vb[2], b0.vb[2] / Math.exp(0.48), b0.vb[2] * 0.005, 'the wheel forward makes the drawing larger'); assert.equal(b1.zoomed, true); assert.equal(b1.y, b0.y, 'and the page does not scroll');
      const p1 = under(b1, px, py); near(p1[0], p0[0], 0.5, 'the point under the pointer stays under it (across)'); near(p1[1], p0[1], 0.5, 'the point under the pointer stays under it (down)'); inside(b1, 'zoomed');
      await wheel(px, py, -600); await page.screenshot({ path: path.join(shots, 'maps-desktop-zoomed.png') }); await wheel(px, py, 600); near((await look()).vb[2], b1.vb[2], b1.vb[2] * 0.005, 'the wheel back by as much undoes it');
      // off the drawing the wheel scrolls the page and the drawing is as it was
      await wheel(300, 600, 240); const b2 = await look(); assert.ok(b2.y > b1.y, 'over the table the page scrolls: ' + b2.y + ' from ' + b1.y); assert.deepEqual(b2.vb, b1.vb);
      // the wheel back zooms out, to the whole sheet and no further; that turn of the wheel is still the drawing's
      const q = await look(), qx = q.r[0] + q.r[2] / 2, qy = q.r[1] + q.r[3] / 2; await wheel(qx, qy, 4000); const b3 = await look(); whole(b3, 'zoomed out all the way'); assert.equal(b3.y, b2.y, 'the page stayed while the drawing had something to zoom out of');
      // at the fit there is nothing to zoom out of: the wheel back is the page's
      await page.evaluate(() => window.scrollTo(0, 100)); const b4 = await look(), fx = b4.r[0] + b4.r[2] / 2, fy = b4.r[1] + b4.r[3] / 2; await wheel(fx, fy, 240); const b5 = await look(); assert.ok(b5.y > b4.y, 'at the fit the wheel back scrolls the page: ' + b5.y + ' from ' + b4.y); whole(b5, 'at the fit');
      // a trackpad's pinch arrives as the wheel with Ctrl: it zooms the drawing too
      const b6 = await look(), tx = b6.r[0] + b6.r[2] / 2, ty = b6.r[1] + b6.r[3] / 2; await wheel(tx, ty, -50, true); const b7 = await look(); near(b7.k, Math.exp(0.5), 0.02, 'a trackpad pinch zooms'); assert.equal(b7.scale, 1, 'the page itself is not made larger');
    });

    test('the desktop: a drag moves a zoomed drawing and nothing at the fit; a double-click zooms in once and enlarges nothing; one full-screen button stands in the drawing\'s corner and there are no zoom buttons', async () => {
      await open(true); await page.evaluate(() => window.scrollTo(0, 0));
      // #816 (owner 2026-12-02): no + , - , Fit or Enlarge row; one full-screen icon in the drawing's bottom right corner
      assert.deepEqual(await page.evaluate(() => Array.from(document.querySelectorAll('#map-pane .map-side button')).map(b => b.getAttribute('data-mop'))), ['view', 'view', 'zoom'], 'the two views and the full-screen button, and no zoom buttons');
      const fb = () => page.evaluate(() => { const b = document.querySelector('#map-draw .map-svg .map-full'), s = document.querySelector('#map-draw .map-svg svg'); if (!b) return null; const r = b.getBoundingClientRect(), d = s.getBoundingClientRect(); return { right: Math.round(d.right - r.right), bottom: Math.round(d.bottom - r.bottom), w: Math.round(r.width), h: Math.round(r.height), label: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed'), icon: !!b.querySelector('svg path'), path: b.querySelector('svg path') ? b.querySelector('svg path').getAttribute('d') : null, text: b.textContent.trim(), x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), seen: r.top >= 0 && r.bottom <= innerHeight, over: r.top >= d.top && r.bottom <= d.bottom + 1, tall: d.bottom > innerHeight, on: (document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) || document.body).closest('.map-full') === b }; });
      let f = await fb(); assert.ok(f, 'the drawing wears the button'); assert.ok(f.right >= 0 && f.right <= 14 && f.bottom >= 0 && f.bottom <= 14, 'in the bottom right corner: ' + JSON.stringify(f)); assert.ok(f.w >= 28 && f.h >= 28 && f.on, 'large enough to press, and on top');
      assert.deepEqual([f.label, f.pressed, f.icon, f.text], ['Give the drawing the full width', 'false', true, ''], 'an icon, named for what it does'); const outward = f.path;
      // a window too short for the drawing: the drawing is made narrower to fit, and the button stays in ITS corner, not the column's
      await page.setViewportSize({ width: 1400, height: 620 }); await page.evaluate(() => window.dispatchEvent(new Event('resize'))); f = await fb();
      assert.ok(await page.evaluate(() => /px/.test(document.querySelector('#map-draw .map-svg svg').style.width)), 'the drawing is narrower than its column'); assert.ok(f.right >= 0 && f.right <= 14 && f.bottom >= 0 && f.bottom <= 14, 'the corner is the drawing\'s own: ' + JSON.stringify(f));
      await page.setViewportSize({ width: 1400, height: 1000 }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
      assert.equal(await page.evaluate(() => document.getElementById('map-draw').getAttribute('data-mop')), null, 'the drawing itself is no longer a button');
      let b = await look(); const cx = b.r[0] + b.r[2] / 2, cy = b.r[1] + b.r[3] / 2;
      await drag(cx, cy, cx - 80, cy - 40); b = await look(); whole(b, 'a drag at the fit'); assert.equal(b.enlarged, false, 'a press on the drawing enlarges nothing');
      await page.evaluate(() => DesignerMap.click('lookin')); b = await look(); near(b.k, 1.6, 1e-9, '+ is one step'); near(b.vb[0] + b.vb[2] / 2, b.base[0] + b.base[2] / 2, 1e-6, 'from the middle');
      await drag(cx, cy, cx - 80, cy - 40); let a = await look();
      near(a.vb[0] - b.vb[0], 80 / b.r[2] * b.vb[2], 0.01, 'the drawing follows the hand across'); near(a.vb[1] - b.vb[1], 40 / b.r[3] * b.vb[3], 0.01, 'and down'); assert.equal(a.k, b.k, 'a drag does not zoom'); assert.equal(a.enlarged, false);
      await page._send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx + 60, y: cy + 60, button: 'none', buttons: 0 }); assert.deepEqual((await look()).vb, a.vb, 'a mouse that was let go no longer moves the drawing');
      await drag(cx, cy, cx - 5000, cy - 5000); inside(await look(), 'dragged far past the edge');
      // a double-click: one zoom, toward the pointer; the old click on the drawing enlarged it, and a double-click did that twice
      b = await look(); const dx = Math.round(b.r[0] + b.r[2] * 0.4), dy = Math.round(b.r[1] + b.r[3] * 0.6), p0 = under(b, dx, dy);
      await mouse('mousePressed', dx, dy, 1); await mouse('mouseReleased', dx, dy, 1); await mouse('mousePressed', dx, dy, 2); await mouse('mouseReleased', dx, dy, 2);
      a = await look(); near(a.k, b.k * 2, 1e-6, 'a double-click doubles the zoom, once'); const p2 = under(a, dx, dy); near(p2[0], p0[0], 0.5, 'toward the pointer (across)'); near(p2[1], p0[1], 0.5, 'toward the pointer (down)'); assert.equal(a.enlarged, false, 'and enlarges nothing'); inside(a, 'after a double-click');
      await page.evaluate(() => DesignerMap.click('lookout')); near((await look()).k, a.k / 1.6, 1e-6, '- is one step back');
      await page.evaluate(() => DesignerMap.click('lookfit')); whole(await look(), 'Fit');
      // the button: a click gives the full width and says how to go back; a double-click on it is two presses, never a zoom or an opened place
      f = await fb(); await mouse('mousePressed', f.x, f.y, 1); await mouse('mouseReleased', f.x, f.y, 1); let e = await look(); assert.equal(e.enlarged, true, 'a click on the button gives the drawing the full width'); whole(e, 'the button zooms nothing');
      f = await fb(); assert.deepEqual([f.label, f.pressed], ['Put the drawing back beside the table', 'true'], 'enlarged, the button says how to go back'); assert.ok(f.path && f.path !== outward, 'and its icon points inward');
      // enlarged, the drawing is taller than the window: its corner is below the screen, and the button rides the window's foot, at the drawing's right, so the way back is on screen
      assert.equal(f.tall, true, 'the enlarged drawing runs below the window'); assert.ok(f.seen && f.over && f.on && f.right >= 0 && f.right <= 14, 'the button is on screen, over the drawing, at its right: ' + JSON.stringify(f));
      await page.evaluate(() => document.querySelector('#map-draw .map-svg svg').scrollIntoView({ block: 'end' })); f = await fb(); assert.ok(f.seen && f.right >= 0 && f.right <= 14 && f.bottom >= 0 && f.bottom <= 14, 'scrolled to the drawing\'s foot, it is in the corner: ' + JSON.stringify(f)); await page.evaluate(() => window.scrollTo(0, 0)); f = await fb();
      // a double-click whose target is the button is the button's: it zooms nothing and opens nothing (the page moves under a real second press, so the event is made on the button)
      await page.evaluate(() => { const btn = document.querySelector('#map-draw .map-full'), r = btn.getBoundingClientRect(); btn.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: r.left + 16, clientY: r.top + 16 })); btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, clientX: r.left + 16, clientY: r.top + 16 })); window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: r.left - 80, clientY: r.top - 80 })); window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); });
      e = await look(); assert.equal(e.enlarged, true); whole(e, 'a double-click or a drag that starts on the button zooms and moves nothing'); assert.equal(await page.evaluate(() => DesignerMap.view().active), 'region', 'and opens nothing');
      await click('#map-draw .map-full'); assert.equal((await look()).enlarged, false);
      // the button comes with every drawing: another section, a drawing kept from before, the player's view
      const m1 = await idOf('The Boundary Clearing'); await page.evaluate(id => DesignerMap.click('open', id), m1); assert.ok(await fb(), 'another section'); await page.evaluate(() => DesignerMap.click('open', 'region')); assert.ok(await fb(), 'a drawing kept from before'); await page.evaluate(() => DesignerMap.click('view', 'arrival')); assert.ok(await fb(), 'the player\'s view'); assert.equal(await page.evaluate(() => document.querySelectorAll('#map-draw .map-full').length), 1, 'one, never two');
    });

    test('the zoom has no ceiling short of 100,000 times and stays on the sheet; it is kept while the facts are edited, and dropped for another section, the other view or another blueprint', async () => {
      await open(true);
      await page.evaluate(() => { for (let i = 0; i < 20; i++) DesignerMap.click('lookin'); }); let b = await look();
      near(b.k, Math.pow(1.6, 20), 1, 'twenty steps in'); assert.ok(b.k > 10000, 'far past the five times a browser\'s own pinch gives: ' + b.k); inside(b, 'twenty steps in');
      await page.evaluate(() => { for (let i = 0; i < 30; i++) DesignerMap.click('lookin'); }); b = await look();
      assert.equal(b.k, 100000, 'the ceiling'); assert.ok(b.vb[2] > 0 && isFinite(b.vb[2]) && Math.abs(b.vb[2] - b.base[2] / 100000) < 1e-9, 'the window is still a window: ' + b.vb[2]); inside(b, 'at the ceiling');
      // kept while the facts are edited: the pane is made again at every edit
      await page.evaluate(() => { DesignerMap.click('lookfit'); DesignerMap.click('lookin'); DesignerMap.click('lookin'); }); b = await look();
      await setSel('#map-pane input.map-name', 'Mossy stones, renamed'); let a = await look(); assert.equal(await page.evaluate(() => bp.moduleMap.things.some(t => t.name === 'Mossy stones, renamed')), true, 'the edit landed'); assert.deepEqual(a.vb, b.vb, 'an edit alone leaves the drawing as it is');
      // the pane made again after the edit: the facts changed, so the drawing is drawn afresh, and it keeps its zoom
      const key0 = await page.evaluate(() => DesignerMap.view().cache.key); await page.evaluate(() => DesignerMap.click('fold', bp.moduleMap.places[1].id)); a = await look(); const key1 = await page.evaluate(() => DesignerMap.view().cache.key);
      assert.notEqual(key1, key0, 'the drawing was drawn afresh'); assert.deepEqual(a.vb, b.vb, 'the drawing, drawn afresh, keeps its zoom'); assert.equal(a.zoomed, true);
      // and made again with nothing changed: the drawing kept from last time is shown, at the same zoom
      await page.evaluate(() => DesignerMap.click('fold', bp.moduleMap.places[1].id)); a = await look(); assert.equal(await page.evaluate(() => DesignerMap.view().cache.key), key1, 'nothing changed'); assert.deepEqual(a.vb, b.vb, 'the same drawing shown again keeps its zoom'); assert.equal(a.zoomed, true);
      // dropped for another section, for the player's view, and for another blueprint
      const other = await page.evaluate(() => bp.moduleMap.places[0].id); await page.evaluate(id => DesignerMap.click('open', id), other); whole(await look(), 'another section');
      await page.evaluate(() => { DesignerMap.click('lookin'); DesignerMap.click('view', 'arrival'); }); whole(await look(), 'the player\'s view');
      await page.evaluate(() => { DesignerMap.click('view', 'gm'); DesignerMap.click('open', 'region'); DesignerMap.click('lookin'); }); assert.equal((await look()).zoomed, true, 'the region, the whole map: where another blueprint opens'); await open(true); whole(await look(), 'another blueprint');
    });

    test('the phone: two fingers on the drawing zoom and move it, and the page is not pinched; one finger moves a zoomed drawing and flips nothing; at the fit one finger still swipes', async () => {
      try {
        await phone(); await page.evaluate(() => DesignerMap.click('pane', 'map')); await page.waitForTimeout(300);/* the view has come in from its side */ await calm();
        let b = await look(); const cx = Math.round(b.r[0] + b.r[2] / 2), cy = Math.round(b.r[1] + b.r[3] / 2); whole(b, 'opened');
        assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#map-draw .map-svg')).touchAction), 'pan-y', 'at the fit the browser keeps the page\'s scroll and gives up its own pinch');
        assert.deepEqual(await page.evaluate(() => { const b = document.querySelector('#map-draw .map-full'); return [!!b, b ? b.offsetParent !== null : null, document.querySelectorAll('#map-pane .map-zoomer').length]; }), [true, false, 0], 'a narrow page shows no full-screen button (nothing to enlarge over) and no zoom buttons');
        // at the fit a finger across the drawing is a swipe, as before
        await swipe(cx - 100, cy, cx + 100, cy); assert.equal((await panes()).pane, 'facts', 'at the fit a swipe right over the drawing shows the facts'); await page.evaluate(() => DesignerMap.click('pane', 'map')); await page.waitForTimeout(300); await calm();
        assert.deepEqual((await look()).r.slice(0, 2).map(Math.round), b.r.slice(0, 2).map(Math.round), 'the drawing stands where it was measured');
        // two fingers apart: the drawing grows about the point between them, the page does not
        const qx = cx - 30, qy = cy - 20;/* the point between the fingers, off the drawing's middle: a zoom about the middle would show */
        const two = d => [{ x: qx - d, y: qy, id: 1 }, { x: qx + d, y: qy, id: 2 }], p0 = under(await look(), qx, qy);
        await page._send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: two(30) }); for (const d of [45, 60, 75, 90]) await page._send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: two(d) }); await page._send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        b = await look(); near(b.k, 3, 0.05, 'fingers three times as far apart: three times larger'); assert.equal(b.scale, 1, 'the page is not pinched'); assert.equal((await panes()).pane, 'map'); inside(b, 'pinched');
        const p1 = under(b, qx, qy); near(p1[0], p0[0], 1, 'about the point between the fingers (across)'); near(p1[1], p0[1], 1, 'about the point between the fingers (down)');
        assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#map-draw .map-svg')).touchAction), 'none', 'zoomed, every touch is the drawing\'s');
        // one finger: the zoomed drawing follows it, and the view is not flipped
        await swipe(cx + 60, cy, cx - 60, cy); let a = await look(); near(a.vb[0] - b.vb[0], 120 / b.r[2] * b.vb[2], 0.5, 'the drawing follows one finger'); assert.equal(a.k, b.k); assert.equal((await panes()).pane, 'map', 'a finger on a zoomed drawing is not a swipe');
        await swipe(cx - 60, cy, cx + 60, cy); assert.equal((await panes()).pane, 'map', 'nor the other way');
        // two fingers down, one lifted: the one that stays goes on moving the drawing
        b = await look(); await page._send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: two(40) }); await page._send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [two(40)[1]] });/* the points an end names are the ones lifted: the second finger goes, the first stays */
        for (const s of [20, 40]) await page._send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: qx - 40 - s, y: qy, id: 1 }] }); await page._send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        a = await look(); near(a.vb[0] - b.vb[0], 40 / b.r[2] * b.vb[2], 0.5, 'the finger that stays moves the drawing'); assert.equal(a.k, b.k);
        // two fingers together again: back to the whole sheet and no smaller
        await page._send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: two(120) }); for (const d of [90, 60, 30, 12]) await page._send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: two(d) }); await page._send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        a = await look(); whole(a, 'pinched back'); assert.equal(a.scale, 1);
        // far past a browser's own five times, by fingers alone
        for (let i = 0; i < 4; i++) { await page._send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: two(20) }); for (const d of [60, 100, 140]) await page._send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: two(d) }); await page._send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
        a = await look(); assert.ok(a.k > 1000, 'four pinches: ' + a.k); assert.equal(a.scale, 1); inside(a, 'pinched four times');
        await page.screenshot({ path: path.join(shots, 'maps-phone-zoomed.png') });
        await page.evaluate(() => DesignerMap.click('lookfit')); whole(await look(), 'Fit');
      } finally { await desk(); }
    });

    // ── #814 (owner 2026-12-02): "let's use double click to open the section under the cursor if appropriate. So if I'm on
    // the main region, and double click on The boundary clearing, switch the map view to the boundary clearing and open
    // the boundary clearing pane." The double-clicks are real ones (Input.dispatchMouseEvent, click counts 1 and 2).
    const dbl = async (x, y) => { await mouse('mousePressed', x, y, 1); await mouse('mouseReleased', x, y, 1); await mouse('mousePressed', x, y, 2); await mouse('mouseReleased', x, y, 2); };
    const hits = () => page.evaluate(() => DesignerMap.view().cache.hits.map(h => h.id));
    // where a thing of the drawing stands on the screen, by its id (null when the drawing does not show it)
    const spot = id => page.evaluate(id => { const s = document.querySelector('#map-draw .map-svg svg'), r = s.getBoundingClientRect(), vb = s.getAttribute('viewBox').split(' ').map(Number), h = DesignerMap.view().cache.hits.find(x => x.id === id); return h ? { x: Math.round(r.left + (h.x - vb[0]) / vb[2] * r.width), y: Math.round(r.top + (h.y - vb[1]) / vb[3] * r.height) } : null; }, id);
    const shown = () => page.evaluate(() => { const S = DesignerMap.view(), cap = document.getElementById('map-sheet-cap'); return { active: S.active, open: Object.keys(S.open).sort(), sheet: !!document.querySelector('#map-sheet svg'), region: !!document.querySelector('#map-region svg'), cap: cap ? cap.textContent : null, k: S.look ? S.look.k : null, enlarged: document.querySelector('.map-cols').classList.contains('zoom'), why: document.getElementById('map-sheet-why') ? document.getElementById('map-sheet-why').textContent : null }; });
    const seen = sel => page.evaluate(sel => { const el = document.querySelector(sel); if (!el || el.offsetParent === null) return false; const r = el.getBoundingClientRect(), top = document.getElementById('topbar').getBoundingClientRect().bottom; return r.top >= top - 1 && r.bottom <= innerHeight + 1; }, sel);
    const thingOf = name => page.evaluate(n => bp.moduleMap.things.find(t => t.name === n).id, name);
    const region = () => page.evaluate(() => { DesignerMap.click('open', 'region'); window.scrollTo(0, 0); });

    test('the desktop: a double-click on a place of the region shows its sheet and opens its section, by its mark or by its name, zoomed or not; on empty ground it zooms', async () => {
      await open(true); await page.evaluate(() => window.scrollTo(0, 0));
      const m1 = await idOf('The Boundary Clearing'), m2 = await idOf('The Ironwood Heart'), m3 = await idOf('The Twilight Marsh'), m10 = await idOf('The Waystone Arch');
      // its mark
      let p = await spot(m1); assert.ok(p, 'the region shows the place'); await dbl(p.x, p.y); let s = await shown();
      assert.deepEqual([s.active, s.sheet, s.region, s.cap], [m1, true, false, 'The Boundary Clearing'], 'the drawing is the place\'s sheet'); assert.ok(s.open.indexOf(m1) >= 0, 'its section is expanded'); assert.deepEqual([s.k, s.enlarged], [null, false], 'nothing is zoomed or enlarged');
      assert.equal(await page.evaluate(id => document.querySelector('[data-place="' + id + '"]').classList.contains('active'), m1), true, 'and selected in the table');
      // its name: far enough from the mark that only the name can have done it
      await region(); const lab = await page.evaluate(() => { const t = Array.from(document.querySelectorAll('#map-region svg text')).filter(x => x.textContent === 'The Ironwood Heart').pop(), r = t.getBoundingClientRect(); return { x: Math.round(r.left + r.width * 0.12), y: Math.round(r.top + r.height / 2) }; });
      p = await spot(m2); assert.ok(Math.hypot(lab.x - p.x, lab.y - p.y) > 30, 'the name\'s far end is out of the mark\'s reach: ' + Math.hypot(lab.x - p.x, lab.y - p.y)); assert.equal((await shown()).open.indexOf(m2), -1, 'its section is folded before'); await dbl(lab.x, lab.y); s = await shown(); assert.deepEqual([s.active, s.sheet, s.k], [m2, true, null], 'a double-click on the name opens the place'); assert.ok(s.open.indexOf(m2) >= 0, 'and expands its section');
      // a section far down the table is brought into view
      await region(); await long(); await page.evaluate(() => window.scrollTo(0, 0)); assert.equal(await seen('[data-place="' + m10 + '"] .map-ph'), false, 'the last place\'s section is below the screen');
      p = await spot(m10); await dbl(p.x, p.y); s = await shown(); assert.deepEqual([s.active, s.sheet], [m10, true]); assert.equal(await seen('[data-place="' + m10 + '"] .map-ph'), true, 'its section is brought into view');
      // zoomed: the point under the pointer is read through the zoom, and the new sheet opens whole
      await region(); let b = await look(); await wheel(Math.round(b.r[0] + b.r[2] * 0.6), Math.round(b.r[1] + b.r[3] * 0.5), -400); b = await look(); assert.ok(b.k > 1.5 && b.vb[0] > 50, 'zoomed, the window off the sheet\'s corner: ' + JSON.stringify(b.vb));
      p = await spot(m3); assert.ok(p.x > b.r[0] && p.x < b.r[0] + b.r[2] && p.y > b.r[1] && p.y < b.r[1] + b.r[3], 'the place is in the window'); await dbl(p.x, p.y); s = await shown(); assert.deepEqual([s.active, s.sheet, s.k], [m3, true, null], 'zoomed: the place under the pointer, and its sheet whole');
      // empty ground: far from every mark and name, the double-click zooms as before
      await region(); b = await look(); const ex = Math.round(b.r[0] + b.r[2] * 0.05), ey = Math.round(b.r[1] + b.r[3] * 0.94);
      const reach = await page.evaluate(({ ex, ey }) => { const s = document.querySelector('#map-draw .map-svg svg'), r = s.getBoundingClientRect(), vb = s.getAttribute('viewBox').split(' ').map(Number); return { near: Math.min.apply(null, DesignerMap.view().cache.hits.map(h => Math.hypot(r.left + (h.x - vb[0]) / vb[2] * r.width - ex, r.top + (h.y - vb[1]) / vb[3] * r.height - ey))), on: document.elementFromPoint(ex, ey).tagName }; }, { ex, ey });
      assert.ok(reach.near > 60 && reach.on !== 'text', 'the corner is empty ground: ' + JSON.stringify(reach)); await dbl(ex, ey); s = await shown(); assert.deepEqual([s.active, s.region], ['region', true], 'empty ground opens nothing'); near(s.k, 2, 1e-6, 'and zooms in once');
    });

    test('a double-click on a place\'s sheet: a chamber opens its section and keeps the drawing, an entrance goes where it leads, a thing shows its row; the player\'s view opens only what it shows; a narrow page keeps the map', async () => {
      await open(true); await page.evaluate(() => window.scrollTo(0, 0));
      const m1 = await idOf('The Boundary Clearing'), m6 = await idOf('The Old Mine Road'), m7 = await idOf('The Down Below'), m8 = await idOf('The Iron Cells'), gate = await thingOf('cart entrance'), hall = await thingOf('Grist\'s hall');
      // a chamber has no drawing of its own: its section opens, the cave stays drawn
      await page.evaluate(id => DesignerMap.click('open', id), m7); let p = await spot(m8); assert.ok(p, 'the cave shows the chamber'); await dbl(p.x, p.y); let s = await shown();
      assert.deepEqual([s.active, s.sheet, s.cap, s.why], [m7, true, 'The Down Below', null], 'the cave is still the drawing'); assert.ok(s.open.indexOf(m8) >= 0, 'the chamber\'s section is expanded'); assert.equal(await seen('[data-place="' + m8 + '"] .map-ph'), true, 'and in view'); assert.equal(s.k, null, 'nothing zoomed');
      // a plain thing: its row in the facts
      await long(); await page.evaluate(id => { DesignerMap.click('fold', id); window.scrollTo(0, 0); }, m7); assert.equal((await shown()).open.indexOf(m7), -1, 'the cave\'s own section is folded, its sheet still drawn'); assert.equal(await page.evaluate(id => !!document.querySelector('[data-row="' + id + '"]'), hall), false, 'so the thing\'s row is not on the page');
      p = await spot(hall); await dbl(p.x, p.y); s = await shown(); assert.deepEqual([s.active, s.sheet, s.k], [m7, true, null], 'a thing opens no other sheet and zooms nothing'); assert.ok(s.open.indexOf(m7) >= 0, 'its place is expanded'); assert.equal(await seen('[data-row="' + hall + '"]'), true, 'its row is brought into view');
      // an entrance: the place it leads to
      await page.evaluate(() => window.scrollTo(0, 0)); p = await spot(gate); await dbl(p.x, p.y); s = await shown(); assert.deepEqual([s.active, s.sheet, s.cap], [m6, true, 'The Old Mine Road'], 'the entrance opens the place it leads to');
      // a way out of a place, drawn at its sheet's edge: the place at its other end, whichever end this is
      const m3 = await idOf('The Twilight Marsh'), way = await page.evaluate(({ a, b }) => bp.moduleMap.ways.find(w => (w.from === a && w.to === b) || (w.from === b && w.to === a)).id, { a: m1, b: m3 });
      await page.evaluate(id => { DesignerMap.click('open', id); window.scrollTo(0, 0); }, m1); assert.ok(await spot(way), 'the clearing\'s sheet shows the way to the marsh');
      // by its own label, "to The Twilight Marsh", which stands well inside the edge the way itself is drawn at
      const labelAt = text => page.evaluate(text => { const t = Array.from(document.querySelectorAll('#map-draw .map-svg svg text')).filter(x => x.textContent === text).pop(); if (!t) return null; const r = t.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; }, text);
      p = await labelAt('to The Twilight Marsh'); assert.ok(p, 'the way is labelled "to The Twilight Marsh"'); const edge = await spot(way); assert.ok(Math.hypot(p.x - edge.x, p.y - edge.y) > 30, 'the label is out of the edge point\'s reach: ' + Math.hypot(p.x - edge.x, p.y - edge.y)); await dbl(p.x, p.y); s = await shown(); assert.deepEqual([s.active, s.sheet, s.cap], [m3, true, 'The Twilight Marsh'], 'the way opens the place it goes to');
      assert.ok(await spot(way), 'the marsh\'s sheet shows the same way back'); p = await labelAt('to The Boundary Clearing'); assert.ok(p, 'labelled "to The Boundary Clearing"'); await dbl(p.x, p.y); s = await shown(); assert.deepEqual([s.active, s.cap], [m1, 'The Boundary Clearing'], 'and from the other end it opens the first');
      // the player's view: what it does not show cannot be opened
      await region(); const all = await hits(); await page.evaluate(() => DesignerMap.click('view', 'arrival')); const some = await hits(), hidden = all.filter(id => some.indexOf(id) < 0);
      assert.ok(some.indexOf(m1) >= 0 && hidden.length > 0, 'on arrival the region shows the start and hides some places: ' + JSON.stringify({ some, hidden }));
      await page.evaluate(() => DesignerMap.click('view', 'gm')); const hp = await spot(hidden[0]); await page.evaluate(() => DesignerMap.click('view', 'arrival')); assert.equal(await spot(hidden[0]), null);
      await dbl(hp.x, hp.y); s = await shown(); assert.deepEqual([s.active, s.region], ['region', true], 'a place the player\'s view does not show is not opened'); near(s.k, 2, 1e-6, 'the double-click zooms there');
      await page.evaluate(() => DesignerMap.click('lookfit')); p = await spot(m1); await dbl(p.x, p.y); s = await shown(); assert.deepEqual([s.active, s.sheet], [m1, true], 'what it shows opens');
      // a narrow page: the map stays, with the place's sheet on it; a thing's row is not on show there, so the double-click zooms
      try {
        await page.setViewportSize(PHONE); await open(true); await page.evaluate(() => { DesignerMap.click('pane', 'map'); window.scrollTo(0, 0); }); await page.waitForTimeout(300);
        await calm(); await page.evaluate(() => document.querySelector('#map-draw').scrollIntoView({ block: 'center' })); p = await spot(m7); await dbl(p.x, p.y); s = await shown(); assert.deepEqual([s.active, s.sheet, (await panes()).pane], [m7, true, 'map'], 'narrow: the place\'s sheet, and still the map view');
        await calm(); await page.evaluate(() => document.querySelector('#map-draw').scrollIntoView({ block: 'center' })); p = await spot(hall); await dbl(p.x, p.y); s = await shown(); assert.equal((await panes()).pane, 'map'); near(s.k, 2, 1e-6, 'narrow: a thing zooms, its row being out of sight');
      } finally { await desk(); }
    });

    // ── #817 (owner 2026-12-02, a screenshot of The Down Below): "each of these sections should have their own collapsible
    // frame, with them all piled together under 'The down below' it's very difficult to see where one ends and the next
    // begins. Still nest them under their current header, just give each its own pane."
    const things = pid => page.evaluate(pid => Array.from(document.querySelectorAll('[data-place="' + pid + '"] .map-thing')).map(el => { const bar = el.querySelector('.map-th'), r = el.getBoundingClientRect(), cs = getComputedStyle(el); return { id: el.getAttribute('data-thing'), name: bar.querySelector('b').textContent, sum: bar.querySelector('.map-sum').textContent, open: bar.getAttribute('aria-expanded'), role: bar.getAttribute('role'), tab: bar.getAttribute('tabindex'), rows: Array.from(el.querySelectorAll('[data-row]')).map(x => x.getAttribute('data-row')), fields: el.querySelectorAll('input,select').length, top: Math.round(r.top), bottom: Math.round(r.bottom), border: parseFloat(cs.borderTopWidth), badge: (el.querySelector('.map-bad,.map-warn') || {}).textContent || '' }; }), pid);

    test('each thing of a place stands in its own pane under the place: a bar with its name and what it is, a frame, and its own rows', async () => {
      await open(true); const m7 = await idOf('The Down Below'); await page.evaluate(id => { DesignerMap.click('open', id); window.scrollTo(0, 0); }, m7);
      const want = await page.evaluate(id => bp.moduleMap.things.filter(t => t.place === id).map(t => [t.id, t.name]), m7), got = await things(m7);
      assert.ok(want.length >= 4, 'the cave has several things: ' + want.length); assert.deepEqual(got.map(g => [g.id, g.name]), want, 'one pane a thing, in the map\'s order, each under its own name');
      for (const g of got) { assert.deepEqual(g.rows, [g.id], g.name + ': its own row and no other thing\'s'); assert.deepEqual([g.open, g.role, g.tab], ['true', 'button', '0'], g.name + ': open, and its bar is a button the keyboard reaches'); assert.ok(g.border >= 1, g.name + ': a frame'); assert.ok(g.fields >= 4, g.name + ': its fields are inside'); }
      for (let i = 1; i < got.length; i++) assert.ok(got[i].top >= got[i - 1].bottom + 6, 'a gap between ' + got[i - 1].name + ' and ' + got[i].name + ': ' + got[i - 1].bottom + ' then ' + got[i].top);
      assert.ok(await page.evaluate(id => Array.from(document.querySelectorAll('.map-thing')).every(el => el.closest('.map-place')) && !!document.querySelector('[data-place="' + id + '"] > .map-ph'), m7), 'still nested under the place\'s own header');
      // what the bar says of a thing, without opening it
      const gate = got.find(g => g.name === 'cart entrance'); assert.match(gate.sum, /a way in from The Old Mine Road/); assert.match(gate.sum, /joins 1/);
      const m1 = await idOf('The Boundary Clearing'); await page.evaluate(id => { const t = bp.moduleMap.things.find(x => x.place === id); t.bearing = 'NE'; t.known = 'arrival'; DesignerMap.click('open', id); }, m1);
      assert.equal((await things(m1))[0].sum, 'NE, seen on arrival', 'a thing in open country: its direction and what the player knows');
      // a way is a row, as before: only things are panes
      assert.equal(await page.evaluate(() => Array.from(document.querySelectorAll('.map-thing [data-row]')).some(r => bp.moduleMap.ways.some(w => w.id === r.getAttribute('data-row')))), false);
      await page.evaluate(id => DesignerMap.click('open', id), m7); await page.evaluate(id => { document.querySelector('[data-place="' + id + '"] .map-thing').scrollIntoView({ block: 'start' }); window.scrollBy(0, -260); }, m7); await page.screenshot({ path: path.join(shots, 'maps-thing-panes.png') });
    });

    test('a thing\'s bar folds its pane and opens it again, by a click and by the keyboard; folding changes no fact and reaches no file; a typed name shows on the bar', async () => {
      await open(true); const m7 = await idOf('The Down Below'); await page.evaluate(id => { DesignerMap.click('open', id); window.scrollTo(0, 0); }, m7);
      const before = await page.evaluate(() => JSON.stringify(bp.moduleMap)), all = await things(m7), a = all[0], b = all[1];
      await click('.map-thing[data-thing="' + a.id + '"] .map-th'); let now = await things(m7);
      assert.deepEqual([now[0].open, now[0].rows, now[0].fields], ['false', [], 0], 'folded: the bar alone'); assert.equal(now[0].name, a.name, 'still named'); assert.deepEqual([now[1].open, now[1].rows], ['true', [b.id]], 'the next pane is as it was');
      assert.ok(now[0].bottom - now[0].top < 50, 'a folded pane is one bar high: ' + (now[0].bottom - now[0].top));
      assert.equal(await page.evaluate(() => JSON.stringify(bp.moduleMap)), before, 'folding changes no fact'); assert.equal(await page.evaluate(() => JSON.stringify(fileOut()).indexOf('"shut"')), -1, 'and is not in the file'); assert.equal(await page.evaluate(() => ModuleMap.state(bp).state), 'approved', 'the map is still approved');
      // the keyboard: Enter opens it, Space folds it, and the page does not scroll under Space
      const key = (id, k) => page.evaluate(({ id, k }) => { const bar = document.querySelector('.map-thing[data-thing="' + id + '"] .map-th'); bar.focus(); const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }); bar.dispatchEvent(e); return e.defaultPrevented; }, { id, k });
      assert.equal(await key(a.id, 'Enter'), true); assert.equal((await things(m7))[0].open, 'true', 'Enter opens it'); assert.equal(await key(a.id, ' '), true, 'Space is taken'); assert.equal((await things(m7))[0].open, 'false', 'Space folds it'); assert.equal(await key(a.id, 'a'), false, 'another key is left alone'); assert.equal((await things(m7))[0].open, 'false');
      // the triangle is part of the bar
      await click('.map-thing[data-thing="' + a.id + '"] .map-thtri'); assert.equal((await things(m7))[0].open, 'true', 'the triangle opens it');
      // a pane folded stays folded while the facts are edited; another blueprint starts with every pane open
      await click('.map-thing[data-thing="' + b.id + '"] .map-th'); await setSel('.map-thing[data-thing="' + a.id + '"] select[data-mset$="|known"]', 'common'); now = await things(m7); assert.deepEqual([now[0].open, now[1].open], ['true', 'false'], 'an edit elsewhere leaves a folded pane folded'); assert.match(now[0].sum, /commonly known/, 'and the bar says the new fact');
      // a name as it is typed: the bar follows at once, before anything is drawn again
      const typed = await page.evaluate(id => { const pane = document.querySelector('.map-thing[data-thing="' + id + '"]'), inp = pane.querySelector('input.map-name'); pane.__same = true; inp.value = 'The great cart gate'; inp.dispatchEvent(new Event('input', { bubbles: true })); const still = document.querySelector('.map-thing[data-thing="' + id + '"]'); return { bar: still.querySelector('.map-th b').textContent, same: still.__same === true, fact: bp.moduleMap.things.find(t => t.id === id).name }; }, a.id);
      assert.deepEqual(typed, { bar: 'The great cart gate', same: true, fact: 'The great cart gate' }, 'the bar shows the name as typed, and the field being typed in was not replaced');
      await open(true); await page.evaluate(id => DesignerMap.click('open', id), m7); assert.ok((await things(m7)).every(g => g.open === 'true'), 'another blueprint: every pane open');
    });

    test('a folded pane still says what is wrong with its thing; a finding of the checker, and a double-click on the drawing, open it at its row', async () => {
      await open(true); const m7 = await idOf('The Down Below'); await page.evaluate(id => { DesignerMap.click('open', id); window.scrollTo(0, 0); }, m7);
      const hall = await thingOf('Grist\'s hall');
      // a fault on a thing whose pane is folded: its name is made another thing's
      await page.evaluate(id => { const m = bp.moduleMap, t = m.things.find(x => x.id === id), o = m.things.find(x => x.place === t.place && x.id !== id); t.name = o.name; DesignerMap.click('foldthing', id); }, hall);
      let g = (await things(m7)).find(x => x.id === hall); assert.equal(g.open, 'false'); assert.match(g.badge, /problem|to look at/, 'the folded bar carries the finding\'s count: ' + JSON.stringify(g.badge));
      const finding = await page.evaluate(id => { const el = Array.from(document.querySelectorAll('#map-check [data-mop="goto"]')).find(x => x.getAttribute('data-id') === id); if (!el) return false; el.click(); return true; }, hall);
      assert.equal(finding, true, 'the checker lists a finding for that thing'); g = (await things(m7)).find(x => x.id === hall); assert.equal(g.open, 'true', 'the finding opens the pane'); assert.equal(await seen('[data-row="' + hall + '"]'), true, 'at its row');
      // the drawing: a double-click on a thing whose pane is folded opens it
      await open(true); await long(); await page.evaluate(({ m7, hall }) => { DesignerMap.click('open', m7); DesignerMap.click('foldthing', hall); window.scrollTo(0, 0); }, { m7, hall });
      assert.equal((await things(m7)).find(x => x.id === hall).open, 'false'); const p = await spot(hall); await dbl(p.x, p.y);
      assert.equal((await things(m7)).find(x => x.id === hall).open, 'true', 'the double-click opens the pane'); assert.equal(await seen('[data-row="' + hall + '"]'), true, 'and shows its row');
      // a bar that names nothing folds nothing
      await page.evaluate(() => DesignerMap.click('foldthing', 'no-such-thing')); assert.equal(await page.evaluate(() => Object.keys(DesignerMap.view().shut).length), 0);
    });

    // LAST IN THE FILE. Two fingers moved together off the drawing are the browser's own gesture, and in this emulation they
    // leave a finger down afterwards: nothing that needs one finger may follow in the same run.
    test('the phone: two fingers off the drawing are not a swipe', async () => {
      try {
        await phone(); const y2 = await mid();
        await swipe(300, y2, 90, y2); assert.equal((await panes()).pane, 'map', 'one finger first, so the next line can fail'); await page.evaluate(() => DesignerMap.click('pane', 'facts'));
        await swipe(250, y2, 60, y2, { fingers: 2 }); assert.equal((await panes()).pane, 'facts', 'two fingers are a pinch');
      } finally { await desk(); }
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
