// core/shape.js — A KEPT SHAPE: many closed outlines that are THE SAME EVERY FRAME (the stones of a tile of cobbles,
// the buildings of a block of a town), packed small, for a painter to make a path of ONCE (its `kept`) and lay down
// moved and scaled wherever the camera is. Whoever makes one keeps the object: the painter knows it by being that
// object, and keeps its path as long as the object lives.
//   { at: [x, y], coords: Float32Array, sizes: Uint16Array }
//   at:     a spot of its own on the map, metres — its points are counted FROM it, so they are small numbers and
//           lose nothing in 32 bits however far from the middle of the map the shape lies
//   coords: x, y, x, y … of every outline in turn, metres from `at`
//   sizes:  how many points each outline has
// WHY THEY ARE SMALL (TODO row 24, measured in the app's browser pane): a path's cost grows much faster than its
// size. Every stone on a screen as ONE path a tone took 3.4 s a frame; the same stones as paths of a 16 m tile, 10 ms.
// No DOM.

// polys: [[[x, y] …] …] in metres, as they lie on the map
export function keptShape(at, polys) {
  let n = 0;
  for (const pts of polys) n += pts.length;
  const coords = new Float32Array(n * 2), sizes = new Uint16Array(polys.length);
  let k = 0;
  polys.forEach((pts, i) => { sizes[i] = pts.length; for (const p of pts) { coords[k++] = p[0] - at[0]; coords[k++] = p[1] - at[1]; } });
  return { at: [at[0], at[1]], coords, sizes };
}

// its outlines again, as they lie on the map: [[[x, y] …] …]
export function outlinesOf(shape) {
  const out = [];
  let k = 0;
  for (const n of shape.sizes) { const pts = []; for (let i = 0; i < n; i++, k += 2) pts.push([shape.at[0] + shape.coords[k], shape.at[1] + shape.coords[k + 1]]); out.push(pts); }
  return out;
}
