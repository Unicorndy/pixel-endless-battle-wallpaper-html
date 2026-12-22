// Prop sprites: trees, rocks, crates, tombstones... each drawn once with the pixelfx Painter into a scratch frame,
// cut out as a sprite and cached. One light (top-left), flat tones, one ink line: the same rules the characters follow.
// propSprite(kind, seed, look, state) -> { w, h, px, ax, ay, glow: [[x, y, r, color, k], ...] } with the base at (ax, ay).

import { painterFor, hex, mix, scale, Rng, crystal, PAL, rand, clamp } from "../../../src/core/index.js";
import { INK, ramp4 } from "./costume.js";
import { createScratch, clearScratch, capture, inkOutline as outlineWith } from "./sprite.js";

const inkOutline = (scr) => outlineWith(scr, INK);

const u = (c) => hex(c) >>> 0;
const SCR = createScratch(120, 110, 60, 100);

/** Foliage and grass by season: [light, mid, shade, deep]. */
export const LEAF = {
  spring: ramp4("#7cc85a"), summer: ramp4("#3f9a3a"), autumn: ramp4("#d8782a"), winter: ramp4("#8a9aa8"),
};
const AUTUMN_ALT = [ramp4("#c8402a"), ramp4("#e0a82a"), ramp4("#d8782a")];
const WOOD = ramp4("#7a5236"), DARKWOOD = ramp4("#4a3a36"), STONE = ramp4("#8a8c98"), SNOW = [u("#ffffff"), u("#e4eefa"), u("#b8cae4"), u("#8a9cc0")];
const STONES = { grey: STONE, sand: ramp4("#c8a070"), basalt: ramp4("#4a424e"), obsidian: ramp4("#3a2f48"), moss: ramp4("#6a8a6a"), pale: ramp4("#b4b8c8") };

// a shaded lump: light pooled top-left, shade bottom-right
function lump(g, x, y, rx, ry, R) {
  g.ellipse(x, y, rx, ry, (d, a) => {
    const lx = Math.cos(a) * d, ly = Math.sin(a) * d, k = -lx * 0.55 - ly * 0.75;
    return k > 0.42 ? R[0] : k > -0.18 ? R[1] : k > -0.62 ? R[2] : R[3];
  });
}
// a tapered trunk from (x, 0) up to height h
function trunk(g, x, h, w0, w1, R, lean = 0) {
  for (let y = 0; y < h; y++) {
    const t = y / Math.max(1, h - 1), w = w0 + (w1 - w0) * t, cx = x + lean * t * t;
    for (let dx = -Math.ceil(w / 2); dx <= Math.ceil(w / 2); dx++) {
      if (Math.abs(dx) > w / 2) continue;
      g.px(cx + dx, -1 - y, dx < -w / 4 ? R[0] : dx > w / 4 ? R[2] : (y + Math.round(cx + dx)) % 5 === 0 ? R[2] : R[1]);
    }
  }
}
const branch = (g, x0, y0, x1, y1, R) => { g.line(x0, y0 + 1, x1, y1 + 1, R[2]); g.line(x0, y0, x1, y1, R[1]); };

