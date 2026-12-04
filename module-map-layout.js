// module-map-layout.js - a module's map, made before play (#806): THE LAYOUT. The facts and the seed in; what the map
// library draws out. Design: DOC/DESIGN_806_module_maps.md, section 4. No model in it and no randomness of its own:
// the same facts and seed give the same plan. The Designer and the game call this ONE function, so the author approves
// the drawing the player gets.
//
//   ModuleMapLayout.plan(blueprint, opts) {ok, start, region: {params, spots, order, unset}, sheets: {<place id>: sheet}, notes}
//       opts.checked: the caller has verified this map already (a campaign's copy carries its stamp, not the module's
//       text, so the checker cannot be run on it). opts.spots: {<place id>: [x, y]}, the spots kept when the campaign
//       began: a place that has one stands there, whatever the library would choose today.
//       a sheet is {generator, params, ...} or {skipped: why}. Nothing is drawn yet but the region's bare ground,
//       which the placing reads.
//   ModuleMapLayout.draw(plan, which)    the library's drawing for "region", or for a place id; throws the library's
//       own refusal in its words.
//
// THE RULES
// - The starting place is set in the middle. A place with a way that states a direction is set in that direction from
//   its neighbour, on ground that fits it. A way with no stated direction sets it beside its neighbour (a dotted way),
//   and on both places' sheets that way leaves by the direction the region drew.
// - A place of the world with no way back to the starting place is NOT set: no spot, no sheet. It stays story-led.
// - A place inside open country is a mark on its parent's sheet and has a sheet of its own. A place inside a cave or a
//   building is a chamber of its parent and has no sheet of its own.
// - A thing with no stated direction is given a free one, beside its `near` thing when it has one. Once the author
//   approves the map, that position is the map's.
// - One placing rule: a sheet is built by the game's own sheet recipe (atlasSheetRecipe), the declared things first.
// - A cave or a mine whose things are joined is the library's KEYED cave (TnD Maps 0.29.0): its entrances, its chambers
//   and each stated join as one passage. A thing no join reaches takes a spare chamber by direction; an entrance that
//   joins nothing is listed and said. A joined building is not built yet: it is drawn as a plain one, and that is said.
//
// It names the map library (TnDMaps), the game's sheet recipe (atlasSheetRecipe, atlasSheetNameKind) and ModuleMap, and
// nothing of a campaign: no state of play and no page.
var ModuleMapLayout=(function(){
  var M=(typeof ModuleMap!=="undefined")?ModuleMap:(typeof require==="function"?require("./module-map.js"):null);
  var OPP={N:"S",NE:"SW",E:"W",SE:"NW",S:"N",SW:"NE",W:"E",NW:"SE"};
  var FREE=["NE","SW","NW","SE","N","S","E","W"];/* the order a thing with no stated direction is handed one */
  var LEVEL={low:0.3,medium:0.5,high:0.7};
  var REGION_SIZE=[1600,1100];/* the library's own region sheet, as the game's story region uses it */
  /* what each kind of place is drawn as; a `streets` settlement is not drawn until that form is built */
  var DRAWS={country:"wild",settlement:"wild",cave:"cave",building:"building"};
  function blank(v){return v===undefined||v===null;}
  function dict(){return Object.create(null);}
  function lib(){if(typeof TnDMaps==="undefined")throw new Error("The map library is not loaded.");return TnDMaps;}
  function by2(list,id){for(var i=0;i<list.length;i++)if(list[i].id===id)return list[i];return {};}
  function recipeOf(){
    if(typeof atlasSheetRecipe!=="function"||typeof atlasSheetNameKind!=="function")throw new Error("The game's sheet recipe is not loaded.");
    return atlasSheetRecipe.apply(null,arguments);
  }

  function plan(bp,opts){
    var checked=!!(opts&&opts.checked===true),kept=(opts&&opts.spots&&typeof opts.spots==="object")?opts.spots:null,st=checked?null:M.state(bp),notes=[];
    if(checked?!(bp&&bp.moduleMap&&typeof bp.moduleMap==="object"):st.state==="none")return {ok:false,why:"This blueprint has no map.",problems:[]};
    if(!checked&&!st.check.ok)return {ok:false,why:"The map has problems. Fix them before it is laid out.",problems:st.check.problems};
    var T=lib(),map=bp.moduleMap,places=dict(),order=[],i,k,p;
    for(i=0;i<map.places.length;i++){places[map.places[i].id]=map.places[i];order.push(map.places[i].id);}
    function inner(pl){return blank(pl.inside)?null:pl.inside;}
    var world=order.filter(function(id){return inner(places[id])===null;});

    /* ---- the starting place: the location the module starts at, walked out to its outermost place; else the first ---- */
    var start=null,n=0;
    for(i=0;i<order.length;i++)if(places[order[i]].name===bp.startingLocation)start=order[i];
    while(start&&inner(places[start])!==null&&n<=order.length){start=inner(places[start]);n++;}
    if(!start&&world.length)start=world[0];
    if(!start)return {ok:false,why:"The map has no place of the world to start from.",problems:[]};

    /* ---- the region: the bare ground first, then each place set down on it ---- */
    function regionParams(story){
      var R=map.region||{},out={seed:map.seed+"/region",width:REGION_SIZE[0],height:REGION_SIZE[1],title:(typeof bp.startingRegion==="string"&&bp.startingRegion.trim())?bp.startingRegion:(bp.name||""),story:story};
      if(!blank(R.landmass))out.landmass=R.landmass;
      if(LEVEL[R.relief])out.relief=LEVEL[R.relief];
      if(LEVEL[R.moisture])out.moisture=LEVEL[R.moisture];
      return out;
    }
    var base=T.generate("region",regionParams({places:[],links:[]})),spots=dict(),set=[],taken=[];
    function setDown(id,from,dir,why){
      var k0=kept&&Object.prototype.hasOwnProperty.call(kept,id)?kept[id]:null;
      var hit=k0?{at:[k0[0],k0[1]],matched:true,along:true}:T.region.place(base,{ground:places[id].ground||null,from:from?spots[from].at:null,bearing:from?dir:null,taken:taken});/* a kept spot stands: the place does not move when the library changes */
      spots[id]={at:hit.at,from:from||null,bearing:dir||null,ground:places[id].ground||null,groundFound:!!hit.matched,bearingKept:from&&dir?!!hit.along:null,why:why};
      taken.push(hit.at);set.push(id);
      if(from&&dir&&!hit.along)notes.push("\""+places[id].name+"\" is stated "+dir+" of \""+places[from].name+"\", and the region had no room that way. It is set elsewhere. Try New ground, or state the way from another place.");
    }
    setDown(start,null,null,"the starting place: the middle of the sheet");
    var moved=true,w,other,dir,best;
    while(moved){
      moved=false;
      for(i=0;i<world.length;i++){
        if(spots[world[i]])continue;
        best=null;
        for(k=0;k<map.ways.length;k++){
          w=map.ways[k];other=w.from===world[i]?w.to:(w.to===world[i]?w.from:null);
          if(!other||!spots[other])continue;
          dir=blank(w.bearing)?null:(w.from===other?w.bearing:OPP[w.bearing]);
          if(!best||(dir&&!best.dir))best={from:other,dir:dir};
        }
        if(best){setDown(world[i],best.from,best.dir,best.dir?"a stated direction":"a way with no stated direction: set beside");moved=true;}
      }
    }
    var unset=world.filter(function(id){return !spots[id];});
    unset.forEach(function(id){notes.push("\""+places[id].name+"\" has no way back to the starting place. It is not set before play and stays story-led.");});
    var links=[];
    for(k=0;k<map.ways.length;k++){w=map.ways[k];if(spots[w.from]&&spots[w.to])links.push({id:w.id,from:w.from,to:w.to,sure:true});}/* #824: both places are set, so the way has a direction, stated or the map's own: it is drawn as a way */
    var story={places:set.map(function(id){var o={id:id,name:places[id].name,at:spots[id].at};if(places[id].ground)o.ground=places[id].ground;return o;}),links:links};
    var region={params:regionParams(story),spots:spots,order:set,unset:unset};

    /* ---- the sheets ---- */
    var regionDoc=null,sheets=dict();
    function regionGround(id){/* the ground the region shows where a place stands: the library's own reading */
      var at=spots[id]&&spots[id].at;if(!at)return null;
      try{if(!regionDoc)regionDoc=T.generate("region",region.params);var z=T.wild.fromRegion(regionDoc,at);return z&&z.terrain||null;}
      catch(e){notes.push("\""+places[id].name+"\": the region gave no ground at its spot ("+e.message+").");return null;}
    }
    function outermost(id){var c=id,g=0;while(inner(places[c])!==null&&g<=order.length){c=inner(places[c]);g++;}return c;}
    function isSite(pl){return M.SITE_KINDS.indexOf(pl.kind)>=0;}
    /* THE KEYED CAVE: the entrances, the chambers (its things, and the places that lie inside it) and the joins, as the
       library's site.keyed takes them. null when the cave states no entrance that joins a chamber: it is then today's
       one-mouth cave. Only what the joins reach from the first joined entrance is one cave; the rest is routed, never dropped. */
    function keyedCave(id){
      var nodes=[],by=dict(),adj=dict(),pairs=[],seen=dict(),undrawn=[],t,q,j,a,b2,key;
      function node(nid,name,bearing,entrance,near){var n={id:nid,name:name,bearing:bearing||null,entrance:!!entrance,near:near||null};nodes.push(n);by[nid]=n;adj[nid]=[];}
      for(q=0;q<map.things.length;q++){t=map.things[q];if(t.place===id)node(t.id,t.name,t.bearing,t.entrance===true,t.near);}
      for(q=0;q<order.length;q++)if(inner(places[order[q]])===id)node(order[q],places[order[q]].name,null,false,null);
      for(q=0;q<map.things.length;q++){
        t=map.things[q];if(t.place!==id||!Array.isArray(t.joins))continue;
        for(j=0;j<t.joins.length;j++){
          a=t.id;b2=t.joins[j];key=a<b2?a+"|"+b2:b2+"|"+a;
          if(!by[b2]||seen[key])continue;/* a join stated from both ends is one */
          if(by[a].entrance&&by[b2].entrance){seen[key]=1;undrawn.push(by[a].name+" to "+by[b2].name+" (two entrances are not joined to each other)");continue;}
          seen[key]=1;pairs.push([a,b2]);adj[a].push(b2);adj[b2].push(a);
        }
      }
      var first=null;for(q=0;q<nodes.length&&!first;q++)if(nodes[q].entrance&&adj[nodes[q].id].length)first=nodes[q].id;
      if(!first){
        if(pairs.length)notes.push("\""+places[id].name+"\" has joined chambers and no entrance that joins one. Its "+pairs.length+" stated join"+(pairs.length===1?" is":"s are")+" not drawn; mark a way in and join it.");
        return null;
      }
      var reach=dict(),queue=[first],cur;reach[first]=1;
      while(queue.length){cur=queue.shift();for(q=0;q<adj[cur].length;q++)if(!reach[adj[cur][q]]){reach[adj[cur][q]]=1;queue.push(adj[cur][q]);}}
      var K={entrances:[],chambers:[],joins:pairs.filter(function(x){return reach[x[0]]&&reach[x[1]];}),beside:[],spare:2},story=[],listed=[],load=dict(),o,d;
      for(q=0;q<nodes.length;q++){
        o={id:nodes[q].id,name:nodes[q].name};if(nodes[q].bearing)o.bearing=nodes[q].bearing;
        if(reach[nodes[q].id]){(nodes[q].entrance?K.entrances:K.chambers).push(o);continue;}
        if(nodes[q].entrance){
          listed.push(nodes[q].name);
          notes.push(adj[nodes[q].id].length?"\""+nodes[q].name+"\" in \""+places[id].name+"\" is an entrance to chambers that \""+by[first].name+"\" does not reach. A second cave in one place is not drawn; join the two, or make it a place of its own."
            :"\""+nodes[q].name+"\" in \""+places[id].name+"\" is an entrance that joins nothing. It is not drawn; join it to a chamber.");
          continue;
        }
        d=nodes[q].bearing;if(!d){d=FREE[0];for(j=0;j<FREE.length;j++)if((load[FREE[j]]||0)<(load[d]||0))d=FREE[j];}
        load[d]=(load[d]||0)+1;story.push({id:nodes[q].id,name:nodes[q].name,bearing:d,mode:"observed"});
      }
      if(!K.chambers.length)return null;
      for(q=0;q<pairs.length;q++)if(!(reach[pairs[q][0]]&&reach[pairs[q][1]]))undrawn.push(by[pairs[q][0]].name+" to "+by[pairs[q][1]].name);
      if(undrawn.length)notes.push("In \""+places[id].name+"\" "+undrawn.length+" stated join"+(undrawn.length===1?" is":"s are")+" not drawn: "+undrawn.join("; ")+".");
      for(q=0;q<nodes.length;q++){
        a=nodes[q];if(!a.near||!reach[a.id]||!reach[a.near]||a.entrance||by[a.near].entrance)continue;
        key=a.id<a.near?a.id+"|"+a.near:a.near+"|"+a.id;if(seen["b"+key])continue;seen["b"+key]=1;K.beside.push([a.id,a.near]);
      }
      return {keyed:K,story:story,listed:listed,nodes:nodes};
    }
    /* THE WAYS OF A PLACE and THE DIRECTIONS OF ITS THINGS, each worked out once. A place inside open country reads where
       its parent's sheet set it, so the parent is read first whatever the order of the rows.
       A way with no stated direction takes THE DIRECTION THE REGION DREW (the two spots), so the sheet and the region
       agree; the way back out of a place inside open country is where the parent's sheet set that place, turned round.
       #824 (owner 2026-12-03: "If no direction is given, and the two locations are on the map. Set the direction from
       the map."): such a way has that direction and is drawn as any other way. Only a way with no direction at all (sure:
       false) is dotted. `stated` keeps what the text itself said. */
    var memoWays=dict(),memoDirs=dict();
    function waysOf(id){
      if(memoWays[id])return memoWays[id];
      var pl=places[id],parent=inner(pl),ways=[],back=null,backStated=false,q,wy,far,d,stated,mark;
      for(q=0;q<map.ways.length;q++){
        wy=map.ways[q];far=wy.from===id?wy.to:(wy.to===id?wy.from:null);if(!far)continue;
        d=blank(wy.bearing)?null:(wy.from===id?wy.bearing:OPP[wy.bearing]);stated=d!==null;
        if(far===parent){if(stated){back=d;backStated=true;}continue;}/* stated the other way round below: where this place lies in its parent */
        if(inner(places[far])!==parent)continue;/* only a way to a place on this sheet's own level is an exit: a place inside this one is a mark on it, a place on another sheet is not drawn (the checker says so), and so no way is ever drawn to a place that is not set */
        if(!stated&&parent===null&&spots[id]&&spots[far])d=T.geom.bearing(spots[id].at,spots[far].at).name;
        ways.push({id:wy.id,key:places[far].name,name:places[far].name,bearing:d,sure:d!==null,stated:stated,lean:null,to:places[far].name});
      }
      if(parent!==null){
        if(!backStated&&DRAWS[places[parent].kind]==="wild"&&spots[outermost(id)]){mark=dirsOf(parent).bearingOf[id];if(mark)back=OPP[mark];}
        ways.unshift({id:"back-"+id,key:places[parent].name,name:places[parent].name,bearing:back,sure:back!==null,stated:backStated,lean:null,to:places[parent].name});
      }
      memoWays[id]=ways;return ways;
    }
    function dirsOf(id){
      if(memoDirs[id])return memoDirs[id];
      var ways=waysOf(id),things=[],byLayout=[],q,r,t,b,a,wy;
      /* the things: what the map names here, then the places that lie directly inside it */
      for(q=0;q<map.things.length;q++){t=map.things[q];if(t.place===id)things.push({id:t.id,name:t.name,bearing:t.bearing||null,near:t.near||null,row:t});}
      for(q=0;q<order.length;q++){
        if(inner(places[order[q]])!==id)continue;
        b=null;
        for(r=0;r<map.ways.length;r++){wy=map.ways[r];if(wy.from===id&&wy.to===order[q]&&wy.bearing)b=wy.bearing;else if(wy.to===id&&wy.from===order[q]&&wy.bearing)b=OPP[wy.bearing];}
        things.push({id:order[q],name:places[order[q]].name,bearing:b,near:null});
      }
      /* a thing with no stated direction takes the least crowded one: a free direction first, then one only a way
         uses (a way runs to the edge, a thing stands part of the way), then one another thing has. The library sets
         two things on one direction apart, so every thing has a place; measured on a sheet of four ways and eight things.
         THREE PASSES, so the order of the rows does not matter: what the map states; then the things that stand beside
         nothing; then the things beside a neighbour, each once its neighbour has a direction (a thing or a place inside). */
      var load=dict(),exitAt=dict(),bearingOf=dict(),nameOf=dict(),chose=dict(),pend=[],rest,round;
      function cost(d){return (load[d]||0)*2+(exitAt[d]?1:0);}
      function pick(list){var bestD=null,bestC=1e9,z;for(z=0;z<list.length;z++)if(cost(list[z])<bestC){bestC=cost(list[z]);bestD=list[z];}return bestD;}
      function give(x,list,why){var d=pick(list);bearingOf[x.id]=d;chose[x.id]=1;load[d]=(load[d]||0)+1;byLayout.push({id:x.id,name:x.name,bearing:d,how:why});}
      for(q=0;q<ways.length;q++)if(ways[q].bearing)exitAt[ways[q].bearing]=1;
      for(q=0;q<things.length;q++){nameOf[things[q].id]=things[q].name;if(things[q].bearing){bearingOf[things[q].id]=things[q].bearing;load[things[q].bearing]=(load[things[q].bearing]||0)+1;}}
      for(q=0;q<things.length;q++){t=things[q];if(bearingOf[t.id])continue;if(t.near&&nameOf[t.near]!==undefined&&t.near!==t.id)pend.push(t);else give(t,FREE,"the layout");}
      for(round=0;round<=things.length&&pend.length;round++){
        rest=[];
        for(q=0;q<pend.length;q++){
          t=pend[q];a=bearingOf[t.near];
          if(a)give(t,[M.BEARINGS[(M.BEARINGS.indexOf(a)+1)%8],M.BEARINGS[(M.BEARINGS.indexOf(a)+7)%8]],"the layout, beside "+nameOf[t.near]);
          else rest.push(t);
        }
        if(rest.length===pend.length){give(rest.shift(),FREE,"the layout");}/* things that stand beside each other in a ring: one takes a free direction and the rest follow it */
        pend=rest;
      }
      memoDirs[id]={things:things,bearingOf:bearingOf,chose:chose,byLayout:byLayout};return memoDirs[id];
    }
    function sheet(id){
      var pl=places[id],draws=DRAWS[pl.kind],parent=inner(pl),S={kind:pl.kind,draws:draws,ground:null,groundFrom:null,exits:[],placed:[],byLayout:[],listed:[]};
      if(!spots[outermost(id)])return {skipped:"it has no way back to the starting place: story-led"};
      if(parent!==null&&isSite(places[parent])){
        for(k=0;k<map.things.length;k++)if(map.things[k].place===id)notes.push("\""+map.things[k].name+"\" is in \""+pl.name+"\", a chamber of \""+places[parent].name+"\". A chamber's own things are not drawn.");
        return {skipped:"a chamber of \""+places[parent].name+"\": drawn on that sheet"};
      }
      if(pl.kind==="settlement"&&pl.form==="streets")return {skipped:"a settlement with streets: that form is not built yet, so it stays story-led"};
      var nk=atlasSheetNameKind({id:pl.name,container:pl.name,name:pl.name}),arg={id:map.seed+"/"+id,container:null,name:""},ground=null;
      if(draws==="wild"){
        if(pl.ground){ground=pl.ground;S.groundFrom="the map";}
        else if(nk&&nk.draws==="wild"){ground=nk.terrain;S.groundFrom="its name";}
        else if(parent!==null&&places[parent].ground){ground=places[parent].ground;S.groundFrom="the place it lies in";}
        else{ground=regionGround(outermost(id));if(M.GROUNDS.indexOf(ground)<0)ground=ground?"heath":null;S.groundFrom="the region where it stands";}
        if(!ground)return {skipped:"no ground: none on the map, none in its name, none read off the region"};
        arg.ground=ground;
      }else if(nk&&nk.draws===draws){arg={id:map.seed+"/"+id,container:pl.name,name:pl.name};S.groundFrom="its name";}
      else arg.ground=draws;
      S.ground=ground||draws;
      var ways=waysOf(id),D=dirsOf(id),things=D.things,bearingOf=D.bearingOf,chose=D.chose,feats=[],round,k;
      S.byLayout=D.byLayout;
      /* the things as public records have them, and THE MARK EACH WEARS beside them: the recipe takes a mark only by its own argument */
      var marks=dict();
      function build(){var mk;feats=[];marks=dict();for(k=0;k<things.length;k++){feats.push({id:things[k].id,label:things[k].name,bearing:bearingOf[things[k].id],mode:"observed",source:{turn:k+1}});mk=markOf(map,things[k].row||null,things[k].name);marks[things[k].id]=mk.mark?{kind:mk.kind,mark:mk.mark}:{kind:mk.kind};}}
      build();
      if(draws==="cave"){
        var kc=keyedCave(id);
        if(kc){
          var site={kind:"cave",town:{name:null,size:"town"},where:null,keyed:kc.keyed},size=typeof ATLAS_SHEET_SIZE==="number"?ATLAS_SHEET_SIZE:700;
          if(kc.story.length){
            /* a thing no join reaches takes a spare chamber toward its direction. Where the spares fall is the library's
               to say, so the layout asks: a spare for each such thing beside the two of headroom, and a thing with no
               stated direction that found none is turned to the next direction until it has one. */
            site.story=kc.story;kc.keyed.spare=Math.min(12,2+kc.story.length);
            var turn=dict(),round,lost,probe,z2;
            for(round=0;round<FREE.length;round++){
              try{probe=T.generate("dungeon",{seed:map.seed+"/"+id+"/sheet",width:size,height:size,title:pl.name,site:site});}catch(e){break;}/* a refusal is said when the sheet is drawn */
              lost=listed(probe);if(!lost.length)break;
              for(z2=0;z2<kc.story.length;z2++){
                if(lost.indexOf(kc.story[z2].name)<0||by2(kc.nodes,kc.story[z2].id).bearing)continue;
                turn[kc.story[z2].id]=(turn[kc.story[z2].id]||0)+1;kc.story[z2].bearing=FREE[(FREE.indexOf(kc.story[z2].bearing)+1)%FREE.length];
              }
            }
          }
          S.keyed=true;S.generator="dungeon";S.params={seed:map.seed+"/"+id+"/sheet",width:size,height:size,title:pl.name,site:site};
          S.exits=kc.nodes.filter(function(x){return x.entrance;}).map(function(x){var th=null,z;for(z=0;z<map.things.length;z++)if(map.things[z].id===x.id)th=map.things[z];return {id:x.id,to:th&&th.leads&&places[th.leads]?places[th.leads].name:null,bearing:x.bearing};});
          S.features=kc.nodes.map(function(x){return {id:x.id,name:x.name,bearing:x.bearing||"joined"};});
          S.listed=kc.listed;S.byLayout=kc.story.map(function(x){return {id:x.id,name:x.name,bearing:x.bearing,how:"the layout: no join reaches it"};});
          return S;
        }
      }
      if(draws==="building"&&things.length&&map.things.some(function(x){return x.place===id&&Array.isArray(x.joins)&&x.joins.length;}))notes.push("\""+pl.name+"\" is a building whose rooms are joined. A joined building is not built yet: it is drawn as a plain one.");
      var recipe,probe,lost,z3,moved3;
      function make(){try{var rc=recipeOf(arg,feats,ways,[],marks);if(rc)rc.params.title=pl.name;return rc;}catch(e){return {refused:e.message};}}
      recipe=make();
      if(recipe&&recipe.refused)return {skipped:"the sheet recipe refused it: "+recipe.refused};
      if(!recipe)return {skipped:"there is no drawing for it"+(draws!=="wild"&&!ways.length?" (a "+draws+" needs a way in, and the map states none)":"")};
      /* a building or a one-mouth cave sets a thing in the room toward its direction, and where the rooms fall is the
         library's to say. So the layout asks, and turns a thing it placed itself until it has a room. A thing whose
         direction the map states is never turned. What still has no room is said (review 2026-11-29, finding 8). */
      for(round=0;round<FREE.length;round++){
        try{probe=T.generate(recipe.generator,recipe.params);}catch(e){break;}/* a refusal is said when the sheet is drawn */
        lost=listed(probe);moved3=false;
        if(!lost.length||draws==="wild")break;
        for(z3=0;z3<things.length;z3++)if(lost.indexOf(things[z3].name)>=0&&chose[things[z3].id]){bearingOf[things[z3].id]=FREE[(FREE.indexOf(bearingOf[things[z3].id])+1)%FREE.length];moved3=true;}
        if(!moved3)break;
        build();recipe=make();if(!recipe||recipe.refused)return {skipped:"the sheet recipe refused it"+(recipe&&recipe.refused?": "+recipe.refused:"")};
      }
      if(lost&&lost.length)notes.push("On the sheet of \""+pl.name+"\" these found no room: "+lost.join(", ")+".");
      for(k=0;k<S.byLayout.length;k++)S.byLayout[k].bearing=bearingOf[S.byLayout[k].id];
      S.generator=recipe.generator;S.params=recipe.params;S.recipe={arg:arg,feats:feats,ways:ways,marks:marks};/* what this sheet was built from: the player's copy is built from the same */
      S.exits=ways.map(function(x){return {id:x.id,to:x.name,bearing:x.bearing,stated:x.stated===true};});/* stated: false = the text gave no direction; the layout drew this one */
      S.features=feats.map(function(f){return {id:f.id,name:f.label,bearing:f.bearing};});
      return S;
    }
    for(i=0;i<order.length;i++)sheets[order[i]]=sheet(order[i]);
    return {ok:true,start:start,region:region,sheets:sheets,notes:notes};
  }

  /* THE MARK A THING WEARS (#809): the one its author picked (a mark of the library's, the plain one, or an icon of the
     blueprint's own), else the mark of its name's last word, capitals or not. {kind, mark?, from: "author" | "name" |
     "none"} in the words the sheet recipe takes. The Designer shows this very answer on a thing's icon button. */
  function markOf(map,row,name){
    var m=row?row.mark:null,i,k;
    if(!blank(m)){
      if(m==="plain")return {kind:"custom",from:"author"};
      for(i=0;i<(Array.isArray(map.icons)?map.icons.length:0);i++)if(map.icons[i]&&map.icons[i].id===m)return {kind:"custom",mark:{strokes:map.icons[i].strokes},icon:m,from:"author"};
      if(M.MARKS.indexOf(m)>=0)return {kind:m,from:"author"};
    }
    k=typeof atlasSheetMarkKind==="function"?atlasSheetMarkKind(name):null;
    return k?{kind:k,from:"name"}:{kind:"custom",from:"none"};
  }
  function draw(pl,which){
    if(!pl||!pl.ok)throw new Error("There is no plan to draw.");
    var T=lib();
    if(which==="region")return T.generate("region",pl.region.params);
    var S=pl.sheets[which];
    if(!S)throw new Error("The plan has no sheet for "+which+".");
    if(S.skipped)throw new Error("This place is not drawn before play: "+S.skipped+".");
    return T.generate(S.generator,S.params);
  }
  /* what found no room on a drawn sheet, by the library's own list */
  function listed(doc){var u=(doc&&(doc.unplaced||(doc.site&&doc.site.unplaced)))||[];return u.map(function(x){return x.name;});}

  /* the mark a thing of this blueprint's map wears, by the thing's id; null for an id that is no thing */
  function mark(bp,id){
    var map=bp&&bp.moduleMap,i;
    if(!map||!Array.isArray(map.things))return null;
    for(i=0;i<map.things.length;i++)if(map.things[i]&&map.things[i].id===id)return markOf(map,map.things[i],map.things[i].name);
    return null;
  }
  return {REGION_SIZE:REGION_SIZE.slice(),plan:plan,draw:draw,listed:listed,mark:mark};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=ModuleMapLayout;
