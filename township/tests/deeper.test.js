// Deeper Dungeons: gifts, champions, side rooms, the question, relics and the museum, companions, shapes and turrets, the arena.
import test from "node:test";
import assert from "node:assert/strict";
import { fresh, reg, run, sane } from "./helpers.js";
import { Sim, ROOM, DAY } from "../js/sim/sim.js";
import { applyStatus, formOf, hurt, spark, stats } from "../js/sim/combat.js";
import { ASK, champName, crown, floorLevel, openRoom } from "../js/sim/delve.js";
import { arrive } from "../js/sim/people.js";
import { findRelic, gearTier, lend, newDay, onShow, putAway, takings, unfound } from "../js/sim/relics.js";
import { CUP, RING, crowd } from "../js/sim/arena.js";
import { catalogue, centre, place } from "../js/sim/town.js";

/** A party inside a dungeon, standing in a room that has just been cleared. */
function delving({ classes = ["knight", "ranger", "mage", "cleric"], lvl = 8, d = "burrow", listening = false, seed = 7, ...more } = {}) {
  const sim = fresh({ seed }); for (const a of sim.adventurers()) sim.removeActor(a); sim.listening = listening; const party = classes.map((cls) => arrive(sim, { cls, lvl, trait: "hardy" }));
  const r = { id: "run1", d, party: party.map((a) => a.id), floor: 2, room: 0, phase: "clear", t: 0, gold: 0, res: {}, kills: 0, cleared: 0, trail: [], tale: [], goal: 9, dare: true, boss: false, seed: 5, start: 0, ...more };
  for (const a of party) { a.zone = r.id; a.x = a.px = -4; a.z = a.pz = 0; a.y = 0; a.hp = a.maxHp; a.task = null; } sim.S.runs.push(r); sim.drain(); return { sim, r, party };
}
const tickUntil = (sim, done, max = 60) => { const out = []; for (let i = 0; i < max * 10 && !done(); i++) { sim.tick(0.1); out.push(...sim.drain()); } return out; };
const foe = (sim, id, def = "goblin", x = 1, more = {}) => sim.spawnMob(def, id, x, 0, 5, more);

// ---------------------------------------------------------------- champions and gifts
test("every champion can be every monster, and each is worth more than the plain one", () => {
  const { sim, r } = delving(); for (const c of reg.all("champions")) for (const m of reg.all("mobs").filter((q) => !q.hidden)) { const plain = foe(sim, r.id, m.id), a = foe(sim, r.id, m.id); crown(sim, a, c.id); assert.ok(a.maxHp > plain.maxHp * 1.5, `${champName(sim, a)} is no tougher`); assert.ok(a.size > plain.size); assert.match(champName(sim, a), new RegExp(`^${c.name} `)); sim.removeActor(a); sim.removeActor(plain); }
  const gold = (champ) => { const { sim, r, party } = delving(); const a = foe(sim, r.id); if (champ) crown(sim, a, "giant"); hurt(sim, a, 1e6, party[0]); return r.gold; }; assert.ok(gold(true) > gold(false) * 3.5);
});
test("what each champion does: burning, vampiric, splitting, frostbound and stormcalled", () => {
  const { sim, r, party } = delving(), [k] = party; k.x = 0.4;
  const burning = foe(sim, r.id); crown(sim, burning, "burning"); for (let i = 0; i < 30; i++) spark(sim, burning, "hit", k, 5); assert.ok(k.status.some((s) => s.id === "burn")); const was = k.hp; hurt(sim, burning, 1e6, k); assert.ok(k.hp < was, "it goes off when it falls");
  const vampire = foe(sim, r.id); crown(sim, vampire, "vampiric"); vampire.hp = 10; spark(sim, vampire, "hit", k, 40); assert.ok(vampire.hp > 30);
  const two = foe(sim, r.id); crown(sim, two, "splitting"); const n = sim.S.actors.length; hurt(sim, two, 1e6, k); assert.equal(sim.S.actors.length, n + 2); assert.ok(sim.S.actors.at(-1).size < two.size && !sim.S.actors.at(-1).champ);
  const storm = foe(sim, r.id); crown(sim, storm, "stormcalled"); const before = party.reduce((s, a) => s + a.hp, 0); for (let i = 0; i < 40; i++) { storm.cd = {}; spark(sim, storm, "struck", k, 5); } assert.ok(party.reduce((s, a) => s + a.hp, 0) < before);
  const frost = foe(sim, r.id); crown(sim, frost, "frostbound"); for (let i = 0; i < 60; i++) { frost.cd = {}; spark(sim, frost, "struck", k, 5); } assert.ok(k.status.some((s) => s.id === "frozen"));
});
test("a gift never sets off another, however many there are", () => { const { sim, r, party } = delving(); party[0].gear = { weapon: "stormcaller", armor: "gravemail" }; const a = foe(sim, r.id); crown(sim, a, "stormcalled"); for (let i = 0; i < 200; i++) { a.hp = a.maxHp; party[0].hp = party[0].maxHp; a.cd = {}; party[0].cd = {}; spark(sim, party[0], "hit", a, 9); spark(sim, a, "struck", party[0], 9); } sane(sim); });
test("any blow wakes the charmed", () => { const { sim, r, party } = delving(); applyStatus(sim, party[0], "charmed", 5); assert.ok(party[0].status.length); hurt(sim, party[0], 1, foe(sim, r.id)); assert.ok(!party[0].status.some((s) => s.id === "charmed")); });
test("a sporecap bursts once, hurts those near it, and is gone", () => { const { sim, r, party } = delving({ classes: ["knight"], lvl: 12 }); r.phase = "fight"; const s = foe(sim, r.id, "sporecap", -3.4); tickUntil(sim, () => s.hp <= 0, 20); assert.equal(s.hp, 0); assert.ok(party[0].hp < party[0].maxHp); });

