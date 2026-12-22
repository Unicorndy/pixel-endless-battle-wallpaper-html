// The effect registry: which of the 244 pixelfx effects may answer which game event, and a fair way of choosing.
//
// Effects are filed by category (the folder they live in under src/fx). Game events draw on categories
// (EVENT_CATEGORIES); within an event, effects are grouped into slots (SLOTS): the effects that can stand in for one
// another at one moment, each with the placement that suits it. Every one of the 244 sits in at least one slot.
//
// Choosing is random but fair: each slot is a shuffled deck, dealt without replacement and reshuffled when it runs
// out. So every effect a slot holds is shown before any of them comes round again, and never the same twice running.
// The registry counts what it has dealt (coverage(), unused()). It draws on its own random numbers, never the battle's.

import { effects } from "../../../src/fx/index.js";

/** Every pixelfx effect id ("category/name"), in gallery order. */
export const ALL_IDS = Object.freeze(Object.keys(effects));
export const categoryOf = (id) => id.slice(0, id.indexOf("/"));
/** Category -> the ids filed under it. */
export const CATEGORIES = {};
for (const id of ALL_IDS) (CATEGORIES[categoryOf(id)] ??= []).push(id);

/**
 * What each kind of game event draws on. The first lines are the mapping the wallpaper was asked for; the rest give
 * the remaining categories (water, sci-fi, spawn & death) and the leftovers of the others somewhere to appear.
 */
export const EVENT_CATEGORIES = {
  attack: ["melee", "moves"], // a fighter's physical attack lands
  ranged: ["projectiles", "moves"], // a shot or throw is loosed
  cast: ["fire", "ice", "lightning", "holy", "arcane", "shadow", "nature", "water", "moves"], // a spell begins, and lands
  hit: ["impacts"], block: ["impacts", "scifi"], crit: ["impacts"],
  bigHit: ["explosions"], death: ["explosions", "spawn"],
  creature: ["critters"], // ambient wildlife (seven of them are also the horde's minion bodies: see roster.js)
  weather: ["weather", "water"], // the sky's own layer, and what rain leaves on the ground
  sparkle: ["pickups"], // loot where a monster fell, and glints on the field
  status: ["status"], // how a burn, a freeze, a stun... is shown
  sceneChange: ["transitions"], // a gate opens or is sealed (a death or a replacement never plays one)
  hud: ["ui"],
  spawn: ["spawn", "scifi", "arcane", "holy"], // someone arrives
  dodge: ["arcane", "scifi"], heal: ["holy", "nature"],
  rift: ["scifi"], // the dimensional sovereigns' arenas
  night: ["fire"], // lights after dark
};

// Where an effect goes (the `at` of an entry; see Flair.put):
//   g    the floor under the target          gh  the same, with the effect's own height set to the target's middle
//   b    the target's middle                 top over the target's head        sky  high above the target
//   s    the caster's feet, facing its target        sb  just behind the caster
//   a    the caster's feet, aimed (things that run along the ground to the target)
//   h    the caster's hand, aimed (breaths and jets)         m   the muzzle of what the caster holds
//   f    flies from the caster's hand to the target's middle
//   t    at the distance the effect's own act was written for, so that its blow lands on the target
//   v    on the victim's body, drawn with the victim's own picture       c   the same, on the caster
//   hud  top middle of the screen            num a number over the target (the battle's own damage text)
//   lay  set down on the field behind the fighters           amb an ambient creature crossing the scene
//   back / over   a whole-screen layer behind the fight / over it (see render/flairlayer.js)
// Other keys: dur (seconds a loop stays, or a long one-shot is cut at), opts (the effect's own options), dx, dy,
// layer, ui (drawn with the HUD), big (only for a general, the Demon King or a sovereign), alpha (screen layers),
// season (only in these seasons, in lands that show them), air (an ambient flier's height range above the ground),
// shared (a screen layer too costly to create at the moment it is wanted: made once and replayed; see flair.js).
const slot = (event, entries) => ({ event, entries: Object.fromEntries(Object.entries(entries).map(([id, v]) => [id, typeof v === "string" ? { at: v } : { at: v[0], ...v[1] }])) });
const all = (cat, v) => Object.fromEntries(CATEGORIES[cat].map((id) => [id, v]));
const BEHIND = { layer: "behind" };

