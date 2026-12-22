// The town as an estate: placing and raising buildings, roads, the shops' stock, and every coin in and out of the treasury.

import { clamp, sum } from "../core/util.js";
import { LAND, WATER } from "./map.js";
import { assignJobs, moodHit } from "./people.js";
import { gearTier } from "./relics.js";

export const MAX_LEVEL = 3;
/** What a level multiplies a building's homes, beds, produce and services by. */
export const grow = (level) => 1 + 0.6 * (level - 1);
export const buildTime = (def) => 5 + (def.size[0] * def.size[1]) * 0.7;

// ---------------------------------------------------------------- the ground plan
export const footprint = (def, rot) => (rot % 2 ? [def.size[1], def.size[0]] : def.size);
/** The tile in front of a building's door. Rotation 0 faces +z (lower left on the first view), then +x, -z, -x. */
export function doorOf(sim, b) {
  const [w, d] = footprint(sim.reg.get("buildings", b.def), b.rot), mx = b.x + Math.floor(w / 2) + 0.5 * (w % 2 ? 1 : 0), mz = b.z + Math.floor(d / 2) + 0.5 * (d % 2 ? 1 : 0);
  const cx = w % 2 ? mx : b.x + w / 2 - 0.5, cz = d % 2 ? mz : b.z + d / 2 - 0.5;
  return [{ x: cx, z: b.z + d + 0.5 }, { x: b.x + w + 0.5, z: cz }, { x: cx, z: b.z - 0.5 }, { x: b.x - 0.5, z: cz }][b.rot];
}
export const centre = (sim, b) => { const [w, d] = footprint(sim.reg.get("buildings", b.def), b.rot); return { x: b.x + w / 2, z: b.z + d / 2 }; };
const needsDoor = (def) => def.size[0] * def.size[1] > 1 && def.category !== "beauty";

/** Rebuild everything derived from the list of buildings: who stands where, walking costs, beauty. */
export function layout(sim) {
  const m = sim.map, S = sim.S; sim.grid = new Int32Array(m.N * m.N); sim.doors = new Map();
  for (const b of S.buildings) {
    const def = sim.bdef(b), [w, d] = footprint(def, b.rot);
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) sim.grid[m.idx(b.x + i + 0.5, b.z + j + 0.5)] = b.id;
    if (needsDoor(def)) { const p = doorOf(sim, b); sim.doors.set(m.idx(p.x, p.z), b.id); }
  }
  const open = new Map(S.buildings.map((b) => [b.id, !!sim.bdef(b).open]));
  m.recost((k) => sim.grid[k] && !open.get(sim.grid[k]), (k) => sim.road[k]); sim.reach = reachable(sim);
  sim.beauty = Math.round(sum(S.buildings, (b) => (b.done && !b.ruined ? (sim.bdef(b).beauty ?? 0) * grow(b.level) : 0)) * (1 + sim.bonus("beauty")) + S.roads.length * 0.04);
  sim.homes = Math.floor(sum(S.buildings, (b) => (b.done && !b.ruined ? (sim.bdef(b).homes ?? 0) * grow(b.level) : 0)));
  sim.beds = Math.floor(sum(S.buildings, (b) => (b.done && !b.ruined ? (sim.bdef(b).beds ?? 0) * grow(b.level) : 0)));
  sim.layoutRev = (sim.layoutRev ?? 0) + 1;
}