// ---------------------------------------------------------------- side rooms
for (const def of reg.all("rooms")) test(`side room "${def.id}": every outcome plays out`, () => {
  const seen = new Set(); for (let seed = 1; seed < 40 && seen.size < def.outcomes.length; seed++) {
    const { sim, r, party } = delving({ seed, lvl: 16, classes: seed % 2 ? ["knight", "ranger", "cleric"] : ["knight", "mage", "cleric"] }); for (const a of party) a.gold = 200; openRoom(sim, r, def.id); assert.equal(r.phase, "enter"); const ev = tickUntil(sim, () => r.side?.done || !sim.S.runs.includes(r), 60), t = ev.find((e) => e.k === "tale");
    if (!sim.S.runs.includes(r)) continue; assert.ok(t && r.tale.length, `seed ${seed}: nothing happened (${r.phase})`); assert.ok(!/[{}]|undefined|NaN/.test(t.text), t.text); seen.add(def.outcomes.findIndex((o) => o.text.replace(/\{\w+\}/g, "").slice(-9) === t.text.slice(-9) || (o.found && t.text.includes(o.found.split("{")[0].slice(0, 12)))));
    tickUntil(sim, () => !r.side || !sim.S.runs.includes(r), 90); assert.ok(!sim.S.runs.includes(r) || !r.side, `${def.id} never ends`); sane(sim);
  }
  assert.ok(seen.size >= Math.min(3, def.outcomes.length), `only saw ${seen.size} of ${def.outcomes.length}`);
});
test("side rooms turn up on real runs, never two in a row and never counted as a fight on the way down", () => {
  const sim = fresh({ seed: 3 }); let last = {}, n = 0, runs = new Set(); for (let s = 0; s < 1500; s++) { for (let i = 0; i < 10; i++) sim.tick(0.1); sim.drain(); for (const r of sim.S.runs) { runs.add(r.id); const t = r.trail; for (let i = 1; i < t.length; i++) assert.ok(!(reg.has("rooms", t[i]) && reg.has("rooms", t[i - 1])), t.join()); if (reg.has("rooms", t.at(-1)) && last[r.id] !== t.length) n++; last[r.id] = t.length; assert.ok(r.floor <= reg.get("dungeons", r.d).floors && r.room <= reg.get("dungeons", r.d).rooms); } } assert.ok(n > 3, `${n} side rooms in ${runs.size} runs`);
});
test("a freed traveller comes home with the party and stays", () => { const { sim, r } = delving({ lvl: 14 }), n = sim.villagers().length + sim.adventurers().length; openRoom(sim, r, "rescue"); assert.ok(sim.S.actors.some((a) => a.kind === "npc")); assert.equal(sim.villagers().length + sim.adventurers().length, n, "not one of us yet"); tickUntil(sim, () => r.side?.done, 60); assert.ok(!sim.S.actors.some((a) => a.kind === "npc")); r.goal = 1; tickUntil(sim, () => !sim.S.runs.length, 60); assert.equal(sim.villagers().length + sim.adventurers().length, n + 1); assert.equal(sim.S.stats.rescued, 1); });
test("the pedlar is paid by the heroes, and the sales tax comes to the town", () => { const { sim, r, party } = delving({ classes: ["knight", "mage"] }); for (const a of party) { a.gold = 100; a.potions = {}; } const gold = sim.S.gold; sim.rng.s = 5; openRoom(sim, r, "pedlar"); tickUntil(sim, () => r.side?.done, 20); assert.ok(party.every((a) => a.gold < 100 && Object.values(a.potions).some((n) => n > 0))); assert.ok(sim.S.gold > gold); });

