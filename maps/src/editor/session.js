// editor/session.js — the SESSION kept in the browser (IndexedDB), so a reload picks up where the work was: the
// document as it stood, the file it belongs to, and the view. It is a working copy, not the save: the campaign file
// on disk is still what Save and autosave write.
//   { text, handle, name, dirty, cam, at }
const DB = "tnd-maps2", STORE = "session", KEY = "current";

function open() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("this browser has no IndexedDB"));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB could not be opened"));
  });
}
async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode), req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error || req.error || new Error("the session could not be written"));
    });
  } finally { db.close(); }
}
export const loadSession = () => run("readonly", s => s.get(KEY)).then(v => v || null);
export const saveSession = value => run("readwrite", s => s.put(value, KEY));
