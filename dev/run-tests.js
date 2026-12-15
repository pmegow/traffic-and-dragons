// run-tests.js — headless runner for the test.html suites (DEV TOOL, not loaded by index.html).
// Evals the REAL engine files in load order (via dev/load-engine.js — the canonical list,
// AUDIT_FABLE_07_16_2026 #18), then dev/engine-tests.js, and reports to the console.
// T&D vendor-patch tripwire (v1.322): the session-cache patch in vendor/piper/vits/vits-web.js
// is what keeps iOS Safari from being killed by per-sentence InferenceSession creation. A
// re-vendor that drops it resurrects the crash SILENTLY — fail the suite instead.
try {
  var _enforcement = require("./check-enforcement.js");
  var _enforcementProblems = _enforcement.realProblems(require("path").join(__dirname, ".."));
  if (_enforcementProblems.length) {
    console.error("VERIFICATION ENFORCEMENT CONTRACT FAILED:\n  - " + _enforcementProblems.join("\n  - "));
    process.exit(1);
  }
} catch (e) {
  console.error("VERIFICATION ENFORCEMENT CONTRACT FAILED: " + e.message);
  process.exit(1);
}
// #481 G8: every relative link in the LIVE contract docs (CLAUDE.md + DOC/contracts/*.md) lands — the file exists and a
// #fragment names a real heading or id. The #310 split had left 34 links resolving from the wrong folder and 13 dead anchors.
try {
  var _docLinks = require("./check-doc-links.js").brokenLinks(require("path").join(__dirname, ".."));
  if (_docLinks.length) {
    console.error("DOC LINKS CONTRACT FAILED:\n  - " + _docLinks.map(function (b) { return b.file + ":" + b.line + " → " + b.target + " — " + b.why; }).join("\n  - "));
    process.exit(1);
  }
} catch (e) {
  console.error("DOC LINKS CONTRACT FAILED: " + e.message);
  process.exit(1);
}
// #523: the storage-key table in DOC/contracts/sync.md is DERIVED from the root .js files by dev/storage-keys.js — a key
// added or renamed without `node dev/storage-keys.js --write` fails here, so the census never rots.
try {
  var _skOut = require("child_process").execFileSync(process.execPath, [require("path").join(__dirname, "storage-keys.js")], { cwd: require("path").join(__dirname, ".."), stdio: ["ignore", "pipe", "pipe"] }).toString("utf8").trim();
  console.log(_skOut);
} catch (e) {
  console.error("STORAGE KEYS CONTRACT FAILED: " + ((e.stderr && e.stderr.toString()) || e.message).trim());
  process.exit(1);
}
// #481 G9: CLAUDE.md's hand-copied facts are DERIVED — its script load order must equal index.html's <script src> order (the
// ENGINE MANIFEST CONTRACT's shape, for the doc), and a script-tag count written in the index.html row must be true.
try {
  var _docFacts = require("./check-doc-facts.js").allProblems(require("path").join(__dirname, ".."));
  if (_docFacts.length) { console.error("DOC FACTS CONTRACT FAILED:\n  - " + _docFacts.join("\n  - ")); process.exit(1); }
} catch (e) {
  console.error("DOC FACTS CONTRACT FAILED: " + e.message);
  process.exit(1);
}

// ── SHARED READERS FOR THE SOURCE-CONTRACT SECTION (audit G11, 2026-09-18) ──────────────────
// Every contract below does the same two things: read a repo file, and strip its comments before
// scanning it (several contracts DOCUMENT the bad spelling they forbid, so a raw scan would flag
// the fix itself). That had produced SEVENTEEN byte-identical copies of the stripper — with the
// same `var` names redeclared across blocks — and up to eight re-reads of one file per run.
// One stripper, one read-once cache. Every clause keeps its own message and its own failer; this
// changes nothing a contract asserts. The same extraction already exists in frozen-golden.js and
// latch-census.js; this section simply had not taken it.
var _rtFs = require("fs"), _rtPath = require("path"), _rtRoot = _rtPath.join(__dirname, "..");
/* ONE comment stripper for every source contract — a SCANNER, not two regexes (#599 (b5), review (b) 3: the regex pair stripped
   line comments first, so two ADJACENT block comments (close-star-slash followed by slash-star-open) lost the rest of their line
   and the orphaned opener then swallowed everything to the next closer — 26 regions, up to 107 lines, invisible to every
   contract). The scanner walks strings (with escapes), line and block comments, and regex literals (a slash after one of
   ( , = : [ ! & | ? { } ; an operator, or return/typeof/case/in/of/delete/void/throw/new/else/do opens one); a block
   comment becomes spaces so line structure holds. A line-comment marker inside a string or a regex is kept. */
function _stripComments(text) {
  var src = String(text), out = "", i = 0, n = src.length, c, q, p, d, cls, e2, seg;
  function prevSig(k) { var t = k - 1; while (t >= 0 && (src[t] === " " || src[t] === "\t" || src[t] === "\r" || src[t] === "\n")) t--; return t < 0 ? "" : src[t]; }
  function afterWord(k) { var t = k - 1; while (t >= 0 && (src[t] === " " || src[t] === "\t" || src[t] === "\r" || src[t] === "\n")) t--; var e = t; while (t >= 0 && /[A-Za-z_$]/.test(src[t])) t--; var w = src.slice(t + 1, e + 1);
    return w === "return" || w === "typeof" || w === "case" || w === "in" || w === "of" || w === "delete" || w === "void" || w === "throw" || w === "new" || w === "else" || w === "do"; }
  while (i < n) { c = src[i];
    if (c === "'" || c === '"') { q = c; out += c; i++; while (i < n && src[i] !== q && src[i] !== "\n") { if (src[i] === "\\") { out += src[i] + (src[i + 1] || ""); i += 2; continue; } out += src[i]; i++; } if (i < n && src[i] === q) { out += q; i++; } continue; }
    if (c === "/" && src[i + 1] === "/") { while (i < n && src[i] !== "\n") i++; continue; }
    if (c === "/" && src[i + 1] === "*") { e2 = src.indexOf("*/", i + 2); seg = e2 < 0 ? src.slice(i) : src.slice(i, e2 + 2); out += seg.replace(/[^\n]/g, " "); i = e2 < 0 ? n : e2 + 2; continue; }
    if (c === "/") { p = prevSig(i); if (p === "" || "(,=:[!&|?{};+-*%<>~^".indexOf(p) >= 0 || afterWord(i)) { out += c; i++; cls = false;
      while (i < n) { d = src[i]; if (d === "\\") { out += d + (src[i + 1] || ""); i += 2; continue; } if (d === "\n") break; out += d; i++; if (d === "[" && !cls) cls = true; else if (d === "]" && cls) cls = false; else if (d === "/" && !cls) break; }
      continue; } }
    out += c; i++; }
  return out;
}
/* the stripper's own proof, every run: adjacent block comments keep the code after them, a regex or a string holding a
   line-comment marker is kept, a real line comment goes */
(function () { var probe = "a();/*x*/" + "/*y*/ b();\nvar r=/\\/\\//;c(); // t\n'//s'", o = _stripComments(probe);
  if (o.indexOf("b();") < 0 || o.indexOf("c();") < 0 || o.indexOf("'//s'") < 0 || o.indexOf("// t") >= 0 || o.indexOf("/\\/\\//") < 0) { console.error("STRIP COMMENTS SELF-TEST FAILED: " + JSON.stringify(o)); process.exit(1); } })();
var _srcCache = {};
function _src(rel) {   // repo-relative path → file text, read at most once per process
  if (!Object.prototype.hasOwnProperty.call(_srcCache, rel)) _srcCache[rel] = _rtFs.readFileSync(_rtPath.join(_rtRoot, rel), "utf8");
  return _srcCache[rel];
}

// ── sw.js NETWORK-FIRST ALLOWLIST READER (audit G3, 2026-09-18) ─────────────────────────────
// Three contracts pin a satellite's presence in sw.js's network-first allowlist (VOICE LAB ⑥,
// HOME PAGE, CHARACTER EDITOR). Only ONE of them read the right thing. sw.js carries a PROSE
// ROSTER of the same satellite names in the comment directly above the regex, so a whole-file
// indexOf is satisfied by a comment mention — sabotage S3 proved that exact shape vacuous for
// the voice lab, and the two later contracts were written in the weak shape anyway. All three
// now go through here, which reads the REGEX LITERAL and nothing else.
// _swAllowlistRegex() returning null means the fetch handler's shape changed: callers must fail
// LOUDLY on that, never treat it as a pass (the G9 class).
function _swAllowlistRegex() {
  var m = _src("sw.js").match(/if\(\/([^\n]+?)\/\.test\(e\.request\.url\)\)/);
  return m ? m[1] : null;
}
function _swAllowlistHas(name) {
  var re = _swAllowlistRegex();
  return !!re && re.indexOf(name) >= 0;
}

try {
  var _fsV = require("fs"), _pathV = require("path");
  var _vits = _src("vendor/piper/vits/vits-web.js");
  if (_vits.indexOf("T&D PATCH") < 0 || _vits.indexOf("tndGetSession") < 0 || _vits.indexOf("tndPhonemize") < 0) {
    console.error("VENDOR PATCH MISSING: vendor/piper/vits/vits-web.js lost the T&D session-cache patch (re-vendored?) — reapply it (see the patch header it should carry).");
    process.exit(1);
  }
  // v1.335 additions (piper-audit): the r3 patch set must survive a re-vendor too.
  // ① download integrity — S() must reject non-OK responses (an HF error page cached to OPFS as
  //    the model is permanent, silent breakage);
  // ② same-origin phonemizer — tndLocate must resolve to the vendored TND_PHON_BASE, and the two
  //    phonemize assets must exist on disk (the CDN path silently breaks offline).
  if (_vits.indexOf("voice download failed: HTTP") < 0) {
    console.error("VENDOR PATCH MISSING: vits-web.js S() lost the non-OK download guard (T&D r3) — an HF error page would be cached to OPFS as a voice model, permanently.");
    process.exit(1);
  }
  if (_vits.indexOf("TND_PHON_BASE") < 0 || !_fsV.existsSync(_pathV.join(__dirname, "..", "vendor/piper/phonemize/piper_phonemize.wasm")) || !_fsV.existsSync(_pathV.join(__dirname, "..", "vendor/piper/phonemize/piper_phonemize.data"))) {
    console.error("VENDOR PATCH MISSING: same-origin phonemizer (T&D r3) — tndLocate must use TND_PHON_BASE and vendor/piper/phonemize/piper_phonemize.{wasm,data} must exist, or Piper silently depends on a CDN again.");
    process.exit(1);
  }
  // ③ rev parity — the ?tnd= query in tts.js is the ONLY delivery mechanism for a vits-web patch
  //    (permanent SW cache + immutable header, the v1.322/323 wasted-tries trap). A patched file
  //    whose TND_VITS_PATCH ran ahead of PIPER_RUNTIME_REV would never reach installed phones.
  // ④ dependency delivery (v1.336): the relative piper-DeOu3H9E import and the phonemize assets
  //    must carry the TND_DEP_REV query, and the import map must carry the ort ?tnd= rev — those
  //    URLs are the ONLY way a patch to a permanently-cached dependency reaches installed phones.
  if (_vits.indexOf("piper-DeOu3H9E.js?tnd=") < 0 || _vits.indexOf("TND_DEP_REV") < 0) {
    console.error("VENDOR PATCH MISSING: vits-web.js lost the TND_DEP_REV query on its dependency URLs (T&D r4) — a patched piper-DeOu3H9E.js/phonemize asset would never reach installed phones.");
    process.exit(1);
  }
  var _idx = _src("index.html");
  if (_idx.indexOf("ort.wasm.min.js?tnd=") < 0) {
    console.error("VENDOR PATCH MISSING: index.html import map lost the ?tnd= rev on ort.wasm.min.js — a patched ORT loader would never reach installed phones.");
    process.exit(1);
  }
  var _tts = _src("tts.js");
  var _revT = (_tts.match(/PIPER_RUNTIME_REV\s*=\s*"(r\d+)"/) || [])[1];
  var _revV = (_vits.match(/TND_VITS_PATCH\s*=\s*"(r\d+)"/) || [])[1];
  if (!_revT || !_revV || _revT !== _revV) {
    console.error("VENDOR REV MISMATCH: tts.js PIPER_RUNTIME_REV=" + _revT + " vs vits-web.js TND_VITS_PATCH=" + _revV + " — bump PIPER_RUNTIME_REV with every vendored vits-web change or the patch never reaches installed phones.");
    process.exit(1);
  }
  // ⑤ session recycle (T&D r8): the cross-turn wasm memory-ratchet guard — the vendored export
  //    AND the tts.js caller must both exist, or the iOS "9/50" tab-kill class quietly returns.
  if (_vits.indexOf("tndRecycleSession") < 0 || _tts.indexOf("tndRecycleSession") < 0) {
    console.error("VENDOR PATCH MISSING: session recycle (T&D r8) — vits-web.js must export tndRecycleSession and tts.js must call it between narrations, or cross-turn ORT memory growth resumes killing iOS tabs.");
    process.exit(1);
  }
  // ⑤b soak-harness rev lockstep (piper_test.html v0.2): the soak page imports vits-web with its
  //    own hardcoded ?tnd= rev. If it lags PIPER_RUNTIME_REV, the permanent SW piper-cache serves
  //    the soak a STALE runtime and the harness measures a build that no longer ships.
  var _spike = _src("piper_test.html");
  var _revS = (_spike.match(/vits-web\.js\?tnd=(r\d+)/) || [])[1];
  //    A MISSING anchor is worse than a lagging one and used to pass silently (audit G9): with no
  //    ?tnd= query the permanent SW piper-cache serves the soak whatever runtime it cached first,
  //    forever, and the harness measures a build that has not shipped for months. Fail on it, the
  //    way the neighbouring vendor clauses already fail on a missing match.
  if (!_revS) {
    console.error("SOAK REV ANCHOR MISSING: piper_test.html no longer imports vits-web with a ?tnd=r<N> query — the permanent SW piper-cache would pin the soak to a stale runtime forever and the lockstep check below cannot run. Restore the ?tnd= rev on the soak page's vits-web import.");
    process.exit(1);
  }
  if (_revS !== _revT) {
    console.error("SOAK REV LAG: piper_test.html imports vits-web ?tnd=" + _revS + " but tts.js PIPER_RUNTIME_REV=" + _revT + " — bump the soak page's import rev so the harness measures the shipped runtime.");
    process.exit(1);
  }
} catch (e) { console.error("VENDOR PATCH CHECK FAILED: " + e.message); process.exit(1); }

// ── NARRATION-PERSON RETIREMENT CONTRACT (#172, v1.605) ──────────────────────────────────
// Field report 2026-08-12: "the current campaign seems stuck in 3rd person." The multiplayer-exit
// correction (worldState.mpEnded) was retired by a TURN COUNTER in commitGmTurn — three turns after
// the demote, whether or not the GM had ever switched back. Miss that window and the correction was
// gone permanently, and single-player has no other end-of-prompt person instruction at all, so
// nothing could ever ask again. Retirement must be COMPLIANCE-boxed (personDriftDetect clears it
// when a response actually narrates in second person), never time-boxed.
// A SOURCE CONTRACT because the regression lives in commitGmTurn, which needs the DOM and cannot be
// driven headless — the behavioural half is the #172 engine tests.
try {
  var _gameN = _stripComments(_src("game.js"));   // strip comments: the fix DOCUMENTS the old counter
  if (/mpEnded\s*&&\s*\([^)]*turn[^)]*\)\s*>=/.test(_gameN) || /mpEnded\.turn\s*\)\s*>=\s*\d/.test(_gameN)) {
    console.error("NARRATION PERSON CONTRACT: game.js retires worldState.mpEnded on a TURN COUNT again. That is the #172 bug — a GM that has not switched back to second person loses the correction forever, and single-player carries no other person instruction. Retire it in personDriftDetect on observed compliance instead.");
    process.exit(1);
  }
  if (_gameN.indexOf("personDriftDetect(") < 0) {
    console.error("NARRATION PERSON CONTRACT: nothing calls personDriftDetect — the narration-person watcher is unwired, so third-person drift is undetectable again (#172).");
    process.exit(1);
  }
} catch (e) {
  console.error("NARRATION PERSON CONTRACT: could not verify game.js — " + (e && e.message));
  process.exit(1);
}

// ── #264 REVIEW-CALL WHITELIST CONTRACT (owner ruling 2026-08-28) ────────────────────────
// The two review-call sites MUST pass the whitelist and syncCharSheet MUST NOT — a future edit
// that drops the opts (or "helpfully" adds them to sheet sync) silently reopens the full
// 57-handler blast radius (or breaks sheet correction). Source contract because the failure is
// a one-argument deletion nothing behavioural exercises without a live model hallucinating.
try {
  var _rwGame = _src("game.js");
  var _rwFail = [];
  var _rwDefine = _rwGame.slice(_rwGame.indexOf("async function defineItemFromStory"), _rwGame.indexOf("async function suggestQuestCompletion"));
  var _rwSuggest = _rwGame.slice(_rwGame.indexOf("async function suggestQuestCompletion"), _rwGame.indexOf("function invDiffLines"));
  var _rwSync = _rwGame.slice(_rwGame.indexOf("async function syncCharSheet"));
  if (_rwDefine.indexOf("applyMuts(resp,{allow:REVIEW_CALL_TAGS})") < 0) _rwFail.push("defineItemFromStory no longer passes {allow:REVIEW_CALL_TAGS} — a Define hallucination can mutate anything again");
  if (_rwSuggest.indexOf("applyMuts(resp,{allow:REVIEW_CALL_TAGS})") < 0) _rwFail.push("suggestQuestCompletion no longer passes {allow:REVIEW_CALL_TAGS} — a review click can fire the arc-wall sweep again");
  if (_rwSync.indexOf("allow:REVIEW_CALL_TAGS") >= 0) _rwFail.push("syncCharSheet gained the whitelist — broad correction is its explicit job (owner ruling 2026-08-28)");
  if (_rwFail.length) {
    console.error("REVIEW-CALL WHITELIST CONTRACT BROKEN (#264):");
    _rwFail.forEach(function (m) { console.error("  - " + m); });
    process.exitCode = 1;
  } else console.log("[#264] review-call whitelist contract OK — both review sites gated, sheet sync ungated");
} catch (_rwE) { console.error("REVIEW-CALL WHITELIST CONTRACT could not run: " + (_rwE && _rwE.message)); process.exitCode = 1; }

// ── #405 MANUAL QA HEADER CONTRACT (2026-09-24) ──────────────────────────────────────────
// The dev/qa-*.js browser scripts run in NO runner and NO workflow (they need a local Chrome), so
// a behaviour whose only receipt is one of them is unenforced after its one manual run. Each
// declares that on its first line, so a reader never mistakes it for a gate; a new script without
// the header fails the build.
try {
  var _qaFiles = _rtFs.readdirSync(__dirname).filter(function (f) { return /^qa-.*\.js$/.test(f); });
  var _qaBad = _qaFiles.filter(function (f) { return !/^\/\/ MANUAL QA /.test(_rtFs.readFileSync(_rtPath.join(__dirname, f), "utf8")); });
  if (!_qaFiles.length) { console.error("MANUAL QA HEADER CONTRACT (#405): no dev/qa-*.js found — the scan is wrong"); process.exitCode = 1; }
  else if (_qaBad.length) { console.error("MANUAL QA HEADER CONTRACT BROKEN (#405): these browser scripts do not open with '// MANUAL QA': " + _qaBad.join(", ")); process.exitCode = 1; }
  else console.log("[#405] manual QA header contract OK — " + _qaFiles.length + " dev/qa-*.js scripts declare themselves manual");
} catch (_qaE) { console.error("MANUAL QA HEADER CONTRACT could not run: " + (_qaE && _qaE.message)); process.exitCode = 1; }

// ── TESTRUNS IGNORE CONTRACT (#481 G1, owner 2026-09-29) ─────────────────────────────────
// testRuns/ holds the owner's own play: fixtures of real campaigns, full prompts, mementos. The
// privacy ruling needs it ignored. The docs said it was for a month while only *.tnd was. A missing
// .git (a plain export) is a LOUD skip, never a pass.
try {
  var _tiRoot = _rtPath.join(__dirname, "..");
  if (!_rtFs.existsSync(_rtPath.join(_tiRoot, ".git"))) console.log("[#481 G1] TESTRUNS IGNORE CONTRACT SKIPPED — no .git here (a plain export); the ignore rule is unverified");
  else {
    var _tiR = require("child_process").spawnSync("git", ["check-ignore", "-q", "testRuns/fixtures/probe.json"], { cwd: _tiRoot });
    if (_tiR.status !== 0) { console.error("TESTRUNS IGNORE CONTRACT BROKEN (#481 G1): testRuns/ is not gitignored — the owner's own play is one `git add` from the repo and the Pages deploy"); process.exitCode = 1; }
    else console.log("[#481 G1] testRuns ignore contract OK — testRuns/ is gitignored");
  }
} catch (_tiE) { console.error("TESTRUNS IGNORE CONTRACT could not run: " + (_tiE && _tiE.message)); process.exitCode = 1; }

// ── IMAGE SRC CONTRACT (#481 F2, audit 2026-09-29) ───────────────────────────────────────
// A portrait string pasted into <img src='…'> unescaped let a crafted save close the attribute and add an event handler (the
// stored API key and session token one read away). Every <img> whose src is CONCATENATED goes through safeImgSrc (helpers.js);
// a raw one fails the build. Root *.js AND *.html are scanned (character_editor.html:224 was one).
try {
  var _isRoot = _rtPath.join(__dirname, ".."), _isBad = [], _isN = 0;
  _rtFs.readdirSync(_isRoot).filter(function (f) { return /\.(js|html)$/.test(f); }).forEach(function (f) {
    _rtFs.readFileSync(_rtPath.join(_isRoot, f), "utf8").split("\n").forEach(function (ln, li) {
      var re = /<img\b[^<>]*?\bsrc=(?:'"|"')\+\s*([A-Za-z_$][\w$]*)?/g, m;
      while ((m = re.exec(ln))) { _isN++; if (m[1] !== "safeImgSrc") _isBad.push(f + ":" + (li + 1)); }
    });
  });
  if (!_isN) { console.error("IMAGE SRC CONTRACT BROKEN (#481 F2): the scan found no concatenated <img> src at all — the pattern or the tree moved"); process.exitCode = 1; }
  else if (_isBad.length) { console.error("IMAGE SRC CONTRACT BROKEN (#481 F2): an <img> src is concatenated without safeImgSrc — " + _isBad.join(", ")); process.exitCode = 1; }
  else console.log("[#481 F2] image src contract OK — " + _isN + " concatenated <img> src sites, all through safeImgSrc");
} catch (_isE) { console.error("IMAGE SRC CONTRACT could not run: " + (_isE && _isE.message)); process.exitCode = 1; }

// ── REFUSAL COPY CONTRACT (#213, v1.698) ────────────────────────────
// The two W2 withhold toasts ship to PLAYERS (owner ruling 2026-08-22) and must say why in
// language a player owns. A SOURCE CONTRACT because the failure is silent: add a refusal reason
// in identity.js, forget its player sentence, and the toast quietly degrades to the generic
// fallback with nothing red anywhere. This asserts the registry and the code still agree.
try {
  var _rcSrc = _src("identity.js");
  var _rcApi = _src("api.js");
  var _rcCensus = require("./refusal-copy-census.js");
  global.__refusalCopyCensusForTests = _rcCensus;
  var _rcReport = _rcCensus.census(_rcSrc, _rcApi);
  if (!_rcReport.registry.length) {
    console.error("REFUSAL COPY CONTRACT: W2_REFUSAL_REASONS is gone from identity.js \u2014 the shipped-reason registry the coverage guard reads no longer exists (#213).");
    process.exitCode = 1;
  } else {
    if (_rcReport.registry.length < 20) {
      console.error("REFUSAL COPY CONTRACT: the shipped-reason registry shrank to " + _rcReport.registry.length + " entries \u2014 reasons deleted from the registry rather than from the code is how coverage goes quietly missing (#213).");
      process.exitCode = 1;
    }
    /* #275 merge (Lane E's clause exposed this): the census COMPUTES the unmapped-reason list and
       this contract never read it \u2014 a brand-new refusal reason with no player copy sailed through,
       the exact silent degrade #213 exists to catch. */
    if (_rcReport.missing && _rcReport.missing.length) {
      console.error("REFUSAL COPY CONTRACT: identity.js refuses with reason(s) the shipped registry does not carry \u2014 " + _rcReport.missing.join(" | ") + " (#213: add the reason to W2_REFUSAL_REASONS and its player sentence to W2_REFUSAL_COPY).");
      process.exitCode = 1;
    }
    if (!process.exitCode) console.log("[#213] refusal-copy census OK \u2014 " + _rcReport.registry.length + " registry rows, " + _rcReport.reasons.length + " shipped reasons, 0 unmapped");
  }
} catch (e) {
  console.error("REFUSAL COPY CONTRACT: could not verify identity.js/api.js \u2014 " + (e && e.message));
  process.exitCode = 1;
}

// ── TRANSCRIPT MUTATION SEAM CONTRACT (#177, v1.615) ─────────────────────────────────────
// Entry-4 ★: the compression memo keys on (array ref, length, last-entry ref, last-entry .x),
// so an in-place field edit on an OLD transcript entry is invisible to it — a mutation site
// that forgets to invalidate silently persists AND syncs a stale compressed blob. The fix is
// structural: state.js owns mutateTranscriptEntry(tr,i,fn), and every other shipped file is
// FORBIDDEN from writing transcript-entry fields directly. Known limit, stated honestly: an
// ALIASED write (var e=tr[i]; e.x=…) is invisible to this scan — the behavioural #177 engine
// tests are the deeper guard; this contract kills the greppable class.
try {
  var _fsT = require("fs"), _pathT = require("path");
  var _trRe = /transcript\[[^\]]*\]\s*\.\s*[A-Za-z_$][\w$]*\s*=[^=]/;
  // self-sabotage check: the clause must be ABLE to fail (a green guard that can't is worse than none)
  if (!_trRe.test('worldState.transcript[i].x = "boom";') || _trRe.test('if(a===transcript[i].x)b();')) {
    console.error("TRANSCRIPT SEAM CONTRACT: the scan regex no longer catches its own violation fixture — the clause is vacuous.");
    process.exit(1);
  }
  var _rootT = _pathT.join(__dirname, "..");
  _fsT.readdirSync(_rootT).forEach(function (f) {
    if (!/\.js$/.test(f) || f === "state.js") return;
    var body = _stripComments(_fsT.readFileSync(_pathT.join(_rootT, f), "utf8"));
    var m = body.match(_trRe);
    if (m) {
      console.error("TRANSCRIPT SEAM CONTRACT: " + f + " writes a transcript-entry field directly (“" + m[0].trim() + "”). Route it through mutateTranscriptEntry (state.js) so memo invalidation is owned by the seam — a bypassed write persists a stale compressed blob at BOTH the save and sync exits (#177).");
      process.exit(1);
    }
  });
  var _memT = _fsT.readFileSync(_pathT.join(_rootT, "memory.js"), "utf8");
  if (_memT.indexOf("#177 SANCTIONED SEAM BYPASS") < 0) {
    console.error("TRANSCRIPT SEAM CONTRACT: memory.js lost the '#177 SANCTIONED SEAM BYPASS' marker documenting the one sanctioned aliased write (the RAG lazy .e backfill). If the backfill moved or was rewired, update the seam docs and this contract together.");
    process.exit(1);
  }
} catch (e) {
  console.error("TRANSCRIPT SEAM CONTRACT: could not verify — " + (e && e.message));
  process.exit(1);
}

