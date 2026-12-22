// The two sides. Every entry is a class: how tough it is, how it fights, what it looks like and which moves it knows.
//   kind "rig"      a pixelfx skeleton in a costume (render/costumes.js), posed by the acts of its moves
//   kind "critter"  a pixelfx critter loop used as a body (src/fx/critters), moved about by the battle
//   kind "beast"    a creature drawn by this wallpaper (render/beasts.js)
// tier: hero | minion | monster | general | king. Heroes come in shuffled order; the horde sends waves that build
// from minions through monsters and generals to the Demon King, then starts again.

import { MOVES } from "./moves.js";

const rig = (o) => ({ kind: "rig", cy: -22, top: -48, half: 9, block: 0, dodge: 0, spd: 1, ...o });
const critter = (o) => ({ kind: "critter", block: 0, dodge: 0, spd: 1, half: 12, ...o });

export const CLASSES = {
  // ---- adventurers
  knight: rig({ name: "Knight", side: "hero", tier: "hero", costume: "knight", hp: 118, atk: 19, block: 0.28, guard: "sword", moves: [["slash", 3], ["double", 2], ["thrust", 2], ["combo", 1.2]] }),
  berserker: rig({ name: "Berserker", side: "hero", tier: "hero", costume: "berserker", hp: 128, atk: 21, guard: "greatsword", swap: { sword: "greatsword" }, carry: { weapon: "greatsword", sa: -1.9 }, moves: [["cleave", 3], ["spin", 2], ["pound", 1.4], ["rage", 0.9]] }),
  rogue: rig({ name: "Rogue", side: "hero", tier: "hero", costume: "rogue", hp: 92, atk: 18, spd: 0.7, dodge: 0.24, guard: "dagger", swap: { sword: "dagger" }, moves: [["flurry", 3], ["dash", 2], ["smokebomb", 1]] }),
  lancer: rig({ name: "Lancer", side: "hero", tier: "hero", costume: "lancer", hp: 108, atk: 20, guard: "spear", swap: { sword: "spear" }, moves: [["sweep", 3], ["thrust", 2], ["dash", 1.2]] }),
  paladin: rig({ name: "Paladin", side: "hero", tier: "hero", costume: "paladin", hp: 122, atk: 19, block: 0.2, guard: "hammer", carry: { weapon: "hammer", sa: -1.7 }, moves: [["smash", 3], ["smite", 2], ["pillar", 1], ["heal", 1.2]] }),
  ranger: rig({ name: "Ranger", side: "hero", tier: "hero", costume: "ranger", hp: 96, atk: 20, dodge: 0.1, guard: "bow", moves: [["arrow", 4], ["thorns", 1.4], ["vine", 1]] }),
  wizard: rig({ name: "Wizard", side: "hero", tier: "hero", costume: "wizard", hp: 86, atk: 21, guard: "caster", moves: [["fireball", 3], ["flamepillar", 1.8], ["meteor", 1]] }),
  cryomancer: rig({ name: "Cryomancer", side: "hero", tier: "hero", costume: "cryomancer", hp: 86, atk: 20, guard: "caster", moves: [["icelance", 3], ["nova", 1.6], ["icespikes", 1.5], ["icicles", 1]] }),
  stormcaller: rig({ name: "Stormcaller", side: "hero", tier: "hero", costume: "stormcaller", hp: 92, atk: 20, guard: "caster", moves: [["bolt", 3], ["chain", 2], ["thunderclap", 1.4]] }),
  cleric: rig({ name: "Cleric", side: "hero", tier: "hero", costume: "cleric", hp: 98, atk: 17, guard: "caster", moves: [["smite", 3], ["pillar", 2], ["heal", 1.6]] }),
  bombardier: rig({ name: "Bombardier", side: "hero", tier: "hero", costume: "bombardier", hp: 98, atk: 20, guard: "launcher", moves: [["rocket", 2.4], ["grenade", 2]] }),
  monk: rig({ name: "Monk", side: "hero", tier: "hero", costume: "monk", hp: 106, atk: 19, spd: 0.8, dodge: 0.16, guard: "fists", moves: [["uppercut", 3], ["spike", 2], ["pound", 1.4], ["quake", 1]] }),
  druid: rig({ name: "Druid", side: "hero", tier: "hero", costume: "druid", hp: 100, atk: 19, guard: "caster", moves: [["vine", 2], ["thorns", 2], ["boulder", 2], ["spores", 1]] }),
  arcanist: rig({ name: "Arcanist", side: "hero", tier: "hero", costume: "arcanist", hp: 86, atk: 21, guard: "caster", moves: [["missiles", 3], ["starfall", 2], ["manaburst", 2]] }),
  // four who came later: each brings moves nobody else has (see the end of MOVES)
  ninja: rig({ name: "Ninja", side: "hero", tier: "hero", costume: "ninja", hp: 90, atk: 19, spd: 0.72, dodge: 0.22, guard: "sword", moves: [["shuriken", 3], ["shadowstep", 2.2], ["double", 2], ["dash", 1.2]] }),
  necromancer: rig({ name: "Necromancer", side: "hero", tier: "hero", costume: "necromancer", hp: 88, atk: 20, guard: "caster", moves: [["souldrain", 2.4], ["gravecall", 2], ["skulls", 2], ["curse", 0.8]] }),
  gunslinger: rig({ name: "Gunslinger", side: "hero", tier: "hero", costume: "gunslinger", hp: 94, atk: 20, spd: 0.85, dodge: 0.14, guard: "pistol", moves: [["pistols", 3], ["deadeye", 1.6], ["whip", 1.2]] }),
  valkyrie: rig({ name: "Valkyrie", side: "hero", tier: "hero", costume: "valkyrie", top: -52, hp: 112, atk: 19, spd: 0.9, dodge: 0.06, block: 0.18, guard: "spear", swap: { sword: "spear" }, moves: [["sweep", 2.6], ["thrust", 2], ["skyfall", 1.6], ["lightspear", 1.8]] }),

  // ---- minions
  slime: critter({ name: "Slime", side: "horde", tier: "minion", critter: { fx: "critters/slime", opts: {} }, cy: -9, top: -30, half: 14, hp: 50, atk: 9, moves: [["slam", 3], ["acid", 1]] }),
  emberSlime: critter({ name: "Ember Slime", side: "horde", tier: "minion", critter: { fx: "critters/slime", opts: { palette: ["#1f0b10", "#4a1118", "#8c1d1c", "#cc3a1a", "#f2701f", "#ffae35", "#ffe27a"] } }, cy: -9, top: -30, half: 14, hp: 48, atk: 10, moves: [["slam", 2], ["spit", 1.5]] }),
  bat: critter({ name: "Cave Bat", side: "horde", tier: "minion", critter: { fx: "critters/bat", opts: {}, y: -34 }, cy: -34, top: -54, half: 10, flying: true, hp: 38, atk: 9, spd: 0.7, dodge: 0.25, moves: [["bite", 1]] }),
  ghost: critter({ name: "Ghost", side: "horde", tier: "minion", critter: { fx: "critters/ghost", opts: { hover: 10 } }, cy: -24, top: -50, half: 10, flying: true, hp: 44, atk: 10, dodge: 0.2, moves: [["tendrils", 2], ["hands", 1], ["curse", 1]] }),
  skullfire: critter({ name: "Flaming Skull", side: "horde", tier: "minion", critter: { fx: "critters/flying-skull", opts: { hover: 26 } }, cy: -30, top: -56, half: 9, flying: true, hp: 44, atk: 10, moves: [["spit", 3], ["bite", 1]] }),
  eyeball: critter({ name: "Evil Eye", side: "horde", tier: "minion", critter: { fx: "critters/eyeball", opts: { hover: 30 } }, cy: -32, top: -56, half: 10, flying: true, hp: 46, atk: 10, moves: [["laser", 3], ["curse", 1]] }),
  snake: critter({ name: "Viper", side: "horde", tier: "minion", critter: { fx: "critters/snake", opts: {} }, cy: -8, top: -18, half: 16, hp: 44, atk: 9, spd: 0.8, moves: [["bite", 2], ["venom", 2]] }),
  wisp: critter({ name: "Wisp", side: "horde", tier: "minion", critter: { fx: "critters/wisp", opts: { hover: 26 } }, cy: -28, top: -52, half: 8, flying: true, hp: 36, atk: 10, dodge: 0.3, moves: [["zap", 3], ["bolt", 1]] }),
  skeleton: rig({ name: "Skeleton", side: "horde", tier: "minion", costume: "skeleton", hp: 60, atk: 11, block: 0.15, guard: "sword", moves: [["slash", 3], ["thrust", 2]] }),
  boneArcher: rig({ name: "Bone Archer", side: "horde", tier: "minion", costume: "boneArcher", hp: 50, atk: 11, guard: "bow", moves: [["arrow", 1]] }),
  hobgoblin: rig({ name: "Hobgoblin", side: "horde", tier: "minion", costume: "hobgoblin", hp: 56, atk: 10, spd: 0.75, dodge: 0.12, guard: "dagger", swap: { sword: "dagger" }, moves: [["flurry", 2], ["slash", 2]] }),

  // ---- monsters
  orc: rig({ name: "Orc Brute", side: "horde", tier: "monster", costume: "orc", hp: 142, atk: 17, guard: "hammer", carry: { weapon: "hammer", sa: -1.7 }, moves: [["smash", 3], ["pound", 1.2], ["quake", 1], ["rage", 0.8]] }),
  cultist: rig({ name: "Cultist", side: "horde", tier: "monster", costume: "cultist", hp: 108, atk: 17, guard: "caster", moves: [["plasma", 3], ["hands", 2], ["curse", 1]] }),
  wraith: rig({ name: "Wraith", side: "horde", tier: "monster", costume: "wraith", hp: 116, atk: 17, dodge: 0.15, guard: "scythe", moves: [["reap", 3], ["lifesteal", 1.6], ["tendrils", 1.2]] }),
  golem: { kind: "beast", beast: "golem", name: "Stone Golem", side: "horde", tier: "monster", cy: -26, top: -58, half: 18, block: 0.2, dodge: 0, spd: 1.35, hp: 176, atk: 18, moves: [["crush", 3], ["quake", 1.5], ["boulder", 1.5]] },
  drake: { kind: "beast", beast: "drake", name: "Fire Drake", side: "horde", tier: "monster", cy: -22, top: -52, half: 20, block: 0, dodge: 0.08, spd: 1.1, hp: 150, atk: 18, moves: [["breath", 3], ["bite", 1.5], ["spit", 1.5]] },
  minotaur: rig({ name: "Minotaur", side: "horde", tier: "monster", costume: "minotaur", top: -54, half: 10, hp: 158, atk: 18, spd: 1.15, guard: "greatsword", swap: { sword: "greatsword" }, carry: { weapon: "greatsword", sa: -1.9 }, moves: [["cleave", 3], ["gore", 2.2], ["pound", 1.2], ["rage", 0.8]] }),
  gargoyle: rig({ name: "Gargoyle", side: "horde", tier: "monster", costume: "gargoyle", top: -52, hp: 126, atk: 17, spd: 0.9, dodge: 0.1, block: 0.12, guard: "claw", moves: [["claws", 3], ["swoop", 2.2], ["boulder", 1.5]] }),
  treant: { kind: "beast", beast: "treant", name: "Elder Treant", side: "horde", tier: "monster", cy: -28, top: -66, half: 18, block: 0.1, dodge: 0, spd: 1.4, hp: 168, atk: 17, moves: [["bough", 3], ["rootsnare", 1.8], ["thorns", 1.6], ["spores", 1.2]] },

  // ---- generals
  dreadKnight: rig({ name: "Dread Knight", side: "horde", tier: "general", costume: "dreadKnight", hp: 250, atk: 24, block: 0.22, guard: "greatsword", swap: { sword: "greatsword" }, carry: { weapon: "greatsword", sa: -1.9 }, moves: [["cleave", 3], ["dash", 1.6], ["darkblast", 2], ["spin", 1]] }),
  lich: rig({ name: "Lich", side: "horde", tier: "general", costume: "lich", hp: 212, atk: 25, guard: "caster", moves: [["skulls", 2], ["icespikes", 2], ["lifesteal", 2], ["darkblast", 1.5], ["curse", 1]] }),
  ifrit: rig({ name: "Ifrit Warlord", side: "horde", tier: "general", costume: "ifrit", hp: 240, atk: 25, guard: "hammer", carry: { weapon: "hammer", sa: -1.7 }, moves: [["smash", 2], ["firering", 2], ["flamepillar", 2], ["meteor", 1]] }),
  beastlord: rig({ name: "Beastlord", side: "horde", tier: "general", costume: "beastlord", hp: 246, atk: 23, spd: 0.75, dodge: 0.12, guard: "claw", moves: [["claws", 3], ["uppercut", 2], ["pound", 1], ["rage", 1]] }),
  witch: rig({ name: "Bog Witch", side: "horde", tier: "general", costume: "witch", hp: 204, atk: 24, guard: "caster", moves: [["acid", 2], ["spores", 1.5], ["plasma", 2], ["hands", 1.5], ["curse", 1]] }),
  vampire: rig({ name: "Vampire Lord", side: "horde", tier: "general", costume: "vampire", top: -50, hp: 216, atk: 24, spd: 0.8, dodge: 0.16, guard: "claw", moves: [["claws", 2.2], ["bloodfeast", 2], ["batswarm", 2], ["mistform", 1.6], ["hands", 1]] }),
  gorgon: rig({ name: "Gorgon Queen", side: "horde", tier: "general", costume: "gorgon", top: -54, hp: 208, atk: 24, dodge: 0.08, guard: "bow", moves: [["arrow", 2.2], ["stonegaze", 2], ["venom", 1.8], ["tendrils", 1.2], ["curse", 0.8]] }),

  // ---- the Demon King
  demonKing: rig({ name: "Demon King", side: "horde", tier: "king", costume: "demonKing", top: -62, hp: 470, atk: 30, block: 0.15, guard: "scythe", carry: { weapon: "scythe", sa: -1.9 }, aura: "shadow/shadow-flames", moves: [["reap", 2.5], ["darkblast", 2], ["meteor", 1.4], ["hands", 1], ["lifesteal", 1], ["blackhole", 1], ["nuke", 0.6]] }),
};
for (const [id, c] of Object.entries(CLASSES)) {
  c.id = id;
  for (const [m] of c.moves) if (!MOVES[m]) throw new Error(`${id} knows a move that does not exist: ${m}`);
}

