// The wallpaper's music library: every piece the band can play, as data. All of it is original, written for this
// wallpaper, and made from nothing but note numbers: there are no samples and no borrowed tunes. A track's build()
// lays its notes out on a grid of steps exactly as score.js does for the first piece, so the same Sequencer walks any
// of them and synth.js plays the notes on whatever instruments the notes name.
//
//   1  The Field Never Empties     D minor     4/4   104   the war march the wallpaper has always had (score.js)
//   2  Steel and Thunder           E minor     4/4   152   a cavalry gallop: brass over a sixteenth-note charge
//   3  Dance of Blades             A dorian    6/8   132   a duelling jig: fiddle, flute, lute and frame drum
//   4  Court of the Demon King     C minor    12/8    76   the boss's procession: organ, choir, a tolling bell, taiko
//   5  Banners at Dawn             D major     4/4   132   a victory fanfare: trumpets, timpani and a parade snare
//
//
// and, for the sovereigns beyond the gate only, five dance pieces played on synthesisers and a drum machine:
//
//      Crown Circuit               F minor     4/4   128   the Regent: house. Four on the floor, off-beat bass, stabs
//      Nightwing Velocity          C# minor    4/4   174   Vesper: drum and bass. A two-step break over a reese
//      Glacier Ascendant           A minor     4/4   138   the Frost Titan: trance. A galloping bass, a running arpeggio,
//                                                          gated chords, a long still breakdown
//      Ouroboros Drive             D phrygian  4/4   145   the Void Serpent: psytrance. Kick, bass, bass, bass under a
//                                  dominant                snake-charmer's tune
//      Miasma Machine              G minor     4/4   140   the Plague Colossus: dubstep. Half-time, a wobbling bass, a bell
//
// Nothing here touches Web Audio, so all of it runs (and is tested) under Node.

import { buildScore, BPM, STEPS_PER_BAR } from "./score.js";

// ------------------------------------------------------------------ a little music theory
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pcOf = (name) => (((PC[name[0]] + (name[1] === "#" ? 1 : name[1] === "b" ? -1 : 0)) % 12) + 12) % 12;
/** "F#4" -> 66, "Bb3" -> 58, "C4" -> 60. */
export function midi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`not a note: ${name}`);
  return 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
}
/**
 * A bar of melody written out: "E5:3 E5:1 G5:2 -:2 B5:8" is notes and rests ("-") with their lengths in steps, one after
 * the other. Returns [[step, midi, steps long], ...].
 */
export function line(str) {
  const out = [];
  let s = 0;
  for (const tok of str.trim().split(/\s+/)) {
    const [n, l = "1"] = tok.split(":"), len = Number(l);
    if (!(len > 0)) throw new Error(`bad length in "${tok}"`);
    if (n !== "-") out.push([s, midi(n), len]);
    s += len;
  }
  return out;
}
const QUALITY = { "": [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6], sus: [0, 5, 7] };
const CHORD_CACHE = new Map();
/**
 * A chord from its symbol ("Em", "Db", "Bm", "Asus"): { name, pcs (its pitch classes), bass (midi, A1..G#2), tones (four
 * notes in close position from the C below middle C up: root, third, fifth, root) }.
 */
