// dev/tests-826-designer-assistant-map-browser.js — THE AI ASSISTANT CHANGES THE MAP, IN THE REAL PAGE (#826). The owner
// asked the assistant to make The Old Mine Road lead to The Down Below; it rewrote two descriptions and the map did not
// change. Here the assistant's reply carries map operations: the review lists them in words, nothing changes until Apply,
// Apply changes the map and says it must be approved again, and a reply the map's checker refuses changes nothing.
// The real page in headless Chrome through dev/cdp-browser.js; the model call is a stub. No request leaves the machine.
//   node dev/tests-826-designer-assistant-map-browser.js [--only "<test name>"]
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium } = require('./cdp-browser.js');
const root = path.resolve(__dirname, '..'), shots = process.env.ASSISTANT_MAP_SHOTS || path.join(root, 'testRuns/designer-assistant-map-826');
fs.mkdirSync(shots, { recursive: true });
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const SILENCE = JSON.parse(read('samples/the_silence_between_leaves.blueprint')), KEY = JSON.parse(read('dev/fixture-806-silence-map.json'));
const ROAD = 'The Old Mine Road', MINE = 'The Down Below', MARSH = 'The Twilight Marsh';
const tests = []; function test(name, fn) { tests.push([name, fn]); }

(async () => {
  const browser = await chromium.launch({ headless: true }); let count = 0, failed = 0, writes = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 1000 }, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { localStorage.setItem('tnd_server_url_v1', 'http://mapask.test'); localStorage.setItem('tnd_server_tok_v1', 'fixture'); });
    await ctx.route('**/*', async route => {
      const req = route.request(), u = new URL(req.url()); if (u.hostname !== 'mapask.test') return route.abort();
      if (u.pathname === '/api/account') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ isAdmin: false, entitled: true }) });
      if (req.method() !== 'GET') { writes++; return route.abort(); }
      const file = path.resolve(root, '.' + decodeURIComponent(u.pathname)); if (!file.startsWith(root + path.sep)) return route.abort();
      try { return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }); }
      catch (e) { return route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing' }); }
    });
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://mapask.test/blueprint-designer.html'); await page.waitForFunction(() => window.__bpdTest);
    const open = async (withMap) => {
      await page.evaluate(({ bp }) => { var m = document.getElementById('ask-modal'); if (m) document.getElementById('ask-x').click(); __bpdTest.load(bp); __bpdTest.tab('maps'); window.asked = []; },
        { bp: Object.assign({}, JSON.parse(JSON.stringify(SILENCE)), withMap === false ? {} : { moduleMap: JSON.parse(JSON.stringify(KEY)) }) });
    };
    // the model: a stub that keeps what it was sent and answers with the reply given
    const ask = async (question, reply) => {
      await page.evaluate(reply => { window.callGM = async function (msg, sys) { window.asked.push({ msg: msg, sys: sys }); return JSON.stringify(reply); }; }, reply);
      if (!await page.evaluate(() => !!document.getElementById('ask-modal'))) await page.locator('#btn-ask').click();
      await page.locator('#ask-inp').fill(question); await page.locator('#ask-send').click();
      await page.waitForFunction(() => { var s = document.getElementById('ask-status'); return s && /Review|Advice only|^(?!Thinking)/.test(s.textContent) && !document.getElementById('ask-send').disabled; });
      return page.evaluate(() => ({ status: document.getElementById('ask-status').textContent, cls: document.getElementById('ask-status').className, apply: !document.getElementById('ask-apply').hidden,
        labels: [].map.call(document.querySelectorAll('#ask-changes summary'), s => s.textContent), body: document.getElementById('ask-changes').textContent, warns: [].map.call(document.querySelectorAll('#ask-changes .assistant-warn'), w => w.textContent) }));
    };
    const st = () => page.evaluate(({ ROAD, MINE, MARSH }) => { var m = bp.moduleMap, id = n => m.places.find(p => p.name === n).id, w = m.ways.find(x => x.from === id(ROAD) && x.to === id(MINE)), t = m.things.find(x => x.place === id(MINE) && x.name === 'marsh drainage culvert');
      return { bearing: w.bearing, src: w.src, leads: t.leads === id(MARSH), state: ModuleMap.state(bp).state, ok: ModuleMap.check(bp).ok, notes: bp.locations.find(l => l.name === ROAD).notes || '' }; }, { ROAD, MINE, MARSH });
    const OPS = [{ op: 'way', from: ROAD, to: MINE, direction: 'E' }, { op: 'thing', place: MINE, name: 'marsh drainage culvert', opensOnto: MARSH }];

    test('asked to make the road lead to the mine: the review lists the map\'s changes in words, and nothing has changed', async () => {
      await open(); const before = await st(); assert.equal(before.state, 'approved'); assert.equal(before.bearing, undefined);
      const r = await ask('Please adjust the old mine road so that it leads to the down below.', { reply: 'The road now leads east to the mine. Approve the map again.', patches: [], map: OPS });
      assert.match(r.status, /^Review 2 proposed change\(s\), 2 of them to the map\. Your draft has not changed\.$/); assert.equal(r.apply, true);
      assert.deepEqual(r.labels, ['Map: the way from The Old Mine Road to The Down Below (update)', 'Map: marsh drainage culvert in The Down Below (update)']);
      assert.match(r.body, /Direction: none: the layout chooses/); assert.match(r.body, /Direction: E from The Old Mine Road/); assert.match(r.body, /opens onto The Twilight Marsh/);
      assert.deepEqual(await st(), before, 'the draft and its map are as they were');
      const sent = await page.evaluate(() => window.asked[0]);
      assert.ok(sent.sys.indexOf('MAP OPERATIONS') >= 0 && sent.sys.indexOf('"op":"way"') >= 0, 'the assistant was told how the map is changed'); assert.ok(sent.msg.indexOf('"moduleMap"') >= 0, 'and was sent the map');
      await page.locator('#ask-changes summary').nth(0).click(); await page.screenshot({ path: path.join(shots, 'review.png') });
    });

    test('Apply changes the map, says it must be approved again, and the Maps tab shows it drafted and not approved', async () => {
      await open(); await ask('Make the road lead to the mine.', { reply: 'Done on review.', patches: [{ action: 'update', section: 'locations', name: ROAD, item: { notes: 'Leads east to the mine.' } }], map: OPS });
      await page.locator('#ask-apply').click();
      const said = await page.evaluate(() => ({ status: document.getElementById('ask-status').textContent, cls: document.getElementById('ask-status').className }));
      assert.match(said.status, /^Applied to your draft\. The map changed: open the Maps tab, read it, and approve it again\. Save or publish when ready\.$/); assert.equal(said.cls, 'ok');
      const s = await st();
      assert.equal(s.bearing, 'E'); assert.deepEqual(s.src, { by: 'author' }); assert.equal(s.leads, true); assert.equal(s.notes, 'Leads east to the mine.');
      assert.equal(s.ok, true); assert.equal(s.state, 'unapproved', 'the approval no longer covers the map');
      await page.locator('#ask-x').click();
      assert.match(await page.evaluate(() => document.querySelector('#map-pane .map-head').textContent), /not approved/i, 'the Maps tab says so');
      await page.screenshot({ path: path.join(shots, 'applied.png') });
    });

    test('a reply the map\'s checker refuses is said, offers no Apply, and changes nothing', async () => {
      await open(); const before = await st();
      const r = await ask('Make the mossy stones a way in.', { reply: 'Done.', patches: [{ action: 'update', section: 'locations', name: ROAD, item: { notes: 'x' } }], map: [{ op: 'thing', place: 'The Boundary Clearing', name: 'Mossy stones', entrance: true }] });
      assert.match(r.status, /The map would have a problem, so nothing of it changes: /); assert.equal(r.cls, 'err'); assert.equal(r.apply, false); assert.deepEqual(r.labels, []);
      assert.deepEqual(await st(), before);
    });

    test('text changes alone still say nothing of the map, and a blueprint with no map is not offered the operations', async () => {
      await open(); let r = await ask('Add a note to the road.', { reply: 'A note.', patches: [{ action: 'update', section: 'locations', name: ROAD, item: { notes: 'A note.' } }] });
      assert.equal(r.status, 'Review 1 proposed change(s). Your draft has not changed.');
      await page.locator('#ask-apply').click(); assert.equal(await page.evaluate(() => document.getElementById('ask-status').textContent), 'Applied to your draft. Save or publish when ready.');
      await open(false); r = await ask('Make the road lead to the mine on the map.', { reply: 'This blueprint has no map yet. Press Draft the map in the Maps tab.', patches: [], map: [] });
      assert.equal(r.status, 'Advice only. Your draft has not changed.'); assert.equal(r.apply, false);
      const sent = await page.evaluate(() => window.asked[0]);
      assert.ok(sent.sys.indexOf('This blueprint has no map yet') >= 0); assert.equal(sent.sys.indexOf('"op":"way"'), -1);
    });

    for (const [name, fn] of tests) {
      if (only && name !== only) continue; count++;
      try { await fn(); assert.deepEqual(errors.splice(0), [], 'no page error'); assert.equal(writes, 0, 'nothing was saved or sent'); console.log('ok   ' + name); }
      catch (e) { failed++; console.log('FAIL #826 assistant map ' + name + '\n     ' + String(e && e.message || e).split('\n').join('\n     ')); }
    }
  } finally { await browser.close(); }
  if (only && !count) { console.log('matched 0 tests'); process.exit(1); }
  console.log(failed ? failed + ' of ' + count + ' failed' : 'all ' + count + ' passed'); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
