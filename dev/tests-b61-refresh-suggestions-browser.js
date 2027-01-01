// dev/tests-b61-refresh-suggestions-browser.js — #914 / B61 in a real headless browser (desktop 1280x800
// light & dark + phone 375x812):
//   - .qa-refresh (↻) renders beside the action chips inside .qa-wrap with zero horizontal overflow
//   - Car Mode's _carActions() reads ONLY button.qa[data-action], never .qa-refresh
//   - Clicking .qa-refresh calls the Player-Eyes-Only generator, swaps the 3 chips, accumulates prior sets
//     for variety across multiple clicks, and disables cleanly after SUGGEST_REFRESH_MAX (3) refreshes
//   - Reload / buildActionButtons renders .qa-refresh on normal scenes and hides it on pendingCheck
// Separate headless context; no owner profile, remote services, or model requests.
//   node dev/tests-b61-refresh-suggestions-browser.js
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert/strict');
const { chromium } = require('./cdp-browser.js');
const root = path.resolve(__dirname, '..');
const shots = process.env.B61_SHOT_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'tnd-b61-refresh-'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf' };

function makeSave() {
  const engine = require('./load-engine.js');
  engine.loadEngine();
  engine.makeTestWorld({ kind: 'adventure' });
  worldState.campId = 'cb61';
  worldState.campName = 'B61 Refresh';
  worldState.turn = 53;
  worldState.world = { location: 'The Long Bloom', sublocation: null, time: 'midday', weather: 'cold mist' };
  worldState.character.hp = worldState.character.maxHp;
  worldState.character.conditions = [];
  worldState.combat = null;
  worldState.questLog = [];
  worldState.transcript = [
    { t: 53, r: 'gm', x: 'At the willow-bough landing, a Stillwaters boatman rests his webbed hand upon the guiding pole beside a pale skiff and an otter.' }
  ];
  memory.campId = 'cb61';
  return JSON.parse(JSON.stringify({ worldState: worldState, memory: memory }));
}

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('PASS #914/B61 browser ' + name); }
  catch (e) { failed++; console.error('FAIL #914/B61 browser ' + name + ' — ' + e.stack); }
}

