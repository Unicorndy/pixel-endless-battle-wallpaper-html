// Moves: what a fighter can do, built from pixelfx effects and the acts they ship with.
//
// A move's plan(ctx) returns a timeline in the effect's own seconds (t = 0 is the effect's first frame, so the wind-up is
// negative), exactly as pixelfx acts are written:
//   poses  [[t, pose, how], ...]  the pixelfx pose track the rig plays (critters use `anim` instead)
//   cues   [{ fx, t, until, at, dx, dy, move, opts }]  effects to start: at "self" (the attacker's feet), "target" (the
//          floor under the defender) or "body" (the defender's middle); `move` flies it from the attacker to the defender
//   hits   [{ t, stop, shake, amp, w, skin, self, blast, status }]  when damage lands (w: its share of the move's damage),
//          how long everything freezes, how hard the screen shakes, what it leaves on the victim, and any blast
//   busy   when the attacker is free again (the effect may go on burning long after)
// Melee acts keep pixelfx's own spacing (`reach`: how far from the defender the attacker must stand); projectiles are
// retimed to whatever distance separates the fighters; casts land on the defender wherever it is.

import { PAL, READY, shiftKeys } from "../../../src/core/index.js";
import { fx } from "./fxlib.js";

const act = (id) => fx(id).act;
const lastOf = (a) => a[a.length - 1];

/** The damaging and self hits of a pixelfx act, with damage shares. Clean-up keys (skin: null) are dropped. */
function hitsOf(a, o = {}) {
  const list = (a.hits ?? []).filter((h) => h.skin !== null && (h.stop || Math.abs(h.push ?? 1.2) > 0.5)).map((h) => ({
    t: h.t, stop: h.stop ?? 0, shake: h.shake ?? 0, amp: h.amp ?? 0, self: h.target === false, skin: h.skin ?? o.skin, w: (h.stop ?? 0) + 0.05,
  }));
  const real = list.filter((h) => !h.self);
  const sum = real.reduce((s, h) => s + h.w, 0) || 1;
  for (const h of list) h.w = h.self ? 0 : h.w / sum;
  const last = lastOf(real);
  if (last) {
    if (o.blast) last.blast = o.blast;
    if (o.status) last.status = o.status;
  }
  if (o.selfBlast) (list.find((h) => h.self) ?? list[0]).blast = { ...o.selfBlast, at: "self" };
  return list;
}
const busyOf = (poses, hits, extra = 0.85) => Math.min(lastOf(poses)[0], (lastOf(hits)?.t ?? 0) + extra);

/** A pixelfx act played as it was written: the attacker stands `reach` px from the defender. */
function melee(id, name, fxId, o = {}) {
  const a = act(fxId), hits = hitsOf(a, o);
  const plan = { poses: a.poses, cues: [{ fx: fxId, t: 0, at: "self", opts: o.opts }], hits, busy: busyOf(a.poses, hits, o.recover) };
  return { id, name, kind: "melee", reach: o.reach ?? a.target?.x ?? a.targets?.[0]?.x ?? 60, pow: o.pow ?? 1, element: o.element ?? "phys", fxIds: [fxId], anim: o.anim ?? "lunge", plan: () => plan };
}

// keys at or after `from` move later by dt (a projectile that flies further lands later)
const retime = (keys, from, dt) => keys.map(([t, pose, how]) => [t >= from - 0.031 ? t + dt : t, pose, how]);
const trim = (keys, until) => {
  const out = keys.filter(([t]) => t <= until);
  return out.length >= 2 ? out : keys.slice(0, 2);
};

/**
 * A thrown or shot thing: s = { poses (a pixelfx move id), release, oldHit, from: [x, y], speed, charge, proj, impact,
 * hit, ease }. The projectile flies from the hand to the defender's middle, however far that is.
 */
function shot(id, name, s, o = {}) {
  const src = act(s.poses);
  const plan = (ctx) => {
    const reachX = Math.max(s.from[0] + 12, ctx.dist - 4), fly = Math.max(0.09, (reachX - s.from[0]) / s.speed), HIT = s.release + fly;
    const poses = trim(retime(src.poses, s.oldHit, HIT - s.oldHit), HIT + 0.75), ease = s.ease ?? 1;
    const cues = [];
    if (s.charge) cues.push({ fx: s.charge.fx, t: s.charge.t, until: s.release, at: "self", opts: s.charge.opts });
    if (s.muzzle) cues.push({ fx: s.muzzle.fx, t: s.release, at: "self", dx: s.from[0], opts: s.muzzle.opts });
    cues.push({ fx: s.proj.fx, t: s.release, until: HIT, at: "self", opts: s.proj.opts, move: { x0: s.from[0], y0: s.from[1], x1: reachX, y1: ctx.tcy, fly, ease } });
    for (const im of s.impact) cues.push({ fx: im.fx, t: HIT, at: im.at ?? "target", dx: im.dx ?? 0, dy: im.dy ?? 0, opts: im.opts });
    const hits = [{ t: HIT, stop: 0.12, shake: 0.2, amp: 2, w: 1, ...s.hit, blast: o.blast, status: o.status }];
    if (s.kick) hits.unshift({ t: s.release, self: true, w: 0, ...s.kick });
    return { poses, cues, hits, busy: HIT + (s.recover ?? 0.6) };
  };
  return { id, name, kind: "ranged", pow: o.pow ?? 1, element: o.element ?? "phys", fxIds: [...new Set([s.charge?.fx, s.muzzle?.fx, s.proj.fx, ...s.impact.map((i) => i.fx)].filter(Boolean))], anim: o.anim ?? "cast", plan };
}

/**
 * An effect that lands on the defender, driven by a borrowed pixelfx pose track: s = { poses (move id), poseHit (when
 * that track lets go), cues: [{ fx, lead (seconds the effect needs before it bites), at, ... }], hits (relative to the
 * release), until (cut the track here) }.
 */
