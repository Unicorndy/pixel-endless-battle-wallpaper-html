// Bodies: how people, beasts and bosses are built and how they move. A rig is a function (B, look, s) that puts shapes into B. look is
// the colours and options in the content packs; s is the moment: { t: seconds, walk: 0..1, wind: 0..1 through a wind-up, swing: 1..0
// after a blow, flash, dead: seconds since dying, cheer, work, seed, gear }. +z is forwards, one unit is a tile, a person is about 0.95.

import { clamp, hash, rgb, shade } from "../core/util.js";
import { matId } from "./mesh.js";
import { cap, crab, kraken, mimic, turret } from "./creatures.js";

export const PRIMS = ["box", "cone", "ball", "cyl", "wedge", "hip"];
const FLOATS = 14;

/** Collects the shapes of everything that moves, one list per shape, ready to upload. Holds a stack of joints. */
export class Body {
  constructor() { this.lists = Object.fromEntries(PRIMS.map((p) => [p, { n: 0, cap: 256, f: new Float32Array(256 * FLOATS) }])); for (const l of Object.values(this.lists)) l.u = new Uint8Array(l.f.buffer); this.M = [new Float64Array(12)]; for (let i = 0; i < 14; i++) this.M.push(new Float64Array(12)); this.d = 0; this.flash = 0; this.pick = 0; this.fade = 0; this.glow = 0; }
  clear() { for (const l of Object.values(this.lists)) l.n = 0; }
  /** Start a body at a place, facing a way, at a size. */
  start(x, y, z, yaw, size, tilt = 0) { this.d = 0; const m = this.M[0], c = Math.cos(yaw) * size, s = Math.sin(yaw) * size; m[0] = c; m[1] = 0; m[2] = s; m[3] = x; m[4] = 0; m[5] = size; m[6] = 0; m[7] = y; m[8] = -s; m[9] = 0; m[10] = c; m[11] = z; if (tilt) { this.d = 1; this.compose(this.M[0], this.M[1], 0, 0, 0, tilt, 0, 0); } }
  compose(a, o, x, y, z, rx, ry, rz) {
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    const r0 = cy * cz + sy * sx * sz, r1 = -cy * sz + sy * sx * cz, r2 = sy * cx, r3 = cx * sz, r4 = cx * cz, r5 = -sx, r6 = -sy * cz + cy * sx * sz, r7 = sy * sz + cy * sx * cz, r8 = cy * cx;
    for (let i = 0; i < 12; i += 4) { const p = a[i], q = a[i + 1], r = a[i + 2]; o[i] = p * r0 + q * r3 + r * r6; o[i + 1] = p * r1 + q * r4 + r * r7; o[i + 2] = p * r2 + q * r5 + r * r8; o[i + 3] = p * x + q * y + r * z + a[i + 3]; }
  }
  /** Draw fn's shapes at a joint: moved, then turned (radians; positive rx leans forwards). */
  joint(x, y, z, rx, ry, rz, fn) { this.compose(this.M[this.d], this.M[this.d + 1], x, y, z, rx, ry, rz); this.d++; fn(); this.d--; }
  put(prim, x, y, z, w, h, d, c, mat = "plain", glow = 0) {
    const l = this.lists[prim]; if (l.n >= l.cap) { l.cap *= 2; const f = new Float32Array(l.cap * FLOATS); f.set(l.f); l.f = f; l.u = new Uint8Array(f.buffer); }
    const m = this.M[this.d], o = l.n++ * FLOATS, f = l.f; for (let i = 0; i < 3; i++) { const a = m[i * 4], b = m[i * 4 + 1], e = m[i * 4 + 2]; f[o + i * 4] = a * w; f[o + i * 4 + 1] = b * h; f[o + i * 4 + 2] = e * d; f[o + i * 4 + 3] = a * x + b * y + e * z + m[i * 4 + 3]; }
    const q = (o + 12) * 4, u = l.u, k = typeof c === "string" ? rgb(c) : c; u[q] = k[0] * 255; u[q + 1] = k[1] * 255; u[q + 2] = k[2] * 255; u[q + 3] = matId(mat); u[q + 4] = clamp(this.flash) * 255; u[q + 5] = clamp(glow + this.glow) * 255; u[q + 6] = this.pick ? 255 : 0; u[q + 7] = clamp(this.fade) * 255;
  }
  box(...a) { this.put("box", ...a); } cone(...a) { this.put("cone", ...a); } ball(...a) { this.put("ball", ...a); } cyl(...a) { this.put("cyl", ...a); } wedge(...a) { this.put("wedge", ...a); } hip(...a) { this.put("hip", ...a); }
}

const SKINS = ["#f6c9a0", "#eab084", "#d1925f", "#a8693f", "#7a4a30", "#f2b98a"], HAIRS = ["#3a2622", "#6b3f28", "#a5683a", "#d9a441", "#8f2f24", "#22202e", "#c9c3c0", "#b5532f"];
const one = (v, seed) => (Array.isArray(v) ? v[seed % v.length] : v);
const sin = Math.sin, cos = Math.cos;

