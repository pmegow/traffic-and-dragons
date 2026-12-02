// dev/sabotage-806-designer-maps.js — proves the guards on the Blueprint Designer's Maps tab (#806 steps 4 and 5,
// Designer v0.86): the draft that changes nothing until it is applied, the refusals that say why, the table's edits and
// who a row belongs to, the checker panel and Approve, the drawing and New ground, the player on arrival, and the map
// following the Locations tab. Each clause plants one regression and runs its own test in headless Chrome.
//   node dev/sabotage-806-designer-maps.js
var sabotage = require("./sabotage.js"), chrome = require("./cdp-browser.js").locateChrome();
var P = "FAIL #806 designer maps ", CMD = ["node", ["dev/tests-806-designer-maps-browser.js"]];
var M1 = P + "the Maps tab sits after Locations; with no map it says so and offers the draft alone",
  M2 = P + "Draft the map: one request holding the module's words, then a proposal that changes nothing until it is applied",
  M3 = P + "a refused draft, a failed request and a blueprint swapped in mid-draft each change nothing and say why",
  M4 = P + "the table edits the facts: a changed value makes a drafted row the author's, a mark does not, a way reads from either end",
  M5 = P + "the checker panel names each problem and warning, opens its row, and Approve waits for a map with no problem",
  M6 = P + "the drawing: the region and a sheet from the facts and the seed; New ground redraws and asks again; a place not drawn says why",
  M7 = P + "the player on arrival: only what the author marked shows; the whole map is one click back",
  M8 = P + "the map follows the Locations tab, rides the saved file and the draft on this device, and can be removed",
  M9 = P + "sections (owner 2026-11-30): the region is the first section; any number are expanded; one is selected, by its title bar, and it alone is drawn",
  M10 = P + "dark mode (owner 2026-11-30): the File menu has the switch; it flips the page, keeps the game's own key, and says so",
  F1 = P + "the Maps tab's fields wear the page's own field look, on the light page and the dark (owner 2026-11-30)",
  I1 = P + "icons (#809): a thing's row shows the mark it wears, by its name's last word, capitals or not; the picker lists the map's own marks; a pick is drawn and asks for approval again",
  I2 = P + "icons (#809): a new one is drawn by the model, shown first and added only on the author's word; a refusal, a failure and a closed picker add nothing",
  I3 = P + "icons (#809): an SVG file is read as lines and nothing else; an exported icon reads back as it was; a removed icon hands its things back to their names",
  M11 = P + "the drawing's column is pinned WHOLE (owner 2026-11-30): under the header and inside the window at every scroll position; it follows the window, the header and long lists";
