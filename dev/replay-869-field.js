// dev/replay-869-field.js — THE REPLAY of the 95 saved story calls (#869 step 7), shared by the suite
// (dev/tests-869-field-replay.js) and the check on a real model (dev/live-869-field-replay.js).
// Each campaign is begun from its blueprint in the engine as it is today; the private review's saved answer is
// installed through the engine's own reader; then the committed scenes are replayed in order: the labels the saved
// record shows are held or kept by the engine, the scene is checked for a spoiler, the discovery judge's rows are
// verified and filed, and the story's progress is applied as the record states it. Nothing here decides anything:
// every verdict is the engine's. The caller must have loaded the engine (dev/load-engine.js) first.
//   replay({ judge })  judge(scene, context) returns the rows a discovery judge answered for that scene
//                      ({ref, who, state, quote}), or null for no judge. It may be async.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const fixture = () => JSON.parse(fs.readFileSync(path.join(root, 'dev/fixture-869-field-calls.json'), 'utf8'));
const key = () => JSON.parse(fs.readFileSync(path.join(root, 'dev/fixture-869-field-key.json'), 'utf8'));

/* The tag a saved label rode in on, in the form the game's own check reads. */
function tagOf(label, all) {
  if (label.kind === 'quest') return '[QUEST:' + label.text + '|active]';
  if (label.kind === 'objective') return '[QUEST_STEP:' + label.quest + '|' + label.text + ']';
  if (label.kind === 'item') return '[ITEM_DEF:' + label.text + '|category=misc]';
  if (label.kind === 'suggestion') return '[SUGGEST:' + label.text + ']';
  if (label.kind === 'stake') {
    const roll = all.filter(l => l.kind === 'roll' && l.text === label.roll)[0], m = /d20([+-]\d+)? vs (DC \d+)/.exec(roll.dice);
    return '[CHECK:' + roll.text + '|' + (m[1] || '+0') + '|' + m[2] + '|' + label.text + ']';
  }
  return '';/* a roll's own name rides in its stake's tag */
}
/* The story's progress, as the saved record states it. An arc that completes with no "New arc" line hands on to the
   next waiting arc of its act, as the engine does. */
function advance(sk, steps) {
  const acts = sk.acts, arcOf = t => { for (const a of acts) for (const x of a.arcs || []) if (x.title === t) return [a, x]; return null; };
  steps.forEach((s, i) => {
    if (s.arc) {
      const hit = arcOf(s.arc); if (!hit) throw new Error('the record completes an arc the blueprint does not hold: ' + s.arc);
      hit[1].status = 'completed';
      if (!steps.slice(i + 1).some(n => n.next || n.act)) { const next = (hit[0].arcs || []).filter(x => x.status === 'pending')[0]; if (next) next.status = 'active'; }
    } else if (s.next) { const hit = arcOf(s.next); if (!hit) throw new Error('the record opens an arc the blueprint does not hold: ' + s.next); hit[1].status = 'active'; }
    else if (s.act) { const a = acts.filter(x => x.title === s.act)[0]; if (!a) throw new Error('the record completes an act the blueprint does not hold: ' + s.act); a.status = 'completed'; (a.arcs || []).forEach(x => { x.status = 'completed'; }); }
    else if (s.opens) { const a = acts.filter(x => x.title === s.opens)[0]; if (!a) throw new Error('the record opens an act the blueprint does not hold: ' + s.opens); a.status = 'active'; if (a.arcs && a.arcs[0] && a.arcs[0].status === 'pending') a.arcs[0].status = 'active'; }
  });
}

