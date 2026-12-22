// Small shared helpers: maths, seeded randomness, colours, formatting. No DOM, no renderer.

export const TAU = Math.PI * 2;
export const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const sum = (list, fn) => { let s = 0; for (const x of list) s += fn(x); return s; };

/** Seeded randomness whose whole state is one integer, so it can be saved and restored. */
export class Rng {
  constructor(seed = 1) { this.s = seed >>> 0 || 1; }
  next() { let t = (this.s = (this.s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  chance(p) { return this.next() < p; }
  pick(list) { return list[Math.floor(this.next() * list.length)]; }
  /** Pick by weight: weight(x) defaults to x.w ?? 1. */
  weighted(list, weight = (x) => x.w ?? 1) {
    let total = 0; for (const x of list) total += Math.max(0, weight(x));
    let r = this.next() * total;
    for (const x of list) { r -= Math.max(0, weight(x)); if (r <= 0) return x; }
    return list[list.length - 1];
  }
}

/** Stable 0..1 hash of integers: scenery that never changes between visits. */
export function hash(x, y = 0, z = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647 ^ 0x5bd1e995)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
/** Value noise, 0..1. */
export function noise(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash(xi, yi, seed), hash(xi + 1, yi, seed), u), lerp(hash(xi, yi + 1, seed), hash(xi + 1, yi + 1, seed), u), v);
}
export function fbm(x, y, seed = 0, octaves = 3) {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < octaves; i++) { s += a * noise(x, y, seed + i * 17); n += a; x *= 2; y *= 2; a *= 0.5; }
  return s / n;
}

const RGB = new Map();
/** "#rrggbb" -> [r, g, b] in 0..1 (cached). */
export function rgb(hex) {
  let c = RGB.get(hex);
  if (!c) { const n = parseInt(hex.slice(1), 16); RGB.set(hex, (c = hex.length === 4 ? [((n >> 8) & 15) / 15, ((n >> 4) & 15) / 15, (n & 15) / 15] : [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255])); }
  return c;
}
export const toHex = (c) => "#" + c.map((v) => Math.round(clamp(v) * 255).toString(16).padStart(2, "0")).join("");
/** Mix two hex colours. */
export const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return toHex([lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)]); };
/** Lighten (k > 0) towards warm white or darken (k < 0) towards cool night. */
export const shade = (c, k) => (k >= 0 ? mix(c, "#fff4d8", k) : mix(c, "#1a1030", -k));

/** 950, 1.2k, 34k, 1.5m */
export function short(n) {
  const a = Math.abs(n);
  if (a < 1000) return String(Math.round(n));
  if (a < 1e6) return (n / 1e3).toFixed(a < 1e4 ? 1 : 0).replace(/\.0$/, "") + "k";
  return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "m";
}
export const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
