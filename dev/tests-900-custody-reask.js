// dev/tests-900-custody-reask.js — #900 (owner 2026-12-23): a reply whose item change the checks refuse is NEGATED WHOLE.
// Nothing of it is filed and nothing of it is read to guess what may stay. The GM is asked again ONCE, by the game, for the
// same action (the roll included), with the reason in an engine note; a second refusal leaves the turn un-played and the
// player reads one plain line. Each case builds a fresh world and runs the REAL sendAction over a scripted GM.
//   node dev/tests-900-custody-reask.js             every case
//   node dev/tests-900-custody-reask.js --only R1   the cases whose name contains the text
// ES5 throughout, matching the engine.
var assert = require("assert"), fs = require("fs"), path = require("path");
var LE = require("./load-engine.js");
var realLog = console.log, realErr = console.error;
var said = { warns: [], toasts: [], msgs: [] };
console.warn = function () { said.warns.push([].join.call(arguments, " ")); };
console.info = function () {}; console.log = function () {}; console.debug = function () {};
LE.loadEngine();
console.error = function () {};
var ROOT = path.join(__dirname, "..");
function el(id) { return { id: id || "", style: {}, className: "", innerHTML: "", textContent: "", value: "", disabled: false, children: [], parentNode: null, appendChild: function (c) { c.parentNode = this; this.children.push(c); return c; }, removeChild: function () {}, remove: function () {}, addEventListener: function () {}, setAttribute: function () {}, getAttribute: function () { return null; }, querySelector: function () { return null; }, querySelectorAll: function () { return []; }, focus: function () {}, insertAdjacentHTML: function () {} }; }
var KEPT = {};
global.document = { getElementById: function (id) { if (!KEPT[id]) KEPT[id] = el(id); return KEPT[id]; }, querySelector: function () { return null; }, querySelectorAll: function () { return []; }, createElement: function () { return el(); }, body: el(), addEventListener: function () {}, hidden: false, contains: function () { return true; } };
addMsg = function (type, html) { said.msgs.push(type + ": " + String(html)); return el(); };
showToast = function (m) { said.toasts.push(String(m)); };
syncUI = function () {}; updateAbPanel = function () {}; updateSpPanel = function () {}; reportError = function () {};
saveAll = function () { return true; }; saveCore = function () { return true; }; saveMem = function () { return true; }; saveLocal = function () { return true; };
speakNarration = function () {}; generateActions = function () {}; narrateWithSpeakers = function () {}; processPendingCompanionSheets = function () {};
if (typeof storageAdapter === "undefined") storageAdapter = { syncToServer: function () {}, syncNow: function () {} };
_attachGMErrorUI = function () { return false; };
var REAL = { callGM: (typeof callGM === "function") ? callGM : null };
function src(f) { return fs.readFileSync(path.join(ROOT, f), "utf8"); }
function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

var ACT = "I drink the potion of turning into a god.";
var BAD = "You tip the vial back and the sky splits open. [ITEM_OP:use|I999|1] [HP:+6]";
var GOOD = "You pat your belt and find no such potion; the dream of godhood passes.";
function world() {
  var ws = LE.makeTestWorld({}); migrateWorldState(ws); worldState = ws; busy = false;
  ws.turn = 9; ws.transcript = []; sessionLog = []; activeChatTab = "story";
  ws.character.inventory = ["Travel rations x3", "Cloud lamp"]; ws.character.hp = 5;
  itemRegistryAdmit(ws);
  if (typeof lastActions !== "undefined") lastActions = null;
  KEPT = {}; said.warns.length = 0; said.toasts.length = 0; said.msgs.length = 0;
  return ws;
}
/* the scripted GM: the story requests (those that carry the action) take the list in order; every other request (the small
   settle asks after a commit) gets an empty object */