/** Every tile that can be walked to from the sky gate; footprint tiles in `walls` count as built on, those in `gone` as cleared. */
export function reachable(sim, walls = null, gone = null) {
  const m = sim.map, N = m.N, seen = new Uint8Array(N * N), g = m.near(m.gate.x, m.gate.z), list = g ? [m.idx(g.x, g.z)] : []; if (list.length) seen[list[0]] = 1;
  while (list.length) { const k = list.pop(), x = k % N, z = (k / N) | 0, h = m.step(k); for (let d = 0; d < 4; d++) { const nx = x + (d === 0 ? 1 : d === 1 ? -1 : 0), nz = z + (d === 2 ? 1 : d === 3 ? -1 : 0); if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue; const q = nz * N + nx; if (seen[q] || (m.cost[q] === Infinity && !gone?.has(q)) || walls?.has(q) || Math.abs(m.step(q) - h) > 0.6) continue; seen[q] = 1; list.push(q); } }
  return seen;
}
/** The tile people head for when they visit a building. */
const wayIn = (sim, b) => { const def = sim.reg.get("buildings", b.def), p = needsDoor(def) ? doorOf(sim, b) : def.open ? centre(sim, b) : null; return p ? sim.map.idx(p.x, p.z) : -1; };
const tilesOf = (sim, b) => { const m = sim.map, [w, d] = footprint(sim.reg.get("buildings", b.def), b.rot), out = new Set(); for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) out.add(m.idx(b.x + i + 0.5, b.z + j + 0.5)); return out; };
/** What a new building would wall in, by name, or null. was: the building itself where it stands now, if it is being moved. */
function cutOff(sim, b, was = null) {
  const m = sim.map, seen = reachable(sim, tilesOf(sim, b), was && tilesOf(sim, was)), k = wayIn(sim, b); if (k >= 0 && !seen[k]) return "its own door"; for (const o of sim.S.buildings) { if (o === was) continue; const q = wayIn(sim, o); if (q >= 0 && sim.reach[q] && !seen[q]) return `the ${sim.bdef(o).name.toLowerCase()}`; }
  for (const [id, s] of Object.entries(m.sites)) { const L = Math.hypot(s.x, s.z), p = m.near(s.x - (s.x / L) * 2.1, s.z - (s.z / L) * 2.1); const q = p && m.idx(p.x, p.z); if (p && sim.reach[q] && !seen[q]) return sim.reg.get("dungeons", id).name; } return null;
}
/** Can people get to it at all? A road taken up over water can strand a building. */
export const canReach = (sim, b) => { const k = wayIn(sim, b); return k < 0 || !!sim.reach[k]; };
/** Someone who cannot walk where they want: if they are walled in, set them down outside the hall. */
export function rescue(sim, a) { const k = sim.map.idx(a.x, a.z); if (k >= 0 && sim.reach[k]) return; const hall = sim.S.buildings.find((b) => sim.bdef(b).fixed), g = sim.map.gate, p = hall && canReach(sim, hall) ? doorOf(sim, hall) : sim.map.near(g.x, g.z); if (!p) return; sim.fx("town", "arcane/blink-in", p, { scale: 0.7 }); a.x = a.px = p.x; a.z = a.pz = p.z; a.y = sim.map.heightAt(p.x, p.z); a.path = null; }

/** May a building stand here? was: the building itself, if it is only being moved: then it is not in its own way, and the town may have it. */
export function canPlace(sim, id, x, z, rot = 0, was = null) {
  const def = sim.reg.get("buildings", id), m = sim.map, S = sim.S, [w, d] = footprint(def, rot), claim = sim.rank.claim, tiles = [], taken = (k) => sim.grid[k] && sim.grid[k] !== was?.id, doors = was ? new Set(S.buildings.filter((o) => o !== was && needsDoor(sim.bdef(o))).map((o) => { const p = doorOf(sim, o); return m.idx(p.x, p.z); })) : sim.doors; let why = null;
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
    const px = x + i + 0.5, pz = z + j + 0.5, k = m.idx(px, pz); let bad = null;
    if (k < 0 || m.kind[k] !== LAND) bad = m.kind[k] === WATER ? "That is water" : "There is no ground there";
    else if (m.reserved[k] || m.h[k] !== 0) bad = "The ground is too rough";
    else if (Math.hypot(px, pz) > claim) bad = "Outside the town's land. A higher rank claims more";
    else if (taken(k)) bad = "Something stands there already";
    else if (doors.has(k)) bad = "That would block a door";
    tiles.push({ x: x + i, z: z + j, ok: !bad }); why ??= bad;
  }
  if (!why && needsDoor(def)) { const p = doorOf(sim, { def: id, x, z, rot }), k = m.idx(p.x, p.z); if (k < 0 || m.kind[k] !== LAND || (taken(k) && !sim.bdef(sim.building(sim.grid[k])).open) || m.h[k] !== 0) why = "The door would be blocked. Turn it with R"; }
  if (!why && !def.open) { const cut = cutOff(sim, { def: id, x, z, rot }, was); if (cut) why = `That would cut off the way to ${cut}`; }
  if (was) return { ok: !why, why, tiles, door: needsDoor(def) ? doorOf(sim, { def: id, x, z, rot }) : null };
  if ((def.rank ?? 0) > S.rank) why = `Needs the rank of ${sim.reg.all("ranks")[def.rank].name.toLowerCase()}`;
  const n = S.buildings.filter((b) => b.def === id).length;
  if (def.unique && n) why = "The town needs only one"; else if (def.max && n >= def.max) why = `The town can have ${def.max}`;
  return { ok: !why, why, tiles, door: needsDoor(def) ? doorOf(sim, { def: id, x, z, rot }) : null };
}

