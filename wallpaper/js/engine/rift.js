// One encounter owns every neutral actor, missile and spell. Nothing here schedules a World timer:
// leaving the encounter cannot deliver an old hit to a new duel. All clocks use fixed battle steps.
//
// Everything a sovereign does is a thing in the world, not a picture of one:
//   * a spell is a list of zones, each with a place, a radius and a moment. Until that moment the renderer shows where
//     it will land; at that moment whoever of either faction is really standing in it is hurt, and nobody else;
//   * a minion is a small neutral fighter with hit points, a walk, a wind-up and one of six ways of attacking. It hunts
//     one faction, then the other, and either faction can turn round and kill it;
//   * every list has a cap (CAPS), so an encounter cannot grow however long it runs.
import { clamp, P } from '../../../src/core/index.js';

/**
 * The sovereigns. physical / magical: the share of a blow of that kind that is turned; volley: seconds between flights
 * of seekers; seeker: [launch speed, cruising speed, what it counts as when it lands]; hue: the colour of its light.
 */
export const LORDS = [
  {kind:'regent', name:'The Meridian Regent', arena:'The Brass Meridian', maxHp:920, physical:.43, magical:.22, volley:7, seeker:[55,73,'arcane'], hue:'#efbc67', spells:['pillars','quake','prism']},
  {kind:'moth', name:'Vesper, Star Eater', arena:'The Umbral Canopy', maxHp:840, physical:.21, magical:.48, volley:5.5, seeker:[78,84,'arcane'], hue:'#53bfb2', spells:['tide','meteors','nova']},
  {kind:'frost', name:'Hrimgard, Frost Titan', arena:'The Glacier Throne', maxHp:880, physical:.38, magical:.3, volley:7.5, seeker:[48,66,'ice'], hue:'#a8e4ff', spells:['breath','icefall','glacier']},
  {kind:'serpent', name:'Ouroth, Void Serpent', arena:'The Hollow Between', maxHp:820, physical:.14, magical:.54, volley:5, seeker:[86,92,'shadow'], hue:'#c684ff', spells:['collapse','fangs','gaze']},
  {kind:'plague', name:'Morbus, Plague Colossus', arena:'The Blighted Ossuary', maxHp:860, physical:.52, magical:.12, volley:6.5, seeker:[60,72,'poison'], hue:'#a8e04a', spells:['miasma','burst','spew']},
];
/** Hard caps on everything an encounter owns. */
export const CAPS = {shots:8, minions:4, bolts:6, zones:6};
/** Seconds a summoned minion takes to form; it neither moves nor strikes before then. */
export const RISE = .5;
/** Seconds before it lands that a following footprint (the Void Serpent's gaze) stops following. */
export const LOCK = .4;
const ENTRY = 3.8, EXIT = 2.4;

/**
 * The area spells. dmg: hit points taken from each fighter caught (minor: by an aftershock); element: what the blow
 * counts as for sound and effects; ground: only fighters on the floor are caught (a leap clears it); once: a sweep
 * that passes each fighter a single time; status: what it leaves on whoever it catches; ticks: how many times a
 * lingering cloud bites a fighter who stays in it; push: how hard it throws its victims (negative: toward the gate).
 */
export const SPELLS = {
  pillars: {name:'Sunfall Pillars', element:'holy', dmg:14},
  quake: {name:'Faultline', element:'earth', dmg:13, minor:6, ground:true},
  prism: {name:'Meridian Lance', element:'arcane', dmg:12, once:true},
  tide: {name:'Umbral Tide', element:'water', dmg:12, ground:true},
  meteors: {name:'Starfall', element:'fire', dmg:13},
  nova: {name:'Eclipse Nova', element:'shadow', dmg:15},
  // the Frost Titan
  breath: {name:'Rime Breath', element:'ice', dmg:11, status:'freeze'},
  icefall: {name:'Icefall', element:'ice', dmg:12, once:true},
  glacier: {name:'Glacier Heave', element:'earth', dmg:10, minor:7, ground:true},
  // the Void Serpent
  collapse: {name:'Event Horizon', element:'shadow', dmg:13, push:-130},
  fangs: {name:"Serpent's Fangs", element:'arcane', dmg:12, once:true},
  gaze: {name:'Abyssal Gaze', element:'shadow', dmg:16, once:true},
  // the Plague Colossus
  miasma: {name:'Miasma', element:'poison', dmg:3, ticks:3, status:'poison'},
  burst: {name:'Corpse Burst', element:'poison', dmg:13},
  spew: {name:'Bile Spew', element:'water', dmg:11, once:true},
};