function gmSays(list, seen, mark) {
  var i = 0;
  callGM = function (msg) {
    if (String(msg).indexOf(mark || ACT) < 0) return Promise.resolve("{}");
    seen.push(String(msg)); if (i >= 6) return Promise.reject(new Error("the scripted GM was asked a seventh time"));   /* a loop ends here, loudly */
    var r = list[Math.min(i, list.length - 1)]; i++; if (typeof r === "function") r = r(); return (r instanceof Error) ? Promise.reject(r) : Promise.resolve(r);
  };
}
function snap() { var ws = worldState; return JSON.stringify([ws.turn, ws.transcript, ws.character.inventory, ws.character.hp, ws.character.coin, ws.itemRegistry, sessionLog]); }
var CASES = [];
function kase(name, fn) { CASES.push({ name: name, fn: fn }); }

kase("R1: a refused item change is asked again once, by the game, and the second reply is the turn", function () {
  world(); var seen = [];
  gmSays([BAD, GOOD], seen);
  return sendAction(ACT).then(function () {
    assert.strictEqual(seen.length, 2, "the GM was asked " + seen.length + " time(s) for the action, not twice");
    assert.ok(seen[0].indexOf("ITEM CHANGE NOT FILED") < 0, "the first request already carries the correction");
    assert.ok(seen[1].indexOf("ITEM CHANGE NOT FILED") >= 0, "the second request carries no engine note: " + seen[1].slice(0, 120));
    assert.ok(seen[1].indexOf("unknown or unavailable item") >= 0, "the note does not say why the change was refused: " + seen[1].slice(0, 400));
    assert.ok(seen[1].indexOf(ACT) > seen[1].indexOf("ITEM CHANGE NOT FILED"), "the action does not follow the note");
    assert.strictEqual(worldState.turn, 10, "the turn was counted " + (worldState.turn - 9) + " time(s)");
    assert.strictEqual(worldState.character.hp, 5, "the refused reply's healing landed: " + worldState.character.hp);
    var tr = worldState.transcript;
    assert.deepStrictEqual(tr.map(function (e) { return e.r; }), ["player", "gm"], "the book holds something other than one action and one reply: " + JSON.stringify(tr.map(function (e) { return e.r; })));
    assert.ok(tr[1].x.indexOf("no such potion") >= 0 && tr[1].x.indexOf("sky splits") < 0, "the book kept the refused reply: " + tr[1].x);
    assert.strictEqual(said.msgs.filter(function (m) { return m.indexOf("player: ") === 0; }).length, 1, "the player's line is on the page more than once");
    assert.ok(!said.msgs.some(function (m) { return /GM error|Item change refused|sky splits/.test(m); }), "the page shows the refused reply or an error: " + JSON.stringify(said.msgs));
    assert.ok(!said.msgs.some(function (m) { return m.indexOf("system: ") === 0; }), "a turn that was played is followed by a failure line: " + JSON.stringify(said.msgs));
    assert.strictEqual(document.getElementById("action-input").value, "", "the action of a played turn was put back in the box");
    assert.strictEqual(busy, false, "the turn never let go");
  });
});

kase("R2: a second refusal negates the turn — nothing filed, no third request, one plain line, the action back in the box", function () {
  world(); var seen = [], before = snap();
  gmSays([BAD, BAD], seen);
  return sendAction(ACT).then(function () {
    assert.strictEqual(seen.length, 2, "the GM was asked " + seen.length + " time(s); the game asks again once and no more");
    assert.strictEqual(snap(), before, "a negated turn changed the campaign");
    var sys = said.msgs.filter(function (m) { return m.indexOf("system: ") === 0; });
    assert.strictEqual(sys.length, 1, "the player reads " + sys.length + " lines, not one: " + JSON.stringify(sys));
    assert.strictEqual(sys[0], "system: " + custodyRefusalLine("Item change refused: unknown or unavailable item I999"), "the line is not the rule's line: " + sys[0]);
    assert.ok(!/I999|GM error|Item change refused|ITEM_OP/.test(sys[0]), "the line shows the engine's own words: " + sys[0]);
    assert.ok(/Nothing was changed/.test(sys[0]) && /[Tt]ry something else/.test(sys[0]), "the line does not say the turn was not played: " + sys[0]);
    assert.ok(sys[0].indexOf("roll") < 0, "a turn with no roll speaks of one: " + sys[0]);
    assert.strictEqual(KEPT["action-input"].value, ACT, "the action was not put back in the box");
    assert.strictEqual(busy, false, "the turn never let go");
    assert.ok(said.warns.some(function (w) { return w.indexOf("refused again") >= 0 && w.indexOf("unknown or unavailable item I999") >= 0; }), "the reason of the negated turn is nowhere on the console");
  });
});

