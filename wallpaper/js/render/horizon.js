// Small raster layers between sky, distant ridge and foreground. Only the battle clock moves them;
// smoke, spray and sparks are a fixed set of repeating trajectories, never a particle emitter.
import { hex, mix, clamp } from '../../../src/core/index.js';
const C = hex;
export function horizonPen(back) {
  const {buf, fw, hy} = back;
  function dot(x, y, color, alpha = 1) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= fw || y >= hy || alpha <= 0) return;
    const i = y * fw + x; buf[i] = alpha >= 1 ? color : mix(buf[i], color, alpha);
  }
  function oval(x, y, rx, ry, c, a = 1) {
    for (let dy = -Math.floor(ry); dy <= ry; dy++) {
      const w = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2)));
      for (let dx = -w; dx <= w; dx++) dot(x + dx, y + dy, c, a);
    }
  }
  return {dot, oval};
}

export function landmark(p, kind, x, base, t, haze, daylight) {
  const {dot, oval} = p, far = c => mix(C(c), haze, 0.22), wall = far('#443e57'), shade = far('#27283e'), pale = far('#cfbeb0');
  const h = kind === 'eye' ? 43 : 34, y = base - h;
  for (let j = 0; j <= h + 3; j++) {
    const r = 3 + Math.floor(3.8 * (j / h) ** 2);
    for (let dx = -r; dx <= r; dx++) {
      let col = kind === 'light' ? (Math.floor(j / 7) % 2 ? far('#a45f59') : pale) : wall;
      if (dx >= r / 3) col = mix(col, shade, 0.55);
      if (dx === 0 && (j % 12 === 6 || j % 12 === 7)) col = kind === 'light' ? shade : C('#eeb589');
      dot(x + dx, y + j, col);
    }
  }
  if (kind === 'eye') {
    for (let j = 0; j < 12; j++) for (const s of [-1, 1]) oval(x + s * (4 + j * 0.35), y - j, 2.7 - j * 0.18, 1.2, shade);
    const cy = y - 7; oval(x, cy, 8, 4, C('#b14b43')); oval(x, cy, 6, 2.8, C('#ffc365')); oval(x + Math.sin(t * 0.7) * 2, cy, 1.1, 2.6, C('#492245'));
  } else if (kind === 'light') {
    const beam = Math.sin(t * 0.57) * 50;
    for (let i = 1; i <= Math.abs(beam); i++) for (let j = -i / 8 | 0; j <= i / 8; j++) dot(x + Math.sign(beam) * i, y - 4 + j, C('#fff5ac'), (1 - i / 52) * (0.44 - 0.25 * daylight));
    oval(x, y, 6, 1.5, shade); oval(x, y - 4, 3.5, 2.6, C('#ffdf90'));
    for (let j = 0; j < 5; j++) for (let i = j - 5; i <= 5 - j; i++) dot(x + i, y - 7 - j, wall);
  } else {
    oval(x, y, 7, 2, shade);
    const cy = y - 9 + Math.sin(t * 1.4) * 2;
    for (let j = -7; j <= 7; j++) { const r = (7 - Math.abs(j)) * 0.56; for (let i = -r | 0; i <= r; i++) dot(x + i, cy + j, C(i < 0 ? '#cdfbff' : '#937cf9')); }
    for (let k = 0; k < 26; k++) { const a = k * Math.PI / 13; dot(x + Math.cos(a) * 9, cy + Math.sin(a) * 2 + Math.cos(a) * Math.sin(t) * 3, C('#d0b0fe'), 0.7); }
  }
}

export function eruption(p, x, y, t, phase) {
  const cycle = (t + phase) % 19, power = clamp(Math.min(cycle / 1.6, (8 - cycle) / 2)), {oval, dot} = p;
  for (let i = 0; i < 9; i++) {
    const u = (i / 9 + t * 0.22) % 1, r = 2 + u * (4 + power * 6);
    oval(x + u*u*15 + Math.sin(i + u*5)*2, y - u*(17 + 23*power), r, r*0.76, C('#594358'), (1-u)*0.58);
  }
  oval(x, y, 7, 1.5, C('#ffb55c'), 0.55 + power*0.45);
  for (let i = 0; i < 24 && power > 0; i++) {
    const u = (t * (0.65 + (i%3)*0.09) + i*0.618) % 1;
    const dx = Math.sin(i*17) * u * (8 + power*19), dy = -4*u*(1-u)*(11 + (i%7)*3)*power + u*u*9;
    dot(x+dx, y+dy, C('#ff8036'), power); dot(x+dx, y+dy+1, C('#ffdc82'), power*(1-u));
  }
  for (let j = 0; j < 26; j++) dot(x + 5 + j*0.92 + Math.sin(j*0.65)*1.6, y+j, C('#ff813d'), power*(1-j/30));
}

export function cyclone(p, w, hy, t, strength, sky) {
  if (strength < 0.025) return;
  // An oblique view of a broad revolving storm: curved rain bands break around an open eye.
  const cx = w*(0.55 + 0.18*Math.sin(t*0.045)), cy = hy*0.44, r = Math.min(65,w*0.19), {oval} = p;
  const shadow = mix(sky,C('#28334d'),0.65), rim = mix(sky,C('#bec7d0'),0.57);
  for (let arm = 0; arm < 3; arm++) for (let i = 38; i >= 0; i--) {
    const u = i/38, a = t*0.48 + arm*Math.PI*2/3 + 4.8*u, d = (0.14+u*0.86)*r;
    const x = cx + Math.cos(a)*d, y = cy + Math.sin(a)*d*0.31 + u*6;
    oval(x,y,3+u*6,2+u*3,shadow,strength*(0.6-u*0.28));
    oval(x-1,y-2,2+u*4,1+u*2,rim,strength*(0.65-u*0.32));
  }
}

/**
 * Smoke from fires burning beyond the hills, for the war in the distance: two or three leaning pillars and the glow at
 * their feet. Painted before the ranges, so only what rises above the skyline shows. Like everything here it is a fixed
 * set of repeating trajectories moved by the clock: there is nothing to grow.
 */
export function warSmoke(p, w, hy, seed, t, wind, haze, night) {
  const {oval} = p, soot = C('#35303c'), glow = C('#f2701d'), lean = clamp(wind / 60, -1, 1), n = 2 + ((seed >>> 3) & 1);
  for (let k = 0; k < n; k++) {
    const u0 = (((seed >>> (k * 5)) & 31) / 31), x = w * ((k + 0.25 + u0 * 0.5) / n), tall = hy * (0.42 + 0.2 * (((seed >>> (k * 3 + 2)) & 7) / 7)), y0 = hy - 5;
    oval(x, y0 - 4, 15, 8, glow, (0.16 + 0.2 * night) * (0.85 + 0.15 * Math.sin(t * 2.3 + k * 2)));
    for (let i = 0; i < 16; i++) {
      const u = (i / 16 + t * 0.03 + k * 0.37) % 1, r = 2.5 + u * 6.5;
      const dx = lean * u * u * 46 + Math.sin(t * 0.35 + i * 1.7 + k) * 2.5 * u;
      oval(x + dx, y0 - u * tall, r, r * 0.8, mix(soot, haze, 0.38 + 0.42 * u), Math.pow(1 - u, 1.2) * 0.4 * Math.min(1, u / 0.08));
    }
  }
}
