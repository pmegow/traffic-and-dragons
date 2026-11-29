// sabotage-799-button-names.js - prove the #799 guard: a name used only in buttons is never counted as read.
// Owner 2026-11-28: "Check on Norvan Jornwick." on a button, the scout never named. Three button slips had counted the
// name as read, though every one of those buttons was printed with the description.
//   node dev/sabotage-799-button-names.js
var sabotage=require("./sabotage.js"),rc=0;
var CMD=["node",["dev/run-tests.js","#786 a name is written only after the story gives it"]];
var ONLY="#799 a name used only in buttons is never counted as read";
rc|=sabotage.prove({file:"npc-names.js",command:CMD,cases:[
  {label:"#799 a button slip counts toward read again - the fourth button prints the name",find:"      n.nameButtonSlips=(n.nameButtonSlips||0)+1;\n      if(n.nameButtonSlips<=NAME_SLIP_MAX)out.slips.push({name:n.name,word:w});\n      continue;",replace:"",mustFail:ONLY},
  {label:"#799 the engine never stops correcting a button slip",find:"      if(n.nameButtonSlips<=NAME_SLIP_MAX)out.slips.push({name:n.name,word:w});",replace:"      out.slips.push({name:n.name,word:w});",mustFail:ONLY}
]});
process.exit(rc);
