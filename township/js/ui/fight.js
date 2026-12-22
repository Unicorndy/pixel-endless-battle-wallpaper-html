// Watching the dungeons: the small live window over the town, and everything around a fight when it fills the screen: who is doing
// what, what they are up against, and what has just happened.

import { plural, short } from "../core/util.js";
import { potionCount } from "../sim/people.js";
import { deeds } from "../sim/delve.js";
import { h } from "./dom.js";
import { bar, btn, ico } from "./panels.js";

const partyOf = (G, run) => run.party.map((i) => G.sim.actor(i)).filter(Boolean);
const nameOf = (G, a) => (!a ? null : a.kind === "adv" || a.kind === "vil" ? a.name.split(" ")[0] : a.boss ? G.sim.defOf(a).name : `the ${G.sim.defOf(a).name.toLowerCase()}`);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const place = (G, run) => { const d = G.reg.get("dungeons", run.d); return `Floor ${run.floor} of ${d.floors}, ${run.boss ? "the boss" : `room ${run.room} of ${d.rooms}`}`; };
const facePic = (G, a, size = 24) => h("img.face", { src: G.picture("classes", a.def, { w: size, h: size, seed: a.seed, gear: a.gear, face: true }), alt: "", width: size * 2, height: size * 2 });
const life = (a) => (a.hp / a.maxHp < 0.35 ? "bad" : "good");

/** What someone in a dungeon is doing this moment, in a few words. */
export function doing(G, run, a) {
  const { sim, reg } = G; if (a.hp <= 0) return "Has fallen"; if (a.status.some((s) => reg.get("statuses", s.id).stun)) return cap(`${reg.get("statuses", a.status.find((s) => reg.get("statuses", s.id).stun).id).name.toLowerCase()}!`);
  if (run.phase === "enter") return "Going in"; if (run.phase === "clear") return "Catching their breath"; const foe = sim.actor(a.target), who = foe?.hp > 0 ? nameOf(G, foe) : null;
  if (a.cast) { const ab = reg.get("abilities", a.cast.id); if (["heal", "buff", "summon"].includes(ab.kind)) return ab.name; if (who) return `${ab.name} at ${who}`; return ab.name; } return who ? `Facing ${who}` : "Looking around";
}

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
    h("div.box", h("h3", d.name), h("small", place(G, run) + (foes ? `, ${foes} left` : "")), h("div.row", h("span.chip", { title: "Gold carried" }, ico("gold"), short(run.gold)), Object.entries(run.res).filter(([, n]) => n).map(([r, n]) => h("span.chip", { key: r }, ico(reg.get("resources", r).icon), String(n))))),
    h("div.party", { class: list.length > 3 ? "many" : "" }, list.map((a) => { const did = deeds(run, a), many = list.length > 3, done = h("span.did", h("span.chip", { title: "Damage done" }, ico("sword"), short(did.damage)), did.healed > 0 && h("span.chip", { title: "Health restored" }, ico("heart"), short(did.healed)), !many && h("span.chip", { title: "Kills" }, ico("skull"), String(did.kills)), !many && h("span.chip", { title: "Potions left" }, ico("potion"), String(potionCount(a)))); return h("button.mate", { key: a.id, type: "button", class: a.hp > 0 ? "" : "down", title: `${a.name}, level ${a.lvl} ${sim.defOf(a).name.toLowerCase()}`, onclick: () => G.pick({ a: a.id }, true) }, facePic(G, a),
      h("span.grow", h("span.who", h("span", a.name.split(" ")[0]), many ? done : h("small", `${a.lvl} ${sim.defOf(a).name.toLowerCase()}`)), bar(a.hp / a.maxHp, life(a)), h("small.doing", doing(G, run, a)), !many && done)); })),
    boss && h("div.bossbar", { key: "boss" }, h("strong", reg.get("bosses", boss.def).name), h("small", reg.get("bosses", boss.def).title), bar(boss.hp / boss.maxHp, "bad", `${short(Math.ceil(boss.hp))}`)));
}

/** Right of it: the enemies, and a running account. */
export function against(G) {
  const { sim, reg } = G, run = sim.S.runs.find((r) => r.id === G.stage.zone); if (!run || G.panel) return null; const foes = sim.S.actors.filter((a) => a.zone === run.id && a.side === "foe" && a.hp > 0 && !a.boss), show = foes.slice(0, 6);
  return h("section.against", { key: "against" }, show.length > 0 && h("div.box", h("h3", "Enemies"), show.map((a) => h("button.foe", { key: a.id, type: "button", onclick: () => G.pick({ a: a.id }) }, h("span.who", h("span", sim.defOf(a).name), h("small", `level ${a.lvl}`)), bar(a.hp / a.maxHp, "bad"), a.status.length > 0 && h("small.doing", a.status.map((s) => reg.get("statuses", s.id).name).join(", ")))), foes.length > show.length && h("small", `and ${foes.length - show.length} more`)),
    G.account.length > 0 && h("div.box.account", { "aria-live": "off" }, h("h3", "The fight"), h("ul", G.account.slice(-7).map((l) => h("li", { key: l.id, class: l.tone }, l.text)))));
}

/** One event of a fight as a line of the account, or null if it is not worth one. */
export function tell(G, e) {
  const { sim, reg } = G, a = sim.actor(e.id), by = sim.actor(e.by), name = nameOf(G, a); if (!name) return null;
  if (e.k === "skill") return { text: `${cap(name)}: ${e.name}`, tone: a.side === "foe" ? "bad" : "gold" };
  if (e.k === "hit") return e.crit && by ? { text: `${cap(nameOf(G, by))} hits ${name} hard, ${e.n}`, tone: by.side === "foe" ? "bad" : "" } : null;
  if (e.k === "die") return a.side === "foe" ? { text: by ? `${cap(nameOf(G, by))} beats ${name}` : `${cap(name)} is beaten`, tone: "good" } : { text: by ? `${cap(name)} falls to ${nameOf(G, by)}` : `${cap(name)} falls`, tone: "bad" };
  if (e.k === "drink") return { text: `${cap(name)} drinks a ${reg.get("items", e.item).name.toLowerCase()}`, tone: "" }; if (e.k === "level") return { text: `${cap(name)} is now level ${e.lvl}`, tone: "good" }; if (e.k === "enrage") return { text: `${cap(name)} is furious`, tone: "bad" }; return null;
}
