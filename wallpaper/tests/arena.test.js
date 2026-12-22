// Sovereign arenas, area spells and summoned minions. Everything here runs the real engine and the real painters:
// no stubs, no edited counters. Positions are set by hand only to put a fighter inside or outside a footprint.
import test from 'node:test';
import assert from 'node:assert/strict';
import {World, STEP} from '../js/engine/world.js';
import {Rift, LORDS, MINIONS, SPELLS, CAPS, RISE, LOCK, themeOf} from '../js/engine/rift.js';
import {LIMITS} from '../js/engine/physics.js';
import {Renderer} from '../js/render/renderer.js';
import {makeRealm, realmBackground, drawRift, drawHazards, drawAmbience, drawSovereign, ARENAS} from '../js/render/rift.js';
import {createFrame,painterFor} from '../../src/core/index.js';
import {soundFor} from '../js/audio/mapping.js';
import {VOICE_IDS, CAST_IDS} from '../js/audio/synth.js';
import {BOSS_THEMES} from '../js/audio/tracks.js';

const KINDS = {regent:['pillars','quake','prism'], moth:['tide','meteors','nova'], frost:['breath','icefall','glacier'], serpent:['collapse','fangs','gaze'], plague:['miasma','burst','spew']};
const FIVE = Object.keys(KINDS);
const ALL_SPELLS = Object.values(KINDS).flat();
const ALL_MINIONS = FIVE.flatMap(k => MINIONS[k] ?? []);
const lordOf = spell => FIVE.find(k => KINDS[k].includes(spell));
const pairs = list => list.flatMap((a, i) => list.slice(i + 1).map(b => [a, b]));

function arena(kind, seed = 42) {
  // a knight and an orc: two ordinary grounded fighters, so geometry does not depend on the shuffle
  const w=new World({seed, first:{hero:['knight'], horde:['orc']}}); for(let i=0;i<100;i++) w.advance(STEP);
  const r=w.rift=new Rift(w,null,kind); r.phase='fight';
  for(const f of w.both()){ f.py=0; f.px=f.side==='hero'?-62:62; f.state='idle'; f.hp=f.maxHp; }
  assert.equal(w.both().length,2); assert.equal(r.boss.kind,kind); w.drain(); return {w,r};
}
function ink(r, quiet = false) { const frame=createFrame(320,180,-160,-140); drawHazards(painterFor(frame),r,quiet); return Buffer.from(frame.color.buffer).toString('base64'); }
const hp=w=>w.both().map(f=>f.hp);
/** Ten real duel defeats: the world itself opens the gate. kind: which sovereign answers (default: the seeded deck's first). */
function encounter(seed, settings = {}, kind = null) {
  const w = new World({seed, settings, first: kind ? {rift:[kind]} : undefined});
  for (let i = 0; i < 10; i++) { const f = w.fighters.hero; w.damage(f, f.hp); if (i < 9) for (let n = 0; n < 145; n++) w.advance(STEP); }
  assert.equal(w.rift?.phase, 'entry'); if (kind) assert.equal(w.rift.boss.kind, kind); return w;
}
const red = c => c & 255, green = c => (c >>> 8) & 255, blue = c => (c >>> 16) & 255;

// ---------------------------------------------------------------- the five sovereigns
test('five sovereigns, each with a name, an arena, resistances, spells, a pack and a theme of its own',()=>{
  assert.deepEqual(LORDS.map(l => l.kind).sort(), [...FIVE].sort());
  for (const key of ['kind','name','arena']) assert.equal(new Set(LORDS.map(l => l[key])).size, 5, `${key} is unique`);
  assert.equal(new Set(LORDS.map(l => [l.physical, l.magical].join())).size, 5, 'no two resist alike');
  assert.equal(new Set(LORDS.flatMap(l => l.spells)).size, 15, 'no spell is shared');
  for (const l of LORDS) {
    assert.ok(l.maxHp >= 700 && l.maxHp <= 1000, `${l.kind} has ${l.maxHp} hit points`);
    assert.ok(l.physical > 0 && l.physical < .6 && l.magical > 0 && l.magical < .6 && Math.abs(l.physical - l.magical) >= .05, `${l.kind} resists ${l.physical} / ${l.magical}`);
    assert.ok(l.volley >= 4 && l.volley <= 9); assert.equal(l.spells.length, 3); assert.equal(MINIONS[l.kind].length, 4);
    assert.equal(ARENAS[l.kind].name, l.arena); assert.equal(ARENAS[l.kind].tint.length, 3);
    assert.ok(BOSS_THEMES[l.kind]?.title, `${l.kind} has a theme`); assert.equal(BOSS_THEMES[l.kind].id, 'rift-' + l.kind);
  }
  // a physical fighter and a caster do not both find the same sovereign easiest
  const soft = key => LORDS.reduce((a, b) => (a[key] < b[key] ? a : b)).kind; assert.notEqual(soft('physical'), soft('magical'));
  assert.equal(new Set(Object.values(BOSS_THEMES).map(t => t.title)).size, Object.keys(BOSS_THEMES).length);
});

test('the gate deals every sovereign once before any returns, never the same twice running, from the seed alone',()=>{
  const orders = new Set();
  for (const seed of [1, 7, 29, 80, 4242]) {
    const a = new World({seed}), b = new World({seed}), order = [];
    for (let i = 0; i < 30; i++) { const k = a.nextLord(); assert.equal(b.nextLord(), k, 'the same seed sends the same sovereigns'); order.push(k); a.lastBoss = b.lastBoss = k; }
    for (let i = 0; i < 30; i += 5) assert.deepEqual(order.slice(i, i + 5).sort(), [...FIVE].sort(), `gates ${i + 1} to ${i + 5} are the five sovereigns`);
    for (let i = 1; i < 30; i++) assert.notEqual(order[i], order[i - 1]);
    orders.add(order.slice(0, 5).join());
  }
  assert.ok(orders.size >= 3, 'different seeds meet them in different orders');
  // a demo or a test may name who answers first; after that the deck carries on
  const w = new World({seed:5, first:{rift:['plague','frost']}}); assert.deepEqual([w.nextLord(), w.nextLord()], ['plague','frost']); assert.ok(FIVE.includes(w.nextLord()));
  // drawing sovereigns does not disturb the duel: the fight's own dice are separate
  const x = new World({seed:9}), y = new World({seed:9}); for (let i = 0; i < 7; i++) y.nextLord();
  for (let i = 0; i < 600; i++) { x.advance(STEP); y.advance(STEP); } assert.deepEqual(hp(x), hp(y)); assert.deepEqual(x.stats, y.stats);
});

test('five sovereign silhouettes: none shaped like another, each lifts to cast and holds still on request',()=>{
  const masks = {};
  for (const kind of FIVE) {
    const {w,r}=arena(kind), pic = quiet => { const f=createFrame(320,180,-160,-150); drawSovereign(painterFor(f),r,quiet); return f.color; };
    r.time = 1; const idle = pic(false), mask = idle.map(c => (c >>> 24 ? 1 : 0)), area = mask.reduce((a,b) => a + b, 0);
    assert.ok(area > 1500, `${kind} is a large figure (${area} pixels)`); assert.ok(new Set(idle).size >= 6, `${kind} is shaded in several colours`);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9; mask.forEach((m, i) => { if (m) { const x = i % 320, y = (i / 320) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); } });
    assert.ok(x1 - x0 >= 40 && 150 - y0 >= r.height * .7, `${kind} fills the gate (${x1 - x0} wide, ${150 - y0} tall)`);
    masks[kind] = mask;
    const quiet = Buffer.from(pic(true).buffer).toString('base64'); r.time = 2.7;
    assert.notDeepEqual(pic(false), idle, `${kind} moves`); assert.equal(Buffer.from(pic(true).buffer).toString('base64'), quiet, `${kind} holds still for reduced motion`);
    r.time = 1; r.cast(w, r.boss.spells[0]); r.sigil.age = r.sigil.end / 2; assert.notDeepEqual(pic(false), idle, `${kind} lifts to cast`);
  }
  for (const [a, b] of pairs(FIVE)) {
    let either = 0, differ = 0; for (let i = 0; i < masks[a].length; i++) { if (masks[a][i] || masks[b][i]) either++; if (masks[a][i] !== masks[b][i]) differ++; }
    assert.ok(differ / either > .25, `${a} and ${b} share too much outline (${(differ / either).toFixed(2)})`);
  }
});

// ---------------------------------------------------------------- arenas
test('same viewport switches arena plates and blends through intermediate colours',()=>{
  const {w}=arena('regent'), painter=new Renderer(w); painter.render(0); const first=painter.realm.plate;
  w.rift=new Rift(w,'regent'); painter.render(0); const other=painter.realm;
  assert.ok(first.filter((p,i)=>p!==other.plate[i]).length>first.length*.5);
  const mid=realmBackground(other,first,.5); assert.ok(mid.some((p,i)=>p!==first[i] && p!==other.plate[i]));
});

