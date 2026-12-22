// Destructible scenery. Each prop has hit points and a material; blasts hurt it, bend it, set it alight and finally
// break it: tall things topple about their base and smash when they land, hard things shatter into tumbling chunks,
// soft things scatter. With regrowth on, a wreck grows back after a while.

import { clamp } from "../../../src/core/index.js";
import { BIOMES } from "./biomes.js";

/**
 * Prop kinds. hp; mat (debris and how it burns); h, half (size in px, for hit tests); fall: topple | shatter | scatter;
 * flex (how far wind bends it); burn (chance a fire blast lights it); regrow (seconds); stump (px left standing);
 * fx: a live pixelfx loop drawn as the prop itself; explodes: blows up when destroyed.
 */
export const PROP_KINDS = {
  tree: { hp: 62, mat: "wood", h: 54, half: 9, fall: "topple", flex: 1, burn: 0.55, regrow: 34, stump: 7, leafy: true },
  pine: { hp: 60, mat: "wood", h: 56, half: 9, fall: "topple", flex: 0.7, burn: 0.5, regrow: 36, stump: 6, leafy: true },
  willow: { hp: 56, mat: "wood", h: 36, half: 12, fall: "topple", flex: 1.3, burn: 0.4, regrow: 34, stump: 7, leafy: true },
  deadtree: { hp: 36, mat: "wood", h: 30, half: 6, fall: "topple", flex: 0.4, burn: 0.8, regrow: 40, stump: 5 },
  palm: { hp: 48, mat: "wood", h: 36, half: 7, fall: "topple", flex: 1.2, burn: 0.4, regrow: 34, stump: 6, leafy: true },
  cactus: { hp: 40, mat: "cactus", h: 26, half: 6, fall: "shatter", flex: 0.15, burn: 0.1, regrow: 30, stump: 6 },
  bush: { hp: 20, mat: "leaf", h: 13, half: 10, fall: "scatter", flex: 0.8, burn: 0.7, regrow: 18, stump: 5, leafy: true },
  rock: { hp: 84, mat: "stone", h: 13, half: 13, fall: "shatter", flex: 0, burn: 0, regrow: 55, stump: 4 },
  fence: { hp: 24, mat: "wood", h: 12, half: 12, fall: "shatter", flex: 0.1, burn: 0.7, regrow: 40, stump: 11 },
  haystack: { hp: 22, mat: "straw", h: 16, half: 13, fall: "scatter", flex: 0.1, burn: 0.95, regrow: 30, stump: 4 },
  bones: { hp: 26, mat: "bone", h: 10, half: 12, fall: "shatter", flex: 0, burn: 0, regrow: 50, stump: 10 },
  urn: { hp: 16, mat: "clay", h: 15, half: 6, fall: "shatter", flex: 0, burn: 0, regrow: 40, stump: 3 },
  icespire: { hp: 44, mat: "ice", h: 26, half: 9, fall: "shatter", flex: 0, burn: 0, regrow: 36, stump: 6 },
  crystal: { hp: 46, mat: "crystal", h: 22, half: 9, fall: "shatter", flex: 0, burn: 0, regrow: 44, stump: 5 },
  lavacrystal: { hp: 46, mat: "ember", h: 20, half: 9, fall: "shatter", flex: 0, burn: 0, regrow: 44, stump: 5 },
  snowman: { hp: 16, mat: "snow", h: 28, half: 8, fall: "scatter", flex: 0, burn: 0, regrow: 30, stump: 6 },
  obelisk: { hp: 90, mat: "obsidian", h: 40, half: 5, fall: "topple", flex: 0, burn: 0, regrow: 60, stump: 7 },
  mushroom: { hp: 30, mat: "fungus", h: 22, half: 9, fall: "scatter", flex: 0.5, burn: 0.3, regrow: 22, stump: 4, leafy: true },
  lantern: { hp: 30, mat: "metal", h: 27, half: 4, fall: "topple", flex: 0.05, burn: 0, regrow: 45, stump: 6 },
  tombstone: { hp: 52, mat: "stone", h: 17, half: 7, fall: "shatter", flex: 0, burn: 0, regrow: 55, stump: 4 },
  pillar: { hp: 92, mat: "stone", h: 46, half: 7, fall: "topple", flex: 0, burn: 0, regrow: 60, stump: 8 },
  crate: { hp: 24, mat: "wood", h: 15, half: 8, fall: "shatter", flex: 0, burn: 0.8, regrow: 40, stump: 3 },
  barrel: { hp: 18, mat: "wood", h: 17, half: 7, fall: "shatter", flex: 0, burn: 1, regrow: 45, stump: 3, explodes: true },
  campfire: { hp: 26, mat: "ember", h: 12, half: 10, fall: "scatter", flex: 0, burn: 0, regrow: 26, stump: 3, fx: "fire/campfire", brands: true },
  brazier: { hp: 38, mat: "metal", h: 30, half: 8, fall: "shatter", flex: 0, burn: 0, regrow: 40, stump: 6, fx: "fire/brazier", brands: true },
};

