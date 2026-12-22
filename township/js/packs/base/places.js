// Places: the dungeons adventurers go down, the rooms' looks, and the towns a new game can start in.

// theme: colours and dressing of the rooms (models/room.js). light: the torches' colour. ambient: the dark's colour.
// props are names in models (see models/props.js) scattered along the walls. fx: a pixelfx loop drifting over the room.
export const themes = {
  burrow: { floor: "#7a6146", floor2: "#6b533c", wall: "#5a4433", wallMat: "rock", floorMat: "dirt", light: "#ffb861", ambient: "#3b3a52", props: ["mushroom", "roots", "crate", "barrel"], accent: "#6fd35c", backdrop: "#17131f" },
  crypt: { floor: "#6f7288", floor2: "#5f6178", wall: "#4d4f66", wallMat: "brick", floorMat: "tile", light: "#7ff0c8", ambient: "#34365a", props: ["coffin", "pillar", "candles", "bones"], accent: "#7ff0c8", backdrop: "#10101e" },
  webwood: { floor: "#4f5f3f", floor2: "#445236", wall: "#4a3a34", wallMat: "bark", floorMat: "dirt", light: "#c9e86a", ambient: "#2f3a4a", props: ["stump", "web", "mushroom", "roots"], accent: "#ffb52e", backdrop: "#0f1519" },
  sunken: { floor: "#5f9a94", floor2: "#528a88", wall: "#3a6b78", wallMat: "stone", floorMat: "tile", light: "#7ff0e8", ambient: "#264a6b", props: ["coral", "amphora", "clam", "brokenpillar", "anchor", "coral"], accent: "#ffb52e", backdrop: "#071a2a", water: true, fx: { id: "water/bubbles", scale: 1 } },
  ice: { floor: "#a9d3e6", floor2: "#93c2da", wall: "#6fa8cc", wallMat: "rock", floorMat: "tile", light: "#bff1ff", ambient: "#46609a", props: ["icespike", "icespike", "crystal", "bones"], accent: "#e8fbff", backdrop: "#101a30" },
  forge: { floor: "#5a4048", floor2: "#4d353d", wall: "#3d2a34", wallMat: "brick", floorMat: "tile", light: "#ff8a3c", ambient: "#4a2a3a", props: ["lavarock", "anvil", "brazier", "chain"], accent: "#ff7a2e", backdrop: "#1a0c12", lava: true },
  rift: { floor: "#4a3f7a", floor2: "#3f356b", wall: "#2c2358", wallMat: "rock", floorMat: "tile", light: "#d78bff", ambient: "#3a2f72", props: ["shard", "shard", "pillar", "crystal"], accent: "#ff6ad5", backdrop: "#0c0720", floating: true },
};

