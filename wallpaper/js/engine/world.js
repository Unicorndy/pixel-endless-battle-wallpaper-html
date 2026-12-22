// The world: one endless duel and everything around it. No DOM and no canvas in here, so it runs the same in a browser
// and under `node --test`. The renderer only reads this state.
//
// Two clocks. The world clock (real seconds) drives the sky: day and night, weather, wind, a cross-fade between
// battlefields. The battle clock is the world clock times the combat speed, and stops dead for a moment on every hit
// (pixelfx's hit-stop); it drives fighters, effects, debris, fire and regrowth.

import { Rng, clamp, lerp, createFx, poseAt, actorAlphaOf, PAL, hex } from "../../../src/core/index.js";
import { fx as fxModule } from "./fxlib.js";
import { Flair } from "./flair.js";
import { MOVES, GUARDS } from "./moves.js";
import { CLASSES, Lineup } from "./roster.js";
import { Environment } from "./environment.js";
import { Rift, LORDS } from './rift.js';
import { BIOMES } from "./biomes.js";
import { Debris, Bodies, LIMITS, P, PF } from "./physics.js";
import { Precip } from "./weather.js";
import { PROP_KINDS, MATERIALS, plantProps, swayProps } from "./props.js";
import { snapshot, actorFor, LIMP } from "../render/fighters.js";
import { propSprite, topPiece } from "../render/propart.js";

export const STEP = 1 / 60; // the fixed simulation step
export const MAX_FRAME = 0.25; // a frame may ask for at most this much time: a tab that slept does not fast-forward
export const MAX_STEPS = 8; // and at most this many steps: a slow machine slows the scene down instead of spiralling
export const MAX_SHAKE = 5; // art pixels: the renderer paints this much spare picture round the screen (its MARGIN)
const TRANSITION = 2.6, RESPAWN = 2.3;
const STANDOFF = 1; // battle seconds the first two fighters of a world face each other, both arrived, before the first blow
// An effect the battle holds for as long as something lasts (a status, an aura) is played as a loop even when the
// effect itself is a one-shot, so that every look a status can be given ends the same way: stopped, it fades and goes.
const LOOPED = new WeakMap();
function looped(mod) {
  if (mod.meta.loop) return mod;
  let m = LOOPED.get(mod);
  if (!m) LOOPED.set(mod, (m = { ...mod, meta: { ...mod.meta, loop: true } }));
  return m;
}

/** Where things sit for a screen of w x h art pixels: the ground's height, the feet line, how far apart the fighters stand. */
export function layoutFor(w, h) {
  const ground = clamp(Math.round(h * 0.26), 44, 72), feet = h - ground + 13;
  return { w, h, half: w / 2, ground, feet, top: -feet, bottom: h - feet, horizon: -13, home: clamp(Math.round(w * 0.15), 42, 60) };
}

const STONE_OF = { grass: "grey", sand: "sand", beach: "sand", snow: "grey", basalt: "basalt", mud: "moss", dirt: "grey", flagstone: "grey", mycelium: "moss", obsidian: "obsidian" };
const GROUND_MAT = { grass: "earth", sand: "clay", beach: "clay", snow: "snow", basalt: "obsidian", mud: "earth", dirt: "earth", flagstone: "stone", mycelium: "fungus", obsidian: "obsidian" };
const BLAST_LIGHT = { fire: "#ff9a3a", ice: "#9bdcff", shock: "#c8f0ff", holy: "#fff09a", dark: "#9a48ec", arcane: "#c684ff", earth: "#dcc8a2", acid: "#a8e04a", water: "#78ccf4", wind: "#ffffff" };
const STATUS = {
  burn: { fx: "status/burning", time: 2.5, tick: 0.6, dmg: 3, skin: "char" },
  poison: { fx: "status/poisoned", time: 3.3, tick: 0.8, dmg: 3, skin: "poison" },
  bleed: { fx: "status/bleeding", time: 2.5, tick: 0.8, dmg: 3, skin: "red" },
  freeze: { fx: "status/frozen", time: 1.8, stun: true },
  stun: { fx: "status/stunned", time: 1.4, stun: true },
  petrify: { fx: "status/petrified", time: 2.25, stun: true }, // a gorgon's gaze: the statue cracks and bursts as it lets go
  curse: { fx: "status/cursed", time: 6, weak: 1.25 },
  rage: { fx: "status/rage", time: 9, buff: true },
};
const TEXT_PAL = { miss: ["#1a1a24", "#3a3a4a", "#6a6a80", "#a0a0b8", "#d0d0e0", "#ffffff"], block: ["#0a1430", "#162c5c", "#2f7fcc", "#58b4ec", "#c4ecff", "#ffffff"], heal: PAL.heal, crit: PAL.gold };

export class World {
  /** o: { seed, settings: { speed, weatherEvery, weatherMode, dayLength, timeMode, seasonLength, seasonMode, regrowth, shake, reducedMotion }, w, h, biome, season, seasonT, time, first: { hero: [ids], horde: [ids], rift: [sovereign kinds] } } */
  constructor(o = {}) {
    const seed = (o.seed ?? 1) >>> 0 || 1;
    this.seed = seed;
    this.settings = { speed: 1, weatherEvery: 60, weatherMode: "auto", dayLength: 360, timeMode: "cycle", seasonLength: 120, seasonMode: "cycle", regrowth: true, shake: 1, flair: true, ...(o.settings ?? {}) };
    this.rng = new Rng(seed);
    this.env = new Environment(new Rng(seed + 101), { ...this.settings, biome: o.biome, season: o.season, seasonT: o.seasonT, time: o.time });
    this.debris = new Debris(new Rng(seed + 202));
    this.bodies = new Bodies();
    this.precip = new Precip(new Rng(seed + 303));
    this.lineup = new Lineup(new Rng(seed + 404));
    if (o.first) { this.lineup.forced.hero.push(...(o.first.hero ?? [])); this.lineup.forced.horde.push(...(o.first.horde ?? [])); }
    this.view = layoutFor(o.w ?? 320, o.h ?? 180);
    this.clock = 0; this.battleTime = 0; this.acc = 0; this.steps = 0; this.paused = false;
    this.freeze = 0; this.shake = { t: 0, t0: 1, amp: 0 };
    this.fighters = { hero: null, horde: null };
    this.corpses = { hero: [], horde: [] };
    this.action = null; this.lastActor = null; this.pending = { hero: false, horde: false }; this.rotateQueued = null;
    this.fx = []; this.decals = []; this.timers = []; this.events = [];
    this.banner = null; this.ids = 0;
    this.rift = null; this.lastBoss = null;
    // which sovereign answers each gate: a deck of them all, reshuffled when it runs out, on dice of its own so that
    // looking ahead never disturbs the duel. `forced` names who comes first (for demos and tests), as lineup.forced does.
    this.lords = { rng: new Rng(seed + 505), deck: [], forced: [...(o.first?.rift ?? [])] };
    // Every counter is bumped at the one place the thing really happens (see wallpaper/js/ui/stats.js for what each means).
    this.stats = { heroFalls: 0, hordeFalls: 0, kings: 0, hits: 0, crits: 0, blocks: 0, dodges: 0, blasts: 0, bolts: 0, propsBroken: 0, propsRegrown: 0, rotations: 0, spawns: 0 };
    this.scene = this.makeScene();
    this.prevScene = null;
    Object.assign(this.stats, {rounds:0, allyFalls:0, bosses:0});
    this.transition = null;
    this.bodies.onThud = (b, sp) => this.thud(b, sp);
    this.bodies.onFallen = (b, sp) => this.fallen(b, sp);
    this.env.onLightning = (strikes) => this.lightning(strikes);
    this.env.onSeason = (season) => this.emit("season", { season });
    // the showcase: extra pixelfx effects chosen for what happens (flair.js). Dice of its own; it decides nothing.
    this.flair = new Flair(this);
    this.standoff = STANDOFF;
    this.spawn("hero", 0);
    this.spawn("horde", 0.5);
  }

