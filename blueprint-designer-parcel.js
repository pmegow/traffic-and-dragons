// blueprint-designer-parcel.js - A PARCEL: something large that one page of this site hands to another on the same device
// (#810, owner 2026-11-30: "Could not pass the blueprint to the designer (storage full?)"). Portable: it names the
// browser's IndexedDB and nothing else.
//
// WHY IT EXISTS. The Home shelf handed a whole blueprint to the Designer through localStorage. That store holds about
// five million characters for the whole site, and the campaigns' saves live in it; a blueprint with its portraits is one
// and a half to three million by itself (The Silence Between Leaves: 1.46 MB with 25 portraits). So the hand-off failed
// whenever the saves had taken the room, and said only "storage full?". IndexedDB has room for it: its allowance is a
// share of the disk, not five megabytes.
//
//   var parcels = BlueprintParcel.create();
//   parcels.put(slot, value)      a Promise: the value is stored under the slot, whole, or the Promise is rejected with
//                                 the store's own reason. Nothing is half written.
//   parcels.get(slot)             a Promise of the value, or null when the slot is empty
//   parcels.remove(slot, at)      a Promise: the slot is emptied, but only while it still holds the parcel that was read
//                                 (the same `at`); a newer parcel put meanwhile is kept. With no `at` it is emptied.
// A parcel is plain data. One slot holds one parcel: a second put replaces the first.
var BlueprintParcel=(function(){
  "use strict";
  var DATABASE="tnd_parcels_v1",STORE="parcels",OPEN_MS=6000;
  function open(idb){
    return new Promise(function(resolve,reject){
      var done=false,request=null,timer=null;
      function fail(e){if(done)return;done=true;if(timer!==null)clearTimeout(timer);reject(e);}
      if(!idb){reject(new Error("this browser has no IndexedDB storage"));return;}
      timer=setTimeout(function(){fail(new Error("opening the parcel store timed out"));},OPEN_MS);
      try{request=idb.open(DATABASE,1);}catch(e){fail(e);return;}
      request.onupgradeneeded=function(){if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE);};
      request.onerror=function(){fail(request.error||new Error("the parcel store could not be opened"));};
      request.onblocked=function(){fail(new Error("another tab is blocking the parcel store"));};
      request.onsuccess=function(){if(done){request.result.close();return;}done=true;clearTimeout(timer);resolve(request.result);};
    });
  }
  /* one transaction: `work(store, answer)` queues its requests; the Promise settles when the transaction has */
  function run(idb,mode,work){
    return open(idb).then(function(db){
      return new Promise(function(resolve,reject){
        var tx,out=null,failure=null;
        function close(){try{db.close();}catch(e){/* a database that is already closed is closed */}}
        try{tx=db.transaction(STORE,mode);}catch(e){close();reject(e);return;}
        tx.oncomplete=function(){close();resolve(out);};
        tx.onabort=function(){close();reject(failure||tx.error||new Error("the parcel store refused the request"));};
        try{work(tx.objectStore(STORE),function(v){out=v;});}
        catch(e){failure=e;try{tx.abort();}catch(x){close();reject(e);}}
      });
    });
  }
  function create(options){
    var idb=(options&&Object.prototype.hasOwnProperty.call(options,"indexedDB"))?options.indexedDB:(typeof indexedDB!=="undefined"?indexedDB:null);
    function slotOk(slot){return typeof slot==="string"&&slot.length>0;}
    return {
      put:function(slot,value){
        if(!slotOk(slot))return Promise.reject(new Error("a parcel needs a slot"));
        return run(idb,"readwrite",function(store){store.put(value,slot);});
      },
      get:function(slot){
        if(!slotOk(slot))return Promise.reject(new Error("a parcel needs a slot"));
        return run(idb,"readonly",function(store,answer){var r=store.get(slot);r.onsuccess=function(){answer(r.result===undefined?null:r.result);};});
      },
      remove:function(slot,at){
        if(!slotOk(slot))return Promise.reject(new Error("a parcel needs a slot"));
        return run(idb,"readwrite",function(store,answer){
          var r=store.get(slot);
          r.onsuccess=function(){var v=r.result;if(v!==undefined&&(at===undefined||(v&&v.at===at))){store.delete(slot);answer(true);}else answer(false);};
        });
      }
    };
  }
  return {create:create,database:DATABASE,store:STORE};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=BlueprintParcel;
