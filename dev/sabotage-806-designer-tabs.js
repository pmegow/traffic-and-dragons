// dev/sabotage-806-designer-tabs.js — proves the guards on the Blueprint Designer's tabs (v0.85): the strip's names,
// order and counts, one pane at a time and only that one built, the click and the keys, a tab as view state that never
// reaches the file, the Review tab and its hand-over, the strip's place in the sticky top bar and on a phone.
// Each clause plants one regression in the page and runs its own test in headless Chrome.
//   node dev/sabotage-806-designer-tabs.js
var sabotage = require("./sabotage.js"), chrome = require("./cdp-browser.js").locateChrome();
var P = "FAIL #806 designer tabs ", CMD = ["node", ["dev/tests-806-designer-tabs-browser.js"]];
var T1 = P + "the strip lists one tab per pane, in order, with short names and counts; Review only when there is one",
  T2 = P + "one pane shows at a time, and only the open one is built",
  T3 = P + "a click opens a tab; the arrow keys, Home and End walk the row and carry the focus",
  T4 = P + "a blueprint that is opened or made new starts on Main; the open tab is view state and never reaches the file",
  T5 = P + "the Review tab holds the findings and hands over to Main when the last one goes",
  T6 = P + "the strip rides the sticky top bar, scrolls sideways on a phone and never widens the page";
var cases = [
  { label: "a tab goes back to its long name", find: '{key:"npcs",label:"NPCs",count:function(){return bp.npcs.length;}},', replace: '{key:"npcs",label:"Seeded NPCs",count:function(){return bp.npcs.length;}},', mustFail: T1 },
  { label: "a pane loses its tab", find: '  {key:"story",label:"Story"},\n', replace: "", mustFail: T1 },
  { label: "a list's tab shows no count", find: "(c?\"<span class='n'>\"+c+\"</span>\":\"\")", replace: '""', mustFail: T1 },
  { label: "an empty list shows a zero", find: "(c?\"<span class='n'>\"+c+\"</span>\":\"\")", replace: "(t.count?\"<span class='n'>\"+c+\"</span>\":\"\")", mustFail: T1 },
  { label: "the Review tab counts every finding", find: "if(!bp.review.findings[k].status)c++;return c;", replace: "c++;return c;", mustFail: T1 },
  { label: "every pane is built at once", find: "function tabOn(key){return activeTab===key;}", replace: "function tabOn(key){return true;}", mustFail: T2 },
  { label: "a hidden pane keeps its heading", find: '(tabOn(key)?"<h2>"+label+"</h2>":"");}', replace: '"<h2>"+label+"</h2>";}', mustFail: T2 },
  { label: "a pane that is not open still shows", find: '(tabOn(key)?"":" hidden")', replace: '""', mustFail: T2 },
  { label: "a tab that does not exist is opened", find: "  if(!designerTabs().some(function(t){return t.key===key;}))return false;\n", replace: "", mustFail: T2 },
  { label: "the open tab is not marked as selected", find: "aria-selected='\"+(tabOn(t.key)?\"true\":\"false\")+\"'", replace: "aria-selected='false'", mustFail: T2 },
  { label: "every tab is in the tab order", find: "tabindex='\"+(tabOn(t.key)?\"0\":\"-1\")+\"'", replace: "tabindex='0'", mustFail: T2 },
  { label: "a click on a tab does nothing", find: 'if(b)setTab(b.getAttribute("data-tab"));', replace: "", mustFail: T3 },
  { label: "the right arrow does nothing", find: 'if(e.key==="ArrowRight")to=(at+1)%tabs.length;else if(e.key==="ArrowLeft")', replace: 'if(e.key==="ArrowLeft")', mustFail: T3 },
  { label: "the row does not wrap at its start", find: "to=(at+tabs.length-1)%tabs.length;", replace: "to=Math.max(0,at-1);", mustFail: T3 },
  { label: "End goes nowhere", find: 'else if(e.key==="End")to=tabs.length-1;', replace: "", mustFail: T3 },
  { label: "a key does not carry the focus", find: "if(to<0)return;e.preventDefault();setTab(tabs[to].key,true);", replace: "if(to<0)return;e.preventDefault();setTab(tabs[to].key);", mustFail: T3 },
  { label: "an opened blueprint keeps the last tab", find: 'editionBaseline=BlueprintEdition.baseline(bp);activeTab="meta";', replace: "editionBaseline=BlueprintEdition.baseline(bp);", mustFail: T4 },
  { label: "New keeps the last tab", find: 'bp=blankBp();bpDoc++;activeTab="meta";editionBaseline=null;dirty=false;render();setStatus("New blueprint","");', replace: 'bp=blankBp();bpDoc++;editionBaseline=null;dirty=false;render();setStatus("New blueprint","");', mustFail: T4 },
  { label: "switching tabs marks the draft unsaved", find: "if(activeTab!==key){activeTab=key;render();window.scrollTo(0,0);}", replace: "if(activeTab!==key){activeTab=key;markDirty();render();window.scrollTo(0,0);}", mustFail: T4 },
  { label: "the findings show under every tab", find: 'if(tabOn("review")&&bp.review&&bp.review.findings&&bp.review.findings.length){', replace: "if(bp.review&&bp.review.findings&&bp.review.findings.length){", mustFail: T5 },
  { label: "a tab that went away is not handed over", find: 'function tabsSettle(){if(!designerTabs().some(function(t){return t.key===activeTab;}))activeTab="meta";}', replace: "function tabsSettle(){}", mustFail: T5 },
  { label: "the row wraps on a phone", find: "#designer-tabs{order:5;width:100%;display:flex;gap:2px;overflow-x:auto;", replace: "#designer-tabs{order:5;width:100%;display:flex;flex-wrap:wrap;gap:2px;overflow-x:auto;", mustFail: T6 },
  { label: "a tab label breaks over two lines and squeezes the row", find: "letter-spacing:.08em;white-space:nowrap;background:none;border:0;border-bottom:2px solid transparent;", replace: "letter-spacing:.08em;flex-shrink:1;min-width:0;overflow:hidden;background:none;border:0;border-bottom:2px solid transparent;", mustFail: T6 },
  { label: "the open tab is left out of view", find: "if(left<el.scrollLeft)el.scrollLeft=left;else if(right>el.scrollLeft+el.clientWidth)el.scrollLeft=right-el.clientWidth;", replace: "", mustFail: T6 },
  { label: "opening a tab keeps the old scroll", find: "activeTab=key;render();window.scrollTo(0,0);}", replace: "activeTab=key;render();}", mustFail: T6 },
  { label: "the top bar no longer sticks, so the strip scrolls away", find: "#topbar{position:sticky;top:0;", replace: "#topbar{position:static;top:0;", mustFail: T6 }
];
var failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: CMD, only: P, cases: cases });
process.exit(failed ? 1 : 0);
