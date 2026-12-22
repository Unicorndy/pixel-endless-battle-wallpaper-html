// Dungeons: parties gather at the entrance, go down room by room, and come back with gold, goods and stories, or don't. A dungeon left
// alone gathers threat; every few days the most threatening one sends raiders to the town. Rooms are real fights (combat.js) whether or not anyone is watching.

import { clamp, dist } from "../core/util.js";
import { ROOM } from "./sim.js";
import { DAY } from "./sim.js";
import { averageLevel, gainXp, moodHit, openWith, potionCount } from "./people.js";
import { centre, damage, earn, footprint, spend, stock } from "./town.js";
import { refreshHp } from "./combat.js";

export const partySize = (sim) => 3 + openWith(sim, "guild").reduce((n, b) => n + 1 + (b.level > 2 ? 1 : 0), 0);
/** The monsters' level on a floor; every time a dungeon is cleared it goes 3 levels deeper. */
export function floorLevel(sim, id, floor) { const d = sim.reg.get("dungeons", id), [a, b] = d.levels; return Math.round(a + ((b - a) * (floor - 1)) / Math.max(1, d.floors - 1) + (sim.S.dungeons[id].clears ?? 0) * 3); }
export const bossOf = (sim, id) => { const d = sim.reg.get("dungeons", id); return d.bosses[(sim.S.dungeons[id].clears ?? 0) % d.bosses.length]; };

/** The dungeon that suits an adventurer best now, or null. */
export function suit(sim, a) {
  let best = null; const t = sim.reg.find("traits", a.trait)?.bonus ?? {};
  for (const [id, D] of Object.entries(sim.S.dungeons)) { if (!D.charted) continue; const low = floorLevel(sim, id, 1), high = floorLevel(sim, id, sim.reg.get("dungeons", id).floors); if (a.lvl < low - 1) continue;
    const glory = !sim.S.bosses[bossOf(sim, id)] && a.lvl >= high - 1; // a boss nobody has beaten, and they fancy their chances
    const s = 30 + Math.min(low, 40) * 0.9 - Math.max(0, a.lvl - high) * (glory ? 1 : 4) + (glory ? 15 : 0) + Math.min(30, D.bounty * 0.08 * (t.bounty ?? 1)) + D.threat * 0.14 + (sim.S.actors.some((o) => o.task?.k === "muster" && o.task.d === id) ? 9 : 0); if (!best || s > best.score) best = { id, score: s }; }
  // clears make everything deeper: beginners can always find something in the shallows of the easiest place
  if (!best) { const id = Object.keys(sim.S.dungeons).filter((k) => sim.S.dungeons[k].charted).sort((p, q) => floorLevel(sim, p, 1) - floorLevel(sim, q, 1))[0]; if (id) best = { id, score: 18 }; }
  return best;
}
export function canChart(sim, id) {
  const c = sim.reg.get("dungeons", id).chart ?? {}, S = sim.S; if (S.dungeons[id].charted) return { ok: false, why: "Already open" };
  if (S.rank < (c.rank ?? 0)) return { ok: false, why: `Needs the rank of ${sim.reg.all("ranks")[c.rank].name.toLowerCase()}` }; if (Object.keys(S.bosses).length < (c.bosses ?? 0)) return { ok: false, why: `Needs ${c.bosses} different bosses beaten` }; if (S.gold < (c.gold ?? 0)) return { ok: false, why: `Costs ${c.gold} gold` }; return { ok: true };
}
export function chart(sim, id) {
  const can = canChart(sim, id); if (!can.ok) return can; const d = sim.reg.get("dungeons", id); spend(sim, d.chart?.gold ?? 0, "expeditions"); sim.S.dungeons[id].charted = true; sim.S.renown += 8; const s = sim.map.sites[id];
  sim.fx("town", "spawn/spawn-portal", { x: s.x, y: s.y, z: s.z }, { scale: 1.4 }); sim.sfx("horn"); sim.log(`${d.name} is charted. Adventurers of level ${d.levels[0]} and up will go.`, d.icon, { big: true, tone: "good", at: s }); return { ok: true };
}
export function postBounty(sim, id, n) { const S = sim.S; if (!openWith(sim, "guild").length) return { ok: false, why: "Bounties need an adventurers' guild" }; if (S.gold < n) return { ok: false, why: "Not enough gold" }; spend(sim, n, "bounties"); S.dungeons[id].bounty += n; sim.log(`${S.dungeons[id].bounty} gold for whoever clears ${sim.reg.get("dungeons", id).name}.`, "scroll"); return { ok: true }; }

