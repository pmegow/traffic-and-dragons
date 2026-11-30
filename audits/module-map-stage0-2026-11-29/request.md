You are drafting the map facts of a tabletop-style adventure module. Below is the module's own text. Extract what the text STATES about its geography. You extract; you never invent.

Reply with ONE JSON object and nothing else (no prose, no code fence):

{
  "region": {"landmass": "continent|island|coast|archipelago|inland", "relief": "low|medium|high", "moisture": "low|medium|high", "quote": "..."},
  "places": [{"name": "...", "inside": "..."|null, "kind": "country|settlement|cave|building", "ground": "forest|marsh|mountain|hills|heath|desert"|null, "form": "streets|scattered"|null, "quote": "..."}],
  "ways": [{"from": "...", "to": "...", "bearing": "N|NE|E|SE|S|SW|W|NW"|null, "quote": "..."}],
  "things": [{"place": "...", "name": "...", "bearing": "N|NE|E|SE|S|SW|W|NW"|null, "near": "..."|null, "quote": "..."}]
}

RULES
1. places: every DECLARED PLACE appears exactly once, under its exact name. No other place may appear.
   - inside: the declared place it lies within, in or under, ONLY when the text says so. Otherwise null.
   - kind: country = open ground, a road, an island, a hill; settlement = a seat, court, town or village where people live; cave = anything underground, natural or dug (a mine, cells in a mine); building = one roofed structure (a castle, a house, a workshop).
   - ground: the land it stands on, when the text says. Otherwise null.
   - form: for a settlement only. streets = walls, streets and houses. scattered = structures spread through its ground with no streets. Otherwise null.
2. ways: a way joins two DECLARED PLACES that the text says are connected. State each pair once.
   - bearing: the compass direction you travel FROM "from" TO reach "to". Give it ONLY when the text states a direction. Otherwise null. Never work a direction out from other facts.
3. things: fixed features a place's own paragraph names: a structure, a room, a landmark, an entrance. At most 8 per place.
   - Never a person or a creature. These names are CHARACTERS, never things: Prince Auden, Princess Willow, The Willow Mother, SlumberCrag, Ebonfeather, The Forest King, King Stillwater, King Grist, The Ash-Masked Courier, Tallow.
   - Never a declared place, never a portable item, never weather, plants or animals.
   - name: the words the text uses, at most 40 characters.
   - bearing: where it lies within its place, ONLY when the text states a direction. Otherwise null.
   - near: another thing of the same place, or a declared place, that the text says it is beside, beyond or next to. Otherwise null.
4. region: the kind of land the whole text describes. quote the words that show it.
5. quote: EVERY fact carries the exact words of the text that support it, copied character for character, one unbroken span of at most 200 characters. A fact you cannot quote is not a fact: leave it out.

THE MODULE'S TEXT
CAMPAIGN: The Silence Between Leaves
REGION: The Tanglewood Borderlands
STARTING PLACE: The Boundary Clearing

PREMISE:
The Forest Court of Glimmerveil and the Fen Court of the Stillwaters have kept an uneasy peace for centuries. Now Prince Auden is missing, each border incident is blamed on the other court, and the birds have begun to fall silent. A mortal caught at a thinning boundary wakes in the Fae Realm amid a skirmish. The Forest King offers passage home in exchange for his son's safe return.

Act I: Beneath the Green Crown. Survive the border clash, meet the Forest King, and follow a messenger's accusation into the beautiful, increasingly dangerous marsh. The supposed prison holds no prince.

Act II: A Tale of Two Crowns. King Stillwater denies taking Auden: his daughter, Princess Willow, has vanished too. An identical accusation names the Forest King. Seek the Willow Mother's counsel, carry the second king's account back to Glimmerveil, and follow a goblin ambush to an abandoned mine beneath the disputed border.

Act III: The Crown Below. Goblin King Grist has imprisoned both heirs in the Down Below. Forged messages, disguised raiders, and iron wards are driving the courts toward war so he can seize their exhausted kingdoms. In captivity Auden and Willow have become allies and fallen in love. Free them, expose the plot, and escape before the goblins finish provoking the armies.

Act IV: Where the Silence Ends. Return the heirs and bring the evidence before both fathers. Auden and Willow choose to wed and unite their kingdoms, despite their fathers' objections. Help turn their intention into a workable peace, then choose between a life in the Fae Realm and the promised road home.

