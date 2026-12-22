// Fighting: what fighters can do (abilities), what can be done to them (statuses), and who does it (mobs, bosses, adventurer classes).
//
// An ability is data; sim/combat.js carries out its kind:
//   melee   hits the target (and everyone within radius of it)      shot   a projectile that flies to the target, then as melee
//   area    hits everyone within radius of the target spot          chain  jumps between `hits` targets
//   heal    restores the most hurt ally (radius: everyone near)     buff   puts `status` on self (radius: allies near)
//   dash    leaps to the target, then as melee                      drain  as melee, and heals the caster by `leech` of the damage
//   summon  calls `summon.n` of a mob (life: seconds it stays; max: how many the caster may have; near: "foes" puts it among them)
// ends: using it is the last thing the fighter does (it bursts).
// power multiplies the fighter's attack. cd and windup are seconds. pri: higher is tried first. when: { hpBelow, allyBelow, foes }.
// fx names pixelfx effects: cast (on the caster), travel (follows the projectile), hit (on each target), area (once, on the spot).
// An fx may be an id or { id, scale, y (height above the ground), ...the effect's own options }.
// A status multiplies atk, def, speed and haste, hurts (dot) or heals (hot) each second, and may stun. wakes: any blow ends it.
// form: while it lasts the fighter has the body and the moves of that mob.

export const statuses = {
  burn: { name: "Burning", dot: 0.35, fx: "status/burning", tint: "#ff8a3c" },
  poison: { name: "Poisoned", dot: 0.28, fx: "status/poisoned", tint: "#8be04a" },
  bleed: { name: "Bleeding", dot: 0.3, fx: "status/bleeding" },
  frozen: { name: "Frozen", stun: true, fx: "status/frozen", tint: "#8fdcff" },
  slow: { name: "Slowed", speed: 0.5, haste: 0.7, fx: "status/slowed" },
  stun: { name: "Stunned", stun: true, fx: "status/stunned" },
  curse: { name: "Cursed", atk: 0.7, def: 0.7, fx: "status/cursed" },
  rage: { name: "Enraged", atk: 1.45, haste: 1.25, fx: "status/rage", tint: "#ff6a5c" },
  haste: { name: "Hasted", speed: 1.4, haste: 1.35, fx: "status/haste" },
  ward: { name: "Warded", def: 2.2, fx: { id: "holy/divine-shield", light: 0.6 } },
  regen: { name: "Mending", hot: 0.05, fx: "holy/blessing" },
  heroic: { name: "Heroic", atk: 1.35, def: 1.35, haste: 1.15, fx: { id: "status/haste", palette: ["#5a2d00", "#c96a12", "#ffb52e", "#ffe88a", "#ffffff"] } },
  charmed: { name: "Charmed", stun: true, wakes: true, fx: "status/charmed" },
  inked: { name: "Inked", atk: 0.62, haste: 0.88, tint: "#4a5a9a" },
  bear: { name: "Bear shape", form: "bearform", atk: 1.1, def: 1.9 },
  devotion: { name: "Devotion", def: 1.5, hot: 0.012, fx: { id: "holy/halo", scale: 0.8 } },
  might: { name: "Shrine's might", atk: 1.22 },
  stoneskin: { name: "Stone skin", def: 1.45 },
  swift: { name: "Light feet", speed: 1.2, haste: 1.18 },
  heartened: { name: "Heartened", atk: 1.12, def: 1.15, speed: 1.1 },
};

