// The whole game's state and its clock. Sim.S is plain data (it is what a save holds); everything else is derived from it.
// The interface reads S and calls the commands below; the renderer reads S and drains events. Nothing here touches the DOM.
//
//   sim/map.js       land and paths            sim/town.js      building, shops, money
//   sim/people.js    villagers, adventurers    sim/delve.js     dungeon runs and raids
//   sim/combat.js    fighting                  sim/progress.js  ranks, goals, letters, perks, powers
//   sim/relics.js    relics and the museum     sim/arena.js     tournaments

import { clamp, dist, Rng } from "../core/util.js";
import { TownMap } from "./map.js";
import { fight, flyShots, refreshHp, face } from "./combat.js";
import * as town from "./town.js";
import * as people from "./people.js";
import * as delve from "./delve.js";
import * as progress from "./progress.js";
import * as relics from "./relics.js";
import * as arena from "./arena.js";

export const DAY = 120; // seconds of game time in a day
export const SEASON_DAYS = 5;
export const SEASONS = ["Spring", "Summer", "Autumn", "Winter"];
export const SAVE_VERSION = 1;
export const TICK = 0.1;

export class Sim {
  constructor(reg, S) {
    this.reg = reg; this.S = S; this.rng = new Rng(1); this.rng.s = S.rng;
    this.events = []; this.shots = []; this.shotN = 0; this.acc = 0;
    this.town = reg.get("towns", S.town); this.map = new TownMap(this.town);
    for (const k of S.felled) this.map.tree[k] = 0;
    this.road = new Uint8Array(this.map.N ** 2); for (const k of S.roads) this.road[k] = 1;
    this.index();
    town.layout(this);
  }

