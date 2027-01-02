/* inventory.js — THE INVENTORY MODULE (#599 release (b) v1.1196, release (c) v1.1202; DOC/DESIGN_599_inventory_rows.md §2,
   §5.2, §12). One job: carried items, in both the shapes the game knows. Loads after helpers.js (keyedDict, itemBaseName) and
   before state.js, in every host that loads state.js — the game, the character editor, map cleanup, the browsers, the home page.

   • THE ROW FORM (what every sheet stores from release (c), save v11): {name, qty, equipped, …unknown fields carried}.
     invRows prepares rows from any input losslessly or refuses whole; invHealSheet installs them on a sheet (worn folds into
     equipped, junk is filed as evidence, the sheet is stamped) — the admission registry runs it at every door, the load
     included (state.js inventoryAdmitWorld). The row functions (invFind/Add/Remove/Rename/Equip/Count) are the ONE
     implementation of every write.
   • THE LEGACY FORM (what sheets stored through release (b)): an array of strings, a count as a trailing " xN". It is still
     READ everywhere (invEntries decodes it, invTextList prints it verbatim) — a save from before (c), a test fixture, a stale
     device's write-back. The functions under "THE LEGACY DELEGATES" keep the api.js names every caller and test knows, but
     each is a thin delegate: it PREPARES the list through invRows (strings → rows, in place, or a loud refusal that leaves
     the list as it was — §2.4 "writers prepare before mutation") and then calls the row function. Never a second
     implementation. The names retire in a later explicit cleanup commit once callers, tests and anchors have moved.

   ONE KEY. itemKey(name) is the pack rule — case, spaces, dash variants, a sibilant "-es"/"-e" (#518 ⑫), a trailing plural "s" — on a COUNT-FREE name. A
   legacy string decodes its count first (invStoredParse, invStoredKey); an object row's name is literal (I3: a row named
   "Torch x2" is an item called "Torch x2"). Where a provenance-free match is wanted (wants, the pair key, bible lookups)
   itemBaseKey projects the clause away — "(from …)" and " — …" — never a count. The TAG grammar (_qtyParse, QTY_MAX=999)
   reads what the GM writes and keeps its own bound; INV_QTY_MAX bounds stored rows (§5.2 ②). */
var INV_QTY_MAX=9999;
/* #518 ⑫ (acceptance 2026-10-12): a SIBILANT stem — ch, sh, ss — folds both its "-es" plural and an "-e" singular onto the stem
   before the plural "s" goes: "Torches" and "Torch" are one key ("torch"), so are "Pouches"/"Pouch", "Brushes"/"Brush",
   "Glasses"/"Glass" ("glas", as the "s" rule always made it); "Cache" and "Caches" stay together ("cach"). Deliberately NOT
   folded (each would split a pair that matches today): a single s ("Horses"/"Horse", "Cases"/"Case"), x ("Axes"/"Axe") and z
   ("Prizes"/"Prize", "Adzes"/"Adze") — "Boxes" still misses "Box". "Clothes" stays "clothe", never "Cloth". "Arrows" → "arrow". */
function itemKey(name){return String(name==null?"":name).toLowerCase().replace(/[—–−‑]/g,"-").replace(/\s*-\s*/g,"-").replace(/\s+/g," ").trim().replace(/(ch|sh|ss)es?$/,"$1").replace(/s$/,"");}
/* the provenance-free projection of a COUNT-FREE name: the first spaced dash begins a clause, a parenthesis is one too */
function itemProvenanceFree(name){var s=String(name==null?"":name),cut=s.search(/\s+[—–-]\s+/);if(cut>=0)s=s.slice(0,cut);s=s.replace(/\s*\(.*\)/,"");return s.replace(/\s+/g," ").trim();}
function itemBaseKey(name){return itemKey(itemProvenanceFree(name));}
/* #577 (acceptance 2026-10-12, probe 8): the name without its ONE trailing provenance clause, every qualifier kept — the clause is
   the spaced-dash tail ("Warded ring (silver) — taken from the crypt" → "Warded ring (silver)", the same first spaced dash
   itemProvenanceFree cuts at) or, failing that, a final "(from …)" parenthesis ("Signet ring (silver) (from Hemlock)" →
   "Signet ring (silver)"). Any other parenthesis is a qualifier and stays ("Warded ring (silver)" is returned whole), so a reader
   of this projection still tells the silver ring from the plain one. Read by the want match only (wantedFor, memory.js). */
function itemClauseFree(name){var s=String(name==null?"":name),cut=s.search(/\s+[—–-]\s+/);if(cut>=0)s=s.slice(0,cut);else s=s.replace(/\s*\(\s*from\s[^()]*\)\s*$/i,"");return s.replace(/\s+/g," ").trim();}
/* the STORED grammar (§5.2 ②): a trailing " xN", N ≥ 1 with no leading zero, is a count; anything else is a literal name with
   one unit. It never clamps — a stored count above INV_QTY_MAX is the caller's refusal, never a silent cut. */
function invStoredParse(s){var str=String(s==null?"":s).trim(),m=str.match(/^(.*\S)\s+x([1-9]\d*)$/i);return m?{name:m[1],qty:parseInt(m[2],10)}:{name:str,qty:1};}/* trimmed first: "Torch x3 " is three torches, as the old reader and the tag grammar read it (review (b) 6) */

/* ═══ THE ROW FORM ═══
   I1 qty is an integer in 1…INV_QTY_MAX; a write or a fold that would pass it refuses, never clamps.
   I2 no two rows share an item key — STRICT (review 41 R3: key-only catalogs, marks and ledgers cannot tell two apart).
   I3 name is literal; only a legacy STRING parses a stored count.
   I4 equipped is a boolean on the whole row.
   I5 unknown own fields ride every preparation, removal fragment and copy verbatim; a same-key fold happens only when the
      two rows' extra fields deep-equal, else the whole preparation refuses with the source intact.
   §5.2 ① plain JSON only: a value JSON cannot carry losslessly (a function, a symbol, undefined, NaN, ±Infinity, negative
   zero, an accessor, a cycle, a Date or any other object type) refuses before any clone. Nothing here touches its inputs. */
function invJsonIssue(v,seen){
  seen=seen||[];var t=typeof v,k,r,d;
  if(v===null||t==="string"||t==="boolean")return "";
  if(t==="number"){if(v!==v||v===Infinity||v===-Infinity)return "a non-finite number";if(v===0&&1/v<0)return "negative zero";return "";}
  if(t==="undefined")return "an undefined value";if(t==="function")return "a function";if(t==="symbol")return "a symbol";
  if(t!=="object")return "an unsupported value";
  if(seen.indexOf(v)>=0)return "a cycle";seen.push(v);
  var proto=Object.getPrototypeOf(v);if(proto!==null&&proto!==Object.prototype&&proto!==Array.prototype)return "an unsupported object type";
  if(Array.isArray(v)){for(k=0;k<v.length;k++){r=invJsonIssue(v[k],seen);if(r)return r;}}
  else for(k in v){if(!Object.prototype.hasOwnProperty.call(v,k))continue;d=Object.getOwnPropertyDescriptor(v,k);if(d&&(d.get||d.set))return "an accessor";r=invJsonIssue(v[k],seen);if(r)return r;}
  seen.pop();return "";
}
function invDeepEqual(a,b){
  if(a===b)return true;if(typeof a!==typeof b||!a||!b||typeof a!=="object")return false;
  if(Array.isArray(a)!==Array.isArray(b))return false;var i;
  if(Array.isArray(a)){if(a.length!==b.length)return false;for(i=0;i<a.length;i++)if(!invDeepEqual(a[i],b[i]))return false;return true;}
  var ka=Object.keys(a).sort(),kb=Object.keys(b).sort();if(ka.length!==kb.length)return false;
  for(i=0;i<ka.length;i++){if(ka[i]!==kb[i]||!invDeepEqual(a[ka[i]],b[kb[i]]))return false;}return true;
}
function invExtras(row){var o=keyedDict(),k;for(k in row)if(Object.prototype.hasOwnProperty.call(row,k)&&k!=="name"&&k!=="qty"&&k!=="equipped"&&k!=="instance")o[k]=row[k];return o;}/* a null-prototype bag: an own "__proto__" field is a field, never the prototype (review (b) 12) */
/* one entry → {ok,row,diag} (a detached row), {ok:false,diag} (junk: not an item), or {refuse} (the whole preparation stops) */
function invRowOf(entry){
  if(typeof entry==="string"){var p=invStoredParse(entry);if(!p.name)return {ok:false,diag:{reason:"an empty name",original:entry}};if(p.qty>INV_QTY_MAX)return {refuse:"a stored count above "+INV_QTY_MAX+" ('"+entry+"')"};return {ok:true,row:{name:p.name,qty:p.qty,equipped:false},diag:null};}
  if(!entry||typeof entry!=="object"||Array.isArray(entry)||typeof entry.name!=="string"||!entry.name.trim())return {ok:false,diag:{reason:"not an item",original:entry}};
  var ji=invJsonIssue(entry);if(ji)return {refuse:ji+" on '"+entry.name+"'"};
  var row=JSON.parse(JSON.stringify(entry)),diag=null,q=row.qty;
  if(typeof q==="number"&&q===Math.floor(q)&&q>=1){if(q>INV_QTY_MAX)return {refuse:"a count above "+INV_QTY_MAX+" on '"+row.name+"'"};}
  else{diag={reason:"an invalid count repaired to 1",original:JSON.parse(JSON.stringify(entry))};row.qty=1;}
  if(row.equipped!==true){if(row.equipped!==undefined&&row.equipped!==false)diag=diag||{reason:"a non-boolean equipped flag read as false",original:JSON.parse(JSON.stringify(entry))};row.equipped=false;}
  return {ok:true,row:row,diag:diag};
}
/* invRows(list, worn) → {ok, rows, diagnostics, reason}. Pure preparation: success is idempotent (rows in → the same rows
   out, no new diagnostics); refusal preserves the complete source and returns no rows. Junk (a number, null, a nameless
   object, an empty name, a worn name nobody carries) becomes a diagnostic with its complete original; the owner of the
   sheet (invHealSheet, release (c)) files those. A missing inventory is an empty list without evidence; a container that
   is not a list is kept whole as evidence and reads as empty (§5.2 ⑤). */
