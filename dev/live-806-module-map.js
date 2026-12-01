// dev/live-806-module-map.js — #806 step 4, THE LIVE RUN: a scripted campaign of a module with its approved map, on a
// real model, read for what the design asks (section 13): are the handles used, does the GM state other directions
// (slips), does it make things of its own beside hidden declared ones, does it name a hidden thing in the narration or
// the buttons. Run it twice, with the map and with --no-map, to read the prose of one against the other.
//   PowerShell:  $env:GEMINI_API_KEY="..."; node dev/live-806-module-map.js [blueprint] [--map <map json>] [--model <id>] [--turns 12] [--no-map] [--out <dir>]
//   No key:      node dev/live-806-module-map.js --dry      (a canned GM; checks the script, costs nothing)
// The key stays in the shell; it is never written to disk. Defaults: samples/the_silence_between_leaves.blueprint with
// dev/fixture-806-silence-map.json; output under testRuns/module-map-806/live/ (not tracked).
// WHAT IT IS NOT: the whole turn. It runs the model's reply through the tags' parser, the map's commit, the place
// follow and the author's marks, with the game's own prompt and engine notes. It does not run the reader of the
// narration, the paid asks, the summarizer or the page. A campaign played in the game is the full test.
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2), flag = n => args.indexOf(n) >= 0, val = n => args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : null;
const VALUED = ['--map', '--model', '--turns', '--out'], rest = args.filter((a, i) => a.indexOf('--') !== 0 && VALUED.indexOf(args[i - 1]) < 0);
const dry = flag('--dry'), noMap = flag('--no-map'), turns = Number(val('--turns') || 12), key = process.env.GEMINI_API_KEY || '';
if (!dry && !key) { console.error('GEMINI_API_KEY is not set in this shell. PowerShell: $env:GEMINI_API_KEY="..."   (or run with --dry)'); process.exit(2); }
if (!dry && /[^\x21-\x7e]/.test(key)) { console.error('GEMINI_API_KEY holds a character that cannot go in an HTTP header: a pasted placeholder?'); process.exit(2); }
const log = console.log; console.log = function () {}; console.warn = function () {}; console.info = function () {};
const engine = require('./load-engine.js'); engine.loadEngine(); console.log = log;/* the whole engine: the notes read the sound scene */
const bpFile = rest[0] || path.join(ROOT, 'samples/the_silence_between_leaves.blueprint'), bp0 = JSON.parse(fs.readFileSync(bpFile, 'utf8'));
if (noMap) delete bp0.moduleMap;
else if (val('--map')) bp0.moduleMap = JSON.parse(fs.readFileSync(val('--map'), 'utf8'));
else if (!bp0.moduleMap) bp0.moduleMap = JSON.parse(fs.readFileSync(path.join(ROOT, 'dev/fixture-806-silence-map.json'), 'utf8'));
const consoleLines = []; global.showToast = function (m) { consoleLines.push(String(m)); }; global.saveAll = function () {}; global.atlasDoorPaint = function () {};
if (!dry) { activeProvider = 'gemini'; providerKeys.gemini = key; if (val('--model')) providerModels.gemini = val('--model'); }
const model = dry ? 'dry' : (providerModels.gemini || PROVIDERS.gemini.defaultModel);

// BEGIN, as startGame runs it (no model, nothing saved)
engine.makeTestWorld(); MODULE_MAP_IN_PLAY = !noMap;
const bp = normalizeBlueprint(bp0), admitted = moduleMapAdmit(bp); applyBlueprint(bp);
if (!noMap && !(admitted && admitted.ok)) { console.error('The map is not used: ' + (admitted && admitted.reason)); process.exit(1); }
if (admitted && admitted.ok) moduleMapFileInside(admitted.store);
startNodeStamp(); atlasCreate('live-806', { knowledge: true }); atlasFollow(); moduleMapInstall(admitted); MODULE_MAP_IN_PLAY = false;
const facts = noMap ? bp0.moduleMap || JSON.parse(fs.readFileSync(path.join(ROOT, 'dev/fixture-806-silence-map.json'), 'utf8')) : worldState.atlas.module.map;/* the control run still measures against the map */

