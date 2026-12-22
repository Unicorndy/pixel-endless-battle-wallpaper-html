// The panels: each takes the game G and returns what it shows, described with h(). They read G.sim and act through its commands.

import { clamp, plural, short, sum } from "../core/util.js";
import { DAY, SEASONS } from "../sim/sim.js";
import { canReach, canUpgrade, catalogue, centre, grow, isOpen, priceTag, repairCost, staffing } from "../sim/town.js";
import { bossOf, canCall, canChart, floorLevel, raidFrom } from "../sim/delve.js";
import { averageLevel, capacity, potionCount, wishes, xpFor } from "../sim/people.js";
import { canChoose, goalProgress, mayorNeed, powerState } from "../sim/progress.js";
import { stats } from "../sim/combat.js";
import { h } from "./dom.js";
import { iconUrl } from "./art.js";
import { facePic } from "./talk.js";

export const ico = (id, size = 24, tint = null) => h("img.ico", { src: iconUrl(id, tint), width: size, height: size, alt: "", draggable: "false" });
export const bar = (f, tone = "", label = null) => h("div.bar", { class: tone }, h("i", { style: `width:${Math.round(clamp(f) * 100)}%` }), label !== null && h("b", label));
const row = (...k) => h("div.row", ...k), dim = (...k) => h("p.dim", ...k), lines = (...k) => h("div.stack", ...k);
export const btn = (label, onclick, { icon = null, tone = "", off = false, title = null, key = undefined } = {}) => h("button.btn", { class: tone, disabled: off, onclick, title, key, type: "button" }, icon && ico(icon), h("span", label));
const resIcon = (G, r) => (r === "gold" ? "gold" : G.reg.get("resources", r).icon);
export const price = (G, cost) => h("span.price", Object.entries(cost).filter(([, n]) => n).map(([r, n]) => h("span.chip", { class: (r === "gold" ? G.sim.S.gold : G.sim.S.res[r]) >= n ? "" : "short", title: r }, ico(resIcon(G, r)), String(n))));
const did = (G, res, good = null) => { if (!res.ok) G.say(res.why ?? "That can't be done", "bad"); else if (good) G.say(good, "good"); G.sound(res.ok ? "click" : "no"); G.refresh(); return res.ok; };
const pic = (G, kind, id, o) => h("img.pic", { src: G.picture(kind, id, o), alt: "", draggable: "false", width: (o.w ?? 72) * 2, height: (o.h ?? 72) * 2 });
const rankName = (G, i) => G.reg.all("ranks")[i].name.toLowerCase();
const table = (rows) => h("table", h("tbody", rows.filter(Boolean).map(([a, b, tone]) => h("tr", h("td", a), h("td.num", { class: tone ?? "" }, b)))));

// ---------------------------------------------------------------- build
const facts = (G, def, k = 1) => { const f = [], q = grow(k); if (def.homes) f.push(["house", `Homes for ${Math.floor(def.homes * q)}`]); if (def.beds) f.push(["bed", `${Math.floor(def.beds * q)} beds for adventurers`]); if (def.workers) f.push(["people", `Needs ${plural(def.workers, "villager")} to run`]); for (const [r, n] of Object.entries(def.produce ?? {})) f.push([resIcon(G, r), `About ${Math.round(n * q)} ${G.reg.get("resources", r).name.toLowerCase()} a day`]); if (def.beauty) f.push(["flower", `Beauty ${def.beauty}`]); if (def.tower) f.push(["bow", "Shoots at raiders"]); if (def.influence) f.push(["flag", "Influence returns faster"]); return f.map(([i, t]) => h("div.fact", ico(i === "flower" ? "tree" : i), h("span", t))); };
export function build(G) {
  const { sim, reg } = G, cat = G.tab.build ?? "homes", list = reg.all("buildings").filter((b) => b.category === cat && !b.fixed), sel = G.tool?.k === "build" ? reg.get("buildings", G.tool.def) : null;
  return { title: "Build", body: [
    h("div.tabs", { role: "tablist" }, reg.all("categories").map((c) => h("button.tab", { key: c.id, role: "tab", "aria-selected": String(c.id === cat), class: c.id === cat ? "on" : "", title: c.name, onclick: () => { G.tab.build = c.id; G.sound("click"); G.refresh(); } }, ico(c.icon), h("span", c.name)))),
    h("div.cards", list.map((d) => { const lock = (d.rank ?? 0) > sim.S.rank, n = sim.S.buildings.filter((b) => b.def === d.id).length, full = (d.unique && n > 0) || (d.max && n >= d.max), cost = sim.priceOf(d.id), poor = !sim.canAfford(cost);
      return h("button.card", { key: d.id, type: "button", class: [sel?.id === d.id && "on", (lock || full) && "locked", poor && "poor"].filter(Boolean).join(" "), disabled: lock || full, onclick: () => G.startBuild(d.id) }, pic(G, "building", d.id, { w: 72, h: 54 }), h("strong", d.name), lock ? h("span.lock", `At ${rankName(G, d.rank)}`) : full ? h("span.lock", d.unique ? "Built" : `${n} of ${d.max}`) : price(G, cost)); })),
    sel && h("div.box", h("h3", sel.name), h("p", sel.text), facts(G, sel), dim(G.touch ? "Tap the ground to place it." : "Click the ground to place it. R turns it, Escape stops.")),
  ] };
}