// ---------------------------------------------------------------- what is held. The hand is at the origin, the thing points along +y
const HELD = {
  sword(B, c, L) { B.box(0, -0.1, 0, 0.05, 0.12, 0.05, "#5a3a2a"); B.box(0, 0.02, 0, 0.2, 0.04, 0.07, L.trim ?? "#d9a441", "metal"); B.box(0, 0.05, 0, 0.075, 0.44, 0.03, c, "metal", L.weaponGlow); },
  dagger(B, c, L) { B.box(0, -0.06, 0, 0.04, 0.08, 0.04, "#5a3a2a"); B.box(0, 0.02, 0, 0.06, 0.22, 0.03, c, "metal", L.weaponGlow); },
  axe(B, c, L) { B.box(0, -0.2, 0, 0.05, 0.72, 0.05, "#7a4a2a"); B.box(0, 0.3, 0.1, 0.05, 0.22, 0.2, c, "metal", L.weaponGlow); B.box(0, 0.34, -0.07, 0.04, 0.14, 0.1, c, "metal", L.weaponGlow); },
  club(B, c) { B.cyl(0, -0.15, 0, 0.09, 0.3, 0.09, "#6b4a34", "bark"); B.cyl(0, 0.12, 0, 0.2, 0.46, 0.2, "#7a5236", "bark"); for (let i = 0; i < 4; i++) B.box(cos(i * 1.57) * 0.11, 0.36, sin(i * 1.57) * 0.11, 0.06, 0.06, 0.06, "#dfe3ea", "metal"); },
  mace(B, c, L) { B.box(0, -0.12, 0, 0.05, 0.42, 0.05, "#7a4a2a"); B.ball(0, 0.26, 0, 0.18, 0.18, 0.18, c, "metal", L.weaponGlow); },
  warhammer(B, c, L) { B.box(0, -0.2, 0, 0.055, 0.62, 0.055, "#5a3a2a"); B.box(0, 0.32, 0, 0.17, 0.19, 0.36, c, "metal", L.weaponGlow); for (const k of [-1, 1]) B.box(0, 0.3, k * 0.19, 0.2, 0.23, 0.06, L.trim ?? "#ffd34d", "metal"); B.hip(0, 0.51, 0, 0.1, 0.12, 0.1, L.trim ?? "#ffd34d", "metal"); },
  wrench(B, c, L) { B.box(0, -0.16, 0, 0.055, 0.46, 0.05, c, "metal", L.weaponGlow); B.box(0, 0.28, 0, 0.07, 0.1, 0.17, c, "metal", L.weaponGlow); for (const k of [-1, 1]) B.box(0, 0.36, k * 0.075, 0.07, 0.12, 0.055, c, "metal", L.weaponGlow); B.box(0, -0.18, 0, 0.07, 0.14, 0.07, "#8f2340"); },
  hammer(B, c) { B.box(0, -0.12, 0, 0.05, 0.4, 0.05, "#7a4a2a"); B.box(0, 0.24, 0, 0.12, 0.12, 0.24, "#8a90a0", "metal"); },
  pick(B) { B.box(0, -0.16, 0, 0.05, 0.54, 0.05, "#7a4a2a"); B.box(0, 0.34, 0, 0.05, 0.07, 0.46, "#8a90a0", "metal"); },
  hoe(B) { B.box(0, -0.3, 0, 0.04, 0.84, 0.04, "#a5743f"); B.box(0, 0.5, 0.08, 0.16, 0.05, 0.16, "#8a90a0", "metal"); },
  staff(B, c, L) { B.box(0, -0.34, 0, 0.05, 0.86, 0.05, "#7a4a2a", "bark"); B.ball(0, 0.5, 0, 0.17, 0.17, 0.17, L.glow ?? L.weaponColor ?? "#8fe0ff", "glow"); B.box(0, 0.46, 0, 0.14, 0.05, 0.14, L.trim ?? "#d9a441", "metal"); },
  cane(B, c, L) { B.box(0, -0.38, 0, 0.045, 0.52, 0.045, "#3a2226"); B.ball(0, 0.1, 0, 0.1, 0.1, 0.1, "#ffd34d", "metal", 0.2); },
  spear(B, c, L) { B.box(0, -0.4, 0, 0.045, 1, 0.045, "#7a4a2a"); B.hip(0, 0.58, 0, 0.1, 0.24, 0.06, c, "metal", L.weaponGlow); },
  scythe(B, c, L) { B.box(0, -0.4, 0, 0.045, 1, 0.045, "#3a2a33"); B.box(0, 0.52, 0.14, 0.03, 0.09, 0.34, c, "metal", L.weaponGlow); B.box(0, 0.44, 0.32, 0.03, 0.12, 0.09, c, "metal", L.weaponGlow); },
  bow(B, c, L) { for (const s of [-1, 1]) { B.joint(0, 0, 0.02, s * -0.35, 0, 0, () => B.box(0, s > 0 ? 0 : -0.3, 0, 0.045, 0.3, 0.045, c === "#c9d3e0" ? "#8a5d34" : c, "plain", L.weaponGlow)); } B.box(0, -0.27, -0.09, 0.015, 0.54, 0.015, "#fff4de"); },
  gun(B, c, L) { B.box(0, 0, 0, 0.06, 0.34, 0.07, c, "metal", L.weaponGlow); B.box(0, -0.05, -0.05, 0.05, 0.08, 0.12, "#5a3a2a"); },
  lute(B, c) { B.ball(0, -0.18, 0.03, 0.28, 0.32, 0.14, "#c9853f", "planks"); B.box(0, 0.1, 0.03, 0.05, 0.36, 0.04, "#5a3322"); B.box(0, 0.44, 0.03, 0.1, 0.08, 0.04, "#5a3322"); B.box(0, -0.06, 0.11, 0.08, 0.08, 0.02, "#3a2226"); },
  shield(B, c, L) { B.box(0.05, -0.16, 0.03, 0.05, 0.36, 0.3, L.armorColor ?? L.cloth, "metal"); B.box(0.08, -0.06, 0.03, 0.03, 0.14, 0.12, L.trim ?? "#ffd34d", "metal"); },
  book(B, c, L) { B.box(0.02, -0.06, 0.06, 0.06, 0.2, 0.16, "#8f2340"); B.box(0.05, -0.05, 0.06, 0.03, 0.18, 0.14, "#fff4de"); },
};
const TWO = new Set(["staff", "spear", "scythe", "axe", "bow", "lute", "hoe", "pick"]);

