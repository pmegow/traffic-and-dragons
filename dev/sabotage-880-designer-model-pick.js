// dev/sabotage-880-designer-model-pick.js — proves the guards of the Designer's model choice (#880): the three models,
// their names and order, one choice for both pickers, and what a kept pick that is no longer offered becomes.
//   node dev/sabotage-880-designer-model-pick.js
var sabotage = require("./sabotage.js"), rc = 0;
var unit = ["node", ["dev/tests-blueprint-models.js"]], browser = ["node", ["dev/tests-880-designer-model-pick-browser.js"]];
var NAMES = "the three are offered in the owner's order under the owner's names (#880)",
  KEPT = "a kept pick that is no longer offered goes to the same maker's model, never the game's provider's (#880)",
  REFUSE = "the picker refuses a model that is not offered and changes nothing (#880)";
var P = "FAIL #880 designer model pick ";
var B1 = P + "the dialog offers Neon, Fable5.2 and Astra6.3, in that order, and so does the File menu",
  B2 = P + "a pick in the dialog is the model the next request goes to, shows in the File menu and is kept",
  B3 = P + "a kept pick that is no longer offered goes to the same maker's model, and the phone shows the picker whole";
rc |= sabotage.prove({ file: "blueprint-designer.html", command: unit, cases: [
  { label: "Neon is sent to the older Gemini model", find: "gemini:{models:[\"gemini-4-neon\"]", replace: "gemini:{models:[\"gemini-3.8-flash\"]", mustFail: NAMES },
  { label: "Astra6.3 is sent to Astra 6", find: "models:[\"gpt-6.3-astra\"],", replace: "models:[\"gpt-6-astra\"],", mustFail: NAMES },
  { label: "a picker shows the model's id for its name", find: "+\"'>\"+esc(ch[i].name)+\"</option>\";", replace: "+\"'>\"+esc(ch[i].model)+\"</option>\";", mustFail: NAMES },
  { label: "Neon is called by another name", find: "{\"gemini-4-neon\":\"Neon\",", replace: "{\"gemini-4-neon\":\"Gemini 4\",", mustFail: NAMES },
  { label: "a name is read off the table's prototype", find: "return Object.prototype.hasOwnProperty.call(DESIGNER_MODEL_NAMES,model)?DESIGNER_MODEL_NAMES[model]:model;", replace: "return DESIGNER_MODEL_NAMES[model]||model;", mustFail: NAMES },
  { label: "a retired pick falls to the game's provider", find: "!designerPickModel(maker+\"|\"+mine,false)&&", replace: "", mustFail: KEPT },
  { label: "restoring a pick writes it", find: "if(kept!==false){", replace: "if(true){", mustFail: KEPT },
  { label: "the picker takes a model that is not offered", find: "  if(!hit)return false;\n  if(s)s.value=value;", replace: "  if(!hit)hit={provider:value.split(\"|\")[0],name:value,model:value};\n  if(s)s.value=value;", mustFail: REFUSE },
  { label: "a pick does not move the provider", find: "activeProvider=hit.provider; // in-memory only", replace: "// in-memory only", mustFail: REFUSE }
] });
rc |= sabotage.prove({ file: "designer-assistant-ui.js", command: browser, only: P, cases: [
  { label: "the dialog has no picker", find: "+'<label class=\"assistant-model\" for=\"ask-model\">Model<select id=\"ask-model\">'+llmOptionsHtml()+'</select></label></div>'", replace: "+'<label class=\"assistant-model\" for=\"ask-model\">Model<select id=\"ask-model\"></select></label></div>'", mustFail: B1 },
  { label: "the dialog opens on its first model, whatever is in use", find: "  modelPick.value=menuPick?menuPick.value:'';\n", replace: "", mustFail: B2 },
  { label: "a pick in the dialog changes nothing", find: "modelPick.addEventListener('change',function(){designerPickModel(modelPick.value);});", replace: "", mustFail: B2 }
] });
rc |= sabotage.prove({ file: "blueprint-designer.html", command: browser, only: P, cases: [
  { label: "a pick in the File menu does not reach the open dialog", find: "  if(other)other.value=value;\n", replace: "", mustFail: B2 },
  { label: "a pick is not kept for the next visit", find: "    try{localStorage.setItem(LLM_PICK_K,value);}catch(e){}\n    setStatus(\"Designer LLM: \"+hit.name", replace: "    setStatus(\"Designer LLM: \"+hit.name", mustFail: B2 },
  { label: "the page does not say which model was picked", find: "    setStatus(\"Designer LLM: \"+hit.name+\" (\"+hit.model+\")\",\"\");\n", replace: "", mustFail: B2 },
  { label: "the picker drops under Send", find: ".assistant-model{margin-left:auto;display:flex;", replace: ".assistant-model{flex-basis:100%;display:flex;", mustFail: B1 },
  { label: "Astra 6 kept from before goes to Neon", find: "!designerPickModel(maker+\"|\"+mine,false)&&", replace: "", mustFail: B3 }
] });
process.exit(rc ? 1 : 0);
