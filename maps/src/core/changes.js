// core/changes.js — HOW MANY TIMES a campaign has been changed. Every change to a document goes through one door
// (core/ops.js: applyOp — undo, redo and the taking-back of a refused batch too), and the door counts. So what is
// kept about a campaign from one question to the next (core/spatial.js: what is near) knows in one look whether it
// is still true, without walking the campaign to find out. Not stored: a count of this sitting.
const COUNT = new WeakMap(), TREE = new WeakMap();
export const touch = doc => { COUNT.set(doc, (COUNT.get(doc) || 0) + 1); };
export const changesOf = doc => COUNT.get(doc) || 0;
export const touchTree = doc => { TREE.set(doc, (TREE.get(doc) || 0) + 1); };
export const treeChangesOf = doc => TREE.get(doc) || 0;
