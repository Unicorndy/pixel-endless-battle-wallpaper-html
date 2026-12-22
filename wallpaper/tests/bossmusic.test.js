// The five sovereign themes and how the band hands over to them. The scores are checked as data (they are data), and
// played through the real Sequencer, synth and AudioEngine against the recording stand-in for Web Audio.
import test from 'node:test';
import assert from 'node:assert/strict';
import {BOSS_THEMES, buildBossScore, TRACKS} from '../js/audio/tracks.js';
import {NOTE_VOICES, DRUMS, playNote} from '../js/audio/synth.js';
import {AudioEngine, LOOKAHEAD, FADE} from '../js/audio/engine.js';
import {FakeAudioContext} from './helpers/fake-audio.js';

const engine = () => { FakeAudioContext.reset(); return new AudioEngine({AudioContextCtor:FakeAudioContext}); };
const playing = () => { const a = engine(); a.configure({music:true}); a.unlock(); return a; };
const bar = (s, b) => s.steps.slice(b * 16, b * 16 + 16);
const hits = (s, b, v) => bar(s, b).map((row, i) => (row.some(n => n.v === v && !n.hi) ? i : -1)).filter(i => i >= 0);
const barsOf = (s, kind) => s.form.filter(f => f.kind === kind).flatMap(f => Array.from({length:f.bars}, (_, i) => f.bar + i));
const spin = (a, seconds, intensity = 0, each = () => {}) => { for (let t = 0; t < seconds; t += .05) { a.tick(intensity); each(); a.ctx.advance(.05); } };
const KINDS = ['regent','moth','frost','serpent','plague'];
// what the three newer sovereigns were promised: [id, title, style, key, tempo], and the pitch classes of the key
const CONTRACT = {
  frost: [['rift-frost','Glacier Ascendant','trance','A minor',138], [9,11,0,2,4,5,7]],
  serpent: [['rift-serpent','Ouroboros Drive','psytrance','D phrygian dominant',145], [2,3,6,7,9,10,0]],
  plague: [['rift-plague','Miasma Machine','dubstep','G minor',140], [7,9,10,0,2,3,5]],
};
const asc = list => [...list].sort((x, y) => x - y);
/** Every build of a theme: a roll that quickens and swells under a riser, the kick falling away, and a drop that lands on an impact. */
function buildsDrop(s) {
  const builds = s.form.filter(f => f.kind === 'build'); assert.ok(builds.length >= 1, `${s.title} has a build`);
  for (const f of builds) {
    const bars = Array.from({length:f.bars}, (_, i) => f.bar + i), roll = bars.map(b => hits(s, b, 'snare').length);
    for (let i = 1; i < roll.length; i++) assert.ok(roll[i] >= roll[i - 1], `${s.title}: the roll quickens: ${roll}`);
    assert.ok(roll.at(-1) >= 12, 'sixteenths by the last bar');
    const last = bar(s, bars.at(-1)).flat().filter(n => n.v === 'snare'); assert.ok(last.at(-1).g > last[0].g, 'and it swells');
    assert.ok(bars.some(b => hits(s, b, 'riser').length), 'a riser climbs through the build');
    assert.ok(hits(s, bars.at(-1), 'kick').length < Math.max(2, hits(s, bars[0], 'kick').length), 'the kick falls away before the drop');
    const next = s.form.find(g => g.bar === f.bar + f.bars); assert.equal(next.kind, 'drop');
    assert.ok(s.steps[next.bar * 16].some(n => n.v === 'boom') && s.steps[next.bar * 16].some(n => n.v === 'cym'), 'the drop lands with an impact');
  }
}

