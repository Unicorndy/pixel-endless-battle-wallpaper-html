// What the battle sounds like: World.drain() events in, sound requests out. Pure data, no Web Audio, so the mapping
// can be tested headless. The recipes these ids name are in synth.js.
//
// A request is { id, gain (0..1), pan (-1 left..1 right), pri (0 trivial..3 must be heard), ...whatever the recipe reads }.

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);

/** Heroes stand on the left and the horde on the right; things with a place are panned by where they are. */
function panOf(e, view) {
  if (Number.isFinite(e.x)) return clamp(e.x / Math.max(1, num(view?.half, 160)), -1, 1) * 0.7;
  if (e.side === "hero") return -0.4;
  if (e.side === "horde") return 0.4;
  return 0;
}

const ELEMENTS = new Set(["phys", "fire", "ice", "shock", "holy", "shadow", "arcane", "poison", "earth", "water"]);
const STATUSES = new Set(["burn", "poison", "bleed", "freeze", "stun", "curse", "rage", "petrify"]);
const WEAPON = { arrow: 'bow', smash: 'heavy', crush: 'heavy', cleave: 'heavy', uppercut: 'fist', pound: 'fist', slam: 'fist', claws: 'claw', bite: 'bite', thrust: 'thrust', flurry: 'flurry', rocket: 'launch', grenade: 'toss', rage: 'cry' };
const VOICE = { slime: 'slime', emberSlime: 'slime', bat: 'bat', ghost: 'ghost', skullfire: 'skull', eyeball: 'eye', snake: 'snake', wisp: 'wisp', skeleton: 'bones', boneArcher: 'bones', drake: 'roar', beastlord: 'roar', ifrit: 'roar', golem: 'stone', cultist: 'chant', lich: 'chant', wraith: 'shriek', witch: 'shriek' };
// the sovereigns' summoned minions speak with voices the horde already has
Object.assign(VOICE, { sunlance: 'bones', drone: 'eye', warden: 'stone', censer: 'wisp', mothling: 'bat', leech: 'slime', weaver: 'snake', puff: 'ghost' });
// the Frost Titan's, the Void Serpent's and the Plague Colossus's
Object.assign(VOICE, { rimewolf: 'roar', sentinel: 'wisp', brute: 'stone', snowwisp: 'ghost', voidling: 'slime', gazer: 'eye', hatchling: 'snake', nullmote: 'wisp', rat: 'bat', bloatfly: 'slime', shambler: 'bones', crow: 'shriek' });
// the newer classes: what their own moves are swung with, what the newcomers of the horde say, and how the blows of
// moves that begin as a spell (a step through shadow, a swarm of bats) land
Object.assign(WEAPON, { pistols: 'gun', deadeye: 'gun', whip: 'whip', shuriken: 'flurry', lightspear: 'thrust', skyfall: 'heavy', gore: 'heavy', bough: 'heavy', swoop: 'claw' });
Object.assign(VOICE, { minotaur: 'roar', gargoyle: 'stone', treant: 'wood', vampire: 'shriek', gorgon: 'snake' });
const STRIKE = { shadowstep: 'cut', mistform: 'claw', batswarm: 'bite' };
// blast kinds are close to, but not the same as, move elements
const BLAST_TONE = { fire: "fire", ice: "ice", shock: "shock", holy: "holy", dark: "shadow", arcane: "arcane", earth: "earth", acid: "poison", water: "water", wind: "wind" };
const BREAK_TONE = { wood: "wood", straw: "soft", leaf: "soft", fungus: "soft", snow: "soft", cactus: "soft", stone: "stone", obsidian: "stone", bone: "stone", clay: "glass", ice: "glass", crystal: "glass", ember: "stone", metal: "metal" };

/** The least time between two sounds of one kind (seconds): fast combat must not turn into a machine gun. */
export const MIN_GAP = { hit: 0.05, crit: 0.08, miss: 0.1, block: 0.1, heal: 0.25, status: 0.15, swing: 0.12, cast: 0.15, spawn: 0.3, boss: 1, death: 0.2, kingfall: 2, blast: 0.09, break: 0.08, thud: 0.1, fall: 0.2, thunder: 0.8, rotate: 1 };

