// The showcase: every game event asks the registry for an effect of the right category and puts it in the world.
//
// It decorates the fight and never decides it. Everything it adds is marked `extra`, draws on random numbers of its
// own (never the battle's), makes no blast, hurts nothing and moves no one: with it switched off (settings.flair ===
// false) the same seed plays out the very same battle. What it adds is bounded (FLAIR_LIMITS), and an extra is the
// first thing dropped when the battle itself needs room for an effect (see World.addFx).
//
//   blows      a second technique from melee/moves on a physical hit, an impact on the hits that follow, an explosion
//              on a heavy one, a volley from projectiles when a shot is loosed;
//   spells     something of the spell's element gathers round the caster, something of it lands with the spell;
//   the fallen an explosion and a way of passing, loot where a monster fell, a word on the HUD;
//   the world  ambient creatures, lights at night, water in the wet, a pixelfx weather layer in the sky, a screen
//              transition when a gate opens or is sealed (never for a death), sci-fi furniture in a sovereign's arena.

import { Rng, clamp, createFx } from "../../../src/core/index.js";
import { fx as fxModule } from "./fxlib.js";
import { FxRegistry, SLOTS, categoryOf } from "./fxregistry.js";
import { LIMITS } from "./physics.js";
import { actorFor } from "../render/fighters.js";

/** extras: showcase effects alive at once (of LIMITS.fx); ambient: how many of those may be scenery; screens: whole-screen layers; jobs: things waiting to happen. */
export const FLAIR_LIMITS = { extras: 12, ambient: 4, screens: 3, jobs: 16 };
/** Which categories a move's element draws on. */
export const ELEMENT_CATEGORIES = { fire: ["fire"], ice: ["ice", "water"], shock: ["lightning"], holy: ["holy"], arcane: ["arcane"], shadow: ["shadow"], earth: ["nature"], poison: ["nature"], water: ["water"] };
const SKY = { rain: "weather.rain", storm: "weather.storm", hurricane: "weather.storm", snow: "weather.snow", blizzard: "weather.blizzard", fog: "weather.fog", windy: "weather.wind", sandstorm: "weather.haze", ashfall: "weather.haze", cloudy: "weather.cloud" };
const SKY_FADE = 0.5, SKY_STAY = 45; // a weather layer fades in and out at this rate (a second), and gives way to another after this long
// An effect that works out every one of its frames when it is created (the impact frame: eight full-screen masks,
// about a tenth of a second's work) must not be created at the moment of a blow. Such an entry is marked `shared`
// in the registry: the real thing is made once, the first time one is drawn, and every play after that is a thin
// instance with a clock of its own that sets the shared one's clock before it draws. This relies on the effect's
// update doing nothing but advance its clock, and on its drawing everything in draw(), which is why it is asked for
// entry by entry and not assumed. (The one real instance keeps the options of the first play: the same picture each time.)
const SHARED = new Map();
function sharedFx(id, mod) {
  let view = SHARED.get(id);
  if (!view) {
    let made = null, at = 0; // the one real instance, and where its clock stands
    const create = (o) => {
      let t = 0;
      return { update(dt) { t += dt; }, draw(p, tt, opts) { made ??= mod.create(o); made.update(t - at); at = t; made.draw(p, tt, opts); } };
    };
    SHARED.set(id, (view = { ...mod, create }));
  }
  return view;
}
const real = (f) => (f && f.side !== "rift" && f.cls?.kind ? f : null);
const great = (tier) => tier === "general" || tier === "king";
// words for the effects that carry them
const DRESS = {
  "ui/achievement": (c) => ({ title: c.title ?? "VICTORY", text: c.text ?? "FOE DEFEATED" }),
  "ui/quest-complete": (c) => ({ text: c.banner ?? "FOE VANQUISHED" }),
  "ui/combo-counter": (c) => ({ count: c.count ?? 3 }),
  "ui/health-bar-hit": (c) => ({ from: c.from ?? 0.8, to: c.to ?? 0.45 }),
  "ui/crit-number": (c) => ({ text: c.number ?? "99!" }),
  "ui/damage-number": (c) => ({ text: c.number ?? "-9" }),
};

export class Flair {
  constructor(world) {
    this.world = world;
    this.rng = new Rng((world.seed + 505) >>> 0 || 1);
    this.registry = new FxRegistry(new Rng((world.seed + 606) >>> 0 || 1));
    /** Whole-screen layers: { id, mod, inst, where ("back" | "over"), alpha, target, age, screen: true }. */
    this.screens = [];
    this.movers = []; // extras that travel: projectiles in flight, creatures crossing
    this.jobs = []; // { at (battle time), fn }
    this.last = { hero: null, horde: null }; // whoever stood on each side last (a death is announced after they are gone)
    this.act = null; this.hits = 0; this.loosed = false;
    this.cool = {};
    this.timers = { critter: 5, sparkle: 8, fixture: 10, wet: 4, rift: 2, sky: 1 };
  }
  get on() { return this.world.settings.flair !== false; }

