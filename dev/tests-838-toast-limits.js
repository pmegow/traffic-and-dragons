// dev/tests-838-toast-limits.js — #838 (owner ruling 2026-12-11): info popups stay up for a max of 5s,
// capped at max 5 visible notifications (evicting the oldest to make room for the new), anchored clear of
// centered modal action buttons, and dev cache-reset diagnostics go to Console without popping a toast.
//   node dev/tests-838-toast-limits.js [--only "<substr>"]
'use strict';
var assert = require('assert/strict'), fs = require('fs'), path = require('path');
var LE = require('./load-engine.js');
var ROOT = path.join(__dirname, '..');
var realLog = console.log, realErr = console.error;
console.warn = console.info = console.log = console.debug = function () {};
LE.loadEngine('game.js');
function src(f) { return fs.readFileSync(path.join(ROOT, f), 'utf8'); }

var cases = [];
function test(name, fn) { cases.push([name, fn]); }

test('toastLifeMs defaults to 5000ms, caps longer durations at 5000ms, and honors shorter durations', function () {
  assert.equal(TOAST_LIFE_MAX_MS, 5000, 'max info popup lifetime must be 5000ms');
  assert.equal(TOAST_MAX_VISIBLE, 5, 'max simultaneous info popups must be 5');
  assert.equal(toastLifeMs(undefined, false), 5000, 'default info popup must auto-dismiss at 5000ms (never sticky 0)');
  assert.equal(toastLifeMs(0, false), 5000, '0 ms must not make an info popup sticky');
  assert.equal(toastLifeMs(-100, false), 5000);
  assert.equal(toastLifeMs(2500, false), 2500, 'shorter explicit lifetime must be honored');
  assert.equal(toastLifeMs(6000, false), 5000, 'lifetime > 5000ms must be capped at 5000ms');
  assert.equal(toastLifeMs(12000, true), 5000, 'Car Mode lifetime > 5000ms must be capped at 5000ms');
  assert.equal(toastLifeMs(undefined, true), 5000, 'Car Mode default must be <= 5000ms');
});

test('burst of 17 toasts keeps at most 5 visible, evicts the oldest synchronously, cancels their timers, and stays clear of modal center', function () {
  var bodyChildren = [];
  function FakeEl(tag) {
    this.tagName = String(tag).toUpperCase();
    this.className = '';
    this.style = { cssText: '', top: '', bottom: '', opacity: '' };
    this.children = [];
    this.listeners = {};
    this.textContent = '';
    this.title = '';
    this.parentNode = null;
  }
  FakeEl.prototype.appendChild = function (c) { c.parentNode = this; this.children.push(c); return c; };
  FakeEl.prototype.remove = function () {
    if (this.parentNode) {
      var idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
    }
  };
  FakeEl.prototype.addEventListener = function (k, f) { (this.listeners[k] = this.listeners[k] || []).push(f); };

  var body = new FakeEl('body');
  body.children = bodyChildren;
  var timers = [], cleared = [], nextTid = 1;
  var origDoc = global.document, origSetT = global.setTimeout, origClrT = global.clearTimeout;
  global.document = {
    body: body,
    createElement: function (t) { return new FakeEl(t); },
    getElementById: function () { return null; },
    querySelectorAll: function (sel) {
      if (sel === '.tnd-toast') return body.children.filter(function (c) { return c.className === 'tnd-toast'; });
      return [];
    }
  };
  global.setTimeout = function (fn, ms) { var id = nextTid++; timers.push({ id: id, fn: fn, ms: ms, active: true }); return id; };
  global.clearTimeout = function (id) { cleared.push(id); timers.forEach(function (t) { if (t.id === id) t.active = false; }); };

  try {
    var geval = eval;
    geval(src('ui-shell.js'));
    consoleClear();
    global.carMode = false;
    for (var i = 1; i <= 17; i++) showToast('Notice #' + i, undefined, { kind: 'inventory' });
    var visible = global.document.querySelectorAll('.tnd-toast');
    assert.equal(visible.length, 5, 'must cap visible toasts at 5 (got ' + visible.length + ')');
    assert.deepEqual(visible.map(function (el) { return el.textContent; }),
      ['Notice #13', 'Notice #14', 'Notice #15', 'Notice #16', 'Notice #17'],
      'oldest 12 toasts must be evicted, keeping the newest 5');
    assert.equal(consoleEntries().length, 17, 'all 17 lines must still be recorded in the Console');
    assert.equal(cleared.length, 12, 'evicting 12 oldest toasts must cancel all 12 of their pending auto-dismiss timers (cleared ' + cleared.length + ')');

    var activeLifeTimers = timers.filter(function (t) { return t.active; });
    assert.equal(activeLifeTimers.length, 5, 'exactly 5 live auto-dismiss timers must remain');
    assert.ok(activeLifeTimers.every(function (t) { return t.ms === 5000; }), 'every live toast must auto-dismiss in 5000ms');

    visible.forEach(function (el, idx) {
      assert.ok(el.style.cssText.indexOf('left:50%') < 0 && el.style.cssText.indexOf('translateX(-50%)') < 0,
        'toast must not center-stack over modal buttons: ' + el.style.cssText);
      assert.ok(el.style.cssText.indexOf('right:') >= 0, 'toast must anchor in a side corner: ' + el.style.cssText);
      assert.equal(el.style.top, (12 + idx * 44) + 'px', 'reflow must stack cleanly from top');
    });

    // Firing the oldest remaining toast's 5s timer fades and removes it, then reflows the rest
    activeLifeTimers[0].fn();
    var fadeTimers = timers.filter(function (t) { return t.active && t.ms === 250; });
    assert.equal(fadeTimers.length, 1, 'auto-dismiss must schedule fade-out removal');
    fadeTimers[0].fn();
    visible = global.document.querySelectorAll('.tnd-toast');
    assert.equal(visible.length, 4, 'auto-dismissed toast must leave the DOM');
    assert.equal(visible[0].textContent, 'Notice #14');
    assert.equal(visible[0].style.top, '12px', 'remaining toasts must reflow to top slot');
  } finally {
    global.document = origDoc;
    global.setTimeout = origSetT;
    global.clearTimeout = origClrT;
  }
});

test('stable-purity cache-reset diagnostic logs to Console without calling showToast', function () {
  var popped = [];
  var origShow = global.showToast;
  global.showToast = function (m) { popped.push(String(m)); };
  try {
    consoleClear();
    LE.makeTestWorld();
    worldState.campId = 'c838_cache';
    _stableHash = null; _stableHashCamp = null; _stableWarned = false;
    _checkStablePurity('STABLE_ONE');
    _checkStablePurity('STABLE_TWO');
    assert.equal(popped.length, 0, 'dev cache-reset diagnostic must never pop a player-facing toast: ' + JSON.stringify(popped));
    assert.ok(consoleEntries().some(function (e) { return /Stable prompt changed/.test(e.msg) && !e.popped; }),
      'cache-reset diagnostic must still be recorded in Console as non-popped');
  } finally {
    global.showToast = origShow;
  }
});

var only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
var passed = 0, failed = 0;
cases.forEach(function (c) {
  if (only && c[0].indexOf(only) < 0) return;
  try { c[1](); passed++; realLog.call(console, 'PASS #838 ' + c[0]); }
  catch (e) { failed++; realErr.call(console, 'FAIL #838 ' + c[0] + ': ' + e.message); }
});
if (only && !passed && !failed) { realErr.call(console, '--only matched 0 tests'); process.exit(1); }
realLog.call(console, passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
