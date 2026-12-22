// Watching the dungeons: the small live window over the town, and everything around a fight when it fills the screen: who is doing
// what, what they are up against, and what has just happened.

import { plural, short } from "../core/util.js";
import { potionCount } from "../sim/people.js";
import { ASK, bossOf, champName, deeds } from "../sim/delve.js";
import { h } from "./dom.js";
import { bar, btn, ico } from "./panels.js";

const partyOf = (G, run) => run.party.map((i) => G.sim.actor(i)).filter(Boolean);
const nameOf = (G, a) => (!a ? null : a.kind === "adv" || a.kind === "vil" ? a.name.split(" ")[0] : a.boss ? G.sim.defOf(a).name : `the ${champName(G.sim, a).toLowerCase()}`);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const sideOf = (G, run) => (run.side?.id ? G.reg.find("rooms", run.side.id) : null);
const place = (G, run) => { const d = G.reg.get("dungeons", run.d), s = sideOf(G, run); if (s) return `Floor ${run.floor} of ${d.floors}, ${s.name.toLowerCase()}`; return `Floor ${run.floor} of ${d.floors}, ${run.boss ? "the boss" : `room ${run.room} of ${d.rooms}`}`; };
const facePic = (G, a, size = 24) => h("img.face", { src: G.picture("classes", a.def, { w: size, h: size, seed: a.seed, gear: a.gear, face: true }), alt: "", width: size * 2, height: size * 2 });
const life = (a) => (a.hp / a.maxHp < 0.35 ? "bad" : "good");

/** What someone in a dungeon is doing this moment, in a few words. */
export function doing(G, run, a) {
  const { sim, reg } = G; if (a.hp <= 0) return "Has fallen"; if (a.status.some((s) => reg.get("statuses", s.id).stun)) return cap(`${reg.get("statuses", a.status.find((s) => reg.get("statuses", s.id).stun).id).name.toLowerCase()}!`);
  if (run.phase === "enter") return "Going in"; if (run.phase === "clear") return "Catching their breath"; if (run.phase === "ask") return "Waiting for your word"; if (run.phase === "rest") return "Resting by the fire"; if (run.phase === "visit") return "Taking a closer look"; const foe = sim.actor(a.target), who = foe?.hp > 0 ? nameOf(G, foe) : null;
  if (a.cast) { const ab = reg.get("abilities", a.cast.id); if (["heal", "buff", "summon"].includes(ab.kind)) return ab.name; if (who) return `${ab.name} at ${who}`; return ab.name; } return who ? `Facing ${who}` : "Looking around";
}

/** The way they have come, a mark for each room: a sword for a fight, the room's own sign for anything else. */
const trail = (G, run) => { const all = run.trail ?? []; if (!all.length) return null; const of = (k) => (k === "fight" ? ["sword", "A fight"] : k === "boss" ? ["skull", "The boss"] : [G.reg.find("rooms", k)?.icon ?? "quest", G.reg.find("rooms", k)?.name ?? "A room"]), shown = all.slice(-9); return h("div.trail", { title: "The rooms so far" }, all.length > shown.length && h("small", `+${all.length - shown.length}`), shown.map((k, i) => h("span", { key: all.length - shown.length + i, class: i === shown.length - 1 ? "now" : "", title: of(k)[1] }, ico(of(k)[0])))); };
const WHY = { goal: (G, run) => `This is as deep as we meant to go. Shall we go down to floor ${Math.min(run.floor + 1, G.reg.get("dungeons", run.d).floors)}?`, boss: (G, run) => `${G.reg.get("bosses", bossOf(G.sim, run.d)).name} is behind the next door. Do we go in?`, hurt: () => "That went badly. Do we go on like this?" };
/** A party that does not know what to do asks the mayor: three answers, and a while to give one. */
export function question(G) {
  const run = G.sim.S.runs.find((r) => r.phase === "ask" && r.id === G.stage.zone) ?? G.sim.S.runs.find((r) => r.phase === "ask"); if (!run) return null; const d = G.reg.get("dungeons", run.d), list = partyOf(G, run), up = list.filter((a) => a.hp > 0), pots = up.reduce((s, a) => s + potionCount(a), 0), say = (what, word) => { const r = G.sim.decide(run.id, what); G.sound(r.ok ? "click" : "no"); if (r.ok) G.say(word, "good", d.icon); else G.say(r.why, "bad"); G.refresh(); };
  return h("section.question", { key: `ask-${run.id}`, role: "group", "aria-label": `${d.name}: the party asks you` },
    h("div.row", ico(d.icon, 36), h("div.grow", h("small", `${up[0]?.name.split(" ")[0] ?? "They"} asks from ${d.name}`), h("p", WHY[run.ask.why]?.(G, run) ?? WHY.hurt()))),
    h("div.row", h("div.faces.grow", list.map((a) => h("span.mug", { key: a.id, class: a.hp > 0 ? "" : "down", title: a.name }, facePic(G, a, 18), bar(a.hp / a.maxHp, life(a))))), h("span.chip", { title: "Potions left" }, ico("potion"), String(pots)), h("span.chip", { title: "Gold carried" }, ico("gold"), short(run.gold))),
    h("div.answers", btn("Push on", () => say("on", "They push on, and stand a little taller"), { icon: "sword", tone: "gold", title: "They go on, heartened by your trust" }), btn("Rest", () => say("rest", "They make camp for a while"), { icon: "bed", title: "They heal by a campfire. Something may find them" }), btn("Turn back", () => say("back", "They are coming home"), { icon: "house", title: "They come home with what they have" })),
    h("div.fuse", { title: "Without an answer they decide for themselves" }, h("i", { style: `width:${Math.round((run.ask.left / ASK) * 100)}%` })), run.id !== G.stage.zone && h("button.look", { type: "button", onclick: () => G.watch(run.id) }, ico("eye"), "See how they are"));
}
/** The name of a boss, while the view is on it. */
export function bossCard(G) { const s = G.stage.shot, run = s && G.sim.S.runs.find((r) => r.id === G.stage.zone), b = run && G.sim.actor(run.bossId); if (!b) return null; const d = G.reg.get("bosses", b.def); return h("div.bosscard", { key: "bosscard", role: "status" }, h("small", G.reg.get("dungeons", run.d).name), h("strong", d.name), h("span", d.title), G.sim.S.bosses[b.def] ? null : h("em", "Never beaten")); }

