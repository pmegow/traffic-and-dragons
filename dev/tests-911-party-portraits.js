// dev/tests-911-party-portraits.js — #911 (owner 2026-12-30: "Research each engine we've made available, see how many
// reference images we can provide, adjust the prompts to include character portraits where available").
// Since #208 (2026-09-01) a party scene carried the party's portraits on Nano Banana 2 alone; every other engine
// painted the party from words. Each engine's edit endpoint was read off fal's API pages on 2026-12-30. An engine that
// takes several reference images now gets the party's portraits, up to the number its page states, with the numbered
// legend that says whose face each one is; whoever is past the number is painted from the written description and
// said so. An engine with no such endpoint in the table still paints a party from words, and the status says so
// without naming another engine.
//   node dev/tests-911-party-portraits.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path'), engine = require('./load-engine.js'); engine.loadEngine('game.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
let count = 0, failed = 0;
function test(name, fn) {
  if (only && name !== only) return;
  try { fn(); count++; console.log('PASS #911 ' + name); } catch (e) { failed++; console.error('FAIL #911 ' + name + ': ' + e.message); }
}
const model = id => RENDER_MODELS.filter(m => m.id === id)[0];
const HERO = { name: 'Ammut', portrait: 'data:img/player' };
const mate = n => ({ name: n, portrait: 'data:img/' + n });
const PARTY4 = ['Frizwick', 'Daeris', 'Morwen', 'Tallow'].map(mate);

// What fal's page states for each edit endpoint (read 2026-12-30): the endpoint and the most reference images it
// takes. null = the page states no number (the party is at most five).
const READ = {
  'fal-ai/nano-banana-2': ['fal-ai/nano-banana-2/edit', 14],
  'google/nano-banana-3': ['google/nano-banana-3/edit', null],
  'openai/gpt-image-2': ['openai/gpt-image-2/edit', 16],
  'xai/grok-imagine-image': ['xai/grok-imagine-image/edit', 3],
  'bytedance/seedream/v5/pro/text-to-image': ['bytedance/seedream/v5/pro/edit', 10]
};

test('every engine whose edit takes several images composes the party from portraits, up to the number its page states', () => {
  for (const id of Object.keys(READ)) {
    const m = model(id), want = READ[id]; assert.ok(m && m.img2img, id + ' has an edit entry');
    assert.equal(m.img2img.endpoint, want[0]); assert.equal(m.img2img.multiSeed, true, id + ' takes several'); assert.equal(m.img2img.partyRefs, true, id + ' composes a party');
    assert.equal(m.img2img.maxSeeds == null ? null : m.img2img.maxSeeds, want[1], id + ' is capped where its page says');
    const sc = collectRenderSeeds(m, HERO, PARTY4), cap = want[1] == null ? 5 : Math.min(5, want[1]);
    assert.ok(!sc.textOnly, id + ' is not text-only'); assert.equal(sc.urls.length, cap); assert.equal(sc.urls[0], 'data:img/player', 'the player first');
    assert.deepEqual(sc.names, ['Ammut', 'Frizwick', 'Daeris', 'Morwen', 'Tallow'].slice(0, cap)); assert.deepEqual(sc.omitted, ['Frizwick', 'Daeris', 'Morwen', 'Tallow'].slice(cap - 1));
    const body = m.img2img.body('scene', sc.urls); assert.deepEqual(body.image_urls, sc.urls, id + ' sends exactly what the legend names');
  }
  for (const m of RENDER_MODELS) if (m.img2img && m.img2img.multiSeed) assert.equal(m.img2img.partyRefs, true, m.id + ': an engine that takes several images and does not compose a party is a row left behind');
});

test('a party scene on such an engine is framed as a scene, not as the portraits it was given', () => {
  for (const id of Object.keys(READ)) {
    const b = model(id).img2img.body('scene', ['data:a', 'data:b']);
    assert.ok(b.aspect_ratio === '4:3' || b.image_size === 'landscape_4_3', id + ' states the landscape frame: ' + JSON.stringify(b));
  }
});

test('the member past the number, or without a portrait, is painted from the description and the legend says so', () => {
  const grok = collectRenderSeeds(model('xai/grok-imagine-image'), HERO, PARTY4);
  assert.deepEqual(grok.names, ['Ammut', 'Frizwick', 'Daeris']); assert.deepEqual(grok.omitted, ['Morwen', 'Tallow']);
  const legend = buildSeedLegend(grok.names, grok.omitted);
  assert.match(legend, /Reference image 1 is Ammut; Reference image 2 is Frizwick; Reference image 3 is Daeris/);
  assert.match(legend, /Morwen, Tallow has no reference image/); assert.match(legend, /EXACTLY 5 people/);
  const bare = collectRenderSeeds(model('openai/gpt-image-2'), HERO, [mate('Frizwick'), { name: 'Daeris' }]);
  assert.deepEqual(bare.names, ['Ammut', 'Frizwick']); assert.deepEqual(bare.omitted, ['Daeris'], 'no portrait, so by description');
  assert.match(renderStatusText(model('xai/grok-imagine-image'), grok, true, true), /party scene on Grok Imagine \(3 portraits seeded — Morwen, Tallow by description\)/);
});

test('an engine with no such endpoint paints a party from words, and the status names no other engine', () => {
  const left = RENDER_MODELS.filter(m => !(m.img2img && m.img2img.partyRefs));
  for (const m of left) {
    const sc = collectRenderSeeds(m, HERO, PARTY4); assert.equal(sc.textOnly, true, m.id); assert.deepEqual(sc.urls, []);
    const said = renderStatusText(m, sc, false, false);
    assert.equal(said, 'Generating party scene on ' + m.label + ' (text-only — ' + m.label + ' takes no party portraits)…');
  }
  assert.equal(fs.readFileSync(path.resolve(__dirname, '..', 'helpers.js'), 'utf8').indexOf('only Nano Banana 2 composes'), -1, 'the old sentence is gone');
});

test('a scene with no companions is seeded as before on every engine', () => {
  for (const m of RENDER_MODELS) {
    const sc = collectRenderSeeds(m, HERO, []); assert.ok(!sc.textOnly, m.id); assert.deepEqual(sc.urls, ['data:img/player']); assert.deepEqual(sc.omitted, []);
  }
});

console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
process.exit(failed || (only && !count) ? 1 : 0);
