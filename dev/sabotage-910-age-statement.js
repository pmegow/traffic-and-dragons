// dev/sabotage-910-age-statement.js — proves the guards on THE AGE STATEMENT (#910): the statement is owed only on the
// server's explicit no; a refused turn says so in its own words; a picture on the operator's account waits for it and
// a player on their own key is untouched; the adapter posts it in so many words and takes only a confirmation for a
// yes; the sign-up page goes nowhere without it, records it for an account that has none, and says a failure; the
// game's dialog asks only the account that owes it, waits for the box, says a failure and closes on a yes.
// Each clause plants one regression and runs ITS OWN test.
//   node dev/sabotage-910-age-statement.js
var sabotage = require("./sabotage.js");
var P = "FAIL #910 age ", CMD = ["node", ["dev/tests-910-age-statement.js"]];
var OWED = P + "the statement is owed only on an explicit no from the server",
  TURN = P + "a turn refused for the statement is said in its own words, never as a missing subscription or a sign-in",
  WAITS = P + "a picture on the operator's account waits for the statement: no request leaves, the player is asked",
  SENT = P + "a picture is sent as before for an account that has made it, a server that predates it, and a player on their own key",
  ADAPTER = P + "the adapter posts the statement in so many words, takes only a confirmation for a yes, and asks after every account readout",
  S_NONE = P + "sign-up: without the statement nothing goes on, and the page says why",
  S_RECORD = P + "sign-up: an account with no statement on the server has it recorded before it is shown as requested or ready",
  S_FAIL = P + "sign-up: a statement that could not be recorded is said, and the account is not shown as ready",
  S_SAME = P + "sign-up: an account that has made it, and a server that predates it, are shown as before with nothing sent",
  S_OUT = P + "sign-up: signing out clears the statement, so another account makes its own";
var B = "FAIL #818 connect ", BCMD = ["node", ["dev/tests-818-connect-modal-browser.js"]];
var D_ASK = B + "#910 the age dialog: an account with no statement is asked; Continue waits for the box; the answer is posted and the dialog goes",
  D_FAIL = B + "#910 the age dialog: an answer that could not be saved is said in the dialog, which stays open for another try",
  D_WHO = B + "#910 the age dialog: nobody else is asked; Not now closes it and the next ask opens it again; it fits a phone";
