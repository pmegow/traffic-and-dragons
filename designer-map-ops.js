// designer-map-ops.js — WHAT THE DESIGNER'S AI ASSISTANT MAY DO TO A MODULE'S MAP (#826, owner 2026-12-03: asked to make
// The Old Mine Road lead to The Down Below, the assistant rewrote two descriptions, said the connection was now clear,
// and the map did not change. "Ideally the AI assistant CAN change the map").
// Portable: names ModuleMap and nothing else. No model, no page, no file.
//   DesignerMapOps.says            the words the assistant is sent: the operations and their fields
//   DesignerMapOps.prepare(bp,ops) -> {map, changes:[{label, before, after}]}: the operations applied IN ORDER to a COPY
//                                  of the blueprint's map, then the whole map checked by ModuleMap.check against bp.
//                                  One problem refuses everything, with every reason; nothing is written on bp.
//   DesignerMapOps.into(bp,ops)    the same, and the map that passed is put on bp (the assistant's candidate copy)
//   DesignerMapOps.saysFor(bp)     `says` for a blueprint that has a map; for one that has none, that it has none
// A row an operation changes becomes the author's (it carries no quote), as a row edited by hand does; a mark of what
// the player knows changes no fact and leaves the row's source alone. A place is named by its exact name or its id; a
// thing by its name within its place, or its id. The map then waits for the author's approval: its key changed.
(function(root){
  var M=typeof ModuleMap!=="undefined"?ModuleMap:(typeof require==="function"?require("./module-map.js"):null);
  var OPS_MAX=40,OPP={N:"S",NE:"SW",E:"W",SE:"NW",S:"N",SW:"NE",W:"E",NW:"SE"};
  var FIELDS={
    way:"op from to direction known",
    removeWay:"op from to",
    thing:"op place name rename direction beside known entrance opensOnto joins",
    removeThing:"op place name",
    place:"op name kind ground form inside"
  };
  var says="MAP OPERATIONS (the module's map is the blueprint's moduleMap; it is changed ONLY by these, never by a patch, and a changed description changes no map). Return them in \"map\": [], at most "+OPS_MAX+", applied in order. A place is named by its exact name; a thing by its name within its place. "
    +"{\"op\":\"way\",\"from\":place,\"to\":place,\"direction\":bearing,\"known\":known} sets the way between two places, adding it when there is none; direction is the way's direction from `from` (one of "+M.BEARINGS.join(", ")+", or \"\" for none: the layout then chooses). "
    +"{\"op\":\"removeWay\",\"from\":place,\"to\":place}. "
    +"{\"op\":\"thing\",\"place\":place,\"name\":thing,\"rename\":text,\"direction\":bearing,\"beside\":thing or place,\"known\":known,\"entrance\":true/false,\"opensOnto\":place,\"joins\":[things]} sets a thing of a place, adding it when the place has none of that name; entrance, opensOnto and joins are for a cave or a building only (an entrance is a way in from outside, opensOnto the place it opens onto, joins the chambers it is joined to; joins replaces the list). "
    +"{\"op\":\"removeThing\",\"place\":place,\"name\":thing}. "
    +"{\"op\":\"place\",\"name\":place,\"kind\":one of "+M.KINDS.join(", ")+",\"ground\":one of "+M.GROUNDS.join(", ")+" or \"\",\"form\":one of "+M.FORMS.join(", ")+" or \"\" (a settlement only),\"inside\":place or \"\"} changes a place the map already has. A place cannot be added or removed here: a place is a location, so add the location and tell the author to draft the map again. "
    +"known is \"\" (hidden until the story reveals it), \"arrival\" (seen on arrival) or \"common\" (commonly known). Leave out every field you do not mean to change. The whole map is checked after the operations and refused whole if it has a problem. After they are applied the author must approve the map again; say so.";
  function blank(v){return v===undefined||v===null||v==="";}
  function own(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
  function copy(v){return JSON.parse(JSON.stringify(v));}
  function mine(row){row.src={by:"author"};}
  function put(row,field,value){if(blank(value))delete row[field];else row[field]=value;}
  function quoted(s){return "“"+s+"”";}
  function prepare(bp,ops){
    if(!M)throw new Error("The map's checker is not loaded.");
    if(!Array.isArray(ops)||!ops.length)throw new Error("No map operation was given.");
    if(ops.length>OPS_MAX)throw new Error("A proposal may hold at most "+OPS_MAX+" map operations.");
    var src=bp&&bp.moduleMap;
    if(!src||typeof src!=="object"||!Array.isArray(src.places)||!Array.isArray(src.ways)||!Array.isArray(src.things))throw new Error("This blueprint has no map to change. Draft the map in the Maps tab first.");
    var m=copy(src),changes=[];
    function place(ref,what){
      if(typeof ref!=="string"||!ref.trim())throw new Error(what+" must name a place.");
      var f=M.fold(ref),hits=m.places.filter(function(p){return p.id===ref||M.fold(p.name)===f;});
      if(hits.length!==1)throw new Error(what+": the map has "+(hits.length?"more than one place":"no place")+" named "+quoted(ref)+".");
      return hits[0];
    }
    function thingIn(p,ref){
      var f=M.fold(ref),hits=m.things.filter(function(t){return t.place===p.id&&(t.id===ref||M.fold(t.name)===f);});
      if(hits.length>1)throw new Error(quoted(p.name)+" has more than one thing named "+quoted(ref)+".");
      return hits[0]||null;
    }
    function wayOf(a,b){for(var i=0;i<m.ways.length;i++)if((m.ways[i].from===a.id&&m.ways[i].to===b.id)||(m.ways[i].from===b.id&&m.ways[i].to===a.id))return m.ways[i];return null;}
    function nameOf(id){for(var i=0;i<m.places.length;i++)if(m.places[i].id===id)return m.places[i].name;for(i=0;i<m.things.length;i++)if(m.things[i].id===id)return m.things[i].name;return id;}
    function knownSays(v){return v==="arrival"?"seen on arrival":v==="common"?"commonly known":"hidden until the story reveals it";}
    function bearing(v,what){if(blank(v))return "";if(M.BEARINGS.indexOf(v)<0)throw new Error(what+": "+quoted(String(v))+" is not a direction ("+M.BEARINGS.join(", ")+").");return v;}
    function known(v,what){if(blank(v))return "";if(M.KNOWN.indexOf(v)<0)throw new Error(what+": "+quoted(String(v))+" is not one of arrival, common.");return v;}
    function waySays(w,from){
      if(!w)return null;
      var d=blank(w.bearing)?"":(w.from===from.id?w.bearing:OPP[w.bearing]);
      return {"Direction":d?d+" from "+from.name:"none: the layout chooses","What the player knows":knownSays(w.known)};
    }
    function thingSays(t){
      if(!t)return null;
      var o={"Name":t.name,"Direction within the place":blank(t.bearing)?"none: the layout chooses":t.bearing,"What the player knows":knownSays(t.known)};
      if(!blank(t.near))o["Beside"]=nameOf(t.near);
      if(t.entrance===true)o["A way in from outside"]=blank(t.leads)?"yes; opens onto: not stated":"yes; opens onto "+nameOf(t.leads);
      if(Array.isArray(t.joins)&&t.joins.length)o["Joins"]=t.joins.map(nameOf).join(", ");
      return o;
    }
    function placeSays(p){
      var o={"What it is":p.kind,"Ground":blank(p.ground)?"the region's, where it stands":p.ground};
      if(!blank(p.form))o["Form"]=p.form;
      o["Lies inside"]=blank(p.inside)?"nothing: a place of the world":nameOf(p.inside);
      return o;
    }
    function isSite(p){return M.SITE_KINDS?M.SITE_KINDS.indexOf(p.kind)>=0:(p.kind==="cave"||p.kind==="building");}
    ops.forEach(function(op,n){
      var at="Map operation "+(n+1),a,b,w,p,t,before,v,added;
      if(!op||typeof op!=="object"||Array.isArray(op)||!own(FIELDS,String(op.op)))throw new Error(at+" needs an op: "+Object.keys(FIELDS).join(", ")+".");
      Object.keys(op).forEach(function(k){if(FIELDS[op.op].split(" ").indexOf(k)<0)throw new Error(at+" ("+op.op+"): unsupported field "+k+".");});
      if(op.op==="way"||op.op==="removeWay"){
        a=place(op.from,at+", from");b=place(op.to,at+", to");
        if(a.id===b.id)throw new Error(at+": a way joins two different places.");
        w=wayOf(a,b);before=waySays(w,a);
        if(op.op==="removeWay"){
          if(!w)throw new Error(at+": the map has no way between "+quoted(a.name)+" and "+quoted(b.name)+".");
          m.ways.splice(m.ways.indexOf(w),1);
          changes.push({label:"Map: the way from "+a.name+" to "+b.name+" (delete)",before:before,after:null});return;
        }
        added=!w;if(!w){w={id:M.newId(m),from:a.id,to:b.id,src:{by:"author"}};m.ways.push(w);}
        if(own(op,"direction")){v=bearing(op.direction,at+", direction");put(w,"bearing",v===""?"":(w.from===a.id?v:OPP[v]));mine(w);}
        if(own(op,"known"))put(w,"known",known(op.known,at+", known"));
        changes.push({label:"Map: the way from "+a.name+" to "+b.name+" ("+(added?"add":"update")+")",before:before,after:waySays(w,a)});return;
      }
      if(op.op==="thing"||op.op==="removeThing"){
        p=place(op.place,at+", place");
        if(typeof op.name!=="string"||!M.norm(op.name))throw new Error(at+" must name a thing.");
        t=thingIn(p,op.name);before=thingSays(t);
        if(op.op==="removeThing"){
          if(!t)throw new Error(at+": "+quoted(p.name)+" has no thing named "+quoted(op.name)+".");
          m.things.splice(m.things.indexOf(t),1);
          m.things.forEach(function(x){if(x.near===t.id)delete x.near;if(Array.isArray(x.joins)){x.joins=x.joins.filter(function(j){return j!==t.id;});if(!x.joins.length)delete x.joins;}});
          changes.push({label:"Map: "+t.name+" in "+p.name+" (delete)",before:before,after:null});return;
        }
        added=!t;if(!t){t={id:M.newId(m),place:p.id,name:M.norm(op.name),src:{by:"author"}};m.things.push(t);}
        if(own(op,"rename")){if(typeof op.rename!=="string"||!M.norm(op.rename))throw new Error(at+", rename must be a name.");t.name=M.norm(op.rename);mine(t);}
        if(own(op,"direction")){put(t,"bearing",bearing(op.direction,at+", direction"));mine(t);}
        if(own(op,"beside")){
          if(blank(op.beside))delete t.near;
          else{v=thingIn(p,op.beside);if(v&&v.id===t.id)throw new Error(at+": a thing is not beside itself.");t.near=v?v.id:place(op.beside,at+", beside").id;}
          mine(t);
        }
        if(own(op,"known"))put(t,"known",known(op.known,at+", known"));
        if(own(op,"entrance")){
          if(typeof op.entrance!=="boolean")throw new Error(at+", entrance must be true or false.");
          if(op.entrance)t.entrance=true;else{delete t.entrance;delete t.leads;}
          mine(t);
        }
        if(own(op,"opensOnto")){
          if(blank(op.opensOnto))delete t.leads;
          else{if(t.entrance!==true)throw new Error(at+": only a way in from outside opens onto a place; set entrance to true.");t.leads=place(op.opensOnto,at+", opensOnto").id;}
          mine(t);
        }
        if(own(op,"joins")){
          if(!Array.isArray(op.joins))throw new Error(at+", joins must be a list of names.");
          v=op.joins.map(function(j){
            var x=typeof j==="string"?thingIn(p,j):null,q;
            if(x){if(x.id===t.id)throw new Error(at+": a thing does not join itself.");return x.id;}
            q=place(j,at+", joins");if(q.inside!==p.id)throw new Error(at+": "+quoted(q.name)+" is not inside "+quoted(p.name)+", so nothing of it is joined.");return q.id;
          });
          if(v.length)t.joins=v.filter(function(x,i){return v.indexOf(x)===i;});else delete t.joins;
          mine(t);
        }
        changes.push({label:"Map: "+t.name+" in "+p.name+" ("+(added?"add":"update")+")",before:before,after:thingSays(t)});return;
      }
      /* op === "place" */
      p=place(op.name,at+", name");before=placeSays(p);
      if(own(op,"kind")){if(M.KINDS.indexOf(op.kind)<0)throw new Error(at+", kind must be one of "+M.KINDS.join(", ")+".");p.kind=op.kind;}
      if(own(op,"ground")){if(!blank(op.ground)&&M.GROUNDS.indexOf(op.ground)<0)throw new Error(at+", ground must be one of "+M.GROUNDS.join(", ")+".");put(p,"ground",op.ground);}
      if(own(op,"form")){if(!blank(op.form)&&M.FORMS.indexOf(op.form)<0)throw new Error(at+", form must be one of "+M.FORMS.join(", ")+".");put(p,"form",op.form);}
      if(own(op,"inside")){if(blank(op.inside))delete p.inside;else{v=place(op.inside,at+", inside");if(v.id===p.id)throw new Error(at+": a place does not lie inside itself.");p.inside=v.id;}}
      if(p.kind!=="settlement")delete p.form;
      /* what no longer applies goes with the change that ended it, as the table does it */
      if(!isSite(p))m.things.forEach(function(x){if(x.place===p.id&&(x.entrance===true||!blank(x.leads)||(Array.isArray(x.joins)&&x.joins.length))){delete x.entrance;delete x.leads;delete x.joins;mine(x);}});
      m.things.forEach(function(x){if(Array.isArray(x.joins)&&x.joins.indexOf(p.id)>=0&&x.place!==p.inside){x.joins=x.joins.filter(function(j){return j!==p.id;});if(!x.joins.length)delete x.joins;mine(x);}});
      mine(p);
      changes.push({label:"Map: the place "+p.name+" (update)",before:before,after:placeSays(p)});
    });
    /* THE WHOLE MAP IS CHECKED, against the blueprint as the same proposal leaves it. A drafted row whose quoted words
       that proposal's text changes took away is not this check's to refuse: the Maps tab takes such a row over and
       says so when the proposal is applied (#822). The probe reads them as taken over; the map returned is untouched. */
    var probe=copy(m),text=M.source(bp);
    [probe.region].concat(probe.places,probe.ways,probe.things).forEach(function(row){
      var s=row&&row.src,q;if(!s||typeof s!=="object"||s.by!=="draft"||typeof s.quote!=="string")return;
      q=M.norm(s.quote);if(q&&text.indexOf(q)<0)row.src={by:"author"};
    });
    var shell={};Object.keys(bp).forEach(function(k){shell[k]=bp[k];});shell.moduleMap=probe;
    var check=M.check(shell);
    if(!check.ok)throw new Error("The map would have "+(check.problems.length===1?"a problem":check.problems.length+" problems")+", so nothing of it changes: "+check.problems.map(function(x){return x.text;}).join(" | "));
    return {map:m,changes:changes,warnings:check.warnings.map(function(x){return x.text;})};
  }
  var none="This blueprint has no map yet. You cannot make or change one: return \"map\": [] and tell the author to press Draft the map in the Maps tab. A changed description changes no map.";
  function has(bp){var m=bp&&bp.moduleMap;return !!m&&typeof m==="object";}
  function saysFor(bp){return has(bp)?says:none;}
  function into(bp,ops){var r=prepare(bp,ops);bp.moduleMap=r.map;return r;}
  var api={says:says,none:none,saysFor:saysFor,prepare:prepare,into:into,OPS_MAX:OPS_MAX};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.DesignerMapOps=api;
})(this);
