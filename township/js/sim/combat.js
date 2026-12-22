// Fighting, the same for a dungeon room and for a raid on the town: a zone is a list of actors on two sides ("town" and "foe").
// Actors pick targets, step in or keep their distance, and use abilities, which are data (packs/base/combat.js). Every visible moment
// is sent out as an event (sim.emit); nothing here knows how it will be drawn.

import { clamp, dist } from "../core/util.js";

const TIER_LEVEL = (l) => l - 1;
/** How much sturdier and fiercer common monsters are than their numbers in the packs (tools/duel.mjs shows what this does). */
const MOB = { hp: 1.3, atk: 1.12 };

/** What an actor fights with now: level, gear, traits, the mayor's perks and statuses. */
export function stats(sim, a) {
  const d = sim.defOf(a), L = TIER_LEVEL(a.lvl), foe = a.side === "foe", hero = a.kind === "adv";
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
  for (const s of a.status ?? []) { const sd = sim.reg.get("statuses", s.id); atk *= sd.atk ?? 1; def *= sd.def ?? 1; speed *= sd.speed ?? 1; haste *= sd.haste ?? 1; }
  return { hp: Math.round(hp), atk, def, crit, speed, haste };
}
export const refreshHp = (sim, a) => { const m = stats(sim, a).hp; if (a.maxHp && m !== a.maxHp) a.hp = clamp((a.hp / a.maxHp) * m, a.hp > 0 ? 1 : 0, m); a.maxHp = m; };

const KITS = new WeakMap(); // definition -> level -> abilities
/** Abilities this actor may use now, best first; the basic blow is always last. */
function kit(sim, a) {
  const d = sim.defOf(a); let byLevel = KITS.get(d); if (!byLevel) KITS.set(d, (byLevel = new Map())); if (byLevel.has(a.lvl)) return byLevel.get(a.lvl); const list = [];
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

export function hurt(sim, a, amount, from, { crit = false, quiet = false } = {}) {
  if (a.hp <= 0) return 0;
  amount = Math.max(1, Math.round(amount)); a.hp -= amount; a.flash = 0.18;
  if (from) { a.lastHit = from.id; if (!a.target || sim.rng.chance(a.boss ? 0.15 : 0.3)) a.target = from.id; if (from.kind === "adv") from.tally.damage += amount; }
  if (!quiet || crit) sim.emit({ k: "hit", zone: a.zone, id: a.id, x: a.x, y: a.y, z: a.z, n: amount, crit, foe: a.side === "foe", by: from?.id ?? null });
  if (a.boss && !a.enraged && a.hp > 0 && a.hp < a.maxHp * (sim.defOf(a).enrage ?? 0)) { a.enraged = true; sim.emit({ k: "enrage", zone: a.zone, id: a.id }); sim.fx(a.zone, "lightning/charge-up", a, { scale: 1.4 }); sim.sfx("roar", a); }
  if (a.hp <= 0) { a.hp = 0; a.cast = null; a.status = []; a.dead = 0.0001; sim.emit({ k: "die", zone: a.zone, id: a.id, x: a.x, y: a.y, z: a.z, boss: a.boss, by: from?.id ?? null }); sim.fx(a.zone, a.side === "foe" ? (a.boss ? "explosions/implosion" : "spawn/poof") : "spawn/soul-rise", a, { scale: a.boss ? 1.6 : 0.8 }); sim.sfx("die", a); sim.onDeath(a, from); }
  return amount;
}
export function heal(sim, a, amount, from = null) {
  if (a.hp <= 0) return;
  const was = a.hp; a.hp = Math.min(a.maxHp, a.hp + amount); const n = Math.round(a.hp - was);
  if (n > 0) sim.emit({ k: "heal", zone: a.zone, id: a.id, x: a.x, y: a.y, z: a.z, n });
  if (from?.kind === "adv") from.tally.healed += n;
}

function strike(sim, a, st, foe, ab, mul = 1) {
  const d = stats(sim, foe), crit = sim.rng.chance(st.crit + (ab.crit ?? 0));
  const dealt = hurt(sim, foe, st.atk * (ab.power ?? 1) * mul * sim.rng.range(0.88, 1.12) * (crit ? 1.8 : 1) * (42 / (42 + d.def)), a, { crit });
  if (ab.fx?.hit) sim.fx(foe.zone, crit && !ab.fx.hit.id ? "impacts/crit-hit" : ab.fx.hit, foe, { dir: [foe.x - a.x, foe.z - a.z] });
  if (ab.status && sim.rng.chance(ab.status.p ?? 1)) applyStatus(sim, foe, ab.status.id, ab.status.t, a);
  return dealt;
}
const within = (list, p, r) => list.filter((q) => q.hp > 0 && dist(p, q) <= r + (q.size ?? 1) * 0.2);

/** An ability lands. spot: where; foe: the chosen target (it may have died meanwhile). */
function land(sim, a, ab, foe, spot, Z) {
  const st = stats(sim, a), foes = a.side === "foe" ? Z.town : Z.foe, friends = a.side === "foe" ? Z.foe : Z.town;
  if (ab.shake) sim.emit({ k: "shake", zone: a.zone, n: ab.shake });
  if (ab.sfx) sim.sfx(ab.sfx, a);
  if (ab.kind === "summon") {
    for (let i = 0; i < ab.summon.n; i++) { if (friends.filter((f) => f.hp > 0).length > 11) break; const ang = sim.rng.range(0, 6.28), m = sim.spawnMob(ab.summon.mob, a.zone, a.x + Math.cos(ang) * 1.3, a.z + Math.sin(ang) * 1.3, a.lvl, { side: a.side, life: ab.summon.life }); if (ab.fx?.area) sim.fx(a.zone, ab.fx.area, m); (a.side === "foe" ? Z.foe : Z.town).push(m); }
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
        land(sim, a, ab, foe, ab.range === 0 || (ab.kind === "area" && ab.range < 1.3) ? { x: a.x, z: a.z } : spot, Z);
      }
    }
    return;
  }
  a.think = (a.think ?? 0) - dt;
  let foe = sim.actor(a.target);
  if (!foe || foe.hp <= 0 || foe.zone !== a.zone || a.think <= 0) {
    a.think = 0.8 + sim.rng.next() * 0.5;
    let best = null, bs = 1e9; for (const f of foes) { if (f.hp <= 0) continue; const front = sim.defOf(f).role === "front" ? -1.2 : 0, s = dist(a, f) + front + (f.id === a.target ? -1.5 : 0); if (s < bs) { bs = s; best = f; } }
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
    if (ab.kind === "summon" && friends.filter((f) => f.hp > 0).length > 7) continue;
    if (!["heal", "buff", "summon"].includes(ab.kind) && d > (ab.range ?? 1) + reach) continue;
    a.cd[ab.id] = sim.S.time + (ab.cd * sim.rng.range(0.92, 1.12)) / st.haste;
    a.cast = { id: ab.id, t: ab.windup ?? 0.2, T: ab.windup ?? 0.2, at: foe.id, spot: { x: foe.x, z: foe.z } }; face(a, foe);
    if (ab.fx?.cast) sim.fx(a.zone, ab.fx.cast, a, { dir: [foe.x - a.x, foe.z - a.z] });
    if (ab.pri && a.kind !== "mob") sim.emit({ k: "skill", zone: a.zone, id: a.id, name: ab.name });
    return;
  }
  const keep = sim.defOf(a).keep, want = keep ? keep : (sim.reg.get("abilities", sim.defOf(a).basic).range + reach) * 0.85;
  if (d > want) sim.approach(a, foe, st.speed * dt, want);
  else if (keep && d < keep * 0.55) sim.approach(a, { x: a.x * 2 - foe.x, z: a.z * 2 - foe.z }, st.speed * 0.6 * dt, 0);
  face(a, foe);
}
export const face = (a, b) => { const dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 1e-4) a.dir = Math.atan2(dx, dz); };