export function chord(sym) {
  let c = CHORD_CACHE.get(sym);
  if (c) return c;
  const m = /^([A-G][#b]?)(m|dim|sus)?$/.exec(sym);
  if (!m) throw new Error(`not a chord: ${sym}`);
  // 48 is the C below middle C; 33 is the A the bass's lowest octave starts on
  const root = pcOf(m[1]), iv = QUALITY[m[2] ?? ""], lowest = 48 + root;
  const tones = [...iv.map((i) => lowest + i), lowest + 12];
  CHORD_CACHE.set(sym, (c = { name: sym, pcs: iv.map((i) => (root + i) % 12), bass: 33 + ((root + 3) % 12), tones }));
  return c;
}

/** Notes being laid out on a grid: put() them bar by bar, then done() hands back a score the Sequencer can walk. */
class Sheet {
  constructor(stepsPerBar) { this.spb = stepsPerBar; this.steps = []; this.bar = 0; this.chords = []; }
  put(step, note) { (this.steps[this.bar * this.spb + step] ??= []).push(note); }
  /** A written-out bar of melody on one voice. */
  tune(voice, str, g, extra = {}) { if (str) for (const [s, m, d] of line(str)) this.put(s, { v: voice, m, d, g, ...extra }); }
  /** The chord held by `voice`: its lowest `n` tones (shifted by `up` semitones), `len` steps long, from `step`. */
  hold(voice, ch, len, g, { n = 3, up = 0, step = 0, thin = true } = {}) {
    ch.tones.slice(0, n).forEach((m, i) => this.put(step, { v: voice, m: m + up, d: len, g, ...(thin && i === 0 ? { thin: true } : {}) }));
  }
  /** Unpitched hits of one drum on the given steps. g: a number, or step => number. */
  hits(voice, steps, g, extra = {}) { for (const s of steps) this.put(s, { v: voice, d: 1, g: typeof g === "function" ? g(s) : g, ...extra }); }
  next(ch) { this.chords[this.bar] = ch.name; this.bar++; }
  done(meta) {
    const total = this.bar * this.spb, steps = this.steps;
    for (let i = 0; i < total; i++) steps[i] ??= [];
    steps.length = total;
    const voices = [...new Set(steps.flat().map((n) => n.v))];
    return { ...meta, stepsPerBar: this.spb, stepSeconds: 60 / meta.bpm / meta.stepsPerBeat, bars: this.bar, steps, voices, chords: this.chords };
  }
}
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
const EVERY = { 2: [0, 2, 4, 6, 8, 10, 12, 14], 4: [0, 4, 8, 12], 16: range(0, 16) };

// ------------------------------------------------------------------ 2. Steel and Thunder
function steelAndThunder() {
  const S = new Sheet(16);
  const A = ["E5:3 E5:1 G5:2 B5:2 A5:3 G5:1 F#5:2 E5:2", "G5:3 G5:1 E5:2 C5:2 E5:4 G5:4", "F#5:3 F#5:1 A5:2 D6:2 C6:3 B5:1 A5:2 F#5:2", "G5:4 F#5:2 E5:2 E5:8"];
  const A2 = [A[0], "G5:3 G5:1 E5:2 G5:2 C6:4 B5:2 A5:2", "A5:3 A5:1 F#5:2 D5:2 F#5:4 A5:4", "B5:6 A5:2 F#5:4 D#5:4"];
  const B = ["B5:6 D6:2 B5:4 G5:4", "A5:6 F#5:2 A5:4 D6:4", "E6:6 D6:2 B5:4 G5:4", "G5:4 E5:4 C6:4 B5:2 A5:2"];
  const B2 = ["B5:6 D6:2 G6:4 D6:4", "F#6:6 E6:2 D6:4 A5:4", "F#5:4 B5:4 D#6:4 F#6:4", "E6:12 -:4"];
  const REST = ["A4:8 C5:4 E5:4", "B4:8 G4:4 E4:4", "A4:4 C5:4 E5:4 A5:4", "F#5:4 D#5:4 B4:4 B5:4"];
  const END = ["E5:4 G5:4 C6:6 B5:2", "A5:4 D6:4 F#6:6 E6:2", "E6:4 B5:4 G5:4 B5:4", "E5:3 E5:1 E5:2 E5:2 E5:8"];
  const GALLOP = [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15], UPDOWN = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 1, 2, 1];
  const FORM = [
    { name: "charge", chords: "Em Em Em Em", L: 0 },
    { name: "ride", chords: "Em C D Em", lead: A, L: 1 },
    { name: "ride on", chords: "Em C D B", lead: A2, L: 1 },
    { name: "banner", chords: "G D Em C", lead: B, L: 2 },
    { name: "storm", chords: "G D B Em", lead: B2, L: 2 },
    { name: "breath", chords: "Am Em Am B", lead: REST, L: -1 },
    { name: "ride again", chords: "Em C D Em", lead: A, L: 2 },
    { name: "thunder", chords: "C D Em Em", lead: END, L: 2 },
  ];
  for (const sec of FORM) {
    sec.chords.split(" ").forEach((sym, b) => {
      const ch = chord(sym), L = sec.L, last = b === 3;
      if (L === -1) {
        // the breath before the last charge: one long bass note, strings, a far horn call and a drum that gathers
        S.put(0, { v: "bass", m: ch.bass, d: 14, g: 0.6 });
        S.hold("pad", ch, 16, 0.6);
        S.tune("horn", sec.lead[b], 0.7);
        S.hits("kick", [0], 0.6); S.hits("tom", [8], 0.4);
        if (last) for (const s of range(8, 16)) S.put(s, { v: "snare", d: 1, g: 0.16 + (s - 8) * 0.055 });
      } else {
        // the charge: a galloping bass, and from the second bar of the intro on, the whole troop
        for (const s of GALLOP) S.put(s, { v: "bass", m: ch.bass + (L === 2 ? (s % 4 === 3 ? 12 : 0) : s === 6 || s === 14 ? 12 : 0), d: 1, g: s % 4 === 0 ? 0.8 : 0.6 });
        if (L > 0 || b >= 2) S.hold("pad", ch, 16, L === 0 ? 0.5 : 0.62);
        if (sec.lead) S.tune("brass", sec.lead[b], L === 2 ? 0.8 : 0.72);
        if (L === 2) { S.put(0, { v: "horn", m: ch.tones[0], d: 12, g: 0.5 }); S.put(0, { v: "horn", m: ch.tones[1], d: 12, g: 0.42 }); }
        if (L === 2 || (L === 0 && b >= 2)) for (const s of EVERY[16]) S.put(s, { v: "pluck", m: ch.tones[UPDOWN[s]] + 12, d: 1, g: s % 4 === 0 ? 0.4 : 0.28 });
        S.put(0, { v: "timp", m: ch.bass + 12, d: 4, g: L === 0 ? 0.4 : 0.55 });
        if (L === 2) S.put(8, { v: "timp", m: ch.bass + 12, d: 4, g: 0.4 });
        S.hits("kick", L === 0 && b === 0 ? [0, 8] : EVERY[4], (s) => (s % 8 === 0 ? 0.8 : 0.6));
        if (L === 2) S.hits("kick", [7, 15], 0.35);
        if (L > 0 || b >= 2) S.hits("snare", [4, 12], 0.55);
        if (L > 0 || b >= 1) S.hits("hat", L === 2 ? EVERY[16] : EVERY[2], (s) => (s % 4 === 2 ? 0.3 : s % 2 ? 0.14 : 0.2));
        if (last) S.hits("tom", [12, 13, 14, 15], (s) => 0.36 + (s - 12) * 0.08);
        if (b === 0 && L > 0) S.put(0, { v: "cym", d: 8, g: L === 2 ? 0.5 : 0.38 });
        // a general or the demon king on the field: war drums under everything
        S.hits("taiko", [0, 8], 0.5, { hi: true }); S.hits("tom", [2, 6, 10, 14], 0.3, { hi: true });
      }
      S.next(ch);
    });
  }
  return S.done({ bpm: 152, stepsPerBeat: 4, scale: [4, 6, 7, 9, 11, 0, 2, 3], sections: FORM.map((s) => s.name) });
}

// ------------------------------------------------------------------ 3. Dance of Blades
function danceOfBlades() {
  const S = new Sheet(6);
  const A = ["A4:1 C5:1 E5:1 A5:2 G5:1", "G5:1 D5:1 B4:1 G4:2 B4:1", "A4:1 C5:1 E5:1 A5:1 G5:1 E5:1", "G5:1 E5:1 D5:1 B4:3", "A4:1 C5:1 E5:1 A5:2 B5:1", "G5:1 B5:1 D6:1 B5:2 G5:1", "E5:1 G5:1 B5:1 A5:1 G5:1 F#5:1", "E5:1 D5:1 C5:1 A4:3"];
  const A2 = [...A.slice(0, 3), "G5:1 E5:1 D5:1 E5:3", ...A.slice(4, 7), "E5:1 C5:1 B4:1 A4:3"];
  const B = ["C6:2 G5:1 E5:1 G5:1 C6:1", "B5:2 G5:1 D5:1 G5:1 B5:1", "A5:1 B5:1 C6:1 B5:1 A5:1 G5:1", "E5:1 G5:1 B5:1 E6:3", "C6:2 G5:1 E5:1 G5:1 C6:1", "D6:2 A5:1 F#5:1 A5:1 D6:1", "E6:1 D6:1 B5:1 G5:1 A5:1 B5:1", "A5:3 E5:1 C5:1 A4:1"];
  const C = ["E5:3 A5:3", "G5:2 E5:1 C5:3", "D5:3 G5:3", "B5:2 A5:1 G5:3", "F#5:3 A5:3", "D6:2 C6:1 A5:3", "B5:3 G5:2 E5:1", "F#5:1 G5:1 A5:1 B5:3"];
  // a third under the fiddle for the last time round, kept inside the chord of each bar
  const A_UNDER = ["E4:3 E5:3", "D5:3 D4:3", "E4:3 E5:3", "B4:3 G4:3", "E4:3 E5:3", "D5:3 G5:3", "B4:3 E5:3", "C5:3 E4:3"];
  const FORM = [
    { name: "first blood", chords: "Am G Am Em Am G Em Am", lead: A, L: 1 },
    { name: "riposte", chords: "Am G Am Em Am G Em Am", lead: A2, L: 2 },
    { name: "the leap", chords: "C G Am Em C D Em Am", lead: B, L: 2 },
    { name: "the leap again", chords: "C G Am Em C D Em Am", lead: B, L: 3 },
    { name: "circling", chords: "Am Am G G D D Em Em", lead: C, L: 0 },
    { name: "last dance", chords: "Am G Am Em Am G Em Am", lead: A2, under: A_UNDER, L: 3 },
  ];
  for (const sec of FORM) {
    sec.chords.split(" ").forEach((sym, b) => {
      const ch = chord(sym), L = sec.L, last = b === 7, t = ch.tones;
      if (L === 0) {
        // the duellists circle: a drone, a slow air on the flute, the drum only breathing
        S.put(0, { v: "bass", m: ch.bass, d: 6, g: 0.55 });
        S.hold("pad", ch, 6, 0.6);
        S.tune("flute", sec.lead[b], 0.75);
        S.put(0, { v: "pluck", m: t[0] + 12, d: 3, g: 0.4 }); S.put(3, { v: "pluck", m: t[2] + 12, d: 3, g: 0.32 });
        S.hits("bodh", [0], 0.45);
        if (last) S.hits("bodh", [3, 4, 5], (s) => 0.3 + (s - 3) * 0.1);
      } else {
        S.tune("fiddle", sec.lead[b], L === 3 ? 0.8 : 0.74);
        // the flute joins: doubling the tune the second time through the leap, a line under it for the last dance
        if (L === 3) S.tune("flute", sec.under ? sec.under[b] : sec.lead[b], sec.under ? 0.5 : 0.42);
        // the lute: bass string then the chord, twice a bar; busier as the dance warms up
        S.put(0, { v: "bass", m: ch.bass, d: 3, g: 0.72 }); S.put(3, { v: "bass", m: ch.bass + 7, d: 2, g: 0.56 });
        if (L === 1) { S.put(0, { v: "pluck", m: t[0], d: 2, g: 0.46 }); S.put(2, { v: "pluck", m: t[1], d: 1, g: 0.3 }); S.put(3, { v: "pluck", m: t[2], d: 2, g: 0.4 }); S.put(5, { v: "pluck", m: t[1], d: 1, g: 0.3 }); }
        else [0, 1, 2, 3, 2, 1].forEach((k, s) => S.put(s, { v: "pluck", m: t[k], d: 1, g: s % 3 === 0 ? 0.46 : 0.3 }));
        if (L >= 2) S.hold("pad", ch, 6, 0.5);
        // the frame drum: DUM . tak DUM . tak, then DUM tak tak
        S.hits("bodh", [0, 3], (s) => (s === 0 ? 0.7 : 0.55));
        S.hits("rim", L >= 2 ? [1, 2, 4, 5] : [2, 5], (s) => (s === 2 || s === 5 ? 0.4 : 0.24));
        if (L >= 2) S.hits("shaker", range(0, 6), (s) => (s % 3 === 0 ? 0.3 : 0.18));
        if (last) S.hits("bodh", [4, 5], 0.5);
        if (b === 0 && L >= 2) S.put(0, { v: "cym", d: 6, g: 0.3 });
        S.hits("taiko", [0], 0.5, { hi: true }); S.hits("bodh", [1, 2, 4, 5], 0.28, { hi: true });
      }
      S.next(ch);
    });
  }
  return S.done({ bpm: 132, stepsPerBeat: 3, scale: [9, 11, 0, 2, 4, 6, 7], sections: FORM.map((s) => s.name) });
}

// ------------------------------------------------------------------ 4. Court of the Demon King
function courtOfTheDemonKing() {
  const S = new Sheet(12);
  const P = ["C5:6 Eb5:3 G5:3", "Ab5:6 G5:3 F5:3", "F5:3 Db5:3 Ab4:3 Db5:3", "D5:6 B4:3 G4:3"];
  const W = ["G5:3 C6:3 Eb6:4 D6:2", "C6:6 Ab5:2 Bb5:2 C6:2", "Ab5:3 F5:3 C6:4 Ab5:2", "G5:3 B5:3 D6:6"];
  const X = ["F6:6 Db6:3 Ab5:3", "Ab5:3 Bb5:3 Ab5:3 F5:3", "G5:6 Eb5:3 C5:3", "D5:3 C5:3 B4:6"];
  const Z = ["C5:3 Eb5:3 G5:3 C6:3", "Eb6:6 C6:3 Ab5:3", "Db6:4 C6:2 Bb5:3 Ab5:3", "G5:6 B5:3 D6:3"];
  const SHUFFLE = [0, 2, 3, 5, 6, 8, 9, 11];
  const FORM = [
    { name: "the bell", chords: "Cm Cm Ab G", L: 0, toll: ["C4", "C4", "C4", "G3"] },
    { name: "procession", chords: "Cm Fm Db G", lead: P, L: 1 },
    { name: "wrath", chords: "Cm Ab Fm G", lead: W, L: 2 },
    { name: "the abyss", chords: "Db Db Cm G", lead: X, L: 1, gong: true },
    { name: "the throne", chords: "Cm Ab Db G", lead: Z, L: 2 },
  ];
  for (const sec of FORM) {
    sec.chords.split(" ").forEach((sym, b) => {
      const ch = chord(sym), L = sec.L, last = b === 3;
      if (L === 0) {
        // a bell over a held breath; the choir comes in for the last two bars
        S.put(0, { v: "bell", m: midi(sec.toll[b]), d: 12, g: 0.8 });
        S.put(0, { v: "bass", m: ch.bass, d: 12, g: 0.55 });
        if (b >= 2) S.hold("choir", ch, 12, 0.6, { thin: false });
        S.hits("taiko", [0, 1], (s) => (s ? 0.3 : 0.5)); S.hits("taiko", [6, 7], (s) => (s === 7 ? 0.22 : 0.36));
        if (last) S.hits("taiko", [9, 10, 11], (s) => 0.36 + (s - 9) * 0.12);
      } else {
        // the march of the damned: a limping bass ostinato, the organ's tune, the choir and the great drums
        for (const s of SHUFFLE) S.put(s, { v: "bass", m: ch.bass + (L === 2 && s % 6 === 5 ? 12 : 0), d: s % 3 === 0 ? 2 : 1, g: s % 6 === 0 ? 0.8 : 0.58 });
        S.tune("organ", sec.lead[b], L === 2 ? 0.8 : 0.7);
        S.hold("choir", ch, 12, L === 2 ? 0.7 : 0.55, { thin: false });
        if (L === 2) S.hold("pad", ch, 12, 0.5, { up: -12, n: 2 });
        S.hits("taiko", [0, 6], 0.8);
        S.hits("taiko", L === 2 ? [3, 9, 10, 11] : [9], (s) => (s >= 9 ? 0.36 + (s - 9) * 0.1 : 0.45));
        if (L === 2) S.hits("anvil", [6], 0.5);
        if (b === 0) S.put(0, { v: "cym", d: 12, g: L === 2 ? 0.5 : 0.3 });
        if (b === 0 && sec.gong) S.put(0, { v: "bell", m: midi("Db3"), d: 12, g: 0.7 });
        if (b % 2 === 0 && !sec.gong) S.put(0, { v: "bell", m: midi("C4"), d: 12, g: 0.4 });
        S.hits("taiko", [1, 2, 4, 5, 7, 8], 0.26, { hi: true }); S.hits("anvil", [3, 9], 0.3, { hi: true });
      }
      S.next(ch);
    });
  }
  return S.done({ bpm: 76, stepsPerBeat: 3, scale: [0, 2, 3, 5, 7, 8, 10, 11, 1], sections: FORM.map((s) => s.name) });
}

// ------------------------------------------------------------------ 5. Banners at Dawn
function bannersAtDawn() {
  const S = new Sheet(16);
  const CALL = ["D5:3 D5:1 D5:2 F#5:2 A5:8", "A5:3 A5:1 A5:2 F#5:2 D5:8", "G5:3 G5:1 B5:2 D6:2 B5:4 G5:4", "A5:4 C#6:4 E6:6 -:2"];
  const A = ["F#5:4 A5:4 D6:6 C#6:2", "B5:6 A5:2 G5:4 B5:4", "A5:4 C#6:2 B5:2 A5:4 E5:4", "F#5:6 E5:2 D5:8"];
  const A2 = ["F#5:4 A5:4 D6:6 E6:2", "D6:6 B5:2 G5:4 B5:4", "E5:4 G5:4 B5:4 E6:4", "C#6:6 B5:2 A5:8"];
  const B = ["B5:3 B5:1 D6:2 F#6:2 E6:4 D6:4", "D6:3 D6:1 B5:2 G5:2 B5:8", "A5:3 A5:1 D6:2 F#6:2 E6:4 D6:4", "C#6:4 E6:4 A5:8"];
  const LIFT = ["E5:4 G5:4 C6:8", "D6:4 B5:4 G5:8", "F#5:4 A5:4 D6:4 F#6:4", "A5:2 B5:2 C#6:2 D6:2 E6:8"];
  const A3 = [A[0], A[1], "A5:4 C#6:4 E6:4 C#6:4", "D6:8 B5:4 F#5:4"];
  const END = ["G5:4 B5:4 D6:6 B5:2", "A5:4 C#6:4 E6:6 C#6:2", "D6:3 D6:1 D6:2 A5:2 F#5:4 A5:4", "D6:3 D6:1 D6:2 D6:2 D6:8"];
  const PARADE = [0, 3, 4, 6, 7, 8, 11, 12, 14, 15], UP = [0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 2, 1, 2, 3];
  const FORM = [
    { name: "reveille", chords: "D D G A", lead: CALL, L: 0 },
    { name: "the colours", chords: "D G A D", lead: A, L: 1 },
    { name: "the column", chords: "D G Em A", lead: A2, L: 1 },
    { name: "the oath", chords: "Bm G D A", lead: B, L: 2 },
    { name: "the far hills", chords: "C G D D", lead: LIFT, L: -1 },
    { name: "the colours again", chords: "D G A Bm", lead: A3, L: 2 },
    { name: "the gate", chords: "G A D D", lead: END, L: 2 },
  ];
  for (const sec of FORM) {
    sec.chords.split(" ").forEach((sym, b) => {
      const ch = chord(sym), L = sec.L, last = b === 3;
      if (L === -1) {
        // the column crests a hill: flute and bells over held strings, the snare only a murmur
        S.tune("flute", sec.lead[b], 0.75);
        S.hold("pad", ch, 16, 0.62);
        S.put(0, { v: "bass", m: ch.bass, d: 14, g: 0.55 });
        for (const s of EVERY[2]) S.put(s, { v: "glock", m: ch.tones[UP[s] % 3] + 24, d: 2, g: s % 4 === 0 ? 0.4 : 0.26 });
        S.hits("snare", [0, 8], 0.16); S.put(0, { v: "timp", m: ch.bass + 12, d: 8, g: 0.36 });
        if (last) for (const s of range(8, 16)) S.put(s, { v: "snare", d: 1, g: 0.14 + (s - 8) * 0.05 });
      } else {
        S.tune("brass", sec.lead[b], L === 2 ? 0.8 : 0.74);
        // the bass walks: root, root, fifth, root
        if (L > 0 || b >= 2) [[0, 0], [4, 0], [8, 7], [12, 0]].forEach(([s, up]) => S.put(s, { v: "bass", m: ch.bass + up, d: 3, g: s === 0 ? 0.78 : 0.6 }));
        if (L > 0) S.hold("pad", ch, 16, 0.6);
        if (L === 2) { S.put(0, { v: "horn", m: ch.tones[1], d: 14, g: 0.5 }); S.put(0, { v: "horn", m: ch.tones[2], d: 14, g: 0.44 }); for (const s of EVERY[2]) S.put(s, { v: "glock", m: ch.tones[UP[s]] + 24, d: 2, g: 0.22 }); }
        S.put(0, { v: "timp", m: ch.bass + 12, d: 6, g: 0.6 }); S.put(8, { v: "timp", m: ch.bass + (L === 0 ? 12 : 19), d: 4, g: 0.42 });
        if (last) for (const s of [12, 13, 14, 15]) S.put(s, { v: "timp", m: ch.bass + 12, d: 1, g: 0.3 + (s - 12) * 0.08 });
        S.hits("snare", PARADE, (s) => (s % 8 === 4 ? 0.5 : s % 4 === 0 ? 0.34 : 0.2));
        if (L > 0) S.hits("kick", [0, 8], 0.75);
        if (L === 2) S.hits("hat", EVERY[2], 0.18);
        if (b === 0) S.put(0, { v: "cym", d: 8, g: L === 2 ? 0.5 : 0.4 });
        S.hits("taiko", [0, 8], 0.5, { hi: true }); S.hits("snare", [1, 2, 5, 9, 10, 13], 0.16, { hi: true });
      }
      S.next(ch);
    });
  }
  return S.done({ bpm: 132, stepsPerBeat: 4, scale: [2, 4, 6, 7, 9, 11, 1, 0], sections: FORM.map((s) => s.name) });
}

// ------------------------------------------------------------------ the sovereigns' themes
// Dance music is built in sections that a listener can hear coming: an intro, a groove, a build (a snare roll that
// quickens under a rising hiss while the kick falls away), a drop (everything at once, landing on an impact), a
// breakdown. Each piece records its form as [{ name, kind, bar, bars }] so that it can be shown, and tested.
const BEATS = [0, 4, 8, 12], OFFS = [2, 6, 10, 14];
/** The roll that carries a build: quarters, then eighths, then sixteenths that swell into the drop. */
function roll(S, b, bars) {
  const left = bars - 1 - b; // bars still to come after this one
  if (left === 0) { for (const s of range(0, 14)) S.put(s, { v: "snare", d: 1, g: 0.3 + s * 0.04 }); return; }
  S.hits("snare", left >= 3 ? BEATS : left === 2 ? EVERY[2] : EVERY[16].filter((s) => s % 2 === 0 || s >= 8), (s) => 0.26 + (s % 4 === 0 ? 0.1 : 0));
}
const formOf = (sections) => { let bar = 0; return sections.map((s) => { const f = { name: s.name, kind: s.kind, bar, bars: s.bars }; bar += s.bars; return f; }); };

// Crown Circuit: the Regent's hall is a machine, and so is its music. House at 128.
function crownCircuit() {
  const S = new Sheet(16);
  const PROG = ["Fm", "Db", "Ab", "Eb"];
  const CROWN = ["C5:3 C5:1 Ab4:2 C5:2 F5:4 Eb5:2 C5:2", "Db5:3 Db5:1 Ab4:2 Db5:2 F5:4 Eb5:2 Db5:2", "Eb5:3 Eb5:1 C5:2 Eb5:2 Ab5:4 G5:2 Eb5:2", "G5:6 F5:2 Eb5:4 Bb4:4",
    "C5:3 C5:1 Ab4:2 C5:2 F5:4 G5:2 Ab5:2", "Ab5:3 Ab5:1 F5:2 Db5:2 F5:4 Ab5:4", "C6:3 C6:1 Ab5:2 Eb5:2 Ab5:4 Bb5:2 C6:2", "Bb5:6 G5:2 Eb5:4 G5:2 Bb5:2"];
  const CORONATION = ["F5:2 Ab5:2 C6:4 Bb5:2 Ab5:2 G5:2 F5:2", "F5:2 Ab5:2 Db6:4 C6:2 Ab5:2 F5:4", "Eb5:2 Ab5:2 C6:4 Eb6:4 C6:2 Ab5:2", "Bb5:4 G5:2 Bb5:2 Eb6:6 Bb5:2", "Db6:3 Db6:1 C6:2 Ab5:2 F5:4 Ab5:4", "G5:4 Bb5:4 Eb6:4 G5:2 Bb5:2"];
  const ECLIPSE = ["C5:8 Ab4:8", "Db5:8 F5:8", "Eb5:8 C5:8", "Bb4:8 G4:4 Bb4:4"], ASCENT = ["C5:16", "Eb5:16", "F5:8 Ab5:8", "C6:8 Eb6:6 -:2"];
  const SECTIONS = [
    { name: "the gate", kind: "intro", bars: 4 },
    { name: "ignition", kind: "groove", bars: 4 },
    { name: "ascent", kind: "build", bars: 4, lead: ASCENT },
    { name: "the crown", kind: "drop", bars: 8, lead: CROWN },
    { name: "eclipse", kind: "break", bars: 4, lead: ECLIPSE },
    { name: "second ascent", kind: "build", bars: 2, lead: ASCENT.slice(2) },
    { name: "coronation", kind: "drop", bars: 6, lead: CORONATION, chords: ["Fm", "Db", "Ab", "Eb", "Db", "Eb"] },
  ];
  for (const sec of SECTIONS) for (let b = 0; b < sec.bars; b++) {
    const prog = sec.chords ?? PROG, ch = chord(prog[b % prog.length]), t = ch.tones, last = b === sec.bars - 1;
    const kick = (steps, g = 0.9) => S.hits("kick", steps, g, { punch: true });
    // a plucked figure up and down the chord, and the chord itself swelling in after every beat
    const pluck = (g, steps, up = 12, extra = {}) => { for (const s of steps) S.put(s, { v: "blip", m: t[[0, 2, 3, 2, 1, 2, 3, 1][s % 8]] + up, d: 1, g: s % 4 === 0 ? g : g * 0.7, ...extra }); };
    const pump = (g) => { for (const s of BEATS) [t[1], t[2], t[3]].forEach((m, i) => S.put(s, { v: "pump", m, d: 4, g, cents: [-8, 0, 9][i] })); };
    switch (sec.kind) {
      case "intro":
        kick(BEATS, 0.78);
        pluck(0.5, b < 2 ? EVERY[2] : EVERY[16]);
        S.put(0, { v: "sub", m: ch.bass, d: 14, g: 0.55 });
        if (b >= 2) S.hits("hat", OFFS, 0.2);
        if (last) S.hits("ohat", [14], 0.4);
        break;
      case "groove":
        kick(BEATS); S.hits("clap", [4, 12], 0.55); S.hits("ohat", OFFS, 0.34);
        S.hits("hat", [0, 3, 4, 7, 8, 11, 12, 15], (s) => (s % 4 === 0 ? 0.12 : 0.18));
        for (const s of OFFS) { S.put(s, { v: "acid", m: ch.bass + 12, d: 2, g: 0.62, cut: 0.25 + s * 0.02 }); S.put(s, { v: "sub", m: ch.bass, d: 2, g: 0.6 }); }
        pump(0.5); pluck(0.36, EVERY[2]);
        if (last) S.hits("snare", [13, 14, 15], (s) => 0.3 + (s - 13) * 0.1);
        break;
      case "build":
        if (!last) kick(BEATS, 0.8); else kick([0], 0.8);
        roll(S, b, sec.bars);
        if (sec.bars - b === 2 || (sec.bars === 1 && b === 0)) S.put(0, { v: "riser", d: 32, g: 0.8 });
        pump(0.42 + 0.06 * b);
        if (!last) S.put(0, { v: "sub", m: ch.bass, d: 14, g: 0.5 });
        S.tune("saw", sec.lead[b], 0.5);
        break;
      case "drop": {
        if (b === 0) { S.put(0, { v: "boom", d: 8, g: 0.9 }); S.put(0, { v: "cym", d: 8, g: 0.5 }); }
        kick(BEATS, 0.95); S.hits("clap", [4, 12], 0.7); S.hits("ohat", OFFS, 0.4);
        S.hits("hat", [1, 3, 5, 7, 9, 11, 13, 15], (s) => (s % 4 === 3 ? 0.2 : 0.13));
        // the bass answers every kick on the off-beat, opening its filter through the bar; the sub walks under it
        OFFS.forEach((s, i) => { S.put(s, { v: "acid", m: ch.bass + (i === 3 ? 19 : 12), d: 2, g: 0.7, cut: 0.35 + i * 0.15 }); S.put(s, { v: "sub", m: ch.bass, d: 2, g: 0.7 }); });
        for (const s of [0, 3, 6, 10, 13]) [t[1] + 12, t[2] + 12, t[3] + 12].forEach((m, i) => S.put(s, { v: "stab", m, d: 2, g: s === 0 ? 0.66 : 0.52, cents: [-9, 0, 8][i] }));
        S.tune("saw", sec.lead[b], 0.8);
        if (last) S.hits("snare", [12, 13, 14, 15], (s) => 0.34 + (s - 12) * 0.1);
        // the sovereign below half strength: the machine runs hotter
        pluck(0.3, EVERY[2], 24, { hi: true }); S.hits("clap", [15], 0.3, { hi: true }); S.hits("tom", [7, 14], 0.3, { hi: true });
        break;
      }
      case "break":
        pump(0.56); pluck(0.4, EVERY[2]);
        S.put(0, { v: "sub", m: ch.bass, d: 14, g: 0.5 });
        S.tune("saw", sec.lead[b], 0.46);
        S.hits("hat", OFFS, 0.14);
        if (b === 0) S.put(0, { v: "cym", d: 8, g: 0.3 });
        break;
    }
    S.next(ch);
  }
  return { ...S.done({ bpm: 128, stepsPerBeat: 4, scale: [5, 7, 8, 10, 0, 1, 3], sections: SECTIONS.map((s) => s.name) }), form: formOf(SECTIONS) };
}

// Nightwing Velocity: Vesper is all wings and night air. Drum and bass at 174: half-time under bells, then the break.
function nightwingVelocity() {
  const S = new Sheet(16);
  const PROG = ["C#m", "C#m", "B", "B", "A", "A", "G#m", "G#m"];
  const VELOCITY = ["G#5:6 E5:2 G#5:4 B5:4", "C#6:8 B5:4 G#5:4", "F#5:6 D#5:2 F#5:4 B5:4", "D#6:8 B5:4 F#5:4", "E5:6 C#5:2 E5:4 A5:4", "C#6:6 B5:2 A5:4 E5:4", "D#5:6 B4:2 D#5:4 G#5:4", "B5:4 G#5:4 D#5:4 F#5:2 G#5:2",
    "G#5:4 B5:2 C#6:2 E6:4 C#6:4", "G#5:8 E5:4 G#5:4", "F#5:4 B5:2 D#6:2 F#6:4 D#6:4", "B5:8 F#5:4 B5:4", "A5:4 C#6:2 E6:2 A5:4 E5:4", "C#6:6 E6:2 C#6:4 A5:4", "G#5:4 B5:2 D#6:2 G#6:4 D#6:4", "B5:6 G#5:2 D#5:4 G#5:4"];
  const STARFALL = ["C#6:4 B5:2 G#5:2 E5:4 G#5:4", "C#6:6 E6:2 D#6:4 B5:4", "B5:4 A5:2 F#5:2 D#5:4 F#5:4", "B5:6 D#6:2 C#6:4 A5:4", "A5:4 G#5:2 E5:2 C#5:4 E5:4", "A5:6 C#6:2 B5:4 G#5:4",
    "G#5:4 F#5:2 D#5:2 B4:4 D#5:4", "G#5:6 B5:2 A5:4 F#5:4", "E5:4 A5:4 C#6:4 E6:4", "E6:6 C#6:2 A5:4 C#6:4", "D#6:4 B5:4 F#5:4 B5:4", "D#6:6 B5:2 G#5:8"];
  const COCOON = ["G#4:8 C#5:8", "E5:12 -:4", "F#4:8 B4:8", "D#5:12 -:4", "E4:8 A4:8", "C#5:8 E5:8"], UPDRAFT = ["G#5:16", "B5:8 D#6:6 -:2"];
  const SECTIONS = [
    { name: "moonrise", kind: "intro", bars: 8 },
    { name: "wings", kind: "build", bars: 4, lead: ["G#4:16", "B4:16", ...UPDRAFT] },
    { name: "velocity", kind: "drop", bars: 16, lead: VELOCITY },
    { name: "cocoon", kind: "break", bars: 6, lead: COCOON },
    { name: "updraft", kind: "build", bars: 2, lead: UPDRAFT, chords: ["G#m", "G#m"] },
    { name: "starfall", kind: "drop", bars: 12, lead: STARFALL, chords: ["C#m", "C#m", "B", "B", "A", "A", "G#m", "G#m", "A", "A", "B", "G#m"] },
  ];
  const RIFF = [[0, 3, 0], [3, 2, 0], [6, 3, 12], [10, 2, 7], [13, 3, 0]], RIFF2 = [[0, 3, 0], [3, 2, 12], [6, 3, 7], [10, 2, 0], [13, 3, 7]];
  for (const sec of SECTIONS) for (let b = 0; b < sec.bars; b++) {
    const prog = sec.chords ?? PROG, ch = chord(prog[b % prog.length]), t = ch.tones, last = b === sec.bars - 1;
    const kick = (steps, g = 0.92) => S.hits("kick", steps, g, { punch: true });
    const bells = (g, steps) => { for (const s of steps) S.put(s, { v: "glock", m: t[[0, 1, 2, 3, 2, 1, 3, 2][(s >> 1) % 8]] + 24, d: 2, g: s % 4 === 0 ? g : g * 0.75 }); };
    const pad = (g, n = 3) => [t[0] + 12, t[2] + 12, t[1] + 24].slice(0, n).forEach((m, i) => S.put(0, { v: "pump", m, d: 16, g, cents: [-7, 6, 0][i] }));
    switch (sec.kind) {
      case "intro":
        // half-time: one kick and one distant snare a bar, under bells
        kick([0], 0.7); S.hits("snare", [8], 0.42);
        pad(0.55); bells(0.42, b < 2 ? BEATS : EVERY[2]);
        S.put(0, { v: "sub", m: ch.bass, d: 12, g: 0.5 });
        if (b >= 4) S.hits("hat", EVERY[2], (s) => (s % 4 === 2 ? 0.17 : 0.1));
        if (last) S.hits("ohat", [14], 0.36);
        break;
      case "build":
        if (!last) kick([0, 10], 0.8);
        roll(S, b, sec.bars);
        if (sec.bars - b === 2) S.put(0, { v: "riser", d: 32, g: 0.8 });
        S.put(0, { v: "reese", m: ch.bass + 12, d: 14, g: 0.4 + 0.08 * b });
        pad(0.45, 2); S.tune("saw", sec.lead[b], 0.5);
        break;
      case "drop": {
        if (b === 0) { S.put(0, { v: "boom", d: 8, g: 0.9 }); S.put(0, { v: "cym", d: 8, g: 0.5 }); }
        // the two-step: kick, snare, (kick), snare, with the second kick pushed late
        kick([0, 10]); S.hits("snare", [4, 12], 0.72);
        S.hits("snare", b % 2 ? [7, 15] : [9], 0.2);
        S.hits("hat", EVERY[2], (s) => (s % 4 === 2 ? 0.2 : 0.13)); S.hits("hat", [3, 11], 0.09);
        if (b % 4 === 3) S.hits("ohat", [14], 0.36);
        for (const [s, d, up] of b % 2 ? RIFF2 : RIFF) S.put(s, { v: "reese", m: ch.bass + 12 + up, d, g: s === 0 ? 0.74 : 0.6 });
        S.put(0, { v: "sub", m: ch.bass, d: 6, g: 0.74 }); S.put(10, { v: "sub", m: ch.bass, d: 4, g: 0.66 });
        S.tune("saw", sec.lead[b], 0.78);
        pad(0.4, 2); bells(0.3, [6, 14]);
        if (last) S.hits("tom", [13, 14, 15], (s) => 0.36 + (s - 13) * 0.1);
        // Vesper below half strength: the break doubles up
        S.hits("kick", [7], 0.5, { punch: true, hi: true }); S.hits("rim", [2, 14], 0.3, { hi: true }); S.hits("hat", [1, 5, 13], 0.1, { hi: true });
        break;
      }
      case "break":
        pad(0.6); bells(0.4, EVERY[2]);
        S.put(0, { v: "sub", m: ch.bass, d: 12, g: 0.46 });
        S.tune("saw", sec.lead[b], 0.44);
        S.hits("hat", OFFS, 0.12);
        if (b === 0) S.put(0, { v: "cym", d: 8, g: 0.3 });
        break;
    }
    S.next(ch);
  }
  return { ...S.done({ bpm: 174, stepsPerBeat: 4, scale: [1, 3, 4, 6, 8, 9, 11], sections: SECTIONS.map((s) => s.name) }), form: formOf(SECTIONS) };
}

// Glacier Ascendant: the Frost Titan is slow and vast, so its music climbs. Trance at 138: a bass that gallops in the gap
// the kick leaves, an arpeggio that never stops, chords chopped by a gate, and a long still breakdown before the summit.
function glacierAscendant() {
  const S = new Sheet(16);
  const PROG = ["Am", "F", "C", "G"], CLIMB = ["F", "G", "Am", "Em", "F", "G", "Am", "Am"];
  const ASCENDANT = ["A5:3 E5:3 A5:2 B5:3 C6:3 B5:2", "A5:3 F5:3 A5:2 C6:3 A5:3 G5:2", "G5:3 E5:3 G5:2 C6:3 D6:3 E6:2", "D6:6 B5:2 G5:4 B5:2 D6:2",
    "E6:3 C6:3 A5:2 E6:3 D6:3 C6:2", "C6:3 A5:3 F5:2 A5:3 C6:3 F6:2", "E6:3 C6:3 G5:2 E6:3 D6:3 C6:2", "D6:8 B5:4 G5:2 B5:2"];
  const SUMMIT = ["A5:3 C6:3 F6:2 E6:3 C6:3 A5:2", "D6:3 B5:3 G5:2 B5:3 D6:3 G6:2", "E6:6 C6:2 A5:4 C6:2 E6:2", "B5:3 G5:3 E5:2 G5:3 B5:3 E6:2",
    "F6:3 E6:3 C6:2 A5:3 C6:3 F6:2", "G6:3 F6:3 D6:2 B5:3 D6:3 G6:2", "A6:6 G6:2 E6:4 C6:4", "A5:3 A5:1 C6:2 E6:2 A6:8"];
  const LAKE = ["A4:8 C5:8", "B4:8 D5:8", "E5:12 C5:4", "B4:8 G4:4 B4:4", "C5:8 F5:8", "D5:8 G5:8", "A5:12 E5:4", "A5:8 C6:6 -:2"];
  const WHITEOUT = ["A4:12 C5:4", "F5:12 A5:4", "G5:8 C6:8", "D6:4 G6:10 -:2"], THAW = ["C5:12 F5:4", "D5:12 G5:4", "E5:8 A5:8", "B5:4 E6:10 -:2"];
  const SECTIONS = [
    { name: "first frost", kind: "intro", bars: 4 },
    { name: "ice floe", kind: "groove", bars: 4 },
    { name: "whiteout", kind: "build", bars: 4, lead: WHITEOUT },
    { name: "ascendant", kind: "drop", bars: 8, lead: ASCENDANT },
    { name: "the still lake", kind: "break", bars: 8, lead: LAKE, chords: CLIMB },
    { name: "thaw", kind: "build", bars: 4, lead: THAW, chords: CLIMB },
    { name: "summit", kind: "drop", bars: 8, lead: SUMMIT, chords: CLIMB },
  ];
  // the arpeggio turns three notes over four beats, so it never lands the same way twice in a bar
  const ARP = [0, 2, 3, 0, 2, 3, 0, 2, 3, 0, 2, 3, 0, 2, 3, 1], ODD = [1, 3, 5, 7, 9, 11, 13, 15];
  for (const sec of SECTIONS) for (let b = 0; b < sec.bars; b++) {
    const prog = sec.chords ?? PROG, ch = chord(prog[b % prog.length]), t = ch.tones, last = b === sec.bars - 1;
    const kick = (steps, g = 0.9) => S.hits("kick", steps, g, { punch: true });
    const arp = (g, steps) => { for (const s of steps) S.put(s, { v: "blip", m: t[ARP[s]] + 12, d: 1, g: s % 4 === 0 ? g : g * 0.72 }); };
    // the bass gallops: the off-beat and the sixteenth after it, the sub holding the off-beat under both
    const gallop = (g) => { for (const s of OFFS) { S.put(s, { v: "bass", m: ch.bass + 12, d: 1, g }); S.put(s + 1, { v: "bass", m: ch.bass + (s === 14 ? 24 : 12), d: 1, g: g * 0.78 }); S.put(s, { v: "sub", m: ch.bass, d: 2, g: g * 0.85 }); } };
    // the gate: the whole chord let through on every off-beat and shut again
    const gate = (g) => { for (const s of OFFS) [t[1], t[2], t[3]].forEach((m, i) => S.put(s, { v: "pump", m, d: 2, g, cents: [-9, 0, 8][i] })); };
    const bells = (g, steps) => { for (const s of steps) S.put(s, { v: "glock", m: t[[3, 2, 1, 2, 3, 1, 2, 0][(s >> 1) % 8]] + 24, d: 2, g: s % 4 === 0 ? g : g * 0.7 }); };
    switch (sec.kind) {
      case "intro":
        // ice first: strings and bells over a held sub; then the kick and the arpeggio find it
        S.hold("pad", ch, 16, 0.6); bells(0.4, b < 2 ? EVERY[2] : BEATS);
        S.put(0, { v: "sub", m: ch.bass, d: 14, g: 0.5 });
        if (b >= 2) { kick(BEATS, 0.76); arp(0.42, EVERY[16]); S.hits("hat", OFFS, 0.18); }
        if (last) S.hits("ohat", [14], 0.4);
        break;
      case "groove":
        kick(BEATS); S.hits("clap", [4, 12], 0.5); S.hits("ohat", OFFS, 0.3);
        S.hits("hat", ODD, (s) => (s % 4 === 3 ? 0.17 : 0.11));
        gallop(0.62); arp(0.4, EVERY[16]); gate(0.42);
        if (last) S.hits("snare", [13, 14, 15], (s) => 0.3 + (s - 13) * 0.1);
        break;
      case "build":
        if (!last) { kick(BEATS, 0.8); gallop(0.5 + 0.04 * b); } else kick([0], 0.8);
        roll(S, b, sec.bars);
        if (sec.bars - b === 2) S.put(0, { v: "riser", d: 32, g: 0.8 });
        gate(0.4 + 0.05 * b); arp(0.3 + 0.04 * b, last ? EVERY[2] : EVERY[16]);
        S.tune("saw", sec.lead[b], 0.5);
        break;
      case "drop": {
        if (b === 0) { S.put(0, { v: "boom", d: 8, g: 0.9 }); S.put(0, { v: "cym", d: 8, g: 0.5 }); }
        kick(BEATS, 0.95); S.hits("clap", [4, 12], 0.66); S.hits("ohat", OFFS, 0.36);
        S.hits("hat", ODD, (s) => (s % 4 === 3 ? 0.18 : 0.12));
        gallop(0.7); arp(0.42, EVERY[16]); gate(0.5);
        S.tune("saw", sec.lead[b], 0.8);
        if (last) S.hits("snare", [14, 15], (s) => 0.4 + (s - 14) * 0.14);
        // the Titan below half strength: hail on the ice
        S.hits("shaker", EVERY[2], (s) => (s % 4 === 2 ? 0.2 : 0.13), { hi: true }); S.hits("rim", [3, 11], 0.28, { hi: true });
        break;
      }
      case "break":
        // the still lake: no drums, strings held under bells, the tune taken slowly; the arpeggio creeps back for the climb
        S.hold("pad", ch, 16, 0.66); bells(0.42, EVERY[2]);
        S.put(0, { v: "sub", m: ch.bass, d: 14, g: 0.46 });
        S.tune("saw", sec.lead[b], 0.46);
        if (b >= 4) { arp(0.24, EVERY[16]); S.hits("hat", OFFS, 0.12); }
        if (b === 0) S.put(0, { v: "cym", d: 8, g: 0.3 });
        break;
    }
    S.next(ch);
  }
  return { ...S.done({ bpm: 138, stepsPerBeat: 4, scale: [9, 11, 0, 2, 4, 5, 7], sections: SECTIONS.map((s) => s.name) }), form: formOf(SECTIONS) };
}

// Ouroboros Drive: the Void Serpent swallows its own tail, and so does its bass line. Psytrance at 145: a kick on every
// beat, the bass rolling through the three sixteenths between, and over it a snake-charmer's tune in the phrygian
// dominant on D (a flat second, a major third, and the long step between them).
function ouroborosDrive() {
  const S = new Sheet(16);
  const PROG = ["D", "D", "Eb", "D", "D", "D", "Cm", "Eb"];
  const OUROBOROS = ["D5:2 Eb5:2 F#5:2 Eb5:2 D5:4 A5:4", "A5:2 Bb5:2 A5:2 G5:2 F#5:4 Eb5:2 D5:2", "Eb5:2 G5:2 Bb5:2 G5:2 Eb5:4 Bb5:4", "A5:2 G5:2 F#5:2 Eb5:2 D5:8",
    "D6:2 C6:2 Bb5:2 A5:2 Bb5:4 F#5:4", "G5:2 A5:2 Bb5:2 C6:2 D6:4 Eb6:2 D6:2", "C6:2 Eb6:2 C6:2 G5:2 Eb5:4 G5:4", "Bb5:2 G5:2 Eb5:2 G5:2 Bb5:3 A5:3 F#5:2"];
  const SHED = ["G5:3 Bb5:3 D6:2 C6:3 Bb5:3 A5:2", "Bb5:3 G5:3 D5:2 G5:4 Bb5:4", "A5:3 F#5:3 D5:2 Eb5:3 F#5:3 A5:2", "F#5:4 Eb5:4 D5:8",
    "C6:3 G5:3 Eb5:2 G5:3 C6:3 Eb6:2", "Eb6:3 D6:3 Bb5:2 G5:4 Bb5:4", "A5:2 Bb5:2 A5:2 F#5:2 Eb5:2 F#5:2 A5:2 D6:2", "D6:8 -:2 Eb6:2 D6:4"];
  const HOLLOW = ["D5:8 Eb5:4 D5:4", "G5:12 -:4", "Bb5:8 A5:4 G5:4", "Eb5:12 -:4", "C5:4 Eb5:4 G5:8", "F#5:8 A5:6 -:2"];
  const TIGHTEN = ["D5:8 Eb5:8", "F#5:8 A5:8", "Bb5:16", "G5:4 Bb5:4 Eb6:6 -:2"], STRIKE = ["Bb5:8 G5:8", "A5:4 D6:10 -:2"];
  const SECTIONS = [
    { name: "the coil", kind: "intro", bars: 4 },
    { name: "scales", kind: "groove", bars: 4 },
    { name: "constriction", kind: "build", bars: 4, lead: TIGHTEN, chords: ["D", "D", "Eb", "Eb"] },
    { name: "ouroboros", kind: "drop", bars: 8, lead: OUROBOROS },
    { name: "the hollow", kind: "break", bars: 6, lead: HOLLOW, chords: ["Gm", "Gm", "Eb", "Eb", "Cm", "D"] },
    { name: "the strike", kind: "build", bars: 2, lead: STRIKE, chords: ["Eb", "D"] },
    { name: "shed skin", kind: "drop", bars: 12, lead: [...SHED, ...OUROBOROS.slice(0, 4)], chords: ["Gm", "Gm", "D", "D", "Cm", "Eb", "D", "D", "D", "D", "Eb", "D"] },
  ];
  const ROLL = [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15], ZAP = [0, 3, 6, 9, 12, 15], ODD = [1, 3, 5, 7, 9, 11, 13, 15];
  for (const sec of SECTIONS) for (let b = 0; b < sec.bars; b++) {
    const prog = sec.chords ?? PROG, ch = chord(prog[b % prog.length]), t = ch.tones, last = b === sec.bars - 1;
    const kick = (steps, g = 0.92) => S.hits("kick", steps, g, { punch: true });
    // the coil: three short notes after every kick (the last of the bar flicks up a fifth), the filter opening a little
    // through the bar, and a sine under each
    const coil = (g, cut = 0.16, open = 0.2) => { for (const s of ROLL) { S.put(s, { v: "acid", m: ch.bass + (s === 15 ? 19 : 12), d: 1, g: s % 4 === 1 ? g : g * 0.84, cut: cut + open * (s / 16) }); S.put(s, { v: "sub", m: ch.bass, d: 1, g: g * 0.8 }); } };
    // sparks every three sixteenths, turning against the four of the kick
    const zaps = (g, steps) => steps.forEach((s, i) => S.put(s, { v: "blip", m: t[[0, 3, 2, 1, 3, 2][(i + b) % 6]] + 24, d: 1, g }));
    const drone = (g) => [t[0], t[2]].forEach((m, i) => S.put(0, { v: "pump", m, d: 16, g, cents: [-6, 7][i] }));
    switch (sec.kind) {
      case "intro":
        // out of the dark: the kick and the coil with its filter nearly shut, opening bar by bar
        kick(BEATS, 0.74); coil(0.5, 0.02 + 0.04 * b, 0.1); drone(0.4);
        if (b >= 2) { S.hits("hat", OFFS, 0.18); zaps(0.3, ZAP); }
        if (last) S.hits("ohat", [14], 0.4);
        break;
      case "groove":
        kick(BEATS); coil(0.64); drone(0.44);
        S.hits("snare", [4, 12], 0.42); S.hits("ohat", OFFS, 0.3);
        S.hits("hat", ODD, (s) => (s % 4 === 3 ? 0.17 : 0.11));
        zaps(0.36, ZAP);
        if (last) S.hits("snare", [13, 14, 15], (s) => 0.26 + (s - 13) * 0.08);
        break;
      case "build":
        if (!last) { kick(BEATS, 0.8); coil(0.5 + 0.05 * b, 0.2 + 0.12 * b, 0.3); } else kick([0], 0.8);
        roll(S, b, sec.bars);
        if (sec.bars - b === 2) S.put(0, { v: "riser", d: 32, g: 0.8 });
        drone(0.4 + 0.05 * b);
        S.tune("saw", sec.lead[b], 0.5);
        break;
      case "drop": {
        if (b === 0) { S.put(0, { v: "boom", d: 8, g: 0.9 }); S.put(0, { v: "cym", d: 8, g: 0.5 }); }
        kick(BEATS, 0.95); coil(0.7, 0.22, 0.3);
        S.hits("snare", [4, 12], 0.5); S.hits("ohat", OFFS, 0.36);
        S.hits("hat", ODD, (s) => (s % 4 === 3 ? 0.18 : 0.12));
        S.tune("saw", sec.lead[b], 0.78);
        zaps(0.3, b % 2 ? [3, 9, 15] : ZAP);
        if (last) S.hits("snare", [13, 14, 15], (s) => 0.26 + (s - 13) * 0.08);
        // the Serpent below half strength: the rattle
        S.hits("rim", [3, 6, 11, 14], (s) => (s % 8 === 3 ? 0.3 : 0.22), { hi: true }); S.hits("shaker", OFFS, 0.2, { hi: true }); S.hits("tom", [7, 15], 0.3, { hi: true });
        break;
      }
      case "break":
        // the hollow: the coil stops, and a reed pipe takes the tune over a drone
        drone(0.56); S.put(0, { v: "sub", m: ch.bass, d: 12, g: 0.46 });
        S.tune("saw", sec.lead[b], 0.4);
        for (const [s, m, d] of line(sec.lead[b])) S.put(s, { v: "organ", m: m - 12, d, g: 0.5 });
        zaps(0.24, [0, 6, 12]); S.hits("hat", OFFS, 0.12);
        if (b === 0) S.put(0, { v: "cym", d: 8, g: 0.3 });
        break;
    }
    S.next(ch);
  }
  return { ...S.done({ bpm: 145, stepsPerBeat: 4, scale: [2, 3, 6, 7, 9, 10, 0], sections: SECTIONS.map((s) => s.name) }), form: formOf(SECTIONS) };
}

// Miasma Machine: the Plague Colossus lumbers, so its music is half-time. Dubstep at 140: one kick and one snare a bar,
// and between them a bass that wobbles, its filter thrown open and shut by every note. A bell tolls over it.
function miasmaMachine() {
  const S = new Sheet(16);
  const PROG = ["Gm", "Gm", "Eb", "Dm"];
  const DIRGE = ["D5:8 Bb4:8", "G4:12 -:4", "Eb5:8 D5:4 Bb4:4", "A4:12 -:4", "G5:6 F5:2 D5:8", "Bb5:8 A5:4 G5:4", "Eb5:4 G5:4 Bb5:8", "A5:8 F5:4 D5:4"];
  const FEVER = ["G4:16", "Bb4:8 Eb5:8", "D5:8 F5:8", "A5:4 D6:10 -:2"], RELAPSE = ["C5:16", "Eb5:8 G5:8", "F5:8 A5:8", "D6:4 F6:10 -:2"];
  // in the drops the tune only answers: it waits for the snare, then speaks into the second half of the bar
  const OUTBREAK = ["-:10 D5:2 F5:2 G5:2", "-:9 Bb5:3 A5:2 G5:2", "-:10 Eb5:2 G5:2 Bb5:2", "-:9 D6:3 Bb5:2 G5:2", "-:10 C5:2 Eb5:2 G5:2", "-:9 C6:3 Bb5:2 G5:2", "-:10 D5:2 F5:2 A5:2", "-:8 D6:2 C6:2 A5:2 F5:2"];
  const PANDEMIC = ["-:10 G5:2 Bb5:2 D6:2", "-:9 F6:3 D6:2 Bb5:2", "-:10 F5:2 Bb5:2 D6:2", "-:9 F6:3 D6:2 C6:2", "-:10 Eb5:2 G5:2 C6:2", "-:9 Eb6:3 C6:2 G5:2",
    "-:10 F5:2 A5:2 D6:2", "-:8 F6:2 D6:2 A5:2 F5:2", "-:10 Eb5:2 G5:2 Bb5:2", "-:9 Eb6:3 D6:2 Bb5:2", "-:10 D5:2 F5:2 A5:2", "G5:3 G5:1 Bb5:2 D6:2 G6:8"];
  const QUARANTINE = ["G5:8 Bb5:8", "A5:8 C6:8", "D6:12 Bb5:4", "A5:8 F5:6 -:2"];
  const SECTIONS = [
    { name: "the pit", kind: "intro", bars: 8, lead: DIRGE },
    { name: "contagion", kind: "build", bars: 4, lead: FEVER, chords: ["Eb", "Eb", "Dm", "Dm"] },
    { name: "outbreak", kind: "drop", bars: 8, lead: OUTBREAK, chords: ["Gm", "Gm", "Eb", "Eb", "Cm", "Cm", "Dm", "Dm"] },
    { name: "quarantine", kind: "break", bars: 4, lead: QUARANTINE, chords: ["Eb", "F", "Gm", "Dm"] },
    { name: "relapse", kind: "build", bars: 4, lead: RELAPSE, chords: ["Cm", "Cm", "Dm", "Dm"] },
    { name: "pandemic", kind: "drop", bars: 12, lead: PANDEMIC, chords: ["Gm", "Gm", "Bb", "Bb", "Cm", "Cm", "Dm", "Dm", "Eb", "Eb", "Dm", "Gm"], shift: 2 },
  ];
  // the wobble, a bar at a time: [step, length, how far the filter is thrown (0..1), which chord tone, true: it opens
  // instead of closing]. Lengths are the rate of the wobble; every bar leaves the third beat to the snare.
  const WUBS = [
    [[0, 4, 0.9, 0], [4, 2, 0.35, 0], [6, 2, 0.7, 0], [9, 3, 0.55, 2], [12, 2, 1, 0], [14, 2, 0.2, 0]],
    [[0, 3, 0.8, 0], [3, 3, 0.5, 0], [6, 2, 1, 0], [10, 1, 0.3, 0], [11, 1, 0.6, 0], [12, 1, 0.9, 0], [13, 3, 0.45, 2]],
    [[0, 6, 1, 0, true], [6, 2, 0.4, 0], [10, 2, 0.75, 3], [12, 4, 0.15, 0]],
    [[0, 2, 0.6, 0], [2, 2, 0.9, 0], [4, 2, 0.3, 0], [6, 2, 0.75, 0], [9, 1, 1, 3], [10, 2, 0.5, 2], [12, 4, 0.85, 0, true]],
  ];
  // the sub sits between E1 and Eb2 whatever the chord; the wobble an octave over it
  const subOf = (m) => 28 + ((((m - 28) % 12) + 12) % 12);
  for (const sec of SECTIONS) for (let b = 0; b < sec.bars; b++) {
    const prog = sec.chords ?? PROG, ch = chord(prog[b % prog.length]), t = ch.tones, last = b === sec.bars - 1, low = subOf(ch.bass);
    const kick = (steps, g = 0.92) => S.hits("kick", steps, g, { punch: true });
    const wub = (pattern, g) => { for (const [s, d, cut, k, rise] of pattern) S.put(s, { v: "wob", m: low + 12 + t[k] - t[0], d, g: s === 0 ? g : g * 0.86, cut, ...(rise ? { rise: true } : {}) }); };
    const pad = (g) => [t[1], t[2], t[3]].forEach((m, i) => S.put(0, { v: "pump", m, d: 16, g, cents: [-8, 6, 0][i] }));
    const stab = (s, g) => [t[0], t[1], t[2]].forEach((m, i) => S.put(s, { v: "stab", m, d: 2, g, cents: [-11, 0, 9][i] }));
    switch (sec.kind) {
      case "intro":
        // the pit: a bell, a dirge and held chords; then the half-time drums find their feet
        if (b % 2 === 0) S.put(0, { v: "bell", m: midi("G3"), d: 16, g: 0.6 });
        pad(0.5); S.put(0, { v: "sub", m: low, d: 12, g: 0.5 });
        S.tune("saw", sec.lead[b], 0.44);
        if (b >= 4) { kick([0], 0.72); S.hits("snare", [8], 0.45); S.hits("hat", EVERY[2], (s) => (s % 4 === 2 ? 0.16 : 0.1)); }
        if (last) S.hits("ohat", [14], 0.36);
        break;
      case "build": {
        if (!last) kick([0, 10], 0.8);
        roll(S, b, sec.bars);
        if (sec.bars - b === 2) S.put(0, { v: "riser", d: 32, g: 0.8 });
        // the wobble wakes: one long opening note a bar, then two, four, eight
        const n = [1, 2, 4, 8][Math.min(3, b + 4 - sec.bars)];
        for (let i = 0; i < n; i++) S.put((i * 16) / n, { v: "wob", m: low + 12, d: 16 / n, g: 0.4 + 0.05 * b, cut: 0.3 + 0.2 * b, rise: true });
        pad(0.42 + 0.05 * b); S.put(0, { v: "sub", m: low, d: 14, g: 0.5 });
        S.tune("saw", sec.lead[b], 0.5);
        break;
      }
      case "drop": {
        if (b === 0) { S.put(0, { v: "boom", d: 8, g: 0.9 }); S.put(0, { v: "cym", d: 8, g: 0.5 }); }
        // half-time: the kick on one and a stumble after it, the snare alone on three
        kick(b % 2 ? [0, 10, 11] : [0, 6], 0.95); S.hits("snare", [8], 0.8); S.hits("clap", [8], 0.6);
        if (b % 2) S.hits("snare", [15], 0.22);
        S.hits("hat", EVERY[2].filter((s) => s !== 8), (s) => (s % 4 === 2 ? 0.2 : 0.13));
        if (b % 4 === 3) S.hits("ohat", [14], 0.34);
        wub(WUBS[(b + (sec.shift ?? 0)) % WUBS.length], 0.74);
        S.put(0, { v: "sub", m: low, d: 6, g: 0.74 }); S.put(9, { v: "sub", m: low, d: 5, g: 0.64 });
        // grimy stabs in the holes the wobble leaves
        stab(13, 0.5); if (b % 2) stab(3, 0.42);
        S.tune("saw", sec.lead[b], 0.74);
        if (b && b % 4 === 0) S.put(0, { v: "bell", m: midi("G3"), d: 16, g: 0.5 });
        if (last) S.hits("tom", [12, 13, 14, 15], (s) => 0.34 + (s - 12) * 0.08);
        // the Colossus below half strength: the machine runs ragged
        S.hits("hat", [1, 3, 5, 7, 9, 11, 13, 15], 0.1, { hi: true }); S.hits("tom", [5, 14], 0.3, { hi: true }); S.hits("rim", [3, 12], 0.26, { hi: true });
        break;
      }
      case "break":
        // quarantine: the machine stops; the bell, the chords and the tune are left
        if (b % 2 === 0) S.put(0, { v: "bell", m: midi(b ? "D4" : "G3"), d: 16, g: 0.55 });
        pad(0.58); S.put(0, { v: "sub", m: low, d: 12, g: 0.46 });
        S.tune("saw", sec.lead[b], 0.46);
        S.hits("hat", OFFS, 0.12);
        if (b === 0) S.put(0, { v: "cym", d: 8, g: 0.3 });
        break;
    }
    S.next(ch);
  }
  return { ...S.done({ bpm: 140, stepsPerBeat: 4, scale: [7, 9, 10, 0, 2, 3, 5], sections: SECTIONS.map((s) => s.name) }), form: formOf(SECTIONS) };
}

/** The sovereigns' themes: what each is, and how to lay it out. `gain` is the piece's playback trim. */
export const BOSS_THEMES = {
  regent: { id: "rift-regent", title: "Crown Circuit", style: "house", key: "F minor", bpm: 128, gain: 0.9, build: crownCircuit },
  moth: { id: "rift-moth", title: "Nightwing Velocity", style: "drum and bass", key: "C# minor", bpm: 174, gain: 0.9, build: nightwingVelocity },
  frost: { id: "rift-frost", title: "Glacier Ascendant", style: "trance", key: "A minor", bpm: 138, gain: 0.9, build: glacierAscendant },
  serpent: { id: "rift-serpent", title: "Ouroboros Drive", style: "psytrance", key: "D phrygian dominant", bpm: 145, gain: 0.9, build: ouroborosDrive },
  plague: { id: "rift-plague", title: "Miasma Machine", style: "dubstep", key: "G minor", bpm: 140, gain: 0.9, build: miasmaMachine },
};
/** A sovereign's theme as a score the Sequencer can walk (null for a sovereign that has none). */
export function buildBossScore(kind) {
  const t = BOSS_THEMES[kind];
  return t ? { ...t.build(), id: t.id, title: t.title, style: t.style, key: t.key, gain: t.gain } : null;
}

// ------------------------------------------------------------------ the library
// The older general rift score (still what setRift(true) plays): an uneven seven-beat ostinato, answered by choir and bells.
export function buildRiftScore() {
  const s = new Sheet(14);
  for (const sym of ['Fm','Db','E','Csus','Fm','Ab','Bdim','C']) {
    const c = chord(sym);
    s.hold('choir', c, 13, .5); s.tune('horn', 'C4:4 -:2 Db4:2 F4:4 E4:2', .42);
    for (const [i,step] of [0,4,8,11].entries()) {
      s.put(step,{v:'bass',m:c.bass + (i === 2 ? 7 : 0),d:2,g:.62});
      s.put(step,{v:'taiko',d:1,g:i ? .42 : .65});
      s.put(step+1,{v:'glock',m:c.tones[i]+12,d:3,g:.32});
    }
    s.next(c);
  }
  return s.done({id:'rift',title:'The Seventh Gate',gain:.85,bpm:112,stepsPerBeat:2});
}
/**
 * Every track: id (what is saved in the settings), title, a line about it, its key and metre for the display, and
 * `gain`, a per-piece playback trim.
 */
export const TRACKS = [
  { id: "field", title: "The Field Never Empties", about: "A war march", key: "D minor", meter: "4/4", bpm: BPM, gain: 1, build: () => ({ ...buildScore(), stepsPerBar: STEPS_PER_BAR, scale: [2, 4, 5, 7, 9, 10, 0, 1] }) },
  { id: "steel", title: "Steel and Thunder", about: "A cavalry gallop", key: "E minor", meter: "4/4", bpm: 152, gain: 1, build: steelAndThunder },
  { id: "blades", title: "Dance of Blades", about: "A duelling jig", key: "A dorian", meter: "6/8", bpm: 132, gain: 1, build: danceOfBlades },
  { id: "court", title: "Court of the Demon King", about: "A dark procession", key: "C minor", meter: "12/8", bpm: 76, gain: 1, build: courtOfTheDemonKing },
  { id: "banners", title: "Banners at Dawn", about: "A victory fanfare", key: "D major", meter: "4/4", bpm: 132, gain: 1, build: bannersAtDawn },
];
export const TRACK_IDS = TRACKS.map((t) => t.id);

/** The index of a track given its id or a number (wrapped into range); -1 for anything else. */
export function trackIndex(which) {
  if (typeof which === "number" && Number.isFinite(which)) return ((Math.trunc(which) % TRACKS.length) + TRACKS.length) % TRACKS.length;
  return typeof which === "string" ? TRACK_IDS.indexOf(which) : -1;
}
/** Lay a track out: the score the Sequencer walks, carrying its own id, title and loudness trim. */
export function buildTrack(which) {
  const i = trackIndex(which), t = TRACKS[i < 0 ? 0 : i], sc = t.build();
  return { ...sc, id: t.id, title: t.title, gain: t.gain, index: i < 0 ? 0 : i };
}
