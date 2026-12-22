// What falls from the sky and blows along the ground: rain that splashes, snow that drifts, leaves and petals that
// tumble, sand, ash, embers and fireflies. A fixed pool of particles (never more than LIMITS.precip), driven by the
// environment's wind, and shoved about by blasts.

import { LIMITS } from "./physics.js";

export const K = { NONE: 0, RAIN: 1, SNOW: 2, LEAF: 3, PETAL: 4, SAND: 5, ASH: 6, SPLASH: 7, EMBER: 8, FIREFLY: 9 };
const KIND_OF = { rain: K.RAIN, snow: K.SNOW, leaf: K.LEAF, petal: K.PETAL, sand: K.SAND, ash: K.ASH };
// particles a second for every 100 px of screen width, at rate 1
const PER_100 = { [K.RAIN]: 85, [K.SNOW]: 30, [K.LEAF]: 9, [K.PETAL]: 10, [K.SAND]: 60, [K.ASH]: 20 };

export class Precip {
  constructor(rng, cap = LIMITS.precip) {
    this.rng = rng;
    this.cap = cap;
    this.list = Array.from({ length: cap }, () => ({ k: K.NONE, x: 0, y: 0, vx: 0, vy: 0, life: 0, land: 0, seed: 0, rest: 0, size: 1 }));
    this.cursor = 0;
    this.acc = 0;
    this.accAmbient = 0;
    this.count = 0;
    this.clock = 0;
  }
  slot() {
    for (let n = 0; n < this.cap; n++) {
      const p = this.list[(this.cursor = (this.cursor + 1) % this.cap)];
      if (p.k === K.NONE) return p;
    }
    return null;
  }
  /**
   * env: the Environment; view: { half (half the screen's width), top (world y of the top edge), bottom (world y of the
   * bottom edge), horizon (world y where the ground starts) }.
   */
  update(dt, env, view) {
    this.clock += dt;
    const R = this.rng, wind = env.wind, kind = KIND_OF[env.precip] ?? K.NONE, width = view.half * 2 + 60;
    // new ones
    if (kind && env.rate > 0.01) {
      this.acc += dt * PER_100[kind] * env.rate * (width / 100);
      const fall = kind === K.RAIN ? 0.45 : kind === K.SAND ? 0.2 : 4;
      for (; this.acc >= 1; this.acc--) {
        const p = this.slot();
        if (!p) { this.acc = 0; break; }
        p.k = kind; p.seed = R.next() * 100; p.rest = 0; p.size = R.chance(0.3) ? 2 : 1;
        p.land = R.range(view.horizon + 1, view.bottom + 4);
        if (kind === K.SAND && R.chance(0.7)) {
          // sand comes in from the windward edge
          p.x = -Math.sign(wind || 1) * (view.half + 10); p.y = R.range(view.top * 0.5, view.bottom);
          p.vx = wind * R.range(1.4, 2.4); p.vy = R.range(-12, 30); p.life = R.range(1, 2.4);
          continue;
        }
        // start upwind far enough that it lands somewhere on screen
        p.x = R.range(-width / 2, width / 2) - wind * fall * R.range(0.3, 1); p.y = view.top - R.range(2, 30);
        if (kind === K.RAIN) { p.vy = R.range(400, 520); p.vx = wind * 1.3; p.life = 3; }
        else if (kind === K.SNOW) { p.vy = R.range(24, 50); p.vx = wind * 0.7; p.life = 14; }
        else if (kind === K.ASH) { p.vy = R.range(16, 36); p.vx = wind * 0.6; p.life = 16; }
        else { p.vy = R.range(26, 62); p.vx = wind * 0.9; p.life = 12; }
      }
    } else this.acc = 0;
    // the land's own motes: embers off hot rock, fireflies on warm nights
    const b = env.biomeDef, hot = b.ground === "basalt" || b.ground === "obsidian";
    const flies = !hot && env.ambient.day < 0.35 && !env.precip && (b.ground === "mycelium" || (b.seasonal && (env.seasonName === "summer" || env.seasonName === "spring")));
    if (hot || flies) {
      this.accAmbient += dt * (hot ? 5 : 2.2) * (width / 300);
      for (; this.accAmbient >= 1; this.accAmbient--) {
        const p = this.slot();
        if (!p) break;
        p.seed = R.next() * 100; p.rest = 0; p.size = 1; p.x = R.range(-width / 2, width / 2); p.land = 1e9;
        if (hot) { p.k = K.EMBER; p.y = R.range(view.horizon, view.bottom); p.vy = -R.range(14, 40); p.vx = wind * 0.5; p.life = R.range(2, 4.5); }
        else { p.k = K.FIREFLY; p.y = R.range(-60, view.horizon + 16); p.vx = R.range(-6, 6); p.vy = R.range(-4, 4); p.life = R.range(5, 10); }
      }
    }
    // move them
    let n = 0;
    for (const p of this.list) {
      if (p.k === K.NONE) continue;
      if ((p.life -= dt) <= 0) { p.k = K.NONE; continue; }
      n++;
      switch (p.k) {
        case K.RAIN:
          p.vx += (wind * 1.3 - p.vx) * Math.min(1, dt * 3);
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.y >= p.land) { p.k = K.SPLASH; p.y = p.land; p.life = 0.18; }
          break;
        case K.SPLASH: break;
        case K.SAND:
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (Math.abs(p.x) > view.half + 30) p.k = K.NONE;
          break;
        case K.EMBER:
          p.vx += (wind * 0.5 + Math.sin(this.clock * 2 + p.seed) * 14 - p.vx) * Math.min(1, dt * 1.5);
          p.x += p.vx * dt; p.y += p.vy * dt;
          break;
        case K.FIREFLY:
          p.vx += Math.cos(this.clock * 0.9 + p.seed) * 10 * dt; p.vy += Math.sin(this.clock * 1.3 + p.seed * 2) * 8 * dt;
          p.vx -= p.vx * 0.6 * dt; p.vy -= p.vy * 0.6 * dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
          break;
        default: {
          // snow, ash, leaves, petals: slow fallers that the wind owns
          if (p.rest > 0) {
            p.rest -= dt;
            // a strong gust drags what lies on the ground along it
            if (Math.abs(wind) > 55 && (p.k === K.LEAF || p.k === K.PETAL)) { p.x += wind * 0.45 * dt; if (((this.clock * 9 + p.seed) | 0) % 9 === 0) { p.rest = 0; p.vy = -30 - Math.abs(wind) * 0.3; p.vx = wind * 0.6; p.land = Math.min(p.land, p.y); p.y -= 1; } }
            if (p.rest <= 0 && p.vy >= 0) p.life = Math.min(p.life, 0.6);
            break;
          }
          const flutter = p.k === K.SNOW || p.k === K.ASH ? 9 : 26;
          p.vx += (wind * (p.k === K.SNOW ? 0.7 : 0.95) + Math.sin(this.clock * 2.2 + p.seed) * flutter - p.vx) * Math.min(1, dt * 1.8);
          if (p.vy < 40) p.vy += 60 * dt;
          p.x += p.vx * dt; p.y += (p.vy + Math.cos(this.clock * 3 + p.seed) * flutter * 0.4) * dt;
          if (p.y >= p.land && p.vy > 0) {
            p.y = p.land; p.vx = 0; p.vy = 0;
            p.rest = p.k === K.LEAF || p.k === K.PETAL ? R.range(1.5, 4.5) : 0.5;
            p.life = Math.max(p.life, p.rest + 0.3);
          }
        }
      }
      if (p.y > view.bottom + 8 || p.x < -view.half - 80 || p.x > view.half + 80) p.k = K.NONE;
    }
    this.count = n;
  }
  /** A blast throws the light things about. */
  impulse(x, y, r, power) {
    for (const p of this.list) {
      if (p.k === K.NONE || p.k === K.RAIN || p.k === K.SPLASH) continue;
      const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy);
      if (d > r * 1.4) continue;
      const k = (1 - d / (r * 1.4)) * power * 5, n = d || 1;
      p.vx += (dx / n) * k; p.vy = (dy / n) * k - Math.abs(k) * 0.6;
      if (p.rest > 0) { p.rest = 0; p.land = p.y; p.y -= 2; p.life = Math.max(p.life, 2); }
    }
  }
  clear() {
    for (const p of this.list) p.k = K.NONE;
    this.count = 0;
  }
}
