var CACHE = "tnd-v3-1620";
importScripts("audio-catalog.js?build="+CACHE,"audio-loader.js?build="+CACHE,"audio-cache.js?build="+CACHE);
var AUDIO_CACHE_NAME="tnd-audio-"+AUDIO_CATALOG.version;
var deliveryCache=createAudioCache({catalog:AUDIO_CATALOG,name:AUDIO_CACHE_NAME,caches:caches,fetch:function(r){return fetch(r);},warn:function(reason){
  self.clients.matchAll().then(function(clients){clients.forEach(function(client){client.postMessage({type:"tnd:audio-cache-error",reason:reason});});});
}});

// Dedicated persistent cache for the vendored Piper/ORT assets (DOC/todos_completed/todo_TTS_piper.md Phase 2).
// Versioned by VENDORED-CONTENT version, deliberately NOT by deploy — bump ~never (the files are
// frozen). This is what lets the ~20MB of wasm survive the activate purge below, which runs on
// EVERY deploy because CACHE bumps every deploy. Without a separate cache name, the purge (which
// deletes every cache !== CACHE) would wipe the wasm and force a re-download per device per deploy.
var PIPER_CACHE = "tnd-piper-v1";
// #669: the live dice — the dice-sim modules, three.js and the click bank under /roller/ (a release copy of dice-sim, ~2.5 MB)
// that the game loads for every roll. Network-first into their own purge-exempt cache, so a publish shows at once online
// and the dice still roll offline. (The #650 roll clips and their DICE_CACHE are retired: the activate purge drops it.)
var ROLLER_CACHE = "tnd-roller-v1";
var APP_SHELL = [
  "/",
  "/globals.js",
  "/blueprint-edition.js",
  "/library-slug.js",
  "/car-commands.js",
  "/conversation.js",
  "/tndmaps.js",
  "/error-report.js",
  "/wasm-probe.js",
  "/compress.js",
  "/data.js",
  "/capability_bible.js",
  "/class_bible.js",
  "/skills_bible.js",
  "/item_bible.js",
  "/helpers.js",
  "/inventory.js",
  "/item-registry.js",
  "/state.js",
  "/save-journal.js",
  "/storage-adapter.js",
  "/memory.js",
  "/clock.js",
  "/identity.js",
  "/atlas.js",
  "/map-knowledge.js",
  "/atlas-knowledge.js",
  "/atlas-knowledge-migrate.js",
  "/atlas-knowledge-source.js",
  "/atlas-knowledge-exits.js",
  "/atlas-knowledge-extract.js",
  "/atlas-discovery.js",
  "/atlas-directions.js",
  "/atlas-public-places.js",
  "/atlas-public-journey.js",
  "/atlas-public-landscape.js",
  "/atlas-public-sheet.js",
  "/atlas-ground.js",
  "/atlas-public-region.js",
  "/atlas-public.js",
  "/module-map.js",
  "/module-map-layout.js",
  "/module-map-view.js",
  "/module-map-play.js",
  "/module-map-block.js",
  "/admission.js",
  "/item-kinds.js",
  "/npc-names.js",
  "/tag_table.js",
  "/api.js",
  "/story-disclosure.js",
  "/knowledge.js",
  "/knowledge-judge.js",
  "/story-progress.js",
  "/table-talk.js",
  "/campaign_generator.js",
  "/char-creation.js",
  "/suggestions.js",
  "/game.js",
  "/ui-shell.js",
  "/ui-panels.js",
  "/ui-mobile.js",
  "/ui-dice.js",
  "/ui-atlas.js",
  "/mobile.css",
  "/ui-portrait.js",
  "/ui-files.js",
  "/ui-sheets.js",
  "/blueprint-designer-parcel.js",
  "/ui-browsers.js",
  "/ui-campaigns.js",
  "/car-session.js",
  "/ui-carmode.js",
  "/companion-talk.js",
  "/ui-modals.js",
  "/ui-boot.js",
  "/audio-master.js",
  "/audio-events.js",
  "/audio-catalog.js",
  "/audio-profile.js",
  "/audio-scenes.js",
  "/ambient.js",
  "/audio-accents.js",
  "/audio-loader.js",
  "/audio-cache.js",
  "/ui-ambient.js",
  "/audio-session.js",
  "/tts.js",
  "/ui-voice-settings.js",
  "/ui-character-voice.js",
  "/piper-host.html",
  "/stt.js",
  "/sound.js",
  "/vendor/html-to-image/html-to-image.js",
  "/manifest.json",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png"
];

