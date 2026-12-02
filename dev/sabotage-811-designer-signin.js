// dev/sabotage-811-designer-signin.js — proves the guards on THE DESIGNER'S OWN SIGN-IN (#811): a page that is not signed
// in opens one dialog with the two doors wherever it used to say "sign in from the game, then reload this page"; a door
// signs in on the click through the adapter, at the game's server; a failure is said and the doors stay; the dialog fits
// a phone and sits over an open dialog. Each clause plants one regression and runs ITS OWN test in headless Chrome.
//   node dev/sabotage-811-designer-signin.js
// Every clause drives Chrome through dev/cdp-browser.js; a machine without it skips them out loud.
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var P = "FAIL #811 designer sign-in ", CMD = ["node", ["dev/tests-811-designer-signin-browser.js"]];
var LIB = P + "the library asks a page that is not signed in to sign in here: Save to My Library, Load from Library, Publish to Catalog",
  AI = P + "an AI action and a portrait ask too, when the page has no key of its own",
  DOOR = P + "a door signs in on the click, at the game's server, by the door pressed; the dialog closes, the account is read, and the library works without a reload",
  FAILS = P + "a sign-in that fails says why in the dialog and leaves the doors there",
  CLOSE = P + "Not now and Escape close it and sign nothing in",
  PHONE = P + "on a phone the dialog fits the screen, and it sits over a dialog that was already open";
var cases = [
  { label: "the library only prints a line", find: 'setStatus("Sign in to use your library.","err");designerSignIn("Your library and the Catalog are kept with your account.");', replace: 'setStatus("Sign in to use your library.","err");', mustFail: LIB },
  { label: "the library sends the author to the game and a reload again", find: 'setStatus("Sign in to use your library.","err");designerSignIn(', replace: 'setStatus("Sign in from the game, then reload this page to save to your account.","err");designerSignIn(', mustFail: LIB },
  { label: "the dialog does not say what the sign-in is for", find: '"+esc(why||"")+"</p>"', replace: '"+""+"</p>"', mustFail: LIB },
  { label: "the dialog has one door", find: "    +\"<button type='button' class='tbtn primary' id='dsi-google' style='width:100%;'>Sign in with Google</button>\"\n", replace: "", mustFail: LIB },
  { label: "an AI action only prints a line", find: 'designerSignIn("The Designer\'s AI features run through your account.");return false;}', replace: "return false;}", mustFail: AI },
  { label: "one portrait only prints a line", find: 'if(!options.quiet)designerSignIn("Portraits are drawn through your account.");return result(', replace: "return result(", mustFail: AI },
  { label: "a quiet call of a batch opens the dialog", find: 'if(!options.quiet)designerSignIn("Portraits are drawn through your account.");return result(', replace: 'designerSignIn("Portraits are drawn through your account.");return result(', mustFail: AI },
  { label: "both doors go to the adapter's default door", find: "      },provider);\n", replace: "      });\n", mustFail: DOOR },
  { label: "the page signs in at another server", find: 'var DESIGNER_SERVER_URL="https://traffic-and-dragons-server.fly.dev";', replace: 'var DESIGNER_SERVER_URL="https://tnd-server.fly.dev";', mustFail: DOOR },
  { label: "the adapter is called after the click, when a phone blocks the window", find: 'document.getElementById("dsi-"+provider).addEventListener("click",function(){', replace: 'document.getElementById("dsi-"+provider).addEventListener("click",function(){var self=this;if(!self._late){self._late=1;setTimeout(function(){self.click();},0);return;}self._late=0;', mustFail: DOOR },
  { label: "the dialog stays after a sign-in", find: "if(open())modal.remove();updateCatalogAccess();", replace: "updateCatalogAccess();", mustFail: DOOR },
  { label: "the account is not read after a sign-in", find: "if(open())modal.remove();updateCatalogAccess();", replace: "if(open())modal.remove();", mustFail: DOOR },
  { label: "a sign-in is not said", find: '        setStatus("Signed in as "+((info&&info.username)||"your account")+". Press the button again.","ok");\n', replace: "", mustFail: DOOR },
  { label: "a failure is not said in the dialog", find: 'if(open()){status.style.color="var(--dng)";status.textContent=said;}else setStatus("Sign-in failed: "+said,"err");', replace: 'if(!open())setStatus("Sign-in failed: "+said,"err");', mustFail: FAILS },
  { label: "a failure closes the doors", find: 'var said=typeof err==="string"?err:"The sign-in failed.";', replace: 'var said=typeof err==="string"?err:"The sign-in failed.";modal.remove();', mustFail: FAILS },
  { label: "a failure after the dialog was closed is not said", find: '}else setStatus("Sign-in failed: "+said,"err");', replace: "}", mustFail: FAILS },
  { label: "a failure that is not words prints an object", find: 'var said=typeof err==="string"?err:"The sign-in failed.";', replace: "var said=String(err);", mustFail: FAILS },
  { label: "Not now does nothing", find: 'z:400,boxBg:"var(--bg1)",closeId:"dsi-x"}', replace: 'z:400,boxBg:"var(--bg1)"}', mustFail: CLOSE },
  { label: "Escape does not close it", find: 'z:400,boxBg:"var(--bg1)",closeId:"dsi-x"}', replace: 'z:400,boxBg:"var(--bg1)",closeId:"dsi-x",noEscape:true}', mustFail: CLOSE },
  { label: "the dialog opens under a dialog that is already open", find: '{maxWidth:380,z:400,', replace: '{maxWidth:380,z:200,', mustFail: PHONE },
  { label: "the dialog is wider than a phone", find: '{maxWidth:380,z:400,', replace: '{maxWidth:380,boxExtra:"min-width:420px;",z:400,', mustFail: PHONE }
];
var failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: CMD, only: P, cases: cases });
if (!failed) failed = sabotage.prove({ file: "designer-portrait-batch.js", skip: !chrome.path, command: CMD, only: P, cases: [
  { label: "Render all missing portraits only prints a line", find: 'designerSignIn("Portraits are drawn through your account.");return;}', replace: "return;}", mustFail: AI }
] });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-811-designer-signin.js", cases.length + 1, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
