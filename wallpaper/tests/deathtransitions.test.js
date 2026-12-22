// A fighter's death, and the arrival of whoever replaces them, changes nothing on screen but the fight itself: the
// battlefield stays where it is (no cross-fade to another), and the showcase plays no whole-screen transition over it.
// The gate keeps its own: the field still dissolves into a sovereign's arena and back, with a screen transition each
// way, and the land changes out of sight behind it. Everything here runs the real World, Renderer and effects.
import test from 'node:test';
import assert from 'node:assert/strict';
import { World, STEP } from '../js/engine/world.js';
import { Renderer } from '../js/render/renderer.js';
import { drawScreens } from '../js/render/flairlayer.js';
import { SLOTS, CATEGORIES, categoryOf } from '../js/engine/fxregistry.js';

const wipes = (w) => w.flair.screens.filter((s) => s.where === 'over' && categoryOf(s.id) === 'transitions');
/** Nothing about the battlefield is in motion: no cross-fade, no field fading out, no screen transition. */
function still(w, scene, when) {
  assert.equal(w.transition, null, `a cross-fade is running ${when}`);
  assert.equal(w.prevScene, null, `an old battlefield is fading out ${when}`);
  assert.equal(w.fade, 1, `the field is part-way through a fade ${when}`);
  assert.equal(w.rotateQueued, null, `a change of battlefield is waiting ${when}`);
  assert.equal(w.scene, scene, `the battlefield changed ${when}`);
  assert.deepEqual(wipes(w).map((s) => s.id), [], `a screen transition is playing ${when}`);
}
/** Step the world, checking after every step, and collect the events it reported. */
function watch(w, steps, check) {
  const seen = [];
  for (let i = 0; i < steps; i++) { w.advance(STEP); seen.push(...w.drain()); check?.(i); }
  return seen;
}
// mean change of a colour channel (0..255) between two pictures
const mean = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4 * 3); };

test('a death and the replacement that follows leave the battlefield as it is, whichever side falls', () => {
  for (const side of ['hero', 'horde']) {
    const w = new World({ seed: 20, first: { hero: ['knight'], horde: ['orc'] } });
    watch(w, 200);
    const fallen = w.fighters[side], other = side === 'hero' ? 'horde' : 'hero', survivor = w.fighters[other], scene = w.scene, biome = scene.biome;
    assert.equal(fallen.state, 'idle'); assert.equal(w.flair.on, true, 'the showcase is running');
    survivor.hp -= 10; const survivorHp = survivor.hp, bodies = w.bodies.list.length, spawns = w.stats.spawns;
    w.damage(fallen, fallen.hp, { by: survivor });
    // the death itself is all there: the body is thrown, the soul rises, the fall is counted and reported
    assert.equal(fallen.dead, true); assert.equal(w.fighters[side], null); assert.equal(w.pending[side], true);
    assert.equal(w.bodies.list.length, bodies + 1); assert.equal(w.corpses[side].length, 1);
    assert.ok(w.fx.some((e) => e.id === 'spawn/soul-rise' && !e.extra), 'the death animation plays');
    assert.ok(w.fx.some((e) => e.extra), 'and the showcase still decorates the fall');
    assert.equal(w.stats[side === 'hero' ? 'heroFalls' : 'hordeFalls'], 1);
    // six seconds: the old change of battlefield began 0.6 s after a death and took 2.6 s; the replacement comes at 2.3 s
    const seen = [...w.drain(), ...watch(w, 360, (i) => still(w, scene, `${i + 1} steps after the ${side}'s death`))];
    assert.ok(seen.some((e) => e.type === 'death' && e.side === side));
    assert.ok(!seen.some((e) => e.type === 'rotate'), 'no change of battlefield was reported');
    assert.equal(w.stats.rotations, 0); assert.equal(w.env.rotations, 0); assert.equal(w.scene.biome, biome);
    // and the replacement really came, by its usual arrival
    const next = w.fighters[side];
    assert.ok(next && next.id !== fallen.id && next.state !== 'dead'); assert.equal(w.pending[side], false);
    assert.equal(w.stats.spawns, spawns + 1);
    assert.ok(seen.some((e) => e.type === 'spawn' && e.side === side), 'the arrival was reported');
    assert.equal(w.fighters[other], survivor); assert.ok(survivor.hp <= survivorHp && survivor.hp > 0);
  }
});

