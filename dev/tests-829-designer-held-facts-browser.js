// dev/tests-829-designer-held-facts-browser.js — THE DESIGNER'S HELD FACTS (#829, owner 2026-12-05: "On the arc that opens
// it"). Under each arc the author may write a fact the story keeps back until that arc is the current one, and what a look
// finds until then. The rows live on the arc (heldFacts: [{fact, shows}]), so they travel with it; the page says that the
// second text is what the player reads.
// The real page in headless Chrome through dev/cdp-browser.js.
//   node dev/tests-829-designer-held-facts-browser.js [--only "<test name>"]
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium } = require('./cdp-browser.js');
const root = path.resolve(__dirname, '..'), shots = process.env.HELD_SCREENSHOTS || path.join(root, 'testRuns/designer-held-facts-829');
fs.mkdirSync(shots, { recursive: true });
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const FACT = 'Both letters are forged by one hand, in the goblin mine.', SHOWS = 'A sealed accusation in ash-grey wax, written in a hurried hand.';
const BP = { format: 'tnd-blueprint-v1', name: 'Fen', premise: 'A marsh patrol.', acts: [
  { title: 'One', goal: 'Cross the fen.', turningPoint: 'The ford.', arcs: [{ title: 'The Ford', objective: 'Find the ford.' }, { title: 'The Cell', objective: 'Search it.' }] },
  { title: 'Two', goal: 'Return.', turningPoint: 'Home.', arcs: [{ title: 'A Story Reframed', objective: 'Hear the king.' }, { title: 'Two Letters', objective: 'Compare them.', heldFacts: [{ fact: FACT, shows: SHOWS }] }] }], npcs: [], creatures: [], locations: [] };
const tests = []; function test(name, fn) { tests.push([name, fn]); }

