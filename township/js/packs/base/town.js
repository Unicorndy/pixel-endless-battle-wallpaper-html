// The town's side of the game: resources, goods, buildings and shops, villagers, and what the mayor can do.
//
// A building offers `services` to adventurers, `homes` to villagers, and/or `produce` to the storehouse. Services:
//   rest  { price, time, hp, energy, slots }      heal { price, time, hp, slots }        fun   { price, time, mood, slots }
//   shop  { sells: [slots], time }                train { price, time, xp, slots } 
//   guild { party }                               revive { price, time }                 trade { bonus }
// Two buildings have rules of their own: shows (relics nobody carries are on show here, sim/relics.js) and ring (tournaments, sim/arena.js).
// Amounts grow by half again with each building level. A shop stocks every item whose slot it sells, up to tier 2 x its level.
// kit describes the building's look to models/kit.js, so a new shop needs no modelling: walls, roof, colours, a sign and props.

export const resources = {
  food: { name: "Food", icon: "wheat", start: 40, color: "#ffd34d" },
  timber: { name: "Timber", icon: "timber", start: 60, color: "#a5683a" },
  ore: { name: "Ore", icon: "ore", start: 30, color: "#7d8aa3" },
  herbs: { name: "Herbs", icon: "herbs", start: 16, color: "#9be05a" },
  essence: { name: "Essence", icon: "essence", start: 0, color: "#a35fd6" },
};

// slot: weapon, armor, potion or charm. A weapon looks like whatever its owner's class wields, in this item's colour.
export const items = {
  copper_arms: { name: "Copper arms", slot: "weapon", tier: 1, price: 42, atk: 4, cost: { ore: 2, timber: 1 }, icon: "sword", color: "#d98a5a" },
  iron_arms: { name: "Iron arms", slot: "weapon", tier: 2, price: 105, atk: 9, cost: { ore: 4, timber: 1 }, icon: "sword", color: "#aeb9c9" },
  steel_arms: { name: "Steel arms", slot: "weapon", tier: 3, price: 235, atk: 16, cost: { ore: 7, timber: 2 }, icon: "sword", color: "#e6eef7" },
  mithril_arms: { name: "Mithril arms", slot: "weapon", tier: 4, price: 520, atk: 26, cost: { ore: 10, essence: 2 }, icon: "sword", color: "#8fdcff" },
  sunforged_arms: { name: "Sunforged arms", slot: "weapon", tier: 5, price: 1100, atk: 40, cost: { ore: 14, essence: 5 }, icon: "sword", color: "#ffd34d", glow: true },
  riftsteel_arms: { name: "Riftsteel arms", slot: "weapon", tier: 6, price: 2300, atk: 58, cost: { ore: 20, essence: 10 }, icon: "sword", color: "#d78bff", glow: true },

  padded_armor: { name: "Padded armour", slot: "armor", tier: 1, price: 38, def: 3, hp: 12, cost: { timber: 1, ore: 1 }, icon: "shield", color: "#b08a5f" },
  chain_armor: { name: "Chain armour", slot: "armor", tier: 2, price: 98, def: 7, hp: 28, cost: { ore: 4 }, icon: "shield", color: "#aeb9c9" },
  plate_armor: { name: "Plate armour", slot: "armor", tier: 3, price: 220, def: 12, hp: 50, cost: { ore: 7, timber: 1 }, icon: "shield", color: "#dfe8f2" },
  mithril_armor: { name: "Mithril armour", slot: "armor", tier: 4, price: 490, def: 19, hp: 85, cost: { ore: 11, essence: 2 }, icon: "shield", color: "#8fdcff" },
  sunforged_armor: { name: "Sunforged armour", slot: "armor", tier: 5, price: 1020, def: 28, hp: 130, cost: { ore: 15, essence: 5 }, icon: "shield", color: "#ffd34d" },
  riftsteel_armor: { name: "Riftsteel armour", slot: "armor", tier: 6, price: 2150, def: 40, hp: 200, cost: { ore: 20, essence: 10 }, icon: "shield", color: "#d78bff" },

  minor_potion: { name: "Red potion", slot: "potion", tier: 1, price: 13, heal: 0.4, cost: { herbs: 1 }, icon: "potion", color: "#e2474b" },
  greater_potion: { name: "Amber potion", slot: "potion", tier: 3, price: 34, heal: 0.65, cost: { herbs: 2, essence: 1 }, icon: "potion", color: "#ffb52e" },
  grand_elixir: { name: "Grand elixir", slot: "potion", tier: 5, price: 88, heal: 1, cost: { herbs: 3, essence: 3 }, icon: "potion", color: "#d78bff" },

  luck_charm: { name: "Clover charm", slot: "charm", tier: 2, price: 130, crit: 0.06, atk: 3, cost: { essence: 2, herbs: 2 }, icon: "ring", color: "#9be05a" },
  ember_charm: { name: "Ember ring", slot: "charm", tier: 3, price: 290, atk: 10, cost: { essence: 4, ore: 2 }, icon: "ring", color: "#ff8a3c" },
  tide_charm: { name: "Tide ring", slot: "charm", tier: 4, price: 560, hp: 80, def: 8, cost: { essence: 7, ore: 3 }, icon: "ring", color: "#4aa3e8" },
  star_charm: { name: "Star signet", slot: "charm", tier: 6, price: 1900, atk: 28, hp: 120, crit: 0.08, cost: { essence: 16, ore: 6 }, icon: "ring", color: "#ffe88a" },
};

