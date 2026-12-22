// Towns saved at a moment worth looking at: a party in a side room, a champion, a boss about to be met, a question, a tournament.
// check.mjs plays them; for pictures, write them out: node township/tools/moments.mjs <folder> [name ...], then tools/shots.mjs with one of the files.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadContent } from "../js/packs/index.js";
import { Sim } from "../js/sim/sim.js";
import { arrive } from "../js/sim/people.js";
import { bossOf, crown, openRoom } from "../js/sim/delve.js";
import { place } from "../js/sim/town.js";
import { refreshHp } from "../js/sim/combat.js";
import { demoTown } from "../js/demo.js";

const OLD = ["knight", "ranger", "mage", "cleric"], NEW = ["paladin", "beastmaster", "druid", "engineer"];
/** A party standing in a cleared room of a dungeon. */
function party(reg, d, classes, lvl, more = {}) {
  const sim = Sim.create(reg, { town: "fernvale", name: "Fernvale", mayor: "Alder", seed: 11 }), S = sim.S; S.rank = 2; S.raids.next = 1e9; for (const a of sim.adventurers()) sim.removeActor(a);
  const p = classes.map((cls) => arrive(sim, { cls, lvl, trait: "hardy" })), run = { id: "run1", d, party: p.map((a) => a.id), floor: 2, room: 1, phase: "clear", t: 0, gold: 40, res: { ore: 3 }, kills: 3, cleared: 2, trail: ["fight", "treasure", "fight"], tale: [], goal: 9, dare: true, boss: false, seed: 5, start: S.time, base: Object.fromEntries(p.map((a) => [a.id, { ...a.tally }])), ...more };
  p.forEach((a, i) => { a.zone = run.id; a.x = a.px = -3 + (i % 2); a.z = a.pz = i - 1.5; a.y = 0; a.task = null; a.potions = reg.has("items", "minor_potion") ? { minor_potion: 1 } : {}; refreshHp(sim, a); a.hp = a.maxHp; }); S.runs.push(run); return { sim, run, p };
}
const until = (sim, done, most = 60) => { for (let i = 0; i < most * 10 && !done(); i++) sim.tick(0.1); };
const room = (id, d, team, lvl) => (reg) => { const { sim, run } = party(reg, d, team, lvl); openRoom(sim, run, id); return sim; };
const boss = (d, lvl) => (reg) => { const D = reg.get("dungeons", d), { sim, run } = party(reg, d, NEW, lvl, { floor: D.floors, room: D.rooms - 1 }); until(sim, () => run.boss && run.phase === "enter"); return sim; };
/** The town behind the title screen with an arena, a museum and four relics. */
function town(reg) {
  const sim = demoTown(reg), S = sim.S; S.rank = 3; S.gold = 9000; S.raids.next = 1e9; for (const id of ["arena", "museum"]) { let at = null; for (let q = 3; q < 18 && !at; q++) for (let x = -q; x <= q && !at; x++) for (let z = -q; z <= q && !at; z++) if (sim.canBuild(id, x, z, 0).ok) at = [x, z]; if (!at) throw new Error(`No room for the ${id}`); place(sim, id, ...at, 0, { free: true, done: true }).staff = reg.get("buildings", id).workers; }
  for (const id of ["thirst", "ratsbane", "lucky_button", "gravemail"]) S.relics[id] = { day: 3, d: "crypt", boss: null, hero: null, held: [] }; S.stats.relics = 4; for (const r of S.runs.splice(0)) for (const i of r.party) sim.removeActor(sim.actor(i)); while (sim.adventurers().length < 6) arrive(sim, { lvl: 6, cls: ["knight", "mage", "beastmaster", "berserker"][sim.adventurers().length % 4] });
  for (const a of sim.adventurers()) Object.assign(a, { zone: "town", inside: null, task: null, hp: a.maxHp }); S.time = 120 * 8 + 120 * 0.45; if (S.cup) S.cup.next = S.time + 1000; else S.cup = { next: S.time + 1000, last: -1e9, n: 0, price: 6, champ: null, on: null }; return sim;
}
export const moments = {
  treasure: room("treasure", "burrow", OLD, 9), trap: room("trap", "crypt", OLD, 9), shrine: room("shrine", "crypt", NEW, 9), rescue: room("rescue", "sunken", NEW, 16), pedlar: room("pedlar", "forge", OLD, 16), den: room("den", "burrow", NEW, 10),
  champions(reg) { const { sim, run } = party(reg, "sunken", NEW, 18); openRoom(sim, run, "den"); for (const m of sim.S.actors.filter((a) => a.side === "foe")) sim.removeActor(m); ["drowned", "crabknight", "siren", "eel"].forEach((id, i) => crown(sim, sim.spawnMob(id, run.id, 3 + (i % 2) * 1.8, -3 + i * 2, 14, { dir: -Math.PI / 2 }), ["burning", "frostbound", "stormcalled", "giant"][i])); return sim; },
  boss: boss("burrow", 9), kraken: boss("sunken", 19),
  ask(reg) { const { sim, run, p } = party(reg, "burrow", OLD, 8, { goal: 2, room: reg.get("dungeons", "burrow").rooms }); sim.listening = true; for (const a of p) a.hp *= 0.6; until(sim, () => run.phase === "ask"); if (run.phase !== "ask" || !bossOf(sim, run.d)) throw new Error("they did not ask"); return sim; },
  town, cup(reg) { const sim = town(reg), r = sim.holdCup(150); if (!r.ok) throw new Error(r.why); until(sim, () => sim.S.cup.on?.phase === "fight", 90); return sim; },
};
/** A moment as the text of a save. */
export const moment = (name, reg = loadContent()) => { const sim = moments[name](reg); sim.drain(); return sim.save(); };

if (process.argv[1] === fileURLToPath(import.meta.url)) { const [dir, ...names] = process.argv.slice(2); if (!dir) { console.log(`Which folder? Moments: ${Object.keys(moments).join(", ")}`); process.exit(1); } mkdirSync(dir, { recursive: true }); for (const n of names.length ? names : Object.keys(moments)) { writeFileSync(join(dir, `${n}.json`), moment(n)); console.log(n); } }