kase("R3: the roll rides the second request — a won roll is not rolled again", function () {
  world(); var seen = [], r = resolveCheck({ label: "Climb the wall", mod: 2, dc: 12 }, 15);
  worldState.transcript.push({ r: "player", t: 9, x: "I climb." });
  var badRoll = "You haul yourself over and drink deep. [ITEM_OP:use|I999|1]", goodRoll = "You haul yourself over the wall and drop into the yard.";
  gmSays([badRoll, goodRoll], seen, r.note);
  return sendAction(r.note, { silent: true, rollTag: r.diceTag }).then(function () {
    assert.strictEqual(seen.length, 2, "the roll's reply was asked for " + seen.length + " time(s)");
    assert.ok(seen[1].indexOf("ITEM CHANGE NOT FILED") >= 0 && seen[1].indexOf(r.note) >= 0, "the second request lost the note or the roll: " + seen[1].slice(0, 200));
    var tr = worldState.transcript, last = tr[tr.length - 1];
    var told = sessionLog[sessionLog.length - 1];
    assert.ok(told && told.role === "assistant" && String(told.content).indexOf(r.diceTag) === 0, "the reply the GM is shown next turn does not open with the roll's own record: " + String(told && told.content).slice(0, 120));
    assert.strictEqual(sessionLog.filter(function (m) { return m.role === "assistant"; }).length, 1, "the refused reply is in the history the GM is shown");
    assert.strictEqual(last.r, "gm");
    assert.ok(last.x.indexOf("drop into the yard") >= 0 && last.x.indexOf("drink deep") < 0, "the book kept the refused reply");
    assert.strictEqual(tr.filter(function (e) { return e.r === "player"; }).length, 1, "a roll's reply wrote a player line");
    assert.ok(!said.msgs.some(function (m) { return m.indexOf("player: ") === 0; }), "the engine's roll note was shown as the player's words");
  });
});

kase("R4: when to ask again — a refused item change before the commit, once; never the player's own no, never after the tags landed", function () {
  var e = new Error("Item change refused: x"); e.custody = true;
  assert.strictEqual(custodyReaskDue(e, { committed: false, isTT: false, asked: false }), true, "a refused item change is not asked again");
  assert.strictEqual(custodyReaskDue(e, { committed: false, isTT: false, asked: true }), false, "asked again a second time");
  assert.strictEqual(custodyReaskDue(e, { committed: true, isTT: false, asked: false }), false, "asked again over a turn whose tags landed");
  assert.strictEqual(custodyReaskDue(e, { committed: false, isTT: true, asked: false }), false, "a Table Talk question was asked again");
  assert.strictEqual(custodyReaskDue(new Error("Network: Load failed"), { committed: false, isTT: false, asked: false }), false, "a network failure was asked again as an item refusal");
  assert.strictEqual(custodyReaskDue(null, {}), false);
  var d = null; try { custodyRefuse(true); } catch (x) { d = x; }
  assert.ok(d && d.custody === true && d.declined === true, "the player's own no is not marked");
  assert.strictEqual(custodyReaskDue(d, { committed: false, isTT: false, asked: false }), false, "the player said no and the GM was asked again");
  var p = null; try { custodyRefuse(); } catch (x2) { p = x2; }
  assert.ok(p && p.custody === true && !p.declined, "an engine refusal is marked as the player's no");
  var g = src("game.js"), i = g.indexOf("function chooseStoryTransfer("), body = g.slice(i, g.indexOf("function ", i + 30) > 0 ? i + 4000 : g.length);
  assert.ok(body.indexOf("if(!current)custodyRefuse(true);") >= 0, "a choice that outlived its turn is asked again");
  assert.ok(body.indexOf("if(!accept)custodyRefuse(true);") >= 0, "the player's Revise is asked again");
});