test('five sovereign themes: full dance arrangements, each in its own tempo, key and kit',()=>{
  assert.deepEqual(Object.keys(BOSS_THEMES).sort(), [...KINDS].sort());
  for (const [kind, [meta, scale]] of Object.entries(CONTRACT)) {
    const t = BOSS_THEMES[kind]; assert.deepEqual([t.id, t.title, t.style, t.key, t.bpm], meta);
    assert.deepEqual(asc(buildBossScore(kind).scale), asc(scale), `${t.title} is in ${t.key}`);
    assert.ok(t.gain > 0 && t.gain <= 1);
  }
  const scores = KINDS.map(kind => {
    const s = buildBossScore(kind), meta = BOSS_THEMES[kind];
    assert.deepEqual([s.id, s.title, s.bpm], [meta.id, meta.title, meta.bpm]);
    assert.ok(s.bpm >= 125 && s.bars >= 32); assert.equal(s.stepsPerBar, 16); assert.equal(s.steps.length, s.bars * 16);
    const seconds = s.steps.length * s.stepSeconds; assert.ok(seconds >= 40 && seconds <= 90, `${s.title} loops every ${seconds.toFixed(1)} s`);
    assert.ok(Math.abs(s.stepSeconds - 60 / s.bpm / 4) < 1e-12);
    // the form: an intro, at least one build into at least two drops, and a breakdown between them
    let at = 0; for (const f of s.form) { assert.equal(f.bar, at); at += f.bars; assert.ok(['intro','groove','build','drop','break'].includes(f.kind)); }
    assert.equal(at, s.bars); assert.equal(s.form[0].kind, 'intro');
    const kinds = s.form.map(f => f.kind); assert.ok(kinds.filter(k => k === 'drop').length >= 2 && kinds.includes('build') && kinds.includes('break'));
    assert.ok(kinds.indexOf('break') > kinds.indexOf('drop'), 'the breakdown comes after a drop');
    const notes = s.steps.flat(), scale = new Set(s.scale);
    for (const n of notes) {
      assert.ok(n.v in NOTE_VOICES, `no instrument called ${n.v}`); assert.ok(n.g > 0 && n.g <= 1 && n.d >= 1 && n.d <= 32);
      if (!DRUMS.has(n.v)) { assert.ok(Number.isInteger(n.m) && n.m >= 24 && n.m <= 100, `${n.v} plays ${n.m}`); assert.ok(scale.has(n.m % 12), `${s.title}: ${n.v} leaves the key with ${n.m}`); }
    }
    for (const v of s.voices) assert.ok(notes.some(n => n.v === v));
    for (const v of ['kick','sub','saw','riser','boom','hat']) assert.ok(s.voices.includes(v), `${s.title} has no ${v}`);
    assert.ok(new Set(notes.filter(n => n.v === 'saw').map(n => n.m)).size >= 8, 'the lead is a tune');
    assert.ok(new Set(notes.filter(n => n.v === 'sub').map(n => n.m % 12)).size >= 3, 'the harmony moves');
    return s;
  });
  const [house, dnb] = scores;
  assert.ok(Math.abs(house.bpm - dnb.bpm) >= 30); assert.notEqual(house.title, dnb.title); assert.notEqual(house.id, dnb.id);
  assert.notEqual(BOSS_THEMES.regent.key, BOSS_THEMES.moth.key); assert.notEqual(BOSS_THEMES.regent.style, BOSS_THEMES.moth.style);
  assert.notDeepEqual([...house.scale].sort(), [...dnb.scale].sort());
  assert.notDeepEqual([...house.voices].sort(), [...dnb.voices].sort());
  for (const t of TRACKS) for (const s of scores) { assert.notEqual(t.id, s.id); assert.notEqual(t.title, s.title); }
  // different tunes, not one tune transposed
  const contour = s => s.steps.flat().filter(n => n.v === 'saw').slice(0, 24).map((n, i, all) => (i ? n.m - all[i - 1].m : 0)).join();
  assert.notEqual(contour(house), contour(dnb));
  // and so for every pair of the five
  for (let i = 0; i < scores.length; i++) for (let j = i + 1; j < scores.length; j++) {
    const a = scores[i], b = scores[j], A = BOSS_THEMES[KINDS[i]], B = BOSS_THEMES[KINDS[j]], pair = `${a.title} / ${b.title}`;
    assert.notEqual(a.id, b.id, pair); assert.notEqual(a.title, b.title, pair); assert.notEqual(a.bpm, b.bpm, pair + ': tempo');
    assert.notEqual(A.key, B.key, pair + ': key'); assert.notEqual(A.style, B.style, pair + ': style');
    assert.notDeepEqual(asc(a.scale), asc(b.scale), pair + ': scale'); assert.notDeepEqual([...a.voices].sort(), [...b.voices].sort(), pair + ': kit');
    assert.notEqual(contour(a), contour(b), pair + ': tune');
    // nor one tune's rhythm with other notes poured in
    const rhythm = s => s.steps.flatMap((row, i) => (row.some(n => n.v === 'saw') ? [i - s.steps.findIndex(r => r.some(n => n.v === 'saw'))] : [])).slice(0, 24).join();
    assert.notEqual(rhythm(a), rhythm(b), pair + ': the lead\'s rhythm');
  }
});