  static create(reg, { town: townId = "fernvale", name = null, mayor = "Mayor", seed = (Math.random() * 1e9) | 0 } = {}) {
    const t = reg.get("towns", townId), res = {};
    for (const r of reg.all("resources")) res[r.id] = r.start ?? 0;
    const S = {
      v: SAVE_VERSION, rng: seed >>> 0 || 1, seed, town: townId, name: name || t.name, time: (DAY * 8) / 24, nextId: 1, gold: t.gold ?? 900, res, renown: 0, rank: 0, mood: 65,
      tax: { sales: 15, toll: 12, house: 4 }, buildings: [], roads: [], felled: [], actors: [], runs: [], raid: null, raids: { next: DAY * delve.RAID.first, n: 0, last: -1e9 }, festival: 0,
      dungeons: {}, weather: { id: "clear", until: DAY * 0.9 }, mayor: { name: mayor, lvl: 1, xp: 0, points: 0, perks: {}, influence: 60, cd: {} },
      ledger: { today: {}, days: [] }, stats: {}, bosses: {}, goals: { active: [], done: [] }, letters: { next: DAY * 1.6, open: null, seen: [] }, relics: {}, cup: null, recruits: { day: 0, list: [] }, log: [], fallen: [], flags: {},
    };
    for (const id of Object.keys(t.sites)) S.dungeons[id] = { charted: !reg.get("dungeons", id).chart, threat: 0, clears: 0, best: 0, runs: 0, bounty: 0 };
    const sim = new Sim(reg, S);
    for (const b of t.start) town.place(sim, b.def, b.at[0], b.at[1], b.rot ?? 0, { free: true, done: true });
    const hall = S.buildings[0], door = sim.doorOf(hall);
    S.actors.push(sim.newActor("mayor", "mayor", door.x + 1, door.z + 0.6, { side: "town", name: mayor }));
    sim.index(); refreshHp(sim, sim.mayor); sim.mayor.hp = sim.mayor.maxHp;
    // the first settlers are already here
    for (let i = 0; i < 3; i++) people.settle(sim, { x: door.x - 1 + i, z: door.z + 1 + (i % 2) });
    for (const c of ["knight", "ranger"]) if (reg.has("classes", c)) people.arrive(sim, { cls: c, lvl: 1, at: { x: door.x + (c === "knight" ? 2.4 : -2.2), z: door.z + 1.4 } });
    progress.updateGoals(sim);
    sim.log(`${S.name} is founded.`, "flag");
    return sim;
  }
  static load(reg, S) {
    if (S?.v !== SAVE_VERSION) throw new Error("This save is from a different version of the game.");
    // content may have been added or removed since the save: drop what no longer exists rather than fail
    const known = (a) => a.kind === "mayor" || reg.has(a.boss ? "bosses" : DEF_KIND[a.kind], a.def), sites = reg.get("towns", S.town).sites, has = (kind) => (id) => reg.has(kind, id), keep = (o, ok) => { for (const k of Object.keys(o ?? {})) if (!ok(k)) delete o[k]; };
    S.buildings = S.buildings.filter((b) => reg.has("buildings", b.def)); for (const b of S.buildings) { keep(b.stock, has("items")); if (b.craft && !reg.has("items", b.craft.item)) b.craft = null; }
    keep(S.dungeons, (id) => sites[id]); for (const id of Object.keys(sites)) S.dungeons[id] ??= { charted: !reg.get("dungeons", id).chart, threat: 0, clears: 0, best: 0, runs: 0, bounty: 0 };
    S.relics ??= {}; keep(S.relics, has("items")); S.cup ??= null; const ring = S.cup?.on && S.buildings.some((b) => b.id === S.cup.on.b); if (S.cup?.on && !ring) S.cup.on = null; keep(S.bosses, has("bosses"));
    S.runs = S.runs.filter((r) => S.dungeons[r.d]); const zones = new Set(["town", "limbo", ...(ring ? ["arena"] : []), ...S.runs.map((r) => r.id)]);
    for (const r of S.runs) { r.trail ??= []; r.tale ??= []; r.things ??= []; if (r.side?.id && !reg.has("rooms", r.side.id)) { r.side = null; if (r.phase === "visit") r.phase = "clear"; } } if (S.raid && !S.dungeons[S.raid.d]) S.raid = null;
    S.actors = S.actors.filter((a) => known(a) && ((a.kind !== "mob" && a.kind !== "npc") || (zones.has(a.zone) && (a.zone !== "town" || S.raid))));
    for (const a of S.actors) { if (!zones.has(a.zone)) { a.zone = "town"; a.x = a.px = 0.5; a.z = a.pz = 3.5; a.busy = false; a.target = null; } if (a.champ && !reg.has("champions", a.champ)) delete a.champ; if (a.kind === "adv" && a.zone !== "arena") a.side = "town"; if (a.task?.k === "cup" && !S.cup?.on) { a.task = null; a.inside = null; a.busy = false; } keep(a.cd, (id) => has("abilities")(id) || id.startsWith("gift")); a.status = (a.status ?? []).filter((q) => reg.has("statuses", q.id)); if (a.cast && !reg.has("abilities", a.cast.id)) a.cast = null; if (a.gear) for (const k of Object.keys(a.gear)) if (!reg.has("items", a.gear[k])) delete a.gear[k]; keep(a.potions, has("items")); if (a.task?.d && !S.dungeons[a.task.d]) a.task = null; }
    S.goals.active = S.goals.active.filter((g) => reg.has("objectives", g)); S.recruits.list = S.recruits.list.filter((r) => reg.has("classes", r.cls)); if (S.letters.open && !reg.has("events", S.letters.open)) S.letters.open = null; keep(S.mayor.perks, has("perks")); keep(S.res, has("resources"));
    for (const R of Object.values(S.relics)) { const a = R.hero && S.actors.find((q) => q.id === R.hero); if (!a || !Object.values(a.gear ?? {}).some((id) => S.relics[id] === R)) R.hero = null; }
    S.raids ??= delve.raidPlan(S);
    for (const r of S.runs) r.base ??= Object.fromEntries(S.actors.filter((a) => r.party.includes(a.id)).map((a) => [a.id, { ...a.tally }]));
    for (const r of reg.all("resources")) S.res[r.id] ??= r.start ?? 0;
    return new Sim(reg, S);
  }
  save() { this.S.rng = this.rng.s; return JSON.stringify(this.S); }

