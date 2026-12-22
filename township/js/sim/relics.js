// Relics: named things with powers of their own (gifts, see sim/combat.js). There is only one of each. A relic comes home from a dungeon
// with whoever it suits best; what nobody carries goes on show in the museum, where it brings in visitors. Items with relic: true.

import { earn, grow, isOpen } from "./town.js";
import { refreshHp } from "./combat.js";

const item = (sim, id) => (id ? sim.reg.find("items", id) : null);
/** How good a hero's gear is in a slot, in shop tiers; a relic counts for one more, so it is not swapped for the first shiny thing. */
export function gearTier(sim, a, slot) { const it = item(sim, a.gear?.[slot]); return it ? it.tier + (it.relic ? 1 : 0) : 0; }
export const relicsOf = (sim, a) => Object.values(a.gear ?? {}).map((id) => item(sim, id)).filter((it) => it?.relic);
/** Relics that could still be found: a boss's own, or those of a dungeon (relics without `from` turn up anywhere deep enough). */
export function unfound(sim, { d = null, boss = null } = {}) {
  const level = d ? sim.reg.get("dungeons", d).levels : [1, 99];
  return sim.reg.all("items").filter((it) => it.relic && !sim.S.relics[it.id] && (boss ? it.boss === boss : !it.boss && (it.from ? [it.from].flat().includes(d) : level[1] >= (it.lvl ?? 1))));
}
/** How much a hero would gain from a relic; 0 or less: it is not for them. */
function gain(sim, a, it) { if (it.classes && !it.classes.includes(a.def)) return 0; return it.tier + 1 - gearTier(sim, a, it.slot) + (it.slot === "weapon" && sim.defOf(a).role === "front" ? 0.2 : 0) + a.lvl * 0.01; }
export function bestFor(sim, it, list) { let best = null, g = 0; for (const a of list) { const n = gain(sim, a, it); if (n > g) { g = n; best = a; } } return best; }
function wear(sim, a, it) { putAway(sim, a, it.slot); a.gear[it.slot] = it.id; refreshHp(sim, a); const R = sim.S.relics[it.id]; R.hero = a.id; R.held = [...(R.held ?? []).filter((n) => n !== a.name), a.name].slice(-6); a.mood = Math.min(100, a.mood + 12); }

/** A party finds a relic. Returns the item, or null when there is none left to find. */
export function findRelic(sim, run, { boss = null } = {}) {
  let list = unfound(sim, { d: run.d, boss }); if (!list.length && boss) list = unfound(sim, { d: run.d }); if (!list.length) return null;
  const it = sim.rng.pick(list), up = run.party.map((id) => sim.actor(id)).filter((a) => a?.hp > 0), who = bestFor(sim, it, up); sim.S.relics[it.id] = { day: sim.day, d: run.d, boss, hero: null, held: [] }; sim.count("relics"); sim.S.renown += 2 + it.tier * 1.5; sim.S.mayor.xp += 20;
  if (who) wear(sim, who, it); const at = who ?? up[0] ?? { x: 2, z: 0 }; sim.fx(run.id, "pickups/loot-beam", { x: at.x, y: 0, z: at.z }); sim.sfx("level", { zone: run.id });
  sim.log(who ? `${who.name} found ${it.name}!` : `A party found ${it.name}.`, it.icon, { big: true, tone: "good", at: { run: run.id } }); sim.emit({ k: "relic", id: it.id, hero: who?.name ?? null, zone: run.id, first: sim.S.stats.relics === 1 }); return it;
}
/** The relic in a slot goes back to the town's store. */
export function putAway(sim, a, slot) { const it = item(sim, a.gear?.[slot]); if (!it?.relic) return null; delete a.gear[slot]; refreshHp(sim, a); if (sim.S.relics[it.id]) sim.S.relics[it.id].hero = null; return it; }
/** Everything a hero who leaves for good was carrying comes home. */
export function handBack(sim, a) { for (const slot of Object.keys(a.gear ?? {})) { const it = putAway(sim, a, slot); if (it) sim.log(`${it.name} is back in the town's keeping.`, it.icon); } }

export const museum = (sim) => sim.S.buildings.find((b) => sim.bdef(b).shows && isOpen(sim, b)) ?? null;
/** Relics nobody carries. */
export const onShow = (sim) => Object.keys(sim.S.relics).filter((id) => !sim.S.relics[id].hero && sim.reg.has("items", id));
export function canLend(sim, id) {
  const it = item(sim, id), R = sim.S.relics[id]; if (!it || !R) return { ok: false, why: "Nobody has found it yet" }; if (R.hero) return { ok: false, why: "Somebody is carrying it" };
  const who = bestFor(sim, it, sim.adventurers().filter((a) => a.zone === "town" && a.hp > 0 && a.task?.k !== "leave" && a.task?.k !== "cup")); return who ? { ok: true, hero: who } : { ok: false, why: "Nobody in town now would be better off with it" };
}
export function lend(sim, id) { const q = canLend(sim, id); if (!q.ok) return q; wear(sim, q.hero, item(sim, id)); q.hero.cheer = 1.6; sim.fx("town", "pickups/collect-burst", q.hero, { scale: 0.8 }); sim.sfx("level", q.hero); sim.log(`${q.hero.name} carries ${item(sim, id).name} now.`, item(sim, id).icon, { tone: "good" }); return { ok: true, hero: q.hero }; }
export function recall(sim, id) {
  const R = sim.S.relics[id], a = R?.hero && sim.actor(R.hero); if (!a) { if (R) R.hero = null; return { ok: false, why: "Nobody is carrying it" }; } if (a.zone !== "town") return { ok: false, why: `${a.name} has it in a dungeon` };
  const it = item(sim, id); putAway(sim, a, it.slot); a.mood = Math.max(0, a.mood - 8); return { ok: true };
}
/** What a day's visitors pay to see what is on show. */
export function takings(sim, b = museum(sim)) { if (!b) return 0; const shown = onShow(sim).reduce((s, id) => s + 8 + item(sim, id).tier * 7, 0), heads = Object.keys(sim.S.bosses).length * 9; return Math.round((shown + heads) * grow(b.level)); }
export function newDay(sim) {
  const b = museum(sim); if (!b) return; const n = takings(sim, b); if (!n) return; b.takings += n; earn(sim, n, "museum"); sim.S.renown += onShow(sim).length * 0.4; sim.log(`The museum took ${n} gold in tickets.`, "trophy", { tone: "good" });
}
