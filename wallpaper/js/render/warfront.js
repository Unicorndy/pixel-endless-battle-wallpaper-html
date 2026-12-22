// The war behind the duel: two distant armies meeting along the far edge of the field. Scenery, drawn by the renderer
// and owned by it, exactly as polish.js is: nothing here touches the World, uses its random numbers, emits its events
// or counts in its statistics, so a battle plays out the same with it on or off. It only reads the view and the wind.
//
//   * the press: both hosts massed to the horizon, a forest of pikes and pennons that surges with the front;
//   * in front of it two depths of rank that are really followed: soldiers march to a front that drifts with the
//     fortunes of the day, fight along it, fall, and are replaced from the edges of the screen;
//   * standards that stream with the wind, and dip when a shot lands beside them;
//   * siege engines behind each host (trebuchets against catapults) that winch, loose and are sometimes wrecked;
//   * the great things: a siege tower rolled up by the heroes, a war beast driven on by the horde, each holding the
//     line for a while before it is brought down;
//   * their shot, arcing over the field with a tail of embers, and volleys of arrows;
//   * fires where shot lands, smoke from the fires, sparks, dust, the fallen, and torches after dark;
//   * high over it all a griffin rider and a drake, wheeling round each other.
//
// Everything is in the far distance: perspective puts the horizon through the middle of every figure, nothing is drawn
// nearer than WARFRONT_NEAR, and all of it is drawn before the scenery and the duelists, in colour only (never in the
// frame's additive light, which would fall on whatever stands in front). Every list is capped (WARFRONT_LIMITS) and
// the war is advanced only by the time the renderer is given, so it holds still when the wallpaper is paused.

import { Rng, hex, mix, clamp, rand } from "../../../src/core/index.js";
import { tintColor } from "./sprite.js";

const H = (c) => hex(c) >>> 0;
/** Hard caps: the most of each thing the war ever keeps, however long it runs and however wide the screen. */
export const WARFRONT_LIMITS = { soldiers: 96, banners: 12, engines: 6, titans: 2, flyers: 4, shots: 6, arrows: 48, fires: 8, puffs: 120, sparks: 64, fallen: 24, blasts: 6 };
/** The nearest world row (y, feet line = 0, horizon = -13) the war may paint on. Everything nearer belongs to the duel. */
export const WARFRONT_NEAR = -7;

const MAX_DT = 0.25, SLICE = 1 / 30; // a frame may ask for at most a quarter of a second, taken in steps of a thirtieth
const G = 34, G_ARROW = 30; // how hard shot and arrows fall, art pixels / s^2
// The two depths of rank that are followed. y: the row their feet stand on; tall: a figure's height (the horizon,
// y = -13, passes through its middle); haze: how far it is washed into the horizon's colour.
const ROWS = [
  { y: -11, tall: 5, haze: 0.34, pace: 5, pitch: 3, gap: 7, company: 6, engaged: 4, pole: 12, flag: [5, 3] },
  { y: -9, tall: 8, haze: 0.2, pace: 6.5, pitch: 4, gap: 9, company: 5, engaged: 3, pole: 17, flag: [7, 5] },
];
const ENGINE_ROW = -11, TITAN_ROW = -10, PRESS_ROW = -12, HOME = [0.6, 0.86, 0.73], BANNER_AT = [0.2, 0.52, 0.84];
const TOWER_TOP = 21, BEAST_TOP = 14; // how far above its row a tower's parapet and a beast's howdah stand
const SIDES = ["hero", "horde"];
const hostOf = (side) => (side === "hero" ? -1 : 1); // which way a side's own host lies from the front
/** How far from the front the k-th soldier of a row stands: companies of a few, with a gap between companies. */
const offsetOf = (R, k) => 3 + k * R.pitch + Math.floor(k / R.company) * R.gap;
/** How many soldiers a side fields in a row, for a view `half` wide either way. */
const strength = (half, row) => (row === 0 ? clamp(Math.round(half / 8.5), 10, 28) : clamp(Math.round(half / 11), 8, 20));
const enginesFor = (half) => (half < 140 ? 1 : half < 260 ? 2 : 3);
const pairsFor = (half) => (half < 260 ? 1 : 2);
const fract = (v) => v - Math.floor(v);
const smooth = (u) => u * u * (3 - 2 * u);

// ---- colours, before the hour and the haze are laid over them
const HERO = { tab: "#3f6fd0", tabD: "#2a4a94", skin: "#e2b48c", helm: "#c8d2e0", leg: "#333a58", wpn: "#eef2fa", shield: "#d9b24a", plume: "#f0d060", flag: "#3f7fe8", stripe: "#f4d868", wing: "#f2ecd8", wingD: "#b8b09c", hide: "#b88a52", belly: "#e8d2a0" };
const HORDE = { tab: "#a8322c", tabD: "#6a1f26", skin: "#6f9a44", helm: "#2a1e24", leg: "#2c2026", wpn: "#b8b0a8", shield: "#3c2c32", plume: "#e8dcc0", flag: "#c0282c", stripe: "#1c1418", wing: "#8a2028", wingD: "#541820", hide: "#3c3036", belly: "#e8822a" };
const GEAR = { wood: "#7a5636", woodD: "#4a3224", iron: "#4c4c5c", bone: "#dcd4bc", stone: "#8c8680", char: "#241a1c", shaft: "#2c2832", smoke: "#3a3540", dust: "#b8a48a", hideL: "#5c4c50", dark: "#18141c" };
const FIRE = ["#fff2b0", "#ffc23d", "#f2701d", "#b8301a"].map(H), FEL = ["#f0ffb0", "#a8e84a", "#4fae3a", "#2a6a3a"].map(H);
const WHITE_HOT = H("#fff8d8"), SPARK = [H("#ffe08a"), H("#f2701d")];

// ---- drawing, in whole world pixels, never nearer than WARFRONT_NEAR
// Raw painter writes bypass placement transforms, so lift the entire battlefield explicitly.
const LIFT = 57; // raise the battlefield to the distant ridge, above ordinary duelist heads
const put = (p, x, y, c) => { if (y <= WARFRONT_NEAR) p.put(x, y - LIFT, c, 1); };
const dot = (p, x, y, c, a) => { if (y <= WARFRONT_NEAR) p.put(x, y - LIFT, c, a); };
const tone = (p, x, y, c, a) => { if (y <= WARFRONT_NEAR) p.blendPx(x, y - LIFT, c, a); };
function line(p, x0, y0, x1, y1, c) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = x1 - x0, dy = y1 - y0, n = Math.max(Math.abs(dx), Math.abs(dy));
  if (!n) return put(p, x0, y0, c);
  for (let i = 0; i <= n; i++) put(p, Math.round(x0 + (dx * i) / n), Math.round(y0 + (dy * i) / n), c);
}
function box(p, x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(p, x + i, y + j, c); }
/** A soft round of colour, thickest in the middle: smoke, dust, the glow of a fire. */
function haze(p, cx, cy, r, c, a) {
  const R = Math.ceil(r), r2 = r * r;
  for (let dy = -R; dy <= R; dy++)
    for (let dx = -R; dx <= R; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 <= r2) tone(p, cx + dx, cy + dy, c, a * (1 - (d2 / (r2 + 0.5)) * 0.75));
    }
}
/** A hard round of dithered pixels: the white of a burst. */
function burst(p, cx, cy, r, c, a) {
  const R = Math.ceil(r), r2 = r * r;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= r2) dot(p, cx + dx, cy + dy, c, a);
}
/** A flag flying from (x, y): w by h, streaming to the side the wind takes it, hanging down the staff in still air. */
function flag(p, x, y, w, h, stream, t, ph, C) {
  const amt = Math.abs(stream), sgn = stream < 0 ? -1 : 1, mid = h >> 1;
  if (amt < 0.12) {
    for (let j = 0; j <= h + 1; j++) { put(p, x + sgn, y + j, j === mid + 1 ? C.stripe : C.flag); if (j < h) put(p, x + 2 * sgn, y + j, C.flag); }
    return;
  }
  for (let i = 1; i <= w; i++) {
    const yo = Math.round(Math.sin(t * (5 + 3 * amt) - i * 1.1 + ph) * 0.7 * amt + i * (1 - amt) * 0.8);
    for (let j = 0; j < h; j++) if (!(i === w && j === mid)) put(p, x + sgn * i, y + j + yo, j === mid ? C.stripe : C.flag);
  }
}

