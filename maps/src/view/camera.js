// view/camera.js — where the screen is on the plane. World units are METRES; ppm is screen pixels per metre.
// cam: { x, y, ppm } — (x, y) is the world point at the middle of the screen. size: { w, h } in CSS pixels.
export const MIN_PPM = 2e-5;   // a pixel is 50 km: a continent on a phone
export const MAX_PPM = 400;    // a pixel is 2.5 mm: the grain of a table

export const createCamera = () => ({ x: 0, y: 0, ppm: 0.02 });
export const toScreen = (cam, size, x, y) => [(x - cam.x) * cam.ppm + size.w / 2, (y - cam.y) * cam.ppm + size.h / 2];
export const toWorld = (cam, size, sx, sy) => [cam.x + (sx - size.w / 2) / cam.ppm, cam.y + (sy - size.h / 2) / cam.ppm];
export function viewBox(cam, size) { const hw = size.w / 2 / cam.ppm, hh = size.h / 2 / cam.ppm; return [cam.x - hw, cam.y - hh, cam.x + hw, cam.y + hh]; }

// zoom by `factor` keeping the world point under the screen point (sx, sy) where it is
export function zoomAt(cam, size, sx, sy, factor) {
  const [wx, wy] = toWorld(cam, size, sx, sy);
  cam.ppm = Math.max(MIN_PPM, Math.min(MAX_PPM, cam.ppm * factor));
  cam.x = wx - (sx - size.w / 2) / cam.ppm; cam.y = wy - (sy - size.h / 2) / cam.ppm;
}
export function fitBox(cam, size, box, pad = 0.12) {
  const w = Math.max(box[2] - box[0], 1e-6), h = Math.max(box[3] - box[1], 1e-6);
  cam.x = (box[0] + box[2]) / 2; cam.y = (box[1] + box[3]) / 2;
  cam.ppm = Math.max(MIN_PPM, Math.min(MAX_PPM, Math.min(size.w / w, size.h / h) * (1 - pad * 2)));
}

// The zoom as a person reads it off the scale legend: pixels to a metre, to three figures ("0.111 px/m"), so a zoom can
// be named — "it changes between 0.8 and 0.7". Never in the 2e-5 form.
export function zoomText(cam) {
  const digits = Math.max(0, 2 - Math.floor(Math.log10(cam.ppm)));
  return cam.ppm.toFixed(Math.min(digits, 20)) + " px/m";
}

// a round length for a scale bar about `px` pixels long: { metres, px, text }
export function scaleBar(cam, px = 120) {
  const raw = px / cam.ppm, pow = Math.pow(10, Math.floor(Math.log10(raw))), metres = [5, 2, 1].map(m => m * pow).find(m => m <= raw);
  const text = metres >= 1000 ? metres / 1000 + " km" : metres >= 1 ? metres + " m" : Math.round(metres * 100) + " cm";
  return { metres, px: metres * cam.ppm, text };
}