  // ---------------------------------------------------------------- what the battle reports
  /** Every World.emit() passes through here. */
  event(type, d) {
    if (!this.on) return;
    const W = this.world, fighter = (side) => real(W.fighters[side] ?? this.last[side]);
    switch (type) {
      case "move": {
        if (d.side === "rift") { this.cast("charge", d.element, this.context(null, null, { x: 0, ax: 0 })); break; }
        const A = W.action;
        if (!A) break;
        this.act = A; this.hits = 0;
        this.loosed = !A.plan.cues.some((c) => c.move); // a move with something to loose gets its volley when it flies
        if (this.loosed && A.move.element !== "phys" && A.move.kind !== "self") this.cast("charge", A.move.element, this.context(A.att, A.def));
        break;
      }
      case "hit": case "crit": {
        const fromRift = String(d.move).startsWith("rift-"), A = W.action, att = !fromRift && A && A === this.act ? A.att : null;
        const victim = d.side === "rift" ? (att ? A.def : null) : fighter(d.side);
        const ctx = this.context(att, victim, { x: d.x, cy: d.y });
        if (fromRift) {
          // a sovereign's blow: its element, or the machinery of its realm
          if (this.cooled("rift", 0.5)) { if (this.rng.chance(0.4)) this.play("rift.hit", null, ctx); else this.cast("strike", d.element, ctx); }
        } else if (this.hits++ === 0) {
          if (d.element === "phys" || !ELEMENT_CATEGORIES[d.element]) this.play("attack", null, ctx); else this.cast("strike", d.element, ctx);
        } else if (this.cooled("impact", 0.25)) this.play("impact", null, ctx);
        if (type === "crit") {
          this.play("crit", null, ctx);
          if (victim) this.play("hud.crit", null, { ...ctx, to: clamp(victim.hp / victim.maxHp), from: clamp((victim.hp + (d.dmg ?? 0)) / victim.maxHp) });
        } else if (d.heavy) this.play("bighit", null, ctx);
        if (att && this.hits >= 3 && (this.hits - 3) % 2 === 0) this.play("hud.combo", null, { ...ctx, count: this.hits });
        break;
      }
      case "block": { const f = fighter(d.side); if (f) this.play("guard", null, this.context(W.action?.att, f)); break; }
      case "miss": { const f = fighter(d.side); if (f) this.play("dodge", null, this.context(W.action?.att, f)); break; }
      case "heal": { const f = fighter(d.side); if (f) this.play("heal", null, this.context(f, f, { x: f.px })); break; }
      case "spawn": {
        const f = real(W.fighters[d.side]), foe = fighter(d.side === "hero" ? "horde" : "hero");
        if (f) this.play("arrival", null, this.context(f, f, { x: f.px }));
        // whoever is already there takes notice; a general or the Demon King gets a count-in
        if (foe && !foe.dead) this.play("hud.alert", null, this.context(foe, foe, { x: foe.px, big: great(d.tier) }));
        break;
      }
      case "death": {
        const f = real(this.last[d.side]), winner = fighter(d.side === "hero" ? "horde" : "hero"), big = great(d.tier);
        const ctx = this.context(winner && !winner.dead ? winner : null, f, { x: d.x, big, dir: winner ? winner.dir : 1 });
        this.play("death.body", null, ctx);
        this.play("death.blast", null, ctx);
        if (d.side === "horde") {
          const name = String(d.name ?? "").toUpperCase();
          this.play("hud.victory", null, { ...ctx, text: name, banner: name ? name + " FALLS" : undefined });
          this.loot(d.x);
        } else this.play("hud.defeat", null, ctx);
        break;
      }
      // Screen transitions belong to the gate alone. A death, the replacement that follows and a change of
      // battlefield ("rotate") play none: the fallen get their death effects above, and the picture is left alone.
      case "riftOpen": this.play("scene"); this.play("hud.alert", null, this.context(null, null, { big: true })); break;
      case "riftClosed": this.play("scene"); this.play("hud.victory", null, this.context(fighter("hero"), null, { title: "RIFT SEALED", text: "THE DUEL RESUMES", banner: "RIFT SEALED" })); break;
      case "thud": if (d.p >= 2 && this.cooled("landing", 1)) this.play("landing", null, this.context(null, null, { x: d.x })); break;
      case "fall": if (this.cooled("landing", 1)) this.play("landing", null, this.context(null, null, { x: d.x })); break;
      case "blast": if (d.kind === "water" && this.cooled("water", 1)) this.play("strike.water", null, this.context(null, null, { x: d.x })); break;
      case "voice":
        // the sovereigns' minions: machinery where one forms, a burst where one falls
        if (d.side === "rift" && Number.isFinite(d.x)) this.play(d.dying ? "bighit" : "rift.arena", null, this.context(null, null, { x: d.x, lx: d.x, cy: -14 }));
        break;
    }
  }
  /** A spell of `element` begins ("charge") or lands ("strike"): one of the element's categories answers. */
  cast(phase, element, ctx) {
    const cats = (ELEMENT_CATEGORIES[element] ?? []).filter((c) => SLOTS[`${phase}.${c}`]);
    return cats.length ? this.play(`${phase}.${this.rng.pick(cats)}`, null, ctx) : null;
  }
  loot(x) {
    const e = this.play("sparkle", null, this.context(null, null, { lx: x }));
    // what was dropped is gathered up a moment later
    if (e && e.id !== "pickups/collect-burst" && Number.isFinite(e.until)) this.later(e.until - this.world.battleTime - 0.1, () => this.play("sparkle", "pickups/collect-burst", this.context(null, null, { lx: x })));
  }
  /** The look for a status the battle has just applied: any effect that means the same thing. */
  statusFx(type, fallback) {
    return (this.on && this.registry.pick("status." + type)) || fallback;
  }
  /** The effect a critical hit's number is shown with. */
  critText() {
    return (this.on && this.registry.pick("hud.number")) || "ui/damage-number";
  }
  cooled(key, secs) {
    const now = this.world.battleTime;
    if ((this.cool[key] ?? -1e9) > now) return false;
    this.cool[key] = now + secs;
    return true;
  }
  later(delay, fn) {
    if (this.jobs.length < FLAIR_LIMITS.jobs) this.jobs.push({ at: this.world.battleTime + Math.max(0, delay), fn });
  }