export function priceOf(sim, id, level = 1) {
  const def = sim.reg.get("buildings", id), k = (1 - Math.min(0.6, sim.bonus("build"))) * [0, 1, 2.4, 6][level], out = {};
  for (const [r, n] of Object.entries(def.cost)) out[r] = Math.ceil(n * k);
  if (level === 3) out.essence = (out.essence ?? 0) + 8;
  return out;
}
export const canAfford = (sim, cost) => Object.entries(cost).every(([r, n]) => (r === "gold" ? sim.S.gold : sim.S.res[r]) >= n);
export const missing = (sim, cost) => Object.entries(cost).filter(([r, n]) => (r === "gold" ? sim.S.gold : sim.S.res[r]) < n).map(([r]) => (r === "gold" ? "gold" : sim.reg.get("resources", r).name.toLowerCase()));

// ---------------------------------------------------------------- money
export function earn(sim, n, why, at = null) { n = Math.round(n); if (n <= 0) return 0; sim.S.gold += n; const t = sim.S.ledger.today; t[why] = (t[why] ?? 0) + n; sim.count("income", n); sim.S.mayor.xp += n * 0.1; if (at) sim.emit({ k: "coin", zone: at.zone ?? "town", x: at.x, y: at.y ?? 1, z: at.z, n }); return n; }
export function spend(sim, n, why) { n = Math.round(n); sim.S.gold -= n; const t = sim.S.ledger.today; t[why] = (t[why] ?? 0) - n; }
export function pay(sim, cost, why) { for (const [r, n] of Object.entries(cost)) if (r === "gold") spend(sim, n, why); else sim.S.res[r] -= n; }
export function stock(sim, r, n) { sim.S.res[r] = Math.max(0, (sim.S.res[r] ?? 0) + n); }