  // ---------------------------------------------------------------- lookups
  index() { this.byId = new Map(this.S.actors.map((a) => [a.id, a])); this.mayor = this.S.actors.find((a) => a.kind === "mayor"); }
  actor(id) { return id == null ? null : this.byId.get(id) ?? null; }
  building(id) { return this.S.buildings.find((b) => b.id === id); }
  defOf(a) { return a.kind === "mayor" ? MAYOR : a.boss ? this.reg.get("bosses", a.def) : this.reg.get(DEF_KIND[a.kind], a.def); }
  bdef(b) { return this.reg.get("buildings", b.def); }
  get day() { return Math.floor(this.S.time / DAY) + 1; }
  get hour() { return ((this.S.time / DAY) * 24) % 24; }
  get season() { return Math.floor((this.day - 1) / SEASON_DAYS) % 4; }
  get rank() { return this.reg.all("ranks")[this.S.rank]; }
  adventurers() { return this.S.actors.filter((a) => a.kind === "adv"); }
  villagers() { return this.S.actors.filter((a) => a.kind === "vil"); }
  /** The sum of a perk bonus over points spent. */
  bonus(key) { let s = 0; for (const [id, n] of Object.entries(this.S.mayor.perks)) s += (this.reg.find("perks", id)?.bonus[key] ?? 0) * n; return s; }
  ground(zone, x, z) { return zone === "town" ? this.map.heightAt(x, z) : zone === "arena" ? 0.1 : 0; }
  doorOf(b) { return town.doorOf(this, b); }

  // ---------------------------------------------------------------- events out
  emit(ev) { if (this.events.length < 900) this.events.push(ev); }
  drain() { const e = this.events; this.events = []; return e; }
  /** Play a pixelfx effect. spec: an id or { id, scale, y, ... }; at: { x, y, z, id? }. */
  fx(zone, spec, at, extra = {}) { if (spec) this.emit({ k: "fx", zone, spec, x: at.x, y: at.y ?? 0, z: at.z, on: at.id ?? null, size: at.size ?? 1, ...extra }); }
  sfx(id, at) { this.emit({ k: "sfx", id, zone: at?.zone ?? "town", x: at?.x ?? 0, z: at?.z ?? 0 }); }
  say(a, text, icon = null) { this.emit({ k: "say", id: a.id, zone: a.zone, text, icon }); }
  /** A line in the town's diary; big: also a banner. */
  log(text, icon = "scroll", { big = false, tone = "info", at = null } = {}) { this.S.log.unshift({ t: this.S.time, text, icon, tone, at }); if (this.S.log.length > 80) this.S.log.pop(); this.emit({ k: "log", text, icon, big, tone, at }); }
  count(id, n = 1) { this.S.stats[id] = (this.S.stats[id] ?? 0) + n; }

