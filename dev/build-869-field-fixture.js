// dev/build-869-field-fixture.js — THE 95 SAVED STORY CALLS OF THE 2026-12-13 FIELD REVIEW, AS A FIXTURE (#869 step 7).
// The review page (ChatGPT_REVIEW/Riverlight_Silence_Knowledge_2026-12-13_v1.1566.html) holds two campaigns played on
// v1.1566: for each committed scene the player's action, the narration the player was shown and the engine's record;
// for each refused attempt the action and the refusal the player saw (a refused reply's own text was never saved).
// This script reads that page into dev/fixture-869-field-calls.json and adds nothing of its own. The suite
// (dev/tests-869-field-replay.js) rebuilds it and fails when the two differ.
//   node dev/build-869-field-fixture.js            write the fixture
//   node dev/build-869-field-fixture.js --print    print it, write nothing
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(__dirname, '..');
const SOURCE = 'ChatGPT_REVIEW/Riverlight_Silence_Knowledge_2026-12-13_v1.1566.html', OUT = 'dev/fixture-869-field-calls.json';
const CAMPAIGNS = { R: { name: 'The Riverlight Masquerade', blueprint: 'samples/the_riverlight_masquerade_one-evening_taster.blueprint' }, S: { name: 'The Silence Between Leaves', blueprint: 'samples/the_silence_between_leaves.blueprint' } };

function text(html) {
  return String(html).replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\r\n/g, '\n');
}
function one(html, re) { const m = re.exec(html); return m ? text(m[1]).trim() : ''; }
function all(html, re) { const out = []; let m; while ((m = re.exec(html))) out.push(m); return out; }

/* What a record line says the engine put in front of the player as a LABEL: a quest's title and its objective, a
   roll's name and what is at stake, the name of an item it proposed to define. The choice buttons were not saved by
   the review. */
function labels(record) {
  const out = [];
  record.forEach(line => {
    let m;
    if ((m = /^Quest offered: (.+)$/.exec(line)) || (m = /^Quest: (.+) \(active\)$/.exec(line))) out.push({ kind: 'quest', text: m[1] });
    else if ((m = /^Item canon proposed: (.+) \(awaiting your confirmation\)$/.exec(line))) out.push({ kind: 'item', text: m[1] });
    else if ((m = /^Roll: (.+?) \((d20[^)]*)\)(?: — at stake: (.+?))? — yours to roll$/.exec(line))) {
      out.push({ kind: 'roll', text: m[1], dice: m[2] }); if (m[3]) out.push({ kind: 'stake', text: m[3], roll: m[1] });
    }
  });
  return out;
}
/* The story's own progress, as the record states it. */
function progress(record) {
  const out = [];
  record.forEach(line => {
    let m;
    if ((m = /^Arc complete: (.+)$/.exec(line))) out.push({ arc: m[1] });
    else if ((m = /^New arc: (.+)$/.exec(line))) out.push({ next: m[1] });
    else if ((m = /^Act complete: (.+)$/.exec(line))) out.push({ act: m[1] });
    else if ((m = /^New act: (.+)$/.exec(line))) out.push({ opens: m[1] });
  });
  return out;
}

function build() {
  const raw = fs.readFileSync(path.join(root, SOURCE)), html = raw.toString('utf8');
  const facts = all(html, /<tr><td>([RS]) · (F\d+)<\/td><td>([^<]*)<\/td><td>([\s\S]*?)<\/td><\/tr>/g)
    .map(m => ({ campaign: m[1], id: m[2], origin: text(m[3]).trim(), fact: text(m[4]).trim() }));
  const quests = { R: [], S: [] };
  const scenes = html.split(/<article id="/).slice(1).map(part => {
    const a = part.slice(0, part.indexOf('</article>')), id = /^([RS]\d+)"/.exec(a)[1], campaign = id.charAt(0);
    const numbers = /<small>#(\d+)(?:–(\d+))?<\/small>/.exec(a), first = +numbers[1], last = +(numbers[2] || numbers[1]);
    const stamp = one(a, /<p class="mut">([\s\S]*?)<\/p>/).split(' · ');
    const record = all(one(a, /<div class="receipt"><b>Engine record<\/b><ul>([\s\S]*?)<\/ul>/) ? /<div class="receipt"><b>Engine record<\/b><ul>([\s\S]*?)<\/ul>/.exec(a)[1] : '', /<li>([\s\S]*?)<\/li>/g).map(m => text(m[1]).trim());
    const scene = {
      id: id, campaign: campaign, calls: last > first ? [first, last] : [first], place: stamp[2] || '',
      summary: one(a, /<\/div><div><p>([\s\S]*?)<\/p><details>/),
      action: one(a, /<div class="kicker">My action<\/div><p>([\s\S]*?)<\/p>/),
      dice: one(a, /<p><b>Roll response #\d+<\/b>([\s\S]*?)<\/p>/),
      narration: one(a, /<p class="gm">([\s\S]*?)<\/p>/),
      record: record,
      tags: one(a, /<div class="receipt">[\s\S]*?<small>([\s\S]*?)<\/small>/).split(' · ').filter(Boolean),
      refused: all(a, /<li><b>#(\d+)<\/b> · ([\s\S]*?)<br><span class="fail">([\s\S]*?)<\/span><\/li>/g).map(m => ({ call: +m[1], action: text(m[2]).trim(), reason: text(m[3]).trim() })),
      labels: labels(record), progress: progress(record)
    };
    scene.labels.forEach(l => { if (l.kind === 'quest') quests[campaign].push(l.text); });
    /* "Title + objective": the step a quest gained, for a title the record has named as a quest in this scene or before. */
    record.forEach(line => {
      quests[campaign].forEach(title => { if (line.indexOf(title + ' + ') === 0) scene.labels.push({ kind: 'objective', text: line.slice(title.length + 3), quest: title }); });
    });
    if (!scene.action) delete scene.action; if (!scene.dice) delete scene.dice;
    return scene;
  });
  return {
    about: 'The 95 story calls of the 2026-12-13 field review (played on v1.1566), read off the review page by dev/build-869-field-fixture.js. Never edit by hand.',
    source: SOURCE, sourceSha256: crypto.createHash('sha256').update(raw).digest('hex'), campaigns: CAMPAIGNS, facts: facts, scenes: scenes
  };
}
module.exports = { build: build, OUT: OUT, SOURCE: SOURCE };
if (require.main === module) {
  const json = JSON.stringify(build(), null, 1) + '\n';
  if (process.argv.indexOf('--print') >= 0) process.stdout.write(json);
  else { fs.writeFileSync(path.join(root, OUT), json); const f = JSON.parse(json); console.log('wrote ' + OUT + ': ' + f.scenes.length + ' scenes, ' + f.scenes.reduce((n, s) => n + s.calls.length + s.refused.length, 0) + ' calls, ' + f.facts.length + ' facts, ' + json.length + ' bytes'); }
}