  // ---------------------------------------------------------------- time
  /**
   * Advance by `dt` real seconds, however odd: negative, NaN and zero are ignored, long gaps are cut to MAX_FRAME, and
   * the backlog is dropped rather than chased. Returns how many fixed steps ran.
   */
  advance(dt) {
    if (!(dt > 0) || !Number.isFinite(dt) || this.paused) return 0;
    this.acc += Math.min(dt, MAX_FRAME);
    let n = 0;
    while (this.acc >= STEP && n < MAX_STEPS) {
      this.step(STEP);
      this.acc -= STEP;
      n++;
    }
    if (this.acc >= STEP) this.acc = 0;
    return n;
  }

  /** One fixed step of the world clock. */
  step(h) {
    this.clock += h;
    this.steps++;
    this.env.update(h);
    // the year turns under the battlefield on screen (and under the one fading out behind it)
    this.followSeason(this.scene);
    if (this.prevScene) this.followSeason(this.prevScene);
    swayProps(this.scene.props, h, this.env.wind);
    if (this.prevScene) swayProps(this.prevScene.props, h, this.env.wind);
    this.precip.update(h, this.env, this.view);
    if (this.transition) {
      this.transition.t += h;
      if (this.transition.t >= this.transition.dur) {
        for (const p of this.prevScene?.props ?? []) p.live = null;
        this.prevScene = null;
        this.transition = null;
        if (this.rotateQueued) { const q = this.rotateQueued; this.rotateQueued = null; this.rotate(q.want); }
      }
    }
    if (this.banner && (this.banner.t += h) >= this.banner.dur) this.banner = null;
    if (this.shake.t > 0) this.shake.t -= h;
    for (const p of this.scene.props) p.live?.update(h);
    if (this.prevScene) for (const p of this.prevScene.props) p.live?.update(h);
    this.flair.step(h);
    // the battle clock: combat speed, in sub-steps no longer than the world's own
    const sp = clamp(this.settings.speed, 0.1, 8), n = Math.max(1, Math.ceil(sp)), bh = (h * sp) / n;
    for (let i = 0; i < n; i++) this.stepBattle(bh);
  }

  stepBattle(dt) {
    // hit-stop: everything in the fight holds its breath
    if (this.freeze > 0) {
      this.freeze -= dt;
      for (const f of this.both()) if (f.flash > 0) f.flash -= dt;
      return;
    }
    this.battleTime += dt;
    for (let i = this.timers.length - 1; i >= 0; i--)
      if (this.timers[i].at <= this.battleTime) {
        const [t] = this.timers.splice(i, 1);
        t.fn();
      }
    for (const f of this.both()) this.updateFighter(f, dt);
    this.rift?.step(this, dt);
    this.updateAction(dt);
    this.direct(dt);
    this.flair.battle(dt);
    this.updateFx(dt);
    this.debris.update(dt, this.env.wind);
    this.bodies.update(dt, (b) => this.floorOf(b));
    this.updateBodies(dt);
    this.updateProps(dt);
    for (let i = this.decals.length - 1; i >= 0; i--) if ((this.decals[i].life -= dt) <= 0) this.decals.splice(i, 1);
  }

  both() {
    const out = [];
    if (this.fighters.hero) out.push(this.fighters.hero);
    if (this.fighters.horde) out.push(this.fighters.horde);
    return out;
  }
  /** Run fn after `delay` seconds of battle time. Timers that are not `must` are dropped when too many are waiting. */
  after(delay, fn, must = false) {
    if (must || this.timers.length < 24) this.timers.push({ at: this.battleTime + delay, fn });
  }
  emit(type, data = {}) {
    this.events.push({ type, ...data });
    if (this.events.length > 48) this.events.shift();
    // the showcase hears everything the battle reports, and answers with effects of its own
    this.flair?.event(type, data);
  }
  /** Take the events since the last call (the app turns them into sound). */
  drain() {
    const e = this.events;
    this.events = [];
    return e;
  }
  /** The screen changed size (art pixels). */
  setView(w, h) {
    const inset = this.view.riftInset;
    this.view = layoutFor(w, h);
    this.view.riftInset = inset;
    if (this.rift) {
      this.rift.resize(this.view);
      this.view.home = Math.min(this.view.half - 26, this.view.home + 29);
    }
    for (const f of this.both()) f.home = -f.dir * this.view.home;
  }
  /** Apply settings while running. */
  configure(s) {
    Object.assign(this.settings, s);
    this.env.configure(this.settings);
  }
  /**
   * Throw the picture about for `time` seconds. quake: one of the sovereigns' ground-shaking spells, which moves the
   * whole screen for longer and further than a blow does; those are left out altogether when the viewer has asked for
   * reduced motion (settings.reducedMotion). Every shake obeys the screen-shake setting.
   */
  addShake(amp, time, quake = false) {
    const k = clamp(this.settings.shake ?? 1, 0, 1);
    if (k <= 0 || amp * k < 0.5 || (quake && this.settings.reducedMotion)) return;
    if (this.shake.t <= 0 || amp * k >= this.shake.amp) this.shake = { t: time, t0: time, amp: Math.min(MAX_SHAKE, amp * k), quake };
  }
  /** How far the picture is thrown right now, in art pixels: [x, y]. Never more than MAX_SHAKE either way. */
  get shakeOffset() {
    const s = this.shake;
    // switching shake off (or asking for less motion) stills a shake that is already under way
    if (s.t <= 0 || !(this.settings.shake > 0) || (s.quake && this.settings.reducedMotion)) return [0, 0];
    const k = s.amp * (s.t / s.t0);
    if (s.quake) {
      // an earthquake lurches as well as rattles: a slow heave under a fast shudder, starting with the jolt itself
      const e = s.t0 - s.t;
      return [Math.round(k * (0.65 * Math.cos(e * 34) + 0.35 * Math.cos(e * 91))), Math.round(k * 0.6 * Math.sin(e * 27 + 1))];
    }
    const f = Math.floor(s.t * 60);
    return [Math.round(Math.sin(f * 2.4) * k), Math.round(Math.cos(f * 3.7) * k * 0.7)];
  }
  /** The floor heaves: everything lying loose on it (the fallen, felled trunks, rubble) is tossed straight up. */
  jolt(power) {
    for (const b of this.bodies.list) {
      if (b.mode === "pivot" || (b.mode !== "rest" && b.mode !== "settle")) continue;
      b.vy = -power * this.rng.range(0.7, 1.1); b.vx += this.rng.range(-30, 30); b.va += this.rng.range(-2, 2);
      b.mode = "free"; b.bounced = 0; b.y -= 1;
    }
    for (const lane of this.debris.lanes) for (const b of lane.list) if (b.rest) { b.vy = -power * this.rng.range(0.5, 1); b.va += this.rng.range(-6, 6); b.rest = false; b.life = Math.max(b.life, 2); }
  }

