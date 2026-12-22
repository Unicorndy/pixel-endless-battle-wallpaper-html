// The rules, without a screen: saves, building, money, moods, bosses.
import test from "node:test";
import assert from "node:assert/strict";
import { Sim } from "../js/sim/sim.js";
import { bossOf, floorLevel } from "../js/sim/delve.js";
import { arrive } from "../js/sim/people.js";
import { canReach, reachable } from "../js/sim/town.js";
import { Camera } from "../js/render/camera.js";
import { find } from "../tools/bot.mjs";
import { fresh, full, reg, run, sane } from "./helpers.js";

test("the same seed and the same orders give the same town", { timeout: 20000 }, () => { const a = fresh(), b = fresh(); run(a, 240, {}); run(b, 240, {}); assert.equal(a.save(), b.save()); });
test("a loaded save goes on exactly like the original", { timeout: 20000 }, () => { const a = fresh(); run(a, 200, {}); const b = Sim.load(reg, JSON.parse(a.save())); assert.equal(b.S.actors.length, a.S.actors.length); assert.equal(b.beauty, a.beauty); assert.equal(b.homes, a.homes); run(b, 200, {}); sane(b); assert.ok(b.S.time > a.S.time); });
test("a save survives content being taken away, and content being added", { timeout: 20000 }, () => {
  const a = fresh({ town: "saltmere" }, full); a.S.rank = 2; a.S.gold = 9000; a.S.res.timber = 200; const at = find(a, "fishmonger"); assert.ok(at); assert.ok(a.build("fishmonger", ...at).ok); run(a, 60); sane(a);
  const c = fresh({}, full); c.S.rank = 2; c.S.gold = 9000; c.S.res.timber = 200; const q = find(c, "fishmonger"); c.build("fishmonger", ...q); c.adventurers()[0].gear.boots = "sea_boots"; run(c, 60); const less = Sim.load(reg, JSON.parse(c.save())); assert.ok(!less.S.buildings.some((b) => b.def === "fishmonger")); run(less, 120); sane(less);
  const old = fresh(); run(old, 30); const more = Sim.load(full, JSON.parse(old.save())); assert.ok(more.S.dungeons.seacave && more.S.res.pearls !== undefined); run(more, 60); sane(more);
});
test("every town leaves room to build, and a way to every dungeon", () => {
  for (const t of full.all("towns")) for (const seed of [1, 2]) { const sim = fresh({ town: t.id, seed }, full), m = sim.map; let room = 0; for (let z = -8; z < 8; z++) for (let x = -8; x < 8; x++) if (sim.canBuild("cottage", x, z, 0).ok) room++; assert.ok(room > 90, `${t.id} has only ${room} places for a cottage`); for (const [id, s] of Object.entries(m.sites)) { const L = Math.hypot(s.x, s.z), p = m.near(s.x - (s.x / L) * 2.1, s.z - (s.z / L) * 2.1); assert.ok(sim.reach[m.idx(p.x, p.z)], `no way to ${id} in ${t.id}`); } }
});
test("a save made in the middle of a boss fight keeps the boss", () => {
  const sim = fresh(); sim.S.gold = 9000; for (const cls of ["cleric", "mage"]) arrive(sim, { cls, lvl: 6 }); for (const a of sim.adventurers()) a.lvl = 6; let boss = null;
  for (let i = 0; i < 1500 && !boss; i++) { for (const a of sim.adventurers()) { a.mood = 90; a.energy = 100; a.hp = a.maxHp; } sim.S.dungeons.burrow.bounty = 400; run(sim, 1); boss = sim.S.actors.find((a) => a.boss); }
  assert.ok(boss, "no party reached the boss"); const again = Sim.load(reg, JSON.parse(sim.save())), b = again.actor(boss.id); assert.ok(b, "the boss is gone"); assert.equal(b.hp, boss.hp); run(again, 120); sane(again);
});
test("a save from another version is refused politely", { timeout: 20000 }, () => assert.throws(() => Sim.load(reg, { v: 99 }), /different version/));
test("building: costs, land, and doors", { timeout: 20000 }, () => {
  const sim = fresh(), at = find(sim, "cottage"), g = sim.S.gold; assert.ok(sim.build("cottage", ...at).ok); assert.ok(sim.S.gold < g); assert.match(sim.build("cottage", ...at).why, /Something stands there/);
  assert.match(sim.canBuild("cottage", 25, 25, 0).why, /./); sim.S.gold = 0; const b = find(sim, "cottage"); assert.match(sim.build("cottage", ...b).why, /Not enough gold/); assert.match(sim.canBuild("tavern", ...b).why, /rank of hamlet/);
});
test("nothing can be built that walls in a door, however hard one tries", { timeout: 20000 }, () => {
  const sim = fresh(); sim.S.rank = 2; let n = 0; for (let k = 0; k < 400; k++) { sim.S.gold = 1e5; for (const r in sim.S.res) sim.S.res[r] = 1e4; const x = sim.rng.int(-11, 11), z = sim.rng.int(-11, 11); if (sim.build(sim.rng.pick(["cottage", "weaponsmith", "inn", "garden", "watchtower"]), x, z, sim.rng.int(0, 3)).ok) n++; }
  assert.ok(n > 12, `only ${n} buildings fitted`); for (const b of sim.S.buildings) assert.ok(canReach(sim, b), `${b.def} at ${b.x},${b.z} cannot be reached`); assert.ok(reachable(sim).some(Boolean));
});
/** Somewhere a building could go, away from where it is. */
const spotFor = (sim, b, rot = b.rot) => { for (let q = 4; q < 16; q++) for (let x = -q; x <= q; x++) for (let z = -q; z <= q; z++) if (Math.max(Math.abs(x), Math.abs(z)) === q && Math.hypot(x - b.x, z - b.z) > 3 && sim.canMove(b.id, x, z, rot).ok) return { x, z }; return null; };
test("a building can be moved: free, with its level, goods and people, and the ground it leaves is free again", { timeout: 20000 }, () => {
  const sim = fresh(); run(sim, 420, {}); const S = sim.S, b = S.buildings.find((q) => q.done && Object.keys(q.stock).length) ?? S.buildings.find((q) => q.done && !sim.bdef(q).fixed), was = { x: b.x, z: b.z, rot: b.rot }, gold = S.gold, kept = JSON.stringify([b.level, b.stock, b.takings, b.staff]), beauty = S.buildings.length;
  const to = spotFor(sim, b, (b.rot + 1) % 4); assert.ok(to, "nowhere to go"); const r = sim.moveBuilding(b.id, to.x, to.z, (b.rot + 1) % 4); assert.ok(r.ok, r.why); assert.deepEqual([b.x, b.z, b.rot], [to.x, to.z, (was.rot + 1) % 4]); assert.equal(S.gold, gold); assert.equal(JSON.stringify([b.level, b.stock, b.takings, b.staff]), kept); assert.equal(S.buildings.length, beauty);
  assert.ok(sim.canMove(b.id, was.x, was.z, was.rot).ok, "it could not go back"); const p = sim.doorOf(b); assert.ok(sim.reach[sim.map.idx(p.x, p.z)], "its door cannot be reached"); for (const a of S.actors) if (a.zone === "town" && !a.inside) assert.ok(sim.map.walkable(a.x, a.z), `${a.def} stands in a wall`);
  const served = b.served; run(sim, 240, {}); sane(sim); assert.ok(b.served >= served); const again = Sim.load(reg, JSON.parse(sim.save())); assert.deepEqual([again.building(b.id).x, again.building(b.id).z], [b.x, b.z]);
});
test("a moved building obeys the rules of a new one, but is not in its own way", { timeout: 20000 }, () => {
  const sim = fresh(); run(sim, 420, {}); const S = sim.S, [hall, other] = [S.buildings[0], S.buildings.find((q) => q !== S.buildings[0] && sim.bdef(q).size[0] > 1)];
  assert.ok(sim.canMove(other.id, other.x, other.z, other.rot).ok, "where it stands"); assert.match(sim.canMove(other.id, hall.x, hall.z, 0).why, /stands there/); assert.match(sim.canMove(other.id, 60, 60, 0).why, /ground|water|land/); const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]], aside = (may) => S.buildings.filter((b) => sim.bdef(b).size[0] > 1 && steps.some(([x, z]) => may(b, b.x + x, b.z + z).ok)).length; assert.ok(aside((b, x, z) => sim.canMove(b.id, x, z, b.rot)) > 0, "one step aside overlaps only itself"); assert.equal(aside((b, x, z) => sim.canBuild(b.def, x, z, b.rot)), 0);
  const gold = S.gold; for (const b of [...S.buildings]) { const to = spotFor(sim, b); if (to) assert.ok(sim.moveBuilding(b.id, to.x, to.z, b.rot).ok); } sane(sim); assert.equal(S.gold, gold); for (const b of S.buildings) if (sim.bdef(b).services) { const p = sim.doorOf(b); assert.ok(sim.bdef(b).open || sim.reach[sim.map.idx(p.x, p.z)], `${b.def} was walled in`); }
  assert.ok(sim.mayor.x && sim.moveMayor(sim.doorOf(hall).x, sim.doorOf(hall).z).ok, "even the hall moves"); run(sim, 200, {}); sane(sim); S.raid = { phase: "fight", d: "burrow", t: 0 }; assert.match(sim.canMove(other.id, other.x, other.z, other.rot).why, /raiders/);
});
test("the mayor goes where they are sent, or as near as anybody can get", () => {
  const sim = fresh(), m = sim.mayor, go = (x, z) => { const r = sim.moveMayor(x, z); for (let i = 0; i < 900 && m.path; i++) sim.tick(0.1); return r.ok; };
  const g = sim.map.gate; assert.ok(go(g.x, g.z)); assert.ok(Math.hypot(m.x - g.x, m.z - g.z) < 2); const hall = sim.S.buildings[0]; assert.ok(go(hall.x + 1, hall.z + 1), "into the middle of the hall"); assert.ok(sim.map.walkable(m.x, m.z)); assert.ok(Math.hypot(m.x - hall.x - 1, m.z - hall.z - 1) < 5);
  assert.equal(sim.moveMayor(500, 500).ok, false); m.x = m.px = hall.x + 1.5; m.z = m.pz = hall.z + 1.5; assert.ok(go(g.x, g.z), "even from inside a wall");
});
test("a sale pays the shop and the taxman, and the buyer gets the goods", { timeout: 20000 }, () => {
  const sim = fresh(); sim.S.gold = 5000; sim.S.res.ore = 200; sim.S.res.timber = 200; const at = find(sim, "weaponsmith"); sim.build("weaponsmith", ...at); for (const a of sim.adventurers()) { a.gold = 500; a.gear = {}; } run(sim, 150);
  assert.ok((sim.S.stats.sales ?? 0) > 0, "nothing was sold in 150 seconds"); assert.ok(sim.adventurers().some((a) => a.gear.weapon)); const led = [sim.S.ledger.today, ...sim.S.ledger.days]; assert.ok(led.some((d) => d.shops > 0)); assert.ok(led.some((d) => d["sales tax"] > 0));
});
test("heavy taxes make adventurers unhappy", { timeout: 20000 }, () => { const mood = (sales, toll) => { const sim = fresh({ seed: 3 }); sim.S.tax.sales = sales; sim.S.tax.toll = toll; run(sim, 420, {}); const l = sim.adventurers(); return (l.reduce((s, a) => s + a.mood, 0) / Math.max(1, l.length)) + l.length * 4 - (sim.S.stats.left ?? 0) * 6; }; assert.ok(mood(5, 5) > mood(60, 60)); });
test("bosses fall to a strong party, and the dungeon goes deeper", { timeout: 20000 }, () => {
  const sim = fresh(), was = floorLevel(sim, "burrow", 1); sim.S.gold = 9000; for (let i = 0; i < 2; i++) arrive(sim, { cls: ["cleric", "mage"][i], lvl: 14 }); assert.equal(sim.adventurers().length, 4); for (const a of sim.adventurers()) { a.lvl = 14; a.gear = { weapon: "steel_arms", armor: "plate_armor" }; } for (let i = 0; i < 900 && !sim.S.bosses[bossOf(sim, "burrow")] && !(sim.S.dungeons.burrow.clears > 0); i++) { for (const a of sim.adventurers()) { a.mood = 90; a.energy = 100; if (a.zone === "town") a.hp = a.maxHp; } sim.S.dungeons.burrow.bounty = 400; run(sim, 1); }
  assert.ok(sim.S.dungeons.burrow.clears > 0, "the burrow was not cleared"); assert.ok(floorLevel(sim, "burrow", 1) > was);
});
test("turning the view by hand settles on a quarter turn, either way", () => {
  const c = new Camera(), y = c.wantYaw, Q = Math.PI / 2, end = (by) => { c.twist(y, by); c.settle(y); return Math.round(((c.wantYaw - y) / Q) * 1000) / 1000 + 0; };
  assert.equal(end(0.2), 0); assert.equal(end(-0.2), 0); assert.equal(end(0.6), 1); assert.equal(end(-0.6), -1); assert.equal(end(Q * 2.1), 2); assert.equal(end(-Q * 3), -3);
  c.wantYaw = y; const at = () => { for (let i = 0; i < 200; i++) c.update(0.05); const o = c.project(0, 0, 0), p = c.project(3, 0, 0); return Math.atan2(p.y - o.y, p.x - o.x); }, a = at(); c.turn(1); const b = at(); assert.ok(Math.sin(b - a) > 0, "1 turns the picture clockwise");
});
test("raiders come by the fourth day, and three times in the first dozen, whatever the parties do", { timeout: 60000 }, () => {
  for (const town of ["fernvale", "highfrost", "sunmere"]) {
    const sim = fresh({ town, seed: 5 }), seen = []; for (let s = 0; s < 1400; s++) { for (let i = 0; i < 10; i++) sim.tick(0.1); for (const D of Object.values(sim.S.dungeons)) D.threat = 0; /* as if parties cleared rooms all day long */ for (const e of sim.drain()) if (e.k === "raid") seen.push([e.phase, sim.day, e.first, e.great]); }
    const warned = seen.filter((e) => e[0] === "warn"); assert.ok(warned.length >= 3, `${town}: only ${warned.length} raids in ${sim.day} days`); assert.ok(warned[0][1] <= 4, `${town}: the first raid came on day ${warned[0][1]}`); assert.equal(warned[0][2], true); assert.deepEqual(warned.slice(0, 3).map((e) => !!e[3]), [false, false, true]);
    assert.equal(seen[0][0], "soon", "nobody saw them coming"); assert.equal(seen.filter((e) => e[0] === "soon").length, seen.filter((e) => e[0] === "warn").length + (seen.at(-1)[0] === "soon" ? 1 : 0)); sane(sim);
  }
});
test("raiders can be called out, not twice in a row, and beating them pays more and counts", { timeout: 20000 }, () => {
  const sim = fresh(); assert.match(sim.callRaid("rift").why, /Chart it/); for (const a of sim.adventurers()) a.lvl = 9; assert.ok(sim.callRaid("burrow").ok); assert.match(sim.callRaid("burrow").why, /already on/); assert.equal(sim.S.raid.called, true); const saved = Sim.load(reg, JSON.parse(sim.save())); assert.equal(saved.S.raid.d, "burrow");
  for (let i = 0; i < 60 && sim.S.raid; i++) { for (const a of sim.adventurers()) a.hp = a.maxHp; run(sim, 5); for (const a of sim.S.actors) if (a.raid && sim.S.raid?.phase === "fight") a.hp = Math.min(a.hp, 1); } assert.equal(sim.S.raid, null); assert.equal(sim.S.stats.raidsWon, 1); assert.match(sim.callRaid("burrow").why, /breath/);
});
test("a town saved before raids kept a calendar gets one", () => { const a = fresh(); run(a, 60); const S = JSON.parse(a.save()); delete S.raids; const b = Sim.load(reg, S); assert.ok(b.S.raids.next > b.S.time); run(b, 30); sane(b); });
test("nobody dies for good defending the town", { timeout: 20000 }, () => { const sim = fresh(); sim.callRaid("burrow"); run(sim, 30); assert.equal(sim.S.raid.phase, "fight"); const who = sim.adventurers().filter((a) => a.zone === "town").map((a) => a.id); assert.ok(who.length); for (let i = 0; i < 40; i++) { for (const id of who) { const a = sim.actor(id); if (a?.hp > 0 && a.zone === "town" && sim.S.raid) a.hp = 0.5; } run(sim, 5); } for (const id of who) assert.ok(sim.actor(id), "one of them is gone"); });