export class Warfront {
  constructor(seed = 0x51ed270b) {
    this.rng = new Rng(seed >>> 0 || 1);
    this.clock = 0; this.mustered = false;
    this.front = 0; this.tide = 0; this.half = 160; this.wind = 0; this.stream = 0;
    this.soldiers = []; this.banners = []; this.engines = []; this.titans = []; this.flyers = []; this.shots = []; this.arrows = [];
    this.fires = []; this.puffs = []; this.sparks = []; this.fallen = []; this.blasts = [];
    this.clash = [1, 1.6]; this.call = [0, 0, 0, 0]; this.volley = [2.5, 4.5]; this.forge = [0, 0]; this.march = [0, 0];
    this.phase = [this.rng.range(0, 6.28), this.rng.range(0, 6.28)];
    this.salt = this.rng.int(1, 1e6);
    this.ids = 0;
    /** Its own counts, for the curious and the tests. None of this is in the World's statistics. */
    this.tally = { fallenHero: 0, fallenHorde: 0, reinforced: 0, volleys: 0, arrows: 0, shots: 0, impacts: 0, fires: 0, wrecks: 0, towers: 0, beasts: 0, toppled: 0, dropped: 0 };
  }

  /** How much of everything there is right now. */
  census() {
    const c = { hero: 0, horde: 0, total: 0 };
    for (const s of this.soldiers) c[s.side]++;
    for (const k of Object.keys(WARFRONT_LIMITS)) { c[k] = this[k].length; c.total += c[k]; }
    return c;
  }

