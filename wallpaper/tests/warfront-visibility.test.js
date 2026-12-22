import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../js/engine/world.js';
import { Warfront } from '../js/render/warfront.js';
import { createFrame, painterFor } from '../../src/core/index.js';

test('isolated distant soldiers are legible, elevated, and retain depth and faction identity', () => {
  const world = new World({ seed: 3, w: 320, h: 180, settings: { weatherMode: 'clear', timeMode: 'day' } });
  const war = new Warfront(5); war.update(1 / 60, world);
  for (const name of ['banners', 'engines', 'titans', 'flyers', 'shots', 'arrows', 'fires', 'puffs', 'sparks', 'fallen', 'blasts']) war[name] = [];
  war.drawPress = () => {};
  const draw = (side, row) => {
    war.soldiers = [{ side, row, x: 0, slot: 5, walk: 0, dead: false, ph: 0, kind: 0, look: 0, torch: false }];
    const L = world.view, frame = createFrame(L.w + 10, L.h + 10, -(5 + Math.floor(L.w / 2)), -(5 + L.feet));
    war.draw(painterFor(frame).place(0, 0), world, { tint: [1, 1, 1], haze: 0xffe8d0b0 });
    const points = [];
    for (let i = 0; i < frame.color.length; i++) if (frame.color[i] >>> 24) points.push([i % frame.w, Math.floor(i / frame.w) - 5 - L.feet, frame.color[i]]);
    return { points, height: Math.max(...points.map(p => p[1])) - Math.min(...points.map(p => p[1])) + 1, bottom: Math.max(...points.map(p => p[1])) };
  };
  const near = draw('hero', 1), far = draw('hero', 0), horde = draw('horde', 1);
  assert.ok(near.height >= 11, `near soldier height ${near.height}`);
  assert.ok(far.height >= 7 && far.height < near.height, `far ${far.height}, near ${near.height}`);
  assert.ok(near.bottom <= -12 && far.bottom < near.bottom, `feet ${near.bottom}, ${far.bottom}`);
  assert.notDeepEqual(near.points.map(p => p[2]), horde.points.map(p => p[2]), 'factions have distinct colours');
});