function cast(id, name, s, o = {}) {
  const src = act(s.poses), T = s.poseHit;
  const cues = s.cues.map(({ lead = 0, delay = 0, dur, ...c }) => {
    const t = T - lead + delay;
    return { at: "target", ...c, t, until: dur === undefined ? undefined : t + dur };
  });
  const hits = s.hits.map((h) => ({ stop: 0.1, shake: 0.2, amp: 2, w: 1, ...h, t: T + (h.dt ?? 0) }));
  const real = hits.filter((h) => !h.self), sum = real.reduce((n, h) => n + h.w, 0) || 1;
  for (const h of hits) h.w = h.self ? 0 : h.w / sum;
  const last = lastOf(real);
  if (last) {
    if (o.blast) last.blast = o.blast;
    if (o.status) last.status = o.status;
  }
  const busy = (lastOf(hits)?.t ?? T) + (s.recover ?? 0.8), poses = trim(src.poses, busy + 0.4);
  const plan = { poses, cues, hits, busy };
  return { id, name, kind: s.kind ?? "ranged", reach: s.reach, pow: o.pow ?? 1, element: o.element ?? "arcane", fxIds: s.cues.map((c) => c.fx), anim: o.anim ?? "cast", ...(o.heal ? { heal: o.heal } : {}), plan: () => plan };
}

/** A critter's body blow: it lunges in and an impact effect pops on the defender. No pose track: critters are not rigs. */
function strike(id, name, fxId, o = {}) {
  const plan = {
    poses: null, t0: -(o.windup ?? 0.38), cues: [{ fx: fxId, t: 0, at: o.at ?? "body", dx: o.dx ?? -6, opts: o.opts }],
    hits: [{ t: 0.04, stop: o.stop ?? 0.08, shake: 0.14, amp: 2, w: 1, skin: o.skin, blast: o.blast, status: o.status }], busy: o.busy ?? 0.45,
  };
  return { id, name, kind: "melee", reach: o.reach ?? 34, pow: o.pow ?? 1, element: o.element ?? "phys", fxIds: [fxId], anim: "lunge", plan: () => plan };
}

/**
 * Several things thrown or fired one after another: s = { poses (the thrower's own keys: they are not retimed),
 * shots: [t, ...] (when each leaves the hand), from: [x, y], fly (seconds, for bullets) or speed (px/s), spread (px
 * between the heights they fly at), muzzle, proj, impact, hit (every hit), last (the final one), recover }.
 * Each flies from the hand to the defender, however far that is.
 */
function volley(id, name, s, o = {}) {
  const n = s.shots.length;
  const plan = (ctx) => {
    const reachX = Math.max(s.from[0] + 12, ctx.dist - 4), fly = s.fly ?? Math.max(0.09, (reachX - s.from[0]) / s.speed), cues = [], hits = [];
    s.shots.forEach((t, i) => {
      const dy = (s.spread ?? 0) * (i - (n - 1) / 2);
      if (s.muzzle) cues.push({ fx: s.muzzle.fx, t, at: "self", dx: s.muzzle.dx ?? s.from[0], opts: s.muzzle.opts });
      cues.push({ fx: s.proj.fx, t, until: t + fly, at: "self", opts: s.proj.opts, move: { x0: s.from[0], y0: s.from[1] + dy, x1: reachX, y1: ctx.tcy + dy, fly, ease: 1 } });
      for (const im of s.impact) cues.push({ fx: im.fx, t: t + fly, at: im.at ?? "target", dx: im.dx ?? 0, dy: im.dy, opts: im.opts });
      hits.push({ t: t + fly, stop: 0.04, shake: 0.1, amp: 1, w: 1 / n, ...s.hit, ...(i === n - 1 ? { ...s.last, blast: o.blast, status: o.status } : {}) });
    });
    return { poses: s.poses, cues, hits, busy: s.shots[n - 1] + fly + (s.recover ?? 0.55) };
  };
  return { id, name, kind: "ranged", pow: o.pow ?? 1, element: o.element ?? "phys", fxIds: [...new Set([s.muzzle?.fx, s.proj.fx, ...s.impact.map((i) => i.fx)].filter(Boolean))], anim: o.anim ?? "cast", plan };
}

// a pixelfx melee act's keys from time `from` on, carried `dx` px across the floor (and in this fighter's own weapons)
const carried = (keys, from, dx, extra) => keys.filter(([t]) => t >= from - 1e-6).map(([t, p, how]) => [t, { ...p, ...extra, x: (p.x ?? 0) + dx }, how]);

/**
 * A rush from wherever the attacker stands to `short` px in front of the defender, head down, and a butt as it
 * arrives. The run is pixelfx's dash (moves/dash-strike: the crouch, the blur of after-images) stretched to the real
 * distance; the attacker does not walk up first (kind "ranged": it starts from its mark), so it works on any screen.
 */
function charge(id, name, s, o = {}) {
  const a = act("moves/dash-strike"), AT = 116, HIT = lastOf(a.hits).t, LOW = a.poses[1][1], G = a.poses[0][1];
  const hits = [{ t: HIT, stop: 0.17, shake: 0.3, amp: 3, w: 1, blast: o.blast, status: o.status }];
  const plan = (ctx) => {
    const run = Math.max(4, ctx.dist - s.short), k = run / AT;
    const poses = [
      ...a.poses.filter(([t]) => t <= 0.14 + 1e-6).map(([t, p, how]) => [t, { ...p, x: (p.x ?? 0) * k }, how]),
      [HIT - 0.02, { ...LOW, x: run, crouch: 7, lean: 9, hy: 2, ghost: 1 }, "snap"],
      [HIT + 0.04, { ...LOW, x: run + 4, crouch: 1, lean: -5, hy: -2, fx: 6, fy: -30 }, "snap"],
      [HIT + 0.5, { ...LOW, x: run + 3, crouch: 3, lean: 2 }],
      [HIT + 0.9, { ...G, x: run + 2 }],
    ];
    const cues = s.cues.map((c) => ({ ...c, t: HIT + (c.dt ?? 0) }));
    return { poses, cues, hits, busy: HIT + (s.recover ?? 0.8) };
  };
  return { id, name, kind: "ranged", pow: o.pow ?? 1, element: o.element ?? "phys", fxIds: s.cues.map((c) => c.fx), anim: "lunge", plan };
}

/**
 * A leap or a glide across the field that ends in a pixelfx melee act, played where the attacker comes down. Like
 * charge(), it starts from the attacker's mark and covers whatever distance there is. s = { act, from (the first of
 * the act's keys to play), lift (px off the floor on the way), weapons (what the hands hold) }.
 */