  // ---------------------------------------------------------------- time
  /**
   * Advance by dt seconds of picture time (0 while paused). W: the World, read only: its view and its wind. Anything
   * that is not a positive, finite time is ignored; a long gap is cut to MAX_DT rather than chased.
   */
  update(dt, W) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    dt = Math.min(dt, MAX_DT);
    this.half = W.view.half;
    this.wind = Number.isFinite(W.env.wind) ? W.env.wind : 0;
    if (!this.mustered) this.muster();
    const n = Math.max(1, Math.ceil(dt / SLICE - 1e-9)), h = dt / n;
    for (let i = 0; i < n; i++) this.step(h);
  }

  /** Both hosts drawn up on the field, in their places: a wallpaper should not open on an empty plain. */
  muster() {
    this.mustered = true;
    const half = this.half, R = this.rng;
    for (const side of SIDES)
      for (let row = 0; row < ROWS.length; row++) {
        const n = strength(half, row);
        for (let k = 0; k < n; k++) { const s = this.recruit(side, row, k); s.x = this.front + hostOf(side) * (offsetOf(ROWS[row], k) + (row ? 0 : 1.5)) + s.jx; }
        for (let j = 0; j < BANNER_AT.length; j++) if (this.banners.length < WARFRONT_LIMITS.banners) {
          const b = { side, row, j, x: 0, dip: 0, ph: R.range(0, 6.28) };
          b.x = this.bannerHome(b);
          this.banners.push(b);
        }
      }
    for (const side of SIDES) for (let i = 0; i < enginesFor(half); i++) this.build(side, i, true);
    // the horde's beast is already on its way; the heroes' tower follows
    this.raise("horde", hostOf("horde") * half * 0.62);
    this.march = [R.range(5, 10), 0];
  }
  recruit(side, row, slot) {
    const R = this.rng;
    const s = { id: ++this.ids, side, row, slot, x: hostOf(side) * (this.half + R.range(6, 18)), jx: R.range(-1.1, 1.1), kind: R.chance(0.3) ? 1 : R.chance(0.22) ? 2 : 0, look: R.int(0, 3), ph: R.next(), torch: R.chance(0.22), walk: 0, dead: false, t: 0, flung: 0 };
    this.soldiers.push(s);
    return s;
  }
  build(side, i, inPlace) {
    const R = this.rng, d = hostOf(side);
    const e = { side, i, x: inPlace ? d * this.half * HOME[i] : d * (this.half + 18), state: "load", t: 0, reload: R.range(5.5, 10), loosed: false };
    if (inPlace) e.t = R.range(0, e.reload * 0.9);
    this.engines.push(e);
    return e;
  }
  /** A siege tower for the heroes, a war beast for the horde: one a side at most. */
  raise(side, x = hostOf(side) * (this.half + 22)) {
    if (this.titans.length >= WARFRONT_LIMITS.titans || this.titans.some((t) => t.side === side)) return null;
    const R = this.rng, kind = side === "hero" ? "tower" : "beast";
    const t = { side, kind, x, state: "advance", t: 0, hold: R.range(16, 28), act: R.range(1.5, 3), ph: R.next() };
    this.titans.push(t);
    this.tally[kind === "tower" ? "towers" : "beasts"]++;
    return t;
  }
  bannerHome(b) {
    const R = ROWS[b.row], slot = Math.round(BANNER_AT[b.j] * (strength(this.half, b.row) - 1));
    return this.front + hostOf(b.side) * (offsetOf(R, slot) + 1);
  }
  /**
   * Where a flier is and which way it faces: { x, y, f }. A pair circles a slowly wandering point on opposite sides
   * of one figure of eight, so the two keep crossing. Their flight is the clock's and nothing else's.
   */
  flyerAt(fl, view) {
    const sky = view.feet + view.horizon, t = this.clock, A = Math.min(view.half * 0.42, 78), B = sky * 0.085;
    const cx = view.half * (fl.pair ? -0.42 : 0.3) * Math.sin(t * 0.021 + fl.c), cy = view.horizon - sky * (0.4 + 0.07 * Math.sin(t * 0.033 + fl.c) + fl.pair * 0.16);
    const a = t * 0.4 + fl.c * 3 + (fl.side === "horde" ? Math.PI : 0);
    return { x: cx + A * Math.cos(a), y: cy + B * Math.sin(2 * a), f: Math.sin(a) <= 0 ? 1 : -1 };
  }

  step(h) {
    const R = this.rng, half = this.half;
    this.clock += h;
    // ---- the front: it wanders with the fortunes of the day, and gives way before whoever is winning
    this.tide = clamp(this.tide * (1 - 0.04 * h), -1, 1);
    const aim = clamp(half * 0.2 * Math.sin(this.clock * 0.05 + this.phase[0]) + this.tide * half * 0.12, -half * 0.3, half * 0.3);
    this.front += clamp(aim - this.front, -2.2 * h, 2.2 * h);
    this.stream += (clamp(this.wind / 45, -1, 1) - this.stream) * Math.min(1, 2 * h);

    // ---- soldiers: march to their places; the fallen lie down
    const alive = [0, 0, 0, 0];
    for (let i = this.soldiers.length - 1; i >= 0; i--) {
      const s = this.soldiers[i], Rw = ROWS[s.row], d = hostOf(s.side);
      if (s.dead) {
        if ((s.t += h) >= 0.55) {
          this.soldiers.splice(i, 1);
          if (this.fallen.length >= WARFRONT_LIMITS.fallen) this.fallen.shift();
          const life = R.range(11, 19);
          this.fallen.push({ x: s.x + s.flung * 6, row: s.row, side: s.side, life, max: life });
        }
        continue;
      }
      const dx = this.front + d * (offsetOf(Rw, s.slot) + (s.row ? 0 : 1.5)) + s.jx - s.x, v = Rw.pace * (Math.abs(dx) > 14 ? 1.9 : 1) * h;
      s.x += clamp(dx, -v, v);
      s.walk = Math.abs(dx) > 0.35 ? 1 : 0;
      // a narrower screen needs fewer: those whose place is now beyond its edge march off
      if (s.slot >= strength(half, s.row) && Math.abs(s.x) > half + 4) { this.soldiers.splice(i, 1); continue; }
      alive[(s.side === "hero" ? 0 : 2) + s.row]++;
    }
    // ---- the melee: now and then one of those at the front goes down
    for (let row = 0; row < ROWS.length; row++) {
      if ((this.clash[row] -= h) > 0) continue;
      this.clash[row] = R.range(1.1, 2.9) * (row ? 1 : 0.8);
      const fortune = Math.sin(this.clock * 0.031 + this.phase[1]), side = R.chance(0.5 + 0.2 * fortune) ? "horde" : "hero";
      const front = this.soldiers.filter((s) => !s.dead && s.side === side && s.row === row && s.slot < ROWS[row].engaged && !s.walk);
      if (front.length) this.fell(R.pick(front));
    }
    // ---- reinforcements from the edges of the screen
    for (let k = 0; k < 4; k++) {
      const side = SIDES[k >> 1], row = k & 1;
      if (this.call[k] > 0) this.call[k] -= h;
      if (alive[k] >= strength(half, row) || this.call[k] > 0 || this.soldiers.length >= WARFRONT_LIMITS.soldiers) continue;
      this.recruit(side, row, alive[k]);
      this.call[k] = R.range(0.5, 1.4);
      this.tally.reinforced++;
    }
    // ---- standards
    for (const b of this.banners) {
      b.x += clamp(this.bannerHome(b) - b.x, -9 * h, 9 * h);
      b.stream = this.stream;
      if (b.dip > 0) b.dip = Math.max(0, b.dip - h / 2.5);
    }
    // ---- siege engines: winch, loose, burn, and be replaced
    const want = enginesFor(half), have = [0, 0];
    for (let i = this.engines.length - 1; i >= 0; i--) {
      const e = this.engines[i], d = hostOf(e.side), k = e.side === "hero" ? 0 : 1, retiring = e.i >= want, home = retiring ? d * (half + 60) : d * half * HOME[e.i];
      e.x += clamp(home - e.x, -6 * h, 6 * h);
      if (retiring && Math.abs(e.x) >= half + 26) { this.engines.splice(i, 1); continue; }
      have[k]++;
      e.t += h;
      if (e.state === "wreck") { if (e.t >= e.reload) { this.engines.splice(i, 1); have[k]--; this.forge[k] = R.range(5, 9); } }
      else if (e.state === "fire") {
        if (!e.loosed && e.t >= 0.13) { e.loosed = true; this.loose(e); }
        if (e.t >= 0.3) { e.state = "load"; e.t = 0; e.reload = R.range(5.5, 10); e.loosed = false; }
      } else if (e.t >= e.reload && Math.abs(home - e.x) < 2 && !retiring) { e.state = "fire"; e.t = 0; }
    }
    for (let k = 0; k < 2; k++) {
      if (this.forge[k] > 0) this.forge[k] -= h;
      if (have[k] >= want || this.forge[k] > 0 || this.engines.length >= WARFRONT_LIMITS.engines) continue;
      let i = 0;
      while (this.engines.some((e) => e.side === SIDES[k] && e.i === i)) i++;
      this.build(SIDES[k], i, false);
      this.forge[k] = R.range(5, 9);
    }
    // ---- the great things: roll or plod up behind the front, hold there, and in the end come down
    for (let i = this.titans.length - 1; i >= 0; i--) {
      const q = this.titans[i], d = hostOf(q.side), post = this.front + d * 30;
      q.t += h;
      if (q.state === "fall") {
        if (q.t >= 4) { this.titans.splice(i, 1); this.march[q.side === "hero" ? 0 : 1] = R.range(16, 30); }
        continue;
      }
      const dx = post - q.x, v = (q.kind === "tower" ? 2.4 : 3.2) * h;
      q.x += clamp(dx, -v, v);
      if (q.state === "advance") { if (Math.abs(dx) < 1.5) { q.state = "hold"; q.t = 0; } continue; }
      if (q.t >= q.hold) { this.topple(q); continue; }
      if ((q.act -= h) > 0) continue;
      q.act = R.range(2.2, 3.8);
      if (q.kind === "tower") {
        // the archers on its top
        const n = Math.min(3, WARFRONT_LIMITS.arrows - this.arrows.length);
        for (let k = 0; k < n; k++) this.shoot(q.side, q.x - d * 2, TITAN_ROW - TOWER_TOP - 2, this.front - d * R.range(4, 40), R.range(1.2, 1.7), R.range(0, 0.3));
        this.tally.arrows += Math.max(0, n);
      } else {
        // it tosses its head: someone in front of it goes flying
        const near = this.soldiers.find((s) => !s.dead && s.side !== q.side && s.slot < 3 && Math.abs(s.x - q.x) < 44);
        if (near) this.fell(near, -d);
        for (let k = 0; k < 2 && this.puffs.length < WARFRONT_LIMITS.puffs; k++) this.puffs.push({ x: q.x - d * R.range(4, 10), y: TITAN_ROW - 1, vx: R.range(-5, 5), vy: -R.range(3, 6), life: 0, max: R.range(0.8, 1.3), kind: 1 });
      }
    }
    for (let k = 0; k < 2; k++) {
      if (this.titans.some((t) => t.side === SIDES[k])) continue;
      if ((this.march[k] -= h) <= 0) this.raise(SIDES[k]);
    }
    // ---- fliers: a pair, or two over a wide field
    const pairs = pairsFor(half);
    while (this.flyers.length < pairs * 2 && this.flyers.length < WARFRONT_LIMITS.flyers) {
      const pair = this.flyers.length >> 1, c = pair * 2.4 + this.phase[0];
      this.flyers.push({ side: "hero", pair, c }, { side: "horde", pair, c });
    }
    if (this.flyers.length > pairs * 2) this.flyers.length = pairs * 2;
    // ---- volleys from the archers behind each line
    for (let k = 0; k < 2; k++) {
      if ((this.volley[k] -= h) > 0) continue;
      this.volley[k] = R.range(3.2, 7.5);
      const side = SIDES[k], d = hostOf(side), n = Math.min(R.int(7, 12), WARFRONT_LIMITS.arrows - this.arrows.length);
      if (n < 4) continue;
      for (let i = 0; i < n; i++) this.shoot(side, this.front + d * R.range(30, 62), -15 - R.range(0, 2), this.front - d * R.range(3, 46), R.range(1.5, 2.3), R.range(0, 0.4));
      this.tally.volleys++; this.tally.arrows += n;
    }
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      if ((a.t += h) < a.T) continue;
      this.arrows.splice(i, 1);
      if (!R.chance(0.14)) continue;
      const x = a.x0 + a.vx * a.T, hit = this.soldiers.find((s) => !s.dead && s.side !== a.side && Math.abs(s.x - x) < 3);
      if (hit) this.fell(hit);
    }
    // ---- shot in the air, and where it comes down
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      if ((s.t += h) < s.T) continue;
      this.shots.splice(i, 1);
      this.impact(s);
    }
    // ---- fire and what it leaves in the air
    const drift = clamp(this.wind * 0.16, -22, 22);
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      if ((f.life -= h) <= 0) { this.fires.splice(i, 1); continue; }
      if ((f.smoke -= h) > 0) continue;
      f.smoke = R.range(0.15, 0.24);
      if (this.puffs.length >= WARFRONT_LIMITS.puffs) { this.tally.dropped++; continue; }
      this.puffs.push({ x: f.x + R.range(-1.5, 1.5), y: f.y - 3, vx: drift * 0.4 + R.range(-2, 2), vy: -R.range(9, 14), life: 0, max: R.range(3, 4.6), kind: 0 });
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const q = this.puffs[i];
      if ((q.life += h) >= q.max) { this.puffs.splice(i, 1); continue; }
      if (q.kind) q.vy += 6 * h; else { q.vx += (drift - q.vx) * Math.min(1, 1.2 * h); q.vy *= 1 - 0.3 * h; }
      q.x += q.vx * h; q.y += q.vy * h;
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const q = this.sparks[i];
      if ((q.life += h) >= q.max) { this.sparks.splice(i, 1); continue; }
      q.vy += 70 * h; q.x += q.vx * h; q.y += q.vy * h;
    }
    for (let i = this.blasts.length - 1; i >= 0; i--) if ((this.blasts[i].t += h) >= this.blasts[i].dur) this.blasts.splice(i, 1);
    for (let i = this.fallen.length - 1; i >= 0; i--) if ((this.fallen[i].life -= h) <= 0) this.fallen.splice(i, 1);
  }

  /** One arrow, from (x0, y0) to the ground at tx, T seconds in the air after `wait`. The caller has checked the cap. */
  shoot(side, x0, y0, tx, T, wait) {
    const ty = ROWS[this.rng.int(0, 1)].y - 1;
    this.arrows.push({ side, x0, y0, vx: (tx - x0) / T, vy: (ty - y0) / T - 0.5 * G_ARROW * T, t: -wait, T, fire: this.rng.chance(0.3) });
  }

  /** A soldier goes down; those behind close up, and the line that lost him gives a little ground. */
  fell(s, flung = 0) {
    if (s.dead) return false;
    s.dead = true; s.t = 0; s.flung = flung;
    for (const q of this.soldiers) if (!q.dead && q.side === s.side && q.row === s.row && q.slot > s.slot) q.slot--;
    if (s.side === "hero") { this.tally.fallenHero++; this.tide -= 0.1; } else { this.tally.fallenHorde++; this.tide += 0.1; }
    return true;
  }

  /** A tower catches fire, a beast is brought to its knees. */
  topple(q) {
    if (q.state === "fall") return;
    q.state = "fall"; q.t = 0;
    this.tally.toppled++;
    if (this.fires.length < WARFRONT_LIMITS.fires) {
      const life = this.rng.range(5, 8);
      this.fires.push({ x: q.x, y: TITAN_ROW - (q.kind === "tower" ? 6 : 0), life, max: life, size: 1.3, smoke: 0, ph: this.rng.range(0, 6.28) });
      this.tally.fires++;
    }
  }

  /** An engine lets fly: at the enemy's host, or now and then at one of their engines or at their tower or beast. */
  loose(e) {
    if (this.shots.length >= WARFRONT_LIMITS.shots) { this.tally.dropped++; return; }
    const R = this.rng, f = -hostOf(e.side), hero = e.side === "hero", x0 = e.x + f * (hero ? 4 : 2), y0 = ENGINE_ROW - (hero ? 24 : 13);
    const marks = this.engines.filter((q) => q.side !== e.side && q.state !== "wreck" && Math.abs(q.x) < this.half + 4);
    const great = this.titans.find((q) => q.side !== e.side && q.state !== "fall" && Math.abs(q.x) < this.half);
    const pick = R.next();
    const tx = great && pick < 0.3 ? great.x + R.range(-9, 9) : marks.length && pick < 0.55 ? R.pick(marks).x + R.range(-6, 6) : this.front + f * R.range(6, 64);
    const ty = ROWS[R.int(0, 1)].y, T = clamp(Math.abs(tx - x0) / 52, 2, 3.4) + R.range(-0.15, 0.25);
    this.shots.push({ side: e.side, x0, y0, vx: (tx - x0) / T, vy: (ty - y0) / T - 0.5 * G * T, t: 0, T, tx, ty });
    this.tally.shots++;
  }

  /** Shot lands: a burst, sparks and dust; soldiers thrown down, a standard dipped, an engine wrecked, the grass alight. */
  impact(s) {
    const R = this.rng, x = s.tx, y = s.ty, foe = s.side === "hero" ? "horde" : "hero";
    this.tally.impacts++;
    if (this.blasts.length >= WARFRONT_LIMITS.blasts) this.blasts.shift();
    this.blasts.push({ x, y, t: 0, dur: 0.45, r: 6, side: s.side });
    for (let i = 0; i < 10 && this.sparks.length < WARFRONT_LIMITS.sparks; i++) this.sparks.push({ x, y: y - 1, vx: R.range(-24, 24), vy: -R.range(16, 44), life: 0, max: R.range(0.45, 0.95) });
    for (let i = 0; i < 4 && this.puffs.length < WARFRONT_LIMITS.puffs; i++) this.puffs.push({ x: x + R.range(-3, 3), y: y - 1, vx: R.range(-6, 6), vy: -R.range(3, 7), life: 0, max: R.range(0.8, 1.4), kind: 1 });
    let thrown = 0;
    for (const q of this.soldiers) if (thrown < 3 && !q.dead && q.side === foe && Math.abs(q.x - x) < 6.5 && this.fell(q, q.x < x ? -1 : 1)) thrown++;
    for (const b of this.banners) if (b.side === foe && Math.abs(b.x - x) < 9) b.dip = 1;
    let wrecked = false;
    for (const e of this.engines) if (e.side === foe && e.state !== "wreck" && Math.abs(e.x - x) < 5) { e.state = "wreck"; e.t = 0; e.reload = R.range(9, 14); wrecked = true; this.tally.wrecks++; }
    for (const q of this.titans) if (q.side === foe && q.state === "hold" && Math.abs(q.x - x) < 8) this.topple(q);
    if ((wrecked || R.chance(0.55)) && this.fires.length < WARFRONT_LIMITS.fires) {
      const life = wrecked ? R.range(8, 12) : R.range(5, 10);
      this.fires.push({ x, y: wrecked ? ENGINE_ROW : y, life, max: life, size: wrecked ? 1.3 : R.range(0.7, 1.2), smoke: 0, ph: R.range(0, 6.28) });
      this.tally.fires++;
    }
  }

  // ---------------------------------------------------------------- the picture
  /**
   * Paint the war. p: a painter placed at the world origin; W: the World (its view is read). o: { tint: the hour's
   * light [r, g, b], haze: the horizon's colour, night: 0 day..1 night, fade: 0..1 (it goes with the field when a gate
   * opens), flashes: false leaves out the white of a burst and holds the flames steady }. Draws colour only.
   */
  draw(p, W, o = {}) {
    const fade = clamp(o.fade ?? 1);
    if (!this.mustered || fade <= 0) return;
    const keep = p.fade;
    p.fade = keep * fade;
    const tint = o.tint ?? [1, 1, 1], far = (o.haze ?? 0xffa0a0a0) >>> 0, night = clamp(o.night ?? 0), flashes = o.flashes !== false, t = this.clock, L = W.view, half = L.half;
    const sh = (c, k) => mix(tintColor(H(c), tint), far, k) >>> 0, lit = (c) => mix(c, far, 0.1) >>> 0;
    const coat = (S, k) => Object.fromEntries(Object.entries(S).map(([n, c]) => [n, sh(c, n === "flag" || n === "stripe" ? k * 0.6 : k)]));
    const pal = ROWS.map((R) => ({ hero: coat(HERO, R.haze), horde: coat(HORDE, R.haze), gear: coat(GEAR, R.haze) }));
    const back = { hero: coat(HERO, 0.56), horde: coat(HORDE, 0.56), gear: coat(GEAR, 0.56) }, aloft = { hero: coat(HERO, 0.3), horde: coat(HORDE, 0.3), gear: coat(GEAR, 0.3) };
    const fire = FIRE.map(lit), fel = FEL.map(lit), ember = lit(SPARK[0]), torchOn = night > 0.35;

    this.drawPress(p, half, back, t, torchOn ? fire : null);
    for (const b of this.fallen) lying(p, Math.round(b.x), ROWS[b.row].y, hostOf(b.side), b.row === 1, pal[b.row][b.side], Math.min(1, b.life / 3));
    for (const e of this.engines) drawEngine(p, e, pal[0], t, fire, fel);
    for (const q of this.titans) (q.kind === "tower" ? drawTower : drawBeast)(p, q, pal[0], t, this.stream);
    for (let row = 0; row < ROWS.length; row++) {
      const R = ROWS[row];
      for (const s of this.soldiers) if (s.row === row) drawSoldier(p, s, R, pal[row][s.side], pal[row].gear, t, torchOn ? fire : null, night);
      for (const b of this.banners) if (b.row === row) {
        const x = Math.round(b.x), d = hostOf(b.side), tx = x + Math.round(b.dip * 5 * d), ty = R.y - Math.round(R.pole * (1 - 0.4 * b.dip));
        line(p, x, R.y - 1, tx, ty, pal[row].gear.woodD);
        put(p, tx, ty - 1, pal[row][b.side].plume);
        flag(p, tx, ty, R.flag[0], R.flag[1], b.stream, t, b.ph, pal[row][b.side]);
      }
    }
    // fires: a warm bloom in the air, then the flames
    for (const f of this.fires) {
      const k = clamp(Math.min((f.max - f.life) / 0.35, f.life / 1.6)) * f.size, x = Math.round(f.x), flick = (c) => (flashes ? 0.72 + 0.28 * Math.sin(t * 14 + c * 2.3 + f.ph * 3) : 0.86);
      haze(p, x, f.y - 2, 5 + 5 * k, fire[2], (0.14 + 0.24 * night) * k * (flashes ? 0.8 + 0.2 * Math.sin(t * 11 + f.ph) : 0.9));
      const wide = k > 0.8 ? 2 : 1;
      for (let c = -wide; c <= wide; c++) {
        const hgt = Math.round((2 + 5 * k) * (1 - Math.abs(c) / (wide + 1)) * flick(c));
        for (let j = 0; j < hgt; j++) put(p, x + c, f.y - j, j < hgt * 0.34 ? fire[0] : j < hgt * 0.7 ? fire[1] : fire[2]);
      }
    }
    // smoke and dust
    const smoke = pal[0].gear.smoke, dust = pal[1].gear.dust;
    for (const q of this.puffs) {
      const u = q.life / q.max;
      if (q.kind) haze(p, Math.round(q.x), Math.round(q.y), 1 + 1.6 * u, dust, 0.5 * (1 - u));
      else haze(p, Math.round(q.x), Math.round(q.y), 1.2 + 3.4 * Math.pow(u, 0.7), mix(smoke, far, 0.15 + 0.5 * u) >>> 0, 0.6 * Math.pow(1 - u, 1.3) * Math.min(1, u / 0.08));
    }
    // arrows, then shot with its tail of embers
    const shaft = pal[1].gear.shaft, tip = pal[1].hero.wpn;
    for (const a of this.arrows) {
      if (a.t < 0) continue;
      const x = a.x0 + a.vx * a.t, y = a.y0 + a.vy * a.t + 0.5 * G_ARROW * a.t * a.t, vy = a.vy + G_ARROW * a.t, sp = Math.hypot(a.vx, vy) || 1, ux = a.vx / sp, uy = vy / sp;
      put(p, Math.round(x - ux * 2.4), Math.round(y - uy * 2.4), shaft);
      put(p, Math.round(x - ux * 1.2), Math.round(y - uy * 1.2), shaft);
      put(p, Math.round(x), Math.round(y), a.fire && torchOn ? ember : tip);
    }
    for (const s of this.shots) {
      const hot = s.side === "hero" ? fire : fel;
      for (let k = 14; k >= 1; k--) {
        const tk = s.t - k * 0.045;
        if (tk < 0) continue;
        const x = Math.round(s.x0 + s.vx * tk), y = Math.round(s.y0 + s.vy * tk + 0.5 * G * tk * tk);
        if (k > 4) tone(p, x, y - 1, smoke, 0.34 * (1 - k / 15));
        dot(p, x, y, k < 5 ? hot[1] : hot[2], 1 - k / 15);
        if (k < 6) dot(p, x, y + 1, hot[2], 0.8 - k / 8);
      }
      const x = Math.round(s.x0 + s.vx * s.t), y = Math.round(s.y0 + s.vy * s.t + 0.5 * G * s.t * s.t);
      haze(p, x, y, 3.5, hot[2], 0.42);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) put(p, x + dx, y + dy, dx && dy ? hot[2] : dx || dy ? hot[1] : hot[0]);
    }
    // bursts and sparks
    for (const b of this.blasts) {
      const u = b.t / b.dur, x = Math.round(b.x), hot = b.side === "hero" ? fire : fel;
      haze(p, x, b.y - 2, b.r * (0.7 + 0.8 * u) + 1, hot[2], 0.55 * (1 - u));
      if (flashes) burst(p, x, b.y - 2, b.r * 0.55 * (1 - u * 0.5), lit(WHITE_HOT), (1 - u) * (1 - u));
    }
    for (const q of this.sparks) { const u = q.life / q.max; dot(p, Math.round(q.x), Math.round(q.y), u < 0.5 ? ember : lit(SPARK[1]), 1 - u); }
    // fliers
    for (const fl of this.flyers) drawFlyer(p, fl, this.flyerAt(fl, L), aloft, t, fire, flashes);
    p.fade = keep;
  }

  /**
   * The press: both hosts massed back to the horizon, heroes left of the front and the horde right of it, a forest of
   * pikes with a pennon here and there. Nobody in it is followed: each figure is a function of its place in the ranks
   * and the clock, so there is nothing to keep and nothing to cap. It moves with the front.
   */
  drawPress(p, half, C, t, torch) {
    const edge = Math.ceil(half) + 6, g = C.gear;
    for (const side of SIDES) {
      const d = hostOf(side), K = C[side], salt = this.salt + (d > 0 ? 977 : 0);
      for (let i = 0, x = this.front + d * 5; Math.abs(x) <= edge && i < 512; i++, x += d * 2) {
        const n = (rand(i, salt) * 4096) | 0, xi = Math.round(x);
        // the farthest ranks, on the horizon itself: little more than a line of heads and spear points
        if (n & 1) put(p, xi + d, -13, K.tabD);
        if (n & 2) put(p, xi, -14, n & 4 ? K.helm : K.tabD);
        if ((n & 24) === 0) put(p, xi + d, -15, g.shaft);
        if ((n & 0xe0) === 0) continue; // a gap in the nearer ranks
        const b = PRESS_ROW - ((n >> 8) & 1), heave = i < 6 ? Math.floor(t * 5 + n) & 1 : 0;
        put(p, xi, b, K.leg); put(p, xi, b - 1 - heave, K.tab); put(p, xi, b - 2 - heave, n & 0x200 ? K.helm : K.skin);
        if ((n & 0xc00) === 0) { put(p, xi, b - 3, g.shaft); put(p, xi, b - 4, g.shaft); if (Math.floor(t * 1.3 + i * 0.37) & 3) put(p, xi, b - 5, K.wpn); }
        else if (torch && (n & 0xf00) === 0x500) put(p, xi, b - 3, torch[1]);
        if (i % 23 === 11) {
          // a company's pennon
          for (let j = 3; j <= 8; j++) put(p, xi + d, b - j, g.woodD);
          flag(p, xi + d, b - 8, 3, 2, this.stream, t, i, K);
        }
      }
    }
  }
}

