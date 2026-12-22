// The view: orthographic, 30 degrees down, so a tile is a 2:1 diamond and its edges are clean pixel steps. Zoom is the diamond's width
// in art pixels. The camera moves smoothly but the picture is drawn on a whole-pixel grid, and the leftover fraction is given back
// when the picture is scaled up, so panning is smooth and nothing shimmers.

import { clamp, lerp } from "../core/util.js";

export const ZOOMS = [14, 20, 28, 36, 48, 64, 84];
export const PITCH = Math.PI / 6, DEPTH = 90;

export class Camera {
  constructor() { this.x = 0; this.y = 0; this.z = 0; this.yaw = Math.PI / 4; this.wantYaw = this.yaw; this.zoom = 28; this.wantZoom = 28; this.tx = 0; this.tz = 0; this.shake = 0; this.w = 640; this.h = 360; this.bounds = 26; this.update(1); }
  get ppu() { return this.zoom / Math.SQRT2; }
  update(dt) {
    const k = 1 - Math.exp(-dt * 12); this.x = lerp(this.x, this.tx, k); this.z = lerp(this.z, this.tz, k); this.zoom = Math.abs(this.zoom - this.wantZoom) < 0.05 ? this.wantZoom : lerp(this.zoom, this.wantZoom, k);
    this.yaw = Math.abs(this.yaw - this.wantYaw) < 0.002 ? this.wantYaw : lerp(this.yaw, this.wantYaw, 1 - Math.exp(-dt * 9)); this.shake = Math.max(0, this.shake - dt * 14);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), sp = Math.sin(PITCH), cp = Math.cos(PITCH);
    this.right = [c, 0, -s]; this.up = [-s * sp, cp, -c * sp]; this.fwd = [-s * cp, -sp, -c * cp];
    const P = this.ppu, dot = (a) => this.x * a[0] + this.y * a[1] + this.z * a[2], u = dot(this.right) * P, v = dot(this.up) * P + (this.shake > 0 ? Math.sin(performance.now() * 0.09) * this.shake : 0), ru = Math.round(u), rv = Math.round(v);
    this.fx = u - ru; this.fy = v - rv; const d = dot(this.fwd);
    this.pos = [0, 1, 2].map((i) => (ru / P) * this.right[i] + (rv / P) * this.up[i] + d * this.fwd[i]);
    this.hw = this.w / 2 / P; this.hh = this.h / 2 / P;
    const { right: r, up: q, fwd: f, pos: o } = this, dd = (a) => -(a[0] * o[0] + a[1] * o[1] + a[2] * o[2]);
    this.vp = new Float32Array([r[0] / this.hw, q[0] / this.hh, f[0] / DEPTH, 0, r[1] / this.hw, q[1] / this.hh, f[1] / DEPTH, 0, r[2] / this.hw, q[2] / this.hh, f[2] / DEPTH, 0, dd(r) / this.hw, dd(q) / this.hh, dd(f) / DEPTH, 1]);
  }
  /** World point to art pixels (top-left origin). */
  project(x, y, z) { const o = this.pos, dx = x - o[0], dy = y - o[1], dz = z - o[2], P = this.ppu, r = this.right, q = this.up; return { x: this.w / 2 + (dx * r[0] + dy * r[1] + dz * r[2]) * P, y: this.h / 2 - (dx * q[0] + dy * q[1] + dz * q[2]) * P }; }
  /** Art pixel to the ground at height y. */
  ground(px, py, y = 0) {
    const a = (px - this.w / 2) / this.ppu, b = (this.h / 2 - py) / this.ppu, o = [0, 1, 2].map((i) => this.pos[i] + this.right[i] * a + this.up[i] * b), t = (y - o[1]) / this.fwd[1];
    return { x: o[0] + this.fwd[0] * t, z: o[2] + this.fwd[2] * t };
  }
  pan(dx, dy) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), P = this.ppu, fy = dy / Math.sin(PITCH); this.move(-(dx * c + fy * s) / P, -(-dx * s + fy * c) / P); }
  move(dx, dz) { this.tx = clamp(this.tx + dx, -this.bounds, this.bounds); this.tz = clamp(this.tz + dz, -this.bounds, this.bounds); }
  look(x, z, now = false) { this.tx = clamp(x, -this.bounds, this.bounds); this.tz = clamp(z, -this.bounds, this.bounds); if (now) { this.x = this.tx; this.z = this.tz; } }
  zoomBy(n, at = null) {
    const i = ZOOMS.reduce((b, z, j) => (Math.abs(z - this.wantZoom) < Math.abs(ZOOMS[b] - this.wantZoom) ? j : b), 0), next = ZOOMS[clamp(i + n, 0, ZOOMS.length - 1)]; if (next === this.wantZoom) return;
    if (at) { const g = this.ground(at.x, at.y), k = 1 - this.wantZoom / next; this.look(this.tx + (g.x - this.tx) * k, this.tz + (g.z - this.tz) * k); } this.wantZoom = next;
  }
  /** Quarter turns; 1 is clockwise on the screen. */
  turn(n) { this.wantYaw += (n * Math.PI) / 2; }
  /** Two fingers turning the view: it follows them from where it was, and settles on a quarter turn when they lift. */
  twist(from, by) { this.wantYaw = from + by; }
  settle(from) { const q = (this.wantYaw - from) / (Math.PI / 2); this.wantYaw = from + (Math.sign(q) * Math.floor(Math.abs(q) + 0.72) * Math.PI) / 2; }
}
