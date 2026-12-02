// dev/sabotage-812-designer-map-swipe.js — proves the guards on THE MAPS TAB'S TWO VIEWS ON A NARROW PAGE (#812): the
// facts or the map, the facts first, a switch above and a swipe between them (left for the map, right for the facts);
// what is not a swipe; each view keeping its place; a checker finding leading to its row. Each clause plants one
// regression and runs ITS OWN test of the Maps tab's browser suite in headless Chrome, with real touches.
//   node dev/sabotage-812-designer-map-swipe.js
// Every clause drives Chrome through dev/cdp-browser.js; a machine without it skips them out loud.
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var P = "FAIL #806 designer maps ", CMD = ["node", ["dev/tests-806-designer-maps-browser.js"]];
var VIEWS = P + "the phone: a narrow page shows the facts or the map, the facts first, with a switch between them; a wide page shows both and no switch",
  SWIPE = P + "the phone: a swipe left shows the map and a swipe right the facts",
  NOT = P + "the phone: a move that is short, slow, mostly down, two-fingered, outside the tab or in a field being typed in is not a swipe; nor is any on a wide page",
  KEEP = P + "the phone: the map opens at its top and the facts come back where they were left; a finding of the checker leads to its row in the facts";
var TYPED = 'if((el.tagName==="INPUT"||el.tagName==="TEXTAREA")&&document.activeElement===el)return;';
var code = [
  { label: "another blueprint keeps the last one's view", find: 'S.zoom=false;S.pane="facts";S.scroll={};S.slide="";}', replace: 'S.zoom=false;S.pane=S.pane||"facts";}', mustFail: VIEWS },
  { label: "a blueprint opens on the map", find: 'S.zoom=false;S.pane="facts";S.scroll={};S.slide="";}', replace: 'S.zoom=false;S.pane="map";S.scroll={};S.slide="";}', mustFail: VIEWS },
  { label: "another blueprint keeps the last one's place on the page", find: 'S.zoom=false;S.pane="facts";S.scroll={};S.slide="";}', replace: 'S.zoom=false;S.pane="facts";S.slide="";}', mustFail: KEEP },
  { label: "the switch does not say which view shows", find: "aria-selected='\"+(S.pane===\"map\")+\"'", replace: "aria-selected='false'", mustFail: VIEWS },
  { label: "the map is drawn while the facts show", find: "S.undrawn=el.offsetParent===null;if(S.undrawn)return;", replace: "S.undrawn=false;", mustFail: VIEWS },
  { label: "a page made wide shows a map that was never drawn", find: "function(){if(S.undrawn)paint();else fit();}", replace: "function(){fit();}", mustFail: VIEWS },
  { label: "the switch's buttons do nothing", find: '    if(op==="pane"){setPane(id);return;}\n', replace: "", mustFail: VIEWS },
  { label: "a swipe goes the other way", find: 'setPane(dx<0?"map":"facts");', replace: 'setPane(dx<0?"facts":"map");', mustFail: SWIPE },
  { label: "a lifted finger is not heard", find: 'root.addEventListener("touchend",swipeEnd,{passive:true});', replace: "", mustFail: SWIPE },
  { label: "the view does not come in from its side", find: '(slide?" slide-"+slide:"")', replace: '""', mustFail: SWIPE },
  { label: "a swipe cannot start on a dropdown", find: TYPED, replace: 'if(el.tagName==="INPUT"||el.tagName==="TEXTAREA"||el.tagName==="SELECT")return;', mustFail: SWIPE },
  { label: "a short move is a swipe", find: "var SWIPE_MIN=56,", replace: "var SWIPE_MIN=20,", mustFail: NOT },
  { label: "a scroll down the page is a swipe", find: "SWIPE_SLOPE=1.8,", replace: "SWIPE_SLOPE=0.5,", mustFail: NOT },
  { label: "a finger that rests is a swipe", find: "SWIPE_MS=700;", replace: "SWIPE_MS=70000;", mustFail: NOT },
  { label: "a swipe anywhere on the page is the tab's", find: '||!el.closest("#map-pane")||!narrow())return;', replace: '||!narrow())return;', mustFail: NOT },
  { label: "a swipe is taken from a field being typed in", find: TYPED, replace: "", mustFail: NOT },
  { label: "a field at rest blocks a swipe", find: TYPED, replace: 'if(el.tagName==="INPUT"||el.tagName==="TEXTAREA")return;', mustFail: NOT },
  { label: "a pinched page flips while there is more of it to the side", find: "    if(dx<0?!t.right:!t.left)return;\n", replace: "", mustFail: NOT },
  { label: "a pinched page never flips", find: "left:!vv||vv.offsetLeft<=1,", replace: "left:!vv||vv.scale<=1.01,", mustFail: NOT },
  { label: "a swipe changes the view on a wide page", find: '||!el.closest("#map-pane")||!narrow())return;', replace: '||!el.closest("#map-pane"))return;', mustFail: NOT },
  { label: "two fingers are a swipe", find: "var t=e.touches&&e.touches.length===1?e.touches[0]:null,el=e.target,vv=window.visualViewport;", replace: "var t=e.touches&&e.touches.length?e.touches[0]:null,el=e.target,vv=window.visualViewport;", mustFail: NOT },
  { label: "the facts do not come back where they were left", find: "S.scroll[S.pane]=was;", replace: "", mustFail: KEEP },
  { label: "a view first shown throws the page to its start", find: "y=Math.min(was,top);", replace: "y=0;", mustFail: KEEP },
  { label: "a finding leaves the author on the map", find: 'S.pane="facts";H.rerender();/* #812: a finding', replace: "H.rerender();/* #812: a finding", mustFail: KEEP }
];
var style = [
  { label: "the switch shows on a wide page", find: ".map-panes{display:none;}\nhtml{", replace: ".map-panes{display:flex;}\nhtml{", mustFail: VIEWS },
  { label: "a narrow page shows both views one under the other", find: "  .map-cols.pane-facts .map-side,.map-cols.pane-map .map-table{display:none;}\n", replace: "", mustFail: VIEWS },
  { label: "a sideways swipe goes back in the browser's history", find: "html{overscroll-behavior-x:none;}", replace: "html{}", mustFail: SWIPE }
];
var failed = sabotage.prove({ file: "designer-map.js", skip: !chrome.path, command: CMD, only: P, cases: code });
if (!failed) failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: CMD, only: P, cases: style });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-812-designer-map-swipe.js", code.length + style.length, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