test('Crown Circuit is house: four on the floor, claps on two and four, off-beat bass, and a build that drops',()=>{
  const s = buildBossScore('regent'), drops = barsOf(s, 'drop');
  assert.ok(drops.length >= 12);
  for (const b of drops) {
    assert.deepEqual(hits(s, b, 'kick').filter(i => i % 4 === 0), [0, 4, 8, 12], `bar ${b}: a kick on every beat`);
    assert.ok(bar(s, b).flat().filter(n => n.v === 'kick').every(n => n.punch), 'the dance kick, not the war drum');
    assert.ok([4, 12].every(i => hits(s, b, 'clap').includes(i)), `bar ${b}: claps on two and four`);
    assert.ok([2, 6, 10, 14].every(i => hits(s, b, 'ohat').includes(i)), `bar ${b}: open hats off the beat`);
    assert.ok(hits(s, b, 'acid').filter(i => i % 4 === 2).length >= 3, `bar ${b}: the bass answers off the beat`);
    assert.ok(hits(s, b, 'sub').length >= 1 && hits(s, b, 'stab').length >= 3 && hits(s, b, 'saw').length >= 2);
    assert.ok(bar(s, b).some(row => row.filter(n => n.v === 'stab').length >= 3), 'stabs are chords');
  }
  for (const f of s.form.filter(f => f.kind === 'build')) {
    const bars = Array.from({length:f.bars}, (_, i) => f.bar + i), roll = bars.map(b => hits(s, b, 'snare').length);
    for (let i = 1; i < roll.length; i++) assert.ok(roll[i] >= roll[i - 1], `the roll quickens: ${roll}`);
    assert.ok(roll.at(-1) >= 12, 'sixteenths by the last bar');
    const last = bar(s, bars.at(-1)).flat().filter(n => n.v === 'snare'); assert.ok(last.at(-1).g > last[0].g, 'and it swells');
    assert.ok(bars.some(b => hits(s, b, 'riser').length), 'a riser climbs through the build');
    assert.ok(hits(s, bars.at(-1), 'kick').length < 4, 'the kick drops out before the drop');
    const next = s.form.find(g => g.bar === f.bar + f.bars); assert.equal(next.kind, 'drop');
    assert.ok(s.steps[next.bar * 16].some(n => n.v === 'boom') && s.steps[next.bar * 16].some(n => n.v === 'cym'), 'the drop lands with an impact');
  }
  for (const b of barsOf(s, 'break')) { assert.equal(hits(s, b, 'kick').length, 0); assert.equal(hits(s, b, 'clap').length, 0); }
  assert.ok(barsOf(s, 'groove').concat(barsOf(s, 'break')).some(b => [0, 4, 8, 12].every(i => hits(s, b, 'pump').includes(i))), 'pads pump on every beat');
});

test('Nightwing Velocity is drum and bass: a two-step break at speed, a reese under it, half-time around it',()=>{
  const s = buildBossScore('moth'), drops = barsOf(s, 'drop');
  assert.ok(s.bpm >= 165 && drops.length >= 16);
  for (const b of drops) {
    const kick = hits(s, b, 'kick'), snare = bar(s, b).map((row, i) => (row.some(n => n.v === 'snare' && !n.hi && n.g >= .4) ? i : -1)).filter(i => i >= 0);
    assert.ok(kick.includes(0) && kick.includes(10), `bar ${b}: kick on one and the and-of-three`);
    assert.ok(!kick.includes(4) && !kick.includes(12), 'never four on the floor');
    assert.deepEqual(snare.filter(i => i === 4 || i === 12), [4, 12], `bar ${b}: the backbeat`);
    assert.ok(hits(s, b, 'hat').length >= 8);
    const reese = hits(s, b, 'reese'); assert.ok(reese.length >= 3 && reese.some(i => i % 4 !== 0), `bar ${b}: a syncopated reese line`);
    assert.ok(hits(s, b, 'sub').length >= 1);
  }
  const intro = barsOf(s, 'intro'); assert.ok(intro.length >= 4);
  assert.ok(intro.every(b => hits(s, b, 'kick').length + hits(s, b, 'snare').length <= 2), 'the intro is half-time');
  assert.ok(intro.some(b => hits(s, b, 'glock').length >= 8), 'bells run over it');
  for (const b of barsOf(s, 'break')) assert.equal(hits(s, b, 'kick').length, 0);
  for (const f of s.form.filter(f => f.kind === 'build')) {
    const bars = Array.from({length:f.bars}, (_, i) => f.bar + i);
    assert.ok(hits(s, bars.at(-1), 'snare').length >= 12 && bars.some(b => hits(s, b, 'riser').length));
    assert.ok(s.steps[(f.bar + f.bars) * 16].some(n => n.v === 'boom'));
  }
  const house = buildBossScore('regent');
  assert.notDeepEqual(hits(s, drops[0], 'kick'), hits(house, barsOf(house, 'drop')[0], 'kick'));
});

