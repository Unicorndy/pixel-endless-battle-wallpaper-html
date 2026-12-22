// What makes one trip down different from the next: side rooms between the fights, and champions among the monsters.

// ------------------------------------------------------------------ side rooms
// A party that has won a fight sometimes finds one of these on the way. w: how often, against the others. from: the first floor it is
// found on. max: how many in one run (1). dungeons: only in these. things: models standing in the room, { m, x, z, s, r }; the first one is
// what the room is about. foes: a fight first ({ n: size of the pack, champion: true }). npc: somebody is there ({ who, at }).
// at: where the party walks to. stay: seconds before something happens. enter: a sound.
// outcomes: one of them is picked by weight w. What it can do: text (what the diary of the run says; {hero}, {npc}, {gold}, {item}), icon, tone,
//   turn (the first thing becomes this model), hide (the first thing goes), gold (times a room's worth), res { resource: n }, xp, renown, heal and hurt
//   (shares of health), status { id, t }, relic (chance of one; found is the text if there is), foe { id, n } (left out: whatever lives here),
//   free (the npc is freed and comes home), sell (heroes buy potions), cheer, fx, hit (an effect on each hero), sfx, shake.
// skill: { classes, p }: when somebody of these classes is in the party, with chance p, one of the outcomes marked skill: true is picked instead.
export const rooms = {
  treasure: {
    name: "Treasure room", icon: "chest", w: 3, enter: "coin", things: [{ m: "chest", x: 3.1, z: 0, s: 1.7, r: -90 }, { m: "coinpile", x: 4.2, z: -1.5, s: 1 }, { m: "coinpile", x: 4.4, z: 1.4, s: 0.8 }], at: [2.1, 0], stay: 1.3,
    outcomes: [
      { w: 6, turn: "chestopen", gold: 5, relic: 0.16, cheer: 1.6, fx: "pickups/chest-open", sfx: "coin", tone: "good", text: "Opened a chest: {gold} gold", found: "Opened a chest: {gold} gold and {item}" },
      { w: 2, turn: "chestopen", gold: 2, res: { ore: 6, essence: 2 }, cheer: 1.2, fx: "pickups/gem-spin", sfx: "coin", tone: "good", text: "A chest of ore, essence and {gold} gold" },
      { w: 1.8, hide: true, foe: { id: "mimic", up: 1 }, fx: "spawn/poof", sfx: "roar", shake: 3, tone: "bad", icon: "skull", text: "{hero} opened a chest. It had teeth" },
    ],
  },
  trap: {
    name: "Trapped passage", icon: "spikes", w: 2.6, things: [{ m: "spikes", x: 0.4, z: 0, s: 1.5 }, { m: "spikes", x: 0.4, z: 2, s: 1.5 }, { m: "spikes", x: 0.4, z: -2, s: 1.5 }], at: [0, 0], stay: 0.7, skill: { classes: ["rogue", "ranger", "engineer", "monk"], p: 0.82 },
    outcomes: [
      { skill: true, xp: 8, cheer: 1, fx: "ui/quest-complete", sfx: "click", tone: "good", text: "{hero} spotted the trap before it spotted them" },
      { skill: true, xp: 5, gold: 1.5, cheer: 1, sfx: "coin", tone: "good", text: "{hero} took the trap apart and sold the springs: {gold} gold" },
      { w: 3, hurt: 0.2, fx: "impacts/heavy-landing", hit: "impacts/blunt-hit", sfx: "clang", shake: 4, tone: "bad", text: "{hero} stepped on the wrong stone. Spikes" },
      { w: 2, hurt: 0.08, status: { id: "poison", t: 9 }, fx: "nature/poison-cloud", sfx: "bite", tone: "bad", text: "Poisoned darts. {hero} says it was not them" },
      { w: 1.6, hurt: 0.14, status: { id: "burn", t: 5 }, fx: "fire/flame-pillar", hit: "impacts/hit-spark", sfx: "fire", shake: 2, tone: "bad", text: "A jet of flame out of a statue's mouth" },
      { w: 1.2, foe: {}, fx: "spawn/spawn-portal", sfx: "horn", tone: "bad", text: "{hero} trod on an alarm, and somebody came" },
    ],
  },
  shrine: {
    name: "Forgotten shrine", icon: "shrine", w: 2, enter: "holy", things: [{ m: "shrine", x: 2.9, z: 0, s: 1.5, r: -90 }, { m: "candles", x: 3.6, z: -1.6, s: 1 }, { m: "candles", x: 3.6, z: 1.6, s: 1 }], at: [1.7, 0], stay: 1.4,
    outcomes: [
      { w: 3, status: { id: "might", t: 100 }, cheer: 1, fx: "holy/sunburst", hit: "holy/blessing", sfx: "holy", tone: "good", text: "The shrine lent them its strength" },
      { w: 3, status: { id: "stoneskin", t: 100 }, cheer: 1, fx: "holy/divine-shield", hit: "holy/blessing", sfx: "holy", tone: "good", text: "The shrine hardened their skin" },
      { w: 2, status: { id: "swift", t: 100 }, cheer: 1, fx: "holy/feather-burst", hit: "holy/blessing", sfx: "holy", tone: "good", text: "The shrine lightened their feet" },
      { w: 3, heal: 0.6, cheer: 1, fx: "holy/heal-aoe", hit: "holy/heal", sfx: "heal", tone: "good", text: "The shrine closed their wounds" },
      { w: 0.8, status: { id: "curse", t: 14 }, fx: "shadow/hex-sigil", sfx: "dark", tone: "bad", text: "{hero} read the inscription aloud. It was a warning" },
    ],
  },
  rescue: {
    name: "A lost traveller", icon: "key", w: 1.7, from: 2, foes: { n: 0.75 }, npc: { who: ["peasant", "peasant", "merchant", "scholar", "farmer"], at: [4.9, 0] }, things: [{ m: "cage", x: 4.9, z: 0, s: 1.4 }], at: [3.4, 0], stay: 1.2,
    outcomes: [{ turn: "cageopen", free: true, renown: 4, xp: 6, cheer: 2, fx: "pickups/key-glint", sfx: "holy", tone: "good", text: "Freed {npc}, who is coming home with them" }],
  },
  pedlar: {
    name: "The pedlar of the deep", icon: "bag", w: 1.5, from: 2, npc: { who: "merchant", at: [3.6, 0] }, things: [{ m: "stall", x: 4.5, z: 0, s: 1.3, r: -90 }, { m: "crate", x: 4.7, z: 1.9, s: 1 }], at: [2.3, 0], stay: 1.8,
    outcomes: [
      { w: 5, sell: true, sfx: "coin", text: "Met a pedlar with no sense of danger. Spent {gold} gold on potions" },
      { w: 1.2, sell: true, relic: 0.5, sfx: "coin", tone: "good", text: "Met a pedlar. Spent {gold} gold on potions", found: "Traded an old map to a pedlar for {item}" },
    ],
  },
  den: {
    name: "A champion's den", icon: "crown", w: 1.4, from: 2, enter: "roar", foes: { n: 0.55, champion: true }, things: [{ m: "chest", x: 5, z: 0, s: 1.7, r: -90 }, { m: "bones", x: 4.6, z: -2, s: 1 }, { m: "bones", x: 5.2, z: 2.1, s: 1 }], at: [4, 0], stay: 1,
    outcomes: [{ turn: "chestopen", gold: 4, relic: 0.22, cheer: 2, fx: "pickups/chest-open", sfx: "coin", tone: "good", text: "Emptied the champion's hoard: {gold} gold", found: "Emptied the champion's hoard: {gold} gold and {item}" }],
  },
};

