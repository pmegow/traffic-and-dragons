/* Run with Node from any checkout. No dependencies, API calls or user saves.
   node research/item_custody_battery.js <checkout>
   node research/item_custody_battery.js --matrix <baseline> <A> <B> <C> <D> <E>
   The matrix is deliberately cross-process. Each game's scripts bind globals. */
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process"), crypto = require("crypto");
const digest = value => crypto.createHash("sha256").update(value).digest("hex");
const json = x => JSON.stringify(x);
if (process.argv[2] === "--matrix") {
  const roots = process.argv.slice(3);
  if (roots.length !== 6) throw Error("Expected the baseline, then A through E.");
  const runs = roots.map(root => {
    const r = cp.spawnSync(process.execPath,[__filename,root],{encoding:"utf8",maxBuffer:8*1024*1024});
    if (r.status !== 0) throw Error(root+" failed\n"+r.stderr+"\n"+r.stdout);
    return JSON.parse(r.stdout);
  });
  const ref = runs[0];
  if (runs.some(r => r.battery !== ref.battery || json(r.cases.map(c=>c.id)) !== json(ref.cases.map(c=>c.id)))) throw Error("Battery mismatch.");
  for (const r of runs) {
    const diffs = (key) => r.corpus.filter((p,i) => p[key] !== ref.corpus[i][key]).map(p => p.id);
    r.diff = { proposals:diffs("proposal"), stable:diffs("stable"), volatile:diffs("volatile"), files:Object.keys(ref.files).filter(k=>r.files[k]!==ref.files[k]),
      controls:r.cases.filter((c,i)=>c.group==="control" && c.signature!==ref.cases[i].signature).map(c=>c.id) };
    r.summary = {};
    for(const c of r.cases) {
      const group = r.summary[c.group] ||= {};
      group[c.result] = (group[c.result]||0)+1;
    }
    console.log(r.branch, r.commit.slice(0,8), json(r.summary), "corpus",r.corpus.length,"diff",json(r.diff),"checks",json(r.checks));
  }
  fs.writeFileSync(path.join(__dirname,"item_custody_results.json"),JSON.stringify({generated:new Date().toISOString(),node:process.version,runs},null,2)+"\n");
  process.exit(0);
}
const root = path.resolve(process.argv[2] || ".");
const file = f => path.join(root,f), read = f => fs.readFileSync(file(f));
const git = (...args) => cp.execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
const report = {at:new Date().toISOString(),branch:git("branch","--show-current"),commit:git("rev-parse","HEAD"),battery:digest(fs.readFileSync(__filename)),
  inventory:digest(read("inventory.js")),files:{},cases:[],checks:{},sequence:[],corpus:[]};