// ---------------------------------------------------------------- building
export function place(sim, id, x, z, rot, { free = false, done = false } = {}) {
  const def = sim.reg.get("buildings", id), S = sim.S, m = sim.map, [w, d] = footprint(def, rot);
  const b = { id: S.nextId++, def: id, x, z, rot, level: 1, built: done ? 1 : 0, done, hp: def.hp ?? 220 + def.size[0] * def.size[1] * 25, seed: sim.rng.int(1, 1e6), stock: {}, craft: null, sold: 0, takings: 0, served: 0 };
  b.maxHp = b.hp; S.buildings.push(b); settleOn(sim, b);
  if (!free) sim.emit({ k: "placed", id: b.id });
  return b;
}
/** Clear the ground a building has just been put on: trees, roads, and whoever stood there. */
function settleOn(sim, b) {
  const S = sim.S, m = sim.map, def = sim.bdef(b), fell = (k) => { if (m.tree[k]) { m.tree[k] = 0; S.felled.push(k); } };
  for (const k of tilesOf(sim, b)) { fell(k); if (sim.road[k]) { sim.road[k] = 0; S.roads = S.roads.filter((q) => q !== k); } }
  if (needsDoor(def)) { const p = doorOf(sim, b); fell(m.idx(p.x, p.z)); }
  layout(sim);
  // nobody is left standing in a wall
  for (const a of S.actors) if (a.zone === "town" && !a.inside && !m.walkable(a.x, a.z)) { const p = m.near(a.x, a.z); if (p) { a.x = a.px = p.x; a.z = a.pz = p.z; a.path = null; } }
}
/** May this building be moved here? As canPlace, and a few times when it must stay put. */
export function canMove(sim, id, x, z, rot = 0) {
  const b = sim.building(id); if (!b) return { ok: false, why: "It is gone", tiles: [] }; const can = canPlace(sim, b.def, x, z, rot, b), S = sim.S;
  if (S.cup?.on?.b === id) return { ...can, ok: false, why: "Not in the middle of a tournament" }; if (S.raid?.phase === "fight") return { ...can, ok: false, why: "Not while raiders are in the town" }; return can;
}
/** Move a building, free and at once. Its level, stock and people come along; only the ground plan changes. */
export function moveBuilding(sim, id, x, z, rot = 0) {
  const can = canMove(sim, id, x, z, rot); if (!can.ok) return can; const S = sim.S, m = sim.map, b = sim.building(id); if (b.x === x && b.z === z && b.rot === rot) return { ok: true, same: true };
  const old = tilesOf(sim, b); b.x = x; b.z = z; b.rot = rot; settleOn(sim, b); const now = tilesOf(sim, b), door = m.near(doorOf(sim, b).x, doorOf(sim, b).z);
  for (const a of S.actors) {
    if (a.zone !== "town") continue; const mine = a.task?.b === id || a.work === id || a.home === id;
    if (a.inside === id) { if (door) { a.x = a.px = door.x; a.z = a.pz = door.z; a.y = m.heightAt(door.x, door.z); } continue; } // they noticed nothing
    if (a.kind === "vil" && mine) { a.mode = null; a.path = null; a.at = null; continue; } // sets out again from here
    if (a.task?.b === id) { a.task = null; a.busy = false; a.path = null; a.pause = 0.5; if (typeof a.work === "string") a.work = null; continue; }
    if (a.path?.slice(a.pi).some((p) => { const k = m.idx(p.x, p.z); return now.has(k) || old.has(k); })) { const to = a.path.at(-1); if (!sim.walk(a, to.x, to.z)) a.path = null; } // round it
  }
  const c = centre(sim, b); sim.fx("town", "impacts/heavy-landing", { x: c.x, y: 0, z: c.z }, { scale: 0.7 }); sim.sfx("build", { zone: "town", ...c }); sim.count("moved"); sim.emit({ k: "placed", id }); return { ok: true };
}
export function build(sim, id, x, z, rot = 0) {
  const can = canPlace(sim, id, x, z, rot); if (!can.ok) return can;
  const cost = priceOf(sim, id); if (!canAfford(sim, cost)) return { ok: false, why: `Not enough ${missing(sim, cost).join(" or ")}` };
  pay(sim, cost, "building"); const b = place(sim, id, x, z, rot);
  const c = centre(sim, b); sim.fx("town", "impacts/heavy-landing", { x: c.x, y: 0, z: c.z }, { scale: 0.7 }); sim.sfx("build", { zone: "town", ...c });
  return { ok: true, id: b.id };
}
export function pave(sim, x, z, on = true) {
  const m = sim.map, S = sim.S, k = m.idx(x, z);
  if (k < 0 || Math.hypot(x, z) > sim.rank.claim + 6 || !(m.kind[k] === LAND || m.kind[k] === WATER) || m.reserved[k]) return { ok: false, why: "A road can't go there" };
  if (on) {
    if (sim.road[k]) return { ok: false }; if (sim.grid[k]) return { ok: false, why: "Something stands there already" };
    const cost = m.kind[k] === WATER && !m.bridge[k] ? 12 : 2; if (S.gold < cost) return { ok: false, why: "Not enough gold" };
    spend(sim, cost, "building"); sim.road[k] = 1; S.roads.push(k); if (m.tree[k]) { m.tree[k] = 0; S.felled.push(k); }
  } else { if (!sim.road[k]) return { ok: false }; sim.road[k] = 0; S.roads = S.roads.filter((q) => q !== k); }
  layout(sim); return { ok: true };
}
/** Can this building be raised a level now? { ok, why, cost, level } */
export function canUpgrade(sim, b) {
  const def = sim.bdef(b), level = b.level + 1; if (def.fixed) return { ok: false, why: "The hall grows with the town's rank" };
  if (def.category === "beauty" || level > MAX_LEVEL) return { ok: false, why: "Fully grown", max: true };
  const need = Math.min(5, (def.rank ?? 0) + (level === 2 ? 1 : 3)), cost = priceOf(sim, b.def, level);
  if (S_rank(sim) < need) return { ok: false, why: `Needs the rank of ${sim.reg.all("ranks")[need].name.toLowerCase()}`, cost, level };
  if (!b.done) return { ok: false, why: "Still being built", cost, level };
  if (!canAfford(sim, cost)) return { ok: false, why: `Not enough ${missing(sim, cost).join(" or ")}`, cost, level };
  return { ok: true, cost, level };
}
const S_rank = (sim) => sim.S.rank;
export function upgrade(sim, id) {
  const b = sim.building(id), can = canUpgrade(sim, b); if (!can.ok) return can;
  pay(sim, can.cost, "building"); b.level = can.level; b.done = false; b.built = 0.35; b.maxHp = Math.round(b.maxHp * 1.4); b.hp = b.maxHp; layout(sim); sim.sfx("build", { zone: "town", ...centre(sim, b) }); sim.emit({ k: "placed", id: b.id });
  return { ok: true };
}
export const repairCost = (sim, b) => ({ gold: Math.ceil((priceOf(sim, b.def, b.level).gold ?? 60) * 0.35) });
export function repair(sim, id) { const b = sim.building(id), cost = repairCost(sim, b); if (!b.ruined) return { ok: false, why: "It is in good order" }; if (!canAfford(sim, cost)) return { ok: false, why: "Not enough gold" }; pay(sim, cost, "building"); b.ruined = false; b.done = false; b.built = 0.3; b.hp = b.maxHp; layout(sim); return { ok: true }; }
export function demolish(sim, id) {
  const b = sim.building(id), def = b && sim.bdef(b); if (!b || def.fixed) return { ok: false, why: "The town hall stays" };
  const back = Math.floor((priceOf(sim, b.def).gold ?? 0) * 0.4); if (back) earn(sim, back, "other"); const c = centre(sim, b);
  for (const a of sim.S.actors) { if (a.inside === b.id || a.task?.b === b.id) { a.inside = null; a.task = null; a.busy = false; } if (a.work === b.id) a.work = null; if (a.home === b.id) a.home = null; }
  sim.S.buildings = sim.S.buildings.filter((q) => q !== b); layout(sim); assignJobs(sim); sim.fx("town", "explosions/dirt-explosion", { ...c, y: 0 }, { scale: 0.8 }); sim.sfx("thud", { zone: "town", ...c }); return { ok: true, back };
}
/** Blows that land among buildings (raids). */
export function hitBuildings(sim, spot, r, n) { for (const b of sim.S.buildings) { const c = centre(sim, b), [w, d] = footprint(sim.bdef(b), b.rot); if (!b.ruined && Math.abs(c.x - spot.x) < w / 2 + r * 0.6 && Math.abs(c.z - spot.z) < d / 2 + r * 0.6) damage(sim, b, n * 0.8); } }
export function damage(sim, b, n) {
  if (b.ruined || !b.done) n *= 1.4; b.hp -= n; b.hurt = 0.25; const c = centre(sim, b);
  if (sim.rng.chance(0.3)) sim.fx("town", "impacts/bullet-impact", { ...c, y: 0.6 }, { scale: 0.7 });
  if (b.hp > 0) return; b.hp = 0;
  if (sim.bdef(b).fixed) { b.hp = b.maxHp * 0.5; const loss = Math.floor(sim.S.gold * 0.15); spend(sim, loss, "raids"); sim.S.renown = Math.max(0, sim.S.renown - 5); sim.log(`Raiders broke into the town hall and took ${loss} gold.`, "skull", { big: true, tone: "bad" }); return; }
  b.ruined = true; b.stock = {}; layout(sim); sim.fx("town", "explosions/barrel-explosion", { ...c, y: 0 }); sim.sfx("boom", { zone: "town", ...c });
  for (const a of sim.S.actors) if (a.inside === b.id) { a.inside = null; a.busy = false; a.task = null; }
  sim.log(`The ${sim.bdef(b).name.toLowerCase()} is in ruins. Repair it to open again.`, "hammer", { big: true, tone: "bad", at: c });
}

