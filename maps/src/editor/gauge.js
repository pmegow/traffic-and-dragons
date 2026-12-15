// editor/gauge.js — THE GAUGE (TODO row 24): how long the view REALLY takes to draw, shown beside the zoom.
// Why not the clock round the drawing itself: a canvas only WRITES DOWN what it is told to draw and paints it later,
// off the script's clock — a screen full of forest read 18 ms that way and took 46 (measured, v0.57.0). So the view
// is drawn once more, on a canvas made for the purpose, and ONE PIXEL IS READ BACK: the browser cannot answer until
// all of it is painted, and the time to the answer is the whole of the work. A new canvas every time: one that has
// been read from is moved off the graphics card by some browsers, and would then time a drawing the map never gets.
// It is taken when the view has come to REST (nothing drawn for a moment), so it costs one unseen frame a stop.
const REST_MS = 400;

// draw(ctx, canvas): draw the view on it, as a frame does. → { ms: all of it, script: the part that is script }
export function timeDrawing(draw, width, height, runs = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillRect(0, 0, 1, 1);   // the canvas is made ready before the clock starts
  const t = performance.now();
  for (let i = 0; i < runs; i++) draw(ctx, canvas);
  const script = performance.now() - t;
  ctx.getImageData(0, 0, 1, 1);
  const ms = performance.now() - t;
  canvas.width = canvas.height = 0;   // its memory back at once
  return { ms: ms / runs, script: script / runs };
}

const whole = ms => ms < 10 ? ms.toFixed(1) : String(Math.round(ms));
export const gaugeText = r => whole(r.ms) + " ms";
export const gaugeTitle = r => "Drawing this view takes about " + whole(r.ms) + " ms (" + whole(r.script) + " of script, " + whole(Math.max(0, r.ms - r.script))
  + " of painting): " + (r.ms > 0 ? Math.min(999, Math.round(1000 / r.ms)) : 999) + " frames a second at the most. Measured each time the view comes to rest.";

// el: where it is shown; draw, size(): as timeDrawing's, size() → { width, height } in canvas pixels.
// → { touched(): the map was drawn — measure once it rests; measure(runs): now, → the numbers;
//     last: the numbers of the view AS IT IS, or null while it has not been measured }
export function createGauge(el, draw, size) {
  let timer = null;
  const gauge = {
    last: null,
    measure(runs) {
      clearTimeout(timer);
      const { width, height } = size();
      gauge.last = timeDrawing(draw, width, height, runs);
      el.textContent = gaugeText(gauge.last); el.title = gaugeTitle(gauge.last);
      return gauge.last;
    },
    touched() { gauge.last = null; clearTimeout(timer); timer = setTimeout(() => gauge.measure(), REST_MS); }
  };
  return gauge;
}