function invRows(list,worn){
  var rows=[],diags=[],idx=keyedDict(),i,r,k,have;
  if(list===undefined||list===null)list=[];
  if(!Array.isArray(list)){diags.push({reason:"the inventory is not a list",original:list});list=[];}
  for(i=0;i<list.length;i++){
    r=invRowOf(list[i]);
    if(r.refuse)return {ok:false,rows:null,diagnostics:[],reason:r.refuse};
    if(!r.ok){diags.push(r.diag);continue;}
    if(r.diag)diags.push(r.diag);
    k=itemKey(r.row.name);if(r.row.instance)k+="\u0000"+r.row.instance.ref;
    if(idx[k]!==undefined){have=rows[idx[k]];
      if(!invDeepEqual(invExtras(have),invExtras(r.row)))return {ok:false,rows:null,diagnostics:[],reason:"two rows share the key '"+k+"' with different fields ('"+have.name+"', '"+r.row.name+"')"};
      if(have.qty+r.row.qty>INV_QTY_MAX)return {ok:false,rows:null,diagnostics:[],reason:"folding '"+have.name+"' and '"+r.row.name+"' passes "+INV_QTY_MAX};
      have.qty+=r.row.qty;have.equipped=have.equipped||r.row.equipped;continue;}
    idx[k]=rows.length;rows.push(r.row);
  }
  var w=Array.isArray(worn)?worn:[];
  if(worn!==undefined&&worn!==null&&!Array.isArray(worn))diags.push({reason:"a worn list that is not a list",original:worn});/* #599 (c2), review 8: a malformed worn is EVIDENCE, never deleted in silence (§5.2 ⑤) */
  for(i=0;i<w.length;i++){if(typeof w[i]!=="string"||!w[i].trim()){if(w[i]!==undefined&&w[i]!==null)diags.push({reason:"a worn entry that is not a name",original:w[i]});continue;}k=itemKey(invStoredParse(w[i]).name);
    if(idx[k]!==undefined)rows[idx[k]].equipped=true;else diags.push({reason:"a worn item that is not carried",original:w[i]});}
  return {ok:true,rows:rows,diagnostics:diags,reason:""};
}
/* invFind: the exact key first, then a UNIQUE provenance-free base (the resolver rule of #481 A2); two candidates are
   ambiguous — nothing is chosen, and invFind.last says why. Returns the index or -1. */
/* a list may carry junk beside its rows (a bare list cannot file evidence — invPrepare keeps it verbatim); every row walk skips it */
function _invIsRow(e){return !!(e&&typeof e==="object"&&typeof e.name==="string");}
function invFindRow(rows,name){
  var i=invFind(rows,name);
  return i<0?null:rows[i];
}
function invFind(rows,name){
  var t=itemKey(name),i,hits=[],b;invFind.last=null;
  for(i=0;i<(rows||[]).length;i++)if(_invIsRow(rows[i])&&itemKey(rows[i].name)===t)hits.push(i);
  if(hits.length===1)return hits[0];
  if(hits.length>1){invFind.last={why:"ambiguous",names:hits.map(function(h){return rows[h].name;})};return -1;}
  b=itemBaseKey(name);if(b)for(i=0;i<(rows||[]).length;i++)if(_invIsRow(rows[i])&&itemBaseKey(rows[i].name)===b)hits.push(i);
  if(hits.length===1)return hits[0];
  invFind.last=hits.length>1?{why:"ambiguous",names:hits.map(function(h){return rows[h].name;})}:{why:"absent"};return -1;
}
function invCount(rows,name){var i=invFind(rows,name);return i<0?0:rows[i].qty;}
function invUnits(n){return (typeof n==="number"&&n===Math.floor(n)&&n>=1)?n:1;}
/* invAdd(rows, name, n, extras): stacks by key, else appends a row. `extras` (#599 (c2), review 4 — I5) is a fragment's unknown
   fields riding a TRANSFER: a new row carries them; a stack with the same fields takes the units; a stack with DIFFERENT
   fields refuses with fields:true (the caller restores the move). A plain add (no extras) merges as it always did. */
/* audit 2026-11-19, C7: a row's unknown fields are copied by NAME, and one may be named "__proto__" (JSON.parse makes it an own
   property). `row[k]=v` with that key sets the row's PROTOTYPE instead: the field was lost in the move and the row inherited
   its value — against I5 (unknown fields ride every move). Defined, never assigned. */
function invOwnSet(row,k,v){Object.defineProperty(row,k,{value:v,enumerable:true,writable:true,configurable:true});}
function invAdd(rows,name,n,extras,source){
  n=invUnits(n);var nm=String(name==null?"":name).trim(),t,i,row,k,ex=(extras&&typeof extras==="object")?keyedDict(extras):null,exn=ex?Object.keys(ex).length:0;if(!nm)return {ok:false,reason:"no name"};t=itemKey(nm);
  for(i=0;i<rows.length;i++)if(_invIsRow(rows[i])&&itemKey(rows[i].name)===t){if(rows[i].instance&&rows[i].instance.kind!=="stack"||source&&source.kind!=="stack")continue;
    if(exn&&!invDeepEqual(invExtras(rows[i]),ex))return {ok:false,reason:"'"+rows[i].name+"' carries different fields",fields:true};if(rows[i].qty+n>INV_QTY_MAX)return {ok:false,reason:"'"+rows[i].name+"' would pass "+INV_QTY_MAX};rows[i].qty+=n;if(!rows[i].instance&&source)rows[i].instance=JSON.parse(JSON.stringify(source));if(rows[i].instance)rows[i].instance.charges=rows[i].qty;return {ok:true,row:rows[i]};}
  if(n>INV_QTY_MAX)return {ok:false,reason:"a count above "+INV_QTY_MAX};row={name:nm,qty:n,equipped:false};if(exn)for(k in ex)invOwnSet(row,k,JSON.parse(JSON.stringify(ex[k])));if(source){row.instance=JSON.parse(JSON.stringify(source));if(source.kind==="stack")row.instance.charges=n;}rows.push(row);return {ok:true,row:row};
}
/* invRemove returns the removed FRAGMENT — the row's unknown fields with the units taken (I5 through a transfer) */
function invRemove(rows,name,n){
  n=invUnits(n);var i=invFind(rows,name),row,take,frag;
  if(i<0)return {ok:false,reason:(invFind.last&&invFind.last.why==="ambiguous")?"ambiguous: "+invFind.last.names.join(", "):"not carried",miss:invFind.last};
  row=rows[i];take=Math.min(n,row.qty);frag=JSON.parse(JSON.stringify(row));frag.qty=take;row.qty-=take;
  if(row.instance&&row.instance.kind==="stack"&&row.qty>0){row.instance.charges=row.qty;delete frag.instance;}
  if(row.qty<=0)rows.splice(i,1);
  return {ok:true,removed:frag,units:take,remainder:row.qty<=0?0:row.qty,name:row.name};
}
function invRename(rows,from,to){
  var i=invFind(rows,from),nm=String(to==null?"":to).trim(),t,j;if(i<0)return {ok:false,reason:"no '"+from+"'"};if(!nm)return {ok:false,reason:"no new name"};t=itemKey(nm);
  for(j=0;j<rows.length;j++)if(j!==i&&_invIsRow(rows[j])&&itemKey(rows[j].name)===t)return {ok:false,reason:"'"+nm+"' already on the sheet"};
  rows[i].name=nm;return {ok:true,row:rows[i]};
}
function invEquip(rows,name,on){
  var i=invFind(rows,name);if(i<0)return {ok:false,reason:"not carried"};
  if(on&&rows[i].equipped)return {ok:false,reason:"already equipped",row:rows[i]};if(!on&&!rows[i].equipped)return {ok:false,reason:"not equipped",row:rows[i]};
  rows[i].equipped=!!on;return {ok:true,row:rows[i]};
}
/* invText is a DISPLAY projection: two distinct rows can print alike; it is never the row's serialization or identity */
function invText(row){return String(row&&row.name)+(row&&row.qty>1?" x"+row.qty:"");}
/* invTextList(inv): every entry's text, for the prompt and every display that showed the old strings — a legacy STRING
   VERBATIM (the prompt stays byte-identical through (b)), a row through invText. The ONE join source outside this file. */
function invTextList(inv){var out=[],i;for(i=0;i<(inv||[]).length;i++){var e=inv[i];out.push(typeof e==="string"?e:(e==null?"":(typeof e==="object"&&typeof e.name==="string"?invText(e):String(e))));}return out;}/* junk prints as the old join printed it — null/undefined as "", a number as its digits — never "undefined" (review (b) 11) */
/* #599 (c2) — I5 through a TRANSFER. A fragment is what invRemove returned: the row's unknown fields with the units taken.
   invHasFields(frag) says whether it carries any; invFragsHaveFields(list) asks it of a pair's noted fragments; invCarryFields
   (rows, name, frag, units) puts a fragment's fields onto the destination row a transfer created — a row with the same fields
   takes the units as they are, a plain row of exactly those units takes the fields, anything else refuses (the caller restores
   the move). invHoldsRow(inv) is the write boundary's question — does this pack hold a row at all (inventoryStampWorld). */
function invHasFields(frag){return !!(frag&&typeof frag==="object"&&Object.keys(invExtras(frag)).length);}
function invFragsHaveFields(list){var i;for(i=0;i<(list||[]).length;i++)if(invHasFields(list[i]))return true;return false;}
function invCarryFields(rows,name,frag,units){
  var i=_invLegacyFind(rows,name),ex=frag?invExtras(frag):keyedDict(),k;if(i<0)return {ok:false,reason:"'"+name+"' is not on the sheet"};
  var row=rows[i],have=invExtras(row);if(invDeepEqual(have,ex))return {ok:true,row:row};
  if(Object.keys(have).length)return {ok:false,reason:"'"+row.name+"' already carries different fields"};
  if(row.qty!==units)return {ok:false,reason:"'"+row.name+"' is a stack of "+row.qty+" without those fields"};
  for(k in ex)invOwnSet(row,k,JSON.parse(JSON.stringify(ex[k])));return {ok:true,row:row};
}
function invHoldsRow(inv){var i;for(i=0;i<(inv||[]).length;i++)if(_invIsRow(inv[i]))return true;return false;}
/* a detached copy for preflights and snapshots (§5.2 ⑦) — validated first, so nothing is lost in the clone */
function invDetach(rows){var ji=invJsonIssue(rows);if(ji)return {ok:false,reason:ji,rows:null};return {ok:true,rows:JSON.parse(JSON.stringify(rows)),reason:""};}
/* invSnapshot(inv): the detached copy every preflight and before/after diff reads — a `.slice()` of a row list SHARES the row
   objects, so a check that removes from the copy would decrement the live pack (gate 14). A pack that cannot be copied is
   said on the console and reads as empty; the caller's own check then refuses. */
function invSnapshot(inv){var d=invDetach(inv||[]);if(d.ok)return d.rows;if(typeof console!=="undefined")console.error("[inventory] the pack could not be copied for a check — "+d.reason);return [];}

/* ═══ THE SHEET HEAL (#599 c, §5.2 ⑤–⑥) — ONE function installs the row form on a sheet: the admission registry's inventory
   entry runs it at every door (the load included), and every sheet-level delegate below runs it before a write.
   • invSheetIssue(sheet) is the read-only GATE: "" when the pack can be prepared, else why (a count over the bound, two rows
     with one key and different fields, malformed evidence already on the sheet). A refusal touches nothing.
   • invHealSheet(sheet) installs: the rows (worn folded into equipped by key, the field deleted), every diagnostic filed on
     sheet.inventoryJunk with its complete original (deduplicated by reason + content, so a repeated heal adds no bytes),
     sheetVer stamped. One bounded console line per NEW batch of evidence; a heal of fixed input is silent and changes nothing. */
