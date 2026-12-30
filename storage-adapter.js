// storage-adapter.js
// Thin adapter between game state and storage backend.
//
// LOCAL mode (default): synchronous localStorage — identical to existing behaviour.
// SERVER mode: local-first with async write-through to the Fly.io Hono server.
//
// Auth flow:
//   storageAdapter.loginWithServer(serverUrl, onSuccess)
//     Opens a GitHub OAuth popup → server postMessages the session ID back →
//     adapter stores it in localStorage and enables server mode.
//
// All game code continues to call saveAll() unchanged.

var storageAdapter = (function() {

  var SERVER_URL_KEY = "tnd_server_url_v1";
  var SERVER_TOK_KEY = "tnd_server_tok_v1";
  var SERVER_PROV_KEY = "tnd_server_prov_v1";/* #610: the sign-in door used last ("github" | "google") — a provider-less reconnect uses it */

  var _serverUrl           = null;   // null = local mode
  var _token               = null;
  var _syncing             = false;
  var _pendingSync         = false;  // retry after current sync completes
  var _portraitDirty       = false;
  var _portraitRefusalSaid = false;   // a portrait upload the server will never accept is said once per page (audit S9)
  var _portraitSyncedOnce  = false;  // upload portrait on first sync of session
  var _popup               = null;
  var _popupCb             = null;
  var _syncSizeWarned      = false;  // #67: warn once per page session, not once per oversized POST
  var _bootPushToast       = false;  // JP0-11: one "final turns synced" toast per page load

  // ── JP0-11 (Fable f68): the page-hide flush is SIZE-BOUNDED ──────────────────────────────
  // The unload / page-hide flush rides fetch(keepalive:true) because a plain fetch is abandoned
  // on unload (audit E34). The Fetch spec caps the TOTAL in-flight keepalive request BODY at
  // 64 KiB; over that the browser rejects the request outright — and that rejection landed in the
  // beacon path's swallowing .catch, so nothing surfaced: no console line, no badge, no toast.
  // The documented "closing/backgrounding can't drop the final turn" guarantee was therefore dead
  // for MOST saves, not merely mature ones — the PC's base64 portrait rides INLINE by design (see
  // _stripNpcPortraits), and a 40-100KB data URL clears 64 KiB on its own from roughly turn 1.
  //
  // The fix does NOT attempt the doomed request and does NOT chunk. Over the margin the flush
  // marks this campaign DIRTY — the TURN NUMBER only; the state itself is already on disk — and
  // the next load() for that campaign PUSHES before it will consider adopting any server copy.
  // The CAS turn guard is untouched: it still arbitrates a genuine two-device conflict (loudly);
  // this only guarantees the local final turns are on the table when it does.
  var FLUSH_KEEPALIVE_MAX = 56 * 1024;          // BYTES — the safety margin under the spec's 64 KiB
  var SYNC_DIRTY_K        = "tnd_sync_dirty_v1";
  var SYNC_DIRTY_CAP      = 8;                  // campaigns tracked at once (monotonic-resources rule)

  // The keepalive cap is measured in BYTES; payload.length is a CHARACTER count. The compressed
  // transcript (#92, {__lz} UTF-16 code units) encodes to up to 3 UTF-8 bytes per character, so
  // the char count is a systematic UNDER-estimate exactly where the payload is heaviest — using it
  // as the gate would let genuinely-over-cap bodies through. TextEncoder gives the true number;
  // without it we fall back to the char count, which is a lower bound (never an over-report).
  function _payloadBytes(s) {
    s = s || "";
    try { if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(s).length; } catch (e) { /* audit E15: a FEATURE probe, not a data condition — the char-count fallback below is a documented lower bound, so there is nothing lost to report. */ }
    return s.length;
  }
  // Pure gate (exposed for the engine tests): is this payload too big to flush on keepalive?
  function flushTooBigForKeepalive(payload) { return _payloadBytes(payload) > FLUSH_KEEPALIVE_MAX; }

  // ONE campaign-key resolver for both ends of the marker's life — the flush writes it and a later
  // boot reads it, and a disagreement between the two would strand the marker forever (the flush
  // happens with the campaign active; so does the boot).
  function _dirtyKey(explicit) {
    if (explicit) return explicit;
    var a = (typeof getActiveCampId === "function") ? getActiveCampId() : null;
    var b = (typeof worldState !== "undefined" && worldState) ? worldState.campId : null;
    return a || b || "default";
  }
  // The marker lives in the `store` wrapper, NOT raw localStorage: store keeps the value in memory
  // when the disk write fails, so a quota-stressed device still remembers the unsynced turn for the
  // rest of the session (the same reasoning as syncSizeWarnOnce).
  function _dirtyRead() {
    try {
      var raw = (typeof store !== "undefined") ? store.get(SYNC_DIRTY_K) : null;
      var o = raw ? JSON.parse(raw) : null;
      return (o && typeof o === "object" && Object.prototype.toString.call(o) !== "[object Array]") ? o : {};
    } catch (e) { return {}; }
  }
  function _dirtyWrite(map) {
    try { if (typeof store !== "undefined") store.set(SYNC_DIRTY_K, JSON.stringify(map)); }
    catch (e) { console.warn("[storage] could not persist the unsynced-flush marker (" + (e && e.message) + ") — the final turns stay local until the next successful sync"); }
  }
  function markFlushDirty(campId, turn) {
    var id = _dirtyKey(campId), map = _dirtyRead(), keys = Object.keys(map);
    if (!(id in map) && keys.length >= SYNC_DIRTY_CAP) {
      console.warn("[storage] unsynced-flush markers full (" + SYNC_DIRTY_CAP + ") — dropping the oldest, campaign '" + keys[0] + "' (turn " + map[keys[0]] + "); its final turns upload on its next ordinary sync instead");
      delete map[keys[0]];
    }
    map[id] = turn;
    _dirtyWrite(map);
  }
  function flushDirtyTurn(campId) {
    var map = _dirtyRead(), v = map[_dirtyKey(campId)];
    return (typeof v === "number") ? v : null;
  }
  function clearFlushDirty(campId) {
    var id = _dirtyKey(campId), map = _dirtyRead();
    if (!(id in map)) return;
    delete map[id];
    if (Object.keys(map).length) _dirtyWrite(map);
    else { try { if (typeof store !== "undefined") store.del(SYNC_DIRTY_K); } catch (e) { /* audit E15: storage-AVAILABILITY only — store.del never throws on a data condition, and the marker map is already empty in memory. */ } }
  }
  // Clear the marker ONLY on a confirmed 2xx push of OUR OWN payload. A 409 self-heal acks the
  // SERVER's turn, which is no proof our turns landed — the retry it fires clears it on its 200.
  // campId (audit 2026-11-19, S1) names the campaign whose push landed: the answer can arrive after this device has
  // switched to another campaign, and the marker it clears is the POSTED campaign's, never the one now open.
  function _flushAcked(turnAt, campId) {
    if (campId) _delHeld[campId] = true;   /* S12 live: an acknowledged save — the campaign is looked up from now on, list row or not */
    var u = campId ? slotUnsentTurn(campId) : null;   /* audit S12: the "left unacknowledged" mark of the POSTED campaign goes with the acknowledgement of its turn */
    if (u != null && typeof turnAt === "number" && turnAt >= u) slotUnsentClear(campId);
    var t = flushDirtyTurn(campId);
    if (t == null) return;
    if (typeof turnAt === "number" && turnAt >= t) clearFlushDirty(campId);
  }

  // ── Auto-connect on page load ───────────────────────────────────────────
  // If a saved server URL + token exist in localStorage, restore server mode.

  function autoConnect() {
    try {
      var url = localStorage.getItem(SERVER_URL_KEY);
      var tok = localStorage.getItem(SERVER_TOK_KEY);
      if (url && tok) {
        _serverUrl = url;
        _token     = tok;
        syncSpeakerStars(null);   // #95.5: fire-and-forget bench adopt on boot (function is hoisted)
        fetchAccount(null);       // §3 gateway: populate serverAccount so gmViaServer can route
      }
    } catch(e) { /* audit E15: storage-AVAILABILITY only (privacy mode / no localStorage) — no saved session to restore means the app simply stays offline, which the sync badge already shows. */ }
  }

  /* #476: a satellite page loaded before the game (re)signed in holds the old session in memory and answers 401 on every
     library call (the character editor, 2026-09-27). Re-read the stored session and report whether it changed; the
     satellites retry a 401 once through this. No side effects — autoConnect's boot adopt/fetch stay on boot. */
  function reloadSession() {
    var url = null, tok = null;
    try { url = localStorage.getItem(SERVER_URL_KEY); tok = localStorage.getItem(SERVER_TOK_KEY); } catch (e) { return false; }
    if (!url || !tok) return false;
    var changed = (url !== _serverUrl) || (tok !== _token);
    if (changed) { _serverUrl = url.replace(/\/$/, ""); _token = tok; }
    return changed;
  }

  // ── Server configuration ────────────────────────────────────────────────

  function setServer(url, token) {
    _serverUrl = url ? url.replace(/\/$/, "") : null;
    _token     = token || null;
    try {
      if (_serverUrl && _token) {
        localStorage.setItem(SERVER_URL_KEY, _serverUrl);
        localStorage.setItem(SERVER_TOK_KEY, _token);
      } else {
        localStorage.removeItem(SERVER_URL_KEY);
        localStorage.removeItem(SERVER_TOK_KEY);
      }
    } catch(e) { /* audit E15: storage-AVAILABILITY only — _serverUrl/_token are already set in memory, so this session syncs normally; only the remembered login is lost. */ }
  }

  function isServerMode() { return !!_serverUrl; }

  function getServerUrl() { return _serverUrl; }

  // ── GitHub OAuth popup login ────────────────────────────────────────────

  function loginWithServer(serverUrl, onSuccess, provider, opts) {
    if (_popup && !_popup.closed) { _popup.focus(); return; }

    // provider: "github" (default) | "google" — same ticket flow, different first door (§5.2).
    var _authPath = provider === "google" ? "/auth/google" : "/auth/github";
    serverUrl = serverUrl.replace(/\/$/, "");
    _popupCb  = onSuccess || null;
    // Origin to accept postMessage auth from (audit E7) — the /auth/done page is served from the
    // server, so a genuine message carries this origin. Anything else is a forged token-fixation
    // attempt and is ignored. (file:// openers get a "null" origin and use the ticket-poll fallback.)
    var _authOrigin = (function(){ try { return new URL(serverUrl).origin; } catch(e) { return null; } })();

    var w = 600, h = 700;
    var left = Math.round(screen.width  / 2 - w / 2);
    var top  = Math.round(screen.height / 2 - h / 2);
    /* #610 (owner 2026-10-10: the phone is for checking the experience, never dev work — it should not need GitHub): a LINK
       (opts.link) attaches a second door to the account the player is signed in to. The window opens NOW, on the click — a popup
       opened after a fetch is blocked on phones — and is pointed at the door once the server's one-time link ticket is back.
       The rest of the flow is the ordinary one: the server answers the link with a fresh session for the SAME account. */
    var _link = !!(opts && opts.link);
    _popup = window.open(
      _link ? "" : serverUrl + _authPath,
      "tnd-auth",
      "width=" + w + ",height=" + h + ",left=" + left + ",top=" + top
    );
    // A blocked popup returns null (audit E75) — report it instead of failing silently.
    if (!_popup) { if (typeof _popupCb === "function") { _popupCb("Popup blocked — allow popups for this site and try again."); _popupCb = null; } return; }
    if (_link) {
      if (provider !== "google") { try { _popup.close(); } catch (x) { /* audit E15: a popup already gone refuses close() — nothing to link anyway */ } _popup = null; if (typeof _popupCb === "function") { _popupCb("Only Google can be linked."); _popupCb = null; } return; }
      _apiJson("/auth/link-ticket", "POST", { provider: "google" }, function (err, d) {
        if (err || !d || !d.ticket) {
          var why = (String(err).indexOf("HTTP 404") >= 0) ? "This server cannot link sign-ins yet (it needs server v1.7.5)." : "Could not start the link (" + (err || "no ticket came back") + ").";
          console.warn("[storage] #610 link ticket refused — " + why);
          if (typeof _popupCb === "function") { _popupCb(why); _popupCb = null; }
          if (_popup && !_popup.closed) { try { _popup.close(); } catch (x) { /* audit E15: a cross-origin/already-gone popup refuses close() — the refusal was reported above */ } }
          _popup = null; return;
        }
        try { _popup.location.href = serverUrl + _authPath + "?link=" + encodeURIComponent(d.ticket); }
        catch (x) { console.warn("[storage] #610 could not point the popup at the door: " + x.message); }
      });
    }

    // Listen for postMessage from /auth/done (works on https origins)
    // AND poll /auth/ticket/:ticket as fallback for file:// origins
    var _ticket = null;
    var _pollInterval = null;
    // #70: an abandoned popup (user closes the tab, walks away, or the OAuth screen just sits
    // there) otherwise leaves the "message" listener + both intervals alive for the rest of the
    // page session — a leak with no completion path. 5min is generous for a manual GitHub login
    // but bounds the leak. Cleared on every completion path below (onAuth + the popup-closed branch).
    var _authGiveUpTimer = setTimeout(function() {
      window.removeEventListener("message", onMsg);
      if (_pollInterval) { clearInterval(_pollInterval); _pollInterval = null; }
      if (_ticketPoll) { clearInterval(_ticketPoll); }
      console.warn("[storage] login abandoned — OAuth popup listener timed out after 5min");
      _popup = null; _popupCb = null;
    }, 5 * 60 * 1000);

    function onAuth(sessionId, username, avatarUrl) {
      clearTimeout(_authGiveUpTimer);
      window.removeEventListener("message", onMsg);
      if (_pollInterval) { clearInterval(_pollInterval); _pollInterval = null; }
      if (_popup && !_popup.closed) { try { _popup.close(); } catch(x) { /* audit E15: a cross-origin/already-gone popup refuses close() — nothing is lost, the auth result already arrived. */ } }
      _popup = null;
      setServer(serverUrl, sessionId);
      try { localStorage.setItem(SERVER_PROV_KEY, provider === "google" ? "google" : "github"); } catch (x) { /* audit E15: storage unavailable — only the remembered door is lost; the next reconnect asks */ }/* #610 */
      syncSpeakerStars(null);   // #95.5: fresh connect — adopt (or seed) the cloud star bench
      if (typeof _popupCb === "function") {
        _popupCb(null, { username: username, avatarUrl: avatarUrl });
        _popupCb = null;
      }
    }

    function onMsg(e) {
      // Reject messages from any origin but the server (audit E7). Without this, any window with a
      // handle to this tab could post a forged {type:"tnd-auth", sessionId} and fixate the session
      // token, so campaign data would sync to the attacker's account.
      if (_authOrigin && e.origin !== _authOrigin) return;
      if (!e.data || e.data.type !== "tnd-auth") return;
      var ticket = e.data.ticket;
      if (ticket) {
        // Claim the ticket from server
        fetch(serverUrl + "/auth/ticket/" + ticket)
          .then(function(r) { return r.ok ? r.json() : null; })
          .then(function(d) { if (d && d.sessionId) onAuth(d.sessionId, d.username, d.avatarUrl); })
          .catch(function() {});
      } else if (e.data.sessionId) {
        onAuth(e.data.sessionId, e.data.username, e.data.avatarUrl);
      }
    }
    window.addEventListener("message", onMsg);

    // Poll every second as fallback (for file:// where postMessage is blocked)
    _pollInterval = setInterval(function() {
      if (!_popup || _popup.closed) {
        // Popup closed — if we have a ticket try to claim it, else give up
        clearInterval(_pollInterval); _pollInterval = null;
        window.removeEventListener("message", onMsg);
        clearTimeout(_authGiveUpTimer); // #70: popup-closed is a completion path too, ticket claim below is fire-and-forget
        _popup = null;
        if (_ticket) {
          fetch(serverUrl + "/auth/ticket/" + _ticket)
            .then(function(r) { return r.ok ? r.json() : null; })
            .then(function(d) { if (d && d.sessionId) onAuth(d.sessionId, d.username, d.avatarUrl); else if (_popupCb) { _popupCb("Login cancelled"); _popupCb = null; } })
            .catch(function() { if (_popupCb) { _popupCb("Login failed"); _popupCb = null; } });
        } else if (_popupCb) { _popupCb("Login cancelled"); _popupCb = null; }/* closed with no ticket — was a silent no-op (audit E75) */
      }
    }, 500);

    // Intercept the popup URL to extract ticket when it lands on /auth/done
    var _ticketPoll = setInterval(function() {
      try {
        if (_popup && !_popup.closed) {
          var href = _popup.location.href;
          if (href && href.indexOf("/auth/done") >= 0) {
            var m = href.match(/ticket=([^&]+)/);
            if (m) { _ticket = m[1]; clearInterval(_ticketPoll); }
          }
        } else { clearInterval(_ticketPoll); }
      } catch(e) { /* cross-origin — can't read yet */ }
    }, 200);
  }

  // ── Log out from server ─────────────────────────────────────────────────

  function logoutFromServer(cb) {
    var url = _serverUrl, tok = _token;
    setServer(null, null);   // clear local state immediately
    // v1.462 (Fable review entry 7, brief B): the prefs rev markers are ACCOUNT-scoped state on a
    // device key. Left behind, a later login as a different account can read its cloud rev as
    // "already seen" (marker collision -> plan says none) and this device's old bench then pushes
    // into the new account's row on the next edit. Clear the markers, keep the bench itself —
    // local stars are device data; the next boot pull re-adopts whatever the account holds.
    store.del(SPEAKER_STARS_REV_KEY);
    store.del("tnd_speaker_gender_overrides_rev_v1");
    if (!url) { if (cb) cb(); return; }
    // Send the token so the server can actually invalidate the session — without the
    // Authorization header logout was client-side amnesia only (audit #25). Timed + status-checked
    // (audit E78): a failed server-side invalidation is reported to the caller instead of a clean
    // logout, so the user knows the token may still be live until it expires on its own.
    _tFetch(url + "/auth/logout", { method: "POST", headers: tok ? { "Authorization": "Bearer " + tok } : {} }, SYNC_TIMEOUT_MS)
      .then(function(r) { if (cb) cb(r && r.ok ? null : "Server session may still be active — it will expire on its own."); })
      .catch(function() { if (cb) cb("Couldn't reach the server to end the session — it will expire on its own."); });
  }

  // ── Write-through sync (fire-and-forget) ────────────────────────────────

  // Timed fetch (TODO #24): the 2026-07-03 dead-host incident produced requests that never
  // resolved — the first one left _syncing=true forever, silently killing every later sync
  // for the whole session (including the page-hide flush). Abort after SYNC_TIMEOUT_MS so
  // the catch path ALWAYS runs and _syncing always resets.
  var SYNC_TIMEOUT_MS = 20000;

  // v1.441: persisted one-toast-per-campaign gate for the 2MB payload sentinel. Returns true
  // exactly once per campaign id (recorded as |id| segments). Uses the engine's `store` wrapper,
  // NOT raw localStorage, on purpose: store falls back to its in-memory map under quota/private
  // mode, so even when persistence fails the latch holds for the session — a device with full
  // storage gets at most one toast per page load, never one per sync. (Raw localStorage +
  // fail-open was the first draft; the harness's quota-simulating stub exposed it re-firing.)
  var SYNC_SIZE_WARN_K = "tnd_sync_size_warned_v1";
  function syncSizeWarnOnce(campId) {
    var id = campId || "default";
    try {
      var seen = (typeof store !== "undefined" && store.get(SYNC_SIZE_WARN_K)) || "";
      if (seen.indexOf("|" + id + "|") >= 0) return false;
      if (typeof store !== "undefined") store.set(SYNC_SIZE_WARN_K, seen + "|" + id + "|");
      return true;
    } catch (e) { return true; }
  }
  // Audit D13: the |id| segments accumulated FOREVER — a deleted campaign kept its segment on the
  // device for life, the one accumulator class capped everywhere else in the app. deleteCampaign /
  // "Remove local" prune through here (state.js forgetCampaignSyncMarkers); the key disappears once
  // the last segment goes, so a device that never crossed the 2MB line still stores nothing.
  function clearSyncSizeWarn(campId) {
    var id = campId || "default";
    try {
      if (typeof store === "undefined") return;
      var seen = store.get(SYNC_SIZE_WARN_K) || "";
      if (seen.indexOf("|" + id + "|") < 0) return;
      var next = seen.split("|" + id + "|").join("");
      if (next) store.set(SYNC_SIZE_WARN_K, next); else store.del(SYNC_SIZE_WARN_K);
    } catch (e) { console.warn("[storage] could not prune the payload-size warning latch for " + id + " (" + (e && e.message) + ") — it stays on this device"); }
  }

  function _tFetch(url, opts, ms) {
    var ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
    if (ctrl) opts.signal = ctrl.signal;
    var tid = ctrl ? setTimeout(function() { ctrl.abort(); }, ms || SYNC_TIMEOUT_MS) : null;
    return fetch(url, opts).then(
      function(r) { if (tid) clearTimeout(tid); return r; },
      function(e) { if (tid) clearTimeout(tid); throw e; }
    );
  }

  // Sync health (TODO #24): every failure used to be a console.warn — invisible on mobile,
  // while the File menu kept showing "Connected". Track the last server-ACKed turn and
  // consecutive failures; ui.js renders the red membar badge from syncStatus().
  var _lastAckTurn = -1;  // highest worldState.turn the server provably holds; -1 = unknown
  var _failCount   = 0;   // consecutive sync failures
  var _last401At   = 0;   // #7② (#23① sweep): 401 toast repeats every RE401_TOAST_MS while the outage persists — the one-shot latch was missed twice in the field
  var _lastFailStatus = 0; // HTTP status of the most recent sync failure; 401 here makes the badge a tap-to-reconnect
  var RE401_TOAST_MS = 300000;
  var _last413At   = 0;   // #313: a server quota refusal (413) repeats its own explanation on the same cadence — it never self-heals, so the generic "uploads when the server is back" line would be a lie
  // #313: turn the server's quota-refusal body into one sentence the player can act on. Pure.
  function quotaRefusalText(d) {
    d = d || {};
    var mb = function(n){ return (Number(n || 0) / 1048576).toFixed(1) + " MB"; };
    if (d.error === "campaign limit reached") return "campaign limit reached (" + d.campaigns + " of " + d.campaignQuota + ") — delete an old campaign to save a new one";
    if (d.error === "storage quota exceeded") return "storage quota exceeded (" + mb(d.usedBytes) + " of " + mb(d.quotaBytes) + " used, this save is " + mb(d.incomingBytes) + ") — delete old campaigns, characters or blueprints to free space";
    return "the server refused the save as too large (" + (d.error || "413") + ")";
  }
  var _conflict    = null; // CAS 409 (Known issue #5): {serverTurn} — another device is ahead; auto-sync pauses until reload/switch

  // Reset the per-campaign sync bookkeeping on a campaign switch (audit E32). These are module
  // globals: after switching FROM a higher-turn campaign, _lastAckTurn stayed high so
  // syncStatus().unsynced pinned at 0 (killing the #24 foreground self-heal), and switching the
  // other way showed a false "N turns unsynced" badge. Called from loadState (init + every switch).
  function resetSyncState() {
    _lastAckTurn = -1; _failCount = 0; _last401At = 0; _last413At = 0; _lastFailStatus = 0; _portraitSyncedOnce = false; _conflict = null;
    _updateSyncUI();
  }
  // CAS conflict (Known issue #5): the server refused this write because another device's state
  // is ahead. LOUD + sticky: auto-sync pauses (a retry loop would just hammer 409s and tempt a
  // clobber) until reload/campaign-load re-reconciles — load() adopts the newer server state,
  // resetSyncState clears the flag, sync resumes. Local progress stays safe on this device.
  function _onConflict(serverTurn) {
    var localTurn = (typeof worldState !== "undefined" && worldState && worldState.turn) || 0;
    _conflict = { serverTurn: serverTurn };
    console.warn("[storage] sync CONFLICT (409): server holds turn " + serverTurn + ", this device last saw " + _lastAckTurn + " (local turn " + localTurn + "). Sync paused.");
    if (typeof showToast === "function") showToast("&#9729; Another device is ahead (turn " + (serverTurn != null ? serverTurn : "?") + "). Sync paused &mdash; reload to adopt it (or File &#9656; Campaigns &#9656; Load), or export this save first.");
    _updateSyncUI();
  }

  function _syncOk(turnAt) {
    _failCount = 0; _last401At = 0; _lastFailStatus = 0;
    if (turnAt > _lastAckTurn) _lastAckTurn = turnAt;
    _updateSyncUI();
  }
  // CAS 409 decision (2026-07-13, the Halvard turn-0 incident): pure + exposed for engine tests.
  // The 409 body carries the server's turn FOR THIS CAMPAIGN's row (per-campaign CAS, so no
  // identity ambiguity). serverTurn <= local means this device is current or ahead — the exact
  // case the reload-reconcile path already resolves as local-wins (storage-adapter load(), the
  // Known-issue-#5 re-arm) — so heal in place: ack the server turn and retry ONCE instead of
  // hard-pausing on a conflict with our own (or an older) write. serverTurn AHEAD of local, an
  // unverifiable body, or a second 409 in the same chain (loop bound) still pause exactly as
  // before — the guard's real target (another device genuinely ahead) is untouched.
  function resolveCas409(serverTurn, localTurn, alreadyHealed) {
    if (alreadyHealed) return "pause";
    if (typeof serverTurn !== "number" || typeof localTurn !== "number") return "pause";
    return serverTurn <= localTurn ? "heal" : "pause";
  }
  // B7 (cross-campaign ack contamination): the reconcile identity decision — pure, exposed for
  // engine tests. GET /api/state returns the user's MOST-RECENTLY-UPDATED campaign, not
  // necessarily the active one, so the ack seed and the adopt in load() MUST prove the blob is
  // THIS campaign before using it. The old guard only rejected when BOTH ids were readable and
  // different: a transiently unreadable local active-id (B7 in the field: a quota-stressed
  // iPhone, minutes after a test campaign became the account's most-recent) let a FOREIGN
  // campaign's turn seed _lastAckTurn — the badge showed local-turn-minus-the-OTHER-campaign's-
  // turn (815−52=763) — and, had the foreign turn been HIGHER, the adopt would have replaced the
  // live campaign wholesale. Identity now draws on BOTH local sources (the active-id key and the
  // live worldState.campId), and a POSITIVE match is required; the only permitted no-match
  // reconcile is a truly fresh device (no local identity AND no readable local save) adopting
  // its first campaign.
  function reconcileIdentityOk(localActive, wsCampId, serverCamp, localOk) {
    var localId = localActive || wsCampId || null;
    if (!localId && !localOk) return true; // fresh device — first-load adopt is the intended path
    return !!serverCamp && serverCamp === localId;
  }
  function _onSyncFail(msg, status) {
    _failCount++;
    _lastFailStatus = status || 0;
    console.warn("[storage] sync failed (" + _failCount + " consecutive): " + msg);
    if (typeof showToast === "function") {
      if (status === 401 && Date.now() - _last401At > RE401_TOAST_MS) {
        _last401At = Date.now();
        var _sb = typeof document !== "undefined" ? document.getElementById("sync-badge") : null;
        var _sbVis = !!(_sb && _sb.offsetParent !== null);
        showToast(_sbVis ? "&#9729; Session expired &mdash; tap the &#9729; badge (or File &#9656; Settings &#9656; Connect server) to reconnect" : "&#9729; Session expired &mdash; open File &#9656; Settings &#9656; Connect server to reconnect");
      } else if (status === 413 && Date.now() - _last413At > RE401_TOAST_MS) {
        _last413At = Date.now();
        showToast("&#9729; Save refused by the server &mdash; " + msg + ". Progress is safe on this device.");
      } else if (_failCount === 3 && status !== 413) {
        showToast("&#9729; Sync failing &mdash; progress is saved on this device and uploads automatically when the server is back");
      }
    }
    _updateSyncUI();
  }
  function _updateSyncUI() {
    if (typeof updateSyncBadge === "function") { try { updateSyncBadge(); } catch(e) { /* audit E15: a UI repaint, not data — the badge is re-rendered on every later sync event. */ } }
  }
  // #424: a CONFIRMED rewind adopted an OLDER server copy on purpose. Every other ack path only ever RAISES
  // _lastAckTurn (a 200 for our own payload, the reconcile's seed); after a rewind the base must be LOWERED to
  // the turn the server provably holds, or the next POST rides the stale higher base, the CAS guard answers
  // 409 for a copy this device just chose, and the badge counts the discarded turns as "unsynced". A standing
  // 409 pause from before the rewind is moot for the same reason.
  function adoptServerTurn(turn) {
    if (typeof turn !== "number") return;
    _lastAckTurn = turn;
    _conflict = null;
    _updateSyncUI();
  }
  function syncStatus() {
    var t = (typeof worldState !== "undefined" && worldState) ? (worldState.turn || 0) : 0;
    return {
      serverMode:  !!_serverUrl,
      failing:     _failCount > 0,
      failCount:   _failCount,
      lastAckTurn: _lastAckTurn,
      conflict:    _conflict,
      authExpired: _lastFailStatus === 401, // #7② — the badge renders this as tap-to-reconnect
      unsynced:    (_serverUrl && _lastAckTurn >= 0) ? Math.max(0, t - _lastAckTurn) : 0
    };
  }

  // #7③ (#23① sweep) — read-only server-turn probe for the manual campaign push: lets the
  // rescue tool warn before overwriting a NEWER server copy. cb(turn|null): null means UNKNOWN
  // (offline, no server row, or the list carries no turn field) — callers must treat null as
  // "cannot judge" and proceed as before, never as turn 0.
  function getServerCampaignTurn(id, cb) {
    cb = cb || function(){};
    if (!_serverUrl || !_token) { cb(null); return; }
    _tFetch(_serverUrl + "/api/campaigns", {
      headers: { "Authorization": "Bearer " + _token }
    }, SYNC_TIMEOUT_MS).then(function(r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function(list) {
      if (!Array.isArray(list)) { cb(null); return; }
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) { cb(typeof list[i].turn === "number" ? list[i].turn : null); return; }
      }
      cb(null);
    }).catch(function(e) {
      console.warn("[storage] server-turn probe failed:", e && e.message);
      cb(null);
    });
  }

  // #377 (v1.889): the AUTHORITATIVE turn probe — a turn-only read of the STATE row (Astra's server
  // endpoint GET /api/campaigns/:id/turn → {campaignId, turn}, no-store), distinct from getServerCampaignTurn
  // whose value comes from the /api/campaigns LIST and is list metadata that can lag the state row. The v1.885
  // boot-push 409 still fired in the field because the list turn did not match the CAS guard's /api/state turn;
  // this reads the same turn the guard compares. Returns null on 404 (endpoint not yet deployed) so the boot
  // push degrades to EXACTLY the pre-probe behaviour — no regression before the server PR ships the route.
  function getServerStateTurn(id, cb) {
    cb = cb || function(){};
    if (!id || !_serverUrl || !_token) { cb(null); return; }
    _apiJson("/api/campaigns/" + encodeURIComponent(id) + "/turn", "GET", null, function(err, data){
      cb((!err && data && typeof data.turn === "number") ? data.turn : null);
    });
  }

  function markPortraitDirty() {
    _portraitDirty = true;
    // #3: bump a version counter so a portrait change propagates cross-device even without a turn advance.
    if (typeof worldState !== "undefined" && worldState) worldState.portraitVer = (worldState.portraitVer || 0) + 1;
  }

  function syncPortrait(campId) {
    if (!_serverUrl || !_token || !campId) return;
    if (typeof worldState === "undefined" || !worldState) return;
    var portrait = worldState.character ? worldState.character.portrait : null;
    // Collect all NPC portraits — via npcPortrait() (v1.170): after the #3 dedupe, companion
    // portraits live on charSheet only; collecting bare n.portrait dropped them from this store,
    // which is the ONLY transport when the other device already has the current turn number.
    var npcPortraits = {};
    (worldState.npcs || []).forEach(function(n) {
      var p = (typeof npcPortrait === "function") ? npcPortrait(n) : n.portrait;
      if (p) npcPortraits[n.name] = p;
    });
    if (!portrait && !Object.keys(npcPortraits).length) return;
    _portraitDirty = false;
    _tFetch(_serverUrl + "/api/campaigns/" + encodeURIComponent(campId) + "/portrait", {
      method:  "PUT",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + _token },
      body:    JSON.stringify({ portrait: portrait, npcPortraits: npcPortraits })
    }, SYNC_TIMEOUT_MS).then(function(r) {
      /* audit 2026-11-19, S9: only a thrown fetch counted as a failure, so a 401, a 413 or a 500 read as success — the flag
         stayed clear, nothing was logged, and a sheet-less NPC's portrait (this store is its only transport) never reached
         the other device. A refused upload is a failed one: marked to go again with the next state sync. */
      if (r && r.ok) return;
      var _ps = r ? r.status : 0;
      /* independent review 2026-11-19: a refusal that can never succeed (a 413, a 400) must not re-send every portrait with
         every save. A server fault or a rate limit is tried again; anything else is said once and waits for the portraits
         to change (a new portrait marks them dirty again). */
      if (!_ps || _ps >= 500 || _ps === 408 || _ps === 429) { _portraitDirty = true; console.warn("[storage] portrait sync refused for " + campId + ": HTTP " + (_ps || "?") + " — it is tried again with the next save"); return; }
      console.warn("[storage] portrait sync refused for " + campId + ": HTTP " + _ps + " — not retried until a portrait changes");
      if (!_portraitRefusalSaid && typeof showToast === "function") { _portraitRefusalSaid = true; showToast("&#9729; The server refused this campaign's portraits (HTTP " + _ps + ") &mdash; they stay on this device until a portrait changes."); }
    }).catch(function(e) {
      _portraitDirty = true;
      console.warn("[storage] portrait sync failed:", e.message);
    });
  }

  // Debounced write-through (audit #16). saveAll() fires 2-3x per turn (applyMuts + sendAction +
  // UI ops), and each used to POST the full state immediately — including the ENTIRE story DOM.
  // syncToServer() now just schedules; the trailing timer coalesces a turn's bursts into ONE POST
  // built from the LATEST state at fire time. syncNow() flushes immediately (beforeunload /
  // page-hide), closing the debounce window on exit.
  var _syncTimer = null;
  var SYNC_DEBOUNCE_MS = 1500;

  function syncToServer() {
    if (!_serverUrl || typeof worldState === "undefined" || !worldState) return;
    if (_syncTimer) clearTimeout(_syncTimer);
    _syncTimer = setTimeout(function() { _syncTimer = null; _deletedElsewhereLook(function () { _syncNow(); }); }, SYNC_DEBOUNCE_MS);   /* S12 live: an ordinary save reads the deletion records first; the direct flushes (syncNow) never wait */
  }

  // beacon=true is the page-unload / page-hide flush (audit E34): a plain fetch is abandoned by the
  // browser on unload AND the _syncing-in-flight guard would drop it, so the final turn could vanish
  // despite the documented guarantee. keepalive survives unload and — unlike navigator.sendBeacon —
  // can carry the Authorization header the server requires.
  function syncNow(beacon) {
    if (_syncTimer) { clearTimeout(_syncTimer); _syncTimer = null; }
    _syncNow(beacon);
  }

  // Keep the CURRENT PC's portrait INLINE in the state blob — it must stay atomic with the
  // state turn. Splitting it into the separate /portrait request let it desync: after a
  // character swap the blob said "PC=X" while the separate store still held the old PC's image,
  // so a second device loaded the wrong portrait. (Companion charSheet portraits already ride in
  // the blob unstripped — the PC being the one thing split off was the bug.) Only NPC avatar
  // portraits (n.portrait) are stripped to the separate store, since campaigns can have many.
  // ONE map for both POST /api/state paths (audit B9) — _syncNow and pushCampaignState; the
  // ui.js copy used to drift (the v1.240/E27 re-apply incidents).
  function _stripNpcPortraits(ws) {
    return ownAssign({}, ws, {
      npcs: (ws.npcs||[]).map(function(n){
        return n.portrait ? ownAssign({}, n, {portrait:null}) : n;
      })
    });
  }

  // `done` (optional, non-beacon only) fires ONCE when this push has settled — cb(null) on a
  // confirmed 2xx, cb(reason) otherwise. JP0-11's boot push is its only caller: it must know
  // whether the marked turns actually reached the server before the reconcile may adopt.
  // rehomedRetry (#423) bounds the foreign_campaign re-home to ONE retry per chain, the way healedRetry
  // bounds the 409 self-heal.
  function _syncNow(beacon, healedRetry, done, rehomedRetry) {
    var _doneCb = (typeof done === "function") ? done : null;
    function _fin(err) { var f = _doneCb; _doneCb = null; if (f) f(err || null); }
    if (!_serverUrl || typeof worldState === "undefined" || !worldState) { _fin("not connected"); return; }
    if (_conflict) { _fin("sync paused — another device is ahead"); return; } // CAS 409 landed — never POST over a newer device; reload/switch clears via resetSyncState
    if (_syncing && !beacon) { _pendingSync = true; _fin("a sync was already in flight"); return; }
    var campId = (typeof getActiveCampId === "function") ? getActiveCampId() : null;
    /* Audit 2026-11-19, S1 — THE ANSWER BELONGS TO THE CAMPAIGN THAT WAS POSTED. Every sync bookkeeping value below
       (_lastAckTurn, _conflict, the failure count, the portrait flags) is module state for the campaign NOW open, and
       switchToCampaign fires the old campaign's POST and then resets that state for the new one. The old campaign's answer
       used to be applied to the new campaign: its 200 raised the new campaign's CAS base to the OLD campaign's turn (the
       server refuses only when its stored turn is above the base, so an older copy then replaced newer play from another
       device with no 409), its 409 paused the new campaign, its 403 foreign_campaign RE-HOMED the new campaign, and its
       portrait upload would have carried the new campaign's portraits under the old id. An answer for a campaign this
       device has left changes nothing but that campaign's own unsynced marker, and is logged. The reconcile has had the
       same check since #481 F9. */
    function _left() { var _now = (typeof getActiveCampId === "function") ? getActiveCampId() : null; return !!campId && !!_now && _now !== campId; }
    function _leftSay(what) { console.info("[storage] the answer for " + campId + " (" + what + ") arrived after this device switched to " + getActiveCampId() + " — it changes nothing for the campaign now open"); }
    var _de = _delElsewhere();   /* #481 F9: never re-upload a campaign another device deleted until the player answers */
    /* #599 (a): the publication lock — the cloud copy of this campaign was written by a newer build than this one (the
       reconcile or a manual pull refused it). This device's older state must never land on top of it; the lock is a stored
       key (state.js versionLockFor), so it outlives a reload of the same stale build, and a reconcile that reads a
       compatible cloud world clears it. The beacon flush is refused too — it is the same POST. */
    var _vl = (typeof versionLockFor === "function" && campId) ? versionLockFor(campId) : null;
    if (_vl) { console.warn("[version] sync paused — the cloud copy of " + campId + " was written by a newer app version (" + _vl.why + "); reload to update"); _fin("sync paused — the cloud copy was written by a newer app version; reload to update"); return; }
    if (_de && campId && _de.id === campId) { console.info("[storage] sync paused — " + campId + " was deleted on another device; answer the question to keep or remove it"); _fin("sync paused — deleted on another device"); return; }
    if (!beacon) { _syncing = true; _pendingSync = false; }
    var turnAt   = worldState.turn || 0; // the turn this payload carries — ACKed on 2xx
    inventoryStampWorld(worldState);/* #599 (c2), review 3: a world holding a row goes over the wire as SAVE_VER */
    var wsStripped = _stripNpcPortraits(worldState); // PC portrait stays inline — see _stripNpcPortraits
    // narrativeHtml intentionally empty (audit #18): the story pane is rebuilt from
    // worldState.transcript on load — the DOM copy was the largest payload item and fully
    // derivable. Field kept (as "") so the server never sees an undefined key.
    var payload = JSON.stringify({
      // #92: the transcript ships COMPRESSED ({__lz} — the same form the localStorage boundary
      // stores, so every reader of either is the same tolerant inflater). The 2MB sentinel fired
      // for real at t1130; the transcript was the payload. _stripNpcPortraits keeps the
      // transcript array by reference, so the compression memo is SHARED with saveCore — one
      // LZ pass per turn serves both boundaries. Degrade (no LZ) = today's plain payload.
      worldState:    wireWorldStateSnapshot(wsStripped),/* #272 D3: THE wire-form seam (both POST paths); at the shipped flag this IS compressWorldStateSnapshot */
      sessionLog:    sessionLog,
      memory:        memory,
      campaignId:    campId,
      narrativeHtml: "",
      // CAS turn guard (Known issue #5): the server turn this device last saw. The server 409s
      // if its stored turn is AHEAD (another device wrote since) instead of letting this blob
      // clobber it. -1 = never seen server state — also correctly refused against existing data.
      baseTurn:      _lastAckTurn
    });
    // #67/#272 D3 sync payload telemetry: REAL UTF-8 bytes via _payloadBytes (TextEncoder — the
    // JP0-11 measurer). The old .length char count under-reported the {__lz} portion ~3x, so the
    // 2MB sentinel fired at ~5.9MB actual wire bytes (f69). Mutate worldState.usage only — never
    // saveAll/saveCore here, or the save would re-enter syncToServer from inside a sync. The
    // mutation rides along on whatever save happens next.
    if (worldState.usage) {
      var _syncPayloadBytes = _payloadBytes(payload);
      worldState.usage.syncBytes     = (worldState.usage.syncBytes || 0) + _syncPayloadBytes;
      worldState.usage.syncPosts     = (worldState.usage.syncPosts || 0) + 1;
      worldState.usage.lastSyncBytes = _syncPayloadBytes;
      if (_syncPayloadBytes > 2*1024*1024 && !_syncSizeWarned) {
        _syncSizeWarned = true;
        console.info("[storage] sync payload is " + (_syncPayloadBytes/1024/1024).toFixed(1) + " MB (#92 compression is the fix; the toast below fires once per campaign)");/* #377: a size notice is not a warning */
        // v1.441: the toast is a SENTINEL, not a nag. It fired for real 2026-07-24, the dev was
        // told, TODO #92 (payload compression) is filed — and a payload PERMANENTLY over the line
        // re-toasted on every reload because the latch was per page load. Now once per CAMPAIGN,
        // persisted; the console line + usage telemetry still record every session, and a
        // different campaign crossing the line later still gets its one announcement.
        if (syncSizeWarnOnce(worldState.campId) && typeof showToast === "function")
          showToast("&#9888; Cloud sync upload is " + (_syncPayloadBytes/1024/1024).toFixed(1) + " MB &mdash; mature campaign; mention it to the dev");
      }
    }
    if (beacon) {
      // JP0-11: over the keepalive body cap the request is not merely likely to fail — the browser
      // refuses it outright. Attempting it buys nothing and hides the loss, so SKIP it and mark the
      // campaign instead; load() pushes the marked turns at the next launch before any adopt.
      if (flushTooBigForKeepalive(payload)) {
        markFlushDirty(campId, turnAt);
        console.warn("[storage] page-hide flush SKIPPED — payload is " + Math.round(_payloadBytes(payload) / 1024) +
          " KB, over the " + Math.round(FLUSH_KEEPALIVE_MAX / 1024) + " KB keepalive body limit (browsers reject it). Turn " +
          turnAt + " is saved on this device and marked to upload at the next launch.");
        _updateSyncUI();
        return;
      }
      // Keepalive POST — no _syncing bookkeeping, no retry (the page may be going away). But DO
      // ack the response when the page survives (alt-tab usually does): an un-acked beacon that
      // created the campaign's first server row made the NEXT regular POST lose the CAS race
      // against our own write (the Halvard turn-0 false positive, 2026-07-13). Best-effort: if
      // the page really unloads, the .then never runs and we're no worse off than before.
      try {
        fetch(_serverUrl + "/api/state", { method:"POST", headers:{ "Content-Type":"application/json", "Authorization":"Bearer "+_token }, body:payload, keepalive:true })
          .then(function(r){
            if (_left()) { if (r.ok) _flushAcked(turnAt, campId); _leftSay(r.ok ? "page-hide flush saved, turn " + turnAt : "page-hide flush, HTTP " + r.status); return; }   /* S1 */
            if (r.ok) { _syncOk(turnAt); _flushAcked(turnAt, campId); /* JP0-11: an under-cap beacon that DID land clears any standing marker */ }
            else if (r.status === 409) r.json().then(function(d){
              if (_left()) { _leftSay("page-hide flush, HTTP 409"); return; }   /* S1: the body arrives after the headers */
              var st = d && d.serverTurn;
              if (resolveCas409(st, worldState ? (worldState.turn||0) : 0, false) === "heal") { _syncOk(st); console.warn("[storage] beacon 409 self-healed: server turn " + st + " ≤ local — acked, next regular sync proceeds."); }
              else _onConflict(st);
            }).catch(function(){});
          }).catch(function(){});
      } catch(e) { /* audit E15: the page is unloading — a throw here means the browser already tore the context down; there is no channel left to report on (E34). */ }
      return;
    }
    _tFetch(_serverUrl + "/api/state", {
      method:  "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + _token },
      body:    payload
    }, SYNC_TIMEOUT_MS).then(function(r) {
      _syncing = false;
      if (_left()) {   /* S1: the campaign that was posted is no longer the one open — see the note where campId is read */
        if (r.ok) { _flushAcked(turnAt, campId); _leftSay("saved, turn " + turnAt); _fin(null); }
        else { _leftSay("HTTP " + r.status); _fin("the campaign changed while its save was in flight (HTTP " + r.status + ")"); }
        if (_pendingSync) _syncNow();
        return;
      }
      /* S1, independent review 2026-11-19: the bodies below are read ASYNCHRONOUSLY — on a slow link the gap between the
         headers and the body is long enough to switch campaigns in. Each body callback asks _left() again before it acts. */
      function _leftBody(what) { if (!_left()) return false; _leftSay(what); _fin("the campaign changed while its save was in flight (" + what + ")"); return true; }
      if (r.status === 409) {
        r.json().then(function(d){
          if (_leftBody("HTTP 409")) return;
          var st = d && d.serverTurn;
          if (resolveCas409(st, worldState ? (worldState.turn||0) : 0, !!healedRetry) === "heal") {
            // Our own (or an older) write — ack the server's turn and retry ONCE with the proof.
            // The retry OWNS the completion: it, not this attempt, decides whether the turns landed.
            _syncOk(st);
            console.info("[storage] sync 409 self-healed: server turn " + st + " ≤ local turn " + (worldState ? (worldState.turn||0) : 0) + " — acked and retrying once.");
            var _pass = _doneCb; _doneCb = null;
            _syncNow(false, true, _pass);
          } else { _onConflict(st); _fin("another device is ahead (server turn " + st + ")"); }
        }).catch(function(){ if (_leftBody("HTTP 409, body unreadable")) return; _onConflict(null); _fin("conflict — the 409 body was unreadable"); });
      }
      else if (r.status === 403) {
        r.json().catch(function(){ return null; }).then(function(d){
          if (_leftBody("HTTP 403")) return;
          if (d && d.reason === "foreign_campaign" && !rehomedRetry && typeof rehomeCampaign === "function") {
            // #423: this device carries a campaign id ANOTHER ACCOUNT owns — an import that adopted the
            // file's id before the re-mint shipped. The server refused the write (nothing overwritten;
            // it answers 403 + reason, never {ok:true}, so the unsynced marker cannot clear on a
            // zero-row write). Move the campaign to a fresh id — rehomeCampaign carries the slot, the
            // list row, the marker and the #365 stamp — and retry ONCE; the retry owns completion.
            var _nid = rehomeCampaign("cloud save refused: " + campId + " belongs to another account");
            console.warn("[storage] sync refused (403 foreign_campaign): campaign " + campId + " belongs to another account — re-homed to " + _nid + " and retrying once. Nothing was overwritten.");
            if (typeof showToast === "function") showToast("&#9729; Cloud save refused &mdash; that campaign id belongs to another account. This campaign was moved to a new id and saved.");
            var _passR = _doneCb; _doneCb = null;
            _syncNow(false, healedRetry, _passR, true);
          } else {
            var _why = "server returned 403" + (d && d.reason ? " (" + d.reason + ")" : "");
            _onSyncFail(_why, 403); _fin(_why);
          }
        });
      }
      else if (r.status === 413) { r.json().then(function(d){ if (_left()) { _leftSay("HTTP 413"); return; } _onSyncFail(quotaRefusalText(d), 413); }).catch(function(){ if (_left()) { _leftSay("HTTP 413"); return; } _onSyncFail(quotaRefusalText(null), 413); }); _fin("server refused the save — quota"); }
      else if (!r.ok) { _onSyncFail("server returned " + r.status, r.status); _fin("server returned " + r.status); }
      else {
        _syncOk(turnAt);
        _flushAcked(turnAt, campId);   // JP0-11: the ONLY thing that clears an unsynced-flush marker
        if (_portraitDirty || !_portraitSyncedOnce) {
          _portraitSyncedOnce = true;
          syncPortrait(campId);
        }
        _fin(null);
      }
      if (_pendingSync) _syncNow();
    }).catch(function(e) {
      _syncing = false;
      var _msg = e && e.name === "AbortError" ? "timed out after " + (SYNC_TIMEOUT_MS / 1000) + "s" : ((e && e.message) || "network error");
      if (_left()) _leftSay(_msg);   /* S1: another campaign's failed save is not this campaign's sync failure */
      else _onSyncFail(_msg, 0);
      _fin(_msg);
      if (_pendingSync) _syncNow();
    });
  }

  // ── Campaign list sync ──────────────────────────────────────────────────────

  // UA20 (v1.283): pure merge, extracted for engine tests. Server wins on id conflicts;
  // entries the server has NEVER tracked (no onServer flag — offline/unsynced campaigns)
  // are kept; entries the server ONCE listed (onServer:true) but no longer does were
  // deleted on another device — PRUNE the list row (loudly), else deletions resurrect
  // forever. Only the picker row goes: local snapshots/state keys are never touched here.
  function mergeCampaignLists(local, serverList) {
    var merged = local.slice(), i, j, found;
    for (i = 0; i < serverList.length; i++) {
      serverList[i].onServer = true;
      found = false;
      for (j = 0; j < merged.length; j++) {
        if (merged[j].id === serverList[i].id) { var _fs = merged[j].folderSlug; merged[j] = ownAssign({}, merged[j], serverList[i], {onServer:true}); if (_fs) merged[j].folderSlug = _fs; else delete merged[j].folderSlug; found = true; break; }/* #481 F1: the folder slug is this device's disk */
      }
      if (!found) { var _nr = ownAssign({}, serverList[i]); delete _nr.folderSlug; merged.push(_nr); }
    }
    var kept = [], pruned = [];
    for (j = 0; j < merged.length; j++) {
      var m = merged[j], onSrv = false;
      for (i = 0; i < serverList.length; i++) { if (serverList[i].id === m.id) { onSrv = true; break; } }
      if (m.onServer && !onSrv) pruned.push(m.id); else kept.push(m);
    }
    if (pruned.length) console.warn("[storage] campaign list: pruned " + pruned.length + " entr" + (pruned.length === 1 ? "y" : "ies") + " deleted on another device (UA20): " + pruned.join(", "));
    return kept;
  }

  function syncCampaignList(cb) {
    if (!_serverUrl || !_token) { if (cb) cb(null); return; }
    var _fired = false;
    function done(result) { if (!_fired) { _fired = true; if (cb) cb(result); } }
    // _tFetch (20s) replaces the old 60s fallback timer — a dead host held the campaign
    // picker on "Waking server up, hang tight…" for a full minute before giving up (#24).
    _tFetch(_serverUrl + "/api/campaigns", {
      headers: { "Authorization": "Bearer " + _token }
    }, SYNC_TIMEOUT_MS).then(function(r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function(serverList) {
      if (!Array.isArray(serverList)) { done(null); return; }
      // Audit D8: the campaign list is read and written through state.js's OWN accessors, never raw
      // localStorage with a second copy of the key literal. The hand-rolled pair lost three things:
      // getCampMeta's E72 corrupt-list backup (a corrupt list parsed to [] here, and the server-only
      // merge then UNLISTED every local campaign), the `store` in-memory fallback that keeps the list
      // alive on a quota-full device, and the _mKeys shadow that stops a stale disk copy being served.
      var local = (typeof getCampMeta === "function") ? getCampMeta() : [];
      var merged = mergeCampaignLists(local, serverList);
      /* #481 F9: the list no longer names the campaign ON SCREEN that it once did — the reconcile's 404 by another road (the
         picker's list sync can run first and prune the only record that the server held it). Same question, same pause. */
      var _act = (typeof getActiveCampId === "function") ? getActiveCampId() : null, _was = null, _k;
      for (_k = 0; _act && _k < local.length; _k++) if (local[_k] && local[_k].id === _act && local[_k].onServer) _was = local[_k];
      if (_was && !merged.some(function (m) { return m && m.id === _act; }) && !_delElsewhereFor(_act)) {
        _delElsewhereSet({ id: _act, name: _was.name || _act, at: Date.now() });
        console.warn("[storage] campaign list: " + _act + " (on screen) is no longer on the server (deleted on another device?) — its uploads are paused until you answer");
        askDeletedElsewhere(true);
      }
      try { if (typeof setCampMeta === "function") setCampMeta(merged); }
      catch (e) { console.error("[storage] the merged campaign list could not be persisted (storage full?) — the picker shows it this session only:", e); }
      done(merged);
      /* audit 2026-11-19, S12: after the list — the copies this device still holds of campaigns the server RECORDS as deleted.
         Never part of the list sync's own answer: a failure here costs nothing but the space. */
      listDeletedCampaigns(function (e, recs) {
        if (e) { console.warn("[storage] the deletion records could not be read (" + e + ") — no local copy is removed without them"); return; }
        if (!recs) return;   /* a server older than 1.16.0 keeps none, or the answer was not a list: nothing is removed */
        var res = applyDeletedElsewhere(recs, local, serverList);
        if (res.removed.length && typeof onCampaignCopiesRemoved === "function") onCampaignCopiesRemoved(res.removed);
      });
    }).catch(function(e) {
      console.warn("[storage] campaign list sync failed:", (e && e.name === "AbortError") ? "timed out" : e.message);
      done(null);
    });
  }

  // ── audit 2026-11-19, S12 (owner ruling): a campaign deleted on another device ────────────────────────────────────────
  // mergeCampaignLists prunes the picker row of a campaign the server no longer lists and leaves its local copy where it is —
  // on purpose (UA20): "absent from the list" is also what this device sees after a server data loss or a restore from an
  // older backup, and removing copies on that signal would delete every survivor. Since server 1.16.0 a deletion leaves a
  // RECORD (GET /api/campaign-deletions → [{id, name, turn, deletedAt}]), and only a record can remove a copy.
  //
  // THE RULE (rewritten after the independent review of the first build, which removed copies with unsent turns unasked —
  // its one signal, the JP0-11 page-hide marker, is written in a single narrow case). A record removes a copy UNASKED only
  // when the cloud PROVABLY held everything in it:
  //   • the list row this device had for it is the server's (onServer) and carries a save time no later than the record's
  //     (a row saved after the deletion means the campaign was played or put back since — or the record is a restored one);
  //   • the record carries the turn the cloud held, and the copy's own turn is readable and not past it;
  //   • nothing marks the copy unsent: no JP0-11 marker, and no "left unacknowledged" mark (slotUnsentNote, below).
  // Anything less is ASKED (onCampaignCopyDeletedElsewhere, Keep first, one question a sync, never in Car Mode).
  // NEVER touched, whatever the record says: the campaign on screen (the F9 question owns it), one whose own F9 question is
  // still open, one the server lists again, one this device lists as its own (no onServer, read as the list stands when the
  // records ARRIVE: the player may have kept or imported it since the sync began), and an id with no copy here.
  // PURE: [{id, name, row, action:"remove"|"ask", why}].
  function planDeletedElsewhere(records, localRows, serverList, activeId, nowRows, hasSlot, localTurn, dirtyTurn, unsentTurn, pendingId) {
    var out = [], seen = Object.create(null), i, r, row, now, lt, why;
    function find(list, id) { var j; for (j = 0; j < (list || []).length; j++) if (list[j] && list[j].id === id) return list[j]; return null; }
    if (!Array.isArray(records)) return out;
    for (i = 0; i < records.length; i++) {
      r = records[i];
      if (!r || typeof r.id !== "string" || !r.id || seen[r.id]) continue;
      seen[r.id] = true;
      if (r.id === activeId || r.id === pendingId) continue;
      if (find(serverList, r.id)) continue;
      now = find(nowRows, r.id); if (now && !now.onServer) continue;   /* a row that was this device's own when the sync began still is: the merge keeps it */
      row = find(localRows, r.id);
      if (!hasSlot(r.id)) continue;
      lt = localTurn(r.id);
      why = !row ? "this device has no list row for it"
        : dirtyTurn(r.id) != null ? "turns were unsent when the page was last hidden"
        : unsentTurn(r.id) != null ? "it was left before the cloud acknowledged its last turn"
        : typeof r.turn !== "number" ? "the record does not say what turn the cloud held"
        : !(typeof lt === "number" && lt >= 0) ? "the copy's own turn cannot be read"
        : lt > r.turn ? "the copy is at turn " + lt + ", past the cloud's " + r.turn
        : !(typeof r.deletedAt === "number" && typeof row.savedAt === "number") ? "the record and the copy have no times to compare"
        : row.savedAt > r.deletedAt ? "the copy was saved after the deletion was recorded"
        : null;
      out.push({ id: r.id, name: (row && (row.campName || row.name)) || (typeof r.name === "string" && r.name) || r.id, row: row, action: why ? "ask" : "remove", why: why });
    }
    return out;
  }
  // cb(err) on a failure; cb(null, null) when the server keeps no records (404: older than 1.16.0, or switched off).
  // NOT /api/campaigns/deleted: builds v1.1472–v1.1473 ask there and act on the first rule; the server answers them 404.
  function listDeletedCampaigns(cb) {
    _apiJson("/api/campaign-deletions", "GET", null, function (err, data) {
      if (err) { if (/\b404\b/.test(String(err))) cb(null, null); else cb(err); return; }
      cb(null, data || null);   /* what is not a list plans nothing (planDeletedElsewhere) */
    });
  }
  // Acts on the plan with everything read NOW (the answer may land after a switch, a keep or an import). → {removed, asked}
  function applyDeletedElsewhere(records, localRows, serverList) {
    var act = ((typeof getActiveCampId === "function") ? getActiveCampId() : null) || ((typeof worldState !== "undefined" && worldState && worldState.campId) ? worldState.campId : null);
    var pend = _delElsewhere(), removed = [], asked = 0, i, p;
    var plan = planDeletedElsewhere(records, localRows, serverList, act, (typeof getCampMeta === "function") ? getCampMeta() : [],
      function (id) { return !!store.get(campSlotKey(id, "ws")); },
      function (id) { return (typeof campLocalTurn === "function") ? campLocalTurn(id) : null; },
      flushDirtyTurn, slotUnsentTurn, pend ? pend.id : null);
    for (i = 0; i < plan.length; i++) {
      p = plan[i];
      if (p.action === "ask") {
        if (typeof carMode !== "undefined" && carMode) continue;   /* the question would open under the car screen; the next sync asks */
        if (typeof onCampaignCopyDeletedElsewhere !== "function") { console.warn("[storage] " + p.id + " was deleted on another device, and " + p.why + " — nobody to ask, so the copy stays on this device"); continue; }
        if (!asked) { asked = 1; console.info("[storage] " + p.id + " was deleted on another device; asking before removing the copy: " + p.why); onCampaignCopyDeletedElsewhere(p.id, p.name, p.row); }
        continue;
      }
      deleteCampaign(p.id);
      removed.push(p.name);
      console.warn("[storage] " + p.id + " (" + p.name + ") was deleted on another device — the server holds the record and the cloud held this copy in full, so it was removed from this device (audit S12)");
      if (typeof showToast === "function") showToast("\u2601 " + p.name + " was deleted on another device \u2014 its copy was removed from this device.", 8000);   /* during play this is a Console line with the green dot (the #772 ruling: only inventory changes pop); in the picker, under a modal and in Car Mode it pops */
    }
    return { removed: removed, asked: asked };
  }
  // "Left unacknowledged": the mark the review asked for. When the campaign on screen is written to its slot (a switch, a
  // new game, an import, the page going away) and this device cannot PROVE the cloud holds that turn — not connected, a
  // conflict pause, a version lock, a pending deleted-elsewhere question, or simply no acknowledgement yet — the slot is
  // marked with the turn. The acknowledgement of that turn clears it (_flushAcked, which is told which campaign was
  // posted), and so does the campaign's removal. One entry a campaign; entries whose copy is gone are dropped as it is written.
  var SLOT_UNSENT_K = "tnd_slot_unsent_v1";
  function _unsentRead() {
    try { var raw = (typeof store !== "undefined") ? store.get(SLOT_UNSENT_K) : null, o = raw ? JSON.parse(raw) : null; return (o && typeof o === "object" && Object.prototype.toString.call(o) !== "[object Array]") ? o : {}; }
    catch (e) { console.warn("[storage] the unsent-slot marks could not be read (" + ((e && e.message) || e) + ") — a copy is asked about, never removed, for want of them only if another signal says so"); return {}; }
  }
  function _unsentWrite(map) {
    try { if (typeof store === "undefined") return; if (Object.keys(map).length) store.set(SLOT_UNSENT_K, JSON.stringify(map)); else store.del(SLOT_UNSENT_K); }
    catch (e) { console.warn("[storage] could not persist the unsent-slot mark (" + ((e && e.message) || e) + ")"); }
  }
  function slotUnsentTurn(id) { var v = _unsentRead()[id]; return (typeof v === "number") ? v : null; }
  function slotUnsentClear(id) { var map = _unsentRead(); if (!Object.prototype.hasOwnProperty.call(map, id)) return; delete map[id]; _unsentWrite(map); }
  function slotUnsentNote(id, turn) {
    if (!id) return;
    var pend = _delElsewhere(), locked = (typeof versionLockFor === "function") ? versionLockFor(id) : null;
    var proven = !!_serverUrl && !!_token && !_conflict && !locked && !(pend && pend.id === id) && typeof turn === "number" && _lastAckTurn >= turn;
    var map = _unsentRead(), had = Object.prototype.hasOwnProperty.call(map, id), k;
    if (proven) { if (!had) return; delete map[id]; }
    else map[id] = (typeof turn === "number") ? turn : -1;
    for (k in map) if (Object.prototype.hasOwnProperty.call(map, k) && k !== id && !store.get(campSlotKey(k, "ws"))) delete map[k];
    _unsentWrite(map);
  }

  // ── Load ────────────────────────────────────────────────────────────────

  // v1.170: land blob-borne portraits even at EQUAL turn numbers, fill-only. The #3 dedupe made
  // charSheet.portrait the companion portrait's single home — it rides the state blob, but the
  // blob is only ADOPTED when serverTurn > localTurn. A device already at the current turn never
  // adopted it, and companions no longer travel via the /portrait store unless a portrait edit
  // bumps PV — so single-home portraits stranded on the device that had them (the Frizwick/
  // Morwen mobile report, 2026-07-04). Fill-only: never overwrites an image the device already
  // has, so it can't clobber a newer local edit. Returns true if anything landed.
  function fillPortraitsFromBlob(sws) {
    if (!sws || !sws.npcs) return false;
    if (typeof worldState === "undefined" || !worldState || !worldState.npcs) return false;
    var changed = false;
    // Only fill the PC portrait from a blob for the SAME character (audit E79) — after a mid-game
    // character swap or a cross-campaign GET, the blob's PC may be a different person, and filling
    // its portrait onto the current PC would land the wrong face.
    if (typeof portraitsSanitizeWorld === "function") portraitsSanitizeWorld(sws); /* #481 F2: the blob's portraits pass the image gate first (loud per drop) */
    if (sws.character && sws.character.portrait && worldState.character && !worldState.character.portrait
        && sws.character.name === worldState.character.name) {
      worldState.character.portrait = sws.character.portrait;
      changed = true;
    }
    sws.npcs.forEach(function(sn) {
      var sp = sn && sn.charSheet && sn.charSheet.portrait;
      if (!sp) return;
      for (var i = 0; i < worldState.npcs.length; i++) {
        var ln = worldState.npcs[i];
        if (ln.name !== sn.name) continue;
        if (ln.charSheet && !ln.charSheet.portrait && !ln.portrait) { ln.charSheet.portrait = sp; changed = true; }
        break;
      }
    });
    return changed;
  }

  function load(cb) {
    var localOk = loadState({ screen: true });   /* S3: the boot shows an unreadable save on its own screen */
    /* #599 (a), review R2: a local save this build could not read (written by a newer build) is the newest copy there is.
       No reconcile, no boot push: the "fresh device" branch would otherwise adopt the account's latest cloud world over it,
       and the refusal screen would be lying. The player reloads into the newer build; that build reconciles. */
    if (!localOk && typeof versionRefusedLoad === "function" && versionRefusedLoad()) { console.warn("[version] boot reconcile skipped — the local save was refused as newer (" + versionRefusedLoad() + ")"); cb(false); return; }
    /* Audit 2026-11-19, S3: the same for a local save this build could not read or prepare. The "fresh device" reconcile
       would adopt the ACCOUNT'S MOST RECENT cloud campaign — possibly another campaign — into the live keys that still hold
       the unreadable one. The refusal screen offers the campaign list instead, where the cloud copy of THIS campaign can be
       loaded on purpose. */
    if (!localOk && typeof unreadableLoad === "function" && unreadableLoad()) { console.warn("[storage] boot reconcile skipped — the local save could not be " + unreadableLoad().stage + " (" + unreadableLoad().reason + "); nothing is adopted over it"); cb(false); return; }

    if (!_serverUrl) {
      cb(localOk);
      return;
    }

    // Paint from local cache instantly, then reconcile with server.
    cb(localOk);

    // JP0-11: a page-hide flush too big for keepalive left this campaign's final turns local-only.
    // OFFER THEM FIRST — _reconcileFromServer can adopt a newer server copy WHOLESALE, and adopting
    // over turns the server never saw is exactly the silent loss the marker exists to close. The CAS
    // guard still decides who wins; this only puts our turns into the argument. The reconcile runs
    // either way (a failed push must never wedge the campaign offline) — it is only DEFERRED.
    var _dirtyAt = flushDirtyTurn();
    if (_dirtyAt == null) { _reconcileFromServer(localOk); return; }
    /* #377 (Fable adjudication 2026-09-10): the boot push is the ONE path that POSTs before any GET, so its CAS base is
       always -1 and the server always answers 409 (then the client heals) — Chrome prints the red POST 409 line every
       time. A METADATA probe first (the campaign list's turn number, an existing endpoint) seeds the base when the server
       is not ahead. The probe adopts NOTHING: worldState and the dirty marker are untouched, the push still precedes
       any /api/state GET, and a server that IS ahead leaves the base at -1 so the 409/conflict path runs exactly as before.
       JP0-11's intent (dirty local turns reach the server before its copy can be adopted) is preserved and re-pinned. */
    var _dirtyCamp = (typeof getActiveCampId === "function") ? getActiveCampId() : null;
    _deletedElsewhereLook(function () {   /* S12 live: a campaign the server records as deleted is never pushed back up by the boot */
    getServerStateTurn(_dirtyCamp, function (st) {
      var _localTurn = (typeof worldState !== "undefined" && worldState) ? (worldState.turn || 0) : 0;
      if (typeof st === "number" && st <= _localTurn && _lastAckTurn < 0) _lastAckTurn = st;/* the server is not ahead: this is the base the 409 heal would have found. null (404 before deploy) leaves base -1 and the 409/heal path runs exactly as it did pre-probe */
      console.info("[storage] #377 probe: the server holds turn " + st + " for " + _dirtyCamp + " — CAS base " + _lastAckTurn + ", local turn " + _localTurn);/* #619: the base the badge counts from, said once — the 231-turn badge of 2026-10-12 could not be explained after the fact */
    console.info("[storage] unsynced final turns from a previous session (turn " + _dirtyAt + ", page-hide flush was over the keepalive limit) — pushing before any server adopt.");/* #377: the expected path for a large campaign; the FAILED branch below stays a warning */
    _syncNow(false, false, function(err) {
      if (err) console.warn("[storage] the unsynced-turn push FAILED (" + err + ") — the marker stays set and retries at the next launch.");
      else if (!_bootPushToast) {
        _bootPushToast = true;
        if (typeof showToast === "function") showToast("&#9729; Last session's final turns synced now");
      }
      _reconcileFromServer(localOk);
    });
    });/* #377 probe */
    }, true);/* S12 live look */
  }

  // #481 F9 (audit 2026-09-29, Fable-approved): a campaign deleted on ANOTHER device. Its row answers 404 here, and #449's
  // 404 rule ("a local-only campaign whose first push is still pending") re-uploaded it on the next save — the delete undone
  // without a word. A 404 for a campaign the server once held (its list row says onServer, or the question is already
  // pending) records ONE pending question, persisted so it survives the list sync's prune and a reload; pushes of that
  // campaign pause until the player answers (resolveDeletedElsewhere: keep = upload it again; remove = the UI clears it).
  var DELETED_ELSEWHERE_K = "tnd_deleted_elsewhere_v1";   /* through state.js's store: a quota-full device keeps it in memory for the page */
  function _delElsewhere() { try { var r = JSON.parse(store.get(DELETED_ELSEWHERE_K) || "null"); return (r && typeof r.id === "string") ? r : null; } catch (e) { console.warn("[storage] the deleted-elsewhere record is unreadable — ignored: " + ((e && e.message) || e)); return null; } }
  function _delElsewhereSet(rec) {
    if (!rec) { _delAskedId = null; _delCarSaid = null; }
    try { if (rec) store.set(DELETED_ELSEWHERE_K, JSON.stringify(rec)); else store.del(DELETED_ELSEWHERE_K); }
    catch (e) { console.warn("[storage] could not persist the deleted-elsewhere question (" + ((e && e.message) || e) + ") — it holds for this page only"); }
  }
  function _campOnceOnServer(id) {
    var p = _delElsewhere(); if (p && p.id === id) return p;
    var meta = (typeof getCampMeta === "function") ? getCampMeta() : [], i;
    for (i = 0; i < meta.length; i++) if (meta[i] && meta[i].id === id && meta[i].onServer) return { id: id, name: meta[i].name || id };
    return null;
  }
  function resolveDeletedElsewhere(id, keep) {
    var p = _delElsewhere(); if (!p || p.id !== id) return false;
    _delElsewhereSet(null);
    delete _delHeld[id];   /* S12 live: the record the Keep is about to clear must not hold its own upload back */
    if (keep) {   /* the local copy is the only copy now: it is local-only until its upload lands, then the list marks it again */
      try { var meta = getCampMeta(), i, _had = false; for (i = 0; i < meta.length; i++) if (meta[i] && meta[i].id === id) { delete meta[i].onServer; _had = true; } if (_had) setCampMeta(meta); else if (typeof keepDeletedCampaignCopy === "function") keepDeletedCampaignCopy(id, null, p.name);/* S12 review: the list sync had already pruned the row — a kept campaign with no row was removed by the next record */ }
      catch (e) { console.warn("[storage] could not clear the stale onServer flag for " + id + ": " + ((e && e.message) || e)); }
      console.info("[storage] " + id + " kept after a delete on another device — uploading it again");
      syncToServer();
    } else console.info("[storage] " + id + " — removal from this device chosen after a delete on another device");
    return true;
  }

  // ── the campaign ON SCREEN, deleted on another device DURING a session (S12 live; owner 2026-11-20: "if the current
  // campaign is remotely deleted, definitely raise a pop locally offering the same option of 'keep local copy'") ─────────
  // F9 above learns of the delete only from a 404 at the boot reconcile or from the picker's list sync. In between, the
  // next save re-created the cloud row and erased the server's record: the delete undone without a word (F9's own "not
  // covered" line — the server kept no tombstone then; since 1.16.0 it does). So an ORDINARY save (the debounced one),
  // the boot push of unsent turns, and a return to the page READ THE RECORDS FIRST. A record for the campaign on screen
  // records the F9 question (uploads pause in _syncNow) and raises it: Keep and upload again, or remove from this device.
  // Nothing here removes anything.
  //   • Only a campaign whose list row is the server's (onServer) is looked up: a campaign made, kept or imported here is
  //     this device's own, and the record a Keep is about to clear must not hold its own upload back.
  //   • A save never waits on a FAILURE: an unreadable answer is said and the save goes up; a server that keeps no records
  //     (404) is not asked again this page; a read that has not answered in DEL_LOOK_MS is given up, said, and the save goes up.
  //   • The direct flushes (syncNow: a switch, a new game, an import, the page going away) do not look — the switch builds
  //     the old campaign's payload before the world is swapped and cannot wait. They are covered when a save, a return to
  //     the page or the picker looked first; otherwise the campaign goes back up (nothing is lost; the delete is undone).
  //     The page-hide flush runs at EVERY hide, so a small campaign (under the keepalive cap) deleted while this page was
  //     in front and then hidden goes back up. Closing these needs the server to refuse the save itself.
  //   • One read at a time; whoever arrives meanwhile waits for it and then runs (a save builds from the latest state).
  var _delRecordsOff = false, _delLooking = false, _delWaiting = [], _delAskedId = null, _delCarSaid = null;
  var _delHeld = Object.create(null);   /* campaigns this PAGE saw the cloud acknowledge: a campaign first uploaded here has no onServer row until a list sync */
  var DEL_LOOK_MS = SYNC_TIMEOUT_MS + 2000;   /* the look's own bound: _tFetch stops its clock when the HEADERS arrive, and a body that never comes must not hold every save */
  function _activeCampNow() { return ((typeof getActiveCampId === "function") ? getActiveCampId() : null) || ((typeof worldState !== "undefined" && worldState && worldState.campId) ? worldState.campId : null) || null; }
  function _campRow(id) { var meta = (typeof getCampMeta === "function") ? getCampMeta() : [], i; for (i = 0; i < meta.length; i++) if (meta[i] && meta[i].id === id) return meta[i]; return null; }
  function _delElsewhereFor(id) { var p = _delElsewhere(); return (p && id && p.id === id) ? p : null; }
  // A campaign is looked up when a world is live on this page (the satellites load this file too and have none), no question
  // stands for IT (one that stands for another campaign does not switch the look off — review), and the cloud is known to
  // have held it: its list row is the server's, or this page saw one of its saves acknowledged.
  function _deletedElsewhereDue(id) {
    if (!_serverUrl || !_token || !id || _delRecordsOff || _delElsewhereFor(id)) return false;
    if (typeof worldState === "undefined" || !worldState) return false;
    var row = _campRow(id); return !!((row && row.onServer) || _delHeld[id] === true);
  }
  // THE ONE DOOR to the on-screen question. → true when it was raised now. `again` raises it even if this page already
  // did (the reconcile and the list sync, which have always asked each time they find it). Never under the car screen:
  // the pause is said once and the question is owed until the drive ends (the car hosts call this when they close).
  // A hook that throws is said and leaves the question owed: the next save raises it again.
  function askDeletedElsewhere(again) {
    var p = _delElsewhere(), id = _activeCampNow(), nm;
    if (!p || !id || p.id !== id) return false;
    if (_delAskedId === id && !again) return false;
    nm = p.name || id;
    if (typeof carMode !== "undefined" && carMode) {
      if (_delCarSaid !== id) { _delCarSaid = id; if (typeof showToast === "function") showToast("&#9729; " + ((typeof escHtml === "function") ? escHtml(nm) : "This campaign") + " was deleted on another device — its uploads are paused. You will be asked what to do when the drive ends.", 9000); }
      return false;
    }
    try {
      if (typeof onCampaignDeletedElsewhere === "function") onCampaignDeletedElsewhere(id, nm);
      else if (typeof showToast === "function") showToast("&#9729; This campaign was deleted on another device — its uploads are paused.", 8000);
    } catch (e) {
      console.error("[storage] the deleted-elsewhere question for " + id + " could not be shown (" + ((e && e.message) || e) + ") — its uploads stay paused and the next save asks again");
      if (typeof showToast === "function") showToast("&#9729; This campaign was deleted on another device — its uploads are paused. The question could not be shown; it is asked again at the next save.", 9000);
      return false;
    }
    _delAskedId = id;
    return true;
  }
  // then(): runs once the records have been read (or need not be). A save that follows pauses itself on the question.
  // quiet: record the question without raising it (the boot push — the reconcile that follows it asks).
  function _deletedElsewhereLook(then, quiet) {
    var id = _activeCampNow();
    if (_delElsewhereFor(id)) { if (!quiet) askDeletedElsewhere(); then(); return; }
    if (!_deletedElsewhereDue(id)) { then(); return; }
    _delWaiting.push({ then: then, quiet: quiet });
    if (_delLooking) return;
    _delLooking = true;
    var released = false, answered = false, clock = null;
    // Whoever waited runs now. One that arrived for ANOTHER campaign (a switch during the read) gets a look of its own.
    function release() {
      var waiting, i, w;
      if (released) return;
      released = true; if (clock) { clearTimeout(clock); clock = null; }
      _delLooking = false; waiting = _delWaiting; _delWaiting = [];
      for (i = 0; i < waiting.length; i++) {
        w = waiting[i];
        try { if (_activeCampNow() !== id) _deletedElsewhereLook(w.then, w.quiet); else w.then(); }
        catch (e) { console.error("[storage] what waited on the deletion records failed:", e); }
      }
    }
    clock = setTimeout(function () {
      clock = null;
      if (released) return;
      console.warn("[storage] the deletion records did not answer in " + Math.round(DEL_LOOK_MS / 1000) + " s — the save goes up without them");
      release();
    }, DEL_LOOK_MS);
    listDeletedCampaigns(function (err, recs) {
      var hit = null, i, row, other;
      if (answered) return;   /* one answer a look: _apiJson calls back a second time if its first callback threw */
      answered = true;
      try {
        if (err) console.warn("[storage] the deletion records could not be read before this save (" + err + ") — the save goes up without them");
        else if (!recs) _delRecordsOff = true;   /* 404: a server older than 1.16.0, or the switch — not asked again this page */
        else if (Array.isArray(recs)) for (i = 0; i < recs.length; i++) if (recs[i] && recs[i].id === id) hit = recs[i];
        if (hit && _activeCampNow() === id && _deletedElsewhereDue(id)) {   /* read NOW: the answer may land after a switch or a Keep (a late answer, after the bound, still counts) */
          row = _campRow(id); other = _delElsewhere();
          if (other && other.id !== id) console.info("[storage] the question that stood for " + other.id + " (not on screen) gives way to " + id + "'s — the next list sync asks about that copy under the copies rule");
          _delElsewhereSet({ id: id, name: (row && (row.campName || row.name)) || (typeof hit.name === "string" && hit.name) || id, at: Date.now() });
          console.warn("[storage] " + id + " (on screen) was deleted on another device — the server holds the record. Its uploads are paused until you answer");
          _updateSyncUI();
          if (!quiet) askDeletedElsewhere();
        }
      } catch (e) { console.error("[storage] reading the deletion records failed:", e); }
      release();
    });
  }
  // A campaign leaves this device (state.js forgetCampaignSyncMarkers): a question that stood for it goes with it.
  function forgetDeletedElsewhere(id) { if (id) delete _delHeld[id]; if (_delElsewhereFor(id)) _delElsewhereSet(null); }
  function lookDeletedElsewhere() { _deletedElsewhereLook(function () {}); }
  // The player came back to the page (TODO #24's app-foreground retry, and S12 live): unsent turns are saved — and the save
  // looks before it posts — and with nothing to save the records are read anyway, so the question is up before the next turn.
  function pageVisible() { if (!_serverUrl) return; if (syncStatus().unsynced > 0) syncToServer(); else lookDeletedElsewhere(); }

  function _reconcileFromServer(localOk) {
    // Timed (audit E76): the reconcile GET had no timeout and its failure was only console.warn'd —
    // a dead host or expired token left the user silently reading stale local state while believing
    // they were synced. _tFetch bounds it; the catch surfaces the failure through the sync badge.
    // #449 (field, 2026-09-24): ask for THIS campaign's row when one is active. GET /api/state answers with the
    // account's most recently UPDATED campaign — whichever one — so a desktop parked on campaign A (turn 35) while
    // the phone played A to turn 51 and then played B never adopted A's row: the identity guard below refused B's
    // blob on every reload (silently, until this fix), while the per-campaign CAS kept answering 409 "reload to
    // adopt it". Only a fresh device (no local campaign at all) still takes the account's latest. A 404 on the
    // row is a local-only campaign whose first push is still pending — nothing to adopt, not a failure.
    var _rcId = localOk ? ((((typeof getActiveCampId === "function") ? getActiveCampId() : null) || ((typeof worldState !== "undefined" && worldState) ? worldState.campId : null)) || null) : null;
    var _rcUrl = _rcId ? "/api/campaigns/" + encodeURIComponent(_rcId) : "/api/state";
    _tFetch(_serverUrl + _rcUrl, {
      headers: { "Authorization": "Bearer " + _token }
    }, SYNC_TIMEOUT_MS).then(function(r) {
      if (r.status === 404 && _rcId) return null;
      if (!r.ok) { var _e = new Error("HTTP " + r.status); _e.status = r.status; throw _e; }
      return r.json();
    }).then(function(data) {
      var _nowActive = (typeof getActiveCampId === "function") ? getActiveCampId() : null;
      /* #481 F9: an answer for a campaign this device has since switched away from is stale — ignored, never blamed on the server */
      if (_rcId && _nowActive && _nowActive !== _rcId) { console.info("[storage] reconcile: the answer for " + _rcId + " arrived after this device switched to " + _nowActive + " — ignored"); syncCampaignList(null); return; }
      if (data === null) {
        var _gone = _campOnceOnServer(_rcId);
        if (_gone) {   /* #481 F9: the server once held it — deleted on another device (or lost): ask, and pause its pushes */
          _delElsewhereSet({ id: _rcId, name: _gone.name || _rcId, at: Date.now() });
          console.warn("[storage] reconcile: " + _rcId + " was on the server and is gone (deleted on another device?) — its uploads are paused until you answer");
          askDeletedElsewhere(true);
          syncCampaignList(null); return;
        }
        console.info("[storage] reconcile: " + _rcId + " has no cloud copy yet — keeping local state until its first push lands"); syncCampaignList(null); return;
      }
      if (!data || !data.worldState) {
        syncCampaignList(null);
        return;
      }
      // #272 D3: REFUSE to adopt a transcript form this build cannot read (a NEWER client wrote
      // it — the wire-form flip is release-gated, but a stale device one navigation behind can
      // still pull ahead-of-it data). The old path rescued-and-EMPTIED the story view, and this
      // device's next push could then adopt-race an empty transcript over the server's good copy.
      // The server copy is safe where it lives; keep local state and defer — the SW update lands
      // on the next navigation. Pure attempt, no rescue write.
      /* #599 (a): the same refusal for a world (or a sheet in it) stamped by a newer build, before any consumer — and this
         device's pushes for the campaign are LOCKED (a stored key, so a reload of the same stale build keeps it) until a
         compatible cloud world is read here, which is what the newer build does on its first reconcile. */
      var _srvCampV = data.campaignId || data.worldState.campId || null, _vIssue = worldVersionIssue(data.worldState);
      if (_vIssue) {
        console.error("[version] reconcile REFUSED — " + _vIssue + ". Keeping local state; pushes for " + _srvCampV + " are locked until this device runs the newer build.");
        if (typeof versionLockSet === "function") versionLockSet(_srvCampV, _vIssue);
        if (typeof showToast === "function") showToast("&#9729; Cloud copy was written by a newer app version &mdash; reload to update; uploads are paused until then", 9000);
        syncCampaignList(null);
        return;
      }
      if (typeof versionLockClear === "function" && versionLockClear(_srvCampV)) console.info("[version] the cloud copy of " + _srvCampV + " reads on this build — the publication lock is cleared, uploads resume");
      var _srvTr = data.worldState.transcript;
      if (_srvTr && !(_srvTr instanceof Array) && typeof inflateTranscriptField === "function" && inflateTranscriptField(_srvTr) === null) {
        console.error("[storage] reconcile REFUSED — the server blob's transcript is in a form this build cannot read (newer client?). Keeping local state; reload this device to update.");
        if (typeof showToast === "function") showToast("&#9729; Cloud copy was written by a newer app version &mdash; reload to update, then sync resumes");
        syncCampaignList(null);
        return;
      }
      // #92: inflate FIRST, before any consumer — the adopt below assigns this blob RAW to the
      // live worldState (never through parseWorldState — the adopt-hop lesson), and a {__lz}
      // transcript would poison every consumer ({__lz}.push throws mid-turn). Top-level fields
      // (turn/campId/character) are plain either way; inflate failure takes the UA3 rescue path.
      data.worldState = inflateWorldStateSnapshot(data.worldState);
      // Campaign-identity guard (audit E4, hardened for B7): GET /api/state returns the user's
      // most-recent state for ANY campaign. If a DIFFERENT campaign is active locally, adopting
      // this blob would silently switch campaigns and stomp the active one — and even just
      // SEEDING _lastAckTurn from it poisons the sync badge (B7: 815−52=763 "unsynced"). A
      // POSITIVE identity match is required (see reconcileIdentityOk above) — identity from the
      // active-id key OR the live worldState.campId, so a transiently unreadable key can no
      // longer bypass the guard; only a truly fresh device reconciles without a match.
      var _localActive = (typeof getActiveCampId === "function") ? getActiveCampId() : null;
      var _serverCamp  = data.campaignId || data.worldState.campId || null;
      var _wsCampId    = (typeof worldState !== "undefined" && worldState) ? worldState.campId : null;
      if (!reconcileIdentityOk(_localActive, _wsCampId, _serverCamp, localOk)) {
        console.error("[storage] reconcile REFUSED — the server answered with campaign " + _serverCamp + " while " + (_localActive || _wsCampId) + " is active here; keeping local state (#449: the row fetch should have made this impossible — a server-side id mismatch)");
        syncCampaignList(null); return;
      }
      var serverTurn = data.worldState.turn || 0;
      var localTurn  = (worldState && worldState.turn) || 0;
      /* Audit 2026-11-19, S2 — THE CLOUD IS AHEAD AND A TURN IS IN FLIGHT. The adopt must wait (audit E4: never swap the
         world under a running turn), but this function used to seed the sync base with the cloud's turn FIRST and then skip
         the adopt without a word. The device kept its older copy, believed the server held nothing newer, and its next save
         (local turn + 1, base = the cloud's turn) was accepted over the newer cloud copy: every turn another device had
         played was gone, with no 409 and no message. A base is a claim that this device has SEEN that copy; without the
         adopt it has not. So: no base, no adopt, and the standing conflict pause — the same loud, sticky state a 409 gives
         (reload adopts the cloud copy; the player can export this one first). Nothing is posted until then. */
      if (serverTurn > localTurn && (typeof busy !== "undefined" && busy)) {
        console.warn("[storage] reconcile: the cloud copy of " + _serverCamp + " is ahead (turn " + serverTurn + ", local turn " + localTurn + ") and arrived while a turn was in flight — not adopted, and its turn is not taken as this device's sync base. Sync is paused until a reload adopts it.");
        _onConflict(serverTurn);
        syncCampaignList(null);
        return;
      }
      // The server provably holds serverTurn — seed the ACK baseline (#24).
      if (serverTurn > _lastAckTurn) _lastAckTurn = serverTurn;
      // CAS re-arm (Known issue #5): this device has now SEEN the server's current state, so a standing 409 pause is stale —
      // clear it. #619 (owner screenshots 2026-10-12: "N turns unsynced" lit from boot until the first taken turn): a device
      // that boots AHEAD of the cloud — offline at the end of the last session, a 409 pause, a 413, a close mid-sync, any
      // reason but the JP0-11 marker — used to MEASURE the gap here (unsynced = localTurn − serverTurn) and leave it to the
      // next turn's save. Now the reconcile pushes once itself, with the base it just seeded: CAS-guarded like every push (a
      // 409 on it pauses), debounced like every push, so a lit badge means "a push is failing", never "nothing tried". The
      // conflict re-arm's push (a pre-reconcile 409 with ack -1 used to wedge the very device whose upload should win) is the
      // same push.
      var _wasConflict = !!_conflict; _conflict = null;
      if (localTurn > serverTurn) {
        console.info("[storage] reconcile: this device is ahead (local turn " + localTurn + ", server " + serverTurn + ") — pushing now" + (_wasConflict ? "; the standing 409 pause is stale" : "") + " (#619)");
        syncToServer();
      }
      _updateSyncUI();
      // Never swap worldState out from under an in-flight turn (audit E4): that case returned above (S2), paused.
      if (serverTurn > localTurn) {
        var wasFresh = !localOk;
        if (typeof campaignEpochBump === "function") campaignEpochBump();   /* audit X: the adopted cloud copy is another state of this campaign — a side call started in the old one writes nothing into it */
        worldState = data.worldState;
        // Restore the authoritative campaign ID from the server before saveAll()
        // fires — without this, getActiveCampId() returns null and syncToServer()
        // generates a new timestamp-based ID, creating a duplicate campaign record.
        var _scid = data.campaignId || (worldState && worldState.campId);
        if (_scid) { if (typeof setActiveCampId === "function") setActiveCampId(_scid); worldState.campId = _scid; }
        sessionLog = data.sessionLog || [];
        /* audit 2026-11-19, S5: `data.memory || blankMemory()` took ANY truthy value — `{}` above all, which clients before
           audit D5 pushed with a real turn number — and saveAll() below persisted it. state.js memoryAdmit is the one test. */
        var _adm = memoryAdmit(data.memory);
        memory = _adm.memory;
        if (_adm.issue) {
          console.warn("[storage] reconcile: the cloud copy of " + _serverCamp + " carries no usable long-term memory (" + _adm.issue + ") — " + (_adm.blank ? "adopted with an EMPTY memory" : "the missing stores start empty"));
          if (_adm.blank && typeof showToast === "function") showToast("&#9888; The cloud copy has no long-term memory &mdash; this campaign continues without NPC and lore recall.");
        }
        // Adopted an un-migrated, un-healed server blob (audit E14) — run the same battery loadState
        // and importSave (audit #15) do, so old-schema fields don't run all session and re-sync.
        if (typeof migrateWorldState === "function") migrateWorldState();
        if (typeof healMemory === "function") healMemory();
        if (data.portrait && worldState.character && !worldState.character.portrait) {
          worldState.character.portrait = data.portrait;
        }
        // #3 dedupe: restore into the portrait's single home — charSheet when the NPC has one
        // (don't resurrect the npc.portrait duplicate), npc.portrait for sheet-less NPCs.
        if (data.npcPortraits && worldState.npcs) {
          worldState.npcs.forEach(function(n) {
            if (!data.npcPortraits[n.name]) return;
            if (n.charSheet) { if (!n.charSheet.portrait) n.charSheet.portrait = data.npcPortraits[n.name]; }
            else if (!n.portrait) n.portrait = data.npcPortraits[n.name];
          });
        }
        saveAll();
        if (wasFresh && typeof showGame === "function") {
          showGame();
          if (typeof initAbilities === "function") initAbilities();
          if (typeof initSpells    === "function") initSpells();
        }
        syncUI();
        // Rebuild the story pane from the transcript (audit #18) — the canonical narrative
        // record. Old blobs without a transcript degrade to initReplaySession's ESCAPED
        // fallbacks (last exchange, else "Previously:" recap). The legacy data.narrativeHtml
        // innerHTML fallback is REMOVED (ChatGPT review 2026-08-01): it was the last sink that
        // rendered stored content unescaped, and with provider keys in localStorage an injected
        // blob is credential theft, not a visual bug. The write side has sent "" since audit #18.
        var _rebuilt = false;
        try { if (typeof rebuildNarrativeFromTranscript === "function") _rebuilt = rebuildNarrativeFromTranscript(20, true); } catch(e) { console.warn("[storage] story rebuild after server adopt THREW — pane may show stale content until reload:", e && e.message); }
        if (!_rebuilt) {
          try {
            var _ne2 = document.getElementById("story-narrative");
            if (_ne2) _ne2.innerHTML = "";
            if (typeof initReplaySession === "function") initReplaySession();
          } catch(e) { console.warn("[storage] story fallback repaint after server adopt failed:", e && e.message); }
        }
        addMsg("system", "☁ State synced from server (turn " + serverTurn + ").");
      } else if (worldState) {
        // #3: a portrait can change WITHOUT advancing the turn, so the turn-gate above skips it — a portrait
        // set on another device never propagated. Reconcile portraits via a dedicated version counter instead.
        var serverPV = data.worldState.portraitVer || 0;
        var localPV  = worldState.portraitVer || 0;
        if (serverPV > localPV) {
          // PV-newer + same character: the inline blob PC portrait is authoritative — apply it
          // INCLUDING null so a removal on another device clears it here (audit E28), without
          // resurrecting from the stale separate /portrait store. Different char → leave it alone (E79).
          var _pvSameChar = data.worldState.character && worldState.character && data.worldState.character.name === worldState.character.name;
          if (worldState.character && _pvSameChar) worldState.character.portrait = (data.worldState.character.portrait) || null;
          if (data.npcPortraits && worldState.npcs) {
            worldState.npcs.forEach(function(n) {
              if (!data.npcPortraits[n.name]) return;
              // #3 dedupe: single home — server is newer here (PV-gated), so overwrite is intended.
              if (n.charSheet) { n.charSheet.portrait = data.npcPortraits[n.name]; n.portrait = null; }
              else n.portrait = data.npcPortraits[n.name];
            });
          }
          worldState.portraitVer = serverPV;
          saveAll();
          if (typeof syncUI === "function") syncUI();
        }
      }
      // Fill-only pass runs regardless of the turn/PV gates above (no-op after a full adopt —
      // worldState IS the blob then). saveCore, not saveAll: nothing here needs re-uploading.
      if (fillPortraitsFromBlob(data.worldState)) {
        if (typeof saveCore === "function") saveCore();
        if (typeof syncUI === "function") syncUI();
      }
      syncCampaignList(null);
    }).catch(function(e) {
      // Surface the reconcile failure through the sync badge instead of a silent console.warn
      // (audit E76) — the user is reading local state and should know it isn't confirmed synced.
      _onSyncFail(e && e.name === "AbortError" ? "reconcile timed out" : ((e && e.message) || "load failed"), e && e.status);
    });
  }

  // ── Shared JSON endpoint transport (audit #13) ───────────────────────────
  // ONE truth for the token-authed JSON endpoints: connected-guard → _tFetch (audit E77:
  // a dead/waking host used to hang these modals for minutes — the #24 mode) → ok-throw →
  // json → cb(null, data) / cb("HTTP "+status | error message). bodyObj (when given) is
  // JSON.stringify'd with Content-Type set; GET requests leave opts.method unset (fetch
  // default — pinned by dev/tests-b9-transport.js). Callers own path encoding
  // (encodeURIComponent on segments) — this takes the finished path.
  // #300 — the server's ONE checkpoint slot per campaign. A 404 means the campaign row is not on the
  // server yet (first camp before the first state sync) — the IndexedDB copy carries it until the next.
  function putCheckpoint(campId, snap) {
    if (!_serverUrl || !_token || !snap) return;
    if (typeof versionLockFor === "function" && versionLockFor(campId)) { console.warn("[version] server camp slot not written — the cloud copy of " + campId + " was written by a newer app version; the IndexedDB copy stands"); return; }/* #599 (a), review R8 */
    _apiJson("/api/campaigns/" + encodeURIComponent(campId) + "/checkpoint", "PUT", { turn: snap.turn, reason: snap.reason, snapshot: snap }, function (err) {
      if (err) console.warn("[checkpoint] server slot not written (" + err + ") — the IndexedDB copy stands");
    });
  }
  function getCheckpoint(campId, cb) {
    _apiJson("/api/campaigns/" + encodeURIComponent(campId) + "/checkpoint", "GET", null, function (err, data) {
      if (err) { cb(err); return; }
      cb(null, data && data.snapshot ? data.snapshot : null);
    });
  }
  function _apiJson(path, method, bodyObj, cb, detailedErrors) {
    if (!_serverUrl || !_token) { if (cb) cb("Not connected"); return; }
    var opts = { headers: { "Authorization": "Bearer " + _token } };
    if (method && method !== "GET") opts.method = method;
    if (bodyObj != null) {
      opts.headers = { "Content-Type": "application/json", "Authorization": "Bearer " + _token };
      opts.body = JSON.stringify(bodyObj);
    }
    _tFetch(_serverUrl + path, opts, SYNC_TIMEOUT_MS)
      .then(function(r) {
        if (r.ok) return r.json();
        var label = "HTTP " + r.status;
        if (!detailedErrors) throw new Error(label);
        return r.json().catch(function() { return null; }).then(function(d) {
          throw new Error(label + (d && typeof d.error === "string" ? " — " + d.error : ""));
        });
      })
      .then(function(d) { if (cb) cb(null, d); })
      .catch(function(e) { if (cb) cb(e.message); });
  }

  // ── Speaker-star bench sync (#95.5) ──────────────────────────────────────
  // The star bench is per-origin localStorage (the #95.4 field bug: starred on file://,
  // invisible on pages.dev), so connected devices mirror it through the account-level
  // /api/prefs/speaker_stars blob. The GAME is a READER: it adopts the cloud bench when the
  // server rev moved past the local marker, and pushes ONLY the one-time seed when the server
  // has never been written (migrating a bench that predates the feature). All real edits come
  // from speaker_browser.html, the bench's sole editor — whole-list LWW, no tombstones.
  var SPEAKER_STARS_KEY     = "tnd_speaker_stars_v1";
  var SPEAKER_STARS_REV_KEY = "tnd_speaker_stars_rev_v1";

  // Pure decision core (engine-tested): given the local store strings and the server's
  // {value, rev}, decide adopt / seed / none. Malformed local JSON counts as "no local bench"
  // so a corrupt store can never block adopting the good cloud copy — and a rev>0 answer whose
  // value is NOT an array (a corrupt cloud row) is never adopted, so it can't blank a device.
  function speakerStarsPlan(localJson, localRevRaw, srv) {
    // Server-rev coercion (v1.462, Fable review entry 7): a numeric-STRING rev (proxy/serializer
    // drift) means the number it encodes, and a present-but-unreadable rev is an UNKNOWN server
    // state — act on nothing. Before this, any non-number rev read as "never written" and the
    // plan SEEDED, overwriting a live cloud bench. Only a genuinely absent rev may read as 0.
    var revRaw = srv ? srv.rev : 0, srvRev = 0;
    if (typeof revRaw === "number" && isFinite(revRaw)) srvRev = revRaw;
    else if (typeof revRaw === "string" && /^\s*\d+\s*$/.test(revRaw)) srvRev = parseInt(revRaw, 10);
    else if (revRaw !== undefined && revRaw !== null) return { action: "none" };
    if (srvRev < 0) srvRev = 0;
    var srvHasList = !!(srv && Object.prototype.toString.call(srv.value) === "[object Array]");
    var localRev = parseInt(localRevRaw, 10); if (isNaN(localRev) || localRev < 0) localRev = 0;
    var hasLocal = false;
    try {
      var a = JSON.parse(localJson || "[]");
      hasLocal = Object.prototype.toString.call(a) === "[object Array]" && a.length > 0;
    } catch (e) { console.warn("[storage] the local speaker-star bench could not be read (" + (e && e.message) + ") — treating this device as having no bench, so the cloud copy wins the next sync (audit E15)"); }
    if (srvRev > 0 && !srvHasList) return { action: "none" };
    if (srvRev > 0 && srvRev !== localRev) return { action: "adopt", rev: srvRev };
    if (srvRev === 0 && hasLocal) return { action: "seed" };
    return { action: "none" };
  }

  function syncSpeakerStars(cb) {
    if (!_serverUrl || !_token) { if (cb) cb("Not connected"); return; }
    _apiJson("/api/prefs/speaker_stars", "GET", null, function(e, d) {
      if (e) { console.warn("[stars] cloud bench pull failed:", e); if (cb) cb(e); return; }
      var plan = speakerStarsPlan(store.get(SPEAKER_STARS_KEY), store.get(SPEAKER_STARS_REV_KEY), d);
      if (plan.action === "adopt") {
        store.set(SPEAKER_STARS_KEY, JSON.stringify(d.value));
        store.set(SPEAKER_STARS_REV_KEY, String(plan.rev));
        console.info("[stars] adopted cloud star bench — " + d.value.length + " star(s), rev " + plan.rev);
        if (cb) cb(null, "adopted");
      } else if (plan.action === "seed") {
        var mine = [];
        try { mine = JSON.parse(store.get(SPEAKER_STARS_KEY) || "[]"); } catch (e2) { mine = []; }
        _apiJson("/api/prefs/speaker_stars", "PUT", { value: mine }, function(e3, d3) {
          if (e3) { console.warn("[stars] cloud bench seed failed:", e3); if (cb) cb(e3); return; }
          if (d3 && typeof d3.rev === "number") store.set(SPEAKER_STARS_REV_KEY, String(d3.rev));
          console.info("[stars] seeded cloud star bench — " + mine.length + " star(s)");
          if (cb) cb(null, "seeded");
        });
      } else { if (cb) cb(null, "none"); }
    });
  }

  // ── Character library ────────────────────────────────────────────────────

  function listAdminUsers(cb) { _apiJson("/api/admin/users", "GET", null, cb, true); }
  function getAdminStats(cb) { _apiJson("/api/admin/stats", "GET", null, cb, true); }
  function updateSubscription(change, cb) { _apiJson("/api/admin/subscription", "POST", change, cb, true); }
  function readAdminActivity(since, visitId, cb) { _apiJson(since===null?"/api/admin/activity/visit":"/api/admin/activity?since="+encodeURIComponent(since), since===null?"POST":"GET", since===null?{visitId:visitId}:null, cb, true); }
  function listInvitations(cb) { _apiJson("/api/admin/invitations", "GET", null, cb, true); }
  function previewInvitation(body, cb) { _apiJson("/api/admin/invitations/preview", "POST", body, cb, true); }
  function sendInvitation(body, cb) { _apiJson("/api/admin/invitations", "POST", body, cb, true); }
  function resendInvitation(id, body, cb) { _apiJson("/api/admin/invitations/"+encodeURIComponent(id)+"/resend", "POST", body, cb, true); }
  function revokeInvitation(id, cb) { _apiJson("/api/admin/invitations/"+encodeURIComponent(id)+"/revoke", "POST", {}, cb, true); }
  function acceptInvitation(token, cb) { _apiJson("/api/invitations/accept", "POST", {token:token}, cb, true); }
  function listBetaMailings(cb) { _apiJson("/api/admin/mailings", "GET", null, cb, true); }
  function previewBetaMail(body, cb) { _apiJson("/api/admin/mailings", "POST", body, cb, true); }
  function sendBetaMail(id, deliveryId, cb) { _apiJson("/api/admin/mailings/"+encodeURIComponent(id)+"/send", "POST", {deliveryId:deliveryId}, cb, true); }
  function pingServerHealth(cb) { _apiJson("/health", "GET", null, cb, true); }

  function listMementos(cb) { _apiJson("/api/mementos", "GET", null, cb, true); }
  function getMemento(id, cb) { _apiJson("/api/mementos/" + encodeURIComponent(id), "GET", null, cb, true); }
  function putMemento(id, snapshot, cb) { _apiJson("/api/mementos/" + encodeURIComponent(id), "PUT", snapshot, cb, true); }
  function deleteMemento(id, cb) { _apiJson("/api/mementos/" + encodeURIComponent(id), "DELETE", null, cb, true); }

  function listCharacterLibrary(cb) {
    _apiJson("/api/characters", "GET", null, function(err,list){
      if(!err&&Array.isArray(list)&&typeof migrateAncestryNames==="function")list.forEach(function(entry){
        migrateAncestryNames(entry);if(entry)migrateAncestryNames(entry.character);
      });
      cb(err,list);
    });
  }
  function saveCharacterToLibrary(char, cb) {
    /* #599 (a), review R8: while the ACTIVE campaign's cloud copy is newer than this build, its characters are newer too —
       a library save from here would put an older sheet over them. */
    var _lcamp = (typeof getActiveCampId === "function") ? getActiveCampId() : null, _lvl = (_lcamp && typeof versionLockFor === "function") ? versionLockFor(_lcamp) : null;
    if (_lvl) { var _lwhy = "library save refused — the cloud copy of the campaign you are playing was written by a newer app version; reload to update"; console.warn("[version] " + _lwhy); if (cb) cb(_lwhy); return; }
    _apiJson("/api/characters", "POST", { character: char }, cb);
  }
  function deleteCharacterFromLibrary(slug, cb) { _apiJson("/api/characters/" + encodeURIComponent(slug), "DELETE", null, cb); }

  // ── Blueprint library ────────────────────────────────────────────────────

  function listBlueprintCatalog(cb) {
    var url=(_serverUrl||"https://traffic-and-dragons-server.fly.dev")+"/catalog/blueprints";
    _tFetch(url,{cache:"no-store"},SYNC_TIMEOUT_MS).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json();}).then(function(list){
      if(!Array.isArray(list)||list.some(function(c){return !c||typeof c.id!=="string"||typeof c.blurb!=="string"||!c.blueprint||typeof c.blueprint!=="object";}))throw new Error("Invalid catalog response");
      cb(null,list);
    }).catch(function(e){console.warn("[catalog] read failed",e);cb(e.message||String(e));});
  }
  function publishBlueprintToCatalog(payload,cb) { _apiJson("/api/admin/catalog","POST",payload,cb,true); }

  function listBlueprintLibrary(cb)       { _apiJson("/api/blueprints", "GET", null, cb); }
  function saveBlueprintToLibrary(bp, cb) { _apiJson("/api/blueprints", "POST", { blueprint: bp }, cb); }
  function deleteBlueprintFromLibrary(slug, cb) { _apiJson("/api/blueprints/" + encodeURIComponent(slug), "DELETE", null, cb); }

  function deleteCampaignFromServer(id, cb) {
    // Local guard so the not-connected path stays warn-free (pre-#13 behavior): only real
    // transport/HTTP failures carry the console.warn this wrapper has always emitted.
    if (!_serverUrl || !_token) { if (cb) cb("Not connected"); return; }
    _apiJson("/api/campaigns/" + encodeURIComponent(id), "DELETE", null, function(e, d) {
      if (e) { console.warn("[storage] campaign delete failed:", e); if (cb) cb(e); return; }
      if (cb) cb(null, d);
    });
  }

  // ── Campaign transport (audit B9) ────────────────────────────────────────
  // ui.js used to re-implement these six requests with raw fetch() — bypassing _tFetch
  // (the TODO #24 dead-host timeout, so a sleeping Fly host hung the UI forever) and
  // re-reading the private token key. PURE TRANSPORT: no live-campaign assumptions —
  // pushCampaignState ships exactly the parts it is given (connectToServer pushes
  // NON-active campaigns' snapshots through it), cb(err, data) like the library wrappers.

  function hasToken() { return !!_token; }

  // #90: the tnd-tts app (separate origin, no user DB of its own) authenticates with the SAME
  // session token by proxy-validating it against this server's /auth/me. Expose the assembled
  // HEADER, not the raw token — callers compose fetches without ever handling the secret itself.
  function authHeader() { return _token ? { "Authorization": "Bearer " + _token } : {}; }

  function whoAmI(cb)                { _apiJson("/auth/me", "GET", null, cb); }

  // §3 gateway: the account readout (tier, entitlement, turn allowance). Writes the
  // `serverAccount` global — the ONE cache gmViaServer() (api.js) and the account UI read;
  // null stays "unknown" so routing can distinguish not-yet-fetched from known-unentitled.
  function fetchAccount(cb) {
    if (!_serverUrl || !_token) { if (cb) cb("Not connected"); return; }
    _apiJson("/api/account", "GET", null, function(err, data) {
      if (!err && data && typeof serverAccount !== "undefined") serverAccount = data;
      if (!err && data && typeof applyMenuTier === "function") applyMenuTier(); // #289: the menus were built before the tier was known
      if (!err && data && typeof ageStatementAsk === "function") ageStatementAsk(); // #910: an account with no age statement is asked (the game only; other pages define no asker)
      if (cb) cb(err, data);
    });
  }
  // #910: the account states "I am 18 or older". The server records the first statement and never moves it. A reply
  // that does not confirm it is a failure, said to the caller: nothing is assumed.
  function confirmAge(cb) {
    _apiJson("/api/account/age", "POST", { adult: true }, function(err, data) {
      if (!err && !(data && data.ageConfirmed === true)) err = "the server did not confirm the statement";
      if (!err && typeof serverAccount !== "undefined" && serverAccount) serverAccount.ageConfirmed = true;
      if (cb) cb(err || null, data);
    });
  }
  function getCampaignState(campId, cb) { _apiJson("/api/campaigns/" + encodeURIComponent(campId), "GET", null, cb); }

  // parts = {worldState, sessionLog, memory} — the EXPLICIT blob to ship; never reads the
  // live globals, so a stale snapshot pushes as-is. NPC avatar portraits are stripped via
  // the same _stripNpcPortraits the main sync path uses (PC portrait stays inline — E27);
  // they travel through putCampaignPortrait instead. parts.baseTurn (audit D4) is OPTIONAL and rides
  // through to the server's CAS turn guard: the connect-time "upload a local-only campaign" path omits
  // it (no server row to guard against) and the body is byte-identical to before, while the manual
  // push from the campaign picker passes the turn it just probed, so a device that wrote between the
  // probe and this POST gets a 409 instead of being silently overwritten.
  function pushCampaignState(campId, parts, cb) {
    /* #599 (a), review R3: the manual push (☁↑, Remove-local's push-then-evict, an inactive campaign's rename) is the same
       upload as _syncNow and obeys the same lock. */
    var _pvl = (typeof versionLockFor === "function") ? versionLockFor(campId) : null;
    if (_pvl) { var _pwhy = "upload refused — the cloud copy of this campaign was written by a newer app version (" + _pvl.why + "); reload to update"; console.warn("[version] " + _pwhy); if (typeof showToast === "function") showToast("&#9729; " + _pwhy, 9000); if (cb) cb(_pwhy); return; }
    var body = {
      worldState:    wireWorldStateSnapshot(_stripNpcPortraits(parts.worldState)),/* #92/#272 D3: same wire form as _syncNow — the B9 one-map rule */
      sessionLog:    parts.sessionLog,
      memory:        parts.memory,
      campaignId:    campId,
      narrativeHtml: ""
    };
    if (typeof parts.baseTurn === "number") body.baseTurn = parts.baseTurn;
    _apiJson("/api/state", "POST", body, cb, true);/* #423: detailed errors — a 403 says WHY ("campaign belongs to another account"), not just the status */
  }

  // payload = {portrait, npcPortraits} — built by the caller from ITS blob (silent push
  // reads a snapshot, syncPortrait reads live state; only the transport is shared).
  function putCampaignPortrait(campId, payload, cb) {
    _apiJson("/api/campaigns/" + encodeURIComponent(campId) + "/portrait", "PUT", payload, cb);
  }

  // ── Public API ──────────────────────────────────────────────────────────

  // Auto-connect immediately (runs on script load)
  autoConnect();

  // Self-healing retry (TODO #24): local is the source of truth, so one successful POST
  // after an outage uploads the complete current state — recovery just needs a trigger.
  // (The page-hide flush lives in ui.js; these cover network-back and app-foreground.)
  if (typeof window !== "undefined") {
    window.addEventListener("online", function() { if (_serverUrl) syncToServer(); });
  }
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", function() {
      if (document.visibilityState === "visible") pageVisible();
    });
  }

  return {
    setServer:             setServer,
    isServerMode:          isServerMode,
    getServerUrl:          getServerUrl,
    loginWithServer:       loginWithServer,
    linkGoogleToAccount:   function (cb) { loginWithServer(_serverUrl, cb, "google", { link: true }); },/* #610: attach Google to the signed-in account */
    lastLoginProvider:     function () { try { var p = localStorage.getItem(SERVER_PROV_KEY); return (p === "google" || p === "github") ? p : null; } catch (x) { return null; } },/* #610: the door used last, or null */
    logoutFromServer:      logoutFromServer,
    load:                  load,
    syncToServer:          syncToServer,
    syncNow:               syncNow,
    syncStatus:            syncStatus,
    getServerCampaignTurn: getServerCampaignTurn,
    getServerStateTurn:    getServerStateTurn,
    resetSyncState:        resetSyncState,
    putCheckpoint:         putCheckpoint,         // #300: the server camp slot
    getCheckpoint:         getCheckpoint,
    syncCampaignList:      syncCampaignList,
    mergeCampaignLists:    mergeCampaignLists, // exposed for the engine tests (UA20)
    planDeletedElsewhere:  planDeletedElsewhere, // audit S12: the pure plan (exposed for the engine tests)
    slotUnsentNote:        slotUnsentNote,       // audit S12: mark a slot left before the cloud acknowledged it
    slotUnsentTurn:        slotUnsentTurn,
    slotUnsentClear:       slotUnsentClear,
    listDeletedCampaigns:  listDeletedCampaigns, // audit S12: the server's deletion records
    resolveCas409:         resolveCas409,      // exposed for the engine tests (CAS self-heal)
    adoptServerTurn:       adoptServerTurn,    // #424: a confirmed cloud rewind LOWERS the ack base to the adopted turn
    quotaRefusalText:      quotaRefusalText,   // exposed for the engine tests (#313 quota refusal copy)
    reconcileIdentityOk:   reconcileIdentityOk, // exposed for the engine tests (B7 identity guard)
    markPortraitDirty:     markPortraitDirty,
    fillPortraitsFromBlob: fillPortraitsFromBlob, // exposed for the engine tests (v1.170)
    listCharacterLibrary:            listCharacterLibrary,
    saveCharacterToLibrary:          saveCharacterToLibrary,
    deleteCharacterFromLibrary:      deleteCharacterFromLibrary,
    hasToken:              hasToken,             // "am I connected" without touching the token key (audit B9)
    reloadSession:         reloadSession,        // #476: re-read the stored session (satellites retry a 401 once)
    speakerStarsPlan:      speakerStarsPlan,     // #95.5: exposed for the engine tests (pure decision core)
    syncSpeakerStars:      syncSpeakerStars,     // #95.5: star-bench cloud adopt/seed
    authHeader:            authHeader,           // #90: Authorization header for the tnd-tts app (the header, never the raw token)
    syncSizeWarnOnce:      syncSizeWarnOnce,     // v1.441: exposed for the engine tests (once-per-campaign sentinel gate)
    flushTooBigForKeepalive: flushTooBigForKeepalive, // JP0-11: the pure size gate (exposed for the engine tests)
    flushDirtyTurn:        flushDirtyTurn,       // JP0-11: the unsynced-flush marker — read
    clearFlushDirty:       clearFlushDirty,      // JP0-11: the unsynced-flush marker — clear (tests + campaign teardown, D10)
    markFlushDirty:        markFlushDirty,       // #423: the marker follows a re-homed campaign to its new id (rehomeCampaign)
    clearSyncSizeWarn:     clearSyncSizeWarn,    // D13: prune a deleted campaign's payload-size latch segment
    whoAmI:                whoAmI,
    confirmAge:            confirmAge,           // #910: POST the age statement
    fetchAccount:          fetchAccount,         // §3 gateway: account/entitlement readout → serverAccount global
    listAdminUsers:        listAdminUsers,
    getAdminStats:         getAdminStats,
    updateSubscription:   updateSubscription,
    pingServerHealth:     pingServerHealth,
    readAdminActivity: readAdminActivity,
    listInvitations: listInvitations,
    previewInvitation: previewInvitation,
    sendInvitation: sendInvitation,
    resendInvitation: resendInvitation,
    revokeInvitation: revokeInvitation,
    acceptInvitation: acceptInvitation,
    listBetaMailings: listBetaMailings,
    previewBetaMail: previewBetaMail,
    sendBetaMail: sendBetaMail,
    listMementos:         listMementos,
    getMemento:           getMemento,
    putMemento:           putMemento,
    deleteMemento:        deleteMemento,
    getCampaignState:      getCampaignState,
    pushCampaignState:     pushCampaignState,
    putCampaignPortrait:   putCampaignPortrait,
    listBlueprintCatalog:       listBlueprintCatalog,
    resolveDeletedElsewhere:    resolveDeletedElsewhere,   /* #481 F9: the player's answer — keep (upload again) or remove */
    askDeletedElsewhere:        function () { return askDeletedElsewhere(false); },   /* S12 live: raise a question still owed (the car hosts, when the drive ends) */
    lookDeletedElsewhere:       lookDeletedElsewhere,      /* S12 live: read the records for the campaign on screen */
    forgetDeletedElsewhere:     forgetDeletedElsewhere,    /* S12 live: a campaign left this device — its question and its held mark go with it */
    pageVisible:                pageVisible,               /* S12 live: what the visibilitychange listener runs (exposed for the engine tests) */
    publishBlueprintToCatalog:  publishBlueprintToCatalog,
    listBlueprintLibrary:       listBlueprintLibrary,
    saveBlueprintToLibrary:     saveBlueprintToLibrary,
    deleteBlueprintFromLibrary: deleteBlueprintFromLibrary,
    deleteCampaignFromServer:   deleteCampaignFromServer
  };

})();
