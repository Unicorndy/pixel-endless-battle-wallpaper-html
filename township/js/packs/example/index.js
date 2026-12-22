// An example pack: one of every kind of thing a pack can add. The game does not load it (see PACKS in ../index.js), but the tests do, so
// it always works. Copy the part you need. docs/CONTENT.md explains every field.
import { portraits } from "../base/portraits.js";

const art = (rows) => ({ art: rows.trim().split(/\s+/) }); // 12 rows of 12 letters; the letters are colours, see base/icons.js

export const example = {
  id: "tidewater", name: "Tidewater",

  // ---- things to look at
  icons: {
    fish: art(`
      ............ ............ ....kkkkk... ..kkbbbbbkkk .kbbbbbbbbbk kbwkbbbnbbk.
      kbkkbbbnbbk. .kbbbbbbbnbk ..kkbbbbkkkk ....kkkkk... ............ ............`),
  },
  models: {
    // a model written down as parts: shape, middle of its base, size, colour, material
    seacave_mouth: {
      parts: [
        { p: "box", at: [-0.95, 0, 0], size: [0.7, 1.5, 0.9], c: "#5f7f8a", m: "rock", t: 0.8 },
        { p: "box", at: [0.95, 0, 0], size: [0.7, 1.3, 0.9], c: "#567583", m: "rock", t: 0.8 },
        { p: "box", at: [0, 1.2, 0], size: [2.5, 0.55, 1], c: "#6b8c96", m: "rock" },
        { p: "box", at: [0, 0, -0.2], size: [1.3, 1.25, 0.4], c: "#0f2a3a", m: "plain" },
        { p: "box", at: [0, 0, 0.2], size: [1.3, 0.05, 0.8], c: "#3f9fd1", m: "water" },
      ],
      marks: [{ kind: "light", at: [0, 0.7, 0.3], color: "#6fe0ff", r: 3, k: 0.8 }],
    },
  },
  themes: {
    tide: { floor: "#7fa3a0", floor2: "#6f938f", wall: "#48707a", wallMat: "rock", floorMat: "dirt", light: "#8fe8ff", ambient: "#2f4a66", props: ["barrel", "crate", "crystal"], accent: "#4fd1a5", backdrop: "#0a1822" },
  },

  // ---- a new trick, a monster that uses it, and a boss that calls the monster
  abilities: {
    bubble: { name: "Bubble burst", kind: "area", range: 3, cd: 8, windup: 0.6, power: 1.2, radius: 1.4, status: { id: "slow", t: 3, p: 0.7 }, pri: 3, fx: { area: "nature/acid-splash" }, sfx: "bite" },
    callcrabs: { name: "Snap the claws", kind: "summon", cd: 16, windup: 1, summon: { mob: "crab", n: 3 }, pri: 5, fx: { area: "spawn/poof" }, sfx: "roar" },
  },
  mobs: {
    crab: { name: "Rock crab", rig: "spider", look: { body: "#d9653f", dark: "#8f3a2a", size: 0.8 }, hp: 40, atk: 8, def: 5, speed: 1.4, xp: 10, gold: 9, basic: "splat", abilities: ["bubble"], text: "Sideways is a direction." },
  },
  bosses: {
    oldclaw: { name: "Old Claw", title: "Landlord of the low tide", rig: "spider", look: { body: "#b0412f", dark: "#5a1f1f", size: 1.9 }, hp: 800, atk: 17, def: 9, speed: 1.2, xp: 200, gold: 260, basic: "slam", abilities: ["callcrabs", "bubble"], enrage: 0.3, music: "regent", text: "Has kept every anchor that ever came down." },
  },
  dungeons: {
    seacave: {
      name: "The Drowned Stair", levels: [3, 9], floors: 4, rooms: 2, theme: "tide", entrance: "seacave_mouth", icon: "fish", chart: { rank: 1, gold: 200 },
      mobs: [{ id: "crab", w: 4 }, { id: "slime", w: 2 }], bosses: ["oldclaw"], loot: { ore: 2, pearls: 2 }, pace: 14, text: "Two hundred steps. The last sixty are under water.",
      at: { fernvale: { angle: 356, r: 23 }, sunmere: { angle: 356, r: 23 }, highfrost: { angle: 356, r: 23 } }, // where it lies in towns made by other packs
    },
  },

  // ---- a side room that only the stair has, and a kind of champion that can be any monster, the base game's too
  rooms: { rockpool: { name: "Rock pool", icon: "fish", w: 2, dungeons: ["seacave"], things: [{ m: "barrel", x: 3, z: 0, s: 1.4 }], at: [2, 0], stay: 1.2, outcomes: [{ w: 3, res: { pearls: 4 }, cheer: 1, fx: "water/ripples", sfx: "coin", tone: "good", text: "{hero} went paddling and came back with pearls" }, { w: 1, foe: { id: "crab", n: 2 }, fx: "water/splash", sfx: "bite", tone: "bad", text: "{hero} went paddling. Something had them by the toe" }] } },
  champions: { barnacled: { name: "Barnacled", text: "So crusted over that half of every blow comes back.", w: 1, color: "#8fb8c9", tint: 0.4, size: 1.2, mul: { hp: 2, def: 1.8, speed: 0.85 }, gifts: [{ on: "struck", thorns: 0.4 }] } },

  // ---- people
  classes: {
    corsair: { name: "Corsair", role: "front", icon: "flag", rank: 1, w: 2, look: { cloth: "#2d5fa8", trim: "#ffd34d", hat: "hood", weapon: "sword" }, hp: 82, atk: 11, def: 4, speed: 2.1, crit: 0.08, basic: "strike", abilities: [{ id: "ambush", lvl: 2 }, { id: "whirl", lvl: 6 }], text: "Retired from the sea. The sea disagrees." },
  },
  traits: { salty: { name: "Salty", text: "10% stronger, and tells you about it.", w: 1, bonus: { atk: 1.1 } } },
  villagers: { fishmonger: { name: "Fishmonger", look: { cloth: "#4f7fae", trim: "#fff4de", hat: "cap" }, lines: ["Fresh today. Today is a long word.", "Mind the ice."] } },

  // ---- a shop, what it sells, and what that is made from. "boots" is a new gear slot: naming it is all it takes
  resources: { pearls: { name: "Pearls", icon: "fish", start: 6, color: "#dfe8f2" } },
  items: {
    sea_boots: { name: "Sea boots", slot: "boots", tier: 1, price: 60, def: 2, hp: 14, cost: { pearls: 1 }, icon: "fish", color: "#4aa3e8" },
    tide_boots: { name: "Tide boots", slot: "boots", tier: 3, price: 210, def: 6, hp: 40, atk: 3, cost: { pearls: 3 }, icon: "fish", color: "#4fd1a5" },
    old_claws_ring: { name: "Old Claw's Ring", slot: "charm", tier: 3, price: 900, relic: true, glow: true, boss: "oldclaw", atk: 6, def: 5, gifts: [{ on: "low", below: 0.35, cd: 30, status: { id: "ward", t: 5 } }], does: "Wards its owner when they are badly hurt.", text: "Too big for any finger that was ever on a hand.", icon: "fish", color: "#d9653f" }, // a relic: found, never sold
    chowder: { name: "Hot chowder", slot: "potion", tier: 2, price: 20, heal: 0.5, cost: { food: 2 }, icon: "mug", color: "#ffe88a" },
  },
  buildings: {
    fishmonger: {
      name: "Fishmonger", icon: "fish", category: "trade", size: [3, 2], cost: { gold: 130, timber: 12 }, workers: 1, villager: "fishmonger", craft: 14, beauty: 1,
      services: [{ type: "shop", sells: ["boots", "potion"], time: 3, slots: 2 }], produce: { pearls: 3 }, text: "Boots, soup and pearls. Do not mix up the first two.",
      kit: { walls: "plank", wall: "#9cc4cf", roof: "gable", roofColor: "#2d5fa8", trim: "#fff4de", h: 1.3, sign: "fish", props: ["awning:#4aa3e8", "barrels", "crates"] },
    },
  },

  // ---- the mayor's side
  perks: { harbourmaster: { name: "Harbour master", branch: "Trade", icon: "fish", max: 2, bonus: { shop: 0.05 }, text: "The town keeps 5% more of every sale." } },
  powers: { tidecall: { name: "Call the tide", icon: "fish", lvl: 2, cost: 30, cooldown: 30, radius: 2.4, effects: [{ type: "damage", power: 4, who: "foes" }, { type: "status", id: "slow", t: 4, who: "foes" }], fx: { area: "nature/acid-splash" }, sfx: "ice", text: "A wave, a long way from any beach." } },
  events: { bottle: { title: "A message in a bottle", icon: "fish", text: "It is an invoice.", w: 2, choices: [{ label: "Pay it", need: { gold: 40 }, effects: { gold: -40, pearls: 8 }, then: "Pearls arrive by return of tide." }, { label: "Throw it back", effects: { mood: 2 }, then: "It floats off, looking official." }] } },
  // ---- somebody who speaks up (here with a borrowed face: tools/portraits.py makes new ones), and a moment they speak at
  speakers: { mudge: { name: "Mudge", role: "Harbour cat, allegedly", art: portraits.mascot, face: [105, 68], color: "#6db8f2", voice: "talkPip", praise: ["Fish for everyone!"] } },
  scenes: { oldclaw_wakes: { on: "boss", when: { boss: "oldclaw" }, key: true, lines: [{ who: "mudge", mood: "alarm", text: "That is not a rock, {mayor}. That is {boss}. Rocks don't blink.", act: { label: "Watch", do: "watch" } }] } },
  objectives: [{ id: "o_oldclaw", text: "See Old Claw beaten on the Drowned Stair", who: "mudge", say: "He sits on the last step and pinches. Send somebody with thick boots.", check: { type: "boss", id: "oldclaw", n: 1 }, reward: { gold: 400, renown: 15 } }],

  // ---- a whole new town
  towns: {
    saltmere: {
      name: "Saltmere", text: "A flat green island with one good stair down.", size: 64, seed: 21, radius: 28, flat: 19, hills: 2.4, forest: 0.4, water: true, river: { from: 200, to: 20, bend: 2, width: 1.4 },
      palette: { grass: "#8fc46a", grass2: "#74ab58", dirt: "#94704a", rock: "#7f8c98", sand: "#e8d5a0", leaf: "#5fa050", leaf2: "#8fc962", water: "#3fb0d1", deep: "#1f6f9c", kind: "leafy" },
      sites: { seacave: { angle: 100, r: 22 }, burrow: { angle: 140, r: 22 }, crypt: { angle: 240, r: 23 }, webwood: { angle: 280, r: 23 }, glacier: { angle: 320, r: 23.5 } },
      gate: { angle: 52, r: 22 }, start: [{ def: "hall", at: [-2, -2] }], gold: 1000, difficulty: 1,
    },
  },
};
