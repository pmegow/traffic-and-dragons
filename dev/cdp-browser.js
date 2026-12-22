// cdp-browser.js — a zero-dependency, Playwright-shaped browser driver over the Chrome DevTools Protocol.
// DEV TOOL, node-only (Node 22: global WebSocket + fetch). No npm install, by the project's design.
//
// WHY (#472, 2026-09-27): the three blueprint browser tests — and the two sabotage batteries whose
// clauses they prove — required the `playwright` npm module, which neither CI nor the owner's machine
// has. The tests crashed with MODULE_NOT_FOUND under every mutation, every browser clause reported
// MISATTRIBUTED, and CI went red on each sw.js version bump while guarding nothing. This module
// implements ONLY the subset of Playwright's API those tests use, on a system Chrome, so their
// statements (and the assertion names the batteries' mustFail strings key on) run unchanged.
//
// Playwright behaviours mirrored on purpose, because the tests rely on them:
//   • a fulfilled CROSS-ORIGIN request gets Access-Control-Allow-Origin/-Credentials added, and a CORS
//     preflight is answered 204 without reaching the route handler (the game's catalog read goes to the
//     production host from an http://catalog.test page);
//   • a dialog with no listener: beforeunload is accepted (so reload/goto proceed), every other one dismissed;
//   • every page stays visible — each gets its own window (see Page._create);
//   • a locator action on several matches throws (strict mode).
// Anything outside the subset throws "not supported" rather than half-working.
//
// Chrome: CHROME_PATH, then the platform's usual install paths / PATH names (locateChrome). A sabotage battery
// that finds none skips its browser clauses OUT LOUD through dev/battery-verdict.js (reportSkip + SKIP_EXIT),
// which both runners print as a skip — never as a pass.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");

const DEBUG = !!process.env.TND_CDP_DEBUG;   // TND_CDP_DEBUG=1 traces requests, replies, page console and dialogs to stderr
const TIMEOUT = 30000;         // Playwright's library default for actions, waits and navigation
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT_FILE_NOT_YET = ["EBUSY", "EPERM", "EACCES"];   // Windows sharing violations on a file another process is still writing or scanning

// ── Chrome discovery ────────────────────────────────────────────────────────────────────────────
function locateChrome() {
  const env = process.env.CHROME_PATH;
  if (env) return fs.existsSync(env) ? { path: env, why: "CHROME_PATH" } : { path: null, why: "CHROME_PATH=" + env + " does not exist" };
  const tried = [];
  if (process.platform === "win32") {
    [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA, "C:/Program Files"].filter(Boolean).forEach(b => {
      tried.push(path.join(b, "Google", "Chrome", "Application", "chrome.exe"), path.join(b, "Chromium", "Application", "chrome.exe"));
    });
  } else if (process.platform === "darwin") {
    tried.push("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium");
  } else {
    const dirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
    ["google-chrome-stable", "google-chrome", "chromium", "chromium-browser"].forEach(n => dirs.forEach(d => tried.push(path.join(d, n))));
  }
  for (const p of tried) { try { if (fs.statSync(p).isFile()) return { path: p, why: "found" }; } catch (e) { /* not there */ } }
  return { path: null, why: "no Chrome/Chromium in the usual places or on PATH; set CHROME_PATH" };
}

class BrowserUnavailable extends Error {}

// ── The protocol connection (one browser socket, flattened page sessions) ────────────────────────
class Connection {
  constructor(ws) {
    this.ws = ws; this.seq = 0; this.pending = new Map(); this.listeners = new Map(); this.closed = false;
    ws.onmessage = ev => this._receive(JSON.parse(typeof ev.data === "string" ? ev.data : Buffer.from(ev.data).toString("utf8")));
    ws.onclose = () => { this.closed = true; for (const p of this.pending.values()) p.reject(new Error(p.method + ": browser connection closed")); this.pending.clear(); };
  }
  static open(url) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      ws.onopen = () => resolve(new Connection(ws));
      ws.onerror = e => reject(new Error("DevTools socket failed: " + (e && e.message || "connection error")));
    });
  }
  send(method, params, sessionId) {
    if (this.closed) return Promise.reject(new Error(method + ": browser connection closed"));
    const id = ++this.seq, msg = { id: id, method: method, params: params || {} };
    if (sessionId) msg.sessionId = sessionId;
    return new Promise((resolve, reject) => { this.pending.set(id, { resolve: resolve, reject: reject, method: method }); this.ws.send(JSON.stringify(msg)); });
  }
  on(sessionId, method, fn) {
    const key = (sessionId || "") + "|" + method;
    if (!this.listeners.has(key)) this.listeners.set(key, []);
    this.listeners.get(key).push(fn);
    return () => { const l = this.listeners.get(key) || []; const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); };
  }
  _receive(m) {
    if (m.id) {
      const p = this.pending.get(m.id); if (!p) return; this.pending.delete(m.id);
      if (m.error) p.reject(new Error(p.method + ": " + m.error.message + (m.error.data ? " — " + m.error.data : "")));
      else p.resolve(m.result);
      return;
    }
    (this.listeners.get((m.sessionId || "") + "|" + m.method) || []).slice().forEach(fn => fn(m.params || {}));
  }
}

// ── Browser / context ─────────────────────────────────────────────────────────────────────────
// readPortFile — the port Chrome wrote into DevToolsActivePort. The file EXISTS before it can be READ: on Windows Chrome
// (or the virus scanner behind it) can still hold it without read sharing, and the read throws EBUSY. Seen 2026-11-18:
// three full local runs of the 40 browser suites each lost one suite to it in 0.5 s, which blocked every push from the
// machine. A locked file is "not yet", like an empty one, for the same 2.5 s; after that the lock is the error, said with
// its own code. TND_CDP_LOCK_LOG=<file> appends one line per locked read (a passing suite's stderr is not kept by the runner).
async function readPortFile(portFile) {
  let port = "";
  for (let i = 0; !port; i++) {
    let locked = null;
    try { port = fs.readFileSync(portFile, "utf8").split(/\r?\n/)[0].trim(); }
    catch (e) {
      if (PORT_FILE_NOT_YET.indexOf(e.code) < 0) throw e;
      locked = e;
      if (DEBUG) console.error("cdp-browser: DevToolsActivePort " + e.code + " on read " + i + " — waiting");
      if (process.env.TND_CDP_LOCK_LOG) fs.appendFileSync(process.env.TND_CDP_LOCK_LOG, new Date().toISOString() + " " + e.code + " read " + i + " " + path.basename(process.argv[1] || "") + String.fromCharCode(10));
    }
    if (!port) {
      if (i > 50) throw new Error("cdp-browser: " + (locked ? "DevToolsActivePort stayed locked for 2.5s (" + locked.code + "): " + locked.message : "empty DevToolsActivePort"));
      await sleep(50);
    }
  }
  return port;
}

