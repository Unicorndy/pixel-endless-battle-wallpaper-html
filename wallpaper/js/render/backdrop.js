// The battlefield behind the fight: a banded, dithered sky that follows the hour, sun, moon and stars, drifting clouds,
// two ranges of silhouettes on the horizon, and textured ground. Each battlefield builds its still parts once
// (silhouette heights, ground texture) and re-lights them a few times a second into a plain Uint32Array, which
// pixelfx's composite() takes as the background.

import { hex, mix, rand, noise, fbm, clamp, lerp, Rng } from "../../../src/core/index.js";
import { BIOMES } from "../engine/biomes.js";
import { sunHeight } from "../engine/environment.js";
import { horizonPen, landmark, eruption, cyclone, warSmoke } from './horizon.js';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const H = (c) => hex(c) >>> 0;
const rgbOf = (c) => [c & 255, (c >>> 8) & 255, (c >>> 16) & 255];
const pack = (r, g, b) => ((255 << 24) | ((b > 255 ? 255 : b < 0 ? 0 : b | 0) << 16) | ((g > 255 ? 255 : g < 0 ? 0 : g | 0) << 8) | (r > 255 ? 255 : r < 0 ? 0 : r | 0)) >>> 0;
const mul = (c, t) => pack((c & 255) * t[0], ((c >>> 8) & 255) * t[1], ((c >>> 16) & 255) * t[2]);

// the sky at its four moods: [zenith, middle, horizon]
const SKY = {
  night: ["#060818", "#0d1430", "#1b2850"].map(H),
  edge: ["#27306e", "#b4587c", "#ffb468"].map(H),
  day: ["#3a86dc", "#74baf2", "#c4e6fa"].map(H),
  greyDay: ["#62707e", "#8793a2", "#aeb7c0"].map(H),
  greyNight: ["#07090f", "#0f121c", "#191d2c"].map(H),
};

/** The sky's three colours for this hour and this much cloud, tinted by the land's own air. */
export function skyColors(env, tintRGB = [1, 1, 1]) {
  const a = env.ambient, cloud = clamp((env.cloud - 0.3) / 0.6);
  const out = [];
  for (let i = 0; i < 3; i++) {
    let c = mix(SKY.night[i], SKY.day[i], a.day);
    c = mix(c, SKY.edge[i], a.glow * (i === 0 ? 0.55 : 0.9) * (1 - cloud * 0.6));
    c = mix(c, mix(SKY.greyNight[i], SKY.greyDay[i], a.day), cloud * 0.85);
    out.push(mul(c >>> 0, tintRGB));
  }
  return out;
}

// ---- what each land looks like: far ranges (back, front) and ground colours
const LANDS = {
  meadow: { far: { spring: ["#7aa0b4", "#4f8a5e"], summer: ["#6f93ac", "#3a7450"], autumn: ["#8a8fa4", "#9a6238"], winter: ["#9fb0c8", "#7f93aa"] }, ground: { spring: "#6cae50", summer: "#4f9844", autumn: "#a39036", winter: "#dce6f2" } },
  desert: { far: ["#c89a78", "#b87848"], ground: "#e0b46a" },
  tundra: { far: ["#a8bcd8", "#6f8cb0"], ground: "#e8f0fa" },
  volcano: { far: ["#5a3438", "#32202a"], ground: "#3a3038" },
  swamp: { far: { spring: ["#6a8a7a", "#34584a"], summer: ["#5f8272", "#2c4e40"], autumn: ["#7a8068", "#5a5230"], winter: ["#8a9aa4", "#56686e"] }, ground: { spring: "#5a6a3a", summer: "#4e6234", autumn: "#665a30", winter: "#9aa8a8" } },
  graveyard: { far: { spring: ["#6f7a9a", "#3f4a66"], summer: ["#687496", "#384460"], autumn: ["#7a7490", "#4a3f52"], winter: ["#96a0b8", "#667088"] }, ground: { spring: "#5c6a4a", summer: "#566646", autumn: "#6a5e40", winter: "#c8d2e0" } },
  ruins: { far: { spring: ["#7a9ab4", "#5a7a6a"], summer: ["#6f90ac", "#4a6e5e"], autumn: ["#8a8ea4", "#86684a"], winter: ["#a0b0c8", "#8494aa"] }, ground: { spring: "#8a8e96", summer: "#868a92", autumn: "#8e8a86", winter: "#c4ccd8" } },
  grove: { far: ["#3a4a7a", "#24305a"], ground: "#3c3460" },
  coast: { far: { spring: ["#4a8ac8", "#6a8a7a"], summer: ["#3f86d0", "#5f8672"], autumn: ["#5a84b0", "#8a7a5a"], winter: ["#7a98b8", "#8a98a8"] }, ground: { spring: "#ecd49a", summer: "#f0d898", autumn: "#e4c88e", winter: "#e8e4dc" } },
  citadel: { far: ["#4a1c34", "#28101f"], ground: "#2c2236" },
};
const seasonal = (v, s) => (Array.isArray(v) || typeof v === "string" ? v : v[s] ?? v.summer);

