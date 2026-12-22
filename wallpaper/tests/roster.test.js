// The duel roster: four more adventurers, three more monsters and two more generals. Everything here runs the real
// roster, moves, costumes, painters, world and sound mapping: no stubs, and nothing is forced except which class takes
// the field first (World's own `first` option, the same one the screenshot tool uses).
import test from 'node:test';
import assert from 'node:assert/strict';
import { World, STEP } from '../js/engine/world.js';
import { CLASSES, HEROES, HORDE, CAMPAIGN, Lineup } from '../js/engine/roster.js';
import { MOVES, GUARDS } from '../js/engine/moves.js';
import { FX } from '../js/engine/fxlib.js';
import { LIMITS } from '../js/engine/physics.js';
import { costume } from '../js/render/costumes.js';
import { GEAR_KINDS, INK } from '../js/render/costume.js';
import { snapshot } from '../js/render/fighters.js';
import { Renderer } from '../js/render/renderer.js';
import { soundFor } from '../js/audio/mapping.js';
import { VOICE_IDS, SWING_IDS, IMPACT_IDS, CAST_IDS, SFX_VOICES, playSfx } from '../js/audio/synth.js';
import { AudioEngine } from '../js/audio/engine.js';
import { FakeAudioContext } from './helpers/fake-audio.js';
import { Rng } from '../../src/core/index.js';

// what the roster was before this file was written: [name, tier, hp, atk, spd, dodge, block, moves]
const OLD = {"knight":["Knight","hero",118,19,1,0,0.28,"slash double thrust combo"],"berserker":["Berserker","hero",128,21,1,0,0,"cleave spin pound rage"],"rogue":["Rogue","hero",92,18,0.7,0.24,0,"flurry dash smokebomb"],"lancer":["Lancer","hero",108,20,1,0,0,"sweep thrust dash"],"paladin":["Paladin","hero",122,19,1,0,0.2,"smash smite pillar heal"],"ranger":["Ranger","hero",96,20,1,0.1,0,"arrow thorns vine"],"wizard":["Wizard","hero",86,21,1,0,0,"fireball flamepillar meteor"],"cryomancer":["Cryomancer","hero",86,20,1,0,0,"icelance nova icespikes icicles"],"stormcaller":["Stormcaller","hero",92,20,1,0,0,"bolt chain thunderclap"],"cleric":["Cleric","hero",98,17,1,0,0,"smite pillar heal"],"bombardier":["Bombardier","hero",98,20,1,0,0,"rocket grenade"],"monk":["Monk","hero",106,19,0.8,0.16,0,"uppercut spike pound quake"],"druid":["Druid","hero",100,19,1,0,0,"vine thorns boulder spores"],"arcanist":["Arcanist","hero",86,21,1,0,0,"missiles starfall manaburst"],"slime":["Slime","minion",50,9,1,0,0,"slam acid"],"emberSlime":["Ember Slime","minion",48,10,1,0,0,"slam spit"],"bat":["Cave Bat","minion",38,9,0.7,0.25,0,"bite"],"ghost":["Ghost","minion",44,10,1,0.2,0,"tendrils hands curse"],"skullfire":["Flaming Skull","minion",44,10,1,0,0,"spit bite"],"eyeball":["Evil Eye","minion",46,10,1,0,0,"laser curse"],"snake":["Viper","minion",44,9,0.8,0,0,"bite venom"],"wisp":["Wisp","minion",36,10,1,0.3,0,"zap bolt"],"skeleton":["Skeleton","minion",60,11,1,0,0.15,"slash thrust"],"boneArcher":["Bone Archer","minion",50,11,1,0,0,"arrow"],"hobgoblin":["Hobgoblin","minion",56,10,0.75,0.12,0,"flurry slash"],"orc":["Orc Brute","monster",142,17,1,0,0,"smash pound quake rage"],"cultist":["Cultist","monster",108,17,1,0,0,"plasma hands curse"],"wraith":["Wraith","monster",116,17,1,0.15,0,"reap lifesteal tendrils"],"golem":["Stone Golem","monster",176,18,1.35,0,0.2,"crush quake boulder"],"drake":["Fire Drake","monster",150,18,1.1,0.08,0,"breath bite spit"],"dreadKnight":["Dread Knight","general",250,24,1,0,0.22,"cleave dash darkblast spin"],"lich":["Lich","general",212,25,1,0,0,"skulls icespikes lifesteal darkblast curse"],"ifrit":["Ifrit Warlord","general",240,25,1,0,0,"smash firering flamepillar meteor"],"beastlord":["Beastlord","general",246,23,0.75,0.12,0,"claws uppercut pound rage"],"witch":["Bog Witch","general",204,24,1,0,0,"acid spores plasma hands curse"],"demonKing":["Demon King","king",470,30,1,0,0.15,"reap darkblast meteor hands lifesteal blackhole nuke"]};
const OLD_MOVES = 'slash double thrust spin combo dash cleave smash reap sweep flurry claws uppercut whip pound nova firering thunderclap chain missiles lifesteal arrow fireball icelance rocket plasma laser spit venom smite pillar bolt meteor flamepillar spike icicles starfall manaburst darkblast hands tendrils curse blackhole nuke acid spores thorns vine boulder quake grenade smokebomb geyser icespikes breath frostbreath skulls slam bite zap crush heal rage'.split(' ');
const NEW_HEROES = ['ninja', 'necromancer', 'gunslinger', 'valkyrie'], NEW_MONSTERS = ['minotaur', 'gargoyle', 'treant'], NEW_GENERALS = ['vampire', 'gorgon'];
const NEW = [...NEW_HEROES, ...NEW_MONSTERS, ...NEW_GENERALS], NEW_RIGS = NEW.filter(id => id !== 'treant');
const usedByOld = new Set(Object.values(OLD).flatMap(o => o[7].split(' ')));
const newMoves = () => Object.keys(MOVES).filter(id => !OLD_MOVES.includes(id));
const movesOf = id => CLASSES[id].moves.map(m => m[0]);
const stats = c => [c.hp, c.atk, c.spd, c.dodge, c.block].join();
const VIEW = { half: 160 };