test('Glacier Ascendant is trance: four on the floor, a galloping off-beat bass, a running arpeggio, gated chords and a long still breakdown',()=>{
  const s = buildBossScore('frost'), drops = barsOf(s, 'drop'), arps = new Set();
  assert.ok(s.bpm >= 134 && s.bpm <= 142 && drops.length >= 16);
  for (const b of drops) {
    assert.deepEqual(hits(s, b, 'kick'), [0, 4, 8, 12], `bar ${b}: a kick on every beat`);
    assert.ok(bar(s, b).flat().filter(n => n.v === 'kick').every(n => n.punch), 'the dance kick');
    assert.ok([4, 12].every(i => hits(s, b, 'clap').includes(i)), `bar ${b}: claps on two and four`);
    const bass = hits(s, b, 'bass');
    assert.ok([2, 6, 10, 14].every(i => bass.includes(i)), `bar ${b}: the bass answers on every off-beat`);
    assert.ok(bass.every(i => i % 4 !== 0) && hits(s, b, 'sub').every(i => i % 4 !== 0), 'and never sits under the kick');
    assert.ok(bass.length >= 6, 'it gallops: more than the bare off-beats'); assert.ok(hits(s, b, 'sub').length >= 2);
    const arp = bar(s, b).flat().filter(n => n.v === 'blip' && !n.hi);
    assert.ok(arp.length >= 12, `bar ${b}: the arpeggio runs in sixteenths (${arp.length} notes)`);
    assert.ok(arp.every(n => n.d === 1) && new Set(arp.map(n => n.m)).size >= 3, 'short notes up and down a chord');
    arps.add(arp.map(n => n.m).join());
    const gate = bar(s, b).map((row, i) => (row.filter(n => n.v === 'pump' && !n.hi).length >= 3 ? i : -1)).filter(i => i >= 0);
    assert.ok(gate.length >= 4, `bar ${b}: full chords, chopped by the gate`);
    assert.ok(bar(s, b).flat().filter(n => n.v === 'pump').every(n => n.d <= 4), 'gated, not held');
    assert.ok(hits(s, b, 'saw').length >= 2, 'the lead sings over it');
  }
  assert.ok(arps.size >= 4, 'the arpeggio follows the harmony');
  assert.ok(s.form.some(f => f.kind === 'break' && f.bars >= 8), 'a long breakdown');
  for (const b of barsOf(s, 'break')) {
    for (const v of ['kick','clap','bass']) assert.equal(hits(s, b, v).length, 0, `bar ${b}: the breakdown has no ${v}`);
    assert.ok(bar(s, b).flat().some(n => (n.v === 'pad' || n.v === 'pump' || n.v === 'choir') && n.d >= 8), 'chords are held under it'); assert.ok(hits(s, b, 'saw').length >= 1);
  }
  buildsDrop(s);
  // the same four beats as the Regent's house, but not its bass
  const house = buildBossScore('regent'), first = barsOf(house, 'drop')[0];
  assert.notDeepEqual(hits(s, drops[0], 'bass'), hits(house, first, 'acid')); assert.ok(!s.voices.includes('acid') && !house.voices.includes('bass'));
});

