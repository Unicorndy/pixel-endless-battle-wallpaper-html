// A little picture of a town's island, for choosing where to settle: its real land, seen from the same side as the game.
import { LAND, TownMap, WATER } from "../sim/map.js";
import { mix } from "../core/util.js";

export function islandPicture(town, w, h) {
  const m = new TownMap(town), c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"), P = town.palette, k = w / (town.radius * 2 + 7) / 1.42, N = m.N;
  const at = (x, z, y) => [Math.round(w / 2 + (x - z) * k), Math.round(h * 0.46 + (x + z) * k * 0.5 - y * k * 1.3)], cells = []; for (let i = 0; i < N * N; i++) if (m.kind[i]) cells.push(i); cells.sort((a, b) => { const p = m.tileOf(a), q = m.tileOf(b); return p.x + p.z - q.x - q.z; });
  const s = Math.max(1, Math.ceil(k * 1.5)); for (const i of cells) { const { x, z } = m.tileOf(i), t = m.tree[i], y = m.kind[i] === WATER ? -0.2 : m.h[i], [px, py] = at(x + 0.5, z + 0.5, y), n = ((x * 7 + z * 13) & 3) / 9; g.fillStyle = mix(P.rock, "#2a2038", 0.45); g.fillRect(px, py + 1, s, 5 + Math.round((1 - Math.hypot(x, z) / town.radius) * 9)); g.fillStyle = m.kind[i] === WATER ? P.water : m.trail[i] ? P.dirt : m.sand[i] ? P.sand : town.winter && y > 2 ? "#f2f6fb" : mix(P.grass, P.grass2, n); g.fillRect(px, py, s, Math.max(1, s - 1) + 1); if (m.kind[i] === LAND && t && t < 200) { g.fillStyle = (i & 1) ? P.leaf : mix(P.leaf, "#1a2a30", 0.3); g.fillRect(px, py - 2, 2, 3); } }
  for (const [x, z, col] of [...Object.values(m.sites).map((q) => [q.x, q.z, "#2a1430"]), [m.gate.x, m.gate.z, "#9fd8ff"], [0, 0, "#f6ead0"]]) { const [px, py] = at(x, z, 0.4); g.fillStyle = "#1b1024"; g.fillRect(px - 2, py - 3, 5, 5); g.fillStyle = col; g.fillRect(px - 1, py - 2, 3, 3); }
  return c;
}