// ---------------------------------------------------------------- a run
/** What one of a party has done since they went in: { damage, healed, kills }. */
export function deeds(run, a) { const was = run.base?.[a.id] ?? a.tally, d = (k) => Math.max(0, Math.round((a.tally[k] ?? 0) - (was[k] ?? 0))); return { damage: d("damage"), healed: d("healed"), kills: d("kills") }; }
function begin(sim, id, party) {
  const S = sim.S, run = { id: `run${S.nextId++}`, d: id, party: party.map((a) => a.id), floor: 1, room: 0, phase: "enter", t: 0, gold: 0, res: {}, kills: 0, cleared: 0, start: S.time, seed: sim.rng.int(1, 1e6), boss: false, base: Object.fromEntries(party.map((a) => [a.id, { ...a.tally }])) };
  const d = sim.reg.get("dungeons", id), power = party.reduce((s, a) => s + a.lvl, 0) / party.length + party.length * 0.5 - 1.2 + (party.some((a) => sim.reg.find("traits", a.trait)?.bonus.dungeon) ? 1 : 0);
  run.goal = 1; for (let f = 1; f <= d.floors; f++) if (floorLevel(sim, id, f) <= power + 1) run.goal = f; run.dare = run.goal >= d.floors && power >= floorLevel(sim, id, d.floors) - 1.4 && party.length > 2;
  const s = sim.map.sites[id]; sim.fx("town", "arcane/blink-out", { x: s.x, y: s.y, z: s.z }, { scale: 0.9 }); S.dungeons[id].runs++;
  for (const a of party) { a.task = null; a.zone = run.id; a.path = null; a.y = 0; a.busy = false; a.fighting = false; a.status = []; a.thought = `Is in ${d.name}`; a.target = null; }
  S.runs.push(run); nextRoom(sim, run); sim.emit({ k: "run", id: run.id }); return run;
}
const alive = (sim, run) => run.party.map((id) => sim.actor(id)).filter((a) => a && a.hp > 0 && a.zone === run.id);
const foes = (sim, run) => sim.S.actors.filter((a) => a.zone === run.id && a.side === "foe");

