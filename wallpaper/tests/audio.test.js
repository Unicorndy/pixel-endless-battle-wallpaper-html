import test from 'node:test';
import assert from 'node:assert/strict';
import { World, STEP } from '../js/engine/world.js';
import { soundFor, SfxGate, MIN_GAP } from '../js/audio/mapping.js';
import { buildScore, Sequencer, SECTIONS, STEPS_PER_BAR, STEP_SECONDS } from '../js/audio/score.js';
import { SFX_IDS, SFX_VOICES, playSfx, VOICE_IDS, SWING_IDS, IMPACT_IDS } from '../js/audio/synth.js';
import { TRACKS } from '../js/audio/tracks.js';
import { AudioEngine, LOOKAHEAD, LEVELS } from '../js/audio/engine.js';
import { FakeAudioContext } from './helpers/fake-audio.js';

const VIEW = { half: 160 };
// every event the simulation can emit, with the fields world.js gives it
const EVENT_TYPES = ['hit', 'crit', 'miss', 'block', 'heal', 'status', 'move', 'spawn', 'death', 'blast', 'break', 'thud', 'fall', 'thunder', 'rotate', 'season', 'voice', 'riftOpen', 'riftClosed'];

/** Run a real world, draining after every step as the app does once a frame. */
function battle(seed, steps, onEvents, settings = { speed: 4 }) {
  const w = new World({ seed, settings });
  for (let i = 0; i < steps; i++) { w.advance(STEP); onEvents(w.drain(), w, i); }
  return w;
}
function engine(o = {}) {
  FakeAudioContext.reset();
  return new AudioEngine({ AudioContextCtor: FakeAudioContext, ...o });
}
const started = (ctx, kind) => ctx.counts[kind] ?? 0;

test('every event a real battle emits maps to a known, well-formed sound', () => {
  const seen = new Map();
  for (const seed of [3, 42, 77]) battle(seed, 30000, (events, w) => {
    for (const e of events) {
      seen.set(e.type, (seen.get(e.type) ?? 0) + 1);
      assert.ok(EVENT_TYPES.includes(e.type), `unexpected event type ${e.type}`);
      const s = soundFor(e, w.view);
      assert.ok(s, `${e.type} is silent`);
      assert.ok(SFX_IDS.includes(s.id), `${e.type} -> ${s.id} has no recipe`);
      assert.ok(s.gain > 0 && s.gain <= 1, `${s.id} gain ${s.gain}`);
      assert.ok(s.pan >= -1 && s.pan <= 1 && Number.isFinite(s.pan), `${s.id} pan ${s.pan}`);
      assert.ok(Number.isInteger(s.pri) && s.pri >= 0 && s.pri <= 3);
      assert.ok(s.id in MIN_GAP && s.id in SFX_VOICES);
    }
  });
  // the battles were long enough to hear all the common things happen
  for (const type of ['voice', 'season', 'riftOpen', 'riftClosed']) assert.ok(seen.get(type) > 0);
  for (const type of ['hit', 'crit', 'miss', 'block', 'move', 'spawn', 'death', 'blast', 'break', 'thud', 'rotate', 'status']) assert.ok(seen.get(type) > 0, `no ${type} event in the sample battles`);
});