/** Slot name -> { event, entries: { id: placement } }. */
export const SLOTS = {
  // ---- blows
  attack: slot("attack", { ...all("melee", "t"), "moves/sword-combo": "t", "moves/dash-strike": "t", "moves/ground-pound": "t", "moves/earth-stomp": "t" }),
  ranged: slot("ranged", {
    "projectiles/arrow": "f", "projectiles/bullet-tracer": "f", "projectiles/energy-disc": "f", "projectiles/laser-bolt": "f", "projectiles/plasma-shot": "f", "projectiles/rocket": "f",
    "projectiles/cannonball": "a", "projectiles/homing-missile": "g", "projectiles/magic-missile": ["a", { reach: true }], "projectiles/flare": "s",
    "projectiles/muzzle-pistol": "m", "projectiles/muzzle-shotgun": "m", "projectiles/muzzle-smg": ["m", { dur: 0.5 }],
    "moves/arrow-shot": "t", "moves/pistol-shots": "t", "moves/rocket-launcher": ["t", { dur: 4 }],
  }),
  impact: slot("hit", { "impacts/hit-spark": "gh", "impacts/blunt-hit": "gh", "impacts/bullet-impact": "gh", "impacts/ricochet": "g", "impacts/hit-flash": "v" }),
  landing: slot("hit", { "impacts/heavy-landing": "g", "impacts/ground-slam": ["g", { opts: { reach: 46 } }] }),
  guard: slot("block", { "impacts/parry": "gh", "impacts/shield-block": "v", "impacts/ricochet": "g", "scifi/force-field": ["g", { dur: 1, opts: { radius: 26 } }] }),
  crit: slot("crit", { "impacts/crit-hit": "gh", "impacts/impact-frame": ["over", { alpha: 0.5, shared: true }], "impacts/hit-flash": "v" }),
  bighit: slot("bigHit", {
    "explosions/cartoon-pow": "b", "explosions/plasma-explosion": "b", "explosions/implosion": "b",
    "explosions/small-explosion": ["g", { opts: { size: 0.6 }, dur: 3 }], "explosions/dirt-explosion": ["g", { dur: 3 }], "explosions/smoke-bomb": ["g", { dur: 3.5 }],
  }),
  // ---- the fallen and the newly arrived
  "death.blast": slot("death", {
    "explosions/big-explosion": ["g", { big: true, dur: 5 }], "explosions/nuke": ["g", { big: true, dur: 6 }],
    "explosions/barrel-explosion": ["g", { dur: 4 }], "explosions/grenade": ["g", { dur: 4 }], "explosions/firework-burst": "sky", "explosions/firework-rocket": "g",
  }),
  "death.body": slot("death", { "spawn/soul-rise": "v", "spawn/disintegrate": "v", "spawn/dissolve-burn": "v", "spawn/shatter-death": "v", "spawn/poof": "b", "spawn/coin-drop": "g" }),
  arrival: slot("spawn", {
    "spawn/egg-hatch": ["g", { ...BEHIND, dx: -14 }], "spawn/summon-rise": ["g", { ...BEHIND, dx: -16, dur: 4 }], "spawn/spawn-portal": ["g", { ...BEHIND, opts: { width: 20 } }], "spawn/respawn-beam": "v",
    "scifi/warp-in": "v", "scifi/teleporter-pad": ["g", { ...BEHIND, dur: 2.4 }], "arcane/blink-in": "v", "arcane/portal": ["g", { ...BEHIND, dx: -14, dur: 2.2 }], "holy/resurrection": ["v", { dur: 3 }],
  }),
  dodge: slot("dodge", { "arcane/blink-out": "v", "arcane/blink-in": "v", "scifi/glitch": ["v", { dur: 0.8 }], "scifi/warp-out": ["v", { dur: 1.2 }] }),
  heal: slot("heal", { "holy/heal-aoe": ["g", { opts: { reach: 50 } }], "holy/heal": "v", "holy/blessing": ["v", { dur: 1.6 }], "nature/healing-bloom": ["g", { ...BEHIND, dx: -12 }] }),
  // ---- spells: something gathers round the caster as the cast begins, something of the same element lands with it
  "charge.fire": slot("cast", { "fire/spirit-flame": ["sb", { dur: 1.4 }], "fire/fire-ring": ["s", { opts: { reach: 34 }, dur: 2.2 }] }),
  "strike.fire": slot("cast", {
    "fire/flame-pillar": ["g", { dur: 3.5 }], "fire/meteor": ["g", { dur: 3.5 }], "fire/fire-tornado": ["g", { dur: 1.6 }], "fire/fire-breath": ["h", { dur: 0.9 }], "fire/flamethrower": ["h", { dur: 0.9 }],
    "fire/fireball": "f", "moves/fireball-throw": ["t", { dur: 4 }], "moves/meteor-call": ["t", { dur: 5 }],
  }),
  "charge.ice": slot("cast", { "ice/ice-crystal": ["sb", { dur: 1.4 }], "ice/frost-nova": ["s", { opts: { reach: 40 }, dur: 2.4 }], "ice/blizzard-vortex": ["sb", { dur: 1.4, opts: { height: 50 } }] }),
  "strike.ice": slot("cast", {
    "ice/ice-shatter": "g", "ice/icicle-fall": "g", "ice/snowflake-burst": "g", "ice/freeze": ["v", { dur: 1.8 }], "ice/ice-spikes": ["a", { reach: true, opts: { height: 40 } }],
    "ice/frost-breath": ["h", { dur: 0.9 }], "ice/ice-lance": "f", "moves/ice-lance-throw": ["t", { dur: 3.5 }],
  }),
  "charge.lightning": slot("cast", {
    "lightning/charge-up": ["c", { dur: 1.6 }], "lightning/ball-lightning": ["sb", { dur: 1.5 }], "lightning/plasma-ball": ["sb", { dur: 1.5 }], "lightning/tesla-coil": ["sb", { dur: 1.8 }],
    "lightning/thunderclap": ["c", { dur: 1.6, opts: { reach: 40 } }],
  }),
  "strike.lightning": slot("cast", {
    "lightning/lightning-strike": "g", "lightning/zap-hit": "b", "lightning/electrified": ["v", { dur: 1.2 }], "lightning/storm-cloud": ["g", { dur: 2.2 }], "lightning/spark-arc": ["g", { dur: 1.2 }],
    "lightning/chain-lightning": "t", "moves/lightning-call": "t",
  }),
  "charge.holy": slot("cast", { "holy/halo": ["c", { dur: 1.5 }], "holy/blessing": ["c", { dur: 1.6 }], "holy/divine-shield": ["c", { dur: 1.5 }], "holy/sunburst": ["top", { dur: 1.6, self: true }] }),
  "strike.holy": slot("cast", { "holy/smite": "g", "holy/holy-pillar": "g", "holy/feather-burst": "b", "moves/holy-smite": "t" }),
  "charge.arcane": slot("cast", {
    "arcane/spell-charge": ["s", { dur: 1.2 }], "arcane/arcane-orb": ["sb", { dur: 1.5 }], "arcane/rune-circle": ["s", { ...BEHIND, dur: 1.6 }], "arcane/magic-circle-cast": ["s", { dur: 2.6 }],
    "arcane/portal": ["sb", { dur: 1.6 }],
  }),
  "strike.arcane": slot("cast", { "arcane/mana-burst": "g", "arcane/star-fall": "g", "arcane/time-stop": ["g", { dur: 2.6 }], "arcane/arcane-missiles": "t", "arcane/arcane-beam": ["t", { dur: 0.9 }] }),
  "charge.shadow": slot("cast", {
    "shadow/void-orb": ["sb", { dur: 1.6 }], "shadow/shadow-flames": ["s", { ...BEHIND, dur: 1.5 }], "shadow/necro-skulls": ["sb", { dur: 1.6 }], "shadow/eclipse": ["sky", { dur: 2.6 }],
    "shadow/hex-sigil": ["g", { dur: 2.6 }],
  }),
  "strike.shadow": slot("cast", {
    "shadow/dark-explosion": ["g", { dur: 3 }], "shadow/grasping-hands": "g", "shadow/shadow-tendrils": "g", "shadow/curse": "v", "shadow/black-hole": ["b", { dy: 14, dur: 1.6 }],
    "shadow/soul-drain": ["a", { dur: 1.4 }], "shadow/life-steal": "c",
  }),
  "charge.nature": slot("cast", { "nature/leaf-storm": ["s", { dur: 1.5 }], "nature/healing-bloom": ["sb", {}] }),
  "strike.nature": slot("cast", {
    "nature/acid-splash": "g", "nature/earth-spike": "g", "nature/spore-burst": "g", "nature/root-snare": "g", "nature/toxic-puddle": ["g", { ...BEHIND, dur: 2.4 }],
    "nature/poison-cloud": ["g", { dur: 2.2, opts: { spread: 0.5 } }], "nature/tornado": ["g", { dur: 1.6, opts: { height: 70 } }], "nature/quake": ["g", { opts: { reach: 50 } }],
    "nature/boulder": "a", "nature/thorns": "a", "nature/vine-whip": ["a", { dx: 22 }],
  }),
  "strike.water": slot("cast", {
    "water/geyser": "g", "water/splash": "g", "water/wave-crash": "g", "water/water-jet": ["h", { dur: 0.9 }], "water/water-orb": ["g", { dur: 1.5 }], "water/whirlpool": ["g", { ...BEHIND, dy: 2, dur: 1.6 }],
  }),
  // ---- the sovereigns' arenas
  "rift.arena": slot("rift", {
    "scifi/teleporter-pad": ["lay", { dur: 6 }], "scifi/hologram": ["lay", { dur: 6 }], "scifi/energy-core": ["lay", { dur: 6 }], "scifi/laser-grid": ["lay", { dur: 6 }], "scifi/tractor-beam": ["lay", { dur: 6 }],
    "scifi/jetpack": ["lay", { dur: 5, dy: -44 }],
  }),
  "rift.hit": slot("rift", {
    "scifi/glitch": ["v", { dur: 1 }], "scifi/scanner": ["v", { dur: 1.2 }], "scifi/warp-in": "v", "scifi/warp-out": "v", "scifi/emp-blast": "g", "scifi/force-field": ["g", { dur: 1, opts: { radius: 26 } }],
  }),
  // ---- the world around the duel
  critter: slot("creature", {
    "critters/bat": ["amb", { air: [-100, -62] }], "critters/bird": ["amb", { air: [-104, -66] }], "critters/butterfly": ["amb", { air: [-74, -44] }],
    "critters/fish-school": ["amb", { air: [-112, -84] }], "critters/jellyfish": ["amb", { air: [-112, -84] }],
    "critters/eyeball": "amb", "critters/flying-skull": "amb", "critters/ghost": "amb", "critters/wisp": "amb", "critters/frog": "amb", "critters/slime": "amb", "critters/snake": "amb",
  }),
  fixture: slot("night", { "fire/candle": ["lay", { dur: 14 }], "fire/torch": ["lay", { dur: 14, dy: -22 }], "fire/brazier": ["lay", { dur: 14 }], "fire/campfire": ["lay", { dur: 14 }] }),
  wet: slot("weather", {
    "water/bubbles": ["lay", { dur: 6 }], "water/drip": ["lay", { dur: 6 }], "water/fountain": ["lay", { dur: 6 }], "water/rain-splash": ["lay", { dur: 6 }], "water/ripples": ["lay", { dur: 6, dy: 6 }],
    "water/waterfall": ["lay", { dur: 6 }],
  }),
  sparkle: slot("sparkle", {
    "pickups/coin-spin": ["lay", { dur: 4 }], "pickups/gem-spin": ["lay", { dur: 4 }], "pickups/xp-orb": ["lay", { dur: 4 }], "pickups/potion": ["lay", { dur: 4 }], "pickups/heart-pickup": ["lay", { dur: 4 }],
    "pickups/key-glint": ["lay", { dur: 4 }], "pickups/crystal-shard": ["lay", { dur: 4 }], "pickups/power-star": ["lay", { dur: 4 }], "pickups/loot-beam": ["lay", { dur: 4 }], "pickups/chest-open": ["lay", { dur: 4.6 }],
    "pickups/collect-burst": ["lay", {}],
  }),
  // the sky's own layer: one pixelfx weather loop at a time, chosen for the weather, the hour and the season
  "weather.fair": slot("weather", {
    "weather/god-rays": ["back", { alpha: 0.6 }], "weather/clouds": ["back", { alpha: 0.6 }], "weather/cherry-blossoms": ["back", { alpha: 0.8, season: ["spring"] }],
    "weather/falling-leaves": ["back", { alpha: 0.8, season: ["summer", "autumn"] }],
  }),
  "weather.cloud": slot("weather", { "weather/clouds": ["back", { alpha: 0.7 }], "weather/god-rays": ["back", { alpha: 0.45 }] }),
  "weather.night": slot("weather", { "weather/aurora": ["back", { alpha: 0.85 }], "weather/shooting-stars": ["back", { alpha: 0.9 }], "weather/fireflies": ["back", { alpha: 0.8, season: ["spring", "summer", "autumn"] }] }),
  "weather.rain": slot("weather", { "weather/rain": ["back", { alpha: 0.5 }], "weather/clouds": ["back", { alpha: 0.7 }] }),
  "weather.storm": slot("weather", { "weather/storm": ["back", { alpha: 0.55 }], "weather/rain": ["back", { alpha: 0.6 }] }),
  "weather.snow": slot("weather", { "weather/snow": ["back", { alpha: 0.7 }], "weather/clouds": ["back", { alpha: 0.6 }] }),
  "weather.blizzard": slot("weather", { "weather/blizzard": ["back", { alpha: 0.5 }], "weather/snow": ["back", { alpha: 0.8 }] }),
  "weather.fog": slot("weather", { "weather/fog": ["back", { alpha: 0.5 }] }),
  "weather.wind": slot("weather", { "weather/falling-leaves": ["back", { alpha: 0.8, season: ["summer", "autumn"] }], "weather/cherry-blossoms": ["back", { alpha: 0.8, season: ["spring"] }], "weather/clouds": ["back", { alpha: 0.6 }] }),
  "weather.haze": slot("weather", { "weather/fog": ["back", { alpha: 0.4 }], "weather/clouds": ["back", { alpha: 0.6 }] }),
  scene: slot("sceneChange", all("transitions", "over")),
  // ---- words and numbers
  "hud.victory": slot("hud", { "ui/coin-collect": ["g", { ui: true }], "ui/level-up": ["c", { ui: true }], "ui/confetti": ["s", { ui: true }], "ui/achievement": "hud", "ui/quest-complete": "hud" }),
  "hud.defeat": slot("hud", { "ui/heart-lost": ["top", { ui: true }] }),
  "hud.alert": slot("hud", { "ui/exclamation": ["g", { ui: true }], "ui/countdown": ["hud", { dy: 26, big: true }] }),
  "hud.combo": slot("hud", { "ui/combo-counter": ["hud", { dy: 20, side: true }] }),
  "hud.crit": slot("hud", { "ui/health-bar-hit": ["top", { ui: true }] }),
  "hud.number": slot("hud", { "ui/crit-number": "num", "ui/damage-number": "num" }),
  // ---- how an ailment is shown: the battle's own statuses, each with every look that means the same thing
  "status.burn": slot("status", { "status/burning": "v" }),
  "status.poison": slot("status", { "status/poisoned": "v" }),
  "status.bleed": slot("status", { "status/bleeding": "v" }),
  "status.freeze": slot("status", { "status/frozen": "v", "status/petrified": "v", "status/slowed": "v" }),
  "status.stun": slot("status", { "status/stunned": "v", "status/confused": "v", "status/sleep": "v", "status/charmed": "v" }),
  "status.curse": slot("status", { "status/cursed": "v" }),
  "status.rage": slot("status", { "status/rage": "v", "status/haste": "v" }),
};

