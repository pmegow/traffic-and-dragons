/* Campaign item identity (#868). The registry is indexed from the actual holder
   rows, so saves, checkpoints and campaign switches never need a second copy
   of a pack. The allocator is persisted, the lookup index is disposable.
   "qty" is the physical count projection required by ledger and sheet readers. */
function itemIssue(reason){
  var e=new Error("Item change refused: "+reason);
  e.custody=true;e.storyReview=true;throw e;
}
function itemUuid(){
  if(typeof crypto==="undefined"||!crypto.getRandomValues)itemIssue("secure randomness is unavailable");
  if(crypto.randomUUID)return crypto.randomUUID();
  var a=new Uint8Array(16),s="",i;crypto.getRandomValues(a);
  a[6]=(a[6]&15)|64;a[8]=(a[8]&63)|128;
  for(i=0;i<a.length;i++)s+=((i===4||i===6||i===8||i===10)?"-":"")+("0"+a[i].toString(16)).slice(-2);
  return s;
}
function itemSupply(n){
  return {kind:"stack",charges:n,maxCharges:null,rechargeMethods:["purchase","acquire","transfer"]};
}
function itemProfile(name,n){
  var def=itemLookup(name)||itemLookup(itemKey(name)),uses=String(def&&def.uses||"").toLowerCase().trim();
  var cap=/^([1-9]\d{0,3})\s*(?:\/\s*(day|long rest)|(?:charges?|uses?)\b)/.exec(uses);
  if(cap){
    var methods=cap[2]?["rest"]:[];
    if(/\bwater\b/.test(uses))methods.push("water");
    if(/\bmagic(?:al)?\b/.test(uses))methods.push("magic");
    return {kind:"device",charges:+cap[1],maxCharges:+cap[1],rechargeMethods:methods};
  }
  if(n>1||/^(?:single use|consumed per)\b/.test(uses)||def&&def.category==="consumable"||/^(?:travel )?rations?$/i.test(name))return itemSupply(n);
  return {kind:"object",charges:null,maxCharges:null,rechargeMethods:[]};
}
function itemAssign(reg,profile){
  if(!reg||!(reg.next>=1&&reg.next<9007199254740991&&reg.next===Math.floor(reg.next)))itemIssue("invalid item counter");
  profile.uuid=itemUuid();profile.ref="I"+reg.next++;return profile;
}
function itemHolders(ws){
  var out=[{name:"hero",sheet:ws.character}],ns=ws.npcs||[];
  for(var i=0;i<ns.length;i++)if(ns[i]&&ns[i].charSheet!==ws.character){
    var sheet=ns[i].charSheet||ns[i].itemCustody;
    if(sheet)out.push({name:ns[i].name,sheet:sheet,npc:ns[i]});
  }
  return out;
}
function itemCheck(row){
  var a=row.instance;
  if(!a||!/^I[1-9]\d*$/.test(a.ref)||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(a.uuid))itemIssue("malformed identity on "+row.name);
  var n=a.charges,m=a.maxCharges;
  if(!Array.isArray(a.rechargeMethods)||
    !(a.kind==="object"&&n===null&&m===null&&row.qty===1||
      a.kind==="device"&&row.qty===1&&typeof m==="number"&&m>=1&&m<=INV_QTY_MAX&&m===Math.floor(m)&&n>=0&&n<=m&&n===Math.floor(n)||
      a.kind==="stack"&&m===null&&n===row.qty&&n>=1&&n<=INV_QTY_MAX&&n===Math.floor(n)))itemIssue("invalid charge count for "+row.name);
}
function itemWalk(ws,visit){
  var h=itemHolders(ws),i,j,rows;
  for(i=0;i<h.length;i++){
    rows=h[i].sheet.inventory||[];
    for(j=0;j<rows.length;j++)visit(rows[j],h[i],j);
  }
}
/* Location and equipment are projections. Copying either to the identity
   would leave a second, stale answer after a shop, ledger or wardrobe edit. */
function itemUnitValue(row){
  var cp=itemValueCp(itemLookup(row.name)||itemLookup(itemKey(row.name)));
  return typeof cp==="number"&&cp>=0&&cp<=9007199254740991&&Math.floor(cp)===cp?cp:null;
}
/* Canon is resolved at read time so accepting a definition never has to
   rewrite every copy. Only this particular object's history travels with it. */
var ITEM_CONDITIONS=["unknown","pristine","worn","damaged","broken"];
var ITEM_DETAIL_LIMITS={owner:100,provenance:300,questRef:140,customNotes:1000};
function itemSetDetails(ws,ref,uuid,changes){
  var target=null;
  itemWalk(ws,function(r,h){
    if(r.instance&&r.instance.ref===ref&&r.instance.uuid===uuid&&(!h.npc||h.npc.partyMember&&!npcIsDead(h.npc)))target=h.name;
  });
  if(!target)itemIssue("this copy is no longer carried");
  itemBatch(ws,[{fields:["update",ref,target,"details"],changes:changes}],true);
}
function itemApplyDetails(target,changes){
  var patch=keyedDict();
  Object.keys(changes).forEach(function(key){
    var v=changes[key],limit=ownValue(ITEM_DETAIL_LIMITS,key);
    if(limit){
      if(typeof v!=="string"||v.length>limit||/[\x00-\x08\x0b-\x1f]/.test(v))itemIssue("invalid "+key);
      v=v.trim();
      if(key==="owner"&&!v)itemIssue("enter an owner or unknown");
    }else if(key==="identified"){
      if(typeof v!=="boolean")itemIssue("invalid identification");
    }else if(key==="condition"){
      if(ITEM_CONDITIONS.indexOf(v)<0)itemIssue("invalid condition");
    }else itemIssue("cannot edit "+key+" on a copy");
    patch[key]=v;
  });
  Object.keys(patch).forEach(function(k){target[k]=patch[k];});
}
function itemPhysicalUnits(a){
  return a.kind==="stack"?a.charges:1;
}
function itemDetails(row,holder){
  var a=row.instance||{},def=itemLookup(row.name)||itemLookup(itemKey(row.name))||{};
  var units=itemPhysicalUnits(a);
  var weight=typeof def.weight==="number"&&isFinite(def.weight)&&def.weight>=0?def.weight:null;
  return {owner:a.owner||holder||"unknown",identified:typeof a.identified==="boolean"?a.identified:!(/\bunidentified\b/i.test(def.uses||"")),
    condition:a.condition||"unknown",provenance:a.provenance||"",questRef:a.questRef||"",customNotes:a.customNotes||"",
    properties:a.properties?JSON.parse(JSON.stringify(a.properties)):{},category:def.category||"unclassified",
    description:def.description||"",effect:def.effect&&def.effect!=="N/A"?def.effect:"",magical:def.magical===true,
    weight:weight,totalWeight:weight===null||!isFinite(weight*units)?null:weight*units,
    isEmpty:a.charges===0,canRecharge:!!(a.rechargeMethods&&a.rechargeMethods.length)};
}
function itemKnownDetails(info){
  if(info.identified)return info;
  return ownAssign({},info,{magical:false,effect:"",properties:{},unitValueCp:null,totalValueCp:null,charges:null,maxCharges:null,rechargeMethods:[],canRecharge:false,isEmpty:false});
}
function itemSplitProfile(a,n){
  var split=JSON.parse(JSON.stringify(a));
  delete split.uuid;delete split.ref;
  split.charges=n;return split;
}
function itemStackCompatible(a,b){
  return invDeepEqual(itemSplitProfile(a,1),itemSplitProfile(b,1));
}
function itemRememberOwner(row,holder){
  if(row.instance.owner)return false;
  row.instance.owner=holder||"unknown";return true;
}
function itemRegistryIndex(ws){
  var out=keyedDict(),ids=keyedDict();
  function record(row,h){
    var a=row&&row.instance;if(!a)return;
    itemCheck(row);
    if(a.imported)return;
    if(out[a.ref]||ids[a.uuid])itemIssue("duplicate item reference "+a.ref);
    ids[a.uuid]=true;
    var cp=itemUnitValue(row),units=itemPhysicalUnits(a);
    out[a.ref]={name:row.name,holder:h.name,location:h.place||h.name,equipped:row.equipped===true,unitValueCp:cp,totalValueCp:cp===null||cp*units>9007199254740991?null:cp*units,uuid:a.uuid,ref:a.ref,kind:a.kind,charges:a.charges,maxCharges:a.maxCharges,rechargeMethods:a.rechargeMethods.slice()};
    ownAssign(out[a.ref],itemDetails(row,h.name));
  }
  itemWalk(ws,record);
  var places=ws.itemRegistry&&ws.itemRegistry.places||{};
  Object.keys(places).forEach(function(key){
    places[key].forEach(function(r){record(r,{name:"location "+JSON.parse(key)[0],place:JSON.parse(key)[0]});});
  });
  return out;
}
/* Only run at admission or after a real write. No counter advance or ID generation
   in a prompt, a preview, or a read-only inventory display. */