test('each sovereign owns a recognisable arena: brass hall, moonlit canopy, glacier, void and ossuary',()=>{
  const plates = {};
  for (const kind of FIVE) {
    const {w,r}=arena(kind), painter=new Renderer(w); painter.render(0);
    assert.equal(painter.realm.kind, kind);
    assert.equal(r.boss.arena, ARENAS[kind].name); assert.ok(ARENAS[kind].name.length > 5);
    plates[kind] = painter.realm.plate;
    assert.ok(plates[kind].every(c => c >>> 24 === 255), 'the plate is opaque: no field shows through');
    assert.deepEqual(makeRealm(painter.frame, w.view, kind).plate, plates[kind], 'the same arena is painted the same way every time');
    assert.ok(new Set(plates[kind]).size >= 24, 'a painted scene, not a flat fill');
  }
  assert.equal(new Set(FIVE.map(k => ARENAS[k].name)).size, 5);
  const mean = (plate, of) => { let s = 0; for (const c of plate) s += of(c); return s / plate.length; };
  const warmth = plate => mean(plate, c => red(c) - blue(c)), light = plate => mean(plate, c => (red(c) + green(c) + blue(c)) / 3);
  const violet = plate => mean(plate, c => (red(c) + blue(c)) / 2 - green(c)), bile = plate => mean(plate, c => green(c) - blue(c));
  assert.ok(warmth(plates.regent) > 15, `the Regent's hall is warm (${warmth(plates.regent).toFixed(1)})`);
  assert.ok(warmth(plates.moth) < -15, `Vesper's canopy is cold (${warmth(plates.moth).toFixed(1)})`);
  assert.ok(warmth(plates.frost) < -15 && light(plates.frost) > light(plates.moth) + 50, `the glacier is cold and bright (${warmth(plates.frost).toFixed(1)}, light ${light(plates.frost).toFixed(0)} against the canopy's ${light(plates.moth).toFixed(0)})`);
  assert.ok(violet(plates.serpent) > 12 && light(plates.serpent) < 70, `the void is violet and dark (${violet(plates.serpent).toFixed(1)}, light ${light(plates.serpent).toFixed(0)})`);
  for (const k of FIVE) if (k !== 'serpent') assert.ok(violet(plates[k]) < violet(plates.serpent) - 8, `${k} is not violet`);
  assert.ok(bile(plates.plague) > 25 && green(0) === 0, `the ossuary is the colour of bile (${bile(plates.plague).toFixed(1)})`);
  for (const k of ['moth','frost','serpent']) assert.ok(bile(plates[k]) < bile(plates.plague) - 20, `${k} is not bile green`);
  const greenest = plate => mean(plate, c => green(c) - Math.max(red(c), blue(c)));
  for (const k of FIVE) if (k !== 'plague') assert.ok(greenest(plates[k]) < greenest(plates.plague) - 6, `${k} is less green than the ossuary`);
  // sky and floor are both different places, not one floor under two skies
  const n = plates.regent.length, half = n >> 1, differ = (p, q, a, b) => { let d = 0; for (let i = a; i < b; i++) if (p[i] !== q[i]) d++; return d / (b - a); };
  for (const [a, b] of pairs(FIVE)) {
    assert.ok(differ(plates[a], plates[b], 0, half) > .5, `${a} and ${b} have different skies`);
    assert.ok(differ(plates[a], plates[b], Math.floor(n * .82), n) > .5, `${a} and ${b} have different floors`);
    // and not one picture in two tints: the shapes painted on them differ too
    const edges = p => { const e = new Uint8Array(n); for (let i = 1; i < n; i++) e[i] = p[i] !== p[i - 1] ? 1 : 0; return e; }, ea = edges(plates[a]), eb = edges(plates[b]);
    let either = 0, both = 0; for (let i = 0; i < n; i++) { if (ea[i] || eb[i]) either++; if (ea[i] && eb[i]) both++; }
    assert.ok(both / either < .5, `${a} and ${b} are drawn with different shapes (${(both / either).toFixed(2)} of their outlines coincide)`);
  }
});

test('entering and leaving every arena cross-fades: no frame jumps, the field returns',()=>{
  // mean change of a colour channel (0..255) between two pictures
  const mean = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i+1] - b[i+1]) + Math.abs(a[i+2] - b[i+2]); return s / (a.length / 4 * 3); };
  const seen = new Set();
  for (const [seed, kind] of [[29, null], [7, null], [29, 'frost'], [7, 'serpent'], [29, 'plague'], [7, 'regent'], [29, 'moth']]) {
    // Isolate the arena dissolve from independent, short-lived spawn showcase effects.
    const w = encounter(seed, {weatherMode:'clear', shake:0, flair:false}, kind), painter = new Renderer(w, {polish:false, flashes:false, hud:false});
    const shot = () => Uint8ClampedArray.from(painter.render(1/10).rgba);
    seen.add(w.rift.boss.kind);
    const field = shot(); let prev = field, worst = 0, veil = w.rift.veil, steps = 0;
    for (let i = 0; i < 45; i++) {
      for (let n = 0; n < 6; n++) w.advance(STEP);
      const now = shot(), d = mean(prev, now); worst = Math.max(worst, d); prev = now; if (d > 6) steps++;
      assert.ok(w.rift.veil >= veil - 1e-9, 'the veil only closes on the way in'); veil = w.rift.veil;
    }
    assert.equal(w.rift.phase, 'fight'); assert.equal(veil, 1); assert.equal(painter.realm.kind, w.rift.boss.kind);
    const whole = mean(field, prev); assert.ok(whole > 60, `the arena replaced the field (${whole.toFixed(1)})`);
    // a cut would put the whole change (60 to 140 here) into one tenth of a second; the dissolve spreads it over two seconds
    assert.ok(worst < 24 && worst < whole * .3, `largest tenth-of-a-second step on the way in was ${worst.toFixed(1)} of ${whole.toFixed(1)}`);
    assert.ok(steps >= 12, 'the change is spread over many frames');
    const hall = prev; w.rift.hit(w, w.rift.boss, 1e6, 'fire'); assert.equal(w.rift.phase, 'exit'); worst = 0;
    for (let i = 0; i < 40 && w.rift; i++) {
      for (let n = 0; n < 6; n++) w.advance(STEP);
      assert.ok(!w.rift || w.rift.veil <= veil + 1e-9, 'and only opens on the way out'); veil = w.rift?.veil ?? 0;
      const now = shot(); worst = Math.max(worst, mean(prev, now)); prev = now; // the last of these is the first frame without the arena
    }
    assert.equal(w.rift, null); assert.ok(worst < 24 && worst < whole * .3, `largest step on the way out was ${worst.toFixed(1)}`);
    assert.ok(mean(hall, prev) > 60, 'the arena is gone');
    for (let n = 0; n < 6; n++) w.advance(STEP); assert.ok(mean(prev, shot()) < 24, 'and the ordinary battlefield carries on');
  }
  assert.equal(seen.size, 5, 'all five arenas were walked into and out of');
});

test('each arena has living detail of its own, which holds still for reduced motion',()=>{
  const still = {};
  for (const kind of FIVE) {
    const {r}=arena(kind), pic = (draw, quiet) => { const f=createFrame(320,180,-160,-140); draw(painterFor(f),r,quiet); return Buffer.from(f.color.buffer).toString('base64'); };
    const empty = Buffer.from(createFrame(320,180,-160,-140).color.buffer).toString('base64');
    r.time = 1; const a = pic(drawAmbience,false); still[kind] = pic(drawAmbience,true); const whole = pic(drawRift,false), wholeStill = pic(drawRift,true);
    assert.notEqual(a, empty, 'something is painted'); r.time = 2.3;
    assert.notEqual(pic(drawAmbience,false), a, 'and it moves'); assert.equal(pic(drawAmbience,true), still[kind], 'unless motion is reduced');
    assert.notEqual(pic(drawRift,false), whole); assert.equal(pic(drawRift,true), wholeStill, 'the gate and the sovereign hold still too');
  }
  assert.equal(new Set(Object.values(still)).size, 5, 'the five halls are furnished differently');
});

// ---------------------------------------------------------------- area spells
test('each sovereign knows three different area spells, and only its own',()=>{
  for (const lord of LORDS) {
    assert.deepEqual([...lord.spells].sort(), [...KINDS[lord.kind]].sort());
    // (a lingering spell is weighed by everything it does to a fighter who stays in it)
    for (const k of lord.spells) { const all = SPELLS[k].dmg * (SPELLS[k].ticks ?? 1); assert.ok(all >= 8 && all <= 18 && SPELLS[k].dmg >= 3, `${k} takes ${all}`); assert.ok(SPELLS[k].name.length > 3 && SPELLS[k].element); }
  }
  assert.equal(ALL_SPELLS.length, 15); assert.equal(new Set(ALL_SPELLS.map(k => SPELLS[k].name)).size, 15);
  assert.ok(new Set(ALL_SPELLS.map(k => SPELLS[k].element)).size >= 7, 'the fifteen spells are of many elements');
});

