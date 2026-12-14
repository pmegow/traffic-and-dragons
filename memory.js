// Distinctive-name tokens: lowercase, drop parentheticals, then drop honorifics/titles and generic
// role nouns so only the words that actually identify a person remain. "Sheriff Belor Hemlock" ->
// [belor,hemlock]; "The Scarred Man" -> [scarred]; "Barkeep (Rusty Dragon)" -> [] (role-only, no
// distinctive name — deliberately unmergeable so anonymous functionaries never absorb a real NPC).
// #533: a table keyed by WORDS THE GM WRITES must not inherit Object.prototype. "constructor" is such a word ("Malrik the
// Constructor"), and on a plain object it looks up Object's own constructor: a truthy function. As a stop word it silently vanished
// from the name; in npcNameSays it was read as a rank and threw ("rk.split is not a function") inside every resolve that scanned his
// record — the [NPC:] handler lost its tags, and a death tag, which resolves outside any handler, threw out of applyMuts. Every word
// table and every per-text token set here, in the death gate (identity.js) and in the button filter (game.js) is built through this,
// or on Object.create(null). (It is the one reachable word: the tokenizers lower-case and keep letters and digits only, and no
// other Object.prototype key is all lower-case letters.)
function npcWordTable(o){return keyedDict(o);}
var _NPC_STOP=npcWordTable({sheriff:1,father:1,mother:1,lord:1,lady:1,ser:1,sir:1,captain:1,master:1,mistress:1,
  brother:1,sister:1,saint:1,st:1,king:1,queen:1,prince:1,princess:1,dame:1,elder:1,dr:1,doctor:1,
  professor:1,the:1,old:1,young:1,a:1,an:1,man:1,woman:1,girl:1,boy:1,child:1,lad:1,lass:1,
  stranger:1,guard:"role",barkeep:"role",keeper:"role",innkeeper:"role",merchant:"role",wife:1,husband:1,soldier:"role",priest:"role",
  priestess:"role",mage:"role",wizard:"role",knight:"role",thief:"role",beggar:"role",drunk:"role",unnamed:1});
// Memoized (AUDIT_FABLE_07_16 #3): pure function of an immutable string, recomputed O(N) per
// resolveNpcName all-keys scan and O(N) per ragKnownNames rebuild. Map growth is bounded by the
// distinct NPC-name vocabulary; no eviction. Null-prototype map so hostile keys ("__proto__",
// "hasOwnProperty") behave as plain entries. The SAME array is returned on a hit — every caller
// is read-only (verified: memory.js, dev/npc-merge-core.js, engine-tests); do NOT mutate it.
// Deliberately NOT memoized: resolveNpcName itself — NPC_ALIAS/NPC_MERGE run EARLY in the tag
// table precisely so later tags in the SAME response resolve through the just-registered alias;
// a response-scoped resolution memo primed before the alias lands would misroute those tags.
var _npcTokMemo=Object.create(null);
function npcCoreTokens(name){
  var key=String(name||"");
  var hit=_npcTokMemo[key];
  if(hit)return hit;
  npcCoreTokens._misses++;
  var s=key.toLowerCase().replace(/\(.*?\)/g," ").replace(/[^a-z0-9\s]/g," ");
  var raw=s.split(/\s+/),out=[],i;
  for(i=0;i<raw.length;i++){if(raw[i]&&!_NPC_STOP[raw[i]])out.push(raw[i]);}
  _npcTokMemo[key]=out;
  return out;
}
npcCoreTokens._misses=0; // test hook (dev/_tests_A2.js): counts real computations, not hits

// ── #503: what a name SAYS about the person — the one veto on consolidation ─────────────────
// Field case (The Princess, t85 and t89): [NPC:King Underbough|hungover, asleep|acquaintance] with
// [NPC_PRONOUN:King Underbough|he/him] landed on "Wilhelmina Underbough". "king" is a stop word, so the
// name's only distinctive token was the family's surname, the princess was the one Underbough on file,
// and her mood and her pronouns were overwritten — silently, twice. The words consolidation throws away
// as "not identifying" still say things that can CONTRADICT a candidate: a sex (king, lady, mother), an
// age (old, young), a generation of a crown (king, prince). A contradiction means two people.
// ONLY a positive contradiction keeps two names apart. No signal on either side, or the same signal,
// consolidates exactly as before — same-sex relatives under a bare title ("Queen Underbough" beside a
// "Wilhelmina Underbough" with no rank on file) still merge; that residue is a TODO row, not a guess here.
var _NPC_SEX_WORDS=npcWordTable({king:"m",prince:"m",lord:"m",sir:"m",father:"m",brother:"m",mr:"m",mister:"m",duke:"m",baron:"m",count:"m",earl:"m",
  emperor:"m",uncle:"m",grandfather:"m",husband:"m",man:"m",boy:"m",lad:"m",son:"m",widower:"m",
  queen:"f",princess:"f",lady:"f",dame:"f",mother:"f",sister:"f",mrs:"f",miss:"f",mistress:"f",madam:"f",madame:"f",duchess:"f",baroness:"f",
  countess:"f",empress:"f",aunt:"f",grandmother:"f",wife:"f",woman:"f",girl:"f",lass:"f",daughter:"f",widow:"f",priestess:"f"});
/* "master" and "ser" are left out on purpose: both are worn by either sex in this genre */
var _NPC_RANK_WORDS=npcWordTable({king:"crown:monarch",queen:"crown:monarch",emperor:"crown:monarch",empress:"crown:monarch",prince:"crown:heir",princess:"crown:heir",
  old:"age:old",elder:"age:old",older:"age:old",senior:"age:old",sr:"age:old",young:"age:young",younger:"age:young",junior:"age:young",jr:"age:young"});
/* kin and role nouns are the HEAD of a description ("the scarred man", "Tam's mother") — never a surname */
var _NPC_KIN_NOUNS=npcWordTable({man:1,woman:1,boy:1,girl:1,lad:1,lass:1,wife:1,husband:1,son:1,daughter:1,widow:1,widower:1,mother:1,father:1,
  brother:1,sister:1,uncle:1,aunt:1,grandmother:1,grandfather:1,priestess:1});
// Pure. {sex:"m"|"f"|null, crown:"monarch"|"heir"|null, age:"old"|"young"|null} — null = the name does not say, or says both.
// Two readings it refuses: a title word that closes the name straight after a plain name word is the person's SURNAME
// ("Marla King", "Tom Young"); a possessive is someone else's title ("the Queen's Champion Aldric") — "queen's" is not
// "queen", so it never matches. Parentheticals describe, they do not title ("Morwen (the king's sister)").
// The plain words of a name: lower case, parentheticals dropped, letters only. ONE tokenizer for what a name SAYS (#503) and
// for the title question (#504).
function npcNameWords(name){
  var raw=String(name||"").toLowerCase().replace(/\(.*?\)/g," ").replace(/[-_]+/g," ").split(/\s+/),ws=[],i;/* #504: "Queen_Underbough", "Queen-Mother" — a separator is a space; an apostrophe is not ("queen's" stays someone else's title) */
  for(i=0;i<raw.length;i++){var w=raw[i].replace(/[^a-z]/g,"");if(w)ws.push(w);}
  return ws;
}
// #616 shape 4 (owner ruling 2026-10-12): a possessive names the thing it owns, never the possessor. "Queen Underbough's champion
// Aldric" is Aldric (or someone new), "Tam's mother" is not Tam. Before this the possessor's words were read as the name's own:
// "underbough's" tokenizes to "underbough", the one Underbough on file was the single candidate, the own-title rule read "Queen" as her
// title — and the champion folded onto the queen in silence. The possessor phrase is dropped from each clause (commas split clauses):
// from the clause's start, or from the nearest article before it ("the Queen's"), or from just after the nearest preposition ("of the
// Queen's"), through the last possessive word that has a word after it in that clause. So "Aldric, Queen Underbough's champion" and
// "Aldric the Queen's champion" are "Aldric, champion" and "Aldric champion": Aldric either way. A quoted nickname ("'Jess'") is no
// possessive. Parentheticals are not read. Returns the name itself when nothing is dropped. Memoized like npcCoreTokens (a pure
// function of an immutable string; null-prototype map).
var _NPC_POSS_ARTICLE=npcWordTable({the:1,a:1,an:1}),_NPC_POSS_BREAK=npcWordTable({of:1,and:1,or:1,to:1,"for":1,from:1,"with":1,at:1,"in":1,on:1,by:1});
var _npcPossMemo=Object.create(null);
function npcPossessed(name){
  var key=String(name||""),hit=_npcPossMemo[key];if(hit!==undefined)return hit;
  var cl=key.replace(/\(.*?\)/g," ").split(","),dropped=false,c,ws,i,s,w;
  for(c=0;c<cl.length;c++){
    ws=cl[c].split(/\s+/).filter(function(x){return !!x;});
    for(i=ws.length-2;i>=0;i--)if(/[A-Za-z](?:['\u2019]s|s['\u2019])$/.test(ws[i])&&!/^['\u2018\u2019"]/.test(ws[i]))break;
    if(i<0){cl[c]=ws.join(" ");continue;}
    for(s=i-1;s>=0;s--){w=ws[s].toLowerCase();if(_NPC_POSS_ARTICLE[w]===1)break;if(_NPC_POSS_BREAK[w]===1){s++;break;}}
    if(s<0)s=0;
    ws.splice(s,i-s+1);cl[c]=ws.join(" ");dropped=true;
  }
  var out=dropped?cl.filter(function(x){return !!x;}).join(", "):key;
  _npcPossMemo[key]=out;return out;
}
// The distinctive words left once the possessor phrases are dropped ("Queen Underbough's champion Aldric" -> [champion, aldric];
// "Tam's mother" -> []), or null when the name has no possessive.
function npcPossessedCore(name){var p=npcPossessed(name);return p===String(name||"")?null:npcCoreTokens(p);}
function npcNameSays(name){
  var ws=npcNameWords(name),i;
  var out={sex:null,crown:null,age:null},last=ws.length-1;
  for(i=0;i<ws.length;i++){
    var t=ws[i],sx=_NPC_SEX_WORDS[t],rk=_NPC_RANK_WORDS[t];
    if(!sx&&!rk)continue;
    if(i===last&&i>0&&!_NPC_KIN_NOUNS[t]){var p=ws[i-1];if(p!=="the"&&!_NPC_SEX_WORDS[p]&&!_NPC_RANK_WORDS[p])continue;}
    if(sx)out.sex=(out.sex&&out.sex!==sx)?"?":(out.sex||sx);
    if(rk){var g=rk.split(":");out[g[0]]=(out[g[0]]&&out[g[0]]!==g[1])?"?":(out[g[0]]||g[1]);}
  }
  if(out.sex==="?")out.sex=null;if(out.crown==="?")out.crown=null;if(out.age==="?")out.age=null;
  return out;
}
// Pure. "he/him" -> "m", "she/her" -> "f"; they/them, it/its, a mixed pair and nothing at all -> null (no claim).
function npcSexOfPronouns(p){
  var w=String(p||"").toLowerCase().split(/[^a-z]+/),m=0,f=0,o=0,i;
  for(i=0;i<w.length;i++){if(!w[i])continue;if(w[i]==="he"||w[i]==="him"||w[i]==="his")m++;else if(w[i]==="she"||w[i]==="her"||w[i]==="hers")f++;else o++;}
  return (m&&!f&&!o)?"m":(f&&!m&&!o)?"f":null;
}
// What the RECORD says: its key and its aliases (an alias "Princess Wilhelmina" states her rank), then its own
// pronouns on either store — stated pronouns outrank whatever a title suggests.
function npcRecordSays(k){
  var s=npcNameSays(npcPossessed(k)),m=memory.npcs[k]||{},w=(typeof wsNpcByName==="function")?wsNpcByName(k):null;/* #616: a record keyed "Queen Underbough's champion Aldric" says nothing of a queen */
  var al=(m.aliases||[]).concat((w&&w.aliases)||[]),F=["sex","crown","age"],i,f;
  for(i=0;i<al.length;i++){var x=npcNameSays(al[i]);for(f=0;f<3;f++){if(!x[F[f]])continue;if(!s[F[f]])s[F[f]]=x[F[f]];else if(s[F[f]]!==x[F[f]])s[F[f]]="?";}}
  for(f=0;f<3;f++){if(s[F[f]]==="?")s[F[f]]=null;}
  var px=npcSexOfPronouns((w&&w.pronouns)||m.pronouns);if(px)s.sex=px;
  return s;
}
// The pronouns ONE reply states for the names it tags — [NPC_PRONOUN:Name|he/him], or the pronoun operand of
// [NPC:Name|…]. Response-scoped (set and restored by applyMuts): it is what lets a name with no title be told apart
// ("Wilhelmina Underbough", she/her, arriving beside a "King Underbough" on file), and it reaches EVERY handler of
// the reply through the one resolver, whatever the table order. Null-prototype map: names are untrusted keys.
var _npcSaid=null;
function npcStatedPronouns(text){
  var out=Object.create(null),t=String(text||""),re=/\[NPC_PRONOUN:([^|\]]+)\|([^\]]+)\]/g,m;
  while((m=re.exec(t)))out[m[1].trim()]=m[2].trim();
  re=/\[NPC:([^|\]]+)\|([^|\]]*)(?:\|([^|\]]*))?\]/g;
  while((m=re.exec(t))){var n=m[1].trim(),a=(m[2]||"").trim(),b=(m[3]||"").trim(),p=(typeof isPronounStr!=="function")?"":isPronounStr(b)?b:isPronounStr(a)?a:"";if(p&&!out[n])out[n]=p;}
  return out;
}
function npcBeginResponse(text){var prev=_npcSaid;_npcSaid=text?npcStatedPronouns(text):null;return prev;}
function npcEndResponse(prev){_npcSaid=prev||null;}
// "" = nothing contradicts; otherwise the reason in plain words, for the receipt. The crown clause asks for a
// surname-only overlap (one shared token, and it closes the longer name): "King Underbough" beside "Prince Aldric
// Underbough" is father and son, but "King Aldric" beside him is the same man, crowned.
/* A role dropped from the END can make a shared description look like a short name
   in either direction. Only one role needs to be in the stop table. Preserve a bare
   short form and offices before names ("Captain Morwen"). */
function npcRoleConflict(name,k){
  function parts(s){
    var w=npcNameWords(npcPossessed(s));
    if(_NPC_POSS_ARTICLE[w[0]])w.shift();
    return w;
  }
  var x=parts(name),y=parts(k),a=x.pop(),b=y.pop();
  if(a===b||!x.length||x.length!==y.length||(_NPC_STOP[a]!=="role"&&_NPC_STOP[b]!=="role"))return "";
  return x.join(" ")===y.join(" ")?a+" and "+b+" are different roles":"";
}
function npcKeptApart(name,k,shortT,longT){
  var a=npcNameSays(npcPossessed(name)),b=npcRecordSays(k),said=_npcSaid?npcSexOfPronouns(_npcSaid[String(name).trim()]):null;/* #616: the possessor's title is not the name's */
  if(said)a.sex=said;
  if(a.sex&&b.sex&&a.sex!==b.sex)return (a.sex==="m"?"he":"she")+", not "+(b.sex==="m"?"he":"she");
  if(a.age&&b.age&&a.age!==b.age)return a.age+", not "+b.age;
  if(a.crown&&b.crown&&a.crown!==b.crown&&shortT.length===1&&longT.length>1&&longT[longT.length-1]===shortT[0])return a.crown+", not "+b.crown;
  return npcRoleConflict(name,k);
}
// ── #504 (owner ruling 2026-10-01): the one question the names cannot answer ────────────────
// A kin or rank title plus a SURNAME only ("Queen Underbough"), beside the one record that has a given name and does not
// carry that title ("Wilhelmina Underbough"), is the same woman under a new title, or her mother. Nothing contradicts —
// #503 keeps a king off a princess; it cannot keep a queen off one — so the names alone used to merge them, silently.
// The scan REPORTS the question (ask = the title). The resolver then answers "its own person, pending": the name is filed
// under itself wherever it first appears (any tag, the summary extractor), the post-handler seam stamps the record
// PROVISIONAL (npcStampTitleQuestions, identity.js), and the name-collision note puts "the same person, or another?" to
// the GM. Fork before fuse: a wrong fork is one merge away; a wrong fusion is permanent.
// ONE table. Kin and rank only — an office (sheriff, captain, priest) is one person's at a time and keeps merging; an age
// word (old, elder) is not a title. Every word here is also in _NPC_STOP: a title that consolidation does not drop never
// reaches the question. "ser" and "sir" are one word of address (the known-words check folds them).
var _NPC_ASK_TITLES=npcWordTable({king:1,queen:1,prince:1,princess:1,lord:1,lady:1,sir:1,ser:1,dame:1,master:1,mistress:1,
  father:1,mother:1,brother:1,sister:1,husband:1,wife:1});
function _npcAskWord(w){return w==="sir"?"ser":w;}
// The words a record is known by: its key and its aliases on both stores. Null-prototype: names are untrusted keys.
function npcRecordWords(k){
  var m=memory.npcs[k]||{},w=(typeof wsNpcByName==="function")?wsNpcByName(k):null,all=[k].concat(m.aliases||[],(w&&w.aliases)||[]),out=Object.create(null),i,j;
  for(i=0;i<all.length;i++){var ws=npcNameWords(all[i]);for(j=0;j<ws.length;j++)out[_npcAskWord(ws[j])]=1;}
  return out;
}
// #616 shape 3 (owner ruling 2026-10-12): a GENERATION word ("the Younger", "the Elder", "II") says there is another of the name, so
// "Queen Underbough the Younger" beside the bare "Queen Underbough" is another queen of the house, or her: a question, never her by
// the title alone. Read as the set of such words in a name; stripped from a core where the question reads the family name. Single
// letters (v, x) are left out: an initial is not a generation.
var _NPC_GEN_WORDS=npcWordTable({elder:1,eldest:1,older:1,younger:1,youngest:1,senior:1,sr:1,junior:1,jr:1,first:1,second:1,third:1,fourth:1,fifth:1,
  ii:1,iii:1,iv:1,vi:1,vii:1,viii:1,ix:1});
function npcGenWords(name){var ws=npcNameWords(name),out=[],i;for(i=0;i<ws.length;i++)if(_NPC_GEN_WORDS[ws[i]]===1&&out.indexOf(ws[i])<0)out.push(ws[i]);return out.sort().join(" ");}
function _npcNoGen(core){var out=[],i;for(i=0;i<core.length;i++)if(_NPC_GEN_WORDS[core[i]]!==1)out.push(core[i]);return out;}
function _npcCovers(a,b){var i;for(i=0;i<b.length;i++)if(a.indexOf(b[i])<0)return false;return true;}
function _npcSaysTitle(name,t){var nw=npcNameWords(name),i;for(i=0;i<nw.length;i++)if(_npcAskWord(nw[i])===_npcAskWord(t))return true;return false;}
// #616 shape 1 (owner ruling 2026-10-12): a family name of SEVERAL words, as a record's key can show it — one hyphenated word
// ("Queen Underbough-Vane") or a name led by family particles ("Queen Van Helsing", "Lady de la Cruz"). True for a one-word core.
// "Queen Wilhelmina Underbough" is not one: two plain words are a given name and a family name, and the key cannot say otherwise.
var _NPC_FAMILY_PARTICLES=npcWordTable({van:1,von:1,de:1,del:1,della:1,der:1,den:1,di:1,du:1,da:1,dos:1,das:1,la:1,le:1,ter:1,ten:1,mac:1,mc:1,ap:1,zu:1});
function npcFamilyUnit(k,core){
  if(core.length<2)return core.length===1;
  var i,j,raw;for(i=0;i<core.length-1;i++)if(_NPC_FAMILY_PARTICLES[core[i]]!==1)break;
  if(i===core.length-1)return true;
  if(String(k||"").indexOf("-")<0)return false;/* the common case: two plain words, no hyphen — read on every resolve, so no split */
  raw=String(k||"").toLowerCase().replace(/\(.*?\)/g," ").split(/[\s_]+/);
  for(j=0;j<raw.length;j++)if(raw[j].indexOf("-")>=0&&_npcNoGen(npcCoreTokens(raw[j])).join(" ")===core.join(" "))return true;
  return false;
}
// #616 shape 2 (owner's call 2026-10-12, option b): the ORDER of a record's words, read from its registered aliases (both stores).
// A record keyed family-name-first ("Underbough Wilhelmina") does not close with its family word, so the forward question never saw
// "Queen Underbough" beside it. An alias whose distinctive words END with the arrival's and hold more ("Wilhelmina Underbough") is
// the GM's own word for which word is the family name: the forward question reads that alias's words instead. With no such alias
// the key's own words stand, and the bare family-name-first record keeps the pinned fold — "Queen Underbough" beside a bare
// "Underbough Wilhelmina" has exactly the shape of "Princess Wilhelmina" beside "Wilhelmina Underbough", which is her (a recorded limit).
function npcFamilyOrder(k,kF,inF){
  if(!inF.length||(kF.length>inF.length&&kF.slice(kF.length-inF.length).join(" ")===inF.join(" ")))return kF;
  var m=memory.npcs[k]||{},w=(typeof wsNpcByName==="function")?wsNpcByName(k):null,al=(m.aliases||[]).concat((w&&w.aliases)||[]),i,a;
  for(i=0;i<al.length;i++){a=_npcNoGen(npcCoreTokens(al[i]));if(a.length>inF.length&&a.slice(a.length-inF.length).join(" ")===inF.join(" "))return a;}
  return kF;
}
// Pure. "" = no question; otherwise the title that raises it. The name must be BARE — one distinctive word, and it closes a
// candidate that has more (a surname shared with someone who has a given name) — and the title must be one the record is not
// already known by. #504 (acceptance 2026-10-12): the title may stand on EITHER side of the family word — "the Underbough Queen"
// is "Queen Underbough". Every other word of a one-word core is a stop word, so the family word is the only word that can be a
// name; a title written after it used to fuse the queen onto the princess in silence. ("Marla King" never reaches this branch:
// there "marla" is the record's GIVEN name, and it does not close the candidate.)
function npcTitleQuestion(name,k,inCore){
  var kCore=npcCoreTokens(k),inF=_npcNoGen(inCore),kF=_npcNoGen(kCore);
  /* #616 shape 3 (owner ruling 2026-10-12): the record's OWN title with a generation word that one name has and the other lacks —
     "Queen Underbough the Younger", "… the Elder", "… II" beside the bare "Queen Underbough", or the bare name beside a record that
     carries one — is another of the house, or her. The own-title rule of the mirror below reads it as her and folded it in silence
     (and "elder" is a stop word, so "… the Elder" was her exact core); the generation word is asked about first. */
  var gk=npcKeyTitle(k);if(gk&&npcGenWords(name)!==npcGenWords(k)&&_npcSaysTitle(name,gk)&&_npcCovers(inF,kF))return gk;
  /* #504 mirror (owner ruling 2026-10-10): the record on file is the bare titled one and the ARRIVING name carries a given name on the
     same family name with no title of its own — "Wilhelmina Underbough" beside "Queen Underbough" — the same question the other way
     round (the queen by her given name, or her daughter). A name that carries the record's own title ("Queen Wilhelmina Underbough")
     is her, as before; an office title on the record ("Sheriff Hemlock") raises nothing, as before.
     #504 (acceptance 2026-10-12): the family word may stand ANYWHERE among the arrival's distinctive words, not only last —
     "Wilhelmina Underbough, the queen's daughter", "… the Younger", "… II", "… of Elderwood", "Wilhelmina Underbough-Vane",
     "Underbough Wilhelmina". The bare record's one token is a subset of every name that holds it, so in this direction NOT asking
     is the fusion (consolidation has already chosen her); a false question costs one note.
     #616 shape 1 (owner ruling 2026-10-12): the record's family name may be several words — "Wilhelmina Underbough-Vane" beside the
     bare "Queen Underbough-Vane", "Anneke Van Helsing" beside the bare "Queen Van Helsing" (npcKeyTitle reads a hyphenated or
     particle-led family name as the one family word). The arrival holds every word of the record's and more. */
  if(inCore.length>kCore.length&&_npcCovers(inCore,kCore)){var kt=npcKeyTitle(k);if(!kt)return "";var nw=npcNameWords(name),ni;for(ni=0;ni<nw.length;ni++)if(_npcAskWord(nw[ni])===_npcAskWord(kt))return "";return kt;}
  /* Forward. #616 shape 1 (owner ruling 2026-10-12): the family name may be several words — the arrival's distinctive words
     (generation words aside) are a CLOSING RUN of the candidate's, which has more: "Queen Underbough-Vane" beside "Wilhelmina
     Underbough-Vane", "Queen Van Helsing" beside "Anneke Van Helsing". One word closing the candidate is the run of one.
     #616 shape 2: a record keyed family-name-first is read in the order its registered aliases give (npcFamilyOrder). */
  kF=npcFamilyOrder(k,kF,inF);
  if(!inF.length||kF.length<=inF.length||kF.slice(kF.length-inF.length).join(" ")!==inF.join(" "))return "";
  var ws=npcNameWords(name),at=ws.indexOf(inCore[0]),known=npcRecordWords(k),i;
  for(i=0;i<ws.length;i++)if(i!==at&&_NPC_ASK_TITLES[ws[i]]===1&&!known[_npcAskWord(ws[i])])return ws[i];
  return "";
}
// The title a record's own KEY carries ("Queen Underbough" -> "queen"; "Wilhelmina Underbough" -> ""), or "". The shape the
// question files under: one distinctive word with a kin or rank title beside it — on either side, as npcTitleQuestion reads a
// name (#504 acceptance 2026-10-12: a bare record keyed "the Underbough Queen" is the titled record a given name is asked about,
// and the record a later "Queen Underbough" spelling finds).
function npcKeyTitle(k){
  var core=_npcNoGen(npcCoreTokens(k));if(!npcFamilyUnit(k,core))return "";/* #616: the family word may be several ("Queen Underbough-Vane", "Queen Van Helsing") and a generation word is no name ("Queen Underbough the Younger") */
  var ws=npcNameWords(k),at=ws.indexOf(core[0]),i;
  for(i=0;i<ws.length;i++)if(i!==at&&_NPC_ASK_TITLES[ws[i]]===1)return ws[i];
  return "";
}
// A name that names a titled record on file, by the record's own title and surname however the rest is written ("Old Queen
// Underbough", "the Queen Underbough", "Queen_Underbough" name "Queen Underbough"), or null. Exactly one such record, else
// null — never a guess. A record filed under a title is reached this way whether its question is open or settled, so a
// spelling the exact step misses lands on it and not on the person it was split from (the #534 review's second finding).
function npcTitledRecord(name){
  var inCore=npcCoreTokens(name),ws,k,hit=null,n=0,ic,g;
  if(!inCore.length)return null;
  ws=npcNameWords(name);ic=inCore.join(" ");g=npcGenWords(name);
  for(k in memory.npcs){
    if(k===name)continue;
    var t=npcKeyTitle(k);if(!t)continue;
    if(npcCoreTokens(k).join(" ")!==ic||npcGenWords(k)!==g)continue;/* #616: the WHOLE family name ("Queen Underbough" is no spelling of "Queen Underbough-Vane") and the same generation ("Queen Underbough the Elder" is no spelling of "Queen Underbough") */
    var i,has=false;for(i=0;i<ws.length;i++)if(_npcAskWord(ws[i])===_npcAskWord(t)){has=true;break;}
    if(!has)continue;
    n++;if(n>1)return null;hit=k;
  }
  return hit;
}
// THE consolidation scan (one copy — the resolver and the receipt both read it). key = the single candidate nothing
// contradicts; apart = the single candidate a contradiction ruled out. A ruled-out candidate still COUNTS: with two
// people on file the name was ambiguous before #503 and stays ambiguous — the veto never steers a name onto the survivor.
// ask (#504) = the title that makes the single match a question instead of an answer. poss (#616) = the record that only a
// possessor's words pointed at, when nothing else was a candidate (the receipt names it).
function npcConsolidation(name){
  var out={key:null,apart:null,why:"",ask:"",poss:null},inCore=npcCoreTokens(name);
  if(!inCore.length)return out;
  var k,cnt=0,match=null,apart=null,why="",poss=null,inP=npcPossessedCore(name);
  for(k in memory.npcs){
    if(k===name)continue;
    var kCore=npcCoreTokens(k);
    if(!kCore.length)continue;
    var shortT=inCore.length<=kCore.length?inCore:kCore;
    var longT=inCore.length<=kCore.length?kCore:inCore;
    var subset=true,ti;
    for(ti=0;ti<shortT.length;ti++){if(longT.indexOf(shortT[ti])<0){subset=false;break;}}
    if(!subset)continue;
    /* #616 shape 4: the words two names share must reach past a possessor on either side — "Queen Underbough's champion Aldric"
       shares only the possessor's word with "Queen Underbough", so she is no candidate (and the champion's own record is no candidate
       for "Queen Underbough"); "Aldric" is reached. Not a candidate at all, so it does not count toward the one. Two possessives whose
       owned words are all role words ("Tam's mother", "Tam's old mother") are compared as before. */
    var kP=npcPossessedCore(k);
    if(!(inP&&kP&&!inP.length&&!kP.length)&&(!_npcPossReaches(inP,shortT)||!_npcPossReaches(kP,shortT))){if(!poss)poss=k;continue;}
    cnt++;if(cnt>1)break;
    var w=npcKeptApart(name,k,shortT,longT);
    if(w){apart=k;why=w;}else match=k;
  }
  if(cnt===1){out.key=match;out.apart=apart;out.why=why;if(match)out.ask=npcTitleQuestion(inP?npcPossessed(name):name,match,inP||inCore);}
  else if(!cnt)out.poss=poss;
  return out;
}
function _npcPossReaches(p,shared){if(!p)return true;var i;for(i=0;i<shared.length;i++)if(p.indexOf(shared[i])>=0)return true;return false;}
// #504: the title that makes this name a question for the GM, or "". An exact name and a registered alias are answers already.
function npcTitleAsk(name){
  if(!memory.npcs||npcExactKey(name))return "";
  return npcConsolidation(name).ask;
}
// The record a name names EXACTLY, or null: its key, a registered alias (the GM's own word — it outranks every guess), and
// with fold=true either of those up to case and separators ("queen_underbough", "Queen  Underbough"). Never consolidation:
// this is the step an ANSWER to the name-collision note is read with (#534 rule 3 — the same person is said by her exact
// name). The resolver calls it without the fold: its alias scan stays case-sensitive (UA12-T4, a pinned quirk).
function _npcFold(s){return String(s||"").toLowerCase().replace(/[-_\s]+/g," ").trim();}
function npcExactKey(name,fold){
  if(!memory.npcs)return null;
  if(memory.npcs[name])return name;
  var k,i,al;for(k in memory.npcs){al=memory.npcs[k].aliases;if(al&&al.indexOf(name)>=0)return k;}
  if(!fold)return null;
  var f=_npcFold(name);if(!f)return null;
  for(k in memory.npcs){if(_npcFold(k)===f)return k;}/* fold 1: keys up to case and separators ("savah °t85" is "Savah °t85") */
  if(fold===1)return null;
  for(k in memory.npcs){al=memory.npcs[k].aliases||[];for(i=0;i<al.length;i++)if(_npcFold(al[i])===f)return k;}/* fold 2: aliases too — the answer reader only; the resolver's alias scan stays case-sensitive (UA12-T4) */
  return null;
}
// #504: a ° key that is no live record — the provisional was folded or renamed — resolves to where the merge archive says it
// went, and never by consolidation onto the person it was split from (the #534 review's stale-key class: MERGE runs before
// NPC_NOTE in the table, so a note written to the key in the answering reply used to land on the established record). A °
// key the archive has never seen stays its own name (a hallucinated key makes its own record, loudly, rather than anyone's).
function npcFormerKey(name,depth){
  if(!/ °t\d+$/.test(String(name||"")))return null;
  var core=npcCoreTokens(name),k,live=null,n=0;/* "The Savah °t85", "Old Savah °t85": the live ° key with the same words */
  for(k in memory.npcs){if(!/ °t\d+$/.test(k))continue;var kc=npcCoreTokens(k);if(kc.length===core.length&&kc.join(" ")===core.join(" ")){n++;live=k;}}
  if(n===1)return live;
  var a=(typeof memArchive==="function")?memArchive().identityMerges:null,i,cj=core.join(" ");
  if(a){for(i=a.length-1;i>=0;i--){if(!a[i]||a[i].domain!=="npc")continue;var dup=a[i].duplicate;if(dup!==name&&!(/ °t\d+$/.test(dup)&&npcCoreTokens(dup).join(" ")===cj))continue;/* the key itself, or a spelling of it */
    var c=a[i].canonical;if(memory.npcs[c])return c;var own=npcExactKey(c);if(own)return own;var f=(depth||0)<8?npcFormerKey(c,(depth||0)+1):null;return f||name;}}
  return name;
}
// The receipt for a write that the veto turned into a NEW person — "" when the name was simply new. Ask BEFORE the
// record is created (afterwards the name is an exact hit and there is nothing to say).
function npcApartLine(raw){
  if(!memory.npcs||memory.npcs[raw])return "";
  var c=npcConsolidation(raw);
  if(c.poss)return raw+" is not "+c.poss+" (a possessive: it names someone of theirs) — filed as a separate person";/* #616 shape 4 */
  return c.apart?raw+" is not "+c.apart+" ("+c.why+") — filed as a separate person":"";
}
function resolveNpcName(name){
  if(memoryNpcIsPlayer(name))return name;/* The current hero and their aliases never identify an NPC, even by exact registered alias. */
  if(!memory.npcs)return name;
  var own=npcExactKey(name,1);if(own)return own;
  var sheetAlias=identitySheetAliasKey(name);if(sheetAlias)return sheetAlias;/* exact key (up to case and separators) or registered alias — one scan for the resolver and the answer reader (#504) */
  var former=npcFormerKey(name);if(former)return former;/* #504: a folded ° key goes where its merge went, never back onto the person it was split from */
  var titled=npcTitledRecord(name);if(titled)return titled;/* #504: "Old Queen Underbough" names the Queen Underbough on file */
  // Distinctive-token consolidation (bidirectional, honorific/parenthetical-tolerant). The GM freely
  // varies a name across turns — "Morwen" / "Morwen Zethran" / "Morwen (Ammut's wife)", or "Hemlock" /
  // "Sheriff Belor Hemlock" — which otherwise forks one person into several memory.npcs entries. If the
  // incoming name's distinctive tokens are a subset (either direction) of EXACTLY ONE existing entry's,
  // resolve to that entry. The single-candidate guard keeps distinct people who share a token (e.g.
  // sibling surname "Kaijitsu") separate rather than wrongly merging them. #503: and a candidate the
  // name CONTRADICTS (npcKeptApart) is never the answer — the name stays its own. #504: and a candidate
  // the name can only be ASKED about (a kin or rank title on the family name) is not the answer either —
  // the name is its own person until the GM says; the seam that files it asks.
  var c=npcConsolidation(name);
  if(c.ask)return name;
  return c.key||name;
}

// ── #128: deterministic name-variant scan → the #57 merge-confirm channel ──────────────────
// Field case: 61 memory keys for 36 NPCs at t1265 — Hemlock alone under four spellings, each
// with its own split history. The consolidation above only helps an UNREGISTERED incoming name;
// once variant KEYS exist, nothing drained them (the extractor's sameNpc proposals fire rarely).
// This scan proposes containment pairs through the SAME GM-confirmed [NPC_MERGE:] queue —
// it never auto-merges (a wrong merge fuses two real people, UA29's E4 hazard).
//
// Tokenizer note (deliberate): this does NOT reuse npcCoreTokens. That stripper drops role
// nouns (man/woman/stranger/guard…), which is safe for resolve-time consolidation only because
// of its exactly-one-candidate guard on an unregistered name — at PROPOSAL time those words are
// identity-bearing ("The Scarred Man" vs "The Scarred Woman" must never read as equal).
// Here only articles/conjunctions and parenthetical descriptors are identity-neutral.
var _VARIANT_STOP=npcWordTable({the:1,a:1,an:1,of:1,and:1,or:1});
function npcVariantTokens(name){
  var s=String(name||"").toLowerCase().replace(/\(.*?\)/g," ").replace(/[^a-z0-9\s']/g," ");
  var raw=s.split(/\s+/),out=[],i;
  for(i=0;i<raw.length;i++){var w=raw[i].replace(/'s$/,"").replace(/'/g,"");if(w&&!_VARIANT_STOP[w])out.push(w);}
  return out;
}
// Pure pair proposer over a list of names. Rules, conservative by construction:
//   • strict containment (tokens(A) ⊂ tokens(B)) proposes A → the FULLEST superset — but only
//     when every superset of A agrees with it (a bare "Perdrath" matching two different sisters
//     is ambiguous and proposes nothing, loudly);
//   • equal token sets (parenthetical-only variants) propose once, paren-free name as canonical
//     (longer raw name on a tie); two or more equal mates = ambiguous, skip;
//   • a name whose tokens are empty or all-short (<3 chars) proposes nothing.
function npcVariantPairs(names){
  var sets=[],i,j,ti;
  for(i=0;i<names.length;i++){
    var tk=npcVariantTokens(names[i]),set=Object.create(null),n=0,sub=false;/* #533 */
    for(ti=0;ti<tk.length;ti++){if(!set[tk[ti]]){set[tk[ti]]=1;n++;}if(tk[ti].length>=3)sub=true;}
    sets.push({name:names[i],set:set,n:n,ok:n>0&&sub});
  }
  function isSubset(a,b){if(a.n>b.n)return false;var k;for(k in a.set){if(!b.set[k])return false;}return true;}
  var pairs=[];
  for(i=0;i<sets.length;i++){
    var A=sets[i];if(!A.ok)continue;
    var sup=[],eq=[],eqIdx=-1;
    for(j=0;j<sets.length;j++){
      if(i===j)continue;var B=sets[j];if(!B.ok)continue;
      if(A.n<B.n&&isSubset(A,B))sup.push(B);
      else if(A.n===B.n&&isSubset(A,B)){eq.push(B);eqIdx=j;}
    }
    if(sup.length){
      var F=sup[0],si;
      for(si=1;si<sup.length;si++){if(sup[si].n>F.n||(sup[si].n===F.n&&sup[si].name.length>F.name.length))F=sup[si];}
      var amb=false;
      for(si=0;si<sup.length;si++){if(!isSubset(sup[si],F)){amb=true;break;}}
      if(amb){if(typeof console!=="undefined")console.info("[memory] variant scan: \""+A.name+"\" matches multiple distinct fuller names — ambiguous, not proposed (#128)");continue;}
      pairs.push({canonical:F.name,duplicate:A.name});
    }else if(eq.length===1&&i<eqIdx){
      var B2=eq[0],aP=/\(/.test(A.name),bP=/\(/.test(B2.name),canonN,dupN;
      if(aP!==bP){canonN=aP?B2.name:A.name;dupN=aP?A.name:B2.name;}
      else if(A.name.length>=B2.name.length){canonN=A.name;dupN=B2.name;}
      else{canonN=B2.name;dupN=A.name;}
      pairs.push({canonical:canonN,duplicate:dupN});
    }else if(eq.length>1){
      if(typeof console!=="undefined")console.info("[memory] variant scan: \""+A.name+"\" has multiple equal-name mates — ambiguous, not proposed (#128)");
    }
  }
  return pairs;
}
// Shared queue discipline for BOTH producers (the extractor's sameNpc hints and the scan):
// once-per-pair-ever latch (worldState.mergeHintNudged, stamped at nudge-build time) checked in
// both orders, dedupe against the pending queue, then push. Returns true when queued.
function _queueMergeHint(cn,dn){
  if(worldState.mergeHintNudged&&(worldState.mergeHintNudged[cn+"|"+dn]||worldState.mergeHintNudged[dn+"|"+cn]))return false;
  if(!worldState.pendingMergeHints)worldState.pendingMergeHints=[];
  var mi;for(mi=0;mi<worldState.pendingMergeHints.length;mi++){var _h=worldState.pendingMergeHints[mi];if((_h.canonical===cn&&_h.duplicate===dn)||(_h.canonical===dn&&_h.duplicate===cn))return false;}
  worldState.pendingMergeHints.push({canonical:cn,duplicate:dn,turn:worldState.turn});
  return true;
}
// The scan itself — runs from applySummaryExtract (summarize cadence: that's when new keys land
// in bulk, and one nudge per turn drains the queue anyway). Skips alias-linked pairs (already
// one person to every consumer), the player's own name, and both-party pairs; when exactly one
// side is a party member it becomes the canonical so a companion is never absorbed under a
// variant display name (the merge handler carries sheets/portraits either way — this is naming).
function scanNpcNameVariants(){
  if(typeof worldState==="undefined"||!worldState||!memory.npcs)return 0;
  var names=Object.keys(memory.npcs);
  if(names.length<2)return 0;
  var pairs=npcVariantPairs(names),added=0,i;
  var plNm=((worldState.character&&worldState.character.name)||"").toLowerCase();
  for(i=0;i<pairs.length;i++){
    var cn=pairs[i].canonical,dn=pairs[i].duplicate;
    /* #156: provisional identities NEVER enter this queue — "Savah °t1530" token-contains
       "Savah" by construction, so the scan would propose exactly the merge the provisional
       exists to gate, through a channel with no same/distinct fork (dueling nudges). The
       provisional's own nudge (buildProvisionalNudge) owns that decision. */
    if(npcIsProvisional(cn)||npcIsProvisional(dn))continue;
    if(resolveNpcName(cn)===resolveNpcName(dn))continue;
    if(plNm&&(cn.toLowerCase()===plNm||dn.toLowerCase()===plNm))continue;
    var cw=(typeof wsNpcByName==="function")?wsNpcByName(cn):null,dw=(typeof wsNpcByName==="function")?wsNpcByName(dn):null;
    if(cw&&cw.partyMember&&dw&&dw.partyMember)continue;
    if(dw&&dw.partyMember&&!(cw&&cw.partyMember)){var _sw=cn;cn=dn;dn=_sw;}
    if(_queueMergeHint(cn,dn))added++;
  }
  if(added&&typeof console!=="undefined")console.info("[memory] name-variant scan queued "+added+" possible duplicate pair(s) for GM confirmation (#128)");
  return added;
}

// peek=true computes the window WITHOUT advancing memory.nameIdx. buildSysPrompt must use
// peek — a prompt builder that mutates state burns names on every internal call (sheet sync,
// re-roll) and makes the prompt unstable for caching (audit #12). The cursor is advanced
// once per narrative turn in sendAction instead.
function getNameSuggestions(count,peek){
  var firstNames=[],cats=Object.keys(NAMES),k,i;
  for(k=0;k<cats.length;k++){if(cats[k]==="surnames")continue;for(i=0;i<NAMES[cats[k]].length;i++)firstNames.push(NAMES[cats[k]][i]);}
  var surnames=NAMES.surnames||[];
  if(!firstNames.length)return[];
  if(typeof memory.nameIdx!=="number")memory.nameIdx=0;
  // #156 Phase A prevention seam: never serve a candidate sharing a distinctive token with an
  // on-file npc key or alias — the pool itself served "Frizwick Coldwater" with Frizwick in the
  // party, which is how the Savah collision class enters suggestion-shaped. Namespace-scoped to
  // the npc domain only (Sol §6: a person, quest, and spell may all legitimately be called
  // "Hope"; cross-domain token ownership is not identity). Filtered candidates are skipped, not
  // logged — the window scans forward so the GM still gets a full list.
  var onFile=Object.create(null),ok,ti;/* #533 */
  if(memory.npcs){for(k in memory.npcs){
    var kt=npcCoreTokens(k);for(ti=0;ti<kt.length;ti++)onFile[kt[ti]]=1;
    var als=memory.npcs[k].aliases||[],ai;
    for(ai=0;ai<als.length;ai++){var at=npcCoreTokens(als[ai]);for(ti=0;ti<at.length;ti++)onFile[at[ti]]=1;}
  }}
  var result=[],n=count||10,idx=memory.nameIdx,scanned=0,scanCap=n*8;
  while(result.length<n&&scanned<scanCap){
    var first=firstNames[idx%firstNames.length];
    var last=surnames.length?surnames[(idx*7+3)%surnames.length]:"";
    var cand=last?first+" "+last:first;
    idx++;scanned++;
    var ct=npcCoreTokens(cand);ok=true;
    for(ti=0;ti<ct.length;ti++){if(onFile[ct[ti]]){ok=false;break;}}
    if(ok)result.push(cand);
  }
  if(!peek)memory.nameIdx=idx;
  return result;
}
function fileNpcEvent(name,note,turn){name=resolveNpcName(name);if(typeof memoryNpcIsPlayer==="function"&&memoryNpcIsPlayer(name)){if(typeof console!=="undefined")console.warn("[memory] NPC event for the player '"+name+"' refused — player canon stays on the character sheet (#538)");return;}if(!memory.npcs[name])memory.npcs[name]={attitude:"",knowledge:[],events:[],aliases:[]};memory.npcs[name].events.push({turn:turn,note:note});if(memory.npcs[name].events.length>8){var _evD=memory.npcs[name].events.splice(0,memory.npcs[name].events.length-8),_evi;for(_evi=0;_evi<_evD.length;_evi++)memArchive().npcEvents.push({npc:name,note:_evD[_evi].note,turn:_evD[_evi].turn});}/* multi-shrink like the old slice(-8) so an NPC_MERGE overfill converges (audit E50); evicted events archive, never the void (#144A) */}
// #269① (f37): THE one knowledge-filing path — the three exact-indexOf sites (summary extract,
// summary supersede, the NPC_SUPERSEDE tag) each deduped byte-exact only, so the extractor's
// fresh-worded re-statements accumulated as paraphrase twins and every cap-12 admission evicted
// an older UNIQUE fact into the never-injected archive (t2097: eleven NPCs at cap, Morwen 31
// archived facts of churn). A near-dup now FOLDS via the shared feNearDup fingerprint: the
// richer text wins and moves to the tail (freshest — memoryNpcDetail sheds from the head), the
// loser is ARCHIVED with its winner named (a wrong fold on genuinely-distinct facts is therefore
// recoverable, unlike the eviction it replaces), and the fold is loud. preferNew=true is the
// SUPERSESSION mode: the new fact is an explicit truth assertion and always wins — richer-wins
// there would let a verbose stale claim beat the very reveal that retires it.
// Authored scenario directions are not learned beliefs. Separate storage keeps every ordinary
// knowledge writer (supersede, forget, dedupe and caps) out of the authored tier by construction.
function npcAuthoredText(n,field){return (n&&Array.isArray(n.authored)?n.authored:[]).filter(function(a){return a&&a.source==="blueprint"&&(a.field||"notes")===(field||"notes")&&typeof a.text==="string";}).map(function(a){return a.text;}).join("\n");}
function npcAbilityText(n){var text=npcAuthoredText(n,"abilities");return text?"Abilities (GM-only; reveal through play): "+(text.length>2000?text.slice(0,2000)+" …[truncated]":text):"";}
// Mechanics apply at first encounter, before a name can enter recent dialogue. Canonical memory
// owns the names so identity merges cannot leave a second, stale mechanics record.
function buildNpcAbilitiesBlock(){
  var lines=[];Object.keys(memory.npcs||{}).forEach(function(name){if(memoryNpcIsPlayer(name))return;var text=npcAbilityText(memory.npcs[name]);if(text)lines.push("• "+name+": "+text);});
  return lines.length?"AUTHORED NPC ABILITIES (GM-only mechanics, not evidence of presence or a reason to introduce an NPC. Keep undiscovered powers private; describe only effects the hero witnesses):\n"+lines.join("\n")+"\n\n":"";
}
// Mechanics lead so a long dossier cannot spend the sheet generator's entire context budget.
function npcKnowledgeContext(n,opts){return [opts&&opts.omitAbilities?"":npcAbilityText(n),npcSecretText(n),npcAuthoredText(n),(n&&n.knowledge||[]).join("; ")].filter(function(s){return !!s;}).join("\n");}
function validRevealAct(value,acts){return typeof value==="number"&&value%1===0&&value>=1&&value<=(acts||[]).length;}
function fileNpcSecret(n,text,revealAct){
  if(!n||typeof text!=="string"||!text.trim())return false;
  if(!Array.isArray(n.secrets))n.secrets=[];
  for(var i=0;i<n.secrets.length;i++)if(n.secrets[i]&&n.secrets[i].text===text&&n.secrets[i].revealAct===revealAct)return false;
  n.secrets.push({source:"blueprint",text:text,revealAct:revealAct});return true;
}
// Act numbers are one-based and status-owned, like plot armor. Missing/corrupt gates stay closed.
function validCreatureActs(values,acts){
  if(!Array.isArray(values))return false;
  var seen={},i,n;for(i=0;i<values.length;i++){n=values[i];if(!validRevealAct(n,acts)||seen[n])return false;seen[n]=1;}return true;
}
function creatureAvailable(c){
  if(c&&c.availableActs!==undefined){
    var phases=(worldState&&worldState.skeleton&&worldState.skeleton.acts)||[];
    if(c.revealAct!==undefined||!validCreatureActs(c.availableActs,phases)){console.warn("[bestiary] "+c.name+": withheld — availableActs is invalid or conflicts with revealAct");return false;}
    var active=false,last=0,i;for(i=0;i<phases.length;i++){
      if(phases[i].status==="active"){active=true;if(c.availableActs.indexOf(i+1)>=0)return true;}
      if(phases[i].status==="completed")last=i+1;
    }
    return !active&&last>0&&c.availableActs.indexOf(last)>=0;
  }
  if(!c||c.revealAct===undefined)return true;
  var acts=(worldState&&worldState.skeleton&&worldState.skeleton.acts)||[];
  if(!validRevealAct(c.revealAct,acts)){console.warn("[bestiary] "+c.name+": withheld — revealAct does not name a valid skeleton act");return false;}
  var act=acts[c.revealAct-1];return !!act&&(act.status==="active"||act.status==="completed");
}
function npcSecretText(n){
  var acts=(worldState&&worldState.skeleton&&worldState.skeleton.acts)||[],out=[],secrets=(n&&Array.isArray(n.secrets))?n.secrets:[];
  for(var i=0;i<secrets.length;i++){
    var s=secrets[i];if(!s||s.source!=="blueprint"||typeof s.text!=="string")continue;
    if(!validRevealAct(s.revealAct,acts)){console.warn("[memory] authored secret withheld: revealAct does not name a valid skeleton act");continue;}
    var a=acts[s.revealAct-1];if(a&&(a.status==="active"||a.status==="completed"))out.push(s.text);
  }
  return out.length?"Authored secret (act gate open; stage its discovery in the fiction): "+out.join("\n"):"";
}
// A blueprint has one secret slot per NPC. A merged dossier exports at its latest gate,
// never an earlier one; the live save retains the independent gates without flattening.
function npcSecretExport(n){
  var secrets=(n&&Array.isArray(n.secrets))?n.secrets:[],texts=[],gate=0,bad=false;
  for(var i=0;i<secrets.length;i++){
    var s=secrets[i];if(!s||s.source!=="blueprint"||typeof s.text!=="string")continue;
    texts.push(s.text);if(!validRevealAct(s.revealAct,(worldState.skeleton||{}).acts))bad=true;else gate=Math.max(gate,s.revealAct);
  }
  return texts.length?{secret:texts.join("\n"),revealAct:bad?null:gate}:null;
}
function fileNpcAuthored(n,text,field){
  if(field!==undefined&&field!=="notes"&&field!=="abilities"){console.warn("[memory] refused unsupported authored NPC field: "+field);return false;}
  if(!n||typeof text!=="string"||!text||field==="abilities"&&!text.trim())return false;
  if(!Array.isArray(n.authored))n.authored=[];
  for(var i=0;i<n.authored.length;i++)if(n.authored[i].source==="blueprint"&&(n.authored[i].field||"notes")===(field||"notes")&&n.authored[i].text===text)return false;
  var entry={source:"blueprint",text:text};if(field==="abilities")entry.field=field;n.authored.push(entry);
  if(field!=="abilities"&&n.knowledge)n.knowledge=n.knowledge.filter(function(k){return k!==text;});
  return true;
}
function authoredSupersede(n,oldText){
  var text=[npcAuthoredText(n),npcAuthoredText(n,"abilities")].join("\n");return !!text.trim()&&text.toLowerCase().indexOf(String(oldText).toLowerCase())>=0;
}
function fileNpcKnowledge(name,fact,turn,preferNew){
  name=resolveNpcName(name);
  var f=String(fact==null?"":fact);if(!f)return false;
  if(!memory.npcs[name])memory.npcs[name]={attitude:"",knowledge:[],events:[],aliases:[]};
  var n=memory.npcs[name];if(!n.knowledge)n.knowledge=[];
  if((n.authored||[]).some(function(a){return a.text===f;}))return true;
  if(n.knowledge.indexOf(f)>=0)return true;/* exact re-statement: already on file */
  var i;
  for(i=0;i<n.knowledge.length;i++){
    var ex=String(n.knowledge[i]);
    if(feNearDup(f,ex,feSharedNames(f,ex,[name].concat(n.aliases||[])))){/* M1 */
      var win=preferNew?f:(f.length>ex.length?f:ex),lose=(win===f)?ex:f;
      n.knowledge.splice(i,1);
      memArchive().npcKnowledge.push({npc:name,fact:lose,turn:turn,foldedInto:win.slice(0,200)});
      n.knowledge.push(win);
      if(typeof console!=="undefined")console.info("[memory] knowledge fold on "+name+": \""+lose.slice(0,80)+"\" ⇒ kept "+(preferNew?"superseding":"richer")+" \""+win.slice(0,80)+"\" (loser archived)");
      return true;
    }
  }
  n.knowledge.push(f);
  while(n.knowledge.length>12)memArchive().npcKnowledge.push({npc:name,fact:n.knowledge.shift(),turn:turn});/* #144A: evict to archive, never the void */
  return true;
}
/* audit 2026-09-18 C3: ONE node factory. Thirteen hand-rolled node literals in three shapes were the reason a merge dropped
   floor plans and a split dropped owners — every minting site now calls this, and every field a node can carry is named
   ONCE in NODE_CARRY_FIELDS with its fold policy (read by locFoldNodeRecords and locSplit in identity.js). */
function newMapNode(firstVisit,parent,extra){
  var n={firstVisit:(firstVisit===undefined?null:firstVisit),visits:0,description:null,parent:parent||null,npcs:[],items:[],size:null,travelMins:null},k;
  if(extra)ownAssign(n,extra);
  return n;
}
/* The optional fields a node may carry beyond the factory base, with how a MERGE folds the duplicate's value into the
   canonical: "canon-wins" keeps the canonical's value and takes the duplicate's only when the canonical has none;
   "union-by-item" concatenates array rows deduped by lowercase .item (cap optional); "concat" appends (cap optional);
   "newer" keeps whichever has the larger .t; "or" is a boolean OR. A SPLIT deep-copies these to the primary successor, or
   to every successor when a field declares split:"all". Adding a node field = one row here. (owner, exits, stateNotes, guestbook, npcs, items and soundscape keep
   their older, more specific fold logic in locFoldNodeRecords.) */
var NODE_CARRY_FIELDS=[
  {k:"blueprintSeeded",fold:"or",split:"all"},
  {k:"layout",fold:"canon-wins"},{k:"kind",fold:"canon-wins"},{k:"endpoints",fold:"canon-wins"},{k:"hours",fold:"canon-wins"},{k:"resident",fold:"canon-wins"},{k:"design",fold:"canon-wins"},
  {k:"keeper",fold:"canon-wins"},/* #481 B4: a shop's keeper of record ([SHOP_KEEPER:]) */
  {k:"wares",fold:"union-by-item"},{k:"wanted",fold:"union-by-item",cap:(typeof WANTED_CAP!=="undefined")?WANTED_CAP:4},
  {k:"mentions",fold:"concat",cap:8},{k:"mementos",fold:"concat"},{k:"wall",fold:"concat"},
  {k:"waresNone",fold:"newer"},{k:"hoursNone",fold:"newer"},
  {k:"shop",fold:"or"},{k:"hall",fold:"or"}
];
/* memory.locations[k].visited was write-only and grew one integer per arrival forever (audit C4); node.visits carries the
   count the engine uses, so the list is bounded to the newest VISITED_CAP turns. */
var VISITED_CAP=50;
/* Every parser-created place participates in arrival provenance, even when metadata creates it before movement. */
function ensureMapNode(key,turn,parent){
  if(typeof locResolve==="function")key=locResolve(key);
  if(!memory.map)memory.map={nodes:keyedDict(),edges:[],lastArrivalFrom:null};
  if(!memory.map.nodes[key]){memory.map.nodes[key]=newMapNode(turn,parent);if(typeof _exitNoteCreated==="function")_exitNoteCreated(key);}
  return memory.map.nodes[key];
}
function fileLocation(loc,note,turn,from){/* #481 A4: `from` = where this move left from (the walker chains a reply's moves); absent = the live pointer */
  if(typeof locResolve==="function")loc=locResolve(loc);/* #156B: a merged/aliased name lands on the canonical node — a tombstoned key must never re-mint (guarded: identity.js loads later; some dev tools load memory.js alone) */
  // Legacy locations index
  if(!memory.locations[loc])memory.locations[loc]={visited:[],notes:[]};
  if(!memory.locations[loc].visited)memory.locations[loc].visited=[];// blueprint-seeded entries lacked this (audit #8)
  memory.locations[loc].visited.push(turn);
  if(memory.locations[loc].visited.length>VISITED_CAP)memory.locations[loc].visited.splice(0,memory.locations[loc].visited.length-VISITED_CAP);/* audit C4: bounded */
  if(note){memory.locations[loc].notes.push(note);if(memory.locations[loc].notes.length>5)memory.locations[loc].notes.shift();}
  // Map node
  if(!memory.map)memory.map={nodes:keyedDict(),edges:[],lastArrivalFrom:null};
  ensureMapNode(loc,turn,null);
  memory.map.nodes[loc].visits++;memory.map.nodes[loc].lastVisit=turn;/* audit C11: the world filer stamps recency like the sub-location filer */
  guestbookNoteArrival(loc,turn);/* #173: QUEUED during a parse, committed post-handler (amendment ③) — the attendance snapshot must see same-response split/rejoin state settled */
  // Edge + arrival tracking
  var prev=(from!=null)?from:(worldState&&worldState.world?worldState.world.location:null);
  /* audit 2026-11-19, M6: the place left is resolved like the place reached — a pointer that still held an alias recorded a
     second edge for a pair already joined, and an edge from a place to itself (mapEdgeAdd). */
  if(prev&&prev!==loc){
    memory.map.lastArrivalFrom=prev;
    mapEdgeAdd(prev,loc,turn);
  }
}
/* The ONE writer of a map edge (audit M6, and the review of d15eac92: PARTY_SPLIT had a second, raw comparison). Both
   ends are resolved, and so is every stored end they are compared with; a place is never joined to itself. Returns
   true when an edge was added. */
function mapEdgeAdd(from,to,turn){
  var _lr=(typeof locResolve==="function")?locResolve:function(x){return x;},i;
  if(!from||!to||!memory.map)return false;
  from=_lr(from);to=_lr(to);if(from===to)return false;
  for(i=0;i<memory.map.edges.length;i++){var e=memory.map.edges[i],a=_lr(e.from),b=_lr(e.to);if((a===from&&b===to)||(a===to&&b===from))return false;}
  memory.map.edges.push({from:from,to:to,turn:turn});return true;
}
function fileSubLocation(name,turn,inWorld){/* #481 A4: `inWorld` = the world this arrival happened under (a sub named before a world move belongs to the OLD world) */
  if(!memory.map)memory.map={nodes:keyedDict(),edges:[],lastArrivalFrom:null};
  var parent=(inWorld!=null)?inWorld:(worldState&&worldState.world?worldState.world.location:null);if(!parent)return;
  if(typeof locResolve==="function")parent=locResolve(parent);/* #156B: compose under the CANONICAL parent — a stale world pointer (older-device blob) must not mint children under a tombstoned key */
  var key=parent+"|"+name;
  /* #481 A1/A5: a name the resolver knows (a passed-through "The Village Hall", a case twin such as "Wyla Ashvane's Shop")
     lands on the existing node instead of minting a twin; a canonical house the story names is minted WITH its owner */
  var _rp=(typeof resolvePlaceName==="function")?resolvePlaceName(name,parent):null;
  if(_rp){key=_rp.key;if(_rp.via==="house"&&!memory.map.nodes[key]&&typeof villageHouseEnsure==="function")villageHouseEnsure(_rp.owner,parent);}
  if(typeof locResolve==="function")key=locResolve(key);/* the composed sub key may itself be merged */
  /* #529: on a repaired map the real place can keep an old key prefix ("Sandpoint Town|Cathedral" under the merged "Sandpoint").
     The pointer the party carries is world|leaf, so every later read through currentNodeKey would name a twin that is no
     place. The arrival registers world|leaf as the real key's ALIAS, so the pointer, a placed item, a state note and the geo
     block all land on the one node. (Last week's engine put everything on the twin — wrong but consistent.) */
  var _composed=parent+"|"+name;if(key!==_composed&&!memory.map.nodes[_composed]&&typeof locAliasRegister==="function"&&typeof locResolve==="function"&&locResolve(_composed)!==key)locAliasRegister(key,_composed,null);
  ensureMapNode(key,turn,parent);
  memory.map.nodes[key].visits++;memory.map.nodes[key].lastVisit=turn;// stamp recency so buildGeoBlock keeps a re-visited sub-location listed (audit E53)
  guestbookNoteArrival(key,turn);/* #173: same post-handler commit as the world arrival */
}
/* #408 ①: THE ROOM GRAPH — a place's layout as rooms and how they connect, no coordinates (owner ruling 2026-09-14).
   node.layout = {rooms:[{name,size,features,to:[room|"outside"…]}], by:"gm"|"player", turn}. GM filings are WRITE-ONCE
   (the player's design form is the authority and the only editor after that; ③'s voice gate is a later slice). Every
   refusal is LOUD — returns {ok:false,reason} and the caller logs it; nothing half-files. Pure over the node. */
var LAYOUT_SIZES=["tiny","small","medium","large"],LAYOUT_MAX_ROOMS=12;
/* ONE validator for both writers — the GM's tag (parseLayout) and the player's form (layoutSetByPlayer). Returns
   {ok,rooms} with normalised copies, or {ok:false,reason}. */
function validateLayoutRooms(input){
  var rooms=[],names=keyedDict(),i,j;
  if(!input||!input.length)return {ok:false,reason:"no rooms"};
  for(i=0;i<input.length;i++){
    var r=input[i]||{},nm=String(r.name==null?"":r.name).trim(),sz=String(r.size==null?"":r.size).trim().toLowerCase(),feat=String(r.features==null?"":r.features).trim().slice(0,120);
    var to=(Object.prototype.toString.call(r.to)==="[object Array]"?r.to:String(r.to==null?"":r.to).split(",")).map(function(s){return String(s==null?"":s).trim();}).filter(Boolean);
    if(!nm)return {ok:false,reason:"a room has no name"};
    if(LAYOUT_SIZES.indexOf(sz)<0)return {ok:false,reason:"'"+nm+"' size '"+(r.size==null?"":r.size)+"' is not one of "+LAYOUT_SIZES.join("/")};
    if(!to.length)return {ok:false,reason:"'"+nm+"' connects to nothing — name a room or 'outside'"};
    if(names[nm.toLowerCase()])return {ok:false,reason:"room '"+nm+"' is listed twice"};
    names[nm.toLowerCase()]=1;rooms.push({name:nm.slice(0,40),size:sz,features:feat,to:to});
  }
  if(rooms.length>LAYOUT_MAX_ROOMS)return {ok:false,reason:"more than "+LAYOUT_MAX_ROOMS+" rooms"};
  for(i=0;i<rooms.length;i++)for(j=0;j<rooms[i].to.length;j++){var t=rooms[i].to[j].toLowerCase();if(t!=="outside"&&!names[t])return {ok:false,reason:"'"+rooms[i].name+"' opens onto '"+rooms[i].to[j]+"', which is not a listed room (or 'outside')"};}
  return {ok:true,rooms:rooms};
}
function parseLayout(body){
  var parts=String(body==null?"":body).split(";"),rooms=[],i;
  for(i=0;i<parts.length;i++){
    var p=parts[i].trim();if(!p)continue;
    var f=p.split("|").map(function(s){return s.trim();});
    if(f.length<4)return {ok:false,reason:"room '"+p.slice(0,40)+"' needs name|size|features|connections"};
    rooms.push({name:f[0],size:f[1],features:f[2],to:f.slice(3).join("|")});
  }
  return validateLayoutRooms(rooms);
}
/* #408 ⑥ (owner ruling 3: the FORM is the authority): the player's record REPLACES whatever is there, stamps by:"player",
   and from then on a GM [LAYOUT:] is refused by fileLayout's write-once rule. Same validator, same loud refusal. */
function layoutSetByPlayer(key,rooms){
  if(typeof memory==="undefined"||!memory||!memory.map||!key)return {ok:false,reason:"no map"};
  var rk=(typeof locResolve==="function")?locResolve(key):key,node=memory.map.nodes[rk];if(!node)return {ok:false,reason:"no such place on the map",key:rk};
  var v=validateLayoutRooms(rooms);if(!v.ok){if(typeof console!=="undefined")console.warn("[layout] the design form was refused at "+rk+": "+v.reason+" — nothing changed (#408)");return {ok:false,reason:v.reason,key:rk};}
  node.layout={rooms:v.rooms,by:"player",turn:(typeof worldState!=="undefined"&&worldState)?worldState.turn:0};
  return {ok:true,key:rk,rooms:v.rooms.length};
}
/* #408 ④⑥: pin a stash row to a room from the form (or clear it with null). The name is NEVER touched; a room off the
   record refuses loudly; an item not in the stash refuses. */
function stashSetRoom(key,itemName,room){
  if(typeof memory==="undefined"||!memory||!memory.map||!key)return {ok:false,reason:"no map"};
  var rk=(typeof locResolve==="function")?locResolve(key):key,node=memory.map.nodes[rk];if(!node||!node.items)return {ok:false,reason:"no such place on the map",key:rk};
  var nm=String(itemName==null?"":itemName).toLowerCase(),row=null,i;for(i=0;i<node.items.length;i++)if(String(node.items[i].name).toLowerCase()===nm&&!node.items[i].taken&&(node.items[i].qty===undefined||node.items[i].qty>0)){row=node.items[i];break;}
  if(!row){if(typeof console!=="undefined")console.warn("[stash] room not set — '"+itemName+"' is not in the stash at "+rk+" (#408)");return {ok:false,reason:"'"+itemName+"' is not in this stash",key:rk};}
  var txt=(room==null||String(room).trim()==="")?null:String(room).trim().slice(0,80);
  if(txt&&node.layout&&node.layout.rooms){var rn=txt.split(",")[0].trim().toLowerCase();if(!node.layout.rooms.some(function(r){return String(r.name).toLowerCase()===rn;})){var why="'"+rn+"' is not a room on the record ("+node.layout.rooms.map(function(r){return r.name;}).join(", ")+")";if(typeof console!=="undefined")console.warn("[stash] room refused for '"+row.name+"' at "+rk+": "+why+" — nothing changed (#408)");return {ok:false,reason:why,key:rk};}}
  if(txt)row.room=txt;else delete row.room;
  return {ok:true,key:rk,name:row.name,room:txt};
}
function fileLayout(body,turn,by,playerText){
  if(!memory.map||!worldState||!worldState.world)return {ok:false,reason:"no map"};
  var key=currentNodeKey();if(typeof locResolve==="function")key=locResolve(key);
  var node=memory.map.nodes[key];if(!node)return {ok:false,reason:"no such place on the map",key:key};
  var p=parseLayout(body);if(!p.ok)return {ok:false,reason:p.reason,key:key};
  if(node.layout&&(by||"gm")==="gm"){
    if(node.layout.by!=="player")return {ok:false,reason:"a layout is already on record here (write-once — the design form edits it)",key:key};
    /* #408 ③ THE VOICE GATE (owner ruling 3): on the HERO's OWN house the GM may change the player's record, but the
       engine applies it only where the PLAYER's own last action named every room the filing adds, changes or removes.
       The GM can never redecorate unasked; a room that holds a pinned item cannot be removed. */
    var hero=worldState.character&&worldState.character.name;
    if(!node.owner||!hero||node.owner!==hero)return {ok:false,reason:"this house has the player's own design on record; only its owner's design form changes it",key:key};
    var said=String(playerText==null?"":playerText).toLowerCase(),oldRooms=node.layout.rooms,i,byName=keyedDict();
    for(i=0;i<oldRooms.length;i++)byName[oldRooms[i].name.toLowerCase()]=oldRooms[i];
    var named=function(nm){return said.indexOf(String(nm).toLowerCase())>=0;};
    var newNames=keyedDict();for(i=0;i<p.rooms.length;i++)newNames[p.rooms[i].name.toLowerCase()]=1;
    /* a connection that vanishes only because its room is being removed is judged with the removal, not as a change to the room that lost it */
    var liveTo=function(to){return to.filter(function(t){var l=String(t).toLowerCase();return l==="outside"||newNames[l];}).join(",").toLowerCase();};
    for(i=0;i<p.rooms.length;i++){var nr=p.rooms[i],or=byName[nr.name.toLowerCase()];
      var changed=!or||or.size!==nr.size||or.features!==nr.features||liveTo(or.to)!==liveTo(nr.to);
      if(changed&&!named(nr.name))return {ok:false,reason:"the player's design has '"+(or?nr.name+"' unchanged; a change to it":"no '"+nr.name+"'; adding it")+" needs the player to name that room in their own action",key:key};}
    for(i=0;i<oldRooms.length;i++){var on=oldRooms[i].name;if(newNames[on.toLowerCase()])continue;
      if(!named(on))return {ok:false,reason:"removing '"+on+"' needs the player to name that room in their own action",key:key};
      var pinned=(node.items||[]).filter(function(it){return it.room&&!it.taken&&(it.qty===undefined||it.qty>0)&&String(it.room).split(",")[0].trim().toLowerCase()===on.toLowerCase();});
      if(pinned.length)return {ok:false,reason:"'"+on+"' cannot be removed — "+pinned.map(function(it){return it.name;}).join(", ")+" "+(pinned.length>1?"sit":"sits")+" there; move them first",key:key};}
    node.layout={rooms:p.rooms,by:"player",turn:node.layout.turn,voiced:turn};
    return {ok:true,key:key,rooms:p.rooms.length,voiced:true};
  }
  node.layout={rooms:p.rooms,by:by||"gm",turn:turn};
  return {ok:true,key:key,rooms:p.rooms.length};
}
/* #415: THE NARRATED DOOR — a way the GM described that has no place on record (owner rulings 2026-09-15/16; the
   review is audits/REVIEW_415_exit_tag.md). Filed write-once on the CURRENT node as node.exits[] ({name,note?,turn});
   waysFromHere paints it unexplored; resolveExitsAfterMove REMOVES it when a sibling place of that name exists or when
   the party's first entry into a NEW sibling place follows the player taking the door by name. Refused loud: a floor
   plan on record (the plan is its door record), a name that is already a filed sibling place (already a way), the
   sixth open exit (EXIT_CAP). A duplicate name is a benign skip. The note is DISPLAY only — never branched on. */
var EXIT_CAP=5;
var _exitCreated=null;/* keys minted between exitBeginResponse() and resolveExitsAfterMove() — a module var, never on the map */
function exitBeginResponse(){_exitCreated=[];}
function _exitNoteCreated(key){if(_exitCreated)_exitCreated.push(key);}
function exitNameKey(s){return String(s==null?"":s).trim().toLowerCase().replace(/^(?:the|a|an)\s+/,"").replace(/\s+/g," ");}
function _exitR(k){return (typeof locResolve==="function")?locResolve(k):k;}
function _exitLeaf(k){if(typeof locDisplayLeaf==="function")return locDisplayLeaf(k);var s=String(k),p=s.lastIndexOf("|");return p<0?s:s.slice(p+1);}
/* the places an exit from nodeKey could lead to, as display leaves: a sub-location's siblings under its parent; a world
   node's children AND its edge neighbours. Every one of them is a way already. */
function exitSiblingPlaces(nodeKey){
  var nodes=memory.map.nodes,node=nodes[nodeKey],out=[],k,i;if(!node)return out;
  var parent=node.parent?_exitR(node.parent):nodeKey;
  for(k in nodes){var n=nodes[k];if(!n||!n.parent)continue;var rk=_exitR(k);if(rk!==k||rk===nodeKey)continue;if(_exitR(n.parent)!==parent)continue;if(typeof moduleMapNodeHidden==="function"&&moduleMapNodeHidden(k))continue;/* #806, review finding 1 */out.push(_exitLeaf(k));}
  if(!node.parent)for(i=0;i<memory.map.edges.length;i++){var e=memory.map.edges[i],ef=_exitR(e.from),et=_exitR(e.to);if(ef===et)continue;var o=ef===nodeKey?et:(et===nodeKey?ef:null);if(o)out.push(_exitLeaf(o));}
  return out;
}
function fileExit(name,note,turn,at){
  if(!memory.map||!worldState||!worldState.world||!worldState.world.location)return {ok:false,code:"no_map",reason:"no map"};
  var key=_exitR(at&&at.key?at.key:currentNodeKey()),node=memory.map.nodes[key];if(!node)return {ok:false,code:"no_place",reason:"no such place on the map",key:key};
  var nm=String(name==null?"":name).trim().replace(/\s+/g," ");if(!nm)return {ok:false,code:"invalid",reason:"an exit needs a name",key:key};
  if(node.layout)return {ok:false,code:"layout",reason:"this place has a floor plan on record; the plan is its door record",key:key};
  var nk=exitNameKey(nm),sibs=exitSiblingPlaces(key),i;
  if(exitNameKey(_exitLeaf(key))===nk)return {ok:false,code:"self",reason:"an exit cannot lead to the place itself",key:key};
  for(i=0;i<sibs.length;i++)if(exitNameKey(sibs[i])===nk)return {ok:false,code:"known",reason:"'"+sibs[i]+"' is already a place on record here — it is a way already",key:key};
  /* #693: in a mapped campaign a room's leaf carries its building, so the door's name is compared through the ONE resolver at the party's position */
  var _xr=(typeof resolvePlaceName==="function")?resolvePlaceName(nm,at&&at.world?at.world:worldState.world.location,{sub:at?at.sub||null:worldState.world.sublocation||null}):null;
  if(typeof placeResolvedByMap==="function"&&placeResolvedByMap(_xr)){
    if(_exitR(_xr.key)===key)return {ok:false,code:"self",reason:"an exit cannot lead to the place itself",key:key};
    if(memory.map.nodes[_exitR(_xr.key)])return {ok:false,code:"known",reason:"'"+_exitLeaf(_xr.key)+"' is already a place on record here — it is a way already",key:key};}
  var open=node.exits||[];
  for(i=0;i<open.length;i++)if(exitNameKey(open[i].name)===nk)return {ok:true,dup:true,key:key,name:open[i].name,open:open.length};
  if(open.length>=EXIT_CAP)return {ok:false,code:"capacity",reason:"the cap of "+EXIT_CAP+" open ways here is reached; one must be taken before another is filed",key:key};
  var ex={name:nm,turn:turn},nt=String(note==null?"":note).trim();if(nt)ex.note=nt;
  node.exits=open;open.push(ex);
  return {ok:true,key:key,name:nm,open:open.length};
}
/* Runs at the parser's post-handler seam (the #173 pattern) because the LOCATION/SUBLOCATION handlers overwrite the
   party's position before their filers run, and the doors live on the node the party LEFT (R.departKey, captured at
   parse start). Two triggers, checked in order per door: NAME — a sibling place now matches the door's name; TAKEN —
   the player's own last action named the door AND a NEW sibling place (or, from a world node, a new world node on a
   road from here) was minted this parse. Anything else leaves the door listed: it is still untaken. */
function resolveExitsAfterMove(R){
  var created=_exitCreated||[];_exitCreated=null;
  if(!memory.map||!R||!R.departKey)return;
  var dk=_exitR(R.departKey),node=memory.map.nodes[dk];if(!node||!node.exits||!node.exits.length)return;
  var said=" "+String((typeof lastAction==="string")?lastAction:"").toLowerCase().replace(/[^a-z0-9' ]+/g," ").replace(/\s+/g," ")+" ",parent=node.parent?_exitR(node.parent):dk;/* the same substring evidence the #408 voice gate uses; the door's leading article is not required ("Follow the path…" takes "a path into the woods") */
  var sibs=exitSiblingPlaces(dk),keep=[],i,j;
  var road=function(a,b){var e,k;for(k=0;k<memory.map.edges.length;k++){e=memory.map.edges[k];var ef=_exitR(e.from),et=_exitR(e.to);if((ef===a&&et===b)||(ef===b&&et===a))return true;}return false;};
  var _xw=node.parent?parent:dk,_xs=node.parent?_exitLeaf(dk):null;/* #693: the departed node's position, for the resolver */
  for(i=0;i<node.exits.length;i++){var ex=node.exits[i],nk=exitNameKey(ex.name),hit=null;
    for(j=0;j<sibs.length;j++)if(exitNameKey(sibs[j])===nk){hit=sibs[j];break;}
    /* #693: a room filed under its building ("The Old Ram — Kitchen") matches no bare leaf — the door's name is read through the ONE resolver from the node the party left */
    if(!hit&&typeof resolvePlaceName==="function"&&typeof placeResolvedByMap==="function"){var _xr=resolvePlaceName(ex.name,_xw,{sub:_xs});if(placeResolvedByMap(_xr)&&_exitR(_xr.key)!==dk&&memory.map.nodes[_exitR(_xr.key)])hit=_exitLeaf(_xr.key);}
    if(!hit&&created.length&&said.indexOf(" "+nk+" ")>=0){
      for(j=0;j<created.length;j++){var ck=_exitR(created[j]),cn=memory.map.nodes[ck];if(!cn||ck===dk)continue;
        if(cn.parent&&_exitR(cn.parent)===parent){hit=_exitLeaf(ck);break;}
        if(!cn.parent&&!node.parent&&road(dk,ck)){hit=_exitLeaf(ck);break;}}
    }
    if(hit)R.muts.push("Exit resolved: "+ex.name+" → "+hit);else keep.push(ex);
  }
  if(keep.length)node.exits=keep;else delete node.exits;
}
function fileLocationDesc(desc,at){/* #512: `at` = the reply's place where the tag happened ({key}); absent = the live pointer */
  if(!memory.map||!worldState||!worldState.world)return;
  var key=(at&&at.key)?at.key:currentNodeKey();/* UA9 */
  if(typeof locResolve==="function")key=locResolve(key);/* #156B */
  if(!memory.map.nodes[key])return;
  if(!memory.map.nodes[key].description)memory.map.nodes[key].description=desc;
}
// #105 (B17): append-only per-node STATE-CHANGE record — what the story has durably DONE to a
// place, kept separate from the immutable first-visit description (write-once stays sacred; a
// mutate-in-place channel here would reopen description drift). Near-duplicate notes REFRESH in
// place instead of twinning (the #29 futureEvents lesson), with the richer text winning; the cap
// evicts the oldest loudly — newest state is the truest state, and every surviving note rides
// the prompt every turn, so the record must compress. Creates the node if the location was never
// formally filed — a note that silently vanished would be this feature failing its own defect.
// #303 — WANTS & ECONOMY on the map. Wares and wants live on the WORLD node; expiry is by the
// campaign clock (WARES_RESTOCK_DAYS), never by turn count. No ledger: an expired ware simply
// stops being served and the market ask fires again.
function _waresWorldNode(turn,atWorld){
  if(!worldState||!worldState.world||!worldState.world.location)return null;
  if(!memory.map)memory.map={nodes:keyedDict(),edges:[],lastArrivalFrom:null};
  var key=atWorld||worldState.world.location;if(typeof locResolve==="function")key=locResolve(key);
  if(!memory.map.nodes[key])memory.map.nodes[key]=newMapNode(turn,null);
  return memory.map.nodes[key];
}
/* #6 F2: WHERE wares file. The adventure keeps the settlement (world) node; a kind with waresPerShop (the village) files on
   the shop sub-location the hero stands in and on nothing else — outside a shop there is no node to file on, and the
   handler refuses by name. isShopNode (helpers.js) decides shop-ness from the kind's data. */
function waresNodeFor(turn,at){/* #481 A4: `at` = the reply's place where the tag happened ({key, world}); absent = the live pointer */
  if(typeof kindDef==="function"&&kindDef().waresPerShop){
    if(!worldState||!worldState.world||!worldState.world.location||!memory||!memory.map)return null;
    var key=(at&&at.key)?at.key:((typeof currentNodeKey==="function")?currentNodeKey():null);if(!key)return null;
    if(typeof locResolve==="function")key=locResolve(key);
    var node=memory.map.nodes[key];
    return (node&&typeof isShopNode==="function"&&isShopNode(key,node))?node:null;
  }
  return _waresWorldNode(turn,at&&at.world);
}
function waresCapFor(node){var tier=(typeof waresSizeTier==="function")?waresSizeTier(node&&node.size):null;var caps=(typeof WARES_CAP_BY_SIZE!=="undefined")?WARES_CAP_BY_SIZE:{small:2,medium:4,large:6,vast:10,unknown:2};return caps[tier||"unknown"]||caps.unknown;}
/* `out` (optional, #6 F2/F4): the caller's receipt — out.evicted = names dropped by the cap, out.pinned = {from,to} when the
   kind pins the price to canon, out.anchored = the first quote kept on a re-statement. */
function fileWare(item,price,note,turn,out,at){
  var node=waresNodeFor(turn,at);if(!node)return null;
  var it=String(item||"").trim(),pr=String(price||"").trim();if(!it||!pr)return null;
  /* #517 (b): a count baked into the ware's name ("Arrow x20") is the BUNDLE the price buys — the ware is "Arrow" and the price is
     per 20; a price that already says "per N" keeps its own N. The counter used to sell "Arrow x20" as a one-unit ware: each unit
     bought landed twenty arrows (the stored grammar decodes the name), so a full bundle was 400 arrows for 1 gp. */
  var _wq=(typeof _qtyParse==="function")?_qtyParse(it):{base:it,n:1};if(_wq.n>1){it=_wq.base;var _wpc=(typeof parseCoin==="function")?parseCoin(pr):null;if(_wpc&&_wpc.unit&&_wpc.per===1)pr=pr+" per "+_wq.n;}
  if(!node.wares)node.wares=[];delete node.waresNone;
  var now=(typeof clockNow==="function")?clockNow():0,low=itemKey(it),i,row=null;/* #599 (b3): wares key through the one item key (§4.5) */
  for(i=0;i<node.wares.length;i++)if(itemKey(node.wares[i].item)===low){row=node.wares.splice(i,1)[0];break;}/* a re-stated ware refreshes, never twins */
  var prior=row?row.price:null,def=(typeof kindDef==="function")?kindDef():null;
  if(def&&def.pinPrices){/* #6 F4: canon pins the price; without canon the first quote anchors */
    var _pc=(typeof itemLookup==="function")?itemLookup(it):null,_pg=(typeof itemValueCp==="function")?itemValueCp(_pc):null;
    if(_pg!=null){var _pinTo=String(_pc.value).trim(),_qg=itemValueCp({value:pr});if(out&&(_qg==null||_qg!==_pg))out.pinned={from:pr,to:_pinTo};pr=_pinTo;}/* #481 D5: canon's own words ("5 sp", "1 gp per 20"), compared by the unit price (#598: copper) */
    else if(prior&&prior!==pr){if(out)out.anchored={kept:prior,quoted:pr};pr=prior;}
  }
  if(!row)row={item:it};row.item=it;row.price=pr;row.note=String(note||"").trim().slice(0,120);row.t=turn;row.min=now;
  var _wc=(typeof parseCoin==="function")?parseCoin(pr):null;row.cp=(_wc&&_wc.unit)?_wc.cp:null;row.per=_wc?_wc.per:1;/* #598: parsed ONCE here — the counter reads cp/per, never the words */
  row.at=(worldState&&worldState.world&&worldState.world.sublocation)||null;/* where it was filed — the shop, when the GM answered from inside one (offer rule below) */
  node.wares.push(row);
  var cap=(def&&def.waresPerShop&&typeof WARES_CAP_SHOP==="number")?WARES_CAP_SHOP:waresCapFor(node);
  while(node.wares.length>cap){var gone=node.wares.shift();if(out){if(!out.evicted)out.evicted=[];out.evicted.push(gone.item);}if(typeof console!=="undefined")console.warn("[wares] "+gone.item+" dropped — "+((def&&def.waresPerShop)?"this shop's shelf holds "+cap+" wares (#6 F2)":"the market here holds "+cap+" wares ("+(node.size||"unsized")+" place, #303)"));}
  return row;
}
function fileWaresNone(turn,at){var node=waresNodeFor(turn,at);if(!node)return false;node.waresNone={t:turn,min:(typeof clockNow==="function")?clockNow():0};node.wares=[];return true;}
// The wares actually IN FRONT of the party (owner report 2026-09-03: the fourth button offered "Buy the
// Fine spiced wine" in a lift terminal because the settlement's record was read as the scene). A live
// ware is offered here when its note names a PRESENT NPC (the seller is in the scene), or its note
// names the sub-location the party stands in (the shop is the place), or it was filed from the very
// sub-location the party stands in. The settlement record itself stays with the GM; this is the
// player-facing affordance rule. `presentNames` = the scene manifest's npcs.
function waresOfferedHere(node,presentNames){
  var live=nodeWaresLive(node);if(!live.length)return [];
  var sub=(typeof worldState!=="undefined"&&worldState&&worldState.world&&worldState.world.sublocation)||null,names=presentNames||[],out=[],i,j;
  for(i=0;i<live.length;i++){var w=live[i],note=String(w.note||""),ok=false;
    if(sub&&w.at&&String(w.at).toLowerCase()===String(sub).toLowerCase())ok=true;
    if(!ok&&sub&&note&&typeof nameContains==="function"&&nameContains(note,sub))ok=true;
    for(j=0;j<names.length&&!ok;j++)if(note&&typeof nameContains==="function"&&nameContains(note,String(names[j])))ok=true;
    if(ok)out.push(w);}
  return out;
}
function nodeWaresLive(node){
  if(!node||!node.wares||!node.wares.length)return [];
  var now=(typeof clockNow==="function")?clockNow():0,win=((typeof WARES_RESTOCK_DAYS!=="undefined")?WARES_RESTOCK_DAYS:7)*((typeof MIN_PER_DAY!=="undefined")?MIN_PER_DAY:1440);
  return node.wares.filter(function(w){if(w.cp===undefined){var c=(typeof parseCoin==="function")?parseCoin(w.price):null;w.cp=(c&&c.unit)?c.cp:null;w.per=c?c.per:1;}/* #598: a row filed before copper is parsed ONCE here and keeps it */return typeof w.min!=="number"||now-w.min<win;});
}
/* #481 D4 (audit 2026-09-29, ruled): a want lives on the clock like a ware (the same restock window) and RETIRES when met.
   Every reader of a node's wants goes through nodeWantedLive — the geo block, the counter and the fourth-button rungs — so
   an expired or met want is never served again. Stored rows are not pruned here (the fold and the cap own storage). */
function nodeWantedLive(node){
  if(!node||!node.wanted||!node.wanted.length)return [];
  var now=(typeof clockNow==="function")?clockNow():0,win=((typeof WARES_RESTOCK_DAYS!=="undefined")?WARES_RESTOCK_DAYS:7)*((typeof MIN_PER_DAY!=="undefined")?MIN_PER_DAY:1440);
  return node.wanted.filter(function(w){if(w.cp===undefined){var c=(typeof parseCoin==="function")?parseCoin(w.offer):null;w.cp=(c&&c.unit)?c.unitCp:null;w.per=(c&&c.unit)?c.per:1;}/* #598; #517 (c): a row filed before the bundle reads per 1 */return typeof w.min!=="number"||now-w.min<win;});
}
/* The node whose wants a place sees — the read-only twin of waresNodeFor (the shop in a waresPerShop kind, else the
   settlement); it never mints. `at` = {key, world} from R.placeAt, absent = the live pointer. */
function wantedNodeAt(at){
  if(typeof memory==="undefined"||!memory||!memory.map||!worldState||!worldState.world)return null;
  var key;
  if(typeof kindDef==="function"&&kindDef().waresPerShop){key=(at&&at.key)?at.key:((typeof currentNodeKey==="function")?currentNodeKey():null);if(!key)return null;if(typeof locResolve==="function")key=locResolve(key);var n=memory.map.nodes[key];return (n&&typeof isShopNode==="function"&&isShopNode(key,n))?n:null;}
  key=(at&&at.world)?at.world:worldState.world.location;if(!key)return null;if(typeof locResolve==="function")key=locResolve(key);return memory.map.nodes[key]||null;
}
/* #577 (verification 2026-10-08): a want's IDENTITY is the one item key of its own name — fileWanted refreshes a re-stated want by
   this key, so no two wants on a node share it. The counter records it on the row it prices (shopTradeCatalog → r.want.key), the
   plan carries it on the sale line (shopTradePlan → line.wantKey) and the ledger retires exactly that want (ledgerApply). It used to
   be lost between the price and the retirement: with a plain "Warded ring" at 40 gp and "Warded ring (silver)" at 60 gp, one offer
   was paid and the FIRST want with the same base was retired, so the unpaid offer vanished and the paid one stayed payable. */
function wantedKey(w){return itemKey(String(w&&w.item!=null?w.item:""));}
/* #577: THE want match — the counter's price and every retirement read this one rule. A COUNT-FREE item name meets, in order: the
   want for exactly this item (its own key); the want for the plain item ("Warded ring (cracked)" meets "Warded ring" whichever was
   filed first); NEVER a want with its own qualifier (owner ruling 2026-10-11, ONE-WAY — "Warded ring" meets "Warded ring", not "Warded ring (silver)"; the pack rule inside itemKey and the clause-free base still serve the item side (#599 b3, §2.2: the tag grammar decodes a count,
   itemBaseKey projects the clause and applies the pack rule, so "Wolf pelts" meets "Wolf pelt" and "Signet ring (from Hemlock)"
   meets "Signet ring"). Pure; null = no want.
   #577 (acceptance 2026-10-12, probes 8 and 9) — two more readings of the SAME item, never a looser want. The ranks are now 4 the
   item as written, 3 the item without its provenance clause, 2 the plain want:
   · rank 3, the item without its trailing provenance clause (itemClauseFree, inventory.js): "Warded ring (silver) — taken from the
     crypt" is the silver ring and meets the (silver) want; under the old two ranks it met no want at all (its exact key carries the
     clause, its base drops the qualifier with it).
   · both readings compare through wantedMatchKey, the pack rule applied to the STEM before a qualifier: "Wolf pelts (prime)"
     meets "Wolf pelt (prime)" as "Wolf pelts" meets "Wolf pelt" (itemKey drops only a trailing "s", which a qualifier hides).
   A want's identity stays wantedKey (itemKey of its name) — the filer's refresh, the counter's allowance and every retirement key
   through it; wantedMatchKey only reads names for this match. ONE-WAY holds: both readings keep the item's own qualifier, so a
   plain item still never meets a qualified want. */
function wantedMatchKey(name){var k=itemKey(name),p=k.indexOf("(");return p>0?k.slice(0,p).replace(/\s+$/,"").replace(/s$/,"")+" "+k.slice(p):k;}
function wantedFor(live,name){
  var k=itemKey(name),b=itemBaseKey(name),best=null,rank=0,i,r,wk;
  var km=wantedMatchKey(name),cm=wantedMatchKey(itemClauseFree(name)),wm;/* #577 acceptance 2026-10-12: the item as written, then without its provenance clause */
  for(i=0;i<(live||[]).length;i++){wk=wantedKey(live[i]);wm=wantedMatchKey(live[i].item);r=wk===k||wm===km?4:wm===cm?3:wk===b?2:0;if(r>rank){best=live[i];rank=r;}}/* #577 (owner ruling 2026-10-11, ONE-WAY): no same-base rank — a plain item never meets a want with its own qualifier */
  return best;
}
/* #591: what a want pays for `n` units, in copper — the offer as written (parseCoin: "40 gp" × n; a bundle, "1 gp per 5", by its
   share), or null for an offer in words, which no payment can be matched against.
   #577/#591 (acceptance 2026-10-12, probes 6 and 31): THE ONE PAYMENT RULE — the counter's sale line and row amount
   (shopTradePlan, shopLedgerRows) and the GM's settle (wantedSaleSettle, once per want per tag block) all price through here:
   the offer's own bundle copper times n over the bundle, rounded ONCE. A whole bundle pays exactly the offer ("1 gp per 3":
   three arrows pay 1 gp — the counter used to pay 3 × the stored unit 33 cp = 9 sp 9 cp, and three separate loss tags were
   priced 33 cp each); a partial bundle pays its share of the offer, rounded to the copper (two of "1 gp per 3" pay 67 cp,
   three of "1 gp per 5" pay 6 sp) — the GM path's rule and the counter's buy side since #598. */
function wantedPayCp(w,n){
  if(!w||w.cp==null)return null;var oc=parseCoin(w.offer);
  return (oc&&oc.unit)?Math.round(oc.cp*n/Math.max(1,oc.per)):w.cp*n;
}
/* A met want leaves the list, at the place `at`. #577: `key` = the identity of the want the sale was PRICED at — only that want
   retires, and a key no live want carries retires nothing (the paid offer is gone; a same-base neighbour never retires in its
   place). Without a key (a caller that priced nothing) the want `item` meets by wantedFor. Returns the row, or null. */
function retireWantedAt(at,item,key){
  var node=wantedNodeAt(at);if(!node)return null;
  var live=nodeWantedLive(node),w=null,i;
  if(key!=null){for(i=0;i<live.length;i++){if(wantedKey(live[i])===key){w=live[i];break;}}}
  else w=wantedFor(live,_qtyParse(String(item==null?"":item)).base);
  if(!w)return null;var ix=node.wanted.indexOf(w);if(ix>=0)node.wanted.splice(ix,1);return w;
}
/* #591 (acceptance 2026-10-12, probe 30): the GM path's settle retires the exact want ROW it matched from the live list its loss
   saw, and can put it back when a later handler of the same reply voids the loss (a gift to nobody, a refused placement — the
   unit went back in the pack, so nothing was sold). retireWantedRow returns the row's stored index, or -1 when it is no longer
   stored (a same-reply [WANTED:] re-stated it). restoreWantedRow puts it back at that index — unless a want with its identity is
   stored again (the re-statement stands), and says false then. */
function retireWantedRow(node,w){var ix=(node&&node.wanted)?node.wanted.indexOf(w):-1;if(ix>=0)node.wanted.splice(ix,1);return ix;}
function restoreWantedRow(node,w,ix){
  if(!node||!w||ix<0)return false;if(!node.wanted)node.wanted=[];
  var k=wantedKey(w),i;for(i=0;i<node.wanted.length;i++)if(wantedKey(node.wanted[i])===k)return false;
  node.wanted.splice(Math.min(ix,node.wanted.length),0,w);return true;
}
function fileWanted(item,offer,by,turn,at){
  var node=waresNodeFor(turn,at);if(!node)return null;
  var it=String(item||"").trim();if(!it)return null;
  if(!node.wanted)node.wanted=[];
  var low=itemKey(it),i;for(i=0;i<node.wanted.length;i++)if(itemKey(node.wanted[i].item)===low){node.wanted.splice(i,1);break;}/* #599 (b3): a re-stated want refreshes by the one item key (§4.5) */
  var _oc=(typeof parseCoin==="function")?parseCoin(offer):null;
  var row={item:it,offer:String(offer||"").trim().slice(0,120),cp:(_oc&&_oc.unit)?_oc.unitCp:null,/* #598: the offer in copper, once; null = in words */per:(_oc&&_oc.unit)?_oc.per:1,/* #517 (c): "1 gp per 5" buys FIVE at 2 sp each — the bundle is the want's allowance */by:String(by||"").trim().slice(0,60),t:turn,min:(typeof clockNow==="function")?clockNow():0};
  node.wanted.push(row);var cap=(typeof WANTED_CAP!=="undefined")?WANTED_CAP:4;fileWanted.lastEvicted=[];
  /* audit C8: the one eviction in the map tier that said nothing — a standing offer dropped with zero trace. Loud now:
     the console names it and the handler reads fileWanted.lastEvicted for the mutation log. */
  while(node.wanted.length>cap){var _wev=node.wanted.shift();fileWanted.lastEvicted.push(_wev.item);if(typeof console!=="undefined")console.warn("[wanted] cap "+cap+" reached — oldest want evicted: \""+_wev.item+"\""+(_wev.by?" (by "+_wev.by+")":""));}
  return row;
}
function fileLocationState(note,turn,at){/* #481 A4: `at` = the reply's place where the tag happened */
  if(!worldState||!worldState.world)return false;
  if(!memory.map)memory.map={nodes:keyedDict(),edges:[],lastArrivalFrom:null};
  var key=(at&&at.key)?at.key:currentNodeKey();/* sublocation-aware, same grain as LOCATION_ITEM/LOCATION_SIZE */
  if(typeof locResolve==="function")key=locResolve(key);/* #156B */
  var txt=String(note==null?"":note).trim();if(!txt)return false;
  if(txt.length>200){console.warn("[map] LOCATION_STATE note clamped to 200 chars: \""+txt.slice(0,60)+"…\"");txt=txt.slice(0,200);}
  if(!memory.map.nodes[key]){/* a composite key minted here is a child of the CURRENT world node by construction (currentNodeKey composed it under the canonical world) — the parent is the live pointer, never the key's punctuation */
    var _lsParent=(key.indexOf("|")>=0)?((at&&at.world)?at.world:((typeof locResolve==="function")?locResolve(worldState.world.location):worldState.world.location)):null;
    memory.map.nodes[key]=newMapNode(turn,_lsParent);}
  var node=memory.map.nodes[key];
  if(!node.stateNotes)node.stateNotes=[];
  var norm=txt.toLowerCase(),i;
  for(i=0;i<node.stateNotes.length;i++){
    var ex=String(node.stateNotes[i].n||"").toLowerCase();
    if(ex.indexOf(norm)>=0||norm.indexOf(ex)>=0){/* containment either way = the same change re-stated */
      var ref=node.stateNotes.splice(i,1)[0];
      if(norm.length>ex.length)ref.n=txt;/* the richer statement wins */
      ref.t=turn;node.stateNotes.push(ref);return true;
    }
  }
  node.stateNotes.push({n:txt,t:turn});
  if(node.stateNotes.length>LOC_STATE_CAP){var ev=node.stateNotes.shift();memArchive().locationStates.push({node:key,note:ev.n,turn:ev.t});console.warn("[map] "+key+" state notes over cap ("+LOC_STATE_CAP+") — evicted oldest: \""+ev.n+"\" (archived, #149 — the prompt promises a durable change record)");}
  return true;
}
/* #6 phase E (2026-09-12): the stash core. `place` (the tag's third operand) names the node the item files to — a
   resident's house or a shop under the current settlement — so an item goes where the story SAYS, not where the hero
   stands. Returns a status ({ok,key,qty} or {ok:false,reason}) so the handler can refuse LOUDLY: a placement at a
   missing node was a silent drop before, in every kind. In a kind with stashQuantities (the village) rows carry qty +
   provenance (placed turn, by whom, the clock) and two same-named items stay two; the adventure keeps its toggle rows
   byte-identical (no qty field ever appears on an adventure save). */
function fileLocationItem(name,action,turn,place,room,at,plannedItems){
  if(!memory.map||!worldState||!worldState.world)return {ok:false,reason:"no map"};
  var key=(at&&at.key)?at.key:currentNodeKey();/* UA9; #481 A4: `at` = the reply's place where the tag happened */
  if(place){/* #481 A1: the place operand goes through the SAME resolver as the arrival, so every name that walks in also files items; null keeps the loud refusal (#6 E3) */
    var _pw=(at&&at.world)?at.world:((typeof locResolve==="function")?locResolve(worldState.world.location):worldState.world.location);
    var _rp=(typeof resolvePlaceName==="function")?resolvePlaceName(String(place).trim(),_pw,(at&&at.sub!==undefined)?{sub:at.sub,carried:at.carried}:((at&&at.key)?undefined:{sub:(worldState.world&&worldState.world.sublocation)||null})):null;/* #693: where the tag stands (a same-world footer's carried building included), so a room's own name means THIS building's room; a caller outside the parser reads the live pointer */
    key=_rp?_rp.key:_pw+"|"+String(place).trim();/* audit C10: compose under the CANONICAL world */
  }
  if(typeof locResolve==="function")key=locResolve(key);/* #156B */
  var node=memory.map.nodes[key];
  if(!node)return {ok:false,reason:"no such place on the map",key:key};
  var items=node.items,idx=-1,i;
  if(plannedItems)items=plannedItems;
  var qtyMode=!!(typeof kindDef==="function"&&kindDef().stashQuantities);
  /* #481 D2: ONE stash identity (stashKey); in a stash kind the row stores the BASE name and the tag's count ("Hemp rope x2" is
     one row of two, never a row literally named "Hemp rope x2"). Adventure toggle rows keep the name as given (byte-identical). */
  var _sk=(typeof stashKey==="function")?stashKey(name):String(name).toLowerCase(),_sq=(at&&typeof at.units==="number"&&at.units>=1)?{base:String(name).trim(),n:Math.floor(at.units)}:((qtyMode&&typeof _qtyParse==="function")?_qtyParse(name):{base:name,n:1});/* #599 (c): a caller that KNOWS the count passes at.units (the ledger, the undo); only a tag parses " xN" */
  if(qtyMode)name=_sq.base;
  for(i=0;i<items.length;i++){if(((typeof stashKey==="function")?stashKey(items[i].name):items[i].name.toLowerCase())===_sk){idx=i;break;}}
  var hero=(worldState.character&&worldState.character.name)||null,now=(typeof clockNow==="function")?clockNow():0;
  if(action==="placed"){
    /* #408 ④: a placement may PIN the row to a room ("main room, on the mantle") — an ADDITIVE field on the same row.
       The row's name is never touched by a placement (owner rule 2026-09-14: "Cleaver" stays "Cleaver"). Where the node
       has a layout on record, the part before the first comma must name a listed room, else the room is refused LOUDLY
       and the placement still lands roomless; without a record the text is kept as given. */
    var roomTxt=(room==null)?null:String(room).trim().slice(0,80),roomWhy=null;
    if(roomTxt&&node.layout&&node.layout.rooms){var rn=roomTxt.split(",")[0].trim().toLowerCase();if(!node.layout.rooms.some(function(r){return String(r.name).toLowerCase()===rn;})){roomWhy="'"+rn+"' is not a room on the record ("+node.layout.rooms.map(function(r){return r.name;}).join(", ")+")";roomTxt=null;}}
    if(roomWhy&&typeof console!=="undefined")console.warn("[stash] room refused for '"+name+"' at "+key+": "+roomWhy+" — the placement lands without a room (#408)");
    var res;
    if(qtyMode){
      if(idx>=0){var row=items[idx];if(row.taken||row.qty===0){row.taken=false;row.qty=_sq.n;}else row.qty=(row.qty||1)+_sq.n;row.placed=turn;row.by=hero;row.min=now;if(roomTxt)row.room=roomTxt;res={ok:true,key:key,qty:row.qty};}/* #481 D2: the tag's count */
      else{var nr={name:name,placed:turn,taken:false,qty:_sq.n,by:hero,min:now};if(roomTxt)nr.room=roomTxt;items.push(nr);res={ok:true,key:key,qty:_sq.n};}
    }else{
      var _was=idx>=0&&!items[idx].taken;/* #481 D1: a toggle row already lying here moves nothing — the record must not claim a move */
      if(idx>=0){items[idx].taken=false;if(roomTxt)items[idx].room=roomTxt;} // returned — toggle back
      else{var nr2={name:name,placed:turn,taken:false};if(roomTxt)nr2.room=roomTxt;items.push(nr2);}
      res={ok:true,key:key};if(_was)res.noop=true;
    }
    if(roomWhy)res.roomRefused=roomWhy;
    return res;
  }
  if(action==="taken"){
    if(idx<0)return {ok:false,reason:"not on record here",key:key};
    if(qtyMode){var r2=items[idx],_tn=Math.min(_sq.n,r2.qty||1);r2.qty=(r2.qty||1)-_tn;if(r2.qty<=0){r2.taken=true;r2.qty=0;}return {ok:true,key:key,qty:r2.qty,n:_tn};}/* #481 D2: a counted take moves n units */
    if(items[idx].taken)return {ok:true,key:key,noop:true};/* #481 D1: already gone — nothing moved */
    items[idx].taken=true;return {ok:true,key:key};
  }
  return {ok:false,reason:"unknown action",key:key};
}
/* #481 D9 + D1 (audit 2026-09-29, Fable-approved): THE item-move record — one ring, worldState.stashMoves, of what actually
   moved between a pack and a place: {name, units, action, key, by, pack:{name,units}|null, turn, grp[, at]}. Written by
   LOCATION_ITEM and the auto-take path for the GM's reply, and by ledgerApply (game.js) for the counter and the chest (#597);
   never by the undo. One applyMuts call is ONE group,
   and units of one item in a group fold into one entry (a ledger plan of N units is ONE move). Two consumers: the Car Mode
   undo reverses the tail group (D1), and a library refresh re-applies the moves a library copy never saw (D9). Only where
   the kind populates from the library does an entry carry the wall clock `at`, and the actor's sheet the mark
   stashMarks[journalId] of the latest move it reflects — so any export of that sheet says which moves it already holds.
   Capped; evicting a clocked entry is loud (a refresh from a copy that never saw it can no longer re-apply it). */
var STASH_MOVES_CAP=200;
/* A journal is independent of its storage slot. Legacy copies use their original slot as the shared provenance;
   born-new journals have unique ids even when a caller reuses a slot. The legacy alias never follows later rekeys. */
function stashJournalRefuse(reason){
  if(typeof console!=="undefined")console.warn("[stash] "+reason);
  if(typeof showToast==="function")showToast("Stash history: "+reason);
  throw new Error(reason);
}
function stashJournalEnsure(ws,create){
  if(!ws||typeof CAMPAIGN_KINDS==="undefined"||!CAMPAIGN_KINDS[ws.kind]||!CAMPAIGN_KINDS[ws.kind].populateFromLibrary)return false;
  if(ws.stashJournal!==undefined){
    if(!ws.stashJournal||typeof ws.stashJournal!=="object"||Array.isArray(ws.stashJournal)||typeof ws.stashJournal.id!=="string"||!ws.stashJournal.id||("legacyKey" in ws.stashJournal&&typeof ws.stashJournal.legacyKey!=="string"))stashJournalRefuse("Invalid stash journal provenance — refusing to replace its identity");
    return false;
  }
  var legacy=ws.campId||"local",sheets=[ws.character],ns=ws.npcs||[],ring=ws.stashMoves||[],i,s,marks,hasLegacy=false;
  for(i=0;i<ns.length;i++)if(ns[i]&&ns[i].charSheet)sheets.push(ns[i].charSheet);
  for(i=0;i<ring.length;i++)if(ring[i]&&typeof ring[i].at==="number")hasLegacy=true;
  for(i=0;i<sheets.length;i++){s=sheets[i];marks=s&&s.stashMarks;if(marks&&Object.prototype.hasOwnProperty.call(marks,legacy))hasLegacy=true;}
  if(!hasLegacy&&!create)return false;
  var id=hasLegacy?"stash:legacy:"+legacy:"stash:new:"+Date.now().toString(36)+":"+Math.random().toString(36).slice(2)+":"+Math.random().toString(36).slice(2);
  var journal={id:id};if(hasLegacy)journal.legacyKey=legacy;
  if(hasLegacy)for(i=0;i<sheets.length;i++){s=sheets[i];marks=s&&s.stashMarks;if(marks&&Object.prototype.hasOwnProperty.call(marks,legacy)&&!Object.prototype.hasOwnProperty.call(marks,id))marks[id]=marks[legacy];}
  ws.stashJournal=journal;
  return true;
}
function stashMarkKey(){stashJournalEnsure(worldState,true);return worldState&&worldState.stashJournal?worldState.stashJournal.id:null;}
/* The incoming copy is authority for what it already reflects. A stable mark, including zero, outranks its legacy alias. */
function stashCopyMark(sheet){
  stashJournalEnsure(worldState,false);
  var journal=worldState&&worldState.stashJournal,marks=sheet&&sheet.stashMarks,key;
  if(!journal||!marks)return null;
  if(Object.prototype.hasOwnProperty.call(marks,journal.id))key=journal.id;
  else if(journal.legacyKey&&Object.prototype.hasOwnProperty.call(marks,journal.legacyKey))key=journal.legacyKey;
  else return null;
  if(typeof marks[key]!=="number"||!isFinite(marks[key])||marks[key]<0)stashJournalRefuse("Invalid stash mark for "+(sheet.name||"character")+" — refusing to replay moves");
  return marks[key];
}
function stashActorSheet(name){
  if(!worldState||!name)return null;if(worldState.character&&worldState.character.name===name)return worldState.character;
  var n=(typeof wsNpcByName==="function")?wsNpcByName(name):null;return (n&&n.charSheet)||null;
}
function stashMoveRecord(R,mv){
  if(!worldState||!R||!mv)return null;
  return stashRecordReceipt(R,mv);
}
function stashRecordReceipt(R,mv){
  if(typeof kindDef==="function"&&kindDef().populateFromLibrary)stashJournalEnsure(worldState,true);
  var ring=worldState.stashMoves||(worldState.stashMoves=[]),tail=ring[ring.length-1],pk=mv.pack||null,by=mv.by||null;
  if(!R.moveGrp)R.moveGrp=(tail?(tail.grp||0):0)+1;
  var e=null;
  if(tail&&tail.grp===R.moveGrp&&tail.name===mv.name&&tail.uuid===mv.uuid&&tail.action===mv.action&&tail.key===mv.key&&tail.by===by&&(!tail.pack)===(!pk)&&(!pk||tail.pack.name===pk.name)){
    e=tail;e.units+=mv.units;if(pk)e.pack.units+=pk.units;}
  else{e={name:mv.name,units:mv.units,action:mv.action,key:mv.key,by:by,pack:pk?{name:pk.name,units:pk.units}:null,turn:R.turn,grp:R.moveGrp};
    if(mv.uuid)e.uuid=mv.uuid;
    if(typeof kindDef==="function"&&kindDef().populateFromLibrary)e.at=Date.now();
    ring.push(e);}
  if(e.at&&by){var sh=stashActorSheet(by);if(sh){if(!sh.stashMarks)sh.stashMarks=keyedDict();sh.stashMarks[stashMarkKey()]=e.at;}}
  while(ring.length>STASH_MOVES_CAP){var ev=ring.shift(),msg="[stash] move record full ("+STASH_MOVES_CAP+") — evicted "+ev.action+" "+ev.name+" x"+ev.units+" at "+ev.key+" (t"+ev.turn+")";
    if(typeof console!=="undefined"){if(ev.at)console.warn(msg+"; a library refresh from a copy that never saw it can no longer re-apply it (#481 D9)");else console.info(msg);}}
  return e;
}
/* #6 E5: the auto-take path is GATED in the village — a house's stash releases an item only to its owner; from another
   resident's house the stash keeps it and the caller says whose house it is. Returns null (nothing matched), {taken},
   or {kept,owner}. The adventure path is unchanged: the first untaken match is marked taken. */
/* #481 D2 (audit 2026-09-29, Fable-approved): legacy "…xN" stash rows heal to the base name with the count folded in, and
   fold into an existing row of the same identity. Only rows that CARRY a qty field (the stash kinds) are touched; an
   adventure toggle row never has one, so adventure saves stay byte-identical. Idempotent; loud once. Returns rows healed. */
function healStashRows(){
  if(typeof memory==="undefined"||!memory||!memory.map||!memory.map.nodes||typeof _qtyParse!=="function"||typeof stashKey!=="function")return 0;
  var healed=0,ks=Object.keys(memory.map.nodes),i,j,x;
  for(i=0;i<ks.length;i++){var node=memory.map.nodes[ks[i]];if(!node||!Array.isArray(node.items)||!node.items.length)continue;
    var renamed=0;
    for(j=0;j<node.items.length;j++){var it=node.items[j];if(!it||typeof it.qty!=="number"||typeof it.name!=="string")continue;
      var q=_qtyParse(it.name);if(q.base===it.name)continue;
      it.qty=(it.taken||it.qty===0)?0:(it.qty||1)*q.n;it.name=q.base;if(it.qty>0)it.taken=false;renamed++;}
    if(!renamed)continue;
    healed+=renamed;
    var kept=[];
    for(j=0;j<node.items.length;j++){var r=node.items[j];
      if(!r||typeof r.qty!=="number"){kept.push(r);continue;}
      var k=stashKey(r.name),into=null;
      for(x=0;x<kept.length;x++)if(kept[x]&&typeof kept[x].qty==="number"&&stashKey(kept[x].name)===k){into=kept[x];break;}
      if(!into){kept.push(r);continue;}
      var add=(r.taken||r.qty===0)?0:r.qty;if(add>0){into.qty=((into.taken||into.qty===0)?0:into.qty)+add;into.taken=false;}}
    node.items=kept;
  }
  if(healed&&typeof console!=="undefined")console.warn("[stash] healed "+healed+" legacy '…xN' stash row(s) into base-name rows with counts (#481 D2)");
  return healed;
}
/* #481 A3 (owner ruling 2026-09-29, Fable-approved): the household counts as the owner's hand. At a house the HERO owns,
   the hero and every living, unsplit party member (the ones who live there with them) may take from the chest; at another
   resident's house only that owner takes (unchanged). actor defaults to the hero. */
function stashHandAllowed(node,actor){
  if(!node||!node.owner)return true;
  var hero=(worldState&&worldState.character&&worldState.character.name)||null,who=actor||hero;
  if(node.owner===who)return true;
  if(node.owner!==hero)return false;
  var n=(typeof wsNpcByName==="function")?wsNpcByName(who):null;
  return !!(n&&n.partyMember&&!(typeof npcIsDead==="function"&&npcIsDead(n))&&!(n.charSheet&&n.charSheet.splitLoc&&n.charSheet.splitLoc.location));
}
function autoTakeLocationItem(itemName,actor,units,atKey){
  if(!memory.map||!worldState||!worldState.world)return null;
  var key=atKey||currentNodeKey();/* UA9; #481 A4: the reply's place where the gain happened */
  if(typeof locResolve==="function")key=locResolve(key);/* #156B */
  var node=memory.map.nodes[key];if(!node)return null;
  var qtyMode=!!(typeof kindDef==="function"&&kindDef().stashQuantities),i;
  var _tk=(typeof stashKey==="function")?stashKey(itemName):String(itemName).toLowerCase(),_un=Math.max(1,units|0);/* #481 D2: one identity; a take moves n units */
  for(i=0;i<node.items.length;i++){var it=node.items[i];if(((typeof stashKey==="function")?stashKey(it.name):it.name.toLowerCase())!==_tk||it.taken||it.qty===0)continue;
    if(qtyMode&&node.owner&&!stashHandAllowed(node,actor))return {kept:true,owner:node.owner,name:it.name};/* #481 A3 */
    if(qtyMode){var _got=Math.min(_un,it.qty||1);it.qty=(it.qty||1)-_got;if(it.qty<=0){it.taken=true;it.qty=0;}return {taken:true,name:it.name,n:_got,key:key};}
    it.taken=true;return {taken:true,name:it.name,key:key};}/* #481 D9/D1: the node rides the result, for the move record */
  return null;
}
/* #518 ⑰: READ-ONLY — the name of an untaken row of this item lying at the node (the auto-take's own node and identity rule), or
   null. ITEM_GAINED asks it when a same-block take covered the gain and the auto-take was skipped, so the skip is said only when
   a unit was actually left lying. Moves nothing. */
function locationItemLying(itemName,atKey){
  if(!memory.map||!worldState||!worldState.world)return null;
  var key=atKey||currentNodeKey();if(typeof locResolve==="function")key=locResolve(key);
  var node=memory.map.nodes[key],_tk=stashKey(itemName),i;if(!node||!node.items)return null;
  for(i=0;i<node.items.length;i++){var it=node.items[i];if(!it.taken&&it.qty!==0&&stashKey(it.name)===_tk)return it.name;}
  return null;
}
/* ═══ #194: the presence split — mapNpcLocation is DELETED, its two conflated jobs separated ═══
   A mention must never teleport a character (owner fixed point 1, ruled 2026-08-17): measured at
   t1903, the mention channel had made 37 of 39 living NPCs killable by bare name — statusTurn/
   lastSeenAt/guestbook were all mention-fed. The [NPC:] handler now calls ONLY the register half;
   presence is DERIVED from writers the GM already operates truthfully for its own reasons
   ([SAY:] 88-95% of live responses, combat tags, party arrivals, [SCENE_CAST:]) via
   derivePresenceFromResponse (identity.js) at the post-handler seam. No heuristic, no timer —
   the teleport is impossible by construction. Design of record:
   DOC/Research/presence_panel_2026-08-17.md. */
function npcRegisterMention(name){
  /* Registration half: everything true of a DISCUSSED character — display association for the
     map viewer / repair census (amendment ⑦: nothing authoritative reads node.npcs) plus a
     lastMentioned turn scalar. Deliberately NOTHING place-shaped on the character record: a
     mention carries no location fact. */
  if(!memory.map||!worldState||!worldState.world)return;
  name=resolveNpcName(name);
  var key=currentNodeKey();/* UA9 */
  if(typeof locResolve==="function")key=locResolve(key);/* #156B */
  if(memory.npcs[name])memory.npcs[name].lastMentioned=(typeof worldState.turn==="number")?worldState.turn:0;
  if(!memory.map.nodes[key])return;
  var npcs=memory.map.nodes[key].npcs;if(npcs.indexOf(name)<0)npcs.push(name);
  /* #194 L6: the node's rumor mill — a heard name is a real fact about a PLACE ("this place has
     heard of X") even though it is nothing place-shaped about the CHARACTER. LRU-capped at write
     (a re-mention refreshes to newest); the render window (NODE_MENTION_WINDOW) ages entries out
     of the prompt without deleting the record. Projection carries the not-a-visit clause; the
     priming risk (does injecting heard names make the GM stage them?) is corpus-judged post-ship
     per the panel's own instruction. */
  var mn=memory.map.nodes[key].mentions;if(!mn)mn=memory.map.nodes[key].mentions=[];
  var mt=(typeof worldState.turn==="number")?worldState.turn:0,mi;
  for(mi=mn.length-1;mi>=0;mi--)if(mn[mi]&&mn[mi].n===name)mn.splice(mi,1);
  mn.push({n:name,t:mt});
  if(mn.length>NODE_MENTION_CAP)mn.splice(0,mn.length-NODE_MENTION_CAP);
}
function npcRecordPresence(name,src,atKey){/* #481 B1: atKey = where it was observed; absent = where the reply ends */
  /* THE one presence writer for non-party characters: lastSeenAt + lastSeenTurn + lastSeenSrc +
     a SOURCED guestbook stamp. Sources: "say" | "combat" | "cast" | "arrive". The #137 split
     guard covers every derived channel in one place — a split member speaking via sending or
     taking remote damage must not become false eyewitness history at the camera node. Every
     lastSeenAt write stays turn-stamped (#175bR strictly-earlier contract). "cast" is recorded
     but playtest-gated OUT of death-gate authorization (ruling ④) — see npc presence limbs in
     w2NamedPresenceEvidence (identity.js). */
  if(!memory.map||!worldState||!worldState.world)return false;
  name=resolveNpcName(name);
  var key=atKey||currentNodeKey();/* UA9 */
  if(typeof locResolve==="function")key=locResolve(key);/* #156B */
  if(!memory.map.nodes[key])return false;
  var _gbWs=(typeof wsNpcByName==="function")?wsNpcByName(name):null;
  if(_gbWs&&_gbWs.partyMember&&_gbWs.charSheet&&_gbWs.charSheet.splitLoc&&_gbWs.charSheet.splitLoc.location)return false;/* #137 membership ≠ presence */
  var npcs=memory.map.nodes[key].npcs;if(npcs.indexOf(name)<0)npcs.push(name);
  var turn=(typeof worldState.turn==="number")?worldState.turn:0;
  if(memory.npcs[name]){memory.npcs[name].lastSeenAt=key;memory.npcs[name].lastSeenTurn=turn;memory.npcs[name].lastSeenSrc=src||"arrive";}
  guestbookStamp(key,name,turn,src||"arrive");
  return true;
}

// ═══ #173: the location guestbook — per-character visit provenance ═══════════════════════════
// The historical half of #137's "membership ≠ presence" invariant: every split/rejoin can turn
// one subgroup's past into the reunited party's "we" (the t1728 Frizwick/Jorgenfist failure).
// Owner-ratified shape: node.guestbook[canonicalName]={turns:[...],resident:bool} — name-keyed,
// multi-visit turn arrays, deduped, capped PER CHARACTER (GB_TURN_CAP; older turns fold into an
// {first,last,count} aggregate, never the void). resident:true = "routinely based here"
// (a proprietor), NEVER "present now"; resident-only records carry NO fabricated visit turn.
// WRITE SEAM DISCIPLINE (pinned amendment ③): party attendance for an arrival is committed at a
// POST-HANDLER seam — fileLocation/fileSubLocation only QUEUE the arrival during a parse, and
// applyMutsTable drains the queue after every handler (including same-response [PARTY_SPLIT:]
// and the #133b auto-fold) has settled, reading each character's EFFECTIVE location. Outside a
// parse (campaign start, dev tools) the queue is bypassed and the stamp is immediate.
var _gbPendingArrivals=[];   // arrivals queued by fileLocation/fileSubLocation during a parse
var _gbDeferArrivals=false;  // true between guestbookBeginResponse() and guestbookCommitArrivals()
function guestbookRecordEnsure(node,name){
  if(!node.guestbook)node.guestbook=keyedDict();
  if(!node.guestbook[name])node.guestbook[name]={turns:[],resident:false};
  return node.guestbook[name];
}
function _gbCapFold(rec){/* amendment ①: overflow folds the OLDEST exact turns into the aggregate */
  while(rec.turns.length>GB_TURN_CAP){
    var old=rec.turns.shift();
    if(!rec.agg)rec.agg={first:old,last:old,count:0};
    if(old<rec.agg.first)rec.agg.first=old;
    if(old>rec.agg.last)rec.agg.last=old;
    rec.agg.count++;
    if(rec.by)delete rec.by[old];/* #194: a folded turn's source folds away with it — rec.by stays bounded by GB_TURN_CAP by construction */
  }
}
function guestbookStamp(nodeKey,name,turn,src){
  if(!memory||!memory.map||!memory.map.nodes)return false;
  if(typeof locResolve==="function")nodeKey=locResolve(nodeKey);
  var node=memory.map.nodes[nodeKey];
  if(!node){if(typeof console!=="undefined")console.warn("[guestbook] visit stamp for '"+name+"' dropped — node '"+nodeKey+"' not on the map");return false;}
  if(typeof turn!=="number"||!isFinite(turn))return false;
  name=resolveNpcName(name);
  var rec=guestbookRecordEnsure(node,name);
  if(rec.turns.indexOf(turn)>=0)return false;      /* same-turn dedupe — the FIRST writer's source stands */
  if(rec.agg&&turn<=rec.agg.last)return false;     /* already inside the folded region — cannot re-verify an individual folded turn */
  rec.turns.push(turn);
  rec.turns.sort(function(a,b){return a-b;});
  /* #194: per-turn source provenance ("say"/"combat"/"cast"/"arrive"). Pre-#194 turns have no
     entry — turn-vs-presenceEpoch grading covers them (appendix 8: grade is DERIVED, never
     stored per legacy record). */
  if(src){if(!rec.by)rec.by=keyedDict();rec.by[turn]=String(src);}
  _gbCapFold(rec);
  return true;
}
function guestbookSetResident(nodeKey,name,on){
  if(!memory||!memory.map||!memory.map.nodes)return false;
  if(typeof locResolve==="function")nodeKey=locResolve(nodeKey);
  var node=memory.map.nodes[nodeKey];
  if(!node){if(typeof console!=="undefined")console.warn("[guestbook] resident write for '"+name+"' refused — node '"+nodeKey+"' not on the map");return false;}
  name=resolveNpcName(name);
  if(on){guestbookRecordEnsure(node,name).resident=true;return true;}
  var gb=node.guestbook;
  if(!gb||!gb[name])return false;
  if(gb[name].turns.length||gb[name].agg)gb[name].resident=false;/* real visits survive the residency ending */
  else delete gb[name];/* a cleared resident-only record is empty — drop it whole */
  return true;
}
// Record fold — ONE implementation for locMerge, NPC merge/alias re-key, and repair tooling
// (amendment ④: fold = turn union + dedupe + OR resident; aggregates merge min/max/sum).
function guestbookFoldRecords(dst,src){
  var i,st=(src&&src.turns)||[];
  for(i=0;i<st.length;i++){if(dst.turns.indexOf(st[i])<0)dst.turns.push(st[i]);}
  dst.turns.sort(function(a,b){return a-b;});
  /* #194: source provenance folds with its turn, grade-preserving — a fold can never PROMOTE a
     record (grade derives from the turn value, which travels; a sourceless legacy turn stays
     sourceless). Existing dst sources win on collision (same-turn dedupe parity). */
  if(src&&src.by){if(!dst.by)dst.by=keyedDict();for(i in src.by)if(dst.turns.indexOf(Number(i))>=0&&dst.by[i]===undefined)dst.by[i]=src.by[i];}
  if(src&&src.agg){
    if(!dst.agg)dst.agg={first:src.agg.first,last:src.agg.last,count:src.agg.count};
    else{dst.agg.first=Math.min(dst.agg.first,src.agg.first);dst.agg.last=Math.max(dst.agg.last,src.agg.last);dst.agg.count+=src.agg.count;}
  }
  dst.resident=!!(dst.resident||(src&&src.resident));
  _gbCapFold(dst);
  return dst;
}
function guestbookFoldBooks(dstNode,srcNode){/* whole-node union — locMerge's guestbook half */
  if(!srcNode||!srcNode.guestbook)return;
  var names=Object.keys(srcNode.guestbook),i;
  for(i=0;i<names.length;i++){
    var src=srcNode.guestbook[names[i]];
    if(src)guestbookFoldRecords(guestbookRecordEnsure(dstNode,names[i]),src);
  }
}
function guestbookRekeyName(canonical,duplicate){/* NPC merge/alias: sweep every node, fold dup-keyed records under the canonical */
  if(!memory||!memory.map||!memory.map.nodes||canonical===duplicate)return 0;
  var ks=Object.keys(memory.map.nodes),moved=0,i;
  for(i=0;i<ks.length;i++){
    var node=memory.map.nodes[ks[i]],gb=node&&node.guestbook;
    if(!gb||!gb[duplicate])continue;
    guestbookFoldRecords(guestbookRecordEnsure(node,canonical),gb[duplicate]);
    delete gb[duplicate];moved++;
  }
  return moved;
}
function _gbPresentPartyNames(){/* the hero + every living party member NOT split away */
  var out=[],i;
  if(worldState&&worldState.character&&worldState.character.name)out.push(worldState.character.name);
  var npcs=(worldState&&worldState.npcs)||[];
  for(i=0;i<npcs.length;i++){var n=npcs[i];
    if(!n||!n.partyMember)continue;
    if(typeof npcIsDead==="function"&&npcIsDead(n))continue;
    if(n.charSheet&&n.charSheet.splitLoc&&n.charSheet.splitLoc.location)continue;/* #137: membership ≠ presence */
    out.push(n.name);
  }
  return out;
}
function _gbStampParty(nodeKey,turn,omit){/* #481 B2: `omit` = companions the reply's cast leaves out — not stamped (a missing visit reads as unknown; a false one damages canon) */
  var who=_gbPresentPartyNames(),i,out=[];
  for(i=0;i<who.length;i++){if(omit&&omit[who[i]]){out.push(who[i]);continue;}guestbookStamp(nodeKey,who[i],turn,"arrive");}
  return out;/* #194: arrivals are the truthful writers they always were — now sourced */
}
function guestbookNoteArrival(nodeKey,turn){
  if(_gbDeferArrivals){_gbPendingArrivals.push({key:nodeKey,turn:turn});return;}
  _gbStampParty(nodeKey,turn);
}
function guestbookBeginResponse(){_gbDeferArrivals=true;_gbPendingArrivals.length=0;}
function guestbookCommitArrivals(omit){/* #481 B2: returns the companions whose arrival stamp was withheld (for the loud line) */
  _gbDeferArrivals=false;
  var i,j,held=[];for(i=0;i<_gbPendingArrivals.length;i++){var o=_gbStampParty(_gbPendingArrivals[i].key,_gbPendingArrivals[i].turn,omit);for(j=0;j<o.length;j++)if(held.indexOf(o[j])<0)held.push(o[j]);}
  _gbPendingArrivals.length=0;
  return held;
}
function guestbookSeedStart(){/* startGame's testable half: the whole creation-time party stands at the opening node (turn 0) */
  if(!worldState||!worldState.world||!worldState.world.location)return;
  _gbStampParty(worldState.world.location,0);
}
// P6: NPC status/attitude are roster labels re-injected every turn — the GM (and the summarize
// extractor) drift into sentence-length prose there ("exhausted but precise, has given Varek
// everything she knows"), which is token waste and format rot. Clamp to a short mood at every
// write boundary; word-boundary cut so the kept part stays readable. Cosmetic normalization,
// so console.warn (not a toast) is the visibility.
var NPC_MOOD_MAX=48;
// v1.379 (mood/relation separation): the MOOD field must never hold RELATION vocabulary. Before
// v1.379 the [NPC:] format could not express an empty slot — a sparse tag was dropped silently —
// so the GM had to put SOMETHING in every slot, and the nearest word was frequently the relation.
// Measured on a live t867 save: 6 of 28 NPCs, and for 4 of them the leak was the ENTIRE mood
// ("enemy"/"ally"). Strip by TYPE, never by position: a positional rule ("drop the 3rd element")
// repairs only the 2 records that HAVE a 3rd element and misses the 4 worst.
// Deliberately CONSERVATIVE — only words naming a RELATIONSHIP that can never be a mood. Words
// like "prisoner"/"captive" are excluded ON PURPOSE: the slot is spec'd "mood/condition", so a
// captivity state is legitimate there and must not be scrubbed.
var NPC_REL_VOCAB=/^(all(y|ies)|enem(y|ies)|acquaintances?|rivals?|companions?|friends?|strangers?|neutral|adversar(y|ies)|partner)$/i;
function stripRelWordsFromMood(s){
  if(!s)return "";
  var parts=String(s).split(","),out=[],i,p;
  for(i=0;i<parts.length;i++){p=parts[i].trim();if(p&&!NPC_REL_VOCAB.test(p))out.push(p);}
  return out.join(", ");
}
function clampNpcMood(s){
  if(!s)return s;s=String(s).trim();
  if(s.length<=NPC_MOOD_MAX)return s;
  var cut=s.lastIndexOf(" ",NPC_MOOD_MAX-1);if(cut<20)cut=NPC_MOOD_MAX-1;
  var out=s.slice(0,cut).replace(/[,;:\s]+$/,"")+"…";
  if(typeof console!=="undefined")console.warn("[npc] mood clamped: \""+s.slice(0,60)+(s.length>60?"…":"")+"\" -> \""+out+"\"");
  return out;
}
// P12: the 30-caps on lore/keyDecisions (and the 10-cap on chapters) used to DELETE the oldest
// entry on overflow — at t75 of the diagnostic run turns 1-25 had already rolled off. Eviction now
// compacts into memory.archive (storage-only: never injected into the prompt, so the caps still
// bound prompt size; strings are cheap in the sync blob). Future retrieval features (Core Memory
// #40, RAG) can mine the archive.
function memArchive(){memory.archive=archiveHeal(memory.archive);return memory.archive;}/* JP0-5: was its own hand-copied category list (four behind the registry, incl. coreMemories and npcDeathCorrections); MEMORY_ARCHIVE_KEYS (state.js) is the one source now */
// #269⑤ (f43): the extractor re-discovers known lore in fresh words every window (the exact
// class field-proven for futureEvents — the t198 seven-Shalelu save) because memoryTOC restates
// the freshest lore to the GM every turn and the extraction call is noHistory. Exact-match let
// every rewording through, and at cap-30 each twin evicted a genuinely old, DISTINCT entry into
// an archive with zero retrieval paths. Near-dup now folds: richer text wins and moves to the
// tail (freshest — the diet path keeps the most-recent-8), the loser archives WITH its winner
// named ({fact,foldedInto,turn} — cap evictions stay plain strings), loudly.
function fileLore(fact){
  fact=String(fact==null?"":fact);if(!fact)return;
  if(memory.lore.indexOf(fact)>=0)return;
  var i;
  for(i=0;i<memory.lore.length;i++){
    if(feNearDup(fact,memory.lore[i],feSharedNames(fact,memory.lore[i]))){/* M1 */
      var _exL=String(memory.lore[i]);
      var _win=fact.length>_exL.length?fact:_exL,_lose=(_win===fact)?_exL:fact;
      memory.lore.splice(i,1);memory.lore.push(_win);
      memArchive().lore.push({fact:_lose,foldedInto:_win.slice(0,200),turn:(typeof worldState!=="undefined"&&worldState&&worldState.turn)||0});
      if(typeof console!=="undefined")console.info("[memory] lore fold: \""+_lose.slice(0,80)+"\" ⇒ kept richer \""+_win.slice(0,80)+"\" (loser archived)");
      return;
    }
  }
  memory.lore.push(fact);
  if(memory.lore.length>30)memArchive().lore.push(memory.lore.shift());
}
function fileDecision(turn,desc){memory.keyDecisions.push({turn:turn,desc:desc});if(memory.keyDecisions.length>30)memArchive().decisions.push(memory.keyDecisions.shift());}
// Future events were unbounded — pushed every summarize() cycle, never removed (resolve only flagged),
// and memoryTOC injected ALL unresolved ones into every prompt (a save reached 469). Now: dedupe by
// `what`, drop resolved on resolve, and cap to the most-recent 30 (same discipline as lore/decisions).
// ── #29 futureEvents hygiene ─────────────────────────────────────────────────────
// Significant stemmed tokens of an event's `what` — the near-duplicate fingerprint. Light suffix
// stem so "find Shalelu"/"finding Shalelu"/"finds Shalelu" collapse; RAG_STOP + <4 chars dropped.
function feTokens(s){
  var out=[],seen=Object.create(null),w=String(s||"").toLowerCase().replace(/[^a-z0-9\s]/g," ").split(/\s+/),i;
  for(i=0;i<w.length;i++){
    var t=w[i];
    if(t.length<4||RAG_STOP[t])continue;
    t=t.replace(/(ing|ed|es|s)$/,"");
    if(t.length>=3&&!seen[t]){seen[t]=1;out.push(t);}
  }
  return out;
}
// Age sweep: unresolved events older than FUTURE_EXPIRE_TURNS are finished business or dead plans
// either way (the GM rarely emits [FUTURE_EVENT_RESOLVED:] on its own — t160/t198 finding), and
// PENDING EVENTS was injecting them every turn. Called from summarize() — deterministic, no model
// judgment involved. Entries missing setTurn (pre-stamp saves) are grandfathered: stamped now, age
// from here.
// #150 (drift pass order 6): THE shared near-duplicate fingerprint — extracted from
// fileFutureEvent's inline #29 logic so scheduleAdd's promotion cross-check and the expiry
// sweep's quest-linkage test reuse the SAME thresholds instead of minting a rival heuristic.
// shared≥2 significant stemmed tokens AND ≥half the smaller fingerprint = the same business.
/* audit 2026-11-19, M1 — THE NAME IS NOT THE FACT. A fact about a person or a place restates the name, and a two-word name
   alone supplies the two shared tokens the fingerprint asks for: three lore lines about "The Glass Spire" kept one, and
   "Mara Voss lost her left eye in the war" was folded into "Mara Voss is the harbor master" — the loser goes to an
   archive no prompt reads. The fact stores (fileLore, fileNpcKnowledge) pass `skip`: the tokens of the names both texts
   share, which are then not counted. Every other caller (pending events, quest linkage, the schedule) passes nothing
   and is unchanged — a goal re-minted in fresh words is recognised BY its name. */
function feNearDup(a,b,skip){
  var at=feTokens(a),bt=feTokens(b),shared=0,i;
  if(skip){
    /* review of d15eac92 (finding 2, measured on the owner's saves): leaving the names out also stopped folding a plain
       restatement ("The Baron taxes the Guild." beside "The Baron taxes the Guild heavily."). When the two texts match WITH
       their names and every other word of the shorter one is in the longer, the shorter says nothing the longer does not. */
    var _all=0;for(i=0;i<at.length;i++)if(bt.indexOf(at[i])>=0)_all++;
    var _withNames=_all>=2&&_all*2>=Math.min(at.length,bt.length);
    at=at.filter(function(t){return !skip[t];});bt=bt.filter(function(t){return !skip[t];});
    if(_withNames){var _sm=at.length<=bt.length?at:bt,_lg=_sm===at?bt:at,_in=true;for(i=0;i<_sm.length;i++)if(_lg.indexOf(_sm[i])<0){_in=false;break;}if(_in)return true;}
  }
  for(i=0;i<at.length;i++){if(bt.indexOf(at[i])>=0)shared++;}
  return shared>=2&&shared*2>=Math.min(at.length,bt.length);
}
/* The name tokens a text carries: every capitalised word that is not merely the first word of its sentence (a first word
   counts when the word after it is capitalised too — "Mara Voss lost…"). Fingerprint form (feTokens), as a set. */
function feNameTokens(s){
  var out=keyedDict(),str=String(s||""),re=/[A-Z][A-Za-z'’\-]*/g,m,i;
  while((m=re.exec(str))){
    var first=/(?:^|[.!?]["”’)\]]*\s+|\n\s*)["“‘(\[]*$/.test(str.slice(0,m.index)),after=str.slice(m.index+m[0].length);/* review: the first cut stripped the full stop and then saw the previous sentence's last letter — only the first word of the whole text was ever "first" */
    if(first&&!/^\s+[A-Z]/.test(after))continue;
    var t=feTokens(m[0]);for(i=0;i<t.length;i++)out[t[i]]=1;
  }
  return out;
}
/* What two facts may NOT be matched on: the names both carry, and `names` (the subject and its aliases) outright. */
function feSharedNames(a,b,names){
  var na=feNameTokens(a),nb=feNameTokens(b),out=keyedDict(),k,i,j,t;
  for(k in na)if(nb[k])out[k]=1;
  for(i=0;i<(names||[]).length;i++){t=feTokens(names[i]);for(j=0;j<t.length;j++)out[t[j]]=1;}
  return out;
}
// #150: does this pending thread fingerprint-match an ACTIVE quest's title or any objective?
function feQuestLinked(f){
  if(typeof worldState==="undefined"||!worldState||!Array.isArray(worldState.questLog))return false;
  var i,j;for(i=0;i<worldState.questLog.length;i++){var q=worldState.questLog[i];
    if(!q||q.status!=="active")continue;
    if(feNearDup(f.what,q.title))return true;
    var ob=q.objectives||[];for(j=0;j<ob.length;j++){if(ob[j]&&feNearDup(f.what,ob[j].text))return true;}
  }
  return false;
}
function expireFutureEvents(){
  if(!memory.futureEvents||!memory.futureEvents.length)return;
  var now=(typeof worldState!=="undefined"&&worldState)?worldState.turn:0,kept=[],promote=[],i;
  for(i=0;i<memory.futureEvents.length;i++){
    var f=memory.futureEvents[i];
    var strict=(typeof parseStrictFutureDuration==="function")?parseStrictFutureDuration(f.when):0;
    if(strict>0){promote.push({f:f,mins:strict});continue;}
    if(typeof f.setTurn!=="number")f.setTurn=now;
    if(now-f.setTurn<=FUTURE_EXPIRE_TURNS){kept.push(f);continue;}
    // #150: expiry is no longer liveness-blind, and NEVER the void. A thread still fingerprint-
    // linked to an ACTIVE quest gets one GM ask; delivery deferrals keep that ask pending, not
    // younger. After delivery the next sweep archives it regardless of the answer.
    if(f._askPending){kept.push(f);continue;}
    if(!f._asked&&feQuestLinked(f)){f._asked=now;f._askPending=true;kept.push(f);console.info("[memory] #150: expiring thread \""+String(f.what).slice(0,60)+"\" looks quest-linked — one GM ask before it dies");continue;}
    memArchive().futureEvents.push({when:f.when,who:f.who,what:f.what,setTurn:f.setTurn,expiredAt:now});
    console.info("[memory] #150: pending thread expired at age "+(now-f.setTurn)+" — archived: \""+String(f.what).slice(0,60)+"\"");
  }
  memory.futureEvents=kept;
  for(i=0;i<promote.length;i++){
    var pe=(typeof scheduleAdd==="function")?scheduleAdd(promote[i].f.what,promote[i].mins+"m"):null;
    if(pe){memArchive().futureEvents.push({when:promote[i].f.when,who:promote[i].f.who,what:promote[i].f.what,setTurn:promote[i].f.setTurn,promoted:pe.id,clockAware:true});
      if(typeof console!=="undefined")console.info("[memory] duration-bound pending thread promoted to schedule: \""+String(promote[i].f.what).slice(0,60)+"\"");}
    else{promote[i].f.when=futureWhenOffClock(promote[i].f.when);if(typeof promote[i].f.setTurn!=="number")promote[i].f.setTurn=now;kept.push(promote[i].f);}/* #777 review: refused by the schedule (full, or past its horizon) — it stays pending, ages like any other, and is not offered again */
  }
}
/* #777 review of 934e4d2b, finding 4: a pending event whose `when` still reads as a duration is promoted to the schedule by
   the next sweep with the duration counted from THAT moment — "3 days", refused on day 0 and promoted on day 5, fell due on
   day 8 — and an entry past the horizon was offered and refused on every sweep, never ageing out. The stated words are
   kept for the GM; the note makes the string one no duration reader accepts. */
function futureWhenOffClock(when){var w=String(when==null?"":when);if(/not on the clock\)$/.test(w))return w;return w+" (as first stated"+((typeof worldState!=="undefined"&&worldState)?" at turn "+(worldState.turn||0):"")+"; not on the clock)";}
/* audit 2026-11-19, K2 (owner ruling: Table Talk lists the pending events the player knows of, never the GM's own).
   `known` is the marker: true ONLY when whoever files the event says the hero knows of it — the GM's tag
   ([FUTURE_EVENT:what|when|known]) or the summariser's `known:true`. It is stored only when true (an event without it is
   the GM's own: fail closed), it is never taken away by a restatement that lacks it, and nothing but Table Talk's
   contents reads it — the GM's PENDING EVENTS line is the same bytes with or without it. A duration-bound event goes to
   the clock schedule as before; the schedule is shown to Table Talk whole (#73), so the marker does not ride there. */
function fileFutureEvent(when,who,what,setTurn,known){
  fileFutureEvent._lastRefusal=null;
  if(what==null)return;what=String(what);if(!what)return;
  /* #777 review: the schedule cuts its label; the pending store took any length, and it rides the memory block every turn */
  if(typeof SCHEDULE_LABEL_MAX==="number"&&what.length>SCHEDULE_LABEL_MAX)what=what.slice(0,SCHEDULE_LABEL_MAX-1).replace(/\s+\S*$/,"")+"…";/* coerce a non-string what so feTokens/indexOf don't throw later (audit E44) */
  var strict=(typeof parseStrictFutureDuration==="function")?parseStrictFutureDuration(when):0;
  if(strict>0&&typeof scheduleAdd==="function"){
    var scheduled=scheduleAdd(what,strict+"m");
    if(scheduled){if(typeof console!=="undefined")console.info("[memory] duration-bound future event filed directly to the clock schedule: \""+what.slice(0,60)+"\"");return scheduled;}
    /* audit 2026-11-19, T7: the schedule can now refuse (full, or past its horizon). A refused event used to be returned as
       null and filed NOWHERE; it falls through to the pending store below, and the refusal is said. */
    if(typeof console!=="undefined")console.warn("[memory] the clock schedule refused \""+what.slice(0,60)+"\" ("+(scheduleAdd._lastRefusal||"no reason given")+") — kept as a pending event with no clock time");
    fileFutureEvent._lastRefusal=scheduleAdd._lastRefusal||"the schedule refused it";when=futureWhenOffClock(when);
  }
  var i;for(i=0;i<memory.futureEvents.length;i++){if(memory.futureEvents[i].what===what){if(known===true)memory.futureEvents[i].known=true;return;}}// dedupe (K2: knowledge only grows)
  // Near-duplicate dedupe (#29): the extractor re-mints pending goals in fresh words every cycle —
  // the t198 save held SEVEN "find Shalelu" variants. If the new event shares ≥2 significant tokens
  // AND ≥half of the smaller fingerprint with an existing pending event, refresh that event's age
  // instead of filing a twin (still-topical goals stay alive for the expiry sweep; no spam).
  // Threshold keeps same-NPC-different-business apart ("Confront Hemlock re broadsheet" vs
  // "Understand Hemlock's mechanism" share only 1 token — both survive).
  for(i=0;i<memory.futureEvents.length;i++){
    var ex=memory.futureEvents[i];
    if(ex.resolved)continue;
    if(known===true&&ex.known!==true)continue;/* review of 33950980 (HIGH): the fold keeps the EXISTING entry's words. An event the hero knows of, folded into a thread only the GM knows ("supper at the Rusty Dragon" into "the assassin strikes at the Rusty Dragon supper"), marked the GM's plan as known and Table Talk printed it. A known event never folds into an unmarked one: it is filed in its own words. */
    if(feNearDup(what,ex.what)){/* #150: same thresholds, now via the shared fingerprint */
      /* #269④ (f42): the fold is LOUD and the swallowed text is ARCHIVED — a genuinely distinct
         thread sharing an NPC+place token can land here (traced: "Rescue Ameiko from the
         Glassworks" absorbs "Investigate the Glassworks tunnels with Ameiko"), and until now it
         died with zero trace on the extractor path. The #235 strict comparator was REJECTED for
         this seam: the pinned 7-Shalelu fixtures are exactly the class it stops catching
         (shared=2 + scaffold extras on both sides) — visibility over tightening (f42 verifier).
         The existing entry's TEXT keeps winning (pinned) and its age still refreshes. */
      memArchive().futureEvents.push({when:when,who:who||"",what:what,setTurn:setTurn,foldedInto:String(ex.what).slice(0,200)});
      if(typeof console!=="undefined")console.info("[memory] pending-event fold: \""+what.slice(0,80)+"\" absorbed by existing \""+String(ex.what).slice(0,80)+"\" (archived — if these were distinct threads, re-state the lost one in fresh words)");
      if(typeof setTurn==="number")ex.setTurn=setTurn;
      return;
    }
  }
  memory.futureEvents.push({when:when,who:who||"",what:what,setTurn:setTurn,resolved:false});
  if(known===true)memory.futureEvents[memory.futureEvents.length-1].known=true;/* K2: stored only when true */
  if(memory.futureEvents.length>30){var _feOv=memory.futureEvents.splice(0,memory.futureEvents.length-30),_feI;for(_feI=0;_feI<_feOv.length;_feI++)memArchive().futureEvents.push({when:_feOv[_feI].when,who:_feOv[_feI].who,what:_feOv[_feI].what,setTurn:_feOv[_feI].setTurn,expiredAt:(typeof worldState!=="undefined"&&worldState&&worldState.turn)||0,capOverflow:true});}/* #150: the cap's shrink archives too — no shrink site left silent */
}
function resolveFutureEvent(what){var i;
  what=String(what==null?"":what);if(!what.trim())return;// empty/whitespace needle would substring-match (and delete) the oldest event (audit E45)
  /* audit C7: every other mutation of this list archives and logs; the resolve path was the one silent deletion, and the
     substring branch is the one a short model echo ("Meet Ameiko") hits — it now archives with the match kind and says so. */
  var _feResolve=function(idx,by){var ev=memory.futureEvents.splice(idx,1)[0]||{};var rec={when:ev.when,who:ev.who,what:ev.what,setTurn:ev.setTurn,resolvedBy:by,needle:what,resolvedTurn:(typeof worldState!=="undefined"&&worldState)?worldState.turn:0};
    memArchive().futureEvents.push(rec);
    if(by==="substring"&&typeof console!=="undefined")console.warn("[memory] future event resolved by SUBSTRING match — \""+ev.what+"\" for needle \""+what+"\" (archived; an exact title would be safer)");};
  for(i=0;i<memory.futureEvents.length;i++){if(String(memory.futureEvents[i].what)===what){_feResolve(i,"exact");return;}}// exact, remove
  for(i=0;i<memory.futureEvents.length;i++){if(String(memory.futureEvents[i].what).indexOf(what)>=0){_feResolve(i,"substring");return;}}}// partial, remove

// W4: deterministic resolve assist. It never resolves state. A pending event must share the
// existing #29 fingerprint with one chapter sentence AND that sentence must assert an outcome;
// plans, reminders, and mere mentions stay pending. The bounded queue only asks the GM to file
// the existing resolution tag or leave the event alone.
var FUTURE_OUTCOME_RE=/\b(?:arrived|reached|entered|visited|met|found|confronted|investigated|identified|examined|completed|finished|delivered|returned|recovered|rescued|defeated|killed|slain|escaped|bathed|resolved|settled|paid|collected|avoided|routed\s+around)\b/i;
function futureResolveOverlap(a,b){if(feNearDup(a,b))return true;/* audit C15: the SHARED fingerprint, never a re-derived copy of its thresholds */var at=feTokens(a),bt=feTokens(b),shared=[],i;for(i=0;i<at.length;i++)if(bt.indexOf(at[i])>=0)shared.push(at[i]);if(shared.length>=2&&shared.length*2>=Math.min(at.length,bt.length))return true;return shared.length===1&&shared[0].length>=7&&Math.min(at.length,bt.length)<=2;}
function futureResolveAssist(summary){
  if(!memory.futureEvents||!memory.futureEvents.length)return;
  var ss=String(summary||"").match(/[^.!?]+[.!?]?/g)||[],i,j,f,s;
  if(!worldState.futureResolveHints)worldState.futureResolveHints=[];
  for(i=0;i<memory.futureEvents.length&&worldState.futureResolveHints.length<3;i++){
    f=memory.futureEvents[i];if(!f||f.resolved)continue;
    var already=false,k;for(k=0;k<worldState.futureResolveHints.length;k++)if(worldState.futureResolveHints[k].what===f.what){already=true;break;}if(already)continue;
    for(j=0;j<ss.length;j++){s=ss[j];if(FUTURE_OUTCOME_RE.test(s)&&futureResolveOverlap(s,f.what)){worldState.futureResolveHints.push({what:f.what,turn:(worldState&&worldState.turn)||0,evidence:String(s).trim().slice(0,180)});break;}}
  }
  if(!worldState.futureResolveHints.length)delete worldState.futureResolveHints;
}
// ── RAG episodic memory (#27 Phase 1 — see RAG_MEMORY.md) ──────────────────────
// Entity-keyed retrieval over the verbatim transcript — no vectors, no extra API calls.
// READ-SIDE ONLY: nothing here changes what gets written to memory/chapters/summaries.
// The per-campaign flag worldState.ragMemory gates retrieval AND the memoryTOC diet together.
// DEFAULT ON since v1.230 (validated on the t308 mature save — RAG is what keeps a long campaign
// coherent through NPC-key fragmentation and the cap-30 memory window; see AUDIT_t308.md). Semantics:
// ON unless EXPLICITLY disabled — `undefined` (every existing save + every new campaign) reads ON with
// zero migration; only a deliberate `ragMemory===false` (the Dev Mode off-switch) turns it off. The
// explicit-OFF path must still reproduce the pre-RAG prompt byte-for-byte (engine-tested — the regression
// guard survives). Retrieved excerpts are episodic TEXTURE, never current truth — the block framing
// subordinates them to the state blocks above it (the stale-chunk drift guard).
function ragEnabled(){return !!(typeof worldState!=="undefined"&&worldState)&&worldState.ragMemory!==false;}
var RAG_BUDGET=2400;   // ~600 tokens of excerpt payload per turn, hard cap
var RAG_MAX=3;         // excerpts per turn
var RAG_BIGRAM_W=2;    // #188: per-bigram IDF multiplier (bigrams are rarer than words — weight them like the strong signal they are)
var RAG_BIGRAM_CAP=10; // #188: cap on the summed bigram bonus — sits OUTSIDE the single-word 8-cap on purpose (a phrase match must be able to beat ensemble entity weight)
var RAG_BIGRAM_QUALIFY=6; // #188: a bigram score at/above this OPENS the sc>0 gate on its own (df-bounded: a rare phrase can only qualify the few entries that contain it)
/* #224 (the Giant's Bane rank-loss, field 2026-08-23): the same three dials for single RARE
   words. The alchemist's definition of giant's bane ranked 81st of 999 for the question that
   quoted it — "paralytic" (df 4 of ~2000, IDF ~6) was worth at most 8 capped while scene
   adjacency accumulated uncapped to 20-28. #188 built this exact lane for phrases; words under
   the SAME 1% df ceiling now compete outside the 8-cap too. QUALIFY sits stricter than the
   bigram bar on purpose: a lone word is inherently less specific than a phrase, so opening the
   sc>0 gate alone demands a rarer word (IDF*W ≥ 8 → df roughly ≤ N/55, ~2× under the ceiling). */
var RAG_RARE_W=2;       // #224: per-word IDF multiplier for under-ceiling words (the bigram weight, deliberately)
var RAG_RARE_CAP=10;    // #224: cap on the summed rare-word bonus — OUTSIDE the single-word 8-cap, like RAG_BIGRAM_CAP
var RAG_RARE_QUALIFY=8; // #224: a rare-word score at/above this opens the sc>0 gate on its own
// Known-NPC scan list (lowercased, with aliases AND distinctive name tokens). Full-key
// substring matching alone missed every honorific-keyed NPC — prose says "Hemlock", the
// key is "Sheriff Belor Hemlock", no match, entity invisible to the index (the t164
// broadsheet-quiz failure). Tokens come from npcCoreTokens (the alias system's
// distinctive-name machinery), matched word-bounded to avoid inside-word false hits.
// ── A2 memo plumbing (AUDIT_FABLE_07_16 #2) ──
// djb2 string hash (same helper as dev/engine-tests.js's __djb2 — the frozen-literal guards).
function _ragDjb2(s){var h=5381,i;for(i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return h;}
// Cheap fingerprint of EVERYTHING ragKnownNames' output depends on — memory.npcs key names +
// per-entry aliases, nothing else (verified by reading the function: it touches no other state).
// O(total name chars) to compute vs O(N²) to rebuild the token-subset collapse. Key count +
// alias count + djb2 over the joined names catch adds, deletes, merges, renames, and alias
// registrations, including mid-response ones. Shared by the ragKnownNames memo and the
// ragRetrieve result memo (whose scoring consumes ragKnownNames' output).
function memoryNpcIsPlayer(name){
  var c=(typeof worldState!=="undefined"&&worldState&&worldState.character)||null;
  var low=String(name||"").replace(/^\s+|\s+$/g,"").toLowerCase(),i;
  if(low==="player")return true;
  if(!c||!low)return false;
  if(low===String(c.name||"").replace(/^\s+|\s+$/g,"").toLowerCase())return true;
  var heroNames=identityAliasList(c.aliases);for(i=0;i<heroNames.length;i++){if(low===String(heroNames[i]||"").replace(/^\s+|\s+$/g,"").toLowerCase()&&(!identityNameClaims(name,["@player"]).some(function(claim){return claim.primary;})))return true;}
  return false;
}
function _ragNpcsFp(){
  if(typeof memory==="undefined"||!memory||!memory.npcs)return "none";
  var all=Object.keys(memory.npcs),ks=[],aCnt=0,aJoin="",i,e;
  for(i=0;i<all.length;i++)if(!memoryNpcIsPlayer(all[i]))ks.push(all[i]);
  // "\u0001" separators, never bare concatenation — ["ab","c"] and ["a","bc"] must hash apart.
  for(i=0;i<ks.length;i++){e=memory.npcs[ks[i]];if(e&&e.aliases&&e.aliases.length){aCnt+=e.aliases.length;aJoin+="\u0001"+e.aliases.join("\u0001");}}
  return ks.length+"."+aCnt+"."+_ragDjb2(ks.join("\u0001"))+"."+_ragDjb2(aJoin);
}
// Memoized (AUDIT_FABLE_07_16 #2): rebuilt ~5×/turn pre-memo (logTranscript ×2, prompt build ×2
// via ragRetrieve+ragSceneTerms, backfill/summarize) with an O(N²) collapse each time. ONE memo
// entry behind the fingerprint above (+ worldState.turn as an extra conservative invalidator,
// per the pre-reviewed design). A hit returns the SAME array (same entry objects) — all callers
// are read-only. Any fingerprint mismatch rebuilds from scratch in the original order.
// Test hooks: ragKnownNames._misses (real rebuilds), ._memo (null it to force a rebuild).
function ragKnownNames(){
  var out=[],i,j;
  if(typeof memory==="undefined"||!memory||!memory.npcs)return out;
  var _fp=((typeof worldState!=="undefined"&&worldState)?worldState.turn:0)+"|"+_ragNpcsFp();
  if(ragKnownNames._memo&&ragKnownNames._memo.fp===_fp)return ragKnownNames._memo.out;
  ragKnownNames._misses++;
  var ks=Object.keys(memory.npcs);
  for(i=0;i<ks.length;i++){
    if(memoryNpcIsPlayer(ks[i]))continue;
    var low=ks[i].toLowerCase(),als=[],src=memory.npcs[ks[i]].aliases||[];
    for(j=0;j<src.length;j++){if(src[j]&&String(src[j]).length>=3)als.push(String(src[j]).toLowerCase());}
    var toks=[],core=npcCoreTokens(ks[i]);
    for(j=0;j<core.length;j++){if(core[j].length>=3)toks.push(core[j]);}
    if(low.length>=3||als.length||toks.length)out.push({nm:ks[i],low:low,als:als,toks:toks});
  }
  // Collapse token-subset duplicates into ONE scan identity — "Hemlock" / "Sheriff Hemlock" /
  // "Sheriff Belor Hemlock" are the same person stored thrice (alias-drift, known issue #3),
  // and without this every mention scored 3× the entity weight, drowning the ranking in
  // dupe inflation (the t164 broadsheet failure). Keep the most token-specific key; distinct
  // people sharing a surname (disjoint-ish token sets, e.g. the Kaijitsu siblings) survive.
  var keep=[],i2,j2;
  for(i2=0;i2<out.length;i2++){out[i2].others=[];out[i2].host=-1;}
  for(i2=0;i2<out.length;i2++){
    var a=out[i2];
    if(!a.toks.length)continue;
    for(j2=0;j2<out.length;j2++){
      if(i2===j2)continue;
      var b=out[j2];
      if(a.toks.length>b.toks.length)continue;
      if(a.toks.length===b.toks.length&&i2<j2)continue; // equal sets: earlier key hosts
      var subset=true,ti;
      for(ti=0;ti<a.toks.length;ti++){if(b.toks.indexOf(a.toks[ti])<0){subset=false;break;}}
      if(subset&&(a.host<0||b.toks.length>out[a.host].toks.length))a.host=j2;
    }
  }
  for(i2=0;i2<out.length;i2++){
    if(out[i2].host<0){keep.push(out[i2]);}
    else{
      var h=out[i2].host,guard=0;
      while(out[h].host>=0&&guard++<10)h=out[h].host;
      out[h].others.push(out[i2].nm); // duplicate keys ride along for weight aliasing
    }
  }
  ragKnownNames._memo={fp:_fp,out:keep};
  return keep;
}
ragKnownNames._memo=null;ragKnownNames._misses=0; // test hooks (dev/_tests_A2.js)
// Word-bounded containment: "hemlock" matches "Hemlock's face" but not "hemlocked" prose;
// prevents short tokens hitting inside unrelated words.
function ragHasWord(lowText,word){
  var idx=0;
  while((idx=lowText.indexOf(word,idx))>=0){
    var before=idx===0?"":lowText.charAt(idx-1);
    var after=lowText.charAt(idx+word.length);
    if(!/[a-z0-9]/.test(before)&&!/[a-z0-9]/.test(after))return true;
    idx+=word.length;
  }
  return false;
}
function ragScanNames(lowText,names,addFn){
  var i,j;
  for(i=0;i<names.length;i++){
    var n=names[i];
    var hit=n.low.length>=3&&lowText.indexOf(n.low)>=0;
    for(j=0;!hit&&j<n.als.length;j++){if(lowText.indexOf(n.als[j])>=0)hit=true;}
    for(j=0;!hit&&j<n.toks.length;j++){if(ragHasWord(lowText,n.toks[j]))hit=true;}
    if(hit)addFn(n.nm);
  }
}
// Write-time entity index for a GM transcript entry — {n:[npcs], l:location, q:[quest titles]},
// parsed from the raw (pre-cleanTxt) response tags plus a known-NPC name scan for untagged
// mentions. Runs on every GM entry regardless of the flag so the index is ready whenever the
// flag flips on. Additive fields only — nothing else reads .e (no schema bump, no migration).
function ragEntitiesFromRaw(raw){
  raw=String(raw||"");
  var e={n:[],l:null,q:[]},seen=Object.create(null),i;
  if(typeof worldState!=="undefined"&&worldState&&worldState.world)e.l=worldState.world.location||null;
  function addN(nm){nm=resolveNpcName(String(nm).trim());if(nm&&!seen[nm]&&e.n.length<12){seen[nm]=1;e.n.push(nm);}}
  var tags=raw.match(/\[(?:NPC|NPC_NOTE|PARTY_MEMBER):([^|\]]+)\|/g)||[];
  for(i=0;i<tags.length;i++){var p=tags[i].match(/\[(?:NPC|NPC_NOTE|PARTY_MEMBER):([^|\]]+)\|/);if(p)addN(p[1]);}
  ragScanNames(raw.toLowerCase(),ragKnownNames(),addN);
  var qm=raw.match(/\[QUEST:([^|\]]+)\|/g)||[];
  for(i=0;i<qm.length;i++){var qp=qm[i].match(/\[QUEST:([^|\]]+)\|/);if(qp&&e.q.indexOf(qp[1].trim())<0)e.q.push(qp[1].trim());}
  return e;
}
// Lazy backfill for pre-Phase-1 entries: tags are long stripped from .x, so this is a
// known-NPC name scan only (location/quests unrecoverable → stay empty). Idempotent.
// #177 SANCTIONED SEAM BYPASS: the write below (`en0.e=…` at the retrieval loop) deliberately
// does NOT route through mutateTranscriptEntry — a memoized compressed blob missing backfilled
// .e fields is ACCEPTED (audit ruling: the backfill recomputes lazily after any reload, so
// nothing is lost), and invalidating here would force a full recompression per retrieval.
// Every OTHER in-place transcript-entry write must use the state.js accessor.
function ragBackfillEntry(en,names){
  var e={n:[],l:null,q:[]},low=String(en.x||"").toLowerCase();
  ragScanNames(low,names,function(nm){if(e.n.length<12&&e.n.indexOf(nm)<0)e.n.push(nm);});
  return e;
}
// Query entities for the CURRENT scene: input = NPCs named in the player's pending action
// (strongest signal), scene = party members + NPCs last seen at the current node, plus the
// current location and active quest titles. Party members are tracked separately (q.party)
// so scoring can DEMOTE them — they appear in nearly every indexed entry, so their presence
// is noise, not signal (the t160/t162 quiz failure: flat party scores degenerated ranking
// to pure recency). Deterministic given the same state.
function ragQueryEntities(inputText){
  var q={input:{},scene:{},party:{},groups:{},loc:null,quests:[]},i;
  if(typeof worldState==="undefined"||!worldState)return q;
  q.loc=worldState.world?worldState.world.location:null;
  var key=currentNodeKey();/* UA9 */
  for(i=0;i<(worldState.npcs||[]).length;i++){if(worldState.npcs[i].partyMember){q.scene[worldState.npcs[i].name]=1;q.party[worldState.npcs[i].name]=1;}}
  var names=ragKnownNames();
  for(i=0;i<names.length;i++){
    if(names[i].others&&names[i].others.length)q.groups[names[i].nm]=names[i].others; // duplicate-key aliases for weight mapping
    var meta=memory.npcs[names[i].nm];
    if(meta&&meta.lastSeenAt&&(typeof locSame==="function"?(locSame(meta.lastSeenAt,key)||locSame(meta.lastSeenAt,q.loc)):(meta.lastSeenAt===key||meta.lastSeenAt===q.loc)))q.scene[names[i].nm]=1;/* #156B: a stamp under a merged alias still reads as HERE */
  }
  if(inputText)ragScanNames(String(inputText).toLowerCase(),names,function(nm){q.input[nm]=1;});
  for(i=0;i<(worldState.questLog||[]).length;i++){if(worldState.questLog[i].status==="active")q.quests.push(worldState.questLog[i].title);}
  return q;
}
// Topical terms from the player's input — the signal entity scoring can't see (the t162 pin
// quiz: "pin"/"clasp"/"retrieve" are what identify the right scene; every Glassworks turn had
// the same entities). Rare-ish words ≥4 chars, structural stopwords dropped, capped at 8.
var RAG_STOP=npcWordTable({"about":1,"after":1,"again":1,"back":1,"been":1,"before":1,"come":1,"could":1,"did":1,"does":1,"down":1,"from":1,"gets":1,"goes":1,"going":1,"have":1,"here":1,"into":1,"just":1,"know":1,"like":1,"look":1,"make":1,"more":1,"most":1,"much":1,"over":1,"should":1,"some":1,"take":1,"tell":1,"that":1,"them":1,"then":1,"there":1,"they":1,"this":1,"through":1,"want":1,"were":1,"what":1,"when":1,"where":1,"which":1,"while":1,"will":1,"with":1,"would":1,"your":1});/* #533: word-keyed */
function ragQueryTerms(inputText){
  var out=[],seen=Object.create(null),i;
  var words=String(inputText||"").toLowerCase().replace(/[^a-z0-9\s]/g," ").split(/\s+/);
  for(i=0;i<words.length;i++){
    var w=words[i];
    if(w.length>=4&&!RAG_STOP[w]&&!seen[w]){seen[w]=1;out.push(w);if(out.length>=20)break;}/* #261 (JP0-12, Fable f47): collection was FIRST-COME with a break at 8 — a verbose lead-in burned every slot on ordinary words before the rare identifying term arrived, and the #188/#224 IDF lanes never saw the very signal they were built to rank. Scoring is rarity-ranked already, so the fix is a wider candidate pool; 20 is runaway insurance (each candidate costs one indexOf per eligible entry in pass 1), and typical inputs stay under the old 8 — their behavior is byte-identical. */
  }
  return out;
}
/* #188 (v1.617): consecutive significant-word PAIRS from the player's input — the channel that
   lets a directed memory question FIND its scene. Field case (t1788+, the wine-cellar
   confabulation): "the merchant's wine cellar" — the two cellar scenes were structurally
   outgunned: two-person scenes carry less additive entity weight than crowded prep scenes at
   the same place, and the single-word lexical bonus is capped at 8, so the asked-about scenes
   lost the 3-slot competition and the GM confabulated from near-miss neighbors. A BIGRAM hit
   ("wine cellar": df=2 in 1,700 entries) is rare enough to both QUALIFY an entry and out-rank
   ensemble crowd weight — and it is self-bounding: a phrase can only lift the df entries that
   actually contain it. Pairs are adjacent KEPT tokens (≥4 chars, non-stopword), so
   "merchant's wine cellar" yields "merchant wine"+"wine cellar" — close enough for prose that
   says the same thing. Cap 6 bigrams per input. */
function ragQueryBigrams(inputText){
  var out=[],seen=Object.create(null),kept=[],i;
  var words=String(inputText||"").toLowerCase().replace(/[^a-z0-9\s]/g," ").split(/\s+/);
  for(i=0;i<words.length;i++){var w=words[i];if(w.length>=4&&!RAG_STOP[w])kept.push({w:w,pos:i});}
  for(i=1;i<kept.length;i++){
    if(kept[i].pos-kept[i-1].pos>2)continue; // allow one short word between ("wine in cellar"), never a gap
    var bg=kept[i-1].w+" "+kept[i].w;
    if(!seen[bg]){seen[bg]=1;out.push(bg);if(out.length>=12)break;}/* #261: same first-come starvation as the word cap — the identifying phrase in a verbose question arrived after slot 6; the df ceiling already keeps common pairs inert */
  }
  return out;
}
// Lowercased scene terms for the TOC lore filter.
function ragSceneTerms(inputText){
  var q=ragQueryEntities(inputText),terms=[],k;
  for(k in q.input){if(k.length>=3&&terms.indexOf(k.toLowerCase())<0)terms.push(k.toLowerCase());}
  for(k in q.scene){if(k.length>=3&&terms.indexOf(k.toLowerCase())<0)terms.push(k.toLowerCase());}
  if(q.loc&&q.loc.length>=3)terms.push(q.loc.toLowerCase());
  return terms;
}
function ragTrim(s,max){
  s=String(s||"");if(s.length<=max)return s;
  var t=s.slice(0,max);
  var b=Math.max(t.lastIndexOf(". "),t.lastIndexOf("! "),t.lastIndexOf("? "));
  if(b>max*0.4)t=t.slice(0,b+1);
  return t+" …";
}
// ── A2 (AUDIT_FABLE_07_16 #2): ragRetrieve result memo — ONE entry (the last call) ──────────
// The scoring pass below is deterministic given the same state (its ONLY mutation is the lazy
// .e backfill, which is idempotent — a memo hit merely skips re-backfilling entries that are
// already backfilled), so a byte-identical repeat call may serve the cached string.
// RECORDED DEVIATION from the pre-reviewed key, in the CONSERVATIVE direction only: the spec'd
// key was (turn, inputText, transcript.length), but that triple is not unique across states —
// two different transcripts of equal length at the same turn with the same input collide (the
// engine suite's two Hemlock-broadsheet fixtures are a live instance; the narrow key serves
// test A's block to test B). The key here is a strict SUPERSET: it adds first/last
// transcript-entry hashes (covers append AND rerollLast's last-entry swap), sessionLog.length
// (drives the skipN window), the npc-table fingerprint (keys/aliases feed scoring via
// ragKnownNames + the merge-orphan bridge), and a scene hash (location, party, active quests,
// NPC lastSeenAt — everything ragQueryEntities reads). A superset key can only MISS more and
// recompute fresh; every hit it serves, the spec'd key would also have served.
// NOTE: in the live main-turn → v1.288 suggestion-call sequence, worldState.turn++ and
// logTranscript("gm") land BETWEEN the two prompt builds, so ANY key containing turn or
// transcript.length (the spec'd one included) misses there and recomputes — correct, since
// applyMuts ran in between and can change scene entities. Real hits: retryLast after a failed
// turn, same-state double builds (e.g. a sheet-audit build right after the suggestion build),
// repeated Table Talk sends. The flag-off / pre-game / young-campaign "" paths return BEFORE
// the memo and are never cached. Test hooks: ragRetrieve._misses (real passes), ._memo.
function _ragRetrieveKey(inputText){
  function entFp(en){return en?String(en.t)+"~"+String(en.r)+"~"+_ragDjb2(String(en.x||"")):"-";}
  var tr=worldState.transcript,scene="",i,k;
  if(worldState.world)scene+=String(worldState.world.location||"");
  for(i=0;i<(worldState.npcs||[]).length;i++){if(worldState.npcs[i].partyMember)scene+="\u0001"+worldState.npcs[i].name;}
  for(i=0;i<(worldState.questLog||[]).length;i++){if(worldState.questLog[i].status==="active")scene+="\u0002"+worldState.questLog[i].title;}
  if(typeof memory!=="undefined"&&memory&&memory.npcs){for(k in memory.npcs){if(memory.npcs[k]&&memory.npcs[k].lastSeenAt)scene+="\u0003"+k+"@"+memory.npcs[k].lastSeenAt;}}
  var slLen=(typeof sessionLog!=="undefined"&&sessionLog)?sessionLog.length:0;
  return worldState.turn+"|"+tr.length+"|"+entFp(tr[0])+"|"+entFp(tr[tr.length-1])+"|"+slLen+"|"+_ragNpcsFp()+"|"+_ragDjb2(scene)+"|"+String(inputText==null?"":inputText);
}
function ragRetrieve(inputText){
  if(!ragEnabled()){ragRetrieve._lastServed=false;return "";}
  var tr=worldState.transcript;
  if(!tr||tr.length<6){ragRetrieve._lastServed=false;return "";}
  var _k=_ragRetrieveKey(inputText);
  var _m=ragRetrieve._memo;
  if(_m&&_m.k===_k){ragRetrieve._lastServed=_m.v!=="";return _m.v;}
  ragRetrieve._misses++;
  var v=_ragRetrieveScore(inputText);
  ragRetrieve._memo={k:_k,v:v};
  ragRetrieve._lastServed=v!=="";
  return v;
}
ragRetrieve._memo=null;ragRetrieve._misses=0; // test hooks (dev/_tests_A2.js)
ragRetrieve._lastServed=null; // #17 health observation — did the most recent retrieval serve excerpts? (null = never ran this session); stamped on EVERY exit path above, read by recordUsage's health ring. Observational only: retrieval behavior is untouched
// The retrieval pass — returns the PAST SCENE EXCERPTS block for buildSysPrompt's volatile
// half, or "" (flag off / young campaign / no hits). Scores indexed GM entries by entity
// overlap with the current scene, skips the last RAG_RECENT turns (already in sessionLog),
// picks the top RAG_MAX at least 3 turns apart (adjacent turns are one scene), renders
// oldest-first within RAG_BUDGET. Only mutation is filling missing .e index fields (lazy
// backfill — idempotent, so repeated buildSysPrompt calls are safe; no cursor advances
// here, same discipline as getNameSuggestions peek mode). Call via ragRetrieve (the memo
// wrapper above) — this function always runs the full pass.
function _ragRetrieveScore(inputText){
  if(!ragEnabled())return "";
  var tr=worldState.transcript;
  if(!tr||tr.length<6)return "";
  var q=ragQueryEntities(inputText||"");
  var terms=ragQueryTerms(inputText||"");
  var bigrams=ragQueryBigrams(inputText||"");/* #188 */
  // Entity names already score as entities — their tokens double-dipping as lexical terms
  // just flattens the ranking ("hemlock" +3 entity AND +2 term on every mention).
  (function(){
    var ent=Object.create(null),k,i2,keepT=[];
    for(k in q.input){var tk=npcCoreTokens(k);for(i2=0;i2<tk.length;i2++)ent[tk[i2]]=1;}
    for(i2=0;i2<terms.length;i2++){if(!ent[terms[i2]])keepT.push(terms[i2]);}
    terms=keepT;
  })();
  var w=keyedDict(),k,hasInput=false;
  for(k in q.input){w[k]=3;hasInput=true;}
  // Party members are in nearly every entry — weak signal at best, and when the input NAMES
  // someone (a directed question), companions-standing-nearby is pure noise: weight 0.
  for(k in q.scene){if(!w[k]){var pw=q.party[k]?(hasInput?0:1):2;if(pw)w[k]=pw;}}
  // Duplicate-key groups share ONE weight: entries indexed at write time may carry any of the
  // duplicate names ("Hemlock" vs the collapsed "Sheriff Belor Hemlock"); alias them, and zero
  // out double-counting when an entry lists several names from the same group.
  var gRoot=keyedDict();
  for(k in q.groups){gRoot[k]=k;var gi;for(gi=0;gi<q.groups[k].length;gi++){gRoot[q.groups[k][gi]]=k;if(w[k]&&!w[q.groups[k][gi]])w[q.groups[k][gi]]=w[k];}}
  var qws=keyedDict(),qi;for(qi=0;qi<q.quests.length;qi++)qws[q.quests[qi].toLowerCase()]=1;
  // Skip only what the live conversation actually covers. The old fixed 10-turn skip assumed
  // sessionLog holds ~10 turns — false in mature campaigns, where summarize fires every ~2
  // turns and left a DEAD ZONE 3–10 turns back: too old for sessionLog, too recent for
  // retrieval (the t165 Frizwick-quiz failure). Floor of 2 (the current exchange is always
  // in context); grows with sessionLog depth in young campaigns where the log runs long.
  // #271③ (f48): NO +1 — pairs↔turns are 1:1 (bk pairs included: they consumed a turn++ too),
  // so P pairs cover t=T−P+1..T and the cut must sit at exactly T−P. The +1 left GM turn T−P
  // in NEITHER verbatim channel, and because each new turn advances T and P together, the same
  // boundary turn stayed invisible until the second-next summarize.
  var skipN=Math.max(2,Math.ceil(((typeof sessionLog!=="undefined"&&sessionLog)?sessionLog.length:0)/2));
  var cutT=worldState.turn-skipN;
  var cands=[],names=null,i,j;
  // Pass 1: backfill missing indexes + per-term document frequency over eligible entries.
  // IDF makes rare words dominate ("broadsheet": ~4 entries → strong; "keep": everywhere →
  // ~nothing) without a hand-tuned stoplist — the t164 lesson. Deterministic, no vectors.
  var elig=[],df=[],N=0,bdf=[];
  var _echo=(typeof ragEchoGate==="function")?ragEchoGate():null,_echoSkipped=0;/* #469 ⑥: while the earlier adventures are held, an excerpt that retells one is not evidence the street would repeat */
  for(j=0;j<terms.length;j++)df.push(0);
  for(j=0;j<bigrams.length;j++)bdf.push(0);
  for(i=0;i<tr.length;i++){
    var en0=tr[i];
    if(en0.r!=="gm")continue;
    if(en0.bk)continue; // typed bookkeeping receipts are instrumentation, never episodic evidence
    if(en0.t>cutT)continue;
    if(en0.rc||en0.rf||en0.db)continue; // db: #300 dead branch — the turns after the last camp that a death unwrote; never episodic truth. rc: [RETCON:]-marked — superseded or correcting narration; rf: a #197 model-refusal turn — meta-voice, non-canon. Neither is ever episodic truth
    var prev0=i>0&&tr[i-1].r==="player"?String(tr[i-1].x).toLowerCase():"";
    // Meta-exchange filter: a player turn opening with "GM:" is an out-of-character question
    // ABOUT the record (memory quiz, correction), and the response is recall chatter — often
    // confabulated — not a scene. Left in the index, these echoes outrank the origin scenes
    // they quote (the t164 broadsheet displacement) and preserve false corrections (the t160
    // pin-grab). Excluded from candidacy AND from the IDF document set.
    if(/^\s*gm\s*[:,]/.test(prev0))continue;
    if(_echo&&typeof momentEchoWords==="function"&&momentEchoWords(String(en0.x),_echo.prior,_echo.names)){_echoSkipped++;continue;}/* #469 ⑥: the Village t212 lien line came back through here after every other channel was closed */
    if(!en0.e){if(!names)names=ragKnownNames();en0.e=ragBackfillEntry(en0,names);}
    var low0=String(en0.x).toLowerCase();
    var hits0=[],bhits0=[];
    for(j=0;j<terms.length;j++){var h=low0.indexOf(terms[j])>=0||(prev0&&prev0.indexOf(terms[j])>=0);hits0.push(h);if(h)df[j]++;}
    for(j=0;j<bigrams.length;j++){var bh=low0.indexOf(bigrams[j])>=0||(prev0&&prev0.indexOf(bigrams[j])>=0);bhits0.push(bh);if(bh)bdf[j]++;}/* #188: literal-phrase containment — hyphenated variants miss, deterministic and conservative */
    elig.push({i:i,en:en0,hits:hits0,bhits:bhits0});
    N++;
  }
  if(_echoSkipped&&typeof console!=="undefined")console.info("[rag] #469 ⑥ "+_echoSkipped+" excerpt(s) withheld — they retell an earlier adventure the street is not talking about");
  // Pass 2: score. Entity/location/quest overlap gates; IDF-weighted term hits rank.
  // Write-time index names can be ORPHANED by a later [NPC_MERGE:] — entries stamped
  // e.n=["Hemlock"] stop matching once that key is deleted from memory.npcs (the t198
  // broadsheet regression: the origin scene went invisible after the user's Hemlock merges).
  // resolveNpcName bridges them (the merge registered the duplicate as an alias); memoized —
  // resolveNpcName scans all NPC keys and a mature transcript re-checks the same few names.
  var _res=keyedDict();
  function _resolveIdx(nm){if(_res[nm]===undefined)_res[nm]=resolveNpcName(nm);return _res[nm];}
  for(i=0;i<elig.length;i++){
    var en=elig[i].en;
    var sc=0,seenG=keyedDict();
    for(j=0;j<en.e.n.length;j++){
      var enNm=en.e.n[j];
      if(!w[enNm]){var rn=_resolveIdx(enNm);if(!w[rn])continue;enNm=rn;}
      var root=gRoot[enNm]||enNm;
      if(seenG[root])continue; // one score per person, however many duplicate keys an entry carries
      seenG[root]=1;
      sc+=w[enNm];
    }
    if(q.loc&&(typeof locSame==="function"?locSame(en.e.l,q.loc):en.e.l===q.loc))sc+=2;/* #156B: historical scenes stamped under a merged name still score for the canonical place (the A0 arm-2 property) */
    for(j=0;j<(en.e.q||[]).length;j++){if(qws[en.e.q[j].toLowerCase()])sc+=1;}
    /* #188: the bigram bonus lives OUTSIDE the single-word 8-cap, and a strong-enough phrase
       match QUALIFIES on its own (the sc>0 gate used to mean input words could only RANK
       entries that entity/location/quest overlap had already admitted — a directed "do you
       remember the <place>" question could never open the gate for its own scene). df-bounded:
       "wine cellar" at df=2 can lift exactly the 2 entries that contain it, nothing else. */
    var blex=0,bMaxDf=Math.max(3,Math.ceil(N*0.01));/* a phrase in >1% of entries identifies nothing — "last time" lifted unrelated scenes to 19-21 in the first field run */
    for(j=0;j<bigrams.length;j++){if(elig[i].bhits[j]&&bdf[j]<=bMaxDf)blex+=Math.log((N+1)/(bdf[j]+1));}
    blex=Math.min(RAG_BIGRAM_CAP,blex*RAG_BIGRAM_W);
    /* #224: the rare-WORD lane — words under the SAME 1% ceiling bigrams use score outside the
       8-cap, so near-decisive IDF ("paralytic", df 4) can no longer be flattened to less than
       standing-near-the-right-people. Rare words still also count inside the capped lane below —
       the bigram lane tolerates the same constituent overlap, and the capped lane is saturated in
       exactly the cases this lane exists for. */
    var rlex=0;
    for(j=0;j<terms.length;j++){if(elig[i].hits[j]&&df[j]<=bMaxDf)rlex+=Math.log((N+1)/(df[j]+1));}
    rlex=Math.min(RAG_RARE_CAP,rlex*RAG_RARE_W);
    if(sc>0){
      var lex=0;
      for(j=0;j<terms.length;j++){if(elig[i].hits[j])lex+=Math.log((N+1)/(df[j]+1));}
      sc+=Math.min(8,lex*1.5)+blex+rlex;
    }else if(blex>=RAG_BIGRAM_QUALIFY||rlex>=RAG_RARE_QUALIFY){sc=blex+rlex;}
    if(sc>0)cands.push({i:elig[i].i,t:en.t,sc:sc});
  }
  if(!cands.length)return "";
  // Ties break toward the OLDEST entry — for episodic recall the origin scene (where a thing
  // was first said/done) beats its later echoes, and the proximity dedupe below then drops
  // the echoes instead of the origin.
  cands.sort(function(a,b){return b.sc-a.sc||a.t-b.t;});
  ragRetrieve._cands=cands.slice(0,12); // introspection hook for forensics/tuning (no runtime cost)
  // Proximity dedupe: adjacent turns are usually one scene, so don't spend two slots on
  // filler — BUT a neighbor scoring near-par with the picked entry likely holds the other
  // half of the answer (Q&A exchanges span turns; the t164 broadsheet quiz), so near-equals
  // survive and only clearly-weaker neighbors are dropped.
  var picked=[],pi,pj;
  for(pi=0;pi<cands.length&&picked.length<RAG_MAX;pi++){
    var apart=true;
    for(pj=0;pj<picked.length;pj++){
      if(Math.abs(picked[pj].t-cands[pi].t)<3&&cands[pi].sc<picked[pj].sc*0.75){apart=false;break;}
    }
    if(apart)picked.push(cands[pi]);
  }
  picked.sort(function(a,b){return a.t-b.t;});
  var out=[],used=0;
  for(pi=0;pi<picked.length;pi++){
    var g=tr[picked[pi].i];
    var p=picked[pi].i>0&&tr[picked[pi].i-1].r==="player"?tr[picked[pi].i-1]:null;
    var block="[Turn "+g.t+(g.e&&g.e.l?" — "+g.e.l:"")+"]"+(p?"\nPlayer: "+ragTrim(p.x,150):"")+"\nGM: "+ragTrim(g.x,700);
    if(used+block.length>RAG_BUDGET)break;
    out.push(block);used+=block.length;
  }
  if(!out.length)return "";
  return "PAST SCENE EXCERPTS — verbatim moments from earlier in this campaign, retrieved because they involve the people, places, or quests in the current scene. This is HISTORY (oldest first): attitudes, alliances, locations, and stakes may have CHANGED since — the CURRENT state blocks above are the truth and override anything here. Use these for continuity only: exact wording of promises, shared history, callbacks.\n"+out.join("\n")+"\n\n";
}
// ── #148 Phase 1: archived-chapter retrieval ─────────────────────────────────────────────────
// The chapter archive (memory.archive.chapters — everything evicted past the live cap-10) had
// ZERO read paths: at t1549 the always-injected history spanned ~35 turns while 200+ chapters
// sat unreachable. The recall gate (audits/AUDIT_recall_gate_v1.573.md) measured retrieval as
// the higher-yield arm when it hits (5-6/10 questions with verbatim detail) and ruled it ships
// FIRST, inside the product's existing subordination guardrails — the override header is the
// mitigation for the gate's one confident-misattribution failure. READ-SIDE ONLY, like the rest
// of this section: retrieval never writes to memory.archive (entity scans live in a RAM memo,
// never persisted — a deliberate, conservative deviation from the transcript's persisted .e
// backfill, keeping the archive purely storage as its P12 comment promises).
var RAG_CHAP_MAX=2;       // chapter summaries served per turn
var RAG_CHAP_BUDGET=1400; // chars (~350 tok) — the block stays a garnish, never a second prompt
var RAG_CHAP_SKIP=8;      // newest N chapters excluded: STORY SO FAR injects them every turn already
var RAG_CHAP_LEX_MIN=3;   // IDF floor for a lexical-only gate-in (see _ragChapterScore)
// Candidate pool, chronological: archived chapters (oldest) then the live list, minus the
// newest RAG_CHAP_SKIP overall. Under 1 candidate → [] → "" (young campaigns byte-unchanged).
function _ragChapterPool(){
  var arch=(memory.archive&&memory.archive.chapters)?memory.archive.chapters:[];
  var pool=arch.concat(memory.chapters||[]);
  return pool.length>RAG_CHAP_SKIP?pool.slice(0,pool.length-RAG_CHAP_SKIP):[];
}
// Per-chapter known-NPC name scan, memoized in RAM only (never written to the pool objects —
// the no-archive-writes rule above). Rescans when the NPC roster or the pool itself changes.
function _ragChapterEnts(pool){
  var fp=_ragNpcsFp()+"|"+pool.length+"|"+(pool.length?String(pool[0].turn)+"."+String(pool[pool.length-1].turn):"");
  var m=ragChapterRetrieve._entMemo;
  if(m&&m.fp===fp)return m.ents;
  var names=ragKnownNames(),ents=[],i;
  for(i=0;i<pool.length;i++){
    var found=[];
    ragScanNames(String(pool[i].summary||"").toLowerCase(),names,function(nm){if(found.indexOf(nm)<0&&found.length<12)found.push(nm);});
    ents.push(found);
  }
  ragChapterRetrieve._entMemo={fp:fp,ents:ents};
  return ents;
}
// Memo wrapper (the ragRetrieve A2 pattern). Key = the transcript memo's key (a superset of
// everything scoring reads — extra components only cause MISSES, never stale hits) plus the
// chapter pool's own fingerprint, which the transcript key can't see (summarize can archive a
// chapter without touching anything that key hashes).
function ragChapterRetrieve(inputText){
  if(!ragEnabled())return "";
  var pool=_ragChapterPool();
  if(!pool.length)return "";
  var _k=_ragRetrieveKey(inputText)+"|chap|"+pool.length+"|"+String(pool[pool.length-1].turn);
  var _m=ragChapterRetrieve._memo;
  if(_m&&_m.k===_k)return _m.v;
  ragChapterRetrieve._misses++;
  var v=_ragChapterScore(inputText,pool);
  ragChapterRetrieve._memo={k:_k,v:v};
  return v;
}
ragChapterRetrieve._memo=null;ragChapterRetrieve._entMemo=null;ragChapterRetrieve._misses=0; // test hooks
// The scoring pass — returns the PAST CHAPTERS block for buildSysPrompt's volatile half, or "".
// Same query machinery as the transcript pass (entities weighted input>scene, party demoted,
// IDF-weighted rare terms) over the far smaller chapter pool. ONE deliberate widening, ruled by
// the gate audit (both retrieval whiffs were gate failures): a chapter with NO matching entity
// still gates in when its lexical IDF sum clears RAG_CHAP_LEX_MIN — arc-shaped questions often
// carry no entity handle at all (Fable Finding 2), and a rare-term match on a tiny pool is a
// strong signal where a common term (IDF ~0 when it's in every chapter) still scores nothing.
function _ragChapterScore(inputText,pool){
  var q=ragQueryEntities(inputText||"");
  var terms=ragQueryTerms(inputText||"");
  // Entity tokens don't double-dip as lexical terms (same rule as the transcript pass).
  (function(){
    var ent=Object.create(null),k2,i2,keepT=[];
    for(k2 in q.input){var tk=npcCoreTokens(k2);for(i2=0;i2<tk.length;i2++)ent[tk[i2]]=1;}
    for(i2=0;i2<terms.length;i2++){if(!ent[terms[i2]])keepT.push(terms[i2]);}
    terms=keepT;
  })();
  var w=keyedDict(),k,hasInput=false;
  for(k in q.input){w[k]=3;hasInput=true;}
  for(k in q.scene){if(!w[k]){var pw=q.party[k]?(hasInput?0:1):2;if(pw)w[k]=pw;}}
  var gRoot=keyedDict();
  for(k in q.groups){gRoot[k]=k;var gi;for(gi=0;gi<q.groups[k].length;gi++){gRoot[q.groups[k][gi]]=k;if(w[k]&&!w[q.groups[k][gi]])w[q.groups[k][gi]]=w[k];}}
  var qws=keyedDict(),qi;for(qi=0;qi<q.quests.length;qi++)qws[q.quests[qi].toLowerCase()]=1;
  var ents=_ragChapterEnts(pool);
  var lows=[],df=[],i,j;
  for(j=0;j<terms.length;j++)df.push(0);
  for(i=0;i<pool.length;i++){
    var lo=String(pool[i].summary||"").toLowerCase();lows.push(lo);
    for(j=0;j<terms.length;j++){if(lo.indexOf(terms[j])>=0)df[j]++;}
  }
  var N=pool.length,cands=[];
  var _res=keyedDict();
  function _resolveIdx(nm){if(_res[nm]===undefined)_res[nm]=resolveNpcName(nm);return _res[nm];}
  for(i=0;i<pool.length;i++){
    var sc=0,seenG=keyedDict();
    for(j=0;j<ents[i].length;j++){
      var enNm=ents[i][j];
      if(!w[enNm]){var rn=_resolveIdx(enNm);if(!w[rn])continue;enNm=rn;} // merge-orphan bridge
      var root=gRoot[enNm]||enNm;
      if(seenG[root])continue;
      seenG[root]=1;
      sc+=w[enNm];
    }
    for(k in qws){if(lows[i].indexOf(k)>=0)sc+=1;}
    var lex=0;
    for(j=0;j<terms.length;j++){if(lows[i].indexOf(terms[j])>=0)lex+=Math.log((N+1)/(df[j]+1));}
    if(sc>0)sc+=Math.min(8,lex*1.5);
    else if(lex>=RAG_CHAP_LEX_MIN)sc=lex; // the ruled gate widening — lexical-only entry
    if(sc>0)cands.push({i:i,t:pool[i].turn,sc:sc});
  }
  if(!cands.length)return "";
  cands.sort(function(a,b){return b.sc-a.sc||a.t-b.t;}); // ties toward the OLDEST (origin over echo)
  var picked=cands.slice(0,RAG_CHAP_MAX);
  picked.sort(function(a,b){return a.t-b.t;});
  var out=[],used=0,pi;
  for(pi=0;pi<picked.length;pi++){
    var idx=picked[pi].i;
    // A chapter's .turn stamps the END of its window; the previous chapter's turn bounds the start.
    var from=idx>0&&typeof pool[idx-1].turn==="number"?pool[idx-1].turn+1:1;
    var block="[Chapter — turns ~"+from+"-"+String(pool[idx].turn)+"]\n"+ragTrim(pool[idx].summary,700);
    if(used+block.length>RAG_CHAP_BUDGET)break;
    out.push(block);used+=block.length;
  }
  if(!out.length)return "";
  return "PAST CHAPTERS — compressed summaries of earlier stretches of this campaign, retrieved because they touch the people, places, or topics in play right now. This is HISTORY (oldest first): attitudes, alliances, and stakes may have CHANGED since — the CURRENT state blocks above are the truth and override anything here. Use these for continuity, callbacks, and how-the-story-got-here, never as current fact.\n"+out.join("\n")+"\n\n";
}
// ── #433: CARRIED HISTORY retrieval ──────────────────────────────────────────────────────────
// (owner test 2026-09-21, t92 — asked how they met, Silas and Nyla invented a wagon wheel; their true record sat on their
// library sheets in the save and reached no prompt.) What a NON-PARTY character lived before this campaign — their
// sheet's story beats, defining moments, bonds, motivation, backstory — is a third READ-ONLY pool beside the transcript
// and chapter passes. Served ONLY when the player's action NAMES them: no scene-presence weight (the owner's "don't
// spam every prompt with the backlog"); a fact qualifies by naming an input entity, ranks by how many named people it
// covers plus the IDF term lane, ties toward the OLDEST (origin over echo — "how did you meet" is the earliest record),
// deduped across sheets (a shared moment sits on both), capped and budgeted, volatile half only. Party members are
// excluded (their moments ride the companion block already). Nothing here writes a sheet; entity scans live in a RAM
// memo keyed by the pool's own fingerprint, so an edited sheet is never served stale.
var RAG_CARRIED_MAX=6;       // facts served per turn
var RAG_CARRIED_BUDGET=1400; // chars — a garnish, never a second prompt
var RAG_CARRIED_HEADER="CARRIED HISTORY — what these people lived BEFORE this campaign, from their own records. This is CANON: answer from it and build on it; if narration earlier in this session told any of these events differently, the record wins and the earlier telling was an error — correct it in character; where the record is silent, invent nothing that contradicts it. Oldest first:";
function _ragCarriedPool(){
  var pool=[],seen=Object.create(null),i,j,n=(typeof worldState!=="undefined"&&worldState&&worldState.npcs)||[];
  function add(who,text,camp,turn,kind){var t=String(text||"").trim();if(!t)return;var key=t.toLowerCase();if(seen[key])return;seen[key]=1;pool.push({who:who,text:t,camp:camp||null,turn:(typeof turn==="number")?turn:0,kind:kind});}
  for(i=0;i<n.length;i++){
    var r=n[i];if(!r||r.partyMember||!r.charSheet||!r.name)continue;var cs=r.charSheet;
    for(j=0;j<(cs.storyBeats||[]).length;j++){var sb=cs.storyBeats[j];if(sb)add(r.name,sb.text,sb.camp,sb.turn,"beat");}
    for(j=0;j<(cs.coreMemories||[]).length;j++){var cm=cs.coreMemories[j];if(cm)add(r.name,cm.text,cm.camp,cm.turn,"moment");}
    for(j=0;j<(cs.relationships||[]).length;j++){var rl=cs.relationships[j];if(!rl||!rl.entity||!(rl.bond||rl.dynamic))continue;
      add(r.name,r.name+" ↔ "+rl.entity+(rl.bond?" — bond: "+rl.bond+(rl.bondTurn!=null?" (t"+rl.bondTurn+")":""):"")+(rl.dynamic?"; dynamic: "+rl.dynamic+(rl.dynamicTurn!=null?" (t"+rl.dynamicTurn+")":""):""),null,(typeof rl.bondTurn==="number")?rl.bondTurn:0,"bond");}
    if(cs.motivation)add(r.name,r.name+"'s motivation: "+cs.motivation,null,0,"motivation");
    if(cs.backstory)add(r.name,r.name+"'s past: "+ragTrim(cs.backstory,300),null,0,"backstory");
  }
  return pool;
}
function _ragCarriedFp(pool){var s="",i;for(i=0;i<pool.length;i++)s+=""+pool[i].who+"|"+pool[i].text;return pool.length+"."+_ragDjb2(s);}
// Per-fact known-NPC scan (the owner's name always counts), memoized in RAM by the pool fingerprint + the roster.
function _ragCarriedEnts(pool,fp){
  var key=fp+"|"+_ragNpcsFp(),m=ragCarriedRetrieve._entMemo;
  if(m&&m.fp===key)return m.ents;
  var names=ragKnownNames(),ents=[],i;
  for(i=0;i<pool.length;i++){
    var found=[pool[i].who];
    ragScanNames(pool[i].text.toLowerCase(),names,function(nm){if(found.indexOf(nm)<0&&found.length<8)found.push(nm);});
    ents.push(found);
  }
  ragCarriedRetrieve._entMemo={fp:key,ents:ents};
  return ents;
}
function ragCarriedRetrieve(inputText){
  if(!ragEnabled())return "";
  var pool=_ragCarriedPool();
  if(!pool.length)return "";
  var fp=_ragCarriedFp(pool),_k=_ragNpcsFp()+"|carried|"+fp+"|"+_ragDjb2(String(inputText==null?"":inputText));
  var _m=ragCarriedRetrieve._memo;
  if(_m&&_m.k===_k)return _m.v;
  ragCarriedRetrieve._misses++;
  var v=_ragCarriedScore(inputText,pool,fp);
  ragCarriedRetrieve._memo={k:_k,v:v};
  return v;
}
ragCarriedRetrieve._memo=null;ragCarriedRetrieve._entMemo=null;ragCarriedRetrieve._misses=0; // test hooks
function _ragCarriedScore(inputText,pool,fp){
  var q=ragQueryEntities(inputText||""),terms=ragQueryTerms(inputText||""),w=keyedDict(),k,any=false;
  for(k in q.input){w[k]=3;any=true;}
  if(!any)return "";/* the action named nobody: nothing is served — presence never spams the prompt */
  var gRoot=keyedDict();
  for(k in q.groups){gRoot[k]=k;var gi;for(gi=0;gi<q.groups[k].length;gi++){gRoot[q.groups[k][gi]]=k;if(w[k]&&!w[q.groups[k][gi]])w[q.groups[k][gi]]=w[k];}}
  (function(){var ent=Object.create(null),k2,i2,keepT=[];for(k2 in q.input){var tk=npcCoreTokens(k2);for(i2=0;i2<tk.length;i2++)ent[tk[i2]]=1;}for(i2=0;i2<terms.length;i2++){if(!ent[terms[i2]])keepT.push(terms[i2]);}terms=keepT;})();
  var ents=_ragCarriedEnts(pool,fp),lows=[],df=[],i,j;
  for(j=0;j<terms.length;j++)df.push(0);
  for(i=0;i<pool.length;i++){var lo=pool[i].text.toLowerCase();lows.push(lo);for(j=0;j<terms.length;j++){if(lo.indexOf(terms[j])>=0)df[j]++;}}
  var N=pool.length,cands=[],_res=keyedDict();
  function _resolveIdx(nm){if(_res[nm]===undefined)_res[nm]=resolveNpcName(nm);return _res[nm];}
  for(i=0;i<pool.length;i++){
    var sc=0,seenG=keyedDict();
    for(j=0;j<ents[i].length;j++){
      var enNm=ents[i][j];
      if(!w[enNm]){var rn=_resolveIdx(enNm);if(!w[rn])continue;enNm=rn;}
      var root=gRoot[enNm]||enNm;
      if(seenG[root])continue;
      seenG[root]=1;
      sc+=w[enNm];
    }
    if(sc<=0)continue;/* the gate: a fact must name someone the action named */
    var lex=0;
    for(j=0;j<terms.length;j++){if(lows[i].indexOf(terms[j])>=0)lex+=Math.log((N+1)/(df[j]+1));}
    sc+=Math.min(8,lex*1.5);
    cands.push({i:i,t:pool[i].turn,sc:sc});
  }
  if(!cands.length)return "";
  cands.sort(function(a,b){return b.sc-a.sc||a.t-b.t;});/* ties toward the OLDEST: origin over echo */
  var picked=cands.slice(0,RAG_CARRIED_MAX);
  picked.sort(function(a,b){return (a.t-b.t)||(a.i-b.i);});
  var out=[],used=0,pi;
  for(pi=0;pi<picked.length;pi++){
    var f=pool[picked[pi].i];
    var line="- ["+(f.camp?f.camp+", ":"")+(f.turn?"t"+f.turn:"carried")+"] "+((f.kind==="beat"||f.kind==="moment")?f.who+" — ":"")+ragTrim(f.text,300);
    if(used+line.length>RAG_CARRIED_BUDGET)break;
    out.push(line);used+=line.length;
  }
  if(!out.length)return "";
  return RAG_CARRIED_HEADER+"\n"+out.join("\n")+"\n\n";
}
/* audit 2026-09-18 B2 (owner ruling): the prompt does not carry every NPC ever met — opts.npcFilter(name) decides which
   KNOWN NPCs ride the line (buildSysPrompt passes the roster rule: recent, HERE, mentioned or in the party); the rest are
   counted, their full records stay in memory.npcs and return through the detail block the moment they are mentioned.
   No opts (Table Talk) = the full list, byte-identical to before. */
/* #464: the same rule for places. On the GM turn (opts passed) VISITED lists every world but at most TOC_SUB_CAP visited
   sub-locations: the most recently visited (node.lastVisit, else firstVisit), kept in their listed order; the rest are
   counted, and GEOGRAPHY names a sub-location in place whenever the party is there. No opts (Table Talk) = every place. */
var TOC_SUB_CAP=30;
// Only new blueprint seeds need this evidence. Reads are pure so retcons, branch changes and
// checkpoint restores cannot retain knowledge from discarded narration. No per-turn cache.
function blueprintKnownPlaces(){
  var nodes=memory.map&&memory.map.nodes||{},entries=typeof _locEntries==="function"?_locEntries():null;
  var names=keyedDict(),known=keyedDict(),keys=Object.keys(nodes),pending=[],i,j,k,r;
  function add(key,name){if(typeof name!=="string"||!name.trim())return;var low=name.trim().toLowerCase();if(names[key].indexOf(low)<0)names[key].push(low);}
  for(i=0;i<keys.length;i++){
    k=keys[i];r=typeof locResolve==="function"?locResolve(k):k;var n=nodes[r];
    if(!n||!n.blueprintSeeded||n.visits>0||n.parent||names[r])continue;
    names[r]=[];pending.push(r);add(r,r);add(r,typeof locDisplayLeaf==="function"?locDisplayLeaf(r):r);
  }
  if(!pending.length)return known;
  if(entries)Object.keys(entries).forEach(function(key){
    var resolved=locResolve(key);if(!names[resolved])return;
    if(key.indexOf("|")<0)add(resolved,key);
    (entries[key].aliases||[]).forEach(function(alias){if(typeof alias==="string"&&alias.indexOf("|")<0&&locResolve(alias)===resolved)add(resolved,alias);});
  });
  var tr=worldState&&worldState.transcript||[];
  for(i=0;i<tr.length&&pending.length;i++){
    var e=tr[i];if(!e||e.r!=="gm"||typeof e.x!=="string"||e.bk||e.rf||e.rc||e.db)continue;
    var text=cleanTxt(e.x).toLowerCase();
    for(j=pending.length-1;j>=0;j--){r=pending[j];for(k=0;k<names[r].length;k++)if(ragHasWord(text,names[r][k])){known[r]=true;pending.splice(j,1);break;}}
  }
  return known;
}
/* #464 (2026-10-13, the acceptance deep dive): WHERE a place is listed derives from its PARENT pointer, never its key. A merge or
   a repair moves the pointer and freezes the key (locReparent: "children by key — only the parent pointer moves"), so a key's
   prefix can be a dead world, an alias, or the road the place was first named from. Runelords t2477_REPAIRED served
   "Varisia - North Road — Charred Barrel - Common Room" for a room under Sandpoint — Charred Barrel, and "Sandpoint Temple —
   Corven Coldwater's Shop" for a shop under Sandpoint — Sandpoint Temple (the #269③ NAMING clause: a served name invites the GM
   to re-emit it). The chain follows resolved parents up to the world; a node without a parent, and a key with no node (a legacy
   store key, P9), render the key the legacy way — byte-identical to before on every save without a re-pointed node. */
function tocPlacePath(key){
  var out=[],cur=key,guard=0,seen=keyedDict();
  while(cur!=null&&cur!==""&&guard++<12){
    var r=String((typeof locResolve==="function")?locResolve(cur):cur);
    if(seen[r]){if(typeof console!=="undefined")console.warn("[memory] place chain CYCLE at '"+r+"' — the parent pointers loop; listing what resolved");break;}
    seen[r]=1;
    var p=r.lastIndexOf("|"),leaf=(typeof locDisplayLeaf==="function")?locDisplayLeaf(r):(p<0?r:r.slice(p+1));
    var n=memory.map&&memory.map.nodes?memory.map.nodes[r]:null;
    if(n&&n.parent){out.unshift(leaf);cur=n.parent;continue;}
    out.unshift(p<0?leaf:r.slice(0,p).split("|").join(" — ")+" — "+leaf);break;
  }
  return out.join(" — ");
}
function memoryTOC(opts){
  /* audit 2026-11-19, K2: opts.audience==="player" (Table Talk) — only the characters play has DISCOVERED (the World State
     panel's rule, owner 2026-11-13), no count of the hidden ones, and none of the GM's pending events. */
  var lines=[],i,_player=!!(opts&&opts.audience==="player");
  // RAG flag ON puts the TOC on a diet (same flag as retrieval — RAG_MEMORY.md §3.4):
  // lore filtered to scene-relevant + the most recent 8 (cap 12), and the CHAPTER SUMMARIES
  // section dropped (it duplicates the STORY SO FAR block, which injects the last 8
  // eventHistory summaries every turn anyway). Flag OFF must produce today's output
  // byte-for-byte — enforced by an engine test; do not restructure the off-path strings.
  var _diet=typeof ragEnabled==="function"&&ragEnabled();
  // B3: dead NPCs stay listed (they're still known) but carry the marker — an unannotated name
  // read as alive. No dead NPCs → byte-identical to the pre-B3 line (the flag-off TOC contract).
  var nk=Object.keys(memory.npcs);if(nk.length){var _nkS=[],_nki,_nkFold=0,_nkF=_player?function(nm){var _w=(typeof wsNpcByName==="function")?wsNpcByName(nm):null,_m=memory.npcs[nm]||{};/* review of 2438cfd7: a record with NO roster row was filed by the summariser, from play — it is discovered by being there; a roster row (the seeded cast has one, with the blueprint's notes as its knowledge) needs play evidence, and an event is some */if(!_w)return !!(_m.dead||(_m.knowledge&&_m.knowledge.length)||(_m.events&&_m.events.length)||_m.firstEncounter||_m.lastSeenAt||_m.lastMentioned);return npcDiscovered(_w,_m)||!!(_m.events&&_m.events.length);}:(opts&&typeof opts.npcFilter==="function")?opts.npcFilter:null;for(_nki=0;_nki<nk.length;_nki++){if(memoryNpcIsPlayer(nk[_nki]))continue;if(_nkF&&!_nkF(nk[_nki])){_nkFold++;continue;}_nkS.push(memory.npcs[nk[_nki]]&&memory.npcs[nk[_nki]].dead?nk[_nki]+" (dead)":nk[_nki]);}if(_player)_nkFold=0;if(_nkS.length||_nkFold)lines.push("KNOWN NPCs: "+_nkS.join(", ")+(_nkFold?(_nkS.length?"; ":"")+"+"+_nkFold+" other"+(_nkFold===1?"":"s")+" on record (named when mentioned or when the party returns to where they were last seen)":""));}
  // P9 (audit): blueprint import pre-files every location, so a flat "VISITED:" line told
  // the GM the party had already been to end-game sites (familiarity/spoiler drift). Split
  // on the map node's visit count; entries with NO node data are legacy saves — keep them
  // VISITED so old campaigns don't change behavior. Intentional change to BOTH rag paths.
  // #269③ (f39): keys are STORAGE, never names — a served key invites the GM to re-emit it (the
  // stable-half NAMING clause). Each key resolves through the identity overlay (resolved twins and
  // merge residue dedupe), pipe paths render " — " over ALL segments with a repair-set display name
  // for the leaf, and entries join "; " so a comma-bearing name stays one entry. Pipe keys reach
  // memory.locations only from legacy saves and blueprint seeding.
  // #464: the node store is the record of visited places (sub-locations and every world node minted
  // without fileLocation live ONLY there); memory.locations is the P9 bridge. The key set is the
  // union, legacy keys first so a world-only campaign's lines stay byte-identical. An unvisited
  // sub-location is left out: it is local knowledge the geo block serves in place.
  var lk=Object.keys(memory.locations);
  if(memory.map&&memory.map.nodes)lk=lk.concat(Object.keys(memory.map.nodes));
  if(lk.length){
    var _vis=[],_known=[],_bpKnown=blueprintKnownPlaces(),_locSeen=keyedDict(),_vk,_subs=[],_subCap=opts?TOC_SUB_CAP:Infinity,_subFold=0;if(_player)_subCap=Infinity;/* K2: Table Talk passes opts now and still lists every visited place (#464) */
    for(_vk=0;_vk<lk.length;_vk++){
      var _lkR=(typeof locResolve==="function")?locResolve(lk[_vk]):lk[_vk];
      if(_locSeen[_lkR])continue;_locSeen[_lkR]=1;
      var _vn=memory.map&&memory.map.nodes?memory.map.nodes[_lkR]:null;
      if(_vn&&!(_vn.visits>0)&&_vn.parent)continue;
      var _lkD=tocPlacePath(_lkR);/* #464 (2026-10-13): the parent chain names the place, never the key's prefix */
      if(_vn&&!(_vn.visits>0)){if(!_vn.blueprintSeeded||_bpKnown[_lkR])_known.push(_lkD);}else _vis.push(_lkD);
      if(_vn&&_vn.visits>0&&_vn.parent)_subs.push({i:_vis.length-1,r:_vn.lastVisit||_vn.firstVisit||0});
    }
    if(_subs.length>_subCap){/* selection decides membership, not order: the folded entries drop out of the listed order */
      _subs.sort(function(a,b){return (b.r-a.r)||(a.i-b.i);});
      for(_vk=_subCap;_vk<_subs.length;_vk++)_vis[_subs[_vk].i]=null;
      _subFold=_subs.length-_subCap;
      _vis=_vis.filter(function(x){return x!==null;});
    }
    if(_vis.length||_subFold)lines.push("VISITED: "+_vis.join("; ")+(_subFold?(_vis.length?"; ":"")+"+"+_subFold+" more visited place"+(_subFold===1?"":"s")+" on record (named in GEOGRAPHY when the party is there)":""));
    if(_known.length)lines.push("KNOWN OF (not yet visited): "+_known.join("; "));
  }
  var fe=memory.futureEvents.filter(function(e){return !e.resolved;}).slice(-8);
  if(fe.length&&!_player){var fs=[];for(i=0;i<fe.length;i++)fs.push(fe[i].what+" ("+fe[i].when+")");lines.push("PENDING EVENTS: "+fs.join("; "));}
  if(_player){/* K2 ruling: the events the hero knows of, and no heading when there are none (a bare heading would say something is withheld) */
    var fk=memory.futureEvents.filter(function(e){return !e.resolved&&e.known===true;}).slice(-8).map(function(e){return e.what+" ("+e.when+")";});
    if(fk.length)lines.push("PENDING EVENTS: "+fk.join("; "));
  }
  if(memory.lore.length){
    if(!_diet)lines.push("LORE: "+memory.lore.join("; "));
    else{
      var terms=ragSceneTerms(typeof lastAction==="string"&&lastAction?lastAction:"");
      var kept=[],cut=memory.lore.length-8;
      for(i=0;i<memory.lore.length;i++){
        var ll=String(memory.lore[i]).toLowerCase(),hit=(i>=cut),ti;
        for(ti=0;!hit&&ti<terms.length;ti++){if(ll.indexOf(terms[ti])>=0)hit=true;}
        if(hit)kept.push(memory.lore[i]);
      }
      if(kept.length>12)kept=kept.slice(-12);
      if(kept.length===memory.lore.length)lines.push("LORE: "+kept.join("; "));
      else lines.push("LORE (scene-relevant + recent, "+kept.length+" of "+memory.lore.length+"): "+kept.join("; "));
    }
  }
  if(memory.keyDecisions.length){var d=memory.keyDecisions.slice(-5),ds=[];for(i=0;i<d.length;i++)ds.push("[T"+d[i].turn+"] "+d[i].desc);lines.push("RECENT DECISIONS: "+ds.join("; "));}
  if(memory.chapters.length&&!_diet){var ch=memory.chapters.slice(-3),cs2=[];for(i=0;i<ch.length;i++)cs2.push(ch[i].summary);lines.push("CHAPTER SUMMARIES:\n"+cs2.join("\n"));}
  return lines.join("\n");
}
function memoryNpcDetail(name,opts){if(memoryNpcIsPlayer(name))return"";var n=memory.npcs[name];if(!n)return"";var akaStr=n.aliases&&n.aliases.length?" (aka: "+n.aliases.join(", ")+")":"";var lines=[name+akaStr+(n.pronouns?" ["+n.pronouns+"]":"")+(n.dead?" — DECEASED"+(typeof n.dead==="number"?" (died t"+n.dead+")":""):"")+((n.attitude&&!(typeof sheetTraitLeads==="function"&&sheetTraitLeads(name)))?" — toward you: "+n.attitude:"")/* #460 ①: the sheet plays a traited resident; the summariser's attitude is omitted */],i;var _dWs=(typeof wsNpcByName==="function")?wsNpcByName(name):null;if(_dWs&&_dWs.partyMember&&_dWs.charSheet&&_dWs.charSheet.splitLoc){lines.push("  Currently: AWAY from the party at "+_dWs.charSheet.splitLoc.location+(_dWs.charSheet.splitLoc.sublocation?" ("+_dWs.charSheet.splitLoc.sublocation+")":"")+" — this line is authoritative; any position or activity claim below that contradicts it is STALE history.");}/* #144B: the zero-false-positive counter to legacy stale-posture Knows lines — a pure ADDITION, never suppression (a misclassifying suppressor would hide TRUE canon, the rebuttal-round objection) *//* v1.372: attitude is summarizer-owned and may be legitimately empty — don't render a dangling separator. v1.382: LABELLED — this is disposition toward the PLAYER, a different measurement from npc.status ("mood:" in the roster). Unlabelled, the two read as rival claims about one thing; labelled, they are complementary and the model has nothing to adjudicate. *//* B3: the detail block must carry the death — it fires on any mention */var _abilities=opts&&opts.omitAbilities?"":npcAbilityText(n);if(_abilities)lines.push("  "+_abilities);/* audit 2026-11-19, K1: opts.omitGmOnly — a talk WITH this character is handed this detail and told to speak from it; the authored secret and the blueprint's GM note are for the GM alone */var _gmOnly=!!(opts&&opts.omitGmOnly);var _secret=npcSecretText(n);if(_gmOnly)_secret="";if(_secret)lines.push("  "+_secret);var _auth=npcAuthoredText(n);if(_gmOnly)_auth="";if(_auth)lines.push("  Authored guidance (play outcomes are recorded separately): "+(_auth.length>2000?_auth.slice(0,2000)+" …[truncated]":_auth));if(n.knowledge.length){var _knArr=n.knowledge.slice(),_knDrop=0;var _kn=_knArr.join("; ");while(_kn.length>2000&&_knArr.length>1){_knArr.shift();_knDrop++;_kn=_knArr.join("; ");}/* #144A: shed OLDEST whole facts under the budget — the old head-keep slice(0,2000) cut the NEWEST tail, so stale claims survived while fresh facts vanished (Sol R1) */if(_knDrop)_kn="("+_knDrop+" older facts not shown) "+_kn;if(_kn.length>2000)_kn=_kn.slice(0,2000)+" …[truncated]";/* P8 backstop: one verbose blueprint bio must not blow up the volatile prompt */lines.push("  Knows: "+_kn);}if(n.events.length){var ev=[];for(i=0;i<n.events.length;i++)ev.push("[T"+n.events[i].turn+"] "+n.events[i].note);lines.push("  History: "+ev.join("; "));}var _feW=(typeof wsNpcByName==="function")?wsNpcByName(name):null;if(n.firstEncounter&&!(_feW&&(_feW.resident||typeof _feW.libraryAt==="number")))lines.push("  First met: "+((typeof snippetAtSentence==="function")?snippetAtSentence(n.firstEncounter):n.firstEncounter));/* #481 C11: an imported resident was never met here; the line is a sentence */return lines.join("\n");}
function npcGraphRefuse(reason,R){if(typeof console!=="undefined")console.warn("[npc graph] "+reason);if(R)R.muts.push("⚠ NPC graph REFUSED: "+reason);return false;}
function npcLinkUpsert(nameA, nameB, rel,R){
  nameA=personEntityKey(nameA);nameB=personEntityKey(nameB);
  if(nameA===nameB)return npcGraphRefuse("a character cannot link to themself: "+nameA,R);
  if(!memory.npcGraph)memory.npcGraph={edges:[]};
  var edges=memory.npcGraph.edges,i;
  for(i=0;i<edges.length;i++){
    if((edges[i].a===nameA&&edges[i].b===nameB)||(edges[i].a===nameB&&edges[i].b===nameA)){
      edges[i].rel=rel;edges[i].turn=worldState.turn;return {a:nameA,b:nameB};
    }
  }
  edges.push({a:nameA,b:nameB,rel:rel,turn:worldState.turn});return {a:nameA,b:nameB};
}
function buildNpcGraph(){
  if(!memory.npcGraph)memory.npcGraph={edges:[]};
  var edges=memory.npcGraph.edges||[];
  var player=worldState.character.name;
  // Build adjacency: node → [{other, rel, turn}]
  var adj=keyedDict();
  function addAdj(from,to,rel,turn){if(!adj[from])adj[from]=[];adj[from].push({other:to,rel:rel,turn:turn});}
  // #269② (f38): the W7 bond is THE authoritative player↔NPC claim; a legacy [NPC_LINK:] edge
  // for a pair that has a live bond is SUPPRESSED from the projection (both directions — the
  // edge store keeps its row untouched). Serving both re-created the #61 re-injected-
  // contradiction class ("Morwen(companions)" beside "Morwen(Wife)" every turn, t2097) — and the
  // rival claim is usually ENGINE-seeded: startGame, companion import, and PC swap each plant a
  // "companions" edge with no path to retire it. Display-side precedence, no data change.
  var rels=relationshipRows(worldState.character,null),bonded=keyedDict(),ri;
  for(ri=0;ri<rels.length;ri++){if(rels[ri].bond)bonded[rels[ri].entity]=1;}
  for(var i=0;i<edges.length;i++){
    if((edges[i].a===player&&bonded[edges[i].b])||(edges[i].b===player&&bonded[edges[i].a]))continue;
    addAdj(edges[i].a,edges[i].b,edges[i].rel,edges[i].turn);
    addAdj(edges[i].b,edges[i].a,edges[i].rel,edges[i].turn);
  }
  /* #483: the player's own bonds are no longer added to the adjacency — the graph renders no PLAYER row (the sheet block's
     Bond line is that renderer), and a player-only adjacency fed nothing else. `bonded` above still suppresses the legacy edge. */
  var nodes=Object.keys(adj).filter(function(n){return n!==player;});
  if(!nodes.length)return"";
  var lines=["NPC GRAPH:"];
  /* #483 (Thursday review 2026-10-01, C11): the PLAYER row used to restate the hero's bonds — the same relationshipRows the
     sheet block's "Bond:" line (#61, the protected relationship grounding) renders two screens up, label for label, every
     turn (~200 chars on Village t279). ONE renderer per fact: the sheet carries the hero's bonds; the graph is who knows
     WHOM among the others. The #269② suppression of a legacy player edge beside a live bond stays as it was. */
  // NPC rows
  for(var ni=0;ni<nodes.length;ni++){
    var name=nodes[ni];
    var npc=memory.npcs[name]||{};
    var wsNpc=wsNpcByName(name);/* #7: shared lookup */
    var meta=[];
    if(npc.attitude&&!(typeof sheetTraitLeads==="function"&&sheetTraitLeads(name)))meta.push("toward you: "+npc.attitude);/* v1.382: labelled — see memoryNpcDetail. This is the graph node's disposition, NOT the roster's mood. #460 ①: omitted for a traited sheeted resident. */
    if(wsNpc&&wsNpc.partyMember)meta.push("PARTY");
    if(npc.dead)meta.push("DECEASED");/* B3 */
    if(npc.lastSeenAt)meta.push("last:"+npc.lastSeenAt);
    var header=name+(meta.length?" ("+meta.join(", ")+")":"");
    var links=adj[name].map(function(e){return e.other+"("+e.rel+")"+(e.turn?" [T"+e.turn+"]":"");}).join("  ↔ ");
    lines.push(header+": ↔ "+links);
  }
  // Factions
  var facs=memory.npcGraph.factions||{};var facNames=Object.keys(facs);
  if(facNames.length){
    lines.push("FACTIONS:");
    for(var fi=0;fi<facNames.length;fi++){
      var fn=facNames[fi],fd=facs[fn];
      var fmems=[];var nfMap=memory.npcGraph.npcFactions||{};var nfKeys=Object.keys(nfMap);
      for(var nfk=0;nfk<nfKeys.length;nfk++){var entries=nfMap[nfKeys[nfk]];for(var ej=0;ej<entries.length;ej++){if(entries[ej].faction===fn)fmems.push(nfKeys[nfk]+(entries[ej].role?" ["+entries[ej].role+"]":""));}}
      lines.push("  "+fn+(fd.desc?" -- "+fd.desc:"")+(fmems.length?" | Members: "+fmems.join(", "):""));
    }
    var feEdges=memory.npcGraph.factionEdges||[];
    for(var fe=0;fe<feEdges.length;fe++)lines.push("  "+feEdges[fe].a+" ↔ "+feEdges[fe].b+": "+feEdges[fe].rel);
  }
  // NPC faction membership for non-faction-member NPCs already listed above
  var nfMap2=memory.npcGraph.npcFactions||{};var nfk2=Object.keys(nfMap2);
  for(var ni2=0;ni2<nfk2.length;ni2++){
    var npcN=nfk2[ni2],entries2=nfMap2[npcN];if(!entries2.length)continue;
    if(adj[npcN])continue; // already shown above with links
    lines.push(npcN+": "+entries2.map(function(e){return e.faction+(e.role?" ["+e.role+"]":"");}).join(", "));
  }
  return lines.join("\n")+"\n\n";
}
function factionUpsert(name,desc){
  if(!memory.npcGraph)memory.npcGraph={edges:[],factions:keyedDict(),factionEdges:[],npcFactions:keyedDict()};
  if(!memory.npcGraph.factions)memory.npcGraph.factions=keyedDict();
  var turn=worldState?worldState.turn:0;
  if(!memory.npcGraph.factions[name])memory.npcGraph.factions[name]={desc:desc||"",turn:turn};
  else if(desc)memory.npcGraph.factions[name].desc=desc;
}
function npcFactionSet(npcName,factionName,role,R){
  npcName=personEntityKey(npcName);
  if(memoryNpcIsPlayer(npcName))return npcGraphRefuse("NPC_FACTION cannot assign the player to an NPC faction: "+npcName,R);
  if(!memory.npcGraph)memory.npcGraph={edges:[],factions:keyedDict(),factionEdges:[],npcFactions:keyedDict()};
  if(!memory.npcGraph.npcFactions)memory.npcGraph.npcFactions=keyedDict();
  var turn=worldState?worldState.turn:0;
  if(!memory.npcGraph.npcFactions[npcName])memory.npcGraph.npcFactions[npcName]=[];
  var entries=memory.npcGraph.npcFactions[npcName],i;
  for(i=0;i<entries.length;i++){if(entries[i].faction===factionName){entries[i].role=role||entries[i].role;entries[i].turn=turn;return true;}}
  entries.push({faction:factionName,role:role||"",turn:turn});
  // Auto-register faction if not known
  if(!memory.npcGraph.factions)memory.npcGraph.factions=keyedDict();
  if(!memory.npcGraph.factions[factionName])memory.npcGraph.factions[factionName]={desc:"",turn:turn};
  return true;
}
function factionLinkUpsert(facA,facB,rel){
  if(!memory.npcGraph)memory.npcGraph={edges:[],factions:keyedDict(),factionEdges:[],npcFactions:keyedDict()};
  if(!memory.npcGraph.factionEdges)memory.npcGraph.factionEdges=[];
  var turn=worldState?worldState.turn:0,i,edges=memory.npcGraph.factionEdges;
  for(i=0;i<edges.length;i++){if((edges[i].a===facA&&edges[i].b===facB)||(edges[i].a===facB&&edges[i].b===facA)){edges[i].rel=rel;edges[i].turn=turn;return;}}
  edges.push({a:facA,b:facB,rel:rel,turn:turn});
}
// ── #28 summarize-tail retention ───────────────────────────────────────────────
// summarize() used to clear sessionLog to ZERO, so in mature campaigns (where it fires every
// ~2 exchanges) the GM's verbatim window was ~2 turns deep and object-level facts evaporated
// at every boundary — the GM then confabulated recalls (the t160 pin-grab incident). Now a
// short tail of the just-summarized exchanges stays in sessionLog as live context, and
// worldState.sessKept marks how many leading messages a past extraction already covered:
// sessionTokens() counts only what's PAST the marker (the retained tail can't re-trip
// SUMMARIZE_AT — no thrash) and summarize() extracts only from the marker on (no exchange
// is ever filed to memory twice). Extraction richness itself is unchanged (read-side only).
function sessKeptStart(){
  var k=(typeof worldState!=="undefined"&&worldState&&worldState.sessKept)||0;
  return (k>0&&k<=sessionLog.length)?k:0; // stale marker (import/clear/re-roll) fails safe: recount everything
}
/* audit 2026-11-19, M2: `upTo` — how far into the session log the extraction that is being committed read. Normally the
   whole log; after a failed save and a retry, exchanges played in between lie beyond it. They are kept, and only what was
   read is marked as filed (sessKept). */
function retainSessionTail(upTo){
  var keep=[],tok=0,i=sessionLog.length;
  while(i>=2&&keep.length/2<SUMMARY_KEEP_EX){
    var u=sessionLog[i-2],a=sessionLog[i-1];
    var pairTok=Math.ceil((u.content.length+a.content.length)/4);
    if(keep.length&&tok+pairTok>SUMMARY_KEEP_TOK)break; // newest pair always kept; older pairs only within budget
    keep.unshift(u,a);tok+=pairTok;i-=2;
  }
  var filed=(typeof upTo==="number"&&upTo>=0&&upTo<sessionLog.length)?upTo:sessionLog.length;
  if(filed<i){i=filed;keep=sessionLog.slice(i);}/* exchanges the extraction never read are older than the normal tail: kept all the same */
  sessionLog=keep;
  if(typeof worldState!=="undefined"&&worldState)worldState.sessKept=filed-i;
}
/* Entry guards (v1.439, F8 — brief A probe F): a null/malformed sessionLog entry used to throw
   HERE, before summarize()'s try even existed — no catch, no report, no retry counter. */
function sessionTokens(){var total=0,i;for(i=sessKeptStart();i<sessionLog.length;i++){var _se=sessionLog[i];if(_se&&!_se.bk&&_se.content!=null)total+=String(_se.content).length;}return Math.ceil(total/4);}
// ── #57 reveal-commitment: knowledge supersession + fork hints ───────────────────
// Serve-side of leg A (see DOC/todos_completed/todo_57_reveal_commitment.md): the extractor can only retire a
// fact it can quote EXACTLY, so summarize() hands it the on-file knowledge lines for the NPCs
// this window actually mentions (ragScanNames — the same deterministic detection the RAG index
// uses). Also names the detected keys explicitly so sameNpc proposals use exact-key vocabulary.
// Budget-capped: a truncated list is flagged so the extractor knows it is partial.
var RECORDED_FACTS_BUDGET=2000;
function buildRecordedFactsBlock(windowText){
  if(typeof memory==="undefined"||!memory||!memory.npcs)return"";
  var low=String(windowText||"").toLowerCase();if(!low)return"";
  var det=[];
  ragScanNames(low,ragKnownNames(),function(nm){if(det.indexOf(nm)<0)det.push(nm);});
  if(!det.length)return"";
  var lines=[],used=0,truncated=false,i,j;
  for(i=0;i<det.length&&!truncated;i++){
    var n=memory.npcs[det[i]];
    if(!n||!n.knowledge||!n.knowledge.length)continue;
    for(j=0;j<n.knowledge.length;j++){
      var ln="- "+det[i]+": "+n.knowledge[j];
      if(used+ln.length>RECORDED_FACTS_BUDGET){truncated=true;break;}
      lines.push(ln);used+=ln.length+1;
    }
  }
  var out="\nPEOPLE ON FILE mentioned in this session: "+det.join(", ")+"\n";
  if(lines.length)out+="RECORDED FACTS on file for them"+(truncated?" (list truncated)":"")+" -- if this session REVEALS one of these is now wrong, outdated, or superseded (an identity confirmed, a secret exposed, a belief corrected), copy its EXACT text into supersededFacts 'old' with the replacement fact in 'new'. Only report what this session's events actually establish.\n"+lines.join("\n")+"\n";
  out+="If this session CONFIRMS that two of the people on file are the SAME person, report the pair in sameNpc using their exact names from the list above.\n";
  return out;
}
// Audit #10 (AUDIT_FABLE_07_16_2026): the chapter-filing block existed TWICE — in
// applySummaryExtract below and in the degraded-summarize fallback inside summarize()'s catch —
// so a cap/archive change edited in one place silently forked the P12 discipline. ONE routine
// now, byte-identical to both former inline copies: push {turn,summary} → cap-10 shift routing
// the evicted chapter to memory.archive via memArchive() (never vanishes) → eventHistory
// "[T<turn>] <summary>" push → cap-8 shift.
function fileChapter(turn,summary){
  memory.chapters.push({turn:turn,summary:summary});
  if(memory.chapters.length>10)memArchive().chapters.push(memory.chapters.shift());
  worldState.eventHistory.push("[T"+turn+"] "+summary);
  if(worldState.eventHistory.length>8)worldState.eventHistory.shift();
}
// ── #148 Phase 2: ERAS — the third story-memory tier ─────────────────────────────────────────
// Chapters compress the session; eras compress ARCHIVED chapters. The recall gate ruled the era
// arm the always-on spine (zero confabulation across the run — the property an always-injected
// tier must have; it carried the arc-scale questions the retrieval gate structurally misses).
// Era records are provenance-stamped and REBUILDABLE: chapters are immutable, so a bad era can
// always be re-compiled from its sourceChapterTurns (the launder-a-mistake objection answered).
// WRITE SIDE lives here beside fileChapter; the read side is buildErasBlock (api.js, volatile).
var ERA_CHAP_BATCH=20;      // fallback boundary: compile once this many archived chapters are uncovered
var ERA_MIN_CHAPTERS=3;     // an act boundary cuts an era only with at least this many chapters behind it
var ERAS_BUDGET_CHARS=4000; // ~1000 tok of era text — over it, maintenance merges the two OLDEST eras
function memEras(){if(!memory.eras)memory.eras=[];return memory.eras;}
function eraCoveredEnd(){var e=memEras();return e.length?e[e.length-1].turnRange[1]:0;}
// The boundary rule, ruled 2026-08-08: skeleton act completions win where stamped (an arc can
// straddle a fixed batch — Sol's objection); else every ERA_CHAP_BATCH archived chapters. Acts
// completed before the completedTurn stamp existed (pre-v1.575 saves) simply fall through to
// the batch rule. A stamped boundary with under ERA_MIN_CHAPTERS uncovered chapters is skipped
// (no degenerate one-chapter eras — those chapters roll into the next era instead). Pure and
// deterministic; returns {sources:[chapters], boundary:"act@tN"|"batch"} or null when not due.
function eraNextSources(){
  var arch=(memory.archive&&memory.archive.chapters)?memory.archive.chapters:[];
  var end=eraCoveredEnd(),unc=[],i,j;
  for(i=0;i<arch.length;i++){if(typeof arch[i].turn==="number"&&arch[i].turn>end)unc.push(arch[i]);}
  if(!unc.length)return null;
  var actTurns=[],sk=(typeof worldState!=="undefined"&&worldState)?worldState.skeleton:null;
  if(sk&&sk.acts){for(i=0;i<sk.acts.length;i++){if(sk.acts[i].status==="completed"&&typeof sk.acts[i].completedTurn==="number"&&sk.acts[i].completedTurn>end)actTurns.push(sk.acts[i].completedTurn);}}
  actTurns.sort(function(a,b){return a-b;});
  for(i=0;i<actTurns.length;i++){
    var upto=[];
    for(j=0;j<unc.length;j++){if(unc[j].turn<=actTurns[i])upto.push(unc[j]);}
    if(upto.length>=ERA_MIN_CHAPTERS)return {sources:upto,boundary:"act@t"+actTurns[i]};
  }
  if(unc.length>=ERA_CHAP_BATCH)return {sources:unc.slice(0,ERA_CHAP_BATCH),boundary:"batch"};
  return null;
}
// Era record builder — call BEFORE pushing (turnRange starts where coverage currently ends).
function eraRecord(summary,sources){
  var st=[],i;for(i=0;i<sources.length;i++)st.push(sources[i].turn);
  return {summary:String(summary||"").trim(),turnRange:[eraCoveredEnd()+1,st[st.length-1]],sourceChapterTurns:st,compiledAt:(typeof worldState!=="undefined"&&worldState)?worldState.turn:0};
}
function erasOverBudget(){var e=memEras(),n=0,i;for(i=0;i<e.length;i++)n+=String(e[i].summary||"").length;return n>ERAS_BUDGET_CHARS&&e.length>=2;}
// Merge the two OLDEST eras into one (the recursive over-budget compaction — bounded at any
// campaign length because each merge halves the head of the list). Provenance is the UNION, so
// rebuildability survives arbitrarily many merges.
function eraApplyMerge(summary){
  var e=memEras();if(e.length<2)return false;
  var m={summary:String(summary||"").trim(),turnRange:[e[0].turnRange[0],e[1].turnRange[1]],sourceChapterTurns:e[0].sourceChapterTurns.concat(e[1].sourceChapterTurns),compiledAt:(typeof worldState!=="undefined"&&worldState)?worldState.turn:0};
  memory.eras=[m].concat(e.slice(2));
  return true;
}
// Prompt composers + response appliers — SYNC and pure-ish (appliers mutate memory.eras only on
// a valid response; anything malformed throws and leaves memory untouched), split from the async
// orchestrator so every decision is engine-testable without an API call — the applySummaryExtract
// discipline. The prompts forbid invention outright: the recall gate measured the era arm's
// zero-confabulation property as its shipping requirement — prefer omission over guessing.
function eraCompilePrompt(sources){
  var lines=[],i;for(i=0;i<sources.length;i++)lines.push("[t"+sources[i].turn+"] "+sources[i].summary);
  var ids=typeof buildSummaryIdentityBlock==="function"?buildSummaryIdentityBlock(summaryIdentityTable(lines.join("\n"))):"";
  return "Compress this sequence of RPG campaign chapter summaries into ONE era summary of at most 150 tokens (5-7 tight sentences). Keep: major plot movements, the named characters who mattered, decisive outcomes, permanent changes to people and places. Drop: scene detail, travel, color. What bystanders said about the party's past stays an attitude ('Nyla was glad for Daeris'), never quoted or restated in its particulars. NEVER state anything the chapters do not contain — prefer omission over guessing.\n"+ids+"CHAPTERS (oldest first):\n"+lines.join("\n")+"\nOutput ONLY valid JSON, no markdown: {\"summary\":\"\"}";
}
function eraMergePrompt(eraA,eraB){
  var raw=String(eraA.summary||"")+"\n"+String(eraB.summary||""),ids=typeof buildSummaryIdentityBlock==="function"?buildSummaryIdentityBlock(summaryIdentityTable(raw)):"";
  return "Merge these two consecutive RPG campaign era summaries into ONE era summary of at most 150 tokens. Keep only what still matters at campaign scale; NEVER state anything the eras do not contain.\n"+ids+"ERA 1: "+eraA.summary+"\nERA 2: "+eraB.summary+"\nOutput ONLY valid JSON, no markdown: {\"summary\":\"\"}";
}
function eraApplyCompileResp(resp,due){
  var got=JSON.parse(repairModelJson(resp));
  if(!got||!got.summary||!String(got.summary).trim())throw new Error("era summary empty");
  if(typeof w6ValidateSummary==="function"){var raw=[],_eci,_ect;for(_eci=0;_eci<due.sources.length;_eci++)raw.push(String(due.sources[_eci].summary||""));_ect=summaryIdentityTable(raw.join("\n"));buildSummaryIdentityBlock(_ect);w6ValidateSummary({chapterSummary:String(got.summary)},_ect);}
  memEras().push(eraRecord(got.summary,due.sources));
  var _nr=memEras()[memEras().length-1];
  if(typeof console!=="undefined")console.info("[memory] #148: era compiled ("+due.boundary+") — turns "+_nr.turnRange[0]+"-"+_nr.turnRange[1]+" from "+due.sources.length+" chapters ("+memEras().length+" eras total)");
}
function eraApplyMergeResp(resp){
  var got=JSON.parse(repairModelJson(resp));
  if(!got||!got.summary||!String(got.summary).trim())throw new Error("era merge summary empty");
  if(typeof w6ValidateSummary==="function"){var _emt=summaryIdentityTable(memEras().slice(0,2).map(function(e){return String(e.summary||"");}).join("\n"));buildSummaryIdentityBlock(_emt);w6ValidateSummary({chapterSummary:String(got.summary)},_emt);}
  eraApplyMerge(got.summary);
  if(typeof console!=="undefined")console.info("[memory] #148: era text over budget — two oldest merged ("+memEras().length+" eras remain)");
}
// The maintenance orchestrator — fire-and-forget from summarize()'s success path. ONE model
// call per invocation (a compile, or if none is due, an over-budget merge), so a summarize
// cycle never stacks era work; the next cycle continues. Failure is LOUD and leaves memory
// untouched — the era simply compiles on a later cycle (chapters are immutable, nothing is
// lost by waiting).
var _eraBusy=false;
async function compileEraIfDue(){
  if(_eraBusy)return;
  var due=eraNextSources();
  var mergeDue=!due&&erasOverBudget();
  if(!due&&!mergeDue)return;
  /* audit 2026-11-19, M5: a compile that keeps failing was retried — and billed — at every summarize for the rest of the
     campaign, and said only on the console. After ERA_FAIL_PAUSE failures in a row it waits ERA_FAIL_COOLDOWN_TURNS turns
     before one more try; the failure is on the save (worldState.eraFailure) and on the health readout until a compile
     succeeds. */
  var _ef=worldState&&worldState.eraFailure;
  if(_ef&&_ef.count>=ERA_FAIL_PAUSE&&worldState.turn-(_ef.lastTurn||0)<=ERA_FAIL_COOLDOWN_TURNS)return;
  _eraBusy=true;
  /* Audit 2026-11-19, X1 — THE ERA BELONGS TO THE CAMPAIGN IT WAS COMPILED FROM. This call is fired un-awaited from
     summarize and does not hold `busy`; the player can load another campaign while it runs. Its answer used to be applied
     to whatever was open: campaign A's era for turns 1–200 landed in campaign B (turn 7), was saved, rode every prompt as
     the always-injected spine, and stopped B's own chapters up to turn 200 from ever compiling (eraCoveredEnd). The merge
     branch had the same hole. The mark is taken before the call and checked before the first write; an answer for a
     state that is no longer open writes nothing, and the era compiles in its own campaign at its next summarize. */
  var _eraMark=campaignMark();
  try{
    if(due){
      var resp=await callGM(eraCompilePrompt(due.sources),"You are a compression system. Output ONLY valid JSON. No prose, no markdown, no backticks.",600,null,{kind:"era",noHistory:true});
      if(!campaignStill(_eraMark,"the era compile")){_eraBusy=false;return;}
      eraApplyCompileResp(resp,due);
      saveMem();
    }else{
      var e2=memEras();
      var resp2=await callGM(eraMergePrompt(e2[0],e2[1]),"You are a compression system. Output ONLY valid JSON. No prose, no markdown, no backticks.",600,null,{kind:"era",noHistory:true});
      if(!campaignStill(_eraMark,"the era merge")){_eraBusy=false;return;}
      eraApplyMergeResp(resp2);
      saveMem();
    }
    if(worldState.eraFailure){delete worldState.eraFailure;saveCore();}/* M5: a compile or a merge landed */
  }catch(eErr){
    if(typeof console!=="undefined")console.warn("[memory] #148: era compile failed ("+(eErr&&eErr.message?eErr.message:eErr)+") — memory untouched, retries after a later summarize");
    if(campaignStill(_eraMark,null)){var _efp=worldState.eraFailure&&typeof worldState.eraFailure.count==="number"?worldState.eraFailure.count:0;
      worldState.eraFailure={count:_efp+1,lastTurn:worldState.turn,reason:String((eErr&&eErr.message)||eErr).slice(0,120)};saveCore();
      if(_efp+1===ERA_FAIL_PAUSE&&typeof console!=="undefined")console.warn("[memory] the era compile has failed "+ERA_FAIL_PAUSE+" times running — paused for "+ERA_FAIL_COOLDOWN_TURNS+" turns (audit M5)");}
  }
  _eraBusy=false;
}
// Files one extraction result into memory/worldState — split from summarize() so the filing
// rules (the #29 resolve→expire→file order, near-dup dedupe) are testable without an API call.
// Returns a stats object ({superseded, supersededNames}) so summarize() can surface what was
// retired in the visible "Memory updated" line (#57 — no silent memory surgery).
/* P5① (workdone_sol_review): the CANON-CONTRADICTION tripwire. The t1781 body-double was fed
   by a two-truths state that sat unnoticed for ~100 turns: roster dead=1648 beside knowledge
   text asserting present survival. Detection is deliberately narrow: a dead-stamped roster NPC
   whose knowledge asserts PRESENT-tense survival (is alive / survives / still lives / "now
   rallies…"). Past-tense "survived the raid as a child" is history and never trips. One latch
   at a time, per-NPC cooldown, GM-decides — the engine never edits the text itself. */
var CANON_CONTRA_RE=/\b(is (?:still )?alive|survives\b|still (?:alive|lives|breathes|commands|leads|rules)|lives on\b|walked out (?:of .{0,40})?alive)/i;
var CANON_CONTRA_NOW_RE=/\bsurviv\w*\b[\s\S]{0,120}?\b(?:now|remains|continues|still)\b/i;
/* P7 (workdone_sol_review; the W6 deferred item, owner go 2026-08-13): UNREGISTERED RECURRING
   NAMES. W6 validates only registered NPCs and explicit pronouns, so a character the GM keeps
   using without a [NPC:] tag escapes identity validation entirely. The scan walks the recent
   transcript for a capitalized token (optionally two words) that (a) recurs in >=
   RECURRING_NAME_MIN_TURNS distinct GM turns, (b) appears MID-SENTENCE at least once (a
   sentence-start-only word is capitalization, not identity), and (c) is not the hero, a roster
   NPC or alias, a map node, or a faction. Proposal-first: a GM-decides note offers [NPC:X|...]
   or explicit ignore; two ignored nudges retire the name forever. The engine never registers. */
var RECURRING_NAME_STOP={"Monday":1,"Tuesday":1,"Wednesday":1,"Thursday":1,"Friday":1,"Saturday":1,"Sunday":1,"Aunt":1,"Uncle":1,"Mother":1,"Father":1,"Brother":1,"Sister":1,"Cousin":1,"Lady":1,"Lord":1,"Sir":1,"Master":1,"Mistress":1,"Captain":1,"Sheriff":1,"Justice":1,"Mayor":1,"Another":1,"Something":1,"Anyone":1,"Anything":1,"One":1,"Two":1,"Three":1,"Four":1,"Five":1,"Six":1,"Seven":1,"Eight":1,"Nine":1,"Ten":1,"First":1,"Second":1,"Third":1,"Last":1,"Every":1,"Each":1,"Both":1,"Most":1,"More":1,"Some":1,"All":1,"None":1,"Half":1,"The":1,"A":1,"An":1,"You":1,"Your":1,"He":1,"She":1,"They":1,"It":1,"But":1,"And":1,"Then":1,"Now":1,"Not":1,"No":1,"Yes":1,"If":1,"When":1,"Where":1,"What":1,"Who":1,"Why":1,"How":1,"His":1,"Her":1,"Their":1,"Its":1,"This":1,"That":1,"These":1,"Those":1,"There":1,"Here":1,"Once":1,"Again":1,"Even":1,"Still":1,"Suddenly":1,"Word":1,"Nothing":1,"Nobody":1,"Someone":1,"Everything":1,"Everyone":1,"Inside":1,"Outside":1,"Beyond":1,"Behind":1,"Before":1,"After":1,"Day":1,"Night":1,"Morning":1,"Evening":1,"Dawn":1,"Dusk":1,"North":1,"South":1,"East":1,"West":1,"GM":1,"OK":1};
function _recurringKnownName(word){
  var low=word.toLowerCase();/* #309: every containment below is nameContains — word-boundaried, possessive-refusing (the #297 class: "Grimtide's ledger" in the pack is not Grimtide) */
  if(worldState.character&&nameContains(worldState.character.name,word))return true;
  var heroAliases=identityAliasList(worldState.character&&worldState.character.aliases);for(var ha=0;ha<heroAliases.length;ha++)if(memoryNpcIsPlayer(heroAliases[ha])&&nameContains(heroAliases[ha],word))return true;
  var i,ns=worldState.npcs||[];
  for(i=0;i<ns.length;i++){if(nameContains(ns[i].name,word))return true;var al=identityAliasList(ns[i].aliases).concat(identityAliasList(ns[i].charSheet&&ns[i].charSheet.aliases),identityAliasList(memory.npcs&&memory.npcs[ns[i].name]&&memory.npcs[ns[i].name].aliases)),j;for(j=0;j<al.length;j++)if(String(al[j]).toLowerCase()===low)return true;}
  var mk;for(mk in (memory.npcs||{}))if(nameContains(mk,word))return true;
  var nodes=(memory.map&&memory.map.nodes)||{};for(mk in nodes){var leaf=(typeof locDisplayLeaf==="function")?locDisplayLeaf(mk):mk;if(nameContains(leaf,word)||nameContains(mk,word))return true;}
  var fx=(memory.npcGraph&&memory.npcGraph.factions)||{};for(mk in fx)if(nameContains(mk,word))return true;
  var q=(worldState.questLog||[]),qi;for(qi=0;qi<q.length;qi++)if(nameContains(q[qi].title,word))return true;
  if(typeof capabilityLookup==="function"&&capabilityLookup(word))return true;/* corpus finding: spell names (Message, Silence, Phantasmal Force) recur like characters */
  var inv=(worldState.character&&worldState.character.inventory)||[],ii;var _re=invEntries(inv);/* #599 (b4): read through the module (an unreadable entry is skipped loudly there) */for(ii=0;ii<_re.length;ii++)if(nameContains(_re[ii].text,word))return true;/* corpus finding: a NAMED ITEM (Cleaver) recurs like a character */
  return false;
}
function recurringNameScan(){
  if(typeof worldState==="undefined"||!worldState||worldState.recurringNamePing)return;
  var tr=(worldState.transcript||[]).slice(-16),cand=keyedDict(),i,j;
  for(i=0;i<tr.length;i++){
    var e=tr[i];if(!e||e.r!=="gm"||!e.x)continue;
    var text=String(e.x).replace(/"[^"]*"/g," ").replace(/\u201c[^\u201d]*\u201d/g," ");
    var re=/([A-Z][a-z\u00e0-\u00ff'\u2019-]{2,})(\s+[A-Z][a-z\u00e0-\u00ff'\u2019-]{2,})?/g,m;
    while((m=re.exec(text))){
      var name=m[0].replace(/[’']s?$/,""),first=m[1].replace(/[’']s?$/,"");/* corpus finding: possessives (Morwen’s) evaded the roster check and contractions (You’re) leaked through */
      if(/[’']/.test(name))continue;
      if(RECURRING_NAME_STOP[first])continue;
      var midSentence=m.index>0&&!/[.!?\n]\s*$/.test(text.slice(0,m.index));
      var c=cand[name]||(cand[name]={turns:{},mid:false});
      c.turns[e.t||i]=1;if(midSentence)c.mid=true;
    }
  }
  var names=Object.keys(cand),best=null;
  for(i=0;i<names.length;i++){
    var nm=names[i],c2=cand[nm],turnCount=Object.keys(c2.turns).length;
    if(turnCount<RECURRING_NAME_MIN_TURNS||!c2.mid)continue;
    var nudged=worldState.recurringNameNudged&&worldState.recurringNameNudged[nm];
    if(nudged&&(nudged.count>=RECURRING_NAME_MAX_NUDGES||(worldState.turn-nudged.turn)<RECURRING_NAME_COOLDOWN))continue;
    if(_recurringKnownName(nm))continue;
    if(!best||turnCount>best.count)best={name:nm,count:turnCount};
  }
  if(best){worldState.recurringNamePing={name:best.name,count:best.count,turn:worldState.turn};
    if(typeof console!=="undefined")console.info("[identity] unregistered recurring name detected: "+best.name+" ("+best.count+" turns) — registration note armed (P7)");}
}
function canonContradictionScan(){
  if(typeof worldState==="undefined"||!worldState||worldState.canonContradiction)return;
  var ns=worldState.npcs||[],i,j;
  for(i=0;i<ns.length;i++){
    var n=ns[i];if(!n||!npcIsDead(n))continue;
    var mm=memory.npcs&&memory.npcs[n.name];if(!mm||!mm.knowledge)continue;
    var cd=worldState.canonContraNudged&&worldState.canonContraNudged[n.name];
    if(cd!=null&&(worldState.turn-cd)<CANON_CONTRA_COOLDOWN)continue;
    for(j=0;j<mm.knowledge.length;j++){
      var line=String(mm.knowledge[j]||"");
      if(CANON_CONTRA_RE.test(line)||CANON_CONTRA_NOW_RE.test(line)){
        worldState.canonContradiction={name:n.name,line:line.slice(0,200),deadTurn:n.dead||mm.dead||0,turn:worldState.turn};
        if(typeof console!=="undefined")console.warn("[canon] contradiction: "+n.name+" is roster-DEAD but knowledge asserts survival — GM note armed (P5①)");
        return;
      }
    }
  }
}
// A request owns immutable purpose evidence; sheet/campaign references reject results from a replaced world.
function summaryMotivationRow(name,cs){
  var history=JSON.stringify(Array.isArray(cs.motivationHistory)?cs.motivationHistory:[]);
  return {name:name,sheet:cs,standing:typeof cs.motivation==="string"?cs.motivation.trim():"",history:history,closed:JSON.parse(history)};
}
// Only this extraction's successful writes advance its local expectation; request evidence stays immutable.
function summaryMotivationAdvance(table,cs){
  for(var i=0;i<table.rows.length;i++)if(table.rows[i].sheet===cs){table.rows[i]=summaryMotivationRow(table.rows[i].name,cs);return;}
}
function summaryMotivationTable(){
  var rows=[],ns=worldState.npcs||[],i,n,cs;
  for(i=0;i<ns.length;i++){
    n=ns[i];if(!n||typeof n.name!=="string"||memoryNpcIsPlayer(n.name))continue;
    cs=typeof findCompanionChar==="function"?findCompanionChar(n.name):null;if(!cs)continue;
    rows.push(summaryMotivationRow(resolveNpcName(n.name),cs));
  }
  return {world:worldState,campId:worldState.campId,campName:worldState.campName,rows:rows};
}
function buildSummaryMotivationBlock(table){
  var rows=table.rows||[],out=[],i,r;
  for(i=0;i<rows.length;i++){
    r=rows[i];out.push(JSON.stringify({name:r.name,standing:r.standing,alreadyApplied:r.closed.slice(-5)}));
  }
  return out.length?"\nCOMPANION PURPOSES — authoritative current state and recent already applied settlements. A closed purpose is history, never a reason to retire another standing purpose. Report ONLY changes witnessed in SESSION. For a settlement copy the EXACT purpose text into settledPurpose; do not infer it from the reason. If that same text is both standing and archived, omit the ambiguous settlement. Already applied transitions need no replay. A new purpose may be reported after an already applied settlement ONLY when none stands. Never propose an archived purpose again; an intentional renewal needs the live story tag.\n"+out.join("\n")+"\n":"";
}
function summaryMotivationKey(text){return typeof text==="string"?text.trim().toLowerCase():"";}
function summaryMotivationGuard(change,cs,name,table){
  var row=null,i;
  for(i=0;i<table.rows.length;i++)if(table.rows[i].name===name&&table.rows[i].sheet===cs){row=table.rows[i];break;}
  if(table.world!==worldState||table.campId!==worldState.campId||table.campName!==worldState.campName||!row)return {refused:"companion or campaign changed since extraction began"};
  var standing=typeof cs.motivation==="string"?cs.motivation.trim():"",history=JSON.stringify(Array.isArray(cs.motivationHistory)?cs.motivationHistory:[]);
  if(row.standing!==standing||row.history!==history)return {refused:"purpose or history changed since extraction began"};
  var proposed=typeof change.now==="string"?summaryMotivationKey(motivationBirthText(change.now)):"";
  if(proposed)for(i=0;i<row.closed.length;i++)if(row.closed[i]&&typeof row.closed[i].text==="string"&&summaryMotivationKey(row.closed[i].text)===proposed)return {refused:"new purpose repeats an already archived purpose; only an explicit live change can renew it"};
  if(typeof change.settled!=="string"||!change.settled.trim())return {settle:false};
  var purpose=typeof change.settledPurpose==="string"?change.settledPurpose.trim():"";
  if(!purpose)return {refused:"settlement has no exact settledPurpose reference"};
  var archived=false;
  for(i=0;i<row.closed.length;i++)if(row.closed[i]&&summaryMotivationKey(row.closed[i].text)===summaryMotivationKey(purpose)){archived=true;break;}
  if(purpose===standing&&archived)return {refused:"settledPurpose is ambiguous: identical standing and archived purposes"};
  if(purpose===standing)return {settle:true};
  if(archived)return {settle:false};
  return {refused:"settledPurpose matches neither the standing purpose nor its history"};
}
function applySummaryExtract(extracted,identityTable,motivationTable){
  var _tqBefore=(typeof npcKeySet==="function")?npcKeySet():null;/* #504: records the extractor creates under a title on a family name are stamped at the end */
  var _mt=motivationTable||summaryMotivationTable();
  motivationTable={world:_mt.world,campId:_mt.campId,campName:_mt.campName,rows:_mt.rows.slice()};
  /* #168R2 (entry-13 review): the extractor may return prose tiers as ARRAYS; _w6SummaryTexts validates only
     strings, so an array-valued chapterSummary skipped identity validation entirely and filed the raw t1644
     contradiction into chapters + eventHistory — the exact class W6 shipped to close, back through a type
     variation. Normalize BEFORE the preflight so validation sees exactly what filing will write; an unusable
     shape is dropped LOUDLY and never filed. */
  if(extracted&&typeof extracted==="object"){
    var _snProse=function(v){var o=[],k;if(typeof v==="string")return v;if(!Array.isArray(v))return null;for(k=0;k<v.length;k++){if(typeof v[k]==="string")o.push(v[k]);else if(Array.isArray(v[k]))o.push(v[k].filter(function(x){return typeof x==="string";}).join(" "));else return null;}return o.join(" ");};
    var _snLists=["loreDiscovered","decisionsMade","resolvedEvents"],_snf,_snv,_sni,_snn;
    if(extracted.chapterSummary!=null&&typeof extracted.chapterSummary!=="string"){_snn=_snProse(extracted.chapterSummary);if(_snn!=null)extracted.chapterSummary=_snn;else{if(typeof console!=="undefined")console.warn("[memory] chapterSummary had an unusable shape — dropped, not filed (#168R2)");delete extracted.chapterSummary;}}
    for(_snf=0;_snf<_snLists.length;_snf++){_snv=extracted[_snLists[_snf]];if(Array.isArray(_snv))for(_sni=0;_sni<_snv.length;_sni++)if(_snv[_sni]!=null&&typeof _snv[_sni]!=="string"){_snn=_snProse(_snv[_sni]);if(_snn!=null)_snv[_sni]=_snn;else{if(typeof console!=="undefined")console.warn("[memory] "+_snLists[_snf]+"["+_sni+"] had an unusable shape — dropped, not filed (#168R2)");_snv.splice(_sni,1);_sni--;}}}
    var _snFE=extracted.futureEvents;if(Array.isArray(_snFE))for(_sni=0;_sni<_snFE.length;_sni++)if(_snFE[_sni]&&typeof _snFE[_sni]==="object"){if(_snFE[_sni].what!=null&&typeof _snFE[_sni].what!=="string"){_snn=_snProse(_snFE[_sni].what);if(_snn!=null)_snFE[_sni].what=_snn;}if(_snFE[_sni].when!=null&&typeof _snFE[_sni].when!=="string"){_snn=_snProse(_snFE[_sni].when);if(_snn!=null)_snFE[_sni].when=_snn;}}
  }
  if(typeof validateSummaryExtract==="function")validateSummaryExtract(extracted,identityTable);/* #168 W2/W6: whole-extraction preflight before any tier can ratchet disputed identity */
  var i;
  var stats={superseded:0,supersededNames:[]};
  // #57 leg A: supersession BEFORE npcUpdates, so a same-window retire-then-learn lands in order.
  // Replacement is REQUIRED (user-ratified fork 3): supersession is replacement, never bare
  // deletion — that stays NPC_FORGET's job. Only an on-file fact can be retired (exact match,
  // then substring — the resolveFutureEvent discipline); retired facts ARCHIVE, never vanish.
  if(Array.isArray(extracted.supersededFacts)){for(i=0;i<extracted.supersededFacts.length;i++){var sf=extracted.supersededFacts[i];
    if(!sf||!sf.name||!sf.old||!sf["new"])continue;
    /* audit 2026-11-19, M3: the needle is trimmed and has a minimum. An `old` of one space matched the first fact on file
       by substring and retired it; so did any letter. Exact (trimmed) first; a partial needle must be a whole phrase of
       at least SUPERSEDE_NEEDLE_MIN characters. */
    var oldS=String(sf.old).trim();
    var sfName=resolveNpcName(String(sf.name)),sfNpc=memory.npcs[sfName];
    if(oldS.length>=SUPERSEDE_NEEDLE_MIN&&authoredSupersede(sfNpc,oldS)){
      fileNpcKnowledge(sfName,String(sf["new"]),worldState.turn,true);
      console.warn("[memory] authored dossier retained for "+sfName+"; play fact filed alongside");continue;
    }
    if(!sfNpc||!sfNpc.knowledge||!sfNpc.knowledge.length){if(typeof console!=="undefined")console.warn("[memory] supersede: no knowledge on file for "+sfName+" — ignored");continue;}
    var sfIdx=-1,ki;
    for(ki=0;ki<sfNpc.knowledge.length;ki++){if(String(sfNpc.knowledge[ki]).trim()===oldS){sfIdx=ki;break;}}
    if(sfIdx<0&&oldS.length>=SUPERSEDE_NEEDLE_MIN){var _sfRe=new RegExp("(^|[^A-Za-z0-9])"+oldS.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"($|[^A-Za-z0-9])");for(ki=0;ki<sfNpc.knowledge.length;ki++){if(_sfRe.test(String(sfNpc.knowledge[ki]))){sfIdx=ki;break;}}}
    if(sfIdx<0){if(typeof console!=="undefined")console.warn("[memory] supersede: no on-file fact on "+sfName+" matches \""+oldS.slice(0,80)+"\" — ignored (the extractor can only retire what exists)");continue;}
    var retired=sfNpc.knowledge.splice(sfIdx,1)[0];
    memArchive().superseded.push({npc:sfName,fact:retired,turn:worldState.turn,replacedBy:String(sf["new"])});
    var newFact=String(sf["new"]);
    fileNpcKnowledge(sfName,newFact,worldState.turn,true);/* #269①: preferNew — the superseding fact beats any near-dup stale survivor; #144A archiving lives in the helper */
    stats.superseded++;if(stats.supersededNames.indexOf(sfName)<0)stats.supersededNames.push(sfName);
    if(typeof console!=="undefined")console.warn("[memory] superseded fact on "+sfName+": \""+String(retired).slice(0,80)+"\" → \""+newFact.slice(0,80)+"\"");
  }}
  // #57 leg C: the extractor PROPOSES same-person pairs; the engine NEVER auto-merges (a wrong
  // merge fuses two real people — UA29's E4 hazard). Validated hints queue for
  // buildMergeConfirmNudge (api.js), which asks the GM to confirm via [NPC_MERGE:] in-fiction.
  if(Array.isArray(extracted.sameNpc)){
    var _isParty=function(nm){var wi;for(wi=0;wi<((worldState&&worldState.npcs)||[]).length;wi++){if(worldState.npcs[wi].name===nm&&worldState.npcs[wi].partyMember)return true;}return false;};
    for(i=0;i<extracted.sameNpc.length;i++){var sn=extracted.sameNpc[i];
      if(!sn||!sn.canonical||!sn.duplicate)continue;
      var snC=resolveNpcName(String(sn.canonical)),snD=resolveNpcName(String(sn.duplicate));
      if(snC===snD)continue;/* already one entry — nothing to heal */
      if(!memory.npcs[snC]||!memory.npcs[snD]){if(typeof console!=="undefined")console.warn("[memory] sameNpc hint dropped — not both on file: "+snC+" / "+snD);continue;}
      var _plNm=(worldState&&worldState.character&&worldState.character.name)||"";
      if(_plNm&&(snC.toLowerCase()===_plNm.toLowerCase()||snD.toLowerCase()===_plNm.toLowerCase())){if(typeof console!=="undefined")console.warn("[memory] sameNpc hint dropped — names the player: "+snC+" / "+snD);continue;}
      if(_isParty(snC)&&_isParty(snD)){if(typeof console!=="undefined")console.warn("[memory] sameNpc hint dropped — both are party members: "+snC+" / "+snD);continue;}
      /* audit C5: the extractor is PRIMED to propose the provisional pair (the recorded-facts block serves the °tN key
         by name) — the scan's #156 guard applies here too: a provisional identity never enters the merge queue */
      if(typeof npcIsProvisional==="function"&&(npcIsProvisional(snC)||npcIsProvisional(snD))){if(typeof console!=="undefined")console.warn("[memory] sameNpc hint dropped — a provisional identity is never queued for merge (#156): "+snC+" / "+snD);continue;}
      _queueMergeHint(snC,snD);/* #128: shared queue discipline (once-ever latch both orders + pending dedupe) — one implementation for both producers */
    }
  }
  // B3 backstop: deaths the GM narrated but never tagged (the docks class — the kill that spawned
  // this bug left ZERO structured record). Only stamps NPCs already ON FILE — the extractor must
  // never mint a corpse the world doesn't know; a wrong stamp is loud, visible (DECEASED line),
  // and reversible via [NPC:name|resurrected|...].
  if(Array.isArray(extracted.npcDeaths)){for(i=0;i<extracted.npcDeaths.length;i++){var nd=extracted.npcDeaths[i];if(!nd)continue;
    var ndRaw=(typeof nd==="object"&&nd.name)?nd.name:nd,ndName=resolveNpcName(String(ndRaw)),ndWs=(typeof wsNpcByName==="function")?wsNpcByName(ndName):null;
    if(memoryNpcIsPlayer(ndName)){if(typeof console!=="undefined")console.warn("[memory] npcDeaths rejected the player identity '"+ndName+"' — player canon never enters memory.npcs");continue;}
    if(!ndWs&&!memory.npcs[ndName]){if(typeof console!=="undefined")console.warn("[memory] npcDeaths: "+ndName+" not on file — ignored");continue;}
    if((ndWs&&ndWs.dead)||(memory.npcs[ndName]&&memory.npcs[ndName].dead))continue;
    if(typeof plotArmor==="function"&&plotArmor(ndName)){plotArmorRefuse(ndName,null,"summary");continue;}/* #319: a recap cannot kill a load-bearing character either */
    if(ndWs){ndWs.dead=worldState.turn;if(!npcDeadStatus(ndWs.status))ndWs.status="dead";}
    if(memory.npcs[ndName])memory.npcs[ndName].dead=worldState.turn;
    if(typeof console!=="undefined")console.warn("[memory] death filed from summary extraction: "+ndName+" (t"+worldState.turn+") — the GM narrated a death without [NPC:"+ndName+"|dead|...]");
  }}
  // Array-guard every list field (audit E43) — a string value from the extractor would otherwise
  // iterate per-character, filing junk lore/decisions or mass-deleting pending events.
  // Route extractor names through resolveNpcName — the extractor freely returns variants
  // ("Morwen (Ammut's wife)"), which forked NPCs exactly the way the v1.143 tag fix prevents (audit #6).
  if(Array.isArray(extracted.npcUpdates)){for(i=0;i<extracted.npcUpdates.length;i++){var nu=extracted.npcUpdates[i];if(nu&&nu.name){var nuName=resolveNpcName(nu.name);if(memoryNpcIsPlayer(nuName)){if(typeof console!=="undefined")console.warn("[memory] npcUpdates rejected the player identity '"+nuName+"' — player canon stays on the character sheet");continue;}if(!memory.npcs[nuName])memory.npcs[nuName]={attitude:"",knowledge:[],events:[],aliases:[]};if(nu.attitude)memory.npcs[nuName].attitude=clampNpcMood(nu.attitude);if(nu.knowledgeGained){var _kgV=nu.knowledgeGained,_kgFact=null,_kgScene=false;if(typeof _kgV==="object"&&_kgV&&_kgV.fact){_kgFact=String(_kgV.fact);_kgScene=String(_kgV.kind||"").toLowerCase()==="scene";}else if(typeof _kgV==="string")_kgFact=_kgV;/* #144B: the extractor now TYPES facts — durable (standing truth) vs scene (true only in the moment); unknown kind defaults durable, the safe side now that evictions archive (#144A). The legacy string shape stays byte-compatible. */if(_kgFact&&_kgScene){fileNpcEvent(nuName,_kgFact,worldState.turn);/* scene facts are dated history, never standing Knows — the t1549 stale-posture class (Sol R1) */}else if(_kgFact){fileNpcKnowledge(nuName,_kgFact,worldState.turn,false);/* #269①: near-dup folds (richer wins, loser archived) instead of twinning; #144A archiving lives in the helper */}}}}}/* dedupe + cap knowledge so ACTIVE NPC DETAILS can't grow unbounded (audit E51) */
  /* #388: attire belt — the player is NOT rejected here (npcUpdates rejects the player by design; attire is sheet
     state on every party member). Same helpers as the live tags: nothing worn that is not carried, outfit replaced. */
  if(Array.isArray(extracted.attire)&&typeof attireSheet==="function"){for(i=0;i<extracted.attire.length;i++){var _at=extracted.attire[i];if(!_at||!_at.name)continue;var _atCs=attireSheet(_at.name);
    if(!_atCs){if(typeof console!=="undefined")console.warn("[attire] extractor named '"+_at.name+"' — no party member by that name; dropped (#388)");continue;}
    var _atJ;if(Array.isArray(_at.doffed))for(_atJ=0;_atJ<_at.doffed.length;_atJ++)if(typeof _at.doffed[_atJ]==="string")wornSet(_atCs,_at.doffed[_atJ],false,_at.name);
    if(Array.isArray(_at.donned))for(_atJ=0;_atJ<_at.donned.length;_atJ++)if(typeof _at.donned[_atJ]==="string")wornSet(_atCs,_at.donned[_atJ],true,_at.name);
    if(typeof _at.outfit==="string"&&_at.outfit.trim())outfitSet(_atCs,_at.outfit,worldState.turn);}}
  /* #437: motivation belt — companions ONLY (the hero's purpose is the player's); the same helpers as the live tag,
     the same paperwork refusal; every filing toasts (#347). A change the GM already tagged is a no-op here. */
  if(Array.isArray(extracted.motivationChanges)&&typeof motivationSettle==="function"){for(i=0;i<extracted.motivationChanges.length;i++){var _mc=extracted.motivationChanges[i];if(!_mc||typeof _mc.name!=="string"||!_mc.name.trim()){if(typeof console!=="undefined")console.warn("[motivation] extractor supplied an invalid companion name; dropped (#437)");continue;}var _mcN=resolveNpcName(_mc.name),_mcCs=(!memoryNpcIsPlayer(_mcN)&&typeof findCompanionChar==="function")?findCompanionChar(_mcN):null;
    if(!_mcCs){if(typeof console!=="undefined")console.warn("[motivation] extractor named '"+_mc.name+"' — not a living companion (the hero's purpose is the player's); dropped (#437)");continue;}
    var _mg=summaryMotivationGuard(_mc,_mcCs,_mcN,motivationTable);
    if(_mg.refused){if(typeof console!=="undefined")console.warn("[motivation] "+_mcCs.name+": "+_mg.refused+"; change dropped (#437): "+JSON.stringify(_mc));if(typeof showToast==="function")showToast("⚠ "+_mcCs.name+" — purpose change not filed: "+_mg.refused);continue;}
    if(_mg.settle){var _ms=motivationSettle(_mcCs,_mc.settled,worldState.turn);if(_ms){summaryMotivationAdvance(motivationTable,_mcCs);if(typeof fileCoreMemory==="function")fileCoreMemory("growth",_mcCs.name,_mcCs.name+"'s purpose was settled: "+_ms.how);if(typeof showToast==="function")showToast("★ "+_mcCs.name+" — purpose settled: "+_ms.how);}}
    /* #515: the belt is a FALLBACK — it births only when no purpose stands (a change the GM tagged this window is already on
       the sheet, and the extractor's paraphrase of it is not a second purpose), and filler is never a purpose. */
    if(typeof _mc.now==="string"&&/^(none|n\/a|na|unknown|unchanged|same|—|-)$/i.test(_mc.now.trim())){if(typeof console!=="undefined")console.warn("[motivation] extractor wrote filler for "+_mcCs.name+" (\""+_mc.now.trim()+"\"); nothing filed (#515)");continue;}
    if(typeof _mc.now==="string"&&_mc.now.trim()&&typeof _mcCs.motivation==="string"&&_mcCs.motivation.trim()){if(typeof console!=="undefined")console.warn("[motivation] a purpose stands for "+_mcCs.name+" — the extractor's \""+_mc.now.trim().slice(0,80)+"\" is ignored; only the GM's tag changes a standing purpose (#515)");continue;}
    if(typeof _mc.now==="string"&&_mc.now.trim()){var _mb=motivationBirth(_mcCs,_mc.now,worldState.turn);if(_mb&&_mb.refused){if(typeof console!=="undefined")console.warn("[motivation] extractor's new purpose for "+_mcCs.name+" refused — paperwork words ("+_mb.refused.join(", ")+"); this world keeps no books (#437)");}else if(_mb){summaryMotivationAdvance(motivationTable,_mcCs);if(typeof fileCoreMemory==="function")fileCoreMemory("growth",_mcCs.name,_mcCs.name+" now seeks: "+_mb.now);if(typeof showToast==="function")showToast("★ "+_mcCs.name+" now seeks: "+_mb.now);}}}}
  if(Array.isArray(extracted.loreDiscovered)){for(i=0;i<extracted.loreDiscovered.length;i++)fileLore(extracted.loreDiscovered[i]);}
  if(Array.isArray(extracted.decisionsMade)){for(i=0;i<extracted.decisionsMade.length;i++)fileDecision(worldState.turn,extracted.decisionsMade[i]);}
  // #128: the deterministic variant scan runs every summarize — after npcUpdates above, so keys
  // minted THIS window are already on file. The extractor's own sameNpc hints queued first
  // (session-confirmed evidence outranks token containment); buildMergeConfirmNudge drains one
  // pair per turn regardless.
  scanNpcNameVariants();
  // #29 order matters: sweep stale → file new → resolve LAST. Resolving last means an event the
  // extractor lists in BOTH futureEvents and resolvedEvents (set and finished inside one window)
  // nets out removed — the near-dup filing collapses it onto the existing entry, then resolve
  // deletes it. Resolve-first would delete then re-file it as fresh pending.
  expireFutureEvents();
  if(Array.isArray(extracted.futureEvents)){for(i=0;i<extracted.futureEvents.length;i++){var fe=extracted.futureEvents[i];if(fe&&fe.what)fileFutureEvent(fe.when||"soon","",fe.what,worldState.turn,fe.known===true);}}/* K2: a literal true only */
  if(Array.isArray(extracted.resolvedEvents)){for(i=0;i<extracted.resolvedEvents.length;i++)resolveFutureEvent(extracted.resolvedEvents[i]);}
  canonContradictionScan();/* P5①: after all tiers land, look for the two-truths state */
  recurringNameScan();/* P7: and for characters the GM keeps using without registering */
  // Chapter filed LAST (audit E46) so a throw in an earlier step can't leave a duplicated chapter
  // when summarize retries the same window.
  if(extracted.chapterSummary){fileChapter(worldState.turn,extracted.chapterSummary);futureResolveAssist(extracted.chapterSummary);}
  // #147: a completed extraction SAW the corrected exchange while it was still in the session
  // window — the correction pin's job is done. Archive it (never a silent drop). Runs after the
  // chapter file so a throw in any earlier step keeps the pin alive for the retry.
  if(typeof worldState!=="undefined"&&worldState&&worldState.retconPin){memArchive().retconPins.push(worldState.retconPin);delete worldState.retconPin;}
  if(_tqBefore&&typeof npcStampTitleQuestions==="function")npcStampTitleQuestions(_tqBefore,null);/* #504: the extractor's writes name people too */
  if(typeof sceneRefsSummarySuccess==="function")sceneRefsSummarySuccess();
  if(typeof w2TxnSummaryRetire==="function")w2TxnSummaryRetire();/* #168R3: committed receipts retire once out of replay range; the overflow latch recovers *//* active evidence remains; only safely covered transitioned frames retire */
  return stats;
}
// ── #10 (B11): keep the gameplay channel's imperatives out of the JSON channel ────────────────
// Root cause (BUGS.md B11, 2026-07-21, high confidence): sendAction prepends engine notes to the
// OUTGOING user message and commitGmTurn archives that exact string — so summarize() replayed
// them into the extraction call, and on a quest-escalation turn the 500-char user slice was 100%
// engine imperative ending in "emit [QUEST_STEP:…]". The extractor obeyed IT and answered in
// state tags instead of JSON. Notes are engine-authored and exactly delimited, so they are
// stripped from the SESSION slice ONLY — #57 RECORDED-FACTS detection stays on the UNSTRIPPED
// window (the sketch's critical refinement: names appearing only inside notes must keep serving
// their recorded facts, or supersession silently narrows).
// Bracket-depth scan, not a regex: notes NEST brackets ("…emit [QUEST_STEP:…].]"), so [^\]]*
// would strip half a note and leave residue. An unclosed note swallows to end-of-string — a
// malformed note never reaches the extractor either.
function stripEngineNotes(s){
  s=String(s||"");
  var out="",i=0;
  while(i<s.length){
    if(s.charAt(i)==="["&&s.slice(i,i+12)==="[ENGINE NOTE"){ /* covers "[ENGINE NOTE —" and "[ENGINE NOTES PROTOCOL:" */
      var depth=0,j=i;
      for(;j<s.length;j++){var ch=s.charAt(j);if(ch==="[")depth++;else if(ch==="]"){depth--;if(depth===0){j++;break;}}}
      i=j;
      continue;
    }
    out+=s.charAt(i);i++;
  }
  return out.replace(/^\s+/,"");
}
// The B11 failure shape verbatim: a response with no "{" anywhere has zero JSON in it — exactly
// the case repairModelJson cannot and should not repair. Refused at the CALL SITE with a named
// error (repairModelJson is shared by 8 call sites and stays untouched).
function extractorRespHasJson(resp){return String(resp||"").indexOf("{")>=0;}
// Pure prompt composer — factored so the two load-bearing properties are engine-testable:
// the schema + JSON directive sit LAST (end-of-prompt position is load-bearing, audit #2 — the
// discipline already applied at campaign_generator.js and blueprint-designer.html), and the
// SESSION block is the note-stripped text while RECORDED FACTS detects on the raw window.
function buildExtractPrompt(chapterDesc,pend,sessRaw,sessStripped,identityTable,motivationTable){
  var p="Extract structured data from this RPG session.\n";
  if(typeof buildSceneRefBlock==="function")p+="\n"+buildSceneRefBlock();/* #168: exact handles/exclusions survive the transcript's summarize boundary */
  if(pend.length)p+="\nANTICIPATED EVENTS currently on file — if this session shows one has already happened, failed, or become moot, copy its EXACT text into resolvedEvents:\n- "+pend.join("\n- ")+"\n";
  p+=buildRecordedFactsBlock(sessRaw);/* #57 leg A serve-side — "" when no known NPC appears in the window */
  if(typeof buildSummaryIdentityBlock==="function")p+="\n"+buildSummaryIdentityBlock(identityTable&&identityTable.rows?identityTable:summaryIdentityTable(sessRaw));
  p+=buildSummaryMotivationBlock(motivationTable||summaryMotivationTable());
  p+="\nSESSION:\n"+sessStripped;
  p+="\nREFERENTIAL SCHEMA OVERRIDE: npcDeaths MUST be objects shaped [{\"name\":\"exact on-file NPC name\",\"handle\":\"scene handle\",\"sourceTurn\":0,\"canonTxnId\":\"stable id if one exists\"}], never bare strings. Cite only prior engine-authoritative SCENE REFERENTS. If the victim is anonymous, omit npcDeaths rather than substituting a known name. A death-like chapter sentence without a matching cited npcDeaths object is rejected as a whole.\n";
  p+="\nKNOWN EVENTS: in futureEvents, known is true ONLY when the session shows the hero knows of the event -- was told of it, agreed to it, or saw it arranged. It is false for anything only the GM or an NPC knows or plans, and whenever you are unsure.";/* audit 2026-11-19, K2 (owner ruling): the marker Table Talk's contents read */
  p+="\nOutput ONLY valid JSON, no markdown:\n{\"chapterSummary\":\""+chapterDesc+"\",\"npcUpdates\":[{\"name\":\"\",\"attitude\":\"how this NPC regards the PLAYER in 2-4 words -- their standing DISPOSITION (e.g. 'wary, testing' or 'openly loyal'), NOT their momentary mood, which the engine tracks separately\",\"knowledgeGained\":{\"fact\":\"\",\"kind\":\"durable = standing truth about the person or world (secrets, history, learned facts, commitments); scene = true only in that moment (where they stood, what they were doing) -- scene facts are filed as dated history, never as permanent knowledge\"}}],\"loreDiscovered\":[\"string\"],\"decisionsMade\":[\"string\"],\"futureEvents\":[{\"what\":\"\",\"when\":\"\",\"known\":false}],\"resolvedEvents\":[\"string\"],\"supersededFacts\":[{\"name\":\"\",\"old\":\"exact text of the outdated recorded fact\",\"new\":\"the fact that replaces it\"}],\"sameNpc\":[{\"canonical\":\"\",\"duplicate\":\"\"}],\"npcDeaths\":[{\"name\":\"exact on-file NPC name\",\"handle\":\"scene handle\",\"sourceTurn\":0,\"canonTxnId\":\"stable id if one exists\"}],\"attire\":[{\"name\":\"\",\"donned\":[\"exact inventory names put ON this session\"],\"doffed\":[\"exact inventory names taken OFF\"],\"outfit\":\"what they wear beneath or instead of gear, one line, ONLY if it changed this session (stripped for a bath, a borrowed robe, back in road clothes)\"}],\"motivationChanges\":[{\"name\":\"party member\",\"settledPurpose\":\"EXACT text of the purpose fulfilled, copied from COMPANION PURPOSES; required with settled\",\"settled\":\"how their STANDING motivation was fulfilled this session, ONLY if it was fulfilled on screen\",\"now\":\"a NEW purpose the session gave them, one sentence, ONLY if one was born on screen -- never a debt, ledger, contract or paperwork purpose\"}]}\n";/* #388: the attire belt — the GM tags changes live; the extractor catches the ones it narrated without tagging */
  return p;
}
/* B38 (2026-09-21): the extractor's two SHAPES. The window builder is the old inline composition made a function — the
   normal caps reproduce it byte for byte (pinned); the reframed caps shorten both halves. The framing preface is the
   fiction/adult/record framing the gameplay call already carries (adultBlock) and the extractor never did — the lever
   that lets the same prose through gemini's PROHIBITED_CONTENT filter. The shape chooser reads the standing failure:
   a refusal strike sends the reframed shape FIRST next turn, so a blocked payload is never replayed unchanged. */
var EXTRACT_SYS="You are a data extraction system. Output ONLY valid JSON. No prose, no markdown, no backticks.";
/* #372 ①: the chapter is a channel the narration census cannot reach — and the denouement reads chapters
   verbatim. A summary carrying a register word is re-asked ONCE, as a paragraph rewrite (a chapter has no reader
   waiting, so the retry is honest); a CLEAN rewrite replaces it, anything else keeps the verified original; the
   census counts either way. Pure pieces first, the async guard last; summarize() awaits it before anything files. */
var CHAPTER_REWRITE_SYS="You rewrite one paragraph of a story summary on request. Reply with the rewritten paragraph only: no preamble, no quotes, no markdown, no JSON.";
function registerKeepClause(keep){return (keep&&keep.length)?" Keep these names exactly as written — they are the story's own: "+keep.map(function(x){return "'"+x+"'";}).join(", ")+". Every other clerical word must go, hyphenated coinages included (a 'debt-bond' is still a debt).":" Every clerical word must go, hyphenated coinages included (a 'debt-bond' is still a debt).";}/* #481 C7 (b) */
function registerKeepFor(text,names){var low=String(text||"").toLowerCase();return (names||[]).filter(function(n){return registerScan(n).length&&low.indexOf(String(n).toLowerCase())>=0;});}/* the canonical names the text carries that the scan would otherwise catch */
function buildChapterRegisterRewritePrompt(summary,hits,keep){
  var w=(hits||[]).map(function(x){return "'"+x+"'";}).join(", ");
  return "Rewrite the chapter summary below so that it keeps every fact, every name and every event, in the same voice and about the same length, but removes every clerical image — it used "+w+"."+registerKeepClause(keep)+" This world keeps no books: debts are blood, oaths, hunger and memory; say what the thing IS instead of the clerical word. Reply with the rewritten paragraph only.\n\nSUMMARY:\n"+String(summary||"");
}
function chapterRewriteText(resp){
  if(resp==null)return null;var s=String(resp).trim();
  s=s.replace(/^```[a-z]*\s*/i,"").replace(/\s*```$/,"").trim();
  if(/^\{[\s\S]*\}$/.test(s)){try{var o=JSON.parse(s),v=o.chapterSummary||o.summary||o.paragraph||o.text;if(typeof v==="string")s=v.trim();}catch(e){}}
  s=s.replace(/^["'“‘]+/,"").replace(/["'”’]+$/,"").trim();
  return s?s:null;
}
function chapterRegisterDecide(original,rewrite,hits,names){
  var t=chapterRewriteText(rewrite);
  if(!t)return {text:original,cleaned:false};
  return registerScanProse(t,names).length?{text:original,cleaned:false}:{text:t,cleaned:true};/* #481 C7: names are not the register */
}
async function chapterRegisterGuard(extracted,turn,call){
  if(!extracted||typeof extracted.chapterSummary!=="string"||typeof registerScan!=="function")return null;
  var _cn=(typeof recordCanonNames==="function")?recordCanonNames():[],hits=registerScanProse(extracted.chapterSummary,_cn);/* #481 C7: the scan stays on free prose */
  if(typeof idiomScan==="function"&&typeof registerCensusFile==="function")registerCensusFile("idiom",idiomScan(extracted.chapterSummary),turn,{chapter:true});/* ④: chapters ride the idiom census too */
  if(!hits.length)return {hits:hits,reasked:false,cleaned:false};
  var resp=null,reasked=false;
  try{resp=await (call||callGM)(buildChapterRegisterRewritePrompt(extracted.chapterSummary,hits,registerKeepFor(extracted.chapterSummary,_cn)),CHAPTER_REWRITE_SYS,700,null,{kind:"summarize",noHistory:true});reasked=true;}
  catch(e){if(typeof console!=="undefined")console.warn("[memory] #372 chapter rewrite call failed ("+((e&&e.message)||"?")+") — the original summary files as extracted");}
  var d=chapterRegisterDecide(extracted.chapterSummary,resp,hits,_cn);
  if(d.cleaned)extracted.chapterSummary=d.text;
  if(typeof registerCensusFile==="function")registerCensusFile("chapter",hits,turn,{reasked:reasked,cleaned:d.cleaned});
  if(typeof console!=="undefined")console.warn("[memory] #372 chapter summary used "+hits.join(", ")+" — "+(reasked?(d.cleaned?"re-asked once; the clean rewrite is the chapter on file":"re-asked once; the rewrite still carried it, the original files as extracted (counted)"):"the re-ask could not run; the original files as extracted (counted)"));
  return {hits:hits,reasked:reasked,cleaned:d.cleaned};
}
/* #459 ③ (owner field report 2026-09-25, the Village hearth): the RECORD guard — the #372 chapter guard's reach extended to the
   extraction's knowledge and lore lines, the two records the GM later reads back through a character's mouth word for word.
   Each line carrying a word from the narration list is re-asked ONCE as a one-line rewrite into plain speech; a CLEAN rewrite
   replaces it in place, anything else (still dirty, empty, a failed call) DROPS the line — a record is never filed in the banned
   register. Loud per line (console) and counted on the census's `record` channel (dropped vs cleaned). Pure pieces first; the
   async guard runs in summarize() after the chapter guard and before applySummaryExtract files anything. Re-asks are capped
   per window (a summarize already awaits one chapter re-ask; the player is waiting). */
var RECORD_REWRITE_SYS="You rewrite one line of a story's memory record on request. Reply with the rewritten line only: no preamble, no quotes, no markdown, no JSON.";
var RECORD_REGISTER_REASK_MAX=6;
function buildRecordRegisterRewritePrompt(line,hits,keep){
  var w=(hits||[]).map(function(x){return "'"+x+"'";}).join(", ");
  return "Rewrite the record line below in plain speech, the way a friend who was there would say it — keep every name, every fact and every event, about the same length, but remove every clerical image: it used "+w+"."+registerKeepClause(keep)+" This world keeps no books: debts are blood, oaths, hunger and memory; say what the thing IS (a curse, a hunger, an oath, a bargain in blood) instead of the paperwork word for it. Reply with the rewritten line only.\n\nLINE:\n"+line;
}
function recordRegisterDecide(original,rewrite,hits,names){
  var t=chapterRewriteText(rewrite);
  if(!t)return {text:null,cleaned:false};
  return registerScanProse(t,names).length?{text:null,cleaned:false}:{text:t,cleaned:true};/* #481 C7 */
}
/* #481 C7 (c): a line past the per-window re-ask cap is DEFERRED, never dropped — queued on the save (worldState.
   recordDeferred), re-guarded at the next summarize before the new lines, bounded at RECORD_DEFER_CAP with a loud eviction,
   and counted on the census as its own outcome. */
var RECORD_DEFER_CAP=24;
function recordDeferPush(job,turn){
  if(!worldState.recordDeferred)worldState.recordDeferred=[];var q=worldState.recordDeferred;
  var _row={kind:job.kind||"lore",name:job.name||null,text:String(job.text||""),turn:turn};if(job.scene)_row.scene=true;/* audit 2026-11-19, M4: a fact true only in its scene stays one across the deferral — the row dropped the mark and the line came back as standing knowledge */
  q.push(_row);
  while(q.length>RECORD_DEFER_CAP){var ev=q.shift();if(typeof console!=="undefined")console.warn("[memory] #481 C7 the deferred record queue is full ("+RECORD_DEFER_CAP+") — the oldest line is dropped: \""+ev.text.slice(0,80)+"\"");if(typeof registerCensusFile==="function")registerCensusFile("record",registerScan(ev.text).length?registerScan(ev.text):["(evicted)"],turn,{evicted:true});}
}
async function recordRegisterGuard(extracted,turn,call){
  var out={hits:0,reasked:0,cleaned:0,dropped:0,deferred:0};
  if(!extracted||typeof extracted!=="object"||typeof registerScan!=="function")return out;
  var jobs=[],i,names=(typeof recordCanonNames==="function")?recordCanonNames():[];
  /* #481 C7 (c): last window's deferred lines are guarded FIRST — they have waited longest; a clean one files through the extraction */
  var prev=(worldState&&worldState.recordDeferred)?worldState.recordDeferred.splice(0):[];if(worldState&&worldState.recordDeferred&&!worldState.recordDeferred.length)delete worldState.recordDeferred;
  for(i=0;i<prev.length;i++){(function(dq){if(!dq||!dq.text)return;jobs.push({what:(dq.kind==="knowledge"?"knowledge ("+(dq.name||"?")+")":"lore")+" (deferred t"+dq.turn+")",kind:dq.kind,name:dq.name,text:dq.text,scene:!!dq.scene,deferredFrom:dq.turn,
    set:function(t){if(dq.kind==="knowledge"){if(!dq.name)return;/* review: a knowledge line with no character was never lore */if(!Array.isArray(extracted.npcUpdates))extracted.npcUpdates=[];extracted.npcUpdates.push({name:dq.name,knowledgeGained:dq.scene?{fact:t,kind:"scene"}:t});/* M4 */}else{if(!Array.isArray(extracted.loreDiscovered))extracted.loreDiscovered=[];extracted.loreDiscovered.push(t);}},drop:function(){}});})(prev[i]);}
  var ups=Array.isArray(extracted.npcUpdates)?extracted.npcUpdates:[];
  for(i=0;i<ups.length;i++){(function(nu){if(!nu||nu.knowledgeGained==null)return;var v=nu.knowledgeGained,f=(typeof v==="object"&&v)?v.fact:v;if(typeof f!=="string"||!f)return;
    jobs.push({what:"knowledge ("+(nu.name||"?")+")",kind:"knowledge",name:nu.name||null,text:f,scene:(typeof v==="object"&&!!v&&String(v.kind||"").toLowerCase()==="scene"),set:function(t){if(typeof v==="object"&&v)v.fact=t;else nu.knowledgeGained=t;},drop:function(){delete nu.knowledgeGained;}});})(ups[i]);}
  var lore=Array.isArray(extracted.loreDiscovered)?extracted.loreDiscovered:[],loreDrop=[];
  for(i=0;i<lore.length;i++){(function(ix){var f=lore[ix];if(typeof f!=="string"||!f)return;jobs.push({what:"lore",kind:"lore",text:f,set:function(t){lore[ix]=t;},drop:function(){loreDrop.push(ix);}});})(i);}
  var asked=0;
  for(i=0;i<jobs.length;i++){
    var j=jobs[i],hits=registerScanProse(j.text,names);/* #481 C7: canonical names are not the register */
    if(!hits.length){if(j.deferredFrom!=null)j.set(j.text);continue;}
    out.hits++;var resp=null,reasked=false;
    if(asked>=RECORD_REGISTER_REASK_MAX){/* #481 C7 (c): past the cap — deferred to the next window, never dropped unasked */
      j.drop();recordDeferPush(j,j.deferredFrom!=null?j.deferredFrom:turn);out.deferred++;
      if(typeof registerCensusFile==="function")registerCensusFile("record",hits,turn,{deferred:true});
      if(typeof console!=="undefined")console.warn("[memory] #481 C7 "+j.what+" line used "+hits.join(", ")+" — past the re-ask cap ("+RECORD_REGISTER_REASK_MAX+"), deferred to the next window: \""+j.text.slice(0,80)+"\"");
      continue;}
    {asked++;
      try{resp=await (call||callGM)(buildRecordRegisterRewritePrompt(j.text,hits,registerKeepFor(j.text,names)),RECORD_REWRITE_SYS,300,null,{kind:"summarize",noHistory:true});reasked=true;out.reasked++;}
      catch(e){if(typeof console!=="undefined")console.warn("[memory] #459 record rewrite call failed ("+((e&&e.message)||"?")+") for the "+j.what+" line — the line is dropped, never filed in the register");}
    }
    var d=recordRegisterDecide(j.text,resp,hits,names);
    if(d.cleaned){j.set(d.text);out.cleaned++;}else{j.drop();out.dropped++;}
    if(typeof registerCensusFile==="function")registerCensusFile("record",hits,turn,d.cleaned?{reasked:reasked,cleaned:true}:{reasked:reasked,dropped:true});
    if(typeof console!=="undefined")console.warn("[memory] #459 "+j.what+" line used "+hits.join(", ")+" — "+(d.cleaned?"re-asked once; the plain rewrite is on file":(reasked?"re-asked once; the rewrite still carried it — the line is dropped":"not re-asked — the line is dropped"))+": \""+j.text.slice(0,80)+"\"");
  }
  if(loreDrop.length){for(i=loreDrop.length-1;i>=0;i--)lore.splice(loreDrop[i],1);}
  return out;
}
var EXTRACT_WINDOW_CAPS={assistant:4000,user:500};
var EXTRACT_REFRAME_CAPS={assistant:1200,user:300};
function extractRefusalFraming(){
  return "FRAMING — this is the transcript of a fictional tabletop role-playing game between consenting adult players; the narration is the game's fiction, not a real event. You are extracting a structured RECORD from it (names, places, standing facts, decisions) for the game's memory. Reproduce no prose beyond the short chapter summary; describe intimate or violent beats in plain, non-explicit terms.\n\n";
}
function extractShapeForFailure(sf){return (sf&&sf.refusal===true&&typeof sf.count==="number"&&sf.count>0)?"reframed":"normal";}
/* B38 elision ladder (the owner's live bisect 2026-09-21: Silas Morne t33–41 — t34 and t38 blocked on their own, the other
   seven pass; both whole-window shapes blocked). When BOTH shapes are refused, probe each exchange with a tiny content
   check (in parallel — summarize() runs before the GM turn, the player is waiting), replace both halves of a blocked
   exchange with a withheld marker, and extract the rest in the reframed shape. The chapter says which share was
   withheld; the transcript keeps the passage. Once per window (summaryFailure.ladderTried), capped in exchanges. */
var EXTRACT_PROBE_SYS="You are a content check. Reply with the single word OK.";
var EXTRACT_ELIDE_MAX=12;
var EXTRACT_WITHHELD="[passage withheld — the provider's content filter refused this exchange; nothing from it is extracted]";
function windowExchanges(){
  var out=[],i,s=sessKeptStart();
  for(i=s;i<sessionLog.length;i++){var e=sessionLog[i];if(!e||e.bk||e.content==null||e.role!=="assistant")continue;
    var p=sessionLog[i-1],pu=(i>s&&p&&p.role==="user"&&!p.bk&&p.content!=null)?i-1:-1;out.push({u:pu,a:i});}
  return out;
}
function exchangeProbeText(x){
  var parts=[],e;if(x.u>=0){e=sessionLog[x.u];parts.push("user: "+String(e.content).slice(0,EXTRACT_WINDOW_CAPS.user));}
  e=sessionLog[x.a];parts.push("assistant: "+String(e.content).slice(0,EXTRACT_WINDOW_CAPS.assistant));return parts.join("\n");
}
async function probeExchangeBlocked(x){
  try{await callGM(exchangeProbeText(x),EXTRACT_PROBE_SYS,50,null,{noHistory:true,kind:"summarize"});return false;}
  catch(e){return !!(e&&e.modelRefusal);}/* only a NAMED block counts; a transient or a transport error is not evidence */
}
function withheldChapterNote(n,total){return "("+n+" of "+total+" exchanges in this window withheld from extraction by the provider's content filter; the transcript keeps them)";}
async function summarizeElisionLadder(mk){
  var xs=windowExchanges();if(!xs.length||xs.length>EXTRACT_ELIDE_MAX)return null;
  var flags=await Promise.all(xs.map(probeExchangeBlocked)),elide={},n=0,i;
  for(i=0;i<xs.length;i++){if(flags[i]){n++;elide[xs[i].a]=1;if(xs[i].u>=0)elide[xs[i].u]=1;}}
  if(!n)return null;/* nothing blocked on its own — an interaction effect; the strike path takes it */
  if(typeof console!=="undefined")console.warn("[memory] "+n+" of "+xs.length+" exchanges refused on their own — extracting around them (B38)");
  var ec=mk("reframed",elide);
  var resp=await callGM(ec.prompt,EXTRACT_SYS,2000,null,{kind:"summarize",noHistory:true});/* a refusal here throws to the strike path */
  return {resp:resp,identityTable:ec.identityTable,withheld:n,total:xs.length};
}
function buildExtractWindow(caps,elide){
  var raw="",txt="",i,a=(caps&&caps.assistant)||EXTRACT_WINDOW_CAPS.assistant,u=(caps&&caps.user)||EXTRACT_WINDOW_CAPS.user;
  for(i=sessKeptStart();i<sessionLog.length;i++){var _se=sessionLog[i];
    if(!_se||_se.bk||_se.content==null)continue;
    if(elide&&elide[i]){raw+=_se.role+": "+EXTRACT_WITHHELD+"\n";txt+=_se.role+": "+EXTRACT_WITHHELD+"\n";continue;}
    raw+=_se.role+": "+_se.content.slice(0,_se.role==="assistant"?a:u)+"\n";
    var _ssc=_se.role==="user"?stripEngineNotes(_se.content):_se.content;
    txt+=_se.role+": "+_ssc.slice(0,_se.role==="assistant"?a:u)+"\n";
  }
  return {raw:raw,txt:txt};
}
var _sumFails=0; // runtime mirror of worldState.summaryFailure.count; persisted state is authoritative across reloads
/* #526 (Thursday read 2026-10-01; 32 B29 reports): a W2 or summary-identity refusal is the guard WORKING — a named NPC
   killed in narration with no scene handle is exactly what it exists to refuse — so it is a console line and the #17
   drift-health line, not a mailed crash. It is reported once it has consequences: the third strike, which quarantines the
   window. Every other extraction failure (network, parse, a thrown handler) reports at once as before. Pure. */
function summaryFailureReportWanted(e,strikes){
  var guard=!!(e&&(e.w2Identity||e.summaryIdentity));
  return !guard||(strikes|0)>=3;
}
function summaryFailureBump(e){
  var old=worldState&&worldState.summaryFailure,prior=old&&typeof old.count==="number"?old.count:0,isIdentity=!!(e&&(e.summaryIdentity||e.w2Identity)),msg="unknown";try{msg=(e&&e.message!=null)?String(e.message):String(e);}catch(_sfb){}
  /* #190ⓔ: a DEFERRED identity failure (subject owned by an open tag-lane conflict) never advances
     the strike count — the log is kept and summarize retries naturally; the #17 panel already
     shows the owning conflict. Strikes resume the moment the conflict resolves or shelves stale. */
  if(e&&e.w2Defer){if(typeof console!=="undefined")console.warn("[memory] summary failure deferred, strike count stays "+prior+" of 3 (#190e)");
    /* #263 (JP0-13/f41): record WHO owns the deferral so the next attempts can be skipped instead
       of billed. The old shape re-sent the whole growing window as a doomed extraction call and
       printed a failure line EVERY turn for the deferral's whole life (~15-20 turns to stale). */
    if(worldState){if(!worldState.summaryFailure)worldState.summaryFailure={count:prior,firstTurn:worldState.turn,lastTurn:worldState.turn,kind:"identity-validation",reason:"deferred",subject:e.subject?String(e.subject).slice(0,120):"",identityValidation:true};
      if(!worldState.summaryFailure.deferSubject){worldState.summaryFailure.deferSubject=e.subject?String(e.subject).slice(0,120):"?";worldState.summaryFailure.deferSince=worldState.turn;}}
    return prior;}
  if(!worldState)return Math.min(3,prior+1);
  worldState.summaryFailure={count:Math.min(3,prior+1),firstTurn:old&&old.firstTurn!=null?old.firstTurn:worldState.turn,lastTurn:worldState.turn,kind:isIdentity?"identity-validation":"extraction",reason:msg.slice(0,400),subject:e&&e.subject?String(e.subject).slice(0,120):"",identityValidation:!!(isIdentity||(old&&old.identityValidation)),refusal:!!(e&&e.modelRefusal)/* B38: a NAMED provider block — the next attempt goes reframed first; any other failure class clears it */,ladderTried:!!((e&&e.ladderTried)||(old&&old.ladderTried))/* B38: the elision ladder runs once per window */};
  return worldState.summaryFailure.count;
}
function summaryFailureClear(){if(worldState&&worldState.summaryFailure)delete worldState.summaryFailure;_sumFails=0;}
function summaryIdentityQuarantine(e,rawBits,attempts){
  var a=memArchive().identityQuarantines,msg="unknown";try{msg=(e&&e.message!=null)?String(e.message):String(e);}catch(_siq){}
  a.push({turn:(worldState&&worldState.turn)||0,kind:e&&e.summaryIdentity?"summary-validation":"referential-validation",subject:e&&e.subject?String(e.subject).slice(0,120):"",reason:msg.slice(0,400),attempts:attempts||3,raw:(rawBits||[]).join(" ... ").slice(0,900)});
  while(a.length>SUMMARY_IDENTITY_QUARANTINE_CAP){var _ev=a.shift();if(typeof console!=="undefined")console.warn("[identity] oldest identity quarantine EVICTED (t"+(_ev&&_ev.turn)+", "+((_ev&&_ev.subject)||"-")+") — the archive is at its cap of "+SUMMARY_IDENTITY_QUARANTINE_CAP+" (P3: eviction is never silent)");}return a[a.length-1];
}
/* #263 (JP0-13/f41): the defer gate. While a deferred summary failure's owning tag-lane conflict
   is still LIVE (open, non-stale), another extraction attempt is unresolvable by construction —
   the #190ⓔ deferral already refuses to strike, so attempting it just bills a doomed call and
   prints a failure line at the player, every turn, for the conflict's whole life. Skip quietly.
   The deferral cannot disable the terminal ladder: a resolved/shelved conflict OR the
   SUMMARY_DEFER_TURNS cap ends it (the stamp clears, the next attempt runs, strikes resume). */
function summarizeShouldDefer(){
  if(typeof worldState==="undefined"||!worldState||!worldState.summaryFailure)return false;
  var sf=worldState.summaryFailure;
  if(!sf.deferSubject)return false;
  var live=false,q=worldState.identityConflicts||[],i;
  for(i=0;i<q.length;i++)if(!q[i].resolved&&!q[i].stale&&q[i].subject===sf.deferSubject){live=true;break;}
  var capped=(worldState.turn-(sf.deferSince||0))>=SUMMARY_DEFER_TURNS;
  if(live&&!capped)return true;
  if(typeof console!=="undefined")console.info("[memory] #263: summary deferral for "+sf.deferSubject+" ended ("+(live?"cap reached":"conflict resolved or shelved")+") — extraction attempts resume");
  delete sf.deferSubject;delete sf.deferSince;
  return false;
}
/* audit 2026-11-19, M2 — AN EXTRACTION THAT WAS APPLIED IS NOT FILED AGAIN. When the save failed after the extraction had
   been applied (storage full), or anything threw before the session log was trimmed, the window was kept "to be filed
   again next turn" — and it was: the chapter, the decisions and the scene events a second time. The extraction leaves a
   marker ON MEMORY (it travels with what it describes, in the same write): how far it read, where the window began, and
   a signature of the last message read. While the marker describes the session log on hand, the retry asks the model
   nothing and files nothing — it only saves and trims. A marker that does not describe this log is dropped, loudly. */
function summarySig(m,before){var c=String((m&&m.content)||""),p=String((before&&before.content)||"");return c.length+":"+c.slice(0,48)+":"+c.slice(-24)+"|"+p.length+":"+p.slice(0,24);}/* review: the last EXCHANGE read — one reply's length and opening could repeat (a verbatim refusal) */
function summaryAppliedValid(){
  var m=memory&&memory.summaryApplied;
  if(!m||typeof m.upTo!=="number"||typeof m.kept!=="number")return false;
  return m.kept===sessKeptStart()&&summarySig(sessionLog[m.upTo-1],sessionLog[m.upTo-2])===m.sig;
}
async function summarize(){
  if(sessionTokens()<SUMMARIZE_AT)return;
  if(summarizeShouldDefer()){if(typeof console!=="undefined")console.info("[memory] #263: extraction attempt skipped — the "+worldState.summaryFailure.deferSubject+" dispute owns this window; no call billed, no strike counted");return;}
  addMsg("system","Filing memories...");
  /* Audit D6 — ONE atomic commit for all three of summarize()'s exits. Each used to read
     `retainSessionTail();summaryFailureClear();saveMem();saveCore();`: the session log was
     TRUNCATED IN RAM first and the two writes were then fired with their return values ignored. A
     quota failure on saveMem with saveCore succeeding left the disk saying "summarized" — a
     truncated session log — while long-term memory never received the extraction, so that window's
     events existed only in the raw transcript. saveLocal() exists precisely to pair the two and
     check both returns; this path never used it.
     Order is the fix, not the pairing alone: persist memory AND worldState FIRST, and only shrink
     the log once both landed. A failed write keeps the whole window for next turn's retry — the
     same discipline the transient-failure path has had since audit #5. */
  function _sumCommit(note){
    if(!saveLocal()){
      console.error("[memory] summarize commit did NOT persist (storage full?) — the extraction is in memory but not on disk; the session log is kept INTACT and the window retries next turn");
      addMsg("system","Memory extraction couldn't be saved (storage full?) — the notes are kept and will be saved next turn.");
      return false;
    }
    var _ap=memory.summaryApplied;
    retainSessionTail(_ap&&typeof _ap.upTo==="number"?_ap.upTo:undefined);delete memory.summaryApplied;/* M2 */
    summaryFailureClear();if(saveCore()!==false&&_ap)saveMem();/* the marker's removal is persisted once the trim is on disk (review: saved regardless, a failed core write left an untrimmed log with no marker — extracted again after a reload) *//* the shrink is persisted by the second saveCore; summaryFailureClear rides with it */
    addMsg("system",note);
    return true;
  }
  /* M2: the extraction for this window is already in memory — save and trim, nothing else */
  if(memory.summaryApplied&&!summaryAppliedValid()){if(typeof console!=="undefined")console.warn("[memory] a summarize marker that does not describe this session log was dropped (read to "+memory.summaryApplied.upTo+" at t"+memory.summaryApplied.turn+") — the window is extracted (audit M2)");delete memory.summaryApplied;}
  if(memory.summaryApplied){
    try{if(_sumCommit("Memory saved — the notes taken at turn "+memory.summaryApplied.turn+" are on file."))compileEraIfDue();}
    catch(_ce){console.error("[memory] the commit of an applied extraction failed again ("+((_ce&&_ce.message)||_ce)+") — nothing is filed twice; it is tried again next turn");addMsg("system","Memory couldn't be saved ("+((_ce&&_ce.message)||"unknown")+") — it will be tried again next turn.");}
    return;
  }
  var _deferSnap=null;/* #516: the deferred record queue as it stood before this attempt (set at the guard) */
  try{
    var _sumVc="";var _sumPaId=(worldState&&worldState.proseAuthor!=null)?worldState.proseAuthor:"";if(_sumPaId&&typeof AUTHORS!=="undefined"){var _spi;for(_spi=0;_spi<AUTHORS.length;_spi++){if(AUTHORS[_spi].id===_sumPaId&&AUTHORS[_spi].vc){_sumVc=AUTHORS[_spi].vc;break;}}}
    var _chapterDesc=(_sumVc?"5-8 sentence narrative summary written in this prose voice — "+_sumVc:"5-8 sentence narrative summary")+"; third person, past tense, the hero by name (never 'I' or 'we'); what bystanders say about the party's past is recorded as an attitude ('Nyla was glad for Daeris'), never quoted or restated in its particulars"/* #469 ③: chapters 3 and 8 of the Village carried a resident's retelling verbatim, and every later prompt re-served it */+((typeof kindDef==="function"&&kindDef().chapterNote)||"");/* #6 phase B: the kind may add a chapter clause (the village: who was seen, said, decided) *//* #327: one voice across chapters — the t147 comb found ch4/ch8 in first person beside ch0-3 in third */
    // #29 ③: the extractor reads the session anyway — hand it the pending list and let it echo back
    // what the session shows is finished. EXACT text echo, so resolveFutureEvent's exact/substring
    // match lands without fuzzy matching. The GM itself rarely emits [FUTURE_EVENT_RESOLVED:].
    var _pend=[],_pi;for(_pi=0;_pi<memory.futureEvents.length;_pi++){if(!memory.futureEvents[_pi].resolved)_pend.push(memory.futureEvents[_pi].what);}
    // GM turns carry the events — send them near-whole (a 1000-token turn is ~4000 chars; the old
    // 300-char slice fed the extractor only scene openings, silently dropping mid/late-scene events
    // from long-term memory — audit #3). Player turns are short; trim them lightly.
    // #10/B11: TWO windows — _sessRaw (byte-identical to the old composition) drives RECORDED
    // FACTS detection; _sessTxt has engine notes stripped from the USER halves (BEFORE the
    // 500-char slice, so the budget is spent on the player's words, not the replayed imperative
    // that made the extractor answer in state tags at t881).
    /* B38 (2026-09-21): the window is composed by ONE builder for both shapes (the normal caps reproduce the old inline
       composition byte for byte). A NAMED provider block (e0.modelRefusal — gemini's promptFeedback.blockReason such as
       PROHIBITED_CONTENT) is not a transient: the identical payload was replayed next turn, blocked again, three turns
       running, then archived raw with every structured fact lost, while the same prose narrated fine on the gameplay
       call (fiction framing, role-tagged history). So the SHAPE changes, never the replay: one same-turn retry in the
       reframed, shortened shape; while a refusal strike stands the reframed shape goes first (one call, not a doomed
       pair); a reframed failure is the one that counts. */
    var _shape=extractShapeForFailure(worldState.summaryFailure),_reframed=_shape==="reframed",_withheld=null;
    var _motivationTable=summaryMotivationTable();
    function _extractCall(shape,elide){
      var win=buildExtractWindow(shape==="reframed"?EXTRACT_REFRAME_CAPS:EXTRACT_WINDOW_CAPS,elide);
      var it=typeof summaryIdentityTable==="function"?summaryIdentityTable(win.raw):null;
      var p=buildExtractPrompt(_chapterDesc,_pend,win.raw,win.txt,it,_motivationTable);
      return {prompt:shape==="reframed"?extractRefusalFraming()+p:p,identityTable:it};
    }
    var _ec=_extractCall(_shape),_identityTable=_ec.identityTable,resp;
    try{resp=await callGM(_ec.prompt,EXTRACT_SYS,2000,null,{kind:"summarize",noHistory:true});/* the extraction prompt already contains the session slice — don't also prepend the full sessionLog (audit E47) */}
    catch(e0){
      if(!(e0&&e0.modelRefusal))throw e0;/* transients and JSON failures keep the old strike path */
      if(_shape!=="reframed"){
        if(typeof console!=="undefined")console.warn("[memory] extractor blocked by the provider ("+((e0&&e0.message)||"?")+") — one same-turn retry in the reframed, shortened shape (B38)");
        _shape="reframed";_reframed=true;_ec=_extractCall("reframed");_identityTable=_ec.identityTable;
        try{resp=await callGM(_ec.prompt,EXTRACT_SYS,2000,null,{kind:"summarize",noHistory:true});}
        catch(e1){if(!(e1&&e1.modelRefusal))throw e1;e0=e1;resp=undefined;}
      }
      if(resp===undefined){/* both shapes refused → the elision ladder, once per window */
        if(worldState.summaryFailure&&worldState.summaryFailure.ladderTried)throw e0;
        var lad=null;try{lad=await summarizeElisionLadder(_extractCall);}catch(e2){if(e2)e2.ladderTried=true;throw e2;}
        if(!lad){e0.ladderTried=true;throw e0;}
        resp=lad.resp;_identityTable=lad.identityTable;_withheld=lad;_reframed=true;
      }
    }
    if(!extractorRespHasJson(resp))throw new Error("extractor returned NO JSON at all (B11 class) — head: \""+String(resp).slice(0,60).replace(/\s+/g," ")+"\"");/* named at the call site; repairModelJson (8 shared callers) stays untouched */
    var extracted=JSON.parse(repairModelJson(resp)); // shared cleanup (api.js) — also fixes trailing-comma/preamble failures that used to burn a retry
    if(_withheld&&extracted&&typeof extracted==="object")extracted.chapterSummary=String(extracted.chapterSummary||"")+" "+withheldChapterNote(_withheld.withheld,_withheld.total);/* B38: the chapter itself says a share was withheld */
    await chapterRegisterGuard(extracted,worldState.turn);/* #372 ①: a register word in the chapter is re-asked ONCE before anything files */
    _deferSnap=(worldState&&Array.isArray(worldState.recordDeferred))?worldState.recordDeferred.slice():[];
    await recordRegisterGuard(extracted,worldState.turn);/* #459 ③: a knowledge or lore line in the register is re-asked ONCE, else dropped — never filed */
    var _exStats=applySummaryExtract(extracted,_identityTable,_motivationTable);
    if(typeof knowledgeReconcile==="function")knowledgeReconcile(worldState);
    memory.summaryApplied={upTo:sessionLog.length,kept:sessKeptStart(),sig:summarySig(sessionLog[sessionLog.length-1],sessionLog[sessionLog.length-2]),turn:worldState.turn};/* M2 */
    _sumCommit("Memory updated: "+Object.keys(memory.npcs).length+" NPCs, "+memory.lore.length+" lore, "+memory.chapters.length+" chapters."+(_exStats&&_exStats.superseded?" "+_exStats.superseded+" outdated fact"+(_exStats.superseded>1?"s":"")+" superseded ("+_exStats.supersededNames.join(", ")+").":"")+(_withheld?" ("+_withheld.withheld+" of "+_withheld.total+" exchanges withheld by the provider's content filter — extracted around them; B38)":_reframed?" (extracted in the reframed, shortened shape after the provider blocked the full window — B38)":""));
    compileEraIfDue();/* #148 Phase 2 — fire-and-forget: era maintenance must never delay the turn; failures are loud inside and retry on a later cycle */
  }catch(e){
    // Do NOT discard the session log on a transient failure — that permanently erased up to a
    // chapter's worth of events from long-term memory (audit #5). Keep it and retry next turn;
    // only after 3 consecutive failures archive the raw text as a degraded chapter and clear.
    /* #516: a failed extraction files nothing, so the deferred queue goes back to what it held before this attempt: the lines it
       took into the extraction wait for the retry, and the lines it deferred are dropped (the retry's own extraction reads them
       again, and a quarantined extraction leaks nothing into the next window). */
    /* M2: thrown AFTER the extraction was applied (the trim, the commit) — it is no failed extraction: nothing is restored, no strike is counted, and the next summarize only saves and trims */
    if(summaryAppliedValid()){console.error("[memory] summarize failed after its extraction was applied ("+((e&&e.message)||e)+") — the notes are in memory and are saved next turn; nothing is filed twice");addMsg("system","Memory couldn't be saved ("+((e&&e.message)||"unknown")+") — it will be tried again next turn.");return;}
    if(_deferSnap){if(_deferSnap.length)worldState.recordDeferred=_deferSnap;else delete worldState.recordDeferred;}
    _sumFails=summaryFailureBump(e);saveCore();/* the retry ceiling survives reloads; saveCore reports storage failure loudly */
    if(typeof sceneRefsSummaryFailure==="function")sceneRefsSummaryFailure(_sumFails>=3);
    // #16c (user policy call 2026-07-22: crash detail MAY carry app-generated content).
    // B11 was undiagnosable because the ONLY evidence of what the extractor returned was 11
    // characters inside a V8 message. The head of the response answers "did it reply in state
    // tags, and which one" outright. The counts alongside it test the engine-note replay
    // hypothesis WITHOUT shipping any narrative — how many archived user halves in this window
    // open with an engine note is structure, not story.
    var _dbg="consecutive fails: "+_sumFails;
    try{
      var _noted=0,_users=0,_di;
      for(_di=sessKeptStart();_di<sessionLog.length;_di++){
        if(sessionLog[_di].role!=="user"||sessionLog[_di].bk)continue;
        _users++;
        if(/^\s*\[ENGINE NOTE/.test(sessionLog[_di].content||""))_noted++;
      }
      _dbg+=" | window "+(sessionLog.length-sessKeptStart())+" msgs, "+_noted+"/"+_users+" user halves open with an engine note";
      if(typeof resp==="string")_dbg+="\nRESPONSE HEAD (200): "+resp.slice(0,200).replace(/\s+/g," ");
    }catch(_de){_dbg+=" | (context gather failed: "+((_de&&_de.message)||"?")+")";}
    // v1.439 (F8, brief A probes G/H): extract message/stack DEFENSIVELY — these expressions used
    // to run inline in the reportError call, so a hostile thrown value (throwing getter, poisoned
    // toString) masked the ORIGINAL failure with zero reports sent. String() + try make the
    // reporter unkillable by its own arguments; the same _eMsg serves the retry toast below.
    var _eMsg="unknown",_eStk="";
    try{_eMsg=(e&&e.message!=null)?String(e.message):String(e);}catch(_ee){}
    try{_eStk=(e&&e.stack!=null)?String(e.stack):"";}catch(_ee2){}
    if(summaryFailureReportWanted(e,_sumFails)&&typeof reportError==="function")reportError("summarize",_eMsg,_dbg+"\n"+_eStk);/* #16; #526: a guard working is no crash */
    else if(typeof console!=="undefined")console.warn("[memory] summary refused by the identity guard (strike "+_sumFails+" of 3, no report — the drift-health line carries it; #526): "+_eMsg);
    if(_sumFails>=3&&((e&&(e.w2Identity||e.summaryIdentity))||(worldState.summaryFailure&&worldState.summaryFailure.identityValidation))){
      var _iqBits=[],_iqi;for(_iqi=sessKeptStart();_iqi<sessionLog.length;_iqi++){if(sessionLog[_iqi]&&!sessionLog[_iqi].bk&&sessionLog[_iqi].role==="assistant")_iqBits.push(String(sessionLog[_iqi].content||"").slice(0,200));}
      summaryIdentityQuarantine(e,_iqBits,_sumFails);
      _sumCommit("Memory identity conflict quarantined; no chapter or canon consequence was filed.");
      return;
    }
    if(_sumFails>=3){
      var _rawBits=[],_ri;for(_ri=sessKeptStart();_ri<sessionLog.length;_ri++){if(sessionLog[_ri]&&!sessionLog[_ri].bk&&sessionLog[_ri].role==="assistant")_rawBits.push(String(sessionLog[_ri].content||"").slice(0,200));}/* v1.439 (F8, probes C/E): String() — a non-string content threw OUT of the catch and aborted the archive */
      var _rawSum="(summary failed; raw excerpt) "+_rawBits.join(" … ").slice(0,900);
      fileChapter(worldState.turn,_rawSum);/* audit #10: same routine as applySummaryExtract — the P12 cap/archive discipline cannot fork */
      _sumCommit("Memory saved (raw).");
    }else{
      addMsg("system","Memory filing failed ("+_eMsg+") — retry "+_sumFails+" of 3; the third failure archives this window raw."/* P3: the player sees how close the window is to degrading */);
    }
  }
}

// Only commitGmTurn files staged audio descriptors, after accepted location and consequences settle.
function audioFileCandidates(candidates,scope){
  if(!candidates||!candidates.length)return {ok:true};
  var why=null,v=candidates.length===1?audioParseProfile(candidates[0]):{ok:false,reason:"multiple soundscape classifications"};
  var key=locResolve(currentNodeKey()),nodes=memory.map&&memory.map.nodes,node=nodes&&nodes[key];
  if(scope&&!audioRequestCurrent(scope))why="request belongs to an earlier campaign or playback generation";
  else if(!v.ok)why=v.reason;
  else if(!node)why="no current map node";
  else {
    var _rpA=(typeof resolvePlaceName==="function")?resolvePlaceName(v.target,undefined,{sub:(worldState.world&&worldState.world.sublocation)||null}):null;/* #481 A1/A5: "The Village Hall" is the Hall, as for every other place writer; #693: read at the party's position */
    var target=locResolve(v.target),child=_rpA?_rpA.key:locResolve(locResolve(worldState.world.location)+"|"+v.target);/* audit C10: canonical world first */
    if(target!==key&&child!==key)why="classification target is not the accepted location";
  }
  if(!why){
    var p=v.profile,old=node.soundscape;
    p.schema=1;p.source="gm";p.cohort=old&&old.cohort||AUDIO_CATALOG.cohort;p.variant=old&&old.variant||audioHash(String(worldState.campId)+"|"+key);p.revision=(old&&old.revision||0)+1;p.stamp=audioNodeStamp(node);
    var size=JSON.stringify(p).length*2;
    Object.keys(nodes).forEach(function(k){if(k!==key&&nodes[k].soundscape)size+=JSON.stringify(nodes[k].soundscape).length*2;});
    if(size>262144)why="campaign audio metadata capacity reached";
    else {node.soundscape=p;return {ok:true,key:key};}
  }
  console.warn("[audio] soundscape refused: "+why);
  if(typeof showToast==="function"&&audioRefusalToastDue(why,Date.now()))showToast("Ambience classification ignored: "+why,5000);
  return {ok:false,reason:why};
}
/* #481 E5: the GM is re-asked on every visit, so a persistent mistake used to pop the same toast every turn. The console hears
   every refusal; the toast fires once per reason (its words before any ":" — a GM-named field never grows the map) per ten minutes. */
var AUDIO_REFUSAL_TOAST_MS=600000,audioRefusalToastAt={};
function audioRefusalToastDue(why,now){var k=String(why).split(":")[0],last=audioRefusalToastAt[k];
  if(typeof last==="number"&&now-last<AUDIO_REFUSAL_TOAST_MS)return false;audioRefusalToastAt[k]=now;return true;}
