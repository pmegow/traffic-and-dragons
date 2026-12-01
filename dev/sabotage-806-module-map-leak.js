// dev/sabotage-806-module-map-leak.js — proves the leak test over everything of step 5 of the game side of a module's
// map (#806, DOC/DESIGN_806_module_maps_in_play.md, section 12 rows 1, 12 and 16): each clause PLANTS A LEAK (the GM's
// lines in a request that is not the GM's turn, a hidden name in a note, a latch, a record, the cached half) and the
// test must catch it. A leak test that cannot fail proves nothing.
//   node dev/sabotage-806-module-map-leak.js
var sabotage = require("./sabotage.js");
var P = "FAIL #806 map leak ", CMD = ["node", ["dev/tests-806-module-map-leak.js"]];
var T1 = P + "every request that is not the GM's own turn: the reader of the narration, the direction ask, the ground ask, the item filing, the summarizer, the story so far and Table Talk are sent no hidden name",
  T2 = P + "the GM's own turn is local: it holds the hidden names of the place the party stands in and of no other place, in the half that is not cached; the engine's notes and the reroll note hold none",
  T3 = P + "the memory tiers and the engine's own words: the long-term memory, the retrieval over it, the story so far's basis and the note latches hold no hidden name";
var L = `((typeof moduleMapGmLines==="function"&&moduleMapGmLines())?moduleMapGmLines().block:"")`;
var directions = [{ label: "the direction ask is sent the GM's lines", find: `return {system:ATLAS_DIRECTIONS_PROMPT,user:`, replace: `return {system:ATLAS_DIRECTIONS_PROMPT+` + L + `,user:`, mustFail: T1 }];
var ground = [{ label: "the ground ask is sent the GM's lines", find: `return {system:ATLAS_GROUND_PROMPT,user:`, replace: `return {system:ATLAS_GROUND_PROMPT+` + L + `,user:`, mustFail: T1 }];
var items = [{ label: "the item filing is sent the GM's lines", find: `return {system:itemKindPrompt(),user:`, replace: `return {system:itemKindPrompt()+` + L + `,user:`, mustFail: T1 }];
var discovery = [{ label: "the reader of the narration is sent the GM's lines", find: `text=await callGM(JSON.stringify(source.payload),ATLAS_DISCOVERY_PROMPT,1200,null,options);`, replace: `text=await callGM(JSON.stringify(source.payload),ATLAS_DISCOVERY_PROMPT+` + L + `,1200,null,options);`, mustFail: T1 }];
var memoryFile = [{ label: "the summarizer is sent the GM's lines", find: `try{resp=await callGM(_ec.prompt,EXTRACT_SYS,2000,null,{kind:"summarize",noHistory:true});/* the extraction prompt already`, replace: `try{resp=await callGM(_ec.prompt,EXTRACT_SYS+` + L + `,2000,null,{kind:"summarize",noHistory:true});/* the extraction prompt already`, mustFail: T1 }];
var game = [{ label: "the story so far is sent the GM's lines", find: `var resp=await callGM(synopsisPrompt(basis),SYNOPSIS_SYS,700,null,{noHistory:true,kind:"synopsis"});`, replace: `var resp=await callGM(synopsisPrompt(basis),SYNOPSIS_SYS+` + L + `,700,null,{noHistory:true,kind:"synopsis"});`, mustFail: T1 }];
var api = [
  { label: "Table Talk reads the GM's map prompt, not the player's block", find: `atlasKnowledgeActive())return atlasKnowledgePlayerBlock();`, replace: `atlasKnowledgeActive())return atlasKnowledgePrompt();`, mustFail: T1 },
  { label: "the GM's lines ride the cached half", find: `  return {stable:stable,volatile:volatile_};`, replace: `  return {stable:stable+` + L + `,volatile:volatile_};`, mustFail: T2 }
];
var store = [
  { label: "the GM is told the things of every place", find: `    t=map.things[i];if(t.place!==P)continue;\n    V.things.push(entry(`, replace: `    t=map.things[i];if(false)continue;\n    V.things.push(entry(`, mustFail: T2 },
  { label: "the correction names the thing by the map's own name", find: `moduleMapSlipNoted(opts.gm,{id:D,label:c.label,wrote:stated,map:mapB});`, replace: `moduleMapSlipNoted(opts.gm,{id:D,label:T.name[D],wrote:stated,map:mapB});`, mustFail: T2 },
  { label: "the note's latch keeps the map's own name beside the label", find: `      if(n<=MODULE_MAP_SLIP_NOTES)carry.push({label:s.label,wrote:s.wrote,map:s.map});`, replace: `      if(n<=MODULE_MAP_SLIP_NOTES)carry.push({label:s.label,wrote:s.wrote,map:s.map,of:store.map.things.filter(function(t){return t.id===s.id;}).map(function(t){return t.name;})[0]});`, mustFail: T3 },
  { label: "a thing revealed by its handle is filed under the map's own name", find: `    c.proposalKind="module:"+D+(opts.mark?" mark":"");\n`, replace: `    c.proposalKind="module:"+D+(opts.mark?" mark":"");if(!opts.mark)c.label=T.name[D];\n`, mustFail: T3 }
];
var failed = sabotage.prove({ file: "atlas-directions.js", command: CMD, only: P, cases: directions });
failed += sabotage.prove({ file: "atlas-ground.js", command: CMD, only: P, cases: ground });
failed += sabotage.prove({ file: "item-kinds.js", command: CMD, only: P, cases: items });
failed += sabotage.prove({ file: "atlas-discovery.js", command: CMD, only: P, cases: discovery });
failed += sabotage.prove({ file: "memory.js", command: CMD, only: P, cases: memoryFile });
failed += sabotage.prove({ file: "game.js", command: CMD, only: P, cases: game });
failed += sabotage.prove({ file: "api.js", command: CMD, only: P, cases: api });
failed += sabotage.prove({ file: "module-map-play.js", command: CMD, only: P, cases: store });
process.exit(failed ? 1 : 0);
