// module-map-view.js - a module's map in play (#806, the game side): THE PLAYER'S COPY. The whole map is laid out before
// play (module-map-layout.js); the player is shown a place, a way or a thing only when the story shows it. This file
// turns the plan and WHAT THE PLAYER KNOWS into what the map library draws for the player, and nothing else.
// Design: DOC/DESIGN_806_module_maps_in_play.md, sections 3 and 9. No model in it, no state of play, no page: the
// Designer calls it for "the player, on arrival" and the game calls it for every sheet, so the author sees what the
// player gets.
//
//   ModuleMapView.arrival(blueprint)                 what the player knows on turn 1: the starting place, visited
//   ModuleMapView.on(blueprint, know)                 which declared ways, things and places inside are on the player's map
//   ModuleMapView.heard(blueprint, plan, know)        the places of the world the party has only heard of
//   ModuleMapView.region(blueprint, plan, know, extra)  the region's params: visited places, places heard of, known ways
//   ModuleMapView.sheet(blueprint, plan, id, know)    {generator, params, doc, reveal, ways} for one place, or {skipped}
//
// WHAT THE PLAYER KNOWS (`know`, plain data):
//   visited    [place id]             the declared places the party has stood in
//   shown      [id | {id, name, turn}]  what the story has shown: a way, a thing, a place inside. `name` is the name the
//                                     party learned for it (else the map's own name is used)
//   travelled  [way id | {id, turn}]  the declared ways the party has travelled
//   heard      [place id]             places of the world the story has named to the party
//   story      {<place id>: {things: [{id, label, bearing, mode}], ways: [{id, key, name, bearing, lean, to}]}}
//                                     the story's OWN things and ways on a declared sheet, in the order disclosed
//
// THE RULES
// - An author's mark needs no entry in `shown`: a thing or a way marked "seen on arrival" is on the map once the party
//   has stood in its place; one marked "commonly known" is on it from the first turn (a thing: once its place is visited).
// - NOTHING DRAWN MOVES. Every position comes from the WHOLE layout: the declared things and ways first, hidden ones
//   included, then the story's in the order disclosed. The player's sheet is then drawn with only what is shown, each at
//   the point the whole layout gave it.
// - NO NAME OF A HIDDEN THING is in the player's params or document. In open country a hidden thing is not drawn at all;
//   in a cave or a building it is a nameless chamber or room (TnD Maps 0.30.0, name: null).
// - A cave is shown room by room (owner 2026-11-30): `reveal` lists the rooms and passages the player has seen.
// - A place of the world the party has only heard of is on the region where it lies, as heard of (owner 2026-11-30).
//
// It names the map library (TnDMaps), the game's sheet recipe (atlasSheetRecipe), ModuleMap and the plan that
// ModuleMapLayout made, and nothing of a campaign.
var ModuleMapView=(function(){
  var NAME_MAX=40,WAY_MAX=80;
  function dict(){return Object.create(null);}
  function blank(v){return v===undefined||v===null;}
  function clone(o){return JSON.parse(JSON.stringify(o));}
  function lib(){if(typeof TnDMaps==="undefined")throw new Error("The map library is not loaded.");return TnDMaps;}
  function cut(s,max){s=String(s==null?"":s).replace(/\s+/g," ").trim();return s.length<=max?s:s.slice(0,max-1).replace(/\s+$/,"")+String.fromCharCode(8230);}
  function idOf(x){return typeof x==="string"?x:(x&&typeof x.id==="string"?x.id:null);}

  /* the map, by id */
  function index(bp){
    var map=bp&&bp.moduleMap,X={map:map,place:dict(),thing:dict(),way:dict(),order:[]},i;
    if(!map||!Array.isArray(map.places)||!Array.isArray(map.ways)||!Array.isArray(map.things))throw new Error("This blueprint has no map to show.");
    for(i=0;i<map.places.length;i++){X.place[map.places[i].id]=map.places[i];X.order.push(map.places[i].id);}
    for(i=0;i<map.ways.length;i++)X.way[map.ways[i].id]=map.ways[i];
    for(i=0;i<map.things.length;i++)X.thing[map.things[i].id]=map.things[i];
    return X;
  }
  function world(X,id){var c=id,g=0;while(X.place[c]&&!blank(X.place[c].inside)&&g<=X.order.length){c=X.place[c].inside;g++;}return c;}
  /* what the player knows, as lookups. `around` holds every place inside another that the party stands in or that holds a
     place it stands in: to stand in the cells is to know the mine holds cells. */
  function read(X,know){
    var K={visited:dict(),world:dict(),around:dict(),label:dict(),when:dict(),travelled:dict(),heard:dict(),story:(know&&know.story)||{}},i,id,c,g;
    know=know||{};
    for(i=0;i<(know.visited||[]).length;i++){
      id=idOf(know.visited[i]);if(!id||!X.place[id])continue;
      K.visited[id]=true;K.world[world(X,id)]=true;
      for(c=id,g=0;X.place[c]&&!blank(X.place[c].inside)&&g<=X.order.length;g++){K.around[c]=true;c=X.place[c].inside;}
    }
    for(i=0;i<(know.shown||[]).length;i++){id=idOf(know.shown[i]);if(!id)continue;K.label[id]=(know.shown[i]&&typeof know.shown[i].name==="string"&&know.shown[i].name.trim())?know.shown[i].name:true;if(know.shown[i]&&typeof know.shown[i].turn==="number")K.when[id]=know.shown[i].turn;}
    for(i=0;i<(know.travelled||[]).length;i++){id=idOf(know.travelled[i]);if(!id)continue;K.travelled[id]=true;if(know.travelled[i]&&typeof know.travelled[i].turn==="number"&&K.when[id]===undefined)K.when[id]=know.travelled[i].turn;}
    for(i=0;i<(know.heard||[]).length;i++){id=idOf(know.heard[i]);if(id)K.heard[id]=true;}
    return K;
  }
  /* IS IT ON THE PLAYER'S MAP? One answer each for a way, a thing, and a place that lies inside another. */
  function wayOn(K,w){return !!(K.label[w.id]||K.travelled[w.id]||w.known==="common"||(w.known==="arrival"&&(K.visited[w.from]||K.visited[w.to])));}
  /* DOES THE PLAYER KNOW WHERE A WAY LEADS (review 2026-12-01, finding 2)? Yes when the party travelled it, when its author
     marked it, or when the name the party has for it is the name of one of its ends. A way the story showed under
     another name ("a boggy trail") is on the sheet under that name: it names no place, and its far end is not heard of. */
  var DOOR_UNKNOWN="a way out";
  function fold(s){return String(s==null?"":s).toLowerCase().replace(/^\s*(?:the|a|an)\s+/,"").replace(/[^a-z0-9]+/g," ").trim();}
  function wayNames(X,K,w){
    var l=K.label[w.id];
    if(K.travelled[w.id]||w.known==="common"||(w.known==="arrival"&&(K.visited[w.from]||K.visited[w.to]))||l===true)return true;
    return typeof l==="string"&&(fold(l)===fold(X.place[w.from].name)||fold(l)===fold(X.place[w.to].name));
  }
  function thingOn(K,t){return !!(K.label[t.id]||((t.known==="arrival"||t.known==="common")&&K.visited[t.place]));}
  function placeOn(X,K,id){
    var p=X.place[id],i,w;
    if(K.label[id]||K.around[id])return true;/* shown by the story, or stood in (a visited place is among the places around itself), or holding a place the party stood in */
    for(i=0;i<X.map.ways.length;i++){w=X.map.ways[i];if(((w.from===p.inside&&w.to===id)||(w.to===p.inside&&w.from===id))&&wayOn(K,w))return true;}/* a place inside shows by a way the player knows (review 2026-11-29, finding 24) */
    return false;
  }
  function nameOf(X,K,id){var l=K.label[id];if(typeof l==="string")return l;return X.thing[id]?X.thing[id].name:(X.place[id]?X.place[id].name:"");}
  function on(bp,know){
    var X=index(bp),K=read(X,know),out={ways:[],things:[],places:[]},i;
    for(i=0;i<X.map.ways.length;i++)if(wayOn(K,X.map.ways[i]))out.ways.push(X.map.ways[i].id);
    for(i=0;i<X.map.things.length;i++)if(thingOn(K,X.map.things[i]))out.things.push(X.map.things[i].id);
    for(i=0;i<X.order.length;i++)if(!blank(X.place[X.order[i]].inside)&&placeOn(X,K,X.order[i]))out.places.push(X.order[i]);
    return out;
  }

  /* the declared ways on the player's map whose far end the player knows (see wayNames): a way's ids */
  function named(bp,know){var X=index(bp),K=read(X,know),out=[],i;for(i=0;i<X.map.ways.length;i++)if(wayOn(K,X.map.ways[i])&&wayNames(X,K,X.map.ways[i]))out.push(X.map.ways[i].id);return out;}

  /* TURN 1: the party stands in the place the module starts at. The author's marks do the rest. */
  function arrival(bp){
    var X=index(bp),start=null,i;
    for(i=0;i<X.order.length;i++)if(X.place[X.order[i]].name===bp.startingLocation)start=X.order[i];
    for(i=0;i<X.order.length&&!start;i++)if(blank(X.place[X.order[i]].inside))start=X.order[i];
    return {visited:start?[start]:[],shown:[],travelled:[],heard:[],story:{}};
  }

  /* THE PLACES HEARD OF: places of the world that are set on the region, not visited, and known by a way on the player's
     map, by a thing the author marked commonly known, or because the story named them. In the map's own order. */
  function heardIn(X,K,plan){
    var out=dict(),i,w,t;
    function hear(id){var p=world(X,id);if(X.place[p]&&!K.world[p]&&plan.region.spots[p])out[p]=true;}
    for(i=0;i<X.map.ways.length;i++){w=X.map.ways[i];if(wayOn(K,w)&&wayNames(X,K,w)){hear(w.from);hear(w.to);}}
    for(i=0;i<X.map.things.length;i++){t=X.map.things[i];if(t.known==="common")hear(t.place);}
    for(i in K.heard)hear(i);
    return plan.region.order.filter(function(id){return out[id];});
  }
  function heard(bp,plan,know){var X=index(bp);return heardIn(X,read(X,know),plan);}

  /* THE REGION for the player: the module's ground, every visited place and every place heard of at the spot the layout
     gave it, and the ways on the player's map between them. `extra` is the story's own: {places: [{id, name, at,
     ground}], links: [{id, from, to, sure}]}, each place already set down by the game. A way the party has not travelled
     is drawn as heard of. */
  function region(bp,plan,know,extra){
    var X=index(bp),K=read(X,know),H=dict(),P=clone(plan.region.params),places=[],links=[],state=dict(),i,id,o,w,l,s;
    heardIn(X,K,plan).forEach(function(h){H[h]=true;});
    for(i=0;i<plan.region.order.length;i++){
      id=plan.region.order[i];s=plan.region.spots[id];
      if(!K.world[id]&&!H[id])continue;
      o={id:id,name:cut(X.place[id].name,WAY_MAX),at:[s.at[0],s.at[1]]};
      if(X.place[id].ground)o.ground=X.place[id].ground;
      if(!K.world[id])o.mode="reported";
      places.push(o);state[id]=K.world[id]?"visited":"heard";
    }
    for(i=0;i<X.map.ways.length;i++){
      w=X.map.ways[i];if(!state[w.from]||!state[w.to]||!wayOn(K,w))continue;
      l={id:w.id,from:w.from,to:w.to,sure:true};/* #824: both ends are set on the region, so the way has the map's direction */
      if(!K.travelled[w.id])l.mode="reported";
      links.push(l);
    }
    if(extra&&Array.isArray(extra.places))for(i=0;i<extra.places.length;i++)places.push(clone(extra.places[i]));
    if(extra&&Array.isArray(extra.links))for(i=0;i<extra.links.length;i++)links.push(clone(extra.links[i]));
    P.story={places:places,links:links};
    return P;
  }

  /* A CAVE, ROOM BY ROOM: the rooms and passages the player has seen, as the library's fog takes them. A chamber is seen
     when a thing in it bears a name on this document; a way in when it bears one; a passage when both its ends are. */
  function caveReveal(doc){
    var T=lib(),ids=[],seen=dict(),room=dict(),isRoom=dict(),i,p,f,j,g,ends;
    function add(id){if(id&&!seen[id]){seen[id]=true;ids.push(id);}}
    for(i=0;i<doc.rooms.length;i++){isRoom[doc.rooms[i].id]=true;if(doc.rooms[i].portal)room[doc.rooms[i].portal]=doc.rooms[i].id;}
    for(i=0;i<(doc.features||[]).length;i++){f=doc.features[i];room[f.id]=f.room;if(f.name)add(f.room);}
    for(i=0;i<(doc.portals||[]).length;i++){p=doc.portals[i];if(p.way==="down"||!p.name)continue;if(!room[p.id]&&isRoom[p.id])room[p.id]=p.id;add(room[p.id]);}
    if(doc.keyed){
      for(i=0;i<doc.keyed.joins.length;i++){j=doc.keyed.joins[i];if(seen[room[j.a]||j.a]&&seen[room[j.b]||j.b])add(j.passage);}
      for(i=0;i<doc.keyed.spares.length;i++){j=doc.keyed.spares[i];if(seen[j.room]&&seen[room[j.off]||j.off])add(j.passage);}
    }else{
      g=T.dungeon.graph(doc);
      for(i=0;i<doc.passages.length;i++){
        p=doc.passages[i];if(p.kind==="door")continue;
        ends=(g[p.id]||[]).filter(function(x){return isRoom[x];});
        if(ends.length>=2&&ends.every(function(x){return seen[x];}))add(p.id);
      }
    }
    return ids;
  }

  /* ONE SHEET for the player. */
  function sheet(bp,plan,id,know){
    var S0=plan&&plan.sheets?plan.sheets[id]:null;
    if(!S0)throw new Error("The plan has no sheet for "+id+".");
    if(S0.skipped)return {skipped:S0.skipped};
    var X=index(bp),K=read(X,know),T=lib(),story=(K.story&&K.story[id])||{},sThings=Array.isArray(story.things)?story.things:[],sWays=Array.isArray(story.ways)?story.ways:[];
    function declared(fid){return !!(X.thing[fid]||X.place[fid]);}
    function hidden(fid){if(X.thing[fid])return !thingOn(K,X.thing[fid]);if(X.place[fid])return !placeOn(X,K,fid);return false;}
    function exitOn(eid){if(X.way[eid])return wayOn(K,X.way[eid]);return true;}/* a declared way is on the sheet when it is on the player's map; anything else is known already: the way back out of a place inside, the story's own way, a way that wears a public thing's id */
    function unnamed(eid){return !!(X.way[eid]&&wayOn(K,X.way[eid])&&!wayNames(X,K,X.way[eid]));}/* a declared way the party knows only under its own name for it */
    function named(list,max){/* in place: a hidden thing loses its name, a shown one takes the name the party learned */
      for(var q=0;q<list.length;q++){if(!declared(list[q].id))continue;if(hidden(list[q].id))list[q].name=null;else list[q].name=cut(nameOf(X,K,list[q].id),max);}
    }
    var P,doc,full,doc0,at,exits,edits,i,e,o,n;
    if(S0.keyed){
      P=clone(S0.params);
      named(P.site.keyed.entrances,WAY_MAX);named(P.site.keyed.chambers,NAME_MAX);
      P.site.story=P.site.story||[];named(P.site.story,NAME_MAX);P.site.unplaced=P.site.unplaced||[];
      for(i=0;i<sThings.length;i++){
        if(sThings[i].bearing&&sThings[i].bearing!=="unknown")P.site.story.push({id:sThings[i].id,name:cut(sThings[i].label,NAME_MAX),bearing:sThings[i].bearing,mode:sThings[i].mode||"observed"});
        else P.site.unplaced.push({id:sThings[i].id,name:cut(sThings[i].label,200),mode:sThings[i].mode||"observed"});
      }
      doc=T.generate(S0.generator,P);
      return {draws:"cave",generator:S0.generator,params:P,doc:doc,reveal:caveReveal(doc),ways:[]};
    }
    if(!S0.recipe||typeof atlasSheetRecipe!=="function")throw new Error("The game's sheet recipe is not loaded.");
    n=S0.recipe.feats.length;
    full=atlasSheetRecipe(S0.recipe.arg,S0.recipe.feats.concat(sThings.map(function(f,q){return {id:f.id,label:f.label,bearing:f.bearing||"unknown",mode:f.mode||"observed",source:{turn:n+1+q}};})),S0.recipe.ways.concat(sWays),[],S0.recipe.marks);/* the declared things wear their author's marks; the story's own are read by their names */
    if(!full)return {skipped:"there is no drawing for it"};
    full.params.title=S0.params.title;
    var ways=full.ways.filter(function(w){return exitOn(w.id);}).map(function(w){if(!unnamed(w.id))return w;var c=clone(w);c.name=cut(K.label[w.id],NAME_MAX);c.unnamed=true;return c;});
    if(full.draws!=="wild"){
      /* a building or a one-mouth cave: the walls and the rock are the whole layout's; a hidden thing keeps its room and bears no name */
      P=clone(full.params);named(P.site.story||[],NAME_MAX);
      /* the door of a building or the mouth of a cave is drawn whatever the party knows; what it is CALLED is what the party knows of the way behind it: nothing, its own name for it, or where it leads */
      if(P.site.exit&&X.way[P.site.exit.id]&&!wayOn(K,X.way[P.site.exit.id]))P.site.exit.name=DOOR_UNKNOWN;
      else if(P.site.exit&&unnamed(P.site.exit.id))P.site.exit.name=cut(K.label[P.site.exit.id],NAME_MAX);
      P.site.unplaced=(P.site.unplaced||[]).filter(function(u){return !hidden(u.id);});
      doc=T.generate(full.generator,P);
      return {draws:full.draws,generator:full.generator,params:P,doc:doc,reveal:full.draws==="cave"?caveReveal(doc):null,ways:ways};
    }
    /* open country: the whole layout says where everything stands; the player's sheet holds only what is shown, each at its point */
    doc0=T.generate(full.generator,full.params);at=dict();
    for(i=0;i<(doc0.features||[]).length;i++)at[doc0.features[i].id]=[doc0.features[i].x,doc0.features[i].y];
    for(i=0;i<(doc0.portals||[]).length;i++)at[doc0.portals[i].id]=[doc0.portals[i].x,doc0.portals[i].y];
    P=clone(full.params);exits=[];edits=[];
    for(i=0;i<full.params.site.exits.length;i++){
      e=full.params.site.exits[i];if(!exitOn(e.id)||!at[e.id])continue;
      o=clone(e);if(unnamed(e.id))o.name=cut(K.label[e.id],NAME_MAX);o.at=at[e.id];o.order=i;o.when=K.when[e.id]===undefined?-1:K.when[e.id];exits.push(o);
    }
    exits.sort(function(a,b){return (a.when-b.when)||(a.order-b.order);});/* the order shown: a way shown later is laid after the ways shown before it, so it moves none of them */
    for(i=0;i<exits.length;i++){delete exits[i].order;delete exits[i].when;}
    for(i=0;i<(full.params.edits||[]).length;i++){
      e=full.params.edits[i];if(e.op!=="add"||hidden(e.id)||!at[e.id])continue;
      o=clone(e);delete o.bearing;o.at=at[e.id];if(declared(e.id))o.name=cut(nameOf(X,K,e.id),NAME_MAX);edits.push(o);
    }
    P.site.exits=exits;P.edits=edits;
    P.site.unplaced=(P.site.unplaced||[]).filter(function(u){return !hidden(u.id);});
    doc=T.generate(full.generator,P);
    return {draws:"wild",generator:full.generator,params:P,doc:doc,reveal:null,ways:ways};
  }

  return {arrival:arrival,on:on,named:named,heard:heard,region:region,sheet:sheet};
}());
if(typeof module!=="undefined"&&module.exports)module.exports=ModuleMapView;
