// dev/sabotage-838-toast-limits.js — proves #838 guards (max 5s lifetime, max 5 visible evicting oldest,
// timer cancellation on evict, top-right non-blocking placement, and quiet cache-reset Console logging).
//   node dev/sabotage-838-toast-limits.js
'use strict';
var sabotage = require('./sabotage.js');
var CMD = ['node', ['dev/tests-838-toast-limits.js']], P = 'FAIL #838 ';
var T_LIFE = P + 'toastLifeMs defaults to 5000ms, caps longer durations at 5000ms, and honors shorter durations';
var T_CAP  = P + 'burst of 17 toasts keeps at most 5 visible, evicts the oldest synchronously, cancels their timers, and stays clear of modal center';
var T_CACHE = P + 'stable-purity cache-reset diagnostic logs to Console without calling showToast';

var failed = 0;
failed += sabotage.prove({
  file: 'helpers.js', command: CMD, only: P,
  cases: [
    { label: 'default info popup becomes sticky 0 again', find: 'var n=(typeof ms==="number"&&ms>0)?ms:(car?CAR_TOAST_MS:cap);', replace: 'var n=(typeof ms==="number"&&ms>0)?ms:(car?CAR_TOAST_MS:0);', mustFail: T_LIFE },
    { label: 'explicit ms > 5000 is not capped at 5000', find: 'return n>cap?cap:n;', replace: 'return n;', mustFail: T_LIFE }
  ]
});
if (!failed) failed += sabotage.prove({
  file: 'ui-shell.js', command: CMD, only: P,
  cases: [
    { label: 'eviction loop removed (17 toasts pile up)', find: 'for(ev=0;ev<=cur.length-maxVis;ev++){if(cur[ev]._toastEvict)cur[ev]._toastEvict();else cur[ev].remove();}', replace: '', mustFail: T_CAP },
    { label: 'eviction does not cancel pending timer', find: 't._toastEvict=function(){if(removed)return;removed=true;if(timer){clearTimeout(timer);timer=null;}t.remove();};', replace: 't._toastEvict=function(){if(removed)return;removed=true;t.remove();};', mustFail: T_CAP },
    { label: 'toasts center-stack over modal buttons again', find: 'right:16px;', replace: 'left:50%;transform:translateX(-50%);', mustFail: T_CAP },
    { label: 'reflow writes bottom instead of top', find: 'ts[i].style.top=(12+i*44)+"px";', replace: 'ts[i].style.bottom=(80+i*42)+"px";', mustFail: T_CAP }
  ]
});
if (!failed) failed += sabotage.prove({
  file: 'api.js', command: CMD, only: P,
  cases: [
    { label: 'cache-reset diagnostic calls showToast again', find: 'if(typeof consolePush==="function"&&!_stableWarned){_stableWarned=true;consolePush("ⓘ Stable prompt changed — cache reset (fine if you just edited rules).","notice",false);if(typeof consoleDotPaint==="function")consoleDotPaint();}', replace: 'if(typeof showToast==="function"&&!_stableWarned){_stableWarned=true;showToast("ⓘ Stable prompt changed — cache reset (fine if you just edited rules).");}', mustFail: T_CACHE }
  ]
});
process.exit(failed ? 1 : 0);