// ---------------------------------------------------------------- shops
export const shopSlots = (def) => (def.services ?? []).filter((s) => s.type === "shop").flatMap((s) => s.sells);
export const catalogue = (sim, b) => { const slots = shopSlots(sim.bdef(b)); return slots.length ? sim.reg.all("items").filter((i) => slots.includes(i.slot) && !i.relic && i.tier <= b.level * 2).sort((p, q) => p.tier - q.tier) : []; };
export const staffing = (sim, b) => { const need = sim.bdef(b).workers ?? 0; return need ? clamp((b.staff ?? 0) / need, 0, 1) : 1; };
export const isOpen = (sim, b) => b.done && !b.ruined && staffing(sim, b) > 0;
export const priceTag = (sim, item) => Math.round(item.price * (1 + sim.S.tax.sales / 100));
/** How many of an item the shop would like on the shelf: what the adventurers now in town could use. */
function wanted(sim, item) {
  let n = 0; for (const a of sim.S.actors) if (a.kind === "adv") { if (item.slot === "potion") n += a.lvl >= (item.tier - 1) * 4 ? 1 : 0; else { const has = gearTier(sim, a, item.slot); if (item.tier > has && item.tier <= has + 2 && a.gold + 60 + a.lvl * 25 > item.price * 0.6) n++; } }
  return item.slot === "potion" ? Math.min(8, n + 1) : Math.min(3, Math.ceil(n * 0.6));
}
function runShop(sim, b, dt) {
  const def = sim.bdef(b), list = catalogue(sim, b); if (!list.length) return;
  if (!b.craft) {
    if ((b.look ?? 0) > sim.S.time) return; b.look = sim.S.time + 1; // take stock once a second
    let best = null, gap = 0, lacking = null;
    for (const it of list) { const g = wanted(sim, it) - (b.stock[it.id] ?? 0) + it.tier * 0.05; if (g < 0.5 || wanted(sim, it) <= (b.stock[it.id] ?? 0)) continue; if (!canAfford(sim, it.cost)) { lacking ??= missing(sim, it.cost)[0]; continue; } if (g > gap) { gap = g; best = it; } }
    b.lacks = best ? null : lacking; if (!best) return;
    pay(sim, best.cost, "goods"); b.craft = { item: best.id, t: 0, T: def.craft * (0.7 + best.tier * 0.3) };
  }
  b.craft.t += dt * staffing(sim, b) * (1 + 0.25 * (b.level - 1)) * (1 + sim.bonus("craft"));
  if (b.craft.t >= b.craft.T) { b.stock[b.craft.item] = (b.stock[b.craft.item] ?? 0) + 1; b.craft = null; sim.count("crafted"); }
}
/** An adventurer pays for something in a building: the shopkeeper's share, the town's share and the sales tax. */
export function charge(sim, a, b, price, what) {
  const tax = (price * sim.S.tax.sales) / 100, total = Math.round(price + tax); if (a.gold < total) return false;
  a.gold -= total; a.spent += total; const share = price * Math.min(0.95, 0.5 + sim.bonus("shop")), c = centre(sim, b);
  const n = Math.round(share + tax); earn(sim, share, "shops"); earn(sim, tax, "sales tax", null); if (n > 0) sim.emit({ k: "coin", zone: "town", x: c.x, y: 1.6, z: c.z, n });
  b.takings += n; b.sold++; sim.count("sales"); sim.sfx("coin", { zone: "town", ...c }); moodHit(sim, a, sim.S.tax.sales - 15, 0.22);
  return true;
}

