// The town's own pieces, written for this game and laid out as notes for the wallpaper's band (wallpaper/js/audio). The town has a fair
// ("Coin and Clover") and a march ("Hammer and Banner") on alternate days, and "Moonlit Revel" at night. "Horns on the Hill" is for raiders
// sighted, "Hold the Gate" for raids, "Torch and Steel" for dungeons. Great raids and every other dungeon borrow the wallpaper's battle
// tracks; bosses bring their own themes. A note marked hi is played only when there is excitement (Sound.tick's intensity).

import { buildBossScore, buildTrack, chord, line } from "../../../wallpaper/js/audio/tracks.js";

function sheet(spb) { const steps = []; let bar = 0; return { put(s, n) { (steps[bar * spb + s] ??= []).push(n); }, tune(v, str, g) { if (str) for (const [s, m, d] of line(str)) this.put(s, { v, m, d, g }); }, next() { bar++; }, done(meta) { const n = bar * spb; for (let i = 0; i < n; i++) steps[i] ??= []; return { ...meta, stepsPerBar: spb, stepSeconds: 60 / meta.bpm / 4, bars: bar, steps, voices: [...new Set(steps.flat().map((q) => q.v))] }; } }; }

// ---------------------------------------------------------------- how the band is laid out
// A piece is a list of sections; each has its chords (one a bar), who sings what, how full the band is (L, 0 to 3) and how far it is
// moved up (up, in half steps). hits() puts a drum on several steps of the bar; chug() is a figure on the chord's own notes.
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i), EIGHTHS = range(0, 8).map((i) => i * 2), ALL = range(0, 16);
function band(meta, sections, play) {
  const S = sheet(16), hits = (v, at, g, o) => at.forEach((s, i) => S.put(s, { v, d: 1, g: typeof g === "function" ? g(s, i) : g, ...o }));
  const chug = (v, c, at, picks, g, o = {}) => at.forEach((s, i) => S.put(s, { v, m: c.tones[picks[i % picks.length]] + (o.up ?? 0), d: o.d ?? 1, g: s % 4 === 0 ? g : g * 0.72, ...(o.hi ? { hi: true } : {}) }));
  for (const sec of sections) { const chords = sec.chords.split(" "), up = sec.up ?? 0; chords.forEach((sym, b) => {
    const q = chord(sym), c = up ? { bass: q.bass + up, tones: q.tones.map((m) => m + up) } : q, sing = (v, part, g, oct = 0) => { if (part?.[b]) for (const [s, m, d] of line(part[b])) S.put(s, { v, m: m + up + oct, d, g }); };
    play({ S, c, b, bars: chords.length, last: b === chords.length - 1, first: b === 0, sec, L: sec.L ?? 1, hits, chug, sing }); S.next(); }); }
  return S.done(meta);
}

