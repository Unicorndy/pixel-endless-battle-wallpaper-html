// The small town behind the title screen: a layout played out once and written down. It is thrown away when a game begins.
import { Sim } from "./sim/sim.js";
import { place } from "./sim/town.js";
import { arrive, settle } from "./sim/people.js";

const BUILT = [["cottage",2,-1,0,2],["inn",0,2,0,1],["weaponsmith",3,1,0,1],["cottage",-4,0,0,2],["apothecary",-2,-4,1,1],["farm",-3,4,1,1],["lumber",2,-4,1,2],["quarry",-6,-3,0,1],["cottage",-3,2,0,1],["armorer",-6,3,0,1],["guild",0,-7,0,1],["garden",-5,-5,0,2],["cottage",4,-1,1,1],["watchtower",-7,1,0,1],["cottage",-3,-7,0,1],["tavern",6,0,0,1],["temple",3,5,0,1],["market",-9,-3,1,1],["farm",6,-5,1,1],["cottage",1,6,0,1],["inn",-8,-6,0,1],["cottage",-5,-7,0,1],["flowers",-3,-3,0,1],["lamp",1,-3,0,1],["fountain",4,-6,0,1],["cottage",-9,1,0,1],["watchtower",-3,-9,1,1],["cottage",0,-9,1,1],["cottage",6,4,0,1],["cottage",-1,8,0,1],["cottage",-4,8,0,1],["cottage",-8,4,0,1]];
const ROADS = [2271,2400,2401,2402,2278,2341,2340,1957,2203,2265,2457,2458,2459,2460,2022,2075,2139,2074,2264,2528,2593,2658,2659,2660,2661,2662,2598,2534,2470,2464,2025,2090,2153,2217,2281,2280,2279,2023,2024,1758,1759,1695,1631,1567,1570,1571,1572,1636,1897,1961];
const HEROES = [["knight", 5], ["ranger", 5], ["mage", 4], ["cleric", 4], ["rogue", 3], ["barbarian", 4], ["monk", 3]];

export function demoTown(reg) {
  const sim = Sim.create(reg, { town: "fernvale", mayor: "Alder", seed: 11 }), S = sim.S; S.rank = 2; S.gold = 4000; S.time = 120 * 7.4; for (const r in S.res) S.res[r] = 160;
  for (const [def, x, z, rot, level] of BUILT) if (reg.has("buildings", def)) try { place(sim, def, x, z, rot, { free: true, done: true, level }); } catch { /* the land has changed: leave it out */ }
  for (const k of ROADS) if (!sim.grid[k]) { S.roads.push(k); sim.road[k] = 1; } sim.layoutRev = (sim.layoutRev ?? 0) + 1;
  for (let i = 0; i < 16; i++) settle(sim, { x: (i % 5) - 2, z: 4 + (i >> 2) * 0.7 }); for (const [cls, lvl] of HEROES) if (reg.has("classes", cls)) arrive(sim, { cls, lvl });
  for (const b of S.buildings) for (const it of reg.all("items")) if (it.shop === b.def) b.stock[it.id] = 4; for (let i = 0; i < 6; i++) sim.advance(5); sim.drain(); return sim;
}
