// Creatures this wallpaper draws itself, for the shapes neither the rig nor the pixelfx critters cover: a stone golem,
// a fire drake and an elder treant. Drawn with the pixelfx Painter in local space (facing right, feet at 0, 0), from a handful of
// numbers the battle provides: f.age (seconds alive), f.anim = { wind (0..1 drawing back), strike (1 at the blow,
// falling to 0), hurt (0..1) }.

import { hex, PAL } from "../../../src/core/index.js";
import { INK, ramp4 } from "./costume.js";
import { inkOutline } from "./sprite.js";

const u = (c) => hex(c) >>> 0;
const STONE = ramp4("#8c8a96"), STONE_D = ramp4("#5e5c6c"), MOSS = [u("#7cc048"), u("#4f9a3a"), u("#357530")], CORE = u("#62e8ff");
const SCALE = ramp4("#c8402a"), SCALE_D = ramp4("#8a2a26"), BELLY = ramp4("#f0c88a"), WING = ramp4("#7a2434"), HORN = ramp4("#e8dcc8");

// a faceted boulder: lit top-left, dark underneath
function boulder(g, cx, cy, rx, ry, R) {
  g.ellipse(cx, cy, rx, ry, (d, a) => {
    const lx = Math.cos(a) * d, ly = Math.sin(a) * d, k = -lx * 0.5 - ly * 0.8;
    return k > 0.45 ? R[0] : k > -0.1 ? R[1] : k > -0.55 ? R[2] : R[3];
  });
}

function golem(g, f) {
  const A = f.anim ?? {}, bob = Math.round(Math.sin(f.age * 2.1) * 1.2), wind = A.wind ?? 0, strike = A.strike ?? 0, hurt = A.hurt ?? 0;
  const lean = Math.round(strike * 4 - wind * 3 - hurt * 4);
  // the far arm hangs behind
  boulder(g, -15 + lean * 0.3, -24 + bob, 5, 8, STONE_D);
  boulder(g, -17 + lean * 0.3, -11 + bob, 6, 6, STONE_D);
  // legs
  g.rect(-12, -13, 10, 13, STONE_D[1]); g.rect(-12, -13, 3, 13, STONE_D[0]); g.rect(-5, -13, 3, 13, STONE_D[3]);
  g.rect(3, -13, 10, 13, STONE[1]); g.rect(3, -13, 3, 13, STONE[0]); g.rect(10, -13, 3, 13, STONE[3]);
  g.rect(-13, -3, 12, 3, STONE_D[2]); g.rect(2, -3, 13, 3, STONE[2]);
  // the trunk: one great rock, a smaller one for the hips
  boulder(g, 0 + lean * 0.3, -17 + bob, 12, 6, STONE_D);
  boulder(g, 1 + lean, -32 + bob, 17, 14, STONE);
  // moss on its shoulders, cracks, and the rune that drives it
  for (const [x, y] of [[-11, -43], [-9, -44], [-7, -45], [-12, -41], [-5, -45], [-2, -46], [7, -45]]) g.px(x + lean, y + bob, MOSS[(x + 40) % 3]);
  g.line(-6 + lean, -40 + bob, -3 + lean, -33 + bob, STONE[3]); g.line(-3 + lean, -33 + bob, -7 + lean, -27 + bob, STONE[3]);
  const cx = 6 + lean, cy = -31 + bob, pulse = 0.55 + 0.25 * Math.sin(f.age * 4) + strike * 0.4;
  g.px(cx, cy - 2, CORE); g.px(cx - 1, cy - 1, CORE); g.px(cx + 1, cy - 1, CORE); g.px(cx, cy, 0xffffffff); g.px(cx - 1, cy + 1, CORE); g.px(cx + 1, cy + 1, CORE); g.px(cx, cy + 2, CORE);
  g.glow(cx + 0.5, cy + 0.5, 11, CORE, pulse * 0.6);
  // the head: a block sunk between the shoulders, two lit eyes
  const hx = 7 + lean * 1.3, hy = -49 + bob + Math.round(hurt * 2);
  g.rect(hx - 5, hy, 11, 8, STONE[1]); g.rect(hx - 5, hy, 11, 2, STONE[0]); g.rect(hx + 3, hy + 2, 3, 6, STONE[2]); g.rect(hx - 5, hy + 6, 11, 2, STONE[3]);
  g.px(hx, hy + 4, CORE); g.px(hx + 1, hy + 4, 0xffffffff); g.px(hx + 4, hy + 4, CORE); g.px(hx + 5, hy + 4, 0xffffffff);
  g.glow(hx + 3, hy + 4.5, 6, CORE, 0.5);
  // the near arm: hangs, draws back over the shoulder, comes down like a pile driver
  const sx = 13 + lean, sy = -38 + bob;
  const ang = 1.25 + wind * -3.3 + strike * -0.85 + Math.sin(f.age * 2.1) * 0.05, len = 19;
  const ex = sx + Math.cos(ang) * 9, ey = sy + Math.sin(ang) * 9, fx = sx + Math.cos(ang) * len, fy = Math.min(-7, sy + Math.sin(ang) * len);
  boulder(g, sx, sy, 6, 6, STONE);
  boulder(g, ex, ey, 5, 5, STONE);
  boulder(g, fx, fy, 8, 7.5, STONE);
  g.px(fx - 3, fy - 4, MOSS[0]); g.px(fx - 2, fy - 5, MOSS[1]);
  g.line(fx + 1, fy - 2, fx + 3, fy + 3, STONE[3]);
}

