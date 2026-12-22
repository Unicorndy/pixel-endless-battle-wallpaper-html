// The frame around the map: the town plate, stores, clock, goals, tools, powers, notices, and whichever panel is open.

import { clamp, short } from "../core/util.js";
import { DAY, SEASONS } from "../sim/sim.js";
import { capacity } from "../sim/people.js";
import { powerState } from "../sim/progress.js";
import { RAID } from "../sim/delve.js";
import { h } from "./dom.js";
import * as P from "./panels.js";
import { against, party, peek } from "./fight.js";
import { saves } from "./saves.js";
import { ask, talk } from "./talk.js";

const { bar, btn, ico } = P;
const TOOLS = [["build", "Build", "hammer", "B"], ["road", "Roads", "road", "G"], ["heroes", "Heroes", "adventurer", "H"], ["dungeons", "Dungeons", "cave", "J"], ["town", "Town", "hall", "T"], ["mayor", "Mayor", "crown", "M"]];
const clock = (h24) => `${String(Math.floor(h24)).padStart(2, "0")}:${String(Math.floor((h24 % 1) * 6) * 10).padStart(2, "0")}`;
const WEATHER = { clear: "sun", cloudy: "cloud", rain: "rain", storm: "bolt", snow: "snow", fog: "cloud" };