const HATS = {
  none(B, L, hair) { B.box(0, 0.22, -0.02, 0.37, 0.12, 0.36, hair); B.box(0, 0.04, -0.15, 0.36, 0.22, 0.09, hair); for (const s of [-1, 1]) B.box(s * 0.165, 0.12, -0.05, 0.05, 0.14, 0.2, hair); },
  bun(B, L, hair) { HATS.none(B, L, hair); B.ball(0, 0.26, -0.14, 0.18, 0.17, 0.17, hair); },
  cap(B, L, hair) { B.box(0, 0.02, -0.15, 0.35, 0.18, 0.08, hair); B.box(0, 0.22, -0.01, 0.38, 0.11, 0.37, L.trim); B.box(0, 0.22, 0.2, 0.3, 0.04, 0.12, shade(L.trim, -0.2)); },
  straw(B, L, hair) { B.box(0, 0.02, -0.15, 0.35, 0.18, 0.08, hair); B.cyl(0, 0.21, 0, 0.66, 0.04, 0.66, "#e8c878", "thatch"); B.cyl(0, 0.24, 0, 0.36, 0.14, 0.36, "#d9b45a", "thatch"); },
  helm(B, L) { const c = L.armorColor ?? L.armor ?? "#aeb9c9"; B.box(0, 0.1, -0.02, 0.4, 0.27, 0.38, c, "metal"); B.box(0, 0.02, -0.14, 0.38, 0.12, 0.13, c, "metal"); B.box(0, 0.1, 0.165, 0.05, 0.16, 0.05, shade(c, -0.25), "metal"); if (L.plume) { B.box(0, 0.36, -0.03, 0.07, 0.13, 0.32, L.plume, "cloth"); B.box(0, 0.24, -0.23, 0.07, 0.2, 0.09, L.plume, "cloth"); } },
  hood(B, L) { const c = shade(one(L.cloth, 0), -0.12); B.box(0, 0.16, -0.03, 0.4, 0.2, 0.38, c, "cloth"); B.box(0, -0.01, -0.15, 0.4, 0.24, 0.13, c, "cloth"); for (const s of [-1, 1]) B.box(s * 0.185, 0, 0, 0.05, 0.24, 0.3, c, "cloth"); B.hip(0, 0.33, -0.1, 0.28, 0.14, 0.26, c, "cloth"); },
  wizard(B, L) { const c = one(L.cloth, 0); B.cyl(0, 0.22, 0, 0.66, 0.05, 0.66, shade(c, -0.15), "cloth"); B.cyl(0, 0.26, 0, 0.38, 0.08, 0.38, L.trim, "cloth"); B.joint(0, 0.32, 0, -0.16, 0, 0, () => { B.cone(0, 0, 0, 0.37, 0.3, 0.37, c, "cloth"); B.joint(0, 0.24, 0, -0.5, 0, 0.3, () => B.cone(0, 0, 0, 0.18, 0.24, 0.18, c, "cloth")); }); },
  mitre(B, L, hair) { B.box(0, 0.02, -0.15, 0.35, 0.18, 0.08, hair); B.box(0, 0.22, 0, 0.37, 0.09, 0.36, L.trim, "cloth"); B.hip(0, 0.3, 0, 0.36, 0.3, 0.26, one(L.cloth, 0), "cloth"); B.box(0, 0.33, 0.1, 0.05, 0.14, 0.05, L.trim, "metal"); },
  horns(B, L, hair) { B.box(0, 0.18, -0.02, 0.38, 0.15, 0.37, "#8a90a0", "metal"); B.box(0, 0, -0.16, 0.38, 0.24, 0.09, hair); for (const s of [-1, 1]) B.joint(s * 0.2, 0.26, 0, 0, 0, s * -0.7, () => { B.cone(0, 0, 0, 0.12, 0.26, 0.12, "#f2ecdc", "bone"); }); },
  feather(B, L, hair) { B.box(0, 0.02, -0.15, 0.35, 0.18, 0.08, hair); B.cyl(0, 0.21, 0, 0.5, 0.05, 0.5, one(L.cloth, 0), "cloth"); B.cyl(0, 0.25, 0, 0.36, 0.12, 0.36, one(L.cloth, 0), "cloth"); B.joint(0.18, 0.28, -0.05, -0.6, 0, -0.3, () => B.box(0, 0, 0, 0.05, 0.32, 0.1, L.trim, "cloth")); },
  wide(B, L, hair) { B.box(0, 0.02, -0.15, 0.35, 0.18, 0.08, hair); B.cyl(0, 0.2, 0, 0.7, 0.05, 0.62, "#5b3a2e"); B.cyl(0, 0.24, 0, 0.36, 0.17, 0.34, "#5b3a2e"); B.cyl(0, 0.24, 0, 0.38, 0.05, 0.36, L.trim); },
  wings(B, L, hair) { B.box(0, 0.02, -0.16, 0.36, 0.3, 0.09, hair); B.box(0, 0.2, 0, 0.38, 0.11, 0.37, L.trim, "metal"); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) B.joint(s * 0.2, 0.2 + i * 0.03, -0.02 - i * 0.05, -0.5 - i * 0.25, 0, s * -0.35, () => B.box(0, 0, 0, 0.04, 0.24 - i * 0.04, 0.08, "#ffffff")); },
  top(B, L, hair) { B.box(0, 0.02, -0.15, 0.35, 0.18, 0.08, hair); B.cyl(0, 0.21, 0, 0.56, 0.05, 0.56, "#2a1f33"); B.cyl(0, 0.25, 0, 0.36, 0.3, 0.36, "#2a1f33"); B.cyl(0, 0.26, 0, 0.38, 0.08, 0.38, L.trim); },
  tricorn(B, L, hair) { B.box(0, 0.02, -0.15, 0.35, 0.18, 0.08, hair); const c = "#2a2233"; B.cyl(0, 0.23, -0.01, 0.4, 0.16, 0.38, c); for (const [r, w] of [[Math.PI, 0.5], [0.95, 0.46], [-0.95, 0.46]]) B.joint(0, 0.22, -0.01, 0, r, 0, () => B.joint(0, 0, 0.2, 0.35, 0, 0, () => { B.box(0, 0, 0, w, 0.13, 0.05, c); B.box(0, 0.12, 0, w, 0.035, 0.06, L.trim, "metal"); })); B.box(0, 0.24, 0.235, 0.1, 0.09, 0.03, "#f2ecdc", "bone"); },
  skull(B, L) { B.box(0, 0.2, -0.03, 0.4, 0.1, 0.36, shade(one(L.cloth, 0), -0.1), "cloth"); B.box(0, 0.28, 0.02, 0.28, 0.2, 0.28, "#f2ecdc", "bone"); B.box(0, 0.24, 0.13, 0.18, 0.08, 0.1, "#e2d9c4", "bone"); for (const k of [-1, 1]) { B.box(k * 0.07, 0.35, 0.155, 0.07, 0.07, 0.02, "#2a1a2a"); B.joint(k * 0.14, 0.44, -0.06, -0.3, 0, k * -0.5, () => B.box(0, 0, 0, 0.05, 0.32, 0.09, k > 0 ? "#e2474b" : "#ffb52e", "cloth")); } },
  antlers(B, L, hair) { HATS.none(B, L, hair); B.cyl(0, 0.21, 0, 0.4, 0.05, 0.4, "#6b8f3f", "leaf"); for (const k of [-1, 1]) B.joint(k * 0.12, 0.3, -0.02, -0.1, 0, k * -0.5, () => { B.box(0, 0, 0, 0.045, 0.34, 0.045, "#c9a878", "bone"); B.joint(0, 0.13, 0, 0.5, 0, k * -0.7, () => B.box(0, 0, 0, 0.035, 0.18, 0.035, "#d9bb8f", "bone")); B.joint(0, 0.24, 0, -0.4, 0, k * 0.8, () => B.box(0, 0, 0, 0.035, 0.16, 0.035, "#d9bb8f", "bone")); }); B.ball(0.16, 0.18, 0.12, 0.09, 0.09, 0.09, "#e2474b", "flower"); },
  fur(B, L, hair) { B.box(0, 0.02, -0.16, 0.36, 0.2, 0.09, hair); const c = L.cape ?? "#6b5040"; B.box(0, 0.2, -0.03, 0.42, 0.17, 0.4, c, "leaf"); B.box(0, 0.22, 0.19, 0.2, 0.1, 0.14, shade(c, 0.25), "leaf"); B.box(0, 0.27, 0.265, 0.07, 0.05, 0.03, "#241626"); for (const k of [-1, 1]) { B.hip(k * 0.13, 0.35, -0.02, 0.12, 0.16, 0.08, c, "leaf"); B.box(k * 0.19, 0, -0.04, 0.06, 0.2, 0.26, c, "leaf"); } B.box(0, -0.12, -0.19, 0.34, 0.32, 0.07, c, "leaf"); },
  crest(B, L, hair) { const c = L.armorColor ?? L.armor ?? "#e8d9a8"; B.box(0, 0.02, -0.15, 0.36, 0.2, 0.09, hair); B.box(0, 0.2, -0.02, 0.4, 0.17, 0.38, c, "metal"); B.box(0, 0.19, 0.17, 0.4, 0.07, 0.05, L.trim, "metal", 0.1); for (const k of [-1, 1]) B.box(k * 0.185, 0, 0.03, 0.05, 0.22, 0.2, c, "metal"); if (L.plume) for (let i = 0; i < 5; i++) B.box(0, 0.36 - i * 0.045, 0.13 - i * 0.1, 0.08, 0.17, 0.12, i % 2 ? shade(L.plume, 0.18) : L.plume, "cloth"); },
  goggles(B, L, hair) { HATS.none(B, L, hair); B.box(0, 0.19, 0, 0.39, 0.06, 0.38, "#5a3a2a"); for (const k of [-1, 1]) B.joint(k * 0.09, 0.25, 0.17, 1.4, 0, 0, () => { B.cyl(0, 0, 0, 0.15, 0.08, 0.15, "#d9a441", "metal"); B.cyl(0, 0.05, 0, 0.1, 0.045, 0.1, "#8fe0ff", "glow"); }); B.joint(0.1, 0.32, -0.08, -0.3, 0, -0.2, () => B.box(0, 0, 0, 0.08, 0.14, 0.06, hair)); },
  long(B, L, hair) { HATS.none(B, L, hair); B.joint(0, 0.2, -0.17, 0.12, 0, 0, () => { B.box(0, -0.5, 0, 0.36, 0.58, 0.09, hair); B.box(0, -0.62, -0.01, 0.24, 0.16, 0.07, shade(hair, 0.15)); }); for (const k of [-1, 1]) B.box(k * 0.185, -0.2, 0.06, 0.06, 0.42, 0.1, hair); B.ball(0.15, 0.24, 0.12, 0.12, 0.1, 0.08, L.trim, "metal", 0.3); },
  crown(B, L) { B.cyl(0, 0.24, 0, 0.42, 0.1, 0.42, "#ffd34d", "metal", 0.15); for (let i = 0; i < 6; i++) { const a = i * 1.047; B.hip(cos(a) * 0.18, 0.33, sin(a) * 0.18, 0.09, 0.13, 0.09, "#ffd34d", "metal", 0.2); } B.box(0, 0.25, 0.2, 0.07, 0.07, 0.04, "#e2474b", "glow"); },
};