for(const kind of ALL_SPELLS) test(`${kind}: footprint is visible before impact, samples both live positions, then expires`,()=>{
  for(const safe of [false,true]) {
    const {w,r}=arena(lordOf(kind)), blank=ink(r), start=hp(w);
    r.cast(w,kind); const s=r.sigil, z=s.zones[0]; assert.ok(z.at>=.8); assert.notEqual(ink(r),blank);
    for(const f of w.both()) f.px=z.x; if(safe) w.fighters.horde.px=2000;
    r.resolveSpell(w,z.at-.01); assert.deepEqual(hp(w),start); const warning=ink(r);
    r.resolveSpell(w,.02); assert.ok(w.fighters.hero.hp<start[0]); assert.equal(w.fighters.horde.hp===start[1],safe);
    assert.notEqual(ink(r),warning); const end=hp(w); r.resolveSpell(w,.05); assert.deepEqual(hp(w),end);
    r.resolveSpell(w,5); assert.equal(r.sigil,null);
  }
});

test('the warning is readable without motion and never needs a flash',()=>{
  for (const kind of ALL_SPELLS) {
    const {w,r}=arena(lordOf(kind)), blank = ink(r, true); r.cast(w,kind);
    assert.notEqual(ink(r, true), blank, `${kind} shows its footprint with reduced motion`);
    // the still warning does not blink: with motion reduced the same moment always paints the same picture
    r.resolveSpell(w,.3); const a = ink(r, true); r.time += .37; assert.equal(ink(r, true), a);
  }
});

test('meteor trails descend before distinct staggered landings, not a single simultaneous burst',()=>{
  const {w,r}=arena('moth'); r.cast(w,'meteors'); const zones=r.sigil.zones;
  assert.ok(zones.length>=4 && zones.length<=6); assert.equal(new Set(zones.map(z=>z.at)).size,zones.length);
  const pic=ink(r); r.resolveSpell(w,.55); assert.notEqual(pic,ink(r));
  const last=zones.at(-1), f=w.fighters.hero; f.px=last.x; const old=f.hp;
  assert.ok(zones.slice(0,-1).every(z=>Math.abs(z.x-last.x)>z.radius));
  r.resolveSpell(w,last.at-.56); assert.equal(f.hp,old); r.resolveSpell(w,.02); assert.ok(f.hp<old);
});

test('meteors are aimed at where both factions stand, and each landing is a real explosion',()=>{
  const {w,r}=arena('moth'); r.cast(w,'meteors'); const zones=r.sigil.zones, blasts=w.stats.blasts, start=hp(w);
  for (const f of w.both()) assert.ok(zones.some(z => Math.abs(z.x - f.px) <= 1), `a meteor is aimed at the ${f.side}`);
  assert.ok(zones.every(z => Math.abs(z.x) <= w.view.half), 'every meteor lands on screen');
  const events = []; for (let t = 0; t < 6; t += STEP) { r.resolveSpell(w,STEP); events.push(...w.drain()); }
  assert.equal(r.sigil, null);
  assert.ok(w.both().every((f,i) => f.hp < start[i]), 'hero and horde were both struck where they stood');
  const booms = events.filter(e => e.type === 'blast');
  assert.equal(booms.length, zones.length); assert.equal(w.stats.blasts - blasts, zones.length);
  assert.deepEqual(booms.map(e => e.x).sort((a,b)=>a-b), zones.map(z => z.x).sort((a,b)=>a-b));
  assert.ok(w.decals.length > 0, 'craters are left on the floor'); assert.ok(w.census().particles + w.census().bits > 0, 'debris was thrown');
});

test('quake displaces whole-frame crop only with shake enabled and motion permitted; airborne fighter escapes',()=>{
  for(const [shake,reducedMotion] of [[1,false],[0,false],[1,true]]) {
    const {w,r}=arena('regent'); w.configure({shake,reducedMotion}); const old=hp(w); w.fighters.hero.py=-90;
    r.cast(w,'quake'); r.resolveSpell(w,r.sigil.zones[0].at+.01);
    assert.equal(w.fighters.hero.hp,old[0]); assert.ok(w.fighters.horde.hp<old[1]);
    assert.equal(w.shakeOffset.some(Boolean),!!shake && !reducedMotion); assert.ok(w.shakeOffset.every(x=>Math.abs(x)<=5));
    w.configure({shake:0}); assert.deepEqual(w.shakeOffset,[0,0]);
  }
});

test('the earthquake shakes the whole picture for about a second, inside the spare margin, then is still',()=>{
  // both allies are held (stunned) so that the only thing that can move the picture is the spell itself
  const {w,r}=arena('regent'), painter = new Renderer(w); for (const f of w.both()) f.stun = 1e9;
  r.cast(w,'quake'); const at = r.sigil.zones[0].at; let moved = 0, peak = 0, early = 0;
  for (let i = 0; i < 60 * 5; i++) {
    w.advance(STEP); const [x,y] = w.shakeOffset, far = Math.max(Math.abs(x), Math.abs(y)); peak = Math.max(peak, far);
    assert.ok(far <= painter.margin, 'the crop never leaves the painted buffer');
    if (i * STEP < at - .05) early = Math.max(early, far);
    if (far) moved++;
  }
  assert.ok(early <= 1, `only a faint tremor before the shock (${early})`);
  assert.ok(peak >= 4, `the shock threw the picture ${peak} art pixels`);
  assert.ok(moved >= 30 && moved <= 60 * 3.2, `the picture moved on ${moved} steps`);
  assert.deepEqual(w.shakeOffset, [0,0], 'and it comes to rest');
  // the reduced-motion preference stills it mid-shake as well
  r.sigil = null; r.cast(w,'quake'); for (let i = 0; i < Math.ceil((at + .05) / STEP); i++) w.advance(STEP);
  assert.ok(w.shakeOffset.some(Boolean)); w.configure({reducedMotion:true}); assert.deepEqual(w.shakeOffset,[0,0]);
});

test('the quake is a real shock: it throws what lies on the floor and is heard, but calls no lightning',()=>{
  const {w,r}=arena('regent'); const body = w.bodies.add({sprite:{w:8,h:8,ax:4,ay:8,data:new Uint32Array(64)}, x:-40, y:0, vx:0, vy:0, va:0, kind:'piece'});
  for (let i = 0; i < 120; i++) w.bodies.update(STEP, b => b.floor);
  const rest = [body.x, body.y], bolts = w.stats.bolts, blasts = w.stats.blasts; w.drain();
  r.cast(w,'quake'); const cast = w.drain(); r.resolveSpell(w, r.sigil.zones[0].at + .01); const ev = w.drain();
  assert.ok(cast.some(e => e.type === 'move' && e.move === 'rift-quake' && e.element === 'earth'), 'the cast is announced');
  assert.ok(ev.some(e => e.type === 'thunder' && e.strikes === 0 && e.quake), 'a rumble is heard');
  assert.equal(w.stats.bolts, bolts); assert.equal(w.stats.blasts, blasts + 1);
  for (let i = 0; i < 12; i++) w.bodies.update(STEP, b => b.floor);
  assert.ok(Math.hypot(body.x - rest[0], body.y - rest[1]) > 1, 'a resting body was thrown');
  assert.ok(w.census().particles > 0, 'dust rose');
});

test('tide rolls outward in two low bands; a jump clears it',()=>{
  const {w,r}=arena('moth'); r.cast(w,'tide'); const [inner, outer] = r.sigil.zones, hero = w.fighters.hero, horde = w.fighters.horde;
  assert.equal(r.sigil.zones.length, 2); assert.ok(outer.at > inner.at + .2); assert.ok(outer.radius > inner.radius && outer.inner >= inner.radius - 1);
  hero.px = inner.radius - 6; horde.px = -(inner.radius + 20); const a = hero.hp, b = horde.hp;
  r.resolveSpell(w, inner.at + .01); assert.ok(hero.hp < a); assert.equal(horde.hp, b);
  const mid = hero.hp; r.resolveSpell(w, outer.at - inner.at); assert.ok(horde.hp < b); assert.equal(hero.hp, mid, 'the inner band is not struck twice');
  const again = arena('moth'); again.r.cast(again.w,'tide'); const f = again.w.fighters.hero; f.px = 10; f.py = -40;
  again.r.resolveSpell(again.w, 6); assert.equal(f.hp, f.maxHp, 'an airborne fighter is over the wave');
});