export const categories = {
  homes: { name: "Homes and food", icon: "house" },
  trade: { name: "Shops", icon: "bag" },
  adventure: { name: "Adventure", icon: "sword" },
  works: { name: "Works", icon: "hammer" },
  beauty: { name: "Beauty", icon: "tree" },
};

export const buildings = {
  hall: {
    name: "Town hall", icon: "hall", category: "works", size: [4, 4], cost: {}, unique: true, fixed: true, homes: 3, beds: 3, villager: "clerk", workers: 1, hp: 900,
    text: "The mayor's seat. Adventurers can sleep in the yard until there is an inn.",
    services: [{ type: "rest", price: 0, time: 16, hp: 0.6, energy: 60, slots: 6, poor: true }],
    kit: { walls: "timber", wall: "#efe0c0", roof: "gable", roofColor: "#c4473f", trim: "#6b3f28", h: 1.7, base: "hall", props: ["clock", "banners:#4a78c4", "steps", "lanterns"] },
  },
  // ---- homes and food
  cottage: { name: "Cottage", icon: "house", category: "homes", size: [2, 2], cost: { gold: 70, timber: 8 }, homes: 3, text: "Homes for villagers. They staff the shops and pay house tax.", kit: { walls: "timber", wall: "#f1e2c4", roof: "gable", roofColor: ["#c46a3f", "#4f7fae", "#7a9a4a", "#b0524a", "#8a6bb0"], trim: "#6b3f28", h: 1.05, props: ["chimney", "flowers", "woodpile"] } },
  farm: { name: "Farm", icon: "wheat", category: "homes", size: [4, 3], open: true, cost: { gold: 90, timber: 10 }, workers: 2, villager: "farmer", produce: { food: 20 }, text: "Feeds the town. Best in summer, bare in winter.", kit: { base: "farm", walls: "plank", wall: "#b5523f", roofColor: "#7a4a34", trim: "#f1e2c4" } },
  well: { name: "Well", icon: "rain", category: "homes", size: [1, 1], cost: { gold: 40, ore: 4 }, beauty: 3, text: "Clean water. Homes nearby are happier.", kit: { base: "well" } },

  // ---- shops
  inn: { name: "Inn", icon: "bed", category: "trade", size: [3, 3], cost: { gold: 140, timber: 14 }, workers: 1, villager: "innkeeper", beds: 4, services: [{ type: "rest", price: 9, time: 9, hp: 1, energy: 100, mood: 6, slots: 4 }], text: "Beds. A rested adventurer goes back out; more beds bring more of them.", kit: { walls: "timber", wall: "#f3e3c0", roof: "gable", roofColor: "#3f7f8f", trim: "#6b3f28", h: 1.9, sign: "bed", props: ["chimney", "dormer", "lanterns", "barrels", "bench"] } },
  weaponsmith: { name: "Weaponsmith", icon: "sword", category: "trade", size: [3, 3], cost: { gold: 150, timber: 10, ore: 6 }, workers: 1, villager: "smith", services: [{ type: "shop", sells: ["weapon"], time: 4, slots: 2 }], craft: 9, text: "Turns ore into weapons. Better arms, deeper runs, bigger sales.", kit: { walls: "stone", wall: "#a9a4a0", roof: "gable", roofColor: "#5b4a5f", trim: "#5a3a2a", h: 1.35, sign: "sword", props: ["forge", "anvil", "crates", "lanterns"] } },
  armorer: { name: "Armourer", icon: "shield", category: "trade", size: [3, 3], cost: { gold: 160, timber: 10, ore: 8 }, workers: 1, villager: "smith", services: [{ type: "shop", sells: ["armor"], time: 4, slots: 2 }], craft: 9, text: "Turns ore into armour. Adventurers who live come back to spend.", kit: { walls: "stone", wall: "#b5ab9c", roof: "hip", roofColor: "#8f4a3f", trim: "#5a3a2a", h: 1.4, sign: "shield", props: ["chimney", "dummy", "crates", "awning:#4a78c4"] } },
  apothecary: { name: "Apothecary", icon: "potion", category: "trade", size: [2, 3], cost: { gold: 120, timber: 10 }, workers: 1, villager: "herbalist", services: [{ type: "shop", sells: ["potion"], time: 3, slots: 2 }], craft: 5, text: "Brews herbs into potions. Small sales, all day long.", kit: { walls: "timber", wall: "#dcecc8", roof: "gable", roofColor: "#5f9a5a", trim: "#4a3a2a", h: 1.35, sign: "potion", props: ["chimney:green", "pots", "awning:#9be05a", "lanterns"] } },
  tavern: { name: "Tavern", icon: "mug", category: "trade", size: [3, 3], cost: { gold: 170, timber: 16 }, rank: 1, workers: 2, villager: "innkeeper", services: [{ type: "fun", price: 8, time: 7, mood: 32, energy: 20, slots: 6 }], beauty: 2, text: "Lifts spirits. Unhappy adventurers leave; merry ones bring friends.", kit: { walls: "timber", wall: "#f0d9a8", roof: "gable", roofColor: "#a5533a", trim: "#5a3322", h: 1.55, sign: "mug", props: ["chimney", "barrels", "tables", "lanterns", "awning:#e2474b"] } },
  market: { name: "Market", icon: "coins", category: "trade", size: [4, 3], open: true, cost: { gold: 240, timber: 18 }, rank: 1, workers: 2, villager: "merchant", max: 2, services: [{ type: "trade", bonus: 0.35 }], beauty: 2, text: "Buys trophies from returning parties: they bring home 35% more gold to spend and tax.", kit: { base: "market" } },
  enchanter: { name: "Enchanter", icon: "ring", category: "trade", size: [2, 2], cost: { gold: 420, timber: 10, ore: 16, essence: 6 }, rank: 2, workers: 1, villager: "scholar", services: [{ type: "shop", sells: ["charm"], time: 5, slots: 2 }], craft: 14, renown: 6, text: "Sets essence into rings and charms. Dear, and worth it.", kit: { walls: "stone", wall: "#8d86a8", roof: "cone", roofColor: "#5b3a9e", trim: "#ffd34d", h: 2.9, sign: "ring", base: "tower", props: ["crystal:#a35fd6", "lanterns"] } },

  // ---- adventure
  guild: { name: "Adventurers' guild", icon: "scroll", category: "adventure", size: [4, 3], cost: { gold: 220, timber: 20, ore: 6 }, unique: true, workers: 1, villager: "clerk", beds: 3, services: [{ type: "guild", party: 1 }], renown: 5, text: "Adventurers form bigger parties and you can post bounties. Lodges three more.", kit: { walls: "timber", wall: "#e8d2a4", roof: "gable", roofColor: "#4a5f9a", trim: "#5a3322", h: 1.9, sign: "scroll", props: ["banners:#e2474b", "board", "steps", "lanterns", "dormer"] } },
  temple: { name: "Temple", icon: "cross", category: "adventure", size: [3, 4], cost: { gold: 320, timber: 12, ore: 20 }, rank: 1, workers: 1, villager: "priest", services: [{ type: "heal", price: 14, time: 5, hp: 1, slots: 4 }, { type: "revive", price: 40, time: 25 }], renown: 5, beauty: 3, text: "Heals the wounded and calls back those who fell. Without it, the fallen stay fallen.", kit: { walls: "marble", wall: "#f2ecdf", roof: "gable", roofColor: "#d9a441", trim: "#c9b38a", h: 2.1, sign: "cross", base: "temple", props: ["steps", "lanterns"] } },
  training: { name: "Training ground", icon: "adventurer", category: "adventure", size: [4, 3], open: true, cost: { gold: 260, timber: 20, ore: 10 }, rank: 2, workers: 1, villager: "guard", services: [{ type: "train", price: 24, time: 12, xp: 16, energy: -15, slots: 4 }], text: "Adventurers pay to practise. Good for those between dungeon levels.", kit: { base: "training" } },
  museum: { name: "Museum", icon: "museum", category: "adventure", size: [4, 3], cost: { gold: 420, timber: 12, ore: 26 }, rank: 2, unique: true, shows: true, workers: 1, villager: "scholar", services: [{ type: "fun", price: 5, time: 6, mood: 18, slots: 5 }], renown: 8, beauty: 4, text: "Shows the relics nobody is carrying and what is left of the bosses. Visitors pay every day.", kit: { walls: "marble", wall: "#ece6da", roof: "gable", roofColor: "#4f8f86", trim: "#c9b38a", h: 1.95, sign: "museum", base: "temple", props: ["steps", "banners:#8f2340", "lanterns"] } },
  arena: { name: "Arena", icon: "arena", category: "adventure", size: [5, 5], cost: { gold: 520, timber: 26, ore: 24 }, rank: 2, unique: true, ring: true, workers: 2, villager: "merchant", renown: 8, beauty: 3, text: "Adventurers fight each other for a cup every few days, and the town sells the tickets.", kit: { base: "arena", walls: "stone", wall: "#dcc8a0", trim: "#a5533a", roofColor: "#c4473f" }, light: { color: "#ffcf8a", r: 5, y: 1.6 } },
  watchtower: { name: "Watchtower", icon: "tower", category: "adventure", size: [2, 2], cost: { gold: 180, timber: 14, ore: 12 }, workers: 1, villager: "guard", guards: 1, tower: "towerbolt", atk: 13, hp: 520, text: "Shoots raiders and posts a guard. Dungeons left alone send raiders.", kit: { base: "watch", walls: "stone", wall: "#a8a39c", roof: "hip", roofColor: "#b0524a", trim: "#5a3a2a", h: 3.1 } },

  // ---- works
  lumber: { name: "Lumber camp", icon: "timber", category: "works", size: [3, 3], open: true, cost: { gold: 60 }, workers: 2, villager: "woodcutter", produce: { timber: 30 }, text: "Timber for building, bows and staves.", kit: { base: "lumber" } },
  quarry: { name: "Quarry", icon: "ore", category: "works", size: [3, 3], open: true, cost: { gold: 110, timber: 12 }, workers: 2, villager: "miner", produce: { ore: 11 }, text: "Ore and stone. Smiths go through it quickly.", kit: { base: "quarry" } },
  garden: { name: "Herb garden", icon: "herbs", category: "works", size: [3, 2], open: true, cost: { gold: 80, timber: 6 }, workers: 1, villager: "herbalist", produce: { herbs: 10 }, beauty: 2, text: "Herbs for the apothecary.", kit: { base: "herbs" } },
  library: { name: "Library", icon: "book", category: "works", size: [3, 3], cost: { gold: 600, timber: 24, ore: 24, essence: 8 }, rank: 3, unique: true, workers: 2, villager: "scholar", produce: { essence: 5 }, influence: 0.5, renown: 12, beauty: 3, text: "Distils essence and restores your influence half again as fast.", kit: { walls: "brick", wall: "#b5705a", roof: "dome", roofColor: "#3f8f86", trim: "#f2ecdf", h: 2, sign: "book", props: ["steps", "lanterns", "columns"] } },

  // ---- beauty
  lamp: { name: "Lamp post", icon: "sun", category: "beauty", size: [1, 1], cost: { gold: 12, ore: 1 }, beauty: 1, text: "Lights the street at night.", kit: { base: "lamp" }, light: { color: "#ffb861", r: 3.4, y: 1.25 } },
  flowers: { name: "Flower bed", icon: "herbs", category: "beauty", size: [1, 1], cost: { gold: 10 }, beauty: 2, text: "Cheerful.", kit: { base: "flowers" } },
  oak: { name: "Shade tree", icon: "tree", category: "beauty", size: [1, 1], cost: { gold: 14 }, beauty: 2, text: "A place to stand in July.", kit: { base: "oak" } },
  bench: { name: "Bench", icon: "timber", category: "beauty", size: [1, 1], cost: { gold: 12, timber: 1 }, beauty: 1, text: "Villagers will sit on it.", kit: { base: "bench" } },
  fountain: { name: "Fountain", icon: "rain", category: "beauty", size: [2, 2], cost: { gold: 160, ore: 14 }, rank: 1, beauty: 8, renown: 3, text: "The heart of a square.", kit: { base: "fountain" }, fx: [{ id: "water/fountain", y: 0.55, scale: 1.1 }] },
  statue: { name: "Hero's statue", icon: "star", category: "beauty", size: [2, 2], cost: { gold: 380, ore: 24 }, rank: 2, beauty: 8, renown: 14, text: "Remembers a party that came back.", kit: { base: "statue" } },
  obelisk: { name: "Starstone", icon: "essence", category: "beauty", size: [1, 1], cost: { gold: 520, essence: 12 }, rank: 3, beauty: 6, renown: 10, influence: 0.15, text: "Hums at night. Restores a little influence.", kit: { base: "obelisk" }, light: { color: "#b78bff", r: 3.6, y: 1.1 } },
};

