// dev/tests-823-designer-map-labels-browser.js — EVERY FIELD OF THE MAP'S FACTS WEARS ITS NAME (#823, owner 2026-12-03, a
// screenshot of a thing's pane in the Designer's Maps tab with four unnamed boxes underlined: "We need labels for these
// inputs"). A field's name used to be a tooltip and a screen reader's label only, so the page showed a row of boxes and
// the author could not tell the direction from the neighbour, nor find "direction from here" at all.
// The real page in headless Chrome through dev/cdp-browser.js.
//   node dev/tests-823-designer-map-labels-browser.js [--only "<test name>"]
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium } = require('./cdp-browser.js');
const root = path.resolve(__dirname, '..'), shots = process.env.LABEL_SCREENSHOTS || path.join(root, 'testRuns/designer-map-labels-823');
fs.mkdirSync(shots, { recursive: true });
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const SILENCE = JSON.parse(read('samples/the_silence_between_leaves.blueprint')), KEY = JSON.parse(read('dev/fixture-806-silence-map.json'));
const MINE = KEY.places.find(p => p.name === 'The Down Below'), ROAD = KEY.places.find(p => p.name === 'The Old Mine Road');
const DOOR = KEY.things.find(t => t.place === MINE.id && t.entrance === true);
const tests = []; function test(name, fn) { tests.push([name, fn]); }