test('prism sweeps across the hall and strikes each fighter once, as the beam reaches them',()=>{
  const {w,r}=arena('regent'); r.cast(w,'prism'); const zones = r.sigil.zones, dir = Math.sign(zones[1].x - zones[0].x);
  assert.ok(zones.length >= 4 && zones.length <= 6);
  for (let i = 1; i < zones.length; i++) { assert.equal(Math.sign(zones[i].x - zones[i-1].x), dir); assert.ok(zones[i].at > zones[i-1].at); assert.ok(Math.abs(zones[i].x - zones[i-1].x) <= zones[i].radius + zones[i-1].radius + 1e-6, 'no gap in the sweep'); }
  assert.ok(Math.min(...zones.map(z => z.x - z.radius)) <= -w.view.half + 20 && Math.max(...zones.map(z => z.x + z.radius)) >= w.view.half - 20, 'the sweep crosses the whole hall');
  const struck = [], before = hp(w);
  for (let t = 0; t < 5; t += STEP) { const was = hp(w); r.resolveSpell(w, STEP); w.both().forEach((f,i) => { if (f.hp < was[i]) struck.push([f.side, r.sigil.age, f.px]); }); if (!r.sigil) break; }
  assert.deepEqual(struck.map(s => s[0]).sort(), ['hero','horde']);
  assert.ok(Math.abs(struck[0][1] - struck[1][1]) > .15, 'the two flanks are reached at different moments');
  for (const [, at, x] of struck) assert.ok(zones.some(z => Math.abs(z.x - x) <= z.radius && Math.abs(z.at - at) < STEP * 1.5), 'struck by the zone that was over them');
  assert.ok(w.both().every((f,i) => before[i] - f.hp === SPELLS.prism.dmg));
});

test('pillars mark where the allies stand; nova detonates one orb over each flank; neither reaches further',()=>{
  let {w,r}=arena('regent'); r.cast(w,'pillars');
  for (const f of w.both()) assert.ok(r.sigil.zones.some(z => Math.abs(z.x - f.px) < 1 && z.at === r.sigil.zones[0].at));
  w.fighters.hero.px += 5; w.fighters.horde.px += r.sigil.zones[0].radius + 3;
  r.resolveSpell(w, r.sigil.zones[0].at + .01);
  assert.ok(w.fighters.hero.hp < w.fighters.hero.maxHp); assert.equal(w.fighters.horde.hp, w.fighters.horde.maxHp, 'stepping off the mark is an escape');
  ({w,r}=arena('moth')); r.cast(w,'nova'); const zones = r.sigil.zones;
  assert.equal(zones.length, 2); assert.ok(zones[0].x * zones[1].x < 0, 'one orb per flank'); assert.ok(zones[1].at > zones[0].at + .3);
  assert.ok(zones.every(z => z.radius >= 28 && z.radius <= 44));
  for (const f of w.both()) { const z = zones.find(z => Math.sign(z.x) === Math.sign(f.px)); f.px = z.x + (z.radius + 2) * Math.sign(z.x); }
  r.resolveSpell(w, 6); assert.ok(w.both().every(f => f.hp === f.maxHp), 'outside the ring nobody is touched');
});


// ---------------------------------------------------------------- the Frost Titan's spells
test('rime breath covers one flank and freezes who it catches; below half strength the other flank follows',()=>{
  let {w,r}=arena('frost'); const hero = w.fighters.hero, horde = w.fighters.horde; horde.hp -= 30; // the knight has more left to lose
  r.cast(w,'breath'); assert.equal(r.sigil.zones.length, 1); const z = r.sigil.zones[0];
  assert.ok(z.x < 0 && Math.abs(hero.px - z.x) <= z.radius, 'it is breathed over the flank of whoever has most left');
  assert.ok(Math.abs(horde.px - z.x) > z.radius, 'the other flank is clear'); assert.ok(z.radius >= r.edge * .4, 'a flank, not a spot');
  const b = horde.hp; r.resolveSpell(w, z.at + .01);
  assert.equal(hero.maxHp - hero.hp, SPELLS.breath.dmg); assert.equal(horde.hp, b);
  assert.ok(hero.statuses.some(s => s.type === 'freeze') && hero.stun > 0, 'caught in it, the knight is frozen'); assert.equal(horde.statuses.length, 0);
  assert.ok(w.decals.some(d => d.kind === 'frost'), 'rime is left on the floor');
  ({w,r}=arena('frost')); r.boss.hp = r.boss.maxHp * .4; r.cast(w,'breath'); const zs = r.sigil.zones;
  assert.equal(zs.length, 2); assert.ok(zs[0].x * zs[1].x < 0 && zs[1].at > zs[0].at + .4, 'then the other flank');
  r.resolveSpell(w, 6); assert.ok(w.both().every(f => f.hp < f.maxHp));
});

test('icefall closes on the middle from both walls, pair by pair, and strikes each fighter once',()=>{
  const {w,r}=arena('frost'); r.cast(w,'icefall'); const zones = r.sigil.zones;
  assert.equal(zones.length, 6);
  for (let i = 0; i < 6; i += 2) { assert.equal(zones[i].at, zones[i + 1].at); assert.ok(Math.abs(zones[i].x + zones[i + 1].x) < 1e-9, 'a mirrored pair'); }
  for (let i = 2; i < 6; i += 2) { assert.ok(zones[i].at > zones[i - 2].at + .2, 'the next pair falls later'); assert.ok(Math.abs(zones[i].x) < Math.abs(zones[i - 2].x), 'and nearer the gate'); }
  const lefts = zones.filter(z => z.x < 0).sort((a, b) => a.x - b.x);
  for (let i = 1; i < lefts.length; i++) assert.ok(lefts[i].x - lefts[i - 1].x <= lefts[i].radius + lefts[i - 1].radius + 1e-6, 'no gap between the rows');
  assert.ok(lefts[0].x - lefts[0].radius <= -r.edge + 4 && lefts.at(-1).x + lefts.at(-1).radius >= -4, 'wall to gate');
  // a fighter under the wall is struck first, one by the gate last, and one who walks inward with the fall is not struck again
  const hero = w.fighters.hero, horde = w.fighters.horde; hero.px = zones[0].x; horde.px = -zones[4].x; const a = hero.hp, b = horde.hp;
  r.resolveSpell(w, zones[0].at + .01); assert.equal(a - hero.hp, SPELLS.icefall.dmg); assert.equal(horde.hp, b);
  hero.px = zones[2].x; r.resolveSpell(w, zones[2].at - zones[0].at); assert.equal(a - hero.hp, SPELLS.icefall.dmg, 'once is enough'); assert.equal(horde.hp, b);
  r.resolveSpell(w, zones[4].at - zones[2].at); assert.equal(b - horde.hp, SPELLS.icefall.dmg);
});

test('the glacier heaves twice under each mark: step off after the first and the second misses; a leap clears both',()=>{
  let {w,r}=arena('frost'); r.cast(w,'glacier'); let zones = r.sigil.zones; const hero = w.fighters.hero, horde = w.fighters.horde;
  assert.equal(zones.length, 4); const first = zones.filter(z => !z.minor), second = zones.filter(z => z.minor);
  assert.equal(first.length, 2); assert.equal(second.length, 2);
  for (const f of w.both()) { assert.ok(first.some(z => Math.abs(z.x - f.px) < 1)); assert.ok(second.some(z => Math.abs(z.x - f.px) < 1 && z.at > first[0].at + .4)); }
  r.resolveSpell(w, first[0].at + .01); assert.equal(hero.maxHp - hero.hp, SPELLS.glacier.dmg); assert.equal(horde.maxHp - horde.hp, SPELLS.glacier.dmg);
  hero.px -= first[0].radius + 4; r.resolveSpell(w, 2);
  assert.equal(hero.maxHp - hero.hp, SPELLS.glacier.dmg, 'the knight stepped off the mark');
  assert.equal(horde.maxHp - horde.hp, SPELLS.glacier.dmg + SPELLS.glacier.minor, 'the orc stayed on it');
  assert.ok(SPELLS.glacier.ground && SPELLS.glacier.minor < SPELLS.glacier.dmg);
  ({w,r}=arena('frost')); r.cast(w,'glacier'); w.fighters.hero.py = -40; r.resolveSpell(w, 6);
  assert.equal(w.fighters.hero.hp, w.fighters.hero.maxHp, 'a fighter in the air is over the ice'); assert.ok(w.fighters.horde.hp < w.fighters.horde.maxHp);
  ({w,r}=arena('frost')); r.boss.hp = 1; r.cast(w,'glacier'); assert.equal(r.sigil.zones.length, 6, 'a third heave when the titan is failing');
});

