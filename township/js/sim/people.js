// The people: villagers keep hours, adventurers keep appetites. An adventurer with nothing to do weighs up everything the town offers
// (choose), goes there, pays, and is changed by it. What a building offers is data, so new kinds of shop need no code here.

import { clamp, dist } from "../core/util.js";
import { names } from "../packs/base/places.js";
import { catalogue, centre, charge, footprint, grow, isOpen, priceTag, shopSlots, canReach, rescue } from "./town.js";
import { heal, refreshHp } from "./combat.js";
import { callPet, partySize, suit } from "./delve.js";
import { gearTier, putAway } from "./relics.js";

const pickName = (sim) => `${sim.rng.pick(names.first)} ${sim.rng.pick(names.last)}`;
const traitOf = (sim, a) => sim.reg.find("traits", a.trait)?.bonus ?? {};
export const service = (sim, b, type) => sim.bdef(b).services?.find((s) => s.type === type);
export const openWith = (sim, type) => sim.S.buildings.filter((b) => isOpen(sim, b) && service(sim, b, type));

// ---------------------------------------------------------------- arrivals
/** A new villager moves in. */
export function settle(sim, at = null) {
  const g = at ?? sim.map.gate, kinds = sim.reg.all("villagers").filter((v) => v.id === "peasant" || v.w), kid = sim.villagers().length > 5 && sim.rng.chance(0.22);
  const def = kid ? sim.rng.weighted(kinds.filter((v) => v.id !== "peasant"), (v) => v.w).id : "peasant";
  const a = sim.addActor(sim.newActor("vil", def, g.x, g.z, { side: "town", name: pickName(sim), work: null, home: null, job: null, mode: null, task: null }));
  house(sim); assignJobs(sim); return a;
}
export function newAdventurer(sim, cls, lvl) {
  const def = sim.reg.get("classes", cls), trait = sim.rng.pick(sim.reg.all("traits")).id;
  return { cls, lvl, trait, name: pickName(sim), icon: def.icon };
}
/** An adventurer comes to town. */
export function arrive(sim, { cls = null, lvl = null, trait = null, name = null, at = null } = {}) {
  const S = sim.S, open = sim.reg.all("classes").filter((c) => (c.rank ?? 0) <= S.rank); if (!open.length) return null;
  cls ??= sim.rng.weighted(open, (c) => c.w).id; lvl ??= Math.max(1, Math.round(1 + S.rank * 3 * sim.rng.range(0.5, 1.2) + sim.rng.range(0, 1.4)));
  const n = newAdventurer(sim, cls, lvl), p = at ?? sim.map.gate;
  const a = sim.newActor("adv", cls, p.x + sim.rng.range(-0.8, 0.8), p.z + sim.rng.range(-0.8, 0.8), { side: "town", lvl, name: name ?? n.name, trait: trait ?? n.trait, xp: 0, gold: Math.round(70 + lvl * 26 * sim.rng.range(0.7, 1.3)), mood: 62, energy: 90, gear: {}, potions: {}, spent: 0, tally: { kills: 0, runs: 0, bosses: 0, damage: 0, healed: 0, deaths: 0 }, since: S.time, task: null, thought: "Just arrived" });
  // veterans come with something in hand
  for (const slot of ["weapon", "armor"]) { const it = sim.reg.all("items").filter((i) => i.slot === slot && !i.relic && i.tier <= Math.floor((lvl - 2) / 4)).sort((x, y) => y.tier - x.tier)[0]; if (it) a.gear[slot] = it.id; }
  sim.addActor(a); sim.count("arrivals"); if (!at) { sim.fx("town", "spawn/respawn-beam", a, { scale: 0.9 }); sim.sfx("arrive", a); }
  return a;
}
export function recruitPrice(r) { return 60 + r.lvl * 45; }
export function recruit(sim, i) {
  const r = sim.S.recruits.list[i]; if (!r) return { ok: false, why: "They have moved on" };
  if (sim.S.gold < r.price) return { ok: false, why: "Not enough gold" }; if (sim.adventurers().length >= capacity(sim)) return { ok: false, why: "No beds free. Build or raise an inn" };
  sim.S.gold -= r.price; const t = sim.S.ledger.today; t.recruits = (t.recruits ?? 0) - r.price; sim.S.recruits.list.splice(i, 1); const a = arrive(sim, r); a.mood = 80; sim.log(`${a.name} the ${sim.defOf(a).name.toLowerCase()} answers your call.`, "adventurer", { tone: "good" }); return { ok: true, id: a.id };
}
export const capacity = (sim) => Math.min(sim.rank.visitors, sim.beds);

