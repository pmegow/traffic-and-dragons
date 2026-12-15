// editor/prefs.js — WHAT THE EDITOR REMEMBERS between visits, in this browser: a switch as it was left (Animate).
// Never in the map — a map looks the same whoever opens it. One entry of storage holds them all.
// A browser may keep nothing (private windows, a file opened from disk in some browsers, a full store): that is SAID
// (warn), and the setting holds for this visit.
const KEY = "tnd_maps2_prefs_v1";

// storageOf: () => the browser's localStorage (asking for it can itself be refused, so it is asked for here)
export function createPrefs(storageOf, warn) {
  let all = {}, storage = null;
  try { storage = storageOf(); }
  catch (e) { warn("This browser does not keep settings between visits (" + e.message + "): they are as they were made, each time."); }
  if (storage) {
    try { const read = JSON.parse(storage.getItem(KEY) || "{}"); if (read && typeof read === "object") all = read; }
    catch (e) { warn("The settings kept in this browser could not be read (" + e.message + "): they start afresh."); }
  }
  return {
    get: (name, fallback) => Object.prototype.hasOwnProperty.call(all, name) ? all[name] : fallback,
    set(name, value) {
      all[name] = value;
      if (!storage) return;
      try { storage.setItem(KEY, JSON.stringify(all)); }
      catch (e) { warn("This setting could not be kept for the next visit (" + e.message + ")."); }
    }
  };
}