  // ---------------------------------------------------------------- battlefields
  makeScene() {
    const env = this.env, b = BIOMES[env.biome];
    const id = (this.sceneIds = (this.sceneIds ?? 0) + 1);
    // the look: what scenery is drawn like. Lands without seasons stay as they are; the others follow the year.
    const look = { season: "summer", next: "summer", blend: 0, snowy: !!b.snowy, snow: !!b.snowy, stone: STONE_OF[b.ground] ?? "grey", glow: b.glow };
    return this.followSeason({ id, biome: env.biome, season: env.season, seasonName: env.seasonName, look, ground: b.ground, props: plantProps(new Rng(this.seed * 31 + id * 977), env.biome, id), seed: this.seed + id * 7 });
  }
  /**
   * Keep a battlefield in step with the turning year: its season, and for lands that show seasons the look its scenery
   * is drawn in (look.season turning into look.next, look.blend 0..1 of the way: see propSprite).
   */
  followSeason(scene) {
    const env = this.env, look = scene.look;
    scene.season = env.season;
    scene.seasonName = env.seasonName;
    if (BIOMES[scene.biome].seasonal) {
      look.season = env.seasonName; look.next = env.nextSeasonName; look.blend = env.seasonBlend;
      look.snow = look.snowy || look.season === "winter";
    }
    return scene;
  }
  /**
   * Leave for another battlefield. Nothing in the duel asks for this: a death and the replacement that follows leave
   * the field as it is. The land changes behind a sovereign's arena instead, as the gate is sealed (see Rift.hit).
   * unseen: the field is not on screen (the arena hides all of it), so the old one is simply dropped; otherwise it
   * fades out as the new one fades in.
   */
  rotate(want = null, unseen = false) {
    // one cross-fade at a time: another change during one waits its turn
    if (this.transition && !unseen) { this.rotateQueued = { want }; return; }
    const old = this.scene;
    for (const p of old.props) p.burning = 0;
    this.env.rotate(want);
    this.scene = this.makeScene();
    if (unseen) {
      // nothing to fade; a cross-fade that was still running ends here too
      for (const s of [old, this.prevScene]) for (const p of s?.props ?? []) p.live = null;
      this.prevScene = this.transition = this.rotateQueued = null;
    } else {
      this.prevScene = old;
      this.transition = { t: 0, dur: TRANSITION };
    }
    this.debris.fadeOut(TRANSITION * this.settings.speed);
    for (const d of this.decals) d.life = Math.min(d.life, TRANSITION * this.settings.speed);
    for (const b of this.bodies.list) if (b.kind !== "corpse" && b.life === Infinity) b.life = 1.5;
    this.stats.rotations++;
    this.emit("rotate", { biome: this.scene.biome });
  }
  /** 0..1 through the cross-fade (1 when there is none). */
  get fade() {
    return this.transition ? clamp(this.transition.t / this.transition.dur) : 1;
  }

  // ---------------------------------------------------------------- fighters
  spawn(side, delay = 0) {
    const id = side === "hero" ? this.lineup.nextHero() : this.lineup.nextHorde(), cls = CLASSES[id], dir = side === "hero" ? 1 : -1;
    const f = {
      id: ++this.ids, cls, side, dir, x: -dir * this.view.home, y: 0, home: -dir * this.view.home, px: 0, py: 0, hp: cls.hp, maxHp: cls.hp,
      state: "spawn", t: -delay, age: this.rng.range(0, 4), cooldown: 0, alpha: 0, fxAlpha: 1, flash: 0, skin: null, skinT: 0, hurt: 0, kx: 0, kv: 0, lastX: 0,
      statuses: [], rage: 0, heals: 2, stun: 0, sway: 0, spread: 0, anim: { wind: 0, strike: 0, hurt: 0, breath: 0, ox: 0, oy: 0 }, body: null, lastMove: null, dead: false,
      guard: this.dress(cls, GUARDS[cls.guard ?? "caster"] ?? GUARDS.caster), pose: null, born: this.battleTime, spawnFx: null,
    };
    f.pose = f.guard;
    f.px = f.x; f.py = 0;
    if (cls.kind === "critter") f.body = createFx(fxModule(cls.critter.fx), { ...cls.critter.opts, seed: this.rng.int(1, 999) });
    this.fighters[side] = f;
    this.pending[side] = false;
    this.stats.spawns++;
    return f;
  }
  // a pose in this class's own gear: its weapon in place of the one the act was written for
  dress(cls, pose) {
    if (cls.kind !== "rig") return pose;
    if (pose.weapon) {
      const w = cls.swap?.[pose.weapon];
      return w ? { ...pose, weapon: w } : pose;
    }
    return cls.carry ? { ...pose, weapon: cls.carry.weapon, sa: pose.sa ?? cls.carry.sa } : pose;
  }
  enter(f) {
    // the arrival: a beam of light for heroes, a rift for the horde
    const hero = f.side === "hero", king = f.cls.tier === "king";
    const id = hero ? "spawn/respawn-beam" : "spawn/spawn-portal";
    const opts = hero ? { actor: actorFor(f) } : { width: king ? 38 : f.cls.tier === "general" ? 32 : 26, ...(king ? { palette: PAL.blood } : {}) };
    f.spawnFx = this.addFx(id, f.x, 0, { ...opts, flip: f.dir < 0 }, { keep: true });
    if (f.cls.tier === "general" || king) {
      this.banner = { title: f.cls.name.toUpperCase(), sub: king ? "THE HORDE'S MASTER TAKES THE FIELD" : "A GENERAL OF THE HORDE", t: 0, dur: king ? 4.2 : 3.2, tier: f.cls.tier };
      this.addShake(king ? 4 : 2, king ? 0.9 : 0.4);
      if (king) for (const dx of [-46, 40]) this.after(0.5 + (dx > 0 ? 0.5 : 0), () => this.strike(f.x + dx));
    }
    if (f.cls.aura) f.aura = this.addFx(f.cls.aura, f.x, 2, {}, { follow: f, layer: "behind", keep: true, loop: true });
    this.emit("spawn", { side: f.side, tier: f.cls.tier, name: f.cls.name, cls: f.cls.id, x: f.x });
    if (f.side === 'horde') this.emit('voice', { side: f.side, cls: f.cls.id, x: f.x });
  }