// look: as adventurers' looks (models of bodies are in render/rigs.js). lines: what they say; {town} and {shop} are filled in.
export const villagers = {
  peasant: { name: "Villager", look: { cloth: ["#a5683a", "#5f8f5a", "#4f7fae", "#b0524a", "#8a6bb0", "#c99a3f"], trim: "#efe0c0", hat: ["none", "none", "cap", "bun", "straw"] }, lines: ["Lovely day for it.", "They say the burrow is getting louder.", "My cousin wants to move to {town}.", "Have you tried the soup?", "Mind the chickens."] },
  child: { name: "Child", w: 0.35, look: { cloth: ["#ffd34d", "#7fd6e0", "#f58fb5"], trim: "#6b3f28", hat: ["none", "cap"], size: 0.68 }, lines: ["I'm going to be a knight!", "Bet I can outrun a slime.", "Are you the mayor? You're short."] },
  farmer: { name: "Farmer", look: { cloth: "#5f7fae", trim: "#c9a45f", hat: "straw", weapon: "hoe" }, lines: ["Rain would help. Not that much rain.", "You can't eat a sword.", "Good soil here. Something large died in it."] },
  woodcutter: { name: "Woodcutter", look: { cloth: "#b0412f", trim: "#5a3a2a", hat: "cap", beard: "#8a4b2f", weapon: "axe" }, lines: ["I leave the big ones. They leave me.", "Timber! Sorry. Habit."] },
  miner: { name: "Miner", look: { cloth: "#6b6f7f", trim: "#ffd34d", hat: "helm", beard: "#4a3a34", weapon: "pick" }, lines: ["If it glitters, it's usually teeth.", "Good seam this week."] },
  smith: { name: "Smith", look: { cloth: "#5a4a44", trim: "#a5683a", apron: "#7a4a30", hat: "none", beard: "#3a2a26", weapon: "hammer" }, lines: ["Edge like a rumour.", "Bring me ore and I'll bring you heroes.", "Don't touch that. Or that."] },
  innkeeper: { name: "Innkeeper", look: { cloth: "#7a5a8f", trim: "#fff8e7", apron: "#fff8e7", hat: "bun" }, lines: ["Boots off at the door.", "Room four is haunted. It's cheaper."] },
  herbalist: { name: "Herbalist", look: { cloth: "#5f9a5a", trim: "#d8e8b0", hat: "hood", apron: "#d8e8b0" }, lines: ["It tastes bad so that you'll be careful.", "Never the blue ones."] },
  merchant: { name: "Merchant", look: { cloth: "#c98a2f", trim: "#8f2340", hat: "feather", cape: "#8f2340" }, lines: ["For you? Same price.", "Genuine goblin crown. One of several."] },
  priest: { name: "Priest", look: { cloth: "#f2ecdf", trim: "#d9a441", hat: "mitre", robe: true }, lines: ["They all come back lighter.", "Rest. The dungeon will wait. It's very good at it."] },
  clerk: { name: "Clerk", look: { cloth: "#4a5f9a", trim: "#ffd34d", hat: "cap", offhand: "book" }, lines: ["Form nine. In triplicate.", "The ledger balances. I checked twice.", "Your in-tray is on fire, mayor. Figuratively."] },
  scholar: { name: "Scholar", look: { cloth: "#5b3a9e", trim: "#c9d3e0", hat: "wizard", robe: true, beard: "#dfe3ea", offhand: "book" }, lines: ["Fascinating. Stand back.", "The rift is older than the hill."] },
  guard: { name: "Guard", look: { cloth: "#4a78c4", trim: "#c9d3e0", armor: "#aeb9c9", hat: "helm", weapon: "spear" }, fighter: true, hp: 110, atk: 10, def: 7, speed: 1.8, basic: "strike", lines: ["All quiet. Suspiciously quiet.", "Move along. Or don't, it's a free town."] },
};

