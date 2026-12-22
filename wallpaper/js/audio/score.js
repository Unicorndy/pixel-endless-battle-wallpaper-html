// The first of the wallpaper's battle pieces (the others are in tracks.js), and the Sequencer that plays any of them.
// As data: an original piece in D minor written for this wallpaper ("The Field Never Empties").
// Nine voices (bass, strings, lead, harp, horns and four drums) over six four-bar sections, about 55 seconds, made to
// loop. Nothing here touches Web Audio: buildScore() lays the notes out on a grid of sixteenths and Sequencer walks the
// grid against whatever clock it is given, so both can be tested headless. synth.js turns a note into sound.

export const BPM = 104;
export const STEPS_PER_BAR = 16;
export const STEP_SECONDS = 60 / BPM / 4;

// midi note numbers
const D2 = 38, F2 = 41, G2 = 43, A2 = 45, Bb1 = 34, C2 = 36, A1 = 33;
const A4 = 69, Bb4 = 70, C5 = 72, Cs5 = 73, D5 = 74, E5 = 76, F5 = 77, G5 = 79, A5 = 81, Bb5 = 82, C6 = 84;

// a chord: its bass note, and the tones the strings and harp take (close voicing around middle C)
const CHORDS = {
  Dm: { bass: D2, tones: [50, 57, 62, 65] }, // D3 A3 D4 F4
  Bb: { bass: Bb1, tones: [46, 53, 58, 62] }, // Bb2 F3 Bb3 D4
  C: { bass: C2, tones: [48, 55, 60, 64] }, // C3 G3 C4 E4
  F: { bass: F2, tones: [53, 57, 60, 65] }, // F3 A3 C4 F4
  Gm: { bass: G2, tones: [55, 58, 62, 67] }, // G3 Bb3 D4 G4
  A: { bass: A1, tones: [45, 52, 57, 61] }, // A2 E3 A3 C#4: the major dominant, for the pull home
  A2: { bass: A2, tones: [45, 52, 57, 61] },
};

// melodies: one array a bar, [step, midi, steps long]
const THEME_A = [
  [[0, D5, 6], [6, A4, 2], [8, D5, 4], [12, E5, 2], [14, F5, 2]],
  [[0, F5, 6], [6, E5, 2], [8, D5, 4], [12, Bb4, 4]],
  [[0, E5, 6], [6, C5, 2], [8, E5, 4], [12, G5, 4]],
  [[0, F5, 4], [4, E5, 4], [8, D5, 8]],
];
const THEME_A2 = [
  [[0, D5, 6], [6, A4, 2], [8, D5, 4], [12, F5, 2], [14, A5, 2]],
  [[0, Bb5, 6], [6, A5, 2], [8, F5, 4], [12, D5, 4]],
  [[0, G5, 6], [6, E5, 2], [8, C5, 4], [12, E5, 4]],
  [[0, D5, 12]],
];
const THEME_B = [
  [[0, A5, 4], [4, F5, 4], [8, C5, 4], [12, F5, 4]],
  [[0, G5, 4], [4, E5, 4], [8, C5, 4], [12, E5, 4]],
  [[0, Bb5, 6], [6, A5, 2], [8, G5, 4], [12, D5, 4]],
  [[0, E5, 8], [8, Cs5, 4], [12, E5, 2], [14, A5, 2]],
];
const THEME_C = [
  [[0, D5, 2], [2, F5, 2], [4, Bb5, 4], [8, A5, 4], [12, F5, 4]],
  [[0, E5, 2], [2, G5, 2], [4, C6, 4], [8, Bb5, 4], [12, G5, 4]],
  [[0, A5, 8], [8, F5, 4], [12, D5, 4]],
  [[0, D5, 8], [8, Cs5, 4], [12, E5, 4]],
];

// rhythms, as the steps of a bar a voice sounds on
const GALLOP = [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15];
const DRIVE = [0, 4, 6, 8, 12, 14];
const EIGHTHS = [0, 2, 4, 6, 8, 10, 12, 14];
const SIXTEENTHS = Array.from({ length: 16 }, (_, i) => i);