export const HEROES = Object.keys(CLASSES).filter((k) => CLASSES[k].side === "hero");
export const HORDE = { minion: [], monster: [], general: [], king: [] };
for (const [id, c] of Object.entries(CLASSES)) if (c.side === "horde") HORDE[c.tier].push(id);

/** One campaign of the horde: the tiers it sends, in order, ending with the Demon King. */
export const CAMPAIGN = ["minion", "minion", "monster", "minion", "minion", "monster", "general", "minion", "monster", "monster", "general", "king"];

/**
 * Who comes next on each side: heroes from a reshuffled deck, the horde along its campaign. Never the same class twice
 * running on one side. `rng` is a pixelfx Rng.
 */
export class Lineup {
  constructor(rng) {
    this.rng = rng;
    this.heroDeck = [];
    this.tierDecks = { minion: [], monster: [], general: [], king: [] };
    this.step = 0;
    this.campaigns = 0;
    this.last = { hero: null, horde: null };
    /** Class ids to send first, before the decks (for demos and tests): { hero: [...], horde: [...] }. */
    this.forced = { hero: [], horde: [] };
  }
  draw(deck, pool, avoid) {
    if (!deck.length) {
      deck.push(...pool);
      for (let i = deck.length - 1; i > 0; i--) {
        const j = this.rng.int(0, i);
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      // a fresh shuffle must not open with the class that just fell
      if (deck.length > 1 && deck[deck.length - 1] === avoid) [deck[0], deck[deck.length - 1]] = [deck[deck.length - 1], deck[0]];
    }
    return deck.pop();
  }
  nextHero() {
    if (this.forced.hero.length) return (this.last.hero = this.forced.hero.shift());
    return (this.last.hero = this.draw(this.heroDeck, HEROES, this.last.hero));
  }
  /** The tier the horde's next fighter will be. */
  get nextTier() {
    return CAMPAIGN[this.step % CAMPAIGN.length];
  }
  nextHorde() {
    if (this.forced.horde.length) return (this.last.horde = this.forced.horde.shift());
    const tier = this.nextTier;
    this.step++;
    if (this.step % CAMPAIGN.length === 0) this.campaigns++;
    let id = this.draw(this.tierDecks[tier], HORDE[tier], this.last.horde);
    if (id === this.last.horde && HORDE[tier].length > 1) id = this.draw(this.tierDecks[tier], HORDE[tier], this.last.horde);
    return (this.last.horde = id);
  }
}