// levels: [first floor, last floor]. rooms: fights per floor. chart: what the mayor needs to open it. pace: threat gathered per day.
// loot: resources per cleared room at most. bosses: takes turns if more than one; each clear makes the place deeper and richer.
export const dungeons = {
  burrow: { name: "Mossy Burrow", levels: [1, 5], floors: 4, rooms: 2, theme: "burrow", entrance: "ent_burrow", icon: "cave", mobs: [{ id: "slime", w: 4 }, { id: "rat", w: 3 }, { id: "cavebat", w: 2, from: 2 }, { id: "sporecap", w: 2, from: 2 }, { id: "goblin", w: 3, from: 2 }, { id: "goblinarcher", w: 2, from: 3 }, { id: "shaman", w: 1.3, from: 3 }], bosses: ["grubnak"], loot: { ore: 2, herbs: 2, timber: 1 }, pace: 16, text: "Tunnels under the hill, dug by something short and industrious." },
  crypt: { name: "Hollow Crypt", levels: [5, 10], floors: 5, rooms: 2, theme: "crypt", entrance: "ent_crypt", icon: "skull", chart: { rank: 1, gold: 250 }, mobs: [{ id: "skeleton", w: 4 }, { id: "bonearcher", w: 2 }, { id: "ghost", w: 2, from: 2 }, { id: "ghoul", w: 3, from: 3 }], bosses: ["morvane"], loot: { ore: 3, essence: 2 }, pace: 18, text: "The monks here never left. They were asked to." },
  webwood: { name: "The Webwood", levels: [10, 16], floors: 5, rooms: 2, theme: "webwood", entrance: "ent_web", icon: "tree", chart: { rank: 2, gold: 700 }, mobs: [{ id: "spiderling", w: 4 }, { id: "boar", w: 3 }, { id: "spider", w: 3, from: 2 }, { id: "treant", w: 2, from: 3 }], bosses: ["skitra"], loot: { timber: 4, herbs: 4, essence: 3 }, pace: 19, text: "The trees lean in. The threads between them are not all silk." },
  sunken: { name: "Sunken Temple", levels: [13, 19], floors: 5, rooms: 2, theme: "sunken", entrance: "ent_sunken", icon: "wave", chart: { rank: 2, gold: 1100 }, mobs: [{ id: "drowned", w: 4 }, { id: "eel", w: 3 }, { id: "siren", w: 2, from: 2 }, { id: "crabknight", w: 2, from: 2 }], bosses: ["kraken"], loot: { ore: 4, essence: 3, herbs: 2 }, pace: 19, text: "It was built above the waves, for something below them. The two have since met." },
  glacier: { name: "Glacier Vault", levels: [16, 23], floors: 6, rooms: 2, theme: "ice", entrance: "ent_ice", icon: "snow", chart: { rank: 3, gold: 1800 }, mobs: [{ id: "frostwolf", w: 4 }, { id: "frostimp", w: 3 }, { id: "yeti", w: 2, from: 2 }, { id: "icegolem", w: 2, from: 3 }], bosses: ["hrimgard"], loot: { ore: 6, essence: 4 }, pace: 20, text: "A door in the ice, and behind it more ice, and behind that, breathing." },
  forge: { name: "Cinder Forge", levels: [23, 31], floors: 6, rooms: 2, theme: "forge", entrance: "ent_forge", icon: "flame", chart: { rank: 3, gold: 4000, bosses: 3 }, mobs: [{ id: "imp", w: 3 }, { id: "cultist", w: 3 }, { id: "hellhound", w: 3, from: 2 }, { id: "lavagolem", w: 2, from: 3 }], bosses: ["vulkarath"], loot: { ore: 9, essence: 5 }, pace: 21, text: "The dwarves banked the fire and left. It kept working." },
  rift: { name: "The Rift", levels: [31, 42], floors: 7, rooms: 2, theme: "rift", entrance: "ent_rift", icon: "essence", chart: { rank: 4, gold: 9000, bosses: 5 }, mobs: [{ id: "voidling", w: 4 }, { id: "watcher", w: 3 }, { id: "duskblade", w: 3, from: 2 }, { id: "sentinel", w: 2, from: 3 }], bosses: ["regent", "vesper", "ouroth", "morbus"], loot: { essence: 9, ore: 8 }, pace: 22, text: "The gate from the endless battle, still open. The sovereigns take turns." },
};

