// dev/tests-806-module-map-draft.js — #806 step 4, the draft: the request a model is sent and the reading of its reply
// into the stored format (module-map-draft.js). The three replies real models gave in the pictures-only test are the
// fixtures (dev/fixture-806-draft-*.json: Claude Sonnet, Claude Haiku, Gemini 3.8 Flash, each one request).
//   node dev/tests-806-module-map-draft.js [--only "<test name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const M = require('../module-map.js'), D = require('../module-map-draft.js');
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const RAW = read('samples/the_silence_between_leaves.blueprint'), REPLY = { sonnet: read('dev/fixture-806-draft-sonnet.json'), haiku: read('dev/fixture-806-draft-haiku.json'), gemini: read('dev/fixture-806-draft-gemini.json') };
const tests = []; function test(name, fn) { tests.push([name, fn]); }
const fresh = () => JSON.parse(RAW), SEED = { seed: 'a-seed' };
// a small draft in the new shape, for the cases the recorded replies do not hold: a keyed mine, by names
const Q = { mine: 'An abandoned common mine under the disputed border', hub: 'A cart entrance, marsh drainage culvert, and forest ventilation stair connect to a central haulage chamber', reach: 'short passages reach the cells, counterfeit workshop, and Grist\'s hall', cells: 'Two neighboring cells beyond the central haulage chamber in the Down Below', shop: 'A chamber beside Grist\'s hall in the Down Below', road: 'A disused northern branch off the border road', ruts: 'Cart ruts, lamp oil, and worked iron lead to the mine' };
function keyed(change) {
  const d = {
    region: { landmass: null, relief: null, moisture: null, quote: null },
    places: [{ name: 'The Old Mine Road', inside: null, kind: 'country', ground: null, form: null, quote: Q.road }, { name: 'The Down Below', inside: null, kind: 'cave', ground: null, form: null, quote: Q.mine },
      { name: 'The Iron Cells', inside: 'The Down Below', kind: 'cave', ground: null, form: null, quote: Q.cells }, { name: 'The Counterfeit Workshop', inside: 'The Down Below', kind: 'cave', ground: null, form: null, quote: Q.shop }],
    ways: [{ from: 'The Old Mine Road', to: 'The Down Below', bearing: null, quote: Q.ruts }],
    things: [{ place: 'The Down Below', name: 'cart entrance', bearing: null, near: null, entrance: true, leads: 'The Old Mine Road', joins: ['central haulage chamber'], quote: Q.hub },
      { place: 'The Down Below', name: 'marsh drainage culvert', bearing: null, near: null, entrance: true, leads: null, joins: ['central haulage chamber'], quote: Q.hub },
      { place: 'The Down Below', name: 'central haulage chamber', bearing: null, near: null, entrance: false, leads: null, joins: ['The Iron Cells', 'The Counterfeit Workshop', 'Grist\'s hall', 'cart entrance'], quote: Q.hub },
      { place: 'The Down Below', name: 'Grist\'s hall', bearing: null, near: 'The Counterfeit Workshop', entrance: false, leads: null, joins: [], quote: Q.reach }]
  };
  if (change) change(d); return JSON.stringify(d);
}
const row = (map, list, name) => map[list].find(r => r.name === name);