// ---------------------------------------------------------------- people, goblins, skeletons, yetis
function biped(B, L, s) {
  const seed = s.seed, skin = L.skin ?? SKINS[seed % SKINS.length], hair = L.hair ?? HAIRS[(seed >> 3) % HAIRS.length], cloth = one(L.cloth, seed), trim = L.trim ?? shade(cloth, 0.4), hat = one(L.hat, seed >> 2) ?? (L.ears || L.bones || L.fur ? null : "none"), ph = s.phase, w = s.walk;
  const step = sin(ph) * w, bob = Math.abs(cos(ph)) * 0.035 * w + sin(s.t * 2.2 + seed) * 0.006, lean = (L.hunch ? 0.35 : 0) + w * 0.08 - s.wind * 0.16 + s.swing * 0.22, jump = s.cheer ? Math.abs(sin(s.t * 7 + seed)) * 0.16 : 0;
  const held = L.weapon && HELD[L.weapon] ? L.weapon : null, armour = L.armorColor ?? L.armor, thin = L.bones ? 0.62 : 1;
  B.joint(0, jump, 0, 0, 0, 0, () => {
    const boot = L.bones ? skin : L.fur ? cloth : "#4a3028", leg = L.bones ? skin : L.robe ? cloth : armour ?? shade(cloth, -0.35);
    if (L.tail) { for (let i = 0; i < 7; i++) { const q = i / 6, a = s.t * 2.4 - i * 0.7, x = sin(a) * 0.09 * q, k = 0.34 * (1 - q * 0.62); B.ball(x, 0.16 - Math.min(0.15, i * 0.06) + (i > 4 ? (i - 4) * 0.05 : 0), 0.04 - i * 0.13, k, k * 0.95, k, i % 2 ? L.tail : shade(L.tail, 0.14), "shingle"); } B.joint(sin(s.t * 2.4 - 4.6) * 0.1, 0.18, -0.8, 0.5, sin(s.t * 2.4 - 5) * 0.5, 0, () => { for (const k of [-1, 1]) B.joint(k * 0.05, 0, 0, 0, k * 0.55, 0, () => B.box(k * 0.09, 0, -0.14, 0.2, 0.05, 0.3, L.fin, "plain", 0.35)); }); }
    else if (!L.robe || w > 0.2) for (const k of [-1, 1]) B.joint(k * 0.09, 0.27, 0, -k * step * 0.75, 0, 0, () => { B.box(0, -0.2, 0, 0.13 * thin, 0.2, 0.14 * thin, leg, L.bones ? "bone" : "plain"); B.box(0, -0.27, 0.02, 0.15 * (thin + 0.1), 0.09, 0.2, boot); });
    B.joint(0, 0.25 + bob, 0, lean, 0, 0, () => {
      const bw = L.belly ? 0.46 : 0.34;
      if (L.robe) { B.box(0, -0.22, 0, 0.42, 0.26, 0.34, cloth, "cloth"); B.box(0, -0.23, 0, 0.45, 0.05, 0.37, trim, "cloth"); }
      if (L.bones && !L.robe) { B.box(0, 0, 0, 0.09, 0.3, 0.08, skin, "bone"); for (let i = 0; i < 3; i++) B.box(0, 0.08 + i * 0.08, 0.01, 0.28, 0.045, 0.18, skin, "bone"); B.box(0, -0.02, 0, 0.26, 0.08, 0.18, cloth, "cloth"); }
      else { B.box(0, -0.01, 0, bw, 0.32, L.belly ? 0.4 : 0.23, L.bare ? skin : armour ?? cloth, L.fur ? "leaf" : armour ? "metal" : "cloth"); if (L.bare) { B.box(0, -0.02, 0, 0.36, 0.1, 0.25, cloth, "cloth"); B.joint(0, 0.16, 0, 0, 0, 0.7, () => B.box(0, -0.16, 0, 0.06, 0.34, 0.26, "#5a3322")); } else B.box(0, 0.03, 0, bw + 0.02, 0.06, L.belly ? 0.42 : 0.25, L.sash ? trim : "#5a3322"); if (armour) { B.box(0, 0.1, 0.115, 0.14, 0.14, 0.02, cloth, "cloth"); for (const k of [-1, 1]) B.box(k * 0.21, 0.2, 0, 0.14, 0.12, 0.2, armour, "metal"); } else if (!L.bare && !L.fur) B.box(0, 0.23, 0, bw + 0.02, 0.05, 0.25, trim, "cloth"); }
      if (L.coat) { for (const k of [-1, 1]) { B.box(k * 0.15, -0.2, 0.02, 0.1, 0.5, 0.27, shade(cloth, -0.18), "cloth"); B.box(k * 0.1, -0.18, 0.14, 0.03, 0.46, 0.02, trim, "metal"); } B.box(0, -0.2, -0.12, 0.34, 0.3, 0.06, shade(cloth, -0.18), "cloth"); }
      if (L.apron) B.box(0, -0.12, 0.125, 0.24, 0.32, 0.02, L.apron, "cloth"); if (L.chain) { B.box(0, 0.18, 0.125, 0.22, 0.04, 0.03, "#ffd34d", "metal"); B.box(0, 0.1, 0.13, 0.09, 0.09, 0.03, "#ffd34d", "metal", 0.2); }
      if (L.cape) B.joint(0, 0.28, -0.13, 0.12 + w * 0.5 + sin(s.t * 3 + seed) * 0.05, 0, 0, () => { B.box(0, -0.42, -0.01, 0.38, 0.43, 0.035, L.cape, "cloth"); B.box(0, -0.04, 0, 0.36, 0.05, 0.06, trim, "cloth"); });
      // arms: the right one does the hitting
      const arm = armour ?? (L.bare || L.bones ? skin : L.fur ? cloth : shade(cloth, 0.06)), reach = held === "bow" || held === "gun", ready = s.wind > 0 || s.swing > 0, up = s.cheer ? 2.7 : 0;
      let r = -step * 0.7, l = step * 0.7, rz = 0; if (s.work) { r = -1.2 - sin(s.t * 6 + seed) * 0.9; l = -0.5; }
      if (reach && ready) { r = -1.5; l = -1.45; } else if (held === "staff" && ready) { r = -1.3 - s.wind * 1.1; l = -0.9; } else if (ready) { r = s.wind > 0 ? -0.4 - s.wind * 2.2 : -2.6 + (1 - s.swing) * 3.1; rz = 0.15; l = TWO.has(held) ? r * 0.8 : 0.3; if (L.weapon === "fists") { r = s.wind > 0 ? 0.7 : -1.6; l = s.wind > 0 ? -1.6 : 0.4; } if (L.weapon === "claws") l = r; } else if (held === "lute") { r = -0.9 + sin(s.t * 8) * 0.12; l = -1.1; }
      if (up) { r = -up; l = -up; }
      for (const k of [1, -1]) B.joint(-k * (bw / 2 + 0.05), 0.27, 0, k > 0 ? r : l, 0, k > 0 ? rz : -rz, () => {
        B.box(0, -0.2, 0, 0.1 * thin, 0.22, 0.11 * thin, arm, L.bones ? "bone" : armour ? "metal" : "cloth"); B.box(0, -0.27, 0, 0.1, 0.09, 0.11, skin, L.bones ? "bone" : "plain"); if (L.weapon === "claws") for (let i = -1; i < 2; i++) B.box(i * 0.03, -0.34, 0.04, 0.02, 0.08, 0.03, "#f2ecdc", "bone");
        const it = k > 0 ? held : L.offhand; if (it && HELD[it]) B.joint(0, -0.23, 0.05, reach && k > 0 ? 1.55 : it === "shield" || it === "book" ? 0 : it === "staff" || it === "spear" || it === "scythe" || it === "hoe" || it === "cane" ? -(k > 0 ? r : l) * (ready && it !== "staff" ? 0.35 : 0.95) + 0.06 : 1.25 - (ready ? 0.5 : 0.35), 0, 0, () => HELD[it](B, k > 0 || it === "dagger" ? L.weaponColor ?? "#c9d3e0" : "#c9d3e0", L));
      });
      // head
      B.joint(0, 0.33, 0.01, -lean * 0.8 + sin(s.t * 1.3 + seed) * 0.03, sin(s.t * 0.7 + seed) * 0.12 * (1 - w), 0, () => {
        B.box(0, 0, 0, 0.34, L.bones ? 0.28 : 0.3, 0.32, skin, L.bones ? "bone" : "plain"); const eye = L.glow && (L.bones || L.hat === "horns" || L.skin === "#3a2a5a") ? L.glow : "#241626", blink = (s.t * 0.4 + seed * 0.37) % 1 < 0.03 ? 0.25 : 1;
        for (const k of [-1, 1]) B.box(k * 0.085, 0.1, 0.16, L.bones ? 0.09 : 0.06, (L.bones ? 0.09 : 0.085) * blink, 0.02, eye, L.glow && eye !== "#241626" ? "glow" : "plain"); if (L.bones) B.box(0, 0.03, 0.16, 0.16, 0.03, 0.02, "#2a1a2a");
        if (L.mask) B.box(0, 0.01, 0.155, 0.33, 0.09, 0.03, trim, "cloth"); if (L.beard) { B.box(0, -0.06, 0.13, 0.28, 0.13, 0.09, L.beard); B.box(0, -0.12, 0.13, 0.16, 0.08, 0.07, L.beard); } if (L.ears === "long") for (const k of [-1, 1]) B.joint(k * 0.17, 0.12, 0, 0, 0, k * -1.25, () => B.hip(0, 0, 0, 0.1, 0.26, 0.07, skin)); if (L.ears === "long") B.box(0, 0.04, 0.18, 0.07, 0.08, 0.08, shade(skin, -0.1));
        if (L.fur) { B.box(0, 0.16, -0.02, 0.44, 0.2, 0.4, cloth, "leaf"); for (const k of [-1, 1]) B.box(k * 0.19, -0.04, 0, 0.08, 0.26, 0.34, cloth, "leaf"); for (const k of [-1, 1]) B.cone(k * 0.16, 0.34, 0, 0.08, 0.14, 0.08, "#f2ecdc", "bone"); }
        if (L.bald) B.box(0, 0.24, -0.02, 0.35, 0.03, 0.33, shade(skin, 0.1)); else if (hat && HATS[hat]) HATS[hat](B, { ...L, trim, cloth }, hair);
      });
    });
  });
}

