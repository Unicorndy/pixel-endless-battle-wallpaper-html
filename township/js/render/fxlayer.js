// pixelfx in the world. An effect is simulated once for each distinct set of options, its frames are kept, and every later use replays
// them, so a hundred torches cost one upload and a busy raid costs no simulation. Frames are recorded as they are first needed; idle
// moments record the ones the content is likely to need next (warm).

import { createFx, createFrame, clearFrame } from "../../../src/core/index.js";
import { effects } from "../../../src/fx/index.js";
import { clamp } from "../core/util.js";

export const FPS = 24, LAYER = 304, LAYERS = 56;
export const BODY_PX = 46; // art pixels to the tile at which a person here is as tall as pixelfx's stock character
const MAX_BYTES = 110e6;
export const effectIds = new Set(Object.keys(effects));
const NOT_OPTIONS = new Set(["id", "scale", "y", "t", "live", "angle", "delay", "p"]);

/** One effect with one set of options, as pictures. */
class Clip {
  constructor(id, opts, angle) {
    this.id = id; const mod = effects[id], m = mod.meta, [w, h] = m.size, [ox, oy] = m.origin; this.loop = !!m.loop; this.dur = m.duration; this.n = Math.max(1, Math.round(m.duration * FPS)); this.frames = []; this.bytes = 0;
    // a turned effect needs room all round its origin
    const reach = Math.ceil(Math.max(Math.hypot(ox, oy), Math.hypot(w - ox, h - oy), Math.hypot(ox, h - oy), Math.hypot(w - ox, oy))), box = angle ? [-reach, -reach, reach, reach] : [-ox, -oy, w - ox, h - oy];
    this.x0 = Math.max(box[0], -LAYER / 2 - 40); this.y0 = Math.max(box[1], box[3] - LAYER); this.w = Math.min(LAYER, box[2] - this.x0); this.h = Math.min(LAYER, box[3] - this.y0);
    this.frame = createFrame(this.w, this.h, this.x0, this.y0); this.fx = createFx(mod, { ...opts, x: 0, y: 0, angle }); this.used = 0;
  }
  /** The picture at frame i, recording up to it if need be. */
  at(i) { i = this.loop ? i % this.n : Math.min(i, this.n - 1); while (this.frames.length <= i) this.record(); return this.frames[i]; }
  get done() { return this.frames.length >= this.n; }
  record() {
    const f = clearFrame(this.frame), { w, h } = this; if (this.frames.length) this.fx.update(1 / FPS); else this.fx.update(1 / 60); this.fx.draw(f); const C = f.color, L = f.light; let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (C[i] || L[i] & 0xffffff) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
    if (x1 < 0) { this.frames.push(null); if (this.done) this.release(); return; }
    // premultiplied colour, light simply added: exactly pixelfx's own compositing when blended with ONE, ONE_MINUS_SRC_ALPHA
    const W = x1 - x0 + 1, H = y1 - y0 + 1, d = new Uint8Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y + y0) * w + x + x0, c = C[i], l = L[i], a = c >>> 24, k = a / 255, o = (y * W + x) * 4; d[o] = Math.min(255, (c & 255) * k + (l & 255)); d[o + 1] = Math.min(255, ((c >>> 8) & 255) * k + ((l >>> 8) & 255)); d[o + 2] = Math.min(255, ((c >>> 16) & 255) * k + ((l >>> 16) & 255)); d[o + 3] = a; }
    this.frames.push({ x: x0 + this.x0, y: y0 + this.y0, w: W, h: H, d }); this.bytes += d.length; if (this.done) this.release();
  }
  release() { this.fx = null; this.frame = null; }
}