// ---------------------------------------------------------------- the Void Serpent's spells
test('event horizon: the rim of the hall falls away first, then the heart; nobody is struck twice',()=>{
  const {w,r}=arena('serpent'); r.cast(w,'collapse'); const zones = r.sigil.zones, core = zones.find(z => z.inner === undefined), rim = zones.find(z => z.inner !== undefined);
  assert.equal(zones.length, 2); assert.ok(rim.at < core.at - .3, 'the rim goes first'); assert.ok(Math.abs(rim.inner - core.radius) <= 1, 'the two meet');
  assert.ok(rim.radius >= r.edge, 'out to the walls'); assert.ok(core.radius >= 30 && core.radius < r.edge * .7);
  const hero = w.fighters.hero, horde = w.fighters.horde; hero.px = -(core.radius + 12); horde.px = core.radius - 10; const a = hero.hp, b = horde.hp;
  r.resolveSpell(w, rim.at + .01); assert.equal(a - hero.hp, SPELLS.collapse.dmg); assert.equal(horde.hp, b, 'the heart still stands');
  assert.ok(hero.kv > 0, 'the fall drags the knight toward the gate, not away from it');
  r.resolveSpell(w, core.at - rim.at); assert.equal(b - horde.hp, SPELLS.collapse.dmg); assert.equal(a - hero.hp, SPELLS.collapse.dmg, 'the rim is not struck again');
  const air = arena('serpent'); air.r.cast(air.w,'collapse'); air.w.fighters.hero.py = -40; air.r.resolveSpell(air.w, 6);
  assert.ok(air.w.fighters.hero.hp < air.w.fighters.hero.maxHp, 'there is no jumping over the void');
});

test("the serpent's fangs strike alternate bays in two waves: the bays between are safe until the second",()=>{
  const {w,r}=arena('serpent'); r.cast(w,'fangs'); const zones = [...r.sigil.zones].sort((a, b) => a.x - b.x);
  assert.equal(zones.length, 6); const times = [...new Set(zones.map(z => z.at))].sort((a, b) => a - b);
  assert.equal(times.length, 2); assert.ok(times[1] > times[0] + .3);
  zones.forEach((z, i) => assert.equal(z.at, times[i % 2], 'the waves interleave across the hall'));
  for (let i = 1; i < zones.length; i++) assert.ok(zones[i].x - zones[i - 1].x <= zones[i].radius + zones[i - 1].radius + 1e-6, 'bay touches bay');
  assert.ok(zones[0].x - zones[0].radius <= -r.edge && zones[5].x + zones[5].radius >= r.edge, 'wall to wall');
  const hero = w.fighters.hero, horde = w.fighters.horde; hero.px = zones[0].x; horde.px = zones[1].x; const a = hero.hp, b = horde.hp;
  r.resolveSpell(w, times[0] + .01); assert.equal(a - hero.hp, SPELLS.fangs.dmg); assert.equal(horde.hp, b, 'the orc stands between the fangs');
  horde.px = zones[2].x; r.resolveSpell(w, times[1] - times[0]); assert.equal(horde.hp, b, 'and has stepped into a bay that is already spent');
  assert.equal(a - hero.hp, SPELLS.fangs.dmg);
  const stay = arena('serpent'); stay.r.cast(stay.w,'fangs'); stay.r.resolveSpell(stay.w, 6); assert.ok(stay.w.both().every(f => f.maxHp - f.hp === SPELLS.fangs.dmg), 'standing still, each is bitten once');
});

test('the abyssal gaze follows each ally until it locks; only then can it be stepped out of',()=>{
  let {w,r}=arena('serpent'); r.cast(w,'gaze'); const hero = w.fighters.hero, horde = w.fighters.horde, zones = r.sigil.zones;
  assert.equal(zones.length, 2); assert.ok(LOCK >= .25 && LOCK <= .6); const at = zones[0].at; assert.ok(at - LOCK >= .8, 'time to see it coming');
  const eye = f => zones.find(z => z.track === f.id); assert.ok(eye(hero) && eye(horde) && eye(hero) !== eye(horde), 'an eye for each of them');
  // walking does not shake it off...
  for (let t = 0; t < at - LOCK - .1; t += .05) { hero.px -= 1.5; horde.px += 1; r.resolveSpell(w, .05); assert.ok(Math.abs(eye(hero).x - hero.px) < 1e-6 && Math.abs(eye(horde).x - horde.px) < 1e-6, 'the gaze stays on them'); }
  assert.deepEqual(hp(w), w.both().map(f => f.maxHp));
  // ...until it has locked: the knight then steps aside, the orc stays
  r.resolveSpell(w, at - LOCK - r.sigil.age + .02); const held = eye(hero).x; hero.px -= eye(hero).radius + 6; r.resolveSpell(w, .1);
  assert.equal(eye(hero).x, held, 'locked: it no longer follows'); r.resolveSpell(w, at - r.sigil.age + .01);
  assert.equal(hero.hp, hero.maxHp, 'out of the eye in time'); assert.equal(horde.maxHp - horde.hp, SPELLS.gaze.dmg);
  // an ally who falls is let go; one who arrives later is not hunted by the dead one's eye
  ({w,r}=arena('serpent')); w.fighters.horde.state = 'spawn'; r.cast(w,'gaze'); assert.ok(r.sigil.zones.length >= 1 && r.sigil.zones.every(z => Math.abs(z.x) <= r.edge));
  r.resolveSpell(w, 6); assert.equal(w.fighters.horde.hp, w.fighters.horde.maxHp); assert.equal(r.sigil, null);
});

// ---------------------------------------------------------------- the Plague Colossus's spells
test('miasma lingers: a cloud over each flank bites three times and poisons; walking out ends the harm',()=>{
  const {w,r}=arena('plague'); r.cast(w,'miasma'); const zones = r.sigil.zones, hero = w.fighters.hero, horde = w.fighters.horde;
  assert.equal(SPELLS.miasma.ticks, 3); assert.equal(zones.length, 6);
  const clouds = [...new Set(zones.map(z => z.x))]; assert.equal(clouds.length, 2); assert.ok(clouds[0] * clouds[1] < 0, 'one over each flank');
  for (const x of clouds) { const ticks = zones.filter(z => z.x === x).map(z => z.at).sort((a, b) => a - b); assert.equal(ticks.length, 3); assert.ok(ticks[1] - ticks[0] >= .4 && ticks[2] - ticks[1] >= .4, 'it hangs in the air'); }
  for (const f of w.both()) assert.ok(clouds.some(x => Math.abs(x - f.px) < 1), 'the clouds gather where the allies stand');
  const times = [...new Set(zones.map(z => z.at))].sort((a, b) => a - b);
  r.resolveSpell(w, times[0] + .01); assert.equal(hero.maxHp - hero.hp, SPELLS.miasma.dmg); assert.equal(horde.maxHp - horde.hp, SPELLS.miasma.dmg);
  assert.ok(w.both().every(f => f.statuses.some(s => s.type === 'poison')), 'breathing it poisons');
  hero.px -= zones[0].radius + 5; r.resolveSpell(w, 6);
  assert.equal(hero.maxHp - hero.hp, SPELLS.miasma.dmg, 'the knight walked out after the first breath'); assert.equal(horde.maxHp - horde.hp, 3 * SPELLS.miasma.dmg, 'the orc stood in it to the end');
});

test('corpse burst: the colossus detonates its own minions, which can be killed first, and mounds under the allies',()=>{
  let {w,r}=arena('plague'); const hero = w.fighters.hero, horde = w.fighters.horde;
  r.cast(w,'burst'); assert.equal(r.sigil.zones.length, 2, 'with no minions out, a mound under each ally');
  for (const f of w.both()) assert.ok(r.sigil.zones.some(z => Math.abs(z.x - f.px) < 1 && !z.host));
  r.resolveSpell(w, 6); assert.ok(w.both().every(f => f.maxHp - f.hp === SPELLS.burst.dmg));
  // two minions out: each swells where it walks, and goes off there
  ({w,r}=arena('plague')); const a = r.spawnMinion(w,'shambler','hero'), b = r.spawnMinion(w,'rat','horde'); a.age = b.age = 2; a.x = -30; b.x = 34; a.cool = b.cool = 99;
  r.cast(w,'burst'); let zones = r.sigil.zones; const za = zones.find(z => z.host === a), zb = zones.find(z => z.host === b);
  assert.ok(za && zb && zones.length === 4 && zones.length <= CAPS.zones); assert.ok(!zones[0].host, 'the mounds are laid first');
  const still = ink(r); a.x = -44; r.resolveSpell(w, .2); assert.equal(za.x, -44, 'the mark travels with the minion'); assert.notEqual(ink(r), still);
  // the allies kill one before it goes off: that burst never happens
  r.hit(w, b, 1e4, 'fire'); assert.ok(b.dead);
  w.fighters.hero.px = -44; w.fighters.horde.px = 34; const h0 = hp(w), blasts = w.stats.blasts; w.drain();
  r.resolveSpell(w, za.at + .05);
  assert.equal(h0[0] - w.fighters.hero.hp, SPELLS.burst.dmg, 'the knight beside the shambler was caught');
  assert.equal(w.fighters.horde.hp, h0[1], 'the dead rat did not burst');
  assert.ok(a.dead && !r.minions.includes(a), 'the shambler is spent'); assert.ok(w.stats.blasts > blasts, 'a real explosion');
  assert.ok(w.drain().some(e => e.type === 'voice' && e.cls === 'shambler' && e.dying));
  r.resolveSpell(w, 6); assert.equal(r.sigil, null);
  // a minion still forming is not ripe
  ({w,r}=arena('plague')); r.spawnMinion(w,'crow','hero'); r.cast(w,'burst'); assert.ok(r.sigil.zones.every(z => !z.host)); assert.equal(r.minions.length, 1);
});

