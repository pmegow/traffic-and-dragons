// Isolated transport and scheduler fixtures: no paid requests or real audio.
const assert=require('assert/strict'),engine=require('./load-engine.js');engine.loadEngine();
const realTimer=global.setTimeout,realFetch=global.fetch;
const sleep=ms=>new Promise(r=>realTimer(r,ms));
const calls=[],sources=[],toasts=[];
global.document={getElementById:()=>null,addEventListener:()=>{},removeEventListener:()=>{}};
global.window={AudioContext:function(){this.state='running';this.currentTime=0;this.sampleRate=24000;this.destination={};this.createGain=()=>({gain:{},connect(){}});this.createBuffer=(c,n,r)=>({duration:n/r,getChannelData:()=>new Float32Array(n)});this.createBufferSource=()=>{const src={context:this,connect(){},disconnect(){},start(){if(!this.loop)sources.push(this)},stop(){},buffer:null};return src;};}};
global.showToast=m=>toasts.push(m);
let passed=0;async function test(name,fn){try{TTS.stop();calls.length=0;sources.length=0;await fn();passed++;console.log('PASS '+name)}catch(e){console.error('FAIL '+name+' — '+e.message);process.exitCode=1}finally{TTS.stop();global.setTimeout=realTimer;global.fetch=realFetch;}}
async function settled(p){let timer;try{return await Promise.race([p,new Promise((r,j)=>{timer=realTimer(()=>j(Error('operation stayed pending')),250)})])}finally{clearTimeout(timer)}}
const pcm=()=>({ok:true,status:200,arrayBuffer:async()=>new Uint8Array([0,0,255,127]).buffer});