function house(sim) {
  const count = new Map(); for (const v of sim.villagers()) if (v.home) count.set(v.home, (count.get(v.home) ?? 0) + 1);
  for (const v of sim.villagers()) { if (v.home && sim.building(v.home) && !sim.building(v.home).ruined) continue; v.home = null; for (const b of sim.S.buildings) { const room = b.done && !b.ruined ? Math.floor((sim.bdef(b).homes ?? 0) * grow(b.level)) : 0; if ((count.get(b.id) ?? 0) < room) { v.home = b.id; count.set(b.id, (count.get(b.id) ?? 0) + 1); break; } } }
}
const PRIORITY = { trade: 0, homes: 1, adventure: 2, works: 3 };
/** Fill the town's posts with idle villagers: shops first. */
export function assignJobs(sim) {
  house(sim); const S = sim.S, vils = sim.villagers();
  for (const b of S.buildings) b.staff = 0;
  for (const v of vils) { const b = v.work && sim.building(v.work); if (b && b.done && !b.ruined && b.staff < (sim.bdef(b).workers ?? 0)) b.staff++; else if (v.work) quit(sim, v); }
  const idle = vils.filter((v) => !v.work && !sim.reg.get("villagers", v.def).w);
  // every post gets one pair of hands before any gets two
  for (let round = 1; round <= 4 && idle.length; round++) for (const b of [...S.buildings].sort((p, q) => (PRIORITY[sim.bdef(p).category] ?? 5) - (PRIORITY[sim.bdef(q).category] ?? 5))) {
    if (!idle.length) break; const def = sim.bdef(b); if (!b.done || b.ruined || (def.workers ?? 0) < round || b.staff >= round) continue;
    const v = idle.shift(); v.work = b.id; v.mode = null; b.staff++; v.def = def.villager ?? "peasant"; if (sim.defOf(v).fighter) { v.job = "guard"; v.lvl = 2 + S.rank * 4; refreshHp(sim, v); v.hp = v.maxHp; }
  }
  sim.idle = idle.length;
}
function quit(sim, v) { v.work = null; v.job = null; v.fighting = false; v.def = "peasant"; v.mode = null; }

export function newDay(sim) {
  const S = sim.S; for (const a of sim.adventurers()) { a.mood = clamp(a.mood + (sim.beauty * 0.06 * (traitOf(sim, a).beauty ?? 1) - 1), 0, 100); }
  S.recruits.list = []; const open = sim.reg.all("classes").filter((c) => (c.rank ?? 0) <= S.rank);
  if (open.length) for (let i = 0; i < 3; i++) { const r = newAdventurer(sim, sim.rng.weighted(open, (c) => c.w).id, Math.max(1, Math.round(averageLevel(sim) * sim.rng.range(0.7, 1.2)))); r.price = recruitPrice(r); S.recruits.list.push(r); }
}
export const averageLevel = (sim) => { const l = sim.adventurers(); return l.length ? l.reduce((s, a) => s + a.lvl, 0) / l.length : 1; };
/** Mood drops by k for each point an amount is over what people think fair, and rises a little when it is under. */
export function moodHit(sim, a, over, k) { const t = traitOf(sim, a), n = -over * k * (over > 0 ? (t.tax ?? 1) * Math.max(0.2, 1 + sim.bonus("taxMood")) : 0.4); a.mood = clamp(a.mood + clamp(n, -9, 2), 0, 100); }

