// dev/sabotage-818-connect-modal.js — proves the guards on THE CONNECT DIALOG (#818): an action that needs the server asks
// through needConnection; not connected, ONE dialog says what the action is and why it needs the account, signs in on the
// click by the door pressed, and lets the action go on by itself; a failure is said in the dialog; a session the server
// no longer takes opens the same dialog; a use is a row of CONNECT_USES. Each clause plants one regression and runs ITS
// OWN test of dev/tests-818-connect-modal-browser.js in headless Chrome.
//   node dev/sabotage-818-connect-modal.js
// Every clause drives Chrome through dev/cdp-browser.js; a machine without it skips them out loud.
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var P = "FAIL #818 connect ", CMD = ["node", ["dev/tests-818-connect-modal-browser.js"]];
var CASE = P + "the owner's case: Load on a campaign this device has no copy of, not connected, opens the dialog over the picker and says why",
  DOOR = P + "a door signs in on the click, at the game's server, by the door pressed; then the load goes on by itself",
  FAILS = P + "a sign-in that fails says why in the dialog and leaves the doors; Not now and Escape close it, leave the picker and ask nothing",
  LAST = P + "the door used last comes first; a session the server no longer takes opens the same dialog, and the load goes on after a new sign-in",
  GENERAL = P + "the dialog is general: a use is a row of the table, connected it stands aside, and the other actions that need the server ask through it",
  PLAIN = P + "a campaign this device holds loads without asking; the plain Connect still ends at the picker and says a failure as before";
