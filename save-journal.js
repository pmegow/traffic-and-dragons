/* #865. The three historical values remain readable in place. Removing the
   undo record publishes them together. Recovery is idempotent, even if power
   is lost again during rollback. This is not a lock for concurrent writers. */
var LIVE_UNDO_K="tnd_turn_undo_v1",LIVE_UNDO_LIMIT=524288;
var liveSaveFailed=null,liveSaveError=null;
function liveErrorKind(e){
  if(e&&e.code==="UNDO_LIMIT")return "limit";
  if(e&&(e.name==="QuotaExceededError"||e.name==="NS_ERROR_DOM_QUOTA_REACHED"||e.code===22||e.code===1014))return "quota";
  return "error";
}
function liveRead(k){
  /* A non-durable shadow must never serve as proof of a durable write. */
  if(typeof localStorage==="undefined"){
    if(typeof window!=="undefined")throw new Error("local storage is unavailable");
    return store.get(k);
  }
  return localStorage.getItem(k);
}
function livePut(k,v){
  try{
    if(v===null)store.del(k);else store.set(k,v);
    if(liveRead(k)!==v)throw new Error("storage did not retain "+k);
  }finally{
    if(typeof localStorage!=="undefined"){delete _mKeys[k];delete _m[k];}
  }
}
/* Detect a corrupt record or an unrelated write before applying a patch.
   Checksums catch accidental damage, they are not authentication. */
function liveDigest(s){
  if(s===null)return "-";
  var a=5381,b=0,i,c;
  for(i=0;i<s.length;i++){c=s.charCodeAt(i);a=((a*33)^c)>>>0;b=(b*65599+c)>>>0;}
  return s.length+"."+a+"."+b;
}
/* A literal stores replaced bytes. A pair copies an unchanged run from the
   installed value. Small anchors let a long archive move when a header grows.
   Probe only a bounded window per block to avoid quadratic scans. */