function invSheetIssue(sheet){
  if(!sheet||typeof sheet!=="object")return "no sheet";
  if(sheet.inventoryJunk!==undefined&&!Array.isArray(sheet.inventoryJunk))return (sheet.name||"the sheet")+"'s inventory evidence is malformed (not a list) — refused, nothing overwritten";
  var r=invRows(sheet.inventory,sheet.worn);return r.ok?"":(sheet.name||"the sheet")+"'s inventory cannot be prepared: "+r.reason;
}
function invJunkKey(d){return String(d&&d.reason)+"\u0000"+JSON.stringify(d&&d.original===undefined?null:d.original);}
function invHealSheet(sheet){
  var why=invSheetIssue(sheet);if(why)return {ok:false,reason:why,changed:false,filed:0};
  var r=invRows(sheet.inventory,sheet.worn),changed=false,i,have=keyedDict(),junk=Array.isArray(sheet.inventoryJunk)?sheet.inventoryJunk:[],add=[];
  for(i=0;i<junk.length;i++)if(junk[i]&&typeof junk[i]==="object")have[invJunkKey(junk[i])]=1;
  for(i=0;i<r.diagnostics.length;i++){var k=invJunkKey(r.diagnostics[i]);if(!have[k]){have[k]=1;add.push(r.diagnostics[i]);}}
  if(!invDeepEqual(sheet.inventory,r.rows)){sheet.inventory=r.rows;changed=true;}
  if(sheet.worn!==undefined){delete sheet.worn;changed=true;}
  if(add.length){sheet.inventoryJunk=junk.concat(add);changed=true;
    if(typeof console!=="undefined")console.warn("[inventory] "+(sheet.name||"the sheet")+": "+add.length+" unreadable inventory entr"+(add.length===1?"y":"ies")+" set aside as evidence (inventoryJunk) — "+add.slice(0,3).map(function(d){return d.reason+" ("+JSON.stringify(d.original).slice(0,40)+")";}).join("; ")+(add.length>3?"; …":""));}
  if(sheet.sheetVer!==SHEET_VER){sheet.sheetVer=SHEET_VER;changed=true;}/* the sheet says which shape it holds (§5.4) */
  return {ok:true,reason:"",changed:changed,filed:add.length};
}
/* invApplyLines(inv, lines): the Sync modal's free text back onto the pack (§4.3) — the ONE free-text writer. An unchanged
   line keeps its exact source row (fields, flag and all); an edited line that still names a carried item (same key) keeps
   that row and takes the new name and count; a new line is a new row; two source rows that print alike are AMBIGUOUS and the
   whole edit refuses with both names. Never rebuilds existing rows from their text alone. Returns {ok, rows, reason}. */
function invApplyLines(inv,lines){
  var d=invDetach(inv||[]);if(!d.ok)return {ok:false,rows:null,reason:"the pack cannot be copied ("+d.reason+")"};
  var p=invRows(d.rows);if(!p.ok)return {ok:false,rows:null,reason:p.reason};
  if(p.diagnostics.length)return {ok:false,rows:null,reason:p.diagnostics.length+" unreadable entr"+(p.diagnostics.length===1?"y":"ies")+" in the pack ("+p.diagnostics.map(function(d){return d.reason;}).slice(0,3).join("; ")+") — reload to heal the sheet before editing its items"};/* #599 (c2), review 6: junk never becomes a row through the text box */
  var src=p.rows,claimed=[],out=[],i,j,hits,nr,k,kh,row;lines=lines||[];
  for(i=0;i<lines.length;i++){hits=[];
    for(j=0;j<src.length;j++)if(!claimed[j]&&invText(src[j])===lines[i])hits.push(j);
    if(hits.length>1)return {ok:false,rows:null,reason:"'"+lines[i]+"' matches "+hits.length+" rows that print alike ("+hits.map(function(h){return src[h].name+" ×"+src[h].qty;}).join(", ")+") — edit those on the sheet"};
    if(hits.length===1){claimed[hits[0]]=1;out.push(src[hits[0]]);continue;}
    nr=invRowOf(lines[i]);if(nr.refuse)return {ok:false,rows:null,reason:nr.refuse};if(!nr.ok)continue;/* a blank line (the caller trims; belt and braces) */
    k=itemKey(nr.row.name);kh=-1;for(j=0;j<src.length;j++)if(!claimed[j]&&itemKey(src[j].name)===k){kh=j;break;}
    if(kh>=0){claimed[kh]=1;row=src[kh];row.name=nr.row.name;if(row.instance&&row.instance.kind!=="stack"&&nr.row.qty!==1)return {ok:false,rows:null,reason:"An individual item cannot be multiplied by editing its count."};row.qty=nr.row.qty;if(row.instance&&row.instance.kind==="stack")row.instance.charges=row.qty;out.push(row);}/* an edited count or spelling keeps the row — its flag and its fields */
    else out.push(nr.row);
  }
  var fin=invRows(out);if(!fin.ok)return {ok:false,rows:null,reason:fin.reason};
  return {ok:true,rows:fin.rows,reason:""};
}
/* invEquippedNames(cs): the names the sheet has ON, in pack order — rows carry the flag; a legacy sheet (not yet healed) still
   carries a worn list, read after the rows and never twice. The prompt's Wearing line and the portrait prompt read this. */
function invEquippedNames(cs){
  var out=[],seen=keyedDict(),i,es=invEntries((cs&&cs.inventory)||[]);
  for(i=0;i<es.length;i++)if(es[i].equipped){out.push(es[i].name);seen[itemKey(es[i].name)]=1;}
  var w=(cs&&Array.isArray(cs.worn))?cs.worn:[];for(i=0;i<w.length;i++){if(typeof w[i]!=="string"||!w[i])continue;var k=itemKey(invStoredParse(w[i]).name);if(!seen[k]){seen[k]=1;out.push(w[i]);}}
  return out;
}
/* a writer PREPARES before it mutates (§2.4): a list not yet in the row form is converted in place through invRows, or the
   write refuses LOUDLY and the list stays exactly as it was. A bare list cannot FILE evidence, so junk (a null, a number, a
   nameless object) is kept IN the list verbatim after the rows — nothing is lost, every reader already skips it loudly
   (invEntries), and the sheet's own heal files it at the next door. A REPAIR (an invalid count, a non-boolean flag) cannot
   keep its original here, so that refuses: heal the sheet first (invHealSheet). */
function invPrepare(inv){
  if(!Array.isArray(inv))return {ok:false,reason:"not a list"};
  var i,e,rows=true,keep=[];for(i=0;i<inv.length;i++){e=inv[i];if(!e||typeof e!=="object"||typeof e.name!=="string"||!e.name.trim()||typeof e.qty!=="number"||e.qty!==Math.floor(e.qty)||e.qty<1||e.qty>INV_QTY_MAX||typeof e.equipped!=="boolean"){rows=false;break;}}
  if(rows)return {ok:true};
  var r=invRows(inv);
  if(!r.ok){if(typeof console!=="undefined")console.error("[inventory] write refused — the pack cannot be prepared: "+r.reason);return {ok:false,reason:r.reason};}
  for(i=0;i<r.diagnostics.length;i++){if(/repaired|read as false/.test(r.diagnostics[i].reason)){if(typeof console!=="undefined")console.error("[inventory] write refused — an entry needs repair ("+r.diagnostics[i].reason+") and a bare list cannot keep the evidence; heal the sheet first (invHealSheet)");return {ok:false,reason:"an entry needs repair on an unhealed list"};}}
  for(i=0;i<inv.length;i++)if(!invRowOf(inv[i]).ok)keep.push(inv[i]);/* junk stays, verbatim — classified by the SAME rule the conversion used (#599 (c2), review 7: invEntryRow read a nameless object as a row, so it was neither converted nor kept) */
  inv.length=0;for(i=0;i<r.rows.length;i++)inv.push(r.rows[i]);for(i=0;i<keep.length;i++)inv.push(keep[i]);
  return {ok:true};
}


/* ═══ THE LEGACY DELEGATES (#599 c) — the api.js names every caller and test knows, each a thin delegate over the row
   functions above: PREPARE the list (invPrepare — strings become rows in place, or the write refuses loudly and nothing
   moves), then the one implementation. A legacy string operand decodes its count at this boundary (invStoredParse) — a
   row's name is literal, so the literal key is tried first (§2.2). The readers (invStoredKey/invStoredCount/invStoredName, isWorn,
   inventoryCountOf, resolveInventoryName) never mutate and read both shapes through invEntries. ═══ */
// Inventory stacks via a trailing " xN" suffix: gaining a duplicate increments the count instead of
// pushing a second entry; losing decrements (and drops the suffix at 1). Genuine repeat pickups (5x
// poison arrow) collapse to one "Poison arrow x5" line.
// Stack-matching tolerates case, extra whitespace, and a trailing plural "s" (so "Travel ration",
// "travel rations", and "Saddle"/"Saddles" stack) — but NOT parenthetical qualifiers: "Sword (rusty)"
// and "Sword (enchanted)" are distinct and must stay separate. A trailing " xN" count is stripped first.
// #75(b) v1.385: DASH VARIANTS normalise too. The GM writes the same item with an em-dash one
// turn and a hyphen the next ("Iron ring — unmarked" / "Iron ring - unmarked"), and because the
// two strings differed here they were two separate stacks of the same three rings — on the t881
// save, exactly 2 such pairs across the party (Iron ring, Iron key; verified by enumerating every
// NEW collision the change causes, since a wrong merge silently destroys a real item — the
// superficially-similar "Dark tooth cap 'Third'/'Seventh'" pair correctly does NOT fold).
// Every dash character folds to "-" and the
// spacing around it collapses, so all of "A — B", "A - B", "A—B" agree. Spaced words are NOT
// folded into hyphenated ones ("well worn" stays distinct from "well-worn") — deliberately
// conservative, since a wrong merge silently destroys a real item.
// Non-strings coerce to "" (not just null/undefined): load-time migration deliberately preserves
// non-string inventory entries, and a primitive that throws on one kills whatever loop touched it —
// inventorySnapshot sits BEFORE applyMuts in the turn path, so that throw cost the entire turn.
function _invStr(s){return typeof s==="string"?s:"";}
/* #599 (b3) ONE KEY, ONE GRAMMAR: the three legacy readers are delegates — the STORED grammar decodes the count (invStoredParse:
   " xN", N ≥ 1, no leading zero; anything else is a literal name with one unit — "Modelx3" and "Model x01" are names, the
   loose `x\d+` strip that read them as counts is gone; the 2026-10-09 census over 77 owner saves / 11,490 entries found 0
   grammar splits) and itemKey is the pack rule on the decoded name. The compatibility table is the "#599 (b3)" test section. */
/* the STORED-grammar readers of a legacy string (cleanup 1: invStoredKey/invStoredName/invStoredCount under names that say what they read —
   a stored entry's key, decoded name and count; a row has these on itself). Same semantics as before, nothing converged. */
function invStoredKey(s){return itemKey(invStoredName(s));}
function invStoredCount(s){return invStoredParse(_invStr(s)).qty;}
function invStoredName(s){return invStoredParse(_invStr(s)).name;}
/* the legacy boundary's find over ROWS: the literal key first (a row named "Torch x2" is that item), then the decoded name
   (a legacy caller handing "Torch x2" means two torches), each through invFind (exact key, then a unique base) */