// ---------------------------------------------------------------- who is on the roster
test('the roster grows to 18 heroes, 8 monsters and 7 generals, and nobody who was there has changed', () => {
  assert.equal(HEROES.length, 18); for (const id of NEW_HEROES) assert.ok(HEROES.includes(id), `no ${id}`);
  assert.equal(HORDE.monster.length, 8); for (const id of NEW_MONSTERS) assert.ok(HORDE.monster.includes(id), `no ${id}`);
  assert.equal(HORDE.general.length, 7); for (const id of NEW_GENERALS) assert.ok(HORDE.general.includes(id), `no ${id}`);
  assert.deepEqual(HORDE.king, ['demonKing']); assert.equal(HORDE.minion.length, 11);
  assert.equal(Object.keys(CLASSES).length, Object.keys(OLD).length + NEW.length);
  for (const [id, [name, tier, hp, atk, spd, dodge, block, moves]] of Object.entries(OLD)) {
    const c = CLASSES[id]; assert.ok(c, `${id} is gone`);
    assert.deepEqual([c.name, c.tier, c.hp, c.atk, c.spd, c.dodge, c.block, movesOf(id).join(' ')], [name, tier, hp, atk, spd, dodge, block, moves], `${id} was changed`);
  }
  for (const id of OLD_MOVES) assert.ok(MOVES[id], `the move ${id} is gone`);
  assert.deepEqual(CAMPAIGN, ['minion', 'minion', 'monster', 'minion', 'minion', 'monster', 'general', 'minion', 'monster', 'monster', 'general', 'king']);
  assert.equal(CLASSES.treant.kind, 'beast'); for (const id of NEW_RIGS) assert.equal(CLASSES[id].kind, 'rig', id);
  for (const id of NEW_HEROES) assert.deepEqual([CLASSES[id].side, CLASSES[id].tier], ['hero', 'hero']);
  for (const id of NEW_MONSTERS) assert.deepEqual([CLASSES[id].side, CLASSES[id].tier], ['horde', 'monster']);
  for (const id of NEW_GENERALS) assert.deepEqual([CLASSES[id].side, CLASSES[id].tier], ['horde', 'general']);
});

