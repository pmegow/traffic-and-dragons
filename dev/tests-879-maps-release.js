// #879: the Map Maker's release copy under maps/ is WHOLE. The dice roller's copy has had this check since the 0.62.0
// publish left one file untracked: every local gate was green with the file on disk, and the deployed page broke (the
// host answers a missing file with the index page). The Map Maker's copy had none. Reads the tree and git; no browser.
//   node dev/tests-879-maps-release.js [--only <part of a test name>]
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), assert = require('assert'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), MAPS = path.join(ROOT, 'maps');
const only = (() => { const i = process.argv.indexOf('--only'); return i > 0 ? process.argv[i + 1] : ''; })();
let passed = 0, failed = 0, ran = 0;
function test(name, fn) {
  name = '#879 maps release ' + name;
  if (only && name.indexOf(only) < 0) return;
  ran++;
  try { fn(); passed++; console.log('PASS ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ' — ' + (e && e.message || e)); }
}
const release = JSON.parse(fs.readFileSync(path.join(MAPS, 'RELEASE.json'), 'utf8'));
const named = Object.keys(release.files || {});
const tracked = cp.execFileSync('git', ['ls-files', '-z', '--', 'maps'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean).map(f => f.replace(/^maps\//, ''));
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(path.join(MAPS, f))).digest('hex');

test('the manifest names the copy: a version, a commit, and the page itself among at least 100 files', () => {
  assert.match(String(release.version), /^\d+\.\d+\.\d+$/);
  assert.match(String(release.commit), /^[0-9a-f]{7,40}$/);
  assert.ok(named.length >= 100, 'RELEASE.json names only ' + named.length + ' files');
  assert.ok(named.indexOf('index.html') >= 0, 'the page itself is not in the manifest');
  named.forEach(f => assert.match(release.files[f], /^[0-9a-f]{64}$/, f + ' has no sha256'));
});

test('every file the manifest names is on disk with its sha256', () => {
  const wrong = named.filter(f => !fs.existsSync(path.join(MAPS, f)) || sha(f) !== release.files[f]);
  assert.deepEqual(wrong, [], 'missing or changed since the publish (publish again, never edit here)');
});

test('every file the manifest names is tracked by git, and so is the manifest', () => {
  const set = new Set(tracked);
  assert.ok(set.has('RELEASE.json'), 'maps/RELEASE.json must be tracked');
  assert.deepEqual(named.filter(f => !set.has(f)), [], 'named but not tracked: git add it, a checkout has no untracked files');
});

test('nothing rides in the folder that the manifest does not name', () => {
  const set = new Set(named);
  assert.deepEqual(tracked.filter(f => f !== 'RELEASE.json' && !set.has(f)), [], 'tracked under maps/ but not in the manifest: a file of an older publish');
});

if (only && !ran) { console.log('matched 0 tests'); process.exit(1); }
console.log(failed ? '#879 maps release: ' + passed + ' passed, ' + failed + ' failed' : 'ALL GREEN — ' + passed + ' #879 maps release assertions');
process.exit(failed ? 1 : 0);
