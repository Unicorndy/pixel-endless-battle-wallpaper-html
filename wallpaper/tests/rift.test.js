import test from 'node:test';
import assert from 'node:assert/strict';
import {World, STEP} from '../js/engine/world.js';
import {Renderer} from '../js/render/renderer.js';
import {AudioEngine} from '../js/audio/engine.js';
import {FakeAudioContext} from './helpers/fake-audio.js';

function advance(w, n, visit = () => {}) {
  for (let i = 0; i < n; i++) { w.advance(STEP); visit(w.drain()); }
}
function falls(w, n) {
  for (let i = 0; i < n; i++) {
    const f = w.fighters.hero; w.damage(f, f.hp);
    if (i + 1 < n) advance(w, 145);
  }
}
function encounter() { const w = new World({seed: 29}); falls(w, 10); return w; }

test('exactly the tenth normal defeat opens one portal, not the ninth or the replacement', () => {
  const w = new World({seed: 7}); falls(w, 9); assert.ok(!w.rift); advance(w, 145); falls(w, 1);
  assert.equal(w.rift?.phase, 'entry'); const b = w.rift; advance(w, 300);
  assert.equal(w.rift, b); assert.equal(w.stats.rounds, 10); assert.equal(w.stats.bosses, 0);
});

test('both living sides direct real roster moves at neutral enemies only', () => {
  const w = encounter(), sides = new Set(); let initial;
  advance(w, 2400, () => {
    if (!w.rift) return;
    initial ??= w.rift.boss.maxHp;
    if (w.action) { assert.equal(w.action.def.side, 'rift'); if (w.action.def === w.rift.boss && w.action.dealt > 0) sides.add(w.action.att.side); }
  });
  assert.ok(w.rift.boss.hp < initial); assert.deepEqual([...sides].sort(), ['hero','horde']);
});

test('physical and magical hits subtract their resisted amount from boss HP', () => {
  const w = encounter(); advance(w, 310); const b = w.rift.boss, start = b.hp;
  assert.ok(b.maxHp > 3 * w.fighters.hero.maxHp); assert.notEqual(b.physical, b.magical);
  for (const [element, resist] of [['phys', b.physical], ['fire', b.magical]]) {
    assert.ok(resist > 0 && resist < 1); const hp = b.hp;
    w.rift.hit(w, b, 100, element); assert.equal(hp - b.hp, Math.round(100 * (1 - resist)));
  }
  assert.ok(b.hp < start);
});

test('a seeker bends back when its live target crosses it; contact consumes it and hurts only that fighter', () => {
  const w = encounter(); advance(w, 310); const r = w.rift, f = w.fighters.hero, other = w.fighters.horde;
  r.shots.length = 0; f.px = -90; f.py = 0; const hp = f.hp, untouched = other.hp;
  r.launch(f); const q = r.shots[0], x = q.x;
  for (let i = 0; i < 24; i++) r.fly(w, STEP);
  assert.ok(q.x < x); const turn = q.x; f.px = 88;
  for (let i = 0; i < 55; i++) r.fly(w, STEP);
  assert.ok(q.x > turn && q.x < f.px); assert.equal(f.hp, hp);
  for (let i = 0; i < 240; i++) r.fly(w, STEP);
  assert.equal(r.shots.length, 0); assert.ok(f.hp < hp); assert.equal(other.hp, untouched);
});

test('summoned enemies pursue and damage both sides and can be killed', () => {
  const w = encounter(); advance(w, 310); const r = w.rift; r.minions.length = 0; r.summon(w);
  const hp = w.both().map(f => f.hp); const m = r.minions[0], x = m.x;
  for (let i = 0; i < 200; i++) r.march(w, STEP);
  assert.notEqual(m.x, x); w.both().forEach((f,i) => assert.ok(f.hp < hp[i]));
  r.hit(w, m, 500, 'phys'); assert.ok(!r.minions.includes(m)); assert.equal(w.stats.rounds, 10);
});

test('a fallen ally is counted and replaced without healing the boss, rotating or advancing rounds', () => {
  const w = encounter(); advance(w, 310); const r = w.rift, b = r.boss, f = w.fighters.horde, hp = b.hp;
  const scene = w.scene, deaths = w.stats.hordeFalls; w.damage(f, f.hp); advance(w, 300);
  assert.equal(w.rift, r); assert.equal(w.scene, scene); assert.ok(b.hp <= hp); assert.notEqual(w.fighters.horde.id, f.id);
  assert.equal(w.stats.hordeFalls, deaths + 1); assert.equal(w.stats.allyFalls, 1); assert.equal(w.stats.rounds, 10);
});