const S=TTS.settings;
function draft(id){const d=S.draft();d.primary=id;d.keys[id]='fixture';d.models[id].voices=[{id:'a',label:'Actor A',g:'F',note:'Warm'},{id:'b',label:'Actor B',g:'M',note:'Deep'},{id:'c',label:'Actor C',g:'F',note:'Clear'}];d.models[id].narrator='a';return d;}
(async()=>{
 for(const id of ['inworld','speechify']){
  await test('#401 '+id+' uses documented PCM request and direction controls',async()=>{const d=draft(id),c=d.models[id];c.direction='Whisper gently';c.rate=1.1;c.emotion='calm';c.language=id==='inworld'?'ko-KR':'en-US';let request;global.fetch=async(url,opts)=>{request={url,opts,body:JSON.parse(opts.body)};return id==='inworld'?{ok:true,json:async()=>({audioContent:Buffer.from([0,0,255,127]).toString('base64')})}:pcm()};let r=await S._fetch(id,{text:'문을 열어. <hello> & friends',voice:'a'},c,'fixture');assert.equal(r.rate,24000);assert.equal(r.bytes.length,4);assert.equal(request.opts.headers.Authorization,(id==='inworld'?'Basic':'Bearer')+' fixture');if(id==='inworld'){assert.equal(request.body.modelId,'inworld-tts-2');assert.equal(request.body.instruction,undefined,'#774: the instruction field switches reasoning off - it is never sent');assert.equal(request.body.synthesisContext,undefined,'#781: a narration group (no speaker) is read plain - no reasoning, and a saved model-level direction never rides');assert.equal(request.body.language,'ko-KR');assert.equal(request.body.audioConfig.audioEncoding,'PCM');assert.equal(request.body.audioConfig.speakingRate,1.1)}else{assert.equal(request.body.model,'simba-3.2');assert.equal(request.body.output_format,'pcm_24000');assert(request.body.input.includes('&lt;hello&gt; &amp; friends'));assert(!request.body.input.includes('speechify:style'));/* #454: Simba 3 ignores the style tag — a stale saved emotion is never sent */assert(request.body.input.includes('rate="+10%"'));assert(!request.body.instructions)}});
  for(const phase of ['headers','body'])await test('#401 '+id+' bounds stalled '+phase+' and cancellation',async()=>{let signal;global.setTimeout=(fn,ms)=>realTimer(fn,Math.min(ms,15));global.fetch=(u,o)=>{signal=o.signal;return phase==='headers'?new Promise(()=>{}):Promise.resolve({ok:true,json:()=>new Promise(()=>{}),arrayBuffer:()=>new Promise(()=>{})})};const r=await settled(S._fetch(id,{text:'wait',voice:'a'},draft(id).models[id],'fixture'));assert.match(r.fail,/timeout/);assert(signal.aborted)});
  await test('#401 '+id+' refuses malformed audio and paid errors without retries',async()=>{for(const status of [401,402,429,500]){let n=0;global.fetch=async()=>{n++;return{ok:false,status}};const r=await S._fetch(id,{text:'wait',voice:'a'},draft(id).models[id],'fixture');assert.match(r.fail,new RegExp(String(status)));assert.equal(n,1)}global.fetch=async()=>({ok:true,json:async()=>({audioContent:'AQID'}),arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer});assert.match((await S._fetch(id,{text:'wait',voice:'a'},draft(id).models[id],'fixture')).fail,/Invalid/)});
  await test('#401 '+id+' audition uses draft without saving and close cancels request',async()=>{const d=draft(id),before=JSON.stringify(S.draft());let request;global.fetch=(u,o)=>{request=o;return new Promise(()=>{})};S.test(d,'A quiet road.','b',()=>{});await sleep(10);assert.equal(JSON.stringify(S.draft()),before);assert(request);TTS.stop();assert(request.signal.aborted);await sleep(5);assert.equal(sources.length,0)});
  await test('#401 '+id+' failed audition never plays another engine or changes selected provider',async()=>{let requested=[];const d=draft(id),before=S.draft().primary;global.fetch=async(u,o)=>{requested.push(u);return{ok:false,status:401}};const phases=[];S.test(d,'A quiet road.','b',p=>phases.push(p));await sleep(20);assert.equal(requested.length,1);assert.equal(S.draft().primary,before);assert.equal(phases.at(-1),'idle');assert.equal(TTS.isPlaying(),false);assert.equal(sources.length,0)});
 }
 await test('#401 catalog follows even empty pages and filters unsupported Speechify actors',async()=>{let urls=[];global.fetch=async url=>{urls.push(url);return{ok:true,json:async()=>urls.length===1?{voices:[],has_more:true,next_cursor:'a b'}:{voices:[{id:'old',models:[{name:'simba-english'}]},{id:'new',display_name:'A <voice>',gender:'female',models:[{name:'simba-3.2'}]}],has_more:false}}};const v=await S.loadCatalog('speechify','fixture');assert.equal(urls.length,2);assert(urls[1].includes('cursor=a%20b'));assert.equal(v.length,1);assert.equal(v[0].id,'new');assert.equal(v[0].g,'F')});
 await test('#401 catalog rejects repeated cursor and supports explicit cancellation',async()=>{global.fetch=async()=>({ok:true,json:async()=>({voices:[],has_more:true,next_cursor:'loop'})});await assert.rejects(S.loadCatalog('speechify','fixture'),/repeated/);let c;global.fetch=()=>new Promise(()=>{});const p=S.loadCatalog('inworld','fixture',x=>c=x);c.abort();await assert.rejects(settled(p),/cancelled/)});
 await test('#401 Save commits selection and cast but never changes GM provider or NPC pins',async()=>{const d=draft('inworld'),gm=activeProvider,pins=JSON.stringify(worldState);d.models.inworld.cast['legacy#12']='b';S.save(d);assert.equal(TTS.getEngine(),'inworld');assert.equal(S.actor('inworld','legacy#12',S.draft().models.inworld),'b');assert.equal(activeProvider,gm);assert.equal(JSON.stringify(worldState),pins);let reload=S.draft();assert.equal(reload.keys.inworld,'fixture');assert.equal(reload.models.inworld.narrator,'a');reload.models.inworld.narrator='c';assert.equal(S.draft().models.inworld.narrator,'a');store.del(S._keys.settings);store.del(S._keys.credentials)});
 await test('#800 Save keeps Character voices: off is saved and read back, on again too, and a draft without the field saves as on',async()=>{let d=draft('inworld');assert.equal(d.characterVoices,true,'on by default');d.characterVoices=false;S.save(d);assert.equal(TTS.characterVoicesOn(),false,'off was not saved');assert.equal(S.draft().characterVoices,false,'the next draft does not show off');assert.equal(S.draft().primary,'inworld','the model was lost beside it');d=draft('inworld');d.characterVoices=true;S.save(d);assert.equal(TTS.characterVoicesOn(),true,'on was not saved');d=draft('inworld');delete d.characterVoices;S.save(d);assert.equal(TTS.characterVoicesOn(),true,'a draft without the field must save as on')});
 await test('#401 local draft keeps an imported composite narrator and Google auto-cast stays stable',async()=>{const d=S.draft();for(const v of TTS.starsList()){assert.equal(S.actor('gemini',v.id,d.models.gemini),TTS._gemini.voiceFor(v.id))}});
 await test('#401 storage quota failure restores every preference and credential',async()=>{const d=draft('speechify'),before=JSON.stringify(S.draft()),keys=JSON.stringify(providerKeys),original=store.set;let n=0;store.set=function(k,v){if(++n===3)throw Error('Quota exceeded');return original(k,v)};try{assert.throws(()=>S.save(d),/Could not save/);assert.equal(JSON.stringify(S.draft()),before);assert.equal(JSON.stringify(providerKeys),keys)}finally{store.set=original}});
 await test('#401 unstarred imported Piper speaker remains selectable and validates for Save',async()=>{const d=S.draft();d.primary='local';d.models.local.narrator='en_US-libritts_r-medium#611';assert.equal(S._validate(d),'');assert(S.catalog('local',d.models.local).some(v=>v.id===d.models.local.narrator));});
 await test('#401 a small actor bank reuses a matching narrator before crossing gender',async()=>{const d=draft('inworld'),c=d.models.inworld;delete c.cast[TTS.starsList()[0].id];c.voices=c.voices.slice(0,2);const female=TTS.starsList().find(v=>v.g==='F');assert.equal(S.actor('inworld',female.id,c),'a');});
 await test('#401 malformed saved root does not crash the settings dialog',async()=>{const k=S._keys.settings,old=store.get(k);try{store.set(k,'null');assert(S.draft().models.inworld);store.set(k,'[]');assert(S.draft().models.inworld)}finally{if(old===null)store.del(k);else store.set(k,old)}});

 await test('#401 Speechify long audition waits for each response body before requesting another group',async()=>{
  const pending=[];let active=0,max=0;
  global.fetch=(u,o)=>{active++;max=Math.max(max,active);const p={signal:o.signal};pending.push(p);return Promise.resolve({ok:true,arrayBuffer:()=>new Promise(resolve=>{p.finish=()=>{active--;resolve(new Uint8Array([0,0,255,127]).buffer)}})})};
  S.test(draft('speechify'),('A traveler waits beside the quiet river. ').repeat(15),'a',()=>{});await sleep(20);
  assert.equal(pending.length,1,'free tier received overlapping speech requests');
  pending[0].finish();await sleep(20);assert.equal(pending.length,2,'next group never requested');assert.equal(sources.length,1,'first group was not scheduled');
  TTS.stop();assert(pending[1].signal.aborted,'Stop left the next request alive');pending[1].finish();await sleep(10);assert.equal(max,1);assert.equal(sources.length,1,'late cancelled audio played');
 });
 await test('#401 Speechify reports concurrency versus request-rate limits and Retry-After without retrying; #405 an HTTP-date, junk, zero, over-a-day or empty Retry-After omits the hint and never invents one',async()=>{
  for(const code of ['concurrency_limit_reached','rate_limited']){
   let count=0;global.fetch=async()=>{count++;return{ok:false,status:429,headers:{get:k=>k==='Retry-After'?'3':null},json:async()=>({error:{code,message:'provider detail'}})}};
   const r=await S._fetch('speechify',{text:'A quiet road.',voice:'a'},draft('speechify').models.speechify,'fixture');
   assert.match(r.fail,/HTTP 429/);assert.match(r.fail,code==='concurrency_limit_reached'?/simultaneous speech requests/:/request-rate limit/);assert.match(r.fail,/try again in 3s/);assert.equal(count,1);
  }
  for(const bad of ['Wed, 21 Oct 2026 07:28:00 GMT','abc','0','-5','90000','']){
   let count=0;global.fetch=async()=>{count++;return{ok:false,status:429,headers:{get:k=>k==='Retry-After'?bad:null},json:async()=>({error:{code:'rate_limited',message:'provider detail'}})}};
   const r=await S._fetch('speechify',{text:'A quiet road.',voice:'a'},draft('speechify').models.speechify,'fixture');
   assert.match(r.fail,/HTTP 429/);assert.match(r.fail,/request-rate limit/);assert.doesNotMatch(r.fail,/try again/,'an unusable Retry-After ('+JSON.stringify(bad)+') must omit the hint, never invent one: '+r.fail);assert.equal(count,1,'no retry');
  }
 });
 await test('#401 malformed or stalled 429 body remains bounded and attributable',async()=>{
  global.fetch=async()=>({ok:false,status:429,json:async()=>{throw Error('bad JSON')}});assert.match((await S._fetch('speechify',{text:'Wait.',voice:'a'},draft('speechify').models.speechify,'fixture')).fail,/HTTP 429/);
  global.setTimeout=(fn,ms)=>realTimer(fn,Math.min(ms,15));let signal;global.fetch=async(u,o)=>{signal=o.signal;return{ok:false,status:429,json:()=>new Promise(()=>{})}};
  assert.match((await settled(S._fetch('speechify',{text:'Wait.',voice:'a'},draft('speechify').models.speechify,'fixture'))).fail,/timeout/);assert(signal.aborted);
 });

 await test('#401 Speechify limit reason reaches the visible audition error',async()=>{
  toasts.length=0;global.fetch=async()=>({ok:false,status:429,json:async()=>({error:{code:'concurrency_limit_reached'}})});
  S.test(draft('speechify'),'A quiet road.','a',()=>{});await sleep(20);
  assert(toasts.some(t=>t.includes('Speechify')&&t.includes('simultaneous speech requests')));assert.equal(sources.length,0);assert.equal(TTS.isPlaying(),false);
 });
 /* #467 carry-over: the retired OpenAI suites (#398 transport, #399 casting) were the ONLY guards of four shared behaviours the
    live readers still run — measured by mutating each site against the post-cut gate (all four went green) and against HEAD
    (each caught only by a #398/#399 test). Same assertions, moved onto the surviving Inworld/Speechify paths; the fourth (a new
    audition stops the previous one) had been proven only for the retired OpenAI audition, never for this one. */
 await test('#467 (carried from #399) auto-cast gender on the live Inworld path: the edited star bench wins, a legacy "(F)" label still counts, and an unstarred shipped pin keeps its gender',async()=>{
  const K='tnd_speaker_stars_v1',old=store.get(K),c=draft('inworld').models.inworld;
  c.voices=[{id:'a',g:'F'},{id:'b',g:'M'},{id:'c',g:'F'},{id:'d',g:'M'},{id:'e',g:'F'},{id:'f',g:'M'}];c.narrator='a';
  const gOf=id=>(c.voices.find(v=>v.id===id)||{}).g;
  try{
   store.del(K);const shipped=TTS.starsList(),edited=[],legacy=[];
   for(let i=1;i<=8;i++){edited.push({id:'custom#'+i,label:'Reader (F)',g:'M'});legacy.push({id:'legacy#'+i,label:'Reader (F)'});}
   store.set(K,JSON.stringify(edited.concat(legacy)));
   for(const s of edited)assert.equal(gOf(S.actor('inworld',s.id,c)),'M','edited structured gender ignored: '+s.id);
   for(const s of legacy)assert.equal(gOf(S.actor('inworld',s.id,c)),'F','legacy label gender ignored: '+s.id);
   for(const s of shipped)assert.equal(gOf(S.actor('inworld',s.id,c)),s.g,'unstarred shipped pin lost its gender: '+s.id);
  }finally{if(old===null)store.del(K);else store.set(K,old);}
 });
 await test('#467 (carried from #398) a live Inworld read plays out-of-order synthesis in order and releases every decoded buffer',async()=>{
  S.save(draft('inworld'));const pending=[],audio=()=>({ok:true,json:async()=>({audioContent:Buffer.from([0,0,255,127]).toString('base64')})});
  global.fetch=(u,o)=>new Promise(resolve=>pending.push(resolve));
  TTS.speak('First line. Second line.',null,{1:'cast-a'});await sleep(10);
  assert.equal(pending.length,2,'both voices must be in flight');
  pending[1](audio());await sleep(5);assert.equal(sources.length,0,'second voice jumped ahead');
  pending[0](audio());await sleep(10);assert.equal(sources.length,2);assert.equal(sources[0].buffer.duration,2/24000);assert(TTS.isPlaying());
  sources.slice().forEach(s=>s.onended());assert.equal(TTS.isPlaying(),false);assert(sources.every(s=>s.buffer===null),'a finished group kept its decoded audio');
  store.del(S._keys.settings);store.del(S._keys.credentials);
 });
 await test('#467 (carried from #398) Skip aborts a cloud audition and releases its Test pulse',async()=>{
  let signal;const phases=[];global.fetch=(u,o)=>{signal=o.signal;return new Promise(()=>{})};
  S.test(draft('speechify'),'A quiet road.','b',p=>phases.push(p));await sleep(10);
  assert(signal,'the audition never sent its request');TTS.skip();
  assert(signal.aborted,'Skip left the audition request running');assert.equal(phases.at(-1),'idle','Skip left the Test pulse stuck');assert.equal(TTS.isPlaying(),false);
 });
 await test('#467 (carried from #398) a new cloud audition cancels the previous one before it starts',async()=>{
  const pending=[],old=[],fresh=[];global.fetch=(u,o)=>{pending.push(o.signal);return new Promise(()=>{})};
  S.test(draft('speechify'),'A quiet road.','a',p=>old.push(p));await sleep(5);
  S.test(draft('speechify'),'A quiet road.','b',p=>fresh.push(p));await sleep(5);
  assert(pending[0].aborted,'the first audition request is still running');assert.equal(old.at(-1),'idle','the first audition pulse was never released');assert.equal(fresh.at(-1),'loading');
  TTS.stop();assert.equal(fresh.at(-1),'idle');
 });
 console.log((process.exitCode?'FAILED':'ALL GREEN')+' — '+passed+' settings/transport groups');
})().catch(e=>{console.error(e);process.exitCode=1});
