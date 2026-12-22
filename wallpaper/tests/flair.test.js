// The showcase layer ("flair"): what turns game events into registry picks and puts the chosen effect in the world.
// Written before it existed. Everything here runs the real World, the real Renderer and the real pixelfx effects.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { World, STEP } from '../js/engine/world.js';
import { Renderer } from '../js/render/renderer.js';
import { LIMITS } from '../js/engine/physics.js';
import { FX } from '../js/engine/fxlib.js';
import { SLOTS, CATEGORIES, categoryOf } from '../js/engine/fxregistry.js';
import { FLAIR_LIMITS } from '../js/engine/flair.js';

const run = (w, steps) => { for (let i = 0; i < steps; i++) w.advance(STEP); };
const extras = (w) => w.fx.filter((e) => e.extra);
// what the fight is, without what merely decorates it
const fight = (w) => ({
  clock: w.clock, battleTime: w.battleTime, stats: { ...w.stats }, scene: [w.scene.id, w.scene.biome], weather: w.env.weather,
  fighters: ['hero', 'horde'].map((s) => { const f = w.fighters[s]; return f && [f.id, f.cls.id, f.hp, f.x, f.state, f.statuses.map((x) => x.type).join()]; }),
  rift: w.rift && [w.rift.boss.kind, w.rift.boss.hp, w.rift.phase], events: w.events.map((e) => ({ ...e })),
  real: w.fx.filter((e) => !e.extra).length, bodies: w.bodies.list.length, corpses: [w.corpses.hero.length, w.corpses.horde.length],
});

test('the extra effects never change the fight: same seed, with and without them, is the same battle', () => {
  const a = new World({ seed: 77, settings: { speed: 4 } }), b = new World({ seed: 77, settings: { speed: 4, flair: false } });
  let most = 0;
  for (let i = 0; i < 30; i++) {
    run(a, 300); run(b, 300);
    assert.deepEqual(fight(a), fight(b), `after ${(i + 1) * 300} steps`);
    most = Math.max(most, extras(a).length + a.flair.screens.length);
    assert.equal(extras(b).length + b.flair.screens.length, 0, 'switched off, it adds nothing');
  }
  assert.ok(a.stats.hits > 20 && a.stats.heroFalls + a.stats.hordeFalls >= 2, 'the comparison covers real combat');
  assert.ok(most > 0 && a.flair.registry.coverage().used > 30, 'and the showcase really ran in one of them');
  assert.equal(b.flair.registry.coverage().used, 0);
});

test('a long battle draws on every category, uses most of the library, and stays inside its limits', () => {
  const w = new World({ seed: 42, settings: { speed: 8, weatherEvery: 15 } });
  for (let i = 0; i < 36000; i++) {
    w.advance(STEP);
    assert.ok(w.fx.length <= LIMITS.fx, `fx ${w.fx.length} at step ${i}`);
    if (i % 7 === 0) {
      assert.ok(extras(w).length <= FLAIR_LIMITS.extras, `extras ${extras(w).length} at step ${i}`);
      assert.ok(w.fx.filter((e) => e.ambient).length <= FLAIR_LIMITS.ambient);
      assert.ok(w.flair.screens.length <= FLAIR_LIMITS.screens);
      assert.ok(w.flair.movers.length <= FLAIR_LIMITS.extras && w.flair.jobs.length <= FLAIR_LIMITS.jobs);
    }
  }
  const c = w.flair.registry.coverage();
  for (const [cat, n] of Object.entries(c.byCategory)) assert.ok(n.used > 0, `nothing from ${cat} in ten minutes of battle`);
  assert.ok(c.used >= 200, `only ${c.used} of 244 effects appeared`);
});