export function gainXp(sim, a, n) {
  if (a.kind !== "adv") return; a.xp += n * (traitOf(sim, a).xp ?? 1) * (1 + sim.bonus("xp"));
  while (a.xp >= xpFor(a.lvl)) { a.xp -= xpFor(a.lvl); a.lvl++; refreshHp(sim, a); a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.35); a.mood = Math.min(100, a.mood + 5); sim.fx(a.zone, "ui/level-up", a, { scale: 0.8, y: 0.2 }); sim.sfx("level", a); sim.emit({ k: "level", zone: a.zone, id: a.id, lvl: a.lvl }); if (a.lvl % 5 === 0) { sim.log(`${a.name} the ${sim.defOf(a).name.toLowerCase()} is now level ${a.lvl}.`, "star", { tone: "good" }); sim.S.renown += 2; } }
}
export const xpFor = (lvl) => Math.round(26 * Math.pow(lvl, 1.55));

/** Drink a potion in a tight spot. */
export function quaff(sim, a) {
  if ((a.sip ?? 0) > sim.S.time) return false; let best = null; for (const [id, n] of Object.entries(a.potions ?? {})) { const it = n > 0 && sim.reg.find("items", id); if (it && (!best || it.heal > best.heal)) best = it; }
  if (!best) return false; a.potions[best.id]--; a.sip = sim.S.time + 3; heal(sim, a, a.maxHp * best.heal); sim.fx(a.zone, { id: "pickups/potion", t: 0.9, scale: 0.7, y: 0.9 }, a); sim.sfx("drink", a); sim.count("potions"); sim.emit({ k: "drink", zone: a.zone, id: a.id, item: best.id }); return true;
}
export const potionCount = (a) => Object.values(a.potions ?? {}).reduce((s, n) => s + n, 0);

// ---------------------------------------------------------------- an adventurer's day
const potionsWanted = (sim, a) => 2 + Math.min(2, Math.floor(a.lvl / 6)) + (traitOf(sim, a).potions ?? 0);
/** The best thing this shop could sell them now: { item, score } */
export function bestBuy(sim, a, b) {
  let best = null; const purse = a.gold;
  for (const it of catalogue(sim, b)) {
    if (!(b.stock[it.id] > 0) || priceTag(sim, it) > purse || (it.classes && !it.classes.includes(a.def))) continue; let s = 0;
    if (it.slot === "potion") { if (potionCount(a) >= potionsWanted(sim, a)) continue; s = 38 + it.tier * 2 + (potionCount(a) ? 0 : 16); }
    else { const has = gearTier(sim, a, it.slot); if (it.tier <= has) continue; s = (44 + (it.tier - has) * 9) * (traitOf(sim, a).gear ?? 1); }
    if (!best || s > best.score) best = { item: it, score: s };
  }
  return best;
}
const busyIn = (sim, b) => sim.S.actors.filter((a) => a.task?.k === "visit" && a.task.b === b.id && a.task.phase === "do").length;