function nextRoom(sim, run) {
  const d = sim.reg.get("dungeons", run.d); for (const a of foes(sim, run)) sim.removeActor(a); for (const a of sim.S.actors.filter((q) => q.zone === run.id && q.life !== undefined)) sim.removeActor(a);
  run.room++; if (run.room > d.rooms) { run.room = 1; run.floor++; } run.boss = run.floor === d.floors && run.room === d.rooms; run.seed = sim.rng.int(1, 1e6); run.phase = "enter"; run.t = 0; sim.shots = sim.shots.filter((s) => s.zone !== run.id);
  alive(sim, run).forEach((a, i, l) => { const back = sim.defOf(a).role !== "front"; a.x = -ROOM.w / 2 + 0.8 - (back ? 0.7 : 0); a.z = (i - (l.length - 1) / 2) * 1.25; a.px = a.x; a.pz = a.z; a.dir = Math.PI / 2; a.target = null; a.cast = null; });
  const lvl = floorLevel(sim, run.d, run.floor), n = alive(sim, run).length;
  if (run.boss) {
    const id = bossOf(sim, run.d), def = sim.reg.get("bosses", id), size = def.look.size ?? 1.5; const b = sim.spawnMob(id, run.id, 4.2, 0, lvl, { boss: true, size, dir: -Math.PI / 2 }); refreshHp(sim, b); b.hp = b.maxHp; run.bossId = b.id;
    if (n > 2) for (let i = 0; i < Math.min(2, n - 2); i++) sim.spawnMob(sim.rng.weighted(d.mobs).id, run.id, 5, i ? 2.6 : -2.6, lvl - 1, { dir: -Math.PI / 2 });
    sim.emit({ k: "boss", zone: run.id, id, run: run.id }); sim.log(`A party has reached ${def.name}, ${def.title.toLowerCase()}.`, "skull", { big: true, at: { run: run.id } }); return;
  }
  const list = d.mobs.filter((m) => (m.from ?? 1) <= run.floor), count = clamp(Math.round(1.1 + n * 0.85 + run.floor * 0.22 + sim.rng.range(-0.4, 0.8)), 2, 9);
  for (let i = 0; i < count; i++) { const m = sim.rng.weighted(list); sim.spawnMob(m.id, run.id, 2.8 + sim.rng.range(0, 3), ((i + 0.5) / count - 0.5) * 7.5 + sim.rng.range(-0.4, 0.4), lvl + sim.rng.int(-1, 0), { dir: -Math.PI / 2 }); }
}
function stepRun(sim, run, dt) {
  const S = sim.S, d = sim.reg.get("dungeons", run.d), D = S.dungeons[run.d], up = alive(sim, run); run.t += dt;
  if (!up.length) return finish(sim, run, "lost");
  if (run.phase === "enter") {
    // march in from the left; the fight itself starts when phase turns
    for (const a of up) { a.x += dt * 2.2; a.moving = true; a.busy = true; } for (const f of foes(sim, run)) f.busy = true;
    if (run.t > 1.3) { run.phase = "fight"; run.t = 0; for (const a of [...up, ...foes(sim, run)]) a.busy = false; } return;
  }
  if (run.phase === "fight") {
    const left = foes(sim, run).filter((f) => f.hp > 0);
    if (!left.length) {
      run.phase = "clear"; run.t = 0; run.cleared++; D.threat = Math.max(0, D.threat - 1.2); for (const [r, n] of Object.entries(d.loot ?? {})) run.res[r] = (run.res[r] ?? 0) + Math.round(sim.rng.range(0, n + 0.5));
      for (const a of up) { a.target = null; a.cast = null; a.cheer = 1.4; } sim.fx(run.id, run.boss ? "pickups/chest-open" : { id: "ui/coin-collect", scale: 0.8, from: 0 }, { x: run.boss ? 3 : 1, y: 0, z: 0 }); sim.sfx("coin", { zone: run.id });
      if (run.boss) beatBoss(sim, run, up); return;
    }
    const share = up.reduce((s, a) => s + a.hp / a.maxHp, 0) / run.party.length, nerve = 0.3 + (sim.reg.find("traits", up[0].trait)?.bonus.retreat ?? 0) + (run.boss ? -0.04 : 0);
    if (share < nerve && run.t > 3 && sim.rng.chance(0.4 * dt)) return finish(sim, run, "fled"); if (run.t > 150) return finish(sim, run, "fled"); return;
  }
  if (run.phase === "clear" && run.t > 2.4) {
    if (run.boss) return finish(sim, run, "cleared"); for (const a of up) { a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.12); if (a.hp < a.maxHp * 0.5) sim.quaff(a); }
    const share = up.reduce((s, a) => s + a.hp / a.maxHp, 0) / up.length, drinks = up.reduce((s, a) => s + potionCount(a), 0), next = run.room >= d.rooms ? run.floor + 1 : run.floor, wantsBoss = next === d.floors && run.room === d.rooms - 1;
    const care = 0.5 + (sim.reg.find("traits", up[0].trait)?.bonus.retreat ?? 0); if (next > run.goal || (wantsBoss && !run.dare) || (share < care && drinks < up.length) || up.length < run.party.length * 0.5) return finish(sim, run, "back"); nextRoom(sim, run);
  }
}
function beatBoss(sim, run, up) {
  const S = sim.S, id = bossOf(sim, run.d), def = sim.reg.get("bosses", id), D = S.dungeons[run.d], first = !S.bosses[id]; S.bosses[id] = (S.bosses[id] ?? 0) + 1; D.clears++; D.threat = 0; S.renown += first ? 30 + S.rank * 10 : 10; S.mayor.xp += 60; for (const a of up) { a.tally.bosses++; a.mood = 100; }
  if (D.bounty) { run.gold += D.bounty; D.bounty = 0; } sim.log(`${def.name} is beaten by ${up.map((a) => a.name.split(" ")[0]).join(", ")}!`, "crown", { big: true, tone: "good" }); sim.emit({ k: "victory", zone: run.id, id }); sim.sfx("victory");
}
function finish(sim, run, how) {
  const S = sim.S, d = sim.reg.get("dungeons", run.d), D = S.dungeons[run.d], s = sim.map.sites[run.d], up = alive(sim, run), L = Math.hypot(s.x, s.z); if (how === "fled") run.gold *= 0.7;
  for (const a of sim.S.actors.filter((q) => q.zone === run.id && !run.party.includes(q.id))) sim.removeActor(a);
  D.best = Math.max(D.best, how === "cleared" ? d.floors + 1 : run.floor); const trade = openWith(sim, "trade").reduce((m, b) => m + sim.bdef(b).services[0].bonus * (0.8 + 0.2 * b.level), 0), gold = Math.round(run.gold * (1 + trade));
  if (up.length) {
    const each = gold / up.length, toll = S.tax.toll / 100;
    up.forEach((a, i) => { a.zone = "town"; const ang = i * 1.4; a.x = a.px = s.x - (s.x / L) * 2 + Math.cos(ang) * 0.6; a.z = a.pz = s.z - (s.z / L) * 2 + Math.sin(ang) * 0.6; const p = sim.map.near(a.x, a.z); if (p) { a.x = a.px = p.x; a.z = a.pz = p.z; } a.y = sim.map.heightAt(a.x, a.z); a.gold += Math.round(each * (1 - toll)); a.tally.runs++; a.energy = clamp(a.energy - 48, 5, 100); a.mood = clamp(a.mood + (how === "cleared" ? 20 : how === "back" ? 6 : -7) - (run.party.length - up.length) * 5, 0, 100); moodHit(sim, a, S.tax.toll - 12, 0.3); a.busy = false; a.status = []; a.target = null; a.cast = null; a.pause = sim.rng.range(0.4, 1.6); a.path = null; });
    earn(sim, gold * toll, "dungeon tolls", { zone: "town", x: s.x, y: s.y + 1.4, z: s.z }); for (const [r, n] of Object.entries(run.res)) stock(sim, r, n); S.renown += 0.6 + run.cleared * 0.15; sim.count("runs"); if (how !== "cleared" && how !== "back") sim.log(`A party fled ${d.name}.`, d.icon, { tone: "bad" });
    sim.fx("town", "arcane/blink-in", { x: s.x - (s.x / L) * 1.8, y: s.y, z: s.z - (s.z / L) * 1.8 }, { scale: 0.9 });
  } else sim.log(`No one came back from ${d.name}.`, "skull", { tone: "bad", big: true });
  S.lastRun = { d: run.d, how, gold, res: run.res, floor: run.floor, party: run.party, deeds: run.party.map((id) => sim.actor(id)).filter(Boolean).map((a) => ({ id: a.id, name: a.name, def: a.def, lvl: a.lvl, seed: a.seed, gear: { ...a.gear }, up: up.includes(a), ...deeds(run, a) })) }; S.runs = S.runs.filter((r) => r !== run); sim.emit({ k: "runEnd", id: run.id, how });
}