function _invLegacyFind(rows,name){var i=invFind(rows,name),d;if(i>=0)return i;d=invStoredParse(name).name;if(d!==String(name==null?"":name).trim()){var miss=invFind.last;i=invFind(rows,d);if(i<0&&miss&&miss.why==="ambiguous")invFind.last=miss;}return i;}
/* the same find over ENTRIES (both shapes, read-only): returns the index into `es`, or -1 with the miss on _invLastMiss */
function _invEntryFind(es,name){
  var lit=itemKey(name),dec=itemKey(invStoredParse(name).name),i,hits=[],b;_invLastMiss=null;
  for(i=0;i<es.length;i++)if(itemKey(es[i].name)===lit)return i;
  if(dec!==lit)for(i=0;i<es.length;i++)if(itemKey(es[i].name)===dec)return i;
  b=itemBaseKey(invStoredParse(name).name);if(b)for(i=0;i<es.length;i++)if(itemBaseKey(es[i].name)===b)hits.push(i);
  if(hits.length===1)return hits[0];
  _invLastMiss=hits.length>1?{why:"ambiguous",names:hits.map(function(h){return es[h].name;})}:{why:"absent"};return -1;
}
/* wornSet(cs, item, on, who) → {ok, item | reason}: the WORN tag and the summary extractor's attire belt. The sheet is healed
   first (rows, the flag on the row); nothing uncarried is worn — refused LOUDLY, as always (#388). */
function wornSet(cs,item,on,who,tag){tag=tag||"EQUIPPED";/* #599 (d2), review 7: the console names the spelling the GM used */if(!cs)return {ok:false,reason:"no sheet"};var h=invHealSheet(cs);if(!h.ok){if(typeof console!=="undefined")console.warn("[attire] "+tag+" refused — "+h.reason);return {ok:false,reason:h.reason};}
  var inv=cs.inventory,ii=_invLegacyFind(inv,item);
  if(typeof worldState!=="undefined"&&worldState&&worldState.itemRegistry){
    var owners=itemHolders(worldState).filter(function(h){return h.sheet===cs;});
    if(owners.length){
      try{
        var holder=owners[0].name,idx=itemRegistryIndex(worldState),ref=itemResolve(idx,holder,item);
        if(idx[ref].equipped===!!on)return {ok:false,reason:on?"already worn":"not worn",item:idx[ref].name};
        itemBatch(worldState,[{fields:["update",ref,holder,"equipped",on?"on":"off"]}],true);
        return {ok:true,item:idx[ref].name};
      }catch(err){if(!err.custody)throw err;console.warn("[attire] "+err.message);return {ok:false,reason:err.message};}
    }
  }
  if(ii<0){if(on&&typeof console!=="undefined")console.warn("[attire] "+tag+": '"+item+"' is not in "+(who||cs.name||"?")+"'s inventory — nothing is equipped that is not carried; emit [ITEM_GAINED:] first (#388)");return {ok:false,reason:on?"not carried":"not worn"};}
  var r=invEquip(inv,inv[ii].name,on);if(r.ok)return {ok:true,item:r.row.name};return {ok:false,reason:on?"already worn":"not worn",item:inv[ii].name};}
/* wornPrune and wornRename RETIRED (the #599 cleanup commit, v1.1209): on rows the invariant "nothing equipped that is not
   carried" holds by construction — a removed row takes its flag with it, a rename keeps the row and its flag (invRename; #606
   closes by construction). The writers that called wornPrune heal through invHealSheet instead (the writer prepares, §2.4); the
   two rename handlers call nothing. */
/* isWorn(cs, item): READ-ONLY, both shapes — the row's flag; on an unhealed sheet the legacy worn list */
function isWorn(cs,item){if(!cs)return false;if(Array.isArray(cs.worn)){var wt=invStoredKey(item),wl=cs.worn,wi;for(wi=0;wi<wl.length;wi++)if(invStoredKey(wl[wi])===wt)return true;return false;}/* the legacy worn LIST, by the stored key (cleanup 1: _wornIdx folded in) */var es=invEntries(cs.inventory||[]),i=_invEntryFind(es,item);return i>=0&&es[i].equipped===true;}
// P14: a quantity baked into an item TAG ("Rope x3") means N of the base item, not one item
// literally named "Rope x3" — without this, gaining "Rope x3" onto an existing "Rope" stack
// stepped the count to x2 instead of x4, and losing "Rope x2" removed only one. The x must be
// a separate token (whitespace before, single digit 2-9 after) so names that merely end in x
// ("Potion of Hex") are never mangled.
/* #481 D3 (audit 2026-09-29, Fable-approved): ONE quantity grammar — " xN" for any N from 1 (the stack reader always
   accepted any xN; the tag parser read only x2..x9, so "+Arrows x12" onto 13 gave 14 and "-Arrow x10" removed one). "x1" is
   one unit, never part of a name; x0 and leading zeros stay part of the name (unchanged). A runaway count is CLAMPED at
   QTY_MAX with clamped:true, and every caller names the bound in its receipt. */
var QTY_MAX=999;
function _qtyParse(name){var m=(name||"").trim().match(/^(.*\S)\s+x([1-9]\d*)$/i);if(!m)return {base:(name||"").trim(),n:1};var n=parseInt(m[2],10);return n>QTY_MAX?{base:m[1],n:QTY_MAX,clamped:true}:{base:m[1],n:n};}
/* addInventoryItem(inv, name): ONE unit by a count-free name (every tag handler and ledger line passes the decoded base);
   a legacy caller handing "Rope x3" adds three, as the raw push used to read back. Returns true when the unit landed. */
function addInventoryItem(inv,name,frag){addInventoryItem.lastRefusal=null;addInventoryItem.lastFields=false;var p=invPrepare(inv);if(!p.ok){addInventoryItem.lastRefusal="the pack cannot be prepared: "+p.reason;return false;}var d=invStoredParse(name),r=invAdd(inv,d.name,d.qty,frag?invExtras(frag):null,frag&&frag.instance);/* #599 (c2): a fragment's fields ride the unit (I5); .lastRefusal says why a unit did not land, .lastFields that the destination's fields differ */
  if(!r.ok){addInventoryItem.lastRefusal=r.reason;addInventoryItem.lastFields=!!r.fields;if(typeof console!=="undefined")console.warn("[inventory] gain refused — '"+name+"': "+r.reason);}return r.ok;}
/* inventoryCountOf(inv, name): units held under the name's key — read-only, both shapes (the reward measurement) */
function inventoryCountOf(inv,name){
  var es=invEntries(inv||[]),lit=itemKey(name),dec=itemKey(invStoredParse(name).name),n=0,i;
  for(i=0;i<es.length;i++)if(itemKey(es[i].name)===lit)n+=es[i].qty;
  if(!n&&dec!==lit)for(i=0;i<es.length;i++)if(itemKey(es[i].name)===dec)n+=es[i].qty;
  return n;
}
// #176: relabel a carried item IN PLACE — the engine path a fiction-side rename never had.
// Stack count and list position survive; unknown item and name-collision both refuse LOUDLY
// (muts + console). A collision is refused because two entries silently becoming one is
// [ITEM_LOST:]'s job — a relabel must never destroy a stack.
function renameInventoryItem(inv,oldName,newName,R,who){
  /* #599 (b3): the ONE resolver — exact key, then a UNIQUE provenance-free base; two candidates for one base refuse LOUDLY
     (the first-match fallback used to relabel whichever came first — "Rope" with "Rope (spare)" and "Rope (coil)" carried).
     (c): over rows through invRename — the count, the position, the flag and every unknown field stay on the row. */
  var label=who?who+": ":"",p=invPrepare(inv);if(!p.ok){if(R&&R.muts)R.muts.push("⚠ "+label+"RENAME refused: "+p.reason);return false;}
  var hit=_invLegacyFind(inv,oldName),miss=invFind.last;
  if(hit<0){
    var m1=(miss&&miss.why==="ambiguous")
      ?"RENAME refused: '"+oldName+"' matches "+miss.names.length+" items on the "+(who||"player")+" sheet ("+miss.names.join(", ")+") — name the one you mean"
      :"RENAME refused: no '"+oldName+"' on the "+(who||"player")+" sheet";
    if(typeof console!=="undefined")console.warn("[items] "+m1);if(R&&R.muts)R.muts.push("⚠ "+label+m1);return false;
  }
  var r=invRename(inv,inv[hit].name,newName);
  if(!r.ok){
    var m2=/already on the sheet/.test(r.reason)?"RENAME refused: '"+newName+"' already on the sheet — if the two are one item, emit [ITEM_LOST:"+oldName+"] instead":"RENAME refused: "+r.reason;
    if(typeof console!=="undefined")console.warn("[items] "+m2);if(R&&R.muts)R.muts.push("⚠ "+label+m2);return false;
  }
  if(R&&R.muts)R.muts.push(label+oldName+" → "+newName);
  return true;
}
/* #481 A2 (a) (audit 2026-09-29, Fable-approved): ONE inventory name resolver. Exact (invStoredKey) first; then a UNIQUE base
   name (itemBaseName strips the provenance clause, the rename rule), because the tag doc teaches "Signet ring (from Sheriff
   Hemlock)" and the GM later writes "Signet ring". Two candidates for one base name are AMBIGUOUS: nothing is removed and
   the reason rides _invLastMiss for the loud line. Returns the index, or -1. */
var _invLastMiss=null;
/* resolveInventoryName(inv, name): READ-ONLY, both shapes — the STORED index of the entry the name means, or -1 with the
   miss on _invLastMiss (invHolds and the loud "ambiguous" lines read it) */
function resolveInventoryName(inv,name){var es=invEntries(inv||[]),i=_invEntryFind(es,name);return i<0?-1:es[i].i;}
/* removeInventoryItem(inv, name): ONE unit; .last carries the exact sheet name removed (#481 A2: a refused partner puts it
   back by that name) and _invLastMiss the reason for a miss */
function removeInventoryItem(inv,name){removeInventoryItem.last=null;removeInventoryItem.lastRow=null;_invLastMiss=null;var p=invPrepare(inv);if(!p.ok)return false;
  var i=_invLegacyFind(inv,name);if(i<0){_invLastMiss=invFind.last;return false;}
  var r=invRemove(inv,inv[i].name,1);if(!r.ok)return false;removeInventoryItem.last=r.name;removeInventoryItem.lastRow=r.removed;/* #599 (c2): the unit's FRAGMENT (its unknown fields), for a transfer to carry (I5) */return true;
}
/* #481 A2 (b): the halves of one move share a PAIR KEY (base name, provenance-free), and each handler notes what it moved or
   missed on R, so the partner handler can withhold itself or put the unit back. The shapes: stow (ITEM_LOST +
   LOCATION_ITEM placed), give (ITEM_LOST + COMPANION_ITEM_GAINED), take (COMPANION_ITEM_LOST + ITEM_GAINED), and sale
   (GOLD + ITEM_LOST). */