test('the picture behind the fight does not change under a death: one backdrop throughout, no wipe, no cut', () => {
  // a fixed hour and clear weather, so that nothing but a change of battlefield could repaint the backdrop
  const w = new World({ seed: 20, first: { hero: ['knight'], horde: ['orc'] }, biome: 'meadow', season: 1, time: 0.5, settings: { weatherMode: 'clear', timeMode: 'day', shake: 0 } });
  const r = new Renderer(w);
  watch(w, 200);
  // the backdrop as the renderer composites it under the fight (the sky, the far land, the ground)
  const backdrop = () => { r.render(1 / 10); return Uint8Array.from(new Uint8Array(r.bg.buffer)); };
  const back = r.backFor(w.scene), before = backdrop();
  w.damage(w.fighters.horde, w.fighters.horde.hp, { by: w.fighters.hero });
  let prev = before, worst = 0, far = 0;
  for (let i = 0; i < 60; i++) {
    watch(w, 6);
    const now = backdrop();
    worst = Math.max(worst, mean(prev, now)); far = Math.max(far, mean(before, now)); prev = now;
    assert.deepEqual(wipes(w), [], 'no screen transition is laid over the fight');
    assert.equal(r.backFor(w.scene), back, 'the same backdrop is on screen');
    assert.equal(r.backs.size, 1, 'and no second one is being faded in');
  }
  // six seconds of drifting cloud move it by less than 1; the cross-fade to another field moved it by 30 to 50
  assert.ok(far < 5, `the backdrop drifted ${far.toFixed(2)} from the one before the death`);
  assert.ok(worst < 1, `largest tenth-of-a-second step was ${worst.toFixed(2)}`);
  assert.ok(w.fighters.horde && w.fighters.horde.cls.id !== 'orc', 'the replacement arrived meanwhile');
  // the whole picture is still being drawn, fight and all
  const pic = r.render(1 / 10);
  assert.equal(pic.rgba.length, pic.w * pic.h * 4); assert.ok(pic.rgba.some((v) => v > 0));
});

test('the Demon King takes the field where the fight already is: his coming moves nothing either', () => {
  const w = new World({ seed: 9, biome: 'meadow', first: { hero: ['knight'], horde: ['orc', 'demonKing'] } });
  watch(w, 200);
  const scene = w.scene;
  w.damage(w.fighters.horde, w.fighters.horde.hp, { by: w.fighters.hero });
  watch(w, 420, (i) => still(w, scene, `${i + 1} steps after the death before the king`));
  assert.equal(w.fighters.horde.cls.tier, 'king'); assert.equal(w.scene.biome, 'meadow');
  // and his own fall is a death like any other
  const king = w.fighters.horde;
  w.damage(king, king.hp, { by: w.fighters.hero });
  assert.equal(w.stats.kings, 1); assert.equal(w.banner?.tier, 'victory');
  watch(w, 420, (i) => still(w, scene, `${i + 1} steps after the king's death`));
  assert.equal(w.stats.rotations, 0);
});

test('the showcase answers a death with its death effects, never with a screen transition', () => {
  const w = new World({ seed: 8, first: { hero: ['wizard'], horde: ['skeleton'] } });
  watch(w, 200);
  for (let n = 0; n < 12; n++) {
    // every kind of report a death and a replacement make, many times over: the decks of every slot they draw on go round
    w.fx = w.fx.filter((e) => !e.extra); w.flair.screens = w.flair.screens.filter((s) => s.where !== 'over');
    const f = w.fighters.horde;
    w.flair.event('death', { side: 'horde', tier: n % 4 === 3 ? 'king' : 'monster', name: f.cls.name, x: f.px, cls: f.cls.id });
    w.flair.event('death', { side: 'hero', tier: 'hero', name: 'Knight', x: w.fighters.hero.px, cls: 'knight' });
    w.flair.event('spawn', { side: 'horde', tier: n % 4 === 3 ? 'general' : 'minion', name: f.cls.name, cls: f.cls.id, x: f.x });
    w.flair.event('rotate', { biome: w.scene.biome });
    assert.deepEqual(w.flair.screens.filter((s) => s.where === 'over').map((s) => s.id), [], 'nothing is laid over the whole screen');
    assert.ok(w.fx.some((e) => e.extra), 'but the death and the arrival are still dressed');
  }
  const c = w.flair.registry.coverage().byCategory;
  assert.equal(c.transitions.used, 0, 'no transition was dealt');
  assert.ok(c.explosions.used > 0 && c.spawn.used > 0 && c.ui.used > 0, 'explosions, passings and words were');
});