  // ---------------------------------------------------------------- actors
  newActor(kind, def, x, z, more = {}) {
    const size = kind === "mayor" ? 1.08 : (this.reg.find(more.boss ? "bosses" : DEF_KIND[kind], def)?.look?.size ?? 1);
    return { id: this.S.nextId++, kind, def, zone: "town", x, y: this.ground(more.zone ?? "town", x, z), z, px: x, pz: z, dir: 0.8, lvl: 1, hp: 1, maxHp: 1, size, seed: this.rng.int(1, 1e6), status: [], cd: {}, flash: 0, swing: 0, ...more };
  }
  addActor(a) { this.S.actors.push(a); this.byId.set(a.id, a); refreshHp(this, a); a.hp = a.maxHp; return a; }
  removeActor(a) { if (a.kind === "adv") relics.handBack(this, a); a.gone = true; this.byId.delete(a.id); this.S.actors = this.S.actors.filter((b) => b !== a); }
  spawnMob(def, zone, x, z, lvl, more = {}) { const y = this.ground(zone, x, z); return this.addActor(this.newActor("mob", def, x, z, { zone, lvl: Math.max(1, Math.round(lvl)), side: "foe", y, ...more })); }
  /** Set off for a point in town. */
  walk(a, x, z) { const off = ((a.seed % 9) / 9 - 0.44) * 0.5; a.path = this.map.path(a.x, a.z, x, z, off); a.pi = 0; return !!a.path; }
  /** Follow the path; true when there (or when there is nowhere to go). */
  stride(a, speed, dt) {
    if (!a.path) return true;
    let left = speed * dt; const k = this.map.idx(a.x, a.z); if (k >= 0 && this.road[k]) left *= 1.3;
    while (left > 0) { const p = a.path[a.pi]; if (!p) { a.path = null; return true; } const d = dist(a, p); if (d <= left) { a.x = p.x; a.z = p.z; left -= d; a.pi++; } else { face(a, p); a.x += ((p.x - a.x) / d) * left; a.z += ((p.z - a.z) / d) * left; left = 0; } }
    a.moving = true; a.y = this.map.heightAt(a.x, a.z);
    if (a.pi >= a.path.length) { a.path = null; return true; }
    return false;
  }
  /** Close in on something in a fight: straight across a room, by path around buildings in town. */
  approach(a, to, step, stop) {
    a.moving = true;
    if (a.zone !== "town") { const d = dist(a, to) || 0.01; const s = Math.min(step, Math.max(0, d - stop)); this.shove(a, ((to.x - a.x) / d) * (stop ? s : step), ((to.z - a.z) / d) * (stop ? s : step)); return; }
    const d = dist(a, to) || 0.01;
    if (d < 1.6) { this.shove(a, ((to.x - a.x) / d) * step, ((to.z - a.z) / d) * step); a.path = null; return; }
    if (!a.path || (a.repath ?? 0) < this.S.time) { a.repath = this.S.time + 0.9 + this.rng.next() * 0.5; this.walk(a, to.x, to.z); }
    this.stride(a, step / TICK, TICK);
  }
  shove(a, dx, dz) {
    const x = a.x + dx, z = a.z + dz;
    if (a.zone === "town") { if (this.map.walkable(x, z)) { a.x = x; a.z = z; a.y = this.map.heightAt(x, z); } return; }
    if (a.zone === "arena") return arena.hemIn(this, a, x, z); a.x = clamp(x, -ROOM.w / 2 + 0.6, ROOM.w / 2 - 0.6); a.z = clamp(z, -ROOM.d / 2 + 0.6, ROOM.d / 2 - 0.6);
  }
  quaff(a) { return people.quaff(this, a); }
  onDeath(a, from) { delve.onDeath(this, a, from); }
  hitBuildings(spot, r, n) { town.hitBuildings(this, spot, r, n); }
  siege(a, st, dt) { delve.siege(this, a, st, dt); }

  // ---------------------------------------------------------------- the clock
  /** Advance by dt seconds of game time in fixed steps. */
  advance(dt) { this.acc += dt; let n = 0; while (this.acc >= TICK && n < 60) { this.acc -= TICK; this.tick(TICK); n++; } if (n === 60) this.acc = 0; return this.acc / TICK; }
  tick(dt) {
    const S = this.S, dayWas = this.day; S.time += dt;
    for (const a of S.actors) { a.px = a.x; a.pz = a.z; if (a.dead) a.dead += dt; }
    if (this.day !== dayWas) { town.newDay(this); people.newDay(this); progress.newDay(this); relics.newDay(this); }
    town.tick(this, dt); people.tick(this, dt); delve.tick(this, dt); arena.tick(this, dt); progress.tick(this, dt);
    // group fighters by zone; the town only fights during a raid
    const zones = new Map(); for (const a of S.actors) { if (a.kind === "vil" && a.job !== "guard") continue; if (a.zone === "limbo") continue; let l = zones.get(a.zone); if (!l) zones.set(a.zone, (l = [])); l.push(a); }
    this.zones = zones;
    for (const [zone, list] of zones) if (zone === "town" ? S.raid?.phase === "fight" : list.some((a) => a.side === "foe")) fight(this, zone, zone === "town" ? list.filter((a) => a.side === "foe" || a.fighting) : list, dt);
      else for (const a of list) { if (a.flash > 0) a.flash -= dt; if (a.swing > 0) a.swing -= dt; if (a.status.length) a.status = a.status.filter((s) => (s.t -= dt) > 0); a.cast = null; }
    flyShots(this, dt, (z) => this.zones.get(z) ?? []);
    // the fallen lie a while, then are gone
    for (const a of S.actors) if (a.dead > (a.boss ? 4 : 1.6) && a.kind === "mob") this.removeActor(a);
    if (S.weather.until < S.time) this.turnWeather();
  }
  turnWeather() {
    const w = { Spring: { clear: 5, rain: 3, cloudy: 2, fog: 1 }, Summer: { clear: 7, rain: 1, storm: 2, cloudy: 1 }, Autumn: { clear: 3, rain: 3, fog: 2, cloudy: 2, storm: 1 }, Winter: { clear: 3, snow: 5, cloudy: 2, fog: 1 } }[SEASONS[this.season]];
    let id = this.rng.weighted(Object.entries(w), (e) => e[1])[0]; if (id === "snow" && this.town.noSnow) id = "cloudy"; if (this.town.winter && id === "rain" && this.rng.chance(this.town.winter)) id = "snow";
    this.S.weather = { id, until: this.S.time + DAY * this.rng.range(0.35, 0.9) };
  }

