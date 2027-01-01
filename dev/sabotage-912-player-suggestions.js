// dev/sabotage-912-player-suggestions.js — proves every #912 guard is real: Player-Eyes-Only firewall in
// suggestions.js, Option 3B fastModel routing (never Haiku on Anthropic), retired in-band [SUGGEST:],
// retired Button 4 accept rung, combat buy gate, and Button 4 masking/disclosure suppression.
//   node dev/sabotage-912-player-suggestions.js
var sabotage = require("./sabotage.js");
var CMD = ["node", ["dev/tests-912-player-suggestions.js"]];
var code = 0;
function prove(file, cases) { if (!code) code = sabotage.prove({ file: file, command: CMD, cases: cases }); }

prove("suggestions.js", [
  { label: "offered quests leak into ACTIVE QUESTS",
    find: "if(!q||q.status!==\"active\"||!q.title)continue;",
    replace: "if(!q||!q.title)continue;",
    mustFail: "leaks ZERO GM-private canaries" },
  { label: "unidentified item powers leak by bypassing itemKnownDetails/identified check",
    find: "var known=(typeof itemKnownDetails===\"function\"&&typeof itemDetails===\"function\")?itemKnownDetails(itemDetails(r)):null;\n    if(known&&known.identified&&known.effect){",
    replace: "var known=(typeof itemDetails===\"function\")?itemDetails(r):null;\n    if(known&&known.effect){",
    mustFail: "leaks ZERO GM-private canaries" },
  { label: "present NPCs leak ungiven true name instead of npcShownName",
    find: "presNpcs.push((typeof npcShownName===\"function\")?npcShownName(pn.name):_psMask(pn.name));",
    replace: "presNpcs.push(pn.name);",
    mustFail: "leaks ZERO GM-private canaries" },
  { label: "disguised combat foe leaks true name instead of foePublicName",
    find: "var fnm=(typeof foePublicName===\"function\")?foePublicName(fo):_psMask(fo.name);",
    replace: "var fnm=fo.name;",
    mustFail: "leaks ZERO GM-private canaries" },
  { label: "blueprint node description leaks into geography block",
    find: "if(curNode&&curNode.items instanceof Array){",
    replace: "if(curNode&&curNode.description)gLines.push(curNode.description);\n  if(curNode&&curNode.items instanceof Array){",
    mustFail: "leaks ZERO GM-private canaries" },
  { label: "unconfirmed knowledge facts leak into Known facts",
    find: "if(!h||(h.state!==\"confirmed\"&&h.state!==\"suspected\"))continue;",
    replace: "if(!h)continue;",
    mustFail: "leaks ZERO GM-private canaries" },
  { label: "synopsis skips publicRecapText spoiler gate",
    find: "if(typeof publicRecapText===\"function\")synTxt=publicRecapText(synTxt);",
    replace: "",
    mustFail: "leaks ZERO GM-private canaries" }
]);

prove("globals.js", [
  { label: "Anthropic fastModel routes to Haiku (violates owner ruling)",
    find: "fastModel:null, // #912 (owner ruling 2027-01-01): never Haiku — stay on active Claude model for Player-Eyes-Only suggestions",
    replace: "fastModel:\"claude-haiku-4-5\",",
    mustFail: "fastModelFor (3B)" },
  { label: "Gemini fastModel cleared (Helium/Neon would pay full price for suggestions)",
    find: "fastModel:\"gemini-3.8-flash\", // #912 (3B): Player-Eyes-Only suggestions stay on 3.8-flash even when GM is Helium/Neon",
    replace: "fastModel:null,",
    mustFail: "fastModelFor (3B)" },
  { label: "OpenAI fastModel cleared",
    find: "fastModel:\"gpt-5.6-luna\", // #912 (3B): Player-Eyes-Only suggestions use luna ($0.20/$1.20, 25× under sol)",
    replace: "fastModel:null,",
    mustFail: "fastModelFor (3B)" },
  { label: "suggestInband defaults back to true",
    find: "var suggestInband=false;",
    replace: "var suggestInband=true;",
    mustFail: "in-band [SUGGEST:] is retired" }
]);

prove("game.js", [
  { label: "Button 4 accept rung returns",
    find: "  /* #6 D1: the village rung (a resident call or a commons look-in).",
    replace: "  var _q912=worldState.questLog||[];for(i=0;i<_q912.length;i++)if(_q912[i]&&_q912[i].status===\"offered\")return {kind:\"accept\",text:\"Accept the offer: \"+_q912[i].title+\".\"};\n  /* #6 D1: the village rung (a resident call or a commons look-in).",
    mustFail: "engineFourthAction: accept rung is retired" },
  { label: "Button 4 buy rung leaks during combat",
    find: "  if(!worldState.combat&&!(_tk&&_tk.tradeOnlyInShops)&&(c.coin||0)>0&&memory&&memory.map&&worldState.world&&worldState.world.location){",
    replace: "  if(!(_tk&&_tk.tradeOnlyInShops)&&(c.coin||0)>0&&memory&&memory.map&&worldState.world&&worldState.world.location){",
    mustFail: "engineFourthAction: accept rung is retired" },
  { label: "generateActions ignores fastModelFor() and passes null",
    find: "var resp=await callGM(_preq.user,_preq.system,_ptok,fastModelFor(),{noHistory:true,kind:\"actions\"});",
    replace: "var resp=await callGM(_preq.user,_preq.system,_ptok,null,{noHistory:true,kind:\"actions\"});",
    mustFail: "generateActions uses Player-Eyes-Only" },
  { label: "Button 4 skips disclosureRisk suppression",
    find: "if(typeof disclosureRisk===\"function\"&&disclosureRisk(\"[SUGGEST:\"+_fat+\"]\")){",
    replace: "if(false){",
    mustFail: "generateActions uses Player-Eyes-Only" },
  { label: "Button 4 skips nameMaskText masking",
    find: "var _fat=punctuateAction(typeof nameMaskText===\"function\"?nameMaskText(_fa.text):_fa.text);",
    replace: "var _fat=punctuateAction(_fa.text);",
    mustFail: "generateActions uses Player-Eyes-Only" }
]);

prove("ui-modals.js", [
  { label: "loadSuggestInband forces suggestInband back to true",
    find: "function loadSuggestInband(){suggestInband=false;",
    replace: "function loadSuggestInband(){suggestInband=true;",
    mustFail: "in-band [SUGGEST:] is retired" }
]);

process.exit(code);
