import test from 'node:test';
import assert from 'node:assert/strict';
import { World, STEP } from '../js/engine/world.js';
import { Renderer } from '../js/render/renderer.js';
import { Polish, POLISH_LIMITS } from '../js/render/polish.js';

/** The app's frame loop, headless: advance, hand the events to the renderer, draw. */
function play(world, renderer, frames, each) {
  for (let i = 0; i < frames; i++) {
    world.advance(STEP);
    renderer.notify(world.drain());
    const pic = renderer.render(STEP);
    each?.(pic, i);
  }
}
const summary = (w) => JSON.stringify({ clock: w.clock, battleTime: w.battleTime, stats: w.stats, hero: w.fighters.hero && [w.fighters.hero.id, w.fighters.hero.hp, w.fighters.hero.x], horde: w.fighters.horde && [w.fighters.horde.id, w.fighters.horde.hp, w.fighters.horde.x], census: w.census(), scene: w.scene.id });

test('the extra effects never change the battle', () => {
  const opts = { seed: 77, w: 320, h: 180, settings: { speed: 4, weatherMode: 'clear', timeMode: 'night' } };
  const a = new World(opts), b = new World(opts), c = new World(opts);
  const on = new Renderer(a, { polish: true }), off = new Renderer(b, { polish: false });
  play(a, on, 700); play(b, off, 700);
  for (let i = 0; i < 700; i++) { c.advance(STEP); c.drain(); }
  assert.equal(summary(a), summary(b));
  assert.equal(summary(a), summary(c), 'drawing at all leaves the world untouched');
  assert.ok(a.stats.hits > 5);
});

test('rings and bursts come from real events, stay capped and fade away', () => {
  const world = new World({ seed: 42, w: 320, h: 180, settings: { speed: 4 } });
  const renderer = new Renderer(world), P = renderer.polish;
  let rings = 0, bursts = 0, peakRings = 0, peakBursts = 0, blasts = 0, crits = 0;
  for (let i = 0; i < 2700; i++) {
    world.advance(STEP);
    const events = world.drain();
    const before = [P.rings.length, P.bursts.length];
    renderer.notify(events);
    const big = events.filter((e) => (e.type === 'blast' && e.p >= 12) || e.type === 'death').length, sharp = events.filter((e) => e.type === 'crit' || (e.type === 'hit' && e.heavy)).length;
    blasts += big; crits += sharp;
    // nothing appears without an event behind it
    if (!big) assert.equal(P.rings.length, before[0]); else rings += big;
    if (!sharp) assert.equal(P.bursts.length, before[1]); else bursts += sharp;
    renderer.render(STEP);
    peakRings = Math.max(peakRings, P.rings.length); peakBursts = Math.max(peakBursts, P.bursts.length);
    assert.ok(P.rings.length <= POLISH_LIMITS.rings && P.bursts.length <= POLISH_LIMITS.bursts);
  }
  assert.ok(rings >= 3 && bursts >= 3, `${rings} rings and ${bursts} bursts in 45 s of 4x combat`);
  assert.ok(peakRings >= 1 && peakBursts >= 1);
  // left alone, they all finish
  for (let i = 0; i < 120; i++) P.update(STEP, world, 0);
  assert.deepEqual([P.rings.length, P.bursts.length], [0, 0]);
});

test('a flood of events cannot grow the effect lists, and junk is ignored', () => {
  const P = new Polish();
  for (let i = 0; i < 500; i++) P.notify([{ type: 'blast', p: 50, kind: 'fire', x: i % 100 }, { type: 'crit', x: 0, y: -20 }, { type: 'death', side: 'hero', x: 3 }, { type: 'hit', heavy: true, x: 5, y: -10 }]);
  assert.equal(P.rings.length, POLISH_LIMITS.rings);
  assert.equal(P.bursts.length, POLISH_LIMITS.bursts);
  const n = [P.rings.length, P.bursts.length];
  P.notify(null); P.notify([null, {}, { type: 'blast', p: 50 }, { type: 'blast', p: 3, x: 0 }, { type: 'hit', x: 0 }, { type: 'crit', x: NaN }, { type: 'no-such-event', x: 0 }]);
  assert.deepEqual([P.rings.length, P.bursts.length], n);
});