test('transitions are not switched off: a gate still dissolves the field into the arena and back, with a wipe each way', () => {
  assert.deepEqual(Object.keys(SLOTS.scene.entries).sort(), [...CATEGORIES.transitions].sort(), 'every transition is still in the deck');
  assert.ok(CATEGORIES.transitions.length >= 8);
  const w = new World({ seed: 29, first: { hero: ['knight'], horde: ['orc'] } }), r = new Renderer(w);
  watch(w, 200);
  const scene = w.scene, biome = scene.biome;
  // nine ordinary defeats: nothing moves
  for (let i = 0; i < 9; i++) {
    const f = w.fighters.hero; w.damage(f, f.hp);
    watch(w, 145, (n) => still(w, scene, `${n + 1} steps after defeat ${i + 1}`));
  }
  assert.equal(w.rift, null); assert.equal(w.stats.rounds, 9);
  // the tenth opens the gate, and the gate has its transition
  const tenth = w.fighters.hero; w.damage(tenth, tenth.hp);
  assert.equal(w.rift?.phase, 'entry');
  assert.equal(wipes(w).length, 1, 'a screen transition plays as the gate opens');
  assert.equal(drawScreens(r, 'over', 1 / 30), 1, 'and the renderer draws it');
  let veil = 0;
  watch(w, 300, () => { assert.ok(w.rift.veil >= veil); veil = w.rift.veil; assert.equal(w.scene, scene); });
  assert.equal(w.rift.phase, 'fight'); assert.equal(veil, 1); assert.deepEqual(wipes(w), [], 'the transition ran its course');
  // sealing it: another transition, the veil lifts, and the land behind it has changed out of sight
  const rift = w.rift;
  rift.hit(w, rift.boss, 1e6, 'fire');
  assert.equal(rift.phase, 'exit'); assert.equal(rift.veil, 1, 'the field is still wholly hidden');
  assert.notEqual(w.scene, scene); assert.notEqual(w.scene.biome, biome);
  assert.equal(w.transition, null, 'with no cross-fade of its own'); assert.equal(w.prevScene, null); assert.equal(w.fade, 1);
  assert.equal(w.stats.rotations, 1);
  assert.deepEqual(w.drain().filter((e) => e.type === 'rotate' || e.type === 'riftClosed').map((e) => e.type), ['rotate', 'riftClosed']);
  assert.equal(wipes(w).length, 1, 'a screen transition plays as the gate is sealed');
  const next = w.scene;
  watch(w, 200, () => { assert.equal(w.transition, null); assert.equal(w.prevScene, null); assert.equal(w.scene, next); });
  assert.equal(w.rift, null); assert.deepEqual(wipes(w), []);
  // the duel resumes there, and its deaths are as quiet as before
  const f = w.fighters.hero ?? w.fighters.horde; w.damage(f, f.hp);
  watch(w, 300, (n) => still(w, next, `${n + 1} steps after a defeat on the new field`));
  assert.equal(w.stats.rotations, 1);
});

test('an ally falling inside a sovereign\'s arena starts nothing either', () => {
  const w = new World({ seed: 29, first: { rift: ['frost'] } });
  for (let i = 0; i < 10; i++) { const f = w.fighters.hero; w.damage(f, f.hp); if (i < 9) watch(w, 145); }
  watch(w, 310);
  assert.equal(w.rift.phase, 'fight');
  const scene = w.scene, f = w.fighters.horde;
  w.damage(f, f.hp);
  watch(w, 300, (n) => still(w, scene, `${n + 1} steps after an ally fell in the arena`));
  assert.equal(w.stats.allyFalls, 1); assert.notEqual(w.fighters.horde.id, f.id); assert.equal(w.stats.rotations, 0);
});
