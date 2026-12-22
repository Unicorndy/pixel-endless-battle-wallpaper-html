// Battlefields: biomes, seasons and the weather each allows. Plain data shared by the simulation (which props stand
// where, what the sky may do) and the renderer (palettes, far silhouettes, ground textures).

export const SEASONS = ["spring", "summer", "autumn", "winter"];

/** Weather kinds: cloud cover, base wind (px/s), what falls and how hard, fog, lightning. */
export const WEATHER = {
  clear: { name: "Clear", cloud: 0.12, wind: 8, precip: null, rate: 0, fog: 0 },
  cloudy: { name: "Overcast", cloud: 0.7, wind: 16, precip: null, rate: 0, fog: 0.05 },
  rain: { name: "Rain", cloud: 0.88, wind: 26, precip: "rain", rate: 1, fog: 0.12 },
  storm: { name: "Thunderstorm", cloud: 1, wind: 64, precip: "rain", rate: 1.9, fog: 0.16, lightning: true },
  hurricane: { name: 'Hurricane', cloud: 1, wind: 148, precip: 'rain', rate: 2.6, fog: 0.23, lightning: true },
  snow: { name: "Snow", cloud: 0.8, wind: 12, precip: "snow", rate: 1, fog: 0.1 },
  blizzard: { name: "Blizzard", cloud: 1, wind: 86, precip: "snow", rate: 2.3, fog: 0.42 },
  fog: { name: "Fog", cloud: 0.55, wind: 4, precip: null, rate: 0, fog: 0.85 },
  windy: { name: "Gale", cloud: 0.35, wind: 78, precip: "leaf", rate: 0.7, fog: 0 },
  sandstorm: { name: "Sandstorm", cloud: 0.5, wind: 120, precip: "sand", rate: 2, fog: 0.5 },
  ashfall: { name: "Ashfall", cloud: 0.85, wind: 10, precip: "ash", rate: 1, fog: 0.2 },
};
export const WEATHER_IDS = Object.keys(WEATHER);

// how likely each kind is, by climate and season
const TEMPERATE = {
  spring: { clear: 3, cloudy: 2, rain: 3, storm: 1, fog: 1, windy: 2 },
  summer: { clear: 4, cloudy: 2, rain: 1.5, storm: 2, windy: 1, fog: 0.5 },
  autumn: { clear: 2, cloudy: 3, rain: 3, storm: 1, fog: 2, windy: 3 },
  winter: { clear: 2, cloudy: 2, snow: 4, blizzard: 1.5, fog: 1, windy: 1 },
};
const all = (w) => ({ spring: w, summer: w, autumn: w, winter: w });
const CLIMATES = {
  temperate: TEMPERATE,
  arid: { ...all({ clear: 5, windy: 2, sandstorm: 2, cloudy: 1 }), winter: { clear: 4, cloudy: 2, windy: 2, sandstorm: 1, rain: 1 } },
  polar: { ...all({ snow: 4, blizzard: 2, clear: 2, cloudy: 1.5, fog: 1 }), summer: { clear: 3, cloudy: 2, snow: 2, fog: 1, windy: 1 } },
  volcanic: all({ ashfall: 4, clear: 1.5, cloudy: 2, storm: 1, windy: 1 }),
  marsh: { ...all({ fog: 3, rain: 3, cloudy: 2, storm: 1.2, clear: 1 }), winter: { fog: 3, snow: 2, cloudy: 2, clear: 1, rain: 1 } },
  gloom: { ...all({ fog: 3, cloudy: 3, rain: 2, storm: 1.5, clear: 1, windy: 1 }), winter: { fog: 2, snow: 3, cloudy: 2, blizzard: 1, clear: 1 } },
  infernal: all({ ashfall: 3, storm: 2.5, cloudy: 2, clear: 1, windy: 1 }),
  coastal: { ...TEMPERATE, summer: { clear: 4, windy: 2, cloudy: 2, rain: 1.5, storm: 1.5, hurricane: 1.5 }, autumn: { ...TEMPERATE.autumn, hurricane: 2 } },
};

