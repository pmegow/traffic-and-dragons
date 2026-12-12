// dev/sabotage-841-creation-polish.js — proves #841 guards across ancestryLabel, starting gear,
// Review XP labels & dev gating, Finishing Touches voice drawer, Prose Voice parity, and 401 UX.
//   node dev/sabotage-841-creation-polish.js
'use strict';
var sabotage = require('./sabotage.js');
var CMD = ['node', ['dev/tests-841-creation-polish.js']], P = 'FAIL #841 ';
var T_ANC = P + 'ancestryLabel avoids duplicating ancestry word';
var T_GEAR = P + 'starting gear has no "first aide kit." typo';
var T_XP = P + 'Review step hides tester XP override for non-admin players';
var T_VOICE = P + 'Finishing Touches collapses voice dropdowns behind an optional disclosure drawer';
var T_PROSE = P + 'Campaign DNA Prose Voice picker uses visibleAuthors';
var T_401 = P + 'expired-session toast omits missing cloud badge reference';

var failed = 0;
failed += sabotage.prove({
  file: 'helpers.js', command: CMD, only: P,
  cases: [
    { label: 'ancestryLabel duplicates ancestry word again', find: 'if(sub.toLowerCase().indexOf(anc.toLowerCase())>=0)return sub;', replace: '', mustFail: T_ANC },
    { label: 'startingGearList always appends duplicate First aid kit', find: 'if(!hasKit)list.push("First aid kit");', replace: 'list.push("First aid kit");', mustFail: T_GEAR }
  ]
});
if (!failed) failed += sabotage.prove({
  file: 'class_bible.js', command: CMD, only: P,
  cases: [
    { label: 'Warrior gear restores first aide kit. typo', find: '"gear": "hand-and-a-half sword, chainmail, belt knife, travel rations x3, first aid kit",', replace: '"gear": "hand-and-a-half sword, chainmail, belt knife, travel rations (3 days), first aide kit.",', mustFail: T_GEAR }
  ]
});
if (!failed) failed += sabotage.prove({
  file: 'index.html', command: CMD, only: P,
  cases: [
    { label: 'Review tester XP override loses fm-dev-only', find: '<div class="field fm-dev-only" style="margin-bottom:12px;" id="rv-xp-wrap">', replace: '<div class="field" style="margin-bottom:12px;" id="rv-xp-wrap">', mustFail: T_XP },
    { label: 'Review Level 2 label reverts to stale 300 XP', find: '<option value="2">Level 2 (150 XP)</option>', replace: '<option value="2">Level 2 (300 XP)</option>', mustFail: T_XP },
    { label: 'Finishing Touches voice drawer starts open', find: '<details id="ft-voice-drawer">', replace: '<details id="ft-voice-drawer" open>', mustFail: T_VOICE }
  ]
});
if (!failed) failed += sabotage.prove({
  file: 'char-creation.js', command: CMD, only: P,
  cases: [
    { label: 'buildDnaStep drops visibleAuthors filter', find: 'var vList=(typeof visibleAuthors==="function")?visibleAuthors(AUTHORS,cs.author):AUTHORS,j;', replace: 'var vList=AUTHORS,j;', mustFail: T_PROSE }
  ]
});
if (!failed) failed += sabotage.prove({
  file: 'storage-adapter.js', command: CMD, only: P,
  cases: [
    { label: '401 toast stops checking #sync-badge visibility', find: 'var _sb = typeof document !== "undefined" ? document.getElementById("sync-badge") : null;', replace: 'var _sb = null;', mustFail: T_401 }
  ]
});
if (!failed) failed += sabotage.prove({
  file: 'blueprint-designer.html', command: CMD, only: P,
  cases: [
    { label: 'updateCatalogAccess swallows 401 silently again', find: 'if(designerAuthExpired(err))setStatus("Session expired — click My Library or Save to sign in again.","err");', replace: '', mustFail: T_401 }
  ]
});
process.exit(failed ? 1 : 0);
