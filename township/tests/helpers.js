// Shared by the simulation tests.
import assert from "node:assert/strict";
import { loadContent } from "../js/packs/index.js";
import { example } from "../js/packs/example/index.js";
import { Sim } from "../js/sim/sim.js";
import { playOneStep } from "../tools/bot.mjs";

export const reg = loadContent(), full = loadContent([example]);
export const fresh = (o = {}, r = reg) => Sim.create(r, { town: "fernvale", seed: 7, ...o });
export const run = (sim, seconds, memo) => { for (let s = 0; s < seconds; s++) { for (let i = 0; i < 10; i++) sim.tick(0.1); sim.drain(); if (memo) playOneStep(sim, memo); } };
/** Things that must be true of any town at any time. */
export function sane(sim) {
  const S = sim.S, ids = new Set();
  assert.ok(Number.isFinite(S.gold) && S.gold >= -0.01, `gold is ${S.gold}`); for (const [k, v] of Object.entries(S.res)) assert.ok(Number.isFinite(v) && v >= -0.01, `${k} is ${v}`);
  for (const a of S.actors) { assert.ok(!ids.has(a.id), "two actors share an id"); ids.add(a.id); for (const k of ["x", "y", "z", "hp", "maxHp"]) assert.ok(Number.isFinite(a[k]), `${a.kind} ${a.def} has ${k} = ${a[k]}`); assert.ok(a.hp <= a.maxHp + 1, `${a.def} has ${a.hp} of ${a.maxHp} health`); if (a.kind === "adv") { assert.ok(a.gold >= -0.01); assert.ok(a.mood >= 0 && a.mood <= 100); } }
  for (const r of S.runs) for (const id of r.party) assert.ok(!sim.actor(id) || ["limbo", "town", "arena", ...S.runs.map((q) => q.id)].includes(sim.actor(id).zone));
}
