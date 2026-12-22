// A dungeon room as a little diorama: a floating slab with two back walls, dressed from its theme and seed. The party comes in through
// the door on the left, the monsters hold the right.

import { hash, mix, shade } from "../core/util.js";
import { pen } from "./kit.js";
import { torch } from "./props.js";

export function roomModel(reg, theme, { w, d, seed, boss }) {
  const g = pen(seed), W = w + 1, D = d + 1, H = 2.7, X = -W / 2, Z = -D / 2, wall = theme.wall, mat = theme.wallMat, r = (n) => hash(seed, n, 5), organic = mat === "rock" || mat === "bark";
  // the slab, tiled in two tones, ragged underneath
  g.box(0, -0.6, 0, W, 0.6, D, theme.floor, theme.floorMat); for (let i = 0; i < 26; i++) { const s = r(i) > 0.5 ? 2 : 1; g.box(Math.round((r(i + 40) - 0.5) * (W - 3)), 0, Math.round((r(i + 80) - 0.5) * (D - 3)), s, 0.022, s, theme.floor2, theme.floorMat); }
  for (let i = 0; i < 16; i++) { const x = (r(i + 100) - 0.5) * (W - 2), z = (r(i + 120) - 0.5) * (D - 2), s = 1.4 + r(i + 140) * 2; g.hip(x, -0.55, z, s, -(0.8 + r(i + 160) * 2.4), s, shade(wall, -0.2), "rock"); }
  g.box(0, -0.8, 0, W + 0.12, 0.34, D + 0.12, shade(wall, -0.12), "rock");
  // two walls, with a doorway for the party
  const block = (x, z, bw, bd, h = H) => { g.box(x, 0, z, bw, h, bd, wall, mat); g.box(x, h, z, bw + 0.1, 0.16, bd + 0.1, shade(wall, 0.14), organic ? "rock" : "stone"); };
  const zs = [[Z + D / 4 - 0.45, D / 2 - 0.9], [Z + (3 * D) / 4 + 0.45, D / 2 - 0.9]]; for (const [z, len] of zs) block(X - 0.3, z, 0.6, len); g.box(X - 0.3, 2.05, 0, 0.62, H - 2.05, 1.85, wall, mat); g.box(X - 0.3, H, 0, 0.72, 0.16, 1.9, shade(wall, 0.14), "stone");
  g.box(X - 0.9, -0.3, 0, 1.6, 0.3, 1.8, theme.floor2, theme.floorMat); for (const s of [-1, 1]) g.box(X - 0.3, 0, s * 0.98, 0.76, 2.2, 0.24, shade(wall, 0.24), "stone"); g.box(X - 0.3, 2.05, 0, 0.78, 0.26, 2.2, shade(wall, 0.24), "stone"); g.box(X - 0.62, 0, 0, 0.05, 2.05, 1.7, "#0b0812", "plain");
  block(0, Z - 0.3, W + 0.6, 0.6); g.box(X - 0.3, 0, Z - 0.3, 0.9, H + 0.3, 0.9, shade(wall, 0.08), organic ? mat : "stone");
  if (organic) { for (let i = 0; i < 22; i++) { const s = 0.7 + r(i + 200) * 1.3, a = r(i + 220), y = r(i + 240) * 1.7 - 0.3; if (i % 2) g.ball(X + 0.6 + a * (W - 1), y, Z - 0.05, s * 1.2, s, s * 0.7, shade(wall, (r(i + 260) - 0.5) * 0.2), mat); else { const z = Z + a * D; if (Math.abs(z) > 1.7) g.ball(X - 0.05, y, z, s * 0.7, s, s * 1.2, shade(wall, (r(i + 260) - 0.5) * 0.2), mat); } } }
  else { for (let i = 0; i < 5; i++) { const x = X + 1.4 + i * ((W - 2.4) / 4); g.box(x, 0, Z + 0.08, 0.5, H - 0.1, 0.34, shade(wall, 0.1), "stone"); g.box(x, H - 0.4, Z + 0.1, 0.66, 0.2, 0.42, shade(wall, 0.22), "stone"); } for (const z of [Z + 1.3, -Z - 1.3]) g.box(X + 0.08, 0, z, 0.34, H - 0.1, 0.5, shade(wall, 0.1), "stone"); }
  // light on the walls
  for (const x of [X + 2.9, 0.6, -X - 2.6]) g.at(x, 1.1, Z + 0.2, () => torch(g, 0, 0, 0, theme.light)); for (const z of [-2.7, 2.9]) g.at(X + 0.2, 1.1, z, () => torch(g, 0, 0, 0, theme.light));
  // banners or growth in the theme's accent
  for (let i = 0; i < 3; i++) { const x = X + 4.6 + i * 4.2 - (i === 2 ? 0.7 : 0); if (organic) for (let j = 0; j < 4; j++) g.ball(x + (r(i * 9 + j) - 0.5) * 1.4, 0.3 + r(i * 9 + j + 3) * 1.6, Z + 0.26, 0.26, 0.24, 0.16, mix(theme.accent, wall, 0.25), "plain", { glow: 0.35 }); else { g.box(x, 0.7, Z + 0.06, 0.7, 1.45, 0.05, mix(theme.accent, "#1a1030", 0.35), "cloth"); g.box(x, 1.2, Z + 0.1, 0.26, 0.4, 0.04, theme.accent, "plain", { glow: 0.3 }); } }
  // furniture, kept to the back and the near corners so the fight stays clear
  const place = [[X + 1.1, Z + 1.1], [X + 5.4, Z + 0.9], [X + 9.8, Z + 0.9], [-X - 1.2, Z + 1.3], [X + 1, -Z - 1], [X + 1, Z + 3], [-X - 0.9, -Z - 1], [-X - 0.9, Z + 4.2], [X + 6.5, -Z - 0.7]];
  place.forEach(([x, z], i) => { if (r(i + 300) < 0.16) return; const id = theme.props[Math.floor(r(i + 320) * theme.props.length)], made = reg.get("models", id).make(Math.floor(r(i + 340) * 900) + 1), yaw = Math.floor(r(i + 360) * 4) * 90 + (r(i + 370) - 0.5) * 30, a = (yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), turn = ([px, py, pz]) => [px * c + pz * s + x, py, -px * s + pz * c + z]; for (const p of made.parts) g.parts.push({ ...p, at: turn(p.at), r: (p.r ?? 0) + yaw }); for (const m of made.marks) g.marks.push({ ...m, at: turn(m.at) }); });
  if (theme.lava) for (const [x, z, a, b] of [[0, -Z - 0.05, W, 0.7], [-X - 0.05, 0, 0.7, D]]) { g.box(x, -0.2, z, a, 0.215, b, "#ff7a2e", "lava"); g.light(x, 0.5, z, "#ff7a2e", 5, 0.9); }
  if (theme.water) { for (const [x, z, a, b] of [[0, -Z - 0.05, W, 0.8], [-X - 0.05, 0, 0.8, D]]) { g.box(x, -0.2, z, a, 0.215, b, "#2a86ad", "water", { glow: 0.08 }); g.light(x, 0.6, z, "#4ad0e8", 5, 0.8); } for (let i = 0; i < 6; i++) { const s = 0.8 + r(i + 500) * 1.5; g.cyl((r(i + 510) - 0.5) * (W - 3), 0.024, (r(i + 520) - 0.5) * (D - 3), s, 0.012, s * 0.7, "#3fb0cc", "water", { r: r(i + 530) * 90 }); } }
  if (theme.fx) for (let i = 0; i < 3; i++) g.mark("fx", (i - 1) * 4.6 + r(i + 540), 0, Z + 1.6 + r(i + 550) * 1.6, { ...theme.fx });
  if (theme.floating) for (let i = 0; i < 9; i++) { const a = r(i + 400) * 6.28, k = 10.5 + r(i + 410) * 4, s = 0.6 + r(i + 420) * 1.4; g.at(Math.cos(a) * k, r(i + 430) * 4 - 3.5, Math.sin(a) * k, () => { g.box(0, 0, 0, s, 0.4 * s, s, theme.floor, "tile", { r: r(i + 440) * 90 }); g.hip(0, 0, 0, s, -s, s, theme.wall, "rock", { r: r(i + 440) * 90 }); }); }
  if (boss) { g.cyl(2.8, 0, 0, 6.2, 0.05, 6.2, mix(theme.floor, theme.accent, 0.28), theme.floorMat); g.cyl(2.8, 0.03, 0, 4.9, 0.04, 4.9, theme.floor2, theme.floorMat); for (const [x, z] of [[2.8, -3.6], [6.3, 0]]) g.light(x, 1, z, theme.accent, 4, 0.8); }
  return { parts: g.parts, marks: g.marks };
}