test('every slot can put every one of its effects into the world, and the renderer draws them all', () => {
  const w = new World({ seed: 5, w: 320, h: 180, first: { hero: ['knight'], horde: ['orc'] } }), r = new Renderer(w);
  run(w, 200); // both fighters have arrived
  assert.equal(w.fighters.hero.state, 'idle'); assert.equal(w.fighters.horde.state, 'idle');
  let shown = 0;
  for (const [name, slot] of Object.entries(SLOTS)) {
    for (const id of Object.keys(slot.entries)) {
      w.fx = w.fx.filter((e) => !e.extra); w.flair.screens.length = 0; w.flair.movers.length = 0;
      const made = w.flair.play(name, id);
      assert.ok(made, `${name} could not place ${id}`);
      assert.equal(made.id, id);
      assert.ok(made.screen ? w.flair.screens.includes(made) : w.fx.includes(made), `${id} is in the world`);
      // a few steps of its life, drawn each time
      for (let k = 0; k < 3; k++) { w.flair.step(STEP * 6); w.flair.battle(STEP * 6); w.updateFx(STEP * 6); r.render(STEP * 6); }
      shown++;
    }
  }
  assert.ok(shown >= 244);
  assert.deepEqual(w.flair.registry.unused(), [], 'playing every slot through uses the whole library');
  assert.equal(w.flair.registry.coverage().used, 244);
  // and the picture is still a picture
  const pic = r.render(STEP);
  assert.equal(pic.rgba.length, pic.w * pic.h * 4);
  assert.ok(pic.rgba.some((v) => v > 0));
});

test('real events reach the registry: blows, blocks, deaths, arrivals and a change of battlefield', () => {
  const w = new World({ seed: 8, first: { hero: ['wizard'], horde: ['skeleton'] } });
  run(w, 200);
  const used = () => w.flair.registry.coverage().used, cats = () => new Set(extras(w).map((e) => categoryOf(e.id)));
  const hero = w.fighters.hero, horde = w.fighters.horde;
  let n = used();
  w.emit('hit', { side: 'horde', dmg: 9, element: 'fire', heavy: true, x: horde.x, y: horde.cls.cy, move: 'fireball' });
  assert.ok(used() > n, 'a blow chose an effect'); n = used();
  assert.ok([...cats()].some((c) => ['fire', 'moves', 'explosions', 'impacts'].includes(c)), [...cats()].join());
  w.emit('block', { side: 'hero' });
  assert.ok(used() > n, 'a block chose an effect'); n = used();
  w.emit('miss', { side: 'hero' });
  assert.ok(used() > n, 'a dodge chose an effect'); n = used();
  w.fx = w.fx.filter((e) => !e.extra);
  w.kill(horde, hero);
  assert.ok(used() > n, 'a death chose effects');
  assert.ok(extras(w).some((e) => ['explosions', 'spawn', 'ui', 'pickups'].includes(categoryOf(e.id))));
  // Ordinary deaths no longer change the battlefield or play a whole-screen transition.
  run(w, 60);
  assert.equal(w.transition, null, 'the field remains unchanged');
  assert.ok(!w.flair.screens.some((s) => s.where === 'over' && categoryOf(s.id) === 'transitions'));
  run(w, 60 * 5);
  assert.ok(!w.flair.screens.some((s) => categoryOf(s.id) === 'transitions'));
  // Gate transitions remain active and still draw from the effects registry.
  w.emit('riftOpen', { kind: 'regent' });
  assert.ok(w.flair.screens.some((s) => s.where === 'over' && categoryOf(s.id) === 'transitions'));
  // a new fighter arrived meanwhile, with an arrival effect of its own
  assert.ok(w.fighters.horde && w.fighters.horde !== horde);
});

test('the sky gets a pixelfx weather effect that suits the weather, and changes with it', () => {
  const w = new World({ seed: 3, biome: 'meadow', season: 1, time: 0.5, settings: { weatherMode: 'rain', timeMode: 'day' } });
  const sky = () => w.flair.screens.find((s) => categoryOf(s.id) === 'weather');
  run(w, 60 * 12);
  assert.ok(sky(), 'a weather layer is up');
  assert.ok(Object.keys(SLOTS['weather.rain'].entries).includes(sky().id), `${sky().id} for rain`);
  assert.ok(sky().alpha > 0 && sky().alpha <= 1);
  w.configure({ weatherMode: 'snow' });
  run(w, 60 * 30);
  assert.ok(sky() && Object.keys(SLOTS['weather.snow'].entries).includes(sky().id), `${sky()?.id} for snow`);
  // weather layers sit behind the fight, and there is only ever one of them (two while one fades into the next)
  assert.ok(w.flair.screens.filter((s) => categoryOf(s.id) === 'weather').every((s) => s.where === 'back'));
  assert.ok(w.flair.screens.filter((s) => categoryOf(s.id) === 'weather').length <= 2);
});

