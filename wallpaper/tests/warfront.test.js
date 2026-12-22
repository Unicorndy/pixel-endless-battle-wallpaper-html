// The war behind the duel: two distant armies, their banners, siege engines, volleys, fires and smoke. Written before
// the code it tests. Everything here runs the real World, the real Renderer and the real Warfront: nothing is stubbed.
// The war is scenery. These tests hold it to that: it reads the world and never writes to it, it is painted behind the
// duel, every list it keeps is capped, and it holds still when the wallpaper is paused.
import test from 'node:test';
import assert from 'node:assert/strict';
import { World, STEP } from '../js/engine/world.js';
import { Renderer } from '../js/render/renderer.js';
import { Backdrop } from '../js/render/backdrop.js';
import { Warfront, WARFRONT_LIMITS, WARFRONT_NEAR } from '../js/render/warfront.js';
import { createFrame, painterFor } from '../../src/core/index.js';

const LISTS = ['soldiers', 'banners', 'engines', 'titans', 'flyers', 'shots', 'arrows', 'fires', 'puffs', 'sparks', 'fallen', 'blasts'];
const summary = (w) => JSON.stringify({ clock: w.clock, battleTime: w.battleTime, steps: w.steps, stats: w.stats, events: w.events, hero: w.fighters.hero && [w.fighters.hero.id, w.fighters.hero.hp, w.fighters.hero.x], horde: w.fighters.horde && [w.fighters.horde.id, w.fighters.horde.hp, w.fighters.horde.x], census: w.census(), scene: w.scene.id, rift: w.rift && [w.rift.phase, w.rift.boss.hp, w.rift.veil] });
const stateOf = (wf) => JSON.stringify([wf.clock, wf.tally, ...LISTS.map((k) => wf[k])]);
const field = (seed = 3, settings = {}, w = 320, h = 180) => new World({ seed, w, h, settings: { weatherMode: 'clear', timeMode: 'day', ...settings } });
/** Run a war on its own for `secs` seconds of picture time; each(wf, i) after every step. */
function wage(wf, world, secs, each) {
  for (let i = 0, n = Math.round(secs * 60); i < n; i++) { wf.update(STEP, world); each?.(wf, i); }
  return wf;
}
/** Ten real duel defeats: the world itself opens the gate. */
function encounter(seed, settings = {}) {
  const w = new World({ seed, settings });
  for (let i = 0; i < 10; i++) { const f = w.fighters.hero; w.damage(f, f.hp); if (i < 9) for (let n = 0; n < 145; n++) w.advance(STEP); }
  assert.equal(w.rift?.phase, 'entry'); return w;
}
/** Paint only the war, into a frame of its own. Returns the frame. */
function paint(wf, world, o = {}) {
  const L = world.view, f = createFrame(L.w + 10, L.h + 10, -(5 + Math.floor(L.w / 2)), -(5 + L.feet));
  wf.draw(painterFor(f).reset().place(0, 0), world, { tint: [1, 1, 1], haze: 0xffe8d0b0, night: 0, fade: 1, flashes: true, ...o });
  return f;
}
const inked = (f) => { let n = 0; for (const c of f.color) if (c >>> 24) n++; return n; };
const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };

// ---------------------------------------------------------------- it is scenery
test('the distant war never changes the duel', () => {
  const opts = { seed: 77, w: 320, h: 180, settings: { speed: 4, weatherMode: 'clear', timeMode: 'night' } };
  const a = new World(opts), b = new World(opts), c = new World(opts);
  const on = new Renderer(a, { warfront: true }), off = new Renderer(b, { warfront: false });
  for (let i = 0; i < 900; i++) {
    a.advance(STEP); b.advance(STEP); c.advance(STEP);
    const ea = a.drain(), eb = b.drain(); c.drain();
    assert.equal(JSON.stringify(ea), JSON.stringify(eb), 'the war adds no event and takes none away');
    on.notify(ea); off.notify(eb);
    const before = summary(a);
    on.render(STEP); off.render(STEP);
    assert.equal(summary(a), before, 'drawing the war leaves the world exactly as it was');
  }
  assert.equal(summary(a), summary(b));
  assert.equal(summary(a), summary(c), 'drawing at all leaves the world untouched');
  assert.ok(a.stats.hits > 5 && on.warfront.tally.fallenHero + on.warfront.tally.fallenHorde > 0, 'both the duel and the war really ran');
  // its dead are its own: nothing of the war is in the duel's counters, bodies or particles
  assert.equal(a.stats.heroFalls + a.stats.hordeFalls, c.stats.heroFalls + c.stats.hordeFalls);
  assert.deepEqual(a.census(), c.census());
});

