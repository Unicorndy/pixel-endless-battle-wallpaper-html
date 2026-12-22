// Who speaks up, when, and in what order. Nothing here touches the page: ui/talk.js draws what `now` holds. What they say is content
// (packs/base/story.js); what a town has already been told is kept in its save (S.heard), so nobody repeats a lesson.

import { DAY } from "./sim/sim.js";
import { bossOf } from "./sim/delve.js";

const PACE = 52; // letters a second
/** Every line of a scene, whichever of its versions is told. */
export const linesOf = (scene) => [...(scene.lines ?? []), ...(scene.any ?? []).flat()];
/** Put names in a line: {town}, {dungeon}... A word nobody knows is left out. */
export const fill = (text, words) => text.replace(/\{(\w+)\}/g, (_, k) => words[k] ?? "").replace(/ {2,}/g, " ").trim();
/** The first scene that fits a moment and has not been told, or null. */
export function sceneFor(reg, heard, on, info = {}) { return reg.all("scenes").find((s) => s.on === on && (s.again || !heard[s.id]) && Object.entries(s.when ?? {}).every(([k, v]) => info[k] === v)) ?? null; }

export class Talk {
  /** G: the game in the page (app.js). voice(id, line start): called every few letters. rand: 0..1. */
  constructor(G, { voice = () => {}, rand = Math.random } = {}) { this.G = G; this.voice = voice; this.rand = rand; this.clear(); }
  clear() { this.queue = []; this.now = null; this.gap = 0.8; this.pulse = 0; this.was = {}; }
  get line() { return this.now?.lines[this.now.i] ?? null; }
  get done() { return !this.now || this.now.shown >= this.line.text.length; }
  /** The game stands still while something that matters is being read. */
  get holding() { return !!this.now?.hold; }

  words(info) {
    const { sim, reg } = this.G, S = sim.S, q = sim.rankNeeds(), D = info.d && reg.find("dungeons", info.d), B = (info.boss ?? (info.d && bossOf(sim, info.d))) || null, b = B && reg.find("bosses", B);
    return { mayor: S.mayor.name, town: S.name, dungeon: D?.name ?? "the dungeon", boss: b?.name ?? "", title: b?.title?.toLowerCase() ?? "", hero: info.hero ?? "", item: info.item ?? "", champ: info.champ ?? "", foe: info.foe ?? "", rank: (info.ready ? q?.next.name : sim.rank.name)?.toLowerCase() ?? "", n: info.n ?? "" };
  }
  /** Something has happened. If there is a scene for it, it is told, or waits its turn. Returns the scene's id, or null. */
  tell(on, info = {}) {
    const { G } = this, S = G.sim.S, guide = G.settings.guide, asked = on.startsWith("help:"); S.heard ??= {}; if (guide === "off" && !asked) return null;
    const s = sceneFor(G.reg, S.heard, on, { silent: !G.settings.sound, ...info }); if (!s || (guide === "key" && !s.key && !asked)) return null;
    this.put(s, info, { asked, urgent: on === "raid:warn" }); return s.id;
  }
  put(s, info = {}, how = {}) {
    const S = this.G.sim.S, lines = s.any ? s.any[Math.floor(this.rand() * s.any.length) % s.any.length] : s.lines; if (s.id) S.heard[s.id] = (S.heard[s.id] ?? 0) + 1;
    this.add({ id: s.id, hold: !!s.hold, then: s.then, info, lines: lines.map((l) => ({ ...l, text: fill((this.G.touch && l.touch) || l.text, this.words(info)) })), ...how });
  }
  add(item) {
    if (item.asked) { this.queue = this.queue.filter((q) => !q.asked); this.now = null; this.queue.unshift(item); this.gap = 0; }
    else if (item.urgent) { this.queue = this.queue.filter((q) => q.hold || q.kind !== "goal"); if (this.now && !this.now.hold) this.now = null; this.queue.unshift(item); this.gap = 0; }
    else { if (item.kind === "goal") this.queue = this.queue.filter((q) => q.kind !== "goal"); if (this.queue.length < 4) this.queue.push(item); }
    this.G.refresh();
  }
  /** A goal is met: whoever set it says well done, and the next one is explained. */
  goalMet(id) {
    const { G } = this, S = G.sim.S; S.heard ??= {}; if (G.settings.guide === "off") return; const o = G.reg.find("objectives", id), who = G.reg.find("speakers", o?.who ?? "steward"); if (!who) return; const lines = [], w = this.words({}), praise = who.praise ?? ["Well done, {mayor}!"];
    lines.push({ who: who.id, mood: "glad", text: fill(`${praise[Math.floor(this.rand() * praise.length) % praise.length]} ${reward(G.reg, o.reward)}`, w) }); const next = this.nextGoal(); if (next) lines.push(next); this.add({ kind: "goal", lines });
  }
  /** The newest goal nobody has explained yet, as a line. */
  nextGoal() { const { G } = this, S = G.sim.S, o = S.goals.active.map((id) => G.reg.find("objectives", id)).filter((q) => q?.say && !S.heard[q.id])[0]; if (!o) return null; S.heard[o.id] = 1; return this.goalLine(o); }
  goalLine(o) { return { who: o.who ?? "steward", mood: "calm", text: fill(o.say ?? `${o.text}.`, this.words({})), act: { label: "Show me", do: "goal", id: o.id } }; }
  /** Asked for: go through the goals one at a time. */
  goals() { const { G } = this, S = G.sim.S; S.heard ??= {}; const list = S.goals.active.map((id) => G.reg.find("objectives", id)).filter(Boolean); for (const o of list) S.heard[o.id] = 1; this.add({ asked: true, lines: list.length ? list.map((o) => this.goalLine(o)) : [{ who: "steward", mood: "glad", text: fill("Every goal on my list is ticked, {mayor}. From here on, we make up our own.", this.words({})) }] }); }