/** One world event as a sound request, or null when it makes no sound (or is not an event we know). */
Object.assign(MIN_GAP, { season: 2, voice: 0.45 });
export function soundFor(e, view) {
  if (!e || typeof e.type !== "string") return null;
  const pan = panOf(e, view);
  const weapon = WEAPON[e.move] ?? 'blade';
  const impact = STRIKE[e.move] ?? ({ bow: 'pierce', thrust: 'pierce', bite: 'bite', claw: 'claw', heavy: 'blunt', fist: 'blunt', gun: 'shot' })[weapon] ?? (e.element && e.element !== 'phys' ? 'magic' : 'cut');
  switch (e.type) {
    case 'riftOpen': return { id:'boss', gain:.7, pan:0, pri:3, king:true };
    case 'riftClosed': return { id:'kingfall', gain:.72, pan:0, pri:3 };
    case "hit": return { id: "hit", gain: 0.45 + 0.4 * clamp(num(e.dmg) / 45), pan, pri: 1, tone: ELEMENTS.has(e.element) ? e.element : "phys", impact, heavy: !!e.heavy };
    case "crit": return { id: "crit", gain: 0.6 + 0.35 * clamp(num(e.dmg) / 70), pan, pri: 2, tone: ELEMENTS.has(e.element) ? e.element : "phys", impact, heavy: true };
    case "miss": return { id: "miss", gain: 0.5, pan, pri: 0 };
    case "block": return { id: "block", gain: 0.6, pan, pri: 1 };
    case "heal": return { id: "heal", gain: 0.55, pan, pri: 1 };
    case "status": return STATUSES.has(e.status) ? { id: "status", gain: 0.5, pan, pri: 0, status: e.status } : null;
    case "move": return !WEAPON[e.move] && e.element && e.element !== "phys" && ELEMENTS.has(e.element) ? { id: "cast", gain: 0.4, pan, pri: 0, tone: e.element } : { id: "swing", gain: 0.35, pan, pri: 0, weapon };
    case "season": return { id: 'season', gain: 0.5, pri: 2, pan: 0, season: e.season };
    case "voice": return { id: 'voice', gain: 0.58, pri: 1, pan, who: VOICE[e.cls] ?? 'grunt', dying: !!e.dying };
    case "spawn":
      if (e.tier === "king" || e.tier === "general") return { id: "boss", gain: e.tier === "king" ? 0.9 : 0.7, pan: pan * 0.5, pri: 3, king: e.tier === "king" };
      return { id: "spawn", gain: 0.5, pan, pri: 1, hero: e.side === "hero" };
    case "death":
      if (e.tier === "king") return { id: "kingfall", gain: 1, pan: pan * 0.5, pri: 3 };
      return { id: "death", gain: e.tier === "general" ? 0.85 : 0.65, pan, pri: 2, hero: e.side === "hero" };
    case "blast": { const p = clamp(num(e.p) / 52); return { id: "blast", gain: 0.4 + 0.55 * p, pan, pri: p > 0.6 ? 2 : 1, tone: BLAST_TONE[e.kind] ?? "fire", size: p }; }
    case "break": return { id: "break", gain: 0.55, pan, pri: 1, tone: BREAK_TONE[e.mat] ?? "wood" };
    case "thud": return { id: "thud", gain: 0.25 + 0.45 * clamp(num(e.p) / 3), pan, pri: 0 };
    case "fall": return { id: "fall", gain: 0.45 + 0.4 * clamp(num(e.p) / 3), pan, pri: 1 };
    // a sovereign's earthquake is the same long low roll as far thunder, but under the listener's feet: louder, and never skipped
    case "thunder": return { id: "thunder", gain: e.strikes ? 0.95 : e.quake ? 0.85 : 0.5, pan: 0, pri: e.strikes || e.quake ? 3 : 1, near: !!e.strikes };
    case "rotate": return { id: "rotate", gain: 0.45, pan: 0, pri: 1 };
    default: return null;
  }
}

/**
 * Keeps a burst of events from becoming a wall of noise: one sound of a kind per MIN_GAP, and no more than `perCall`
 * new sounds from one batch (the loudest-priority ones win). Time is whatever clock the caller plays sound on.
 */
export class SfxGate {
  constructor(perCall = 5) {
    this.perCall = perCall;
    this.last = new Map();
  }
  reset() { this.last.clear(); }
  /** events: World.drain() output. Returns the requests to play now, most important first. */
  select(events, now, view) {
    const out = [];
    for (const e of events ?? []) {
      const s = soundFor(e, view);
      if (!s) continue;
      const dup = out.find((o) => o.id === s.id);
      // two of a kind in one batch: keep the louder
      if (dup) { if (s.gain > dup.gain) Object.assign(dup, s); continue; }
      const last = this.last.get(s.id);
      if (last !== undefined && now - last < (MIN_GAP[s.id] ?? 0.05) && now >= last) continue;
      out.push(s);
    }
    out.sort((a, b) => b.pri - a.pri);
    out.length = Math.min(out.length, this.perCall);
    for (const s of out) this.last.set(s.id, now);
    return out;
  }
}