const GEN = {
  tree(g, R, L, st) {
    const lean = R.range(-3, 3), h = st === 2 ? R.int(5, 8) : R.int(26, 34), autumn = L.season === "autumn", winter = L.season === "winter" || L.snowy;
    trunk(g, 0, h, 7, st === 2 ? 6 : 4, WOOD, st === 2 ? 0 : lean);
    if (st === 2) { g.px(-2, -h - 1, WOOD[0]); g.px(1, -h - 2, WOOD[1]); g.px(2, -h - 1, WOOD[2]); return; }
    const cx = lean, cy = -h - 10, n = st === 1 ? 4 : 8;
    if (winter) {
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i - 2.5) * 0.42 + R.range(-0.1, 0.1), len = R.range(15, 24), ex = cx + Math.cos(a) * len, ey = -h + Math.sin(a) * len;
        branch(g, cx, -h + 1, ex, ey, WOOD);
        branch(g, (cx + ex) / 2, (-h + ey) / 2, ex + R.range(-6, 6), ey - R.range(2, 6), WOOD);
        if (L.snow) { g.px(ex, ey - 1, SNOW[0]); g.px(ex + 1, ey - 1, SNOW[1]); }
      }
      return;
    }
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + R.range(-0.3, 0.3), d = i === 0 ? 0 : R.range(9, 15);
      // (the autumn colour is drawn in every season, so a tree keeps its shape as the year turns)
      const alt = R.pick(AUTUMN_ALT), leaf = autumn ? alt : L.leaf;
      lump(g, cx + Math.cos(a) * d * 1.25, cy + Math.sin(a) * d * 0.8, R.range(9, 12), R.range(7, 10), leaf);
    }
    lump(g, cx - 2, cy - 4, 11, 9, autumn ? AUTUMN_ALT[1] : L.leaf);
    if (L.season === "spring") for (let i = 0; i < 16; i++) g.px(cx + R.range(-19, 19), cy + R.range(-13, 10), R.chance(0.5) ? u("#ffd0e8") : u("#ff9ac8"));
    if (st === 1) branch(g, cx + 3, -h + 2, cx + 13, -h - 2, WOOD);
  },
  pine(g, R, L, st) {
    const h = st === 2 ? 6 : R.int(44, 58);
    trunk(g, 0, st === 2 ? h : 9, 6, 5, DARKWOOD);
    if (st === 2) return;
    const G = ramp4(L.snowy || L.season === "winter" ? "#3a6a5a" : "#2f6a40"), tiers = st === 1 ? 3 : 4;
    for (let t = 0; t < tiers; t++) {
      const base = -7 - t * ((h - 10) / tiers), hw = 18 - t * 3.6, top = base - (h - 6) / tiers - 5;
      g.tri(-hw, base, hw, base, 0, top, (x, y) => (x < -1 ? (y > base - 3 ? G[1] : G[0]) : y > base - 3 ? G[3] : G[2]));
      if (L.snow || L.snowy) for (let x = -hw + 2; x < 0; x += 2) g.px(x * 0.6, top + (base - top) * (1 - Math.abs(x) / hw) * 0.7 + 1, SNOW[x & 1 ? 0 : 1]);
    }
    if (L.snow || L.snowy) { g.px(0, -h - 1, SNOW[0]); g.px(-1, -h, SNOW[0]); g.px(1, -h, SNOW[1]); }
  },
  willow(g, R, L, st) {
    const h = st === 2 ? 7 : R.int(22, 27);
    trunk(g, 0, h, 8, 5, DARKWOOD, -2);
    if (st === 2) return;
    const G = L.season === "autumn" ? ramp4("#b8a03a") : ramp4("#5a8a4a");
    lump(g, -2, -h - 4, 15, 8, G);
    for (let i = 0; i < (st === 1 ? 7 : 13); i++) {
      const x = -16 + i * 2.6 + R.range(-1, 1), len = R.range(12, 22), y0 = -h - 2 + Math.abs(x + 2) * 0.25;
      g.line(x, y0, x + R.range(-1, 1), Math.min(-2, y0 + len), i % 2 ? G[1] : G[2]);
    }
  },
  deadtree(g, R, L, st) {
    const h = st === 2 ? 5 : R.int(18, 24), W = ramp4(L.char ? "#2a2228" : "#5a4a48");
    trunk(g, 0, h, 6, 3, W, R.range(-3, 3));
    if (st === 2) return;
    for (let i = 0; i < (st === 1 ? 2 : 4); i++) {
      const s = i % 2 ? 1 : -1, y0 = -h * R.range(0.5, 0.95), ex = s * R.range(8, 15), ey = y0 - R.range(6, 13);
      branch(g, 0, y0, ex, ey, W);
      branch(g, ex * 0.6, y0 + (ey - y0) * 0.6, ex * 0.6 + s * R.range(2, 6), ey - R.range(1, 5), W);
    }
    if (L.snow) { g.px(-1, -h - 1, SNOW[0]); g.px(0, -h - 1, SNOW[1]); }
  },
  palm(g, R, L, st) {
    const h = st === 2 ? 6 : R.int(28, 34), lean = R.range(5, 9) * R.sign(), W = ramp4("#9a7a4a");
    trunk(g, 0, h, 5, 4, W, st === 2 ? 0 : lean);
    if (st === 2) return;
    const G = ramp4("#4a9a3a"), cx = lean, cy = -h - 1;
    for (let i = 0; i < (st === 1 ? 4 : 7); i++) {
      const a = Math.PI + (i / 6) * Math.PI + R.range(-0.15, 0.15), len = R.range(13, 18);
      let px = cx, py = cy;
      for (let k = 1; k <= 6; k++) {
        const t = k / 6, x = cx + Math.cos(a) * len * t, y = cy + Math.sin(a) * len * t * 0.55 + t * t * 9;
        g.line(px, py, x, y, i % 2 ? G[1] : G[0]); g.line(px, py + 1, x, y + 1, G[2]);
        px = x; py = y;
      }
    }
    g.px(cx - 1, cy + 1, u("#6a4a2a")); g.px(cx + 1, cy + 2, u("#6a4a2a"));
  },
  cactus(g, R, L, st) {
    const G = ramp4("#4f9a52"), h = st === 2 ? 6 : R.int(20, 27);
    const col = (x, y0, hh, w) => { for (let y = 0; y < hh; y++) for (let dx = -w; dx <= w; dx++) g.px(x + dx, y0 - y, dx === -w ? G[0] : dx === w ? G[2] : (dx + 9) % 2 ? G[1] : G[2]); for (let dx = -w + 1; dx < w; dx++) g.px(x + dx, y0 - hh, G[0]); };
    col(0, -1, h, 3);
    if (st === 2) return;
    const arm = (s, y, len) => { for (let i = 1; i <= 5; i++) { g.px(s * (3 + i), y, G[1]); g.px(s * (3 + i), y + 1, G[2]); } col(s * 8, y, len, 1); };
    arm(-1, -h * 0.45, R.int(6, 9));
    if (st === 0) arm(1, -h * 0.6, R.int(5, 8));
    g.px(0, -h - 2, u("#ff8ab0")); g.px(1, -h - 1, u("#ffd0e0"));
  },
  bush(g, R, L, st) {
    const alt = R.pick(AUTUMN_ALT), G = L.season === "autumn" ? alt : L.season === "winter" ? ramp4("#6a7a70") : L.leaf;
    if (st === 2) { for (let i = -3; i <= 3; i += 2) branch(g, i, -1, i + R.range(-2, 2), -R.range(3, 6), WOOD); return; }
    lump(g, -5, -6, 8, 6, G); lump(g, 5, -5, 7, 5, G);
    if (st === 0) lump(g, 0, -9, 8, 6, G);
    for (let i = 0; i < 5; i++) g.px(R.range(-9, 9), -R.range(3, 11), L.season === "winter" ? SNOW[0] : u("#e0402a"));
  },
  rock(g, R, L, st) {
    const S = STONES[L.stone] ?? STONE, w = st === 2 ? R.range(6, 9) : R.range(10, 16), h = st === 2 ? R.range(3, 5) : R.range(9, 15);
    const pts = [[-w, 0], [-w * 0.8, -h * 0.55], [-w * 0.3, -h], [w * 0.35, -h * 0.92], [w * 0.9, -h * 0.4], [w, 0]];
    g.poly(pts, (x, y) => (y < -h * 0.62 && x < w * 0.2 ? S[0] : x < -w * 0.25 ? S[1] : x > w * 0.45 || y > -h * 0.22 ? S[3] : S[2]));
    if (st === 1) { g.line(-1, -h + 1, 2, -h * 0.5, INK); g.line(2, -h * 0.5, 0, -2, INK); }
    if (L.snow || L.snowy) for (let x = -w * 0.5; x < w * 0.3; x++) g.px(x, -h * (0.8 + 0.2 * (1 - Math.abs(x + w * 0.1) / w)) - 0.5, SNOW[x < -2 ? 0 : 1]);
    if (L.stone === "moss") for (let i = 0; i < 6; i++) g.px(R.range(-w * 0.7, w * 0.4), -R.range(h * 0.4, h * 0.95), u("#5aa04a"));
  },
  fence(g, R, L, st) {
    const n = st === 2 ? 1 : 3;
    for (let i = 0; i < n; i++) {
      const x = (i - 1) * 9, h = st === 1 && i === 2 ? 6 : 11;
      for (let y = 1; y <= h; y++) { g.px(x, -y, WOOD[0]); g.px(x + 1, -y, WOOD[1]); g.px(x + 2, -y, WOOD[2]); }
      g.px(x + 1, -h - 1, WOOD[0]);
    }
    if (st !== 2) for (const y of [-4, -8]) for (let x = -11; x <= 12; x++) g.px(x, y, (x + 40) % 9 === 0 ? WOOD[2] : WOOD[1]);
  },
  haystack(g, R, L, st) {
    const Y = ramp4("#d8b04a");
    if (st === 2) { lump(g, 0, -2, 9, 3, Y); return; }
    lump(g, 0, -8, 13, 9, Y);
    g.rect(-12, -4, 24, 4, Y[2]);
    for (let i = 0; i < 14; i++) { const x = R.range(-11, 11), y = -R.range(1, 14); g.px(x, y, Y[0]); g.px(x, y + 1, Y[3]); }
  },
  bones(g, R, L, st) {
    const Bn = ramp4("#d8d0bc");
    for (let i = 0; i < (st === 2 ? 2 : 5); i++) {
      const x = -8 + i * 4;
      g.line(x, -1, x - 1, -6 - (i % 2), Bn[1]); g.line(x - 1, -7 - (i % 2), x + 2, -10, Bn[0]);
    }
    g.line(-10, -2, 10, -2, Bn[2]);
    if (st !== 2) { lump(g, 13, -4, 4, 3.5, Bn); g.px(12, -4, INK); g.px(14, -4, INK); g.px(13, -2, INK); }
  },
  urn(g, R, L, st) {
    const C = ramp4("#b8683a");
    if (st === 2) { g.rect(-4, -2, 8, 2, C[2]); g.px(-5, -1, C[1]); g.px(5, -3, C[0]); return; }
    lump(g, 0, -6, 6, 6, C); g.rect(-3, -14, 6, 3, C[1]); g.rect(-4, -15, 8, 1, C[0]);
    for (let x = -5; x <= 5; x++) g.px(x, -7, x % 2 ? u("#f0d8a8") : C[3]);
    if (st === 1) g.line(-2, -11, 1, -3, INK);
  },
  icespire(g, R, L, st) {
    const C = PAL.ice.map(u), n = st === 2 ? 1 : st === 1 ? 2 : 3;
    for (let i = 0; i < n; i++) crystal(g, (i - 1) * 6 + R.range(-1, 1), 0, st === 2 ? 6 : R.range(14, 28) * (i === 1 ? 1 : 0.62), R.range(6, 9), R.range(-3, 3), C, {});
  },
  crystal(g, R, L, st) {
    const C = PAL.arcane.map(u), n = st === 2 ? 1 : st === 1 ? 2 : 4;
    for (let i = 0; i < n; i++) crystal(g, (i - 1.5) * 5 + R.range(-1, 1), 0, st === 2 ? 5 : R.range(10, 22) * (i % 2 ? 1 : 0.7), R.range(5, 8), R.range(-4, 4), C, {});
    return st === 2 ? [] : [[0, -10, 16, u("#c684ff"), 0.4]];
  },
  lavacrystal(g, R, L, st) {
    const C = PAL.lava.map(u), n = st === 2 ? 1 : st === 1 ? 2 : 3;
    for (let i = 0; i < n; i++) crystal(g, (i - 1) * 6 + R.range(-1, 1), 0, st === 2 ? 5 : R.range(11, 20) * (i === 1 ? 1 : 0.7), R.range(6, 9), R.range(-3, 3), C, {});
    return st === 2 ? [] : [[0, -8, 18, u("#ff6a1a"), 0.5]];
  },
  snowman(g, R, L, st) {
    if (st === 2) { lump(g, 0, -3, 8, 4, SNOW); return; }
    lump(g, 0, -6, 8, 7, SNOW); lump(g, 0, -16, 6, 5.5, SNOW);
    if (st === 0) { lump(g, 0, -24, 4.5, 4, SNOW); g.px(-1, -25, INK); g.px(2, -25, INK); g.px(3, -23, u("#ff8a2a")); g.px(4, -23, u("#ff8a2a")); }
    branch(g, -5, -17, -13, -22, WOOD); branch(g, 5, -17, 13, -21, WOOD);
    g.px(0, -15, INK); g.px(0, -12, INK);
  },
  obelisk(g, R, L, st) {
    const S = STONES.obsidian, h = st === 2 ? 7 : R.int(30, 38), rune = u(L.glow ?? "#c7304a");
    for (let y = 0; y < h; y++) {
      const w = 5 - (y / h) * 2.5;
      for (let dx = -Math.round(w); dx <= Math.round(w); dx++) g.px(dx, -1 - y, dx < -1 ? S[0] : dx > 1 ? S[3] : S[1]);
    }
    if (st === 2) return [];
    g.tri(-3, -h, 3, -h, 0, -h - 6, S[1]);
    for (let y = 8; y < h - 6; y += 6) { g.px(0, -y, rune); g.px(-1, -y - 1, rune); g.px(1, -y - 1, rune); g.px(0, -y - 2, rune); }
    if (st === 1) g.line(-2, -h * 0.7, 2, -h * 0.4, INK);
    return [[0, -h * 0.5, 14, rune, 0.36]];
  },
  mushroom(g, R, L, st) {
    const cap = ramp4(R.pick(["#c8405a", "#7a5ac8", "#3aa8a0", "#d8823a"])), stem = ramp4("#e8dcc8"), h = st === 2 ? 4 : R.int(12, 20), spot = u(L.glow ?? "#fff0d0");
    trunk(g, 0, h, 5, 4, stem, R.range(-2, 2));
    if (st === 2) return [];
    const w = st === 1 ? 8 : R.range(10, 14);
    g.ellipse(0, -h - 1, w, 6, (d, a) => (Math.sin(a) > 0.25 ? 0 : Math.cos(a) < -0.3 ? cap[0] : Math.cos(a) > 0.5 ? cap[2] : cap[1]));
    for (let x = -w + 2; x < w - 1; x += 2) g.px(x, -h, stem[2]);
    for (let i = 0; i < 5; i++) g.px(R.range(-w + 3, w - 3), -h - R.range(2, 5), spot);
    return L.glow ? [[0, -h - 3, 15, spot, 0.42]] : [];
  },
  lantern(g, R, L, st) {
    const M = ramp4("#4a4a5a"), h = st === 2 ? 6 : 26;
    for (let y = 1; y <= h; y++) { g.px(0, -y, M[1]); g.px(1, -y, M[3]); }
    g.rect(-2, -1, 5, 1, M[2]);
    if (st === 2) return [];
    g.rect(0, -h - 1, 6, 1, M[1]); g.rect(4, -h, 1, 2, M[2]);
    g.rect(3, -h + 2, 4, 5, u("#ffd27a")); g.rect(2, -h + 1, 6, 1, M[0]); g.rect(2, -h + 7, 6, 1, M[2]); g.px(4, -h + 4, u("#fff8d6"));
    return [[5, -h + 4, 26, u("#ffb04a"), 0.6]];
  },
  tombstone(g, R, L, st) {
    const S = STONES.pale, h = st === 2 ? 4 : R.int(13, 17), w = 6, cross = R.chance(0.35);
    if (cross && st !== 2) {
      for (let y = 1; y <= h + 3; y++) for (let dx = -1; dx <= 1; dx++) g.px(dx, -y, dx < 0 ? S[0] : dx > 0 ? S[3] : S[1]);
      for (let dx = -5; dx <= 5; dx++) for (let dy = 0; dy < 3; dy++) g.px(dx, -h + 2 + dy, dy === 0 ? S[0] : dy === 2 ? S[3] : S[1]);
    } else {
      for (let y = 0; y < h; y++) {
        const ww = y > h - 4 ? w - (y - (h - 4)) * 1.2 : w;
        for (let dx = -Math.round(ww); dx <= Math.round(ww); dx++) g.px(dx, -1 - y, dx < -ww + 2 ? S[0] : dx > ww - 2 ? S[3] : S[1]);
      }
      if (st === 0) { for (let dx = -2; dx <= 2; dx++) g.px(dx, -h + 5, S[3]); for (let dy = 0; dy < 5; dy++) g.px(0, -h + 3 + dy, S[3]); }
      if (st === 1) g.line(-4, -h + 2, 3, -3, INK);
    }
    for (let i = 0; i < 4; i++) g.px(R.range(-w, w), -R.range(1, 4), u("#5a8a4a"));
  },
  pillar(g, R, L, st) {
    const S = STONES[L.stone === "obsidian" ? "obsidian" : "pale"], h = st === 2 ? R.int(6, 9) : st === 1 ? R.int(22, 28) : R.int(36, 44);
    for (let y = 0; y < h; y++) for (let dx = -5; dx <= 5; dx++) g.px(dx, -1 - y, dx < -3 ? S[0] : dx > 2 ? S[3] : (dx + 7) % 2 ? S[1] : S[2]);
    g.rect(-7, -3, 14, 3, S[1]); g.rect(-7, -3, 14, 1, S[0]);
    if (st === 0) { g.rect(-7, -h - 3, 14, 3, S[1]); g.rect(-8, -h - 4, 16, 1, S[0]); g.rect(-7, -h - 1, 14, 1, S[3]); } else for (let dx = -5; dx <= 5; dx++) g.px(dx, -h - 1 - ((dx * 7 + 30) % 3), S[dx < 0 ? 0 : 2]);
  },
  crate(g, R, L, st) {
    if (st === 2) { g.rect(-7, -2, 14, 2, WOOD[2]); g.line(-8, -3, -3, -1, WOOD[1]); g.line(4, -4, 8, -1, WOOD[0]); return; }
    g.rect(-8, -15, 16, 15, WOOD[1]);
    for (let y = -15; y < 0; y += 5) g.rect(-8, y, 16, 1, WOOD[2]);
    g.rect(-8, -15, 2, 15, WOOD[0]); g.rect(6, -15, 2, 15, WOOD[3]); g.rect(-8, -15, 16, 1, WOOD[0]);
    g.line(-6, -14, 5, -2, WOOD[3]);
    if (st === 1) g.line(-2, -15, 2, -6, INK);
  },
  barrel(g, R, L, st) {
    const B = ramp4("#9a4a2a"), M = ramp4("#5a5a6a");
    if (st === 2) { g.rect(-6, -2, 12, 2, B[2]); g.px(-7, -3, M[1]); g.px(6, -4, B[0]); return; }
    for (let y = 0; y < 16; y++) {
      const w = 6 + (y > 2 && y < 13 ? 1 : 0);
      for (let dx = -w; dx <= w; dx++) g.px(dx, -1 - y, y === 3 || y === 12 ? M[dx < 0 ? 0 : 2] : dx < -3 ? B[0] : dx > 3 ? B[3] : (dx + 8) % 3 === 0 ? B[2] : B[1]);
    }
    g.rect(-5, -17, 10, 1, B[0]);
    // the mark that says it will not go quietly
    g.px(0, -10, u("#ffd84a")); g.px(-1, -9, u("#ffd84a")); g.px(1, -9, u("#ffd84a")); g.px(0, -8, u("#ffd84a")); g.px(0, -6, u("#ffd84a"));
  },
  // the fire itself is a live pixelfx effect; this is what is left when it has been blown apart
  campfire(g, R, L, st) {
    const C = ramp4("#3a2a26");
    g.line(-7, -1, 6, -3, C[1]); g.line(-6, -3, 7, -1, C[2]); g.px(0, -3, st === 2 ? C[0] : u("#ff8a2a"));
  },
  brazier(g, R, L, st) {
    const M = ramp4("#4a4a5a");
    g.line(-5, -1, -2, -5, M[1]); g.line(5, -1, 2, -5, M[2]); g.rect(-5, -6, 10, 2, M[1]); g.px(-5, -6, M[0]);
  },
};