/** The live window over the town. app.js draws the picture into the hole marked .lens. */
export function peek(G) {
  const { sim, reg } = G, S = sim.S, run = G.lensRun(); if (!run) return null; const d = reg.get("dungeons", run.d), open = G.settings.lens, party = partyOf(G, run), foes = S.actors.filter((a) => a.zone === run.id && a.side === "foe" && a.hp > 0).length;
  return h("section.peek", { key: "peek", class: open ? "" : "shut", "aria-label": "In the dungeons now" },
    h("div.row", ico(d.icon), h("span.grow", h("strong", d.name), h("small", run.boss ? "Facing the boss!" : open ? place(G, run) : `${plural(party.filter((a) => a.hp > 0).length, "adventurer")}, ${foes ? `${plural(foes, "enemy", "enemies")} left` : "room clear"}`)), S.runs.length > 1 && open && h("button.mini", { type: "button", title: "Another party", "aria-label": "Another party", onclick: () => G.nextLens() }, `${S.runs.indexOf(run) + 1}/${S.runs.length}`), !open && btn("Watch", () => G.watch(run.id), { icon: "eye", tone: "gold mini" }), h("button.mini", { type: "button", title: open ? "Hide the picture" : "Show the fight here", "aria-label": open ? "Hide the picture" : "Show the fight here", "aria-expanded": String(open), onclick: () => G.set("lens", !open) }, open ? "-" : "+")),
    open && h("button.lens", { type: "button", title: "Watch it full size (V)", "aria-label": `Watch the fight in ${d.name}`, onclick: () => G.watch(run.id) }, h("span.tag", ico("eye"), "Watch")),
    open && h("div.faces", party.map((a) => h("span.mug", { key: a.id, class: a.hp > 0 ? "" : "down", title: `${a.name}: ${doing(G, run, a)}` }, facePic(G, a, 18), bar(a.hp / a.maxHp, life(a))))));
}