function top(G) {
  const { sim, reg } = G, S = sim.S, q = sim.rankNeeds(), night = sim.hour < 5.5 || sim.hour > 20.5, done = q ? q.rows.reduce((s, r) => s + clamp(r.have / r.need), 0) / q.rows.length : 1, eat = Math.round(sim.villagers().length * 0.8);
  return h("header.top", { key: "top" },
    h("button.plate", { type: "button", class: q?.ok ? "ready" : "", title: "The town book", onclick: () => G.toggle("town") }, h("div.row", h("strong", S.name), h("small", sim.rank.name)), bar(done, q?.ok ? "good" : "gold"), h("div.row.people", { class: sim.homes > 99 ? "many-people" : "" }, h("span.chip", { title: "Villagers and homes" }, ico("people"), h("span", String(sim.villagers().length), h("span.of", `/${sim.homes}`))), h("span.chip", { title: "Adventurers and beds" }, ico("adventurer"), h("span", String(sim.adventurers().length), h("span.of", `/${capacity(sim)}`))), h("span.chip", { title: "Villagers' mood" }, ico(S.mood > 40 ? "smile" : "frown"), String(Math.round(S.mood))))),
    h("div.stores", h("span.store.gold", { title: "Gold" }, ico("gold"), h("b", short(Math.floor(S.gold)))), reg.all("resources").map((r) => h("span.store", { key: r.id, title: r.id === "food" ? `Food. The town eats ${eat} a day` : r.name, class: r.id === "food" && S.res.food < eat ? "short" : "" }, ico(r.icon), h("b", short(Math.floor(S.res[r.id])))))),
    h("div.time", h("span.when", { title: `${SEASONS[sim.season]}, day ${sim.day}` }, ico(WEATHER[S.weather.id] === "sun" && night ? "moon" : WEATHER[S.weather.id] ?? "sun"), h("span", h("b", clock(sim.hour)), h("small", `${SEASONS[sim.season]} ${sim.day}`))),
      h("div.speeds", { role: "group", "aria-label": "Speed" }, [[0, "pause"], [1, "1×"], [2, "2×"], [4, "4×"]].map(([n, l]) => h("button.speed", { key: n, type: "button", class: G.speed === n ? "on" : "", "aria-pressed": String(G.speed === n), title: n ? `Speed ${n}` : "Pause (Space)", "aria-label": n ? `Speed ${n}` : "Pause", onclick: () => G.setSpeed(n) }, n ? l : ico("pause")))),
      h("button.speed.cycle", { type: "button", "aria-label": `Speed ${G.lastSpeed}`, class: G.speed ? "on" : "", onclick: () => G.setSpeed(G.speed ? { 1: 2, 2: 4, 4: 1 }[G.speed] : G.lastSpeed) }, `${G.lastSpeed}×`),
      h("button.speed.snd", { type: "button", title: G.settings.sound ? "Sound on" : "Sound off", "aria-label": "Sound", "aria-pressed": String(!!G.settings.sound), onclick: () => G.set("sound", !G.settings.sound) }, ico(G.settings.sound ? "music" : "mask")), h("button.speed.keep", { type: "button", title: "Saved games (L)", "aria-label": "Saved games", onclick: () => G.toggle("saves") }, ico("save")), h("button.speed", { type: "button", title: "Menu", "aria-label": "Menu", onclick: () => G.toggle("menu") }, ico("gear"))));
}
function dock(G) {
  const { sim, reg } = G, M = sim.S.mayor, watching = G.stage.zone !== "town"; const on = (k) => (k === "road" ? G.tool?.k === "road" : G.panel === k) || (k === "build" && G.tool?.k === "build");
  return h("nav.dock", { key: "dock", "aria-label": "Tools" }, !watching && h("div.tools", TOOLS.map(([k, name, i, key]) => h("button.tool", { key: k, type: "button", class: on(k) ? "on" : "", title: `${name} (${key})`, "aria-label": name, onclick: () => (k === "road" ? G.startRoad() : G.toggle(k)) }, ico(i, 36), h("span", name), k === "mayor" && M.points > 0 && h("i.dot", String(M.points)), k === "town" && sim.rankNeeds()?.ok && h("i.dot", "!")))),
    h("div.powers", h("div.influence", { title: `Influence ${Math.floor(M.influence)} of 100` }, bar(M.influence / 100, "gold", `Influence ${Math.floor(M.influence)}`)), h("div.row", reg.all("powers").map((p, i) => { const st = powerState(sim, p.id); return h("button.cast", { key: p.id, type: "button", class: [st.locked && "locked", st.ready && "ready", G.tool?.id === p.id && "on"].filter(Boolean).join(" "), title: `${p.name} (${i + 1}). ${p.text} ${st.locked ? `At mayor level ${p.lvl}.` : `${p.cost} influence.`}`, "aria-label": p.name, onclick: () => G.startPower(p.id) }, ico(p.icon, 36), st.wait > 0 && h("i.wait", { style: `height:${Math.round((st.wait / p.cooldown) * 100)}%` }), h("small", st.locked ? `L${p.lvl}` : st.wait > 0 ? `${Math.ceil(st.wait)}s` : String(i + 1))); }))));
}
/** For fingers: turn and zoom the view, as Q, E, + and - do. */
const pad = (G) => { const key = (name, i, act, cls = "") => h("button.speed", { key: name, type: "button", class: cls, title: name, "aria-label": name, onclick: () => { G.sound("click"); act(G.stage.cam); } }, ico(i)); return h("div.pad", { key: "pad", role: "group", "aria-label": "The view" }, key("Turn the view left", "turn", (c) => c.turn(-1), "mirror"), key("Turn the view right", "turn", (c) => c.turn(1)), key("Zoom out", "minus", (c) => c.zoomBy(-1)), key("Zoom in", "plus", (c) => c.zoomBy(1))); };
function hint(G) {
  const t = G.tool; if (!t) return null; const { sim, reg } = G, stop = btn("Stop", () => G.stopTool(), { key: "stop" });
  if (t.k === "build") { const d = reg.get("buildings", t.def); return h("div.hint", { key: "hint" }, h("strong", d.name), P.price(G, sim.priceOf(t.def)), G.touch && t.at && btn("Place", () => G.placeAt(t.at), { icon: "hammer", tone: "gold", off: !t.at.ok }), btn("Turn", () => G.rotate(), { icon: "turn" }), stop, G.touch && h("small", "Tap the ground to choose a spot")); }
  if (t.k === "road") return h("div.hint", { key: "hint" }, h("strong", "Roads"), btn("Lay, 2 gold", () => { t.on = true; G.refresh(); }, { icon: "road", tone: t.on ? "gold" : "" }), btn("Lift", () => { t.on = false; G.refresh(); }, { icon: "trash", tone: t.on ? "" : "gold" }), stop, h("small", G.touch ? "Drag one finger along the ground. Two move the view." : "Drag along the ground. Everyone walks faster on a road."));
  const p = reg.get("powers", t.id); return h("div.hint", { key: "hint" }, h("strong", p.name), h("small", G.touch ? "Tap where it should land" : "Click where it should land"), stop);
}
const alerts = (G) => { const { sim, reg } = G, S = sim.S, out = []; const add = (key, tone, i, text, act, label) => out.push(h("div.alert", { key, class: tone }, ico(i), h("span.grow", text), act && btn(label, act, { tone: "mini" })));
  if (S.raid) { const d = reg.get("dungeons", S.raid.d), n = S.actors.filter((a) => a.side === "foe" && a.zone === "town" && a.hp > 0).length; add("raid", "bad", "skull", S.raid.phase === "warn" ? `Raiders from ${d.name} in ${Math.ceil(S.raid.t)}s` : `Raid from ${d.name}: ${n} left`, () => G.showRaid(), "Show me"); }
  else if (S.raids.next - S.time < DAY * RAID.warn) add("raidsoon", "", "bell", `Raid in about ${Math.max(1, Math.round(((S.raids.next - S.time) / DAY) * 24))} hours`, () => G.open("dungeons"), "See");
  for (const r of S.runs) { const b = r.boss && S.actors.find((a) => a.zone === r.id && a.boss && a.hp > 0); if (b && G.lensRun() !== r) add(`boss${r.id}`, "", "skull", `A party is fighting ${reg.get("bosses", b.def).name}`, () => G.watch(r.id), "Watch"); }
  if (S.letters.open) add("letter", "", "scroll", reg.find("events", S.letters.open)?.title ?? "A letter", () => G.open("letter"), "Read"); if (sim.rankNeeds()?.ok) add("rank", "good", "crown", `Ready to become a ${sim.rankNeeds().next.name.toLowerCase()}`, () => G.open("town"), "See"); const ruin = S.buildings.filter((b) => b.ruined); if (ruin.length) add("ruin", "bad", "hammer", ruin.length > 1 ? `${ruin.length} buildings in ruins` : `The ${sim.bdef(ruin[0]).name.toLowerCase()} is in ruins`, () => G.pick({ b: ruin[0].id }, true), "Repair");
  if (S.res.food < Math.round(sim.villagers().length * 0.8) && sim.villagers().length > 5) add("food", "bad", "wheat", "Food is running out", () => G.goalBuild("farm"), "Farm"); return out; };