test('every newcomer is its own class: its own name, numbers and way of fighting', () => {
  const all = Object.values(CLASSES), range = (ids, k) => { const v = ids.map(id => OLD[id][k]); return [Math.min(...v), Math.max(...v)]; };
  const oldIds = tier => Object.keys(OLD).filter(id => OLD[id][1] === tier);
  assert.equal(new Set(all.map(c => c.name)).size, all.length, 'two classes share a name');
  for (const c of all) { assert.ok(c.moves.length >= 1); for (const [m, w] of c.moves) { assert.ok(MOVES[m], `${c.id} knows ${m}, which does not exist`); assert.ok(w > 0); } }
  for (const id of NEW) {
    const c = CLASSES[id];
    assert.ok(c.name.length >= 4 && c.name !== id);
    assert.equal(all.filter(o => stats(o) === stats(c)).length, 1, `${id} has the same numbers as another class`);
    assert.equal(all.filter(o => [...movesOf(o.id)].sort().join() === [...movesOf(id)].sort().join()).length, 1, `${id} fights exactly like another class`);
    assert.ok(c.moves.length >= 3, `${id} knows only ${c.moves.length} moves`);
    assert.equal(new Set(movesOf(id)).size, c.moves.length);
    assert.ok(movesOf(id).some(m => MOVES[m].kind !== 'self'));
    // inside what its tier already was: nobody new is the toughest or the hardest-hitting by a distance
    const peers = oldIds(c.tier), [hp0, hp1] = range(peers, 2), [atk0, atk1] = range(peers, 3), [spd0, spd1] = range(peers, 4), [, dodge1] = range(peers, 5), [, block1] = range(peers, 6);
    assert.ok(c.hp >= hp0 && c.hp <= hp1, `${id} hp ${c.hp} outside ${hp0}..${hp1}`); assert.ok(c.atk >= atk0 && c.atk <= atk1, `${id} atk ${c.atk}`);
    assert.ok(c.spd >= Math.min(spd0, .7) && c.spd <= Math.max(spd1, 1.4), `${id} spd ${c.spd}`); assert.ok(c.dodge >= 0 && c.dodge <= Math.max(dodge1, .24) && c.block >= 0 && c.block <= Math.max(block1, .28), `${id} defence`);
    assert.ok(c.cy < 0 && c.top < c.cy && c.half >= 8);
  }
  // each new hero brings at least one move nobody on the old roster used; so do the generals, and the monsters between them
  for (const id of [...NEW_HEROES, ...NEW_GENERALS]) assert.ok(movesOf(id).some(m => !usedByOld.has(m)), `${id} has no move of its own`);
  assert.ok(NEW_MONSTERS.every(id => movesOf(id).some(m => !usedByOld.has(m))), 'each new monster has a move of its own');
  assert.ok(newMoves().length >= 10, `only ${newMoves().length} new moves`);
  for (const m of newMoves()) assert.ok(NEW.some(id => movesOf(id).includes(m)), `nobody knows the new move ${m}`);
});

// ---------------------------------------------------------------- what they look like
const stand = (id, o = {}) => ({ cls: CLASSES[id], pose: GUARDS.caster, age: 0.4, sway: 0, spread: 0, anim: { wind: 0, strike: 0, hurt: 0, breath: 0 }, ...o });
const shape = sp => `${sp.w}x${sp.h}@${sp.ax},${sp.ay}:` + Array.from(sp.px, c => (c ? 1 : 0)).join('');
const picture = sp => `${sp.w}x${sp.h}:` + sp.px.join();

test('each new costume has a head and gear of its own: no two classes share an outline', () => {
  const rigs = Object.values(CLASSES).filter(c => c.kind === 'rig'), oldRigs = rigs.filter(c => OLD[c.id]);
  const outline = new Map(rigs.map(c => [c.id, shape(snapshot(stand(c.id)))]));
  const heads = new Map(rigs.map(c => [c.id, costume(c.costume).head.rows.join('/')]));
  const oldGear = new Set(oldRigs.flatMap(c => costume(c.costume).gear.map(g => g.kind))), fresh = new Set();
  for (const id of NEW_RIGS) {
    const c = CLASSES[id], cos = costume(c.costume);
    assert.equal(c.costume, id); assert.ok(GUARDS[c.guard], `${id} has no guard stance`);
    for (const o of rigs) if (o.id !== id) { assert.notEqual(outline.get(id), outline.get(o.id), `${id} has the outline of ${o.id}`); assert.notEqual(heads.get(id), heads.get(o.id), `${id} wears the head of ${o.id}`); }
    assert.ok(cos.head.rows.length >= 8 && cos.head.rows.every(r => r.length === cos.head.rows[0].length), `${id}: a ragged head sprite`);
    assert.ok(cos.gear.length >= 2, `${id} carries nothing`);
    for (const g of cos.gear) { assert.ok(GEAR_KINDS.includes(g.kind), `${id}: no gear called ${g.kind}`); if (!oldGear.has(g.kind)) fresh.add(g.kind); }
    // the picture is a full figure in colour, taller than the bare rig and wider than a stick
    const sp = snapshot(stand(id)); assert.ok(sp.h >= 38 && sp.w >= 18, `${id} is ${sp.w}x${sp.h}`); assert.ok(new Set(sp.px).size >= 12, `${id} uses ${new Set(sp.px).size} colours`);
    // what hangs off them moves while they stand still
    assert.notEqual(picture(snapshot(stand(id, { age: 0 }))), picture(snapshot(stand(id, { age: 0.8 }))), `${id}: nothing on the costume moves`);
    // and they can hold their own weapon in their own guard
    assert.ok(snapshot(stand(id, { pose: GUARDS[c.guard] })).w >= 18);
  }
  assert.ok(fresh.size >= 5, `only ${fresh.size} new kinds of gear: ${[...fresh]}`);
  // every costume on the roster still builds, old and new
  for (const c of rigs) assert.ok(costume(c.costume).head.rows.length > 0);
});