// ---------------------------------------------------------------- figures
/** Someone lying where they fell, head toward their own lines. d: which way that is. */
function lying(p, x, b, d, near, C, a) {
  dot(p, x, b, C.leg, a); dot(p, x + d, b, C.tabD, a); dot(p, x + 2 * d, b, C.tab, a); dot(p, x + 3 * d, b, C.skin, a);
  if (near) { dot(p, x - d, b, C.leg, a); dot(p, x + d, b - 1, C.tab, a); dot(p, x + 2 * d, b - 1, C.tabD, a); }
}

function drawSoldier(p, s, R, C, gear, t, torch, night) {
  // Enlarge the hand-drawn pixel cells around the feet, not their world positions.
  // Scaling the cells rather than the painter transform also covers raw blended pixels.
  const target = p, anchorX = Math.round(s.x), anchorY = R.y - LIFT;
  const scaled = (method, x, y, c, a) => {
    const x0 = anchorX + Math.floor((x - anchorX) * 1.5), x1 = anchorX + Math.floor((x - anchorX + 1) * 1.5);
    const y0 = anchorY + Math.floor((y - anchorY) * 1.5), y1 = anchorY + Math.floor((y - anchorY + 1) * 1.5);
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) target[method](xx, yy, c, a);
  };
  p = { put: (x, y, c, a) => scaled('put', x, y, c, a), blendPx: (x, y, c, a) => scaled('blendPx', x, y, c, a) };
  const hero = s.side === "hero", f = hero ? 1 : -1, near = R.tall > 6, b = R.y;
  let x = Math.round(s.x);
  if (s.dead) {
    const u = s.t / 0.55;
    if (u < 0.3) { for (let j = 1; j < R.tall - 1; j++) { put(p, x - f, b - j, C.tab); put(p, x, b - j, C.plume); } return; }
    return lying(p, x + Math.round(s.flung * 6 * u), b - (s.flung ? Math.round(6 * Math.sin(Math.PI * u)) : 0), -f, near, C, 1);
  }
  const engaged = s.slot < R.engaged && !s.walk, u = engaged ? fract(t / (0.8 + s.ph * 0.35) + s.ph * 7) : 0, strike = engaged && u > 0.5 && u < 0.68;
  if (strike) x += f;
  const bk = x, fr = x + f, arm = fr + f, step = s.walk ? Math.floor(t * R.pace * 1.1 + s.ph * 8) & 1 : -1;
  const bone = !hero && s.look === 1, skin = bone ? gear.bone : C.skin;
  let top; // the row the head ends on
  if (near) {
    if (step !== 0) put(p, bk, b, C.leg);
    if (step !== 1) put(p, fr, b, C.leg);
    put(p, bk, b - 1, C.leg); put(p, fr, b - 1, C.leg);
    for (let j = 2; j <= 4; j++) { put(p, bk, b - j, C.tabD); put(p, fr, b - j, bone && j & 1 ? gear.bone : C.tab); }
    put(p, fr, b - 5, skin); put(p, bk, b - 5, hero ? C.helm : skin);
    put(p, fr, b - 6, hero ? C.helm : skin); put(p, bk, b - 6, C.helm);
    put(p, s.look & 1 ? fr : bk, b - 7, hero ? (s.look & 2 ? C.plume : C.helm) : C.plume);
    top = b - 7;
    if (s.kind === 1) {
      // a pike: upright in the ranks, levelled at the front
      if (engaged) { for (let i = 0; i < 5; i++) put(p, arm + f * i, b - 4, gear.wood); put(p, arm + f * (strike ? 6 : 5), b - 4, C.wpn); }
      else { for (let j = 2; j <= 11; j++) put(p, arm, b - j, gear.wood); put(p, arm, b - 12, C.wpn); }
    } else if (s.kind === 2) { put(p, arm, b - 3, gear.wood); put(p, arm + f, b - 4, gear.wood); put(p, arm, b - 5, gear.wood); }
    else {
      put(p, arm, b - 3, C.shield); put(p, arm, b - 4, C.shield);
      if (strike) { put(p, arm, b - 5, C.wpn); put(p, arm + f, b - 5, C.wpn); put(p, arm + 2 * f, b - 4, C.wpn); }
      else if (engaged && u <= 0.5) { put(p, arm, b - 6, C.wpn); put(p, arm, b - 7, C.wpn); put(p, arm, b - 8, C.wpn); }
      else { put(p, arm, b - 5, C.wpn); put(p, arm + (engaged ? f : 0), b - 6, C.wpn); }
    }
    // the meeting of blades
    if (strike && u < 0.58 && s.kind !== 2) put(p, arm + 3 * f, b - 5, C.plume);
  } else {
    if (step !== 0) put(p, bk, b, C.leg);
    if (step !== 1) put(p, fr, b, C.leg);
    put(p, bk, b - 1, C.tabD); put(p, fr, b - 1, C.tab); put(p, bk, b - 2, C.tabD); put(p, fr, b - 2, bone ? gear.bone : C.tab);
    put(p, fr, b - 3, skin); put(p, bk, b - 3, hero ? C.helm : skin);
    put(p, s.look & 1 ? fr : bk, b - 4, hero ? C.helm : C.plume);
    top = b - 4;
    if (s.kind === 1) {
      if (engaged) { for (let i = 0; i < 3; i++) put(p, arm + f * i, b - 2, gear.wood); put(p, arm + f * (strike ? 4 : 3), b - 2, C.wpn); }
      else { for (let j = 1; j <= 7; j++) put(p, arm, b - j, gear.wood); put(p, arm, b - 8, C.wpn); }
    } else if (s.kind === 2) { put(p, arm, b - 2, gear.wood); put(p, arm, b - 3, gear.wood); }
    else if (strike) { put(p, arm, b - 2, C.wpn); put(p, arm + f, b - 2, C.wpn); }
    else if (engaged && u <= 0.5) { put(p, arm, b - 3, C.wpn); put(p, arm, b - 4, C.wpn); put(p, arm, b - 5, C.wpn); }
    else { put(p, arm, b - 1, C.shield); put(p, arm, b - 3, C.wpn); }
  }
  if (torch && s.torch) {
    // a brand held up behind: the flame is its own light, not the hour's
    const tx = bk - f, ty = top - 1, lick = Math.floor(t * 9 + s.ph * 16) & 1;
    put(p, tx, ty + 1, gear.woodD); put(p, tx, ty, torch[1]);
    if (lick) put(p, tx, ty - 1, torch[2]);
    const a = 0.3 * night;
    tone(p, tx - 1, ty, torch[2], a); tone(p, tx + 1, ty, torch[2], a); tone(p, tx, ty - 1 - lick, torch[2], a);
  }
}

