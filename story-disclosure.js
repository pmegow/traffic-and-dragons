/* #862. A reply is still disposable before discovery. A private reason belongs to
   the arc, never to its public receipt. Do not echo rejected text into diagnostics. */
function disclosureWords(s){
  return " "+String(s||"").toLowerCase().replace(/['’*_]/g,"").replace(/[\s.,!?;:()[\]{}"|“”‘–—\/-]+/g," ").trim()+" ";
}
function factInWords(words,fact){
  var key=disclosureWords(fact).trim().replace(/^(?:the|both|a|an) /,"");
  if(!key)return false;
  if(words.indexOf(" "+key+" ")!==-1)return true;
  /* “The parcel is forged” can appear on a button as “forged parcel”.
     Require both the subject and the predicate, including for #829's letters. */
  var m=key.match(/^(.+?) (?:is|are|was|were) (?:a |an )?(forgeries|forgery|forged|counterfeit|fake|fraudulent|poisoned|cursed|stolen|cracked|mined)(?: |$)/);
  if(!m)return false;
  var adj=/^forg/.test(m[2])?"forged":m[2];
  return words.indexOf(" "+adj+" "+m[1]+" ")!==-1||words.indexOf(" "+m[1]+" "+key.slice(m[1].length+1).split(" ")[0]+" "+m[2]+" ")!==-1;
}
function disclosureRisk(raw){
  var text=String(raw||"").replace(/\[ARC_CONTINUE:([^\]|]+)\|[^\]]*\]/g," $1 ");
  var words=disclosureWords(text),sk=typeof worldState!=="undefined"&&worldState&&worldState.skeleton;
  var acts=(sk&&sk.acts instanceof Array)?sk.acts:[],released=" ",i,j,k;
  for(i=0;i<acts.length;i++){
    var act=acts[i],arcs=act&&act.arcs instanceof Array?act.arcs:[];
    for(j=0;j<arcs.length;j++){
      var arc=arcs[j],rows=heldFactRows(arc);
      for(k=0;k<rows.length;k++){
        if(act.status==="completed"||arc.status==="active"||arc.status==="completed")released+=disclosureWords(rows[k].fact);
        else if(factInWords(words,rows[k].fact))return true;
      }
    }
  }
  /* Older adventures have no authored rows. Only examine labels, never
     prohibit a discovery in prose. A question from the player is not proof. */
  var labels=text.match(/\[(?:CHECK|DICE|ITEM_DEF|ITEM_GAINED|ITEM_RENAMED|SUGGEST|ACTIONS):[^\]]*\]/gi);
  if(!labels)return false;
  var verdicts=disclosureWords(labels.join(" ")).match(/\b(?:(?:forged|counterfeit|fraudulent) (?:parcel|letter|missive|dispatch|message|seal|document|deed|signature|packet)|(?:killer|murderer|assassin)s (?:sleeve|coat|cloak|button))\b/g);
  if(!verdicts)return false;
  var known=disclosureWords(cleanTxt(text)),log=typeof sessionLog!=="undefined"&&sessionLog||[];
  for(i=Math.max(0,log.length-24);i<log.length;i++)if(log[i]&&log[i].role==="assistant")known+=disclosureWords(cleanTxt(String(log[i].content||"")));
  for(i=0;i<verdicts.length;i++){
    var v=verdicts[i],parts=v.split(" "),pred=parts[1]+" is "+parts[0];
    if(known.indexOf(" "+v+" ")===-1&&known.indexOf(" "+pred+" ")===-1&&!factInWords(released,v)&&released.indexOf(" "+pred+" ")===-1)return true;
  }
  return false;
}
function reviewDisclosure(raw){
  if(!disclosureRisk(raw))return;
  var err=new Error("The reply gave away an undiscovered detail. Retry for a fresh reply.");
  err.disclosure=true;err.storyReview=true;
  console.warn("[disclosure] "+err.message);
  throw err;
}
function publicRecapText(s){
  if(!disclosureRisk(s))return s;
  console.warn("[disclosure] private recap detail withheld");
  return "Recap detail unavailable.";
}
