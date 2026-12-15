// designer-guidance.js — HOW THE GAME READS A BLUEPRINT, SAID ONCE (#874, owner 2026-12-15). Two things live here:
// `tips`, what an author should know, shown by the AI assistant's Tips panel; and `secrets`, the one rule the Review,
// the fix writer and the AI assistant are sent about where a hidden truth lives. Both say the same thing, to the
// author and to the model, so they are kept side by side. Portable: names nothing outside itself.
(function(root){
  /* The rule for the models. ONE line: it is spliced into a paragraph of rules. It replaced two sentences that told the
     model never to put a hidden truth in the premise and that a later act's goal is visible early; since #874 the
     premise is the home of what the GM must hold from the start, and a later act is sent by its title alone. */
  var secrets="WHERE A SECRET IS WRITTEN decides when the GM learns it. The premise is sent to the GM whole from the first turn. It is the home of what the GM must know from the start (the culprit, the true shape of the mystery), written after the mark \"GM truth:\" as plain sentences: each names its subject and states one thing, positively (\"Goblin King Grist kidnapped Prince Auden.\"; never \"He took them.\", never two statements joined by a semicolon, never a denial). The game files each such sentence as a secret the player has not yet discovered. Never raise a finding against a \"GM truth:\" statement for standing in the premise, and never propose moving it out. The premise holds no act-by-act plan: it never names a later act by number or as a heading; propose moving such text into that act's own fields. A truth the GM itself must not use before a given act belongs ONLY in an NPC's singular secret field with revealAct (an integer, 1-based act number), together with its discovery conditions; the engine withholds it until that act opens. Never duplicate such a gated truth in notes, the premise, other NPC notes or an act title. Every act's title is sent from the first turn and must not give an answer away. A later act's goal, turning point, reward and arcs are withheld until that act opens.";
  /* The tips for the author: plain words, no field names, the order of reading first because the rest follows from it. */
  var tips=[
    {title:"What the GM reads, and when",text:"The premise and every act’s title are read from the first turn. An act’s goal, turning point, reward and arcs are held back until the story reaches that act."},
    {title:"Secrets the GM must know from the start",text:"Write them in the premise after the words “GM truth:”. The game files each one as not yet discovered by the player, and the GM is told so on every turn."},
    {title:"One plain sentence per secret",text:"Name who or what, state one thing, and state it positively: “Goblin King Grist kidnapped Prince Auden.” A sentence that opens with “He” or “They”, joins two statements with a semicolon, or says what did not happen is not filed."},
    {title:"Secrets for a later act",text:"A truth the GM should not use before a certain act goes in that character’s Secret, with the act it opens in. Do not repeat it in the notes or in the premise."},
    {title:"No act-by-act plan in the premise",text:"Each act’s own fields hold its plan, and the game holds them back. A copy in the premise hands the GM the whole story on the first turn. The page warns under the premise when it names a later act."},
    {title:"An act’s title is not a secret",text:"The GM reads every title from the start. “The Crown Below” is safe. “The Goblin King’s Betrayal” gives the answer away."},
    {title:"An arc is a task, not a place",text:"“Find the ford” can be completed; “The Ford” cannot. Give each arc an objective the story can finish, or the story never moves past it."},
    {title:"An appearance is read by the player",text:"Describe only what the hero would see. What a disguise hides goes in the alternate form and in its cue for the GM."},
    {title:"Give everything you name an entry",text:"Every person, place, faction and creature the text mentions should have an entry of its own. What has no entry the GM invents, and may invent differently the next time."},
    {title:"A location’s description is always in force",text:"The GM is shown it whenever the party is there. Put the facts the story depends on in the description, where they cannot be missed."},
    {title:"Leave the arithmetic to the game",text:"Hit points, experience, levels and the moment a reward is given are the game’s. Do keep the numbers of a special ability: its range, duration, uses and damage."},
    {title:"A campaign keeps the blueprint it began with",text:"A change you save reaches new campaigns only. A campaign already in play keeps the premise and the acts it started from."},
    {title:"The assistant proposes, you decide",text:"Nothing in your draft changes until you press Apply changes. Run Review after a round of edits; it reads the whole blueprint again."}
  ];
  function esc(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
  function tipsHtml(list){
    return (list||tips).map(function(t){return "<h3>"+esc(t.title)+"</h3><p>"+esc(t.text)+"</p>";}).join("");
  }
  var api={tips:tips,secrets:secrets,tipsHtml:tipsHtml};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.DesignerGuidance=api;
})(this);
