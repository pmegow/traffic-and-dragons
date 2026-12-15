// dev/tests-883-pretty-urls.js — #883: Cloudflare Pages serves /home, /faq, /signup and /invitation without ".html". The
// service worker's satellite rule names "home.html", so the extensionless address fell through to cache-first and a
// deploy showed only after an extra reload. The worker's real fetch handler is run here against a fake network and a
// fake cache: an extensionless page is fetched from the network first, the fresh copy is kept for offline use, the
// kept copy answers when the network is down, and the routes beside it are not swept up.
//   node dev/tests-883-pretty-urls.js [--only "<words of a test's name>"]
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), ORIGIN = 'https://game.test';
const only = process.argv.indexOf('--only') >= 0 ? process.argv[process.argv.indexOf('--only') + 1] : null;
const tests = []; function test(name, fn) { if (!only || name.indexOf(only) >= 0) tests.push([name, fn]); }

/* The worker, loaded as the browser loads it. `net(url)` answers a fetch or throws (offline); `kept` is what the cache holds. */
function worker(net, kept) {
  const handlers = {}, log = { fetched: [], put: [], matched: [], warnings: [] };
  const cache = { put: (req, res) => { log.put.push(req.url); kept[req.url] = res; return Promise.resolve(); }, match: req => Promise.resolve(kept[req.url] || undefined), addAll: () => Promise.resolve(), keys: () => Promise.resolve([]) };
  const ctx = {
    Promise, URL, Response: typeof Response === 'function' ? Response : function () {},
    console: { warn() { log.warnings.push([].join.call(arguments, ' ')); }, log() {} },
    fetch: req => { log.fetched.push(req.url); try { return Promise.resolve(net(req.url)); } catch (e) { return Promise.reject(e); } },
    caches: { match: req => { log.matched.push(req.url); return Promise.resolve(kept[req.url] || undefined); }, open: () => Promise.resolve(cache), keys: () => Promise.resolve([]), delete: () => Promise.resolve(true) },
    self: { location: { origin: ORIGIN }, clients: { claim() {} }, skipWaiting() {}, addEventListener(type, fn) { handlers[type] = fn; } }
  };
  vm.createContext(ctx);
  ctx.importScripts = function () { [].forEach.call(arguments, name => vm.runInContext(fs.readFileSync(path.join(ROOT, name.split('?')[0]), 'utf8'), ctx, { filename: name })); };
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), ctx, { filename: 'sw.js' });
  return { log, async get(pathname) {
    const waits = []; let answer = null;
    handlers.fetch({ request: { method: 'GET', url: ORIGIN + pathname }, respondWith(p) { answer = Promise.resolve(p); }, waitUntil(p) { waits.push(Promise.resolve(p)); } });
    const res = answer ? await answer : null; await Promise.all(waits);
    return { handled: !!answer, res };
  } };
}
const page = (url, body) => { const r = { ok: true, status: 200, type: 'basic', redirected: false, url, body }; r.clone = () => Object.assign({}, r, { copy: true }); return r; };
const PRETTY = ['/home', '/faq', '/signup', '/invitation'];

test('online: an extensionless page comes from the network, and the fresh copy is kept', async () => {
  for (const p of PRETTY.concat(['/home/'])) {
    const kept = {}; kept[ORIGIN + p] = page(ORIGIN + p, 'OLD');
    const w = worker(url => page(url, 'NEW'), kept), got = await w.get(p);
    assert.equal(got.handled, true, p);
    assert.equal(got.res.body, 'NEW', p + ' was answered from the cache while the network had a newer page');
    assert.deepEqual(w.log.fetched, [ORIGIN + p], p + ' is fetched once');
    assert.deepEqual(w.log.put, [ORIGIN + p], p + ' is kept for offline use');
    assert.equal(kept[ORIGIN + p].body, 'NEW', 'the kept copy is the fresh one');
    assert.deepEqual(w.log.warnings, []);
  }
});

test('offline: the kept copy answers; with nothing kept the page is not invented', async () => {
  const kept = {}; kept[ORIGIN + '/home'] = page(ORIGIN + '/home', 'KEPT');
  const w = worker(() => { throw new Error('offline'); }, kept);
  assert.equal((await w.get('/home')).res.body, 'KEPT');
  assert.equal((await w.get('/faq')).res, undefined, 'nothing kept, nothing served');
  assert.deepEqual(w.log.put, [], 'a failed fetch writes nothing');
});

test('a refusal from the server is not kept over a good copy: the kept page answers, else the refusal itself', async () => {
  const bad = url => ({ ok: false, status: 503, type: 'basic', url, clone() { return this; } });
  const kept = {}; kept[ORIGIN + '/signup'] = page(ORIGIN + '/signup', 'KEPT');
  const w = worker(bad, kept);
  assert.equal((await w.get('/signup')).res.body, 'KEPT');
  assert.equal((await w.get('/invitation')).res.status, 503);
  assert.deepEqual(w.log.put, []);
});

test('the rule is these four pages only: a longer path, another page and the game itself keep their own routes', async () => {
  const src = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), rule = /if\((\/\^[^\n]*?\$\/)\.test\(new URL\(e\.request\.url\)\.pathname\)\)\{\n    e\.respondWith\(\n      fetch\(e\.request\)[\s\S]*?"pretty-url cache write for "/.exec(src);
  assert.ok(rule, 'the pretty-URL route was not found in sw.js');
  const re = eval(rule[1]);
  PRETTY.concat(['/home/', '/faq/']).forEach(p => assert.equal(re.test(p), true, p));
  ['/', '/index.html', '/homes', '/home/x', '/faq.html', '/xhome', '/play', '/home.html', '/maps/home', '/invitations'].forEach(p => assert.equal(re.test(p), false, p + ' must not take the pretty-URL route'));
  /* The game's own shell stays cache-first: a kept copy answers without the network being asked. */
  const kept = {}; kept[ORIGIN + '/game.js'] = page(ORIGIN + '/game.js', 'SHELL');
  const w = worker(url => page(url, 'NET'), kept), got = await w.get('/game.js');
  assert.equal(got.res.body, 'SHELL'); assert.deepEqual(w.log.fetched, [], 'the app shell is not network-first');
});

test('every pretty address is a page that exists, and each such page is network-first under its full name too', () => {
  const src = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  PRETTY.forEach(p => {
    const file = p.slice(1) + '.html';
    assert.ok(fs.existsSync(path.join(ROOT, file)), file + ' is not a page of the site');
    const sat = /if\((\/blueprint-designer[^\n]*?\/)\.test\(/.exec(src);
    assert.ok(sat, 'the satellite rule was not found');
    assert.equal(eval(sat[1]).test(ORIGIN + '/' + file), true, file + ' is cache-first under its full name');
  });
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) { try { await fn(); console.log('PASS #883 ' + name); } catch (e) { failed++; console.error('FAIL #883 ' + name + ' — ' + (e && e.stack || e)); } }
  if (only && !tests.length) { console.error('matched 0 tests for ' + JSON.stringify(only)); process.exit(1); }
  console.log(failed ? '#883 pretty URLs: ' + failed + ' failed' : 'ALL GREEN — ' + tests.length + ' #883 pretty URL assertions');
  process.exit(failed ? 1 : 0);
})();