async function openPage(browser, save, viewport, theme) {
  const ctx = await browser.newContext({ viewport: viewport, serviceWorkers: 'block' });
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname !== 'b61refresh.test') return r.abort();
    const file = path.resolve(root, '.' + decodeURIComponent(u.pathname));
    if (!file.startsWith(root + path.sep)) return r.abort();
    try { return r.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }); }
    catch (e) { return r.fulfill({ status: 404, body: '' }); }
  });
  await ctx.addInitScript(t => {
    localStorage.setItem('tnd_ambient_enabled_v1', '0');
    localStorage.setItem('tnd_theme_v1', t || 'light');
  }, theme || 'light');
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://b61refresh.test/index.html');
  await page.waitForFunction(() => typeof showGame === 'function' && typeof refreshSuggestions === 'function');
  await page.evaluate(s => {
    speakNarration = function () {};
    processPendingCompanionSheets = function () {};
    saveAll = function () {};
    worldState = s.worldState;
    memory = s.memory;
    sessionLog = [];
    migrateWorldState(worldState);
    document.getElementById('api-screen').style.display = 'none';
    showGame();
    syncUI();
    window.__b61Prompts = [];
    window.__b61Sets = [
      ['Step onto the landing and greet the boatman', 'Inspect the reeds for tracks', 'Confer quietly with Sable'],
      ['Offer the boatman dry rations for passage', 'Examine the otter harness closely', 'Study the far side of the channel'],
      ['Wait in silence for the boatman to speak', 'Check the sunken granite flags underfoot', 'Scan the mist for other boats'],
      ['Test the depth of the bog beside the jetty', 'Draw your cloak tight and call out', 'Ask Sable about Fen Court customs']
    ];
    window.__b61Idx = 0;
    callGM = async function (msg, sys, maxTok, model, opts) {
      window.__b61Prompts.push({ msg: msg, model: model, kind: opts && opts.kind });
      var pick = window.__b61Sets[window.__b61Idx++] || window.__b61Sets[window.__b61Sets.length - 1];
      return JSON.stringify({ present: 'Steeg, Sable, boatman, otter, skiff', actions: pick });
    };
  }, save);
  return { ctx: ctx, page: page, errors: errors };
}

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const save = makeSave();
  const views = [
    { name: 'desktop-light', viewport: { width: 1280, height: 800 }, theme: 'light' },
    { name: 'desktop-dark', viewport: { width: 1280, height: 800 }, theme: 'dark' },
    { name: 'phone-375', viewport: { width: 375, height: 812 }, theme: 'light' }
  ];
  for (const view of views) {
    const browser = await chromium.launch({ headless: true });
    try {
      const { page, errors } = await openPage(browser, save, view.viewport, view.theme);
      await test(view.name + ': renders .qa-refresh beside chips, Car Mode ignores it, and clicking cycles 3 fresh sets to cap', async () => {
        await page.evaluate(async () => {
          var nar = addMsg('narrator', '<p>At the willow-bough landing, a Stillwaters boatman in reed-woven mantle looks up from the helm of a pale riverwood skiff as the harnessed otter snorts steam into the freezing air.</p>', { turn: 53 });
          await generateActions(nar);
        });
        const initial = await page.evaluate(() => {
          const pane = document.getElementById('story-narrative');
          const wrap = pane.querySelector('.qa-wrap');
          const qas = Array.from(wrap.querySelectorAll('button.qa')).map(b => b.getAttribute('data-action'));
          const rb = wrap.querySelector('.qa-refresh');
          const rRect = rb ? rb.getBoundingClientRect() : null;
          const pRect = pane.getBoundingClientRect();
          return {
            qas: qas,
            car: _carActions(),
            hasRefresh: !!rb,
            disabled: rb ? rb.disabled : null,
            title: rb ? rb.title : '',
            dataAction: rb ? rb.getAttribute('data-action') : null,
            inPane: rRect ? (rRect.width >= 24 && rRect.height >= 24 && rRect.right <= pRect.right + 2 && rRect.left >= pRect.left - 2) : false,
            overflow: pane.scrollWidth > pane.clientWidth + 2
          };
        });
        assert.equal(initial.qas.length, 3, '3 action chips rendered');
        assert.deepEqual(initial.car, initial.qas, 'Car Mode _carActions reads ONLY the 3 action chips');
        assert.equal(initial.hasRefresh, true, '.qa-refresh rendered');
        assert.equal(initial.disabled, false, '.qa-refresh enabled initially');
        assert.equal(initial.dataAction, null, '.qa-refresh has no data-action');
        assert.match(initial.title, /3 left this turn/);
        assert.equal(initial.inPane, true, '.qa-refresh sits visibly inside story pane');
        assert.equal(initial.overflow, false, 'no horizontal overflow');
        await page.screenshot({ path: path.join(shots, view.name + '-initial.png') });

        // Click refresh 3 times and confirm each set replaces the chips & passes all prior sets
        for (let step = 1; step <= 3; step++) {
          await page.locator('.qa-refresh').click();
          await page.waitForFunction(expected => {
            const qas = Array.from(document.querySelectorAll('.qa-wrap button.qa')).map(b => b.getAttribute('data-action'));
            return qas.length === 3 && qas[0] && qas[0].indexOf(expected) >= 0;
          }, step === 1 ? 'Offer the boatman' : step === 2 ? 'Wait in silence' : 'Test the depth');
        }
        if (view.name === 'desktop-light') {
          await page.screenshot({ path: path.join(shots, 'desktop-light-capped.png') });
        }

        const after3 = await page.evaluate(() => {
          const rb = document.querySelector('.qa-refresh');
          return {
            prompts: window.__b61Prompts.length,
            lastPromptHasSet0: window.__b61Prompts[3].msg.indexOf('Step onto the landing') >= 0,
            lastPromptHasSet1: window.__b61Prompts[3].msg.indexOf('Offer the boatman') >= 0,
            lastPromptHasSet2: window.__b61Prompts[3].msg.indexOf('Wait in silence') >= 0,
            disabled: rb ? rb.disabled : null,
            title: rb ? rb.title : '',
            left: suggestRefreshesLeft(),
            carLen: _carActions().length
          };
        });
        assert.equal(after3.prompts, 4, '1 initial + 3 refresh calls');
        assert.equal(after3.lastPromptHasSet0, true, '3rd refresh avoids set 0');
        assert.equal(after3.lastPromptHasSet1, true, '3rd refresh avoids set 1');
        assert.equal(after3.lastPromptHasSet2, true, '3rd refresh avoids set 2');
        assert.equal(after3.disabled, true, '.qa-refresh disabled at cap');
        assert.match(after3.title, /limit reached/i);
        assert.equal(after3.left, 0);
        assert.equal(after3.carLen, 3, 'Car Mode still sees exactly 3 actions');

        // Pending check hides .qa-refresh on reload paint
        const pendingHidden = await page.evaluate(() => {
          worldState.pendingCheck = { label: 'Perception', mod: 2, dc: 12, turn: 53 };
          const h = buildActionButtons(worldState.lastActions);
          delete worldState.pendingCheck;
          return h.indexOf('qa-refresh') < 0;
        });
        assert.equal(pendingHidden, true, 'pendingCheck hides .qa-refresh');
        assert.deepEqual(errors, [], 'no uncaught page errors: ' + errors.join(' | '));
      });
    } finally {
      await browser.close();
    }
  }
  console.log('#914/B61 browser shots: ' + shots);
  console.log('#914/B61 browser: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();