function pounce(id, name, s, o = {}) {
  const a = act(s.act), hits = hitsOf(a, o), reach = a.target.x, T = s.from, G = { ...a.poses[0][1], x: 0 }, UP = a.poses[1][1];
  const plan = (ctx) => {
    const X = Math.max(0, ctx.dist - reach), strike = carried(a.poses, T, X), first = strike[0][1];
    const poses = [
      [T - 0.9, G], [T - 0.72, { ...G, crouch: 8, lean: 5 }],
      [T - 0.6, { ...UP, x: X * 0.12, y: -s.lift * 0.6, ffy: -4, fby: -3, ghost: 1 }, "out"],
      [T - 0.3, { ...UP, x: X * 0.6, y: -s.lift, ffy: -6, fby: -5, lean: 6, ghost: 1 }],
      [T - 0.04, { ...first, y: -3, ghost: 1 }, "in"],
      ...strike,
    ];
    return { poses, cues: [{ fx: s.act, t: 0, at: "self", dx: X, opts: s.opts }], hits, busy: busyOf(a.poses, hits, s.recover) };
  };
  return { id, name, kind: "ranged", pow: o.pow ?? 1, element: o.element ?? "phys", fxIds: [s.act], anim: "lunge", plan };
}

/**
 * Vanish, cross the field unseen and strike from where the body reappears: pixelfx's blink-out and blink-in round a
 * melee act. The two blink effects draw the body themselves and say when the real one is hidden (their actorAlpha):
 * World.updateAction obeys that for cues marked `body`. kind "ranged": there is no walk-up, the blink is the approach.
 * s = { act, from (the first of the act's keys to play: the cocked moment before the blow), inside (px nearer than the
 * act's own reach that the body reappears: it steps out of the dark already inside the foe's guard), palette, opts }.
 */
function blink(id, name, s, o = {}) {
  const a = act(s.act), hits = hitsOf(a, o), reach = a.target.x - (s.inside ?? 0), T = s.from, G = { ...a.poses[0][1], x: 0 }, GATHER = act("arcane/blink-out").poses[1][1];
  // blink-out hides the body 0.32 s in; blink-in gives it back 0.48 s in
  const HIDE = 0.32, ARRIVE = 0.48, tIn = T - 0.02 - ARRIVE, tOut = tIn - HIDE - 0.06, hold = { weapon: G.weapon, sa: G.sa, offWeapon: G.offWeapon, sb: G.sb };
  const plan = (ctx) => {
    const X = Math.max(0, ctx.dist - reach), strike = carried(a.poses, T, X);
    const poses = [[tOut - 0.3, G], [tOut - 0.04, G], [tOut + 0.24, { ...GATHER, ...hold, x: 0 }], [tOut + HIDE + 0.03, strike[0][1], "snap"], ...strike];
    const cues = [
      { fx: "arcane/blink-out", t: tOut, until: tIn + ARRIVE, at: "self", body: true, opts: { palette: s.palette } },
      { fx: "arcane/blink-in", t: tIn, at: "self", dx: X + (strike[0][1].x - X), body: true, opts: { palette: s.palette } },
      { fx: s.act, t: 0, at: "self", dx: X, opts: s.opts },
    ];
    return { poses, cues, hits, busy: busyOf(a.poses, hits, s.recover) };
  };
  return { id, name, kind: "ranged", pow: o.pow ?? 1, element: o.element ?? "shadow", fxIds: ["arcane/blink-out", "arcane/blink-in", s.act], anim: "lunge", plan };
}

/**
 * pixelfx's dash covers a fixed stretch of floor (116 px, pulling up 60 px short of the defender). On a screen too
 * narrow to stand that far back the run is shortened to the floor there is: the keys are scaled, and the slash and the
 * blow slide back with them, so the blade still arrives at the defender. With room to spare it is the act as written.
 * `shortest` is the least distance it can be used from (World.chooseMove).
 */
function dash(id, name, o = {}) {
  const m = melee(id, name, "moves/dash-strike", o), full = m.plan(), AT = 116, LEAST = 40;
  const plan = (ctx) => {
    const cut = m.reach - (ctx?.dist ?? m.reach);
    if (!(cut > 0.5)) return full;
    const k = Math.max(LEAST, AT - cut) / AT;
    return { ...full, poses: full.poses.map(([t, p, how]) => [t, { ...p, x: (p.x ?? 0) * k }, how]), cues: full.cues.map((c) => ({ ...c, dx: -AT * (1 - k) })) };
  };
  return { ...m, shortest: m.reach - AT + LEAST, plan };
}

// the pose tracks casts borrow, and when each lets go
const SMITE = { poses: "moves/holy-smite", poseHit: 0.47 }, CALL = { poses: "moves/lightning-call", poseHit: 0.76 };
const CHANT = { poses: "moves/meteor-call", poseHit: 1.52 }, STOMP = { poses: "moves/earth-stomp", poseHit: 0.06 };

const B = (r, p, kind, extra = {}) => ({ r, p, kind, ...extra });

// ---- the newer classes (roster.js: ninja, necromancer, gunslinger, valkyrie; minotaur, gargoyle, treant; vampire, gorgon)
const NECRO = ["#040e10", "#0a2228", "#0f3d44", "#16615f", "#23907f", "#45c4a0", "#9af0c8", "#e8fff4"]; // grave-light
const GAZE = ["#16141c", "#2a2733", "#3f4a3c", "#5f7a52", "#8fb06e", "#c4dc98", "#eef6d8", "#ffffff"]; // a gorgon's stare
const SMOKE = ["#0b0a10", "#1b1924", "#2e2a3a", "#48425a", "#6a6282", "#9a92b4", "#d2cce4", "#ffffff"]; // a ninja's vanishing
// the gunslinger: pixelfx's pistol act gives the stances (rest, aim, the kick of a shot)
const PISTOL = act("moves/pistol-shots").poses, GUN_REST = PISTOL[0][1], GUN_AIM = PISTOL[1][1], GUN_KICK = PISTOL[3][1];
const TRACER = { fx: "projectiles/bullet-tracer" }, SPARK = { fx: "impacts/hit-spark", at: "target", dx: -8, opts: { height: 27 } };
const DEADEYE = [[-0.95, GUN_REST], [-0.7, GUN_AIM], [-0.08, { ...GUN_AIM, crouch: 4, lean: 3 }], [0, { ...GUN_AIM, crouch: 4, lean: 3 }], [0.001, { ...GUN_KICK, lean: -3, fy: GUN_KICK.fy - 3, sa: -0.75 }, "snap"], [0.3, GUN_AIM], [0.6, { ...GUN_AIM, crouch: 1 }], [0.95, GUN_REST]];
// the ninja's throw: the hand drawn back across the chest, then flicked out, three times
const WIND = { ...READY, crouch: 4, lean: -3, fx: -5, fy: -31, bx: 10, by: -24, ffx: 8, fbx: -8 }, FLICK = { ...READY, crouch: 3, lean: 5, fx: 18, fy: -27, bx: -4, by: -22, ffx: 11, fbx: -9 };
const THROWS = [[-0.36, READY], [-0.08, WIND], [0, FLICK, "snap"], [0.08, WIND], [0.13, FLICK, "snap"], [0.21, WIND], [0.26, FLICK, "snap"], [0.55, { ...FLICK, lean: 3 }], [0.85, READY]];