  updateFighter(f, dt) {
    f.age += dt;
    f.t += dt;
    if (f.flash > 0) f.flash -= dt;
    if (f.hurt > 0) f.hurt -= dt;
    if (f.skinT > 0 && (f.skinT -= dt) <= 0) f.skin = null;
    f.kv += (-f.kx * 110 - f.kv * 13) * dt;
    f.kx += f.kv * dt;
    const stunned = f.stun > 0;
    if (stunned) f.stun -= dt;
    if (f.body && !stunned) f.body.update(dt);
    // statuses: damage over time, and the effects that show them
    let fxAlpha = 1;
    for (let i = f.statuses.length - 1; i >= 0; i--) {
      const s = f.statuses[i], S = STATUS[s.type];
      s.time -= dt;
      if (S.tick && (s.next -= dt) <= 0 && !f.dead) {
        s.next += S.tick;
        this.damage(f, S.dmg + (f.cls.tier === "king" ? 3 : 0), { skin: S.skin, quiet: true });
        if (f.dead) return;
      }
      if (s.inst && s.mod.act?.onBody) fxAlpha *= actorAlphaOf(s.mod, s.inst.t % (s.mod.meta.duration ?? 1), s.inst.options);
      if (s.time <= 0) {
        s.inst?.stop();
        f.statuses.splice(i, 1);
        if (s.type === "rage") f.rage = 0;
      }
    }
    f.fxAlpha = fxAlpha;
    // arriving
    if (f.state === "spawn") {
      if (f.t >= 0 && !f.entered) { f.entered = true; this.enter(f); }
      const e = f.spawnFx, hero = f.side === "hero";
      if (e) f.alpha = hero ? actorAlphaOf(e.mod, Math.min(e.inst.t, e.mod.meta.duration), e.inst.options) : clamp((e.inst.t - 1.15) / 0.45);
      if (f.t >= (hero ? 2.0 : 2.1)) {
        f.state = "idle";
        f.alpha = 1;
        f.cooldown = this.rng.range(0.25, 0.6);
      }
    }
    // standing: breathe, flinch, drift back to the mark
    const acting = this.action && this.action.att === f && this.action.phase !== "done";
    if (!acting) {
      if (f.state === "idle") f.x += (f.home - f.x) * Math.min(1, dt * 5);
      const A = f.anim;
      A.wind = Math.max(0, A.wind - dt * 4); A.strike = Math.max(0, A.strike - dt * 3.5); A.breath = 0;
      A.ox += -A.ox * Math.min(1, dt * 8); A.oy += -A.oy * Math.min(1, dt * 8);
      if (f.cls.kind === "rig") {
        const g = f.guard, frozen = f.statuses.some((s) => s.type === "freeze");
        if (f.hurt > 0) f.pose = { ...g, crouch: (g.crouch ?? 0) + 3, lean: -5, hy: -1 };
        else {
          const up = frozen ? 0 : Math.floor(f.age * 2.6) & 1;
          f.pose = up ? { ...g, crouch: (g.crouch ?? 0) + 1, fy: g.fy + 1, by: g.by + 1 } : g;
        }
      }
    }
    f.anim.hurt = clamp(f.hurt / 0.25);
    const q = f.cls.kind === "rig" ? f.pose : null;
    f.px = f.x + f.kx + f.dir * (q?.x ?? 0) + f.anim.ox;
    f.py = f.y + (q?.y ?? 0) + f.anim.oy;
    // cloth trails behind movement and leans with the wind
    const vx = (f.px - f.lastX) / Math.max(dt, 1e-4);
    f.lastX = f.px;
    f.sway += (clamp((vx * f.dir) / 160 - (this.env.wind * f.dir) / 240, -1, 1.6) - f.sway) * Math.min(1, dt * 6);
  }

  /** Who acts next, and bringing in whoever replaces the fallen. */
  direct(dt) {
    // nobody is ever missing for long: if a side stands empty with no one on the way, someone comes
    for (const side of ["hero", "horde"]) if (!this.fighters[side] && !this.pending[side]) this.spawn(side);
    if (this.rift) {
      if (this.action || this.rift.phase !== 'fight') return;
      const ready = this.both().filter(f => f.state === 'idle' && f.stun <= 0 && (f.cooldown -= dt) <= 0);
      const f = ready.find(f => f !== this.lastActor) ?? ready[0];
      if (f) this.startAction(f, this.rift.target(f));
      return;
    }
    const a = this.fighters.hero, b = this.fighters.horde;
    if (!a || !b || this.action) return;
    if (a.state !== "idle" || b.state !== "idle") return;
    // the opening stand-off: the first two to take the field face each other for a moment before the first blow
    const wait = this.standoff > 0 && (this.standoff -= dt) > 0;
    let pick = null;
    for (const f of [a, b]) {
      if (f.stun > 0) continue;
      f.cooldown -= dt;
      if (f.cooldown <= 0 && (!pick || f.cooldown < pick.cooldown || (f.cooldown === pick.cooldown && f !== this.lastActor))) pick = f;
    }
    if (pick && !wait) this.startAction(pick, pick === a ? b : a);
  }

  chooseMove(f, d) {
    const room = this.view.half - 12;
    let total = 0;
    const list = [];
    for (const [id, weight] of f.cls.moves) {
      const m = MOVES[id];
      let w = weight;
      if (m.id === "heal") w = f.heals > 0 && f.hp < f.maxHp * 0.55 ? weight * (f.hp < f.maxHp * 0.3 ? 4 : 1.6) : 0;
      if (m.id === "rage" && (f.rage > 0 || f.hp > f.maxHp * 0.8)) w = 0;
      if (m.kind === "melee" && Math.abs(d.x - f.dir * m.reach) > room) {
        // no floor to stand at its full reach: only a move that can shorten its run (a dash) may still be chosen
        const dist = Math.abs(d.x - clamp(d.x - f.dir * m.reach, -room, room));
        if (!(m.shortest <= dist)) w = 0;
      }
      if (id === f.lastMove) w *= 0.25;
      if (w > 0) { list.push([m, w]); total += w; }
    }
    if (!list.length) return MOVES[f.cls.moves[0][0]];
    let roll = this.rng.next() * total;
    for (const [m, w] of list) if ((roll -= w) <= 0) return m;
    return list[list.length - 1][0];
  }

  startAction(att, def) {
    const move = this.chooseMove(att, def), room = this.view.half - 12;
    const standX = move.kind === "melee" ? clamp(def.x - att.dir * move.reach, -room, room) : att.home;
    const plan = move.plan({ dist: Math.abs(def.x - standX), tcy: def.cls.cy, acy: att.cls.cy });
    const t0 = Math.min(plan.poses?.[0]?.[0] ?? 0, plan.t0 ?? 0, ...plan.cues.map((c) => c.t)) - 0.02;
    const d = Math.abs(standX - att.x);
    this.action = {
      att, def, move, plan, phase: d > 2 ? "approach" : "act", t: 0, dur: clamp(d / 250, 0.16, 0.42), x0: att.x, x1: standX,
      clock: t0, t0, hitI: 0, started: plan.cues.map(() => false), live: [], dodged: null, blocked: null, dealt: 0,
    };
    att.state = "act";
    this.standoff = 0;
    att.lastMove = move.id;
    this.lastActor = att;
    this.emit("move", { side: att.side, move: move.id, name: move.name, element: move.element, kind: move.kind, cls: att.cls.id });
  }