test('event details shape the sound: side, strength, element, tier', () => {
  const hit = (o) => soundFor({ type: 'hit', side: 'horde', dmg: 10, element: 'phys', heavy: false, ...o }, VIEW);
  assert.equal(hit().id, 'hit');
  assert.ok(hit({ dmg: 40 }).gain > hit({ dmg: 5 }).gain, 'harder blows are louder');
  assert.equal(hit({ element: 'fire' }).tone, 'fire');
  assert.equal(hit({ element: 'no-such-element' }).tone, 'phys');
  assert.ok(hit({ side: 'hero' }).pan < 0 && hit({ side: 'horde' }).pan > 0, 'heroes are heard on the left, the horde on the right');
  assert.equal(soundFor({ type: 'crit', side: 'hero', dmg: 30, element: 'ice' }, VIEW).id, 'crit');
  assert.ok(soundFor({ type: 'crit', side: 'hero', dmg: 30 }, VIEW).pri > hit().pri);
  assert.equal(soundFor({ type: 'move', side: 'hero', element: 'phys' }, VIEW).id, 'swing');
  assert.deepEqual([soundFor({ type: 'move', side: 'hero', element: 'shock' }, VIEW).id, soundFor({ type: 'move', side: 'hero', element: 'shock' }, VIEW).tone], ['cast', 'shock']);
  assert.equal(soundFor({ type: 'spawn', side: 'hero', tier: 'hero' }, VIEW).id, 'spawn');
  assert.equal(soundFor({ type: 'spawn', side: 'horde', tier: 'general' }, VIEW).id, 'boss');
  assert.equal(soundFor({ type: 'spawn', side: 'horde', tier: 'king' }, VIEW).king, true);
  assert.equal(soundFor({ type: 'death', side: 'horde', tier: 'king' }, VIEW).id, 'kingfall');
  assert.equal(soundFor({ type: 'death', side: 'hero', tier: 'hero' }, VIEW).id, 'death');
  assert.ok(soundFor({ type: 'blast', p: 52, kind: 'fire', x: 0 }, VIEW).gain > soundFor({ type: 'blast', p: 8, kind: 'fire', x: 0 }, VIEW).gain);
  assert.ok(soundFor({ type: 'blast', p: 20, kind: 'ice', x: -150 }, VIEW).pan < -0.5);
  assert.ok(soundFor({ type: 'blast', p: 20, kind: 'ice', x: 9999 }, VIEW).pan <= 1);
  assert.equal(soundFor({ type: 'break', kind: 'rock', mat: 'stone', x: 0 }, VIEW).tone, 'stone');
  assert.equal(soundFor({ type: 'break', kind: 'urn', mat: 'clay', x: 0 }, VIEW).tone, 'glass');
  assert.equal(soundFor({ type: 'thunder', strikes: 1 }, VIEW).near, true);
  assert.ok(soundFor({ type: 'thunder', strikes: 0 }, VIEW).gain < soundFor({ type: 'thunder', strikes: 1 }, VIEW).gain);
  // junk is silence, not an exception
  for (const junk of [null, undefined, {}, { type: 'no-such-event' }, { type: 5 }, { type: 'status', status: 'no-such-status' }]) assert.equal(soundFor(junk, VIEW), null);
  assert.ok(Number.isFinite(soundFor({ type: 'hit', side: 'hero', dmg: NaN }, null).gain));
});

test('the gate thins bursts: one of a kind per gap, the important first, a few per frame', () => {
  const gate = new SfxGate(3);
  const burst = [{ type: 'thud', x: 0, p: 1 }, { type: 'hit', side: 'hero', dmg: 5 }, { type: 'hit', side: 'hero', dmg: 40 }, { type: 'death', side: 'hero', tier: 'hero' }, { type: 'miss', side: 'hero' }, { type: 'thunder', strikes: 1 }];
  const first = gate.select(burst, 10, VIEW);
  assert.deepEqual(first.map((s) => s.id), ['thunder', 'death', 'hit']);
  assert.ok(first[2].gain > 0.7, 'of two hits in one frame the harder one is kept');
  assert.deepEqual(gate.select(burst, 10.01, VIEW).map((s) => s.id), ['thud', 'miss'], 'what just played is held back; what was squeezed out gets its turn');
  assert.deepEqual(gate.select([{ type: 'hit', side: 'hero', dmg: 5 }], 10 + MIN_GAP.hit + 0.001, VIEW).map((s) => s.id), ['hit']);
  assert.deepEqual(gate.select([], 11, VIEW), []);
  assert.deepEqual(gate.select(null, 11, VIEW), []);
});