test('bile spew sweeps from the dais out along one flank, then the other, and soaks each fighter once',()=>{
  const {w,r}=arena('plague'); w.fighters.hero.hp -= 30; // the orc has more left: its flank is first
  r.cast(w,'spew'); const zones = r.sigil.zones; assert.equal(zones.length, 6);
  const first = zones.slice(0, 3), second = zones.slice(3);
  assert.ok(first.every(z => z.x > 0) && second.every(z => z.x < 0), 'one whole flank, then the other');
  for (const side of [first, second]) for (let i = 1; i < 3; i++) { assert.ok(Math.abs(side[i].x) > Math.abs(side[i - 1].x) && side[i].at > side[i - 1].at, 'outward from the dais'); assert.ok(Math.abs(side[i].x - side[i - 1].x) <= side[i].radius + side[i - 1].radius + 1e-6); }
  assert.ok(second[0].at > first[2].at, 'the head turns'); assert.ok(Math.abs(first[2].x) + first[2].radius >= r.edge, 'to the wall');
  const struck = []; for (let t = 0; t < 5 && r.sigil; t += STEP) { const was = hp(w); r.resolveSpell(w, STEP); w.both().forEach((f, i) => { if (f.hp < was[i]) struck.push(f.side); }); }
  assert.deepEqual(struck, ['horde','hero'], 'each soaked once, the first flank first');
  assert.ok(w.decals.some(d => d.kind === 'acid'), 'and the floor is left pitted');
});

test('spell damage is honest bookkeeping: one hit event and one counted blow per fighter struck, arrivals are spared',()=>{
  for (const kind of ALL_SPELLS) {
    const {w,r}=arena(lordOf(kind)), hits = w.stats.hits; r.cast(w,kind);
    const z = r.sigil.zones[0]; w.fighters.hero.px = z.x; w.fighters.horde.px = z.x; w.fighters.horde.state = 'spawn';
    const cast = w.drain(); assert.ok(cast.some(e => e.type === 'move' && e.side === 'rift' && e.move === 'rift-' + kind && e.element === SPELLS[kind].element));
    r.resolveSpell(w, z.at + .01); const ev = w.drain().filter(e => e.type === 'hit');
    assert.equal(ev.length, 1); assert.equal(w.stats.hits, hits + 1);
    assert.deepEqual([ev[0].side, ev[0].move, ev[0].element, ev[0].dmg], ['hero', 'rift-' + kind, SPELLS[kind].element, SPELLS[kind].dmg]);
    assert.equal(w.fighters.hero.maxHp - w.fighters.hero.hp, SPELLS[kind].dmg);
    assert.equal(w.fighters.horde.hp, w.fighters.horde.maxHp, 'a fighter still arriving is not hit');
  }
});

test('casting every spell a hundred times leaves nothing piled up',()=>{
  for (const kind of ALL_SPELLS) {
    const {w,r}=arena(lordOf(kind));
    for (let n = 0; n < 100; n++) {
      // (a stress run: the sovereign and the allies are topped up so all hundred casts happen in one encounter)
      for (const f of w.both()) f.hp = f.maxHp; r.boss.hp = r.boss.maxHp;
      r.cast(w,kind); assert.ok(r.sigil.zones.length >= 1 && r.sigil.zones.length <= CAPS.zones);
      for (let t = 0; t < 7 && r.sigil; t += .1) { r.resolveSpell(w,.1); for (let i = 0; i < 6; i++) w.stepBattle(STEP); }
      assert.equal(r.sigil, null); const c = w.census();
      for (const name of ['particles','bits','lights','blazes','bodies','fx','decals']) assert.ok(c[name] <= LIMITS[name], `${kind}: ${name} ${c[name]}`);
      assert.ok(c.events <= 48 && c.timers <= 40); w.drain();
    }
  }
});

test('on the narrowest and the tallest screens every spell still lands on the floor that is shown',()=>{
  for (const [vw, vh] of [[240,150],[390,844],[640,200]]) for (const lord of LORDS) {
    const w = new World({seed:42, w:vw, h:vh, first:{hero:['knight'], horde:['orc']}}); for (let i = 0; i < 130; i++) w.advance(STEP);
    const r = w.rift = new Rift(w, null, lord.kind); r.phase = 'fight'; w.setView(vw, vh);
    for (let i = 0; i < 10; i++) w.advance(STEP);
    for (const kind of lord.spells) {
      r.sigil = null; r.cast(w, kind); const zones = r.sigil.zones;
      assert.ok(zones.length >= (kind === 'meteors' ? 4 : 1) && zones.length <= CAPS.zones, `${kind} at ${vw}x${vh}: ${zones.length} zones`);
      for (const z of zones) assert.ok(Math.abs(z.x) <= w.view.half + (kind === 'quake' ? 0 : -4) || kind === 'tide' || kind === 'prism', `${kind} at ${vw}x${vh} aims at ${z.x}`);
      // every footprint has a size that fits the hall, and lies at least partly on the floor that is shown
      for (const z of zones) { assert.ok(z.radius >= 8 && z.radius <= w.view.half + 40, `${kind} at ${vw}x${vh}: radius ${z.radius}`); assert.ok(Math.abs(z.x) - z.radius < w.view.half - 8); }
      assert.ok(zones.some(z => w.both().some(f => Math.abs(f.px - z.x) <= z.radius && !(z.inner >= Math.abs(f.px - z.x)))), `${kind} at ${vw}x${vh} can reach a fighter where they stand`);
    }
    r.summon(w); for (let i = 0; i < 600; i++) { r.march(w, STEP); for (const m of r.minions) assert.ok(Math.abs(m.x) <= w.view.half); }
  }
});

// ---------------------------------------------------------------- minions
test('twenty neutral silhouettes attack either faction, interceptable and mortal',()=>{
  const names=new Set(), sprites=new Set(), profiles=new Set();
  for(const boss of FIVE) {
    const {w,r}=arena(boss);
    for(let wave=0;wave<2;wave++) {
      r.summon(w); const batch=[...r.minions];
      for(const m of batch){
        names.add(m.kind); profiles.add([m.speed,m.range,m.cadence].join()); r.minions=[m]; m.x=0; sprites.add(ink(r));
        for(const side of ['hero','horde']) {const f=w.fighters[side]; f.hp=f.maxHp; const other=w.both().find(o=>o!==f); other.state='spawn'; f.state='idle';
          for(let i=0;i<360 && f.hp===f.maxHp;i++) r.march(w,STEP);
          assert.ok(f.hp<f.maxHp, `${m.kind} never hurt the ${side}`); assert.ok(Array.from({length:3},()=>r.target(f)).includes(m)); }
        r.hit(w,m,1e4,'fire'); assert.equal(r.minions.length,0);
      }
    }
  }
  assert.equal(names.size,20); assert.equal(sprites.size,20); assert.ok(profiles.size>=18);
});

test('the minion roster: four kinds a sovereign, six ways of attacking, none a copy of another',()=>{
  const all = ALL_MINIONS;
  assert.deepEqual(Object.keys(MINIONS).sort(), [...FIVE].sort());
  for (const k of FIVE) { assert.equal(MINIONS[k].length, 4); assert.ok(new Set(MINIONS[k].map(m => m.attack)).size >= 3, `${k}'s pack fights in at least three ways`); }
  assert.equal(new Set(all.map(m => m.kind)).size, 20); assert.equal(new Set(all.map(m => m.name)).size, 20);
  assert.ok(new Set(all.map(m => m.attack)).size >= 6, 'bite, dash, bolt, lob, pulse, drain');
  assert.equal(new Set(all.map(m => [m.hp, m.speed, m.range, m.cadence, m.dmg].join())).size, 20);
  for (const m of all) {
    assert.ok(m.hp >= 10 && m.hp <= 40 && m.dmg >= 2 && m.dmg <= 8 && m.speed >= 20 && m.cadence >= 1.5 && m.windup >= .25, m.kind);
    const said = soundFor({type:'voice', side:'rift', cls:m.kind, x:0}, {half:160});
    assert.ok(VOICE_IDS.includes(said.who) && said.who !== 'grunt', `${m.kind} has a voice of its own`);
  }
});

