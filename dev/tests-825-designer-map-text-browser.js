// dev/tests-825-designer-map-text-browser.js — THE NAMES ON A DRAWING ARE PART OF THE DRAWING (#825, owner 2026-12-03, a
// screenshot of a place's sheet in the Designer with its title highlighted in blue: "Looks like the text is actual text
// and can be highlighted? Let's make that non-selectable"). The Designer shows the map as SVG, whose names are text
// elements; a drag across the drawing, which also pans it, selected them.
// The real page in headless Chrome through dev/cdp-browser.js.
//   node dev/tests-825-designer-map-text-browser.js [--only "<test name>"]
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium } = require('./cdp-browser.js');
const root = path.resolve(__dirname, '..');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const SILENCE = JSON.parse(read('samples/the_silence_between_leaves.blueprint')), KEY = JSON.parse(read('dev/fixture-806-silence-map.json'));
const ROAD = KEY.places.find(p => p.name === 'The Old Mine Road');
const tests = []; function test(name, fn) { tests.push([name, fn]); }

(async () => {
  const browser = await chromium.launch({ headless: true }); let count = 0, failed = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, serviceWorkers: 'block' });
    await ctx.route('**/*', async route => {
      const u = new URL(route.request().url()); if (u.hostname !== 'maptext.test') return route.abort();
      const file = path.resolve(root, '.' + decodeURIComponent(u.pathname)); if (!file.startsWith(root + path.sep)) return route.abort();
      try { return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }); }
      catch (e) { return route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing' }); }
    });
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://maptext.test/blueprint-designer.html'); await page.waitForFunction(() => window.__bpdTest);
    const open = async section => {
      await page.evaluate(({ bp }) => { __bpdTest.load(bp); __bpdTest.tab('maps'); }, { bp: Object.assign({}, JSON.parse(JSON.stringify(SILENCE)), { moduleMap: JSON.parse(JSON.stringify(KEY)) }) });
      if (section) await page.evaluate(id => document.querySelector('.map-ph[data-id="' + id + '"]').click(), section);
      await page.waitForFunction(() => { var d = document.getElementById('map-draw'); return d && d.querySelector('.map-svg svg text'); });
    };
    // select everything in the drawing the way a drag does, and read back what the selection holds
    const selected = () => page.evaluate(() => { var s = window.getSelection(); s.removeAllRanges(); s.selectAllChildren(document.querySelector('#map-draw .map-svg'));/* the drawing alone: the caption above it and the notes under it are the page's words */
      var names = [].map.call(document.querySelectorAll('#map-draw .map-svg svg text'), t => t.textContent.trim()).filter(Boolean), held = s.toString();
      var out = { names: names.length, held: names.filter(n => held.indexOf(n) >= 0), css: [].map.call(document.querySelectorAll('#map-draw .map-svg svg text'), t => getComputedStyle(t).userSelect).filter(v => v !== 'none').length }; s.removeAllRanges(); return out; });

    test('the region: its names are drawn as text, and selecting the whole drawing holds none of them', async () => {
      await open(null); const s = await selected();
      assert.ok(s.names >= 6, 'the region draws its places\' names: ' + s.names);
      assert.deepEqual(s.held, [], 'no name of the drawing is in the selection'); assert.equal(s.css, 0, 'and no text of it can be selected');
    });

    test('a place\'s sheet: its title and its exits\' names cannot be selected either', async () => {
      await open(ROAD.id); const s = await selected();
      assert.ok(s.names >= 2, 'the sheet draws its title and a way\'s name: ' + s.names);
      assert.deepEqual(s.held, []); assert.equal(s.css, 0);
    });

    test('the facts beside the map can still be selected: only the drawing is closed to it', async () => {
      await open(null);
      const held = await page.evaluate(() => { var s = window.getSelection(); s.removeAllRanges(); s.selectAllChildren(document.getElementById('map-check')); var t = s.toString(); s.removeAllRanges(); return t; });
      assert.ok(held.trim().length > 10, 'the checker\'s words are selected: ' + JSON.stringify(held.slice(0, 60)));
    });

    for (const [name, fn] of tests) {
      if (only && name !== only) continue; count++;
      try { await fn(); assert.deepEqual(errors.splice(0), [], 'no page error'); console.log('ok   ' + name); }
      catch (e) { failed++; console.log('FAIL #825 map text ' + name + '\n     ' + String(e && e.message || e).split('\n').join('\n     ')); }
    }
  } finally { await browser.close(); }
  if (only && !count) { console.log('matched 0 tests'); process.exit(1); }
  console.log(failed ? failed + ' of ' + count + ' failed' : 'all ' + count + ' passed'); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
