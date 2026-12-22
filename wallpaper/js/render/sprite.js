// Small sprite helpers on top of pixelfx frames. A "scratch" is an ordinary pixelfx frame in a fighter's or prop's
// local space; blit() copies it into the stage frame with a facing flip, an ambient tint (day and night), a hit flash,
// a status skin and a dithered or blended fade. Sprites cut out of a scratch can be thrown around as rigid bodies.

import { createFrame, clearFrame } from "../../../src/core/index.js";

// the same 4x4 ordered dither pixelfx fades with, so sprites dissolve like effects do
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/** A local-space scratch frame: w x h with the origin (feet) at (ax, ay) inside it. */
export function createScratch(w = 144, h = 120, ax = 72, ay = 100) {
  return createFrame(w, h, -ax, -ay);
}
export const clearScratch = clearFrame;

const NO_TINT = [1, 1, 1];

/** Multiply a color by a tint [r, g, b] (each about 0..1.3), keeping its alpha. */
export function tintColor(c, t) {
  const r = Math.min(255, (c & 255) * t[0]) | 0, g = Math.min(255, ((c >>> 8) & 255) * t[1]) | 0, b = Math.min(255, ((c >>> 16) & 255) * t[2]) | 0;
  return ((c >>> 24) << 24) | (b << 16) | (g << 8) | r;
}

function over(dst, i, c, a) {
  // translucent color over what's there, keeping the result's own alpha (pixelfx composites it over the background)
  const d = dst[i], da = (d >>> 24) / 255, oa = a + da * (1 - a);
  if (oa <= 0.003) return;
  const k = a / oa, j = 1 - k;
  const r = ((c & 255) * k + (d & 255) * j) & 255, g = (((c >>> 8) & 255) * k + ((d >>> 8) & 255) * j) & 255, b = (((c >>> 16) & 255) * k + ((d >>> 16) & 255) * j) & 255;
  dst[i] = (((oa * 255) & 255) << 24) | (b << 16) | (g << 8) | r;
}

/**
 * Copy a scratch frame into the stage frame with its local origin at world (wx, wy).
 * o: { flip, tint: [r, g, b], flash: 0..1 (towards white), skin: [color, amount], alpha: 0..1,
 *      blend: true for a true cross-fade instead of dither, light: strength of the scratch's light, sy: vertical squash }.
 */
export function blit(dst, src, wx, wy, o = {}) {
  const flip = !!o.flip, tint = o.tint ?? NO_TINT, flash = o.flash ?? 0, alpha = o.alpha ?? 1, lightK = o.light ?? 1;
  if (alpha <= 0.004) return;
  const skin = o.skin ?? null, sk = skin ? skin[1] : 0, sc = skin ? skin[0] : 0;
  const tr = tint[0], tg = tint[1], tb = tint[2], W = dst.w, H = dst.h, C = dst.color, L = dst.light;
  const X0 = Math.round(wx) - dst.ox, Y0 = Math.round(wy) - dst.oy, sw = src.w, sh = src.h, SC = src.color, SL = src.light;
  const sy = o.sy ?? 1, squash = sy !== 1;
  for (let y = 0; y < sh; y++) {
    const ly = y + src.oy, py = Y0 + (squash ? Math.round(ly * sy) : ly);
    if (py < 0 || py >= H) continue;
    const row = y * sw, drow = py * W, by = (py & 3) << 2;
    for (let x = 0; x < sw; x++) {
      const c = SC[row + x], l = SL[row + x] & 0xffffff;
      if (!c && !l) continue;
      const lx = x + src.ox, px = X0 + (flip ? -lx - 1 : lx);
      if (px < 0 || px >= W) continue;
      const i = drow + px;
      if (c) {
        let r = c & 255, g = (c >>> 8) & 255, b = (c >>> 16) & 255;
        if (sk) {
          r += ((sc & 255) - r) * sk; g += (((sc >>> 8) & 255) - g) * sk; b += (((sc >>> 16) & 255) - b) * sk;
        }
        r *= tr; g *= tg; b *= tb;
        if (flash > 0) { r += (255 - r) * flash; g += (255 - g) * flash; b += (255 - b) * flash; }
        const out = (255 << 24) | ((b > 255 ? 255 : b | 0) << 16) | ((g > 255 ? 255 : g | 0) << 8) | (r > 255 ? 255 : r | 0);
        const ca = ((c >>> 24) / 255) * alpha;
        if (ca >= 0.996) C[i] = out;
        else if (o.blend || (c >>> 24) < 255) over(C, i, out, ca);
        else if (ca > BAYER[by | (px & 3)]) C[i] = out;
      }
      if (l && lightK > 0) {
        const k = lightK * alpha, d = L[i];
        const r = Math.min(255, (d & 255) + (l & 255) * k) | 0, g = Math.min(255, ((d >>> 8) & 255) + ((l >>> 8) & 255) * k) | 0, b = Math.min(255, ((d >>> 16) & 255) + ((l >>> 16) & 255) * k) | 0;
        L[i] = (255 << 24) | (b << 16) | (g << 8) | r;
      }
    }
  }
}

/**
 * Cut the drawn part of a scratch out as a sprite: { w, h, px (colors), ax, ay } where (ax, ay) is where the scratch's
 * origin sits inside the sprite. Returns null if the scratch is empty.
 */
export function capture(src) {
  let x0 = src.w, y0 = src.h, x1 = -1, y1 = -1;
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++)
      if (src.color[y * src.w + x] >>> 24 > 96) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, px = new Uint32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = src.color[(y + y0) * src.w + x + x0];
      px[y * w + x] = c >>> 24 > 96 ? (c | 0xff000000) >>> 0 : 0;
    }
  return { w, h, px, ax: -src.ox - x0, ay: -src.oy - y0 };
}

