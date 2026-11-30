# The live draft of a module's map (2026-11-30)

The owner ran the Designer's own request against a real model, on a key held in the shell. One request. This is what came back, read by the same reader the Maps tab uses. It is the first reply to the request as #807 left it (finding 18 rewrote parts of it).

- Command: `node dev/draft-module-map.js samples/the_silence_between_leaves.blueprint --out testRuns/module-map-806/live`
- Model: Gemini 3.8 Flash. Engine `2e759d90` (game v1.1514, Designer v0.89, TnD Maps 0.29.0).
- Request 11,647 characters; reply 8,075 characters.
- **Accepted.** No problem, no note from the reader, two warnings from the checker.

## Against the answer key (`dev/fixture-806-silence-map.json`)

| | Answer key | This draft | The same model on the first request (stage 0) |
|---|---|---|---|
| Places | 10 | 10, every kind right | 10 |
| Places inside another | 4 | 3 | 3 |
| Ways | 7 | 5 | 3 |
| Ways with a direction | 4 | 4, all four right | 3 |
| Things | 16 | 13 | 14 |
| The mine: entrances and joins | 3 and 6 | 3 and 6, all drawn | not drawn |
| World places with no way | 0 | 1 | 3 |

**Right.** All ten places and their kinds. The Boundary Clearing as heath (stage 0 said forest). The four ways out of the clearing with their directions, and the mine road to the mine. The mine exactly: three ways in, each to the central haulage chamber, and from it the cells, the workshop and Grist's hall. The keep's two rooms. A region stated as all nulls was read as no region.

**Different from the key.**

- The Willow Mother's Bower is not put inside the Twilight Marsh and has no way, so it is not set before play. The checker says so. The text says only "near the western marsh causeway". One edit by the author sets it.
- No way from the marsh to the keep. The keep is inside the marsh, so it is drawn as a mark there anyway.
- Four things are missing: reed villages, raised causeways, ivy-covered ore carts, iron ward anchors.
- One thing is extra: "A weathered stone gateway" on the Waystone Arch, which is the arch itself.
- Grist's hall is not marked beside the workshop.
- Five names keep a leading article ("A cart entrance", "a central haulage chamber").
- The central haulage chamber is quoted by the sentence after the one that names it. The checker warns.

**The drawings.** The region sets six places; the clearing is in the middle with the forest west, the marsh east, the mine road north and the arch south. The arch is set far to the south, farther than any other place, and its way crosses a bay. The mine is the keyed cave with every stated join as one passage and two spare chambers. The keep draws both rooms and its door to the marsh.

## What this does and does not show

- It shows the request and the reader agree on one real model: nothing the request asked for was refused.
- It is one reply from one model. Claude Sonnet and Haiku have not seen this request.
- The checker cannot see what a draft left out. The four missing things and the bower were found by reading against the key.

## Files

- `gemini-3.8-flash.reply.json`: the reply as it came.
- `gemini-3.8-flash.map.json`: the map the reader made of it.
- `region.png`, `sheet-the-down-below.png`, `sheet-reedglass-keep.png`: three of the eight drawings (the region and seven sheets).