// silhouette styles: how tall, how rough, and what stands on the ridge
const FAR = {
  hills: { amp: 16, base: 10, freq: 0.011, rough: 0.25 },
  forest: { amp: 9, base: 9, freq: 0.02, rough: 0.4, deco: "trees" },
  dunes: { amp: 13, base: 6, freq: 0.009, rough: 0.05 },
  mesas: { amp: 22, base: 6, freq: 0.012, rough: 0.2, step: 9 },
  peaks: { amp: 58, base: 14, freq: 0.012, rough: 1, peaks: true, caps: true },
  pines: { amp: 8, base: 8, freq: 0.02, rough: 0.3, deco: "pines" },
  volcano: { amp: 16, base: 8, freq: 0.012, rough: 0.6, cone: true },
  crags: { amp: 26, base: 8, freq: 0.03, rough: 1.2, peaks: true },
  mangroves: { amp: 6, base: 10, freq: 0.03, rough: 0.5, deco: "trees" },
  crypts: { amp: 7, base: 6, freq: 0.016, rough: 0.3, deco: "graves" },
  castle: { amp: 8, base: 7, freq: 0.014, rough: 0.3, deco: "castle" },
  shrooms: { amp: 6, base: 8, freq: 0.02, rough: 0.3, deco: "shrooms" },
  sea: { amp: 0, base: 9, freq: 0, rough: 0, sea: true },
  cliffs: { amp: 20, base: 3, freq: 0.008, rough: 0.5, step: 6, gap: 0.45 },
  spires: { amp: 14, base: 8, freq: 0.02, rough: 0.8, deco: "spires" },
};