async function launch(opts) {
  opts = opts || {};
  let exe = opts.executablePath && fs.existsSync(opts.executablePath) ? opts.executablePath : null;
  if (!exe) { const c = locateChrome(); if (!c.path) throw new BrowserUnavailable("cdp-browser: " + c.why); exe = c.path; }
  if (opts.headless === false) throw new Error("cdp-browser: only headless is supported");
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "tnd-cdp-"));
  const args = ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + profile, "--no-first-run", "--no-default-browser-check",
    "--disable-background-networking", "--disable-component-update", "--disable-sync", "--disable-extensions", "--mute-audio",
    "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--disable-background-timer-throttling"];
  // WebGL without a GPU (2026-12-22): from Chrome 159 a machine with no GPU (a hosted CI runner) gets NO WebGL context unless
  // the software renderer is asked for by name; Chrome 158 fell back to it by itself. The live dice need one, and the #677
  // suite went red on the runner with no change of ours. A machine with a GPU keeps using it under this flag. The pages
  // here are local fixtures, which is the use the flag is for. `--check` below proves the context exists.
  args.push("--enable-unsafe-swiftshader");
  // A hosted Linux CI runner may refuse Chrome's sandbox (AppArmor user namespaces); the pages here are local fixtures
  // behind a request interceptor that aborts every foreign host, so dropping it there costs nothing.
  if (process.platform === "linux" && (process.env.CI || (process.getuid && process.getuid() === 0))) args.push("--no-sandbox", "--disable-dev-shm-usage");
  // #485: a caller's own flags (the audio QA scripts pass --autoplay-policy); Playwright's `args` option, honoured here too.
  if (Array.isArray(opts.args)) opts.args.forEach(function (a) { if (typeof a === "string" && a && args.indexOf(a) < 0) args.push(a); });
  args.push("about:blank");
  const child = cp.spawn(exe, args, { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  let stderr = ""; child.stderr.on("data", d => { if (stderr.length < 4000) stderr += d; });
  let exited = null; child.on("exit", code => { exited = code; });
  try {
    const portFile = path.join(profile, "DevToolsActivePort");
    for (let i = 0; !fs.existsSync(portFile); i++) {
      if (exited !== null) throw new BrowserUnavailable("cdp-browser: Chrome exited (" + exited + ") before DevTools came up: " + stderr.trim().slice(0, 600));
      if (i > 300) throw new BrowserUnavailable("cdp-browser: Chrome did not open DevTools within 30s: " + stderr.trim().slice(0, 600));
      await sleep(100);
    }
    const port = await readPortFile(portFile);
    const version = await (await fetch("http://127.0.0.1:" + port + "/json/version")).json();
    return new Browser(child, profile, await Connection.open(version.webSocketDebuggerUrl));
  } catch (e) {
    // A launch that fails half-way must not leave a Chrome process or its temp profile behind (one per failed run, forever).
    if (exited === null) child.kill();
    for (let i = 0; i < 10; i++) { try { fs.rmSync(profile, { recursive: true, force: true }); break; } catch (e2) { await sleep(200); } }
    throw e;
  }
}

class Browser {
  constructor(child, profile, conn) {
    this.child = child; this.profile = profile; this.conn = conn; this.pages = []; this.downloadDir = null;
    conn.on("", "Browser.downloadWillBegin", p => {
      const page = this.pages.find(pg => pg.targetId === p.frameId) || this.pages[this.pages.length - 1];
      if (page) page._download(new Download(this, p));
    });
    conn.on("", "Browser.downloadProgress", p => { const d = Download.live.get(p.guid); if (d) d._progress(p); });
  }
  async newContext(opts) { return new Context(this, opts || {}); }   // the default browser context: one per launch, as the tests use it
  async _downloads() {
    if (this.downloadDir) return;
    this.downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), "tnd-cdp-dl-"));
    await this.conn.send("Browser.setDownloadBehavior", { behavior: "allowAndName", downloadPath: this.downloadDir, eventsEnabled: true });
  }
  async close() {
    try { await Promise.race([this.conn.send("Browser.close"), sleep(3000)]); } catch (e) { /* already gone */ }
    for (let i = 0; i < 30 && this.child.exitCode === null; i++) await sleep(100);
    if (this.child.exitCode === null) this.child.kill();
    for (const dir of [this.profile, this.downloadDir].filter(Boolean)) {
      for (let i = 0; i < 10; i++) { try { fs.rmSync(dir, { recursive: true, force: true }); break; } catch (e) { await sleep(200); } }
    }
  }
}

class Context {
  constructor(browser, opts) {
    if (opts.serviceWorkers && opts.serviceWorkers !== "block" && opts.serviceWorkers !== "allow") throw new Error("cdp-browser: serviceWorkers must be block|allow");
    this.browser = browser; this.opts = opts; this.routes = []; this.initScripts = []; this.pages = [];
    // serviceWorkers:'block' — no page may register one (http://catalog.test is not a secure context, so there is
    // nothing to register anyway; this keeps the promise if a test ever serves from localhost).
    if (opts.serviceWorkers === "block") this.initScripts.push("if(navigator.serviceWorker)navigator.serviceWorker.register=function(){return Promise.reject(new DOMException('service workers are blocked in this test context','SecurityError'));};");
  }
  async route(pattern, handler) { checkPattern(pattern); this.routes.unshift({ handler: handler, match: patternMatcher(pattern) }); for (const p of this.pages) await p._interceptRequests(); }
  async addInitScript(fn, arg) { const src = scriptOf(fn, arg); this.initScripts.push(src); for (const p of this.pages) await p._send("Page.addScriptToEvaluateOnNewDocument", { source: src }); }
  // #485: context.setOffline(bool) — Playwright's shape; emulates offline on every page of the context (and pages opened later).
  async setOffline(offline) { this.offline = !!offline; for (const p of this.pages) await p._send("Network.enable").then(() => p._send("Network.emulateNetworkConditions", { offline: this.offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })); }
  async newPage() { const p = await Page._create(this); this.pages.push(p); if (this.offline) await this.setOffline(true); this.browser.pages.push(p); return p; }
}