/** A trebuchet (heroes) or a catapult (horde), with its crew: winching back, letting fly, or broken and burning. */
function drawEngine(p, e, pal, t, fire, fel) {
  const hero = e.side === "hero", f = hero ? 1 : -1, x = Math.round(e.x), B = ENGINE_ROW, g = pal.gear, C = pal[e.side];
  if (e.state === "wreck") {
    for (let dx = -7; dx <= 7; dx++) put(p, x + dx, B, g.char);
    line(p, x - 6 * f, B - 1, x - 3 * f, B - 7, g.char); line(p, x - 7, B - 1, x + 6, B - 4, g.woodD); line(p, x + 2 * f, B - 1, x + 5 * f, B - 5, g.char);
    put(p, x + 4 * f, B - 1, g.iron); put(p, x + 5 * f, B - 1, g.iron);
    return;
  }
  const COCKED = hero ? Math.PI + 0.5 : Math.PI - 0.12, LOOSED = 1.15, wound = clamp(e.t / (e.reload * 0.6));
  const th = e.state === "fire" ? COCKED + (LOOSED - COCKED) * smooth(clamp(e.t / 0.16)) : LOOSED + (COCKED - LOOSED) * smooth(wound);
  const cs = Math.cos(th) * f, sn = Math.sin(th), loaded = e.state === "load" && wound >= 1, shot = hero ? fire : fel;
  // the crew, behind it: one hauls on the winch
  for (let k = 0; k < 3; k++) {
    const cx = x - f * (10 + k * 2), haul = !k && e.state === "load" && wound < 1 && Math.floor(t * 4) & 1;
    put(p, cx, B, C.leg); put(p, cx, B - 1, C.tab); put(p, cx, B - 2, C.tabD); put(p, cx, B - 3, C.skin);
    put(p, cx + f, B - (haul ? 2 : 1), C.skin);
  }
  if (hero) {
    for (let dx = -7; dx <= 7; dx++) put(p, x + dx, B, Math.abs(dx) >= 6 ? g.iron : g.woodD);
    line(p, x - 6, B - 1, x, B - 13, g.wood); line(p, x + 6, B - 1, x, B - 13, g.wood); line(p, x - 3, B - 6, x + 3, B - 6, g.woodD);
    const px = x, py = B - 13, tx = Math.round(px + cs * 13), ty = Math.round(py - sn * 13), wx = Math.round(px - cs * 5), wy = Math.round(py + sn * 5);
    line(p, px, py, tx, ty, g.wood); line(p, px, py, wx, wy, g.wood);
    box(p, wx - 1, wy + 1, 3, 3, g.iron);
    put(p, px, py, g.iron);
    if (loaded) { put(p, tx, ty + 1, g.woodD); put(p, tx, ty + 2, g.woodD); put(p, tx, ty + 3, shot[1]); put(p, tx + 1, ty + 3, shot[2]); }
    // a pennon on the frame
    put(p, x, B - 14, g.woodD); put(p, x, B - 15, g.woodD); put(p, x - f, B - 15, C.flag); put(p, x - 2 * f, B - 15, C.flag);
  } else {
    box(p, x - 5, B - 1, 2, 2, g.iron); box(p, x + 4, B - 1, 2, 2, g.iron);
    for (let dx = -6; dx <= 6; dx++) put(p, x + dx, B - 2, g.woodD);
    put(p, x + 7 * f, B - 2, g.iron); put(p, x + 8 * f, B - 2, g.iron); put(p, x + 7 * f, B - 3, g.iron);
    for (let j = 3; j <= 11; j++) put(p, x + 3 * f, B - j, g.wood);
    line(p, x + 3 * f, B - 9, x - f, B - 3, g.woodD);
    for (let i = 1; i <= 5; i++) put(p, x + i * f, B - 11, g.woodD);
    put(p, x + 3 * f, B - 12, g.bone); put(p, x + 2 * f, B - 12, g.bone); put(p, x + 3 * f, B - 13, g.bone);
    const px = x - 3 * f, py = B - 3, tx = Math.round(px + cs * 11), ty = Math.round(py - sn * 11);
    line(p, px, py, tx, ty, g.wood);
    put(p, tx, ty, g.bone); put(p, tx - f, ty, g.bone);
    if (loaded) { put(p, tx, ty - 1, shot[1]); put(p, tx - f, ty - 1, shot[2]); }
    for (let j = 3; j <= 6; j++) put(p, x - 6 * f, B - j, j > 4 ? C.flag : g.woodD);
    put(p, x - 7 * f, B - 6, C.flag);
  }
}