function drake(g, f) {
  const A = f.anim ?? {}, t = f.age, bob = Math.round(Math.sin(t * 3) * 1), wind = A.wind ?? 0, strike = A.strike ?? 0, hurt = A.hurt ?? 0;
  const flap = Math.sin(t * 5.2), reach = strike * 9 - wind * 6 - hurt * 5;
  // tail: a tapering curve that wags, with a spade on the end
  let px = -15, py = -14 + bob;
  for (let i = 1; i <= 10; i++) {
    const k = i / 10, x = -15 - k * 22, y = -14 + bob + Math.sin(k * 2.6 + t * 2.4) * 4 * k + k * k * 6, r = 4 - k * 3.2;
    g.beam(px, py, x, y, Math.max(1.4, r * 2), i % 2 ? SCALE[1] : SCALE[2]);
    px = x; py = y;
  }
  g.tri(px - 5, py - 1, px + 1, py - 4, px + 1, py + 3, HORN[1]);
  // the far wing, then the body, then the near wing over it
  const wing = (sx, sy, k, R) => {
    const tipx = sx - 14 * k, tipy = sy - 16 * k - flap * 7 * k, midx = sx - 26 * k, midy = sy - 2 * k - flap * 10 * k, lowx = sx - 15 * k, lowy = sy + 9 * k - flap * 4;
    g.poly([[sx, sy], [tipx, tipy], [midx, midy], [lowx, lowy], [sx - 4, sy + 6]], (x, y) => (y < sy - 6 * k ? R[1] : y < sy + 2 ? R[2] : R[3]));
    g.line(sx, sy, tipx, tipy, HORN[2]); g.line(sx, sy, midx, midy, HORN[2]); g.line(sx, sy, lowx, lowy, HORN[2]);
    g.px(tipx, tipy, HORN[0]);
  };
  wing(-6, -24 + bob, 0.8, SCALE_D);
  // hind and fore legs
  g.rect(-13, -9, 7, 9, SCALE_D[1]); g.rect(-13, -9, 2, 9, SCALE_D[0]); g.rect(-14, -2, 10, 2, SCALE_D[2]);
  g.rect(5, -8, 6, 8, SCALE[1]); g.rect(5, -8, 2, 8, SCALE[0]); g.rect(4, -2, 10, 2, SCALE[2]);
  g.px(-5, -1, HORN[0]); g.px(13, -1, HORN[0]);
  // body and belly
  g.ellipse(-3, -17 + bob, 15, 10, (d, a) => { const k = -Math.cos(a) * d * 0.45 - Math.sin(a) * d * 0.85; return k > 0.4 ? SCALE[0] : k > -0.1 ? SCALE[1] : k > -0.55 ? SCALE[2] : SCALE[3]; });
  g.ellipse(-1, -11 + bob, 11, 4.5, (d, a) => (Math.sin(a) < -0.2 ? 0 : (Math.round(Math.cos(a) * d * 11) + 20) % 3 === 0 ? BELLY[2] : BELLY[1]));
  for (let i = 0; i < 6; i++) { const x = -13 + i * 4.4, y = -26 + bob + Math.abs(i - 2.5) * 1.3; g.tri(x - 1.5, y + 2, x + 1.5, y + 2, x, y - 2.5, HORN[1]); }
  // the neck: an S from the shoulders up to the head
  const hx = 21 + reach, hy = -33 + bob + wind * 3 + strike * 3;
  let nx = 9, ny = -21 + bob;
  for (let i = 1; i <= 7; i++) {
    const k = i / 7, x = 9 + (hx - 4 - 9) * k + Math.sin(k * Math.PI) * -3, y = -21 + bob + (hy + 2 - (-21 + bob)) * k;
    g.beam(nx, ny, x, y, 7.5 - k * 2, k < 0.5 ? SCALE[1] : SCALE[0]);
    g.px(x + 2, y + 2, BELLY[1]);
    nx = x; ny = y;
  }
  // the head: a wedge of skull, a snout, a jaw that drops when it strikes or breathes
  const jaw = Math.round(1 + strike * 4 + (A.breath ?? 0) * 4);
  g.ellipse(hx - 1, hy, 6, 5, (d, a) => (Math.sin(a) < -0.3 ? SCALE[0] : Math.cos(a) < -0.5 ? SCALE[2] : SCALE[1]));
  g.rect(hx + 2, hy - 2, 8, 4, SCALE[1]); g.rect(hx + 2, hy - 3, 7, 1, SCALE[0]); g.px(hx + 9, hy - 2, SCALE[2]);
  g.rect(hx + 1, hy + 2 + jaw - 1, 7, 2, SCALE_D[1]); g.px(hx + 7, hy + 2 + jaw - 2, HORN[0]); g.px(hx + 4, hy + 2 + jaw - 2, HORN[0]);
  g.px(hx + 8, hy + 2, HORN[0]); g.px(hx + 5, hy + 2, HORN[0]);
  if (jaw > 2) g.rect(hx + 2, hy + 2, 5, jaw - 1, u("#3a0a14"));
  g.px(hx + 1, hy - 2, u("#ffe27a")); g.px(hx + 2, hy - 2, INK);
  g.glow(hx + 1.5, hy - 1.5, 5, u("#ffae35"), 0.5);
  g.line(hx - 4, hy - 4, hx - 9, hy - 8, HORN[1]); g.line(hx - 5, hy - 2, hx - 11, hy - 4, HORN[2]);
  g.px(hx + 9, hy - 4, u("#5a5468"));
  wing(-2, -25 + bob, 1, WING);
}