const CACHE = new Map(), BLENDS = new Map();
/** How many steps a prop takes from one season's look to the next (each step is a sprite of its own, made once). */
export const LOOK_STEPS = 16;

// one season's sprite
function seasonSprite(kind, seed, look, season, snow, state) {
  const key = `${kind}|${seed}|${season}|${look.snowy ? 1 : 0}${snow ? 1 : 0}|${look.stone}|${look.glow ?? ""}|${state}`;
  let sp = CACHE.get(key);
  if (sp) return sp;
  if (CACHE.size > 600) CACHE.clear();
  clearScratch(SCR);
  const g = painterFor(SCR).place(0, 0), L = { ...look, season, snow, leaf: LEAF[season] ?? LEAF.summer };
  const glow = (GEN[kind] ?? GEN.rock)(g, new Rng(seed * 7919 + 13), L, state) ?? [];
  inkOutline(SCR);
  sp = capture(SCR) ?? { w: 1, h: 1, px: new Uint32Array(1), ax: 0, ay: 0 };
  sp.glow = glow;
  CACHE.set(key, sp);
  return sp;
}

/**
 * Two sprites of one prop as a single picture part of the way from `a` to `b`: every pixel is wholly one or the
 * other, and which ones have turned is fixed by the prop's seed, in little clumps, so leaves change colour (or fall,
 * or bud) a few at a time and never flicker back. k: 0 (all a) .. 1 (all b).
 */
