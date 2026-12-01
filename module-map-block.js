// module-map-block.js - a module's map in play (#806, the game side, step 4): WHAT THE GM IS TOLD.
// Design: DOC/DESIGN_806_module_maps_in_play.md, sections 5, 6 and 20.
//
// Three texts, and nothing else: no state is kept here, no model is called, nothing is written.
// - THE LINES (moduleMapGmLines): the module's map of the place the party stands in, for the GM's turn. They ride the
//   map block in the half of the prompt that is NOT cached (atlasKnowledgePrompt, their one caller). Table Talk never
//   gets them: it reads the player's block.
// - THE RULE (MODULE_MAP_RULE): in a campaign with a module's map it replaces the sentence "a generated layout never
//   overrules the story".
// - THE CORRECTION (moduleMapSlipNoteText): the engine note sent the turn after the GM stated another direction than
//   the map's (buildMapSlipNote, api.js).
// This file holds no name of its own: every name comes from moduleMapGmView (module-map-play.js), THE ONE reader that
// returns hidden names, whose one caller is here. A test derived from the code holds both "one caller" rules.
var MODULE_MAP_BLOCK_CAP=1600;/* characters; the lines are cut item by item and the cut is said */
var MODULE_MAP_BLOCK_CUT_ROOM=110;/* kept free for the line that says the cut */
var MODULE_MAP_ELSEWHERE_MAX=12;/* the other declared places of the world named in one turn: the nearest */
var MODULE_MAP_KIND_WORDS={country:"open country",settlement:"a settlement",cave:"a cave",building:"a building"};
var MODULE_MAP_DIRECTION_WORDS={N:"north",NE:"northeast",E:"east",SE:"southeast",S:"south",SW:"southwest",W:"west",NW:"northwest"};
var MODULE_MAP_BLOCK_HEAD="MODULE MAP (the map this module was published with). What it lists is fact, and so is where each thing lies.\n";
var MODULE_MAP_BLOCK_FOOT="A listed thing without the mark (on the player's map) is not on that map yet. This is what the module declares, not everything that is here: you may still create places and things of your own.\n\n";
var MODULE_MAP_BLOCK_OFF="You stand in a place this module's map does not declare: nothing of it is listed, and the story decides what is here.\n\n";
var MODULE_MAP_RULE="PUBLIC MAP DISCLOSURES: world facts and accepted changes constrain the map.\n"+
  "THE MODULE'S MAP IS THE AUTHORITY for what it lists under MODULE MAP: narrate to it, and never state another direction for a listed thing or way. For everything else the story decides, as before.\n"+
  "A listed thing is not on the player's map until the story shows it. On the turn the party first sees it, or is first told of it, write [MAP_REVEAL:<its handle>|the name the party learns|<its listed direction, or unknown where none is listed>|observed], or reported for hearsay. Do not reveal what the party cannot yet know, and keep it out of the narration and the buttons until then. A place named under Elsewhere has no handle: when the party is first told of it, disclose it as new under that exact name, reported.\n";

function moduleMapGmFold(s){return String(s==null?"":s).toLowerCase().replace(/^\s*(?:the|a|an)\s+/,"").replace(/[^a-z0-9]+/g," ").trim();}
/* one listed thing, way or place, in the GM's words */
function moduleMapGmEntry(e){
  var s,mark;
  if(!e.handle)return "the way back out to "+e.name+(e.bearing?", "+e.bearing:"");
  s=e.handle+" "+e.name;
  if(e.bearing)s+=", "+e.bearing;
  if(e.entrance)s+=", a way in"+(e.from?" from "+e.from:"");
  if(e.joins&&e.joins.length)s+=", joined to "+e.joins.join(", ");
  mark=e.on?((e.known&&moduleMapGmFold(e.known)!==moduleMapGmFold(e.name))?"on the player's map as \""+e.known+"\"":"on the player's map"):"";
  if(e.enter)s+=" (a place of its own: enter it with [SUBLOCATION:"+e.name+"]"+(mark?"; "+mark:"")+")";
  else if(mark)s+=" ("+mark+")";
  return s;
}
/* THE LINES of one view (moduleMapGmView), pure: {block, listed: {<public record id>: 1}}. `listed` is every record of
   the player's map these lines printed under its declared handle: the player's list leaves out exactly those, so one
   thing has one handle and none is lost to the cap. */
