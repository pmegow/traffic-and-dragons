// dev/sabotage-878-lasting-appearance.js — proves the #878 guards guard: the lasting-features rule keeps its teeth, both
// model-written sheet requests carry it, and the Distinguishing Mark stays editable on a live sheet. Each clause plants one
// regression; the NAMED test of dev/tests-878-lasting-appearance.js must then fail (the group's `only:` runs that one test).
//   node dev/sabotage-878-lasting-appearance.js
var sabotage = require("./sabotage.js");
var SUITE = ["node", ["dev/tests-878-lasting-appearance.js"]], P = "FAIL #878 ";
var rc = 0;

rc |= sabotage.prove({ file: "api.js", command: SUITE, only: P, cases: [
  { label: "the rule no longer says a mark must be permanent",
    find: "complexion, apparent age, and PERMANENT marks (an old scar,",
    replace: "complexion, apparent age, and marks (a scar,",
    mustFail: P + "the rule: lasting features only" },
  { label: "the rule no longer names a fresh wound as a passing condition",
    find: "no fresh wound, blood, bandage, bruise, burn, illness, exhaustion, dirt, mood, pose or expression,",
    replace: "no dirt, pose or expression,",
    mustFail: P + "the rule: lasting features only" },
  { label: "a wound just taken may be written as the distinguishing mark",
    find: " A wound this character has just taken is not a distinguishing mark;",
    replace: " ",
    mustFail: P + "the rule: lasting features only" },
  { label: "with nothing permanent known the model is left to invent a mark",
    find: " when nothing permanent is known, \\\"mark\\\" is an empty string.",
    replace: "",
    mustFail: P + "the rule: lasting features only" }
] });

rc |= sabotage.prove({ file: "game.js", command: SUITE, only: P, cases: [
  { label: "the companion sheet request loses the rule",
    find: "    +SHEET_LASTING_RULE+\"\\n\"/* #878 */\n",
    replace: "    +\"\\n\"\n",
    mustFail: P + "the companion sheet request carries the rule" }
] });

rc |= sabotage.prove({ file: "ui-sheets.js", command: SUITE, only: P, cases: [
  { label: "the Generate sheet request loses the rule",
    find: "    +SHEET_LASTING_RULE+\"\\n\"/* #878: the events above are the hour's; the two appearance fields are for good */\n",
    replace: "",
    mustFail: P + "the Generate sheet request carries the rule" },
  { label: "the appearance field asks for a full description of the moment again",
    find: "\"appear\":\"lasting physical description, 2-3 sentences\"",
    replace: "\"appear\":\"full physical description\"",
    mustFail: P + "the Generate sheet request carries the rule" },
  { label: "the mark field asks for any distinguishing mark again",
    find: "\"mark\":\"a PERMANENT distinguishing mark or empty string\"",
    replace: "\"mark\":\"distinguishing mark or empty string\"",
    mustFail: P + "the Generate sheet request carries the rule" },
  { label: "the mark leaves the table of fields a live sheet edits",
    find: "  appear:{label:\"Appearance\",cls:\"cs-appear\",noun:\"appearance\",rows:4},\n  mark:{label:\"Distinguishing Mark\",cls:\"cs-mark\",noun:\"distinguishing mark\",rows:2}\n",
    replace: "  appear:{label:\"Appearance\",cls:\"cs-appear\",noun:\"appearance\",rows:4}\n",
    mustFail: P + "the sheet edits its text fields through one table" },
  { label: "a live sheet shows the mark as plain text again (no Edit)",
    find: "+((invOwner!=null)?csKv(CS_TEXT_EDITS.mark.label,\"<span class='cs-mark'>\"+csTextViewHtml(c,\"mark\")+\"</span>\"):(c.mark?csKv(\"Distinguishing Mark\",escHtml(c.mark)):\"\"))",
    replace: "+(c.mark?csKv(\"Distinguishing Mark\",escHtml(c.mark)):\"\")",
    mustFail: P + "the sheet edits its text fields through one table" }
] });

/* The starting health of a new sheet (owner 2026-12-15). */
var SUM = P + "health: the story says how hurt they are", MATE = P + "health: a companion's new sheet starts", GEN = P + "health: the Generate sheet request asks the word";
rc |= sabotage.prove({ file: "api.js", command: SUITE, only: P, cases: [
  { label: "a wounded character starts whole", find: "wounded:0.6,", replace: "wounded:1,", mustFail: SUM },
  { label: "a dying character can start at zero", find: "  return Math.max(1,Math.floor(mx*SHEET_HEALTH_SHARE[k]));", replace: "  return Math.floor(mx*SHEET_HEALTH_SHARE[k]);", mustFail: SUM },
  { label: "an answer that is none of the four words passes in silence", find: "console.warn(\"[sheet] the health answered", replace: "void(\"[sheet] the health answered", mustFail: SUM },
  { label: "an inherited name is read as a word of the table", find: "if(!Object.prototype.hasOwnProperty.call(SHEET_HEALTH_SHARE,k)){", replace: "if(!(k in SHEET_HEALTH_SHARE)){", mustFail: SUM }
] });
rc |= sabotage.prove({ file: "game.js", command: SUITE, only: P, cases: [
  { label: "the companion request is not told what the word means", find: "    +SHEET_HEALTH_RULE+\"\\n\"\n", replace: "", mustFail: MATE },
  { label: "the events reach the companion request as objects again", find: "  var ev=(mem.events||[]).map(function(x){return typeof x===\"string\"?x:(x&&x.note)?(x.turn!=null?\"Turn \"+x.turn+\": \":\"\")+x.note:\"\";}).filter(Boolean).slice(-8)", replace: "  var ev=(mem.events||[]).slice(-8)", mustFail: P + "the companion request is sent what happened" },
  { label: "a long past cuts off the newest event", find: "  while(ev.length>1&&ev.join(\"; \").length>1500)ev.shift();", replace: "  ", mustFail: P + "the companion request is sent what happened" },
  { label: "a companion always starts at full health", find: "  s.hp=sheetHealthHp(raw.health,s.maxHp);", replace: "  s.hp=s.maxHp;", mustFail: MATE }
] });
rc |= sabotage.prove({ file: "ui-sheets.js", command: SUITE, only: P, cases: [
  { label: "the Generate sheet request is not told what the word means", find: "    +SHEET_HEALTH_RULE+\"\\n\"\n", replace: "", mustFail: GEN },
  { label: "the word stays on the generated sheet", find: "delete sheet.health;", replace: "", mustFail: GEN },
  { label: "the model is asked for a number again", find: "+'\"maxHp\":20,\"health\"", replace: "+'\"hp\":20,\"maxHp\":20,\"health\"", mustFail: GEN }
] });

process.exit(rc);
