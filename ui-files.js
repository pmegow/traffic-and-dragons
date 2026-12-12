// ui-files.js — campaign folder handles (File System Access API), filename builder, folder
// export/rename, and save/blueprint/narrative export-import.
// Split from ui.js at v1.324 per UI_SEAM_MAP.md (TODO #54 / UA17).
// #336 (owner ruling 2026-09-04): the ROOT is the persisted handle — the Campaigns folder the owner picks
// ONCE. The per-campaign subfolder is DERIVED from the active campaign name whenever a write needs it
// (campaignFolder()), so switching campaigns retargets by itself and a new campaign never re-opens the
// picker. Before this, the subfolder handle itself was persisted and every new campaign asked again —
// the owner picked the folder they had been living in, and Iron Meridian landed inside "Runelords".
var _campRootHandle=null;     // persisted (IndexedDB) — the campaigns root
var _campFolderHandle=null;   // derived cache: the active campaign's subfolder under the root
var _campFolderSlug=null;     // the slug the cache was derived for (a rename or a switch invalidates it)
var _SUBFOLDERS={save:"saves",narrative:"logs",character:"characters",render:"renders",portrait:"characters"};
function buildFilename(type,ws){
  var w=ws||worldState;/* #424: a non-active campaign's copy names its own file; every existing caller passes nothing */
  var c=w&&w.character?w.character:{name:"unknown"};
  var turn=w?w.turn:0;
  var slug=function(s){return(s||"unknown").replace(/[^a-zA-Z0-9_\-]/g,"_");};
  var camp=slug(w&&w.campName||c.name);
  var char=slug(c.name);
  var base=camp+"_"+char;
  if(type==="save")     return base+"_t"+turn+".tnd";
  if(type==="narrative")return base+"_t"+turn+".html";
  if(type==="character")return base+"_character.char";
  if(type==="render")   return base+"_t"+turn+".jpg";
  if(type==="portrait") return base+"_portrait.png";
  return base+"_t"+turn;
}
function _downloadBlob(blob,filename){
  var url=URL.createObjectURL(blob);var a=document.createElement("a");a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);
}
// Returns a Promise<bool>: true = written into the campaign folder (restorable later), false =
// fell back to a browser download (path unknown to us). Existing callers ignore the return value,
// so adding it is backward compatible.
function exportToFolder(type,blob,filename,campId,campName){/* #481 F1: campId/campName name a NON-active campaign's folder (the #424 copy); absent = the active one */
  if(!_campRootHandle){ _downloadBlob(blob,filename); return Promise.resolve(false); }
  var sub=_SUBFOLDERS[type]||"misc",destinationLabel="";
  return (campId?campaignFolderFor(campId,campName,true):campaignFolder(true)).then(function(camp){
    destinationLabel=campaignFolderLabel(_campRootHandle&&_campRootHandle.name,camp.name);
    return camp.getDirectoryHandle(sub,{create:true});
  }).then(function(dir){
    return dir.getFileHandle(filename,{create:true});
  }).then(function(fh){
    return fh.createWritable();
  }).then(function(w){
    return w.write(blob).then(function(){return w.close();});
  }).then(function(){
    // Name the WHOLE path, campaign folder included — "Saved to renders/x.jpg" left the user
    // guessing which folder that was (field request 2026-07-27).
    var _fn=destinationLabel;/* #336: root/campaign */
    showToast("Saved to "+(_fn?_fn+"/":"")+sub+"/"+filename);
    return true;
  }).catch(function(e){
    showToast("Folder write failed: "+e.message);
    _downloadBlob(blob,filename);
    return false;
  });
}

// ── #30: the campaign folder must SURVIVE A RELOAD ───────────────────────────────────────────
// _campFolderHandle was a plain var, so every reload (including File ▸ Clear cache & reload)
// silently dropped it and the next save reverted to a download with no warning — the user picked
// a folder once and quietly stopped getting files there. File System Access handles ARE
// structured-cloneable, so IndexedDB can hold one across sessions. Permission does NOT survive:
// a restored handle comes back in the "prompt" state and re-granting needs a USER GESTURE, so we
// restore the handle at boot but only ask for permission inside a click (see _ensureFolderPerm).
var FS_IDB="tnd_fs_v1", FS_IDB_STORE="handles", FS_IDB_KEY="campRoot", FS_IDB_KEY_LEGACY="campFolder", CP_IDB_STORE="checkpoints";/* #336: the ROOT persists under a new key; the old per-campaign handle is retired at boot (its parent is unreachable) *//* #300: the offline camp copy lives beside the folder handle — IndexedDB, never localStorage */
var _campFolderPending=null;   // restored but not yet re-permissioned
function _idbOpen(){
  return new Promise(function(res,rej){
    if(typeof indexedDB==="undefined"||!indexedDB){rej(new Error("no indexedDB"));return;}
    var rq=indexedDB.open(FS_IDB,2);/* #300: v2 adds the checkpoints store */
    rq.onupgradeneeded=function(){var db=rq.result;if(!db.objectStoreNames.contains(FS_IDB_STORE))db.createObjectStore(FS_IDB_STORE);if(!db.objectStoreNames.contains(CP_IDB_STORE))db.createObjectStore(CP_IDB_STORE);};
    rq.onsuccess=function(){res(rq.result);};
    rq.onerror=function(){rej(rq.error||new Error("indexedDB open failed"));};
  });
}
function _idbSet(key,val){
  return _idbOpen().then(function(db){return new Promise(function(res,rej){
    var tx=db.transaction(FS_IDB_STORE,"readwrite");
    tx.objectStore(FS_IDB_STORE).put(val,key);
    tx.oncomplete=function(){res(true);};tx.onerror=function(){rej(tx.error);};
  });});
}
function _idbGet(key){
  return _idbOpen().then(function(db){return new Promise(function(res,rej){
    var tx=db.transaction(FS_IDB_STORE,"readonly");
    var rq=tx.objectStore(FS_IDB_STORE).get(key);
    rq.onsuccess=function(){res(rq.result||null);};rq.onerror=function(){rej(rq.error);};
  });});
}
// #300: the checkpoint store — one snapshot per campaign id.
function idbPutCheckpoint(campId,snap){
  return _idbOpen().then(function(db){return new Promise(function(res,rej){
    var tx=db.transaction(CP_IDB_STORE,"readwrite");tx.objectStore(CP_IDB_STORE).put(snap,campId);
    tx.oncomplete=function(){res(true);};tx.onerror=function(){rej(tx.error);};
  });});
}
/* audit 2026-11-19, S11: nothing ever deleted a camp — each holds a whole world, and a deleted or re-homed campaign's stayed
   in IndexedDB for good. state.js forgetCampaignCheckpoint / rehomeCampaign call this. */