/** Someone has fallen, on either side. */
export function onDeath(sim, a, from) {
  const S = sim.S, run = S.runs.find((r) => r.id === a.zone);
  if (a.side === "foe") {
    const d = sim.defOf(a), xp = d.xp * (1 + 0.36 * (a.lvl - 1)), gold = d.gold * (1 + 0.35 * (a.lvl - 1)); sim.count("slain"); if (run) { run.kills++; run.gold += gold; const up = alive(sim, run); for (const h of up) gainXp(sim, h, xp / Math.pow(up.length, 0.65)); }
    else if (a.zone === "town") { earn(sim, gold * 0.22, "raids", a); for (const h of S.actors) if (h.kind === "adv" && h.fighting && dist(h, a) < 6) gainXp(sim, h, xp * 0.6); }
    const k = from && sim.actor(from.id); if (k?.kind === "adv") { k.tally.kills++; k.gold += a.zone === "town" ? Math.round(gold * 0.3) : 0; } return;
  }
  if (a.kind === "mayor") { a.hp = 1; a.dead = 0; a.fighting = false; a.path = null; const h = sim.doorOf(S.buildings[0]); a.x = a.px = h.x; a.z = a.pz = h.z; sim.log("You were knocked down and carried to the hall.", "heart", { tone: "bad" }); return; }
  if (a.kind === "mob") { return; }
  if (a.kind === "vil") { a.dead = 0; a.hp = 1; a.fighting = false; a.out = true; sim.log(`${a.name}, one of the guards, is badly hurt.`, "heart", { tone: "bad" }); a.mode = null; return; }
  // an adventurer
  a.tally.deaths++; sim.count("fallen"); const temple = openWith(sim, "revive")[0]; a.task = null; a.path = null; a.busy = false; a.fighting = false; a.inside = null; const crawl = a.zone === "town" || sim.rng.chance(0.55); // nobody dies for good defending the town: someone always carries them in
  if (temple || crawl) { S.fallen.push({ id: a.id, t: temple ? 24 : 40, by: temple ? "temple" : "luck" }); sim.emit({ k: "fallen", hero: a.name, by: temple ? "temple" : "luck" }); a.gone = false; a.sent = S.time; sim.log(temple ? `${a.name} fell and is being tended at the temple.` : `${a.name} was dragged home, barely breathing.`, "heart", { tone: "bad" }); }
  else { sim.log(`${a.name} the ${sim.defOf(a).name.toLowerCase()}, level ${a.lvl}, has fallen for good. A temple would have saved them.`, "skull", { big: true, tone: "bad" }); S.fallen.push({ id: a.id, t: 1.8, by: "grave" }); sim.emit({ k: "fallen", hero: a.name, by: "grave" }); }
  for (const o of sim.adventurers()) if (o !== a) o.mood = Math.max(0, o.mood - 3);
}
function tendFallen(sim, dt) {
  const S = sim.S; for (const f of [...S.fallen]) {
    const a = sim.actor(f.id); f.t -= dt; if (!a) { S.fallen = S.fallen.filter((q) => q !== f); continue; } if (a.dead > 1.8 && a.zone !== "limbo") a.zone = "limbo"; if (f.t > 0) continue; S.fallen = S.fallen.filter((q) => q !== f);
    if (f.by === "grave") { sim.removeActor(a); S.flags.graves = (S.flags.graves ?? 0) + 1; continue; }
    const b = f.by === "temple" ? openWith(sim, "revive")[0] ?? S.buildings[0] : S.buildings[0], p = sim.doorOf(b); a.zone = "town"; a.dead = 0; a.hp = a.maxHp * 0.35; a.x = a.px = p.x; a.z = a.pz = p.z; a.y = sim.map.heightAt(p.x, p.z); a.mood = Math.max(12, a.mood - 14); a.energy = 40; a.status = []; a.target = null; a.pause = 1;
    if (f.by === "temple") { const price = Math.min(a.gold, sim.bdef(b).services.find((s) => s.type === "revive")?.price ?? 40); a.gold -= price; earn(sim, price * 0.6, "shops", { zone: "town", x: p.x, y: 1.6, z: p.z }); sim.fx("town", "holy/resurrection", a); sim.sfx("holy", a); }
  }
}