function lone(boss, kind, prey = 'hero') { const a = arena(boss); const m = a.r.spawnMinion(a.w, kind, prey); a.w.drain(); return {...a, m}; }
/** March the minions (and their missiles) alone; `each` may return true to stop early. */
const run = (w, r, seconds, each = () => {}) => { for (let t = 0; t < seconds; t += STEP) { r.march(w,STEP); if (each(t)) return t; } return seconds; };

test('a minion materialises, then winds up visibly before every strike',()=>{
  assert.equal(ALL_MINIONS.length, 20);
  for (const spec of ALL_MINIONS) {
    const {w,r,m} = lone(FIVE.find(k => MINIONS[k].includes(spec)), spec.kind), f = w.fighters.hero, x0 = m.x;
    run(w, r, RISE - STEP * 2); assert.equal(m.x, x0, 'it does not move while it forms'); assert.equal(f.hp, f.maxHp);
    let wound = 0, first = null; run(w, r, 8, t => { if (first === null) { if (m.wind > 0) wound += STEP; if (f.hp < f.maxHp) first = t; } });
    assert.ok(first !== null, `${spec.kind} struck`); assert.ok(wound >= spec.windup - STEP * 2, `${spec.kind} wound up for ${wound.toFixed(2)} s`);
    // the wind-up is something the painter shows
    m.wind = 0; const idle = ink(r); m.wind = spec.windup * .5; assert.notEqual(ink(r), idle);
  }
});

test('a bolt is a real missile: it flies, and strikes whoever stands in its way',()=>{
  let {w,r} = lone('regent','drone'); const hero = w.fighters.hero, horde = w.fighters.horde; let placed = false;
  run(w, r, 10, () => { const b = r.bolts[0]; if (b && !placed) { placed = true; horde.px = (b.x + hero.px) / 2; } assert.ok(r.bolts.length <= CAPS.bolts); return horde.hp < horde.maxHp; });
  assert.ok(placed && horde.hp < horde.maxHp, 'the orc who stepped into the line of fire took the bolt');
  assert.equal(hero.hp, hero.maxHp, 'and shielded the knight it was aimed at'); assert.equal(r.bolts.length, 0, 'spent on contact');
  ({w,r} = lone('regent','drone')); let seen = null, moved = false;
  run(w, r, 6, () => { const b = r.bolts[0]; if (b) { if (seen && seen.b === b && seen.x !== b.x) moved = true; seen = {b, x:b.x}; } return w.fighters.hero.hp < w.fighters.hero.maxHp; });
  assert.ok(moved, 'it crosses the air between them'); assert.ok(w.fighters.hero.hp < w.fighters.hero.maxHp);
  const blank = ink(r); r.bolts.push({kind:'bolt', x:0, y:-30, vx:60, vy:0, life:1, dmg:1, from:'drone'}); assert.notEqual(ink(r), blank, 'the bolt is painted');
});

test('a lobbed glob lands on its mark: the target can walk out, anyone who walks in is hit',()=>{
  const {w,r} = lone('moth','weaver'), hero = w.fighters.hero, horde = w.fighters.horde; let mark = null, shown = false;
  run(w, r, 12, () => {
    const b = r.bolts[0];
    if (b && mark === null) {
      mark = b.tx; const keep = r.bolts; r.bolts = []; const without = ink(r); r.bolts = keep; shown = ink(r) !== without;
      hero.px = mark - 40; horde.px = mark + 2;
    }
    return mark !== null && !r.bolts.length;
  });
  assert.ok(mark !== null && shown, 'the landing spot is marked while the glob is in the air');
  assert.ok(horde.hp < horde.maxHp, 'the orc who walked onto the mark was hit'); assert.equal(hero.hp, hero.maxHp, 'the knight who walked off it was not');
});

test('a pulse strikes both factions when both are inside it, and nobody outside',()=>{
  for (const [boss, kind] of [['regent','censer'],['moth','puff']]) {
    let {w,r,m} = lone(boss, kind), hero = w.fighters.hero, horde = w.fighters.horde;
    run(w, r, 10, () => { if (m.wind > 0) { hero.px = m.x - m.range + 2; horde.px = m.x + m.range - 2; } return hero.hp < hero.maxHp; });
    assert.ok(hero.hp < hero.maxHp && horde.hp < horde.maxHp, `${kind} caught both`);
    ({w,r,m} = lone(boss, kind)); hero = w.fighters.hero; horde = w.fighters.horde;
    run(w, r, 10, () => { if (m.wind > 0) horde.px = m.x + m.range + 3; return hero.hp < hero.maxHp; });
    assert.ok(hero.hp < hero.maxHp); assert.equal(horde.hp, horde.maxHp, `${kind} did not reach past its ring`);
    if (kind === 'puff') assert.ok(hero.statuses.some(s => s.type === 'poison'), 'the spore cloud poisons');
  }
});

test('a lancer charges through its target; a leech feeds; a warden shrugs off steel',()=>{
  let {w,r,m} = lone('regent','sunlance'); const hero = w.fighters.hero; let sides = new Set(), dashed = false;
  run(w, r, 8, () => { sides.add(Math.sign(m.x - hero.px)); if (m.dash) dashed = true; });
  assert.ok(dashed && sides.has(1) && sides.has(-1), 'it crossed to the far side of the hero'); assert.ok(hero.hp < hero.maxHp);
  ({w,r,m} = lone('moth','leech')); m.hp = 5; run(w, r, 8); assert.ok(m.hp > 5 && m.hp <= m.maxHp, 'the leech healed itself with what it took');
  assert.ok(w.fighters.hero.hp < w.fighters.hero.maxHp); assert.equal(r.boss.hp, r.boss.maxHp, 'nothing heals the sovereign');
  ({w,r,m} = lone('regent','warden')); const full = m.hp; r.hit(w, m, 10, 'phys'); const steel = full - m.hp; m.hp = full; r.hit(w, m, 10, 'fire');
  assert.ok(steel < full - m.hp, 'physical blows are partly turned');
});


test('the three new packs fight in their own ways: charges, bolts, globs, rings that freeze and curse, and feeders',()=>{
  // chargers cross to the far side of their prey
  for (const [boss, kind] of [['frost','rimewolf'],['serpent','hatchling'],['plague','crow']]) {
    const {w,r,m} = lone(boss, kind), hero = w.fighters.hero, sides = new Set(); let dashed = false;
    run(w, r, 8, () => { sides.add(Math.sign(m.x - hero.px)); if (m.dash) dashed = true; });
    assert.ok(dashed && sides.has(1) && sides.has(-1), `${kind} charged through the knight`); assert.ok(hero.hp < hero.maxHp);
  }
  // bolts are stopped by whoever steps into them
  for (const [boss, kind] of [['frost','sentinel'],['serpent','gazer']]) {
    const {w,r} = lone(boss, kind), hero = w.fighters.hero, horde = w.fighters.horde; let placed = false;
    run(w, r, 10, () => { const b = r.bolts[0]; if (b && !placed) { placed = true; horde.px = (b.x + hero.px) / 2; } return horde.hp < horde.maxHp; });
    assert.ok(placed && horde.hp < horde.maxHp, `the orc stepped into the ${kind}'s line of fire`); assert.equal(hero.hp, hero.maxHp);
  }
  // the bloat fly's glob lands on its mark
  { const {w,r} = lone('plague','bloatfly'), hero = w.fighters.hero, horde = w.fighters.horde; let mark = null;
    run(w, r, 12, () => { const b = r.bolts[0]; if (b && mark === null) { mark = b.tx; hero.px = mark - 40; horde.px = mark + 2; } return mark !== null && !r.bolts.length; });
    assert.ok(mark !== null && horde.hp < horde.maxHp); assert.equal(hero.hp, hero.maxHp); }
  // rings: frost freezes and the null mote curses whoever of either faction is inside, and nobody outside
  for (const [boss, kind, status] of [['frost','snowwisp','freeze'],['serpent','nullmote','curse']]) {
    let {w,r,m} = lone(boss, kind), hero = w.fighters.hero, horde = w.fighters.horde;
    run(w, r, 10, () => { if (m.wind > 0) { hero.px = m.x - m.range + 2; horde.px = m.x + m.range - 2; } return hero.hp < hero.maxHp; });
    assert.ok(hero.hp < hero.maxHp && horde.hp < horde.maxHp, `${kind} caught both`);
    assert.ok(w.both().every(f => f.statuses.some(s => s.type === status)), `${kind} leaves ${status} on both`);
    ({w,r,m} = lone(boss, kind)); hero = w.fighters.hero; horde = w.fighters.horde;
    run(w, r, 10, () => { if (m.wind > 0) horde.px = m.x + m.range + 3; return hero.hp < hero.maxHp; });
    assert.ok(hero.hp < hero.maxHp); assert.equal(horde.hp, horde.maxHp); assert.equal(horde.statuses.length, 0);
  }
  // feeders heal themselves, never their master; the brute turns steel; the rat is quick and frail
  for (const [boss, kind] of [['serpent','voidling'],['plague','shambler']]) {
    const {w,r,m} = lone(boss, kind); m.hp = 5; run(w, r, 8); assert.ok(m.hp > 5 && m.hp <= m.maxHp, `${kind} fed`); assert.equal(r.boss.hp, r.boss.maxHp);
  }
  { const {w,r,m} = lone('frost','brute'), full = m.hp; r.hit(w, m, 10, 'phys'); const steel = full - m.hp; m.hp = full; r.hit(w, m, 10, 'fire'); assert.ok(steel < full - m.hp); }
  { const {w,r,m} = lone('plague','rat'), hero = w.fighters.hero; let bites = 0, last = hero.hp; run(w, r, 9, () => { if (hero.hp < last) { bites++; last = hero.hp; } });
    assert.ok(bites >= 3, `the rat bit ${bites} times in nine seconds`); assert.ok(m.maxHp <= 14); }
});

