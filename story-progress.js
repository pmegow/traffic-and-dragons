/* #861. Check the proposal against the pre-turn ledger. A rejection after
   QUEST is too late for milestone XP, a rejection after ARC_COMPLETE too
   late for the arc wall. Neither this pass nor a retry changes that ledger. */
function progressRefuse(reason){
  var err=new Error("Progress did not match the record ("+reason+"). Retry or clarify the outcome.");
  err.progress=true;err.storyReview=true;console.warn("[progress] "+err.message);throw err;
}
/* A quest born in an arc can have an entirely different title. Check the
   arc's own stated object as well as any checklist. Only use a simple noun
   phrase, so “recover from the fever” cannot demand an item named fever. */
function missingRecoveryObject(goal,prose){
  var m=String(goal||"").toLowerCase().match(/\b(?:recover|retrieve|obtain|reclaim|bring back|secure|fetch)\s+(?:the|a|an|his|her|their|our|your)\s+([a-z'-]+(?: [a-z'-]+){0,4})(?:[.!?,;]|$)/);
  if(!m||/\b(?:and|or|from|for|to|of|with|in|by|at|before|after)\b/.test(m[1]))return false;
  var noun=m[1].split(" ").pop(),p=String(prose||"").toLowerCase();
  if(!/^[a-z][a-z'-]+$/.test(noun))return false;
  var obj="(?:[a-z'-]+ ){0,4}"+noun+"\\b";
  var recovered=new RegExp("\\b(?:recover|retrieve|receive|obtain|deliver|return|reclaim|no longer need)(?:s|ed|d)? "+obj);
  if(recovered.test(p.replace(/\b(?:fail(?:ed)? to|cannot|can't|unable to|never|did not|do not|don't) (?:recover|retrieve|obtain|reclaim|fetch)\b/g,"")))return false;
  return /\b(?:flee|escape|return|leave|retreat) empty[- ]handed\b/.test(p)||
    new RegExp("\\b(?:without |(?:fail(?:ed)? to|cannot|can't|unable to|never|did not|do not|don't) (?:recover|retrieve|obtain|reclaim|fetch) )"+obj+
      "|\\b(?:leave|left) "+obj+" behind|\\b"+noun+" (?:remains|stays|is still) (?:in|with|behind)\\b").test(p);
}
function progressConflict(goal,ctx){
  /* These are contradictions, not required routes. Escape can satisfy survival,
     and a report can be delivered by someone other than the player. */
  var p=ctx.prose,a=ctx.action;
  if(missingRecoveryObject(goal,p))return true;
  if(/\b(?:repel|defeat|drive (?:back|off)|vanquish)\b/i.test(goal)&&ctx.disengaged&&
     !/\b(?:repelled|routed|retreat|driven off|surrender|surrenders|flee|driven back|defeated|stand down|withdraw|truce)\b/i.test(p))return true;
  if(/\b(?:uncover|discover|expose|identify|determine|learn)\b/i.test(goal)&&ctx.rest&&
     !/\b(?:learn|learned|reveals?|revealed|uncover|discover|identify|deduce|confess(?:es)?|realize|decipher|recognize|understand|proves?)\b/i.test(p))return true;
  if(/\b(?:track down|locate|find|capture|catch|apprehend)\b/i.test(goal)&&/\b(?:at large|still missing|unaccounted for|agrees? to (?:investigate|search|look)|will (?:investigate|search|look for))\b/i.test(p)&&!/\b(?:found|finds?|caught|captured|located)\b/i.test(p))return true;
  if(/\b(?:report|deliver|inform|tell)\b/i.test(goal)&&/\b(?:promises? to|agrees? to|will) (?:deliver|tell|report|pass|carry|inform)\b/i.test(p)&&!/\b(?:delivered|received|acknowledges?|confirms?)\b/i.test(p))return true;
  if(/\b(?:reach|arrive|enter|inspect|investigate)\b/i.test(goal)&&/\b(?:permission|leave to|allowed to|passage|admission)\b/i.test(p)&&/\b(?:remain outside|still outside|turn away|not yet|detour|stay behind)\b/i.test(p))return true;
  if(/\b(?:expose|compare|prove|establish)\b/i.test(goal)&&/\b(?:still folded|lies folded|unopened|unexamined|nobody has compared|not yet compared|remains? sealed|not yet proven)\b/i.test(p)&&!/\b(?:confesses|admission of guilt|testifies|proves?|demonstrates?)\b/i.test(p))return true;
  return /\b(?:claim|collect|receive|accept|obtain)\b.*\b(?:fee|payment|reward|pay)\b/i.test(goal)&&
    /\b(?:waive|waived|decline|refuse|forgo|forego|turn down)\b[^.!?\n]{0,48}\b(?:fee|payment|reward|pay)\b/i.test(a+"\n"+p)&&!ctx.paid;
}
function _questPendingKey(t){
  return skeletonTitleKey(t).replace(/^(?:act|arc)\s+(?:i|ii|iii|iv|v|vi|vii|viii|ix|x|one|two|three|four|five)\s*[:.\-\u2013\u2014]\s*/i,"").trim();
}
function _pendingSkeletonTitles(){
  var out=keyedDict(),sk=worldState&&worldState.skeleton,acts=(sk&&sk.acts instanceof Array)?sk.acts:[],i,j,k;
  for(i=0;i<acts.length;i++){
    var a=acts[i];if(!a)continue;
    var arcs=(a.arcs instanceof Array)?a.arcs:[];
    if(a.status==="pending"){
      k=_questPendingKey(a.title);if(k)out[k]=true;
      for(j=0;j<arcs.length;j++){k=_questPendingKey(arcs[j]&&arcs[j].title);if(k)out[k]=true;}
    }else if(a.status==="active"){
      for(j=0;j<arcs.length;j++)if(arcs[j]&&arcs[j].status==="pending"){k=_questPendingKey(arcs[j].title);if(k)out[k]=true;}
    }
  }
  for(i=0;i<acts.length;i++){
    var aa=acts[i];if(!aa||aa.status!=="active")continue;
    k=_questPendingKey(aa.title);if(k)delete out[k];
    var aarcs=(aa.arcs instanceof Array)?aa.arcs:[];
    for(j=0;j<aarcs.length;j++)if(aarcs[j]&&aarcs[j].status==="active"){k=_questPendingKey(aarcs[j].title);if(k)delete out[k];}
  }
  var ql=(worldState&&worldState.questLog instanceof Array)?worldState.questLog:[];
  for(i=0;i<ql.length;i++){k=_questPendingKey(ql[i]&&ql[i].title);if(k)delete out[k];}
  return out;
}
function _npcNameMatcher(nm){
  var s=String(nm||"").trim();
  if(!s)return null;
  var esc=s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  if(/\s/.test(s))return new RegExp("\\b"+esc+"\\b","i");
  if(s.length<4)return null;
  return new RegExp("\\b"+esc+"\\b");
}
function _unintroducedOfferNpc(qTitle,qDesc,prose){
  var npcs=(worldState&&worldState.npcs instanceof Array)?worldState.npcs:[];
  if(!npcs.length)return false;
  var hay=String(qTitle||"")+" "+String(qDesc||""),pTxt=String(prose||"");
  var mNpcs=(typeof memory!=="undefined"&&memory&&memory.npcs)||{},tr=(worldState&&worldState.transcript instanceof Array)?worldState.transcript:[];
  var i,j;
  for(i=0;i<npcs.length;i++){
    var n=npcs[i];
    if(!n||n.dead||n.partyMember||n.introduced||n.met>0)continue;
    var mn=mNpcs[n.name];
    if(mn&&(mn.firstEncounter||mn.lastSeenAt))continue;
    var re=_npcNameMatcher(n.name);
    if(!re||!re.test(hay))continue;
    if(re.test(pTxt))continue;
    var inTr=false;
    for(j=0;j<tr.length;j++){if(tr[j]&&tr[j].x&&re.test(String(tr[j].x))){inTr=true;break;}}
    if(inTr)continue;
    return true;
  }
  return false;
}
function reviewProgress(raw,action){
  var text=String(raw||"");
  if(!/\[(?:QUEST(?:_STEP)?|ARC_COMPLETE|ACT_COMPLETE|COMPANION_AGENDA_DONE):/.test(text))return;
  var log=typeof sessionLog!=="undefined"&&sessionLog||[],prev="",i,j,k,m;
  for(i=log.length-1;i>=0&&i>=log.length-4;i--)if(log[i]&&log[i].role==="assistant"){prev=log[i].content;break;}
  var ctx={action:String(action||""),prose:cleanTxt(text),rest:/\[REST:/i.test(text),paid:goldRewardIn(text)>0,
    disengaged:/\[COMBAT_END:\s*disengaged\s*\]/i.test(text)||(!/\[COMBAT_(?:END|START):/.test(text)&&/\[COMBAT_END:\s*disengaged\s*\]/i.test(prev))};
  var ticks=keyedDict(),closed=keyedDict(),failed=keyedDict(),re=/\[QUEST_STEP:([^|\]]+)\|([^|\]]+)\|?([^\]]*)\]/g;
  function key(s){return String(s||"").trim().toLowerCase();}
  function check(s){if(progressConflict(s,ctx))progressRefuse("the stated outcome conflicts with a goal");}
  while((m=re.exec(text))){
    var title=key(m[1]),obj=key(m[2]),done=/(?:^|\|)\s*(?:true|done|1|yes|x)\s*(?:\||$)/i.test(m[3]);
    if(!ticks[title])ticks[title]=keyedDict();
    if(done)check(obj);
    ticks[title][obj]=done;
  }
  var pendingTitles=_pendingSkeletonTitles();
  re=/\[QUEST:([^|\]]+)\|([^|\]]+)(?:\|([^\]]*))?\]/g;
  while((m=re.exec(text))){
    var status=key(m[2]);
    if(/^(?:offered|active|accepted)$/.test(status)&&pendingTitles[_questPendingKey(m[1])])progressRefuse("quest opening names a pending act or arc");
    if(status==="offered"&&_unintroducedOfferNpc(m[1],m[3],ctx.prose))progressRefuse("offered quest names an unintroduced character");
    if(/^(?:completed?|done|finished)$/.test(status)){closed[key(m[1])]=true;check(m[1]);}
    if(/^(?:failed|abandoned|dropped)$/.test(status))failed[key(m[1])]=true;
  }
  var acts=worldState.skeleton&&worldState.skeleton.acts||[],act=null,live=keyedDict(),closing=keyedDict(),arcs=[];
  for(i=0;i<acts.length;i++)if(acts[i]&&acts[i].status==="active"){act=acts[i];arcs=act.arcs||[];break;}
  for(i=0;i<arcs.length;i++)if(arcs[i].status==="active")live[skeletonTitleKey(arcs[i].title)]=arcs[i];
  re=/\[ARC_COMPLETE:([^\]]+)\]/g;
  while(act&&(m=re.exec(text))){
    k=skeletonTitleKey(m[1]);
    if(!live[k])progressRefuse("only an already active arc can close");
    closing[k]=true;
    check(live[k].objective);
  }
  m=text.match(/\[ARC_CONTINUE:([^|\]]+)/);
  if(m&&closing[skeletonTitleKey(m[1])])progressRefuse("the same arc was continued and closed");
  m=text.match(/\[ACT_COMPLETE:([^\]]+)\]/);
  if(act&&m){
    if(act.title&&skeletonTitleKey(m[1])!==skeletonTitleKey(act.title))progressRefuse("the act title does not match");
    for(i=0;i<arcs.length;i++)if(arcs[i].status!=="completed"&&!closing[skeletonTitleKey(arcs[i].title)])progressRefuse("an arc is still open");
  }
  var quests=worldState.questLog||[];
  for(i=0;i<quests.length;i++){
    var q=quests[i],id=key(q.title),steps=q.objectives||[];
    if(!closed[id]&&!(q.status==="active"&&closing[skeletonTitleKey(q.title)]&&!failed[id]))continue;
    if(closed[id]&&failed[id])progressRefuse("conflicting quest results");
    for(j=0;j<steps.length;j++){
      var step=steps[j],tick=ticks[id]&&ticks[id][key(step.text)];
      if(!step.optional&&!(tick===undefined?step.done:tick))progressRefuse("a required step remains open");
    }
  }
  re=/\[COMPANION_AGENDA_DONE:([^|\]]+)(?:\|([^\]]*))?\]/g;
  while((m=re.exec(text))){
    var cs=findCompanionChar(m[1]);if(!cs)continue;
    var task=cs.agenda,fragment=key(m[2]),queue=cs.agendaQueue||[];
    if(fragment)for(j=0;j<queue.length;j++)if(key(queue[j].want).indexOf(fragment)>=0){task=queue[j];break;}
    if(task)check(task.want);
  }
}
/* #861 (owner 2026-12-15): the GM opened "The Iron Collar", the act's name, as the quest of the arc in play; the arc's own
   close then found no quest of its title. A quest OPENED under the active act's name opens under the title of the one arc
   in play, and so does every other tag of the reply that names it. The quest keeps what the story calls it (filedAs,
   written by questFiledAs at the commit; its archived record keeps it too), and a later tag under that name is that
   quest's: a step, a close, and while its arc is in play an opening, so a quest the player declined or finished is
   not opened again under its other name.
   Everything doubtful is left as the GM wrote it: two arcs at once, one name for both, a quest of the act's name on
   record, the arc's quest live, finished or named in this reply, an arc or act that ends in this reply, and a title that
   is itself an undiscovered detail (the reply would be refused for it). Returns {text, filed, filedAs}: filed is the
   Console's line. Pure. */