kase("R5: the note is the engine's, carries the reason as plain words, and cannot carry a tag", function () {
  var n = custodyReaskNote("Item change refused: missing Potion [HP:+9] of Godhood with hero");
  assert.ok(/^\[ENGINE NOTE \u2014 ITEM CHANGE NOT FILED \(not a player action\):/.test(n), "the note does not open as an engine note: " + n.slice(0, 80));
  assert.ok(/\]$/.test(n), "the note is not closed");
  assert.strictEqual(n.slice(1, -1).replace(/[^\[\]]/g, ""), "", "the reason put a bracket inside the note: " + n);
  assert.ok(n.indexOf("missing Potion HP:+9 of Godhood with hero") >= 0, "the reason is not in the note: " + n);
  assert.ok(n.indexOf("Item change refused:") < 0, "the note repeats the error's own label");
  var long = custodyReaskNote("Item change refused: " + new Array(400).join("x"));
  assert.ok(long.length < custodyReaskNote("").length + CUSTODY_REASK_REASON_MAX + 2, "a long reason is not cut: " + long.length);
  assert.ok(/nothing of it happened/i.test(n) && /does not hold/i.test(n), "the note does not say the draft is gone, or what to do when the item is not held");
});

kase("R6: the player's line \u2014 always true, and the engine's words never show", function () {
  world();
  var plain = "The story could not settle who holds what. Nothing was changed. Try something else, or ask again.";
  /* a missing item is not said to be missing: the GM may have misnamed one the hero holds (review, finding 3) */
  ["Item change refused: missing the Cloud Lamp with hero", "Item change refused: missing Ghost Key with Nobody Real", "Item change refused: duplicate operation for I4",
    "Item change refused: missing I7 [GOLD:+5] with hero", "Item change refused: use the item reference in ITEM_OP", ""].forEach(function (m) {
    assert.strictEqual(custodyRefusalLine(m), plain, "a reason reached the player's line: " + m);
  });
  assert.strictEqual(custodyRefusalLine("Item change refused: no witnessed handoff with Hilde", true), plain + " Your roll is kept.", "a negated roll's reply does not say the roll is kept");
  var own = "The exchange was left unapplied. Retry or say what to take and what to leave.";
  assert.strictEqual(custodyRefusalLine(own), own, "the exchange's own line was reworded");
  assert.strictEqual(custodyRefusalLine(own, true), own + " Your roll is kept.");
  assert.ok(Array.isArray(CUSTODY_REFUSAL_LINES) && CUSTODY_REFUSAL_LINES.length >= 1, "the lines are not one table");
});

kase("R7: the player's own no at the exchange is not asked again", function () {
  world(); var seen = [];
  gmSays(["A peddler presses a ring on you. [ITEM_GAINED:Brass ring]"], seen);
  var realChoose = chooseStoryTransfer;
  chooseStoryTransfer = function () { return new Promise(function (res, rej) { try { custodyRefuse(true); } catch (e) { rej(e); } }); };
  var realPrep = prepareStoryCustody;
  prepareStoryCustody = function (t) { return { text: t, ask: ["You \u2014 Brass ring"], changes: [] }; };
  return sendAction(ACT).then(function () {
    chooseStoryTransfer = realChoose; prepareStoryCustody = realPrep;
    assert.strictEqual(seen.length, 1, "the GM was asked again after the player's own no: " + seen.length);
    assert.strictEqual(worldState.turn, 9, "a declined exchange counted a turn");
  }, function (e) { chooseStoryTransfer = realChoose; prepareStoryCustody = realPrep; throw e; });
});