/** G major, 138: the fair is in town. A skipping lute, a fiddle that won't sit down, trumpets, and a last chorus a step higher. */
export function coinAndClover() {
  const A = ["G5:2 A5:2 B5:3 D6:1 B5:2 A5:2 G5:4", "A5:3 F#5:1 D5:2 F#5:2 A5:4 D5:2 E5:2", "G5:2 F#5:2 E5:3 G5:1 B5:4 A5:2 G5:2", "E5:3 G5:1 C6:4 B5:2 A5:2 G5:2 E5:2"], A2 = [A[0], A[1], "C6:3 B5:1 A5:2 G5:2 E5:4 G5:2 A5:2", "B5:3 A5:1 G5:4 G5:2 D5:2 G5:4"];
  const B = ["B5:6 A5:2 G5:4 B5:4", "C6:6 B5:2 G5:4 E5:4", "D6:6 B5:2 G5:4 B5:4", "A5:6 B5:2 A5:4 F#5:4"], B2 = ["E6:6 D6:2 B5:4 G5:4", "C6:4 D6:4 E6:4 G6:4", "F#6:6 E6:2 D6:4 A5:4", "D6:2 D6:2 A5:2 A5:2 F#5:2 A5:2 D6:4"], RIFF = [0, 2, 1, 2, 3, 2, 1, 2];
  return band({ id: "clover", title: "Coin and Clover", bpm: 138, gain: 1.25 }, [
    { chords: "G G C D", L: 0 }, { chords: "G D Em C", tune: A, by: "flute", L: 1 }, { chords: "G D C G", tune: A2, by: "fiddle", L: 2 }, { chords: "Em C G D", tune: B, by: "brass", L: 3 }, { chords: "Em C D D", tune: B2, by: "brass", L: 3 },
    { chords: "G C G D", L: 0, claps: true }, { chords: "G D Em C", tune: A, by: "fiddle", L: 2 }, { chords: "G D Em C", tune: A, by: "fiddle", too: true, L: 3, up: 2 }, { chords: "G D C G", tune: A2, by: "fiddle", too: true, L: 3, up: 2 },
  ], ({ S, c, b, last, first, sec, L, hits, chug, sing }) => {
    // oom-pah that hurries: root, chord, fifth, chord, with a push into the next bar
    for (const [s, m, g] of [[0, 0, 0.55], [6, 0, 0.4], [8, 7, 0.5], [14, last ? -5 : 7, 0.4]]) S.put(s, { v: "bass", m: c.bass + m, d: 2, g }); chug("pluck", c, L ? EIGHTHS : ALL.filter((s) => s % 4 !== 3), RIFF, L ? 0.4 : 0.46, { up: 12 });
    for (const s of [4, 12]) c.tones.slice(1, 3).forEach((m) => S.put(s, { v: "pluck", m, d: 1, g: 0.34 })); if (L > 1) chug("arp", c, ALL.filter((s) => s % 2), [2, 3, 1, 2], 0.3, { up: 12 }); if (L) S.put(0, { v: "pad", m: c.tones[0], d: 16, g: 0.3, thin: true });
    sing(sec.by, sec.tune, sec.by === "brass" ? 0.66 : 0.6); if (sec.too) sing("flute", sec.tune, 0.3, 12); if (L === 3 && sec.by === "brass") { S.put(0, { v: "fiddle", m: c.tones[2] + 12, d: 7, g: 0.32 }); S.put(8, { v: "fiddle", m: c.tones[1] + 12, d: 7, g: 0.32 }); }
    hits("kick", L ? [0, 4, 8, 12] : b < 2 && !sec.claps ? [0, 8] : [0, 4, 8, 12], (s) => (s % 8 ? 0.4 : 0.56)); hits("bodh", [3, 6, 10, 14], 0.36); hits("shaker", EIGHTHS.map((s) => s + 1), 0.4); if (L || sec.claps || b > 1) hits("clap", [4, 12], L > 1 ? 0.5 : 0.42); if (L > 1) { hits("hat", EIGHTHS, (s) => (s % 4 ? 0.3 : 0.18)); hits("rim", [7, 11], 0.24); }
    if (first && L > 1) S.put(0, { v: "cym", d: 8, g: 0.4 }); if (last) { hits("snare", [12, 13, 14, 15], (s, i) => 0.24 + i * 0.08); if (L) hits("tom", [10, 11], 0.34); } hits("taiko", [0, 6, 10], 0.36, { hi: true }); hits("ohat", [2, 6, 10, 14], 0.3, { hi: true });
  });
}
/** D major, 128: scaffolding, trumpets and a town that is going places. */
export function hammerAndBanner() {
  const A = ["D5:2 F#5:2 A5:4 A5:3 B5:1 A5:2 F#5:2", "E5:2 A5:2 C#6:4 B5:3 A5:1 E5:4", "F#5:2 B5:2 D6:4 C#6:3 B5:1 F#5:4", "G5:4 B5:4 A5:2 G5:2 F#5:2 E5:2"], A2 = [A[0], A[1], "B5:3 A5:1 G5:4 D6:4 B5:4", "C#6:4 B5:2 A5:2 E6:4 A5:4"];
  const B = ["D6:6 B5:2 G5:4 B5:4", "C#6:6 E6:2 C#6:4 A5:4", "C#6:4 A5:4 F#5:4 A5:4", "B5:8 D6:4 F#6:4"], B2 = ["G6:6 F#6:2 D6:4 B5:4", "E6:6 C#6:2 A5:4 C#6:4", "D6:4 A5:4 F#5:4 A5:4", "D6:3 D6:1 D6:2 D6:2 D6:8"];
  return band({ id: "hammer", title: "Hammer and Banner", bpm: 128, gain: 1.2 }, [
    { chords: "D D G A", L: 0 }, { chords: "D A Bm G", tune: A, by: "fiddle", L: 1 }, { chords: "D A G A", tune: A2, by: "brass", L: 2 }, { chords: "G A F#m Bm", tune: B, by: "brass", L: 3 }, { chords: "G A D D", tune: B2, by: "brass", L: 3 },
    { chords: "Bm G D A", L: 0 }, { chords: "D A Bm G", tune: A, by: "brass", L: 2 }, { chords: "G A F#m Bm", tune: B, by: "brass", L: 3, up: 2 }, { chords: "G A D D", tune: B2, by: "brass", L: 3, up: 2 },
  ], ({ S, c, first, last, sec, L, hits, chug, sing }) => {
    for (const s of [0, 3, 6, 8, 11, 14]) S.put(s, { v: "bass", m: c.bass + (s === 6 || s === 14 ? 12 : 0), d: 2, g: s % 8 ? 0.42 : 0.6 }); chug("pluck", c, ALL, [0, 2, 1, 3, 2, 1, 3, 2], L ? 0.32 : 0.42, { up: 12 }); if (L) c.tones.slice(0, 3).forEach((m, i) => S.put(0, { v: "horn", m, d: 15, g: i ? 0.26 : 0.34 }));
    sing(sec.by, sec.tune, 0.66); if (L === 3) { sing("flute", sec.tune, 0.24, 12); S.put(0, { v: "choir", m: c.tones[1], d: 16, g: 0.24 }); S.put(0, { v: "timp", m: c.bass + 12, d: 4, g: 0.42 }); }
    hits("kick", [0, 4, 8, 12], (s) => (s % 8 ? 0.42 : 0.6)); hits("snare", [4, 12], L > 1 ? 0.5 : 0.36); if (L) hits("snare", [7, 10, 15], 0.16); hits("hat", L > 1 ? ALL : EIGHTHS, (s) => (s % 4 === 2 ? 0.32 : 0.16)); if (L < 2) hits("anvil", [4, 14], 0.3);
    if (first) S.put(0, { v: "cym", d: 8, g: L ? 0.42 : 0.26 }); if (last) hits("tom", [12, 13, 14, 15], (s, i) => 0.3 + i * 0.08); hits("taiko", [0, 6, 10], 0.38, { hi: true }); hits("clap", [4, 12], 0.4, { hi: true });
  });
}
/** E minor, 108: lamps lit, tables out. A slow hop with a deep bass under it. */
export function moonlitRevel() {
  const A = ["E5:3 G5:1 B5:4 A5:2 G5:2 E5:4", "D5:4 G5:4 B5:4 G5:4", "A5:3 F#5:1 D5:4 F#5:4 A5:4", "C#6:4 A5:4 E5:8"], B = ["C6:4 B5:2 G5:2 E5:8", "B5:4 D6:4 B5:2 A5:2 G5:4", "A5:4 F#5:2 A5:2 D6:8", "B5:3 A5:1 G5:4 E5:8"];
  return band({ id: "revel", title: "Moonlit Revel", bpm: 108, gain: 1.1 }, [{ chords: "Em G D A", L: 0 }, { chords: "Em G D A", tune: A, by: "flute", L: 1 }, { chords: "C G D Em", tune: B, by: "fiddle", L: 2 }, { chords: "Em G D A", tune: A, by: "glock", L: 1 }, { chords: "C G D Em", tune: B, by: "flute", L: 2 }], ({ S, c, first, last, sec, L, hits, chug, sing }) => {
    for (const [s, m] of [[0, 0], [3, 0], [6, 12], [10, 7], [12, 0]]) S.put(s, { v: "bass", m: c.bass + m, d: 2, g: s ? 0.4 : 0.56 }); chug("pluck", c, [0, 3, 6, 8, 11, 14], [0, 2, 3, 1, 2, 3], 0.36, { up: 12, d: 2 }); c.tones.slice(0, 3).forEach((m, i) => S.put(0, { v: i ? "choir" : "pad", m, d: 16, g: i ? 0.2 : 0.36 }));
    sing(sec.by, sec.tune, sec.by === "glock" ? 0.7 : 0.54); hits("kick", [0, 7, 10], (s) => (s ? 0.34 : 0.5)); hits("rim", [4, 12], 0.42); hits("shaker", ALL, (s) => (s % 4 === 2 ? 0.44 : 0.22)); if (L > 1) { hits("bodh", [3, 6, 11, 14], 0.34); hits("clap", [12], 0.24); } if (first && L > 1) S.put(0, { v: "cym", d: 8, g: 0.24 }); if (last) hits("tom", [13, 14, 15], 0.24); hits("kick", [4, 12], 0.4, { hi: true });
  });
}
/** D minor, 160: raiders at the gate. A galloping bass, war drums, trumpets, and a chorus that lifts into F. */
export function holdTheGate() {
  const A = ["D5:3 D5:1 F5:2 A5:2 D6:4 A5:4", "Bb5:3 A5:1 F5:2 D5:2 F5:4 Bb5:4", "C6:3 Bb5:1 G5:2 E5:2 G5:4 C6:4", "A5:3 G5:1 F5:2 E5:2 D5:8"], A2 = [A[0], "D6:3 C6:1 Bb5:2 F5:2 Bb5:4 D6:4", "E6:3 D6:1 C6:2 G5:2 C6:4 E6:4", "C#6:4 E6:4 A6:4 E6:4"];
  const B = ["A5:4 C6:4 F6:6 E6:2", "G6:6 E6:2 C6:8", "F6:6 E6:2 D6:4 A5:4", "Bb5:6 C6:2 D6:8"], B2 = ["A5:4 C6:4 F6:6 G6:2", "E6:6 C6:2 G5:8", "D6:4 F6:4 Bb5:4 D6:4", "C#6:8 E6:4 A5:4"];
  return band({ id: "gate", title: "Hold the Gate", bpm: 160, gain: 1.05 }, [
    { chords: "Dm Dm Bb A", L: 0 }, { chords: "Dm Bb C Dm", tune: A, by: "brass", L: 1 }, { chords: "Dm Bb C A", tune: A2, by: "brass", L: 2 }, { chords: "F C Dm Bb", tune: B, by: "brass", L: 3 }, { chords: "F C Bb A", tune: B2, by: "brass", L: 3 },
    { chords: "Dm Dm Bb A", L: 0, rise: true }, { chords: "Dm Bb C Dm", tune: A, by: "brass", L: 3, up: 2 }, { chords: "Dm Bb C A", tune: A2, by: "brass", L: 3, up: 2 },
  ], ({ S, c, b, first, last, sec, L, hits, chug, sing }) => {
    for (const s of [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15]) S.put(s, { v: "bass", m: c.bass + (L > 1 && s % 4 === 3 ? 12 : 0), d: 1, g: s % 4 ? 0.5 : 0.74 }); chug("fiddle", c, L ? EIGHTHS : ALL, [0, 0, 1, 0, 2, 0, 1, 0], L ? 0.26 : 0.36); if (L) S.put(0, { v: "pad", m: c.tones[1], d: 16, g: 0.44 });
    sing(sec.by, sec.tune, 0.72); if (L === 3) { S.put(0, { v: "choir", m: c.tones[0], d: 16, g: 0.34 }); S.put(0, { v: "choir", m: c.tones[2], d: 16, g: 0.3 }); chug("pluck", c, ALL, [0, 1, 2, 3, 2, 1], 0.26, { up: 12 }); } if (!L) S.put(0, { v: "horn", m: c.tones[b % 2 ? 2 : 0], d: 14, g: 0.56 });
    hits("kick", L ? [0, 3, 6, 8, 11, 14] : [0, 8], (s) => (s % 8 ? 0.46 : 0.72)); hits("taiko", L ? [0, 6, 10] : [0, 3, 6, 8, 10, 12, 14], (s) => (s % 8 ? 0.42 : 0.62)); if (L) { hits("snare", [4, 12], 0.56); hits("hat", L > 1 ? ALL : EIGHTHS, (s) => (s % 4 === 2 ? 0.32 : 0.17)); S.put(0, { v: "timp", m: c.bass + 12, d: 4, g: 0.5 }); }
    if (first) S.put(0, { v: "cym", d: 8, g: 0.52 }); if (last) hits("snare", range(8, 16), (s, i) => 0.18 + i * 0.05); if (sec.rise && b === 2) S.put(0, { v: "riser", d: 32, g: 0.6 }); hits("tom", [2, 6, 10, 14], 0.3, { hi: true });
  });
}
/** D minor, 160: they have been seen. Drums that come closer, and two horns calling across the valley. */
export function hornsOnTheHill() {
  return band({ id: "horns", title: "Horns on the Hill", bpm: 160, gain: 1.05 }, [{ chords: "Dm Dm Bb A", L: 0 }, { chords: "Dm Bb C A", L: 1 }], ({ S, c, b, last, L, hits, chug }) => {
    for (const s of [0, 4, 8, 12]) S.put(s, { v: "bass", m: c.bass, d: 3, g: 0.56 }); chug("fiddle", c, L ? ALL : EIGHTHS, [0, 0, 2, 0, 1, 0, 2, 0], 0.3); S.put(0, { v: "horn", m: c.tones[0], d: 6, g: 0.7 }); S.put(6, { v: "horn", m: c.tones[2], d: 9, g: 0.74 }); S.put(8, { v: "horn", m: c.tones[1], d: 8, g: 0.5 }); S.put(0, { v: "choir", m: c.tones[0], d: 16, g: 0.3 });
    hits("taiko", L ? [0, 3, 6, 8, 11, 14] : [0, 6, 8, 14], (s) => (s % 8 ? 0.44 : 0.66)); hits("tom", [4, 12], 0.4); if (L) hits("snare", ALL, (s) => 0.08 + (b * 16 + s) * 0.006); if (last && L) S.put(0, { v: "riser", d: 16, g: 0.5 }); if (last && !L) S.put(12, { v: "bell", m: c.bass + 24, d: 8, g: 0.3 });
  });
}
/** A minor, 146: torches, traps and a bass that growls. For a party on its way down. */
export function torchAndSteel() {
  const A = ["A5:2 -:2 E5:2 A5:2 C6:4 B5:2 A5:2", "A5:4 F5:2 A5:2 C6:4 A5:4", "B5:2 -:2 G5:2 B5:2 D6:4 B5:4", "B5:4 G5:2 E5:2 B4:4 E5:4"], B = ["E6:6 D6:2 C6:4 A5:4", "C6:6 D6:2 C6:4 A5:4", "G5:4 C6:4 E6:6 D6:2", "D6:8 B5:4 G5:4"], B2 = [B[0], B[1], "D6:4 F6:4 A6:4 F6:4", "E6:8 B5:4 G#5:4"];
  return band({ id: "torch", title: "Torch and Steel", bpm: 146, gain: 1 }, [
    { chords: "Am Am F G", L: 0 }, { chords: "Am F G Em", tune: A, by: "fiddle", L: 1 }, { chords: "Am F G Em", tune: A, by: "saw", L: 2 }, { chords: "Am F C G", tune: B, by: "saw", L: 3 }, { chords: "Am F Dm E", tune: B2, by: "saw", L: 3 }, { chords: "Am Am F E", L: 0, rise: true }, { chords: "Am F C G", tune: B, by: "saw", L: 3 }, { chords: "Am F Dm E", tune: B2, by: "saw", L: 3 },
  ], ({ S, c, b, first, last, sec, L, hits, chug, sing }) => {
    for (const s of [2, 3, 6, 7, 10, 11, 14, 15]) S.put(s, { v: "acid", m: c.bass + (s % 8 === 7 ? 12 : 0), d: 1, g: 0.5, cut: 0.25 + ((b * 4 + s / 4) % 16) * 0.03 }); if (L > 1) S.put(0, { v: "sub", m: c.bass, d: 14, g: 0.4 }); chug("pluck", c, ALL, [0, 2, 3, 2, 1, 2, 3, 1], L ? 0.3 : 0.44, { up: 12 });
    sing(sec.by, sec.tune, sec.by === "saw" ? 0.62 : 0.62); if (L === 3) { sing("fiddle", sec.tune, 0.3); for (const m of c.tones.slice(0, 3)) for (const s of [0, 4, 8, 12]) S.put(s, { v: "pump", m, d: 4, g: 0.34 }); } if (L === 2) for (const m of c.tones.slice(0, 3)) for (const s of [3, 6, 11]) S.put(s, { v: "stab", m, d: 1, g: 0.34 });
    hits("kick", [0, 4, 8, 12], 0.62, { punch: true }); if (L) { hits("clap", [4, 12], 0.5); hits("ohat", [2, 6, 10, 14], 0.42); } if (L > 1) hits("hat", ALL, (s) => (s % 4 === 2 ? 0.1 : 0.22)); if (!L) hits("bodh", [3, 6, 10, 13], 0.4);
    if (first) S.put(0, { v: "cym", d: 8, g: 0.42 }); if (last) hits("snare", [8, 10, 12, 13, 14, 15], (s, i) => 0.22 + i * 0.06); if (sec.rise && b === 2) S.put(0, { v: "riser", d: 32, g: 0.6 }); hits("taiko", [0, 6, 10], 0.4, { hi: true });
  });
}
/** E minor, 4/4, 66: bells and strings. Nobody is in a hurry. The title screen's piece. */
export function lanterns() {
  const S = sheet(16), T = [["B5:6 G5:2 E5:8", "D5:4 E5:4 G5:8", "A5:6 G5:2 E5:4 D5:4", "E5:16"], ["G5:6 A5:2 B5:8", "A5:4 G5:4 D5:8", "E5:4 G5:4 A5:4 B5:4", "G5:12 -:4"]];
  for (const [chords, t, v] of [["Em C G D", null, 0], ["Em G C Em", T[0], "glock"], ["C D Em G", T[1], "flute"], ["Am Em C D", null, 0], ["Em G C Em", T[0], "flute"], ["C D Em Em", T[1], "glock"]]) chords.split(" ").forEach((sym, b) => { const c = chord(sym); c.tones.slice(0, 3).forEach((m, i) => S.put(0, { v: i === 0 ? "pad" : "choir", m, d: 16, g: i ? 0.26 : 0.42 })); S.put(0, { v: "bass", m: c.bass, d: 14, g: 0.3 }); for (const [s, n] of [[0, 0], [6, 2], [10, 1], [14, 3]]) S.put(s, { v: "pluck", m: c.tones[n] + 12, d: 4, g: 0.24 }); if (t) S.tune(v, t[b], v === "glock" ? 0.62 : 0.42); if (b === 0) S.put(8, { v: "glock", m: c.tones[1] + 24, d: 4, g: 0.24 }); S.next(); });
  return S.done({ id: "lanterns", title: "Lanterns", bpm: 66, gain: 0.85 });
}
const made = {}; const lazy = (k, f) => (made[k] ??= f());
export const PIECES = { clover: coinAndClover, hammer: hammerAndBanner, revel: moonlitRevel, lanterns, gate: holdTheGate, steel: () => buildTrack("steel"), horns: hornsOnTheHill, torch: torchAndSteel, blades: () => buildTrack("blades") };
const PLAN = { title: ["lanterns"], day: ["clover", "hammer"], night: ["revel"], warn: ["horns"], raid: ["gate"], great: ["steel"], dungeon: ["torch", "blades"] };
/** The score for a moment: "title", "day", "night", "warn" (raiders seen), "raid", "great" (a great raid), "dungeon", or "boss:<theme>". A moment with
 *  several pieces takes them in turn: "day:3" is the day piece for day 3. */
export function scoreFor(mode) { const [k, n = "0"] = mode.split(":"); if (k === "boss") return lazy(mode, () => buildBossScore(n) ?? buildTrack("court")); const list = PLAN[k] ?? PLAN.day, id = list[(parseInt(n, 10) || 0) % list.length]; return lazy(id, PIECES[id]); }