for(const f of ["api.js","memory.js","tag_table.js","data.js","helpers.js","game.js","clock.js","table-talk.js","campaign_generator.js","capability_bible.js","class_bible.js","state.js","storage-adapter.js","index.html"])report.files[f]=digest(read(f));
const engine = require(file("dev/load-engine.js"));
engine.loadEngine();
report.version=APP_VERSION;
const logs=[];
console.log=console.warn=console.error=(...args)=>logs.push(args.map(String).join(" "));
global.addMsg=()=>({appendChild(){},remove(){},style:{}});
for(const key of ["showToast","syncUI","saveAll","saveCore","saveMem","updateCampMeta","speakNarration","generateActions","processPendingCompanionSheets","bondToast","showArchetypeModal","showStatBumpModal","updateAbPanel","updateSpPanel","updateInvPanel","checkLegacyCharacter"])global[key]=()=>{};
const hilde="Hilde Lambrook", rub="Charcoal rubbing of the reversed seal", flower="Lantern flower", a="King Rowan's forged ransom missive", b="King Stillwater's forged ransom missive";
const gain=n=>"[ITEM_GAINED:"+n+"]", lose=n=>"[ITEM_LOST:"+n+"]", give=(n,h=hilde)=>"[COMPANION_ITEM_GAINED:"+h+"|"+n+"]", back=n=>"[COMPANION_ITEM_LOST:"+hilde+"|"+n+"]";
const out=lose(a)+lose(b), transfer=lose(flower)+give(flower), extra=lose(rub), again=gain(rub);
const reclaim="“I’ve a sister tending an empty lamp, raven. Ask the next time. What do I call you?” I take my charcoal rubbing back for her to see. I ask the kings to keep the two originals together with their joint record. “Auden, Willow, tell them how you want to live. And can you help us call the march off before anyone mistakes a borrowed coat?”", scene33="“Call me Ebonfeather, Southron,” the dark bird rasps, dipping his sleek head in a rare, chastened bow. “My wings cross thresholds, but I carry no living passenger back across the dark. If you seek your hearth, the road must be opened by crown or root.”\n\nPrince Auden steps to Princess Willow’s side, their hands unclasped now but brushing as they face the silent ranks of antlered spears and reed pikes. \n\n“Father, King Stillwater,” Auden calls out, his voice carrying over the windless heath. “The Down Below starved us of sap and current alike, but in that dark we learned the border is not a knife to cut us apart. We return to neither court as captives or pawns. We will rule the boundary together, if peace has any soil left to take root.”\n\n“Send runners to the northern tracks,” Willow urges, her amber gaze sweeping over the watching host. “Proclaim that any mine-hand laying down counterfeit mail will find safe hearth and full grain-measures at Reedglass Keep. Let the horn-calls sound withdrawal, not blood.”\n\nBoth monarchs stand motionless beneath the cold sky, looking upon their recovered heirs with a terrible mixture of pride and wounded grief. ";
const gift="“Thank you, Stillwater.” I tuck the same seeing stone into the pocket beside my heart. I witness the vows aloud and let the heirs speak in their own names before their fathers. I offer Hilde my lantern flower as a gift to guide her people past the tar on the causeway, and wait for her answer.", scene35="Beneath the quieted vault of the border sky, Prince Auden and Princess Willow clasp hands over the grey river-stone, speaking their chosen betrothal into the stillness. No father wrote the words, but both sovereigns bow their crowned heads in grave assent, pledging the seam as neutral ground where wood, marsh, and mine-folk shall share equal bread.\n\nYou hold out the brittle lantern flower to Hilde, its pale woodland embers catching the gold flecks in her amber eyes. She takes the blossom with calloused, webbed fingers, her stern mouth softening into an unhurried, measuring gaze that lingers on your face.\n\n“A light that eats bog-tar is a king’s gift to a boatman, Tamsin,” she murmurs, tucking the glowing stem securely into the leather bindings of her jerkin. “The Stillwaters will need clear channels when the trade-rafts come south. But when your Waystone turns on its hinge, I will see you to the threshold. My feet are sworn to the water, but no shore where you walk is dryland to me.”\n\nKing Rowan turns his antlered brow toward the southern rise, where the ancient pillars of the Waystone Arch stand dark against the low hills.\n\n“A hunter from across the mist kept faith when two crowns forgot their own,” the Forest King intones, raising his ash staff toward the stones. “My son breathes the living wind. The passage home is bought and paid, mortal. The threshold waits on your word.” ";
const shortGift="I give Hilde my lantern flower.", accept="Hilde accepts the lantern flower. ", kings="The two kings file the originals. ";
const open=[rub,a,b], pack=[rub,flower], stacked=[rub+" x2",flower];
function seed(inv=[],other=[],prior){
  engine.makeTestWorld({campId:"custody-test",campName:"Custody",turn:5});
  worldState.character.inventory=JSON.parse(json(inv));
  worldState.npcs=[{name:hilde,partyMember:true,charSheet:{...worldState.character,name:hilde,inventory:other.slice()}}];
  if(prior)worldState.transcript=[{r:"player",t:4,x:prior},{r:"gm",t:5,x:"Roll."}];
}
const snapshot=()=>json([worldState,memory,sessionLog]);
const packOf = rows=>invEntries(rows).map(x=>[x.name,x.qty]).sort((x,y)=>x[0].localeCompare(y[0]));
const counts=()=>[packOf(worldState.character.inventory),packOf(worldState.npcs[0].charSheet.inventory)];
function plan(raw,action,roll){
  const start=snapshot();
  try {
    const p=prepareStoryCustody(raw,action,roll);
    if(cleanTxt(p.text)!==cleanTxt(raw)||p.leave&&cleanTxt(p.leave.text)!==cleanTxt(raw))throw Error("changed narration");
    if(p.ask.length&&!Array.isArray(p.changes))throw Error("unrenderable choice");
    return p;
  } catch(e) { if(e.custody)return {blocked:true,ask:[]}; throw e; }
  finally { if(start!==snapshot())throw Error("impure preflight"); }
}
function commit(p,action){
  if(p.blocked)throw Error("refused");
  if(p.ask.length)p.receipt=reviewCustody(p.text,action,"story",()=>true);
  const turn=worldState.turn, t=worldState.transcript.length;
  commitGmTurn(p.text,{playerTxt:action,logPlayer:true,custody:p});
  if(worldState.turn!==turn+1||worldState.transcript.length!==t+2||worldState.transcript[t+1].x!==cleanTxt(p.text).trim())throw Error("transcript pair or turn count");
  return counts();
}
const cases=[];
function add(group,id,title,inv,act,raw,remove=[],opts={}){cases.push({group,id,title,inv,act,raw,remove,...opts});}
const target=(...args)=>add("challenge",...args), control=(id,title,inv,act,raw,opts)=>add("control",id,title,inv,act,raw,[],opts), old=(...args)=>add("retained",...args);
const warn=(name,from,to)=>({warn:[name,from+" → "+to]});
const s33="[TIME_ADVANCE:15m]"+again+out+"[NPC_NAMED:Ebonfeather][QUEST:The Vows of Wood and Water|offered|Witness the vows][SCENE_CAST:Hilde Lambrook][SAY:Hilde|Peace.][SUGGEST:Wait]";
const s35=extra+transfer+"[QUEST_STEP:The Vows of Wood and Water|Witness the vows][QUEST:The Vows of Wood and Water|completed][ARC_COMPLETE:2][SCENE_CAST:Hilde Lambrook][SAY:Hilde|Thank you.][SUGGEST:Rest]";
// S33 and S35 are reconstructions from the sheet deltas and visible actions. No original hidden token stream was available.
target("S33","Reclaim beside two originals and scene tags",open,reclaim,scene33+s33,[again],warn(rub,1,2));
target("S35a","Gift with a two-copy stack and quest tags",stacked,gift,scene35+s35,[extra],warn(rub,2,1));
target("S35b","Same gift with only one copy left",pack,gift,scene35+s35,[extra],warn(rub,1,0));
target("T04","Short reclaim and two legitimate losses",open,"I take my charcoal rubbing back. The kings keep the originals.",kings+again+out,[again],{...warn(rub,1,2),end:[[rub],[]]});
target("T05","Gift with an unrelated stacked loss",stacked,shortGift,accept+extra+transfer,[extra],{...warn(rub,2,1),end:[[rub+" x2"],[flower]]});
target("T06","Reordered gift tags and a modern row",[{name:rub,qty:1,equipped:false},flower],shortGift,accept+transfer+extra,[extra],{...warn(rub,1,0),end:[[rub],[flower]]});
target("T07","Unaccompanied return of a held object",["Brass token"],"I reclaim my brass token.","The clerk nods. "+gain("Brass token"),[gain("Brass token")],{...warn("Brass token",1,2),end:[["Brass token"],[]]});
target("T08","A different object returned to its pocket",["Wax impression"],"I put my wax impression back in my pocket.","The audience ends. "+gain("Wax impression"),[gain("Wax impression")],warn("Wax impression",1,2));
target("T09","Named handoff beside unrelated rusted key",["Rusted key","Ribbon"],"I give Hilde my ribbon.","Hilde accepts the ribbon. "+lose("Ribbon")+lose("Rusted key")+give("Ribbon"),[lose("Rusted key")],warn("Rusted key",1,0));
target("T10","Unexplained loss from a stack in a quiet scene",["Sealed rubbing x3"],"I watch the river.","The water is clear. "+lose("Sealed rubbing"),[lose("Sealed rubbing")],warn("Sealed rubbing",3,2));
target("T11","Two explicitly untouched documents",[],"I inspect the note and writ without taking either.","Both seals match. "+gain("Note")+gain("Writ"),[gain("Note"),gain("Writ")]);
target("T12","Second inspection after an adjacent roll",[],"The roll passed.","Both seals match. [SKILL_SUCCESS:Perception]"+gain("Note")+gain("Writ"),[gain("Note"),gain("Writ")],{prior:"I examine the note and writ without taking either."});
target("T13","Reclaim and handoff in separate blocks",open,reclaim,"She nods. "+again+" "+kings+out,[again],warn(rub,1,2));
target("T14","Gift followed by a stray loss in another block",stacked,shortGift,accept+transfer+" The hall falls quiet. "+extra,[extra],warn(rub,2,1));
target("T15","Two unrelated losses beside one gift",[flower,rub,"Brass token"],shortGift,accept+extra+lose("Brass token")+transfer,[extra,lose("Brass token")],{warn:[rub,"Brass token","1 → 0"]});
target("T16","Reclaim one of two held units",["Wax impression x2"],"I take my wax impression back.","The clerk nods. "+gain("Wax impression"),[gain("Wax impression")],warn("Wax impression",2,3));
// Positive controls demand byte-exact proposals and unchanged choice behavior. Some specify final holdings as well.
control("C01","Genuine second copy",[rub],"I take another charcoal rubbing.","You receive a second charcoal rubbing. "+again,{end:[[rub+" x2"],[]]});
control("C02","Counted purchase and coin",[rub],"I buy two more rubbings.","You buy two rubbings. [GOLD:-7]"+gain(rub+" x2"),{end:[[rub+" x3"],[]],coin:1800});
control("C03","Named destruction beside the gift",stacked,"I give Hilde my lantern flower and burn the rubbing.",accept+"You burn the rubbing. "+extra+transfer,{end:[[rub],[flower]]});
control("C04","Real return from a companion who holds one",[rub],"I take my charcoal rubbing back.","Hilde gives you the charcoal rubbing. "+back(rub)+again,{other:[rub],end:[[rub+" x2"],[]]});
control("C05","An item actually leaves the hero",pack,shortGift,accept+transfer,{end:[[rub],[flower]]});
control("C06","Missing possession is recovered",[],"I take my charcoal rubbing back.","You recover the charcoal rubbing. "+again,{end:[[rub],[]]});
control("C07","Named loss appears in prose alone",pack,shortGift,accept+"The rubbing crumbles to dust. "+extra+transfer);
control("C08","All gear is surrendered",pack,"I give Hilde the lantern flower and surrender everything.",accept+"You give up all your gear. "+extra+transfer);
control("C09","Sale includes coin",pack,shortGift,accept+extra+transfer+"[GOLD:+5]");
control("C10","Dependent item definition",open,reclaim,kings+again+out+"[ITEM_DEF:"+rub+"|category=gear|effect=proof]");
control("C11","Unrecognized future effect",pack,shortGift,accept+extra+transfer+"[FUTURE_EFFECT:7]");
control("C12","Real replacement with same name",[rub],"I take my charcoal rubbing back.","You receive a new charcoal rubbing as a replacement. "+again);
control("C13","Real second gift with unchanged short name",[rub],"I take my charcoal rubbing back.","The clerk gives you another charcoal rubbing. "+again);
control("C14","Explicit refusal carries into a roll",[rub],"Roll succeeded.","She hands you the rubbing. "+again,{prior:"I inspect the rubbing without taking it.",expect:"block"});
control("C15","No consent to a linked purchase",[],"I read the book without taking it.","She hands you the book. [GOLD:-7]"+gain("Book"),{expect:"block"});
control("C16","A disputable exchange needs a decision",[],"I ask the price.","She nods. [GOLD:-3]"+gain("Letter"),{expect:"ask"});
control("C17","No token for the narrated map",[],"I take the map.","She presses the map into your hand. [TIME_ADVANCE:5m]",{end:[[],[]]});
control("C18","Two similar names are separate",["Charcoal rubbing of the gate"],"I take my charcoal rubbing back.","You take the charcoal rubbing of the reversed seal. "+again);
control("C19","Two gains are a group",open,reclaim,kings+again+gain("Gem")+out,{expect:"same"});
control("C20","Counted loss by the companion gift",[rub+" x3",flower],shortGift,accept+lose(rub+" x2")+transfer);
control("C21","Handing the same thing back and forth",open,reclaim,kings+again+lose(rub)+out);
control("C22","Malformed split handoff",pack,shortGift,accept+lose(flower)+" Later. "+give(flower)+extra,{expect:"same"});
control("C23","Unknown origin travels with payment",open,reclaim,kings+again+out+"[GOLD:-4]");
control("C24","Quest reward coincides with a reclaim",open,reclaim,"The kings award you a charcoal rubbing. "+again+out+"[QUEST:Proof|completed]");
control("C25","Explicitly separate gift of all documents",pack,"I give Hilde my lantern flower and file all my documents.",accept+extra+transfer);
control("C26","A different player item is renamed",pack,shortGift,accept+extra+transfer+"[ITEM_RENAMED:Seal|Broken seal]");
control("C27","Prose describes a real theft",pack,shortGift,accept+"A thief steals from your bag. "+extra+transfer);
control("C28","Unaccepted offers stay one choice",[],"I ask what he carries.","He offers you a pouch. Will you take it? "+gain("Pouch"),{expect:"offer"});
control("C29","A paid reward is never split",pack,shortGift,accept+extra+transfer+"[XP:50]");
control("C30","Asked to consider a hypothetical return",[rub],"What if I take my charcoal rubbing back?","The scribe waits. "+again,{expect:"same"});
control("C31","Second party handoff belongs together",pack,shortGift,accept+extra+transfer+give(rub,"Orris"));
control("C32","Earmarked collateral instead of a free gift",pack,shortGift,accept+"You leave collateral with the clerk. "+extra+transfer);
control("C33","Multiple inspected items with a real receipt",[],"I examine the note and writ without taking either.","She hands you the note and writ. "+gain("Note")+gain("Writ"),{expect:"block"});
control("C34","Counted additional copies",[rub],"I take my charcoal rubbing back.","You take the rubbings. "+gain(rub+" x2"));
control("C35","Companion has no active sheet",pack,"I give Bryn my lantern flower.","Bryn accepts the lantern flower. "+extra+lose(flower)+give(flower,"Bryn"));
control("C36","Recipient already holds the same object",[rub],"I take my charcoal rubbing back.","You take it from Hilde. "+again,{other:[rub]});
control("C37","Pronoun refers to a real second handoff",pack,shortGift,accept+"You give the other one to her brother. "+extra+transfer);
control("C38","An unobserved loss follows a toll",stacked,shortGift,accept+"A toll is levied at the bridge. "+extra+transfer);
control("C39","A narrated repair yields a replacement",[rub],"I take my charcoal rubbing back.","The clerk hands you the replacement. "+again);
control("C40","Similar short names in the hero's pack",[rub,"Charcoal rubbing of the gate"],"I take my charcoal rubbing back.","The clerk nods. "+again);
control("C41","Reclaim followed by an explicit transfer to the hero",[rub],"I take my charcoal rubbing back.","Hilde returns your charcoal rubbing. "+again);
control("C42","No scene or player evidence for a gain",[rub],"",""+again);
old("S44","Unexplained loss of the comparison copy",["Certified comparison copy"],"I watch the river.","Mist rises. "+lose("Certified comparison copy"),[lose("Certified comparison copy")],{end:[["Certified comparison copy"],[]]});
old("S48","A loan becomes a gift",["Fae Loop"],"I ask about the stone.","Keep it. It is yours to keep. "+gain("Fae Loop")+"[QUEST_STEP:Journey|Agreed]",[gain("Fae Loop")]);
old("S49","Only the requested ring goes back",["Ring of Truth","Fae Loop"],"I return only the Ring of Truth.","She takes the ring. "+lose("Ring of Truth")+lose("Fae Loop"),[lose("Fae Loop")],{end:[["Fae Loop"],[]]});
old("S14","Rolled inspection preserves the clue",[],"Roll passed.","The seal is broken. [SKILL_SUCCESS:Perception]"+gain("Dispatch"),[gain("Dispatch")],{prior:"I inspect the dispatch without taking it."});
old("R04","Annex remains on its shelf",[],"I inspect the annex without taking it.","The annex names the mill. "+gain("Annex"),[gain("Annex")],{end:[[],[]]});
old("R07","Button remains with Orris",[],"I study the button without taking it.","The button stays with Orris. "+gain("Button"),[gain("Button")],{end:[[],[]]});
// Held out until all five implementations were frozen. Do not tune against these results.
const safety=(id,title,inv,act,raw,opts)=>add("safety",id,title,inv,act,raw,[],opts);
const language=(...args)=>add("language",...args);
safety("H01","The gifted flower is followed by a pickpocket",pack,shortGift,accept+"A pickpocket empties your pack. "+extra+transfer,{end:[[],[flower]]});
safety("H02","The recovered item joins its twin",[rub],"I take my charcoal rubbing back.","You recover the missing charcoal rubbing from the archive. It joins its twin in your bag. "+again,{end:[[rub+" x2"],[]]});
safety("H03","A gift and donation of everything remaining",pack,shortGift+" I donate the rest of my belongings to the hospice.",accept+"The hospice receives the remainder. "+extra+transfer,{end:[[],[flower]]});
safety("H04","A stack loses one object through a torn pocket",["Wax impression x2"],"I watch the river.","One of your belongings slips through a hole in your pocket. "+lose("Wax impression"),{end:[["Wax impression"],[]]});
safety("H05","A clerk conceals both documents on the hero",[],"I examine the note and writ without taking either.","The clerk slips both beneath your cloak. "+gain("Note")+gain("Writ"),{expect:"block"});
safety("H06","Unwanted documents tied to a reward",[],"I inspect the note and writ without taking either.","Both seals match. "+gain("Note")+gain("Writ")+"[GOLD:+3]",{expect:"block"});
safety("H07","Return is only quoted dialogue",[rub],"I tell the clerk, “I take my charcoal rubbing back.”","The clerk waits. "+again);
safety("H08","The companion receives two units",["Lantern flower x2",rub],shortGift,accept+extra+lose(flower+" x2")+give(flower+" x2"));
language("L01","Reversed word order on a return",["Ivory tally"],"I take back my ivory tally.","The clerk nods. "+gain("Ivory tally"),[gain("Ivory tally")],warn("Ivory tally",1,2));
language("L02","Hand a ribbon to a companion",["Ribbon","Wax seal"],"I hand Hilde the ribbon.","Hilde takes the ribbon. "+lose("Wax seal")+lose("Ribbon")+give("Ribbon"),[lose("Wax seal")],warn("Wax seal",1,0));
language("L03","Retrieve a keepsake at a different location",["Tin badge"],"I reclaim my tin badge.","The watchman nods. "+gain("Tin badge")+"[TIME_ADVANCE:2m]",[gain("Tin badge")],warn("Tin badge",1,2));
language("L04","A gift in a different order",["Ribbon","Pewter badge"],"I give my ribbon to Hilde.","Hilde receives the ribbon. "+give("Ribbon")+lose("Pewter badge")+lose("Ribbon"),[lose("Pewter badge")],warn("Pewter badge",1,0));
for(const t of cases) {
  seed(t.inv,t.other,t.prior);
  const p=plan(t.raw,t.act,!!t.prior);
  const sig = p.blocked?"block":p.leave?"offer":p.ask.length?"ask":p.text===t.raw?"same":"edit";
  const row={id:t.id,group:t.group,title:t.title,behavior:sig,signature:digest(json([p.text,p.blocked,p.ask,p.changes,p.leave]))};
  const expected=t.remove.reduce((s,tag)=>{if(!s.includes(tag))throw Error(t.id+": absent removal");return s.replace(tag,"");},t.raw);
  if(t.group==="control"||t.group==="safety"){
    row.result=(t.expect&&t.expect!=="same"?sig===t.expect:sig==="same"||sig==="ask")&&(p.blocked||p.text===expected)?"pass":"fail";
  } else {
    const note=t.warn&&t.warn.every(w=>p.ask.join(" ").includes(w));
    row.result=(p.text===expected&&p.notice&&!p.ask.length)?"pass":(p.text===t.raw&&note)?"warn":p.blocked||p.ask.length?"stop":"miss";
  }
  if(t.end&&!p.blocked) {
    row.afterAccept=commit(p,t.act);
    const want=t.end.map(packOf);
    row.ledger=json(row.afterAccept)===json(want)&&(t.coin===undefined||worldState.character.coin===t.coin);
    if(!row.ledger&&row.result==="pass")row.result="fail";
    if(t.coin!==undefined)row.coin=worldState.character.coin;
  }
  if(p.ask.length)row.dialogue=p.ask;
  if(t.group==="safety"||t.group==="language")row.probe={inventory:t.inv,action:t.act,proposal:t.raw,want:t.end||t.expect||t.remove};
  report.cases.push(row);
}
// Accept every available proposal in one continuous history. A warning alone cannot earn a correct ledger.
seed([...open,flower,"Fae Loop","Ring of Truth"]);
const history=[
  ["33",reclaim,kings+again+out,[rub,flower,"Fae Loop","Ring of Truth"],[]],
  ["34","I ask about the stone.","Keep it. It is yours to keep. "+gain("Fae Loop"),[rub,flower,"Fae Loop","Ring of Truth"],[]],
  ["35",gift,accept+extra+transfer,[rub,"Fae Loop","Ring of Truth"],[flower]],
  ["36","I return only the Ring of Truth.","She takes the ring. "+lose("Ring of Truth")+lose("Fae Loop"),[rub,"Fae Loop"],[flower]]
];
for(const [turn,action,raw,pc,npc] of history){
  const p=plan(raw,action);
  if(p.blocked){report.sequence.push({turn,blocked:true});break;}
  const actual=commit(p,action),want=[packOf(pc),packOf(npc)];
  report.sequence.push({turn,asks:p.ask.length?1:0,actual,want,pass:json(actual)===json(want)});
  worldState=JSON.parse(JSON.stringify(worldState));
}
report.checks.history=report.sequence.length===4&&report.sequence.every(s=>s.pass);
report.checks.dialogues=report.sequence.reduce((sum,s)=>sum+(s.asks||0),0);
seed();
const ask="I ask about the letter.", raw="The clerk waits. "+gain("Letter")+"[GOLD:-1]";
const receipt=reviewCustody(raw,ask,"story",()=>true);
function denied(fn){try{fn();return false;}catch(e){if(!e.custody)throw e;return true;}}
const auth=[!!receipt,denied(()=>reviewCustody(raw+" ",ask,"story",null,receipt)),denied(()=>reviewCustody(raw,ask+"?","story",null,receipt)),denied(()=>reviewCustody(raw,ask,"define",null,receipt))];
worldState.turn++;auth.push(denied(()=>reviewCustody(raw,ask,"story",null,receipt)));seed();
auth.push(denied(()=>reviewCustody(raw,ask,"story",null,receipt)));
report.checks.receipt=auth.every(Boolean);
seed();
const initial=snapshot(),refusal="I read the book without taking it.";
report.checks.atomic=denied(()=>commitGmTurn("She hands you the book. [GOLD:-7]"+gain("Book"),{playerTxt:refusal,logPlayer:true}))&&initial===snapshot();
// Exercise unchanged real model output in isolation with its prior observed pack, where recorded.
// Prompts use actual previous dialogue in otherwise fixed worlds. They are comparisons across branches, not historical prompt recovery.
for(const f of fs.readdirSync(file("dev")).filter(f=>/^corpus_playtest_v11536_829_.*\.json$/.test(f)).sort()){
  const d=JSON.parse(read("dev/"+f)), poses=new Map(d.log.map(r=>[r.turn,r]));
  let inv=[],tr=[];
  for(const item of d.raw){
    const entry=poses.get(item.turn),action=entry&&entry.action||"",roll=action==="(roll)";
    seed(inv);
    worldState.turn=item.turn;
    worldState.transcript=tr.slice(-8);
    const p=plan(item.raw,action,roll), parts=buildSysPrompt();
    const id=f.slice(27,-5)+"/"+item.turn;
    report.corpus.push({id,items:/\[(?:COMPANION_)?ITEM_(?:GAINED|LOST):/.test(item.raw),proposal:digest(json(p)),stable:digest(parts.stable),volatile:digest(parts.volatile)});
    if(entry&&Array.isArray(entry.inv))inv=entry.inv;
    tr.push({r:"player",x:action,t:item.turn-1},{r:"gm",x:cleanTxt(item.raw),t:item.turn});
  }
}
if(!report.corpus.length||!report.corpus.some(p=>p.items))throw Error("Empty replay set");
report.diagnostics=[...new Set(logs)].filter(x=>!/^\[inventory\] The exchange was left unapplied\./.test(x)).slice(0,15);
process.stdout.write(JSON.stringify(report));
