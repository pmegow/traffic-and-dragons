// dev/sabotage-819-render-others.js — proves the guards on THE OTHERS IN A RENDER (#819): a character who is in the scene
// and not of the party is described to the painter's writer from their own record (the sheet, else the form they are
// in, else the words the story calls them by); only the living who are in the scene now, or whom a past frame's prose
// names; labelled as the player knows them; at most four; and a scene with nobody else asks what it asked before.
// Each clause plants one regression in game.js and runs ITS OWN test of dev/tests-819-render-others.js.
//   node dev/sabotage-819-render-others.js
var sabotage = require("./sabotage.js");
var P = "FAIL #819 ", CMD = ["node", ["dev/tests-819-render-others.js"]];
var CASE = P + "the owner's case: a character in the scene with a sheet of her own, not of the party, is described from that sheet",
  WHO = P + "only those in the scene now, alive, and not already listed with the party",
  SOURCE = P + "with no sheet: the form they are in, never the other one; else the words the story calls them by; else nothing",
  NAME = P + "a character whose name the story has not given is labelled as the player knows them",
  CAP = P + "at most four, the ones seen most lately first; a long description is cut at a word",
  PAST = P + "a past frame: the ones its own prose names, whoever stands in the scene now",
  WIRED = P + "the render hands them over on both paths, read before the wait for the writer";
var failed = sabotage.prove({ file: "game.js", command: CMD, only: P, cases: [
  { label: "the request leaves the others out", find: '    +(others&&others.length?"Others in the scene, not of the party — paint each one the scene has in view, describe each exactly as written, do not invent appearance: "+others.join("; ")+". ":"")/* #819 */\n', replace: "", mustFail: CASE },
  { label: "the live render does not hand them over", find: "buildSceneRenderRequest(c,party,w,undefined,others,adultMode);", replace: "buildSceneRenderRequest(c,party,w,undefined,undefined,adultMode);", mustFail: WIRED },
  { label: "a past frame's render does not hand them over", find: "weatherInProse:ctx.weatherInProse},others,adultMode):", replace: "weatherInProse:ctx.weatherInProse},undefined,adultMode):", mustFail: WIRED },
  { label: "a sheet's look is not read", find: "  if(cs&&(cs.appear||cs.mark)){", replace: "  if(false){", mustFail: CASE },
  { label: "the sheet's mark is dropped", find: '(cs.cls?" "+cs.cls:"")+(cs.appear?", "+cs.appear:"")+(cs.mark?", "+cs.mark:"")+(typeof', replace: '(cs.cls?" "+cs.cls:"")+(cs.appear?", "+cs.appear:"")+(typeof', mustFail: CASE },
  { label: "a sheet with no look on it blocks the other sources", find: "  if(cs&&(cs.appear||cs.mark)){", replace: "  if(cs){", mustFail: SOURCE },
  { label: "one who is not in the scene is painted", find: 'if(hist?!renderNamedInProse(n.name,low):!(typeof scenePresentNow==="function"&&scenePresentNow(n.name)))continue;', replace: "if(hist&&!renderNamedInProse(n.name,low))continue;", mustFail: WHO },
  { label: "the dead are painted", find: "    if(!n||!n.name||npcIsDead(n))continue;\n", replace: "    if(!n||!n.name)continue;\n", mustFail: WHO },
  { label: "a party member is listed twice", find: "    if(n.partyMember&&n.charSheet)continue;", replace: "    ", mustFail: WHO },
  { label: "the form a character is NOT in is described", find: 'view=(form&&typeof formView==="function")?formView(n,form):null;', replace: 'view={desc:n.desc||""};', mustFail: SOURCE },
  { label: "the words the story calls them by are not used", find: '    else if(n.seenAs&&String(n.seenAs).trim())out=label+(gw?", "+gw:"")+", whom the story describes as: "+String(n.seenAs).trim();\n', replace: "", mustFail: SOURCE },
  { label: "she and he are swapped", find: '/^she/.test(p)?"female":/^he/.test(p)?"male":', replace: '/^she/.test(p)?"male":/^he/.test(p)?"female":', mustFail: SOURCE },
  { label: "one with nothing on record is handed over as an empty line", find: "    t=renderOtherText(n);if(!t)continue;", replace: "    t=renderOtherText(n);", mustFail: SOURCE },
  { label: "a name the story has not given is written into the prompt", find: 'label=(typeof npcShownName==="function")?npcShownName(n.name):n.name,', replace: "label=n.name,", mustFail: NAME },
  { label: "any number of others are handed over", find: "var RENDER_OTHERS_MAX=4,RENDER_OTHER_CHARS=700;", replace: "var RENDER_OTHERS_MAX=40,RENDER_OTHER_CHARS=700;", mustFail: CAP },
  { label: "the roster's order decides, not who was seen last", find: "return b.seen-a.seen||a.at-b.at;", replace: "return a.at-b.at;", mustFail: CAP },
  { label: "a long description is handed over whole", find: "  if(out.length>RENDER_OTHER_CHARS){", replace: "  if(false){", mustFail: CAP },
  { label: "a past frame paints whoever is here now", find: "hist=!!(ctx&&!ctx.live),low=", replace: "hist=false,low=", mustFail: PAST },
  { label: "a first name in a past frame's prose is not a mention", find: "  return low.indexOf(nm.toLowerCase())>=0||(first.length>2&&", replace: "  return low.indexOf(nm.toLowerCase())>=0||(false&&", mustFail: PAST }
] });
process.exit(failed ? 1 : 0);
