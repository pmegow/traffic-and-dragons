// dev/sabotage-910-implied-frame.js — proves the guards on THE IMPLIED FRAME (#910): while 18+ is on, the painter's
// writer is told to compose an intimate scene as the moment beside the act, every body covered, in a prompt with no
// sexual word in it; with 18+ off the request is what it was, to the byte; the render hands the switch over on both
// paths. Each clause plants one regression in game.js and runs ITS OWN test of dev/tests-910-implied-frame.js.
//   node dev/sabotage-910-implied-frame.js
var sabotage = require("./sabotage.js");
var P = "FAIL #910 ", CMD = ["node", ["dev/tests-910-implied-frame.js"]];
var OFF = P + "with 18+ off the request is what it was, to the byte",
  ON = P + "with 18+ on the writer is told the implied frame, on every path, once",
  SAYS = P + "the clause says what the picture shows, that every body is covered, and that the prompt carries no sexual word",
  WIRED = P + "the render hands the 18+ switch to the request on both paths";
var failed = sabotage.prove({ file: "game.js", command: CMD, only: P, cases: [
  { label: "the clause is said whatever the switch says", find: "function renderImpliedFrame(on){return on?RENDER_IMPLIED_FRAME:\"\";}", replace: "function renderImpliedFrame(on){return RENDER_IMPLIED_FRAME;}", mustFail: OFF },
  { label: "the clause is never said", find: "function renderImpliedFrame(on){return on?RENDER_IMPLIED_FRAME:\"\";}", replace: "function renderImpliedFrame(on){return \"\";}", mustFail: ON },
  { label: "the request leaves the clause out", find: "    +renderImpliedFrame(implied)/* #910 */\n", replace: "", mustFail: ON },
  { label: "the request says the clause twice", find: "    +renderImpliedFrame(implied)/* #910 */\n", replace: "    +renderImpliedFrame(implied)+renderImpliedFrame(implied)/* #910 */\n", mustFail: ON },
  { label: "the cover is no longer stated", find: "and every body is covered from chest to thigh by cloth, bedding, deep shadow or the edge of the frame; ", replace: "", mustFail: SAYS },
  { label: "the prompt may carry the words an engine refuses", find: "The prompt you write carries no sexual or anatomical word: ", replace: "The prompt you write: ", mustFail: SAYS },
  { label: "adults only is no longer said", find: "Every figure is an adult and is described as one. ", replace: "", mustFail: SAYS },
  { label: "the clause reaches into an ordinary scene", find: "A scene that is not intimate is painted exactly as the rules here say. \";", replace: "\";", mustFail: SAYS },
  { label: "the live render does not hand the switch over", find: "buildSceneRenderRequest(c,party,w,undefined,others,adultMode);", replace: "buildSceneRenderRequest(c,party,w,undefined,others);", mustFail: WIRED },
  { label: "a past frame's render does not hand the switch over", find: "weatherInProse:ctx.weatherInProse},others,adultMode):", replace: "weatherInProse:ctx.weatherInProse},others):", mustFail: WIRED }
] });
process.exit(failed ? 1 : 0);
