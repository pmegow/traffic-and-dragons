// dev/show-module-map-block.js — #806 step 4, TO LOOK: what the GM is told of a module's map, place by place.
// Begins a campaign of a blueprint with its approved map (no model, nothing saved), walks the party through every
// declared place the map draws, and prints the GM's lines there: first on arrival, then after everything listed was
// revealed. Ends with the standing rule and a correction note.
//   node dev/show-module-map-block.js [blueprint] [--map <map json>]
// Defaults: samples/the_silence_between_leaves.blueprint with dev/fixture-806-silence-map.json.
'use strict';
const fs = require('fs'), path = require('path');
const log = console.log; console.log = function () {}; console.warn = function () {}; console.info = function () {};
const engine = require('./load-engine.js'); engine.loadEngine('game.js'); console.log = log;
const ROOT = path.join(__dirname, '..'), args = process.argv.slice(2), mi = args.indexOf('--map');
const mapFile = mi >= 0 ? args[mi + 1] : null, bpFile = args.filter((a, i) => a !== '--map' && (mi < 0 || i !== mi + 1))[0] || path.join(ROOT, 'samples/the_silence_between_leaves.blueprint');
const bp0 = JSON.parse(fs.readFileSync(bpFile, 'utf8'));
if (mapFile) bp0.moduleMap = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
else if (!bp0.moduleMap) bp0.moduleMap = JSON.parse(fs.readFileSync(path.join(ROOT, 'dev/fixture-806-silence-map.json'), 'utf8'));
global.showToast = function () {}; global.saveAll = function () {}; global.atlasDoorPaint = function () {}; global.callGM = function () { throw new Error('a model was called'); };
engine.makeTestWorld(); MODULE_MAP_IN_PLAY = true;
const bp = normalizeBlueprint(bp0), admitted = moduleMapAdmit(bp);
if (!admitted.ok) { console.error('The map is not used: ' + admitted.reason); process.exit(1); }
applyBlueprint(bp); moduleMapFileInside(admitted.store); startNodeStamp(); atlasCreate('show-806', { knowledge: true }); atlasFollow(); moduleMapInstall(admitted); MODULE_MAP_IN_PLAY = false;
const map = worldState.atlas.module.map, byId = {}; map.places.forEach(p => { byId[p.id] = p; });
function go(tags) { worldState.turn = (worldState.turn || 0) + 1; applyMuts(tags); atlasFollow(); atlasRegionSettle(); }
function lines() { const L = moduleMapGmLines(); return L ? L.block : '(no lines)\n'; }
let n = 0;
// walk the places of the world in the map's order, each with the places inside it
const world = map.places.filter(p => p.inside === undefined || p.inside === null);
for (const w of world) {
  go('[LOCATION:' + w.name + ']');
  for (const p of [w].concat(map.places.filter(x => x.inside === w.id))) {
    if (p !== w) go('[SUBLOCATION:' + p.name + ']');
    const before = lines(); log('==== ' + p.name + ' (on arrival, ' + before.length + ' characters) ====\n' + before);
    const V = moduleMapGmView(), tags = V.place ? V.ways.concat(V.things).filter(e => e.handle && !e.on).map(e => '[MAP_REVEAL:' + e.handle + '|' + e.name + '|unknown|observed]') : [];
    if (tags.length) { atlasKnowledgeCommitResult(tags.join(' '), null, { commit: 'show-' + (++n) }); const after = lines(); log('---- ' + p.name + ' (after ' + tags.length + ' reveals by handle, ' + after.length + ' characters) ----\n' + after); }
    if (p !== w) go('[SUBLOCATION_LEAVE]');
  }
}
log('==== THE STANDING RULE (' + MODULE_MAP_RULE.length + ' characters), in place of "a generated layout never overrules the story" ====\n' + MODULE_MAP_RULE);
worldState.mapSlipPing = { turn: worldState.turn, slips: [{ label: 'the public court', wrote: 'N', map: 'NW' }] };
log('==== A CORRECTION NOTE ====\n' + buildMapSlipNote());