/**
 * The form. Each section is four bars: its chords, which melody (if any) the lead plays, and how hard the band works
 * (0 a held breath, 1 the march, 2 everything). The quiet opening doubles as the breather each time round.
 */
export const SECTIONS = [
  { name: "muster", chords: ["Dm", "Dm", "Bb", "C"], lead: null, level: 0 },
  { name: "march", chords: ["Dm", "Bb", "C", "Dm"], lead: THEME_A, level: 1 },
  { name: "advance", chords: ["Dm", "Bb", "C", "Dm"], lead: THEME_A2, level: 1, horns: true },
  { name: "rally", chords: ["F", "C", "Gm", "A"], lead: THEME_B, level: 1, horns: true },
  { name: "clash", chords: ["Bb", "C", "Dm", "Dm"], lead: THEME_C, level: 2, horns: true, turn: "A2" },
  { name: "resolve", chords: ["Dm", "Bb", "C", "Dm"], lead: THEME_A, level: 2, horns: true },
];

/**
 * Lay the piece out: { bpm, stepSeconds, steps: [[note, ...], ...], bars, voices }.
 * A note is { v (voice), m (midi; drums ignore it), d (length in steps), g (loudness 0..1), hi? (only played when the
 * fight is at its fiercest: see Sequencer.advance), thin? (strings: one player rather than a pair) }.
 */
export function buildScore() {
  const steps = [];
  const put = (bar, step, note) => {
    const i = bar * STEPS_PER_BAR + step;
    (steps[i] ??= []).push(note);
  };
  let bar = 0;
  for (const sec of SECTIONS) {
    sec.chords.forEach((name, b) => {
      const ch = CHORDS[name], last = b === sec.chords.length - 1, L = sec.level;
      // a section may turn to the dominant for the second half of its last bar
      const turn = last && sec.turn ? CHORDS[sec.turn] : null;
      const at = (s) => (turn && s >= 8 ? turn : ch);

      // strings: the chord, held (re-struck at the turn)
      const padLen = turn ? 8 : 16;
      ch.tones.slice(0, 3).forEach((m, i) => put(bar, 0, { v: "pad", m, d: padLen, g: L === 0 ? 0.55 : 0.7, ...(i ? {} : { thin: true }) }));
      if (turn) turn.tones.slice(0, 3).forEach((m, i) => put(bar, 8, { v: "pad", m, d: 8, g: 0.7, ...(i ? {} : { thin: true }) }));

      // bass: a long note while the field musters, then a driving figure, then the full gallop
      if (L === 0) put(bar, 0, { v: "bass", m: ch.bass, d: 14, g: 0.6 });
      else for (const s of L === 2 ? GALLOP : DRIVE) put(bar, s, { v: "bass", m: at(s).bass + ((L === 1 && (s === 6 || s === 14)) || (L === 2 && s % 4 === 3) ? 12 : 0), d: L === 2 && s % 4 !== 0 ? 1 : 2, g: s % 8 === 0 ? 0.8 : 0.62 });

      // harp: broken chords, up and back
      const order = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 1, 2, 1];
      for (const s of L === 2 ? SIXTEENTHS : EIGHTHS) {
        const tones = at(s).tones;
        put(bar, s, { v: "arp", m: tones[order[s] % tones.length] + 12, d: 2, g: (s % 4 === 0 ? 0.6 : 0.42) * (L === 0 ? 0.8 : 1) });
      }

      // the tune, and horns under it
      for (const [s, m, d] of sec.lead?.[b] ?? []) put(bar, s, { v: "lead", m, d, g: L === 2 ? 0.8 : 0.7 });
      if (sec.horns) {
        put(bar, 0, { v: "horn", m: ch.tones[0], d: turn ? 8 : 12, g: 0.55 });
        put(bar, 0, { v: "horn", m: ch.tones[1], d: turn ? 8 : 12, g: 0.45 });
        if (turn) { put(bar, 8, { v: "horn", m: turn.tones[0], d: 8, g: 0.6 }); put(bar, 8, { v: "horn", m: turn.tones[1], d: 8, g: 0.5 }); }
      }

      // drums: a heartbeat, then war drums with a backbeat, then the lot; a fill leads out of each section
      if (L === 0) { put(bar, 0, { v: "kick", d: 2, g: 0.5 }); put(bar, 10, { v: "kick", d: 2, g: 0.32 }); if (last) for (const s of [12, 14, 15]) put(bar, s, { v: "tom", d: 1, g: 0.3 + (s - 12) * 0.08 }); }
      else {
        for (const s of [0, 8, 10]) put(bar, s, { v: "kick", d: 2, g: s === 10 ? 0.55 : 0.8 });
        if (L === 2) put(bar, 6, { v: "kick", d: 2, g: 0.5 });
        for (const s of [4, 12]) put(bar, s, { v: "snare", d: 2, g: 0.55 });
        for (const s of L === 2 ? EIGHTHS : [2, 6, 10, 14]) put(bar, s, { v: "hat", d: 1, g: s % 4 === 2 ? 0.34 : 0.22 });
        if (last) for (const s of [13, 14, 15]) put(bar, s, { v: "tom", d: 1, g: 0.45 + (s - 13) * 0.1 });
        if (b === 0) put(bar, 0, { v: "cym", d: 8, g: L === 2 ? 0.5 : 0.36 });
        // when a general or the demon king is on the field the drummers double up
        for (const s of [3, 7, 11, 15]) put(bar, s, { v: "tom", d: 1, g: 0.34, hi: true });
        for (const s of [1, 5, 9, 13]) put(bar, s, { v: "hat", d: 1, g: 0.2, hi: true });
      }
      bar++;
    });
  }
  const total = bar * STEPS_PER_BAR;
  for (let i = 0; i < total; i++) steps[i] ??= [];
  return { bpm: BPM, stepSeconds: STEP_SECONDS, bars: bar, steps, voices: ["bass", "pad", "lead", "arp", "horn", "kick", "snare", "tom", "hat", "cym"], sections: SECTIONS.map((s) => s.name), chords: SECTIONS.flatMap((s) => s.chords) };
}

