// dev/sabotage-806-module-map-draft.js — proves the guards on the draft of a module's map (#806 step 4): what the
// request says and never asks, the reading of a reply whole or not at all, names turned into ids, a loose name left out
// and said, and the merge that never replaces an author's row. Each clause plants one regression and runs its own test.
//   node dev/sabotage-806-module-map-draft.js
var sabotage = require("./sabotage.js");
var P = "FAIL #806 map draft ", CMD = ["node", ["dev/tests-806-module-map-draft.js"]];
var D1 = P + "the request holds the module's words, every rule of extraction and the five fixes; it never asks for a mark",
  D2 = P + "the three replies real models gave are read whole: accepted, in ids, every row the draft's, nothing approved or marked",
  D3 = P + "a reply wrapped in a fence is read and said; an empty, cut or shapeless reply is refused in words",
  D4 = P + "a draft with one problem is refused whole, the reader's or the checker's, and nothing is written",
  D5 = P + "names become ids: near, leads and joins; a name that points at nothing is left out and said, never guessed",
  D6 = P + "a draft onto an existing map: ids stay, an author's row is never replaced, a stale drafted row goes, a place never does",
  D7 = P + "an author's region and an author's place keep their own values; reading never writes on the map it was given",
  D8 = P + "portable: the file names nothing but ModuleMap, is plain ASCII and ES5, and loads in Node";