// #485: a route pattern is the everything-glob (two stars, slash, star), an exact URL, or a glob where one star matches
// any run without a slash and two stars any run — the Playwright subset the QA scripts use. Routes are tried newest
// first; a route whose pattern does not match falls through to the next.
function checkPattern(pattern) { if (typeof pattern !== "string" || !pattern) throw new Error("cdp-browser: a route pattern must be a non-empty string (got " + JSON.stringify(pattern) + ")"); }
function patternMatcher(pattern) {
  if (pattern === "**/*") return function () { return true; };
  if (!/[*?]/.test(pattern)) return function (u) { return u === pattern || u.split("?")[0] === pattern; };
  const src = pattern.split("**").map(function (part) {
    return part.split("*").map(function (lit) { return lit.replace(/[.+^${}()|[\]\\?]/g, "\\$&"); }).join("[^/]*");
  }).join(".*");
  const re = new RegExp("^" + src + "$");
  return function (u) { return re.test(u); };
}
function scriptOf(fn, arg) { return typeof fn === "function" ? "(" + fn + ")(" + (arg === undefined ? "" : JSON.stringify(arg)) + ")" : String(fn); }

// ── Page ────────────────────────────────────────────────────────────────────────────────────────
class Page {
  static async _create(ctx) {
    const conn = ctx.browser.conn;
    // Each page gets its OWN window, so every page stays visible like Playwright's headless shell. A background TAB is
    // document-hidden under --headless=new and runs no animation frames, and Blink queues a <dialog>'s close event there:
    // the designer's Publish dialog never closed once the test opened a second page (measured 2026-09-27).
    const t = await conn.send("Target.createTarget", { url: "about:blank", newWindow: true });
    const a = await conn.send("Target.attachToTarget", { targetId: t.targetId, flatten: true });
    const page = new Page(ctx, t.targetId, a.sessionId);
    await page._init();
    return page;
  }
  constructor(ctx, targetId, sessionId) {
    this.ctx = ctx; this.conn = ctx.browser.conn; this.targetId = targetId; this.sessionId = sessionId;
    this.routes = []; this.listeners = { pageerror: [], dialog: [], download: [], console: [], request: [] }; this.intercepting = false;
  }
  _send(method, params) { return this.conn.send(method, params, this.sessionId); }
  _on(method, fn) { return this.conn.on(this.sessionId, method, fn); }
  async _init() {
    this._on("Runtime.exceptionThrown", p => {
      const d = p.exceptionDetails || {}, ex = d.exception || {};
      const text = String(ex.description || ex.value || d.text || "page error").split("\n")[0].replace(/^Uncaught (\(in promise\) )?/, "");
      this._emit("pageerror", new Error(text.replace(/^[A-Za-z]*Error: /, "")));
    });
    // #485: page.on("console") as Playwright shapes it — {type(), text()} — the audio QA scripts read the ambience log.
    this._on("Runtime.consoleAPICalled", p => { const type = p.type === "warning" ? "warning" : p.type, text = (p.args || []).map(a => a.value !== undefined ? (typeof a.value === "string" ? a.value : JSON.stringify(a.value)) : (a.description || a.type)).join(" "); this._emit("console", { type: () => type, text: () => text }); });
    // Mirror Playwright: with no listener a beforeunload is ACCEPTED (so reload/goto proceed) and every other dialog dismissed.
    this._on("Page.javascriptDialogOpening", p => { const d = new Dialog(this, p); if (!this._emit("dialog", d)) (p.type === "beforeunload" ? d.accept() : d.dismiss()).catch(() => {}); });
    this._on("Fetch.requestPaused", p => this._request(p));
    if (DEBUG) {
      this._on("Runtime.consoleAPICalled", p => console.error("[cdp " + this.targetId.slice(0, 6) + "] console." + p.type + ": " + (p.args || []).map(a => a.value !== undefined ? JSON.stringify(a.value) : a.description || a.type).join(" ").slice(0, 300)));
      this._on("Page.javascriptDialogOpening", p => console.error("[cdp " + this.targetId.slice(0, 6) + "] dialog " + p.type + ": " + p.message));
    }
    await this._send("Page.enable"); await this._send("Runtime.enable");
    const v = this.ctx.opts.viewport; if (v) await this.setViewportSize(v);
    for (const src of this.ctx.initScripts) await this._send("Page.addScriptToEvaluateOnNewDocument", { source: src });
    await this._interceptRequests();
  }
  async _interceptRequests() {
    if (this.intercepting || (!this.routes.length && !this.ctx.routes.length)) return;
    this.intercepting = true;
    await this._send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });
  }
  _request(p) {
    const route = new Route(this, p), headers = lowerKeys(p.request.headers || {});
    if (DEBUG) console.error("[cdp " + this.targetId.slice(0, 6) + "] → " + p.request.method + " " + p.request.url.slice(0, 160) + (p.request.hasPostData ? " (body " + (p.request.postData != null ? "inline" : p.request.postDataEntries ? "entries" : "NOT INCLUDED") + ")" : ""));
    // Mirror Playwright: a CORS preflight never reaches the handler; it is answered as permitted.
    if (p.request.method === "OPTIONS" && headers["access-control-request-method"]) {
      const h = [{ name: "Access-Control-Allow-Origin", value: headers.origin || "*" }, { name: "Access-Control-Allow-Methods", value: headers["access-control-request-method"] },
        { name: "Access-Control-Allow-Credentials", value: "true" }];
      if (headers["access-control-request-headers"]) h.push({ name: "Access-Control-Allow-Headers", value: headers["access-control-request-headers"] });
      route._settle("Fetch.fulfillRequest", { requestId: p.requestId, responseCode: 204, responseHeaders: h, body: "" }).catch(e => console.error("[cdp-browser] preflight reply failed: " + e.message));
      return;
    }
    this._emit("request", { url: () => p.request.url, method: () => p.request.method });/* #485: page.on("request") — only while intercepting (a route is set), which is when the QA scripts listen */
    const r = this.routes.concat(this.ctx.routes).filter(function (x) { return x.match(p.request.url); })[0];
    if (!r) { route.continue().catch(e => console.error("[cdp-browser] continue failed: " + e.message)); return; }
    Promise.resolve().then(() => r.handler(route)).catch(e => { console.error("[cdp-browser] route handler threw: " + (e && e.stack || e)); route.abort().catch(() => {}); });
  }
  _emit(name, value) { const l = this.listeners[name]; if (!l.length) return false; l.slice().forEach(e => { if (e.once) l.splice(l.indexOf(e), 1); e.fn(value); }); return true; }
  _download(d) { if (!this._emit("download", d)) console.warn("[cdp-browser] download with no listener: " + d.suggestedFilename()); }
  on(name, fn) { this._listen(name, fn, false); return this; }
  once(name, fn) { this._listen(name, fn, true); return this; }
  _listen(name, fn, once) { if (!this.listeners[name]) throw new Error("cdp-browser: event '" + name + "' is not supported"); if (name === "download") this.ctx.browser._downloads().catch(e => console.error(e)); this.listeners[name].push({ fn: fn, once: once }); }
  async waitForEvent(name, opts) {
    if (name === "download") await this.ctx.browser._downloads();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("waitForEvent('" + name + "') timed out after " + ((opts && opts.timeout) || TIMEOUT) + "ms")), (opts && opts.timeout) || TIMEOUT);
      this._listen(name, v => { clearTimeout(timer); resolve(v); }, true);
    });
  }
  async route(pattern, handler) { checkPattern(pattern); this.routes.unshift({ handler: handler, match: patternMatcher(pattern) }); await this._interceptRequests(); }
  async addInitScript(fn, arg) { await this._send("Page.addScriptToEvaluateOnNewDocument", { source: scriptOf(fn, arg) }); }
  async _navigated(start, what) {
    let off, timer;
    const loaded = new Promise((resolve, reject) => { off = this._on("Page.loadEventFired", resolve); timer = setTimeout(() => reject(new Error(what + " timed out after " + TIMEOUT + "ms")), TIMEOUT); });
    try { const r = await start(); if (r && r.errorText) throw new Error(what + " failed: " + r.errorText); await loaded; }
    finally { off(); clearTimeout(timer); }
  }
  async goto(url) { await this._navigated(() => this._send("Page.navigate", { url: url }), "goto(" + url + ")"); }
  async reload() { await this._navigated(() => this._send("Page.reload", {}), "reload()"); }
  async bringToFront() { await this._send("Page.bringToFront"); }
  async setViewportSize(v) { await this._send("Emulation.setDeviceMetricsOverride", { width: v.width, height: v.height, deviceScaleFactor: v.deviceScaleFactor || 1, mobile: false }); }/* deviceScaleFactor: an optional 2 for the guide's screenshots (dev/shoot-beta-guide.js) */
  async screenshot(opts) {
    opts = opts || {};
    const params = { format: "png" };
    if (opts.fullPage) { const m = await this._send("Page.getLayoutMetrics"); const s = m.cssContentSize || m.contentSize; params.captureBeyondViewport = true; params.clip = { x: 0, y: 0, width: Math.ceil(s.width), height: Math.ceil(s.height), scale: 1 }; }
    const r = await this._send("Page.captureScreenshot", params), buf = Buffer.from(r.data, "base64");
    if (opts.path) { fs.mkdirSync(path.dirname(opts.path), { recursive: true }); fs.writeFileSync(opts.path, buf); }
    return buf;
  }
  async _eval(expression, userGesture) {
    const r = await this._send("Runtime.evaluate", { expression: expression, awaitPromise: true, returnByValue: true, userGesture: !!userGesture });
    if (r.exceptionDetails) { const ex = r.exceptionDetails.exception || {}; throw new Error("page threw: " + String(ex.description || ex.value || r.exceptionDetails.text).split("\n")[0]); }
    return r.result.value;
  }
  async evaluate(fn, arg) { return this._eval(typeof fn === "function" ? "(" + fn + ")(" + (arg === undefined ? "" : JSON.stringify(arg)) + ")" : String(fn)); }
  async waitForFunction(fn, arg, opts) {
    const t = (opts && opts.timeout) || TIMEOUT, until = Date.now() + t;
    const expr = typeof fn === "function" ? "(" + fn + ")(" + (arg === undefined ? "" : JSON.stringify(arg)) + ")" : String(fn);
    for (;;) {
      let v; try { v = await this._eval(expr); } catch (e) { v = false; if (Date.now() > until) throw e; }
      if (v) return v;
      if (Date.now() > until) throw new Error("waitForFunction timed out after " + t + "ms: " + expr.slice(0, 160));
      await sleep(30);
    }
  }
  async waitForSelector(selector, opts) {
    const state = (opts && opts.state) || "visible", t = (opts && opts.timeout) || TIMEOUT, until = Date.now() + t;
    const q = JSON.stringify({ kind: "css", sel: selector, nth: null });
    const probe = "(function(){var els=(" + RESOLVE + ")(" + q + ");var v=els.filter(" + VISIBLE + ");return " +
      ({ attached: "els.length>0", visible: "v.length>0", hidden: "v.length===0", detached: "els.length===0" })[state] + ";})()";
    if (!/^(attached|visible|hidden|detached)$/.test(state)) throw new Error("cdp-browser: waitForSelector state " + state + " is not supported");
    for (;;) {
      if (await this._eval(probe)) return state === "visible" || state === "attached" ? this.locator(selector) : null;
      if (Date.now() > until) throw new Error("waitForSelector('" + selector + "', " + state + ") timed out after " + t + "ms");
      await sleep(30);
    }
  }
  async waitForTimeout(ms) { await sleep(ms); }
  locator(selector) { return new Locator(this, { kind: "css", sel: selector, nth: null }); }
  getByRole(role, opts) {
    if (role !== "button") throw new Error("cdp-browser: getByRole supports 'button' only");
    const name = opts && opts.name;
    return new Locator(this, { kind: "role", role: role, name: name instanceof RegExp ? { source: name.source, flags: name.flags } : name == null ? null : String(name), nth: null });
  }
}

