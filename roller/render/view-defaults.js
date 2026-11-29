// render/view-defaults.js — DiceView's defaults as data (no three.js, so node tests them and the
// toy reads its opening controls from them: one source of truth for how a view starts).

export const VIEW_DEFAULTS = {
  transparent: false,
  sketchPostprocess: false, // opt-in prototype: screen-space drawing for owned dice/effects
  // A partial TRAY_DEFAULTS (src/roll.js), merged over by a host's own tray option. The view opens on
  // stone at scale 1 (13 × 8.5 cm); the core's own roll() default stays felt at 1.2
  // (15.6 × 10.2 cm). Explicit width and depth are metres, independent of scale.
  tray: { surface: 'stone', walls: 'stone', scale: 1 },
  // finish: a FINISHES key; font: a NUMERAL_FONTS key. Owner 2026-10-24: violet glass, white sans numerals.
  dieStyle: { body: '#8a49a2', ink: '#ffffff', finish: 'glass', font: 'sans', classicD6: false, largeNumbers: true },
  dimOthers: 0.82,                           // by the end, the faces not showing the result have darkened to this (1 = off)
  speed: 1,                                  // playback speed, a multiplier of pace
  pace: 0.3,                                 // 1× plays at 0.3 of real time: 2 cm dice at full speed are too quick to follow
                                             // (owner 2026-10-24: first half speed, then 0.6 of that made the new 1×)
  environment: 0.36,                         // the room reflection's strength (the lights carry the scene)
  zoom: 1,                                  // opening/reset camera distance as a multiple of the tray fit
  // The lens: the camera's vertical field of view in degrees (VIEW_FOV_MIN … VIEW_FOV_MAX). The camera stands where the
  // tray fits that lens, so a narrower lens stands farther back and draws the same frame flatter: a die near the
  // frame's edge is stretched less (row 108, a host's wide stage). Fixed for a view's life.
  fov: 30,
  tilt: 55,                                  // camera elevation in degrees (90 = straight down)
  // How low and how high view.orbit() may take the camera (degrees; straight down, 90, would leave it
  // no 'up'), and how near and far view.zoom() may take it, as a multiple of the distance that fits the tray.
  // minHeight (m): the camera never comes lower than this above the floor, so zooming in at a low
  // angle cannot put it level with the dice (about 2 cm tall).
  orbit: { minPitch: 15, maxPitch: 88, minZoom: 0.35, maxZoom: 2.5, minHeight: 0.04 },
  resetSeconds: 0.35,                        // how long view.resetCamera() takes to ease the camera home
  pixelRatio: Math.min(globalThis.devicePixelRatio || 1, 2),
  // THE SUPERSAMPLE (owner 2026-10-29, row 60: the beaded edge): on a desktop every frame is drawn at a higher pixel
  // ratio — 2×, or 1.5× where 2× would not fit the pixel budget — and the browser draws it down, four samples a pixel,
  // so a die's edges are lines, not dots; a touch device draws at 1× (render/supersample.js; supersampleBudget
  // overrides the budget, in pixels). A GPU that cannot keep 45 frames a second steps down a rung for the view's life.
  supersample: true,
  // Refraction and far faces use a quarter-area buffer; front faces and ink keep the main canvas resolution.
  transmissionResolutionScale: 0.5,
  // Soft shadows (owner 2026-10-25: "a little intense ... blur them" if it costs little). three.js's PCF
  // takes 5 filtered samples whatever the radius, so the blur is free; a 1024 map at radius 12 is
  // twice 2048-at-6's softness in texels and four times wider on the floor, with a quarter of the
  // shadow pixels to draw — cheaper on a phone, not dearer. No grain at 3× magnification.
  shadowMapSize: 1024,
  shadowRadius: 12,   // texels of PCF blur
};

/**
 * A view's options: the defaults with a host's options over them. A default that is an object (the
 * tray, the die style, the orbit limits) is merged key by key, so a host that sets one key keeps
 * the rest — a host's tray { width, depth } still rolls on the default stone.
 */
export const VIEW_FOV_MIN = 8, VIEW_FOV_MAX = 60;

/** A view's lens in degrees, or a thrown reason: a lens outside the range would put the camera past its far plane or among the dice. */
export function viewFov(fov) {
  if (typeof fov !== 'number' || !(fov >= VIEW_FOV_MIN && fov <= VIEW_FOV_MAX)) throw new Error('DiceView: fov must be a number of degrees from ' + VIEW_FOV_MIN + ' to ' + VIEW_FOV_MAX + ' (got ' + fov + ')');
  return fov;
}

export function viewOptions(options = {}) {
  const o = { ...VIEW_DEFAULTS, ...options };
  for (const [k, d] of Object.entries(VIEW_DEFAULTS)) {
    if (d && typeof d === 'object') o[k] = { ...d, ...(options[k] || {}) };
  }
  return o;
}
