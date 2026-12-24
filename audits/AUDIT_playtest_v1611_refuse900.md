# Playtest v1.1611: the first refused item change on a real model (row 900)

**Run:** 2026-12-24, one player action, campaign `modelTestCampaign_refuse900` (deleted after the run), Gemini 3.8 Flash through the server, blueprint *The Silence Between Leaves*, hero Ammut with Frizwick and Morwen Zethran. Played by a player agent told to write item moves casually. Commissioned by the owner: "use the play harness, and play until an item change is refused". No corpus file: the run holds one opening and no committed turn.

**Verdict: the negate-the-turn rule did what it was built to do, and it showed the larger problem at once.** The first item move of the campaign was refused, the GM was asked again by itself about four seconds later, the second draft was refused too, and the turn was not played. Nothing was filed. The player lost a sensible move and was told no reason. That is row 905, not a fault of row 900.

## The move

> I step between them and toss the rider with the spear a bottle of wine. 'Catch. Drink that and lower the point.' I hand Frizwick my crossbow to cover us.

The hero held `Bottle of wine` as a stack of 14 (I16), one `Crossbow` (I18) and a stack of two `Heavy crossbow` (I21). Frizwick held a `Crossbow` of his own (I100).

## Checks

| Check | Result |
|---|---|
| The first refusal asks the GM again by itself | ✅ Console: `[items] #900 Item change refused: only whole items can be left or recovered here - the reply is negated and the GM is asked again once`. A second `turn` call started as the first ended (3.7 s, then 4.4 s). |
| The second refusal ends the turn | ✅ Console: `[items] #900 refused again: Item change refused: no confirmed sale or destruction of bottle of wine - the turn is negated`. No third call. |
| Nothing of either draft was filed | ✅ Turn stayed 0. The wine is still 14, both crossbows are where they were, the session log ends with the opening. |
| The player reads one plain line | ✅ "The story could not settle who holds what. Nothing was changed. Try something else, or ask again." The player's own line is shown once. |
| The page is free afterwards | ✅ Not busy, no check, no choice card, no dialog. |
| The engine note changed the GM's second draft | ❌ Not shown. The second draft was refused for a different reason, so it was rewritten, but it still could not be filed. One case proves nothing about how often the second ask succeeds. |
| The refused drafts were kept for reading | ❌ The harness keeps only committed replies, so neither draft's tags can be read. Row 905 needs them. |

## What this says about the checks (for row 905)

- **One bottle out of a stack of 14, thrown to a stranger.** The first draft was refused as "only whole items can be left or recovered here": the GM seems to have left one bottle at the place, and a stack cannot be split that way. The second was refused as "no confirmed sale or destruction": the GM seems to have used the bottle up. Either reading of the fiction is fair. Neither can be filed.
- **The whole move is lost with it.** Stepping between the fighters and handing over the crossbow were refused along with the wine.
- **The player is not told which item.** The line gives no reason by design (row 900: the engine cannot tell a missing item from a misnamed one), so the player cannot know that dropping the wine from the move would let it through.

## Graduates to TODO

- Row 900: a real model has now been asked twice. Still owed: a case where the second ask succeeds.
- Row 905: this case, as its first worked example; and the harness should keep refused drafts.
