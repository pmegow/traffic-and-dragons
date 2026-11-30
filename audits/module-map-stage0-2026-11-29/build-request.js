/* Stage 0: build the draft request (the text a model is given) from a blueprint. Run from the repo root.
   node build-request.js <blueprint> <outDir>   → <outDir>/source.md (what quotes are checked against), <outDir>/request.md */
var fs=require('fs'),path=require('path');
var bp=process.argv[2],out=process.argv[3];
if(!bp||!out){console.error('usage: node build-request.js <blueprint> <outDir>');process.exit(1);}
var b=JSON.parse(fs.readFileSync(bp,'utf8'));
var source=['CAMPAIGN: '+b.name,'REGION: '+b.startingRegion,'STARTING PLACE: '+b.startingLocation,'','PREMISE:',b.premise,'','DECLARED PLACES:']
  .concat(b.locations.map(function(l){return '## '+l.name+'\n'+l.description;})).join('\n')+'\n';
var npcs=(b.npcs||[]).map(function(n){return n.name;});
var rules=[
'You are drafting the map facts of a tabletop-style adventure module. Below is the module\'s own text. Extract what the text STATES about its geography. You extract; you never invent.',
'',
'Reply with ONE JSON object and nothing else (no prose, no code fence):',
'',
'{',
'  "region": {"landmass": "continent|island|coast|archipelago|inland", "relief": "low|medium|high", "moisture": "low|medium|high", "quote": "..."},',
'  "places": [{"name": "...", "inside": "..."|null, "kind": "country|settlement|cave|building", "ground": "forest|marsh|mountain|hills|heath|desert"|null, "form": "streets|scattered"|null, "quote": "..."}],',
'  "ways": [{"from": "...", "to": "...", "bearing": "N|NE|E|SE|S|SW|W|NW"|null, "quote": "..."}],',
'  "things": [{"place": "...", "name": "...", "bearing": "N|NE|E|SE|S|SW|W|NW"|null, "near": "..."|null, "quote": "..."}]',
'}',
'',
'RULES',
'1. places: every DECLARED PLACE appears exactly once, under its exact name. No other place may appear.',
'   - inside: the declared place it lies within, in or under, ONLY when the text says so. Otherwise null.',
'   - kind: country = open ground, a road, an island, a hill; settlement = a seat, court, town or village where people live; cave = anything underground, natural or dug (a mine, cells in a mine); building = one roofed structure (a castle, a house, a workshop).',
'   - ground: the land it stands on, when the text says. Otherwise null.',
'   - form: for a settlement only. streets = walls, streets and houses. scattered = structures spread through its ground with no streets. Otherwise null.',
'2. ways: a way joins two DECLARED PLACES that the text says are connected. State each pair once.',
'   - bearing: the compass direction you travel FROM "from" TO reach "to". Give it ONLY when the text states a direction. Otherwise null. Never work a direction out from other facts.',
'3. things: fixed features a place\'s own paragraph names: a structure, a room, a landmark, an entrance. At most 8 per place.',
'   - Never a person or a creature. These names are CHARACTERS, never things: '+npcs.join(', ')+'.',
'   - Never a declared place, never a portable item, never weather, plants or animals.',
'   - name: the words the text uses, at most 40 characters.',
'   - bearing: where it lies within its place, ONLY when the text states a direction. Otherwise null.',
'   - near: another thing of the same place, or a declared place, that the text says it is beside, beyond or next to. Otherwise null.',
'4. region: the kind of land the whole text describes. quote the words that show it.',
'5. quote: EVERY fact carries the exact words of the text that support it, copied character for character, one unbroken span of at most 200 characters. A fact you cannot quote is not a fact: leave it out.',
'',
'THE MODULE\'S TEXT',
''].join('\n');
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'source.md'),source);
fs.writeFileSync(path.join(out,'request.md'),rules+source);
fs.writeFileSync(path.join(out,'meta.json'),JSON.stringify({blueprint:path.basename(bp),name:b.name,region:b.startingRegion,start:b.startingLocation,places:b.locations.map(function(l){return l.name;}),npcs:npcs},null,1));
console.log('request',(rules+source).length,'chars; source',source.length,'chars; places',b.locations.length,'; npcs',npcs.length);
