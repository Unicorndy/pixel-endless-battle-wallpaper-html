// The arena: every few days four adventurers fight for a cup, two at a time, and the town sells tickets. A bout is a real fight
// (combat.js) in a zone of its own, "arena", whose places are those of the building in town. Nobody is hurt for good: whoever is
// nearly down yields. The mayor sets the ticket price and may put up a purse to start one at once.

import { clamp } from "../core/util.js";
import { DAY } from "./sim.js";
import { gainXp } from "./people.js";
import { centre, earn, grow, isOpen, spend } from "./town.js";
import { refreshHp } from "./combat.js";
import { callPet } from "./delve.js";

export const CUP = { first: 0.25, gap: 3, rest: 0.8, bout: 38, purses: [0, 150, 400], price: 6, top: 20 }; // days until the first, between two, and before the mayor may call one; seconds a bout lasts at most
export const RING = 1.45; // how far from the middle fighters may go
export const cupState = (S) => (S.cup ??= { next: null, last: -1e9, n: 0, price: CUP.price, champ: null, on: null });
export const arena = (sim) => sim.S.buildings.find((b) => sim.bdef(b).ring && isOpen(sim, b)) ?? null;
const ready = (sim) => sim.adventurers().filter((a) => a.zone === "town" && a.hp > a.maxHp * 0.4 && !a.fighting && !a.inside && (!a.task || a.task.k === "stroll" || (a.task.k === "visit" && a.task.phase === "go"))).sort((p, q) => q.lvl - p.lvl);
/** How many of the town would come at a ticket price, and what they would pay in all. */
export function crowd(sim, purse = 0, price = cupState(sim.S).price) {
  const b = arena(sim), seats = 24 * grow(b?.level ?? 1), heads = Math.min(seats, (sim.villagers().length + sim.adventurers().length + sim.S.renown * 0.02) * (1 + purse / 500)), keen = clamp(1.25 - price / (13 + sim.S.rank * 2)); return { heads: Math.round(heads * keen), gold: Math.round(heads * keen * price), keen };
}
export function canHold(sim, purse = 0) {
  const S = sim.S, C = cupState(S); if (!arena(sim)) return { ok: false, why: "The arena is not open" }; if (C.on) return { ok: false, why: "A tournament is on now" }; if (S.raid) return { ok: false, why: "Not during a raid" };
  const wait = C.last + CUP.rest * DAY - S.time; if (wait > 0) return { ok: false, why: `The ring needs raking: ${Math.ceil((wait / DAY) * 24)} hours more` }; if (S.gold < purse) return { ok: false, why: "Not enough gold" }; if (ready(sim).length < 2) return { ok: false, why: "Fewer than two adventurers are free and fit" }; return { ok: true };
}
export function hold(sim, purse = 0) {
  const q = canHold(sim, purse); if (!q.ok) return q; const S = sim.S, C = cupState(S), b = arena(sim), door = sim.doorOf(b), list = ready(sim), four = list.length >= 4 ? [...list.slice(0, 2), ...list.slice(2, 6).sort(() => sim.rng.next() - 0.5)].slice(0, 4) : list.slice(0, 2); if (purse) spend(sim, purse, "arena");
  C.on = { b: b.id, phase: "call", t: 0, purse, ids: four.map((a) => a.id), names: four.map((a) => a.name.split(" ")[0]), won: [], bout: 0, gate: 0, pair: null }; C.n++;
  for (const a of four) { a.task = { k: "cup", phase: "go", t: 0 }; a.thought = "Is fighting for the cup today"; a.busy = false; a.path = null; sim.say(a, null, "trophy"); if (!sim.walk(a, door.x, door.z)) { a.task.phase = "wait"; a.inside = b.id; } }
  sim.log(purse ? `A tournament for a purse of ${purse} gold! ${four.map((a) => a.name.split(" ")[0]).join(", ")} will fight.` : `Tournament day. ${four.map((a) => a.name.split(" ")[0]).join(", ")} will fight for the cup.`, "trophy", { big: true, tone: "good", at: centre(sim, b) }); sim.sfx("horn"); sim.emit({ k: "cup", phase: "call", first: C.n === 1 }); return { ok: true };
}
/** Who meets in this bout: with four, two pairs and then the winners; with two, one bout. */
const pairOf = (on) => (on.ids.length < 4 ? on.ids.slice(0, 2) : on.bout === 0 ? on.ids.slice(0, 2) : on.bout === 1 ? on.ids.slice(2, 4) : on.won.slice(0, 2));
export const isFinal = (on) => on.ids.length < 4 || on.bout === 2;
function toRing(sim, on, b) {
  const c = centre(sim, b), two = pairOf(on).map((id) => sim.actor(id)); on.pair = two.map((a) => a?.id ?? null);
  two.forEach((a, i) => { if (!a) return; refreshHp(sim, a); a.hp = a.maxHp; a.zone = "arena"; a.side = i ? "foe" : "town"; a.inside = null; a.busy = true; a.path = null; a.x = a.px = c.x + (i ? 1.15 : -1.15); a.z = a.pz = c.z; a.y = 0.1; a.dir = i ? -Math.PI / 2 : Math.PI / 2; a.status = []; a.cd = {}; a.cast = null; a.target = null; a.yields = false; a.fresh = true; a.risen = null; callPet(sim, a); });
  on.phase = "ready"; on.t = 0; sim.emit({ k: "bout", ids: on.pair, final: isFinal(on) }); sim.sfx("horn", { zone: "town", ...c });
}
/** Back behind the stands. */
function offRing(sim, b, a) { a.zone = "town"; a.side = "town"; a.inside = b.id; a.busy = true; a.cast = null; a.target = null; a.status = []; a.yields = false; const p = sim.doorOf(b); a.x = a.px = p.x; a.z = a.pz = p.z; a.y = sim.map.heightAt(p.x, p.z); }
const clearRing = (sim) => { for (const m of sim.S.actors.filter((q) => q.zone === "arena" && q.kind === "mob")) sim.removeActor(m); sim.shots = sim.shots.filter((s) => s.zone !== "arena"); };
function letGo(sim, on) { clearRing(sim); const b = sim.building(on.b); for (const id of on.ids) { const a = sim.actor(id); if (!a) continue; if (a.zone === "arena" || a.inside === on.b) { if (b) offRing(sim, b, a); else { a.zone = "town"; a.side = "town"; } a.inside = null; } a.side = "town"; a.busy = false; a.task = null; a.pause = sim.rng.range(0.5, 2); a.hp = Math.max(a.hp, a.maxHp * 0.6); } }
export function callOff(sim, why) { const S = sim.S, C = S.cup; if (!C?.on) return; const on = C.on; if (on.purse) { S.gold += on.purse; const t = S.ledger.today; t.arena = (t.arena ?? 0) + on.purse; } letGo(sim, on); C.on = null; C.next = S.time + DAY * 0.8; sim.log(`The tournament is called off: ${why}.`, "trophy", { tone: "bad" }); sim.emit({ k: "cup", phase: "off" }); }