/** Weigh up what to do next. Returns { score, task, thought }. */
function choose(sim, a) {
  const opts = [], t = traitOf(sim, a), hurtBy = 1 - a.hp / a.maxHp, tired = 1 - a.energy / 100, glum = 1 - a.mood / 100, add = (score, task, thought, icon) => opts.push({ score: score + sim.rng.range(0, 9), task, thought, icon });
  for (const b of sim.S.buildings) {
    const def = sim.bdef(b); if (!def.services || !isOpen(sim, b) || !canReach(sim, b)) continue; const c = centre(sim, b), far = dist(a, c) * 0.35, k = grow(b.level);
    def.services.forEach((s, i) => {
      const task = { k: "visit", b: b.id, s: i, phase: "go", t: 0 }, price = (s.price ?? 0) * (1 + 0.6 * (b.level - 1)) * (1 + a.lvl * 0.05), can = a.gold >= price * (1 + sim.S.tax.sales / 100); if (!can) return;
      if (s.type === "rest") { const need = hurtBy * 95 + tired * 75; if (need > 28) add(need - far - (s.poor ? 22 : 0) + (b.level - 1) * 4, task, hurtBy > 0.4 ? "Needs a bed and some bandages" : "Needs a good night's sleep", "bed"); }
      else if (s.type === "heal") { if (hurtBy > 0.35) add(hurtBy * 110 - far, task, "Is going to have that looked at", "cross"); }
      else if (s.type === "fun") { const need = glum * 88 * (t.fun ?? 1) + tired * 12; if (need > 30) add(need - far, task, "Has earned a drink", "mug"); }
      else if (s.type === "train") { if (a.energy > 45 && a.hp > a.maxHp * 0.7) add(24 + k * 3 - far + (a.gold > price * 5 ? 8 : 0), task, "Wants to practise", "adventurer"); }
      else if (s.type === "shop") { const buy = bestBuy(sim, a, b); if (buy) add(buy.score - far * 0.6, task, `Has an eye on ${buy.item.name.toLowerCase()}`, buy.item.icon); }
    });
  }
  if (a.hp > a.maxHp * 0.72 && a.energy > 34) { const d = suit(sim, a); if (d) add(46 * (t.dungeon ?? 1) + (a.gold < 60 ? 12 : 0) + d.score * 0.3 - (potionCount(a) ? 0 : 8), { k: "muster", d: d.id, phase: "go", t: 0 }, `Is off to ${sim.reg.get("dungeons", d.id).name}`, "cave"); }
  add(12, { k: "stroll", phase: "go", t: 0 }, sim.rng.pick(["Is taking the air", "Is looking around", "Is telling a long story"]), null);
  opts.sort((p, q) => q.score - p.score); return opts[0];
}
/** What an adventurer would buy if only the town had it: shown as a hint to the mayor. */
export function wishes(sim, a) {
  const out = [], tier = (slot) => gearTier(sim, a, slot);
  for (const [slot, label] of [["weapon", "arms"], ["armor", "armour"]]) { const next = sim.reg.all("items").filter((i) => i.slot === slot && !i.relic && i.tier === tier(slot) + 1)[0]; if (!next) continue; const shops = sim.S.buildings.filter((b) => shopSlots(sim.bdef(b)).includes(slot) && b.done && !b.ruined); if (!shops.length) out.push(`No one in town sells ${label}.`); else if (!shops.some((b) => b.level * 2 >= next.tier)) out.push(`Has outgrown the ${label} sold here.`); else if (a.gold < priceTag(sim, next)) out.push(`Is saving ${priceTag(sim, next)} gold for ${next.name.toLowerCase()}.`); else if (!shops.some((b) => b.stock[next.id] > 0)) out.push(`Would buy ${next.name.toLowerCase()}, but it is out of stock.`); }
  if (!openWith(sim, "fun").length && a.mood < 50) out.push("Wishes there were a tavern."); if (!openWith(sim, "rest").some((b) => !sim.bdef(b).fixed)) out.push("Is tired of sleeping in the yard."); return out;
}
function finishVisit(sim, a, b, s) {
  const k = grow(b.level), price = (s.price ?? 0) * (1 + 0.6 * (b.level - 1)) * (1 + a.lvl * 0.05), c = sim.doorOf(b);
  if (s.type === "shop") {
    let n = 0; for (let i = 0; i < 4; i++) { const buy = bestBuy(sim, a, b); if (!buy || !charge(sim, a, b, buy.item.price, buy.item.slot)) break; b.stock[buy.item.id]--; n++; if (buy.item.slot === "potion") a.potions[buy.item.id] = (a.potions[buy.item.id] ?? 0) + 1; else { putAway(sim, a, buy.item.slot); a.gear[buy.item.slot] = buy.item.id; refreshHp(sim, a); a.mood = Math.min(100, a.mood + 7); sim.say(a, null, buy.item.icon); if (buy.item.tier >= 3) sim.fx("town", "pickups/collect-burst", { x: c.x, y: 0.6, z: c.z }, { scale: 0.7 }); } }
    if (!n) a.mood = Math.max(0, a.mood - 2); return;
  }
  if (price > 0 && !charge(sim, a, b, price, s.type)) return;
  if (s.hp) a.hp = Math.min(a.maxHp, a.hp + a.maxHp * s.hp); if (s.energy) a.energy = clamp(a.energy + s.energy, 0, 100); if (s.mood) a.mood = clamp(a.mood + s.mood * (0.85 + 0.15 * k) * (traitOf(sim, a).mood ?? 1), 0, 100); if (s.xp) gainXp(sim, a, s.xp * k * (1 + a.lvl * 0.25)); if (s.type === "heal") { sim.fx("town", "holy/heal", { ...c, y: 0 }); a.status = []; a.blessed = sim.S.time + 90; }
}
function leaveInside(sim, a) { if (!a.inside) return; const b = sim.building(a.inside); a.inside = null; a.busy = false; if (!b) return; const d = sim.doorOf(b), p = sim.map.near(d.x, d.z); if (p) { a.x = a.px = p.x; a.z = a.pz = p.z; a.y = sim.map.heightAt(a.x, a.z); } }
const spotIn = (sim, b) => { const [w, d] = footprint(sim.bdef(b), b.rot); return { x: b.x + sim.rng.range(0.6, w - 0.6), z: b.z + sim.rng.range(0.6, d - 0.6) }; };