test('clearing the rift releases hazards, restores PvP, and the next tenth defeat draws a different boss', () => {
  const w = encounter(); advance(w, 310); const r = w.rift; r.hit(w, r.boss, 1e6, 'fire');
  assert.equal(r.phase, 'exit'); assert.equal(r.shots.length + r.minions.length, 0); advance(w, 200);
  assert.equal(w.rift, null); assert.equal(w.stats.bosses, 1); assert.equal(w.stats.rounds, 10);
  assert.ok(w.action && w.action.att.side !== w.action.def.side && w.action.def.side !== 'rift');
  falls(w, 10); assert.notEqual(w.rift.boss.kind, r.boss.kind); assert.equal(w.stats.rounds, 20);
});

test('autonomous campaign clears repeated encounters deterministically with bounded hazards', () => {
  function campaign() {
    const w = new World({seed: 80, settings:{speed:8}}), order = [];
    for (let i = 0; i < 90000; i++) {
      w.advance(STEP); const r = w.rift;
      for (const e of w.drain()) if (e.type === 'riftOpen') order.push([w.stats.rounds, e.kind]);
      if (r) assert.ok(r.shots.length <= 8 && r.minions.length <= 4 && r.shots.every(q => Number.isFinite(q.x + q.y)));
      if (w.stats.bosses === 3 && !r) break;
    }
    assert.equal(w.stats.bosses, 3); assert.deepEqual(order.map(x => x[0]), [10,20,30]);
    assert.ok(order.slice(1).every((x,i) => x[1] !== order[i][1]));
    assert.equal(w.stats.rounds + w.stats.allyFalls, w.stats.heroFalls + w.stats.hordeFalls);
    return [order, w.steps, w.stats];
  }
  assert.deepEqual(campaign(), campaign());
});

test('rift painting changes the actual arena pixels, entry animates and HP loss shortens the painted bar', () => {
  const w = encounter(), r = new Renderer(w, {polish:false, flashes:false});
  const pic = () => Buffer.from(r.render(0).rgba); const entry = pic(); advance(w, 90); assert.notDeepEqual(pic(), entry);
  advance(w, 230); const before = pic(), b = w.rift.boss; b.hp /= 2; const after = pic();
  assert.ok(before.filter((x,i) => x !== after[i]).length > 50);
  w.rift = null; const normal = pic(); assert.ok(after.filter((x,i) => x !== normal[i]).length > normal.length / 4);
});

test('boss music is an override, never an unlock or a second band', () => {
  const a = new AudioEngine({AudioContextCtor:FakeAudioContext}); a.selectTrack('court'); a.setRift(true);
  assert.equal(a.ctx,null); assert.equal(a.tick(),0); a.configure({sfx:true}); a.unlock(); assert.equal(a.tick(),0);
  a.configure({music:true}); assert.equal(a.seq.score.id,'rift'); assert.ok(a.tick() > 0);
  const sources = [...a.live.music], score = a.seq.score; a.setRift(true); assert.equal(a.seq.score,score);
  a.setPaused(true); assert.equal(a.nextTrack().id,'banners'); assert.equal(a.seq.score,score); assert.equal(a.tick(),0);
  a.setRift(false); assert.equal(a.seq.score.id,'banners'); assert.ok(sources.every(s => s.disconnected)); assert.equal(a.ctx.state,'suspended');
  a.setPaused(false); assert.ok(a.tick() > 0); a.setHidden(true); a.setRift(true); assert.equal(a.tick(),0);
  a.configure({music:false}); a.setHidden(false); a.setRift(false); assert.equal(a.voices.music,0); assert.equal(a.tick(),0);
});

test('resizing mid-rift builds the realm plate for the new frame, not the previous viewport', () => {
  const w = encounter(), r = new Renderer(w); r.render(0);
  for (const [width,height] of [[390,844],[320,180]]) {
    w.setView(width,height); const pic = r.render(0);
    assert.equal(r.realm.plate.length,pic.w*pic.h);
  }
});