test('left alone, one minion turns on both factions in turn; killing it is felt and heard',()=>{
  for (const [boss, kind] of [['regent','warden'],['moth','mothling'],['regent','drone'],['moth','leech'],['frost','rimewolf'],['frost','snowwisp'],['serpent','gazer'],['serpent','voidling'],['plague','rat'],['plague','bloatfly']]) {
    const {w,r,m} = lone(boss, kind); run(w, r, 30, () => { for (const f of w.both()) if (f.hp < 20) f.hp = 20; });
    assert.ok(w.both().every(f => f.hp < f.maxHp), `${kind} hurt hero and horde alike`);
    w.drain(); w.fx.length = 0; const fx = w.fx.length; r.hit(w, m, 1e4, 'phys');
    assert.equal(r.minions.length, 0); assert.ok(m.dead); assert.ok(w.fx.length > fx, 'it bursts');
    assert.ok(w.drain().some(e => e.type === 'voice' && e.cls === kind && e.dying));
  }
});

test('autonomous wave and spell rotation stays bounded and cancels on seal',()=>{
  for(const boss of FIVE) {const {w,r}=arena(boss), spells=new Set(), summons=new Set();
    for(let i=0;i<5400;i++){r.step(w,STEP); if(r.sigil) {spells.add(r.sigil.kind); assert.ok(r.sigil.zones.length<=6);} for(const m of r.minions) summons.add(m.kind);
      assert.ok(r.shots.length<=8 && r.minions.length<=4 && r.bolts.length<=CAPS.bolts); }
    assert.ok(spells.size>=3); assert.ok(summons.size>=4); r.hit(w,r.boss,1e5,'phys'); assert.equal(r.sigil,null); assert.equal(r.minions.length+r.shots.length+r.bolts.length,0);
  }
});

// ---------------------------------------------------------------- whole fights
test('in real unassisted fights every spell, every minion and the seekers wound both factions',()=>{
  // one campaign for each sovereign answering the first gate (the seeded deck then deals the other four); nothing else is arranged
  for (const kind of FIVE) {
    const need = [...KINDS[kind], ...MINIONS[kind].map(m => m.kind)].map(k => 'rift-' + k), seekers = new Set(), fought = new Set();
    const sides = new Map(need.map(k => [k, new Set()])), done = () => [...sides.values()].every(s => s.size === 2) && seekers.size === 2;
    for (const seed of [80, 29, 7]) {
      const w = new World({seed, settings:{speed:8}, first:{rift:[kind]}});
      for (let i = 0; i < 260000 && !done(); i++) {
        w.advance(STEP);
        for (const e of w.drain()) {
          if (e.type === 'riftOpen') fought.add(e.kind);
          if (e.type === 'hit' && sides.has(e.move)) sides.get(e.move).add(e.side);
          if (e.type === 'hit' && e.move === 'rift-seeker' && w.rift?.boss.kind === kind) seekers.add(e.side);
        }
      }
      if (done()) break;
    }
    assert.ok(fought.has(kind));
    for (const [k, s] of sides) assert.deepEqual([...s].sort(), ['hero','horde'], `${kind}: ${k} wounded ${[...s].join(' and ') || 'nobody'}`);
    assert.deepEqual([...seekers].sort(), ['hero','horde'], `${kind}'s seekers wounded ${[...seekers].join(' and ') || 'nobody'}`);
  }
});

test('a long campaign against all five sovereigns: every cap holds, every fight ends, and it replays exactly',()=>{
  function campaign() {
    const w = new World({seed: 80, settings:{speed:8}}), fights = []; let open = null, falls = 0;
    for (let i = 0; i < 420000 && w.stats.bosses < 6; i++) {
      w.advance(STEP); const r = w.rift, c = w.census();
      for (const e of w.drain()) {
        if (e.type === 'riftOpen') { open = w.battleTime; falls = w.stats.allyFalls; }
        if (e.type === 'riftClosed') fights.push([e.kind, Math.round(w.battleTime - open), w.stats.allyFalls - falls]);
      }
      if (r) {
        assert.ok(r.shots.length <= CAPS.shots && r.minions.length <= CAPS.minions && r.bolts.length <= CAPS.bolts && (r.sigil?.zones.length ?? 0) <= CAPS.zones);
        assert.ok(r.boss.hp >= 0 && r.boss.hp <= r.boss.maxHp);
        for (const m of r.minions) assert.ok(Number.isFinite(m.x) && Math.abs(m.x) <= w.view.half + 20 && m.hp > 0 && m.hp <= m.maxHp);
        for (const b of r.bolts) assert.ok(Number.isFinite(b.x + b.y));
      }
      for (const name of ['particles','bits','lights','blazes','bodies','fx','decals','precip']) assert.ok(c[name] <= LIMITS[name], `${name}: ${c[name]}`);
      assert.ok(c.timers <= 40); assert.ok(w.shakeOffset.every(v => Math.abs(v) <= 5));
    }
    assert.equal(w.stats.bosses, 6); assert.deepEqual(new Set(fights.slice(0, 5).map(f => f[0])), new Set(FIVE), 'the first five gates are the five sovereigns');
    assert.notEqual(fights[5][0], fights[4][0], 'and the sixth is not the fifth again');
    for (const [kind, secs, lost] of fights) { assert.ok(secs >= 40 && secs <= 420, `${kind} took ${secs} battle seconds`); assert.ok(lost <= 40, `${kind} felled ${lost} allies`); }
    return [fights, w.steps, w.stats];
  }
  assert.deepEqual(campaign(), campaign());
});

test('pause holds a spell, the minions and every missile exactly where they are',()=>{
  const w = encounter(29, {speed:2}); let guard = 0;
  while (w.rift && !(w.rift.sigil && w.rift.minions.length) && guard++ < 20000) w.advance(STEP);
  const r = w.rift; assert.ok(r?.sigil && r.minions.length, 'a spell is in the air and minions are on the field');
  const state = () => JSON.stringify([r.sigil?.age, r.sigil?.zones.map(z => z.fired), r.minions.map(m => [m.x, m.hp, m.wind, m.cool]), r.shots.map(q => [q.x, q.y]), r.bolts.map(b => [b.x, b.y]), r.boss.hp, r.time, w.shakeOffset, hp(w)]);
  const held = state(); w.paused = true; for (let i = 0; i < 600; i++) assert.equal(w.advance(STEP), 0); assert.equal(state(), held);
  w.paused = false; for (let i = 0; i < 30; i++) w.advance(STEP); assert.notEqual(state(), held);
});

// ---------------------------------------------------------------- what the encounter tells the band and the mixer
test('the boss theme follows the sovereign on the field and lets go the moment the gate is sealed',()=>{
  const w = encounter(29); assert.equal(themeOf(null), false); assert.equal(themeOf(w.rift), w.rift.boss.kind);
  while (w.rift.phase !== 'fight') w.advance(STEP); assert.equal(themeOf(w.rift), w.rift.boss.kind);
  w.rift.hit(w, w.rift.boss, 1e6, 'fire'); assert.equal(themeOf(w.rift), false, 'the duel score returns as the arena fades');
});

test('encounter events are sounds the mixer already knows',()=>{
  const view = {half:160};
  for (const kind of ALL_SPELLS) { const s = soundFor({type:'move', side:'rift', move:'rift-' + kind, element:SPELLS[kind].element, kind:'spell'}, view); assert.equal(s.id, 'cast'); assert.ok(CAST_IDS.includes(s.tone), `${kind} casts as ${s.tone}`); assert.equal(s.pan, 0); }
  const rumble = soundFor({type:'thunder', strikes:0, quake:true}, view), far = soundFor({type:'thunder', strikes:0}, view);
  assert.equal(rumble.id, 'thunder'); assert.equal(rumble.near, false); assert.ok(rumble.gain > far.gain && rumble.gain <= 1 && rumble.pri === 3);
});
