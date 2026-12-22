import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../js/engine/world.js';
import { Warfront } from '../js/render/warfront.js';
import { createFrame, painterFor } from '../../src/core/index.js';
import { SLOTS } from '../js/engine/fxregistry.js';

test('warfront soldiers stand substantially above ordinary fighter heads', () => {
  const w = new World({seed: 3, w: 320, h: 180});
  const war = new Warfront(5); war.update(1/60, w);
  for (const name of ['banners','engines','titans','flyers','shots','arrows','fires','puffs','sparks','fallen','blasts']) war[name] = [];
  war.drawPress = () => {};
  war.soldiers = [{ side:'hero', row:1, x:0, slot:5, walk:0, dead:false, ph:0, kind:0, look:0, torch:false }];
  const f = createFrame(330,190,-165,-(5+w.view.feet));
  war.draw(painterFor(f).place(0,0), w, {tint:[1,1,1], haze:0xffe8d0b0});
  const ys = []; for (let i=0;i<f.color.length;i++) if (f.color[i]>>>24) ys.push(Math.floor(i/f.w)-5-w.view.feet);
  assert.ok(ys.length && Math.max(...ys) <= -65, `soldier feet at ${Math.max(...ys)}`);
});

test('all wandering critters cross behind fighters, with ground wildlife set back from their feet', () => {
  const w = new World({seed:5,w:320,h:180});
  for (const [id,spec] of Object.entries(SLOTS.critter.entries)) {
    w.fx = []; w.flair.movers.length = 0;
    const e = w.flair.play('critter', id);
    assert.ok(e?.ambient, id);
    assert.equal(e.layer, 'behind', id + ' layer');
    if (!spec.air) assert.ok(e.inst.options.y <= -24, `${id} y=${e.inst.options.y}`);
    assert.equal(w.flair.movers.length, 1, id + ' travels');
  }
});