function lowerKeys(h) { const o = {}; Object.keys(h).forEach(k => { o[k.toLowerCase()] = h[k]; }); return o; }

// Page-side helpers, serialised into each probe. VISIBLE is Playwright's rule: a non-empty box and not visibility:hidden.
const VISIBLE = "function(el){if(!el||!el.isConnected)return false;var s=getComputedStyle(el);if(s.visibility==='hidden'||s.visibility==='collapse')return false;var r=el.getBoundingClientRect();return r.width>0&&r.height>0;}";
// #647: a page's script can run — and a test's readiness signal fire — before the document's stylesheets have applied
// (satellite.css @imports website/themes.css; the import lands ~20 ms after the script that showed the element). A box
// measured in that unstyled layout is stale the moment the sheets apply, and the mouse events land where the element
// was: the #615 signup flake (4 of 9 under contention) and the #501 Shop button flake before it. SETTLED resolves once
// every <link rel=stylesheet> has its sheet (or its fetch has ended — a 404 never settles otherwise), every @import has
// its styleSheet, and two animation frames have passed; it gives up after 3 s so a page that never settles still acts.
const SETTLED = "function(){return new Promise(function(done){var t0=Date.now();" +
  "function ended(url){try{return performance.getEntriesByName(url).length>0;}catch(e){return true;}}" +
  // A link's sheet exists once its own bytes parse, but joins document.styleSheets only when its @imports have landed: a
  // parsed sheet that is not yet in document.styleSheets is pending (the body-link proof shape).
  "function applied(){var links=document.querySelectorAll('link[rel~=stylesheet]');for(var i=0;i<links.length;i++){var l=links[i];if(l.disabled||(l.media&&l.media!=='all'&&l.media!=='screen'))continue;if(!l.sheet){if(!ended(l.href))return false;continue;}if(Array.prototype.indexOf.call(document.styleSheets,l.sheet)<0)return false;}" +
  // Chrome hands an @import rule a styleSheet object BEFORE the import has loaded (empty until then), so "no styleSheet" never
  // says pending: an import is pending while its sheet has no rules yet AND its fetch has not ended.
  "var sheets=document.styleSheets;for(var j=0;j<sheets.length;j++){var rules;try{rules=sheets[j].cssRules;}catch(e){continue;}if(!rules)continue;for(var k=0;k<rules.length;k++){var r=rules[k];if(r.type!==3)continue;var s=r.styleSheet,empty;try{empty=!s||!s.cssRules||s.cssRules.length===0;}catch(e3){empty=false;}if(!empty)continue;var u;try{u=new URL(r.href,sheets[j].href||location.href).href;}catch(e2){u=r.href;}if(!ended(u))return false;}}return true;}" +
  "function tick(){if(applied()||Date.now()-t0>3000){requestAnimationFrame(function(){requestAnimationFrame(function(){done(applied());});});}else setTimeout(tick,15);}tick();});}";