test('the request holds the module\'s words, every rule of extraction and the five fixes; it never asks for a mark', () => {
  const bp = fresh(), r = D.request(bp);
  bp.locations.forEach(l => { assert.ok(r.indexOf('- ' + l.name + '\n') >= 0, 'declared: ' + l.name); assert.ok(r.indexOf('## ' + l.name + '\n' + l.description) >= 0, 'its paragraph: ' + l.name); });
  assert.ok(r.indexOf('## Premise\n' + bp.premise) >= 0, 'the premise'); assert.ok(r.indexOf('CAMPAIGN: ' + bp.name) >= 0);
  bp.npcs.forEach(n => assert.ok(r.indexOf(n.name) >= 0, 'a character is named so it is never a thing: ' + n.name));
  const line = r.split('\n').find(l => /These names are CHARACTERS/.test(l)); bp.creatures.forEach(c => assert.ok(line.indexOf(c.name) >= 0, 'a creature too: ' + c.name));
  [M.KINDS, M.GROUNDS, M.FORMS, M.BEARINGS].forEach(list => assert.ok(r.indexOf('"' + list.join('|') + '"') >= 0, 'the format\'s own list: ' + list[0]));
  const fixes = [/"landmass": "[^"]+"\|null/, /Give null for a field the text does not show/, /trees or woods = forest/, /grass, a meadow, a moor or an open clearing = heath/, /near: another thing of the same place, or a declared place/,
    /A way with no stated direction is still wanted: give it with bearing null/, /must not be left with no way/, /name a way in other words than the declared place/, /entrance = true for a way in from outside/, /joins = the things of the same place, or the declared places inside it/];
  fixes.forEach(re => assert.match(r, re));
  assert.match(r, /You extract; you never invent/); assert.match(r, /A fact you cannot quote is not a fact: leave it out/); assert.match(r, /At most 8 per place/); assert.match(r, /at most 200 characters from ONE paragraph/);
  const rules = r.slice(0, r.indexOf('\nDECLARED PLACES\n')); assert.ok(rules.indexOf('5. quote:') > 0, 'the whole of the rules is looked at');
  assert.ok(!/\bknown\b|arrival|commonly|approved|seed/i.test(rules), 'a draft is never asked for a mark, an approval or a seed');
  assert.throws(() => D.request(Object.assign(fresh(), { locations: [] })), /no locations to map/);
  const many = fresh(); many.locations = Array.from({ length: D.MAX_PLACES + 1 }, (_, i) => ({ name: 'Place ' + i, description: 'A place.' }));
  assert.throws(() => D.request(many), new RegExp((D.MAX_PLACES + 1) + ' locations\\. A draft covers ' + D.MAX_PLACES + ' at most'));
  many.locations.pop(); assert.equal(typeof D.request(many), 'string', 'exactly the cap is drafted');
  assert.throws(() => D.request(null), /no blueprint/);
});

test('the three replies real models gave are read whole: accepted, in ids, every row the draft\'s, nothing approved or marked', () => {
  const want = { sonnet: { places: 10, ways: 5, things: 7, drafted: 23, authored: 0, unset: 1 }, haiku: { places: 10, ways: 4, things: 24, drafted: 39, authored: 0, unset: 2 }, gemini: { places: 10, ways: 3, things: 14, drafted: 28, authored: 0, unset: 3 } };
  for (const who of Object.keys(want)) {
    const bp = fresh(), before = JSON.stringify(bp), r = D.read(bp, REPLY[who], SEED);
    assert.equal(r.ok, true, who + ': ' + JSON.stringify(r.problems)); assert.deepEqual(r.check.stats, want[who], who);
    assert.equal(JSON.stringify(bp), before, who + ': reading writes nothing on the blueprint');
    const m = r.map; assert.deepEqual([m.v, m.seed], [1, 'a-seed']); assert.ok(!('approved' in m), 'a draft approves nothing');
    assert.deepEqual(m.places.map(p => p.name), bp.locations.map(l => l.name), who + ': the places in the Locations tab\'s order');
    const rows = m.places.concat(m.ways, m.things); assert.ok(rows.every(x => /^m[1-9]\d*$/.test(x.id) && x.src.by === 'draft' && x.src.quote && !('known' in x)), who + ': ids, the draft\'s quotes, no mark');
    assert.equal(new Set(rows.map(x => x.id)).size, rows.length); assert.equal(m.next, rows.length + 1);
    assert.ok(m.ways.every(w => /^m\d+$/.test(w.from) && /^m\d+$/.test(w.to)) && m.things.every(t => /^m\d+$/.test(t.place)), who + ': names became ids');
    assert.equal(M.state(Object.assign(fresh(), { moduleMap: m })).state, 'unapproved');
    assert.equal(r.counts.added, rows.length + 1, who + ': every row and the region are new');
  }
  const g = D.read(fresh(), REPLY.gemini, SEED);
  assert.deepEqual(g.check.warnings.filter(w => /has no way\./.test(w.text)).map(w => /"([^"]+)"/.exec(w.text)[1]), ['The Willow Mother\'s Bower', 'The Old Mine Road', 'The Down Below'], 'the three places Gemini cut off are now said');
  const hub = g.map.things.find(t => /central haulage chamber/.test(t.name)); assert.ok(g.map.things.filter(t => t.near === hub.id).length >= 3, 'near: a name in the reply, the thing\'s id in the map');
  const hr = D.read(fresh(), REPLY.haiku, SEED).map.region; assert.ok(hr && !('landmass' in hr) && !('relief' in hr) && hr.moisture, 'the two region fields Haiku left empty are left out, and no longer refuse its draft');
  assert.ok(!('region' in D.read(fresh(), keyed(), SEED).map), 'a region that states nothing is not written at all');
});