/**
 * The summoned. attack: bite (a blow at arm's length), dash (a charge through the target, hurting whoever it crosses),
 * bolt (a straight missile that strikes the first fighter in its way), lob (a glob thrown at a marked spot), pulse (a
 * ring around itself), drain (a bite that heals the biter). range: how near it must be to attack (for bite, dash and
 * drain: how far from its striking place); cadence: seconds between attacks; windup: the warning before each one;
 * swap: attacks on one faction before it turns on the other; cy: the height of its middle (the fliers hover).
 */
export const MINIONS = {
  regent: [
    {kind:'sunlance', name:'Sun Lancer', attack:'dash', hp:20, speed:46, range:13, cadence:2.9, windup:.4, dmg:5, swap:2, cy:-12},
    {kind:'drone', name:'Orrery Drone', attack:'bolt', hp:16, speed:34, range:64, cadence:3.4, windup:.35, dmg:4, swap:2, cy:-36},
    {kind:'warden', name:'Gear Warden', attack:'bite', hp:34, speed:26, range:11, cadence:3.1, windup:.45, dmg:6, swap:2, cy:-13, physical:.35},
    {kind:'censer', name:'Chime Censer', attack:'pulse', hp:22, speed:30, range:26, cadence:4.2, windup:.5, dmg:5, swap:2, cy:-24},
  ],
  moth: [
    {kind:'mothling', name:'Mothling', attack:'bite', hp:14, speed:58, range:9, cadence:1.9, windup:.3, dmg:3, swap:3, cy:-26},
    {kind:'leech', name:'Star Leech', attack:'drain', hp:26, speed:36, range:10, cadence:2.5, windup:.4, dmg:4, swap:2, cy:-8},
    {kind:'weaver', name:'Silk Weaver', attack:'lob', hp:20, speed:28, range:70, cadence:3.8, windup:.4, dmg:5, swap:2, cy:-40},
    {kind:'puff', name:'Spore Puff', attack:'pulse', hp:18, speed:32, range:22, cadence:4.6, windup:.45, dmg:2, swap:2, cy:-10, status:'poison'},
  ],
  frost: [
    {kind:'rimewolf', name:'Rime Wolf', attack:'dash', hp:18, speed:52, range:14, cadence:2.6, windup:.35, dmg:4, swap:2, cy:-9},
    {kind:'sentinel', name:'Shard Sentinel', attack:'bolt', hp:17, speed:30, range:60, cadence:3.6, windup:.4, dmg:5, swap:2, cy:-34},
    {kind:'brute', name:'Frost Brute', attack:'bite', hp:36, speed:27, range:11, cadence:3.3, windup:.5, dmg:7, swap:2, cy:-14, physical:.3},
    {kind:'snowwisp', name:'Snow Wisp', attack:'pulse', hp:15, speed:34, range:24, cadence:4.8, windup:.5, dmg:3, swap:2, cy:-22, status:'freeze'},
  ],
  serpent: [
    {kind:'voidling', name:'Voidling', attack:'drain', hp:22, speed:40, range:10, cadence:2.3, windup:.35, dmg:4, swap:2, cy:-9},
    {kind:'gazer', name:'Rift Gazer', attack:'bolt', hp:14, speed:36, range:68, cadence:3.1, windup:.3, dmg:4, swap:3, cy:-38},
    {kind:'hatchling', name:'Coil Hatchling', attack:'dash', hp:24, speed:44, range:13, cadence:3.2, windup:.45, dmg:6, swap:2, cy:-7},
    {kind:'nullmote', name:'Null Mote', attack:'pulse', hp:16, speed:28, range:25, cadence:5, windup:.55, dmg:3, swap:2, cy:-28, status:'curse'},
  ],
  plague: [
    {kind:'rat', name:'Plague Rat', attack:'bite', hp:12, speed:62, range:9, cadence:1.7, windup:.25, dmg:2, swap:3, cy:-5},
    {kind:'bloatfly', name:'Bloat Fly', attack:'lob', hp:18, speed:32, range:66, cadence:3.5, windup:.4, dmg:5, swap:2, cy:-36},
    {kind:'shambler', name:'Rot Shambler', attack:'drain', hp:32, speed:26, range:11, cadence:2.9, windup:.5, dmg:5, swap:2, cy:-13},
    {kind:'crow', name:'Carrion Crow', attack:'dash', hp:15, speed:50, range:16, cadence:3, windup:.4, dmg:4, swap:2, cy:-30},
  ],
};
const GLOW = {pillars:'#ffe9a0', prism:'#fff0c2'};
/** What a status left by a spell or a minion's ring counts as when it lands. */
const STATUS_ELEMENT = {poison:'poison', freeze:'ice', curse:'shadow'};
const STATUS_HUE = {poison:'#a8e04a', freeze:'#c8f0ff', curse:'#c684ff'};

