// dev/draw-module-map.js — LOOK at a module's map (#806): lay out a blueprint's map with module-map-layout.js and write
// the region and every sheet as PNG files. The layout is the one the Designer and the game call; this tool only draws.
//   node dev/draw-module-map.js <blueprint> <outDir> [--map <stored map json>] [--only region|<place name>]
// Without --map the blueprint's own moduleMap is used. Prints what was set, what was skipped and why.
'use strict';
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const args = process.argv.slice(2), flag = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const file = args[0], out = args[1], only = flag('--only');
if (!file || !out) { console.error('usage: node dev/draw-module-map.js <blueprint> <outDir> [--map <json>] [--only region|<place name>]'); process.exit(2); }
const log = console.log; console.log = function () {}; console.warn = function () {};
require('./load-engine.js').loadEngine('game.js');
console.log = log;
const M = require('../module-map.js'), L = require('../module-map-layout.js');
const bp = JSON.parse(fs.readFileSync(file, 'utf8')); if (flag('--map')) bp.moduleMap = JSON.parse(fs.readFileSync(flag('--map'), 'utf8'));
const plan = L.plan(bp);
if (!plan.ok) { console.error('NOT LAID OUT: ' + plan.why); (plan.problems || []).forEach(p => console.error('  PROBLEM ' + p.text)); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
const name = id => bp.moduleMap.places.find(p => p.id === id).name, slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
log('state ' + M.state(bp).state + '; start "' + name(plan.start) + '"; set ' + plan.region.order.length + ' place(s), unset ' + plan.region.unset.length);
plan.region.order.forEach(id => { const s = plan.region.spots[id]; log('  region  ' + name(id) + ' at ' + JSON.stringify(s.at) + (s.from ? ' from ' + name(s.from) + (s.bearing ? ' ' + s.bearing + (s.bearingKept ? '' : ' (NOT KEPT)') : ' (beside)') : '') + (s.ground ? ' on ' + s.ground + (s.groundFound ? '' : ' (NOT FOUND)') : '')); });
const jobs = [];
if (!only || only === 'region') jobs.push({ file: 'region', doc: () => L.draw(plan, 'region') });
Object.keys(plan.sheets).forEach(id => {
  const s = plan.sheets[id];
  if (s.skipped) { log('  skipped ' + name(id) + ': ' + s.skipped); return; }
  log('  sheet   ' + name(id) + ': ' + s.generator + ' on ' + s.ground + ' [' + s.groundFrom + ']; exits ' + s.exits.map(e => e.to + (e.bearing ? ' ' + e.bearing : ' ?')).join(', ') + '; things ' + s.features.map(f => f.name + ' ' + f.bearing).join(', '));
  if (!only || only === name(id)) jobs.push({ file: 'sheet-' + slug(name(id)), id: id, doc: () => L.draw(plan, id) });
});
plan.notes.forEach(n => log('  note ' + n));
const T = TnDMaps, svgs = [];
jobs.forEach(j => {
  let doc; try { doc = j.doc(); } catch (e) { log('  REFUSED ' + j.file + ': ' + e.message); return; }
  const lost = L.listed(doc); if (lost.length) log('  listed on ' + j.file + ' (no room): ' + lost.join(', '));
  const scene = T.scene.build(doc, 'ink', {}), width = doc.generator.name === 'region' ? 1600 : 800;
  svgs.push({ file: j.file, svg: T.renderSVG(scene, { width: width }), width: width, height: Math.round(width * scene.height / scene.width) });
});
(async function () {
  const B = require('./cdp-browser.js'), chrome = B.locateChrome();
  if (!chrome.path) { log('PNG SKIPPED: ' + chrome.why); return; }
  const browser = await B.chromium.launch({ executablePath: chrome.path, headless: true });
  try {
    for (const s of svgs) {
      const context = await browser.newContext({ viewport: { width: s.width, height: s.height } }), page = await context.newPage();
      await page.route('**/*', async route => {
        const u = new URL(route.request().url());
        if (u.pathname === '/map.svg') return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: s.svg });
        if (u.pathname === '/') return route.fulfill({ status: 200, contentType: 'text/html', body: "<!doctype html><html style='overflow:hidden'><body style='margin:0;overflow:hidden'><img src='/map.svg' width='" + s.width + "' height='" + s.height + "' style='display:block'></body></html>" });
        return route.abort();
      });
      await page.setViewportSize({ width: s.width, height: s.height });
      await page.goto('http://maps.test/'); await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(out, s.file + '.png') });
      if (typeof page.close === 'function') await page.close();
    }
    log('wrote ' + svgs.length + ' PNG(s) to ' + out);
  } finally { await browser.close(); }
})().catch(e => { log('PNG FAILED: ' + (e && e.stack || e)); process.exit(1); });