/** A sprite's silhouette and colors in the shape pixelfx actor effects expect (o.actor), feet at (0, 0). */
export function actorOf(sprite) {
  const { w, h, px } = sprite, data = new Uint8Array(w * h);
  for (let i = 0; i < data.length; i++) data[i] = px[i] ? 1 : 0;
  const x = -sprite.ax, y = -sprite.ay;
  return { mask: { w, h, data }, pixels: px, x, y, w, h, k: 2, head: [0, y], chest: [0, Math.round(y * 0.68)] };
}

/**
 * Draw a sprite turned by `angle` (radians, clockwise on screen) about its pivot (sprite.ax, sprite.ay unless o.px, o.py),
 * with the pivot at world (wx, wy). Nearest-neighbour: at 0, 90, 180 and 270 degrees it is exact.
 * o: { flip, tint, alpha, blend, shade (0..1 darken towards o.shadeTo), gray (0..1 drain the colour) }.
 */
export function blitRot(dst, sp, wx, wy, angle, o = {}) {
  const alpha = o.alpha ?? 1;
  if (alpha <= 0.004) return;
  const tint = o.tint ?? NO_TINT, flip = !!o.flip, pvx = o.px ?? sp.ax, pvy = o.py ?? sp.ay;
  const cs = Math.cos(angle), sn = Math.sin(angle), W = dst.w, H = dst.h, C = dst.color;
  const reach = Math.ceil(Math.hypot(Math.max(pvx, sp.w - pvx), Math.max(pvy, sp.h - pvy))) + 1;
  const cx = wx - dst.ox, cy = wy - dst.oy;
  const x0 = Math.max(0, Math.floor(cx - reach)), x1 = Math.min(W - 1, Math.ceil(cx + reach));
  const y0 = Math.max(0, Math.floor(cy - reach)), y1 = Math.min(H - 1, Math.ceil(cy + reach));
  const shade = o.shade ?? 0, st = o.shadeTo ?? 0xff201420, gray = o.gray ?? 0;
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy, by = (y & 3) << 2;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      // inverse rotation back into the sprite
      let u = dx * cs + dy * sn, v = -dx * sn + dy * cs;
      if (flip) u = -u;
      const sx = Math.floor(u + pvx), sy = Math.floor(v + pvy);
      if (sx < 0 || sy < 0 || sx >= sp.w || sy >= sp.h) continue;
      const c = sp.px[sy * sp.w + sx];
      if (!c) continue;
      let r = c & 255, g = (c >>> 8) & 255, b = (c >>> 16) & 255;
      if (gray > 0) { const l = r * 0.3 + g * 0.59 + b * 0.11; r += (l - r) * gray; g += (l - g) * gray; b += (l - b) * gray; }
      if (shade > 0) { r += ((st & 255) - r) * shade; g += (((st >>> 8) & 255) - g) * shade; b += (((st >>> 16) & 255) - b) * shade; }
      r *= tint[0]; g *= tint[1]; b *= tint[2];
      const out = (255 << 24) | ((b > 255 ? 255 : b | 0) << 16) | ((g > 255 ? 255 : g | 0) << 8) | (r > 255 ? 255 : r | 0);
      const i = y * W + x;
      if (alpha >= 0.996) C[i] = out;
      else if (o.blend) over(C, i, out, alpha);
      else if (alpha > BAYER[by | (x & 3)]) C[i] = out;
    }
  }
}

/** Draw a sprite upright with its pivot at (wx, wy), bent sideways row by row: sway(rowFromBase 0..1) gives px of shear. */
export function blitSway(dst, sp, wx, wy, o = {}) {
  const alpha = o.alpha ?? 1;
  if (alpha <= 0.004) return;
  const tint = o.tint ?? NO_TINT, W = dst.w, H = dst.h, C = dst.color, sway = o.sway ?? null, flash = o.flash ?? 0;
  const X0 = Math.round(wx) - sp.ax - dst.ox, Y0 = Math.round(wy) - sp.ay - dst.oy, top = o.top ?? 0, bottom = o.bottom ?? sp.h;
  for (let y = top; y < bottom; y++) {
    const py = Y0 + y;
    if (py < 0 || py >= H) continue;
    const sh = sway ? Math.round(sway((sp.ay - y) / Math.max(1, sp.ay))) : 0, by = (py & 3) << 2;
    for (let x = 0; x < sp.w; x++) {
      const c = sp.px[y * sp.w + x];
      if (!c) continue;
      const px = X0 + x + sh;
      if (px < 0 || px >= W) continue;
      let r = (c & 255) * tint[0], g = ((c >>> 8) & 255) * tint[1], b = ((c >>> 16) & 255) * tint[2];
      if (flash > 0) { r += (255 - r) * flash; g += (255 - g) * flash; b += (255 - b) * flash; }
      const out = (255 << 24) | ((b > 255 ? 255 : b | 0) << 16) | ((g > 255 ? 255 : g | 0) << 8) | (r > 255 ? 255 : r | 0);
      const i = py * W + px;
      if (alpha >= 0.996) C[i] = out;
      else if (o.blend) over(C, i, out, alpha);
      else if (alpha > BAYER[by | (px & 3)]) C[i] = out;
    }
  }
}

/** The ink line: every empty pixel that touches a drawn one becomes `ink` (within the box x0..x1, y0..y1 if given). */
export function inkOutline(scr, ink = 0xff1f1015) {
  const { w, h, color: C } = scr, add = [];
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (C[i]) continue;
      if ((C[i - 1] >>> 24) === 255 || (C[i + 1] >>> 24) === 255 || (C[i - w] >>> 24) === 255 || (C[i + w] >>> 24) === 255) add.push(i);
    }
  for (const i of add) C[i] = ink;
}