// ------------------------------------------------------------------ champions
// Any monster can turn up as one of these, so every entry here is a new version of every monster there is. mul: times its numbers. size: times its
// size. color and tint (how much of it): how it looks. fx: a loop it carries. gifts: what it does by itself (see "gifts" in sim/combat.js).
export const champions = {
  burning: { name: "Burning", text: "Sets fire to whoever it hits, and goes off like a firework when it falls.", w: 3, color: "#ff7a2e", tint: 0.45, size: 1.25, mul: { hp: 2.3, atk: 1.15 }, fx: { id: "status/burning", scale: 1.1 }, gifts: [{ on: "hit", p: 0.5, status: { id: "burn", t: 4 } }, { on: "die", use: "blaze" }] },
  giant: { name: "Giant", text: "Nearly twice as big and four times as tough. Slow, at least.", w: 3, color: "#ffd34d", tint: 0.12, size: 1.75, mul: { hp: 4, atk: 1.4, speed: 0.75, haste: 0.8 } },
  vampiric: { name: "Vampiric", text: "Heals itself with every blow. Finish it quickly.", w: 2.5, color: "#e2325a", tint: 0.42, size: 1.25, mul: { hp: 2.5, atk: 1.15 }, fx: { id: "status/bleeding", scale: 0.9 }, gifts: [{ on: "hit", leech: 0.7 }] },
  splitting: { name: "Splitting", text: "Falls in half, and both halves are cross about it.", w: 2.5, color: "#9be05a", tint: 0.3, size: 1.35, mul: { hp: 2.1, atk: 1.05 }, gifts: [{ on: "die", split: { n: 2, size: 0.68, hp: 0.5 } }] },
  frostbound: { name: "Frostbound", text: "Armoured in ice. Hits slow you down; hitting it may freeze you.", w: 2.5, color: "#7fdcff", tint: 0.5, size: 1.25, mul: { hp: 2.2, atk: 1.1, def: 1.5 }, gifts: [{ on: "hit", p: 0.5, status: { id: "slow", t: 2.5 } }, { on: "struck", p: 0.12, cd: 4, status: { id: "frozen", t: 1.1 } }] },
  stormcalled: { name: "Stormcalled", text: "Strike it and lightning strikes back, at everyone.", w: 2, color: "#a98bff", tint: 0.42, size: 1.25, mul: { hp: 2.2, atk: 1.1, haste: 1.1 }, fx: { id: "lightning/electrified", scale: 0.9 }, gifts: [{ on: "struck", p: 0.3, cd: 3, use: "arcback" }] },
};