(async () => {
  assert.ok(MINE && ROAD && DOOR, 'the fixture has the mine, the road and a way into the mine');
  const browser = await chromium.launch({ headless: true }); let count = 0, failed = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, serviceWorkers: 'block' });
    await ctx.route('**/*', async route => {
      const u = new URL(route.request().url()); if (u.hostname !== 'labels.test') return route.abort();
      const file = path.resolve(root, '.' + decodeURIComponent(u.pathname)); if (!file.startsWith(root + path.sep)) return route.abort();
      try { return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }); }
      catch (e) { return route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing' }); }
    });
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://labels.test/blueprint-designer.html'); await page.waitForFunction(() => window.__bpdTest);
    const open = async ids => {
      await page.evaluate(({ bp }) => { __bpdTest.load(bp); __bpdTest.tab('maps'); }, { bp: Object.assign({}, JSON.parse(JSON.stringify(SILENCE)), { moduleMap: JSON.parse(JSON.stringify(KEY)) }) });
      for (const id of ids) await page.evaluate(id => { var tri = document.querySelector('.map-tri[data-id="' + id + '"]'); if (tri.getAttribute('aria-expanded') !== 'true') tri.click(); }, id);
    };
    // every field of the facts that takes a value in words: its own name, the label drawn for it, and where both sit
    const fields = () => page.evaluate(() => [].map.call(document.querySelectorAll('.map-table select[data-mset], .map-table input.map-name'), f => {
      var l = f.previousElementSibling, lr = l ? l.getBoundingClientRect() : null, fr = f.getBoundingClientRect(), row = f.closest('.map-row').getBoundingClientRect();
      return { set: f.getAttribute('data-mset'), name: f.getAttribute('aria-label'), label: l && l.className === 'map-fl' ? l.textContent : null, shown: !!lr && lr.height > 0 && lr.width > 0 && getComputedStyle(l).visibility === 'visible',
        above: !!lr && lr.bottom <= fr.top + 0.5, left: !!lr && Math.abs(lr.left - fr.left) < 1, inRow: fr.right <= row.right + 0.5 && fr.left >= row.left - 0.5, labelInRow: !!lr && lr.right <= row.right + 0.5, tall: fr.height };
    }));
    const of = (list, set) => list.find(f => f.set === set);

    test('every field of the facts wears its name above it', async () => {
      await open([MINE.id, ROAD.id]); const list = await fields();
      assert.ok(list.length >= 20, 'the two places show their fields: ' + list.length);
      list.forEach(f => {
        assert.ok(f.name, f.set + ' has a name'); assert.equal(f.label, f.name, f.set + ' shows its name');
        assert.ok(f.shown, f.set + ': the name is drawn'); assert.ok(f.above && f.left, f.set + ': the name sits above its field, at its left edge');
        assert.ok(f.tall > 20 && f.tall < 50, f.set + ': the field is one line tall, not ' + f.tall);
      });
      await page.evaluate(id => document.querySelector('.map-thing[data-thing="' + id + '"]').scrollIntoView({ block: 'center' }), DOOR.id);
      await page.screenshot({ path: path.join(shots, 'labels-wide.png') });
    });

    test('a thing of a mine, a way and a place each name what the owner could not tell apart', async () => {
      await open([MINE.id, ROAD.id]); const list = await fields(), way = KEY.ways.find(w => w.from === ROAD.id || w.to === ROAD.id);
      assert.equal(of(list, 'thing|' + DOOR.id + '|name').label, 'name');
      assert.equal(of(list, 'thing|' + DOOR.id + '|bearing').label, 'direction within the place');
      assert.equal(of(list, 'thing|' + DOOR.id + '|near').label, 'beside');
      assert.equal(of(list, 'thing|' + DOOR.id + '|known').label, 'what the player knows');
      assert.equal(of(list, 'thing|' + DOOR.id + '|leads').label, 'opens onto');
      assert.equal(of(list, 'way|' + way.id + '|' + (way.from === ROAD.id ? 'bearing' : 'bearingBack')).label, 'direction from here');
      assert.equal(of(list, 'way|' + way.id + '|known').label, 'what the player knows');
      assert.equal(of(list, 'place|' + ROAD.id + '|kind').label, 'what it is');
      assert.equal(of(list, 'place|' + ROAD.id + '|ground').label, 'ground');
      assert.equal(of(list, 'place|' + ROAD.id + '|inside').label, 'lies inside');
    });

    test('a name is not read twice by a screen reader, and a labelled field still writes the map', async () => {
      await open([ROAD.id]); const way = KEY.ways.find(w => w.from === ROAD.id && w.to === MINE.id) || KEY.ways.find(w => w.to === ROAD.id && w.from === MINE.id), out = way.from === ROAD.id;
      assert.equal(await page.evaluate(() => [].every.call(document.querySelectorAll('.map-table .map-fl'), l => l.getAttribute('aria-hidden') === 'true')), true, 'the drawn name is hidden from the reader; the field keeps its own');
      await page.evaluate(set => { var s = document.querySelector('select[data-mset="' + set + '"]'); s.value = 'E'; s.dispatchEvent(new Event('change', { bubbles: true })); }, 'way|' + way.id + '|' + (out ? 'bearing' : 'bearingBack'));
      assert.equal(await page.evaluate(id => bp.moduleMap.ways.find(w => w.id === id).bearing, way.id), out ? 'E' : 'W', 'the direction chosen under its name is the way\'s');
    });

    test('on a narrow page no field or name runs out of its row', async () => {
      await page.setViewportSize({ width: 420, height: 900 });
      try {
        await open([MINE.id, ROAD.id]); await page.evaluate(() => { var b = document.querySelector('[data-mop="pane"][data-id="facts"]'); if (b) b.click(); });
        const list = await fields(); assert.ok(list.length >= 20);
        list.forEach(f => { assert.ok(f.inRow, f.set + ': the field stays in its row'); assert.ok(f.labelInRow, f.set + ': its name stays in its row'); assert.ok(f.above, f.set + ': the name is still above'); });
        await page.screenshot({ path: path.join(shots, 'labels-narrow.png') });
      } finally { await page.setViewportSize({ width: 1400, height: 1000 }); }
    });

    for (const [name, fn] of tests) {
      if (only && name !== only) continue; count++;
      try { await fn(); assert.deepEqual(errors.splice(0), [], 'no page error'); console.log('ok   ' + name); }
      catch (e) { failed++; console.log('FAIL #823 map labels ' + name + '\n     ' + String(e && e.message || e).split('\n').join('\n     ')); }
    }
  } finally { await browser.close(); }
  if (only && !count) { console.log('matched 0 tests'); process.exit(1); }
  console.log(failed ? failed + ' of ' + count + ' failed' : 'all ' + count + ' passed'); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