function itemPairKey(name){return itemBaseKey(_qtyParse(String(name==null?"":name)).base);}/* #599 (b3): the tag grammar decodes the count, itemBaseKey projects the clause */
/* #481 D2 (audit 2026-09-29, Fable-approved): the STASH identity — the quantity grammar plus the pack's own name normaliser
   (plural s, dash spacing, case), so the chest and the pack agree on what an item is. Unlike the pair key it keeps the
   provenance: "Rope (spare)" and "Rope" are two different chest rows. Every stash consumer keys through it. */
function stashKey(name){return itemKey(_qtyParse(String(name==null?"":name)).base);}/* #599 (b3): the tag grammar, then the pack rule — provenance kept */
/* #518: a pair note is keyed by the item AND the tag's block (tagBlockIndex, helpers.js) — a note from another block is no partner */
function _itemPairK(name,blk){return itemPairKey(name)+(blk==null?"":"\u0000"+blk);}
function itemPairNote(R,field,name,val,blk){if(!R[field])R[field]=keyedDict();var k=_itemPairK(name,blk);(R[field][k]=R[field][k]||[]).push(val);}
function itemPairList(R,field,name,blk){var m=R&&R[field],k=_itemPairK(name,blk);return (m&&m[k])?m[k]:null;}/* the notes still standing; null = none was ever made (no such half in the block) */
function itemPairCount(R,field,name,blk){var l=itemPairList(R,field,name,blk);return l?l.length:null;}
function itemPairMiss(R,field,name,why,blk){if(!R[field])R[field]=keyedDict();R[field][_itemPairK(name,blk)]=why;}
function itemPairMissWhy(R,field,name,blk){var m=R&&R[field];return (m&&m[_itemPairK(name,blk)])||null;}

/* ═══ THE READ/WRITE BOUNDARY (#599 b4) — every reader and writer outside this file sees an inventory through these, never
   by indexing an entry, testing its type, parsing its count or joining the list itself (the INVENTORY BOUNDARY CONTRACT in
   run-tests.js derives the census). Release (c) changes what these return; nothing outside this file moves. ═══ */
/* invEntries(inv) → [{name, qty, text, i}]: a string decodes through the stored grammar, a row is itself. A non-string,
   non-row entry is JUNK — skipped, counted on invEntries.lastJunk and said on the console (the three readers that used to
   skip it in silence now share this one loud skip). */
/* ONE entry → {name, qty, text, equipped} or null (junk): the reader every projection below shares */
function invEntryRow(e){
  if(typeof e==="string"){if(!e.trim())return null;var p=invStoredParse(e);return {name:p.name,qty:p.qty,text:e,equipped:false};}
  if(e&&typeof e==="object"&&typeof e.name==="string")return {name:e.name,qty:invUnits(e.qty),text:invText(e),equipped:e.equipped===true};
  return null;
}
function invEntries(inv){var out=[],i,junk=0,first=-1;for(i=0;i<(inv||[]).length;i++){var r=invEntryRow(inv[i]);
  if(r){r.i=i;out.push(r);}
  else{junk++;if(first<0)first=i;}}
  invEntries.lastJunk=junk;
  /* said ONCE per distinct junk shape per page (count, first position, list length) — the readers run several times a turn
     (the snapshot, the ghost sweep, the recurring-name check, a panel paint), and §5.2 ⑥ forbids a repeated warning */
  if(junk&&typeof console!=="undefined"){var sig=junk+"|"+first+"|"+(inv||[]).length;if(!invEntries._said[sig]){invEntries._said[sig]=1;console.warn("[inventory] "+junk+" empty or unreadable inventory entr"+(junk===1?"y":"ies")+" skipped (not a string, not a row) — first at position "+first);}}
  return out;}
invEntries.lastJunk=0;invEntries._said=keyedDict();
/* invEntryText(inv, at): the text of ONE entry by position — the sheet's × mark rides it (#429) */
function invEntryText(inv,at){var e=(inv||[])[at];return e==null?"":(typeof e==="string"?e:invText(e));}
/* invEntryName(inv, at): the NAME of one entry by position (count-free; a row's name is literal) — the delete marks key on it */
function invEntryName(inv,at){var r=invEntryRow((inv||[])[at]);return r?r.name:"";}
/* invTally(inv) → {key: {label, n}}: units per item KEY (never per whole string — two spellings of one item are one tally);
   the label is the first spelling met. The snapshot/toast and the Sync diff read this. */
function invTally(inv){var m=keyedDict(),es=invEntries(inv),i;for(i=0;i<es.length;i++){var k=itemKey(es[i].name);if(!m[k])m[k]={label:es[i].name,n:0};m[k].n+=es[i].qty;}return m;}
/* invFromLines(text): the ONE free-text parser (the Sync modal's textarea) — one item per line, trimmed, empties dropped,
   each line kept as typed (a legacy string; " xN" is read by the stored grammar wherever it is read) */
function invFromLines(text){return String(text==null?"":text).split("\n").map(function(x){return x.trim();}).filter(function(x){return x.length>0;});}
/* invHolds(inv, name): does the pack hold the item — by the ONE resolver (exact key, then a unique provenance-free base),
   never a whole-string indexOf: "Rope x2" holds "Rope", "rope" holds "Rope"; two bases for one name is not a hold */
function invHolds(inv,name){return resolveInventoryName(inv,name)>=0;}
function itemPairTake(R,field,name,blk){var l=itemPairList(R,field,name,blk);return (l&&l.length)?l.pop():null;}
/* itemPairMissed: the partner of a loss (a gift, a stow) has NO unit to pair — the block's loss of the item missed AND no unit
   its successful losses took is still standing. #518 (Astra's acceptance 2026-10-10): the miss alone used to refuse every
   partner in the block, so [ITEM_LOST:Torch][COMPANION_ITEM_GAINED:Bram|Torch]×2 with one torch held destroyed the torch —
   the second loss's miss refused the first gift too. The partners consume the units they pair (itemPairTake), so a miss
   refuses only the partners the block has no successful loss unit left for. */
function itemPairMissed(R,name,blk){return !!itemPairMissWhy(R,"ilMiss",name,blk)&&!(itemPairCount(R,"ilHits",name,blk)>0);}
// ── #50(d): model-inventory sanitation + duplicate healing (v1.291) ────────────
// Byte-identical duplicate inventory entries can only be MINTED where a model-emitted array is
// copied verbatim — sheet generation (normalizeCompanionSheet) and regeneration (generateNpcSheet).
// Every play-time write stacks via addInventoryItem, which provably cannot produce two identical
// siblings (the Frizwick t455 three-adjacent-pairs anomaly). Two teeth:
//   sanitizeModelInventory — guards the FAUCETS: strings only, duplicates stack on arrival
//   (quantity-aware: two "Rope x3" fold to x6), cap counts unique entries.
//   foldDuplicateInventory — heals the STOCK: migrateWorldState folds exact-duplicate entries
//   already sitting in saves into proper " xN" stacks.
/* (c): the faucet hands the model's strings to invRows — duplicates stack by key on arrival, the stored grammar reads the count
   ("Rope x3" + "rope x3" is one row of six), the first `cap` rows are kept. Non-strings are not evidence here: the model's
   array is not a sheet. A count over the bound is CLAMPED to INV_QTY_MAX and said — the pack arrives (#599 (c2), review 9:
   the (c) faucet emptied a whole generated pack over one such entry; the old faucet had kept it) — never a raw push. */
function sanitizeModelInventory(list,cap){
  var rows=[],i,max=cap||1e9,p,q,a,j,clamped=[];
  if(!list||!list.length)return [];
  for(i=0;i<list.length;i++){if(typeof list[i]!=="string"||!list[i])continue;p=invStoredParse(list[i]);if(!p.name)continue;q=p.qty;
    if(q>INV_QTY_MAX){clamped.push(p.name+" x"+q);q=INV_QTY_MAX;}
    a=invAdd(rows,p.name,q);if(!a.ok){j=invFind(rows,p.name);if(j>=0){clamped.push(rows[j].name+" x"+(rows[j].qty+q));rows[j].qty=INV_QTY_MAX;}}}/* a fold over the bound clamps the stack */
  if(clamped.length&&typeof console!=="undefined")console.warn("[inventory] a model inventory held "+clamped.length+" count"+(clamped.length>1?"s":"")+" over "+INV_QTY_MAX+" — clamped: "+clamped.join(", "));
  return rows.slice(0,max);
}
/* foldDuplicateInventory RETIRED (cleanup 1): the stock heal is invRows (first name and position win, units summed, equipped OR;
   different unknown fields refuse), run by invHealSheet at every door. */

/* ═══ THE SHEET'S READERS (#599 b4) — moved VERBATIM from helpers.js (one home): the category grouping the sheet renders and the
   #429 drop marks it commits. They index the stored list and compare whole entries, which only this module may do. ═══ */
// ── #157: THE shared inventory view model (Sol §5) — one pure grouping fn, two renderers ───
// Returns non-empty category groups in registry order (+ Unclassified last), each row carrying
// its ORIGINAL array index so a visually regrouped Drop still removes the right stored row.
// Every input row appears exactly once; the stored array is never reordered or rewritten. #608: each group's rows come
// back in DISPLAY order (invDisplayOrder below) — the stored list, the prompt and the drop marks never see that order.
/* #608 (owner asks 2026-10-09): THE DISPLAY ORDER inside a category — the equipped rows first, in pack order; then the rest
   case- and count-blind on the decoded name (itemKey order), ties by the stored index. DISPLAY only: the stored list, the
   prompt's Inventory and Equipped: lines stay pack order (gate 8), and every row keeps its sourceIndex so a drop mark still
   names the stored row. A total order (the index breaks every tie), so nothing relies on sort stability. Pure. */