test('paused pictures hold still, and the vignette only ever darkens the edges', () => {
  const world = new World({ seed: 5, w: 320, h: 180, settings: { speed: 2, weatherMode: 'clear', timeMode: 'day' } });
  const renderer = new Renderer(world), P = renderer.polish;
  play(world, renderer, 600);
  P.notify([{ type: 'blast', p: 40, kind: 'ice', x: 0 }, { type: 'crit', x: 10, y: -20 }]);
  renderer.render(STEP);
  const state = JSON.stringify([P.rings, P.bursts, P.star, P.clock, P.grip]);
  // the app renders with dt 0 while paused
  world.paused = true;
  const a = Uint8ClampedArray.from(renderer.render(0).rgba);
  for (let i = 0; i < 30; i++) renderer.render(0);
  const b = renderer.render(0).rgba;
  assert.equal(JSON.stringify([P.rings, P.bursts, P.star, P.clock, P.grip]), state);
  assert.deepEqual(Buffer.from(b.buffer).equals(Buffer.from(a.buffer)), true, 'the paused frame is the same picture every time');

  // vignette: the centre is untouched, corners are dimmed by a bounded amount, nothing is brightened
  const fw = 64, fh = 40, grey = new Uint8ClampedArray(fw * fh * 4).fill(200), out = Uint8ClampedArray.from(grey);
  const V = new Polish();
  V.vignette(out, fw, fh);
  const at = (x, y) => out[(y * fw + x) * 4];
  assert.equal(at(32, 20), 200);
  assert.equal(at(20, 12), 200);
  assert.ok(at(0, 0) < 200 && at(0, 0) >= 200 * 0.7, `corner ${at(0, 0)}`);
  assert.ok(at(63, 39) < 200 && at(0, 20) > at(0, 0), 'edges are dimmed less than corners');
  for (let i = 0; i < out.length; i += 4) { assert.ok(out[i] <= 200 && out[i] >= 200 * 0.6); assert.equal(out[i + 3], 200, 'alpha is left alone'); }
  // closed in for a banner it is a little darker, still bounded
  V.grip = 1;
  const tight = Uint8ClampedArray.from(grey);
  V.vignette(tight, fw, fh);
  assert.ok(tight[0] < at(0, 0) && tight[0] >= 200 * 0.6);
});

test('with the effects off the renderer draws none of them', () => {
  const opts = { seed: 12, w: 320, h: 180, settings: { speed: 1, weatherMode: 'clear', timeMode: 'night' } };
  const a = new World(opts), b = new World(opts);
  const on = new Renderer(a, { polish: true }), off = new Renderer(b, { polish: false });
  let differ = 0;
  for (let i = 0; i < 240; i++) {
    a.advance(STEP); b.advance(STEP);
    on.notify(a.drain()); off.notify(b.drain());
    const x = on.render(STEP).rgba, y = off.render(STEP).rgba;
    if (i === 239) for (let j = 0; j < x.length; j += 4) if (x[j] !== y[j] || x[j + 1] !== y[j + 1] || x[j + 2] !== y[j + 2]) differ++;
  }
  assert.deepEqual([off.polish.rings.length, off.polish.bursts.length, off.polish.clock], [0, 0, 0], 'switched off, it is not even updated');
  assert.ok(differ > 500, 'switched on, it is visible (vignette and team light)');
  // the HUD options the page uses: an inset keeps the counters below the header, tally: false removes them
  const base = Uint8ClampedArray.from(on.render(0).rgba);
  on.opts.tally = false;
  const noTally = Uint8ClampedArray.from(on.render(0).rgba);
  on.opts.tally = true; on.opts.hudInset = 20;
  const moved = on.render(0).rgba;
  const diff = (p, q) => { let n = 0; for (let j = 0; j < p.length; j += 4) if (p[j] !== q[j] || p[j + 1] !== q[j + 1] || p[j + 2] !== q[j + 2]) n++; return n; };
  assert.ok(diff(base, noTally) > 20 && diff(base, moved) > 20 && diff(noTally, moved) > 20);
});
