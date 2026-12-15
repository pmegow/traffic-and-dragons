// dev/tests-874-designer-guidance.js — HOW THE GAME READS A BLUEPRINT, SAID ONCE (#874, owner 2026-12-15: "update them.
// Also add a 'Tips'"). designer-guidance.js holds the author's tips (the AI assistant's Tips panel) and the one rule the
// Review, the fix writer and the AI assistant are sent about where a hidden truth lives. Before this the three prompts
// told the model never to put a hidden truth in the premise and that a later act's goal is visible early; both are
// false since #874.
//   node dev/tests-874-designer-guidance.js
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const G = require('../designer-guidance.js'), A = require('../designer-assistant.js');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
let count = 0, failures = 0;
function test(name, fn) { return Promise.resolve().then(fn).then(() => { count++; console.log('PASS #874 guidance ' + name); }, e => { failures++; console.error('FAIL #874 guidance ' + name + ': ' + e.message); }); }
(async () => {
  await test('the tips: each is a title and a short text in plain words, none twice', () => {
    assert.ok(Array.isArray(G.tips) && G.tips.length >= 10 && G.tips.length <= 16, 'a readable number of tips: ' + G.tips.length);
    const seen = {};
    G.tips.forEach(t => {
      assert.deepEqual(Object.keys(t).sort(), ['text', 'title']);
      assert.ok(typeof t.title === 'string' && t.title.length >= 8 && t.title.length <= 60, t.title);
      assert.ok(typeof t.text === 'string' && t.text.length >= 60 && t.text.length <= 360, t.title + ': ' + t.text.length);
      assert.ok(!seen[t.title], 'twice: ' + t.title); seen[t.title] = 1;
      const all = t.title + ' ' + t.text;
      assert.ok(!/#\d|\bR[1-9]\b|revealAct|heldFacts|availableActs|dnaHint|\bregistry\b|\bprompt\b/.test(all), 'a code or a field name an author never sees: ' + t.title);
      assert.ok(!/[—]| - /.test(all), 'no dash asides: ' + t.title);
      assert.match(t.text, /[.”]$/);
    });
  });
  await test('the tips say what the author must know of secrets, the premise and what a campaign keeps', () => {
    const all = G.tips.map(t => t.title + ' ' + t.text).join('\n');
    [/after the words “GM truth:”/, /“Goblin King Grist kidnapped Prince Auden\.”/, /opens with “He” or “They”/, /semicolon/, /what did not happen/,
      /every act’s title (is|are) read from the first turn|every act’s title are read/, /held back until the story reaches that act/, /that character’s Secret/, /names a later act/,
      /“Find the ford” can be completed; “The Ford” cannot/, /only what the hero would see/, /an entry of its own/, /new campaigns only/, /Apply changes/].forEach(re => assert.match(all, re));
    assert.equal(G.tips[0].title, 'What the GM reads, and when', 'the order of reading comes first: the rest follows from it');
  });
  await test('the panel\'s markup: a heading and a paragraph for each tip, nothing unescaped', () => {
    const h = G.tipsHtml();
    assert.equal(h.split('<h3>').length - 1, G.tips.length); assert.equal(h.split('<p>').length - 1, G.tips.length);
    assert.ok(h.indexOf('<h3>What the GM reads, and when</h3><p>') === 0);
    assert.equal(G.tipsHtml([{ title: '<b>&', text: 'a "quote" <i>' }]), '<h3>&lt;b&gt;&amp;</h3><p>a &quot;quote&quot; &lt;i&gt;</p>');
    assert.equal(G.tipsHtml([]), '');
  });
  await test('the rule the models are sent: the premise is the home of what the GM must know, a timed truth is the character\'s secret, and no act plan stands in the premise', () => {
    const s = G.secrets;
    assert.ok(typeof s === 'string' && s.length > 600 && s.length < 1800, 'one paragraph: ' + s.length);
    [/The premise is sent to the GM whole from the first turn/, /after the mark "GM truth:"/, /names its subject and states one thing/, /"Goblin King Grist kidnapped Prince Auden\."/, /never a denial/,
      /Never raise a finding against a "GM truth:" statement for standing in the premise/, /never names a later act by number or as a heading/, /propose moving such text into that act's own fields/,
      /ONLY in an NPC's singular secret field with revealAct \(an integer, 1-based act number\)/, /discovery conditions/, /Never duplicate such a gated truth in notes, the premise, other NPC notes or an act title/,
      /Every act's title is sent from the first turn/, /A later act's goal, turning point, reward and arcs are withheld until that act opens/].forEach(re => assert.match(s, re));
    assert.ok(!/visible early/.test(s)); assert.ok(!/\n/.test(s), 'one line: it is spliced into a sentence of rules');
  });
  await test('the Review, the fix writer and the assistant all carry that one rule, and the two stale sentences are gone', async () => {
    const page = read('blueprint-designer.html');
    assert.equal(page.split('"+DesignerGuidance.secrets+"').length - 1, 2, 'ENGINE_CONTRACT (the Review and the generator) and the fix writer');
    const has = (re, what) => assert.ok(re.test(page), what);/* never assert.match on the page: a failure would print all of it */
    has(/var ENGINE_CONTRACT=[\s\S]{0,4000}NPC notes hold immediately available guidance and early-act behavior\. "\+DesignerGuidance\.secrets\+" For legacy files/, 'the Review and the generator');
    has(/are supported even if absent from a legacy input\. "\+DesignerGuidance\.secrets\+" Notes hold immediately available guidance and behavior\./, 'the fix writer');
    ['those are visible early', 'Gated truths and discovery conditions go ONLY in secret', 'A gated hidden truth belongs ONLY in the supported singular secret field'].forEach(old => assert.equal(page.indexOf(old), -1, old));
    assert.ok(page.indexOf('<script src="designer-guidance.js"></script>') > 0 && page.indexOf('<script src="designer-guidance.js"></script>') < page.indexOf('<script src="designer-assistant.js"></script>'), 'loaded before the files that read it');
    has(/\{key:"story",label:"Story \(premise, acts & arcs\)",focus:"the premise, the acts and their arcs: [^\n]*a premise that names a later act or carries an act-by-act plan, an act title that gives a secret away, and \\"GM truth:\\" statements [^\n]*"\},\n/, 'the Review\'s story pass reads the premise too');
    assert.ok(/guidance:DesignerGuidance\.secrets/.test(read('designer-assistant-ui.js')), 'the page hands the assistant the rule');
    const bp = { name: 'Fen', premise: 'p', acts: [], npcs: [], creatures: [], locations: [], rules: [] }, seen = [];
    const host = over => Object.assign({ key: () => 'k', caps: { field: 900, environment: 200, premise: 3000, rule: 600 }, repair: x => x, current: () => bp,
      ask: async (msg, sys) => { seen.push(sys); return JSON.stringify({ reply: 'ok', patches: [] }); } }, over);
    await A.request(bp, 'Any ideas?', host({ guidance: G.secrets })); await A.request(bp, 'Any ideas?', host({}));
    assert.ok(seen[0].indexOf(' ' + G.secrets) > 0, 'the assistant is sent the rule its host hands it');
    assert.equal(seen[1].indexOf('GM truth'), -1, 'and nothing of it from a host that hands none'); assert.equal(seen[0].replace(' ' + G.secrets, ''), seen[1], 'the rest of its instructions are untouched');
  });
  await test('wiring: the suite is in the gate', () => { assert.ok(read('dev/run-standalone-suites.js').indexOf('"dev/tests-874-designer-guidance.js"') > 0); });
  console.log('#874 guidance: ' + count + ' passed, ' + failures + ' failed'); process.exitCode = failures ? 1 : 0;
})();
