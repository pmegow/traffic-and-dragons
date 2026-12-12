// dev/sabotage-840-feed-console-contrast.js — proves #840 guards: internal bookkeeping lines
// (Sub:, Exit:, Pronouns:, Seen as:, etc.) move to Console with #786 name masking intact, and
// milestone modals (Archetype, Stat Bump, Spell Unlock) inherit theme-adaptive modal backgrounds.
//   node dev/sabotage-840-feed-console-contrast.js
'use strict';
var sabotage = require('./sabotage.js');
var CMD = ['node', ['dev/tests-840-feed-console-contrast.js']], P = 'FAIL #840 ';
var T_CON = P + 'mutsSummaryEmit routes Sub/Exit/Pronouns/Seen as bookkeeping to Console and keeps mechanics in story feed';
var T_MASK = P + 'Console-routed bookkeeping still masks unrevealed NPC names (#786)';
var T_MODAL = P + 'milestone modals (Archetype, Stat Bump, Spell Unlock) use theme-adaptive modal background instead of hardcoded #181818';

var failed = 0;
failed += sabotage.prove({
  file: 'tag_table.js', command: CMD, only: P,
  cases: [
    { label: 'mutLineIsConsole always returns false (bookkeeping leaks back to feed)', find: 'function mutLineIsConsole(line){return MUT_CONSOLE_RE.test(String(line||""));}', replace: 'function mutLineIsConsole(line){return false;}', mustFail: T_CON },
    { label: 'bookkeeping lines are dropped instead of filed in Console', find: 'if(con.length&&typeof consolePush==="function"){consolePush(con.join(" | "),"notice",false);if(typeof consoleDotPaint==="function")consoleDotPaint();}', replace: '', mustFail: T_CON },
    { label: 'Console partition runs before nameMaskText (leaks unrevealed NPC names into Console)', find: '  if(typeof nameMaskText==="function")lines=lines.map(function(l){return nameMaskText(l);});', replace: '  ', mustFail: T_MASK }
  ]
});
if (!failed) failed += sabotage.prove({
  file: 'game.js', command: CMD, only: P,
  cases: [
    { label: 'showArchetypeModal restores hardcoded dark boxBg:#181818', find: 'modalShell("arch-modal",_milestoneHead(c,"Level 3 Milestone")+"<div style=\'font-size:18px;color:var(--t0);margin-bottom:18px;\'>Choose Archetype</div>"+ch,\n    {overlayExtra:"overflow-y:auto;",maxWidth:480,wireClose:false});', replace: 'modalShell("arch-modal",_milestoneHead(c,"Level 3 Milestone")+"<div style=\'font-size:18px;color:var(--t0);margin-bottom:18px;\'>Choose Archetype</div>"+ch,\n    {overlayExtra:"overflow-y:auto;",boxBg:"#181818",maxWidth:480,wireClose:false});', mustFail: T_MODAL },
    { label: 'showStatBumpModal restores hardcoded dark boxBg:#181818', find: '{maxWidth:380,wireClose:false});', replace: '{boxBg:"#181818",maxWidth:380,wireClose:false});', mustFail: T_MODAL },
    { label: 'showSpellUnlockModal restores hardcoded dark boxBg:#181818', find: 'modalShell("spu-modal",_milestoneHead(c,"Tier "+unl.tier+" Spells Unlocked")+"<div style=\'font-size:13px;color:var(--t1);margin-bottom:12px;\'>Choose "+need+" — <span id=\'spu-count\'>0</span>/"+need+" selected.</div><div id=\'spu-list\' style=\'max-height:min(672px,60vh);overflow-y:auto;padding-right:4px;\'>"+ch+"</div><div id=\'spu-warn\' style=\'color:var(--red);font-size:12px;margin:6px 0;\'></div><button id=\'spu-confirm\' onclick=\'spuConfirm()\' style=\'width:100%;padding:12px;margin-top:6px;\'>Confirm</button>",\n    {overlayExtra:"overflow-y:auto;",maxWidth:480,wireClose:false});', replace: 'modalShell("spu-modal",_milestoneHead(c,"Tier "+unl.tier+" Spells Unlocked")+"<div style=\'font-size:13px;color:var(--t1);margin-bottom:12px;\'>Choose "+need+" — <span id=\'spu-count\'>0</span>/"+need+" selected.</div><div id=\'spu-list\' style=\'max-height:min(672px,60vh);overflow-y:auto;padding-right:4px;\'>"+ch+"</div><div id=\'spu-warn\' style=\'color:var(--red);font-size:12px;margin:6px 0;\'></div><button id=\'spu-confirm\' onclick=\'spuConfirm()\' style=\'width:100%;padding:12px;margin-top:6px;\'>Confirm</button>",\n    {overlayExtra:"overflow-y:auto;",boxBg:"#181818",maxWidth:480,wireClose:false});', mustFail: T_MODAL }
  ]
});
process.exit(failed ? 1 : 0);
