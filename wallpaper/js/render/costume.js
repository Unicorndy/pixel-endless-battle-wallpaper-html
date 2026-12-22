// Costumes for the pixelfx rig. The rig (src/core/rig.js) solves a pose into a shaded grey dummy; here every pixel of that
// dummy is traced back to the body part it belongs to and repainted in a class's own materials, a hand-pixelled head is
// pinned to the head joint, and gear (capes, wings, shields, staffs) hangs off the skeleton. Upstream is not modified:
// this reads only what the core exports (posed, skeleton, posedParts, the dummy's palette).

import { posed, skeleton, posedParts, STAND, DUMMY_PAL, hex, mix, scale, painterFor } from "../../../src/core/index.js";
import { HEADS } from "./heads.js";

export const INK = hex("#15101f");
const u32 = (c) => c >>> 0;

/** A 4-step material ramp from one base colour: warm light, the colour, a cool shade, a deep shade. */
export function ramp4(base) {
  const b = hex(base);
  return [mix(b, hex("#fff3d6"), 0.34), b, mix(scale(b, 0.7), hex("#241a4a"), 0.16), mix(scale(b, 0.46), hex("#150c2c"), 0.28)].map(u32);
}

// ---- the dummy's own colours, so a rendered pixel can be read back as "tone n of a plate" or "ink"
const D = Object.fromEntries(Object.entries(DUMMY_PAL).map(([k, v]) => [k, u32(hex(v))]));
const TONE = new Map([[D.A, 0], [D.B, 1], [D.C, 2], [D.D, 3], [D.E, 1], [D.F, 2], [D.G, 3]]);
const D_INK = D.k, D_SEAM = D.J, D_MARK = D.m;

// the steel the rig draws weapons in (src/core/rig.js STEEL), by role
const STEEL = { hi: "#ffffff", a: "#e8edf6", b: "#a4afc6", d: "#68748f", gold: "#ffd84a", goldD: "#b8862a", grip: "#7a3a2a", gripD: "#4a2018", wood: "#8a5a32", woodD: "#5a3820", dark: "#3a3448", darkD: "#262033", olive: "#58663f", oliveA: "#7d8c58", oliveD: "#3a4529" };
const STEEL_ROLE = new Map(Object.entries(STEEL).map(([k, v]) => [u32(hex(v)), k]));
/** Weapon palettes: any role left out keeps the rig's own steel. */
export const WEAPON_PALS = {
  steel: {},
  dark: { hi: "#d8c8f0", a: "#8d82ac", b: "#5a4f7a", d: "#2f2848", gold: "#c7304a", goldD: "#7a1a30", grip: "#2a2238", gripD: "#17121f" },
  blood: { hi: "#ffd0c0", a: "#e0584a", b: "#a02030", d: "#5a1020", gold: "#2a2030", goldD: "#17121f", grip: "#3a2030", gripD: "#1f1018", dark: "#2a1a24", darkD: "#170e16" },
  bone: { hi: "#fffaf0", a: "#e4dcc8", b: "#b8ad96", d: "#8a806c", gold: "#8a806c", goldD: "#5e5648", grip: "#5e5648", gripD: "#3a352c", wood: "#b8ad96", woodD: "#8a806c" },
  holy: { hi: "#ffffff", a: "#fff6c4", b: "#ffe066", d: "#c48412", gold: "#ffffff", goldD: "#d8c890", wood: "#e8e0c8", woodD: "#b0a888" },
  rust: { hi: "#e8d0b8", a: "#b89478", b: "#8a6650", d: "#5a3e34", gold: "#6a5a48", goldD: "#4a3c30", wood: "#6a4a30", woodD: "#3e2a1c" },
  jade: { hi: "#e4ffe0", a: "#9ee6a8", b: "#4fae6a", d: "#256e44", gold: "#ffd84a", goldD: "#b8862a", wood: "#6a4a30", woodD: "#3e2a1c" },
  flame: { hi: "#fff8d6", a: "#ffd25a", b: "#ff8c2a", d: "#c9281f", gold: "#3a2030", goldD: "#1f1018", wood: "#3a2030", woodD: "#1f1018" },
  ice: { hi: "#ffffff", a: "#d8f4ff", b: "#9bdcff", d: "#2f7fcc", gold: "#c8e8ff", goldD: "#6aa0d0" },
  shadow: { hi: "#c684ff", a: "#8048b8", b: "#432468", d: "#1c1230", gold: "#a970e0", goldD: "#5e3290", dark: "#1c1230", darkD: "#0f0a18" },
  wood: { hi: "#f0d8a8", a: "#d8a464", b: "#b47c40", d: "#6a421e" },
};

// ---- which part of the body a pixel belongs to
const P = { pelvis: 1, waist: 2, chest: 3, neck: 4, head: 5, face: 6, upperN: 7, elbowN: 8, foreN: 9, handN: 10, upperF: 11, elbowF: 12, foreF: 13, handF: 14, thighN: 15, kneeN: 16, shinN: 17, footN: 18, thighF: 19, kneeF: 20, shinF: 21, footF: 22, weapon: 23, offWeapon: 24 };
const NPART = 25, RW = 24, RH = 38;
// what a costume calls each part
const SLOT = [null, "hips", "belt", "chest", "neck", "head", "head", "upper", "upper", "fore", "hand", "upper", "upper", "fore", "hand", "thigh", "thigh", "shin", "foot", "thigh", "thigh", "shin", "foot"];

// The rig says, for every pixel of a pose, which cell of the standing sprite it came from. So: which parts cover each cell
// of the standing sprite? (Several can: the near arm hangs in front of the chest.) That narrows a pixel down to a few
// candidate parts; the pose's own skeleton then picks the one that is really there.
const CANDS = (() => {
  const foot = Array.from({ length: NPART }, () => new Uint8Array(RW * RH));
  for (const part of posedParts({ ...STAND })) {
    if (part.part >= P.weapon) continue;
    for (let i = 0; i < part.n; i++) {
      if (u32(part.color[i]) === D_INK) continue;
      const c = part.xs[i] + 12, r = part.ys[i] + 38;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const x = c + dx, y = r + dy;
          if (x >= 0 && y >= 0 && x < RW && y < RH) foot[part.part][y * RW + x] = 1;
        }
    }
  }
  const out = [];
  for (let cell = 0; cell < RW * RH; cell++) {
    const list = [];
    for (let p = 1; p < P.weapon; p++) if (foot[p][cell]) list.push(p);
    out.push(list);
  }
  return out;
})();
const ALL_PARTS = Array.from({ length: P.weapon - 1 }, (_, i) => i + 1);

// each part as a capsule or a blob between the pose's joints, about as thick as the rig draws it
function primitives(J) {
  const up = (a, d) => [a[0], a[1] - d, a[2]], lerp3 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  const seg = (a, b, ra, rb) => [a, b, ra, rb], blob = (a, r) => [a, a, r, r];
  const heel = (ankle, toe) => lerp3(ankle, toe, -0.3);
  return [null,
    blob(J.pelvis, 4.4), seg(J.pelvis, J.chest, 3.3, 3.6), blob(up(J.chest, 1), 5.4), seg(J.neck, lerp3(J.neck, J.head, 0.55), 1.5, 1.4), blob(J.head, 3.5), blob([J.head[0] + 0.9, J.head[1] + 0.4, J.head[2] + 0.3], 2.9),
    seg(J.shoulderN, J.elbowN, 2.6, 1.8), blob(J.elbowN, 1.7), seg(J.elbowN, J.handN, 1.8, 1.4), blob(J.handN, 2.1),
    seg(J.shoulderF, J.elbowF, 2.6, 1.8), blob(J.elbowF, 1.7), seg(J.elbowF, J.handF, 1.8, 1.4), blob(J.handF, 2.1),
    seg(J.hipN, J.kneeN, 3.4, 2.4), blob(J.kneeN, 2.1), seg(J.kneeN, J.ankleN, 2.5, 1.6), seg(heel(J.ankleN, J.toeN), J.toeN, 1.9, 1.5),
    seg(J.hipF, J.kneeF, 3.4, 2.4), blob(J.kneeF, 2.1), seg(J.kneeF, J.ankleF, 2.5, 1.6), seg(heel(J.ankleF, J.toeF), J.toeF, 1.9, 1.5),
  ];
}

