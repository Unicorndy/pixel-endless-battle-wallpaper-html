// The effect registry: all 244 pixelfx effects are bundled, every one of them belongs to at least one event slot of
// the right category, and a slot's deck deals every effect it holds before any of them comes round again.
// Written before the registry existed. Reads the real src/fx tree: nothing here is a copy of the list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Rng } from '../../src/core/index.js';
import { FX, fx } from '../js/engine/fxlib.js';
import { ALL_IDS, CATEGORIES, EVENT_CATEGORIES, SLOTS, categoryOf, FxRegistry } from '../js/engine/fxregistry.js';

const root = resolve(import.meta.dirname, '../../src/fx');
const onDisk = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) =>
  readdirSync(resolve(root, d.name)).filter((f) => f.endsWith('.js') && !f.startsWith('_')).map((f) => `${d.name}/${f.slice(0, -3)}`)).sort();

test('all 244 pixelfx effects on disk are bundled into the game', () => {
  assert.equal(onDisk.length, 244);
  assert.deepEqual(Object.keys(FX).sort(), onDisk);
  assert.deepEqual([...ALL_IDS].sort(), onDisk);
  for (const id of onDisk) {
    const mod = fx(id);
    assert.ok(mod.meta && typeof mod.meta.name === 'string', id);
    assert.ok(typeof (mod.create ?? mod.draw) === 'function', `${id} can be drawn`);
  }
  assert.throws(() => fx('fire/no-such-effect'), /not bundled/);
  // 21 categories, and each effect is filed under the folder it lives in
  assert.equal(Object.keys(CATEGORIES).length, 21);
  assert.equal(Object.values(CATEGORIES).reduce((n, ids) => n + ids.length, 0), 244);
  for (const id of onDisk) assert.equal(categoryOf(id), id.split('/')[0]);
});

test('game events are mapped to effect categories the way the wallpaper promises', () => {
  const has = (event, ...cats) => { for (const c of cats) assert.ok(EVENT_CATEGORIES[event]?.includes(c), `${event} should draw on ${c}`); };
  has('attack', 'melee', 'moves');
  has('ranged', 'projectiles');
  has('hit', 'impacts'); has('block', 'impacts'); has('crit', 'impacts');
  has('bigHit', 'explosions'); has('death', 'explosions');
  has('cast', 'fire', 'ice', 'lightning', 'holy', 'arcane', 'shadow', 'nature');
  has('creature', 'critters');
  has('weather', 'weather');
  has('sparkle', 'pickups');
  has('status', 'status');
  has('sceneChange', 'transitions');
  has('hud', 'ui');
  // nothing is left out: the categories the request did not name (water, sci-fi, spawn & death) have events too
  const mapped = new Set(Object.values(EVENT_CATEGORIES).flat());
  for (const cat of Object.keys(CATEGORIES)) assert.ok(mapped.has(cat), `no event draws on ${cat}`);
  for (const cats of Object.values(EVENT_CATEGORIES)) for (const c of cats) assert.ok(CATEGORIES[c], `unknown category ${c}`);
});

test('every effect sits in at least one slot, and a slot only holds effects of its event\'s categories', () => {
  const seen = new Set();
  for (const [name, slot] of Object.entries(SLOTS)) {
    const ids = Object.keys(slot.entries);
    assert.ok(ids.length >= 1, `${name} is empty`);
    assert.ok(EVENT_CATEGORIES[slot.event], `${name} names an unknown event: ${slot.event}`);
    for (const id of ids) {
      assert.ok(FX[id], `${name} lists ${id}, which does not exist`);
      assert.ok(EVENT_CATEGORIES[slot.event].includes(categoryOf(id)), `${name} (${slot.event}) may not hold ${id}`);
      seen.add(id);
    }
  }
  assert.deepEqual(onDisk.filter((id) => !seen.has(id)), [], 'effects no event can ever choose');
  assert.equal(seen.size, 244);
});

test('a slot deals every effect it holds before any repeats, never the same twice running', () => {
  const reg = new FxRegistry(new Rng(9));
  for (const [name, slot] of Object.entries(SLOTS)) {
    const ids = Object.keys(slot.entries).sort(), n = ids.length;
    let last = null;
    for (let round = 0; round < 3; round++) {
      const dealt = [];
      for (let i = 0; i < n; i++) dealt.push(reg.pick(name));
      assert.deepEqual([...dealt].sort(), ids, `${name}, round ${round}`);
      if (n > 1) assert.notEqual(dealt[0], last, `${name} repeated across a reshuffle`);
      last = dealt[n - 1];
    }
  }
  // after that, everything has been used, and the registry can say so
  assert.deepEqual(reg.unused(), []);
  const c = reg.coverage();
  assert.equal(c.used, 244); assert.equal(c.total, 244);
  for (const [cat, ids] of Object.entries(CATEGORIES)) assert.deepEqual(c.byCategory[cat], { used: ids.length, total: ids.length });
  assert.equal(reg.pick('no-such-slot'), null);
});

test('the choice is random but repeatable: the same seed deals the same effects, another seed does not', () => {
  const deal = (seed) => { const r = new FxRegistry(new Rng(seed)); return Array.from({ length: 60 }, (_, i) => r.pick(i % 2 ? 'attack' : 'impact')); };
  assert.deepEqual(deal(5), deal(5));
  assert.notDeepEqual(deal(5), deal(6));
  // a fresh registry has used nothing
  const fresh = new FxRegistry(new Rng(1));
  assert.equal(fresh.coverage().used, 0);
  assert.equal(fresh.unused().length, 244);
});

test('a filtered pick skips what does not fit without throwing it away', () => {
  const reg = new FxRegistry(new Rng(3)), ids = Object.keys(SLOTS['death.blast'].entries);
  assert.ok(ids.length >= 4);
  const banned = new Set(ids.slice(0, 2));
  const got = [];
  for (let i = 0; i < ids.length - 2; i++) got.push(reg.pick('death.blast', (id) => !banned.has(id)));
  assert.deepEqual([...got].sort(), ids.slice(2).sort(), 'everything allowed was dealt first');
  // the two that were held back are still in the deck and come out next
  assert.deepEqual([reg.pick('death.blast'), reg.pick('death.blast')].sort(), [...banned].sort());
  // nothing fits: no pick, and nothing is counted
  assert.equal(reg.pick('death.blast', () => false), null);
});
