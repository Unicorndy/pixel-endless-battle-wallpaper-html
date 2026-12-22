// More bodies, in the same terms as rigs.js: a function (B, look, s) for each. +z is forwards, one unit is a tile, a person is about 0.95 tall.

import { shade } from "../core/util.js";
const sin = Math.sin, cos = Math.cos, abs = Math.abs;

/** A mushroom on two feet. It swells through its wind-up, because it is about to burst. */
export function cap(B, L, s) {
  const hop = s.walk * abs(sin(s.phase * 1.2)) * 0.09, puff = 1 + s.wind * 0.5 + (s.wind ? sin(s.t * 40) * 0.03 : sin(s.t * 3 + s.seed) * 0.02), st = sin(s.phase * 1.2) * s.walk;
  for (const k of [-1, 1]) B.box(k * 0.12, 0, k * st * 0.12, 0.14, 0.1, 0.2, shade(L.body, -0.3));
  B.joint(0, 0.07 + hop, 0, s.swing * 0.35, 0, st * 0.1, () => {
    B.cyl(0, 0, 0, 0.36 * puff, 0.42, 0.34 * puff, L.body); for (const k of [-1, 1]) { B.box(k * 0.08, 0.2, 0.17 * puff, 0.06, 0.1, 0.03, "#241626"); B.box(k * 0.2, 0.12, 0.04, 0.07, 0.16, 0.08, L.body); } B.box(0, 0.12, 0.17 * puff, 0.1, 0.04, 0.03, "#8f2340");
    B.cyl(0, 0.36, 0, 0.7 * puff, 0.06, 0.7 * puff, shade(L.body, -0.14)); B.ball(0, 0.26, 0, 0.86 * puff, 0.52 * puff, 0.86 * puff, L.cap, "plain", s.wind * 0.7);
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, r = i % 2 ? 0.27 : 0.36; B.ball(cos(a) * r * puff, (i % 2 ? 0.7 : 0.6) * (0.4 + 0.6 * puff) - 0.03, sin(a) * r * puff, 0.17, 0.11, 0.17, L.spot, "plain", s.wind); }
  });
}
/** A treasure chest that has been waiting. */
export function mimic(B, L, s) {
  const hop = abs(sin(s.phase * 0.9)) * 0.16 * s.walk, open = 0.42 + sin(s.t * 3 + s.seed) * 0.08 + s.wind * 0.95 - s.swing * 0.42, gold = L.trim, wood = L.body;
  for (const k of [-1, 1]) for (const z of [-0.16, 0.16]) B.box(k * 0.28, 0, z, 0.1, 0.1, 0.14, shade(wood, -0.45));
  B.joint(0, 0.08 + hop, 0, s.swing * 0.3 - s.wind * 0.2, 0, sin(s.phase * 0.9) * 0.08 * s.walk, () => {
    B.box(0, 0, 0, 0.8, 0.3, 0.52, wood, "planks"); for (const k of [-0.3, 0.3]) B.box(k, -0.01, 0, 0.09, 0.33, 0.55, gold, "metal"); B.box(0, 0.26, 0, 0.7, 0.05, 0.44, L.mouth, "plain", 0.25); for (let i = 0; i < 6; i++) B.hip(-0.31 + i * 0.125, 0.29, 0.22, 0.1, 0.15, 0.07, "#fff4de", "bone"); for (const k of [-1, 1]) for (let i = 0; i < 2; i++) B.hip(k * 0.36, 0.29, -0.02 + i * 0.13, 0.06, 0.12, 0.09, "#fff4de", "bone");
    B.joint(0, 0.3, 0.02, 0.2 + sin(s.t * 5) * 0.1 - s.wind * 0.5, sin(s.t * 2.3) * 0.25, 0, () => { B.box(0, 0, 0.18, 0.2, 0.05, 0.42, "#e2475f"); B.joint(0, 0, 0.38, 0.8, 0, 0, () => B.box(0, 0, 0.1, 0.18, 0.045, 0.24, "#f06a80")); });
    B.joint(0, 0.31, -0.25, -open, 0, 0, () => { B.box(0, 0, 0.26, 0.82, 0.15, 0.54, wood, "planks"); B.box(0, 0.14, 0.26, 0.7, 0.08, 0.36, shade(wood, 0.12), "planks"); for (const k of [-0.3, 0.3]) B.box(k, 0, 0.26, 0.09, 0.24, 0.57, gold, "metal"); B.box(0, -0.03, 0.27, 0.7, 0.04, 0.46, L.mouth, "plain", 0.25); for (let i = 0; i < 6; i++) B.hip(-0.31 + i * 0.125, 0, 0.47, 0.1, -0.16, 0.07, "#fff4de", "bone"); B.box(0, 0.02, 0.54, 0.16, 0.16, 0.05, gold, "metal"); for (const k of [-1, 1]) { B.ball(k * 0.17, 0.16, 0.44, 0.19, 0.19, 0.16, "#fff8e0", "glow"); B.box(k * 0.17, 0.21, 0.52, 0.05, 0.1, 0.03, "#241626"); } });
  });
}
/** A crab in plate. Walks sideways even when nobody is looking. */
export function crab(B, L, s) {
  const y = 0.24 + sin(s.t * 2.4 + s.seed) * 0.015; for (let i = 0; i < 6; i++) { const k = i < 3 ? -1 : 1, j = i % 3, lift = Math.max(0, sin(s.phase * 1.7 + j * 2.1 + (k > 0 ? 1.5 : 0))) * s.walk * 0.45; B.joint(k * 0.3, y + 0.04, 0.12 - j * 0.17, 0, k * (1 - j) * -0.35, k * (0.55 + lift), () => { B.box(k * 0.15, -0.03, 0, 0.32, 0.08, 0.09, L.dark); B.joint(k * 0.3, 0, 0, 0, 0, k * -1.6, () => B.hip(k * 0.14, -0.03, 0, 0.32, 0.07, 0.07, L.dark)); }); }
  B.joint(0, y, 0, -s.wind * 0.2 + s.swing * 0.25, 0, sin(s.phase) * 0.05 * s.walk, () => {
    B.ball(0, -0.09, 0, 0.92, 0.42, 0.66, L.body); B.box(0, 0.02, 0.3, 0.44, 0.1, 0.08, L.belly); for (const k of [-1, 1]) { B.box(k * 0.13, 0.27, 0.2, 0.05, 0.22, 0.05, L.body); B.ball(k * 0.13, 0.45, 0.21, 0.13, 0.13, 0.13, "#fff8f0"); B.box(k * 0.13, 0.48, 0.275, 0.05, 0.07, 0.02, "#241626"); }
    if (L.armor) { B.ball(0, 0.07, -0.06, 0.78, 0.34, 0.54, L.armor, "metal"); for (let i = -1; i < 2; i++) B.box(i * 0.22, 0.33 - abs(i) * 0.05, -0.07, 0.05, 0.06, 0.46, shade(L.armor, -0.25), "metal"); B.box(0, 0.38, -0.08, 0.08, 0.2, 0.34, L.plume, "cloth"); B.box(0, 0.3, -0.3, 0.08, 0.2, 0.12, L.plume, "cloth"); }
    const up = s.wind > 0 ? s.wind * 1.2 : s.swing > 0 ? s.swing * 0.5 : 0, bite = 0.2 + abs(sin(s.t * 3 + s.seed)) * 0.18 + s.wind * 0.35 - s.swing * 0.2;
    for (const k of [-1, 1]) B.joint(k * 0.36, 0.14, 0.22, -up * (k > 0 ? 1 : 0.5) - 0.12, k * 0.35, 0, () => { B.box(0, -0.05, 0.14, 0.13, 0.13, 0.28, L.dark); const g = k > 0 ? 1.25 : 0.95; B.joint(0, 0, 0.28, 0, k * -0.5, 0, () => { B.ball(0, -0.13 * g, 0.14, 0.3 * g, 0.28 * g, 0.36 * g, L.body); if (L.armor) B.box(0, 0.08 * g, 0.12, 0.2 * g, 0.06, 0.26 * g, L.armor, "metal"); B.joint(k * 0.07, 0, 0.28 * g, 0, k * bite, 0, () => B.wedge(0, -0.06, 0.1 * g, 0.11 * g, 0.14 * g, 0.26 * g, shade(L.body, 0.2))); B.joint(k * -0.07, 0, 0.28 * g, 0, k * -bite, 0, () => B.wedge(0, -0.06, 0.1 * g, 0.1 * g, 0.12 * g, 0.24 * g, shade(L.body, 0.2))); }); });
  });
}
/** A kraken: a great head on a skirt of eight arms, two of which are longer and do the hitting. */
export function kraken(B, L, s) {
  const breath = sin(s.t * 1.4 + s.seed) * 0.03, c = L.body, b2 = shade(L.body, 0.12);
  // arms: seven bones each, a wave running down them. The front two rise with the wind-up and come down with the blow
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * 0.785, front = i === 1 || i === 2, reach = front ? 1.2 : 1, w = s.t * 1.7 + i * 1.9 + s.seed, lift = front ? (s.wind > 0 ? s.wind * 1.5 : s.swing > 0 ? s.swing * 1.5 - 0.5 : 0) : 0;
    B.joint(cos(a) * 0.3, 0.14, sin(a) * 0.3, 0, 1.5708 - a, 0, () => { let n = 0; const bone = () => { const t = n / 6, k = 0.21 * (1 - t * 0.72), len = 0.24 * reach, curl = n === 0 ? -0.25 - lift : n < 3 ? 0.2 + sin(w + n * 0.9) * 0.14 + lift * 0.1 : -0.42 + sin(w + n * 0.9) * 0.24 + (front && s.wind ? -s.wind * 0.35 : 0) + lift * 0.18; B.joint(0, 0, n ? len : 0, curl, sin(w * 0.8 + n) * 0.13, 0, () => { B.box(0, -k / 2, len / 2, k, k, len * 1.12, n % 2 ? c : b2); B.box(0, -k / 2 - 0.012, len / 2, k * 0.62, 0.03, len * 0.8, L.belly, "plain", 0.12); if (n++ < 6) bone(); }); }; bone(); });
  }
  B.joint(0, 0.2, 0, -s.wind * 0.14 + s.swing * 0.2, sin(s.t * 0.7 + s.seed) * 0.08, 0, () => {
    B.ball(0, -0.12, 0, 0.72, 0.5, 0.68, L.dark); B.ball(0, 0.04, -0.03, 0.84, 0.72 + breath, 0.78, c); B.joint(0, 0.4, -0.08, -0.32, 0, 0, () => { B.ball(0, -0.06, 0, 0.78, 0.98 + breath * 2, 0.72, c); B.ball(0, 0.36, -0.02, 0.5, 0.72, 0.48, b2); for (const k of [-1, 1]) B.joint(k * 0.26, 0.42, -0.04, 0, 0, k * (-0.9 + sin(s.t * 2.2) * 0.12), () => B.wedge(0, 0, 0, 0.07, 0.42, 0.36, L.dark)); for (const [x, y, z, r] of [[-0.2, 0.55, 0.2, 0.12], [0.16, 0.72, 0.14, 0.1], [0.24, 0.42, 0.24, 0.09], [-0.1, 0.84, 0.08, 0.08]]) B.ball(x, y, z, r, r, r, L.belly, "plain", 0.25); });
    for (const k of [-1, 1]) { B.ball(k * 0.25, 0.16, 0.24, 0.28, 0.3, 0.2, "#fff4d8"); B.ball(k * 0.26, 0.18, 0.3, 0.21, 0.24, 0.14, L.glow, "glow"); B.box(k * 0.26, 0.21, 0.42, 0.13, 0.06, 0.03, "#241626"); B.joint(k * 0.26, 0.42, 0.32, 0, 0, k * -0.4, () => B.box(0, 0, 0, 0.3, 0.07, 0.14, L.dark)); }
    B.hip(0, 0.08, 0.36, 0.14, -0.18, 0.12, "#f2e3c4", "bone"); B.hip(0, 0, 0.35, 0.12, 0.09 + s.wind * 0.05, 0.1, "#f2e3c4", "bone");
  });
}
/** A clockwork turret: three legs, a drum, a barrel that kicks. */
export function turret(B, L, s) {
  for (let i = 0; i < 3; i++) B.joint(0, 0.34, 0, 0, i * 2.094 + 0.5, 0, () => B.joint(0, 0, 0.05, 0.75, 0, 0, () => { B.box(0, -0.42, 0, 0.07, 0.42, 0.07, L.dark, "metal"); B.box(0, -0.44, 0.02, 0.12, 0.05, 0.14, L.body, "metal"); }));
  B.joint(0, 0.36, 0, 0, sin(s.t * 1.2 + s.seed) * 0.05, 0, () => {
    B.cyl(0, -0.05, 0, 0.36, 0.1, 0.36, L.dark, "metal"); B.box(0, 0.04, 0, 0.36, 0.3, 0.38, L.body, "metal"); B.box(0, 0.34, 0, 0.28, 0.08, 0.3, shade(L.body, 0.15), "metal"); B.ball(0, 0.38, 0, 0.13, 0.13, 0.13, L.trim, "glow"); for (const k of [-1, 1]) B.joint(k * 0.2, 0.19, 0, s.t * k * 2.4, 0, 0, () => { B.box(0, -0.12, 0, 0.05, 0.24, 0.08, L.dark, "metal"); B.box(0, -0.04, 0, 0.05, 0.08, 0.24, L.dark, "metal"); });
    const kick = s.swing * 0.12; for (const k of [-1, 1]) { B.box(k * 0.08, 0.13, 0.32 - kick, 0.09, 0.1, 0.34, "#5f6472", "metal"); B.box(k * 0.08, 0.115, 0.48 - kick, 0.12, 0.13, 0.07, L.body, "metal", s.swing * 0.8); } B.box(0, 0.24, 0.2, 0.16, 0.07, 0.03, L.trim, "glow");
  });
}