// ---------------------------------------------------------------- the question
test("a party before the boss asks the mayor, waits, and does as it is told", () => {
  const D = reg.get("dungeons", "burrow"), at = { floor: D.floors, room: D.rooms - 1, listening: true, dare: false };
  const ask = () => { const q = delving(at), ev = tickUntil(q.sim, () => q.r.phase === "ask", 10); assert.ok(ev.some((e) => e.k === "ask" && e.why === "boss")); return q; };
  const back = ask(); assert.ok(back.sim.decide("run1", "back").ok); assert.equal(back.sim.S.lastRun.how, "back"); assert.ok(!back.sim.decide("run1", "on").ok);
  const on = ask(); on.sim.decide("run1", "on"); assert.ok(on.party.every((a) => a.status.some((s) => s.id === "heartened"))); tickUntil(on.sim, () => on.r.boss, 60); assert.ok(on.r.boss);
  const rest = ask(); for (const a of rest.party) a.hp = a.maxHp * 0.3; rest.sim.decide("run1", "rest"); assert.equal(rest.r.phase, "rest"); tickUntil(rest.sim, () => rest.r.phase !== "rest", 12); assert.ok(rest.party.some((a) => a.hp > a.maxHp * 0.6));
  const wait = ask(); tickUntil(wait.sim, () => !wait.sim.S.runs.length, ASK + 3); assert.equal(wait.sim.S.lastRun.how, "back", "left to itself it does what it would have done");
});
test("nobody asks when the mayor is not listening, and never more than twice in a run", () => {
  const quiet = delving({ goal: 2, room: 2 }), ev = tickUntil(quiet.sim, () => !quiet.sim.S.runs.length, 30); assert.ok(!ev.some((e) => e.k === "ask")); assert.equal(quiet.sim.S.lastRun.how, "back");
  const many = delving({ goal: 1, lvl: 30, listening: true }); let n = 0; for (let i = 0; i < 3000 && many.sim.S.runs.length; i++) { many.sim.tick(0.1); for (const e of many.sim.drain()) if (e.k === "ask") n++; if (many.r.phase === "ask") many.sim.decide("run1", "on"); } assert.ok(n > 0 && n <= 2, `${n} questions`);
});

// ---------------------------------------------------------------- relics and the museum
test("each boss carries a relic, there is only one of each, and it goes to whoever it suits", () => {
  for (const it of reg.all("items").filter((i) => i.relic)) { assert.ok(it.does && it.text && it.gifts?.length, it.id); for (const d of [it.from ?? []].flat()) assert.ok(reg.has("dungeons", d), `${it.id}: no dungeon ${d}`); }
  for (const b of reg.all("bosses").filter((q) => !["regent", "vesper", "ouroth", "morbus"].includes(q.id))) assert.ok(reg.all("items").some((i) => i.relic && i.boss === b.id), b.id);
  const { sim, r, party } = delving(), it = findRelic(sim, r, { boss: "grubnak" }); assert.equal(it.id, "moss_mantle"); const who = party.find((a) => a.gear.armor === it.id); assert.ok(who && sim.S.relics.moss_mantle.hero === who.id); assert.ok(!unfound(sim, { d: "burrow", boss: "grubnak" }).length);
  let n = 0; while (findRelic(sim, r)) n++; assert.ok(n >= 2); assert.equal(findRelic(sim, r), null, "when they are gone they are gone"); assert.equal(new Set(Object.keys(sim.S.relics)).size, n + 1);
});
test("relics are never sold, never handed out to newcomers, and come home when their owner leaves", () => {
  const sim = fresh(); sim.S.rank = 5; for (const def of ["weaponsmith", "armorer", "enchanter"]) { const b = { def, level: 3 }; assert.ok(catalogue(sim, b).every((i) => !i.relic)); } for (let i = 0; i < 30; i++) { const a = arrive(sim, { lvl: 30 }); assert.ok(Object.values(a.gear).every((id) => !reg.get("items", id).relic)); }
  const a = sim.adventurers()[0]; sim.S.relics.thirst = { day: 1, d: "crypt", hero: null, held: [] }; a.gear = {}; a.lvl = 40; const q = lend(sim, "thirst"); assert.ok(q.ok); assert.equal(q.hero.gear.weapon, "thirst"); assert.equal(gearTier(sim, q.hero, "weapon"), 4); assert.ok(!lend(sim, "thirst").ok); sim.removeActor(q.hero); assert.deepEqual(onShow(sim), ["thirst"]);
  assert.ok(sim.recallRelic("thirst").ok === false); lend(sim, "thirst"); const holder = sim.actor(sim.S.relics.thirst.hero), before = stats(sim, holder).atk; assert.ok(sim.recallRelic("thirst").ok); assert.ok(stats(sim, holder).atk < before); assert.equal(putAway(sim, holder, "weapon"), null);
});
test("a relic that raises the fallen does so once in each dungeon", () => { const { sim, r, party } = delving(), [k] = party; k.gear.charm = "abbots_bell"; hurt(sim, k, 1e6, foe(sim, r.id)); assert.ok(k.hp > 0); hurt(sim, k, 1e6, foe(sim, r.id)); assert.equal(k.hp, 0); });
test("the museum sells tickets to what nobody carries", () => {
  const sim = fresh(); sim.S.rank = 3; const b = place(sim, "museum", 5, 5, 0, { free: true, done: true }); assert.equal(takings(sim, b), 0); sim.S.relics.thirst = { day: 1, hero: null, held: [] }; const one = takings(sim, b); assert.ok(one > 10); sim.S.bosses.grubnak = 1; assert.ok(takings(sim, b) > one); b.staff = 1; const gold = sim.S.gold; newDay(sim); assert.equal(sim.S.gold, gold + takings(sim, b)); sim.S.relics.thirst.hero = sim.adventurers()[0].id; assert.ok(takings(sim, b) < one + 10);
});