export const abilities = {
  // ---- plain blows
  strike: { name: "Strike", kind: "melee", range: 1.1, cd: 1.3, windup: 0.3, power: 1, fx: { cast: { id: "melee/sword-slash", y: 0 }, hit: "impacts/hit-spark" }, sfx: "slash" },
  cleave: { name: "Cleave", kind: "melee", range: 1.2, cd: 1.9, windup: 0.45, power: 1.35, radius: 0.9, fx: { cast: "melee/heavy-cleave", hit: "impacts/hit-spark" }, sfx: "slash" },
  stab: { name: "Stab", kind: "melee", range: 1, cd: 0.85, windup: 0.18, power: 0.7, crit: 0.2, fx: { cast: "melee/thrust", hit: "impacts/hit-spark" }, sfx: "slash" },
  bash: { name: "Bash", kind: "melee", range: 1.1, cd: 1.5, windup: 0.35, power: 0.95, fx: { hit: "impacts/blunt-hit" }, sfx: "thud" },
  fists: { name: "Flurry", kind: "melee", range: 0.95, cd: 0.7, windup: 0.14, power: 0.55, fx: { hit: "impacts/blunt-hit" }, sfx: "thud" },
  bite: { name: "Bite", kind: "melee", range: 1, cd: 1.3, windup: 0.3, power: 1, fx: { hit: "melee/claw-swipe" }, sfx: "bite" },
  claw: { name: "Claw", kind: "melee", range: 1, cd: 1.1, windup: 0.25, power: 0.9, status: { id: "bleed", t: 3, p: 0.15 }, fx: { hit: "melee/claw-swipe" }, sfx: "slash" },
  splat: { name: "Splat", kind: "melee", range: 0.9, cd: 1.6, windup: 0.4, power: 1, fx: { hit: "nature/acid-splash" }, sfx: "bite" },
  slam: { name: "Slam", kind: "melee", range: 1.5, cd: 2.4, windup: 0.6, power: 1.4, radius: 1.2, shake: 2, fx: { area: "impacts/ground-slam" }, sfx: "boom" },
  javelin: { name: "Javelin", kind: "shot", range: 4, cd: 1.5, windup: 0.3, power: 0.95, speed: 11, fx: { travel: { id: "projectiles/arrow", y: 0.5 }, hit: "impacts/hit-spark" }, sfx: "bow" },
  arrow: { name: "Arrow", kind: "shot", range: 6, cd: 1.4, windup: 0.3, power: 0.95, speed: 11, fx: { travel: { id: "projectiles/arrow", y: 0.45 }, hit: "impacts/hit-spark" }, sfx: "bow" },
  bullet: { name: "Shot", kind: "shot", range: 6.5, cd: 1.7, windup: 0.25, power: 1.25, speed: 18, fx: { cast: { id: "projectiles/muzzle-pistol", y: 0.45 }, travel: { id: "projectiles/bullet-tracer", y: 0.45 }, hit: "impacts/bullet-impact" }, sfx: "gun" },
  spark: { name: "Arcane bolt", kind: "shot", range: 5.5, cd: 1.5, windup: 0.35, power: 1, speed: 8, fx: { travel: { id: "arcane/arcane-orb", y: 0.35, scale: 0.42 }, hit: "lightning/zap-hit" }, sfx: "zap" },
  holybolt: { name: "Radiance", kind: "shot", range: 5, cd: 1.7, windup: 0.35, power: 0.8, speed: 9, fx: { travel: { id: "projectiles/plasma-shot", y: 0.5, palette: ["#6b3f00", "#d98a1f", "#ffd34d", "#fff3b0", "#ffffff"] }, hit: "holy/sunburst" }, sfx: "holy" },
  shadowbolt: { name: "Shadow bolt", kind: "shot", range: 5.5, cd: 1.7, windup: 0.4, power: 1, speed: 7, fx: { travel: { id: "projectiles/plasma-shot", y: 0.5, palette: ["#1d0b33", "#4a1d7a", "#8a3fd1", "#c98bff", "#f4e6ff"] }, hit: "shadow/dark-explosion" }, sfx: "dark" },
  spit: { name: "Web spit", kind: "shot", range: 4.5, cd: 2, windup: 0.4, power: 0.7, speed: 8, status: { id: "slow", t: 2.5, p: 0.5 }, fx: { travel: { id: "projectiles/energy-disc", y: 0.4, palette: ["#4b5a3a", "#93a86a", "#d8e8b0", "#ffffff"] }, hit: "nature/acid-splash" }, sfx: "bite" },
  emberbolt: { name: "Ember", kind: "shot", range: 5, cd: 1.6, windup: 0.35, power: 0.95, speed: 8, status: { id: "burn", t: 3, p: 0.2 }, fx: { travel: { id: "fire/fireball", y: 0.45 }, hit: { id: "explosions/small-explosion", scale: 0.45 } }, sfx: "fire" },
  frostbolt: { name: "Frostbolt", kind: "shot", range: 5, cd: 1.7, windup: 0.35, power: 0.9, speed: 9, status: { id: "slow", t: 2, p: 0.5 }, fx: { travel: { id: "ice/ice-lance", y: 0.45 }, hit: "ice/ice-shatter" }, sfx: "ice" },
  gaze: { name: "Baleful gaze", kind: "shot", range: 6, cd: 1.8, windup: 0.4, power: 1, speed: 20, fx: { travel: { id: "projectiles/laser-bolt", y: 0.7 }, hit: "scifi/glitch" }, sfx: "zap" },
  towerbolt: { name: "Tower volley", kind: "shot", range: 8, cd: 1.1, windup: 0.1, power: 1, speed: 14, fx: { travel: { id: "projectiles/arrow", y: 1.4 }, hit: "impacts/hit-spark" }, sfx: "bow" },

  // ---- adventurers' skills
  shieldwall: { name: "Shield wall", icon: "shield", kind: "buff", cd: 14, windup: 0.3, status: { id: "ward", t: 5 }, when: { hpBelow: 0.65 }, pri: 5, fx: { cast: "impacts/shield-block" }, sfx: "clang" },
  whirl: { name: "Whirlwind", icon: "sword", kind: "area", range: 1.2, cd: 8, windup: 0.35, power: 1.5, radius: 1.7, when: { foes: 2 }, pri: 4, fx: { area: "melee/spin-slash", hit: "impacts/hit-spark" }, sfx: "slash" },
  frenzy: { name: "Blood frenzy", icon: "flame", kind: "buff", cd: 16, windup: 0.25, status: { id: "rage", t: 7 }, when: { hpBelow: 0.7 }, pri: 5, fx: { cast: "lightning/charge-up" }, sfx: "roar" },
  quake: { name: "Earthbreaker", icon: "hammer", kind: "area", range: 1.6, cd: 11, windup: 0.55, power: 1.9, radius: 1.8, shake: 3, status: { id: "stun", t: 1, p: 0.4 }, pri: 4, fx: { area: "nature/quake" }, sfx: "boom" },
  volley: { name: "Arrow storm", icon: "bow", kind: "area", range: 6, cd: 9, windup: 0.5, power: 1.3, radius: 1.8, when: { foes: 2 }, pri: 4, fx: { area: "nature/leaf-storm", hit: "impacts/hit-spark" }, sfx: "bow" },
  snipe: { name: "Heartseeker", icon: "bow", kind: "shot", range: 7, cd: 8, windup: 0.6, power: 2.6, speed: 18, crit: 0.35, pri: 3, fx: { cast: "lightning/charge-up", travel: { id: "projectiles/arrow", y: 0.45 }, hit: "impacts/crit-hit" }, sfx: "bow" },
  fireball: { name: "Fireball", icon: "flame", kind: "shot", range: 6, cd: 6.5, windup: 0.55, power: 1.9, radius: 1.5, speed: 8, shake: 2, status: { id: "burn", t: 4, p: 0.5 }, pri: 4, fx: { cast: "arcane/spell-charge", travel: { id: "fire/fireball", y: 0.5 }, hit: null, area: { id: "explosions/small-explosion", scale: 0.8 } }, sfx: "fire" },
  frostnova: { name: "Frost nova", icon: "snow", kind: "area", range: 3, cd: 12, windup: 0.5, power: 1.2, radius: 2, status: { id: "frozen", t: 1.8, p: 0.7 }, when: { foes: 2 }, pri: 5, fx: { area: "ice/frost-nova" }, sfx: "ice" },
  chainbolt: { name: "Chain lightning", icon: "bolt", kind: "chain", range: 6, cd: 8, windup: 0.4, power: 1.5, hits: 4, pri: 4, fx: { cast: "lightning/charge-up", hit: { id: "lightning/lightning-strike", scale: 0.6 } }, sfx: "zap" },
  mend: { name: "Mend", icon: "heart", kind: "heal", range: 6, cd: 4.5, windup: 0.45, power: 2.2, when: { allyBelow: 0.7 }, pri: 8, fx: { hit: "holy/heal" }, sfx: "heal" },
  sanctuary: { name: "Sanctuary", icon: "cross", kind: "heal", range: 6, cd: 15, windup: 0.6, power: 1.8, radius: 4, status: { id: "regen", t: 5 }, when: { allyBelow: 0.5 }, pri: 9, fx: { area: "holy/heal-aoe" }, sfx: "heal" },
  smite: { name: "Smite", icon: "sun", kind: "area", range: 5, cd: 8, windup: 0.5, power: 1.9, radius: 1.1, pri: 3, fx: { area: "holy/smite" }, sfx: "holy" },
  ambush: { name: "Ambush", icon: "mask", kind: "dash", range: 6, cd: 7, windup: 0.15, power: 1.8, crit: 0.5, pri: 4, fx: { cast: "arcane/blink-out", hit: "melee/dagger-flurry" }, sfx: "slash" },
  venom: { name: "Envenom", icon: "potion", kind: "melee", range: 1, cd: 6, windup: 0.2, power: 1, status: { id: "poison", t: 6, p: 1 }, pri: 3, fx: { hit: "nature/toxic-puddle" }, sfx: "bite" },
  dragonkick: { name: "Rising kick", icon: "flame", kind: "melee", range: 1.1, cd: 5.5, windup: 0.25, power: 1.9, status: { id: "stun", t: 0.8, p: 0.5 }, pri: 4, fx: { cast: "melee/uppercut", hit: "impacts/crit-hit" }, sfx: "thud" },
  innerlight: { name: "Inner light", icon: "sun", kind: "heal", target: "self", range: 0, cd: 13, windup: 0.6, power: 2.4, when: { hpBelow: 0.5 }, pri: 7, fx: { hit: "holy/sunburst" }, sfx: "heal" },
  raisedead: { name: "Raise bones", icon: "skull", kind: "summon", cd: 16, windup: 0.8, summon: { mob: "thrall", n: 2, life: 18 }, pri: 5, fx: { cast: "shadow/hex-sigil", area: "spawn/summon-rise" }, sfx: "dark" },
  drainlife: { name: "Soul drain", icon: "heart", kind: "drain", range: 5, cd: 7, windup: 0.5, power: 1.5, leech: 0.6, pri: 4, fx: { hit: "shadow/life-steal" }, sfx: "dark" },
  anthem: { name: "Battle anthem", icon: "music", kind: "buff", cd: 14, windup: 0.6, radius: 6, status: { id: "heroic", t: 8 }, when: { foes: 1 }, pri: 6, fx: { cast: "arcane/mana-burst" }, sfx: "holy" },
  dynamite: { name: "Dynamite", icon: "flame", kind: "shot", range: 6, cd: 9, windup: 0.4, power: 2.1, radius: 1.7, speed: 6, shake: 3, arc: 1.6, pri: 4, fx: { travel: { id: "projectiles/cannonball", y: 0.4 }, area: { id: "explosions/barrel-explosion", scale: 0.8 } }, sfx: "boom" },
  jumpstrike: { name: "Skyfall lance", icon: "bolt", kind: "dash", range: 6, cd: 8, windup: 0.4, power: 1.9, radius: 1.1, shake: 2, pri: 4, fx: { hit: null, area: "impacts/heavy-landing" }, sfx: "boom" },

  brand: { name: "Hammer of dawn", icon: "sun", kind: "melee", range: 1.2, cd: 6.5, windup: 0.4, power: 1.9, radius: 1, status: { id: "stun", t: 0.9, p: 0.5 }, shake: 2, pri: 4, fx: { area: { id: "holy/sunburst", scale: 0.9 }, hit: "impacts/blunt-hit" }, sfx: "holy" },
  layhands: { name: "Lay on hands", icon: "heart", kind: "heal", range: 5, cd: 11, windup: 0.4, power: 3.6, when: { allyBelow: 0.45 }, pri: 9, fx: { hit: "holy/heal" }, sfx: "heal" },
  devotion: { name: "Aura of devotion", icon: "shield", kind: "buff", cd: 15, windup: 0.5, radius: 5, status: { id: "devotion", t: 9 }, when: { foes: 1 }, pri: 5, fx: { cast: "holy/halo" }, sfx: "holy" },
  thornbolt: { name: "Thornlash", kind: "shot", range: 5, cd: 1.5, windup: 0.3, power: 0.95, speed: 10, status: { id: "bleed", t: 3, p: 0.2 }, fx: { travel: { id: "projectiles/energy-disc", y: 0.45, palette: ["#1f4a24", "#3f9d4f", "#9be05a", "#f0ffd8"] }, hit: "nature/thorns" }, sfx: "slash" },
  regrowth: { name: "Regrowth", icon: "tree", kind: "heal", range: 6, cd: 6, windup: 0.4, power: 1.1, status: { id: "regen", t: 6 }, when: { allyBelow: 0.75 }, pri: 7, fx: { hit: "nature/healing-bloom" }, sfx: "heal" },
  bearshape: { name: "Bear shape", icon: "paw", kind: "buff", cd: 20, windup: 0.5, status: { id: "bear", t: 12 }, when: { hpBelow: 0.75 }, pri: 8, fx: { cast: "nature/leaf-storm" }, sfx: "roar" },
  maul: { name: "Maul", icon: "paw", kind: "melee", range: 1.2, cd: 1.3, windup: 0.3, power: 1.15, radius: 0.9, fx: { hit: "melee/claw-swipe" }, sfx: "bite" },
  roarout: { name: "Roar", icon: "paw", kind: "area", range: 0, cd: 9, windup: 0.4, power: 0.7, radius: 2.2, status: { id: "stun", t: 1.1, p: 0.6 }, shake: 2, pri: 4, fx: { area: "impacts/ground-slam" }, sfx: "roar" },
  sicem: { name: "Go for the throat", icon: "paw", kind: "dash", range: 6, cd: 6, windup: 0.2, power: 1.5, status: { id: "bleed", t: 4, p: 0.7 }, pri: 4, fx: { hit: "melee/claw-swipe" }, sfx: "bite" },
  packcall: { name: "Call of the pack", icon: "paw", kind: "buff", cd: 14, windup: 0.4, radius: 6, status: { id: "rage", t: 6 }, when: { foes: 1 }, pri: 6, fx: { cast: "lightning/charge-up" }, sfx: "roar" },
  rivet: { name: "Rivet", kind: "shot", range: 5.5, cd: 1.3, windup: 0.2, power: 0.85, speed: 15, fx: { cast: { id: "projectiles/muzzle-pistol", y: 0.45 }, travel: { id: "projectiles/bullet-tracer", y: 0.45 }, hit: "impacts/bullet-impact" }, sfx: "gun" },
  turretfire: { name: "Turret fire", kind: "shot", range: 7, cd: 0.75, windup: 0.1, power: 0.8, speed: 16, fx: { cast: { id: "projectiles/muzzle-pistol", y: 0.62 }, travel: { id: "projectiles/bullet-tracer", y: 0.6 }, hit: "impacts/bullet-impact" }, sfx: "gun" },
  deploy: { name: "Set up a turret", icon: "gear", kind: "summon", cd: 13, windup: 0.6, summon: { mob: "turret", n: 1, life: 20, max: 2 }, pri: 6, fx: { area: "impacts/heavy-landing" }, sfx: "clang" },
  overcharge: { name: "Overcharge", icon: "bolt", kind: "chain", range: 6, cd: 9, windup: 0.4, power: 1.35, hits: 4, status: { id: "stun", t: 0.6, p: 0.4 }, pri: 4, fx: { cast: "lightning/charge-up", hit: "lightning/zap-hit" }, sfx: "zap" },

  // ---- what champions and relics set off
  blaze: { name: "Blaze", kind: "area", range: 0.5, cd: 5, power: 1.1, radius: 1.7, status: { id: "burn", t: 4, p: 0.8 }, shake: 2, fx: { area: { id: "explosions/small-explosion", scale: 0.9 } }, sfx: "boom" },
  arcback: { name: "Arc", kind: "chain", range: 5, cd: 5, power: 0.75, hits: 4, fx: { hit: { id: "lightning/lightning-strike", scale: 0.5 } }, sfx: "zap" },
  breaker: { name: "Breaker", kind: "area", range: 5, cd: 5, power: 1.1, radius: 1.6, status: { id: "slow", t: 2.5, p: 0.8 }, fx: { area: { id: "water/splash", scale: 1.1 } }, sfx: "ice" },

  // ---- monsters' tricks
  swallow: { name: "Snap shut", kind: "dash", range: 5, cd: 7, windup: 0.4, power: 1.9, status: { id: "stun", t: 1, p: 0.6 }, shake: 2, pri: 4, fx: { hit: "melee/claw-swipe" }, sfx: "bite" },
  sporepop: { name: "Burst", kind: "area", range: 0.7, cd: 30, windup: 1, power: 1.7, radius: 1.8, status: { id: "poison", t: 5, p: 0.8 }, ends: true, shake: 2, pri: 6, fx: { cast: "nature/spore-burst", area: { id: "nature/spore-burst", scale: 1.5 } }, sfx: "boom" },
  bonerattle: { name: "Bone rattle", kind: "shot", range: 5, cd: 1.8, windup: 0.4, power: 0.85, speed: 8, fx: { travel: { id: "projectiles/plasma-shot", y: 0.5, palette: ["#16391f", "#2f8f4e", "#7be05a", "#d8ffb0", "#ffffff"] }, hit: "nature/acid-splash" }, sfx: "dark" },
  mendkin: { name: "Mend kin", kind: "heal", range: 6, cd: 6, windup: 0.7, power: 1.9, when: { allyBelow: 0.7 }, pri: 7, fx: { cast: "nature/healing-bloom", hit: "holy/heal" }, sfx: "heal" },
  warpaint: { name: "War paint", kind: "buff", cd: 14, windup: 0.6, radius: 3.5, status: { id: "rage", t: 5 }, pri: 3, fx: { cast: "shadow/hex-sigil" }, sfx: "roar" },
  waterbolt: { name: "Brine bolt", kind: "shot", range: 5.5, cd: 1.6, windup: 0.35, power: 1, speed: 9, status: { id: "slow", t: 2, p: 0.25 }, fx: { travel: { id: "water/water-orb", y: 0.4, scale: 0.4 }, hit: "water/splash" }, sfx: "ice" },
  lullaby: { name: "Lullaby", kind: "area", range: 5, cd: 16, windup: 1.1, power: 0.3, radius: 1.5, status: { id: "charmed", t: 2.6, p: 0.7 }, pri: 5, fx: { area: "water/ripples", hit: "pickups/heart-pickup" }, sfx: "holy" },
  shellup: { name: "Shell up", kind: "buff", cd: 13, windup: 0.3, status: { id: "ward", t: 4 }, when: { hpBelow: 0.6 }, pri: 5, fx: { cast: "impacts/shield-block" }, sfx: "clang" },
  pinch: { name: "Pinch", kind: "melee", range: 1.2, cd: 1.7, windup: 0.4, power: 1.15, status: { id: "slow", t: 1.5, p: 0.3 }, fx: { hit: "impacts/blunt-hit" }, sfx: "clang" },
  flintlock: { name: "Wet powder", kind: "shot", range: 6, cd: 7, windup: 0.5, power: 1.7, speed: 17, pri: 3, fx: { cast: { id: "projectiles/muzzle-pistol", y: 0.45 }, travel: { id: "projectiles/bullet-tracer", y: 0.45 }, hit: "impacts/crit-hit" }, sfx: "gun" },
  jolt: { name: "Jolt", kind: "chain", range: 4, cd: 8, windup: 0.5, power: 1, hits: 3, status: { id: "stun", t: 0.7, p: 0.5 }, pri: 4, fx: { cast: "lightning/charge-up", hit: "lightning/zap-hit" }, sfx: "zap" },
  tentacle: { name: "Tentacle", kind: "area", range: 4.6, cd: 1.9, windup: 0.55, power: 1, radius: 1.15, shake: 2, fx: { area: { id: "water/splash", scale: 0.9 }, hit: "impacts/blunt-hit" }, sfx: "thud" },
  maelstrom: { name: "Maelstrom", kind: "area", range: 7, cd: 12, windup: 1, power: 1.7, radius: 2.6, status: { id: "slow", t: 4, p: 1 }, shake: 4, pri: 4, fx: { area: { id: "water/whirlpool", live: true, t: 2.6, scale: 1.3 } }, sfx: "ice" },
  inkcloud: { name: "Ink cloud", kind: "area", range: 6, cd: 11, windup: 0.8, power: 0.8, radius: 2.6, status: { id: "inked", t: 6, p: 0.9 }, pri: 3, fx: { area: { id: "nature/poison-cloud", live: true, t: 2.6, palette: ["#0a0f24", "#1a2247", "#33407a", "#5a6bb0", "#97a8e0"] } }, sfx: "dark" },
  calldrowned: { name: "All hands", kind: "summon", cd: 19, windup: 1, summon: { mob: "drowned", n: 2 }, pri: 5, fx: { area: "water/splash" }, sfx: "horn" },
  goo: { name: "Goo burst", kind: "area", range: 1.2, cd: 9, windup: 0.6, power: 1.1, radius: 1.4, pri: 2, fx: { area: "nature/acid-splash" }, sfx: "bite" },
  screech: { name: "Screech", kind: "area", range: 2.5, cd: 11, windup: 0.5, power: 0.4, radius: 2.2, status: { id: "slow", t: 3, p: 0.8 }, pri: 3, fx: { area: "shadow/curse" }, sfx: "roar" },
  pounce: { name: "Pounce", kind: "dash", range: 5, cd: 8, windup: 0.35, power: 1.5, pri: 3, fx: { hit: "melee/claw-swipe" }, sfx: "bite" },
  firebreath: { name: "Fire breath", kind: "area", range: 3, cd: 8, windup: 0.6, power: 1.5, radius: 1.8, status: { id: "burn", t: 4, p: 0.6 }, pri: 4, fx: { cast: { id: "fire/fire-breath", y: 0.5, live: true, t: 0.9 }, area: { id: "fire/flame-pillar", scale: 0.7 } }, sfx: "fire" },
  roots: { name: "Grasping roots", kind: "area", range: 5, cd: 9, windup: 0.6, power: 1, radius: 1.3, status: { id: "stun", t: 1.6, p: 0.6 }, pri: 3, fx: { area: "nature/root-snare" }, sfx: "thud" },
  hex: { name: "Hex", kind: "area", range: 5, cd: 10, windup: 0.6, power: 0.8, radius: 1.4, status: { id: "curse", t: 6, p: 0.9 }, pri: 3, fx: { area: "shadow/hex-sigil" }, sfx: "dark" },
  icespikes: { name: "Ice spikes", kind: "area", range: 4.5, cd: 8, windup: 0.7, power: 1.5, radius: 1.5, status: { id: "slow", t: 3, p: 0.8 }, pri: 3, fx: { area: "ice/ice-spikes" }, sfx: "ice" },
  webspray: { name: "Web spray", kind: "area", range: 5, cd: 10, windup: 0.6, power: 0.8, radius: 2, status: { id: "slow", t: 5, p: 1 }, pri: 4, fx: { area: "nature/spore-burst" }, sfx: "bite" },
  callkin: { name: "Call the clan", kind: "summon", cd: 18, windup: 0.9, summon: { mob: "goblin", n: 2 }, pri: 5, fx: { area: "spawn/poof" }, sfx: "roar" },
  callbones: { name: "Open graves", kind: "summon", cd: 17, windup: 1, summon: { mob: "skeleton", n: 3 }, pri: 5, fx: { cast: "shadow/hex-sigil", area: "spawn/summon-rise" }, sfx: "dark" },
  callbrood: { name: "Hatch the brood", kind: "summon", cd: 16, windup: 1, summon: { mob: "spiderling", n: 4 }, pri: 5, fx: { area: "spawn/egg-hatch" }, sfx: "roar" },
  callvoid: { name: "Tear the veil", kind: "summon", cd: 20, windup: 1.1, summon: { mob: "voidling", n: 3 }, pri: 5, fx: { area: "spawn/spawn-portal" }, sfx: "dark" },
  gravehands: { name: "Grasping dead", kind: "area", range: 6, cd: 9, windup: 0.8, power: 1.5, radius: 2, status: { id: "slow", t: 3, p: 1 }, pri: 4, fx: { area: "shadow/grasping-hands" }, sfx: "dark" },
  blizzard: { name: "Whiteout", kind: "area", range: 6, cd: 12, windup: 1, power: 1.6, radius: 3, status: { id: "frozen", t: 1.5, p: 0.45 }, shake: 2, pri: 4, fx: { area: { id: "ice/snowflake-burst", scale: 1.5 }, hit: "ice/freeze" }, sfx: "ice" },
  inferno: { name: "Inferno", kind: "area", range: 6, cd: 11, windup: 1, power: 1.9, radius: 2.4, shake: 4, status: { id: "burn", t: 5, p: 0.8 }, pri: 4, fx: { area: { id: "explosions/big-explosion", scale: 0.8 } }, sfx: "boom" },
  meteor: { name: "Falling star", kind: "area", range: 8, cd: 10, windup: 1.1, power: 2, radius: 2, shake: 5, pri: 4, fx: { area: "fire/meteor" }, sfx: "boom" },
  singularity: { name: "Singularity", kind: "area", range: 7, cd: 13, windup: 1, power: 1.8, radius: 2.6, status: { id: "slow", t: 4, p: 1 }, pri: 4, fx: { area: { id: "shadow/black-hole", live: true, t: 2.4 } }, sfx: "dark" },
  timestop: { name: "Meridian halt", kind: "area", range: 7, cd: 15, windup: 1, power: 0.9, radius: 3, status: { id: "stun", t: 2, p: 0.7 }, pri: 5, fx: { area: { id: "arcane/time-stop", scale: 1.2 } }, sfx: "zap" },
  starfall: { name: "Star fall", kind: "area", range: 8, cd: 9, windup: 0.8, power: 1.6, radius: 2.4, shake: 3, pri: 4, fx: { area: "arcane/star-fall" }, sfx: "zap" },
  plague: { name: "Miasma", kind: "area", range: 6, cd: 11, windup: 0.8, power: 1, radius: 3, status: { id: "poison", t: 8, p: 0.9 }, pri: 4, fx: { area: { id: "nature/poison-cloud", live: true, t: 3 } }, sfx: "dark" },
  tailwhip: { name: "Coil lash", kind: "area", range: 2.4, cd: 6, windup: 0.5, power: 1.4, radius: 2.2, shake: 2, pri: 3, fx: { area: "melee/spin-slash" }, sfx: "slash" },
};