function ridge(kind, w, seed, front) {
  const F = FAR[kind] ?? FAR.hills, out = new Float32Array(w), R = new Rng(seed);
  for (let x = 0; x < w; x++) {
    let n = fbm(x * F.freq, seed * 0.37, seed, 3) * 0.5 + 0.5;
    if (F.peaks) n = Math.pow(Math.abs(fbm(x * F.freq * 1.4, seed * 0.11, seed + 5, 4)) * 1.7, 0.85);
    let h = F.base + n * F.amp + noise(x * 0.35, seed + 9) * F.rough * 2;
    if (F.step) h = Math.round(h / F.step) * F.step + noise(x * 0.5, seed + 3) * 0.8;
    if (F.gap && fbm(x * 0.006, 3.1, seed + 7, 2) < F.gap - 0.5) h = 0;
    out[x] = Math.max(0, h);
  }
  if (F.cone) {
    // one mountain with its top blown off
    const cx = w * R.range(0.55, 0.75), hw = w * 0.2, top = 64;
    for (let x = 0; x < w; x++) {
      const d = Math.abs(x - cx) / hw;
      if (d < 1) out[x] = Math.max(out[x], Math.min(top - 6 + noise(x * 0.4, seed) * 2, top * (1 - d) * 1.5 + noise(x * 0.2, seed + 1) * 3));
    }
  }
  const stamp = (cx, hw, hh, shape) => {
    for (let x = Math.max(0, Math.floor(cx - hw)); x <= Math.min(w - 1, Math.ceil(cx + hw)); x++) {
      const d = Math.abs(x - cx) / Math.max(1, hw);
      const top = shape === "tri" ? hh * (1 - d) : shape === "dome" ? hh * Math.sqrt(Math.max(0, 1 - d * d)) : hh;
      out[x] = Math.max(out[x], base(x) + top);
    }
  };
  const flat = Float32Array.from(out), base = (x) => flat[clamp(Math.round(x), 0, w - 1)];
  if (F.deco === "trees") for (let x = R.range(0, 8); x < w; x += R.range(5, 12)) stamp(x, R.range(4, 7), R.range(5, 10), "dome");
  if (F.deco === "pines") for (let x = R.range(0, 6); x < w; x += R.range(4, 9)) stamp(x, R.range(3, 5), R.range(9, 17), "tri");
  if (F.deco === "shrooms") for (let x = R.range(0, 20); x < w; x += R.range(16, 34)) { const hh = R.range(10, 24); stamp(x, 1.5, hh, "box"); for (let dx = -7; dx <= 7; dx++) { const xx = Math.round(x + dx); if (xx >= 0 && xx < w) out[xx] = Math.max(out[xx], base(x) + hh + 5 * Math.sqrt(1 - (dx / 7.5) ** 2)); } }
  if (F.deco === "graves") for (let x = R.range(0, 20); x < w; x += R.range(14, 30)) { if (R.chance(0.4)) { stamp(x, 0.8, 9, "box"); stamp(x, 2.6, 6.4, "box"); stamp(x, 0.8, 9, "box"); } else stamp(x, 2.2, R.range(4, 6), "dome"); }
  if (F.deco === "spires") for (let x = R.range(0, 16); x < w; x += R.range(12, 30)) { const hh = R.range(22, 62); stamp(x, R.range(3, 6), hh, "tri"); if (R.chance(0.5)) stamp(x + R.range(-6, 6), 1.5, hh * 0.7, "box"); }
  if (F.deco === "castle") {
    const cx = w * R.range(0.25, 0.75);
    stamp(cx, 30, 16, "box");
    for (const dx of [-30, -12, 10, 30]) { const hh = 24 + R.range(0, 16); stamp(cx + dx, 4.5, hh, "box"); stamp(cx + dx, 5.5, hh + 5, "tri"); }
    for (let dx = -28; dx <= 28; dx += 5) stamp(cx + dx, 1, 18, "box");
  }
  void front;
  return { h: out, F };
}