/** The heroes' siege tower: planked, hung with hides, archers on its top under a standard. Burning, it sinks. */
function drawTower(p, q, pal, t, stream) {
  const g = pal.gear, C = pal.hero, x = Math.round(q.x), B = TITAN_ROW, f = 1;
  const fall = q.state === "fall" ? clamp(q.t / 3.2) : 0, tall = Math.round((TOWER_TOP - 2) * (1 - fall * 0.72)), lean = Math.round(fall * 3), gone = q.state === "fall" && q.t > 3.3 ? 1 - (q.t - 3.3) / 0.7 : 1;
  const wood = fall > 0.25 ? g.char : g.wood, woodD = fall > 0.25 ? g.char : g.woodD;
  const P = (px, py, c) => (gone < 1 ? dot(p, px, py, c, gone) : put(p, px, py, c));
  for (const wx of [-4, 3]) { P(x + wx, B, g.iron); P(x + wx + 1, B, g.iron); P(x + wx, B - 1, g.iron); P(x + wx + 1, B - 1, g.iron); }
  for (let j = 2; j < 2 + tall; j++) {
    const sx = x + Math.round((lean * (j - 2)) / Math.max(1, tall));
    for (let i = -4; i <= 4; i++) {
      const c = j % 6 === 1 ? g.iron : i === 4 * f ? C.belly : (i + 4) % 3 === 0 ? woodD : wood; // bands of iron, a face of hide toward the enemy
      P(sx + i, B - j, (j % 6 === 4 && (i === -1 || i === 2)) ? g.dark : c);
    }
  }
  if (fall > 0.6) return;
  const ty = B - 2 - tall, tx = x + lean;
  // the parapet, its archers, the bridge it lets down on the enemy, and the standard over it
  for (let i = -5; i <= 5; i++) { P(tx + i, ty, woodD); if (i & 1) P(tx + i, ty - 1, wood); }
  if (!fall) {
    for (const ax of [-2, 2]) { P(tx + ax, ty - 2, C.tab); P(tx + ax, ty - 3, C.skin); P(tx + ax + f, ty - 2, Math.floor(t * 2 + ax) & 1 ? g.wood : C.tab); }
    if (q.state === "hold") for (let i = 5; i <= 8; i++) P(tx + i * f, ty + 7, woodD);
    for (let j = 2; j <= 8; j++) P(tx, ty - j, g.woodD);
    flag(p, tx, ty - 8, 5, 3, stream, t, q.ph * 6, C);
  }
}

