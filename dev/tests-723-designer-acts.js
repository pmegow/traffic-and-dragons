const assert=require('assert/strict');
const A=require('../designer-acts.js');
let failures=0,count=0;
function test(name,fn){try{fn();count++;console.log('PASS #723 '+name);}catch(e){failures++;console.error('FAIL #723 '+name+': '+e.message);}}
function acts(){return [{title:'Forest'},{title:'Fen'},{title:'Mine'}];}
test('checkbox views preserve absent and legacy fields',()=>{
 const as=acts(),all={},late={revealAct:2},none={availableActs:[]};
 assert.deepEqual(A.selection(all,as),[1,2,3]);assert.deepEqual(all,{});
 assert.deepEqual(A.selection(late,as),[2,3]);assert.deepEqual(late,{revealAct:2});assert.deepEqual(A.selection(none,as),[]);
 A.choose(late,[1,3],as);assert.deepEqual(late,{availableActs:[1,3]});A.choose(late,[1,2,3],as);assert.deepEqual(late,{});
});
test('invalid checkbox data is refused rather than widened',()=>{
 const as=acts();for(const availableActs of [null,1,[0],[4],[1,1],['1']])assert.throws(()=>A.selection({availableActs},as),/act/i);
 assert.throws(()=>A.selection({availableActs:[1],revealAct:2},as),/both|conflict/i);
});
test('reorder follows act identity for creatures secrets and armor',()=>{
 const b={acts:acts(),creatures:[{name:'Scout',availableActs:[1,3]},{name:'Raider',revealAct:2},{name:'Hare'}],npcs:[{name:'Guide',secret:'Truth',revealAct:2,armor:3}]};
 A.restructure(b,[b.acts[2],b.acts[0],b.acts[1]]);
 assert.deepEqual(b.creatures[0].availableActs,[1,2]);assert.deepEqual(b.creatures[1].availableActs,[1,3]);assert.equal(b.creatures[1].revealAct,undefined);assert.equal(b.creatures[2].availableActs,undefined);
 assert.equal(b.npcs[0].revealAct,3);assert.equal(b.npcs[0].armor,1);
});
test('new acts default on only for unrestricted creatures',()=>{
 const b={acts:acts(),creatures:[{name:'All'},{name:'Some',availableActs:[1]}],npcs:[]};A.restructure(b,b.acts.concat({title:'Return'}));
 assert.deepEqual(A.selection(b.creatures[0],b.acts),[1,2,3,4]);assert.deepEqual(A.selection(b.creatures[1],b.acts),[1]);
});
test('structural edits preserve explicit restrictions across deletion and later insertion',()=>{
 const b={acts:acts().slice(0,2),creatures:[{availableActs:[2]},{availableActs:[]}]};
 A.restructure(b,[b.acts[1]]);assert.deepEqual(b.creatures[0].availableActs,[1]);assert.deepEqual(b.creatures[1].availableActs,[]);
 A.restructure(b,b.acts.concat({title:'New'}));assert.deepEqual(A.selection(b.creatures[0],b.acts),[1]);
 A.restructure(b,[]);assert.deepEqual(b.creatures[0].availableActs,[]);
 A.restructure(b,[{title:'Return'}]);assert.deepEqual(A.selection(b.creatures[0],b.acts),[]);
});
test('padded numeric armor follows its act and protects deletion',()=>{
 const b={acts:acts(),creatures:[],npcs:[{name:'Guide',armor:' 2 '}]};
 A.restructure(b,[b.acts[1],b.acts[0],b.acts[2]]);assert.equal(b.npcs[0].armor,1);
 assert.throws(()=>A.restructure(b,b.acts.slice(1)),/Guide/);
 assert(A.problem([NaN],b.acts));
});
test('deletion never retargets a secret and refusal is atomic',()=>{
 const b={acts:acts(),creatures:[{availableActs:[1,3]}],npcs:[{name:'Guide',secret:'Truth',revealAct:2}]},before=JSON.stringify(b);
 assert.throws(()=>A.restructure(b,[b.acts[0],b.acts[2]]),/Guide.*act|act.*Guide/i);assert.equal(JSON.stringify(b),before);
 delete b.npcs[0].revealAct;delete b.npcs[0].secret;A.restructure(b,[b.acts[1]]);assert.deepEqual(b.creatures[0].availableActs,[]);
});
/* #874 R3 (owner 2026-12-14): the GM is sent the premise whole from the first turn, so an act's plan written there is
   known from the start, whatever the game holds back of the act itself. */