// #195③ (2026-08-17, the dead piper iframe on pages.dev): Cloudflare Pages 308-redirects
// "/x.html" to "/x" (pretty URLs). cache.addAll FOLLOWS that redirect and stores the response
// with redirected:true — and a response flagged redirected may NOT be served to a NAVIGATION
// request (navigations carry redirect mode "manual"), so the piper-host IFRAME died with
// "a redirected response was used for a request whose redirect mode is not 'follow'", the host
// never signalled ready, and every read fell back to the in-page engine (B9 memory ratchet —
// the containment the iframe exists for). Top-level satellite pages never hit this because the
// network-first path preserves the request's own redirect mode (opaqueredirect → the browser
// follows it itself). The fix is to never STORE a redirected-flagged response: copy the body
// into a clean Response first. Applied at precache and at every runtime cache.put.
function cleanRedirect(response){
  if(!response || !response.redirected) return Promise.resolve(response);
  return response.blob().then(function(body){
    return new Response(body, {status: response.status, statusText: response.statusText, headers: response.headers});
  });
}
function holdRuntimeIo(event,promise,label){
  event.waitUntil(Promise.resolve(promise).catch(function(e){
    console.warn("[sw] "+label+" failed:",(e&&e.message)||String(e||"unknown cache error"));
  }));
}
self.addEventListener("install", function(e){
  e.waitUntil(
    caches.open(CACHE).then(function(cache){
      // Per-URL fetch + clean + put. Failure semantics match cache.addAll: ANY missing shell
      // asset rejects the whole install loudly — a silent partial shell is the worse outcome.
      return Promise.all(APP_SHELL.map(function(u){
        return fetch(u).then(function(r){
          if(!r || !r.ok) throw new Error("precache " + u + " -> HTTP " + (r && r.status));
          return cleanRedirect(r);
        }).then(function(clean){ return cache.put(u, clean); });
      }));
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      // Spare PIPER_CACHE from the per-deploy purge (LOAD-BEARING — see the PIPER_CACHE comment
      // above). Without this exemption the purge deletes it right along with the old app-shell
      // cache on every deploy, and the dedicated cache name buys nothing.
      return Promise.all(keys.filter(function(k){return k!==CACHE && k!==PIPER_CACHE && k!==AUDIO_CACHE_NAME && k!==ROLLER_CACHE;}).map(function(k){return caches.delete(k);}));
    })
  );
  self.clients.claim();
});