kase("R8: the second ask is a whole new request \u2014 notes built fresh, the latches of the first put back, the refused exchange in no history", function () {
  world(); var seen = [], built = 0, restored = 0;
  var realNotes = buildEngineNotes, realRestore = restoreNoteLatches;
  buildEngineNotes = function () { built++; return "[ENGINE NOTE \u2014 built " + built + "]"; };
  restoreNoteLatches = function (s) { restored++; return realRestore(s); };
  gmSays([function () { document.getElementById("action-input").value = "and then I run"; return BAD; }, GOOD], seen);   /* typed while the first request was out */
  function done() { buildEngineNotes = realNotes; restoreNoteLatches = realRestore; }
  return sendAction(ACT).then(function () {
    done();
    assert.strictEqual(built, 2, "the notes were built " + built + " time(s) for two requests");
    assert.strictEqual(restored, 1, "the first request's note latches were put back " + restored + " time(s)");
    assert.ok(seen[1].indexOf("[ENGINE NOTE \u2014 ITEM CHANGE NOT FILED") === 0 && seen[1].indexOf("built 2") > 0 && seen[1].indexOf("built 2") < seen[1].indexOf(ACT), "the second request is not the note, then the fresh notes, then the action: " + seen[1].slice(0, 90));
    assert.strictEqual(document.getElementById("action-input").value, "and then I run", "the second ask wiped what the player typed meanwhile");
    assert.strictEqual(sessionLog.length, 2, "the history holds " + sessionLog.length + " entries for one turn");
    assert.ok(JSON.stringify(sessionLog).indexOf("sky splits") < 0, "the refused reply is in the history the GM is shown");
  }, function (e) { done(); throw e; });
});