/** Left of a fight that fills the screen: where they are, and each of the party. */
export function party(G) {
  const { sim, reg } = G, S = sim.S, run = S.runs.find((r) => r.id === G.stage.zone); if (!run) return null; const d = reg.get("dungeons", run.d), list = partyOf(G, run), boss = run.boss && S.actors.find((a) => a.zone === run.id && a.boss), foes = S.actors.filter((a) => a.zone === run.id && a.side === "foe" && a.hp > 0).length;
  return h("section.watch", { key: "watch" }, h("div.row", btn("Back to town", () => G.watch("town"), { icon: "house", tone: "gold" }), S.runs.length > 1 && btn("Next party", () => G.nextRun(), { icon: "eye", title: "Next party (V)" })),
    h("div.box", h("h3", d.name), h("small", place(G, run) + (foes ? `, ${foes} left` : "")), h("div.row", h("span.chip", { title: "Gold carried" }, ico("gold"), short(run.gold)), Object.entries(run.res).filter(([, n]) => n).map(([r, n]) => h("span.chip", { key: r }, ico(reg.get("resources", r).icon), String(n)))), trail(G, run)),
    h("div.party", { class: list.length > 3 ? "many" : "" }, list.map((a) => { const did = deeds(run, a), many = list.length > 3, done = h("span.did", h("span.chip", { title: "Damage done" }, ico("sword"), short(did.damage)), did.healed > 0 && h("span.chip", { title: "Health restored" }, ico("heart"), short(did.healed)), !many && h("span.chip", { title: "Kills" }, ico("skull"), String(did.kills)), !many && h("span.chip", { title: "Potions left" }, ico("potion"), String(potionCount(a)))); return h("button.mate", { key: a.id, type: "button", class: a.hp > 0 ? "" : "down", title: `${a.name}, level ${a.lvl} ${sim.defOf(a).name.toLowerCase()}`, onclick: () => G.pick({ a: a.id }, true) }, facePic(G, a),
      h("span.grow", h("span.who", h("span", a.name.split(" ")[0]), many ? done : h("small", `${a.lvl} ${sim.defOf(a).name.toLowerCase()}`)), bar(a.hp / a.maxHp, life(a)), h("small.doing", doing(G, run, a)), !many && done)); })),
    boss && !G.stage.shot && h("div.bossbar", { key: "boss" }, h("strong", reg.get("bosses", boss.def).name), h("small", reg.get("bosses", boss.def).title), bar(boss.hp / boss.maxHp, "bad", `${short(Math.ceil(boss.hp))}`)));
}

/** Right of it: the enemies, and a running account. */
export function against(G) {
  const { sim, reg } = G, run = sim.S.runs.find((r) => r.id === G.stage.zone); if (!run || G.panel) return null; const foes = sim.S.actors.filter((a) => a.zone === run.id && a.side === "foe" && a.hp > 0 && !a.boss), show = foes.slice(0, 6);
  return h("section.against", { key: "against" }, show.length > 0 && h("div.box", h("h3", "Enemies"), show.map((a) => h("button.foe", { key: a.id, type: "button", onclick: () => G.pick({ a: a.id }) }, h("span.who", h("span", a.champ ? { class: "champ", style: `color:${reg.find("champions", a.champ)?.color}` } : null, champName(sim, a)), h("small", `level ${a.lvl}`)), bar(a.hp / a.maxHp, "bad"), a.status.length > 0 && h("small.doing", a.status.map((s) => reg.get("statuses", s.id).name).join(", ")))), foes.length > show.length && h("small", `and ${foes.length - show.length} more`)),
    G.account.length > 0 && h("div.box.account", { "aria-live": "off" }, h("h3", "The fight"), h("ul", G.account.slice(-7).map((l) => h("li", { key: l.id, class: l.tone }, l.text)))));
}

/** One event of a fight as a line of the account, or null if it is not worth one. */
export function tell(G, e) {
  if (e.k === "tale") return { text: e.text, tone: e.tone ?? "gold" }; if (e.k === "room") return { text: `${G.reg.get("rooms", e.id).name}`, tone: "gold" }; if (e.k === "champ") { const m = G.sim.actor(e.id); return m && !e.felled ? { text: `${cap(champName(G.sim, m))}!`, tone: "bad" } : null; }
  const { sim, reg } = G, a = sim.actor(e.id), by = sim.actor(e.by), name = nameOf(G, a); if (!name) return null;
  if (e.k === "skill") return { text: `${cap(name)}: ${e.name}`, tone: a.side === "foe" ? "bad" : "gold" };
  if (e.k === "hit") return e.crit && by ? { text: `${cap(nameOf(G, by))} hits ${name} hard, ${e.n}`, tone: by.side === "foe" ? "bad" : "" } : null;
  if (e.k === "die") return a.side === "foe" ? { text: by ? `${cap(nameOf(G, by))} beats ${name}` : `${cap(name)} is beaten`, tone: "good" } : { text: by ? `${cap(name)} falls to ${nameOf(G, by)}` : `${cap(name)} falls`, tone: "bad" };
  if (e.k === "drink") return { text: `${cap(name)} drinks a ${reg.get("items", e.item).name.toLowerCase()}`, tone: "" }; if (e.k === "level") return { text: `${cap(name)} is now level ${e.lvl}`, tone: "good" }; if (e.k === "enrage") return { text: `${cap(name)} is furious`, tone: "bad" }; return null;
}