function idbDelCheckpoint(campId){
  return _idbOpen().then(function(db){return new Promise(function(res,rej){
    var tx=db.transaction(CP_IDB_STORE,"readwrite");tx.objectStore(CP_IDB_STORE)["delete"](campId);
    tx.oncomplete=function(){res(true);};tx.onerror=function(){rej(tx.error);};
  });});
}
function idbGetCheckpoint(campId){
  return _idbOpen().then(function(db){return new Promise(function(res,rej){
    var tx=db.transaction(CP_IDB_STORE,"readonly");var rq=tx.objectStore(CP_IDB_STORE).get(campId);
    rq.onsuccess=function(){res(rq.result||null);};rq.onerror=function(){rej(rq.error);};
  });});
}
/* #481 F1 (audit 2026-09-29, Fable-approved): ONE resolver from a CAMPAIGN ID to its folder under the root — the folder was
   slug(campaign name), so two campaigns with one name shared a folder (the owner's two "The Village (Ammut)" campaigns
   already did) and a refused rename sent the next save into the other campaign's folder. The slug is minted ONCE per
   campaign and stored on its meta row (folderSlug — this device's disk, never taken from the server); a small marker file
   in the folder (CAMP_MARKER) names the campaign id. With no stored slug (legacy): the candidate is slug(name); an absent
   folder is created WITH a marker, a present one WITHOUT a marker is ADOPTED (marker written — files never move), and a
   marker naming another LIVE campaign skips to _2, _3…. A stored slug whose marker names a campaign no longer on the list
   (a rehome, a deleted twin) is re-stamped. A rename keeps #438's refusal; only a successful one moves the stored slug. */
var CAMP_MARKER="tnd-campaign.json",_campFolderCache={};
function _campMetaRow(id){var m=(typeof getCampMeta==="function")?getCampMeta():[],i;for(i=0;i<m.length;i++)if(m[i]&&m[i].id===id)return m[i];return null;}
function _campSetFolderSlug(id,slug){if(typeof getCampMeta!=="function"||typeof setCampMeta!=="function")return;var m=getCampMeta(),i;for(i=0;i<m.length;i++)if(m[i]&&m[i].id===id){m[i].folderSlug=slug;setCampMeta(m);return;}}
function _campReadMarker(dir){return dir.getFileHandle(CAMP_MARKER,{create:false}).then(function(fh){return fh.getFile();}).then(function(f){return (typeof f.text==="function")?f.text():f.text;}).then(function(t){try{var j=JSON.parse(t);return (j&&j.campId)?j:{campId:null};}catch(e){return {campId:null};}},function(e){if(e&&e.name==="NotFoundError")return null;throw e;});}
function _campWriteMarker(dir,id,name){return dir.getFileHandle(CAMP_MARKER,{create:true}).then(function(fh){return fh.createWritable();}).then(function(w){return w.write(JSON.stringify({campId:id,campName:name||"",at:Date.now()})).then(function(){return w.close();});});}
function _campIdLive(id){return !!_campMetaRow(id);}
/* the active campaign's folder name for labels: the stored slug, else what the legacy probe would try first */
function activeCampFolderName(){var id=(typeof getActiveCampId==="function")?getActiveCampId():null,r=id?_campMetaRow(id):null;return (r&&r.folderSlug)||_slugFolderName((typeof worldState!=="undefined"&&worldState&&worldState.campName)||"Campaign");}
function campaignFolderFor(id,campName,create){
  if(!_campRootHandle)return Promise.resolve(null);
  var root=_campRootHandle,base=_slugFolderName(campName||"Campaign");
  if(!id)return root.getDirectoryHandle(base,{create:create!==false});/* no campaign id (a bare page): the name, unmarked */
  if(_campFolderCache[id])return Promise.resolve(_campFolderCache[id]);
  function keep(dir){_campFolderCache[id]=dir;_campSetFolderSlug(id,dir.name);return dir;}
  function probe(n){var name=n===1?base:base+"_"+n;
    return root.getDirectoryHandle(name,{create:false}).then(function(dir){
      return _campReadMarker(dir).then(function(mk){
        if(!mk||!mk.campId){return _campWriteMarker(dir,id,campName).then(function(){if(typeof console!=="undefined")console.info("[files] #481 F1 "+name+"/ adopted for "+id+" (no marker; files untouched)");return keep(dir);});}
        if(mk.campId===id)return keep(dir);
        return probe(n+1);/* another campaign's folder — never written */
      });
    },function(e){
      if(!e||e.name!=="NotFoundError")throw e;
      if(create===false)return null;
      return root.getDirectoryHandle(name,{create:true}).then(function(dir){return _campWriteMarker(dir,id,campName).then(function(){return keep(dir);});});
    });}
  var row=_campMetaRow(id),stored=row&&row.folderSlug;
  if(!stored)return probe(1);
  return root.getDirectoryHandle(stored,{create:create!==false}).then(function(dir){
    return _campReadMarker(dir).then(function(mk){
      if(!mk||!mk.campId||mk.campId===id||!_campIdLive(mk.campId)){return (mk&&mk.campId===id)?keep(dir):_campWriteMarker(dir,id,campName).then(function(){return keep(dir);});}
      if(typeof console!=="undefined")console.warn("[files] #481 F1 the stored folder "+stored+"/ is marked for "+mk.campId+" — "+id+" is given its own folder instead");
      return probe(1);
    });
  },function(e){if(e&&e.name==="NotFoundError"&&create===false)return null;throw e;});
}
function campaignFolder(create){
  if(!_campRootHandle)return Promise.resolve(null);
  var id=(typeof getActiveCampId==="function")?getActiveCampId():null;
  return campaignFolderFor(id,(typeof worldState!=="undefined"&&worldState&&worldState.campName)||"Campaign",create).then(function(sub){
    if(sub&&(_campFolderHandle!==sub||_campFolderSlug!==sub.name)){_campFolderHandle=sub;_campFolderSlug=sub.name;updateCampFolderUI();}
    return sub;
  });
}
/* #481 F1 (3): a rehome changes a campaign's id — the folder's marker it owns is re-stamped so the campaign keeps its folder */
function campaignFolderRestamp(oldId,newId){
  if(!_campRootHandle||!oldId||!newId)return Promise.resolve(false);
  if(_campFolderCache[oldId]){_campFolderCache[newId]=_campFolderCache[oldId];delete _campFolderCache[oldId];}
  var row=_campMetaRow(newId)||_campMetaRow(oldId),slug=row&&row.folderSlug;if(!slug)return Promise.resolve(false);
  return _campRootHandle.getDirectoryHandle(slug,{create:false}).then(function(dir){
    return _campReadMarker(dir).then(function(mk){if(mk&&mk.campId&&mk.campId!==oldId&&mk.campId!==newId)return false;return _campWriteMarker(dir,newId,row.campName).then(function(){return true;});});
  }).catch(function(e){if(typeof console!=="undefined")console.warn("[files] #481 F1 the rehome could not re-stamp "+slug+"/ for "+newId+" — "+((e&&e.message)||e)+"; the next write re-stamps it (the old id is no longer on the list)");return false;});
}
/* #778 (owner report 2026-11-22: a Frizwick render saved to "The_Silence_Between_Leaves_--_Kaelon/Frizwick/renders/"): the picker took
   ANY folder as the campaigns root, a campaign's own folder included — every campaign then nested inside that one. A campaign's
   folder is known by its #481 F1 marker (readable or not), so ONE test answers both doors: the pick (_openCampaignSubfolder) REFUSES
   such a folder and changes nothing; a root already stored that way keeps saving (the parent cannot be reached through the API, and
   dropping it would send saves to Downloads) and is said loudly once (_campRootCheck: boot, and the save that re-arms a lapsed root). */
