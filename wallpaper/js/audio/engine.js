// The wallpaper's sound: one AudioContext, made only when the user has asked for sound and a user gesture allows it.
//
//   music voices -> instrument filters -> fader -> musicBus -.
//                                                             >-> master -> limiter -> headroom -> speakers
//   effect voices -> per-sound pan     -> sfxBus  -----------'        (the effects also feed a small reverb)
//
// Rules it keeps:
//   * silent by default, and it never makes an AudioContext until unlock() is called from a user gesture;
//   * music and effects are switched and levelled separately; switching one off stops its voices at once;
//   * paused or hidden means the context is suspended: no sound, no audio callbacks, and the music picks up where it
//     stopped; with both switched off the context is suspended too;
//   * no timers: the music is scheduled a fraction of a second ahead from the wallpaper's own frame loop (tick());
//   * the number of live sources is clamped, and every source is stopped and disconnected when it ends;
//   * one score at a time: when a sovereign's theme takes over from the duel score (or hands back to it) the old score
//     is faded out on the fader and every one of its notes is stopped before the first note of the new one sounds. A
//     boss theme is only ever an override of what is playing: it never switches music on, unlocks or resumes anything;
//   * a missing, refused or broken Web Audio never throws out of here: the wallpaper just stays silent.

import { SfxGate } from "./mapping.js";
import { Sequencer } from "./score.js";
import { buildTrack, trackIndex, buildRiftScore, buildBossScore, BOSS_THEMES } from "./tracks.js";
import { playNote, playSfx, SFX_VOICES, NOTE_VOICES } from "./synth.js";

const clamp = (v, lo = 0, hi = 1) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);
export const LOOKAHEAD = 0.3; // seconds of music kept scheduled ahead of the audio clock
export const LEVELS = { music: 0.7, sfx: 0.9 }; // the buses' gain at full volume: the mix stays under the limiter
export const HEADROOM = 0.8; // gain after the limiter
export const FADE = 0.25; // seconds one score takes to duck out under the next (shorter than LOOKAHEAD: the downbeat is ready)

export class AudioEngine {
  /** o: { AudioContextCtor (for tests; default the browser's), maxSfxVoices, maxMusicVoices } */
  constructor(o = {}) {
    this.Ctor = "AudioContextCtor" in o ? o.AudioContextCtor : (globalThis.AudioContext ?? globalThis.webkitAudioContext ?? null);
    this.maxSfx = o.maxSfxVoices ?? 18;
    this.maxMusic = o.maxMusicVoices ?? 48;
    this.want = { music: false, sfx: false, volume: 0.8, musicVolume: 0.7, sfxVolume: 0.8 };
    this.paused = false; this.hidden = false; this.unlocked = false;
    this.ctx = null; this.error = null;
    this.live = { music: new Set(), sfx: new Set() };
    this.fading = new Set(); // notes of a score that is ducking out: all told to stop before the next score's first note
    this.dropped = { music: 0, sfx: 0 };
    this.selected = buildTrack(0); this.riftMode = false; this.riftScores = {};
    this.seq = new Sequencer(this.selected);
    this.gate = new SfxGate();
    this.seed = 0x2545f491;
  }