// ---------------------------------------------------------------- raids
// Raiders come every few days whatever the parties do: S.raids holds when (next), how many have come (n) and when the last one ended
// (last). Threat decides where they come from and how many there are, and a full hundred brings them early. Clearing rooms lowers it.
export const RAID = { first: 3.7, gap: 3, rest: 1.25, warn: 0.8, call: 0.6, prize: 1.5 }; // in days: the first raid, days between, the least peace, how long before it is seen coming; how soon they can be called out, and what that pays
export const raidPlan = (S) => ({ next: Math.max(S.time + DAY * 0.6, DAY * RAID.first), n: S.stats?.raidsWon ?? 0, last: -1e9 });
/** Where the next raid comes from: the charted dungeon with the most threat, leaving out any far beyond the town's adventurers. */
export function raidFrom(sim) { const S = sim.S, open = Object.keys(S.dungeons).filter((id) => S.dungeons[id].charted), lo = (id) => sim.reg.get("dungeons", id).levels[0], fair = open.filter((id) => lo(id) <= averageLevel(sim) + 4), list = fair.length ? fair : open.sort((p, q) => lo(p) - lo(q)).slice(0, 1); return list.sort((p, q) => S.dungeons[q].threat - S.dungeons[p].threat)[0] ?? null; }
/** Dare the creatures of a dungeon to come out: a raid now, and a bigger prize for beating it. */
export function canCall(sim, id) { const S = sim.S, wait = S.raids.last + RAID.call * DAY - S.time; if (!S.dungeons[id]?.charted) return { ok: false, why: "Chart it first" }; if (S.raid) return { ok: false, why: "A raid is already on" }; if (wait > 0) return { ok: false, why: `The town needs its breath back: ${Math.ceil((wait / DAY) * 24)} hours more` }; return { ok: true }; }
export function callRaid(sim, id) { const q = canCall(sim, id); if (q.ok) startRaid(sim, id, true); return q; }
function raidClock(sim) { const S = sim.S, Q = S.raids; if (S.raid) return; const id = raidFrom(sim); if (!id) return;
  if (Q.told !== Q.n && S.time > Q.next - DAY * RAID.warn) { Q.told = Q.n; sim.log(`The guard has counted torches near ${sim.reg.get("dungeons", id).name}.`, "bell", { at: sim.map.sites[id] }); sim.emit({ k: "raid", phase: "soon", d: id, first: !Q.n, great: Q.n % 3 === 2 }); }
  if ((S.time >= Q.next || (Q.n && S.dungeons[id].threat >= 100 && S.time > Q.last + RAID.rest * DAY))) startRaid(sim, id);
}
function startRaid(sim, id, called = false) {
  const S = sim.S, Q = S.raids, D = S.dungeons[id], d = sim.reg.get("dungeons", id), great = Q.n % 3 === 2, size = (Q.n ? 0.9 + D.threat / 220 : 0.6) * (great ? 1.35 : 1) * (sim.town.difficulty ?? 1); // every third raid is a great one, with a warlord at its head
  S.raid = { d: id, phase: "warn", t: 24, lvl: clamp(averageLevel(sim) + S.rank * 0.6 + Math.min(5, Q.n * 0.4), d.levels[0], great ? 99 : d.levels[1] + 4), n: 0, size, called, great, first: !Q.n }; Q.n++; D.threat = 0;
  sim.log(called ? `${d.name} has answered the horn!` : `${great ? "A great raid is" : "Raiders are"} massing at ${d.name}!`, "bell", { big: true, tone: "bad", at: sim.map.sites[id] }); sim.sfx("horn"); sim.emit({ k: "raid", phase: "warn", d: id, first: S.raid.first, great, called });
}
function stepRaid(sim, dt) {
  const S = sim.S, R = S.raid, d = sim.reg.get("dungeons", R.d), s = sim.map.sites[R.d]; R.t -= dt;
  if (R.phase === "warn") {
    if (R.t > 0) return; R.phase = "fight"; R.t = 170; const L = Math.hypot(s.x, s.z), n = Math.max(3, Math.round((4 + S.rank * 2.2 + sim.adventurers().length * 0.35) * (R.size ?? 1))), list = d.mobs; sim.fx("town", "spawn/spawn-portal", { x: s.x, y: s.y, z: s.z }, { scale: 1.3 });
    for (let i = 0; i < n; i++) { const lead = i === 0, ang = i * 2.4, m = sim.spawnMob(sim.rng.weighted(list).id, "town", s.x - (s.x / L) * 2.2 + Math.cos(ang) * 1.3, s.z - (s.z / L) * 2.2 + Math.sin(ang) * 1.3, R.lvl + (lead ? (R.great ? 6 : 3) : sim.rng.range(-1, 1)), { raid: true }); if (lead) { m.size *= R.great ? 1.8 : 1.45; m.chief = true; m.maxHp *= R.great ? 3 : 1.4; m.hp = m.maxHp; } const p = sim.map.near(m.x, m.z); if (p) { m.x = m.px = p.x; m.z = m.pz = p.z; m.y = sim.map.heightAt(p.x, p.z); } }
    R.n = n; sim.emit({ k: "raid", phase: "fight", d: R.d, great: R.great }); return;
  }
  const left = S.actors.filter((a) => a.raid && a.hp > 0);
  if (left.length && R.t > 0) return; for (const a of left) { sim.fx("town", "arcane/blink-out", a); sim.removeActor(a); }
  const won = !left.length; S.raid = null; S.raids.last = S.time; S.raids.next = S.time + DAY * (RAID.gap + sim.rng.range(-0.5, 0.5)); for (const a of S.actors) if (a.fighting) { a.fighting = false; a.target = null; a.cast = null; a.path = null; if (won && a.kind === "adv") { a.cheer = 2; a.mood = Math.min(100, a.mood + 8); } }
  if (won) { const prize = Math.round((40 + R.n * R.lvl * 2) * (R.called ? RAID.prize : 1) * (R.great ? 1.5 : 1)); S.renown += 6 + S.rank * 2; sim.count("raidsWon"); S.mayor.xp += 40; earn(sim, prize, "raids"); sim.log(`The raid from ${d.name} is beaten back. The spoils are worth ${prize} gold.`, "shield", { big: true, tone: "good" }); sim.sfx("victory"); } else sim.log("The raiders have had their fill and gone home.", "skull", { tone: "bad", big: true }); sim.emit({ k: "raid", phase: "over", won, d: R.d, first: R.first, great: R.great });
}
/** A raider with nobody near to fight goes for the buildings. */
export function siege(sim, a, st, dt) {
  let b = a.siege && sim.building(a.siege); if (!b || b.ruined) { let bd = 1e9; b = null; for (const q of sim.S.buildings) { if (q.ruined || sim.bdef(q).category === "beauty") continue; const c = centre(sim, q), d = dist(a, c) + (sim.bdef(q).tower ? -4 : 0); if (d < bd) { bd = d; b = q; } } a.siege = b?.id ?? null; a.path = null; } if (!b) return;
  const [w, d] = footprint(sim.bdef(b), b.rot), dx = Math.max(b.x - a.x, 0, a.x - b.x - w), dz = Math.max(b.z - a.z, 0, a.z - b.z - d);
  if (Math.hypot(dx, dz) < 0.95) { a.path = null; const c = centre(sim, b); a.dir = Math.atan2(c.x - a.x, c.z - a.z); if ((a.cd.siege ?? 0) < sim.S.time) { a.cd.siege = sim.S.time + 1.5; a.swing = 0.28; damage(sim, b, st.atk * 0.9); sim.sfx("thud", a); } return; }
  if (!a.path) { const p = sim.doorOf(b); if (!sim.walk(a, p.x, p.z)) { a.siege = null; return; } } sim.stride(a, st.speed * 0.8, dt);
}