  updateAction(dt) {
    const A = this.action;
    if (!A) return;
    const f = A.att, rig = f.cls.kind === "rig", g = f.guard;
    if (f.dead) return this.endAction();
    if (A.phase === "approach" || A.phase === "retreat") {
      A.t += dt;
      const u = clamp(A.t / A.dur), e = u * u * (3 - 2 * u), fwd = (A.x1 - A.x0) * f.dir > 0;
      f.x = lerp(A.x0, A.x1, e);
      const hop = Math.sin(u * Math.PI);
      if (rig) f.pose = fwd ? { ...g, crouch: (g.crouch ?? 0) + 2, lean: 6, ffx: 12, fbx: -11, toeB: true, y: -hop * 3 } : { ...g, crouch: 1, lean: -3, ffx: 6, ffy: -4 - hop * 5, fbx: -6, fby: -4 - hop * 4, y: -hop * 9 };
      else f.anim.oy = f.cls.flying ? -hop * 4 : -hop * (f.cls.kind === "beast" ? 5 : 9);
      if (u >= 1) {
        if (A.phase === "retreat") return this.endAction();
        A.phase = "act";
        if (!rig) f.anim.oy = 0;
      }
      return;
    }
    // the act itself: the pixelfx timeline
    A.clock += dt;
    const t = A.clock, plan = A.plan;
    if (rig && plan.poses) f.pose = this.dress(f.cls, poseAt(plan.poses, t));
    else if (!rig) {
      // critters and beasts: draw back, lunge on the first blow, settle
      const first = plan.hits.find((h) => !h.self)?.t ?? 0, an = f.anim;
      an.wind = t < first ? clamp((t - A.t0) / Math.max(0.1, first - A.t0)) : 0;
      an.strike = t >= first ? clamp(1 - (t - first) / 0.45) : 0;
      an.breath = plan.cues.some((c) => c.until && t >= c.t && t <= c.until) ? 1 : 0;
      const reachIn = A.move.anim === "lunge" ? 10 : 3;
      an.ox = f.dir * (an.strike * reachIn - an.wind * 4);
      an.oy = A.move.anim === "lunge" && !f.cls.flying && f.cls.kind === "critter" ? -Math.sin(an.wind * Math.PI) * 6 : 0;
    }
    plan.cues.forEach((c, i) => {
      if (!A.started[i] && t >= c.t) {
        A.started[i] = true;
        this.startCue(A, c);
      }
    });
    for (const e of A.live) if (e.cue.move && !e.gone) this.placeCue(A, e);
    // a move that draws the attacker's body itself (a blink) says how much of the real one shows meanwhile
    for (const e of A.live) if (e.cue.body && !e.gone && (e.until === undefined || this.battleTime < e.until)) f.fxAlpha *= actorAlphaOf(e.mod, Math.min(e.inst.t, e.mod.meta.duration), e.inst.options);
    while (A.hitI < plan.hits.length && plan.hits[A.hitI].t <= t) {
      this.resolveHit(A, plan.hits[A.hitI++]);
      if (this.action !== A) return; // a phase change retired this timeline during the hit
    }
    if (t >= plan.busy && A.hitI >= plan.hits.length) {
      // the body may have walked during the act (a combo steps forward): keep it where it ended up
      if (rig) { f.x += f.dir * (f.pose.x ?? 0); f.y = 0; f.pose = g; }
      const back = Math.abs(f.home - f.x);
      if (back > 2) Object.assign(A, { phase: "retreat", t: 0, dur: clamp(back / 240, 0.18, 0.46), x0: f.x, x1: f.home });
      else this.endAction();
    }
  }
  endAction() {
    const A = this.action;
    if (!A) return;
    const f = A.att;
    this.action = null;
    if (f.dead) return;
    f.state = "idle";
    f.pose = f.guard;
    f.cooldown = this.rng.range(0.55, 1.0) * f.cls.spd * (f.statuses.some((s) => s.type === "rage") ? 0.7 : 1);
    const other = this.fighters[f.side === "hero" ? "horde" : "hero"];
    if (other && other.cooldown < 0.2) other.cooldown = this.rng.range(0.15, 0.4);
  }

  // where a cue's effect belongs right now
  cuePos(A, c) {
    const { att, def } = A, dir = att.dir;
    if (c.move) {
      const m = c.move, rig = att.cls.kind === "rig";
      let u = clamp((A.clock - c.t) / m.fly);
      if (m.ease && m.ease !== 1) u = Math.pow(u, m.ease);
      const x0 = rig ? m.x0 : att.cls.half + 2, y0 = rig ? m.y0 : att.cls.cy;
      return [A.x1 + dir * lerp(x0, m.x1, u), lerp(y0, m.y1, u)];
    }
    if (c.at === "self") {
      const mouth = c.dy !== undefined && att.cls.kind === "beast" && att.cls.beast === "drake" ? [30, -31] : null;
      return [att.x + dir * (mouth ? mouth[0] : c.dx ?? 0), mouth ? mouth[1] : c.dy ?? 0];
    }
    const tx = def.dead ? A.lastTx ?? def.x : (A.lastTx = def.x);
    return [tx + dir * (c.dx ?? 0), (c.at === "body" ? def.cls.cy : 0) + (c.dy ?? 0)];
  }
  placeCue(A, e) {
    const [x, y] = this.cuePos(A, e.cue);
    e.inst.options.x = x;
    e.inst.options.y = y;
  }
  startCue(A, c) {
    const mod = fxModule(c.fx), [x, y] = this.cuePos(A, c), who = c.at === "self" ? A.att : A.def;
    const opts = { ...(c.opts ?? {}), flip: A.att.dir < 0 };
    // effects that are painted on a body get this fighter's own body, not pixelfx's grey stand-in
    if (c.actor || mod.act?.onBody) {
      if (who.side === 'rift') return; // neutral silhouettes have no humanoid costume overlay
      opts.actor = actorFor(who); opts.flip = who.dir < 0;
    }
    const e = this.addFx(c.fx, x, y, opts, { until: c.until === undefined ? undefined : this.battleTime + (c.until - A.clock), cut: c.move ? "now" : "fade", cue: c });
    if (e) A.live.push(e);
  }

  /** A hit key of the running move comes due. */
  resolveHit(A, h) {
    const { att, def, move } = A, k = this.settings.hitStop === false ? 0 : 1;
    if (h.stop) this.freeze = Math.max(this.freeze, h.stop * k);
    if (h.shake) this.addShake(h.amp ?? 2, h.shake);
    if (h.self) {
      if (h.heal && !att.dead) {
        const n = Math.round(att.maxHp * h.heal);
        att.hp = Math.min(att.maxHp, att.hp + n);
        att.heals--;
        this.text(att, "+" + n, "heal");
        this.emit("heal", { side: att.side });
      }
      if (h.buff === "rage") { this.addStatus(att, "rage"); att.rage = 2; }
      if (h.blast) this.blast({ ...h.blast, x: att.x + att.dir * (h.blast.dx ?? 0), y: -2, by: att });
      return;
    }
    const neutral = def.side === 'rift';
    if (def.dead || (neutral ? this.rift?.phase !== 'fight' : this.fighters[def.side] !== def)) {
      if (h.blast) this.blast({ ...h.blast, x: A.lastTx ?? def.x, y: -2, by: att });
      return;
    }
    // one roll a move: the defender slips it, or catches it on steel
    if (A.dodged === null) {
      const helpless = def.stun > 0 || def.state !== "idle";
      A.dodged = !helpless && move.pow < 1.9 && this.rng.chance(def.cls.dodge);
      A.blocked = !A.dodged && !helpless && this.rng.chance(def.cls.block);
      if (A.dodged) {
        def.kv -= def.dir * 150;
        this.text(def, "MISS", "miss");
        this.stats.dodges++;
        this.emit("miss", { side: def.side });
      } else if (A.blocked) {
        const steel = ["sword", "greatsword", "hammer", "scythe", "spear"].includes(def.cls.guard);
        if (steel) this.addFx("impacts/parry", def.x + def.dir * 10, 0, { height: 24, flip: def.dir < 0 });
        else this.addFx("impacts/shield-block", def.x, 0, { flip: def.dir < 0, actor: actorFor(def) });
        this.text(def, "BLOCK", "block");
        this.stats.blocks++;
        this.emit("block", { side: def.side });
      }
    }
    if (!A.dodged) {
      const crit = !A.blocked && this.rng.chance(0.11);
      let dmg = att.cls.atk * move.pow * h.w * this.rng.range(0.86, 1.14);
      if (crit) dmg *= 1.7;
      if (A.blocked) dmg *= 0.3;
      if (att.rage > 0) dmg *= 1.35;
      for (const s of def.statuses) dmg *= STATUS[s.type].weak ?? 1;
      dmg = Math.max(1, Math.round(dmg));
      if (neutral) dmg = this.rift.hit(this, def, dmg, move.element);
      A.dealt += dmg;
      this.stats.hits++;
      if (crit) this.stats.crits++;
      if (crit) this.addFx("impacts/crit-hit", def.x - att.dir * 8, 0, { height: -def.cls.cy, flip: att.dir < 0 });
      if (!neutral) this.damage(def, dmg, { skin: h.skin, by: att, crit, push: (h.stop ?? 0.05) * 900 + 60 });
      this.emit(crit ? "crit" : "hit", { side: def.side, dmg, element: move.element, heavy: (h.stop ?? 0) >= 0.14, x: def.x, y: def.cls.cy, move: move.id });
      if (move.heal && !att.dead && move.kind !== "self") {
        const n = Math.max(1, Math.round(dmg * move.heal));
        att.hp = Math.min(att.maxHp, att.hp + n);
        this.text(att, "+" + n, "heal");
      }
      if (!neutral && h.status && !def.dead && !A.blocked && this.rng.chance(h.status.chance ?? 1)) this.addStatus(def, h.status.type);
    }
    if (h.blast) this.blast({ ...h.blast, x: h.blast.at === "self" ? att.x : def.x, y: -2, by: att });
    // the last blow of the move spends a charge of rage
    if (att.rage > 0 && A.hitI >= A.plan.hits.length) att.rage--;
  }

