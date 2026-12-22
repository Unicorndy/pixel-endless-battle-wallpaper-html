// The mayor's own story: ranks, goals, letters that need an answer, experience, perks and powers.

import { clamp, dist } from "../core/util.js";
import { DAY } from "./sim.js";
import { arrive, averageLevel, openWith } from "./people.js";
import { canAfford, earn, layout, spend, stock } from "./town.js";
import { applyStatus, heal, hurt, stats } from "./combat.js";

// ---------------------------------------------------------------- ranks
/** What the next rank asks for: [{ label, have, need, ok }], or null at the top. */
export function rankNeeds(sim) {
  const next = sim.reg.all("ranks")[sim.S.rank + 1]; if (!next) return null; const n = next.need, S = sim.S, rows = [];
  if (n.pop) rows.push({ label: "Villagers", have: sim.villagers().length, need: n.pop }); if (n.renown) rows.push({ label: "Renown", have: Math.floor(S.renown), need: n.renown }); if (n.bosses) rows.push({ label: "Different bosses beaten", have: Object.keys(S.bosses).length, need: n.bosses }); if (n.gold) rows.push({ label: "Gold for the ceremony", have: S.gold, need: n.gold });
  for (const r of rows) r.ok = r.have >= r.need; return { next, rows, ok: rows.every((r) => r.ok) };
}
export function rankUp(sim) {
  const q = rankNeeds(sim); if (!q) return { ok: false, why: "There is no higher rank" }; if (!q.ok) return { ok: false, why: `Needs more ${q.rows.find((r) => !r.ok).label.toLowerCase()}` };
  const S = sim.S; spend(sim, q.next.need.gold ?? 0, "ceremonies"); S.rank++; S.mayor.xp += 60 * S.rank; S.mayor.influence = 100; S.festival = S.time + 25; const hall = S.buildings.find((b) => sim.bdef(b).fixed); hall.level = Math.min(3, 1 + Math.floor(S.rank / 2)); layout(sim);
  for (const a of sim.adventurers()) { a.mood = Math.min(100, a.mood + 20); a.cheer = 3; } sim.log(`${S.name} is now a ${q.next.name.toLowerCase()}!`, "crown", { big: true, tone: "good" }); sim.emit({ k: "rank", n: S.rank }); sim.sfx("victory"); return { ok: true };
}

// ---------------------------------------------------------------- goals
const CHECKS = {
  built: (sim, c) => sim.S.buildings.filter((b) => b.def === c.id && b.done).length,
  stat: (sim, c) => sim.S.stats[c.id] ?? 0,
  rank: (sim) => sim.S.rank,
  boss: (sim, c) => sim.S.bosses[c.id] ?? 0,
  bossIn: (sim, c) => sim.S.dungeons[c.id]?.clears ?? 0,
  charted: (sim, c) => (sim.S.dungeons[c.id]?.charted ? 1 : 0),
  beauty: (sim) => sim.beauty,
  heroLevel: (sim) => Math.max(0, ...sim.adventurers().map((a) => a.lvl)),
  all: (sim, c) => c.of.filter((o) => goalProgress(sim, o).ok).length,
};
export function goalProgress(sim, c) { const have = CHECKS[c.type]?.(sim, c) ?? 0, need = c.type === "all" ? c.of.length : c.n ?? 1; return { have: Math.min(have, need), need, ok: have >= need }; }
/** Three goals at a time, in the order the content lists them. */
export function updateGoals(sim) { const G = sim.S.goals; for (const o of sim.reg.all("objectives")) { if (G.active.length >= 3) break; if (!G.active.includes(o.id) && !G.done.includes(o.id)) G.active.push(o.id); } }
export function reward(sim, r) { const S = sim.S; for (const [k, n] of Object.entries(r)) if (k === "gold") earn(sim, n, "goals"); else if (k === "renown") S.renown += n; else if (k === "influence") S.mayor.influence = clamp(S.mayor.influence + n, 0, 100); else stock(sim, k, n); }

// ---------------------------------------------------------------- letters
const eligible = (sim, e) => { const w = e.when ?? {}; return sim.S.rank >= (w.rank ?? 0) && sim.S.gold >= (w.gold ?? 0) && sim.day >= (w.day ?? 0) && (!w.built || sim.S.buildings.some((b) => b.def === w.built && b.done)); };
export const canChoose = (sim, c) => canAfford(sim, c.need ?? {});
export function answer(sim, i) {
  const S = sim.S, L = S.letters, e = L.open && sim.reg.find("events", L.open), c = e?.choices[i]; if (!c) { L.open = null; return { ok: false, why: "The letter is gone" }; } if (!canChoose(sim, c)) return { ok: false, why: "The town can't afford that" };
  for (const [k, n] of Object.entries(c.effects)) {
    if (k === "gold") { if (n > 0) earn(sim, n, "letters"); else spend(sim, -n, "letters"); } else if (k === "renown") S.renown = Math.max(0, S.renown + n); else if (k === "mood") { S.mood = clamp(S.mood + n, 0, 100); for (const a of sim.adventurers()) a.mood = clamp(a.mood + n, 0, 100); } else if (k === "influence") S.mayor.influence = clamp(S.mayor.influence + n, 0, 100);
    else if (k === "threat") { for (const D of Object.values(S.dungeons)) if (D.charted) D.threat = clamp(D.threat + n, 0, 95); } else if (k === "hero") arrive(sim, { cls: n.cls ?? null, lvl: Math.round(averageLevel(sim) + (n.levels ?? 2)) }); else stock(sim, k, n);
  }
  L.open = null; L.next = S.time + DAY * sim.rng.range(1.1, 2.1); sim.log(c.then, e.icon ?? "scroll"); return { ok: true, then: c.then };
}

