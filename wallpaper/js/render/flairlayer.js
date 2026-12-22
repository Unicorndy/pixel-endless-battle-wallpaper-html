// Whole-screen pixelfx effects (the weather loops, the screen transitions, the impact frame) are written for a canvas
// of their own, 320 x 180. Each is drawn into a frame of that size and laid over the picture, stretched to whatever
// size the screen is and faded by the layer's alpha: behind the scenery ("back": the sky's weather) or over the fight
// ("over": a transition while a gate opens or is sealed; a death plays none).
//
// Some of these loops shade every pixel and cost more than a frame can spare, so in the running app (opts.adaptive) a
// layer is redrawn only as often as its own cost allows (never more than `budget` of real time goes on it) and the last
// picture is reused in between. Without that option the pace is steady and nothing is measured: the same world, drawn
// at the same moments, is always the same picture (the tests compare two renderers frame by frame).
// Nothing is redrawn while the wallpaper is paused. Transitions and the impact frame are left out when the viewer
// has asked for less motion or no flashes.

import { createFrame, clearFrame, clamp } from "../../../src/core/index.js";

const caches = new WeakMap();
const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
const BUDGET = { back: 0.12, over: 0.6 }; // the share of real time a layer's own drawing may take
const SLOWEST = 0.4, FASTEST = 1 / 30; // seconds between redraws
const STEADY = { back: 1 / 12, over: 1 / 30 }; // and between redraws when the pace is not measured

function cacheFor(s) {
  let c = caches.get(s);
  if (!c) {
    const [w, h] = s.mod.meta.size, [ox, oy] = s.mod.meta.origin;
    caches.set(s, (c = { frame: createFrame(w, h, -ox, -oy), since: Infinity, every: FASTEST, cost: 0, drawn: 0 }));
  }
  return c;
}

/**
 * Draw the showcase's screen layers of one kind into the renderer's frame. dt: real seconds since the last picture.
 * k: how much of them shows (the sky's layer fades with the field when a gate opens). Returns how many were drawn.
 */
export function drawScreens(R, where, dt, k = 1) {
  const screens = R.world.flair?.screens;
  if (!screens?.length) return 0;
  if (where === "over" && (R.opts.reducedMotion || !R.opts.flashes)) return 0;
  let n = 0;
  for (const s of screens) {
    if (s.where !== where || s.alpha <= 0.01) continue;
    const c = cacheFor(s);
    c.since += dt;
    if (c.since >= c.every) {
      const t0 = now();
      clearFrame(c.frame);
      s.inst.draw(c.frame);
      c.cost = c.drawn++ ? c.cost * 0.7 + (now() - t0) * 0.3 : now() - t0;
      c.every = R.opts.adaptive ? clamp(c.cost / 1000 / (R.opts.screenBudget ?? BUDGET[where]), FASTEST, SLOWEST) : STEADY[where];
      c.since = 0;
    }
    stretch(R, c.frame, s.alpha * k);
    n++;
  }
  return n;
}

// lay src over the whole of the renderer's frame: colour by alpha ("over"), light added
function stretch(R, src, alpha) {
  const dst = R.frame, fw = dst.w, fh = dst.h, sw = src.w, sh = src.h;
  let map = R.screenMap;
  if (!map || map.fw !== fw || map.fh !== fh || map.sw !== sw || map.sh !== sh) {
    map = R.screenMap = { fw, fh, sw, sh, xs: Int32Array.from({ length: fw }, (_, x) => Math.min(sw - 1, Math.floor((x * sw) / fw))), ys: Int32Array.from({ length: fh }, (_, y) => Math.min(sh - 1, Math.floor((y * sh) / fh)) * sw) };
  }
  const DC = dst.color, DL = dst.light, SC = src.color, SL = src.light, xs = map.xs, ys = map.ys, a = clamp(alpha);
  for (let y = 0; y < fh; y++) {
    const row = y * fw, srow = ys[y];
    for (let x = 0; x < fw; x++) {
      const si = srow + xs[x], sc = SC[si], l = SL[si] & 0xffffff;
      if (!(sc >>> 24) && !l) continue;
      const di = row + x;
      if (sc >>> 24) {
        const k = ((sc >>> 24) / 255) * a, d = DC[di], da = (d >>> 24) / 255, oa = k + da * (1 - k), q = k / oa, j = 1 - q;
        DC[di] = (((oa * 255) & 255) << 24) | ((((sc >>> 16) & 255) * q + ((d >>> 16) & 255) * j) & 255) << 16 | ((((sc >>> 8) & 255) * q + ((d >>> 8) & 255) * j) & 255) << 8 | (((sc & 255) * q + (d & 255) * j) & 255);
      }
      if (l) {
        const d = DL[di];
        DL[di] = (255 << 24) | (Math.min(255, ((d >>> 16) & 255) + ((l >>> 16) & 255) * a) << 16) | (Math.min(255, ((d >>> 8) & 255) + ((l >>> 8) & 255) * a) << 8) | Math.min(255, (d & 255) + (l & 255) * a);
      }
    }
  }
}
