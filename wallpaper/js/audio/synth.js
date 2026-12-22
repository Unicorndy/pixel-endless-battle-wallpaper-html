// Sound made from nothing but oscillators and filtered noise: the instruments the score is played on, and a recipe
// for every sound request in mapping.js. No samples, no files. Everything goes through two primitives, tone() and
// noise(), which register their sources with the engine so it can count, stop and clean up after them.

import { STEP_SECONDS } from "./score.js";

const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

/**
 * An oscillator with an envelope. o: { type, f0, f1 (glide to), dur, gain, attack, hold (seconds at full level before
 * the decay), lp (own low-pass, Hz), lpTo (the low-pass sweeps to this over the note: a synth's filter envelope),
 * q (that filter's resonance), swell (the attack may last nearly the whole note: a riser), detune (cents), at
 * (seconds after t), bend: [ratio, seconds] (the note starts
 * that far off its pitch and slides onto it: the scoop of a bowed or blown attack) }. Returns the oscillator.
 */
export function tone(eng, kind, out, t, o) {
  const ctx = eng.ctx, osc = ctx.createOscillator(), g = ctx.createGain(), t0 = t + (o.at ?? 0), dur = Math.max(0.02, o.dur), a = Math.min(o.attack ?? 0.004, dur * (o.swell ? 0.96 : 0.5));
  osc.type = o.type ?? "sine";
  if (o.bend) { osc.frequency.setValueAtTime(Math.max(20, o.f0 * o.bend[0]), t0); osc.frequency.exponentialRampToValueAtTime(o.f0, t0 + Math.min(o.bend[1], dur * 0.5)); }
  else osc.frequency.setValueAtTime(o.f0, t0);
  if (o.f1 && o.f1 !== o.f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + dur);
  if (o.detune) osc.detune.value = o.detune;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(o.gain, t0 + a);
  if (o.hold > a) g.gain.setValueAtTime(o.gain, t0 + Math.min(o.hold, dur - 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  const nodes = [g];
  let tail = g;
  if (o.lp) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = o.lp;
    if (o.q) f.Q.value = o.q;
    if (o.lpTo && o.lpTo !== o.lp) { f.frequency.setValueAtTime(o.lp, t0); f.frequency.exponentialRampToValueAtTime(Math.max(40, o.lpTo), t0 + dur); }
    g.connect(f); nodes.push(f); tail = f;
  }
  osc.connect(g);
  tail.connect(out.node ?? out);
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
  eng.track(kind, osc, nodes, out.node ? out : null);
  return osc;
}

/** Filtered noise with an envelope. o: { dur, gain, type (filter), f0, f1 (sweep to), q, attack, swell, rate, at }. */
export function noise(eng, kind, out, t, o) {
  const ctx = eng.ctx, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t0 = t + (o.at ?? 0), dur = Math.max(0.02, o.dur), a = Math.min(o.attack ?? 0.002, dur * (o.swell ? 0.96 : 0.5));
  src.buffer = eng.noiseBuffer; src.loop = true;
  if (o.rate) src.playbackRate.value = o.rate;
  f.type = o.type ?? "bandpass";
  f.frequency.setValueAtTime(o.f0, t0);
  if (o.f1 && o.f1 !== o.f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + dur);
  f.Q.value = o.q ?? 0.9;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(o.gain, t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(out.node ?? out);
  src.start(t0, eng.rand() * 1.5);
  src.stop(t0 + dur + 0.03);
  eng.track(kind, src, [f, g], out.node ? out : null);
  return src;
}

// ------------------------------------------------------------------ the band
/** Voices that are struck rather than sung: they take no pitch from the score. */
export const DRUMS = new Set(["kick", "snare", "tom", "hat", "cym", "taiko", "bodh", "shaker", "rim", "anvil", "clap", "ohat", "riser", "boom"]);
/** The most sources one note of each voice starts (a long sung note adds one more, for its vibrato). */
export const NOTE_VOICES = { bass: 1, pad: 2, horn: 2, lead: 3, arp: 1, brass: 3, fiddle: 3, flute: 4, pluck: 2, organ: 2, choir: 2, bell: 3, glock: 2, timp: 2, kick: 2, tom: 1, snare: 2, hat: 1, cym: 1, taiko: 2, bodh: 2, shaker: 1, rim: 2, anvil: 3,
  // the dance rack the sovereigns' themes are played on (see the cases in playNote)
  sub: 1, saw: 3, stab: 1, pump: 1, acid: 1, reese: 2, wob: 2, blip: 1, clap: 2, ohat: 1, riser: 2, boom: 2 };

// a slow vibrato that comes in after a long note has spoken: one more oscillator, bending the others' pitch
function vibrato(eng, t, len, oscs, rate = 5.2, cents = 7) {
  const ctx = eng.ctx, lfo = ctx.createOscillator(), depth = ctx.createGain();
  lfo.frequency.value = rate;
  depth.gain.setValueAtTime(0, t);
  depth.gain.linearRampToValueAtTime(cents, t + Math.min(0.3, len * 0.6));
  lfo.connect(depth);
  for (const o of oscs) depth.connect(o.detune);
  lfo.start(t); lfo.stop(t + len + 0.13);
  eng.track("music", lfo, [depth], null);
}

/**
 * Play one note of a score at time t on the engine's instrument buses. step: the score's seconds per step (pieces
 * differ in tempo and metre); trim: the piece's loudness trim.
 */
export function playNote(eng, note, t, step = STEP_SECONDS, trim = 1) {
  const I = eng.inst, g = (note.g ?? 0.6) * trim, len = Math.max(1, note.d ?? 1) * step, f = note.m ? hz(note.m) : 0;
  const T = (bus, o) => tone(eng, "music", bus, t, o), N = (o) => noise(eng, "music", I.drums, t, o), R = () => eng.rack();
  switch (note.v) {
    case "bass":
      T(I.bass, { type: "sawtooth", f0: f, dur: len + 0.06, gain: 0.4 * g, attack: 0.008, hold: len * 0.75 });
      break;
    case "pad":
      // a detuned pair makes the strings shimmer; the chord's lowest note is doubled by the bass and needs only one
      for (const cents of note.thin ? [0] : [-8, 8]) T(I.pad, { type: "sawtooth", f0: f, detune: cents, dur: len + 0.4, gain: (note.thin ? 0.1 : 0.07) * g, attack: 0.3, hold: len });
      break;
    case "horn":
      for (const cents of [-5, 5]) T(I.horn, { type: "sawtooth", f0: f, detune: cents, dur: len + 0.16, gain: 0.09 * g, attack: 0.07, hold: len });
      break;
    case "lead": {
      const a = T(I.lead, { type: "triangle", f0: f, dur: len + 0.1, gain: 0.2 * g, attack: 0.03, hold: len - 0.02 });
      const b = T(I.lead, { type: "sawtooth", f0: f, dur: len + 0.1, gain: 0.05 * g, attack: 0.05, hold: len - 0.02 });
      // long notes sing
      if (note.d >= 4) vibrato(eng, t, len, [a, b]);
      break;
    }
    case "arp": T(I.arp, { type: "triangle", f0: f, dur: Math.max(len, 0.36), gain: 0.16 * g, attack: 0.003 }); break;
    case "brass": {
      // trumpets: a bright detuned pair that scoops up onto the note and speaks at once
      const a = T(I.brass, { type: "sawtooth", f0: f, detune: -6, dur: len + 0.09, gain: 0.085 * g, attack: 0.022, hold: len * 0.9, bend: [0.972, 0.035] });
      const b = T(I.brass, { type: "sawtooth", f0: f, detune: 6, dur: len + 0.09, gain: 0.085 * g, attack: 0.03, hold: len * 0.9 });
      if (len >= 0.42) vibrato(eng, t, len, [a, b], 5.6, 6);
      break;
    }
    case "fiddle": {
      // a bowed string: a saw with a little of its octave, a quick scoop, vibrato on anything held
      const a = T(I.lead, { type: "sawtooth", f0: f, dur: len + 0.07, gain: 0.1 * g, attack: 0.018, hold: len * 0.9, bend: [0.985, 0.03] });
      const b = T(I.lead, { type: "triangle", f0: f * 2, dur: len + 0.05, gain: 0.035 * g, attack: 0.02, hold: len * 0.8 });
      if (len >= 0.28) vibrato(eng, t, len, [a, b], 6, 9);
      break;
    }
    case "flute": {
      // breath first, then the tone: a sine with a trace of its octave and a puff of air on the attack
      const a = T(I.arp, { f0: f, dur: len + 0.08, gain: 0.2 * g, attack: 0.04, hold: len * 0.9 });
      T(I.arp, { f0: f * 2, dur: len + 0.05, gain: 0.035 * g, attack: 0.05, hold: len * 0.8 });
      noise(eng, "music", I.arp, t, { dur: 0.07, gain: 0.05 * g, f0: Math.min(6000, f * 2), q: 1.5, attack: 0.01 });
      if (len >= 0.4) vibrato(eng, t, len, [a], 5, 8);
      break;
    }
    case "pluck":
      // a lute string: the body of the note, and the pick that set it going
      T(I.arp, { type: "triangle", f0: f, dur: Math.min(0.7, Math.max(len * 1.6, 0.26)), gain: 0.2 * g, attack: 0.002 });
      T(I.arp, { type: "sawtooth", f0: f, dur: 0.06, gain: 0.06 * g, attack: 0.001 });
      break;
    case "organ":
      // pipes: they speak, hold dead level and stop; a square for the reed rank, a sine an octave up for the flute rank
      T(I.lead, { type: "square", f0: f, dur: len + 0.05, gain: 0.07 * g, attack: 0.03, hold: len });
      T(I.lead, { f0: f * 2, dur: len + 0.05, gain: 0.06 * g, attack: 0.04, hold: len });
      break;
    case "choir":
      // voices: a slow detuned pair through the choir's own resonant filter (the vowel)
      for (const cents of [-9, 9]) T(I.choir, { type: "sawtooth", f0: f, detune: cents, dur: len + 0.5, gain: 0.07 * g, attack: 0.28, hold: len });
      break;
    case "bell": {
      // a great bell: partials that do not line up, the high ones dying first
      const d = Math.min(3.2, Math.max(1.2, len));
      T(I.drums, { f0: f, dur: d, gain: 0.2 * g, attack: 0.004 });
      T(I.drums, { f0: f * 2.76, dur: d * 0.5, gain: 0.07 * g, attack: 0.003 });
      T(I.drums, { f0: f * 5.4, dur: d * 0.22, gain: 0.035 * g, attack: 0.002 });
      break;
    }
    case "glock":
      T(I.arp, { f0: f, dur: 0.5, gain: 0.13 * g, attack: 0.002 });
      T(I.arp, { f0: f * 3, dur: 0.16, gain: 0.03 * g, attack: 0.001 });
      break;
    case "timp":
      // a kettle drum has a note: it sags a little as it rings
      T(I.drums, { f0: f, f1: f * 0.94, dur: Math.min(1.1, Math.max(0.5, len)), gain: 0.5 * g });
      N({ dur: 0.045, gain: 0.2 * g, type: "lowpass", f0: 700 });
      break;
    case "kick":
      // the dance kick (punch): a longer, deeper thump with a hard click in front; otherwise the band's bass drum
      if (note.punch) { T(I.drums, { f0: 168, f1: 43, dur: 0.24, gain: 0.72 * g, attack: 0.001, hold: 0.03 }); N({ dur: 0.012, gain: 0.2 * g, type: "highpass", f0: 2800 }); }
      else { T(I.drums, { f0: 118, f1: 44, dur: 0.3, gain: 0.6 * g }); N({ dur: 0.03, gain: 0.18 * g, type: "lowpass", f0: 900 }); }
      break;
    case "tom": T(I.drums, { f0: 196, f1: 104, dur: 0.2, gain: 0.4 * g }); break;
    case "snare": N({ dur: 0.16, gain: 0.3 * g, f0: 1900, q: 0.7 }); T(I.drums, { type: "triangle", f0: 200, f1: 150, dur: 0.08, gain: 0.2 * g }); break;
    case "hat": N({ dur: 0.035, gain: 0.12 * g, type: "highpass", f0: 7500 }); break;
    case "cym": N({ dur: 1.4, gain: 0.12 * g, type: "highpass", f0: 4500 }); break;
    case "taiko": T(I.drums, { f0: 96, f1: 46, dur: 0.5, gain: 0.66 * g }); N({ dur: 0.07, gain: 0.26 * g, type: "lowpass", f0: 420 }); break;
    case "bodh": T(I.drums, { f0: 150, f1: 84, dur: 0.17, gain: 0.5 * g }); N({ dur: 0.03, gain: 0.14 * g, f0: 900, q: 0.8 }); break;
    case "shaker": N({ dur: 0.05, gain: 0.1 * g, type: "highpass", f0: 6000, attack: 0.008 }); break;
    case "rim": T(I.drums, { type: "triangle", f0: 820, dur: 0.04, gain: 0.2 * g }); N({ dur: 0.02, gain: 0.12 * g, f0: 2500, q: 1.2 }); break;
    case "anvil":
      T(I.drums, { type: "triangle", f0: 1245, dur: 0.3, gain: 0.12 * g }); T(I.drums, { type: "triangle", f0: 1870, dur: 0.2, gain: 0.08 * g });
      N({ dur: 0.025, gain: 0.2 * g, type: "highpass", f0: 3000 });
      break;
    // ---- the dance rack: synthesisers and a drum machine, for the sovereigns' themes
    case "sub": T(R().sub, { f0: f, dur: len + 0.04, gain: 0.36 * g, attack: 0.012, hold: len * 0.8 }); break;
    case "saw":
      // the lead: three saws spread across a quarter-tone, the filter closing a little through each note
      for (const cents of [-14, 0, 13]) T(R().synth, { type: "sawtooth", f0: f, detune: cents, dur: len + 0.1, gain: 0.062 * g, attack: 0.012, hold: len * 0.82, lp: 6200, lpTo: 2600 });
      break;
    case "stab": T(R().synth, { type: "sawtooth", f0: f, detune: note.cents ?? 0, dur: len + 0.07, gain: 0.085 * g, attack: 0.005, hold: len * 0.6, lp: 5400, lpTo: 1300, q: 1.4 }); break;
    // a pad that swells in after each beat, as if a kick were ducking it
    case "pump": T(R().synth, { type: "sawtooth", f0: f, detune: note.cents ?? 0, dur: len + 0.05, gain: 0.07 * g, attack: Math.min(0.17, len * 0.5), hold: len * 0.9, lp: 2800 }); break;
    case "acid": T(R().synth, { type: "sawtooth", f0: f, dur: len + 0.03, gain: 0.2 * g, attack: 0.004, hold: len * 0.5, lp: 420 + 3000 * (note.cut ?? 0.5), lpTo: 240, q: 7 }); break;
    case "reese":
      // two low saws beating against each other, the filter falling: the growl under a drum and bass break
      for (const cents of [-19, 19]) T(R().low, { type: "sawtooth", f0: f, detune: cents, dur: len + 0.04, gain: 0.19 * g, attack: 0.008, hold: len * 0.85, lp: 1250, lpTo: 380, q: 2.5 });
      break;
    case "wob": {
      // the wobble: two low saws against each other through a resonant filter thrown as far as the note's `cut` (0..1)
      // says, closing through the note (or opening, if it is told to `rise`). A bar of short notes with different cuts
      // and lengths is the bass talking: no oscillator is spent on an LFO
      const top = 300 + 3300 * Math.max(0, Math.min(1, note.cut ?? 0.5)), floor = 170;
      for (const cents of [-17, 16]) T(R().synth, { type: "sawtooth", f0: f, detune: cents, dur: len + 0.03, gain: 0.15 * g, attack: 0.006, hold: len * 0.85, lp: note.rise ? floor : top, lpTo: note.rise ? top : floor, q: 6 });
      break;
    }
    case "blip": T(R().synth, { type: "square", f0: f, dur: Math.max(len, 0.16), gain: 0.06 * g, attack: 0.002, lp: 4600, lpTo: 800, q: 2 }); break;
    case "clap": N({ dur: 0.022, gain: 0.3 * g, f0: 1700, q: 1 }); N({ dur: 0.17, gain: 0.3 * g, f0: 1450, q: 0.8, at: 0.02 }); break;
    case "ohat": N({ dur: 0.2, gain: 0.1 * g, type: "highpass", f0: 8200 }); break;
    case "riser":
      // air and a whine that climb for the whole length of the note and stop dead
      N({ dur: len, gain: 0.2 * g, f0: 500, f1: 8200, q: 1.3, attack: len, swell: true });
      T(R().synth, { type: "sawtooth", f0: 220, f1: 880, dur: len, gain: 0.05 * g, attack: len, swell: true, lp: 3000 });
      break;
    case "boom": T(R().sub, { f0: 118, f1: 32, dur: 1.3, gain: 0.6 * g, attack: 0.002 }); N({ dur: 1.5, gain: 0.1 * g, type: "highpass", f0: 3600 }); break;
  }
}

// ------------------------------------------------------------------ the battle
/** The most sources any one recipe starts: what the engine's polyphony clamp budgets with (tests hold us to it). */
export const SFX_VOICES = { hit: 5, crit: 7, miss: 1, block: 5, heal: 4, status: 3, swing: 3, cast: 3, spawn: 3, boss: 5, death: 3, kingfall: 6, blast: 4, break: 4, thud: 2, fall: 4, thunder: 3, rotate: 3, voice: 4, season: 4 };

// what each element adds to a blow or a blast: at most two sources each
const ACCENT = {
  phys: () => {},
  fire: (T, N, k) => N({ dur: 0.26, gain: 0.24 * k, type: "lowpass", f0: 3200, f1: 380 }),
  ice: (T, N, k) => { T({ f0: 2093, dur: 0.24, gain: 0.09 * k }); T({ f0: 3136, dur: 0.18, gain: 0.06 * k, at: 0.03 }); },
  shock: (T, N, k) => { T({ type: "sawtooth", f0: 1400, f1: 180, dur: 0.12, gain: 0.1 * k, lp: 3000 }); N({ dur: 0.06, gain: 0.12 * k, type: "highpass", f0: 3500 }); },
  holy: (T, N, k) => { T({ f0: 880, dur: 0.42, gain: 0.07 * k }); T({ f0: 1320, dur: 0.36, gain: 0.06 * k, at: 0.02 }); },
  shadow: (T, N, k) => { T({ type: "sawtooth", f0: 92, f1: 61, dur: 0.32, gain: 0.14 * k, lp: 520 }); T({ type: "sawtooth", f0: 97, f1: 64, dur: 0.32, gain: 0.1 * k, lp: 520 }); },
  arcane: (T, N, k) => { T({ type: "triangle", f0: 660, f1: 1320, dur: 0.16, gain: 0.08 * k }); T({ f0: 990, f1: 1980, dur: 0.18, gain: 0.05 * k, at: 0.05 }); },
  poison: (T, N, k) => { T({ f0: 340, f1: 520, dur: 0.07, gain: 0.1 * k }); T({ f0: 300, f1: 470, dur: 0.07, gain: 0.08 * k, at: 0.085 }); },
  earth: (T, N, k) => { N({ dur: 0.3, gain: 0.26 * k, type: "lowpass", f0: 260, f1: 90 }); T({ f0: 62, f1: 40, dur: 0.28, gain: 0.2 * k }); },
  water: (T, N, k) => N({ dur: 0.26, gain: 0.22 * k, f0: 1100, f1: 350, q: 0.7 }),
  wind: (T, N, k) => N({ dur: 0.32, gain: 0.2 * k, f0: 500, f1: 1600, q: 1.2, attack: 0.05 }),
};
// what gives when scenery breaks: [first crack's filter band, body thump pitch, does it ring?]
const BREAK = { wood: [1500, 170, 0], stone: [800, 110, 0], glass: [3800, 0, 2400], metal: [2600, 0, 1180], soft: [600, 90, 0] };

// a blow, by what dealt it: at most three sources. g: loudness, h: 1 for a heavy blow (longer and lower)
const IMPACT = {
  // an edge: a slice of air, the body under it, a trace of ringing steel
  cut(T, N, g, h) { N({ dur: 0.07 + 0.03 * h, gain: 0.42 * g, f0: 3000, f1: 1200, q: 0.9 }); T({ f0: 170 - 30 * h, f1: 56, dur: 0.11 + 0.1 * h, gain: 0.5 * g }); T({ type: "triangle", f0: 1900, dur: 0.12, gain: 0.05 * g }); },
  // a hammer, a fist, a body: a crack and a deep thump
  blunt(T, N, g, h) { N({ dur: 0.09 + 0.04 * h, gain: 0.45 * g, f0: h ? 800 : 1200, f1: 380, q: 0.8 }); T({ f0: 150 - 30 * h, f1: 46, dur: 0.15 + 0.11 * h, gain: 0.62 * g }); },
  // a point: a tick and a thunk
  pierce(T, N, g, h) { N({ dur: 0.03, gain: 0.4 * g, type: "highpass", f0: 2500 }); T({ f0: 240 - 40 * h, f1: 90, dur: 0.09 + 0.06 * h, gain: 0.5 * g }); },
  // claws: two quick rakes
  claw(T, N, g, h) { N({ dur: 0.04, gain: 0.36 * g, f0: 2400, q: 1.2 }); N({ dur: 0.045, gain: 0.3 * g, f0: 2900, q: 1.2, at: 0.045 }); T({ f0: 180 - 30 * h, f1: 70, dur: 0.1 + 0.08 * h, gain: 0.42 * g }); },
  // teeth: a crunch
  bite(T, N, g, h) { N({ dur: 0.07, gain: 0.42 * g, type: "lowpass", f0: 1800, f1: 600 }); T({ f0: 150 - 20 * h, f1: 70, dur: 0.12 + 0.06 * h, gain: 0.46 * g }); },
  // a bullet: the crack of the shot, its boom, and the thump of what it hit
  shot(T, N, g, h) { N({ dur: 0.05 + 0.03 * h, gain: 0.5 * g, type: "highpass", f0: 1800 }); N({ dur: 0.16 + 0.1 * h, gain: 0.4 * g, type: "lowpass", f0: 1500, f1: 200 }); T({ f0: 150 - 30 * h, f1: 48, dur: 0.12 + 0.08 * h, gain: 0.55 * g }); },
  // a spell landing: a soft puff; its element says the rest
  magic(T, N, g, h) { N({ dur: 0.12, gain: 0.3 * g, type: "lowpass", f0: 2600, f1: 500 }); T({ f0: 200 - 40 * h, f1: 70, dur: 0.14 + 0.1 * h, gain: 0.46 * g }); },
};
// a move beginning, by weapon: at most three sources
const SWING = {
  blade(T, N, g) { N({ dur: 0.14, gain: 0.85 * g, f0: 700, f1: 2600, q: 1, attack: 0.04 }); T({ type: "triangle", f0: 2400, f1: 3200, dur: 0.12, gain: 0.07 * g, attack: 0.03 }); },
  heavy(T, N, g) { N({ dur: 0.26, gain: 0.9 * g, f0: 300, f1: 1100, q: 0.9, attack: 0.1 }); T({ f0: 90, f1: 60, dur: 0.2, gain: 0.3 * g, attack: 0.05 }); },
  thrust(T, N, g) { N({ dur: 0.09, gain: 0.9 * g, f0: 900, f1: 3000, q: 1.1, attack: 0.02 }); T({ type: "triangle", f0: 1800, dur: 0.05, gain: 0.06 * g }); },
  flurry(T, N, g) { [0, 0.075, 0.15].forEach((at, i) => N({ dur: 0.07, gain: (0.74 - i * 0.1) * g, f0: 900 + i * 250, f1: 2800, q: 1.1, attack: 0.02, at })); },
  fist(T, N, g) { N({ dur: 0.11, gain: 0.9 * g, f0: 400, f1: 950, q: 0.9, attack: 0.03 }); },
  claw(T, N, g) { N({ dur: 0.06, gain: 0.6 * g, f0: 2000, f1: 4000, q: 1.2 }); N({ dur: 0.06, gain: 0.5 * g, f0: 2300, f1: 4200, q: 1.2, at: 0.05 }); T({ type: "sawtooth", f0: 110, f1: 85, dur: 0.18, gain: 0.3 * g, lp: 500, attack: 0.02 }); },
  bite(T, N, g) { T({ type: "sawtooth", f0: 140, f1: 90, dur: 0.15, gain: 0.4 * g, lp: 600, attack: 0.02 }); N({ dur: 0.03, gain: 0.3 * g, type: "highpass", f0: 3000, at: 0.1 }); },
  bow(T, N, g) { T({ type: "triangle", f0: 220, f1: 180, dur: 0.16, gain: 0.5 * g, attack: 0.002 }); N({ dur: 0.2, gain: 0.5 * g, f0: 3000, f1: 1800, q: 2, attack: 0.03, at: 0.03 }); },
  launch(T, N, g) { N({ dur: 0.3, gain: 0.9 * g, type: "lowpass", f0: 1800, f1: 300 }); T({ type: "sawtooth", f0: 200, f1: 700, dur: 0.3, gain: 0.2 * g, lp: 1200, attack: 0.02 }); },
  toss(T, N, g) { N({ dur: 0.25, gain: 0.8 * g, f0: 350, f1: 900, q: 1, attack: 0.1 }); },
  // a hammer thumbed back and a cylinder turning: the shots themselves are heard as they land
  gun(T, N, g) { T({ type: "triangle", f0: 1900, dur: 0.03, gain: 0.3 * g }); T({ type: "triangle", f0: 1350, dur: 0.04, gain: 0.34 * g, at: 0.07 }); N({ dur: 0.025, gain: 0.3 * g, type: "highpass", f0: 4200, at: 0.07 }); },
  // a whip rolling out, and the crack at the end of it
  whip(T, N, g) { N({ dur: 0.24, gain: 0.7 * g, f0: 500, f1: 2800, q: 1.2, attack: 0.16 }); N({ dur: 0.03, gain: 0.6 * g, type: "highpass", f0: 3600, at: 0.21 }); T({ type: "triangle", f0: 1300, f1: 320, dur: 0.05, gain: 0.22 * g, at: 0.21 }); },
  cry(T, N, g) { T({ type: "sawtooth", f0: 105, f1: 160, dur: 0.4, gain: 0.34 * g, lp: 800, attack: 0.05 }); T({ type: "sawtooth", f0: 158, f1: 236, dur: 0.4, gain: 0.2 * g, lp: 900, attack: 0.06 }); N({ dur: 0.35, gain: 0.25 * g, type: "lowpass", f0: 400, f1: 1000, attack: 0.1 }); },
};
// a spell being woven, by element: at most three sources
const CAST = {
  fire(T, N, g) { N({ dur: 0.4, gain: 0.5 * g, type: "lowpass", f0: 500, f1: 2400, attack: 0.25 }); T({ type: "sawtooth", f0: 110, f1: 220, dur: 0.4, gain: 0.2 * g, lp: 700, attack: 0.15 }); },
  ice(T, N, g) { [1568, 2093, 2637].forEach((f, i) => T({ f0: f, dur: 0.22, gain: (0.16 - i * 0.03) * g, at: i * 0.05 })); },
  shock(T, N, g) { T({ type: "sawtooth", f0: 90, dur: 0.3, gain: 0.22 * g, lp: 1800, attack: 0.02 }); N({ dur: 0.05, gain: 0.3 * g, type: "highpass", f0: 4000 }); N({ dur: 0.05, gain: 0.3 * g, type: "highpass", f0: 4600, at: 0.12 }); },
  holy(T, N, g) { [523.3, 784, 1046.5].forEach((f, i) => T({ f0: f, dur: 0.5, gain: (0.16 - i * 0.03) * g, attack: 0.15, at: i * 0.03 })); },
  shadow(T, N, g) { T({ type: "sawtooth", f0: 73, f1: 55, dur: 0.5, gain: 0.3 * g, lp: 400, attack: 0.2 }); T({ f0: 311, f1: 294, dur: 0.5, gain: 0.1 * g, attack: 0.2 }); N({ dur: 0.45, gain: 0.25 * g, type: "lowpass", f0: 300, f1: 800, attack: 0.2 }); },
  arcane(T, N, g) { T({ type: "triangle", f0: 440, f1: 880, dur: 0.2, gain: 0.2 * g }); T({ f0: 660, f1: 1320, dur: 0.2, gain: 0.14 * g, at: 0.08 }); T({ f0: 1320, f1: 1760, dur: 0.2, gain: 0.1 * g, at: 0.16 }); },
  poison(T, N, g) { [[300, 500, 0], [380, 620, 0.09], [260, 430, 0.17]].forEach(([a, b, at]) => T({ f0: a, f1: b, dur: 0.07, gain: 0.28 * g, at })); },
  earth(T, N, g) { N({ dur: 0.4, gain: 0.6 * g, type: "lowpass", f0: 200, f1: 90, attack: 0.1 }); T({ f0: 55, f1: 45, dur: 0.4, gain: 0.4 * g, attack: 0.08 }); },
  water(T, N, g) { N({ dur: 0.35, gain: 0.5 * g, f0: 500, f1: 1400, q: 0.8, attack: 0.2 }); T({ f0: 400, f1: 700, dur: 0.2, gain: 0.14 * g, attack: 0.05 }); },
};
// what each creature says when it arrives (or, lower and slower, when it dies): at most four sources.
// g: loudness, d: how drawn out (1 arriving, longer dying)
const VOICE = {
  slime(T, N, g, d) { T({ f0: 220, f1: 120, dur: 0.18 * d, gain: 0.34 * g }); T({ f0: 160, f1: 240, dur: 0.16 * d, gain: 0.26 * g, at: 0.08 }); N({ dur: 0.12 * d, gain: 0.3 * g, type: "lowpass", f0: 700, f1: 300 }); },
  bat(T, N, g, d) { [0, 0.07, 0.14].forEach((at, i) => T({ f0: 3200 + i * 300, f1: 4200, dur: 0.05 * d, gain: 0.16 * g, at: at * d })); },
  ghost(T, N, g, d) { T({ f0: 420, f1: 330, dur: 0.7 * d, gain: 0.2 * g, attack: 0.2 }); T({ f0: 428, f1: 336, dur: 0.7 * d, gain: 0.18 * g, attack: 0.2 }); N({ dur: 0.6 * d, gain: 0.16 * g, f0: 800, f1: 500, q: 2, attack: 0.3 }); },
  skull(T, N, g, d) { [520, 470, 430, 390].forEach((f, i) => T({ type: "square", f0: f, dur: 0.06, gain: 0.16 * g, lp: 1800, at: i * 0.08 * d })); },
  eye(T, N, g, d) { T({ f0: 900, f1: 300, dur: 0.25 * d, gain: 0.26 * g }); T({ type: "sawtooth", f0: 60, dur: 0.25 * d, gain: 0.2 * g, lp: 900 }); },
  snake(T, N, g, d) { N({ dur: 0.35 * d, gain: 0.3 * g, type: "highpass", f0: 5000, attack: 0.08 }); N({ dur: 0.12, gain: 0.22 * g, type: "highpass", f0: 7000, at: 0.2 * d }); },
  wisp(T, N, g, d) { [1760, 2637, 2093].forEach((f, i) => T({ f0: f, dur: 0.3 * d, gain: 0.14 * g, at: i * 0.06 })); },
  bones(T, N, g, d) { [1100, 1500, 900, 1300].forEach((f, i) => T({ type: "triangle", f0: f, dur: 0.035, gain: 0.3 * g, at: [0, 0.05, 0.1, 0.16][i] * d })); },
  grunt(T, N, g, d) { T({ type: "sawtooth", f0: 120, f1: 85, dur: 0.22 * d, gain: 0.34 * g, lp: 700, attack: 0.02 }); T({ type: "sawtooth", f0: 180, f1: 130, dur: 0.2 * d, gain: 0.2 * g, lp: 900, attack: 0.02 }); N({ dur: 0.1, gain: 0.2 * g, type: "lowpass", f0: 500 }); },
  chant(T, N, g, d) { T({ type: "sawtooth", f0: 147, dur: 0.5 * d, gain: 0.24 * g, lp: 600, attack: 0.1 }); T({ type: "sawtooth", f0: 220, dur: 0.5 * d, gain: 0.16 * g, lp: 600, attack: 0.1 }); T({ f0: 440, f1: 415, dur: 0.5 * d, gain: 0.08 * g, attack: 0.12 }); },
  shriek(T, N, g, d) { T({ f0: 700, f1: d > 1 ? 380 : 1500, dur: 0.4 * d, gain: 0.2 * g, attack: 0.04 }); T({ type: "sawtooth", f0: 705, f1: d > 1 ? 384 : 1490, dur: 0.4 * d, gain: 0.07 * g, lp: 2500, attack: 0.04 }); N({ dur: 0.3 * d, gain: 0.16 * g, f0: 2500, q: 1.5, attack: 0.08 }); },
  stone(T, N, g, d) { N({ dur: 0.6 * d, gain: 0.5 * g, type: "lowpass", f0: 180, f1: 70, attack: 0.08 }); T({ f0: 50, f1: 38, dur: 0.5 * d, gain: 0.4 * g, attack: 0.05 }); N({ dur: 0.05, gain: 0.3 * g, f0: 500, q: 1.2, at: 0.1 }); },
  roar(T, N, g, d) { T({ type: "sawtooth", f0: 95, f1: 60, dur: 0.7 * d, gain: 0.3 * g, lp: 600, attack: 0.05 }); T({ type: "sawtooth", f0: 142, f1: 88, dur: 0.7 * d, gain: 0.18 * g, lp: 800, attack: 0.06 }); N({ dur: 0.7 * d, gain: 0.3 * g, type: "lowpass", f0: 900, f1: 250, attack: 0.1 }); },
  wood(T, N, g, d) { T({ type: "sawtooth", f0: 70, f1: 96, dur: 0.5 * d, gain: 0.3 * g, lp: 500, attack: 0.1 }); N({ dur: 0.05, gain: 0.36 * g, f0: 1400, q: 1.5, at: 0.12 }); N({ dur: 0.06, gain: 0.3 * g, f0: 1100, q: 1.5, at: 0.3 * d }); N({ dur: 0.4 * d, gain: 0.14 * g, type: "highpass", f0: 4000, attack: 0.15 }); },
};
export const VOICE_IDS = Object.keys(VOICE), SWING_IDS = Object.keys(SWING), CAST_IDS = Object.keys(CAST), IMPACT_IDS = Object.keys(IMPACT);
// three tunings for things that should not sound the same twice running
const CLANG = [[587, 1481, 2217, 3320], [659, 1245, 2489, 3729], [523, 1397, 2093, 2960]];
const CHIME = [[587.3, 880, 1174.7], [523.3, 784, 1046.5], [659.3, 987.8, 1318.5]];
const ARRIVE = [[392, 784, 1174.7], [440, 880, 1318.5], [349.2, 698.5, 1046.5]];
// the year turning: three soft bells for each season
const SEASON = { spring: [659.3, 784, 987.8], summer: [587.3, 740, 880], autumn: [587.3, 493.9, 440], winter: [1318.5, 987.8, 1975.5] };

const RECIPES = {
  hit(T, N, s) {
    const g = s.gain;
    (IMPACT[s.impact] ?? IMPACT.blunt)(T, N, g, s.heavy ? 1 : 0);
    (ACCENT[s.tone] ?? ACCENT.phys)(T, N, g);
  },
  crit(T, N, s) {
    RECIPES.hit(T, N, s);
    T({ type: "triangle", f0: 1318.5, dur: 0.38, gain: 0.13 * s.gain });
    T({ type: "triangle", f0: 1975.5, dur: 0.3, gain: 0.08 * s.gain, at: 0.015 });
  },
  miss(T, N, s) { const up = s.alt !== 1; N({ dur: 0.2, gain: s.gain, f0: up ? 600 : 2200, f1: up ? 2400 : 700, q: 1, attack: 0.05 }); },
  block(T, N, s) {
    // steel on steel: partials that do not line up, so it clangs rather than sings
    const P = CLANG[(s.alt ?? 0) % CLANG.length];
    [[0.26, 0.3], [0.2, 0.24], [0.13, 0.18], [0.08, 0.12]].forEach(([k, d], i) => T({ type: "triangle", f0: P[i], dur: d, gain: k * s.gain }));
    N({ dur: 0.035, gain: 0.5 * s.gain, f0: 3000, q: 0.6 });
  },
  heal(T, N, s) {
    CHIME[(s.alt ?? 0) % CHIME.length].forEach((f, i) => T({ f0: f, dur: 0.42, gain: 0.22 * s.gain, at: i * 0.075 }));
    N({ dur: 0.35, gain: 0.06 * s.gain, type: "highpass", f0: 6000, attack: 0.15 });
  },
  status(T, N, s) {
    const g = s.gain;
    switch (s.status) {
      case "burn": N({ dur: 0.3, gain: 0.8 * g, f0: 2400, f1: 700, q: 0.8 }); break;
      case "poison": ACCENT.poison(T, N, g * 2.6); break;
      case "bleed": N({ dur: 0.07, gain: 0.45 * g, type: "lowpass", f0: 1400 }); T({ f0: 230, f1: 150, dur: 0.16, gain: 0.3 * g }); break;
      case "freeze": ACCENT.ice(T, N, g * 1.4); N({ dur: 0.04, gain: 0.2 * g, type: "highpass", f0: 5000 }); break;
      case "stun": T({ type: "triangle", f0: 660, f1: 440, dur: 0.14, gain: 0.3 * g }); T({ type: "triangle", f0: 620, f1: 415, dur: 0.16, gain: 0.26 * g, at: 0.15 }); break;
      case "curse": T({ type: "sawtooth", f0: 110, dur: 0.55, gain: 0.22 * g, lp: 600, attack: 0.05 }); T({ type: "sawtooth", f0: 116.5, dur: 0.55, gain: 0.18 * g, lp: 600, attack: 0.05 }); break;
      case "petrify": N({ dur: 0.55, gain: 0.5 * g, type: "lowpass", f0: 320, f1: 90, attack: 0.12 }); T({ type: "triangle", f0: 420, f1: 180, dur: 0.07, gain: 0.2 * g, at: 0.1 }); T({ type: "triangle", f0: 330, f1: 150, dur: 0.08, gain: 0.2 * g, at: 0.3 }); break;
      case "rage": T({ type: "sawtooth", f0: 82, f1: 124, dur: 0.42, gain: 0.2 * g, lp: 700, attack: 0.04 }); N({ dur: 0.4, gain: 0.14 * g, type: "lowpass", f0: 300, f1: 900, attack: 0.1 }); break;
    }
  },
  swing(T, N, s) { (SWING[s.weapon] ?? SWING.blade)(T, N, s.gain); },
  cast(T, N, s) { (CAST[s.tone] ?? CAST.arcane)(T, N, s.gain); },
  spawn(T, N, s) {
    const g = s.gain;
    if (s.hero) { const [a, b, c] = ARRIVE[(s.alt ?? 0) % ARRIVE.length]; T({ f0: a, f1: b, dur: 0.5, gain: 0.24 * g, attack: 0.08 }); T({ f0: c, dur: 0.5, gain: 0.14 * g, at: 0.28 }); N({ dur: 0.45, gain: 0.2 * g, type: "highpass", f0: 3000, attack: 0.15 }); }
    else { T({ type: "sawtooth", f0: 72, f1: 48, dur: 0.6, gain: 0.32 * g, lp: 420, attack: 0.06 }); N({ dur: 0.6, gain: 0.32 * g, type: "lowpass", f0: 1200, f1: 180, attack: 0.08 }); T({ f0: 233, f1: 110, dur: 0.4, gain: 0.12 * g, at: 0.1 }); }
  },
  boss(T, N, s) {
    // a war horn: a low fifth that swells, with a drum under it
    const g = s.gain, d = s.king ? 2.1 : 1.5;
    for (const [f, k] of [[73.4, 0.2], [110, 0.14], [146.8, 0.12]]) T({ type: "sawtooth", f0: f, f1: f * (s.king ? 0.94 : 1), dur: d, gain: k * g, lp: 640, attack: 0.18, hold: d * 0.6 });
    T({ f0: 100, f1: 38, dur: 0.6, gain: 0.6 * g });
    N({ dur: 0.9, gain: 0.14 * g, type: "lowpass", f0: 500, f1: 120, attack: 0.02 });
  },
  death(T, N, s) {
    const g = s.gain;
    T({ type: "triangle", f0: s.hero ? 523 : 330, f1: s.hero ? 196 : 98, dur: 0.55, gain: 0.18 * g, attack: 0.01 });
    T({ f0: 120, f1: 40, dur: 0.32, gain: 0.55 * g });
    N({ dur: 0.3, gain: 0.2 * g, type: "lowpass", f0: 900, f1: 200 });
  },
  kingfall(T, N, s) {
    const g = s.gain;
    [[293.7, 0], [220, 0.28], [146.8, 0.56]].forEach(([f, at]) => T({ type: "sawtooth", f0: f, f1: f * 0.5, dur: 1.5, gain: 0.13 * g, lp: 900, attack: 0.03, at }));
    T({ f0: 90, f1: 30, dur: 1.1, gain: 0.7 * g });
    N({ dur: 1.7, gain: 0.3 * g, type: "lowpass", f0: 2600, f1: 140 });
    N({ dur: 0.9, gain: 0.1 * g, type: "highpass", f0: 5000, at: 0.02 });
  },
  blast(T, N, s) {
    const g = s.gain, d = 0.3 + 0.5 * (s.size ?? 0.5);
    N({ dur: d, gain: 0.55 * g, type: "lowpass", f0: 2600, f1: 130, q: 0.5 });
    T({ f0: 96, f1: 34, dur: d * 0.9, gain: 0.7 * g });
    (ACCENT[s.tone] ?? ACCENT.fire)(T, N, g * 0.8);
  },
  break(T, N, s) {
    const g = s.gain, [band, thump, ring] = BREAK[s.tone] ?? BREAK.wood;
    [0, 0.045, 0.1].forEach((at, i) => N({ dur: 0.05 + i * 0.03, gain: (0.4 - i * 0.1) * g, f0: band * (1 + i * 0.25), q: 1.4, at }));
    if (ring) T({ type: "triangle", f0: ring, f1: ring * 0.97, dur: 0.3, gain: 0.2 * g });
    else T({ f0: thump, f1: thump * 0.5, dur: 0.12, gain: 0.4 * g });
  },
  thud(T, N, s) { T({ f0: 110, f1: 44, dur: 0.15, gain: 0.6 * s.gain }); N({ dur: 0.06, gain: 0.2 * s.gain, type: "lowpass", f0: 320 }); },
  fall(T, N, s) {
    const g = s.gain;
    T({ f0: 82, f1: 34, dur: 0.38, gain: 0.65 * g });
    N({ dur: 0.42, gain: 0.3 * g, type: "lowpass", f0: 520, f1: 100 });
    N({ dur: 0.05, gain: 0.3 * g, f0: 1700, q: 1.3 });
    N({ dur: 0.07, gain: 0.2 * g, f0: 1200, q: 1.3, at: 0.07 });
  },
  thunder(T, N, s) {
    const g = s.gain;
    if (s.near) { N({ dur: 0.12, gain: 0.5 * g, type: "highpass", f0: 1800 }); N({ dur: 2.2, gain: 0.5 * g, type: "lowpass", f0: 420, f1: 60, q: 0.6, at: 0.03 }); T({ f0: 60, f1: 30, dur: 1.2, gain: 0.45 * g, at: 0.03 }); }
    else { N({ dur: 2.6, gain: 0.5 * g, type: "lowpass", f0: 230, f1: 50, q: 0.6, attack: 0.25 }); T({ f0: 48, f1: 30, dur: 1.6, gain: 0.3 * g, attack: 0.2 }); }
  },
  rotate(T, N, s) {
    // the land changes: a breath of wind and two far bells
    N({ dur: 1.3, gain: 0.55 * s.gain, f0: 320, f1: 1500, q: 1, attack: 0.5 });
    T({ f0: 880, dur: 0.9, gain: 0.16 * s.gain, at: 0.2 });
    T({ f0: 1318.5, dur: 0.9, gain: 0.12 * s.gain, at: 0.42 });
  },
  voice(T, N, s) { (VOICE[s.who] ?? VOICE.grunt)(T, N, s.gain, s.dying ? 1.5 : 1); },
  season(T, N, s) {
    (SEASON[s.season] ?? SEASON.spring).forEach((f, i) => T({ f0: f, dur: 1.1, gain: 0.2 * s.gain, at: 0.25 + i * 0.22 }));
    N({ dur: 1.6, gain: 0.4 * s.gain, f0: 400, f1: 1200, q: 1, attack: 0.6 });
  },
};

export const SFX_IDS = Object.keys(RECIPES);

/**
 * Play one sound request (mapping.js) at time t through `out` (the engine's per-sound panned output). s.v (default 1)
 * shifts every pitch in the recipe: the engine varies it a little each time so that no two blows are quite alike.
 */
export function playSfx(eng, s, t, out) {
  const recipe = RECIPES[s.id];
  if (!recipe) return false;
  const v = Number.isFinite(s.v) && s.v > 0 ? Math.max(0.5, Math.min(2, s.v)) : 1, sh = (o) => (v === 1 ? o : { ...o, f0: o.f0 * v, f1: o.f1 ? o.f1 * v : o.f1, lp: o.lp ? o.lp * v : o.lp });
  recipe((o) => tone(eng, "sfx", out, t, sh(o)), (o) => noise(eng, "sfx", out, t, sh(o)), s);
  return true;
}