// ---------------------------------------------------------------- one building
export function building(G, b) {
  const { sim, reg } = G, def = sim.bdef(b), S = sim.S, up = canUpgrade(sim, b), hall = def.fixed, items = catalogue(sim, b), shown = hall ? clamp(1 + Math.floor(S.rank / 2), 1, 3) : b.level, open = isOpen(sim, b);
  const state = b.ruined ? ["In ruins", "bad"] : !b.done ? [`Being built, ${Math.floor(b.built * 100)}%`, ""] : !canReach(sim, b) ? ["No one can get to its door", "bad"] : (def.workers ?? 0) && staffing(sim, b) === 0 ? ["Shut: no villager to run it", "bad"] : def.workers ? [`Open, ${b.staff ?? 0} of ${def.workers} staff`, (b.staff ?? 0) < def.workers ? "" : "good"] : ["In good order", "good"];
  return { title: def.name, body: [
    h("div.hero", pic(G, "building", b.def, { w: 96, h: 80, level: shown, seed: b.seed }), lines(!hall && def.category !== "beauty" && h("p", `Level ${b.level} of 3`), h("p", { class: state[1] }, state[0]), !b.done && dim("Goes up faster while you stand near it."), b.sold > 0 && h("span.chip", ico("gold"), `${short(b.takings)}, ${plural(b.sold, "sale")}`))),
    h("p", def.text), facts(G, def, b.level),
    b.done && !b.ruined && (def.services ?? []).filter((s) => s.price).map((s) => h("div.fact", ico("gold"), h("span", `${{ rest: "A bed", fun: "An evening", heal: "A healing", train: "A lesson", bless: "A blessing", revive: "A resurrection" }[s.type] ?? "A visit"} costs ${Math.round(s.price * (1 + 0.6 * (b.level - 1)))} gold and up`))),
    items.length > 0 && h("div.box", h("h3", "On the shelves"), b.craft ? h("div.craft", ico(reg.get("items", b.craft.item).icon, 24, reg.get("items", b.craft.item).color), h("div.grow", h("small", `Making ${reg.get("items", b.craft.item).name.toLowerCase()}`), bar(b.craft.t / b.craft.T, "gold"))) : dim(b.lacks ? `Can't make more: out of ${b.lacks}.` : open ? "Well stocked for now." : "Nothing is being made."),
      h("div.shelf", items.map((it) => h("div.item", { key: it.id, class: b.stock[it.id] ? "" : "none", title: `${it.name}, ${priceTag(sim, it)} gold with tax. Made from ${Object.entries(it.cost).map(([r, n]) => `${n} ${reg.get("resources", r).name.toLowerCase()}`).join(" and ")}` }, ico(it.icon, 24, it.color), h("b", String(b.stock[it.id] ?? 0)), h("small", String(priceTag(sim, it)))))), b.level < 3 && dim(`Level ${b.level + 1} adds better goods.`)),
    h("div.acts", b.ruined && btn(`Repair for ${repairCost(sim, b).gold}`, () => did(G, sim.repair(b.id)), { icon: "hammer", tone: "gold" }),
      !b.ruined && !up.max && !hall && h("div.upgrade", h("div.row", btn(`Raise to level ${b.level + 1}`, () => did(G, sim.upgrade(b.id)), { icon: "up", tone: up.ok ? "gold" : "", off: !up.ok }), up.cost && price(G, up.cost)), !up.ok && dim(`${up.why}.`)),
      hall && btn("Open the town book", () => G.open("town"), { icon: "book", tone: "gold" }), def.id === "guild" && b.done && btn("Post a bounty", () => G.open("dungeons"), { icon: "scroll" }),
      !hall && (G.sure === `down${b.id}` ? h("div.row", btn("Pull it down", () => { G.sure = null; if (did(G, sim.demolish(b.id))) G.close(); }, { tone: "bad", icon: "trash" }), btn("Keep it", () => { G.sure = null; G.refresh(); })) : btn("Pull down", () => { G.sure = `down${b.id}`; G.refresh(); }, { icon: "trash", tone: "quiet" }))),
  ] };
}