test('the treant is drawn by the wallpaper: it stands, sways, winds up, strikes and flinches', () => {
  const pic = (age, anim = {}) => snapshot({ cls: CLASSES.treant, age, anim: { wind: 0, strike: 0, hurt: 0, breath: 0, ...anim } });
  const idle = pic(0.3);
  assert.ok(idle.h >= 50 && idle.w >= 30, `a treant ${idle.w}x${idle.h} is no giant`); assert.ok(idle.h <= 112 && idle.w <= 120);
  assert.ok(new Set(idle.px).size >= 9, 'bark, leaves and eyes'); assert.ok(idle.ay >= idle.h - 3, 'its roots are on the ground');
  assert.notEqual(picture(pic(1.1)), picture(idle), 'the crown sways');
  const wound = pic(0.3, { wind: 1 }), struck = pic(0.3, { strike: 1 }), hurt = pic(0.3, { hurt: 1 });
  assert.equal(new Set([idle, wound, struck, hurt].map(picture)).size, 4, 'four different pictures');
  for (const sp of [idle, wound, struck]) {
    // an ink line all the way round: no coloured pixel touches the empty air
    const at = (x, y) => (x < 0 || y < 0 || x >= sp.w || y >= sp.h ? 0 : sp.px[y * sp.w + x]);
    let bare = 0, ink = 0;
    for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
      const c = at(x, y); if (!c) continue;
      if ((c & 0xffffff) === (INK & 0xffffff)) { ink++; continue; }
      if (y < sp.ay && (!at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1))) bare++;
    }
    assert.equal(bare, 0, `${bare} pixels of the treant have no outline`); assert.ok(ink > 60);
  }
  for (const other of ['golem', 'drake']) assert.notEqual(shape(snapshot({ cls: CLASSES[other], age: 0.3, anim: {} })), shape(idle));
  // green on top, brown below: a tree
  const tone = (rows) => { let g = 0, n = 0; for (let y = rows[0]; y < rows[1]; y++) for (let x = 0; x < idle.w; x++) { const c = idle.px[y * idle.w + x]; if (!c || (c & 0xffffff) === (INK & 0xffffff)) continue; n++; g += ((c >>> 8) & 255) - (c & 255); } return g / Math.max(1, n); };
  assert.ok(tone([0, Math.floor(idle.h * .35)]) > tone([Math.floor(idle.h * .6), idle.h]) + 10, 'a leafy crown over a trunk');
});

