// A little extra light on the fight, drawn by the renderer and owned by it: nothing here touches the World, uses its
// random numbers or changes what happens, so a battle plays out the same with it on or off.
//
//   * a ring of light that runs out along the ground from every real explosion, and from where a fighter falls;
//   * a brief star of streaks on a critical or heavy blow;
//   * a faint pool of team colour under each fighter (stronger at night, slowly pulsing when they are nearly spent);
//   * now and then, on a clear night, a shooting star;
//   * a soft vignette that closes in a little while a general or the demon king is announced.
//
// Everything is capped (POLISH_LIMITS), short-lived, and advanced only by the time the renderer is given, so it
// holds still when the wallpaper is paused. None of it flashes: the quickest thing here fades over a seventh of a second.

import { hex, clamp } from "../../../src/core/index.js";

const H = (c) => hex(c) >>> 0;
export const POLISH_LIMITS = { rings: 6, bursts: 4, stars: 1 };
const RING = { fire: "#ffb060", ice: "#b8e8ff", shock: "#d8f4ff", holy: "#fff2a8", dark: "#b070ff", arcane: "#d09aff", earth: "#e6d2aa", acid: "#b8ec60", water: "#90d8ff", wind: "#ffffff" };
const TEAM = { hero: H("#58b0ff"), horde: H("#ff5848") };
const GOLD = H("#ffe9a0"), WHITE = 0xffffffff, STAR = H("#dcecff");
const TAU = Math.PI * 2;