// ---------------------------------------------------------------- people
const vital = (label, f, tone, right) => h("div.vital", h("small", label), bar(f, tone, right));
export function person(G, a) {
  const { sim, reg } = G, S = sim.S;
  if (a.kind === "mayor") return mayor(G);
  if (a.kind === "mob") { const d = sim.defOf(a); return { title: d.name, body: [h("div.hero", pic(G, a.boss ? "bosses" : "mobs", a.def, { w: 80, h: 80 }), lines(h("p", `Level ${a.lvl}${a.boss ? " boss" : ""}`), d.title && h("p", d.title), vital("Health", a.hp / a.maxHp, "bad", `${Math.ceil(a.hp)}/${a.maxHp}`))), h("p", d.text)] }; }
  const def = sim.defOf(a);
  if (a.kind === "vil") { const w = a.work && sim.building(a.work), home = a.home && sim.building(a.home); return { title: a.name, body: [h("div.hero", pic(G, "villagers", a.def, { w: 72, h: 80, seed: a.seed }), lines(h("p", def.name), h("p", w ? `Works at the ${sim.bdef(w).name.toLowerCase()}` : def.w ? "Too young to work" : "Has no work yet"), h("p", home ? `Lives in a ${sim.bdef(home).name.toLowerCase()}` : "Has no home"))), def.lines?.length && h("p.quote", `“${def.lines[a.seed % def.lines.length]}”`), w && btn("See where they work", () => G.pick({ b: w.id }, true), { icon: sim.bdef(w).icon }), !w && !def.w && dim("Shops, farms and camps take on idle villagers by themselves.")] }; }
  const t = reg.find("traits", a.trait), st = stats(sim, a), run = S.runs.find((r) => r.id === a.zone), wants = wishes(sim, a);
  const gear = [...new Set(["weapon", "armor", "charm", ...reg.all("items").map((i) => i.slot)])].filter((s) => s !== "potion").map((slot) => { const it = a.gear[slot] && reg.find("items", a.gear[slot]); return h("div.item", { class: it ? "" : "none", title: it ? it.name : `No ${slot === "armor" ? "armour" : slot}` }, ico(it?.icon ?? { weapon: "sword", armor: "shield", charm: "ring" }[slot], 24, it?.color ?? "#6a5a78"), h("small", it ? `Tier ${it.tier}` : "None")); });
  return { title: a.name, body: [
    h("div.hero", pic(G, "classes", a.def, { w: 80, h: 88, seed: a.seed, gear: a.gear }), lines(h("p", `Level ${a.lvl} ${def.name.toLowerCase()}`), t && h("p", { title: t.text }, h("em", t.name), t.text ? `: ${t.text}` : ""), a.thought && h("p.quote", a.thought + "."))),
    vital("Health", a.hp / a.maxHp, "good", `${Math.ceil(a.hp)}/${a.maxHp}`), vital("Energy", a.energy / 100, "blue", String(Math.round(a.energy))), vital("Mood", a.mood / 100, a.mood < 30 ? "bad" : "gold", String(Math.round(a.mood))), vital("Experience", a.xp / xpFor(a.lvl), "violet", `${Math.floor((a.xp / xpFor(a.lvl)) * 100)}%`),
    h("div.shelf", gear, h("div.item", { class: potionCount(a) ? "" : "none", title: "Potions" }, ico("potion"), h("small", String(potionCount(a))))),
    table([["Purse", h("span.chip", ico("gold"), short(a.gold))], ["Spent in town", short(a.spent)], ["Attack and defence", `${Math.round(st.atk)} and ${Math.round(st.def)}`], ["Dungeon runs", a.tally.runs], ["Kills", a.tally.kills], ["Bosses beaten", a.tally.bosses], a.tally.healed > 0 && ["Health restored", short(a.tally.healed)]]),
    wants.length > 0 && h("div.box", wants.map((w) => h("p", w))),
    h("div.acts", run ? btn("Watch the fight", () => G.watch(run.id), { icon: "eye", tone: "gold" }) : a.zone === "town" && !a.inside && btn(G.follow === a.id ? "Stop following" : "Follow", () => { G.follow = G.follow === a.id ? null : a.id; G.refresh(); }, { icon: "eye" })),
  ] };
}
const face = (G, a, w = 34) => h("img.face", { src: G.picture("classes", a.def ?? a.cls, { w, h: w, seed: a.seed ?? 3, gear: a.gear, face: true }), alt: "", width: w * 2, height: w * 2 });
export function heroes(G) {
  const { sim, reg } = G, S = sim.S, list = sim.adventurers().sort((p, q) => q.lvl - p.lvl), cap = capacity(sim), rec = S.recruits.list;
  return { title: "Adventurers", body: [
    h("p", `${plural(list.length, "adventurer")}, room for ${cap}. Average level ${Math.round(averageLevel(sim))}.`), list.length >= cap && dim(sim.beds < sim.rank.visitors ? "More beds bring more of them: build or raise an inn." : "A higher rank draws more of them."),
    h("div.list", list.map((a) => { const run = S.runs.find((r) => r.id === a.zone); return h("button.person", { key: a.id, type: "button", onclick: () => G.pick({ a: a.id }, true) }, face(G, a), h("span.grow", h("strong", a.name), h("small", `Level ${a.lvl} ${sim.defOf(a).name.toLowerCase()}${a.zone === "limbo" ? ", recovering" : run ? `, in ${reg.get("dungeons", run.d).name}` : ""}`), h("span.minis", bar(a.hp / a.maxHp, "good"), bar(a.energy / 100, "blue"), bar(a.mood / 100, a.mood < 30 ? "bad" : "gold"))), h("span.chip", ico("gold"), short(a.gold))); }), !list.length && dim("No one yet. They come through the sky gate when there are beds and something to do.")),
    h("h3", "Looking for a town today"), rec.length ? h("div.list", rec.map((r, i) => h("div.person", { key: `r${i}` }, face(G, r), h("span.grow", h("strong", r.name), h("small", `Level ${r.lvl} ${reg.get("classes", r.cls).name.toLowerCase()}`), h("small", reg.find("traits", r.trait)?.name ?? "")), btn(String(r.price), () => did(G, sim.recruit(i)), { icon: "gold", tone: "gold", off: S.gold < r.price || list.length >= cap, title: "Pay their way here" })))) : dim("Three new names arrive each morning."),
  ] };
}

