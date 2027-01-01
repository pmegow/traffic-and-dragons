// engine-manifest.js — THE single ordered engine-file list, consumed by BOTH hosts
// (ChatGPT review 2026-08-01, finding 5 — the #17 rot class, closed for good):
//   • node:    dev/load-engine.js derives FILES from it (require)
//   • browser: test.html loads it as a plain script and document.writes the tags from it,
//              and derives its per-file load-guard from the sym column
// Each entry: { file, sym } — sym is a symbol the file defines at global scope, used by
// test.html's load guard to name a missing/404'd file LOUDLY instead of showering dozens
// of mystery-red assertions (#17's failure mode).
//
// ORDER MATTERS: index.html's load order minus the DOM-wiring files (wasm-probe.js,
// char-creation.js, ui-*.js, car-session.js, companion-talk.js, stt.js). class_bible.js sits after capability_bible.js because
// that is where index.html loads it (#72 C6-②, 2026-08-03 — the header used to say "not in
// index.html's shell until C6-②", which was true only before that commit; audit G12). That relationship is
// MECHANICALLY ENFORCED against index.html by the ENGINE MANIFEST CONTRACT in run-tests.js —
// adding an engine file to index.html without adding it here fails the build.
var ENGINE_MANIFEST = [
  { file: "globals.js",            sym: "APP_VERSION" },
  { file: "error-report.js",       sym: "reportError" },
  { file: "compress.js",           sym: "LZ" },
  { file: "data.js",               sym: "TONES" },
  { file: "capability_bible.js",   sym: "CAPABILITY_BIBLE" },
  { file: "class_bible.js",        sym: "CLASS_BIBLE" },
  { file: "skills_bible.js",       sym: "SKILLS_BIBLE" },
  { file: "item_bible.js",         sym: "ITEM_BIBLE" },
  { file: "blueprint-edition.js",  sym: "BlueprintEdition" },
  { file: "library-slug.js",       sym: "LibrarySlug" },/* #481 F5: the library slug the server vendors */
  { file: "car-commands.js",       sym: "parseCarCommand" },/* #631: the spoken Car Mode grammar (portable; the game's table is game.js CAR_COMMANDS) */
  { file: "conversation.js",       sym: "Conversation" },/* #633: car-talk's conversation engine, pinned byte-identical (dev/conversation.sha256) */
  { file: "tndmaps.js",            sym: "TnDMaps" },/* #684: the TnD Maps library, pinned byte-identical (dev/tndmaps.sha256) */
  { file: "helpers.js",            sym: "skillLevel" },
  { file: "inventory.js",          sym: "itemKey" },/* #599 (b): the inventory module — both forms, one key */
  { file: "state.js",              sym: "blankMemory" },
  { file: "item-registry.js",      sym: "itemRegistryAdmit" },
  { file: "save-journal.js", sym: "recoverLiveTurn" },
  { file: "storage-adapter.js",    sym: "storageAdapter" },
  { file: "memory.js",             sym: "resolveNpcName" },
  { file: "clock.js",              sym: "clockAdvance" },
  { file: "identity.js",           sym: "IDENTITY_DOMAINS" },
  { file: "atlas.js",              sym: "atlasFollow" },/* #684: the atlas — the campaign's drawn maps as recipes over tndmaps.js */
  { file: "map-knowledge.js",      sym: "MapKnowledge" },
  { file: "atlas-knowledge.js",    sym: "atlasKnowledgeActive" },
  { file: "atlas-knowledge-migrate.js", sym: "atlasKnowledgeMigrate" },
  { file: "atlas-knowledge-source.js", sym: "atlasKnowledgeRebase" },
  { file: "atlas-knowledge-exits.js", sym: "atlasKnowledgeExitApply" },
  { file: "atlas-knowledge-extract.js", sym: "atlasExtractionSource" },
  { file: "atlas-discovery.js", sym: "atlasDiscoveryRequest" },
  { file: "atlas-directions.js", sym: "atlasDirectionsSettle" },
  { file: "atlas-public-places.js", sym: "atlasPublicPlacesRead" },
  { file: "atlas-public-journey.js", sym: "atlasJourneyLegs" },
  { file: "atlas-public-landscape.js", sym: "atlasPublicLandscape" },
  { file: "atlas-public-sheet.js", sym: "atlasSheetRecipe" },
  { file: "atlas-ground.js", sym: "atlasGroundSettle" },
  { file: "atlas-public-region.js", sym: "atlasRegionSettle" },
  { file: "atlas-public.js",       sym: "atlasPublicEnable" },
  { file: "module-map.js",         sym: "ModuleMap" },/* #806: a module's map, made before play - the format, the checker, the approval */
  { file: "module-map-layout.js",  sym: "ModuleMapLayout" },/* the facts and the seed in, what the map library draws out */
  { file: "module-map-view.js",    sym: "ModuleMapView" },/* the player's copy: only what the story has shown */
  { file: "module-map-play.js",    sym: "moduleMapAdmit" },/* the campaign's copy of the map, and its one reader */
  { file: "module-map-block.js",   sym: "moduleMapGmLines" },/* what the GM is told of it: the lines, the rule, the correction */
  { file: "npc-names.js",          sym: "namesObserve" },/* #786: whether the hero has been given a character's name */
  { file: "admission.js",          sym: "sheetAdmit" },/* #599 (b): ONE sheet admission registry, every door */
  { file: "item-kinds.js",         sym: "itemKindsSettle" },/* #776: the story files a carried item under its obvious inventory section */
  { file: "tag_table.js",          sym: "TAG_TABLE" },
  { file: "api.js",                sym: "buildSysPrompt" },
  { file: "story-disclosure.js", sym: "reviewDisclosure" },
  { file: "knowledge.js", sym: "knowledgeAdmit" },
  { file: "knowledge-judge.js", sym: "knowledgeSettle" },/* #869: the story is asked what a scene established; the engine verifies the answer */
  { file: "story-progress.js", sym: "reviewProgress" },
  { file: "table-talk.js",         sym: "ttMenuOutline" },
  { file: "campaign_generator.js", sym: "validateSkeletonStructure" },
  { file: "suggestions.js",        sym: "buildPlayerSuggestionRequest" },/* #912: Player-Eyes-Only suggestion firewall (pure, structurally blind to GM secrets) */
  { file: "game.js",               sym: "checkLevelUp" },
  { file: "blueprint-designer-parcel.js", sym: "BlueprintParcel" },/* #810: the parcel store (portable; IndexedDB is named only when a parcel is put or read); the game reads a blueprint sent from the Home shelf through it */
  { file: "audio-master.js",       sym: "AudioMaster" },/* #657: THE master mute — one multiplier every source applies (portable); first of the audio block */
  { file: "audio-events.js",       sym: "createAudioEvents" },
  { file: "audio-session.js",      sym: "AudioSession" },/* #631: the mic↔narration handoff (portable; tts.js hands it the context) */
  { file: "tts.js",                sym: "TTS" },
  { file: "sound.js",              sym: "Sound" },
  { file: "audio-catalog.js",       sym: "AUDIO_CATALOG" },
  { file: "audio-profile.js",       sym: "audioValidateProfile" },
  { file: "audio-scenes.js",       sym: "AUDIO_SCENES" },
  { file: "ambient.js",            sym: "ambientPlan" },
  { file: "audio-accents.js",      sym: "accentNext" },
  { file: "audio-loader.js",       sym: "audioReadBytes" }
];
if (typeof module !== "undefined" && module.exports) module.exports = ENGINE_MANIFEST;