var _campRootWarned=false;
function _campRootIsCampaign(h){return _campReadMarker(h).then(function(mk){return !!mk;});}
function _campRootCheck(h){
  return _campRootIsCampaign(h).then(function(is){
    if(!is||_campRootWarned)return;
    _campRootWarned=true;
    var msg="Your campaigns folder is set to "+h.name+"/, which is one campaign's own folder — every campaign is being saved inside it. File ▸ 📁 "+h.name+" × to clear it, then File ▸ Set campaigns folder and pick the folder above it. Files already saved stay where they are.";
    console.warn("[files] #778 "+msg);
    showToast("📁 "+msg,12000);
  },function(e){console.warn("[files] #778 the campaigns folder could not be checked for a campaign marker: "+((e&&e.message)||e));});
}
function persistCampaignFolder(){
  if(!_campRootHandle)return Promise.resolve(false);
  return _idbSet(FS_IDB_KEY,_campRootHandle).catch(function(e){
    console.warn("[files] could not persist the campaign folder handle — it will not survive a reload:",e&&e.message);
    return false;
  });
}
// Boot path. Never prompts (no gesture available); a handle whose permission has lapsed is parked
// in _campFolderPending for the first save/restore that DOES have a gesture.
function restoreCampaignFolder(){
  return _idbGet(FS_IDB_KEY).then(function(h){
    if(!h){
      /* #336: a pre-root install persisted the campaign SUBFOLDER. Its parent cannot be reached through the
         File System Access API, so it is retired loudly and the root is picked once (the banner / File menu). */
      return _idbGet(FS_IDB_KEY_LEGACY).then(function(old){
        if(!old)return false;
        console.info("[files] legacy per-campaign folder handle found ("+(old.name||"?")+") — retired; pick the Campaigns folder once (File ▸ Set campaigns folder) and every campaign gets its own subfolder beneath it (#336)");
        return _idbSet(FS_IDB_KEY_LEGACY,null).then(function(){return false;},function(){return false;});
      });
    }
    if(!h.queryPermission){_campRootHandle=h;updateCampFolderUI();return _campRootCheck(h).then(function(){return true;});}/* #778 */
    return h.queryPermission({mode:"readwrite"}).then(function(p){
      if(p==="granted"){_campRootHandle=h;updateCampFolderUI();return _campRootCheck(h).then(function(){return true;});}/* #778 */
      _campFolderPending=h;
      console.info("[files] campaign folder restored but needs re-permission — will ask on the next save");
      return false;
    });
  }).catch(function(e){console.warn("[files] campaign folder restore failed:",e&&e.message);return false;});
}
// Call from inside a user gesture. Resolves true when a usable folder handle is live.
function _ensureFolderPerm(){
  if(_campRootHandle)return Promise.resolve(true);
  if(!_campFolderPending||!_campFolderPending.requestPermission)return Promise.resolve(false);
  var h=_campFolderPending;
  return h.requestPermission({mode:"readwrite"}).then(function(p){
    if(p!=="granted")return false;
    _campRootHandle=h;_campFolderPending=null;updateCampFolderUI();
    return _campRootCheck(h).then(function(){return true;});/* #778 */
  }).catch(function(e){return _folderPickerFailure(e,"permission");});
}