// ---------------------------------------------------------------- dungeons
const RUNWORD = { enter: "going in", fight: "fighting", clear: "catching their breath" };
/** When raiders are expected, and from where. */
function raidNews(G) { const { sim, reg } = G, S = sim.S, id = S.raid?.d ?? raidFrom(sim); if (!id) return null; const d = reg.get("dungeons", id).name, great = S.raid ? S.raid.great : S.raids.n % 3 === 2, day = Math.floor(S.raids.next / DAY) + 1; return h("div.box.raidnews", h("div.row", ico("bell", 36), h("div.grow", h("strong", S.raid ? "A raid is on!" : day <= sim.day ? "Raiders are expected today" : day === sim.day + 1 ? "Raiders are expected tomorrow" : `Raiders are expected in ${day - sim.day} days`), h("small", `${S.raid ? "From" : "Most likely from"} ${d}.${great ? " A great raid, with a warlord." : ""} Beaten so far: ${S.stats.raidsWon ?? 0}.`)))); }
export function dungeons(G) {
  const { sim, reg } = G, S = sim.S, guild = S.buildings.some((b) => b.def === "guild" && b.done && !b.ruined), pickd = G.select?.d;
  return { title: "Dungeons", body: [ dim("Adventurers choose where to go by their level, the danger and the bounty. A place left alone gathers threat, and more threat means more raiders."), raidNews(G),
    Object.keys(S.dungeons).sort((p, q) => reg.get("dungeons", p).levels[0] - reg.get("dungeons", q).levels[0]).map((id) => {
      const d = reg.get("dungeons", id), D = S.dungeons[id], can = canChart(sim, id), lo = floorLevel(sim, id, 1), hi = floorLevel(sim, id, d.floors), boss = reg.get("bosses", bossOf(sim, id)), runs = S.runs.filter((r) => r.d === id), beaten = S.bosses[boss.id];
      return h("div.box.dungeon", { key: id, class: pickd === id ? "on" : "" }, h("div.row", ico(d.icon, 36), h("div.grow", h("h3", d.name), h("small", D.charted ? `Levels ${lo} to ${hi}, ${d.floors} floors` : `Levels ${lo} to ${hi}`)), btn("", () => G.show(sim.map.sites[id]), { icon: "eye", tone: "mini", title: "Show me" })),
        !D.charted ? [h("p", d.text), h("div.row", btn(d.chart?.gold ? `Chart it for ${short(d.chart.gold)}` : "Chart it", () => did(G, sim.chart(id)), { icon: "scroll", tone: can.ok ? "gold" : "", off: !can.ok })), !can.ok && dim(`${can.why}.`)] : [
          h("div.vital", h("small", "Threat"), bar(D.threat / 100, D.threat > 75 ? "bad" : D.threat > 45 ? "gold" : "violet", `${Math.floor(D.threat)}%`)),
          h("div.row", h("img.face", { src: G.picture("bosses", boss.id, { w: 34, h: 34 }), width: 68, height: 68, alt: "" }), h("div.grow", h("small", beaten ? "Next boss" : "Boss"), h("p", boss.name), h("small", D.clears ? `Cleared ${plural(D.clears, "time")}` : D.best ? `Deepest floor reached: ${Math.min(D.best, d.floors)}` : "No one has gone down yet"))),
          runs.map((r) => { const up = r.party.map((i) => sim.actor(i)).filter((a) => a && a.hp > 0); return h("div.run", { key: r.id }, h("div.grow", h("p", `${plural(up.length, "adventurer")}, floor ${r.floor}`), h("small", r.boss ? "Facing the boss!" : `Room ${r.room} of ${d.rooms}, ${RUNWORD[r.phase] ?? ""}`)), btn("Watch", () => G.watch(r.id), { icon: "eye", tone: "gold" })); }),
          h("div.row", h("span.chip", { title: "Bounty" }, ico("scroll"), D.bounty ? `${short(D.bounty)} bounty` : "No bounty"), h("span.grow"), [50, 250].map((n) => btn(`+${n}`, () => did(G, sim.postBounty(id, n)), { icon: "gold", off: !guild || S.gold < n, title: guild ? "Add to the bounty for clearing it" : "Bounties need an adventurers' guild" }))),
          !S.raid && h("div.row", btn("Call them out", () => { if (did(G, sim.callRaid(id))) G.close(); }, { icon: "bell", tone: canCall(sim, id).ok ? "" : "quiet", title: "Blow the horn: a raid now, and half as much again for beating it" }), h("small.grow", "A raid now, for half as much again"))]);
    }) ] };
}