export const ranks = [
  { id: "camp", name: "Camp", claim: 8.5, visitors: 6, text: "A hall, a fire and some optimism." },
  { id: "hamlet", name: "Hamlet", claim: 10.5, visitors: 9, need: { pop: 9, renown: 25, gold: 250 }, text: "Rogues, berserkers, bards and druids take notice. Taverns and temples can be built." },
  { id: "village", name: "Village", claim: 12.5, visitors: 13, need: { pop: 18, renown: 90, gold: 700, bosses: 1 }, text: "Monks, paladins, engineers and gunslingers arrive. Room for an enchanter, a museum and an arena." },
  { id: "town", name: "Town", claim: 14.5, visitors: 18, need: { pop: 34, renown: 230, gold: 1800, bosses: 2 }, text: "Necromancers, politely. A library, and grander buildings." },
  { id: "city", name: "City", claim: 16.5, visitors: 24, need: { pop: 56, renown: 500, gold: 4500, bosses: 3 }, text: "Valkyries descend. The Rift can be charted." },
  { id: "capital", name: "Capital", claim: 18.5, visitors: 32, need: { pop: 84, renown: 1000, gold: 12000, bosses: 5 }, text: "Every road leads here, and pays to." },
];

// bonus: added to the matching key of sim.bonus() for each point spent.
export const perks = {
  haggler: { name: "Haggler", branch: "Trade", icon: "coins", max: 5, bonus: { shop: 0.06 }, text: "The town keeps 6% more of every sale." },
  taxman: { name: "Fair ledger", branch: "Trade", icon: "scroll", max: 3, bonus: { taxMood: -0.2 }, text: "Taxes upset people 20% less." },
  quartermaster: { name: "Quartermaster", branch: "Trade", icon: "hammer", max: 3, bonus: { craft: 0.2 }, text: "Shops make goods 20% faster." },
  architect: { name: "Architect", branch: "Building", icon: "house", max: 4, bonus: { build: 0.07 }, text: "Everything costs 7% less to build." },
  foreman: { name: "Foreman", branch: "Building", icon: "gear", max: 3, bonus: { produce: 0.15 }, text: "Farms, camps and quarries produce 15% more." },
  gardener: { name: "Green thumb", branch: "Building", icon: "tree", max: 3, bonus: { beauty: 0.25 }, text: "Beautiful things count for 25% more." },
  drillmaster: { name: "Drill master", branch: "Valour", icon: "sword", max: 5, bonus: { atk: 0.05 }, text: "Adventurers and guards hit 5% harder." },
  quartered: { name: "Field medic", branch: "Valour", icon: "heart", max: 5, bonus: { hp: 0.06 }, text: "Adventurers and guards have 6% more health." },
  loremaster: { name: "Lore master", branch: "Valour", icon: "book", max: 3, bonus: { xp: 0.12 }, text: "Adventurers learn 12% faster." },
};

