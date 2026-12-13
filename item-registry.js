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
  var def=itemLookup(name),uses=String(def&&def.uses||"").toLowerCase().trim();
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
  for(var i=0;i<ns.length;i++)if(ns[i]&&ns[i].charSheet&&ns[i].charSheet!==ws.character)out.push({name:ns[i].name,sheet:ns[i].charSheet,npc:ns[i]});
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
function itemRegistryIndex(ws){
  var out=keyedDict(),ids=keyedDict();
  function record(row,h){
    var a=row&&row.instance;if(!a)return;
    itemCheck(row);
    if(a.imported)return;
    if(out[a.ref]||ids[a.uuid])itemIssue("duplicate item reference "+a.ref);
    ids[a.uuid]=true;
    out[a.ref]={name:row.name,holder:h.name,uuid:a.uuid,ref:a.ref,kind:a.kind,charges:a.charges,maxCharges:a.maxCharges,rechargeMethods:a.rechargeMethods.slice()};
  }
  itemWalk(ws,record);
  var places=ws.itemRegistry&&ws.itemRegistry.places||{};
  Object.keys(places).forEach(function(key){
    places[key].forEach(function(r){record(r,{name:"location "+JSON.parse(key)[0]});});
  });
  return out;
}
/* Only run at admission or after a real write. No counter advance or ID generation
   in a prompt, a preview, or a read-only inventory display. */
function itemRegistryAdmit(ws){
  if(!ws||!ws.character)return false;
  var reg=ws.itemRegistry||{next:1},changed=!ws.itemRegistry,holders=itemHolders(ws),i;
  if(reg.next!==Math.floor(reg.next)||reg.next<1||reg.next>=9007199254740991)itemIssue("invalid registry counter");
  for(i=0;i<holders.length;i++){
    var sheet=holders[i].sheet;
    if(!sheet.inventory)continue;
    var problem=invSheetIssue(sheet);if(problem)itemIssue(problem);
  }
  var known=itemRegistryIndex(ws);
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
      if(a&&a.kind!=="object")continue;
      var p=itemProfile(r.name,r.qty);
      if(a){
        if(p.kind!=="object"){p.uuid=a.uuid;p.ref=a.ref;r.instance=p;changed=true;}
        continue;
      }
      if(p.kind==="device"&&r.qty>1){
        var count=r.qty;r.qty=1;
        for(var n=1;n<count;n++){
          var twin=JSON.parse(JSON.stringify(r));twin.equipped=false;rows.push(twin);
        }
      }
      r.instance=itemAssign(reg,p);changed=true;
    }
  }
  ws.itemRegistry=reg;return changed;
}
function itemRegistryRest(ws){
  if(!ws||!ws.itemRegistry)return;
  itemWalk(ws,function(row,h){
    var a=row.instance;
    if(a&&a.kind==="device"&&a.rechargeMethods.indexOf("rest")>=0&&(!h.npc||h.npc.partyMember&&!npcIsDead(h.npc)))a.charges=a.maxCharges;
  });
}
function itemDisplayCharge(row){
  var a=row&&row.instance;
  return a&&a.kind==="device"?" · "+a.charges+"/"+a.maxCharges+" charges":"";
}
function itemPromptRules(){
  return "\nITEM IDENTITIES: The live ITEM REGISTER assigns permanent short references. Use only listed references, never invent one. For an existing party item these operations supersede the name-only gain/loss pairs. [ITEM_OP:move|I17|hero|Hilde] moves the whole object, [ITEM_OP:move|I17|Hilde|hero|2] transfers two stack units back. Use exact listed holders, hero for the player. Showing, inspecting or keeping something already held changes nothing. Do not emit a second gain or loss. [ITEM_OP:use|I17|1] spends one charge. For a refill actually obtained use [ITEM_OP:recharge|I17|2|water] or magic only when listed. Rest is automatic. For newly acquired goods and purchases use ordinary ITEM_GAINED with the actual name, never a reference. Compatible supplies stack. Keep sales, placement, rewards and coin on their existing paired tags. Never combine ITEM_OP with those tags, name-based transfers, equipment changes, rest or a canon transaction. For ITEM_DEF uses describe a device as N/day, N charges (water), N charges (magic) or N uses.\n";
}
function itemPromptRegister(ws){
  var lines=[];
  itemWalk(ws,function(row,h){
    var a=row.instance;
    if(!a||h.npc&&(!h.npc.partyMember||npcIsDead(h.npc)))return;
    lines.push(a.ref+" "+h.name+" | "+row.name+(a.kind==="stack"?" x"+a.charges:a.kind==="device"?itemDisplayCharge(row)+" ("+a.rechargeMethods.join(", ")+")":""));
  });
  return lines.length?"ITEM REGISTER (reference, holder, item):\n"+lines.join("\n")+"\n":"";
}
/* A complete response is simulated on detached holder lists. Publication has
   no resolvers or fallible steps. A failed second debit cannot spend the first. */