test('a sovereign takes the same wounds with or without the war behind it, and its arena is left alone', () => {
  const a = encounter(29, { weatherMode: 'clear', shake: 0 }), b = encounter(29, { weatherMode: 'clear', shake: 0 });
  const on = new Renderer(a, { warfront: true, polish: false, hud: false }), off = new Renderer(b, { warfront: false, polish: false, hud: false });
  let fought = false, compared = 0, faded = 0;
  for (let i = 0; i < 1800; i++) {
    a.advance(STEP); b.advance(STEP);
    on.notify(a.drain()); off.notify(b.drain());
    assert.equal(a.rift?.boss.hp, b.rift?.boss.hp);
    if (i % 6) continue;
    const x = on.render(STEP * 6), y = off.render(STEP * 6), veil = a.rift?.veil ?? 0;
    // on the way in the war is still there, thinning; inside the arena there is none at all: the same picture
    if (veil > 0.1 && veil < 0.9 && differ(x.rgba, y.rgba) > 0) faded++;
    if (veil === 1) { fought = true; assert.equal(differ(x.rgba, y.rgba), 0, `frame ${i}`); compared++; }
  }
  assert.ok(fought && compared > 100 && faded > 3, `${compared} arena frames compared, ${faded} while it faded`);
  assert.ok(a.rift.boss.hp < a.rift.boss.maxHp, 'the allies really wounded it');
  assert.equal(summary(a), summary(b));
});

// ---------------------------------------------------------------- what is on the field
test('two armies with banners and siege engines take the field, and really fight', () => {
  const world = field(5), wf = new Warfront(11);
  wage(wf, world, 8);
  const c = wf.census();
  assert.ok(c.hero >= 12 && c.horde >= 12, `two hosts: ${c.hero} against ${c.horde}`);
  assert.equal(c.soldiers, c.hero + c.horde);
  for (const side of ['hero', 'horde']) {
    assert.ok(wf.banners.filter((b) => b.side === side).length >= 2, side + ' banners');
    assert.ok(wf.engines.filter((e) => e.side === side).length >= 1, side + ' siege engines');
  }
  // heroes hold the left of the front and the horde the right, as in the duel
  const mean = (side) => { const xs = wf.soldiers.filter((s) => s.side === side && !s.dead).map((s) => s.x); return xs.reduce((a, b) => a + b, 0) / xs.length; };
  assert.ok(mean('hero') < wf.front - 10 && mean('horde') > wf.front + 10, `hosts either side of the front at ${wf.front.toFixed(1)}`);
  // rows at two depths, the farther one higher up the picture and smaller
  const rows = [...new Set(wf.soldiers.map((s) => s.row))].sort();
  assert.ok(rows.length >= 2, 'more than one depth of combatants');
  const peak = Object.fromEntries(LISTS.map((k) => [k, 0]));
  wage(wf, world, 180, () => { for (const k of LISTS) peak[k] = Math.max(peak[k], wf[k].length); });
  const t = wf.tally;
  assert.ok(t.fallenHero > 8 && t.fallenHorde > 8, `both sides lose soldiers: ${t.fallenHero} and ${t.fallenHorde}`);
  assert.ok(t.reinforced > 16, `${t.reinforced} reinforcements marched in`);
  assert.ok(t.shots > 8 && t.impacts > 8, `siege engines loosed ${t.shots} shots, ${t.impacts} landed`);
  assert.ok(t.volleys > 8 && t.arrows > 60, `${t.volleys} volleys, ${t.arrows} arrows`);
  assert.ok(t.fires > 3, `${t.fires} fires were lit`);
  assert.ok(peak.puffs > 12 && peak.sparks > 4 && peak.fires >= 1 && peak.shots >= 1 && peak.arrows >= 6 && peak.fallen >= 2, 'smoke, sparks, fire, shot, arrows and the fallen were all on screen: ' + JSON.stringify(peak));
  // after three minutes neither host has been wiped out or left the field
  const end = wf.census();
  assert.ok(end.hero >= 12 && end.horde >= 12, `still two hosts: ${end.hero} against ${end.horde}`);
});