test('a reply wrapped in a fence is read and said; an empty, cut or shapeless reply is refused in words', () => {
  const wrapped = D.read(fresh(), 'Here is the map:\n```json\n' + REPLY.sonnet + '\n```\nDone.', SEED);
  assert.equal(wrapped.ok, true); assert.match(wrapped.notes.join(' '), /wrapped its JSON in other text/);
  assert.equal(D.read(fresh(), REPLY.sonnet, SEED).notes.length, 0, 'a clean reply needs no note');
  const refuse = (reply, re) => { const r = D.read(fresh(), reply, SEED); assert.equal(r.ok, false); assert.equal(r.map, null); assert.match(r.problems[0].text, re); };
  refuse('', /reply is empty/); refuse('   ', /reply is empty/); refuse(undefined, /reply is empty/); refuse('I cannot do that.', /holds no JSON object/);
  refuse(REPLY.sonnet.slice(0, 900), /not complete JSON \(it may have been cut short\)/);
  refuse('{"places": {}, "ways": [], "things": []}', /draft's places is not a list/);
  refuse('{"places": [], "ways": [], "things": "none"}', /draft's things is not a list/);
  assert.match(D.read(null, REPLY.sonnet, SEED).problems[0].text, /no blueprint/);
});

test('a draft with one problem is refused whole, the reader\'s or the checker\'s, and nothing is written', () => {
  const bp = fresh(), before = JSON.stringify(bp);
  const refuse = (change, re) => { const r = D.read(bp, keyed(change), SEED); assert.equal(r.ok, false, String(re)); assert.equal(r.map, null); assert.ok(r.problems.some(p => re.test(p.text)), String(re) + ': ' + JSON.stringify(r.problems)); return r; };
  assert.equal(D.read(bp, keyed(), SEED).ok, true, 'the base draft is accepted, so each refusal below is its change\'s');
  refuse(d => { d.places.push({ name: 'The Hidden Vale', inside: null, kind: 'country', quote: Q.road }); }, /names a place that is not a location: "The Hidden Vale"/);
  refuse(d => { d.places.push(d.places[0]); }, /states the place "The Old Mine Road" twice/);
  refuse(d => { d.places[2].inside = 'The Deep'; }, /puts "The Iron Cells" inside "The Deep", which is not a place on the map/);
  refuse(d => { d.places[0] = { kind: 'country' }; }, /place 1 has no name/);
  refuse(d => { d.ways[0].to = 'The Waystone Arch'; }, /does not join two places on the map/);
  refuse(d => { d.ways.push({ from: 'The Down Below', to: 'The Old Mine Road', bearing: null, quote: Q.ruts }); }, /states the way between "The Down Below" and "The Old Mine Road" twice/);
  refuse(d => { d.things[0].place = 'The Waystone Arch'; }, /puts the thing "cart entrance" in "The Waystone Arch", which is not a place on the map/);
  refuse(d => { d.things.push(Object.assign({}, d.things[0], { name: 'The Cart Entrance' })); }, /states the thing "The Cart Entrance" in "The Down Below" twice/);
  refuse(d => { d.things[0].name = '  '; }, /thing 1 has no name/);
  const c1 = refuse(d => { d.places[1].kind = 'mine'; }, /its kind must be one of/); assert.ok(c1.check && !c1.check.ok, 'the checker\'s verdict rides along');
  refuse(d => { d.things[3].quote = 'Grist keeps a hall'; }, /its quote is not in the module's text/);
  refuse(d => { d.things[0].name = 'SlumberCrag'; }, /is a character, not a thing/);
  refuse(d => { d.ways[0].bearing = 'N'; }, /is drafted N, and its quote states no such direction/);
  assert.equal(JSON.stringify(bp), before, 'no refusal wrote on the blueprint');
});

test('names become ids: near, leads and joins; a name that points at nothing is left out and said, never guessed', () => {
  const r = D.read(fresh(), keyed(), SEED), m = r.map, id = n => (row(m, 'things', n) || row(m, 'places', n)).id;
  assert.equal(r.ok, true); assert.deepEqual(r.notes, []);
  assert.deepEqual([row(m, 'things', 'cart entrance').entrance, row(m, 'things', 'cart entrance').leads, row(m, 'things', 'cart entrance').joins], [true, id('The Old Mine Road'), [id('central haulage chamber')]]);
  assert.deepEqual(row(m, 'things', 'central haulage chamber').joins, [id('The Iron Cells'), id('The Counterfeit Workshop'), id('Grist\'s hall')], 'a join stated from both ends is kept once; a place inside is a chamber it may join');
  assert.equal(row(m, 'things', 'Grist\'s hall').near, id('The Counterfeit Workshop')); assert.ok(!('entrance' in row(m, 'things', 'Grist\'s hall')) && !('joins' in row(m, 'things', 'Grist\'s hall')), 'false and empty are left out');
  assert.equal(row(m, 'places', 'The Iron Cells').inside, id('The Down Below'));
  const loose = D.read(fresh(), keyed(d => { d.things[3].near = 'the old shaft'; d.things[1].leads = 'The Marsh Beyond'; d.things[2].joins.push('the lost gallery', 'The Old Mine Road'); d.things[3].leads = 'The Old Mine Road'; }), SEED);
  assert.equal(loose.ok, true, 'a loose name does not refuse the draft');
  assert.equal(loose.notes.length, 5); [/near "the old shaft"/, /lead to "The Marsh Beyond"/, /join "the lost gallery"/, /join "The Old Mine Road", which is neither a thing of its place nor a place inside it/, /"Grist's hall" in "The Down Below" is said to lead to "The Old Mine Road".*not an entrance/].forEach(re => assert.ok(loose.notes.some(n => re.test(n)), String(re)));
  const hall = row(loose.map, 'things', 'Grist\'s hall'); assert.ok(!('near' in hall) && !('leads' in hall));
  const self = D.read(fresh(), keyed(d => { d.things[3].near = 'Grist\'s hall'; d.things[3].joins = ['Grist\'s hall']; }), SEED);
  assert.equal(self.ok, true); assert.equal(self.notes.length, 2, 'a thing near itself or joined to itself is left out and said');
});

test('a draft onto an existing map: ids stay, an author\'s row is never replaced, a stale drafted row goes, a place never does', () => {
  const bp = fresh(), first = D.read(bp, REPLY.sonnet, SEED).map; bp.moduleMap = first;
  const again = D.read(bp, REPLY.sonnet, SEED);
  assert.deepEqual(again.counts, { added: 0, changed: 0, removed: 0, kept: 0, same: 23 }, 'the same draft changes nothing'); assert.equal(JSON.stringify(again.map), JSON.stringify(first), 'not even an id');
  first.approved = M.stamp(bp); assert.equal(M.state(Object.assign(fresh(), { moduleMap: D.read(bp, REPLY.sonnet, SEED).map })).state, 'approved', 'so an approval the draft did not touch still stands');
  // the author takes a way and marks a thing; Gemini's draft then arrives over Sonnet's
  const way = first.ways.find(w => w.bearing === 'W'); way.bearing = 'NW'; way.src = { by: 'author' };
  const stones = first.things.find(t => /stones/i.test(t.name)); stones.known = 'arrival';
  first.things.push({ id: M.newId(first), place: first.places[0].id, name: 'the old signpost', src: { by: 'author' } });
  const top = first.next, ids = new Set(first.places.concat(first.ways, first.things).map(x => x.id)), g = D.read(bp, REPLY.gemini, SEED);
  assert.equal(g.ok, true); const m = g.map;
  assert.deepEqual(m.ways.find(w => w.id === way.id), way, 'the author\'s way is as the author left it'); assert.ok(g.counts.kept >= 1, 'and the draft\'s other word for it is counted as kept');
  assert.ok(m.things.some(t => t.name === 'the old signpost'), 'a thing only the author wrote stays');
  assert.equal(m.things.find(t => t.id === stones.id).known, 'arrival', 'the author\'s mark rides a redraft of the same thing');
  assert.deepEqual(m.places.map(p => p.id), first.places.map(p => p.id), 'every place keeps its id'); assert.equal(m.places.length, 10, 'and no place is removed');
  assert.ok(g.counts.removed >= 1 && !m.ways.some(w => !w.bearing && w.src.by === 'draft'), 'a drafted way the new draft does not state is gone (Sonnet had the mine road to the mine; Gemini did not)');
  const added = m.places.concat(m.ways, m.things).filter(x => !ids.has(x.id)); assert.ok(added.length >= 5 && added.every(x => Number(x.id.slice(1)) >= top), 'a new row takes a new id, never one that was used');
  assert.equal(M.state(Object.assign(fresh(), { moduleMap: m })).state, 'unapproved', 'a draft that changed a fact leaves the map unapproved');
  const partial = D.read(Object.assign(fresh(), { moduleMap: D.read(fresh(), REPLY.sonnet, SEED).map }), keyed(), SEED);
  assert.equal(partial.ok, true); assert.equal(partial.map.places.length, 10, 'a draft that names four places leaves the other six where they were');
  const grown = D.read(Object.assign(fresh(), { moduleMap: D.read(fresh(), keyed(), SEED).map }), REPLY.sonnet, SEED);
  assert.deepEqual(grown.map.places.map(p => p.name), fresh().locations.map(l => l.name), "places a later draft adds take their place in the Locations tab's order");
  // the author takes the cart entrance (it joins the hub) and sets the hall beside the hub; the next draft no longer states the hub
  const pointed = fresh(); pointed.moduleMap = D.read(fresh(), keyed(), SEED).map;
  const hubId = row(pointed.moduleMap, 'things', 'central haulage chamber').id, cart = row(pointed.moduleMap, 'things', 'cart entrance'), hall = row(pointed.moduleMap, 'things', "Grist's hall");
  cart.src = { by: 'author' }; assert.deepEqual(cart.joins, [hubId]); hall.src = { by: 'author' }; hall.near = hubId;
  const gone = D.read(pointed, keyed(d => { d.things.splice(2, 1); d.things.forEach(t => { t.joins = []; }); }), SEED);
  assert.equal(gone.ok, true, JSON.stringify(gone.problems)); assert.ok(!gone.map.things.some(t => t.id === hubId), 'the drafted hub is gone');
  const kept = n => row(gone.map, 'things', n); assert.ok(!('joins' in kept('cart entrance')) && !('near' in kept("Grist's hall")), "an author's row does not keep a join or a near to a thing that is gone");
  assert.equal(gone.notes.filter(n => /this draft no longer states/.test(n)).length, 2, 'and both are said');
});

test('an author\'s region and an author\'s place keep their own values; reading never writes on the map it was given', () => {
  const bp = fresh(); bp.moduleMap = D.read(bp, REPLY.gemini, SEED).map;
  const clearing = bp.moduleMap.places[0]; assert.equal(clearing.ground, 'forest', 'Gemini called the Clearing forest');
  clearing.ground = 'heath'; clearing.src = { by: 'author' }; bp.moduleMap.region = { landmass: 'coast', src: { by: 'author' } };
  const before = JSON.stringify(bp), r = D.read(bp, REPLY.gemini, SEED);
  assert.equal(JSON.stringify(bp), before, 'the map in the blueprint is not touched');
  assert.deepEqual(r.map.places[0], clearing, 'the author\'s correction survives the same draft'); assert.deepEqual(r.map.region, { landmass: 'coast', src: { by: 'author' } });
  assert.equal(r.counts.kept, 2);
  const other = D.read(bp, REPLY.sonnet, SEED); assert.equal(other.ok, true); assert.ok(other.counts.changed + other.counts.added + other.counts.removed > 0, 'a different draft does change the candidate');
  assert.equal(JSON.stringify(bp), before, 'and still nothing on the map in the blueprint');
});

test('a reply that would make the reader throw is refused in words, and nothing is written', () => {
  // review 2026-11-29, finding 22: a reply is a stranger's text; an object where a name belongs made read() throw
  const bp = fresh(), before = JSON.stringify(bp), hostile = { toString: 1 };
  for (const change of [d => { d.places[2].inside = hostile; }, d => { d.ways[0].from = hostile; }, d => { d.things[0].place = hostile; }, d => { d.things[3].near = hostile; }, d => { d.things[2].joins = [hostile]; }, d => { d.things[0].leads = hostile; }]) {
    let r; assert.doesNotThrow(() => { r = D.read(bp, keyed(change), SEED); });
    assert.equal(typeof r.ok, 'boolean'); if (!r.ok) { assert.equal(r.map, null); assert.ok(r.problems.length && typeof r.problems[0].text === 'string'); }
  }
  const broken = fresh(); broken.moduleMap = { v: 1, seed: 's', next: 'two', places: [null], ways: [], things: [] };
  let r; assert.doesNotThrow(() => { r = D.read(broken, keyed(), SEED); }); assert.equal(r.ok, false); assert.match(r.problems[0].text, /The draft could not be read: /, 'a present map the reader cannot merge onto refuses the draft in words');
  assert.equal(JSON.stringify(bp), before);
});

// THE INDEPENDENT REVIEW of 2026-11-29 (audits/AUDIT_2026-11-29_806_review.md), the draft's findings: row #807.
test('review: the request asks for nothing the reader refuses, and a place may be named as a person would write it', () => {
  const bp = fresh(), r = D.request(bp), text = r.indexOf("THE MODULE'S TEXT");
  assert.match(r, /A declared place whose paragraph is empty, or holds nothing you can quote, is left out\./);
  assert.ok(r.indexOf('CAMPAIGN: ') > 0 && r.indexOf('CAMPAIGN: ') < text && r.indexOf('The story starts at: ') < text, 'what cannot be quoted stands above the text');
  assert.match(r, /Each line that begins with ## is a label saying whose paragraph follows\. A label is never quoted, and neither is anything above this heading\./);
  assert.ok(r.indexOf('## Premise\n' + bp.premise) > text, 'the text itself follows');
  const loose = D.read(bp, keyed(d => { d.places[0].name = 'the old mine road'; d.places[2].inside = 'Down Below'; d.ways[0].from = 'Old Mine Road'; d.ways[0].to = 'the down below'; d.things[0].place = 'THE DOWN BELOW'; }), SEED);
  assert.equal(loose.ok, true, JSON.stringify(loose.problems));
  assert.deepEqual(loose.map.places.map(p => p.name), ['The Old Mine Road', 'The Down Below', 'The Iron Cells', 'The Counterfeit Workshop'], 'each is filed under its location\'s exact name');
  assert.equal(row(loose.map, 'places', 'The Iron Cells').inside, row(loose.map, 'places', 'The Down Below').id); assert.equal(row(loose.map, 'things', 'cart entrance').place, row(loose.map, 'places', 'The Down Below').id);
  const spaced = fresh(); spaced.locations[9].name = 'The Waystone Arch '; const sr = D.read(spaced, REPLY.sonnet, SEED);
  assert.equal(sr.ok, true, JSON.stringify(sr.problems)); assert.ok(sr.map.places.some(p => p.name === 'The Waystone Arch '), 'a location typed with a stray space is still the place the reply means');
  const empty = fresh(); empty.locations.push({ name: 'The Blank Moor', description: '' }); const er = D.read(empty, REPLY.sonnet, SEED);
  assert.equal(er.ok, true, 'a location with nothing to quote may be left out of a draft'); assert.ok(er.check.warnings.some(w => /The location "The Blank Moor" is not on the map/.test(w.text)), 'and the checker says it is not on the map');
  assert.equal(D.read(bp, keyed(d => { d.places[0].name = 'The Hidden Vale'; }), SEED).ok, false, 'a name that reads like no location is still refused');
});

test('review: a draft never edits an author\'s row, and what the author\'s map cannot take is left out and said', () => {
  const Qm = 'An abandoned common mine under the disputed border', eight = d => { for (let i = 0; i < 4; i++) d.things.push({ place: 'The Down Below', name: 'gallery ' + i, bearing: null, near: null, entrance: false, leads: null, joins: [], quote: Qm }); };
  // 16: the author states the join from the hall's end; the draft states it from the hub's
  const bp = fresh(); bp.moduleMap = D.read(bp, keyed(), SEED).map;
  const hub = row(bp.moduleMap, 'things', 'central haulage chamber'), hall = row(bp.moduleMap, 'things', 'Grist\'s hall');
  hall.src = { by: 'author' }; hall.joins = [hub.id]; hall.known = 'arrival'; hub.joins = hub.joins.filter(j => j !== hall.id);
  const before = JSON.stringify(hall), r = D.read(bp, keyed(), SEED);
  assert.equal(r.ok, true); assert.equal(JSON.stringify(row(r.map, 'things', 'Grist\'s hall')), before, 'the author\'s row is as the author left it');
  assert.ok(row(r.map, 'things', 'central haulage chamber').joins.indexOf(hall.id) < 0, 'the copy of the join that goes is the draft\'s');
  // 17: the author renames a thing in a full place; the draft states it again under its old name
  const full = fresh(); full.moduleMap = D.read(full, keyed(eight), SEED).map; const g0 = row(full.moduleMap, 'things', 'gallery 0'); g0.name = 'the long gallery'; g0.src = { by: 'author' };
  const fr = D.read(full, keyed(eight), SEED), mine = row(fr.map, 'places', 'The Down Below').id;
  assert.equal(fr.ok, true, 'the redraft is not refused: ' + JSON.stringify(fr.problems)); assert.equal(fr.map.things.filter(t => t.place === mine).length, M.THINGS_MAX);
  assert.ok(fr.map.things.some(t => t.name === 'the long gallery') && !fr.map.things.some(t => t.name === 'gallery 0'), 'the author\'s name stays and the old one does not come back');
  assert.ok(fr.notes.some(n => /Left out: "gallery 0"\. Its place already holds 8 things\./.test(n)), 'and that is said');
  // 17: the author makes the mine open country; the draft still calls its things ways in and joins them
  const flat = fresh(); flat.moduleMap = D.read(flat, keyed(), SEED).map; const pm = row(flat.moduleMap, 'places', 'The Down Below'); pm.kind = 'country'; pm.src = { by: 'author' };
  flat.moduleMap.things.forEach(t => { delete t.entrance; delete t.leads; delete t.joins; });
  const lr = D.read(flat, keyed(), SEED);
  assert.equal(lr.ok, true, JSON.stringify(lr.problems)); assert.equal(row(lr.map, 'places', 'The Down Below').kind, 'country');
  assert.ok(lr.map.things.every(t => !t.entrance && !t.leads && !t.joins), 'no way in and no join is put on a place that is not a cave'); assert.equal(lr.notes.filter(n => /is drafted as a way in or as joined, and its place is not a cave or a building on your map/.test(n)).length, 3);
});

test('review: the proposal counts what will be saved; a new order is said; a draft with no region removes a drafted one', () => {
  const bp = fresh(); bp.moduleMap = D.read(bp, keyed(), SEED).map;
  const again = D.read(bp, keyed(), SEED); assert.deepEqual(again.counts, { added: 0, changed: 0, removed: 0, kept: 0, same: 9 }, 'the same draft read twice changes nothing, pointers and all'); assert.equal(M.key(again.map), M.key(bp.moduleMap));
  const g = fresh(); g.moduleMap = D.read(g, REPLY.gemini, SEED).map; assert.equal(D.read(g, REPLY.gemini, SEED).counts.changed, 0, 'Gemini\'s own reply over itself too');
  const first = D.read(fresh(), keyed(), SEED); assert.deepEqual([first.counts.added, first.counts.same, first.counts.changed], [9, 0, 0], 'a first draft is all new');
  const moved = fresh(); moved.moduleMap = D.read(moved, REPLY.sonnet, SEED).map; const l = moved.locations, t = l[1]; l[1] = l[2]; l[2] = t;
  const mr = D.read(moved, REPLY.sonnet, SEED); assert.notEqual(M.key(mr.map), M.key(moved.moduleMap)); assert.ok(mr.notes.some(n => /The places now follow the order of the Locations tab, so the map needs approving again\./.test(n)), 'a map that will need approving again says why');
  assert.ok(!again.notes.some(n => /follow the order/.test(n)), 'and says nothing when the order is the same');
  const rg = fresh(); rg.moduleMap = D.read(rg, REPLY.sonnet, SEED).map; assert.ok(rg.moduleMap.region, 'Sonnet stated a region');
  for (const none of [null, { landmass: null, relief: null, moisture: null, quote: null }]) { const d = D.parse(REPLY.sonnet).draft; d.region = none; const rn = D.read(rg, JSON.stringify(d), SEED); assert.ok(!('region' in rn.map), 'a draft that states no region removes a drafted one'); assert.equal(rn.counts.removed, 1); }
  rg.moduleMap.region = { landmass: 'coast', src: { by: 'author' } }; const d2 = D.parse(REPLY.sonnet).draft; d2.region = null;
  assert.deepEqual(D.read(rg, JSON.stringify(d2), SEED).map.region, { landmass: 'coast', src: { by: 'author' } }, 'the author\'s region is kept');
});

test('portable: the file names nothing but ModuleMap, is plain ASCII and ES5, and loads in Node', () => {
  const src = read('module-map-draft.js');
  assert.equal(src.match(/\b(worldState|memory|sessionLog|document|window|localStorage|callGM|TnDMaps|showToast|atlas[A-Z]\w*|normalizeBlueprint)\b/g), null);
  assert.ok(!/[^\x09\x0a\x0d\x20-\x7e]/.test(src), 'plain ASCII'); assert.deepEqual(require('./check-es5.js').scanEs5(src), []);
  assert.ok(src.indexOf('if(typeof module!=="undefined"&&module.exports)module.exports=ModuleMapDraft;') >= 0);
  assert.deepEqual([typeof D.request, typeof D.read, D.MAX_PLACES], ['function', 'function', 40]);
});

(async function () {
  let count = 0, failed = 0;
  for (const [name, fn] of tests) {
    if (only && name !== only) continue;
    try { await fn(); count++; console.log('PASS #806 map draft ' + name); } catch (e) { failed++; console.error('FAIL #806 map draft ' + name + ': ' + e.message); }
  }
  console.log(count + ' passed, ' + failed + ' failed' + (only && !count && !failed ? ' — matched 0 tests' : ''));
  process.exit(failed || (only && !count) ? 1 : 0);
})();