const INFO = new WeakMap();
/** For a rendered pose: its joints and, per pixel, the part it belongs to (0: unknown, 23/24: a weapon). */
function infoFor(pose, r) {
  let info = INFO.get(r);
  if (info) return info;
  const J = skeleton(pose).joints, prim = primitives(J), parts = new Uint8Array(r.n);
  for (let i = 0; i < r.n; i++) {
    const s = r.src[i], c = u32(r.color[i]);
    if (s < 0) {
      parts[i] = P.weapon;
      continue;
    }
    if (STEEL_ROLE.has(c) && !TONE.has(c) && c !== D_INK && c !== D_SEAM) {
      parts[i] = P.weapon;
      continue;
    }
    const cands = CANDS[s].length ? CANDS[s] : ALL_PARTS, x = r.xs[i] + 0.5, y = r.ys[i] + 0.5;
    let best = 0, bestZ = -1e9, near = 0, nearS = 1e9;
    for (const p of cands) {
      const [a, b, ra, rb] = prim[p], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
      const t = L2 > 1e-6 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)) : 0;
      const ex = a[0] + dx * t - x, ey = a[1] + dy * t - y, d2 = ex * ex + ey * ey, rr = ra + (rb - ra) * t, sc = Math.sqrt(d2) / rr;
      if (sc < nearS) { nearS = sc; near = p; }
      if (sc <= 1.25) {
        const z = a[2] + (b[2] - a[2]) * t + Math.sqrt(Math.max(0, rr * rr - d2));
        if (z > bestZ) { bestZ = z; best = p; }
      }
    }
    parts[i] = best || near;
  }
  INFO.set(r, (info = { J, parts }));
  return info;
}

// ---- costumes
/**
 * A costume from a plain description:
 *   { skin, chest, belt, hips, upper, fore, hand, thigh, shin, foot, neck   colours ("skin" reuses the skin)
 *     head: name in HEADS, headPal: { m, t, r, h, ... } colours for its letters, glow: eye glow colour
 *     robe: colour of a skirt filled in between the legs, weapon: a WEAPON_PALS name, emblem: chest mark colour
 *     gear: [[kind, options], ...] drawn from the skeleton: cape, wings, shield, staff, quiver, tail, pauldron, orb }
 */
export function makeCostume(spec) {
  const skin = spec.skin ?? "#e9b58c", col = (v, d) => ramp4(v === "skin" ? skin : v ?? d);
  const chest = spec.chest ?? "#5f6f94";
  const mats = {
    chest: col(chest), belt: col(spec.belt, "#6a4030"), hips: col(spec.hips ?? spec.thigh, chest), neck: col(spec.neck, skin),
    upper: col(spec.upper, chest), fore: col(spec.fore ?? spec.upper, chest), hand: col(spec.hand, skin),
    thigh: col(spec.thigh, "#38334a"), shin: col(spec.shin ?? spec.foot ?? spec.thigh, "#38334a"), foot: col(spec.foot ?? spec.shin, "#6a4030"), head: col(spec.headBase, skin),
  };
  const wp = { ...(typeof spec.weapon === "string" ? WEAPON_PALS[spec.weapon] : spec.weapon ?? {}) };
  const weapon = new Map();
  for (const [c, role] of STEEL_ROLE) weapon.set(c, u32(hex(wp[role] ?? STEEL[role])));
  const sk = ramp4(skin), hp = spec.headPal ?? {};
  const two = (k, base) => (base ? ramp4(base) : null);
  const m = two("m", hp.m ?? chest), t = two("t", hp.t ?? "#ffd84a"), r = two("r", hp.r ?? "#d42a30"), h = two("h", hp.h ?? "#5a3420"), b = two("b", hp.b ?? "#e4dcc8");
  const a = two("a", hp.a ?? "#3a6ac8"), c = two("c", hp.c ?? "#6a4030"), w = two("w", hp.w ?? "#f4f0ea");
  const glow = u32(hex(spec.glow ?? hp.g ?? "#ff4030"));
  const headPal = {
    k: INK, s: sk[1], S: sk[2], d: sk[3], e: INK, g: glow, w: u32(hex(hp.w ?? "#f4f0ea")), W: w[2], x: u32(hex(hp.x ?? "#241c30")),
    h: h[1], H: h[2], m: m[1], M: m[2], l: m[0], t: t[1], T: t[2], r: r[1], R: r[2], b: b[1], B: b[2], a: a[1], A: a[2], c: c[1], C: c[2],
  };
  const head = HEADS[spec.head ?? "bare"];
  if (!head) throw new Error(`no head called ${spec.head}`);
  return {
    id: spec.id ?? spec.head ?? "costume", mats, weapon, head, headPal, glow,
    robe: spec.robe ? ramp4(spec.robe) : null, emblem: spec.emblem ? u32(hex(spec.emblem)) : 0,
    // build: "thin" (bones: a pixel off every side) or "bulk" (brutes: a pixel on); noLegs: the legs are not drawn (a shroud hides them)
    build: spec.build ?? null, noLegs: !!spec.noLegs, ribs: spec.ribs ? u32(hex(spec.ribs)) : 0, robeFront: !!spec.robeFront,
    gear: (spec.gear ?? []).map(([kind, o]) => ({ kind, o: o ?? {} })), colors: new WeakMap(), bodies: new WeakMap(),
  };
}

// the costume's colour for every pixel of a rendered pose (0: don't draw, the head sprite goes there)
function colorsFor(cos, r, info) {
  let out = cos.colors.get(r);
  if (out) return out;
  out = new Uint32Array(r.n);
  const { parts } = info;
  for (let i = 0; i < r.n; i++) {
    const part = parts[i], c = u32(r.color[i]);
    if (part === P.head || part === P.face) continue;
    if (cos.noLegs && part >= P.thighN && part <= P.footF) continue;
    if (part >= P.weapon) {
      out[i] = c === D_INK ? INK : cos.weapon.get(c) ?? c;
      continue;
    }
    if (c === D_INK) { out[i] = INK; continue; }
    const mat = cos.mats[SLOT[part] ?? "chest"];
    if (c === D_SEAM) out[i] = u32(mix(mat[3], INK, 0.35));
    else if (c === D_MARK) out[i] = cos.emblem || mat[0];
    else out[i] = mat[TONE.get(c) ?? 2];
    // a ribcage: dark gaps between the ribs, and nothing but spine at the waist
    if (cos.ribs && (part === P.chest || part === P.waist) && out[i] !== INK && (part === P.waist ? (r.xs[i] & 1) === 0 : ((r.ys[i] % 2) + 2) % 2 === 0)) out[i] = cos.ribs;
  }
  cos.colors.set(r, out);
  return out;
}