test('the score is a real multi-voice piece that loops', () => {
  const sc = buildScore();
  assert.equal(sc.bars, SECTIONS.length * 4);
  assert.equal(sc.steps.length, sc.bars * STEPS_PER_BAR);
  assert.ok(sc.steps.length * sc.stepSeconds > 40, 'long enough not to grate');
  const notes = sc.steps.flat(), by = (v) => notes.filter((n) => n.v === v);
  for (const v of sc.voices) assert.ok(by(v).length > 0, `voice ${v} never plays`);
  for (const n of notes) {
    assert.ok(sc.voices.includes(n.v), `unknown voice ${n.v}`);
    assert.ok(n.g > 0 && n.g <= 1 && n.d >= 1 && n.d <= 16);
    if (!['kick', 'snare', 'tom', 'hat', 'cym'].includes(n.v)) assert.ok(Number.isInteger(n.m) && n.m >= 28 && n.m <= 96, `${n.v} note ${n.m}`);
  }
  // not a drone and not a beep: a tune with a range, harmony that moves, several parts sounding together
  assert.ok(new Set(by('lead').map((n) => n.m)).size >= 9, 'the lead has a melody');
  assert.ok(new Set(by('bass').map((n) => n.m % 12)).size >= 5, 'the bass follows changing chords');
  assert.ok(new Set(by('pad').map((n) => n.m)).size >= 10);
  const busiest = Math.max(...sc.steps.map((s) => new Set(s.map((n) => n.v)).size));
  assert.ok(busiest >= 7, `at most ${busiest} voices sound together`);
  // every melody note belongs to the D minor the piece is in (C# only as the leading tone)
  const scale = new Set([2, 4, 5, 7, 9, 10, 0, 1]);
  for (const n of by('lead')) assert.ok(scale.has(n.m % 12), `lead plays ${n.m}`);
  // dynamics: the quiet section really is sparser than the loudest
  const density = (sec) => sc.steps.slice(sec * 64, sec * 64 + 64).flat().filter((n) => !n.hi).length;
  assert.ok(density(0) * 2 < density(4));
});

test('the sequencer plays each step once, in time, loops, and never chases a backlog', () => {
  const sc = buildScore(), seq = new Sequencer(sc), got = [];
  const emit = (note, t) => got.push([note, t]);
  let now = 0;
  // one full loop and a bit, in 16 ms frames
  const loop = sc.steps.length * sc.stepSeconds;
  while (now < loop + 2) { seq.advance(now, now + LOOKAHEAD, emit, 0); now += 1 / 60; }
  const plain = sc.steps.flat().filter((n) => !n.hi).length;
  assert.equal(seq.loops, 1);
  const firstLoop = got.filter(([, t]) => t < 0.06 + loop - 1e-6);
  assert.equal(firstLoop.length, plain, 'every note of the piece exactly once per loop');
  for (let i = 1; i < got.length; i++) assert.ok(got[i][1] >= got[i - 1][1] - 1e-9, 'times never go backwards');
  for (const [, t] of got) assert.ok(Math.abs((t - 0.06) / STEP_SECONDS - Math.round((t - 0.06) / STEP_SECONDS)) < 1e-6, 'on the grid');
  assert.ok(got.every(([n]) => !n.hi), 'the fierce layer stays out of a calm fight');
  // the loop begins again with the same notes
  assert.deepEqual(got.slice(plain, plain + 5).map(([n]) => n), got.slice(0, 5).map(([n]) => n));

  // a fierce fight adds the extra drums
  const hot = new Sequencer(sc), hotNotes = [];
  for (let t = 0; t < loop; t += 1 / 60) hot.advance(t, t + LOOKAHEAD, (n) => hotNotes.push(n), 1);
  assert.ok(hotNotes.some((n) => n.hi) && hotNotes.length > plain);

  // a long stall: it resumes on the beat, ahead of the clock, with a bounded burst
  const before = got.length, stalled = now + 600;
  const emitted = seq.advance(stalled, stalled + LOOKAHEAD, emit, 0);
  assert.ok(emitted <= 40, `burst of ${emitted} notes after a stall`);
  for (const [, t] of got.slice(before)) assert.ok(t >= stalled, 'nothing is scheduled in the past');
  assert.equal(seq.advance(5, 5, emit), 0);
  seq.reset();
  assert.equal(seq.step, 0);
});