export function tick(sim, dt) {
  const S = sim.S;
  const spread = Math.sqrt(Math.max(1, Object.values(S.dungeons).filter((D) => D.charted).length)); // more dungeons, but not proportionally more raids
  for (const [id, D] of Object.entries(S.dungeons)) {
    const d = sim.reg.get("dungeons", id), waiting = S.actors.filter((a) => a.task?.k === "muster" && a.task.d === id && a.task.phase === "wait" && a.hp > 0);
    if (waiting.length && !S.raid) { const max = partySize(sim), longest = Math.max(...waiting.map((a) => a.task.t)), coming = S.actors.some((a) => a.task?.k === "muster" && a.task.d === id && a.task.phase === "go"); if (waiting.length >= max || (waiting.length > 1 && longest > (coming ? 16 : 7)) || longest > 20) { waiting.sort((p, q) => q.task.t - p.task.t); begin(sim, id, waiting.slice(0, max)); } }
    if (!D.charted) continue; D.threat = Math.min(100, D.threat + (d.pace * (1 + S.rank * 0.1) * (sim.town.difficulty ?? 1) * dt) / DAY / spread);
  }
  raidClock(sim);
  for (const run of [...S.runs]) stepRun(sim, run, dt); if (S.fallen.length) tendFallen(sim, dt); if (S.raid) stepRaid(sim, dt);
}
