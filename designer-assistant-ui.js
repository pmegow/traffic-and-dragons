// One author request and its reviewable proposal live only while this modal is open.
var designerAssistantSession=null;
function closeAsk(){
  var session=designerAssistantSession;if(!session)return;
  designerAssistantSession=null;if(session.timer)session.timer.stop();session.proposal=null;
  session.modal.remove();if(session.opener&&document.body.contains(session.opener))session.opener.focus();
}
function assistantValue(value){
  if(value===null||value===undefined)return '—';
  if(Array.isArray(value))return value.map(assistantValue).join(value.every(function(v){return v===null||typeof v!=='object';})?', ':'\n\n');
  if(typeof value!=='object')return String(value);
  var labels={name:'Name',kind:'Kind',threat:'Threat',notes:'GM notes',desc:'Description',displayName:'Public name',environment:'Environment',availableActs:'Available acts',revealAct:'Available from act',hd:'Hit die',prime:'Primary stat',statPriority:'Stat priority',nm:'Name',ds:'Effect',lvl:'Level',skillSeeds:'Starting skills',altDesc:'Alternate appearance',altWhen:'Form cue (GM-only)',startsAs:'Starts as'};
  return Object.keys(value).filter(function(k){return DesignerCreatures.imageKeys.indexOf(k)<0&&k.charAt(0)!=='_';}).map(function(k){return (labels[k]||k.charAt(0).toUpperCase()+k.slice(1))+': '+assistantValue(value[k]);}).join('\n');
}
function openAsk(seedFinding){
  if(!llmReady())return;closeAsk();
  var opener=document.activeElement,session={busy:false,proposal:null,timer:null,modal:null,opener:opener,previous:null};designerAssistantSession=session;
  var html='<div class="assistant-head"><h2>AI assistant</h2><button class="tbtn assistant-x" id="ask-x" aria-label="Close" title="Close">&#215;</button></div>'
    +'<p>Ask for ideas or changes to this blueprint. Review proposed changes, then apply them to your draft.</p>'
    +(seedFinding?'<p>Review finding: '+esc(seedFinding.issue)+'</p>':'')
    +'<label for="ask-inp">What would you like help with?</label><textarea id="ask-inp" maxlength="4000" rows="4" placeholder="Add 5 forest fey soldiers and 5 swamp fey soldiers. Or: any ideas for Act 3? Design two custom classes."></textarea>'
    +'<div class="assistant-actions"><button class="tbtn primary" id="ask-send">Send request</button><button class="tbtn primary" id="ask-apply" hidden>Apply changes</button>'
    /* #880: which model answers. The same choice as the File menu's picker, under the same names. */
    +'<label class="assistant-model" for="ask-model">Model<select id="ask-model">'+llmOptionsHtml()+'</select></label></div>'
    +'<div id="ask-status" role="status" aria-live="polite"></div><div id="ask-log" class="assistant-result"><div id="ask-reply"></div><div id="ask-changes"></div></div>'
    /* #874: what an author should know of how the game reads a blueprint, one press away and out of the way. */
    +'<div class="assistant-foot"><button class="tbtn" id="ask-tips-btn" aria-expanded="false" aria-controls="ask-tips">Tips</button></div><div id="ask-tips" class="assistant-tips" hidden>'+DesignerGuidance.tipsHtml()+'</div>';
  var modal=modalShell('ask-modal',html,{maxWidth:780,boxBg:'var(--bg1)',boxExtra:'max-height:90vh;overflow:auto;',closeId:'ask-x',onClose:closeAsk});session.modal=modal;
  var input=modal.querySelector('#ask-inp'),sendButton=modal.querySelector('#ask-send'),applyButton=modal.querySelector('#ask-apply'),status=modal.querySelector('#ask-status'),reply=modal.querySelector('#ask-reply'),changes=modal.querySelector('#ask-changes');
  function live(){return designerAssistantSession===session;}
  var host={previous:function(){return session.previous;},current:function(){return live()?bp:null;},key:BlueprintEdition.key,merge:applyPatches,normalize:function(value){return normalizeBlueprint(value,{preserveProse:true});},validate:validateBlueprintDraft/* #777 review: unnamed rows in progress do not refuse a proposal */,fields:blueprintTextFields,caps:IMPORT_CAPS,repair:repairModelJson,model:designerModel,ask:function(msg,sys,tokens,model,opts){return callGM(msg,sys,tokens,model,opts);},
    /* #826: the assistant may change the module's map, by operations the map's own checker passes whole. With no map yet it is told so, and to send the author to the Maps tab. */
    mapOps:function(candidate,ops){return DesignerMapOps.into(candidate,ops);},
    mapSays:function(source){return DesignerMapOps.saysFor(source);},
    guidance:DesignerGuidance.secrets};/* #874: where a hidden truth lives, the one rule the Review is sent too */
  function error(e){console.warn('[designer assistant] '+e.message);status.textContent=e.message;status.className='err';}
  async function send(){
    if(!live()||session.busy)return;
    var question=input.value.trim();if(!question){status.textContent='Enter a request first.';input.focus();return;}
    session.busy=true;session.proposal=null;applyButton.hidden=true;sendButton.disabled=true;input.disabled=true;reply.textContent='';changes.textContent='';status.className='';
    session.timer=elapsedTicker(status,'Thinking…',{text:true});
    try{
      var proposal=await DesignerAssistant.request(bp,question,host,seedFinding);
      if(!live())return;
      session.timer.stop();session.timer=null;session.proposal=proposal;session.previous={question:question,reply:proposal.reply};reply.textContent=proposal.reply;
      proposal.changes.forEach(function(change){
        var detail=document.createElement('details'),summary=document.createElement('summary');summary.textContent=change.label;detail.appendChild(summary);
        [{label:'Before',value:change.before},{label:'After',value:change.after}].forEach(function(part){var label=document.createElement('h3'),text=document.createElement('div');label.textContent=part.label;text.className='assistant-change';text.textContent=assistantValue(part.value);detail.appendChild(label);detail.appendChild(text);});changes.appendChild(detail);
      });
      (proposal.warnings||[]).forEach(function(w){var note=document.createElement('div');note.className='assistant-warn';note.textContent='The map, after these changes: '+w;changes.appendChild(note);});
      var count=proposal.patches.length+proposal.map.length;
      applyButton.hidden=!count;status.textContent=count?'Review '+count+' proposed change(s)'+(proposal.map.length?', '+proposal.map.length+' of them to the map':'')+'. Your draft has not changed.':'Advice only. Your draft has not changed.';
    }catch(e){if(live()){if(session.timer)session.timer.stop();session.timer=null;error(e);}}
    finally{if(live()){session.busy=false;sendButton.disabled=false;input.disabled=false;input.focus();}}
  }
  sendButton.addEventListener('click',send);
  input.addEventListener('keydown',function(ev){if(ev.key==='Enter'&&(ev.ctrlKey||ev.metaKey)){ev.preventDefault();send();}});
  applyButton.addEventListener('click',function(){
    if(!live()||!session.proposal||session.busy)return;
    try{var mapped=session.proposal.map.length,next=DesignerAssistant.apply(session.proposal,bp,host);bp=next;session.proposal=null;applyButton.hidden=true;markDirty();render();status.textContent='Applied to your draft.'+(mapped?' The map changed: open the Maps tab, read it, and approve it again.':'')+' Save or publish when ready.';status.className='ok';}
    catch(e){session.proposal=null;applyButton.hidden=true;error(e);}
  });
  var modelPick=modal.querySelector('#ask-model'),menuPick=document.getElementById('llm-sel');
  modelPick.value=menuPick?menuPick.value:'';
  modelPick.addEventListener('change',function(){designerPickModel(modelPick.value);});
  var tipsButton=modal.querySelector('#ask-tips-btn'),tipsPanel=modal.querySelector('#ask-tips');
  tipsButton.addEventListener('click',function(){
    tipsPanel.hidden=!tipsPanel.hidden;tipsButton.setAttribute('aria-expanded',tipsPanel.hidden?'false':'true');
    if(!tipsPanel.hidden&&tipsPanel.scrollIntoView)tipsPanel.scrollIntoView({block:'nearest'});
  });
  input.focus();
}
document.getElementById('btn-ask').addEventListener('click',function(){openAsk(null);});