export function tick(sim, dt) {
  const S = sim.S, b = arena(sim); if (!b && !S.cup?.on) return; const C = cupState(S); if (S.raid && C.on) return callOff(sim, "raiders are coming"); if (C.on && b?.id !== C.on.b) return callOff(sim, "the arena is closed");
  if (C.next === null) C.next = S.time + DAY * CUP.first;
  const on = C.on; if (!on) { if (S.time > C.next && !S.raid && sim.hour > 9 && sim.hour < 17 && !hold(sim).ok) C.next = S.time + DAY * 0.12; return; }
  on.t += dt; const pair = (on.pair ?? []).map((id) => sim.actor(id));
  if (on.phase === "call") { const here = on.ids.every((id) => { const a = sim.actor(id); return !a || a.inside === b.id; }); if (on.ids.some((id) => !sim.actor(id))) return callOff(sim, "a fighter has left town"); if (here || on.t > 45) { for (const id of on.ids) { const a = sim.actor(id); a.task = { k: "cup", phase: "wait", t: 0 }; offRing(sim, b, a); } toRing(sim, on, b); } return; }
  if (on.phase === "ready") { if (on.t < 2.2) return; on.phase = "fight"; on.t = 0; for (const a of S.actors) if (a.zone === "arena") a.busy = false; return; }
  if (on.phase === "fight") {
    const done = pair.find((a) => !a || a.yields); if (!done && on.t < CUP.bout) return; for (const a of S.actors) if (a.zone === "arena") { a.busy = true; a.cast = null; a.moving = false; }
    const w = (done ? pair.find((a) => a && !a.yields) : null) ?? [...pair].filter(Boolean).sort((p, q) => q.hp / q.maxHp - p.hp / p.maxHp)[0], l = pair.find((a) => a && a !== w); if (!w) return callOff(sim, "nobody is left to fight");
    w.cheer = 3; on.last = { win: w.id, lose: l?.id ?? null }; on.won.push(w.id); on.phase = "after"; on.t = 0; const gate = Math.round(crowd(sim, on.purse).gold / (on.ids.length < 4 ? 1 : 3)); on.gate += gate; b.takings += gate; earn(sim, gate, "tickets", { zone: "town", ...centre(sim, b), y: 1.8 }); sim.fx("town", "ui/confetti", { ...centre(sim, b), y: 1.2 }); sim.sfx("victory", { zone: "town", ...centre(sim, b) });
    for (const a of [w, l]) if (a) gainXp(sim, a, (6 + a.lvl * 5) * (a === w ? 1.6 : 1)); if (l) { l.mood = clamp(l.mood - 2, 0, 100); sim.emit({ k: "boutEnd", win: w.id, lose: l.id, final: isFinal(on) }); } return;
  }
  if (on.phase === "after" && on.t > 3.2) {
    clearRing(sim); for (const a of pair) if (a) offRing(sim, b, a); if (!isFinal(on)) { on.bout++; on.pair = null; return toRing(sim, on, b); }
    const w = sim.actor(on.last.win); letGo(sim, on); C.on = null; C.last = S.time; C.next = S.time + DAY * (CUP.gap + sim.rng.range(-0.4, 0.6)); const keen = crowd(sim, on.purse).keen; S.mood = clamp(S.mood + (keen - 0.55) * 14, 0, 100);
    w.gold += on.purse + 30 + w.lvl * 4; w.mood = clamp(w.mood + 25, 0, 100); w.tally.cups = (w.tally.cups ?? 0) + 1; w.cheer = 4; gainXp(sim, w, 14 + w.lvl * 9); S.renown += 5 + on.purse / 40; sim.count("cups"); S.mayor.xp += 25; C.champ = { id: w.id, name: w.name, def: w.def, lvl: w.lvl, seed: w.seed, gear: { ...w.gear }, day: sim.day };
    sim.log(`${w.name} the ${sim.defOf(w).name.toLowerCase()} wins the cup. Tickets brought in ${on.gate} gold.`, "trophy", { big: true, tone: "good", at: centre(sim, b) }); sim.emit({ k: "cup", phase: "won", hero: w.name, first: S.stats.cups === 1 });
  }
}
/** Keep fighters in the ring. */
export function hemIn(sim, a, x, z) { const b = arena(sim) ?? sim.building(sim.S.cup?.on?.b), c = b ? centre(sim, b) : { x: 0, z: 0 }, dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), k = d > RING ? RING / d : 1; a.x = c.x + dx * k; a.z = c.z + dz * k; a.y = 0.1; }
