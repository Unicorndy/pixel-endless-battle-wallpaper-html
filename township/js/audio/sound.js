// Sound: the wallpaper's audio engine playing the town's music and a small set of effects. Nothing sounds until the player turns it on.

import { AudioEngine } from "../../../wallpaper/js/audio/engine.js";
import { noise, playSfx, tone } from "../../../wallpaper/js/audio/synth.js";
import { clamp } from "../core/util.js";
import { scoreFor } from "./music.js";

// each effect: [its least gap in seconds, how loud, what it is]. A string plays one of the wallpaper's recipes.
const E = {
  click: [0.03, 0.5, (T) => { T({ type: "triangle", f0: 660, f1: 880, dur: 0.05, gain: 0.16 }); }], no: [0.1, 0.6, (T) => { T({ type: "square", f0: 196, f1: 160, dur: 0.12, gain: 0.07 }); T({ type: "square", f0: 160, f1: 130, dur: 0.14, gain: 0.07, at: 0.09 }); }],
  coin: [0.12, 0.45, (T) => { T({ type: "square", f0: 988, dur: 0.05, gain: 0.05 }); T({ type: "square", f0: 1319, dur: 0.2, gain: 0.05, at: 0.05 }); }], build: [0.1, 0.8, (T, N) => { for (const at of [0, 0.13]) { T({ f0: 180, f1: 90, dur: 0.1, gain: 0.4, at }); N({ dur: 0.04, gain: 0.3, f0: 1700, q: 1.4, at }); } }],
  done: [0.3, 0.8, (T) => [523, 659, 784, 1047].forEach((f, i) => T({ type: "triangle", f0: f, dur: 0.3, gain: 0.15, at: i * 0.07 }))], arrive: [0.5, 0.6, (T) => { T({ f0: 392, f1: 784, dur: 0.4, gain: 0.16, attack: 0.08 }); T({ f0: 1175, dur: 0.4, gain: 0.08, at: 0.22 }); }],
  level: [0.4, 0.7, (T) => [587, 740, 880, 1175].forEach((f, i) => T({ type: "triangle", f0: f, dur: 0.26, gain: 0.13, at: i * 0.06 }))], drink: [0.3, 0.5, (T) => { for (let i = 0; i < 3; i++) T({ f0: 320 + i * 80, f1: 520 + i * 90, dur: 0.07, gain: 0.16, at: i * 0.09 }); }],
  letter: [1, 0.9, (T, N) => { N({ dur: 0.2, gain: 0.12, type: "highpass", f0: 3000, attack: 0.08 }); T({ f0: 880, dur: 0.5, gain: 0.14, at: 0.12 }); T({ f0: 1319, dur: 0.6, gain: 0.1, at: 0.26 }); }], victory: [1.5, 0.9, (T) => [[392, 0], [392, 0.14], [392, 0.28], [523, 0.42], [659, 0.72], [784, 1.0]].forEach(([f, at]) => { T({ type: "sawtooth", f0: f, dur: 0.32, gain: 0.08, lp: 2400, attack: 0.02, at }); T({ type: "triangle", f0: f / 2, dur: 0.34, gain: 0.1, at }); })],
  horn: [2, 0.9, { id: "boss" }], roar: [0.8, 0.8, (T, N) => { T({ type: "sawtooth", f0: 120, f1: 62, dur: 0.8, gain: 0.26, lp: 700, attack: 0.08 }); N({ dur: 0.7, gain: 0.25, type: "lowpass", f0: 900, f1: 200, attack: 0.1 }); }], bite: [0.09, 0.5, (T, N) => { N({ dur: 0.05, gain: 0.4, f0: 1500, q: 1 }); T({ f0: 210, f1: 110, dur: 0.08, gain: 0.3 }); }],
  bow: [0.08, 0.45, (T, N) => { T({ type: "triangle", f0: 420, f1: 210, dur: 0.07, gain: 0.2 }); N({ dur: 0.14, gain: 0.25, f0: 2600, f1: 900, q: 1.2 }); }], gun: [0.08, 0.6, (T, N) => { N({ dur: 0.14, gain: 0.6, type: "lowpass", f0: 3400, f1: 300 }); T({ f0: 160, f1: 50, dur: 0.12, gain: 0.5 }); }], zap: [0.08, 0.5, (T, N) => { T({ type: "sawtooth", f0: 1400, f1: 220, dur: 0.16, gain: 0.12, lp: 4000 }); N({ dur: 0.1, gain: 0.16, type: "highpass", f0: 3000 }); }],
  slash: [0.06, 0.4, { id: "hit", impact: "blade", tone: "phys" }], thud: [0.07, 0.5, { id: "hit", impact: "blunt", tone: "phys" }], boom: [0.12, 0.7, { id: "blast", size: 0.6, tone: "fire" }], holy: [0.15, 0.6, (T) => [784, 1175, 1568].forEach((f, i) => T({ f0: f, dur: 0.5, gain: 0.11, at: i * 0.05 }))], dark: [0.12, 0.5, (T, N) => { T({ type: "sawtooth", f0: 150, f1: 70, dur: 0.35, gain: 0.2, lp: 700 }); N({ dur: 0.3, gain: 0.14, type: "lowpass", f0: 800, f1: 160 }); }],
  fire: [0.1, 0.55, (T, N) => { N({ dur: 0.4, gain: 0.45, f0: 700, f1: 2200, q: 0.7, attack: 0.05 }); T({ f0: 130, f1: 60, dur: 0.3, gain: 0.3 }); }], ice: [0.1, 0.5, (T, N) => { [1760, 2349, 3136].forEach((f, i) => T({ type: "triangle", f0: f, dur: 0.2, gain: 0.08, at: i * 0.03 })); N({ dur: 0.12, gain: 0.16, type: "highpass", f0: 5000 }); }], clang: [0.1, 0.45, { id: "block" }], heal: [0.2, 0.55, { id: "heal" }], die: [0.12, 0.5, { id: "death" }], thunder: [0.5, 0.8, { id: "thunder", near: true }],
  talkHigh: [0.05, 0.5, (T) => T({ type: "triangle", f0: 560, f1: 610, dur: 0.055, gain: 0.13, attack: 0.006 })], talkMid: [0.05, 0.5, (T) => T({ type: "triangle", f0: 390, f1: 420, dur: 0.06, gain: 0.15, attack: 0.006 })], talkLow: [0.05, 0.5, (T) => { T({ type: "triangle", f0: 232, f1: 214, dur: 0.065, gain: 0.2, attack: 0.006 }); T({ type: "square", f0: 232, dur: 0.03, gain: 0.02 }); }], talkPip: [0.05, 0.5, (T) => T({ f0: 980, f1: 1290, dur: 0.05, gain: 0.12, attack: 0.004 })],
};
export const SOUND_IDS = Object.keys(E);