const RESOLVE = "function(q){var els;if(q.kind==='css'){els=Array.prototype.slice.call(document.querySelectorAll(q.sel));}else{" +
  "var vis=" + VISIBLE + ";els=Array.prototype.slice.call(document.querySelectorAll('button,[role=button],input[type=button],input[type=submit],input[type=reset]')).filter(vis).filter(function(el){" +
  "if(q.name==null)return true;var n=(el.getAttribute('aria-label')||el.textContent||el.value||el.title||'').replace(/\\s+/g,' ').trim();" +
  "return typeof q.name==='string'?n.indexOf(q.name)>=0:new RegExp(q.name.source,q.name.flags).test(n);});}" +
  "return q.nth==null?els:q.nth<0?els.slice(q.nth).slice(0,1):els.slice(q.nth,q.nth+1);}";

class Locator {
  constructor(page, q) { this.page = page; this.q = q; }
  _desc() { return (this.q.kind === "css" ? "locator('" + this.q.sel + "')" : "getByRole('" + this.q.role + "', " + JSON.stringify(this.q.name) + ")") + (this.q.nth == null ? "" : ".nth(" + this.q.nth + ")"); }
  nth(i) { return new Locator(this.page, Object.assign({}, this.q, { nth: i })); }
  first() { return this.nth(0); }
  last() { return this.nth(-1); }
  _expr(body) { return "(function(){var els=(" + RESOLVE + ")(" + JSON.stringify(this.q) + "),vis=" + VISIBLE + ";" + body + "})()"; }
  async count() { return this.page._eval(this._expr("return els.length;")); }
  async allTextContents() { return this.page._eval(this._expr("return els.map(function(e){return e.textContent;});")); }
  async isHidden() { return this.page._eval(this._expr("return !(els.length===1?vis(els[0]):els.some(vis));")); }
  async isVisible() { return !(await this.isHidden()); }
  // One element, waited for (attached; plus visible and enabled for actions) — strict like Playwright: more than one match throws.
  async _one(body, needs, userGesture) {
    const until = Date.now() + TIMEOUT;
    const probe = this._expr("if(els.length>1)return {strict:els.length};var el=els[0];if(!el)return {wait:'attached'};" +
      (needs.visible ? "if(!vis(el))return {wait:'visible'};" : "") + (needs.enabled ? "if(el.disabled)return {wait:'enabled'};" : "") + "return {ok:(function(el){" + body + "})(el)};");
    let last = "attached";
    for (;;) {
      const r = await this.page._eval(probe, userGesture);
      if (r && r.strict) throw new Error(this._desc() + ": strict mode violation — resolved to " + r.strict + " elements");
      if (r && "ok" in r) return r.ok;
      last = r && r.wait || last;
      if (Date.now() > until) throw new Error(this._desc() + ": timed out after " + TIMEOUT + "ms waiting for the element to be " + last);
      await sleep(30);
    }
  }
  /* #485: a REAL click — scrolled into view, then CDP mouse events at the element's centre — so the page sees pointerdown/
     mousedown/mouseup/click as a trusted user gesture (Chrome's autoplay policy and the ambience "tap to start" gate accept
     nothing less; the in-page el.click() under userGesture did not satisfy them). An element with no box (display:none
     children of a visible parent, a 0×0 anchor) falls back to el.click(). tap() is the touch twin; check() is Playwright's. */
  // The point a click or tap goes to: measured only after the stylesheets have applied (SETTLED, #647), and only once
  // the element itself is what sits at that point — a covered element is retried, then refused by name, never clicked blind.
  async _centre() {
    const until = Date.now() + TIMEOUT;
    let covered = "nothing";
    for (;;) {
      await this.page._eval("(" + SETTLED + ")()");
      // The box must hold still across two consecutive frames (a CSS transition — .rpanel animates its width for 200 ms
      // after a viewport switch — moves the target between the measure and the mouse events). Two seconds of patience,
      // then it acts anyway and says so: a perpetual animation must not hang a suite silently.
      const still = await this.page._eval(this._expr("var el=els[0];if(!el)return true;return new Promise(function(done){var last=null,t0=Date.now();function f(){var r=el.getBoundingClientRect();var now=[r.left,r.top,r.width,r.height].join();if(now===last){done(true);return;}last=now;if(Date.now()-t0>2000){done(false);return;}requestAnimationFrame(f);}requestAnimationFrame(f);});"));
      if (!still) console.error("cdp-browser: " + this._desc() + " was still moving after 2 s — acting on its current box");
      const b = await this._one("el.scrollIntoView({block:'center',inline:'center'});var r=el.getBoundingClientRect();var x=r.left+r.width/2,y=r.top+r.height/2;var h=document.elementFromPoint(x,y);" +
        "return {x:x,y:y,w:r.width,h:r.height,hit:!!h&&(h===el||el.contains(h)),at:h?h.tagName.toLowerCase()+(h.id?'#'+h.id:'')+(h.className&&typeof h.className==='string'?'.'+h.className.split(' ')[0]:''):'nothing'};", { visible: true, enabled: true });
      if (b.hit || !(b.w > 0 && b.h > 0)) return b;
      covered = b.at;
      if (Date.now() > until) throw new Error(this._desc() + ": its centre is covered by " + covered + " — the element would not receive the click");
      await sleep(50);
    }
  }
  async click() {
    const b = await this._centre();
    if (!(b.w > 0 && b.h > 0)) return this._one("el.click();return true;", { visible: true, enabled: true }, true);
    await this.page._send("Input.dispatchMouseEvent", { type: "mouseMoved", x: b.x, y: b.y });
    await this.page._send("Input.dispatchMouseEvent", { type: "mousePressed", x: b.x, y: b.y, button: "left", clickCount: 1 });
    await this.page._send("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x, y: b.y, button: "left", clickCount: 1 });
    return true;
  }
  async tap() {
    const b = await this._centre();
    await this.page._send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await this.page._send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: b.x, y: b.y }] });
    await this.page._send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    return true;
  }
  async check() { const on = await this._one("return !!el.checked;", {}); if (!on) await this.click(); return this._one("return !!el.checked;", {}); }
  fill(value) {
    return this._one("el.focus();if(el.isContentEditable)el.textContent=" + JSON.stringify(String(value)) + ";else el.value=" + JSON.stringify(String(value)) +
      ";el.dispatchEvent(new InputEvent('input',{bubbles:true,composed:true,inputType:'insertText',data:" + JSON.stringify(String(value)) + "}));return true;", { visible: true, enabled: true }, true);
  }
  // Single <select> only: pick the option by value, else by label; a disabled or missing option throws, like Playwright's wait-then-fail.
  async selectOption(value) {
    const v = JSON.stringify(String(value));
    const r = await this._one("if(el.tagName!=='SELECT')return {err:'not a <select>'};var o=Array.prototype.filter.call(el.options,function(o){return o.value===" + v + ";})[0]||Array.prototype.filter.call(el.options,function(o){return o.textContent.trim()===" + v + ";})[0];" +
      "if(!o)return {err:'no option '+" + v + "};if(o.disabled)return {err:'option '+" + v + "+' is disabled'};el.value=o.value;" +
      "el.dispatchEvent(new Event('input',{bubbles:true,composed:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return {ok:[o.value]};", { visible: true, enabled: true }, true);
    if (r.err) throw new Error(this._desc() + ".selectOption(" + v + "): " + r.err);
    return r.ok;
  }
  isDisabled() { return this._one("var c=el.closest&&el.parentElement&&el.parentElement.closest('select,optgroup,fieldset');return !!(el.disabled||(c&&c.disabled)||el.getAttribute('aria-disabled')==='true');", {}); }
  innerText() { return this._one("return el.innerText;", {}); }
  textContent() { return this._one("return el.textContent;", {}); }
  inputValue() { return this._one("return el.value;", {}); }
  getAttribute(name) { return this._one("return el.getAttribute(" + JSON.stringify(name) + ");", {}); }
  boundingBox() { return this._one("var r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};", {}); }
  async setInputFiles(files) {
    await this._one("return true;", {});
    const r = await this.page._send("Runtime.evaluate", { expression: this._expr("return els[0];"), returnByValue: false });
    if (!r.result || !r.result.objectId) throw new Error(this._desc() + ": no element for setInputFiles");
    await this.page._send("DOM.setFileInputFiles", { objectId: r.result.objectId, files: [].concat(files).map(f => path.resolve(f)) });
  }
}