export class Polish {
  constructor(seed = 0x9e3779b9) {
    this.seed = seed >>> 0 || 1;
    this.rings = []; this.bursts = []; this.star = null;
    this.starIn = 6 + this.rand() * 10;
    this.clock = 0; this.grip = 0;
    this.vig = null;
  }
  rand() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }

  /** A frame's World.drain() events: the rings and bursts start from things that really happened, where they happened. */
  notify(events) {
    for (const e of events ?? []) {
      if (!e || !Number.isFinite(e.x)) continue;
      if (e.type === "blast" && e.p >= 12) this.ring(e.x, 12 + Math.min(52, e.p) * 0.9, H(RING[e.kind] ?? "#ffffff"), 0.42, 0.4 + Math.min(1, e.p / 52) * 0.35);
      else if (e.type === "death") this.ring(e.x, 44, TEAM[e.side] ?? WHITE, 0.7, 0.5);
      else if (e.type === "crit" || (e.type === "hit" && e.heavy)) this.burst(e.x, Number.isFinite(e.y) ? e.y : -14, e.type === "crit");
    }
  }
  ring(x, R, c, dur, k) {
    if (this.rings.length >= POLISH_LIMITS.rings) this.rings.shift();
    this.rings.push({ x, R, c, k, t: 0, dur });
  }
  burst(x, y, crit) {
    if (this.bursts.length >= POLISH_LIMITS.bursts) this.bursts.shift();
    this.bursts.push({ x, y, t: 0, dur: crit ? 0.22 : 0.15, n: crit ? 10 : 6, len: crit ? 12 : 7, a0: this.rand() * TAU, c: crit ? GOLD : WHITE });
  }

  /** dt: seconds of picture time (0 while paused). night: 0 day..1 night. */
  update(dt, W, night) {
    if (!(dt > 0)) return;
    this.clock += dt;
    for (let i = this.rings.length - 1; i >= 0; i--) if ((this.rings[i].t += dt) >= this.rings[i].dur) this.rings.splice(i, 1);
    for (let i = this.bursts.length - 1; i >= 0; i--) if ((this.bursts[i].t += dt) >= this.bursts[i].dur) this.bursts.splice(i, 1);
    // the frame closes in while a banner is up, and opens again after
    const want = W.banner ? 1 : 0;
    this.grip += clamp(want - this.grip, -dt * 1.2, dt * 1.6);
    if (this.star) { if ((this.star.t += dt) >= this.star.dur) this.star = null; }
    else if (night > 0.75 && W.env.weather === "clear" && W.env.cloud < 0.4 && !W.transition) {
      if ((this.starIn -= dt) <= 0) {
        const L = W.view, sky = L.horizon - L.top, dir = this.rand() < 0.5 ? -1 : 1;
        this.star = { x: (this.rand() * 1.4 - 0.7) * L.half, y: L.top + 6 + this.rand() * sky * 0.3, vx: dir * (90 + this.rand() * 70), vy: 30 + this.rand() * 30, t: 0, dur: 0.55 + this.rand() * 0.3 };
        this.starIn = 9 + this.rand() * 22;
      }
    }
  }

  /** Draw into the frame's light layer. p: a painter placed at the world origin. */
  draw(p, W, night) {
    // team light on the ground under each fighter
    for (const f of W.both()) {
      if (f.alpha < 0.2) continue;
      const c = TEAM[f.side], low = f.hp / f.maxHp < 0.25 ? 0.5 + 0.5 * Math.sin(this.clock * 5) : 0;
      const k = (0.1 + 0.2 * night + 0.1 * low) * f.alpha, rx = f.cls.half + 9, x0 = Math.round(f.px);
      for (let dy = 0; dy <= 4; dy++)
        for (let dx = -rx; dx <= rx; dx++) {
          const q = 1 - (dx / rx) ** 2 - (dy / 5) ** 2;
          if (q > 0) p.light(x0 + dx, 1 + dy, c, k * q);
        }
    }
    // shockwaves: a flat ring racing outward on the ground, thinning as it goes
    for (const r of this.rings) {
      const u = r.t / r.dur, e = 1 - (1 - u) * (1 - u), rx = 4 + r.R * e, ry = Math.max(1.5, rx * 0.2), k = r.k * (1 - u) * (1 - u), n = Math.ceil(rx * 5);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, cx = r.x + Math.cos(a) * rx, cy = 2 + Math.sin(a) * ry;
        p.light(cx, cy, r.c, k);
        if (u < 0.5) p.light(cx, cy - 1, r.c, k * 0.5);
      }
    }
    // impact stars: streaks flung outward from the blow
    for (const b of this.bursts) {
      const u = b.t / b.dur, r0 = 5 + 16 * u, k = 0.85 * (1 - u);
      for (let i = 0; i < b.n; i++) {
        const a = b.a0 + (i / b.n) * TAU, cs = Math.cos(a), sn = Math.sin(a) * 0.8, len = b.len * (1 - u * 0.5) * (i & 1 ? 0.6 : 1);
        for (let d = 0; d < len; d++) p.light(b.x + cs * (r0 + d), b.y + sn * (r0 + d), b.c, k * (1 - d / len));
      }
    }
    // a shooting star
    const s = this.star;
    if (s) {
      const u = s.t / s.dur, k = Math.sin(Math.PI * Math.min(1, u * 1.15)) * night, sp = Math.hypot(s.vx, s.vy), hx = s.x + s.vx * s.t, hy = s.y + s.vy * s.t;
      for (let d = 0; d < 14; d++) p.light(hx - (s.vx / sp) * d, hy - (s.vy / sp) * d, STAR, k * (1 - d / 14) * (d ? 0.7 : 1));
    }
  }

  /**
   * Darken the finished picture towards its corners. rgba: fw x fh pixels. The falloff is worked out once per size;
   * only the pixels it touches are visited.
   */
  vignette(rgba, fw, fh) {
    let v = this.vig;
    if (!v || v.fw !== fw || v.fh !== fh) {
      const idx = [], amt = [], cx = (fw - 1) / 2, cy = (fh - 1) / 2;
      for (let y = 0; y < fh; y++)
        for (let x = 0; x < fw; x++) {
          const r = Math.hypot((x - cx) / cx, (y - cy) / cy) / Math.SQRT2, t = clamp((r - 0.55) / 0.45), s = t * t * (3 - 2 * t);
          if (s > 0.01) { idx.push((y * fw + x) * 4); amt.push(Math.round(s * 255)); }
        }
      v = this.vig = { fw, fh, idx: Uint32Array.from(idx), amt: Uint8Array.from(amt) };
    }
    // up to 26% darker in the very corners, 36% while the frame is closed in
    const strength = Math.round((0.26 + 0.1 * this.grip) * 256), idx = v.idx, amt = v.amt;
    for (let i = 0; i < idx.length; i++) {
      const j = idx[i], m = 65536 - amt[i] * strength;
      rgba[j] = (rgba[j] * m) >> 16; rgba[j + 1] = (rgba[j + 1] * m) >> 16; rgba[j + 2] = (rgba[j + 2] * m) >> 16;
    }
  }
}