const helper = (G) => { const s = G.reg.all("scenes").find((q) => q.on === `help:${G.panel}`); return s && ask(G, s.lines[0].who, `What is this? Ask ${G.reg.get("speakers", s.lines[0].who).name}`, () => G.explain(G.panel)); };
export function hud(G) {
  const watching = G.stage.zone !== "town", p = panel(G), small = innerWidth <= 860 || innerHeight <= 520;
  return [ top(G), !watching && h("aside.left", { key: "left" }, alerts(G), h("div.goals", { class: G.goalsShut ? "shut" : "" }, h("button.goalhead", { type: "button", "aria-expanded": String(!G.goalsShut), onclick: () => { G.goalsShut = !G.goalsShut; G.refresh(); } }, ico("star"), "Goals"), !G.goalsShut && ask(G, "steward", "Ask Elowen about the goals", () => G.explain("goals")), !G.goalsShut && P.goals(G)), small && peek(G)), watching && party(G), watching && against(G), !watching && !small && !p && peek(G),
    h("div.diary", { key: "diary", "aria-live": "polite" }, G.notes.map((n) => h("button.note", { key: n.id, type: "button", class: n.tone, onclick: () => (n.at ? G.show(n.at) : G.open("diary")) }, ico(n.icon ?? "scroll"), h("span", n.text)))),
    hint(G), dock(G), talk(G), G.touched && pad(G), G.banner && h("div.banner", { key: `ban${G.banner.id}`, class: G.banner.tone, role: "status" }, ico(G.banner.icon ?? "flag", 48), h("span", G.banner.text)),
    p && h("section.panel", { key: "panel", class: `p-${G.panel ?? "x"}`, "aria-label": p.title }, h("div.head", h("h2", p.title), h("span.grow"), helper(G), h("button.x", { type: "button", "aria-label": "Close", title: "Close (Escape)", onclick: () => G.close() }, "×")), h("div.body", { key: G.panelKey() }, p.body)) ];
}
export function panel(G) {
  const { sim } = G; if (G.panel === "select") { const s = G.select; if (!s) return null; if (s.b) { const b = sim.building(s.b); return b ? P.building(G, b) : null; } if (s.a) { const a = sim.actor(s.a); return a ? P.person(G, a) : null; } if (s.d) return P.dungeons(G); return null; }
  if (G.panel === "saves") return saves(G); return G.panel && P[G.panel] ? P[G.panel](G) : null;
}
