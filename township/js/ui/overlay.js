// Everything written on the map itself: health bars, damage numbers, coins, speech, names, and badges over buildings and dungeons.
// Drawn on its own low-resolution canvas in the game's pixel face, over the scene.

import { clamp } from "../core/util.js";
import { iconArt, PALETTE } from "../packs/base/icons.js";
import { canReach, centre, isOpen, staffing } from "../sim/town.js";
import { champName } from "../sim/delve.js";
import { GLYPHS, SPACE, widthOf } from "./font.js";

const cache = new Map(), INK = "#1b1024";
const keep = (key, make) => { let c = cache.get(key); if (!c) { if (cache.size > 500) cache.clear(); cache.set(key, (c = make())); } return c; };
/** Text as a little picture, with a dark edge. */
function text(str, color = "#fff8e6", edge = INK, k = 1) {
  return keep(`t${k}|${color}|${edge}|${str}`, () => { const w = widthOf(str) + 2, c = document.createElement("canvas"); c.width = w * k; c.height = 11 * k; const g = c.getContext("2d"); const draw = (ox, oy, col) => { g.fillStyle = col; let x = 1 + ox; for (const ch of str) { const q = GLYPHS[ch]; if (!q) { x += SPACE + 1; continue; } q.rows.forEach((r, y) => r.forEach((on, i) => { if (on) g.fillRect((x + i) * k, (y + 1 + oy) * k, k, k); })); x += q.w + 1; } }; if (edge) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) draw(a, b, edge); draw(0, 0, color); return c; });
}
function icon(id) { return keep(`i|${id}`, () => { const c = document.createElement("canvas"); c.width = c.height = 12; const g = c.getContext("2d"); (iconArt(id) ?? iconArt("quest")).forEach((r, y) => [...r].forEach((ch, x) => { if (PALETTE[ch]) { g.fillStyle = PALETTE[ch]; g.fillRect(x, y, 1, 1); } })); return c; }); }
function wrap(str, max) { const out = [""]; for (const w of str.split(" ")) { if (out.at(-1) && widthOf(`${out.at(-1)} ${w}`) > max) out.push(w); else out[out.length - 1] += (out.at(-1) ? " " : "") + w; } return out; }
function bubble(str, ic) {
  return keep(`b|${ic}|${str}`, () => { const lines = str ? wrap(str, 112) : [], tw = Math.max(0, ...lines.map(widthOf)), iw = ic ? 12 + (str ? 3 : 0) : 0, w = tw + iw + 8, hh = Math.max(ic ? 12 : 0, lines.length * 10) + 6, c = document.createElement("canvas"); c.width = w; c.height = hh + 4; const g = c.getContext("2d"); g.fillStyle = INK; g.fillRect(1, 0, w - 2, hh); g.fillRect(0, 1, w, hh - 2); g.fillStyle = "#fff8e6"; g.fillRect(1, 1, w - 2, hh - 2); g.fillStyle = "#dccbb0"; g.fillRect(1, hh - 2, w - 2, 1); const m = w >> 1; g.fillStyle = INK; g.fillRect(m - 3, hh - 1, 6, 2); g.fillRect(m - 2, hh + 1, 4, 1); g.fillRect(m - 1, hh + 2, 2, 1); g.fillStyle = "#fff8e6"; g.fillRect(m - 2, hh - 1, 4, 1); g.fillRect(m - 1, hh, 2, 1); if (ic) g.drawImage(icon(ic), 4, (hh - 12) >> 1); lines.forEach((l, i) => g.drawImage(text(l, "#3a2438", null), 3 + iw, 2 + i * 10)); return c; });
}

