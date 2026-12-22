// Fighting, the same for a dungeon room and for a raid on the town: a zone is a list of actors on two sides ("town" and "foe").
// Actors pick targets, step in or keep their distance, and use abilities, which are data (packs/base/combat.js). Every visible moment
// is sent out as an event (sim.emit); nothing here knows how it will be drawn.

import { clamp, dist } from "../core/util.js";

const TIER_LEVEL = (l) => l - 1;
/** How much sturdier and fiercer common monsters are than their numbers in the packs (tools/duel.mjs shows what this does). */
const MOB = { hp: 1.3, atk: 1.12 };

/** The shape a status has put an actor in (a druid's bear): that creature's definition, or null. */
export function formOf(sim, a) { for (const s of a.status ?? []) { const f = sim.reg.get("statuses", s.id).form; if (f) return sim.reg.get("mobs", f); } return null; }
/** Whose moves they use: their own, or those of the shape they are in. */
const movesOf = (sim, a) => formOf(sim, a) ?? sim.defOf(a);

/** What an actor fights with now: level, gear, traits, the mayor's perks and statuses. */
export function stats(sim, a) {
  const d = sim.defOf(a), L = TIER_LEVEL(a.lvl), foe = a.side === "foe" && a.kind === "mob" && a.zone !== "arena", hero = a.kind === "adv"; // two adventurers may face each other in the arena
  let hp, atk, def;
  if (foe) { hp = d.hp * (1 + 0.16 * L); atk = d.atk * (1 + 0.1 * L); def = (d.def ?? 0) * (1 + 0.05 * L); if (!a.boss) { hp *= MOB.hp; atk *= MOB.atk; } }
  else { hp = (d.hp ?? 45) * (1 + 0.11 * L); atk = (d.atk ?? 4) * (1 + 0.09 * L); def = (d.def ?? 0) * (1 + 0.04 * L); } // most villagers are not made for this
  let crit = 0.05 + (d.crit ?? 0), speed = d.speed ?? 1.7, haste = 1;
  if (hero) {
    for (const id of Object.values(a.gear)) { const it = sim.reg.find("items", id); if (!it) continue; hp += it.hp ?? 0; atk += it.atk ?? 0; def += it.def ?? 0; crit += it.crit ?? 0; }
    const t = sim.reg.find("traits", a.trait)?.bonus ?? {}; hp *= t.hp ?? 1; atk *= t.atk ?? 1; crit += t.crit ?? 0;
    if (a.blessed > sim.S.time) { hp *= 1.1; atk *= 1.1; }
  }
  if (!foe) { hp *= 1 + sim.bonus("hp"); atk *= 1 + sim.bonus("atk"); }
  if (a.boss && a.enraged) { haste *= 1.35; atk *= 1.15; }
  if (a.champ) { const m = sim.reg.find("champions", a.champ)?.mul ?? {}; hp *= m.hp ?? 1; atk *= m.atk ?? 1; def *= m.def ?? 1; speed *= m.speed ?? 1; haste *= m.haste ?? 1; }
  for (const s of a.status ?? []) { const sd = sim.reg.get("statuses", s.id); atk *= sd.atk ?? 1; def *= sd.def ?? 1; speed *= sd.speed ?? 1; haste *= sd.haste ?? 1; }
  return { hp: Math.round(hp), atk, def, crit, speed, haste };
}
export const refreshHp = (sim, a) => { const m = stats(sim, a).hp; if (a.maxHp && m !== a.maxHp) a.hp = clamp((a.hp / a.maxHp) * m, a.hp > 0 ? 1 : 0, m); a.maxHp = m; };

const KITS = new WeakMap(); // definition -> level -> abilities
/** Abilities this actor may use now, best first; the basic blow is always last. */
function kit(sim, a) {
  const d = movesOf(sim, a); let byLevel = KITS.get(d); if (!byLevel) KITS.set(d, (byLevel = new Map())); if (byLevel.has(a.lvl)) return byLevel.get(a.lvl); const list = [];
  for (const e of d.abilities ?? []) { const id = typeof e === "string" ? e : e.id; if (typeof e === "object" && e.lvl > a.lvl) continue; list.push(sim.reg.get("abilities", id)); }
  list.sort((p, q) => (q.pri ?? 1) - (p.pri ?? 1));
  list.push(sim.reg.get("abilities", d.basic)); byLevel.set(a.lvl, list);
  return list;
}