/**
 * Walks a score against a clock. advance() hands every note that starts before `until` to `emit(note, time)` exactly
 * once, looping for ever. If it is called late (a stalled frame, a hidden tab) it skips ahead on the beat rather than
 * firing the backlog, and it never emits more than `maxSteps` steps in one call.
 */
export class Sequencer {
  constructor(score, maxSteps = 32) {
    this.score = score;
    this.maxSteps = maxSteps;
    /** Called with the number of loops played each time the piece comes round; may return another score to go
     *  straight on with (on the beat, with no gap), or nothing to play the same piece again. */
    this.onLoop = null;
    this.reset();
  }
  reset() { this.step = 0; this.next = null; this.loops = 0; }
  /** Put another piece on the stand, from its top. startAt: the audio time of its first step (default: as soon as asked). */
  load(score, startAt = null) { this.score = score; this.step = 0; this.loops = 0; this.next = Number.isFinite(startAt) ? startAt : null; }
  /**
   * now, until: seconds on the audio clock. intensity 0..1: at 0.5 and over the `hi` notes play too. emit(note, time,
   * score) gets the score the note belongs to (its step length and loudness trim). Returns the notes emitted.
   */
  advance(now, until, emit, intensity = 0) {
    let sc = this.score, n = sc.steps.length, dt = sc.stepSeconds;
    if (!(until > now) || !n) return 0;
    if (this.next === null) this.next = now + 0.06;
    else if (this.next < now) {
      const missed = Math.ceil((now + 0.02 - this.next) / dt);
      this.next += missed * dt;
      this.loops += Math.floor((this.step + missed) / n);
      this.step = (this.step + missed) % n;
    }
    let count = 0, guard = 0;
    while (this.next < until && guard++ < this.maxSteps) {
      for (const note of sc.steps[this.step]) {
        if (note.hi && intensity < 0.5) continue;
        emit(note, this.next, sc);
        count++;
      }
      this.next += dt;
      if (++this.step >= n) {
        this.step = 0; this.loops++;
        const swap = this.onLoop?.(this.loops);
        if (swap?.steps?.length) { this.score = sc = swap; n = sc.steps.length; dt = sc.stepSeconds; this.loops = 0; }
      }
    }
    return count;
  }
}
