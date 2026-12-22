// Turns part lists into triangles. A model is a list of parts; a part is plain data:
//   { p: shape, at: [x, y, z], size: [w, h, d], c: "#colour", m: material, r: yaw in degrees, tilt: [x, z] degrees, t: taper, glow: 0..1 }
// at is the middle of the part's base. Shapes: box, gable (ridge along x), hip (pyramid), cone, cyl, ball, wedge (high at the back), dome.
// Materials are drawn by the shader at 16 texels to the tile (shaders.js, MATS), so a model needs no textures.

import { rgb } from "../core/util.js";

export const MATS = ["plain", "planks", "brick", "stone", "shingle", "thatch", "leaf", "terrain", "rock", "window", "cloth", "metal", "glow", "tile", "bark", "water", "crop", "flower", "plaster", "portal", "lava", "dirt", "cliff", "falls", "grass", "bone", "mist"];
const MAT = new Map(MATS.map((m, i) => [m, i]));
export const matId = (m) => { const i = MAT.get(m ?? "plain"); if (i === undefined) throw new Error(`No material called "${m}". Materials: ${MATS.join(", ")}`); return i; };
export const STRIDE = 20;

const ring = (n, r, y) => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
/** Faces (polygons, outward) of each unit shape: base centred on the origin, 1 x 1 x 1. t is the taper of the top. */
export const SHAPES = {
  box: (t = 1) => { const b = 0.5, k = 0.5 * t, A = [-b, 0, b], B = [b, 0, b], C = [b, 0, -b], D = [-b, 0, -b], E = [-k, 1, k], F = [k, 1, k], G = [k, 1, -k], H = [-k, 1, -k]; return [[A, B, F, E], [B, C, G, F], [C, D, H, G], [D, A, E, H], [E, F, G, H], [D, C, B, A]]; },
  gable: () => { const b = 0.5, A = [-b, 0, b], B = [b, 0, b], C = [b, 0, -b], D = [-b, 0, -b], R = [b, 1, 0], L = [-b, 1, 0]; return [[A, B, R, L], [C, D, L, R], [B, C, R], [D, A, L], [D, C, B, A]]; },
  hip: (t = 0) => { const b = 0.5, k = 0.5 * t, A = [-b, 0, b], B = [b, 0, b], C = [b, 0, -b], D = [-b, 0, -b], R = [k, 1, 0], L = [-k, 1, 0]; return k ? [[A, B, R, L], [C, D, L, R], [B, C, R], [D, A, L], [D, C, B, A]] : [[A, B, R], [B, C, R], [C, D, R], [D, A, R], [D, C, B, A]]; },
  wedge: (t = 0) => { const b = 0.5, A = [-b, 0, b], B = [b, 0, b], C = [b, 0, -b], D = [-b, 0, -b], E = [-b, t, b], F = [b, t, b], G = [b, 1, -b], H = [-b, 1, -b]; return [t ? [A, B, F, E] : null, [B, C, G, F], [C, D, H, G], [D, A, E, H], [E, F, G, H], [D, C, B, A]].filter(Boolean); },
  cone: () => { const r = ring(8, 0.5, 0); return [...r.map((p, i) => [r[(i + 1) % 8], p, [0, 1, 0]]), r]; },
  cyl: (t = 1) => { const a = ring(8, 0.5, 0), b = ring(8, 0.5 * t, 1); return [...a.map((p, i) => [a[(i + 1) % 8], p, b[i], b[(i + 1) % 8]]), [...b].reverse(), a]; },
  ball: () => { const R = 4, N = 8, rows = []; for (let j = 0; j <= R; j++) { const a = (j / R) * Math.PI; rows.push(ring(N, Math.sin(a) * 0.5, 0.5 - Math.cos(a) * 0.5)); } const f = []; for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const k = (i + 1) % N; f.push(j === 0 ? [rows[0][i], rows[1][i], rows[1][k]] : j === R - 1 ? [rows[j][k], rows[j][i], rows[R][i]] : [rows[j][k], rows[j][i], rows[j + 1][i], rows[j + 1][k]]); } return f; },
  dome: () => { const N = 8, a = ring(N, 0.5, 0), b = ring(N, 0.4, 0.6), c = ring(N, 0.2, 0.92), f = []; for (let i = 0; i < N; i++) { const k = (i + 1) % N; f.push([a[k], a[i], b[i], b[k]], [b[k], b[i], c[i], c[k]], [c[k], c[i], [0, 1, 0]]); } return f; },
};
const CACHE = new Map();
/** Triangles of a shape: flat arrays of positions and normals. */
export function shape(name, t) {
  const key = `${name}:${t ?? ""}`; let s = CACHE.get(key); if (s) return s; const make = SHAPES[name]; if (!make) throw new Error(`No shape called "${name}". Shapes: ${Object.keys(SHAPES).join(", ")}`);
  const pos = [], nor = []; let c = [0, 0.5, 0];
  for (const f of make(t)) {
    const [a, b, d] = f, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [(f.at(-1))[0] - a[0], (f.at(-1))[1] - a[1], (f.at(-1))[2] - a[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map((x) => x / l);
    // make sure it faces out, whatever order the corners were written in
    const m = f.reduce((s, p) => [s[0] + p[0] / f.length, s[1] + p[1] / f.length, s[2] + p[2] / f.length], [0, 0, 0]), out = (m[0] - c[0]) * n[0] + (m[1] - c[1]) * n[1] + (m[2] - c[2]) * n[2] >= 0, P = out ? f : [...f].reverse(); if (!out) n = n.map((x) => -x);
    for (let i = 1; i < P.length - 1; i++) for (const q of [P[0], P[i], P[i + 1]]) { pos.push(...q); nor.push(...n); }
  }
  s = { pos: new Float32Array(pos), nor: new Float32Array(nor), n: pos.length / 3 }; CACHE.set(key, s); return s;
}

/** Grows a vertex buffer: positions, colour + material, normal + glow. */
export class Mesh {
  constructor() { this.cap = 4096; this.buf = new ArrayBuffer(this.cap * STRIDE); this.view(); this.n = 0; }
  view() { this.f = new Float32Array(this.buf); this.u = new Uint8Array(this.buf); this.i = new Int8Array(this.buf); }
  vert(x, y, z, nx, ny, nz, r, g, b, mat, glow = 0) {
    if (this.n >= this.cap) { this.cap *= 2; const old = this.u; this.buf = new ArrayBuffer(this.cap * STRIDE); this.view(); this.u.set(old); }
    const o = this.n++ * STRIDE, f = o >> 2; this.f[f] = x; this.f[f + 1] = y; this.f[f + 2] = z; this.u[o + 12] = r * 255; this.u[o + 13] = g * 255; this.u[o + 14] = b * 255; this.u[o + 15] = mat; this.i[o + 16] = nx * 127; this.i[o + 17] = ny * 127; this.i[o + 18] = nz * 127; this.i[o + 19] = glow * 127;
  }
  quad(a, b, c, d, n, col, mat, glow = 0) { for (const p of [a, b, c, a, c, d]) this.vert(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], mat, glow); }
  part(q) {
    const s = shape(q.p ?? "box", q.t), [x, y, z] = q.at ?? [0, 0, 0], [w, h, d] = q.size, col = rgb(q.c ?? "#ffffff"), mat = matId(q.m), g = q.glow ?? 0, R = ((q.r ?? 0) * Math.PI) / 180, cr = Math.cos(R), sr = Math.sin(R), [tx, tz] = (q.tilt ?? [0, 0]).map((v) => (v * Math.PI) / 180), cx = Math.cos(tx), sx = Math.sin(tx), cz = Math.cos(tz), sz = Math.sin(tz);
    const turn = (a, b, c) => { let X = a * cz - b * sz, Y = a * sz + b * cz; const Z = c * cx + Y * sx; Y = Y * cx - c * sx; return [X * cr + Z * sr, Y, -X * sr + Z * cr]; };
    const flip = w * h * d < 0; // a mirrored shape has its corners the other way round
    for (let j = 0; j < s.n; j++) { const i = flip ? j - (j % 3) + (2 - (j % 3)) : j, p = turn(s.pos[i * 3] * w, s.pos[i * 3 + 1] * h, s.pos[i * 3 + 2] * d); let n = turn(s.nor[i * 3] / w, s.nor[i * 3 + 1] / h, s.nor[i * 3 + 2] / d); const l = Math.hypot(...n) || 1; this.vert(p[0] + x, p[1] + y, p[2] + z, n[0] / l, n[1] / l, n[2] / l, col[0], col[1], col[2], mat, g); }
  }
  bytes() { return new Uint8Array(this.buf, 0, this.n * STRIDE); }
}
