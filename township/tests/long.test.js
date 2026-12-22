// Long games played by a simple bot in every town, checked every minute for anything impossible.
import test from "node:test";
import assert from "node:assert/strict";
import { Sim } from "../js/sim/sim.js";
import { canReach } from "../js/sim/town.js";
import { fresh, full, reg, run, sane } from "./helpers.js";

for (const [town, seed, r] of [["fernvale", 11, reg], ["highfrost", 12, reg], ["sunmere", 13, reg], ["saltmere", 14, full], ["fernvale", 15, full]]) test(`25 minutes in ${town}${r === full ? " with the example pack" : ""}: grows, and nothing breaks`, { timeout: 60000 }, () => {
  const sim = fresh({ town, seed }, r), memo = {}; for (let m = 0; m < 25; m++) { run(sim, 60, memo); sane(sim); }
  assert.ok(sim.S.rank >= 1, `still a ${sim.rank.name}`); assert.ok(sim.villagers().length >= 15); assert.ok(sim.adventurers().length >= 5); assert.ok(sim.S.stats.sales > 40); for (const b of sim.S.buildings) assert.ok(canReach(sim, b)); assert.ok(sim.save().length < 400000); Sim.load(r, JSON.parse(sim.save()));
});
