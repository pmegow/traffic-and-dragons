// dev/sabotage-816-designer-map-full.js — proves the guards on THE FULL-SCREEN BUTTON of the Designer's Maps tab (#816): the
// row of + , - , Fit and Enlarge is gone; one icon button stands in the drawing's bottom right corner, gives the drawing
// the full width and puts it back, says which way it goes, comes with every drawing, is not the drawing (a double-click
// or a drag that starts on it does nothing to the map), rides the window's foot when the corner is below the screen, and
// stays in the drawing's own corner when the drawing is made narrower to fit. Each clause plants one regression and
// runs ITS OWN test of the Maps tab's browser suite in headless Chrome.
//   node dev/sabotage-816-designer-map-full.js
// Every clause drives Chrome through dev/cdp-browser.js; a machine without it skips them out loud.
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var P = "FAIL #806 designer maps ", CMD = ["node", ["dev/tests-806-designer-maps-browser.js"]];
var BTN = P + "the desktop: a drag moves a zoomed drawing and nothing at the fit; a double-click zooms in once and enlarges nothing; one full-screen button stands in the drawing's corner and there are no zoom buttons";
var code = [
  { label: "a drawing made afresh wears no button", find: "el.innerHTML=h;lookApply();fullButton();/* #813", replace: "el.innerHTML=h;lookApply();/* #813", mustFail: BTN },
  { label: "a drawing kept from before wears no button", find: "el.innerHTML=S.cache.html;lookApply();fullButton();return;}", replace: "el.innerHTML=S.cache.html;lookApply();return;}", mustFail: BTN },
  { label: "the button does nothing", find: 'b.setAttribute("data-mop","zoom");', replace: "", mustFail: BTN },
  { label: "the button never says how to go back", find: 'say=S.zoom?"Put the drawing back beside the table":"Give the drawing the full width";', replace: 'say="Give the drawing the full width";', mustFail: BTN },
  { label: "the button does not say whether it is pressed", find: 'b.setAttribute("aria-pressed",S.zoom?"true":"false");', replace: 'b.setAttribute("aria-pressed","false");', mustFail: BTN },
  { label: "the button has no name for a screen reader", find: 'b.setAttribute("aria-label",say);', replace: "", mustFail: BTN },
  { label: "the icon points outward both ways", find: "b.innerHTML=S.zoom?FULL_IN:FULL_OUT;", replace: "b.innerHTML=FULL_OUT;", mustFail: BTN },
  { label: "the button is a word again", find: "b.innerHTML=S.zoom?FULL_IN:FULL_OUT;", replace: 'b.textContent=S.zoom?"Beside the table":"Enlarge";', mustFail: BTN },
  { label: "the button counts as the drawing, so a double-click on it zooms", find: 'e.target.closest&&!e.target.closest(".map-full")?e.target.closest("#map-draw .map-svg"):null;', replace: 'e.target.closest?e.target.closest("#map-draw .map-svg"):null;', mustFail: BTN }
];
var style = [
  { label: "the button stands under the drawing, at its left", find: ".map-full{position:sticky;bottom:8px;margin:-40px 8px 8px auto;", replace: ".map-full{position:sticky;bottom:8px;margin:8px;", mustFail: BTN },
  { label: "enlarged, the button is below the screen", find: ".map-full{position:sticky;bottom:8px;margin:-40px 8px 8px auto;", replace: ".map-full{position:relative;margin:-40px 8px 8px auto;", mustFail: BTN },
  { label: "a drawing made narrower leaves the button at the column's edge", find: '.map-svg:has(>svg[style*="width"]){width:fit-content;margin:0 auto;}', replace: "", mustFail: BTN },
  { label: "the button is too small to press", find: "margin:-40px 8px 8px auto;width:32px;height:32px;", replace: "margin:-40px 8px 8px auto;width:12px;height:12px;", mustFail: BTN }
];
var failed = sabotage.prove({ file: "designer-map.js", skip: !chrome.path, command: CMD, only: P, cases: code });
if (!failed) failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: CMD, only: P, cases: style });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-816-designer-map-full.js", code.length + style.length, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
