// The island as triangles: stepped tiles with a grassy lip, cliffs, a ragged underside that tapers away, a river bed and waterfalls.
// Also the ground texture that tells the shader which tiles are grass, trail, paving, sand, rock or built on.

import { fbm, hash } from "../core/util.js";
import { BED_Y, LAND, VOID, WATER, WATER_Y } from "../sim/map.js";
import { Mesh, matId } from "./mesh.js";

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]], WHITE = [1, 1, 1];

export function landMesh(map) {
  const { N, H } = map, mesh = new Mesh(), T = matId("terrain"), C = matId("cliff"), F = matId("falls"), at = (i, j) => (i < 0 || j < 0 || i >= N || j >= N ? VOID : map.kind[j * N + i]);
  // how far each tile is from the rim, by walking inwards
  const rim = new Int16Array(N * N).fill(-1), queue = []; for (let k = 0; k < N * N; k++) if (map.kind[k] === VOID) { rim[k] = 0; queue.push(k); }
  for (let q = 0; q < queue.length; q++) { const k = queue[q], i = k % N, j = (k / N) | 0; for (const [a, b] of SIDES) { const x = i + a, z = j + b, m = z * N + x; if (x < 0 || z < 0 || x >= N || z >= N || rim[m] >= 0) continue; rim[m] = rim[k] + 1; queue.push(m); } }
  const deep = (i, j) => { const e = rim[j * N + i]; return -(0.7 + 1.5 * Math.pow(e, 0.86) + (fbm(i * 0.35, j * 0.35, 5) - 0.4) * 3.2 * Math.min(1, e / 3) + hash(i, j, 8) * 0.7); };
  const side = (x, z, [a, b], y1, y0, mat, out = 0) => { // the face of tile (x, z) looking (a, b), from y0 up to y1
    const n = [a, 0, b], px = x + 0.5 + a * (0.5 + out), pz = z + 0.5 + b * (0.5 + out), ux = b * 0.5, uz = -a * 0.5; mesh.quad([px - ux, y0, pz - uz], [px + ux, y0, pz + uz], [px + ux, y1, pz + uz], [px - ux, y1, pz - uz], n, WHITE, mat); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, kind = map.kind[k]; if (kind === VOID) continue; const x = i - H, z = j - H, y = map.h[k], low = deep(i, j);
    mesh.quad([x, y, z + 1], [x + 1, y, z + 1], [x + 1, y, z], [x, y, z], [0, 1, 0], WHITE, T);
    for (const s of SIDES) {
      const n = at(i + s[0], j + s[1]), m = (j + s[1]) * N + i + s[0];
      if (n === VOID) { side(x, z, s, y, low, C); if (kind === WATER) { side(x, z, s, WATER_Y - 0.02, -8.5, F, 0.06); } }
      else { const there = map.h[m]; if (there < y - 0.01) side(x, z, s, y, there, C); const under = deep(i + s[0], j + s[1]); if (low < under) side(x, z, s, Math.min(under + 0.01, y), low, C); }
      if (kind === LAND && (n === VOID || (n === LAND && map.h[m] < y - 0.4) || n === WATER)) { side(x, z, s, y + 0.005, y - (n === WATER ? 0.08 : 0.11 + hash(i, j, s[0] * 3 + s[1]) * 0.1), T, 0.035); }
    }
  }
  return mesh;
}
/** What lies on each tile, for the shader. 0 grass 1 trail 2 paving 3 sand 4 rock 5 built on 6 tilled */
export function groundCodes(sim, out) {
  const m = sim.map; for (let k = 0; k < out.length; k++) out[k] = m.kind[k] === WATER ? 3 : sim.grid[k] && !isBeauty(sim, sim.grid[k]) ? 5 : sim.road[k] ? 2 : m.trail[k] || m.reserved[k] ? 1 : m.sand[k] ? 3 : m.rock[k] || (m.h[k] > 1.9 && hash(k, 3) > 0.5) ? 4 : 0;
  return out;
}
const isBeauty = (sim, id) => { const b = sim.building(id); return b && sim.bdef(b).category === "beauty"; };
export { WATER_Y, BED_Y };