/** The horde's war beast: a horned, tusked hulk under a howdah. It plods, tosses its head at the line, and at last kneels. */
function drawBeast(p, q, pal, t, stream) {
  const g = pal.gear, C = pal.horde, f = -1, x = Math.round(q.x), fall = q.state === "fall" ? clamp(q.t / 1.6) : 0, drop = Math.round(fall * 3), B = TITAN_ROW;
  const gone = q.state === "fall" && q.t > 3 ? 1 - (q.t - 3) : 1, P = (px, py, c) => (gone < 1 ? dot(p, px, py, c, gone) : put(p, px, py, c));
  const walk = q.state === "advance" ? Math.floor(t * 2.2 + q.ph * 4) & 1 : -1, toss = q.state === "hold" && q.act < 0.45 ? 2 : 0;
  // four legs, lifted in pairs as it walks, folded when it is down
  const legs = [-6, -3, 2, 5];
  for (let k = 0; k < 4; k++) {
    const lift = walk === (k & 1) ? 1 : 0, len = Math.max(1, 4 - drop);
    for (let j = lift; j < len; j++) { P(x + legs[k] * f, B - j, C.hide); P(x + (legs[k] + 1) * f, B - j, j ? g.hideL : C.hide); }
  }
  const top = B - 4 + drop; // the belly line
  for (let j = 0; j < 7; j++)
    for (let i = -7; i <= 7; i++) {
      if ((j === 0 || j === 6) && Math.abs(i) > 5) continue;
      P(x + i * f, top - j, j === 6 ? g.hideL : j < 2 ? C.hide : (i + j) % 5 === 0 ? C.hide : g.hideL);
    }
  // the head, low and forward, with its horn and tusks
  const hy = top - 2 - toss, hx = x + 8 * f;
  for (let j = 0; j < 5; j++) for (let i = 0; i < 4 - (j > 3 ? 1 : 0); i++) P(hx + i * f, hy - j, j > 2 ? g.hideL : C.hide);
  for (let i = 0; i < 3; i++) P(hx + i * f, hy - 4, C.tab); // a plated brow in the horde's red
  P(hx + 2 * f, hy - 3, C.plume); // an eye
  P(hx + 4 * f, hy, g.bone); P(hx + 5 * f, hy - 1, g.bone); P(hx + 6 * f, hy - 2, g.bone); P(hx + 4 * f, hy + 1, g.bone);
  P(hx + 3 * f, hy - 5, g.bone); P(hx + 4 * f, hy - 6, g.bone); P(hx + 4 * f, hy - 7, g.bone);
  P(x - 8 * f, top - 4, C.hide); P(x - 9 * f, top - 3, C.hide); P(x - 9 * f, top - 2, C.hide); // a tail
  if (fall > 0.5) return;
  // the howdah: a box of planks and red cloth, two riders, a standard
  const by = top - 7;
  for (let i = -4; i <= 3; i++) { P(x + i * f, by, g.woodD); P(x + i * f, by - 1, i & 1 ? C.tab : C.tabD); P(x + i * f, by - 2, g.wood); }
  for (const rx of [-2, 1]) { P(x + rx * f, by - 3, C.tab); P(x + rx * f, by - 4, C.skin); }
  P(x + 2 * f, by - 4, g.wood); P(x + 3 * f, by - 5, C.wpn);
  for (let j = 3; j <= BEAST_TOP - 3; j++) P(x - 4 * f, by - j, g.woodD);
  flag(p, x - 4 * f, by - (BEAST_TOP - 3), 5, 3, stream, t, q.ph * 6, C);
}