export function applyStatus(sim, a, id, t, from = null) {
  if (a.hp <= 0 || !sim.reg.has("statuses", id)) return;
  const d = sim.reg.get("statuses", id);
  if (d.stun && a.boss) { t *= 0.35; if ((a.stunProof ?? 0) > sim.S.time) return; a.stunProof = sim.S.time + 6; }
  const s = a.status.find((x) => x.id === id), pow = from ? stats(sim, from).atk : 6;
  if (s) { s.t = Math.max(s.t, t); s.pow = Math.max(s.pow, pow); } else a.status.push({ id, t, pow });
}

// ---------------------------------------------------------------- gifts
// What a champion's mark, a relic or a monster's nature does by itself, as data: a list of
//   { on, p, cd, status: { id, t }, who, heal, leech, thorns, use, radius, below, rise, split }
// on: hit (they strike someone), struck (someone strikes them), kill, low (health falls under `below`), fight (a fight begins), die.
// who: foe, self, party (friends near) or foes (enemies near); the usual one is foe for hit and struck, foes for die, else self.
const NONE = [];
export function giftsOf(sim, a) {
  let out = sim.defOf(a).gifts ?? NONE; const add = (g) => { if (g?.length) out = out.length ? [...out, ...g] : g; };
  if (a.champ) add(sim.reg.find("champions", a.champ)?.gifts); if (a.kind === "adv") for (const id of Object.values(a.gear)) add(sim.reg.find("items", id)?.gifts); return out;
}
/** The two sides of the fight an actor is in. */
const sidesOf = (sim, zone) => { const Z = { town: [], foe: [] }; for (const q of sim.S.actors) if (q.zone === zone && q.hp > 0 && Z[q.side] && (zone !== "town" || q.side === "foe" || q.fighting)) Z[q.side].push(q); return Z; };
let sparked = false; // a gift never sets off another
export function spark(sim, a, on, other = null, dealt = 0) {
  if (sparked) return; const list = giftsOf(sim, a); if (!list.length) return; sparked = true;
  try {
    list.forEach((g, i) => {
      if (g.on !== on || (on === "low" && a.hp > a.maxHp * (g.below ?? 0.4))) return; const key = `gift${i}`; if ((a.cd[key] ?? 0) > sim.S.time || (g.p !== undefined && !sim.rng.chance(g.p))) return; if (g.cd) a.cd[key] = sim.S.time + g.cd;
      const who = g.who ?? (on === "hit" || on === "struck" ? "foe" : on === "die" ? "foes" : "self"), Z = sidesOf(sim, a.zone), mine = Z[a.side] ?? [], theirs = Z[a.side === "foe" ? "town" : "foe"], list = who === "self" ? [a] : who === "foe" ? [other].filter(Boolean) : who === "party" ? within(mine, a, g.radius ?? 9) : within(theirs, a, g.radius ?? 1.8);
      if (g.fx) sim.fx(a.zone, g.fx, who === "foe" && other ? other : a); if (g.sfx) sim.sfx(g.sfx, a);
      for (const q of list) { if (g.status) applyStatus(sim, q, g.status.id, g.status.t, a); if (g.heal) heal(sim, q, q.maxHp * g.heal, a); }
      if (g.leech && dealt) heal(sim, a, dealt * g.leech, a); if (g.thorns && dealt && other?.hp > 0) hurt(sim, other, dealt * g.thorns, a);
      if (g.use) { const ab = sim.reg.get("abilities", g.use), at = other ?? theirs[0] ?? a; land(sim, a, ab, other?.hp > 0 ? other : null, ab.range === 0 ? { x: a.x, z: a.z } : { x: at.x, z: at.z }, Z); }
      if (g.split) for (let k = 0; k < g.split.n; k++) { const m = sim.spawnMob(a.def, a.zone, a.x + (k ? 0.7 : -0.7), a.z + (k % 2 ? 0.4 : -0.4), a.lvl, { side: a.side, raid: a.raid, worth: 0.4, dir: a.dir }); m.size *= g.split.size ?? 0.7; m.maxHp = Math.max(1, Math.round(m.maxHp * (g.split.hp ?? 0.4))); m.hp = m.maxHp; sim.fx(a.zone, "spawn/poof", m, { scale: 0.7 }); }
    });
  } finally { sparked = false; }
}
/** Something that brings its owner back from the brink, once in a run. */
function rises(sim, a) { if (a.kind !== "adv") return false; const g = giftsOf(sim, a).find((q) => q.rise); if (!g || a.risen === a.zone) return false; a.risen = a.zone; a.hp = Math.max(1, Math.round(a.maxHp * g.rise)); a.status = []; sim.fx(a.zone, g.fx ?? "holy/resurrection", a); sim.sfx("holy", a); sim.emit({ k: "skill", zone: a.zone, id: a.id, name: g.name ?? "Rises again" }); return true; }