GM truth: Grist is the kidnapper; neither father ordered an abduction. Both realms contain kindness, danger, and people who want the war stopped. Ebonfeather drew the mortal through the opening boundary hoping an outsider could act between the courts; his part is revealed in Act III. The outlined path is an invitation: honor clever shortcuts, negotiated access, early discoveries, and the consequences of failure. The heirs' feelings are their own; peace and the player's passage must not depend on forcing a wedding.

DECLARED PLACES:
## The Boundary Clearing
The starting place: sunlit grass and a narrow path where forest meets marsh. Mossy stones mark the First Pact; a brief thinning of the boundary admitted the mortal. It cannot simply be stepped back through. Forest road west, marsh causeway east, old mine track north; the Waystone Arch stands on the southern hill. Later, the clearing is neutral ground for a meeting of both crowns. Its silences and returning birdsong reflect the health of the border.
## The Ironwood Heart
Seat of Glimmerveil and the Forest King, reached westward from the clearing. Enormous trees shelter living halls, suspended walks, and a public court beneath woven boughs. The air smells of rain on bark. Hospitality survives the panic, but fallen leaves gather out of season. The king keeps the forged report here. SlumberCrag rests beside the road between this court and the boundary.
## The Twilight Marsh
Domain of the Stillwaters, east of the boundary. Lantern blooms, reed villages, giant dragonflies, deep channels, and changing paths make it wondrous and dangerous. Local boats and raised causeways offer alternatives to wading. Frightened wildlife and sour pools increase while Willow remains cut off. Kind households offer directions and ordinary trade; the whole marsh is never treated as an enemy camp.
## Reedglass Keep
King Stillwater's castle on broad pilings within the Twilight Marsh. A hall of translucent reeds overlooks the water; dry prison rooms occupy a lower stone island, above the flood line. Guards know the cells have held no prince. The named cell has a planted cloth scrap and undisturbed bedding, while the maintenance ledger contradicts the accusation. Boats, causeways, and formal petitions all offer ways to approach.
## The Willow Mother's Bower
An island of drooping branches near the western marsh causeway. Refugees can rest on dry roots. Water carries black iron dust from the old mine outflow. The Willow Mother lives here and remembers both the treaty and the miners it failed. Ordinary travelers can find the bower without solving a riddle; personal truths buy insight, not admission to safety.
## The Old Mine Road
A disused northern branch off the border road. Goblin raiders stage false attacks among ivy-covered ore carts. Cart ruts, lamp oil, and worked iron lead to the mine even if no fleeing goblin survives. SlumberCrag remembers this route, and marsh households know its outflow, providing independent ways to find it.
## The Down Below
An abandoned common mine under the disputed border, outside either court's territory. King Grist has made it his seat. Blackened stone, tallow candles, rotting beams, and stolen banners surround workshops and inhabited goblin quarters. A cart entrance, marsh drainage culvert, and forest ventilation stair connect to a central haulage chamber. From there, short passages reach the cells, counterfeit workshop, and Grist's hall. Workers and families are not all willing raiders.
## The Iron Cells
Two neighboring cells beyond the central haulage chamber in the Down Below. Auden and Willow communicate through a drain. Three iron ward anchors hidden behind false stone cut their bonds to their realms; the concealment can be exposed by the Fae Loop or physical investigation. Ward anchors and ordinary cell locks are separate obstacles. The prisoners know guard rhythms and drain routes; freeing them never requires their true names.
## The Counterfeit Workshop
A chamber beside Grist's hall in the Down Below. Holds matching seal dies, ash-grey wax, draft accusations, borrowed banners, and the next attack order. Workers may be coerced rather than loyal. Physical evidence can be stolen or destroyed, but the heirs and surviving workers remain witnesses. Nothing here is made unrecognizable merely because the player investigated early.
## The Waystone Arch
A weathered stone gateway on the hill south of the Boundary Clearing; the only surviving permanent crossing for mortal passengers. The Forest King can open it to honor his bargain. The Willow Mother knows a second rite using freely given gifts from both lands. Neither route requires a royal wedding. Return leads to the mortal side of the same boundary, with only the actual elapsed time gone; there is no surprise century, forfeited name, or surrendered soul.
