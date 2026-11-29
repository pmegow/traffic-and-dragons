// sabotage-800-character-voices.js - prove the #800 guards: the Character voices switch (Voice Settings).
// Owner 2026-11-28: checked, narration is as today; unchecked, the narrator handles all voices.
//   node dev/sabotage-800-character-voices.js
var sabotage=require("./sabotage.js"),rc=0;
var ENGINE=["node",["dev/run-tests.js","#800 the Character voices switch"]],SAVE=["node",["dev/tests-401-voice-settings.js"]];
var SWITCH="#800 Character voices is on by default",WIRED="#800 wiring",KEPT="#800 Save keeps Character voices";
function prove(file,command,cases){if(!rc)rc=sabotage.prove({file:file,command:command,cases:cases});}
prove("game.js",ENGINE,[
  {label:"#800 the story ignores the switch - characters keep their voices while it is off",find:"&&!TTS.characterVoicesOn())return null;",replace:"&&false)return null;",mustFail:SWITCH},
  {label:"#800 the auto-read asks the character map directly",find:"TTS.speakResponse(clean+_stk,sp?narrationVoiceMap(sp,clean):null);",replace:"TTS.speakResponse(clean+_stk,sp?speakerVoiceMap(sp,clean):null);",mustFail:WIRED}
]);
prove("ui-shell.js",ENGINE,[
  {label:"#800 the replay button asks the character map directly",find:"narrationVoiceMap(div._sp,text)",replace:"speakerVoiceMap(div._sp,text)",mustFail:WIRED}
]);
prove("ui-voice-settings.js",ENGINE,[
  {label:"#800 the checkbox no longer writes the draft",find:"draft.characterVoices = node.checked;",replace:"",mustFail:WIRED}
]);
prove("tts.js",ENGINE,[
  {label:"#800 the switch always reads on",find:"return _voiceRead(VOICE_SETTINGS_K).characterVoices !== false; }",replace:"return true; }",mustFail:SWITCH}
]);
prove("tts.js",SAVE,[
  {label:"#800 Save drops the switch",find:"characterVoices: data.characterVoices !== false, models: data.models",replace:"models: data.models",mustFail:KEPT}
]);
process.exit(rc);
