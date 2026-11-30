/* Stage 0: THE LAYOUT AND THE DRAWING. Facts in, pictures out. The map library and the engine's own sheet recipes, as they
   stand. No model in it. Run from the repo root:
     node draw.js <runDir> <facts file> <label>
   Writes <runDir>/<label>-*.svg, <label>-*.png and <label>-layout.json (what the layout decided, and what the library said). */
var fs=require('fs'),path=require('path'),root=process.cwd();
var runDir=process.argv[2],factsFile=process.argv[3],label=process.argv[4];
if(!runDir||!factsFile||!label){console.error('usage: node draw.js <runDir> <facts> <label>');process.exit(1);}
var C=require(path.join(__dirname,'check-facts.js'));
var meta=JSON.parse(fs.readFileSync(path.join(runDir,'meta.json'),'utf8'));
var facts=C.parseReply(fs.readFileSync(factsFile,'utf8')).facts;
var log=console.log;console.log=function(){};console.warn=function(){};/* the engine is chatty while it loads */
require(path.join(root,'dev/load-engine.js')).loadEngine('game.js');
console.log=log;
var T=TnDMaps,SEED='silence-between-leaves',OPP={N:'S',NE:'SW',E:'W',SE:'NW',S:'N',SW:'NE',W:'E',NW:'SE'},LEVEL={low:0.3,medium:0.5,high:0.7};
var SIX=['forest','marsh','mountain','hills','heath','desert'];
var report={label:label,seed:SEED,library:T.version||null,region:{},sheets:{},notes:[]};
function note(s){report.notes.push(s);}
var byName={};facts.places.forEach(function(p){byName[p.name]=p;});
var world=facts.places.filter(function(p){return !p.inside;}),inner=facts.places.filter(function(p){return !!p.inside;});

/* ---------- the region ---------- */
function regionParams(story){
  var R=facts.region||{},p={seed:SEED+'/region',width:1600,height:1100,title:meta.region,story:story};
  if(R.landmass)p.landmass=R.landmass;if(LEVEL[R.relief])p.relief=LEVEL[R.relief];if(LEVEL[R.moisture])p.moisture=LEVEL[R.moisture];
  return p;
}
function placeGround(p){if(p.kind==='cave')return 'hills';if(p.kind==='building')return null;return SIX.indexOf(p.ground)>=0?p.ground:null;}
var base=T.generate('region',regionParams({places:[],links:[]}));
var spots={},order=[],taken=[],start=byName[meta.start]||world[0];
function setDown(p,from,dir,why){
  var hit=T.region.place(base,{ground:placeGround(p),from:from?spots[from]:null,bearing:from?dir:null,taken:taken});
  spots[p.name]=hit.at;taken.push(hit.at);order.push(p.name);
  report.region[p.name]={at:hit.at,ground:placeGround(p),groundFound:hit.matched,from:from||null,bearing:dir||null,bearingKept:hit.along,why:why};
}
setDown(start,null,null,'the starting place: the middle of the sheet');
var moved=true;
while(moved){moved=false;
  world.forEach(function(p){
    if(spots[p.name])return;
    var best=null;
    facts.ways.forEach(function(w){
      var q=w.from===p.name?w.to:(w.to===p.name?w.from:null);if(!q||!spots[q])return;
      var dir=w.bearing?(w.from===q?w.bearing:OPP[w.bearing]):null;
      if(!best||(dir&&!best.dir))best={from:q,dir:dir};
    });
    if(best){setDown(p,best.from,best.dir,best.dir?'a stated direction':'a way with no stated direction: set beside');moved=true;}
  });
}
world.forEach(function(p){if(!spots[p.name]){setDown(p,start.name,null,'NO WAY to any placed place in the facts: set beside the start');note('The region: '+p.name+' has no way in the facts. It was set beside the starting place.');}});
var pid={};order.forEach(function(n,i){pid[n]='p'+i;});
function story(names){
  var links=[];facts.ways.forEach(function(w,i){if(names.indexOf(w.from)>=0&&names.indexOf(w.to)>=0&&pid[w.from]&&pid[w.to])links.push({id:'l'+i,from:pid[w.from],to:pid[w.to],sure:!!w.bearing});});
  return {places:names.map(function(n){var g=placeGround(byName[n]),o={id:pid[n],name:n,at:spots[n]};if(g)o.ground=g;return o;}),links:links};
}
var docs=[];
function keep(name,doc,opts){docs.push({name:name,doc:doc,opts:opts||{}});if(doc.warnings&&doc.warnings.length)note(name+': the library warned: '+doc.warnings.join(' | '));}
var regionDoc=T.generate('region',regionParams(story(order)));
keep('region-gm',regionDoc);
keep('region-player-turn1',T.generate('region',regionParams(story([start.name]))),{reveal:{points:[spots[start.name]],paths:[],radius:ATLAS_REGION_REVEAL},markers:[{id:'party',kind:'party',x:spots[start.name][0],y:spots[start.name][1]}]});

