// The world outside the duel: which battlefield this is, the season, the hour, the weather and the wind.
// Everything here advances on real seconds (not combat speed) and is deterministic from its Rng.
//
// Two clocks turn here. The day clock (`time`) takes the sun round. The year clock takes the seasons round: `season`
// is the season it is (0 spring .. 3 winter), `seasonT` how far through it we are, and `seasonBlend` how far the land's
// *look* has already turned towards the next one (nothing for most of a season, then a smooth ramp over its last
// part). The look at blend 1 of one season is the look at blend 0 of the next, so nothing ever jumps. A change of
// battlefield does not touch the year: autumn in the Greenwood is still autumn on the shore.

import { clamp, lerp, noise } from "../../../src/core/index.js";
import { BIOMES, BIOME_IDS, SEASONS, WEATHER, weatherTable } from "./biomes.js";

/** Seconds a season lasts: the default, and the range a setting may ask for. */
export const SEASON_LENGTH = { default: 120, min: 30, max: 600 };
/** The share of a season, at its end, over which the land turns into the next one. */
export const SEASON_TURN = 0.4;
/** Where in a season a locked year rests (well clear of the turn), and how fast a locked year travels there (seasons a second). */
const SEASON_HOLD = 0.3, SEASON_TRAVEL = 0.4;
const seasonLen = (v, fallback = SEASON_LENGTH.default) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? clamp(Number(v), SEASON_LENGTH.min, SEASON_LENGTH.max) : fallback);
const smooth = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
/** How far the look has turned towards the next season, t (0..1) of the way through this one. */
export const seasonBlendAt = (t) => smooth((t - (1 - SEASON_TURN)) / SEASON_TURN);

/** Hours a locked clock sits at, as a fraction of the day (0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset). */
export const TIME_LOCKS = { day: 0.5, dusk: 0.765, night: 0.0, dawn: 0.255 };

/** Sun height at day fraction t: 1 at noon, 0 on the horizon, -1 at midnight. */
export const sunHeight = (t) => Math.sin((t - 0.25) * Math.PI * 2);

/** How lit the scene is at day fraction t: the colour everything not glowing is multiplied by, and 0..1 daylight. */
export function ambientAt(t, overcast = 0) {
  const h = sunHeight(t), day = clamp((h + 0.12) / 0.4), glow = clamp(1 - Math.abs(h) / 0.3) * (h > -0.25 ? 1 : 0);
  // night is dim and blue, the edges of the day are warm, noon is neutral
  let r = lerp(0.42, 1, day), g = lerp(0.48, 1, day), b = lerp(0.74, 1, day);
  r = lerp(r, r * 1.08 + 0.04, glow); g = lerp(g, g * 0.9, glow); b = lerp(b, b * 0.78, glow);
  const dim = 1 - 0.24 * overcast * day;
  return { tint: [r * dim, g * dim, b * (dim + 0.04 * overcast)], day, glow };
}

export class Environment {
  /**
   * rng: a pixelfx Rng. opts: { weatherEvery (s), weatherMode ("auto" or a WEATHER id), dayLength (s),
   * timeMode ("cycle" or a TIME_LOCKS key), seasonLength (s a season, 30..600), seasonMode ("cycle" or a season's
   * name: the year travels there and rests), biome, season (0..3), seasonT (0..1 through it) }.
   */
  constructor(rng, opts = {}) {
    this.rng = rng;
    this.weatherEvery = opts.weatherEvery ?? 60;
    this.weatherMode = opts.weatherMode ?? "auto";
    this.dayLength = opts.dayLength ?? 360;
    this.timeMode = opts.timeMode ?? "cycle";
    this.seasonLength = seasonLen(opts.seasonLength);
    this.seasonMode = opts.seasonMode === "cycle" || SEASONS.includes(opts.seasonMode) ? opts.seasonMode : "cycle";
    this.clock = 0;
    this.time = opts.time ?? 0.36; // a little after sunrise
    this.days = 0;
    this.deck = [];
    this.biome = opts.biome ?? this.drawBiome(null);
    this.season = opts.season ?? rng.int(0, 3);
    this.seasonT = 0; this.seasonBlend = 0; this.years = 0;
    this.onSeason = null; // (name of the season that has just begun) => void
    this.rotations = 0;
    this.weather = "clear";
    this.weatherChanges = 0;
    this.weatherTimer = 0;
    // what the sky is actually doing: these chase the current weather's numbers, so changes roll in
    this.cloud = 0.15; this.fog = 0; this.rate = 0; this.precip = null; this.windBase = 8; this.windDir = rng.sign();
    this.wind = 0; this.gust = 0;
    this.cyclone = 0;
    this.wet = 0; this.snow = BIOMES[this.biome].snowy ? 0.8 : 0;
    this.flash = 0; this.boltTimer = rng.range(4, 9);
    this.onLightning = null; // (strikes: boolean) => void
    this.pickWeather(true);
    // the year starts part of the way into its season, so the first turn is not long in coming
    this.seasonT = Number.isFinite(opts.seasonT) ? clamp(opts.seasonT, 0, 0.999) : rng.range(0.25, 0.45);
    this.seasonBlend = seasonBlendAt(this.seasonT);
    if (!this.biomeDef.snowy) this.snow = Math.max(this.snow, 0.35 * this.cold);
  }