test('silent by default: no context exists until sound is switched on and a gesture unlocks it', () => {
  const a = engine();
  assert.equal(a.status, 'off');
  assert.equal(a.tick(), 0);
  assert.equal(a.handleEvents([{ type: 'hit', side: 'hero', dmg: 20 }], VIEW), 0);
  a.unlock(); // a gesture with nothing switched on makes nothing
  a.setPaused(true); a.setPaused(false); a.setHidden(true); a.setHidden(false);
  a.configure({ volume: 0.5, musicVolume: 1, sfxVolume: 1 });
  assert.equal(FakeAudioContext.made.length, 0);

  a.configure({ music: true }); // a saved preference applied at load: still nothing without a gesture
  assert.equal(a.status, 'locked');
  assert.equal(a.tick(), 0);
  assert.equal(FakeAudioContext.made.length, 0);

  assert.equal(a.unlock(), 'on');
  assert.equal(FakeAudioContext.made.length, 1);
  const ctx = FakeAudioContext.made[0];
  assert.equal(ctx.state, 'running');
  assert.ok(ctx.counts.compressor === 1, 'the mix goes through a limiter');
  a.unlock(); a.configure({ music: true });
  assert.equal(FakeAudioContext.made.length, 1, 'one context, however often it is asked for');
});

test('music and effects switch independently, each with its own gain', () => {
  const a = engine();
  a.configure({ music: true, sfx: false, volume: 1, musicVolume: 0.5, sfxVolume: 0.25 });
  a.unlock();
  const ctx = FakeAudioContext.made[0], hits = [{ type: 'hit', side: 'hero', dmg: 20, element: 'fire' }];
  assert.equal(a.musicBus.gain.value, 0.25 * LEVELS.music);
  assert.equal(a.sfxBus.gain.value, 0);
  assert.equal(a.master.gain.value, 1);

  // music only: notes are scheduled, battle events are not heard
  assert.ok(a.tick() > 0);
  assert.ok(a.voices.music > 0);
  assert.equal(a.handleEvents(hits, VIEW), 0);
  assert.equal(a.voices.sfx, 0);

  // effects on as well
  const seats = started(ctx, 'panner'); // the band's fixed places on the stage
  a.configure({ sfx: true });
  assert.equal(a.sfxBus.gain.value, 0.0625 * LEVELS.sfx);
  assert.equal(a.handleEvents(hits, VIEW), 1);
  const sfxVoices = a.voices.sfx;
  assert.ok(sfxVoices > 0 && sfxVoices <= SFX_VOICES.hit);
  assert.equal(started(ctx, 'panner'), seats + 1, 'one panner per sound');

  // music off: its voices are stopped at once, nothing new is scheduled, the effects carry on
  const musicSources = ctx.live.filter((s) => s.stopAt > ctx.currentTime + 0.1);
  assert.ok(musicSources.length > 0);
  a.configure({ music: false });
  assert.equal(a.musicBus.gain.value, 0);
  assert.equal(a.voices.music, 0);
  assert.ok(ctx.live.every((s) => s.stopAt <= ctx.currentTime + 0.5), 'every scheduled music source was told to stop');
  assert.equal(a.tick(), 0);
  assert.equal(ctx.state, 'running');
  ctx.advance(0.2);
  assert.equal(a.handleEvents(hits, VIEW), 1);

  // effects off too: everything stops and the context rests
  a.configure({ sfx: false });
  assert.equal(a.status, 'off');
  assert.equal(ctx.state, 'suspended');
  assert.equal(a.handleEvents(hits, VIEW), 0);
  assert.deepEqual(a.voices, { music: 0, sfx: 0 });

  // volumes are clamped to a safe range whatever they are given
  a.configure({ sfx: true, volume: 7, musicVolume: -3, sfxVolume: NaN });
  assert.deepEqual([a.want.volume, a.want.musicVolume, a.want.sfxVolume], [1, 0, 0]);
  assert.ok(a.master.gain.value <= 1 && a.sfxBus.gain.value === 0);
});