export class FxRegistry {
  /** rng: a pixelfx Rng of the registry's own. */
  constructor(rng) {
    this.rng = rng;
    this.decks = new Map(); // slot -> ids still to deal this round (the next one is at the end)
    this.lastOf = new Map();
    this.counts = new Map(); // id -> times chosen
  }
  shuffled(ids) {
    const a = ids.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = this.rng.int(0, i);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  /**
   * The next effect of a slot: null for a slot that does not exist. With ok(id, placement), the next one that fits;
   * what does not fit stays in the deck for a later call, and null comes back if nothing in the slot fits at all.
   */
  pick(name, ok = null) {
    const slot = SLOTS[name];
    if (!slot) return null;
    const ids = Object.keys(slot.entries);
    let deck = this.decks.get(name);
    if (!deck) this.decks.set(name, (deck = []));
    const fresh = () => {
      // a new round goes under whatever was held back; it must not open with the effect just shown
      const rest = this.shuffled(ids.filter((id) => !deck.includes(id)));
      if (!deck.length && rest.length > 1 && rest[rest.length - 1] === this.lastOf.get(name)) [rest[0], rest[rest.length - 1]] = [rest[rest.length - 1], rest[0]];
      deck.unshift(...rest);
    };
    if (!deck.length) fresh();
    const find = () => { for (let i = deck.length - 1; i >= 0; i--) if (!ok || ok(deck[i], slot.entries[deck[i]])) return i; return -1; };
    let i = find();
    if (i < 0 && deck.length < ids.length) { fresh(); i = find(); }
    if (i < 0) return null;
    const [id] = deck.splice(i, 1);
    this.lastOf.set(name, id);
    return this.note(id);
  }
  /** Count an effect as shown (for one played by name rather than dealt). */
  note(id) {
    this.counts.set(id, (this.counts.get(id) ?? 0) + 1);
    return id;
  }
  /** Ids never chosen so far. */
  unused() {
    return ALL_IDS.filter((id) => !this.counts.has(id));
  }
  /** { used, total, byCategory: { category: { used, total } } } */
  coverage() {
    const byCategory = {};
    for (const [cat, ids] of Object.entries(CATEGORIES)) byCategory[cat] = { used: ids.filter((id) => this.counts.has(id)).length, total: ids.length };
    return { used: this.counts.size, total: ALL_IDS.length, byCategory };
  }
}