const living = f => f && !f.dead && f.state !== 'spawn';
const neutral = (name, cy) => ({side:'rift', cls:{name, cy, top:cy - 10}, x:0, dead:false, statuses:[]});
/** Which boss theme the band should be playing for this encounter (false: the duel score). */
export const themeOf = rift => (rift && rift.phase !== 'exit' ? rift.boss.kind : false);

export class Rift {
  /** last: the sovereign sealed away before this one (never sent twice running); kind: the one to send (default: any other). */
  constructor(w, last, kind = null) {
    const spec = LORDS.find(b => b.kind === kind) ?? w.rng.pick(LORDS.filter(b => b.kind !== last));
    this.boss = {...neutral(spec.name, -28), ...spec, hp:spec.maxHp};
    this.phase = 'entry'; this.age = 0; this.time = 0;
    this.shots = []; this.minions = []; this.bolts = []; this.turn = {hero:0, horde:0};
    this.volleyIn = 1; this.summonIn = 6; this.sigilIn = 9; this.sigil = null;
    this.summoned = 0; this.casts = 0;
    this.resize(w.view);
  }
  resize(view) {
    this.height = clamp(view.feet - Math.max(29,(view.riftInset ?? 0)+9),48,148);
    this.half = view.half; this.sky = view.feet; this.edge = Math.max(40, view.half - 14);
  }
  get entry() { return this.phase === 'entry' ? clamp(this.age / ENTRY) : 1; }
  get veil() { return this.phase === 'exit' ? clamp(1 - this.age / EXIT) : clamp(this.entry * 2); }
  /** Below half strength the sovereign casts sooner and its spells grow. */
  get enraged() { return this.boss.hp <= this.boss.maxHp * .5; }
  target(f) {
    // Both focus the lord; every third move turns on a minion that is their business: one hunting them (first choice)
    // or one on their own half of the arena. A minion busy with the other faction across the hall is left to them.
    if (++this.turn[f.side] % 3 !== 0) return this.boss;
    let best = null, score = Infinity;
    for (const m of this.minions) {
      const hunting = m.prey === f.side;
      if (!hunting && m.x * f.px < 0) continue;
      const s = Math.abs(m.x - f.px) - (hunting ? 1000 : 0);
      if (s < score) { score = s; best = m; }
    }
    return best ?? this.boss;
  }
  hit(w, target, raw, element) {
    if (this.phase !== 'fight' || target.dead) return 0;
    const resistance = element === 'phys' ? target.physical : target.magical;
    const dmg = Math.min(target.hp, Math.max(1, Math.round(raw * (1 - (resistance ?? 0)))));
    target.hp -= dmg; target.flash = .12; w.text(target, '-' + dmg, null);
    if (target.hp === 0) {
      target.dead = true;
      if (target !== this.boss) {
        this.minions.splice(this.minions.indexOf(target), 1);
        // it bursts where it stood, and says so
        w.addFx('spawn/poof', target.x, target.cls.cy + 8, {});
        w.debris.light(target.x, target.cls.cy, 26, this.boss.hue, .5, .35);
        w.emit('voice', {side:'rift', cls:target.kind, x:target.x, dying:true});
      } else {
        this.phase = 'exit'; this.age = 0; this.sigil = null;
        this.shots.length = this.minions.length = this.bolts.length = 0; w.endAction();
        // the land moves on while the arena still hides all of it (the veil is whole at this moment): the lifting
        // veil then shows another battlefield. This is the only change of battlefield there is; a death makes none.
        w.rotate(null, true);
        w.stats.bosses++; w.emit('riftClosed', {kind:target.kind});
      }
    }
    return dmg;
  }
  hurt(w, f, raw, source, element, push = 44) {
    if (!living(f)) return 0;
    const dmg = Math.min(raw, f.hp);
    w.damage(f, dmg, {push}); w.stats.hits++;
    w.emit('hit', {side:f.side, dmg, move:source, element, x:f.px, y:f.py + f.cls.cy});
    return dmg;
  }

