// dev/tests-910-implied-frame.js — #910 (owner 2026-12-30: "Go with implied frame for now").
// With 18+ on the story tells an intimate scene in full, and every engine the game may use refuses to paint it: fal's
// terms bar a sexually explicit picture, and no setting changes that. So the painter's writer is told to compose the
// IMPLIED FRAME for such a scene: the moment beside the act, every body covered, and no sexual word in the prompt it
// writes. With 18+ off the request is what it was, to the byte.
//   node dev/tests-910-implied-frame.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path'), engine = require('./load-engine.js'); engine.loadEngine('game.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
let count = 0, failed = 0;
function test(name, fn) {
  if (only && name !== only) return;
  try { fn(); count++; console.log('PASS #910 ' + name); } catch (e) { failed++; console.error('FAIL #910 ' + name + ': ' + e.message); }
}
const HERO = { name: 'Kaelon', gender: 'M', age: 'thirties', ancestry: 'Human', cls: 'Warrior', appear: 'broad, dark-haired', inventory: [] };
const PARTY = [{ name: 'Daeris', charSheet: { gender: 'F', age: 30, ancestry: 'Human', cls: 'Cleric', appear: 'grey-eyed', inventory: [] } }];
const W = { location: 'The Gilded Stag', region: 'Varisia', weather: 'rain' }, PAST = { scene: 'They fall into the bed together.', timeText: 'Day 3, night', weatherInProse: false };
const SHAPES = [[[], undefined, undefined], [PARTY, undefined, undefined], [[], PAST, undefined], [PARTY, PAST, ['Tallow, a lamplighter']]];

test('with 18+ off the request is what it was, to the byte', () => {
  for (const s of SHAPES) {
    const base = buildSceneRenderRequest(HERO, s[0], W, s[1], s[2]);
    assert.equal(buildSceneRenderRequest(HERO, s[0], W, s[1], s[2], false), base);
    assert.equal(buildSceneRenderRequest(HERO, s[0], W, s[1], s[2], undefined), base);
    assert.equal(base.indexOf('IMPLIED FRAME'), -1, 'no word of the implied frame');
  }
  assert.equal(renderImpliedFrame(false), ''); assert.equal(renderImpliedFrame(undefined), '');
});

test('with 18+ on the writer is told the implied frame, on every path, once', () => {
  for (const s of SHAPES) {
    const base = buildSceneRenderRequest(HERO, s[0], W, s[1], s[2]), on = buildSceneRenderRequest(HERO, s[0], W, s[1], s[2], true);
    assert.equal(on.split(RENDER_IMPLIED_FRAME).length, 2, 'the clause, once');
    assert.equal(on.replace(RENDER_IMPLIED_FRAME, ''), base, 'and nothing else of the request moves');
    assert.ok(on.indexOf(RENDER_IMPLIED_FRAME) > on.indexOf('Depict the current moment faithfully.'), 'after the rule it qualifies');
    assert.ok(on.indexOf(RENDER_IMPLIED_FRAME) < on.indexOf('Style: dark fantasy concept art'), 'before the style and the closing format');
    assert.match(on, /Output ONLY the prompt, no game tags\.$/, 'the request still ends on its format line');
  }
  assert.equal(renderImpliedFrame(true), RENDER_IMPLIED_FRAME);
});

test('the clause says what the picture shows, that every body is covered, and that the prompt carries no sexual word', () => {
  const t = RENDER_IMPLIED_FRAME;
  assert.match(t, /^INTIMATE SCENES ARE PAINTED AS THE IMPLIED FRAME: /);
  assert.match(t, /the moment beside the act/, 'what is painted in its place');
  assert.match(t, /every body is covered from chest to thigh/, 'the cover, stated as a placement the writer can write');
  assert.match(t, /carries no sexual or anatomical word/, 'the prompt itself stays clean: an engine reads the words before it paints');
  assert.match(t, /every figure is an adult/i, 'adults only, said to the writer');
  assert.match(t, /A scene that is not intimate is painted exactly as the rules here say\. $/, 'an ordinary scene is untouched, and the clause ends on a space like its neighbours');
  assert.ok(!/\b(nude|naked|nsfw|explicit)\b/i.test(t), 'the clause does not hand the writer the very words it must keep out: ' + t);
});

test('the render hands the 18+ switch to the request on both paths', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8'), a = src.indexOf('async function doRender('), fn = src.slice(a, a + 6000);
  assert.ok(fn.indexOf('weatherInProse:ctx.weatherInProse},others,adultMode):buildSceneRenderRequest(c,party,w,undefined,others,adultMode);') > 0, 'a past frame and the live one both carry it');
});

console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
process.exit(failed || (only && !count) ? 1 : 0);
