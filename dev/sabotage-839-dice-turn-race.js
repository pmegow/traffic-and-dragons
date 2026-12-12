// dev/sabotage-839-dice-turn-race.js — proves #839 guards: single turn increment on player-rolled
// continuation, mid-flight playerRollsDice toggle snapshot, and waiting-check guard on togglePlayerDice.
//   node dev/sabotage-839-dice-turn-race.js
'use strict';
var sabotage = require('./sabotage.js');
var CMD = ['node', ['dev/tests-839-dice-turn-race.js']], P = 'FAIL #839 ';
var T_TURN = P + 'player-rolled check + silent continuation increments worldState.turn and nameIdx ONCE, not twice';
var T_RACE = P + 'toggling playerRollsDice OFF while a check request is in flight still arms the [CHECK:] returned for that turn';
var T_WAIT = P + 'togglePlayerDice OFF while a check is waiting warns the player and surfaces the roll modal';

var failed = 0;
failed += sabotage.prove({
  file: 'game.js', command: CMD, only: P,
  cases: [
    { label: 'commitGmTurn double-increments turn on rollContinuation', find: 'if(!o.isOpening&&!o.replacesRefusal&&!o.rollContinuation){', replace: 'if(!o.isOpening&&!o.replacesRefusal){', mustFail: T_TURN },
    { label: 'sendAction stops passing rollContinuation flag', find: 'rollContinuation:!!(opts&&opts.silent&&opts.rollTag),', replace: '', mustFail: T_TURN },
    { label: 'sendAction stops snapshotting _wantPlayerDice at send time', find: 'var _wantPlayerDice=(typeof playerRollsDice!=="undefined"&&!!playerRollsDice);', replace: 'var _wantPlayerDice=undefined;', mustFail: T_RACE }
  ]
});
if (!failed) failed += sabotage.prove({
  file: 'api.js', command: CMD, only: P,
  cases: [
    { label: 'applyMuts stops forwarding allowCheck to applyMutsTable', find: 'applyMutsTable(_w2Plan.ordinary,{deferCommit:true,mapSource:_mapSourceRaw,allowCheck:_allowChk})', replace: 'applyMutsTable(_w2Plan.ordinary,{deferCommit:true,mapSource:_mapSourceRaw})', mustFail: T_RACE }
  ]
});
if (!failed) failed += sabotage.prove({
  file: 'tag_table.js', command: CMD, only: P,
  cases: [
    { label: 'CHECK handler ignores R.allowCheck snapshot and reads live playerRollsDice', find: 'var _chkOn=(R&&typeof R.allowCheck==="boolean")?R.allowCheck:(typeof playerRollsDice!=="undefined"&&playerRollsDice);if(!_chkOn)return;', replace: 'if(!(typeof playerRollsDice!=="undefined"&&playerRollsDice))return;', mustFail: T_RACE },
    { label: 'applyMutsTable stops storing opts.allowCheck on R', find: 'if(opts&&typeof opts.allowCheck==="boolean")R.allowCheck=opts.allowCheck;', replace: '', mustFail: T_RACE }
  ]
});
if (!failed) failed += sabotage.prove({
  file: 'ui-modals.js', command: CMD, only: P,
  cases: [
    { label: 'togglePlayerDice OFF leaves waiting check stranded without surfacing modal', find: 'var _wait=!playerRollsDice&&typeof worldState!=="undefined"&&worldState&&worldState.pendingCheck;', replace: 'var _wait=false;', mustFail: T_WAIT }
  ]
});
process.exit(failed ? 1 : 0);
