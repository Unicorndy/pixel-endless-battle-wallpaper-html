// A town's land: a floating island generated from a town definition (packs/base/places.js, `towns`), plus the walking grid.
// World units are tiles. (0, 0) is the middle of the island; tile (i, j) covers i..i+1, j..j+1. Nothing here changes after generation
// except trees (felled for building) and the walking costs.

import { clamp, fbm, hash, lerp, noise, smooth, TAU } from "../core/util.js";

export const VOID = 0, LAND = 1, WATER = 2;
export const WATER_Y = -0.22, BED_Y = -0.9;
const rad = (deg) => (deg * Math.PI) / 180;

export class TownMap {
  constructor(def) {
    const N = (this.N = def.size), H = (this.H = N / 2);
    this.def = def;
    const n = N * N;
    this.kind = new Uint8Array(n); this.h = new Float32Array(n); this.trail = new Uint8Array(n); this.rock = new Uint8Array(n); this.sand = new Uint8Array(n);
    this.tree = new Uint8Array(n); // 0 none, 1.. a tree variant, 200+ a boulder
    this.bridge = new Uint8Array(n); this.reserved = new Uint8Array(n);
    const S = def.seed, at = (o) => ({ x: Math.cos(rad(o.angle)) * o.r, z: Math.sin(rad(o.angle)) * o.r });
    this.gate = { ...at(def.gate), angle: def.gate.angle };
    this.sites = {};
    for (const [id, s] of Object.entries(def.sites)) { const p = at(s); this.sites[id] = { x: Math.round(p.x) + 0.5, z: Math.round(p.z) + 0.5, angle: s.angle, y: 0 }; }

    // the river's course, as points
    const river = [];
    if (def.river) {
      const R = def.radius + 4, a = at({ angle: def.river.from, r: R }), b = at({ angle: def.river.to, r: R }), dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
      // bent further, if need be, until it leaves the middle of the island for the town
      for (let bend = def.river.bend, tries = 0; tries < 12; tries++, bend += bend < 0 ? -1 : 1) {
        const cx = (a.x + b.x) / 2 + (dz / L) * bend * 2, cz = (a.z + b.z) / 2 - (dx / L) * bend * 2; river.length = 0;
        for (let i = 0; i <= 80; i++) { const t = i / 80, u = 1 - t; river.push([u * u * a.x + 2 * u * t * cx + t * t * b.x + (noise(i * 0.12, 3, S) - 0.5) * 3, u * u * a.z + 2 * u * t * cz + t * t * b.z + (noise(i * 0.12, 9, S) - 0.5) * 3]); }
        if (Math.min(...river.map((p) => Math.hypot(p[0], p[1]))) - def.river.width > 4.2) break;
      }
    }
    const riverAt = (x, z) => { let d = 1e9; for (const p of river) d = Math.min(d, Math.hypot(p[0] - x, p[1] - z)); return d; };

    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = i - H + 0.5, z = j - H + 0.5, r = Math.hypot(x, z), a = Math.atan2(z, x);
      const edge = def.radius + (fbm(Math.cos(a) * 2.2 + 5, Math.sin(a) * 2.2 + 5, S + 3) - 0.5) * 7 + (hash(i, j, S) - 0.5) * 1.1;
      if (r > edge || i < 1 || j < 1 || i > N - 2 || j > N - 2) { this.kind[k] = VOID; continue; }
      this.kind[k] = LAND;
      const back = smooth(-0.35, 0.75, Math.cos(a - rad(225))), rise = smooth(def.flat, def.radius, r);
      let h = def.hills * rise * back * (0.35 + 0.95 * fbm(x * 0.13, z * 0.13, S + 11));
      this.h[k] = Math.round(h * 2) / 2;
      const w = river.length ? riverAt(x, z) - def.river.width * (0.85 + 0.35 * noise(x * 0.3, z * 0.3, S)) : 9, l = def.lake ? Math.hypot(x - def.lake.at[0], z - def.lake.at[1]) - def.lake.r * (0.8 + 0.4 * noise(x * 0.35, z * 0.35, S)) : 9, wet = Math.min(w, l);
      if (wet < 0) { this.kind[k] = WATER; this.h[k] = BED_Y; } else if (wet < 1 && this.h[k] <= 0.5) { this.sand[k] = 1; this.h[k] = 0; } else if (wet < 2.4) this.h[k] = Math.min(this.h[k], 0.5);
    }
    // the ground each site stands on is level, with a trail up to it from the middle; trails cross water on bridges
    const level = (cx, cz, rr, y, mark) => { for (let z = Math.floor(cz - rr); z <= cz + rr; z++) for (let x = Math.floor(cx - rr); x <= cx + rr; x++) { const k = this.idx(x + 0.5, z + 0.5); if (k < 0 || Math.hypot(x + 0.5 - cx, z + 0.5 - cz) > rr) continue; if (this.kind[k] !== LAND) this.kind[k] = LAND; this.h[k] = y; this.sand[k] = 0; if (mark) this.reserved[k] = 1; } };
    const road = (to, y) => {
      const L = Math.hypot(to.x, to.z), nx = -to.z / L, nz = to.x / L, seed = Math.round(to.x * 13 + to.z * 7);
      for (let s = 3.5; s < L - 0.6; s += 0.3) {
        const wob = (noise(s * 0.16, seed, S) - 0.5) * 4.5 * Math.sin((s / L) * Math.PI), x = (to.x / L) * s + nx * wob, z = (to.z / L) * s + nz * wob, up = Math.round(y * clamp((s - (L - 6)) / 4) * 2) / 2;
        for (const [ox, oz] of [[0, 0], [0.55, 0.2]]) { const k = this.idx(x + ox, z + oz); if (k < 0 || this.kind[k] === VOID) continue; if (this.kind[k] === WATER) this.bridge[k] = 1; else this.h[k] = Math.min(up, y); this.trail[k] = 1; this.sand[k] = 0; }
      }
    };
    for (const s of Object.values(this.sites)) { const k = this.idx(s.x, s.z), y = clamp(Math.round((k >= 0 ? this.h[k] : 0) * 2) / 2, 0, 1.5); s.y = y; level(s.x, s.z, 2.9, y, true); road(s, y); }
    level(this.gate.x, this.gate.z, 2.6, 0, true); road(this.gate, 0);
    this.gate.y = 0;