  // ---------------------------------------------------------------- state
  get supported() { return typeof this.Ctor === "function"; }
  get wanted() { return this.want.music || this.want.sfx; }
  selectTrack(which) {
    const i = trackIndex(which);
    if (i >= 0 && i !== this.selected.index) {
      this.selected = buildTrack(i);
      if (!this.riftMode) this.switchScore(this.selected);
    }
    return this.selected;
  }
  nextTrack() { return this.selectTrack(this.selected.index + 1); }
  /**
   * Put another score on the stand. smooth: if the band is playing right now, duck the old score out over FADE seconds
   * and start the new one on the beat after; otherwise (paused, hidden, muted, nothing sounding) change at once.
   */
  switchScore(score, smooth = false) {
    const ctx = this.ctx;
    if (!smooth || !this.running || this.paused || this.hidden || !this.want.music || !this.live.music.size) { this.stop('music'); this.seq.load(score); return; }
    try {
      const t = ctx.currentTime, end = t + FADE, g = this.musicIn.gain;
      g.cancelScheduledValues(t); g.setValueAtTime(1, t); g.linearRampToValueAtTime(0.0001, end); g.setValueAtTime(1, end + 0.005);
      // every note of the old score, sounding or still to come, ends with the fade; the new score owns the voices from here
      for (const src of this.live.music) { try { src.stop(end); } catch { /* already stopped */ } this.fading.add(src); }
      this.live.music.clear();
      this.seq.load(score, end + 0.02);
    } catch (err) { this.fail(err); }
  }
  /**
   * The encounter's music. which: a sovereign's kind ("regent", "moth": its own theme), true (the older general rift
   * score), or false (back to the selected duel score). Only ever replaces what is on the stand.
   */
  setRift(which) {
    const mode = typeof which === 'string' ? (BOSS_THEMES[which] ? which : true) : !!which;
    if (mode === this.riftMode) return;
    this.riftMode = mode;
    this.switchScore(mode ? (this.riftScores[mode] ??= mode === true ? buildRiftScore() : buildBossScore(mode)) : this.selected, true);
  }
  get running() { return !!this.ctx && this.ctx.state === "running"; }
  /**
   * "unsupported" (no Web Audio), "failed" (it refused: see .error), "off" (nothing switched on), "locked" (switched
   * on, waiting for a user gesture), "paused" (suspended because the wallpaper is paused or hidden), "starting", "on".
   */
  get status() {
    if (!this.supported) return "unsupported";
    if (this.error) return "failed";
    if (!this.wanted) return "off";
    if (!this.unlocked || !this.ctx) return "locked";
    if (this.paused || this.hidden) return "paused";
    return this.running ? "on" : "starting";
  }
  /** Live source counts, for the clamp, tests and the debug overlay. */
  get voices() { return { music: this.live.music.size, sfx: this.live.sfx.size }; }
  rand() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }

  /** Set any of { music, sfx (booleans), volume, musicVolume, sfxVolume (0..1) }. Safe to call at any time. */
  configure(s = {}) {
    const w = this.want, was = { music: w.music, sfx: w.sfx };
    if (typeof s.music === "boolean") w.music = s.music;
    if (typeof s.sfx === "boolean") w.sfx = s.sfx;
    for (const k of ["volume", "musicVolume", "sfxVolume"]) if (s[k] !== undefined) w[k] = clamp(Number(s[k]));
    // switching something on is also the user asking us to try again after a failure
    if ((!was.music && w.music) || (!was.sfx && w.sfx)) this.error = null;
    if (was.music && !w.music) this.stop("music");
    if (was.sfx && !w.sfx) this.stop("sfx");
    this.levels();
    this.sync();
    return this.status;
  }
  /** Call from a user gesture (a click or key press): makes the context if sound is wanted, and starts it. */
  unlock() {
    if (!this.wanted || !this.supported || this.error) return this.status;
    this.unlocked = true;
    this.sync();
    return this.status;
  }
  setPaused(paused) { this.paused = !!paused; this.sync(); }
  setHidden(hidden) { this.hidden = !!hidden; this.sync(); }

  // ---------------------------------------------------------------- the context
  fail(err) {
    this.error = String(err?.message ?? err ?? "audio unavailable");
    const ctx = this.ctx;
    this.ctx = null;
    this.live.music.clear(); this.live.sfx.clear(); this.fading.clear();
    try { ctx?.close?.()?.catch?.(() => {}); } catch { /* already gone */ }
  }
  create() {
    try {
      const ctx = new this.Ctor();
      this.ctx = ctx;
      const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
      const filter = (hz, q, to) => { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = hz; f.Q.value = q; f.connect(to); return f; };
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -12; limiter.knee.value = 6; limiter.ratio.value = 8; limiter.attack.value = 0.004; limiter.release.value = 0.18;
      // the compressor makes up gain of its own and lets the first few milliseconds of a transient through: a fixed
      // trim after it keeps even everything-at-once under full scale (measured: see wallpaper/README.md)
      limiter.connect(gain(HEADROOM, ctx.destination));
      this.master = gain(0, limiter);
      this.musicBus = gain(0, this.master);
      this.musicIn = gain(1, this.musicBus); // the fader one score ducks out on (see switchScore)
      this.sfxBus = gain(0, this.master);
      this.sfxIn = gain(1, this.sfxBus);
      const sr = ctx.sampleRate || 44100;
      // one second and a half of noise shared by every hiss, crash and whoosh
      const nb = ctx.createBuffer(1, Math.floor(sr * 1.6), sr), nd = nb.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = this.rand() * 2 - 1;
      this.noiseBuffer = nb;
      // a small hall, made rather than recorded: decaying noise that darkens as it dies
      try {
        const len = Math.floor(sr * 1.7), ir = ctx.createBuffer(2, len, sr), fadeIn = sr * 0.004;
        for (let ch = 0; ch < 2; ch++) {
          const d = ir.getChannelData(ch);
          let lp = 0;
          for (let i = 0; i < len; i++) { const k = i / len; lp += (this.rand() * 2 - 1 - lp) * (0.55 - 0.4 * k); d[i] = lp * Math.pow(1 - k, 2.4) * Math.min(1, i / fadeIn); }
        }
        const hall = ctx.createConvolver();
        hall.buffer = ir;
        // Keep the hall on the effects side of the mute. No old score reverberates into a new one.
        this.sfxIn.connect(hall); hall.connect(gain(0.07, this.sfxBus));
      } catch { /* no convolver: the mix is simply dry */ }
      this.pans = typeof ctx.createStereoPanner === "function";
      // the band sits across the stage: harp and horns to the right, the tune a little left, bass and drums in the middle
      const seat = (pan) => { if (!this.pans || !pan) return this.musicIn; const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(this.musicIn); return p; };
      this.inst = { bass: filter(480, 1.5, this.musicIn), pad: filter(1000, 0.7, seat(-0.12)), horn: filter(760, 0.7, seat(0.25)), lead: filter(2400, 0.7, seat(-0.2)), arp: filter(3200, 0.5, seat(0.35)), drums: gain(1, this.musicIn) };
      this.inst.brass = filter(1800, 0.8, this.inst.lead);
      this.inst.choir = filter(940, 2, this.inst.pad);
      this.seq.reset(); this.gate.reset();
      this.levels(true);
    } catch (err) { this.fail(err); }
  }
  /** Run or rest the context to match what is wanted. */
  sync() {
    if (this.error || !this.supported) return;
    if (!this.ctx) {
      if (!this.wanted || !this.unlocked || this.paused || this.hidden) return;
      this.create();
      if (!this.ctx) return;
    }
    const ctx = this.ctx, run = this.wanted && this.unlocked && !this.paused && !this.hidden;
    try {
      // closed: someone else shut it; start again from nothing next time sound is wanted
      if (ctx.state === "closed") { this.ctx = null; this.live.music.clear(); this.live.sfx.clear(); this.fading.clear(); if (run) this.sync(); return; }
      // state can still say 'running' while suspend() is in flight. Queue the opposite
      // command rather than losing a quick resume (or letting a late resume undo mute).
      const pending = this.pendingState;
      if (pending?.ctx === ctx && pending.run === run) return;
      if (pending?.ctx !== ctx && (ctx.state === 'running') === run) return;
      const request = this.pendingState = {ctx, run};
      const settled = () => { if (this.pendingState === request) this.pendingState = null; };
      Promise.resolve(run ? ctx.resume() : ctx.suspend()).then(settled, settled);
    } catch (err) { this.fail(err); }
  }
  /** Bus and master gains from the wanted volumes: a squared taper, eased when the context is running. */
  levels(now = false) {
    if (!this.ctx) return;
    const w = this.want, set = (node, v) => {
      const p = node.gain;
      try {
        if (now || !this.running) { p.cancelScheduledValues?.(0); p.value = v; }
        else p.setTargetAtTime(v, this.ctx.currentTime, 0.03);
      } catch { p.value = v; }
    };
    set(this.master, w.volume * w.volume);
    set(this.musicBus, w.music ? w.musicVolume * w.musicVolume * LEVELS.music : 0);
    set(this.sfxBus, w.sfx ? w.sfxVolume * w.sfxVolume * LEVELS.sfx : 0);
  }

  /**
   * The dance rack the sovereigns' themes are played on: a bright bus for the synthesisers, a clean one for the sub and
   * a darker one for the reese. Built the first time a theme needs it, so a visit with no encounter never makes it.
   */
  rack() {
    const I = this.inst;
    if (!I.synth) {
      const ctx = this.ctx, bus = (hz, q) => { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = hz; f.Q.value = q; f.connect(this.musicIn); return f; };
      I.synth = bus(7200, 0.5); I.low = bus(1700, 0.7);
      I.sub = ctx.createGain(); I.sub.gain.value = 1; I.sub.connect(this.musicIn);
    }
    return I;
  }

  // ---------------------------------------------------------------- voices
  /** Register a started source: it is counted until it ends, then it and its nodes are disconnected. */
  track(kind, src, nodes, group) {
    const set = this.live[kind];
    set.add(src);
    if (group) group.n++;
    src.onended = () => {
      src.onended = null;
      set.delete(src); this.fading.delete(src);
      try { src.disconnect(); for (const n of nodes) n.disconnect(); } catch { /* already disconnected */ }
      if (group && --group.n <= 0) { try { group.node.disconnect(); } catch { /* same */ } }
    };
  }
  /**
   * Stop and disconnect even future starts. A suspended context cannot deliver ended until it resumes.
   */
  stop(kind) {
    const at = this.ctx?.currentTime ?? 0;
    for (const src of kind === "music" ? [...this.live.music, ...this.fading] : this.live[kind]) { try { src.stop(at); } catch { /* already stopped */ } src.onended?.(); }
    this.live[kind].clear();
    if (kind === "music") {
      this.fading.clear(); this.seq.reset();
      // a fade cut short must not leave the fader closed for whatever plays next
      try { const g = this.musicIn?.gain; if (g) { g.cancelScheduledValues?.(at); g.setValueAtTime(1, at); } } catch { /* the context is gone */ }
    } else this.gate.reset();
  }

  /**
   * Turn a frame's World.drain() events into sound. Returns how many sounds started. Does nothing (and costs nothing)
   * unless effects are on and the context is running.
   */
  handleEvents(events, view) {
    if (!this.want.sfx || this.paused || this.hidden || !this.running || !events?.length) return 0;
    try {
      const ctx = this.ctx, t = ctx.currentTime;
      let played = 0;
      for (const s of this.gate.select(events, t, view)) {
        // the clamp: an ordinary sound needs room under the cap, the few that must be heard may go a little over
        const cost = SFX_VOICES[s.id] ?? 4, cap = this.maxSfx + (s.pri >= 3 ? 6 : 0);
        if (this.live.sfx.size + cost > cap) { this.dropped.sfx++; continue; }
        const out = { node: this.pans ? ctx.createStereoPanner() : ctx.createGain(), n: 0 };
        if (this.pans) out.node.pan.value = clamp(s.pan ?? 0, -1, 1);
        out.node.connect(this.sfxIn);
        s.alt = Math.floor(this.rand() * 3);
        if (playSfx(this, s, t + 0.005, out)) played++;
        if (!out.n) out.node.disconnect();
      }
      return played;
    } catch (err) { this.fail(err); return 0; }
  }
  /**
   * Keep the music scheduled LOOKAHEAD seconds ahead. Call once a frame; intensity 0..1 is how fierce the fight is.
   * Returns how many notes were scheduled. Does nothing unless music is on and the context is running.
   */
  tick(intensity = 0) {
    if (!this.want.music || !this.want.volume || !this.want.musicVolume || this.paused || this.hidden || !this.running) return 0;
    try {
      const t = this.ctx.currentTime;
      return this.seq.advance(t, t + LOOKAHEAD, (note, at, score) => {
        if (this.live.music.size + NOTE_VOICES[note.v] > this.maxMusic) { this.dropped.music++; return; }
        playNote(this, note, at, score.stepSeconds, score.gain);
      }, intensity);
    } catch (err) { this.fail(err); return 0; }
  }
}