function invDisplayOrder(rows){
  return (rows||[]).slice().sort(function(a,b){
    if(!!a.equipped!==!!b.equipped)return a.equipped?-1:1;
    if(!a.equipped){var ka=itemKey(a.name),kb=itemKey(b.name);if(ka<kb)return -1;if(ka>kb)return 1;}
    return (a.sourceIndex|0)-(b.sourceIndex|0);
  });
}
function groupInventory(inv,sheet){/* #599 (d2), review 5: the SHEET (optional) lets a legacy string entry read its worn list, so the ◆ mark and the equipped-first order agree on an unhealed preview */
  inv=inv||[];
  var buckets=keyedDict(),order=[],i,j;
  for(i=0;i<INVENTORY_CATEGORY_REGISTRY.length;i++){buckets[INVENTORY_CATEGORY_REGISTRY[i].id]={id:INVENTORY_CATEGORY_REGISTRY[i].id,label:INVENTORY_CATEGORY_REGISTRY[i].label,rows:[]};order.push(INVENTORY_CATEGORY_REGISTRY[i].id);}
  var un={id:"unclassified",label:"Unclassified",rows:[]};
  for(i=0;i<inv.length;i++){
    var raw=inv[i],text=invEntryText(inv,i),er=invEntryRow(raw),e=itemLookup(text),cats=e?itemInvCategories(e):null;
    if(!e&&typeof itemKindSection==="function"){var _ik=itemKindSection(itemBaseName(text));if(_ik)cats=[_ik];}/* #776: an item with NO canon files under the section the story answered for its name (item-kinds.js); canon decides first, and an entry with broken metadata stays visibly Unclassified */
    var row={raw:raw,text:text,name:er?er.name:"",qty:er?er.qty:1,equipped:!!(er&&(er.equipped||(typeof raw==="string"&&!!sheet&&typeof isWorn==="function"&&isWorn(sheet,er.name)))),sourceIndex:i,key:itemBaseName(text),entry:e,categories:cats||[]};/* #599 (b5): `text` is what a renderer shows and passes on — `raw` is the stored entry, whatever its shape (review (b) 2); (c): name, qty and equipped for the row's badge and mark */
    if(!cats){un.rows.push(row);continue;}
    var placed=false;
    for(j=0;j<order.length;j++){if(cats.indexOf(order[j])>=0){buckets[order[j]].rows.push(row);placed=true;break;}}
    if(!placed)un.rows.push(row);
  }
  var out=[];
  for(i=0;i<order.length;i++)buckets[order[i]].rows=invDisplayOrder(buckets[order[i]].rows);un.rows=invDisplayOrder(un.rows);/* #608: display order inside every group, Unclassified included */
  for(i=0;i<order.length;i++){if(buckets[order[i]].rows.length)out.push(buckets[order[i]]);}
  if(un.rows.length)out.push(un);
  return out;
}
// ── #429 BATCH DROP (owner 2026-09-21): the sheet's × MARKS a row, one "Delete N items" button commits ──
// (The copy says DELETE: nothing is placed in the world, the item ceases to exist. The identifiers keep "drop".)
// Marks are session state: {"<idx>|<name>":true} per owner. The pair pins a mark to the row it was set
// on; invDropPlan re-resolves every mark against the LIVE inventory (index first, then by name, never
// the same row twice) so a GM turn that spliced the array between the mark and the button never drops
// the row that slid into a marked index. Pure and DOM-free — the sheet is a thin shell over these.
function invDropMarkKey(idx,name){return String(idx|0)+"|"+String(name);}
function invDropToggle(marks,idx,name,inv){
  marks=marks||{};var k=invDropMarkKey(idx,name),out={},m;
  for(m in marks){if(Object.prototype.hasOwnProperty.call(marks,m)&&marks[m]&&m!==k)out[m]=marks[m];}
  if(!marks[k])out[k]=inv&&inv[idx]&&inv[idx].instance?inv[idx].instance.uuid:true;
  return out;
}
function invDropCount(marks){var n=0,m;if(!marks)return 0;for(m in marks){if(Object.prototype.hasOwnProperty.call(marks,m)&&marks[m])n++;}return n;}
/* #481 F8: the row a × means. The × carries its row's index AND name, but a GM turn between the render and the click can
   splice the pack, so the index alone may now name the neighbour ("Deleted 1 item: Waterskin" for the Torch ×). The name
   wins when the two disagree — the row carrying it nearest the old index; no name (a render from before) keeps the index;
   -1 = the item is gone. Pure. */
/* (c): a mark names its row by the row's NAME, matched by the one item key (§4.3) — never the whole entry, which a row is not */
function _invMarkIs(inv,i,name){return itemKey(invEntryName(inv,i))===itemKey(name);}
function invMarkResolve(inv,idx,name){
  inv=inv||[];idx=idx|0;
  if(name==null||name==="")return idx>=0&&idx<inv.length?idx:-1;
  if(idx>=0&&idx<inv.length&&_invMarkIs(inv,idx,name))return idx;
  var best=-1,i;for(i=0;i<inv.length;i++){if(_invMarkIs(inv,i,name)&&(best<0||Math.abs(i-idx)<Math.abs(best-idx)))best=i;}
  return best;
}
function invDropPlan(inv,marks){
  inv=inv||[];marks=marks||{};var live=[],stale=[],seen=keyedDict(),k,i;
  for(k in marks){
    if(!Object.prototype.hasOwnProperty.call(marks,k)||!marks[k])continue;
    var bar=k.indexOf("|"),idx=parseInt(k.slice(0,bar),10),name=k.slice(bar+1),at=-1;
    if(typeof marks[k]==="string"){
      for(i=0;i<inv.length;i++)if(inv[i]&&inv[i].instance&&inv[i].instance.uuid===marks[k]&&!seen[i]){at=i;name=inv[i].name;break;}
    }else if(idx>=0&&idx<inv.length&&_invMarkIs(inv,idx,name)&&!seen[idx])at=idx;
    else{for(i=0;i<inv.length;i++){if(_invMarkIs(inv,i,name)&&!seen[i]){at=i;break;}}}
    if(at<0){stale.push(name);continue;}
    seen[at]=true;live.push({idx:at,name:name});
  }
  live.sort(function(a,b){return a.idx-b.idx;});
  return {drop:live,stale:stale,count:live.length,ok:live.length>0};
}
function invDropApply(inv,plan,ws,owner){
  var names=[],i;
  if(ws&&ws.itemRegistry){
    var ops=plan.drop.map(function(d){
      var row=inv[d.idx];
      if(!row||!row.instance||row.name!==d.name)itemIssue("selection changed");
      names.push(row.name);
      return {fields:["destroy",row.instance.ref,owner||"hero"],uuid:row.instance.uuid};
    });
    itemBatch(ws,ops,true);return names;
  }
  for(i=plan.drop.length-1;i>=0;i--)inv.splice(plan.drop[i].idx,1);/* highest first: the lower indices stay true */
  for(i=0;i<plan.drop.length;i++)names.push(plan.drop[i].name);
  return names;
}
function invDropButtonText(n){return "Delete "+n+" item"+(n===1?"":"s");}
function invDropNamesText(names){
  names=names||[];if(names.length<=4)return names.join(", ");
  return names.slice(0,4).join(", ")+" and "+(names.length-4)+" more";
}

/* #864. The parser knows how many units moved. A generated gain must first
   have a source. Only the loss in its own block can cover a paired transfer.
   Review the whole proposal before any receipt, payment or pending definition. */
function custodyPaired(text,spans,m){
  var span=spans[tagBlockIndex(spans,m.index)];
  if(!span)return false;
  var block=text.slice(span[0],span[1]),loss=m[1]?/\[ITEM_LOST:([^\]]+)\]/g:/\[COMPANION_ITEM_LOST:([^|\]]+)\|([^\]]+)\]/g,l;
  while((l=loss.exec(block))){
    if(itemPairKey(l[l.length-1])!==itemPairKey(m[3]))continue;
    if(m[1])return true;
    var owner=findCompanionChar(l[1]);if(owner&&owner.inventory)return true;
  }
  return false;
}
/* A pronoun alone cannot connect a differently named grant to an object.
   Require a single document, a definite request and physical possession. */
