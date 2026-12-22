// The town's own two pieces, written for this game and laid out as notes for the wallpaper's band (wallpaper/js/audio). "Market
// Morning" is for the day, "Lanterns" for the night. Fights borrow the wallpaper's battle tracks; bosses bring their own themes.

import { buildBossScore, buildTrack, chord, line } from "../../../wallpaper/js/audio/tracks.js";

function sheet(spb) { const steps = []; let bar = 0; return { put(s, n) { (steps[bar * spb + s] ??= []).push(n); }, tune(v, str, g) { if (str) for (const [s, m, d] of line(str)) this.put(s, { v, m, d, g }); }, next() { bar++; }, done(meta) { const n = bar * spb; for (let i = 0; i < n; i++) steps[i] ??= []; return { ...meta, stepsPerBar: spb, stepSeconds: 60 / meta.bpm / 4, bars: bar, steps, voices: [...new Set(steps.flat().map((q) => q.v))] }; } }; }

/** G major, 4/4, 92: a lute, a flute, a fiddle that joins in, and somebody tapping a barrel. */
export function marketMorning() {
  const S = sheet(16), A = ["D5:4 B4:2 D5:2 G5:6 F#5:2", "E5:4 C5:2 E5:2 D5:8", "B4:4 D5:2 G5:2 A5:4 G5:2 E5:2", "F#5:6 E5:2 D5:8"], A2 = [A[0], A[1], "G5:3 A5:1 B5:4 A5:4 F#5:4", "G5:12 -:4"], B = ["E5:4 G5:4 B5:6 A5:2", "A5:4 G5:2 E5:2 C5:8", "D5:4 F#5:4 A5:6 G5:2", "B5:4 A5:4 G5:4 E5:4"], B2 = ["C5:2 E5:2 G5:4 E5:4 C5:4", "D5:2 G5:2 B5:4 G5:4 D5:4", "C5:4 E5:4 A5:4 F#5:4", "D5:8 -:8"], C = [null, null, "D5:2 E5:2 G5:8 -:4", "A5:4 F#5:4 D5:8"];
  const form = [["G C G D", C, 0], ["G C G D", A, 1], ["G C D G", A2, 1], ["Em Am D G", B, 2], ["C G Am D", B2, 2], ["G C G D", A, 2], ["G C D G", A2, 1], ["Em C G D", C, 0]];
  form.forEach(([chords, tune, L], part) => chords.split(" ").forEach((sym, b) => {
    const c = chord(sym), last = b === 3; S.put(0, { v: "bass", m: c.bass, d: 7, g: 0.42 }); if (L) S.put(8, { v: "bass", m: c.bass + 7, d: 6, g: 0.34 });
    const walk = [0, 2, 1, 2, 3, 2, 1, 2]; for (let i = 0; i < 8; i++) if (L || i % 2 === 0) S.put(i * 2, { v: "pluck", m: c.tones[walk[i]] + 12, d: 2, g: (i % 4 === 0 ? 0.42 : 0.28) * (L ? 1 : 0.85) }); c.tones.slice(0, 3).forEach((m, i) => S.put(0, { v: "pad", m, d: 16, g: L ? 0.34 : 0.42, ...(i ? {} : { thin: true }) }));
    S.tune(L === 2 ? "fiddle" : "flute", tune[b], L === 2 ? 0.5 : 0.6); if (L === 2 && part !== 5) S.put(0, { v: "flute", m: c.tones[2] + 12, d: 12, g: 0.26 });
    if (L) { for (const s of [0, 10]) S.put(s, { v: "bodh", d: 1, g: 0.32 }); for (const s of [4, 12]) S.put(s, { v: "shaker", d: 1, g: 0.5 }); if (L === 2) for (const s of [2, 6, 14]) S.put(s, { v: "shaker", d: 1, g: 0.28 }); if (last) S.put(14, { v: "bodh", d: 1, g: 0.26 }); } S.next();
  })); return S.done({ id: "market", title: "Market Morning", bpm: 92, gain: 0.85 });
}
/** E minor, 4/4, 66: bells and strings. Nobody is in a hurry. */
export function lanterns() {
  const S = sheet(16), T = [["B5:6 G5:2 E5:8", "D5:4 E5:4 G5:8", "A5:6 G5:2 E5:4 D5:4", "E5:16"], ["G5:6 A5:2 B5:8", "A5:4 G5:4 D5:8", "E5:4 G5:4 A5:4 B5:4", "G5:12 -:4"]];
  for (const [chords, t, v] of [["Em C G D", null, 0], ["Em G C Em", T[0], "glock"], ["C D Em G", T[1], "flute"], ["Am Em C D", null, 0], ["Em G C Em", T[0], "flute"], ["C D Em Em", T[1], "glock"]]) chords.split(" ").forEach((sym, b) => { const c = chord(sym); c.tones.slice(0, 3).forEach((m, i) => S.put(0, { v: i === 0 ? "pad" : "choir", m, d: 16, g: i ? 0.26 : 0.42 })); S.put(0, { v: "bass", m: c.bass, d: 14, g: 0.3 }); for (const [s, n] of [[0, 0], [6, 2], [10, 1], [14, 3]]) S.put(s, { v: "pluck", m: c.tones[n] + 12, d: 4, g: 0.24 }); if (t) S.tune(v, t[b], v === "glock" ? 0.62 : 0.42); if (b === 0) S.put(8, { v: "glock", m: c.tones[1] + 24, d: 4, g: 0.24 }); S.next(); });
  return S.done({ id: "lanterns", title: "Lanterns", bpm: 66, gain: 0.85 });
}
const made = {}; const lazy = (k, f) => (made[k] ??= f());
/** The score for a moment: "day", "night", "raid", "dungeon", or "boss:<theme>". */
export function scoreFor(mode) { if (mode === "night") return lazy("night", lanterns); if (mode === "raid") return lazy("raid", () => buildTrack("steel")); if (mode === "dungeon") return lazy("dungeon", () => buildTrack("blades")); if (mode.startsWith("boss:")) return lazy(mode, () => buildBossScore(mode.slice(5)) ?? buildTrack("court")); return lazy("day", marketMorning); }