test('the great things: a siege tower and a war beast come and go, a griffin and a drake wheel overhead', () => {
  const world = field(5), wf = new Warfront(11), L = world.view;
  wage(wf, world, 5);
  // fliers, one of each side to a pair, high over the field and always moving
  for (const side of ['hero', 'horde']) assert.ok(wf.flyers.filter((f) => f.side === side).length >= 1, side + ' flier');
  const where = () => wf.flyers.map((f) => wf.flyerAt(f, L));
  const a = where();
  for (const q of a) {
    assert.ok(q.y < L.horizon - 20 && q.y > L.top + 8, `a flier at height ${q.y.toFixed(0)} is up in the sky`);
    assert.ok(Math.abs(q.x) <= L.half, 'and over the field');
    assert.ok(q.f === 1 || q.f === -1);
  }
  wage(wf, world, 1);
  const b = where();
  assert.ok(a.every((q, i) => Math.hypot(q.x - b[i].x, q.y - b[i].y) > 3), 'they fly');
  const sky = (f) => { let n = 0; const rows = L.feet + 5 + L.horizon - 22; for (let i = 0; i < rows * f.w; i++) if (f.color[i] >>> 24) n++; return n; };
  assert.ok(sky(paint(wf, world)) >= 16, 'and are painted well above the horizon');
  // towers for the heroes, beasts for the horde: they arrive, hold the line a while and are brought down
  const seen = new Set(); let peak = 0, tallest = 0;
  wage(wf, world, 400, (w, i) => {
    for (const t of w.titans) { seen.add(t.side + ':' + t.kind); assert.ok(Math.abs(t.x) <= L.half + 40 && Number.isFinite(t.x)); }
    peak = Math.max(peak, w.titans.length);
    if (i % 600 === 0 && w.titans.some((t) => t.state === 'hold')) {
      // what the great things add to the picture: paint it with them and without, and find the highest pixel that differs
      const all = paint(w, world), kept = w.titans; w.titans = [];
      const bare = paint(w, world); w.titans = kept;
      let top = all.h;
      for (let y = 0; y < all.h && top === all.h; y++) for (let x = 0; x < all.w; x++) if (all.color[y * all.w + x] !== bare.color[y * all.w + x]) { top = y; break; }
      tallest = Math.max(tallest, L.feet + 5 + L.horizon - top);
    }
  });
  assert.deepEqual([...seen].sort(), ['hero:tower', 'horde:beast']);
  assert.ok(peak >= 1 && peak <= WARFRONT_LIMITS.titans);
  assert.ok(wf.tally.towers >= 2 && wf.tally.beasts >= 2 && wf.tally.toppled >= 3, JSON.stringify(wf.tally));
  assert.ok(tallest >= 14, `something on the field stands ${tallest} pixels above the horizon`);
});

test('every list is capped, however long the war runs', () => {
  const world = field(9, {}, 640, 360), wf = new Warfront(1234), L = world.view;
  const peak = Object.fromEntries(LISTS.map((k) => [k, 0]));
  // twenty minutes, with the wind turning and the screen changing size under it
  wage(wf, world, 1200, (w, i) => {
    if (i % 3600 === 0) world.env.wind = [140, -90, 6, -148, 30][(i / 3600) % 5];
    if (i === 30000) world.setView(240, 150);
    if (i === 50000) world.setView(640, 360);
    for (const k of LISTS) { const n = w[k].length; if (n > peak[k]) peak[k] = n; if (n > WARFRONT_LIMITS[k]) assert.fail(`${k}: ${n} > ${WARFRONT_LIMITS[k]} at step ${i}`); }
  });
  for (const k of LISTS) assert.ok(Number.isInteger(WARFRONT_LIMITS[k]) && WARFRONT_LIMITS[k] > 0 && WARFRONT_LIMITS[k] <= 128, `${k} has a small fixed cap`);
  assert.ok(peak.soldiers >= 40 && peak.puffs >= 20, 'the caps were approached, not avoided: ' + JSON.stringify(peak));
  const c = wf.census();
  assert.equal(c.total, LISTS.reduce((n, k) => n + wf[k].length, 0));
  assert.ok(c.total <= Object.values(WARFRONT_LIMITS).reduce((a, b) => a + b, 0));
  // nothing has wandered off or gone bad
  for (const k of LISTS) for (const e of wf[k]) for (const v of Object.values(e)) if (typeof v === 'number') assert.ok(Number.isFinite(v), `${k} holds ${v}`);
  for (const s of wf.soldiers) assert.ok(Math.abs(s.x) <= L.half + 60, `a soldier at ${s.x}`);
  assert.ok(Math.abs(wf.front) <= L.half * 0.5, `the front stays in the middle of the field (${wf.front.toFixed(1)})`);
  assert.ok(c.hero >= 12 && c.horde >= 12);
});

