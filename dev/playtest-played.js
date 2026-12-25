// playtest-played.js — the PLAYED driver of a playtest (dev tool; paste into the page after dev/playtest-harness.js).
// Owner 2026-12-21: "adjust the harness to actually play, it's a better test". A player (an agent following
// dev/playtest-player-brief.md) reads the table with __swRead() and acts with __swAct(); NOTHING here picks an action,
// and __swAct sends only what it is handed. The harness's own random picker (__ptRunBatch) stays as the smoke run.
// It also records every model call's tokens and time (__sw.usage, __sw.calls), which dev/compare-sweeps.js reads.
//   __swStart({label, provider, model, thinking, hero, companions, blueprint})  start a campaign from the cloud library
//   __swRead()  __swAct({say|roll|hold|click, why})  __swEnd()  __swEpilogue()  __swStatus()  __swDump()  __swKeep()
// Tests: dev/tests-playtest-played.js (the driver against stubs of the page).
(function () {
  window.__sw = window.__sw || { usage: [], calls: [], state: "idle", label: null, clicks: [] };
  if (!window.__swPatched) {
    window.__swPatched = true;
    var _ru = recordUsage;
    window.recordUsage = function (u, kind, model, retries, viaServer) {
      try { window.__sw.usage.push({ label: window.__sw.label, t: Date.now(), turn: worldState ? worldState.turn : null, kind: kind, model: model, in: u.in || 0, out: u.out || 0, cacheRead: u.cacheRead || 0, cacheWrite: u.cacheWrite || 0, retries: retries || 0, viaServer: !!viaServer }); } catch (e) {}
      return _ru.apply(this, arguments);
    };
    var _cg = callGM;
    window.callGM = async function () {
      var t0 = Date.now(), k = (arguments[4] && arguments[4].kind) || "turn", ok = true, msg = null;
      try { return await _cg.apply(this, arguments); }
      catch (e) { ok = false; msg = String((e && e.message) || e).slice(0, 300); throw e; }
      finally { window.__sw.calls.push({ label: window.__sw.label, t: t0, ms: Date.now() - t0, kind: k, ok: ok, err: msg, turn: worldState ? worldState.turn : null }); }
    };
  }
  // Row 905: a reply the item checks refuse is never committed, so the corpus's raw replies do not hold it. Every turn reply is
  // remembered until the next one, and each "[items] #900" console line (the refusal and its reason) files that draft with
  // the action sent and what every sheet held. __swDump carries them as `refusals`.
  if (!window.__swDrafts) {
    window.__swDrafts = true;
    window.__sw.refusals = window.__sw.refusals || [];
    var _cg2 = callGM;
    window.callGM = async function () {
      var k = (arguments[4] && arguments[4].kind) || "turn", r = await _cg2.apply(this, arguments);
      if (k === "turn") { try { window.__sw.lastDraft = { t: Date.now(), text: typeof r === "string" ? r : JSON.stringify(r), user: String(arguments[0] == null ? "" : (typeof arguments[0] === "string" ? arguments[0] : JSON.stringify(arguments[0]))).slice(0, 1500) }; } catch (e) {} }
      return r;
    };
    if (typeof console !== "undefined" && console.warn) {
      var _cw = console.warn;
      console.warn = function () {
        try {
          var s = Array.prototype.slice.call(arguments).map(String).join(" ");
          if (s.indexOf("[items] #900") === 0) {
            var S = window.__sw, w = worldState, d = S.lastDraft || {};
            var held = function (who, inv) { return who + ": " + (inv || []).map(function (i) { return (i.instance && i.instance.ref ? i.instance.ref + " " : "") + i.name + (i.qty > 1 ? " x" + i.qty : "") + (i.equipped ? " (worn)" : ""); }).join("; "); };
            S.refusals.push({ label: S.label, t: Date.now(), turn: w ? w.turn : null, line: s.slice(0, 500), action: S.pendingAct ? S.pendingAct.text : null, kind: S.pendingAct ? S.pendingAct.kind : null, draft: d.text || null, sent: d.user || null,
              held: w ? [held("hero", w.character.inventory)].concat((w.npcs || []).filter(function (n) { return n.partyMember && n.charSheet; }).map(function (n) { return held(n.name, n.charSheet.inventory); })) : [],
              place: w ? w.world.location : null, gold: w ? w.character.gold : null });
          }
        } catch (e) {}
        return _cw.apply(console, arguments);
      };
    }
  }
  function vis(e) { if (!e) return false; var r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden"; }
  function btns(root) { return Array.prototype.slice.call(root.querySelectorAll("button")).filter(function (b) { return vis(b) && !b.disabled; }); }
  function openChoice() { var cc = document.querySelectorAll("#story-narrative .custody-choice"), c = cc[cc.length - 1]; if (!c || !btns(c).length) return null; return c; }
  function dialogs() { return Array.prototype.slice.call(document.querySelectorAll("body > [id$=modal]")).filter(vis); }

  // The kept-campaign door, for a run whose campaign the owner asked to keep: the run is marked kept, not deleted.
  // Without it a played run is cleaned up as any harness run (__ptDeleteRun, then __ptClear).
  window.__swKeep = function () {
    var r = __pt.run;
    if (r && !r.deleted) { r.deleted = { at: Date.now(), cloud: "KEPT, not deleted, on the owner's instruction" }; __ptSave(); }
    var c = __ptClear(); window.__sw.lastLogged = 0; window.__sw.pendingAct = null; window.__sw.clicks = [];
    return { kept: r && r.campName, clear: c };
  };
  // Start: a hero and companions copied from the owner's library (each named by the START of its library name, which
  // must match exactly one entry), in a blueprint of this site. The campaign is named as the harness's own.
  window.__swStart = async function (spec) {
    spec = spec || {};
    var label = spec.label, model = spec.model, thinking = spec.thinking, provider = spec.provider || "gemini";
    if (!label || !/^[A-Za-z0-9_]+$/.test(label)) return "refused: give a label of letters, digits and underscores";
    if (!model) return "refused: name the model";
    if (!spec.hero) return "refused: name the hero (the start of its name in the library)";
    if (!spec.blueprint) return "refused: name the blueprint file (for example samples/the_silence_between_leaves.blueprint)";
    if (busy) return "refused: busy";
    var lib = await new Promise(function (r) { storageAdapter.listCharacterLibrary(function (e, l) { r(e ? null : l); }); });
    if (!lib) return "refused: library unreadable";
    function pick(n) { var e = lib.filter(function (x) { return (x.name || "").indexOf(n) === 0; }); if (e.length !== 1) throw new Error("library has " + e.length + " entries for " + n); return JSON.parse(JSON.stringify(e[0].character)); }
    var hero, comps;
    try { hero = pick(spec.hero); comps = (spec.companions || []).map(pick); } catch (e) { return "refused: " + e.message; }
    var bp;
    try { bp = await (await fetch(spec.blueprint + "?" + Date.now())).json(); } catch (e) { return "refused: blueprint unreadable: " + ((e && e.message) || e); }
    var bad = validateBlueprint(bp); if (bad) return "refused: blueprint invalid: " + bad;
    bp = normalizeBlueprint(bp);
    if (worldState && !snapshotActiveCamp()) return "refused: could not snapshot the live campaign";
    store.del(WSK); store.del(SLK); store.del(MEM_KEY); setActiveCampId(newCampaignId()); campaignEpochBump(); worldState = null; sessionLog = []; memory = blankMemory();
    document.getElementById("story-narrative").innerHTML = ""; document.getElementById("story-tabletalk").innerHTML = "";
    var um = __ptUseModel(provider, model); if (typeof um === "string") return { ok: false, why: um }; if (thinking) providerThinking[provider] = thinking; else delete providerThinking[provider];
    pendingCompanions = [];
    for (var i = 0; i < comps.length; i++) { if (!sheetAdmit(comps[i], { door: "companion pick", mode: "cross", detach: false, stage: "preview", rel: "@import:" + comps[i].name, portable: true }).ok) return "refused: companion " + comps[i].name + " not admitted"; pendingCompanions.push(comps[i]); }
    if (!sheetAdmit(hero, { door: "quick start", mode: "cross", detach: false, stage: "preview", rel: "@import:" + hero.name, portable: true }).ok) return "refused: hero not admitted";
    pendingBlueprint = bp; hero._campName = "modelTestCampaign_" + label; hero._startLoc = bp.startingLocation;
    window.__sw.label = label; window.__sw.lastLogged = 0; window.__sw.pendingAct = null;
    var rec = __ptStart(hero, bp.tone, bp.proseAuthor || "");
    return { rec: rec, model: um, thinkingSent: thinkingLevelFor(PROVIDERS[provider], "turn"), tone: bp.tone, author: bp.proseAuthor, party: worldState && worldState.npcs.filter(function (n) { return n.partyMember; }).map(function (n) { return n.name; }) };
  };
  // What the player sees. Also files the turn in the corpus once the reply to the last action has landed.
  window.__swRead = function () {
    var S = window.__sw, w = worldState; if (!w) return { error: "no campaign" };
    var msgs = Array.prototype.slice.call(document.querySelectorAll("#story-narrative .msg")), lastP = -1, i;
    for (i = 0; i < msgs.length; i++) if (/\bplayer\b/.test(msgs[i].className)) lastP = i;
    var since = msgs.slice(lastP < 0 ? 0 : lastP).map(function (m) { var k = m.className.replace("msg", "").trim(); var c = m.cloneNode(true); Array.prototype.forEach.call(c.querySelectorAll("button"), function (b) { b.remove(); }); return "[" + k + "] " + c.textContent.trim(); }).join("\n\n");
    if (since.length > 6000) since = "…" + since.slice(-6000);
    if (!busy && w.turn > (S.lastLogged || 0) && S.pendingAct) {
      var nar = document.querySelectorAll("#story-narrative .msg.narrator");
      __pt.log.push({ turn: w.turn, action: S.pendingAct.text, kind: S.pendingAct.kind, why: S.pendingAct.why || null, narration: nar.length ? nar[nar.length - 1].textContent : "", hp: w.character.hp, maxHp: w.character.maxHp, gold: w.character.gold, xp: w.character.xp, combat: w.combat ? { engaged: w.combat.engaged || null, foes: (w.combat.foes || []).map(function (f) { return { name: f.name, hp: f.hp, down: f.down || null }; }) } : null, sessionTokensApprox: sessionTokens(), t: Date.now() });
      S.lastLogged = w.turn; S.pendingAct = null; __ptSave();
    }
    var ch = openChoice(), chk = w.pendingCheck, c = w.character;
    return { turn: w.turn, busy: !!busy, ended: w.ended ? w.ended.cause : null, taleTold: !!w.spineComplete, scene: since,
      suggestions: (__ptLiveActions() || []),
      check: chk ? { label: chk.label, mod: chk.mod, dc: chk.dc, damage: chk.dmg || null, stake: chk.stake || null } : null,
      choice: ch ? { text: ch.textContent.trim().slice(-500), buttons: btns(ch).map(function (b) { return b.textContent.trim(); }) } : null,
      dialogs: dialogs().map(function (m) { return { id: m.id, text: m.textContent.trim().replace(/\s+/g, " ").slice(0, 700), buttons: btns(m).map(function (b) { return b.textContent.trim().slice(0, 40); }).slice(0, 14) }; }),
      you: { hp: c.hp + "/" + c.maxHp, level: c.level, conditions: c.conditions || [], place: w.world.location, time: w.world.time },
      party: (w.npcs || []).filter(function (n) { return n.partyMember; }).map(function (n) { var s = n.charSheet || {}; return n.name + " " + (s.hp != null ? s.hp + "/" + s.maxHp : "") + (n.status && n.status !== "ally" ? " (" + n.status + ")" : ""); }),
      combat: w.combat ? (w.combat.foes || []).map(function (f) { return f.name + " hp " + f.hp + (f.down ? " down" : ""); }) : null,
      quests: (w.questLog || []).filter(function (q) { return q.status === "active" || q.status === "offered"; }).map(function (q) { return { title: q.title, status: q.status, desc: String(q.desc || "").slice(0, 240), objectives: (q.objectives || []).map(function (o) { return (o.done ? "[x] " : "[ ] ") + (o.text || o); }).slice(0, 8) }; }) };
  };
  // What the player does: say an action, roll or hold a waiting check, or press a button on a choice card or a dialog.
  window.__swAct = function (a) {
    var S = window.__sw, w = worldState; a = a || {};
    if (a.click) {
      var root = a.click.where === "choice" ? openChoice() : document.getElementById(a.click.where); if (!root) return "refused: nothing open called " + a.click.where;
      var b = btns(root).filter(function (x) { return x.textContent.trim().indexOf(a.click.label) === 0; })[0]; if (!b) return "refused: no button " + a.click.label;
      b.click(); S.clicks = (S.clicks || []); S.clicks.push({ turn: w.turn, where: a.click.where, label: a.click.label, why: a.why || null }); return "clicked " + a.click.label;
    }
    if (busy) return "refused: a turn is in flight — read again";
    if (w.pendingCheck) {
      if (a.roll) { var chk = w.pendingCheck, rb = document.getElementById("roll-modal-roll"); S.pendingAct = { text: "Roll the waiting check: " + chk.label, kind: "roll", why: a.why || null }; if (rb && vis(rb)) rb.click(); else rollPendingCheck(); return "rolled " + chk.label; }
      if (a.hold) { var hb = document.getElementById("roll-modal-hold"); S.pendingAct = null; if (hb && vis(hb)) hb.click(); else reconsiderPendingCheck(); return "held back"; }
      return "refused: a check is waiting (" + w.pendingCheck.label + ") — send {roll:true} or {hold:true}";
    }
    if (openChoice()) return "refused: a choice card is open — answer it with {click:{where:'choice',label:'…'}}";
    if (typeof a.say !== "string" || a.say.trim().length < 3) return "refused: say what you do";
    if (campaignEnded()) return "refused: the campaign has ended";
    S.pendingAct = { text: a.say.trim(), kind: "played", why: a.why || null };
    sendAction(a.say.trim());
    return "sent";
  };
  window.__swEnd = function () { var w = worldState; if (busy) return "refused: a turn is in flight"; if (campaignEnded()) return "already ended: " + w.ended.cause + (w.denouementOwed ? " (epilogue still being written)" : " (epilogue written)"); if (!w.spineComplete) return "refused: the tale is not told yet"; var r = endingDecide("write"); return "ending asked: " + JSON.stringify(r); };
  window.__swEpilogue = function () { var w = worldState; return { ended: w.ended || null, owed: !!w.denouementOwed, busy: !!busy }; };
  window.__swStatus = function () { var S = window.__sw, w = worldState, sk = w && w.skeleton; return { label: S.label, turn: w && w.turn, log: __pt.log.length, errors: __pt.errors.length, busy: busy, acts: sk && sk.acts ? sk.acts.map(function (a) { return a.status; }).join(",") : null, spine: !!(w && w.spineComplete), ended: (w && w.ended) || null, loc: w && w.world.location, usageCalls: S.usage.filter(function (u) { return u.label === S.label; }).length, failedCalls: S.calls.filter(function (c) { return c.label === S.label && !c.ok; }).slice(-3) }; };
  window.__swDump = function () { var S = window.__sw; return JSON.stringify({ SWDUMP: 1, label: S.label, ver: APP_VERSION, model: providerModels[activeProvider] || PROVIDERS[activeProvider].defaultModel, provider: activeProvider, thinking: thinkingLevelFor(PROVIDERS[activeProvider], "turn"), run: __pt.run, log: __pt.log, errors: __pt.errors, raw: __pt.raw, clicks: S.clicks || [], refusals: (S.refusals || []).filter(function (u) { return u.label === S.label; }), usage: S.usage.filter(function (u) { return u.label === S.label; }), calls: S.calls.filter(function (u) { return u.label === S.label; }), final: { turn: worldState.turn, ended: worldState.ended || null, spineComplete: worldState.spineComplete || null, acts: (worldState.skeleton && worldState.skeleton.acts || []).map(function (a) { return { title: a.title, status: a.status, arcs: (a.arcs || []).map(function (r) { return r.status; }) }; }), quests: (worldState.questLog || []).map(function (q) { return q.title + " [" + q.status + "]"; }), usage: worldState.usage || null } }); };
  return "played driver installed";
})();