function moduleMapGmText(V){
  var out={block:"",listed:Object.create(null)},p,site,stand,groups=[],used,body="",cut=0,full=false,g,i,j,line,item,e;
  if(!V)return out;
  if(!V.place){
    /* a place the story made. Inside a declared place the GM is still told where the other declared places lie (review 2026-12-01, finding 7) */
    if(!V.near){out.block=MODULE_MAP_BLOCK_HEAD+MODULE_MAP_BLOCK_OFF;return out;}
    out.block=MODULE_MAP_BLOCK_HEAD+"You stand in a place of the story's own, inside "+V.near+": nothing of it is listed, and the story decides what is here.\n"+((V.elsewhere&&V.elsewhere.length)?"Elsewhere on this map, from here: "+V.elsewhere.slice(0,MODULE_MAP_ELSEWHERE_MAX).map(function(x){return x.name+", "+x.bearing;}).join(". ")+".\n":"")+"\n";
    return out;
  }
  p=V.place;site=p.kind==="cave"||p.kind==="building";
  stand="You stand in "+p.name+(p.chamber?", a chamber of "+p.inside:(p.inside?", inside "+p.inside:""))+": "+(MODULE_MAP_KIND_WORDS[p.kind]||"a place")+((p.ground&&!site)?", "+p.ground:"")+".\n";
  if(!p.drawn&&!p.chamber)stand+="The module's map does not draw the inside of this place: the story decides what is in it.\n";
  function first(list){return list.filter(function(x){return !x.on;}).concat(list.filter(function(x){return x.on;}));}/* review 2026-12-01, finding 10: what is not on the player's map yet comes first; what the cap leaves out is then what the player already has, which stays in the player's list */
  groups.push({head:"Ways out: ",items:first(V.ways)});
  if(p.drawn||p.chamber){
    groups.push({head:"Ways in: ",items:first(V.things.filter(function(x){return x.entrance;}))});
    groups.push({head:p.chamber?"Here (the map gives these no position): ":(site?"Inside: ":"Here: "),items:first(V.things.filter(function(x){return !x.entrance;}))});
  }
  if(p.chamber)groups.push({head:"Joined to (things of "+p.inside+": no handle means them from here): ",items:V.joined,plain:true});
  groups.push({head:"Elsewhere on this map, from here: ",items:V.elsewhere.slice(0,MODULE_MAP_ELSEWHERE_MAX),plain:true});
  used=MODULE_MAP_BLOCK_HEAD.length+stand.length+MODULE_MAP_BLOCK_FOOT.length+MODULE_MAP_BLOCK_CUT_ROOM;
  for(i=0;i<groups.length;i++){
    g=groups[i];line="";
    for(j=0;j<g.items.length;j++){
      e=g.items[j];item=g.plain?(typeof e==="string"?e:e.name+", "+e.bearing):moduleMapGmEntry(e);
      if(full||used+body.length+(line?line.length+2:g.head.length)+item.length+2>MODULE_MAP_BLOCK_CAP){full=true;cut++;continue;}
      line+=(line?". ":g.head)+item;
      if(!g.plain&&e.as)out.listed[e.as]=1;
    }
    if(line)body+=line+".\n";
  }
  if(cut)body+="(Cut to fit: "+cut+" more of what the module declares "+(cut===1?"is":"are")+" not listed this turn.)\n";
  out.block=MODULE_MAP_BLOCK_HEAD+stand+body+MODULE_MAP_BLOCK_FOOT;
  return out;
}
/* THE GM'S LINES for the place the party stands in: {block, rule, listed}, or null in a campaign with no module's map.
   Never throws: a record that cannot be read is said once, and that turn the GM gets the story-led rule and no lines. */
var _moduleMapBlockSaid=null;
function moduleMapGmLines(){
  var V,T,why;
  try{
    V=(typeof moduleMapGmView==="function")?moduleMapGmView():null;
    if(!V)return null;
    T=moduleMapGmText(V);
    return {block:T.block,rule:MODULE_MAP_RULE,listed:T.listed};
  }catch(e){
    why="the GM could not be told of the module's map this turn ("+((e&&e.message)||e)+")";
    if(_moduleMapBlockSaid!==why){_moduleMapBlockSaid=why;if(typeof console!=="undefined")console.warn("[module map] "+why);if(typeof showToast==="function")showToast("Map: "+why,7000);}
    return null;
  }
}
/* THE CORRECTION, as the engine note the next turn carries: what the GM wrote, what the map has. It uses the label the
   GM itself wrote in its tag, never the map's name. "" when the campaign carries no module's map any more. */
function moduleMapSlipNoteText(ping){
  var parts=[],W=MODULE_MAP_DIRECTION_WORDS,list=(ping&&Array.isArray(ping.slips))?ping.slips:[],i,s;
  if(typeof moduleMapActive!=="function"||!moduleMapActive())return "";
  for(i=0;i<list.length;i++){
    s=list[i];if(!s||typeof s.label!=="string"||!W[s.wrote]||!W[s.map])continue;
    parts.push("\""+s.label+"\" to the "+W[s.wrote]+" (the module's map has it to the "+W[s.map]+")");
  }
  if(!parts.length)return "";
  return "[ENGINE NOTE - MAP CORRECTION (not a player action): your last response placed "+parts.join("; ")+". The module's map is the authority for what it lists, and nothing moved: the player's map shows "+(parts.length>1?"each":"it")+" where the module's map has it. Narrate to the module's map from here on, and in a MAP_REVEAL write a listed thing's listed direction, or unknown. Never mention this note.]\n";
}