class Route {
  constructor(page, p) { this.page = page; this.p = p; this.done = false; }
  request() {
    const r = this.p.request;
    const body = () => r.postData != null ? r.postData : r.postDataEntries ? Buffer.concat(r.postDataEntries.map(e => Buffer.from(e.bytes || "", "base64"))).toString("utf8") : null;
    return { url: () => r.url, method: () => r.method, headers: () => lowerKeys(r.headers || {}), postData: body, postDataJSON: () => { const b = body(); return b == null ? null : JSON.parse(b); } };
  }
  // A request the page already abandoned (navigation, closed fetch) can no longer be answered — Playwright treats that as benign.
  // So is a page that closed under it: its session is gone ("Session with given id not found" — a browser.close() while a
  // handler was still reading its file; --check proves it stays quiet).
  async _settle(method, params) {
    if (this.done) throw new Error("cdp-browser: route already handled: " + this.p.request.url);
    this.done = true;
    if (DEBUG) console.error("[cdp " + this.page.targetId.slice(0, 6) + "] ← " + (params.responseCode || params.errorReason || "continue") + " " + this.p.request.url.slice(0, 120));
    try { await this.page._send(method, params); }
    catch (e) { if (!/Invalid InterceptionId|Invalid state|No such request|closed|Session with given id not found/i.test(e.message)) throw e; }
  }
  fulfill(opts) {
    opts = opts || {};
    const h = Object.assign({}, opts.headers || {});
    if (opts.contentType) h["Content-Type"] = opts.contentType;
    // Mirror Playwright: a fulfilled cross-origin request is allowed through CORS.
    const origin = lowerKeys(this.p.request.headers || {}).origin;
    if (origin && origin !== new URL(this.p.request.url).origin && !Object.keys(h).some(k => k.toLowerCase() === "access-control-allow-origin")) {
      h["Access-Control-Allow-Origin"] = origin; h["Access-Control-Allow-Credentials"] = "true";
    }
    const body = opts.body == null ? Buffer.alloc(0) : Buffer.isBuffer(opts.body) ? opts.body : Buffer.from(String(opts.body));
    return this._settle("Fetch.fulfillRequest", { requestId: this.p.requestId, responseCode: opts.status || 200,
      responseHeaders: Object.keys(h).map(k => ({ name: k, value: String(h[k]) })), body: body.toString("base64") });
  }
  abort(reason) { return this._settle("Fetch.failRequest", { requestId: this.p.requestId, errorReason: reason || "Failed" }); }
  continue() { return this._settle("Fetch.continueRequest", { requestId: this.p.requestId }); }
}