  // ---------------------------------------------------------------- seekers
  launch(f) {
    if (this.shots.length >= CAPS.shots) return;
    const dir = Math.sign(f.px) || 1, [launch, speed] = this.boss.seeker;
    this.shots.push({target:f, x:dir * 12, y:-this.height * .62, vx:dir * launch, vy:-36, speed, life:5, trail:[], sample:0});
  }
  fly(w, dt) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const q = this.shots[i], f = q.target;
      if (!living(f) || (q.life -= dt) <= 0) { this.shots.splice(i,1); continue; }
      const dx = f.px - q.x, dy = f.py + f.cls.cy - q.y, dist = Math.hypot(dx, dy);
      if (dist <= 5) { this.shots.splice(i,1); this.hurt(w,f,9,'rift-seeker',this.boss.seeker[2]); continue; }
      const steer = Math.min(1, dt * 5);
      q.vx += (q.speed * dx / dist - q.vx) * steer; q.vy += (q.speed * dy / dist - q.vy) * steer;
      if ((q.sample -= dt) <= 0) {
        q.sample = .055; q.trail.push([q.x,q.y]); if (q.trail.length > 8) q.trail.shift();
      }
      q.x += q.vx * dt; q.y += q.vy * dt;
    }
  }

  // ---------------------------------------------------------------- minions
  /** Bring one minion of a kind onto the field, hunting `prey` ('hero' or 'horde') first. Null when the field is full. */
  spawnMinion(w, kind, prey = 'hero') {
    const spec = [...MINIONS[this.boss.kind], ...Object.values(MINIONS).flat()].find(m => m.kind === kind);
    if (!spec || this.minions.length >= CAPS.minions) return null;
    const m = {...neutral(spec.name, spec.cy), ...spec, x:prey === 'hero' ? -12 : 12, face:prey === 'hero' ? -1 : 1, prey, maxHp:spec.hp,
      age:0, cool:.3, wind:0, strikes:0, dash:null, pulse:0, flash:0, aim:0};
    this.minions.push(m);
    return m;
  }
  /** A wave: one new minion for each flank, the roster taken in turn so that every kind gets its day. */
  summon(w) {
    const roster = MINIONS[this.boss.kind];
    let first = null;
    for (const flank of ['hero','horde']) {
      if (this.minions.length >= CAPS.minions) break;
      const m = this.spawnMinion(w, roster[this.summoned++ % roster.length].kind, flank);
      first ??= m;
    }
    if (first) w.emit('voice', {side:'rift', cls:first.kind, x:first.x});
  }
  /** Minions and their missiles: one fixed step. */
  march(w, dt) {
    const edge = this.edge + 8;
    for (const m of [...this.minions]) {
      m.age += dt;
      if (m.flash > 0) m.flash -= dt;
      if (m.pulse > 0) m.pulse -= dt;
      if (m.age < RISE) continue;
      const other = m.prey === 'hero' ? 'horde' : 'hero';
      const f = living(w.fighters[m.prey]) ? w.fighters[m.prey] : living(w.fighters[other]) ? w.fighters[other] : null;
      if (m.dash) { this.charge(w, m, dt, edge); continue; }
      if (m.wind > 0) {
        // committed: it holds its ground and shows what is coming
        if ((m.wind -= dt) <= 0) { m.wind = 0; this.strike(w, m, f); }
        continue;
      }
      m.cool -= dt;
      if (!f) continue;
      const far = m.attack === 'bolt' || m.attack === 'lob', ring = m.attack === 'pulse';
      // Stand at striking distance on the centre side of the prey rather than vanishing inside its sprite.
      const goal = clamp(f.px + f.dir * (far ? m.range * .8 : ring ? m.range * .45 : f.cls.half + 5), -edge, edge), dx = goal - m.x;
      m.x += clamp(dx, -m.speed * dt, m.speed * dt);
      if (Math.abs(f.px - m.x) > 1) m.face = Math.sign(f.px - m.x);
      const near = far || ring ? Math.abs(f.px - m.x) <= m.range * (ring ? .8 : 1) : Math.abs(goal - m.x) <= m.range;
      if (near && m.cool <= 0 && (!far || this.bolts.length < CAPS.bolts)) { m.wind = m.windup; m.aim = f.px; }
    }
    this.missiles(w, dt);
  }
  /** The wind-up is over: the attack happens now, against whoever is really there. */
  strike(w, m, f) {
    const source = 'rift-' + m.kind;
    m.cool = m.cadence; m.strikes++;
    switch (m.attack) {
      case 'bite': case 'drain': {
        // the prey may have stepped away during the wind-up: then the bite closes on air
        if (living(f) && Math.abs(f.px + f.dir * (f.cls.half + 5) - m.x) <= m.range + 6) {
          const took = this.hurt(w, f, m.dmg, source, 'phys');
          if (m.attack === 'drain') m.hp = Math.min(m.maxHp, m.hp + took);
        }
        break;
      }
      case 'dash': {
        const dir = living(f) ? Math.sign(f.px - m.x) || m.face : m.face;
        m.dash = {to:clamp((living(f) ? f.px : m.x) + dir * 30, -this.edge - 8, this.edge + 8), hit:[]};
        m.face = dir;
        break;
      }
      case 'bolt': case 'lob': {
        if (!living(f) || this.bolts.length >= CAPS.bolts) break;
        if (m.attack === 'bolt') {
          const dx = f.px - m.x, dy = f.py + f.cls.cy - m.cls.cy, d = Math.hypot(dx, dy) || 1;
          this.bolts.push({kind:'bolt', x:m.x, y:m.cls.cy, vx:112 * dx / d, vy:112 * dy / d, life:1.5, dmg:m.dmg, from:m.kind});
        } else this.bolts.push({kind:'lob', x:m.x, y:m.cls.cy, x0:m.x, y0:m.cls.cy, tx:clamp(f.px, -this.edge, this.edge), t:0, T:.95, radius:12, dmg:m.dmg, from:m.kind});
        break;
      }
      case 'pulse': {
        m.pulse = .45;
        for (const g of w.both()) {
          if (!living(g) || Math.abs(g.px - m.x) > m.range) continue;
          this.hurt(w, g, m.dmg, source, STATUS_ELEMENT[m.status] ?? 'holy');
          if (m.status && !g.dead) w.addStatus(g, m.status);
        }
        w.debris.light(m.x, m.cls.cy, m.range * 1.4, STATUS_HUE[m.status] ?? '#ffe9a0', .45, .3);
        break;
      }
    }
    // having had its turn at one faction, it goes for the other
    const other = m.prey === 'hero' ? 'horde' : 'hero';
    if (m.strikes % m.swap === 0 && living(w.fighters[other])) m.prey = other;
  }
  charge(w, m, dt, edge) {
    const d = m.dash, from = m.x, step = Math.sign(d.to - m.x) * m.speed * 4.2 * dt;
    m.x = clamp(Math.abs(d.to - m.x) <= Math.abs(step) || !step ? d.to : m.x + step, -edge, edge);
    const lo = Math.min(from, m.x) - 5, hi = Math.max(from, m.x) + 5;
    for (const g of w.both()) {
      if (!living(g) || d.hit.includes(g.id) || g.px < lo || g.px > hi || g.py < -14) continue;
      d.hit.push(g.id); this.hurt(w, g, m.dmg, 'rift-' + m.kind, 'phys');
    }
    if (m.x === d.to || Math.abs(m.x) >= edge) m.dash = null;
  }
  missiles(w, dt) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      if (b.kind === 'lob') {
        b.t += dt;
        const u = clamp(b.t / b.T);
        b.x = b.x0 + (b.tx - b.x0) * u; b.y = b.y0 * (1 - u) - 120 * u * (1 - u);
        if (u < 1) continue;
        this.bolts.splice(i, 1);
        for (const g of w.both()) if (living(g) && Math.abs(g.px - b.tx) <= b.radius && g.py > -12) this.hurt(w, g, b.dmg, 'rift-' + b.from, 'poison');
        w.debris.light(b.tx, -4, 22, this.boss.hue, .4, .25);
        continue;
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      let spent = (b.life -= dt) <= 0 || Math.abs(b.x) > this.half + 12 || b.y > 4;
      // neutral: the first fighter it touches takes it, whichever side they fight for
      if (!spent) for (const g of w.both()) {
        if (!living(g) || Math.abs(g.px - b.x) > g.cls.half * .6 + 3 || b.y < g.py + g.cls.top - 2 || b.y > g.py + 2) continue;
        this.hurt(w, g, b.dmg, 'rift-' + b.from, 'arcane'); spent = true; break;
      }
      if (spent) this.bolts.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------- area spells
  /** Begin a spell: lay out where and when it will land. Nothing is hurt until a zone's moment comes. */
  cast(w, kind) {
    const spec = SPELLS[kind];
    if (!spec) return null;
    const R = w.rng, edge = this.edge, live = w.both().filter(living), zones = [], fury = this.enraged;
    const strongest = [...live].sort((a, b) => b.hp - a.hp)[0];
    const zone = (x, at, radius, extra) => { if (zones.length < CAPS.zones) zones.push({x, at, radius, fired:false, ...extra}); };
    const marks = live.map(f => clamp(f.px, -edge, edge));
    switch (kind) {
      case 'quake':
        // the whole floor at once; below half strength the ground settles with an aftershock
        zone(0, 1.3, this.half + 24);
        if (fury) zone(0, 2.2, this.half + 24, {minor:true});
        break;
      case 'pillars': {
        // a pillar under each ally, then echoes marching away from the marks
        const at = marks.length ? marks : [-edge * .5, edge * .5];
        for (const x of at) zone(x, 1.2, 17);
        for (const x of at) zone(clamp(x + (Math.sign(x) || 1) * 34, -edge, edge), 1.6, 17, {echo:true});
        if (fury) for (const x of at) zone(x - (Math.sign(x) || 1) * 34, 1.6, 17, {echo:true});
        break;
      }
      case 'prism': {
        // a lance of light walked across the hall, from one side one time and the other the next
        const n = 6, wide = 2 * (edge + 8) / n, dir = this.casts % 2 ? -1 : 1;
        for (let i = 0; i < n; i++) zone(dir * (-(edge + 8) + (i + .5) * wide), 1 + i * .17, wide / 2 + 2);
        break;
      }
      case 'tide': {
        // a low wave from the gate outward: the near band, then the far one
        const inner = Math.min(74, edge * .55);
        zone(0, 1.15, inner);
        zone(0, 1.6, edge + 22, {inner});
        break;
      }
      case 'meteors': {
        // one for each ally where they stand, the rest scattered: no two close enough to share a crater
        const n = fury ? 6 : 5, radius = 17, xs = [], free = x => xs.every(o => Math.abs(o - x) > radius * 1.7);
        for (const x of marks) if (free(x)) xs.push(x);
        for (let tries = 0; xs.length < n && tries < 40; tries++) { const x = Math.round(R.range(-edge, edge)); if (free(x)) xs.push(x); }
        for (let x = -edge; xs.length < n && x <= edge; x += 6) if (free(x)) xs.push(x);
        xs.forEach((x, i) => zone(x, 1 + i * .3, radius, {dir:i % 2 ? -1 : 1}));
        break;
      }
      case 'nova': {
        // a dark star hung over each flank: the first over whoever has the most left to lose
        const first = [...live].sort((a, b) => b.hp - a.hp)[0], side = first ? Math.sign(first.px) || 1 : 1;
        const place = s => { const f = live.find(g => (Math.sign(g.px) || 1) === s); return f ? clamp(f.px, -edge, edge) || s * 20 : s * edge * .55; };
        zone(place(side), 1.35, 36);
        zone(place(-side), 2, 36);
        break;
      }
      // ---- the Frost Titan
      case 'breath': {
        // a freezing breath over one whole flank: that of whoever has the most left to lose (else turn about)
        const side = strongest ? Math.sign(strongest.px) || 1 : this.casts % 2 ? -1 : 1, wide = edge / 2 + 6;
        zone(side * edge / 2, 1.25, wide);
        if (fury) zone(-side * edge / 2, 1.95, wide);
        break;
      }
      case 'icefall': {
        // the vault sheds its ice from both walls inward: three mirrored rows, the outermost first
        const wide = edge / 3, gap = fury ? .28 : .35;
        for (let i = 2; i >= 0; i--) for (const d of [-1, 1]) zone(d * (i + .5) * wide, 1 + (2 - i) * gap, wide / 2 + 2);
        break;
      }
      case 'glacier': {
        // the floor heaves under each ally, and again in the same place; a third time when the titan is failing
        const at = marks.length ? marks : [-edge * .5, edge * .5];
        for (const x of at) zone(x, 1.15, 15);
        for (const x of at) zone(x, 1.75, 15, {minor:true});
        if (fury) for (const x of at) zone(x, 2.35, 15, {minor:true});
        break;
      }
      // ---- the Void Serpent
      case 'collapse': {
        // the rim of the hall falls into the void, then its heart (the heart is listed first: it is the one that can be stood in)
        const inner = Math.min(74, edge * .55);
        zone(0, fury ? 1.65 : 1.8, inner);
        zone(0, 1.2, edge + 22, {inner});
        break;
      }
      case 'fangs': {
        // six bays across the hall: every other one is bitten, then the ones between
        const n = 6, wide = 2 * (edge + 8) / n, flip = this.casts % 2;
        for (let i = 0; i < n; i++) zone(-(edge + 8) + (i + .5) * wide, 1.1 + (i % 2 === flip ? 0 : fury ? .45 : .55), wide / 2 + 2);
        zones.sort((a, b) => a.at - b.at);
        break;
      }
      case 'gaze': {
        // an eye opens on each ally and follows them until LOCK seconds before it lashes
        if (live.length) for (const f of live) zone(clamp(f.px, -edge, edge), 1.5, fury ? 18 : 14, {track:f.id});
        else for (const d of [-1, 1]) zone(d * edge * .5, 1.5, 14);
        break;
      }
      // ---- the Plague Colossus
      case 'miasma': {
        // a cloud settles over each flank and hangs there, biting whoever stays in it
        const at = marks.length === 2 ? marks : [-edge * .5, edge * .5].map(x => marks.find(m => m * x > 0) ?? x);
        for (let k = 0; k < spec.ticks; k++) for (const x of at) zone(x, 1.2 + k * .7, fury ? 28 : 24, {tick:k});
        break;
      }
      case 'burst': {
        // a mound swells under each ally; and the colossus spends its own: the two oldest minions swell where they walk
        const at = marks.length ? marks : [-edge * .5, edge * .5];
        for (const x of at) zone(x, 1.3, 16);
        for (const m of this.minions.filter(m => m.age >= RISE && !m.dead).slice(0, 2)) zone(m.x, 1.5, fury ? 24 : 20, {host:m});
        break;
      }
      case 'spew': {
        // bile from the dais outward along one flank (that of whoever has most left), then the head turns
        const side = strongest ? Math.sign(strongest.px) || 1 : this.casts % 2 ? -1 : 1, wide = (edge + 8) / 3, gap = fury ? .16 : .2;
        for (const [d, t0] of [[side, 1], [-side, 1.75]]) for (let i = 0; i < 3; i++) zone(d * (i + .5) * wide, t0 + i * gap, wide / 2 + 2, {dir:d});
        break;
      }
    }
    this.casts++;
    this.sigil = {kind, name:spec.name, element:spec.element, age:0, zones, end:Math.max(...zones.map(z => z.at)) + .7, struck:spec.once ? [] : null};
    w.emit('move', {side:'rift', move:'rift-' + kind, name:spec.name, element:spec.element, kind:'spell', cls:this.boss.kind});
    // the ground murmurs while a quake gathers
    if (kind === 'quake') w.addShake(1, 1.25, true);
    return this.sigil;
  }
  /** Advance the spell in the air by dt: zones whose moment has come land, on whoever is in them right now. */
  resolveSpell(w, dt) {
    const s = this.sigil;
    if (!s) return;
    s.age += dt;
    for (const z of s.zones) {
      if (z.fired) continue;
      // a footprint that travels: with the minion that carries it, or with the ally it watches until it locks
      if (z.host) { if (z.host.dead) { z.fired = z.dud = true; continue; } z.x = z.host.x; }
      else if (z.track && s.age < z.at - LOCK) { const f = w.both().find(g => g.id === z.track); if (living(f)) z.x = clamp(f.px, -this.edge, this.edge); }
      if (s.age < z.at) continue;
      z.fired = true;
      this.land(w, s, z);
      if (this.sigil !== s) return;
    }
    if (s.age >= s.end) this.sigil = null;
  }
  land(w, s, z) {
    const spec = SPELLS[s.kind], source = 'rift-' + s.kind;
    for (const f of w.both()) {
      if (!living(f)) continue;
      const d = Math.abs(f.px - z.x);
      if (d > z.radius || (z.inner !== undefined && d <= z.inner)) continue;
      if (spec.ground && f.py < -8) continue;
      if (s.struck) { if (s.struck.includes(f.id)) continue; s.struck.push(f.id); }
      this.hurt(w, f, z.minor ? spec.minor : spec.dmg, source, spec.element, spec.push);
      if (spec.status && !f.dead) w.addStatus(f, spec.status);
    }
    // what the blow does to the world around it
    const R = w.rng;
    switch (s.kind) {
      case 'quake': {
        const k = z.minor ? .5 : 1;
        w.addShake(z.minor ? 3 : 5, z.minor ? .6 : 1.2, true);
        w.blast({x:0, y:0, r:z.radius, p:26 * k, kind:'earth', props:false, scar:false});
        w.jolt(190 * k);
        for (let i = 0; i < 16; i++) w.debris.spawn(P.DUST, R.range(-this.half, this.half), 1, R.range(-30, 30), -R.range(30, 90) * k, R.range(.6, 1.3), '#b8a890', R.range(3, 7));
        w.emit('thunder', {strikes:0, quake:true});
        break;
      }
      case 'meteors':
        w.addShake(2, .2, true);
        w.blast({x:z.x, y:-2, r:z.radius + 10, p:24, kind:'fire', props:false});
        break;
      case 'nova':
        w.addShake(2, .25, true);
        w.blast({x:z.x, y:-12, r:z.radius, p:16, kind:'dark', props:false});
        break;
      case 'tide':
        w.blast({x:0, y:0, r:z.radius, p:9, kind:'water', props:false});
        break;
      case 'pillars':
        if (!z.echo) w.addShake(1.5, .15, true);
        w.debris.light(z.x, -30, 44, GLOW.pillars, .55, .4);
        for (let i = 0; i < 4; i++) w.debris.spawn(P.DUST, z.x + R.range(-10, 10), 1, R.range(-40, 40), -R.range(20, 60), R.range(.4, .9), '#e6d2aa', R.range(2, 5));
        break;
      case 'prism':
        w.debris.light(z.x, -8, 30, GLOW.prism, .5, .25);
        break;
      case 'breath':
        w.blast({x:z.x, y:-4, r:z.radius, p:12, kind:'ice', props:false});
        for (let i = 0; i < 10; i++) w.debris.spawn(P.DUST, z.x + R.range(-z.radius, z.radius), -R.range(2, 30), R.range(-20, 20) + Math.sign(z.x) * 50, -R.range(4, 26), R.range(.5, 1.1), '#e8f8ff', R.range(3, 6));
        break;
      case 'icefall':
        if (z.x < 0) w.addShake(1.5, .14, true);
        w.debris.light(z.x, -10, z.radius * 1.6, this.boss.hue, .5, .3);
        for (let i = 0; i < 4; i++) w.debris.spawn(P.GRIT, z.x + R.range(-z.radius, z.radius) * .7, -2, R.range(-70, 70), -R.range(60, 170), R.range(.6, 1.1), R.chance(.5) ? '#e8f8ff' : '#9bdcff', R.chance(.4) ? 2 : 1);
        break;
      case 'glacier':
        if (!z.minor) w.addShake(2, .18, true);
        w.blast({x:z.x, y:0, r:z.radius + 6, p:z.minor ? 9 : 14, kind:'ice', props:false});
        break;
      case 'collapse':
        w.addShake(z.inner === undefined ? 2.5 : 1.5, .22, true);
        w.blast({x:0, y:-8, r:z.radius, p:14, kind:'dark', pull:true, props:false, scar:false});
        break;
      case 'fangs':
        w.debris.light(z.x, -12, z.radius * 1.5, this.boss.hue, .5, .28);
        for (let i = 0; i < 3; i++) w.debris.spawn(P.DUST, z.x + R.range(-z.radius, z.radius) * .6, 0, R.range(-30, 30), -R.range(20, 60), R.range(.4, .8), '#6a3a9a', R.range(2, 5));
        break;
      case 'gaze':
        w.addShake(1.5, .12, true);
        w.blast({x:z.x, y:-14, r:z.radius + 4, p:12, kind:'arcane', props:false, scar:false});
        break;
      case 'miasma':
        w.debris.light(z.x, -18, z.radius * 1.5, this.boss.hue, .32, .4);
        for (let i = 0; i < 3; i++) w.debris.spawn(P.DUST, z.x + R.range(-z.radius, z.radius), -R.range(4, 30), R.range(-14, 14), -R.range(4, 18), R.range(.7, 1.3), '#8fae3a', R.range(4, 7));
        break;
      case 'burst': {
        const m = z.host;
        if (m) {
          // the minion is spent: it bursts where it stands
          m.dead = true; m.hp = 0;
          const i = this.minions.indexOf(m); if (i >= 0) this.minions.splice(i, 1);
          w.addFx('spawn/poof', m.x, m.cls.cy + 8, {});
          w.emit('voice', {side:'rift', cls:m.kind, x:m.x, dying:true});
        }
        w.addShake(2, .2, true);
        w.blast({x:z.x, y:m ? m.cls.cy : -2, r:z.radius + 8, p:m ? 22 : 16, kind:'acid', props:false});
        break;
      }
      case 'spew':
        if (Math.abs(z.x) > this.edge * .6) w.blast({x:z.x, y:0, r:z.radius, p:12, kind:'acid', props:false});
        else w.debris.light(z.x, -6, z.radius * 1.5, this.boss.hue, .45, .3);
        for (let i = 0; i < 3; i++) w.debris.spawn(P.GRIT, z.x + R.range(-z.radius, z.radius) * .6, -1, (z.dir ?? 1) * R.range(20, 110), -R.range(40, 130), R.range(.5, 1), R.chance(.5) ? '#a8e04a' : '#6a8a2a', 1);
        break;
    }
  }

  step(w, dt) {
    this.age += dt; this.time += dt;
    if (this.phase === 'entry') {
      if (this.entry === 1) { this.phase = 'fight'; this.age = 0; }
      return;
    }
    if (this.phase === 'exit') {
      if (this.age >= EXIT) { w.rift = null; w.setView(w.view.w,w.view.h); }
      return;
    }
    if ((this.volleyIn -= dt) <= 0) {
      this.volleyIn = this.boss.volley;
      for (const f of w.both()) if (living(f)) this.launch(f);
    }
    if ((this.summonIn -= dt) <= 0) { this.summonIn = 17; this.summon(w); }
    this.sigilIn -= dt;
    if (this.sigilIn <= 0 && !this.sigil) {
      this.sigilIn = this.enraged ? 9.5 : 11.5;
      this.cast(w, this.boss.spells[this.casts % this.boss.spells.length]);
    }
    this.resolveSpell(w, dt);
    this.fly(w,dt); this.march(w,dt);
  }
}
