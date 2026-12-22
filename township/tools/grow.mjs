#!/usr/bin/env node
// Lets the bot play for a while and writes the resulting save, for looking at a grown town.
//   node township/tools/grow.mjs <minutes> <town> <seed> <out.json>
import { writeFileSync } from "node:fs";
import { loadContent } from "../js/packs/index.js";
import { Sim } from "../js/sim/sim.js";
import { playOneStep } from "./bot.mjs";
const [minutes = 30, town = "fernvale", seed = 5, out = "town.json"] = process.argv.slice(2), sim = Sim.create(loadContent(), { town, seed: Number(seed) }), memo = {};
for (let s = 0; s < minutes * 60; s++) { for (let i = 0; i < 10; i++) sim.tick(0.1); sim.drain(); playOneStep(sim, memo); if (process.argv[6] === "roads" && s % 60 === 0) for (const b of sim.S.buildings.slice(0, 40)) { const d = sim.doorOf(b), p = sim.map.path(d.x, d.z, 2, 3); for (const q of p ?? []) if (sim.S.gold > 300) sim.pave(q.x, q.z); } }
writeFileSync(out, sim.save()); console.log(out, sim.rank.name, "day", sim.day, "buildings", sim.S.buildings.length, "runs", sim.S.runs.length, sim.S.runs.map((r) => `${r.id}:${r.d}${r.boss ? "!" : ""}`).join(" "), "raid", sim.S.raid?.phase ?? "-");