test('Ouroboros Drive is psytrance: a kick on every beat, the bass rolling through the three sixteenths between, and a snake-charmer\'s scale',()=>{
  const s = buildBossScore('serpent'), drops = barsOf(s, 'drop'), ROLL = [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15], tonic = 2;
  assert.ok(s.bpm >= 140 && s.bpm <= 150 && drops.length >= 16);
  for (const b of drops) {
    assert.deepEqual(hits(s, b, 'kick'), [0, 4, 8, 12], `bar ${b}: a kick on every beat`);
    assert.ok(bar(s, b).flat().filter(n => n.v === 'kick').every(n => n.punch), 'the dance kick');
    assert.deepEqual(hits(s, b, 'acid'), ROLL, `bar ${b}: kick, bass, bass, bass`);
    assert.ok(bar(s, b).flat().filter(n => n.v === 'acid').every(n => n.d === 1 && n.m <= 64), 'short low notes');
    const sub = hits(s, b, 'sub'); assert.ok(sub.length >= 4 && sub.every(i => i % 4 !== 0), 'the sub rolls with it and never sits under the kick');
    assert.ok(hits(s, b, 'hat').length >= 8); assert.ok(hits(s, b, 'saw').length >= 2);
  }
  // phrygian dominant on D: a flat second and a major third, an augmented second apart
  assert.deepEqual(asc(s.scale.map(pc => (pc - tonic + 12) % 12)), [0, 1, 4, 5, 7, 8, 10]);
  const lead = s.steps.flat().filter(n => n.v === 'saw'), pcs = new Set(lead.map(n => n.m % 12));
  assert.ok(pcs.has(tonic) && pcs.has(tonic + 1) && pcs.has(tonic + 4), 'the lead uses the flat second and the major third');
  let leaps = 0; for (let i = 1; i < lead.length; i++) if (Math.abs(lead[i].m - lead[i - 1].m) === 3 && asc([lead[i].m % 12, lead[i - 1].m % 12]).join() === `${tonic + 1},${tonic + 4}`) leaps++;
  assert.ok(leaps >= 4, `and steps across the gap between them (${leaps} times)`);
  // hypnotic: the bass sits on the tonic for most of the drops, and still goes somewhere
  const home = drops.filter(b => bar(s, b).flat().filter(n => n.v === 'sub').every(n => n.m % 12 === tonic)).length;
  assert.ok(home * 2 >= drops.length && home < drops.length, `${home} of ${drops.length} drop bars on the tonic`);
  for (const b of barsOf(s, 'break')) { assert.equal(hits(s, b, 'kick').length, 0); assert.equal(hits(s, b, 'acid').length, 0); }
  buildsDrop(s);
  // neither the Regent's bare off-beats nor the Titan's gallop
  const house = buildBossScore('regent'), trance = buildBossScore('frost');
  assert.notDeepEqual(ROLL, hits(house, barsOf(house, 'drop')[0], 'acid')); assert.notDeepEqual(ROLL, hits(trance, barsOf(trance, 'drop')[0], 'bass'));
});

test('Miasma Machine is dubstep: half-time, one snare a bar on three, and a bass that wobbles',()=>{
  const s = buildBossScore('plague'), drops = barsOf(s, 'drop'), shapes = new Set();
  assert.ok(s.bpm >= 136 && s.bpm <= 144 && drops.length >= 16);
  assert.ok('wob' in NOTE_VOICES && !DRUMS.has('wob'), 'the wobble is an instrument with a pitch');
  const loud = (b, v) => bar(s, b).map((row, i) => (row.some(n => n.v === v && !n.hi && n.g >= .4) ? i : -1)).filter(i => i >= 0);
  for (const b of drops) {
    const kick = hits(s, b, 'kick');
    assert.ok(kick.includes(0), `bar ${b}: a kick on one`);
    assert.ok(kick.length <= 3 && ![4, 8, 12].some(i => kick.includes(i)), `bar ${b}: never four on the floor (${kick})`);
    assert.ok(bar(s, b).flat().filter(n => n.v === 'kick').every(n => n.punch), 'the dance kick');
    assert.deepEqual(loud(b, 'snare'), [8], `bar ${b}: the snare falls on three, and only there`);
    const wob = bar(s, b).flat().filter(n => n.v === 'wob' && !n.hi);
    assert.ok(wob.length >= 4, `bar ${b}: the bass wobbles (${wob.length} notes)`);
    assert.ok(wob.every(n => Number.isFinite(n.cut) && n.cut >= 0 && n.cut <= 1 && n.m <= 64));
    assert.ok(new Set(wob.map(n => n.cut)).size >= 3, 'the filter is thrown to different places'); assert.ok(new Set(wob.map(n => n.d)).size >= 2, 'at different rates');
    shapes.add(wob.map(n => n.d + ':' + n.cut).join());
    const sub = bar(s, b).flat().filter(n => n.v === 'sub');
    assert.ok(sub.length >= 1 && sub.length <= 4 && sub.every(n => n.m <= 40), `bar ${b}: a sparse sub under it`);
  }
  assert.ok(shapes.size >= 3, 'the wobble changes shape from bar to bar');
  assert.ok(drops.filter(b => bar(s, b).some(row => row.filter(n => n.v === 'stab').length >= 3)).length * 2 >= drops.length, 'stabs are chords');
  const intro = barsOf(s, 'intro'); assert.ok(intro.length >= 4);
  assert.ok(intro.every(b => hits(s, b, 'kick').length + loud(b, 'snare').length <= 2), 'the intro is half-time too');
  assert.ok(s.steps.flat().filter(n => n.v === 'bell').length >= 3, 'a bell tolls');
  for (const b of barsOf(s, 'break')) { assert.equal(hits(s, b, 'kick').length, 0); assert.equal(hits(s, b, 'wob').length, 0); }
  buildsDrop(s);
  // half the pulse of the two that kick on every beat
  for (const kind of ['regent','frost','serpent']) { const o = buildBossScore(kind); assert.ok(hits(o, barsOf(o, 'drop')[0], 'kick').length > hits(s, drops[0], 'kick').length); }
});

