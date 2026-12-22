import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../js/engine/world.js';
import { Backdrop } from '../js/render/backdrop.js';
import { snapshot } from '../js/render/fighters.js';

// Compare the actual background pixels, before any text, combat effects or actors are composited.
function scene(biome, time = 0.5) {
  const w = new World({seed: 13, biome, time, settings:{weatherMode:'clear'}});
  return [new Backdrop(w.scene, 320, 180, 140), w.env];
}
const changes = (a,b) => a.reduce((n,c,i) => n + (c !== b[i]),0);

test('the second sun, companion moon and storm bands occupy and move through the sky', () => {
  const [b,e] = scene('desert'); e.cloud = 0;

  function mask(flag) {
    b[flag] = true; const a = b.render(e).slice(); b[flag] = false; const control = b.render(e);
    return a.map((c,i) => Number(c !== control[i]));
  }
  for (const [flag,t] of [['twinSun',0.45],['twinMoon',0]]) {
    e.time = t; const a = mask(flag); assert.ok(a.reduce((x,y)=>x+y,0) > 90);
    e.time += 0.08; assert.ok(changes(a,mask(flag)) > 140);
  }
  e.configure({weatherMode:'hurricane'}); for(let i=0;i<180;i++) e.update(0.1);
  assert.ok(e.cyclone > 0.9 && e.rate > 2 && Math.abs(e.wind) > 75 && e.weatherDef.lightning);
  const gale = b.render(e).slice(); e.cyclone = 0; assert.ok(changes(gale,b.render(e)) > 1200);
});

test('three animated landmarks render between the ridges; the volcano throws incandescent ejecta', () => {
  for (const biome of ['coast','citadel','grove']) {
    const [b,e] = scene(biome); e.cloud = 0;
    const layer = () => { const tower = b.tower, a = b.render(e).slice(); b.tower = null; const none = b.render(e); b.tower = tower; return a.map((c,i)=>c === none[i] ? 0 : c); };
    const a = layer(); assert.ok(a.filter(Boolean).length > 170,biome); e.clock = 2;
    assert.ok(changes(a,layer()) >= 5, biome + ' animates');
  }
  const [b,e] = scene('volcano'); e.cloud = 0;
  const phase = (b.seed >>> 0) % 19, hot = t => {e.clock = 19 + t - phase; return b.render(e).slice(0, (b.hy-48)*b.fw).filter(c => (c&255)>220 && ((c>>>16)&255)<150).length;};
  assert.ok(hot(3) > hot(11)+12);
});

test('a standing landscape changes its seasonal palette continuously across the year boundary', () => {
  const [b,e] = scene('meadow'); const look=b.scene.look;
  const ground = () => b.render(e).slice(b.fw*b.hy);
  Object.assign(look,{season:'summer',next:'autumn',blend:0}); const a=ground();
  look.blend=0.5; const m=ground(); look.blend=1; const z=ground();
  assert.ok(changes(a,m)>1000 && changes(m,z)>1000);
  Object.assign(look,{season:'autumn',next:'winter',blend:0}); assert.deepEqual(z,ground());
});

test('idle costume attachments animate with a fixed pose and distinct silhouettes', () => {
  const shapes = new Set();
  for (const [side,id] of [['hero','lancer'],['hero','cryomancer'],['horde','wraith'],['horde','ifrit']]) {
    const w = new World({seed:11, first:{[side]:[id]}}), f=w.fighters[side]; f.age=0;
    const a=snapshot(f); f.age=0.8; const b=snapshot(f); assert.notDeepEqual(a,b,id);
    shapes.add(`${a.w}x${a.h}:`+a.px.filter(Boolean).length);
  }
  assert.equal(shapes.size,4);
});