function questActTitleFix(text){
  var out={text:text,filed:"",filedAs:null},key=skeletonTitleKey,turn=worldState&&worldState.turn||0;
  var log=(worldState&&worldState.questLog||[]).filter(function(q){return q&&q.title;}),store=typeof memory!=="undefined"&&memory&&memory.quests||{};
  var past=Object.keys(store).map(function(t){return {title:t,filedAs:store[t]&&store[t].filedAs,turn:store[t]&&store[t].turn||0,past:true};}).sort(function(x,y){return y.turn-x.turn;});
  var acts=worldState&&worldState.skeleton&&worldState.skeleton.acts||[],act=acts.filter(function(a){return a&&a.status==="active";})[0];
  var live=(act&&act.arcs||[]).filter(function(a){return a&&a.status==="active";}),to=live.length===1&&live[0].title?String(live[0].title).trim():"",actKey=key(act&&act.title||""),arcKey=key(to);
  var OPENS=/^\s*(?:active|accepted|offered)\s*$/i,tags=[],m,re=/\[(QUEST|ARC_COMPLETE|ACT_COMPLETE):([^|\]]+)(?:\|([^|\]]*))?/g;
  while((m=re.exec(text)))tags.push({ends:m[1]!=="QUEST",key:key(m[2]),opens:m[1]==="QUEST"&&OPENS.test(m[3]||"")});
  function known(k){return log.concat(past).some(function(q){return key(q.title)===k;});}
  function said(f){return tags.some(f);}
  function inPlay(q){return !!arcKey&&key(q.title)===arcKey;}
  /* The quest the story means by this name: one filed so, on the journal or archived. A quest of that very name wins. */
  function holder(k,kind,opens){
    if(!k||known(k))return null;
    var named=function(q){return key(q.filedAs||"")===k;},L=log.filter(named),A=past.filter(named),cur=L.filter(inPlay)[0],old=A.filter(inPlay)[0];
    function closes(q){return said(function(x){return !x.opens&&(x.ends||!q.past)&&(x.key===k||x.key===key(q.title));});}
    /* an opening is that quest's only while its own arc is in play, and not beside its close: otherwise it is a new quest */
    var opened=cur||old;if(opened&&closes(opened))opened=null;
    if(opens)return opened;
    if(kind==="QUEST"&&A[0]&&turn-A[0].turn<=2)return A[0];/* the same close told again, not the next quest's */
    if(kind==="QUEST_STEP"&&!cur&&!opened&&said(function(x){return x.opens&&x.key===k;})&&!(L[0]&&closes(L[0])))return null;/* a step of the quest this reply opens */
    return cur||L[0]||A[0]||null;
  }
  var next=text.replace(/\[(QUEST|QUEST_STEP):([^|\]]+)\|([^|\]]*)/g,function(tag,kind,t,st){
    var opens=kind==="QUEST"&&OPENS.test(st),q=holder(key(t),kind,opens);
    if(!q)return tag;
    return "["+kind+":"+q.title+"|"+(opens&&q.status==="active"?"active":st);/* a quest under way is never an offer again */
  });
  /* a title the journal already shows: refuse the change only when the change itself is what gives something away */
  if(next!==text&&typeof disclosureRisk==="function"&&disclosureRisk(next,false)&&!disclosureRisk(text,false))return out;
  out.text=text=next;
  if(!actKey||!to||/[|\[\]\r\n]/.test(to)||arcKey===actKey||known(actKey)||known(arcKey))return out;
  if(!said(function(x){return x.opens&&x.key===actKey;})||said(function(x){return x.key===arcKey||(x.key===actKey&&!x.opens);}))return out;
  next=text.replace(/\[(QUEST|QUEST_STEP):([^|\]]+)\|/g,function(tag,kind,t){return key(t)===actKey?"["+kind+":"+to+"|":tag;});
  if(typeof disclosureRisk==="function"&&disclosureRisk(next,false))return out;
  return {text:next,filed:"Quest filed under the current arc's title, \""+to+"\": the story had named it after the act, \""+act.title+"\".",filedAs:{title:to,as:String(act.title)}};
}
/* At the commit, once the reply's tags are in: the quest keeps what the story calls it. Nothing filed: nothing is said. */
function questFiledAs(progress){
  if(!progress||!progress.filedAs)return;
  var q=(worldState&&worldState.questLog||[]).filter(function(x){return x&&x.title===progress.filedAs.title;})[0];
  if(q)q.filedAs=progress.filedAs.as;else progress.filed="";
}
/* #867: hold disputed or mistitled progression tags instead of throwing away a playable
   story scene. reviewProgress stays the fail-closed boundary inside commitGmTurn. */