export function hurt(sim, a, amount, from, { crit = false, quiet = false } = {}) {
  if (a.hp <= 0) return 0;
  amount = Math.max(1, Math.round(amount)); a.hp -= amount; a.flash = 0.18; if (a.status.length) a.status = a.status.filter((s) => !sim.reg.get("statuses", s.id).wakes);
  if (from) { a.lastHit = from.id; if (!a.target || sim.rng.chance(a.boss ? 0.15 : 0.3)) a.target = from.id; const by = from.owner ? sim.actor(from.owner) : from; if (by?.kind === "adv") by.tally.damage += amount; }
  if (a.zone === "arena" && a.kind === "adv" && a.hp < a.maxHp * 0.12) { a.hp = Math.max(1, a.hp); a.yields = true; } // a bout, not a battle
  if (!quiet || crit) sim.emit({ k: "hit", zone: a.zone, id: a.id, x: a.x, y: a.y, z: a.z, n: amount, crit, foe: a.side === "foe", by: from?.id ?? null });
  if (a.boss && !a.enraged && a.hp > 0 && a.hp < a.maxHp * (sim.defOf(a).enrage ?? 0)) { a.enraged = true; sim.emit({ k: "enrage", zone: a.zone, id: a.id }); sim.fx(a.zone, "lightning/charge-up", a, { scale: 1.4 }); sim.sfx("roar", a); }
  if (a.hp > 0) spark(sim, a, "low", from);
  if (a.hp <= 0 && !rises(sim, a)) { a.hp = 0; a.cast = null; a.status = []; a.dead = 0.0001; sim.emit({ k: "die", zone: a.zone, id: a.id, x: a.x, y: a.y, z: a.z, boss: a.boss, by: from?.id ?? null }); sim.fx(a.zone, a.side === "foe" ? (a.boss ? "explosions/implosion" : "spawn/poof") : "spawn/soul-rise", a, { scale: a.boss ? 1.6 : 0.8 }); sim.sfx("die", a); sim.onDeath(a, from); spark(sim, a, "die", from); }
  return amount;
}
export function heal(sim, a, amount, from = null) {
  if (a.hp <= 0) return;
  const was = a.hp; a.hp = Math.min(a.maxHp, a.hp + amount); const n = Math.round(a.hp - was);
  if (n > 0 && (n > 1 || a.maxHp < 60)) sim.emit({ k: "heal", zone: a.zone, id: a.id, x: a.x, y: a.y, z: a.z, n });
  if (from?.kind === "adv") from.tally.healed += n;
}

function strike(sim, a, st, foe, ab, mul = 1) {
  const d = stats(sim, foe), crit = sim.rng.chance(st.crit + (ab.crit ?? 0));
  const dealt = hurt(sim, foe, st.atk * (ab.power ?? 1) * mul * sim.rng.range(0.88, 1.12) * (crit ? 1.8 : 1) * (42 / (42 + d.def)), a, { crit });
  if (ab.fx?.hit) sim.fx(foe.zone, crit && !ab.fx.hit.id ? "impacts/crit-hit" : ab.fx.hit, foe, { dir: [foe.x - a.x, foe.z - a.z] });
  if (ab.status && sim.rng.chance(ab.status.p ?? 1)) applyStatus(sim, foe, ab.status.id, ab.status.t, a);
  spark(sim, a, "hit", foe, dealt); if (foe.hp > 0) spark(sim, foe, "struck", a, dealt); else spark(sim, a, "kill", foe);
  return dealt;
}
const within = (list, p, r) => list.filter((q) => q.hp > 0 && dist(p, q) <= r + (q.size ?? 1) * 0.2);

