// dev/sabotage-877-companions-in-combat.js — proves the #877 guards guard: the one list of who fights beside the player, the
// line the combat block carries, and the panel's rows. Each clause plants one regression; the NAMED test must then fail (a
// group's `only:` runs that one test of its suite).
//   node dev/sabotage-877-companions-in-combat.js
var sabotage = require("./sabotage.js");
var SUITE = ["node", ["dev/tests-877-companions-in-combat.js"]], P = "FAIL #877 ";
var BROWSER = ["node", ["dev/tests-877-combat-allies-browser.js"]], B = "FAIL #877 browser ";
var LIST = "the panel's list: living companions with a sheet who are present",
    TOLD = "the GM's list never follows the on-screen spotlight and never names a character another player plays",
    LINE = "the GM: the combat block names who fights beside the player",
    SOLO = "the GM: a hero alone gets the block byte for byte as before",
    ROLL = "the GM: while the player rolls, the line says a reply that only asks for a roll narrates no one",
    ROWS = "the panel: one row per ally, name escaped, the bar at its share",
    PAINT = "the panel: updateCombat paints the allies under the player row";
var rc = 0;

rc |= sabotage.prove({ file: "helpers.js", command: SUITE, only: P, cases: [
  { label: "the character being played is listed beside themselves",
    find: "  for(i=0;i<list.length;i++)if(list[i].charSheet!==pc)out.push(combatAllyRow(list[i].name,list[i].charSheet));",
    replace: "  for(i=0;i<list.length;i++)out.push(combatAllyRow(list[i].name,list[i].charSheet));",
    mustFail: P + LIST },
  { label: "with the spotlight on a companion the hero drops out of the fight",
    find: "  if(hero&&pc&&pc!==hero)out.push(combatAllyRow(hero.name,hero));\n",
    replace: "",
    mustFail: P + LIST },
  { label: "a companion at 0 HP is listed as standing",
    find: "return {name:String(name||\"\"),hp:hp,maxHp:mx,down:hp<=0};}\nfunction combatCompanions(){",
    replace: "return {name:String(name||\"\"),hp:hp,maxHp:mx,down:false};}\nfunction combatCompanions(){",
    mustFail: P + LIST },
  { label: "the list reads every living companion, a split-away one included",
    find: "hero=(typeof worldState!==\"undefined\"&&worldState)?worldState.character:null,list=presentCompanions(),i;",
    replace: "hero=(typeof worldState!==\"undefined\"&&worldState)?worldState.character:null,list=livingPartyCompanions(),i;",
    mustFail: P + LIST },
  { label: "the line no longer says a downed companion is down",
    find: "parts.push(a[i].name+\" (\"+(a[i].down?\"down, \":\"\")+\"HP \"+a[i].hp+\"/\"+a[i].maxHp+\")\");",
    replace: "parts.push(a[i].name+\" (HP \"+a[i].hp+\"/\"+a[i].maxHp+\")\");",
    mustFail: P + LINE },
  { label: "the line names the companions and stops asking that they act",
    find: "each one still standing ACTS every round, in character,",
    replace: "each one is present,",
    mustFail: P + LINE },
  { label: "the line no longer points at the sheets the GM holds",
    find: "from their own sheet under PARTY MEMBER SHEETS: in the reply",
    replace: "from their own sheet: in the reply",
    mustFail: P + LINE },
  { label: "a hero alone gets a line with no one on it",
    find: "  var a=combatCompanions(),i,parts=[];if(!a.length)return \"\";",
    replace: "  var a=combatCompanions(),i,parts=[];",
    mustFail: P + SOLO },
  { label: "the line asks for narration in a reply that is only a roll request",
    find: "+((typeof playerRollsDice!==\"undefined\"&&playerRollsDice)?\" A reply that is only a [CHECK:] request narrates no one: they act in your reply to the roll.\":\"\")+\"\\n\";",
    replace: "+\"\\n\";",
    mustFail: P + ROLL },
  { label: "the GM's line reads the panel's list again: the on-screen spotlight reaches the prompt",
    find: "  var a=combatCompanions(),i,parts=[];if(!a.length)return \"\";",
    replace: "  var a=combatAllies(),i,parts=[];if(!a.length)return \"\";",
    mustFail: P + TOLD },
  { label: "a character another player plays is listed as one the GM acts for",
    find: "  for(i=0;i<list.length;i++)if(!list[i].isPC)out.push(combatAllyRow(list[i].name,list[i].charSheet));",
    replace: "  for(i=0;i<list.length;i++)out.push(combatAllyRow(list[i].name,list[i].charSheet));",
    mustFail: P + TOLD },
  { label: "a companion's name is written into the panel as markup",
    find: "+escHtml(a.name)+\" \\u2014 fighting beside you'>\"+escHtml(a.name)+\"</span>",
    replace: "+escHtml(a.name)+\" \\u2014 fighting beside you'>\"+a.name+\"</span>",
    mustFail: P + ROWS },
  { label: "a downed companion keeps a bar",
    find: "    if(a.down)h+=\"<div class='crow' style='opacity:.45'><span class='cname al'>\"+escHtml(a.name)+\"</span><span class='hpt' style='width:auto'>down</span></div>\";\n    else h+=",
    replace: "    h+=",
    mustFail: P + ROWS },
  { label: "a sheet with no maximum prints its health over zero",
    find: "<span class='hpt'>\"+a.hp+\"/\"+(a.maxHp||a.hp)+\"</span></div>\";}",
    replace: "<span class='hpt'>\"+a.hp+\"/\"+a.maxHp+\"</span></div>\";}",
    mustFail: P + ROWS }
] });