// The body as it will be drawn: { n, xs, ys, cs }. Plain costumes use the rig's own pixels; a "thin" build loses its outer
// line and is inked again one pixel in, a "bulk" build gains a line one pixel out. Weapons are never changed, and go on top.
function bodyFor(cos, r, info) {
  let out = cos.bodies.get(r);
  if (out) return out;
  const colors = colorsFor(cos, r, info);
  if (!cos.build) {
    cos.bodies.set(r, (out = { n: r.n, xs: r.xs, ys: r.ys, cs: colors }));
    return out;
  }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < r.n; i++) { const x = r.xs[i], y = r.ys[i]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  x0 -= 2; y0 -= 2;
  const w = x1 - x0 + 3, h = y1 - y0 + 3, G = new Uint32Array(w * h), Wp = new Uint8Array(w * h), { parts } = info;
  const weap = [];
  for (let i = 0; i < r.n; i++) {
    const j = (r.ys[i] - y0) * w + r.xs[i] - x0;
    if (parts[i] >= P.weapon) { Wp[j] = 1; if (colors[i]) weap.push(r.xs[i], r.ys[i], colors[i]); }
    else if (colors[i]) G[j] = colors[i];
  }
  const N = [-1, 1, -w, w], res = Uint32Array.from(G);
  // a pixel past the last row is the ground: nothing grows or shrinks through the soles of the feet
  const floor = (j) => ((j / w) | 0) + y0 >= 0;
  if (cos.build === "bulk") {
    for (let j = w; j < G.length - w; j++) {
      if (G[j]) {
        // the old outline becomes body: the colour of whatever lies inside it
        if (G[j] !== INK) continue;
        let edge = false, fill = 0;
        for (const d of N) { const c = G[j + d]; if (!c && !Wp[j + d]) edge = true; else if (c && c !== INK && !fill) fill = c; }
        if (edge && fill) res[j] = fill;
      } else if (!Wp[j] && !floor(j)) {
        for (const d of N) if (G[j + d] === INK) { res[j] = INK; break; }
      }
    }
    // the new outer line must close: any body colour now touching nothing is inked
    for (let j = w; j < res.length - w; j++) {
      if (!res[j] || res[j] === INK) continue;
      for (const d of N) if (!res[j + d] && !Wp[j + d] && !floor(j + d)) { res[j] = INK; break; }
    }
  } else {
    // the outer line goes...
    const gone = new Uint8Array(G.length), bare = new Uint8Array(G.length);
    for (let j = w; j < G.length - w; j++) {
      if (G[j] !== INK) continue;
      for (const d of N) if (!G[j + d] && !Wp[j + d] && !floor(j + d)) { gone[j] = 1; break; }
    }
    for (let j = 0; j < G.length; j++) if (gone[j]) res[j] = 0;
    // ...and what it bared takes its place, unless that would leave no colour at all (a limb only two pixels wide)
    for (let j = w; j < G.length - w; j++) {
      if (!res[j]) continue;
      for (const d of N) if (!res[j + d] && !Wp[j + d] && !floor(j + d)) { bare[j] = 1; break; }
    }
    for (let j = w; j < G.length - w; j++) {
      if (!bare[j] || res[j] === INK) continue;
      for (const d of N) if (res[j + d] && !bare[j + d]) { res[j] = INK; break; }
    }
  }
  let n = 0;
  for (let j = 0; j < res.length; j++) if (res[j]) n++;
  const total = n + weap.length / 3, xs = new Int16Array(total), ys = new Int16Array(total), cs = new Uint32Array(total);
  n = 0;
  for (let j = 0; j < res.length; j++) if (res[j]) { xs[n] = (j % w) + x0; ys[n] = ((j / w) | 0) + y0; cs[n++] = res[j]; }
  for (let k = 0; k < weap.length; k += 3) { xs[n] = weap[k]; ys[n] = weap[k + 1]; cs[n++] = weap[k + 2]; }
  cos.bodies.set(r, (out = { n, xs, ys, cs }));
  return out;
}