/** Debris by material: a chunk ramp (dark to bright), a shard colour, dust, and what flies ("chunk" | "shard" | "leaf"). */
export const MATERIALS = {
  wood: { ramp: ["#2e1a0c", "#4a2c14", "#6a421e", "#8e5c2c", "#b47c40"], shard: "#b47c40", dust: "#927a58", bits: "shard" },
  leaf: { ramp: ["#163418", "#225224", "#357530", "#4f9a3a", "#7cc048"], shard: "#4f9a3a", dust: "#6a8a50", bits: "leaf" },
  cactus: { ramp: ["#163418", "#225224", "#357530", "#4f9a52", "#8ad080"], shard: "#4f9a52", dust: "#8ab070", bits: "chunk" },
  stone: { ramp: ["#1c1c24", "#2c2c38", "#42424f", "#7d7d8c", "#a4a4b2"], shard: "#a4a4b2", dust: "#8f8693", bits: "chunk" },
  obsidian: { ramp: ["#0f0a18", "#1c1230", "#2c2440", "#4a3f60", "#7a6c98"], shard: "#7a6c98", dust: "#5a5468", bits: "chunk" },
  bone: { ramp: ["#3a352c", "#5e5648", "#8a806c", "#b8ad96", "#e4dcc8"], shard: "#e4dcc8", dust: "#b8ad96", bits: "shard" },
  clay: { ramp: ["#3a1a10", "#6a3020", "#8a4a2a", "#b8683a", "#e09a60"], shard: "#b8683a", dust: "#b89068", bits: "chunk" },
  ice: { ramp: ["#162c5c", "#1f4f94", "#2f7fcc", "#9bdcff", "#d8f4ff"], shard: "#d8f4ff", dust: "#c8e8ff", bits: "shard" },
  crystal: { ramp: ["#2b1252", "#481c88", "#6b2cc0", "#c684ff", "#ecc8ff"], shard: "#ecc8ff", dust: "#c684ff", bits: "shard" },
  ember: { ramp: ["#380a10", "#6e1210", "#ac2410", "#ff8c2a", "#ffd25a"], shard: "#ff8c2a", dust: "#5a4a48", bits: "chunk" },
  snow: { ramp: ["#8a9cc0", "#b8cae4", "#e4eefa", "#ffffff", "#ffffff"], shard: "#ffffff", dust: "#e4eefa", bits: "leaf" },
  fungus: { ramp: ["#3a2a40", "#6a4a70", "#a878a8", "#e8dcc8", "#fff6e8"], shard: "#e8dcc8", dust: "#c8b8d0", bits: "leaf" },
  straw: { ramp: ["#6a5020", "#9a7a30", "#d8b04a", "#f0d078", "#fff0a8"], shard: "#f0d078", dust: "#d8c080", bits: "leaf" },
  metal: { ramp: ["#1c2230", "#2e3648", "#4a5468", "#6e7a90", "#9aa6ba"], shard: "#9aa6ba", dust: "#5c5664", bits: "chunk" },
  earth: { ramp: ["#140e0a", "#2a1e14", "#47321e", "#69492a", "#8e6638"], shard: "#8e6638", dust: "#927a58", bits: "chunk" },
};

let nextId = 1;

export class Prop {
  constructor(kind, x, y, seed, scene) {
    const K = PROP_KINDS[kind];
    Object.assign(this, {
      id: nextId++, kind, K, x, y, seed, scene,
      hp: K.hp, state: 0, // 0 whole, 1 damaged, 2 wrecked
      grow: 1, // 0..1 while it grows back
      bend: 0, bendV: 0, flash: 0, burning: 0, regrowIn: 0, shudder: 0, fuse: 0,
    });
  }
  get alive() { return this.state < 2; }
}

/**
 * The props of one battlefield, spread along the row behind the fighters. rng: pixelfx Rng; halfWidth: how far to
 * either side of centre to plant (wider than any screen). The duelling ground in the middle gets the most, because
 * that is where the explosions are.
 */
export function plantProps(rng, biomeId, sceneId, halfWidth = 340) {
  const table = BIOMES[biomeId].props, total = table.reduce((s, [, w]) => s + w, 0), out = [];
  const pick = () => {
    let roll = rng.next() * total;
    for (const [k, w] of table) if ((roll -= w) <= 0) return k;
    return table[0][0];
  };
  let x = -halfWidth + rng.range(0, 20), lastKind = null;
  while (x < halfWidth) {
    let kind = pick();
    if (kind === lastKind && rng.chance(0.6)) kind = pick();
    const K = PROP_KINDS[kind];
    // live fires stay off to the sides: one in the middle would drown the duel in light
    if (K.fx && Math.abs(x) < 70) kind = table.find(([k]) => !PROP_KINDS[k].fx)?.[0] ?? kind;
    out.push(new Prop(kind, Math.round(x), Math.round(rng.range(-11, -4)), rng.int(1, 9999), sceneId));
    lastKind = kind;
    x += PROP_KINDS[kind].half + rng.range(16, 44);
  }
  // at most two live fires a field (they are whole pixelfx loops each)
  let fires = 0;
  for (const p of out) if (p.K.fx && ++fires > 2) { p.kind = "rock"; p.K = PROP_KINDS.rock; p.hp = p.K.hp; }
  return out;
}

/** Wind and springs: every prop leans with the wind and rocks back from a blow. */
export function swayProps(props, dt, wind) {
  for (const p of props) {
    const target = (wind / 60) * p.K.flex * 2.4 * (p.state === 2 ? 0.2 : 1);
    p.bendV += ((target - p.bend) * 46 - p.bendV * 5.5) * dt;
    p.bend = clamp(p.bend + p.bendV * dt, -9, 9);
    if (p.flash > 0) p.flash -= dt;
    if (p.shudder > 0) p.shudder -= dt;
  }
}
