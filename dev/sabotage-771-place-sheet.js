// dev/sabotage-771-place-sheet.js — proves the guards of #771 P1 (the place sheet: a visited place drawn on its own
// ground from public facts — the ground its name says, an exit for every way travelled, each feature toward its bearing).
//   node dev/sabotage-771-place-sheet.js
var sabotage = require("./sabotage.js");
var P = "FAIL #771 ", CMD = ["node", ["dev/tests-771-place-sheet.js"]];
var T1 = P + "the tables name only what the library draws, and no noun stands in two rows",
  T2 = P + "the ground is what the place's own name says: its head noun, a way wearing the ground it runs through",
  T3 = P + "a plain observed feature may say the ground; a NAME elsewhere, or a report, never does",
  T4 = P + "no ground known: the pin sheet stays — the engine never guesses a ground",
  T5 = P + "the recipe: features in the order disclosed, each toward its bearing; a plain observed noun picks its mark",
  T6 = P + "a NAME, a report and a long label: the plain mark, a ring, a cut — never a type from a name's last word",
  T7 = P + "what has no direction is listed, never drawn; the ground itself and an exit's own place are not pins",
  T8 = P + "a way whose direction nobody stated is dotted, and its two ends agree: onward lies south, the way back north",
  T9 = P + "the story states a way's direction: the exit lies along it, solid, and the far end is its opposite",
  T10 = P + "a place inside another has the way back out; the place around it opens it from its pin, or lists it",
  T11 = P + "an exit or a feature added later moves nothing that was drawn, and two draws are one document",
  T12 = P + "the card of a drawn thing: where and when it was disclosed; of a listed one, that its position is not established",
  T13 = P + "only public facts are read: a private description, kind or proposal changes no byte of the sheet",
  T14 = P + "a drawing the library refuses is said once, and the pin sheet stands",
  T15 = P + "the campaign switch: atlas.drawn === false keeps every place a pin sheet, and survives a save";