function adventurer(sim, a, dt) {
  if (a.zone !== "town") return; const S = sim.S, st = sim.defOf(a), speed = (st.speed ?? 1.7) * 0.82, raid = S.raid?.phase === "fight";
  a.energy = Math.max(0, a.energy - dt * 0.14); a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.0035 * dt); a.mood = clamp(a.mood - dt * 0.035, 0, 100); a.moving = false; a.work = null;
  if (raid && !a.fighting && a.hp > a.maxHp * 0.35 && a.task?.k !== "leave" && !(a.task?.phase === "do" && a.hp < a.maxHp * 0.6)) { leaveInside(sim, a); a.fighting = true; a.task = null; a.path = null; callPet(sim, a); sim.say(a, null, "sword"); }
  if (a.fighting) { if (!raid || a.hp < a.maxHp * 0.18) { a.fighting = false; a.target = null; a.cast = null; a.path = null; } else return; }
  const T = a.task;
  if (!T) {
    a.pause = (a.pause ?? 0) - dt; if (a.pause > 0) return;
    if (a.mood < 10 || (sim.adventurers().length > capacity(sim) + 2 && sim.rng.chance(0.02))) { a.task = { k: "leave", phase: "go" }; a.thought = "Is leaving town"; sim.say(a, null, "frown"); if (!sim.walk(a, sim.map.gate.x, sim.map.gate.z)) sim.removeActor(a); sim.log(`${a.name} the ${st.name.toLowerCase()} is leaving, unhappy.`, "frown", { tone: "bad" }); return; }
    const pick = choose(sim, a); a.task = pick.task; a.thought = pick.thought; if (pick.icon && sim.rng.chance(0.6)) sim.say(a, null, pick.icon);
    const P = a.task; let to = null;
    if (P.k === "visit") { const b = sim.building(P.b); to = sim.bdef(b).open ? spotIn(sim, b) : sim.doorOf(b); }
    else if (P.k === "muster") { const s = sim.map.sites[P.d], L = Math.hypot(s.x, s.z), ang = (a.seed % 100) / 16; to = { x: s.x - (s.x / L) * 2.1 + Math.cos(ang) * 0.7, z: s.z - (s.z / L) * 2.1 + Math.sin(ang) * 0.7 }; }
    else to = stroll(sim, a);
    if (!to || !sim.walk(a, to.x, to.z)) { a.task = null; a.pause = 2; rescue(sim, a); }
    return;
  }
  if (T.phase === "go") {
    if (!sim.stride(a, speed, dt)) return;
    if (T.k === "leave") { sim.fx("town", "arcane/blink-out", a, { scale: 0.8 }); sim.count("left"); sim.removeActor(a); return; }
    T.phase = "wait"; T.t = 0; if (T.k === "cup") { a.inside = sim.S.cup?.on?.b ?? null; a.busy = true; } if (T.k === "stroll") T.t = sim.rng.range(1.5, 5); return;
  }
  T.t += T.k === "stroll" ? -dt : dt;
  if (T.k === "stroll") { if (T.t <= 0) a.task = null; return; }
  if (T.k === "cup") { if (!sim.S.cup?.on) { leaveInside(sim, a); a.task = null; a.busy = false; } return; } // arena.js calls them to the ring
  if (T.k === "muster") { if (T.t > 30) { a.task = null; a.pause = 1; } return; } // delve.js gathers those waiting
  const b = sim.building(T.b), s = b && sim.bdef(b).services?.[T.s]; if (!b || !s || !isOpen(sim, b)) { leaveInside(sim, a); a.task = null; a.busy = false; return; }
  if (T.phase === "wait") {
    if (busyIn(sim, b) < Math.floor((s.slots ?? 2) * grow(b.level))) { T.phase = "do"; T.t = 0; a.busy = true; if (!sim.bdef(b).open) a.inside = b.id; else a.work = s.type; }
    else if (T.t > 8) { a.mood = Math.max(0, a.mood - 4); a.thought = `Gave up queuing at the ${sim.bdef(b).name.toLowerCase()}`; sim.say(a, null, "frown"); a.task = null; b.queued = S.time; }
    return;
  }
  if (sim.bdef(b).open) a.work = s.type;
  if (T.t >= (s.time ?? 4)) { finishVisit(sim, a, b, s); b.served++; leaveInside(sim, a); a.busy = false; a.task = null; a.pause = sim.rng.range(0.3, 1.2); }
}
/** Somewhere pleasant to stand. */
function stroll(sim, a) {
  const S = sim.S, nice = S.buildings.filter((b) => b.done && ((sim.bdef(b).beauty ?? 0) > 0 || sim.bdef(b).open || sim.bdef(b).fixed)), r = sim.rng;
  if (nice.length && r.chance(0.55)) { const c = centre(sim, r.pick(nice)), ang = r.range(0, 6.28); return sim.map.near(c.x + Math.cos(ang) * 1.7, c.z + Math.sin(ang) * 1.7); }
  if (S.roads.length && r.chance(0.6)) { const t = sim.map.tileOf(r.pick(S.roads)); return { x: t.x + 0.5, z: t.z + 0.5 }; }
  const ang = r.range(0, 6.28), d = r.range(3, sim.rank.claim); return sim.map.near(Math.cos(ang) * d, Math.sin(ang) * d);
}