test('the wobble is a filter sweep that each note sets',()=>{
  const a = playing(), t = a.ctx.currentTime + .1;
  const sweep = (cut, rise) => {
    const from = a.ctx.nodes.length; playNote(a, {v:'wob', m:43, d:2, g:.7, cut, rise}, t, .107, 1);
    const made = a.ctx.nodes.slice(from), swept = made.filter(n => n.kind === 'filter' && n.frequency.events.length);
    assert.equal(made.filter(n => n.kind === 'oscillator').length, NOTE_VOICES.wob); assert.ok(swept.length >= 1 && swept.every(f => f.Q.value >= 2 && f.Q.value <= 12), 'a resonant filter');
    return swept[0].frequency.events.map(e => e[1]);
  };
  const low = sweep(.1), high = sweep(.9), up = sweep(.9, true);
  assert.ok(Math.max(...high) > Math.max(...low) * 2, 'cut says how far the filter is thrown');
  assert.ok(high[0] > high.at(-1) && up[0] < up.at(-1), 'it closes through the note, or opens when asked to rise');
  for (const hz of [...low, ...high, ...up]) assert.ok(hz >= 40 && hz <= 16000);
  assert.equal(a.error, null);
});

test('played through the real engine every theme fits the voice clamp, at safe levels, calm or fierce',()=>{
  for (const kind of KINDS) {
    const made = [];
    for (const intensity of [0, 1]) {
      const a = playing(); a.setRift(kind); const s = a.seq.score; let peak = 0;
      spin(a, s.steps.length * s.stepSeconds + 1, intensity, () => { assert.equal(a.error, null); assert.ok(a.voices.music <= a.maxMusic); peak = Math.max(peak, a.voices.music); });
      assert.ok(a.seq.loops >= 1); assert.equal(a.dropped.music, 0, `${s.title} drops notes at intensity ${intensity}`);
      assert.ok(peak >= 14, `${s.title} is layered (${peak} sources at once)`);
      const sources = a.ctx.nodes.filter(n => n.kind === 'oscillator' || n.kind === 'bufferSource'); made.push(sources.length);
      for (const src of sources) {
        assert.ok(src.stopAt > src.startAt && src.stopAt - src.startAt < 5, 'every source has a scheduled end');
        if (src.kind === 'oscillator' && src.fedAudio) assert.ok(src.frequency.events.every(([, hz]) => hz >= 25 && hz <= 12000) && src.frequency.value >= 2);
      }
      for (const n of a.ctx.nodes.filter(n => n.kind === 'gain' && n.fedAudio)) assert.ok(n.gain.peak <= 1);
      for (const n of a.ctx.nodes.filter(n => n.kind === 'filter')) assert.ok(n.frequency.events.every(([, hz]) => hz >= 40 && hz <= 16000) && n.Q.value <= 12);
      // let it ring out: nothing is left sounding or connected
      // (with everything switched off the engine rests the context; the stand-in's clock is run on by hand, as in audio.test.js)
      a.configure({music:false}); assert.equal(a.voices.music, 0); a.ctx.state = 'running'; a.ctx.advance(6); assert.equal(a.ctx.sources.size, 0);
      assert.ok(sources.every(x => x.disconnected));
    }
    assert.ok(made[1] > made[0], 'a sovereign below half strength adds a layer');
  }
});

