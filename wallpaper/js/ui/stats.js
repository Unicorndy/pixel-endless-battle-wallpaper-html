// The statistics overlay's numbers. Nothing here counts anything: every value is read straight from the running
// World (world.stats, world.clock, world.fighters), so the panel can only ever show what the simulation really did.
//
// What each counter in world.stats means (each is incremented at exactly one place in engine/world.js):
//   heroFalls   kill(): an adventurer (left side) ran out of hit points
//   hordeFalls  kill(): a monster (right side) ran out of hit points
//   kings       kill(): a fallen monster was of the "king" tier (also counted in hordeFalls)
//   hits        resolveHit(): a blow of a move landed and took hit points (blocked blows count, dodged ones and
//               burn/poison/bleed ticks do not)
//   crits       resolveHit(): one of those blows was a critical hit (also counted in hits)
//   blocks      resolveHit(): a move was caught on steel or shield (its blows still land, at 30% damage)
//   dodges      resolveHit(): a move was slipped entirely
//               (a rift sovereign's seekers, spells and minions count here too, once for each fighter they take hit points
//               from: Rift.hurt())
//   blasts      blast(): an explosion went off: a move's burst, a powder barrel, a lightning bolt landing, or a
//               sovereign's earthquake, tide, nova or meteor
//   bolts       strike(): a lightning bolt was called down on the field (storms, and a demon king's arrival)
//   propsBroken finishBreak(): a piece of scenery was destroyed
//   propsRegrown updateProps(): a destroyed piece of scenery grew back
//   rotations   rotate(): the battlefield changed (behind a sovereign's arena, as its gate was sealed; never on a death)
//   spawns      spawn(): a fighter was created, counting the two that open the battle
// world.clock is real seconds the world has run (it stands still while paused); world.battleTime is the fight's own
// clock, which runs at the combat speed and holds during hit-stop.

const int = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** Seconds as m:ss, or h:mm:ss from an hour up. */
export function formatDuration(seconds) {
  const s = int(seconds), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60, two = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${two(m)}:${two(r)}` : `${m}:${two(r)}`;
}

/** A whole number in a compact form that cannot grow without bound on screen: 1234 -> "1,234", 1234567 -> "1.2M". */
export function formatCount(n) {
  n = int(n);
  if (n < 100000) return String(n).replace(/\B(?=(\d{3})+$)/g, ",");
  if (n < 1e6) return `${Math.floor(n / 1000)}K`;
  if (n < 1e9) return `${Math.floor(n / 1e5) / 10}M`;
  return `${Math.floor(n / 1e8) / 10}B`;
}

/**
 * The live numbers, read from the world. Returns plain values (for tests and tooling) and the rows the overlay shows:
 * { duration, heroFalls, hordeFalls, ..., fallenShare, duel: { hero, horde, heroHp, hordeHp }, rows: [{ id, label, value, note?, minor?, show? }] }.
 */
export function readStats(world) {
  const s = world.stats, name = (f) => (f ? f.cls.name : null), hp = (f) => (f ? Math.max(0, Math.min(1, f.hp / f.maxHp)) : 0);
  const v = {
    duration: world.clock, battleTime: world.battleTime, paused: !!world.paused,
    heroFalls: int(s.heroFalls), hordeFalls: int(s.hordeFalls), kings: int(s.kings), spawns: int(s.spawns),
    hits: int(s.hits), crits: int(s.crits), blocks: int(s.blocks), dodges: int(s.dodges),
    blasts: int(s.blasts), bolts: int(s.bolts), propsBroken: int(s.propsBroken), propsRegrown: int(s.propsRegrown), rotations: int(s.rotations),
    duel: { hero: name(world.fighters.hero), horde: name(world.fighters.horde), heroHp: hp(world.fighters.hero), hordeHp: hp(world.fighters.horde) },
  };
  // the tally bar: how much of all the defeats so far were heroes (half and half until anyone has fallen)
  const falls = v.heroFalls + v.hordeFalls;
  v.fallenShare = falls ? v.heroFalls / falls : 0.5;
  // minor rows are the ones a cramped screen leaves out; show: false rows have nothing to say yet
  v.rows = [
    { id: "duration", label: "Battle time", value: formatDuration(v.duration) },
    { id: "spawns", label: "Fighters entered", value: formatCount(v.spawns), minor: true },
    { id: "hits", label: "Blows landed", value: formatCount(v.hits), note: v.crits ? `${formatCount(v.crits)} crit` : "" },
    { id: "defence", label: "Blocked / dodged", value: `${formatCount(v.blocks)} / ${formatCount(v.dodges)}`, minor: true },
    { id: "blasts", label: "Explosions", value: formatCount(v.blasts), note: v.bolts ? `${formatCount(v.bolts)} bolt${v.bolts === 1 ? "" : "s"}` : "", minor: true },
    { id: "props", label: "Scenery destroyed", value: formatCount(v.propsBroken), note: v.propsRegrown ? `${formatCount(v.propsRegrown)} regrown` : "", minor: true },
    { id: "rotations", label: "Battlefields left", value: formatCount(v.rotations), minor: true },
    { id: "kings", label: "Demon kings felled", value: formatCount(v.kings), show: v.kings > 0 },
    { id: 'rounds', label: 'Duels completed', value: formatCount(s.rounds), minor:true },
    { id: 'bosses', label: 'Rifts sealed', value: formatCount(s.bosses), show: !!world.rift || s.bosses > 0, minor:true },
  ];
  return v;
}
