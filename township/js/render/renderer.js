// Draws a frame in the steps described in shaders.js. It knows about models, instances and light, and nothing about the game:
// a stage (render/stage.js) hands it what to draw.

import { clamp } from "../core/util.js";
import { program, target, texture } from "./gl.js";
import { Mesh, shape, STRIDE } from "./mesh.js";
import { Body, PRIMS } from "./rigs.js";
import { Camera, DEPTH } from "./camera.js";
import { BLUR_FS, FINAL_FS, FX_FS, FX_VS, LIGHT_FS, SCREEN_VS, SHADOW_FS, SURFACE_FS, SURFACE_VS } from "./shaders.js";

const SHADOW = 2048, INST = 12;

/** Many copies of one model. Each copy: x y z yaw | scale, clip height, flash, highlight | tint r g b, seed. */
export class Batch {
  constructor(model) { this.model = model; this.f = new Float32Array(INST * 8); this.n = 0; this.dirty = true; }
  clear() { this.n = 0; this.dirty = true; return this; }
  add(x, y, z, yaw = 0, { scale = 1, clip = 99, flash = 0, pick = 0, tint = null, seed = 0 } = {}) {
    if ((this.n + 1) * INST > this.f.length) { const f = new Float32Array(this.f.length * 2); f.set(this.f); this.f = f; }
    this.f.set([x, y, z, yaw, scale, clip, flash, pick, tint?.[0] ?? 1, tint?.[1] ?? 1, tint?.[2] ?? 1, seed], this.n++ * INST); this.dirty = true;
  }
}