function turnSprite(a, b, k, seed) {
  const left = Math.max(a.ax, b.ax), up = Math.max(a.ay, b.ay), w = left + Math.max(a.w - a.ax, b.w - b.ax), h = up + Math.max(a.h - a.ay, b.h - b.ay);
  const px = new Uint32Array(w * h), adx = a.ax - left, ady = a.ay - up, bdx = b.ax - left, bdy = b.ay - up;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const xa = x + adx, ya = y + ady, xb = x + bdx, yb = y + bdy;
      const ca = xa >= 0 && ya >= 0 && xa < a.w && ya < a.h ? a.px[ya * a.w + xa] : 0, cb = xb >= 0 && yb >= 0 && xb < b.w && yb < b.h ? b.px[yb * b.w + xb] : 0;
      if (ca === cb) { px[y * w + x] = ca; continue; }
      // clumps two pixels across, with a little grain inside them
      const th = (rand((x - left) >> 1, (y - up) >> 1, seed) + rand(x - left, y - up, seed + 7) * 0.3) % 1;
      px[y * w + x] = k > th ? cb : ca;
    }
  return { w, h, px, ax: left, ay: up, glow: k < 0.5 ? a.glow : b.glow };
}

/**
 * look: { season, snowy, snow (bool: snow lying), stone (rock palette name), glow (hex), and for a land whose seasons
 * turn: next (the season it is turning into), blend (0..1 of the way there) }.
 * state: 0 whole, 1 damaged, 2 wrecked.
 */
