// The interface's own pixel art: icons as pictures, and nine-slice frames for panels and buttons, drawn from small text drawings.
import { iconArt, PALETTE } from "../packs/base/icons.js";

const paint = (rows, pal, scale = 1) => { const c = document.createElement("canvas"); c.width = rows[0].length * scale; c.height = rows.length * scale; const g = c.getContext("2d"); rows.forEach((r, y) => [...r].forEach((ch, x) => { const col = pal[ch]; if (col) { g.fillStyle = col; g.fillRect(x * scale, y * scale, scale, scale); } })); return c.toDataURL(); };
const cache = new Map();
/** An icon's picture as a data URL (12 x 12). tint replaces every light colour, for items. */
export function iconUrl(id, tint = null) {
  const key = `${id}:${tint ?? ""}`; let u = cache.get(key); if (u) return u; const art = iconArt(id) ?? iconArt("quest"); let pal = PALETTE; if (tint) { const lum = (h) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255; }; pal = Object.fromEntries(Object.entries(PALETTE).map(([k, v]) => { if (!v || k === "k") return [k, v]; const l = lum(v), n = parseInt(tint.slice(1), 16), f = 0.45 + l * 0.75; return [k, `rgb(${Math.min(255, (n >> 16) * f) | 0},${Math.min(255, ((n >> 8) & 255) * f) | 0},${Math.min(255, (n & 255) * f) | 0})`]; })); }
  cache.set(key, (u = paint(art, pal))); return u;
}
export { iconArt };

// k outline, w wood, l wood light, d wood dark, i inside, h inside light, s inside shade
const FRAMES = {
  panel: [["..kkkkkkkk..", ".kllllllllk.", "klwwwwwwwwdk", "klwkkkkkkwdk", "klwkiiiikwdk", "klwkiiiikwdk", "klwkiiiikwdk", "klwkiiiikwdk", "klwkkkkkkwdk", "klwwwwwwwwdk", ".kddddddddk.", "..kkkkkkkk.."], { k: "#170f1e", l: "#e8b47a", w: "#b5764a", d: "#7a4a35", i: "#2a1f33" }],
  plate: [[".kkkkkkkkkk.", "khhhhhhhhhhk", "khiiiiiiiisk", "khiiiiiiiisk", "khiiiiiiiisk", "khiiiiiiiisk", "khiiiiiiiisk", "khiiiiiiiisk", "khiiiiiiiisk", "khiiiiiiiisk", "kssssssssssk", ".kkkkkkkkkk."], { k: "#170f1e", h: "#4d3a5e", i: "#33263f", s: "#241a2d" }],
};
const button = (h, i, s) => ["plate", { k: "#170f1e", h, i, s }], TONES = { button: button("#7d6090", "#573f68", "#3d2b4b"), buttonHover: button("#a07db4", "#6d5081", "#4b365c"), gold: button("#ffe08a", "#e8a838", "#a5682a"), goldHover: button("#fff0b8", "#f7bd4e", "#bd7c33"), bad: button("#ff9a86", "#c4524a", "#86303a"), slot: button("#1d1526", "#211829", "#4a3859"), card: button("#4a3a5a", "#382a45", "#281d33"), cardOn: button("#ffcf4a", "#4a3859", "#c98a2e"), bubble: button("#ffffff", "#fff8e6", "#d9c8a8") };
export function frames() { const out = {}; for (const [k, [rows, pal]] of Object.entries(FRAMES)) out[k] = paint(rows, pal); for (const [k, [shape, pal]] of Object.entries(TONES)) out[k] = paint(FRAMES[shape][0], pal); return out; }
/** Put the frames where the stylesheet can use them. */
export function installArt() { const f = frames(), root = document.documentElement.style; for (const k in f) root.setProperty(`--f-${k}`, `url(${f[k]})`); }
