// The light, the sky and the season: turns the clock and the weather into the colours the renderer uses.

import { clamp, lerp, rgb, smooth } from "../core/util.js";

const K = (h, sun, sky, ground, bg1, bg2, cloud, night) => ({ h, sun, sky, ground, bg1: rgb(bg1), bg2: rgb(bg2), cloud: rgb(cloud), night });
const DAYLIGHT = [
  K(0, [0.2, 0.27, 0.46], [0.31, 0.36, 0.6], [0.22, 0.23, 0.42], "#1b2352", "#0e1335", "#39487f", 1),
  K(4.6, [0.2, 0.27, 0.46], [0.31, 0.36, 0.6], [0.22, 0.23, 0.42], "#1f2a5e", "#111740", "#44538a", 1),
  K(6, [0.62, 0.42, 0.36], [0.5, 0.48, 0.64], [0.36, 0.33, 0.46], "#f7b7a0", "#7c86c4", "#ffdccf", 0.35),
  K(8, [0.68, 0.6, 0.46], [0.6, 0.63, 0.74], [0.42, 0.4, 0.48], "#a6dcf2", "#6aaee0", "#f4fbff", 0),
  K(16, [0.68, 0.61, 0.47], [0.6, 0.64, 0.75], [0.42, 0.41, 0.48], "#96d3f2", "#5aa2dc", "#f0faff", 0),
  K(18.4, [0.8, 0.5, 0.24], [0.54, 0.48, 0.58], [0.38, 0.32, 0.43], "#ffbe86", "#cf7a80", "#ffe3c4", 0.15),
  K(20, [0.36, 0.28, 0.42], [0.42, 0.4, 0.62], [0.28, 0.26, 0.44], "#7d61a8", "#3d3c80", "#b99bd2", 0.75),
  K(21.6, [0.2, 0.27, 0.46], [0.31, 0.36, 0.6], [0.22, 0.23, 0.42], "#1b2352", "#0e1335", "#39487f", 1),
  K(24, [0.2, 0.27, 0.46], [0.31, 0.36, 0.6], [0.22, 0.23, 0.42], "#1b2352", "#0e1335", "#39487f", 1),
];
const mixA = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const toward = (c, d, t) => mixA(c, typeof d === "string" ? rgb(d) : d, t);
// grass, second grass, leaf tint and how strongly it covers the tree's own green
const SEASON = [
  { g: "#8ed45c", gk: 0.28, leaf: "#f2a7c3", lm: 0.16 }, { g: "#74b84f", gk: 0, leaf: "#4f9a45", lm: 0 },
  { g: "#d9a13f", gk: 0.42, leaf: "#e07a2e", lm: 0.72 }, { g: "#a9b0a0", gk: 0.45, leaf: "#8a7f6a", lm: 0.5 },
];

