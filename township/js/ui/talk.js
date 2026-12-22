// The box somebody speaks from: their picture, their name, what they say, and a button that takes you there.

import { h } from "./dom.js";
import { btn, ico } from "./panels.js";

export function talk(G) {
  const T = G.talk, n = T.now, l = T.line; if (!l) return null; const s = G.reg.get("speakers", l.who), mood = s.art[l.mood] ? l.mood : "calm", at = Math.floor(n.shown), last = n.i === n.lines.length - 1;
  return h("aside.talk", { key: "talk", class: `m-${mood}${n.hold ? " hold" : ""}`, style: `--tint:${s.color ?? "#ffcf4a"}`, "aria-label": s.name },
    h("div.who", { key: `who-${l.who}` }, h("img", { key: `${l.who}-${mood}`, src: s.art[mood], width: s.art.w, height: s.art.h, style: `--w:${s.art.w}`, decoding: "sync", alt: "" })),
    h("div.speech", { key: "speech", onclick: (e) => { if (!e.target.closest("button")) { G.sound("click"); T.tap(); } } },
      h("div.name", { key: "name" }, h("b", s.name), h("small", s.role)), h("button.x", { key: "x", type: "button", "aria-label": "Skip", title: "Skip (Escape)", onclick: () => { G.sound("click"); T.end(); } }, "×"),
      h("p.unseen", { key: "all", role: "status" }, l.text), h("p.words", { key: "words", "aria-hidden": "true" }, h("span.typed", l.text.slice(0, at)), h("span.rest", l.text.slice(at))),
      h("div.row.talkacts", { key: "acts" }, n.lines.length > 1 && h("small", `${n.i + 1}/${n.lines.length}`), n.hold && h("small.chip", { title: "The town waits while this is open" }, ico("pause")), h("span.grow"),
        l.act && btn(l.act.label, () => { G.sound("click"); T.act(); }, { tone: "gold" }), btn(last ? (l.act ? "Later" : "Close") : "Next", () => { G.sound("click"); T.next(); }, { tone: l.act ? "" : "gold", title: "Enter" }))));
}
/** Between two drawings of the interface the letters go on appearing. */
export function type(T, ui) { if (!T.now) return; const a = ui.querySelector(".talk .typed"), b = ui.querySelector(".talk .rest"); if (!a || !b) return; const { text } = T.line, at = Math.floor(T.now.shown); if (a.textContent.length + b.textContent.length !== text.length || a.textContent.length === at) return; a.textContent = text.slice(0, at); b.textContent = text.slice(at); }
/** Somebody's face, small, cut from the same picture: a square FACE of the picture's units across, with the face in the middle. */
const FACE = 66;
export const facePic = (G, id, size = 56, mood = "calm") => { const s = G.reg.find("speakers", id); if (!s) return null; const [x, y] = s.face ?? [50, 10]; const k = size / FACE, px = (n) => `${Math.round(n * 10) / 10}px`; return h("span.portrait", { style: `width:${size}px;height:${size}px;--tint:${s.color}` }, h("img", { src: s.art[mood] ?? s.art.calm, alt: "", width: s.art.w, height: s.art.h, style: `width:${px(s.art.w * k)};height:${px(s.art.h * k)};left:${px(size / 2 - x * k)};top:${px(size / 2 - y * k)}` })); };
/** A face to press when something wants explaining. */
export const ask = (G, id, label, act) => { const s = G.reg.find("speakers", id); return s && h("button.ask", { key: "ask", type: "button", title: label, "aria-label": label, onclick: () => { G.sound("click"); act(); } }, facePic(G, id, 44)); };