// ---- gear, drawn in the fighter's own space (facing right, feet at 0, 0) from the pose's joints
// Every piece takes (g: a painter, J: the joints, o: its options, ctx: { t, sway, spread, ramp, front, head: [x, y] }).
// Anything that moves does so from ctx.t (the fighter's own age) and ctx.sway (cloth trailing behind movement and wind),
// so a paused picture holds still. LAYER says whether a piece goes behind the body, in front of it, or both (it orbits).
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const HOT = [0xffd6f8ff, 0xff5ad2ff, 0xff2a8cff, 0xff1f28c9]; // fire, hottest first (abgr)
const blobs = (g, list, colorOf) => {
  for (const [x, y, r] of list) g.circle(x, y, r + 1, INK);
  list.forEach(([x, y, r], i) => g.circle(x, y, r, colorOf(i)));
};
const GEAR = {
  /** A cape from the shoulders: { color, len (0..1 of the way to the floor), wide, trim, ragged } */
  cape(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#a02030"), len = o.len ?? 0.8, wide = o.wide ?? 1, x = J.neck[0], top = J.neck[1] + 2, bot = top + (-3 - top) * len, s = ctx.sway, n = 5;
    const edge = (u) => x - 5 * wide - (4.5 * wide + s * 2.4) * u - Math.sin(ctx.t * 3.1 - u * 3.6) * 1.2 * u;
    const back = [], front = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, y = top + (bot - top) * u;
      back.push([edge(u), y - (i === n ? 1 : 0)]);
      front.push([x + 1 - (1.4 + s * 0.5) * u - Math.sin(ctx.t * 3.1 - u * 3.6) * 0.4 * u, y]);
    }
    const pts = back.slice(), b0 = back[n], f0 = front[n], hem = [b0];
    if (o.ragged) for (let i = 1; i < 4; i++) hem.push([b0[0] + (f0[0] - b0[0]) * (i / 4), bot + (i & 1 ? -2.6 : 1.2) + Math.sin(ctx.t * 3.7 + i * 1.9) * 0.5]);
    else hem.push([(b0[0] + f0[0]) / 2, bot + 1]);
    hem.push(f0);
    for (let i = 1; i < hem.length - 1; i++) pts.push(hem[i]);
    for (let i = n; i >= 0; i--) pts.push(front[i]);
    g.poly(pts, (px, py) => { const e = edge(c01((py - top) / Math.max(1, bot - top))); return px < e + 1.8 ? R[3] : px < e + 4.2 ? R[2] : R[1]; });
    g.polyline(back, INK); g.polyline(hem, INK);
    if (o.trim && !o.ragged) g.line(b0[0] + 1, b0[1] - 1, f0[0] - 1, f0[1] - 1, u32(hex(o.trim)));
  },
  /** Bat wings from the back: { color, span, bone, rate } */
  wings(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#5a1a2e"), bone = u32(hex(o.bone ?? "#2a0e1c")), span = o.span ?? 24, cx = J.chest[0] - 2, cy = J.chest[1] - 3;
    const flap = Math.sin(ctx.t * (o.rate ?? 2.6)) * 0.16 + (ctx.spread ?? 0) * 0.35;
    const wing = (dir, k, dim) => {
      const a0 = -Math.PI / 2 - dir * (0.95 - flap), tip = (a, L) => [cx + Math.cos(a) * L * k, cy + Math.sin(a) * L * k];
      const t1 = tip(a0, span), t2 = tip(a0 - dir * 0.62, span * 0.92), t3 = tip(a0 - dir * 1.25, span * 0.72), t4 = tip(a0 - dir * 1.9, span * 0.42);
      const mid = (a, b, d) => [(a[0] + b[0]) / 2 + (cx - (a[0] + b[0]) / 2) * d, (a[1] + b[1]) / 2 + (cy - (a[1] + b[1]) / 2) * d];
      const pts = [[cx, cy], t1, mid(t1, t2, 0.2), t2, mid(t2, t3, 0.24), t3, mid(t3, t4, 0.28), t4];
      g.poly(pts, (px, py) => (Math.hypot(px - cx, py - cy) > span * k * 0.62 ? R[dim ? 3 : 2] : R[dim ? 2 : 1]));
      for (const t of [t1, t2, t3, t4]) g.line(cx, cy, t[0], t[1], bone);
      for (let i = 1; i < pts.length; i++) g.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], INK);
      g.px(t1[0], t1[1], u32(hex(o.claw ?? "#e8dcc8")));
    };
    wing(-1, 0.8, true);
    wing(1, 1, false);
  },
  /** A shield on the far arm: { color, trim, big } */
  shield(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#3a5aa8"), T = ctx.ramp(o.trim ?? "#ffd84a"), big = !!o.big, x = Math.round(J.handF[0]) + 1, y = Math.round(J.handF[1]) - (big ? 2 : 1);
    const rows = big ? [4, 5, 5, 5, 5, 5, 5, 5, 4, 4, 3, 2, 1] : [3, 4, 4, 4, 4, 4, 3, 3, 2, 1], up = big ? 6 : 4;
    rows.forEach((hw, i) => {
      const py = y - up + i;
      for (let dx = -hw; dx <= hw; dx++) g.px(x + dx, py, Math.abs(dx) === hw || i === 0 || i === rows.length - 1 ? T[dx < 0 ? 1 : 2] : dx < 0 ? R[0] : dx < 2 ? R[1] : R[2]);
      g.px(x - hw - 1, py, INK); g.px(x + hw + 1, py, INK);
    });
    for (let dx = -rows[0]; dx <= rows[0]; dx++) g.px(x + dx, y - up - 1, INK);
    g.px(x, y - up + rows.length, INK);
    if (big) { for (let d = -3; d <= 4; d++) g.px(x, y + d - 1, T[d < 0 ? 0 : 1]); for (let d = -3; d <= 3; d++) g.px(x + d, y - 1, T[d < 0 ? 0 : 2]); }
    else { g.px(x, y - 1, T[0]); g.px(x, y, T[1]); g.px(x - 1, y, T[1]); g.px(x + 1, y, T[2]); g.px(x, y + 1, T[2]); }
  },
  /** A staff in the far hand with a glowing head: { wood, orb, len, head: "orb" | "crook" | "skull" | "crystal" | "flame" } */
  staff(g, J, o, ctx) {
    const W = ctx.ramp(o.wood ?? "#8a5a32"), orb = u32(hex(o.orb ?? "#9bdcff")), hx = J.handF[0], hy = J.handF[1], len = o.len ?? 22;
    const tx = hx - 2 + (o.tilt ?? 0), ty = hy - len, bx = hx + 1.5, by = Math.min(-1, hy + 14);
    g.line(tx + 1, ty, bx + 1, by, W[3]);
    g.line(tx, ty, bx, by, W[1]);
    if (o.head === "crook") {
      g.line(tx, ty, tx + 3, ty - 3, W[1]); g.line(tx + 3, ty - 3, tx + 5, ty - 1, W[1]); g.px(tx + 4, ty + 1, orb);
    } else if (o.head === "skull") {
      const B = ctx.ramp("#e4dcc8");
      g.circle(tx, ty - 2, 2.6, B[1]); g.px(tx - 1, ty - 2, INK); g.px(tx + 1, ty - 2, orb); g.px(tx, ty, B[2]);
    } else if (o.head === "crystal") {
      g.poly([[tx, ty - 8], [tx + 3, ty - 3], [tx, ty + 1], [tx - 3, ty - 3]], (px) => (px < tx - 0.5 ? 0xffffffff : px < tx + 1.2 ? orb : u32(mix(orb, hex("#1c2a6a"), 0.4))));
      g.px(tx - 2, ty, W[0]); g.px(tx + 2, ty, W[0]);
    } else if (o.head === "flame") {
      g.px(tx - 2, ty, W[0]); g.px(tx + 2, ty, W[0]); g.px(tx - 2, ty - 1, W[1]); g.px(tx + 2, ty - 1, W[1]);
      for (let i = -1; i <= 1; i++) { const h = 4 + (i ? 0 : 3) + Math.sin(ctx.t * 6.3 + i * 2) * 1.3; g.tri(tx + i * 1.5 - 1.3, ty - 1, tx + i * 1.5 + 1.3, ty - 1, tx + i * 1.2 - ctx.sway * 1.5, ty - 1 - h, i ? HOT[2] : HOT[1]); }
      g.px(tx, ty - 2, HOT[0]);
    } else {
      g.circle(tx, ty - 2, 2.7, orb);
      g.px(tx - 1, ty - 3, 0xffffffff);
      g.px(tx - 2, ty, W[1]); g.px(tx + 2, ty, W[1]);
    }
    g.glow(tx, ty - 2, 9 + Math.sin(ctx.t * 2.2) * 1, orb, 0.4);
  },
  /** A quiver on the back, arrows showing over the shoulder: { color, feather, feather2 } */
  quiver(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#6a4030"), x = J.chest[0] - 5, y = J.chest[1], f1 = u32(hex(o.feather ?? "#f4f0ea")), f2 = u32(hex(o.feather2 ?? "#d42a30"));
    g.line(x - 3, y - 7, x, y + 5, INK); g.line(x - 2, y - 7, x + 1, y + 5, R[1]); g.line(x - 1, y - 7, x + 2, y + 5, R[2]); g.line(x, y - 7, x + 3, y + 5, INK);
    for (const [dx, dy, c] of [[-4, -10, f1], [-2, -11, f2], [0, -10, f1]]) { g.px(x + dx, y + dy, c); g.px(x + dx, y + dy + 1, c); g.px(x + dx + 1, y + dy + 2, R[0]); g.px(x + dx - 1, y + dy, INK); }
  },
  /** A tail from the hips: { color, tip } */
  tail(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#8a1f2e"), x0 = J.pelvis[0] - 2, y0 = J.pelvis[1] + 1, w = Math.sin(ctx.t * 3.1) * 2, L = o.len ?? 13;
    let px = x0, py = y0;
    for (let i = 1; i <= 12; i++) {
      const u = i / 12, x = x0 - u * L, y = y0 + Math.sin(u * 3.4) * 5 - u * u * (6 + w);
      g.line(px, py + 1, x, y + 1, INK); g.line(px, py, x, y, R[1]);
      if (o.thick && u < 0.6) g.line(px, py - 1, x, y - 1, R[0]);
      px = x; py = y;
    }
    g.tri(px - 3, py - 1, px + 1, py - 3, px + 1, py + 2, u32(hex(o.tip ?? "#c7304a")));
  },
  /** A plate on the near shoulder: { color, spike, big, far (one on the far shoulder too) } */
  pauldron(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#8a93a8");
    const plate = (x, y, big) => {
      const l = big ? -5 : -3, r = big ? 3 : 2;
      for (let dx = l; dx <= r; dx++) g.px(x + dx, y - 3 - (big ? 1 : 0), INK);
      if (big) for (let dx = l; dx <= r; dx++) g.px(x + dx, y - 3, dx < -1 ? R[0] : R[1]);
      for (let dx = l; dx <= r; dx++) { g.px(x + dx, y - 2, dx < 0 ? R[0] : R[1]); g.px(x + dx, y - 1, dx < -1 ? R[1] : R[2]); }
      for (const yy of big ? [y - 3, y - 2, y - 1, y] : [y - 2, y - 1]) { g.px(x + l - 1, yy, INK); g.px(x + r + 1, yy, INK); }
      for (let dx = l; dx <= r; dx++) g.px(x + dx, y, dx < 1 ? R[2] : R[3]);
      if (big) for (let dx = l; dx <= r; dx++) g.px(x + dx, y + 1, INK);
      if (o.spike) {
        const top = y - (big ? 5 : 4);
        g.px(x - 1, top, R[0]); g.px(x - 1, top - 1, R[0]); g.px(x - 2, top, INK); g.px(x, top, INK); g.px(x - 1, top - 2, INK);
        if (big) { g.px(x - 4, top + 1, R[0]); g.px(x - 4, top, R[0]); g.px(x - 5, top + 1, INK); g.px(x - 3, top + 1, INK); g.px(x - 4, top - 1, INK); g.px(x - 1, top - 2, R[0]); g.px(x - 1, top - 3, INK); }
      }
    };
    if (o.far) plate(Math.round(J.shoulderF[0]) + 1, Math.round(J.shoulderF[1]), false);
    plate(Math.round(J.shoulderN[0]), Math.round(J.shoulderN[1]), !!o.big);
  },
  /** A little light that circles the fighter: { color, rate } */
  orb(g, J, o, ctx) {
    const c = u32(hex(o.color ?? "#c684ff")), a = ctx.t * (o.rate ?? 2), x = J.chest[0] + Math.cos(a) * 13, y = J.chest[1] - 8 + Math.sin(a * 2) * 3;
    if (Math.sin(a) > 0 !== !!ctx.front) return;
    g.px(x, y, 0xffffffff); g.px(x - 1, y, c); g.px(x + 1, y, c); g.px(x, y - 1, c); g.px(x, y + 1, c);
    g.glow(x, y, 7, c, 0.5);
  },
  /** Bandoliers or a sash across the chest: { color } */
  sash(g, J, o, ctx) {
    const c = ctx.ramp(o.color ?? "#d8a428"), x = J.chest[0], y = J.chest[1];
    for (let i = -3; i <= 3; i++) g.px(x + i, y - 1 + Math.round(i * 0.9), i < 0 ? c[1] : c[2]);
  },
  /** A crest of feathers or horsehair on a helm, trailing behind: { color, len, up, dx } */
  plume(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#d42a30"), len = o.len ?? 9, s = ctx.sway * 2.2 + Math.sin(ctx.t * 2.6) * 0.7, x0 = ctx.head[0] + (o.dx ?? -1), y0 = ctx.head[1] - (o.up ?? 5), list = [];
    for (let i = 0; i <= len; i++) { const u = i / len; list.push([x0 - u * u * (len * 0.75 + s * 1.5) - u * 1.5, y0 - Math.sin(u * 2.4) * len * 0.5 + u * u * len * 0.3, 2.2 - u * 1.2]); }
    blobs(g, list, (i) => (i < len * 0.4 ? R[0] : i < len * 0.75 ? R[1] : R[2]));
  },
  /** A flag on a pole strapped to the back: { color, trim, h (pole), w, fh (flag) } */
  banner(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#2f4fa8"), T = u32(hex(o.trim ?? "#ffd84a")), W = ctx.ramp("#8a5a32");
    const x0 = Math.round(J.chest[0]) - 4, y0 = Math.round(J.chest[1]) + 6, x1 = x0 - 3 - Math.round(ctx.sway * 0.8), y1 = y0 - (o.h ?? 32), fw = o.w ?? 11, fh = o.fh ?? 8;
    g.line(x0 + 1, y0, x1 + 1, y1, W[3]); g.line(x0, y0, x1, y1, W[1]);
    g.px(x1, y1 - 1, T); g.px(x1, y1 - 2, INK);
    for (let i = 0; i < fw; i++) {
      const u = (i + 1) / fw, ph = Math.sin(ctx.t * 4.2 - i * 0.7), x = x1 - 1 - i, top = y1 + 1 + Math.round(ph * 1.4 * u + ctx.sway * 1.6 * u * u);
      const cut = i - (fw - 4); // a swallow tail
      let first = -1, last = -1;
      for (let k = 0; k < fh; k++) {
        if (cut > 0 && Math.abs(k - (fh - 1) / 2) < cut * 0.9) continue;
        g.px(x, top + k, k === 0 || k === fh - 1 ? T : k === (fh >> 1) && i > 1 && i < fw - 4 ? T : ph > 0.25 ? R[2] : R[1]);
        if (first < 0) first = k; last = k;
      }
      g.px(x, top - 1, INK); g.px(x, top + fh, INK);
      if (i === fw - 1) for (let k = 0; k < fh; k++) if (!(Math.abs(k - (fh - 1) / 2) < cut * 0.9)) g.px(x - 1, top + k, INK);
      void first; void last;
    }
  },
  /** A pack on the back with something dangerous sticking out of it: { color, bomb } */
  pack(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#6a4a30"), S = ctx.ramp(o.strap ?? "#b8862a"), x = Math.round(J.chest[0]) - 8, y = Math.round(J.chest[1]) + 1;
    g.rect(x - 5, y - 7, 10, 14, INK);
    g.rect(x - 4, y - 6, 8, 12, R[1]); g.rect(x - 4, y - 6, 2, 12, R[3]); g.rect(x - 2, y - 6, 2, 12, R[2]); g.rect(x - 4, y - 6, 8, 1, R[0]);
    g.rect(x - 4, y - 1, 8, 1, S[1]); g.px(x + 1, y - 1, S[0]);
    // a bedroll across the top
    g.rect(x - 6, y - 10, 12, 4, INK); g.rect(x - 5, y - 9, 10, 2, u32(hex(o.roll ?? "#4f7a9a"))); g.px(x - 5, y - 9, R[2]); g.px(x + 4, y - 9, R[2]);
    if (o.bomb !== false) {
      const bx = x - 1, by = y - 14, D = ctx.ramp("#3a3448");
      g.circle(bx, by, 4, INK); g.circle(bx, by, 3, D[1]); g.px(bx - 1, by - 1, D[0]); g.px(bx - 2, by, D[0]);
      g.px(bx + 1, by - 4, S[1]); g.px(bx + 2, by - 5, S[1]);
      const spark = Math.sin(ctx.t * 9) > 0 ? HOT[0] : HOT[1];
      g.px(bx + 3, by - 6, spark); g.px(bx + 3, by - 7, HOT[2]);
      g.glow(bx + 3.5, by - 5.5, 5, HOT[2], 0.35);
    }
  },
  /** A fur collar over the shoulders: { color } */
  mantle(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#8a6a48"), y = J.neck[1] + 3, x = J.chest[0], list = [];
    for (let i = 0; i <= 5; i++) { const dx = -7.5 + i * 2.7; list.push([x + dx, y + Math.abs(dx) * 0.22, i === 0 || i === 5 ? 2.2 : 2.6]); }
    blobs(g, list, (i) => (i < 2 ? R[0] : i < 4 ? R[1] : R[2]));
    for (let i = 0; i < 6; i++) g.px(x - 8 + i * 3, y + 3 + (i & 1), R[2]);
    void ctx;
  },
  /** A ridge of spiky fur down the back: { color } */
  mane(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#57536a"), n = o.n ?? 5, a = [ctx.head[0] - 3, ctx.head[1] - 2], b = [J.pelvis[0] - 3, J.pelvis[1] - 3];
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), x = a[0] + (b[0] - a[0]) * u - (i === 0 ? 0 : 1), y = a[1] + (b[1] - a[1]) * u, len = (o.len ?? 6) * (1 - u * 0.35), tx = x - len - ctx.sway * 1.5, ty = y - 2 + u * 3 + Math.sin(ctx.t * 2.4 + i) * 0.5;
      g.tri(x + 1, y - 2.5, x + 1, y + 2.5, tx, ty, i & 1 ? R[2] : R[1]);
      g.line(x + 1, y - 2.5, tx, ty, INK); g.line(x + 1, y + 2.5, tx, ty, INK);
    }
  },
  /** A tall collar standing behind the head: { color, h, trim } */
  collar(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#3a1c70"), x = Math.round(J.neck[0]), y = Math.round(J.neck[1]) + 2, h = o.h ?? 10, T = o.trim ? u32(hex(o.trim)) : R[0];
    const wing = (x0, x1, tx, c) => { g.poly([[x0, y], [x1, y], [tx, y - h]], c); g.line(x0, y, tx, y - h, INK); g.line(x1, y, tx, y - h, INK); g.px(tx, y - h, T); };
    wing(x - 8, x - 2, x - 8.5 - ctx.sway, R[2]);
    wing(x + 2, x + 7, x + 7.5, R[1]);
  },
  /** A ring of light behind the head: { color, r, up, spikes, k } */
  halo(g, J, o, ctx) {
    const c = u32(hex(o.color ?? "#ffe27a")), r = o.r ?? 7, cx = ctx.head[0] - 1, cy = ctx.head[1] - (o.up ?? 1) + Math.round(Math.sin(ctx.t * 1.5) * 0.6);
    g.ring(cx, cy, r, 1.3, c);
    if (o.spikes) for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4 + 0.39; g.line(cx + Math.cos(a) * r, cy + Math.sin(a) * r, cx + Math.cos(a) * (r + 3), cy + Math.sin(a) * (r + 3), c); }
    g.glow(cx, cy, r + 5, c, o.k ?? 0.2);
  },
  /** Ribbons streaming from the neck or the head: { color, len, tails, from: "neck" | "head", dy } */
  scarf(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#c7304a"), len = o.len ?? 10, s = ctx.sway, fly = c01(0.35 + s * 0.7), x0 = o.from === "head" ? ctx.head[0] - 4 : J.neck[0] - 3, y0 = o.from === "head" ? ctx.head[1] + (o.dy ?? 0) : J.neck[1] + 1;
    for (let k = 0; k < (o.tails ?? 2); k++) {
      let px = x0, py = y0 + k;
      for (let i = 1; i <= len; i++) {
        const u = i / len, x = x0 - i * (0.45 + 0.6 * fly) - k, y = y0 + k * 1.5 + u * u * len * 0.6 * (1 - fly) + Math.sin(ctx.t * 5.2 - i * 0.8 + k * 1.7) * (0.6 + fly) * u;
        g.line(px, py + 1, x, y + 1, R[3]); g.line(px, py, x, y, k ? R[2] : R[1]);
        px = x; py = y;
      }
      g.px(px - 1, py, R[0]);
    }
  },
  /** A cloth hanging from the belt: { color, trim, len } */
  tabard(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#2f4fa8"), T = u32(hex(o.trim ?? "#ffd84a")), x = Math.round(J.pelvis[0]) + 1, y = Math.round(J.pelvis[1]) - 1, len = o.len ?? 9;
    for (let i = 0; i < len; i++) {
      const u = i / len, sh = Math.round(-ctx.sway * 1.8 * u + Math.sin(ctx.t * 3 + i * 0.5) * 0.6 * u);
      for (let dx = -2; dx <= 2; dx++) g.px(x + dx + sh, y + i, i === len - 1 ? T : Math.abs(dx) === 2 ? R[2] : dx === 0 && i > 1 && i < 5 ? T : R[1]);
      g.px(x - 3 + sh, y + i, INK); g.px(x + 3 + sh, y + i, INK);
      if (i === len - 1) for (let dx = -2; dx <= 2; dx++) g.px(x + dx + sh, y + len, INK);
    }
  },
  /** Crystals that circle the fighter: { color, n, r, rate } */
  shards(g, J, o, ctx) {
    const c = u32(hex(o.color ?? "#9bdcff")), d = u32(mix(c, hex("#1c2a6a"), 0.45)), n = o.n ?? 3;
    for (let k = 0; k < n; k++) {
      const a = ctx.t * (o.rate ?? 1.3) + (k * Math.PI * 2) / n;
      if (Math.sin(a) > 0 !== !!ctx.front) continue;
      const x = Math.round(J.chest[0] + Math.cos(a) * (o.r ?? 15)), y = Math.round(J.chest[1] - 7 + Math.sin(a * 2 + k) * 2 + (k - (n - 1) / 2) * 6);
      g.px(x, y - 3, INK); g.px(x - 1, y - 2, INK); g.px(x + 1, y - 2, INK); g.px(x - 2, y - 1, INK); g.px(x + 2, y - 1, INK); g.px(x - 2, y, INK); g.px(x + 2, y, INK); g.px(x - 1, y + 1, INK); g.px(x + 1, y + 1, INK); g.px(x, y + 2, INK);
      g.px(x, y - 2, 0xffffffff); g.px(x - 1, y - 1, 0xffffffff); g.px(x, y - 1, c); g.px(x + 1, y - 1, d); g.px(x - 1, y, c); g.px(x, y, c); g.px(x + 1, y, d); g.px(x, y + 1, d);
      g.glow(x + 0.5, y - 0.5, 6, c, 0.3);
    }
  },
  /** An open book that floats at the shoulder: { color, glow } */
  tome(g, J, o, ctx) {
    const C = ctx.ramp(o.color ?? "#7a44c8"), x = Math.round(J.chest[0]) + (o.dx ?? 13), y = Math.round(J.chest[1] - 12 + Math.sin(ctx.t * 1.9) * 1.6), W = 0xfffaf4f0 >>> 0, Wd = 0xffc8c0d0 >>> 0;
    g.rect(x - 4, y - 1, 9, 5, INK); g.px(x - 4, y - 1, 0); g.px(x + 4, y - 1, 0);
    for (let dx = -3; dx <= 3; dx++) { if (!dx) continue; g.px(x + dx, y, W); g.px(x + dx, y + 1, Math.abs(dx) === 2 ? Wd : W); g.px(x + dx, y + 2, C[Math.abs(dx) > 1 ? 1 : 2]); }
    g.px(x - 3, y - 1, W); g.px(x - 2, y - 1, W); g.px(x + 2, y - 1, W); g.px(x + 3, y - 1, W);
    g.glow(x + 0.5, y, 8, u32(hex(o.glow ?? "#f08cff")), 0.28);
  },
  /** A ragged skirt of cloth that hides the legs (see noLegs): { color, hem } */
  shroud(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#2a3a4a"), px = J.pelvis[0], top = J.pelvis[1] - 2, hem = o.hem ?? -1, s = ctx.sway, xr = px + 6 - s * 1.5, xl = px - 8 - s * 3.5, teeth = 5;
    const pts = [[px - 4.5, top], [px + 4.5, top], [xr + 1, hem - 5]];
    for (let i = 0; i <= teeth; i++) { const u = i / teeth; pts.push([xr + (xl - xr) * u, hem - (i & 1 ? 0 : 4.5) + Math.sin(ctx.t * 3.3 + i * 1.4) * 1.1]); }
    pts.push([xl - 1, hem - 7]);
    g.poly(pts, (x, y) => { const e = px - 3 - (5 + s * 3.5) * c01((y - top) / Math.max(1, hem - top)); return x < e + 2 ? R[3] : (Math.round(x) + 40) % 4 === 0 ? R[3] : R[2]; });
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if (i !== 0) g.line(a[0], a[1], b[0], b[1], INK); }
  },
  /** A crest of living flame on the head: { n, h, w, up } */
  flames(g, J, o, ctx) {
    const n = o.n ?? 5, w = o.w ?? 2, y0 = ctx.head[1] - (o.up ?? 4), xc = ctx.head[0] - 1;
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < n; i++) {
        const mid = 1 - Math.abs(i - (n - 1) / 2) / n, x = xc - ((n - 1) * w) / 2 + i * w, h = ((o.h ?? 7) * (0.6 + 0.4 * Math.sin(ctx.t * 6.1 + i * 2.1)) * mid + 2) * (pass ? 0.55 : 1);
        g.tri(x - w * (pass ? 0.5 : 0.9), y0, x + w * (pass ? 0.5 : 0.9), y0, x - ctx.sway * 2.2 - 0.5 + Math.sin(ctx.t * 4.3 + i) * 0.8, y0 - h, pass ? HOT[1] : i & 1 ? HOT[3] : HOT[2]);
      }
    g.glow(xc, y0 - 3, 10, HOT[2], 0.3);
  },
  /** Prayer beads round the neck: { color } */
  beads(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#8a3a20"), x = Math.round(J.neck[0]) + 1, y = Math.round(J.neck[1]) + 2;
    for (const [dx, dy] of [[-4, 0], [-3, 2], [-1, 3], [1, 3], [3, 2], [4, 0]]) { g.px(x + dx, y + dy, R[dx < 0 ? 0 : 1]); g.px(x + dx, y + dy + 1, INK); }
    g.px(x, y + 5, R[0]); g.px(x, y + 6, u32(hex(o.tassel ?? "#ffd84a")));
    void ctx;
  },
  /** Spikes of bone or iron standing off the back: { color, n, len } */
  spikes(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#e4dcc8"), n = o.n ?? 3, a = [J.neck[0] - 4, J.neck[1] + 1], b = [J.pelvis[0] - 4, J.pelvis[1] - 5];
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) : 0, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u, len = (o.len ?? 7) * (1 - u * 0.3), tx = x - len * 0.75, ty = y - len * 0.7;
      g.tri(x, y - 1.5, x + 1, y + 2, tx, ty, R[i & 1 ? 2 : 1]);
      g.line(x, y - 1.5, tx, ty, INK); g.line(x + 1, y + 2, tx, ty, INK);
    }
    void ctx;
  },
  // ---- gear of the newer classes
  /** A sheathed blade slung across the back, its hilt over the shoulder: { color, hilt, guard } */
  sheath(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#2a2238"), H = ctx.ramp(o.hilt ?? "#c7304a"), G = u32(hex(o.guard ?? "#d8a428"));
    const x0 = Math.round(J.chest[0]) - 9, y0 = Math.round(J.chest[1]) - 8, x1 = Math.round(J.pelvis[0]) + 1, y1 = Math.round(J.pelvis[1]) + 4;
    for (const d of [-1, 2]) g.line(x0 + d, y0, x1 + d, y1, INK);
    g.line(x0, y0, x1, y1, R[1]); g.line(x0 + 1, y0, x1 + 1, y1, R[2]); g.px(x1 + 1, y1 + 1, INK); g.px(x1, y1 + 1, INK);
    // the hilt stands up past the shoulder: a wrapped grip, a square guard under it
    const hx = x0 - 4, hy = y0 - 7;
    g.line(x0 - 1, y0 - 1, hx - 1, hy, INK); g.line(x0 + 1, y0 - 1, hx + 1, hy, INK); g.line(x0, y0 - 1, hx, hy, H[1]);
    g.px(hx, hy - 1, INK); g.px(x0 - 2, y0 - 4, H[0]);
    g.rect(x0 - 2, y0 - 1, 5, 2, INK); g.rect(x0 - 1, y0 - 1, 3, 1, G);
    void ctx;
  },
  /** A soul lantern on a short chain from the far hand: { color (the flame), metal, len } */
  lantern(g, J, o, ctx) {
    const c = u32(hex(o.color ?? "#8affc0")), M = ctx.ramp(o.metal ?? "#6e6658"), hx = J.handF[0] + 1, hy = J.handF[1] + 1;
    const x = Math.round(hx + Math.sin(ctx.t * 2.3) * 1.4 - ctx.sway * 2.6), y = Math.round(Math.min(-8, hy + (o.len ?? 7)));
    g.line(hx, hy, x, y - 4, M[2]);
    g.rect(x - 3, y - 4, 7, 9, INK); g.px(x - 3, y - 4, 0); g.px(x + 3, y - 4, 0); g.px(x, y - 5, INK);
    g.rect(x - 2, y - 3, 5, 1, M[1]); g.rect(x - 2, y + 3, 5, 1, M[2]); g.px(x - 2, y, M[3]); g.px(x + 2, y, M[3]);
    // the flame inside: it gutters, and never goes out
    const up = Math.sin(ctx.t * 7.1) > 0 ? 1 : 0;
    g.rect(x - 1, y - 1, 3, 3, c); g.px(x, y - 2 - up, c); g.px(x, y, 0xffffffff); g.px(x, y + 1 - up, 0xffffffff);
    g.glow(x + 0.5, y + 0.5, 11 + Math.sin(ctx.t * 3.1) * 1.5, c, 0.5);
  },
  /** Great feathered wings from the back: { color, tip, span, rate } */
  featherwings(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#f4f6ff"), T = ctx.ramp(o.tip ?? "#a8c0e8"), span = o.span ?? 23, cx = J.chest[0] - 3, cy = J.chest[1] - 3;
    const flap = Math.sin(ctx.t * (o.rate ?? 2.1)) * 0.11 + (ctx.spread ?? 0) * 0.3 - ctx.sway * 0.1;
    const wing = (dir, k, dim) => {
      // the arm of the wing goes up and out to a wrist; the flight feathers fan down and back from it, longest at the tip
      const a = -Math.PI / 2 - dir * (0.62 - flap), wx = cx + Math.cos(a) * span * 0.62 * k, wy = cy + Math.sin(a) * span * 0.62 * k, n = 6, tips = [];
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1), fa = a - dir * (0.5 + 1.55 * u) - dir * flap * 0.6, len = span * k * (0.95 - 0.5 * u), bx = wx + (cx - wx) * u * 0.9, by = wy + (cy - wy) * u * 0.9;
        tips.push([bx, by, bx + Math.cos(fa) * len, by + Math.sin(fa) * len]);
      }
      for (let i = n - 1; i >= 0; i--) {
        const [bx, by, tx, ty] = tips[i], px = -(ty - by), py = tx - bx, L = Math.hypot(px, py) || 1, w = 2.6 * k;
        const q = [[bx + (px / L) * w, by + (py / L) * w], [tx, ty], [bx - (px / L) * w, by - (py / L) * w]];
        g.poly(q, (x, y) => (Math.hypot(x - tx, y - ty) < 4.5 * k ? T[dim ? 2 : 1] : R[dim ? 2 : i & 1 ? 1 : 0]));
        g.line(q[0][0], q[0][1], tx, ty, INK); g.line(q[2][0], q[2][1], tx, ty, INK);
      }
      // the coverts along the arm, and its leading edge
      for (let i = 0; i <= 4; i++) { const u = i / 4; g.circle(cx + (wx - cx) * u, cy + (wy - cy) * u, 2.6 * k - u * 0.6, R[dim ? 1 : 0]); }
      g.line(cx, cy - 2, wx, wy - 2 * k, INK); g.px(wx, wy - 2 * k - 1, INK);
    };
    wing(-1, 0.74, true);
    wing(1, 1, false);
  },
  /** A serape over the shoulders, striped, falling to a point: { color, trim, w, len } */
  poncho(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#a8502a"), T = u32(hex(o.trim ?? "#e8c070")), x = J.neck[0], y = J.neck[1] + 2, w = o.w ?? 8, len = o.len ?? 12, s = ctx.sway;
    const tip = [x + 1 - s * 1.6, y + len + Math.sin(ctx.t * 2.8) * 0.7], back = [x - w + 1 - s * 2, y + len - 4 + Math.sin(ctx.t * 2.8 + 1) * 0.6];
    const pts = [[x - w, y + 3], [x - 3, y - 1], [x + 3, y - 1], [x + w - 1, y + 4], tip, back];
    g.poly(pts, (px, py) => { const v = Math.round(py - y); return v === 4 || v === 8 ? T : v === 6 ? R[3] : px < x - 3 ? R[2] : R[1]; });
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; g.line(a[0], a[1], b[0], b[1], INK); }
    g.px(tip[0], tip[1] + 1, T);
  },
  /** Bats that wheel round their master: { color, eye, n, r, rate } */
  bats(g, J, o, ctx) {
    const C = ctx.ramp(o.color ?? "#5b3f66"), eye = u32(hex(o.eye ?? "#ff3b30")), n = o.n ?? 2;
    for (let k = 0; k < n; k++) {
      const a = ctx.t * (o.rate ?? 1.6) + (k * Math.PI * 2) / n;
      if (Math.sin(a) > 0 !== !!ctx.front) continue;
      const x = Math.round(J.chest[0] + Math.cos(a) * (o.r ?? 17)), y = Math.round(J.chest[1] - 15 + Math.sin(a * 2 + k) * 3 + k * 10), up = Math.sin(ctx.t * 13 + k * 2.2) > 0 ? -1 : 1;
      for (const d of [-1, 1]) { g.px(x + d * 3, y + up * 2, INK); g.px(x + d * 2, y + up, C[1]); g.px(x + d * 3, y + up, C[2]); g.px(x + d, y, C[1]); g.px(x + d * 2, y + up * 2, INK); g.px(x + d * 4, y + up, INK); g.px(x + d, y - 1, INK); }
      g.px(x, y, C[0]); g.px(x, y + 1, C[2]); g.px(x, y - 1, eye); g.px(x, y + 2, INK);
    }
  },
  /** Living snakes for hair, writhing up and out from the head: { color, eye, n, len } */
  serpents(g, J, o, ctx) {
    const R = ctx.ramp(o.color ?? "#3f8a4a"), eye = u32(hex(o.eye ?? "#ffe23c")), n = o.n ?? 5, hx = ctx.head[0] - 1, hy = ctx.head[1] - 2;
    for (let i = 0; i < n; i++) {
      // fanned from behind the neck, over the crown, to the brow
      const u = n > 1 ? i / (n - 1) : 0.5, a = -Math.PI * (1.02 - 0.74 * u), len = (o.len ?? 10) * (0.82 + 0.3 * Math.sin(i * 2.3 + 1)), pts = [];
      for (let k = 0; k <= 5; k++) {
        const v = k / 5, wob = Math.sin(ctx.t * 3.3 + i * 1.9 + v * 3.2) * 2.4 * v, d = 3 + len * v;
        pts.push([hx + Math.cos(a) * d - Math.sin(a) * wob - ctx.sway * 2 * v, hy + Math.sin(a) * d + Math.cos(a) * wob]);
      }
      for (let k = 1; k < pts.length; k++) g.beam(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1], 3.4, INK);
      for (let k = 1; k < pts.length; k++) g.beam(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1], 1.5, k & 1 ? R[1] : R[0]);
      const [tx, ty] = pts[5]; g.circle(tx, ty, 2.1, INK); g.circle(tx, ty, 1.2, R[0]); g.px(tx, ty, eye);
    }
  },
};
const LAYER = { lantern: "front", poncho: "front", bats: "both", pauldron: "front", sash: "front", plume: "front", mantle: "front", tabard: "front", tome: "front", shroud: "front", flames: "front", beads: "front", orb: "both", shards: "both" };
const RAMPS = new Map();
const rampOf = (c) => {
  let r = RAMPS.get(c);
  if (!r) RAMPS.set(c, (r = ramp4(c)));
  return r;
};