function itemRegistryAdmit(ws,mem){
  if(!ws||!ws.character)return false;
  (ws.npcs||[]).forEach(function(n){
    if(!n||!n.charSheet||!n.itemCustody)return;
    var existing=n.charSheet.inventory||[],held=n.itemCustody.inventory;
    if(!Array.isArray(existing)||!Array.isArray(held))itemIssue("invalid custody for "+n.name);
    n.charSheet.inventory=existing.concat(held);delete n.itemCustody;
  });
  var reg=ws.itemRegistry||{next:1},changed=!ws.itemRegistry,holders=itemHolders(ws),i;
  if(reg.next!==Math.floor(reg.next)||reg.next<1||reg.next>=9007199254740991)itemIssue("invalid registry counter");
  for(i=0;i<holders.length;i++){
    var sheet=holders[i].sheet;
    if(!sheet.inventory)continue;
    var problem=invSheetIssue(sheet);if(problem)itemIssue(problem);
  }
  var known=itemRegistryIndex(ws);
  Object.keys(reg.places||{}).forEach(function(k){
    reg.places[k].forEach(function(row){if(itemRememberOwner(row,"unknown"))changed=true;});
  });
  Object.keys(known).forEach(function(k){if(+k.slice(1)>=reg.next){reg.next=+k.slice(1)+1;changed=true;}});
  for(i=0;i<holders.length;i++){
    var cs=holders[i].sheet;if(!cs.inventory)continue;
    var prep=invHealSheet(cs);if(!prep.ok)itemIssue(prep.reason);
    var rows=cs.inventory;
    for(var j=0;j<rows.length;j++){
      var r=rows[j],a=r.instance;
      if(a&&a.imported){
        delete a.imported;itemAssign(reg,a);changed=true;
      }
      if(a&&itemRememberOwner(r,holders[i].name))changed=true;
      if(a&&a.kind!=="object")continue;
      var p=itemProfile(r.name,r.qty);
      if(a){
        if(p.kind!=="object"){r.instance=ownAssign({},a,p);changed=true;}
        continue;
      }
      if(p.kind==="device"&&r.qty>1){
        var count=r.qty;r.qty=1;
        for(var n=1;n<count;n++){
          var twin=JSON.parse(JSON.stringify(r));twin.equipped=false;rows.push(twin);
        }
      }
      r.instance=itemAssign(reg,p);itemRememberOwner(r,holders[i].name);changed=true;
    }
  }
  var nodes=mem&&!memoryOwnerMismatch(ws,mem)&&mem.map&&mem.map.nodes;
  Object.keys(nodes||{}).forEach(function(key){
    if(!nodes[key]||!Array.isArray(nodes[key].items))return;
    nodes[key].items.forEach(function(it){
      if(!it||it.taken||it.qty===0||!it.name)return;
      var k=JSON.stringify([key,stashKey(it.name)]),n=it.qty||1;
      if(reg.places&&reg.places[k])return;
      var a=itemProfile(it.name,n);
      if(a.kind==="device"&&n>1)itemIssue("ambiguous devices at "+key);
      a.owner=it.by===ws.character.name?"hero":it.by||"unknown";
      var row={name:it.name,qty:n,equipped:false,instance:itemAssign(reg,a)};
      itemCheck(row);
      if(!reg.places)reg.places={};
      reg.places[k]=[row];changed=true;
    });
  });
  ws.itemRegistry=reg;return changed;
}
function itemRegistryRest(ws){
  if(!ws||!ws.itemRegistry)return;
  var ops=[];
  itemWalk(ws,function(row,h){
    var a=row.instance;
    if(a&&a.kind==="device"&&a.charges<a.maxCharges&&a.rechargeMethods.indexOf("rest")>=0&&(!h.npc||h.npc.partyMember&&!npcIsDead(h.npc)&&!(h.sheet.splitLoc&&h.sheet.splitLoc.location)))
      ops.push({fields:["recharge",a.ref,a.maxCharges-a.charges,"rest"],rest:true});
  });
  if(ops.length)itemBatch(ws,ops,true);
}
function itemDisplayCharge(row){
  var a=row&&row.instance;
  return a&&a.kind==="device"&&itemDetails(row).identified?" · "+a.charges+"/"+a.maxCharges+" charges":"";
}
function itemPromptRules(){
  return "\nITEM IDENTITIES: For registered items these instructions supersede older name-only examples. Use one ITEM_OP per listed reference, never invent a reference. [ITEM_OP:move|I17|hero|Hilde] hands over the object and unequips it. [ITEM_OP:move|I17|Hilde|hero|2] transfers two stack charges. Use exact holder names, hero for the player, here for the current mapped place. Only move to or from here without a change of scene. Use a present named NPC for a witnessed handoff. Do not repeat the move with gain, loss, location or equipment tags. Showing, inspecting or keeping an item is no change. [ITEM_OP:update|I17|hero|equipped|on] equips it, off removes it. [ITEM_OP:use|I17|1] spends a charge; an item with no charges that is used up is destroyed, not used. Refill only with an actual listed source, e.g. [ITEM_OP:recharge|I17|2|water] or magic. Rest is automatic. Unit value is catalog information, never a payment. [ITEM_OP:create|hero|Travel rations|3] only for newly acquired goods, never a loan, return or existing copy. [ITEM_OP:destroy|I17|hero|1] removes one sold or destroyed unit. Include GOLD for the actual trade in the same block. [ITEM_OP:update|I17|hero|name|Rain stone] renames a copy. Use update|I17|hero|owner|hero only for a confirmed gift from the previous owner to the current holder. Do not combine ITEM_OP with rest or canon transactions. For ITEM_DEF include description=visible appearance, magical=true or false only when established, weight=known pounds per unit if known, and effect=mechanics separately. Never disclose unidentified powers. For ITEM_DEF uses describe a device as N/day, N charges (water), N charges (magic) or N uses.\n";
}
function itemPromptRegister(ws){
  var lines=[];
  itemWalk(ws,function(row,h){
    var a=row.instance;
    if(!a||h.npc&&(!h.npc.partyMember||npcIsDead(h.npc)))return;
    var info=itemDetails(row,h.name);
    if(!info.identified){lines.push([a.ref,h.name].join(" ")+" | "+row.name+" | unidentified (do not reveal its powers)");return;}
    var cp=itemUnitValue(row);
    lines.push(a.ref+" "+h.name+" | "+row.name+(a.kind==="stack"?" x"+a.charges:a.kind==="device"?itemDisplayCharge(row)+" ("+a.rechargeMethods.join(", ")+")":"")+(info.magical?" | magical":"")+(row.equipped?" | equipped":"")+(cp===null?"":" | unit value "+fmtCoin(cp)+(a.kind==="stack"?" | total "+fmtCoin(cp*a.charges):"")));
  });
  return lines.length?"ITEM REGISTER (reference, holder, item):\n"+lines.join("\n")+"\n":"";
}
/* "here" is a capability for the current map node only. The map owns
   visibility, rooms and permissions. The registry owns identity and charges. */