test('pausing silences the context and resuming carries on where the music stopped', () => {
  const a = engine();
  a.configure({ music: true, sfx: true });
  a.unlock();
  const ctx = FakeAudioContext.made[0];
  for (let i = 0; i < 120; i++) { a.tick(); ctx.advance(1 / 60); }
  const step = a.seq.step, built = ctx.nodes.length, at = ctx.currentTime;
  assert.ok(step > 0);

  a.setPaused(true);
  assert.equal(ctx.state, 'suspended');
  assert.equal(a.status, 'paused');
  for (let i = 0; i < 300; i++) { assert.equal(a.tick(), 0); assert.equal(a.handleEvents([{ type: 'blast', p: 40, kind: 'fire', x: 0 }], VIEW), 0); ctx.advance(1 / 60); }
  assert.equal(ctx.nodes.length, built, 'nothing is built while paused');
  assert.equal(ctx.currentTime, at, 'the audio clock stands still');
  assert.equal(a.seq.step, step);

  // hidden and paused are separate reasons to be quiet: both must clear
  a.setHidden(true); a.setPaused(false);
  assert.equal(ctx.state, 'suspended');
  a.setHidden(false);
  assert.equal(ctx.state, 'running');
  assert.equal(a.status, 'on');
  a.tick(); ctx.advance(0.5); a.tick();
  assert.ok(a.seq.step > step, 'the piece continues rather than starting over');
  assert.equal(a.seq.loops, 0);
});

test('a long battle with sound on keeps voices and nodes bounded and cleans up after itself', () => {
  const a = engine();
  a.configure({ music: true, sfx: true });
  a.unlock();
  const ctx = FakeAudioContext.made[0];
  let peakSfx = 0, peakMusic = 0, peakLive = 0, sounds = 0;
  const w = battle(42, 5 * 60 * 60, (events, world) => {
    const boss = world.both().some((f) => f.cls.tier !== 'hero' && f.cls.tier !== 'grunt' && (f.cls.tier === 'king' || f.cls.tier === 'general'));
    sounds += a.handleEvents(events, world.view);
    a.tick(boss ? 1 : 0);
    ctx.advance(STEP);
    peakSfx = Math.max(peakSfx, a.voices.sfx); peakMusic = Math.max(peakMusic, a.voices.music); peakLive = Math.max(peakLive, ctx.sources.size);
  });
  assert.ok(sounds > 200, `only ${sounds} sounds in five minutes of 4x combat`);
  assert.ok(w.stats.hits > 100);
  assert.ok(peakSfx <= a.maxSfx + 6, `sfx voices peaked at ${peakSfx}`);
  assert.ok(peakMusic <= a.maxMusic, `music voices peaked at ${peakMusic}`);
  assert.ok(peakMusic >= 8, 'the band really is several voices at once');
  assert.ok(peakLive <= a.maxSfx + 6 + a.maxMusic);
  assert.equal(a.dropped.music, 0, 'the music fits inside its own clamp');
  assert.ok(a.seq.loops >= 4);
  // let everything ring out: every source ends and is disconnected, with its envelope and filter
  a.configure({ music: false, sfx: false });
  ctx.state = 'running'; ctx.advance(5);
  assert.equal(ctx.sources.size, 0);
  const sources = ctx.nodes.filter((n) => n.kind === 'oscillator' || n.kind === 'bufferSource');
  assert.ok(sources.length > 5000);
  assert.ok(sources.every((s) => s.ended && s.disconnected));
  const panners = ctx.nodes.filter((n) => n.kind === 'panner');
  assert.ok(panners.length > 200, 'effects were panned');
  assert.equal(panners.filter((n) => !n.disconnected).length, 4, 'per-sound panners are released; only the band\'s four seats remain');
  // only the fixed graph is left connected
  const connected = ctx.nodes.filter((n) => n.outputs.size > 0);
  assert.ok(connected.length <= 24, `${connected.length} nodes still connected`);
  // nothing in five minutes asked for a level that could blow the mix
  const levels = ctx.nodes.filter((n) => n.kind === 'gain' && n.fedAudio);
  assert.ok(levels.length > 5000);
  for (const n of levels) assert.ok(n.gain.peak <= 1, `a gain reached ${n.gain.peak}`);
});