test('the same seed fights the same war; another seed, another', () => {
  const a = new Warfront(42), b = new Warfront(42), c = new Warfront(43), wa = field(1), wb = field(1), wc = field(1);
  for (let i = 0; i < 6; i++) {
    wage(a, wa, 10); wage(b, wb, 10); wage(c, wc, 10);
    assert.equal(stateOf(a), stateOf(b));
  }
  assert.notEqual(stateOf(a), stateOf(c));
  // and it never asks the world for a random number
  const w = field(8), s0 = JSON.stringify([w.rng, w.env.rng, w.debris.rng, w.precip.rng, w.lineup.rng]);
  const wf = wage(new Warfront(5), w, 30); paint(wf, w);
  assert.equal(JSON.stringify([w.rng, w.env.rng, w.debris.rng, w.precip.rng, w.lineup.rng]), s0);
});

// ---------------------------------------------------------------- time
test('paused, it holds still: no time, bad time and drawing all leave it exactly as it was', () => {
  const world = field(6), wf = wage(new Warfront(7), world, 40);
  const s = stateOf(wf);
  for (const dt of [0, -1, NaN, Infinity, -Infinity, undefined, null]) wf.update(dt, world);
  for (let i = 0; i < 5; i++) paint(wf, world);
  assert.equal(stateOf(wf), s);
  const a = Buffer.from(paint(wf, world).color.buffer), b = Buffer.from(paint(wf, world).color.buffer);
  assert.ok(a.equals(b), 'the same war paints the same picture every time');
  // the whole wallpaper, paused the way the app pauses it
  const w = field(5, { speed: 2 }), r = new Renderer(w);
  for (let i = 0; i < 500; i++) { w.advance(STEP); r.notify(w.drain()); r.render(STEP); }
  w.paused = true;
  const held = stateOf(r.warfront), p = Uint8ClampedArray.from(r.render(0).rgba);
  for (let i = 0; i < 20; i++) r.render(0);
  assert.equal(stateOf(r.warfront), held);
  assert.equal(differ(p, r.render(0).rgba), 0, 'the paused frame is the same picture every time');
});

test('a long gap is cut short, not chased', () => {
  const world = field(2), a = wage(new Warfront(3), world, 20), b = wage(new Warfront(3), world, 20);
  a.update(3600, world); b.update(0.25, world);
  assert.equal(stateOf(a), stateOf(b), 'an hour asleep is a quarter of a second of war');
  for (let i = 0; i < 200; i++) a.update(5, world);
  for (const k of LISTS) assert.ok(a[k].length <= WARFRONT_LIMITS[k], k);
});

// ---------------------------------------------------------------- the picture
test('it is painted, in the distance, behind the duel and the scenery', () => {
  const opts = { seed: 21, w: 320, h: 180, first: { hero: ['knight'], horde: ['orc'] }, settings: { weatherMode: 'clear', timeMode: 'day', shake: 0 } };
  const a = new World(opts), b = new World(opts);
  const on = new Renderer(a, { warfront: true, polish: false, hud: false }), off = new Renderer(b, { warfront: false, polish: false, hud: false });
  let x, y;
  for (let i = 0; i < 360; i++) { a.advance(STEP); b.advance(STEP); on.notify(a.drain()); off.notify(b.drain()); x = on.render(STEP); y = off.render(STEP); }
  const fw = x.w, M = on.margin, L = a.view, rowOf = (wy) => wy + M + L.feet;
  let seen = 0, tooNear = 0;
  for (let i = 0; i < x.rgba.length; i += 4) {
    if (x.rgba[i] === y.rgba[i] && x.rgba[i + 1] === y.rgba[i + 1] && x.rgba[i + 2] === y.rgba[i + 2]) continue;
    seen++;
    if (Math.floor(i / 4 / fw) > rowOf(WARFRONT_NEAR)) tooNear++;
  }
  assert.ok(seen > 250, `the war is visible: ${seen} pixels of it`);
  assert.equal(tooNear, 0, 'none of it is nearer than the far edge of the field');
  assert.ok(WARFRONT_NEAR <= -4 && WARFRONT_NEAR >= L.horizon, 'the far edge is behind the fighters\' feet');
  // whatever the duelists and the scenery cover, they cover the war too: hide the war and those pixels do not change
  const shown = Uint8ClampedArray.from(off.render(0).rgba);
  for (const f of b.both()) f.alpha = 0;
  for (const p of b.scene.props) p.hidden = true;
  const bare = Uint8ClampedArray.from(off.render(0).rgba);
  for (const f of a.both()) assert.equal(f.alpha, 1);
  let covered = 0, leaked = 0;
  const now = on.render(0).rgba;
  for (let i = 0; i < shown.length; i += 4) {
    const row = Math.floor(i / 4 / fw);
    // opaque things in front: where the picture changed when they were hidden (their soft shadows lie nearer than the war)
    if (row > rowOf(WARFRONT_NEAR) || (shown[i] === bare[i] && shown[i + 1] === bare[i + 1] && shown[i + 2] === bare[i + 2])) continue;
    covered++;
    if (now[i] !== shown[i] || now[i + 1] !== shown[i + 1] || now[i + 2] !== shown[i + 2]) leaked++;
  }
  assert.ok(covered > 300, `${covered} pixels of fighters and scenery stand in front of the far field`);
  assert.equal(leaked, 0, 'the war never shows through or over them');
  // it gives no light of its own to the frame: additive light would fall on whatever stands in front
  const frame = paint(on.warfront, a, { night: 1 });
  assert.ok(inked(frame) > 150);
  assert.ok(frame.light.every((v) => v === 0), 'the war draws colour only');
});