function itemHere(ws){
  if(ws!==worldState||!ws.world||!memory||!memory.map)return null;
  var key=currentNodeKey(),node=ownValue(memory.map.nodes,key);
  if(!node||!Array.isArray(node.items))return null;
  var places=ws.itemRegistry.places||{},keys=Object.keys(places).filter(function(k){return JSON.parse(k)[0]===key;});
  var rows=[];
  keys.forEach(function(k){rows=rows.concat(places[k]);});
  return {name:"here",key:key,node:node,rows:rows,keys:keys};
}
function itemPromptPlaces(ws){
  var place=itemHere(ws),lines=[];
  if(place&&stashHandAllowed(place.node,ws.character.name))place.rows.forEach(function(r){
    if(place.node.items.some(function(it){return !it.taken&&stashKey(it.name)===stashKey(r.name);}))
      lines.push(r.instance.ref+" here | "+r.name+(r.instance.kind==="stack"?" x"+r.qty:itemDisplayCharge(r)));
  });
  var out=lines.length?"ITEMS HERE (not carried):\n"+lines.join("\n")+"\n":"";
  lines=[];
  (ws.npcs||[]).forEach(function(n){
    if(!place||!n||!n.itemCustody||n.partyMember||npcIsDead(n))return;
    var m=memory.npcs&&ownValue(memory.npcs,n.name);
    if(!m||m.lastSeenAt!==place.key||!(m.lastSeenTurn>=ws.turn-1))return;
    n.itemCustody.inventory.forEach(function(r){
      lines.push(r.instance.ref+" "+n.name+" | "+r.name+(r.instance.kind==="stack"?" x"+r.qty:itemDisplayCharge(r)));
    });
  });
  return out+(lines.length?"LOCAL NPC RECEIPTS (require a witnessed handoff):\n"+lines.join("\n")+"\n":"");
}
function itemPlaceDraft(ws){
  var p=itemHere(ws);
  if(!p)itemIssue("no mapped place here");
  var draft=invDetach(p.rows),items=invDetach(p.node.items);
  if(!draft.ok||!items.ok)itemIssue("cannot stage the items here");
  p.rows=draft.rows;p.items=items.rows;p.moves=[];
  return p;
}
function itemStageAt(ws,p,pack,r,n,placing){
  var by=pack.name==="hero"?ws.character.name:pack.name;
  if(!by||!stashHandAllowed(p.node,by))itemIssue("no access to this place");
  if(invHasFields(r))itemIssue("this place cannot restore all item fields");
  var action=placing?"placed":"taken",key=stashKey(r.name);
  var matches=p.items.filter(function(it){return !it.taken&&stashKey(it.name)===key;});
  var stored=p.rows.filter(function(it){return stashKey(it.name)===key;});
  var counted=!!kindDef().stashQuantities;
  if(matches.length>1||stored.length>1||matches.length!==stored.length||!placing&&!stored.length||
     stored.length&&(counted&&(matches[0].qty||1)!==stored[0].qty||placing&&(r.instance.kind!=="stack"||!itemStackCompatible(r.instance,stored[0].instance))))
    itemIssue("ambiguous stored item "+r.name);
  if(!counted&&n!==r.qty)itemIssue("only whole items can be left or recovered here");
  var m=fileLocationItem(r.name,action,ws.turn,null,null,{key:p.key,units:n},p.items);
  if(!m.ok||m.noop||m.key!==p.key||m.n&&m.n!==n)itemIssue(m.reason||"the map cannot confirm this move");
  p.moves.push({name:r.name,key:p.key,units:n,action:action,by:by,pack:{name:r.name,units:n}});
}
function itemPublishPlace(ws,p,receipt){
  var places=ws.itemRegistry.places||(ws.itemRegistry.places={});
  p.keys.forEach(function(k){delete places[k];});
  p.rows.forEach(function(row){
    var k=JSON.stringify([p.key,stashKey(row.name)]);
    (places[k]||(places[k]=[])).push(row);
  });
  p.node.items=p.items;
  if(!receipt.undo)p.moves.forEach(function(m){stashRecordReceipt(receipt,m);});
}
function itemFields(body){
  var f=typeof body==="string"?body.split("|").map(function(s){return s.trim();}):body.fields;
  if(f[0]==="equip"&&f.length===4)return ["update",f[1],f[2],"equipped",f[3]];
  return f;
}
function itemLabel(name){
  if(typeof name!=="string"||!name.trim()||/[\[\]|\x00-\x1f]|^I[0-9]+$|\s+x[+-]?\d+$/i.test(name))itemIssue("invalid item name");
  return name.trim();
}
/* #905: of several single copies with one name and one holder that nothing tells apart, a name means the oldest one not worn.
   Stacks, and copies that differ (charges, owner, condition, notes), stay ambiguous: null. */
function itemSameCopy(index,keys){
  var loose=keys.filter(function(k){return !index[k].equipped;}),pool=loose.length?loose:keys;
  function mark(k){var e=index[k];return JSON.stringify([e.kind,e.charges,e.maxCharges,e.owner,e.identified,e.condition,e.provenance,e.questRef,e.customNotes,e.properties||{}]);}
  if(!pool.length||pool.some(function(k){return index[k].kind==="stack"||mark(k)!==mark(pool[0]);}))return null;
  return pool.slice().sort(function(a,b){return +a.slice(1)-+b.slice(1);})[0];
}
function itemResolve(index,who,name){
  var holder=who==="here"?"location "+currentNodeKey():who;
  var hits=Object.keys(index).filter(function(k){return index[k].holder===holder&&itemKey(index[k].name)===itemKey(name);});
  if(hits.length>1){var one=itemSameCopy(index,hits);if(one)hits=[one];}
  if(hits.length!==1)itemIssue((hits.length?"ambiguous ":"missing ")+name+" with "+who);
  return hits[0];
}
/* A complete response is simulated on detached holder lists. Publication has
   no resolvers or fallible steps. A failed second debit cannot spend the first. */