  // ---------------------------------------------------------------- turning the pages
  start(q) { this.now = { ...q, i: 0, shown: 0, t: 0, said: 0 }; this.G.refresh(); }
  /** A tap: finish the sentence, or go on. */
  tap() { if (!this.now) return; if (!this.done) { this.now.shown = this.line.text.length; this.G.refresh(); } else this.next(); }
  next() { const n = this.now; if (!n) return; if (n.i + 1 < n.lines.length) { Object.assign(n, { i: n.i + 1, shown: 0, t: 0, said: 0 }); this.G.refresh(); } else this.end(); }
  end() { const n = this.now; this.now = null; this.gap = 0.7; if (n?.then) { const s = this.G.reg.find("scenes", n.then); if (s && !this.G.sim.S.heard[s.id] && this.G.settings.guide === "all") this.put(s, n.info); } this.G.refresh(); }
  act() { const a = this.line?.act, info = this.now?.info ?? {}; this.end(); if (a) this.G.act(a, info); }
  /** still: fonts and motion are to be kept quiet, so the words appear at once. room: whether an ordinary remark may come up now. */
  step(dt, { still = false, room = true } = {}) {
    if ((this.pulse += dt) > 1) { this.pulse = 0; this.watch(); } const n = this.now;
    if (!n) { if (this.queue.length && (this.gap -= dt) <= 0) { const q = this.queue[0]; if (room || q.urgent || q.asked || q.hold) { this.queue.shift(); this.start(q); } } return; }
    const { text, who } = this.line; if (n.shown < text.length) { n.shown = still ? text.length : Math.min(text.length, n.shown + dt * PACE); if (n.shown - n.said > 3.5) { n.said = n.shown; if (/\w/.test(text[Math.floor(n.shown) - 1] ?? "")) this.voice(this.G.reg.get("speakers", who).voice); } if (n.shown >= text.length) this.G.refresh(); return; }
    n.t += dt; if (n.t > (n.hold ? 60 : 4 + text.length * 0.06)) this.next(); // nobody there: do not keep the town waiting for ever
  }
  /** Things that are true rather than things that happen: looked at once a second, and told when they become so. */
  watch() {
    const { sim } = this.G, S = sim.S, W = this.was, turn = (k, on) => { const was = W[k]; W[k] = on; return on && was === false; };
    if (turn("ready", !!sim.rankNeeds()?.ok)) this.tell("rank:ready", { ready: true }); if (turn("hungry", S.res.food < Math.round(sim.villagers().length * 0.8) && sim.villagers().length > 5)) this.tell("hungry");
    if (turn("perk", S.mayor.points > 0)) this.tell("perk"); if (turn("sale", (S.stats.sales ?? 0) > 0)) this.tell("sale");
    const day = Math.floor(S.time / DAY); if (turn(`tip${day}`, sim.hour > 11 && sim.hour < 17) && !S.raid && !this.now && !this.queue.length) this.tell("tip");
  }
}
const reward = (reg, r = {}) => { const list = Object.entries(r).map(([k, n]) => `${n.toLocaleString("en")} ${reg.find("resources", k)?.name.toLowerCase() ?? k}`); return list.length ? `That's ${list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0]} for the town.` : ""; };
