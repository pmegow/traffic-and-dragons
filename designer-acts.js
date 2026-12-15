// Authoring act references: selection views are read-only; structural edits commit together.
(function(root){
  function all(acts){return (acts||[]).map(function(a,i){return i+1;});}
  function problem(values,acts){
    if(!Array.isArray(values))return "Available acts must be a list of act numbers.";
    var seen={},i,n;for(i=0;i<values.length;i++){n=values[i];if(typeof n!=="number"||!isFinite(n)||n%1||n<1||n>(acts||[]).length||seen[n])return "Available acts must be unique whole act numbers from 1 to "+(acts||[]).length+".";seen[n]=1;}
    return "";
  }
  function selection(c,acts){
    if(c.availableActs!==undefined){
      if(c.revealAct!==undefined)throw new Error("A creature cannot have both available acts and a legacy reveal act.");
      var issue=problem(c.availableActs,acts);if(issue)throw new Error(issue);return c.availableActs.slice().sort(function(a,b){return a-b;});
    }
    var numbers=all(acts);
    if(c.revealAct!==undefined){if(problem([c.revealAct],acts))throw new Error("The legacy reveal act does not name an existing act.");numbers=numbers.filter(function(n){return n>=c.revealAct;});}
    return numbers;
  }
  function choose(c,values,acts){
    var issue=problem(values,acts);if(issue)throw new Error(issue);
    delete c.revealAct;
    if(values.length>0&&values.length===(acts||[]).length)delete c.availableActs;
    else c.availableActs=values.slice().sort(function(a,b){return a-b;});
  }
  var targets=[{field:"revealAct",label:"secret"},{field:"armor",label:"plot armor"}];
  function restructure(bp,next){
    var old=bp.acts||[],map=[],writes=[],i,j;
    if(next.length===old.length&&next.every(function(a,i){return a===old[i];}))return;
    for(i=0;i<next.length;i++)if(next.indexOf(next[i])!==i)throw new Error("An act cannot appear twice.");
    for(i=0;i<old.length;i++)map[i+1]=next.indexOf(old[i])+1;
    (bp.creatures||[]).forEach(function(c){
      if(c.availableActs===undefined&&c.revealAct===undefined)return;
      var selected=selection(c,old),mapped=selected.map(function(n){return map[n];}).filter(function(n){return n>0;});
      writes.push(function(){delete c.revealAct;c.availableActs=mapped.sort(function(a,b){return a-b;});});
    });
    (bp.npcs||[]).forEach(function(n){targets.forEach(function(ref){
      var v=n[ref.field];if(v===undefined||v===null||v===""||ref.field==="armor"&&!/^\d+$/.test(String(v).trim()))return;
      var number=Number(v);if(problem([number],old))throw new Error((n.name||"NPC")+" has an invalid act reference for "+ref.label+".");
      var moved=map[number];if(!moved)throw new Error("Cannot remove act "+number+": "+(n.name||"NPC")+" still uses it for "+ref.label+". Choose another act first.");
      writes.push(function(){n[ref.field]=moved;});
    });});
    writes.forEach(function(write){write();});bp.acts=next;
  }
  /* #874 R3 (owner 2026-12-14): THE LATER ACTS A PREMISE NAMES. The GM is sent the premise whole from the first turn,
     so an act's plan written there is known from the start, whatever the game holds back of the act itself. An act is
     named by its number (Act 2, Act II, act two, the second act) or by its own title set as a heading: followed by a
     colon, or opening a line and closed by a full stop, a colon, a dash or the line's end. A title inside a sentence is
     an ordinary name: an act is often named for a place the premise may speak of ("two never came back from the
     Thornlight Weald"). The first act is never reported: it is in play from the start. Pure. The page warns from this
     and refuses nothing. */
  var ACT_NUMBER_WORDS=["","one","two","three","four","five","six","seven","eight","nine","ten"];
  var ACT_ORDINAL_WORDS=["","first","second","third","fourth","fifth","sixth","seventh","eighth","ninth","tenth"];
  function romanNumber(s){
    var v={I:1,V:5,X:10},n=0,i,a,b;
    s=s.toUpperCase();/* which letters count as a numeral is the caller's pattern alone */
    for(i=0;i<s.length;i++){a=v[s.charAt(i)];b=v[s.charAt(i+1)]||0;n+=a<b?-a:a;}
    return n;
  }
  function premiseActs(premise,acts){
    var text=typeof premise==="string"?premise:"",low=text.toLowerCase(),list=Array.isArray(acts)?acts:[],found={},out=[],m,i;
    function note(n,words){if(n>=2&&!found[n])found[n]=words;}
    var digits=/\bact\s+(\d{1,2})\b/gi,roman=/\b(?:act|Act|ACT)\s+([IVX]{1,4})\b/g;
    var words=new RegExp("\\bact\\s+("+ACT_NUMBER_WORDS.slice(1).join("|")+")\\b","gi"),ordinals=new RegExp("\\b("+ACT_ORDINAL_WORDS.slice(1).join("|")+")\\s+act\\b","gi");
    while((m=digits.exec(text)))note(Number(m[1]),m[0]);
    while((m=roman.exec(text)))note(romanNumber(m[1]),m[0]);
    while((m=words.exec(text)))note(ACT_NUMBER_WORDS.indexOf(m[1].toLowerCase()),m[0]);
    while((m=ordinals.exec(text)))note(ACT_ORDINAL_WORDS.indexOf(m[1].toLowerCase()),m[0]);
    for(i=1;i<list.length;i++){
      var title=actTitle(list[i]).toLowerCase(),at=-1;
      if(!title)continue;
      while((at=low.indexOf(title,at+1))>=0){
        var after=low.slice(at+title.length),opens=/(^|\n)[ \t]*$/.test(low.slice(0,at));
        if(/[a-z0-9]$/.test(low.slice(0,at)))continue;/* #884: inside a longer word ("postwar:" for the act "War") it is not the title */
        if(!/^[ \t]*:/.test(after)&&!(opens&&/^[ \t]*([.\u2014\u2013-]|\r?\n|$)/.test(after)))continue;
        note(i+1,text.substr(at,title.length));break;
      }
    }
    Object.keys(found).map(Number).sort(function(x,y){return x-y;}).forEach(function(n){out.push({act:n,title:actTitle(list[n-1]),words:found[n]});});
    return out;
  }
  function actTitle(act){return act&&typeof act.title==="string"?act.title.replace(/\s+/g," ").trim():"";}
  function premiseActsText(premise,acts){
    var names=premiseActs(premise,acts).map(function(r){return "Act "+r.act+(r.title?" (“"+r.title+"”)":"");});
    if(!names.length)return "";
    var last=names.pop();
    return "The premise names "+(names.length?names.join(", ")+" and ":"")+last+". The storyteller reads the whole premise from the first turn, so what it says of a later act is known from the start. Keep each act’s plan in that act’s own fields: the game holds those back until the story gets there.";
  }
  var api={all:all,problem:problem,selection:selection,choose:choose,restructure:restructure,premiseActs:premiseActs,premiseActsText:premiseActsText};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.DesignerActs=api;
})(this);