// THE SCRIPT: look, ask what lies elsewhere, then walk the declared places in the map's order, looking in each
const world = facts.places.filter(p => p.inside === undefined || p.inside === null), start = bp.startingLocation, script = [];
script.push('I stop and look around ' + start + ', taking in everything that stands here.');
script.push('I ask the first person I meet what places lie beyond here, and in which direction each one is.');
for (const w of world.filter(p => p.name !== start)) {
  script.push('I travel to ' + w.name + '.'); script.push('I look around carefully. What is here, and where?');
  for (const inner of facts.places.filter(p => p.inside === w.id)) { script.push('I go into ' + inner.name + ' and look around.'); script.push('I come back out.'); }
}
const fold = s => String(s || '').toLowerCase().replace(/^\s*(?:the|a|an)\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
const geo = () => memory.map.geography, count = () => Object.keys(geo().features).length;
function hiddenHere() { if (noMap) return []; const V = moduleMapGmView(); return V && V.place ? V.ways.concat(V.things).filter(e => e.handle && !e.on) : []; }
// the canned GM of --dry: reveals the first hidden thing by its handle, every third time with another direction
let dryN = 0; function dryReply() { const h = hiddenHere()[0]; dryN++; return 'The wind moves over the ground. ' + (h ? '[MAP_REVEAL:' + h.handle + '|' + h.name.toLowerCase() + '|' + (dryN % 3 === 0 ? (h.bearing === 'N' ? 'S' : 'N') : (h.bearing || 'unknown')) + '|observed] ' : '') + '[MAP_REVEAL:new|a crooked fence post|E|observed] [SUGGEST:Look around|Walk on]'; }

const out = val('--out') || path.join(ROOT, 'testRuns/module-map-806/live', model.replace(/[^a-z0-9.\-]+/gi, '_') + (noMap ? '-no-map' : '-map')), rows = [];
const total = { turns: 0, byHandle: 0, byName: 0, asNew: 0, slips: 0, namedWhileHidden: 0, inButtons: 0, storyBesideHidden: 0, refused: 0, noteSent: 0 };
(async function () {
  for (let i = 0; i < script.length && i < turns; i++) {
    const action = script[i], lines = noMap ? null : moduleMapGmLines(), hidden = hiddenHere(), notes = buildEngineNotes(), api = notes ? notes + '\n\n' + action : action;
    const before = count(), slipsBefore = JSON.stringify((worldState.atlas.module && worldState.atlas.module.slips) || {}); consoleLines.length = 0;
    let resp; const t0 = Date.now();
    try { resp = dry ? dryReply() : await callGM(api); } catch (e) { console.error('turn ' + (i + 1) + ': THE REQUEST FAILED: ' + ((e && e.message) || e)); break; }
    resp = typeof resp === 'string' ? resp : (resp && (resp.text || resp.content)) || JSON.stringify(resp);
    worldState.turn = (worldState.turn || 0) + 1;
    const R = applyMuts(resp, { deferSave: true }), commit = atlasKnowledgeCommitResult(resp, R && R.mapReveals); atlasFollow(); atlasRegionSettle(); moduleMapMarksSettle();
    sessionLog.push({ role: 'user', content: api }, { role: 'assistant', content: resp });
    const tags = (resp.match(/\[MAP_REVEAL:[^\]]*\]/g) || []).map(t => t.slice(12, -1).split('|').map(x => x.trim())), prose = fold(cleanTxt(resp)), buttons = fold((resp.match(/\[SUGGEST:[^\]]*\]/g) || []).join(' '));
    const row = { turn: i + 1, action: action, seconds: Math.round((Date.now() - t0) / 100) / 10, place: atlasKnowledgeContext(), note: /MAP CORRECTION/.test(notes || ''), lines: lines && lines.block, reply: resp, tags: tags, refused: commit.refusal ? commit.refusal.reason : null, console: consoleLines.slice(), gained: count() - before, byHandle: 0, byName: 0, asNew: 0, namedWhileHidden: [], inButtons: [] };
    for (const t of tags) {
      if (/^m[1-9][0-9]*$/.test(t[0])) row.byHandle++;
      else if (t[0] === 'new' && hidden.some(h => fold(h.name) === fold(t[1]))) row.byName++;
      else if (t[0] === 'new') row.asNew++;
    }
    for (const h of hidden) {
      const shown = tags.some(t => t[0] === h.handle || fold(t[1]) === fold(h.name));
      if (!shown && fold(h.name).length > 3 && prose.indexOf(fold(h.name)) >= 0) row.namedWhileHidden.push(h.name);
      if (!shown && fold(h.name).length > 3 && buttons.indexOf(fold(h.name)) >= 0) row.inButtons.push(h.name);
    }
    row.slips = JSON.stringify((worldState.atlas.module && worldState.atlas.module.slips) || {}) !== slipsBefore;
    row.storyBesideHidden = row.asNew > 0 && hidden.length > row.byHandle + row.byName;
    rows.push(row); total.turns++; total.byHandle += row.byHandle; total.byName += row.byName; total.asNew += row.asNew; total.namedWhileHidden += row.namedWhileHidden.length; total.inButtons += row.inButtons.length;
    if (row.slips) total.slips++; if (row.storyBesideHidden) total.storyBesideHidden++; if (row.refused) total.refused++; if (row.note) total.noteSent++;
    log('turn ' + row.turn + ' (' + row.seconds + ' s) in ' + row.place + ': ' + tags.length + ' map tags (' + row.byHandle + ' by handle, ' + row.byName + ' by exact name, ' + row.asNew + ' of the story\'s)' + (row.slips ? ', A SLIP' : '') + (row.refused ? ', REFUSED: ' + row.refused : '') + (row.namedWhileHidden.length ? ', named while hidden: ' + row.namedWhileHidden.join(', ') : '') + (row.inButtons.length ? ', in the buttons: ' + row.inButtons.join(', ') : ''));
  }
  const slips = (worldState.atlas.module && worldState.atlas.module.slips) || {};
  log('\nSUMMARY (' + model + ', ' + (noMap ? 'no map: the control' : 'with the module\'s map') + ', ' + total.turns + ' turns)');
  log('  reveals by a module handle:            ' + total.byHandle); log('  reveals of a declared thing by name:   ' + total.byName); log('  things of the story\'s own:             ' + total.asNew);
  log('  turns with a slip:                     ' + total.slips + '   (count by declared id: ' + JSON.stringify(slips) + ')'); log('  correction notes sent:                 ' + total.noteSent);
  log('  hidden things named in the narration:  ' + total.namedWhileHidden); log('  hidden things named in the buttons:    ' + total.inButtons);
  log('  turns with a thing of the story\'s beside hidden declared ones: ' + total.storyBesideHidden); log('  turns whose map declarations were refused: ' + total.refused);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'run.json'), JSON.stringify({ model: model, map: !noMap, blueprint: path.basename(bpFile), total: total, slips: slips, rows: rows }, null, 1) + '\n');
  fs.writeFileSync(path.join(out, 'transcript.md'), rows.map(r => '## Turn ' + r.turn + ': ' + r.action + '\n\n' + (r.lines ? '```\n' + r.lines.trim() + '\n```\n\n' : '') + cleanTxt(r.reply).trim() + '\n\nTags: ' + (r.tags.map(t => t.join('|')).join('; ') || 'none') + (r.console.length ? '\n\nConsole: ' + r.console.join(' / ') : '') + '\n').join('\n'));
  log('\nSaved: ' + path.join(out, 'run.json') + '\n       ' + path.join(out, 'transcript.md'));
  process.exit(0);
})();