(async () => {
  const browser = await chromium.launch({ headless: true }); let count = 0, failed = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, serviceWorkers: 'block' });
    await ctx.route('**/*', async route => {
      const u = new URL(route.request().url()); if (u.hostname !== 'held.test') return route.abort();
      const file = path.resolve(root, '.' + decodeURIComponent(u.pathname)); if (!file.startsWith(root + path.sep)) return route.abort();
      try { return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }); }
      catch (e) { return route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing' }); }
    });
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://held.test/blueprint-designer.html'); await page.waitForFunction(() => window.__bpdTest);
    const fresh = () => page.evaluate(a => { __bpdTest.load(JSON.parse(a)); bp.acts.forEach(function (x) { delete x._c; x.arcs.forEach(function (r) { delete r._c; }); }); /* a loaded card is folded: open them */ __bpdTest.tab('story'); render(); }, JSON.stringify(BP));
    // What the author sees under an arc: the rows with their labels and values, the note, the buttons.
    const held = (i, j) => page.evaluate(a => {
      var box = document.querySelector("[data-held='" + a[0] + "-" + a[1] + "']"); if (!box) return null;
      var arcCard = box.closest('.card.arc'), dna = arcCard && arcCard.querySelector("textarea[data-k='dnaHint']");
      return { inArc: !!arcCard, belowRun: !!dna && box.getBoundingClientRect().top >= dna.getBoundingClientRect().bottom - 1, head: box.querySelector('.held-h').textContent, add: (box.querySelector("button[data-op='addheld']") || {}).textContent || null,
        rows: [].map.call(box.querySelectorAll('.held-row'), function (row) { return { labels: [].map.call(row.querySelectorAll('.fld label'), function (l) { return l.textContent; }), values: [].map.call(row.querySelectorAll('textarea'), function (t) { return t.value; }), note: (row.querySelector('[data-held-note]') || {}).textContent || null, remove: (row.querySelector("button[data-op='delheld']") || {}).textContent || null }; }) };
    }, [i, j]);
    const click = sel => page.evaluate(s => { var b = document.querySelector(s); if (!b) throw new Error('no button: ' + s); b.click(); }, sel);
    const field = (i, j, r, k) => page.locator("textarea[data-sec='arc'][data-i='" + i + "'][data-j='" + j + "'][data-k='heldFacts." + r + "." + k + "']");
    const arc = (i, j) => page.evaluate(a => JSON.parse(JSON.stringify(__bpdTest.out().acts[a[0]].arcs[a[1]])), [i, j]);

    test('an arc that holds nothing shows the heading and the button to hold a fact, and its file has no held-facts field', async () => {
      await fresh();
      const h = await held(0, 0);
      assert.ok(h && h.inArc && h.belowRun, 'the held facts sit inside their arc, under its run-instructions: ' + JSON.stringify(h));
      assert.equal(h.head, 'Held until this arc opens (optional)'); assert.equal(h.add, '+ Hold a fact until this arc opens'); assert.deepEqual(h.rows, []);
      assert.ok(!('heldFacts' in await arc(0, 0)), 'an arc that holds nothing gained a field in the file');
    });

    test('a blueprint that holds a fact shows it in its two fields, with the note that the player reads the second', async () => {
      await fresh();
      const h = await held(1, 1);
      assert.equal(h.rows.length, 1);
      assert.deepEqual(h.rows[0].labels, ['Held fact 1: what opens with this arc', 'Until then, a look finds']);
      assert.deepEqual(h.rows[0].values, [FACT, SHOWS]);
      assert.equal(h.rows[0].note, 'The player reads this almost word for word. Write what is true of the thing, and deny nothing this arc will later show.');
      assert.equal(h.rows[0].remove, 'Remove held fact 1');
      await page.evaluate(() => document.querySelector("[data-held='1-1']").scrollIntoView({ block: 'center' })); await new Promise(r => setTimeout(r, 150));
      await page.screenshot({ path: path.join(shots, 'held-fact.png') });
    });

    test('holding a fact: the button adds a row, typing writes the two texts onto the arc, and the blueprint still saves', async () => {
      await fresh();
      await click("button[data-op='addheld'][data-i='0'][data-j='1']");
      assert.equal((await held(0, 1)).rows.length, 1, 'the button adds one row');
      await field(0, 1, 0, 'fact').fill('The cell was never used.'); await field(0, 1, 0, 'shows').fill('A barred cell, swept clean.');
      const a = await arc(0, 1);
      assert.deepEqual(a.heldFacts, [{ fact: 'The cell was never used.', shows: 'A barred cell, swept clean.' }]);
      assert.deepEqual(Object.keys(a).filter(k => /heldFacts\./.test(k)), [], 'the texts were written as stray keys on the arc');
      assert.deepEqual((await arc(1, 1)).heldFacts, [{ fact: FACT, shows: SHOWS }], 'another arc\'s held fact was touched');
      assert.ok(!(await page.evaluate(() => designerValidate())), 'the blueprint is refused: ' + await page.evaluate(() => designerValidate()));
      assert.equal(await page.evaluate(() => __bpdTest.fieldGet('arc', 0, 1, 'heldFacts.0.shows')), 'A barred cell, swept clean.', 'the page reads the text back through its one field boundary');
    });

    test('a row left empty is refused at Save with its arc named, never saved as a fact', async () => {
      await fresh();
      await click("button[data-op='addheld'][data-i='0'][data-j='0']");
      await field(0, 0, 0, 'shows').fill('A quiet ford.');
      assert.equal(await page.evaluate(() => designerValidate()), 'Act 1, arc 1 ("The Ford"): held fact 1 has no fact written. Write what opens with this arc, or remove the row.');
    });

    test('a row with nothing written is no complaint: the button that adds it never blocks a fix or a proposal', async () => {
      await fresh();
      await click("button[data-op='addheld'][data-i='0'][data-j='0']");
      assert.deepEqual((await arc(0, 0)).heldFacts, [{ fact: '', shows: '' }], 'the row is on the arc');
      assert.ok(!(await page.evaluate(() => designerValidate())), 'Save: ' + await page.evaluate(() => designerValidate()));
      assert.ok(!(await page.evaluate(() => validateBlueprintDraft(bp))), 'a fix or a proposal is checked against the draft: ' + await page.evaluate(() => validateBlueprintDraft(bp)));
    });

    test('a review fix that rewrites an arc keeps the held facts the author wrote, whatever the model returned', async () => {
      await fresh();
      const acts = await page.evaluate(() => {
        applyPatches(bp, [
          { section: 'arcs', act: 'Two', name: 'Two Letters', item: { title: 'Two Letters', objective: 'Set them side by side.' } },
          { section: 'arcs', act: 'One', name: 'The Ford', item: { title: 'The Ford', objective: 'Wade it.', heldFacts: [{ fact: 'The model wrote this.', shows: 'x' }] } },
          { section: 'arcs', act: 'One', name: 'The Mill', item: { title: 'The Mill', objective: 'Search it.', heldFacts: [{ fact: 'Invented.', shows: 'x' }] } }], {});
        return JSON.parse(JSON.stringify(bp.acts));
      });
      assert.deepEqual([acts[1].arcs[1].objective, acts[1].arcs[1].heldFacts], ['Set them side by side.', [{ fact: FACT, shows: SHOWS }]], 'the fix reworded the arc and the held fact went with the old one');
      assert.ok(!('heldFacts' in acts[0].arcs[0]), 'the model held a fact on an arc the author held none on');
      assert.deepEqual([acts[0].arcs[2].title, 'heldFacts' in acts[0].arcs[2]], ['The Mill', false], 'a new arc arrives holding a fact the author never wrote');
      const changed = await page.evaluate(() => { applyPatches(bp, [{ section: 'arcs', act: 'Two', name: 'Two Letters', item: { title: 'Two Letters', objective: 'o', heldFacts: [{ fact: 'Reworded by the model.', shows: 'y' }] } }], {}); return JSON.parse(JSON.stringify(bp.acts[1].arcs[1].heldFacts)); });
      assert.deepEqual(changed, [{ fact: FACT, shows: SHOWS }], 'a fix reworded the held fact itself');
    });

    test('the review and its fixer are told the field is the author\'s, and the author is told the GM knows a held fact from the first turn', async () => {
      await fresh();
      const t = await page.evaluate(() => ({ contract: ENGINE_CONTRACT, hint: document.querySelector("[data-held='0-0'] small").textContent }));
      assert.ok(/heldFacts/.test(t.contract) && /Raise no finding/.test(t.contract), 'the reviewer is told "never invent fields" and is not told of this one');
      assert.ok(/from the first turn/.test(t.hint) && /secret/.test(t.hint), 'the author is not told where a truth the GM must not know belongs: ' + t.hint);
    });

    test('removing a held fact takes that row alone, and the last one leaves no field', async () => {
      await fresh();
      await click("button[data-op='addheld'][data-i='1'][data-j='1']");
      await field(1, 1, 1, 'fact').fill('The seal die is in the workshop.');
      assert.equal((await held(1, 1)).rows.length, 2);
      await click("button[data-op='delheld'][data-i='1'][data-j='1'][data-r='0']");
      assert.deepEqual((await arc(1, 1)).heldFacts, [{ fact: 'The seal die is in the workshop.', shows: '' }], 'the wrong row went');
      assert.deepEqual((await held(1, 1)).rows.map(r => r.labels[0]), ['Held fact 1: what opens with this arc'], 'the rows are numbered as they stand');
      await click("button[data-op='delheld'][data-i='1'][data-j='1'][data-r='0']");
      assert.ok(!('heldFacts' in await arc(1, 1)), 'an emptied list stayed in the file');
      assert.deepEqual((await held(1, 1)).rows, []);
    });

    test('a held fact travels with its arc when the arc is moved', async () => {
      await fresh();
      await click("button[data-op='uparc'][data-i='1'][data-j='1']");
      assert.deepEqual([(await arc(1, 0)).title, (await arc(1, 0)).heldFacts], ['Two Letters', [{ fact: FACT, shows: SHOWS }]]);
      assert.ok(!('heldFacts' in await arc(1, 1)), 'the fact stayed behind on the arc that took its place');
      assert.deepEqual((await held(1, 0)).rows[0].values, [FACT, SHOWS], 'the page shows it under the moved arc');
    });

    for (const [name, fn] of tests) {
      if (only && name !== only) continue;
      const seen = errors.length;
      try { await fn(); assert.deepEqual(errors.slice(seen), [], 'no page error'); count++; console.log('PASS #829 designer held facts ' + name); }
      catch (e) { failed++; console.error('FAIL #829 designer held facts ' + name + ': ' + e.message); }
    }
  } finally { await browser.close(); }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})().catch(e => { console.error('FAIL #829 designer held facts: ' + e.stack); process.exit(1); });
