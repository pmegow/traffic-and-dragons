// dev/draw-module-map-reveal.js — LOOK at HOW A DECLARED THING IS REVEALED (#806, the game side, step 3): a scripted
// campaign of a module with a map, run through the game's own functions (Begin, the turn's map commit, the author's
// marks), drawn after each reveal. It checks as it goes that each revealed thing stands where the whole map has it and
// that nothing drawn before has moved. It calls no model and saves nothing; the switch is turned on in this process only.
//   node dev/draw-module-map-reveal.js <blueprint> <outDir> [--map <stored map json>]
// The script is written for The Silence Between Leaves (samples/) with dev/fixture-806-silence-map.json; a name the
// map does not have is skipped and said. Writes a numbered series of PNG files and prints what each one shows.
'use strict';
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), flag = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const file = args[0], out = args[1];
if (!file || !out) { console.error('usage: node dev/draw-module-map-reveal.js <blueprint> <outDir> [--map <json>]'); process.exit(2); }
const log = console.log; console.log = function () {}; console.warn = function () {}; console.info = function () {};
const engine = require('./load-engine.js'); engine.loadEngine('game.js'); console.log = log;
const T = TnDMaps, said = [];
global.showToast = function (m) { said.push(String(m)); }; global.callGM = function () { throw new Error('a model was called'); };
global.saveAll = function () {}; global.atlasDoorPaint = function () {};
let bp = JSON.parse(fs.readFileSync(file, 'utf8')); if (flag('--map')) bp.moduleMap = JSON.parse(fs.readFileSync(flag('--map'), 'utf8'));
if (!bp.moduleMap) { console.error('this blueprint has no map'); process.exit(1); }
// the author's marks: a thing and a way seen on arrival, a thing commonly known
const m = bp.moduleMap, placeId = n => (m.places.find(p => p.name === n) || {}).id, thing = n => m.things.find(t => t.name === n);
function markThing(n, known) { const t = thing(n); if (!t) return log('  (no thing named "' + n + '": not marked)'); t.known = known; t.src = { by: 'author' }; }
function markWay(a, b, known) { const w = m.ways.find(x => (x.from === placeId(a) && x.to === placeId(b)) || (x.to === placeId(a) && x.from === placeId(b))); if (!w) return log('  (no way ' + a + ' to ' + b + ': not marked)'); w.known = known; w.src = { by: 'author' }; }
markThing('Mossy stones', 'arrival'); markWay('The Boundary Clearing', 'The Twilight Marsh', 'arrival'); markThing('public court', 'common');
delete m.approved; const problems = ModuleMap.check(bp).problems; if (problems.length) { console.error('the marked map has problems: ' + problems.map(p => p.text).join(' / ')); process.exit(1); }
m.approved = ModuleMap.stamp(bp);
// BEGIN, as startGame runs it
engine.makeTestWorld(); MODULE_MAP_IN_PLAY = true; bp = normalizeBlueprint(bp);
const admitted = moduleMapAdmit(bp); applyBlueprint(bp); if (admitted && admitted.ok) moduleMapFileInside(admitted.store);
startNodeStamp(); atlasCreate('look-806', { knowledge: true }); atlasFollow(); moduleMapInstall(admitted); MODULE_MAP_IN_PLAY = false;
if (!admitted.ok) { console.error('the map was not admitted: ' + admitted.reason); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
const A = () => worldState.atlas, here = () => A().at, regionId = () => atlasRegionId(A()), plan = moduleMapPlan();
const id = n => { const t = worldState.atlas.module.map.things.find(x => x.name === n) || worldState.atlas.module.map.places.find(x => x.name === n); return t ? t.id : null; };
const shots = [], seen = {}; let n = 0, commits = 0, moved = 0, misplaced = 0;
function console_() { const lines = said.splice(0); lines.forEach(l => log('      Console: ' + l)); }
function shot(label, zone) {
  const doc = atlasPublicDoc(zone), rev = atlasPublicReveal(zone), scene = T.scene.build(doc, 'ink', rev ? { reveal: rev } : {}), w = doc.generator.name === 'region' ? 1400 : 760, f = String(++n).padStart(2, '0') + '-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.png';
  shots.push({ file: f, svg: T.renderSVG(scene, { width: w }), width: w, height: Math.round(w * scene.height / scene.width) }); log('  ' + f + '  ' + label);
  // nothing drawn moves: every named thing on this sheet stands where it stood in the last picture of the sheet
  const now = {}; (doc.features || []).concat(doc.portals || []).concat(doc.places || []).forEach(t => { if (t.name) now[t.id] = [t.x, t.y]; });
  const was = seen[zone] || {}; Object.keys(was).forEach(k => { if (now[k] && (now[k][0] !== was[k][0] || now[k][1] !== was[k][1])) { moved++; log('      MOVED: ' + k + ' from ' + was[k] + ' to ' + now[k]); } });
  seen[zone] = Object.assign({}, was, now); return doc;
}
function both(label) { shot(label + ', the sheet', here()); shot(label + ', the region', regionId()); }
// where the map has it: a declared thing on the player's sheet against the whole sheet the author approved
function where(placeName, thingName) {
  const pid = placeId(placeName), tid = id(thingName), full = ModuleMapLayout.draw(plan, pid), doc = atlasPublicDoc(here());
  const a = (full.features || []).concat(full.portals || []).find(x => x.id === tid), b = (doc.features || []).concat(doc.portals || []).find(x => x.id === tid);
  if (!a || !b) { log('      ' + thingName + ': ' + (b ? 'drawn' : 'NOT DRAWN') + (a ? '' : ' (the whole sheet has no point for it)')); if (!b) misplaced++; return; }
  const ok = a.x === b.x && a.y === b.y; if (!ok) misplaced++;
  log('      ' + thingName + ' is drawn as "' + b.name + '" ' + (ok ? 'where the map has it' : 'NOT where the map has it: ' + [b.x, b.y] + ' against ' + [a.x, a.y]));
}
function gm(tags, what) { const r = atlasKnowledgeCommitResult(tags, null, { commit: 'look-' + (++commits) }); log('    the GM: ' + what + '   ' + tags + (r.refusal ? '   REFUSED: ' + r.refusal.reason : '')); console_(); }
function go(tags) { worldState.turn = (worldState.turn || 0) + 1; applyMuts(tags); atlasFollow(); atlasRegionSettle(); log('    the party: ' + tags); const p = moduleMapMarksSettle(); if (p.length) log('    the author\'s marks filed here: ' + p.map(x => x.label + ' (' + x.mode + ', ' + x.bearing + ')').join(', ')); console_(); }
const H = n => id(n) || 'm0';

log('a scripted campaign of "' + bp.name + '", ' + said.splice(0).join(' '));
log('TURN 1, The Boundary Clearing');
both('turn 1, before the marks are filed');
{ const p = moduleMapMarksSettle(); log('    the author\'s marks filed here: ' + p.map(x => x.label + ' (' + x.mode + ', ' + x.bearing + ')').join(', ')); console_(); }
both('the marks are filed: the stones and the way to the marsh'); where('The Boundary Clearing', 'Mossy stones');
gm('[MAP_REVEAL:new|a leaning signpost|NE|observed]', 'a thing of the story\'s own'); shot('the story adds a signpost, the sheet', here());
gm('[MAP_REVEAL:new|The Down Below|unknown|reported]', 'an old miner speaks of a place far off'); both('a place spoken of: The Down Below');
log('THE IRONWOOD HEART');
go('[LOCATION:The Ironwood Heart]'); both('arrival at the Heart: the court is commonly known'); where('The Ironwood Heart', 'public court');
gm('[MAP_REVEAL:' + H('living halls') + '|a great hollow tree|S|observed]', 'reveals the living halls by their handle, under the name the party learns, and states a direction of its own');
shot('the halls revealed as a great hollow tree, the sheet', here()); where('The Ironwood Heart', 'living halls');
gm('[MAP_REVEAL:new|Suspended Walks|unknown|observed]', 'names the suspended walks outright'); shot('the walks named outright, the sheet', here()); where('The Ironwood Heart', 'suspended walks');
gm('[MAP_REVEAL:' + H('living halls') + '|the Living Halls|unknown|observed]', 'the party learns the tree\'s true name'); shot('the hollow tree is the Living Halls, the sheet', here()); where('The Ironwood Heart', 'living halls');
gm('[MAP_REVEAL:' + H('cart entrance') + '|a tunnel mouth|N|observed]', 'uses the handle of a thing of another place');
log('THE DOWN BELOW');
go('[LOCATION:The Boundary Clearing]'); go('[LOCATION:The Old Mine Road]'); go('[LOCATION:The Down Below]'); both('arrival in the mine: nothing shown');
gm('[MAP_REVEAL:' + H('cart entrance') + '|the cart entrance|unknown|observed]', 'the way the party came in'); gm('[MAP_REVEAL:' + H('central haulage chamber') + '|a wide chamber|unknown|observed]', 'the first chamber');
shot('the way in and the first chamber, the sheet', here());
gm('[MAP_REVEAL:new|Grist\'s hall|unknown|reported]', 'a prisoner speaks of Grist\'s hall'); shot('a chamber spoken of, the sheet', here());
shot('the journey so far, the region', regionId());
log(misplaced || moved ? 'CHECK FAILED: ' + misplaced + ' thing(s) not where the map has them, ' + moved + ' moved' : 'every revealed thing stands where the map has it, and nothing drawn moved');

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
  process.exit(misplaced || moved ? 1 : 0);
})().catch(e => { log('PNG FAILED: ' + (e && e.stack || e)); process.exit(1); });