// ---- the ground: a small repeating texture per type, shaded by depth
function groundTexel(type, x, y, depth, seed, C, deco) {
  // C: [light, base, shade, deep]; returns a colour
  const r = rand(x, y, seed), r2 = rand(x >> 1, y, seed + 1);
  switch (type) {
    case "grass": {
      if (r > 0.93) return C[0];
      if (r < 0.1 + depth * 0.1) return C[2];
      if (rand(x, y - 1, seed) > 0.93) return C[1 + (y & 1)];
      return (x + y * 3 + ((r2 * 4) | 0)) % 9 === 0 ? C[2] : C[1];
    }
    case "sand": case "beach": {
      const wave = Math.sin(x * 0.11 + Math.sin(y * 0.5 + seed) * 2 + y * 0.9);
      if (wave > 0.86) return C[0];
      if (wave < -0.9) return C[2];
      return r > 0.96 ? C[2] : C[1];
    }
    case "snow": return r > 0.97 ? C[2] : fbm(x * 0.06, y * 0.2, seed, 2) > 0.18 + BAYER[((y & 3) << 2) | (x & 3)] * 0.2 ? C[2] : r2 > 0.9 ? C[0] : C[1];
    case "basalt": case "obsidian": {
      const crack = Math.abs(fbm(x * 0.05, y * 0.16, seed, 3));
      if (crack < 0.018 + depth * 0.012) return deco;
      if (crack < 0.05) return C[3];
      return r > 0.9 ? C[2] : r < 0.06 ? C[0] : C[1];
    }
    case "mud": {
      const pool = fbm(x * 0.03, y * 0.11, seed + 4, 2);
      if (pool > 0.26) return pool > 0.3 ? deco : C[3];
      return r > 0.92 ? C[2] : r < 0.05 ? C[0] : C[1];
    }
    case "flagstone": {
      const row = Math.floor(y / 6), off = row % 2 ? 7 : 0, mortar = y % 6 === 0 || (x + off) % 14 === 0;
      if (mortar) return C[3];
      const tile = rand(Math.floor((x + off) / 14), row, seed);
      if (tile > 0.82 && r > 0.6) return deco; // moss between the stones
      return tile > 0.6 ? C[2] : y % 6 === 1 ? C[0] : C[1];
    }
    case "mycelium": return r > 0.975 ? deco : fbm(x * 0.08, y * 0.25, seed, 2) > 0.2 ? C[2] : r2 > 0.92 ? C[0] : C[1];
    default: return r > 0.93 ? C[2] : r < 0.07 ? C[0] : (x * 3 + y * 5) % 11 === 0 ? C[2] : C[1];
  }
}
const GROUND_DECO = { basalt: "#ff6a1a", obsidian: "#c7304a", mud: "#3a5a6a", flagstone: "#5a8a4a", mycelium: "#4fe0c8" };
const GLOWING = new Set(["basalt", "obsidian", "mycelium"]);