  /** Take hit points off a fighter: the flash, the flinch, the number, and death when they run out. */
  damage(f, n, o = {}) {
    if (f.dead) return;
    f.hp -= n;
    f.flash = 0.07;
    f.hurt = o.quiet ? Math.max(f.hurt, 0.12) : 0.3;
    if (o.skin) { f.skin = o.skin; f.skinT = 0.5; }
    if (o.push) f.kv -= f.dir * o.push;
    this.text(f, (o.crit ? "" : "-") + n + (o.crit ? "!" : ""), o.crit ? "crit" : null);
    if (f.hp <= 0) this.kill(f, o.by ?? null);
  }
  text(f, str, style) {
    const opts = { text: str };
    if (style && TEXT_PAL[style]) opts.palette = TEXT_PAL[style];
    this.addFx("ui/damage-number", f.x + this.rng.range(-5, 3), f.cls.top + 14, opts, { ui: true });
  }
  addStatus(f, type) {
    const S = STATUS[type], had = f.statuses.find((s) => s.type === type);
    if (had) { had.time = S.time; return; }
    if (f.statuses.length >= 3) return;
    // how it is shown: the showcase deals any effect that means the same thing (the battle's own when it is switched off)
    const look = this.flair.statusFx(type, S.fx), e = this.addFx(look, f.x, 0, { flip: f.dir < 0, actor: actorFor(f) }, { follow: f, loop: true, keep: true });
    f.statuses.push({ type, time: S.time, next: S.tick ?? 0, inst: e?.inst ?? null, mod: e?.mod ?? looped(fxModule(look)) });
    if (S.stun) f.stun = Math.max(f.stun, S.time);
    this.emit("status", { side: f.side, status: type });
  }

  kill(f, by) {
    f.dead = true;
    f.hp = 0;
    f.state = "dead";
    for (const s of f.statuses) s.inst?.stop();
    f.statuses.length = 0;
    f.aura?.inst.stop();
    const side = f.side, rig = f.cls.kind === "rig", away = by ? by.dir : -f.dir;
    // the body: cut out as it stands, thrown back, left where it lands
    const whole = snapshot(f), sp = rig ? snapshot(f, this.dress(f.cls, LIMP)) : whole, flip = f.dir < 0;
    const cx = f.px + (flip ? -1 : 1) * (sp.w / 2 - sp.ax), cy = f.py + (sp.h / 2 - sp.ay);
    const body = this.bodies.add({
      sprite: sp, x: cx, y: cy - 2, vx: away * this.rng.range(80, 150), vy: -this.rng.range(210, 290), va: away * this.rng.range(3.5, 7), flip,
      kind: "corpse", side, lie: Math.PI / 2, tag: { name: f.cls.name, tier: f.cls.tier },
    });
    const pile = this.corpses[side];
    pile.push(body);
    // the pile is bounded: the oldest body sinks away to make room
    while (pile.length > LIMITS.corpsesPerSide) { const old = pile.shift(); old.life = 1.6; old.fade = 1.6; }
    if (rig) this.addFx("spawn/soul-rise", f.px, 0, { flip, actor: { ...actorFor(f) }, ...(side === "horde" ? { palette: PAL.shadow } : {}) });
    else this.addFx("spawn/poof", f.px, f.cls.cy + 8, {});
    this.debris.light(f.px, f.cls.cy, 46, side === "hero" ? "#fff09a" : "#c684ff", 0.7, 0.5);
    this.fighters[side] = null;
    this.stats[side === "hero" ? "heroFalls" : "hordeFalls"]++;
    if (f.cls.tier === "king") {
      this.stats.kings++;
      this.banner = { title: "THE DEMON KING FALLS", sub: "...AND THE HORDE GATHERS AGAIN", t: 0, dur: 4.5, tier: "victory" };
    }
    this.addShake(3, 0.3);
    this.emit("death", { side, tier: f.cls.tier, name: f.cls.name, x: f.px, cls: f.cls.id });
    if (side === 'horde') this.emit('voice', { side, cls: f.cls.id, x: f.px, dying: true });
    // an ally steps in on the same field; whoever is still standing keeps the hit points they have left. A death moves
    // nothing else: no change of battlefield, no cross-fade, no screen transition. Only every tenth round opens a gate.
    this.pending[side] = true;
    if (this.rift) this.stats.allyFalls++;
    else if (++this.stats.rounds % 10 === 0) this.openRift();
    this.after(RESPAWN, () => { if (!this.fighters[side]) this.spawn(side); }, true);
  }

  // ---------------------------------------------------------------- the gate
  /**
   * The sovereign who answers the next gate. Every one of them comes once before any returns (a seeded shuffle of them
   * all, dealt out and reshuffled), and never the one that was just sealed away.
   */
  nextLord() {
    const L = this.lords;
    if (L.forced.length) return L.forced.shift();
    if (!L.deck.length) {
      const deck = L.deck = LORDS.map(l => l.kind);
      for (let i = deck.length - 1; i > 0; i--) { const j = L.rng.int(0, i); [deck[i], deck[j]] = [deck[j], deck[i]]; }
      if (deck.length > 1 && deck[deck.length - 1] === this.lastBoss) [deck[0], deck[deck.length - 1]] = [deck[deck.length - 1], deck[0]];
    }
    return L.deck.pop();
  }
  /** A gate opens: the duel stops where it is, and both sides turn on whoever comes through (kind: default the deck's next). */
  openRift(kind = this.nextLord()) {
    this.endAction(); this.banner = null; this.rotateQueued = null;
    for (const ally of this.both()) {
      for (const s of ally.statuses) s.inst?.stop();
      ally.statuses.length = 0; ally.stun = ally.rage = 0;
    }
    this.rift = new Rift(this, this.lastBoss, kind); this.lastBoss = this.rift.boss.kind;
    this.setView(this.view.w, this.view.h); this.emit('riftOpen', {kind:this.lastBoss});
    return this.rift;
  }