/** An ability lands. spot: where; foe: the chosen target (it may have died meanwhile). */
function land(sim, a, ab, foe, spot, Z) {
  const st = stats(sim, a), foes = a.side === "foe" ? Z.town : Z.foe, friends = a.side === "foe" ? Z.foe : Z.town;
  if (ab.shake) sim.emit({ k: "shake", zone: a.zone, n: ab.shake });
  if (ab.sfx) sim.sfx(ab.sfx, a);
  if (ab.kind === "summon") {
    for (let i = 0; i < ab.summon.n; i++) {
      if (friends.filter((f) => f.hp > 0).length > 11 || pets(sim, a, ab) >= (ab.summon.max ?? 99)) break; const ang = sim.rng.range(0, 6.28), near = ab.summon.near === "foes" ? foes.filter((f) => f.hp > 0)[i % Math.max(1, foes.length)] ?? a : a;
      const m = sim.spawnMob(ab.summon.mob, a.zone, near.x + Math.cos(ang) * 1.3, near.z + Math.sin(ang) * 1.3, a.lvl, { side: a.side, owner: a.id, dir: a.dir, ...(ab.summon.life ? { life: ab.summon.life } : {}), ...(a.zone === "town" && a.side === "town" ? { fighting: true } : {}), ...(a.raid ? { raid: true, worth: 0.3 } : {}) }); if (a.zone !== "town") sim.shove(m, 0, 0); if (ab.fx?.area) sim.fx(a.zone, ab.fx.area, m); (a.side === "foe" ? Z.foe : Z.town).push(m);
    }
    return;
  }
  if (ab.kind === "heal") {
    const hurtest = ab.target === "self" ? a : friends.filter((f) => f.hp > 0).sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0]; if (!hurtest) return;
    const list = ab.radius ? within(friends, a, ab.radius) : [hurtest]; if (ab.fx?.area) sim.fx(a.zone, ab.fx.area, a);
    for (const f of list) { heal(sim, f, st.atk * ab.power, a); if (ab.status) applyStatus(sim, f, ab.status.id, ab.status.t, a); if (ab.fx?.hit) sim.fx(a.zone, ab.fx.hit, f); }
    return;
  }
  if (ab.kind === "buff") { for (const f of ab.radius ? within(friends, a, ab.radius) : [a]) applyStatus(sim, f, ab.status.id, ab.status.t, a); return; }
  if (ab.kind === "chain") { let from = a, left = [...foes].filter((f) => f.hp > 0), mul = 1; for (let i = 0; i < ab.hits && left.length; i++) { left.sort((p, q) => dist(from, p) - dist(from, q)); const t = left.shift(); if (dist(from, t) > ab.range) break; strike(sim, a, st, t, ab, mul); mul *= 0.8; from = t; } return; }
  if (ab.fx?.area) sim.fx(a.zone, ab.fx.area, { ...spot, y: sim.ground(a.zone, spot.x, spot.z) }, { dir: [spot.x - a.x, spot.z - a.z] });
  if (ab.kind === "area" || ab.radius) { for (const f of within(foes, spot, ab.radius)) strike(sim, a, st, f, ab, f === foe ? 1 : 0.8); if (a.side === "foe" && a.zone === "town") sim.hitBuildings(spot, ab.radius, st.atk * ab.power, a); return; }
  if (foe && foe.hp > 0) { const n = strike(sim, a, st, foe, ab); if (ab.kind === "drain") heal(sim, a, n * ab.leech); }
}

/** How many of an ability's creatures its caster still has. */
const pets = (sim, a, ab) => sim.S.actors.filter((q) => q.owner === a.id && q.def === ab.summon.mob && q.hp > 0 && q.zone === a.zone).length;