async function replay(opts) {
  const fx = fixture(), k = key(), judge = opts && opts.judge || (() => null), out = { rows: [], labels: [], refused: [], facts: [], position: {}, asked: 0, early: [], beforeShown: [], atCommit: [] };
  for (const c of Object.keys(fx.campaigns)) {
    require('./load-engine.js').makeTestWorld({ turn: 0 }); customRules = [];
    worldState.campId = 'field869' + c; memory.campId = worldState.campId; worldState.transcript = []; sessionLog.length = 0;
    const bp = normalizeBlueprint(JSON.parse(fs.readFileSync(path.join(root, fx.campaigns[c].blueprint), 'utf8')));
    if (validateBlueprint(bp)) throw new Error(fx.campaigns[c].blueprint + ': ' + validateBlueprint(bp));
    applyBlueprint(bp); delete worldState.knowledge; knowledgeAdmit(worldState, memory);
    /* The private review's answer, as the review page saved it: installed by the reader the game uses. The premise's
       own pass (#874) is a request to a model and is not replayed. */
    const input = knowledgeSourceWindow(worldState), mine = fx.facts.filter(f => f.campaign === c);
    const quotes = mine.filter(f => f.origin === 'extracted' && !worldState.knowledge.facts.some(x => x.fact === f.fact))
      .map(f => ({ source: input.findIndex(r => r.text.indexOf(f.fact) >= 0), quote: f.fact }));
    if (quotes.some(q => q.source < 0)) throw new Error('a fact of the saved review is no longer in the blueprint: ' + quotes.filter(q => q.source < 0).map(q => q.quote).join(' / '));
    worldState.knowledge = knowledgeExtract(worldState, input, { facts: quotes }); delete worldState.knowledge.premiseOwed;
    const refOf = id => { const f = mine.filter(x => x.id === id.split('·')[1])[0], hit = f && worldState.knowledge.facts.filter(x => x.fact === f.fact)[0]; return hit ? hit.ref : null; };
    const fact = ref => worldState.knowledge.facts.filter(x => x.ref === ref)[0];

    for (const scene of fx.scenes.filter(s => s.campaign === c)) {
      worldState.turn += scene.calls.length;
      const wanted = k.discoveries.filter(d => d.scene === scene.id).map(d => Object.assign({ ref: refOf(d.fact) }, d));
      const saved = scene.labels.concat(k.reconstructed.filter(r => r.scene === scene.id).map(r => Object.assign({ reconstructed: true }, r)));
      /* A roll's stake was shown with the request, before this scene's narration existed: it is checked alone. */
      saved.filter(l => l.kind === 'stake').forEach(l => {
        const tag = tagOf(l, saved), held = disclosureHoldLabels(tag);
        out.labels.push({ scene: scene.id, kind: l.kind, text: l.text, held: held.text.indexOf(tag) < 0, refused: disclosureRisk(held.text, false, null) });
      });
      const body = (scene.dice ? scene.dice + '\n' : '') + scene.narration, tagged = saved.filter(l => l.kind !== 'stake' && l.kind !== 'roll').map(l => ({ l: l, tag: tagOf(l, saved) }));
      const raw = body + (tagged.length ? '\n' + tagged.map(t => t.tag).join('\n') : '');
      const rows = await judge(scene, { ws: worldState, text: body, wanted: wanted });
      if (rows) out.asked++;
      const held = disclosureHoldLabels(raw, rows), refused = disclosureRisk(held.text, false, rows);
      tagged.forEach(t => out.labels.push({ scene: scene.id, kind: t.l.kind, text: t.l.text, held: held.text.indexOf(t.tag) < 0, reconstructed: !!t.l.reconstructed }));
      if (refused) out.refused.push(scene.id);
      /* What the judge's rows are worth: each is checked by the engine as the door after the commit checks it (the
         scene has been shown), then the scene is filed as a commit files it and as that door files it. */
      const reasons = wanted.map(d => d.ref ? knowledgeJudgeRow(worldState, worldState.knowledge, held.text, cleanTxt(held.text), { ref: d.ref, who: 'hero', state: d.state, quote: d.quote }, true) : 'the fact is not in the registry');
      const lockedBefore = worldState.knowledge.facts.map(f => !knowledgeOpen(worldState, f));
      const before = JSON.stringify(worldState.knowledge.facts.map(f => f.observers));
      if (!refused) {
        /* The commit: the rows must add nothing to a locked fact there (the word lists' own reading is the commit's). */
        const plain = knowledgePlan(worldState, held.text, [], worldState.turn, null), planned = knowledgePlan(worldState, held.text, [], worldState.turn, rows);
        planned.facts.forEach((f, i) => { if (lockedBefore[i] && JSON.stringify(f.observers) !== JSON.stringify(plain.facts[i].observers)) out.beforeShown.push(scene.id + ' ' + f.ref); });
        worldState.knowledge = planned;
        wanted.forEach(d => { const now = d.ref && fact(d.ref).observers.hero; if (now && now.turn === worldState.turn) out.atCommit.push(scene.id + ' ' + d.fact); });
        if (rows) worldState.knowledge = knowledgeJudgedDraft(worldState, held.text, rows, worldState.turn, true);/* knowledgeSettle: the door after the commit */
      }
      wanted.forEach((d, i) => {
        const now = d.ref && fact(d.ref).observers.hero;
        out.rows.push({ scene: scene.id, fact: d.fact, ref: d.ref, want: d.state, got: now && now.turn === worldState.turn ? now.state : null, known: now ? now.state : null, reason: reasons[i] || (refused ? 'the scene was refused' : '') });
      });
      worldState.knowledge.facts.forEach((f, i) => {
        const was = JSON.parse(before)[i].hero, now = f.observers.hero;
        /* what was recorded of a fact that was locked when the scene was shown: its state, and whether its words tie it to the sentence */
        if (lockedBefore[i] && now && JSON.stringify(now) !== JSON.stringify(was)) out.early.push({ scene: scene.id, fact: c + '·' + (mine.filter(x => x.fact === f.fact)[0] || { id: f.ref + '?' }).id, ref: f.ref, state: now.state, tied: knowledgeShownAnchor(f, now.quote) });
        if (JSON.stringify(f.observers) !== JSON.stringify(JSON.parse(before)[i]) && !wanted.some(d => d.ref === f.ref)) out.rows.push({ scene: scene.id, fact: c + '·' + (mine.filter(x => x.fact === f.fact)[0] || { id: f.ref + '?' }).id, ref: f.ref, want: null, got: f.observers.hero ? f.observers.hero.state : 'someone', known: null, reason: 'recorded, and not in the key' });
      });
      if (scene.action) sessionLog.push({ role: 'user', content: scene.action });
      sessionLog.push({ role: 'assistant', content: scene.narration });
      advance(worldState.skeleton, scene.progress);
    }
    out.position[c] = worldState.skeleton.acts.map(a => a.status + ':' + (a.arcs || []).map(x => x.status.charAt(0)).join(''));
    mine.forEach(f => { const ref = refOf(c + '·' + f.id), r = ref && fact(ref); out.facts.push({ id: c + '·' + f.id, ref: ref, state: r && r.observers.hero ? r.observers.hero.state : null, open: !!(r && knowledgeOpen(worldState, r)) }); });
  }
  return out;
}
module.exports = { replay: replay, fixture: fixture, key: key, tagOf: tagOf, advance: advance };