/* ---------- the sheets ---------- */
function regionTerrain(name){/* the ground the region shows where a place stands: the library's own reading */
  var at=spots[name];if(!at)return null;
  try{var w=T.wild.fromRegion(regionDoc,at);return w&&w.terrain||null;}catch(e){note(name+': the region gave no ground at its spot ('+e.message+')');return null;}
}
function sheetFor(p){
  var draws={country:'wild',settlement:'wild',cave:'cave',building:'building'}[p.kind],R={declared:p.kind+(p.form?' ('+p.form+')':''),ground:null,groundFrom:null,exits:[],placed:[],byLayout:[],listed:[]};
  if(p.kind==='settlement'&&p.form==='streets'){R.skipped='a street town: the town generator is not driven by this test';return R;}
  var nk=atlasSheetNameKind({id:p.name,container:p.name,name:p.name}),place={id:SEED+'/'+p.name,container:null,name:''},ground=null;
  if(draws==='wild'){
    if(SIX.indexOf(p.ground)>=0){ground=p.ground;R.groundFrom='the facts';}
    else if(nk&&nk.draws==='wild'){ground=nk.terrain;R.groundFrom='the name (the engine\'s table)';}
    else if(p.inside&&byName[p.inside]&&SIX.indexOf(byName[p.inside].ground)>=0){ground=byName[p.inside].ground;R.groundFrom='the place it lies in';}
    else{ground=regionTerrain(p.inside||p.name);if(SIX.indexOf(ground)<0){R.groundSeen=ground;ground=ground?'heath':null;}R.groundFrom='the region where it stands';}
    if(!ground){R.skipped='no ground: nothing stated, nothing in the name, none read off the region';return R;}
    place.ground=ground;
  }else if(nk&&nk.draws===draws){place={id:SEED+'/'+p.name,container:p.name,name:p.name};R.groundFrom='the name (the engine\'s table)';}
  else place.ground=draws;
  R.ground=ground||draws;
  /* the ways: for a place of the world, every way the facts state; for a place inside another, the way back out */
  var ways=[];
  if(p.inside)ways.push({id:'back',key:p.inside,name:p.inside,bearing:null,lean:null,to:p.inside});
  facts.ways.forEach(function(w,i){
    var q=w.from===p.name?w.to:(w.to===p.name?w.from:null);if(!q||q===p.inside)return;
    if(byName[q]&&byName[q].inside===p.name)return;/* a place inside this one is drawn on it, not led to */
    ways.push({id:'w'+i,key:q,name:q,bearing:w.bearing?(w.from===p.name?w.bearing:OPP[w.bearing]):null,lean:null,to:q});
  });
  /* the things: what the facts name here, then the declared places inside it. One with no stated direction is given a
     free one BY THE LAYOUT (the facts state none), beside its `near` thing when the facts give one. */
  var things=facts.things.filter(function(t){return t.place===p.name;}).map(function(t){return {name:t.name,bearing:t.bearing||null,near:t.near||null};})
    .concat(inner.filter(function(q){return q.inside===p.name;}).map(function(q){return {name:q.name,bearing:null,near:null,place:true};}));
  var used={},ring=C.BEAR,free=['NE','SW','NW','SE','N','S','E','W'],feats=[];
  ways.forEach(function(w){if(w.bearing)used[w.bearing]=true;});
  if(draws!=='wild')used[OPP[(ways[0]&&ways[0].bearing)||'S']]=false;
  things.forEach(function(t){if(t.bearing)used[t.bearing]=true;});
  things.forEach(function(t,i){
    var b=t.bearing,how='stated',k,a;
    if(!b){
      if(t.near){a=feats.filter(function(f){return C.fold(f.label)===C.fold(t.near);})[0];if(a&&a.bearing){for(k=1;k<8&&!b;k++){var c=ring[(ring.indexOf(a.bearing)+k)%8];if(!used[c])b=c;}how='the layout, beside '+t.near;}}
      for(k=0;k<free.length&&!b;k++)if(!used[free[k]]){b=free[k];how='the layout';}
      if(b)R.byLayout.push(t.name+' > '+b+' ('+how+')');
    }
    if(b)used[b]=true;
    feats.push({id:'f'+i,label:t.name,bearing:b||'unknown',mode:'observed',source:{turn:i+1}});
  });
  var recipe;
  try{recipe=atlasSheetRecipe(place,feats,ways,[]);}catch(e){R.skipped='the engine refused the recipe: '+e.message;return R;}
  if(!recipe){R.skipped='the engine has no drawing for it'+(draws!=='wild'&&!ways.length?' (a site needs a way in, and the facts state none)':'');return R;}
  recipe.params.title=p.name;
  var doc;
  try{doc=T.generate(recipe.generator,recipe.params);}catch(e){R.skipped='the library refused: '+e.message;return R;}
  R.generator=recipe.generator;
  R.exits=ways.map(function(w){return w.name+(w.bearing?' ('+w.bearing+', stated)':' (no stated direction)');});
  R.listed=((doc.unplaced||(doc.site&&doc.site.unplaced)||[])).map(function(u){return u.name;});
  R.placed=feats.filter(function(f){return f.bearing!=='unknown'&&R.listed.indexOf(f.label)<0;}).map(function(f){return f.label+' ('+f.bearing+')';});
  keep('sheet-'+p.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),doc);
  return R;
}
facts.places.forEach(function(p){report.sheets[p.name]=sheetFor(p);});