test('boss scores have distinct dance grooves and bounded voices through whole loops',()=>{
  const a=new AudioEngine({AudioContextCtor:FakeAudioContext}); a.configure({music:true}); a.unlock();
  const scores=[]; for(const kind of KINDS) {a.setRift(kind); const s=a.seq.score; scores.push(s); assert.equal(s.id,BOSS_THEMES[kind].id);
    assert.ok(s.bpm>=125 && s.bars>=16); assert.ok(s.voices.includes('sub') && s.voices.includes('kick'));
    for(let t=0;t<s.steps.length*s.stepSeconds+1;t+=.1){a.tick(); a.ctx.advance(.1); assert.ok(a.voices.music<=48 && !a.error);}
    assert.ok(a.seq.loops>=1); }
  assert.notEqual(scores[0].bpm,scores[1].bpm); assert.notEqual(scores[0].title,scores[1].title);
  assert.notDeepEqual(...scores.slice(0,2).map(s=>s.steps.slice(0,16).map(row=>row.some(n=>n.v==='kick'))));
  assert.equal(new Set(scores.map(s=>s.bpm)).size,scores.length);
  // the skeleton of each theme's first drop bar (kick | backbeat | everything in the bass register) is its own
  const groove=s=>{const b=barsOf(s,'drop')[0], on=(...vs)=>asc(new Set(vs.flatMap(v=>hits(s,b,v)))).join(); return [on('kick'),on('snare','clap'),on('sub','acid','reese','bass','wob')].join('|');};
  assert.equal(new Set(scores.map(groove)).size,scores.length,scores.map(groove).join('  '));
});

test('live boss handoff fades old sources before new downbeat; pause, mute and selection survive exit',()=>{
  const a=new AudioEngine({AudioContextCtor:FakeAudioContext}); a.setRift('moth'); assert.equal(a.ctx,null);
  a.configure({music:true}); a.unlock(); a.tick(); a.ctx.advance(.12); const old=[...a.live.music]; a.setRift('regent'); a.tick();
  const fresh=[...a.live.music].filter(s=>!old.includes(s)); assert.ok(fresh.length && old.some(s=>s.stopAt>a.ctx.currentTime));
  assert.ok(Math.max(...old.map(s=>s.stopAt))<=Math.min(...fresh.map(s=>s.startAt)));
  a.selectTrack('blades'); a.setPaused(true); a.setRift(false); assert.equal(a.seq.score.id,'blades'); assert.equal(a.tick(),0); assert.equal(a.voices.music,0);
  a.configure({music:false}); a.setHidden(true); a.setRift('moth'); a.setPaused(false); a.setHidden(false); assert.equal(a.tick(),0); assert.equal(a.want.music,false);
});

test('the duel score ducks out under the boss theme, and the chosen duel score returns from its top',()=>{
  const a = playing(); a.selectTrack('steel'); spin(a, 2);
  assert.equal(a.seq.score.id, 'steel'); const duel = [...a.live.music], t = a.ctx.currentTime; assert.ok(duel.length > 0);
  a.setRift('regent'); assert.equal(a.riftMode, 'regent'); assert.equal(a.seq.score.id, 'rift-regent'); assert.equal(a.selected.id, 'steel');
  assert.ok(FADE >= .15 && FADE < LOOKAHEAD, 'a short fade, not a cut, and the downbeat is already on the stand');
  const fader = a.musicIn.gain.events;
  assert.ok(fader.some(([how, v, at]) => how === 'lin' && v <= .001 && Math.abs(at - (t + FADE)) < 1e-9), 'the old score is faded to nothing');
  assert.deepEqual(fader.at(-1).slice(0, 2), ['set', 1]); assert.ok(fader.at(-1)[2] >= t + FADE, 'and the fader is open again for the downbeat');
  assert.ok(duel.every(s => s.stopAt <= t + FADE + 1e-9)); assert.ok(duel.some(s => !s.ended), 'it rings through the fade rather than being cut dead');
  a.tick(); const boss = [...a.live.music]; assert.ok(boss.length > 0);
  assert.ok(boss.every(s => !duel.includes(s) && s.startAt >= t + FADE), 'no note of the theme sounds under the old score');
  a.ctx.advance(FADE + .05); assert.ok(duel.every(s => s.ended && s.disconnected)); assert.equal(a.fading.size, 0);
  spin(a, 3); assert.equal(a.seq.score.id, 'rift-regent'); const step = a.seq.step; assert.ok(step > 0 && a.voices.music > 0);
  // NEXT TRACK during the fight changes what is queued, not what is playing; the same sovereign does not restart the theme
  assert.equal(a.nextTrack().id, 'blades'); assert.equal(a.seq.score.id, 'rift-regent'); a.setRift('regent'); assert.equal(a.seq.step, step);
  const theme = [...a.live.music], t2 = a.ctx.currentTime; a.setRift(false);
  assert.equal(a.riftMode, false); assert.equal(a.seq.score.id, 'blades'); assert.equal(a.seq.step, 0);
  a.tick(); const back = [...a.live.music]; assert.ok(back.length > 0 && back.every(s => !theme.includes(s) && s.startAt >= t2 + FADE));
  assert.ok(theme.every(s => s.stopAt <= t2 + FADE + 1e-9));
  spin(a, 1.5); assert.ok(a.seq.step > 0 && a.voices.music > 0 && theme.every(s => s.ended)); assert.equal(a.error, null);
});