function prepareStoryProgress(raw,action){
  var text=String(raw||"");
  if(!/\[(?:QUEST(?:_STEP)?|ARC_COMPLETE|ACT_COMPLETE|COMPANION_AGENDA_DONE):/.test(text))return {text:text,held:[],ping:null,filed:""};
  var _named=questActTitleFix(text);text=_named.text;/* #861 */
  var log=typeof sessionLog!=="undefined"&&sessionLog||[],prev="",i,j,k,m;
  for(i=log.length-1;i>=0&&i>=log.length-4;i--)if(log[i]&&log[i].role==="assistant"){prev=log[i].content;break;}
  var ctx={action:String(action||""),prose:cleanTxt(text),rest:/\[REST:/i.test(text),paid:goldRewardIn(text)>0,
    disengaged:/\[COMBAT_END:\s*disengaged\s*\]/i.test(text)||(!/\[COMBAT_(?:END|START):/.test(text)&&/\[COMBAT_END:\s*disengaged\s*\]/i.test(prev))};
  var key=function(s){return String(s||"").trim().toLowerCase();};
  var held=[],ping=null,strippedCompletion=false,next=text;
  var ticks=keyedDict(),failed=keyedDict(),continued=keyedDict();
  /* 1. Strip conflicting QUEST_STEP completion ticks and collect surviving ticks. */
  next=next.replace(/\[QUEST_STEP:([^|\]]+)\|([^|\]]+)\|?([^\]]*)\]/g,function(tag,qTitle,qObj,qTail){
    var done=/(?:^|\|)\s*(?:true|done|1|yes|x)\s*(?:\||$)/i.test(qTail||"");
    var title=key(qTitle),obj=key(qObj);
    if(done&&progressConflict(qObj,ctx)){held.push("step '"+qObj.trim()+"' conflicts with scene");return "";}
    if(!ticks[title])ticks[title]=keyedDict();
    ticks[title][obj]=done;
    return tag;
  });
  /* Pre-scan failed quests and continued arcs so conflicts are detected deterministically. */
  var fm,fRe=/\[QUEST:([^|\]]+)\|([^|\]]+)(?:\|[^\]]*)?\]/g;
  while((fm=fRe.exec(next)))if(/^(?:failed|abandoned|dropped)$/.test(key(fm[2])))failed[key(fm[1])]=true;
  var cm=next.match(/\[ARC_CONTINUE:([^|\]]+)/);
  if(cm)continued[skeletonTitleKey(cm[1])]=true;
  var quests=worldState&&worldState.questLog||[],questById=keyedDict();
  for(i=0;i<quests.length;i++)questById[key(quests[i].title)]=quests[i];
  function hasOpenRequired(q){
    if(!q)return false;
    var id=key(q.title),steps=q.objectives||[],si;
    for(si=0;si<steps.length;si++){
      var stp=steps[si],tick=ticks[id]&&ticks[id][key(stp.text)];
      if(!stp.optional&&!(tick===undefined?stp.done:tick))return true;
    }
    return false;
  }
  /* 2. Strip premature QUEST openings (#913: pending act/arc title or unintroduced NPC) and conflicting QUEST completions. */
  var pendingTitles=_pendingSkeletonTitles(),heldQuestTitles=keyedDict(),hasHeldQuest=false;
  next=next.replace(/\[QUEST:([^|\]]+)\|([^|\]]+)(?:\|([^\]]*))?\]/g,function(tag,qTitle,qStat,qDesc){
    var st=key(qStat),id=key(qTitle);
    if(/^(?:offered|active|accepted)$/.test(st)){
      if(pendingTitles[_questPendingKey(qTitle)]){held.push("quest opening names a pending act or arc");heldQuestTitles[id]=true;hasHeldQuest=true;return "";}
      if(st==="offered"&&_unintroducedOfferNpc(qTitle,qDesc,ctx.prose)){held.push("offered quest names an unintroduced character");heldQuestTitles[id]=true;hasHeldQuest=true;return "";}
      return tag;
    }
    if(!/^(?:completed?|done|finished)$/.test(st))return tag;
    if(failed[id]){held.push("quest '"+qTitle.trim()+"' had conflicting results");strippedCompletion=true;return "";}
    if(progressConflict(qTitle,ctx)){held.push("quest '"+qTitle.trim()+"' conflicts with scene");strippedCompletion=true;return "";}
    if(hasOpenRequired(questById[id])){held.push("quest '"+qTitle.trim()+"' still has a required step open");strippedCompletion=true;return "";}
    return tag;
  });
  if(hasHeldQuest){
    next=next.replace(/\[QUEST_STEP:([^|\]]+)\|[^\]]*\]/g,function(tag,qTitle){return heldQuestTitles[key(qTitle)]?"":tag;});
  }
  /* 3. Strip invalid, chained, continued, or conflicting ARC_COMPLETE tags. */
  var acts=worldState&&worldState.skeleton&&worldState.skeleton.acts||[],act=null,live=keyedDict(),closing=keyedDict(),arcs=[],liveTitles=[];
  for(i=0;i<acts.length;i++)if(acts[i]&&acts[i].status==="active"){act=acts[i];arcs=act.arcs||[];break;}
  for(i=0;i<arcs.length;i++)if(arcs[i].status==="active"){var lk=skeletonTitleKey(arcs[i].title);live[lk]=arcs[i];if(arcs[i].title)liveTitles.push(arcs[i].title);}
  var actAllTitles=keyedDict();
  for(i=0;i<arcs.length;i++)if(arcs[i].title)actAllTitles[skeletonTitleKey(arcs[i].title)]=arcs[i].status;
  next=next.replace(/\[ARC_COMPLETE:([^\]]+)\]/g,function(tag,aTitle){
    if(!act)return tag;
    var ak=skeletonTitleKey(aTitle);
    if(!live[ak]){
      held.push("arc '"+aTitle.trim()+"' is not active");strippedCompletion=true;
      if(!ping&&actAllTitles[ak]!=="pending")ping={turn:(worldState&&worldState.turn)||0,kind:"arc",operation:"complete",given:String(aTitle).trim().slice(0,120),titles:liveTitles.slice(0,6)};
      return "";
    }
    if(continued[ak]){held.push("arc '"+aTitle.trim()+"' was both continued and closed");strippedCompletion=true;return "";}
    if(progressConflict(live[ak].objective,ctx)){held.push("arc '"+aTitle.trim()+"' objective conflicts with scene");strippedCompletion=true;return "";}
    /* Check if any active quest sharing this arc title still has an open required step (unless failed). */
    for(j=0;j<quests.length;j++){
      var q=quests[j],qid=key(q.title);
      if(q.status==="active"&&skeletonTitleKey(q.title)===ak&&!failed[qid]&&hasOpenRequired(q)){
        held.push("arc '"+aTitle.trim()+"' still has a required quest step open");strippedCompletion=true;return "";
      }
    }
    closing[ak]=true;
    return tag;
  });
  /* 4. Strip mistitled or premature ACT_COMPLETE tags. */
  next=next.replace(/\[ACT_COMPLETE:([^\]]+)\]/g,function(tag,actTitle){
    if(!act)return tag;
    if(act.title&&skeletonTitleKey(actTitle)!==skeletonTitleKey(act.title)){
      held.push("act '"+actTitle.trim()+"' does not match active act '"+act.title+"'");strippedCompletion=true;
      if(!ping)ping={turn:(worldState&&worldState.turn)||0,kind:"act",operation:"complete",given:String(actTitle).trim().slice(0,120),titles:[act.title]};
      return "";
    }
    for(i=0;i<arcs.length;i++){
      var arcRow=arcs[i];
      if(arcRow.status!=="completed"&&!closing[skeletonTitleKey(arcRow.title)]){
        held.push("act '"+(act.title||actTitle.trim())+"' still has an open arc");strippedCompletion=true;return "";
      }
    }
    return tag;
  });
  /* 5. Strip conflicting COMPANION_AGENDA_DONE tags. */
  next=next.replace(/\[COMPANION_AGENDA_DONE:([^|\]]+)(?:\|([^\]]*))?\]/g,function(tag,who,frag){
    var cs=findCompanionChar(who);if(!cs)return tag;
    var task=cs.agenda,fKey=key(frag),queue=cs.agendaQueue||[];
    if(fKey)for(j=0;j<queue.length;j++)if(key(queue[j].want).indexOf(fKey)>=0){task=queue[j];break;}
    if(task&&progressConflict(task.want,ctx)){held.push(who.trim()+"'s agenda conflicts with scene");return "";}
    return tag;
  });
  /* 6. When a disputed completion was stripped, hold standalone [XP:] tags riding with it. */
  if(strippedCompletion){
    next=next.replace(/\[XP:\s*\+?\d+[^\]]*\]/g,"");
  }
  if(held.length&&typeof console!=="undefined")console.warn("[progress] #867 held "+held.length+" disputed progression tag(s) so the scene plays once: "+held.join("; "));
  return {text:next,held:held,ping:ping,filed:_named.filed,filedAs:_named.filedAs};
}
/* An exact later achievement is evidence for a question, never a transition.
   Use the existing drift cooldown so failed sends restore it with the other notes. */