// ---------------------------------------------------------------- the new adventurers
test("a beastmaster's wolf comes along, fights, returns for the next room, and does not stay in town", () => {
  const { sim, r, party } = delving({ classes: ["beastmaster", "knight"], lvl: 9 }), wolves = () => sim.S.actors.filter((a) => a.def === "wolf"); openRoom(sim, r, "den"); assert.equal(wolves().length, 1); assert.equal(wolves()[0].owner, party[0].id); const dealt = party[0].tally.damage; hurt(sim, wolves()[0], 1e6, foe(sim, r.id)); tickUntil(sim, () => r.phase === "fight", 5); assert.ok(sim.S.actors.some((a) => a.side === "foe")); tickUntil(sim, () => r.trail.length > 1, 90); if (sim.S.runs.length) assert.equal(wolves().filter((w) => w.hp > 0).length, 1, "back for the next room");
  r.goal = 0; r.phase = "clear"; r.t = 3; r.boss = false; r.side = null; tickUntil(sim, () => !sim.S.runs.length, 100); assert.equal(wolves().length, 0); assert.ok(party[0].tally.damage >= dealt);
});
test("a druid in trouble becomes a bear, and is themself again after", () => { const { sim, r, party } = delving({ classes: ["druid"], lvl: 6 }), [d] = party; assert.equal(formOf(sim, d), null); const def = stats(sim, d).def; applyStatus(sim, d, "bear", 3); assert.equal(formOf(sim, d).id, "bearform"); assert.ok(stats(sim, d).def > def * 1.5); r.phase = "fight"; d.hp = d.maxHp * 0.6; d.status = []; for (let i = 0; i < 3; i++) foe(sim, r.id, "slime", 0 + i); const ev = tickUntil(sim, () => formOf(sim, d), 25); assert.ok(formOf(sim, d), "never changed"); assert.ok(ev.some((e) => e.k === "skill" && e.name === "Bear shape")); });
test("an engineer's turret stands still, shoots, and there are never more than two", () => { const { sim, r } = delving({ classes: ["engineer", "knight"], lvl: 9 }); r.phase = "fight"; const big = foe(sim, r.id, "treant", 4); big.maxHp = big.hp = 1e5; let most = 0; tickUntil(sim, () => { const T = sim.S.actors.filter((a) => a.def === "turret" && a.hp > 0); most = Math.max(most, T.length); for (const t of T) { t.home ??= [t.x, t.z]; assert.ok(Math.hypot(t.x - t.home[0], t.z - t.home[1]) < 0.05, "it moved"); } return false; }, 45); assert.ok(most >= 1 && most <= 2, `${most} turrets`); });

