// How long fights last and who wins them: parties of four at several levels against each dungeon's boss and an ordinary room.
// Run: node township/tools/duel.mjs [dungeon ...]
import { loadContent } from "../js/packs/index.js";
import { Sim } from "../js/sim/sim.js";
import { floorLevel } from "../js/sim/delve.js";
import { arrive } from "../js/sim/people.js";

const reg = loadContent(), want = process.argv.slice(2), TEAM = ["knight", "ranger", "mage", "cleric"], tierFor = (l) => (l < 4 ? 1 : l < 9 ? 2 : l < 15 ? 3 : l < 22 ? 4 : 5);
function fight(d, lvl, boss, seed) {
  const sim = Sim.create(reg, { town: "fernvale", seed }), D = reg.get("dungeons", d); for (const a of sim.adventurers()) sim.removeActor(a); sim.S.rank = 5; const party = TEAM.map((cls) => arrive(sim, { cls, lvl }));
  const id = "run1", floor = boss ? D.floors : Math.ceil(D.floors / 2), L = floorLevel(sim, d, floor); party.forEach((a, i) => { for (const slot of ["weapon", "armor", "charm"]) { const it = reg.all("items").filter((q) => q.slot === slot && q.tier <= tierFor(lvl) && (!q.for || q.for.includes(a.def))).sort((p, q) => q.tier - p.tier)[0]; if (it) a.gear[slot] = it.id; } a.potions = {}; const heal = reg.all("items").find((q) => q.slot === "potion" && q.heal); if (heal) a.potions[heal.id] = 2; a.zone = id; a.x = a.px = -5; a.z = a.pz = -2 + i * 1.3; a.y = 0; a.hp = 1e9; });
  sim.S.runs.push({ id, d, party: party.map((a) => a.id), floor, room: boss ? D.rooms - 1 : 0, phase: "clear", t: 9, gold: 0, res: {}, kills: 0, cleared: 0, boss: false, goal: 99, dare: true, seed: 5 }); const r = sim.S.runs[0]; let t = 0, began = null; const clock = () => { sim.tick(0.1); t += 0.1; };
  while (r.phase !== "fight" && t < 20) clock(); for (const a of party) a.hp = a.maxHp; began = t; const foes = sim.S.actors.filter((a) => a.zone === id && a.side === "foe").length; let left = 1; while (r.phase === "fight" && t - began < 240 && sim.S.runs.includes(r)) { clock(); left = party.reduce((q, a) => q + Math.max(0, a.hp) / a.maxHp, 0) / 4; } return { t: t - began, won: r.phase !== "fight" ? party.some((a) => a.hp > 0) && !sim.S.actors.some((a) => a.zone === id && a.side === "foe" && a.hp > 0) : false, left, L, foes, gear: party.map((a) => Object.keys(a.gear).length) };
}
for (const d of want.length ? want : reg.ids?.("dungeons") ?? reg.all("dungeons").map((q) => q.id)) for (const boss of [false, true]) { const base = fight(d, 5, boss, 1).L, row = []; for (const off of [-3, 0, 4]) { const l = Math.max(1, base + off), R = [1, 2, 3].map((s) => fight(d, l, boss, s)), avg = (f) => R.reduce((q, r) => q + f(r), 0) / R.length; row.push(`L${String(l).padStart(2)} ${avg((r) => r.t).toFixed(0).padStart(3)}s win ${Math.round(avg((r) => r.won) * 100)}% hp ${Math.round(avg((r) => r.left) * 100)}%`); } console.log(`${d.padEnd(8)} ${boss ? "boss" : "room"} L${base}  ${row.join("  |  ")}`); }