// ------------------------------------------------------------------ monsters
// hidden: not met as an enemy (a companion, a turret, a borrowed shape), so left out of the book of monsters.
// rig: which body render/rigs.js builds (blob quad flyer biped spider ghost golem tree eye serpent dragon). look: that body's colours
// and options. hp, atk, def are for level 1 and grow with the dungeon's level. xp and gold are for one kill at level 1.
export const mobs = {
  slime: { name: "Moss slime", rig: "blob", look: { body: "#6fd35c", dark: "#2f8f4e", size: 0.9 }, hp: 34, atk: 6, def: 0, speed: 1.1, xp: 6, gold: 5, basic: "splat", abilities: ["goo"], text: "Eats leaf mould, socks and unattended lunches." },
  rat: { name: "Cellar rat", rig: "quad", look: { body: "#8c7a6b", belly: "#c9b39c", ears: "round", tail: "thin", size: 0.7 }, hp: 22, atk: 7, def: 0, speed: 2.2, xp: 5, gold: 4, basic: "bite", text: "Brave in numbers. Never alone." },
  cavebat: { name: "Cave bat", rig: "flyer", look: { body: "#5b4a7a", wing: "#8a5fb0", size: 0.7 }, hp: 18, atk: 7, def: 0, speed: 2.4, fly: 0.8, xp: 6, gold: 4, basic: "bite", abilities: ["screech"], text: "Navigates by screaming, and is always screaming." },
  goblin: { name: "Goblin", rig: "biped", look: { skin: "#7bbf4a", cloth: "#8a4b2f", trim: "#d9a441", ears: "long", weapon: "dagger", size: 0.8 }, hp: 36, atk: 9, def: 2, speed: 1.9, xp: 9, gold: 11, basic: "stab", text: "Would have paid the toll if anyone had asked nicely." },
  goblinarcher: { name: "Goblin slinger", rig: "biped", look: { skin: "#7bbf4a", cloth: "#4f5f8a", ears: "long", weapon: "bow", hat: "hood", size: 0.8 }, hp: 26, atk: 9, def: 0, speed: 1.7, xp: 9, gold: 11, basic: "arrow", keep: 4, text: "Aims for the hat." },

  sporecap: { name: "Sporecap", rig: "cap", look: { body: "#e8dcc0", cap: "#d1495b", spot: "#fff4de", size: 0.72 }, hp: 24, atk: 11, def: 0, speed: 1.5, xp: 8, gold: 5, basic: "splat", abilities: ["sporepop"], text: "Runs up, swells, bursts. It is not clear what it gets out of this." },
  shaman: { name: "Goblin shaman", rig: "biped", look: { skin: "#7bbf4a", cloth: "#5b3a7a", trim: "#e9e2cf", ears: "long", hat: "skull", robe: true, weapon: "staff", glow: "#9be05a", size: 0.85 }, hp: 34, atk: 9, def: 1, speed: 1.5, xp: 13, gold: 15, basic: "bonerattle", abilities: ["mendkin", "warpaint"], keep: 4.2, text: "Licensed to heal goblins. The licence is drawn on in crayon." },
  mimic: { name: "Mimic", rig: "mimic", look: { body: "#a5683a", trim: "#ffd34d", mouth: "#8f2340", size: 1.05 }, hp: 95, atk: 13, def: 6, speed: 1.6, xp: 26, gold: 42, basic: "bite", abilities: ["swallow"], text: "The gold is real. So are the teeth." },

  skeleton: { name: "Skeleton", rig: "biped", look: { skin: "#e9e2cf", cloth: "#5d6472", bones: true, weapon: "sword" }, hp: 40, atk: 9, def: 3, speed: 1.5, xp: 10, gold: 9, basic: "strike", text: "Still turning up for a shift that ended three hundred years ago." },
  bonearcher: { name: "Bone archer", rig: "biped", look: { skin: "#e9e2cf", cloth: "#6b3f58", bones: true, weapon: "bow" }, hp: 30, atk: 10, def: 1, speed: 1.4, xp: 11, gold: 10, basic: "arrow", keep: 4.5, text: "Has no eyes. Does not miss." },
  ghost: { name: "Weeping ghost", rig: "ghost", look: { body: "#bfe6e8", glow: "#7fd6e0" }, hp: 32, atk: 11, def: 0, speed: 1.6, fly: 0.3, xp: 12, gold: 8, basic: "shadowbolt", abilities: ["hex"], keep: 3.5, text: "Lost something. Will not say what." },
  ghoul: { name: "Ghoul", rig: "biped", look: { skin: "#93a58a", cloth: "#4a3b4f", weapon: "claws", hunch: true }, hp: 58, atk: 11, def: 2, speed: 1.9, xp: 13, gold: 10, basic: "claw", abilities: ["pounce"], text: "Runs on all fours when it thinks nobody is watching." },
  thrall: { name: "Bone thrall", rig: "biped", look: { skin: "#d8e8d0", cloth: "#3f6b5a", bones: true, weapon: "sword", size: 0.85 }, hp: 26, atk: 7, def: 1, speed: 1.8, xp: 0, gold: 0, basic: "strike", text: "On loan from the grave." },

  spiderling: { name: "Spiderling", rig: "spider", look: { body: "#5a3d52", legs: "#3a2538", mark: "#d1495b", size: 0.55 }, hp: 20, atk: 8, def: 0, speed: 2.5, xp: 6, gold: 4, basic: "bite", text: "Small. There are more." },
  spider: { name: "Web lurker", rig: "spider", look: { body: "#4a3350", legs: "#2c1d33", mark: "#ffb52e" }, hp: 52, atk: 10, def: 3, speed: 1.7, xp: 14, gold: 11, basic: "spit", abilities: ["venom"], keep: 3, text: "Patience, with legs." },
  treant: { name: "Withered treant", rig: "tree", look: { bark: "#6b5040", leaf: "#7d9a3c" }, hp: 95, atk: 12, def: 8, speed: 0.9, xp: 19, gold: 12, basic: "slam", abilities: ["roots"], text: "Remembers the axe." },
  boar: { name: "Razor boar", rig: "quad", look: { body: "#6a4a38", belly: "#a5744f", ears: "point", tusks: true, tail: "short", size: 1.05 }, hp: 66, atk: 12, def: 4, speed: 2, xp: 14, gold: 10, basic: "bite", abilities: ["pounce"], text: "Charges first, regrets nothing." },

  drowned: { name: "Drowned pirate", rig: "biped", look: { skin: "#8fb8a8", cloth: "#2d4f6b", trim: "#d9a441", hat: "tricorn", coat: true, weapon: "sword" }, hp: 66, atk: 13, def: 4, speed: 1.6, xp: 16, gold: 18, basic: "strike", abilities: ["flintlock"], text: "Went down with the ship. Then went up again for the hat." },
  crabknight: { name: "Crab knight", rig: "crab", look: { body: "#d9653f", dark: "#8f3a2a", armor: "#c9d3e0", plume: "#4ad0e8" }, hp: 112, atk: 14, def: 15, speed: 1.1, xp: 22, gold: 17, basic: "pinch", abilities: ["shellup"], text: "Swore an oath to go sideways and has kept it." },
  siren: { name: "Siren", rig: "biped", look: { skin: "#a9e0d6", cloth: "#2f6f9e", trim: "#ffd34d", hat: "long", hair: "#e25a8f", tail: "#3fb0a0", fin: "#8ff0d8", glow: "#8fe8ff" }, hp: 52, atk: 14, def: 2, speed: 1.5, fly: 0.12, xp: 18, gold: 16, basic: "waterbolt", abilities: ["lullaby"], keep: 4.6, text: "Knows one song. It is a very good song." },
  eel: { name: "Storm eel", rig: "serpent", look: { body: "#3a5fa8", belly: "#ffe88a", fin: "#7ff0ff", glow: "#7ff0ff", size: 0.62 }, hp: 58, atk: 14, def: 3, speed: 2.1, xp: 17, gold: 11, basic: "bite", abilities: ["jolt"], text: "Lights the lower halls, whether or not anyone asked." },

  frostwolf: { name: "Frost wolf", rig: "quad", look: { body: "#c4dbe8", belly: "#ffffff", ears: "point", tail: "bushy" }, hp: 52, atk: 12, def: 2, speed: 2.6, xp: 15, gold: 9, basic: "bite", abilities: ["pounce"], text: "Its breath arrives before it does." },
  icegolem: { name: "Ice golem", rig: "golem", look: { body: "#8fd0ea", dark: "#4a86b8", core: "#e8fbff" }, hp: 120, atk: 13, def: 12, speed: 0.9, xp: 24, gold: 15, basic: "slam", abilities: ["icespikes"], text: "Slow to anger. Slow in general." },
  frostimp: { name: "Rime imp", rig: "flyer", look: { body: "#6fb7e0", wing: "#d6f3ff", horns: true, size: 0.8 }, hp: 38, atk: 12, def: 1, speed: 2, fly: 0.7, xp: 14, gold: 11, basic: "frostbolt", keep: 4, text: "Draws rude things on windows." },
  yeti: { name: "Yeti", rig: "biped", look: { skin: "#7fa6c4", cloth: "#eef6fb", fur: true, weapon: "claws", size: 1.35 }, hp: 105, atk: 15, def: 6, speed: 1.4, xp: 23, gold: 14, basic: "bash", abilities: ["quake"], text: "Only wanted to be left alone with the snow." },

  imp: { name: "Cinder imp", rig: "flyer", look: { body: "#d1493a", wing: "#7a2438", horns: true, size: 0.8 }, hp: 40, atk: 13, def: 1, speed: 2.1, fly: 0.7, xp: 15, gold: 12, basic: "emberbolt", keep: 4, text: "Contractually obliged to cackle." },
  hellhound: { name: "Hellhound", rig: "quad", look: { body: "#3b2430", belly: "#ff7a2e", ears: "point", tail: "flame", glow: "#ff8a3c" }, hp: 62, atk: 14, def: 4, speed: 2.6, xp: 17, gold: 11, basic: "bite", abilities: ["firebreath"], text: "A good boy, by local standards." },
  lavagolem: { name: "Lava golem", rig: "golem", look: { body: "#4a3038", dark: "#2c1a24", core: "#ff7a2e" }, hp: 140, atk: 15, def: 14, speed: 0.9, xp: 28, gold: 18, basic: "slam", abilities: ["quake"], text: "What the mountain does when it cannot sleep." },
  cultist: { name: "Ember cultist", rig: "biped", look: { skin: "#d9a07a", cloth: "#8f2340", trim: "#ffb52e", hat: "hood", robe: true, weapon: "staff" }, hp: 48, atk: 14, def: 2, speed: 1.5, xp: 17, gold: 18, basic: "emberbolt", abilities: ["fireball"], keep: 4.5, text: "Will tell you about the fire. At length." },

  voidling: { name: "Voidling", rig: "blob", look: { body: "#4a2a7a", dark: "#1d0f38", eye: "#ff6ad5", spikes: true }, hp: 58, atk: 14, def: 4, speed: 1.8, xp: 18, gold: 14, basic: "splat", abilities: ["pounce"], text: "A hole in the world, with opinions." },
  watcher: { name: "Watcher", rig: "eye", look: { body: "#7a3f8f", iris: "#ffd34d", lid: "#4a2560" }, hp: 60, atk: 15, def: 3, speed: 1.3, fly: 0.8, xp: 20, gold: 16, basic: "gaze", abilities: ["hex"], keep: 4.5, text: "Has seen how this ends and finds it dull." },
  sentinel: { name: "Meridian sentinel", rig: "golem", look: { body: "#c9973f", dark: "#6b4a22", core: "#7ff0ff", metal: true }, hp: 150, atk: 16, def: 16, speed: 1.1, xp: 32, gold: 24, basic: "slam", abilities: ["starfall"], text: "Keeps perfect time and expects the same of you." },
  wolf: { name: "Companion", hidden: true, rig: "quad", look: { body: "#6f6a78", belly: "#cfc8d0", ears: "point", tail: "bushy", collar: "#e2474b", size: 0.92 }, hp: 60, atk: 8, def: 3, speed: 2.7, xp: 0, gold: 0, basic: "bite", abilities: ["sicem"], text: "Goes wherever its friend goes." },
  bearform: { name: "Bear shape", hidden: true, rig: "quad", look: { body: "#7a5236", belly: "#b98a5f", ears: "round", tail: "short", bulk: true, size: 1.35 }, hp: 100, atk: 12, def: 8, speed: 2, xp: 0, gold: 0, role: "front", basic: "maul", abilities: ["roarout"], text: "A druid who has had enough." },
  turret: { name: "Clockwork turret", hidden: true, rig: "turret", look: { body: "#c9973f", dark: "#5a4a44", trim: "#7ff0ff", size: 0.9 }, hp: 55, atk: 9, def: 8, speed: 0, xp: 0, gold: 0, basic: "turretfire", text: "Some assembly required." },
  duskblade: { name: "Duskblade", rig: "biped", look: { skin: "#3a2a5a", cloth: "#1f1838", trim: "#ff6ad5", hat: "horns", cape: "#5b2a7a", weapon: "sword", glow: "#ff6ad5" }, hp: 82, atk: 17, def: 7, speed: 2, xp: 24, gold: 20, basic: "strike", abilities: ["ambush"], text: "Was a hero, on the other side." },
};