export class Backdrop {
  /** scene: { biome, seasonName, ground, seed }; fw, fh: the buffer's size; hy: the row the ground starts on. */
  constructor(scene, fw, fh, hy) {
    const land = LANDS[scene.biome] ?? LANDS.meadow, b = BIOMES[scene.biome];
    Object.assign(this, { scene, fw, fh, hy, biome: b, seed: scene.seed | 0 });
    this.land = land;
    const far = seasonal(land.far, 'summer').map(H);
    this.ranges = b.far.map((kind, i) => ({ ...ridge(kind, fw, this.seed + i * 53, i === 1), color: far[i], haze: i === 0 ? 0.55 : 0.22 }));
    const g = H(seasonal(land.ground, 'summer'));
    this.baseRGB = rgbOf(g);
    // A third, more distant plane: broad mountain faces dissolve into the horizon haze.
    this.farPeaks = Float32Array.from({length: fw}, (_,x) => {
      const rolling = fbm(x*0.007, 1.9, this.seed + 38, 3);
      return (scene.biome === 'coast' ? 9 : 34) + rolling*(scene.biome === 'coast' ? 23 : 59);
    });
    const C = [mix(g, H("#fff6dc"), 0.3) >>> 0, g, mix(g, H("#1c1638"), 0.22) >>> 0, mix(g, H("#120c26"), 0.48) >>> 0];
    const type = scene.ground, deco = H(GROUND_DECO[type] ?? "#000000"), gh = fh - hy;
    this.ground = new Uint32Array(fw * gh);
    this.snowMask = new Uint8Array(fw * gh);
    this.emit = []; // ground pixels that glow in the dark: [index in ground, colour]
    for (let y = 0; y < gh; y++) {
      const depth = y / Math.max(1, gh - 1);
      for (let x = 0; x < fw; x++) {
        let c = groundTexel(type, x, y, depth, this.seed, C, deco);
        if (y === 0) c = C[0];
        else if (y === 1 && rand(x, 1, this.seed) > 0.4) c = C[0];
        // nearer ground is a touch deeper in colour
        c = mix(c, C[3], depth * 0.2) >>> 0;
        this.ground[y * fw + x] = c;
        if (c === (mix(deco, C[3], depth * 0.2) >>> 0) && GLOWING.has(type)) this.emit.push(y * fw + x, deco);
        this.snowMask[y * fw + x] = clamp((fbm(x * 0.05, y * 0.2, this.seed + 21, 3) * 0.5 + 0.5) * 200 + rand(x, y, this.seed + 3) * 70, 0, 255);
      }
    }
    // a scatter of tufts, pebbles and flowers on the near ground
    const R = new Rng(this.seed + 77), n = Math.round(fw / 9);
    for (let i = 0; i < n; i++) {
      const x = R.int(2, fw - 3), y = R.int(3, gh - 2);
      const put = (dx, dy, c) => { const xx = x + dx, yy = y + dy; if (xx >= 0 && xx < fw && yy >= 1 && yy < gh) this.ground[yy * fw + xx] = c; };
      if (type === "grass" || type === "mud" || type === "dirt") {
        put(0, 0, C[2]); put(0, -1, C[0]); put(-1, -1, C[1]); put(1, -2, C[0]); put(1, -1, C[1]);
        if (type === "grass" && scene.seasonName !== "winter" && R.chance(0.3)) put(0, -2, H(R.pick(["#ffe27a", "#ff9ac8", "#ffffff", "#c684ff"])));
      } else { put(0, 0, C[3]); put(1, 0, C[3]); put(0, -1, C[0]); put(1, -1, C[2]); }
    }
    // stars: fixed places, each with its own twinkle
    this.stars = [];
    for (let i = 0, m = Math.round((fw * hy) / 520); i < m; i++) this.stars.push([R.int(0, fw - 1), R.int(0, Math.max(1, hy - 6)), R.range(0.4, 1), R.range(0, 6.3), R.range(0.6, 2.4)]);
    // clouds: loose rows of puffs that drift with the wind
    this.clouds = [];
    for (let i = 0; i < 12; i++) {
      const puffs = [], cw = R.range(26, 60);
      for (let k = 0, m = Math.round(cw / 7); k < m; k++) puffs.push([(k / (m - 1) - 0.5) * cw + R.range(-3, 3), R.range(-1, 2), R.range(5, 10) * (1 - Math.abs(k / (m - 1) - 0.5) * 0.9)]);
      this.clouds.push({ x: R.range(0, fw + 160), y: 8 + R.range(0, 1) ** 1.5 * hy * 0.55, speed: R.range(0.5, 1.2), puffs, w: cw });
    }
    this.buf = new Uint32Array(fw * fh);
    this.pen = horizonPen(this);
    this.tower = ({coast:'light', citadel:'eye', grove:'arcane'})[scene.biome] ?? null;
    this.towerX = Math.round(fw * R.range(0.49, 0.77));
    this.twinSun = scene.biome === 'desert' || R.chance(0.28);
    this.twinMoon = R.chance(0.64);
    this.cloudX = 0;
    this.war = 0; // 1: fires burn beyond the hills (the renderer sets it while the distant war is shown)
  }