function itemBatch(ws,bodies,commit){
  if(!ws||!ws.itemRegistry)itemIssue("no active item registry");
  var h=itemHolders(ws),sheets=[],reg={next:ws.itemRegistry.next},log=[],seen=keyedDict();
  itemRegistryIndex(ws);
  h.forEach(function(owner){
    if(owner.npc&&(!owner.npc.partyMember||npcIsDead(owner.npc)))return;
    var detached=invDetach(owner.sheet.inventory||[]);
    if(!detached.ok||!Array.isArray(detached.rows))itemIssue("cannot copy "+owner.name+"'s inventory: "+(detached.reason||"not a list"));
    sheets.push({sheet:owner.sheet,name:owner.name,rows:detached.rows});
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
    var moving=JSON.parse(JSON.stringify(r));moving.equipped=false;
    if(n<r.qty){
      if(a.kind!=="stack")itemIssue("indivisible item");
      r.qty=a.charges-=n;moving.qty=n;moving.instance=itemSupply(n);
    }else e.source.rows.splice(e.pos,1);
    if(a.kind==="stack"){
      var target=dest.rows.filter(function(x){return x.instance&&x.instance.kind==="stack"&&itemKey(x.name)===itemKey(r.name)&&invDeepEqual(invExtras(x),invExtras(r));});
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
    return r.name+(n>1?" ×"+n:"")+" moved from "+e.source.name+" to "+dest.name;
  }
  function use(e,f){
    if(f.length!==3)itemIssue("expected an amount");
    var a=e.row.instance,n=amount(f[2]);
    if(a.kind==="object"||a.charges<n)itemIssue("insufficient charges on "+e.row.name);
    a.charges-=n;
    if(a.kind==="stack"){
      if(a.charges)e.row.qty=a.charges;
      else e.source.rows.splice(e.pos,1);
    }
    return e.row.name+" used "+n+" ("+a.charges+" left)";
  }
  function recharge(e,f){
    var a=e.row.instance,n=amount(f[2]);
    if(f.length!==4||a.kind!=="device"||!/^(water|magic)$/.test(f[3])||a.rechargeMethods.indexOf(f[3])<0)itemIssue("invalid recharge source");
    if(a.charges+n>a.maxCharges)itemIssue("recharge exceeds capacity");
    a.charges+=n;return e.row.name+" recharged ("+a.charges+"/"+a.maxCharges+")";
  }
  var actions={move:transfer,use:use,recharge:recharge};
  bodies.forEach(function(body){
    var f=body.split("|").map(function(s){return s.trim();}),found=null;
    if(!Object.prototype.hasOwnProperty.call(actions,f[0])||!/^I[1-9]\d*$/.test(f[1]))itemIssue("invalid item operation");
    if(seen[f[1]])itemIssue("duplicate operation for "+f[1]);
    seen[f[1]]=true;
    sheets.forEach(function(s){
      s.rows.forEach(function(r,i){if(r.instance&&r.instance.ref===f[1])found={source:s,pos:i,row:r};});
    });
    if(!found)itemIssue("unknown or unavailable item "+f[1]);
    log.push(actions[f[0]](found,f));
  });
  if(commit){
    sheets.forEach(function(s){s.sheet.inventory=s.rows;});
    ws.itemRegistry.next=reg.next;
  }
  return log;
}
function itemOperation(ws,body){return itemBatch(ws,[body],true);}
function itemOpsFromText(ws,text,commit){
  if(text.indexOf("[ITEM_OP")<0)return [];
  var bodies=[],rest=text.replace(/\[ITEM_OP:([^\[\]]+)\]/g,function(tag,body){bodies.push(body);return "";});
  if(!bodies.length||/\[ITEM_OP\b/.test(rest))itemIssue("incomplete item operation");
  if(/\[(?:(?:COMPANION_)?ITEM_(?:GAINED|LOST|RENAMED)|LOCATION_ITEM|GOLD|EQUIPPED|CANON_TXN_BEGIN|REST)\b/.test(rest))itemIssue("mixed transfer instructions — use one transaction format");
  return itemBatch(ws,bodies,commit);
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
    var f=body.split("|").map(function(part){return part.trim();});
    if(f[0]==="use"||f[0]==="move"&&f[2]!==f[3]){
      var words=itemPairKey(index[f[1]].name).split(/[^a-z0-9\u00c0-\uffff]+/i);
      var scene=" "+(intent+" "+prose).toLowerCase().replace(/[^a-z0-9\u00c0-\uffff]+/g," ")+" ";
      var mentioned=words.some(function(w){return w.length>1&&(scene.indexOf(" "+w+" ")>=0||scene.indexOf(" "+w+"s ")>=0);});
      if(!mentioned&&!/\b(?:use|consume|eat|drink|pass|give|take|return|hand|move|transfer|accept) (?:it|them)\b/i.test(intent))itemIssue("no action established for "+index[f[1]].name);
      if(f[0]==="use"&&/\b(?:without (?:using|consuming|spending)|(?:never|don't|do not|refuse to) (?:use|eat|drink|consume|spend|activate))\b/i.test(intent))itemIssue("you declined that use");
    }
    if(f[0]==="move"&&f[2]!==f[3]){
      var gain=[tag,null,"",index[f[1]].name];
      if(f[3]==="hero"&&custodyEvidence(gain,intent,prose,true,text)===false)itemIssue("you declined that item");
      if(/\b(?:without (?:giving|moving|handing)|(?:never|don't|do not|refuse to) (?:give|move|hand|transfer))\b/i.test(intent))itemIssue("you declined that handoff");
    }
    if(f[0]==="recharge"&&!(f[3]==="water"?/\b(?:water|well|spring|stream|river|fountain|lake|rain)\b/i:/\b(?:magic\w*|enchant\w*|spell|arcane|ritual)\b/i).test(prose))itemIssue("no recharge source in the scene");
    return tag;
  });
}
/* The legacy pair credits the destination before it debits the source.
   Attach only to that fresh row. A merge keeps the receiving stack's ID. */
function itemAttachTransfer(rows,name,frags){
  var i,j,a;
  for(i=0;i<frags.length;i++){
    a=frags[i]&&frags[i].instance;if(!a)continue;
    for(j=0;j<rows.length;j++){
      var r=rows[j];if(r.instance||itemKey(r.name)!==itemKey(name))continue;
      r.instance=JSON.parse(JSON.stringify(a));
      if(a.kind==="stack")r.instance.charges=r.qty;
      break;
    }
  }
}
/* Location memory records names and counts. Keep the identities of deposited
   party items alongside the allocator, out of prose and retrieved memories. */
function itemPlace(ws,mv,fragment){
  var reg=ws.itemRegistry,places=reg.places||(reg.places={});
  var key=JSON.stringify([mv.key,stashKey(mv.name)]),list=places[key]||[],n=mv.units||1;
  var sh=mv.pack&&(stashActorSheet(mv.by)||ws.character),a,r;
  if(mv.action==="placed"){
    if(!sh)return;
    n=mv.pack.units;
    a=fragment&&fragment.instance;
    if(!a)a=itemAssign(reg,itemSupply(n));
    if(a.kind==="stack")a.charges=n;
    list.push({name:mv.name,qty:n,instance:a});places[key]=list;
  }else if(mv.action==="taken"){
    while(n>0&&list.length){
      r=list[0];
      if(r.qty>n){r.qty-=n;r.instance.charges=r.qty;break;}
      n-=r.qty;list.shift();
      if(sh)itemAttachTransfer(sh.inventory,mv.pack.name,[r]);
    }
    if(!list.length)delete places[key];
  }
}
