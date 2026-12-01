// module-map-draft.js - a module's map, made before play (#806): THE DRAFT. The request a model is sent, and the
// reading of its reply into the stored format. Design: DOC/DESIGN_806_module_maps.md, section 3. Portable: it names
// nothing but ModuleMap (module-map.js); it calls no model and touches no page. The host sends the request.
//
// A model drafts, a person approves (owner 2026-11-29). So this file never approves anything, never sets a `known`
// mark, and never replaces a row the author wrote:
//   ModuleMapDraft.request(blueprint)           the request text: the module's own words and the rules of extraction
//   ModuleMapDraft.read(blueprint, reply, opts) {ok, map, problems, notes, counts, check}: the reply read, its names
//       turned into ids, merged onto the blueprint's present map and checked. A draft with one problem is refused
//       whole and `map` is null; nothing is written anywhere either way. opts.seed seeds a map that does not exist yet.
// The draft speaks names; the stored map speaks ids. A row keeps its id across drafts: a place by its name, a way by
// its pair of places, a thing by its place and its name. A drafted row the new draft no longer states is removed; a
// place is never removed by a draft (a place is a location, and the draft does not own the locations).
var ModuleMapDraft=(function(){
  var M=(typeof ModuleMap!=="undefined")?ModuleMap:(typeof require==="function"?require("./module-map.js"):null);
  var MAX_PLACES=40,MAX_TOKENS=6000;
  function isObj(v){return !!v&&typeof v==="object"&&!Array.isArray(v);}
  function blank(v){return v===undefined||v===null||v==="";}
  function dict(){return Object.create(null);}
  function copy(v){return JSON.parse(JSON.stringify(v));}
  function names(list,field){
    var out=[],seen=dict(),i,n;
    for(i=0;i<(Array.isArray(list)?list.length:0);i++){
      n=list[i]&&typeof list[i][field]==="string"?M.norm(list[i][field]):"";
      if(n&&!seen[n.toLowerCase()]){seen[n.toLowerCase()]=1;out.push(n);}
    }
    return out;
  }
  function locations(bp){return (Array.isArray(bp.locations)?bp.locations:[]).filter(function(l){return l&&typeof l.name==="string"&&l.name.trim();});}

  /* THE REQUEST. Every sentence here is a rule the reply is held to by ModuleMap.check, or one of the five defects
     the pictures-only test found in the first request (DOC/Research/Module_Map_Stage0_Pictures.html, section 4). */
  function request(bp){
    if(!isObj(bp))throw new Error("ModuleMapDraft.request: there is no blueprint.");
    var locs=locations(bp),chars=names(bp.npcs,"name").concat(names(bp.creatures,"name")).concat(names(bp.creatures,"displayName")),L=[],i;
    if(!locs.length)throw new Error("This blueprint has no locations to map. Add its places on the Locations tab first.");
    if(locs.length>MAX_PLACES)throw new Error("This blueprint has "+locs.length+" locations. A draft covers "+MAX_PLACES+" at most; drafting in parts is not built yet.");
    L.push("You are drafting the map facts of a tabletop adventure module. Below is the module's own text. Extract what the text STATES about its geography. You extract; you never invent.");
    L.push("");
    L.push("Reply with ONE JSON object and nothing else (no prose, no code fence):");
    L.push("");
    L.push("{");
    L.push("  \"region\": {\"landmass\": \"continent|island|coast|archipelago|inland\"|null, \"relief\": \"low|medium|high\"|null, \"moisture\": \"low|medium|high\"|null, \"quote\": \"...\"|null},");
    L.push("  \"places\": [{\"name\": \"...\", \"inside\": \"...\"|null, \"kind\": \""+M.KINDS.join("|")+"\", \"ground\": \""+M.GROUNDS.join("|")+"\"|null, \"form\": \""+M.FORMS.join("|")+"\"|null, \"quote\": \"...\"}],");
    L.push("  \"ways\": [{\"from\": \"...\", \"to\": \"...\", \"bearing\": \""+M.BEARINGS.join("|")+"\"|null, \"quote\": \"...\"}],");
    L.push("  \"things\": [{\"place\": \"...\", \"name\": \"...\", \"bearing\": \""+M.BEARINGS.join("|")+"\"|null, \"near\": \"...\"|null, \"entrance\": true|false, \"leads\": \"...\"|null, \"joins\": [\"...\"], \"quote\": \"...\"}]");
    L.push("}");
    L.push("");
    L.push("RULES");
    L.push("1. places: every DECLARED PLACE appears exactly once, under its exact name. No other place may appear. A declared place whose paragraph is empty, or holds nothing you can quote, is left out.");
    L.push("   - inside: the declared place it lies within, in or under, ONLY when the text says so. Otherwise null.");
    L.push("   - kind: country = open ground, a road, an island, a hill; settlement = a seat, court, town or village where people live; cave = anything underground, natural or dug (a mine, cells in a mine); building = one roofed structure (a castle, a house, a workshop).");
    L.push("   - ground: the land it stands on or among, read from how the text describes it: trees or woods = forest; reeds, bog or fen = marsh; peaks or crags = mountain; a hill or downs = hills; grass, a meadow, a moor or an open clearing = heath; sand or dunes = desert. null when the text does not describe its ground.");
    L.push("   - form: for a settlement only. streets = walls, streets and houses. scattered = structures spread through its ground with no streets. Otherwise null.");
    L.push("2. ways: a way joins two DECLARED PLACES that the text connects by a road, a path, a track, a causeway, a river, a stair or any other route.");
    L.push("   - Give EVERY way the text states, with or without a direction. A way with no stated direction is still wanted: give it with bearing null. A place the text gives a route to must not be left with no way.");
    L.push("   - The text may name a way in other words than the declared place it leads to (an \"old mine track\" for a place called The Old Mine Road). Match them when the meaning is plain.");
    L.push("   - State each pair of places once.");
    L.push("   - bearing: the compass direction you travel FROM \"from\" TO reach \"to\". Give it ONLY when the text states a direction. Never work a direction out from other facts.");
    L.push("   - A way between a place and a place INSIDE it says where the inner place lies within it. Give one only when the text states that direction.");
    L.push("3. things: fixed features a place's own paragraph names: a structure, a room, a landmark, an entrance. At most "+M.THINGS_MAX+" per place.");
    L.push("   - Never a person or a creature."+(chars.length?" These names are CHARACTERS, never things: "+chars.join(", ")+".":""));
    L.push("   - Never a declared place, never a portable item, never weather, plants, animals or plain scenery.");
    L.push("   - name: the words the text uses, at most "+M.NAME_MAX+" characters.");
    L.push("   - bearing: where it lies within its place, ONLY when the text states a direction. Otherwise null.");
    L.push("   - near: another thing of the same place, or a declared place, that the text says it is beside, beyond or next to. Otherwise null.");
    L.push("   - In a cave, a mine or a building ONLY: entrance = true for a way in from outside (a mouth, a door, a stair, a culvert); leads = the declared place outside that it opens onto, when the text says; joins = the things of the same place, or the declared places inside it, that the text says it connects to or opens into. State each join once, on either of the two.");
    L.push("     Example: \"A cart gate and a drain connect to a central hall. From there passages reach the cells.\" gives the cart gate and the drain entrance true, each with joins [\"central hall\"], and the central hall joins [\"the cells\"].");
    L.push("   - Everywhere else: entrance false, leads null, joins [].");
    L.push("4. region: the kind of land the whole text describes. Give null for a field the text does not show, and quote the words that show the rest.");
    L.push("5. quote: EVERY fact carries the exact words of the text that support it, copied character for character, one unbroken span of at most "+M.QUOTE_MAX+" characters from ONE paragraph. A fact you cannot quote is not a fact: leave it out.");
    L.push("");
    L.push("DECLARED PLACES");
    for(i=0;i<locs.length;i++)L.push("- "+locs[i].name);
    L.push("");
    L.push("CAMPAIGN: "+(typeof bp.name==="string"?bp.name:""));
    if(typeof bp.startingLocation==="string"&&bp.startingLocation.trim())L.push("The story starts at: "+bp.startingLocation);
    L.push("");
    L.push("THE MODULE'S TEXT");
    L.push("Each line that begins with ## is a label saying whose paragraph follows. A label is never quoted, and neither is anything above this heading.");
    L.push("");
    L.push("## Premise");
    L.push(typeof bp.premise==="string"?bp.premise:"");
    for(i=0;i<locs.length;i++){L.push("");L.push("## "+locs[i].name);L.push(typeof locs[i].description==="string"?locs[i].description:"");}
    return L.join("\n");
  }

  /* a reply may wrap its JSON in a fence or a sentence: take the outermost object, and say so */
  function parse(text){
    if(typeof text!=="string"||!text.trim())throw new Error("The model's reply is empty.");
    var a=text.indexOf("{"),b=text.lastIndexOf("}");
    if(a<0||b<a)throw new Error("The model's reply holds no JSON object.");
    var obj;
    try{obj=JSON.parse(text.slice(a,b+1));}catch(e){throw new Error("The model's reply is not complete JSON (it may have been cut short): "+e.message);}
    if(!isObj(obj))throw new Error("The model's reply is not a JSON object.");
    return {draft:obj,wrapped:text.slice(0,a).trim().length>0||text.slice(b+1).trim().length>0};
  }
  function same(a,b){var x=copy(a),y=copy(b);delete x.id;delete y.id;return M.key({v:1,seed:"-",places:[x]})===M.key({v:1,seed:"-",places:[y]});}/* two rows say the same thing, whatever their ids */
  function authored(row){return !!(row&&row.src&&row.src.by==="author");}

  function readInner(bp,reply,opts){
    var problems=[],notes=[],counts={added:0,changed:0,removed:0,kept:0,same:0},fresh=[];
    function bad(text){problems.push({id:null,text:text});}
    function refused(check){return {ok:false,map:null,problems:problems,notes:notes,counts:counts,check:check||null};}
    if(!isObj(bp)){bad("There is no blueprint.");return refused();}
    var parsed;
    try{parsed=parse(reply);}catch(e){bad(e.message);return refused();}
    var D=parsed.draft,locs=locations(bp),i,j,k;
    if(parsed.wrapped)notes.push("The reply wrapped its JSON in other text. The object was read and the rest ignored.");
    var lists={};
    ["places","ways","things"].forEach(function(n){if(Array.isArray(D[n]))lists[n]=D[n];else{bad("The draft's "+n+" is not a list.");lists[n]=[];}});
    var map=isObj(bp.moduleMap)?copy(bp.moduleMap):M.empty(opts&&opts.seed!==undefined?opts.seed:"");
    if(!Array.isArray(map.places))map.places=[];if(!Array.isArray(map.ways))map.ways=[];if(!Array.isArray(map.things))map.things=[];
    function src(q){return {by:"draft",quote:typeof q==="string"?q:""};}
    function put(list,old,row,what){/* one row of the draft onto the map: an author's row stays, a drafted row is replaced, a new one takes a new id */
      if(old){
        if(authored(old)){if(!same(old,row))counts.kept++;return old;}
        row.id=old.id;if(!blank(old.known)&&blank(row.known))row.known=old.known;/* the author's mark rides a redraft */
        if(!blank(old.mark)&&blank(row.mark))row.mark=old.mark;/* and so does the icon the author chose (#809) */
        list[list.indexOf(old)]=row;return row;
      }
      row.id=M.newId(map);fresh.push(row.id);list.push(row);return row;
    }
    function drop(list,keep,what){
      for(var n=list.length-1;n>=0;n--)if(!authored(list[n])&&keep.indexOf(list[n])<0)list.splice(n,1);
    }

    /* ---- the region: a draft that states nothing of it (null too) removes a drafted region; the author's is kept ---- */
    if(!blank(D.region)&&!isObj(D.region))bad("The draft's region is not an object.");
    else if(authored(map.region)){if(isObj(D.region))counts.kept++;}
    else{
      var DR=isObj(D.region)?D.region:{},R={},any=false;
      ["landmass","relief","moisture"].forEach(function(f){if(!blank(DR[f])){R[f]=DR[f];any=true;}});
      if(any){R.src=src(DR.quote);map.region=R;}else if(map.region)delete map.region;
    }

    /* ---- places: only the blueprint's locations, each once; a place is never removed by a draft ---- */
    var locSet=dict(),drafted=dict(),placeId=dict();
    locs.forEach(function(l){locSet[l.name]=1;});
    var locFold=dict();locs.forEach(function(l){if(!locFold[M.fold(l.name)])locFold[M.fold(l.name)]=l.name;});
    function canonLoc(name){return typeof name!=="string"?null:(locSet[name]?name:(locFold[M.fold(name)]||null));}/* the location a reply means: its exact name, else the one that reads the same (case, a leading "the", curled quotes, stray spaces) */
    map.places.forEach(function(p){if(p&&typeof p.name==="string")placeId[p.name]=p.id;});
    for(i=0;i<lists.places.length;i++){
      var dp=lists.places[i];
      if(!isObj(dp)||typeof dp.name!=="string"){bad("The draft's place "+(i+1)+" has no name.");continue;}
      dp.name=canonLoc(dp.name)||dp.name;
      if(!locSet[dp.name]){bad("The draft names a place that is not a location: \""+dp.name+"\".");continue;}
      if(drafted[dp.name]){bad("The draft states the place \""+dp.name+"\" twice.");continue;}
      drafted[dp.name]=dp;
    }
    /* a new place takes its id first, so a place may lie inside one the draft states further down */
    var reserved=dict();
    locs.forEach(function(l){if(drafted[l.name]&&!placeId[l.name])reserved[l.name]=placeId[l.name]=M.newId(map);});
    locs.forEach(function(l){/* in the blueprint's order, so the map reads as the Locations tab does */
      var d=drafted[l.name];if(!d)return;
      var row={name:l.name,kind:d.kind,src:src(d.quote)},old=null;
      if(!blank(d.ground))row.ground=d.ground;if(!blank(d.form))row.form=d.form;
      if(!blank(d.inside)){/* inside: a name in the draft, an id in the map */
        d.inside=canonLoc(d.inside)||d.inside;
        if(!placeId[d.inside]){bad("The draft puts \""+l.name+"\" inside \""+d.inside+"\", which is not a place on the map.");return;}
        row.inside=placeId[d.inside];
      }
      for(k=0;k<map.places.length;k++)if(map.places[k].name===l.name)old=map.places[k];
      if(old)put(map.places,old,row,"place");
      else{row.id=reserved[l.name];map.places.push(row);}
    });
    /* the order of the Locations tab, whatever order the rows arrived in */
    var order=dict();locs.forEach(function(l,n){order[l.name]=n;});
    map.places.sort(function(a,b){return (order[a.name]===undefined?1e9:order[a.name])-(order[b.name]===undefined?1e9:order[b.name]);});

    /* ---- ways: a pair of places, once ---- */
    var pair=dict(),keepWays=[];
    function pairKey(a,b){return [a,b].sort().join("|");}
    for(i=0;i<lists.ways.length;i++){
      var dw=lists.ways[i];
      if(!isObj(dw)){bad("The draft's way "+(i+1)+" is not an object.");continue;}
      dw.from=canonLoc(dw.from)||dw.from;dw.to=canonLoc(dw.to)||dw.to;
      if(!placeId[dw.from]||!placeId[dw.to]){bad("The draft's way from \""+dw.from+"\" to \""+dw.to+"\" does not join two places on the map.");continue;}
      var pk=pairKey(placeId[dw.from],placeId[dw.to]);
      if(pair[pk]){bad("The draft states the way between \""+dw.from+"\" and \""+dw.to+"\" twice.");continue;}
      pair[pk]=1;
      var wrow={from:placeId[dw.from],to:placeId[dw.to],src:src(dw.quote)},wold=null;
      if(!blank(dw.bearing))wrow.bearing=dw.bearing;
      for(k=0;k<map.ways.length;k++)if(pairKey(map.ways[k].from,map.ways[k].to)===pk)wold=map.ways[k];
      keepWays.push(put(map.ways,wold,wrow,"way"));
    }
    drop(map.ways,keepWays,"way");

    /* ---- things: a place and a name, once; then the names they point at ---- */
    var thingKey=dict(),keepThings=[],pending=[];
    for(i=0;i<lists.things.length;i++){
      var dt=lists.things[i];
      if(!isObj(dt)||typeof dt.name!=="string"||!M.norm(dt.name)){bad("The draft's thing "+(i+1)+" has no name.");continue;}
      dt.place=canonLoc(dt.place)||dt.place;
      if(!placeId[dt.place]){bad("The draft puts the thing \""+dt.name+"\" in \""+dt.place+"\", which is not a place on the map.");continue;}
      var tk=placeId[dt.place]+"|"+M.fold(dt.name);
      if(thingKey[tk]){bad("The draft states the thing \""+dt.name+"\" in \""+dt.place+"\" twice.");continue;}
      thingKey[tk]=1;
      var trow={place:placeId[dt.place],name:M.norm(dt.name),src:src(dt.quote)},told=null;
      if(!blank(dt.bearing))trow.bearing=dt.bearing;
      if(dt.entrance===true)trow.entrance=true;
      for(k=0;k<map.things.length;k++)if(map.things[k].place===trow.place&&M.fold(map.things[k].name)===M.fold(dt.name))told=map.things[k];
      var tnow=put(map.things,told,trow,"thing");keepThings.push(tnow);
      if(tnow===trow)pending.push({row:trow,draft:dt});/* an author's row keeps its own near, leads and joins */
    }
    drop(map.things,keepThings,"thing");
    function thingIn(place,name){
      for(var n=0;n<map.things.length;n++)if(map.things[n].place===place&&M.fold(map.things[n].name)===M.fold(name))return map.things[n].id;
      return null;
    }
    function placeNamed(name){
      if(placeId[name])return placeId[name];
      for(var n=0;n<map.places.length;n++)if(M.fold(map.places[n].name)===M.fold(name))return map.places[n].id;
      return null;
    }
    pending.forEach(function(x){
      var t=x.row,d=x.draft,what="\""+t.name+"\" in \""+d.place+"\"",id,list;
      if(!blank(d.near)){
        id=typeof d.near==="string"?(thingIn(t.place,d.near)||placeNamed(d.near)):null;
        if(id&&id!==t.id)t.near=id;else notes.push("Left out: "+what+" is said to be near \""+d.near+"\", which is neither a thing of its place nor a place on the map.");
      }
      if(!blank(d.leads)){
        id=typeof d.leads==="string"?placeNamed(d.leads):null;
        if(id&&t.entrance===true&&id!==t.place)t.leads=id;else notes.push("Left out: "+what+" is said to lead to \""+d.leads+"\", which is not a place outside it, or it is not an entrance.");
      }
      if(Array.isArray(d.joins)&&d.joins.length){
        list=[];
        d.joins.forEach(function(name){
          var jid=typeof name==="string"?(thingIn(t.place,name)||placeNamed(name)):null,inner=null,n;
          if(jid)for(n=0;n<map.places.length;n++)if(map.places[n].id===jid)inner=map.places[n];
          if(jid&&jid!==t.id&&list.indexOf(jid)<0&&(!inner||inner.inside===t.place))list.push(jid);
          else notes.push("Left out: "+what+" is said to join \""+name+"\", which is neither a thing of its place nor a place inside it.");
        });
        if(list.length)t.joins=list;
      }
    });
    /* a join stated from both ends is one join: keep the first */
    var joined=dict();
    map.things.forEach(function(t){if(authored(t)&&Array.isArray(t.joins))t.joins.forEach(function(jid){joined[pairKey(t.id,jid)]=1;});});/* the author's joins stand as written */
    map.things.forEach(function(t){
      if(authored(t)||!Array.isArray(t.joins))return;
      t.joins=t.joins.filter(function(jid){var jk=pairKey(t.id,jid);if(joined[jk])return false;joined[jk]=1;return true;});
      if(!t.joins.length)delete t.joins;
    });
    /* a row the draft removed may have been pointed at by a row that stays */
    var live=dict();map.things.forEach(function(t){live[t.id]=1;});map.places.forEach(function(p){live[p.id]=1;});
    map.things.forEach(function(t){
      if(!blank(t.near)&&!live[t.near]){delete t.near;notes.push("\""+t.name+"\" was near a thing this draft no longer states. That was dropped.");}
      if(Array.isArray(t.joins)){var was=t.joins.length;t.joins=t.joins.filter(function(jid){return !!live[jid];});if(t.joins.length!==was)notes.push("\""+t.name+"\" joined a thing this draft no longer states. That was dropped.");if(!t.joins.length)delete t.joins;}
    });

    /* WHAT THE AUTHOR'S MAP CANNOT TAKE is left out and said, never a reason to refuse the whole draft (review finding 17):
       a drafted way in or join in a place the author has made open country, and a newly drafted thing past what a sheet holds
       (the author renamed a thing; the draft states it again under its old name). */
    var kindOf=dict(),per=dict(),gone=dict(),th;
    map.places.forEach(function(q){kindOf[q.id]=q.kind;});
    map.things.forEach(function(t){
      if(authored(t)||M.SITE_KINDS.indexOf(kindOf[t.place])>=0)return;
      if(t.entrance===true||!blank(t.leads)||(Array.isArray(t.joins)&&t.joins.length)){delete t.entrance;delete t.leads;delete t.joins;notes.push("Left out: \""+t.name+"\" is drafted as a way in or as joined, and its place is not a cave or a building on your map.");}
    });
    map.things.forEach(function(t){per[t.place]=(per[t.place]||0)+1;});
    for(i=map.things.length-1;i>=0;i--){
      th=map.things[i];
      if(per[th.place]>M.THINGS_MAX&&fresh.indexOf(th.id)>=0){per[th.place]--;gone[th.id]=1;map.things.splice(i,1);notes.push("Left out: \""+th.name+"\". Its place already holds "+M.THINGS_MAX+" things.");}
    }
    map.things.forEach(function(t){
      if(gone[t.near])delete t.near;
      if(Array.isArray(t.joins)){t.joins=t.joins.filter(function(x){return !gone[x];});if(!t.joins.length)delete t.joins;}
    });
    /* THE COUNTS, from the finished map against the one the author has (review finding 15): a row is compared as it will be
       saved, its pointers resolved, so the same draft read twice changes nothing and says so. */
    var was=isObj(bp.moduleMap)?bp.moduleMap:{},oldBy=dict(),newBy=dict();
    ["places","ways","things"].forEach(function(n){
      (Array.isArray(was[n])?was[n]:[]).forEach(function(r){if(isObj(r)&&typeof r.id==="string")oldBy[r.id]=r;});
      map[n].forEach(function(r){newBy[r.id]=r;if(!oldBy[r.id])counts.added++;else if(same(oldBy[r.id],r))counts.same++;else counts.changed++;});
    });
    Object.keys(oldBy).forEach(function(rid){if(!newBy[rid])counts.removed++;});
    if(map.region&&!isObj(was.region))counts.added++;else if(!map.region&&isObj(was.region))counts.removed++;else if(map.region){if(same(was.region,map.region))counts.same++;else counts.changed++;}
    var orderWas=(Array.isArray(was.places)?was.places:[]).filter(function(r){return isObj(r)&&newBy[r.id];}).map(function(r){return r.id;}).join(","),orderNow=map.places.filter(function(r){return oldBy[r.id];}).map(function(r){return r.id;}).join(",");
    if(orderWas!==orderNow)notes.push("The places now follow the order of the Locations tab, so the map needs approving again.");
    if(problems.length)return refused();
    var probe={};for(k in bp)if(Object.prototype.hasOwnProperty.call(bp,k))probe[k]=bp[k];
    probe.moduleMap=map;
    var check=M.check(probe);
    if(!check.ok){problems=check.problems.slice();return refused(check);}
    return {ok:true,map:map,problems:[],notes:notes,counts:counts,check:check};
  }

  /* a reply is a stranger's text: whatever it holds, the reader refuses in words and never throws (review 2026-11-29, finding 22) */
  function read(bp,reply,opts){
    try{return readInner(bp,reply,opts);}
    catch(e){return {ok:false,map:null,problems:[{id:null,text:"The draft could not be read: "+(e&&e.message||e)}],notes:[],counts:{added:0,changed:0,removed:0,kept:0,same:0},check:null};}
  }
  return {MAX_PLACES:MAX_PLACES,MAX_TOKENS:MAX_TOKENS,request:request,parse:parse,read:read};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=ModuleMapDraft;