  // ---------------------------------------------------------------- placing an effect
  /** Where things are for a caster and a target (either may be missing): the numbers every placement works from. */
  context(caster = undefined, victim = undefined, extra = {}) {
    const W = this.world;
    if (caster === undefined && victim === undefined) { caster = W.fighters.hero ?? W.fighters.horde; victim = W.fighters.horde ?? W.fighters.hero; }
    const dir = extra.dir ?? caster?.dir ?? (victim?.dir ? -victim.dir : 1);
    const vx = victim ? victim.px ?? victim.x : undefined, cx = caster ? caster.px ?? caster.x : undefined;
    const x = extra.x ?? vx ?? (cx !== undefined ? cx + dir * 90 : 45), ax = extra.ax ?? (cx !== undefined && caster !== victim ? cx : x - dir * 90);
    const cy = extra.cy ?? victim?.cls?.cy ?? -20;
    return { x, cy, top: victim?.cls?.top ?? cy - 26, ax, ay: caster?.cls ? Math.min(-12, caster.cls.cy - 2) : -24, dir, dist: Math.abs(x - ax), ...extra, victim: real(victim), caster: real(caster) };
  }
  /** Can this placement be made here? */
  fits(spec, ctx) {
    if (spec.big && !ctx.big) return false;
    if (spec.at === "v" && !ctx.victim) return false;
    if (spec.at === "c" && !ctx.caster) return false;
    if (spec.season && !(ctx.green && spec.season.includes(ctx.season))) return false;
    return true;
  }
  count(flag = "extra") {
    let n = 0;
    for (const e of this.world.fx) if (e[flag]) n++;
    return n;
  }
  room(spec) {
    if (spec.at === "back" || spec.at === "over") return this.screens.length < FLAIR_LIMITS.screens && (spec.at === "back" || !this.screens.some((s) => s.where === "over"));
    if (this.world.fx.length >= LIMITS.fx || this.count() >= FLAIR_LIMITS.extras) return false;
    return !(spec.at === "lay" || spec.at === "amb") || this.count("ambient") < FLAIR_LIMITS.ambient;
  }
  /**
   * Play something from a slot: the registry's next choice that fits, or the effect named. Returns what was put in
   * the world (an entry of world.fx, or a screen layer), or null if the showcase is off, the slot has nothing that
   * fits here, or there is no room.
   */
  play(name, id = null, ctx = null) {
    const slot = SLOTS[name];
    if (!this.on || !slot) return null;
    ctx ??= this.context();
    if (id) {
      if (!slot.entries[id] || !this.room(slot.entries[id])) return null;
      this.registry.note(id);
    } else id = this.registry.pick(name, (i, spec) => this.fits(spec, ctx) && this.room(spec));
    return id ? this.put(id, slot.entries[id], ctx) : null;
  }
  put(id, spec, c) {
    // effects that draw words or numbers are never mirrored, whichever way their fighter faces
    const lettered = id.startsWith("ui/") || id === "explosions/cartoon-pow" || id === "scifi/scanner";
    const W = this.world, mod = fxModule(id), M = mod.meta, dir = c.dir, flip = dir < 0 && !lettered, dx = spec.dx ?? 0, dy = spec.dy ?? 0;
    if (spec.at === "back" || spec.at === "over") return this.screen(id, mod, spec);
    const opts = { ...(spec.opts ?? {}), ...(DRESS[id]?.(c) ?? {}), flip }, o = {};
    let x = c.x, y = 0, fly = null, body = null;
    switch (spec.at) {
      case "g": x = c.x + dir * dx; y = dy; break;
      case "gh": x = c.x - dir * 6; if ("height" in (M.options ?? {})) opts.height = clamp(-c.cy, 8, 44); break;
      case "b": y = c.cy + dy; break;
      case "top": x = spec.self ? c.ax : c.x; y = (spec.self ? c.ay - 26 : c.top) - 14; break;
      case "num": x = c.x - 2; y = c.top + 14; o.ui = true; break;
      case "sky": y = clamp(W.view.top + 52, -150, -70); break;
      case "s": x = c.ax + dir * dx; break;
      case "sb": x = c.ax - dir * (16 - dx); break;
      case "a": x = c.ax + dir * (8 + dx); if (spec.reach) opts.reach = clamp(c.dist + 12, 40, 190); break;
      case "h": x = c.ax + dir * 14; y = c.ay - 4; break;
      case "m": x = c.ax + dir * 18; opts.height = clamp(-c.ay, 10, 30); break;
      case "f": x = c.ax + dir * 20; y = c.ay; fly = { x1: c.x, y1: c.cy, T: clamp(c.dist / 420, 0.12, 0.5) }; break;
      case "t": x = c.x - dir * (mod.act?.target?.x ?? mod.act?.targets?.[0]?.x ?? 60); break;
      case "v": case "c": body = spec.at === "v" ? c.victim : c.caster; break;
      case "hud": x = spec.side ? -dir * Math.round(W.view.half * 0.45) : 0; y = W.view.top + 44 + dy; o.ui = true; break;
      case "lay": {
        x = c.lx;
        // somewhere on the field that is not under a fighter
        for (let n = 0; x === undefined || (n < 5 && W.both().some((f) => Math.abs(f.px - x) < 30)); n++) x = Math.round(this.rng.range(-W.view.half + 18, W.view.half - 18));
        y = -5 + dy; o.layer = "behind"; o.ambient = true;
        break;
      }
      case "amb": {
        const side = this.rng.sign(), speed = this.rng.range(9, 20);
        x = -side * (W.view.half + 24); y = spec.air ? Math.max(W.view.top + 26, this.rng.range(spec.air[0], spec.air[1])) : -26;
        opts.flip = side < 0; o.ambient = true; o.layer = "behind";
        fly = { vx: side * speed };
        break;
      }
    }
    if (body) {
      // drawn with the fighter's own picture, and staying on them while they live
      x = body.px; y = 0; opts.actor = actorFor(body); opts.flip = body.dir < 0;
      if (!body.dead) o.follow = body;
    }
    if (spec.layer) o.layer = spec.layer;
    if (spec.ui) o.ui = true;
    // loops stay a while; a long one-shot is cut off rather than left smoking for ever
    const dur = spec.dur ?? (fly?.T !== undefined ? fly.T : fly ? 60 : M.loop ? 1.5 : M.duration > 6 ? 6 : undefined);
    if (dur !== undefined) { o.until = W.battleTime + dur; o.cut = fly?.T !== undefined ? "now" : "fade"; }
    const e = { id, mod, inst: createFx(mod, { seed: this.rng.int(1, 99999), ...opts, x, y }), gone: false, extra: true, ...o };
    W.fx.push(e);
    if (fly) this.movers.push({ e, x0: x, y0: y, t: 0, ...fly });
    return e;
  }
  screen(id, mod, spec) {
    const over = spec.at === "over";
    const s = { id, mod, inst: createFx(spec.shared ? sharedFx(id, mod) : mod, { seed: this.rng.int(1, 99999), x: 0, y: 0 }), where: spec.at, alpha: over ? spec.alpha ?? 1 : 0, target: spec.alpha ?? (over ? 1 : 0.7), age: 0, screen: true };
    this.screens.push(s);
    return s;
  }