var ASK = 'if(!hasLocal&&!needConnection("campaign-load",function(){campLoad(id);}))return;';
var camps = [
  { label: "Load on a cloud-only campaign, not connected, says nothing", find: ASK, replace: "if(!hasLocal&&!storageAdapter.isServerMode())return;", mustFail: CASE },
  { label: "the picker is closed before the dialog asks", find: ASK, replace: 'var cm0=document.getElementById("camp-modal");if(!hasLocal&&!storageAdapter.isServerMode()&&cm0)cm0.remove();' + ASK, mustFail: CASE },
  { label: "after the sign-in the load does not go on", find: ASK, replace: 'if(!hasLocal&&!needConnection("campaign-load",function(){}))return;', mustFail: DOOR },
  { label: "a connect that was asked for ends at the picker, not at the action", find: "var done=function(){if(opts&&opts.then)opts.then(info);else showCampaignPicker();};", replace: "var done=function(){showCampaignPicker();};", mustFail: DOOR },
  { label: "the action goes on before this device's own campaigns have gone up", find: "      function onPushed(){if(--remaining<=0)done();}", replace: "      done();function onPushed(){}", mustFail: DOOR },
  { label: "a failed sign-in is not handed to the dialog", find: "if(opts&&opts.fail)opts.fail(said);else showToast(said);", replace: "showToast(said);", mustFail: FAILS },
  { label: "the plain Connect says nothing when it fails", find: "if(opts&&opts.fail)opts.fail(said);else showToast(said);", replace: "if(opts&&opts.fail)opts.fail(said);", mustFail: PLAIN },
  { label: "a 401 on the fetch opens no sign-in", find: 'if(connectDenied(err)){connectExpired("campaign-load",function(){campLoad(id);});return;}', replace: "", mustFail: LAST },
  { label: "after a new sign-in the load is not tried again", find: 'connectExpired("campaign-load",function(){campLoad(id);});return;}', replace: 'connectExpired("campaign-load",function(){});return;}', mustFail: LAST },
  { label: "Push, not connected, says nothing", find: 'if(!needConnection("campaign-push",function(){campCloudPush(id);}))return;', replace: "if(!storageAdapter.isServerMode())return;", mustFail: GENERAL },
  { label: "Pull, not connected, says nothing", find: 'if(!needConnection("campaign-pull",function(){campCloudPull(id);}))return;', replace: "if(!storageAdapter.isServerMode())return;", mustFail: GENERAL },
  { label: "removing the local copy, not connected, says nothing", find: 'if(!needConnection("campaign-evict",function(){campRemoveLocal(id);}))return;', replace: "if(!storageAdapter.isServerMode())return;", mustFail: GENERAL }
];
var modal = [
  { label: "connected, the dialog still stands in the way", find: 'if(typeof storageAdapter!=="undefined"&&storageAdapter.isServerMode())return true;\n', replace: "", mustFail: GENERAL },
  { label: "not connected, the action goes on anyway", find: "showConnectModal(use,then,false);return false;", replace: "showConnectModal(use,then,false);return true;", mustFail: CASE },
  { label: "every failed fetch is taken for a dead session", find: "return /HTTP 401/.test(String(err));", replace: "return /HTTP/.test(String(err));", mustFail: LAST },
  { label: "the door used last is not put first", find: 'if(last==="google")doors.reverse();', replace: "", mustFail: LAST },
  { label: "an expired session is called not connected", find: '(expired?"Your sign-in has expired":"Not connected")', replace: '"Not connected"', mustFail: LAST },
  { label: "the dialog does not say why", find: 'escHtml(u.why)+" "+(expired?', replace: '""+(expired?', mustFail: CASE },
  { label: "the dialog does not say what for", find: '+escHtml(u.what)+".</p>";', replace: '+"go on.</p>";', mustFail: CASE },
  { label: "a use with no row is not said on the console", find: '  console.warn("[connect] no row in CONNECT_USES for \\""+use+"\\"; the dialog says it in general words");\n', replace: "", mustFail: GENERAL },
  { label: "a row loses its own words", find: '  "library":{what:"use the character library",why:"The character library is kept with your account."}', replace: '  "library":{what:"do that",why:"That needs your account."}', mustFail: GENERAL },
  { label: "the keyboard starts on the close button", find: '  document.getElementById("cn-"+doors[0][0]).focus();', replace: "  ", mustFail: CASE },
  { label: "Not now does nothing", find: '  document.getElementById("cn-later").addEventListener("click",function(){modal.remove();});\n', replace: "", mustFail: FAILS },
  { label: "Escape does not close the dialog", find: '{maxWidth:400,z:400,closeId:"cn-x"}', replace: '{maxWidth:400,z:400,closeId:"cn-x",noEscape:true}', mustFail: FAILS },
  { label: "the dialog opens under the picker", find: '{maxWidth:400,z:400,closeId:"cn-x"}', replace: '{maxWidth:400,z:200,closeId:"cn-x"}', mustFail: CASE },
  { label: "a failure is not said in the dialog", find: 'if(open()){status.style.color="var(--dng)";status.textContent=said;}else showToast("Sign-in failed: "+said);', replace: 'if(!open())showToast("Sign-in failed: "+said);', mustFail: FAILS },
  { label: "a failure after the dialog was closed is not said", find: '}else showToast("Sign-in failed: "+said);', replace: "}", mustFail: FAILS },
  { label: "the dialog stays after a sign-in", find: 'then:function(){if(open())modal.remove();if(typeof then==="function")then();}', replace: 'then:function(){if(typeof then==="function")then();}', mustFail: DOOR },
  { label: "the action does not go on after a sign-in", find: 'then:function(){if(open())modal.remove();if(typeof then==="function")then();}', replace: "then:function(){if(open())modal.remove();}", mustFail: DOOR },
  { label: "the sign-in starts after the click, when a phone blocks the window", find: "      connectToServer(provider,{\n", replace: "      var go=function(o){setTimeout(function(){connectToServer(provider,o);},0);};go({\n", mustFail: DOOR },
  { label: "a pressed door says nothing while the window is open", find: 'status.textContent="Finish the "+label+" sign-in in the window that opened.";', replace: "", mustFail: DOOR }
];
var lib = [
  { label: "sending the party to the library, not connected, says nothing", find: 'if(!needConnection("library",uploadPartyToLibrary))return;', replace: "if(!storageAdapter.isServerMode())return;", mustFail: GENERAL },
  { label: "a library update, not connected, says nothing", find: 'if(!needConnection("library",function(){showLibraryUpdateModal(char,onApplied);}))return;', replace: "if(!storageAdapter.isServerMode())return;", mustFail: GENERAL },
  { label: "a library replace, not connected, says nothing", find: 'if(!needConnection("library",function(){showLibraryReplaceModal(char,onApplied);}))return;', replace: "if(!storageAdapter.isServerMode())return;", mustFail: GENERAL }
];
var failed = sabotage.prove({ file: "ui-campaigns.js", skip: !chrome.path, command: CMD, only: P, cases: camps });
if (!failed) failed = sabotage.prove({ file: "ui-modals.js", skip: !chrome.path, command: CMD, only: P, cases: modal });
if (!failed) failed = sabotage.prove({ file: "ui-browsers.js", skip: !chrome.path, command: CMD, only: P, cases: lib });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-818-connect-modal.js", camps.length + modal.length + lib.length, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