// ---------------------------------------------------------------- the mayor
export const mayorNeed = (lvl) => Math.round(60 * Math.pow(lvl, 1.5));
export function spendPerk(sim, id) { const M = sim.S.mayor, p = sim.reg.get("perks", id); if (M.points < 1) return { ok: false, why: "No points to spend" }; if ((M.perks[id] ?? 0) >= p.max) return { ok: false, why: "Already mastered" }; M.points--; M.perks[id] = (M.perks[id] ?? 0) + 1; layout(sim); return { ok: true }; }
export function powerState(sim, id) { const p = sim.reg.get("powers", id), M = sim.S.mayor, wait = Math.max(0, (M.cd[id] ?? 0) - sim.S.time); return { locked: M.lvl < (p.lvl ?? 1), wait, poor: M.influence < p.cost, ready: M.lvl >= (p.lvl ?? 1) && wait <= 0 && M.influence >= p.cost }; }
export function castPower(sim, id, zone, x, z) {
  const S = sim.S, p = sim.reg.get("powers", id), st = powerState(sim, id); if (!st.ready) return { ok: false, why: st.locked ? `Unlocks at mayor level ${p.lvl}` : st.wait > 0 ? `Ready in ${Math.ceil(st.wait)}s` : "Not enough influence" };
  S.mayor.influence -= p.cost; S.mayor.cd[id] = S.time + p.cooldown; const at = { x, z, y: sim.ground(zone, x, z), zone }, list = S.actors.filter((a) => a.zone === zone && a.hp > 0 && a.side && !a.inside), near = list.filter((a) => p.anywhere || dist(a, at) <= p.radius + 0.4), pow = stats(sim, sim.mayor).atk;
  if (p.fx?.area) for (let i = 0; i < (p.anywhere ? 6 : 1); i++) sim.fx(zone, p.fx.area, p.anywhere ? { x: x + sim.rng.range(-7, 7), y: sim.rng.range(2, 5), z: z + sim.rng.range(-7, 7) } : at, { delay: i * 0.35, seed: i + 1, scale: p.fx.area.scale ?? 1.2 });
  if (p.shake) sim.emit({ k: "shake", zone, n: p.shake }); sim.sfx(p.sfx ?? "zap", at);
  for (const e of p.effects) {
    const who = near.filter((a) => (e.who === "foes" ? a.side === "foe" : e.who === "friends" ? a.side === "town" : true));
    if (e.type === "status") for (const a of who) applyStatus(sim, a, e.id, e.t, sim.mayor); else if (e.type === "heal") for (const a of who) { heal(sim, a, a.maxHp * e.power); if (p.fx?.hit) sim.fx(zone, p.fx.hit, a); } else if (e.type === "damage") for (const a of who) hurt(sim, a, pow * e.power * (42 / (42 + stats(sim, a).def)), sim.mayor, { crit: true });
    else if (e.type === "mood") { for (const a of sim.adventurers()) { a.mood = Math.min(100, a.mood + e.n); a.cheer = 2.5; } S.mood = Math.min(100, S.mood + e.n * 0.6); } else if (e.type === "festival") S.festival = S.time + e.t;
  }
  sim.count("powers"); return { ok: true };
}

export function newDay(sim) { const S = sim.S; S.renown += Math.max(0, sim.beauty * 0.05); }
export function tick(sim, dt) {
  const S = sim.S, M = S.mayor; sim.pulse = (sim.pulse ?? 0) + dt; M.influence = Math.min(100, M.influence + dt * 0.55);
  if (sim.pulse < 0.5) return; sim.pulse = 0;
  while (M.xp >= mayorNeed(M.lvl)) { M.xp -= mayorNeed(M.lvl); M.lvl++; M.points++; const p = sim.reg.all("powers").find((q) => q.lvl === M.lvl); sim.fx("town", "ui/level-up", sim.mayor); sim.log(p ? `You are now a level ${M.lvl} mayor and can call on ${p.name}. A perk point is waiting.` : `You are now a level ${M.lvl} mayor. A perk point is waiting.`, "crown", { big: true, tone: "good" }); sim.sfx("level"); }
  const G = S.goals; for (const id of [...G.active]) { const o = sim.reg.find("objectives", id); if (!o) { G.active = G.active.filter((q) => q !== id); continue; } if (!goalProgress(sim, o.check).ok) continue; G.active = G.active.filter((q) => q !== id); G.done.push(id); reward(sim, o.reward ?? {}); S.mayor.xp += 25; sim.log(`Done: ${o.text}.`, "star", { tone: "good" }); sim.emit({ k: "goal", id }); sim.sfx("done"); updateGoals(sim); }
  const L = S.letters; if (!L.open && S.time > L.next && !S.raid) { const list = sim.reg.all("events").filter((e) => eligible(sim, e) && !L.seen.slice(-5).includes(e.id)); if (list.length) { const e = sim.rng.weighted(list); L.open = e.id; L.seen.push(e.id); sim.emit({ k: "letter", id: e.id }); sim.sfx("letter"); } else L.next = S.time + DAY * 0.5; }
}
export { openWith };
