// dev/sabotage-810-home-parcel.js — proves the guards on PLAY FROM THE HOME SHELF (#810): the blueprint goes to the game as a
// parcel in IndexedDB (blueprint-designer-parcel.js), the game reads it ONCE before its start-up looks at the hand-offs
// (homeParcelStage, ui-browsers.js, awaited by init with a time limit) and the readers then work in step. Each clause
// plants one regression; a clause on the readers runs ITS OWN test of dev/tests-810-home-parcel.js (a second each), and a
// clause on the wiring between the pages runs the drafts browser suite, whose Play check must then FAIL.
//   node dev/sabotage-810-home-parcel.js
// The four clauses on the wiring drive Chrome through dev/cdp-browser.js; a machine without it skips them out loud.
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var UNIT = ["node", ["dev/tests-810-home-parcel.js"]], PRE = "FAIL #810 home parcel ";
var STAGE = PRE + "the parcel is read once before start-up: staged when it is there, and start-up goes on when there is none, when the store refuses, and when it never answers",
  TAKE = PRE + "the wizard takes a staged parcel as it takes a hand-off in the small store: validated, applied once, and cleared in the page and in both stores",
  LATER = PRE + "of a parcel and a hand-off in the small store, the later one counts",
  OFFER = PRE + "with a campaign saved, a staged parcel is offered by its name; Continue clears it everywhere, and Start takes it",
  WIRING = PRE + "the wiring: start-up waits for the parcel before it reads the hand-offs; the Home shelf sends a parcel first; the game loads the file before its reader",
  PLAY = "FAIL #810 Play: a blueprint too large for the small store goes from the Home shelf to the game's wizard whole";
var failed = sabotage.prove({ file: "ui-browsers.js", command: UNIT, only: PRE, cases: [
  { label: "a store that never answers holds start-up for ever", find: "    },HOME_PARCEL_WAIT_MS);", replace: "    },HOME_PARCEL_WAIT_MS*1e6);", mustFail: STAGE },
  { label: "a store that did not answer in time is not said", find: 'console.warn("[home] the large store did not answer in "+HOME_PARCEL_WAIT_MS+" ms; a blueprint sent from the Home shelf, if there is one, is looked for again at the next opening");', replace: "", mustFail: STAGE },
  { label: "the limit a player waits is longer", find: "var HOME_PARCEL_WAIT_MS=1500,_homeParcels={};", replace: "var HOME_PARCEL_WAIT_MS=15000,_homeParcels={};", mustFail: STAGE },
  { label: "what is not a record with a blueprint is staged", find: 'if(v&&typeof v==="object"&&v.bp&&typeof v.bp==="object")_homeParcels[k]=v;', replace: "if(v)_homeParcels[k]=v;", mustFail: STAGE },
  { label: "a large store that refuses is not said", find: 'function(e){console.warn("[home] the large store could not be read for a blueprint from the Home shelf: "+((e&&e.message)||e));}', replace: "function(e){}", mustFail: STAGE },
  { label: "a page whose parcel file did not load cannot start", find: 'if(typeof BlueprintParcel==="undefined")return Promise.resolve(false);', replace: "", mustFail: STAGE },
  { label: "a hand-off in the small store always wins over a parcel", find: "if(parcel&&!(small&&small.at>parcel.at))return {has:true,rec:parcel,raw:null,err:null};", replace: "if(parcel&&!small)return {has:true,rec:parcel,raw:null,err:null};", mustFail: LATER },
  { label: "a parcel always wins over a later hand-off in the small store", find: "if(parcel&&!(small&&small.at>parcel.at))return {has:true,rec:parcel,raw:null,err:null};", replace: "if(parcel)return {has:true,rec:parcel,raw:null,err:null};", mustFail: LATER },
  { label: "a parcel that was taken stays staged in the page", find: "  delete _homeParcels[key];", replace: "", mustFail: TAKE },
  { label: "a parcel that was taken is not cleared from the large store", find: "BlueprintParcel.create().remove(key,parcel.at).catch(", replace: "Promise.resolve().catch(", mustFail: TAKE },
  { label: "the large store is emptied whichever parcel it holds", find: "BlueprintParcel.create().remove(key,parcel.at).catch(", replace: "BlueprintParcel.create().remove(key).catch(", mustFail: TAKE },
  { label: "a large store that cannot be cleared is not said", find: 'console.warn("[home] could not clear the "+what+" from the large store — it may be offered again: "+((e&&e.message)||e));', replace: "", mustFail: TAKE },
  { label: "the small store is not cleared when a hand-off is taken", find: "  try{localStorage.removeItem(key);}catch(e){", replace: "  try{}catch(e){", mustFail: TAKE },
  { label: "the wizard takes a hand-off without clearing it", find: '  homePendingClear(HOME_PENDING_BP_K,"blueprint handoff");\n  var rec=got.rec', replace: "  var rec=got.rec", mustFail: TAKE },
  { label: "the wizard does not look at a staged parcel", find: "  var got=homePendingRead(HOME_PENDING_BP_K);", replace: '  var got=homePendingRead("-"+HOME_PENDING_BP_K);', mustFail: TAKE },
  { label: "a staged parcel is not offered beside a saved campaign", find: "    var got=homePendingRead(kinds[i][1]);", replace: '    var got=homePendingRead("-"+kinds[i][1]);', mustFail: OFFER },
  { label: "Continue leaves the blueprint to be offered again", find: 'homePendingClear(HOME_PENDING_QS_K,"quick-start handoff");homePendingClear(HOME_PENDING_BP_K,"blueprint handoff");', replace: 'homePendingClear(HOME_PENDING_QS_K,"quick-start handoff");', mustFail: OFFER }
] });
if (!failed) failed = sabotage.prove({ file: "sw.js", command: UNIT, only: PRE, cases: [
  { label: "the game does not have the parcel file offline", find: '  "/blueprint-designer-parcel.js",\n', replace: "", mustFail: WIRING }
] });
if (!failed) failed = sabotage.prove({ file: "ui-boot.js", skip: !chrome.path, command: ["node", ["dev/tests-725-designer-drafts-browser.js"]], cases: [
  { label: "start-up reads the hand-offs without waiting for the parcel", find: 'if(typeof homeParcelStage==="function")homeParcelStage().then(go);else go();', replace: "go();", mustFail: PLAY }
] });
if (!failed) failed = sabotage.prove({ file: "index.html", skip: !chrome.path, command: ["node", ["dev/tests-725-designer-drafts-browser.js"]], cases: [
  { label: "the game does not load the parcel file", find: '<script src="blueprint-designer-parcel.js"></script>\n', replace: "", mustFail: PLAY }
] });
if (!failed) failed = sabotage.prove({ file: "home.html", skip: !chrome.path, command: ["node", ["dev/tests-725-designer-drafts-browser.js"]], cases: [
  { label: "Play sends the blueprint to the Designer's slot", find: "game:{slot:HOME_PENDING_BP_K,", replace: "game:{slot:BPD_INCOMING_K,", mustFail: PLAY },
  { label: "Play does not open the game", find: 'game:{slot:HOME_PENDING_BP_K,page:"index.html",', replace: 'game:{slot:HOME_PENDING_BP_K,page:"home.html",', mustFail: PLAY }
] });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-810-home-parcel.js", 4, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
