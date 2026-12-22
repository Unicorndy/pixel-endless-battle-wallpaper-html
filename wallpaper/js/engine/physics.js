// What flies when things break. Small stuff is pixelfx's own simulation (src/core/sim.js: Particles for sparks, smoke,
// dust and fire, Bits for rigid chunks and shards that tumble, bounce and settle, Lights, Blazes); this module owns one
// shared set of them for the whole scene, keeps every list under a hard cap, lets the wind push the light things and
// lets later blasts kick debris that had already come to rest. Big stuff (corpses, felled trunks) are rigid sprites.

import { Particles, Bits, Lights, Blazes, P, PF, B, GRAVITY, hex, clamp } from "../../../src/core/index.js";

/** Hard caps. Nothing in the scene grows past these however long it runs. */
export const LIMITS = { particles: 900, bits: 160, lights: 40, blazes: 10, bodies: 26, corpsesPerSide: 6, decals: 14, fx: 30, precip: 420, burning: 4 };

// world floor lines (y grows downward; the fighters' feet are at y = 0): debris settles on one of three depths
const LANES = [-3, 2, 7];
const DRIFTERS = new Set([P.SMOKE, P.VAPOUR, P.DUST, P.EMBER, P.FLAKE, P.FIRE]);

export class Debris {
  constructor(rng) {
    this.rng = rng;
    this.ps = new Particles({ rng, ground: () => 2, onLand: (x, y) => this.blaze(x, y, rng.range(1.2, 2.8), rng.range(0.45, 0.85)) });
    this.lanes = LANES.map((y) => new Bits({ ground: () => y }));
    this.lights = new Lights();
    this.blazes = new Blazes(this.ps);
    this.dropped = 0;
  }
  get particleCount() { return this.ps.count; }
  get bitCount() { return this.lanes[0].count + this.lanes[1].count + this.lanes[2].count; }

  /** A pixelfx particle (P.SPARK, P.SMOKE, P.DUST...), unless the scene is already full of them. */
  spawn(kind, x, y, vx, vy, life, col, size = 1, delay = 0, flag = 0) {
    if (this.ps.count >= LIMITS.particles) { this.dropped++; return false; }
    this.ps.spawn(kind, x, y, vx, vy, life, col, size, delay, flag);
    return true;
  }
  /** A rigid bit of debris (pixelfx Bits). When full, the oldest piece at rest makes room. */
  chunk(b) {
    if (this.bitCount >= LIMITS.bits) {
      let made = false;
      for (const lane of this.lanes) {
        const i = lane.list.findIndex((q) => q.rest);
        if (i >= 0) { lane.list.splice(i, 1); made = true; break; }
      }
      if (!made) { this.dropped++; return false; }
    }
    this.lanes[this.rng.int(0, 2)].add(b);
    return true;
  }
  light(x, y, r, color, k, life) {
    if (this.lights.list.length < LIMITS.lights) this.lights.add(x, y, r, color, k, life);
  }
  blaze(x, y, life, power) {
    if (this.blazes.count < LIMITS.blazes) this.blazes.add(x, y, life, power);
  }

  /** A burst of chunks, shards or leaves of one material flying away from (bx, by). mat: an entry of MATERIALS. */
  burst(mat, x, y, n, bx, by, power = 1, spread = 10) {
    const R = this.rng;
    for (let i = 0; i < n; i++) {
      const px = x + R.range(-spread, spread), py = y - R.range(0, spread * 1.6);
      let dx = px - bx, dy = py - by - 10;
      const d = Math.hypot(dx, dy) || 1, sp = R.range(70, 190) * power;
      dx /= d; dy /= d;
      const vx = dx * sp + R.range(-30, 30), vy = dy * sp - R.range(60, 150) * power;
      if (mat.bits === "leaf") this.spawn(P.FLAKE, px, py, vx * 0.7, vy * 0.6, R.range(1.2, 2.6), R.pick(mat.ramp.slice(2)), R.chance(0.4) ? 1.6 : 1);
      else if (mat.bits === "shard") this.chunk({ kind: B.SHARD, x: px, y: py, vx, vy, a: R.range(0, 6.3), va: R.range(-14, 14), s: R.range(3, 6), c: R.pick(mat.ramp.slice(2)), bounce: 0.35, drag: 0.4, life: R.range(4, 9) });
      else this.chunk({ kind: B.CHUNK, x: px, y: py, vx, vy, a: R.range(0, 6.3), va: R.range(-10, 10), s: R.range(1.6, 3.6), ramp: mat.ramp, bounce: 0.32, drag: 0.3, life: R.range(5, 11) });
    }
    for (let i = 0; i < Math.min(8, n); i++) this.spawn(P.DUST, x + R.range(-spread, spread), y - R.range(0, spread), R.range(-40, 40) * power, R.range(-50, -8), R.range(0.5, 1.2), mat.dust, R.range(3, 6));
  }