function custodyPapers(key,action,line){
  var paper=/\b(?:letter|scroll|report|missive|dispatch|document|sheet|parchment|vellum|deed|writ|note)\b/;
  return paper.test(key)&&paper.test(action)&&paper.test(line)&&/\bi take it\b/.test(action)&&
    /\byou (?:roll|fold|tuck|stow|slip)\b.{0,110}\b(?:under|beneath|inside|into|in) your (?:[\w-]+ ){0,2}(?:mail|ring-mail|leathers|pack|pocket|bag|belt|satchel)\b/.test(line)&&
    !/\b(?:not|never|cannot|instead|without|try|fail|could|would|might)\b/.test(line);
}
function custodyEvidence(gain,action,prose,single,rawText){
  var owner=String(gain[2]||"").trim().toLowerCase(),key=itemPairKey(gain[3]).replace(/-/g," "),noun=key.split(/\s+(?:of|from|with|for)\s+/)[0].split(/\s+/).pop(),i;
  function mentions(s){
    var words=" "+s.replace(/[^a-z0-9\u00c0-\uffff]+/g," ")+" ";
    return words.indexOf(" "+noun+" ")!==-1||words.indexOf(" "+noun+"s ")!==-1||words.indexOf(" "+noun+"es ")!==-1;
  }
  var a=action.toLowerCase(),p=prose.toLowerCase(),about=mentions(a);
  var noMove=/\b(?:without (?:moving|taking|touching|picking)|untouched|leave .{0,55}(?:alone|behind|in place|with)|(?:do not|don't|never|refuse to) (?:take|touch|pick|move|accept))\b/;
  if((about||single)&&noMove.test(a))return false;
  var lines=p.split(/[.!?;\n]/),took=false,subject=owner||"you";
  var acquire=/\b(?:take|pick up|collect|recover|borrow|pocket|receive|buy|accept|claim|retrieve|gather|grab|secure|stow|tuck|pack|loot|seize|scoop|snatch|purchase|pluck|slip|pull|lift|salvage|extract|acquire|steal|obtain|catch|craft|equip|pry|strip|sling|wear|carry|wrench|picks up)(?:s|ed|d)?\b/;
  for(i=0;i<lines.length;i++){
    var line=lines[i],match=mentions(line);
    if(!match&&!single)continue;
    if(/\b(?:refuses? to (?:sell|give|lend|hand)|will not sell|snatches? it back|out of reach)\b/.test(line))return false;
    if(/\b(?:cannot|can't|unable to|fail to|do not|don't|refuse to|won't let you) (?:take|pick|collect|move|accept|buy|grab|remove|lift|pocket)\b/.test(line)||noMove.test(line))return false;
    if(match&&/\b(?:stays?|remains?) (?:with|in (?:his|her|their)|on the|untouched)|\b(?:keeps?|retains?) (?:hold of |possession of )?(?:the |his |her |their )/.test(line))return false;
    /* An offered ring's instructions ("while you wear it") are not a receipt. */
    if(/\b(?:if|while|when|once|should|until|before|will|would|could|can|do|did)\s+you\b/.test(line))continue;
    var at=(" "+line+" ").indexOf(" "+subject+" "),verb=at<0?"":line.slice(at+subject.length).trim().replace(/^(?:\w+ly\s+)+/,"");
    var move=acquire.exec(verb);
    if(move&&move.index===0&&(match||single&&/^(?:\w+ (?:it|them)\b|tuck|pocket|stow|receive|accept|collect|retrieve|loot|purchase|salvage|equip|sling|pry|snatch|pull|pluck|strip)\b/.test(verb)))took=true;
    if(owner){
      if(match&&at>=0&&/\b(?:hands?|gives?|lends?|passes?|awards?)\b/.test(line))took=true;
    }else{
      if(match&&/(?:\bbefore|\bthen|,)\s+handing you\b/.test(line)&&!/\b(?:instead|without|against|avoid|not|refuses?|considers?|could|would|might)\b/.test(line))took=true;
      if(single&&custodyPapers(key,a,line))took=true;
      if((match||single&&/\b(?:it|them)\b/.test(line))&&/\b(?:hands?|brings?|gives?|lends?|passes?|grants?|awards?|tosses|slides?|sells?|pays?|throws?|entrusts?) (?:\w+ ){0,6}you\b/.test(line))took=true;
      if(/\b(?:into|onto|around|over|to) your (?:\w+ ){0,2}(?:palm|hand|fingers|wrist|pocket|pack|bag|satchel|neck|finger|grasp|belt)\b/.test(line))took=true;
    }
  }
  if(took)return true;
  /* #868: an explicit player take paired with prose confirmation ("Take the scrap", "Your hand closes on the haft") passes even when opened with "I ask", provided the gained item matches the object or category named. */
  var _catPaper=/\b(?:letter|scroll|report|missive|dispatch|document|sheet|parchment|vellum|deed|writ|note|scrap|packet)\b/,_catWeapon=/\b(?:weapon|blade|sword|dagger|axe|mace|club|cudgel|spear|bow|staff|halberd|hammer|knife)\b/;
  var _kindMatch=about||(_catPaper.test(key)&&_catPaper.test(a))||(_catWeapon.test(key)&&_catWeapon.test(a));
  if(!owner&&single&&_kindMatch&&/\b(?:and i take|i take it|pick up|grab|seize|pocket|carry the)\b/.test(a)&&/\b(?:take (?:it|the|this|that)|carry (?:it|the|this|that)|hand closes|hands close|grasp|heft|into your|in your|tuck|strap|sling|belt|pack|palm|yours)\b/.test(p))return true;
  var request=/\?|^(?:i )?(?:ask|consider|inspect|discuss|look|check|watch|examine|decide whether)\b/.test(a);
  if(request)return null;
  if(!owner&&rawText&&/\[GOLD:\s*-\d/.test(rawText)&&/\b(?:buy|buying|bought|purchase|purchasing|order|pay for)\b/.test(a))return true;
  if(!owner&&/\b(?:take .+ up on|accept) (?:the |their |his |her )?offer\b/.test(a)&&/\b(?:hands?|turns?|passes?) over\b[^.!?]*\b(?:supplies|goods|bundle|gear|equipment)\b/.test(p))return true;
  if((about||single&&/\b(?:it|them)\b/.test(a))&&acquire.test(a)&&(!owner||a.indexOf(owner)!==-1||/\b(?:party|companions)\b/.test(a)))return true;
  /* A requested haul or shopping list may span several names. An inspection
     alone is different, even when the label is the object under inspection. */
  if(owner)return null;
  return /^(?:i |we )?(?:loot|plunder|scavenge|rummage|purchase|buy|gather supplies|search .{0,55}(?:corpse|body|dead|supplies|loot|coin|keys|anything useful))\b/.test(a)||null;
}
function custodyAssessment(text,action,kind){
  var re=/\[(?:(COMPANION_)ITEM_GAINED:([^|\]]+)\||ITEM_GAINED:)([^\]]+)\]/g,spans=tagBlockSpans(text),pending=[],m;
  while((m=re.exec(text)))if(kind==="define"||!custodyPaired(text,spans,m))pending.push(m);
  var prose=cleanTxt(text),ask=[],blocked=false;
  for(var i=0;i<pending.length;i++){
    var evidence=kind==="define"?false:custodyEvidence(pending[i],action,prose,pending.length===1,text);
    if(evidence===false){blocked=true;break;}
    if(evidence===null)ask.push((pending[i][2]||"You")+" — "+pending[i][3]);
  }
  if(!blocked&&kind==="story"&&worldState.itemRegistry)itemLegacyQuestions(text,pending,ask);
  return {ask:ask,blocked:blocked,changes:text.match(/\[(?:GOLD|(?:COMPANION_)?ITEM_LOST):[^\]]+\]/g)||[]};
}
function custodyRefuse(declined){
  var err=new Error("The exchange was left unapplied. Retry or say what to take and what to leave.");
  err.custody=true;err.storyReview=true;if(declined)err.declined=true;/* #900: the player's own no is never asked of the GM again */console.warn("[inventory] "+err.message);throw err;
}
/* #900 (owner 2026-12-23): A REPLY WHOSE ITEM CHANGE THE CHECKS REFUSE IS NEGATED WHOLE. Nothing of it is filed and nothing of
   it is read to guess what may stay (three builds that tried failed their reviews: the handlers each read a reply their own
   way). The game asks the GM again ONCE for the same action, the roll included, with the reason in an engine note; a second
   refusal leaves the turn un-played and the player reads one line. The checks themselves are unchanged. */
var CUSTODY_REASK_REASON_MAX=200;
/* THE test of when the game asks again: a refused item change (never the player's own no), before any tag landed, once. */
function custodyReaskDue(e,o){o=o||{};return !!(e&&e.custody&&!e.declined&&!o.committed&&!o.isTT&&!o.asked);}
/* The reason as plain words: no bracket (a reason quotes the reply's own names, and a tag must not ride the note), one line, cut. */
function custodyReasonWords(message){
  return String(message==null?"":message).replace(/^Item change refused:\s*/,"").replace(/[\[\]]/g,"").replace(/\s+/g," ").trim().slice(0,CUSTODY_REASK_REASON_MAX);
}
function custodyReaskNote(message){
  return "[ENGINE NOTE \u2014 ITEM CHANGE NOT FILED (not a player action): your previous draft of this reply was discarded and nothing of it happened; the player never saw it. The game could not file an item change it stated: "+custodyReasonWords(message)+". Write the reply again for the same action. Change an item only when the ITEMS register shows it with the holder you name, and name it by its reference. When the character does not hold the item the action needs, narrate that they do not have it and change no item. Do not mention this note.]";
}
/* What the player reads when the second reply is refused too. It is always true: the engine cannot tell an item that is not
   held from one the GM misnamed, so no reason is put to the player (review 2026-12-24). The engine's own words (a reference,
   a tag, the error's label) never show: the reason is on the console. A row keeps a message that is already the player's. */
var CUSTODY_REFUSAL_LINES=[
  {re:/^The exchange was left unapplied\./,line:function(m,msg){return msg;}}
];
function custodyRefusalLine(message,rolled){
  var msg=String(message==null?"":message),i,m,out="";
  for(i=0;i<CUSTODY_REFUSAL_LINES.length&&!out;i++){m=CUSTODY_REFUSAL_LINES[i].re.exec(msg);if(m)out=CUSTODY_REFUSAL_LINES[i].line(m,msg)||"";}
  if(!out)out="The story could not settle who holds what. Nothing was changed. Try something else, or ask again.";
  return out+(rolled?" Your roll is kept.":"");
}
function reviewCustody(raw,playerTxt,kind,decide,receipt){
  if(/\[ITEM_OP\b/.test(raw)&&kind!=="story")custodyRefuse();
  raw=itemCanonicalText(worldState,String(raw||""));
  if(worldState&&worldState.itemRegistry)itemReviewProposal(worldState,String(raw||""),String(playerTxt||""),false);
  if(worldState&&worldState.itemRegistry&&kind==="story")itemOpsFromText(worldState,raw,false);
  var text=String(raw||""),action=String(playerTxt||"");
  if(!/\[(?:COMPANION_)?ITEM_GAINED:/.test(text))return;
  if(receipt&&receipt.ws===worldState&&receipt.turn===worldState.turn&&receipt.text===text&&receipt.action===action&&kind==="story")return;
  var check=custodyAssessment(text,action,kind);
  if(check.blocked)custodyRefuse();
  if(!check.ask.length)return;
  if(kind==="story"&&decide&&decide(check.ask,check.changes)===true){
    return {ws:worldState,turn:worldState.turn,text:text,action:action};
  }
  custodyRefuse();
}
/* #868. Only a player's own isolated proposal can be omitted. All other
   tags are coupled by default, including future tags. Never split a sale,
   location transfer, quest reward, companion move or multiple grants. */
function custodySceneOnly(text,allowed){
  var rest=text.replace(/\[(?:DICE|TIME_ADVANCE|TIME_CHECK|SAY|SUGGEST|ACTIONS):[^\[\]]*\]/g,"").replace(allowed,"");
  return !/[\[\]]/.test(rest)&&!!rest.trim();
}
function custodySingleGain(text,action,check){
  var gain=/\[ITEM_GAINED:([^\[\]]+)\]/.exec(text);
  if(!gain)return null;
  var rest=text.replace(gain[0],""),q=_qtyParse(gain[1]),prose=cleanTxt(text),both=action+" "+prose;
  var held=worldState.character&&invHolds(worldState.character.inventory||[],q.base);
  var keep=held&&q.n===1&&!check.blocked&&check.ask.length&&!/\[(?:GOLD:\s*-|(?:COMPANION_)?ITEM_LOST:|(?:COMPANION_)?ITEM_GAINED:)/.test(rest)&&/\b(?:keep (?:it|the|your|that|this)|yours to keep|already (?:on|in|at) your)\b/i.test(prose)&&
    !/\b(?:another|additional|extra|second|more|new|two|pair|copy|spare|buy|purchase|loot)\b/i.test(both);
  if(!keep&&!custodySceneOnly(rest,/\[(?:ITEM_DEF:[^\[\]]+|SKILL_SUCCESS:[^\[\]]+|NPC(?:_NOTE|_NAMED|_SEEN_AS|_PRONOUN)?:[^\[\]]+|SCENE_CAST:[^\[\]]+|LOCATION:[^\[\]]+|SUBLOCATION:[^\[\]]+|WEATHER:[^\[\]]+|SOUNDSCAPE:[^\[\]]+)\]/g))return null;
  /* A disputed act of taking cannot be rewritten as an inspection. */
  var look=/\b(?:inspect|examine|read|study|compare|observe|point|watch|look|show|check|without taking|leave .{0,50}(?:alone|in place|untouched))\b/i.test(action);
  var moved=/\b(?:hand(?:s|ed|ing)?|giv(?:e|es|ing)|pass(?:es|ed)?|lend(?:s)?|deliver(?:s|ed)?|offer(?:s|ed)?|sell(?:s)?|take|took|borrow|accept|purchase|buy|trade|pay|return|pick up|grab|collect|pocket|receive|recover|retrieve|seize|stow|tuck|slip|pack|satchel|palm|inventory|loot|claim|equip|wear|carry|carrying|acquire|obtain|steal|remove)\b/i;
  if(!keep&&(!(check.blocked||check.ask.length)||!look||moved.test(prose)||moved.test(action.replace(/\b(?:without (?:taking|moving|touching)|(?:do not|don't|never) (?:take|touch|move|accept))\b/gi,""))))return null;
  var next=text.replace(gain[0],"").replace(/\[ITEM_DEF:([^|\[\]]+)\|[^\[\]]*\]/g,function(tag,name){
    return itemPairKey(name)===itemPairKey(gain[1])?"":tag;
  });
  if(/\[ITEM_DEF:/.test(next)||cleanTxt(next)!==prose)return null;
  return {text:next,ask:[],notice:keep?"Already carried. No extra copy added.":"Inspected only. Nothing added to your pack."};
}
function _custodyItemMentioned(itemName,prose){
  var q=_qtyParse(itemName),key=itemPairKey(q.base).replace(/-/g," ");
  var noun=key.split(/\s+(?:of|from|with|for)\s+/)[0].split(/\s+/).pop();
  if(!noun||noun.length<2)return false;
  var words=" "+String(prose||"").toLowerCase().replace(/[^a-z0-9\u00c0-\uffff]+/g," ")+" ";
  if(words.indexOf(" "+noun+" ")!==-1||words.indexOf(" "+noun+"s ")!==-1||words.indexOf(" "+noun+"es ")!==-1)return true;
  return noun.slice(-1)==="y"&&noun.length>=3&&words.indexOf(" "+noun.slice(0,-1)+"ies ")!==-1;
}
/* #915 (owner 2027-01-02): standalone unconfirmed item gains defer to the player's action buttons
   instead of popping an exchange card before the player finishes reading the turn. Coupled trades,
   #905 unique-item losses, and duplicate-copy ambiguities stay on the confirmation card. */
function custodyDeferOffers(text,check){
  if(!check||check.blocked||!check.ask||!check.ask.length)return null;
  if(check.changes&&check.changes.length)return null;
  if(/\[(?:GOLD:|(?:COMPANION_)?ITEM_LOST:|ITEM_RENAMED:|LOCATION_ITEM:|ITEM_OP:|EQUIPPED:|WORN:|CANON_TXN_|QUEST:[^|\]]+\|\s*(?:completed?|done|finished)\b|XP:)/i.test(text))return null;
  var want=keyedDict(),i,m,entries=[];
  for(i=0;i<check.ask.length;i++){
    m=/^(.+?) \u2014 (.+)$/.exec(check.ask[i]);
    if(!m)return null;
    var who=m[1].trim();if(who==="You")who="";
    var rawLabel=m[2].trim();
    var wk=who.toLowerCase()+"|"+rawLabel.toLowerCase();
    want[wk]=(want[wk]||0)+1;
    entries.push({who:who,label:rawLabel});
  }
  var prose=cleanTxt(text),stripped=0,strippedKeys=keyedDict(),strippedNames=[];
  var next=text.replace(/\[(?:(COMPANION_)ITEM_GAINED:([^|\]]+)\||ITEM_GAINED:)([^\]]+)\]/g,function(tag,comp,who,label){
    var w=comp?String(who||"").trim():"",lb=String(label||"").trim();
    var wk=w.toLowerCase()+"|"+lb.toLowerCase();
    if(!want[wk])return tag;
    want[wk]--;stripped++;
    strippedKeys[itemPairKey(lb)]=1;
    strippedNames.push(lb);
    return "";
  });
  if(stripped!==check.ask.length)return null;
  next=next.replace(/\[ITEM_DEF:([^|\[\]]+)\|[^\[\]]*\]/g,function(tag,name){
    return strippedKeys[itemPairKey(name)]?"":tag;
  });
  if(cleanTxt(next)!==prose)return null;
  var offers=[],seen=keyedDict();
  for(i=0;i<entries.length;i++){
    var q=_qtyParse(entries[i].label),base=String(q.base||"").trim();
    if(!base||!_custodyItemMentioned(base,prose))continue;
    if(typeof disclosureRisk==="function"&&disclosureRisk("[SUGGEST:"+base+"]"))continue;
    var ok=(entries[i].who||"").toLowerCase()+"|"+itemPairKey(base);
    if(seen[ok])continue;
    seen[ok]=1;
    offers.push({item:base,who:entries[i].who||null,qty:q.n});
  }
  return {text:next,ask:[],changes:[],offers:offers,deferred:strippedNames};
}
/* A correction on the next turn can otherwise remove the only copy. Resolve
   “only the ring” against exactly one carried item, never a fuzzy alias. */
function custodyOnlyReturn(text,action){
  var only=action.match(/^(?:i )?(?:return|give back|hand back) only (?:the |my )?([^.,!?]+?)(?: to [^.,!?]+)?[.!]?$/i);
  if(!only||!custodySceneOnly(text,/\[(?:ITEM_LOST|NPC(?:_NOTE|_NAMED|_SEEN_AS|_PRONOUN)?|SCENE_CAST|QUEST_STEP|LOCATION|SUBLOCATION):[^\[\]]+\]/g))return null;
  var inv=worldState.character.inventory||[],rows=invEntries(inv),key=itemKey(only[1]),target=null,i;
  if(!key||/\b(?:and|or)\b/.test(key))return null;
  for(i=0;i<rows.length;i++){
    var name=itemBaseKey(rows[i].name);
    if(name===key||name.slice(-key.length-1)===" "+key){
      if(target||rows[i].qty!==1)return null;
      target=name;
    }
  }
  var hits=0,other=0,prose=cleanTxt(text),conflict=false;
  var next=text.replace(/\[ITEM_LOST:([^\[\]]+)\]/g,function(tag,label){
    if(_qtyParse(label).n!==1)conflict=true;
    if(itemPairKey(label)===target){hits++;return tag;}
    var found=_invEntryFind(rows,label);
    if(found<0||rows[found].qty!==1)conflict=true;
    var noun=itemPairKey(label).split(/\s+/).pop();
    if(!noun||prose.toLowerCase().indexOf(noun)!==-1)conflict=true;
    other++;return "";
  });
  if(hits!==1||other!==1||conflict||cleanTxt(next)!==prose)return null;
  return {text:next,ask:[],notice:"Only the requested item was returned. Other belongings kept."};
}
/* #868 (S44): a carried unique item cannot vanish via [ITEM_LOST:] when neither the action
   nor the prose mentions it (nor a trade/companion gift/general pack loss). */
function custodyUnexplainedLoss(text,action){
  if(!worldState||!worldState.character||/\[(?:GOLD:\s*\+?\d|ITEM_RENAMED:|COMPANION_ITEM_GAINED:)/.test(text))return null;
  var inv=worldState.character.inventory||[],rows=invEntries(inv),prose=cleanTxt(text);
  var both=" "+String(action+" "+prose).toLowerCase().replace(/[^a-z0-9\u00c0-\uffff]+/g," ")+" ";
  var generalLoss=/\b(?:hand|give|pass|return|drop|leave|lose|lost|burn|tear|rip|break|smash|destroy|spend|use|drink|eat|consume|surrender|confiscate|steal|stole|snatch|toss|throw|file|place|put|set)\w*\s+(?:it|them|all|everything|your (?:pack|bag|gear|belongings))\b/i;
  if(generalLoss.test(action+" "+prose))return null;
  var kept=[],stop=/^(?:from|with|that|this|your|into|onto|over|under|piece|item)$/;
  var next=text.replace(/\[ITEM_LOST:([^\[\]]+)\]/g,function(tag,label){
    var q=_qtyParse(label);
    if(q.n!==1)return tag;
    var found=_invEntryFind(rows,q.base);
    if(found<0||rows[found].qty!==1)return tag;
    var words=itemPairKey(q.base).replace(/-/g," ").split(/\s+/).filter(function(w){return w.length>=4&&!stop.test(w);});
    if(!words.length)return tag;
    for(var wi=0;wi<words.length;wi++){
      if(both.indexOf(" "+words[wi]+" ")!==-1||both.indexOf(" "+words[wi]+"s ")!==-1)return tag;
    }
    kept.push(q.base);
    return "";
  });
  if(!kept.length||cleanTxt(next)!==prose)return null;
  return {text:next,ask:[],notice:"Kept "+kept.join(", ")+" — no transfer or loss in the scene."};
}
/* #905: THE ONE GUARD at the story door. Whatever the gain review settles, a one-of-a-kind item the reply would take from the
   party for good is put to the player on the same card. A plan that asks nothing else is marked lossOnly: where no card
   can be shown (Car Mode) it is filed as told, never refused. */
function prepareStoryCustody(raw,playerTxt,roll){
  var plan=prepareStoryGains(raw,playerTxt,roll);
  if(!plan||plan.leave||!worldState||!worldState.itemRegistry)return plan;
  function named(line){return line.replace(/^(?:Lose|Give) \u00b7 /,"").split(" \u2192 ")[0].toLowerCase();}
  var lost=itemLossAsks(worldState,plan.text);
  if(!lost.length)return plan;
  /* a change the engine would refuse is refused before the player is asked (beside a canon claim too: the dry run reads the item tags alone) */
  itemOpsFromText(worldState,itemGuardText(plan.text),false);
  if(!plan.ask||!plan.ask.length){plan.lossOnly=true;plan.changes=plan.text.match(/\[GOLD:[^\]]+\]/g)||[];}
  plan.ask=(plan.ask||[]).concat(lost);
  /* one line for one loss: the card's list of other changes does not name again what the guard asks about */
  plan.changes=(plan.changes||[]).filter(function(c){
    /* the very item and holder the guard names, never a like-named one: a stack lost beside it stays on the list */
    var m=/^\[(COMPANION_)?ITEM_LOST:\s*(?:([^|\]]*?)\s*\|\s*)?([^|\]]+?)\s*\]$/.exec(c);
    if(!m)return true;
    var whose=m[1]&&m[2]?" ("+m[2]+")":"",label=(m[3]+whose).toLowerCase(),one=(m[3].replace(/\s+x1$/i,"")+whose).toLowerCase();
    return !lost.some(function(line){return named(line)===label||named(line)===one;});
  });
  return plan;
}
function prepareStoryGains(raw,playerTxt,roll){
  raw=itemCanonicalText(worldState,String(raw||""));
  if(worldState&&worldState.itemRegistry)itemReviewProposal(worldState,String(raw||""),String(playerTxt||""),roll);
  var text=String(raw||""),action=String(playerTxt||""),plan={text:text,ask:[]};
  if(!/\[(?:COMPANION_)?ITEM_GAINED:/.test(text)){
    if(!roll&&/\[ITEM_LOST:[^\]]+\][\s\S]*\[ITEM_LOST:/.test(text)){
      var onlyRes=custodyOnlyReturn(text,action);
      if(onlyRes)return onlyRes;
    }
    /* #905 (review): with a registry the loss of a one-of-a-kind item is put to the player (itemLossAsks); the reader below,
       which kept an item whose name neither the action nor the prose used, is for an unregistered campaign only. */
    if(/\[ITEM_LOST:/.test(text)&&!(worldState&&worldState.itemRegistry)){
      var lossRes=custodyUnexplainedLoss(text,action);
      if(lossRes)return lossRes;
    }
    return plan;
  }
  /* A roll continuation carries an engine note, never fresh consent. Only
     recover the initiating action for a directly adjacent player/GM pair. */
  var tr=worldState.transcript||[],gm=tr[tr.length-1],pc=tr[tr.length-2];
  var intent=roll?(gm&&gm.r==="gm"&&gm.t===worldState.turn&&pc&&pc.r==="player"&&pc.t===gm.t-1?String(pc.x||""):""):action;
  var check=custodyAssessment(text,action,"story");
  if(roll&&intent&&custodyAssessment(text,intent,"story").blocked)check.blocked=true;
  var simple=custodySingleGain(text,intent,check);
  if(simple)return simple;
  if(check.blocked)custodyRefuse();
  var deferred=custodyDeferOffers(text,check);
  if(deferred)return deferred;
  plan.ask=check.ask;plan.changes=check.changes;
  return plan;
}
function custodyRepeat(t){
  var m=String(t||"").match(/^(?:take|pick up|collect|pocket|grab) the ([^.,!?]+)[.!]?$/i);
  if(!m||!worldState||!worldState.character)return false;
  var rows=invEntries(worldState.character.inventory||[]),k=itemPairKey(m[1]);
  for(var i=0;i<rows.length;i++)if(itemBaseKey(rows[i].name)===k)return true;
  return false;
}