const BARK = ramp4("#7a5434"), BARK_D = ramp4("#523824"), LEAF = ramp4("#4f9a3a"), LEAF_D = ramp4("#2f6b30"), SAP = u("#eaff5a"), HOLLOW = u("#1c120c");
const FRUIT = [u("#e0402a"), u("#ffb03a")];

// a clump of leaves: lit from the top left, dappled, dark underneath
function leaves(g, cx, cy, rx, ry, R, seed) {
  g.ellipse(cx, cy, rx, ry, (d, a) => {
    const lx = Math.cos(a) * d, ly = Math.sin(a) * d, k = -lx * 0.45 - ly * 0.85;
    const i = k > 0.4 ? 0 : k > -0.1 ? 1 : k > -0.55 ? 2 : 3;
    const dapple = ((Math.round(lx * rx) * 7 + Math.round(ly * ry) * 13 + seed) & 7) === 0;
    return R[dapple ? Math.min(3, i + 1) : i];
  });
}

function treant(g, f) {
  const A = f.anim ?? {}, t = f.age, wind = A.wind ?? 0, strike = A.strike ?? 0, hurt = A.hurt ?? 0;
  const sway = Math.sin(t * 1.7), rustle = Math.round(Math.sin(t * 3.1 + 1)), lean = strike * 5 - wind * 3 - hurt * 4;
  // the roots never move: the higher up the trunk, the further the lean carries it
  const L = (y) => Math.round((lean * -y) / 48);
  const bark = (R) => (x, y) => { const k = x - L(y); return k < -5 ? R[0] : k < 3 ? R[1] : k < 7 ? R[2] : R[3]; };
  // the far bough hangs behind the trunk, a tuft of leaves on its fingers
  const fsx = -6 + L(-42), fhx = -18 + L(-22) * 0.5, fhy = -22 + rustle;
  g.beam(fsx, -42, -15 + L(-34), -34, 5, BARK_D[1]); g.beam(-15 + L(-34), -34, fhx, fhy, 4, BARK_D[2]);
  g.line(fhx, fhy, fhx - 3, fhy + 4, BARK_D[2]); g.line(fhx, fhy, fhx + 2, fhy + 5, BARK_D[3]);
  leaves(g, fhx - 2, fhy - 3, 5, 3.5, LEAF_D, 1);
  // roots: splayed toes that grip the ground
  g.poly([[-8, -15], [-1, -15], [-8, -1], [-21, -1], [-21, -3]], (x, y) => (y > -3 ? BARK_D[3] : x < -13 ? BARK_D[1] : BARK_D[2]));
  g.poly([[1, -15], [8, -15], [22, -3], [22, -1], [8, -1]], (x, y) => (y > -3 ? BARK[3] : x > 14 ? BARK[2] : BARK[1]));
  g.rect(-5, -9, 10, 8, BARK_D[2]); g.rect(-5, -3, 10, 2, BARK_D[3]);
  g.px(-17, -3, MOSS[1]); g.px(-16, -4, MOSS[0]); g.px(-15, -4, MOSS[2]); g.px(16, -4, MOSS[1]); g.px(18, -3, MOSS[0]);
  // the trunk: waisted, lit down one side, grooved
  g.poly([[-10, -9], [10, -9], [7 + L(-28), -28], [9 + L(-49), -49], [-9 + L(-49), -49], [-7 + L(-28), -28]], bark(BARK));
  g.line(-3 + L(-13), -13, -4 + L(-27), -27, BARK[3]); g.line(5 + L(-11), -11, 4 + L(-24), -24, BARK[3]); g.line(-6 + L(-44), -44, -5 + L(-47), -47, BARK[3]);
  g.px(-5 + L(-20), -20, BARK[0]); g.px(-4 + L(-21), -21, BARK[0]); g.px(6 + L(-30), -30, MOSS[2]);
  // the face: heavy brows, two eyes of sap-light, a hollow for a mouth that gapes when it strikes or breathes
  const fx0 = 2 + L(-37), jaw = 2 + Math.round(strike * 2 + (A.breath ?? 0) * 2);
  g.line(fx0 - 6, -42, fx0 - 2, -40, BARK[3]); g.line(fx0 + 6, -42, fx0 + 2, -40, BARK[3]);
  if (hurt > 0.5) { g.rect(fx0 - 5, -38, 3, 1, HOLLOW); g.rect(fx0 + 3, -38, 3, 1, HOLLOW); }
  else {
    g.rect(fx0 - 5, -39, 3, 2, HOLLOW); g.rect(fx0 + 3, -39, 3, 2, HOLLOW);
    g.px(fx0 - 4, -38, SAP); g.px(fx0 - 3, -38, 0xffffffff); g.px(fx0 + 4, -38, SAP); g.px(fx0 + 5, -38, 0xffffffff);
    g.glow(fx0 + 0.5, -37.5, 5, SAP, 0.35 + 0.12 * Math.sin(t * 4) + strike * 0.3);
  }
  g.rect(fx0 - 3, -34, 7, jaw, HOLLOW); g.px(fx0 - 2, -34, BARK[0]); g.px(fx0 + 2, -34, BARK[0]); g.px(fx0, -35 + jaw, BARK[0]);
  // the crown: clumps of leaves that sway one against another, fruit among them
  const cx = L(-56) + Math.round(sway * 2), cx2 = L(-60) + Math.round(sway * 3), dip = Math.round(hurt * 2);
  leaves(g, cx - 13, -51 + dip, 10, 7, LEAF_D, 2);
  leaves(g, cx + 13, -52 + dip - rustle, 10, 7, LEAF_D, 5);
  leaves(g, cx, -50 + dip, 12, 6, LEAF, 3);
  leaves(g, cx2 - 4, -57 + dip, 13, 8, LEAF, 4);
  leaves(g, cx2 + 7, -60 + dip + rustle, 8, 6, LEAF, 6);
  g.px(cx - 14, -52 + dip, FRUIT[0]); g.px(cx - 13, -53 + dip, FRUIT[1]); g.px(cx + 12, -50 + dip, FRUIT[0]); g.px(cx2 + 1, -59 + dip, FRUIT[0]); g.px(cx2 + 2, -60 + dip, FRUIT[1]);
  // the near bough: hangs, is hauled back over the crown, comes down like a felled tree
  const sx = 8 + L(-42), sy = -41, ang = 1.2 + wind * -3.2 + strike * -0.8 + sway * 0.05, len = 22;
  const ex = sx + Math.cos(ang) * 10, ey = sy + Math.sin(ang) * 10, hx = sx + Math.cos(ang) * len, hy = Math.min(-7, sy + Math.sin(ang) * len);
  g.beam(sx, sy, ex, ey, 6, BARK[1]); g.beam(ex, ey, hx, hy, 5, BARK[2]);
  g.ellipse(hx, hy, 5.5, 5, (d, a) => { const k = -Math.cos(a) * d * 0.5 - Math.sin(a) * d * 0.8; return k > 0.4 ? BARK[0] : k > -0.1 ? BARK[1] : k > -0.55 ? BARK[2] : BARK[3]; });
  g.line(hx + 2, hy - 3, hx + 7, hy - 7, BARK[2]); g.line(hx + 3, hy + 1, hx + 8, hy + 3, BARK[3]);
  leaves(g, hx + 6, hy - 8, 4.5, 3.5, LEAF, 7);
}

const BEASTS = { golem, drake, treant };
/** Draw a beast into a scratch frame; the ink line goes on afterwards. */
export function drawBeast(scr, g, f) {
  (BEASTS[f.cls.beast] ?? golem)(g, f);
  inkOutline(scr, INK);
}
void PAL;