var STALE = "if(!authored(list[n])&&keep.indexOf(list[n])<0){counts.removed++;list.splice(n,1);}";
var cases = [
  { label: "any number of locations is drafted", find: "if(locs.length>MAX_PLACES)throw new Error(", replace: "if(false)throw new Error(", mustFail: D1 },
  { label: "a blueprint with no locations is drafted anyway", find: "if(!locs.length)throw new Error(", replace: "if(false)throw new Error(", mustFail: D1 },
  { label: "the characters are not named in the request", find: '(chars.length?" These names are CHARACTERS, never things: "+chars.join(", ")+".":"")', replace: '""', mustFail: D1 },
  { label: "a creature is not named as a character", find: '.concat(names(bp.creatures,"name"))', replace: "", mustFail: D1 },
  { label: "a way with no direction is not asked for", find: "A way with no stated direction is still wanted: give it with bearing null. ", replace: "", mustFail: D1 },
  { label: "the region's fields may not be left empty", find: "Give null for a field the text does not show, and quote the words that show the rest.", replace: "Quote the words that show it.", mustFail: D1 },
  { label: "another word for a way is not matched", find: "The text may name a way in other words than the declared place it leads to", replace: "The text names a way by the declared place it leads to", mustFail: D1 },
  { label: "the draft is asked for a mark", find: 'L.push("   - Everywhere else: entrance false, leads null, joins [].");', replace: 'L.push("   - Everywhere else: entrance false, leads null, joins []. known: arrival when it is seen on arrival.");', mustFail: D1 },
  { label: "a place's paragraph is left out of the request", find: 'L.push("## "+locs[i].name);L.push(typeof locs[i].description==="string"?locs[i].description:"");', replace: 'L.push("## "+locs[i].name);', mustFail: D1 },
  { label: "the request's lists are not the format's", find: 'M.GROUNDS.join("|")', replace: '"forest|marsh"', mustFail: D1 },
  { label: "a draft approves itself", find: "    return {ok:true,map:map,problems:[],notes:notes,counts:counts,check:check};", replace: "    map.approved=M.key(map);return {ok:true,map:map,problems:[],notes:notes,counts:counts,check:check};", mustFail: D2 },
  { label: "a draft sets a known mark", find: "if(dt.entrance===true)trow.entrance=true;", replace: 'if(dt.entrance===true)trow.entrance=true;trow.known="arrival";', mustFail: D2 },
  { label: "reading writes the map onto the blueprint", find: "    if(problems.length)return refused();\n    var probe={};", replace: "    bp.moduleMap=map;if(problems.length)return refused();\n    var probe={};", mustFail: D2 },
  { label: "a drafted row carries no quote", find: 'function src(q){return {by:"draft",quote:typeof q==="string"?q:""};}', replace: 'function src(q){return {by:"author"};}', mustFail: D2 },
  { label: "the host's seed is not used", find: 'M.empty(opts&&opts.seed!==undefined?opts.seed:"")', replace: 'M.empty("")', mustFail: D2 },
  { label: "an empty region field is written as a value", find: "if(!blank(DR[f])){R[f]=DR[f];any=true;}", replace: "R[f]=DR[f];any=true;", mustFail: D2 },
  { label: "a wrapped reply is not said", find: "if(parsed.wrapped)notes.push(", replace: "if(false)notes.push(", mustFail: D3 },
  { label: "a cut reply is read as an empty draft", find: 'catch(e){throw new Error("The model\'s reply is not complete JSON (it may have been cut short): "+e.message);}', replace: "catch(e){obj={places:[],ways:[],things:[]};}", mustFail: D3 },
  { label: "something that is not a list is read as empty", find: 'else{bad("The draft\'s "+n+" is not a list.");lists[n]=[];}', replace: "else{lists[n]=[];}", mustFail: D3 },
  { label: "an empty reply is not refused", find: 'if(typeof text!=="string"||!text.trim())throw new Error("The model\'s reply is empty.");', replace: 'if(typeof text!=="string"||!text.trim())text="{\\"places\\":[],\\"ways\\":[],\\"things\\":[]}";', mustFail: D3 },
  { label: "a place that is no location is dropped in silence", find: 'if(!locSet[dp.name]){bad("The draft names a place that is not a location: \\""+dp.name+"\\".");continue;}', replace: "if(!locSet[dp.name])continue;", mustFail: D4 },
  { label: "a place stated twice is taken", find: 'if(drafted[dp.name]){bad("The draft states the place \\""+dp.name+"\\" twice.");continue;}', replace: "", mustFail: D4 },
  { label: "a way stated twice is taken", find: 'if(pair[pk]){bad("The draft states the way between \\""+dw.from+"\\" and \\""+dw.to+"\\" twice.");continue;}', replace: "", mustFail: D4 },
  { label: "a thing stated twice is taken", find: 'if(thingKey[tk]){bad("The draft states the thing \\""+dt.name+"\\" in \\""+dt.place+"\\" twice.");continue;}', replace: "", mustFail: D4 },
  { label: "a place inside nothing known is taken as outside", find: 'if(!placeId[d.inside]){bad("The draft puts \\""+l.name+"\\" inside \\""+d.inside+"\\", which is not a place on the map.");return;}', replace: "if(!placeId[d.inside])return;", mustFail: D4 },
  { label: "the checker is not asked", find: "    if(!check.ok){problems=check.problems.slice();return refused(check);}\n", replace: "", mustFail: D4 },
  { label: "a refused draft still hands back a map", find: "function refused(check){return {ok:false,map:null,", replace: "function refused(check){return {ok:false,map:map||null,", mustFail: D4 },
  { label: "a loose near is left out and not said", find: 'if(id&&id!==t.id)t.near=id;else notes.push("Left out: "+what+" is said to be near', replace: 'if(id&&id!==t.id)t.near=id;else String("Left out: "+what+" is said to be near', mustFail: D5 },
  { label: "a thing is set near itself", find: "if(id&&id!==t.id)t.near=id;", replace: "if(id)t.near=id;", mustFail: D5 },
  { label: "a thing that is no entrance leads somewhere", find: "if(id&&t.entrance===true&&id!==t.place)t.leads=id;", replace: "if(id&&id!==t.place)t.leads=id;", mustFail: D5 },
  { label: "a join to a place outside is kept", find: "&&(!inner||inner.inside===t.place))list.push(jid);", replace: ")list.push(jid);", mustFail: D5 },
  { label: "a join stated from both ends is kept twice", find: "t.joins=t.joins.filter(function(jid){var jk=pairKey(t.id,jid);if(joined[jk])return false;joined[jk]=1;return true;});", replace: "", mustFail: D5 },
  { label: "an entrance is not written", find: "if(dt.entrance===true)trow.entrance=true;", replace: "", mustFail: D5 },
  { label: "a redraft hands a row a new id", find: "row.id=old.id;if(!blank(old.known)", replace: "row.id=M.newId(map);if(!blank(old.known)", mustFail: D6 },
  { label: "an author's row is replaced by the draft", find: "if(authored(old)){if(!same(old,row))counts.kept++;return old;}", replace: "", mustFail: D6 },
  { label: "the author's mark is lost on a redraft", find: "if(!blank(old.known)&&blank(row.known))row.known=old.known;", replace: "", mustFail: D6 },
  { label: "a drafted row the draft no longer states stays", find: "if(!authored(list[n])&&keep.indexOf(list[n])<0)list.splice(n,1);", replace: "if(false)list.splice(n,1);", mustFail: D6 },
  { label: "an author's row goes with the stale ones", find: "if(!authored(list[n])&&keep.indexOf(list[n])<0)list.splice(n,1);", replace: "if(keep.indexOf(list[n])<0)list.splice(n,1);", mustFail: D6 },
  { label: "a later draft's places are left at the end", find: "return (order[a.name]===undefined?1e9:order[a.name])-(order[b.name]===undefined?1e9:order[b.name]);", replace: "return 0;", mustFail: D6 },
  { label: "a join to a thing that is gone is left dangling", find: "t.joins=t.joins.filter(function(jid){return !!live[jid];});", replace: "", mustFail: D6 },
  { label: "a near to a thing that is gone is left dangling", find: "if(!blank(t.near)&&!live[t.near]){delete t.near;", replace: "if(false){delete t.near;", mustFail: D6 },
  { label: "an unchanged row is counted as changed", find: "if(!oldBy[r.id])counts.added++;else if(same(oldBy[r.id],r))counts.same++;else counts.changed++;", replace: "if(!oldBy[r.id])counts.added++;else counts.changed++;", mustFail: D6 },
  { label: "an author's region is replaced by the draft", find: "else if(authored(map.region)){if(isObj(D.region))counts.kept++;}", replace: "else if(false){}", mustFail: D7 },
  { label: "reading edits the map it was given", find: "var map=isObj(bp.moduleMap)?copy(bp.moduleMap):M.empty(", replace: "var map=isObj(bp.moduleMap)?bp.moduleMap:M.empty(", mustFail: D7 },
  { label: "the file names the game's state", find: 'function isObj(v){return !!v&&typeof v==="object"&&!Array.isArray(v);}', replace: 'function isObj(v){return !!v&&typeof v==="object"&&!Array.isArray(v);}var noted=typeof worldState;', mustFail: D8 },
  { label: "the file does not load in Node", find: 'if(typeof module!=="undefined"&&module.exports)module.exports=ModuleMapDraft;', replace: "", mustFail: D8 }
];
var failed = sabotage.prove({ file: "module-map-draft.js", command: CMD, only: P, cases: cases });
process.exit(failed ? 1 : 0);
