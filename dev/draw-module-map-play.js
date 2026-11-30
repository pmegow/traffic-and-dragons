// dev/draw-module-map-play.js — LOOK at THE PLAYER'S COPY of a module's map (#806, the game side, step 2): what the
// player's map shows on turn 1, as places are visited, as things are shown, beside the whole map the author approved.
// It draws with the same two functions the game calls (ModuleMapLayout.plan, ModuleMapView.sheet / .region), from
// knowledge made up here; it starts no campaign and calls no model.
//   node dev/draw-module-map-play.js <blueprint> <outDir> [--map <stored map json>]
// Writes a numbered series of PNG files and prints what each one shows.
'use strict';
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const args = process.argv.slice(2), flag = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const file = args[0], out = args[1];
if (!file || !out) { console.error('usage: node dev/draw-module-map-play.js <blueprint> <outDir> [--map <json>]'); process.exit(2); }
const log = console.log; console.log = function () {}; console.warn = function () {};
require('./load-engine.js').loadEngine('game.js'); console.log = log;
const L = ModuleMapLayout, V = ModuleMapView, T = TnDMaps;
const bp = JSON.parse(fs.readFileSync(file, 'utf8')); if (flag('--map')) bp.moduleMap = JSON.parse(fs.readFileSync(flag('--map'), 'utf8'));
const plan = L.plan(bp);
if (!plan.ok) { console.error('NOT LAID OUT: ' + plan.why); (plan.problems || []).forEach(p => console.error('  PROBLEM ' + p.text)); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
const map = bp.moduleMap, name = id => map.places.find(p => p.id === id).name, slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const things = id => map.things.filter(t => t.place === id).map(t => t.id), inner = id => map.places.filter(p => p.inside === id).map(p => p.id);
const know = o => Object.assign({ visited: [], shown: [], travelled: [], heard: [], story: {} }, o);
const shots = []; let n = 0;
function shot(label, doc, reveal, width) {
  const scene = T.scene.build(doc, 'ink', reveal ? { reveal: reveal } : {}), w = width || (doc.generator.name === 'region' ? 1400 : 760), f = String(++n).padStart(2, '0') + '-' + slug(label) + '.png';
  shots.push({ file: f, svg: T.renderSVG(scene, { width: w }), width: w, height: Math.round(w * scene.height / scene.width) }); log('  ' + f + '  ' + label);
}
const regionFog = (doc, k) => ({ points: k.visited.map(v => plan.region.spots[v]).filter(Boolean).map(s => s.at), paths: (doc.ways || []).filter(w => w.mode !== 'reported').map(w => w.pts), radius: 70 });
function region(label, k) { const doc = T.generate('region', V.region(bp, plan, k)); shot('region, ' + label, doc, regionFog(doc, k)); }
function sheet(id, label, k) { const s = V.sheet(bp, plan, id, k); if (s.skipped) { log('  (no sheet for ' + name(id) + ': ' + s.skipped + ')'); return; } shot(name(id) + ', ' + label, s.doc, s.reveal); }

const start = V.arrival(bp).visited[0], order = plan.region.order, ways = map.ways;
log('the player\'s copy of "' + (bp.name || file) + '": ' + order.length + ' places set, start "' + name(start) + '"');
log('THE REGION');
shot('region, the whole map the author approved', L.draw(plan, 'region'), null);
region('turn 1', V.arrival(bp));
// a walk through the places in the map's own order, each reached by a declared way from a place already visited
const walk = [start], gone = []; let moved = true;
while (moved) { moved = false; for (const w of ways) { const a = walk.indexOf(w.from) >= 0, b = walk.indexOf(w.to) >= 0; if (a !== b && order.indexOf(a ? w.to : w.from) >= 0) { walk.push(a ? w.to : w.from); gone.push(w.id); moved = true; } } }
if (walk.length > 1) {
  const second = walk[1], far = order.filter(id => walk.indexOf(id) > 1)[0];
  region('after the first journey, to ' + name(second), know({ visited: walk.slice(0, 2), travelled: gone.slice(0, 1) }));
  if (far) region('the party has heard of ' + name(far), know({ visited: walk.slice(0, 2), travelled: gone.slice(0, 1), heard: [far] }));
  region('every place visited', know({ visited: walk, travelled: gone }));
}
log('THE SHEETS');
for (const id of map.places.map(p => p.id)) {
  const S = plan.sheets[id]; if (!S || S.skipped) continue;
  const mine = things(id).concat(inner(id)), waysHere = ways.filter(w => w.from === id || w.to === id).map(w => w.id);
  shot(name(id) + ', the whole sheet the author approved', L.draw(plan, id), null);
  sheet(id, 'on arrival', know({ visited: [id] }));
  if (mine.length > 1) sheet(id, 'the first thing shown', know({ visited: [id], shown: mine.slice(0, 1) }));
  if (S.keyed) {
    const ents = map.things.filter(t => t.place === id && t.entrance).map(t => t.id), joined = map.things.filter(t => t.place === id && !t.entrance && Array.isArray(t.joins) && t.joins.length).map(t => t.id);
    sheet(id, 'the way in and the first chamber shown', know({ visited: [id], shown: ents.slice(0, 1).concat(joined.slice(0, 1)) }));
  }
  sheet(id, 'everything shown', know({ visited: [id].concat(inner(id)), shown: mine.concat(waysHere), travelled: waysHere }));
}
(async function () {
  const B = require('./cdp-browser.js'), chrome = B.locateChrome();
  if (!chrome.path) { log('PNG SKIPPED: ' + chrome.why); return; }
  const browser = await B.chromium.launch({ executablePath: chrome.path, headless: true });
  try {
    for (const s of shots) {
      const context = await browser.newContext({ viewport: { width: s.width, height: s.height } }), page = await context.newPage();
      await page.route('**/*', async route => {
        const u = new URL(route.request().url());
        if (u.pathname === '/map.svg') return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: s.svg });
        if (u.pathname === '/') return route.fulfill({ status: 200, contentType: 'text/html', body: "<!doctype html><html style='overflow:hidden'><body style='margin:0;overflow:hidden'><img src='/map.svg' width='" + s.width + "' height='" + s.height + "' style='display:block'></body></html>" });
        return route.abort();
      });
      await page.setViewportSize({ width: s.width, height: s.height });
      await page.goto('http://maps.test/'); await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(out, s.file) });
      if (typeof page.close === 'function') await page.close();
    }
    log('wrote ' + shots.length + ' PNG(s) to ' + out);
  } finally { await browser.close(); }
})().catch(e => { log('PNG FAILED: ' + (e && e.stack || e)); process.exit(1); });