// ── #30: image saving that reaches the right place per platform ──────────────────────────────
// A web page CANNOT write to the iOS Photos app or the Windows Pictures folder directly. The two
// reachable primitives are the OS share sheet (Web Share Level 2 — the ONLY route to Photos) and
// a folder/download on desktop. Order: share when the device offers it, else the campaign folder,
// else a download.
function canShareFiles(){
  return !!(typeof navigator!=="undefined"&&navigator.share&&navigator.canShare&&typeof File==="function");
}
function shareImageFile(blob,filename){
  return new Promise(function(res){
    if(!canShareFiles()){res(false);return;}
    var file;
    try{file=new File([blob],filename,{type:blob.type||"image/jpeg"});}catch(e){res(false);return;}
    var ok=false;
    try{ok=navigator.canShare({files:[file]});}catch(e2){ok=false;}
    if(!ok){res(false);return;}
    navigator.share({files:[file],title:filename}).then(function(){res(true);}).catch(function(e3){
      // AbortError = the user dismissed the sheet. That is a DECISION, not a failure — falling
      // back to a download here would hand them a file they just declined to save.
      res(!!(e3&&e3.name==="AbortError"));
    });
  });
}
// Name the file after what it actually IS. buildFilename says .jpg, but fal returns whatever the
// model produced — a .jpg that is really a PNG confuses the OS and the restore path alike.
function _renderFilenameFor(blob,filename){
  var t=((blob&&blob.type)||"").toLowerCase(),ext="";
  if(t.indexOf("png")>=0)ext="png";
  else if(t.indexOf("webp")>=0)ext="webp";
  else if(t.indexOf("jpeg")>=0||t.indexOf("jpg")>=0)ext="jpg";
  if(!ext)return filename;
  return String(filename).replace(/\.(jpe?g|png|webp)$/i,"")+"."+ext;
}
// The one funnel for saving a render. Records a pointer describing WHERE it went, so a later load
// knows what is restorable ("renders") and what is only a record ("share"/"download").
//
// ORDER MATTERS, and the first version had it wrong (field report 2026-07-27): it tried the share
// sheet first, but DESKTOP Chrome implements navigator.share too, so a user who had deliberately
// configured a campaign folder got the Windows share UI instead of their folder. A configured
// folder is an explicit instruction — it always wins. The share sheet is reserved for a browser
// with NO folder picker at all (iOS Safari), where it is the only route to the Photos app; on a
// desktop with no folder chosen, a plain download is the predictable thing rather than a surprise
// share dialog. Capability check, never UA sniffing.
function saveRenderImage(blob,filename,turn){
  var job=_renderJobStart();
  function liveSave(){if(_renderJobLive(job))return true;_renderJobDrop(job,"the save");return false;}
  filename=_renderFilenameFor(blob,filename);
  return _ensureFolderPerm().then(function(haveFolder){
    if(!liveSave())return false;
    if(haveFolder){
      return exportToFolder("render",blob,filename,job.campId,job.campName).then(function(toFolder){
        if(!liveSave())return false;
        recordRenderPointer(filename,turn,toFolder?"renders":"download");
        return toFolder?"folder":"download";
      });
    }
    if(typeof window!=="undefined"&&window.showDirectoryPicker){
      _downloadBlob(blob,filename);
      showToast("Saved to your downloads: "+filename+" — File ▸ Set campaigns folder to keep renders with the campaign");
      recordRenderPointer(filename,turn,"download");
      return "download";
    }
    return shareImageFile(blob,filename).then(function(shared){
      if(!liveSave())return false;
      if(shared){recordRenderPointer(filename,turn,"share");return "share";}
      _downloadBlob(blob,filename);
      recordRenderPointer(filename,turn,"download");
      return "download";
    });
  });
}
function recordRenderPointer(filename,turn,kind){
  if(!worldState)return;
  if(typeof renderPointerAdd!=="function")return;
  worldState.renders=renderPointerAdd(worldState.renders||[],{f:filename,t:(typeof turn==="number"?turn:(worldState.turn||0)),k:kind},typeof RENDER_PTR_CAP==="number"?RENDER_PTR_CAP:60);
  if(typeof saveAll==="function")saveAll();
}
// Re-attach saved renders to the narration frames they belong to, after a reload/clear-cache.
// ONLY "renders" pointers are restorable: a shared image lives in Photos, which a web page can
// never read back, and a download's path is unknown to us. A file that no longer exists is
// skipped silently — the row's explicit requirement. Resolves with the number restored.
function restoreSavedRenders(){
  if(!worldState||!worldState.renders||!worldState.renders.length)return Promise.resolve(0);
  if(!_campRootHandle)return Promise.resolve(0);
  var ptrs=[],i;
  for(i=0;i<worldState.renders.length;i++)if(worldState.renders[i]&&worldState.renders[i].k==="renders")ptrs.push(worldState.renders[i]);
  if(!ptrs.length)return Promise.resolve(0);
  return campaignFolder(false).then(function(camp){return camp.getDirectoryHandle(_SUBFOLDERS.render,{create:false});}).then(function(dir){
    var done=0;
    function step(n){
      if(n>=ptrs.length)return done;
      var p=ptrs[n];
      return dir.getFileHandle(p.f,{create:false}).then(function(fh){return fh.getFile();}).then(function(file){
        if(_attachRestoredRender(file,p))done++;
      }).catch(function(){/* gone from disk — skip this one, exactly as specified */})
        .then(function(){return step(n+1);});
    }
    return Promise.resolve(step(0));
  }).catch(function(){return 0;});
}
function _attachRestoredRender(file,ptr){
  var story=document.getElementById("story-narrative");
  if(!story)return false;
  var frame=story.querySelector('.msg.narrator[data-turn="'+ptr.t+'"]');
  if(!frame)return false;                                   // that turn isn't on screen — nothing to attach to
  if(frame.querySelector('img.restored-render[data-f="'+ptr.f+'"]'))return false;   // already there
  var img=document.createElement("img");
  img.className="restored-render";
  img.setAttribute("data-f",ptr.f);
  img.alt="Saved render, turn "+ptr.t;
  img.style.cssText="display:block;max-width:100%;border-radius:8px;margin-top:10px;";
  var objectUrl=URL.createObjectURL(file),objectUrlReleased=false;
  function releaseObjectUrl(){if(objectUrlReleased)return;objectUrlReleased=true;URL.revokeObjectURL(objectUrl);}
  img.src=objectUrl;
  img.onload=function(){setTimeout(releaseObjectUrl,0);};
  img.onerror=function(){
    console.warn("[files] restored render could not be displayed — object URL released: "+ptr.f);
    releaseObjectUrl();
  };
  frame.appendChild(img);
  return true;
}
function _slugFolderName(s){return(s||"Campaign").replace(/[^a-zA-Z0-9_\-]/g,"_");}
function _openCampaignSubfolder(rootHandle,campName){
  /* #336: the pick is the ROOT; the campaign subfolder is derived beneath it (campName is the active one) */
  /* #778: a campaign's own folder is refused BEFORE anything is set, persisted or created — the callers' catch says why */
  return _campRootIsCampaign(rootHandle).then(function(is){
    if(is)throw new Error(rootHandle.name+"/ is one campaign's own folder (it holds "+CAMP_MARKER+") — pick the folder above it, the one that holds all your campaigns. Nothing was changed.");
    _campRootHandle=rootHandle;_campFolderHandle=null;_campFolderSlug=null;_campFolderPending=null;_campFolderCache={};_campRootWarned=false;/* #481 F1: a new root, new folders */
    persistCampaignFolder();   // #30: survive the next reload — the ROOT is what persists
    updateCampFolderUI();
    return campaignFolder(true);
  });
}
function _folderPickerFailure(e,action){
  if(e&&e.name==="AbortError"){
    console.info("[files] campaign folder picker cancelled during "+action);
    return false;
  }
  var reason=(e&&e.message)||String(e||"unknown filesystem error");
  console.warn("[files] campaign folder "+action+" failed:",reason);
  showToast("Campaign folder "+action+" failed: "+reason);
  return false;
}
function setCampaignFolder(){
  if(!window.showDirectoryPicker){showToast("Folder picker not supported in this browser.");return Promise.resolve(false);}
  var campName=(worldState&&worldState.campName)||"Campaign";
  return window.showDirectoryPicker({mode:"readwrite"}).then(function(root){
    return _openCampaignSubfolder(root,campName);
  }).then(function(sub){
    showToast("📁 Folder ready: "+campaignFolderLabel(_campRootHandle.name,activeCampFolderName())+"/ — every campaign gets its own folder under "+_campRootHandle.name+"/");
    return true;
  }).catch(function(e){return _folderPickerFailure(e,"selection");});
}
function initCampaignFolderForGame(){
  var campName=(worldState&&worldState.campName)||"Campaign";
  /* #336: a root already picked means NO picker — just derive this campaign's folder and say where it is */
  if(_campRootHandle){
    return campaignFolder(true).then(function(){showToast("📁 Saving to "+campaignFolderLabel(_campRootHandle.name,activeCampFolderName())+"/");return true;})
      .catch(function(e){return _folderPickerFailure(e,"initialization");});
  }
  if(!window.showDirectoryPicker)return Promise.resolve(false);
  return window.showDirectoryPicker({mode:"readwrite"}).then(function(root){
    return _openCampaignSubfolder(root,campName);
  }).then(function(sub){
    showToast("📁 Saving to "+campaignFolderLabel(_campRootHandle.name,activeCampFolderName())+"/");
    return true;
  }).catch(function(e){return _folderPickerFailure(e,"initialization");});
}
function _collectDirEntries(dirHandle){
  var entries=[];var iter=dirHandle.values();
  function step(){return iter.next().then(function(r){if(r.done)return entries;entries.push(r.value);return step();});}
  return step();
}
function _copyDir(srcDir,destDir){
  return _collectDirEntries(srcDir).then(function(entries){
    var chain=Promise.resolve();
    entries.forEach(function(entry){
      chain=chain.then(function(){
        if(entry.kind==="file"){
          return entry.getFile().then(function(file){
            return destDir.getFileHandle(entry.name,{create:true}).then(function(fh){
              return fh.createWritable().then(function(w){return w.write(file).then(function(){return w.close();});});
            });
          });
        } else {
          return destDir.getDirectoryHandle(entry.name,{create:true}).then(function(sub){return _copyDir(entry,sub);});
        }
      });
    });
    return chain;
  });
}
/* #438 (Astra review 2026-09-24, R1): a rename whose slug lands on an EXISTING folder is another campaign's folder —
   it used to be opened with {create:true}, copied over file by file, and the source deleted ("Night?" and "Night!"
   share one slug, so two campaigns can collide without anyone choosing to). Now: probe the destination first; an
   occupied one is REFUSED loudly and nothing moves (unless it is provably the same directory — a case-only rename on
   a case-insensitive disk); the source is only removed after the whole copy succeeded, and a copy that fails midway
   says so and names the intact original. Returns a promise of {renamed|refused|same} for the test seam. */