// a skirt filled in between the legs, hem just above the feet
function drawRobe(g, J, R) {
  const top = J.pelvis[1] - 1, x0 = Math.min(J.ankleN[0], J.ankleF[0]) - 3, x1 = Math.max(J.ankleN[0], J.ankleF[0]) + 4, px = J.pelvis[0];
  const hem = Math.min(-3, Math.max(J.ankleN[1], J.ankleF[1]));
  g.poly([[px - 4, top], [px + 4, top], [x1, hem], [x0, hem]], (x, y) => (y > hem - 1.5 ? R[3] : ((Math.round(x) + 40) % 4 === 0 ? R[3] : (Math.round(x) + 40) % 4 === 2 && y > top + 3 ? R[1] : R[2])));
  g.line(px - 4, top, x0, hem, INK); g.line(px + 4, top, x1, hem, INK); g.line(x0, hem, x1, hem, INK);
}

/**
 * Draw a costumed pose into a scratch frame (local space, facing right, feet at 0, 0; the pose's own x, y are left to
 * the caller). st: { t, sway (-1..1, cloth trailing behind movement), spread (wings) }.
 */
export function drawRig(scratch, cos, pose, st = {}) {
  const r = posed(pose), info = infoFor(pose, r), body = bodyFor(cos, r, info), J = info.J;
  // the head: mirrored when the body has turned its back; it rolls a little with the pose's nod
  const head = cos.head, turned = Math.cos(pose.yaw ?? 0) < 0 !== (pose.face === -1), nod = pose.hy ?? 0;
  const hx = Math.round(J.head[0] + (turned ? -1 : 1) * Math.max(-2, Math.min(2, nod * 0.6))), hy = Math.round(J.head[1]) + (nod >= 2 ? 1 : 0);
  const g = painterFor(scratch).place(0, 0), ctx = { t: st.t ?? 0, sway: st.sway ?? 0, spread: st.spread ?? 0, ramp: rampOf, front: false, head: [hx, hy] };
  for (const it of cos.gear) if (LAYER[it.kind] !== "front") GEAR[it.kind]?.(g, J, it.o, ctx);
  if (cos.robe && !cos.robeFront) drawRobe(g, J, cos.robe);
  const C = scratch.color, W = scratch.w, H = scratch.h, ox = scratch.ox, oy = scratch.oy, { xs, ys, cs } = body;
  for (let i = 0; i < body.n; i++) {
    const c = cs[i];
    if (!c) continue;
    const x = xs[i] - ox, y = ys[i] - oy;
    if (x >= 0 && y >= 0 && x < W && y < H) C[y * W + x] = c;
  }
  if (cos.robe && cos.robeFront) drawRobe(g, J, cos.robe);
  for (let ry = 0; ry < head.rows.length; ry++) {
    const row = head.rows[ry];
    for (let rx = 0; rx < row.length; rx++) {
      const ch = row[rx];
      if (ch === ".") continue;
      const c = cos.headPal[ch];
      if (!c) continue;
      const x = hx + (turned ? head.ax - rx : rx - head.ax), y = hy + ry - head.ay;
      g.px(x, y, c);
      if (ch === "g") g.glow(x + 0.5, y + 0.5, 4, c, 0.5);
    }
  }
  ctx.front = true;
  for (const it of cos.gear) if (LAYER[it.kind]) GEAR[it.kind]?.(g, J, it.o, ctx);
  return { J, r };
}
export const GEAR_KINDS = Object.keys(GEAR);