// ---------------------------------------------------------------- the new moves
test('every new move is a real plan, built from effects that are bundled, at any distance', () => {
  const names = Object.values(MOVES).map(m => m.name);
  assert.equal(new Set(names).size, names.length, 'two moves share a name');
  for (const id of newMoves()) {
    const m = MOVES[id];
    assert.ok(m.name.length > 3 && ['melee', 'ranged', 'self'].includes(m.kind) && m.pow > 0 && m.pow <= 2.4 && typeof m.element === 'string', id);
    assert.ok(m.fxIds.length >= 1); for (const f of m.fxIds) assert.ok(FX[f], `${id} names ${f}, which is not bundled`);
    if (m.kind === 'melee') assert.ok(m.reach > 0 && m.reach <= 150, `${id}: a reach of ${m.reach} cannot be stood at on a narrow screen`);
    for (const dist of [30, 60, 96, 154, 300]) {
      const plan = m.plan({ dist, tcy: -22, acy: -22 });
      assert.ok(plan.cues.length >= 1 && plan.hits.length >= 1, `${id} at ${dist}`);
      for (const c of plan.cues) {
        assert.ok(FX[c.fx], `${id} plays ${c.fx}, which is not bundled`); assert.ok(Number.isFinite(c.t)); assert.ok(m.fxIds.includes(c.fx), `${id}: ${c.fx} is missing from fxIds`);
        if (c.until !== undefined) assert.ok(c.until > c.t, `${id}: ${c.fx} ends before it starts`);
        if (c.move) { assert.ok(c.move.fly > 0 && c.move.fly < 3 && Number.isFinite(c.move.x0 + c.move.y0 + c.move.x1 + c.move.y1)); assert.ok(c.move.x1 > c.move.x0, `${id}: the missile flies backwards at ${dist}`); assert.ok(Math.abs(c.until - c.t - c.move.fly) < 1e-9); }
      }
      const real = plan.hits.filter(h => !h.self);
      assert.ok(real.length >= 1, `${id} never touches its target`);
      assert.ok(real.every(h => h.w > 0) && Math.abs(real.reduce((s, h) => s + h.w, 0) - 1) < 1e-9, `${id}: damage shares ${real.map(h => h.w)}`);
      assert.ok(plan.hits.filter(h => h.self).every(h => h.w === 0));
      for (let i = 0; i < plan.hits.length; i++) { assert.ok(Number.isFinite(plan.hits[i].t)); if (i) assert.ok(plan.hits[i].t >= plan.hits[i - 1].t, `${id}: hits out of order`); }
      assert.ok(Number.isFinite(plan.busy) && plan.busy > 0 && plan.busy < 6 && plan.busy >= real[0].t, `${id}: busy until ${plan.busy}`);
      if (plan.poses) {
        assert.ok(plan.poses.length >= 2);
        for (let i = 1; i < plan.poses.length; i++) assert.ok(plan.poses[i][0] >= plan.poses[i - 1][0], `${id}: pose keys out of order`);
        assert.ok(plan.poses[0][0] <= real[0].t, `${id}: the blow lands before the body moves`);
        assert.ok(plan.poses.every(k => Number.isFinite(k[1].x ?? 0) && Number.isFinite(k[1].y ?? 0)));
        // whatever a move does on the way, the body ends it on the floor
        assert.equal(plan.poses.at(-1)[1].y ?? 0, 0);
      }
    }
  }
});

test('on the narrowest and the widest screens every newcomer can still use every move it knows', () => {
  for (const [vw, vh] of [[240, 150], [320, 180], [640, 200]]) for (const id of NEW) {
    const side = CLASSES[id].side, w = new World({ seed: 31, w: vw, h: vh, first: { [side]: [id] } });
    const f = w.fighters[side], d = w.fighters[side === 'hero' ? 'horde' : 'hero'], seen = new Set();
    assert.equal(f.cls.id, id);
    for (let i = 0; i < 600; i++) { f.lastMove = null; f.hp = i % 2 ? f.maxHp : f.maxHp * .4; f.rage = 0; seen.add(w.chooseMove(f, d).id); }
    for (const m of movesOf(id)) if (m !== 'heal') assert.ok(seen.has(m), `${id} can never use ${m} on a ${vw}-wide screen`);
  }
});

// ---------------------------------------------------------------- real fights
/**
 * Duels in which `id` takes the field (three in a row, so that it is seen winning and losing). Stops before a gate
 * would open: the sovereigns have tests of their own. Returns what was seen.
 */
function duels(id, { seeds = [5, 6, 7, 8], speed = 6, done = () => false, each = () => {}, w: vw = 320, h: vh = 180 } = {}) {
  const cls = CLASSES[id], side = cls.side, foe = side === 'hero' ? 'horde' : 'hero';
  const seen = { used: new Set(), landed: new Set(), statuses: new Set(), hurt: 0, deaths: 0, corpses: 0, kills: 0, banners: [], steps: 0, healed: new Set() };
  for (const seed of seeds) {
    const w = new World({ seed, w: vw, h: vh, settings: { speed, weatherMode: 'clear' }, first: { [side]: [id, id, id] } }), painter = new Renderer(w, { polish: false });
    let actor = null, act = null, hp0 = 0;
    for (let i = 0; i < 30000 && !w.rift && w.stats.rounds < 9; i++) {
      w.advance(STEP); seen.steps++;
      const f = w.fighters[side], mine = f?.cls.id === id;
      if (mine && f.hp < f.maxHp) seen.hurt++;
      if (w.banner && w.banner.title === cls.name.toUpperCase()) seen.banners.push(w.banner.sub);
      // a move of ours that gives life back: the body is better off at the end of it than when it began
      const A = w.action;
      if (A !== act) { if (act && act.att.cls.id === id && !act.att.dead && act.att.hp > hp0) seen.healed.add(act.move.id); act = A; hp0 = A?.att.hp ?? 0; }
      for (const e of w.drain()) {
        if (e.type === 'move') { actor = e; if (e.cls === id) seen.used.add(e.move); }
        if ((e.type === 'hit' || e.type === 'crit') && actor?.cls === id && actor.side === side && e.side !== side && e.move === actor.move) seen.landed.add(e.move);
        if (e.type === 'status' && e.side !== side && actor?.cls === id) seen.statuses.add(e.status);
        if (e.type === 'death' && e.cls === id) { seen.deaths++; if (w.corpses[side].some(b => b.tag.name === cls.name)) seen.corpses++; }
        if (e.type === 'death' && e.side === foe) seen.kills++;
      }
      each(w, f, mine);
      if (i % 10 === 0) {
        const c = w.census();
        for (const name of ['particles', 'bits', 'lights', 'blazes', 'bodies', 'fx', 'decals', 'precip']) assert.ok(c[name] <= LIMITS[name], `${id}: ${name} ${c[name]}`);
        for (const g of w.both()) assert.ok(Number.isFinite(g.hp + g.x + g.px + g.py) && g.hp >= 0 && g.hp <= g.maxHp && Math.abs(g.px) <= w.view.half + 40, `${id}: a fighter left the world`);
      }
      // the real painter draws them, whatever they are in the middle of
      if (mine && (i % 9 === 0 || (A?.att === f && i % 3 === 0))) { const pic = painter.render(STEP); assert.equal(pic.rgba.length, pic.w * pic.h * 4); }
      if (done(seen, w)) return seen;
    }
  }
  return seen;
}
const damaging = id => movesOf(id).filter(m => MOVES[m].kind !== 'self');