/** One actor's turn to think and act. Z: { town: [], foe: [], shots: [] }. */
function act(sim, a, Z, dt) {
  const st = stats(sim, a), foes = a.side === "foe" ? Z.town : Z.foe, friends = a.side === "foe" ? Z.foe : Z.town;
  a.moving = false;
  if (a.status.some((s) => sim.reg.get("statuses", s.id).stun)) { a.cast = null; return; }
  if (a.cast) {
    a.cast.t -= dt * st.haste;
    const foe = sim.actor(a.cast.at); if (foe?.hp > 0) face(a, foe);
    if (a.cast.t <= 0) {
      const ab = sim.reg.get("abilities", a.cast.id), spot = foe?.hp > 0 ? { x: foe.x, z: foe.z } : a.cast.spot; a.cast = null; a.swing = 0.28;
      if (ab.kind === "shot") { sim.shots.push({ zone: a.zone, from: a.id, ab: ab.id, at: foe?.id ?? null, x: a.x, y: a.y + 0.05, z: a.z, tx: spot.x, tz: spot.z, d0: Math.max(0.5, dist(a, spot)), age: 0, n: ++sim.shotN }); if (ab.fx?.cast && !ab.windup) sim.fx(a.zone, ab.fx.cast, a); }
      else {
        if (ab.kind === "dash" && foe) { const d = Math.max(0.01, dist(a, foe)), k = Math.max(0, d - 0.8) / d; a.x += (foe.x - a.x) * k; a.z += (foe.z - a.z) * k; a.px = a.x; a.pz = a.z; }
        land(sim, a, ab, foe, ab.range === 0 || (ab.kind === "area" && ab.range < 1.3) ? { x: a.x, z: a.z } : spot, Z); if (ab.ends && a.hp > 0) { a.burst = true; hurt(sim, a, a.hp + 1, null, { quiet: true }); }
      }
    }
    return;
  }
  a.think = (a.think ?? 0) - dt;
  let foe = sim.actor(a.target);
  if (!foe || foe.hp <= 0 || foe.zone !== a.zone || a.think <= 0) {
    a.think = 0.8 + sim.rng.next() * 0.5;
    let best = null, bs = 1e9; for (const f of foes) { if (f.hp <= 0) continue; const front = movesOf(sim, f).role === "front" ? -1.2 : 0, s = dist(a, f) + front + (f.id === a.target ? -1.5 : 0); if (s < bs) { bs = s; best = f; } }
    foe = best; a.target = best?.id ?? null;
  }
  if (!foe) { if (a.side === "foe" && a.zone === "town") sim.siege(a, st, dt); return; }
  const d = dist(a, foe), reach = (a.size ?? 1) * 0.3 + (foe.size ?? 1) * 0.3;
  for (const ab of kit(sim, a)) {
    if ((a.cd[ab.id] ?? 0) > sim.S.time) continue;
    const w = ab.when; if (w) {
      if (w.hpBelow && a.hp / a.maxHp > w.hpBelow) continue;
      if (w.allyBelow && !friends.some((f) => f.hp > 0 && f.hp / f.maxHp < w.allyBelow)) continue;
      if (w.foes && within(foes, ab.range > 1.5 ? foe : a, ab.radius ?? 3).length < w.foes) continue;
    }
    if (ab.kind === "summon" && (friends.filter((f) => f.hp > 0).length > 7 || pets(sim, a, ab) >= (ab.summon.max ?? 99))) continue; if (ab.kind === "buff" && a.status.some((s) => s.id === ab.status.id && s.t > 1)) continue;
    if (!["heal", "buff", "summon"].includes(ab.kind) && d > (ab.range ?? 1) + reach) continue;
    a.cd[ab.id] = sim.S.time + (ab.cd * sim.rng.range(0.92, 1.12)) / st.haste;
    a.cast = { id: ab.id, t: ab.windup ?? 0.2, T: ab.windup ?? 0.2, at: foe.id, spot: { x: foe.x, z: foe.z } }; face(a, foe);
    if (ab.fx?.cast) sim.fx(a.zone, ab.fx.cast, a, { dir: [foe.x - a.x, foe.z - a.z] });
    if (ab.pri && a.kind !== "mob") sim.emit({ k: "skill", zone: a.zone, id: a.id, name: ab.name });
    return;
  }
  const moves = movesOf(sim, a), keep = moves.keep, want = keep ? keep : (sim.reg.get("abilities", moves.basic).range + reach) * 0.85;
  if (st.speed <= 0) { face(a, foe); return; }
  if (d > want) sim.approach(a, foe, st.speed * dt, want);
  else if (keep && d < keep * 0.55) sim.approach(a, { x: a.x * 2 - foe.x, z: a.z * 2 - foe.z }, st.speed * 0.6 * dt, 0);
  face(a, foe);
}
export const face = (a, b) => { const dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 1e-4) a.dir = Math.atan2(dx, dz); };

