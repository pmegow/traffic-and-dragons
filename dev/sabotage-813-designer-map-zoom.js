// dev/sabotage-813-designer-map-zoom.js — proves the guards on THE DRAWING'S ZOOM AND PAN in the Designer's Maps tab (#813):
// the wheel over the drawing zooms toward the pointer and keeps the page still, and is the page's off the drawing and
// at the fit; a drag moves a zoomed drawing; a double-click zooms once and enlarges nothing; Enlarge is a button; two
// fingers zoom the drawing and never the page; one finger moves a zoomed drawing and is no swipe; there is no ceiling
// short of 100,000 times; the zoom is kept across a redraw and dropped for another section, view or blueprint.
// Each clause plants one regression and runs ITS OWN test of the Maps tab's browser suite in headless Chrome, with the
// wheel, the mouse and the fingers sent as real input.
//   node dev/sabotage-813-designer-map-zoom.js
// Every clause drives Chrome through dev/cdp-browser.js; a machine without it skips them out loud.
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var P = "FAIL #806 designer maps ", CMD = ["node", ["dev/tests-806-designer-maps-browser.js"]];
var WHEEL = P + "the desktop: the wheel over the drawing zooms toward the pointer and the page stays; off the drawing, and at the fit turned the other way, the wheel is the page's",
  MOUSE = P + "the desktop: a drag moves a zoomed drawing and nothing at the fit; a double-click zooms in once and enlarges nothing; Enlarge, + , - and Fit are buttons",
  KEPT = P + "the zoom has no ceiling short of 100,000 times and stays on the sheet; it is kept while the facts are edited, and dropped for another section, the other view or another blueprint",
  TOUCH = P + "the phone: two fingers on the drawing zoom and move it, and the page is not pinched; one finger moves a zoomed drawing and flips nothing; at the fit one finger still swipes";