// ---------------------------------------------------------------- the arena
function withArena(n = 5) { const sim = fresh({ seed: 9 }); sim.S.rank = 3; sim.S.raids.next = 1e9; sim.S.gold = 5000; const b = place(sim, "arena", 5, 3, 0, { free: true, done: true }); b.staff = 2; while (sim.adventurers().length < n) arrive(sim, { lvl: 6, cls: ["knight", "mage", "berserker", "beastmaster", "engineer"][sim.adventurers().length % 5] }); for (const a of sim.adventurers()) { a.hp = a.maxHp; a.task = null; } return { sim, b }; }
test("a tournament: three bouts, one winner, tickets for the town, and everybody walks away", () => {
  const { sim, b } = withArena(), gold = sim.S.gold; assert.ok(sim.holdCup(150).ok); assert.ok(!sim.holdCup(0).ok); assert.equal(sim.S.gold, gold - 150); const four = sim.S.cup.on.ids, c = centre(sim, b); assert.equal(four.length, 4); let bouts = 0;
  for (let i = 0; i < 3000 && sim.S.cup.on; i++) { sim.tick(0.1); for (const e of sim.drain()) { if (e.k === "bout") bouts++; assert.notEqual(e.k === "die" && four.includes(e.id), true, "somebody died"); } const ring = sim.S.actors.filter((a) => a.zone === "arena" && a.kind === "adv"); assert.ok(ring.length === 0 || ring.length === 2); for (const a of ring) assert.ok(Math.hypot(a.x - c.x, a.z - c.z) < RING + 0.35, "out of the ring"); sane(sim); }
  assert.equal(sim.S.cup.on, null); assert.equal(bouts, 3); assert.equal(sim.S.stats.cups, 1); assert.ok(four.includes(sim.S.cup.champ.id)); assert.ok(b.takings > 0); for (const id of four) { const a = sim.actor(id); assert.ok(a.hp > 0 && a.zone === "town" && a.side === "town" && !a.inside, a.name); } assert.ok(!sim.S.actors.some((a) => a.zone === "arena")); assert.ok(!sim.holdCup(0).ok, "the ring needs raking");
});
test("a raid calls the tournament off and the purse comes back", () => { const { sim } = withArena(), gold = sim.S.gold; sim.holdCup(400); run(sim, 25); assert.ok(sim.S.cup.on); sim.S.raids.last = -1e9; assert.ok(sim.callRaid("burrow").ok); sim.tick(0.1); assert.equal(sim.S.cup.on, null); assert.ok(sim.S.gold >= gold); assert.ok(sim.adventurers().every((a) => a.side === "town" && a.zone !== "arena")); });
test("dear tickets sell to fewer people, and there is a best price in between", () => { const { sim } = withArena(), at = (p) => crowd(sim, 0, p); assert.equal(at(0).gold, 0); assert.ok(at(3).heads > at(15).heads); const best = Math.max(...Array.from({ length: CUP.top + 1 }, (_, p) => at(p).gold)); assert.ok(best > at(2).gold && best > at(CUP.top).gold); });
test("tournaments come round by themselves", () => { const { sim } = withArena(6); let n = 0; for (let s = 0; s < DAY * 5 && n < 1; s++) { run(sim, 1); n = sim.S.stats.cups ?? 0; } assert.ok(n >= 1); });

// ---------------------------------------------------------------- saves
test("a save made in the middle of any of it loads and goes on", () => {
  const { sim, r } = delving({ classes: ["beastmaster", "engineer", "druid"], lvl: 10 }); openRoom(sim, r, "rescue"); run(sim, 3); const again = Sim.load(reg, JSON.parse(sim.save())); assert.ok(again.S.runs[0].side); run(again, 120); sane(again);
  const cup = withArena().sim; cup.holdCup(); for (let i = 0; i < 900 && cup.S.cup.on?.phase !== "fight"; i++) cup.tick(0.1); assert.equal(cup.S.cup.on.phase, "fight"); const c2 = Sim.load(reg, JSON.parse(cup.save())); run(c2, 200); assert.equal(c2.S.cup.on, null); assert.equal(c2.S.stats.cups, 1); sane(c2);
});
test("a save from before all this still loads", () => { const sim = fresh(); run(sim, 200); const S = JSON.parse(sim.save()); delete S.relics; delete S.cup; for (const q of S.runs) for (const k of ["trail", "tale", "things", "side", "ask"]) delete q[k]; delete S.dungeons.sunken; const old = Sim.load(reg, S); assert.deepEqual(old.S.relics, {}); assert.ok(old.S.dungeons.sunken); run(old, 200); sane(old); });
test("rooms, boss entrances and relics leave the deepest floor where it was", () => { const sim = fresh(); assert.equal(floorLevel(sim, "burrow", 4), 5); assert.ok(ROOM.w === 15 && ROOM.d === 11); });