function itemBatch(ws,bodies,commit,receipt){
  if(!ws||!ws.itemRegistry)itemIssue("no active item registry");
  var h=itemHolders(ws),sheets=[],reg={next:ws.itemRegistry.next},log=[],seen=keyedDict();
  var place=null,participants=keyedDict();
  var before=itemRegistryIndex(ws),cash=Number(ws.character.coin)||0;
  if(Object.keys(before).some(function(k){return +k.slice(1)>=reg.next;}))itemIssue("stale item counter");
  receipt=receipt||{turn:ws.turn};
  (receipt.itemPayments||[]).forEach(function(delta){
    cash+=delta;
    if(typeof delta!=="number"||cash<0||cash>9007199254740991||cash!==Math.floor(cash))itemIssue("invalid payment or insufficient coin");
  });
  bodies.forEach(function(b){
    var f=itemFields(b);
    if(f[0]==="move"&&f.length>=4){participants[f[2]]=true;participants[f[3]]=true;}
    if(b.map)participants.here=true;
  });
  if(participants.here){place=itemPlaceDraft(ws);sheets.push(place);}
  (ws.npcs||[]).forEach(function(n){
    if(n&&!n.charSheet&&!n.itemCustody&&participants[n.name]&&!npcIsDead(n))h.push({name:n.name,npc:n,sheet:{inventory:[]},create:true});
  });
  h.forEach(function(owner){
    if(owner.npc&&(owner.name==="here"||owner.name==="hero")&&participants[owner.name])itemIssue("ambiguous holder "+owner.name);
    if(owner.npc&&(npcIsDead(owner.npc)||!owner.npc.partyMember&&!participants[owner.name]||
       owner.sheet.splitLoc&&owner.sheet.splitLoc.location))return;
    var detached=invDetach(owner.sheet.inventory||[]);
    if(!detached.ok||!Array.isArray(detached.rows))itemIssue("cannot copy "+owner.name+"'s inventory: "+(detached.reason||"not a list"));
    sheets.push({sheet:owner.sheet,name:owner.name,rows:detached.rows,npc:owner.npc,create:owner.create,guest:owner.npc&&!owner.npc.partyMember});
  });
  function holder(name){
    var match=sheets.filter(function(s){return s.name===name;});
    if(match.length!==1)itemIssue("unknown or ambiguous holder "+name);
    return match[0];
  }
  function amount(word){
    if(!/^[1-9]\d{0,3}$/.test(word))itemIssue("invalid charge amount");
    return +word;
  }
  function transfer(e,f){
    if(f.length!==4&&f.length!==5)itemIssue("expected source, destination and optional units");
    if(holder(f[2])!==e.source)itemIssue("the item is not with "+f[2]);
    var dest=holder(f[3]),r=e.row,a=r.instance,n=f.length===5?amount(f[4]):r.qty;
    if(n>r.qty)itemIssue("not enough "+r.name);
    if(dest===e.source)return "Already held: "+r.name;
    if((dest.guest||dest===place)&&(e.source.guest||e.source===place))itemIssue("a party holder must take part");
    if(place&&(dest===place||e.source===place))itemStageAt(ws,place,dest===place?e.source:dest,r,n,dest===place);
    var moving=JSON.parse(JSON.stringify(r));moving.equipped=false;
    if(n<r.qty){
      if(a.kind!=="stack")itemIssue("indivisible item");
      r.qty=a.charges-=n;moving.qty=n;moving.instance=itemSplitProfile(a,n);
    }else e.source.rows.splice(e.pos,1);
    if(a.kind==="stack"){
      var target=dest.rows.filter(function(x){return x.instance&&x.instance.kind==="stack"&&itemKey(x.name)===itemKey(r.name)&&itemStackCompatible(a,x.instance)&&invDeepEqual(invExtras(x),invExtras(r));});
      if(target.length>1)itemIssue("ambiguous destination stack");
      if(target.length){
        var into=target[0];
        if(into.qty+n>INV_QTY_MAX)itemIssue("destination stack full");
        into.qty=into.instance.charges+=n;
      }else{
        if(!moving.instance.uuid&&commit)itemAssign(reg,moving.instance);
        dest.rows.push(moving);
      }
    }else dest.rows.push(moving);
    if(place&&(dest===place||e.source===place))place.moves[place.moves.length-1].uuid=(into||moving).instance.uuid;
    return r.name+(n>1?" ×"+n:"")+" moved from "+e.source.name+" to "+dest.name;
  }
  function use(e,f){
    if(f.length!==3)itemIssue("expected an amount");
    var a=e.row.instance,n=amount(f[2]);
    if(a.kind==="object"){
      /* #905: a single object has no charges. One the catalog NOW calls consumed (a vial of salve filed before its
         definition said so) is used up by one use, and the story door puts that to the player first (itemLossAsks). Any
         other object cannot be used up: a pole used to vault a ditch is still a pole. */
      if(n!==1||itemProfile(e.row.name,1).kind!=="stack")itemIssue(e.row.name+" has no charges to spend (an item that is used up is destroyed, not used)");
      e.source.rows.splice(e.pos,1);
      return e.row.name+" used up";
    }
    if(a.charges<n)itemIssue("insufficient charges on "+e.row.name);
    a.charges-=n;
    if(a.kind==="stack"){
      if(a.charges)e.row.qty=a.charges;
      else e.source.rows.splice(e.pos,1);
    }
    return e.row.name+" used "+n+" ("+a.charges+" left)";
  }
  function recharge(e,f,op){
    var a=e.row.instance,n=amount(f[2]);
    if(f.length!==4||a.kind!=="device"||!(/^(water|magic)$/.test(f[3])||op.rest&&f[3]==="rest")||a.rechargeMethods.indexOf(f[3])<0)itemIssue("invalid recharge source");
    if(a.charges+n>a.maxCharges)itemIssue("recharge exceeds capacity");
    a.charges+=n;return e.row.name+" recharged ("+a.charges+"/"+a.maxCharges+")";
  }
  function equip(e,f){
    if(f.length!==4||holder(f[2])!==e.source||!/^(?:on|off)$/.test(f[3]))itemIssue("invalid equipment change");
    e.row.equipped=f[3]==="on";
    return e.source.name+(e.row.equipped?" equipped ":" unequipped ")+e.row.name;
  }
  function update(e,f,op){
    if(holder(f[2])!==e.source)itemIssue("wrong holder for update");
    if(op.sync){
      if(itemKey(op.sync.name)!==itemKey(e.row.name))itemIssue("the selected copy changed");
      e.row.name=op.sync.name;
      if(e.row.instance.kind==="stack")e.row.qty=e.row.instance.charges=amount(op.sync.qty);
      else if(op.sync.qty!==1)itemIssue("cannot multiply an individual copy");
      op.ordered.push(e.row);
    }else if(op.changes)itemApplyDetails(e.row.instance,op.changes);
    else if(f.length!==5)itemIssue("expected one item attribute");
    else if(f[3]==="equipped")return equip(e,[f[0],f[1],f[2],f[4]]);
    else if(f[3]==="name"){
      var name=itemLabel(f[4]);
      if(e.source.rows.some(function(r){return r!==e.row&&itemKey(r.name)===itemKey(name);}))itemIssue("duplicate name "+name);
      e.row.name=name;
    }else if(f[3]==="owner"&&f[4]===e.source.name)e.row.instance.owner=f[4];
    else itemIssue("unauthorized attribute "+f[3]);
    return e.row.name+" updated ("+f[3]+")";
  }
  function create(e,f,op){
    if(f.length!==4)itemIssue("expected holder, item name and count");
    var dest=holder(f[1]),name=itemLabel(f[2]),n=amount(f[3]),a=itemProfile(name,n),i;
    if(dest.guest||dest===place&&!op.map)itemIssue("invalid recipient");
    a.owner=op.replayOwner||(dest===place?"unknown":dest.name);
    var r={name:name,qty:n,equipped:false,instance:a};
    if(dest===place){
      if(a.kind==="device"&&n>1)itemIssue("ambiguous devices here");
      itemStageAt(ws,place,holder("hero"),r,n,true);
      place.moves[place.moves.length-1].pack=null;
    }
    var matches=dest.rows.filter(function(x){
      return a.kind==="stack"&&x.instance&&itemKey(x.name)===itemKey(name)&&itemStackCompatible(a,x.instance)&&!invHasFields(x);
    });
    if(matches.length>1)itemIssue("ambiguous supply "+name);
    if(matches.length&&!op.ordered){
      r=matches[0];
      if(r.qty+n>INV_QTY_MAX)itemIssue("supply limit exceeded for "+name);
      r.qty=r.instance.charges+=n;
    }else{
      for(i=0;i<(a.kind==="device"?n:1);i++){
        var copy=ownAssign({},a);
        if(commit)itemAssign(reg,copy);
        r={name:name,qty:itemPhysicalUnits(copy),equipped:false,instance:copy};
        dest.rows.push(r);
        if(op.ordered)op.ordered.push(r);
      }
    }
    if(dest===place)place.moves[place.moves.length-1].uuid=r.instance.uuid;
    return (dest.name==="hero"?"":dest.name+": ")+"+"+name+(n>1?" x"+n:"");
  }
  function destroy(e,f,op){
    if(f.length!==3&&f.length!==4||holder(f[2])!==e.source)itemIssue("invalid removal");
    var r=e.row,n=f.length===4?amount(f[3]):r.qty;
    if(n>r.qty)itemIssue("not enough "+r.name);
    if(e.source===place){
      itemStageAt(ws,place,holder("hero"),r,n,false);
      place.moves[place.moves.length-1].pack=null;
    }
    if(n<r.qty){if(r.instance.kind!=="stack")itemIssue("indivisible item");r.qty=r.instance.charges-=n;}
    else e.source.rows.splice(e.pos,1);
    return (f[2]==="hero"?"":f[2]+": ")+"-"+r.name+(n>1?" x"+n:"");
  }
  var actions={create:create,move:transfer,use:use,recharge:recharge,update:update,destroy:destroy};
  bodies.forEach(function(body){
    var f=itemFields(body),found=null;
    if(f[0]==="create"){log.push(create(null,f,body));return;}
    if(!Object.prototype.hasOwnProperty.call(actions,f[0])||!/^I[1-9]\d*$/.test(f[1]))itemIssue("invalid item operation");
    /* #905: a reply may MOVE one item more than once (taken back, then handed on; a stack shared between two people). The
       moves run in the order told and each is checked against where the item then is. A move to the holder it is already
       with is no operation. Anything else twice for one item is still refused: a second spend or loss is the same event
       told in two tags, and two settings that disagree have no order (#868, #893). */
    var moving=f[0]==="move",still=moving&&f[2]===f[3];
    if(seen[f[1]]&&!still&&!(moving&&seen[f[1]]==="move"))itemIssue("duplicate operation for "+f[1]);
    if(!still)seen[f[1]]=moving?"move":"set";
    sheets.forEach(function(s){
      s.rows.forEach(function(r,i){if(r.instance&&r.instance.ref===f[1])found={source:s,pos:i,row:r};});
    });
    if(!found||!before[f[1]]||body.uuid&&found.row.instance.uuid!==body.uuid)itemIssue("unknown or unavailable item "+f[1]);
    if(f[0]!=="move"&&(found.source===place&&!body.map||found.source.guest))itemIssue("not a carried party item");
    log.push(actions[f[0]](found,f,body));
  });
  if(receipt.order){
    if(receipt.order.length!==holder("hero").rows.length)itemIssue("incomplete pack edit");
    holder("hero").rows=receipt.order;
  }
  if(commit){
    if(place&&place.moves.length&&kindDef().populateFromLibrary)stashJournalEnsure(ws,true);
    sheets.forEach(function(s){
      if(s===place)return;
      s.sheet.inventory=s.rows;
      if(s.create&&s.rows.length)s.npc.itemCustody=s.sheet;
    });
    if(place&&place.moves.length)itemPublishPlace(ws,place,receipt||{turn:ws.turn});
    if(receipt.itemPayments&&receipt.itemPayments.length)ws.character.coin=cash;
    ws.itemRegistry.next=reg.next;
  }
  return log;
}
function itemOperation(ws,body){return itemBatch(ws,[body],true);}
/* Translate old spellings before consent and again at the parser boundary.
   Only exact, unique references within the same transaction block can pair.
   Creation, retirement, priced trades and canon receipts own their existing
   authorization paths. They never become free transfers. */
