// dev/sabotage-915-gift-action-buttons.js — proves the #915 guards guard (owner 2027-01-02):
//   standalone offered gifts defer to Player-Eyes-Only action buttons + one-shot GM note;
//   coupled trades / #905 losses / duplicate copies keep the unclipped, clearly-labeled card;
//   phantom & disclosure-risk gains never enter offers; suggestionFallback checks waresOfferedHere.
//   node dev/sabotage-915-gift-action-buttons.js
'use strict';
const sabotage = require('./sabotage.js');
const CMD = ['node', ['dev/tests-915-gift-action-buttons.js']];
let rc = 0;

rc |= sabotage.prove({
  file: 'inventory.js',
  command: CMD,
  cases: [
    {
      label: 'skip custodyDeferOffers so standalone gifts pop the exchange card again',
      find: 'var deferred=custodyDeferOffers(text,check);',
      replace: 'var deferred=null;',
      mustFail: 'Turn 60 Fae Loop'
    },
    {
      label: 'defer coupled GOLD/ITEM_LOST/QUEST-completed trades instead of keeping the card',
      find: 'if(/\\[(?:GOLD:|(?:COMPANION_)?ITEM_LOST:|ITEM_RENAMED:|LOCATION_ITEM:|ITEM_OP:|EQUIPPED:|WORN:|CANON_TXN_|QUEST:[^|\\]]+\\|\\s*(?:completed?|done|finished)\\b|XP:)/i.test(text))return null;',
      replace: 'if(false)return null;',
      mustFail: 'coupled trades'
    },
    {
      label: 'let phantom unmentioned item tags enter offers',
      find: 'if(!base||!_custodyItemMentioned(base,prose))continue;',
      replace: 'if(!base)continue;',
      mustFail: 'phantom unmentioned gain'
    },
    {
      label: 'let disclosure-risk item tags enter offers',
      find: 'if(typeof disclosureRisk==="function"&&disclosureRisk("[SUGGEST:"+base+"]"))continue;',
      replace: 'if(false)continue;',
      mustFail: 'phantom unmentioned gain'
    },
    {
      label: 'leave paired ITEM_DEF behind after stripping deferred gift',
      find: 'return strippedKeys[itemPairKey(name)]?"":tag;',
      replace: 'return tag;',
      mustFail: 'Turn 60 Fae Loop'
    }
  ]
});

rc |= sabotage.prove({
  file: 'suggestions.js',
  command: CMD,
  cases: [
    {
      label: 'bleed stale pendingItemOffers from earlier turns into suggestions',
      find: 'if(ws.pendingItemOffers&&ws.pendingItemOffers.turn===ws.turn&&ws.pendingItemOffers.items instanceof Array&&ws.pendingItemOffers.items.length){',
      replace: 'if(ws.pendingItemOffers&&ws.pendingItemOffers.items instanceof Array&&ws.pendingItemOffers.items.length){',
      mustFail: 'Turn 60 commit'
    },
    {
      label: 'omit OFFERED ITEM(S) IN THIS SCENE guidance from Player-Eyes-Only prompt',
      find: 'sections.push("OFFERED ITEM(S) IN THIS SCENE (not yet in inventory): "',
      replace: 'if(false)sections.push("OFFERED ITEM(S) IN THIS SCENE (not yet in inventory): "',
      mustFail: 'Turn 60 commit'
    }
  ]
});

rc |= sabotage.prove({
  file: 'api.js',
  command: CMD,
  cases: [
    {
      label: 'fail to consume pendingItemOffers one-shot latch after firing note',
      find: 'var p=worldState.pendingItemOffers;\n  delete worldState.pendingItemOffers;',
      replace: 'var p=worldState.pendingItemOffers;',
      mustFail: 'Turn 60 commit'
    },
    {
      label: 'drop pendingItemOffers from NOTE_LATCH_FIELDS so failed turns lose it',
      find: ',"pendingItemOffers"/* #915 */',
      replace: '',
      mustFail: 'Turn 60 commit'
    },
    {
      label: 'drop buildPendingItemOfferNote from NOTE_BUILDERS',
      find: 'NOTE_BUILDERS.splice(NOTE_BUILDERS.indexOf(buildItemNotHeldNudge),0,buildPendingItemOfferNote);',
      replace: '',
      mustFail: 'Turn 60 commit'
    }
  ]
});

rc |= sabotage.prove({
  file: 'game.js',
  command: CMD,
  cases: [
    {
      label: 're-introduce 240px scroll clip on custody-preview',
      find: 'preview.style.cssText="white-space:pre-wrap;margin:8px 0;padding:8px 10px;background:var(--bg1);border-left:2px solid var(--brd);font-size:13px;line-height:1.55;color:var(--t0)";',
      replace: 'preview.style.cssText="white-space:pre-wrap;margin:8px 0;padding:8px 10px;background:var(--bg1);border-left:2px solid var(--brd);max-height:240px;overflow-y:auto;font-size:13px;line-height:1.55;color:var(--t0)";',
      mustFail: 'coupled trades'
    },
    {
      label: 'revert Receive formatting back to cryptic "You — X"',
      find: 'return (gm[1]==="You"?"Receive":gm[1]+" receives")+" \\u00b7 "+gm[2];',
      replace: 'return line;',
      mustFail: 'coupled trades'
    },
    {
      label: 'revert suggestionFallback shopping check back to settlement-wide nodeWaresLive',
      find: 'if(!worldState.combat&&c&&memory&&memory.map&&worldState.world&&worldState.world.location&&typeof waresOfferedHere==="function"){var _wk=worldState.world.location;if(typeof locResolve==="function")_wk=locResolve(_wk);var _wn=memory.map.nodes[_wk];if(_wn&&waresOfferedHere(_wn,man.local||[]).length)cands.push("Look over what\'s for sale here.");}',
      replace: 'if(c&&memory&&memory.map&&worldState.world&&worldState.world.location&&typeof nodeWaresLive==="function"){var _wk=worldState.world.location;if(typeof locResolve==="function")_wk=locResolve(_wk);var _wn=memory.map.nodes[_wk];if(_wn&&nodeWaresLive(_wn).length)cands.push("Look over what\'s for sale here.");}',
      mustFail: 'suggestionFallback only offers'
    },
    {
      label: 'drop pendingItemOffers stamp in commitGmTurn',
      find: 'worldState.pendingItemOffers={turn:worldState.turn,items:o.custody.offers.slice()};',
      replace: '',
      mustFail: 'Turn 60 commit'
    },
    {
      label: 'drop Accept-the-offer fallback candidate in suggestionFallback',
      find: 'cands.push("Accept the "+_poNm+".");',
      replace: '',
      mustFail: 'Turn 60 commit'
    }
  ]
});

process.exitCode = rc;