// Bosses are mobs with a title, a bigger body and a bar across the screen. enrage: below this share of health they fight faster.
export const bosses = {
  grubnak: { name: "Grubnak", title: "King under the moss", rig: "biped", look: { skin: "#6fae3f", cloth: "#8f2340", trim: "#ffd34d", ears: "long", hat: "crown", cape: "#a5324b", weapon: "club", belly: true, size: 1.7 }, hp: 780, atk: 17, def: 5, speed: 1.4, xp: 120, gold: 160, basic: "slam", abilities: ["callkin", "quake"], enrage: 0.35, music: "regent", text: "Crowned himself after finding a crown." },
  morvane: { name: "Morvane", title: "The unquiet abbot", rig: "biped", look: { skin: "#dfe8d8", cloth: "#2f3f6b", trim: "#7ff0c8", bones: true, robe: true, hat: "crown", weapon: "staff", glow: "#7ff0c8", size: 1.55 }, hp: 860, atk: 18, def: 5, speed: 1.2, fly: 0.15, xp: 190, gold: 230, basic: "shadowbolt", abilities: ["callbones", "gravehands", "drainlife"], keep: 4, enrage: 0.3, music: "moth", text: "Took a vow of silence, then death, and kept neither." },
  skitra: { name: "Skitra", title: "Mother of the Webwood", rig: "spider", look: { body: "#5a2f52", legs: "#2c1628", mark: "#ff5a6e", size: 2.1, crown: true }, hp: 950, atk: 19, def: 8, speed: 1.4, xp: 260, gold: 320, basic: "slam", abilities: ["callbrood", "webspray", "venom"], enrage: 0.3, music: "plague", text: "Every thread in the wood ends in her hand." },
  kraken: { name: "The Kraken", title: "What the temple was for", rig: "kraken", look: { body: "#5a3a8f", belly: "#e8a0c8", dark: "#37215f", glow: "#ffd34d", size: 2 }, hp: 985, atk: 20, def: 9, speed: 0.7, xp: 310, gold: 390, basic: "tentacle", abilities: ["maelstrom", "calldrowned", "inkcloud"], enrage: 0.35, music: "serpent", text: "Eight arms, one opinion. The priests used to feed it. Then there were no priests." },
  hrimgard: { name: "Hrimgard", title: "The frost titan", rig: "golem", look: { body: "#7fc4e8", dark: "#3a6ea5", core: "#f2fdff", horns: true, beard: "#e8f7ff", size: 2.1 }, hp: 1020, atk: 21, def: 16, speed: 0.9, xp: 360, gold: 460, basic: "slam", abilities: ["blizzard", "icespikes", "quake"], enrage: 0.3, music: "frost", text: "Walked here with the last glacier and is waiting for the next." },
  vulkarath: { name: "Vulkarath", title: "Heart of the forge", rig: "dragon", look: { body: "#b83a32", belly: "#ffb55a", wing: "#7a2438", horn: "#f2e3c4", glow: "#ff8a3c", size: 2 }, hp: 1080, atk: 23, def: 14, speed: 1.2, xp: 480, gold: 640, basic: "claw", abilities: ["firebreath", "inferno", "tailwhip"], enrage: 0.35, music: "serpent", text: "The mountain is not a volcano. It is a chimney." },
  regent: { name: "The Meridian Regent", title: "Sovereign of the still hour", rig: "golem", look: { body: "#d9a441", dark: "#7a5520", core: "#7ff0ff", metal: true, crown: true, size: 2.1 }, hp: 1200, atk: 24, def: 22, speed: 1, xp: 700, gold: 900, basic: "slam", abilities: ["timestop", "starfall", "meteor"], enrage: 0.3, music: "regent", text: "First of the sovereigns from the endless battle. Still counting." },
  vesper: { name: "Vesper", title: "The star eater", rig: "flyer", look: { body: "#3a2a6b", wing: "#8a5fd1", mark: "#ffd34d", moth: true, glow: "#c98bff", size: 2.2 }, hp: 1120, atk: 26, def: 12, speed: 1.6, fly: 1, xp: 720, gold: 920, basic: "shadowbolt", abilities: ["starfall", "singularity", "callvoid"], keep: 3.5, enrage: 0.3, music: "moth", text: "Where it passes, the night sky has gaps." },
  ouroth: { name: "Ouroth", title: "The void serpent", rig: "serpent", look: { body: "#2f6b5a", belly: "#b8f0c0", fin: "#ff6ad5", glow: "#7ff0c8", size: 1.8 }, hp: 1300, atk: 25, def: 16, speed: 1.5, xp: 760, gold: 980, basic: "bite", abilities: ["tailwhip", "singularity", "plague"], enrage: 0.35, music: "serpent", text: "Began as a circle. Grew tired of that." },
  morbus: { name: "Morbus", title: "The plague colossus", rig: "golem", look: { body: "#6f8a4a", dark: "#3d4f2c", core: "#d6ff5a", moss: true, size: 2.2 }, hp: 1450, atk: 24, def: 20, speed: 0.9, xp: 780, gold: 1000, basic: "slam", abilities: ["plague", "roots", "quake"], enrage: 0.3, music: "plague", text: "A field hospital that stood up and walked." },
};

