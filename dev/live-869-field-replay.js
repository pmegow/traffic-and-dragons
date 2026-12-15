// dev/live-869-field-replay.js — THE 95 SAVED CALLS ON A REAL MODEL (#869 step 7): the same replay the suite runs
// (dev/replay-869-field.js), with the discovery judge asked for real, one request a committed scene (51), and its
// answers scored against the answer key (dev/fixture-869-field-key.json). The suite measures the engine with a judge
// that answers the key; this measures the judge.
//   PowerShell:  $env:GEMINI_API_KEY="..."; node dev/live-869-field-replay.js [--model <id>] [--dry]
// --dry asks nothing (every answer is empty) and proves the loop runs. The key stays in the shell. Nothing is written.
// Exit 0 = every request was answered and read. The score is printed, never asserted: it is for a person to read.
'use strict';
const args = process.argv.slice(2), val = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const model = val('--model'), dry = args.indexOf('--dry') >= 0, apiKey = process.env.GEMINI_API_KEY || '';
if (!dry && !apiKey) { console.error('GEMINI_API_KEY is not set in this shell. PowerShell: $env:GEMINI_API_KEY="..."'); process.exit(2); }
if (!dry && /[^\x21-\x7e]/.test(apiKey)) { console.error('GEMINI_API_KEY holds a character that cannot go in an HTTP header: a pasted placeholder?'); process.exit(2); }
const log = console.log, quiet = function () {}; console.log = quiet; console.warn = quiet; console.info = quiet;
require('./load-engine.js').loadEngine('game.js');
global.showToast = function (m) { log('  SAID ' + m); }; global.addMsg = function () { return { remove: quiet }; }; global.saveAll = quiet; global.saveRules = quiet; global.syncUI = quiet;
if (dry) global.callGM = async function () { return '{"found":[]}'; };
activeProvider = 'gemini'; providerKeys.gemini = apiKey; if (model) providerModels.gemini = model;
const R = require('./replay-869-field.js');
let unanswered = 0; const extra = [];
(async function () {
  log('model ' + (dry ? '(none: --dry)' : providerModels.gemini || PROVIDERS.gemini.defaultModel) + '; 51 scenes, 15 discoveries in the key');
  const out = await R.replay({ judge: async function (scene, ctx) {
    if (!knowledgeJudgeOwed(ctx.ws).length) return [];
    const rows = await knowledgeJudge(ctx.ws, ctx.text, null);
    if (!rows) { unanswered++; log(scene.id + ': NO ANSWER'); return null; }
    rows.forEach(r => {
      const hit = ctx.wanted.filter(d => d.ref === r.ref)[0], f = ctx.ws.knowledge.facts.filter(x => x.ref === r.ref)[0];
      log(scene.id + ': ' + r.ref + ' ' + r.state + (hit ? hit.state === r.state ? '  = the key' : '  (the key says ' + hit.state + ')' : '  NOT IN THE KEY') + ' | ' + f.fact.slice(0, 70) + ' | "' + r.quote.slice(0, 90) + '"');
      if (!hit) extra.push(scene.id + ' ' + r.ref);
    });
    return rows;
  } });
  const wanted = out.rows.filter(r => r.want), got = wanted.filter(r => r.got), same = got.filter(r => r.got === r.want);
  log('\n' + out.asked + ' answers, ' + unanswered + ' unanswered.');
  log('Discoveries of the key recorded: ' + got.length + ' of ' + wanted.length + ' (' + same.length + ' in the key\'s state). With a judge that answers the key the engine records 6: the rest are locked or cut (dev/tests-869-field-replay.js).');
  wanted.filter(r => !r.got).forEach(r => log('  missed ' + r.scene + ' ' + r.fact + (r.reason ? ' — the engine would refuse it: ' + r.reason : ' — the judge did not answer it')));
  log('Rows the key does not hold, for a person to read: ' + (extra.length ? extra.join(', ') : 'none'));
  log('Labels held: ' + (out.labels.filter(l => l.held).map(l => l.scene + ' ' + l.kind + ' "' + l.text + '"').join('; ') || 'none') + '. Scenes refused: ' + (out.refused.join(', ') || 'none') + '.');
  log('Facts with an observer at the end: ' + out.facts.filter(f => f.state).length + ' of ' + out.facts.length + ' (the review found 0).');
  process.exit(unanswered ? 1 : 0);
})().catch(e => { console.error(e.stack); process.exit(1); });