export class Renderer {
  constructor(canvas) {
    const gl = (this.gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" })); if (!gl) throw new Error("no-webgl2");
    this.canvas = canvas; this.glow = true; this.models = new Map(); this.time = 0; this.w = this.h = 0; this.scale = 3;
    const S = "#define STATIC\n"; this.P = {
      solid: program(gl, SURFACE_VS, SURFACE_FS, S), part: program(gl, SURFACE_VS, SURFACE_FS), solidShadow: program(gl, SURFACE_VS, SHADOW_FS, S), partShadow: program(gl, SURFACE_VS, SHADOW_FS),
      light: program(gl, SCREEN_VS, LIGHT_FS), fx: program(gl, FX_VS, FX_FS), final: program(gl, SCREEN_VS, FINAL_FS), blur: program(gl, SCREEN_VS, BLUR_FS),
    };
    this.empty = gl.createVertexArray();
    this.shTex = texture(gl, SHADOW, SHADOW, { format: "depth", filter: gl.LINEAR }); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); this.shBuf = target(gl, [], this.shTex);
    this.blank = texture(gl, 1, 1, { format: "r8", data: new Uint8Array([0]) });
    this.fxVao = gl.createVertexArray(); this.fxBuf = gl.createBuffer(); gl.bindVertexArray(this.fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(i, 1); }
    this.prims = {}; for (const p of PRIMS) { const s = shape(p), m = new Mesh(); for (let i = 0; i < s.n; i++) m.vert(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2], s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2], 1, 1, 1, 0); this.prims[p] = this.vao(m, true); }
    gl.bindVertexArray(null); this.lp = new Float32Array(160); this.lc = new Float32Array(160); this.view = this.targets(4, 4);
  }
  /** A mesh on the card, with a buffer for its copies. */
  vao(mesh, part = false) {
    const gl = this.gl, vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, mesh.bytes(), gl.STATIC_DRAW);
    const at = (loc, n, type, norm, stride, off, div) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, type, norm, stride, off); if (div) gl.vertexAttribDivisor(loc, 1); };
    at(0, 3, gl.FLOAT, false, STRIDE, 0); at(1, 4, gl.UNSIGNED_BYTE, true, STRIDE, 12); at(2, 4, gl.BYTE, true, STRIDE, 16); gl.bindBuffer(gl.ARRAY_BUFFER, ib);
    if (part) { for (let i = 0; i < 3; i++) at(3 + i, 4, gl.FLOAT, false, 56, i * 16, 1); at(6, 4, gl.UNSIGNED_BYTE, true, 56, 48, 1); at(7, 4, gl.UNSIGNED_BYTE, true, 56, 52, 1); } else for (let i = 0; i < 3; i++) at(3 + i, 4, gl.FLOAT, false, 48, i * 16, 1);
    gl.bindVertexArray(null); return { vao, vb, ib, n: mesh.n, cap: 0 };
  }
  /** The model called key, made with make() -> { parts, marks } or a Mesh the first time. Knows its height. */
  model(key, make) {
    let m = this.models.get(key); if (m) return m; const made = make(); let mesh = made; if (!(made instanceof Mesh)) { mesh = new Mesh(); for (const p of made.parts) mesh.part(p); }
    let top = 0; for (let i = 0; i < mesh.n; i++) top = Math.max(top, mesh.f[(i * STRIDE) / 4 + 1]); m = { ...this.vao(mesh), key, marks: made.marks ?? [], top }; this.models.set(key, m); return m;
  }
  drop(key) { const m = this.models.get(key); if (!m) return; this.gl.deleteVertexArray(m.vao); this.gl.deleteBuffer(m.vb); this.gl.deleteBuffer(m.ib); this.models.delete(key); }

  targets(w, h) {
    const gl = this.gl, col = texture(gl, w, h), nor = texture(gl, w, h), dep = texture(gl, w, h, { format: "depth" }), lit = texture(gl, w, h), hot = texture(gl, w, h, { filter: gl.LINEAR }), sw = Math.max(1, w >> 1), sh = Math.max(1, h >> 1), a = texture(gl, sw, sh, { filter: gl.LINEAR }), soft = texture(gl, sw, sh, { filter: gl.LINEAR }), all = [col, nor, dep, lit, hot, a, soft];
    return { w, h, sw, sh, col, nor, dep, lit, hot, a, soft, geo: target(gl, [col, nor], dep), light: target(gl, [lit, hot]), over: target(gl, [lit, hot], dep), blurA: target(gl, [a]), blurB: target(gl, [soft]), free() { for (const t of all) gl.deleteTexture(t); for (const f of [this.geo, this.light, this.over, this.blurA, this.blurB]) gl.deleteFramebuffer(f); } };
  }
  /** Soften what glows in a finished picture. */
  spill(T) { const gl = this.gl; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.empty); gl.viewport(0, 0, T.sw, T.sh); gl.bindFramebuffer(gl.FRAMEBUFFER, T.blurA); this.P.blur.use({ u_img: T.hot, u_dir: [1 / T.sw, 0] }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, T.blurB); this.P.blur.use({ u_img: T.a, u_dir: [0, 1 / T.sh] }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  /** Fit the canvas: whole device pixels per art pixel, about `lines` art pixels high. */
  resize(cssW, cssH, dpr = 1, lines = 360) {
    const W = Math.max(1, Math.round(cssW * dpr)), H = Math.max(1, Math.round(cssH * dpr)), scale = Math.max(1, Math.round(Math.min(H / lines, W / (lines * 1.05)))); if (this.outW === W && this.outH === H && this.scale === scale) return false;
    this.canvas.width = W; this.canvas.height = H; this.outW = W; this.outH = H; this.scale = scale; this.dpr = dpr; const even = (n) => n + (n % 2), w = even(Math.ceil(W / scale) + 4), h = even(Math.ceil(H / scale) + 4); this.view.free(); this.view = this.targets(w, h); this.w = w; this.h = h; this.mx = (w - W / scale) / 2; this.my = (h - H / scale) / 2; return true;
  }
  /** Art pixels <-> CSS pixels for a camera drawing to the canvas. */
  toCss(cam, p) { const k = this.scale / this.dpr; return { x: (p.x - this.mx - cam.fx) * k, y: (p.y - this.my + cam.fy) * k }; }
  toArt(cam, x, y) { const k = this.scale / this.dpr; return { x: x / k + this.mx + cam.fx, y: y / k + this.my - cam.fy }; }

  shadowView(env, cx, cz, R) {
    const s = env.sun, up0 = [0, 1, 0]; let r = [up0[1] * s[2] - up0[2] * s[1], up0[2] * s[0] - up0[0] * s[2], up0[0] * s[1] - up0[1] * s[0]]; const l = Math.hypot(...r); r = r.map((v) => v / l); const u = [s[1] * r[2] - s[2] * r[1], s[2] * r[0] - s[0] * r[2], s[0] * r[1] - s[1] * r[0]];
    const texel = (2 * R) / SHADOW, dot = (a) => a[0] * cx + a[2] * cz, ox = Math.round(dot(r) / texel) * texel, oy = Math.round(dot(u) / texel) * texel, oz = -(s[0] * cx + s[2] * cz), D = 60;
    return new Float32Array([r[0] / R, u[0] / R, -s[0] / D, 0, r[1] / R, u[1] / R, -s[1] / D, 0, r[2] / R, u[2] / R, -s[2] / D, 0, -ox / R, -oy / R, -oz / D, 1]);
  }
  drawSolids(batches, prog) { const gl = this.gl; for (const b of batches) { if (!b.n) continue; const m = b.model; gl.bindVertexArray(m.vao); if (b.dirty || m.last !== b) { gl.bindBuffer(gl.ARRAY_BUFFER, m.ib); const bytes = b.f.subarray(0, b.n * INST); if (m.cap < b.n) { gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW); m.cap = b.n; } else gl.bufferSubData(gl.ARRAY_BUFFER, 0, bytes); b.dirty = false; m.last = b; } gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, b.n); } }
  loadBodies(body) { const gl = this.gl; for (const p of PRIMS) { const l = body.lists[p], v = this.prims[p]; if (!l.n) continue; gl.bindBuffer(gl.ARRAY_BUFFER, v.ib); const d = l.u.subarray(0, l.n * 56); if (v.cap < l.n) { gl.bufferData(gl.ARRAY_BUFFER, l.u, gl.DYNAMIC_DRAW); v.cap = l.cap; } else gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); } }
  drawBodies(body) { const gl = this.gl; for (const p of PRIMS) { const l = body.lists[p]; if (!l.n) continue; gl.bindVertexArray(this.prims[p].vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, this.prims[p].n, l.n); } }

  /** scene: { cam, env, batches, body, lights: [{ x, y, z, r, color: [r, g, b], k }], fx: { data, n, tex } or null, ground, shore, mapN, focus: { x, z, r }, ring, claim, grid } */
  draw(scene, dt = 0, T = this.view, { bare = false, outline = 1 } = {}) {
    const gl = this.gl, { cam, env, body } = scene, P = this.P; if (gl.isContextLost()) return; this.time += dt; const time = this.time;
    const world = { u_time: time, u_wind: env.wind, u_crop: env.crop }, focus = scene.focus ?? { x: cam.x, z: cam.z, r: clamp(Math.max(cam.hw * 1.1, cam.hh * 2.1), 9, 36) }, shvp = this.shadowView(env, focus.x, focus.z, Math.ceil(focus.r / 3) * 3);
    if (body) this.loadBodies(body);
    // 1. shadows
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shBuf); gl.viewport(0, 0, SHADOW, SHADOW); gl.clear(gl.DEPTH_BUFFER_BIT);
    P.solidShadow.use({ ...world, u_vp: shvp }); this.drawSolids(scene.batches.filter((b) => !b.flat)); if (body) { gl.disable(gl.CULL_FACE); P.partShadow.use({ ...world, u_vp: shvp }); this.drawBodies(body); }
    // 2. surfaces
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.geo); gl.viewport(0, 0, T.w, T.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE);
    const look = { ...world, u_vp: cam.vp, u_night: env.night, u_snow: env.snow, u_wet: env.wet, u_grass: env.grass, u_grass2: env.grass2, u_dirt: env.dirt, u_rock: env.rock, u_sand: env.sand, u_leafTint: env.leafTint, u_leafMix: env.leafMix, u_season: env.season, u_ground: scene.ground ?? this.blank, u_mapN: scene.mapN ?? 1 };
    P.solid.use(look); this.drawSolids(scene.batches); if (body) { gl.disable(gl.CULL_FACE); P.part.use(look); this.drawBodies(body); }
    // 3. light
    const L = scene.lights ?? [], n = Math.min(40, L.length); for (let i = 0; i < n; i++) { const l = L[i]; this.lp.set([l.x, l.y, l.z, l.r], i * 4); this.lc.set([l.color[0], l.color[1], l.color[2], l.k], i * 4); }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindFramebuffer(gl.FRAMEBUFFER, T.light); gl.bindVertexArray(this.empty); const ring = scene.ring;
    P.light.use({ u_col: T.col, u_nor: T.nor, u_dep: T.dep, u_shore: scene.shore ?? this.blank, u_sh: this.shTex, u_shvp: shvp, u_pos: cam.pos, u_right: cam.right, u_up: cam.up, u_fwd: cam.fwd, u_half: [cam.hw, cam.hh], u_res: [T.w, T.h], u_depth: DEPTH, u_time: time, u_ppu: cam.ppu, u_sun: env.sun, u_sunCol: env.sunCol, u_skyCol: env.skyCol, u_groundCol: env.groundCol, u_bg1: env.bg1, u_bg2: env.bg2, u_cloud: env.cloud, u_water: env.water, u_deep: env.deep, u_night: env.night, u_cloudy: env.cloudy, u_waterY: -0.22, u_mapN: scene.mapN ?? 1, u_hasWater: scene.shore ? 1 : 0, u_freeze: env.freeze, u_void: env.void ? 1 : 0, u_outline: outline, u_island: 24, u_lights: n, u_lp: this.lp, u_lc: this.lc, u_ring: ring ? [ring.x, 0, ring.z, ring.r] : [0, 0, 0, 0], u_ringCol: ring?.color ?? [1, 1, 1], u_claim: scene.claim ?? 0, u_grid: scene.grid ? 1 : 0, u_bare: bare ? 1 : 0 });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // 4. effects
    if (scene.fx?.n) { gl.bindFramebuffer(gl.FRAMEBUFFER, T.over); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); P.fx.use({ u_vp: cam.vp, u_res: [T.w, T.h], u_depth: DEPTH, u_fx: scene.fx.tex }); gl.bindVertexArray(this.fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf); gl.bufferData(gl.ARRAY_BUFFER, scene.fx.data.subarray(0, scene.fx.n * 16), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, scene.fx.n); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); }
    // 5. glow
    if (this.glow && !bare) this.spill(T);
  }
  /** A second, smaller picture shown over the first: a rectangle of the canvas in device pixels. was: the one it replaces. */
  window(x, y, W, H, scale, was = null) { const even = (n) => n + (n % 2), w = even(Math.ceil(W / scale) + 4), h = even(Math.ceil(H / scale) + 4); let T = was?.T; if (!T || T.w !== w || T.h !== h) { T?.free(); T = this.targets(w, h); } return { x, y, W, H, scale, T, w, h, mx: (w - W / scale) / 2, my: (h - H / scale) / 2 }; }
  /** Put a picture on the canvas, scaled up, with weather in front. */
  present(cam, env, { flash = 0, fade = 0 } = {}, V = { x: 0, y: 0, W: this.outW, H: this.outH, scale: this.scale, T: this.view, mx: this.mx, my: this.my }) {
    const gl = this.gl, T = V.T; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(V.x, this.outH - V.y - V.H, V.W, V.H); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.empty);
    const u = cam.x * cam.right[0] + cam.z * cam.right[2], v = cam.x * cam.up[0] + cam.z * cam.up[2];
    this.P.final.use({ u_img: T.lit, u_soft: T.soft, u_glow: this.glow ? 0.34 + 0.56 * env.night : 0, u_res: [T.w, T.h], u_frac: [V.mx + cam.fx, V.my + cam.fy], u_out: [V.W, V.H], u_scale: V.scale, u_time: this.time % 1000, u_rain: env.rain, u_snowing: env.snowing, u_fog: env.fog, u_fogCol: env.cloud, u_flash: flash, u_fade: fade, u_night: env.night, u_vig: 0.55, u_scroll: [Math.round((u * cam.ppu) % 7600), Math.round((v * cam.ppu) % 7600)] }); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** A small picture of a model or a body for the interface: a canvas with a clear background. draw(body) or batch model. */
  portrait({ model = null, body = null, w = 72, h = 72, ppu = 20, at = [0, 0.5, 0], yaw = Math.PI / 4, env, batchOpts = {} }) {
    const gl = this.gl, T = this.targets(w, h), cam = new Camera(); cam.w = w; cam.h = h; cam.yaw = cam.wantYaw = yaw; cam.zoom = cam.wantZoom = ppu * Math.SQRT2; cam.x = cam.tx = at[0]; cam.y = at[1]; cam.z = cam.tz = at[2]; cam.update(0);
    const batches = []; if (model) { const b = new Batch(model); b.add(0, 0, 0, 0, batchOpts); batches.push(b); } this.draw({ cam, env: { ...env, bg1: [0, 0, 0], bg2: [0, 0, 0] }, batches, body, lights: [], focus: { x: 0, z: 0, r: 6 } }, 0, T, { bare: true });
    const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, T.light); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); T.free(); if (model) model.last = null;
    const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"), im = g.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); g.putImageData(im, 0, 0); return c;
  }
}
export { Body };
