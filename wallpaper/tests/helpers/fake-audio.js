// A stand-in for the browser's Web Audio API, just deep enough to run the wallpaper's real audio code under Node:
// it records what was built, connected, started and stopped, and has a clock the test moves by hand. It makes no
// sound and has none of the wallpaper's logic in it.

class Param {
  constructor(value = 0) { this.value = value; this.events = []; }
  setValueAtTime(v, t) { this.check(v, t); this.events.push(["set", v, t]); return this; }
  linearRampToValueAtTime(v, t) { this.check(v, t); this.events.push(["lin", v, t]); return this; }
  exponentialRampToValueAtTime(v, t) { this.check(v, t); if (!(v > 0)) throw new RangeError("exponential ramp to a non-positive value"); this.events.push(["exp", v, t]); return this; }
  setTargetAtTime(v, t, c) { this.check(v, t); this.events.push(["target", v, t, c]); this.value = v; return this; }
  cancelScheduledValues() { this.events.length = 0; return this; }
  check(v, t) { if (!Number.isFinite(v) || !Number.isFinite(t) || t < 0) throw new TypeError(`bad automation value ${v} at ${t}`); }
  /** The loudest value this parameter is ever told to reach: by its automation if it has any, else where it was set. */
  get peak() { return this.events.length ? Math.max(...this.events.map((e) => e[1])) : this.value; }
}

class Node {
  constructor(ctx, kind) { this.ctx = ctx; this.kind = kind; this.outputs = new Set(); this.fedAudio = false; ctx.nodes.push(this); ctx.counts[kind] = (ctx.counts[kind] ?? 0) + 1; }
  // a node may feed another node (sound) or a parameter (modulation, such as vibrato)
  connect(to) { if (!to) throw new TypeError("connect to nothing"); this.outputs.add(to); if (to instanceof Node) this.fedAudio = true; return to; }
  disconnect() { this.outputs.clear(); this.disconnected = true; }
}

class Source extends Node {
  constructor(ctx, kind) { super(ctx, kind); this.startAt = null; this.stopAt = Infinity; this.onended = null; this.ended = false; }
  start(t = 0) { if (this.startAt !== null) throw new Error("started twice"); if (!Number.isFinite(t) || t < 0) throw new TypeError("bad start time"); this.startAt = t; this.ctx.sources.add(this); }
  stop(t = 0) { if (this.startAt === null) throw new Error("stopped before it was started"); if (!Number.isFinite(t) || t < 0) throw new TypeError("bad stop time"); this.stopAt = Math.max(t, 0); this.stops = (this.stops ?? 0) + 1; }
}

export class FakeAudioContext {
  static made = [];
  static refuse = false; // constructing throws (a browser with audio blocked)
  static rejectResume = false; // resume() rejects (an autoplay policy saying no)
  constructor() {
    if (FakeAudioContext.refuse) throw new Error("audio device unavailable");
    this.currentTime = 0; this.sampleRate = 8000; this.state = "suspended";
    this.nodes = []; this.sources = new Set(); this.counts = {}; this.calls = { resume: 0, suspend: 0, close: 0 };
    this.destination = new Node(this, "destination");
    FakeAudioContext.made.push(this);
  }
  static reset() { FakeAudioContext.made.length = 0; FakeAudioContext.refuse = false; FakeAudioContext.rejectResume = false; }
  resume() { this.calls.resume++; if (FakeAudioContext.rejectResume) return Promise.reject(new Error("not allowed")); this.state = "running"; return Promise.resolve(); }
  suspend() { this.calls.suspend++; this.state = "suspended"; return Promise.resolve(); }
  close() { this.calls.close++; this.state = "closed"; return Promise.resolve(); }
  createGain() { const n = new Node(this, "gain"); n.gain = new Param(1); return n; }
  createOscillator() { const n = new Source(this, "oscillator"); n.type = "sine"; n.frequency = new Param(440); n.detune = new Param(0); return n; }
  createBufferSource() { const n = new Source(this, "bufferSource"); n.buffer = null; n.loop = false; n.playbackRate = new Param(1); return n; }
  createBiquadFilter() { const n = new Node(this, "filter"); n.type = "lowpass"; n.frequency = new Param(350); n.Q = new Param(1); return n; }
  createStereoPanner() { const n = new Node(this, "panner"); n.pan = new Param(0); return n; }
  createDynamicsCompressor() { const n = new Node(this, "compressor"); for (const k of ["threshold", "knee", "ratio", "attack", "release"]) n[k] = new Param(0); return n; }
  createConvolver() { const n = new Node(this, "convolver"); n.buffer = null; return n; }
  createBuffer(channels, length, sampleRate) { const data = Array.from({ length: channels }, () => new Float32Array(length)); return { numberOfChannels: channels, length, sampleRate, getChannelData: (c) => data[c] }; }
  /** Sources that have been started and have not ended. */
  get live() { return [...this.sources].filter((s) => !s.ended); }
  /** Move the clock on (only a running context has one) and end every source whose stop time has passed. */
  advance(dt) {
    if (this.state !== "running") return;
    this.currentTime += dt;
    for (const s of [...this.sources]) {
      if (s.stopAt <= this.currentTime) { s.ended = true; this.sources.delete(s); s.onended?.(); }
    }
  }
}
