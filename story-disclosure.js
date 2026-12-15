/* #862/#869. A reply is still disposable before discovery. A private reason belongs to
   the arc, never to its public receipt. Do not echo rejected text into diagnostics. */
var DISCLOSURE_VERDICT_RE=/\b(?:(?:forged|counterfeit|fraudulent|false|fabricated|faked|bogus|planted|staged) (?:cloth|scrap|prison report|parcel|letter|missive|dispatch|message|seal|document|deed|signature|packet|annex|alibi|trail|commission|order|report|scroll|evidence|proof|ledger|entry|record|account|claim)|(?:sealed|hidden|secret) (?:mine road|road|passage|tunnel|vault|chamber|door|gate|path|route|way|room|cellar|crypt|annex|cache|compartment)|(?:killer|murderer|assassin)s (?:sleeve|coat|cloak|button))\b/g;
var DISCLOSURE_FALSE_EVIDENCE_RE=/\b(?:forged|forging|forgery|forgeries|counterfeit|counterfeited|fraudulent|false|fabricated|fabricating|faked|faking|bogus|planted|staged|contradicted|contradicts|disproved|disproves|refuted|refutes)\b/;
var DISCLOSURE_HIDDEN_EVIDENCE_RE=/\b(?:sealed|hidden|secret|blocked|collapsed|barred|walled)\b/;
var DISCLOSURE_SOFTEN_RE=/\b(?:forged|counterfeit|fraudulent|false|fabricated|faked|bogus|planted|staged)\s+(?=(?:cloth|scrap|prison report|parcel|letter|missive|dispatch|message|seal|document|deed|signature|packet|annex|alibi|trail|commission|order|report|scroll|evidence|proof|ledger|entry|record|account|claim)\b)/gi;
function disclosureWords(s){
  return " "+String(s||"").toLowerCase().replace(/['’*_]/g,"").replace(/[\s.,!?;:()[\]{}"|“”‘–—\/-]+/g," ").trim()+" ";
}
function factInWords(words,fact){
  var key=disclosureWords(fact).trim().replace(/^(?:the|both|a|an) /,"");
  if(!key)return false;
  if(words.indexOf(" "+key+" ")!==-1)return true;
  /* “The parcel is forged” / “The mine road is sealed” can appear on a button as
     “forged parcel” or “sealed mine road”. Require both subject and predicate. */
  var m=key.match(/^(.+?) (?:is|are|was|were) (?:a |an )?(forgeries|forgery|forged|counterfeit|fake|faked|false|fabricated|fraudulent|bogus|planted|staged|poisoned|cursed|stolen|cracked|mined|sealed|hidden|secret|blocked|buried)(?: |$)/);
  if(!m)return false;
  var adj=/^forg/.test(m[2])?"forged":m[2],subj=m[1];
  if(words.indexOf(" "+adj+" "+subj+" ")!==-1||words.indexOf(" "+subj+" "+key.slice(subj.length+1).split(" ")[0]+" "+m[2]+" ")!==-1)return true;
  return words.indexOf(" "+subj+" is "+adj+" ")!==-1||words.indexOf(" "+subj+" was "+adj+" ")!==-1||words.indexOf(" "+subj+" are "+adj+" ")!==-1||words.indexOf(" "+subj+" were "+adj+" ")!==-1;
}
function disclosureWordsNear(hay,phrase,re){
  var pos=0,idx;
  while((idx=hay.indexOf(" "+phrase+" ",pos))!==-1){
    var before=hay.slice(Math.max(0,idx-60),idx).trim().split(" ");
    var after=hay.slice(idx+phrase.length+2,idx+phrase.length+62).trim().split(" ");
    var win=" "+before.slice(-6).join(" ")+" "+after.slice(0,6).join(" ")+" ";
    if(re.test(win))return true;
    pos=idx+1;
  }
  return false;
}
function disclosureVerdictKnown(known,released,v){
  if(known.indexOf(" "+v+" ")!==-1||released.indexOf(" "+v+" ")!==-1||factInWords(released,v))return true;
  var parts=v.split(" "),adj=parts[0],subj=parts.slice(1).join(" "),pred=subj+" is "+adj;
  if(known.indexOf(" "+pred+" ")!==-1||released.indexOf(" "+pred+" ")!==-1||factInWords(known,pred))return true;
  if(/^(?:forged|counterfeit|fraudulent|false|fabricated|faked|bogus|planted|staged)$/.test(adj))return disclosureWordsNear(known,subj,DISCLOSURE_FALSE_EVIDENCE_RE);
  if(/^(?:sealed|hidden|secret)$/.test(adj))return disclosureWordsNear(known,subj,DISCLOSURE_HIDDEN_EVIDENCE_RE);
  return false;
}
/* What of a reply is read for disclosure: a continuation keeps its title, never its private reason. */
function disclosureText(raw){
  return String(raw||"").replace(/\[ARC_CONTINUE:([^\]|]+)\|[^\]]*\]/g," $1 ");
}
function disclosureRisk(raw,readOnly,judged){
  var text=disclosureText(raw);
  if(/\[\s*KNOW\b/i.test(text))return true;
  var evidence=knowledgePublicEvidence(typeof worldState!=="undefined"?worldState:null,text,readOnly,judged);
  if(evidence.risk)return true;
  var words=disclosureWords(text),sk=typeof worldState!=="undefined"&&worldState&&worldState.skeleton;
  var acts=(sk&&sk.acts instanceof Array)?sk.acts:[],released=" ",i,j,k;
  for(i=0;i<acts.length;i++){
    var act=acts[i],arcs=act&&act.arcs instanceof Array?act.arcs:[];
    for(j=0;j<arcs.length;j++){
      var arc=arcs[j],rows=heldFactRows(arc);
      for(k=0;k<rows.length;k++){
        if(act.status==="completed"||arc.status==="active"||arc.status==="completed")released+=disclosureWords(rows[k].fact);
        else if(factInWords(words,rows[k].fact)&&!factInWords(evidence.words,rows[k].fact))return true;/* owner 2026-12-15: a held fact the hero has confirmed (shown ahead of its arc, knowledge.js) is the player's knowledge and may be said again */
      }
    }
  }
  /* Older adventures have no authored rows. Only examine labels, never
     prohibit a discovery in prose. A question from the player is not proof. */
  var labels=text.match(/\[(?:CHECK|DICE|ITEM_DEF|ITEM_OP|(?:COMPANION_)?ITEM_(?:GAINED|RENAMED)|SUGGEST|ACTIONS|QUEST|QUEST_STEP):[^\]]*\]/gi);
  if(!labels)return false;
  var verdicts=disclosureWords(labels.join(" ")).match(DISCLOSURE_VERDICT_RE);
  if(!verdicts)return false;
  var known=evidence.words+disclosureWords(knowledgeAffirmed(cleanTxt(text))),log=typeof sessionLog!=="undefined"&&sessionLog||[];
  for(i=Math.max(0,log.length-24);i<log.length;i++)if(log[i]&&log[i].role==="assistant"&&!log[i].rf&&!log[i].bk)known+=disclosureWords(knowledgeAffirmed(cleanTxt(String(log[i].content||""))));
  for(i=0;i<verdicts.length;i++){
    if(!disclosureVerdictKnown(known,released,verdicts[i]))return true;
  }
  return false;
}
/* #869: when clean narration has no breach, narrow only leaky secondary meta tags
   (SUGGEST/ACTIONS, CHECK stake, QUEST/QUEST_STEP) so valid scenes and rolls play once.
   Prose, speech, dice and item breaches stay untouched for reviewDisclosure to fail closed. */