    // woods thicken away from the middle, in clumps; boulders on the high ground
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = i - H + 0.5, z = j - H + 0.5, r = Math.hypot(x, z);
      if (this.kind[k] !== LAND || this.trail[k] || this.reserved[k] || this.sand[k]) continue;
      if (this.h[k] > 2.4) this.rock[k] = 1;
      const front = smooth(-0.2, 0.9, Math.cos(Math.atan2(z, x) - rad(45))), clump = fbm(x * 0.17, z * 0.17, S + 29);
      const p = def.forest * smooth(6.5, 21, r) * smooth(0.36, 0.62, clump) * 1.15 * (1 - 0.35 * front);
      const roll = hash(i, j, S + 1);
      if (roll < p) this.tree[k] = 1 + Math.floor(hash(i, j, S + 2) * 5);
      else if (roll > 0.985 || (this.rock[k] && roll > 0.82)) this.tree[k] = 200 + Math.floor(hash(i, j, S + 4) * 3);
    }
    this.shore = this.shoreField();
    this.cost = new Float32Array(n);
    this.heap = new Heap(n); this.g = new Float32Array(n); this.from = new Int32Array(n); this.stamp = new Uint32Array(n); this.run = 0;
  }

  /** Tile index of a world point, or -1 off the map. */
  idx(x, z) { const i = Math.floor(x) + this.H, j = Math.floor(z) + this.H; return i < 0 || j < 0 || i >= this.N || j >= this.N ? -1 : j * this.N + i; }
  tileOf(k) { return { x: (k % this.N) - this.H, z: Math.floor(k / this.N) - this.H }; }
  kindAt(x, z) { const k = this.idx(x, z); return k < 0 ? VOID : this.kind[k]; }
  /** Height feet stand at, easing over steps so walkers don't pop. */
  heightAt(x, z) {
    const at = (px, pz) => { const k = this.idx(px, pz); if (k < 0 || this.kind[k] === VOID) return null; return this.kind[k] === WATER ? (this.bridge[k] ? 0.06 : BED_Y) : this.h[k]; };
    const base = at(x, z) ?? 0, fx = x - Math.floor(x) - 0.5, fz = z - Math.floor(z) - 0.5;
    const ease = (d, n) => { if (n === null || Math.abs(n - base) > 0.6 || Math.abs(d) < 0.25) return 0; return ((n - base) / 2) * ((Math.abs(d) - 0.25) / 0.25); };
    return base + ease(fx, at(x + Math.sign(fx), z)) + ease(fz, at(x, z + Math.sign(fz)));
  }
  /** Distance to land for water tiles and to water for land, at 4 samples a tile, for foam and wet sand. */
  shoreField() {
    const M = this.N * 4, out = new Uint8Array(M * M), R = 3;
    const water = (i, j) => i >= 0 && j >= 0 && i < this.N && j < this.N && this.kind[j * this.N + i] === WATER;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const x = (i + 0.5) / 4, z = (j + 0.5) / 4, ti = Math.floor(x), tj = Math.floor(z), me = water(ti, tj);
      let d = R;
      for (let b = tj - R; b <= tj + R; b++) for (let a = ti - R; a <= ti + R; a++) {
        if (water(a, b) === me) continue;
        const k = b * this.N + a; if (me && (a < 0 || b < 0 || a >= this.N || b >= this.N || this.kind[k] === VOID)) continue;
        const dx = Math.max(a - x, 0, x - a - 1), dz = Math.max(b - z, 0, z - b - 1); d = Math.min(d, Math.hypot(dx, dz));
      }
      out[j * M + i] = Math.round((me ? 0.5 + (d / R) * 0.5 : 0.5 - (d / R) * 0.5) * 255);
    }
    return out;
  }

  /** Work out what each tile costs to cross. occupied(k) -> true if a closed building stands there; road(k) -> paved. */
  recost(occupied, road) {
    for (let k = 0; k < this.cost.length; k++) {
      let c = Infinity;
      if (this.kind[k] === LAND) c = occupied(k) ? Infinity : road(k) ? 0.8 : this.trail[k] ? 1 : this.tree[k] >= 200 ? Infinity : this.tree[k] ? 3 : this.sand[k] ? 1.8 : 1.6;
      else if (this.kind[k] === WATER && (this.bridge[k] || road(k))) c = 1;
      this.cost[k] = c;
    }
  }
  walkable(x, z) { const k = this.idx(x, z); return k >= 0 && this.cost[k] < Infinity; }
  /** Nearest walkable tile centre to a point. */
  near(x, z) {
    if (this.walkable(x, z)) return { x, z };
    for (let r = 1; r < 8; r++) { let best = null, bd = 1e9; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const px = Math.floor(x) + i + 0.5, pz = Math.floor(z) + j + 0.5, d = Math.hypot(px - x, pz - z); if (d < bd && this.walkable(px, pz)) { bd = d; best = { x: px, z: pz }; } } if (best) return best; }
    return null;
  }
  /** A path of points from a to b (A*), or null. off shifts the way-points a little so walkers don't share one line. */
  path(ax, az, bx, bz, off = 0) {
    const s = this.near(ax, az), e = this.near(bx, bz); if (!s || !e) return null;
    const N = this.N, start = this.idx(s.x, s.z), goal = this.idx(e.x, e.z), { cost, g, from, stamp, heap } = this, run = ++this.run;
    if (start === goal) return [{ x: bx, z: bz }];
    const gx = goal % N, gz = Math.floor(goal / N), guess = (k) => { const dx = Math.abs((k % N) - gx), dz = Math.abs(Math.floor(k / N) - gz); return 0.8 * (Math.max(dx, dz) + 0.414 * Math.min(dx, dz)); };
    heap.clear(); g[start] = 0; from[start] = -1; stamp[start] = run; heap.push(start, guess(start));
    let found = false;
    while (heap.n) {
      const k = heap.pop(); if (k === goal) { found = true; break; }
      const x = k % N, z = (k / N) | 0;
      for (let d = 0; d < 8; d++) {
        const dx = DX[d], dz = DZ[d], nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
        const m = nz * N + nx, c = cost[m]; if (c === Infinity || Math.abs(this.step(m) - this.step(k)) > 0.6) continue;
        if (d > 3 && (cost[z * N + nx] === Infinity || cost[nz * N + x] === Infinity)) continue;
        const ng = g[k] + c * (d > 3 ? 1.414 : 1);
        if (stamp[m] === run && ng >= g[m]) continue;
        stamp[m] = run; g[m] = ng; from[m] = k; heap.push(m, ng + guess(m));
      }
    }
    if (!found) return null;
    const pts = []; for (let k = goal; k !== -1 && k !== start; k = from[k]) pts.push({ x: (k % N) - this.H + 0.5 + off, z: ((k / N) | 0) - this.H + 0.5 + off * 0.6 });
    pts.reverse(); pts[pts.length - 1] = { x: bx, z: bz };
    return pts;
  }
  step(k) { return this.kind[k] === WATER ? 0 : this.h[k]; }
}
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];

/** A binary heap of tile indices by priority. */
class Heap {
  constructor(cap) { this.k = new Int32Array(cap * 4); this.p = new Float32Array(cap * 4); this.n = 0; }
  clear() { this.n = 0; }
  push(k, p) { if (this.n >= this.k.length) return; let i = this.n++; while (i > 0) { const q = (i - 1) >> 1; if (this.p[q] <= p) break; this.k[i] = this.k[q]; this.p[i] = this.p[q]; i = q; } this.k[i] = k; this.p[i] = p; }
  pop() {
    const top = this.k[0], n = --this.n, k = this.k[n], p = this.p[n]; let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && this.p[c + 1] < this.p[c]) c++; if (this.p[c] >= p) break; this.k[i] = this.k[c]; this.p[i] = this.p[c]; i = c; }
    this.k[i] = k; this.p[i] = p; return top;
  }
}
export { lerp, TAU };