// a flier seen from the side, facing right: [dx, dy, part]
const FLIER = [[-5, 0, "t"], [-4, 0, "t"], [-3, 0, "b"], [-2, 0, "b"], [-1, 0, "b"], [0, 0, "b"], [1, 0, "b"], [2, 0, "b"], [2, -1, "h"], [3, -1, "h"], [-2, 1, "b"], [-1, 1, "o"], [0, 1, "o"], [1, 1, "b"]];
const WINGS = [
  [[-1, -1], [0, -1], [-2, -2], [-1, -2], [0, -2], [-3, -3], [-2, -3], [-1, -3], [-3, -4], [-2, -4]],
  [[-4, -1], [-3, -1], [-2, -1], [-1, -1], [0, -1]],
  [[-2, 1], [-1, 1], [-3, 2], [-2, 2], [-1, 2], [-3, 3], [-2, 3]],
];
/** A griffin with its rider, or a drake: three beats of the wing, and now and then a lance of light or a breath of fire. */
function drawFlyer(p, fl, at, pal, t, fire, flashes) {
  const hero = fl.side === "hero", C = pal[fl.side], g = pal.gear, x = Math.round(at.x), y = Math.round(at.y), f = at.f;
  const beat = Math.floor(t * 5 + fl.c * 3 + (hero ? 0 : 1.5)) % 4, wing = WINGS[beat === 3 ? 1 : beat];
  for (const [dx, dy] of wing) put(p, x + dx * f, y + dy, dy < -2 || dy > 1 ? C.wing : C.wingD);
  for (const [dx, dy, part] of FLIER) put(p, x + dx * f, y + dy, part === "o" ? C.belly : part === "h" ? (hero ? C.wing : C.hide) : part === "t" ? (hero ? C.hide : C.wingD) : C.hide);
  if (hero) {
    put(p, x + 4 * f, y - 1, C.plume); // the beak
    put(p, x - f, y - 1, C.tab); put(p, x - f, y - 2, C.helm); // the rider
    // a lance of light, couched at the drake
    if (fract(t / 8 + fl.c + 0.4) < 0.07) for (let i = 5; i <= 12; i++) dot(p, x + i * f, y - 1 + Math.round((i - 5) * 0.25), C.wpn, 1 - (i - 5) / 9);
  } else {
    put(p, x + 3 * f, y - 2, g.bone); // a horn
    const u = fract(t / 6.5 + fl.c);
    if (u < 0.14) {
      // fire from its jaws, fanning out and falling away
      const k = u / 0.14;
      for (let i = 1; i <= 9; i++) {
        const fx = x + f * (4 + i * 1.7), fy = y - 1 + i * 0.4 + (flashes ? Math.sin(t * 30 + i) * 0.7 * (i / 9) : 0);
        if (i / 9 <= k * 1.6) dot(p, Math.round(fx), Math.round(fy), i < 4 ? fire[0] : i < 7 ? fire[1] : fire[2], 1 - i / 11);
      }
    }
  }
}