// ---------------------------------------------------------------- beasts
function blob(B, L, s) {
  const b = L.body, hop = s.walk ? Math.abs(sin(s.phase * 0.7)) : 0, sq = 1 + sin(s.t * 3 + s.seed) * 0.05 - hop * 0.12 + s.wind * 0.22 - s.swing * 0.2, y = hop * 0.22; const w = 0.72 * (2 - sq), h = 0.56 * sq;
  B.ball(0, y - 0.04, 0, w, h, w, L.dark ?? shade(b, -0.3)); B.ball(0, y + 0.02, 0.01, w * 0.95, h * 0.94, w * 0.95, b); B.ball(-0.12, y + h * 0.62, 0.1, 0.16, 0.12, 0.12, shade(b, 0.55), "plain", 0.3);
  for (const k of [-1, 1]) B.box(k * 0.13, y + h * 0.42, w * 0.44, 0.09, 0.13, 0.05, L.eye ?? "#241626", L.eye ? "glow" : "plain"); B.box(0, y + h * 0.28, w * 0.46, 0.13, 0.04, 0.04, "#241626"); if (L.spikes) for (let i = 0; i < 6; i++) { const a = i * 1.05 + s.t * 0.4; B.hip(cos(a) * 0.26, y + h * 0.72, sin(a) * 0.22, 0.12, 0.22, 0.12, L.eye, "glow"); }
}
function quad(B, L, s) {
  const big = L.bulk ? 1.45 : 1, b = L.body, st = s.phase * 1.3, hop = s.walk * Math.abs(sin(st)) * 0.05, L4 = [[-1, 1, 0], [1, 1, 3.1], [-1, -1, 3.1], [1, -1, 0]];
  for (const [x, z, p] of L4) B.joint(x * 0.13, 0.26, z * 0.2, sin(st + p) * 0.8 * s.walk, 0, 0, () => { B.box(0, -0.26, 0, 0.1 * big, 0.28, 0.11 * big, shade(b, -0.2)); });
  B.joint(0, 0.22 + hop, 0, -s.wind * 0.25 + s.swing * 0.3, 0, 0, () => {
    B.box(0, 0, -0.03, 0.34 * big, 0.3 * (big > 1 ? 1.2 : 1), 0.62, b, "leaf"); if (L.bulk) { B.ball(0, 0.16, 0.08, 0.5, 0.36, 0.46, shade(b, 0.06), "leaf"); } if (L.collar) { B.box(0, 0.14, 0.27, 0.31, 0.24, 0.07, L.collar); B.box(0, 0.12, 0.31, 0.07, 0.07, 0.04, "#ffd34d", "metal"); } B.box(0, -0.03, -0.02, 0.28, 0.08, 0.54, L.belly, L.glow ? "lava" : "plain"); if (L.glow) for (let i = 0; i < 3; i++) B.hip(0, 0.28, -0.22 + i * 0.18, 0.1, 0.16, 0.12, L.glow, "glow");
    B.joint(0, 0.18, 0.3, s.wind * -0.3 + sin(s.t * 1.7 + s.seed) * 0.05, 0, 0, () => { B.box(0, 0, 0.08, 0.3, 0.28, 0.28, b, "leaf"); B.box(0, -0.01, 0.26, 0.17, 0.15, 0.18, L.belly); B.box(0, 0.1, 0.35, 0.08, 0.06, 0.04, "#241626"); for (const k of [-1, 1]) { B.box(k * 0.1, 0.16, 0.22, 0.05, 0.06, 0.03, L.glow ?? "#241626", L.glow ? "glow" : "plain"); L.ears === "round" ? B.ball(k * 0.14, 0.24, 0.02, 0.15, 0.15, 0.07, L.belly) : B.hip(k * 0.1, 0.26, 0.04, 0.1, 0.16, 0.08, b); if (L.tusks) B.hip(k * 0.09, 0.02, 0.33, 0.05, 0.16, 0.05, "#fff4de", "bone"); } });
    B.joint(0, 0.22, -0.33, (L.tail === "thin" ? 1.1 : 0.7) + sin(s.t * 5 + s.seed) * 0.15, sin(s.t * 6) * 0.3, 0, () => { if (L.tail === "thin") B.box(0, -0.34, 0, 0.04, 0.4, 0.04, L.belly); else if (L.tail === "flame") for (let i = 0; i < 3; i++) B.hip(0, -0.1 - i * 0.12, -0.04, 0.14, 0.2, 0.14, i ? "#ff7a2e" : "#ffd34d", "glow"); else if (L.tail === "bushy") B.box(0, -0.36, 0, 0.14, 0.38, 0.14, b, "leaf"); else B.box(0, -0.12, 0, 0.06, 0.14, 0.06, b); });
  });
}
function flyer(B, L, s) {
  const b = L.body, f = sin(s.t * (L.moth ? 5 : 13) + s.seed), y = 0.12 + sin(s.t * 2.4 + s.seed) * 0.07; B.joint(0, y, 0, s.wind * -0.3 + s.swing * 0.5, 0, 0, () => {
    B.ball(0, 0, 0, 0.36, 0.38, 0.34, b, "leaf"); B.box(0, 0.26, 0.05, 0.3, 0.26, 0.26, b); if (L.moth) { B.ball(0, -0.24, -0.1, 0.28, 0.4, 0.28, shade(b, 0.12), "leaf"); for (const k of [-1, 1]) B.joint(k * 0.07, 0.5, 0.08, 0.5, 0, k * -0.5, () => B.box(0, 0, 0, 0.03, 0.34, 0.05, L.mark, "plain", 0.4)); }
    for (const k of [-1, 1]) { B.box(k * 0.08, 0.36, 0.18, 0.07, 0.08, 0.03, L.glow ?? "#ffe14d", "glow"); if (!L.moth) B.hip(k * 0.1, 0.5, 0.02, L.horns ? 0.07 : 0.12, 0.18, 0.07, L.horns ? "#f2ecdc" : b); B.joint(k * 0.14, 0.24, -0.06, 0, k * -0.2, k * (0.25 + f * 0.75), () => { if (L.moth) { B.box(k * 0.36, 0, 0, 0.7, 0.04, 0.62, L.wing, "cloth"); B.box(k * 0.38, 0.03, 0.05, 0.3, 0.03, 0.26, L.mark, "plain", 0.5); B.box(k * 0.28, -0.02, -0.38, 0.46, 0.04, 0.36, shade(L.wing, -0.2), "cloth"); } else { B.box(k * 0.2, 0, 0, 0.4, 0.035, 0.3, L.wing, "cloth"); B.box(k * 0.44, 0, -0.06, 0.2, 0.03, 0.18, shade(L.wing, -0.15), "cloth"); } }); if (!L.moth) B.box(k * 0.08, -0.1, 0.02, 0.06, 0.12, 0.06, shade(b, -0.25)); }
    if (!L.moth && L.horns) B.joint(0, 0.06, -0.16, 0.9 + f * 0.1, 0, 0, () => { B.box(0, -0.3, 0, 0.04, 0.32, 0.04, b); B.hip(0, -0.3, 0, 0.1, -0.12, 0.1, b); });
  });
}
function spider(B, L, s) {
  const b = L.body, y = 0.24 + sin(s.t * 2 + s.seed) * 0.015; for (let i = 0; i < 8; i++) { const k = i < 4 ? -1 : 1, j = i % 4, a = (j - 1.5) * 0.5, lift = Math.max(0, sin(s.phase * 1.5 + (j + (k > 0 ? 1 : 0)) * Math.PI)) * s.walk * 0.4; B.joint(k * 0.14, y + 0.06, 0.12 - j * 0.09, 0, k * a * -1, k * (0.75 + lift), () => { B.box(k * 0.17, 0, 0, 0.36, 0.055, 0.055, L.legs); B.joint(k * 0.34, 0.01, 0, 0, 0, k * -1.75, () => B.box(k * 0.2, 0, 0, 0.42, 0.045, 0.045, L.legs)); }); }
  B.joint(0, y, 0, -s.wind * 0.35 + s.swing * 0.3, 0, 0, () => { B.ball(0, -0.04, -0.3, 0.52, 0.48, 0.58, b, "leaf"); B.box(0, 0.36, -0.34, 0.12, 0.08, 0.2, L.mark, "plain", 0.35); B.box(0, 0.3, -0.52, 0.18, 0.08, 0.1, L.mark, "plain", 0.35); B.ball(0, -0.04, 0.08, 0.34, 0.3, 0.34, shade(b, -0.1)); for (const [x, h, r] of [[-0.09, 0.14, 0.08], [0.09, 0.14, 0.08], [-0.04, 0.22, 0.05], [0.04, 0.22, 0.05]]) B.box(x, h, 0.22, r, r, 0.03, L.mark, "glow"); for (const k of [-1, 1]) B.hip(k * 0.06, 0.02, 0.24, 0.05, -0.13, 0.05, "#fff4de", "bone"); if (L.crown) { B.cyl(0, 0.26, 0.06, 0.28, 0.07, 0.28, "#ffd34d", "metal", 0.2); for (let i = 0; i < 5; i++) B.hip(cos(i * 1.257) * 0.11, 0.32, 0.06 + sin(i * 1.257) * 0.11, 0.07, 0.12, 0.07, "#ffd34d", "metal", 0.2); } });
}
function ghost(B, L, s) {
  const y = 0.1 + sin(s.t * 2 + s.seed) * 0.06, b = L.body; B.joint(0, y, 0, s.wind * -0.3 + s.swing * 0.4 + s.walk * 0.15, 0, 0, () => { B.box(0, 0.2, 0, 0.42, 0.34, 0.34, b, "plain", 0.45); B.ball(0, 0.3, 0, 0.44, 0.42, 0.38, b, "plain", 0.45); for (let i = 0; i < 4; i++) B.hip(-0.15 + i * 0.1, 0.22, (i % 2) * 0.1 - 0.05, 0.13, -0.2 - sin(s.t * 4 + i * 1.7) * 0.06, 0.2, shade(b, -0.1), "plain", 0.4); for (const k of [-1, 1]) { B.box(k * 0.09, 0.44, 0.18, 0.08, 0.12, 0.03, "#24324a"); B.joint(k * 0.22, 0.42, 0.04, -1.1 - s.wind * 0.8, 0, k * 0.2, () => B.box(0, -0.22, 0, 0.09, 0.24, 0.09, b, "plain", 0.45)); } B.box(0, 0.33, 0.18, 0.1, 0.07, 0.03, "#24324a"); });
}
function golem(B, L, s) {
  const b = L.body, m = L.metal ? "metal" : "rock", d = L.dark, st = sin(s.phase * 0.7) * s.walk, bob = Math.abs(cos(s.phase * 0.7)) * 0.04 * s.walk; for (const k of [-1, 1]) B.joint(k * 0.17, 0.26, 0, -k * st * 0.6, 0, 0, () => { B.box(0, -0.26, 0, 0.23, 0.28, 0.26, d, m); B.box(0, -0.27, 0.03, 0.27, 0.1, 0.34, b, m); });
  B.joint(0, 0.26 + bob, 0, -s.wind * 0.25 + s.swing * 0.35, 0, st * 0.05, () => {
    B.box(0, -0.02, 0, 0.5, 0.2, 0.34, d, m); B.box(0, 0.14, 0, 0.74, 0.4, 0.44, b, m); B.ball(0, 0.22, 0.13, 0.24, 0.24, 0.24, L.core, "glow"); for (const k of [-1, 1]) { B.box(k * 0.28, 0.5, -0.02, 0.26, 0.12, 0.34, d, m); if (L.moss) B.ball(k * 0.28, 0.54, 0, 0.32, 0.2, 0.34, "#8fbf4a", "leaf"); if (!L.metal) B.hip(k * 0.3, 0.6, -0.06, 0.16, 0.22, 0.16, b, m); }
    const up = s.wind > 0 ? -0.3 - s.wind * 2.3 : s.swing > 0 ? -2.6 + (1 - s.swing) * 2.9 : 0; for (const k of [-1, 1]) B.joint(k * 0.46, 0.48, 0, up || k * st * 0.5, 0, k * -0.08, () => { B.box(0, -0.3, 0, 0.2, 0.34, 0.22, d, m); B.box(0, -0.58, 0.02, 0.29, 0.3, 0.32, b, m); });
    B.joint(0, 0.54, 0.06, sin(s.t + s.seed) * 0.05, sin(s.t * 0.6) * 0.15, 0, () => { B.box(0, 0, 0, 0.34, 0.28, 0.32, b, m); B.box(0, 0.12, 0.155, 0.26, 0.07, 0.04, L.core, "glow"); if (L.crown) { B.cyl(0, 0.27, 0, 0.42, 0.08, 0.42, "#ffe08a", "metal", 0.3); for (let i = 0; i < 6; i++) B.hip(cos(i * 1.047) * 0.17, 0.34, sin(i * 1.047) * 0.17, 0.09, 0.2, 0.09, "#ffe08a", "metal", 0.3); } if (L.horns) for (const k of [-1, 1]) B.joint(k * 0.17, 0.22, 0, 0, 0, k * -0.8, () => B.cone(0, 0, 0, 0.13, 0.34, 0.13, "#f2fdff", "metal")); if (L.beard) for (let i = 0; i < 5; i++) B.hip(-0.12 + i * 0.06, 0.06, 0.17, 0.08, -0.22 - (i % 2) * 0.1, 0.08, L.beard, "metal"); });
    if (L.moss) { B.cyl(0, 0.56, -0.26, 0.12, 0.4, 0.12, "#6b5040", "bark"); B.ball(0, 0.86, -0.26, 0.44, 0.4, 0.44, "#a9c94a", "leaf"); }
  });
}
function treant(B, L, s) {
  const st = sin(s.phase * 0.6) * s.walk; for (const k of [-1, 1]) B.joint(k * 0.14, 0.24, 0, -k * st * 0.5, 0, 0, () => { B.box(0, -0.24, 0.02, 0.18, 0.28, 0.24, L.bark, "bark"); }); B.joint(0, 0.2, 0, -s.wind * 0.2 + s.swing * 0.3, 0, st * 0.06, () => { B.cyl(0, 0, 0, 0.44, 0.75, 0.42, L.bark, "bark"); for (const k of [-1, 1]) { B.box(k * 0.09, 0.42, 0.2, 0.09, 0.07, 0.04, "#ffb52e", "glow"); B.joint(k * 0.22, 0.52, 0, s.wind > 0 ? -s.wind * 2.4 : s.swing > 0 ? -2.4 + (1 - s.swing) * 2.8 : k * st * 0.5, 0, k * -0.35, () => { B.box(0, -0.44, 0, 0.13, 0.48, 0.13, L.bark, "bark"); for (let i = -1; i < 2; i++) B.box(i * 0.05, -0.56, 0.03, 0.04, 0.14, 0.05, shade(L.bark, -0.2), "bark"); }); } B.box(0, 0.26, 0.2, 0.2, 0.07, 0.04, "#2a1a1a"); B.ball(0, 0.66, 0, 0.84, 0.56, 0.8, L.leaf, "leaf"); B.ball(-0.22, 0.88, 0.05, 0.5, 0.42, 0.5, shade(L.leaf, 0.1), "leaf"); });
}
function eye(B, L, s) { const y = 0.1 + sin(s.t * 1.8 + s.seed) * 0.08; B.joint(0, y, 0, sin(s.t) * 0.08 - s.wind * 0.2, sin(s.t * 0.8 + s.seed) * 0.15, 0, () => { B.ball(0, 0, 0, 0.62, 0.62, 0.6, "#fff4ee"); B.ball(0, 0.02, -0.04, 0.66, 0.66, 0.6, L.body); B.ball(0, 0.1, 0.16, 0.42, 0.42, 0.28, "#fff8f0"); B.ball(0, 0.18, 0.28, 0.25, 0.25, 0.12, L.iris, "glow"); B.box(0, 0.24, 0.39, 0.06, 0.14, 0.03, "#241626"); B.box(0, 0.5 - s.wind * 0.03, 0.2, 0.42, 0.1, 0.24, L.lid); for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3; B.joint(cos(a) * 0.18, 0.02, sin(a) * 0.18 - 0.05, sin(s.t * 3 + i) * 0.3, 0, cos(s.t * 2.6 + i) * 0.3, () => { B.box(0, -0.26, 0, 0.06, 0.28, 0.06, shade(L.body, -0.15)); B.ball(0, -0.32, 0, 0.1, 0.1, 0.1, L.iris, "plain", 0.5); }); } }); }
function serpent(B, L, s) {
  const n = 11; for (let i = n; i >= 0; i--) { const k = i / n, a = s.t * 2.2 - i * 0.62, x = sin(a) * 0.3 * k, z = -i * 0.17 + 0.2, y = i < 4 ? (4 - i) * 0.19 : 0, w = 0.42 * (1 - k * 0.62); B.ball(x, y, z, w, w * 0.95, w, i % 2 ? L.body : shade(L.body, 0.1), "shingle"); B.ball(x, y - 0.02, z + 0.04, w * 0.7, w * 0.6, w * 0.8, L.belly); if (i % 2 === 0 && i < 9) B.hip(x, y + w * 0.75, z, 0.07, 0.2 * (1 - k * 0.5), 0.16, L.fin, "glow"); }
  B.joint(0, 0.92, 0.3, -s.wind * 0.6 + s.swing * 0.7, sin(s.t * 1.1) * 0.2, 0, () => { B.box(0, 0, 0.06, 0.42, 0.26, 0.44, L.body, "shingle"); B.box(0, -0.05, 0.12, 0.34, 0.1, 0.44, L.belly); for (const k of [-1, 1]) { B.box(k * 0.17, 0.15, 0.2, 0.09, 0.08, 0.1, L.glow, "glow"); B.joint(k * 0.2, 0.14, -0.1, -0.7, 0, k * -0.9, () => B.hip(0, 0, 0, 0.09, 0.42, 0.18, L.fin, "glow")); B.hip(k * 0.12, 0, 0.3, 0.05, -0.18, 0.05, "#fff4de", "bone"); } });
}
function dragon(B, L, s) {
  const st = s.phase, f = sin(s.t * 3.2) * 0.35; for (const [x, z, p] of [[-1, 1, 0], [1, 1, 3.1], [-1, -1, 3.1], [1, -1, 0]]) B.joint(x * 0.24, 0.3, z * 0.24 - 0.04, sin(st + p) * 0.5 * s.walk, 0, 0, () => { B.box(0, -0.3, 0, 0.17, 0.34, 0.2, shade(L.body, -0.15), "shingle"); B.box(0, -0.31, 0.06, 0.2, 0.08, 0.26, L.horn, "bone"); });
  B.joint(0, 0.26, 0, -s.wind * 0.2 + s.swing * 0.25, 0, 0, () => {
    B.box(0, 0, -0.04, 0.52, 0.42, 0.8, L.body, "shingle"); B.box(0, -0.04, 0.02, 0.38, 0.14, 0.76, L.belly); for (let i = 0; i < 4; i++) B.hip(0, 0.4, -0.34 + i * 0.2, 0.09, 0.17, 0.14, L.horn, "bone"); for (let i = 0; i < 6; i++) B.box(sin(s.t * 2 - i * 0.5) * 0.06 * i, 0.12 - i * 0.03, -0.48 - i * 0.16, 0.3 - i * 0.04, 0.26 - i * 0.035, 0.2, L.body, "shingle"); B.hip(sin(s.t * 2 - 3) * 0.36, 0, -1.46, 0.24, 0.24, 0.16, L.glow, "glow");
    for (const k of [-1, 1]) B.joint(k * 0.24, 0.4, 0, 0, k * 0.25, k * (0.55 + f), () => { B.box(k * 0.34, 0, 0.16, 0.7, 0.07, 0.08, L.body); B.box(k * 0.34, -0.01, -0.1, 0.66, 0.03, 0.5, L.wing, "cloth"); B.joint(k * 0.68, 0, 0, 0, k * 0.3, k * -0.5, () => { B.box(k * 0.28, 0, 0.12, 0.56, 0.06, 0.07, L.body); B.box(k * 0.26, -0.01, -0.12, 0.5, 0.03, 0.44, shade(L.wing, 0.1), "cloth"); B.hip(k * 0.02, 0.03, 0.16, 0.08, 0.2, 0.08, L.horn, "bone"); }); });
    B.joint(0, 0.28, 0.32, -0.5 - s.wind * 0.35 + s.swing * 0.5, 0, 0, () => { B.box(0, -0.06, 0.08, 0.26, 0.42, 0.26, L.body, "shingle"); B.box(0, -0.06, 0.2, 0.18, 0.4, 0.06, L.belly); B.joint(0, 0.38, 0.1, 0.55 + s.wind * 0.3, sin(s.t) * 0.12, 0, () => { B.box(0, 0, 0.02, 0.34, 0.27, 0.32, L.body, "shingle"); B.box(0, -0.02, 0.24, 0.24, 0.16, 0.28, L.body, "shingle"); B.box(0, -0.06, 0.2, 0.2, 0.06, 0.32, s.wind > 0.2 ? L.glow : L.belly, s.wind > 0.2 ? "glow" : "plain"); for (const k of [-1, 1]) { B.box(k * 0.15, 0.15, 0.16, 0.06, 0.07, 0.09, L.glow, "glow"); B.joint(k * 0.12, 0.24, -0.08, -0.9, 0, k * -0.25, () => B.cone(0, 0, 0, 0.11, 0.36, 0.11, L.horn, "bone")); B.box(k * 0.07, 0.12, 0.38, 0.05, 0.05, 0.03, "#2a1a1a"); } }); });
  });
}
export const RIGS = { biped, blob, quad, flyer, spider, ghost, golem, tree: treant, eye, serpent, dragon, cap, mimic, crab, kraken, turret };