for (const id of NEW) test(`${id}: in real duels it lands every move it knows, is hurt, falls and leaves a body`, () => {
  const need = damaging(id), seen = duels(id, { done: s => need.every(m => s.landed.has(m)) && s.deaths >= 1 && s.kills >= 1 });
  for (const m of need) { assert.ok(seen.used.has(m), `${id} never used ${m} in ${seen.steps} steps`); assert.ok(seen.landed.has(m), `${id} never landed ${m} (${MOVES[m].name})`); }
  assert.ok(seen.hurt > 0, `${id} was never hurt`); assert.ok(seen.deaths >= 1, `${id} never fell`); assert.equal(seen.corpses, seen.deaths, 'every fall leaves a body');
  assert.ok(seen.kills >= 1, `${id} never won a duel`);
  if (CLASSES[id].tier === 'general') assert.ok(seen.banners.length > 0 && seen.banners.every(s => s === 'A GENERAL OF THE HORDE'), 'a general is announced');
  else assert.equal(seen.banners.length, 0);
});

test('a shadow step and a mist form carry the body across the field unseen, strike, and bring it home', () => {
  for (const [id, move] of [['ninja', 'shadowstep'], ['vampire', 'mistform']]) for (const vw of [240, 640]) {
    let acts = 0, hidden = 0, near = Infinity, unseenFar = false, struck = 0, home = null;
    duels(id, { w: vw, h: 180, seeds: [11, 12, 13], done: () => acts >= 2 && !home, each: (w, f, mine) => {
      const A = w.action;
      if (mine && A?.att === f && A.move.id === move) {
        if (!home) { home = { f, x: f.home, dealt: 0 }; acts++; }
        const gap = Math.abs(A.def.x - f.px);
        if (f.fxAlpha === 0) { hidden++; if (Math.abs(f.px - f.home) > 20) unseenFar = true; } else near = Math.min(near, gap);
        home.dealt = A.dealt;
      } else if (home) {
        // the move is over: the body is whole again and back on its mark soon after
        if (!home.f.dead && w.action?.att !== home.f) { assert.equal(home.f.fxAlpha, 1, `${id} stayed invisible`); if (home.f.state === 'idle') assert.ok(Math.abs(home.f.x - home.x) < 30, `${id} was left at ${home.f.x}`); }
        if (home.dealt > 0) struck++; home = null;
      }
    } });
    assert.ok(acts >= 2, `${id} used ${move} ${acts} times on a ${vw}-wide screen`);
    assert.ok(hidden >= 6, `${id} was hidden for ${hidden} steps`); assert.ok(unseenFar, `${id} did not travel while unseen`);
    assert.ok(near <= 70, `${id} reappeared ${near.toFixed(0)} px from its target at ${vw} wide`); assert.ok(struck >= 1, `${move} never struck`);
  }
});

