/* Stage 0: THE CHECKER. No model in it. A draft that fails is refused whole.
   node check-facts.js <outDir> <facts.json>     exit 0 = accepted, 1 = refused. Prints every problem and every warning.
   exports check(meta, source, facts) → {ok, problems, warnings, stats} */
var fs=require('fs'),path=require('path');
var BEAR=['N','NE','E','SE','S','SW','W','NW'],KINDS=['country','settlement','cave','building'],GROUNDS=['forest','marsh','mountain','hills','heath','desert'],FORMS=['streets','scattered'];
var LAND=['continent','island','coast','archipelago','inland'],LEVEL=['low','medium','high'];
/* the compass words a quote must hold for a bearing to count as STATED: the bearing's own axis words, either sense
   (the text may say it from the other end: "reached westward from the clearing") */
var WORDS={N:/\b(north|northern|northward|south|southern|southward)/i,S:/\b(north|northern|northward|south|southern|southward)/i,E:/\b(east|eastern|eastward|west|western|westward)/i,W:/\b(east|eastern|eastward|west|western|westward)/i};
function norm(s){return String(s).replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/\s+/g,' ').trim();}
function fold(s){return norm(s).toLowerCase().replace(/^the\s+/,'');}
function check(meta,source,facts){
  var problems=[],warnings=[],src=norm(source),places=meta.places,pset={},seen={},npc={},i;
  function bad(m){problems.push(m);}function warn(m){warnings.push(m);}
  places.forEach(function(p){pset[p]=true;});meta.npcs.forEach(function(n){npc[fold(n)]=true;});
  function quote(q,what){
    if(typeof q!=='string'||!q.trim()){bad(what+': no quote');return '';}
    var n=norm(q);if(n.length>200)bad(what+': quote longer than 200 characters ('+n.length+')');
    if(src.indexOf(n)<0)bad(what+': the quote is not in the text: "'+n.slice(0,90)+'"');
    return n;
  }
  function bearing(b,q,what){
    if(b===null||b===undefined)return;
    if(BEAR.indexOf(b)<0){bad(what+': bearing '+JSON.stringify(b)+' is not a compass point');return;}
    var ok=true,k;for(k=0;k<b.length;k++)if(!WORDS[b.charAt(k)].test(q))ok=false;
    if(!ok)bad(what+': bearing '+b+' but its quote states no such direction: "'+q.slice(0,90)+'"');
  }
  if(!facts||typeof facts!=='object'||Array.isArray(facts)){bad('the reply is not a JSON object');return {ok:false,problems:problems,warnings:warnings,stats:{}};}
  ['places','ways','things'].forEach(function(k){if(!Array.isArray(facts[k])){bad(k+' is not a list');facts[k]=[];}});
  /* region */
  var R=facts.region;
  if(!R||typeof R!=='object')bad('region is missing');
  else{if(LAND.indexOf(R.landmass)<0)bad('region.landmass '+JSON.stringify(R.landmass));if(LEVEL.indexOf(R.relief)<0)bad('region.relief '+JSON.stringify(R.relief));if(LEVEL.indexOf(R.moisture)<0)bad('region.moisture '+JSON.stringify(R.moisture));quote(R.quote,'region');}
  /* places */
  facts.places.forEach(function(p,ix){
    var what='place '+JSON.stringify(p&&p.name);
    if(!p||typeof p!=='object'){bad('places['+ix+'] is not an object');return;}
    if(!pset[p.name]){bad(what+' is not a declared place');return;}
    if(seen[p.name]){bad(what+' appears twice');return;}seen[p.name]=p;
    if(p.inside!==null&&p.inside!==undefined){if(!pset[p.inside])bad(what+': inside '+JSON.stringify(p.inside)+' is not a declared place');else if(p.inside===p.name)bad(what+' is inside itself');}
    if(KINDS.indexOf(p.kind)<0)bad(what+': kind '+JSON.stringify(p.kind));
    if(p.ground!==null&&p.ground!==undefined&&GROUNDS.indexOf(p.ground)<0)bad(what+': ground '+JSON.stringify(p.ground));
    if(p.form!==null&&p.form!==undefined){if(FORMS.indexOf(p.form)<0)bad(what+': form '+JSON.stringify(p.form));else if(p.kind!=='settlement')bad(what+': a form is for a settlement, and this is a '+p.kind);}
    if(p.kind==='settlement'&&!p.form)warn(what+': a settlement with no form');
    quote(p.quote,what);
  });
  places.forEach(function(p){if(!seen[p])bad('declared place '+JSON.stringify(p)+' is missing');});
  /* nothing inside itself, however long the chain */
  places.forEach(function(p){var c=p,n=0;while(seen[c]&&seen[c].inside&&n<=places.length){c=seen[c].inside;n++;}if(n>places.length)bad('place '+JSON.stringify(p)+' lies inside itself through a chain');});
  /* ways */
  var pairs={};
  facts.ways.forEach(function(w,ix){
    var what='way '+JSON.stringify(w&&w.from)+' > '+JSON.stringify(w&&w.to);
    if(!w||typeof w!=='object'){bad('ways['+ix+'] is not an object');return;}
    if(!pset[w.from]||!pset[w.to]){bad(what+' does not join two declared places');return;}
    if(w.from===w.to){bad(what+' joins a place to itself');return;}
    var k=[w.from,w.to].sort().join('\n');if(pairs[k]){bad(what+' is stated twice');return;}pairs[k]=true;
    bearing(w.bearing,quote(w.quote,what),what);
  });
  /* things */
  var per={},tseen={};
  facts.things.forEach(function(t,ix){
    var what='thing '+JSON.stringify(t&&t.name)+' in '+JSON.stringify(t&&t.place);
    if(!t||typeof t!=='object'){bad('things['+ix+'] is not an object');return;}
    if(!pset[t.place]){bad(what+': its place is not a declared place');return;}
    if(typeof t.name!=='string'||!t.name.trim()||t.name.length>40){bad(what+': a name of 1 to 40 characters is needed');return;}
    var f=fold(t.name);
    if(npc[f])bad(what+' is a character, not a thing');
    Object.keys(npc).forEach(function(n){if(f!==n&&f.indexOf(n)>=0)warn(what+' names the character '+n);});
    if(places.some(function(p){return fold(p)===f;}))bad(what+' is a declared place, not a thing');
    var key=t.place+'\n'+f;if(tseen[key]){bad(what+' appears twice');return;}tseen[key]=true;
    per[t.place]=(per[t.place]||0)+1;
    var q=quote(t.quote,what);bearing(t.bearing,q,what);
    if(t.near!==null&&t.near!==undefined&&typeof t.near!=='string')bad(what+': near must be a name or null');
    if(q&&norm(q).toLowerCase().indexOf(f)<0)warn(what+': its quote does not hold its name');
  });
  Object.keys(per).forEach(function(p){if(per[p]>8)bad('place '+JSON.stringify(p)+' has '+per[p]+' things; 8 at most');});
  /* near resolves to a thing of the same place or a declared place */
  facts.things.forEach(function(t){if(!t||typeof t.near!=='string')return;var f=fold(t.near);if(!tseen[t.place+'\n'+f]&&!places.some(function(p){return fold(p)===f;}))warn('thing '+JSON.stringify(t.name)+': near '+JSON.stringify(t.near)+' is neither a thing of its place nor a declared place');});
  var stats={places:facts.places.length,inside:facts.places.filter(function(p){return p&&p.inside;}).length,ways:facts.ways.length,waysWithBearing:facts.ways.filter(function(w){return w&&w.bearing;}).length,things:facts.things.length,thingsWithBearing:facts.things.filter(function(t){return t&&t.bearing;}).length,thingsNear:facts.things.filter(function(t){return t&&t.near;}).length};
  return {ok:problems.length===0,problems:problems,warnings:warnings,stats:stats};
}
/* a reply may wrap its JSON in a fence or a sentence: take the outermost object, and say so */
function parseReply(text){var a=text.indexOf('{'),b=text.lastIndexOf('}');if(a<0||b<a)throw new Error('no JSON object in the reply');return {facts:JSON.parse(text.slice(a,b+1)),wrapped:text.slice(0,a).trim().length>0||text.slice(b+1).trim().length>0};}
module.exports={check:check,parseReply:parseReply,norm:norm,fold:fold,BEAR:BEAR};
if(require.main===module){
  var dir=process.argv[2],file=process.argv[3];
  var meta=JSON.parse(fs.readFileSync(path.join(dir,'meta.json'),'utf8')),source=fs.readFileSync(path.join(dir,'source.md'),'utf8'),pr;
  try{pr=parseReply(fs.readFileSync(file,'utf8'));}catch(e){console.log('REFUSED: '+e.message);process.exit(1);}
  var r=check(meta,source,pr.facts);
  console.log((r.ok?'ACCEPTED':'REFUSED')+' '+path.basename(file)+(pr.wrapped?' (the reply wrapped its JSON in other text)':'')+' '+JSON.stringify(r.stats));
  r.problems.forEach(function(p){console.log('  PROBLEM '+p);});r.warnings.forEach(function(w){console.log('  warning '+w);});
  process.exit(r.ok?0:1);
}