var failed = 0;
failed += sabotage.prove({ file: "helpers.js", command: CMD, only: P, cases: [
  { label: "a server that sends no field is read as a no", find: "function ageStatementOwed(acct){return !!(acct&&acct.ageConfirmed===false);}", replace: "function ageStatementOwed(acct){return !!(acct&&!acct.ageConfirmed);}", mustFail: OWED },
  { label: "the statement is never owed", find: "function ageStatementOwed(acct){return !!(acct&&acct.ageConfirmed===false);}", replace: "function ageStatementOwed(acct){return false;}", mustFail: OWED }
] });
failed += sabotage.prove({ file: "api.js", command: CMD, only: P, cases: [
  { label: "a turn refused for the statement is said as a missing subscription", find: "  if(r===\"age\")return AGE_REFUSAL_TEXT;", replace: "  if(false)return AGE_REFUSAL_TEXT;", mustFail: TURN },
  { label: "a picture is sent without the statement", find: "  var _age=ageRefusalIfOwed();if(_age)return Promise.reject(_age);\n", replace: "", mustFail: WAITS },
  { label: "a queued picture is sent without the statement", find: "  var _age=ageRefusalIfOwed();if(_age)throw _age;/* #910 */\n", replace: "", mustFail: WAITS },
  { label: "the refusal does not open the dialog", find: "  if(typeof ageStatementAsk===\"function\")ageStatementAsk();\n  return new Error(AGE_REFUSAL_TEXT);", replace: "  return new Error(AGE_REFUSAL_TEXT);", mustFail: WAITS },
  { label: "a player on their own key is refused too", find: "  if(!(falViaServer()&&typeof serverAccount!==\"undefined\"&&ageStatementOwed(serverAccount)))return null;", replace: "  if(!(typeof serverAccount!==\"undefined\"&&ageStatementOwed(serverAccount)))return null;", mustFail: SENT }
] });
failed += sabotage.prove({ file: "storage-adapter.js", command: CMD, only: P, cases: [
  { label: "the statement is posted without its words", find: "_apiJson(\"/api/account/age\", \"POST\", { adult: true }, function(err, data) {", replace: "_apiJson(\"/api/account/age\", \"POST\", {}, function(err, data) {", mustFail: ADAPTER },
  { label: "any reply is taken for a yes", find: "      if (!err && !(data && data.ageConfirmed === true)) err = \"the server did not confirm the statement\";\n", replace: "", mustFail: ADAPTER },
  { label: "an account readout no longer asks", find: "      if (!err && data && typeof ageStatementAsk === \"function\") ageStatementAsk(); // #910", replace: "      // #910", mustFail: ADAPTER },
  { label: "the adapter does not export the call", find: "    confirmAge:            confirmAge,           // #910: POST the age statement\n", replace: "", mustFail: ADAPTER }
] });
failed += sabotage.prove({ file: "signup.html", command: CMD, only: P, cases: [
  { label: "sign-up goes on without the statement", find: "    if(!$(\"signup-adult\").checked){view(\"invite\");", replace: "    if(false){view(\"invite\");", mustFail: S_NONE },
  { label: "the box arrives ticked", find: "<input id=\"signup-adult\" type=\"checkbox\">", replace: "<input id=\"signup-adult\" type=\"checkbox\" checked>", mustFail: S_NONE },
  { label: "the statement is not recorded for an account that has none", find: "      if(info.ageConfirmed===false){recordAge(info);return;}\n", replace: "", mustFail: S_RECORD },
  { label: "a failed record shows the account as ready", find: "      if(err){view(\"recovery\");status(\"Could not record that you are 18 or older: \"", replace: "      if(err){show(info);status(\"Could not record that you are 18 or older: \"", mustFail: S_FAIL },
  { label: "a failed record is not said", find: "status(\"Could not record that you are 18 or older: \"+err+\". Try again or sign out to choose an account.\",true);return;}", replace: "return;}", mustFail: S_FAIL },
  { label: "a server that predates the statement is sent one", find: "      if(info.ageConfirmed===false){recordAge(info);return;}", replace: "      if(info.ageConfirmed!==true){recordAge(info);return;}", mustFail: S_SAME },
  { label: "the statement survives a sign-out", find: "$(\"signup-adult\").checked=false;/* #910: another account makes its own statement */", replace: "", mustFail: S_OUT }
] });
failed += sabotage.prove({ file: "ui-modals.js", command: BCMD, only: B, cases: [
  { label: "Continue is live before the box is ticked", find: "opacity:.45;' disabled>Continue</button>", replace: "opacity:.45;'>Continue</button>", mustFail: D_ASK },
  { label: "a yes leaves the dialog open", find: "      if(open())modal.remove();\n      showToast(\"Thank you. You can keep playing.\");", replace: "      showToast(\"Thank you. You can keep playing.\");", mustFail: D_ASK },
  { label: "a failure is not said in the dialog", find: "status.style.color=\"var(--dng)\";status.textContent=said;}else showToast(said);", replace: "}else showToast(said);", mustFail: D_FAIL },
  { label: "every account is asked", find: "  if(typeof serverAccount===\"undefined\"||!ageStatementOwed(serverAccount))return false;", replace: "  if(typeof serverAccount===\"undefined\"||!serverAccount)return false;", mustFail: D_WHO },
  { label: "Not now does nothing", find: "  document.getElementById(\"ag-later\").addEventListener(\"click\",function(){modal.remove();});", replace: "  document.getElementById(\"ag-later\").addEventListener(\"click\",function(){});", mustFail: D_WHO }
] });
process.exit(failed ? 1 : 0);