// A town is a floating island. Angles are degrees seen from above: 0 is +x (lower right on the first view), 90 is +z (lower left),
// so 135 to 315 is the far side. flat: radius of level ground. claims grow with rank, inside `flat`.
export const towns = {
  fernvale: {
    name: "Fernvale", text: "Green hills, a slow river and a burrow nobody has got round to filling in. A gentle start.",
    size: 64, seed: 7, radius: 28, flat: 19, hills: 4.2, forest: 0.62, water: true,
    river: { from: 226, to: 18, bend: 3.4, width: 1.6 },
    palette: { grass: "#74b84f", grass2: "#5da348", dirt: "#8a6242", rock: "#8d8798", sand: "#e0c98a", leaf: "#4f9a45", leaf2: "#7fc257", water: "#3f9fd1", deep: "#23609c", kind: "leafy" },
    sites: { burrow: { angle: 128, r: 22 }, sunken: { angle: 90, r: 22.5 }, webwood: { angle: 166, r: 23 }, glacier: { angle: 204, r: 23.5 }, forge: { angle: 250, r: 23.5 }, crypt: { angle: 292, r: 22.5 }, rift: { angle: 332, r: 23.5 } },
    gate: { angle: 52, r: 22 }, start: [{ def: "hall", at: [-2, -2] }], gold: 900, difficulty: 1,
  },
  highfrost: {
    name: "Highfrost", text: "Snow for half the year and views for all of it. Little food, much ore, harder monsters, better loot.",
    size: 64, seed: 23, radius: 28, flat: 19, hills: 6, forest: 0.5, water: true, winter: 0.45, yields: { food: 0.7, ore: 1.4 },
    river: { from: 240, to: 40, bend: 5, width: 1.5 },
    palette: { grass: "#8fb59a", grass2: "#7aa38c", dirt: "#7a6654", rock: "#8a94ab", sand: "#c9c4b0", leaf: "#3f7a5f", leaf2: "#5f9a78", water: "#6fb7d9", deep: "#37699c", kind: "pine" },
    sites: { glacier: { angle: 130, r: 22 }, sunken: { angle: 90, r: 22.5 }, crypt: { angle: 168, r: 23 }, burrow: { angle: 206, r: 23 }, forge: { angle: 262, r: 23.5 }, webwood: { angle: 298, r: 22.5 }, rift: { angle: 334, r: 23.5 } },
    gate: { angle: 52, r: 22 }, start: [{ def: "hall", at: [-2, -2] }], gold: 1100, difficulty: 1.2,
  },
  sunmere: {
    name: "Sunmere", text: "An oasis on the caravan road. Gold comes easily and timber does not.",
    size: 64, seed: 41, radius: 28, flat: 19, hills: 3.6, forest: 0.24, water: true, yields: { timber: 0.6, herbs: 1.3 }, noSnow: true,
    lake: { at: [9, 5], r: 4.6 },
    palette: { grass: "#dcb968", grass2: "#cfa858", dirt: "#b5834a", rock: "#c08a5f", sand: "#f0d99a", leaf: "#6fa84a", leaf2: "#9cc85f", water: "#35b8b0", deep: "#1f7f92", kind: "palm", dry: true },
    sites: { forge: { angle: 132, r: 22.5 }, sunken: { angle: 91, r: 22.5 }, burrow: { angle: 170, r: 22.5 }, crypt: { angle: 210, r: 23 }, webwood: { angle: 252, r: 23 }, glacier: { angle: 292, r: 23.5 }, rift: { angle: 332, r: 23.5 } },
    gate: { angle: 52, r: 22 }, start: [{ def: "hall", at: [-3, -3] }], gold: 1300, difficulty: 1.1,
  },
};

export const names = {
  first: "Aldra Bram Corin Dessa Edric Fenna Garrick Hild Ivo Junia Kestrel Lorn Mirelle Nils Odette Perrin Quill Rowan Sable Tamsin Ulric Vesna Wystan Xanthe Yorick Zinnia Anselm Birgit Caspian Delphine Emrys Freya Gideon Hesper Isolde Jory Kaia Leofric Maude Nerys Osric Petra Rhys Sunniva Tobias Ursel Viggo Wren Ansel Bettan".split(" "),
  last: "Ashdown Briar Copperkettle Dunmore Elderwick Fairweather Greaves Hollowell Ironmonger Juniper Kettleby Larkspur Moss Nightingale Oakhand Pennywhistle Quickstep Ravenscar Saltmarsh Thornbury Underhill Vane Winterbourne Yarrow Stonebridge Tallow Merriweather Fennimore Hazard Loveday".split(" "),
};