/** A look with every colour its rig needs: whatever the content left out is worked out from the body's colour. */
const FULL = new WeakMap();
function fullLook(rig, look) {
  if (rig === "biped") return look; let f = FULL.get(look); if (f) return f; const body = look.body ?? look.bark ?? "#8f7fae", dark = look.dark ?? shade(body, -0.3), pale = shade(body, 0.45);
  f = { bark: body, leaf: pale, belly: pale, legs: dark, mark: pale, wing: dark, horn: "#f2e3c4", fin: pale, core: "#ffe9a8", iris: "#ffd34d", lid: dark, ...(rig === "serpent" || rig === "dragon" ? { glow: "#ffd34d" } : null), ...look, body, dark }; FULL.set(look, f); return f;
}

/** Put one actor's body into B. a needs { x, y, z, dir, size, seed }; s as at the top. */
export function drawBody(B, rig, look, x, y, z, dir, size, s) {
  const fn = RIGS[rig ?? "biped"]; if (!fn) throw new Error(`No rig called "${rig}". Rigs: ${Object.keys(RIGS).join(", ")}`);
  B.flash = s.flash; B.pick = s.pick ? 1 : 0; B.fade = s.dead ? clamp((s.dead - 0.7) / 0.8) : s.fade ?? 0; B.glow = 0; const fall = s.dead ? Math.min(1, s.dead * 3.2) : 0;
  B.start(x, y + (fall ? 0.12 * fall * size : 0), z, dir, size, fall ? -1.45 * fall : 0); fn(B, fullLook(rig ?? "biped", look), s);
}
export const bodyHash = hash;