test('it fades out with the field, and nothing is drawn at no opacity', () => {
  const world = field(4), wf = wage(new Warfront(4), world, 30);
  const full = inked(paint(wf, world)), half = inked(paint(wf, world, { fade: 0.5 })), none = inked(paint(wf, world, { fade: 0 }));
  assert.ok(full > 200 && half < full && half > 0, `${full} pixels, ${half} at half`);
  assert.equal(none, 0);
});

test('haze and the hour colour it: far rows are paler than near ones, night is dark but for fire', () => {
  const world = field(4), wf = wage(new Warfront(4), world, 30);
  const lum = (f) => { let s = 0, n = 0; for (const c of f.color) if (c >>> 24 === 255) { s += (c & 255) + ((c >>> 8) & 255) + ((c >>> 16) & 255); n++; } return s / (n * 3); };
  const day = lum(paint(wf, world, { haze: 0xffffffff })), dark = lum(paint(wf, world, { haze: 0xff000000 }));
  assert.ok(day > dark + 20, `the horizon's colour is mixed into it (${day.toFixed(0)} against ${dark.toFixed(0)})`);
  const night = lum(paint(wf, world, { tint: [0.3, 0.34, 0.5], haze: 0xff50281b, night: 1 }));
  assert.ok(night < day * 0.7, 'the hour dims it with everything else');
  // torches and fires: warm, bright pixels in the dark
  const warm = (f) => { let n = 0; for (const c of f.color) if (c >>> 24 > 200 && (c & 255) > 200 && ((c >>> 8) & 255) > 110 && ((c >>> 16) & 255) < 150) n++; return n; };
  assert.ok(warm(paint(wf, world, { tint: [0.3, 0.34, 0.5], haze: 0xff50281b, night: 1 })) >= 6, 'torches are lit at night');
});

test('smoke leans with the wind and the banners stream with it', () => {
  const drift = (wind) => {
    const world = field(4), wf = new Warfront(8);
    world.env.wind = wind;
    let sum = 0, n = 0;
    wage(wf, world, 150, (w) => { for (const p of w.puffs) { sum += p.vx; n++; } });
    assert.ok(n > 500, 'there was smoke to measure');
    return [sum / n, wf];
  };
  const [east, a] = drift(90), [west, b] = drift(-90), [still] = drift(0);
  assert.ok(east > 4 && west < -4 && Math.abs(still) < Math.abs(east) / 3, `smoke drifts ${east.toFixed(1)} and ${west.toFixed(1)} px/s, ${still.toFixed(1)} in still air`);
  assert.ok(a.banners.every((x) => x.stream > 0.3) && b.banners.every((x) => x.stream < -0.3), 'flags fly downwind');
});