  /** Shove everything loose near (x, y): debris at rest wakes up and flies again; pull: inwards instead. */
  impulse(x, y, r, power, pull = false) {
    for (const lane of this.lanes)
      for (const b of lane.list) {
        const dx = b.x - x, dy = b.y - y - 6, d = Math.hypot(dx, dy);
        if (d > r) continue;
        const k = (1 - d / r) * power * 5.5 * (pull ? -0.7 : 1), n = d || 1;
        b.vx += (dx / n) * k + (pull ? 0 : (dx >= 0 ? 1 : -1) * power * 0.6);
        b.vy += (dy / n) * k - Math.abs(k) * 0.9;
        b.va += (dx >= 0 ? 1 : -1) * k * 0.08;
        b.rest = false;
        b.life = Math.max(b.life, 2.5);
      }
    for (const p of this.ps.list) {
      const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy);
      if (d > r || !DRIFTERS.has(p.k)) continue;
      const k = (1 - d / r) * power * 4 * (pull ? -1 : 1), n = d || 1;
      p.vx += (dx / n) * k;
      p.vy += (dy / n) * k;
    }
  }

  update(dt, wind = 0) {
    // the wind carries smoke, dust, embers and leaves along
    if (wind)
      for (const p of this.ps.list) {
        if (!DRIFTERS.has(p.k)) continue;
        const grip = p.k === P.FIRE ? 0.5 : p.k === P.FLAKE ? 1.6 : 1.1;
        p.vx += (wind * 0.8 - p.vx) * Math.min(1, grip * dt);
      }
    this.ps.update(dt);
    for (const lane of this.lanes) lane.update(dt);
    this.lights.update(dt);
    this.blazes.update(dt);
    // pixelfx particles breed (fire leaves smoke, brands trail flame): trim if a chain reaction overshoots
    const over = this.ps.list.length - LIMITS.particles * 1.15;
    if (over > 0) { this.ps.list.splice(0, Math.ceil(over)); this.dropped += Math.ceil(over); }
    if (this.blazes.list.length > LIMITS.blazes) this.blazes.list.length = LIMITS.blazes;
  }

  clear() {
    this.ps.list.length = 0;
    for (const lane of this.lanes) lane.list.length = 0;
    this.lights.list.length = 0;
    this.blazes.list.length = 0;
  }
  /** Let everything lying about fade away over `t` seconds (the battlefield is changing). */
  fadeOut(t) {
    for (const lane of this.lanes) for (const b of lane.list) b.life = Math.min(b.life, t * (0.5 + 0.5 * this.rng.next()));
    for (const b of this.blazes.list) b.life = Math.min(b.life, t);
  }
}

/**
 * A rigid sprite. mode "free": thrown, spinning, bouncing, then settling flat (a corpse); "pivot": hinged at its base and
 * falling over under its own weight (a felled tree, a pillar); "rest": lying still. Angles are radians, clockwise on screen.
 * (x, y) is the sprite's pivot in the world: its centre when free, the hinge when pivoting.
 */