// ---------------------------------------------------------------- the town book: rank, taxes, accounts
const TAX = { sales: ["Sales tax", 50, 15, "On everything adventurers buy, beds and beer too."], toll: ["Dungeon toll", 50, 12, "On the gold a party carries out."], house: ["House tax", 12, 4, "Gold a day from each villager with a home."] };
export function town(G) {
  const { sim, reg } = G, S = sim.S, q = sim.rankNeeds(), days = S.ledger.days.slice(-10), keys = (d) => Object.keys(d).filter((k) => k !== "day" && k !== "gold"), today = Object.entries(S.ledger.today).filter(([, n]) => Math.round(n)).sort((p, r) => r[1] - p[1]), last = days.at(-1), net = (d) => sum(keys(d), (k) => d[k]), top = Math.max(1, ...days.map((d) => Math.abs(net(d))));
  const eat = Math.round(sim.villagers().length * 0.8);
  return { title: S.name, body: [
    h("div.box", h("div.row", ico("crown", 36), h("div.grow", h("h3", sim.rank.name), h("small", sim.rank.text))), q ? [h("p", `To become a ${q.next.name.toLowerCase()}:`), q.rows.map((r) => h("div.vital", { key: r.label }, h("small", r.label), bar(r.have / r.need, r.ok ? "good" : "gold", `${short(Math.min(r.have, r.need))}/${short(r.need)}`))), dim(q.next.text), btn(`Become a ${q.next.name.toLowerCase()}`, () => did(G, sim.rankUp()), { icon: "crown", tone: q.ok ? "gold" : "", off: !q.ok })] : h("p", "There is no higher rank. The rest is maintenance.")),
    h("h3", "Taxes"), Object.entries(TAX).map(([k, [name, max, fair, text]]) => { const v = S.tax[k], mood = v > fair + 8 ? ["People are angry about it", "bad"] : v > fair ? ["People grumble", "warn"] : v === fair ? ["People think it fair", ""] : ["People like it", "good"]; return h("div.tax", { key: k }, h("div.row", h("strong.grow", name), h("b", k === "house" ? `${v} gold` : `${v}%`)), h("input", { type: "range", min: "0", max: String(max), step: "1", value: v, "aria-label": name, oninput: (e) => { sim.setTax(k, Number(e.target.value)); G.refresh(); } }), h("div.row", h("small.grow", text), h("small", { class: mood[1] }, mood[0]))); }),
    h("h3", "Accounts"), days.length > 0 && h("div.chart", { role: "img", "aria-label": `Profit over the last ${days.length} days` }, days.map((d) => { const n = net(d); return h("div.col", { key: d.day, title: `Day ${d.day}: ${n >= 0 ? "+" : ""}${Math.round(n)}` }, h("i", { class: n < 0 ? "bad" : "", style: `height:${Math.max(3, Math.round((Math.abs(n) / top) * 44))}px` }), h("small", String(d.day))); })),
    table([...(today.length ? today.map(([k, n]) => [k[0].toUpperCase() + k.slice(1), (n > 0 ? "+" : "") + short(n), n < 0 ? "bad" : "good"]) : [["Nothing yet today", ""]]), last && ["Yesterday, all told", (net(last) >= 0 ? "+" : "") + short(net(last)), net(last) < 0 ? "bad" : "good"]]),
    h("h3", "The people"), table([["Villagers", `${sim.villagers().length} of ${sim.homes} homes`], ["Without work", sim.idle ?? 0], ["Food eaten each day", eat, S.res.food < eat ? "bad" : ""], ["Villagers' mood", `${Math.round(S.mood)}%`], ["Beauty", Math.round(sim.beauty)], ["Renown", Math.floor(S.renown)], ["Raids beaten", S.stats.raidsWon ?? 0], ["Adventurers lost", S.flags.graves ?? 0]]),
  ] };
}