class Dialog {
  constructor(page, p) { this.page = page; this.p = p; this.handled = false; }
  type() { return this.p.type; }
  message() { return this.p.message; }
  defaultValue() { return this.p.defaultPrompt || ""; }
  async accept(text) { if (this.handled) return; this.handled = true; await this.page._send("Page.handleJavaScriptDialog", text == null ? { accept: true } : { accept: true, promptText: String(text) }); }
  async dismiss() { if (this.handled) return; this.handled = true; await this.page._send("Page.handleJavaScriptDialog", { accept: false }); }
}

class Download {
  constructor(browser, p) { this.browser = browser; this.p = p; this.state = "inProgress"; this.waiters = []; Download.live.set(p.guid, this); }
  suggestedFilename() { return this.p.suggestedFilename; }
  url() { return this.p.url; }
  _progress(p) { if (p.state === "inProgress") return; this.state = p.state; Download.live.delete(this.p.guid); this.waiters.splice(0).forEach(w => w()); }
  async path() {
    if (this.state === "inProgress") await new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error("download did not finish within " + TIMEOUT + "ms")), TIMEOUT); this.waiters.push(() => { clearTimeout(t); resolve(); }); });
    if (this.state !== "completed") throw new Error("download " + this.state + ": " + this.p.suggestedFilename);
    return path.join(this.browser.downloadDir, this.p.guid);
  }
}
Download.live = new Map();

module.exports = { chromium: { launch: launch }, locateChrome: locateChrome, BrowserUnavailable: BrowserUnavailable, readPortFile: readPortFile };