rc |= sabotage.prove({ file: "api.js", command: SUITE, only: P, cases: [
  { label: "the combat block drops the line",
    find: "+\"\\n\"+combatAlliesLine()/* #877: who fights beside the player; \"\" for a hero alone, so that block is unchanged */+\"\\n\";}",
    replace: "+\"\\n\\n\";}",
    mustFail: P + LINE }
] });

rc |= sabotage.prove({ file: "ui-panels.js", command: SUITE, only: P, cases: [
  { label: "updateCombat stops painting the allies",
    find: "  var al=document.getElementById(\"al-rows\");if(al)al.innerHTML=combatAllyRowsHtml(allies);/* #877 */\n",
    replace: "",
    mustFail: P + PAINT },
  { label: "an ally's name no longer counts toward the shared name column",
    find: "      for(_mi=0;_mi<allies.length;_mi++)_mn.push(allies[_mi].name);/* #877: an ally's bar starts where every other bar does */\n",
    replace: "",
    mustFail: P + PAINT }
] });

rc |= sabotage.prove({ file: "index.html", command: SUITE, only: P, cases: [
  { label: "the combat panel loses the place the allies are painted in",
    find: "<span class=\"hpt\" id=\"pl-hpt\">--</span></div><div id=\"al-rows\"></div></div>",
    replace: "<span class=\"hpt\" id=\"pl-hpt\">--</span></div></div>",
    mustFail: P + PAINT }
] });

// The real page: what only a layout can show.
rc |= sabotage.prove({ file: "ui-panels.js", command: BROWSER, cases: [
  { label: "in the page, a long companion name pushes its bar off the shared edge",
    find: "      for(_mi=0;_mi<allies.length;_mi++)_mn.push(allies[_mi].name);/* #877: an ally's bar starts where every other bar does */\n",
    replace: "",
    mustFail: B + "phone: every bar starts on one edge" }
] });
rc |= sabotage.prove({ file: "index.html", command: BROWSER, cases: [
  { label: "in the page, the allies are painted above the player row",
    find: "<div id=\"en-rows\"></div><div class=\"crow\"><span class=\"cname pl\" id=\"pl-name\">You</span>",
    replace: "<div id=\"en-rows\"></div><div id=\"al-rows\"></div><div class=\"crow\"><span class=\"cname pl\" id=\"pl-name\">You</span>",
    mustFail: B + "phone: the panel lists the three companions under the player row" }
] });

process.exit(rc);
