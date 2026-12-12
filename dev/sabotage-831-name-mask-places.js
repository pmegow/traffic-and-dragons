// dev/sabotage-831-name-mask-places.js — proves #831 guards: parenthetical epithets are stripped
// from nameWords and nameMaskText, and single-word overlaps inside place names are left intact.
//   node dev/sabotage-831-name-mask-places.js
'use strict';
var sabotage = require('./sabotage.js');
var CMD = ['node', ['dev/tests-831-name-mask-places.js']], P = 'FAIL #831 ';
var T_WORDS = P + 'nameWords strips parenthetical epithets';
var T_FIELD = P + 'the #831 field case';
var T_PLACE = P + 'a single-word character name overlapping a place name';

var failed = sabotage.prove({
  file: 'npc-names.js', command: CMD, only: P,
  cases: [
    { label: 'nameWords stops stripping parenthetical epithets', find: 's=s.replace(/\\([^)]*\\)/g," ").trim();', replace: '', mustFail: T_WORDS },
    { label: 'nameMaskText stops stripping parenthetical epithets from token list', find: 'String(n.name).replace(/\\([^)]*\\)/g," ").split(/\\s+/)', replace: 'String(n.name).split(/\\s+/)', mustFail: T_FIELD },
    { label: 'nameMaskText drops place-span protection', find: 'if(nameIsPlaceSpan(s,at+pre.length,run))return m;', replace: '', mustFail: T_PLACE },
    { label: 'nameIsPlaceSpan stops checking known memory.map.nodes locations', find: 'if(idx+leaf.length>=end)return true;', replace: 'if(false)return true;', mustFail: T_PLACE },
    { label: 'nameIsPlaceSpan stops checking place head-noun compounds', find: 'if(NAME_PLACE_HEAD_RE.test(text.slice(end)))return true;', replace: 'if(false)return true;', mustFail: T_PLACE }
  ]
});
process.exit(failed ? 1 : 0);