var pane = [
  { label: "with no map the pane still offers to approve and remove", find: "    if(m){\n      h+=\"<button class='mini' data-mop='ground'", replace: "    if(true){\n      h+=\"<button class='mini' data-mop='ground'", mustFail: M1 },
  { label: "a second draft can start under the first", find: "data-mop='draft'\"+(S.busy?\" disabled\":\"\")+\"", replace: "data-mop='draft'\"+\"", mustFail: M2 },
  { label: "the wait is painted without its clock", find: 'ticker=H.ticker("Drafting the map…");', replace: 'ticker={stop:function(){}};H.status("Drafting the map…","");', mustFail: M2 },
  { label: "a draft is applied the moment it arrives", find: 'if(r.ok){S.proposal={reply:reply,read:r};H.status("A draft of the map is ready to read. Nothing has changed yet.","ok");}', replace: 'if(r.ok){H.bp().moduleMap=r.map;H.changed();}', mustFail: M2 },
  { label: "the proposal does not say what it would change", find: '+c.added+" new, "+c.changed+" changed, "', replace: '+"some new, some changed, "', mustFail: M2 },
  { label: "the draft's warnings are held back until it is applied", find: "for(i=0;i<S.proposal.read.check.warnings.length;i++)h+=\"<div class='warn'>\"+esc(S.proposal.read.check.warnings[i].text)+\"</div>\";", replace: "", mustFail: M2 },
  { label: "an applied draft leaves the draft unmarked as changed", find: 'bp.moduleMap=again.map;settle(bp);H.changed();', replace: 'bp.moduleMap=again.map;settle(bp);H.rerender();', mustFail: M2 },
  { label: "an applied draft stays on screen as a proposal", find: "{seed:S.proposal.read.map.seed});S.proposal=null;", replace: "{seed:S.proposal.read.map.seed});", mustFail: M2 },
  { label: "a new map takes no seed of its own", find: "r=ModuleMapDraft.read(H.bp(),reply,{seed:newSeed()});", replace: 'r=ModuleMapDraft.read(H.bp(),reply,{seed:"seed"});', mustFail: M2 },
  { label: "a refused draft is shown without its reasons", find: "S.refusal=r.problems.map(function(p){return p.text;});", replace: "S.refusal=[];", mustFail: M3 },
  { label: "a refused draft is applied anyway", find: 'else{S.refusal=r.problems.map(function(p){return p.text;});H.status("The draft was refused. Nothing changed.","err");}', replace: 'else{S.refusal=null;if(r.check){}H.status("The draft was refused. Nothing changed.","err");delete H.bp().moduleMap;}', mustFail: M3 },
  { label: "a failed request is not said", find: 'catch(e){ticker.stop();H.status("Drafting the map failed: "+(e&&e.message||e),"err");}', replace: "catch(e){ticker.stop();}", mustFail: M3 },
  { label: "a draft for one blueprint is read into another", find: 'if(H.doc()!==doc)throw new Error("another blueprint was opened while its map was being drafted. The draft was not used.");', replace: "", mustFail: M3 },
  { label: "a waiting draft follows the author into another blueprint", find: 'S.iconAsk="";S.proposal=S.refusal=S.cache=null;S.open={};', replace: 'S.iconAsk="";S.cache=null;S.open={};', mustFail: M3 },
  { label: "a blueprint with no locations is sent to the model", find: 'try{request=ModuleMapDraft.request(bp);}catch(e){H.status(e.message,"err");return;}', replace: 'try{request=ModuleMapDraft.request(bp);}catch(e){request="none";}', mustFail: M3 },
  { label: "a changed fact stays the draft's", find: 'function mine(row){if(row.src&&row.src.by==="draft")row.src={by:"author"};}', replace: "function mine(row){}", mustFail: M4 },
  { label: "a mark makes the row the author's", find: 'if(field==="known"){put(row,"known",v);}', replace: 'if(field==="known"){put(row,"known",v);mine(row);}', mustFail: M4 },
  { label: "a way set from its far end is stored as if from the near one", find: 'put(row,"bearing",blank(v)?v:OPP[v]);mine(row);', replace: 'put(row,"bearing",v);mine(row);', mustFail: M4 },
  { label: "a way read from its far end shows the near end's direction", find: 'dir=blank(w.bearing)?"":(out?w.bearing:OPP[w.bearing]);', replace: 'dir=blank(w.bearing)?"":w.bearing;', mustFail: M4 },
  { label: "an emptied value is stored as an empty field", find: "function put(row,field,value){if(blank(value))delete row[field];else row[field]=value;}", replace: "function put(row,field,value){row[field]=value;}", mustFail: M4 },
  { label: "open country keeps a settlement's form", find: 'if(kind==="place"&&field==="kind"&&v!=="settlement")delete row.form;', replace: "", mustFail: M4 },
  { label: "a typed name keeps its stray spaces", find: 'put(row,field,field==="name"?ModuleMap.norm(v):v);', replace: "put(row,field,v);", mustFail: M4 },
  { label: "a removed thing is still pointed at", find: "m.things.forEach(function(x){if(x.near===id)delete x.near;", replace: "m.things.forEach(function(x){", mustFail: M4 },
  { label: "a new thing is the draft's", find: 'm.things.push({id:ModuleMap.newId(m),place:id,name:"new thing "+n,src:{by:"author"}});', replace: 'm.things.push({id:ModuleMap.newId(m),place:id,name:"new thing "+n,src:{by:"draft",quote:""}});', mustFail: M4 },
  { label: "a new way is not written", find: 'm.ways.push({id:ModuleMap.newId(m),from:id,to:el.value,src:{by:"author"}});H.changed();return;', replace: "H.changed();return;", mustFail: M4 },
  { label: "an unticked entrance still leads somewhere", find: "else{delete row.entrance;delete row.leads;}", replace: "else{delete row.entrance;}", mustFail: M4 },
  { label: "an emptied list of joins is left behind", find: "if(!row.joins.length)delete row.joins;mine(row);", replace: "mine(row);", mustFail: M4 },
  { label: "an entrance box is offered in open country", find: "    if(isSite(p)){\n      h+=\"<div class='map-site'>", replace: "    if(true){\n      h+=\"<div class='map-site'>", mustFail: M4 },
  { label: "a map with a problem can be approved", find: "data-mop='approve'\"+(ok&&st.state!==\"approved\"?\"\":\" disabled\")", replace: "data-mop='approve'\"+(st.state!==\"approved\"?\"\":\" disabled\")", mustFail: M5 },
  { label: "an approved map can be approved again", find: "data-mop='approve'\"+(ok&&st.state!==\"approved\"?\"\":\" disabled\")", replace: "data-mop='approve'\"+(ok?\"\":\" disabled\")", mustFail: M5 },
  { label: "the panel lists no problem", find: "for(i=0;i<check.problems.length;i++)h+=\"<div class='p' data-mop='goto'", replace: "for(i=0;i<0;i++)h+=\"<div class='p' data-mop='goto'", mustFail: M5 },
  { label: "the panel lists no warning", find: "for(i=0;i<check.warnings.length;i++)h+=\"<div class='w' data-mop='goto'", replace: "for(i=0;i<0;i++)h+=\"<div class='w' data-mop='goto'", mustFail: M5 },
  { label: "a place's head does not count its problems", find: 'bad+=findings(check.problems,ids[i]).length;', replace: "", mustFail: M5 },
  { label: "a click on a finding opens nothing", find: 'if(i){S.open[i]=true;S.active=i;}S.pane="facts";H.rerender();', replace: 'S.pane="facts";H.rerender();', mustFail: M5 },
  { label: "Approve writes no key", find: 'm.approved=st.key;H.changed();', replace: "H.changed();", mustFail: M5 },
  { label: "Approve does not look at the checker", find: 'st=ModuleMap.state(bp);if(!st.check.ok){H.status("The map has problems. Fix them before approving.","err");return;}', replace: "st=ModuleMap.state(bp);", mustFail: M5 },
  { label: "a stale map reads as approved", find: 'stale:"Approved, but something changed under it. Fix the problems below, then approve again."', replace: 'stale:"Approved. This is the map every campaign of this module gets."', mustFail: M5 },
  { label: "the sheet shown is always the first place's", find: 'sid=(S.active!=="region"&&plan.sheets[S.active])?S.active:null;', replace: 'sid=(S.active!=="region"&&plan.sheets[S.active])?plan.start:null;', mustFail: M6 },
  { label: "a place that is not drawn shows an empty box", find: "if(sh.skipped)h+=\"<div class='empty' id='map-sheet-why'>Not drawn before play: \"+esc(sh.skipped)+\".</div>\";", replace: "if(sh.skipped)h+=\"\";", mustFail: M6 },
  { label: "New ground keeps the old seed", find: 'if(op==="ground"){m.seed=newSeed();H.changed();', replace: 'if(op==="ground"){H.changed();', mustFail: M6 },
  { label: "the drawing is not redrawn when the facts change", find: 'var key=ModuleMap.key(m)+"|"+S.view+"|"+S.active+"|"', replace: 'var key="|"+S.view+"|"+S.active+"|"', mustFail: M6 },
  { label: "a map with a problem is drawn as if it had none", find: "if(!plan.ok){el.innerHTML=\"<div class='empty' id='map-draw-why'>\"+esc(plan.why)+\"</div>\";return;}", replace: "if(!plan.ok){el.innerHTML=\"\";return;}", mustFail: M6 },
  { label: "a click on the drawing does not enlarge it", find: 'if(op==="zoom"){S.zoom=!S.zoom;H.rerender();return;}', replace: 'if(op==="zoom"){H.rerender();return;}', mustFail: M6 },
  { label: "on arrival the whole sheet is shown, not the player's", find: "v=ModuleMapView.sheet(bp,plan,sid,know);", replace: "v={doc:ModuleMapLayout.draw(plan,sid),reveal:null};", mustFail: M7 },
  { label: "on arrival the whole region is shown, not the player's", find: 'rdoc=TnDMaps.generate("region",rp);', replace: 'rdoc=ModuleMapLayout.draw(plan,"region");', mustFail: M7 },
  { label: "on arrival the places heard of are not counted", find: 'S.drawn={view:S.view,active:"region",sheet:null,places:rp.story.places.length,heard:heard.length,style:mapStyle()};', replace: 'S.drawn={view:S.view,active:"region",sheet:null,places:1,heard:0,style:mapStyle()};', mustFail: M7 },
  { label: "the arrival view cannot be left", find: 'if(op==="view"){S.view=id==="arrival"?"arrival":"gm";H.rerender();return;}', replace: 'if(op==="view"){S.view="arrival";H.rerender();return;}', mustFail: M7 },
  { label: "a renamed location leaves its place under the old name", find: 'if(typeof l.name==="string"&&l.name.trim()&&l.name!==p.name)p.name=l.name;continue;}', replace: "continue;}", mustFail: M8 },
  { label: "a deleted location leaves its things behind", find: "for(i=m.things.length-1;i>=0;i--)if(dead[m.things[i].place]){dead[m.things[i].id]=1;m.things.splice(i,1);gone++;}", replace: "", mustFail: M8 },
  { label: "a deleted location leaves places inside it", find: "m.places.forEach(function(q){if(dead[q.inside])delete q.inside;});", replace: "", mustFail: M8 },
  { label: "Remove does not ask", find: 'if(!H.confirm("Remove the map from this blueprint? The module then plays story-led."))return;', replace: "", mustFail: M8 },
  { label: "an unapproved map publishes without a word", find: '"This module\'s map is not approved, so it will play story-led."', replace: '""', mustFail: M8 }
];
var page = [
  { label: "the page does not load the layout", find: '<script src="module-map-layout.js"></script>\n', replace: "", mustFail: M1 },
  { label: "the Maps tab is not after Locations", find: '  {key:"maps",label:"Maps"},\n', replace: "", mustFail: M1 },
  { label: "the Maps tab does not take the wide page", find: 'document.getElementById("app").className=tabOn("maps")?"wide":"";', replace: "", mustFail: M1 },
  { label: "the model is asked with the game's history", find: 'ModuleMapDraft.MAX_TOKENS,designerModel(),{noHistory:true,kind:"map-draft"}', replace: 'ModuleMapDraft.MAX_TOKENS,designerModel(),{kind:"map-draft"}', mustFail: M2 },
  { label: "a removed location is not said", find: '  if(_mapGone)setStatus(', replace: "  if(false)setStatus(", mustFail: M8 },
  { label: "the publish dialog has no line for the map", find: "<p id='catalog-map-note' style='color:var(--wrn);font-size:13px;'>", replace: "<p style='color:var(--wrn);font-size:13px;'>", mustFail: M8 }
];
// the sections (owner 2026-11-30): the region as a section, any number expanded, one selected and it alone drawn
var sections = [
  { label: "the region is not a section", find: "var table=\"<div class='map-table'>\"+regionBlock(bp,m);", replace: "var table=\"<div class='map-table'>\";", mustFail: M9 },
  { label: "a click on a title bar selects nothing", find: 'S.active=id;if(id!=="region")S.open[id]=true;H.rerender();return;}', replace: 'if(id!=="region")S.open[id]=true;H.rerender();return;}', mustFail: M9 },
  { label: "selecting a section does not expand it", find: 'S.active=id;if(id!=="region")S.open[id]=true;H.rerender();return;}', replace: 'S.active=id;H.rerender();return;}', mustFail: M9 },
  { label: "only one section stays expanded", find: 'S.active=id;if(id!=="region")S.open[id]=true;H.rerender();return;}', replace: 'S.active=id;S.open={};if(id!=="region")S.open[id]=true;H.rerender();return;}', mustFail: M9 },
  { label: "the triangle selects the section", find: 'if(op==="fold"){if(S.open[id])delete S.open[id];', replace: 'if(op==="fold"){S.active=id;if(S.open[id])delete S.open[id];', mustFail: M9 },
  { label: "the triangle does not collapse", find: 'if(op==="fold"){if(S.open[id])delete S.open[id];', replace: 'if(op==="fold"){if(false)delete S.open[id];', mustFail: M9 },
  { label: "the selected section is not marked", find: "h=\"<div class='card map-sec map-place\"+(active?\" active\":\"\")", replace: "h=\"<div class='card map-sec map-place\"+(false?\" active\":\"\")", mustFail: M9 },
  { label: "a place's bar never says it is pressed", find: "aria-pressed='\"+(active?\"true\":\"false\")+\"' title='Select this place", replace: "aria-pressed='false' title='Select this place", mustFail: M9 },
  { label: "a map just opened has nothing expanded", find: "if(S.fresh&&m.places.length){S.fresh=false;S.open[m.places[0].id]=true;}", replace: "S.fresh=false;", mustFail: M9 },
  { label: "a selection that was deleted stays the selection", find: 'if(S.active!=="region"&&!byId(m.places,S.active))S.active="region";', replace: "", mustFail: M9 },
  { label: "the keyboard does not press a title bar", find: 'if(t){e.preventDefault();click(t.getAttribute("data-mop"),t.getAttribute("data-id"),t);}', replace: "if(t){e.preventDefault();}", mustFail: M9 },
  { label: "a place that is not the start is shown as from the starting place", find: "if(sid!==first)know={visited:[sid],shown:[],travelled:[],heard:[],story:{}};", replace: "", mustFail: M7 },
  { label: "every place's view says on arrival", find: '(sid===first?", on arrival":", as the player first sees it")', replace: '", on arrival"', mustFail: M7 }
];
var sectionStyle = [
  { label: "the selected bar has no tone of its own", find: ".map-sec.active>.map-ph{background:var(--bg3);color:var(--t0);}", replace: "", mustFail: M9 }
];
// the Dark mode switch (owner 2026-11-30), in the File menu
var theme = [
  { label: "the switch does not keep the choice", find: "try{localStorage.setItem(DESIGNER_THEME_KEY,next);", replace: "try{", mustFail: M10 },
  { label: "the switch does not flip the page", find: 'document.documentElement.setAttribute("data-theme",next);', replace: "", mustFail: M10 },
  { label: "the switch writes a key the game does not read", find: 'var DESIGNER_THEME_KEY="tnd_theme_v1";', replace: 'var DESIGNER_THEME_KEY="tnd_theme_v2";', mustFail: M10 },
  { label: "the label does not follow the switch", find: 'document.addEventListener("tnd:theme",paintDesignerTheme);paintDesignerTheme();', replace: "paintDesignerTheme();", mustFail: M10 },
  { label: "the label is not painted when the page opens", find: 'document.addEventListener("tnd:theme",paintDesignerTheme);paintDesignerTheme();', replace: 'document.addEventListener("tnd:theme",paintDesignerTheme);', mustFail: M10 },
  { label: "the label says on when it is off", find: '"Dark mode: "+(designerTheme()==="dark"?"on":"off")', replace: '"Dark mode: on"', mustFail: M10 }
];
// the icon a thing wears, and its picker (#809, owner 2026-11-30)
var picker = [
  { label: "a chamber of a mine gets an icon button", find: "+(isSite(p)?\"\":iconButton(m,t));", replace: "+iconButton(m,t);", mustFail: I1 },
  { label: "the plain mark is not offered", find: "for(i=0;i<ModuleMap.MARKS.length;i++)h+=iconTile(ModuleMap.MARKS[i],", replace: "for(i=1;i<ModuleMap.MARKS.length;i++)h+=iconTile(ModuleMap.MARKS[i],", mustFail: I1 },
  { label: "the mark a thing wears now is not the pressed one", find: "\"by its name: \"+(byName.from===\"name\"?markWord(byName.kind):\"a plain mark\"),blank(t.mark));", replace: "\"by its name: \"+(byName.from===\"name\"?markWord(byName.kind):\"a plain mark\"),false);", mustFail: I1 },
  { label: "a pick leaves the picker open", find: "closeIconModal();H.changed();H.status(\"\\\"\"+t.name+\"\\\" wears \"", replace: "H.changed();H.status(\"\\\"\"+t.name+\"\\\" wears \"", mustFail: I1 },
  { label: "any word is taken for a pick", find: "else if(ModuleMap.MARKS.indexOf(id)>=0||byId(m.icons||[],id))t.mark=id;else return true;", replace: "else t.mark=id;", mustFail: I1 },
  { label: "back to its name leaves an empty field", find: "if(blank(id))delete t.mark;else if", replace: "if(blank(id))t.mark=\"\";else if", mustFail: I1 },
  { label: "the button does not say who chose the mark", find: "(mk.from===\"author\"?\" (you chose it)\":mk.from===\"name\"?\" (from its name)\":\"\")", replace: "\"\"", mustFail: I1 },
  { label: "the button shows no mark", find: "\"+swatch(ModuleMapLayout.mark({moduleMap:m},t.id),28)+\"</button>\";", replace: "\"+\"</button>\";", mustFail: I1 },
  { label: "a second drawing can start under the first", find: "\"<button class='mini' data-mop='icondraw'\"+(S.iconBusy?\" disabled\":\"\")+\"", replace: "\"<button class='mini' data-mop='icondraw'\"+\"", mustFail: I2 },
  { label: "the wait for a drawing is painted without its clock", find: "ticker=H.elapsed(document.getElementById(\"map-icon-status\"),\"Drawing the icon…\");", replace: "iconStatus(\"Drawing the icon…\",\"\");", mustFail: I2 },
  { label: "a picker closed under the wait is opened again with the drawing", find: "if(H.doc()!==doc||!pickerOpen()){S.iconBusy=false;S.icon=null;S.iconDraft=null;return;}", replace: "if(H.doc()!==doc){S.iconBusy=false;return;}", mustFail: I2 },
  { label: "a refused drawing is shown without its reason", find: "iconStatus(\"The drawing was refused: \"+r.problems.join(\" \"),\"err\");", replace: "iconStatus(\"The drawing was refused.\",\"err\");", mustFail: I2 },
  { label: "a failed request for a drawing is not said", find: "if(pickerOpen()){iconModal();iconStatus(\"Drawing the icon failed: \"+(e&&e.message||e),\"err\");}", replace: "if(pickerOpen()){iconModal();}", mustFail: I2 },
  { label: "a drawing is sent for with other words than the tested request", find: "try{request=ModuleMapIcon.request(S.iconAsk);}", replace: "try{if(!S.iconAsk)throw new Error(\"Say what the icon shows.\");request=\"Draw \"+S.iconAsk;}", mustFail: I2 },
  { label: "a second icon takes the name of the first", find: "while(taken[ModuleMap.fold(out)]){", replace: "while(false){", mustFail: I2 },
  { label: "an icon made for a thing is not put on it", find: "m.icons.push(ic);t.mark=ic.id;", replace: "m.icons.push(ic);", mustFail: I2 },
  { label: "discard keeps the drawing", find: "if(op===\"icondiscard\"){S.iconDraft=null;iconModal();return true;}", replace: "if(op===\"icondiscard\"){iconModal();return true;}", mustFail: I2 },
  { label: "the name typed for an icon is ignored", find: "name=freeIconName(m,inp?inp.value:S.iconDraft.name);", replace: "name=freeIconName(m,S.iconDraft.name);", mustFail: I2 },
  { label: "words typed for a drawing are lost when the picker is drawn again", find: "ask.addEventListener(\"input\",function(){S.iconAsk=ask.value;});", replace: "", mustFail: I3 },
  { label: "a file's own markup is put into the page", find: 'doc=new DOMParser().parseFromString(text,"image/svg+xml");root=doc.documentElement;', replace: 'var held=document.createElement("div");held.innerHTML=text;document.body.appendChild(held);doc=new DOMParser().parseFromString(text,"image/svg+xml");root=doc.documentElement;', mustFail: I3 },
  { label: "the working drawing of a file is left in the page", find: "finally{live.remove();}", replace: "finally{}", mustFail: I3 },
  { label: "a group's shift is not followed", find: "if(name===\"g\"&&v&&SAFE.test(v))g.setAttribute(\"transform\",v);", replace: "", mustFail: I3 },
  { label: "a file's own frame is ignored", find: "if(vb.length===4&&vb.every(function(n){return isFinite(n);})&&vb[2]>0&&vb[3]>0)box={x:vb[0],y:vb[1],w:vb[2],h:vb[3]};", replace: "", mustFail: I3 },
  { label: "a path of straight lines is measured, not read by its corners", find: "if(v)put(v,closed,closed?mode:\"none\",el.getCTM(),true);else sample(el,prev,total,closed,closed?mode:\"none\",el.getCTM());\n            prev=total;", replace: "sample(el,prev,total,closed,closed?mode:\"none\",el.getCTM());\n            prev=total;", mustFail: I3 },
  { label: "a shape's fill is not read", find: "mode=ModuleMapIcon.fillOf(f===undefined?\"\":f);", replace: "mode=\"none\";", mustFail: I3 },
  { label: "a file that is not an SVG drawing is read", find: "||String(root.localName).toLowerCase()!==\"svg\")throw new Error(\"The file is not an SVG drawing.\");", replace: ")throw new Error(\"The file is not an SVG drawing.\");", mustFail: I3 },
  { label: "a file that cannot be used leaves the last drawing shown", find: "if(!r.ok){iconStatus(\"The file was not imported: \"+r.problems.join(\" \"),\"err\");return r;}", replace: "if(!r.ok){return r;}", mustFail: I3 },
  { label: "export writes no file", find: "H.download(ModuleMapIcon.fileName(ic),ModuleMapIcon.toSvg(ic),\"image/svg+xml\");", replace: "void 0;", mustFail: I3 },
  { label: "an icon a thing wears is removed without asking", find: "if(users.length&&!H.confirm(", replace: "if(false&&!H.confirm(", mustFail: I3 },
  { label: "a removed icon stays on its things", find: "users.forEach(function(x){delete x.mark;});", replace: "", mustFail: I3 },
  { label: "the last icon removed leaves an empty list", find: "if(!m.icons.length)delete m.icons;", replace: "", mustFail: I3 },
  { label: "an icon under an id that is no id is built into the page", find: "typeof r.id!==\"string\"||!ROW_ID.test(r.id)||typeof r.name!==\"string\"||ModuleMap.markProblem(r.strokes))return false;}", replace: "typeof r.id!==\"string\"||typeof r.name!==\"string\"||ModuleMap.markProblem(r.strokes))return false;}", mustFail: I3 }
];
var pickerPage = [
  { label: "the page does not load the icon file", find: "<script src=\"module-map-icon.js\"></script>", replace: "", mustFail: I2 },
  { label: "a drawing is asked for under the map draft's name", find: '{noHistory:true,kind:"map-icon"}', replace: '{noHistory:true,kind:"map-draft"}', mustFail: I2 }
];
var failed = sabotage.prove({ file: "designer-map.js", skip: !chrome.path, command: CMD, only: P, cases: pane });
if (!failed) failed = sabotage.prove({ file: "designer-map.js", skip: !chrome.path, command: CMD, only: P, cases: sections });
if (!failed) failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: CMD, only: P, cases: sectionStyle });
if (!failed) failed = sabotage.prove({ file: "designer-menu.js", skip: !chrome.path, command: CMD, only: P, cases: theme });
// the drawing wears the page's scheme (owner 2026-11-30: dark mode covers the drawings)
var scheme = [
  { label: "the drawing is ink on parchment whatever the page", find: 'function mapStyle(){return document.documentElement.getAttribute("data-theme")==="light"?"ink":"night";}', replace: 'function mapStyle(){return "ink";}', mustFail: M10 },
  { label: "the drawing is not drawn again when Dark mode is switched", find: 'document.addEventListener("tnd:theme",function(){H.rerender();if(S.icon&&pickerOpen())iconModal();});', replace: "", mustFail: M10 },
  { label: "a drawing kept from the other scheme is shown again", find: '+bp.startingRegion+"|"+mapStyle();', replace: "+bp.startingRegion;", mustFail: M10 }
];
if (!failed) failed = sabotage.prove({ file: "designer-map.js", skip: !chrome.path, command: CMD, only: P, cases: scheme });
// the pinned column is always whole (owner 2026-11-30: "2 areas of dead space where the map doesn't obey the scroll bar")
var pinned = [
  { label: "the column is pinned at a fixed height, under the header", find: 'side.style.top=top+"px";', replace: "", mustFail: M11 },
  { label: "a drawing taller than the window is not made to fit", find: 'if(hs>draw)svg.style.width=Math.floor(ws*draw/hs)+"px";', replace: "", mustFail: M11 },
  { label: "long lists are not given a box of their own", find: 'if(sum>textRoom){for(i=0;i<texts.length;i++)texts[i].style.maxHeight=Math.max(40,Math.floor(textRoom*hb[i]/sum))+"px";sum=textRoom;}', replace: "", mustFail: M11 },
  { label: "a window made smaller is not followed", find: 'window.addEventListener("resize",function(){if(S.undrawn)paint();else fit();});', replace: "", mustFail: M11 },
  { label: "a header that grows is not followed", find: "if(window.ResizeObserver&&H.header&&H.header())new ResizeObserver(fit).observe(H.header());", replace: "", mustFail: M11 },
  { label: "the page's foot is not allowed for: at the end the column slides under the header", find: "avail=window.innerHeight-top-tail-fixed;", replace: "avail=window.innerHeight-top-12-fixed;", mustFail: M11 },
  { label: "enlarged, the drawing keeps its pinned size", find: 'if(getComputedStyle(side).position!=="sticky"||!svg)return;', replace: "if(!svg)return;", mustFail: M11 }
];
if (!failed) failed = sabotage.prove({ file: "designer-map.js", skip: !chrome.path, command: CMD, only: P, cases: pinned });
if (!failed) failed = sabotage.prove({ file: "designer-map.js", skip: !chrome.path, command: CMD, only: P, cases: picker });
if (!failed) failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: CMD, only: P, cases: pickerPage });
// the Maps tab's fields wear the page's own field look (owner 2026-11-30)
var fieldLook = [
  { label: "the table's fields state the page's darkest tone again", find: ".map-row select,.map-row input.map-name{max-width:100%;width:auto;flex:0 1 auto;}", replace: ".map-row select,.map-row input.map-name{max-width:100%;width:auto;flex:0 1 auto;background:var(--bg0);}", mustFail: F1 },
  { label: "a thing's name is not a field of the page", find: "input[type=text],input.map-name,.map-icons-ask input,", replace: "input[type=text],.map-icons-ask input,", mustFail: F1 },
  { label: "the picker's two boxes are not fields of the page", find: "input.map-name,.map-icons-ask input,.map-icons-draft input,select,textarea{width:100%;", replace: "input.map-name,select,textarea{width:100%;", mustFail: F1 }
];
if (!failed) failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: CMD, only: P, cases: fieldLook });
if (!failed) failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: CMD, only: P, cases: page });
process.exit(failed ? 1 : 0);
