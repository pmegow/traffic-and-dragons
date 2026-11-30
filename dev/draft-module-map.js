// dev/draft-module-map.js — THE LIVE CHECK of the map draft (#806): send the request the Designer's "Draft the map" sends
// to a real model, through the game's own model path, and read the reply with the same reader. One request.
//   PowerShell:  $env:GEMINI_API_KEY="..."; node dev/draft-module-map.js <blueprint> [model] [--out <dir>]
// The key stays in the shell; it is never written to disk. With --out the reply and the map it reads to are saved, and
// the map is drawn (region and sheets) so the draft can be looked at. Exit 0 = the draft was accepted.
'use strict';
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const args = process.argv.slice(2), outAt = args.indexOf('--out'), out = outAt >= 0 ? args[outAt + 1] : null;
const rest = args.filter((a, i) => i !== outAt && i !== outAt + 1 || outAt < 0), file = rest[0], model = rest[1] || null, key = process.env.GEMINI_API_KEY || '';
if (!file) { console.error('usage: node dev/draft-module-map.js <blueprint> [model] [--out <dir>]'); process.exit(2); }
if (!key) { console.error('GEMINI_API_KEY is not set in this shell. PowerShell: $env:GEMINI_API_KEY="..."'); process.exit(2); }
if (/[^\x21-\x7e]/.test(key)) { console.error('GEMINI_API_KEY holds a character that cannot go in an HTTP header: a pasted placeholder?'); process.exit(2); }
const log = console.log; console.log = function () {}; console.warn = function () {};
require('./load-engine.js').loadEngine('game.js'); console.log = log;
const M = require('../module-map.js'), D = require('../module-map-draft.js');
activeProvider = 'gemini'; providerKeys.gemini = key; if (model) providerModels.gemini = model;
const used = providerModels.gemini || PROVIDERS.gemini.defaultModel, bp = JSON.parse(fs.readFileSync(file, 'utf8'));
let request; try { request = D.request(bp); } catch (e) { console.error('NO REQUEST: ' + e.message); process.exit(1); }
log('model ' + used + '; ' + bp.locations.length + ' locations; request ' + request.length + ' characters');
(async function () {
  const t0 = Date.now(); let reply;
  try { reply = await callGM(request, 'You extract facts from a text and reply with one JSON object.', D.MAX_TOKENS, null, { noHistory: true, kind: 'map-draft', noRetry: true }); }
  catch (e) { console.error('THE REQUEST FAILED: ' + (e && e.message || e)); process.exit(1); }
  const text = typeof reply === 'string' ? reply : (reply && (reply.text || reply.content)) || JSON.stringify(reply);
  log('reply ' + text.length + ' characters in ' + Math.round((Date.now() - t0) / 100) / 10 + ' s');
  const slug = used.replace(/[^a-z0-9.\-]+/gi, '_');
  if (out) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, slug + '.reply.json'), text); }
  const r = D.read(bp, text, { seed: (bp.name || 'map').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-live' });
  if (!r.ok) { log('REFUSED'); r.problems.forEach(p => log('  PROBLEM ' + p.text)); process.exit(1); }
  log('ACCEPTED ' + JSON.stringify(r.check.stats) + ' ' + JSON.stringify(r.counts));
  r.notes.forEach(n => log('  note ' + n)); r.check.warnings.forEach(w => log('  warning ' + w.text));
  if (out) {
    const mapFile = path.join(out, slug + '.map.json'); fs.writeFileSync(mapFile, JSON.stringify(r.map, null, 1) + '\n');
    log('saved the reply and the map to ' + out + '; drawing it');
    const draw = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'draw-module-map.js'), file, path.join(out, slug), '--map', mapFile], { cwd: root, encoding: 'utf8' });
    log((draw.stdout || '') + (draw.stderr || ''));
  }
  process.exit(0);
})();
