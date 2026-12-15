// Operator console: isolated DOM/transport fixtures must never inherit a live account.
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
var root = path.join(__dirname, ".."), failures = [], passed = 0;
function test(name, fn) {
  return Promise.resolve().then(fn).then(function () { passed++; }, function (e) { failures.push("#292 operator console > " + name + ": " + e.message); });
}
function read(file) { return fs.readFileSync(path.join(root, file), "utf8"); }
function pageFixture() {
  var elements = {}, warns = [], sent = [], confirmed = true;
  function Node(tag) { this.tagName = tag; this.children = []; this.style = {}; this.handlers = {}; this.value = ""; this.hidden = false; }
  Object.defineProperty(Node.prototype, "textContent", {
    get: function () { return (this.text || "") + this.children.map(function (n) { return n.textContent; }).join(" "); },
    set: function (s) { this.text = String(s); this.children = []; }
  });
  Object.defineProperty(Node.prototype, "innerHTML", { set: function () { throw new Error("untrusted markup used innerHTML"); } });
  Node.prototype.appendChild = function (n) { this.children.push(n); return n; };
  Node.prototype.setAttribute = function (k, v) { this[k] = v; };
  Node.prototype.addEventListener = function (k, fn) { this.handlers[k] = fn; };
  var adapter = {
    connected: false, account: { isAdmin: true, username: "operator" }, users: [],
    stats: { tiers: { tester: { label: "Tester", turnsPer30d: 300 } }, metered24h: { calls: 2, errors: 1 } },
    hasToken: function () { return this.connected; },
    fetchAccount: function (cb) { cb(adapter.accountError, adapter.account); },
    getAdminStats: function (cb) { cb(adapter.statsError, adapter.stats); },
    listAdminUsers: function (cb) { cb(adapter.usersError, adapter.users); },
    pingServerHealth: function (cb) { if(adapter.healthQueue)adapter.healthQueue.push(cb);else cb(adapter.healthError, { status: "ok", time: "2026-09-04T11:00:00Z" }); },
    updateSubscription: function (body, cb) { sent.push(body); if (adapter.hold) adapter.held = cb; else cb(adapter.writeError, { ok: true }); }
  };
  var box = {
    document: { getElementById: function (id) { return elements[id] || (elements[id] = new Node("div")); }, createElement: function (tag) { return new Node(tag); } },
    console: { warn: function () { warns.push([].slice.call(arguments).join(" ")); } },
    storageAdapter: adapter,
    MODEL_PRICING: { "claude-sonnet-5": { in: 2, out: 10, cacheRead: 0.2, cacheWrite: 2.5 }, "gemini-3.8-flash": { in: 0.75, out: 3.75, cacheRead: 0.75, cacheWrite: 0 } },/* #872: the real row — a cache read at the input rate; the console subtracts it from the server's inclusive input */
    window: { confirm: function () { return confirmed; } }, Date: Date
  };
  vm.createContext(box);
  var html = read("admin_console.html"), scripts = [], re = /<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g, m;
  while ((m = re.exec(html))) if (m[1].trim()) scripts.push(m[1]);
  scripts.forEach(function (s) { vm.runInContext(s, box, { filename: "admin_console.html" }); });
  return { seam: box.window.__adminTest, elements: elements, adapter: adapter, sent: sent, warns: warns, confirm: function (b) { confirmed = b; } };
}
async function main() {
  var adapterBox = { console: console, setTimeout: setTimeout, clearTimeout: clearTimeout, AbortController: AbortController };
  var calls = [], response = { ok: true, status: 200, json: function () { return Promise.resolve({ ok: true }); } };
  adapterBox.fetch = function (url, opts) { calls.push({ url: url, opts: opts }); return Promise.resolve(response); };
  vm.createContext(adapterBox); vm.runInContext(read("storage-adapter.js"), adapterBox);
  var adapter = adapterBox.storageAdapter;
  function invoke(name, args) { return new Promise(function (resolve) { adapter[name].apply(adapter, args.concat(function (err, data) { resolve({ err: err, data: data }); })); }); }
  await test("admin API methods share authenticated bounded transport", async function () {
    adapter.setServer("https://unit.test", "TEST_ONLY");
    for (var spec of [["readAdminActivity", [null,"fixture-visit"], "/api/admin/activity/visit", "POST"], ["readAdminActivity", [100,"fixture-visit"], "/api/admin/activity?since=100", undefined], ["listBetaMailings", [], "/api/admin/mailings", undefined], ["previewBetaMail", [{subject:"hello",text:"test"}], "/api/admin/mailings", "POST"], ["sendBetaMail", ["job","recipient"], "/api/admin/mailings/job/send", "POST"], ["listAdminUsers", [], "/api/admin/users", undefined], ["getAdminStats", [], "/api/admin/stats", undefined],
      ["pingServerHealth", [], "/health", undefined], ["updateSubscription", [{ userId: "u", action: "extend", days: 30 }], "/api/admin/subscription", "POST"]]) {
      var result = await invoke(spec[0], spec[1]), call = calls[calls.length - 1];
      assert.ifError(result.err); assert.equal(call.url, "https://unit.test" + spec[2]); assert.equal(call.opts.method, spec[3]);
      assert.equal(call.opts.headers.Authorization, "Bearer TEST_ONLY"); assert(call.opts.signal, "missing deadline signal");
      if (spec[3]) assert.deepEqual(JSON.parse(call.opts.body), spec[0]==="readAdminActivity"?{visitId:"fixture-visit"}:spec[0]==="sendBetaMail"?{deliveryId:"recipient"}:spec[1][0]);
    }
  });
  await test("admin refusal retains the server reason", async function () {
    response = { ok: false, status: 409, json: function () { return Promise.resolve({ error: "No subscription to extend — grant one first" }); } };
    var r = await invoke("updateSubscription", [{ userId: "u", action: "extend", days: 30 }]);
    assert(r.err.indexOf("409") >= 0 && r.err.indexOf("No subscription to extend") >= 0, r.err);
  });
  await test("non-JSON refusal still names HTTP status", async function () {
    response = { ok: false, status: 502, json: function () { return Promise.reject(new Error("html")); } };
    assert((await invoke("listAdminUsers", [])).err.indexOf("502") >= 0);
  });
  await test("disconnected admin writes never fetch", async function () {
    adapter.setServer(null, null); calls.length = 0;
    assert.equal((await invoke("updateSubscription", [{}])).err, "Not connected"); assert.equal(calls.length, 0);
  });
  await test("satellite contracts: seam, palette, network-first, generated dev menu, no engine writes", function () {
    var html = read("admin_console.html"), sw = read("sw.js"), menus = read("ui-boot.js");
    assert(html.indexOf("window.__adminTest") >= 0, "missing seam");
    assert(html.indexOf('href="satellite.css"') >= 0, "missing shared palette");
    assert(!/\b(saveAll|saveCore|syncToServer|pushCampaignState)\s*\(/.test(html), "writes game state");
    assert(!/tnd_server_tok|localStorage/.test(html), "page handles private token storage");
    var allow = sw.match(/if\(\/([^\n]+)\/\.test\(e.request.url\)\)/);
    assert(allow && allow[1].indexOf("admin_console") >= 0, "missing network-first route");
    assert(/btn\(p\+"admin-console"[^\n]+fm-dev-only/.test(menus), "operator entry lacks dev-only flag");
    assert(menus.indexOf('location.href="admin_console.html"') >= 0, "menu entry not wired");
  });
  /* #739 (owner 2026-11-13): the entry moved from the menu's top level into Settings ▸ Dev tools — the owner's ruling
     replaces the old "never buried in Settings" clause; hidden-until-confirmed is unchanged. */
  await test("console entry is in the Dev tools drawer and hidden until an operator is confirmed", function () {
    var menus=read("ui-boot.js"), nodes={};
    ["fm-","cs-fm-","api-fm-"].forEach(function(p){nodes[p+"admin-console"]={style:{display:"block"}};});
    var box={document:{getElementById:function(id){return nodes[id]||null;}},storageAdapter:{isServerMode:function(){return box.signed;}},serverAccount:null,signed:false};
    vm.createContext(box);vm.runInContext(read("ui-shell.js"),box);
    function check(signed,account,visible){box.signed=signed;box.serverAccount=account;box.applyMenuTier();Object.keys(nodes).forEach(function(id){assert.equal(nodes[id].style.display,visible?"block":"none",id+" leaks operator link");});}
    check(false,null,false);check(true,null,false);check(true,{isAdmin:false},false);check(true,{isAdmin:"true"},false);check(true,{isAdmin:true},true);check(false,{isAdmin:true},false);
    var at=menus.indexOf('btn(p+"admin-console"');
    assert(at>menus.indexOf("var dev=")&&at<menus.indexOf("var dm=")&&menus.split('btn(p+"admin-console"').length===2,"console is not a row of the Dev tools drawer, once");
    assert(/btn\(p\+"admin-console"[^\n]+hidden:true/.test(menus),"operator entry flashes before account check");
  });
  await test("signed-out and non-admin views cannot mutate accounts", function () {
    var c = pageFixture(); assert(c.elements.status.textContent.indexOf("Sign in") >= 0);
    c.seam.applyAction("u", "revoke", "", 30); assert.equal(c.sent.length, 0);
    c.adapter.connected = true; c.adapter.account = { isAdmin: false }; c.seam.refresh();
    assert(c.elements.status.textContent.indexOf("operator") >= 0); assert.equal(c.elements.console.hidden, true);
    c.seam.applyAction("u", "grant", "tester", 30); assert.equal(c.sent.length, 0);
  });
  await test("cached and uncached tokens are priced once; unknown models are not free", function () {
    var c = pageFixture(), total = c.seam.summarizeUsage([
      { provider: "anthropic", model: "claude-sonnet-5-20260901", tokIn: 100, tokOut: 20, cacheRead: 300, cacheWrite: 40, calls: 1, errors: 0 },
      { provider: "gemini", model: "gemini-3.8-flash", tokIn: 100, tokOut: 20, cacheRead: 90, cacheWrite: 0, calls: 2, errors: 1 },
      { provider: "fal", model: "unknown-image", calls: 1, tokIn: 0, tokOut: 0, cacheRead: 0, cacheWrite: 0 }
    ]);
    assert(Math.abs(total.usd - 0.00071) < 1e-10, "cost " + total.usd);
    assert.equal(total.tokens, 580); assert.equal(total.unpriced.length, 1); assert.equal(total.calls, 4);
  });
  await test("#662 the token breakdown names each model's purposes: one line per model with its totals, then a line per purpose the server reported; rows without a purpose (an older server) stay one line", function () {
    var c = pageFixture(); c.adapter.connected = true;
    c.adapter.users = [{ userId: "u", username: "Tester", tier: "tester", createdAt: "2026-01-01 00:00:00", lastActive: "2026-10-22 10:00:00", usage30d: [
      { provider: "anthropic", model: "claude-sonnet-5", kind: "turn", tokIn: 100, tokOut: 20, cacheRead: 300, cacheWrite: 40, calls: 3, errors: 0 },
      { provider: "anthropic", model: "claude-sonnet-5", kind: "actions", tokIn: 10, tokOut: 2, cacheRead: 0, cacheWrite: 0, calls: 2, errors: 0 },
      { provider: "gemini", model: "gemini-3.8-flash", tokIn: 50, tokOut: 6, cacheRead: 20, cacheWrite: 0, calls: 1, errors: 0 }
    ] }];
    c.seam.refresh();
    var text = c.elements.users.textContent;
    assert(text.indexOf("anthropic / claude-sonnet-5: input 110, output 22, cache read 300, cache write 40") >= 0, "the model line sums its purposes: " + text);
    assert(text.indexOf("turn · 3 calls: input 100, output 20, cache read 300, cache write 40") >= 0, "the turn purpose line: " + text);
    assert(text.indexOf("actions · 2 calls: input 10, output 2, cache read 0, cache write 0") >= 0, "the actions purpose line: " + text);
    assert(text.indexOf("gemini / gemini-3.8-flash: input 50, output 6, cache read 20, cache write 0") >= 0, "a row without a purpose is one line: " + text);
    var purposes = (function count(n) { return (n.className === "purpose" ? 1 : 0) + n.children.reduce(function (s, k) { return s + count(k); }, 0); })(c.elements.users);
    assert.equal(purposes, 2, "two purpose lines, none for the purposeless row");
    var g = c.seam.groupUsage([{ provider: "p", model: "m", kind: "x", tokIn: 1, tokOut: 1, cacheRead: 1, cacheWrite: 1, calls: 1 }, { provider: "p", model: "m", kind: "y", tokIn: 2, tokOut: 2, cacheRead: 2, cacheWrite: 2, calls: 1 }]);
    assert.equal(g.length, 1); assert.equal(g[0].tokIn, 3); assert.equal(g[0].kinds.length, 2); assert.equal(g[0].kinds[0].kind, "y", "purposes come biggest first");
  });
  await test("untrusted roster text stays inert and empty activity is explicit", function () {
    var c = pageFixture(); c.adapter.connected = true;
    c.adapter.users = [{ userId: "<script>id</script>", username: "<img src=x onerror=alert(1)>", createdAt: "2026-01-01 00:00:00", tier: null, usage30d: [], lastActive: null }];
    c.seam.refresh();
    assert(c.elements.users.textContent.indexOf("<img src=x onerror=alert(1)>") >= 0);
    assert(c.elements.users.textContent.indexOf("No metered activity") >= 0);
  });
  await test("failed refresh clears stale roster and shouts the reason", function () {
    var c = pageFixture(); c.adapter.connected = true; c.seam.refresh();
    c.adapter.usersError = "HTTP 401 — session expired"; c.seam.refresh();
    assert(c.elements.status.textContent.indexOf("401") >= 0); assert.equal(c.elements.users.children.length, 0); assert(c.warns.length > 0);
    assert.equal(c.elements.refresh.disabled, false);
  });
  await test("older health responses cannot replace a newer refresh", function () {
    var c=pageFixture();c.adapter.connected=true;c.adapter.healthQueue=[];c.seam.refresh();c.seam.refresh();
    c.adapter.healthQueue[1](null,{status:"ok",time:"2026-09-04T11:01:00Z"});
    var newest=c.elements.health.textContent;c.adapter.healthQueue[0]("old request timed out");
    assert.equal(c.elements.health.textContent,newest);
  });
  await test("cancelled, invalid and repeated subscription actions cannot submit", function () {
    var c = pageFixture(); c.adapter.connected = true; c.seam.refresh();
    c.confirm(false); c.seam.applyAction("u", "revoke", "", 30); assert.equal(c.sent.length, 0);
    c.confirm(true); c.seam.applyAction("u", "extend", "tester", 0); assert.equal(c.sent.length, 0);
    c.adapter.hold = true; c.seam.applyAction("u", "extend", "tester", 30); c.seam.applyAction("u", "extend", "tester", 30);
    assert.equal(c.sent.length, 1); assert.equal(c.sent[0].action, "extend");
    c.adapter.held("HTTP 409 — No subscription to extend");
    assert(c.elements.status.textContent.indexOf("No subscription") >= 0); assert.equal(c.elements.refresh.disabled, false);
  });
  await test("approval email status stays visible and retries do not re-grant access", function () {
    var c=pageFixture();c.adapter.connected=true;
    c.adapter.users=[{userId:"u",username:"Tester",email:"verified@example.com",tier:"tester",approvalEmail:{status:"rejected",message:"Cloudflare HTTP 403",retryable:true},usage30d:[]}];
    c.seam.refresh();assert(c.elements.users.textContent.indexOf("verified@example.com")>=0);assert(c.elements.users.textContent.indexOf("Cloudflare HTTP 403")>=0);assert(c.elements.users.textContent.indexOf("Retry approval email")>=0);
    c.seam.applyAction("u","email","tester",0);assert.deepEqual(c.sent[0],{userId:"u",action:"email"});
    c.adapter.users[0].approvalEmail={status:"uncertain",message:"Check Email Logs",retryable:false};c.seam.refresh();
    assert(c.elements.users.textContent.indexOf("Check Email Logs")>=0);assert(c.elements.users.textContent.indexOf("Retry approval email")<0);
  });
  if (failures.length) { failures.forEach(function (f) { console.error(f); }); process.exitCode = 1; }
  console.log("#292 operator console: " + passed + " passed, " + failures.length + " failed");
}
main().catch(function (e) { console.error(e); process.exitCode = 1; });