var sheet = [
  { label: "a nested place's parent is the world place", find: "return s.length<2?null:(s.length<3?s[0]:s[0]+\"|\"+atlasPathJoin(s.slice(1,-1)));}", replace: "return s.length<2?null:s[0];}", mustFail: T10 },
  { label: "a nested sheet is titled by its whole path", find: "title:atlasSheetLeaf(place.container)||place.name,site:{exits:", replace: "title:place.name,site:{exits:", mustFail: T10 },
  { label: "the sheet is the zone's oblong", find: "width:ATLAS_SHEET_SIZE,height:ATLAS_SHEET_SIZE,terrain:terrain,", replace: "terrain:terrain,", mustFail: T11 },
  { label: "a ground the library does not draw", find: '{terrain:"desert",nouns:["desert",', replace: '{terrain:"tundra",nouns:["desert",', mustFail: T1 },
  { label: "a mark the library does not draw", find: '{kind:"cairn",nouns:["cairn"]}', replace: '{kind:"heap",nouns:["cairn"]}', mustFail: T1 },
  { label: "the first word decides the ground", find: 'return p[p.length-1]||"";', replace: 'return p[0]||"";', mustFail: T2 },
  { label: "an \"of\" tail is the head noun", find: '.replace(/ of .*$/,"")', replace: "", mustFail: T2 },
  { label: "a mire is no ground", find: '"fens","mire","mires",', replace: '"fens","mires",', mustFail: T2 },
  { label: "a way wears no ground", find: "if(ATLAS_SHEET_WAY_NOUNS.indexOf(atlasSheetNoun(name))>=0){", replace: "if(false){", mustFail: T2 },
  { label: "any place wears a ground word in its name", find: "if(ATLAS_SHEET_WAY_NOUNS.indexOf(atlasSheetNoun(name))>=0){", replace: "if(true){", mustFail: T2 },
  { label: "a named place elsewhere lends its ground", find: 'f=features[i];if(f.mode!=="observed"||atlasPublicLandscapeNamed(f.label))continue;row=', replace: 'f=features[i];if(f.mode!=="observed")continue;row=', mustFail: T3 },
  { label: "hearsay draws the ground", find: 'f=features[i];if(f.mode!=="observed"||atlasPublicLandscapeNamed(f.label))continue;row=', replace: "f=features[i];if(atlasPublicLandscapeNamed(f.label))continue;row=", mustFail: T3 },
  { label: "an unknown ground is guessed", find: "var kind=atlasSheetKind(place,features),terrain=", replace: "var kind=atlasSheetKind(place,features)||{draws:\"wild\",terrain:\"heath\"},terrain=", mustFail: T4 },
  { label: "features are handed over in id order", find: "return (ta-tb)||(a.id<b.id?-1:a.id>b.id?1:0);", replace: "return (a.id<b.id?-1:a.id>b.id?1:0);", mustFail: T5 },
  { label: "every thing is the plain mark", find: 'kind:row?row.kind:"custom",', replace: 'kind:"custom",', mustFail: T5 },
  { label: "the sheet is drawn from the campaign's own seed", find: 'params:{seed:place.id+"/sheet",', replace: "params:{seed:place.id,", mustFail: T5 },
  { label: "a name is typed by its last word", find: ':(f.mode==="observed"&&!atlasPublicLandscapeNamed(f.label)?atlasSheetRow(ATLAS_SHEET_KINDS,f.label):null);', replace: ':(f.mode==="observed"?atlasSheetRow(ATLAS_SHEET_KINDS,f.label):null);', mustFail: T6 },
  { label: "a report is drawn as the thing", find: ':(f.mode==="observed"&&!atlasPublicLandscapeNamed(f.label)?atlasSheetRow(', replace: ":(!atlasPublicLandscapeNamed(f.label)?atlasSheetRow(", mustFail: T6 },
  { label: "a long label is handed over whole", find: "kind:row?row.kind:\"custom\",name:atlasSheetCut(f.label,ATLAS_SHEET_NAME_MAX),", replace: "kind:row?row.kind:\"custom\",name:f.label,", mustFail: T6 },
  { label: "the ground itself is pinned", find: "    if(atlasSheetIsGround(terrain,f.label))continue;", replace: "", mustFail: T7 },
  { label: "another ground's noun is taken for this one's", find: "if(ATLAS_SHEET_GROUNDS[i].terrain===terrain)return ATLAS_SHEET_GROUNDS[i].nouns.indexOf(p)>=0;", replace: "if(ATLAS_SHEET_GROUNDS[i].nouns.indexOf(p)>=0)return true;", mustFail: T7 },
  { label: "a named fen is taken for the ground", find: "if(!p||p.indexOf(\" \")>=0||atlasPublicLandscapeNamed(label))return false;\n  for(i=0;i<ATLAS_SHEET_GROUNDS.length;i++)", replace: "if(!p||p.indexOf(\" \")>=0)return false;\n  for(i=0;i<ATLAS_SHEET_GROUNDS.length;i++)", mustFail: T7 },
  { label: "the place an exit leads to is pinned too", find: "    if(isWay[f.id])continue;/* the exit says it */", replace: "", mustFail: T7 },
  { label: "an exit a feature names keeps a second id", find: "return {id:named?named.id:x.id,key:x.key,", replace: "return {id:x.id,key:x.key,", mustFail: T9 },
  { label: "a thing with no direction is dropped", find: "    if(f.bearing===\"unknown\"){atlasSheetListAdd(list,{id:f.id,name:atlasSheetCut(f.label,ATLAS_SHEET_LIST_NAME_MAX),mode:f.mode});continue;}\n    /* #809:", replace: "    if(f.bearing===\"unknown\"){continue;}\n    /* #809:", mustFail: T7 },
  { label: "a place inside is not listed", find: "atlasSheetListAdd(list,{id:inside[i].id,name:atlasSheetCut(inside[i].name,ATLAS_SHEET_LIST_NAME_MAX),mode:\"observed\"});\n  return {draws:\"wild\",", replace: "void 0;\n  return {draws:\"wild\",", mustFail: T7 },
  { label: "an unstated way is drawn as stated", find: "sure:w.sure===false?false:!!w.bearing,bearing:w.bearing};", replace: "sure:true,bearing:w.bearing};", mustFail: T8 },
  { label: "both ends of an unstated way lie south", find: 'lean:l.a===k?"S":"N",', replace: 'lean:"S",', mustFail: T8 },
  { label: "an unstated way ignores its lean", find: "    if(!e.bearing&&w.lean&&!used[w.lean])e.bearing=w.lean;", replace: "", mustFail: T8 },
  { label: "an unstated way takes the edge a way before it already holds", find: "    used[e.bearing]=true;\n    exits.push(e);", replace: "    exits.push(e);", mustFail: T8 },
  { label: "A3: a way stated later takes a dotted way's edge and the dotted way moves (every stated bearing reserved up front)", find: "  for(i=0;i<ways.length;i++){\n    w=ways[i];\n    if(exits.length>=ATLAS_SHEET_EXIT_CAP)", replace: "  for(i=0;i<ways.length;i++)if(ways[i].bearing)used[ways[i].bearing]=true;\n  for(i=0;i<ways.length;i++){\n    w=ways[i];\n    if(exits.length>=ATLAS_SHEET_EXIT_CAP)", mustFail: P + "A3: a way stated later in the direction a dotted way already holds is drawn beside it, and the dotted way does not move" },
  { label: "two unstated ways share an edge", find: "    used[e.bearing]=true;", replace: "", mustFail: T8 },
  { label: "the far end lies the same way", find: "bearing:l.bearing?(l.a===k?l.bearing:ATLAS_JOURNEY_OPPOSITE[l.bearing]):null,", replace: "bearing:l.bearing?l.bearing:null,", mustFail: T9 },
  { label: "a stated direction is dropped", find: "bearing:l.bearing?(l.a===k?l.bearing:ATLAS_JOURNEY_OPPOSITE[l.bearing]):null,", replace: "bearing:null,", mustFail: T9 },
  { label: "the way back out lies the way the place lies", find: "leaf&&atlasKnowledgeFold(p[i].label)===leaf)b=ATLAS_JOURNEY_OPPOSITE[p[i].bearing];", replace: "leaf&&atlasKnowledgeFold(p[i].label)===leaf)b=p[i].bearing;", mustFail: T10 },
  { label: "a place inside has no way out", find: '    out.push({key:parent,name:atlasSheetLeaf(parent),bearing:b,lean:"S",to:sheetOf(parent)});', replace: "", mustFail: T10 },
  { label: "the way out opens nothing", find: 'bearing:b,lean:"S",to:sheetOf(parent)});', replace: 'bearing:b,lean:"S",to:null});', mustFail: T10 },
  { label: "a place a feature names is listed as well", find: "    if(!named)out.push({id:\"in-\"+(out.length+1),", replace: "    out.push({id:\"in-\"+(out.length+1),", mustFail: T10 },
  { label: "a place two levels down is listed here", find: "if(atlasSheetParent(r.container)!==place.container)continue;", replace: 'if(r.container.indexOf(place.container+"|")!==0)continue;', mustFail: T10 },
  { label: "the document carries its timing", find: "ATLAS_SHEET_DRAWS[recipe.draws].timings.forEach(function(k){delete doc.stats[k];});", replace: "void 0;", mustFail: T11 },
  { label: "a refusal is said at every draw", find: "  if(_atlasSheetSaid===key)return;_atlasSheetSaid=key;", replace: "", mustFail: T14 },
  { label: "a refusal is swallowed", find: '  atlasProblem(where+" (the pin sheet is shown instead)",e);', replace: "", mustFail: T14 }
];
var pub = [
  { label: "a den two steps down opens from the place around its parent", find: "if(atlasSheetParent(r.container)===place.container&&atlasKnowledgeFold(atlasSheetLeaf(r.container))===want)return r.id;", replace: 'if(r.container.indexOf(place.container+"|")===0&&atlasKnowledgeFold(atlasSheetLeaf(r.container))===want)return r.id;', mustFail: T10 },
  { label: "the party stands at the pin sheet's middle on a drawn sheet", find: "{x:at[0],y:at[1],exact:false,", replace: "{x:400,y:275,exact:false,", mustFail: T12 },
  { label: "the campaign switch is ignored", find: "  sheet=A.drawn===false?null:atlasSheetOf(A,place,p.features);", replace: "  sheet=atlasSheetOf(A,place,p.features);", mustFail: T15 },
  { label: "the place is never drawn", find: "  doc=atlasSheetDoc(place,sheet)||TnDMaps.schematic(spec);", replace: "  doc=TnDMaps.schematic(spec);", mustFail: T8 },
  { label: "a new exit does not redraw the sheet", find: "p,landscape,sheet?sheet.params:null]);", replace: "p,landscape]);", mustFail: T11 },
  { label: "an exit has no card", find: "  if(sheet)for(i=0;i<sheet.ways.length;i++)if(sheet.ways[i].id===target.id&&!sheet.ways[i].feature){", replace: "  if(false)for(i=0;i<sheet.ways.length;i++)if(sheet.ways[i].id===target.id&&!sheet.ways[i].feature){", mustFail: T10 },
  { label: "a feature that is an exit opens nothing", find: "opens:atlasPublicChildSheet(A,place,f.label)||(w?w.to:null),", replace: "opens:atlasPublicChildSheet(A,place,f.label),", mustFail: T9 },
  { label: "a feature that is an exit has no point", find: "||(doc.portals||[]).filter(function(x){return x.id===drawn;})[0];", replace: ";", mustFail: T9 },
  { label: "an exit's card opens nothing", find: 'so the way is drawn dotted."),opens:w.to,', replace: 'so the way is drawn dotted."),opens:null,', mustFail: T10 },
  { label: "the exit's card gives the bare letter", find: '"The party travelled this way. It leads "+ATLAS_KNOWLEDGE_DIRECTIONS[w.bearing]+"."', replace: '"The party travelled this way. It leads "+w.bearing+"."', mustFail: T10 },
  { label: "a place inside has no card", find: "  if(sheet)for(i=0;i<sheet.inside.length;i++)if(sheet.inside[i].id===target.id){", replace: "  if(false)for(i=0;i<sheet.inside.length;i++)if(sheet.inside[i].id===target.id){", mustFail: T10 },
  { label: "a listed thing's card crashes for want of a point", find: "return {id:f.id,x:t?t.x:stand[0],y:t?t.y:stand[1],title:f.label,", replace: "return {id:f.id,x:t.x,y:t.y,title:f.label,", mustFail: T12 }
];
var failed = sabotage.prove({ file: "atlas-public-sheet.js", command: CMD, only: P, cases: sheet });
if (!failed) failed = sabotage.prove({ file: "atlas-public.js", command: CMD, only: P, cases: pub });
/* audit A3 review: the vendored library lays two exits of one bearing apart on a corner too (TnD Maps 0.28.1). The mutation
   takes its alternative slides away, which is the library as it was: a second exit on a diagonal lands on the first. */
if (!failed) failed = sabotage.prove({ file: "tndmaps.js", command: CMD, only: P, cases: [
  { label: "A3: on a corner a second way is drawn on top of the first (the library before 0.28.1)", find: "for (m = 1; m <= 9; m++) { slides.push(-m / 3); slides.push(m / 3); }", replace: "", mustFail: P + "A3: a way stated later in the direction a dotted way already holds is drawn beside it, and the dotted way does not move" }
] });
process.exit(failed ? 1 : 0);