// ------------------------------------------------------------------ adventurers
// role: front fighters step in, back fighters keep `keep` tiles away. abilities unlock at a level. rank: the town rank that attracts them.
export const classes = {
  knight: { name: "Knight", role: "front", icon: "shield", rank: 0, w: 3, look: { cloth: "#4a78c4", trim: "#ffd34d", armor: "#c9d3e0", hat: "helm", plume: "#e2474b", weapon: "sword", offhand: "shield" }, hp: 95, atk: 9, def: 8, speed: 1.7, basic: "strike", abilities: [{ id: "shieldwall", lvl: 1 }, { id: "whirl", lvl: 5 }], text: "Stands in front. Somebody has to." },
  ranger: { name: "Ranger", role: "back", icon: "bow", rank: 0, w: 3, look: { cloth: "#4f8f4a", trim: "#d9a441", hat: "hood", cape: "#3a6b3f", weapon: "bow" }, hp: 66, atk: 11, def: 3, speed: 2, keep: 4.5, basic: "arrow", abilities: [{ id: "snipe", lvl: 2 }, { id: "volley", lvl: 6 }], text: "Counts arrows out and counts them back." },
  mage: { name: "Mage", role: "back", icon: "flame", rank: 0, w: 2.5, look: { cloth: "#6a4fc4", trim: "#ffd34d", hat: "wizard", robe: true, weapon: "staff", glow: "#ff9a4d" }, hp: 56, atk: 13, def: 1, speed: 1.6, keep: 4.5, basic: "spark", abilities: [{ id: "fireball", lvl: 1 }, { id: "frostnova", lvl: 6 }, { id: "chainbolt", lvl: 11 }], text: "Has eyebrows on alternate weeks." },
  cleric: { name: "Cleric", role: "back", icon: "cross", rank: 0, w: 2, look: { cloth: "#f4ead2", trim: "#ffc93c", hat: "mitre", robe: true, weapon: "mace", offhand: "book" }, hp: 70, atk: 8, def: 4, speed: 1.6, keep: 3.5, basic: "holybolt", abilities: [{ id: "mend", lvl: 1 }, { id: "smite", lvl: 5 }, { id: "sanctuary", lvl: 9 }], text: "Keeps a list of who said thank you." },
  beastmaster: { name: "Beastmaster", role: "back", icon: "paw", rank: 0, w: 2, pet: "wolf", look: { cloth: "#8a5a34", trim: "#d9a441", hat: "fur", hair: "#5a3322", cape: "#6b5040", weapon: "spear" }, hp: 74, atk: 9, def: 4, speed: 2, keep: 2.2, basic: "javelin", abilities: [{ id: "packcall", lvl: 2 }, { id: "volley", lvl: 8 }], text: "Comes with a wolf. The wolf did the interview." },
  rogue: { name: "Rogue", role: "front", icon: "mask", rank: 1, w: 2.5, look: { cloth: "#3f3f55", trim: "#d1495b", hat: "hood", mask: true, weapon: "dagger", offhand: "dagger" }, hp: 64, atk: 11, def: 3, speed: 2.4, crit: 0.12, basic: "stab", abilities: [{ id: "ambush", lvl: 2 }, { id: "venom", lvl: 6 }], text: "Pays the toll in coins that look familiar." },
  berserker: { name: "Berserker", role: "front", icon: "flame", rank: 1, w: 2, look: { cloth: "#8a4b2f", trim: "#c9b39c", bare: true, hat: "horns", hair: "#d1662e", weapon: "axe" }, hp: 105, atk: 12, def: 2, speed: 1.9, basic: "cleave", abilities: [{ id: "frenzy", lvl: 1 }, { id: "quake", lvl: 6 }], text: "Indoor voice not included." },
  bard: { name: "Bard", role: "back", icon: "music", rank: 1, w: 1.5, look: { cloth: "#d1495b", trim: "#7fd6e0", hat: "feather", weapon: "lute" }, hp: 68, atk: 9, def: 3, speed: 1.9, keep: 3.5, basic: "spark", abilities: [{ id: "anthem", lvl: 1 }, { id: "mend", lvl: 5 }], text: "Will rhyme your name with something." },
  druid: { name: "Druid", role: "back", icon: "tree", rank: 1, w: 1.8, look: { cloth: "#4a7a4f", trim: "#c9a45f", hat: "antlers", robe: true, hair: "#c98a4f", weapon: "staff", glow: "#9be05a" }, hp: 78, atk: 10, def: 4, speed: 1.8, keep: 4, basic: "thornbolt", abilities: [{ id: "regrowth", lvl: 1 }, { id: "bearshape", lvl: 3 }, { id: "roots", lvl: 7 }], text: "Gentle, patient, and now and then a bear." },
  monk: { name: "Monk", role: "front", icon: "sun", rank: 2, w: 1.8, look: { cloth: "#e8912d", trim: "#8f2340", bald: true, sash: true, weapon: "fists" }, hp: 84, atk: 11, def: 5, speed: 2.4, basic: "fists", abilities: [{ id: "dragonkick", lvl: 1 }, { id: "innerlight", lvl: 5 }], text: "Owns nothing. Breaks a great deal." },
  paladin: { name: "Paladin", role: "front", icon: "hammer", rank: 2, w: 1.7, look: { cloth: "#f4ead2", trim: "#ffc93c", armor: "#e8d9a8", hat: "crest", plume: "#4aa3e8", weapon: "warhammer", offhand: "shield", cape: "#c4473f" }, hp: 108, atk: 10, def: 10, speed: 1.6, basic: "bash", abilities: [{ id: "brand", lvl: 1 }, { id: "layhands", lvl: 4 }, { id: "devotion", lvl: 7 }], text: "Polishes the armour, the hammer and the truth." },
  engineer: { name: "Engineer", role: "back", icon: "gear", rank: 2, w: 1.6, look: { cloth: "#c98a2f", trim: "#5a4a44", apron: "#6b4a30", hat: "goggles", hair: "#d1662e", weapon: "wrench" }, hp: 72, atk: 11, def: 5, speed: 1.7, keep: 4.5, basic: "rivet", abilities: [{ id: "deploy", lvl: 1 }, { id: "overcharge", lvl: 5 }], text: "Has a plan. The plan has a crank on the side." },
  gunslinger: { name: "Gunslinger", role: "back", icon: "bolt", rank: 2, w: 1.6, look: { cloth: "#7a5236", trim: "#d1495b", hat: "wide", cape: "#5b3a2e", weapon: "gun" }, hp: 68, atk: 13, def: 3, speed: 1.9, keep: 5, crit: 0.1, basic: "bullet", abilities: [{ id: "dynamite", lvl: 3 }, { id: "snipe", lvl: 7 }], text: "New in town. Always new in town." },
  necromancer: { name: "Necromancer", role: "back", icon: "skull", rank: 3, w: 1.4, look: { cloth: "#33284a", trim: "#7ff0c8", hat: "hood", robe: true, weapon: "scythe", glow: "#7ff0c8", skin: "#d8d3cf" }, hp: 66, atk: 13, def: 3, speed: 1.5, keep: 4.5, basic: "shadowbolt", abilities: [{ id: "raisedead", lvl: 1 }, { id: "drainlife", lvl: 6 }], text: "Very good with people, eventually." },
  valkyrie: { name: "Valkyrie", role: "front", icon: "crown", rank: 4, w: 1.2, look: { cloth: "#e8eef7", trim: "#ffd34d", armor: "#ffe08a", hat: "wings", hair: "#ffd98a", weapon: "spear", offhand: "shield", cape: "#4aa3e8" }, hp: 110, atk: 14, def: 9, speed: 2.1, basic: "strike", abilities: [{ id: "jumpstrike", lvl: 1 }, { id: "sanctuary", lvl: 8 }], text: "Came for the fallen. Stayed for the soup." },
};