// ---------------------------------------------------------------- the mayor
export function mayor(G) {
  const { sim, reg } = G, M = sim.S.mayor, branches = [...new Set(reg.all("perks").map((p) => p.branch))];
  return { title: `Mayor ${M.name}`, body: [
    h("div.hero", h("img.pic", { src: G.picture("mayor", "mayor", { w: 72, h: 88 }), width: 144, height: 176, alt: "" }), lines(h("p", `Level ${M.lvl}`), vital("Experience", M.xp / mayorNeed(M.lvl), "violet", `${Math.floor((M.xp / mayorNeed(M.lvl)) * 100)}%`), vital("Influence", M.influence / 100, "gold", String(Math.floor(M.influence))), dim(G.touch ? "Press and hold the ground to walk there." : "Right-click the ground to walk there."))),
    h("p", "You learn from taxes, goals and building. Buildings go up faster near you, and you can fight beside the guards."),
    h("h3", M.points ? `Perks: ${plural(M.points, "point")} to spend` : "Perks"), branches.map((b) => h("div.branch", { key: b }, h("small", b), reg.all("perks").filter((p) => p.branch === b).map((p) => { const n = M.perks[p.id] ?? 0; return h("button.perk", { key: p.id, type: "button", disabled: !M.points || n >= p.max, class: n ? "has" : "", onclick: () => did(G, sim.spendPerk(p.id)) }, ico(p.icon), h("span.grow", h("strong", p.name), h("small", p.text)), h("span.pips", Array.from({ length: p.max }, (_, i) => h("i", { class: i < n ? "on" : "" })))); }))),
    h("h3", "Powers"), reg.all("powers").map((p) => { const st = powerState(sim, p.id); return h("div.power", { key: p.id, class: st.locked ? "locked" : "" }, ico(p.icon, 36), h("div.grow", h("strong", p.name), h("small", p.text), h("small", st.locked ? `At mayor level ${p.lvl}` : `${p.cost} influence, every ${p.cooldown}s`))); }),
  ] };
}

