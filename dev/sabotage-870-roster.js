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
    }
  ]
});

process.exit(rc);