function twoPlayers() {
  var ws = world();
  ws.npcs.push({ name: "Bryn", partyMember: true, isPC: true, status: "alive", charSheet: JSON.parse(JSON.stringify(ws.character)) });
  var bs = ws.npcs[ws.npcs.length - 1].charSheet; bs.name = "Bryn"; bs.inventory = ["Rope"]; delete bs.sheetVer; itemRegistryAdmit(ws);
  assert.strictEqual(playerCount(), 2, "fixture: the world does not hold two players");
  return ws;
}
kase("R9: a round of two players refused twice leaves the box empty \u2014 the round's text is never put back as one player's action", function () {
  twoPlayers(); var seen = [], box = document.getElementById("action-input");
  gmSays([BAD, BAD], seen, "I open the door");
  return sendAction("I open the door").then(function () {
    assert.strictEqual(seen.length, 0, "the round was sent before the second player spoke");
    return sendAction("I guard the rear");
  }).then(function () {
    assert.strictEqual(seen.length, 2, "the round was asked for " + seen.length + " time(s)");
    assert.strictEqual(box.value, "", "the assembled round is in the box, where Send files it as one player's action: " + JSON.stringify(box.value));
    assert.strictEqual(worldState.turn, 9);
  });
});
kase("R9: a round of two players refused once is one turn, and the second ask does not queue the round again", function () {
  twoPlayers(); var seen = [];
  gmSays([BAD, GOOD], seen, "I open the door");
  return sendAction("I open the door").then(function () { return sendAction("I guard the rear"); }).then(function () {
    assert.strictEqual(seen.length, 2, "the round was asked for " + seen.length + " time(s)");
    assert.strictEqual(worldState.turn, 10, "the round was not played once: turn " + worldState.turn);
    assert.deepStrictEqual(worldState.mpQueue || [], [], "the second ask queued the round as a player's action: " + JSON.stringify(worldState.mpQueue));
    assert.strictEqual(worldState.transcript.filter(function (e) { return e.r === "player"; }).length, 1, "the round is in the book more than once");
  });
});
kase("R10: the second ask is a story turn whatever tab the player switched to meanwhile", function () {
  world(); var seen = [];
  gmSays([function () { activeChatTab = "tabletalk"; return BAD; }, GOOD], seen);
  return sendAction(ACT).then(function () {
    activeChatTab = "story";
    assert.strictEqual(seen.length, 2);
    assert.ok(seen[1].indexOf("ITEM CHANGE NOT FILED") >= 0, "the second ask went out without its note (as a Table Talk question)");
    assert.strictEqual(worldState.turn, 10, "the second ask was not played as the turn: " + worldState.turn);
    assert.ok(!said.msgs.some(function (m) { return m.indexOf("tabletalk: ") === 0; }), "the story's reply was shown as a Table Talk answer: " + JSON.stringify(said.msgs));
    assert.deepStrictEqual(worldState.transcript.map(function (e) { return e.r; }), ["player", "gm"]);
  }, function (e) { activeChatTab = "story"; throw e; });
});
kase("R11: a second ask that dies on the network is an ordinary failed turn \u2014 and Retry sends the action without the stale note", function () {
  world(); var seen = [], before = snap();
  gmSays([BAD, new Error("Network: Load failed"), GOOD], seen);
  return sendAction(ACT).then(function () {
    assert.strictEqual(seen.length, 2);
    assert.strictEqual(snap(), before, "a failed second ask changed the campaign");
    assert.ok(said.msgs.some(function (m) { return m === "system: GM error: Network: Load failed"; }), "the network failure is not said as one: " + JSON.stringify(said.msgs));
    assert.strictEqual(document.getElementById("action-input").value, ACT, "the action was not put back");
    document.getElementById("action-input").value = "";
    retryLast(); return wait(300);
  }).then(function () {
    assert.strictEqual(seen.length, 3, "Retry did not send the action");
    assert.ok(seen[2].indexOf("ITEM CHANGE NOT FILED") < 0, "Retry carried the note of a refusal that is over");
    assert.strictEqual(worldState.turn, 10);
  });
});
kase("R12: a negated roll's reply says the roll is kept", function () {
  world(); var seen = [], r = resolveCheck({ label: "Climb the wall", mod: 2, dc: 12 }, 15);
  worldState.transcript.push({ r: "player", t: 9, x: "I climb." });
  gmSays([BAD, BAD], seen, r.note);
  return sendAction(r.note, { silent: true, rollTag: r.diceTag }).then(function () {
    var sys = said.msgs.filter(function (m) { return m.indexOf("system: ") === 0; });
    assert.strictEqual(sys.length, 1, JSON.stringify(sys));
    assert.ok(/Your roll is kept\.$/.test(sys[0]) && !/Nothing happened/.test(sys[0]), "the line misleads after a roll: " + sys[0]);
  });
});

