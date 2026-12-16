const sabotage = require("./sabotage.js");
const CMD = ["node", ["dev/run-tests.js", "#870"]];
let rc = 0;

rc |= sabotage.prove({
  file: "identity.js",
  command: CMD,
  cases: [
    {
      label: "same-turn joiner relationship write no longer queues while sheet is pending",
      find: "if(who&&_deferPendingRels){var _pNpc=_pendingSheetOwner(who);if(_pNpc)return _queuePendingSheetRel(_pNpc,who,entity,\"write\",axis,value,R);}",
      replace: "if(false){var _pNpc=_pendingSheetOwner(who);if(_pNpc)return _queuePendingSheetRel(_pNpc,who,entity,\"write\",axis,value,R);}",
      mustFail: "#870 S24 Rafe joining"
    },
    {
      label: "non-joining sheetless NPCs are queued instead of refused",
      find: "ns[i].partyMember&&ns[i].sheetPending&&!ns[i].charSheet",
      replace: "!ns[i].charSheet",
      mustFail: "#870 S24 Rafe joining"
    },
    {
      label: "queued relationships never flush onto the attached sheet",
      find: "var list=npc.pendingRels.slice();delete npc.pendingRels;",
      replace: "return 0;",
      mustFail: "#870 S24 Rafe joining"
    }
  ]
});

rc |= sabotage.prove({
  file: "npc-names.js",
  command: CMD,
  cases: [
    {
      label: "quoted speech in the current reply no longer unmasks names on the changes line",
      find: "if(_nameMaskSpoken&&nameHit(_nameMaskSpoken,n.name))return;",
      replace: "if(false)return;",
      mustFail: "#870 R47 workers introduced by name"
    },
    {
      label: "npcShownName ignores same-turn spoken names, causing Present: to diverge from NPC:",
      find: "if(_nameMaskSpoken&&nameHit(_nameMaskSpoken,n.name))return String(name||\"\");",
      replace: "if(false)return String(name||\"\");",
      mustFail: "#870 S15/S26/S2 Present:"
    },
    {
      label: "article deduplication in nameMaskText is disabled (doubled 'the the stranger')",
      find: "if(/^(?:the|a|an)\\s+/i.test(outLbl)&&/\\b(?:the|a|an|my|your|their|our|its)\\s+(?:(?:poor|old|young|big|wounded|dying|dead)\\s+)?$/i.test(before))outLbl=outLbl.replace(/^(?:the|a|an)\\s+/i,\"\");",
      replace: "if(false)outLbl=outLbl;",
      mustFail: "#870 S13/S33 article deduplication"
    }
  ]
});

rc |= sabotage.prove({
  file: "helpers.js",
  command: CMD,
  cases: [
    {
      label: "stale living NPC status stays visible in World State past MOOD_AUDIT_TURNS",
      find: "if(curTurn-n.statusTurn>=limit)return \"\";",
      replace: "if(false)return \"\";",
      mustFail: "#870 S50 stale captive status"
    },
    {
      label: "dead NPC status is hidden as stale",
      find: "if(n.dead||(typeof npcDeadStatus===\"function\"&&npcDeadStatus(n.status)))return n.status;",
      replace: "if(false)return n.status;",
      mustFail: "#870 S50 stale captive status"
    },
    {
      label: "unique masked Present: label loses its clickable data-npc link",
      find: "if(_mh.length===1)linkKey=_mh[0];",
      replace: "if(false)linkKey=_mh[0];",
      mustFail: "#870 S15/S26/S2 Present:"
    },
    {
      label: "ambiguous duplicate seenAs guesses the first NPC instead of staying unlinked",
      find: "if(_mh.length===1)linkKey=_mh[0];",
      replace: "if(_mh.length>=1)linkKey=_mh[0];",
      mustFail: "#870 S15/S26/S2 Present:"
    }
  ]
});

rc |= sabotage.prove({
  file: "api.js",
  command: CMD,
  cases: [
    {
      label: "read-only findCompanionNpc lookups warn unconditionally on pending-sheet companions",
      find: "if(_companionWriteWarn){for(i=0;i<worldState.npcs.length;i++){var np2=worldState.npcs[i];if(np2.partyMember&&!np2.charSheet){var nn2=np2.name.toLowerCase();if(nn2===raw||nn2===canon){warnSheetlessCompanion(np2.name);break;}}}}",
      replace: "if(true){for(i=0;i<worldState.npcs.length;i++){var np2=worldState.npcs[i];if(np2.partyMember&&!np2.charSheet){var nn2=np2.name.toLowerCase();if(nn2===raw||nn2===canon){warnSheetlessCompanion(np2.name);break;}}}}",
      mustFail: "#870 S16 read-only pending-sheet lookups"
    },
    {
      label: "applyMuts stops wrapping applyMutsTable in withTurnSpokenNames",
      find: "R=(typeof withTurnSpokenNames===\"function\")?withTurnSpokenNames(text,_runTable):_runTable();",
      replace: "R=_runTable();",
      mustFail: "#870 S15/S26/S2 Present:"
    }
  ]
});

rc |= sabotage.prove({
  file: "tag_table.js",
  command: CMD,
  cases: [
    {
      label: "COMPANION_* tag dispatch fails to enable sheetless write warnings",
      find: "_companionWriteWarn=/^COMPANION_/.test(TAG_TABLE[i].t);",
      replace: "_companionWriteWarn=false;",
      mustFail: "#870 S16 read-only pending-sheet lookups"
    },
    {
      label: "non-COMPANION tag dispatch enables sheetless companion write warnings",
      find: "_companionWriteWarn=/^COMPANION_/.test(TAG_TABLE[i].t);",
      replace: "_companionWriteWarn=true;",
      mustFail: "#870 S16 read-only pending-sheet lookups"
    }
  ]
});

rc |= sabotage.prove({
  file: "game.js",
  command: CMD,
  cases: [
    {
      label: "chooseStoryTransfer drops withTurnSpokenNames preview masking scope",
      find: "withTurnSpokenNames(prevTxt,function(){",
      replace: "(function(){",
      mustFail: "#870 S13/S33 article deduplication"
    }
  ]
});

rc |= sabotage.prove({
  file: "ui-sheets.js",
  command: CMD,
  cases: [
    {
      label: "showNpcSheet prints raw canonical name for unnamed NPCs",
      find: "var _dispNpc=(typeof npcShownName===\"function\")?npcShownName(name):name;",
      replace: "var _dispNpc=name;",
      mustFail: "#870 S13/S33 article deduplication"
    }
  ]
});

process.exit(rc);