// ---------------------------------------------------------------- the clock
export function newDay(sim) {
  const S = sim.S, vils = sim.villagers();
  const eat = Math.round(vils.length * 0.8), had = S.res.food ?? 0; stock(sim, "food", -eat); sim.hungry = had < eat; if (sim.hungry) sim.log("The larder is empty. Villagers are going hungry.", "wheat", { tone: "bad", big: true });
  earn(sim, vils.filter((v) => v.home).length * S.tax.house, "house tax");
  const keep = Math.round(sum(S.buildings, (b) => (b.done ? (sim.bdef(b).cost.gold ?? 0) * 0.016 * b.level + (b.staff ?? 0) * 1.5 : 0))); spend(sim, Math.min(keep, Math.max(0, S.gold)), "upkeep");
  S.ledger.days.push({ day: sim.day - 1, ...S.ledger.today, gold: S.gold }); if (S.ledger.days.length > 40) S.ledger.days.shift(); S.ledger.today = {};
  sim.emit({ k: "day", n: sim.day });
}
export function tick(sim, dt) {
  const S = sim.S, m = sim.mayor; let finished = false;
  for (const b of S.buildings) {
    const def = sim.bdef(b); if (b.hurt > 0) b.hurt -= dt;
    if (!b.done) {
      const c = centre(sim, b), near = m && m.zone === "town" && Math.hypot(m.x - c.x, m.z - c.z) < 5; b.built += (dt / (buildTime(def) * (0.8 + b.level * 0.2))) * (near ? 1.8 : 1);
      if (b.built >= 1) { b.built = 1; b.done = true; finished = true; if (b.level === 1 && !b.counted) { b.counted = true; S.renown += def.renown ?? 1; sim.count("built"); S.mayor.xp += 8; } sim.fx("town", "ui/confetti", { ...c, y: 1.2 }, { scale: 0.8 }); sim.sfx("done", { zone: "town", ...c }); sim.log(b.level > 1 ? `The ${def.name.toLowerCase()} has been raised to level ${b.level}.` : `The ${def.name.toLowerCase()} is finished.`, def.icon, { tone: "good", at: c }); }
      continue;
    }
    if (b.ruined) continue;
    if (!S.raid && b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.03 * dt);
    if (def.produce) for (const [r, n] of Object.entries(def.produce)) {
      const season = r === "food" ? [1, 1.35, 1.2, 0.45][sim.season] : r === "herbs" ? [1.2, 1.1, 1, 0.6][sim.season] : 1;
      b.make ??= {}; b.make[r] = (b.make[r] ?? 0) + (n * grow(b.level) * staffing(sim, b) * season * (sim.town.yields?.[r] ?? 1) * (1 + sim.bonus("produce")) * dt) / 120;
      if (b.make[r] >= 1) { const w = Math.floor(b.make[r]); b.make[r] -= w; stock(sim, r, w); }
    }
    if (def.craft && isOpen(sim, b)) runShop(sim, b, dt);
    if (def.influence) S.mayor.influence = Math.min(100, S.mayor.influence + def.influence * 0.35 * dt);
    if (def.tower && S.raid?.phase === "fight" && isOpen(sim, b) && (b.cd ?? 0) < S.time) {
      const ab = sim.reg.get("abilities", def.tower), c = centre(sim, b); let foe = null, bd = ab.range + b.level; for (const a of S.actors) if (a.side === "foe" && a.zone === "town" && a.hp > 0) { const d = Math.hypot(a.x - c.x, a.z - c.z); if (d < bd) { bd = d; foe = a; } }
      if (foe) { b.cd = S.time + ab.cd; const lvl = Math.max(1, S.raid.lvl * 0.8); sim.shots.push({ zone: "town", from: null, tower: { id: null, kind: "vil", def: def.villager ?? "guard", side: "town", lvl, zone: "town", x: c.x, y: 0, z: c.z, status: [], size: 1, tally: { damage: 0, healed: 0 }, seed: 1 }, ab: ab.id, at: foe.id, x: c.x, y: 2.2, z: c.z, tx: foe.x, tz: foe.z, d0: Math.max(1, bd), age: 0, n: ++sim.shotN }); sim.sfx(ab.sfx, { zone: "town", ...c }); }
    }
  }
  if (finished) { layout(sim); assignJobs(sim); }
}