  // ---------------------------------------------------------------- time
  /** One step of the world clock (real seconds): the sky's layer, screen transitions, and the scenery's comings and goings. */
  step(h) {
    const W = this.world, env = W.env, T = this.timers, on = this.on;
    for (let i = this.screens.length - 1; i >= 0; i--) {
      const s = this.screens[i];
      s.inst.update(h); s.age += h;
      if (!on) s.target = 0;
      if (s.where === "back") s.alpha = clamp(s.alpha + clamp(s.target - s.alpha, -SKY_FADE * h, SKY_FADE * h));
      if (s.where === "over" ? !on || s.inst.done() : s.target === 0 && s.alpha <= 0) this.screens.splice(i, 1);
    }
    if (!on) return;
    if ((T.sky -= h) <= 0) {
      T.sky = 1;
      // the layer that suits the sky right now; one that no longer does, or has had its turn, fades out
      const want = SKY[env.weather] ?? (env.ambient.day < 0.3 ? "weather.night" : "weather.fair"), pool = SLOTS[want].entries;
      const ctx = { season: env.seasonName, green: !!env.biomeDef.seasonal };
      let up = null;
      for (const s of this.screens) {
        if (s.where !== "back" || s.target === 0) continue;
        const others = Object.keys(pool).some((id) => id !== s.id && this.fits(pool[id], ctx));
        if (!pool[s.id] || (s.age > SKY_STAY && others)) s.target = 0; else up = s;
      }
      if (!up && this.screens.filter((s) => s.where === "back").length < 2) this.play(want, null, ctx);
    }
    const night = env.ambient.day < 0.35, wet = (env.precip === "rain" && env.rate > 0.3) || env.wet > 0.25 || W.scene.biome === "coast" || W.scene.biome === "swamp";
    if ((T.critter -= h) <= 0) { T.critter = this.rng.range(8, 15); this.play("critter"); }
    if ((T.sparkle -= h) <= 0) { T.sparkle = this.rng.range(12, 22); this.play("sparkle", null, this.context(null, null, {})); }
    if ((T.fixture -= h) <= 0) { T.fixture = this.rng.range(14, 24); if (night && !W.rift) this.play("fixture", null, this.context(null, null, {})); }
    if ((T.wet -= h) <= 0) { T.wet = this.rng.range(7, 13); if (wet && !W.rift) this.play("wet", null, this.context(null, null, {})); }
    if ((T.rift -= h) <= 0) { T.rift = this.rng.range(4, 7); if (W.rift?.phase === "fight") this.play("rift.arena", null, this.context(null, null, {})); }
  }
  /** One step of the battle clock: who is on the field, shots being loosed, things in flight, things waiting. */
  battle(dt) {
    const W = this.world;
    for (const side of ["hero", "horde"]) if (W.fighters[side]) this.last[side] = W.fighters[side];
    if (!this.on) {
      // switched off: what is playing bows out
      for (const e of W.fx) if (e.extra) e.inst.stop();
      this.movers.length = this.jobs.length = 0;
      return;
    }
    // a shot leaves the hand: a volley goes with it
    const A = W.action;
    if (A && A === this.act && !this.loosed) {
      const i = A.plan.cues.findIndex((c) => c.move);
      if (i < 0 || A.started[i]) { this.loosed = true; if (i >= 0) this.play("ranged", null, this.context(A.att, A.def)); }
    }
    for (let i = this.jobs.length - 1; i >= 0; i--) if (this.jobs[i].at <= W.battleTime) this.jobs.splice(i, 1)[0].fn();
    const edge = W.view.half + 40;
    for (let i = this.movers.length - 1; i >= 0; i--) {
      const m = this.movers[i], o = m.e.inst.options;
      if (m.e.gone) { this.movers.splice(i, 1); continue; }
      m.t += dt;
      if (m.T !== undefined) { const u = clamp(m.t / m.T); o.x = m.x0 + (m.x1 - m.x0) * u; o.y = m.y0 + (m.y1 - m.y0) * u; }
      else {
        o.x = m.x0 + m.vx * m.t;
        // off the far side: gone
        if (Math.abs(o.x) > edge) { m.e.until = W.battleTime; m.e.cut = "now"; }
      }
    }
  }
}
export { categoryOf };