/** Colours that drift slowly are kept in here between frames. */
export class Sky {
  constructor() { this.snow = 0; this.wet = 0; this.rain = 0; this.snowing = 0; this.fog = 0; this.cloudy = 0; this.freeze = 0; this.dim = 0; this.first = true; }
  /** time of day in hours, season 0..3 with part (0..1 through it), weather id, the town's palette. */
  env(dt, { hour, season, part, weather, palette, winter = 0 }) {
    let i = 0; while (DAYLIGHT[i + 1].h <= hour) i++; const a = DAYLIGHT[i], b = DAYLIGHT[i + 1], t = smooth(a.h, b.h, hour), night = lerp(a.night, b.night, t);
    const W = weather, k = this.first ? 1 : 1 - Math.exp(-dt * 0.8), slow = this.first ? 1 : 1 - Math.exp(-dt * 0.12), go = (key, v, r = k) => (this[key] = Math.abs(this[key] - v) < 0.002 ? v : lerp(this[key], v, r)); this.first = false;
    go("rain", W === "storm" ? 1 : W === "rain" ? 0.6 : 0); go("snowing", W === "snow" ? 1 : 0); go("fog", W === "fog" ? 0.8 : 0); go("cloudy", { clear: 0.25, cloudy: 1, rain: 1, storm: 1, snow: 0.8, fog: 0.4 }[W] ?? 0.3); go("dim", { rain: 0.6, storm: 1, cloudy: 0.3, snow: 0.35, fog: 0.4 }[W] ?? 0); go("wet", W === "rain" || W === "storm" ? 1 : 0, slow * 2);
    const cold = palette.dry ? 0 : season === 3 ? 0.85 : 0; go("snow", clamp(Math.max(cold, W === "snow" ? 0.75 : 0) + winter * (season === 3 ? 0.2 : season === 1 ? 0 : 0.3)), slow); go("freeze", cold && winter + 0.4 > 0.3 ? 0.55 : 0, slow);
    const ang = -0.35 + (night > 0.6 ? -0.35 : clamp((hour - 12) / 7, -1, 1) * -0.62), el = night > 0.6 ? 0.95 : lerp(1.02, 0.52, Math.abs(clamp((hour - 12.5) / 6.8, -1, 1)) ** 1.6), d = this.dim, grey = (c, m) => toward(c, mixA([0.5, 0.52, 0.58], [0.18, 0.2, 0.32], night), m), S = SEASON[season], N = SEASON[(season + 1) % 4], u = smooth(0.8, 1, part);
    const tint = (base, m) => toward(toward(rgb(base), S.g, palette.dry ? S.gk * 0.2 : S.gk * m), N.g, u * N.gk * (palette.dry ? 0.2 : m)), sun = mixA(a.sun, b.sun, t).map((v) => v * (1 - d * 0.55)), sky = mixA(a.sky, b.sky, t).map((v) => v * (1 - d * 0.1));
    return {
      sun: [Math.sin(ang) * Math.cos(el), Math.sin(el), Math.cos(ang) * Math.cos(el)], sunCol: grey(sun, d * 0.2), skyCol: grey(sky, d * 0.25), groundCol: mixA(a.ground, b.ground, t), bg1: grey(mixA(a.bg1, b.bg1, t), d * 0.6), bg2: grey(mixA(a.bg2, b.bg2, t), d * 0.6), cloud: grey(mixA(a.cloud, b.cloud, t), d * 0.45), night,
      cloudy: this.cloudy, rain: this.rain, snowing: this.snowing, fog: this.fog, snow: this.snow, wet: this.wet, freeze: this.freeze, wind: 0.6 + this.dim * 1.1, crop: [0.55, 1, 0.95, 0.24][season] * (season === 0 ? 0.5 + part : 1), season,
      grass: tint(palette.grass, 1), grass2: tint(palette.grass2, 0.85), dirt: rgb(palette.dirt), rock: rgb(palette.rock), sand: rgb(palette.sand), water: rgb(palette.water), deep: rgb(palette.deep), leafTint: toward(rgb(S.leaf), N.leaf, u), leafMix: palette.kind === "leafy" ? lerp(S.lm, N.lm, u) : palette.kind === "pine" ? 0.1 * S.lm : 0,
    };
  }
}
/** The light in a dungeon room. */
export function roomEnv(theme) {
  const amb = rgb(theme.ambient), l = rgb(theme.light), bd = rgb(theme.backdrop);
  return { sun: [-0.35, 0.8, 0.48], sunCol: l.map((v) => v * 0.3 + 0.12), skyCol: amb.map((v, i) => v * 1.1 + 0.2 + l[i] * 0.06), groundCol: amb.map((v) => v * 0.9 + 0.06), bg1: bd.map((v) => v * 1.5 + 0.02), bg2: bd, cloud: bd, night: 1, cloudy: 0, rain: 0, snowing: 0, fog: 0, snow: 0, wet: 0, freeze: 0, wind: 0.5, crop: 1, season: 1, void: true, grass: rgb("#5da348"), grass2: rgb("#4f8f45"), dirt: rgb(theme.floor), rock: rgb(theme.wall), sand: rgb(theme.floor2), water: rgb("#3f9fd1"), deep: rgb("#23609c"), leafTint: rgb("#5f9a45"), leafMix: 0 };
}
export const STUDIO = { sun: [-0.32, 0.72, 0.62], sunCol: [0.62, 0.56, 0.46], skyCol: [0.68, 0.7, 0.78], groundCol: [0.5, 0.48, 0.56], bg1: [0, 0, 0], bg2: [0, 0, 0], cloud: [1, 1, 1], night: 0, cloudy: 0, rain: 0, snowing: 0, fog: 0, snow: 0, wet: 0, freeze: 0, wind: 0, crop: 0.95, season: 1, grass: rgb("#74b84f"), grass2: rgb("#5da348"), dirt: rgb("#8a6242"), rock: rgb("#8d8798"), sand: rgb("#e0c98a"), water: rgb("#3f9fd1"), deep: rgb("#23609c"), leafTint: rgb("#4f9a45"), leafMix: 0 };