// The mayor's powers cost influence, which refills with time. They work in town and in a dungeon you are watching.
export const powers = {
  rally: { name: "Rally", icon: "flag", lvl: 1, cost: 25, cooldown: 30, radius: 3.5, effects: [{ type: "status", id: "heroic", t: 14, who: "friends" }], fx: { area: "arcane/mana-burst" }, sfx: "horn", text: "Fighters in the circle hit harder and stand firmer for a while." },
  mercy: { name: "Healing rain", icon: "heart", lvl: 2, cost: 30, cooldown: 25, radius: 3.2, effects: [{ type: "heal", power: 0.45, who: "friends" }], fx: { area: "holy/heal-aoe", hit: "holy/heal" }, sfx: "heal", text: "Mends 45% of the health of everyone friendly in the circle." },
  judgement: { name: "Judgement", icon: "bolt", lvl: 3, cost: 35, cooldown: 20, radius: 1.8, effects: [{ type: "damage", power: 5, who: "foes" }, { type: "status", id: "stun", t: 1.5, who: "foes" }], fx: { area: "lightning/lightning-strike" }, shake: 3, sfx: "thunder", text: "Lightning, on request." },
  festival: { name: "Festival", icon: "music", lvl: 4, cost: 60, cooldown: 120, anywhere: true, effects: [{ type: "mood", n: 25 }, { type: "festival", t: 30 }], fx: { area: "explosions/firework-burst" }, sfx: "holy", text: "Fireworks. Everyone in town is happier, and visitors hear of it." },
  meteor: { name: "Meteor", icon: "flame", lvl: 7, cost: 80, cooldown: 60, radius: 2.8, effects: [{ type: "damage", power: 14, who: "foes" }, { type: "status", id: "burn", t: 5, who: "foes" }], fx: { area: { id: "fire/meteor", scale: 1.3 } }, shake: 7, sfx: "boom", text: "A last resort with a wide footprint." },
};

