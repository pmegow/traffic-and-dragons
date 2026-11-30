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
      await setSel('[data-mset="thing|' + stones + '|name"]', 'SlumberCrag');
      let s = await st(); assert.equal(s.state, 'unapproved'); assert.equal(await page.evaluate(() => document.querySelector('[data-mop="approve"]').disabled), true, 'a map with a problem cannot be approved');
      assert.match(await page.evaluate(() => document.querySelector('#map-check .p').textContent), /"SlumberCrag" in "The Boundary Clearing" is a character, not a thing/);
      assert.match(await page.evaluate(() => document.querySelector('.map-place .map-bad').textContent), /1 problem/, 'the place\'s head counts it');
      await page.evaluate(() => DesignerMap.click('approve')); s = await st();
      assert.equal(s.state, 'unapproved'); assert.match(s.status, /The map has problems\. Fix them before approving\./, 'asked past the disabled button, Approve still refuses');
      await page.evaluate(id => DesignerMap.click('open', id), heart); await click('#map-check .p');
      assert.equal(await page.evaluate(() => DesignerMap.view().open), await idOf('The Boundary Clearing'), 'a click on a finding opens the place it is in');
      await setSel('[data-mset="thing|' + stones + '|name"]', 'mossy stones'); await page.evaluate(id => DesignerMap.click('open', id), heart); await setSel('[data-mset="place|' + heart + '|form"]', '');
      assert.match(await page.evaluate(() => document.querySelector('#map-check .w').textContent), /"The Ironwood Heart" is a settlement with no form/);
      assert.equal(await page.evaluate(() => document.querySelector('[data-mop="approve"]').disabled), false, 'a warning does not stand in the way');
      await click('[data-mop="approve"]'); s = await st(); assert.equal(s.state, 'approved'); assert.match(s.words, /^Approved\./); assert.match(s.status, /The map is approved\./);
      assert.equal(JSON.parse(s.map).approved, await page.evaluate(() => ModuleMap.key(bp.moduleMap)));
      await page.evaluate(() => { const l = bp.locations[0]; l.description = l.description.replace('Forest road west', 'A forest road leads away'); __bpdTest.rerender(); });
      s = await st(); assert.equal(s.state, 'stale'); assert.match(s.words, /Approved, but something changed under it/);
      assert.match(await page.evaluate(() => document.querySelector('#map-check .p').textContent), /its quote is not in the module's text/, 'a location\'s text edited under the map names the row whose words are gone');
    });

    test('the drawing: the region and a sheet from the facts and the seed; New ground redraws and asks again; a place not drawn says why', async () => {
      await open(true); await page.waitForFunction(() => !!document.querySelector('#map-sheet svg'));
      const drawn = await page.evaluate(() => ({ region: document.querySelector('#map-region svg').outerHTML, cap: document.getElementById('map-sheet-cap').textContent, sheet: document.querySelector('#map-sheet svg').textContent, regionText: document.querySelector('#map-region svg').textContent }));
      assert.equal(drawn.cap, 'The Boundary Clearing', 'the starting place\'s sheet first'); assert.match(drawn.sheet, /to The Ironwood Heart/); assert.match(drawn.sheet, /Mossy stones/);
      for (const n of ['The Ironwood Heart', 'The Twilight Marsh', 'The Old Mine Road', 'The Down Below', 'The Waystone Arch']) assert.ok(drawn.regionText.indexOf(n) >= 0, 'on the region: ' + n);
      assert.ok(drawn.regionText.indexOf('Reedglass Keep') < 0, 'a place inside another is not on the region');
      await page.screenshot({ path: path.join(shots, 'maps-tab.png') });
      await page.evaluate(id => DesignerMap.click('sheet', id), await idOf('The Twilight Marsh')); await page.waitForFunction(() => document.getElementById('map-sheet-cap').textContent === 'The Twilight Marsh');
      assert.match(await page.evaluate(() => document.querySelector('#map-sheet svg').textContent), /Reedglass Keep/);
      await page.evaluate(id => DesignerMap.click('sheet', id), await idOf('The Iron Cells'));
      assert.match(await page.evaluate(() => document.getElementById('map-sheet-why').textContent), /Not drawn before play: a chamber of "The Down Below": drawn on that sheet\./);
      assert.equal(await page.evaluate(() => document.querySelector('.map-cols').classList.contains('zoom')), false); await click('#map-region');
      assert.equal(await page.evaluate(() => document.querySelector('.map-cols').classList.contains('zoom')), true, 'a click on the drawing enlarges it'); await click('#map-region');
      const seed = await page.evaluate(() => bp.moduleMap.seed); await click('[data-mop="ground"]'); await page.waitForFunction(() => !!document.querySelector('#map-region svg'));
      const s = await st(), m = JSON.parse(s.map); assert.notEqual(m.seed, seed); assert.match(m.seed, /^the-silence-between-leaves-[0-9a-z]+$/); assert.equal(s.state, 'unapproved', 'other ground is another drawing: it needs approving again');
      assert.notEqual(await page.evaluate(() => document.querySelector('#map-region svg').outerHTML), drawn.region, 'and the region is drawn anew');
      await page.evaluate(() => { bp.moduleMap.places[1].kind = 'town'; __bpdTest.rerender(); });
      assert.match(await page.evaluate(() => document.getElementById('map-draw-why').textContent), /The map has problems\. Fix them before it is laid out\./, 'a map with a problem is not drawn, and says so');
    });

    test('the player on arrival: only what the author marked shows; the whole map is one click back', async () => {
      await open(true); await click('[data-mop="view"][data-id="arrival"]'); await page.waitForFunction(() => !!document.querySelector('#map-sheet svg'));
      let a = await page.evaluate(() => ({ region: document.querySelector('#map-region svg').textContent, sheet: document.querySelector('#map-sheet svg').textContent, cap: document.getElementById('map-sheet-cap').textContent }));
      assert.equal(a.cap, 'The Boundary Clearing, on arrival'); assert.ok(a.region.indexOf('The Boundary Clearing') >= 0 && a.region.indexOf('The Ironwood Heart') < 0, 'the region shows the starting place alone');
      assert.ok(a.sheet.indexOf('to The Ironwood Heart') < 0 && a.sheet.indexOf('Mossy stones') < 0, 'nothing is marked, so nothing of the map shows');
      const west = await page.evaluate(() => bp.moduleMap.ways.find(w => w.bearing === 'W').id), stones = await page.evaluate(() => bp.moduleMap.things.find(t => t.name === 'Mossy stones').id);
      await setSel('[data-mset="way|' + west + '|known"]', 'arrival'); await setSel('[data-mset="thing|' + stones + '|known"]', 'common'); await page.waitForFunction(() => !!document.querySelector('#map-sheet svg'));
      a = await page.evaluate(() => document.querySelector('#map-sheet svg').textContent);
      assert.ok(a.indexOf('to The Ironwood Heart') >= 0 && a.indexOf('Mossy stones') >= 0 && a.indexOf('to The Twilight Marsh') < 0, 'a way seen on arrival and a thing commonly known show; the rest stay hidden');
      assert.ok((await page.evaluate(() => document.querySelector('#map-region svg').textContent)).indexOf('The Ironwood Heart') < 0, 'a way the player can see does not put the place it leads to on the region: a place is drawn when visited');
      await page.screenshot({ path: path.join(shots, 'maps-tab-arrival.png') });
      await click('[data-mop="view"][data-id="gm"]'); await page.waitForFunction(() => !!document.querySelector('#map-sheet svg'));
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