  get seasonName() { return SEASONS[this.season]; }
  /** The season the land is turning into. */
  get nextSeasonName() { return SEASONS[(this.season + 1) % 4]; }
  /** How much of the land's look belongs to the season `name` right now: 0..1 (the two seasons in play sum to 1). */
  seasonAmount(name) {
    return (this.seasonName === name ? 1 - this.seasonBlend : 0) + (this.nextSeasonName === name ? this.seasonBlend : 0);
  }
  /** 0..1: how wintry this battlefield is right now (always 1 where the snow never leaves, 0 where seasons do not show). */
  get cold() {
    const b = this.biomeDef;
    return b.snowy ? 1 : b.seasonal ? this.seasonAmount("winter") : 0;
  }
  get biomeDef() { return BIOMES[this.biome]; }
  get weatherDef() { return WEATHER[this.weather]; }

  drawBiome(avoid) {
    if (!this.deck.length) {
      this.deck = BIOME_IDS.slice();
      for (let i = this.deck.length - 1; i > 0; i--) {
        const j = this.rng.int(0, i);
        [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
      }
      if (this.deck.length > 1 && this.deck[this.deck.length - 1] === avoid) [this.deck[0], this.deck[this.deck.length - 1]] = [this.deck[this.deck.length - 1], this.deck[0]];
    }
    return this.deck.pop();
  }

  /** Move on to another battlefield: a different biome, the same point in the year. Returns { biome, season }. `want` asks for a biome. */
  rotate(want = null) {
    const from = this.biome;
    let to = want && BIOMES[want] && want !== from ? want : this.drawBiome(from);
    if (to === from) to = this.drawBiome(from);
    this.biome = to;
    this.rotations++;
    if (BIOMES[to].snowy) this.snow = Math.max(this.snow, 0.7);
    // the new land may not allow the weather we arrived with
    if (this.weatherMode === "auto" && !(weatherTable(to, this.seasonName)[this.weather] > 0)) this.pickWeather(true);
    return { biome: to, season: this.season };
  }

  /** Choose the next weather from the biome's table (never the same twice running), or the forced one. */
  pickWeather(first = false) {
    const prev = this.weather;
    if (this.weatherMode !== "auto" && WEATHER[this.weatherMode]) this.weather = this.weatherMode;
    else {
      const table = Object.entries(weatherTable(this.biome, this.seasonName)).filter(([k, w]) => w > 0 && (first || k !== prev));
      let roll = this.rng.next() * table.reduce((s, [, w]) => s + w, 0);
      this.weather = table[table.length - 1][0];
      for (const [k, w] of table) if ((roll -= w) <= 0) { this.weather = k; break; }
    }
    if (this.weather !== prev) {
      if (!first) this.weatherChanges++;
      if (this.rng.chance(0.4)) this.windDir = -this.windDir;
    }
    // a little slack either way, so the sky doesn't tick like a clock
    this.weatherTimer = this.weatherEvery * this.rng.range(0.8, 1.2);
    return this.weather;
  }

  /** Apply changed settings at once. */
  configure(o) {
    if (o.weatherEvery !== undefined && o.weatherEvery !== this.weatherEvery) {
      this.weatherEvery = o.weatherEvery;
      this.weatherTimer = Math.min(this.weatherTimer, this.weatherEvery * 1.2);
    }
    if (o.dayLength !== undefined) this.dayLength = o.dayLength;
    if (o.timeMode !== undefined) this.timeMode = o.timeMode;
    if (o.seasonLength !== undefined) this.seasonLength = seasonLen(o.seasonLength, this.seasonLength);
    if (o.seasonMode !== undefined && (o.seasonMode === "cycle" || SEASONS.includes(o.seasonMode))) this.seasonMode = o.seasonMode;
    if (o.weatherMode !== undefined && o.weatherMode !== this.weatherMode) {
      this.weatherMode = o.weatherMode;
      this.pickWeather();
    }
  }

  update(dt) {
    this.clock += dt;
    // the hour: it runs, or eases towards a locked one the short way round
    if (this.timeMode === "cycle" || TIME_LOCKS[this.timeMode] === undefined) {
      this.time += dt / Math.max(10, this.dayLength);
      if (this.time >= 1) { this.time -= Math.floor(this.time); this.days++; }
    } else {
      let d = TIME_LOCKS[this.timeMode] - this.time;
      d -= Math.round(d);
      this.time = (this.time + d * Math.min(1, dt * 0.6) + 1) % 1;
    }
    this.turnYear(dt);
    // the weather: a countdown, then a new sky rolls in
    if (this.weatherMode === "auto") {
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) this.pickWeather();
    } else if (this.weather !== this.weatherMode && WEATHER[this.weatherMode]) this.pickWeather();
    const W = this.weatherDef, k = Math.min(1, dt / 4);
    this.cloud += (W.cloud - this.cloud) * k;
    this.cyclone += ((this.weather === 'hurricane' ? 1 : 0) - this.cyclone) * k;
    this.fog += (W.fog - this.fog) * k * 0.8;
    this.windBase += (W.wind - this.windBase) * k;
    // one thing falls at a time: the old rain thins out before the snow starts
    const want = W.precip === "leaf" ? this.litter() : W.precip;
    if (this.precip !== want) {
      this.rate -= dt * 0.6;
      if (this.rate <= 0) { this.rate = 0; this.precip = want; }
    } else this.rate += ((want ? W.rate : 0) - this.rate) * k;
    // wind: the base speed, breathing with slow gusts
    this.gust = noise(this.clock * 0.31, 7) * 0.45 + noise(this.clock * 1.3, 11) * 0.2;
    this.wind = this.windDir * this.windBase * (1 + this.gust);
    // the ground remembers: rain wets it, snow settles, both go in fair weather
    const raining = this.precip === "rain" ? this.rate : 0, snowing = this.precip === "snow" ? this.rate : 0;
    this.wet = clamp(this.wet + (raining * 0.05 - (raining ? 0 : 0.012)) * dt);
    // (how cold it is follows the turning year, so the first snow settles as winter comes and thaws as it goes)
    const cold = this.cold;
    this.snow = clamp(this.snow + (snowing * 0.04 - (snowing ? 0 : lerp(0.03, 0.002, cold))) * dt, 0.35 * cold, 1);
    // lightning
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 3.2);
    if (W.lightning && this.cloud > 0.8) {
      this.boltTimer -= dt;
      if (this.boltTimer <= 0) {
        this.boltTimer = this.rng.range(3.5, 9);
        this.flash = 1;
        this.onLightning?.(this.rng.chance(0.55));
      }
    }
  }

  /**
   * The year: it runs at one season per `seasonLength` seconds, or travels (quickly, but through the same smooth
   * turns, the short way round) to a locked season and rests there.
   */
  turnYear(dt) {
    let rate = 1 / this.seasonLength;
    const lock = SEASONS.indexOf(this.seasonMode);
    if (lock >= 0) {
      const d = (lock - this.season + 4) % 4;
      if (d === 0) {
        const gap = SEASON_HOLD - this.seasonT;
        rate = Math.abs(gap) < 1e-4 ? 0 : clamp(gap / Math.max(dt, 1e-6), -SEASON_TRAVEL, SEASON_TRAVEL);
      } else rate = d === 3 ? -SEASON_TRAVEL : SEASON_TRAVEL;
    }
    if (rate !== 0) {
      this.seasonT += rate * dt;
      // a long step may cross more than one boundary: each is a season of its own
      for (let guard = 0; this.seasonT >= 1 && guard < 8; guard++) { this.seasonT -= 1; this.season = (this.season + 1) % 4; if (this.season === 0) this.years++; this.seasonTurned(); }
      for (let guard = 0; this.seasonT < 0 && guard < 8; guard++) { this.seasonT += 1; this.season = (this.season + 3) % 4; this.seasonTurned(); }
      this.seasonT = clamp(this.seasonT, 0, 0.999999);
    }
    this.seasonBlend = seasonBlendAt(this.seasonT);
  }
  // a new season has begun: the sky may no longer be allowed what it was doing
  seasonTurned() {
    if (this.weatherMode === "auto" && !(weatherTable(this.biome, this.seasonName)[this.weather] > 0)) this.pickWeather(true);
    this.onSeason?.(this.seasonName);
  }

  // what a gale carries here, this season
  litter() {
    const b = this.biomeDef;
    if (b.ground === "sand" || b.ground === "beach") return "sand";
    if (b.ground === "basalt" || b.ground === "obsidian") return "ash";
    if (b.snowy) return "snow";
    if (b.seasonal && this.seasonAmount("spring") > 0.5) return "petal";
    if (b.seasonal && this.seasonAmount("winter") > 0.5) return "snow";
    return "leaf";
  }

  /** The lighting right now: { tint, day, glow }. */
  get ambient() {
    return ambientAt(this.time, this.cloud);
  }
}