export const MOVES = Object.fromEntries([
  // ---- steel
  melee("slash", "Sword Slash", "melee/sword-slash"),
  melee("double", "Double Slash", "melee/double-slash", { pow: 1.15 }),
  melee("thrust", "Thrust", "melee/thrust", { pow: 1.05 }),
  melee("spin", "Spin Slash", "melee/spin-slash", { pow: 1.15, selfBlast: B(34, 8, "wind") }),
  melee("combo", "Blade Combo", "moves/sword-combo", { pow: 1.6, blast: B(40, 16, "earth") }),
  dash("dash", "Dash Strike", { pow: 1.35 }),
  melee("cleave", "Heavy Cleave", "melee/heavy-cleave", { pow: 1.4, blast: B(42, 20, "earth") }),
  melee("smash", "Hammer Smash", "melee/hammer-smash", { pow: 1.45, blast: B(48, 26, "earth"), status: { type: "stun", chance: 0.3 } }),
  melee("reap", "Scythe Reap", "melee/scythe-reap", { pow: 1.3, element: "shadow", status: { type: "bleed", chance: 0.5 } }),
  melee("sweep", "Spear Sweep", "melee/spear-sweep", { pow: 1.15, blast: B(30, 8, "earth") }),
  melee("flurry", "Dagger Flurry", "melee/dagger-flurry", { pow: 1.2, status: { type: "bleed", chance: 0.45 } }),
  melee("claws", "Claw Swipe", "melee/claw-swipe", { pow: 1.1, status: { type: "bleed", chance: 0.4 } }),
  melee("uppercut", "Rising Uppercut", "melee/uppercut", { pow: 1.1 }),
  melee("whip", "Whip Crack", "melee/whip-crack", { pow: 1 }),
  melee("pound", "Ground Pound", "moves/ground-pound", { pow: 1.5, element: "earth", selfBlast: B(70, 34, "earth") }),
  // ---- rings around the caster
  melee("nova", "Frost Nova", "ice/frost-nova", { pow: 1.3, element: "ice", opts: { reach: 96 }, selfBlast: B(84, 16, "ice"), status: { type: "freeze", chance: 0.55 }, anim: "cast" }),
  melee("firering", "Ring of Fire", "fire/fire-ring", { pow: 1.3, element: "fire", selfBlast: B(80, 22, "fire"), status: { type: "burn", chance: 0.6 }, anim: "cast" }),
  melee("thunderclap", "Thunderclap", "lightning/thunderclap", { pow: 1.3, element: "shock", selfBlast: B(90, 24, "shock"), status: { type: "stun", chance: 0.35 }, anim: "cast" }),
  melee("chain", "Chain Lightning", "lightning/chain-lightning", { reach: 104, pow: 1.2, element: "shock", anim: "cast" }),
  melee("missiles", "Arcane Missiles", "arcane/arcane-missiles", { pow: 1.25, element: "arcane", anim: "cast" }),
  melee("lifesteal", "Life Steal", "shadow/life-steal", { pow: 1.1, element: "shadow", anim: "cast", heal: 0.6 }),

  // ---- things that fly
  shot("arrow", "Arrow Shot", { poses: "moves/arrow-shot", release: 0.56, oldHit: 0.8, from: [30, -28], speed: 620, proj: { fx: "projectiles/arrow" }, impact: [{ fx: "impacts/hit-spark", at: "body", dx: -6 }], hit: { stop: 0.07, shake: 0.12, amp: 2 } }),
  shot("fireball", "Fireball", { poses: "moves/fireball-throw", release: 0.95, oldHit: 1.41, from: [28, -22], speed: 340, charge: { fx: "arcane/spell-charge", t: 0.08, opts: { palette: PAL.fire } }, proj: { fx: "fire/fireball" }, impact: [{ fx: "explosions/small-explosion" }], hit: { stop: 0.18, shake: 0.38, amp: 3, skin: "char" }, recover: 0.7 }, { pow: 1.45, element: "fire", blast: B(50, 34, "fire"), status: { type: "burn", chance: 0.5 } }),
  shot("icelance", "Ice Lance", { poses: "moves/ice-lance-throw", release: 0.8, oldHit: 1.14, from: [34, -24], speed: 400, charge: { fx: "arcane/spell-charge", t: 0.06, opts: { palette: PAL.ice } }, proj: { fx: "ice/ice-lance" }, impact: [{ fx: "ice/snowflake-burst", at: "body" }, { fx: "ice/ice-shatter", dx: -20 }], hit: { stop: 0.13, shake: 0.2, amp: 2, skin: "ice" } }, { pow: 1.25, element: "ice", blast: B(32, 12, "ice"), status: { type: "freeze", chance: 0.4 } }),
  shot("rocket", "Rocket", { poses: "moves/rocket-launcher", release: 0.6, oldHit: 1.16, from: [44, -21], speed: 300, ease: 1.5, muzzle: { fx: "projectiles/muzzle-shotgun", opts: { height: 21 } }, proj: { fx: "projectiles/rocket" }, impact: [{ fx: "explosions/big-explosion" }], hit: { stop: 0.2, shake: 0.5, amp: 4, skin: "char" }, kick: { stop: 0.06, shake: 0.22, amp: 2 }, recover: 0.9 }, { pow: 1.75, element: "fire", blast: B(78, 60, "fire"), status: { type: "burn", chance: 0.4 } }),
  shot("plasma", "Void Bolt", { poses: "moves/fireball-throw", release: 0.95, oldHit: 1.41, from: [28, -22], speed: 300, charge: { fx: "arcane/spell-charge", t: 0.08, opts: { palette: PAL.shadow } }, proj: { fx: "projectiles/plasma-shot", opts: { palette: PAL.arcane } }, impact: [{ fx: "explosions/plasma-explosion", at: "body", opts: { palette: PAL.arcane } }], hit: { stop: 0.14, shake: 0.26, amp: 3, skin: "shadow" } }, { pow: 1.3, element: "shadow", blast: B(44, 22, "arcane") }),
  shot("laser", "Baleful Gaze", { poses: "moves/arrow-shot", release: 0.56, oldHit: 0.8, from: [16, -30], speed: 520, proj: { fx: "projectiles/laser-bolt" }, impact: [{ fx: "lightning/zap-hit", at: "body", dx: -8, opts: { palette: PAL.fire } }], hit: { stop: 0.08, shake: 0.14, amp: 2, skin: "red" } }, { pow: 1.1, element: "fire" }),
  shot("spit", "Fire Spit", { poses: "moves/arrow-shot", release: 0.56, oldHit: 0.8, from: [12, -30], speed: 300, proj: { fx: "fire/fireball", opts: { radius: 5 } }, impact: [{ fx: "explosions/small-explosion", opts: { size: 0.7 } }], hit: { stop: 0.12, shake: 0.24, amp: 2, skin: "char" } }, { pow: 1.2, element: "fire", blast: B(36, 20, "fire"), status: { type: "burn", chance: 0.4 } }),
  shot("venom", "Venom Spit", { poses: "moves/arrow-shot", release: 0.56, oldHit: 0.8, from: [12, -14], speed: 280, proj: { fx: "projectiles/plasma-shot", opts: { palette: PAL.poison, size: 0.7 } }, impact: [{ fx: "nature/acid-splash" }], hit: { stop: 0.08, shake: 0.14, amp: 2, skin: "poison" } }, { pow: 1, element: "poison", blast: B(26, 6, "acid"), status: { type: "poison", chance: 0.7 } }),

  // ---- things that land on the defender
  cast("smite", "Holy Smite", { ...SMITE, cues: [{ fx: "holy/smite", lead: 0.47 }], hits: [{ stop: 0.14, shake: 0.32, amp: 3, skin: "holy" }] }, { pow: 1.35, element: "holy", blast: B(40, 18, "holy") }),
  cast("pillar", "Pillar of Light", { ...SMITE, cues: [{ fx: "holy/holy-pillar", lead: 0.66 }], hits: [{ stop: 0.12, shake: 0.24, amp: 2, skin: "holy" }, { dt: 0.5, stop: 0.04, w: 0.5 }, { dt: 1, stop: 0.04, w: 0.5 }], recover: 0.6 }, { pow: 1.5, element: "holy", blast: B(36, 12, "holy") }),
  cast("bolt", "Lightning Call", { ...CALL, cues: [{ fx: "lightning/lightning-strike", lead: 0.76 }], hits: [{ stop: 0.14, shake: 0.32, amp: 3, skin: "shock" }, { dt: 0.28, stop: 0.03, w: 0.3 }, { dt: 0.5, stop: 0.03, w: 0.3 }] }, { pow: 1.4, element: "shock", blast: B(46, 28, "shock"), status: { type: "stun", chance: 0.3 } }),
  cast("meteor", "Meteor", { ...CHANT, cues: [{ fx: "arcane/magic-circle-cast", lead: 1.52, at: "self" }, { fx: "fire/meteor", lead: 0.62, delay: 0.53 }], hits: [{ self: true, stop: 0.06, shake: 0.16, amp: 2 }, { dt: 0.53, stop: 0.22, shake: 0.55, amp: 4, skin: "char" }], recover: 1.0 }, { pow: 2, element: "fire", blast: B(84, 70, "fire"), status: { type: "burn", chance: 0.7 } }),
  cast("flamepillar", "Flame Pillar", { ...SMITE, cues: [{ fx: "fire/flame-pillar", lead: 0.55 }], hits: [{ stop: 0.14, shake: 0.3, amp: 3, skin: "char" }, { dt: 0.5, stop: 0.03, w: 0.4 }, { dt: 1, stop: 0.03, w: 0.4 }], recover: 0.7 }, { pow: 1.6, element: "fire", blast: B(44, 30, "fire"), status: { type: "burn", chance: 0.7 } }),
  cast("spike", "Earth Spike", { ...STOMP, cues: [{ fx: "nature/earth-spike", lead: 0 }], hits: [{ self: true, stop: 0.1, shake: 0.2, amp: 3 }, { dt: 0.43, stop: 0.14, shake: 0.28, amp: 3 }] }, { pow: 1.35, element: "earth", blast: B(44, 30, "earth") }),
  cast("icicles", "Icicle Drop", { ...CALL, cues: [{ fx: "ice/icicle-fall", lead: 0.86 }], hits: [{ stop: 0.12, shake: 0.2, amp: 2, skin: "ice" }] }, { pow: 1.2, element: "ice", blast: B(30, 12, "ice"), status: { type: "freeze", chance: 0.35 } }),
  cast("starfall", "Starfall", { ...CALL, cues: [{ fx: "arcane/star-fall", lead: 0.5 }], hits: [{ stop: 0.06, shake: 0.14, amp: 2, w: 0.5 }, { dt: 0.3, stop: 0.05, w: 0.5 }, { dt: 0.6, stop: 0.08, shake: 0.2, amp: 2 }], recover: 0.6 }, { pow: 1.45, element: "arcane", blast: B(56, 20, "arcane") }),
  cast("manaburst", "Mana Burst", { ...SMITE, cues: [{ fx: "arcane/mana-burst", lead: 0.22 }], hits: [{ stop: 0.12, shake: 0.26, amp: 3, skin: "shadow" }] }, { pow: 1.3, element: "arcane", blast: B(48, 22, "arcane") }),
  cast("darkblast", "Dark Explosion", { ...SMITE, cues: [{ fx: "shadow/dark-explosion", lead: 0.52 }], hits: [{ stop: 0.16, shake: 0.36, amp: 3, skin: "shadow" }], recover: 0.9 }, { pow: 1.6, element: "shadow", blast: B(64, 44, "dark") }),
  cast("hands", "Grasping Hands", { ...CALL, cues: [{ fx: "shadow/grasping-hands", lead: 0.5 }], hits: [{ stop: 0.1, shake: 0.18, amp: 2, skin: "shadow" }, { dt: 0.7, stop: 0.05, w: 0.6 }], recover: 0.5 }, { pow: 1.2, element: "shadow", status: { type: "curse", chance: 0.5 } }),
  cast("tendrils", "Shadow Tendrils", { ...CALL, cues: [{ fx: "shadow/shadow-tendrils", lead: 0.5 }], hits: [{ stop: 0.1, shake: 0.18, amp: 2, skin: "shadow" }, { dt: 0.6, stop: 0.05, w: 0.6 }], recover: 0.5 }, { pow: 1.25, element: "shadow", status: { type: "bleed", chance: 0.5 } }),
  cast("curse", "Curse", { ...SMITE, cues: [{ fx: "shadow/curse", lead: 0.55, actor: true }], hits: [{ stop: 0.09, shake: 0.16, amp: 2, skin: "shadow" }] }, { pow: 0.9, element: "shadow", status: { type: "curse", chance: 1 } }),
  cast("blackhole", "Black Hole", { ...CHANT, cues: [{ fx: "arcane/magic-circle-cast", lead: 1.52, at: "self", opts: { palette: PAL.shadow } }, { fx: "shadow/black-hole", lead: 0.1, at: "body", dy: 14, dur: 2.3 }, { fx: "explosions/implosion", lead: -2.2, at: "body" }], hits: [{ stop: 0.05, w: 0.4, skin: "shadow" }, { dt: 0.6, stop: 0.04, w: 0.4 }, { dt: 1.2, stop: 0.04, w: 0.4 }, { dt: 1.8, stop: 0.04, w: 0.4 }, { dt: 3.27, stop: 0.2, shake: 0.5, amp: 4 }], recover: 0.8 }, { pow: 2.1, element: "shadow", blast: B(88, 64, "dark", { pull: true }) }),
  cast("nuke", "Cataclysm", { ...CHANT, cues: [{ fx: "arcane/magic-circle-cast", lead: 1.52, at: "self", opts: { palette: PAL.blood } }, { fx: "explosions/nuke", lead: 0.05, delay: 0.3 }], hits: [{ self: true, stop: 0.06, shake: 0.16, amp: 2 }, { dt: 0.32, stop: 0.26, shake: 0.9, amp: 5, skin: "char" }], recover: 1.4 }, { pow: 2.4, element: "fire", blast: B(150, 120, "fire"), status: { type: "burn", chance: 0.8 } }),
  cast("acid", "Acid Splash", { ...CALL, cues: [{ fx: "nature/acid-splash", lead: 0.3 }], hits: [{ stop: 0.08, shake: 0.14, amp: 2, skin: "poison" }] }, { pow: 1.05, element: "poison", blast: B(28, 8, "acid"), status: { type: "poison", chance: 0.7 } }),
  cast("spores", "Spore Burst", { ...CALL, cues: [{ fx: "nature/spore-burst", lead: 0.8 }], hits: [{ stop: 0.06, shake: 0.1, amp: 1, skin: "poison" }] }, { pow: 1, element: "poison", status: { type: "poison", chance: 0.9 } }),
  cast("thorns", "Thorns", { ...STOMP, kind: "melee", reach: 150, cues: [{ fx: "nature/thorns", lead: 0, at: "self", dx: 14, opts: { count: 6 } }], hits: [{ self: true, stop: 0.06, shake: 0.12, amp: 2 }, { dt: 0.62, stop: 0.12, shake: 0.2, amp: 2, skin: "poison" }] }, { pow: 1.25, element: "earth", blast: B(30, 10, "earth"), status: { type: "bleed", chance: 0.5 } }),
  cast("vine", "Vine Whip", { ...CALL, kind: "melee", reach: 118, cues: [{ fx: "nature/vine-whip", lead: 0.36, at: "self", dx: 30 }], hits: [{ stop: 0.1, shake: 0.18, amp: 2 }] }, { pow: 1.15, element: "earth" }),
  cast("boulder", "Boulder Toss", { poses: "moves/fireball-throw", poseHit: 0.95, kind: "melee", reach: 128, cues: [{ fx: "nature/boulder", lead: 0, at: "self", dx: 8 }], hits: [{ dt: 0.51, stop: 0.16, shake: 0.34, amp: 3 }], recover: 0.6 }, { pow: 1.5, element: "earth", blast: B(52, 34, "earth") }),
  cast("quake", "Quake", { ...STOMP, kind: "melee", reach: 96, cues: [{ fx: "nature/quake", lead: 0, at: "self", dx: 48 }, { fx: "impacts/ground-slam", lead: 0, at: "self" }], hits: [{ self: true, stop: 0.12, shake: 0.4, amp: 4, blast: { r: 110, p: 30, kind: "earth", at: "self" } }, { dt: 0.3, stop: 0.08 }, { dt: 0.9, stop: 0.04, w: 0.5 }], recover: 0.6 }, { pow: 1.5, element: "earth" }),
  cast("grenade", "Grenade", { poses: "moves/fireball-throw", poseHit: 0.95, cues: [{ fx: "explosions/grenade", lead: 0, dx: -34 }], hits: [{ dt: 1.62, stop: 0.16, shake: 0.4, amp: 3, skin: "char" }], recover: 0.5 }, { pow: 1.55, element: "fire", blast: B(60, 46, "fire") }),
  cast("smokebomb", "Smoke Bomb", { poses: "moves/fireball-throw", poseHit: 0.95, cues: [{ fx: "explosions/smoke-bomb", lead: 0 }], hits: [{ dt: 0.95, stop: 0.06, shake: 0.12, amp: 2, skin: "poison" }], recover: 0.4 }, { pow: 0.85, element: "poison", status: { type: "poison", chance: 0.8 } }),
  cast("geyser", "Geyser", { ...CALL, cues: [{ fx: "water/geyser", lead: 1.15 }], hits: [{ stop: 0.12, shake: 0.24, amp: 3, skin: "ice" }], recover: 0.6 }, { pow: 1.3, element: "water", blast: B(34, 14, "water") }),
  cast("icespikes", "Ice Spikes", { ...STOMP, kind: "melee", reach: 130, cues: [{ fx: "ice/ice-spikes", lead: 0, at: "self", dx: 10, opts: { reach: 150 } }], hits: [{ self: true, stop: 0.06, shake: 0.12, amp: 2 }, { dt: 0.4, stop: 0.12, shake: 0.2, amp: 2, skin: "ice" }], recover: 0.7 }, { pow: 1.35, element: "ice", blast: B(34, 12, "ice"), status: { type: "freeze", chance: 0.45 } }),
  cast("breath", "Fire Breath", { ...CALL, kind: "melee", reach: 110, cues: [{ fx: "fire/fire-breath", lead: 0.2, at: "self", dx: 16, dy: -30, dur: 1.25 }], hits: [{ stop: 0.05, w: 0.5, skin: "char" }, { dt: 0.35, stop: 0.04, w: 0.5 }, { dt: 0.7, stop: 0.08, shake: 0.2, amp: 2 }], recover: 0.6 }, { pow: 1.5, element: "fire", blast: B(40, 16, "fire"), status: { type: "burn", chance: 0.8 } }),
  cast("frostbreath", "Frost Breath", { ...CALL, kind: "melee", reach: 120, cues: [{ fx: "ice/frost-breath", lead: 0.2, at: "self", dx: 16, dy: -30, dur: 1.25 }], hits: [{ stop: 0.05, w: 0.5, skin: "ice" }, { dt: 0.35, stop: 0.04, w: 0.5 }, { dt: 0.7, stop: 0.08, shake: 0.2, amp: 2 }], recover: 0.6 }, { pow: 1.35, element: "ice", status: { type: "freeze", chance: 0.6 } }),
  cast("skulls", "Skull Swarm", { ...SMITE, cues: [{ fx: "shadow/necro-skulls", lead: 0.4, at: "target", dur: 1.9 }], hits: [{ stop: 0.06, w: 0.5, skin: "shadow" }, { dt: 0.5, stop: 0.05, w: 0.5 }, { dt: 1, stop: 0.08, shake: 0.2, amp: 2 }], recover: 0.5 }, { pow: 1.4, element: "shadow", status: { type: "curse", chance: 0.4 } }),

  // ---- the newer classes
  // gunslinger: three aimed shots, each a tracer that crosses whatever floor there is; and one slow, heavy one
  volley("pistols", "Pistol Volley", { poses: trim(PISTOL, 1.9), shots: [0.14, 0.42, 0.7], fly: 0.12, from: [32, -32], muzzle: { fx: "projectiles/muzzle-pistol", dx: 28, opts: { height: 32 } }, proj: { ...TRACER, opts: { length: 64 } }, impact: [SPARK], hit: { stop: 0.04, shake: 0.1, amp: 1 }, last: { stop: 0.08, shake: 0.14, amp: 2 }, recover: 0.5 }, { pow: 1.3, status: { type: "bleed", chance: 0.3 } }),
  volley("deadeye", "Dead Eye", { poses: DEADEYE, shots: [0], fly: 0.1, from: [32, -31], muzzle: { fx: "projectiles/muzzle-shotgun", dx: 28, opts: { height: 31 } }, proj: { ...TRACER, opts: { length: 120 } }, impact: [SPARK, { fx: "impacts/blunt-hit", at: "target", dx: -4, opts: { height: 24 } }], last: { stop: 0.17, shake: 0.32, amp: 3 }, recover: 0.75 }, { pow: 1.75, status: { type: "stun", chance: 0.35 } }),
  // ninja: a fan of throwing stars, and a step through shadow that ends in a crossed cut
  volley("shuriken", "Shuriken Fan", { poses: THROWS, shots: [0, 0.13, 0.26], speed: 400, from: [18, -27], spread: 5, proj: { fx: "projectiles/energy-disc", opts: { palette: PAL.metal, size: 4, teeth: 4 } }, impact: [SPARK], hit: { stop: 0.03, shake: 0.08, amp: 1 }, last: { stop: 0.09, shake: 0.14, amp: 2 }, recover: 0.5 }, { pow: 1.2, status: { type: "bleed", chance: 0.45 } }),
  blink("shadowstep", "Shadow Step", { act: "melee/double-slash", from: -0.04, inside: 10, palette: SMOKE, opts: { palette: PAL.arcane } }, { pow: 1.5, element: "shadow" }),
  // necromancer: souls dragged out of the foe and into a vessel (some of the life comes back), and the dead called up under it
  cast("souldrain", "Soul Drain", { ...CALL, kind: "melee", reach: 124, cues: [{ fx: "shadow/soul-drain", lead: 0.5, at: "self", dx: 6, dur: 2 }], hits: [{ stop: 0.05, w: 0.5, skin: "shadow" }, { dt: 0.4, stop: 0.04, w: 0.5 }, { dt: 0.8, stop: 0.04, w: 0.5 }, { dt: 1.2, stop: 0.09, shake: 0.2, amp: 2 }], recover: 0.5 }, { pow: 1.3, element: "shadow", heal: 0.5, status: { type: "curse", chance: 0.3 } }),
  cast("gravecall", "Grave Call", { ...CALL, cues: [{ fx: "spawn/summon-rise", lead: 1.05, dx: -14, dur: 2.5, opts: { palette: NECRO } }], hits: [{ stop: 0.16, shake: 0.34, amp: 3, skin: "shadow" }, { dt: 0.5, stop: 0.05, w: 0.5 }], recover: 0.7 }, { pow: 1.55, element: "shadow", blast: B(48, 26, "earth"), status: { type: "curse", chance: 0.35 } }),
  // valkyrie: a dive out of the sky in a burst of feathers, and a javelin of light
  (() => {
    const a = act("moves/ground-pound"), hits = hitsOf(a, { selfBlast: B(66, 28, "holy"), skin: "holy" });
    const plan = { poses: a.poses, cues: [{ fx: "moves/ground-pound", t: 0, at: "self" }, { fx: "holy/feather-burst", t: 0.62, at: "self", dx: 8, dy: -16 }], hits, busy: busyOf(a.poses, hits) };
    return { id: "skyfall", name: "Valkyrie Dive", kind: "melee", reach: a.target.x, pow: 1.5, element: "holy", fxIds: ["moves/ground-pound", "holy/feather-burst"], anim: "lunge", plan: () => plan };
  })(),
  shot("lightspear", "Spear of Light", { poses: "moves/ice-lance-throw", release: 0.8, oldHit: 1.14, from: [34, -24], speed: 430, charge: { fx: "arcane/spell-charge", t: 0.06, opts: { palette: PAL.holy } }, proj: { fx: "ice/ice-lance", opts: { palette: PAL.holy } }, impact: [{ fx: "holy/feather-burst", at: "body" }, { fx: "impacts/hit-spark", at: "body", dx: -6 }], hit: { stop: 0.14, shake: 0.24, amp: 3, skin: "holy" } }, { pow: 1.4, element: "holy", blast: B(34, 12, "holy") }),
  // minotaur and gargoyle: across the floor head first, and down out of the air claws first
  charge("gore", "Goring Charge", { short: 46, cues: [{ fx: "impacts/blunt-hit", at: "target", dx: -8, opts: { height: 24 } }, { fx: "explosions/dirt-explosion", at: "target", dx: -4 }] }, { pow: 1.5, blast: B(46, 24, "earth"), status: { type: "stun", chance: 0.4 } }),
  pounce("swoop", "Stone Swoop", { act: "melee/claw-swipe", from: -0.05, lift: 22 }, { pow: 1.35, status: { type: "bleed", chance: 0.45 } }),
  // treant: roots that burst up round the foe and hold it
  cast("rootsnare", "Root Snare", { ...STOMP, cues: [{ fx: "nature/root-snare", lead: 0.62, actor: true }], hits: [{ stop: 0.1, shake: 0.16, amp: 2, status: { type: "stun", chance: 0.6 } }, { dt: 1.13, stop: 0.06, w: 0.6 }], recover: 0.6 }, { pow: 1.2, element: "earth" }),
  // vampire: a feast that really feeds, a swarm of bats, and a strike out of mist
  { ...melee("bloodfeast", "Blood Feast", "shadow/life-steal", { pow: 1.3, element: "shadow", anim: "cast", status: { type: "bleed", chance: 0.6 } }), heal: 0.6 },
  volley("batswarm", "Bat Swarm", { poses: trim(act("moves/lightning-call").poses, 2.1), shots: [0.72, 0.86, 1.0], speed: 250, from: [12, -34], spread: 8, proj: { fx: "critters/bat" }, impact: [{ ...SPARK, opts: { height: 27, palette: PAL.blood } }], hit: { stop: 0.04, shake: 0.08, amp: 1, skin: "red" }, last: { stop: 0.1, shake: 0.18, amp: 2 }, recover: 0.5 }, { pow: 1.3, element: "shadow", status: { type: "bleed", chance: 0.55 } }),
  blink("mistform", "Mist Form", { act: "melee/claw-swipe", from: -0.05, inside: 10, palette: PAL.blood }, { pow: 1.45, element: "shadow", status: { type: "bleed", chance: 0.5 } }),
  // gorgon: a stare that turns flesh to stone for a while
  shot("stonegaze", "Petrifying Gaze", { poses: "moves/holy-smite", release: 0.36, oldHit: 0.47, from: [10, -43], speed: 460, proj: { fx: "projectiles/laser-bolt", opts: { palette: GAZE } }, impact: [{ fx: "lightning/zap-hit", at: "body", dx: -8, opts: { palette: GAZE } }], hit: { stop: 0.1, shake: 0.16, amp: 2 } }, { pow: 1.05, element: "earth", status: { type: "petrify", chance: 0.6 } }),

  // ---- tooth and claw (critters)
  strike("slam", "Body Slam", "impacts/blunt-hit", { pow: 1, reach: 30, status: { type: "poison", chance: 0.25 } }),
  strike("bite", "Bite", "impacts/hit-spark", { pow: 1, reach: 30, opts: { palette: PAL.blood }, status: { type: "bleed", chance: 0.35 } }),
  strike("zap", "Zap", "lightning/zap-hit", { pow: 1.05, reach: 44, element: "shock", skin: "shock", status: { type: "stun", chance: 0.2 } }),
  strike("crush", "Stone Fist", "impacts/ground-slam", { pow: 1.4, reach: 46, dx: 0, element: "earth", stop: 0.16, windup: 0.6, busy: 0.7, blast: { r: 56, p: 34, kind: "earth" }, status: { type: "stun", chance: 0.3 } }),
  strike("bough", "Bough Slam", "impacts/ground-slam", { pow: 1.45, reach: 48, at: "target", dx: 0, element: "earth", stop: 0.16, windup: 0.65, busy: 0.75, opts: { reach: 70 }, blast: { r: 54, p: 30, kind: "earth" }, status: { type: "stun", chance: 0.25 } }),

  // ---- help for oneself
  { id: "heal", name: "Heal", kind: "self", pow: 0, element: "holy", fxIds: ["holy/heal"], anim: "cast", heal: 0.3, plan: () => ({ poses: trim(act("moves/holy-smite").poses, 1.7), cues: [{ fx: "holy/heal", t: 0.1, at: "self", actor: true }], hits: [{ t: 0.47, self: true, heal: 0.3, stop: 0, shake: 0, amp: 0, w: 0 }], busy: 1.3 }) },
  { id: "rage", name: "Battle Rage", kind: "self", pow: 0, element: "phys", fxIds: ["status/rage"], anim: "cast", plan: () => ({ poses: trim(act("moves/earth-stomp").poses, 1.2), cues: [{ fx: "impacts/ground-slam", t: 0.06, at: "self", opts: { reach: 60 } }], hits: [{ t: 0.06, self: true, buff: "rage", stop: 0.08, shake: 0.25, amp: 3, w: 0, blast: { r: 50, p: 10, kind: "earth", at: "self" } }], busy: 0.9 }) },
].map((m) => [m.id, m]));

