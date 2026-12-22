// One way to draw any fighter: into a local-space scratch frame, facing right, feet at (0, 0). Rigs go through the
// costume renderer, critters are live pixelfx loops, beasts are drawn here. The stage flips, tints and fades the result;
// status effects and corpses are cut from the same picture.

import { painterFor } from "../../../src/core/index.js";
import { drawRig } from "./costume.js";
import { costume } from "./costumes.js";
import { drawBeast } from "./beasts.js";
import { createScratch, clearScratch, capture, actorOf } from "./sprite.js";

const SCR = createScratch(176, 136, 88, 112);
/** How a rig hangs when the fight has gone out of it (what a corpse is cut from). */
export const LIMP = { crouch: 5, lean: -6, fx: -6, fy: -11, bx: 8, by: -10, ffx: 5, fbx: -5, hy: 2 };

/** Draw fighter f into a scratch (cleared first). f: { cls, pose, body (critter effect), age, sway, spread, anim }. */
export function drawFighter(f, scr = SCR, pose = f.pose) {
  clearScratch(scr);
  const c = f.cls;
  if (c.kind === "rig") drawRig(scr, costume(c.costume), pose, { t: f.age, sway: f.sway ?? 0, spread: f.spread ?? 0 });
  else if (c.kind === "critter") {
    const o = f.body.options;
    o.x = 0; o.y = c.critter.y ?? 0; o.flip = false;
    f.body.draw(scr);
  } else drawBeast(scr, painterFor(scr).place(0, 0), f);
  return scr;
}

/** The fighter as a cut-out sprite right now (or in another pose): for corpses and for effects that wrap a body. */
export function snapshot(f, pose) {
  return capture(drawFighter(f, SCR, pose ?? f.pose)) ?? { w: 2, h: 2, px: new Uint32Array(4).fill(0xff000000), ax: 1, ay: 2 };
}
/** What pixelfx actor effects want (o.actor): this fighter's own silhouette and colours. */
export const actorFor = (f) => actorOf(snapshot(f));
export const fighterScratch = () => SCR;