// ── VOICE-DELETION TRUTHFULNESS CONTRACT (v1.419) ────────────────────────────────────────
// Field-confirmed 2026-07-22 on iOS 18.7: pressing ✕ toasted "🗑 Deleted" and deleted nothing.
// The vendored remove() deletes via `(await dir.getFileHandle(n)).remove()` — a CHROME-ONLY File
// System Access extension — inside `try { } catch { console.error }`, so on Safari it threw,
// was swallowed, and resolved clean. Every delete this app ever performed on an iPhone was a
// no-op that reported success, and eviction inherited it: the loop believed the removal, dropped
// the voice's LRU stamp, and an unstamped id sorts OLDEST — so the next eviction re-picked the
// same phantom forever and the cap was permanently dead (13 voices, ~1GB, against a cap of 10).
//
// These are SOURCE CONTRACTS, not behavioural tests, and deliberately so: the code needs OPFS,
// which the headless harness has no way to provide, and the functions are private to the TTS
// IIFE. They pin the four specific regressions that produced the bug. Each one failing means the
// silent-no-op class is back.
try {
  var _tts = _src("tts.js");
  // Comments are stripped before matching. These functions DOCUMENT the bad call they replaced
  // ("was mod.remove(id) — the vendored path that swallows…"), so a naive scan flags the fix
  // itself. Caught by sabotage-testing the guard rather than by trusting it.
  var _evict = _stripComments((_tts.match(/async function _piperEvictExcess[\s\S]*?\n  \}\n/) || [""])[0]);
  var _del   = _stripComments((_tts.match(/function _piperDeleteVoice[\s\S]*?\n  \}\n/) || [""])[0]);
  var _rel   = _stripComments((_tts.match(/function releaseVoiceIfUnused[\s\S]*?\n  \}\n/) || [""])[0]);
  // ① NO deletion path may go back through the swallowing vendored remove(). v1.439 extended to
  //    releaseVoiceIfUnused — the one site the original contract didn't cover, and exactly where
  //    the class regressed (found by the entry-4 evidence pass).
  if (/mod\.remove\(/.test(_evict) || /mod\.remove\(/.test(_del) || /mod\.remove\(/.test(_rel)) {
    console.error("VOICE DELETE CONTRACT: a deletion path calls the vendored mod.remove(), which swallows every failure and resolves clean — on Safari that reports success while deleting nothing (v1.419/v1.439). Use _piperRemoveVoiceFiles.");
    process.exit(1);
  }
  // ② The primitive must use the STANDARD removeEntry, not the Chrome-only handle.remove().
  if (_tts.indexOf("removeEntry(") < 0) {
    console.error("VOICE DELETE CONTRACT: _piperRemoveVoiceFiles no longer uses removeEntry() — the Chrome-only FileSystemFileHandle.remove() is unimplemented in Safari and fails silently.");
    process.exit(1);
  }
  // ③ Automatic eviction must never take a voice someone is using. Harmless while deletion was a
  //    no-op; the moment deletion works, LRU age alone can take the narrator's or a companion's
  //    voice mid-drive, and recovery is a silent 60-130MB refetch inside predict().
  if (_evict.indexOf("_voiceAssignedTo") < 0) {
    console.error("VOICE DELETE CONTRACT: _piperEvictExcess no longer consults _voiceAssignedTo — automatic eviction could silently delete an assigned character/narrator voice (user call 2026-07-22).");
    process.exit(1);
  }
  // ④ A failed eviction must KEEP the LRU stamp. Deleting it was the other half of the ratchet.
  if (/catch\s*\([^)]*\)\s*\{[^}]*delete lru/.test(_evict)) {
    console.error("VOICE DELETE CONTRACT: _piperEvictExcess drops the LRU stamp on a FAILED eviction — an unstamped id sorts oldest and gets re-picked forever, which is what permanently disabled the cap.");
    process.exit(1);
  }
  // ⑤ The slot list must render every resident voice. Capping the loop at PIPER_VOICE_CAP is why
  //    3 of 13 voices were counted in the header but had no ✕ to press.
  //    Pin the PROPERTY, not one spelling of the regression (audit G15, 2026-09-18): this used to
  //    be a negative regex for the exact v1.419 source text `for (i = 0; i < PIPER_VOICE_CAP; i++)`,
  //    so ANY other way of writing the same cap walked straight past it. tts.js is outside the
  //    DOM-free harness, so this clause is the only guard the row count has.
  var _slots = _stripComments((_tts.match(/function _renderPiperSlots\(\)[\s\S]*?\n  \}\n/) || [""])[0]);
  if (!_slots) {
    console.error("VOICE DELETE CONTRACT: _renderPiperSlots not found — the slot renderer's anchor moved; re-verify clause ⑤ by hand.");
    process.exit(1);
  }
  if (_slots.indexOf("Math.max(PIPER_VOICE_CAP, ids.length)") < 0 || !/for \(i = 0; i < rows; i\+\+\)/.test(_slots)) {
    console.error("VOICE DELETE CONTRACT: _renderPiperSlots no longer bounds its row loop by `rows = Math.max(PIPER_VOICE_CAP, ids.length)` — over-cap voices become invisible and undeletable (v1.419), counted in the header with no ✕ to press.");
    process.exit(1);
  }
  // ⑥ #95 speaker casting: a voiceId may now carry a "#<speaker>" suffix, but OPFS and the LRU
  //    know only BASE model ids. If any deletion decision compared composites, five characters
  //    cast on …#204/#611/#88 would each read as "unassigned" against the base id the LRU holds —
  //    so releasing one voice would delete the ONE model file all five speak through, mid-drive,
  //    recovered only by a silent 60-130MB refetch inside a read. Same class as ③, one level of
  //    indirection deeper, and equally invisible until it costs a user their voices.
  var _assign = _stripComments((_tts.match(/function _voiceAssignedTo\([\s\S]*?\n  \}\n/) || [""])[0]);
  if (!_assign) {
    console.error("VOICE DELETE CONTRACT: _voiceAssignedTo not found — the protection layer's anchor moved; re-verify clauses ③ and ⑥ by hand.");
    process.exit(1);
  }
  if (_assign.indexOf("voiceBaseId") < 0) {
    console.error("VOICE DELETE CONTRACT: _voiceAssignedTo compares voice ids without voiceBaseId — a character cast on '<model>#204' would not protect <model>, and eviction/release could delete the model file every speaker of it depends on (#95, the F11 class).");
    process.exit(1);
  }
  if (_rel.indexOf("voiceBaseId") < 0) {
    console.error("VOICE DELETE CONTRACT: releaseVoiceIfUnused does not normalize through voiceBaseId — reassigning a character off '<model>#204' would look up a composite the LRU/OPFS never held, or free a model other speakers still use (#95).");
    process.exit(1);
  }
  if (_evict.indexOf("voiceBaseId") < 0) {
    console.error("VOICE DELETE CONTRACT: _piperEvictExcess does not normalize through voiceBaseId — a composite keepId protects nothing, so the cap can evict the voice just downloaded (#95).");
    process.exit(1);
  }
  // ⑦ #95: ONE helper, used everywhere. A scattered split("#") is how a base/composite mismatch
  //    creeps back into a single call site nobody re-audits. v1.462 (Fable review entry 7): the
  //    net also catches indexOf and single-quoted variants — the old regex only saw the exact
  //    double-quoted split/lastIndexOf spellings, so a dodge-by-spelling passed silently.
  var _splits = (_stripComments(_tts).match(/\.split\(["']#["']\)|lastIndexOf\(["']#["']\)|(?:[^t]|^)indexOf\(["']#["']\)/g) || []).length;
  if (_splits > 2) {
    console.error("VOICE DELETE CONTRACT: tts.js takes voice ids apart on '#' in more than the two sanctioned places (voiceBaseId/voiceSpeaker) — every protection/eviction/download decision must normalize through the ONE helper (#95 spec R1).");
    process.exit(1);
  }
  // ⑧ #95 (S2): the LOCAL read path must strip the speaker before the engine sees it. vits-web has
  //    no speaker surface, so a composite reaching predict()/download() is an unknown PATH_MAP key —
  //    a failed 60-130MB fetch inside a live read. (The SERVER path passes it through on purpose.)
  var _spk = (_tts.match(/async function _speakPiper\([\s\S]*?\n  \}\n/) || [""])[0];
  if (!/voiceId = _localVoiceId\(voiceId\)/.test(_spk) || !/uVoice = _localVoiceId\(/.test(_spk)) {
    console.error("VOICE DELETE CONTRACT: _speakPiper no longer strips speaker suffixes (_localVoiceId) from its passage voice AND its per-unit speaker map — local Piper cannot select a speaker, so the composite id reaches predict()/download() as an unknown model (#95 S2).");
    process.exit(1);
  }
  // ⑨ #95 (S5): both voice pickers must offer the starred cast, or an assigned speaker voice is
  //    unreachable without hand-editing localStorage. ui-character-voice.js (#629: the control shared by the sheet
  //    and the wizard) is not loaded by the DOM-free engine harness, so its half is pinned here.
  var _sheets = _stripComments(_src("ui-character-voice.js"));
  if (_sheets.indexOf("starOptionsHtml") < 0) {
    console.error("VOICE DELETE CONTRACT: the character voice control (ui-character-voice.js) no longer renders the ★ Cast voices optgroup — a starred speaker voice becomes unassignable from the character sheet (#95 S5).");
    process.exit(1);
  }
} catch (e) { console.error("VOICE DELETE CONTRACT CHECK FAILED: " + e.message); process.exit(1); }

// ── #144A ARCHIVE CARRY CONTRACT (drift pass order 1, 2026-08-08) ────────────────────────
// NPC knowledge was the ONE memory tier evicting canon to the void (83 facts destroyed
// t1265→t1549, longitudinally proven). The engine tests pin the archive behavior; these
// clauses pin the surfaces the DOM-free harness cannot execute: the .tnd import whitelist
// (ui-files.js) and the no-bare-shift discipline at the write sites.
try {
  var _failAC = function (msg) { console.error("#144A ARCHIVE CARRY CONTRACT: " + msg); process.exit(1); };
  var _ufAC = _src("ui-files.js");
  var _stAC = _src("state.js");
  // #423 (v1.953): the import BODY moved verbatim from ui-files.js importSave into state.js
  // importSaveData (its engine half) so the two-account import case is engine-testable; the
  // shell only reads the file and refreshes the DOM. This clause follows the body to its home.
  var _impAC = _stAC.slice(_stAC.indexOf("function importSaveData("), _stAC.indexOf("function updateCampMeta("));
  if (_impAC.length < 100) _failAC("importSaveData is gone from state.js — the .tnd import body has no engine home");
  // ① the import carries the FULL archive — and does so BY REGISTRY, never by hand-copied key
  //   list. This clause used to repeat the whitelist verbatim, which is exactly why the loss
  //   shipped green four times (the test and the code drifted together). JP0-5: the import must
  //   route through archiveRebuild, the import body must hold NO archive key list of its own, and
  //   the registry in state.js must still cover every category (round-trip behavior, unknown-key
  //   carry and per-consumer agreement are proven by the engine suite's "memory.archive key
  //   registry (JP0-5)" section).
  if (!/archive:archiveRebuild\(mm\.archive\)/.test(_impAC))
    _failAC("the .tnd import no longer rebuilds its archive through archiveRebuild — a hand-rolled rebuild is how this key list dropped a category four separate times");
  if (/mm\.archive\.[A-Za-z_$]/.test(_impAC) || /mm\.archive\.[A-Za-z_$]/.test(_ufAC))
    _failAC("the .tnd import enumerates archive categories by hand again (mm.archive.<key>) — the registry in state.js is the only list");
  var _regAC = (_stAC.match(/var MEMORY_ARCHIVE_KEYS=(\[[^\]]*\]);/) || [])[1];
  if (!_regAC) _failAC("MEMORY_ARCHIVE_KEYS is gone from state.js — there is no registry to derive from");
  var _keysAC = JSON.parse(_regAC);
  var _needAC = ["lore", "decisions", "chapters", "superseded", "coreMemories", "expiredSchedules", "npcKnowledge", "npcEvents", "retconPins", "locationStates", "futureEvents", "npcForgotten", "identityMerges", "identityQuarantines", "relDowngrades", "npcDeathCorrections"];/* every category a shipped writer produces; #168 W6 receipts + merge pre-images + the #169 death-retraction pre-images all live in here */
  for (var _kAC = 0; _kAC < _needAC.length; _kAC++) {
    if (_keysAC.indexOf(_needAC[_kAC]) < 0)
      _failAC("MEMORY_ARCHIVE_KEYS dropped archive." + _needAC[_kAC] + " — it loses its blank-shape default and its array guard (carry-unknown still saves the DATA, which is the point of the carry)");
  }
  // ② every consumer derives from the registry — a site that re-grows its own list is the class.
  if (!/archive:blankArchive\(\)/.test(_stAC)) _failAC("blankMemory no longer builds its archive from the registry");
  if (!/memory\.archive=archiveHeal\(memory\.archive\)/.test(_stAC)) _failAC("healMemory no longer heals its archive through the registry");
  var _mmAC = _src("memory.js");
  if (!/function memArchive\(\)\{memory\.archive=archiveHeal\(memory\.archive\);/.test(_mmAC))
    _failAC("memArchive no longer lazy-inits through the registry — it had its own drifted list before JP0-5");
  // ③ the carry is the actual class-closer: archiveRebuild must pass unregistered categories
  //   through rather than filtering to the known set.
  var _arAC = (_stAC.match(/function archiveRebuild\([\s\S]*?\n\}/) || [""])[0];
  if (!_arAC) _failAC("archiveRebuild is gone from state.js");
  if (_arAC.indexOf("else out[k]=src[k];") < 0)
    _failAC("archiveRebuild no longer carries UNKNOWN archive categories through — that carry, not the key list, is what closes this defect class");
  // ② no bare knowledge.shift() — every shrink must feed memArchive().npcKnowledge. #269 widened
  //   the scan to tag_table.js: the NPC_SUPERSEDE handler's cap shift was the one knowledge write
  //   still shedding to the void (it predated #144A and the scan never looked there).
  var _memAC = _src("memory.js");
  var _ttAC = _src("tag_table.js");
  var _srcsAC = [["memory.js", _memAC], ["tag_table.js", _ttAC]], _siAC;
  for (_siAC = 0; _siAC < _srcsAC.length; _siAC++) {
    var _shAC = /knowledge\.shift\(\)/g, _mAC, _bareAC = 0, _bodyAC = _srcsAC[_siAC][1];
    while ((_mAC = _shAC.exec(_bodyAC))) {
      if (_bodyAC.slice(Math.max(0, _mAC.index - 80), _mAC.index).indexOf("npcKnowledge.push") < 0) _bareAC++;
    }
    if (_bareAC) _failAC(_bareAC + " bare knowledge.shift() in " + _srcsAC[_siAC][0] + " — an eviction path shed to the void again");
  }
  // #269①: ALL knowledge filing routes through fileNpcKnowledge — the three exact-indexOf sites
  //   (summary extract, summary supersede, the NPC_SUPERSEDE tag) each grew their own dedupe and
  //   drifted; the helper owns exact-dup, the near-dup fold (loser ARCHIVED with foldedInto),
  //   and the #144A cap eviction. Supersession sites must pass preferNew=true — richer-wins
  //   there would let a verbose stale claim beat the reveal that retires it.
  if (!/function fileNpcKnowledge\(/.test(_memAC))
    _failAC("fileNpcKnowledge is gone from memory.js — the one knowledge-filing path (#269)");
  var _fnkAC = (_memAC.match(/function fileNpcKnowledge\([\s\S]*?\n\}/) || [""])[0];
  if (_fnkAC.indexOf("foldedInto:") < 0)
    _failAC("fileNpcKnowledge's fold no longer archives the losing fact with its winner named (#269) — a wrong fold on distinct facts becomes unrecoverable");
  if (_memAC.indexOf("fileNpcKnowledge(sfName,newFact,worldState.turn,true)") < 0)
    _failAC("summary supersession no longer files through fileNpcKnowledge in preferNew mode (#269/#144A)");
  if (_memAC.indexOf("fileNpcKnowledge(nuName,_kgFact,worldState.turn,false)") < 0)
    _failAC("summary knowledge filing no longer routes through fileNpcKnowledge (#269/#144A)");
  if (_ttAC.indexOf("fileNpcKnowledge(spName,spNew,R.turn,true)") < 0)
    _failAC("the NPC_SUPERSEDE handler no longer files through fileNpcKnowledge in preferNew mode (#269) — its old cap shift went to the VOID");
  if (_memAC.indexOf("memArchive().npcEvents.push({npc:name,note:_evD[_evi].note,turn:_evD[_evi].turn})") < 0)
    _failAC("fileNpcEvent no longer archives evicted events");
  if (_ttAC.indexOf("memArchive().npcKnowledge.push({npc:mgCanon,fact:mgOv[mgOvi],turn:worldState.turn})") < 0)
    _failAC("the NPC_MERGE truncation no longer archives its overflow");
  // #144B: the extractor schema must keep teaching the durable/scene kind — losing it reverts
  // every new fact to the untyped stale-posture class.
  if (_memAC.indexOf("scene facts are filed as dated history") < 0) _failAC("the extraction schema no longer teaches the durable/scene kind (#144B)");
  // ③ #235: the quest archive rides WHOLESALE. by/wasOffered are additive provenance fields on
  //   memory.quests records; a field-by-field rebuild here would drop them on every .tnd import —
  //   the exact class this contract exists for (attitudeSpec, eras, the #144A trio, the death
  //   corrections). The engine half of the round-trip is engine-tested; this pins the DOM surface.
  if (_impAC.indexOf("quests:mm.quests||{}") < 0)/* #423: the import body lives in state.js importSaveData */
    _failAC("the .tnd import no longer carries memory.quests wholesale — #235 by/wasOffered provenance would be dropped on every round-trip");
  // ④ #235: the Quest Journal's History label routes through the one pure renderer, so a
  //   wall-swept thread can never render as the player's own drop.
  var _umAC = _src("ui-modals.js");
  if (_umAC.indexOf("questArchiveWording(aq).label") < 0)
    _failAC("the Quest Journal History line no longer renders abandoned records through questArchiveWording (#235) — all three authors read as one lie again");
} catch (eAC) { console.error("#144A ARCHIVE CARRY CONTRACT: " + (eAC && eAC.message)); process.exit(1); }

// ── JP0-4 CORRUPT-STORE RESCUE CONTRACT (joint review 2026-08-27, Sol P0-02) ─────────────
// A corrupt sessionLog/memory key used to become []/blankMemory() SILENTLY, and the next save
// persisted the blank over the only recoverable bytes. The engine suite proves the rescue
// behavior; these clauses pin the two things it structurally cannot see — that both degrade
// paths still route through the rescue, and that no shipped file ever deletes a rescue key
// (the recovery flow that legitimately clears one does not exist yet: when it lands, this
// clause is the deliberate speed bump that makes the deletion a decision, not a drive-by).
try {
  var _fsSR = require("fs"), _pathSR = require("path");
  var _failSR = function (msg) { console.error("JP0-4 CORRUPT-STORE RESCUE CONTRACT: " + msg); process.exit(1); };
  var _ROOTSR = _pathSR.join(__dirname, "..");
  var _stSR = _fsSR.readFileSync(_pathSR.join(_ROOTSR, "state.js"), "utf8");
  // ① both loadState catch arms preserve before they degrade — a bare `sessionLog=[]` /
  //    `memory=blankMemory()` catch is exactly the defect this row closed.
  if (!/catch\(e\)\{rescueCorruptStore\("sess",sl,e\);sessionLog=\[\];\}/.test(_stSR))
    _failSR("the sessionLog catch arm no longer rescues before degrading — a corrupt session log is silently blanked again");
  if (!/catch\(e\)\{rescueCorruptStore\("mem",mm,e\);memory=blankMemory\(\);\}/.test(_stSR))
    _failSR("the memory catch arm no longer rescues before degrading — a corrupt long-term memory is silently blanked again");
  // ② the degrade is LOUD on both channels, and the toast names the tier (a generic "load
  //    failed" leaves the player unable to tell which half of their recall went missing).
  var _rcSR = (_stSR.match(/function rescueCorruptStore\([\s\S]*?\n\}/) || [""])[0];
  if (!_rcSR) _failSR("rescueCorruptStore is gone from state.js");
  if (!/if\(typeof console!=="undefined"\)console\.error\(/.test(_rcSR))
    _failSR("rescueCorruptStore no longer console.errors behind the node guard — the degrade went silent on the developer channel");
  if (!/if\(typeof showToast==="function"\)showToast\(/.test(_rcSR))
    _failSR("rescueCorruptStore no longer raises a typeof-guarded toast — the degrade went silent on the player channel");
  if (_rcSR.indexOf("session log") < 0 || _rcSR.indexOf("long-term memory") < 0)
    _failSR("rescueCorruptStore no longer names the degraded tier — the player cannot tell which recall layer was lost");
  // ③ nothing in the shipped app deletes a rescue key. Audit D12: the campaign LIST's rescue slot
  //    (CAMP_META_RESCUE_K = "tnd_camps_v1_corrupt", written by getCampMeta's E72 catch arm) joins
  //    STORE_RESCUE_K and CLOCK_RESCUE_K here — it was written by one arm, read by nothing and
  //    deleted by nothing, with no line anywhere telling the next hygiene pass it is a rescue key
  //    rather than litter. Both the constant and the raw literal are scanned: a reaper written
  //    against the string must trip the same wire as one written against the name.
  var _shipSR = _fsSR.readdirSync(_ROOTSR).filter(function (f) { return /\.js$/.test(f); });
  if (_shipSR.indexOf("state.js") < 0) _failSR("the shipped-file scan found no state.js — the scan is broken, not the code");
  var _rescueKeysSR = [
    { re: /store\.del\(\s*STORE_RESCUE_K/, name: "store-rescue" },
    { re: /store\.del\(\s*CLOCK_RESCUE_K/, name: "clock-rescue" },
    { re: /store\.del\(\s*CAMP_META_RESCUE_K/, name: "campaign-list rescue" },
    { re: /(store\.del|localStorage\.removeItem)\(\s*["']tnd_camps_v1_corrupt["']/, name: "campaign-list rescue" }
  ];
  for (var _iSR = 0; _iSR < _shipSR.length; _iSR++) {
    var _srcSR = _fsSR.readFileSync(_pathSR.join(_ROOTSR, _shipSR[_iSR]), "utf8");
    for (var _kSR = 0; _kSR < _rescueKeysSR.length; _kSR++) {
      if (_rescueKeysSR[_kSR].re.test(_srcSR))
        _failSR(_shipSR[_iSR] + " deletes a " + _rescueKeysSR[_kSR].name + " key — the preserved bytes are the ONLY copy until a recovery flow ships");
    }
  }
  // ④ the campaign-list rescue key is NAMED (D12) — an anonymous literal is how it stayed invisible
  //    to the policy for a year. The constant must live beside its two siblings in state.js.
  if (!/var CAMP_META_RESCUE_K="tnd_camps_v1_corrupt";/.test(_stSR))
    _failSR("CAMP_META_RESCUE_K is gone from state.js — the campaign-list rescue slot must be a named key beside STORE_RESCUE_K/CLOCK_RESCUE_K, or the next hygiene pass reaps it as litter (D12)");
} catch (eSR) { console.error("JP0-4 CORRUPT-STORE RESCUE CONTRACT: " + (eSR && eSR.message)); process.exit(1); }

// ── #151 LATCH REGISTRY CONTRACT (drift pass order 7, 2026-08-08) ────────────────────────
// Every worldState key a NOTE_BUILDER or its transitive helper writes must be declared in
// NOTE_LATCH_FIELDS, narrowly restored, or carry an owner-scoped reviewed exemption. Otherwise
// a failed turn silently burns that builder's latch (the class this pass closed). Also pins the
// sendAction wiring the DOM-free harness exercises only piecewise.
try {
  var _fsLR = require("fs"), _pathLR = require("path");
  var _failLR = function (msg) { console.error("#151 LATCH REGISTRY CONTRACT: " + msg); process.exit(1); };
  var _apiLR = _src("api.js");
  var _lcLR = require("./latch-census.js"), _sourcesLR = {}, _filesLR = _lcLR.NOTE_LATCH_CENSUS_FILES;
  for (var _iLR = 0; _iLR < _filesLR.length; _iLR++)
    _sourcesLR[_filesLR[_iLR]] = _fsLR.readFileSync(_pathLR.join(__dirname, "..", _filesLR[_iLR]), "utf8");
  var _resultLR = _lcLR.censusSources(_sourcesLR);
  // Factory-created note builders write through a parameter; the source census cannot infer that key.
  var _pingCallsLR=/\boneShotPing\("([^"]+)",/g,_pingLR;
  while((_pingLR=_pingCallsLR.exec(_apiLR)))if(_resultLR.declared.indexOf(_pingLR[1])<0)
    _failLR("oneShotPing key "+_pingLR[1]+" is missing from NOTE_LATCH_FIELDS");
  if (!_resultLR.builders.length) _failLR("NOTE_BUILDERS parsed as empty — the transitive census is not running");
  if (_resultLR.missing.length) _failLR("transitive NOTE_BUILDERS writes UNDECLARED worldState key(s): " + _resultLR.missing.join(", ") + " — declare, narrowly restore, or seek a reviewed owner-scoped exemption");
  if (_resultLR.rationaleFailures.length) _failLR("ruled exemption rationale/owner failed: " + _resultLR.rationaleFailures.join("; "));
  if (!_resultLR.writeOwners.pendingRewardClaims || _resultLR.writeOwners.pendingRewardClaims.indexOf("rewardClaimQueue") < 0)
    _failLR("buildIdentityConflictNudge -> rewardClaimQueue -> pendingRewardClaims is outside the transitive census");
  if (!_resultLR.writeOwners.clock || _resultLR.writeOwners.clock.indexOf("clockEnsure") < 0)
    _failLR("buildScheduleEscalation -> scheduleDue -> clockEnsure -> clock is outside the transitive census");
  if (_resultLR.exempt.clock !== "invariant-repair — restoring corruption after a failed request would undo a repair, not un-burn a note")
    _failLR("clockEnsure lazy repair exemption lacks its entry-30 rationale verbatim");
  if (_resultLR.exempt.pendingRewardClaims !== "f31: the player-visible shelve decision precedes the request; subject+tokens dedupe prevents a duplicate claim")
    _failLR("pendingRewardClaims exemption lacks its entry-30 rationale verbatim");
  var _gmLR = _src("game.js");
  var _snapAt = _gmLR.indexOf("snapshotNoteLatches()"), _notesAt = _gmLR.indexOf("buildEngineNotes()");
  if (_snapAt < 0 || _notesAt < 0 || _snapAt > _notesAt) _failLR("sendAction no longer snapshots BEFORE buildEngineNotes");
  if (!/if\(!_committed&&typeof _latchSnap!=="undefined"&&_latchSnap[^\n]*restoreNoteLatches\(_latchSnap\)/.test(_gmLR)) _failLR("the pre-commit failure path no longer restores the latches");
  // #277-3 / entry-30 (2026-08-29): the census scans TOP-LEVEL writes only, so the nested
  // questLog[].staleNudged stamp lived outside it — pin the narrow title-keyed pair the way the
  // companion splitLoc.audited nested latch is pinned by the engine tests.
  if (_apiLR.indexOf("snap.quests.push({title:ql[i].title,staleNudged:ql[i].staleNudged,escalateNudged:ql[i].escalateNudged,objectiveNudged:ql[i].objectiveNudged})") < 0)
    _failLR("snapshotNoteLatches no longer captures the three title-keyed quest latches (staleNudged, escalateNudged, objectiveNudged — audit 2026-09-18 B1) — a dead provider call burns a quest note for its whole cooldown (entry 30)");
  if (_apiLR.indexOf("if(qr.escalateNudged===undefined)delete ql2[j].escalateNudged;else ql2[j].escalateNudged=qr.escalateNudged;") < 0 || _apiLR.indexOf("if(qr.objectiveNudged===undefined)delete ql2[j].objectiveNudged;else ql2[j].objectiveNudged=qr.objectiveNudged;") < 0)
    _failLR("restoreNoteLatches no longer restores questLog[].escalateNudged / objectiveNudged (audit B1)");
  if (_apiLR.indexOf("if(qr.staleNudged===undefined)delete ql2[j].staleNudged;else ql2[j].staleNudged=qr.staleNudged;") < 0)
    _failLR("restoreNoteLatches no longer restores questLog[].staleNudged title-keyed (entry 30)");
} catch (eLR) { console.error("#151 LATCH REGISTRY CONTRACT: " + (eLR && eLR.message)); process.exit(1); }

// ── STARS PORTABILITY CONTRACT (#95.5/#95.8 — cloud-backed since v1.450) ─────────────────
// The star store is per-origin localStorage (the #95.4 star-origin field bug), so the CLOUD
// mirror is the only bridge across origins and devices. The file Export/Import pure slice
// (parseStarsImport/mergeStars, v1.443) was retired 2026-07-26 with the user's move to
// server-backed Push/Pull — the cloud protocol is whole-list LWW, nothing left to merge.
// These pin the wiring the DOM-free harness cannot execute.
try {
  var _sbSP = _src("speaker_browser.html");
  var _failSP = function (msg) { console.error("STARS PORTABILITY CONTRACT: " + msg); process.exit(1); };
  // the manual buttons must exist and route through the shared cloud helpers
  if (_sbSP.indexOf('id="star-push"') < 0 || _sbSP.indexOf('id="star-pull"') < 0)
    _failSP("the Push/Pull cloud buttons are gone from the page (#95.8)");
  if (!/\$\("star-push"\)\.onclick = pushToCloud/.test(_sbSP) || !/\$\("star-pull"\)\.onclick = pullFromCloud/.test(_sbSP))
    _failSP("the Push/Pull buttons are no longer wired to pushToCloud/pullFromCloud (#95.8)");
  // #95.5 cloud-sync wiring: every edit mirrors, every boot pulls
  if (!/function saveStars\(\)[\s\S]{0,400}schedulePushStars\(\)/.test(_sbSP))
    _failSP("saveStars no longer schedules a cloud push — local edits silently stop mirroring (#95.5)");
  if (!/function saveGOv\(\)[\s\S]{0,400}schedulePushGOv\(\)/.test(_sbSP))
    _failSP("saveGOv no longer schedules a cloud push — gender fixes silently stop mirroring (#95.8)");
  var _bootSP = _sbSP.slice(_sbSP.indexOf("// ── Boot"));
  if (!/pullStarsOnBoot\(\)/.test(_bootSP) || !/pullGOvOnBoot\(\)/.test(_bootSP) || !/loadGOv\(\)/.test(_bootSP))
    _failSP("boot no longer loads/pulls the bench and gender fixes — other devices' edits never arrive (#95.5/#95.8)");
  var _saSP = _src("storage-adapter.js");
  if ((_saSP.match(/syncSpeakerStars\(null\)/g) || []).length < 2)
    _failSP("storage-adapter no longer syncs the star bench on BOTH boot (autoConnect) and fresh connect (onAuth) (#95.5)");
  // #95.7 adopt-path fix: EVERY cloud adopt must derive gender exactly like loadStars, or a pull
  // lands a g-less bench and the ⚥ selects read "?" until the next reload (the 2026-07-26
  // screenshot bug). There is ONE adopt path by design — pin the derivation inside it, and pin
  // both consumers (boot pull + manual pull) onto it.
  var _adoptSP = (_sbSP.match(/function adoptCloudStars\([\s\S]*?\n  \}\n/) || [""])[0];
  if (!/stars\.push\(\{ id: it\.id, label: lbl, g: starG\(/.test(_adoptSP))
    _failSP("adoptCloudStars no longer derives g via starG — a cloud pull lands a g-less bench (#95.7)");
  if (!/function pullStarsOnBoot\(\)[\s\S]{0,600}adoptCloudStars\(/.test(_sbSP))
    _failSP("the boot pull no longer routes through adoptCloudStars (#95.7)");
  if (!/function pullFromCloud\(\)[\s\S]{0,900}adoptCloudStars\(/.test(_sbSP))
    _failSP("the manual Pull no longer routes through adoptCloudStars (#95.7)");
  // #95.8 gender overrides: corrections sit ON TOP of published metadata at the ONE seam, and
  // the main-table control writes the override store (not the metadata)
  if (!/applyGenderOverrides\(st\);\s*\/\/ #95\.8/.test(_sbSP))
    _failSP("applyMetaInto no longer applies gender overrides — corrections vanish on every metadata load (#95.8)");
  if (!/_gOverrides\[key\] = gsel\.value/.test(_sbSP))
    _failSP("the main-table gender select no longer writes the override store (#95.8)");
  // v1.462 (Fable review entry 7, brief B): ① a cloud adopt must cancel any pending debounced
  // push — a queued pre-adopt edit re-PUTting after the adopt is one leg of the boot race that
  // can overwrite an established cloud bench; ② scheduled pushes must DEFER while a boot pull is
  // in flight (the other leg: an edit in the defaults-visible window lands its PUT before the
  // GET resolves and replaces a rev>0 cloud bench with the defaults); ③ a main-table gender
  // correction must reach an already-starred voice's OWN g field — the star's g is the only
  // channel to the game's auto-cast, so without propagation the fix shows in the tally while
  // casting keeps the stale gender.
  if (!/function adoptCloudStars\([\s\S]{0,260}_pushTimer/.test(_sbSP))
    _failSP("adoptCloudStars no longer cancels a pending debounced push — a queued pre-adopt edit would re-PUT over the adopted bench (v1.462)");
  if (!/function adoptCloudGOv\([\s\S]{0,260}_govTimer/.test(_sbSP))
    _failSP("adoptCloudGOv no longer cancels a pending debounced push (v1.462)");
  if (!/_bootPull/.test(_sbSP) || !/function schedulePushStars\(\)[\s\S]{0,200}_bootPull/.test(_sbSP))
    _failSP("the boot-pull push deferral is gone — an edit in the defaults-visible window can PUT over a live cloud bench before the boot pull resolves (v1.462)");
  if (!/_gOverrides\[key\] = gsel\.value[\s\S]{0,700}stars\[[A-Za-z0-9_]+\]\.g/.test(_sbSP))
    _failSP("the main-table gender select no longer propagates to a starred row's g — auto-casting keeps the stale gender (v1.462)");
  // ── DEFAULT BENCH CONTRACT (#95.6) ── the starter cast is duplicated in tts.js and
  // speaker_browser.html (the satellite is self-contained — no shared file possible), so the two
  // copies MUST stay byte-identical or new players see different benches in the game vs the browser.
  var _ttsSP = _src("tts.js");
  var _benchRe = /\/\/ >>> DEFAULT STAR BENCH[\s\S]*?\/\/ <<< DEFAULT STAR BENCH/;
  var _bTts = _ttsSP.match(_benchRe), _bSb = _sbSP.match(_benchRe);
  if (!_bTts || !_bSb) _failSP("DEFAULT STAR BENCH markers missing (tts.js: " + !!_bTts + ", speaker_browser: " + !!_bSb + ")");
  var _benchOf = function (slice) {
    return new Function(slice + "\nreturn (typeof DEFAULT_SPEAKER_STARS !== 'undefined') ? DEFAULT_SPEAKER_STARS : DEFAULT_STARS;")();
  };
  var _dTts = _benchOf(_bTts[0]), _dSb = _benchOf(_bSb[0]);
  if (JSON.stringify(_dTts) !== JSON.stringify(_dSb))
    _failSP("the two DEFAULT STAR BENCH copies have drifted apart (tts.js: " + _dTts.length + " entries, speaker_browser.html: " + _dSb.length + ") — edit both or new players see different benches");
  if (_dTts.length < 10) _failSP("the default bench shrank to " + _dTts.length + " entries — suspicious, confirm intentional");
  for (var _bi = 0; _bi < _dTts.length; _bi++) {
    if (!/^[A-Za-z0-9_-]+#\d+$/.test(_dTts[_bi].id) || typeof _dTts[_bi].label !== "string" || !_dTts[_bi].label)
      _failSP("default bench entry " + _bi + " malformed: " + JSON.stringify(_dTts[_bi]));
    // #95.7: every curated default is gendered — auto-casting can draw from the whole starter set
    if (_dTts[_bi].g !== "M" && _dTts[_bi].g !== "F")
      _failSP("default bench entry " + _bi + " has no gender — it would be dead weight for auto-casting: " + JSON.stringify(_dTts[_bi]));
  }
} catch (e) { console.error("STARS PORTABILITY CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── #158 PHASE-DETECTOR WIRING CONTRACT ──────────────────────────────────────────────────
// The detector's engine half is battery-tested; what the DOM-free harness cannot execute is
// the two GAME seams: commitGmTurn (the story-commit boundary — post-applyMuts, clean text)
// and rerollLast (replacement narration applies NO tags, so the nudge is the only heal).
// Losing either call silently re-opens the t1605 class on that path.
// Its own block since audit G10 (2026-09-18): these four clauses were NESTED inside the BIBLE
// EDITOR try and reported through _failAC, the #144A failer — so a real phase-detector
// regression printed "#144A ARCHIVE CARRY CONTRACT:" and the clauses depended on vars hoisted
// from a block with nothing to do with them.
try {
  var _fail158 = function (msg) { console.error("#158 PHASE-DETECTOR WIRING CONTRACT: " + msg); process.exit(1); };
  var _gmSrc = _src("game.js");
  var _cgtBody = (_gmSrc.match(/function commitGmTurn[\s\S]*?\nfunction /) || [""])[0];
  var _rrlBody = (_gmSrc.match(/function rerollLast[\s\S]*?\nfunction /) || [""])[0];
  if (_cgtBody.indexOf("clockPhaseDetect(clean)") < 0) _fail158("#158: commitGmTurn no longer runs clockPhaseDetect on the committed clean prose — untagged phase narration goes unnoticed again");
  if (_rrlBody.indexOf("clockPhaseDetect(clean)") < 0) _fail158("#158: rerollLast no longer runs clockPhaseDetect — a re-rolled scene can assert a phase with no tag heal AND no detection");
  var _clkSrc = _src("clock.js");
  if (_clkSrc.indexOf("TIME_PHASES[i].re.source") < 0) _fail158("#158: the prose forms are no longer DERIVED from TIME_PHASES — two vocabularies will drift (the one-vocabulary rule)");
} catch (e158) { console.error("#158 PHASE-DETECTOR WIRING CONTRACT: could not verify — " + (e158 && e158.message)); process.exit(1); }

// ── BIBLE EDITOR CONTRACT (#72, v1.464) ─────────────────────────────────────────────────
// class_bible.js is machine-REGENERATED by bible_editor.html's exporter; the serializer slice in
// that page is THE canonical writer of the file. Byte-compare its output for the on-disk data
// against the on-disk file (header included), so the page and the file can never silently
// disagree about the format — a hand edit that breaks canonical form fails the build here
// instead of being clobbered by the editor's next export. Line endings are normalized before
// the compare (the CRLF git-checkout class must not masquerade as format drift).
try {
  var _fsBE = require("fs"), _pathBE = require("path");
  var _failBE = function (msg) { console.error("BIBLE EDITOR CONTRACT: " + msg); process.exit(1); };
  var _bePage = _src("bible_editor.html");
  var _beFile = _src("class_bible.js").replace(/\r\n/g, "\n");
  var _serM = _bePage.match(/\/\/ >>> BIBLE SERIALIZER[\s\S]*?\/\/ <<< BIBLE SERIALIZER/);
  if (!_serM) _failBE("the serializer markers are gone from bible_editor.html");
  // #607: the category vocabulary is the ONE registry in helpers.js — the item serializer and the checks below derive from it
  var _regM = _src("helpers.js").match(/var INVENTORY_CATEGORY_REGISTRY=\[[\s\S]*?\];/);
  if (!_regM) _failBE("INVENTORY_CATEGORY_REGISTRY is gone from helpers.js");
  var _reg = new Function(_regM[0] + "\nreturn INVENTORY_CATEGORY_REGISTRY;")();
  var _regIds = _reg.map(function (c) { return c.id; });
  function _withRegistry(code) { return new Function("INVENTORY_CATEGORY_REGISTRY", "invCategoryIds", code)(_reg, function () { return _regIds.slice(); }); }
  var _serialize = new Function(_serM[0] + "\nreturn serializeClassBible;")();
  var _beVals = new Function(_beFile + "\nreturn { b: CLASS_BIBLE, x: CLASS_XP_LEVELS };")();
  var _beOut = _serialize(_beVals.b, _beVals.x).replace(/\r\n/g, "\n");
  if (_beOut !== _beFile) {
    var _di = 0; while (_di < _beOut.length && _beOut[_di] === _beFile[_di]) _di++;
    _failBE("serialize(on-disk data) !== on-disk class_bible.js — first divergence at char " + _di +
      " (…" + JSON.stringify(_beFile.slice(Math.max(0, _di - 30), _di + 30)) + " vs …" +
      JSON.stringify(_beOut.slice(Math.max(0, _di - 30), _di + 30)) + "). Re-export from the editor, or align the serializer.");
  }
  // The editor is a DEV satellite: the game's own UI must never link to it (bibles are authored
  // offline; a player-reachable authoring surface is the thing this clause forbids).
  // Until audit G2 (2026-09-18) this scanned the EDITOR page for an `id="bible-editor-link"`
  // sentinel that has never existed anywhere in this repo except in the clause itself — green,
  // and guarding nothing. Scan where such a link would actually land instead: index.html's markup
  // and ui-boot.js, which OWNS the generated File menus (buildFileMenus' spec and wireButtons'
  // location.href handlers — the mount divs in index.html are empty by contract).
  var _beIdxCode = _src("index.html").replace(/<!--[\s\S]*?-->/g, "");
  if (_beIdxCode.indexOf("bible_editor.html") >= 0)
    _failBE("index.html references bible_editor.html — the dev authoring satellite must never be reachable from the game's own UI surface");
  if (_stripComments(_src("ui-boot.js")).indexOf("bible_editor.html") >= 0)
    _failBE("ui-boot.js references bible_editor.html — the File menus are GENERATED there, so this is the game's own UI linking the dev authoring satellite");

  // The server-first authoring loop has one primary action: Save. These three legacy toolbar
  // controls exposed obsolete export/draft-management branches and made the normal path look
  // conditional. Pin both the visible controls and their DOM lookups so removing the markup
  // cannot leave a boot-time null dereference behind.
  if (_bePage.indexOf('id="download"') >= 0 || _bePage.indexOf('$("download")') >= 0)
    _failBE("toolbar still exposes the retired Download copy control");
  if (_bePage.indexOf('id="exp-adds"') >= 0 || _bePage.indexOf('$("exp-adds")') >= 0)
    _failBE("toolbar still exposes the retired Capability additions control");
  if (_bePage.indexOf('id="addn"') >= 0 || _bePage.indexOf('$("addn")') >= 0)
    _failBE("retired Capability additions counter is still wired");
  if (_bePage.indexOf('id="discard"') >= 0 || _bePage.indexOf('$("discard")') >= 0)
    _failBE("toolbar still exposes the retired Discard draft control");
  if (_bePage.indexOf('id="saveas"') >= 0 || _bePage.indexOf('$("saveas")') >= 0)
    _failBE("toolbar still exposes Save as — Bible Editor has one local project-file save path");

  // ── #311 ① ENGINE-ONLY TAG TIER CONTRACT: every tag demoted from the standing doc must be taught by the
  // note that asks for it — a demoted tag no builder names would be a phantom (parsed, never emitted).
  {
    var _eoTT = _src("tag_table.js");
    var _eoM = _eoTT.match(/var TAG_DOC_ENGINE_ONLY=(\[[^\]]*\]);/);
    if (!_eoM) _failBE("TAG_DOC_ENGINE_ONLY is gone from tag_table.js");
    var _eoList = JSON.parse(_eoM[1]);
    var _eoSrc = ["api.js", "identity.js", "memory.js", "clock.js", "atlas.js", "atlas-knowledge.js"].map(function (f) { return _fsBE.readFileSync(_pathBE.join(__dirname, "..", f), "utf8"); }).join("\n");/* #702: the MAP block (atlas.js) teaches [MAP_PLACE:] */
    _eoList.forEach(function (t) {
      if (_eoSrc.indexOf(t + ":") < 0) _failBE("engine-only tag " + t + " is taught by NO engine note — a GM can never learn its syntax (#311 ①)");
    });
    console.log("[#311] engine-only tag tier OK — " + _eoList.length + " tag(s), each taught by an engine note");
  }

  // ── ITEM BIBLE half (#81, same discipline): item_bible.js is machine-regenerated wholesale ──
  var _biFile = _src("item_bible.js").replace(/\r\n/g, "\n");
  var _serItems = _withRegistry(_serM[0] + "\nreturn serializeItemBible;");
  var _biData = new Function(_biFile + "\nreturn ITEM_BIBLE;")();
  var _biOut = _serItems(_biData).replace(/\r\n/g, "\n");
  if (_biOut !== _biFile) {
    var _dj = 0; while (_dj < _biOut.length && _biOut[_dj] === _biFile[_dj]) _dj++;
    _failBE("serialize(on-disk data) !== on-disk item_bible.js — first divergence at char " + _dj +
      " (…" + JSON.stringify(_biFile.slice(Math.max(0, _dj - 30), _dj + 30)) + " vs …" +
      JSON.stringify(_biOut.slice(Math.max(0, _dj - 30), _dj + 30)) + "). Re-export from the editor, or align the serializer.");
  }
  // TYPE vs INSTANCE is a schema contract, not advice: an entry carrying instance fields
  // (charges/owner/provenance/count) or missing a fixed attribute fails the build here.
  // #157: the fixed set grew two DISPLAY fields — inventoryCategories (non-empty, unique valid
  // ids, includes category, serialized in registry order) and aliases (itemBaseName-normalized,
  // sorted, collision-free across keys and other entries). The scalar category contract is
  // untouched; unclassified is a UI safety state and may never be authored into the bible.
  var _biCats = {}; _regIds.forEach(function (id) { _biCats[id] = 1; }); // #607: derived from the registry extracted above
  var _biOrder = _regIds;
  var _biAliasOwner = {};
  for (var _bk in _biData) {
    var _be2 = _biData[_bk], _bfs = Object.keys(_be2).sort().join(",");
    if (_bfs !== "aliases,category,description,effect,inventoryCategories,magical,uses,value,weight") _failBE("item '" + _bk + "' breaks the fixed attribute set (has: " + _bfs + ") — instance state never enters a TYPE definition, and #157's full shape is mandatory in the static bible");
    if (!_biCats[_be2.category]) _failBE("item '" + _bk + "' has unknown category '" + _be2.category + "'");
    var _bic = _be2.inventoryCategories;
    if (!(_bic instanceof Array) || !_bic.length) _failBE("item '" + _bk + "' inventoryCategories must be a non-empty array");
    if (_bic.indexOf(_be2.category) < 0) _failBE("item '" + _bk + "' inventoryCategories must include its primary category");
    var _bSeen = {}, _bLast = -1, _bi2;
    for (_bi2 = 0; _bi2 < _bic.length; _bi2++) {
      if (!_biCats[_bic[_bi2]]) _failBE("item '" + _bk + "' inventoryCategories carries unknown id '" + _bic[_bi2] + "'");
      if (_bSeen[_bic[_bi2]]) _failBE("item '" + _bk + "' inventoryCategories has a duplicate '" + _bic[_bi2] + "'");
      _bSeen[_bic[_bi2]] = 1;
      var _bPos = _biOrder.indexOf(_bic[_bi2]);
      if (_bPos < _bLast) _failBE("item '" + _bk + "' inventoryCategories is not in registry order — the editor serializes canonically, so this is a hand edit fighting it");
      _bLast = _bPos;
    }
    if (!(_be2.aliases instanceof Array)) _failBE("item '" + _bk + "' aliases must be an array");
    for (_bi2 = 0; _bi2 < _be2.aliases.length; _bi2++) {
      var _bal = _be2.aliases[_bi2];
      if (typeof _bal !== "string" || !_bal) _failBE("item '" + _bk + "' has an empty alias");
      if (_biData[_bal]) _failBE("item '" + _bk + "' alias '" + _bal + "' shadows a LIVE bible key — exact keys always win; merge instead");
      if (_biAliasOwner[_bal]) _failBE("alias '" + _bal + "' claimed by BOTH '" + _biAliasOwner[_bal] + "' and '" + _bk + "' — one alias, one owner");
      _biAliasOwner[_bal] = _bk;
    }
    if (typeof _be2.magical !== "boolean" || !(_be2.weight === null || Number.isFinite(_be2.weight) && _be2.weight >= 0)) _failBE("item '" + _bk + "' needs a magical boolean and a nonnegative unit weight or null");
    for (var _bf in _be2) { if (_bf !== "inventoryCategories" && _bf !== "aliases" && _bf !== "magical" && _bf !== "weight" && typeof _be2[_bf] !== "string") _failBE("item '" + _bk + "." + _bf + "' is not a string"); }
    if (_bk !== _bk.toLowerCase()) _failBE("item key '" + _bk + "' is not lowercase — itemLookup can never resolve it");
  }
  // alias normalization needs the live itemBaseName — checked in the engine half via the #157
  // grouping battery; here the shape rules above are the load-bearing static contract.

  // ── CAP VALIDATOR CONTRACT (v1.480) ──────────────────────────────────────────────────
  // The define form accepted anything until four real draft entries showed the cost: three were
  // category:["martial"] with isMagical:true (contradictory), and two were keyed with capitals,
  // which capabilityLookup can never find. Pin every clause, and sabotage-prove it: a validator
  // that never rejects reads as coverage while catching nothing.
  var _valM = _bePage.match(/\/\/ >>> CAP VALIDATOR[\s\S]*?\/\/ <<< CAP VALIDATOR/);
  if (!_valM) _failBE("the CAP VALIDATOR markers are gone from bible_editor.html");
  var _capIssues = new Function(_valM[0] + "\nreturn capIssues;")();
  var _okEntry = function (o) {
    var b = { kind: "ability", tier: 1, cost: "at-will", isMagical: false, category: ["martial"],
      range: "melee", targets: "1 creature", duration: "instantaneous", save: "N/A", dice: "N/A",
      effect: "A clean strike that lands where it hurts." };
    for (var k in (o || {})) b[k] = o[k];
    return b;
  };
  var _vCase = function (label, nm, patch, wantErr, wantWarn) {
    var r = _capIssues(nm, _okEntry(patch));
    if (!!r.errors.length !== wantErr) _failBE("cap validator: " + label + " — errors " + JSON.stringify(r.errors));
    if (wantWarn !== undefined && !!r.warns.length !== wantWarn) _failBE("cap validator: " + label + " — warns " + JSON.stringify(r.warns));
  };
  _vCase("a clean entry passes", "power strike", {}, false, false);
  _vCase("no category is rejected", "power strike", { category: [] }, true);
  _vCase("magical + martial-only is rejected", "power strike", { isMagical: true }, true);
  _vCase("magical + a real tradition passes", "power strike", { isMagical: true, category: ["arcane"] }, false);
  _vCase("martial + a magic tradition is rejected", "power strike", { isMagical: true, category: ["martial", "arcane"] }, true);
  _vCase("empty effect is rejected", "power strike", { effect: "   " }, true);
  _vCase("a capitalized key warns", "Power Strike", {}, false, true);
  _vCase("cost N/A warns", "power strike", { cost: "N/A" }, false, true);
  _vCase("dice in the prose but N/A in the field warns", "power strike", { effect: "Deals 2d6 fire." }, false, true);
  _vCase("dice in the prose WITH a dice field passes clean", "power strike", { effect: "Deals 2d6 fire.", dice: "2d6 fire" }, false, false);
  // the four real draft entries that filed this: every one must be caught
  if (!_capIssues("Fog Bank", _okEntry({ isMagical: true, category: ["martial"], cost: "N/A", effect: "Fills an area with thick fog obscuring vision." })).errors.length)
    _failBE("cap validator: the real 'Fog Bank' draft entry (magical+martial) was not caught");
  if (!_capIssues("Poisoner", _okEntry({ cost: "N/A", effect: "Creates potent poisons from common ingredients." })).warns.length)
    _failBE("cap validator: the real 'Poisoner' draft entry (capital key, cost N/A) raised nothing");

  // The category form has two mutually-exclusive groups: martial versus the four caster
  // traditions. Pin the pure selection rule in both directions, including the neutral racial
  // category and multi-tradition spells, then separately pin that capForm actually wires it.
  var _catM = _bePage.match(/\/\/ >>> CAP CATEGORY EXCLUSION[\s\S]*?\/\/ <<< CAP CATEGORY EXCLUSION/);
  if (!_catM) _failBE("the CAP CATEGORY EXCLUSION markers are gone from bible_editor.html");
  var _capCategorySelection = new Function(_catM[0] + "\nreturn capCategorySelection;")();
  var _catCase = function (label, current, changed, checked, want) {
    var got = _capCategorySelection(current, changed, checked);
    if (JSON.stringify(got) !== JSON.stringify(want))
      _failBE("cap category exclusion: " + label + " — got " + JSON.stringify(got) + ", want " + JSON.stringify(want));
  };
  _catCase("checking arcane clears martial", ["martial"], "arcane", true, ["arcane"]);
  _catCase("checking martial clears every magic tradition but preserves racial", ["arcane", "divine", "primal", "necromantic", "racial"], "martial", true, ["martial", "racial"]);
  _catCase("magic traditions may coexist", ["arcane"], "divine", true, ["arcane", "divine"]);
  _catCase("racial may coexist with martial", ["martial"], "racial", true, ["martial", "racial"]);
  _catCase("unchecking a category does not disturb the others", ["arcane", "divine"], "arcane", false, ["divine"]);
  var _capFormSrc = _bePage.slice(_bePage.indexOf("function capForm"), _bePage.indexOf("function closeModal"));
  if (_capFormSrc.indexOf('querySelectorAll(".capcat")') < 0 || _capFormSrc.indexOf("capCategorySelection(") < 0 || _capFormSrc.indexOf(".onchange = function") < 0)
    _failBE("capForm no longer wires category checkbox changes through capCategorySelection");

  // ── BIB PICKER CONTRACT (v1.507) ─────────────────────────────────────────────────────
  // The "+ from bible" tier picker (user request 2026-07-31): its candidate builder is a
  // pure marker-extracted function so a filter bug can't hide behind the modal UI. Clauses:
  // spells only, exact tier only (cantrips = 0), already-listed names excluded the way
  // capBaseName compares (case + display parenthetical), pending ADD entries included,
  // bib/ADD dupes not doubled — and the page must actually WIRE the button.
  var _bpM = _bePage.match(/\/\/ >>> BIB PICKER[\s\S]*?\/\/ <<< BIB PICKER/);
  if (!_bpM) _failBE("the BIB PICKER markers are gone from bible_editor.html");
  var _bpCands = new Function(_bpM[0] + "\nreturn bibPickCandidates;")();
  var _bpBib = {
    "fire bolt": { kind: "spell", tier: 0, category: ["arcane"], effect: "d8 fire" },
    "bless": { kind: "spell", tier: 1, category: ["divine"], effect: "allies add d4" },
    "command": { kind: "spell", tier: 1, category: ["divine"], effect: "one-word command" },
    "hold person": { kind: "spell", tier: 2, category: ["arcane", "divine"], effect: "paralyze" },
    "power strike": { kind: "ability", tier: 1, category: ["martial"], effect: "+d6 damage" }
  };
  var _bpKeys = function (r) { return r.map(function (c) { return c.key; }).join(","); };
  if (_bpKeys(_bpCands("1", [], _bpBib, {})) !== "bless,command")
    _failBE("bib picker: tier-1 candidates wrong (spell-only + exact-tier both matter): " + _bpKeys(_bpCands("1", [], _bpBib, {})));
  if (_bpKeys(_bpCands("cantrips", [], _bpBib, {})) !== "fire bolt")
    _failBE("bib picker: cantrips must map to tier 0");
  if (_bpKeys(_bpCands("1", ["Bless"], _bpBib, {})) !== "command")
    _failBE("bib picker: an already-listed name (display case) was not excluded");
  if (_bpKeys(_bpCands("1", ["Bless (allies add d4)"], _bpBib, {})) !== "command")
    _failBE("bib picker: a legacy parenthetical label failed to exclude its bible key");
  if (_bpKeys(_bpCands("1", [], _bpBib, { "smite": { kind: "spell", tier: 1, effect: "radiant" }, "bless": { kind: "spell", tier: 1, effect: "dupe of the bib entry" } })) !== "bless,command,smite")
    _failBE("bib picker: pending ADD spells must join the list once, never double a bib key");
  // audit G7: the second disjunct was `_bpM[0] === null`, dead by construction — _bpM is a match
  // result already asserted non-null above, so its [0] can never be null. One check, one message.
  if (_bePage.indexOf("button[data-bibpick]") < 0)
    _failBE("the + from bible button's wiring selector button[data-bibpick] is gone from bible_editor.html — the button renders but nothing listens");
  if (!/data-bibpick/.test(_bePage.slice(_bePage.indexOf("function chipList"), _bePage.indexOf("function renderClass"))))
    _failBE("chipList no longer renders the + from bible button");

  // Category filtering is separate from the free-text name/effect search. With no category
  // selected every candidate stays visible; multiple selected categories use inclusive OR.
  var _bpfM = _bePage.match(/\/\/ >>> BIB FILTER[\s\S]*?\/\/ <<< BIB FILTER/);
  if (!_bpfM) _failBE("the BIB FILTER markers are gone from bible_editor.html");
  var _bpVisible = new Function(_bpfM[0] + "\nreturn bibPickVisible;")();
  var _bpfCase = function (label, blob, cats, query, selected, want) {
    var got = _bpVisible(blob, cats, query, selected);
    if (got !== want) _failBE("bib filter: " + label + " — got " + got + ", want " + want);
  };
  _bpfCase("no filters shows every candidate", "fire bolt d8 fire", ["arcane"], "", [], true);
  _bpfCase("name search matches", "fire bolt d8 fire", ["arcane"], "FIRE BOLT", [], true);
  _bpfCase("effect search matches", "fire bolt d8 fire", ["arcane"], "d8 fire", [], true);
  _bpfCase("tradition is not part of free text anymore", "fire bolt d8 fire", ["arcane"], "arcane", [], false);
  _bpfCase("matching category shows the spell", "fire bolt d8 fire", ["arcane"], "", ["arcane"], true);
  _bpfCase("nonmatching category hides the spell", "fire bolt d8 fire", ["arcane"], "", ["divine"], false);
  _bpfCase("multiple category filters are inclusive OR", "fire bolt d8 fire", ["arcane"], "", ["divine", "arcane"], true);
  _bpfCase("multi-category spell matches either category", "light steady illumination", ["arcane", "divine"], "", ["divine"], true);
  var _bibPickerSrc = _bePage.slice(_bePage.indexOf("function bibPicker"), _bePage.indexOf("function showCard"));
  if (_bibPickerSrc.indexOf("placeholder='filter by name / effect'") < 0 || _bibPickerSrc.indexOf("filter by name / effect / tradition") >= 0)
    _failBE("bib filter: text placeholder still advertises tradition instead of name / effect only");
  if (_bibPickerSrc.indexOf("CAP_CATEGORIES.map") < 0 || _bibPickerSrc.indexOf("class='bp-cat'") < 0 || _bibPickerSrc.indexOf("bibPickVisible(") < 0)
    _failBE("bib filter: category checkboxes are not rendered and wired through bibPickVisible");
  if (_bibPickerSrc.indexOf('(c.key + " " + (c.entry.effect || "")).toLowerCase()') < 0)
    _failBE("bib filter: free-text row blob includes category/tradition again");
  if (_bibPickerSrc.indexOf("bpCats[bci].onchange = refreshBibFilters") < 0)
    _failBE("bib filter: category checkbox changes no longer refresh the candidate rows");

  // The capability editor and class spell browser hold two in-memory representations of
  // capability_bible.js. Opening/reloading/saving the capability document must replace the
  // page snapshot, and every spell-browser open must refresh that dependency from disk first.
  var _capsM = _bePage.match(/\/\/ >>> CAP SNAPSHOT[\s\S]*?\/\/ <<< CAP SNAPSHOT/);
  if (!_capsM) _failBE("the CAP SNAPSHOT markers are gone from bible_editor.html");
  var _syncCaps = new Function(_capsM[0] + "\nreturn capSnapshotSync;")();
  var _staleCaps = {
    "obsolete": { kind: "ability", tier: 0 },
    "speak with animals": { kind: "ability", tier: 0 }
  };
  var _freshSpeak = { kind: "spell", tier: 2, category: ["primal"] };
  var _sameCaps = _syncCaps(_staleCaps, [
    { key: "speak with animals", obj: _freshSpeak },
    { key: "moonbeam", obj: { kind: "spell", tier: 2 } }
  ]);
  if (_sameCaps !== _staleCaps || _staleCaps.obsolete || _staleCaps["speak with animals"] !== _freshSpeak || !_staleCaps.moonbeam)
    _failBE("cap snapshot: replacement did not remove stale keys and install the fresh parsed entries in place");
  var _loadTextSrc = _bePage.slice(_bePage.indexOf("function loadFromText"), _bePage.indexOf("function openBible"));
  if (_loadTextSrc.indexOf("capSnapshotSync(CAPABILITY_BIBLE, data.entries)") < 0)
    _failBE("cap snapshot: opening or reloading capability_bible.js no longer refreshes the page snapshot");
  var _saveBibleSrc = _bePage.slice(_bePage.indexOf("function serverSaveBible"), _bePage.indexOf("function note"));
  if (_saveBibleSrc.indexOf("capSnapshotSync(CAPABILITY_BIBLE, CUR.data.entries)") < 0)
    _failBE("cap snapshot: a successful capability-bible save no longer refreshes the page snapshot");
  var _depSrc = _bePage.slice(_bePage.indexOf("function refreshCapabilityDependency"), _bePage.indexOf("function showBibPicker"));
  if (_depSrc.indexOf('fetch(BIBLE_SRV + "/bible")') < 0 || _depSrc.indexOf("capSnapshotSync(CAPABILITY_BIBLE, st.entries)") < 0 || _depSrc.indexOf("console.warn") < 0)
    _failBE("cap snapshot: the spell browser no longer refreshes its dependency loudly from the helper");
  if (_bibPickerSrc.indexOf("refreshCapabilityDependency(function ()") < 0 || _bibPickerSrc.indexOf("showBibPicker(path, tier)") < 0)
    _failBE("cap snapshot: the spell browser can build candidates before its dependency refresh completes");
  if (_bePage.indexOf("↻ Reload current file") < 0)
    _failBE("cap snapshot: Reload from disk still obscures that it reloads only the current file");

  // ── FEAT MOVE CONTRACT (v1.511) ──────────────────────────────────────────────────────
  // Drag-to-reorder feature rows (user request 2026-08-01): the array mutation under the ⋮⋮
  // grips is a pure marker-extracted function. The same-array move is the classic off-by-one —
  // removing the source first shifts every later index left — so both directions are pinned,
  // along with the no-op contract (false → the draft is never marked dirty for a non-move).
  var _fmM = _bePage.match(/\/\/ >>> FEAT MOVE[\s\S]*?\/\/ <<< FEAT MOVE/);
  if (!_fmM) _failBE("the FEAT MOVE markers are gone from bible_editor.html");
  var _fmMove = new Function(_fmM[0] + "\nreturn moveFeatItem;")();
  var _fmN = function (a) { return a.map(function (f) { return f.nm; }).join(","); };
  var _fmA = [{ nm: "A" }, { nm: "B" }, { nm: "C" }], _fmB = [{ nm: "X" }];
  if (_fmMove(_fmA, 0, _fmB, 1) !== true || _fmN(_fmA) !== "B,C" || _fmN(_fmB) !== "X,A")
    _failBE("feat move: cross-list move broken (src " + _fmN(_fmA) + " · dst " + _fmN(_fmB) + ")");
  _fmA = [{ nm: "A" }, { nm: "B" }, { nm: "C" }];
  if (_fmMove(_fmA, 0, _fmA, 3) !== true || _fmN(_fmA) !== "B,C,A")
    _failBE("feat move: same-list DOWNWARD move must adjust for the removed source (got " + _fmN(_fmA) + ")");
  _fmA = [{ nm: "A" }, { nm: "B" }, { nm: "C" }, { nm: "D" }];
  if (_fmMove(_fmA, 1, _fmA, 3) !== true || _fmN(_fmA) !== "A,C,B,D")
    _failBE("feat move: same-list DOWNWARD move must preserve the requested middle drop boundary (got " + _fmN(_fmA) + ")");
  _fmA = [{ nm: "A" }, { nm: "B" }, { nm: "C" }];
  if (_fmMove(_fmA, 2, _fmA, 0) !== true || _fmN(_fmA) !== "C,A,B")
    _failBE("feat move: same-list UPWARD move broken (got " + _fmN(_fmA) + ")");
  _fmA = [{ nm: "A" }, { nm: "B" }];
  if (_fmMove(_fmA, 0, _fmA, 1) !== false || _fmN(_fmA) !== "A,B")
    _failBE("feat move: dropping a row back onto its own position must be a no-op reporting false");
  if (_fmMove(_fmA, 5, _fmA, 0) !== false || _fmN(_fmA) !== "A,B")
    _failBE("feat move: an out-of-range source index must be refused");
  _fmA = [{ nm: "A" }]; _fmB = [];
  if (_fmMove(_fmA, 0, _fmB, 99) !== true || _fmN(_fmB) !== "A" || _fmA.length !== 0)
    _failBE("feat move: an over-long destination index must clamp to append (empty-slot drop)");
  _fmA = [{ nm: "A" }]; _fmB = [{ nm: "X" }, { nm: "Y" }];
  if (_fmMove(_fmA, 0, _fmB, -9) !== true || _fmN(_fmB) !== "A,X,Y")
    _failBE("feat move: a negative destination index must clamp to the beginning");
  _fmA = [{ nm: "A" }]; _fmB = [{ nm: "X" }, { nm: "Y" }];
  if (_fmMove(_fmA, 0, _fmB, 99) !== true || _fmN(_fmB) !== "X,Y,A")
    _failBE("feat move: an over-long destination index must clamp to append");
  // ...and the page must actually render the grips and route drops through moveFeat
  if (_bePage.indexOf("class='feat' data-frow='") < 0 || _bePage.indexOf("class='grip'") < 0)
    _failBE("the feature rows no longer carry the ⋮⋮ grip / data-frow — nothing is draggable");
  if (!/moveFeat\(/.test(_bePage.slice(_bePage.indexOf("function wireClass"))))
    _failBE("wireClass never routes a drop through moveFeat — the grips are decoration");

  // Open remains a read-only convenience for switching bible types. It must keep the unsaved-edit
  // guard, but Save itself has no browser file-handle, permission, Save-as, or download branches.
  function _slice(from, to) { var i = _bePage.indexOf(from); var j = _bePage.indexOf(to, i + 1); return (i < 0 || j < 0) ? "" : _bePage.slice(i, j); }
  function _at(hay, re) { var m = hay.match(re); return m ? hay.indexOf(m[0]) : -1; }
  var _ob = _slice("function openBible", "function saveBible");
  if (!_ob) _failBE("could not isolate openBible");
  var _obPick = _at(_ob, /showOpenFilePicker/), _obAsk = _at(_ob, /(confirm|alert|prompt)\(/);
  if (_obPick < 0) _failBE("openBible no longer calls showOpenFilePicker");
  if (_obAsk >= 0 && _obAsk < _obPick)
    _failBE("openBible asks a modal question BEFORE showOpenFilePicker — that consumes user activation and the picker will never open (the v1.485 deadlock)");
  if (!/CUR\.dirty[\s\S]{0,120}confirm\(/.test(_ob) || !/UNSAVED EDITS/i.test(_ob))
    _failBE("openBible lost its unsaved-edits guard — loading a file would silently discard the tab's edits");
  var _sb = _slice("function saveBible", "function reloadFromDisk");
  if (!_sb || _sb.indexOf("serverSaveBible();") < 0)
    _failBE("Save is no longer wired directly to the local project writer");
  if (/legacySaveBible|downloadCopy|saveAsBible|writeInPlace|showSaveFilePicker|createWritable/.test(_sb))
    _failBE("Save regained an alternate browser-file or download workflow");
  if (/function (legacySaveBible|downloadCopy|saveAsBible|writeInPlace)\b|showSaveFilePicker|createWritable|URL\.createObjectURL|a\.download\s*=/.test(_bePage))
    _failBE("Bible Editor still contains an alternate Save-as/download write path — project-file save must be the only workflow");
  var _localSave = _slice("function serverSaveBible", "function note");
  if (!_localSave || _localSave.indexOf("srvInstall(ser)") < 0)
    _failBE("local project Save no longer routes through the validated install boundary");
  if (_localSave.indexOf("local project writer is unavailable") < 0 || _localSave.indexOf("your draft is still here") < 0)
    _failBE("local project Save failure is not loud or does not promise the preserved draft");
  var _clr = _at(_localSave, /clearTimeout\(_saveT\)/), _rm = _at(_localSave, /removeItem\(DRAFT_K\)/);
  if (_clr < 0 || (_rm >= 0 && _clr > _rm))
    _failBE("local project Save does not cancel the draft debounce before clearing the saved draft");

  // ── CAP EDIT CONTRACT (v1.512) ───────────────────────────────────────────────────────
  // The card's ✎ Update Bible flow (user request 2026-08-01, the balance pass): edit a SHIPPED
  // capability from the class view and write capability_bible.js surgically through its own
  // handle. The entry mutation is pure and marker-extracted; the FSA plumbing is pinned by
  // source checks (same approach as the activation-ordering pins — the picker is an OS dialog
  // no harness can drive).
  var _cedM = _bePage.match(/\/\/ >>> CAP EDIT[\s\S]*?\/\/ <<< CAP EDIT/);
  if (!_cedM) _failBE("the CAP EDIT markers are gone from bible_editor.html");
  var _cedApply = new Function(_cedM[0] + "\nreturn capApplyEdit;")();
  var _cedEs = [{ key: "a", obj: { effect: "old" }, dirty: false }, { key: "b", obj: { effect: "keep" }, dirty: false }];
  if (_cedApply(_cedEs, "a", { effect: "new" }) !== true || _cedEs[0].obj.effect !== "new" || _cedEs[0].dirty !== true)
    _failBE("cap edit: a hit must replace the entry object and stamp dirty (emit() only runs for dirty entries — an undirtied edit writes the OLD line back)");
  if (_cedEs[1].dirty !== false || _cedEs[1].obj.effect !== "keep")
    _failBE("cap edit: a hit must not touch other entries");
  if (_cedApply(_cedEs, "zzz", { effect: "x" }) !== false || _cedEs.length !== 2 || _cedEs[0].obj.effect !== "new")
    _failBE("cap edit: an unknown key must be refused untouched, never invented");
  // The class-view Add to Bible action is intentionally an UPSERT, not the strict card-edit
  // operation above: a missing definition is appended, while an entry that appeared between
  // opening the form and pressing the button is replaced in place (never duplicated).
  var _cedAdd = [], _cedDraft = { effect: "conjure 12 magic arrows" };
  if (_cedApply(_cedAdd, "fletch", _cedDraft, true) !== true || _cedAdd.length !== 1 ||
      _cedAdd[0].key !== "fletch" || _cedAdd[0].obj !== _cedDraft || _cedAdd[0].dirty !== true)
    _failBE("Add to Bible upsert: a missing spell must append one dirty capability entry");
  var _cedReplacement = { effect: "revised arrows" };
  if (_cedApply(_cedAdd, "fletch", _cedReplacement, true) !== true || _cedAdd.length !== 1 ||
      _cedAdd[0].obj !== _cedReplacement || _cedAdd[0].dirty !== true)
    _failBE("Add to Bible upsert: an existing spell must be replaced in place, never duplicated");
  var _cedClassAdd = _slice("var badges = m.querySelectorAll", "// \"+ from bible\" picker");
  if (!_cedClassAdd || _cedClassAdd.indexOf("upsertShippedCapability(ak, o") < 0)
    _failBE("Add to Bible button is not wired to the named capability upsert path");
  if (_cedClassAdd.indexOf("function () { closeModal(); delete ADD[ak]; render(); }") < 0)
    _failBE("successful Add to Bible does not close its form — a completed local write still looks unfinished");
  var _cedUpsertPath = _slice("function upsertShippedCapability", "function updateShippedCapability");
  if (!_cedUpsertPath || !/updateShippedCapability\(key, obj, onDone, true\)/.test(_cedUpsertPath))
    _failBE("named capability upsert path no longer enables creation in the fresh-file writer");
  var _cedCard = _slice("function showCard", "// >>> CAP EDIT");
  if (!_cedCard) _failBE("could not isolate showCard ahead of the CAP EDIT markers");
  if (_cedCard.indexOf("id='m-edit'") < 0 || _cedCard.indexOf("capForm(") < 0 || _cedCard.indexOf("Update Bible") < 0)
    _failBE("showCard no longer offers ✎ Update Bible through capForm — the card went back to read-only");
  var _usc = _slice("function updateShippedCapability", "// ── toolbar");
  if (!_usc) _failBE("could not isolate updateShippedCapability");
  if (_at(_usc, /\.detect\(/) < 0 || _at(_usc, /\.detect\(/) > _at(_usc, /\.parse\(/))
    _failBE("updateShippedCapability no longer verifies the local project file IS the capability bible before parsing");
  if (_usc.indexOf('fetch(BSRV + "/bible")') < 0)
    _failBE("updateShippedCapability no longer reads capability_bible.js fresh from the local project writer");
  /* Re-baselined 2026-08-15 by owner ruling: there is no online/offline save mode. The helper
     writes the LOCAL project checkout; deployment/upload is a separate later action. Add/Update
     must either complete that validated local write or fail loudly with the form intact. */
  var _uscApplies = (_usc.match(/CAPABILITY_BIBLE\[key\]\s*=\s*obj/g) || []).length;
  if (_uscApplies !== 1)
    _failBE("updateShippedCapability no longer refreshes the in-page CAPABILITY_BIBLE on the server success path — badges and cards would show stale values after a real write");
  if (/legacyDownloadFlow|showOpenFilePicker|URL\.createObjectURL|a\.download\s*=/.test(_usc))
    _failBE("Add/Update Bible still has a download or file-picker fallback — it must write the local project bible or fail with the form intact");
  if (_usc.indexOf("local project writer is unavailable") < 0 ||
      _usc.indexOf("nothing was written; your values are still in the form") < 0)
    _failBE("Add/Update Bible does not loudly preserve the edit when the local project writer is unavailable");
  var _beLauncher = _pathBE.join(__dirname, "..", "Bible Editor.cmd");
  if (!_fsBE.existsSync(_beLauncher))
    _failBE("the one-click Bible Editor launcher is missing from the project root");
  var _beLauncherSrc = _fsBE.readFileSync(_beLauncher, "utf8");
  if (_beLauncherSrc.indexOf("dev\\launch-bible-editor.js") < 0)
    _failBE("Bible Editor.cmd no longer starts the validated local editor launcher");
  if (!/if \(onSave\(draft\) !== false\) closeModal\(\)/.test(_bePage))
    _failBE("capForm closes unconditionally after onSave again — a failed async Update Bible write would eat the user's edited values");

  // v2 (2026-07-28): the editor can now OPEN and OVERWRITE capability_bible.js, which is
  // HAND-COMMENTED. The load-bearing property is that an UNEDITED open→save is a no-op: untouched
  // entries re-emit as their original source lines and every comment survives in place. Without
  // this pin, a serializer change could silently reformat 175 entries and bury the real diff.
  var _capSerialize = new Function(_serM[0] + "\nreturn serializeCapabilityBible;")();
  var _capSrc = _src("capability_bible.js").replace(/\r\n/g, "\n");
  var _capLines = _capSrc.split("\n"), _cs = -1, _ce = -1, _ci;
  for (_ci = 0; _ci < _capLines.length; _ci++) if (/^var\s+CAPABILITY_BIBLE\s*=\s*\{/.test(_capLines[_ci])) { _cs = _ci; break; }
  for (_ci = _cs + 1; _ci < _capLines.length; _ci++) if (/^\};/.test(_capLines[_ci])) { _ce = _ci; break; }
  if (_cs < 0 || _ce < 0) _failBE("capability_bible.js data block not found — the editor's parser keys on `var CAPABILITY_BIBLE={` and a column-0 `};`");
  var _capVals = new Function(_capSrc + "\nreturn CAPABILITY_BIBLE;")();
  var _capEntries = [], _lead = [];
  for (_ci = _cs + 1; _ci < _ce; _ci++) {
    var _cl = _capLines[_ci], _cm = _cl.match(/^\s*"([^"]+)"\s*:\s*\{/);
    if (_cm) { _capEntries.push({ key: _cm[1], line: _cl, obj: _capVals[_cm[1]], lead: _lead, dirty: false }); _lead = []; }
    else _lead.push(_cl);
  }
  var _capOut = _capSerialize({ prefix: _capLines.slice(0, _cs + 1).join("\n") + "\n", suffix: "\n" + _capLines.slice(_ce).join("\n"), entries: _capEntries });
  if (_capOut !== _capSrc) {
    var _cd = 0; while (_cd < _capOut.length && _capOut[_cd] === _capSrc[_cd]) _cd++;
    _failBE("an UNEDITED capability_bible open→save is not a no-op — first divergence at char " + _cd +
      " (…" + JSON.stringify(_capSrc.slice(Math.max(0, _cd - 40), _cd + 40)) + "). Saving would reformat entries the user never touched.");
  }
  if (!_capEntries.length) _failBE("the capability parser found ZERO entries — the format assumption (one entry per line) has broken");
  // ...and the same again with EVERY entry marked dirty, which is what forces emit() to run. The
  // no-op check above only exercises the raw-line path, so on its own it leaves the emitter — the
  // code that actually writes your edits — completely untested (found by sabotage, 2026-07-28).
  // emit() is byte-faithful to the hand-written style for all 175 entries today; pinning that
  // means an editor save can never silently reformat the file around the line you changed.
  var _capDirty = _capEntries.map(function (e) { return { key: e.key, line: e.line, obj: e.obj, lead: e.lead, dirty: true }; });
  var _capOut2 = _capSerialize({ prefix: _capLines.slice(0, _cs + 1).join("\n") + "\n", suffix: "\n" + _capLines.slice(_ce).join("\n"), entries: _capDirty });
  if (_capOut2 !== _capSrc) {
    var _cd2 = 0; while (_cd2 < _capOut2.length && _capOut2[_cd2] === _capSrc[_cd2]) _cd2++;
    _failBE("serializeCapabilityBible's emit() no longer reproduces the file's own entry format — an edited save would reformat every entry it touches. First divergence at char " + _cd2 +
      " (…" + JSON.stringify(_capSrc.slice(Math.max(0, _cd2 - 40), _cd2 + 40)) + "\n     vs …" + JSON.stringify(_capOut2.slice(Math.max(0, _cd2 - 40), _cd2 + 40)) + ")");
  }
  var _capEdited = _capEntries.map(function (e) { return { key: e.key, line: e.line, obj: e.obj, lead: e.lead, dirty: false }; });
  _capEdited[0].obj = JSON.parse(JSON.stringify(_capEdited[0].obj));
  _capEdited[0].obj.effect = String(_capEdited[0].obj.effect || "") + " [dirty-path fixture]";
  _capEdited[0].dirty = true;
  var _capOut3 = _capSerialize({ prefix: _capLines.slice(0, _cs + 1).join("\n") + "\n", suffix: "\n" + _capLines.slice(_ce).join("\n"), entries: _capEdited });
  if (_capOut3 === _capSrc || _capOut3.indexOf("[dirty-path fixture]") < 0)
    _failBE("serializeCapabilityBible's dirty edit path ignored the changed object — raw source lines are masking a dead emitter");
} catch (e) { console.error("BIBLE EDITOR CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── VOICE LAB CONTRACT (v1.492, author de-branding experiment) ───────────────────────────
// author_voice_lab.html tests whether 12 shared attribute dials re-create each author's voice
// with NO author name in the prompt (DOC/Research/DOC_author_voice.md). The page's pure core (attrs,
// baselines, prompt builders) is marker-delimited and evaluated here; the clauses below keep the
// lab in lockstep with data.js AUTHORS and keep the dial prompt genuinely name-free.
// #104 (2026-10-02, owner ruling: no author or series name anywhere): the distilled directives SHIP as
// data.js AUTHORS[].vc under neutral labels; the research names, the words that must never ship and the
// original name-bearing directives live in dev/author-controls.js (AUTHOR_CONTROLS), loaded by the lab
// only. Clause ④ now reads its forbidden words from THERE and scans the shipped table itself (⑧), and
// ⑨ keeps the controls file out of the app shell.
try {
  var _failVL = function (msg) { console.error("VOICE LAB CONTRACT: " + msg); process.exit(1); };
  var _pageVL = _src("author_voice_lab.html");
  // ① The pure core is extractable and DOM/fetch-free (the testability seam).
  var _mVL = _pageVL.match(/\/\* >>> VOICE LAB CORE[\s\S]*?\*\/([\s\S]*?)\/\* <<< VOICE LAB CORE \*\//);
  if (!_mVL || _mVL[1].length < 1000) _failVL("core markers missing — the pure logic block is the node-test seam; do not remove or rename the markers.");
  var _coreVL = _mVL[1];
  if (/document\.|window\.|fetch\(|localStorage/.test(_coreVL)) _failVL("core block touches DOM/fetch/localStorage — it must stay pure so this contract can execute it.");
  var _labVL = (new Function(_coreVL +
    "; return {attrs: VOICE_ATTRS, base: VOICE_BASELINES, dev: VOICE_DEVICES, flavor: VOICE_FLAVOR, passage: TEST_PASSAGE, band: voiceBand, directive: buildStyleDirective, rewrite: buildRewritePrompt, control: buildControlPrompt, distPrompt: buildDistilledPrompt};"))();
  // ② 12 attributes, 5 non-empty bands each; band mapping covers 1..10.
  if (_labVL.attrs.length !== 12) _failVL("expected 12 attributes, found " + _labVL.attrs.length + " — update DOC/Research/DOC_author_voice.md and this contract together if the space changes.");
  _labVL.attrs.forEach(function (a) {
    if (!a.bands || a.bands.length !== 5 || a.bands.some(function (b) { return !b || b.length < 10; })) _failVL("attribute '" + a.id + "' does not have 5 real band texts.");
    if (_labVL.band(a, 1) !== a.bands[0] || _labVL.band(a, 5) !== a.bands[2] || _labVL.band(a, 10) !== a.bands[4]) _failVL("band mapping broken for '" + a.id + "' (1/5/10 must hit bands 0/2/4).");
  });
  // ③ Two-way lockstep with data.js AUTHORS: every author has baseline+flavor; no orphan baselines.
  var _dataVL = _src("data.js");
  var _segVL = _dataVL.slice(_dataVL.indexOf("var AUTHORS"), _dataVL.indexOf("];", _dataVL.indexOf("var AUTHORS")));
  var _idsVL = [], _namesVL = [], _reVL = /\{id:"(\w+)",nm:"([^"]+)"/g, _mmVL;
  while ((_mmVL = _reVL.exec(_segVL))) { _idsVL.push(_mmVL[1]); _namesVL.push(_mmVL[2]); }
  if (_idsVL.length < 10) _failVL("could not parse AUTHORS from data.js (found " + _idsVL.length + " ids) — the parse regex needs updating.");
  // #104: the shipped table (data.js executes clean in node: constants only) and the dev-only controls.
  var _authorsVL = (new Function(_dataVL + "; return AUTHORS;"))();
  var _ctlSrcVL = _src("dev/author-controls.js");
  var _ctlVLmap = (new Function(_ctlSrcVL + "; return AUTHOR_CONTROLS;"))();
  _labVL.dist = {}; _authorsVL.forEach(function (a) { if (a.id) _labVL.dist[a.id] = a.vc; });
  _idsVL.forEach(function (id) {
    var b = _labVL.base[id];
    if (!b) _failVL("author '" + id + "' (data.js) has NO baseline — a new author needs ratings in the same commit.");
    _labVL.attrs.forEach(function (a) {
      var v = b[a.id];
      if (typeof v !== "number" || v < 1 || v > 10 || v % 1 !== 0) _failVL("baseline " + id + "." + a.id + " = " + v + " — must be an integer 1..10.");
    });
    if (Object.keys(b).length !== 12) _failVL("baseline '" + id + "' has stray keys beyond the 12 attributes.");
    if (!_labVL.flavor[id] || _labVL.flavor[id].length < 80) _failVL("author '" + id + "' has no flavor reference passage.");
    if (!_labVL.dist[id] || _labVL.dist[id].length < 100) _failVL("author '" + id + "' has no shipped directive (data.js vc under 100 chars) — the distilled directive IS the voice now (#104).");
  });
  Object.keys(_labVL.base).forEach(function (id) { if (_idsVL.indexOf(id) < 0) _failVL("baseline '" + id + "' has no matching author in data.js — remove it or fix the id."); });
  // ④ The dial prompt is genuinely name-free for EVERY author at baseline (the whole point).
  //    #104: the forbidden words come from dev/author-controls.js — each research name split into its
  //    words, plus that voice's `marks` (series titles, signature characters) as whole phrases. The
  //    shipped labels (data.js nm) are no longer the source: they are neutral by design, and a guard
  //    that read them would guard nothing.
  var _tokensVL = [], _ctlIdsVL = Object.keys(_ctlVLmap);
  if (_ctlIdsVL.length < 10) _failVL("dev/author-controls.js holds " + _ctlIdsVL.length + " entries — the research record is the forbidden-word source and cannot be thin.");
  _ctlIdsVL.forEach(function (id) {
    var c = _ctlVLmap[id];
    if (_idsVL.indexOf(id) < 0) _failVL("author-controls entry '" + id + "' has no matching voice in data.js — remove it or fix the id.");
    if (!c || !c.nm || !c.vc || c.vc.length < 50 || !Array.isArray(c.marks) || !c.marks.length) _failVL("author-controls entry '" + id + "' needs nm, marks[] and the original vc.");
    c.nm.split(/[^A-Za-z]+/).forEach(function (t) { if (t.length >= 3) _tokensVL.push(t.toLowerCase()); });
    c.marks.forEach(function (m) { _tokensVL.push(String(m).toLowerCase()); });
  });
  var _escVL = function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
  var _carriesVL = function (text) { var low = String(text).toLowerCase(), hit = null; _tokensVL.some(function (t) { if (new RegExp("\\b" + _escVL(t) + "\\b").test(low)) { hit = t; return true; } }); return hit; };
  // ⑧ (#104) THE SHIPPING GUARANTEE: no field of any data.js AUTHORS entry carries a research name or a
  //    mark — label, blurb, directive, content DNA. This is the clause the Clear-for-Release row closed on.
  _authorsVL.forEach(function (a) {
    ["nm", "blurb", "vc", "contentDNA"].forEach(function (k) {
      var hit = _carriesVL(a[k] || "");
      if (hit) _failVL("data.js AUTHORS '" + (a.id || "(default)") + "'." + k + " carries '" + hit + "' — an author or series name is shipping in the prose-voice table (#104).");
    });
  });
  // ⑨ (#104) The controls file is the lab's alone: never in index.html, never in the engine manifest.
  if (_src("index.html").indexOf("author-controls") >= 0) _failVL("index.html loads dev/author-controls.js — the research names would ship in the app shell (#104).");
  if (_src("dev/engine-manifest.js").indexOf("author-controls") >= 0) _failVL("dev/engine-manifest.js lists author-controls.js — it is not engine code and must not load with it (#104).");
  if (_pageVL.indexOf('<script src="dev/author-controls.js">') < 0) _failVL("author_voice_lab.html no longer loads dev/author-controls.js — the control arm has no directives (#104).");
  //    ④ continued: the lab's two name-free arms, scanned with the same words.
  _idsVL.forEach(function (id) {
    var _arms = [
      { kind: "dial", p: _labVL.rewrite(_labVL.directive(_labVL.base[id]), _labVL.passage, _labVL.dev[id] || []) },
      { kind: "distilled", p: _labVL.distPrompt(_labVL.dist[id], _labVL.passage) }
    ];
    _arms.forEach(function (arm) {
      var low = (arm.p.system + "\n" + arm.p.user).toLowerCase(), _hitVL = _carriesVL(low);
      if (_hitVL) _failVL(arm.kind + " prompt for '" + id + "' contains author-name token '" + _hitVL + "' — the no-name guarantee is broken.");
      if (low.indexOf("never name, reference, or imitate-by-name") < 0) _failVL(arm.kind + " prompt lost the never-name guard clause.");
      if (arm.p.user.indexOf(_labVL.passage) < 0) _failVL(arm.kind + " prompt does not embed the passage verbatim.");
    });
  });
  // ⑤ The control prompt embeds the real vc (the control arm works).
  var _ctlVL = _labVL.control("VOICE DIRECTIVE SENTINEL", _labVL.passage);
  if (_ctlVL.user.indexOf("VOICE DIRECTIVE SENTINEL") < 0 || _ctlVL.user.indexOf(_labVL.passage) < 0) _failVL("control prompt does not embed the vc directive + passage.");
  // ⑥ The v1.360 class: the satellite must be in sw.js's network-first allowlist or the SW pins it
  //    stale. _swAllowlistHas reads the REGEX LITERAL, not the whole file — a comment mention must
  //    not satisfy this (sabotage S3 proved indexOf-on-the-file was vacuous exactly that way).
  if (!_swAllowlistRegex()) _failVL("could not locate sw.js's network-first regex — the fetch-handler shape changed; update this contract.");
  if (!_swAllowlistHas("author_voice_lab")) _failVL("author_voice_lab is missing from sw.js's network-first REGEX — the SW will pin the page stale (the v1.360 bug_tracker lesson).");
  // ⑦ The browser seam + stub mode exist (satellite testability rule, 2026-07-29).
  if (_pageVL.indexOf("__voiceLabTest") < 0) _failVL("the window.__voiceLabTest seam is gone — satellites with logic must stay drivable.");
  if (_pageVL.indexOf("stub=1") < 0) _failVL("stub mode (?stub=1) is gone — UI verification without a key depends on it.");
  console.log("[voice-lab] contract OK — " + _idsVL.length + " voices × 12 dials, prompts and the shipped table name-free (" + _tokensVL.length + " forbidden words)");
} catch (e) { console.error("VOICE LAB CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── BLUEPRINT DESIGNER CONTRACT (#192, class roster — v1.637) ────────────────────────────
// blueprint-designer.html gained Custom Classes + Available Classes (customClasses /
// availableClasses in the .blueprint schema; the pure halves — normalize/validate/roster —
// live in game.js and are engine-tested). These source pins keep the page's half honest,
// and pay the designer's outstanding seam debt (satellite testability rule 2026-07-29).
try {
  var _fsBD = require("fs"), _pathBD = require("path");
  var _failBD = function (msg) { console.error("BLUEPRINT DESIGNER CONTRACT: " + msg); process.exit(1); };
  var _pageBD = _src("blueprint-designer.html");
  // ① The browser test seam exists (the designer owed one since 2026-07-29).
  if (_pageBD.indexOf("window.__bpdTest") < 0) _failBD("the designer's window test seam is gone — satellites with logic must stay drivable.");
  // ② class_bible.js is loaded — the Available Classes roster's base half reads classDefs(),
  //    which throws without CLASS_BIBLE (the page shipped without it before #192).
  if (!/<script src=["']class_bible\.js["']><\/script>/.test(_pageBD)) _failBD("class_bible.js script tag missing — classDefs() has no data and the class sections crash at render.");
  // ③ The checkable roster is BUILT from the shared blueprintClassList (game.js) — a hand-rolled
  //    base list here would silently diverge from what the creation wizard will later offer.
  if (_pageBD.indexOf("blueprintClassList(") < 0) _failBD("the Available Classes section no longer reads blueprintClassList() — designer and engine rosters can now diverge.");
  // ④ Field routing goes through FIELD_ROOTS for all three new sections (the bestiary-notes
  //    split-brain lesson: private routing breaks the breakout editor invisibly).
  ["cclass:", "cabil:", "cfeat:"].forEach(function (kk) { if (_pageBD.indexOf(kk) < 0) _failBD("FIELD_ROOTS lost the '" + kk + "' route — field edits/breakout for that section are silently dead."); });
  // ⑤ The section wiring exists (add-class control + availability checkboxes).
  if (_pageBD.indexOf("addcclass") < 0) _failBD("the + Add custom class control is gone.");
  if (_pageBD.indexOf("data-avcls") < 0) _failBD("the availability checkboxes are gone.");
  // ⑥ (v0.37) The engine chain is load-complete for api.js: its top-level NOTE_BUILDERS array
  //    evaluates clock.js/identity.js/tag_table.js builder functions at load, so a missing tag
  //    aborts api.js BEFORE callGM exists — every designer LLM feature died this way from
  //    v1.581 to v0.37 (the #17 hand-copied-list rot class). Each tag must exist AND precede api.js.
  var _apiAtBD = _pageBD.indexOf("<script src=\"api.js\">");
  if (_apiAtBD < 0) _failBD("api.js script tag not found — the tag-shape changed; update this contract.");
  ["clock.js", "identity.js", "tag_table.js"].forEach(function (dep) {
    var at = _pageBD.indexOf("<script src=\"" + dep + "\">");
    if (at < 0) _failBD(dep + " script tag missing — api.js will abort at NOTE_BUILDERS and callGM never exists (dead LLM features).");
    if (at > _apiAtBD) _failBD(dep + " loads AFTER api.js — NOTE_BUILDERS still evaluates into a ReferenceError.");
  });
  // ⑦ (#227, v0.38) The World Ages ladder. Field routing MUST go through FIELD_ROOTS (clause ④'s
  //    lesson) or the breakout editor silently edits nothing, and the add control must exist or
  //    an author can only get a ladder by hand-editing JSON. The empty-husk delete matters too:
  //    normalizeBlueprint reads ABSENT as "no ceiling", so a stranded [] would be written into
  //    every saved blueprint and mean something the author never chose.
  if (_pageBD.indexOf("dt:") < 0) _failBD("FIELD_ROOTS lost the 'dt:' route — World Ages edits are silently dead.");
  if (_pageBD.indexOf("adddt") < 0) _failBD("the + Add age control is gone — a ladder could only be authored by hand-editing JSON.");
  if (_pageBD.indexOf("delete bp.deepTime") < 0) _failBD("removing the last rung no longer drops the field — an empty husk would ship in every saved blueprint.");
  // ⑧ (v0.39, owner call 2026-09-01) Save never blocks; Publish still gates. A blueprint is
  //    authored over several sittings, so an incomplete one MUST be savable to a file — every
  //    file consumer re-validates on open. The cloud library does NOT (game.js E19: startGame
  //    consumes library blueprints without validateBlueprint), so Publish is the one gate that
  //    keeps a half-built skeleton out of it. The save status must still name unreadiness.
  var _saveBD = _pageBD.slice(_pageBD.indexOf('getElementById("btn-save").addEventListener'), _pageBD.indexOf('beforeunload'));
  var _pubBD = _pageBD.slice(_pageBD.indexOf('getElementById("btn-publish").addEventListener'), _pageBD.indexOf('function closeLibModal'));
  if (_saveBD.length < 50 || _pubBD.length < 50) _failBD("could not locate the Save/Publish handlers — the page shape changed; update this contract.");
  if (/Can't save/.test(_saveBD) || /if\s*\(err\)\s*\{[^}]*return;/.test(_saveBD)) _failBD("Save refuses an incomplete blueprint again — multi-sitting authoring is broken (completeness is a PUBLISH gate).");
  if (_saveBD.indexOf("not publish-ready") < 0) _failBD("the save status no longer names unreadiness — a half-finished save would read as done (silent-failure class).");
  if (_pubBD.indexOf("designerValidate()") < 0 || !/Can't publish/.test(_pubBD)) _failBD("Publish lost its validation gate — an incomplete blueprint can reach the cloud library, which startGame consumes unvalidated (E19 crash class).");
  // ⑨ (v0.40) The LLM gate consults the gateway route: a signed-in keyless player must not be
  //    refused before gmViaServer() is asked (the #44 starter-set build hit exactly this wall).
  if (!/gmViaServer\(\)/.test(_pageBD.slice(_pageBD.indexOf("function llmReady"), _pageBD.indexOf("function llmChoices")))) _failBD("llmReady no longer consults gmViaServer() — signed-in keyless players are refused every LLM feature.");
  ["secret", "revealAct"].forEach(function(k){if(_pageBD.indexOf('"npc",i,0,"'+k+'"')<0)_failBD("#333 designer secret fields: missing "+k+" control");});
  if(_pageBD.indexOf("secrets/hooks into that NPC's notes")>=0||_pageBD.indexOf("secrets, behavioral hooks")>=0)_failBD("#333 authoring instructions still put gated secrets in immediate notes");
  var _genBD=_fsBD.readFileSync(_pathBD.join(__dirname,"..","campaign_generator.js"),"utf8");
  if(_genBD.indexOf('"revealAct"')<0||_genBD.indexOf('"secret"')<0)_failBD("#333 generator schema omits structured secret fields");
  var _gateBD={bp:{npcs:[{}]}};_gateBD.FIELD_ROOTS={npc:function(i){return _gateBD.bp.npcs[i];}};
  require("vm").runInNewContext(_pageBD.slice(_pageBD.indexOf("function bpFieldSet("),_pageBD.indexOf("function onField(")),_gateBD);
  _gateBD.bpFieldSet("npc",0,0,"revealAct","3");if(_gateBD.bp.npcs[0].revealAct!==3)_failBD("#333 reveal-act editing must produce a number before Publish validation");
  _gateBD.bpFieldSet("npc",0,0,"revealAct","3oops");if(_gateBD.bp.npcs[0].revealAct!=="3oops")_failBD("#333 reveal-act editing must retain invalid input for a loud validation error");
  console.log("[blueprint-designer] contract OK — class roster + World Ages + secret gates wired, seam present, save-free/publish-gated, gateway-aware");
} catch (e) { console.error("BLUEPRINT DESIGNER CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── SATELLITE PALETTE CONTRACT (#312 ②, v1.781) ─────────────────────────────
// A satellite that links satellite.css defines NO :root tokens of its own (one palette, not
// three accents across a two-click journey), and every token it uses is defined in that stylesheet or its shared theme import.
try {
  var _spFs = require("fs"), _spPath = require("path");
  var _spFail = function (msg) { console.error("SATELLITE PALETTE CONTRACT: " + msg); process.exit(1); };
  var _spCss = _src("satellite.css");
  if (_spCss.indexOf('@import url("website/themes.css");') < 0) _spFail("satellite.css lost its shared themes import");
  _spCss += "\n" + _src("website/themes.css");
  var _spDefined = {}; (_spCss.match(/(--[a-z0-9-]+)\s*:/g) || []).forEach(function (t) { _spDefined[t.replace(/\s*:$/, "")] = 1; });
  if (_spCss.indexOf("prefers-reduced-motion") < 0 || _spCss.indexOf("pointer:coarse") < 0) _spFail("satellite.css lost the accessibility floor (reduced motion / 44px targets)");
  var _spLinked = 0;
  _spFs.readdirSync(_spPath.join(__dirname, "..")).filter(function (f) { return /\.html$/.test(f) && f !== "index.html"; }).forEach(function (f) {
    var _h = _spFs.readFileSync(_spPath.join(__dirname, "..", f), "utf8");
    if (_h.indexOf('href="satellite.css"') < 0) return;
    _spLinked++;
    if (/\n[ \t]*:root\s*\{[^}]*--[a-z]/.test(_h)) _spFail(f + " links satellite.css AND defines its own :root tokens — the palette forks again");
    (_h.match(/var\((--[a-z0-9-]+)/g) || []).forEach(function (u) { var t = u.slice(4); if (!_spDefined[t]) _spFail(f + " uses " + t + " which satellite.css does not define"); });
  });
  if (_spLinked < 5) _spFail("fewer than five satellites link satellite.css (" + _spLinked + ") — the shared palette is not in use");
  console.log("[#312] satellite palette contract OK — " + _spLinked + " page(s) on satellite.css, no forked :root tokens");
} catch (e) { console.error("SATELLITE PALETTE CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── HOME PAGE CONTRACT (#290, v1.765) ────────────────────────────────────────
// home.html is a READ surface: it may write ONE key (the blueprint handoff) and nothing else;
// the shelf is a curated catalog of ORIGINAL blueprints (licensed fixtures are release blockers);
// the handoff name is shared through globals.js so the wizard and the page cannot drift apart.
try {
  var _hpFs = require("fs"), _hpPath = require("path");
  var _hpFail = function (msg) { console.error("HOME PAGE CONTRACT: " + msg); process.exit(1); };
  var _hp = _src("home.html");
  if (_hp.indexOf("window.__homeTest") < 0) _hpFail("the test seam is gone — satellites with logic must stay drivable.");
  if (/loadState\(|saveCore\(|saveAll\(/.test(_hp)) _hpFail("home.html touches the game's state writers — it is a read surface.");
  if (!/<script src="globals\.js">/.test(_hp) || _hp.indexOf("HOME_PENDING_BP_K") < 0) _hpFail("the handoff key must come from globals.js (HOME_PENDING_BP_K), never a local literal.");
  if (/<script src="game\.js">|<script src="ui-/.test(_hp)) _hpFail("home.html must not load game.js or any ui-*.js — it reads, it never plays.");
  // The allowlist pin reads the REGEX LITERAL (audit G3) — this used to be a whole-file indexOf,
  // which sw.js's own prose roster of satellite names satisfies without the regex naming home.html.
  if (!_swAllowlistRegex()) _hpFail("could not locate sw.js's network-first regex — the fetch-handler shape changed; update this contract.");
  if (!_swAllowlistHas("home\\.html")) _hpFail("sw.js network-first REGEX lacks home.html — the SW would pin it stale.");
  if (_src("sw.js").indexOf('pathname.indexOf("/maps/") === 0') < 0) _hpFail("sw.js lacks the network-first /maps/ handler — a Maps2 publish would stay pinned stale (#879).");
  if (_hp.indexOf('id="go-maps"') < 0 || _hp.indexOf('location.href="maps/index.html"') < 0) _hpFail("home.html Extras lacks the Map Maker button (#go-maps -> maps/index.html; #879).");
  if (_hp.indexOf('id="go-roller"') < 0 || _hp.indexOf('location.href="roller/index.html"') < 0) _hpFail("home.html Extras lacks the Dice Roller button (#go-roller -> roller/index.html; #879).");
  ["maps/index.html", "maps/RELEASE.json", "roller/index.html"].forEach(function (rel) {
    if (!_hpFs.existsSync(_hpPath.join(__dirname, "..", rel))) _hpFail("Extras target missing on disk: " + rel + " (#879).");
  });
  ["shelf", "mine", "extras"].forEach(function (id) {
    var m = new RegExp('<section id="' + id + '">\\s*<details class="sec">', "").test(_hp);
    if (!m) _hpFail("home.html #" + id + " must be collapsible and collapsed by default (<details class=\"sec\"> without open; #880).");
  });
  if (/<section id="play">[\s\S]*?<\/section>/.exec(_hp)[0].indexOf("<details") >= 0) _hpFail("home.html #play must stay open and non-collapsible (#880).");
  var _hpCat = JSON.parse(_hpFs.readFileSync(_hpPath.join(__dirname, "..", "samples", "catalog.json"), "utf8"));
  if (!Array.isArray(_hpCat) || !_hpCat.length) _hpFail("samples/catalog.json is empty or not a list.");
  _hpCat.forEach(function (c) {
    if (!c.name || !c.file) _hpFail("catalog entry lacks name/file: " + JSON.stringify(c));
    if (/runelords|planescape|annihilation|modeltestcampaign/i.test(c.file)) _hpFail("catalog lists a licensed-IP or test fixture: " + c.file);
    if (!_hpFs.existsSync(_hpPath.join(__dirname, "..", "samples", c.file))) _hpFail("catalog entry file missing: " + c.file);
  });
  var _hpUb = _src("ui-browsers.js");
  if (/id="quick"|id="qs-go"|samples\/characters\/catalog.json/.test(_hp)) _hpFail("Quick Start was retired from Home by owner request; it must not render or load heroes.");
  var _hpHeroes = JSON.parse(_fsBE.readFileSync(_pathBE.join(__dirname, "..", "samples", "characters", "catalog.json"), "utf8"));
  if (!Array.isArray(_hpHeroes) || _hpHeroes.length < 3) _hpFail("the quick start needs three pre-made heroes (#307) — catalog has " + (_hpHeroes && _hpHeroes.length));
  _hpHeroes.forEach(function (h) { var _w = JSON.parse(_fsBE.readFileSync(_pathBE.join(__dirname, "..", "samples", "characters", h.file), "utf8")); if (!_w || _w.type !== "character" || !_w.character || !_w.character.name || !_w.character.cls) _hpFail("hero " + h.file + " is not a .char wrapper with a named, classed sheet"); });
  if (_hpUb.indexOf("function consumeHomeQuickStart") < 0 || _hpUb.indexOf("startGame(char,tone.nm,tone.vc") < 0) _hpFail("consumeHomeQuickStart must start the campaign through startGame (#307).");
  if (_hpUb.indexOf("function consumeHomeBlueprint") < 0 || _hpUb.indexOf("_applyBlueprint(rec.bp)") < 0) _hpFail("consumeHomeBlueprint must route through _applyBlueprint (the wizard's one choke point).");
  if (_hp.indexOf("String(meta.blurb||bp.premise||\"\")") < 0) _hpFail("the shelf card must prefer the curated blurb over the premise, premise as the fallback (#445 — all five cards ended mid-sentence on the premise).");
  /* #810: the Home shelf has ONE sender (sendBlueprint); Open in designer is its `designer` row, whose slot is the incoming one */
  if (_hp.indexOf('"bpd_draft_v1"') >= 0 || _hp.indexOf('designer:{slot:BPD_INCOMING_K,page:"blueprint-designer.html",') < 0 || _hp.indexOf("function openInDesigner(bp){return sendBlueprint(bp,HOME_SENDS.designer);}") < 0 || _hp.indexOf("localStorage.setItem(send.slot,text)") < 0) _hpFail("Open-in-designer must write the incoming slot (BPD_INCOMING_K, globals.js), never the designer's autosave slot — that overwrite destroyed unsaved drafts (#439).");
  _hpCat.forEach(function (c) { if (!c.blurb || String(c.blurb).length > 240) _hpFail("catalog entry '" + c.name + "' needs a player-facing blurb of at most 240 characters — the card cuts at 240 (#445)."); });
  console.log("[#290] home page contract OK — read-only surface, shared handoff key, " + _hpCat.length + " curated original(s)");
} catch (e) { console.error("HOME PAGE CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── CHARACTER EDITOR CONTRACT (#62, v1.767) ──────────────────────────────────
// character_editor.html edits a PORTABLE sheet and never a campaign: no state writers, no
// game.js / ui-*.js; the .char wrapper is the game's own; class/spell/skill references resolve
// through the loaded bibles; every field lives in the FIELDS/LISTS registries; seam present.
try {
  var _ceFail = function (msg) { console.error("CHARACTER EDITOR CONTRACT: " + msg); process.exit(1); };
  var _ce = _src("character_editor.html");
  if (_ce.indexOf("window.__ceTest") < 0) _ceFail("the test seam is gone — satellites with logic must stay drivable.");
  if (/loadState\(|saveCore\(|saveAll\(/.test(_ce)) _ceFail("the editor touches the game's state writers — it edits a portable sheet, never a campaign.");
  if (/<script src="game\.js">|<script src="ui-/.test(_ce)) _ceFail("the editor must not load game.js or any ui-*.js.");
  ["capability_bible.js", "class_bible.js", "skills_bible.js", "item_bible.js", "helpers.js"].forEach(function (f) {
    if (_ce.indexOf('<script src="' + f + '">') < 0) _ceFail(f + " is not loaded — class/spell/skill/item references would not resolve.");
  });
  if (_ce.indexOf('{ver:SAVE_VER,type:"character",character:ch}') < 0) _ceFail("the .char wrapper drifted from the game's own {ver:SAVE_VER,type:\"character\",character} (#599 a: the stamp is the constant, never a literal).");
  if (_src("ui-browsers.js").indexOf('{ver:SAVE_VER,type:"character",character:portableSheet(sheet)}') < 0) _ceFail("the game's own .char wrapper (ui-browsers.js) must stamp ver:SAVE_VER through portableSheet.");
  if (_ce.indexOf("var FIELDS=") < 0 || _ce.indexOf("var LISTS=") < 0) _ceFail("the FIELDS/LISTS registries are gone — fields would be hand-built forms again.");
  ["abilities", "spells", "inventory", "languages", "conditions", "relationships", "saveModifiers", "storyBeats", "coreMemories"].forEach(function (k) {
    if (!(new RegExp('\\{k:"' + k + '",title:')).test(_ce)) _ceFail("v10 list field '" + k + "' has no LISTS entry — unreachable in the editor.");
  });
  // The allowlist pin reads the REGEX LITERAL (audit G3) — a whole-file indexOf was satisfied by
  // sw.js's prose roster of satellite names in the comment directly above the regex.
  if (!_swAllowlistRegex()) _ceFail("could not locate sw.js's network-first regex — the fetch-handler shape changed; update this contract.");
  if (!_swAllowlistHas("character_editor")) _ceFail("sw.js network-first REGEX lacks character_editor — the SW would pin it stale.");
  // #476 (owner field report 2026-09-27, "HTTP 401" on Load from library): signed-in means a server URL AND a token; a
  // 401 is the session, never a bare status; one retry after re-reading the stored session (a page opened before the
  // game re-signed in holds the old token in memory); the boot probes the account so a dead session shows before a click.
  if (!/function signedIn\(\)\{[^}]*isServerMode\(\)&&storageAdapter\.hasToken\(\)/.test(_ce)) _ceFail("#476: signedIn() must require a token, not just a server URL — a URL with no session sent unauthenticated library calls.");
  if (_ce.indexOf("storageAdapter.reloadSession()") < 0) _ceFail("#476: a 401 must retry once after re-reading the stored session.");
  if (_ce.indexOf("var SESSION_MSG=") < 0 || !/\/HTTP 401\/\.test\(/.test(_ce)) _ceFail("#476: a 401 must map to the sign-in-again message, never a bare HTTP 401.");
  if (_ce.indexOf("storageAdapter.fetchAccount(") < 0) _ceFail("#476: the editor must probe the account at boot so a dead session shows before the first click.");
  console.log("[#62] character editor contract OK — portable-sheet surface, wrapper pinned, 9 list fields registered");
} catch (e) { console.error("CHARACTER EDITOR CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── ADMISSION CONTRACT (#599 b, v1.1197) ──────────────────────────────────────
// ONE registry admits a character sheet (admission.js: SHEET_ADMISSION, sheetAdmit). DERIVED, never listed by hand: every
// call of a per-sheet step outside admission.js is a hand-run step at a door unless an EXEMPT row names the function with
// its reason; every DOOR runs sheetAdmit before its first effect. The doors are DERIVED too (§5.3: a name list is not
// enough): every INSTALL SINK in a root file — a `.charSheet=` or `worldState.character=` assignment, a roster push that
// carries a charSheet — makes its enclosing function a door, unless an INTERNAL row names it with its reason (a sheet
// already live in this campaign changing seats); the two previews, which install nothing, are listed with their effect.
// A new door, a copied step, a new sink in an unlisted file or an admission moved after a write fails here. Comment-blind,
// like the editor contract above.
try {
  var _adFail = function (msg) { console.error("ADMISSION CONTRACT: " + msg); process.exit(1); };
  var _adCode = _stripComments;   /* the ONE scanner (review (b) 3) */
  /* the per-sheet steps a door may not run by hand: the registry's own gates and heals, and the version gate and the name heals
     (review (b) 7 — a door that re-runs them beside sheetAdmit is the eighth copy the registry exists to prevent). keyedStores,
     ensureV10Arrays and relationshipMigrateSheet stay out: they are also this campaign's own load-time heals, in every host. */
  var _adSteps = ["identitySheetAdmit(", "portraitAdmit(", "sceneFieldsCross(", "adoptSheetItemDefs(", "voicePinsFill(", "stashCopyMark(", "clampImportedCharacter(",
    "sheetVersionRefused(", "migrateAncestryNames(", "migrateCharClassNames(", "migrateCapabilityRenames(", "migrateSpellDisplayNames("];
  /* an EXEMPT row names ONE step in ONE unit, with its reason, and must match a live site (review (b) 8: a whole-function
     exemption would have hidden any step added there later) */
  var _adExempt = [
    { file: "helpers.js", fn: "portraitsSanitizeWorld", step: "portraitAdmit(", why: "a world-level sweep over every portrait at the .tnd import — not a sheet door" },
    { file: "game.js", fn: "applyBlueprint", step: "identitySheetAdmit(", why: "a blueprint's NPC seed is a roster entry with no sheet; the identity gate alone applies" },
    { file: "helpers.js", fn: "npcPortraitWrite", step: "portraitAdmit(", why: "image-only assignment to an existing NPC owner; sheet admission would alter unrelated character fields" },
    { file: "game.js", fn: "applyBlueprint", step: "portraitAdmit(", why: "an authored NPC image enters a sheetless roster row; character-sheet admission would fabricate unrelated sheet fields" },
    { file: "tag_table.js", fn: "tag NPC_MERGE", step: "voicePinsFill(", why: "the merge fills the canon's empty voice slots from the duplicate's — a fold of two sheets already admitted, not an admission (#543)" },
    /* this campaign's OWN sheets at load: the four NAME heals stay hand-run here (the registry's names entry is cross-mode only —
       a rename a portable copy may predate); everything else the load needs — the row heal, the stores, the portrait, the arrays,
       the relationship adapter — runs through the registry in SAME mode since (c) (inventoryAdmitWorld, §5.3) */
    { file: "state.js", fn: "migrateWorldState", step: "migrateAncestryNames(", why: "the load-time name heal of this campaign's own sheets (hero, roster) — a same-campaign rename catch-up, not an admission" },
    { file: "state.js", fn: "migrateWorldState", step: "migrateCharClassNames(", why: "the load-time name heal of this campaign's own sheets" },
    { file: "state.js", fn: "migrateWorldState", step: "migrateCapabilityRenames(", why: "the load-time name heal of this campaign's own sheets" },
    { file: "state.js", fn: "migrateWorldState", step: "migrateSpellDisplayNames(", why: "the load-time name heal of this campaign's own sheets" },
    { file: "storage-adapter.js", fn: "(top)", step: "migrateAncestryNames(", why: "the library LISTING heals a renamed ancestry for display and the diff; the adopting door admits the copy itself (#221)" },
    /* the character editor is a satellite with its own door (no world, no identity layer, no registry); (c) gave it the module's
       row editor and the module's own heal (invHealSheet, the same function the registry's inventory entry runs) — §4.4 */
    { file: "character_editor.html", fn: "(top)", step: "migrateAncestryNames(", why: "the editor's healChar on a loaded .char — the satellite's own door (it loads no registry)" },
    { file: "character_editor.html", fn: "(top)", step: "migrateCharClassNames(", why: "the editor's healChar — its own door" },
    { file: "character_editor.html", fn: "(top)", step: "migrateCapabilityRenames(", why: "the editor's healChar — its own door" },
    { file: "character_editor.html", fn: "(top)", step: "migrateSpellDisplayNames(", why: "the editor's healChar — its own door" }
  ], _adExSeen = {};
  var _adFs = require("fs"), _adRoot = require("path").join(__dirname, "..");
  var _adFiles = _adFs.readdirSync(_adRoot).filter(function (f) { return /\.(js|html)$/.test(f) && f !== "admission.js"; }), _adBad = [];
  /* the enclosing unit of a site: the nearest top-level `function name(` / `async function name(` or tag-table entry
     `{t:"NAME"` above it; _adEnd is the next such boundary (the unit's end) */
  var _adBounds = ["\nfunction ", "\nasync function ", "\n{t:\""];
  var _adFn = function (src, at) { var best = -1, kind = -1, i, p;
    for (i = 0; i < _adBounds.length; i++) { p = src.lastIndexOf(_adBounds[i], at); if (p > best) { best = p; kind = i; } }
    if (best < 0) return { name: "(top)", at: 0 };
    if (kind === 2) return { name: "tag " + src.slice(best + 5, src.indexOf("\"", best + 5)), at: best + 1 };
    var n0 = best + _adBounds[kind].length; return { name: src.slice(n0, src.indexOf("(", n0)), at: best + 1 }; };
  var _adEnd = function (src, from) { var end = -1, i, p; for (i = 0; i < _adBounds.length; i++) { p = src.indexOf(_adBounds[i], from); if (p >= 0 && (end < 0 || p < end)) end = p; } return end; };
  var _adBody = function (src, at) { var end = _adEnd(src, at + 10); return end > 0 ? src.slice(at, end) : src.slice(at); };
  _adFiles.forEach(function (f) {
    var src = _adCode(_src(f)), i, at, step;
    for (i = 0; i < _adSteps.length; i++) { step = _adSteps[i]; at = -1;
      while ((at = src.indexOf(step, at + 1)) >= 0) {
        if (src.slice(Math.max(0, at - 9), at) === "function ") continue;
        var fn = _adFn(src, at).name, exKey = f + " › " + fn + " › " + step;
        if (_adExempt.some(function (x) { return x.file === f && x.fn === fn && x.step === step; })) { _adExSeen[exKey] = 1; continue; }
        _adBad.push(f + " › " + fn + " calls " + step.slice(0, -1));
      } }
  });
  _adExempt.forEach(function (x) { if (!_adExSeen[x.file + " › " + x.fn + " › " + x.step]) _adFail("the EXEMPT row " + x.file + " › " + x.fn + " (" + x.step.slice(0, -1) + ") names no live site — remove it"); });
  if (_adBad.length) _adFail("a per-sheet step is hand-run outside the registry (route the door through sheetAdmit, or add an EXEMPT row naming the step with its reason): " + _adBad.join("; "));
  /* the DERIVED door census: every install sink names its door */
  /* a sink: a `.charSheet=` / `worldState.character=` assignment, or a wrapper literal that carries a sheet (`charSheet:x`,
     not null) — the literal, not the push, so a wrapper built into a variable and pushed later is seen too */
  var _adSink = /\.charSheet\s*=(?!=)|worldState\.character\s*=(?!=)|charSheet:\s*(?!null)[A-Za-z_$]/g;
  var _adInternal = [
    { file: "game.js", fn: "swapPlayerCharacter", why: "the hero swap — a companion's sheet already live in this campaign takes the hero's seat; the owners swap through relationshipSwapOwners" },
    { file: "game.js", fn: "mpRejoinFallen", why: "a fallen companion's own sheet returns from mpFallen — admitted when it joined, read by (a)'s world gate while it waited" },
    { file: "tag_table.js", fn: "tag NPC_MERGE", why: "the merge folds the duplicate's live sheet onto the canon — both admitted when they arrived; the pre-image lives in the merge archive" },
    { file: "api.js", fn: "_w2CopyWorldStateDetached", why: "the W2 staging copy of the world with the portraits popped — a detached read copy for the kill-turn envelope, not an install" },
    { file: "ui-carmode.js", fn: "_carUpdateParty", why: "a display wrapper for the Car Mode party line around the hero's live sheet — a read, not an install" }
  ];
  var _adDoors = {}, _adDoorN = 0, _adSeen = {};
  _adFiles.forEach(function (f) {
    var src = _adCode(_src(f)), m; _adSink.lastIndex = 0;
    while ((m = _adSink.exec(src))) {
      var u = _adFn(src, m.index), key = f + " › " + u.name;
      if (_adInternal.some(function (x) { return x.file === f && x.fn === u.name; })) { _adSeen[key] = 1; continue; }
      if (!_adDoors[key]) { _adDoors[key] = { file: f, fn: u.name, effect: m[0], at: m.index, fnAt: u.at }; _adDoorN++; }
    }
  });
  _adInternal.forEach(function (x) { if (!_adSeen[x.file + " › " + x.fn]) _adFail("the INTERNAL row " + x.file + " › " + x.fn + " names no install sink any more — remove the row or restore the site"); });
  var _adPreviews = [   /* doors that install nothing: the admission is pinned before the door's own effect */
    { file: "ui-browsers.js", fn: "showCharImportPreview", effect: "modalShell(" }, { file: "ui-browsers.js", fn: "consumeHomeQuickStart", effect: "startGame(" }
  ];
  _adPreviews.forEach(function (d) {
    var src = _adCode(_src(d.file)), at = src.indexOf("function " + d.fn + "("); if (at < 0) _adFail(d.file + " lost the preview door " + d.fn);
    var body = _adBody(src, at), g = body.indexOf("sheetAdmit("), e = body.indexOf(d.effect);
    if (g < 0) _adFail(d.file + " › " + d.fn + " is a door without sheetAdmit");
    if (e < 0) _adFail(d.file + " › " + d.fn + " lost its effect " + d.effect);
    if (g > e) _adFail(d.file + " › " + d.fn + " admits AFTER its first effect (" + d.effect + ")");
  });
  /* a door admits before its first EFFECT, not only before its install: a roster write, a save, a stored key */
  var _adEffects = ["npcs.push(", "npcs.splice(", "saveAll(", "store.set(", ".charSheet=", "worldState.character="];
  Object.keys(_adDoors).forEach(function (k) {
    var d = _adDoors[k], src = _adCode(_src(d.file)), at = d.fnAt, body = _adBody(src, at), g = body.indexOf("sheetAdmit("), e = -1, ename = "", i, p;
    if (g < 0) _adFail(k + " installs a sheet (" + d.effect + ") without sheetAdmit — a door outside the registry (route it through sheetAdmit, or add an INTERNAL row with its reason)");
    if (at + g > d.at) _adFail(k + " admits AFTER its first install (" + d.effect + ")");
    for (i = 0; i < _adEffects.length; i++) { p = body.indexOf(_adEffects[i]); if (p >= 0 && (e < 0 || p < e)) { e = p; ename = _adEffects[i]; } }
    if (e >= 0 && g > e) _adFail(k + " admits AFTER its first effect (" + ename + ")");
  });
  if (_adDoorN < 7) _adFail("the door census found " + _adDoorN + " install doors — fewer than the seven the registry was built for; the sink pattern lost a site");
  console.log("[#599 b] admission contract OK — " + _adDoorN + " install doors + " + _adPreviews.length + " previews through sheetAdmit, " + _adInternal.length + " internal transfers, " + _adExempt.length + " reasoned exemptions, no hand-run step");
} catch (e) { console.error("ADMISSION CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── INVENTORY BOUNDARY CONTRACT (#599 b4, v1.1199) ────────────────────────────
// inventory.js owns every read and write of a carried-items list (DOC/DESIGN_599_inventory_rows.md §2.4). DERIVED over every
// root engine file but inventory.js: no string type-test on an inventory entry, no hand-rolled count grammar (an " xN"
// regex), no index into an inventory, no whole-list join and no whole-string indexOf of one — each is a reader that would
// skip or misread a row in silence when (c) flips the shape. A site that must stay carries an EXEMPT row with its reason.
// The satellite pages are outside this census: character_editor.html and map_cleanup.html get the module's editor in (c)
// (§4.4). Comment-blind, like the two contracts above; the enclosing unit comes from the admission contract's _adFn.
try {
  var _ibFail = function (msg) { console.error("INVENTORY BOUNDARY CONTRACT: " + msg); process.exit(1); };
  var _ibCode = _stripComments;   /* the ONE scanner (review (b) 3) */
  var _ibRules = [
    { name: "a string type-test on an inventory entry", re: /typeof\s+[\w$.]*(?:[iI]nv[\w$.]*|\.inventory)\[[^\]]*\]\s*[!=]==\s*"string"/g },
    /* the stored-grammar readers are the module's own: outside it, `invStoredName(x)` / `invStoredCount(x)` read an ENTRY and would read a
       row as "" and 1 in (c) — invEntries is the reader (review (b) 2: buildMoneyNote, recordCanonNames, sheetRegisterReport) */
    { name: "a stored-grammar entry reader outside the module (read invEntries)", re: /\binvStored(?:Name|Count)\(/g },
    { name: "a hand-rolled count grammar (an \" xN\" regex — read invStoredParse or invEntries)", re: /\/[^\/\n]*\\s[*+]?x\\?\(?\\d[^\/\n]*\//g },
    { name: "an index into an inventory (read invEntries or invEntryText)", re: /\.inventory\[[^\]]+\]|\b(?:inv|inv2|inventory)\[[^\]]+\]/g },
    /* `.inventory.join(` and `(x.inventory||[]).join(` are the list joining itself; `invTextList(x.inventory).join(` is the module's text — not matched */
    { name: "a whole-list join (read invTextList)", re: /\.inventory(?:\s*\|\|\s*\[\]\s*\))?\.join\(|\binv\.join\(/g },
    { name: "a whole-string indexOf on an inventory (ask invHolds)", re: /\.inventory(?:\s*\|\|\s*\[\]\s*\))?\.indexOf\(|\binv\.indexOf\(/g },
    /* (c): rows are OBJECTS — a `.slice()` of the pack shares them, so a preflight that removes from the copy decrements the live
       pack (gate 14: the ledger check, the #510 sale check, the Sync diff's before-copy). invSnapshot / invDetach copy. */
    { name: "a shallow copy of an inventory (rows are shared — copy through invSnapshot or invDetach)", re: /\.inventory(?:\s*\|\|\s*\[\]\s*\))?\.slice\(|\binv\.slice\(/g }
  ];
  var _ibExempt = [];   /* { file, fn, rule, why } — none today; a row here is a reader (c) must visit by hand */
  var _ibFs = require("fs"), _ibRoot = require("path").join(__dirname, "..");
  var _ibFiles = _ibFs.readdirSync(_ibRoot).filter(function (f) { return /\.js$/.test(f) && f !== "inventory.js" && f !== "sw.js"; }), _ibBad = [], _ibSeen = {};
  _ibFiles.forEach(function (f) {
    var src = _ibCode(_src(f));
    _ibRules.forEach(function (rule) { var m; rule.re.lastIndex = 0;
      while ((m = rule.re.exec(src))) { var u = _adFn(src, m.index), key = f + " › " + u.name;
        if (_ibExempt.some(function (x) { return x.file === f && x.fn === u.name && x.rule === rule.name; })) { _ibSeen[key + " › " + rule.name] = 1; continue; }
        _ibBad.push(key + ": " + rule.name + " — " + m[0].slice(0, 70)); } });
  });
  _ibExempt.forEach(function (x) { if (!_ibSeen[x.file + " › " + x.fn + " › " + x.rule]) _ibFail("the EXEMPT row " + x.file + " › " + x.fn + " (" + x.rule + ") names no site any more — remove it"); });
  if (_ibBad.length) _ibFail("an inventory is read or written outside inventory.js (route it through the module — invEntries, invTextList, invEntryText, invTally, invFromLines, invHolds — or add an EXEMPT row with its reason): " + _ibBad.join("; "));
  /* the HOSTS: helpers.js reads counts through inventory.js (itemBaseName → invStoredParse, b4), so every page that loads
     helpers.js loads inventory.js, and the bible server serves it (review (b) 5: the bible editor's item editing threw) */
  var _ibHosts = _ibFs.readdirSync(_ibRoot).filter(function (f) { return /\.html$/.test(f); }), _ibHostBad = [];
  /* a LOADED script: a <script src> or a quoted name in a loader array — never a mention in a comment */
  var _ibLoads = function (src, name) { return new RegExp("src=[\"']" + name + "\\.js|[\"']" + name + "\\.js[\"']").test(src); };
  _ibHosts.forEach(function (f) { var src = _src(f); if (_ibLoads(src, "helpers") && !_ibLoads(src, "inventory")) _ibHostBad.push(f); });
  var _ibServer = _src("dev/bible-server.js"); if (/"\/helpers\.js"/.test(_ibServer) && !/"\/inventory\.js"/.test(_ibServer)) _ibHostBad.push("dev/bible-server.js (EDITOR_ASSETS)");
  if (_ibHostBad.length) _ibFail("a host loads helpers.js without inventory.js — itemBaseName would throw: " + _ibHostBad.join(", "));
  console.log("[#599 b4] inventory boundary contract OK — " + _ibFiles.length + " engine files, " + _ibRules.length + " rules, " + _ibExempt.length + " reasoned exemptions, " + _ibHosts.length + " hosts paired");
} catch (e) { console.error("INVENTORY BOUNDARY CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── CAMPAIGN SLOT WRITER CONTRACT (#337, v1.821) ─────────────────────────────
// The field failure: three raw store.set calls per path in campLoad/campCloudPull, unguarded — a
// quota throw mid-triple left a half-written slot (or half-switched live keys) and no toast. Every
// slot or live-key write in the campaign transport paths goes through writeCampaignSlot /
// writeLiveKeys (state.js, engine-tested under a capacity-limited fake); a raw write here is the
// same silent-failure class coming back.
try {
  var _csFail = function (msg) { console.error("CAMPAIGN SLOT WRITER CONTRACT: " + msg); process.exit(1); };
  var _csUi = _src("ui-campaigns.js");
  var _csSlice = _csUi.slice(_csUi.indexOf("function campLoad("), _csUi.indexOf("function campRemoveLocal("));
  if (_csSlice.length < 200) _csFail("could not locate campLoad…campRemoveLocal in ui-campaigns.js");
  if (/store\.set\(\s*campSlotKey\(/.test(_csSlice)) _csFail("campLoad/campCloudPush/campCloudPull writes a campaign slot with a raw store.set — route it through writeCampaignSlot.");
  if (/store\.set\(\s*(WSK|SLK|MEM_KEY)\b/.test(_csSlice)) _csFail("campCloudPull writes a live key with a raw store.set — route it through writeLiveKeys.");
  if (_csSlice.indexOf("writeCampaignSlot(") < 0 || _csSlice.indexOf("writeLiveKeys(") < 0) _csFail("the guarded writers are no longer used by the campaign transport paths.");
  var _csState = _src("state.js");
  var _csSw = _csState.slice(_csState.indexOf("function switchToCampaign("), _csState.indexOf("function dedupeActiveCampSlots("));
  if (/store\.set\(\s*(WSK|SLK|MEM_KEY)\b/.test(_csSw)) _csFail("switchToCampaign writes a live key with a raw store.set — the #337 half-switch class.");
  if (_csSw.indexOf("removeCampaignLocalCopy(id)") < 0 || _csSw.indexOf("removeCampaignLocalCopy(id)") > _csSw.indexOf("snapshotActiveCamp(")) _csFail("switchToCampaign must free the target slot BEFORE the outgoing snapshot (the two-blob peak).");
  // Audit D3: the scan window used to stop just ABOVE snapshotActiveCamp, and that is exactly where
  // three raw store.set(campSlotKey(…)) calls survived #337 — a quota throw between them left ws@N
  // beside mem@N-k, the half-slot D5 then pushed to the cloud as canon. The writer's window now
  // includes the function that writes a slot on every switch, new game, import and page unload.
  var _csSnap = _csState.slice(_csState.indexOf("function snapshotActiveCamp("), _csState.indexOf("function storageUsedChars("));
  if (_csSnap.length < 200) _csFail("could not locate snapshotActiveCamp…storageUsedChars in state.js");
  if (/store\.set\(\s*campSlotKey\(/.test(_csSnap)) _csFail("snapshotActiveCamp writes a campaign slot with a raw store.set — a quota throw mid-triple leaves a half-written slot (audit D3); route it through writeCampaignSlot.");
  if (_csSnap.indexOf("writeCampaignSlot(") < 0) _csFail("snapshotActiveCamp no longer routes its slot write through writeCampaignSlot — the all-or-nothing guarantee is the whole point of #337.");
  console.log("[#337] campaign slot writer contract OK — transport paths AND snapshotActiveCamp use writeCampaignSlot/writeLiveKeys; the switch frees the target slot before the snapshot");
} catch (e) { console.error("CAMPAIGN SLOT WRITER CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── MENU TIER CONTRACT (#289, v1.764) ────────────────────────────────────────
// The Dev-vs-Beta split is ONE class in the menu spec + ONE toggle. Every operator row must carry
// the flag (a missing flag silently shows a beta tester an operator surface), the toggle must
// re-run when the account lands (menus are built before /api/account answers), and the decision
// must stay the pure helper (menuTierHidesDev) so it remains engine-testable.
try {
  var _mtFail = function (msg) { console.error("MENU TIER CONTRACT: " + msg); process.exit(1); };
  var _mtBoot = _src("ui-boot.js");
  var _mtSpec = _mtBoot.slice(_mtBoot.indexOf("function buildFileMenus"), _mtBoot.indexOf("function wireButtons"));
  ["llm", "usage", "fal-key", "set-folder", "clear-folder", "server-connect", "server-disconnect", "clearcache\""].forEach(function (id) {/* fal-key joined at #634: Render Options moved into the Dev tools drawer */
    var re = new RegExp("btn\\(p\\+\"" + id.replace(/"/g, "") + "\"[^\n]*fm-dev-only");
    if (!re.test(_mtSpec)) _mtFail("operator row '" + id.replace(/"/g, "") + "' is not marked fm-dev-only — a beta tester would see it.");
  });
  /* #634 (owner 2026-10-15): Sync is the operator's (the topbar button AND its mobile menu row), Dev tools is a
     dev-only drawer holding the three operator modals, Audio holds the sound rows, Campaigns sits under Save / Load,
     and the Re-roll button and the Campaign Blueprints row are gone. Each pin has a clause in dev/sabotage-634-menu-layout.js. */
  var _mtHtml = _src("index.html");
  if (_mtHtml.indexOf('<button class="ib fm-dev-only" id="sync-btn"') < 0) _mtFail("the topbar Sync button lost fm-dev-only — a beta tester would see it (#634).");
  if (!/btn\("fm-sync-mob"[^\n]*cls:"fm-mobile-only fm-dev-only"/.test(_mtSpec)) _mtFail("the mobile Sync state row lost fm-dev-only (#634).");
  if (_mtHtml.indexOf('id="reroll-btn"') >= 0 || _mtSpec.indexOf("fm-reroll-mob") >= 0) _mtFail("the Re-roll button is back (#634: the owner removed it).");
  if (_mtSpec.indexOf('btn(p+"blueprints"') >= 0) _mtFail("the Campaign Blueprints menu row is back (#634: the owner removed it).");
  if (_mtSpec.indexOf("<div class='fm-dev-only'>\"+drawer(p+\"devtools\"") < 0) _mtFail("the Dev tools drawer lost its fm-dev-only wrapper (#634).");
  var _mtSl = _mtSpec.slice(_mtSpec.indexOf("var sl="), _mtSpec.indexOf('drawer(p+"saveload"'));
  if (_mtSl.indexOf('btn(p+"campaigns"') < 0) _mtFail("the Campaigns row left the Save / Load drawer (#634).");
  var _mtAud = _mtSpec.slice(_mtSpec.indexOf("var aud="), _mtSpec.indexOf("var dev="));
  ['btn(p+"tts-settings"', "sound-cb", "ambient-volume"].forEach(function (s) { if (_mtAud.indexOf(s) < 0) _mtFail("the Audio drawer lost " + s + " (#634)."); });
  var _mtDev = _mtSpec.slice(_mtSpec.indexOf("var dev="), _mtSpec.indexOf("var dm="));
  ['btn(p+"llm"', 'btn(p+"usage"', 'btn(p+"fal-key"'].forEach(function (s) { if (_mtDev.indexOf(s) < 0) _mtFail("the Dev tools drawer lost " + s + " (#634)."); });
  /* #739 (owner 2026-11-13): Sync state and the Operator console live in the Dev tools drawer — each row once in the spec, inside
     the drawer. World state is every player's: at the menu's top level, never in the drawer, never operator-only (owner, same day:
     "world state can stay"). Clauses in dev/sabotage-634-menu-layout.js. */
  ['btn("fm-sync-mob"', 'btn(p+"admin-console"'].forEach(function (s) {
    if (_mtDev.indexOf(s) < 0 || _mtSpec.split(s).length !== 2) _mtFail("the row " + s + " is not in the Dev tools drawer, once (#739).");
  });
  if (_mtSpec.indexOf('h+=btn("fm-state-mob","World state",0,{cls:"fm-mobile-only",hidden:true})') < 0 || _mtSpec.split('btn("fm-state-mob"').length !== 2 || _mtDev.indexOf("World state") >= 0) _mtFail("the World state row is not at the menu's top level for every player, once (#739: it is not an operator row).");
  if (_mtDev.indexOf('btn(null,"Sync state",0,{dim:true,cls:"fm-dev-only"})') < 0) _mtFail("the greyed Sync state placeholder of a menu without a game is not in the Dev tools drawer (#739).");
  if (_mtSpec.indexOf('drawer(p+"audio",p+"audiomenu"') < 0 || _mtBoot.indexOf('["audio","audiomenu"]') < 0 || _mtBoot.indexOf('["devtools","devtoolsmenu"]') < 0) _mtFail("an Audio or Dev tools drawer is unwired — its toggle is missing from the cascading loop (#634).");
  /* #622 (owner ruling 2026-10-12, amends the 2026-09-11 "tts-settings is dev-only" row): the Voice Settings ROW is for everyone —
     a keyless tester picks the server's Speechify there; the KEY FIELDS inside the modal are what stay dev-only, and the
     picker filters a non-admin's entries to the reachable readers through the one route predicate. */
  if (/btn\(p\+"tts-settings"[^\n]*\{cls:"fm-dev-only"\}/.test(_mtSpec)) _mtFail("the Voice Settings row is marked fm-dev-only again — a keyless tester could not reach the server's narration (#622).");
  var _mtVs = _src("ui-voice-settings.js");
  if (_mtVs.indexOf("<div class='fm-dev-only'><div class='tts-connection'>") < 0) _mtFail("the Voice Settings key block lost its fm-dev-only wrapper — a beta tester would see a key field (#622; owner ruling 2026-09-11).");
  if (_mtVs.indexOf("S.visibleModels(!restrictedViewer())") < 0 || _mtVs.indexOf("<select id='tts-model'>\" + modelChoices(draft).map(") < 0) _mtFail("the Voice Settings model picker no longer filters through TTS.settings.visibleModels at the picker itself — a non-admin would see unreachable readers (#622 ruling 5).");
  if (_mtSpec.indexOf("<div class='fm-dev-only'>") < 0 || _mtSpec.indexOf("legacy-cb") < 0) _mtFail("the Legacy-characters block lost its fm-dev-only wrapper.");
  if (_mtSpec.indexOf("applyMenuTier()") < 0) _mtFail("buildFileMenus no longer applies the tier after building.");
  var _mtSa = _src("storage-adapter.js");
  if (!/serverAccount = data;[^\n]*\n[^\n]*applyMenuTier\(\)/.test(_mtSa)) _mtFail("fetchAccount no longer re-applies the tier when the account lands — menus built before the answer keep the wrong tier.");
  var _mtShell = _src("ui-shell.js");
  if (_mtShell.indexOf("menuTierHidesDev(acct)") < 0) _mtFail("applyMenuTier no longer decides through the pure menuTierHidesDev helper.");
  console.log("[#289] menu tier contract OK — 8 operator rows flagged, the Sync button and the Dev tools drawer operator-only (#634), the Voice Settings row open with its key fields dev-only (#622), toggle re-applied on account load");
} catch (e) { console.error("MENU TIER CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── THEME PALETTE CONTRACT (#634, v1.1266) ───────────────────────────────────
// The game's light palette is a COPY of website/themes.css's light theme — index.html is the cache-first app
// shell and themes.css is network-first, so a render-blocking <link> would wait on the network every load.
// A copy drifts unless derived: for every token the game's :root defines, the light override must equal
// themes.css's and no themed token may be missing; the dark values must agree too. The theme is applied
// before first paint by a head script and by ui-modals.js's toggle through ONE key.
try {
  var _thFail = function (msg) { console.error("THEME PALETTE CONTRACT: " + msg); process.exit(1); };
  var _thTokens = function (css, selector, where) {
    var i = css.indexOf(selector); if (i < 0) _thFail(where + " has no " + selector + " block");
    var body = css.slice(css.indexOf("{", i) + 1, css.indexOf("}", i)).replace(/\/\*[\s\S]*?\*\//g, ""), out = {}, re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/g, m;
    while ((m = re.exec(body))) out[m[1]] = m[2].trim();
    return out;
  };
  var _thHtml = _src("index.html"), _thCss = _src("website/themes.css");
  var _gameDark = _thTokens(_thHtml, "\n:root{", "index.html"), _gameLight = _thTokens(_thHtml, ':root[data-theme="light"]{', "index.html");
  var _siteDark = _thTokens(_thCss, ':root, :root[data-theme="dark"]{', "website/themes.css"), _siteLight = _thTokens(_thCss, ':root[data-theme="light"]{', "website/themes.css");
  Object.keys(_gameDark).forEach(function (t) {
    if (/^--(font|font-mono|r|rl)$/.test(t)) return;/* typography and radii are the game's own */
    if (_siteDark[t] !== undefined && _siteDark[t] !== _gameDark[t]) _thFail("dark token " + t + " differs between index.html (" + _gameDark[t] + ") and website/themes.css (" + _siteDark[t] + ")");
    if (_siteLight[t] !== undefined && _gameLight[t] === undefined) _thFail("light token " + t + " is themed in website/themes.css but missing from index.html's light block");
  });
  Object.keys(_gameLight).forEach(function (t) {
    if (_gameDark[t] === undefined) _thFail("light token " + t + " has no dark counterpart in index.html's :root");
    if (_siteLight[t] !== _gameLight[t]) _thFail("light token " + t + " differs between index.html (" + _gameLight[t] + ") and website/themes.css (" + _siteLight[t] + ")");
  });
  if (_thHtml.indexOf(':root[data-theme="dark"]{color-scheme:dark}') < 0 || !/:root\[data-theme="light"\]\{\s*color-scheme:light;/.test(_thHtml)) _thFail("index.html lost a color-scheme declaration — form controls would keep the other palette");
  var _thKey = (/var THEME_KEY="(tnd_[a-z0-9_]+)";/.exec(_src("ui-modals.js")) || [])[1];
  if (!_thKey) _thFail("ui-modals.js lost THEME_KEY");
  var _thHead = _thHtml.slice(0, _thHtml.indexOf("</head>"));
  if (_thHead.indexOf('localStorage.getItem("' + _thKey + '")==="light"') < 0 || _thHead.indexOf('var t="dark"') < 0 || _thHead.indexOf('setAttribute("data-theme",t)') < 0) _thFail("index.html's head no longer applies the stored theme (" + _thKey + ", dark by default) before first paint — a light-mode player would see a dark flash");
  /* #642 (owner 2026-10-17): the satellites that are the game's own paint in the game's scheme through website/game-theme.js —
     the same key, dark by default, re-read on the storage event — never through the device-following system-theme.js */
  var _thSat = _src("website/game-theme.js");
  if (_thSat.indexOf('var KEY="' + _thKey + '";') < 0 || _thSat.indexOf('localStorage.getItem(KEY)==="light"') < 0 || _thSat.indexOf('var t="dark"') < 0 || _thSat.indexOf('setAttribute("data-theme",read())') < 0 || _thSat.indexOf('addEventListener("storage"') < 0) _thFail("website/game-theme.js no longer reads the game's key (" + _thKey + ") dark-by-default before paint and on the storage event — a satellite would paint in another scheme than the game");
  ["faq.html", "DOC/beta-guide.html"].forEach(function (p) {
    var h = _src(p), head = h.slice(0, h.indexOf("</head>"));
    if (!/<script src="(\.\.\/)?website\/game-theme\.js"><\/script>/.test(head) || head.indexOf("system-theme.js") >= 0) _thFail(p + " does not load website/game-theme.js in its head (or still loads system-theme.js) — it would paint in another scheme than the game");
  });
  var _thBoot = _src("ui-boot.js");
  if (_thBoot.indexOf("loadTheme();") < 0) _thFail("initSettings no longer loads the theme");
  if (_thBoot.indexOf('["dark-cb",toggleDarkMode]') < 0 || _thBoot.indexOf('chk(p+"dark-cb"') < 0) _thFail("the Dark mode row is unwired or gone");
  console.log("[#634] theme palette contract OK — " + Object.keys(_gameLight).length + " light tokens equal website/themes.css, one key (" + _thKey + ") read before paint and by the toggle");
} catch (e) { console.error("THEME PALETTE CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── IMPORT OWNERSHIP CONTRACT (#423, v1.953) ─────────────────────────────────────────────
// An imported .tnd carries its campaign's own id; adopting it unconditionally posted the SENDER's id on
// the next autosave and (before the server's owner predicate) overwrote the sender's cloud row. The
// engine battery (dev/tests-423-import-ownership.js) proves the decision, the re-home and the honest
// two-account case; these source pins guard what it cannot reach: the DOM shell must route through the
// engine half, the resolver must decide on OWNERSHIP, and the sync path must key the re-home on the
// server's reason code (with its one-retry bound), never the bare status.
try {
  var _ioFail = function (msg) { console.error("IMPORT OWNERSHIP CONTRACT: " + msg); process.exit(1); };
  var _ioFiles = _src("ui-files.js");
  var _ioAt = _ioFiles.indexOf("function importSave(");
  var _ioImport = _ioFiles.slice(_ioAt, _ioFiles.indexOf("reader.readAsText(file)", _ioAt));
  if (_ioImport.indexOf("importSaveData(data)") < 0) _ioFail("importSave (ui-files.js) no longer routes through importSaveData — the DOM shell has grown its own adoption path, which the engine battery cannot see.");
  if (/setActiveCampId\(\s*(ws|data\.worldState)\.campId|setActiveCampId\(_cid\)/.test(_ioImport)) _ioFail("importSave adopts the file's campId directly again — a friend's export would post the sender's id.");
  var _ioState = _src("state.js");
  var _ioData = _ioState.slice(_ioState.indexOf("function importSaveData("), _ioState.indexOf("function updateCampMeta("));
  if (_ioData.indexOf("resolveImportedCampaignId(ws.campId)") < 0) _ioFail("importSaveData no longer decides the id through resolveImportedCampaignId.");
  var _ioResolve = _ioState.slice(_ioState.indexOf("function resolveImportedCampaignId("), _ioState.indexOf("function rehomeCampaign("));
  if (_ioResolve.indexOf("campaignIdOccupied(fileId)") < 0) _ioFail("resolveImportedCampaignId no longer asks campaignIdOccupied — ownership is not what decides reuse.");
  var _ioSa = _src("storage-adapter.js");
  if (_ioSa.indexOf('d.reason === "foreign_campaign" && !rehomedRetry') < 0) _ioFail("the sync path's 403 branch no longer keys on reason foreign_campaign with the one-retry bound.");
  if (_ioSa.indexOf("rehomeCampaign(") < 0) _ioFail("the sync path no longer re-homes through rehomeCampaign (state.js).");
  if (_src("dev/run-standalone-suites.js").indexOf("dev/tests-423-import-ownership.js") < 0) _ioFail("the #423 battery is not in run-standalone-suites.js — the gate no longer runs it.");
  console.log("[#423] import ownership contract OK — shell routes through importSaveData, resolver asks ownership, sync re-homes once on reason foreign_campaign");
} catch (e) { console.error("IMPORT OWNERSHIP CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── #429 BATCH DROP CONTRACT (v1.964) ────────────────────────────────────────────────────
// The sheet's × marks; one "Delete N items" button commits. The battery dev/tests-429-inventory-drop.js
// proves the mark, the commit, the shifted-index case, the loud stale refusal, the render, the
// discard-on-close and the wiring on both sheet hosts. This clause guards that the gate still RUNS it
// (the #423 precedent — a battery that falls out of the runner is green forever).
try {
  if (_src("dev/run-standalone-suites.js").indexOf("dev/tests-429-inventory-drop.js") < 0) throw new Error("the #429 battery is not in run-standalone-suites.js — the gate no longer runs it.");
  console.log("[#429] batch drop battery registered");
} catch (e) { console.error("BATCH DROP CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── #430 LEDGER ROWS LIVE CONTRACT (v1.966) ──────────────────────────────────────────────
// The inventory panel's trade/stash rows used to bake the busy flag into their paint, and the turn's own
// repaint runs before busy clears — every row painted by a turn stayed dead. The battery
// dev/tests-430-ledger-rows-live.js proves the click-time gate and the source shape. This clause guards
// that the gate still RUNS it.
try {
  if (_src("dev/run-standalone-suites.js").indexOf("dev/tests-430-ledger-rows-live.js") < 0) throw new Error("the #430 battery is not in run-standalone-suites.js — the gate no longer runs it.");
  console.log("[#430] ledger rows live battery registered");
} catch (e) { console.error("LEDGER ROWS LIVE CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── #467 OPENAI VOICE RETIRED CONTRACT (v1.1010) ─────────────────────────────────────────
// The OpenAI voice tier is gone; the OpenAI LANGUAGE MODEL shares its name and stays. The battery
// dev/tests-467-openai-voice-retired.js proves a device still holding the retired voice keys reads
// on the local ladder, and that PROVIDERS.openai survives and the Language Model modal lists it.
// This clause guards that the gate still RUNS it (the #423 precedent).
try {
  if (_src("dev/run-standalone-suites.js").indexOf("dev/tests-467-openai-voice-retired.js") < 0) throw new Error("the #467 battery is not in run-standalone-suites.js — the gate no longer runs it.");
  console.log("[#467] retired OpenAI voice battery registered");
} catch (e) { console.error("OPENAI VOICE RETIRED CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── #92 SYNC COMPRESSION CONTRACT (v1.504) ───────────────────────────────────────────────
// The wire format is the disk format ({__lz} transcript), and the reconcile ADOPT used to
// consume the pulled blob RAW (worldState = data.worldState — never parseWorldState): shipping
// a compressed wire without the inflate poisons live state ({__lz}.push throws mid-turn).
// Source contracts because the reconcile is async and private to the adapter IIFE — the
// headless harness cannot await it; the pure halves are engine-tested.
try {
  var _saSC = _src("storage-adapter.js");
  var _saN = _stripComments(_saSC);
  if (!/data\.worldState\s*=\s*inflateWorldStateSnapshot\(\s*data\.worldState\s*\)/.test(_saN)) {
    console.error("SYNC COMPRESSION CONTRACT: the reconcile adopt no longer inflates the pulled blob — a compressed wire poisons live state (#92, the adopt-hop lesson).");
    process.exit(1);
  }
  // #272 D3: both POST paths route through wireWorldStateSnapshot (the ONE wire-form seam —
  // the B9 one-map rule), which itself derives from compressWorldStateSnapshot in state.js, so
  // the #92 compressed-wire guarantee is unchanged and the Phase-C form flip has one producer.
  var _cwsCount = (_saN.match(/worldState:\s*wireWorldStateSnapshot\(/g) || []).length;
  if (_cwsCount < 2) {
    console.error("SYNC COMPRESSION CONTRACT: only " + _cwsCount + " of the 2 POST paths (_syncNow payload + pushCampaignState) route worldState through wireWorldStateSnapshot — the 2MB plain-payload class returns (#92/#272).");
    process.exit(1);
  }
  var _stSC = _stripComments(_src("state.js"));
  // #280: the shipped wire form routes through the CHUNKED producer (sharing the disk segment
  // cache — the POST build pays zero LZ passes), and the chunked producer itself falls back to
  // compressWorldStateSnapshot below one segment — so the #92 compressed-wire guarantee holds at
  // every transcript size through one derivation chain, never a second producer.
  if (!/function wireWorldStateSnapshot\(ws\)\{\s*if\(WIRE_TRANSCRIPT_FORM==="lzc"\)return compressWorldStateSnapshotChunked\(ws\);/.test(_stSC)) {
    console.error("SYNC COMPRESSION CONTRACT: the shipped wire form no longer routes through compressWorldStateSnapshotChunked (#280) — the POST build pays the O(campaign) LZ pass again (or the wire grew a second producer).");
    process.exit(1);
  }
  if (!/return compressWorldStateSnapshot\(ws\);\s*var tr=ws\.transcript/.test(_stSC)) {
    console.error("SYNC COMPRESSION CONTRACT: compressWorldStateSnapshotChunked no longer falls back to compressWorldStateSnapshot — a young/LZ-less save loses the #92 compressed wire.");
    process.exit(1);
  }
  // #272 D3 / #280: every wire-form flip is a DELIBERATE contract edit under the inflater-first
  // rule — the flag changes only when every deployed client has carried the target form's
  // inflater for a full release cycle (a stale device pulling an unreadable form rescue-and-
  // empties its story view). "lzc" shipped at #280 (owner confirmed both devices on v1.744);
  // the NEXT legal value is the v2/enc:"b64" packed-segment form, whose inflater shipped with
  // the #280 flip — flag change and this clause land in the same commit, by design.
  if (!/var WIRE_TRANSCRIPT_FORM="lzc";/.test(_stSC)) {
    console.error("SYNC COMPRESSION CONTRACT: WIRE_TRANSCRIPT_FORM is not \"lzc\" — a wire-form change outside a deliberate #280-style flip commit skips the inflater-first release gate.");
    process.exit(1);
  }
  // #272 D3: the reconcile must REFUSE an unreadable transcript form before the destructive
  // inflate — the rescue-and-empty adopt could push an empty story record over the server copy.
  if (!/inflateTranscriptField\(_srvTr\)\s*===\s*null/.test(_saN)) {
    console.error("SYNC COMPRESSION CONTRACT: the reconcile no longer refuses an unreadable transcript form before adopting (#272 D3) — a stale client can empty the story and race it upward.");
    process.exit(1);
  }
  // #272 D3: the payload sentinel measures REAL UTF-8 bytes — the char count under-reported the
  // {__lz} portion ~3x, so the 2MB warning fired at ~5.9MB actual wire bytes (f69).
  if (_saN.indexOf("var _syncPayloadBytes = _payloadBytes(payload);") < 0) {
    console.error("SYNC COMPRESSION CONTRACT: the payload sentinel no longer measures real bytes (#272 D3) — the 2MB warning under-fires ~3x on {__lz}-heavy payloads again.");
    process.exit(1);
  }
} catch (e) { console.error("SYNC COMPRESSION CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── #272 D1 / #280b ONE-POST CONTRACT (R4 2026-08-28, amended by the 2026-08-29 field report) ──
// One full-state POST per dialogue turn — and it is the SUGGESTION-COMPLETION one, because
// generateActions nulls lastActions at its start (E26) and the commit-time POST fired inside
// that async window: the server carried null buttons and the JP0-11 size cap skips the
// mature-save flush, so the second device rendered the newest narration buttonless. The
// completion sync (a finally — EVERY exit) converges the server to the truth; the narration
// commit persists locally only. The #280b standalone proves the behavior; these pin the two
// source seams the engine suite cannot both reach in one place.
try {
  var _gmOP = _src("game.js");
  if (_gmOP.indexOf("finally{saveAll();}/* #280b") < 0) {
    console.error("#272/#280b ONE-POST CONTRACT: generateActions lost its completion sync — the server strands on the E26 null and the second device renders no buttons again.");
    process.exit(1);
  }
  if (_gmOP.indexOf("saveLocal();\n  var narEl=addMsg(\"narrator\"") < 0) {
    console.error("#272/#280b ONE-POST CONTRACT: the narration commit no longer persists local-only before display — either UA6 ordering broke or the second full-state POST per turn returned.");
    process.exit(1);
  }
} catch (eOP) { console.error("#272 ONE-POST CONTRACT CHECK FAILED: " + (eOP && eOP.message)); process.exit(1); }

// ── AUDIO RECOVERY CONTRACT (v1.421, B10) ────────────────────────────────────────────────
// iOS does not hand an interrupted AudioContext back: resume() rejects on it forever, and
// _ensureCtx only replaces a context that is "closed" — which an interrupted one is not. So for
// as long as recovery meant "call resume()", it could not work, and the only cure was a manual
// voice toggle off/on (which closes and rebuilds). Field-diagnosed from two user observations:
// the downgrade toast fires BEFORE the first word of a read, and tapping never restores it.
// These pin the three edits that make recovery real. Source contracts — the code needs a live
// WebAudio implementation the headless harness has no way to provide.
try {
  var _ttsA = _src("tts.js");
  var _gameA = _src("game.js");
  // ① Recovery must REPLACE the context, not ask it to resume.
  var _rec = _stripComments((_ttsA.match(/function recoverAudio\(tag\)[\s\S]*?\n  \}\n/) || [""])[0]);
  if (!_rec || _rec.indexOf("_closeCtx()") < 0 || _rec.indexOf("_ensureCtx()") < 0) {
    console.error("AUDIO RECOVERY CONTRACT: recoverAudio no longer closes and rebuilds the context — resume() alone can NEVER revive an iOS-interrupted ctx (B10, v1.421).");
    process.exit(1);
  }
  // ② The tap-unlock handler is what the downgrade toast promises. It must rebuild, not resume.
  var _unlock = _stripComments((_ttsA.match(/function _armCtxUnlock\(\)[\s\S]*?\n  \}\n/) || [""])[0]);
  if (_unlock.indexOf("recoverAudio(") < 0) {
    console.error("AUDIO RECOVERY CONTRACT: _armCtxUnlock no longer calls recoverAudio — 'tap anywhere, then it recovers' becomes a promise the code cannot keep (B10).");
    process.exit(1);
  }
  // ③ The send tap is the only gesture that lands BEFORE the read. Without it the first line of
  //    every post-interrupt narration is still lost to the native voice.
  if (_stripComments(_gameA).indexOf("TTS.recoverAudio(") < 0) {
    console.error("AUDIO RECOVERY CONTRACT: sendAction no longer repairs audio on the send gesture — the context stays dead until a read has already failed (B10, v1.421).");
    process.exit(1);
  }
  // ④ v1.437 (field: "no amount of clicking got it going — only the toggle did"): a stuck ctx
  //    that refused one recovery resume must ESCALATE to the rebuild — "suspended" and zombie
  //    states never qualified for it, so taps resume()d forever while only the toggle rebuilt.
  if (_rec.indexOf("_stuckCtx") < 0 || _rec.indexOf("_ctxDoomed = true") < 0) {
    console.error("AUDIO RECOVERY CONTRACT: the second-attempt escalation (_stuckCtx → _ctxDoomed) is gone from recoverAudio — a suspended-but-refusing ctx loops resume() forever and only the manual voice toggle recovers (v1.437).");
    process.exit(1);
  }
  // ⑤ v1.437: the watchdog must re-arm the tap unlock EVERY poll — the one-shot handler was
  //    consumed by the first tap and `warned` stayed latched, so later clicks did nothing.
  var _watchA = _stripComments((_ttsA.match(/function _armCtxWatch\(engineLabel\)[\s\S]*?\n  \}\n/) || [""])[0]);
  if (!_watchA || _watchA.indexOf("_armCtxUnlock()") < 0 || _watchA.indexOf("_armCtxUnlock()") > _watchA.indexOf("if (!warned)")) {
    console.error("AUDIO RECOVERY CONTRACT: _armCtxWatch no longer re-arms the tap unlock on every poll (before the warned latch) — one tap per freeze gets a recovery attempt and every later tap is inert (v1.437).");
    process.exit(1);
  }
  // ⑥ v1.437: the zombie detector — a ctx reporting "running" with a frozen audio clock is
  //    invisible to every state-trusting recovery path; only the clock comparison catches it.
  if (_ttsA.indexOf('erCrumb("ctx-zombie"') < 0) {
    console.error("AUDIO RECOVERY CONTRACT: the frozen-clock zombie detector is gone — a 'running' ctx with a stalled render clock plays silence forever and no tap can ever fix it (v1.437).");
    process.exit(1);
  }
  // ⑦ v1.438 (field: tap rebuilt the ctx but left silence + a bar stuck on "Speaking…"): the
  //    rebuild must REQUEUE the interrupted item — "tap anywhere to resume" has to actually
  //    resume, and a teardown that tells no one leaves the play bar lying forever.
  if (_rec.indexOf("_queue.unshift(replayItem)") < 0 || _stripComments(_ttsA).indexOf("_curItem = item") < 0) {
    console.error("AUDIO RECOVERY CONTRACT: the doomed-ctx rebuild no longer requeues the in-flight item (_curItem/replayItem) — a recovery tap discards the narration and strands the play bar on 'Speaking…' (v1.438).");
    process.exit(1);
  }
} catch (e) { console.error("AUDIO RECOVERY CONTRACT CHECK FAILED: " + e.message); process.exit(1); }

// ── RESPAWN ORDERING CONTRACT (v1.424, B9) ───────────────────────────────────────────────
// Eighteen field crumbs, and EVERY realm respawn failed at stage `spawn` with "piper host did
// not signal ready within 30s": the replacement realm never started while the old one was alive.
// Build-then-destroy was chosen so a failure would leave the working engine in place — but that
// safety is worthless when the build can never succeed, and it meant the fix had never once
// completed. The old realm must be destroyed FIRST so the replacement is built into freed memory.
// Flipping this back reintroduces a fix that silently never runs, which is the worst of both.
try {
  var _ttsR = _src("tts.js");
  var _resp = _stripComments((_ttsR.match(/function _frameRespawnNow\(voiceId\)[\s\S]*?\n  \}\n/) || [""])[0]);
  if (!_resp) { console.error("RESPAWN ORDERING CONTRACT: _frameRespawnNow not found."); process.exit(1); }
  var _destroyAt = _resp.indexOf("old.destroy()"), _spawnAt = _resp.indexOf("_piperSpawnFrame()");
  if (_destroyAt < 0 || _spawnAt < 0) {
    console.error("RESPAWN ORDERING CONTRACT: _frameRespawnNow no longer both destroys the old realm and spawns a new one.");
    process.exit(1);
  }
  if (_destroyAt > _spawnAt) {
    console.error("RESPAWN ORDERING CONTRACT: the old realm is destroyed AFTER the new one is spawned — build-then-destroy. The phone cannot start a second realm at 429-624MB resident; every respawn then times out at stage 'spawn' and the fix never runs (18 field crumbs, v1.424).");
    process.exit(1);
  }
  // The brief no-engine window is only safe because concurrent callers share one init.
  if (_ttsR.indexOf("_piperInitP") < 0) {
    console.error("RESPAWN ORDERING CONTRACT: the _piperInit in-flight guard (_piperInitP) is gone — destroy-then-build leaves _piperMod null, so a read starting mid-respawn would spawn a SECOND concurrent realm, recreating the exact condition that made respawns fail.");
    process.exit(1);
  }
  // v1.429 (Fable review, todo_checkWithFable #6.3): _piperInitP alone never covered the respawn
  // itself — _frameRespawnNow spawns directly and does not hold that guard, so for the whole swap
  // (up to the 30s ready timeout) _piperMod and _piperInitP both read cold+idle and a mid-respawn
  // read spawned a SECOND concurrent realm; the pointer-race loser leaked as an orphaned live
  // engine. The respawn must PUBLISH its swap (_frameRespawnP = p) and _piperInit must WAIT on it.
  if (_resp.indexOf("_frameRespawnP = p") < 0) {
    console.error("RESPAWN ORDERING CONTRACT: _frameRespawnNow no longer publishes its swap as _frameRespawnP — _piperInit has nothing to wait on, and a read starting mid-respawn races the swap with a second concurrent realm (v1.429).");
    process.exit(1);
  }
  var _initR = _stripComments((_ttsR.match(/async function _piperInit\(\)[\s\S]*?\n  \}\n/) || [""])[0]);
  if (!_initR) { console.error("RESPAWN ORDERING CONTRACT: _piperInit not found."); process.exit(1); }
  if (_initR.indexOf("await _frameRespawnP") < 0) {
    console.error("RESPAWN ORDERING CONTRACT: _piperInit no longer awaits _frameRespawnP — a read starting mid-respawn spawns a second concurrent realm and the loser leaks as an orphaned engine (v1.429).");
    process.exit(1);
  }
} catch (e) { console.error("RESPAWN ORDERING CONTRACT CHECK FAILED: " + e.message); process.exit(1); }

// ── PLAYBACK RECYCLE CONTRACT (v1.430, B9 H1) ─────────────────────────────────────────────
// 25 crumbs: the tab dies at pc≈90-132 under two synthesis architectures whose one shared code
// is the main-page playback layer. The v1.430 response: null the source's buffer on ended (the
// Safari #718 release step this path skipped) and recycle the AudioContext between reads. The
// recycle MUST stay idle-gated — firing while audio is playing/queued would cut live narration,
// and that regression would be inaudible in any headless test.
try {
  var _fsP = require("fs"), _pathP = require("path");
  var _ttsP = _src("tts.js");
  /* #418: the onended handler lives in ONE place now — _scheduleDecoded — so the detach is pinned there, not in three lanes */
  var _schedP = _stripComments((_ttsP.match(/function _scheduleDecoded\([\s\S]*?\n  \}\n/) || [""])[0]);
  if (!_schedP) { console.error("PLAYBACK RECYCLE CONTRACT: _scheduleDecoded not found — the one schedule-and-retire helper (#418) is gone."); process.exit(1); }
  if (_schedP.indexOf("src.buffer = null") < 0) {
    console.error("PLAYBACK RECYCLE CONTRACT: the onended handler no longer nulls the source's buffer — Safari retains a source's decoded PCM after disconnect unless the buffer is explicitly detached (standardized-audio-context #718, v1.430).");
    process.exit(1);
  }
  var _recA = _stripComments((_ttsP.match(/function recoverAudio\(tag\)[\s\S]*?\n  \}\n/) || [""])[0]);
  if (!_recA) { console.error("PLAYBACK RECYCLE CONTRACT: recoverAudio not found."); process.exit(1); }
  if (_recA.indexOf("_ctxSynths >= AUDIO_CTX_RECYCLE_SYNTHS") < 0) {
    console.error("PLAYBACK RECYCLE CONTRACT: the healthy-context recycle is gone from recoverAudio — per-source native accumulation on the long-lived AudioContext is B9's prime suspect and nothing else caps it (v1.430).");
    process.exit(1);
  }
  var _recCond = _recA.slice(_recA.indexOf("_ctxSynths >= AUDIO_CTX_RECYCLE_SYNTHS") - 200, _recA.indexOf("_ctxSynths >= AUDIO_CTX_RECYCLE_SYNTHS"));
  if (_recCond.indexOf("!_playing") < 0 || _recCond.indexOf("_queue.length") < 0) {
    console.error("PLAYBACK RECYCLE CONTRACT: the ctx recycle lost its idle gate (!_playing / !_queue.length) — recycling with audio live cuts narration mid-word, and no headless test can hear it (v1.430).");
    process.exit(1);
  }
} catch (e) { console.error("PLAYBACK RECYCLE CONTRACT CHECK FAILED: " + e.message); process.exit(1); }

// ── APPEARANCE WRITE CONTRACT (v1.460) ────────────────────────────────────────────────────
// "Replace appearance doesn't replace" (bug report 2026-07-27). Two defects behind one symptom:
// ① showNpcSheet builds `npcSubject` as a THROWAWAY object literal when the NPC has no
//    charSheet, and the modal wrote `c.appear = desc` straight onto it — so for a sheet-less
//    party member the description went into an object that was discarded on close. Silent,
//    total loss, with a success toast on top.
// ② Nothing repainted the sheet under the modal, so even the CORRECT player write looked like a
//    no-op until the sheet was closed and reopened.
// The fix is a caller-supplied `setAppearance` seam (same shape as get/setPortrait). These pin it:
// a raw `c.appear=` write returning would silently restore defect ①.
try {
  var _failAW = function (m) { console.error("APPEARANCE WRITE CONTRACT: " + m); process.exit(1); };
  var _pmAW = _src("ui-portrait.js");
  var _shAW = _src("ui-sheets.js");
  if (/\bc\.appear\s*=/.test(_pmAW))
    _failAW("ui-portrait.js writes c.appear directly again — for a sheet-less NPC `c` is a throwaway literal, so the description is lost silently (the original bug).");
  if (_pmAW.indexOf("opts.setAppearance") < 0)
    _failAW("the setAppearance seam is gone from showPortraitModal — callers can no longer route the write to a durable home.");
  if (!/setAppear\(desc\)\s*===\s*false/.test(_pmAW))
    _failAW("the Replace handler no longer honours a refusal — a rejected write would clear the panel and discard a description that cost a vision call.");
  if (!/setAppear\(\(c\.appear\?c\.appear\+\" \"\:\"\"\)\+desc\)\s*===\s*false/.test(_pmAW))
    _failAW("the Append handler no longer honours a refusal — a sheet-less NPC would report success for a description that was never stored.");
  if (_shAW.indexOf("setAppearance:") < 0)
    _failAW("showNpcSheet no longer supplies setAppearance — the NPC path falls back to the default writer, which targets the PLAYER (the v1.43 cross-subject class).");
  if (!/wsNpc\.charSheet\.appear\s*=\s*text/.test(_shAW))
    _failAW("the NPC writer no longer targets wsNpc.charSheet.appear — that is the only durable home for a companion's appearance.");
  if (_shAW.indexOf("No character sheet for") < 0)
    _failAW("the sheet-less refusal message is gone — writing would silently no-op instead of telling the user to generate a sheet (no-silent-failures).");
  // v1.461: the sheet under the modal is a STATIC render (its Appearance row paints once, at
  // open), so an edit here is invisible until it is rebuilt. Repaint on CLOSE — the modal sits at
  // z-index 400 over the sheet's 300, so a per-write repaint is both invisible and wasteful, and
  // one exit covers appearance + portrait + framing alike. These pin the whole mechanism.
  if (!/function pmClose\(\)\{modal\.remove\(\);if\(_pmDirty\)refreshSheet\(\);\}/.test(_pmAW))
    _failAW("pmClose no longer repaints the sheet — every edit made in the portrait modal goes invisible until the sheet is closed and reopened (the original report).");
  if (!/onClose:function\(\)\{pmClose\(\);\}/.test(_pmAW))
    _failAW("the modal's onClose no longer routes through pmClose — the x button and outside-click would skip the repaint, so only the three internal close paths would refresh.");
  if ((_pmAW.match(/_pmDirty=true/g) || []).length < 6)
    _failAW("a write path in the portrait modal stopped marking the sheet stale — that edit will not repaint on close. Expected 6 (appearance replace/append, portrait remove/url/file, framing drag).");
} catch (e) { console.error("APPEARANCE WRITE CONTRACT CHECK FAILED: " + (e && e.message)); process.exit(1); }

// ── UNLOAD STAMP CONTRACT (v1.432; re-homed from the BYPASS EVIDENCE CONTRACT at v1.455) ──
// The pagehide/beforeunload hooks append a final "unload" crumb, which is the ONLY thing that
// lets erPrevDirty tell a jetsam kill from a clean close. Lose it and every recovered ring is
// labeled "ended without unload" again — the overstated-evidence bug v1.432 fixed.
// (The contract's second half — the bypass-run boot report in tts.js — was removed with the
// B9 experiment itself in #97/v1.455. This half guards a LIVE consumer: the diag label in
// erDiagBlock, error-report.js.)
try {
  var _fsB = require("fs"), _pathB = require("path");
  var _erB = _stripComments(_src("error-report.js"));
  if (_erB.indexOf('erCrumb("unload")') < 0) {
    console.error("UNLOAD STAMP CONTRACT: the pagehide/beforeunload unload stamp is gone from error-report.js — erPrevDirty can no longer distinguish a kill from a clean close, so every recovered ring would again be labeled 'ended without unload' in the crash diag (v1.432).");
    process.exit(1);
  }
} catch (e) { console.error("UNLOAD STAMP CONTRACT CHECK FAILED: " + e.message); process.exit(1); }

// ── WORK-BUDGET GOVERNOR CONTRACT (v1.434, B9 root cause) ─────────────────────────────────
// iOS kills the WebContent process after a cumulative budget of synthesis work per page load
// (the energy assassin — DOC/BUGS.md ▸ B9, the three-week diagnosis). The governor is the fix:
// reads stop STARTING on Piper at the start gate and stop MID-READ at the hard gate, handing
// narration to the native voice instead of letting iOS kill the tab. Losing either gate brings
// the deaths back — visible in the field only after real players lose real sessions.
try {
  var _ttsG = _stripComments(_src("tts.js"));
  var _spB = (_ttsG.match(/async function _speakPiper\([\s\S]*?\n  \}\n/) || [""])[0];
  if (!_spB) { console.error("GOVERNOR CONTRACT: _speakPiper not found."); process.exit(1); }
  var _gStart = _spB.indexOf("_piperGovernStart()"), _gInit = _spB.indexOf("_piperInit()");
  if (_gStart < 0) {
    console.error("GOVERNOR CONTRACT: the START gate (_piperGovernStart) is gone from _speakPiper — pages will spend the full iOS energy budget and the B9 tab deaths return (v1.434).");
    process.exit(1);
  }
  if (_gInit >= 0 && _gStart > _gInit) {
    console.error("GOVERNOR CONTRACT: the START gate runs AFTER engine init — a governed read still boots/spends the wasm engine before falling back (v1.434).");
    process.exit(1);
  }
  if (_spB.indexOf("_piperGovernHard()") < 0) {
    console.error("GOVERNOR CONTRACT: the HARD mid-read gate (_piperGovernHard) is gone — a long read started just under the start gate can cross the death floor mid-flight (v1.434).");
    process.exit(1);
  }
} catch (e) { console.error("GOVERNOR CONTRACT CHECK FAILED: " + e.message); process.exit(1); }

// ── SERVER TTS TIER CONTRACT (v1.435, #90 M1) ────────────────────────────────────────────
// The server tier exists to do ZERO client synthesis work (the B9 close: nothing for the iOS
// energy assassin to kill) and to fail DOWN the ladder, never into a stall. These pin the three
// properties a refactor could quietly lose — each regression would only show up as late-session
// tab deaths or wedged reads on a phone, weeks later.
try {
  var _fsS = require("fs"), _pathS = require("path");
  var _ttsS = _stripComments(_src("tts.js"));
  var _spS = (_ttsS.match(/async function _speakServer\([\s\S]*?\n  \}\n/) || [""])[0];
  if (!_spS) { console.error("SERVER TTS CONTRACT: _speakServer not found."); process.exit(1); }
  // ① Zero wasm: the server loop must never touch the local engine — no predict, no init, no
  //    voice download. One such call re-spends the iOS energy budget the tier exists to spare.
  if (/predict\(|_piperInit\(|_piperEnsureVoice\(/.test(_spS)) {
    console.error("SERVER TTS CONTRACT: _speakServer touches the local wasm engine (predict/_piperInit/_piperEnsureVoice) — the server tier must do ZERO client synthesis work or B9 returns (v1.435).");
    process.exit(1);
  }
  // ② The governor meters LOCAL work only. A governor gate here would silence the server tier
  //    exactly when it is most needed (late session, budget spent).
  if (_spS.indexOf("_piperGovern") >= 0) {
    console.error("SERVER TTS CONTRACT: _speakServer consults the governor — the work budget meters local wasm synthesis only; gating the server tier on it disables the B9 fix late-session (v1.435).");
    process.exit(1);
  }
  // ③ Mid-read failure hands the REMAINDER down the ladder via the queue (the governor's
  //    handoff pattern). Losing it turns one dead server into a per-unit timeout crawl.
  if (!/_queue\.unshift\(\{ text: _remText, piper: true/.test(_spS)) {
    console.error("SERVER TTS CONTRACT: the mid-read remainder handoff (_queue.unshift({piper:true…})) is gone from _speakServer — a server failure mid-read must continue the read on local Piper, not stall or drop it (v1.435).");
    process.exit(1);
  }
  // ④ The ladder order itself: server on top, native the floor.
  // Ladder order. Amended at #41 (v1.646) to admit the Gemini tier ABOVE server. The clause is
  // stated as invariants rather than one literal string so a future tier doesn't force a rewrite,
  // and it is STRICTER than the old literal: it now also pins that the paid tier cannot sink below
  // the free ones, which is what makes a degrade actually degrade.
  // audit F10 (2026-09-18): this clause used to read the LITERAL only and never saw the four cloud
  // rungs at all — `TTS_LADDER.unshift("inworld","speechify")` runs one line below the declaration,
  // so the pin was asserting a ladder the runtime does not have. It now composes the EFFECTIVE
  // ladder (literal + every unshift) and pins its documented order outright, because the order IS
  // the contract (DOC/contracts/tts-stt.md ▸ tts.js): paid above free, server above local, native
  // the floor. A new tier is a deliberate contract change — add it here and in the doc together.
  var _ladM = _ttsS.match(/var TTS_LADDER = \[([^\]]*)\]/);
  if (!_ladM) {
    console.error("SERVER TTS CONTRACT: TTS_LADDER not found — the runtime degradation ladder is the #90 design's spine.");
    process.exit(1);
  }
  var _lad = _ladM[1].replace(/["'\s]/g, "").split(",");
  var _ladUn = /TTS_LADDER\.unshift\(([^)]*)\)/g, _ladU;
  while ((_ladU = _ladUn.exec(_ttsS))) _lad = _ladU[1].replace(/["'\s]/g, "").split(",").concat(_lad);
  if (_lad[_lad.length - 1] !== "native") {
    console.error("SERVER TTS CONTRACT: native is no longer the LAST rung of TTS_LADDER — native's available() is the only unconditional true, so the ladder walk would run off the end. Got: " + _lad.join(" → "));
    process.exit(1);
  }
  if (_lad.indexOf("server") < 0 || _lad.indexOf("piper") < 0) {
    console.error("SERVER TTS CONTRACT: TTS_LADDER lost the server or piper tier — the ratified #90 design keeps server for connected players and local Piper as the offline floor. Got: " + _lad.join(" → "));
    process.exit(1);
  }
  if (_lad.indexOf("server") >= _lad.indexOf("piper")) {
    console.error("SERVER TTS CONTRACT: server must sit ABOVE piper (server first for connected players — the B9 close). Got: " + _lad.join(" → "));
    process.exit(1);
  }
  if (_lad.indexOf("gemini") >= 0 && _lad.indexOf("gemini") >= _lad.indexOf("server")) {
    console.error("SERVER TTS CONTRACT: the paid Gemini tier must sit ABOVE the free tiers, so a failure degrades toward free rather than toward spend. Got: " + _lad.join(" → "));
    process.exit(1);
  }
  // audit F10: the documented effective order, end to end. Every cloud rung above the self-hosted
  // server tier, server above the local wasm floor, native last.
  var _ladDoc = "inworld → speechify → gemini → server → piper → native";/* #467: the openai rung retired */
  if (_lad.join(" → ") !== _ladDoc) {
    console.error("SERVER TTS CONTRACT: the EFFECTIVE TTS_LADDER (literal + unshift) no longer matches the documented order.\n  documented: " + _ladDoc + "\n  effective:  " + _lad.join(" → ") +
      "\nThe order is the contract (DOC/contracts/tts-stt.md ▸ tts.js) — a new or moved tier changes what a degrade costs the player, so update the doc and this line in the same commit.");
    process.exit(1);
  }
  // audit F10, second half — the mid-read handoff (clause ③ above) hands the remainder to LOCAL
  // PIPER by name, not to "the next available rung below the current tier". That is deliberate and
  // is stated here so it is a decision rather than an oversight: every cloud rung's available()
  // requires being the selected primary (one primary at a time — the Voice Settings contract), so
  // a fall from any cloud tier can only ever reach server → piper → native anyway, and the
  // remainder must land on a tier that needs no key and no network. Route it through the ladder
  // only when a second cloud tier can be live at once; until then this hardcode IS the ladder's
  // answer, and clause ③ plus dev/sabotage-server-tts.js pin it.
  // #41 (v1.648): the ▶ Test pulse. Two clauses no headless test can reach, because the audition
  // path runs through the queue and a real AudioContext.
  //   ⓐ ORDER: testGeminiVoice must arm its phase callback AFTER its own stop() call. stop() signals
  //     "idle" to cancel a previous audition, so arming first has stop() immediately clear the brand
  //     new callback and the button never pulses at all — a silent, plausible-looking failure.
  //   ⓑ stop() must signal idle, or a modal closed mid-fetch leaves the button pulsing forever.
  var _tgS = _stripComments((_ttsS.match(/function testGeminiVoice\([\s\S]*?\n  \}\n/) || [""])[0]);
  if (_tgS) {
    var _iStop = _tgS.indexOf("stop()"), _iArm = _tgS.indexOf("_auditionCb =");
    if (_iStop < 0 || _iArm < 0) {
      console.error("GEMINI TTS CONTRACT: testGeminiVoice no longer both stops the previous read and arms the audition callback — the ▶ Test pulse depends on both.");
      process.exit(1);
    }
    if (_iArm < _iStop) {
      console.error("GEMINI TTS CONTRACT: testGeminiVoice arms its phase callback BEFORE stop() — stop() signals idle, so it will clear the callback that was just set and the ▶ Test button will never pulse (v1.648).");
      process.exit(1);
    }
  }
  var _stopS = _stripComments((_ttsS.match(/function stop\(\)[\s\S]*?\n  \}\n/) || [""])[0]);
  if (_stopS && _stopS.indexOf("_auditionPhase") < 0) {
    console.error("GEMINI TTS CONTRACT: stop() no longer clears the audition phase — a settings modal closed mid-fetch leaves the ▶ Test button pulsing forever (v1.648).");
    process.exit(1);
  }
  // ⑤ v1.436 (field lesson): ▶ Test auditions through the server tier when it's up — a local
  //    Test on a server-tier page boots the wasm engine and spends governor budget for nothing.
  var _tvS = _stripComments((_ttsS.match(/function testVoice\([\s\S]*?\n  \}\n/) || [""])[0]);
  if (!/server: true/.test(_tvS)) {
    console.error("SERVER TTS CONTRACT: testVoice no longer auditions via the server tier — every Test press on a connected page boots the local wasm engine and spends the iOS energy budget the tier exists to spare (v1.436).");
    process.exit(1);
  }
  // ⑥ v1.436: the send-tap prewarm — without it the first unit of nearly every post-idle read
  //    pays the Fly cold boot and times out into the local ladder (the 🔋-latch field failure).
  var _gameS = _stripComments(_src("game.js"));
  var _sendStartS = _gameS.indexOf("async function sendAction");
  var _sendEndS = _gameS.indexOf("function retryLast", _sendStartS);
  var _sendS = (_sendStartS >= 0 && _sendEndS > _sendStartS) ? _gameS.slice(_sendStartS, _sendEndS) : "";
  if (!/if\(typeof TTS!=="undefined"&&typeof TTS\.prewarmServer==="function"\)TTS\.prewarmServer\(\);/.test(_sendS)) {
    console.error("SERVER TTS CONTRACT: sendAction no longer prewarms the TTS machine on the send gesture — post-idle reads meet a cold Fly machine and degrade to local Piper every turn (v1.436).");
    process.exit(1);
  }
} catch (e) { console.error("SERVER TTS CONTRACT CHECK FAILED: " + e.message); process.exit(1); }

// ── #76 TABLE TALK ISOLATION CONTRACT ────────────────────────────────────────────────────
// Table Talk must NEVER influence gameplay. That guarantee is structural, not prompt-deep: the
// TT path in sendAction skips applyMuts, the transcript, sessionLog, summarize, engine notes,
// the multi-PC queue, and the turn counter. Every one of those is a `!isTT` guard that a future
// edit could drop, and NONE of them would fail visibly — the campaign would just start quietly
// absorbing out-of-character chatter. So the guards are asserted here as a source contract.
// The `lastAction` one is not hypothetical: it WAS unguarded (ask a TT question, switch to the
// Story tab, press Retry → the question replayed as a real player turn). Fixed v1.388.
try {
  var _fsT = require("fs"), _pathT = require("path");
  var _rootT = _pathT.join(__dirname, "..");
  var _game = _fsT.readFileSync(_pathT.join(_rootT, "game.js"), "utf8");
  var _ttFail = [];
  function _ttReq(name, cond) { if (!cond) _ttFail.push(name); }
  _ttReq("lastAction guarded by !isTT (else Retry replays a TT question as a story turn)", /if\(!isTT\)lastAction=txt;/.test(_game));
  /* #28 (v1.670): the player transcript write moved INTO commitGmTurn (commit-time logging — no
     pre-call write can orphan). The isolation got STRONGER — TT structurally never reaches
     commitGmTurn — but the flag that authorizes the write still travels from sendAction and MUST
     keep its !isTT guard, and the write itself must stay inside commitGmTurn behind that flag. */
  _ttReq("transcript logPlayer flag guarded by !isTT (commit-time write, #28)", /logPlayer:\(!isTT&&!\(opts&&opts\.silent\)\)/.test(_game));
  _ttReq("the player transcript write lives inside commitGmTurn behind o.logPlayer (#28)", /if\(o\.logPlayer&&o\.playerTxt!=null&&!o\.isOpening\)logTranscript\("player"/.test(_game));
  _ttReq("summarize guarded by !isTT", /if\(!isTT&&sessionTokens\(\)>=SUMMARIZE_AT\)/.test(_game));
  _ttReq("engine notes guarded by !isTT", /if\(!isTT&&!\(opts&&opts\.silent\)\)\{var _latchSnap=snapshotNoteLatches\(\);[^\n]*var _en=buildEngineNotes/.test(_game));/* #151 widened the pinned line: the latch snapshot sits INSIDE the same !isTT gate (TT/silent paths neither build notes nor snapshot), so the isolation intent is unchanged */
  _ttReq("multi-PC queue bypassed for TT", /if\(!isTT&&!\(opts&&opts\.silent\)&&!\(opts&&opts\.mpBypass\)/.test(_game));
  _ttReq("TT sends noHistory (the narrative sessionLog is not sent)", /isTT\?\{noHistory:true,kind:"tabletalk"\}:undefined/.test(_game));
  _ttReq("TT response runs cleanTxt (#74 (1): raw tags used to render verbatim)", /var ttClean=\(typeof cleanTxt==="function"\)\?cleanTxt\(resp\)/.test(_game));
  _ttReq("TT failure retries AS TT, not through retryLast", /isTT\?function\(\)\{sendAction\(txt,\{ttRetry:true\}\);\}:function\(\)\{retryLast\(\);\}/.test(_game));
  _ttReq("opts.ttRetry forces the TT path regardless of the active tab", /var isTT=\(opts&&opts\.ttRetry\)\?true:\(activeChatTab==="tabletalk"\)/.test(_game));
  // commitGmTurn is what runs applyMuts + logs the GM entry + advances the turn.
  var _bodyT = _game.slice(_game.indexOf("async function sendAction"), _game.indexOf("function retryLast"));
  var _iIf = _bodyT.indexOf("if(isTT){"), _iElse = _bodyT.indexOf("else{", _iIf), _iCommit = _bodyT.indexOf("commitGmTurn(resp");
  _ttReq("commitGmTurn sits in the ELSE of if(isTT) — TT can never reach it", _iIf > 0 && _iElse > _iIf && _iCommit > _iElse);
  _ttReq("commitGmTurn called exactly once in sendAction", (_bodyT.match(/commitGmTurn\(/g) || []).length === 1);
  // The TT log is TT's alone — if a prompt builder ever reads it, TT chatter reaches the GM.
  var _apiT = _fsT.readFileSync(_pathT.join(_rootT, "api.js"), "utf8");
  _ttReq("buildSysPrompt/api.js has zero Table Talk references", !/ttLog|buildTableTalkPrompt/.test(_apiT));
  _ttReq("ttLog is written in game.js exactly once and read nowhere else", (_game.match(/ttLog/g) || []).length === 1);
  // #76 (2): the never-infer rule is general. A date/calendar branch would both special-case it
  // and rot the moment TODO #73 lands a real campaign clock.
  var _ttSrc = _fsT.readFileSync(_pathT.join(_rootT, "table-talk.js"), "utf8");
  var _ttCode = _ttSrc.replace(/^\s*\/\/.*$/gm, ""); // strip comments — the rationale MAY say "solstice"
  _ttReq("table-talk.js has NO date/solstice special-case branch (#73 must land with zero changes here)",
    !/if\s*\([^)]*\b(solstice|calendar|days?\s*(to|until))\b/i.test(_ttCode));
  if (_ttFail.length) {
    console.error("TABLE TALK ISOLATION BROKEN (#76) — Table Talk could now influence gameplay:");
    _ttFail.forEach(function (f) { console.error("  - " + f); });
    process.exit(1);
  }
} catch (e) { console.error("TT ISOLATION CHECK FAILED: " + e.message); process.exit(1); }

// ── INJECTION SINK CONTRACT (v1.520, ChatGPT review 2026-08-01) ──────────────────────────
// Normal narration is escaped everywhere (escHtml/escProse, audit E11), but the review found
// two sinks that still rendered UNTRUSTED text via innerHTML: the legacy server-blob
// narrativeHtml fallback (storage-adapter) and raw err.message error lines (char-creation /
// ui-portrait). With provider keys in localStorage, any such sink is a credential-theft
// vector, not a cosmetic bug. Source contracts because the sinks are DOM paths the headless
// harness can't execute; comments are stripped before matching (the VOICE DELETE precedent —
// the fix's own comments name the bad pattern).
try {
  var _fsX = require("fs"), _pathX = require("path");
  var _rootX = _pathX.join(__dirname, "..");
  // ① The narrativeHtml innerHTML sink stays dead. The transcript is the canonical record;
  //    pre-transcript blobs degrade to initReplaySession's escaped fallbacks.
  var _sadX = _stripComments(_fsX.readFileSync(_pathX.join(_rootX, "storage-adapter.js"), "utf8"));
  if (/innerHTML\s*=\s*[^;\n]*narrativeHtml/.test(_sadX)) {
    console.error("INJECTION SINK CONTRACT: storage-adapter.js renders narrativeHtml via innerHTML again — server-blob HTML is untrusted; rebuild from the transcript (rebuildNarrativeFromTranscript / initReplaySession) instead.");
    process.exit(1);
  }
  if (_sadX.indexOf("initReplaySession") < 0) {
    console.error("INJECTION SINK CONTRACT: storage-adapter.js lost the initReplaySession fallback after server adopt — pre-transcript blobs would show an empty story pane silently.");
    process.exit(1);
  }
  // ② No file may concatenate an error's .message into innerHTML unescaped. err.message can
  //    carry provider/network response text — attacker-influenced on a hostile endpoint.
  var _uiFilesX = _fsX.readdirSync(_rootX).filter(function (f) { return /\.js$/.test(f) && f !== "sw.js"; });
  var _sinkHitsX = [];
  _uiFilesX.forEach(function (f) {
    _stripComments(_fsX.readFileSync(_pathX.join(_rootX, f), "utf8")).split("\n").forEach(function (line, i) {
      // Inspect the ASSIGNED EXPRESSION only, not the whole physical line — game.js packs an
      // innerHTML assignment and a legit showToast err.message read into one dense line (first
      // run's false positive). The statement ends at the first ';' OUTSIDE quotes: a naive
      // [^;]* stops inside "color:var(--red);" and truncates the expression before
      // err.message — sabotage caught that as a MISSED clause on the first proof run.
      var mX, reX = /\.innerHTML\s*=\s*/g;
      while ((mX = reX.exec(line))) {
        var exprX = "", qX = "", jX, chX;
        for (jX = mX.index + mX[0].length; jX < line.length; jX++) {
          chX = line.charAt(jX);
          if (qX) { if (chX === "\\") { exprX += chX + line.charAt(jX + 1); jX++; continue; } if (chX === qX) qX = ""; }
          else if (chX === "'" || chX === '"') qX = chX;
          else if (chX === ";") break;
          exprX += chX;
        }
        if (/\.message\b/.test(exprX) && exprX.indexOf("escHtml(") < 0) {
          _sinkHitsX.push(f + ":" + (i + 1) + "  " + line.trim().slice(0, 120));
        }
      }
    });
  });
  if (_sinkHitsX.length) {
    console.error("INJECTION SINK CONTRACT: .message rendered via innerHTML without escHtml() — wrap it (error text is untrusted):");
    _sinkHitsX.forEach(function (h) { console.error("  - " + h); });
    process.exit(1);
  }
} catch (e) { console.error("INJECTION SINK CHECK FAILED: " + e.message); process.exit(1); }

// ── BUG TRACKER SATELLITE CONTRACT (Fable f75, 2026-08-27) ─────────────────────────────
// The webhook feed and DOC/BUGS.md bodies are attacker-controlled text rendered on the same
// origin that holds provider keys. This satellite is HTML, so the .js-only generic scan above
// cannot see it; its own contract bans executable-HTML sinks altogether and pins the textContent
// funnel that every report field uses. Deliberately NOT a .message-specific pattern: this page's
// untrusted surface includes report/detail/meta/findings/actions and future feed fields.
try {
  var _pageBT = _src("bug_tracker.html");
  var _scriptMatchBT = _pageBT.match(/<script>([\s\S]*?)<\/script>/);
  if (!_scriptMatchBT) throw new Error("script block not found — update the satellite contract for the new shape");
  var _codeBT = _stripComments(_scriptMatchBT[1]);
  var _htmlSinkBT = /\.(?:innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(|document\.write(?:ln)?\s*\(/;
  if (_htmlSinkBT.test(_codeBT)) {
    console.error("BUG TRACKER INJECTION CONTRACT: executable-HTML sink found — report-derived text must stay in textContent/createTextNode on this satellite.");
    process.exit(1);
  }
  var _elBT = _codeBT.slice(_codeBT.indexOf("function el("), _codeBT.indexOf("function copyText("));
  if (!_elBT || !/e\.textContent\s*=\s*text/.test(_elBT)) {
    console.error("BUG TRACKER INJECTION CONTRACT: el() lost its textContent assignment — every report-derived field routes through this inert-text boundary.");
    process.exit(1);
  }
  [
    'el("pre","report",b.report)',
    'el("pre","report",body)',
    'el("div","sectext",text)',
    'el("span","actval",val)' /* #651: every QA-activity value (the routine's log, read off the same origin) stays inert too */
  ].forEach(function(sink) {
    if (_codeBT.indexOf(sink) < 0) {
      console.error("BUG TRACKER INJECTION CONTRACT: report-derived text no longer reaches the pinned inert sink: " + sink);
      process.exit(1);
    }
  });
  if (_codeBT.indexOf("window.__bugTrackerTest") < 0 ||
      !/window\.__bugTrackerTest\s*=\s*\{[\s\S]*?parseBugs\s*:\s*parseBugs[\s\S]*?renderBug\s*:\s*renderBug[\s\S]*?renderFeedReport\s*:\s*renderFeedReport/.test(_codeBT)) {
    console.error("BUG TRACKER CONTRACT: window.__bugTrackerTest must expose parseBugs, renderBug, and renderFeedReport so the untrusted render paths stay browser-drivable.");
    process.exit(1);
  }
  /* #651: the QA Agent Activity section — its parser is lifted by markers into dev/tests-651-qa-activity.js, its
     renderers ride the seam, and an unreadable log is SAID on the page (the catch path renders the error text). */
  if (_scriptMatchBT[1].indexOf("// ── QA activity (pure)") < 0 || _scriptMatchBT[1].indexOf("// ── QA activity (DOM)") < 0 || /* the markers are comments — read the raw script, not the stripped copy */
      !/window\.__bugTrackerTest\s*=\s*\{[\s\S]*?parseActivity\s*:\s*parseActivity[\s\S]*?renderActivitySection\s*:\s*renderActivitySection/.test(_codeBT)) {
    console.error("BUG TRACKER CONTRACT: the QA activity parser must sit between its two markers and ride the seam (parseActivity, renderActivitySection) so dev/tests-651-qa-activity.js can lift and drive it.");
    process.exit(1);
  }
  if (!/\.catch\(function\(e\)\{renderActivitySection\(wrap,\[\],e\.message\);\}\)/.test(_codeBT)) {
    console.error("BUG TRACKER CONTRACT: an unreadable DOC/QA_ACTIVITY.md must be said on the page — loadActivity's catch no longer renders the error text (a blank section would hide a dead routine).");
    process.exit(1);
  }
  console.log("[bug-tracker] contract OK — report fields stay inert and browser seam is present");
} catch (e) { console.error("BUG TRACKER CONTRACT CHECK FAILED: " + e.message); process.exit(1); }

// ── #17 / P2-03 GROWTH TELEMETRY CONTRACT ──────────────────────────────────────────────
// Byte measurement is deliberately modal-only: putting it on updateHealthDot's hot path would
// JSON-stringify the mature transcript/memory repeatedly just to paint a tiny status marker.
try {
  var _hmGT = _src("ui-modals.js");
  if (_hmGT.indexOf('healthIndicators(worldState,(typeof memory!=="undefined"?memory:null),true)') < 0) {
    console.error("GROWTH TELEMETRY CONTRACT: the #17 modal no longer opts into pure world+memory byte measurement.");
    process.exit(1);
  }
  if (_hmGT.indexOf("growth=h.growth||[]") < 0 || _hmGT.indexOf("UTF-8 JSON bytes") < 0 ||
      _hmGT.indexOf("gr.count.toLocaleString()") < 0 || _hmGT.indexOf("growthSize(gr.bytes)") < 0) {
    console.error("GROWTH TELEMETRY CONTRACT: the #17 modal no longer renders the measured per-store bytes/counts truthfully.");
    process.exit(1);
  }
} catch (eGT) { console.error("GROWTH TELEMETRY CONTRACT CHECK FAILED: " + (eGT && eGT.message)); process.exit(1); }

// ── BIBLE-SERVER WRITE-AUTH CONTRACT (v1.521, ChatGPT review 2026-08-01) ─────────────────
// dev/bible-server.js binds loopback, but ANY webpage open while it runs can POST to
// localhost, and install-bible validates shape, not author intent — so /install requires a
// per-run random token printed at server startup. The supported Bible Editor is instead served
// from localhost: its browser-set Origin is the authority, so it must never ask the user for a
// token. These clauses pin both routes: local-origin/token auth is checked before the body, the
// editor is prompt-free, and the legacy necro tool still carries the fallback token.
try {
  var _fsB = require("fs"), _pathB = require("path");
  var _rootB = _pathB.join(__dirname, "..");
  var _srvB = _stripComments(_fsB.readFileSync(_pathB.join(_rootB, "dev", "bible-server.js"), "utf8"));
  // ① The token must be RANDOM PER RUN — a constant would be shared by every drive-by page.
  if (!/TOKEN\s*=\s*crypto\.randomBytes\(/.test(_srvB)) {
    console.error("BIBLE-SERVER WRITE-AUTH: TOKEN is no longer crypto.randomBytes per run — a static/absent token lets any local webpage write the bible while the server runs.");
    process.exit(1);
  }
  // ② The guard itself, refusing with 403, BEFORE the body is accepted.
  if (!/req\.headers\[["']x-bible-token["']\]\s*!==\s*TOKEN/.test(_srvB) || !/send\(403/.test(_srvB)) {
    console.error("BIBLE-SERVER WRITE-AUTH: /install lost the x-bible-token !== TOKEN → 403 guard — writes are open to any local webpage again.");
    process.exit(1);
  }
  if (_srvB.indexOf("x-bible-token") > _srvB.indexOf('var body = ""')) {
    console.error("BIBLE-SERVER WRITE-AUTH: the token check moved AFTER the body read — refuse before accepting an unauthenticated upload.");
    process.exit(1);
  }
  // ③ CORS must allow the header or the browser preflight silently kills authorized saves.
  if (!/Access-Control-Allow-Headers[^\n]*X-Bible-Token/.test(_srvB)) {
    console.error("BIBLE-SERVER WRITE-AUTH: Access-Control-Allow-Headers lost X-Bible-Token — the browser preflight would strip auth and every save 403s.");
    process.exit(1);
  }
  // ④ The one client keeps one POST boundary and NO credential UI. (The file:// necro conversion page,
  //    the only other client, was deleted 2026-10-03 once its shortlist was installed — clutter pass.)
  var _editorAuth = _stripComments(_fsB.readFileSync(_pathB.join(_rootB, "bible_editor.html"), "utf8"));
  if ((_editorAuth.match(/\/install"/g) || []).length !== 1 ||
      _editorAuth.indexOf("X-Bible-Token") >= 0 || _editorAuth.indexOf("srvToken") >= 0 ||
      _editorAuth.indexOf("bible-server write token") >= 0) {
    console.error("BIBLE-SERVER WRITE-AUTH: bible_editor.html must have one /install boundary and ZERO write-token headers/prompts — Bible Editor.cmd supplies localhost authority.");
    process.exit(1);
  }
} catch (e) { console.error("BIBLE-SERVER WRITE-AUTH CHECK FAILED: " + e.message); process.exit(1); }

// ── ENGINE MANIFEST CONTRACT (ChatGPT review 2026-08-01, finding 5 — the #17 rot class) ──
// dev/engine-manifest.js is THE ordered engine list; node (load-engine.js) and the browser
// test page (test.html) both derive from it. These clauses pin the two relationships that
// used to rot silently: manifest ↔ index.html (an engine file added to the shell but not the
// manifest = tests quietly stop covering it) and test.html ↔ manifest (a static tag creeping
// back = the manual-copy class returns).
try {
  var _fsM = require("fs"), _pathM = require("path");
  var _rootM = _pathM.join(__dirname, "..");
  var _manifest = require("./engine-manifest.js");
  var _manFiles = _manifest.map(function (e) { return e.file; });
  // ① Derive the expectation FROM index.html: its <script src> order, minus the DOM-wiring
  //    files (wasm-probe, char-creation, ui-*, car-session, companion-talk, stt). class_bible.js needs no special insert
  //    since C6-② (2026-08-03) put it in the real shell load order.
  var _idxM = _fsM.readFileSync(_pathM.join(_rootM, "index.html"), "utf8");
  var _idxScripts = [], _mIdx, _reIdx = /<script src="([^"]+\.js)"/g;
  while ((_mIdx = _reIdx.exec(_idxM))) if (_mIdx[1].indexOf("/") < 0) _idxScripts.push(_mIdx[1]);
  var _expected = _idxScripts.filter(function (f) {
    return !(f === "wasm-probe.js" || f === "char-creation.js" || f === "stt.js" || f === "car-session.js" || f === "companion-talk.js" || /^ui-/.test(f));
  });
  if (_expected.join("|") !== _manFiles.join("|")) {
    console.error("ENGINE MANIFEST CONTRACT: dev/engine-manifest.js no longer matches index.html's engine load order.");
    console.error("  expected (from index.html): " + _expected.join(", "));
    console.error("  manifest:                   " + _manFiles.join(", "));
    console.error("  An engine file added to index.html must land in the manifest in the same commit — otherwise the tests silently stop loading it.");
    process.exit(1);
  }
  // ② Every manifest entry carries a load-guard symbol (test.html names missing files by it).
  var _badSym = _manifest.filter(function (e) { return !e.sym; });
  if (_badSym.length) {
    console.error("ENGINE MANIFEST CONTRACT: manifest entries missing a sym (test.html's load guard goes blind): " + _badSym.map(function (e) { return e.file; }).join(", "));
    process.exit(1);
  }
  // ③ test.html generates its tags from the manifest — no static engine tag may creep back.
  var _thM = _fsM.readFileSync(_pathM.join(_rootM, "test.html"), "utf8");
  if (_thM.indexOf('src="dev/engine-manifest.js"') < 0 || _thM.indexOf("ENGINE_MANIFEST") < 0) {
    console.error("ENGINE MANIFEST CONTRACT: test.html no longer loads dev/engine-manifest.js / generates its tags from ENGINE_MANIFEST — the manual-copy rot class (#17) is back.");
    process.exit(1);
  }
  var _staticTags = _manFiles.filter(function (f) { return _thM.indexOf('<script src="' + f + '"') >= 0; });
  if (_staticTags.length) {
    console.error("ENGINE MANIFEST CONTRACT: test.html has static engine <script> tags again (" + _staticTags.join(", ") + ") — they shadow the generated list and will rot; remove them (the manifest loop writes every tag).");
    process.exit(1);
  }
} catch (e) { console.error("ENGINE MANIFEST CHECK FAILED: " + e.message); process.exit(1); }

// ── SCRIPT SYNTAX CONTRACT (2026-09-06, the v1.835 stray-quote incident) ──
// The engine loader executes only the manifest files; the DOM-wiring files (ui-*.js, char-creation,
// stt, wasm-probe) were never even PARSED by the suite, so a syntax error in one of them — a
// string-concatenation slip in ui-panels.js — passed 2,027 green assertions and broke the whole
// page (every later script's globals went undefined). Every <script src> in the shell must parse.
try {
  var _vmS = require("vm"), _fsS = require("fs"), _pathS = require("path"), _rootS = _pathS.join(__dirname, "..");
  var _idxS = _fsS.readFileSync(_pathS.join(_rootS, "index.html"), "utf8"), _reS = /<script src="([^"]+\.js)"/g, _mS, _badS = [];
  while ((_mS = _reS.exec(_idxS))) {
    var _fS = _mS[1]; if (_fS.indexOf("/") >= 0) continue;
    try { new _vmS.Script(_fsS.readFileSync(_pathS.join(_rootS, _fS), "utf8"), { filename: _fS }); }
    catch (eS) { _badS.push(_fS + " — " + eS.message); }
  }
  if (_badS.length) { console.error("SCRIPT SYNTAX CONTRACT: a script index.html loads does not parse:\n  " + _badS.join("\n  ")); process.exit(1); }
  console.log("[syntax] script syntax contract OK — every <script src> in index.html parses");
} catch (e) { console.error("SCRIPT SYNTAX CONTRACT FAILED: " + e.message); process.exit(1); }

// ── PERFORMANCE BENCH LOADER CONTRACT (Sol review P2-02, 2026-08-28) ─────────
// A benchmark that hand-copies engine order can fail before measuring anything while the real
// suite stays green. Both committed benches must take the complete order from load-engine.js,
// and their comparison labels must describe the controls they actually execute today.
try {
  var _benchSpecsM = [
    { file: "dev/bench-lz-memo.js", control: "CONTROL (memo reset every call)", current: "CURRENT (memo live)" },
    { file: "dev/bench-rag-memo.js", control: "CONTROL (wrapper memos reset every call)", current: "CURRENT (wrapper memos live)" }
  ];
  for (var _biM = 0; _biM < _benchSpecsM.length; _biM++) {
    var _bsM = _benchSpecsM[_biM];
    var _benchM = _fsM.readFileSync(_pathM.join(_rootM, _bsM.file), "utf8");
    var _benchCodeM = _stripComments(_benchM);
    if (!/require\(["']\.\/load-engine\.js["']\)/.test(_benchCodeM) ||
        !/\.loadEngine\(\)/.test(_benchCodeM) || !/\.FILES/.test(_benchCodeM) ||
        /var\s+files\s*=\s*\[/.test(_benchCodeM)) {
      console.error("BENCH LOADER CONTRACT: " + _bsM.file + " must derive the COMPLETE engine order from dev/load-engine.js; copied or partial file lists silently rot.");
      process.exit(1);
    }
    if (_benchCodeM.indexOf(_bsM.control) < 0 || _benchCodeM.indexOf(_bsM.current) < 0 ||
        /git show HEAD:memory\.js|BEFORE \(|AFTER\s+\(/.test(_benchCodeM)) {
      console.error("BENCH LABEL CONTRACT: " + _bsM.file + " must name the current control and memo-live paths honestly; HEAD is not a pre-memo baseline.");
      process.exit(1);
    }
  }
} catch (e) { console.error("PERFORMANCE BENCH CONTRACT FAILED: " + e.message); process.exit(1); }

// ── #14 PENDING ACTION CONTRACT (v1.530, B16 residual) ───────────────────────────────────
// The helpers are engine-tested; these pin the WIRING the DOM path owns — each clause is a
// coupling the B16 record explicitly warned about, so a drop is a regression by name.
try {
  var _fsP = require("fs"), _pathP = require("path");
  var _rootP = _pathP.join(__dirname, "..");
  var _gameP = _stripComments(_fsP.readFileSync(_pathP.join(_rootP, "game.js"), "utf8"));
  var _bootP = _stripComments(_fsP.readFileSync(_pathP.join(_rootP, "ui-boot.js"), "utf8"));
  // ① The story-failure path persists the action (TT excluded — cross-channel restore).
  if (!/if\(!isTT\)savePendingAction\(txt\)/.test(_gameP)) {
    console.error("PENDING ACTION CONTRACT: the sendAction failure path no longer persists the story action — a page kill before the retry tap erases the player's words again (B16).");
    process.exit(1);
  }
  // ② A committed turn clears it — without this, a stale draft haunts every reload. The pin is
  //    the guarded CALL inside commitGmTurn's own span (ending at restoreFailedInput, the next
  //    function): the first sabotage run matched the helper DEFINITION through an over-wide
  //    slice and reported the clause green while the call was gone (MISSED, 2026-08-03).
  var _cgtP = _gameP.slice(_gameP.indexOf("function commitGmTurn"), _gameP.indexOf("function restoreFailedInput"));
  if (!/if\(typeof clearPendingAction==="function"\)clearPendingAction\(\);/.test(_cgtP)) {
    console.error("PENDING ACTION CONTRACT: commitGmTurn no longer clears the pending action — a successful turn must supersede the persisted draft.");
    process.exit(1);
  }
  // ③ Boot restores THROUGH restoreFailedInput (its refuse-to-clobber rule is load-bearing:
  //    an STT draft typed before the restore outranks the failed action).
  if (_bootP.indexOf("restorePendingAction()") < 0 || !/restoreFailedInput\(\s*_pi\s*,\s*_pa\s*\)/.test(_bootP)) {
    console.error("PENDING ACTION CONTRACT: ui-boot no longer restores via restoreFailedInput — a direct .value= write would clobber a fresh draft (the B16 refuse-to-clobber rule).");
    process.exit(1);
  }
  // ④ The persist helper writes its OWN key and never saveAll (a failure-path flush would also
  //    persist the orphan player transcript entry — the row's second warning).
  var _spaP = _gameP.slice(_gameP.indexOf("function savePendingAction"), _gameP.indexOf("function clearPendingAction"));
  if (_spaP.indexOf("store.set(PENDING_ACT_K") < 0 || _spaP.indexOf("saveAll") >= 0) {
    console.error("PENDING ACTION CONTRACT: savePendingAction must write ONLY its own key (store.set(PENDING_ACT_K,...)), never saveAll — a failure-path flush persists the orphan transcript entry.");
    process.exit(1);
  }
} catch (e) { console.error("PENDING ACTION CHECK FAILED: " + e.message); process.exit(1); }

// ── #113 STT UPGRADES CONTRACT (v1.536 — DOC/Research/DOC_whisper_stt.html §4, user go 2026-08-03) ──
// stt.js is a DOM-wiring file the headless harness never loads, so the four car-fix wirings
// are pinned as source contracts (sttBiasPrompt itself is engine-tested in helpers).
try {
  var _fsS = require("fs"), _pathS = require("path");
  var _stt = _stripComments(_src("stt.js"));
  // §4a — the bias rides every transcription request (a silent drop resurrects Frizwick→Physics).
  if (!/form\.append\("prompt",\s*bias\)/.test(_stt) || _stt.indexOf("sttBiasPrompt") < 0) {
    console.error("STT UPGRADES: the Whisper prompt-bias append is gone from _transcribeOnce — fantasy nouns decode as homophones again (#113 §4a).");
    process.exit(1);
  }
  // §4b — primary model constant + the loud one-retry fallback path.
  if (!/STT_CLOUD_MODEL\s*=/.test(_stt) || !/STT_CLOUD_FALLBACK\s*=/.test(_stt) || !/_transcribeOnce\(blob,\s*ext,\s*route,\s*STT_CLOUD_FALLBACK,\s*audioMs\)/.test(_stt)) {/* #625: the route and the take's duration ride the retry */
    console.error("STT UPGRADES: the model constants / fallback retry are gone — a primary-model failure now means a silently dead mic (#113 §4b).");
    process.exit(1);
  }
  if (/form\.append\("model",\s*"whisper-1"\)/.test(_stt)) {
    console.error("STT UPGRADES: a hardcoded whisper-1 model append crept back — route through STT_CLOUD_MODEL/STT_CLOUD_FALLBACK.");
    process.exit(1);
  }
  // §4c — the cap runs on the constant (no literal 15000 wall) and every teardown kills the VAD.
  if (!/},\s*STT_MAX_RECORD_MS\)/.test(_stt) || /,\s*15000\)/.test(_stt)) {
    console.error("STT UPGRADES: the recording cap no longer runs on STT_MAX_RECORD_MS — the 15s wall is back (#113 §4c).");
    process.exit(1);
  }
  var _tdS = _stt.slice(_stt.indexOf("function _cloudTeardownStream"), _stt.indexOf("function _cloudFinish"));
  if (_tdS.indexOf("_vadStop()") < 0) {
    console.error("STT UPGRADES: _cloudTeardownStream no longer stops the VAD monitor — the poll/source leak across takes (monotonic-resources rule).");
    process.exit(1);
  }
  // §4d — the mic-path telemetry that makes the narrowband-BT car case visible in reports.
  if (_stt.indexOf("getSettings") < 0 || !/erCrumb\("stt-mic"/.test(_stt)) {
    console.error("STT UPGRADES: the mic getSettings → #16 crumb telemetry is gone — the suspected dominant car factor becomes invisible again (#113 §4d).");
    process.exit(1);
  }
} catch (e) { console.error("STT UPGRADES CHECK FAILED: " + e.message); process.exit(1); }

// ── #77 CONFIRM GATE CONTRACT (v1.548 — DOC/Research/DOC_nonsense_filter.html §4) ─────────────────
// The pure half (sttConfidence/sttSuspicion/parseConfirmCommand/sttLogEvent) is engine-tested
// in helpers; the stt.js wiring is pinned here because the harness never loads DOM files.
try {
  var _sttC = _stripComments(_src("stt.js"));
  // ① Interceptor ORDER: the pending-confirmation branch must precede the carVoiceCommand
  //    block inside _applySendPolicy — otherwise a spoken "no" (2 chars) is eaten by the
  //    rank-8 gate, a "two" answers the #78 menu instead of the confirmation, and busy parks
  //    the answer as an action (the #78 ordering lesson, one rung higher).
  var _aspC = _sttC.slice(_sttC.indexOf("function _applySendPolicy"), _sttC.indexOf("function _enterConfirm"));
  var _iConf = _aspC.indexOf("_confirmPending"), _iCar = _aspC.indexOf("carVoiceCommand");
  if (_iConf < 0 || (_iCar >= 0 && _iConf > _iCar)) {
    console.error("CONFIRM GATE: the _confirmPending interceptor no longer sits ABOVE carVoiceCommand in _applySendPolicy — a spoken 'no'/'two' answer gets eaten by the #78 grammar or the short-transcript gate (#77).");
    process.exit(1);
  }
  // ② Layer 0's signal is actually requested: logprobs ride the gpt-4o transcription request.
  if (!/form\.append\("include\[\]",\s*"logprobs"\)/.test(_sttC)) {
    console.error("CONFIRM GATE: the include[]=logprobs request field is gone from _transcribeOnce — the confirm gate's primary confidence signal is silently absent and every cloud utterance reads as no-signal (#77 Layer 0).");
    process.exit(1);
  }
  // ③ A confirmed send uses the PENDING text, never a re-read of the field (the field is
  //    cleared on entry; re-reading it would send the ANSWER word as the action).
  if (!/sendAction\(pend\.text\)/.test(_sttC)) {
    console.error("CONFIRM GATE: _resolveConfirm no longer sends the stored pending text — a confirmed turn would send the wrong string (#77 Layer 2).");
    process.exit(1);
  }
} catch (e) { console.error("CONFIRM GATE CHECK FAILED: " + e.message); process.exit(1); }

// Exit 0 = ALL GREEN; exit 1 = failures (blocks the commit via .git/hooks/pre-commit).
//   node dev/run-tests.js                     — full suite
//   node dev/run-tests.js <section-substring> — #20: run only sections whose name contains
//     the substring (case-insensitive), e.g. `node dev/run-tests.js quest`. Reporter-level
//     filter — engine-tests.js is untouched; t() no-ops outside matching sections.
// The suites are DOM-free by design (see engine-tests.js), so no browser or jsdom is needed.
var fs=require("fs");
var path=require("path");
var engine=require("./load-engine.js");
try{engine.loadEngine();}
catch(e){console.error(e.message);process.exit(1);}
// INJECTION SINK CONTRACT ③ (behavioral half): escHtml is the one escape everything above
// leans on — prove it neutralizes a script payload, don't assume it.
if (escHtml('<img src=x onerror="alert(1)">&\'"') !== "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;&#39;&quot;") {
  console.error("INJECTION SINK CONTRACT: escHtml() no longer neutralizes markup — every escaped render in the app just became a sink.");
  process.exit(1);
}
var geval=eval; // indirect eval → global scope (same loader convention as load-engine.js)
/* #199: `require` is module-scoped and invisible to indirect-eval'd tests, so a fixture-reading
   test gets fs through this handle instead. test.html never defines it — browser runs of such
   tests must guard on typeof and skip, keeping node CI the gate for fixture pins. */
global.__fsForTests=fs;global.__rootForTests=path.join(__dirname,"..");global.__cpForTests=require("child_process");global.__osForTests=require("os");global.__cryptoForTests=require("crypto");/* #659: the sprite receipt pins the delivery's sha256 *//* #599 (c): the census tool runs as a child process in its own test */
geval(fs.readFileSync(path.join(__dirname,"village-measure.js"),"utf8"));/* #6 D4: the village acceptance measure — engine-visible so the suite can run it on a corpus */
geval(fs.readFileSync(path.join(__dirname,"loc-repair-core.js"),"utf8"));/* #156B: the location repair census/apply core — engine-visible for the identity battery (drives the SHIPPING executors) */
geval(fs.readFileSync(path.join(__dirname,"engine-tests.js"),"utf8"));

var filterRaw=process.argv[2]||"";
var filter=filterRaw.toLowerCase();
var pass=0,fails=[];
var curSection="",sectionOn=!filter,matchedSections=0;
var _frozenGolden=require("./frozen-golden.js");
function _frozenFailureDetail(name){
  if(name==="derived cleanTxt strip regex is byte-identical to the frozen literal")
    return _frozenGolden.failureDiff(__dirname+"/..","dev/golden/tag-table-strip.golden",_CT_TAGS.source);
  if(name==="derived STATE TAGS doc block frozen (the money-tested prompt text, byte-level)")
    return _frozenGolden.failureDiff(__dirname+"/..","dev/golden/tag-table-doc.golden",buildStateTagsDoc());
  return "";
}
runEngineTests({
  section:function(name){
    curSection=name;
    sectionOn=!filter||name.toLowerCase().indexOf(filter)!==-1;
    if(filter&&sectionOn)matchedSections++;
  },
  t:function(name,fn){
    if(!sectionOn)return; // #20 section filter — skipped sections never execute
    var label=curSection+" › "+name;
    try{
      var r=fn();
      if(r===true||r===undefined)pass++;
      else fails.push(label+" — "+r+_frozenFailureDetail(name));
    }catch(e){fails.push(label+" — threw: "+e.message);}
  }
});
if(filter&&matchedSections===0){
  console.error("FILTER \""+filterRaw+"\" matched 0 sections — NOTHING ran (typo?). Remove the argument for the full suite.");
  process.exit(1);
}
if(fails.length){
  console.error("ENGINE TESTS FAILED ("+fails.length+" of "+(pass+fails.length)+"):");
  for(var f=0;f<fails.length;f++)console.error("  ✗ "+fails[f]);
  console.error("Open test.html in a browser for the full red/green view.");
  process.exit(1);
}
// The three audit fragments need isolated fetch/storage globals, so the full gate runs them as
// child processes only after the shared engine suite is green. Filtered sabotage runs skip this
// layer: their named section must remain the only possible attribution source.
if(!filter){
  var _cpStandalone=require("child_process");
  var _standalone=_cpStandalone.spawnSync(process.execPath,[path.join(__dirname,"run-standalone-suites.js")],{cwd:path.join(__dirname,".."),encoding:"utf8"});
  process.stdout.write(String(_standalone.stdout||""));
  process.stderr.write(String(_standalone.stderr||""));
  if(_standalone.status!==0){
    console.error("STANDALONE VERIFIER GATE FAILED — the isolated transport/dedup suites did not all pass.");
    process.exit(1);
  }
}
if(filter){
  console.log("FILTERED GREEN — \""+filterRaw+"\": "+matchedSections+" section(s) matched, "+pass+" assertions passed — NOT the full suite");
}else{
  console.log("ALL GREEN — "+pass+" assertions passed (engine tests)");
}
process.exit(process.exitCode||0);/* #264 class fix: the hard exit(0) WIPED process.exitCode, so every contract that failed via exitCode=1 (the #213 refusal-copy guard, the #279 census, this file's own catch arms) was vacuous on the green-suite path — red output, green exit. All five setters are now effective. */