test('a flood of events cannot exceed the polyphony clamp', () => {
  const a = engine({ maxSfxVoices: 12 });
  a.configure({ sfx: true });
  a.unlock();
  const ctx = FakeAudioContext.made[0];
  const flood = EVENT_TYPES.flatMap((type) => [{ type, side: 'hero', dmg: 50, element: 'shock', tier: 'king', p: 52, kind: 'shock', mat: 'stone', x: 10, strikes: 1, status: 'curse', heavy: true }]);
  for (let i = 0; i < 400; i++) {
    a.handleEvents(flood, VIEW);
    ctx.advance(0.003); // far faster than any frame
    assert.ok(a.voices.sfx <= 12 + 6, `${a.voices.sfx} voices at round ${i}`);
  }
  assert.ok(a.dropped.sfx > 0, 'the clamp was actually reached');
});

test('each recipe stays inside its declared voice budget and makes finite, safe sound', () => {
  const variants = [];
  for (const who of VOICE_IDS) variants.push({ id: 'voice', who, dying: true });
  for (const season of ['spring','summer','autumn','winter']) variants.push({id:'season', season});
  for (const weapon of SWING_IDS) variants.push({id:'swing', weapon});
  for (const impact of IMPACT_IDS) variants.push({id:'crit', tone:'ice', impact, heavy:true});
  for (const tone of ['phys', 'fire', 'ice', 'shock', 'holy', 'shadow', 'arcane', 'poison', 'earth', 'water', 'wind']) for (const id of ['hit', 'crit', 'cast', 'blast']) variants.push({ id, tone, heavy: true, size: 1 });
  for (const status of ['burn', 'poison', 'bleed', 'freeze', 'stun', 'curse', 'rage']) variants.push({ id: 'status', status });
  for (const tone of ['wood', 'stone', 'glass', 'metal', 'soft']) variants.push({ id: 'break', tone });
  for (const id of ['miss', 'block', 'heal', 'swing', 'thud', 'fall', 'rotate', 'death', 'kingfall']) variants.push({ id });
  variants.push({ id: 'spawn', hero: true }, { id: 'spawn', hero: false }, { id: 'boss', king: true }, { id: 'boss', king: false }, { id: 'thunder', near: true }, { id: 'thunder', near: false }, { id: 'death', hero: true });
  assert.deepEqual([...new Set(variants.map((v) => v.id))].sort(), [...SFX_IDS].sort(), 'every recipe is exercised');
  for (const v of variants) {
    const a = engine();
    a.configure({ sfx: true }); a.unlock();
    const ctx = FakeAudioContext.made[0], out = { node: ctx.createGain(), n: 0 };
    assert.equal(playSfx(a, { gain: 1, pan: 0, pri: 1, ...v }, 1, out), true);
    const made = ctx.live;
    assert.ok(made.length >= 1 && made.length <= SFX_VOICES[v.id], `${v.id}/${v.tone ?? v.status ?? ''} started ${made.length} sources, budget ${SFX_VOICES[v.id]}`);
    assert.equal(out.n, made.length);
    for (const s of made) {
      assert.ok(s.startAt >= 1 && s.stopAt > s.startAt && s.stopAt - s.startAt < 3.5, 'every source has a short, scheduled life');
      if (s.kind === 'oscillator') assert.ok(s.frequency.events.every(([, hz]) => hz >= 20 && hz <= 8000));
    }
    // summed worst case of one sound at full request gain stays in a range the limiter handles gently
    const peak = ctx.nodes.filter((n) => n.kind === 'gain' && n.fedAudio && n.gain.events.length).reduce((sum, n) => sum + n.gain.peak, 0);
    assert.ok(peak > 0.05 && peak <= 2, `${v.id}/${v.tone ?? v.status ?? ''} peaks at ${peak.toFixed(2)}`);
  }
  assert.equal(playSfx(engine(), { id: 'no-such-sound' }, 0, {}), false);
});