export class Body {
  constructor(o) {
    Object.assign(this, {
      sprite: null, x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, mode: "free", flip: false, life: Infinity, fade: 1.2, age: 0,
      px: 0, py: 0, len: 30, lie: Math.PI / 2, floor: 2, kind: "piece", side: null, shade: 0, bounced: 0, gone: false, tag: null,
    }, o);
    if (this.sprite && o.px === undefined) { this.px = this.sprite.w / 2; this.py = this.sprite.h / 2; }
  }
  /** How far below its pivot the turned sprite reaches. */
  get under() {
    const s = this.sprite, hw = s.w / 2, hh = s.h / 2;
    return Math.abs(Math.cos(this.a)) * hh + Math.abs(Math.sin(this.a)) * hw;
  }
  get alpha() {
    return this.life === Infinity ? 1 : clamp(this.life / this.fade);
  }
}

export class Bodies {
  constructor() {
    this.list = [];
    this.onThud = null; // (body, speed) a body hit the floor
    this.onFallen = null; // (body) a pivoting body reached the ground
  }
  add(o) {
    const b = o instanceof Body ? o : new Body(o);
    this.list.push(b);
    // never more than the cap: the oldest loose piece goes first, corpses are the pile's own business
    if (this.list.length > LIMITS.bodies) {
      const i = this.list.findIndex((q) => q.kind !== "corpse");
      const [out] = this.list.splice(i >= 0 ? i : 0, 1);
      out.gone = true;
    }
    return b;
  }
  /** floorOf(body) -> the y its underside may rest on (the pile grows under corpses). */
  update(dt, floorOf) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      b.age += dt;
      if (b.life !== Infinity && (b.life -= dt) <= 0) { b.gone = true; this.list.splice(i, 1); continue; }
      if (b.mode === "pivot") {
        // a rod hinged at its foot: theta'' = (3g / 2L) sin(theta)
        b.va += ((1.5 * GRAVITY) / Math.max(12, b.len)) * Math.sin(b.a) * dt;
        b.va -= b.va * 0.25 * dt;
        b.a += b.va * dt;
        if (Math.abs(b.a) >= Math.PI / 2) {
          b.a = Math.sign(b.a) * Math.PI / 2;
          const hit = Math.abs(b.va);
          b.va = 0;
          b.mode = "rest";
          this.onFallen?.(b, hit);
        }
        continue;
      }
      if (b.mode === "rest") continue;
      const floor = floorOf ? floorOf(b) : b.floor;
      if (b.mode === "settle") {
        // rock down onto its side and stop
        const target = Math.round((b.a - b.lie) / Math.PI) * Math.PI + b.lie;
        b.a += (target - b.a) * Math.min(1, dt * 9);
        b.vx -= b.vx * Math.min(1, dt * 7);
        b.x += b.vx * dt;
        b.y = floor - b.under;
        if (Math.abs(target - b.a) < 0.02 && Math.abs(b.vx) < 3) { b.a = target; b.vx = 0; b.mode = "rest"; }
        continue;
      }
      b.vy += GRAVITY * dt;
      b.vx -= b.vx * 0.5 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.a += b.va * dt;
      if (b.y + b.under >= floor && b.vy > 0) {
        b.y = floor - b.under;
        const sp = b.vy;
        this.onThud?.(b, sp);
        if (sp > 150 && b.bounced < 2) {
          b.vy = -sp * 0.26; b.vx *= 0.55; b.va *= 0.45; b.bounced++;
        } else { b.vy = 0; b.mode = "settle"; }
      }
    }
  }
  /** Kick bodies near a blast; resting ones get up and fly again. */
  impulse(x, y, r, power, pull = false) {
    for (const b of this.list) {
      if (b.mode === "pivot") continue;
      const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy);
      if (d > r + 14) continue;
      const k = (1 - Math.min(1, d / (r + 14))) * power * 3.2 * (pull ? -0.6 : 1), n = d || 1;
      if (Math.abs(k) < 22) continue;
      b.vx += (dx / n) * k;
      b.vy = Math.min(b.vy, 0) - Math.abs(k) * 0.9 - 40;
      b.va += (dx >= 0 ? 1 : -1) * Math.abs(k) * 0.035;
      b.mode = "free";
      b.bounced = 0;
      b.y -= 1;
    }
  }
}

export { P, PF, B, GRAVITY, hex };
