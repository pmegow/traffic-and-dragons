/* Stage 0: send the draft request to the GAME'S OWN model path and save the reply. Run from the repo root.
     PowerShell:  $env:GEMINI_API_KEY="..."; node audits/module-map-stage0-2026-11-29/run-model.js [model]
   The key stays in the shell; it is never written to disk. The request is request.md beside this file, sent whole as one
   message with no history, through callGM (the path every utility request of the game takes). The reply is written to
   <model>.reply.json beside this file, then checked. */
var fs=require('fs'),path=require('path'),root=process.cwd(),here=__dirname;
var runDir=fs.existsSync(path.join(here,'request.md'))?here:path.join(here,'run');
var model=process.argv[2]||null,key=process.env.GEMINI_API_KEY||'';
if(!key){console.error('GEMINI_API_KEY is not set in this shell. PowerShell: $env:GEMINI_API_KEY="..."');process.exit(2);}
if(/[^\x21-\x7e]/.test(key)){console.error('GEMINI_API_KEY holds a character that cannot go in an HTTP header: a pasted placeholder?');process.exit(2);}
var log=console.log,warn=console.warn;console.log=function(){};console.warn=function(){};
require(path.join(root,'dev/load-engine.js')).loadEngine('game.js');
console.log=log;console.warn=warn;
activeProvider='gemini';providerKeys.gemini=key;if(model)providerModels.gemini=model;
var used=providerModels.gemini||PROVIDERS.gemini.defaultModel,request=fs.readFileSync(path.join(runDir,'request.md'),'utf8');
log('model '+used+'; request '+request.length+' characters');
(async function(){
  var t0=Date.now(),reply;
  try{reply=await callGM(request,'You extract facts from a text and reply with one JSON object.',6000,null,{noHistory:true,kind:'map-draft',noRetry:true});}
  catch(e){console.error('THE REQUEST FAILED: '+(e&&e.message||e));process.exit(1);}
  var text=typeof reply==='string'?reply:(reply&&(reply.text||reply.content))||JSON.stringify(reply),out=path.join(runDir,used.replace(/[^a-z0-9.\-]+/gi,'_')+'.reply.json');
  fs.writeFileSync(out,text);
  log('reply '+text.length+' characters in '+Math.round((Date.now()-t0)/100)/10+' s, saved to '+out);
  var C=require(path.join(here,'check-facts.js')),meta=JSON.parse(fs.readFileSync(path.join(runDir,'meta.json'),'utf8')),source=fs.readFileSync(path.join(runDir,'source.md'),'utf8'),pr;
  try{pr=C.parseReply(text);}catch(e2){log('REFUSED: '+e2.message);process.exit(1);}
  var r=C.check(meta,source,pr.facts);
  log((r.ok?'ACCEPTED':'REFUSED')+(pr.wrapped?' (the reply wrapped its JSON in other text)':'')+' '+JSON.stringify(r.stats));
  r.problems.forEach(function(p){log('  PROBLEM '+p);});r.warnings.forEach(function(w){log('  warning '+w);});
  process.exit(r.ok?0:1);
})();