// Traits bend one adventurer's numbers and choices. bonus keys are read by sim/people.js and sim/combat.js.
export const traits = {
  brave: { name: "Brave", text: "Fights on when others would leave.", bonus: { retreat: -0.12, dungeon: 1.2 } },
  cautious: { name: "Cautious", text: "Leaves early and buys an extra potion.", bonus: { retreat: 0.12, potions: 1 } },
  greedy: { name: "Greedy", text: "Drawn to bounties. Hates tolls.", bonus: { gold: 1.2, tax: 1.6, bounty: 2 } },
  generous: { name: "Generous", text: "Tips well and minds taxes less.", bonus: { spend: 1.2, tax: 0.5 } },
  hardy: { name: "Hardy", text: "15% more health.", bonus: { hp: 1.15 } },
  quick: { name: "Quick study", text: "Learns 25% faster.", bonus: { xp: 1.25 } },
  merry: { name: "Merry", text: "Lives for the tavern. Cheers easily.", bonus: { fun: 1.5, mood: 1.4 } },
  lucky: { name: "Lucky", text: "Lands more critical hits.", bonus: { crit: 0.08 } },
  strong: { name: "Strong", text: "12% more attack.", bonus: { atk: 1.12 } },
  fussy: { name: "Fussy", text: "Wants good gear and a clean town.", bonus: { gear: 1.5, beauty: 2 } },
};
