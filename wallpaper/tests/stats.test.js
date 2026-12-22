import test from 'node:test';
import assert from 'node:assert/strict';
import { World, STEP } from '../js/engine/world.js';
import { readStats, formatDuration, formatCount } from '../js/ui/stats.js';

/** Run a real world, counting its events as the app's frame loop sees them (drained every step). */
function battle(seed, steps, settings = { speed: 4 }) {
  const w = new World({ seed, settings }), seen = {};
  let kingDeaths = 0, boltsFromSky = 0, kingArrivals = 0;
  for (let i = 0; i < steps; i++) {
    w.advance(STEP);
    for (const e of w.drain()) {
      seen[e.type] = (seen[e.type] ?? 0) + 1;
      if (e.type === 'death' && e.tier === 'king') kingDeaths++;
      if (e.type === 'thunder' && e.strikes) boltsFromSky++;
      if (e.type === 'spawn' && e.tier === 'king') kingArrivals++;
    }
  }
  return { w, seen, kingDeaths, boltsFromSky, kingArrivals };
}
const n = (v) => v ?? 0;

test('every counter means what the overlay says it means', () => {
  let totals = { deaths: 0, crits: 0, blasts: 0, breaks: 0, blocks: 0, dodges: 0 };
  for (const seed of [5, 42, 1234]) {
    const { w, seen, kingDeaths, boltsFromSky, kingArrivals } = battle(seed, 40000, { speed: 4, weatherMode: seed === 5 ? 'storm' : 'auto' });
    const s = w.stats;
    // defeats: one per fighter that died, split by side
    assert.equal(s.heroFalls + s.hordeFalls, n(seen.death), 'falls are deaths');
    assert.equal(s.kings, kingDeaths);
    assert.ok(s.kings <= s.hordeFalls);
    // blows: every landed blow is a hit or a crit event; crits are the crit events
    assert.equal(s.hits, n(seen.hit) + n(seen.crit), 'hits are landed blows');
    assert.equal(s.crits, n(seen.crit));
    assert.equal(s.blocks, n(seen.block));
    assert.equal(s.dodges, n(seen.miss));
    assert.equal(s.blasts, n(seen.blast), 'blasts are explosions');
    assert.equal(s.propsBroken, n(seen.break), 'broken props are break events');
    assert.equal(s.rotations, n(seen.rotate));
    // bolts: every storm strike, plus the two that greet each demon king
    assert.equal(s.bolts, boltsFromSky + 2 * kingArrivals);
    // spawns: everyone who ever took the field is either still on it or has fallen
    assert.equal(s.spawns, s.heroFalls + s.hordeFalls + w.both().length);
    assert.ok(s.propsRegrown <= s.propsBroken);
    for (const v of Object.values(s)) assert.ok(Number.isInteger(v) && v >= 0);
    totals = { deaths: totals.deaths + n(seen.death), crits: totals.crits + s.crits, blasts: totals.blasts + s.blasts, breaks: totals.breaks + s.propsBroken, blocks: totals.blocks + s.blocks, dodges: totals.dodges + s.dodges };
  }
  for (const [k, v] of Object.entries(totals)) assert.ok(v > 0, `the sample battles never produced any ${k}`);
});