export class Overlay {
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext("2d"); this.k = 2; }
  /** Match the canvas: one of these pixels is two CSS pixels, like the lettering of the panels. */
  resize(r) { this.k = Math.max(1, Math.round(2 * r.dpr)); this.c.width = Math.ceil(r.outW / this.k); this.c.height = Math.ceil(r.outH / this.k); this.w = this.c.width; this.h = this.c.height; this.dpr = r.dpr; }
  at(stage, x, y, z) { const p = stage.r.toCss(stage.cam, stage.cam.project(x, y, z)), k = this.dpr / this.k; return { x: Math.round(p.x * k), y: Math.round(p.y * k) }; }
  put(c, x, y) { this.g.drawImage(c, Math.round(x - c.width / 2), Math.round(y)); }
  bar(x, y, w, f, color, back = "#3a2a40") { const g = this.g; x = Math.round(x - w / 2); y = Math.round(y); g.fillStyle = INK; g.fillRect(x - 1, y - 1, w + 2, 5); g.fillStyle = back; g.fillRect(x, y, w, 3); g.fillStyle = color; g.fillRect(x, y, Math.max(f > 0 ? 1 : 0, Math.round(w * clamp(f))), 3); }

  /** Health bars and numbers inside the fight window; nothing of the map shows through it. */
  lens(L, at) {
    const g = this.g, k = this.dpr / this.k, x0 = Math.round(at.x * k), y0 = Math.round(at.y * k), w = Math.round(at.w * k), h = Math.round(at.h * k); g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.clearRect(x0, y0, w, h);
    const put = (x, y, z) => { const p = L.toCss(x, y, z); return { x: p.x * k, y: p.y * k }; };
    for (const { a, v } of L.shown) { if (a.dead || !a.side) continue; const p = put(v.x, v.y + 1.1 * a.size, v.z); this.bar(p.x, p.y - 4, a.boss ? 26 : a.champ ? 18 : a.owner ? 7 : 10, a.hp / a.maxHp, a.champ ? L.reg.find("champions", a.champ)?.color ?? "#ff6a5c" : a.side === "foe" ? "#ff6a5c" : "#6fe07a"); }
    for (const f of L.floats) { if (f.kind !== "hit" && f.kind !== "heal" && f.kind !== "skill") continue; const q = f.t / f.T, p = put(f.x + f.j, f.y, f.z), t = f.kind === "hit" ? text(f.text, f.crit ? "#ffe14d" : f.foe ? "#ffffff" : "#ff8a72") : text(f.text, f.kind === "heal" ? "#8df08a" : "#ffe6a0"); g.globalAlpha = q > 0.7 ? (1 - q) / 0.3 : 1; this.put(t, p.x, p.y - 12 * q - (f.kind === "skill" ? 14 : 6)); }
    g.globalAlpha = 1; g.restore();
  }
  draw(G) {
    const { stage, sim, reg } = G, g = this.g, S = sim.S, town = stage.zone === "town", zoom = stage.cam.zoom; g.clearRect(0, 0, this.w, this.h); g.imageSmoothingEnabled = false; if (G.quiet) return;
    const inside = (p, m = 20) => p.x > -m && p.y > -m && p.x < this.w + m && p.y < this.h + m;
    // buildings: building progress, trouble, and what a selected one is
    if (town) for (const b of S.buildings) {
      if (b.id === stage.lifted) continue; const def = sim.bdef(b), sel = G.select?.b === b.id || G.hover?.b === b.id; let badge = null, f = 0; if (!b.done) f = b.built; else if (b.ruined) badge = "hammer"; else if (!canReach(sim, b)) badge = "road"; else if ((def.workers ?? 0) && staffing(sim, b) === 0) badge = "people"; else if (b.lacks && isOpen(sim, b) && zoom >= 28) badge = reg.all("resources").find((r) => r.name.toLowerCase() === b.lacks)?.icon ?? "coins";
      if (!badge && !f && !sel && !(b.hp < b.maxHp && S.raid)) continue; const c = centre(sim, b), top = stage.r.models.get(stage.modelOf(def, def.fixed ? clamp(1 + Math.floor(S.rank / 2), 1, 3) : b.level, b.seed)[0])?.top ?? 1.4, p = this.at(stage, c.x, def.open ? 1 : top * 0.92, c.z); if (!inside(p)) continue; let y = p.y - 6;
      if (f) { this.bar(p.x, y, 26, f, "#6fe0b8"); y -= 8; } else if (b.hp < b.maxHp && !b.ruined) { this.bar(p.x, y, 26, b.hp / b.maxHp, "#ff8a72"); y -= 8; }
      if (badge) { const c2 = bubble(null, badge), bob = Math.sin(stage.t * 3 + b.id) * 1.5; this.put(c2, p.x, y - 16 + bob); g.drawImage(text("!", "#ff6a5c"), p.x + 7, y - 19 + bob); y -= 20; } if (sel && !f) this.put(text(def.name + (b.level > 1 ? ` ${b.level}` : ""), "#fff8e6"), p.x, y - 9);
    }
    // the mouths of the dungeons
    if (town) for (const [id, s] of Object.entries(sim.map.sites)) {
      const D = S.dungeons[id], d = reg.get("dungeons", id), p = this.at(stage, s.x, s.y + 3.7, s.z); if (!inside(p)) continue; const sel = G.hover?.d === id || G.select?.d === id, inn = S.runs.filter((r) => r.d === id), raid = S.raid?.d === id;
      if (sel || raid) this.put(text(d.name, raid ? "#ff9a86" : "#fff8e6"), p.x, p.y - 20); if (!D.charted) { if (sel) this.put(text("Not charted", "#c9b6d6"), p.x, p.y - 10); continue; }
      if (D.threat > 4 || raid) this.bar(p.x, p.y - 5, 30, raid ? 1 : D.threat / 100, D.threat > 75 || raid ? "#ff6a5c" : D.threat > 45 ? "#ffb52e" : "#a98bc4"); if (inn.length) { const n = inn.reduce((q, r) => q + r.party.filter((i) => sim.actor(i)?.hp > 0).length, 0); g.drawImage(icon("adventurer"), p.x - 13, p.y + 1); g.drawImage(text(String(n), "#fff8e6"), p.x + 1, p.y + 2); }
    }
    // where the mayor is going, over the roofs, so that it can be seen in a crowded town
    const lead = town && G.tool?.k === "walk", boss = sim.mayor; if (town && boss?.path) {
      const pts = [{ x: boss.x, z: boss.z }, ...boss.path.slice(boss.pi)], gap = 0.55, run = (stage.t * 1.6) % gap; let left = gap - run; g.fillStyle = "#ffe39a"; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], L = Math.hypot(b.x - a.x, b.z - a.z); for (; left < L; left += gap) { const x = a.x + ((b.x - a.x) * left) / L, z = a.z + ((b.z - a.z) * left) / L, p = this.at(stage, x, sim.map.heightAt(x, z) + 0.05, z); if (!inside(p, 2)) continue; g.fillStyle = INK; g.fillRect(p.x - 2, p.y - 1, 4, 3); g.fillStyle = "#ffe39a"; g.fillRect(p.x - 1, p.y, 2, 1); } left -= L; }
      const e = pts.at(-1), p = this.at(stage, e.x, sim.map.heightAt(e.x, e.z), e.z); if (inside(p)) g.drawImage(icon("flag"), p.x - 2, p.y - 12 - Math.abs(Math.sin(stage.t * 4)) * 2);
    }
    // people
    const hurt = !town || S.raid?.phase === "fight"; for (const { a, v } of stage.shown ?? []) {
      if (a.dead) continue; const pickd = G.hover?.a === a.id || G.select?.a === a.id || (lead && a.kind === "mayor"), bout = a.zone === "arena", champ = a.champ && reg.find("champions", a.champ), show = bout || champ || (hurt && (a.side === "foe" || a.kind !== "vil" || a.fighting) && a.hp < a.maxHp) || (pickd && a.kind !== "vil"); if (!show && !pickd && a.kind !== "mayor") continue; const p = this.at(stage, v.x, v.y + 1.12 * a.size, v.z); if (!inside(p)) continue; let y = p.y - 5;
      if (show && !a.boss) { this.bar(p.x, y, champ ? 24 : a.owner ? 9 : a.kind === "adv" ? 16 : 14, a.hp / a.maxHp, champ ? champ.color : bout && a.side === "foe" ? "#6db8f2" : a.side === "foe" ? "#ff6a5c" : "#6fe07a"); y -= 6; }
      if (pickd || champ || (bout && a.kind === "adv") || (a.kind === "mayor" && town && zoom >= 28)) { const n = a.kind === "mob" ? `${champName(sim, a)}${pickd ? ` ${a.lvl}` : ""}` : bout ? a.name.split(" ")[0] : a.kind === "mayor" ? (pickd ? `Mayor ${S.mayor.name}` : null) : a.name; if (n) { this.put(text(n, champ ? champ.color : "#fff8e6"), p.x, y - 9); y -= 11; } if (a.kind === "mayor") { const m = Math.sin(stage.t * 4) * 1.5; g.fillStyle = INK; g.fillRect(p.x - 4, y - 5 + m, 9, 3); g.fillRect(p.x - 3, y - 2 + m, 7, 2); g.fillRect(p.x - 1, y + m, 3, 1); g.fillStyle = "#ffcf4a"; g.fillRect(p.x - 3, y - 4 + m, 7, 1); g.fillRect(p.x - 2, y - 3 + m, 5, 1); g.fillRect(p.x - 1, y - 2 + m, 3, 1); g.fillRect(p.x, y - 1 + m, 1, 1); } }
    }
    // what is said and done; while the mayor is being sent somewhere, nothing said may cover their name
    const v0 = lead && stage.seen.get(boss.id), keep = v0 && this.at(stage, v0.x, v0.y + 1.12, v0.z); for (const f of stage.floats) {
      const k = f.t / f.T; if (f.kind === "say") { const v = stage.seen.get(f.id), a = sim.actor(f.id); if (!v || !a) continue; const p = this.at(stage, v.x, v.y + 1.2 * a.size, v.z); if (!inside(p)) continue; const c = bubble(f.text, f.icon); if (keep && Math.abs(p.x - keep.x) < 34 + c.width / 2 && p.y - c.height - 6 < keep.y && p.y + 2 > keep.y - 26) continue; g.globalAlpha = k > 0.9 ? (1 - k) * 10 : 1; this.put(c, p.x, p.y - c.height - 3 + (k < 0.04 ? 3 : 0)); g.globalAlpha = 1; continue; }
      const p = this.at(stage, f.x + f.j, f.y, f.z); if (!inside(p)) continue; const up = f.kind === "hit" ? 16 * Math.sin(Math.min(1, k * 1.5) * 1.57) : 20 * k; g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      if (f.kind === "hit") this.put(text(f.text, f.crit ? "#ffe14d" : f.foe ? "#ffffff" : "#ff8a72", INK, f.crit ? 2 : 1), p.x, p.y - up - 6); else if (f.kind === "heal") this.put(text(f.text, "#8df08a"), p.x, p.y - up - 6); else if (f.kind === "skill") this.put(text(f.text, "#ffe6a0"), p.x, p.y - up * 0.5 - 14); else { const t = text(f.text, "#ffcf4a"); g.drawImage(icon("gold"), p.x - ((t.width + 11) >> 1), Math.round(p.y - up - 8)); g.drawImage(t, p.x - ((t.width + 11) >> 1) + 12, Math.round(p.y - up - 7)); } g.globalAlpha = 1;
    }
    // where trouble is, when it is off the screen
    if (town && S.raid) { const foe = S.actors.find((a) => a.side === "foe" && a.zone === "town" && a.hp > 0), s = foe ?? sim.map.sites[S.raid.d], p = this.at(stage, s.x, 1, s.z); if (!inside(p, -14)) { const cx = this.w / 2, cy = this.h / 2, dx = p.x - cx, dy = p.y - cy, q = Math.min((cx - 24) / Math.abs(dx || 1), (cy - 46) / Math.abs(dy || 1)), b = bubble(null, "skull"), z = Math.sin(stage.t * 6) * 2; this.put(b, cx + dx * q, cy + dy * q - 8 + z); } }
    if (G.tip) { const k = this.dpr / this.k, rows = wrap(G.tip.text, Math.min(170, this.w - 12)), y = Math.max(2, G.tip.y * k - 14 - rows.length * 11); rows.forEach((t, i) => { const c = text(t, G.tip.ok ? "#c9ffe0" : "#ffb0a0"); this.put(c, clamp(G.tip.x * k, c.width / 2 + 2, this.w - c.width / 2 - 2), y + i * 11); }); }
  }
}
export { icon, text };
