// Relics: one of each in the world. They are items like any other (slot, tier, numbers), but no shop sells them: they are found.
// from: the dungeon it lies in (or a list; left out: any dungeon that reaches level lvl). boss: only this boss carries it.
// gifts: what it does by itself (see "gifts" in sim/combat.js). does: the same thing in words. The colour also lights its owner.
const relic = (o) => ({ relic: true, price: o.tier * 300, glow: true, icon: { weapon: "sword", armor: "shield", charm: "ring" }[o.slot], ...o });
export const relics = {
  // ---- the Mossy Burrow
  ratsbane: relic({ name: "Ratsbane", slot: "weapon", tier: 2, atk: 11, crit: 0.05, from: "burrow", color: "#9be05a", gifts: [{ on: "hit", p: 0.3, status: { id: "bleed", t: 4 } }], does: "Three blows in ten leave a wound that bleeds.", text: "Has a notch for every tail. It is mostly notch." }),
  lucky_button: relic({ name: "The Lucky Button", slot: "charm", tier: 2, crit: 0.06, atk: 3, from: "burrow", color: "#ffd34d", gifts: [{ on: "low", below: 0.4, cd: 25, status: { id: "haste", t: 6 } }], does: "When its owner is badly hurt, they become very quick.", text: "Nobody has found the coat." }),
  moss_mantle: relic({ name: "The Moss King's Mantle", slot: "armor", tier: 2, def: 8, hp: 40, boss: "grubnak", color: "#6fd35c", gifts: [{ on: "fight", status: { id: "regen", t: 7 } }], does: "Mends its wearer at the start of every fight.", text: "Washed twice. It is still damp." }),
  // ---- the Hollow Crypt
  thirst: relic({ name: "Thirst", slot: "weapon", tier: 3, atk: 17, from: "crypt", color: "#e2325a", gifts: [{ on: "hit", leech: 0.2 }], does: "Heals its owner by a fifth of the harm it does.", text: "Do not leave it alone with the soup." }),
  gravemail: relic({ name: "Gravewarden's Mail", slot: "armor", tier: 3, def: 14, hp: 60, from: "crypt", color: "#7ff0c8", gifts: [{ on: "struck", thorns: 0.3 }], does: "Gives back a third of every blow.", text: "Buried four times. Always handed back." }),
  abbots_bell: relic({ name: "The Abbot's Bell", slot: "charm", tier: 3, hp: 40, def: 4, boss: "morvane", color: "#7ff0c8", gifts: [{ on: "never", rise: 0.45, name: "The bell tolls" }], does: "Once in each dungeon, its owner gets up again.", text: "It tolls for somebody else." }),
  // ---- the Webwood
  widows_sting: relic({ name: "Widow's Sting", slot: "weapon", tier: 4, atk: 27, from: "webwood", color: "#c9e86a", gifts: [{ on: "hit", p: 0.4, status: { id: "poison", t: 5 } }], does: "Four blows in ten poison.", text: "The first husband complained about the soup too." }),
  silkstep: relic({ name: "Silkstep", slot: "charm", tier: 3, atk: 7, crit: 0.06, from: "webwood", color: "#e8e8f8", gifts: [{ on: "fight", status: { id: "haste", t: 8 } }], does: "Its owner starts every fight at a run.", text: "Makes no sound. Neither did its last owner." }),
  mothers_shroud: relic({ name: "The Mother's Shroud", slot: "armor", tier: 4, def: 20, hp: 95, boss: "skitra", color: "#ff5a6e", gifts: [{ on: "struck", p: 0.2, cd: 5, use: "webspray" }], does: "Now and then a blow is answered with a cloud of web.", text: "Woven in one night by someone with a great deal to say." }),
  // ---- the Sunken Temple
  undertow: relic({ name: "Undertow", slot: "weapon", tier: 4, atk: 29, from: "sunken", color: "#4ad0e8", gifts: [{ on: "hit", p: 0.2, cd: 4, use: "breaker" }], does: "Now and then a wave breaks where it strikes.", text: "Rusts everything near it. Never itself." }),
  pearl_plate: relic({ name: "Pearl Plate", slot: "armor", tier: 4, def: 21, hp: 105, from: "sunken", color: "#f4e6ff", gifts: [{ on: "low", below: 0.4, cd: 40, heal: 0.35, fx: "holy/heal" }], does: "Heals a third of its wearer's health when they are badly hurt.", text: "Two hundred oysters gave their lives. They were not asked." }),
  krakens_eye: relic({ name: "The Kraken's Eye", slot: "charm", tier: 5, atk: 14, hp: 80, boss: "kraken", color: "#ffb52e", gifts: [{ on: "kill", status: { id: "rage", t: 5 } }], does: "Every kill puts its owner in a rage.", text: "It blinks when nobody is counting." }),
  // ---- the Glacier Vault
  winterbite: relic({ name: "Winterbite", slot: "weapon", tier: 5, atk: 40, from: "glacier", color: "#8fdcff", gifts: [{ on: "hit", p: 0.16, cd: 3, status: { id: "frozen", t: 1.4 }, fx: "ice/freeze" }], does: "One blow in six freezes.", text: "Keep it out of the bath." }),
  titans_plate: relic({ name: "The Titan's Thumbnail", slot: "armor", tier: 5, def: 30, hp: 150, boss: "hrimgard", color: "#7fc4e8", gifts: [{ on: "struck", p: 0.14, cd: 4, status: { id: "stun", t: 1 } }], does: "Now and then stuns whoever strikes it.", text: "Exactly what it says. It took six people to carry home." }),
  // ---- the Cinder Forge
  emberfang: relic({ name: "Emberfang", slot: "weapon", tier: 5, atk: 47, from: "forge", color: "#ff8a3c", gifts: [{ on: "hit", p: 0.25, cd: 3, use: "blaze" }], does: "One blow in four goes up in flames.", text: "Also toasts bread, on both sides, at once." }),
  forge_heart: relic({ name: "The Heart of the Forge", slot: "charm", tier: 6, atk: 26, hp: 110, boss: "vulkarath", color: "#ff5a2e", gifts: [{ on: "fight", status: { id: "rage", t: 7 } }], does: "Its owner starts every fight in a rage.", text: "Still beating. Still cross." }),
  // ---- the Rift
  still_hour: relic({ name: "The Still Hour", slot: "weapon", tier: 6, atk: 68, from: "rift", color: "#7ff0ff", gifts: [{ on: "hit", p: 0.14, cd: 3, status: { id: "stun", t: 1.4 }, fx: "arcane/time-stop" }, { on: "kill", status: { id: "haste", t: 4 } }], does: "Stops the clock for one it strikes. Every kill quickens its owner.", text: "Right twice a day, and terrible the rest of it." }),
  star_veil: relic({ name: "The Star Eater's Veil", slot: "armor", tier: 6, def: 46, hp: 240, from: "rift", color: "#c98bff", gifts: [{ on: "struck", p: 0.12, cd: 5, use: "starfall" }], does: "Now and then a blow brings down a star.", text: "There are gaps in it. The gaps are the good part." }),
  second_dawn: relic({ name: "Second Dawn", slot: "charm", tier: 6, atk: 22, hp: 170, from: "rift", color: "#fff0a8", gifts: [{ on: "never", rise: 0.7, name: "Second Dawn" }], does: "Once in each dungeon, its owner gets up again, nearly whole.", text: "The first one was taken." }),
  // ---- anywhere deep enough
  stormcaller: relic({ name: "Stormcaller", slot: "weapon", tier: 3, atk: 18, lvl: 8, color: "#a98bff", gifts: [{ on: "hit", p: 0.18, cd: 2.5, use: "arcback" }], does: "Now and then lightning leaps from it to everyone near.", text: "Not to be raised in agreement." }),
  featherfall: relic({ name: "The Heron's Promise", slot: "charm", tier: 4, hp: 60, def: 9, lvl: 12, color: "#9fe8ff", gifts: [{ on: "fight", who: "party", status: { id: "stoneskin", t: 8 } }], does: "Shields the whole party at the start of every fight.", text: "It promised to come back. It did not say as what." }),
};
