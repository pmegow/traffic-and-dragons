// dev/sabotage-824-way-direction-from-map.js — proves the guards on A WAY WITH NO STATED DIRECTION TAKES IT FROM THE MAP
// (#824): on the Designer's region, on a place's sheet, on the way back out of a place inside open country, and on the
// player's region and sheet in play, such a way is drawn as a way; and the plan still says what the text itself stated.
// Each clause plants one regression (mostly the old dotted rule) and runs its own test.
//   node dev/sabotage-824-way-direction-from-map.js
var sabotage = require("./sabotage.js");
var P = "FAIL #824 way direction ", CMD = ["node", ["dev/tests-824-way-direction-from-map.js"]];
var REGION = P + "the Designer's region: a way with no stated direction is drawn as a way, and every way between two set places is",
  SHEET = P + "the road's sheet and the mine's: the way leaves by the direction the map has, drawn as a way, and the plan still says the text did not state it",
  BACK = P + "the way out of a place inside open country has the direction its parent's sheet gives it, and is drawn as a way",
  PLAY = P + "in play: the party travels the road to the mine, and the player's region and the road's sheet draw that way as a way";
var layout = [
  { label: "the Designer's region draws an unstated way dotted", find: "links.push({id:w.id,from:w.from,to:w.to,sure:true});}", replace: "links.push({id:w.id,from:w.from,to:w.to,sure:!blank(w.bearing)});}", mustFail: REGION },
  { label: "a sheet draws a way with the map's direction dotted", find: "bearing:d,sure:d!==null,stated:stated,lean:null,", replace: "bearing:d,sure:stated,stated:stated,lean:null,", mustFail: SHEET },
  { label: "the plan calls the map's direction the text's own", find: "bearing:d,sure:d!==null,stated:stated,lean:null,", replace: "bearing:d,sure:d!==null,stated:true,lean:null,", mustFail: SHEET },
  { label: "the plan calls no way the text's own", find: "stated:x.stated===true};});", replace: "stated:false};});", mustFail: SHEET },
  { label: "the way back out is drawn dotted", find: "bearing:back,sure:back!==null,stated:backStated,lean:null,", replace: "bearing:back,sure:backStated,stated:backStated,lean:null,", mustFail: BACK },
  { label: "the way back out is called the text's own", find: "bearing:back,sure:back!==null,stated:backStated,lean:null,", replace: "bearing:back,sure:back!==null,stated:true,lean:null,", mustFail: BACK }
];
var play = [
  { label: "the player's region draws an unstated way dotted", find: "b:K.keyOf[w.to],stated:true/* #824", replace: "b:K.keyOf[w.to],stated:!(w.bearing===undefined||w.bearing===null)/* #824", mustFail: PLAY }
];
var failed = sabotage.prove({ file: "module-map-layout.js", command: CMD, only: P, cases: layout });
failed += sabotage.prove({ file: "module-map-play.js", command: CMD, only: P, cases: play });
process.exit(failed ? 1 : 0);