/* #481 F1: a rename that landed moves the active campaign's stored slug (and its cache) to the new folder — a refusal never calls this */
function _campRenameStored(newDir){var id=(typeof getActiveCampId==="function")?getActiveCampId():null;if(!id)return;_campFolderCache[id]=newDir;_campSetFolderSlug(id,newDir.name);}
function renameCampaignFolder(newName){
  if(!_campRootHandle||!_campFolderHandle)return Promise.resolve(null);/* the cache is the OLD campaign folder — campName has already changed */
  var oldHandle=_campFolderHandle;
  var oldName=oldHandle.name;
  var newSlug=_slugFolderName(newName);
  if(oldName===newSlug)return Promise.resolve(null);
  return _campRootHandle.getDirectoryHandle(newSlug,{create:false}).then(function(existing){
    var sameP=(typeof oldHandle.isSameEntry==="function")?oldHandle.isSameEntry(existing):Promise.resolve(false);
    return sameP.then(function(same){
      if(same)return {same:true};
      var msg="A folder named "+newSlug+"/ already exists under "+_campRootHandle.name+"/ — the folder was NOT renamed and nothing was moved or overwritten; your files stay in "+oldName+"/. Pick a campaign name whose folder is free, or move the files by hand.";
      console.warn("[files] #438 "+msg);
      showToast("📁 "+msg,9000);
      return {refused:true};
    });
  },function(e){
    if(e&&e.name==="NotFoundError")return {free:true};
    throw e;
  }).then(function(r){
    if(!r||!r.free)return r;
    return _campRootHandle.getDirectoryHandle(newSlug,{create:true}).then(function(newDir){
      /* #481 F6 (audit 2026-09-29): TWO stages, two messages. A copy that fails leaves the original as the only complete
         folder (below). A removal that fails AFTER a complete copy leaves the NEW folder as the complete one — the handle
         follows it and the toast says the old one could not be fully removed (the single handler used to send the player
         to the incomplete original). */
      return _copyDir(oldHandle,newDir).then(function(){
        return _campRootHandle.removeEntry(oldName,{recursive:true}).then(function(){
          _campRenameStored(newDir);
          _campFolderHandle=newDir;_campFolderSlug=newSlug;
          updateCampFolderUI();
          showToast("📁 Renamed to "+newSlug+"/");
          return {renamed:true};
        },function(e){
          var why=(e&&e.message)||String(e);
          _campRenameStored(newDir);
          _campFolderHandle=newDir;_campFolderSlug=newSlug;
          updateCampFolderUI();
          console.warn("[files] #481 F6 rename: complete copy in "+newSlug+"/ — "+oldName+"/ could not be fully removed: "+why);
          showToast("📁 Folder renamed: complete copy in "+newSlug+"/; "+oldName+"/ could not be fully removed ("+why+") — delete it by hand once nothing holds it open.",9000);
          return {renamed:true,staleOld:true};
        });
      },function(e){
        var why=(e&&e.message)||String(e);
        console.warn("[files] #438 rename copy failed after creating "+newSlug+"/ — the original "+oldName+"/ is intact: "+why);
        showToast("📁 Folder rename failed ("+why+") — your files are still in "+oldName+"/; the half-made "+newSlug+"/ can be removed by hand.",9000);
        return {failed:true};
      });
    });
  }).catch(function(e){showToast("Folder rename failed: "+e.message);return {failed:true};});
}
function clearCampaignFolder(){
  _campFolderHandle=null;_campFolderSlug=null;_campRootHandle=null;_campFolderPending=null;_campFolderCache={};_campRootWarned=false;/* #481 F1 */
  // #30: forget the PERSISTED handle too — otherwise "cleared" would silently un-clear itself on
  // the next reload, which is exactly the kind of lie the persistence was added to remove.
  updateCampFolderUI();
  return _idbSet(FS_IDB_KEY,null).then(function(){
    showToast("Campaign folder cleared.");
    return true;
  }).catch(function(e){
    var reason=(e&&e.message)||String(e||"unknown IndexedDB error");
    console.warn("[files] campaign folder cleared for this tab, but its persisted handle could not be removed:",reason);
    showToast("Folder cleared for this tab, but reload may restore it: "+reason);
    return false;
  });
}
function updateCampFolderUI(){
  eachMenuEl("set-folder",function(btn){btn.style.display=_campRootHandle?"none":"block";});/* #15⑤ */
  eachMenuEl("clear-folder",function(clr){clr.style.display=_campRootHandle?"block":"none";if(_campRootHandle)clr.textContent="📁 "+campaignFolderLabel(_campRootHandle.name,worldState&&worldState.campName)+" ×";});/* #336: root/campaign */
}
// Export Narrative (v1.229) — an on-demand, self-contained HTML keepsake of the whole story. Reads
// worldState.transcript (the COMPLETE, ordered, cross-device record — NOT the DOM, which the old removed
// exportNarrative scraped and which only holds the last ~20 repainted entries after a reload). A v0 of the
// memento / story compiler (#5, "standalone HTML first"). buildNarrativeHtml is a pure ws->string function
// so it's inspectable; exportNarrativeHtml wraps it in a Blob and routes through the folder/downloads path.
function buildNarrativeHtml(ws){
  var esc=(typeof escHtml==="function")?escHtml:function(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");};
  var c=(ws&&ws.character)||{name:"Unknown"};
  var tr=(ws&&ws.transcript)||[];
  var camp=(ws&&ws.campName)||c.name||"A Chronicle";
  var _anc=(typeof ancestryLabel==="function")?ancestryLabel(c):((c.subraceNm&&c.ancestry&&String(c.subraceNm).toLowerCase().indexOf(String(c.ancestry).toLowerCase())>=0)?c.subraceNm:((c.subraceNm?c.subraceNm+" ":"")+(c.ancestry||"")));
  var who=(_anc+" "+(c.cls||"")).trim()+(c.level?", Level "+c.level:"");
  var body="",lastTurn=null,i,k;
  var _inDead=false;/* #300 */
  for(i=0;i<tr.length;i++){
    var e=tr[i];if(!e||e.x==null||e.x==="")continue;
    if(!!e.db!==_inDead){_inDead=!!e.db;body+="<p class='branch'>"+(_inDead?"\u2014 the road not taken \u2014":"\u2014 the road resumes \u2014")+"</p>";}/* #300: a death unwrote these turns; they stay in the book, marked (the story compiler's label) */
    if(e.t!=null&&e.t!==lastTurn){body+="<div class='turn'>Turn "+esc(String(e.t))+"</div>";lastTurn=e.t;}
    if(e.r==="player"){
      body+="<p class='act'>"+esc(e.x)+"</p>";
    }else{
      var paras=String(e.x).split(/\n{2,}|\n/),pj="";
      for(k=0;k<paras.length;k++){if(paras[k].trim())pj+="<p>"+esc(paras[k].trim())+"</p>";}
      body+="<div class='gm'>"+(pj||"<p>"+esc(e.x)+"</p>")+"</div>";
    }
  }
  var when="";try{when=new Date().toLocaleDateString(undefined,{year:"numeric",month:"long",day:"numeric"});}catch(ex){}
  var ver=(typeof APP_VERSION!=="undefined")?APP_VERSION:"";
  var css=":root{--ink:#2b2620;--dim:#8a7f6d;--acc:#b8935a;--bg:#f7f1e6;--line:#e3d8c4;}"
    +"*{box-sizing:border-box;}html,body{margin:0;}"
    +"body{background:var(--bg);color:var(--ink);font:17px/1.72 Georgia,'Iowan Old Style','Times New Roman',serif;}"
    +".wrap{max-width:720px;margin:0 auto;padding:56px 24px 96px;}"
    +"header{text-align:center;border-bottom:2px solid var(--acc);padding-bottom:26px;margin-bottom:36px;}"
    +"header h1{font-size:30px;line-height:1.25;margin:0 0 10px;font-weight:700;}"
    +"header .who{font-size:15px;color:var(--dim);font-style:italic;margin:0 0 12px;}"
    +"header .meta{font-size:11px;color:var(--dim);text-transform:uppercase;letter-spacing:.16em;}"
    +".turn{text-align:center;font-size:10px;color:var(--dim);text-transform:uppercase;letter-spacing:.22em;margin:34px 0 12px;}"
    +".gm p{margin:0 0 16px;}"
    +".branch{text-align:center;font-style:italic;opacity:.6;margin:18px 0}.act{margin:20px 0;padding:2px 0 2px 18px;border-left:3px solid var(--acc);color:#5c5140;font-style:italic;}"
    +".act::before{content:'\\276F   ';color:var(--acc);font-style:normal;}"
    +"footer{margin-top:64px;padding-top:18px;border-top:1px solid var(--line);text-align:center;font-size:12px;color:var(--dim);}"
    +"@media print{body{background:#fff;}.wrap{padding:0 0 24px;}}";
  return "<!doctype html><html lang='en'><head><meta charset='utf-8'>"
    +"<meta name='viewport' content='width=device-width,initial-scale=1'>"
    +"<title>"+esc(camp)+" — a Traffic and Dragons chronicle</title><style>"+css+"</style></head><body><div class='wrap'>"
    +"<header><h1>"+esc(camp)+"</h1><div class='who'>"+esc(who.trim())+"</div>"
    +"<div class='meta'>Turns 0&ndash;"+esc(String((ws&&ws.turn)||0))+" &middot; "+tr.length+" passages</div></header>"
    +"<main>"+(body||"<p style='text-align:center;color:var(--dim)'>No narrative recorded yet.</p>")+"</main>"
    +"<footer>Chronicled by Traffic and Dragons"+(when?" &middot; "+esc(when):"")+(ver?" &middot; "+esc(ver):"")+"</footer>"
    +"</div></body></html>";
}
function exportNarrativeHtml(){
  if(!worldState){if(typeof showToast==="function")showToast("No campaign loaded.");return;}
  if(typeof closeAllMenus==="function")closeAllMenus();else{var fm=document.getElementById("file-menu");if(fm)fm.style.display="none";}
  var blob=new Blob([buildNarrativeHtml(worldState)],{type:"text/html"});
  exportToFolder("narrative",blob,buildFilename("narrative"));
}
function saveNarrativeMemento(){
  if(saveNarrativeMemento.pending)return;
  function fail(reason){console.warn("[memento] "+reason);if(typeof showToast==="function")showToast(reason);}
  if(typeof storageAdapter==="undefined"||!storageAdapter.hasToken()){fail("Sign in before saving a story to your account.");return;}
  var ws=typeof worldState!=="undefined"?worldState:null;
  if(!ws||!Array.isArray(ws.transcript)||!ws.transcript.some(function(e){return e&&typeof e.x==="string"&&e.x.trim();})){fail("No recorded story to save yet.");return;}
  if(typeof closeAllMenus==="function")closeAllMenus();
  try{
    var snapshot={title:String(ws.campName||"A Chronicle").slice(0,170)+" — turn "+String(ws.turn||0),campaignName:String(ws.campName||""),characterName:String(ws.character&&ws.character.name||""),sourceTurn:ws.turn||0,html:buildNarrativeHtml(ws)};
    var id="story-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,10);
    saveNarrativeMemento.pending=true;
    if(typeof showToast==="function")showToast("Saving story to your account…");
    storageAdapter.putMemento(id,snapshot,function(err,data){
      saveNarrativeMemento.pending=false;
      if(err||!data||!data.ok){fail("Story save failed: "+(err||"invalid server response")+". Check Home → Mementos before retrying an uncertain save.");return;}
      if(typeof showToast==="function")showToast("Story saved to your account — open Home → Mementos to read it.");
    });
  }catch(e){saveNarrativeMemento.pending=false;fail("Story save failed: "+(e&&e.message||e));}
}
function exportSave(){
  if(!worldState)return;
  document.getElementById("file-menu").style.display="none";
  var fname=buildFilename("save");
  // Check if we've saved this filename before (same turn = likely overwrite)
  var saved=[];try{var sr=localStorage.getItem("tnd_saved_files_v1");if(sr)saved=JSON.parse(sr);}catch(e){}
  var alreadySaved=saved.indexOf(fname)>=0;
  /* Owner call 2026-09-03 (the missing Iron Meridian save): say WHERE the file goes, not just its name.
     A folder restored from a previous session is only a name until Save re-arms it (below). */
  var dest=saveDestination(campaignFolderLabel(_campRootHandle&&_campRootHandle.name,activeCampFolderName())||null,_campFolderPending&&campaignFolderLabel(_campFolderPending.name,worldState&&worldState.campName),!!(typeof window!=="undefined"&&window.showDirectoryPicker),_SUBFOLDERS.save);
  var modal=modalShell("save-confirm-modal",/* #14 */
    "<div style='font-size:15px;color:var(--t0);font-weight:bold;margin-bottom:6px;'>Save Game (local)</div>"
    +"<div style='font-size:11px;color:var(--t2);margin-bottom:16px;'>Turn "+worldState.turn+" &nbsp;·&nbsp; "+worldState.world.location+"</div>"
    +"<div style='font-size:11px;color:var(--t2);margin-bottom:4px;'>Saves to</div>"
    +"<div id='sc-dest' style='font-size:12px;font-family:var(--font-mono);color:"+(dest.kind==="downloads"?"var(--t1)":"var(--acc)")+";margin-bottom:10px;overflow-wrap:anywhere;'>"+escHtml(dest.text)+"</div>"
    +"<div style='font-size:11px;color:var(--t2);margin-bottom:4px;'>File</div>"
    +"<input id='sc-fname' type='text' value='"+fname+"' style='width:100%;font-size:12px;font-family:var(--font-mono);background:var(--bg2);border:1px solid var(--brd);border-radius:var(--r);padding:8px 10px;color:var(--t1);box-sizing:border-box;margin-bottom:"+(alreadySaved?"12":"20")+"px;'/>"
    +(alreadySaved?"<div style='font-size:12px;color:var(--acc);margin-bottom:16px;'>&#9888; A file with this name may already exist in "+escHtml(dest.kind==="downloads"?"your Downloads folder":dest.text.replace(/ \(reconnects on Save\)$/,""))+".</div>":"")
    +"<div style='display:flex;gap:10px;'><button id='sc-cancel' style='flex:1;padding:10px;font-family:var(--font);background:var(--bg2);border:1px solid var(--brd);border-radius:var(--r);color:var(--t1);cursor:pointer;'>Cancel</button>"
    +"<button id='sc-save' style='flex:1;padding:10px;font-family:var(--font);background:var(--acc);border:none;border-radius:var(--r);color:var(--on-acc);font-weight:bold;cursor:pointer;'>Save</button></div>",
    {maxWidth:400,outside:true});
  function getFname(){var el=document.getElementById("sc-fname");return(el&&el.value.trim())||fname;}
  function doSave(){
    var actualFname=getFname();
    // The async server reconcile can REPLACE worldState between modal-open and this click
    // (stale local state adopted the server blob mid-dialog) — the payload below serializes
    // the LIVE state, so a prefilled (unedited) filename must be recomputed from it too, or
    // the file gets the pre-reconcile turn stamp (the t4-name-on-t139-data bug, 2026-07-03).
    if(actualFname===fname)actualFname=buildFilename("save");
    modal.remove();
    inventoryStampWorld(worldState);/* #599 (c2), review 3: a world holding a row is written as SAVE_VER */
    var data=JSON.stringify({worldState:worldState,sessionLog:sessionLog,memory:memory},null,2);
    var blob=new Blob([data],{type:"application/json"});
    /* Re-arm a folder restored from a previous session INSIDE this click (the gesture the permission
       prompt needs) — before this, a post-reload save silently fell to Downloads while the menu still
       showed the folder's name (the missing Iron Meridian save, 2026-09-03). */
    _ensureFolderPerm().then(function(){return exportToFolder("save",blob,actualFname);});
    if(saved.indexOf(actualFname)<0)saved.push(actualFname);
    if(saved.length>100)saved=saved.slice(-100);
    try{localStorage.setItem("tnd_saved_files_v1",JSON.stringify(saved));}catch(e){}
  }
  document.getElementById("sc-cancel").addEventListener("click",function(){modal.remove();});
  document.getElementById("sc-save").addEventListener("click",doSave);
  document.getElementById("sc-fname").addEventListener("keydown",function(e){if(e.key==="Enter")doSave();});
}
// #424: a safety copy of THIS DEVICE's copy of a campaign, written before a confirmed cloud rewind discards its newest
// turns — the live triple for the active campaign, the SLOT triple for any other (the live keys hold a different
// campaign then; exporting them would keep the wrong game). Same .tnd shape as File ▸ Save, same campaign folder
// (with the folder re-armed inside the click gesture, the missing-Iron-Meridian-save lesson). Resolves when a file
// was written somewhere (folder, or the Downloads fallback exportToFolder already toasts); rejects when there is
// nothing readable to export, so the caller refuses the rewind rather than discarding turns it failed to keep.
function exportCampaignCopy(id){
  var isActive=typeof getActiveCampId==="function"&&id===getActiveCampId();
  var ws,sl,mem;
  if(isActive){
    if(!worldState)return Promise.reject(new Error("no live campaign to export"));
    ws=worldState;sl=sessionLog;mem=memory;
  }else{
    var rawWs=store.get(campSlotKey(id,"ws")),rawSl=store.get(campSlotKey(id,"sl")),rawMem=store.get(campSlotKey(id,"mem"));
    if(!rawWs)return Promise.reject(new Error("this device holds no copy of "+campDisplayName(id)));
    try{ws=parseWorldState(rawWs);sl=rawSl==null?[]:JSON.parse(rawSl);mem=rawMem==null?blankMemory():JSON.parse(rawMem);}
    catch(e){return Promise.reject(new Error("this device's copy of "+campDisplayName(id)+" could not be read ("+(e&&e.message)+")"));}
  }
  var fname=buildFilename("save",ws);
  inventoryStampWorld(ws);/* #599 (c2), review 3: a copy holding a row is written as SAVE_VER */
  var blob=new Blob([JSON.stringify({worldState:ws,sessionLog:sl,memory:mem},null,2)],{type:"application/json"});
  return _ensureFolderPerm().then(function(){return exportToFolder("save",blob,fname,isActive?null:id,ws&&ws.campName);});/* #481 F1: a non-active campaign's copy lands in ITS folder */
}
// buildBlueprintFromGame moved to game.js (v1.156) — pure data logic, now headless-testable.
// The Blueprint Designer is a fully EXTERNAL page (blueprint-designer.html, D5 revised
// 2026-07-03) with NO File-menu entry by user preference — open it directly.
function exportBlueprint(){
  if(!worldState||!worldState.character)return;
  document.getElementById("file-menu").style.display="none";
  var bp=buildBlueprintFromGame();
  var connected=storageAdapter.isServerMode();
  var voiceOpts="",vCur=bp.proseAuthor||"",vi,vList=visibleAuthors(AUTHORS,vCur);/* #104: a retired voice is offered only when this blueprint already carries it */
  for(vi=0;vi<vList.length;vi++){voiceOpts+="<option value='"+vList[vi].id+"'"+(vList[vi].id===vCur?" selected":"")+">"+escHtml(vList[vi].nm)+(vList[vi].blurb?" — "+escHtml(vList[vi].blurb):"")+"</option>";}
  // #9 narrator voice — the audio twin of the prose voice. "" ships no opinion, so the player's own
  // narrator survives the import (applyBlueprint's E20 rule). TTS.voices() is the shared catalog.
  var nvOpts="<option value=''>— none (player's own narrator) —</option>",nvCur=bp.narratorVoice||"",nvList=(typeof TTS!=="undefined"&&TTS.voices)?TTS.voices():[],nvi;
  for(nvi=0;nvi<nvList.length;nvi++){nvOpts+="<option value='"+nvList[nvi].id+"'"+(nvList[nvi].id===nvCur?" selected":"")+">"+escHtml(nvList[nvi].label)+"</option>";}
  var modal=modalShell("bp-export-modal",/* #14 */
    "<div style='font-size:15px;color:var(--t0);font-weight:bold;margin-bottom:16px;'>Export as Blueprint</div>"
    +"<div style='font-size:11px;color:var(--t2);margin-bottom:4px;'>Blueprint name</div>"
    +"<input id='bp-export-name' type='text' value='"+bp.name.replace(/'/g,"&#39;")+"' style='width:100%;padding:9px 12px;font-size:14px;font-family:var(--font);background:var(--bg2);border:1px solid var(--brd);border-radius:var(--r);color:var(--t0);box-sizing:border-box;margin-bottom:12px;'/>"
    +"<div style='font-size:11px;color:var(--t2);margin-bottom:4px;'>Prose voice <span style='opacity:0.6;'>(player can override)</span></div>"
    +"<select id='bp-export-voice' style='width:100%;padding:9px 12px;font-size:12px;font-family:var(--font);background:var(--bg2);border:1px solid var(--brd);border-radius:var(--r);color:var(--t0);box-sizing:border-box;margin-bottom:12px;'>"+voiceOpts+"</select>"
    +"<div style='font-size:11px;color:var(--t2);margin-bottom:4px;'>Narrator voice <span style='opacity:0.6;'>(player can override)</span></div>"
    +"<select id='bp-export-nvoice' style='width:100%;padding:9px 12px;font-size:12px;font-family:var(--font);background:var(--bg2);border:1px solid var(--brd);border-radius:var(--r);color:var(--t0);box-sizing:border-box;margin-bottom:12px;'>"+nvOpts+"</select>"
    +"<div style='font-size:11px;color:var(--t2);margin-bottom:16px;'>Acts: "+(bp.acts.length)+" &nbsp;·&nbsp; NPCs: "+bp.npcs.length+" &nbsp;·&nbsp; Locations: "+bp.locations.length+"</div>"
    +"<div style='display:flex;gap:10px;flex-wrap:wrap;'>"
    +"<button id='bp-export-cancel' style='flex:1;min-width:80px;padding:10px;font-family:var(--font);background:var(--bg2);border:1px solid var(--brd);border-radius:var(--r);color:var(--t1);cursor:pointer;'>Cancel</button>"
    +"<button id='bp-export-dl' style='flex:1;min-width:80px;padding:10px;font-family:var(--font);background:var(--bg2);border:1px solid var(--brd);border-radius:var(--r);color:var(--t0);cursor:pointer;'>&#8595; Download</button>"
    +(connected?"<button id='bp-export-cloud' style='flex:1;min-width:80px;padding:10px;font-family:var(--font);background:var(--acc);border:none;border-radius:var(--r);color:var(--on-acc);font-weight:bold;cursor:pointer;'>&#9729; Save to blueprint library</button>":"<button disabled style='flex:1;min-width:80px;padding:10px;font-family:var(--font);background:var(--bg2);border:1px solid var(--brd);border-radius:var(--r);color:var(--t2);cursor:default;opacity:0.5;'>&#9729; Save to blueprint library</button>")
    +"</div>",
    {maxWidth:420,outside:true});
  function getName(){return (document.getElementById("bp-export-name").value||bp.name).trim();}
  function getVoice(){var s=document.getElementById("bp-export-voice");return s?s.value:"";}
  function getNVoice(){var s=document.getElementById("bp-export-nvoice");return s?s.value:"";}
  document.getElementById("bp-export-cancel").addEventListener("click",function(){modal.remove();});
  document.getElementById("bp-export-dl").addEventListener("click",function(){
    bp.name=getName();bp.proseAuthor=getVoice();bp.narratorVoice=getNVoice();
    var data=JSON.stringify(bp,null,2);
    var blob=new Blob([data],{type:"application/json"});
    var fname=(bp.name||"blueprint").replace(/[^a-z0-9_\-\s]/gi,"").replace(/\s+/g,"_").toLowerCase()+".blueprint";
    exportToFolder("save",blob,fname);
    modal.remove();
  });
  if(connected){
    document.getElementById("bp-export-cloud").addEventListener("click",function(){
      bp.name=getName();bp.proseAuthor=getVoice();bp.narratorVoice=getNVoice();
      var btn=document.getElementById("bp-export-cloud");btn.disabled=true;btn.textContent="Saving…";
      storageAdapter.saveBlueprintToLibrary(bp,function(err){
        if(err){showToast("Blueprint save failed: "+err);btn.disabled=false;btn.textContent="☁ Save to blueprint library";}
        else{modal.remove();showToast("Blueprint saved to the blueprint library.");}
      });
    });
  }
}
function importSave(event){
  var file=event.target.files[0];if(!file)return;var reader=new FileReader();
  reader.onload=function(e){try{var data=JSON.parse(e.target.result);
    /* #423: the engine half lives in state.js importSaveData — validation, the outgoing snapshot (E12), the campaign-id
       decision (a foreign id is RE-MINTED so a friend's export can never post the sender's id), the memory carry (D7),
       migrate/heal, the checkpoint holder (D1) and saveAll. This shell keeps the file read and the DOM refresh only, so
       the import path is engine-testable (dev/tests-423-import-ownership.js runs the honest two-account case). */
    importSaveData(data);
    document.getElementById("story-narrative").innerHTML="";document.getElementById("story-tabletalk").innerHTML="";showGame();syncUI();initAbilities();initSpells();addMsg("system","Loaded: "+worldState.character.name+" Turn "+worldState.turn);/* H1: addMsg escapes a system line *//* imported-file name (#22/UA18) */if(typeof initReplaySession==="function")initReplaySession();/* replay the story pane like init()/campLoad do — importSave left it empty (audit E65) */if(worldState.combat){document.getElementById("cpanel").classList.add("active");updateCombat();}}catch(err){showToast("Import failed: "+err.message);}};
  reader.readAsText(file);event.target.value="";
}