/** The stance a fighter holds between moves, from the first key of a pixelfx act that uses the same weapon. */
export const GUARDS = {
  sword: act("melee/sword-slash").poses[0][1],
  greatsword: { ...act("melee/heavy-cleave").poses[0][1], x: 0 },
  hammer: { ...act("melee/hammer-smash").poses[0][1], x: 0 },
  scythe: { ...act("melee/scythe-reap").poses[0][1], x: 0 },
  spear: { ...act("melee/spear-sweep").poses[0][1], x: 0 },
  dagger: { ...act("melee/dagger-flurry").poses[0][1], x: 0 },
  claw: { ...act("melee/claw-swipe").poses[0][1], x: 0 },
  bow: act("moves/arrow-shot").poses[0][1],
  launcher: act("moves/rocket-launcher").poses[0][1],
  pistol: act("moves/pistol-shots").poses[0][1],
  fists: { ...READY, fx: 11, fy: -24, bx: 8, by: -22 },
  caster: { ...READY, fx: 8, fy: -19, bx: 9, by: -22 },
};
for (const k of Object.keys(GUARDS)) GUARDS[k] = { ...GUARDS[k], x: 0, y: 0 };

/** Shift a whole track in time (re-exported so the battle code needs only this module). */
export { shiftKeys };
