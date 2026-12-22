// A bare harness for looking at the picture without the interface: used by tools/shots.mjs through ?query options.
import { loadContent } from "../js/packs/index.js";
import { Sim } from "../js/sim/sim.js";
import { Renderer } from "../js/render/renderer.js";
import { Stage } from "../js/render/stage.js";
const canvas = document.querySelector("canvas"), reg = loadContent(), r = new Renderer(canvas), st = new Stage(r, reg); r.resize(innerWidth, innerHeight, 1);
window.look = { reg, r, st, Sim, open(state) { const sim = state ? Sim.load(reg, state) : Sim.create(reg, { town: "fernvale", seed: 5 }); window.look.sim = sim; st.open(sim); return true; }, frames(n = 3, dt = 0.03, ui = {}) { for (let i = 0; i < n; i++) { const a = window.look.sim.advance(dt); st.take(window.look.sim.drain()); st.frame(dt, a, ui); } r.gl.finish(); return r.gl.getError(); } };
// A sheet of everything of a kind, to check by eye.
window.look.sheet = (kind, w = 110, h = 110, opts = {}) => { const list = kind === "models" ? reg.all("models").filter((m) => opts.ids ? opts.ids.includes(m.id) : true) : reg.all(kind), d = document.createElement("div"); d.style.cssText = "position:fixed;inset:0;background:#4a5570;display:flex;flex-wrap:wrap;align-content:flex-start;overflow:hidden;z-index:9;font:10px monospace;color:#fff"; document.querySelector("#sheet")?.remove(); d.id = "sheet"; for (const x of list) { const c = st.picture(kind === "buildings" ? "building" : kind === "models" ? "model" : kind, x.id, { w: w / 2, h: h / 2, ...opts }); c.style.cssText = `width:${w}px;height:${h}px;image-rendering:pixelated;display:block;position:static`; const b = document.createElement("div"); b.append(c, x.id); d.append(b); } document.body.append(d); return list.length; };