export class Sound {
  constructor() { this.eng = new AudioEngine({ maxSfxVoices: 22, maxMusicVoices: 80 }); this.mode = "title"; this.last = {}; this.eng.selected = { ...scoreFor("title"), index: -1 }; this.eng.seq.load(this.eng.selected); }
  apply(s) { this.eng.configure({ music: !!s.sound && s.music > 0, sfx: !!s.sound && s.sfx > 0, volume: 0.9, musicVolume: s.music, sfxVolume: s.sfx }); }
  unlock() { this.eng.unlock(); }
  hidden(h) { this.eng.setHidden(h); }
  /** What the band plays: see scoreFor. Changes on the beat, and only if it is another piece. */
  music(mode) { if (mode === this.mode) return; this.mode = mode; const s = scoreFor(mode); if (s !== this.eng.seq.score) this.eng.switchScore(s, true); }
  tick(intensity = 0) { this.eng.tick(intensity); }
  /** Play an effect. gain 0..1 and pan -1..1 come from where it happened. */
  play(id, gain = 1, pan = 0) {
    const d = E[id], e = this.eng; if (!d || !e.want.sfx || e.paused || e.hidden || !e.running || gain < 0.04) return false; const t = e.ctx.currentTime; if (t - (this.last[id] ?? -9) < d[0] || e.live.sfx.size > e.maxSfx) return false; this.last[id] = t;
    try { const out = { node: e.pans ? e.ctx.createStereoPanner() : e.ctx.createGain(), n: 0 }; if (e.pans) out.node.pan.value = clamp(pan, -0.8, 0.8); out.node.connect(e.sfxIn); const g = d[1] * gain, v = (id.startsWith("talk") ? 0.86 : 0.95) + e.rand() * (id.startsWith("talk") ? 0.3 : 0.1); if (typeof d[2] === "function") d[2]((o) => tone(e, "sfx", out, t + 0.004, { ...o, f0: o.f0 * v, f1: o.f1 ? o.f1 * v : undefined, gain: o.gain * g }), (o) => noise(e, "sfx", out, t + 0.004, { ...o, gain: o.gain * g })); else playSfx(e, { gain: g, alt: Math.floor(e.rand() * 3), v, ...d[2] }, t + 0.004, out); if (!out.n) out.node.disconnect(); return true; } catch (err) { e.fail(err); return false; }
  }
}