/* ---------- SVG, then PNG in headless Chrome ---------- */
var svgs=docs.map(function(d){
  var scene=T.scene.build(d.doc,'ink',{reveal:d.opts.reveal||null});
  if(d.opts.markers)scene=T.markers.apply(scene,d.opts.markers,'ink');
  var width=d.doc.generator.name==='region'?1600:800,svg=T.renderSVG(scene,{width:width}),height=Math.round(width*scene.height/scene.width);
  if(process.argv[5]==='--svg')fs.writeFileSync(path.join(runDir,label+'-'+d.name+'.svg'),svg);
  return {name:d.name,svg:svg,width:width,height:height,dropped:scene.dropped?scene.dropped.length:0};
});
svgs.forEach(function(s){if(s.dropped)note(s.name+': '+s.dropped+' label(s) had no room and were dropped by the scene');});
fs.writeFileSync(path.join(runDir,label+'-layout.json'),JSON.stringify(report,null,1));
log(label+': '+svgs.length+' drawings; world places '+order.length+'; notes '+report.notes.length);
Object.keys(report.sheets).forEach(function(n){var s=report.sheets[n];log('  '+n+': '+(s.skipped?'NOT DRAWN, '+s.skipped:s.generator+' on '+s.ground+' ['+s.groundFrom+']; placed '+s.placed.length+', by layout '+s.byLayout.length+', listed '+s.listed.length));});
report.notes.forEach(function(n){log('  note: '+n);});
(async function(){
  var B=require(path.join(root,'dev/cdp-browser.js')),chrome=B.locateChrome();
  if(!chrome.path){log('PNG SKIPPED: '+chrome.why);return;}
  var browser=await B.chromium.launch({executablePath:chrome.path,headless:true});
  try{
    for(var i=0;i<svgs.length;i++){
      var s=svgs[i],context=await browser.newContext({viewport:{width:s.width,height:s.height}}),page=await context.newPage();
      await page.route('**/*',(function(s){return async function(route){var u=new URL(route.request().url());
        if(u.pathname==='/map.svg')return route.fulfill({status:200,contentType:'image/svg+xml',body:s.svg});
        if(u.pathname==='/')return route.fulfill({status:200,contentType:'text/html',body:"<!doctype html><html style='overflow:hidden'><body style='margin:0;overflow:hidden'><img src='/map.svg' width='"+s.width+"' height='"+s.height+"' style='display:block'></body></html>"});
        return route.abort();};})(s));
      await page.setViewportSize({width:s.width,height:s.height});
      await page.goto('http://maps.test/');await page.waitForTimeout(500);
      await page.screenshot({path:path.join(runDir,label+'-'+s.name+'.png')});
      if(typeof page.close==='function')await page.close();
    }
    log('wrote '+svgs.length+' PNG(s)');
  }finally{await browser.close();}
})().catch(function(e){log('PNG FAILED: '+(e&&e.stack||e));process.exit(1);});