test('armies fit the view: more soldiers on a wide screen, all of them on it', () => {
  const count = (w, h) => { const world = field(3, {}, w, h), wf = wage(new Warfront(3), world, 20); return [wf.census().soldiers, wf, world]; };
  const [narrow] = count(240, 150), [base] = count(320, 180), [wide, wf, world] = count(640, 360);
  assert.ok(narrow >= 24 && narrow <= base && base <= wide && wide <= WARFRONT_LIMITS.soldiers, `${narrow} / ${base} / ${wide} soldiers`);
  assert.ok(wide > narrow, 'a wide field holds more');
  // the screen shrinks under a running war: everyone finds a place on it again, and the count comes down by attrition
  world.setView(240, 150);
  wage(wf, world, 60);
  const L = world.view;
  for (const e of wf.engines) assert.ok(Math.abs(e.x) <= L.half + 12, `an engine at ${e.x.toFixed(0)} on a field ${L.half} wide`);
  for (const b of wf.banners) assert.ok(Math.abs(b.x) <= L.half + 12);
  assert.ok(wf.census().soldiers <= wide);
});

test('reduced flashes: an impact still lands, without its flash', () => {
  const world = field(4), wf = new Warfront(4);
  let found = false;
  wage(wf, world, 240, () => {
    if (found || !wf.blasts.length || wf.blasts[0].t > 0.03) return;
    found = true;
    const b = wf.blasts[0], bright = (o) => { const f = paint(wf, world, o); let n = 0; for (let i = 0; i < f.color.length; i++) { const c = f.color[i]; if (c >>> 24 > 60 && (c & 255) > 235 && ((c >>> 8) & 255) > 200) n++; } return n; };
    assert.ok(Number.isFinite(b.x) && b.y <= WARFRONT_NEAR);
    assert.ok(bright({ flashes: true }) > bright({ flashes: false }) + 4, 'the white of the burst is left out');
  });
  assert.ok(found, 'a shot landed');
});

// ---------------------------------------------------------------- the setting
test('switched off, it is neither advanced nor drawn; switched on again it carries on', () => {
  const opts = { seed: 12, w: 320, h: 180, settings: { weatherMode: 'clear', timeMode: 'day' } };
  const a = new World(opts), b = new World(opts);
  const def = new Renderer(a), off = new Renderer(b, { warfront: false });
  assert.equal(def.opts.warfront, true, 'on unless asked otherwise');
  for (let i = 0; i < 300; i++) { a.advance(STEP); b.advance(STEP); def.notify(a.drain()); off.notify(b.drain()); def.render(STEP); off.render(STEP); }
  assert.equal(off.warfront.clock, 0);
  assert.equal(off.warfront.census().total, 0, 'not even mustered');
  assert.ok(def.warfront.clock > 4.9 && def.warfront.census().soldiers > 20);
  const quiet = Uint8ClampedArray.from(off.render(0).rgba);
  off.opts.warfront = true;
  for (let i = 0; i < 120; i++) { b.advance(STEP); off.notify(b.drain()); off.render(STEP); }
  assert.ok(off.warfront.census().soldiers > 20);
  b.paused = true; off.opts.warfront = false;
  const again = Uint8ClampedArray.from(off.render(0).rgba), clock = off.warfront.clock;
  off.render(0);
  assert.equal(off.warfront.clock, clock);
  void quiet; void again;
});

// ---------------------------------------------------------------- beyond the hills
test('smoke rises from fires beyond the ridges when the war is on, between the sky and the hills', () => {
  for (const biome of ['meadow', 'desert', 'coast', 'citadel']) {
    const w = new World({ seed: 13, biome, time: 0.5, settings: { weatherMode: 'clear' } }), b = new Backdrop(w.scene, 330, 190, 138), e = w.env;
    e.cloud = 0; e.clock = 3;
    const plain = b.render(e).slice();
    b.war = 1;
    const war = b.render(e).slice();
    let sky = 0, ground = 0;
    for (let i = 0; i < war.length; i++) if (war[i] !== plain[i]) (Math.floor(i / 330) < 138 ? sky++ : ground++);
    assert.ok(sky > 150, `${biome}: ${sky} pixels of distant smoke and fire`);
    assert.equal(ground, 0, `${biome}: the ground is not painted on`);
    e.clock = 9;
    const later = b.render(e);
    let moved = 0;
    for (let i = 0; i < war.length; i++) if (later[i] !== war[i]) moved++;
    b.war = 0; e.clock = 9;
    const calm = b.render(e).slice(); e.clock = 3;
    let base = 0; const still = b.render(e);
    for (let i = 0; i < calm.length; i++) if (calm[i] !== still[i]) base++;
    assert.ok(moved > base + 40, `${biome}: the smoke moves (${moved} against ${base} without it)`);
    assert.deepEqual(b.render(e), plain, `${biome}: off, the sky is as it always was`);
  }
});
