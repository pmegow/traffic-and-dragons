// dev/sabotage-911-party-portraits.js — proves the guards on #911: an engine whose edit takes several reference images
// gets the party's portraits, up to the number its fal page states; the over-cap member is by description; a party
// scene is framed as a scene; an engine without such an endpoint paints a party from words and its status names no
// other engine. Each clause plants one regression and runs ITS OWN test.
//   node dev/sabotage-911-party-portraits.js
var sabotage = require("./sabotage.js");
var P = "FAIL #911 ", CMD = ["node", ["dev/tests-911-party-portraits.js"]];
var EVERY = P + "every engine whose edit takes several images composes the party from portraits, up to the number its page states",
  FRAME = P + "a party scene on such an engine is framed as a scene, not as the portraits it was given",
  PAST = P + "the member past the number, or without a portrait, is painted from the description and the legend says so",
  WORDS = P + "an engine with no such endpoint paints a party from words, and the status names no other engine",
  SLOW = P + "the slow engines keep the queue for a seeded render, and no engine of the table is left on words",
  SOLO = P + "a scene with no companions is seeded as before on every engine";
var failed = 0;
failed += sabotage.prove({ file: "globals.js", command: CMD, only: P, cases: [
  { label: "Nano Banana 3 paints a party from words again", find: "   img2img:{endpoint:\"google/nano-banana-3/edit\",multiSeed:true,partyRefs:true,", replace: "   img2img:{endpoint:\"google/nano-banana-3/edit\",multiSeed:true,", mustFail: EVERY },
  { label: "GPT Image 2 paints a party from words again", find: "   img2img:{endpoint:\"openai/gpt-image-2/edit\",multiSeed:true,partyRefs:true,maxSeeds:16,", replace: "   img2img:{endpoint:\"openai/gpt-image-2/edit\",multiSeed:true,maxSeeds:16,", mustFail: EVERY },
  { label: "Seedream is handed more references than its page takes", find: "multiSeed:true,partyRefs:true,maxSeeds:10,", replace: "multiSeed:true,partyRefs:true,", mustFail: EVERY },
  { label: "Nano Banana 2 loses the number its page states", find: "multiSeed:true,partyRefs:true,maxSeeds:14,", replace: "multiSeed:true,partyRefs:true,", mustFail: EVERY },
  { label: "Grok is handed a fourth reference", find: "multiSeed:true,partyRefs:true,maxSeeds:3,", replace: "multiSeed:true,partyRefs:true,maxSeeds:4,", mustFail: EVERY },
  { label: "Flare paints a party from words again", find: "   img2img:{endpoint:\"openai/gpt-image-2.5/flare/edit\",multiSeed:true,partyRefs:true,maxSeeds:16,", replace: "   img2img:{endpoint:\"openai/gpt-image-2.5/flare/edit\",multiSeed:true,maxSeeds:16,", mustFail: EVERY },
  { label: "Sunburst is handed a seventeenth reference", find: "   img2img:{endpoint:\"openai/gpt-image-2.6/sunburst/edit\",multiSeed:true,partyRefs:true,maxSeeds:16,", replace: "   img2img:{endpoint:\"openai/gpt-image-2.6/sunburst/edit\",multiSeed:true,partyRefs:true,maxSeeds:17,", mustFail: EVERY },
  { label: "Qwen goes back to an edit the party is not sent to", find: "   img2img:{endpoint:\"fal-ai/qwen-image-edit-2511\",multiSeed:true,partyRefs:true,", replace: "   img2img:{endpoint:\"fal-ai/qwen-image-edit-2511\",multiSeed:true,", mustFail: EVERY },
  { label: "Qwen's edit follows the portraits' frame", find: "image_size:\"landscape_4_3\",num_inference_steps:28,guidance_scale:4.5,num_images:1};}}}", replace: "num_inference_steps:28,guidance_scale:4.5,num_images:1};}}}", mustFail: FRAME },
  { label: "Flare's seeded render leaves the queue", find: "label:\"GPT Image 2.5 Flare\",slow:true,", replace: "label:\"GPT Image 2.5 Flare\",", mustFail: SLOW },
  { label: "Sunburst's edit states a quality the text entry does not", find: "            body:function(p,imgUrl){return {prompt:p,image_urls:(Array.isArray(imgUrl)?imgUrl:[imgUrl]),image_size:\"landscape_4_3\",num_images:1};}}},\n  {id:\"xai/grok-imagine-image\"", replace: "            body:function(p,imgUrl){return {prompt:p,image_urls:(Array.isArray(imgUrl)?imgUrl:[imgUrl]),image_size:\"landscape_4_3\",quality:\"medium\",num_images:1};}}},\n  {id:\"xai/grok-imagine-image\"", mustFail: SLOW },
  { label: "GPT Image 2's edit follows the portraits' frame", find: "image_size:\"landscape_4_3\",quality:\"medium\",num_images:1};}}},", replace: "quality:\"medium\",num_images:1};}}},", mustFail: FRAME }
] });
failed += sabotage.prove({ file: "game.js", command: CMD, only: P, cases: [
  { label: "every engine is seeded with the party, a single-image one too", find: "  if(party&&party.length&&!(mdlCfg&&mdlCfg.img2img&&mdlCfg.img2img.partyRefs))return {urls:[],names:[],omitted:[],textOnly:true};", replace: "", mustFail: WORDS },
  { label: "the cap is not applied at collection", find: "    if(cpo&&urls.length<cap){urls.push(cpo);names.push(party[pj].name);}", replace: "    if(cpo){urls.push(cpo);names.push(party[pj].name);}", mustFail: EVERY },
  { label: "a member with no portrait is not said to be by description", find: "    else if(multi)omitted.push(party[pj].name);", replace: "", mustFail: PAST },
  { label: "the player's portrait is not seeded", find: "  if(character.portrait){urls.push(character.portrait);names.push(character.name||\"the protagonist\");}", replace: "", mustFail: SOLO }
] });
failed += sabotage.prove({ file: "helpers.js", command: CMD, only: P, cases: [
  { label: "the status names another engine again", find: "(text-only — \"+label+\" takes no party portraits)…\";", replace: "(text-only — only Nano Banana 2 composes a party from portraits)…\";", mustFail: WORDS },
  { label: "the status does not name who is by description", find: "(om.length?\" — \"+om.join(\", \")+\" by description\":\"\")", replace: "\"\"", mustFail: PAST }
] });
process.exit(failed ? 1 : 0);