  // ---------------------------------------------------------------- effects
  /**
   * Start a pixelfx effect in the world. o: { follow (a fighter to stay on), until (battle time to end at), cut ("now"
   * or "fade"), ui (drawn over everything), layer ("behind": wholly behind the fighters), keep (never dropped for room) }.
   */
  addFx(id, x, y, opts = {}, o = {}) {
    if (this.fx.length >= LIMITS.fx) {
      // the showcase gives way first: one of its extras goes before anything the battle itself is showing
      let i = this.fx.findIndex((e) => e.extra);
      if (i < 0) i = this.fx.findIndex((e) => !e.keep);
      if (i < 0) return null;
      this.fx[i].gone = true;
      this.fx.splice(i, 1);
    }
    const mod = o.loop ? looped(fxModule(id)) : fxModule(id);
    const e = { id, mod, inst: createFx(mod, { seed: this.rng.int(1, 99999), ...opts, x, y }), gone: false, ...o };
    this.fx.push(e);
    return e;
  }
  updateFx(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const e = this.fx[i];
      if (e.follow) {
        if (e.follow.dead) e.inst.stop();
        else { e.inst.options.x = e.follow.px; e.inst.options.y = e.inst.options.y ?? 0; }
      }
      e.inst.update(dt);
      let done = e.inst.done();
      if (e.until !== undefined && this.battleTime >= e.until) {
        if (e.cut === "now") done = true;
        else e.inst.stop();
      }
      if (done) { e.gone = true; this.fx.splice(i, 1); }
    }
  }

  // ---------------------------------------------------------------- blasts, props, debris
  /**
   * An explosion's consequences (the picture of it is a pixelfx effect; this is the physics): props within reach are
   * hurt, bent and maybe set alight, loose debris and bodies are thrown, the ground is scarred and throws up dirt.
   * b: { x, y, r, p (power), kind, pull, props (false: leave scenery alone: a spell inside a sovereign's arena, where
   * the field's props are not there to be hit), scar (false: no mark or thrown dirt) }.
   */
  blast(b) {
    const { x, r, p: power, kind } = b, y = b.y ?? 0;
    this.stats.blasts++;
    if (b.props !== false) for (const prop of this.scene.props) {
      if (prop.state === 2 || prop.grow < 0.6 || prop.fuse) continue;
      const K = prop.K, dx = prop.x - x, dy = prop.y - K.h * 0.4 - y, d = Math.max(0, Math.hypot(dx, dy * 0.6) - K.half * 0.6);
      if (d >= r) continue;
      this.hurtProp(prop, power * Math.pow(1 - d / r, 0.8) * (kind === "wind" ? 0.4 : 1), x, kind);
    }
    this.debris.impulse(x, y, r * 1.15, power, !!b.pull);
    this.bodies.impulse(x, y, r, power, !!b.pull);
    this.precip.impulse(x, y - 10, r, power);
    this.debris.light(x, y - 12, r * 1.5, BLAST_LIGHT[kind] ?? "#ffffff", 0.55, 0.35);
    if (power >= 12 && kind !== "wind" && kind !== "holy" && b.scar !== false) {
      const scar = kind === "ice" ? "frost" : kind === "earth" || kind === "water" ? "crater" : kind === "acid" ? "acid" : "scorch";
      this.decals.push({ x, y: this.rng.range(1, 5), r: clamp(r * 0.42, 8, 34), kind: scar, life: 26, max: 26 });
      if (this.decals.length > LIMITS.decals) this.decals.shift();
      // the ground itself: clods and grit thrown up and out
      const mat = MATERIALS[GROUND_MAT[this.scene.ground] ?? "earth"];
      this.debris.burst(mat, x, 2, clamp(Math.round(power / 7), 2, 9), x, 8, clamp(power / 34, 0.6, 1.5), r * 0.3);
      const R = this.rng;
      for (let i = 0; i < clamp(power / 5, 3, 12); i++) this.debris.spawn(P.GRIT, x + R.range(-r, r) * 0.3, 1, R.range(-120, 120), -R.range(80, 260), R.range(0.8, 1.6), R.pick(mat.ramp.slice(1)), R.chance(0.3) ? 2 : 1);
    }
    this.emit("blast", { p: power, kind, x });
  }

  hurtProp(prop, dmg, bx, kind) {
    const K = prop.K, side = prop.x >= bx ? 1 : -1, R = this.rng;
    prop.hp -= dmg;
    prop.flash = 0.1;
    prop.shudder = 0.3;
    prop.bendV += side * dmg * (K.flex > 0 ? 2.2 : 0.7);
    const mat = MATERIALS[K.leafy ? "leaf" : K.mat];
    this.debris.burst(mat, prop.x, prop.y - K.h * 0.6, clamp(Math.round(dmg / 9), 1, 4), bx, 0, 0.7, K.half);
    if (kind === "fire" && K.burn > 0 && !prop.burning && R.chance(K.burn * clamp(dmg / 18, 0.35, 1)) && this.burningCount() < LIMITS.burning) prop.burning = R.range(4, 7) * (1 - this.env.wet * 0.5);
    if (prop.hp <= 0) this.breakProp(prop, bx, dmg);
    else if (prop.hp < K.hp * 0.5) prop.state = 1;
  }
  burningCount() {
    let n = 0;
    for (const p of this.scene.props) if (p.burning > 0) n++;
    return n;
  }

  breakProp(prop, bx, power) {
    const K = prop.K, R = this.rng, side = prop.x >= bx ? 1 : -1, mat = MATERIALS[K.mat], sc = this.scene;
    if (K.explodes && !prop.fuse) {
      // a powder barrel does not just break: it bulges, spits and goes up, and takes its neighbours with it
      prop.fuse = 0.8;
      prop.hp = 1;
      prop.hidden = true;
      this.addFx("explosions/barrel-explosion", prop.x, prop.y, {}, { layer: "behind" });
      this.after(0.8, () => {
        if (this.scene !== sc) return;
        prop.hidden = false;
        this.finishBreak(prop, bx, 30, K, mat, side);
        this.addShake(4, 0.45);
        this.blast({ x: prop.x, y: prop.y - 6, r: 66, p: 52, kind: "fire" });
      });
      return;
    }
    this.finishBreak(prop, bx, power, K, mat, side);
    void R;
  }
  finishBreak(prop, bx, power, K, mat, side) {
    const R = this.rng, was = propSprite(prop.kind, prop.seed, this.scene.look, prop.state === 1 ? 1 : 0);
    prop.state = 2;
    prop.hp = 0;
    prop.fuse = 0;
    prop.burnt = prop.burning > 0;
    prop.burning = Math.min(prop.burning, 1.2);
    prop.regrowIn = K.regrow * R.range(0.8, 1.3);
    prop.live?.stop();
    prop.live = null;
    this.stats.propsBroken++;
    const push = clamp(power / 30, 0.6, 1.6);
    if (K.fall === "topple" && was.ay > K.stump + 6) {
      // the part above the break keeps its shape and falls over, hinged where it snapped
      const piece = topPiece(was, K.stump);
      this.bodies.add({ sprite: piece, x: prop.x, y: prop.y - K.stump, mode: "pivot", a: side * 0.06, va: side * (0.5 + push * 0.7), px: piece.ax, py: piece.h, len: piece.h, kind: "piece", tag: { mat: K.mat, leafy: K.leafy, h: piece.h } });
      this.debris.burst(mat, prop.x, prop.y - K.stump, 4, bx, 0, push, 4);
    } else if (K.fall === "scatter") this.debris.burst(MATERIALS[K.leafy ? "leaf" : K.mat], prop.x, prop.y - K.h * 0.5, 12, bx, 0, push, K.half);
    else this.debris.burst(mat, prop.x, prop.y - K.h * 0.5, clamp(Math.round(K.h / 2.4), 6, 13), bx, 0, push, K.half);
    if (K.brands) {
      // a fire kicked apart: burning brands arc away and start little fires where they land
      for (let i = 0; i < 6; i++) this.debris.spawn(P.BRAND, prop.x + R.range(-4, 4), prop.y - 8, R.range(-150, 150), -R.range(160, 300), 2.4);
      this.after(0.7, () => this.igniteNear(prop.x, 60));
    }
    for (let i = 0; i < 6; i++) this.debris.spawn(P.DUST, prop.x + R.range(-K.half, K.half), prop.y - R.range(0, 8), R.range(-50, 50), -R.range(10, 50), R.range(0.6, 1.3), mat.dust, R.range(4, 8));
    this.emit("break", { kind: prop.kind, mat: K.mat, x: prop.x });
  }
  igniteNear(x, r) {
    for (const p of this.scene.props)
      if (p.state < 2 && !p.burning && p.K.burn > 0 && Math.abs(p.x - x) < r && this.burningCount() < LIMITS.burning && this.rng.chance(p.K.burn * 0.5)) p.burning = this.rng.range(3.5, 6);
  }

  updateProps(dt) {
    const R = this.rng, raining = this.env.precip === "rain" ? this.env.rate : 0, regrow = this.settings.regrowth !== false && !this.transition;
    for (const p of this.scene.props) {
      const K = p.K;
      if (K.fx && p.state < 2 && p.live === undefined) p.live = createFx(fxModule(K.fx), { x: p.x, y: p.y, seed: p.seed });
      if (p.burning > 0) {
        // fire: flames climb it, smoke leans with the wind, rain puts it out sooner, and it eats hit points
        p.burning -= dt * (1 + raining * 1.5);
        const top = p.state === 2 ? K.stump : K.h;
        if (R.chance(dt * 26)) this.debris.spawn(P.FIRE, p.x + R.range(-K.half, K.half) * 0.7, p.y - R.range(2, top), R.range(-8, 8), -R.range(14, 40), R.range(0.3, 0.6), 0, R.range(1.6, 3.4), 0, R.chance(0.35) ? PF.SMOKES : 0);
        if (R.chance(dt * 3)) this.debris.spawn(P.EMBER, p.x + R.range(-K.half, K.half), p.y - top * R.next(), R.range(-20, 20), -R.range(30, 70), R.range(0.8, 1.8), hex("#ff8a2a"), 1);
        if (R.chance(dt * 4)) this.debris.light(p.x, p.y - top * 0.5, 34, "#ff8a2a", 0.3, 0.3);
        if (p.state < 2 && !p.fuse && (p.hp -= dt * 7) <= 0) this.breakProp(p, p.x - this.env.windDir, 12);
        else if (p.state < 2 && p.hp < K.hp * 0.5) p.state = 1;
        if (R.chance(dt * 0.25)) this.igniteNear(p.x, 30);
      }
      if (p.state === 2) {
        if (regrow && (p.regrowIn -= dt) <= 0) {
          // it grows back
          p.state = 0; p.hp = K.hp; p.grow = 0.04; p.burnt = false; p.burning = 0; p.live = undefined;
          this.stats.propsRegrown++;
          for (let i = 0; i < 5; i++) this.debris.spawn(P.DUST, p.x + R.range(-6, 6), p.y - 1, R.range(-30, 30), -R.range(8, 30), R.range(0.5, 1), MATERIALS[K.mat].dust, R.range(3, 5));
        }
      } else if (p.grow < 1) p.grow = Math.min(1, p.grow + dt / 2.6);
    }
  }

  // a body hit the floor
  thud(b, speed) {
    if (speed < 90) return;
    const R = this.rng;
    for (let i = 0; i < 4; i++) this.debris.spawn(P.DUST, b.x + R.range(-10, 10), b.y + b.under - 1, R.range(-50, 50), -R.range(6, 30), R.range(0.4, 0.9), "#b8a890", R.range(3, 6));
    if (speed > 200) this.addShake(1.5, 0.12);
    this.emit("thud", { x: b.x, p: speed / 100 });
  }
  // a felled trunk or pillar reached the ground: dust along its length, and it comes apart
  fallen(b, speed) {
    const R = this.rng, side = Math.sign(b.a) || 1, len = b.len, mat = MATERIALS[b.tag?.mat ?? "wood"];
    for (let i = 0; i < 8; i++) this.debris.spawn(P.DUST, b.x + side * R.range(0, len), b.y + R.range(-3, 1), side * R.range(0, 60), -R.range(8, 40), R.range(0.5, 1.2), mat.dust, R.range(4, 8));
    this.debris.burst(mat, b.x + side * len * 0.5, b.y - 2, 6, b.x, b.y, 0.6, len * 0.4);
    if (b.tag?.leafy) this.debris.burst(MATERIALS.leaf, b.x + side * len * 0.8, b.y - 4, 12, b.x, b.y + 20, 0.7, 12);
    this.addShake(clamp(speed * 0.5 + len / 30, 1, 3), 0.2);
    b.life = 3.2;
    b.fade = 1.2;
    this.emit("fall", { x: b.x, p: len / 20 });
  }
  /** The y a body's underside may rest on: the ground, or the bodies already lying there. */
  floorOf(b) {
    if (b.kind !== "corpse") return b.floor;
    let n = 0;
    for (const c of this.corpses[b.side]) {
      if (c === b) break; // only those that fell before it are underneath it
      if ((c.mode === "rest" || c.mode === "settle") && Math.abs(c.x - b.x) < (c.sprite.h + b.sprite.h) * 0.3) n++;
    }
    return 3 - Math.min(n, 5) * 7;
  }
  updateBodies(dt) {
    const edge = this.view.half - 8;
    for (const b of this.bodies.list) {
      if (b.kind !== "corpse") continue;
      b.shade = Math.min(0.36, b.age * 0.1);
      if (b.x < -edge) { b.x = -edge; b.vx = Math.abs(b.vx) * 0.3; } else if (b.x > edge) { b.x = edge; b.vx = -Math.abs(b.vx) * 0.3; }
      // what it lay on is gone: it drops
      if (b.mode === "rest" && (this.steps + (b.x | 0)) % 20 === 0 && b.y + b.under < this.floorOf(b) - 1.5) { b.mode = "free"; b.vy = 0; b.bounced = 2; }
    }
    for (const side of ["hero", "horde"]) this.corpses[side] = this.corpses[side].filter((b) => !b.gone);
    void dt;
  }

  // ---------------------------------------------------------------- the sky strikes
  lightning(strikes) {
    this.emit("thunder", { strikes });
    if (!strikes) return;
    const half = this.view.half - 20, near = this.scene.props.filter((p) => p.state < 2 && Math.abs(p.x) < half && Math.abs(p.x) > 70);
    this.strike(near.length && this.rng.chance(0.8) ? this.rng.pick(near).x : this.rng.range(-half, half));
  }
  /** A bolt comes down at x: pixelfx's lightning strike, and a blast when it lands. */
  strike(x) {
    this.stats.bolts++;
    this.addFx("lightning/lightning-strike", x, -3, {}, {});
    this.after(0.76, () => {
      this.env.flash = Math.max(this.env.flash, 0.8);
      this.addShake(3, 0.3);
      this.blast({ x, y: -3, r: 44, p: 38, kind: "shock" });
      this.igniteNear(x, 24);
    });
  }

  /** Counts of everything that could grow, for tests and the debug overlay. */
  census() {
    return {
      particles: this.debris.particleCount, bits: this.debris.bitCount, lights: this.debris.lights.list.length, blazes: this.debris.blazes.count,
      bodies: this.bodies.list.length, corpses: this.corpses.hero.length + this.corpses.horde.length, fx: this.fx.length, decals: this.decals.length,
      precip: this.precip.count, timers: this.timers.length, events: this.events.length, props: this.scene.props.length + (this.prevScene?.props.length ?? 0),
    };
  }
}