export function propSprite(kind, seed, look, state = 0) {
  const snowIn = (season) => !!look.snowy || season === "winter";
  const turning = look.next && look.next !== look.season, steps = turning ? Math.round(clamp(look.blend ?? 0) * LOOK_STEPS) : 0;
  if (steps <= 0) return seasonSprite(kind, seed, look, look.season, look.snow ?? snowIn(look.season), state);
  if (steps >= LOOK_STEPS) return seasonSprite(kind, seed, look, look.next, snowIn(look.next), state);
  const a = seasonSprite(kind, seed, look, look.season, look.snow ?? snowIn(look.season), state), b = seasonSprite(kind, seed, look, look.next, snowIn(look.next), state);
  if (a === b) return a;
  const key = `${kind}|${seed}|${look.season}>${look.next}@${steps}|${look.snowy ? 1 : 0}|${look.stone}|${look.glow ?? ""}|${state}`;
  let sp = BLENDS.get(key);
  if (!sp) {
    // only the steps on screen now are worth keeping: the year moves on and never comes back to the old ones soon
    if (BLENDS.size > 160) BLENDS.clear();
    // (most things look the same all year: they simply keep the sprite they have)
    const same = a.w === b.w && a.h === b.h && a.ax === b.ax && a.ay === b.ay && a.px.every((c, i) => c === b.px[i]);
    BLENDS.set(key, (sp = same ? a : turnSprite(a, b, steps / LOOK_STEPS, seed * 31 + 5)));
  }
  return sp;
}
/** How many sprites are held (base, turning): bounded, for tests. */
export const propCacheSize = () => [CACHE.size, BLENDS.size];
export const PROP_ART_KINDS = Object.keys(GEN);

/** The top of a sprite above row `cut` (counted up from its base) as its own sprite, pivoting on the cut line. */
export function topPiece(sp, cut) {
  const rows = Math.max(1, sp.ay - cut), px = new Uint32Array(sp.w * rows);
  px.set(sp.px.subarray(0, sp.w * rows));
  return { w: sp.w, h: rows, px, ax: sp.ax, ay: rows };
}

void mix; void scale;