test('a charge crosses whatever distance there is: a minotaur gores and a gargoyle swoops on any screen', () => {
  for (const [id, move] of [['minotaur', 'gore'], ['gargoyle', 'swoop']]) for (const vw of [240, 640]) {
    let acts = 0, near = Infinity, lifted = 0, last = null;
    duels(id, { w: vw, h: 180, seeds: [21, 22, 23], done: () => acts >= 2 && !last, each: (w, f, mine) => {
      const A = w.action;
      if (mine && A?.att === f && A.move.id === move && A.phase === 'act') { if (last !== A) { last = A; acts++; } near = Math.min(near, Math.abs(A.def.x - f.px)); lifted = Math.min(lifted, f.py); }
      else if (last && w.action !== last) { if (!f?.dead && f === last.att && f.state === 'idle') assert.ok(Math.abs(f.x - f.home) < 30); last = null; }
    } });
    assert.ok(acts >= 2, `${id} used ${move} ${acts} times at ${vw} wide`); assert.ok(near <= 72, `${id} stopped ${near.toFixed(0)} px short at ${vw} wide`);
    if (move === 'swoop') assert.ok(lifted <= -8, 'the gargoyle leaves the ground');
  }
});

test('stolen life is real: a soul drain and a blood feast leave their user better off', () => {
  for (const [id, move] of [['necromancer', 'souldrain'], ['vampire', 'bloodfeast']]) {
    assert.ok(MOVES[move].heal > 0 && MOVES[move].heal <= 1);
    const seen = duels(id, { seeds: [41, 42, 43], done: s => s.healed.has(move) });
    assert.ok(seen.healed.has(move), `${move} never healed ${id}`);
  }
});

test('a petrifying gaze turns its victim to stone: held fast, hidden inside the statue, then free', () => {
  const seen = duels('gorgon', { seeds: [51, 52, 53], done: s => s.statuses.has('petrify') });
  assert.ok(seen.statuses.has('petrify'), 'the gorgon never petrified anyone');
  const w = new World({ seed: 3, first: { hero: ['knight'], horde: ['gorgon'] } }); for (let i = 0; i < 150; i++) w.advance(STEP);
  const f = w.fighters.hero; assert.equal(f.state, 'idle'); w.drain(); f.stun = 0;
  w.addStatus(f, 'petrify');
  assert.ok(f.stun >= 1.5 && f.stun <= 3, `held for ${f.stun} s`); assert.ok(f.statuses.some(s => s.type === 'petrify'));
  assert.ok(w.drain().some(e => e.type === 'status' && e.status === 'petrify' && e.side === 'hero'));
  let stone = 0, acted = 0, t = 0; const fx = w.fx.length;
  for (; f.statuses.some(s => s.type === 'petrify') && t < 600; t++) { w.advance(STEP); if (f.fxAlpha === 0) stone++; if (w.action?.att === f) acted++; }
  assert.ok(t < 600, 'the stone never let go'); assert.ok(stone >= 30, `inside the statue for ${stone} steps`); assert.equal(acted, 0, 'a statue does not fight');
  for (let i = 0; i < 90; i++) w.advance(STEP);
  assert.ok(f.dead || f.fxAlpha === 1, 'the knight is seen again'); assert.ok(w.fx.length <= fx + 12);
});

// ---------------------------------------------------------------- who comes next
test('the lineup deals all eighteen heroes before any returns, never the same twice running, and the horde decks hold the newcomers', () => {
  for (const seed of [1, 9, 77]) {
    const L = new Lineup(new Rng(seed)), drawn = Array.from({ length: 18 * 4 }, () => L.nextHero());
    for (let i = 0; i < drawn.length; i += 18) assert.deepEqual([...drawn.slice(i, i + 18)].sort(), [...HEROES].sort(), 'a deal of the deck is every hero once');
    for (let i = 1; i < drawn.length; i++) assert.notEqual(drawn[i], drawn[i - 1]);
    const tiers = { minion: [], monster: [], general: [], king: [] }; let last = null;
    for (let i = 0; i < CAMPAIGN.length * 8; i++) { const tier = L.nextTier, id = L.nextHorde(); assert.equal(CLASSES[id].tier, tier); assert.notEqual(id, last); last = id; tiers[tier].push(id); }
    assert.deepEqual([...new Set(tiers.monster)].sort(), [...HORDE.monster].sort()); assert.deepEqual([...new Set(tiers.general)].sort(), [...HORDE.general].sort());
    assert.ok(tiers.king.every(id => id === 'demonKing') && tiers.king.length === 8);
    // the first deal of each deck is everyone once: nobody new is rarer than the old hands
    assert.equal(new Set(tiers.monster.slice(0, 8)).size >= 7, true); assert.equal(new Set(tiers.general.slice(0, 7)).size >= 6, true);
  }
  // a world left to itself sends the newcomers out
  const w = new World({ seed: 12, settings: { speed: 8 } }), met = new Set();
  for (let i = 0; i < 26000 && !NEW_HEROES.every(id => met.has(id)); i++) { w.advance(STEP); for (const e of w.drain()) if (e.type === 'spawn') met.add(e.cls); }
  for (const id of NEW_HEROES) assert.ok(met.has(id), `${id} never took the field`);
});