// ---------------------------------------------------------------- goals, letters, the codex, the menu
export function goals(G) { const { sim, reg } = G; return sim.S.goals.active.map((id) => { const o = reg.find("objectives", id); if (!o) return null; const p = goalProgress(sim, o.check); return h("button.goal", { key: id, type: "button", onclick: () => G.goal(o) }, h("span.grow", o.text), h("b", p.need > 1 && o.check.type !== "rank" ? `${short(p.have)}/${short(p.need)}` : ""), h("span.won", Object.entries(o.reward ?? {}).map(([k, n]) => h("span.chip", ico(k === "gold" ? "gold" : k === "renown" ? "star" : k === "influence" ? "flag" : resIcon(G, k)), String(n))))); }); }
export function letter(G) {
  const { sim, reg } = G, e = reg.find("events", sim.S.letters.open); if (!e) return G.reply ? { title: "Sealed and sent", body: [h("p", G.reply), h("div.acts", btn("Close", () => G.close(), { tone: "gold" }))] } : null;
  const word = { gold: "gold", renown: "renown", mood: "mood", influence: "influence", threat: "threat" }, give = (c) => Object.entries(c.effects).filter(([k]) => k !== "hero").map(([k, n]) => h("span.chip", { class: (n < 0) !== (k === "threat") ? "short" : "" }, `${n > 0 ? "+" : ""}${n} ${word[k] ?? reg.find("resources", k)?.name.toLowerCase() ?? k}`));
  return { title: e.title, body: [h("div.row.from", facePic(G, e.who, 88) ?? ico(e.icon ?? "scroll", 48), h("div.grow", e.who && h("small", `From ${reg.get("speakers", e.who).name}`), h("p", e.text))), h("div.choices", e.choices.map((c, i) => { const ok = canChoose(sim, c); return h("button.choice", { key: i, type: "button", disabled: !ok, onclick: () => { const r = sim.answer(i); if (did(G, r)) G.reply = r.then; G.refresh(); } }, h("strong", c.label), h("span", give(c), c.effects.hero && h("span.chip", "A veteran joins")), !ok && h("small", "The town can't afford it")); })), dim("It will keep. The town goes on meanwhile.")] };
}
const CODEX = { mobs: ["Monsters", "skull"], bosses: ["Bosses", "crown"], classes: ["Adventurers", "adventurer"], villagers: ["Villagers", "people"], items: ["Goods", "bag"], buildings: ["Buildings", "house"] };
export function codex(G) {
  const { reg, sim } = G, k = G.tab.codex ?? "mobs", list = reg.all(k), S = sim.S;
  const where = (id) => reg.all("dungeons").filter((d) => d.mobs.some((m) => m.id === id) || d.bosses.includes(id)).map((d) => d.name).join(", ");
  return { title: "Codex", body: [h("div.tabs", { role: "tablist" }, Object.entries(CODEX).map(([id, [name, i]]) => h("button.tab", { key: id, role: "tab", "aria-selected": String(id === k), class: id === k ? "on" : "", title: name, onclick: () => { G.tab.codex = id; G.refresh(); } }, ico(i), h("span", name)))), list.map((d) => {
    const art = k === "items" ? ico(d.icon, 48, d.color) : h("img.face", { src: G.picture(k === "buildings" ? "building" : k, d.id, k === "buildings" ? { w: 40, h: 36 } : { w: 40, h: 40 }), alt: "", width: 80, height: k === "buildings" ? 72 : 80 });
    const text = { mobs: () => `Health ${d.hp}, attack ${d.atk}. ${where(d.id) ? `Found in ${where(d.id)}.` : "Comes when called."}`, bosses: () => `${d.title}. ${S.bosses[d.id] ? `Beaten ${plural(S.bosses[d.id], "time")}.` : `Waits in ${where(d.id)}.`}`, classes: () => (d.rank ? `Comes once the town is a ${rankName(G, d.rank)}.` : "Comes from the start."), villagers: () => "", items: () => `${{ weapon: "Weapon", armor: "Armour", potion: "Potion", charm: "Charm" }[d.slot]}, tier ${d.tier}. ${[d.atk && `+${d.atk} attack`, d.def && `+${d.def} defence`, d.hp && `+${d.hp} health`, d.crit && `+${Math.round(d.crit * 100)}% critical`, d.heal && `restores ${Math.round(d.heal * 100)}% health`].filter(Boolean).join(", ")}.`, buildings: () => d.text }[k]();
    return h("div.entry", { key: d.id }, art, h("div.grow", h("strong", d.name), k !== "items" && k !== "buildings" && d.text && h("small", d.text), text && h("small", text))); })] };
}
export function diary(G) { const S = G.sim.S; return { title: "Diary", body: [h("div.list", S.log.slice(0, 60).map((l, i) => h("button.line", { key: `${l.t}${i}`, type: "button", class: l.tone, onclick: () => l.at && G.show(l.at) }, ico(l.icon), h("span.grow", h("span", l.text), h("small", `Day ${Math.floor(l.t / DAY) + 1}`)))))] }; }
export function menu(G) {
  const s = G.settings, slide = (k, name) => h("div.tax", { key: k }, h("div.row", h("strong.grow", name), h("b", `${Math.round(s[k] * 100)}%`)), h("input", { type: "range", min: "0", max: "100", value: Math.round(s[k] * 100), "aria-label": name, oninput: (e) => G.set(k, Number(e.target.value) / 100) })), check = (k, name, why) => h("label.check", { key: k }, h("input", { type: "checkbox", checked: s[k], onchange: (e) => G.set(k, e.target.checked) }), h("span", h("strong", name), why && h("small", why)));
  const list = [["Drag, or W A S D", "Look around"], ["Wheel, or + and -", "Zoom"], ["Q and E", "Turn the island"], ["Right-click", "Walk the mayor there"], ["B, G, H, J, T, M", "Build, roads, adventurers, dungeons, town, mayor"], ["R", "Turn what you are placing"], ["1 to 5", "Powers"], ["V", "Watch the fighting; again for the next party"], ["K", "Quick save"], ["L", "Saved games"], ["Space", "Pause"], ["Escape", "Stop or close"]];
  const fingers = [["Drag", "Look around"], ["Pinch, or - and +", "Zoom"], ["Twist two fingers, or the round arrows", "Turn the island"], ["Press and hold the ground", "Walk the mayor there"], ["Tap, then Place", "Build. Turn, beside it, turns the building"], ["Roads, then drag one finger", "Lay a road"], ["A power, then a spot", "Use the power"], ["Watch, then Next party", "See the fighting"], ["Quick save, at the top of this menu", "Quick save"], ["The pause button, top right", "Pause"], ["Stop, Back to town, or the cross", "Stop or close"]];
  return { title: "Menu", body: [
    h("div.acts", btn("Save game", () => G.open("saves"), { icon: "save", tone: "gold" }), btn("Quick save", () => G.quickSave(), { icon: "save", off: G.busy }), btn("Load last save", () => G.loadLast(), { icon: "flag", off: G.busy || !G.lastOwn() })), h("div.acts", btn("Codex", () => G.open("codex"), { icon: "skull" }), btn("Diary", () => G.open("diary"), { icon: "scroll" }), btn("Title screen", () => G.toTitle(), { icon: "flag" })), dim("The town also saves itself every half minute, and keeps the start of each of the last four days."),
    h("h3", "Sound"), check("sound", "Music and sound"), slide("music", "Music"), slide("sfx", "Effects"),
    h("h3", "Picture"), check("plain", "Plain lettering", "Swaps the pixel face for your system's."), check("shake", "Screen shake"), h("div.row", h("strong.grow", "Pixels"), [["Big", 270], ["Normal", 360], ["Fine", 480]].map(([n, v]) => btn(n, () => G.set("lines", v), { tone: s.lines === v ? "gold" : "" }))),
    h("h3", "Characters"), dim("Elowen, the captain and the others tell you about goals, raids and dungeons."), h("div.row", [["Everything", "all"], ["Main moments", "key"], ["Never", "off"]].map(([n, v]) => btn(n, () => G.set("guide", v), { tone: (s.guide ?? "all") === v ? "gold" : "" }))), h("div.row", btn("Tell me again", () => { G.sim.S.heard = {}; G.say("They will explain everything from the start", "good"); }, { icon: "smile" })),
    h("h3", "Controls"), table((G.touch ? fingers : list).map(([a, b]) => [b, a])), dim(G.touch ? "With a keyboard there are keys for all of this too." : "Everything also works by touch: twist two fingers to turn, pinch to zoom, hold the ground to walk."),
    h("p.dim.legal", "Effects by pixelfx (MIT). Music and lettering made for this game. Characters drawn with OpenAI's image generator."),
  ] };
}
/** How a run that has just ended went, and what each of the party did. */
export function result(G) {
  const r = G.result, { reg, sim } = G; if (!r) return null; const most = Math.max(1, ...(r.deeds ?? []).map((a) => a.damage)); const d = reg.get("dungeons", r.d), how = { cleared: ["Cleared!", "good", `${d.name} is quiet, for now.`], back: ["Back safe", "good", "They turned back while they could."], fled: ["They fled", "warn", "They got out. Some of the gold did not."], lost: ["No one came back", "bad", "The town will remember them."] }[r.how];
  return { title: d.name, body: [h("h2", { class: how[1] }, how[0]), h("p", how[2]), table([["Floor reached", `${Math.min(r.floor, d.floors)} of ${d.floors}`], ["Gold carried out", short(r.gold)], ["Your toll", h("span.chip", ico("gold"), short((r.gold * sim.S.tax.toll) / 100))], ...Object.entries(r.res).filter(([, n]) => n).map(([k, n]) => [reg.get("resources", k).name, `+${n}`])]),
    r.deeds?.length > 0 && [h("h3", "Who did what"), h("div.deeds", r.deeds.map((a) => h("div.deed", { key: a.id, class: a.up ? "" : "down" }, face(G, a, 24), h("span.grow", h("strong", a.name.split(" ")[0]), h("small", `${a.lvl} ${reg.find("classes", a.def)?.name.toLowerCase() ?? ""}${a.up ? "" : ", fell"}`), bar(a.damage / most, "gold", short(a.damage))), h("span.did", h("span.chip", { title: "Kills" }, ico("skull"), String(a.kills)), a.healed > 0 && h("span.chip", { title: "Health restored" }, ico("heart"), short(a.healed))))), dim("The bars show damage done."))],
    h("div.acts", btn("Good", () => G.close(), { tone: "gold" }), sim.S.runs.length > 0 && btn("Watch another party", () => G.nextRun(), { icon: "eye" }))] };
}
export { centre, SEASONS };
