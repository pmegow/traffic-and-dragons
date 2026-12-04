// module-map.js - a module's map, made before play (#806): THE FORMAT, THE CHECKER and THE APPROVAL KEY.
// Design: DOC/DESIGN_806_module_maps.md. Portable: it names nothing outside itself (no game state, no DOM, no model).
//
// A blueprint may carry ONE optional root field, `moduleMap`. Absent means the module has no map and plays story-led.
//   moduleMap = { v, seed, next, approved, region, places[], ways[], things[] }
//   - every place, way and thing has an id (m1, m2, ...) that is never reused; `next` is the counter;
//   - a place is a location: place.name equals one locations[].name exactly; ways and things point at place ids;
//   - every row has a source: {by:"draft", quote} (the words of the module's text it came from) or {by:"author"};
//   - in a cave or a building a thing may be an entrance (it may say which outside place it `leads` to) and may list
//     what it `joins`: a thing of the same place, or a place that lies inside it;
//   - a way between a place and the place it lies inside says where the inner place lies on the parent's sheet;
//   - `known` (arrival | common) is the author's mark on a way or a thing, never on a place;
//   - `approved` is the key of the facts and the seed at the moment the author approved them.
//
// ModuleMap.check(blueprint) is the one checker, with no model in it: {ok, problems, warnings, stats}, each finding
// {id, text} naming its row. A map with one problem is not usable. ModuleMap.state(blueprint) is what a host shows:
// none | unapproved | approved | stale (approved, and the blueprint changed under it). Nothing here writes anything
// but ModuleMap.newId, which advances the counter of the map it is handed.
var ModuleMap=(function(){
  var V=1,NAME_MAX=40,PLACE_MAX=80,CHAMBERS_MAX=24,QUOTE_MAX=200,THINGS_MAX=8,SEED_MAX=80,NUL=String.fromCharCode(0),SEP=" "+NUL+" ";
  var KINDS=["country","settlement","cave","building"];
  var GROUNDS=["forest","marsh","mountain","hills","heath","desert"];
  var FORMS=["streets","scattered"];
  var BEARINGS=["N","NE","E","SE","S","SW","W","NW"];
  var KNOWN=["arrival","common"];
  var LANDMASS=["continent","island","coast","archipelago","inland"];
  var LEVELS=["low","medium","high"];
  var SITE_KINDS=["cave","building"];/* the kinds whose things may be entrances and may be joined */
  /* THE MARK A THING WEARS on an open-country sheet (#809, owner 2026-11-30). `mark` on a thing is the author's choice:
     one of MARKS (the marks the map library draws; "plain" is the plain one), or the id of an ICON of this blueprint
     (`icons` on the map: a small line drawing, {id, name, strokes: [{pts, closed, fill}]}, points in a box of
     MARK_BOX). With no mark a thing wears the mark of its name's last word. The limits are the map library's own
     (a test holds the two lists and the limits equal). */
  var MARKS=["plain","tree","hut","stones","ruin","spring","camp","den","snag","bones","oasis","cairn","well","arch","tarn","shieling","shrine","fall","barrow","stone","fold","fort","copse","pond","milestone","gallows","barn"];
  var ICONS_MAX=24,MARK_BOX=100,MARK_STROKES=24,MARK_POINTS=64,MARK_TOTAL=400,MARK_FILLS=["none","tone","ink"];
  /* THE TEXTS A QUOTE MAY COME FROM. One row per source; a new source is an entry. */
  var SOURCES=[
    {id:"premise",read:function(bp){return [bp.premise];}},
    {id:"locations",read:function(bp){return (Array.isArray(bp.locations)?bp.locations:[]).map(function(l){return l&&l.description;});}}
  ];
  /* THE FIELDS A ROW MAY CARRY. A field outside its list is a problem: the game will trust what it reads here. */
  var FIELDS={
    map:["v","seed","next","approved","region","places","ways","things","icons"],
    region:["landmass","relief","moisture","src"],
    place:["id","name","inside","kind","ground","form","src"],
    way:["id","from","to","bearing","known","src"],
    thing:["id","place","name","bearing","near","entrance","leads","joins","known","mark","src"],
    icon:["id","name","strokes"],
    src:["by","quote"]
  };
  var ID=/^m[1-9][0-9]{0,8}$/;
  var CURLY1=new RegExp("["+String.fromCharCode(8216,8217)+"]","g"),CURLY2=new RegExp("["+String.fromCharCode(8220,8221)+"]","g");
  /* a bearing counts as STATED when its quote holds a word of each of its axes, in either sense (the text may say it
     from the other end: "reached westward from the clearing"); "beast" and "least" hold no east */
  var NS=/(^|[^a-z])(north|south)/i,EW=/(^|[^a-z]|north|south)[- ]?(east|west)/i;

  function isObj(v){return !!v&&typeof v==="object"&&!Array.isArray(v);}
  function has(list,v){return list.indexOf(v)>=0;}
  function blank(v){return v===undefined||v===null;}
  function dict(){return Object.create(null);}/* keyed by names a module chooses: never an inherited key */
  function norm(s){return String(s==null?"":s).replace(CURLY1,"'").replace(CURLY2,'"').replace(/\s+/g," ").trim();}
  function fold(s){return norm(s).toLowerCase().replace(/^the\s+/,"");}
  function source(bp){
    var out=[],i,j,parts;
    for(i=0;i<SOURCES.length;i++){
      parts=SOURCES[i].read(isObj(bp)?bp:{})||[];
      for(j=0;j<parts.length;j++)if(typeof parts[j]==="string"&&norm(parts[j]))out.push(norm(parts[j]));
    }
    return out.join(SEP);/* a quote cannot run from one text into the next */
  }
  function statesBearing(b,q){
    var k,c;
    for(k=0;k<b.length;k++){c=b.charAt(k);if(!((c==="N"||c==="S")?NS:EW).test(q))return false;}
    return true;
  }

  function check(bp){
    var P=[],W=[],stats={places:0,ways:0,things:0,drafted:0,authored:0,unset:0};
    function bad(id,text){P.push({id:id||null,text:text});}
    function warn(id,text){W.push({id:id||null,text:text});}
    function done(){return {ok:P.length===0,problems:P,warnings:W,stats:stats};}
    if(!isObj(bp)){bad(null,"There is no blueprint to check.");return done();}
    var map=bp.moduleMap;
    if(blank(map)){bad(null,"This blueprint has no map.");return done();}
    if(!isObj(map)){bad(null,"The map is not an object.");return done();}
    if(typeof map.v==="number"&&map.v>V){bad(null,"This map was made by a newer Designer (format "+map.v+"). This build reads format "+V+".");return done();}
    if(map.v!==V){bad(null,"The map's format number must be "+V+".");return done();}
    var text=source(bp),i,k;
    function fields(o,kind,id,what){
      var f;for(f in o)if(Object.prototype.hasOwnProperty.call(o,f)&&!has(FIELDS[kind],f))bad(id,what+" carries a field this format does not know: "+f+".");
    }
    /* a row's source: the draft's quote, found in the module's text character for character, or the author */
    function src(row,id,what,needed){
      var s=row.src,q;
      if(blank(s)){if(needed)bad(id,what+" has no source: the draft's quote, or the author.");return "";}
      if(!isObj(s)){bad(id,what+": its source is not an object.");return "";}
      fields(s,"src",id,what);
      if(s.by==="author"){if(!blank(s.quote))bad(id,what+" is the author's and carries no quote.");stats.authored++;return "";}
      if(s.by!=="draft"){bad(id,what+": its source must be the draft or the author.");return "";}
      stats.drafted++;
      if(typeof s.quote!=="string"||!norm(s.quote)){bad(id,what+" is drafted and has no quote.");return "";}
      q=norm(s.quote);
      if(q.length>QUOTE_MAX)bad(id,what+": its quote is longer than "+QUOTE_MAX+" characters.");
      if(q.indexOf(NUL)>=0||text.indexOf(q)<0){bad(id,what+": its quote is not in the module's text: \""+q.slice(0,90)+"\"");return "";}
      return q;
    }
    function bearing(row,id,what,q){
      if(blank(row.bearing))return;
      if(!has(BEARINGS,row.bearing)){bad(id,what+": its direction must be one of "+BEARINGS.join(", ")+".");return;}
      if(q&&!statesBearing(row.bearing,q))bad(id,what+" is drafted "+row.bearing+", and its quote states no such direction.");
    }
    function known(row,id,what){if(!blank(row.known)&&!has(KNOWN,row.known))bad(id,what+": its mark must be one of "+KNOWN.join(", ")+".");}

    fields(map,"map",null,"The map");
    if(typeof map.seed!=="string"||!map.seed.trim()||map.seed.length>SEED_MAX)bad(null,"The map needs a seed of 1 to "+SEED_MAX+" characters.");
    if(typeof map.next!=="number"||map.next<1||Math.floor(map.next)!==map.next)bad(null,"The map's counter must be a whole number of 1 or more.");
    if(!blank(map.approved)&&typeof map.approved!=="string")bad(null,"The map's approval must be a key or nothing.");
    var lists={},names=["places","ways","things"];
    for(i=0;i<names.length;i++){
      if(Array.isArray(map[names[i]]))lists[names[i]]=map[names[i]];
      else{bad(null,"The map's "+names[i]+" must be a list.");lists[names[i]]=[];}
    }

    /* the blueprint's own names: its locations, and the characters and creatures that may never be things */
    var locs=dict(),locFold=dict(),locOrder=[],L=Array.isArray(bp.locations)?bp.locations:[],ln;
    for(i=0;i<L.length;i++){
      ln=L[i]&&typeof L[i].name==="string"?L[i].name:"";
      if(!ln.trim())continue;
      if(locs[ln]){bad(null,"Two locations are named \""+ln+"\". A place is tied to its location by name.");continue;}
      locs[ln]=1;locFold[fold(ln)]=ln;locOrder.push(ln);
    }
    var chars=dict(),charKeys;
    function character(n){if(typeof n==="string"&&fold(n))chars[fold(n)]=norm(n);}
    (Array.isArray(bp.npcs)?bp.npcs:[]).forEach(function(n){if(n)character(n.name);});
    (Array.isArray(bp.creatures)?bp.creatures:[]).forEach(function(c){if(c){character(c.name);character(c.displayName);}});
    charKeys=Object.keys(chars);

    var ids=dict();
    function claim(row,what){
      var id=row.id;
      if(typeof id!=="string"||!ID.test(id)){bad(null,what+" has no valid id (m1, m2, ...).");return null;}
      if(ids[id]){bad(id,"The id "+id+" is used twice.");return null;}
      ids[id]=1;
      if(typeof map.next==="number"&&Number(id.slice(1))>=map.next)bad(id,"The id "+id+" is not below the map's counter ("+map.next+").");
      return id;
    }

    /* ---- the region ---- */
    if(!blank(map.region)){
      if(!isObj(map.region))bad("region","The region is not an object.");
      else{
        var R=map.region;
        fields(R,"region","region","The region");
        if(!blank(R.landmass)&&!has(LANDMASS,R.landmass))bad("region","The region's landmass must be one of "+LANDMASS.join(", ")+".");
        if(!blank(R.relief)&&!has(LEVELS,R.relief))bad("region","The region's relief must be one of "+LEVELS.join(", ")+".");
        if(!blank(R.moisture)&&!has(LEVELS,R.moisture))bad("region","The region's moisture must be one of "+LEVELS.join(", ")+".");
        src(R,"region","The region",!blank(R.landmass)||!blank(R.relief)||!blank(R.moisture));
      }
    }

    /* ---- the blueprint's own icons ---- */
    var icons=dict(),iconNames=dict(),ic,mp,p,id,what;
    if(!blank(map.icons)){
      if(!Array.isArray(map.icons))bad(null,"The map's icons must be a list.");
      else{
        if(map.icons.length>ICONS_MAX)bad(null,"The map has "+map.icons.length+" icons of its own. It holds "+ICONS_MAX+".");
        for(i=0;i<map.icons.length;i++){
          ic=map.icons[i];what="Icon "+(i+1);
          if(!isObj(ic)){bad(null,what+" is not an object.");continue;}
          if(typeof ic.name==="string"&&ic.name.trim())what="The icon \""+ic.name+"\"";
          fields(ic,"icon",typeof ic.id==="string"?ic.id:null,what);
          id=claim(ic,what);if(!id)continue;
          if(typeof ic.name!=="string"||!norm(ic.name)||ic.name.length>NAME_MAX){bad(id,what+" needs a name of 1 to "+NAME_MAX+" characters.");continue;}
          if(iconNames[fold(ic.name)]){bad(id,what+" appears twice.");continue;}
          iconNames[fold(ic.name)]=1;
          mp=markProblem(ic.strokes);if(mp){bad(id,what+": "+mp);continue;}
          icons[id]=ic;
        }
      }
    }

    /* ---- places ---- */
    var places=dict(),placeOrder=[],byName=dict();
    for(i=0;i<lists.places.length;i++){
      p=lists.places[i];what="Place "+(i+1);
      if(!isObj(p)){bad(null,what+" is not an object.");continue;}
      if(typeof p.name==="string"&&p.name.trim())what="The place \""+p.name+"\"";
      fields(p,"place",typeof p.id==="string"?p.id:null,what);
      id=claim(p,what);if(!id)continue;
      if(typeof p.name!=="string"||!locs[p.name]){bad(id,what+" is not a location of this blueprint.");continue;}
      if(byName[p.name]){bad(id,what+" appears twice.");continue;}
      if(p.name.length>PLACE_MAX)bad(id,what+": a place's name holds "+PLACE_MAX+" characters on the map, and this one has "+p.name.length+".");
      byName[p.name]=id;places[id]=p;placeOrder.push(id);stats.places++;
      if(!has(KINDS,p.kind))bad(id,what+": its kind must be one of "+KINDS.join(", ")+".");
      if(!blank(p.ground)&&!has(GROUNDS,p.ground))bad(id,what+": its ground must be one of "+GROUNDS.join(", ")+".");
      if(!blank(p.form)){
        if(!has(FORMS,p.form))bad(id,what+": its form must be one of "+FORMS.join(", ")+".");
        else if(p.kind!=="settlement")bad(id,what+": a form is for a settlement, and this is a "+p.kind+".");
        else if(p.form==="streets")warn(id,what+" has streets. That form is not built yet, so it stays story-led.");
      }else if(p.kind==="settlement")warn(id,what+" is a settlement with no form.");
      src(p,id,what,true);
    }
    function placeWhat(pid){return "The place \""+places[pid].name+"\"";}
    for(i=0;i<placeOrder.length;i++){
      id=placeOrder[i];p=places[id];
      if(blank(p.inside))continue;
      if(p.inside===id){bad(id,placeWhat(id)+" lies inside itself.");continue;}
      if(typeof p.inside!=="string"||!places[p.inside]){bad(id,placeWhat(id)+" lies inside something that is not a place.");continue;}
      var c=id,n=0;
      while(places[c]&&!blank(places[c].inside)&&places[places[c].inside]&&n<=placeOrder.length){c=places[c].inside;n++;}
      if(n>placeOrder.length)bad(id,placeWhat(id)+" lies inside itself through a chain.");
      if(has(SITE_KINDS,places[p.inside].kind)&&p.name.length>NAME_MAX)bad(id,placeWhat(id)+" lies inside a cave or a building, where a name holds "+NAME_MAX+" characters; this one has "+p.name.length+".");
    }
    for(i=0;i<locOrder.length;i++)if(!byName[locOrder[i]])warn(null,"The location \""+locOrder[i]+"\" is not on the map.");

    /* ---- ways ---- */
    var pairs=dict(),next=dict(),wayCount=dict(),w,a,b,q;
    function inner(pl){return blank(pl.inside)?null:pl.inside;}
    for(i=0;i<lists.ways.length;i++){
      w=lists.ways[i];what="Way "+(i+1);
      if(!isObj(w)){bad(null,what+" is not an object.");continue;}
      fields(w,"way",typeof w.id==="string"?w.id:null,what);
      id=claim(w,what);if(!id)continue;
      a=typeof w.from==="string"?places[w.from]:null;b=typeof w.to==="string"?places[w.to]:null;
      if(!a||!b){bad(id,what+" does not join two places.");continue;}
      what="The way from \""+a.name+"\" to \""+b.name+"\"";
      if(w.from===w.to){bad(id,what+" joins a place to itself.");continue;}
      k=[w.from,w.to].sort().join("|");
      if(pairs[k]){bad(id,what+" is stated twice.");continue;}
      pairs[k]=1;stats.ways++;
      wayCount[w.from]=(wayCount[w.from]||0)+1;wayCount[w.to]=(wayCount[w.to]||0)+1;
      known(w,id,what);
      q=src(w,id,what,true);bearing(w,id,what,q);
      if(inner(a)===null&&inner(b)===null){(next[w.from]=next[w.from]||[]).push(w.to);(next[w.to]=next[w.to]||[]).push(w.from);}
      else if(!(inner(a)===inner(b)||inner(a)===w.to||inner(b)===w.from))warn(id,what+" joins places that share no sheet. It is not drawn.");
    }
    /* what the layout can set before play: the places of the world a way leads back to the starting place from */
    var world=placeOrder.filter(function(x){return inner(places[x])===null;}),start=null,reached=dict(),queue,cur,nb;
    if(typeof bp.startingLocation==="string"&&byName[bp.startingLocation]){
      start=byName[bp.startingLocation];n=0;
      while(inner(places[start])!==null&&places[inner(places[start])]&&n<=placeOrder.length){start=inner(places[start]);n++;}
      if(inner(places[start])!==null)start=null;
    }
    if(!start&&world.length){start=world[0];warn(null,"The starting location is not a place on the map. \""+places[start].name+"\" is set in the middle instead.");}
    if(start){
      reached[start]=1;queue=[start];
      while(queue.length){cur=queue.shift();nb=next[cur]||[];for(k=0;k<nb.length;k++)if(!reached[nb[k]]){reached[nb[k]]=1;queue.push(nb[k]);}}
    }
    for(i=0;i<world.length;i++)if(!reached[world[i]]){
      stats.unset++;
      warn(world[i],placeWhat(world[i])+(wayCount[world[i]]?" has no way that leads back to the starting place.":" has no way.")+" It is not set before play and stays story-led.");
    }

    /* ---- things ---- */
    var things=dict(),thingOrder=[],perPlace=dict(),seen=dict(),whatOf=dict(),t,pl,f,site,j,js;
    for(i=0;i<lists.things.length;i++){
      t=lists.things[i];what="Thing "+(i+1);
      if(!isObj(t)){bad(null,what+" is not an object.");continue;}
      fields(t,"thing",typeof t.id==="string"?t.id:null,what);
      id=claim(t,what);if(!id)continue;
      pl=typeof t.place==="string"?places[t.place]:null;
      if(!pl){bad(id,what+" is in something that is not a place.");continue;}
      if(typeof t.name!=="string"||!norm(t.name)||t.name.length>NAME_MAX){bad(id,what+" in \""+pl.name+"\" needs a name of 1 to "+NAME_MAX+" characters.");continue;}
      what="The thing \""+t.name+"\" in \""+pl.name+"\"";f=fold(t.name);
      if(chars[f])bad(id,what+" is a character, not a thing.");
      else for(k=0;k<charKeys.length;k++)if(f.indexOf(charKeys[k])>=0)warn(id,what+" names the character "+chars[charKeys[k]]+".");
      if(locFold[f])bad(id,what+" is a location, not a thing.");
      if(seen[t.place+"|"+f]){bad(id,what+" appears twice.");continue;}
      seen[t.place+"|"+f]=1;things[id]=t;thingOrder.push(id);whatOf[id]=what;stats.things++;
      perPlace[t.place]=(perPlace[t.place]||0)+1;
      site=has(SITE_KINDS,pl.kind);
      known(t,id,what);
      if(!blank(t.mark)){
        if(typeof t.mark!=="string"||(!has(MARKS,t.mark)&&!icons[t.mark]))bad(id,what+" wears an icon that is neither one of the map's own marks nor an icon of this blueprint.");
        else if(site)warn(id,what+" is in a cave or a building, where a thing is a chamber or a room. Its icon is not drawn there.");
      }
      if(!blank(t.entrance)&&typeof t.entrance!=="boolean")bad(id,what+": entrance must be true or false.");
      if(t.entrance===true&&!site)bad(id,what+" is an entrance, and its place is not a cave or a building.");
      if(!blank(t.leads)){
        if(t.entrance!==true)bad(id,what+" leads somewhere and is not an entrance.");
        else if(typeof t.leads!=="string"||!places[t.leads])bad(id,what+" leads to something that is not a place.");
        else if(t.leads===t.place)bad(id,what+" leads to its own place.");
      }
      q=src(t,id,what,true);bearing(t,id,what,q);
      if(q&&q.toLowerCase().indexOf(f)<0)warn(id,what+": its quote does not hold its name.");
    }
    for(i=0;i<thingOrder.length;i++){
      id=thingOrder[i];t=things[id];what=whatOf[id];site=has(SITE_KINDS,places[t.place].kind);
      if(!blank(t.near)){
        if(t.near===id)bad(id,what+" is near itself.");
        else if(typeof t.near!=="string"||(!(things[t.near]&&things[t.near].place===t.place)&&!places[t.near]))bad(id,what+" is near something that is neither a thing of its place nor a place.");
      }
      if(blank(t.joins))continue;
      if(!Array.isArray(t.joins)){bad(id,what+": what it joins must be a list.");continue;}
      if(t.joins.length&&!site)bad(id,what+" joins something, and its place is not a cave or a building.");
      js=dict();
      for(j=0;j<t.joins.length;j++){
        k=t.joins[j];
        if(k===id)bad(id,what+" joins itself.");
        else if(typeof k==="string"&&js[k])bad(id,what+" joins the same thing twice.");
        else if(typeof k!=="string"||!((things[k]&&things[k].place===t.place)||(places[k]&&places[k].inside===t.place)))bad(id,what+" joins something that is neither a thing of its place nor a place inside it.");
        if(typeof k==="string")js[k]=1;
      }
    }
    for(i=0;i<placeOrder.length;i++){
      id=placeOrder[i];
      if(perPlace[id]>THINGS_MAX)bad(id,placeWhat(id)+" has "+perPlace[id]+" things. A sheet holds "+THINGS_MAX+".");
      if(!has(SITE_KINDS,places[id].kind))continue;
      var chambers=(perPlace[id]||0)+placeOrder.filter(function(x){return places[x].inside===id;}).length;
      if(chambers>CHAMBERS_MAX)bad(id,placeWhat(id)+" has "+chambers+" things and places inside it. A cave or a building holds "+CHAMBERS_MAX+".");
      var joined=false,door=false;
      for(j=0;j<thingOrder.length;j++){
        t=things[thingOrder[j]];if(t.place!==id)continue;
        if(Array.isArray(t.joins)&&t.joins.length)joined=true;
        if(t.entrance===true)door=true;
      }
      if(joined&&!door)warn(id,placeWhat(id)+" has joined chambers and no entrance.");
      /* a way into a place that has entrances, and none of them leads where the way comes from: on arrival the map cannot
         show which way in the party came by, so the GM has to reveal it */
      if(door)for(j=0;j<lists.ways.length;j++){
        w=lists.ways[j];if(!isObj(w)||typeof w.from!=="string"||typeof w.to!=="string"||!places[w.from]||!places[w.to])continue;
        q=w.from===id?w.to:(w.to===id?w.from:null);if(!q||places[q].inside===id)continue;
        if(!thingOrder.some(function(x){return things[x].place===id&&things[x].entrance===true&&things[x].leads===q;}))warn(id,"No entrance of \""+places[id].name+"\" leads to \""+places[q].name+"\". The map cannot show which way in a party from there comes by; on one of its ways in, set \"opens onto\" to that place.");
      }
    }
    return done();
  }

  /* A MARK'S STROKES, checked: "" when they may be drawn, else one sentence that says why not. */
  function markProblem(strokes){
    var i,j,k,st,p,ks,total=0;
    if(!Array.isArray(strokes)||strokes.length<1||strokes.length>MARK_STROKES)return "an icon needs 1 to "+MARK_STROKES+" strokes.";
    for(i=0;i<strokes.length;i++){
      st=strokes[i];
      if(!isObj(st)||!Array.isArray(st.pts))return "stroke "+(i+1)+" is not a stroke (points, closed, fill).";
      ks=Object.keys(st);for(k=0;k<ks.length;k++)if(ks[k]!=="pts"&&ks[k]!=="closed"&&ks[k]!=="fill")return "stroke "+(i+1)+" carries \""+ks[k]+"\", which a stroke does not have.";
      if(st.pts.length<2||st.pts.length>MARK_POINTS)return "stroke "+(i+1)+" needs 2 to "+MARK_POINTS+" points.";
      if(!blank(st.closed)&&typeof st.closed!=="boolean")return "stroke "+(i+1)+": closed must be true or false.";
      if(!blank(st.fill)&&!has(MARK_FILLS,st.fill))return "stroke "+(i+1)+": its fill must be one of "+MARK_FILLS.join(", ")+".";
      if(!blank(st.fill)&&st.fill!=="none"&&st.closed!==true)return "stroke "+(i+1)+" is filled and is not closed.";
      if(st.closed===true&&st.pts.length<3)return "stroke "+(i+1)+" is closed and has fewer than three points.";
      for(j=0;j<st.pts.length;j++){
        p=st.pts[j];
        if(!Array.isArray(p)||p.length!==2||typeof p[0]!=="number"||typeof p[1]!=="number"||!isFinite(p[0])||!isFinite(p[1])||p[0]<0||p[0]>MARK_BOX||p[1]<0||p[1]>MARK_BOX)return "stroke "+(i+1)+", point "+(j+1)+" is not a point inside the box of "+MARK_BOX+".";
      }
      total+=st.pts.length;
    }
    if(total>MARK_TOTAL)return "an icon holds "+MARK_TOTAL+" points in all; this one has "+total+".";
    return "";
  }

  /* THE APPROVAL KEY: the facts and the seed, in one canonical text, hashed. A value that says nothing (null, false,
     "", an empty list or object) is the same as a field that is not there, and field order does not count; the order
     of rows does (the layout sets places in the order they are written). `approved` and `next` are not facts. */
  function canon(v){
    var i,c,out,keys,n;
    if(Array.isArray(v)){
      out=[];for(i=0;i<v.length;i++){c=canon(v[i]);out.push(c===undefined?null:c);}
      return out.length?out:undefined;
    }
    if(isObj(v)){
      out={};keys=Object.keys(v).sort();n=0;
      for(i=0;i<keys.length;i++){c=canon(v[keys[i]]);if(c!==undefined){out[keys[i]]=c;n++;}}
      return n?out:undefined;
    }
    return (v===null||v===undefined||v===false||v==="")?undefined:v;
  }
  function hex8(n){var s=(n>>>0).toString(16);while(s.length<8)s="0"+s;return s;}
  function hash(s){
    var a=2166136261,b=5381,i,c;
    for(i=0;i<s.length;i++){
      c=s.charCodeAt(i);
      a^=c;a=(a+((a<<1)+(a<<4)+(a<<7)+(a<<8)+(a<<24)))>>>0;/* FNV-1a, 32 bits */
      b=(((b<<5)+b)^c)>>>0;/* a second, independent 32 bits */
    }
    return hex8(a)+hex8(b);
  }
  function key(map){
    if(!isObj(map))return "";
    var c=canon({v:map.v,seed:map.seed,region:map.region,places:map.places,ways:map.ways,things:map.things,icons:map.icons});/* a map with no icon of its own has the key it had (a value that says nothing is not there) */
    return hash(JSON.stringify(c===undefined?null:c));
  }

  /* THE APPROVAL STAMP (review 2026-11-29, finding 7): the key of the facts and the seed, and the two words of the
     blueprint the drawing also follows: where the module starts (the place set in the middle of the region) and the
     name on the region's sheet. Change either and the drawing changes, so the approval must be given again. */
  function stamp(bp){
    if(!isObj(bp)||!isObj(bp.moduleMap))return "";
    var start=typeof bp.startingLocation==="string"?norm(bp.startingLocation):"",title=typeof bp.startingRegion==="string"&&bp.startingRegion.trim()?norm(bp.startingRegion):(typeof bp.name==="string"?norm(bp.name):"");
    return hash(key(bp.moduleMap)+NUL+start+NUL+title);
  }
  /* what a host shows and what the game may use: approved means the stamp matches AND the checker finds no problem */
  function state(bp){
    if(!isObj(bp)||blank(bp.moduleMap))return {state:"none",check:null,key:""};
    var c=check(bp),k=stamp(bp),kept=k!==""&&typeof bp.moduleMap.approved==="string"&&bp.moduleMap.approved===k;
    return {state:kept?(c.ok?"approved":"stale"):"unapproved",check:c,key:k};
  }
  function usable(bp){return state(bp).state==="approved";}
  function empty(seed){return {v:V,seed:String(seed),next:1,places:[],ways:[],things:[]};}
  function newId(map){
    if(!isObj(map)||typeof map.next!=="number"||map.next<1||Math.floor(map.next)!==map.next)throw new Error("ModuleMap.newId: this map has no usable counter.");
    var n=map.next;map.next=n+1;return "m"+n;
  }
  function list(a){return Object.freeze(a.slice());}
  return {
    V:V,NAME_MAX:NAME_MAX,PLACE_MAX:PLACE_MAX,CHAMBERS_MAX:CHAMBERS_MAX,QUOTE_MAX:QUOTE_MAX,THINGS_MAX:THINGS_MAX,SEED_MAX:SEED_MAX,
    KINDS:list(KINDS),GROUNDS:list(GROUNDS),FORMS:list(FORMS),BEARINGS:list(BEARINGS),KNOWN:list(KNOWN),
    LANDMASS:list(LANDMASS),LEVELS:list(LEVELS),SITE_KINDS:list(SITE_KINDS),
    MARKS:list(MARKS),ICONS_MAX:ICONS_MAX,MARK_BOX:MARK_BOX,MARK_STROKES:MARK_STROKES,MARK_POINTS:MARK_POINTS,MARK_TOTAL:MARK_TOTAL,MARK_FILLS:list(MARK_FILLS),markProblem:markProblem,
    norm:norm,fold:fold,source:source,statesBearing:statesBearing,
    check:check,key:key,stamp:stamp,state:state,usable:usable,empty:empty,newId:newId
  };
})();
if(typeof module!=="undefined"&&module.exports)module.exports=ModuleMap;