test('all five scores play a full loop with bounded polyphony and distinct arrangements', () => {
  const a = engine(), parts = new Set(); a.configure({music:true}); a.unlock();
  for (const track of TRACKS) {
    const score = a.selectTrack(track.id);
    assert.equal(score.title, track.title); parts.add(score.voices.slice().sort().join(','));
    const bars = score.stepSeconds * score.steps.length;
    for (let t = 0; t < bars + 1; t += 0.05) {
      a.tick(1); assert.equal(a.error, null); assert.ok(a.voices.music <= a.maxMusic); a.ctx.advance(0.05);
    }
    assert.ok(a.seq.loops > 0 && a.voices.music > 0);
  }
  assert.equal(parts.size, 5); assert.equal(a.nextTrack().id, TRACKS[0].id);
});

test('selecting tracks never unlocks, unmutes, resumes or leaves old music connected', () => {
  const a = engine(); a.nextTrack(); a.configure({music:true}); a.nextTrack(); assert.equal(a.ctx,null);
  a.unlock(); a.tick(); const old = [...a.live.music]; assert.ok(old.length);
  a.setPaused(true); a.nextTrack(); assert.equal(a.ctx.state,'suspended');
  assert.ok(old.every(s => s.disconnected && s.stopAt <= a.ctx.currentTime));
  assert.equal(a.tick(),0); a.setPaused(false); assert.ok(a.tick() > 0);
  a.configure({sfx:true, music:false}); a.handleEvents([{type:'block'}],VIEW);
  const fx = [...a.live.sfx]; a.nextTrack(); assert.equal(a.tick(),0); assert.ok(fx.length && fx.every(s => !s.disconnected));
  a.configure({music:true,volume:0}); a.nextTrack(); assert.equal(a.tick(),0);
});

test('missing, refused or rejected Web Audio leaves the wallpaper silent, never broken', async () => {
  const none = new AudioEngine({ AudioContextCtor: null });
  assert.equal(none.configure({ music: true, sfx: true }), 'unsupported');
  assert.equal(none.unlock(), 'unsupported');
  assert.equal(none.tick(), 0);
  assert.equal(none.handleEvents([{ type: 'hit', side: 'hero', dmg: 3 }], VIEW), 0);
  none.setPaused(true); none.setHidden(true);

  const refused = engine();
  FakeAudioContext.refuse = true;
  refused.configure({ music: true });
  assert.equal(refused.unlock(), 'failed');
  assert.match(refused.error, /unavailable/);
  assert.equal(refused.tick(), 0);
  refused.setPaused(true); refused.setPaused(false);
  // switching it on again is a request to retry, and it works once the device is back
  FakeAudioContext.refuse = false;
  refused.configure({ music: false });
  refused.configure({ music: true });
  assert.equal(refused.unlock(), 'on');

  const blocked = engine();
  FakeAudioContext.rejectResume = true;
  const rejections = [];
  const onReject = (err) => rejections.push(err);
  process.on('unhandledRejection', onReject);
  blocked.configure({ sfx: true });
  assert.equal(blocked.unlock(), 'starting');
  assert.equal(blocked.handleEvents([{ type: 'hit', side: 'hero', dmg: 3 }], VIEW), 0);
  await new Promise((r) => setTimeout(r, 20));
  process.off('unhandledRejection', onReject);
  assert.equal(rejections.length, 0, 'a refused resume() is handled');
  // the next gesture succeeds
  FakeAudioContext.rejectResume = false;
  assert.equal(blocked.unlock(), 'on');

  // a context that breaks mid-flight turns the sound off instead of throwing into the frame loop
  const broken = engine();
  broken.configure({ music: true, sfx: true }); broken.unlock();
  FakeAudioContext.made[0].createOscillator = () => { throw new Error('device lost'); };
  assert.equal(broken.tick(), 0);
  assert.equal(broken.status, 'failed');
  assert.equal(broken.handleEvents([{ type: 'hit', side: 'hero', dmg: 3 }], VIEW), 0);
});