function earlySolutionNote(sk,quests,preview){
  var acts=sk.acts||[],live=null,future=keyedDict(),i,j,act,arcs;
  for(i=0;i<acts.length;i++){
    act=acts[i];arcs=act.arcs||[];
    if(act.status==="pending")future[skeletonTitleKey(act.title)]=true;
    for(j=0;j<arcs.length;j++){
      if(act.status==="active"&&arcs[j].status==="active"&&!act.parallel)live=arcs[j];
      if(arcs[j].status==="pending")future[skeletonTitleKey(arcs[j].title)]=true;
    }
  }
  if(!live||!live.title||live.title.length>100||/[\[\]\r\n|]/.test(live.title))return "";
  var keys=Object.keys(quests),id=live.title+"|early-solution",latches=worldState.arcDriftNudged,rec=latches&&latches[id];
  if(rec&&worldState.turn-rec.t<ARC_DRIFT_RECHECK&&(!preview||rec.n===0))return "";
  for(i=0;i<keys.length;i++){
    var q=quests[keys[i]];
    if(!q||q.status!=="completed"||!future[skeletonTitleKey(q.title||keys[i])])continue;
    if(preview)return live.title;
    if(!latches)latches=worldState.arcDriftNudged=keyedDict();
    latches[id]={t:worldState.turn,n:1};
    return "[ENGINE NOTE — A later quest finished early. Check the record for an alternate solution to the active arc. If achieved or made moot, use [ARC_COMPLETE:"+live.title+"]. Otherwise use [ARC_CONTINUE:"+live.title+"|what remains]. Keep other arcs open. Do not replay a bypassed encounter or pay twice.]";
  }
  return "";
}
function epilogueDecision(t){
  if(!/^\s*(?:please\s+)?(?:i\s+)?(?:ask for|request|write|give me|tell me|show me|narrate)\s+(?:(?:the|an|my)\s+)?(?:epilogue|ending)(?:\s+without a sequel)?[.!]?\s*$/i.test(t))return "";
  if(!worldState||!kindDef().closable||campaignEnded())return "";
  return worldState.spineComplete||spineTold()?"offer":"close";
}
