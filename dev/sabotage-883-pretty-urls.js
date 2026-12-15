// dev/sabotage-883-pretty-urls.js — proves dev/tests-883-pretty-urls.js guards the service worker's pretty-URL route
// (#883): each clause plants one regression in sw.js and the NAMED test must then fail.
//   node dev/sabotage-883-pretty-urls.js
var sabotage = require("./sabotage.js");
var SUITE = ["node", ["dev/tests-883-pretty-urls.js"]], P = "FAIL #883 ";
var ROUTE = "  if(/^\\/(?:home|faq|signup|invitation)\\/?$/.test(new URL(e.request.url).pathname)){";
var rc = sabotage.prove({ file: "sw.js", command: SUITE, only: P, cases: [
  { label: "the extensionless pages fall through to cache-first again",
    find: ROUTE,
    replace: "  if(false){",
    mustFail: P + "online: an extensionless page comes from the network, and the fresh copy is kept" },
  { label: "one of the four pages is left out of the route",
    find: "(?:home|faq|signup|invitation)\\/?$/",
    replace: "(?:home|faq|signup)\\/?$/",
    mustFail: P + "online: an extensionless page comes from the network, and the fresh copy is kept" },
  { label: "the fresh page is served and never kept, so the page is lost offline",
    find: "            return cleanRedirect(clone).then(function(c){return cache.put(e.request,c);});\n          }),\"pretty-url cache write for \"+e.request.url);",
    replace: "            return cleanRedirect(clone);\n          }),\"pretty-url cache write for \"+e.request.url);",
    mustFail: P + "online: an extensionless page comes from the network, and the fresh copy is kept" },
  { label: "the route swallows every path that begins like a page",
    find: "(?:home|faq|signup|invitation)\\/?$/",
    replace: "(?:home|faq|signup|invitation)/",
    mustFail: P + "the rule is these four pages only: a longer path, another page and the game itself keep their own routes" }
] });
process.exit(rc);
