// dev/sabotage-810-blueprint-parcel.js — proves the guards on THE PARCEL (#810): the Home shelf hands a blueprint to the
// Designer through IndexedDB (blueprint-designer-parcel.js), because localStorage has no room for a blueprint with portraits
// beside the campaigns' saves. A blueprint too large for the small store arrives whole; a hand-off that fails says its
// size and each store's own answer and does not leave the page; the Designer takes the later of two hand-offs, never
// replaces an unsaved draft without asking, and clears only the parcel it took. Each clause plants one regression in
// home.html, blueprint-designer.html, blueprint-designer-autosave.js or blueprint-designer-parcel.js; the named check of the
// drafts browser suite must then FAIL (the suite stops at its first failure, so each clause runs it whole: 16 seconds).
//   node dev/sabotage-810-blueprint-parcel.js
// Every clause drives Chrome through dev/cdp-browser.js; a machine without it skips the battery out loud.
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var CMD = ["node", ["dev/tests-725-designer-drafts-browser.js"]];
var A = "FAIL #810 a blueprint too large for the small store goes from the Home shelf to the Designer whole, and is cleared once it is safe",
  B = "FAIL #810 when neither store takes the blueprint the Home shelf says its size and what each store answered, and stays where it is",
  C = "FAIL #810 where the large store cannot be used and the small one has room, the small store carries the blueprint",
  D = "FAIL #810 a parcel is emptied only while it is still the one that was read; a store that cannot be read is said and the draft opens",
  E = "FAIL #810 a parcel does not replace an unsaved draft without asking, and the later of two hand-offs is the one taken";
var failed = sabotage.prove({ file: "home.html", skip: !chrome.path, command: CMD, cases: [
  { label: "the blueprint goes through the small store, as before", find: 'return (typeof BlueprintParcel!=="undefined"?BlueprintParcel.create().put(send.slot,payload):Promise.reject(new Error("the parcel file did not load"))).then(function(){', replace: 'return Promise.reject(new Error("no parcel")).then(function(){', mustFail: A },
  { label: "the page guesses at the reason", find: '+hwhy(parcelError)+". Its small store answered: "+hwhy(e)+"', replace: '+"unknown"+". Its small store answered: "+"unknown"+"', mustFail: B },
  { label: "the page does not say how large the blueprint is", find: '(text?" ("+hsize(text.length)+")":"")', replace: '""', mustFail: B },
  { label: "the page leaves although nothing was handed over", find: "return {ok:false,parcel:hwhy(parcelError),small:hwhy(e)};", replace: "go();return {ok:false,parcel:hwhy(parcelError),small:hwhy(e)};", mustFail: B },
  { label: "a failed hand-off is not shown as an error", find: '+". "+send.instead,true);', replace: '+". "+send.instead);', mustFail: B },
  { label: "the small store is not tried where the large one cannot be used", find: "try{text=JSON.stringify(payload);localStorage.setItem(send.slot,text);}", replace: 'try{text=JSON.stringify(payload);throw new Error("not tried");}', mustFail: B },
  { label: "a hand-off through the small store does not open the Designer", find: 'go();return {ok:true,by:"small store"};', replace: 'return {ok:true,by:"small store"};', mustFail: C },
  { label: "a hand-off to the game that fails speaks of the Designer", find: 'could:"Could not hand",to:"the game",', replace: 'could:"Could not pass",to:"the Designer",', mustFail: B },
  { label: "a failed hand-off does not say what to do instead", find: 'instead:"Open the Designer and use File, then Load from Library / Catalog."', replace: 'instead:""', mustFail: B },
  { label: "Open in designer sends the blueprint to the game\'s slot", find: "designer:{slot:BPD_INCOMING_K,", replace: "designer:{slot:HOME_PENDING_BP_K,", mustFail: A },
  { label: "the Home shelf does not load the parcel file", find: '<script src="blueprint-designer-parcel.js"></script>', replace: "", mustFail: A },
  { label: "a Home shelf whose parcel file did not load does nothing", find: ':Promise.reject(new Error("the parcel file did not load"))).then(function(){', replace: ':new Promise(function(){})).then(function(){', mustFail: C }
] });
if (!failed) failed = sabotage.prove({ file: "blueprint-designer-autosave.js", skip: !chrome.path, command: CMD, cases: [
  { label: "the Designer opens its draft without looking for a parcel", find: "readDesignerIncoming().then(function(){return store.load(", replace: "Promise.resolve().then(function(){return store.load(", mustFail: A }
] });
if (!failed) failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: CMD, cases: [
  { label: "a hand-off in the small store always wins over the parcel", find: "if(!ignoreIncoming&&_incomingParcel&&(!small||!(small.at>_incomingParcel.at))){", replace: "if(!ignoreIncoming&&_incomingParcel&&!small){", mustFail: A },
  { label: "the parcel always wins over a later hand-off in the small store", find: "if(!ignoreIncoming&&_incomingParcel&&(!small||!(small.at>_incomingParcel.at))){", replace: "if(!ignoreIncoming&&_incomingParcel){", mustFail: E },
  { label: "the parcel that was taken is never cleared", find: "BlueprintParcel.create().remove(BPD_INCOMING_K,taken.at).catch(", replace: "Promise.resolve().catch(", mustFail: A },
  { label: "a parcel store that cannot be read is not said", find: '_incomingParcelProblem="A blueprint sent from the Home shelf could not be looked for: "+(e&&e.message||e)+". Your working draft is open.";', replace: "", mustFail: D },
  { label: "the page does not load the parcel file", find: '<script src="blueprint-designer-parcel.js"></script>\n<script src="blueprint-designer-drafts.js"></script>', replace: '<script src="blueprint-designer-drafts.js"></script>', mustFail: A },
  { label: "a Designer whose parcel file did not load does not open its draft", find: 'console.warn("[designer incoming] blueprint-designer-parcel.js did not load");', replace: 'throw new Error("no parcel file");', mustFail: D }
] });
if (!failed) failed = sabotage.prove({ file: "blueprint-designer-parcel.js", skip: !chrome.path, command: CMD, cases: [
  { label: "a parcel is emptied whichever one was read", find: "if(v!==undefined&&(at===undefined||(v&&v.at===at))){store.delete(slot);answer(true);}else answer(false);", replace: "if(v!==undefined){store.delete(slot);answer(true);}else answer(false);", mustFail: D },
  { label: "an empty slot answers nothing at all", find: "answer(r.result===undefined?null:r.result);", replace: "answer(r.result);", mustFail: A },
  { label: "a parcel with no slot is stored", find: 'if(!slotOk(slot))return Promise.reject(new Error("a parcel needs a slot"));\n        return run(idb,"readwrite",function(store){store.put(value,slot);});', replace: 'return run(idb,"readwrite",function(store){store.put(value,slot);});', mustFail: D },
  { label: "a parcel is said to be stored before it is", find: "tx.oncomplete=function(){close();resolve(out);};", replace: "resolve(out);tx.oncomplete=function(){close();};", mustFail: A },
  { label: "remove always says it emptied the slot", find: "store.delete(slot);answer(true);}else answer(false);", replace: "store.delete(slot);answer(true);}else answer(true);", mustFail: D }
] });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-810-blueprint-parcel.js", 24, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
