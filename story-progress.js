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
  re=/\[QUEST:([^|\]]+)\|([^|\]]+)(?:\|[^\]]*)?\]/g;
  while((m=re.exec(text))){
    var status=key(m[2]);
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