test('the overlay shows the world\'s own numbers and nothing else', () => {
  const { w } = battle(42, 30000);
  const v = readStats(w), s = w.stats;
  assert.equal(v.duration, w.clock);
  assert.equal(v.battleTime, w.battleTime);
  for (const k of ['heroFalls', 'hordeFalls', 'kings', 'spawns', 'hits', 'crits', 'blocks', 'dodges', 'blasts', 'bolts', 'propsBroken', 'propsRegrown', 'rotations']) assert.equal(v[k], s[k], k);
  assert.equal(v.fallenShare, s.heroFalls / (s.heroFalls + s.hordeFalls));
  const row = Object.fromEntries(v.rows.map((r) => [r.id, r]));
  assert.equal(row.duration.value, formatDuration(w.clock));
  assert.equal(row.spawns.value, formatCount(s.spawns));
  assert.equal(row.hits.value, formatCount(s.hits));
  assert.equal(row.hits.note, `${formatCount(s.crits)} crit`);
  assert.equal(row.defence.value, `${s.blocks} / ${s.dodges}`);
  assert.equal(row.blasts.value, formatCount(s.blasts));
  assert.equal(row.props.value, formatCount(s.propsBroken));
  assert.equal(row.rotations.value, formatCount(s.rotations));
  assert.equal(row.kings.show, s.kings > 0);
  // every row has a label and a value, and ids are unique
  assert.equal(new Set(v.rows.map((r) => r.id)).size, v.rows.length);
  for (const r of v.rows) assert.ok(r.label && typeof r.value === 'string' && r.value.length);
  // the duel is whoever is really on the field
  assert.equal(v.duel.hero, w.fighters.hero?.cls.name ?? null);
  assert.equal(v.duel.horde, w.fighters.horde?.cls.name ?? null);
  // reading changes nothing
  const before = JSON.stringify(w.stats), clock = w.clock;
  readStats(w); readStats(w);
  assert.equal(JSON.stringify(w.stats), before);
  assert.equal(w.clock, clock);
});

test('a new world starts from zero, and a paused one stands still', () => {
  const w = new World({ seed: 9 });
  let v = readStats(w);
  assert.equal(v.duration, 0);
  assert.deepEqual([v.heroFalls, v.hordeFalls, v.hits, v.blasts, v.propsBroken, v.rotations, v.kings], [0, 0, 0, 0, 0, 0, 0]);
  assert.equal(v.spawns, 2, 'the two who open the battle');
  assert.equal(v.fallenShare, 0.5);
  assert.equal(v.rows.find((r) => r.id === 'duration').value, '0:00');
  assert.equal(v.rows.find((r) => r.id === 'kings').show, false);
  assert.equal(v.rows.find((r) => r.id === 'hits').note, '');
  for (let i = 0; i < 3000; i++) w.advance(STEP);
  w.paused = true;
  const a = readStats(w);
  assert.equal(a.paused, true);
  for (let i = 0; i < 600; i++) w.advance(STEP);
  const b = readStats(w);
  assert.deepEqual(b, a, 'nothing moves while paused, the clock included');
  w.paused = false;
  for (let i = 0; i < 600; i++) w.advance(STEP);
  assert.ok(readStats(w).duration > a.duration);
  assert.ok(Math.abs(readStats(w).duration - 3600 * STEP) < 1e-6, 'battle time is the time the world has actually run');
});

test('a fallen fighter leaves the duel line empty until the next arrives', () => {
  const w = new World({ seed: 20 });
  w.damage(w.fighters.hero, w.fighters.hero.hp);
  const v = readStats(w);
  assert.equal(v.duel.hero, null);
  assert.equal(v.duel.heroHp, 0);
  assert.equal(v.heroFalls, 1);
  assert.equal(v.fallenShare, 1);
  assert.ok(typeof v.duel.horde === 'string' && v.duel.hordeHp > 0 && v.duel.hordeHp <= 1);
});

test('numbers are formatted compactly and never grow without bound', () => {
  assert.deepEqual([0, 5, 59, 60, 61, 599, 3599, 3600, 3661, 86400 * 3 + 5].map(formatDuration), ['0:00', '0:05', '0:59', '1:00', '1:01', '9:59', '59:59', '1:00:00', '1:01:01', '72:00:05']);
  assert.deepEqual([NaN, -4, Infinity, undefined].map(formatDuration), ['0:00', '0:00', '0:00', '0:00']);
  assert.deepEqual([0, 7, 999, 1000, 12345, 99999, 100000, 999999, 1000000, 12345678, 2.5e9].map(formatCount), ['0', '7', '999', '1,000', '12,345', '99,999', '100K', '999K', '1M', '12.3M', '2.5B']);
  assert.deepEqual([NaN, -1, undefined, 3.9].map(formatCount), ['0', '0', '0', '3']);
  for (const big of [1e12, 1e15, Number.MAX_SAFE_INTEGER]) assert.ok(formatCount(big).length <= 12);
});