function itemCanonicalText(ws,text,pairAll){
  if(!ws||!ws.itemRegistry||!haveItemSyntax(text))return text;
  function haveItemSyntax(s){return /\[(?:ITEM_OP|EQUIPPED|WORN|LOCATION_ITEM|COMPANION_ITEM_(?:GAINED|LOST))\b/.test(s);}
  var typed=/\[ITEM_OP\b/.test(text);
  if(/\[(?:CANON_TXN_BEGIN|CANON_TXN_END|REST)\b/.test(text)){
    if(typed)itemIssue("cannot separate a rest or canon transaction");
    return text;
  }
  /* Review acquisition proposals with the existing evidence, inspection and
     duplicate-copy rules. No operation here authorizes its own reward. */
  text=text.replace(/\[ITEM_OP:([^\[\]]+)\]/g,function(tag,body){
    var f=itemFields(body);
    if(f[0]!=="create")return tag;
    if(f.length!==4||!f[1]||!/^[1-9]\d{0,2}$/.test(f[3]))itemIssue("invalid acquisition");
    return (f[1]==="hero"?"[ITEM_GAINED:":"[COMPANION_ITEM_GAINED:"+f[1]+"|")+itemLabel(f[2])+(+f[3]>1?" x"+f[3]:"")+"]";
  });
  var idx=itemRegistryIndex(ws),holders=itemHolders(ws),spans=tagBlockSpans(text),parts=[],losses=[],gains=[];
  function owner(name){
    if(name==="hero"||name===ws.character.name)return "hero";
    var names=holders.filter(function(h){return h.name===name&&h.npc&&h.npc.partyMember&&!npcIsDead(h.npc);});
    return names.length===1?name:null;
  }
  /* An equipment change in the newer tag, as [update, ref, holder, equipped, state]; null for any other tag. */
  function equipOf(value){
    var q=/^\[ITEM_OP:/.test(value)?itemFields(value.slice(9,-1)):[];
    return q.length===5&&q[0]==="update"&&q[3]==="equipped"?q:null;
  }
  var said=(text.match(/\[ITEM_OP:[^\[\]]+\]/g)||[]).map(equipOf).filter(Boolean);
  /* state (an equipment change): of several copies with one name, the one the reply's newer tag says the same of (#895) */
  function resolve(who,name,state){
    var keys=Object.keys(idx).filter(function(k){return idx[k].holder===who&&itemKey(idx[k].name)===itemKey(name);}),named;
    if(keys.length>1&&state){
      named=keys.filter(function(k){return said.some(function(q){return q[1]===k&&q[2]===who&&q[4]===state;});});
      if(named.length===1)keys=named;
    }
    if(keys.length>1&&!state){var one=itemSameCopy(idx,keys);if(one)keys=[one];}
    if(keys.length>1)itemIssue("ambiguous item "+name+" with "+who);
    return keys.length===1?keys[0]:null;
  }
  var re=/\[(ITEM_OP|EQUIPPED|WORN|LOCATION_ITEM|(?:COMPANION_)?ITEM_(?:GAINED|LOST)):([^\[\]]+)\]/g,m;
  while((m=re.exec(text))){
    var f=m[2].split("|").map(function(x){return x.trim();});
    var part={raw:m[0],at:m.index,block:tagBlockIndex(spans,m.index),op:m[1],f:f,value:m[0]};
    parts.push(part);
    if(part.op==="ITEM_OP")continue;
    if(part.op==="LOCATION_ITEM"){
      if(f.length!==2||!/^(?:placed|taken)$/.test(f[1])||/\[(?:LOCATION|SUBLOCATION|SUBLOCATION_LEAVE)\b/.test(text))return text;
      var place=itemHere(ws);
      if(!place)return text;
      part.q=_qtyParse(f[0]);part.who="here";
      if(part.q.clamped)itemIssue("invalid placement count");
      if(f[1]==="placed")gains.push(part);
      else{
        part.ref=resolve("location "+place.key,part.q.base);
        if(!part.ref)return text;
        losses.push(part);
      }
      continue;
    }
    if(part.op==="EQUIPPED"||part.op==="WORN"){
      var state=/^(?:on|donned|worn|wear|equipped|equip|true|yes)$/i.test(f[2])?"on":/^(?:off|doffed|removed|remove|unequipped|unequip|false|no)$/i.test(f[2])?"off":null;
      var who=owner(f[0]),ref=who&&resolve(who,f[1],state);
      if(f.length===3&&state&&ref)part.eq=["equip",ref,who,state];
      else if(typed)itemIssue("unresolved equipment change for "+m[2]);
      continue;
    }
    var companion=part.op.indexOf("COMPANION_")===0;
    if(f.length!==(companion?2:1))continue;
    part.who=companion?owner(f[0]):"hero";
    if(companion&&part.who==="hero")part.who=null;
    part.q=_qtyParse(f[f.length-1]);
    if(part.q.clamped)part.who=null;
    if(/LOST$/.test(part.op)){
      part.ref=part.who&&resolve(part.who,part.q.base);
      losses.push(part);
    }else gains.push(part);
  }
  function pairable(l,g){
    return l.block>=0&&l.block===g.block&&l.who&&g.who&&l.who!==g.who&&l.q.n===g.q.n&&itemKey(l.q.base)===itemKey(g.q.base);
  }
  losses.forEach(function(l){
    var matches=gains.filter(function(g){return pairable(l,g);}),g=matches[0];
    if(!l.ref||matches.length!==1||losses.filter(function(o){return pairable(o,g);}).length!==1)return;
    l.value="[ITEM_OP:move|"+l.ref+"|"+l.who+"|"+g.who+"|"+l.q.n+"]";g.value="";
  });
  var open=losses.concat(gains).filter(function(p){return p.raw===p.value;});
  open.forEach(function(p){
    var name=itemKey(p.q.base);
    if(open.some(function(q){return p!==q&&itemKey(q.q.base)===name&&
      (p.who!==q.who||typed||itemProfile(p.q.base,1).kind!=="stack");}))itemIssue("ambiguous transfer of "+p.q.base);
    if(parts.some(function(part){
      var f=part.f,entry=idx[f[1]];
      return part.op==="ITEM_OP"&&entry&&f[0]==="move"&&f[2]!==f[3]&&itemKey(entry.name)===name;
    }))itemIssue("conflicting transfer of "+p.q.base);
  });
  if(!pairAll&&!typed&&open.length&&losses.some(function(l){return l.value!==l.raw;}))return text;
  /* #893: the GM writes one equipment change in the newer tag and in the older one. The same end state for the same copy
     and holder is one change: the first stands. Two that disagree both stay, and itemBatch refuses them. */
  var out="",end=0,equips=keyedDict();
  parts.forEach(function(p){
    if(p.eq)p.value="[ITEM_OP:"+p.eq.join("|")+"]";
    if(p.op==="ITEM_OP"&&p.f[0]==="move"&&p.f[2]===p.f[3]&&open.length){
      itemBatch(ws,[p.f.join("|")],false);
      if(open.some(function(o){return itemKey(o.q.base)===itemKey(idx[p.f[1]].name);}))itemIssue("conflicting keep for "+p.f[1]);
      p.value="";
    }
    var eq=equipOf(p.value);
    if(eq){
      /* taken off and gone in one telling: the move or the loss takes it off anyway (#895: whichever tag says the off) */
      var gone=eq[4]==="off"&&idx[eq[1]]&&idx[eq[1]].kind!=="stack"&&(
        losses.some(function(l){return l.block===p.block&&l.ref===eq[1]&&l.who===eq[2]&&l.q.n===1;})||
        parts.some(function(o){
          var op=o.f;
          return o.block===p.block&&o.op==="ITEM_OP"&&op[1]===eq[1]&&op[2]===eq[2]&&(op[0]==="destroy"||(op[0]==="move"&&op[3]!==op[2]));
        }));
      if(gone||equips[eq.join("|")])p.value="";
      equips[eq.join("|")]=true;
    }
    out+=text.slice(end,p.at)+p.value;end=p.at+p.raw.length;
  });
  out+=text.slice(end);
  if(!typed&&/\[(?:EQUIPPED|WORN)\b/.test(out))return text;
  return out;
}
var ITEM_WRITER=/^(?:ITEM_OP|(?:COMPANION_)?ITEM_(?:GAINED|LOST|RENAMED)|LOCATION_ITEM|EQUIPPED|WORN)$/;
function itemStoryPlan(ws,text){
  if(!ws.itemRegistry||!/\[(?:ITEM_OP|(?:COMPANION_)?ITEM_(?:GAINED|LOST|RENAMED)|LOCATION_ITEM|EQUIPPED|WORN)\b/.test(text))return null;
  if(/\[CANON_TXN_(?:BEGIN|END)\b/.test(text))return null;
  text=itemCanonicalText(ws,text,true);
  var idx=itemRegistryIndex(ws),place=itemHere(ws),ops=[],payments=[],trade=[],spans=tagBlockSpans(text);
  var paid=keyedDict(),lastMove="",lastEnd=-1;
  text.replace(/\[GOLD:\s*-\d[^\]]*\]/g,function(tag,at){paid[tagBlockIndex(spans,at)]=true;return tag;});
  var changing=/\[(?:LOCATION|SUBLOCATION|SUBLOCATION_LEAVE)\b/.test(text);
  var rest=text.replace(/\[(ITEM_OP|(?:COMPANION_)?ITEM_(?:GAINED|LOST|RENAMED)|LOCATION_ITEM|GOLD):([^\[\]]+)\]/g,function(tag,key,body,at){
    var f=body.split("|").map(function(s){return s.trim();}),block=tagBlockIndex(spans,at),op={at:at,block:block};
    if(key==="GOLD"){
      var g=goldTagParse(tag);
      if(!g.ok||!/^\[GOLD:\s*[+-]?\d/.test(tag)||!isFinite(g.cp)||Math.abs(g.cp)>GOLD_TAG_MAX_CP)itemIssue("invalid payment");
      payments.push(g.cp);trade.push({block:block,cp:g.cp});return "";
    }
    if(key==="ITEM_OP"){
      op.fields=itemFields(body);
      /* #905: the same move written twice with nothing between the two tags is one move (#893's rule: a tag repeated by
         mistake). A move told again after prose or another tag is a second move: there and back and there again is three. */
      var told=op.fields[0]==="move"?op.fields.join("|"):"";
      var again=told&&told===lastMove&&!/\S/.test(text.slice(lastEnd,at));
      lastMove=told;lastEnd=at+tag.length;
      if(again)return "";
      if(f[0]==="move"&&(f[2]==="here"||f[3]==="here")&&changing)itemIssue("choose the place before moving items");
    }else{
      var companion=key.indexOf("COMPANION_")===0,who=companion?f.shift():"hero";
      if(companion&&(!who||who==="hero"||who==="here"))itemIssue("invalid companion");
      var q=_qtyParse(f[0]),name=itemLabel(q.base);
      if(q.clamped||f.length!==(/RENAMED$/.test(key)||key==="LOCATION_ITEM"?2:1))itemIssue("invalid "+key);
      if(key==="LOCATION_ITEM"){
        if(changing||!place||!/^(placed|taken)$/.test(f[1]))itemIssue("unresolved placement");
        if(f[1]==="taken"&&kindDef().stashQuantities)itemIssue("a stash pickup requires an actor");
        op.map=true;
        op.fields=f[1]==="placed"?["create","here",name,q.n]:["destroy",itemResolve(idx,"here",name),"here",q.n];
      }else if(/GAINED$/.test(key)){
        var local=!paid[block]&&place&&place.rows.some(function(r){return stashKey(r.name)===stashKey(name);});
        if(local&&changing)itemIssue("choose the place before pickup");
        op.fields=local?["move",itemResolve(idx,"here",name),"here",who,q.n]:["create",who,name,q.n];
      }else{
        var ref=itemResolve(idx,who,name);
        op.fields=/LOST$/.test(key)?["destroy",ref,who,q.n]:["update",ref,who,"name",f[1]];
      }
    }
    ops.push(op);return "";
  });
  if(/\[(?:ITEM_OP|(?:COMPANION_)?ITEM_(?:GAINED|LOST|RENAMED)|LOCATION_ITEM|EQUIPPED|WORN|GOLD)\b/.test(rest))itemIssue("incomplete or unresolved item operation");
  trade.forEach(function(t){
    if(t.cp<0)return;/* #905: coin spent is a fact the purse settles (itemBatch); it needs no goods beside it - a toll, a bribe, a gift */
    if(!ops.some(function(o){
      var f=o.fields;
      return o.block===t.block&&t.block>=0&&(f[0]==="create"&&f[1]==="hero"||t.cp>0&&f[0]==="destroy"&&f[2]==="hero");
    }))itemIssue("payment has no matching item in its block");
  });
  return {ops:ops,payments:payments,index:idx};
}
function itemOpsFromText(ws,text,commit,receipt){
  var plan=itemStoryPlan(ws,text);
  if(!plan)return [];
  var ctx=receipt||{turn:ws.turn};
  ctx.itemPayments=plan.payments;
  return itemBatch(ws,plan.ops,commit,ctx);
}
function itemLandStory(ws,text,R){
  var plan=R.itemPlan;
  if(!plan||R.villageTradeRefused)return;
  R.itemPayments=plan.payments;
  var packs=keyedDict();
  itemHolders(ws).forEach(function(h){packs[h.name]=h.sheet.inventory||[];});
  var log=itemBatch(ws,plan.ops,true,R),losses=[];

  plan.ops.forEach(function(op,i){
    var f=op.fields,old=plan.index[f[1]];
    if(f[0]==="create"&&!op.map){
      var total=0;
      plan.ops.forEach(function(other){
        var g=other.fields;
        if(g[0]==="create"&&g[1]===f[1]&&itemBaseName(g[2])===itemBaseName(f[2]))total+=+g[3];
      });
      duplicateItemGrantWarning(packs[f[1]],f[2],total,f[1]==="hero"?null:f[1],R,text);
      _itemDefCandidate(f[2],R);
    }
    R.muts.push((f[0]==="create"||f[0]==="destroy"?"":"Inventory: ")+log[i]);
    if(!old||op.map)return;
    if(f[0]==="destroy"||f[0]==="use"||f[0]==="move"&&f[2]!=="here"&&f[2]!==f[3]){
      _clearConsumablePending(old.holder==="hero"?null:old.holder,old.name);
      if(f[0]==="destroy"&&f[2]==="hero"){
        var names=[],n=f[3]||itemPhysicalUnits(old);
        while(n-->0)names.push(old.name);
        wantedLossRecords(losses,rBlockAt(R,text,op.at),op.at,names,R.muts.length);
      }
    }
  });
  if(losses.length)R.wantSettle=wantedSaleSettle(R,text,losses);
}
/* Existing name-based receipts can prove a transfer, but a name alone cannot
   distinguish a returned item from a second copy. Keep disputed changes visible. */
function itemLegacyQuestions(text,pending,ask){
  var rows=worldState.character.inventory||[],i,m,n,tag;
  for(i=0;i<pending.length;i++){
    m=pending[i];if(m[1])continue;
    var q=_qtyParse(m[3]);
    n=inventoryCountOf(rows,q.base);
    if(!n||itemProfile(q.base,1).kind==="stack"||/\[GOLD:\s*-/.test(text))continue;
    tag="You — "+m[3];
    var at=ask.indexOf(tag);
    if(at>=0)ask.splice(at,1);
    ask.push(q.base+" · carried "+n+" → "+(n+q.n)+". Is this a separate copy?");
  }
  if(!/\[COMPANION_ITEM_GAINED:/.test(text))return;
  var paid=keyedDict(),re=/\[COMPANION_ITEM_GAINED:[^|\]]+\|([^\]]+)\]/g,spans=tagBlockSpans(text),key;
  while((m=re.exec(text))){
    key=_itemPairK(m[1],tagBlockIndex(spans,m.index));
    paid[key]=(paid[key]||0)+_qtyParse(m[1]).n;
  }
  re=/\[ITEM_LOST:([^\]]+)\]/g;
  while((m=re.exec(text))){
    key=_itemPairK(m[1],tagBlockIndex(spans,m.index));q=_qtyParse(m[1]);
    var covered=Math.min(q.n,paid[key]||0);paid[key]=(paid[key]||0)-covered;
    if(covered===q.n)continue;
    n=inventoryCountOf(rows,q.base);
    if(n)ask.push(q.base+" · carried "+n+" → "+Math.max(0,n-q.n)+". Confirm the additional loss?");
  }
}
/* #905 (owner 2026-12-24, "Facts only, ask on loss"): THE ENGINE CHECKS WHAT IT KNOWS, NEVER HOW A THING WAS WORDED. A 40-turn
   played run had 16 replies refused and none rightly: the checks here read the PLAYER'S action against word lists ("toss" is
   not "throw away", "salt meat" is not "travel rations") and asked for a character's name the game itself hides. They are
   gone. What stays is what the engine knows for certain (itemBatch: the item exists, the named holder holds it, there are
   enough, a party holder takes part) and the player's own plain no (ITEM_DECLINES). One guard replaces the lists: a
   one-of-a-kind item that would leave the party is put to the player on the exchange card (itemLossAsks).
   NOT CHANGED: what the party GAINS. An item taken from someone outside the party still needs its witnessed handoff
   (itemTakeEvidence), and a new item its evidence or the card (custodyEvidence, inventory.js). None of the 16 was one. */
function itemTakeEvidence(ws,f,intent,prose,gain,text){
  var name=f[2],n=name==="hero"||name==="here"?null:wsNpcByName(name);
  if(!n||n.partyMember)return;
  var mem=memory&&memory.npcs&&ownValue(memory.npcs,name);
  var who=name.split(" (")[0].toLowerCase(),said=prose.toLowerCase();
  var named=" "+intent.toLowerCase().replace(/[^a-z0-9\u00c0-\uffff]+/g," ")+" ";
  var giver=who.split(/[^a-z0-9\u00c0-\uffff]+/).some(function(w){
    return w.length>1&&!/^(?:king|queen|the|prince|princess|captain|lord|lady|sir|of)$/.test(w)&&named.indexOf(" "+w+" ")>=0;
  });
  if(!giver)itemIssue("the handoff does not name "+name);
  if(mem&&mem.lastSeenAt&&mem.lastSeenAt!==currentNodeKey()||said.indexOf(who)<0||
     !/\b(?:gives?|gave|hands?|returns?|takes?|took|accepts?|passes?|receives?|lends?|presses?|places?)\b/i.test(prose)||
     !/\b(?:take|accept|collect|retrieve|recover|pick up|bring back|borrow|receive|gather)\b/i.test(intent)||
     custodyEvidence(gain,intent,prose,true,text)!==true)itemIssue("no witnessed handoff with "+name);
}
var ITEM_DECLINES={
  move:/\b(?:without (?:taking|returning|leaving|giving|placing|dropping|handing|accepting|moving)|(?:never|don't|do not|refuse to|won't) (?:take|give|move|leave|return|hand|accept|drop|put|place|stash|surrender|transfer))\b/i,
  equip:/\b(?:without (?:wearing|equipping|removing|taking off)|(?:never|don't|do not|refuse to|won't) (?:wear|equip|unequip|remove|put on|take off))\b/i,
  use:/\b(?:without (?:using|consuming|spending)|(?:never|don't|do not|refuse to) (?:use|eat|drink|consume|spend|activate))\b/i,
  destroy:/\b(?:without (?:\w+(?:,| or| and|, or|, and) )*(?:destroying|breaking|burning|selling|discarding|throwing|losing)|(?:never|don't|do not|refuse to|won't|will not) (?:destroy|break|burn|sell|discard|throw|lose))\b/i
};
var ITEM_DECLINE_SAYS={move:"you declined that handoff",equip:"you declined that equipment change",use:"you declined that use",destroy:"you declined that loss"};
function itemReviewProposal(ws,text,action,roll){
  var labels=/\[(?:(?:COMPANION_)?ITEM_(?:GAINED|LOST)|ITEM_RENAMED):([^\]]+)\]/g,match;
  while((match=labels.exec(text)))if(match[1].split("|").some(function(label){return /^I[1-9]\d*$/i.test(_qtyParse(label).base);}))itemIssue("use the item reference in ITEM_OP");
  if(text.indexOf("[ITEM_OP")<0)return;
  if(!ws||!ws.itemRegistry)itemIssue("items are not registered");
  itemOpsFromText(ws,text,false);
  var tr=ws.transcript||[],gm=tr[tr.length-1],pc=tr[tr.length-2];
  var intent=roll&&gm&&gm.r==="gm"&&gm.t===ws.turn&&pc&&pc.r==="player"&&pc.t===gm.t-1?String(pc.x||""):action;
  var index=itemRegistryIndex(ws),prose=cleanTxt(text);
  text.replace(/\[ITEM_OP:([^\[\]]+)\]/g,function(tag,body){
    var f=itemFields(body);
    if(f[0]==="update"&&f[3]==="equipped")f=["equip",f[1],f[2],f[4]];
    if(f[0]==="update"&&f[3]==="owner"){
      var old=index[f[1]].owner,donor=wsNpcByName(old);
      if(f[2]!=="hero"||!donor||!donor.partyMember||npcIsDead(donor)||!donor.charSheet||donor.charSheet.splitLoc&&donor.charSheet.splitLoc.location)itemIssue("no confirmed gift from "+old);
    }
    var kind=f[0]==="move"?(f[2]!==f[3]?"move":""):f[0];
    if(Object.prototype.hasOwnProperty.call(ITEM_DECLINES,kind)&&ITEM_DECLINES[kind].test(intent))itemIssue(ITEM_DECLINE_SAYS[kind]);
    if(kind==="move"){
      var gain=[tag,null,"",index[f[1]].name];
      itemTakeEvidence(ws,f,intent,prose,gain,text);
      /* the gain reader is for what comes from OUTSIDE the party; a companion handing the hero an item is the party's own (#905 review) */
      var giver=wsNpcByName(f[2]),inParty=f[2]==="hero"||!!(giver&&giver.partyMember);
      if(f[3]==="hero"&&!inParty&&custodyEvidence(gain,intent,prose,true,text)===false)itemIssue("you declined that item");
    }
    return tag;
  });
}
/* THE ONE GUARD (#905): what a reply would take from the party for good, as lines for the exchange card. One-of-a-kind means
   not a stack: a single object or a charged device. Leaving the party means destroyed, used up, or handed to someone who is
   not of the party. An item put down at the place the party stands in is not asked: it is on the map and can be picked up. */
/* What the guard reads of a reply. A canon claim (a death) makes the planner stand aside: the engine files the claim and the
   rest apart, by the older tags. The guard reads the ITEM tags of the whole all the same, or a one-of-a-kind item would be
   lost unasked beside every death (review 2). It does not read the coin there: the rule that coin gained needs goods in its
   block is the commit's, judged on each part, and read across the whole it refused a kill's loot beside a ration eaten
   earlier in the reply (review 4). */
function itemGuardText(text){
  text=String(text||"");
  /* a marker written without its brackets is one too (the commit restores it later, tagRestoreBareMarkers; review 5) */
  if(!/CANON_TXN_(?:BEGIN|END)\b/.test(text))return text;
  return text.replace(/\[?CANON_TXN_(?:BEGIN|END)\b[^\]\n]*\]?/g,"").replace(/\[GOLD:[^\]]*\]/g,"");
}
function itemLossAsks(ws,text){
  var out=[];
  if(!ws||!ws.itemRegistry)return out;
  var plan=itemStoryPlan(ws,itemGuardText(text));
  if(!plan)return out;
  var leaving=keyedDict();
  /* read as the PARTY_MEMBER handler reads it: the name resolved (a first name, an alias), any value but true a departure */
  String(text||"").replace(/\[PARTY_MEMBER:([^|\]]+)\|([^\]]+)\]/g,function(tag,who,val){
    var name=resolveNpcName(who.trim()),gone=wsNpcByName(name);
    leaving[itemKey(gone?gone.name:name)]=val.trim().toLowerCase()!=="true";return tag;
  });
  function party(name){
    if(name==="hero")return true;
    var n=wsNpcByName(name);
    return !!(n&&n.partyMember)&&!leaving[itemKey(n.name)];/* one who leaves in this reply takes the item out of the party */
  }
  var asked=keyedDict();
  plan.ops.forEach(function(op){
    var f=op.fields,e=plan.index[f[1]];
    if(!e||op.map||e.kind==="stack"||asked[f[1]]||!party(e.holder))return;
    var whose=e.holder==="hero"?"":" ("+e.holder+")",line="";
    if(f[0]==="destroy"||f[0]==="use"&&e.kind==="object"&&itemProfile(e.name,1).kind==="stack")line="Lose \u00b7 "+e.name+whose;
    else if(f[0]==="move"&&f[3]!=="here"&&!party(f[3]))line="Give \u00b7 "+e.name+whose+" \u2192 "+f[3];
    if(line){asked[f[1]]=true;out.push(line);}
  });
  return out;
}
/* Trusted UI plans use structured fields. Text from a model can never carry
   a private patch, authorize a rest or reverse a journal entry. */
function itemSyncPack(ws,rows){
  var idx=itemRegistryIndex(ws),keep=keyedDict(),order=[];
  var ops=rows.map(function(r){
    if(!r.instance)return {fields:["create","hero",r.name,r.qty],ordered:order};
    var ref=r.instance.ref;keep[ref]=true;
    return {fields:["update",ref,"hero","sync"],sync:r,ordered:order,uuid:r.instance.uuid};
  });
  Object.keys(idx).forEach(function(ref){
    if(idx[ref].holder==="hero"&&!keep[ref])ops.push({fields:["destroy",ref,"hero"]});
  });
  itemBatch(ws,ops,true,{order:order});
}
function itemLedger(ws,plan,key){
  var net=plan.netCp,ctx={turn:ws.turn,itemPayments:[-net]},muts;
  try{
    if(typeof net!=="number"||!isFinite(net)||net!==Math.floor(net))itemIssue("invalid trade total");
    var idx=itemRegistryIndex(ws),ops=plan.lines.map(function(l){
      var n=l.qty,name=itemLabel(l.name);
      if(l.kind==="buy")return {fields:["create","hero",name,n]};
      if(l.kind==="sell")return {fields:["destroy",itemResolve(idx,"hero",name),"hero",n]};
      if(key!==currentNodeKey()||!/^(stow|take)$/.test(l.kind))itemIssue("invalid chest or trade line");
      var from=l.kind==="take"?"here":"hero";
      return {fields:["move",itemResolve(idx,from,name),from,from==="hero"?"here":"hero",n]};
    });
    muts=itemBatch(ws,ops,true,ctx);
  }catch(err){
    if(!err.custody)throw err;
    console.warn("[ledger] "+err.message);return {ok:false,reason:err.message,muts:[]};
  }
  plan.lines.forEach(function(l){
    if(l.kind!=="sell")return;
    var w=l.wantKey!=null?retireWantedAt({key:key},l.name,l.wantKey):null;
    if(w)muts.push("Want met: "+w.item+(w.by?" ("+w.by+")":""));
    _clearConsumablePending(null,l.name);
  });
  if(net)muts.push((net<0?"+":"-")+fmtCoin(Math.abs(net)));
  if(ctx.moveGrp)ws.stashUndoGrp=ctx.moveGrp;else delete ws.stashUndoGrp;
  ledgerLog(muts,"ledger");
  return {ok:true,muts:muts,grp:ctx.moveGrp||null};
}
/* The place already reflects the journal. Only the refreshed library pack
   needs the other half. A village resident may be outside the active party. */
function itemReplayReceipt(ws,sheet,e){
  var view={character:sheet,npcs:[],itemRegistry:ws.itemRegistry};
  var name=e.pack.name,n=e.pack.units;
  var f=e.action==="placed"?["destroy",itemResolve(itemRegistryIndex(view),"hero",name),"hero",n]:["create","hero",name,n];
  itemBatch(view,[{fields:f,replayOwner:sheet===ws.character?"hero":sheet.name}],true);
}
function itemUndo(ws,group,muts){
  var idx=itemRegistryIndex(ws);
  var ops=group.map(function(e){
    if(e.key!==currentNodeKey())itemIssue("the stash is no longer here");
    var actor=e.by===ws.character.name?"hero":e.by,placed=e.action==="placed",from=placed?"here":actor;
    if(!e.pack){
      if(!placed)itemIssue("no receipt for the removed copy");
      return {fields:["destroy",itemResolve(idx,"here",e.name),"here",e.units],uuid:e.uuid,map:true};
    }
    var ref=e.uuid?Object.keys(idx).filter(function(k){return idx[k].uuid===e.uuid;})[0]:itemResolve(idx,from,e.name);
    if(!ref||idx[ref].name!==e.name||e.pack.units!==e.units)itemIssue("the recorded copy is unavailable");
    return {fields:["move",ref,from,placed?actor:"here",e.units],uuid:e.uuid};
  });
  var log=itemBatch(ws,ops,true,{turn:ws.turn,undo:true});
  log.forEach(function(line){muts.push(line);});
}