// CACHE-FIRST, network fallback. Serves the app shell from cache (≈zero
// bandwidth) between deploys — the fix for blowing past Netlify's bandwidth
// cap, which the old network-first strategy caused by re-downloading every
// file on every load.
//
// Why this is safe now (it wasn't, pre-v1.28): the CACHE constant is bumped on
// EVERY deploy (hard rule). A bump changes sw.js itself, and browsers fetch the
// SW script fresh on each navigation by default (updateViaCache "imports"), so
// the new SW is always detected → install precaches the new shell → activate
// deletes the old cache → skipWaiting/clients.claim flip it on the next load.
// Each deploy therefore costs one fresh shell download per device, then nothing.
// The "Clear cache & reload" button remains the manual escape hatch.
//
// Only same-origin GETs are cached; cross-origin API calls (Anthropic, fal,
// Fly) and non-GET requests pass straight through, untouched.
self.addEventListener("fetch", function(e){
  if(e.request.method !== "GET") return;
  if(e.request.url.indexOf(self.location.origin) !== 0) return;
  // #668/#669: /roller/ — the dice roller's pages (its own worker controls them once installed) and the live dice the game
  // loads. Network-first into ROLLER_CACHE: a publish shows at once online, the dice still roll offline.
  if(new URL(e.request.url).pathname.indexOf("/roller/") === 0){
    e.respondWith(
      fetch(e.request).then(function(response){
        if(response && response.ok && response.type === "basic"){
          var clone = response.clone();
          holdRuntimeIo(e,caches.open(ROLLER_CACHE).then(function(cache){ return cache.put(e.request,clone); }),"roller cache write for "+e.request.url);
        }
        return response;
      }).catch(function(){
        return caches.open(ROLLER_CACHE).then(function(cache){ return cache.match(e.request); }).then(function(hit){ return hit || Response.error(); });
      })
    );
    return;
  }
  // #879: /maps/ — the standalone Map Maker (a release copy of tnd_maps2). Network-first into CACHE with
  // cleanRedirect so publishes show at once online and pretty-URL redirects stay clean.
  if(new URL(e.request.url).pathname.indexOf("/maps/") === 0){
    e.respondWith(
      fetch(e.request).then(function(response){
        if(response && response.ok && response.type === "basic"){
          var clone = response.clone();
          holdRuntimeIo(e,caches.open(CACHE).then(function(cache){
            return cleanRedirect(clone).then(function(c){return cache.put(e.request,c);});
          }),"maps cache write for "+e.request.url);
          return response;
        }
        return caches.match(e.request).then(function(cached){ return cached || response; });
      }).catch(function(){ return caches.match(e.request); })
    );
    return;
  }
  // #883: Cloudflare Pages pretty URLs (/home, /faq, /signup, /invitation without .html) — serve network-first so
  // deploys show on the first visit rather than falling through to cache-first.
  if(/^\/(?:home|faq|signup|invitation)\/?$/.test(new URL(e.request.url).pathname)){
    e.respondWith(
      fetch(e.request).then(function(response){
        if(response && response.ok && response.type === "basic"){
          var clone = response.clone();
          holdRuntimeIo(e,caches.open(CACHE).then(function(cache){
            return cleanRedirect(clone).then(function(c){return cache.put(e.request,c);});
          }),"pretty-url cache write for "+e.request.url);
          return response;
        }
        return caches.match(e.request).then(function(cached){ return cached || response; });
      }).catch(function(){ return caches.match(e.request); })
    );
    return;
  }
  // Dev-utility satellite/doc pages are NOT part of the cached app shell — their commits don't bump
  // CACHE, so the cache-first path below would pin stale copies indefinitely (it did: the designer
  // all through the v0.2x work, then the todo-viewer on 07-06 — every update needed a manual cache
  // clear). Serve them network-first: always fetch fresh when online, cached copy only as fallback.
  // Covers ALL satellites (audit 07-16 #22): designer, todo-viewer, bible_study, piper_test,
  // test.html (anchored on the preceding "/" so e.g. "protest.html" can't match), the
  // npc-merge-studio, bug_tracker (#71), author_voice_lab (#104), speaker_browser + its libritts_speakers.json (#95),
  // story_compiler (#5), everything under /DOC/, and (audit D14) everything under /dev/: the page
  // being network-first is worthless while the CODE it loads falls through to cache-first —
  // test.html loads dev/engine-manifest.js + dev/engine-tests.js and map_cleanup.html loads
  // dev/loc-repair-core.js, none of which bump CACHE when they change, so a browser test run could
  // grade a STALE suite green and map_cleanup could run a stale repair core against real saves.
  // Audit 2026-11-19, S8: /designer- — the Blueprint Designer's own scripts. A designer-only commit bumps no CACHE, so
  // served cache-first they stayed stale under a fresh page. dev/class-guards.js networkFirstScriptProblems now derives
  // this for every script a network-first page loads.
  // Nothing under /dev/ is in APP_SHELL, so this costs the app shell no bandwidth. Tested against
  // e.request.url (the FULL URL), hence the path-fragment style.
  if(/\/sfx\//.test(new URL(e.request.url).pathname)){e.respondWith(deliveryCache.fetch(e.request));return;}
  if(/blueprint-designer|\/module-map|todo-viewer|bible_study|\/satellite\.css|home\.html(?:$|[?#])|admin_console|mementos|character_editor|bible_editor|piper_test|npc-merge-studio|bug_tracker|author_voice_lab|voice_picker|capability-names|capability_vulnerabilities|recall_gate|map_viewer|map_cleanup|story_compiler|speaker_browser|libritts_speakers|vctk_speakers|\/test\.html(?:$|[?#])|\/dev\/|\/DOC\/|\/samples\/|signup\.html(?:$|[?#])|faq\.html(?:$|[?#])|invitation\.html(?:$|[?#])|game-theme\.js|\/website\/themes\.css|\/designer-/.test(e.request.url)){/* class_bible left this regex at C6-② (2026-08-03): it precaches with the app shell now — keeping it network-first too would re-download it every load (the Netlify bandwidth class) */
    e.respondWith(
      fetch(e.request).then(function(response){
        // OK response: cache a clone (restores offline support) and serve it fresh.
        if(response && response.ok && response.type === "basic"){
          var clone = response.clone();
          holdRuntimeIo(e,caches.open(CACHE).then(function(cache){
            return cleanRedirect(clone).then(function(c){return cache.put(e.request,c);});
          }),"network-first cache write for "+e.request.url);/* #195③ */
          return response;
        }
        // Non-OK (502/404/…): prefer a good cached copy over showing the error; else return the error.
        return caches.match(e.request).then(function(cached){ return cached || response; });
      }).catch(function(){ return caches.match(e.request); }) // offline / network reject → cache
    );
    return;
  }
  // Vendored Piper/ORT assets (DOC/todos_completed/todo_TTS_piper.md Phase 2): cache-first against the dedicated
  // PIPER_CACHE, not the versioned CACHE — keeps the ~20MB of wasm off the per-deploy purge cycle.
  // Not part of APP_SHELL (never precached); first Piper use populates it, then it's permanent.
  if(e.request.url.indexOf("/vendor/piper/") !== -1){
    e.respondWith(
      caches.match(e.request).then(function(cached){
        if(cached) return cached;
        return fetch(e.request).then(function(response){
          if(response && response.status === 200 && response.type === "basic"){
            var clone = response.clone();
            holdRuntimeIo(e,caches.open(PIPER_CACHE).then(function(cache){
              return cache.put(e.request,clone).then(function(){
                // GC superseded revs (piper-audit #15, v1.341): a cache MISS here means a NEW
                // ?tnd= rev of this file just landed — older entries for the SAME pathname with a
                // different query are dead weight forever (this cache is purge-exempt by design).
                // Drop them now. Safe: exactly one rev of each file is live per deploy, and a
                // still-running old tab already holds its module in memory.
                var fresh = new URL(e.request.url);
                return cache.keys().then(function(reqs){
                  var deletes=[];
                  reqs.forEach(function(req){
                    var u = new URL(req.url);
                    if(u.pathname === fresh.pathname && u.search !== fresh.search) deletes.push(cache.delete(req));
                  });
                  return Promise.all(deletes);
                });
              });
            }),"Piper cache write/GC for "+e.request.url);
          }
          return response;
        });
      })
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then(function(cached){
      if(cached) return cached;
      return fetch(e.request).then(function(response){
        if(response && response.status === 200 && response.type === "basic"){
          var clone = response.clone();
          holdRuntimeIo(e,caches.open(CACHE).then(function(cache){
            return cleanRedirect(clone).then(function(c){return cache.put(e.request,c);});
          }),"runtime cache write for "+e.request.url);/* #195③ */
        }
        return response;
      });
    })
  );
});
