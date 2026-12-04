// designer-map.js - the Blueprint Designer's MAPS tab (#806, Designer v0.86). A thin page shell over three tested files:
// ModuleMap (the format and the checker), ModuleMapDraft (the request and the reading of a reply) and ModuleMapLayout
// (what the library draws). Design: DOC/DESIGN_806_module_maps.md, section 6.
//
// The author presses Draft the map, reads the facts in a table with the words each came from, corrects them, looks at
// the drawing and approves. A model drafts; only the author approves, marks a thing as seen, or picks the ground.
//   DesignerMap.host(h)      the page hands over what this file may not name itself: the open blueprint, the model call,
//                            the status line and its ticker, the redraw, the confirm box.
//   DesignerMap.html(bp)     the pane, as a string. Nothing is drawn here: paint() draws after the pane is in the page.
//   DesignerMap.paint()      the SELECTED section alone (the region, or one place's sheet), drawn from the facts and the
//                            seed; a refusal is shown in words. Any number of sections may be expanded; one is selected.
//                            The drawing's column is pinned beside the table and is always whole: under the header,
//                            no taller than the window (fit). On a narrow page the tab shows the facts OR the map
//                            (#812): a switch above, and a swipe left or right. The drawing zooms and moves
//                            (#813): the wheel, a drag and a double-click; two fingers. A full-screen icon in its
//                            corner gives it the full width (#816).
//                            A double-click on a place opens its section and its sheet (#814).
//                            Each thing of a place stands in its own pane, which its bar folds (#817).
//   DesignerMap.importSvg(text, name)  with the icon picker open: an SVG file's text made into a draft icon (the file
//                            button calls it; so can a test, with no file picker)
//   DesignerMap.settle(bp)   the map follows the Locations tab: a renamed location renames its place, a deleted one takes
//                            its place, ways and things with it. Returns how many rows went. A drafted row whose quoted
//                            words are no longer in the module becomes the author's, and the pane says which (#822).
//   DesignerMap.wire(root)   the pane's clicks and edits, once.
// View state lives here and in `_mid` on a location (the id of its place; stripped from every file like all `_` fields).
var DesignerMap=(function(){
  /* open: the sections that are expanded, any number. active: the ONE section that is selected, "region" or a place's id;
     only the active section is drawn (owner 2026-11-30). */
  var H=null,S={icon:null,iconDraft:null,iconBusy:false,iconAsk:"",open:{},active:"region",fresh:true,proposal:null,refusal:null,view:"gm",zoom:false,busy:false,cache:null,linked:{},gone:0,kept:[],keptNew:0,sdoc:null,pane:"",scroll:{},slide:"",touch:null,undrawn:false,look:null,drag:null,pinch:null,finger:null,shut:{}};/* shut: the things whose panes are folded (#817) *//* pane: set when a blueprint is opened (html) */
  var ROW_ID=/^m[1-9][0-9]{0,8}$/;
  /* A MAP THIS PAGE CAN SHOW (review 2026-11-29, findings 4 and 21): three lists of rows, each row an object under an id of
     the format's own shape. Anything else came from a damaged or hostile file. An id goes into the page's markup, so
     the page builds no table from such a map and offers only to remove it. */
  function shaped(m){
    var lists=["places","ways","things"],i,j,r;
    if(!m||typeof m!=="object"||Array.isArray(m))return false;
    for(i=0;i<lists.length;i++){
      if(!Array.isArray(m[lists[i]]))return false;
      for(j=0;j<m[lists[i]].length;j++){r=m[lists[i]][j];if(!r||typeof r!=="object"||Array.isArray(r)||typeof r.id!=="string"||!ROW_ID.test(r.id))return false;}
    }
    /* the blueprint's own icons (#809): an id goes into the markup and the strokes are handed to the map library, so a list
       that is not a list of icons under such ids, with strokes the checker passes, is a map this page cannot show */
    if(m.icons!==undefined&&m.icons!==null){
      if(!Array.isArray(m.icons))return false;
      for(j=0;j<m.icons.length;j++){r=m.icons[j];if(!r||typeof r!=="object"||Array.isArray(r)||typeof r.id!=="string"||!ROW_ID.test(r.id)||typeof r.name!=="string"||ModuleMap.markProblem(r.strokes))return false;}
    }
    return true;
  }
  var OPP={N:"S",NE:"SW",E:"W",SE:"NW",S:"N",SW:"NE",W:"E",NW:"SE"};
  var STATE={none:"No map yet. This module plays story-led.",unapproved:"Drafted, not approved. The game ignores it until you approve.",approved:"Approved. This is the map every campaign of this module gets.",stale:"Approved, but something changed under it. Fix the problems below, then approve again."};
  var KNOWN_SAYS={"":"hidden until the story reveals it",arrival:"seen on arrival",common:"commonly known"};
  var LABELS={country:"open country",settlement:"settlement",cave:"cave or mine",building:"building"};
  function host(h){H=h;}
  function blank(v){return v===undefined||v===null||v==="";}
  function esc(s){return H.esc(s);}
  function map(){var bp=H.bp();return bp&&bp.moduleMap||null;}
  function byId(list,id){for(var i=0;i<list.length;i++)if(list[i].id===id)return list[i];return null;}
  function isSite(p){return ModuleMap.SITE_KINDS.indexOf(p.kind)>=0;}
  function slug(s){return String(s||"map").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,40)||"map";}
  function newSeed(){return slug(H.bp().name)+"-"+Math.floor(Math.random()*1679616).toString(36);}
  function options(list,value,none,says){
    var h=none===null?"":"<option value=''>"+esc(none)+"</option>",i,v,t;
    for(i=0;i<list.length;i++){v=typeof list[i]==="string"?list[i]:list[i][0];t=typeof list[i]==="string"?(says&&says[v]||v):list[i][1];h+="<option value='"+esc(v)+"'"+(v===value?" selected":"")+">"+esc(t)+"</option>";}
    return h;
  }
  /* #823 (owner 2026-12-03, a screenshot of a thing's pane: "We need labels for these inputs"): every field of the facts
     wears its name above it, in words, where it used to be a tooltip and a screen reader's label only. */
  function labelled(says,field,cls){return "<span class='map-f"+(cls?" "+cls:"")+"'><span class='map-fl' aria-hidden='true'>"+esc(says)+"</span>"+field+"</span>";}
  function sel(kind,id,field,list,value,none,says,title){return labelled(title||field,"<select data-mset='"+kind+"|"+id+"|"+field+"' title='"+esc(title||field)+"' aria-label='"+esc(title||field)+"'>"+options(list,value,none,says)+"</select>");}
  function source(row){return row.src&&row.src.by==="draft"?"<div class='map-src' title='the words of your module this came from'>&ldquo;"+esc(row.src.quote)+"&rdquo;</div>":"<div class='map-src mine'>yours</div>";}
  function findings(list,id){return list.filter(function(f){return f.id===id;});}

  /* ---- the map follows the Locations tab ---- */
  function settle(bp){
    var gone=follow(bp),m=bp&&bp.moduleMap;
    if(shaped(m))quotes(bp,m);/* #822: after the rows of a deleted location have gone */
    return gone;
  }
  function follow(bp){
    var m=bp&&bp.moduleMap,locs=bp&&Array.isArray(bp.locations)?bp.locations:[],i,j,p,l,linked={},gone=0,dead={};
    if(H&&S.sdoc!==H.doc()){S.sdoc=H.doc();S.linked={};S.kept=[];S.keptNew=0;}/* another blueprint: what was linked in the last one says nothing here */
    if(!shaped(m)){/* no map, or one this page cannot read: no link outlives it (a new map starts its ids again at m1; review finding 1) */
      for(i=0;i<locs.length;i++)if(locs[i]&&locs[i]._mid)delete locs[i]._mid;
      S.linked={};S.kept=[];S.keptNew=0;return 0;
    }
    for(i=0;i<locs.length;i++)if(locs[i]&&locs[i]._mid){if(byId(m.places,locs[i]._mid)&&!linked[locs[i]._mid])linked[locs[i]._mid]=locs[i];else delete locs[i]._mid;}
    for(i=0;i<m.places.length;i++){p=m.places[i];if(linked[p.id])continue;for(j=0;j<locs.length;j++)if(locs[j]&&!locs[j]._mid&&locs[j].name===p.name){locs[j]._mid=p.id;linked[p.id]=locs[j];break;}}
    for(i=m.places.length-1;i>=0;i--){
      p=m.places[i];l=linked[p.id];
      if(l){S.linked[p.id]=1;if(typeof l.name==="string"&&l.name.trim()&&l.name!==p.name)p.name=l.name;continue;}/* a renamed location renames its place */
      if(!S.linked[p.id])continue;/* it never had a location in this session (a file whose names do not match): the checker names it, and nothing is deleted (review finding 6) */
      delete S.linked[p.id];dead[p.id]=1;m.places.splice(i,1);gone++;/* its location was here and is gone */
    }
    if(!gone)return 0;
    for(i=m.ways.length-1;i>=0;i--)if(dead[m.ways[i].from]||dead[m.ways[i].to]){m.ways.splice(i,1);gone++;}
    for(i=m.things.length-1;i>=0;i--)if(dead[m.things[i].place]){dead[m.things[i].id]=1;m.things.splice(i,1);gone++;}
    m.places.forEach(function(q){if(dead[q.inside])delete q.inside;});
    m.things.forEach(function(t){
      if(dead[t.near])delete t.near;if(dead[t.leads])delete t.leads;
      if(Array.isArray(t.joins)){t.joins=t.joins.filter(function(x){return !dead[x];});if(!t.joins.length)delete t.joins;}
    });
    for(i in dead)delete S.open[i];/* a selection that went is handed to the region where the pane is built */
    S.gone+=gone;return gone;/* counted for the page to say, wherever the rows went: a render, a save, an edition check (review finding 5) */
  }
  /* #822 (owner 2026-12-03, The Silence Between Leaves: "uh oh. The maps aren't drawing"). A drafted row carries the words of
     the module it was read from, and the checker refuses the map when those words are not in the module's text. That rule is
     what stops a model inventing a fact; it also refused the whole map, with no way on, the moment the AUTHOR rewrote a
     description after the draft (two rows of the Old Mine Road quoted a sentence that was gone, and nothing was drawn).
     The owner's ruling: the row is kept and becomes the author's, as a row the author edits by hand does (`mine`), and the
     pane says which rows. The key of the map changes with the source, so an approved map then needs approving again:
     the module changed, and the author looks. Only a quote that is MISSING from the text is taken over; a quote that is
     empty, too long or malformed stays the checker's to name. A model's draft never passes through here unread:
     ModuleMapDraft.read checks a reply against the text and refuses it whole before anything is applied. */
  function quoteLost(row,text){
    var s=row&&row.src,q;
    if(!s||typeof s!=="object"||s.by!=="draft"||typeof s.quote!=="string")return false;
    q=ModuleMap.norm(s.quote);return !!q&&text.indexOf(q)<0;
  }
  function quotes(bp,m){
    var text=ModuleMap.source(bp);
    function pn(id){var q=byId(m.places,id);return q?"\u201c"+q.name+"\u201d":"a place that is gone";}
    function keep(row,label){if(!quoteLost(row,text))return;row.src={by:"author"};S.kept.push(label);S.keptNew++;}
    if(m.region&&typeof m.region==="object"&&!Array.isArray(m.region))keep(m.region,"the region");
    m.places.forEach(function(q){keep(q,"the place "+pn(q.id));});
    m.ways.forEach(function(w){keep(w,"the way from "+pn(w.from)+" to "+pn(w.to));});
    m.things.forEach(function(t){keep(t,"the thing \u201c"+t.name+"\u201d in "+pn(t.place));});
  }
  var KEPT_SHOWN=12;
  function keptNote(){
    var n=S.kept.length,names;
    if(!n)return "";
    names=S.kept.slice(0,KEPT_SHOWN).join("; ")+(n>KEPT_SHOWN?"; and "+(n-KEPT_SHOWN)+" more":"");
    return "<div class='map-box' id='map-kept' role='status'><b>The module's text changed.</b> "+(n===1?"One row of the map was":n+" rows of the map were")+" drafted from words that are no longer in it, so "+(n===1?"it is":"they are")+" yours now: "+esc(names)+". Read "+(n===1?"it":"them")+", then approve the map again.</div>";
  }

  /* ---- the pane ---- */
  function head(st){
    var m=map(),ok=st.state!=="none"&&st.check.ok,h="<div class='map-head'><div class='map-state "+st.state+"' id='map-state'>"+esc(STATE[st.state])+"</div><div class='map-actions'>";
    h+="<button class='mini' data-mop='draft'"+(S.busy?" disabled":"")+" title='One request to the model: it reads your premise and locations and writes the map facts, each with the words it came from. Nothing changes until you apply it.'>&#9998; Draft the map</button>";
    if(m){
      h+="<button class='mini' data-mop='ground' title='Draw the same facts on other ground. The map then needs approving again.'>&#127757; New ground</button>";
      h+="<button class='mini' data-mop='approve'"+(ok&&st.state!=="approved"?"":" disabled")+" title='"+(ok?"Save these facts and this ground as the module&#39;s map":"Fix the problems first")+"'>&#10003; Approve</button>";
      h+="<button class='mini del' data-mop='remove' title='Remove the map from this blueprint'>Remove the map</button>";
    }
    return h+"</div></div>";
  }
  function proposal(){
    var h="",c,i;
    if(S.refusal){
      h+="<div class='map-box bad' id='map-refusal'><b>The draft was refused. Nothing changed.</b>";
      for(i=0;i<S.refusal.length;i++)h+="<div>"+esc(S.refusal[i])+"</div>";
      h+="<div class='map-actions'><button class='mini' data-mop='dismiss'>Dismiss</button></div></div>";
    }
    if(S.proposal){
      c=S.proposal.read.counts;
      h+="<div class='map-box' id='map-proposal'><b>A draft is ready. Nothing has changed yet.</b><div>"+c.added+" new, "+c.changed+" changed, "+c.removed+" no longer stated and removed, "+c.kept+" of yours kept as you wrote them, "+c.same+" the same.</div>";
      for(i=0;i<S.proposal.read.notes.length;i++)h+="<div class='note'>"+esc(S.proposal.read.notes[i])+"</div>";
      for(i=0;i<S.proposal.read.check.warnings.length;i++)h+="<div class='warn'>"+esc(S.proposal.read.check.warnings[i].text)+"</div>";
      h+="<div class='map-actions'><button class='mini' data-mop='apply'>Apply the draft</button><button class='mini' data-mop='dismiss'>Discard</button></div></div>";
    }
    return h;
  }
  function wayRow(m,w,pid){
    var out=w.from===pid,other=byId(m.places,out?w.to:w.from),dir=blank(w.bearing)?"":(out?w.bearing:OPP[w.bearing]);
    return "<div class='map-row' data-row='"+w.id+"'><span class='map-what'>way to <b>"+esc(other?other.name:"?")+"</b></span>"
      +sel("way",w.id,out?"bearing":"bearingBack",ModuleMap.BEARINGS,dir,"no direction: the layout chooses",null,"direction from here")
      +sel("way",w.id,"known",ModuleMap.KNOWN,w.known||"",KNOWN_SAYS[""],KNOWN_SAYS,"what the player knows")
      +"<button class='mini sq del' data-mop='delway' data-id='"+w.id+"' title='Remove this way'>&#215;</button>"+source(w)+"</div>";
  }
  function thingRow(m,t,p,check){
    var others=m.things.filter(function(x){return x.place===p.id&&x.id!==t.id;}).map(function(x){return [x.id,x.name];}),inner=m.places.filter(function(x){return x.inside===p.id;}).map(function(x){return [x.id,x.name];});
    /* #817 (owner 2026-12-02, a screenshot of The Down Below: "each of these sections should have their own collapsible
       frame, with them all piled together ... it's very difficult to see where one ends and the next begins. Still nest
       them under their current header, just give each its own pane"). A thing is a pane of its own inside its place: a
       bar with its name and a line of what it is, and its rows under it. The bar folds the pane (S.shut, view state:
       never the file); a pane is open until it is folded, so nothing the author must read is hidden at the start. */
    var shut=S.shut[t.id]===true,bad=check?findings(check.problems,t.id).length:0,warn=check?findings(check.warnings,t.id).length:0,sum=[],to=t.entrance===true&&!blank(t.leads)?byId(m.places,t.leads):null;
    if(t.entrance===true)sum.push("a way in"+(to?" from "+to.name:""));
    if(!blank(t.bearing))sum.push(t.bearing);
    if(Array.isArray(t.joins)&&t.joins.length)sum.push("joins "+t.joins.length);
    if(!blank(t.known))sum.push(KNOWN_SAYS[t.known]||t.known);
    var head="<div class='map-thing"+(shut?" shut":"")+"' data-thing='"+t.id+"'><div class='map-th' data-mop='foldthing' data-id='"+t.id+"' role='button' tabindex='0' aria-expanded='"+(shut?"false":"true")+"' title='"+(shut?"Expand":"Collapse")+"'><span class='map-thtri'>"+(shut?"&#9656;":"&#9662;")+"</span> <b>"+esc(t.name)+"</b> <span class='map-sum'>"+esc(sum.join(", "))+"</span>"
      +(bad?" <span class='map-bad'>"+bad+" problem"+(bad===1?"":"s")+"</span>":"")+(warn?" <span class='map-warn'>"+warn+" to look at</span>":"")+"</div>";
    if(shut)return head+"</div>";
    var h=head+"<div class='map-row' data-row='"+t.id+"'>"+labelled("name","<input class='map-name' data-mset='thing|"+t.id+"|name' maxlength='"+ModuleMap.NAME_MAX+"' value='"+esc(t.name)+"' aria-label='name'>","wide")
      +sel("thing",t.id,"bearing",ModuleMap.BEARINGS,t.bearing||"","no direction: the layout chooses",null,"direction within the place")
      +sel("thing",t.id,"near",others.concat(m.places.filter(function(x){return x.id!==p.id;}).map(function(x){return [x.id,x.name];})),t.near||"","beside nothing",null,"beside")
      +sel("thing",t.id,"known",ModuleMap.KNOWN,t.known||"",KNOWN_SAYS[""],KNOWN_SAYS,"what the player knows")
      +"<button class='mini sq del' data-mop='delthing' data-id='"+t.id+"' title='Remove this thing'>&#215;</button>"+(isSite(p)?"":iconButton(m,t));/* a chamber or a room wears no mark */
    if(isSite(p)){
      h+="<div class='map-site'><label><input type='checkbox' data-mset='thing|"+t.id+"|entrance'"+(t.entrance===true?" checked":"")+"> a way in from outside</label>";
      if(t.entrance===true)h+=sel("thing",t.id,"leads",m.places.filter(function(x){return x.id!==p.id;}).map(function(x){return [x.id,x.name];}),t.leads||"","opens onto: not stated",null,"opens onto");
      var joinable=others.concat(inner),k;
      if(joinable.length){h+="<span class='map-joins'>joins:";for(k=0;k<joinable.length;k++)h+=" <label><input type='checkbox' data-mset='thing|"+t.id+"|join:"+joinable[k][0]+"'"+(Array.isArray(t.joins)&&t.joins.indexOf(joinable[k][0])>=0?" checked":"")+">"+esc(joinable[k][1])+"</label>";h+="</span>";}
      h+="</div>";
    }
    return h+source(t)+"</div></div>";
  }
  function placeBlock(m,p,check){
    var bad=0,warn=0,ids=[p.id],i,open=S.open[p.id]===true,active=S.active===p.id,h;
    m.ways.forEach(function(w){if(w.from===p.id||w.to===p.id)ids.push(w.id);});m.things.forEach(function(t){if(t.place===p.id)ids.push(t.id);});
    for(i=0;i<ids.length;i++){bad+=findings(check.problems,ids[i]).length;warn+=findings(check.warnings,ids[i]).length;}
    /* the title bar selects the section (and expands it); the triangle alone expands and collapses, and selects nothing */
    h="<div class='card map-sec map-place"+(active?" active":"")+"' data-place='"+p.id+"'><div class='map-ph' data-mop='open' data-id='"+p.id+"' role='button' tabindex='0' aria-pressed='"+(active?"true":"false")+"' title='Select this place: its sheet is drawn'><span class='map-tri' data-mop='fold' data-id='"+p.id+"' role='button' aria-expanded='"+(open?"true":"false")+"' title='"+(open?"Collapse":"Expand")+"'>"+(open?"&#9662;":"&#9656;")+"</span> <b>"+esc(p.name)+"</b> <span class='map-sum'>"+esc(LABELS[p.kind]||p.kind||"?")+(p.ground?", "+esc(p.ground):"")+(p.form?", "+esc(p.form):"")+"</span>"
      +(bad?" <span class='map-bad'>"+bad+" problem"+(bad===1?"":"s")+"</span>":"")+(warn?" <span class='map-warn'>"+warn+" to look at</span>":"")+"</div>";
    if(!open)return h+"</div>";
    h+="<div class='map-row' data-row='"+p.id+"'>"+sel("place",p.id,"kind",ModuleMap.KINDS,p.kind,null,LABELS,"what it is")
      +sel("place",p.id,"ground",ModuleMap.GROUNDS,p.ground||"","ground: the region's, where it stands",null,"ground")
      +(p.kind==="settlement"?sel("place",p.id,"form",ModuleMap.FORMS,p.form||"","form: not stated",null,"form"):"")
      +sel("place",p.id,"inside",m.places.filter(function(x){return x.id!==p.id;}).map(function(x){return [x.id,x.name];}),p.inside||"","inside nothing: a place of the world",null,"lies inside")
      +source(p)+"</div>";
    m.ways.forEach(function(w){if(w.from===p.id||w.to===p.id)h+=wayRow(m,w,p.id);});
    var free=m.places.filter(function(x){return x.id!==p.id&&!m.ways.some(function(w){return (w.from===p.id&&w.to===x.id)||(w.to===p.id&&w.from===x.id);});}).map(function(x){return [x.id,x.name];});
    if(free.length)h+="<div class='map-row add'><select id='map-addway-"+p.id+"' aria-label='a way to'>"+options(free,"",null)+"</select><button class='mini' data-mop='addway' data-id='"+p.id+"'>+ Add a way</button></div>";
    m.things.forEach(function(t){if(t.place===p.id)h+=thingRow(m,t,p,check);});
    h+="<div class='map-row add'><button class='mini' data-mop='addthing' data-id='"+p.id+"'>+ Add a thing</button></div>";
    return h+"</div>";
  }
  /* THE REGION is a section of its own, the first: selected like a place, and drawn alone when it is */
  function regionBlock(bp,m){
    var world=m.places.filter(function(x){return blank(x.inside);}).length,active=S.active==="region",name=typeof bp.startingRegion==="string"?bp.startingRegion.trim():"";
    return "<div class='card map-sec map-region-sec"+(active?" active":"")+"' data-place='region'><div class='map-ph' data-mop='open' data-id='region' role='button' tabindex='0' aria-pressed='"+(active?"true":"false")+"' title='Select the region: the whole map is drawn'><b>The region</b> <span class='map-sum'>"+(name?esc(name)+", ":"")+world+" place"+(world===1?"":"s")+" of the world</span></div></div>";
  }
  function checker(check){
    var h="<div class='map-check' id='map-check'>",i;
    if(!check.problems.length&&!check.warnings.length)return h+"<div class='ok'>The checker finds nothing to fix.</div></div>";
    for(i=0;i<check.problems.length;i++)h+="<div class='p' data-mop='goto' data-id='"+esc(check.problems[i].id||"")+"'>&#10007; "+esc(check.problems[i].text)+"</div>";
    for(i=0;i<check.warnings.length;i++)h+="<div class='w' data-mop='goto' data-id='"+esc(check.warnings[i].id||"")+"'>&#9888; "+esc(check.warnings[i].text)+"</div>";
    return h+"</div>";
  }
  function unreadable(bp){
    var h="<div id='map-pane'><div class='map-box bad' id='map-unreadable'><b>This blueprint carries a map this Designer cannot read.</b><div>Its rows are damaged, or were not written by the Designer. Nothing of it is shown. Remove it, then draft the map again.</div>",c=null,i;
    try{c=ModuleMap.check(bp);}catch(e){c=null;}
    if(c)for(i=0;i<c.problems.length&&i<8;i++)h+="<div>"+esc(c.problems[i].text)+"</div>";
    return h+"<div class='map-actions'><button class='mini del' data-mop='remove'>Remove the map</button></div></div></div>";
  }
  function html(bp){
    if(!H)return "";/* not handed its host yet: an empty pane, never a page that fails to start */
    /* another blueprint is open: nothing of the last one's pane carries over, least of all a draft waiting to be applied */
    if(S.doc!==H.doc()){S.doc=H.doc();closeIconModal();S.iconAsk="";S.proposal=S.refusal=S.cache=null;S.open={};S.active="region";S.fresh=true;S.view="gm";S.zoom=false;S.pane="facts";S.scroll={};S.slide="";S.look=null;S.shut={};}
    if(bp.moduleMap!==undefined&&bp.moduleMap!==null&&!shaped(bp.moduleMap))return unreadable(bp);
    var st=ModuleMap.state(bp),m=bp.moduleMap,h="<div id='map-pane'>"+head(st)+proposal()+keptNote(),i;
    if(!m)return h+"<div class='empty'>Press <b>Draft the map</b>. The model reads your premise and your locations and writes what they state: what each place is, the ways between them, and the things in them. You then correct it and approve it. Until a map is approved, this module plays as it does today.</div></div>";
    if(S.fresh&&m.places.length){S.fresh=false;S.open[m.places[0].id]=true;}/* a map just opened: its first place is expanded, and the region is the selection */
    if(S.active!=="region"&&!byId(m.places,S.active))S.active="region";
    var side="<div class='map-side'>"+checker(st.check)
      +"<div class='map-view'><button class='mini"+(S.view==="gm"?" on":"")+"' data-mop='view' data-id='gm' title='Everything the map states'>The whole map</button><button class='mini"+(S.view==="arrival"?" on":"")+"' data-mop='view' data-id='arrival' title='The selected section as a player first sees it: only what you marked as seen on arrival or commonly known'>The player, on arrival</button></div>"
      +"<div class='map-draw' id='map-draw'><div class='empty'>Drawing&hellip;</div></div></div>";
    var table="<div class='map-table'>"+regionBlock(bp,m);
    for(i=0;i<m.places.length;i++)table+=placeBlock(m,m.places[i],st.check);
    table+="</div>";
    /* a narrow page shows one of the two at a time (#812): the switch, and which one shows */
    var slide=S.slide;S.slide="";
    h+="<div class='map-panes' role='tablist' aria-label='Facts or map'><button class='mini"+(S.pane==="facts"?" on":"")+"' role='tab' aria-selected='"+(S.pane==="facts")+"' data-mop='pane' data-id='facts'>Facts</button><button class='mini"+(S.pane==="map"?" on":"")+"' role='tab' aria-selected='"+(S.pane==="map")+"' data-mop='pane' data-id='map'>Map</button></div>";
    /* enlarged, the drawing takes the full width above the table */
    return h+"<div class='map-cols pane-"+S.pane+(slide?" slide-"+slide:"")+(S.zoom?" zoom":"")+"'>"+(S.zoom?side+table:table+side)+"</div></div>";
  }

  /* ---- the drawing: the selected section, from the facts and the seed ---- */
  /* the drawing wears the page's scheme (owner 2026-11-30): the library's night style on a dark page, ink on a light one */
  function mapStyle(){return document.documentElement.getAttribute("data-theme")==="light"?"ink":"night";}
  function svg(doc,width,reveal){return TnDMaps.renderSVG(TnDMaps.scene.build(doc,mapStyle(),reveal?{reveal:reveal}:{}),{width:width});}
  /* THE PINNED COLUMN IS ALWAYS WHOLE (owner 2026-11-30: "2 areas of dead space where the map doesn't obey the scroll bar").
     The drawing's column is pinned beside the table, so the map stays in view while the rows scroll. Pinned, nothing
     of it can be scrolled to: it was pinned at a fixed 150px, under a header that is taller than that (its top was
     cut off), and a sheet taller than the window hung below it (its bottom was never reached). fit() pins the column
     under the header as it stands NOW and makes it no taller than the window: the checker's list and the layout's
     notes scroll inside their own boxes when they are long, and the drawing takes the room that is left, at its own
     proportions. Enlarged, or on a narrow page where the column is not pinned, everything has its natural size. */
  function fit(){
    var side=document.querySelector("#map-pane .map-side"),cols=document.querySelector("#map-pane .map-cols"),head=H&&H.header?H.header():null,svg,texts,i,top,tail,avail,hs,ws,sum=0,hb=[],fixed,textRoom,draw;
    if(!side)return;
    svg=side.querySelector(".map-svg svg");texts=side.querySelectorAll(".map-check,.map-note");
    if(svg)svg.style.width="";for(i=0;i<texts.length;i++)texts[i].style.maxHeight="";
    top=(head?Math.round(head.getBoundingClientRect().bottom):150)+10;
    side.style.top=top+"px";
    if(getComputedStyle(side).position!=="sticky"||!svg)return;
    hs=svg.getBoundingClientRect().height;ws=svg.getBoundingClientRect().width;if(!hs||!ws)return;
    for(i=0;i<texts.length;i++){hb.push(texts[i].getBoundingClientRect().height);sum+=hb[i];}
    fixed=side.getBoundingClientRect().height-hs-sum;/* the buttons, the captions and the gaps */
    /* what the page still holds below the two columns: at the end of the page the columns' foot stands that far above
       the window's, and a pinned column that reached lower would be pushed up under the header */
    tail=cols?Math.max(12,Math.min(200,Math.ceil(document.documentElement.scrollHeight-(cols.getBoundingClientRect().bottom+window.pageYOffset)))):12;
    avail=window.innerHeight-top-tail-fixed;
    if(hs+sum<=avail)return;
    textRoom=Math.max(60,avail-Math.min(hs,Math.max(200,avail*0.55)));/* the drawing keeps the larger share */
    if(sum>textRoom){for(i=0;i<texts.length;i++)texts[i].style.maxHeight=Math.max(40,Math.floor(textRoom*hb[i]/sum))+"px";sum=textRoom;}
    draw=Math.max(120,avail-sum);
    if(hs>draw)svg.style.width=Math.floor(ws*draw/hs)+"px";
  }
  function paint(){drawNow();fit();}
  function drawNow(){
    if(!H)return;
    var el=document.getElementById("map-draw"),bp=H.bp(),m=bp&&bp.moduleMap;
    if(!el||!m)return;
    S.undrawn=el.offsetParent===null;if(S.undrawn)return;/* #812: the facts are showing on a narrow page; the map is drawn when it is shown */
    var key=ModuleMap.key(m)+"|"+S.view+"|"+S.active+"|"+bp.startingLocation+"|"+bp.startingRegion+"|"+mapStyle();
    if(S.cache&&S.cache.key===key){el.innerHTML=S.cache.html;lookApply();fullButton();return;}
    var h="",plan,arrival=S.view==="arrival",names={},sid,sh,at,know,first,rp,rdoc=null,heard,v,sdoc=null,lost,ni,hits=[],drawable={};
    try{
      plan=ModuleMapLayout.plan(bp);
      if(!plan.ok){el.innerHTML="<div class='empty' id='map-draw-why'>"+esc(plan.why)+"</div>";return;}
      m.places.forEach(function(p){names[p.id]=p.name;if(plan.sheets[p.id]&&!plan.sheets[p.id].skipped)drawable[p.id]=true;});/* drawable: the places with a sheet of their own (#814) */
      /* ONLY THE SELECTED SECTION IS DRAWN (owner 2026-11-30): the region, or one place's sheet */
      sid=(S.active!=="region"&&plan.sheets[S.active])?S.active:null;
      if(arrival){
        /* THE PLAYER'S VIEW, drawn by the game's own function (module-map-view.js): the player knows only what the author
           marked. The region is shown as on arrival at the starting place; a place is shown as the party first stands in
           it (owner 2026-11-30). What the author sees here is what the player gets. */
        know=ModuleMapView.arrival(bp);first=know.visited[0]||plan.start;
        if(!sid){
          rp=ModuleMapView.region(bp,plan,know);rdoc=TnDMaps.generate("region",rp);heard=ModuleMapView.heard(bp,plan,know);
          at=plan.region.spots[plan.start].at;
          S.drawn={view:S.view,active:"region",sheet:null,places:rp.story.places.length,heard:heard.length,style:mapStyle()};/* what this drawing holds, for a host or a test to read */
          h+="<div class='map-cap'>The region, on arrival: the starting place and the ground around it"+(heard.length?", and "+heard.length+" place"+(heard.length===1?"":"s")+" the party has heard of":"")+".</div><div class='map-svg' id='map-region'>"+svg(rdoc,900,{points:[at],paths:[],radius:70})+"</div>";
        }else{
          if(sid!==first)know={visited:[sid],shown:[],travelled:[],heard:[],story:{}};
          v=ModuleMapView.sheet(bp,plan,sid,know);
          S.drawn={view:S.view,active:sid,sheet:sid,style:mapStyle()};
          h+="<div class='map-cap' id='map-sheet-cap'>"+esc(names[sid])+(sid===first?", on arrival":", as the player first sees it")+"</div>";
          if(v.skipped)h+="<div class='empty' id='map-sheet-why'>Not drawn before play: "+esc(v.skipped)+".</div>";
          else{sdoc=v.doc;h+="<div class='map-svg' id='map-sheet'>"+svg(sdoc,700,v.reveal)+"</div>";}
        }
      }else if(!sid){
        S.drawn={view:S.view,active:"region",sheet:null,places:plan.region.params.story.places.length,style:mapStyle()};
        h+="<div class='map-cap'>The region. "+plan.region.order.length+" place"+(plan.region.order.length===1?"":"s")+" set"+(plan.region.unset.length?", "+plan.region.unset.length+" left story-led":"")+".</div><div class='map-svg' id='map-region'>"+svg(rdoc=ModuleMapLayout.draw(plan,"region"),900)+"</div>";
      }else{
        sh=plan.sheets[sid];
        S.drawn={view:S.view,active:sid,sheet:sid,style:mapStyle()};
        h+="<div class='map-cap' id='map-sheet-cap'>"+esc(names[sid])+"</div>";
        if(sh.skipped)h+="<div class='empty' id='map-sheet-why'>Not drawn before play: "+esc(sh.skipped)+".</div>";
        else{sdoc=ModuleMapLayout.draw(plan,sid);h+="<div class='map-svg' id='map-sheet'>"+svg(sdoc,700)+"</div>";}
      }
      hits=hitsOf(sdoc||rdoc);/* #814: what a double-click can open is what THIS drawing shows */
      if(sdoc){lost=ModuleMapLayout.listed(sdoc);if(lost.length)h+="<div class='map-note' id='map-lost'>Found no room on this sheet: "+esc(lost.join(", "))+".</div>";}
      /* what the layout says is shown, not kept to itself (review finding 9) */
      if(plan.notes.length){h+="<div class='map-note' id='map-notes'>";for(ni=0;ni<plan.notes.length;ni++)h+="<div>"+esc(plan.notes[ni])+"</div>";h+="</div>";}
    }catch(e){h+="<div class='empty' id='map-draw-why'>The map library refused: "+esc(e&&e.message||e)+"</div>";}
    S.cache={key:key,html:h,hits:hits,drawable:drawable};el.innerHTML=h;lookApply();fullButton();/* #813: drawn again, the drawing keeps the zoom it had; #816: and wears its full-screen button */
  }

  /* ---- THE ICON PICKER (#809, owner 2026-11-30). A thing on an open-country sheet wears a mark. Its row carries a small
     button that shows the mark it wears now; the button opens a picker with two sections: the map's own marks, and this
     blueprint's own icons. A blueprint's icon is a small line drawing: drawn by a model from a few words, or read off an
     SVG file; either is shown first and added only when the author says so. An icon can be written out as an SVG file.
     What a thing wears is asked of the layout (ModuleMapLayout.mark), so the button shows what the map will draw. ---- */
  var SVG_NS="http://www.w3.org/2000/svg",SVG_FILE_MAX=300000;
  function swatch(mk,size){
    var sc=null;
    try{sc=mk&&mk.mark?TnDMaps.wild.markScene({mark:mk.mark},mapStyle()):TnDMaps.wild.markScene({kind:mk?mk.kind:"custom"},mapStyle());}catch(e){sc=null;}
    return sc?TnDMaps.renderSVG(sc,{width:size||22,paper:false}):"<span class='map-ico-none'>&middot;</span>";
  }
  function markWord(k){var K=TnDMaps.wild.CATALOGUE[k==="plain"?"custom":k];return k==="plain"?"a plain mark":(K?K.word:k);}
  function iconSays(m,t){
    var mk=ModuleMapLayout.mark({moduleMap:m},t.id),ic;
    if(!mk)return "none";
    if(mk.icon){ic=byId(m.icons||[],mk.icon);return (ic?ic.name:"an icon of this blueprint")+" (this blueprint's)";}
    return markWord(mk.kind==="custom"?"plain":mk.kind)+(mk.from==="author"?" (you chose it)":mk.from==="name"?" (from its name)":"");
  }
  function iconButton(m,t){
    return "<button class='mini sq map-ico' data-mop='icon' data-id='"+t.id+"' title='Its icon on the map: "+esc(iconSays(m,t))+". Click to choose another.' aria-label='Choose the icon of "+esc(t.name)+"'>"+swatch(ModuleMapLayout.mark({moduleMap:m},t.id),28)+"</button>";
  }
  function iconTile(pick,mk,word,on,extra){
    return "<div class='map-ico-cell'><button class='map-ico-tile"+(on?" on":"")+"' data-mop='iconpick' data-id='"+esc(pick)+"' aria-pressed='"+(on?"true":"false")+"' title='"+esc(word)+"'>"+swatch(mk,52)+"<span>"+esc(word)+"</span></button>"+(extra||"")+"</div>";
  }
  function iconStatus(text,cls){var el=document.getElementById("map-icon-status");if(el){el.textContent=text||"";el.className=cls||"";}}
  /* IS THE PICKER OPEN? Asked of the page, never remembered: the dialog closes by its own button, a click outside it or
     Escape, and none of those passes through this file. A drawing that lands after the picker closed, or after it was
     opened again, is not used (each request has its number). */
  function pickerOpen(){return !!document.getElementById("map-icon-modal");}
  function closeIconModal(){var el=document.getElementById("map-icon-modal");if(el)el.remove();S.icon=null;S.iconDraft=null;S.iconBusy=false;}
  function iconModal(){
    var m=map(),t=m&&S.icon?byId(m.things,S.icon):null,icons,h,i,byName,el,ask,file,made;
    if(!t){closeIconModal();return;}
    icons=Array.isArray(m.icons)?m.icons:[];
    byName=ModuleMapLayout.mark({moduleMap:{things:[{id:t.id,name:t.name}]}},t.id);
    h="<div class='map-icons'><div class='map-icons-head'><h2>The icon of "+esc(t.name)+"</h2><button class='tbtn' id='map-icon-close'>Close</button></div>";
    h+="<div class='map-icons-sec' id='map-icons-built'><h3>The map&#39;s own marks</h3><div class='map-icons-grid'>";
    h+=iconTile("",byName,"by its name: "+(byName.from==="name"?markWord(byName.kind):"a plain mark"),blank(t.mark));
    for(i=0;i<ModuleMap.MARKS.length;i++)h+=iconTile(ModuleMap.MARKS[i],{kind:ModuleMap.MARKS[i]==="plain"?"custom":ModuleMap.MARKS[i]},markWord(ModuleMap.MARKS[i]),t.mark===ModuleMap.MARKS[i]);
    h+="</div></div>";
    h+="<div class='map-icons-sec' id='map-icons-own'><h3>This blueprint&#39;s icons</h3>";
    if(!icons.length)h+="<div class='empty' id='map-icons-none'>None yet. Draw one below, or import an SVG file.</div>";
    else{
      h+="<div class='map-icons-grid'>";
      for(i=0;i<icons.length;i++)h+=iconTile(icons[i].id,{kind:"custom",mark:{strokes:icons[i].strokes}},icons[i].name,t.mark===icons[i].id,"<div class='map-ico-acts'><button class='mini' data-mop='iconexport' data-id='"+icons[i].id+"' title='Save this icon as an SVG file'>Export</button><button class='mini del' data-mop='icondel' data-id='"+icons[i].id+"' title='Remove this icon from the blueprint'>&#215;</button></div>");
      h+="</div>";
    }
    h+="<div class='map-icons-new'><label for='map-icon-ask'>Draw a new one</label><div class='map-icons-ask'><input id='map-icon-ask' maxlength='"+ModuleMapIcon.DESCRIPTION_MAX+"' placeholder='What it shows: a leaning signpost, an eagle on a crag' value='"+esc(S.iconAsk||"")+"'>"
      +"<button class='mini' data-mop='icondraw'"+(S.iconBusy?" disabled":"")+" title='One request to the model. Nothing is added until you say so.'>&#9998; Draw it</button>"
      +"<button class='mini' data-mop='iconimport' title='Read an icon off an SVG file. Its lines are kept; colours, text and everything else are left out.'>Import an SVG file&hellip;</button><input type='file' id='map-icon-file' accept='.svg,image/svg+xml' style='display:none'></div>"
      +"<div id='map-icon-status' role='status' aria-live='polite'></div>";
    if(S.iconDraft){
      h+="<div class='map-icons-draft' id='map-icon-draft'><div class='map-ico-big'>"+swatch({kind:"custom",mark:{strokes:S.iconDraft.strokes}},72)+"</div><div class='map-icons-draft-side'><label for='map-icon-name'>Its name</label><input id='map-icon-name' maxlength='"+ModuleMap.NAME_MAX+"' value='"+esc(S.iconDraft.name)+"'>";
      for(i=0;i<(S.iconDraft.notes||[]).length;i++)h+="<div class='map-note'>"+esc(S.iconDraft.notes[i])+"</div>";
      h+="<div class='map-actions'><button class='mini' data-mop='iconadd'>Add it to this blueprint</button><button class='mini' data-mop='icondiscard'>Discard</button></div></div></div>";
    }
    h+="</div></div></div>";
    el=H.modal("map-icon-modal",h,{maxWidth:680,closeId:"map-icon-close",outside:true});
    if(!el)return;
    el.addEventListener("click",function(e){var b=e.target&&e.target.closest?e.target.closest("[data-mop]"):null;if(b&&!b.disabled)click(b.getAttribute("data-mop"),b.getAttribute("data-id"),b);});
    ask=document.getElementById("map-icon-ask");
    if(ask){ask.addEventListener("input",function(){S.iconAsk=ask.value;});ask.addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();click("icondraw");}});}
    file=document.getElementById("map-icon-file");
    if(file)file.addEventListener("change",function(){var f=file.files&&file.files[0];file.value="";if(f)importFile(f);});
    made=document.getElementById("map-icon-draft");if(made&&made.scrollIntoView)made.scrollIntoView({block:"nearest"});/* a drawing just made is in view */
  }
  /* a name no other icon of the blueprint has */
  function freeIconName(m,name){
    var base=ModuleMap.norm(name||"").slice(0,ModuleMap.NAME_MAX).trim()||"icon",n=1,out=base,taken={};
    (m.icons||[]).forEach(function(x){taken[ModuleMap.fold(x.name)]=1;});
    while(taken[ModuleMap.fold(out)]){n++;out=base.slice(0,ModuleMap.NAME_MAX-String(n).length-1)+" "+n;}
    return out;
  }
  async function drawIcon(){
    var doc=H.doc(),inp=document.getElementById("map-icon-ask"),request,ticker=null,reply,r,run;
    if(S.iconBusy)return;
    S.iconAsk=inp?inp.value:(S.iconAsk||"");
    try{request=ModuleMapIcon.request(S.iconAsk);}catch(e){iconStatus(e.message,"err");return;}
    S.iconBusy=true;S.iconDraft=null;run=S.iconRun=(S.iconRun||0)+1;iconModal();
    ticker=H.elapsed(document.getElementById("map-icon-status"),"Drawing the icon…");
    try{
      reply=await H.askIcon(request);
      if(ticker)ticker.stop();
      if(run!==S.iconRun)return;/* the picker was opened again since: that one has its own state */
      if(H.doc()!==doc||!pickerOpen()){S.iconBusy=false;S.icon=null;S.iconDraft=null;return;}/* another blueprint, or the picker was closed: the drawing is not used */
      r=ModuleMapIcon.read(reply);S.iconBusy=false;
      if(r.ok){S.iconDraft={name:freeIconName(map(),r.name),strokes:r.strokes,notes:[]};iconModal();iconStatus("Drawn. Look at it, name it, then add it or discard it.","ok");}
      else{iconModal();iconStatus("The drawing was refused: "+r.problems.join(" "),"err");}
    }catch(e){if(ticker)ticker.stop();if(run!==S.iconRun)return;S.iconBusy=false;if(pickerOpen()){iconModal();iconStatus("Drawing the icon failed: "+(e&&e.message||e),"err");}}
  }
  /* THE SHAPES OF AN SVG FILE, as lines in the file's own units. The file is parsed in a document of its own and never
     put into this page: a fresh element is made for each shape, with its geometry copied onto it and nothing else, so
     the browser can say where its line runs (a curve becomes a run of points). No script, style, colour or text of the
     file is used; only whether a shape is filled, and with a light or a dark colour. {shapes, box} or throws. */
  var SVG_GEOMETRY={path:["d"],line:["x1","y1","x2","y2"],polyline:["points"],polygon:["points"],rect:["x","y","width","height","rx","ry"],circle:["cx","cy","r"],ellipse:["cx","cy","rx","ry"]};
  var SVG_CLOSED={polygon:1,rect:1,circle:1,ellipse:1};
  function svgShapes(text){
    var doc,root,live,shapes=[],box=null,vb,SAFE=/^[0-9a-zA-Z\s,.()+\-]*$/;
    if(typeof text!=="string"||!text.trim())throw new Error("The file is empty.");
    if(text.length>SVG_FILE_MAX)throw new Error("The file is too large to be an icon.");
    doc=new DOMParser().parseFromString(text,"image/svg+xml");root=doc.documentElement;
    if(!root||doc.getElementsByTagName("parsererror").length||String(root.localName).toLowerCase()!=="svg")throw new Error("The file is not an SVG drawing.");
    vb=(root.getAttribute("viewBox")||"").trim().split(/[\s,]+/).map(Number);
    if(vb.length===4&&vb.every(function(n){return isFinite(n);})&&vb[2]>0&&vb[3]>0)box={x:vb[0],y:vb[1],w:vb[2],h:vb[3]};
    live=document.createElementNS(SVG_NS,"svg");live.setAttribute("width","10");live.setAttribute("height","10");live.style.cssText="position:absolute;left:-9999px;top:0;visibility:hidden;";
    document.body.appendChild(live);
    function fillOf(node,inherited){
      var f=node.getAttribute("fill"),st=node.getAttribute("style"),m=st?/(?:^|;)\s*fill\s*:\s*([^;]+)/i.exec(st):null;
      if(m)f=m[1];
      return (f===null||f===undefined)?inherited:String(f).trim();
    }
    function put(pts,closed,fill,ctm,exact){
      shapes.push({pts:pts.map(function(p){return ctm?[ctm.a*p[0]+ctm.c*p[1]+ctm.e,ctm.b*p[0]+ctm.d*p[1]+ctm.f]:[p[0],p[1]];}),closed:closed,fill:fill,exact:exact===true});
    }
    /* the corners of a shape made of straight lines only, or null: such a shape is read as it is written, not measured */
    function corners(name,c,piece){
      var nums,out=[],q,m;
      function n(a){var v=Number(c.getAttribute(a)||0);return isFinite(v)?v:0;}
      if(name==="line")return [[n("x1"),n("y1")],[n("x2"),n("y2")]];
      if(name==="rect"&&!c.getAttribute("rx")&&!c.getAttribute("ry"))return [[n("x"),n("y")],[n("x")+n("width"),n("y")],[n("x")+n("width"),n("y")+n("height")],[n("x"),n("y")+n("height")]];
      if(name==="polyline"||name==="polygon"||name==="path"){
        if(name==="path"){m=/^\s*M([-0-9.eE\s,]+)((?:L[-0-9.eE\s,]+)*)\s*Z?\s*$/.exec(piece);if(!m)return null;nums=(m[1]+" "+m[2].replace(/L/g," ")).trim().split(/[\s,]+/).map(Number);}
        else nums=(c.getAttribute("points")||"").trim().split(/[\s,]+/).map(Number);
        if(nums.length<4||nums.length%2||nums.some(function(v){return !isFinite(v);}))return null;
        for(q=0;q<nums.length;q+=2)out.push([nums[q],nums[q+1]]);
        return out;
      }
      return null;
    }
    function sample(el,from,to,closed,fill,ctm){
      var n=Math.max(2,Math.min(300,Math.ceil((to-from)/0.5)+1)),pts=[],i,p;
      if(!(to>from))return;
      for(i=0;i<n;i++){p=el.getPointAtLength(from+(to-from)*i/(n-1));pts.push(ctm?[ctm.a*p.x+ctm.c*p.y+ctm.e,ctm.b*p.x+ctm.d*p.y+ctm.f]:[p.x,p.y]);}
      shapes.push({pts:pts,closed:closed,fill:fill,exact:false});
    }
    function walk(node,parent,fill){
      var kids=node.childNodes,i,c,name,el,g,k,v,f,subs,d,prev,total,closed,mode;
      for(i=0;i<kids.length;i++){
        c=kids[i];if(c.nodeType!==1)continue;name=String(c.localName).toLowerCase();f=fillOf(c,fill);
        if(name==="g"||name==="svg"||name==="a"){
          g=document.createElementNS(SVG_NS,"g");v=c.getAttribute("transform");if(name==="g"&&v&&SAFE.test(v))g.setAttribute("transform",v);
          parent.appendChild(g);walk(c,g,f);continue;
        }
        if(!SVG_GEOMETRY[name])continue;/* text, images, scripts, styles, definitions: not a line */
        el=document.createElementNS(SVG_NS,name);
        for(k=0;k<SVG_GEOMETRY[name].length;k++){v=c.getAttribute(SVG_GEOMETRY[name][k]);if(v!==null&&v.length<=100000)el.setAttribute(SVG_GEOMETRY[name][k],v);}
        v=c.getAttribute("transform");if(v&&SAFE.test(v))el.setAttribute("transform",v);
        parent.appendChild(el);
        mode=ModuleMapIcon.fillOf(f===undefined?"":f);
        if(shapes.length>600)throw new Error("The file holds too many shapes. That is a picture, not an icon.");
        if(name==="path"){
          /* one line for each piece of the path: a "move" starts a new one */
          d=el.getAttribute("d")||"";subs=d.match(/[Mm][^Mm]*/g)||[];prev=0;
          for(k=0;k<subs.length;k++){
            el.setAttribute("d",subs.slice(0,k+1).join(" "));total=el.getTotalLength();
            closed=/[Zz]\s*$/.test(subs[k])||mode!=="none";
            el.setAttribute("d",d);/* measured on the whole path, so a piece that starts relative to the one before it stands where it should */
            v=corners("path",c,subs[k]);
            if(v)put(v,closed,closed?mode:"none",el.getCTM(),true);else sample(el,prev,total,closed,closed?mode:"none",el.getCTM());
            prev=total;
          }
        }else{closed=!!SVG_CLOSED[name]||(name==="polyline"&&mode!=="none");v=corners(name,c,null);if(v)put(v,closed,closed?mode:"none",el.getCTM(),true);else sample(el,0,el.getTotalLength(),closed,closed?mode:"none",el.getCTM());}
      }
    }
    try{walk(root,live,root.getAttribute("fill")===null?undefined:root.getAttribute("fill"));}
    finally{live.remove();}
    return {shapes:shapes,box:box};
  }
  /* an SVG file's text, made into a draft icon the author may add. Returns {ok} for a host or a test. */
  function importSvg(text,name){
    var got,r;
    if(!S.icon||!pickerOpen())return {ok:false,problems:["The icon picker is not open."]};
    try{got=svgShapes(text);}catch(e){iconStatus("The file was not imported: "+(e&&e.message||e),"err");return {ok:false,problems:[String(e&&e.message||e)]};}
    r=ModuleMapIcon.fit(got.shapes,got.box);
    if(!r.ok){iconStatus("The file was not imported: "+r.problems.join(" "),"err");return r;}
    S.iconDraft={name:freeIconName(map(),String(name||"icon").replace(/\.svg$/i,"").replace(/[-_]+/g," ")),strokes:r.strokes,notes:r.notes};
    iconModal();iconStatus("Read from the file. Look at it, name it, then add it or discard it.","ok");
    return {ok:true};
  }
  function importFile(file){
    if(file.size>SVG_FILE_MAX){iconStatus("The file was not imported: it is too large to be an icon.","err");return;}
    var rd=new FileReader();
    rd.onload=function(){importSvg(String(rd.result||""),file.name);};
    rd.onerror=function(){iconStatus("The file could not be read.","err");};
    rd.readAsText(file);
  }
  function iconClick(op,id){
    var m=map(),t=m&&S.icon?byId(m.things,S.icon):null,ic,inp,name,users;
    if(op==="icon"){if(!m||!byId(m.things,id))return true;S.icon=id;S.iconDraft=null;S.iconBusy=false;S.iconRun=(S.iconRun||0)+1;iconModal();return true;}
    if(op==="icondraw"){drawIcon();return true;}
    if(op==="iconimport"){inp=document.getElementById("map-icon-file");if(inp)inp.click();return true;}
    if(op==="icondiscard"){S.iconDraft=null;iconModal();return true;}
    if(!m||!t||!pickerOpen())return op.indexOf("icon")===0;
    if(op==="iconpick"){
      if(blank(id))delete t.mark;else if(ModuleMap.MARKS.indexOf(id)>=0||byId(m.icons||[],id))t.mark=id;else return true;
      closeIconModal();H.changed();H.status("\""+t.name+"\" wears "+iconSays(m,t)+".","ok");return true;
    }
    if(op==="iconadd"){
      if(!S.iconDraft)return true;
      if((m.icons||[]).length>=ModuleMap.ICONS_MAX){iconStatus("A blueprint holds "+ModuleMap.ICONS_MAX+" icons of its own. Remove one first.","err");return true;}
      inp=document.getElementById("map-icon-name");name=freeIconName(m,inp?inp.value:S.iconDraft.name);
      if(!Array.isArray(m.icons))m.icons=[];
      ic={id:ModuleMap.newId(m),name:name,strokes:S.iconDraft.strokes};m.icons.push(ic);t.mark=ic.id;/* made for this thing: it wears it */
      S.iconDraft=null;H.changed();iconModal();iconStatus("\""+name+"\" is added, and \""+t.name+"\" wears it.","ok");return true;
    }
    if(op==="iconexport"){ic=byId(m.icons||[],id);if(ic)try{H.download(ModuleMapIcon.fileName(ic),ModuleMapIcon.toSvg(ic),"image/svg+xml");iconStatus("\""+ic.name+"\" was written to "+ModuleMapIcon.fileName(ic)+".","ok");}catch(e){iconStatus("The icon was not exported: "+(e&&e.message||e),"err");}return true;}
    if(op==="icondel"){
      ic=byId(m.icons||[],id);if(!ic)return true;
      users=m.things.filter(function(x){return x.mark===id;});
      if(users.length&&!H.confirm("Remove the icon \""+ic.name+"\"? "+users.length+" thing"+(users.length===1?" wears":"s wear")+" it and will go back to the mark of "+(users.length===1?"its":"their")+" name."))return true;
      m.icons=m.icons.filter(function(x){return x.id!==id;});if(!m.icons.length)delete m.icons;
      users.forEach(function(x){delete x.mark;});
      H.changed();iconModal();iconStatus("\""+ic.name+"\" is removed."+(users.length?" "+users.length+" thing"+(users.length===1?"":"s")+" went back to "+(users.length===1?"its":"their")+" name's mark.":""),"ok");return true;
    }
    return false;
  }

  /* ---- what a click and an edit do ---- */
  function mine(row){if(row.src&&row.src.by==="draft")row.src={by:"author"};}/* a drafted row the author changes becomes the author's, and its quote goes */
  function put(row,field,value){if(blank(value))delete row[field];else row[field]=value;}
  /* the head (the state and its buttons) and the checker panel, redrawn in place: the table is not touched */
  function refreshHead(){
    var st=ModuleMap.state(H.bp()),h=document.querySelector("#map-pane .map-head"),c=document.getElementById("map-check");
    if(h)h.outerHTML=head(st);if(c)c.outerHTML=checker(st.check);
  }
  function edit(kind,id,field,el,live){
    var m=map(),row,v=el.type==="checkbox"?el.checked:el.value,j;
    if(!m)return;
    row=byId(kind==="place"?m.places:kind==="way"?m.ways:m.things,id);if(!row)return;
    if(field==="known"){put(row,"known",v);}/* the author's mark: the row's facts stay the draft's */
    else if(field==="bearingBack"){put(row,"bearing",blank(v)?v:OPP[v]);mine(row);}
    else if(field==="entrance"){if(v)row.entrance=true;else{delete row.entrance;delete row.leads;}mine(row);}
    else if(field.indexOf("join:")===0){
      j=field.slice(5);row.joins=Array.isArray(row.joins)?row.joins.slice():[];
      if(v&&row.joins.indexOf(j)<0)row.joins.push(j);if(!v)row.joins=row.joins.filter(function(x){return x!==j;});
      if(!row.joins.length)delete row.joins;mine(row);
    }else{
      put(row,field,field==="name"?ModuleMap.norm(v):v);
      if(kind==="place"&&field==="kind"&&v!=="settlement")delete row.form;
      mine(row);
      /* what no longer applies goes with the edit that ended it, and is said: the table has no control left to undo it
         with (review 2026-11-29, finding 20) */
      var off=0;
      if(kind==="place"&&field==="kind"&&!isSite(row))m.things.forEach(function(t){
        if(t.place!==row.id||!(t.entrance===true||!blank(t.leads)||(Array.isArray(t.joins)&&t.joins.length)))return;
        delete t.entrance;delete t.leads;delete t.joins;mine(t);off++;
      });
      if(kind==="place"&&field==="inside")m.things.forEach(function(t){
        if(!Array.isArray(t.joins)||t.joins.indexOf(row.id)<0||t.place===row.inside)return;
        t.joins=t.joins.filter(function(x){return x!==row.id;});if(!t.joins.length)delete t.joins;mine(t);off++;
      });
      if(off){H.changed();H.status(off+" thing"+(off===1?"":"s")+" lost a way in or a join that no longer applies.","warn");return;}
      if(el.tagName==="INPUT"&&el.type!=="checkbox"){
        /* a typed name is committed when the box loses the focus, and the click that took the focus is still on its
           way: a redraw now would swallow it. The draft is marked unsaved at once; the pane is redrawn by that click,
           or a moment later when there was none (review 2026-11-29, finding 19). */
        H.dirty();refreshHead();/* the state and Approve follow each keystroke, so the button a click is heading for is the true one */
        if(!live){S.pending=true;window.setTimeout(function(){if(S.pending){S.pending=false;H.rerender();}},250);}
        return;
      }
    }
    H.changed();
  }
  async function draft(){
    var bp=H.bp(),doc=H.doc(),request,ticker,reply,r;
    if(S.busy)return;
    try{request=ModuleMapDraft.request(bp);}catch(e){H.status(e.message,"err");return;}
    S.busy=true;S.proposal=null;S.refusal=null;H.rerender();
    ticker=H.ticker("Drafting the map…");
    try{
      reply=await H.ask(request);
      if(H.doc()!==doc)throw new Error("another blueprint was opened while its map was being drafted. The draft was not used.");
      r=ModuleMapDraft.read(H.bp(),reply,{seed:newSeed()});
      ticker.stop();
      if(r.ok){S.proposal={reply:reply,read:r};H.status("A draft of the map is ready to read. Nothing has changed yet.","ok");}
      else{S.refusal=r.problems.map(function(p){return p.text;});H.status("The draft was refused. Nothing changed.","err");}
    }catch(e){ticker.stop();H.status("Drafting the map failed: "+(e&&e.message||e),"err");}
    finally{S.busy=false;H.rerender();}
  }
  /* ---- TWO VIEWS ON A NARROW PAGE (#812, owner 2026-12-01, the phone: "scrolling all the way down to see the map is
     awkward. let's add swipe left and swipe right to move between the attributes and the map") ----
     Under 900px the table and the drawing no longer stand one under the other: the tab shows ONE of them, the facts
     first, with a switch above (Facts, Map) and a swipe: left for the map, right for the facts. A wide page is as it
     was, both side by side, and neither the switch nor a swipe does anything there. Which view shows is view state
     (S.pane), never the file. Each view keeps its own place on the page: the map opens at its top, and the facts come
     back where they were left. A swipe is one finger, at least SWIPE_MIN across, clearly more across than down, within
     SWIPE_MS, that starts inside the tab (which does not reach the screen's edges, where the browser has its own
     back and forward); it is not taken from a field being typed in (the finger moves the caret there); and on a
     page pinched larger, where one finger moves across the page, only once the page stands at that side's edge. The page itself gives up the browser's sideways overscroll
     (html{overscroll-behavior-x:none}): in Chrome a sideways swipe on a page that cannot scroll sideways goes back or
     forward in history, which took the author out of the Designer. */
  var SWIPE_MIN=56,SWIPE_SLOPE=1.8,SWIPE_MS=700;
  function narrow(){var bar=document.querySelector("#map-pane .map-panes");return !!bar&&getComputedStyle(bar).display!=="none";}
  function setPane(to){
    var bar,head,y,was=window.pageYOffset,top;
    to=to==="map"?"map":"facts";if(!map()||S.pane===to)return;
    S.scroll[S.pane]=was;S.slide=to==="map"?"next":"prev";S.pane=to;H.rerender();
    bar=document.querySelector("#map-pane .map-panes");if(!bar||!narrow())return;
    y=S.scroll[to];
    if(typeof y!=="number"){/* first shown: at its top when the page stood below it, else where the page stood (a shorter view must not throw the page to its start) */
      head=H.header?H.header():null;top=Math.max(0,Math.round(bar.getBoundingClientRect().top+window.pageYOffset-(head?head.getBoundingClientRect().height:0)-8));
      y=Math.min(was,top);
    }
    window.scrollTo(0,y);
  }
  function swipeStart(e){
    var t=e.touches&&e.touches.length===1?e.touches[0]:null,el=e.target,vv=window.visualViewport;
    S.touch=null;
    if(!t||!el||!el.closest||!el.closest("#map-pane")||!narrow())return;
    if((el.tagName==="INPUT"||el.tagName==="TEXTAREA")&&document.activeElement===el)return;/* a field being typed in */
    /* a page pinched larger (the owner zooms the drawing this way; a phone also zooms into a field) is moved across by one
       finger: a swipe counts only from the side the page already stands at, so the finger first moves the page to its edge */
    S.touch={x:t.clientX,y:t.clientY,lx:t.clientX,ly:t.clientY,at:Date.now(),left:!vv||vv.offsetLeft<=1,right:!vv||vv.offsetLeft+vv.width>=document.documentElement.clientWidth-1};
  }
  function swipeMove(e){if(!S.touch||!e.touches||!e.touches[0])return;S.touch.lx=e.touches[0].clientX;S.touch.ly=e.touches[0].clientY;}/* a second finger comes down as a touchstart of its own, which ends the swipe there */
  function swipeEnd(e){
    var t=S.touch,c=e.changedTouches&&e.changedTouches[0],dx,dy;
    S.touch=null;if(!t)return;
    if(c){t.lx=c.clientX;t.ly=c.clientY;}
    dx=t.lx-t.x;dy=t.ly-t.y;
    if(Date.now()-t.at>SWIPE_MS||Math.abs(dx)<SWIPE_MIN||Math.abs(dx)<Math.abs(dy)*SWIPE_SLOPE)return;
    if(dx<0?!t.right:!t.left)return;
    setPane(dx<0?"map":"facts");
  }
  /* ---- THE DRAWING ZOOMS AND MOVES (#813, owner 2026-12-02. The desktop: "The wheel scrolls the page up and down
     instead of zooming. doubleclick just toggle full screen twice"; asked whether to hold Alt: "yes, no alt". The
     phone: "there seems to be a maximum zoom ... it's vector art, allow as much zoom as the user wants") ----
     The drawing is vector art, so its WINDOW onto the sheet is what changes (the svg's viewBox): it is sharp at every
     size, and the ceiling is LOOK_MAX times, far past anything a sheet holds (the browser's own pinch stops near five).
     The mouse: the wheel over the drawing zooms toward the pointer and the page stays where it is; with nothing to
     zoom out of (the fit) the wheel is the page's again. A drag moves a zoomed drawing; a double-click zooms in once
     (on empty ground, since #814: on a place it opens the place).
     Enlarge is a button (#816: an icon in the drawing's corner): it used to be a click on the drawing, which a
     double-click pressed twice.
     Touch: two fingers on the drawing zoom and move IT, never the page; one finger moves a zoomed drawing; at the fit
     one finger scrolls the page or swipes between the two views as before (the style gives the browser the vertical
     pan at the fit and nothing once zoomed). There are no zoom buttons (#816).
     S.look = {key, k, cx, cy}: how many times larger, and the point of the sheet at the middle; null at the fit. It is
     kept while the facts are edited and the pane is drawn again, and dropped for another section or the other view. */
  var LOOK_MAX=100000,LOOK_STEP=1.6,LOOK_WHEEL=0.0016,LOOK_PINCH=0.01;
  function lookKey(){return S.active+"|"+S.view;}
  function lookWrap(){return document.querySelector("#map-draw .map-svg");}
  function lookBase(svg){/* the whole sheet: the viewBox the library wrote, kept on the svg itself */
    var b=svg.getAttribute("data-base"),v;
    if(!b){b=svg.getAttribute("viewBox")||"";svg.setAttribute("data-base",b);}
    v=b.trim().split(/[\s,]+/).map(Number);
    return v.length===4&&v[2]>0&&v[3]>0?{x:v[0],y:v[1],w:v[2],h:v[3]}:null;
  }
  function lookNow(b){var L=S.look&&S.look.key===lookKey()?S.look:null;return L||{key:lookKey(),k:1,cx:b.x+b.w/2,cy:b.y+b.h/2};}
  function lookApply(){
    var wrap=lookWrap(),svg=wrap?wrap.querySelector("svg"):null,b=svg?lookBase(svg):null,L,w,h;
    if(!b)return;
    L=lookNow(b);
    if(!(L.k>1.0001)){S.look=null;svg.setAttribute("viewBox",[b.x,b.y,b.w,b.h].join(" "));wrap.classList.remove("zoomed");return;}
    w=b.w/L.k;h=b.h/L.k;
    L.cx=Math.min(b.x+b.w-w/2,Math.max(b.x+w/2,L.cx));L.cy=Math.min(b.y+b.h-h/2,Math.max(b.y+h/2,L.cy));/* the window stays on the sheet */
    S.look=L;svg.setAttribute("viewBox",[L.cx-w/2,L.cy-h/2,w,h].join(" "));wrap.classList.add("zoomed");
  }
  function lookZoom(px,py,f){/* f times larger, the point of the sheet under (px,py) staying under it */
    var wrap=lookWrap(),svg=wrap?wrap.querySelector("svg"):null,b=svg?lookBase(svg):null,r,L,k;
    if(!b||!(f>0))return;
    r=svg.getBoundingClientRect();if(!r.width||!r.height)return;
    L=lookNow(b);k=Math.min(LOOK_MAX,L.k*f);/* smaller than the sheet is the fit (lookApply) */
    L.cx+=((px-r.left)/r.width-0.5)*(b.w/L.k-b.w/k);L.cy+=((py-r.top)/r.height-0.5)*(b.h/L.k-b.h/k);L.k=k;S.look=L;lookApply();
  }
  function lookMove(dx,dy){/* the drawing follows the hand by (dx,dy) on the screen */
    var wrap=lookWrap(),svg=wrap?wrap.querySelector("svg"):null,b=svg?lookBase(svg):null,r,L;
    if(!b||!S.look||S.look.key!==lookKey())return;
    r=svg.getBoundingClientRect();if(!r.width||!r.height)return;
    L=S.look;L.cx-=dx/r.width*(b.w/L.k);L.cy-=dy/r.height*(b.h/L.k);lookApply();
  }
  function lookStep(f){var w=lookWrap(),r=w?w.getBoundingClientRect():null;if(r)lookZoom(r.left+r.width/2,r.top+r.height/2,f);}
  /* ---- THE FULL-SCREEN BUTTON (#816, owner 2026-12-02, a screenshot with the row + , - , Fit , Enlarge struck out:
     "We don't need the controls ... Rather than 'Enlarge', just put a full screen icon in the bottom right corner") ----
     One icon button in the drawing's bottom right corner gives the drawing the full width above the table, and puts
     it back. It is set into the drawing each time the drawing is put on the page (never into the kept copy, since it
     says which way it goes). The wheel, a drag, a double-click and two fingers zoom; there are no zoom buttons. The
     ops lookin, lookout and lookfit stay for a host and the tests (DesignerMap.click). */
  var FULL_OUT="<svg viewBox='0 0 20 20' width='18' height='18' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M3 8V3h5M12 3h5v5M17 12v5h-5M8 17H3v-5'/></svg>",
    FULL_IN="<svg viewBox='0 0 20 20' width='18' height='18' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M8 3v5H3M17 8h-5V3M12 17v-5h5M3 12h5v5'/></svg>";
  function fullButton(){
    var wrap=lookWrap(),b,say;
    if(!wrap)return;
    say=S.zoom?"Put the drawing back beside the table":"Give the drawing the full width";
    b=document.createElement("button");b.type="button";b.className="map-full";b.setAttribute("data-mop","zoom");b.setAttribute("aria-label",say);b.setAttribute("aria-pressed",S.zoom?"true":"false");b.title=say;b.innerHTML=S.zoom?FULL_IN:FULL_OUT;
    wrap.appendChild(b);
  }
  function onDrawing(e){return e.target&&e.target.closest&&!e.target.closest(".map-full")?e.target.closest("#map-draw .map-svg"):null;}/* the full-screen button stands on the drawing and is not the drawing */
  function lookWheel(e){
    var d,f;
    if(!onDrawing(e))return;
    d=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?400:1);f=Math.exp(-d*(e.ctrlKey?LOOK_PINCH:LOOK_WHEEL));/* with Ctrl it is a trackpad's pinch, in small steps */
    if(f<1&&!S.look)return;/* at the fit there is nothing to zoom out of: the wheel is the page's */
    e.preventDefault();lookZoom(e.clientX,e.clientY,f);
  }
  function lookDown(e){if(e.button!==0||!onDrawing(e)||!S.look)return;S.drag={x:e.clientX,y:e.clientY};e.preventDefault();}
  function lookDrag(e){if(!S.drag)return;lookMove(e.clientX-S.drag.x,e.clientY-S.drag.y);S.drag={x:e.clientX,y:e.clientY};}
  /* ---- A DOUBLE-CLICK OPENS WHAT IS UNDER THE POINTER (#814, owner 2026-12-02: "now that the mousewheel works for
     zooming in/out, let's use double click to open the section under the cursor if appropriate. So if I'm on the main
     region, and double click on The boundary clearing, switch the map view to the boundary clearing and open the
     boundary clearing pane") ----
     What is under the pointer is a thing of the DRAWN sheet (hitsOf: the game's own list, atlasThings, so the player's
     view offers only what the player's view shows): the one whose name was double-clicked, else the nearest one within
     HIT_PX on the screen. A place opens: its section is expanded and brought into view, and the drawing changes to its
     sheet; a place with no drawing of its own (a chamber of a cave) keeps the sheet it is drawn on. An entrance or a way
     opens the place it leads to. A plain thing shows its row in the facts. Anything else, and empty ground, zooms in
     once as before. */
  var HIT_PX=26;
  function hitsOf(doc){
    var out=[];
    if(!doc||typeof atlasThings!=="function")return out;
    try{atlasThings(doc).forEach(function(t){if(!t.unplaced)out.push({id:String(t.id),name:t.name,x:t.x,y:t.y});});}
    catch(e){console.warn("[designer map] the drawing's things could not be listed, so a double-click opens nothing: "+(e&&e.message||e));}
    return out;
  }
  function lookHit(e){
    var wrap=onDrawing(e),svg=wrap?wrap.querySelector("svg"):null,hits=S.cache&&S.cache.hits||[],r,vb,x,y,per,txt,name,toName,i,d,n,best=null,bd=0,named=false;
    if(!svg||!hits.length)return null;
    r=svg.getBoundingClientRect();vb=(svg.getAttribute("viewBox")||"").trim().split(/[\s,]+/).map(Number);
    if(!r.width||!r.height||vb.length!==4)return null;
    x=vb[0]+(e.clientX-r.left)/r.width*vb[2];y=vb[1]+(e.clientY-r.top)/r.height*vb[3];per=vb[2]/r.width;/* the point of the sheet, and how much of the sheet one pixel is */
    txt=e.target&&e.target.closest?e.target.closest("text"):null;name=txt?ModuleMap.fold(txt.textContent):null;
    toName=txt?ModuleMap.fold(String(txt.textContent).replace(/^\s*to\s+/i,"")):null;/* a way at a sheet's edge is labelled "to The Twilight Marsh" */
    for(i=0;i<hits.length;i++){
      d=Math.sqrt((hits[i].x-x)*(hits[i].x-x)+(hits[i].y-y)*(hits[i].y-y));n=name!==null&&(ModuleMap.fold(hits[i].name)===name||ModuleMap.fold(hits[i].name)===toName);
      if(n?(!named||d<bd):(!named&&d<=HIT_PX*per&&(!best||d<bd))){best=hits[i];bd=d;named=n;}/* a name that was double-clicked wins over a nearer point */
    }
    return best;
  }
  function lookOpen(e){
    var hit=lookHit(e),m=map(),here=S.drawn&&S.drawn.sheet||null,p,w,t=null,el;
    if(!hit||!m)return false;
    p=byId(m.places,hit.id);
    if(!p){w=byId(m.ways,hit.id);if(w&&here)p=byId(m.places,w.from===here?w.to:w.from);}/* a way out of this place: the place at its other end */
    if(!p){t=byId(m.things,hit.id);if(t&&t.leads)p=byId(m.places,t.leads);}/* an entrance: the place it leads to */
    if(p){
      if(S.cache.drawable[p.id])S.active=p.id;/* a place with no drawing of its own keeps the sheet it is drawn on */
      S.open[p.id]=true;H.rerender();
      el=document.querySelector("#map-pane [data-place='"+p.id+"'] .map-ph");
    }else{
      if(!t||narrow())return false;/* a thing's row is in the facts, which a narrow page is not showing */
      S.open[t.place]=true;delete S.shut[t.id];H.rerender();
      el=document.querySelector("#map-pane [data-row='"+t.id+"']");
    }
    if(el&&el.offsetParent!==null&&el.scrollIntoView)el.scrollIntoView({block:"center"});
    return true;
  }
  function lookDouble(e){if(!onDrawing(e))return;e.preventDefault();if(lookOpen(e))return;lookZoom(e.clientX,e.clientY,2);}
  function lookSpan(t){var dx=t[1].clientX-t[0].clientX,dy=t[1].clientY-t[0].clientY;return {d:Math.sqrt(dx*dx+dy*dy),x:(t[0].clientX+t[1].clientX)/2,y:(t[0].clientY+t[1].clientY)/2};}
  function lookTouchStart(e){
    var t=e.touches;S.pinch=null;S.finger=null;
    if(!t||!onDrawing(e))return;
    if(t.length===2){S.touch=null;S.pinch=lookSpan(t);}
    else if(t.length===1&&S.look){S.touch=null;S.finger={x:t[0].clientX,y:t[0].clientY};}/* a zoomed drawing is moved by one finger, so that finger is no swipe */
  }
  function lookTouchMove(e){
    var t=e.touches,p;
    if(S.pinch&&t&&t.length===2){
      e.preventDefault();p=lookSpan(t);
      if(S.pinch.d>0&&p.d>0)lookZoom(p.x,p.y,p.d/S.pinch.d);
      lookMove(p.x-S.pinch.x,p.y-S.pinch.y);S.pinch=p;
    }else if(S.finger&&t&&t.length===1){
      e.preventDefault();lookMove(t[0].clientX-S.finger.x,t[0].clientY-S.finger.y);S.finger={x:t[0].clientX,y:t[0].clientY};
    }
  }
  function lookTouchEnd(e){var t=e.touches;S.pinch=null;S.finger=t&&t.length===1&&S.look?{x:t[0].clientX,y:t[0].clientY}:null;}/* one finger left of two goes on moving the drawing */
  function click(op,id,el){
    var bp=H.bp(),m=map(),p,w,t,st,i;
    S.pending=false;/* this click redraws the pane itself */
    if(typeof op==="string"&&op.indexOf("icon")===0&&iconClick(op,id))return;
    if(op==="draft"){draft();return;}
    if(op==="dismiss"){S.proposal=null;S.refusal=null;H.rerender();return;}
    if(op==="apply"){
      if(!S.proposal)return;
      /* the reply is read again, onto the map as it is NOW: what the author did while the draft waited is kept (review finding 3) */
      var again=ModuleMapDraft.read(bp,S.proposal.reply,{seed:S.proposal.read.map.seed});S.proposal=null;
      if(!again.ok){S.refusal=again.problems.map(function(x){return x.text;});H.rerender();H.status("The map changed while the draft waited, and the draft no longer fits it. Nothing changed.","err");return;}
      S.kept=[];S.keptNew=0;bp.moduleMap=again.map;settle(bp);H.changed();H.status("The draft is applied. Read it, correct it, then approve.","ok");return;
    }
    if(!m)return;
    if(op==="open"){if(id!=="region"&&!byId(m.places,id))return;S.active=id;if(id!=="region")S.open[id]=true;H.rerender();return;}/* the title bar: select it, and expand it */
    if(op==="foldthing"){if(S.shut[id])delete S.shut[id];else if(byId(m.things,id))S.shut[id]=true;H.rerender();return;}/* a thing's bar: fold its pane, or open it */
    if(op==="fold"){if(S.open[id])delete S.open[id];else if(byId(m.places,id))S.open[id]=true;H.rerender();return;}/* the triangle: expand or collapse, select nothing */
    if(op==="view"){S.view=id==="arrival"?"arrival":"gm";H.rerender();return;}
    if(op==="zoom"){S.zoom=!S.zoom;H.rerender();return;}
    if(op==="pane"){setPane(id);return;}
    if(op==="lookin"){lookStep(LOOK_STEP);return;}
    if(op==="lookout"){lookStep(1/LOOK_STEP);return;}
    if(op==="lookfit"){S.look=null;lookApply();return;}
    if(op==="goto"){
      p=byId(m.places,id);w=byId(m.ways,id);t=byId(m.things,id);
      i=p?p.id:w?w.from:t?t.place:null;if(t)delete S.shut[t.id];/* #817: a finding opens its thing's pane */if(i){S.open[i]=true;S.active=i;}S.pane="facts";H.rerender();/* #812: a finding leads to its row, which is in the facts */
      el=document.querySelector("[data-row='"+id+"']")||(i?document.querySelector("[data-place='"+i+"']"):null);if(el&&el.scrollIntoView)el.scrollIntoView({block:"center"});
      return;
    }
    if(op==="ground"){m.seed=newSeed();H.changed();H.status("New ground. Look at the drawing, then approve.","");return;}
    if(op==="approve"){
      st=ModuleMap.state(bp);if(!st.check.ok){H.status("The map has problems. Fix them before approving.","err");return;}
      S.kept=[];S.keptNew=0;/* read and approved: the note has been answered (#822) */m.approved=st.key;H.changed();H.status("The map is approved"+(st.check.stats.unset?"; "+st.check.stats.unset+" place"+(st.check.stats.unset===1?" stays":"s stay")+" story-led":"")+".","ok");return;
    }
    if(op==="remove"){if(!H.confirm("Remove the map from this blueprint? The module then plays story-led."))return;delete bp.moduleMap;S.kept=[];S.keptNew=0;S.open={};S.active="region";S.fresh=true;S.cache=null;H.changed();return;}
    if(op==="delway"){for(i=m.ways.length-1;i>=0;i--)if(m.ways[i].id===id)m.ways.splice(i,1);H.changed();return;}
    if(op==="delthing"){
      for(i=m.things.length-1;i>=0;i--)if(m.things[i].id===id)m.things.splice(i,1);
      m.things.forEach(function(x){if(x.near===id)delete x.near;if(Array.isArray(x.joins)){x.joins=x.joins.filter(function(j){return j!==id;});if(!x.joins.length)delete x.joins;}});
      H.changed();return;
    }
    if(op==="addway"){
      el=document.getElementById("map-addway-"+id);if(!el||!el.value)return;
      m.ways.push({id:ModuleMap.newId(m),from:id,to:el.value,src:{by:"author"}});H.changed();return;
    }
    if(op==="addthing"){
      var n=1,taken={};m.things.forEach(function(x){if(x.place===id)taken[ModuleMap.fold(x.name)]=1;});
      while(taken["new thing "+n])n++;
      m.things.push({id:ModuleMap.newId(m),place:id,name:"new thing "+n,src:{by:"author"}});H.changed();return;
    }
  }
  function wire(root){
    root.addEventListener("click",function(e){
      var t=e.target&&e.target.closest?e.target.closest("[data-mop]"):null;
      if(t&&!t.disabled)click(t.getAttribute("data-mop"),t.getAttribute("data-id"),t);
    });
    document.addEventListener("tnd:theme",function(){H.rerender();if(S.icon&&pickerOpen())iconModal();});
    window.addEventListener("resize",function(){if(S.undrawn)paint();else fit();});/* the window changed: the pinned column is fitted to it again; a drawing that waited for its view (#812) is drawn when a wider page shows it */
    root.addEventListener("touchstart",swipeStart,{passive:true});root.addEventListener("touchmove",swipeMove,{passive:true});root.addEventListener("touchend",swipeEnd,{passive:true});root.addEventListener("touchcancel",function(){S.touch=null;},{passive:true});/* #812 */
    /* #813: the drawing zooms and moves. After the swipe's listeners, so a finger the drawing takes is no swipe; the wheel and the moving touch are not passive, since they keep the page still */
    root.addEventListener("wheel",lookWheel,{passive:false});root.addEventListener("mousedown",lookDown);window.addEventListener("mousemove",lookDrag);window.addEventListener("mouseup",function(){S.drag=null;});root.addEventListener("dblclick",lookDouble);
    root.addEventListener("touchstart",lookTouchStart,{passive:true});root.addEventListener("touchmove",lookTouchMove,{passive:false});root.addEventListener("touchend",lookTouchEnd,{passive:true});root.addEventListener("touchcancel",function(){S.pinch=null;S.finger=null;},{passive:true});
    root.addEventListener("gesturestart",function(e){if(onDrawing(e))e.preventDefault();});/* Safari's own pinch of the page, where the style is not enough */
    if(window.ResizeObserver&&H.header&&H.header())new ResizeObserver(fit).observe(H.header());/* the header grew or shrank (a status line, a wrapped row): the pin follows it *//* Dark mode switched: the drawing is drawn again in the other style */
    root.addEventListener("keydown",function(e){/* a title bar is a button: Enter and Space press it */
      var t=(e.key==="Enter"||e.key===" ")&&e.target&&e.target.classList&&(e.target.classList.contains("map-ph")||e.target.classList.contains("map-th"))?e.target:null;
      if(t){e.preventDefault();click(t.getAttribute("data-mop"),t.getAttribute("data-id"),t);}
    });
    root.addEventListener("input",function(e){/* a name, as it is typed */
      var a=e.target&&e.target.tagName==="INPUT"&&e.target.type!=="checkbox"&&e.target.getAttribute?e.target.getAttribute("data-mset"):null,x;
      if(!a)return;x=a.split("|");edit(x[0],x[1],x.slice(2).join("|"),e.target,true);
      if(x[0]==="thing"&&x[2]==="name"){var pane=e.target.closest(".map-thing"),bar=pane?pane.querySelector(".map-th b"):null;if(bar)bar.textContent=e.target.value;}/* #817: the pane's bar follows the name as it is typed */
    });
    root.addEventListener("change",function(e){
      var a=e.target&&e.target.getAttribute?e.target.getAttribute("data-mset"):null,x;
      if(!a)return;x=a.split("|");edit(x[0],x[1],x.slice(2).join("|"),e.target);
    });
  }
  /* what publishing says of the map: nothing when it is approved */
  function publishNote(bp){var s=ModuleMap.state(bp).state;return s==="approved"?"":s==="none"?"This module has no map and will play story-led.":"This module's map is not approved, so it will play story-led.";}
  return {host:host,html:html,paint:paint,importSvg:importSvg,svgShapes:svgShapes,settle:settle,gone:function(){var g=S.gone;S.gone=0;return g;},kept:function(){var k=S.keptNew;S.keptNew=0;return k;},wire:wire,click:click,edit:edit,publishNote:publishNote,view:function(){return S;}};
})();