// check: { type, id?, n }: types are in sim/progress.js. who and say: the person who explains it, and how.
export const objectives = [
  { id: "o_home", text: "Build 2 cottages so people can move in", who: "steward", say: "Two cottages will do for a start. Each one brings a family or two, and families bring hands. Hands run shops.", check: { type: "built", id: "cottage", n: 2 }, reward: { gold: 80 } },
  { id: "o_inn", text: "Build an inn", who: "steward", say: "Next, an inn. Adventurers won't stay anywhere without a bed, and the beds pay for themselves by breakfast.", check: { type: "built", id: "inn", n: 1 }, reward: { gold: 120 } },
  { id: "o_smith", text: "Build a weaponsmith", who: "merchant", say: "A weaponsmith, {mayor}! Sharper swords, deeper dungeons, fatter purses. Everybody wins, apart from the monsters.", check: { type: "built", id: "weaponsmith", n: 1 }, reward: { ore: 20 } },
  { id: "o_potion", text: "Build an apothecary", who: "merchant", say: "Somebody has to sell them potions. An apothecary keeps your best customers alive, which is good manners and better business.", check: { type: "built", id: "apothecary", n: 1 }, reward: { herbs: 15, gold: 60 } },
  { id: "o_farm", text: "Build a farm before the larder empties", who: "steward", say: "We eat more every day. Put up a farm before the larder is empty. Fields need room, so look for flat ground.", check: { type: "built", id: "farm", n: 1 }, reward: { food: 30 } },
  { id: "o_lumber", text: "Build a lumber camp and a quarry", who: "steward", say: "Timber and stone are bought dear and dug cheap. A lumber camp and a quarry will feed everything we build from here.", check: { type: "all", of: [{ type: "built", id: "lumber", n: 1 }, { type: "built", id: "quarry", n: 1 }] }, reward: { gold: 100 } },
  { id: "o_guild", text: "Found an adventurers' guild", who: "guildmaster", say: "Build me a guild and I'll do the rest. Bigger parties, hired blades, and bounties on any dungeon you like the look of.", check: { type: "built", id: "guild", n: 1 }, reward: { gold: 150, renown: 10 } },
  { id: "o_sales", text: "Make 25 sales in your shops", who: "merchant", say: "Twenty-five sales! Keep the shelves full and the adventurers rich, and it will happen while you sleep.", check: { type: "stat", id: "sales", n: 25 }, reward: { gold: 200 } },
  { id: "o_champion", text: "See a champion beaten", who: "guildmaster", say: "Now and then a monster is born wrong. Bigger, on fire, or full of lightning. We call those champions. They pay four times over.", check: { type: "stat", id: "champions", n: 1 }, reward: { gold: 180, renown: 6 } },
  { id: "o_hamlet", text: "Become a hamlet (town hall)", who: "steward", say: "We could be a hamlet. That needs villagers, renown and a little gold for the ceremony. The town book has the list.", check: { type: "rank", n: 1 }, reward: { influence: 50, renown: 5 } },
  { id: "o_tower", text: "Build a watchtower to hold off raiders", who: "captain", say: "Raiders are coming, sooner or later. A watchtower shoots at them all by itself, and it posts one of my guards at the door.", check: { type: "built", id: "watchtower", n: 1 }, reward: { gold: 150 } },
  { id: "o_raid1", text: "Beat back your first raid", who: "captain", say: "Our first raid won't be long. Beat back every raider before they tire. Stay close, use your powers, and mend what they break.", check: { type: "stat", id: "raidsWon", n: 1 }, reward: { gold: 250, renown: 10 } },
  { id: "o_grubnak", text: "See Grubnak beaten in the Mossy Burrow", who: "guildmaster", say: "At the bottom of the Mossy Burrow sits Grubnak, who calls himself a king. A party of three at level five can disagree with him.", check: { type: "boss", id: "grubnak", n: 1 }, reward: { gold: 300, renown: 15 } },
  { id: "o_relic", text: "Bring home a relic", who: "guildmaster", say: "There are things down there with names. Swords, bells, one very lucky button. Bosses carry them, and so do chests. I want one.", check: { type: "stat", id: "relics", n: 1 }, reward: { gold: 250, renown: 12 } },
  { id: "o_temple", text: "Build a temple to call back the fallen", who: "priestess", say: "A temple, please, {mayor}. When someone falls down there, I can call them back. Without one, I can only light a lantern.", check: { type: "built", id: "temple", n: 1 }, reward: { herbs: 20, gold: 200 } },
  { id: "o_crypt", text: "Chart the Hollow Crypt", who: "guildmaster", say: "My people are getting too good for the Burrow. Chart the Hollow Crypt: deeper, darker, and much better paid.", check: { type: "charted", id: "crypt", n: 1 }, reward: { gold: 200 } },
  { id: "o_village", text: "Become a village", who: "steward", say: "Next we become a village! For that we need more homes, more renown, and one boss beaten.", check: { type: "rank", n: 2 }, reward: { essence: 10, gold: 400 } },
  { id: "o_museum", text: "Build a museum for your relics", who: "priestess", say: "A relic nobody carries ought to be seen. Build a museum, {mayor}. People will pay to look at the thing that nearly ate us.", check: { type: "built", id: "museum", n: 1 }, reward: { gold: 300, renown: 10 } },
  { id: "o_arena", text: "Build an arena and hold a tournament", who: "captain", say: "They argue every night about who is best. Build them an arena and sell tickets to the answer.", check: { type: "all", of: [{ type: "built", id: "arena", n: 1 }, { type: "stat", id: "cups", n: 1 }] }, reward: { gold: 500, renown: 15 } },
  { id: "o_sunken", text: "Chart the Sunken Temple", who: "guildmaster", say: "The tide went out further than it should, and there are steps going down. A whole temple. Chart it before the tide changes its mind.", check: { type: "charted", id: "sunken", n: 1 }, reward: { gold: 400 } },
  { id: "o_tax", text: "Collect 5,000 gold in all", who: "merchant", say: "Five thousand gold, all told. Say it slowly. Shops, beds, tolls and taxes all count towards it.", check: { type: "stat", id: "income", n: 5000 }, reward: { renown: 25 } },
  { id: "o_raid", text: "Beat back 3 raids", who: "captain", say: "Three raids beaten, and they'll fear the name of {town}. They come every few days. In a hurry? Call them out from Dungeons.", check: { type: "stat", id: "raidsWon", n: 3 }, reward: { gold: 600 } },
  { id: "o_beauty", text: "Raise the town's beauty to 40", who: "priestess", say: "Let's make it lovely here. Gardens, lamps, a fountain. People are kinder in a beautiful place, and they stay longer.", check: { type: "beauty", n: 40 }, reward: { renown: 25 } },
  { id: "o_town", text: "Become a town", who: "steward", say: "A proper town, {mayor}! More villagers, more renown, two different bosses. I've ordered a bigger ledger.", check: { type: "rank", n: 3 }, reward: { essence: 20, gold: 1000 } },
  { id: "o_kraken", text: "See the Kraken beaten in the Sunken Temple", who: "guildmaster", say: "The temple was built to feed something. It has not been fed for four hundred years. Level eighteen, a full party, and nobody wears anything nice.", check: { type: "boss", id: "kraken", n: 1 }, reward: { gold: 1500, renown: 40 } },
  { id: "o_cups", text: "Hold 5 tournaments", who: "captain", say: "Five cups, and this town will be known for it. Put up a purse when the treasury can bear it. The crowd doubles.", check: { type: "stat", id: "cups", n: 5 }, reward: { gold: 900, renown: 25 } },
  { id: "o_level", text: "Host a level 15 adventurer", who: "guildmaster", say: "I want a level fifteen adventurer on our books. A training yard, good gear, and dungeons that bite back will get us there.", check: { type: "heroLevel", n: 15 }, reward: { renown: 30 } },
  { id: "o_city", text: "Become a city", who: "steward", say: "A city. I never thought I'd say it out loud. Keep building homes, and send parties after a third boss.", check: { type: "rank", n: 4 }, reward: { gold: 3000 } },
  { id: "o_dragon", text: "Put out the Cinder Forge", who: "guildmaster", say: "There's a dragon under the Cinder Forge. Vulkarath. Someone ought to put him out, and it ought to be us.", check: { type: "boss", id: "vulkarath", n: 1 }, reward: { gold: 4000, renown: 80 } },
  { id: "o_relics", text: "Find 10 relics", who: "priestess", say: "Ten relics under one roof. Each of them belonged to somebody once. We will put up little cards with their names.", check: { type: "stat", id: "relics", n: 10 }, reward: { gold: 5000, renown: 60 } },
  { id: "o_rift", text: "Chart the Rift", who: "guildmaster", say: "The Rift isn't a dungeon. It's a hole in the world, and something is looking through it. Chart it, when you dare.", check: { type: "charted", id: "rift", n: 1 }, reward: { essence: 60 } },
  { id: "o_sovereign", text: "Seal a sovereign beyond the Rift", who: "priestess", say: "Beyond the Rift the sovereigns wait. Seal just one of them, {mayor}, and people will still speak of it in a hundred years.", check: { type: "bossIn", id: "rift", n: 1 }, reward: { renown: 150, gold: 8000 } },
  { id: "o_capital", text: "Become the capital", who: "steward", say: "There is only one step left. The capital. Every road will lead here, and I will need a much bigger desk.", check: { type: "rank", n: 5 }, reward: { renown: 200 } },
];

