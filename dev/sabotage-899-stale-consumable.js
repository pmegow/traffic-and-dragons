// sabotage-899-stale-consumable.js — prove the #899 guards are not decorative.
// #899 (field, the Sonnet 5.6 playtest 2026-12-22, turn 128): a consumable check queued during combat outlived its item.
// When combat ended the note asked the GM to remove a flask nobody held; the reply that obeyed was refused whole by the
// item registry, the rollback restored the queue, and no action could advance the turn. The note now asks only while
// the owner still holds the item, and the sweep after a turn drops a queued check whose item has left the sheet.
// Each mutation removes one load-bearing clause; the named test must turn red, and sabotage.js restores byte-identical
// source after every case.
var sabotage=require("./sabotage.js"),rc=0;
var ENGINE=["node",["dev/run-tests.js","#899"]];

rc|=sabotage.prove({file:"api.js",command:ENGINE,cases:[
  {label:"the queued check is asked whether or not its item is still held (the field loop)",
   mustFail:"#899 the field case",
   find:'if(!consumableStillHeld(c)){console.warn("[consumable] check dropped: "',
   replace:'if(false){console.warn("[consumable] check dropped: "'},
  {label:"the first gone item ends the turn's check: a held item behind it is not asked about",
   mustFail:"#899 a gone item ahead of a held one",
   find:'while(q&&q.length&&!c){c=q.shift();',
   replace:'if(q&&q.length&&!c){c=q.shift();'},
  {label:"a check already asked once is asked again after its item is gone",
   mustFail:"#899 a check already asked once",
   find:'if(x&&consumableStillHeld(x))return true;',
   replace:'if(x)return true;'},
  {label:"a dead party member's pack still counts as holding the item",
   mustFail:"#899 the owner is no longer a living party member",
   find:'party=livingPartyCompanions();for(i=0;i<party.length;i++)if(party[i].name===c.who){inv=party[i].charSheet.inventory;break;}',
   replace:'inv=(findCompanionChar(c.who)||{}).inventory;'}
]});

rc|=sabotage.prove({file:"game.js",command:ENGINE,cases:[
  {label:"the sweep after a turn keeps a queued check whose item has left the sheet",
   mustFail:"#899 the sweep after a turn",
   find:'  if(worldState.consumableChecks){worldState.consumableChecks=worldState.consumableChecks.filter(function(x){return x&&liveKeys[x.key];});if(!worldState.consumableChecks.length)delete worldState.consumableChecks;}',
   replace:''}
]});

process.exit(rc);
