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
//                            no taller than the window (fit).
//   DesignerMap.settle(bp)   the map follows the Locations tab: a renamed location renames its place, a deleted one takes
//                            its place, ways and things with it. Returns how many rows went.
//   DesignerMap.wire(root)   the pane's clicks and edits, once.
// View state lives here and in `_mid` on a location (the id of its place; stripped from every file like all `_` fields).
var DesignerMap=(function(){
  /* open: the sections that are expanded, any number. active: the ONE section that is selected, "region" or a place's id;
     only the active section is drawn (owner 2026-11-30). */
  var H=null,S={open:{},active:"region",fresh:true,proposal:null,refusal:null,view:"gm",zoom:false,busy:false,cache:null,linked:{},gone:0,sdoc:null};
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
  function sel(kind,id,field,list,value,none,says,title){return "<select data-mset='"+kind+"|"+id+"|"+field+"' title='"+esc(title||field)+"' aria-label='"+esc(title||field)+"'>"+options(list,value,none,says)+"</select>";}
  function source(row){return row.src&&row.src.by==="draft"?"<div class='map-src' title='the words of your module this came from'>&ldquo;"+esc(row.src.quote)+"&rdquo;</div>":"<div class='map-src mine'>yours</div>";}
  function findings(list,id){return list.filter(function(f){return f.id===id;});}

  /* ---- the map follows the Locations tab ---- */
  function settle(bp){
    var m=bp&&bp.moduleMap,locs=bp&&Array.isArray(bp.locations)?bp.locations:[],i,j,p,l,linked={},gone=0,dead={};
    if(H&&S.sdoc!==H.doc()){S.sdoc=H.doc();S.linked={};}/* another blueprint: what was linked in the last one says nothing here */
    if(!shaped(m)){/* no map, or one this page cannot read: no link outlives it (a new map starts its ids again at m1; review finding 1) */
      for(i=0;i<locs.length;i++)if(locs[i]&&locs[i]._mid)delete locs[i]._mid;
      S.linked={};return 0;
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
  function thingRow(m,t,p){
    var others=m.things.filter(function(x){return x.place===p.id&&x.id!==t.id;}).map(function(x){return [x.id,x.name];}),inner=m.places.filter(function(x){return x.inside===p.id;}).map(function(x){return [x.id,x.name];});
    var h="<div class='map-row' data-row='"+t.id+"'><input class='map-name' data-mset='thing|"+t.id+"|name' maxlength='"+ModuleMap.NAME_MAX+"' value='"+esc(t.name)+"' aria-label='name'>"
      +sel("thing",t.id,"bearing",ModuleMap.BEARINGS,t.bearing||"","no direction: the layout chooses",null,"direction within the place")
      +sel("thing",t.id,"near",others.concat(m.places.filter(function(x){return x.id!==p.id;}).map(function(x){return [x.id,x.name];})),t.near||"","beside nothing",null,"beside")
      +sel("thing",t.id,"known",ModuleMap.KNOWN,t.known||"",KNOWN_SAYS[""],KNOWN_SAYS,"what the player knows")
      +"<button class='mini sq del' data-mop='delthing' data-id='"+t.id+"' title='Remove this thing'>&#215;</button>";
    if(isSite(p)){
      h+="<div class='map-site'><label><input type='checkbox' data-mset='thing|"+t.id+"|entrance'"+(t.entrance===true?" checked":"")+"> a way in from outside</label>";
      if(t.entrance===true)h+=sel("thing",t.id,"leads",m.places.filter(function(x){return x.id!==p.id;}).map(function(x){return [x.id,x.name];}),t.leads||"","opens onto: not stated",null,"opens onto");
      var joinable=others.concat(inner),k;
      if(joinable.length){h+="<span class='map-joins'>joins:";for(k=0;k<joinable.length;k++)h+=" <label><input type='checkbox' data-mset='thing|"+t.id+"|join:"+joinable[k][0]+"'"+(Array.isArray(t.joins)&&t.joins.indexOf(joinable[k][0])>=0?" checked":"")+">"+esc(joinable[k][1])+"</label>";h+="</span>";}
      h+="</div>";
    }
    return h+source(t)+"</div>";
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
    m.things.forEach(function(t){if(t.place===p.id)h+=thingRow(m,t,p);});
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
    if(S.doc!==H.doc()){S.doc=H.doc();S.proposal=S.refusal=S.cache=null;S.open={};S.active="region";S.fresh=true;S.view="gm";S.zoom=false;}
    if(bp.moduleMap!==undefined&&bp.moduleMap!==null&&!shaped(bp.moduleMap))return unreadable(bp);
    var st=ModuleMap.state(bp),m=bp.moduleMap,h="<div id='map-pane'>"+head(st)+proposal(),i;
    if(!m)return h+"<div class='empty'>Press <b>Draft the map</b>. The model reads your premise and your locations and writes what they state: what each place is, the ways between them, and the things in them. You then correct it and approve it. Until a map is approved, this module plays as it does today.</div></div>";
    if(S.fresh&&m.places.length){S.fresh=false;S.open[m.places[0].id]=true;}/* a map just opened: its first place is expanded, and the region is the selection */
    if(S.active!=="region"&&!byId(m.places,S.active))S.active="region";
    var side="<div class='map-side'>"+checker(st.check)
      +"<div class='map-view'><button class='mini"+(S.view==="gm"?" on":"")+"' data-mop='view' data-id='gm' title='Everything the map states'>The whole map</button><button class='mini"+(S.view==="arrival"?" on":"")+"' data-mop='view' data-id='arrival' title='The selected section as a player first sees it: only what you marked as seen on arrival or commonly known'>The player, on arrival</button></div>"
      +"<div class='map-draw' id='map-draw' data-mop='zoom' title='Click the drawing to enlarge it, and again to put it back beside the table'><div class='empty'>Drawing&hellip;</div></div></div>";
    var table="<div class='map-table'>"+regionBlock(bp,m);
    for(i=0;i<m.places.length;i++)table+=placeBlock(m,m.places[i],st.check);
    table+="</div>";
    /* enlarged, the drawing takes the full width above the table */
    return h+"<div class='map-cols"+(S.zoom?" zoom":"")+"'>"+(S.zoom?side+table:table+side)+"</div></div>";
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
    var key=ModuleMap.key(m)+"|"+S.view+"|"+S.active+"|"+bp.startingLocation+"|"+bp.startingRegion+"|"+mapStyle();
    if(S.cache&&S.cache.key===key){el.innerHTML=S.cache.html;return;}
    var h="",plan,arrival=S.view==="arrival",names={},sid,sh,at,know,first,rp,rdoc,heard,v,sdoc=null,lost,ni;
    try{
      plan=ModuleMapLayout.plan(bp);
      if(!plan.ok){el.innerHTML="<div class='empty' id='map-draw-why'>"+esc(plan.why)+"</div>";return;}
      m.places.forEach(function(p){names[p.id]=p.name;});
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
        h+="<div class='map-cap'>The region. "+plan.region.order.length+" place"+(plan.region.order.length===1?"":"s")+" set"+(plan.region.unset.length?", "+plan.region.unset.length+" left story-led":"")+".</div><div class='map-svg' id='map-region'>"+svg(ModuleMapLayout.draw(plan,"region"),900)+"</div>";
      }else{
        sh=plan.sheets[sid];
        S.drawn={view:S.view,active:sid,sheet:sid,style:mapStyle()};
        h+="<div class='map-cap' id='map-sheet-cap'>"+esc(names[sid])+"</div>";
        if(sh.skipped)h+="<div class='empty' id='map-sheet-why'>Not drawn before play: "+esc(sh.skipped)+".</div>";
        else{sdoc=ModuleMapLayout.draw(plan,sid);h+="<div class='map-svg' id='map-sheet'>"+svg(sdoc,700)+"</div>";}
      }
      if(sdoc){lost=ModuleMapLayout.listed(sdoc);if(lost.length)h+="<div class='map-note' id='map-lost'>Found no room on this sheet: "+esc(lost.join(", "))+".</div>";}
      /* what the layout says is shown, not kept to itself (review finding 9) */
      if(plan.notes.length){h+="<div class='map-note' id='map-notes'>";for(ni=0;ni<plan.notes.length;ni++)h+="<div>"+esc(plan.notes[ni])+"</div>";h+="</div>";}
    }catch(e){h+="<div class='empty' id='map-draw-why'>The map library refused: "+esc(e&&e.message||e)+"</div>";}
    S.cache={key:key,html:h};el.innerHTML=h;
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
  function click(op,id,el){
    var bp=H.bp(),m=map(),p,w,t,st,i;
    S.pending=false;/* this click redraws the pane itself */
    if(op==="draft"){draft();return;}
    if(op==="dismiss"){S.proposal=null;S.refusal=null;H.rerender();return;}
    if(op==="apply"){
      if(!S.proposal)return;
      /* the reply is read again, onto the map as it is NOW: what the author did while the draft waited is kept (review finding 3) */
      var again=ModuleMapDraft.read(bp,S.proposal.reply,{seed:S.proposal.read.map.seed});S.proposal=null;
      if(!again.ok){S.refusal=again.problems.map(function(x){return x.text;});H.rerender();H.status("The map changed while the draft waited, and the draft no longer fits it. Nothing changed.","err");return;}
      bp.moduleMap=again.map;settle(bp);H.changed();H.status("The draft is applied. Read it, correct it, then approve.","ok");return;
    }
    if(!m)return;
    if(op==="open"){if(id!=="region"&&!byId(m.places,id))return;S.active=id;if(id!=="region")S.open[id]=true;H.rerender();return;}/* the title bar: select it, and expand it */
    if(op==="fold"){if(S.open[id])delete S.open[id];else if(byId(m.places,id))S.open[id]=true;H.rerender();return;}/* the triangle: expand or collapse, select nothing */
    if(op==="view"){S.view=id==="arrival"?"arrival":"gm";H.rerender();return;}
    if(op==="zoom"){S.zoom=!S.zoom;H.rerender();return;}
    if(op==="goto"){
      p=byId(m.places,id);w=byId(m.ways,id);t=byId(m.things,id);
      i=p?p.id:w?w.from:t?t.place:null;if(i){S.open[i]=true;S.active=i;}H.rerender();
      el=document.querySelector("[data-row='"+id+"']")||(i?document.querySelector("[data-place='"+i+"']"):null);if(el&&el.scrollIntoView)el.scrollIntoView({block:"center"});
      return;
    }
    if(op==="ground"){m.seed=newSeed();H.changed();H.status("New ground. Look at the drawing, then approve.","");return;}
    if(op==="approve"){
      st=ModuleMap.state(bp);if(!st.check.ok){H.status("The map has problems. Fix them before approving.","err");return;}
      m.approved=st.key;H.changed();H.status("The map is approved"+(st.check.stats.unset?"; "+st.check.stats.unset+" place"+(st.check.stats.unset===1?" stays":"s stay")+" story-led":"")+".","ok");return;
    }
    if(op==="remove"){if(!H.confirm("Remove the map from this blueprint? The module then plays story-led."))return;delete bp.moduleMap;S.open={};S.active="region";S.fresh=true;S.cache=null;H.changed();return;}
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
    document.addEventListener("tnd:theme",function(){paint();});
    window.addEventListener("resize",fit);/* the window changed: the pinned column is fitted to it again */
    if(window.ResizeObserver&&H.header&&H.header())new ResizeObserver(fit).observe(H.header());/* the header grew or shrank (a status line, a wrapped row): the pin follows it *//* Dark mode switched: the drawing is drawn again in the other style */
    root.addEventListener("keydown",function(e){/* a title bar is a button: Enter and Space press it */
      var t=(e.key==="Enter"||e.key===" ")&&e.target&&e.target.classList&&e.target.classList.contains("map-ph")?e.target:null;
      if(t){e.preventDefault();click(t.getAttribute("data-mop"),t.getAttribute("data-id"),t);}
    });
    root.addEventListener("input",function(e){/* a name, as it is typed */
      var a=e.target&&e.target.tagName==="INPUT"&&e.target.type!=="checkbox"&&e.target.getAttribute?e.target.getAttribute("data-mset"):null,x;
      if(!a)return;x=a.split("|");edit(x[0],x[1],x.slice(2).join("|"),e.target,true);
    });
    root.addEventListener("change",function(e){
      var a=e.target&&e.target.getAttribute?e.target.getAttribute("data-mset"):null,x;
      if(!a)return;x=a.split("|");edit(x[0],x[1],x.slice(2).join("|"),e.target);
    });
  }
  /* what publishing says of the map: nothing when it is approved */
  function publishNote(bp){var s=ModuleMap.state(bp).state;return s==="approved"?"":s==="none"?"This module has no map and will play story-led.":"This module's map is not approved, so it will play story-led.";}
  return {host:host,html:html,paint:paint,settle:settle,gone:function(){var g=S.gone;S.gone=0;return g;},wire:wire,click:click,edit:edit,publishNote:publishNote,view:function(){return S;}};
})();