// ---------------------------------------------------------------- a villager's day
function villager(sim, a, dt) {
  const h = sim.hour, raid = sim.S.raid && sim.S.raid.phase !== "over", def = sim.reg.get("villagers", a.def), guard = a.job === "guard"; a.moving = false;
  if (guard) { a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.01 * dt); if (!sim.S.raid) a.out = false; if (sim.S.raid?.phase === "fight" && a.hp > 0 && !a.out) { leaveInside(sim, a); a.fighting = true; a.mode = null; return; } a.fighting = false; }
  const want = raid && !guard ? "home" : guard ? "patrol" : a.work && h >= 7 && h < 18 ? "work" : h >= 6.5 && h < 21.3 + ((a.seed % 10) / 10) * 1.5 ? "stroll" : "home";
  if (a.mode !== want) {
    if (a.wake === undefined) a.wake = sim.rng.range(0, raid ? 1 : 6); a.wake -= dt; if (a.wake > 0 && a.mode) return; a.wake = undefined; // not everyone sets out at the same moment
    a.mode = want; a.phase = "go"; leaveInside(sim, a); a.at = null; const w = want === "work" ? sim.building(a.work) : null, home = sim.building(a.home) ?? sim.S.buildings[0];
    const to = want === "work" ? (sim.bdef(w).open ? spotIn(sim, w) : sim.doorOf(w)) : want === "home" ? sim.doorOf(home) : stroll(sim, a);
    if (!to || !sim.walk(a, to.x, to.z)) { a.phase = "stay"; a.t = 3; rescue(sim, a); } return;
  }
  if (a.phase === "go") { if (sim.stride(a, (raid ? 2.4 : 1.25) * (def.look.size ?? 1), dt)) { a.phase = "stay"; a.t = sim.rng.range(4, 9); const b = a.mode === "work" ? sim.building(a.work) : a.mode === "home" ? sim.building(a.home) ?? sim.S.buildings[0] : null; if (b && !sim.bdef(b).open) a.inside = b.id; if (a.mode === "stroll" && sim.rng.chance(0.16)) sim.say(a, sim.rng.pick(def.lines ?? ["..."]).replace("{town}", sim.S.name)); } return; }
  a.t -= dt; if (a.t > 0 || a.inside) return;
  a.phase = "go"; const w = a.mode === "work" ? sim.building(a.work) : null, to = w ? spotIn(sim, w) : stroll(sim, a); if (!to || !sim.walk(a, to.x, to.z)) { a.phase = "stay"; a.t = 3; }
}