function liveUndoParts(old,next){
  if(old===null)return null;
  if(next===null)return [old];
  var parts=[],i=0,j=0,lit=0,end=old.length,n=next.length,hit,start;
  while(i<end&&j<n){
    if(old.charCodeAt(i)!==next.charCodeAt(j)){
      if(i+128>end)break;
      hit=next.slice(j,j+32768).indexOf(old.slice(i,i+128));
      if(hit<0){i+=1024;continue;}
      j+=hit;
    }
    if(i>lit)parts.push(old.slice(lit,i));
    start=j;
    while(i<end&&j<n&&old.charCodeAt(i)===next.charCodeAt(j)){i++;j++;}
    parts.push([start,j-start]);lit=i;
  }
  if(lit<end)parts.push(old.slice(lit));
  return parts;
}
function liveUndoValue(row,current,index){
  var sig=liveDigest(current);
  if(!row||!(row instanceof Array)||row.length!==3)throw new Error("invalid recovery row");
  if(sig===row[0])return current;
  if(sig!==row[1])throw new Error("the live value matches neither saved generation");
  var parts=row[2],s=parts===null?null:"",p,i,at=0;
  if(parts&&typeof parts.slot==="string"&&index<3){
    s=liveRead(campSlotKey(parts.slot,["ws","sl","mem"][index]));
  }else if(parts!==null){
    if(!(parts instanceof Array))throw new Error("invalid recovery data");
    for(i=0;i<parts.length;i++){
      p=parts[i];
      if(typeof p==="string")s+=p;
      else{
        if(!(p instanceof Array)||p.length!==2||current===null||p[0]!==Math.floor(p[0])||p[1]!==Math.floor(p[1])||p[0]<at||p[1]<1||p[0]+p[1]>current.length)throw new Error("invalid recovery range");
        at=p[0]+p[1];s+=current.slice(p[0],at);
      }
    }
  }
  if(liveDigest(s)!==row[0])throw new Error("the saved recovery bytes are damaged");
  return s;
}
function recoverLiveTurn(){
  var bytes=liveRead(LIVE_UNDO_K);
  if(bytes===null)return true;
  var record=JSON.parse(bytes),keys=[WSK,SLK,MEM_KEY],writes=[],i;
  /* #866: a cloud-backed switch (#395) intentionally had no local room for a second full copy.
     Roll forward when every live key already matches the target digests; refuse a torn half-switch
     so boot never loads mixed campaign generations. */
  if(record&&record.v===1&&record.mode==="cloud-switch"){
    keys.push(ACTIVE_CAMP_K);
    if(!(record.target instanceof Array)||record.target.length!==4||record.check!==liveDigest(JSON.stringify([record.from,record.to,record.target])))throw new Error("invalid local recovery record");
    for(i=0;i<4;i++)if(liveDigest(liveRead(keys[i]))!==record.target[i])throw new Error("an interrupted cloud-backed campaign switch left mixed local data — reload your campaign from the cloud");
    livePut(LIVE_UNDO_K,null);
    console.warn("[save] completed cloud-backed switch marker cleared on recovery");
    return true;
  }
  if(record&&record.rows&&record.rows.length===4)keys.push(ACTIVE_CAMP_K);
  if(!record||record.v!==1||!(record.rows instanceof Array)||record.rows.length!==keys.length||record.check!==liveDigest(JSON.stringify(record.rows)))throw new Error("invalid local recovery record");
  for(i=0;i<keys.length;i++){
    var cur=liveRead(keys[i]),old=liveUndoValue(record.rows[i],cur,i);
    if(old!==cur)writes.push({k:keys[i],v:old,delta:(old||"").length-(cur||"").length});
  }
  writes.sort(function(a,b){return a.delta-b.delta;});
  for(i=0;i<writes.length;i++)livePut(writes[i].k,writes[i].v);
  livePut(LIVE_UNDO_K,null);
  console.warn("[save] interrupted turn rolled back to the previous local save");
  return true;
}
function liveReady(){
  try{return recoverLiveTurn();}
  catch(e){console.error("[save] recovery blocked",e);if(typeof showToast==="function")showToast("Local save recovery failed: "+e.message,9000);return false;}
}
function livePublish(next,targetId,opts){
  recoverLiveTurn();
  var keys=[WSK,SLK,MEM_KEY],old=[],rows=[],changed=[],i,prevId=null,slotId=null,cloudSwitch=false;
  if(targetId!==undefined){prevId=getActiveCampId();slotId=prevId;keys.push(ACTIVE_CAMP_K);next.push(targetId||null);}
  else if(typeof getActiveCampId==="function"){slotId=getActiveCampId();}
  for(i=0;i<keys.length;i++){
    old[i]=liveRead(keys[i]);
    if(next[i]===undefined)throw new Error("missing "+keys[i]);
    if(old[i]!==next[i])changed.push(i);
    var was=liveDigest(old[i]);
    /* The outgoing slot already carries this exact value in a #337 switch or backed pull. */
    var backed=slotId&&i<3&&old[i]!==null&&old[i]===liveRead(campSlotKey(slotId,["ws","sl","mem"][i]));
    rows.push(old[i]===next[i]?[was,was,null]:[was,liveDigest(next[i]),backed?{slot:slotId}:liveUndoParts(old[i],next[i])]);
  }
  if(!changed.length){liveSaveError=null;return true;}
  if(changed.length===1&&changed[0]!==3){i=changed[0];livePut(keys[i],next[i]);liveSaveError=null;return true;}
  var journal=JSON.stringify({v:1,rows:rows,check:liveDigest(JSON.stringify(rows))});
  if(journal.length>LIVE_UNDO_LIMIT){
    if(targetId!==undefined&&opts&&opts.cloudBacked){
      var tgtDigests=[liveDigest(next[0]),liveDigest(next[1]),liveDigest(next[2]),liveDigest(next[3])];
      journal=JSON.stringify({v:1,mode:"cloud-switch",from:prevId,to:targetId||null,target:tgtDigests,check:liveDigest(JSON.stringify([prevId,targetId||null,tgtDigests]))});
      cloudSwitch=true;
    }else{
      var limErr=new Error("the recovery record exceeds the local save limit");limErr.code="UNDO_LIMIT";throw limErr;
    }
  }
  livePut(LIVE_UNDO_K,journal);
  try{
    /* #733 requires the world backup to precede converted map memory. */
    for(i=0;i<changed.length;i++){
      var ix=changed[i];
      if(ix===3){
        try{setActiveCampId(next[ix]);if(liveRead(ACTIVE_CAMP_K)!==next[ix])throw new Error("active campaign id write failed");}
        finally{if(typeof localStorage!=="undefined"){delete _mKeys[ACTIVE_CAMP_K];delete _m[ACTIVE_CAMP_K];}}
      }else livePut(keys[ix],next[ix]);
    }
    livePut(LIVE_UNDO_K,null);
    liveSaveError=null;
    return true;
  }catch(e){
    if(cloudSwitch){
      try{
        for(i=changed.length-1;i>=0;i--){
          var rx=changed[i];
          if(rx===3){
            try{setActiveCampId(old[rx]);if(liveRead(ACTIVE_CAMP_K)!==old[rx])throw new Error("active campaign id rollback failed");}
            finally{if(typeof localStorage!=="undefined"){delete _mKeys[ACTIVE_CAMP_K];delete _m[ACTIVE_CAMP_K];}}
          }else livePut(keys[rx],old[rx]);
        }
        livePut(LIVE_UNDO_K,null);
      }catch(r){throw new Error(e.message+" (recovery pending: "+r.message+")");}
      throw e;
    }
    try{recoverLiveTurn();}catch(r){throw new Error(e.message+" (recovery pending: "+r.message+")");}
    throw e;
  }
}
function persistLiveTurn(){
  if(memoryOwnerMismatch(worldState,memory))throw new Error("memory belongs to another campaign");
  memoryOwnerStamp();
  return livePublish([serializeWorldState(),JSON.stringify(sessionLog),JSON.stringify(memory)]);
}
function liveFailure(e){
  liveSaveFailed=worldState;
  liveSaveError={message:String((e&&e.message)||e||"save failed"),kind:liveErrorKind(e)};
  console.error("[save] local turn not published",e);
  if(typeof showToast==="function")showToast("Local save failed: "+liveSaveError.message+"."+(liveSaveError.kind==="quota"?" Keep this tab open. Free space or export your campaign.":" Keep this tab open and export your campaign if this persists."),9000);
  return false;
}
function saveWholeTurn(){
  try{inventoryStampWorld(worldState);persistLiveTurn();liveSaveFailed=null;liveSaveError=null;return true;}
  catch(e){return liveFailure(e);}
}

/* The existing core and memory save doors stage into a synchronous turn.
   Outside that scope a failed full save may only be retried as a whole. */
var liveBatch=null;
function persistCore(){
  var ws=serializeWorldState(),sl=JSON.stringify(sessionLog);
  if(liveBatch){liveBatch[0]=ws;liveBatch[1]=sl;return true;}
  if(liveSaveFailed&&liveSaveFailed===worldState)return saveWholeTurn();
  recoverLiveTurn();
  return livePublish([ws,sl,liveRead(MEM_KEY)]);
}
function stageLocalTurn(){
  if(liveBatch)return liveFailure(new Error("nested turn save"));
  liveBatch=[];
  try{
    if(saveCore()===false||saveMem()===false)return false;
    if(liveBatch.length)livePublish(liveBatch);
    liveSaveFailed=null;
    return true;
  }catch(e){return liveFailure(e);}
  finally{liveBatch=null;}
}