test('one sovereign after another: the themes swap without ever sounding together',()=>{
  const a = playing(); a.setRift('regent'); spin(a, 2); const first = [...a.live.music], t = a.ctx.currentTime;
  a.setRift('moth'); assert.equal(a.seq.score.id, 'rift-moth'); a.tick(); const second = [...a.live.music];
  assert.ok(second.length && first.length); assert.ok(Math.max(...first.map(s => s.stopAt)) <= Math.min(...second.map(s => s.startAt)));
  assert.ok(Math.max(...first.map(s => s.stopAt)) <= t + FADE + 1e-9);
  spin(a, 1); assert.ok(a.voices.music <= a.maxMusic && first.every(s => s.ended));
});

test('a boss theme never switches sound on, wakes a paused band, or leaves a fade hanging',()=>{
  // music off: the theme is put on the stand and nothing more
  let a = engine(); a.setRift('regent'); a.unlock(); assert.equal(a.ctx, null);
  a.configure({sfx:true}); a.unlock(); assert.equal(a.tick(1), 0); assert.equal(a.voices.music, 0); assert.equal(a.want.music, false);
  assert.equal(a.handleEvents([{type:'blast', p:30, kind:'fire', x:0}], {half:160}), 1); const fx = [...a.live.sfx];
  a.setRift(false); a.setRift('moth'); assert.ok(fx.length && fx.every(s => !s.disconnected), 'effects are not touched by a change of score');
  assert.equal(a.tick(1), 0); assert.equal(a.ctx.counts.oscillator + (a.ctx.counts.bufferSource ?? 0), fx.length);
  // paused: the theme changes silently and the context stays asleep
  a = playing(); spin(a, 1); a.setPaused(true); const built = a.ctx.nodes.length; a.setRift('moth');
  assert.equal(a.ctx.state, 'suspended'); assert.equal(a.voices.music, 0); assert.equal(a.tick(), 0); assert.equal(a.ctx.nodes.length, built);
  a.setPaused(false); assert.equal(a.seq.score.id, 'rift-moth'); assert.ok(a.tick() > 0);
  // paused in the middle of a fade: it finishes when the battle resumes
  spin(a, 1); a.setRift(false); assert.ok(a.fading.size > 0); a.setPaused(true); assert.equal(a.ctx.state, 'suspended'); assert.equal(a.tick(), 0);
  a.setPaused(false); spin(a, FADE + .2); assert.equal(a.fading.size, 0); assert.ok(a.voices.music > 0); assert.equal(a.seq.score.id, a.selected.id);
  // muted in the middle of a fade: everything stops at once and stays stopped
  a.setRift('regent'); assert.ok(a.fading.size > 0); const all = [...a.fading, ...a.live.music]; a.configure({music:false});
  assert.equal(a.fading.size, 0); assert.equal(a.voices.music, 0); assert.ok(all.every(s => s.disconnected)); assert.equal(a.tick(1), 0);
  a.setRift(false); a.setRift('moth'); assert.equal(a.tick(1), 0); assert.equal(a.want.music, false);
  // hidden pages behave like paused ones
  a.configure({music:true}); spin(a, .5); a.setHidden(true); a.setRift(false); assert.equal(a.voices.music, 0); assert.equal(a.tick(), 0);
  a.setHidden(false); assert.ok(a.tick() > 0); assert.equal(a.seq.score.id, a.selected.id);
});