/** Step one zone's fight. */
export function fight(sim, zone, list, dt) {
  const Z = { town: [], foe: [] };
  for (const a of list) if (a.hp > 0 && a.side) Z[a.side].push(a);
  for (const a of list) {
    if (a.flash > 0) a.flash -= dt; if (a.swing > 0) a.swing -= dt;
    if (a.hp <= 0) continue;
    if (a.life !== undefined && (a.life -= dt) <= 0) { a.hp = 0; a.dead = 0.0001; sim.fx(zone, "spawn/poof", a, { scale: 0.6 }); continue; }
    for (let i = a.status.length - 1; i >= 0; i--) {
      const s = a.status[i], sd = sim.reg.get("statuses", s.id); s.t -= dt;
      if (sd.dot || sd.hot) { s.tick = (s.tick ?? 0) + dt; if (s.tick >= 1) { s.tick -= 1; if (sd.hot) heal(sim, a, a.maxHp * sd.hot); else hurt(sim, a, s.pow * sd.dot * (42 / (42 + stats(sim, a).def * 0.5)), null, { quiet: false }); if (a.hp <= 0) break; } }
      if (s.t <= 0) a.status.splice(i, 1);
    }
    if (a.hp <= 0 || a.busy) continue;
    if (a.kind === "adv" && a.hp < a.maxHp * 0.38) sim.quaff(a);
    act(sim, a, Z, dt);
  }
  // elbow room
  const live = [...Z.town, ...Z.foe].filter((a) => a.hp > 0 && !a.busy);
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j], dx = b.x - a.x, dz = b.z - a.z, m = 0.28 * ((a.size ?? 1) + (b.size ?? 1)), d2 = dx * dx + dz * dz; if (d2 >= m * m) continue;
    const d = Math.sqrt(d2) || 0.01, push = ((m - d) / d) * 0.5 * Math.min(1, dt * 6), wa = b.boss ? 1.8 : a.boss ? 0.2 : 1; sim.shove(a, -dx * push * wa, -dz * push * wa); sim.shove(b, dx * push * (2 - wa), dz * push * (2 - wa));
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