// Letters on the mayor's desk. effects: { gold, <resource>, renown, mood, influence, threat, hero (a visitor of that class), beds... }.
// who: the person who brings it. when: { rank, gold, day, built }. A choice with need is greyed out until the treasury can meet it.
export const events = {
  peddler: { title: "A peddler at the gate", who: "merchant", icon: "bag", text: "She has a cart of timber going cheap and will not say why.", w: 3, choices: [{ label: "Buy the lot", need: { gold: 60 }, effects: { gold: -60, timber: 40 }, then: "It is good timber. Some of it is still warm." }, { label: "Wave her on", effects: {}, then: "She shrugs. The cart hums as it leaves." }] },
  refugees: { title: "Families on the road", who: "priestess", icon: "people", text: "Their village fell to something with too many legs. They ask for food and a night under a roof.", w: 2, when: { day: 3 }, choices: [{ label: "Feed them", need: { food: 25 }, effects: { food: -25, renown: 12, mood: 6 }, then: "Word of it travels further than they do." }, { label: "Send them on with directions", effects: { renown: -3 }, then: "They thank you anyway, which is worse." }] },
  stranger: { title: "A famous face", who: "guildmaster", icon: "star", text: "A veteran adventurer would settle here, if somebody covered a small matter of debt.", w: 2, when: { day: 4, rank: 1 }, choices: [{ label: "Pay the debt", need: { gold: 180 }, effects: { gold: -180, hero: { levels: 4 } }, then: "The debt was not small, but neither is the sword." }, { label: "Not our debt", effects: {}, then: "A shrug, a hat, a horizon." }] },
  bakers: { title: "The great pie dispute", who: "steward", icon: "smile", text: "Two families claim the same recipe. The square is full of flour and shouting.", w: 2, choices: [{ label: "Hold a tasting", need: { gold: 30 }, effects: { gold: -30, mood: 14 }, then: "It is a draw. Everyone is asleep by noon." }, { label: "Tax both pies", effects: { gold: 45, mood: -8 }, then: "United at last, against you." }] },
  seam: { title: "A crack in the quarry", who: "steward", icon: "ore", text: "The miners have broken through to something that glitters. It may also bite.", w: 2, when: { built: "quarry" }, choices: [{ label: "Dig", effects: { ore: 35, essence: 4, threat: 15 }, then: "Riches. Also, noises." }, { label: "Brick it up", effects: { mood: 4 }, then: "The miners pretend to be disappointed." }] },
  audit: { title: "The crown's auditor", who: "steward", icon: "scroll", text: "He has a very small notebook and a very large horse, and wants to see the books.", w: 2, when: { rank: 1, gold: 400 }, choices: [{ label: "Pay the crown's share", need: { gold: 150 }, effects: { gold: -150, renown: 14 }, then: "He writes one word. It appears to be 'fine'." }, { label: "Offer lunch instead", effects: { food: -15, renown: -2 }, then: "A long lunch. The notebook is left behind, and it is empty." }] },
  bard: { title: "A song about you", who: "guildmaster", icon: "music", text: "A bard has written eleven verses. Not all are flattering. All are catchy.", w: 2, choices: [{ label: "Sponsor a tour", need: { gold: 80 }, effects: { gold: -80, renown: 18 }, then: "Verse seven has been revised." }, { label: "Ask for quiet", effects: { mood: -4, influence: 20 }, then: "Verse twelve is about this." }] },
  mushrooms: { title: "A ring of mushrooms", who: "mascot", icon: "herbs", text: "It came up overnight behind the hall. The herbalist is vibrating with excitement.", w: 2, choices: [{ label: "Harvest it", effects: { herbs: 24 }, then: "Three baskets, and one very relaxed goat." }, { label: "Leave an offering", need: { food: 10 }, effects: { food: -10, influence: 40 }, then: "In the morning the bowl is clean and you feel persuasive." }] },
  tremor: { title: "Tremors at night", who: "captain", icon: "cave", text: "Something below is restless. The guard wants money for a patrol.", w: 2, when: { day: 5 }, choices: [{ label: "Fund the patrol", need: { gold: 100 }, effects: { gold: -100, threat: -30 }, then: "Quieter now." }, { label: "It is probably nothing", effects: { threat: 20 }, then: "It is not nothing." }] },
  map: { title: "Half a treasure map", who: "guildmaster", icon: "chest", text: "The other half, says the seller, is in a dungeon. He cannot say which, but he can say how much.", w: 2, when: { day: 3 }, choices: [{ label: "Buy it", need: { gold: 70 }, effects: { gold: -70, ore: 14, essence: 4 }, then: "It leads to a hole. Somebody else's hole, but they left in a hurry." }, { label: "Frame it", effects: { mood: 4, influence: 10 }, then: "It looks very well in the hall." }] },
  prizefighter: { title: "She wants the best you have", who: "captain", icon: "arena", text: "A fighter with two broken noses, one of them hers, asks for a place on the bill.", w: 2, when: { built: "arena", gold: 200 }, choices: [{ label: "Sign her up", need: { gold: 150 }, effects: { gold: -150, renown: 10, hero: { levels: 4 } }, then: "She has moved in, and moved the furniture." }, { label: "We are fully booked", effects: { mood: -2 }, then: "She leaves by a door. There was no door." }] },
  collector: { title: "A collector writes", who: "merchant", icon: "museum", text: "He would like to borrow the largest tooth in the museum, for a dinner. He does not say what kind of dinner.", w: 2, when: { built: "museum" }, choices: [{ label: "Lend it", effects: { gold: 260, renown: -5 }, then: "It comes back clean, and slightly shorter." }, { label: "Certainly not", effects: { renown: 8 }, then: "The scholars cheer. Quietly, but they do." }] },
  relic: { title: "A relic for sale", who: "merchant", icon: "gem", text: "A hooded man offers a stone that whispers. The scholars say it is real. The stone agrees.", w: 1, when: { rank: 2 }, choices: [{ label: "Buy it", need: { gold: 350 }, effects: { gold: -350, essence: 22, threat: 10 }, then: "It stops whispering once it is paid for." }, { label: "Report him", effects: { renown: 6 }, then: "The hood was empty when the guard arrived." }] },
};