export class FxLayer {
  /** share: another layer whose recordings to use. */
  constructor(gl, layers = LAYERS, share = null) {
    this.gl = gl; this.clips = share?.clips ?? new Map(); this.list = []; this.loops = new Map(); this.free = Array.from({ length: layers }, (_, i) => i); this.clock = 0; this.queue = []; this.wanted = []; this.warmed = new Set(); this.drawn = 0; this.off = false;
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, LAYER, LAYER, layers); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v);
    this.buf = new Float32Array(16 * 400);
  }
  /** spec (an id or { id, scale, y, ...options }) and extras to { id, opts, ... } */
  read(spec, more = {}) { const o = typeof spec === "string" ? { id: spec } : spec, opts = {}; for (const k in o) if (!NOT_OPTIONS.has(k)) opts[k] = o[k]; if (more.seed) opts.seed = more.seed; return { ...o, opts }; }
  clip(id, opts, angle = 0) {
    const key = `${id}|${JSON.stringify(opts)}|${angle.toFixed(2)}`; let c = this.clips.get(key); if (!c) { if (!effects[id]) return null; c = new Clip(id, opts, angle); this.clips.set(key, c); this.trim(); } c.used = this.clock; return c;
  }
  trim() { let total = 0; for (const c of this.clips.values()) total += c.bytes; if (total < MAX_BYTES) return; const live = new Set(this.list.map((p) => p.clip)); for (const [k, c] of [...this.clips].sort((a, b) => a[1].used - b[1].used)) { if (total < MAX_BYTES * 0.75) break; if (live.has(c) || !c.done) continue; total -= c.bytes; this.clips.delete(k); } }
  /** Play once (or for t seconds, if it is a loop). at: { x, y, z }; follow: () => { x, y, z } or null when gone. */
  play(spec, at, { scale = 1, flip = false, follow = null, delay = 0, seed = 0, boost = 1, bias = 1.1 } = {}) {
    if (this.off || !spec) return null; const o = this.read(spec, { seed: seed || 1 + Math.floor(Math.random() * 2) }); if (!effectIds.has(o.id)) return null; const c = this.clip(o.id, o.opts); if (!c) return null;
    const p = { clip: c, x: at.x, y: (at.y ?? 0) + (o.y ?? 0), z: at.z, lift: o.y ?? 0, scale: scale * (o.scale ?? 1) * boost, flip, follow, delay, t: 0, end: c.loop ? o.t ?? 1.6 : c.dur, layer: -1, shown: -1, bias, box: null }; this.list.push(p); if (this.list.length > 90) this.list.shift().gone = true; return p;
  }
  /** Ask, every frame it is needed, for a loop at a place. Loops with the same options share one picture. */
  loop(spec, at, { scale = 1, flip = false, angle = 0, bias = 0.9, boost = 1, alpha = 1 } = {}) { if (this.off || !spec) return; const o = this.read(spec, { seed: 1 }); if (!effectIds.has(o.id)) return; this.wanted.push({ o, angle: Math.round(angle / 0.3927) * 0.3927, x: at.x, y: (at.y ?? 0) + (o.y ?? 0), z: at.z, scale: scale * (o.scale ?? 1) * boost, flip, bias, alpha }); }
  layerFor() { if (this.free.length) return this.free.pop(); const old = this.list.find((p) => p.layer >= 0 && !p.gone); if (!old) return -1; const l = old.layer; old.layer = -1; old.gone = true; return l; }
  upload(layer, f) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, f.w, f.h, 1, gl.RGBA, gl.UNSIGNED_BYTE, f.d); }
  clear() { for (const p of this.list) if (p.layer >= 0) this.free.push(p.layer); this.list = []; for (const l of this.loops.values()) if (l.layer >= 0) this.free.push(l.layer); this.loops.clear(); this.wanted = []; }
  /** Record frames ahead for effects the game will want. */
  want(specs) { for (const s of specs) { const o = this.read(s); if (effectIds.has(o.id)) for (const seed of effects[o.id].meta.loop ? [1] : [1, 2]) this.queue.push([o.id, { ...o.opts, seed }]); } }
  warm(ms) { const end = performance.now() + ms; while (this.queue.length && performance.now() < end) { const [id, opts] = this.queue[0], c = this.clip(id, opts); if (!c || c.done || c.bytes > 9e6) { this.queue.shift(); continue; } c.record(); } return this.queue.length; }

  /** Advance and write this frame's billboards. Returns { data, n } for the renderer. ppu: art pixels to the tile now. */
  update(dt, ppu) {
    this.clock += dt; const B = this.buf; let n = 0; const emit = (p, f, layer, alpha) => {
      if (n >= 400) return; const s = p.scale * (ppu / BODY_PX), o = n++ * 16, x0 = p.flip ? -(f.x + f.w) : f.x; B[o] = p.x; B[o + 1] = p.y; B[o + 2] = p.z; B[o + 3] = p.bias; B[o + 4] = Math.round(x0 * s); B[o + 5] = Math.round(-(f.y + f.h) * s); B[o + 6] = Math.round((x0 + f.w) * s); B[o + 7] = Math.round(-f.y * s); if (B[o + 6] <= B[o + 4]) B[o + 6] = B[o + 4] + 1; if (B[o + 7] <= B[o + 5]) B[o + 7] = B[o + 5] + 1; B[o + 8] = f.w / LAYER; B[o + 9] = f.h / LAYER; B[o + 10] = layer; B[o + 11] = 1 / s; B[o + 12] = p.flip ? 1 : 0; B[o + 13] = alpha; B[o + 14] = 0; B[o + 15] = 0;
    };
    // loops first: one layer for each picture asked for this frame
    const seen = new Set();
    for (const w of this.wanted) {
      const key = `${w.o.id}|${JSON.stringify(w.o.opts)}|${w.angle.toFixed(2)}`; let L = this.loops.get(key); if (!L) { const c = this.clip(w.o.id, w.o.opts, w.angle); if (!c) continue; const layer = this.layerFor(); if (layer < 0) continue; this.loops.set(key, (L = { clip: c, layer, shown: -1, f: null })); }
      if (!seen.has(key)) { seen.add(key); const i = Math.floor(this.clock * FPS) % L.clip.n; if (i !== L.shown) { L.f = L.clip.at(i); L.shown = i; if (L.f) this.upload(L.layer, L.f); } L.clip.used = this.clock; } if (L.f) emit(w, L.f, L.layer, w.alpha);
    }
    for (const [k, L] of this.loops) if (!seen.has(k)) { this.free.push(L.layer); this.loops.delete(k); } this.wanted.length = 0;
    for (const p of this.list) {
      if (p.delay > 0) { p.delay -= dt; continue; } p.t += dt; if (p.t >= p.end) { p.gone = true; continue; } if (p.follow) { const q = p.follow(); if (q) { p.x = q.x; p.y = q.y + p.lift; p.z = q.z; } }
      const i = Math.floor(p.t * FPS), f = p.clip.at(i); if (!f) continue; if (p.layer < 0) { p.layer = this.layerFor(); if (p.layer < 0) { p.gone = true; continue; } } if (i !== p.shown) { this.upload(p.layer, f); p.shown = i; } emit(p, f, p.layer, p.clip.loop ? clamp((p.end - p.t) * 4) : 1);
    }
    this.list = this.list.filter((p) => { if (!p.gone) return true; if (p.layer >= 0) this.free.push(p.layer); return false; }); this.drawn = n; return { data: B, n };
  }
}