test('#874 a premise that names a later act is found, by its number or by its own title; the first act is never reported',()=>{
 const as=[{title:'Beneath the Green Crown'},{title:'A Tale of Two Crowns'},{title:'The Crown Below'},{title:'Ends'}];
 const acts=(p,list)=>A.premiseActs(p,list||as).map(r=>r.act);
 assert.deepEqual(A.premiseActs('Two courts keep an uneasy peace. Act I: survive the clash.',as),[]);
 assert.deepEqual(A.premiseActs('Act II: the second king denies it.',as),[{act:2,title:'A Tale of Two Crowns',words:'Act II'}]);
 assert.deepEqual(acts('ACT 3 is the mine. Then act 4.'),[3,4]);assert.deepEqual(acts('His part is revealed in Act III.'),[3]);
 assert.deepEqual(acts('In act two the heirs meet; the third act frees them.'),[2,3]);
 assert.deepEqual(acts('Act IV, Act II and Act II again.'),[2,4],'each act once, in the order of the acts');
 assert.deepEqual(A.premiseActs('The peace is old.\n\nthe crown below. Grist holds both heirs.',as),[{act:3,title:'The Crown Below',words:'the crown below'}],'a title that opens a line as a heading, whatever its capitals');
 assert.deepEqual(acts('Then The Crown Below: Grist holds both heirs.'),[3],'a title followed by a colon');
 assert.deepEqual(acts('  A Tale of Two Crowns — the second king denies it.\nEnds'),[2,4],'a dash, and a line that is the title alone');
 assert.deepEqual(acts('Two champions never came back from the Crown Below, and it all ends in fire.'),[],'a title inside a sentence is an ordinary name: an act is often named for a place');
 assert.deepEqual(acts('The Crown Below is where the road ends.\nEnds are near.'),[],'a line that merely begins with the title is a sentence');
 assert.deepEqual(acts('Beneath the Green Crown: the court gathers.'),[],'the first act is in play from the start');
 assert.deepEqual(acts('An act of war. They act in haste. To act I must know more. The pact 2 lords signed.'),[]);
 assert.deepEqual(acts('act ii'),[],'a roman numeral is read in capitals only, so "act i" is no act');
 assert.deepEqual(A.premiseActs('Act V looms.',as),[{act:5,title:'',words:'Act V'}],'an act the blueprint does not have yet is still a later act');
 assert.deepEqual(acts('Act 2.',[]),[2]);[null,undefined,7,{}].forEach(list=>assert.deepEqual(A.premiseActs('Act 2.',list),[{act:2,title:'',words:'Act 2'}],'a blueprint with no list of acts'));
 [null,undefined,7,'',{}].forEach(p=>assert.deepEqual(A.premiseActs(p,as),[]));
 const before=JSON.stringify(as);A.premiseActs('Act II',as);assert.equal(JSON.stringify(as),before);
});
test('#874 what the author is told: the acts by number and title, and why it matters; nothing when the premise names none',()=>{
 const as=[{title:'Forest'},{title:'A Tale of Two Crowns'},{title:'The Crown Below'},{title:''}];
 assert.equal(A.premiseActsText('Two courts keep an uneasy peace.',as),'');
 assert.equal(A.premiseActsText('Act II: the fen.',as),'The premise names Act 2 (“A Tale of Two Crowns”). The storyteller reads the whole premise from the first turn, so what it says of a later act is known from the start. Keep each act’s plan in that act’s own fields: the game holds those back until the story gets there.');
 assert.match(A.premiseActsText('Act II, then The Crown Below: the mine, then Act IV.',as),/^The premise names Act 2 \(“A Tale of Two Crowns”\), Act 3 \(“The Crown Below”\) and Act 4\. /);
 assert.match(A.premiseActsText('Act II and Act III.',as),/Act 2 \(“A Tale of Two Crowns”\) and Act 3 \(“The Crown Below”\)\. /);
});
/* Row 884 (review of #874). Of the review's four notes on this warning one is a fault. The others are decisions the
   test above already holds: an act the blueprint does not have yet is still a later act, and a roman numeral is read
   in capitals only ("act i" would otherwise be read out of ordinary prose). */
test('#884 a title inside a longer word names no act',()=>{
 const two=[{title:'Peace'},{title:'War'}];
 assert.deepEqual(A.premiseActs('The postwar: years were hard.',two),[]);
 assert.deepEqual(A.premiseActs('The years were hard.\n\nPrewar\nNobody spoke of it.',two),[]);
 assert.deepEqual(A.premiseActs('War: the second winter.',two).map(r=>r.act),[2]);
 assert.deepEqual(A.premiseActs('Then, war: the second winter.',two).map(r=>r.act),[2],'after a space or a mark it is the title');
});
test('#874 no bundled original keeps a later act in its premise',()=>{
 const fs=require('fs'),path=require('path'),dir=path.join(__dirname,'../samples');
 const files=fs.readdirSync(dir).filter(f=>/\.blueprint$/.test(f));assert.ok(files.length>=8,'the bundled originals are read: '+files.length);
 files.forEach(f=>{const b=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'));assert.deepEqual(A.premiseActs(b.premise,b.acts).map(r=>'Act '+r.act),[],f);});
 const silence=JSON.parse(fs.readFileSync(path.join(dir,'the_silence_between_leaves.blueprint'),'utf8'));
 assert.match(silence.premise,/GM truth: Grist is the kidnapper; neither father ordered an abduction\./,'what the GM must know from the start stays');
 assert.match(silence.premise,/Ebonfeather drew the mortal through the opening boundary/);
 assert.match(silence.premise,/^The Forest Court of Glimmerveil and the Fen Court of the Stillwaters/);
});
console.log('#723 act controls: '+count+' passed, '+failures+' failed');process.exitCode=failures?1:0;
