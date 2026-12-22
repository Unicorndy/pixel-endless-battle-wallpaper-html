// The packs the game loads, in order. To add content, write a pack beside base/ and add it to this list (docs/CONTENT.md shows how).
import { Registry } from "../core/registry.js";
import { base } from "./base/index.js";
import { learnIcons } from "./base/icons.js";
// import { example } from "./example/index.js"; // one of everything: add it to PACKS to see it in the game

export const PACKS = [base];

export function loadContent(extra = []) {
  const reg = new Registry(); for (const p of [...PACKS, ...extra]) reg.add(p);
  // a dungeon may say where it lies in towns from other packs: at: { fernvale: { angle: 92, r: 22 } }
  for (const d of reg.all("dungeons")) for (const [town, at] of Object.entries(d.at ?? {})) { const t = reg.get("towns", town); t.sites = { ...t.sites, [d.id]: at }; }
  learnIcons(reg.all("icons")); return reg;
}