  // ---------------------------------------------------------------- what the player can do (each returns { ok, why? })
  canBuild(id, x, z, rot) { return town.canPlace(this, id, x, z, rot); }
  build(id, x, z, rot = 0) { return town.build(this, id, x, z, rot); }
  priceOf(id, level = 1) { return town.priceOf(this, id, level); }
  canAfford(cost) { return town.canAfford(this, cost); }
  pave(x, z, on = true) { return town.pave(this, x, z, on); }
  upgrade(id) { return town.upgrade(this, id); }
  repair(id) { return town.repair(this, id); }
  demolish(id) { return town.demolish(this, id); }
  canMove(id, x, z, rot) { return town.canMove(this, id, x, z, rot); }
  moveBuilding(id, x, z, rot = 0) { return town.moveBuilding(this, id, x, z, rot); }
  setTax(kind, v) { this.S.tax[kind] = clamp(Math.round(v), 0, kind === "house" ? 12 : 50); return { ok: true }; }
  /** Send the mayor to a point in town, or as near to it as anybody can get. */
  moveMayor(x, z) {
    const { map, mayor } = this; town.rescue(this, mayor); let p = map.near(x, z); if (!p || !this.reach[map.idx(p.x, p.z)]) { let best = 9; p = null; for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const q = { x: Math.floor(x) + i + 0.5, z: Math.floor(z) + j + 0.5 }, k = map.idx(q.x, q.z), d = Math.hypot(q.x - x, q.z - z); if (k >= 0 && d < best && this.reach[k]) { best = d; p = q; } } }
    if (!p || !this.walk(mayor, p.x, p.z)) return { ok: false, why: "There is no way there" }; mayor.orders = 1; return { ok: true };
  }
  chart(d) { return delve.chart(this, d); }
  postBounty(d, n) { return delve.postBounty(this, d, n); }
  callRaid(d) { return delve.callRaid(this, d); }
  /** Answer a party that is asking: "on", "rest" or "back". */
  decide(run, what) { return delve.decide(this, run, what); }
  holdCup(purse = 0) { return arena.hold(this, purse); }
  setTicket(v) { arena.cupState(this.S).price = clamp(Math.round(v), 0, arena.CUP.top); return { ok: true }; }
  lendRelic(id) { return relics.lend(this, id); }
  recallRelic(id) { return relics.recall(this, id); }
  recruit(i) { return people.recruit(this, i); }
  rankUp() { return progress.rankUp(this); }
  rankNeeds() { return progress.rankNeeds(this); }
  spendPerk(id) { return progress.spendPerk(this, id); }
  castPower(id, zone, x, z) { return progress.castPower(this, id, zone, x, z); }
  answer(i) { return progress.answer(this, i); }
}

export const DEF_KIND = { adv: "classes", vil: "villagers", mob: "mobs", npc: "villagers" };
export const ROOM = { w: 15, d: 11 }; // a dungeon room, in tiles, centred on (0, 0)
export const MAYOR = {
  name: "The mayor", role: "front", look: { cloth: "#8f2340", trim: "#ffd34d", hat: "top", cape: "#5b2338", weapon: "cane", chain: true, size: 1.08 },
  hp: 130, atk: 12, def: 7, speed: 2.7, basic: "strike", abilities: ["smite"], lines: [],
};
