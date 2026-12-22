#!/usr/bin/env node
// Plays the game without a screen, the way a sensible but unimaginative mayor would, and prints how the town fared: the balance check.
//   node township/tools/bot.mjs [minutes of play] [town] [seed]
import { loadContent } from "../js/packs/index.js";
import { Sim, DAY } from "../js/sim/sim.js";
import { canUpgrade } from "../js/sim/town.js";

const PLAN = ["cottage", "inn", "weaponsmith", "cottage", "apothecary", "farm", "lumber", "quarry", "cottage", "armorer", "guild", "garden", "cottage", "watchtower", "cottage", "tavern", "temple", "market", "farm", "cottage", "inn", "cottage", "flowers", "lamp", "fountain", "cottage", "watchtower", "enchanter", "museum", "arena", "training", "cottage", "farm", "quarry", "inn", "cottage", "statue", "cottage", "lumber", "cottage", "library", "cottage", "inn", "farm", "cottage", "garden", "cottage", "watchtower", "obelisk", "cottage", "cottage", "inn", "farm", "cottage"];
export function playOneStep(sim, memo) {
  const S = sim.S; if (S.letters.open) { const e = sim.reg.get("events", S.letters.open), i = e.choices.findIndex((c) => !c.need || sim.canAfford(c.need)); sim.answer(Math.max(0, i)); }
  if (sim.rankNeeds()?.ok) sim.rankUp(); for (const p of sim.reg.all("perks")) if (S.mayor.points > 0) sim.spendPerk(p.id);
  for (const b of S.buildings) if (b.ruined) sim.repair(b.id); for (const id of Object.keys(S.dungeons)) if (!S.dungeons[id].charted && S.gold > (sim.reg.get("dungeons", id).chart?.gold ?? 0) * 1.2) sim.chart(id);
  memo.i ??= 0; const id = PLAN[memo.i]; if (id) { const def = sim.reg.get("buildings", id); if ((def.rank ?? 0) > S.rank) { PLAN.push(id); memo.i++; } else if (sim.canAfford(sim.priceOf(id)) && S.gold > (sim.priceOf(id).gold ?? 0) + 40) { const spot = find(sim, id); if (spot && sim.build(id, ...spot).ok) memo.i++; else if (!spot) { memo.full = (memo.full ?? 0) + 1; memo.i++; } } }
  if (S.gold > 500) for (const b of S.buildings) { const u = canUpgrade(sim, b); if (u.ok && S.gold > (u.cost.gold ?? 0) * 1.6) { sim.upgrade(b.id); break; } }
}
export function find(sim, id) { for (let r = 3; r < 19; r++) for (let a = 0; a < 40; a++) { const t = (a / 40) * 6.283, x = Math.round(Math.cos(t) * r) - 1, z = Math.round(Math.sin(t) * r) - 1; for (const rot of [0, 1]) if (sim.canBuild(id, x, z, rot).ok) return [x, z, rot]; } return null; }

if (import.meta.url === `file://${process.argv[1]}`) {
  const minutes = Number(process.argv[2] ?? 60), town = process.argv[3] ?? "fernvale", seed = Number(process.argv[4] ?? 5), reg = loadContent(), sim = Sim.create(reg, { town, seed }), memo = {}; let t0 = performance.now();
  for (let s = 0; s < minutes * 60; s++) { for (let i = 0; i < 10; i++) sim.tick(0.1); sim.drain(); playOneStep(sim, memo);
    if ((s + 1) % (minutes * 60 / 20 | 0) === 0) { const S = sim.S, A = sim.adventurers(); console.log(`${String(Math.round((s + 1) / 60)).padStart(4)}m day ${String(sim.day).padStart(3)} ${sim.rank.name.padEnd(8)} gold ${String(Math.round(S.gold)).padStart(6)} pop ${String(sim.villagers().length).padStart(3)}/${sim.homes} heroes ${String(A.length).padStart(2)} lvl ${(A.reduce((q, a) => q + a.lvl, 0) / Math.max(1, A.length)).toFixed(1).padStart(4)} top ${Math.max(0, ...A.map((a) => a.lvl))} mood ${Math.round(A.reduce((q, a) => q + a.mood, 0) / Math.max(1, A.length))} renown ${Math.round(S.renown)} bosses ${Object.entries(S.bosses).map((e) => e.join(":")).join(",") || "-"} runs ${S.stats.runs ?? 0} fallen ${S.stats.fallen ?? 0} raids ${S.stats.raidsWon ?? 0} sales ${S.stats.sales ?? 0} res ${Object.values(S.res).map(Math.round).join("/")}`); } }
  const S = sim.S, L = S.ledger.days.slice(-3); console.log("last days", JSON.stringify(L)); console.log(`${minutes} min simulated in ${((performance.now() - t0) / 1000).toFixed(1)}s; save ${(sim.save().length / 1024).toFixed(0)} KB; plan ${memo.i}/${PLAN.length} full ${memo.full ?? 0}`); console.log(S.log.slice(0, 12).map((l) => `  ${l.text}`).join("\n"));
}