/**
 * Biomes. props: [kind, weight] for the row behind the fighters (see props.js); far: the silhouettes on the horizon;
 * ground: its texture; sky: a tint over the day's sky; glow: a light the land itself gives off at night.
 */
export const BIOMES = {
  meadow: { name: "Greenwood", climate: "temperate", seasonal: true, ground: "grass", far: ["hills", "forest"], sky: [1, 1, 1], props: [["tree", 4], ["pine", 1.5], ["bush", 3], ["rock", 2], ["fence", 1.2], ["haystack", 0.8], ["campfire", 0.5]] },
  desert: { name: "Sunscorch Dunes", climate: "arid", seasonal: false, ground: "sand", far: ["dunes", "mesas"], sky: [1.06, 0.98, 0.86], props: [["cactus", 4], ["rock", 2.5], ["deadtree", 1.5], ["bones", 1.5], ["urn", 1.5], ["palm", 1]] },
  tundra: { name: "Frostfell", climate: "polar", seasonal: false, snowy: true, ground: "snow", far: ["peaks", "pines"], sky: [0.9, 0.98, 1.1], props: [["pine", 4], ["icespire", 3], ["rock", 2], ["snowman", 0.8], ["deadtree", 1]] },
  volcano: { name: "Cinder Crater", climate: "volcanic", seasonal: false, ground: "basalt", far: ["volcano", "crags"], sky: [1.12, 0.78, 0.7], glow: "#ff5a1a", props: [["rock", 3], ["lavacrystal", 3], ["deadtree", 2], ["obelisk", 1.5], ["bones", 1]] },
  swamp: { name: "Mirefen", climate: "marsh", seasonal: true, ground: "mud", far: ["mangroves", "hills"], sky: [0.86, 1.0, 0.9], props: [["willow", 3], ["mushroom", 3], ["bush", 2], ["rock", 1.5], ["deadtree", 2], ["lantern", 1]] },
  graveyard: { name: "Hollow Graves", climate: "gloom", seasonal: true, ground: "dirt", far: ["hills", "crypts"], sky: [0.86, 0.86, 1.02], props: [["tombstone", 5], ["deadtree", 2.5], ["lantern", 1.5], ["fence", 2], ["bones", 1], ["bush", 1]] },
  ruins: { name: "Fallen Keep", climate: "temperate", seasonal: true, ground: "flagstone", far: ["hills", "castle"], sky: [1, 1, 1], props: [["pillar", 4], ["crate", 2.5], ["barrel", 2.5], ["rock", 1.5], ["tree", 1.5], ["brazier", 1.5], ["bush", 1]] },
  grove: { name: "Glimmer Grove", climate: "marsh", seasonal: false, ground: "mycelium", far: ["shrooms", "hills"], sky: [0.8, 0.9, 1.12], glow: "#4fe0c8", props: [["mushroom", 5], ["crystal", 3], ["rock", 1.5], ["bush", 1.5], ["willow", 1]] },
  coast: { name: "Saltwind Shore", climate: "coastal", seasonal: true, ground: "beach", far: ["sea", "cliffs"], sky: [1, 1.02, 1.06], props: [["palm", 4], ["rock", 2.5], ["crate", 1.5], ["barrel", 1.5], ["bush", 1.5], ["campfire", 0.6]] },
  citadel: { name: "Demon Citadel", climate: "infernal", seasonal: false, ground: "obsidian", far: ["spires", "crags"], sky: [1.0, 0.62, 0.74], glow: "#c7304a", props: [["obelisk", 4], ["brazier", 2.5], ["bones", 2], ["lavacrystal", 2], ["pillar", 1.5], ["deadtree", 1]] },
};
export const BIOME_IDS = Object.keys(BIOMES);

/** The weather weights for a biome in a season: { kind: weight }. */
export function weatherTable(biomeId, season) {
  const b = BIOMES[biomeId] ?? BIOMES.meadow;
  const weights = CLIMATES[b.climate][season] ?? CLIMATES.temperate[season];
  return b.climate === 'temperate' && season !== 'winter' ? { ...weights, hurricane: 0.5 } : weights;
}