function prepareStoryDisclosure(raw){
  var proposal=knowledgeRead(raw);
  if(proposal.ops.length){
    /* Step 6: a directive that cannot be verified is set aside alone. Only those that stand ride to the commit. */
    var clean=prepareStoryDisclosure(proposal.text),sorted={kept:[],skipped:[]};
    knowledgePlan(worldState,clean.text,proposal.ops,null,null,sorted);
    clean.knowledge=sorted.kept;clean.dropped=sorted.skipped.length;
    return clean;
  }
  return disclosureHoldLabels(knowledgeNarration(proposal.text));
}
/* The narrowing itself. judged: the rows the discovery judge verified for this reply. Step 2: it runs once more after
   the ask, because prose the rows settle is no longer a breach, and a premature label beside it can then be held
   alone instead of costing the scene. */
function disclosureHoldLabels(s,judged){
  var prose=typeof cleanTxt==="function"?cleanTxt(s):"";
  function risky(t){return disclosureRisk(t,false,judged);}
  if(!risky(s)||risky(prose))return {text:s,held:0};
  var held=0;
  var out=s.replace(/\[(SUGGEST|ACTIONS|CHECK|QUEST_STEP|QUEST):([^\]]*)\]/gi,function(tag,kind,body){
    var up=String(kind||"").toUpperCase();
    if(up==="SUGGEST"||up==="ACTIONS"){
      var items=body.split("|"),kept=[],i,dropped=0;
      for(i=0;i<items.length;i++){
        var it=items[i].trim();
        if(!it)continue;
        if(risky(prose+" [SUGGEST:"+it+"]"))dropped++;
        else kept.push(it);
      }
      if(!dropped)return tag;
      held+=dropped;
      return kept.length?"["+kind+":"+kept.join("|")+"]":"";
    }
    if(up==="CHECK"){
      if(!risky(prose+" "+tag))return tag;
      var cparts=body.split("|");
      if(cparts.length>=4&&!/^\s*\d+d\d+/i.test(cparts[3])){
        var trimmed="["+kind+":"+cparts.slice(0,3).join("|")+"]";
        if(!risky(prose+" "+trimmed)){held++;return trimmed;}
      }
      return tag;
    }
    if(up==="QUEST_STEP"){
      if(!risky(prose+" "+tag))return tag;
      var qparts=body.split("|");
      if(qparts.length>=2){
        var softStep=qparts[1].replace(DISCLOSURE_SOFTEN_RE,"").replace(/\s{2,}/g," ").trim();
        if(softStep&&softStep!==qparts[1].trim()){
          qparts[1]=softStep;
          var softened="["+kind+":"+qparts.join("|")+"]";
          if(!risky(prose+" "+softened)){held++;return softened;}
        }
      }
      held++;
      return "";
    }
    if(up==="QUEST"){
      if(!risky(prose+" "+tag))return tag;
      held++;
      return "";
    }
    return tag;
  });
  if(held&&typeof console!=="undefined")console.warn("[disclosure] #869 held "+held+" premature label"+(held>1?"s":"")+" before discovery");
  return {text:out,held:held};
}
/* judged: rows the discovery judge verified for this very reply (knowledge-judge.js). */
function reviewDisclosure(raw,readOnly,judged){
  if(!disclosureRisk(raw,readOnly,judged))return;
  var err=new Error("The reply gave away an undiscovered detail. Retry for a fresh reply.");
  err.disclosure=true;err.storyReview=true;
  console.warn("[disclosure] "+err.message);
  throw err;
}
function publicRecapText(s){
  if(!disclosureRisk(s,true))return s;
  console.warn("[disclosure] private recap detail withheld");
  return "Recap detail unavailable.";
}