  /** Re-light into this.buf. env: the Environment; dt: seconds since the last call (clouds drift); flash: 0..1 lightning. */
  render(env, dt = 0, flash = 0) {
    const { fw, fh, hy, buf } = this, amb = env.ambient, tint = this.biome.sky ?? [1, 1, 1];
    const [top, mid, low] = skyColors(env, tint);
    // ---- the sky: bands between three colours, dithered where they meet
    const BANDS = 11;
    for (let y = 0; y < hy; y++) {
      const t = (y / Math.max(1, hy - 1)) * (BANDS - 1), band = Math.floor(t), fr = t - band;
      const colAt = (b) => { const u = b / (BANDS - 1); return u < 0.55 ? mix(top, mid, u / 0.55) : mix(mid, low, (u - 0.55) / 0.45); };
      let a = colAt(band) >>> 0, b = colAt(Math.min(BANDS - 1, band + 1)) >>> 0;
      if (flash > 0) { a = mix(a, 0xfffff0e0, flash * 0.55) >>> 0; b = mix(b, 0xfffff0e0, flash * 0.55) >>> 0; }
      const row = y * fw, by = (y & 3) << 2;
      for (let x = 0; x < fw; x++) buf[row + x] = fr > BAYER[by | (x & 3)] ? b : a;
    }
    const night = (1 - amb.day) * (1 - clamp(env.cloud * 1.15));
    // ---- stars
    if (night > 0.05)
      for (const [sx, sy, mag, ph, sp] of this.stars) {
        const tw = 0.6 + 0.4 * Math.sin(env.clock * sp + ph), k = night * mag * tw;
        if (k < 0.25) continue;
        const i = sy * fw + sx;
        buf[i] = mix(buf[i], 0xffffffff, Math.min(1, k)) >>> 0;
        if (mag > 0.88 && k > 0.6 && sx > 0 && sx < fw - 1 && sy > 0) { buf[i - 1] = mix(buf[i - 1], 0xffffe8d8, 0.4) >>> 0; buf[i + 1] = mix(buf[i + 1], 0xffffe8d8, 0.4) >>> 0; buf[i - fw] = mix(buf[i - fw], 0xffffe8d8, 0.4) >>> 0; }
      }
    // ---- sun and moon ride an arc from one side to the other
    const veil = 1 - clamp(env.cloud * 0.9);
    const orb = (s, r, col, glowCol, moon, height = 0.72) => {
      const cx = Math.round(fw * (0.08 + 0.84 * s)), cy = Math.round(hy - Math.sin(Math.PI * s) * hy * height + 4), R2 = r * r, G = r * 2.2;
      for (let y = Math.max(0, Math.floor(cy - G)); y <= Math.min(hy - 1, Math.ceil(cy + G)); y++)
        for (let x = Math.max(0, Math.floor(cx - G)); x <= Math.min(fw - 1, Math.ceil(cx + G)); x++) {
          const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy, i = y * fw + x;
          if (d2 <= R2) {
            let c = col;
            if (moon) {
              const ex = dx - r * 0.92, ey = dy + r * 0.22;
              if (ex*ex + ey*ey < R2*0.8) c = mix(buf[i], col, 0.19);
              else if ((dx+r*0.35)**2+(dy+r*0.25)**2 < R2*0.035 || (dx+r*0.1)**2+(dy-r*0.4)**2 < R2*0.055) c = mix(c, H('#808ba9'), 0.48);
              else c = mix(c, H('#94aaca'), clamp(0.15 + dy/r*0.2));
            }
            buf[i] = mix(buf[i], c, 0.35 + 0.65 * veil) >>> 0;
          } else {
            const g = 1 - Math.sqrt(d2) / G;
            if (g > 0) { const k = g * g * 0.55 * veil; if (k > BAYER[((y & 3) << 2) | (x & 3)] * 0.5) buf[i] = mix(buf[i], glowCol, k) >>> 0; }
          }
        }
    };
    const dayS = (env.time - 0.25) / 0.5, nightS = (((env.time + 0.25) % 1) / 0.5);
    if (dayS > -0.04 && dayS < 1.04) { const lowSun = clamp(1 - sunHeight(env.time) * 2.4); orb(clamp(dayS, -0.04, 1.04), 8 + lowSun * 3, mix(0xffe0fbff, 0xff4a8cff, lowSun) >>> 0, mix(0xffb0f0ff, 0xff60a0ff, lowSun) >>> 0, false); }
    if (this.twinSun && dayS > -0.22 && dayS < 0.91) orb(dayS+0.15, 6, H('#ffd9a4'), H('#ffa78d'), false, 0.61);
    if (nightS < 1.04) orb(nightS, 16, H('#eff3ff'), H('#b6bddd'), true);
    const satellite = ((env.time + 0.32) % 1) / 0.5;
    if (this.twinMoon && satellite < 1.04) orb(satellite, 8, H('#f5b7c0'), H('#b188a9'), true, 0.56);
    // ---- clouds
    this.cloudX += dt * (6 + Math.abs(env.wind) * 0.35) * Math.sign(env.wind || 1);
    const cover = env.cloud, storm = clamp((cover - 0.75) / 0.25);
    const cl = mix(mix(H("#262e4a"), H("#ffffff"), amb.day), H("#ffcfa8"), amb.glow * 0.7), cs = mix(mix(H("#161b30"), H("#b9c7de"), amb.day), H("#b0688c"), amb.glow * 0.7);
    const cLight = mul(mix(cl, H("#8f97a6"), storm * 0.75) >>> 0, tint), cShade = mul(mix(cs, H("#4a5060"), storm * 0.8) >>> 0, tint);
    const shown = cover * this.clouds.length;
    for (let ci = 0; ci < this.clouds.length; ci++) {
      const c = this.clouds[ci], a = clamp(shown - ci);
      if (a <= 0.02) break;
      const span = fw + 160, cx = ((((c.x + this.cloudX * c.speed) % span) + span) % span) - 80;
      for (const [dx, dy, r] of c.puffs) {
        const px = Math.round(cx + dx), py = Math.round(c.y + dy), r2 = r * r;
        for (let y = Math.max(0, Math.floor(py - r)); y <= Math.min(hy - 1, Math.round(c.y + 3)); y++)
          for (let x = Math.max(0, Math.floor(px - r)); x <= Math.min(fw - 1, Math.ceil(px + r)); x++) {
            const ex = x - px, ey = y - py;
            if (ex * ex + ey * ey > r2) continue;
            if (a < 1 && a < BAYER[((y & 3) << 2) | (x & 3)]) continue;
            buf[y * fw + x] = ey > r * 0.15 || y >= c.y + 2 ? cShade : ex < -r*0.3 && ey < -r*0.45 ? mix(cLight, 0xffffffff, 0.16 + amb.day*0.16) : cLight;
          }
      }
    }
    // ---- the far ranges, hazed into the sky's horizon colour
    const lit = [amb.tint[0] + flash * 0.3, amb.tint[1] + flash * 0.3, amb.tint[2] + flash * 0.35];
    cyclone(this.pen, fw, hy, env.clock, env.cyclone, mid);
    const look = this.scene.look ?? {}, s = look.season ?? this.scene.seasonName, next = look.next ?? s, blend = look.blend ?? 0;
    const farA = seasonal(this.land.far, s), farB = seasonal(this.land.far, next);
    const massif = mix(mul(mix(H(farA[0]), H(farB[0]), blend), lit), low, 0.62);
    const litFace = mix(massif, low, 0.31), foot = mix(massif, low, 0.55);
    for (let x = 0; x < fw; x++) {
      const h = this.farPeaks[x], flank = this.farPeaks[Math.max(0,x-4)] < h;
      for (let k = 0; k < h && k < hy; k++) buf[(hy-1-k)*fw+x] = k < 14 ? foot : flank && k > h*0.48 ? litFace : massif;
    }
    // the war's fires burn beyond the hills: their smoke stands behind both ranges
    if (this.war) warSmoke(this.pen, fw, hy, this.seed, env.clock, env.wind, low, 1 - amb.day);
    for (const [layer, rg] of this.ranges.entries()) {
      if (layer === 1 && this.tower) landmark(this.pen, this.tower, this.towerX, hy - Math.round(rg.h[this.towerX]) + 2, env.clock, low, amb.day);
      const rangeColor = mix(H(farA[layer]), H(farB[layer]), blend);
      const base = mix(mul(rangeColor, lit), low, rg.haze) >>> 0, dark = mix(base, 0xff000000, 0.14) >>> 0, cap = mix(base, mul(H("#f4f8ff"), lit), 0.75) >>> 0;
      if (rg.F.sea) {
        // open water to the horizon: bands that catch the sky, glints that come and go
        const sea = mix(mul(rg.color, lit), low, 0.25) >>> 0, seaD = mix(sea, 0xff301808, 0.25) >>> 0, glint = mix(sea, 0xffffffff, 0.6) >>> 0;
        for (let y = hy - 9; y < hy; y++)
          for (let x = 0; x < fw; x++) {
            const g = rand(x >> 2, y, (env.clock * 2.5) | 0);
            buf[y * fw + x] = g > 0.985 && amb.day > 0.3 ? glint : (y + ((x + ((env.clock * 3) | 0)) >> 3)) % 3 === 0 ? seaD : sea;
          }
        continue;
      }
      const hgt = rg.h;
      for (let x = 0; x < fw; x++) {
        const h = Math.min(hy, Math.round(hgt[x]));
        for (let k = 0; k < h; k++) {
          const y = hy - 1 - k;
          buf[y * fw + x] = rg.F.caps && k > h - 5 - (x % 3) && h > 40 ? cap : hgt[Math.max(0, x - 2)] > hgt[x] + 1 ? dark : base;
        }
      }
      if (rg.F.cone && this.biome.glow) {
        // the crater's glow on the night sky
        let px = 0;
        for (let x = 1; x < fw; x++) if (hgt[x] > hgt[px]) px = x;
        const gc = H(this.biome.glow), cy = hy - Math.round(hgt[px]);
        eruption(this.pen, px, cy, env.clock, (this.seed >>> 0) % 19);
        for (let y = Math.max(0, cy - 16); y < cy + 2; y++) for (let x = Math.max(0, px - 22); x < Math.min(fw, px + 22); x++) {
          const d = Math.hypot((x - px) / 22, (y - cy) / 16);
          if (d < 1 && buf[y * fw + x] !== base && buf[y * fw + x] !== dark) buf[y * fw + x] = mix(buf[y * fw + x], gc, (1 - d) * (0.3 + 0.3 * (1 - amb.day))) >>> 0;
        }
      }
    }
    // A distant plateau joins the raised armies to the foreground, rather than leaving them in the sky.
    // It uses this biome's own ground and horizon colours and follows the field into boss-realm fades.
    {
      const earth = mul(mix(H(seasonal(this.land.ground, s)), H(seasonal(this.land.ground, next)), blend), lit);
      const farGround = mix(earth, low, 0.48), nearGround = mix(earth, low, 0.24);
      for (let y = Math.max(0, hy - 53); y < hy; y++) {
        const depth = (y - (hy - 53)) / 53;
        const base = mix(farGround, nearGround, depth);
        for (let x = 0; x < fw; x++) {
          const grain = rand(x >> 2, y >> 1, this.seed);
          const soil = grain > 0.96 ? mix(base, low, 0.15) : base;
          const i = y * fw + x;
          buf[i] = mix(buf[i], soil, 0.65 - 0.4 * depth);
        }
      }
    }
    // ---- the ground: its texture, snowed over or rain-dark, lit for the hour
    const gh = fh - hy, snowAt = env.snow * 255, wet = 1 - env.wet * 0.22, G = this.ground, M = this.snowMask;
    const tr = lit[0] * wet, tg = lit[1] * wet, tb = lit[2] * (wet + env.wet * 0.05);
    const delta = rgbOf(mix(H(seasonal(this.land.ground,s)), H(seasonal(this.land.ground,next)), blend)).map((v,i) => v-this.baseRGB[i]);
    for (let y = 0; y < gh; y++) {
      const row = (hy + y) * fw, grow = y * fw;
      for (let x = 0; x < fw; x++) {
        let c = G[grow + x];
        const m = M[grow + x];
        if (m < snowAt) c = m < snowAt - 40 ? (m & 4 ? 0xfffff4ea : 0xffffffff) : 0xfff2dcc8;
        const shift = m < snowAt ? 0 : 0.85;
        buf[row + x] = pack(((c & 255)+delta[0]*shift)*tr, (((c>>>8)&255)+delta[1]*shift)*tg, (((c>>>16)&255)+delta[2]*shift)*tb);
      }
    }
    // a soft seam where land meets sky
    const seam = mix(low, 0xff000000, 0.08) >>> 0;
    if (hy > 0) for (let x = 0; x < fw; x++) if (BAYER[x & 3] > 0.5) buf[(hy - 1) * fw + x] = mix(buf[(hy - 1) * fw + x], seam, 0.3) >>> 0;
    this.low = low;
    return buf;
  }
}
void rgbOf; void lerp;