test('status effects vary in look, never in meaning', () => {
  const w = new World({ seed: 12, first: { hero: ['knight'], horde: ['orc'] } });
  run(w, 200);
  const f = w.fighters.horde;
  for (const type of ['burn', 'poison', 'bleed', 'freeze', 'stun', 'curse', 'rage']) {
    const pool = Object.keys(SLOTS['status.' + type].entries), seen = new Set();
    for (let i = 0; i < pool.length * 2; i++) {
      for (const s of f.statuses) s.inst?.stop();
      f.statuses.length = 0; f.stun = 0; w.events.length = 0;
      w.addStatus(f, type);
      assert.equal(f.statuses.length, 1); assert.equal(f.statuses[0].type, type);
      const shown = w.fx.find((e) => e.inst === f.statuses[0].inst);
      assert.ok(pool.includes(shown.id), `${shown.id} is not a look for ${type}`);
      assert.ok(shown.keep && !shown.extra, 'it is the status itself, not a decoration');
      seen.add(shown.id);
      assert.deepEqual(w.events.filter((e) => e.type === 'status').map((e) => e.status), [type]);
      if (type === 'freeze' || type === 'stun') assert.ok(f.stun > 0);
    }
    assert.deepEqual([...seen].sort(), [...pool].sort(), `${type} shows every look it has`);
  }
  assert.equal(Object.keys(SLOTS).filter((s) => s.startsWith('status.')).reduce((n, s) => n + Object.keys(SLOTS[s].entries).length, 0), CATEGORIES.status.length);
});

test('switched off, the showcase adds nothing and the game falls back to its own effects', () => {
  const w = new World({ seed: 12, first: { hero: ['knight'], horde: ['orc'] } });
  run(w, 600);
  assert.ok(w.flair.registry.coverage().used > 0);
  w.configure({ flair: false });
  run(w, 60 * 20);
  assert.equal(extras(w).length, 0, 'what was playing has run out');
  assert.equal(w.flair.screens.length, 0);
  const before = w.flair.registry.coverage().used, f = w.fighters.horde ?? w.fighters.hero;
  f.statuses.length = 0;
  w.addStatus(f, 'stun');
  assert.equal(w.fx.find((e) => e.inst === f.statuses[0].inst).id, 'status/stunned');
  w.emit('hit', { side: f.side, dmg: 5, element: 'fire', x: f.x, y: f.cls.cy, move: 'fireball' });
  assert.equal(w.flair.play('impact'), null);
  assert.equal(w.flair.registry.coverage().used, before);
  w.configure({ flair: true });
  assert.ok(w.flair.play('impact'));
});

test('the single-file bundle carries all 244 effects and asks for nothing from outside', async () => {
  const out = await build({ entryPoints: [resolve(import.meta.dirname, '../js/app.js')], bundle: true, write: false, format: 'iife', platform: 'browser', target: ['es2020'], minify: true, metafile: true, logLevel: 'silent' });
  const code = out.outputFiles[0].text, inputs = Object.keys(out.metafile.inputs);
  assert.deepEqual(Object.values(out.metafile.outputs).flatMap((o) => o.imports).filter((i) => i.external), []);
  for (const id of Object.keys(FX)) {
    assert.ok(inputs.some((p) => p.endsWith(`src/fx/${id}.js`)), `${id} is not in the bundle`);
    const name = FX[id].meta.name;
    assert.ok(code.includes(JSON.stringify(name)) || code.includes(`'${name}'`) || code.includes('`' + name + '`'), `${id} ("${name}") was dropped from the bundle`);
  }
  assert.doesNotMatch(code, /\bimport\s*\(|\bfetch\s*\(|XMLHttpRequest|https?:\/\/(?!www\.spritefusion\.com|github\.com|opensource\.org)[a-z]/i);
});