// node dev/cdp-browser.js --check — prove this machine's Chrome is found AND launches AND evaluates a page. Both CI
// workflows run it before their sabotage steps: on a runner a missing or broken Chrome fails that step by name
// instead of skipping the browser guards on every push. (A contributor's machine may skip them, loudly.)
if (require.main === module) {
  (async () => {
    if (process.argv[2] !== "--check") { console.error("usage: node dev/cdp-browser.js --check"); process.exit(2); }
    const c = locateChrome();
    if (!c.path) throw new Error(c.why);
    const browser = await launch({ executablePath: c.path });
    try {
      const v = await browser.conn.send("Browser.getVersion");
      const page = await (await browser.newContext({})).newPage();
      const two = await page.evaluate(() => 1 + 1);
      if (two !== 2) throw new Error("page evaluation returned " + JSON.stringify(two));
      // The live dice draw with WebGL: a Chrome that gives this page no context fails HERE by name, not as a 45-second wait in a dice suite.
      const gl = await page.evaluate(() => { try { return !!document.createElement("canvas").getContext("webgl"); } catch (e) { return false; } });
      if (!gl) throw new Error("this Chrome gives a page no WebGL context (the live dice cannot start); see the --enable-unsafe-swiftshader note in launch()");
      // Teardown: a page that closes while a route handler is still answering. The late fulfill finds the page's session gone,
      // which is the page closing, not a failure (the F4 suite printed one stack per in-flight request when its browser closed).
      const lateCtx = await browser.newContext({}), routeErrs = [], origErr = console.error;
      let started, release, settled;
      const inFlight = new Promise(r => { started = r; }), gate = new Promise(r => { release = r; }), answered = new Promise(r => { settled = r; });
      await lateCtx.route("**/*", async route => { started(); await gate; try { await route.fulfill({ status: 200, contentType: "text/html", body: "<p>late</p>" }); } finally { settled(); } });
      const late = await lateCtx.newPage();
      late._send("Page.navigate", { url: "http://late.test/" }).catch(() => {});
      await inFlight;
      console.error = function () { const line = Array.prototype.join.call(arguments, " "); if (/route handler threw/.test(line)) routeErrs.push(line.split("\n")[0]); origErr.apply(console, arguments); };
      try {
        await browser.conn.send("Target.closeTarget", { targetId: late.targetId });
        // Only answer once the page's session is really GONE. Linux Chrome acknowledges the close before it detaches the
        // session, so an immediate fulfill raced ahead and succeeded — the proof passed with the fix removed (MISSED in CI,
        // c648a26). A platform whose dead session answers differently fails here by name instead of passing.
        let deadMsg = null;
        for (let i = 0; i < 100 && !deadMsg; i++) {
          const probe = late._send("Runtime.evaluate", { expression: "1" }); probe.catch(() => {});
          const r = await Promise.race([probe.then(() => null, e => e.message), sleep(500).then(() => null)]);
          if (r) deadMsg = r; else await sleep(50);
        }
        if (!deadMsg) throw new Error("the closed page's session never went away");
        if (!/Session with given id not found/.test(deadMsg)) throw new Error("a closed page's session answers \"" + deadMsg + "\" on this platform — teach Route._settle that benign case");
        release(); await answered; await sleep(100);
      }
      finally { console.error = origErr; }
      if (routeErrs.length) throw new Error("a page closed mid-request printed a route error: " + routeErrs[0]);
      // #647: a click reaches the element only after the document's stylesheets — @imports included — have applied. The
      // page's script shows the button at once; its stylesheet @imports a sheet the route serves 300 ms late, and that
      // sheet pushes the button 300 px down. A driver that measures the unstyled layout clicks at the old point: the
      // handler records where the button was when the click arrived, and the old point is the proof of the #615 flake.
      // Three page shapes. "body": the handler is attached BEFORE a stylesheet link that sits after it in the body — such
      // a sheet does not block rendering of what precedes it, so animation frames run and only the sheet check holds the
      // click; a driver that measures at once, or gives up at once, or counts a parsed-but-unapplied sheet as applied,
      // clicks at top≈0. "style": the same with an inline <style> @import — that sheet is in document.styleSheets from
      // the start, so only the import scan holds the click. "head": the real signup shape — a render-blocking link in the
      // head whose import is what moves the button.
      const HANDLER = "<script>window.clickedAt=null;window.clickMs=null;document.getElementById('b').addEventListener('click',function(){window.clickedAt=Math.round(this.getBoundingClientRect().top);window.clickMs=Math.round(performance.now()-(window.moveStart||0));});</script>";
      // "moving": no late stylesheet — the handler is attached and a 200 ms transition then carries a 4 px button from
      // 2000 px right of the origin back to it. Chrome hit-tests the probe and the mouse events against the same frame,
      // so a driver that clicks the box it just measured usually still lands — mid-flight, ~30 ms into the transition —
      // and misses only when the events straddle a frame (the runner-only flake). The contract is the arrival time: the
      // click reaches the button only once the box has stopped, at or after the transition's 200 ms.
      const SHAPES = {
        body: "<!doctype html><button id=b>b</button>" + HANDLER + "<link rel=stylesheet href=main.css><p>after the sheet</p>",
        style: "<!doctype html><button id=b>b</button>" + HANDLER + "<style>@import url('late-import.css');</style><p>after the sheet</p>",
        head: "<!doctype html><link rel=stylesheet href=main.css><button id=b>b</button>" + HANDLER,
        moving: "<!doctype html><style>#b{display:block;width:4px;height:4px;padding:0;border:0;margin:300px 0 0 0;transform:translateX(2000px);transition:transform .2s linear}#b.go{transform:none}</style><button id=b></button>" + HANDLER + "<script>var b=document.getElementById('b');void b.offsetWidth;window.moveStart=performance.now();b.classList.add('go');</script>"
      };
      const cssCtx = await browser.newContext({});
      await cssCtx.route("**/*", async route => {
        const u = new URL(route.request().url());
        if (u.pathname === "/late-import.css") { await sleep(300); return route.fulfill({ status: 200, contentType: "text/css", body: "body{padding-top:300px}" }); }
        if (u.pathname === "/main.css") return route.fulfill({ status: 200, contentType: "text/css", body: "@import url('late-import.css');button{display:block}" });
        return route.fulfill({ status: 200, contentType: "text/html", body: SHAPES[u.hostname.split(".")[0]] });
      });
      const tops = {};
      for (const shape of Object.keys(SHAPES)) {
        const cssPage = await cssCtx.newPage();
        cssPage._send("Page.navigate", { url: "http://" + shape + ".test/" }).catch(() => {});   /* no load wait: a suite's readiness signal is the element's existence */
        await cssPage.waitForFunction(() => !!document.getElementById("b"));
        await cssPage.locator("#b").click();
        const clickedAt = await cssPage.evaluate(() => window.clickedAt);
        if (clickedAt === null) throw new Error("[" + shape + " shape] the click never reached the button (dispatched where the " + (shape === "moving" ? "moving box was a moment earlier" : "unstyled layout had it") + ")");
        if (clickedAt < 300) throw new Error("[" + shape + " shape] the click reached the button at top=" + clickedAt + "px, before the late @import had applied (expected ≥300): the driver clicked an unstyled layout");
        if (shape === "moving") {
          const clickMs = await cssPage.evaluate(() => window.clickMs);
          if (clickMs < 200) throw new Error("[moving shape] the click arrived " + clickMs + " ms into a 200 ms transition — the box was still moving when the driver clicked it");
          tops.movingMs = clickMs;
        }
        tops[shape] = clickedAt;
      }
      console.log("cdp-browser --check: OK — " + v.product + " at " + c.path + " (a page closed mid-request stays quiet; a click waits for the stylesheets: body-link top=" + tops.body + "px, inline-import top=" + tops.style + "px, head-link top=" + tops.head + "px; and for a moving box to hold still: clicked " + tops.movingMs + " ms into a 200 ms transition)");
    } finally { await browser.close(); }
  })().catch(e => { console.error("cdp-browser --check: FAILED — " + (e && e.message || e)); process.exit(1); });
}