/** Who gives way in a crowd: common fighters to bosses, and everyone to what is bolted down. */
const weight = (sim, a) => (sim.defOf(a).speed === 0 ? 2 : a.boss ? 1 : 0);
/** Step one zone's fight. */
export function fight(sim, zone, list, dt) {
  const Z = { town: [], foe: [] };
  for (const a of list) if (a.hp > 0 && a.side) Z[a.side].push(a);
  for (const a of list) if (a.fresh !== false && a.hp > 0 && !a.busy && a.side) { a.fresh = false; spark(sim, a, "fight"); } // set again whenever they walk into a new room
  for (const a of list) {
    if (a.flash > 0) a.flash -= dt; if (a.swing > 0) a.swing -= dt;
    if (a.hp <= 0 || !a.side) continue;
    if (a.life !== undefined && (a.life -= dt) <= 0) { a.hp = 0; a.dead = 0.0001; sim.fx(zone, "spawn/poof", a, { scale: 0.6 }); continue; }
    for (let i = a.status.length - 1; i >= 0; i--) {
      const s = a.status[i], sd = sim.reg.get("statuses", s.id); s.t -= dt;
      if (sd.dot || sd.hot) { s.tick = (s.tick ?? 0) + dt; if (s.tick >= 1) { s.tick -= 1; if (sd.hot) heal(sim, a, a.maxHp * sd.hot); else hurt(sim, a, s.pow * sd.dot * (42 / (42 + stats(sim, a).def * 0.5)), null, { quiet: false }); if (a.hp <= 0) break; } }
      if (s.t <= 0) a.status.splice(i, 1);
    }
    if (a.hp <= 0 || a.busy) continue;
    if (a.kind === "adv" && a.hp < a.maxHp * 0.38 && zone !== "arena") sim.quaff(a);
    act(sim, a, Z, dt);
  }
  // elbow room
  const live = [...Z.town, ...Z.foe].filter((a) => a.hp > 0 && !a.busy);
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j], dx = b.x - a.x, dz = b.z - a.z, m = 0.28 * ((a.size ?? 1) + (b.size ?? 1)), d2 = dx * dx + dz * dz; if (d2 >= m * m) continue;
    const d = Math.sqrt(d2) || 0.01, push = ((m - d) / d) * 0.5 * Math.min(1, dt * 6), p = weight(sim, a), q = weight(sim, b), wa = p > q || p > 1 ? 0 : p < q ? 2 : 1, wb = q > p || q > 1 ? 0 : q < p ? 2 : 1; if (wa) sim.shove(a, -dx * push * wa, -dz * push * wa); if (wb) sim.shove(b, dx * push * wb, dz * push * wb);
  }
}

/** Projectiles in every zone. */
export function flyShots(sim, dt, listOf) {
  for (let i = sim.shots.length - 1; i >= 0; i--) {
    const s = sim.shots[i], ab = sim.reg.get("abilities", s.ab), foe = sim.actor(s.at); s.age += dt;
    if (foe && foe.hp > 0 && foe.zone === s.zone) { s.tx = foe.x; s.tz = foe.z; }
    const dx = s.tx - s.x, dz = s.tz - s.z, d = Math.hypot(dx, dz), step = (ab.speed ?? 9) * dt;
    if (d > step && s.age < 4) { s.x += (dx / d) * step; s.z += (dz / d) * step; s.dx = dx / d; s.dz = dz / d; continue; }
    sim.shots.splice(i, 1);
    const a = sim.actor(s.from) ?? (s.tower ? s.tower : null); if (!a) continue;
    const list = listOf(s.zone), Z = { town: list.filter((q) => q.side === "town"), foe: list.filter((q) => q.side === "foe") };
    land(sim, a, ab, foe && foe.hp > 0 ? foe : null, { x: s.tx, z: s.tz }, Z);
  }
}