kase("R13: a second ask that is turned away at the door leaves an ordinary failed turn \u2014 the line, the action back, the button free", function () {
  world(); var seen = [], realOwed = turnSettleOwed, btn = document.getElementById("sendbtn");
  gmSays([function () { turnSettleOwed = function () { return true; }; return BAD; }, GOOD], seen);   /* something of the last turn is owed by the time the game asks again */
  function done() { turnSettleOwed = realOwed; }
  return sendAction(ACT).then(function () {
    done();
    assert.strictEqual(seen.length, 1, "fixture: the second ask got through the door");
    var sys = said.msgs.filter(function (m) { return m.indexOf("system: ") === 0; });
    assert.strictEqual(sys.length, 1, "the player is told nothing of a turn that was not played: " + JSON.stringify(said.msgs));
    assert.strictEqual(sys[0], "system: " + custodyRefusalLine("Item change refused: unknown or unavailable item I999"));
    assert.strictEqual(document.getElementById("action-input").value, ACT, "the action was not put back");
    assert.strictEqual(btn.disabled, false, "the send button is left dead");
    assert.strictEqual(busy, false); assert.strictEqual(worldState.turn, 9);
  }, function (e) { done(); throw e; });
});
kase("R14: in Car Mode an exchange that cannot be asked is not asked of the GM again (the note could say nothing)", function () {
  world(); var seen = [], realPrep = prepareStoryCustody;
  gmSays(["A peddler presses a ring on you. [ITEM_GAINED:Brass ring]"], seen);
  prepareStoryCustody = function (t) { return { text: t, ask: ["You \u2014 Brass ring"], changes: [] }; };
  carMode = true;
  function done() { carMode = false; prepareStoryCustody = realPrep; }
  return sendAction(ACT).then(function () {
    done();
    assert.strictEqual(seen.length, 1, "the GM was asked " + seen.length + " time(s) for an exchange the car cannot put to the driver");
    assert.ok(said.msgs.some(function (m) { return m === "system: The exchange was left unapplied. Retry or say what to take and what to leave."; }), "the exchange's own line is not shown: " + JSON.stringify(said.msgs));
  }, function (e) { done(); throw e; });
});
kase("R15: the second ask repeats no notice of the first \u2014 an out-of-character action is said once, and its clock hold stands", function () {
  world(); var seen = [], act = "GM: can I drink the potion of turning into a god?";
  assert.ok(oocActionPrefix(act), "fixture: the action is not read as out of character");
  var held = null;
  gmSays([BAD, function () { held = worldState.clockHold ? worldState.clockHold.turn : null; return GOOD; }], seen, "can I drink the potion");
  return sendAction(act).then(function () {
    assert.strictEqual(seen.length, 2);
    assert.strictEqual(held, 9, "the clock is not held while the second ask is out: " + held);
    assert.strictEqual(said.toasts.filter(function (t) { return /Out-of-character/.test(t); }).length, 1, "the notice was shown " + said.toasts.filter(function (t) { return /Out-of-character/.test(t); }).length + " times");
  });
});
kase("R16: the player's own no at the exchange reads as the exchange's line, never as a GM error", function () {
  world(); var seen = [], realChoose = chooseStoryTransfer, realPrep = prepareStoryCustody;
  gmSays(["A peddler presses a ring on you. [ITEM_GAINED:Brass ring]"], seen);
  chooseStoryTransfer = function () { return new Promise(function (res, rej) { try { custodyRefuse(true); } catch (e) { rej(e); } }); };
  prepareStoryCustody = function (t) { return { text: t, ask: ["You \u2014 Brass ring"], changes: [] }; };
  function done() { chooseStoryTransfer = realChoose; prepareStoryCustody = realPrep; }
  return sendAction(ACT).then(function () {
    done();
    assert.ok(!said.msgs.some(function (m) { return /GM error/.test(m); }), "the player's own choice is called a GM error: " + JSON.stringify(said.msgs));
    assert.ok(said.msgs.some(function (m) { return m === "system: The exchange was left unapplied. Retry or say what to take and what to leave."; }));
  }, function (e) { done(); throw e; });
});

// ── runner ──────────────────────────────────────────────────────────────────────────────────────────────
var argv = process.argv.slice(2), only = argv.indexOf("--only") >= 0 ? argv[argv.indexOf("--only") + 1] : "", passed = 0, failed = 0;
var todo = CASES.filter(function (c) { return !only || c.name.indexOf(only) >= 0; });
if (!todo.length) { realErr.call(console, "--only \"" + only + "\" matched 0 tests — NOTHING ran"); process.exit(1); }
function next(i) {
  if (i >= todo.length) {
    if (failed) { realErr.call(console, "#900 custody re-ask: " + failed + " FAILED, " + passed + " passed"); process.exit(1); }
    realLog.call(console, "ALL GREEN — " + passed + " #900 custody re-ask cases"); process.exit(0);
  }
  var c = todo[i];
  function ok() { passed++; realLog.call(console, "PASS #900 " + c.name); if (REAL.callGM) callGM = REAL.callGM; next(i + 1); }
  function bad(e) { failed++; realErr.call(console, "FAIL #900 " + c.name + " — " + String((e && e.stack) || e).split("\n").slice(0, 4).join("\n    ")); if (REAL.callGM) callGM = REAL.callGM; busy = false; next(i + 1); }
  try { var r = c.fn(); if (r && typeof r.then === "function") r.then(ok, bad); else ok(); } catch (e) { bad(e); }
}
next(0);
