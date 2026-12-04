// dev/sabotage-806-module-map-ways.js — proves the guards of step 0 of the game side of a module's map (#806,
// DOC/DESIGN_806_module_maps_in_play.md section 9): a way with no stated direction leaves each sheet where the region
// drew it and is drawn as any other way (#824), while the plan still says the text did not state it; the way out of a place inside open country is where its parent's
// sheet set it, turned round; the game's sheet recipe lets a way say so; and the checker says a way into a cave that
// no entrance leads to. Each clause plants one regression and runs its own test.
//   node dev/sabotage-806-module-map-ways.js
var sabotage = require("./sabotage.js");
var P = "FAIL #806 map layout ", CMD = ["node", ["dev/tests-806-module-map-layout.js"]];
var W1 = P + "a way with no stated direction takes the direction the region drew, on both sheets, and is drawn as any other way",
  W2 = P + "the way out of a place inside open country is where its parent's sheet set it, turned round, whatever the order of the rows",
  R1 = P + "the game's sheet recipe: a way may be set at a direction and still say the direction is not the story's own; a way of the story's is read as before";
var PC = "FAIL #806 module map ", CMDC = ["node", ["dev/tests-806-module-map.js"]],
  C1 = PC + "a way into a cave that no entrance leads to is said: the map cannot show which way in the party came by";
var layout = [
  { label: "a way with no stated direction is given none", find: "if(!stated&&parent===null&&spots[id]&&spots[far])d=T.geom.bearing(spots[id].at,spots[far].at).name;", replace: "", mustFail: W1 },
  { label: "the region's direction is read from the far end", find: "d=T.geom.bearing(spots[id].at,spots[far].at).name;", replace: "d=T.geom.bearing(spots[far].at,spots[id].at).name;", mustFail: W1 },
  { label: "a direction the layout drew is called the text's own", find: "bearing:d,sure:d!==null,stated:stated,lean:null,", replace: "bearing:d,sure:d!==null,stated:true,lean:null,", mustFail: W1 },
  { label: "a direction the text states is called the layout's", find: "bearing:d,sure:d!==null,stated:stated,lean:null,", replace: "bearing:d,sure:d!==null,stated:false,lean:null,", mustFail: W1 },
  { label: "a way with the map's direction is drawn dotted on its sheet (#824)", find: "bearing:d,sure:d!==null,stated:stated,lean:null,", replace: "bearing:d,sure:stated,stated:stated,lean:null,", mustFail: W1 },
  { label: "the plan does not say which ways the text states", find: "return {id:x.id,to:x.name,bearing:x.bearing,stated:x.stated===true};});", replace: "return {id:x.id,to:x.name,bearing:x.bearing,stated:true};});", mustFail: W1 },
  { label: "the way out of a place inside does not read its parent's sheet", find: "mark=dirsOf(parent).bearingOf[id];if(mark)back=OPP[mark];", replace: "mark=null;", mustFail: W2 },
  { label: "the way out of a place inside leads the way the place lies", find: "mark=dirsOf(parent).bearingOf[id];if(mark)back=OPP[mark];", replace: "mark=dirsOf(parent).bearingOf[id];if(mark)back=mark;", mustFail: W2 },
  { label: "the way out the layout drew is called the text's own", find: "bearing:back,sure:back!==null,stated:backStated,lean:null,", replace: "bearing:back,sure:back!==null,stated:true,lean:null,", mustFail: W2 },
  { label: "a way in the author states is not called the text's own", find: "if(stated){back=d;backStated=true;}", replace: "if(stated){back=d;}", mustFail: W2 }
];
var recipe = [
  { label: "the recipe calls every way with a direction sure", find: "sure:w.sure===false?false:!!w.bearing,bearing:w.bearing};", replace: "sure:!!w.bearing,bearing:w.bearing};", mustFail: R1 },
  { label: "the recipe drops what a way says of its direction", find: "bearing:x.bearing,sure:x.sure,lean:x.lean,", replace: "bearing:x.bearing,lean:x.lean,", mustFail: R1 },
  { label: "the recipe calls a way of the story's unsure when it has a direction", find: "sure:w.sure===false?false:!!w.bearing,bearing:w.bearing};", replace: "sure:w.sure===true,bearing:w.bearing};", mustFail: R1 }
];
var checker = [
  { label: "a way into a cave that no entrance leads to is not said", find: "if(door)for(j=0;j<lists.ways.length;j++){", replace: "if(false)for(j=0;j<lists.ways.length;j++){", mustFail: C1 },
  { label: "the way to a place inside the cave is asked an entrance", find: "if(!q||places[q].inside===id)continue;", replace: "if(!q)continue;", mustFail: C1 },
  { label: "an entrance that leads elsewhere answers for the way", find: "things[x].entrance===true&&things[x].leads===q;", replace: "things[x].entrance===true&&!!things[x].leads;", mustFail: C1 },
  { label: "the warning refuses the map", find: 'warn(id,"No entrance of \\""+places[id].name', replace: 'bad(id,"No entrance of \\""+places[id].name', mustFail: C1 },
  { label: "the warning names the cave for the place the way comes from", find: '+"\\" leads to \\""+places[q].name+"\\". The map cannot show', replace: '+"\\" leads to \\""+places[id].name+"\\". The map cannot show', mustFail: C1 }
];
var failed = sabotage.prove({ file: "module-map-layout.js", command: CMD, only: P, cases: layout });
failed += sabotage.prove({ file: "atlas-public-sheet.js", command: CMD, only: P, cases: recipe });
failed += sabotage.prove({ file: "module-map.js", command: CMDC, only: PC, cases: checker });
process.exit(failed ? 1 : 0);
