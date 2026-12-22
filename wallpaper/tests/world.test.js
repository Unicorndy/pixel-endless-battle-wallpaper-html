import test from 'node:test';
import assert from 'node:assert/strict';
import { World, STEP, MAX_FRAME, MAX_STEPS } from '../js/engine/world.js';
import { LIMITS } from '../js/engine/physics.js';

function summary(w) {
  return {
    clock: w.clock, battleTime: w.battleTime, steps: w.steps,
    stats: { ...w.stats }, scene: [w.scene.id, w.scene.biome],
    fighters: Object.fromEntries(['hero', 'horde'].map(side => {
      const f = w.fighters[side];
      return [side, f && { id: f.id, name: f.cls.name, hp: f.hp, x: f.x, state: f.state }];
    })),
    census: w.census(), events: w.events.map(e => ({ ...e })),
  };
}

function runSteps(w, count) {
  for (let i = 0; i < count; i++) assert.equal(w.advance(STEP), 1);
}

test('same seed and inputs produce the same evolving world', () => {
  const a = new World({ seed: 42, settings: { speed: 4 } });
  const b = new World({ seed: 42, settings: { speed: 4 } });
  const c = new World({ seed: 43, settings: { speed: 4 } });
  for (let i = 0; i < 12; i++) {
    runSteps(a, 300); runSteps(b, 300); runSteps(c, 300);
    assert.deepEqual(summary(a), summary(b));
  }
  assert.notDeepEqual(summary(a), summary(c));
  assert.ok(a.stats.hits > 0, 'comparison includes actual combat');
});

test('invalid time is ignored and valid time uses bounded fixed steps', () => {
  const w = new World({ seed: 7 });
  const initial = summary(w);
  for (const dt of [0, -1, NaN, Infinity, -Infinity]) assert.equal(w.advance(dt), 0);
  assert.deepEqual(summary(w), initial);
  assert.equal(w.advance(STEP / 2), 0);
  assert.equal(w.advance(STEP / 2), 1);
  assert.equal(w.steps, 1);
  assert.equal(w.clock, STEP);
  assert.equal(w.advance(1e6), MAX_STEPS);
  assert.equal(w.steps, 1 + MAX_STEPS);
  assert.ok(w.acc < STEP);
  const other = new World({ seed: 7 });
  assert.equal(other.advance(MAX_FRAME), MAX_STEPS);
  assert.ok(other.acc < STEP);
});

test('pause preserves clocks, accumulator and world state; resume advances', () => {
  const w = new World({ seed: 11 });
  runSteps(w, 200);
  w.advance(STEP / 2);
  w.paused = true;
  const before = summary(w), acc = w.acc;
  assert.equal(w.advance(10), 0);
  assert.deepEqual(summary(w), before);
  assert.equal(w.acc, acc);
  w.paused = false;
  assert.equal(w.advance(STEP / 2), 1);
  assert.equal(w.steps, before.steps + 1);
});

test('lethal damage leads to replacement without rotating or resetting survivor health', () => {
  const w = new World({ seed: 20 });
  const fallen = w.fighters.hero, survivor = w.fighters.horde;
  survivor.hp -= 10;
  const survivorHp = survivor.hp, scene = w.scene.id;
  w.damage(fallen, fallen.hp);
  assert.equal(w.fighters.hero, null);
  assert.equal(w.stats.heroFalls, 1);
  assert.equal(w.pending.hero, true);
  runSteps(w, 180);
  assert.equal(w.stats.rotations, 0);
  assert.equal(w.scene.id, scene);
  assert.ok(w.fighters.hero);
  assert.notEqual(w.fighters.hero.id, fallen.id);
  assert.equal(w.pending.hero, false);
  assert.equal(w.fighters.horde, survivor);
  assert.equal(survivor.hp, survivorHp);
});

test('long-running combat continues to respawn and keeps capped state bounded', () => {
  const w = new World({ seed: 42, settings: { speed: 8 } });
  const capNames = ['particles', 'bits', 'lights', 'blazes', 'bodies', 'fx', 'decals', 'precip'];
  for (let i = 0; i < 36000; i++) {
    assert.equal(w.advance(STEP), 1);
    const c = w.census();
    for (const name of capNames) assert.ok(c[name] <= LIMITS[name], `${name}: ${c[name]} at step ${i}`);
    for (const side of ['hero', 'horde']) assert.ok(w.corpses[side].length <= LIMITS.corpsesPerSide);
    assert.ok(c.events <= 48);
    assert.ok(w.burningCount() <= LIMITS.burning);
    assert.ok(Number.isFinite(w.clock) && Number.isFinite(w.battleTime));
    for (const f of w.both()) {
      assert.ok(Number.isFinite(f.hp) && Number.isFinite(f.x) && Number.isFinite(f.y));
      assert.ok(f.hp >= 0 && f.hp <= f.maxHp);
    }
  }
  const falls = w.stats.heroFalls + w.stats.hordeFalls;
  assert.ok(w.stats.hits > 0);
  assert.ok(falls >= 3, `only ${falls} falls`);
  assert.ok(w.stats.rotations >= 3);
  assert.ok(w.stats.spawns >= falls, 'fallen fighters are replaced');
});