// ---------------------------------------------------------------- what they sound like
test('every newcomer can be heard: a voice for each of the horde, a weapon or an element for each move', () => {
  for (const id of [...NEW_MONSTERS, ...NEW_GENERALS]) for (const dying of [false, true]) {
    const s = soundFor({ type: 'voice', side: 'horde', cls: id, x: 40, dying }, VIEW);
    assert.equal(s.id, 'voice'); assert.ok(VOICE_IDS.includes(s.who) && s.who !== 'grunt', `${id} only grunts`); assert.equal(s.dying, dying);
  }
  assert.equal(soundFor({ type: 'voice', side: 'horde', cls: 'treant', x: 0 }, VIEW).who, 'wood');
  const heard = new Set();
  for (const id of newMoves()) {
    const m = MOVES[id], s = soundFor({ type: 'move', side: 'hero', move: id, name: m.name, element: m.element, kind: m.kind, cls: 'x' }, VIEW);
    assert.ok(s && (s.id === 'swing' ? SWING_IDS.includes(s.weapon) : s.id === 'cast' && CAST_IDS.includes(s.tone)), `${id} begins in silence`);
    // a physical move is not left with the default sword swish unless it is a blade
    if (s.id === 'swing') heard.add(s.weapon);
    const h = soundFor({ type: 'hit', side: 'horde', dmg: 12, element: m.element, move: id, x: 30, y: -20 }, VIEW);
    assert.equal(h.id, 'hit'); assert.ok(IMPACT_IDS.includes(h.impact), `${id} lands as ${h.impact}`);
  }
  const swing = id => soundFor({ type: 'move', side: 'hero', move: id, element: MOVES[id].element, kind: MOVES[id].kind }, VIEW), land = id => soundFor({ type: 'hit', side: 'horde', dmg: 9, element: MOVES[id].element, move: id }, VIEW);
  assert.deepEqual([swing('pistols').weapon, swing('deadeye').weapon, land('pistols').impact, land('deadeye').impact], ['gun', 'gun', 'shot', 'shot'], 'guns sound like guns');
  assert.equal(swing('whip').weapon, 'whip'); assert.notEqual(swing('gore').weapon, 'blade'); assert.notEqual(swing('bough').weapon, 'blade');
  assert.ok(heard.size >= 4, `the new moves share only ${[...heard]}`);
  const stone = soundFor({ type: 'status', side: 'hero', status: 'petrify' }, VIEW); assert.deepEqual([stone.id, stone.status], ['status', 'petrify']);
  // the new recipes keep to the voice budget and to short, finite sounds
  for (const v of [{ id: 'swing', weapon: 'gun' }, { id: 'swing', weapon: 'whip' }, { id: 'hit', impact: 'shot', tone: 'phys', heavy: true }, { id: 'crit', impact: 'shot', tone: 'phys', heavy: true }, { id: 'status', status: 'petrify' }, { id: 'voice', who: 'wood' }]) {
    FakeAudioContext.reset(); const a = new AudioEngine({ AudioContextCtor: FakeAudioContext }); a.configure({ sfx: true }); a.unlock();
    const ctx = FakeAudioContext.made[0], out = { node: ctx.createGain(), n: 0 };
    assert.equal(playSfx(a, { gain: 1, pan: 0, pri: 1, ...v }, 1, out), true);
    const made = ctx.live; assert.ok(made.length >= 1 && made.length <= SFX_VOICES[v.id], `${JSON.stringify(v)} started ${made.length} sources`);
    for (const s of made) { assert.ok(s.startAt >= 1 && s.stopAt > s.startAt && s.stopAt - s.startAt < 3.5); if (s.kind === 'oscillator') assert.ok(s.frequency.events.every(([, hz]) => hz >= 20 && hz <= 8000)); }
    const peak = ctx.nodes.filter(n => n.kind === 'gain' && n.fedAudio && n.gain.events.length).reduce((sum, n) => sum + n.gain.peak, 0);
    assert.ok(peak > 0.05 && peak <= 2, `${JSON.stringify(v)} peaks at ${peak.toFixed(2)}`);
  }
});