export function tick(sim, dt) {
  const S = sim.S; sim.beat = (sim.beat ?? 0) + dt;
  if (sim.beat >= 2) {
    sim.beat = 0; const vils = sim.villagers().length, advs = sim.adventurers().length;
    // villagers' contentment, 0..100, moves slowly to what the town deserves
    const deserves = clamp(56 + Math.min(24, sim.beauty * 0.5) - (S.tax.house - 4) * 3.2 * Math.max(0.2, 1 + sim.bonus("taxMood")) - (sim.hungry ? 34 : 0) - (S.raid ? 12 : 0) + (S.festival > S.time ? 20 : 0), 0, 100); S.mood += (deserves - S.mood) * 0.05;
    if (vils < sim.homes && S.mood > 32 && !sim.hungry && sim.rng.chance(0.34)) { settle(sim); }
    if (vils > sim.homes + 4 || (S.mood < 18 && sim.rng.chance(0.06))) { const v = sim.villagers().at(-1); if (v) { sim.removeActor(v); assignJobs(sim); sim.log(`${v.name} has moved away.`, "frown", { tone: "bad" }); } }
    const pull = (0.1 + Math.min(0.3, S.renown * 0.0012) + sim.beauty * 0.001) * (S.festival > S.time ? 2.5 : 1) * clamp((sim.adventurers().reduce((s, a) => s + a.mood, 0) / Math.max(1, advs)) / 60, 0.3, 1.4);
    if (advs < capacity(sim) && !S.raid && sim.rng.chance(pull)) arrive(sim);
  }
  for (const a of S.actors) if (a.kind === "adv" && !a.gone) adventurer(sim, a, dt); else if (a.kind === "vil" && !a.gone) villager(sim, a, dt);
  const m = sim.mayor; if (m) { m.moving = false; if (S.raid?.phase === "fight" && m.hp > m.maxHp * 0.2 && !m.path) m.fighting = true; else { m.fighting = false; if (m.path) sim.stride(m, 2.9, dt); m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.02 * dt); } if (m.lvl !== S.mayor.lvl) { m.lvl = S.mayor.lvl; refreshHp(sim, m); } if (m.hp <= 0) { m.hp = m.maxHp * 0.3; m.dead = 0; } }
}
export { partySize };
