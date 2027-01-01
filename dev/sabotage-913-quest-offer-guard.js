// dev/sabotage-913-quest-offer-guard.js — proves every #913 upstream [QUEST:|offered] guard is real:
// pending act/arc title holds in prepareStoryProgress + reviewProgress backstop, paired QUEST_STEP
// stripping, unintroduced-NPC offer holds (without echoing private names), and tightened prompt
// rules in buildArcStagingNudge and buildQuestBlock.
//   node dev/sabotage-913-quest-offer-guard.js
var sabotage = require("./sabotage.js");
var CMD = ["node", ["dev/tests-913-quest-offer-guard.js"]];
var code = 0;
function prove(file, cases) { if (!code) code = sabotage.prove({ file: file, command: CMD, cases: cases }); }

prove("story-progress.js", [
  { label: "prepareStoryProgress stops holding pending act/arc quest openings",
    find: "if(pendingTitles[_questPendingKey(qTitle)]){held.push(\"quest opening names a pending act or arc\");heldQuestTitles[id]=true;hasHeldQuest=true;return \"\";}",
    replace: "",
    mustFail: "holds [QUEST:] opening a pending later-act arc title" },
  { label: "reviewProgress backstop stops refusing pending act/arc quest openings",
    find: "if(/^(?:offered|active|accepted)$/.test(status)&&pendingTitles[_questPendingKey(m[1])])progressRefuse(\"quest opening names a pending act or arc\");",
    replace: "",
    mustFail: "holds [QUEST:] opening a pending later-act arc title" },
  { label: "paired QUEST_STEP tags for held quests survive",
    find: "if(hasHeldQuest){\n    next=next.replace(/\\[QUEST_STEP:([^|\\]]+)\\|[^\\]]*\\]/g,function(tag,qTitle){return heldQuestTitles[key(qTitle)]?\"\":tag;});\n  }",
    replace: "",
    mustFail: "holds [QUEST:] opening a pending later-act arc title" },
  { label: "pending-title key stops stripping Roman-numeral Act prefixes",
    find: "return skeletonTitleKey(t).replace(/^(?:act|arc)\\s+(?:i|ii|iii|iv|v|vi|vii|viii|ix|x|one|two|three|four|five)\\s*[:.\\-\\u2013\\u2014]\\s*/i,\"\").trim();",
    replace: "return skeletonTitleKey(t);",
    mustFail: "holds pending same-act arc titles and pending act titles" },
  { label: "prepareStoryProgress stops holding [QUEST:|offered] naming unintroduced NPCs",
    find: "if(st===\"offered\"&&_unintroducedOfferNpc(qTitle,qDesc,ctx.prose)){held.push(\"offered quest names an unintroduced character\");heldQuestTitles[id]=true;hasHeldQuest=true;return \"\";}",
    replace: "",
    mustFail: "holds [QUEST:|offered] naming a zero-presence unintroduced NPC" },
  { label: "unintroduced NPC guard echoes the leaky title in held diagnostics",
    find: "held.push(\"offered quest names an unintroduced character\");",
    replace: "held.push(\"offered quest '\"+qTitle+\"' names an unintroduced character\");",
    mustFail: "holds [QUEST:|offered] naming a zero-presence unintroduced NPC" },
  { label: "single-word NPC matcher drops case sensitivity (common noun 'willow' false-positives)",
    find: "return new RegExp(\"\\\\b\"+esc+\"\\\\b\");",
    replace: "return new RegExp(\"\\\\b\"+esc+\"\\\\b\",\"i\");",
    mustFail: "allows legitimate [QUEST:|offered]" },
  { label: "unintroduced NPC guard forgets to allow NPCs introduced in this turn's prose",
    find: "if(re.test(pTxt))continue;",
    replace: "",
    mustFail: "allows legitimate [QUEST:|offered]" }
]);

prove("api.js", [
  { label: "buildArcStagingNudge drops the in-scene-prose and no-blueprint-title rules",
    find: "When — and ONLY when — an NPC, discovery, or event actually puts a concrete offer or goal before the player in THIS scene's prose, register it with [QUEST:<plain spoiler-free player-facing title>|offered|<desc>]. NEVER file [QUEST:|offered] preemptively as bookkeeping before the hook is narrated, and NEVER copy a blueprint act or arc title as the quest title.",
    replace: "When the hook lands, register it with [QUEST:<player-facing title>|offered|<desc>].",
    mustFail: "buildArcStagingNudge and buildQuestBlock forbid preemptive" },
  { label: "buildQuestBlock drops the in-scene |offered and no-blueprint-title rules",
    find: " Only emit |offered when an NPC or discovery explicitly puts an offer to the player in this scene's prose \\u2014 never as silent bookkeeping and never copying a blueprint act or arc title.",
    replace: "",
    mustFail: "buildArcStagingNudge and buildQuestBlock forbid preemptive" }
]);

process.exit(code);
