// editor/pace.js — THE PACE of an animated map (core/motion.js): how long to wait before its next moment is drawn.
// While animation is on and something in view moves, the map is drawn again and again — at most `fps` times a second,
// and never taking more than `share` of the time, so a screen full of forest sways slowly rather than freezing the
// editor. 12 a second (it was 24; TODO row 24): a tree's sway takes seconds and a flame's wave more than one, so the
// drawings between showed next to nothing new — and each of them is the whole map drawn again.
export const ANIM = { fps: 12, share: 0.35 };

// clock: the ms the drawing just made took by the clock round it — time that has passed already.
// cost:  the ms a drawing REALLY takes: the gauge's figure (editor/gauge.js) once the view has been measured. The clock
//        leaves the painting out (18 ms of a 46 ms frame), and a share reckoned from it was most of the time.
// → the ms to wait from now.
export function pauseOf(clock, cost = clock) {
  const real = Math.max(clock, cost);
  return Math.max(1000 / ANIM.fps, real / ANIM.share) - clock;
}
