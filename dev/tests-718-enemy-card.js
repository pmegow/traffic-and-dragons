// Execute the real card renderer; only the modal host is replaced.
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const engine=require('./load-engine.js');engine.loadEngine();engine.makeTestWorld();
(0,eval)(fs.readFileSync(path.join(__dirname,'../ui-mobile.js'),'utf8'));
let html='';global.modalShell=function(id,body){assert.equal(id,'enemy-modal');html=body;};
worldState.bestiary=[{name:'Borrowed-Banner Raider',kind:'goblin fae',threat:'moderate',desc:'A reed-cloaked figure.',notes:"One of Grist's raiders wearing a glamour and stolen court insignia."}];
const foe={name:'Borrowed-Banner Raider',hp:8,maxHp:12,ac:13,morale:'wary'};
const before=JSON.stringify(worldState.bestiary);
showEnemyDetails(foe);
assert.doesNotMatch(html,/Creature notes|Grist|glamour|stolen court insignia/,'#718 enemy card never renders GM notes');
assert.match(html,/A reed-cloaked figure/,'#718 public description retained');
assert.match(html,/Armor class<\/dt><dd>13/,'#718 live combat statistics retained');
assert.ok(html.indexOf("<div class='enemy-x'><button type='button' id='enemy-close' aria-label='Close'")===0,'#796 the card opens with its x, the one close control');
assert.equal(html.split("id='enemy-close'").length,2,'#796 one close control');
assert.doesNotMatch(html,/>Close<\/button>/,'#796 the Close button under the facts is gone');
{const css=fs.readFileSync(path.join(__dirname,'../mobile.css'),'utf8');assert.match(css,/\.enemy-x\{position:sticky;top:-14px;/,'#796 the x keeps its corner while the card scrolls');assert.match(css,/#enemy-modal>div\{max-height:85dvh;overflow:auto\}/,'#796 the card is the scroll box the x sticks in');assert.match(css,/\.enemy-x button::before,\.enemy-x button::after\{content:"";position:absolute;left:50%;top:50%;width:14px;height:2px;margin:-1px 0 0 -7px;/,'#796 the x is drawn about the centre of its circle');assert.match(css,/\.enemy-x button\{[^}]*font-size:0;position:relative;/,'#796 the font draws no x of its own');}
console.log('PASS #796 the enemy card closes by a pinned x');
assert.equal(JSON.stringify(worldState.bestiary),before,'#718 renderer does not alter author data');
console.log('PASS #718 enemy card never renders GM notes');
worldState.bestiary[0].displayName='Reed Rider';
showEnemyDetails(foe);
assert.doesNotMatch(html,/Borrowed-Banner Raider|goblin fae|moderate|Grist/,'#719 disguised card omits canonical identity and private classification');
assert.match(html,/Reed Rider/,'#719 disguise reaches the card title');
assert.match(html,/A reed-cloaked figure/,'#719 public appearance remains visible');
showEnemyDetails(Object.assign({},foe,{name:'Reed Rider'}));
assert.match(html,/A reed-cloaked figure/,'#719 exact public alias finds its description');
console.log('PASS #719 disguised card omits canonical identity and private classification');
// #741: the card shows the creature's authored portrait (owner 2026-11-13: the blueprint had one, the card drew none).
const pic='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD';
worldState.bestiary=[{name:'Heron-Crested Pikeguard',kind:'swamp fey soldier',threat:'moderate',desc:'A long-limbed fey.',portrait:pic}];
const heron={name:'Heron-Crested Pikeguard',hp:11,maxHp:18,count:3};
showEnemyDetails(heron);
assert.ok(html.indexOf("<div class='enemy-portrait'><img src='"+pic+"' alt='Heron-Crested Pikeguard (3)'></div>")>=0,'#741 the card draws the bestiary portrait');
assert.equal(html.indexOf('ALTERNATE'),-1,'#742 an undisguised creature\'s portrait carries no mark');
assert.ok(html.indexOf('<img')<html.indexOf("<dl class='enemy-facts'>"),'#741 the portrait sits above the facts');
console.log('PASS #741 the card draws the bestiary portrait');
delete worldState.bestiary[0].portrait;showEnemyDetails(heron);
assert.equal(html.indexOf('<img'),-1,'#741 a creature without a portrait draws no image');
worldState.bestiary[0].portrait='javascript:alert(1)';showEnemyDetails(heron);
assert.equal(html.indexOf('<img'),-1,'#741 a source that is not an image is refused');
assert.equal(html.indexOf('javascript:'),-1,'#741 the refused source never reaches the card');
console.log('PASS #741 a missing or refused portrait draws no image');
worldState.bestiary[0].portrait=pic;worldState.bestiary[0].displayName='Marsh Sentry';showEnemyDetails(heron);
assert.ok(html.indexOf("alt='Marsh Sentry (3)'")>=0,'#741 a disguised creature\'s image is labelled by its public name');
assert.equal(html.indexOf('Heron-Crested'),-1,'#741 the canonical name stays off a disguised card');
console.log('PASS #741 a disguised creature\'s image carries its public name');
// #742 (owner 2026-11-13): a disguised creature shows its ALTERNATE portrait; until the blueprint carries one, the standard
// portrait stands in with ALTERNATE across it — the true image never appears unmarked on a disguised card.
assert.ok(html.indexOf("<img src='"+pic+"' alt='Marsh Sentry (3)'><span class='enemy-portrait-standin'>ALTERNATE</span></div>")>=0,'#742 a disguised creature without an alternate shows the standard portrait marked ALTERNATE');
console.log('PASS #742 a disguised creature without an alternate shows the standard portrait marked ALTERNATE');
const alt='data:image/jpeg;base64,/9j/ALTALTALTALTALTALT';
worldState.bestiary[0].altPortrait=alt;showEnemyDetails(heron);
assert.ok(html.indexOf("<img src='"+alt+"' alt='Marsh Sentry (3)'></div>")>=0,'#742 a disguised creature shows its alternate portrait');
assert.equal(html.indexOf(pic),-1,'#742 the true portrait stays off a disguised card that has an alternate');
assert.equal(html.indexOf('ALTERNATE'),-1,'#742 an alternate portrait carries no mark');
console.log('PASS #742 a disguised creature shows its alternate portrait');
delete worldState.bestiary[0].displayName;showEnemyDetails(heron);
assert.ok(html.indexOf("<img src='"+pic+"'")>=0&&html.indexOf(alt)<0,'#742 an undisguised creature shows its standard portrait, never the alternate');
console.log('PASS #742 an undisguised creature shows its standard portrait, never the alternate');
// #802 (owner 2026-11-28): a NAMED individual of a bestiary kind - the fight is started under the person's name, so no
// entry bears it; the card finds the entry by the description the story gave of them.
worldState.bestiary=[{name:'Stag-Crowned Spearguard',kind:'forest fey soldier',threat:'moderate',desc:'An antlered guard.',portrait:pic},{name:'Heron-Crested Pikeguard',desc:'A long-limbed fey.',portrait:alt}];
worldState.npcs=[{name:'Edric Moorcroft',status:'fierce',rel:'wary',met:2,seenAs:'the stag-crowned spearguard'},{name:'Farren Rushmere',status:'wounded',rel:'wary',met:2,seenAs:'the wounded reedguard'},{name:'Mora Vane',status:'calm',rel:'wary',met:2}];
const edric={name:'Edric Moorcroft',hp:14,maxHp:32,ac:14};
showEnemyDetails(edric);
assert.ok(html.indexOf("<div class='enemy-portrait'><img src='"+pic+"'")>=0,'#802 a named individual shows the portrait of the kind the story described them as');
assert.match(html,/An antlered guard/,'#802 and its description');
assert.equal(html.indexOf(alt),-1,'#802 never another entry\'s portrait');
console.log('PASS #802 a named individual shows the portrait of the kind the story described them as');
showEnemyDetails({name:'Farren Rushmere',hp:5,maxHp:9});
assert.equal(html.indexOf('<img'),-1,'#802 a description that is no entry\'s name finds no portrait');
showEnemyDetails({name:'Mora Vane',hp:5,maxHp:9});
assert.equal(html.indexOf('<img'),-1,'#802 a character with no description finds no portrait');
showEnemyDetails({name:'A Stranger Nobody Filed',hp:5,maxHp:9});
assert.equal(html.indexOf('<img'),-1,'#802 a foe that is no registered character finds no portrait');
console.log('PASS #802 a description that is no entry\'s name finds no portrait');
worldState.npcs.push({name:'Heron-Crested Pikeguard',status:'x',rel:'wary',met:2,seenAs:'the stag-crowned spearguard'});
showEnemyDetails({name:'Heron-Crested Pikeguard',hp:5,maxHp:9});
assert.ok(html.indexOf(alt)>=0&&html.indexOf(pic)<0,'#802 an entry under the foe\'s own name decides before any description');
console.log('PASS #802 an entry under the foe\'s own name decides before any description');
// #803: the GM stated the named foe's creature ([COMBAT_CREATURE:]); the card draws that entry, and an answered none draws nothing.
worldState.npcs=worldState.npcs.filter(function(n){return n.name!=='Heron-Crested Pikeguard';});
showEnemyDetails({name:'Farren Rushmere',hp:5,maxHp:9,creature:'Heron-Crested Pikeguard'});
assert.ok(html.indexOf("<img src='"+alt+"'")>=0&&html.indexOf('A long-limbed fey.')>=0,'#803 a named foe shows the portrait and description of the creature the GM stated');
console.log('PASS #803 a named foe shows the portrait and description of the creature the GM stated');
showEnemyDetails({name:'Edric Moorcroft',hp:14,maxHp:32,creature:false});
assert.equal(html.indexOf('<img'),-1,'#803 a foe the GM said is none of the listed creatures shows no portrait');
console.log('PASS #803 a foe the GM said is none of the listed creatures shows no portrait');