var code = [
  { label: "the wheel is not heard", find: 'root.addEventListener("wheel",lookWheel,{passive:false});', replace: "", mustFail: WHEEL },
  { label: "the wheel zooms and the page scrolls with it", find: "    e.preventDefault();lookZoom(e.clientX,e.clientY,f);\n", replace: "    lookZoom(e.clientX,e.clientY,f);\n", mustFail: WHEEL },
  { label: "the wheel zooms about the middle, not the pointer", find: "    e.preventDefault();lookZoom(e.clientX,e.clientY,f);\n", replace: "    e.preventDefault();lookStep(f);\n", mustFail: WHEEL },
  { label: "the wheel forward makes the drawing smaller", find: "f=Math.exp(-d*(e.ctrlKey?LOOK_PINCH:LOOK_WHEEL));", replace: "f=Math.exp(d*(e.ctrlKey?LOOK_PINCH:LOOK_WHEEL));", mustFail: WHEEL },
  { label: "the wheel anywhere on the page zooms the drawing", find: "    var d,f;\n    if(!onDrawing(e))return;\n", replace: "    var d,f;\n", mustFail: WHEEL },
  { label: "at the fit the wheel back is swallowed", find: "    if(f<1&&!S.look)return;/* at the fit", replace: "    /* at the fit", mustFail: WHEEL },
  { label: "a trackpad's pinch zooms a hair", find: "LOOK_WHEEL=0.0016,LOOK_PINCH=0.01;", replace: "LOOK_WHEEL=0.0016,LOOK_PINCH=0.0016;", mustFail: WHEEL },
  { label: "zooming out leaves a drawing smaller than its frame", find: "if(!(L.k>1.0001)){S.look=null;", replace: "if(!(L.k>0.2)){S.look=null;", mustFail: WHEEL },
  { label: "a press on the drawing is not heard", find: 'root.addEventListener("mousedown",lookDown);', replace: "", mustFail: MOUSE },
  { label: "the drawing does not follow the mouse", find: 'window.addEventListener("mousemove",lookDrag);', replace: "", mustFail: MOUSE },
  { label: "the drawing moves against the hand", find: "L=S.look;L.cx-=dx/r.width*(b.w/L.k);L.cy-=dy/r.height*(b.h/L.k);lookApply();", replace: "L=S.look;L.cx+=dx/r.width*(b.w/L.k);L.cy+=dy/r.height*(b.h/L.k);lookApply();", mustFail: MOUSE },
  { label: "a drag carries the window off the sheet", find: "L.cx=Math.min(b.x+b.w-w/2,Math.max(b.x+w/2,L.cx));L.cy=Math.min(b.y+b.h-h/2,Math.max(b.y+h/2,L.cy));", replace: "", mustFail: MOUSE },
  { label: "the drawing goes on following a mouse that was let go", find: 'window.addEventListener("mouseup",function(){S.drag=null;});', replace: "", mustFail: MOUSE },
  { label: "a double-click does nothing", find: 'root.addEventListener("dblclick",lookDouble);', replace: "", mustFail: MOUSE },
  { label: "a double-click zooms twice over", find: "if(lookOpen(e))return;lookZoom(e.clientX,e.clientY,2);}", replace: "if(lookOpen(e))return;lookZoom(e.clientX,e.clientY,4);}", mustFail: MOUSE },
  { label: "a click on the drawing enlarges it again", find: "+\"<div class='map-draw' id='map-draw'><div class='empty'>Drawing&hellip;</div></div></div>\";", replace: "+\"<div class='map-draw' id='map-draw' data-mop='zoom'><div class='empty'>Drawing&hellip;</div></div></div>\";", mustFail: MOUSE },
  { label: "+ does nothing", find: '    if(op==="lookin"){lookStep(LOOK_STEP);return;}\n', replace: "", mustFail: MOUSE },
  { label: "- zooms in", find: 'if(op==="lookout"){lookStep(1/LOOK_STEP);return;}', replace: 'if(op==="lookout"){lookStep(LOOK_STEP);return;}', mustFail: MOUSE },
  { label: "Fit leaves the zoom", find: 'if(op==="lookfit"){S.look=null;lookApply();return;}', replace: 'if(op==="lookfit"){lookApply();return;}', mustFail: MOUSE },
  { label: "the Enlarge button does not say which way it goes", find: '+(S.zoom?"Beside the table":"Enlarge")+', replace: '+"Enlarge"+', mustFail: MOUSE },
  { label: "the zoom stops at a browser's five times", find: "var LOOK_MAX=100000,", replace: "var LOOK_MAX=5,", mustFail: KEPT },
  { label: "the zoom has no ceiling at all", find: "k=Math.min(LOOK_MAX,L.k*f);", replace: "k=L.k*f;", mustFail: KEPT },
  { label: "a drawing shown again loses its zoom (nothing changed)", find: "el.innerHTML=S.cache.html;lookApply();return;}", replace: "el.innerHTML=S.cache.html;return;}", mustFail: KEPT },
  { label: "a drawing made again loses its zoom (a fresh draw)", find: "el.innerHTML=h;lookApply();/* #813", replace: "el.innerHTML=h;/* #813", mustFail: KEPT },
  { label: "another section is opened at the last one's zoom", find: 'function lookNow(b){var L=S.look&&S.look.key===lookKey()?S.look:null;', replace: "function lookNow(b){var L=S.look?S.look:null;", mustFail: KEPT },
  { label: "the player's view is opened at the whole map's zoom", find: 'function lookKey(){return S.active+"|"+S.view;}', replace: "function lookKey(){return S.active;}", mustFail: KEPT },
  { label: "another blueprint is opened at the last one's zoom", find: 'S.slide="";S.look=null;}', replace: 'S.slide="";}', mustFail: KEPT },
  { label: "two fingers are not heard", find: 'root.addEventListener("touchmove",lookTouchMove,{passive:false});', replace: "", mustFail: TOUCH },
  { label: "two fingers zoom the wrong way", find: "if(S.pinch.d>0&&p.d>0)lookZoom(p.x,p.y,p.d/S.pinch.d);", replace: "if(S.pinch.d>0&&p.d>0)lookZoom(p.x,p.y,S.pinch.d/p.d);", mustFail: TOUCH },
  { label: "two fingers zoom about the middle of the drawing", find: "if(S.pinch.d>0&&p.d>0)lookZoom(p.x,p.y,p.d/S.pinch.d);", replace: "if(S.pinch.d>0&&p.d>0)lookStep(p.d/S.pinch.d);", mustFail: TOUCH },
  { label: "one finger does not move a zoomed drawing", find: "else if(t.length===1&&S.look){S.touch=null;S.finger={x:t[0].clientX,y:t[0].clientY};}", replace: "else if(t.length===1&&S.look){S.touch=null;}", mustFail: TOUCH },
  { label: "a finger on a zoomed drawing flips the view", find: "else if(t.length===1&&S.look){S.touch=null;S.finger={x:t[0].clientX,y:t[0].clientY};}", replace: "else if(t.length===1&&S.look){S.finger={x:t[0].clientX,y:t[0].clientY};}", mustFail: TOUCH },
  { label: "one finger left of two stops moving the drawing", find: "S.finger=t&&t.length===1&&S.look?{x:t[0].clientX,y:t[0].clientY}:null;}", replace: "S.finger=null;}", mustFail: TOUCH },
  { label: "a finger at the fit is taken by the drawing, so it cannot swipe", find: "else if(t.length===1&&S.look){S.touch=null;", replace: "else if(t.length===1){S.touch=null;", mustFail: TOUCH }
];
var style = [
  { label: "the browser pinches the page under two fingers on the drawing", find: ".map-svg{touch-action:pan-y;}", replace: ".map-svg{touch-action:auto;}", mustFail: TOUCH },
  { label: "a zoomed drawing gives one finger back to the page", find: ".map-svg.zoomed{touch-action:none;cursor:grab;}", replace: ".map-svg.zoomed{cursor:grab;}", mustFail: TOUCH },
  { label: "the buttons are too small for a thumb", find: "  .map-side .map-zoomer .mini{min-width:44px;min-height:36px;}", replace: "  ", mustFail: TOUCH },
  { label: "Enlarge shows on a narrow page", find: ".map-side .map-zoomer .map-big{display:none;}", replace: "", mustFail: TOUCH }
];
var failed = sabotage.prove({ file: "designer-map.js", skip: !chrome.path, command: CMD, only: P, cases: code });
if (!failed) failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: CMD, only: P, cases: style });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-813-designer-map-zoom.js", code.length + style.length, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
