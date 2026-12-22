// Saved games: the list, on the title screen and in a panel during play.
import { plural, short } from "../core/util.js";
import { h } from "./dom.js";
import { btn, ico } from "./panels.js";

const KIND = { quick: "Quick save", day: "Automatic", left: "Where you left off" }, NOTHING = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
/** A moment in the player's own time: "Today at 14:05". */
export function when(at, now = new Date()) { const d = new Date(at), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), ago = Math.round((day(now) - day(d)) / 864e5), t = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; return ago <= 0 ? `Today at ${t}` : ago === 1 ? `Yesterday at ${t}` : ago < 7 ? `${plural(ago, "day")} ago at ${t}` : `${d.getDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()]} ${d.getFullYear()} at ${t}`; }

function card(G, m) {
  const playing = G.mode === "play", busy = G.busy, sure = G.sure === `del:${m.id}`, over = G.sure === `over:${m.id}`, plain = `${m.town}, day ${m.day}`, title = m.name || plain;
  return h("article.save", { key: m.id }, h("img.shot", { src: m.pic || NOTHING, alt: "", width: 160, height: 90 }),
    h("div.grow", h("strong", title), h("small", { class: "gist" }, h("span", title === plain ? m.rank : plain), h("span.chip", { title: "Gold" }, ico("gold"), short(m.gold ?? 0)), h("span.chip", { title: "Villagers" }, ico("people"), String(m.people ?? 0)), h("span.chip", { title: "Adventurers" }, ico("adventurer"), String(m.heroes ?? 0))), h("small", `${KIND[m.kind] ? `${KIND[m.kind]}. ` : ""}${when(m.at)}`)),
    h("div.acts", btn("Load", () => G.loadGame(m.id), { icon: "flag", tone: "gold", off: busy }), playing && m.kind === "mine" && btn(over ? "Replace it?" : "Save over", () => { if (over) G.saveGame(m.name, m.id); else { G.sure = `over:${m.id}`; G.refresh(); } }, { icon: over ? "save" : null, off: busy }), btn(sure ? "Really delete?" : "", () => { if (sure) G.deleteGame(m.id); else { G.sure = `del:${m.id}`; G.sound("click"); G.refresh(); } }, { icon: "trash", tone: sure ? "bad" : "", title: `Delete ${title}`, off: busy })));
}
/** Saves in groups: this town's first when one is being played. */
export function shelf(G) {
  const list = G.saves.list(), mine = list.filter((m) => m.kind === "mine" || m.kind === "quick"), auto = list.filter((m) => m.kind === "day" || m.kind === "left"), sort = (l) => (G.mode === "play" ? [...l.filter((m) => m.game === G.sim.S.game), ...l.filter((m) => m.game !== G.sim.S.game)] : l);
  if (!list.length) return [h("p.dim", "Nothing saved yet.")]; return [mine.length > 0 && h("h3", "Your saves"), ...sort(mine).map((m) => card(G, m)), auto.length > 0 && h("h3", "Automatic saves"), ...sort(auto).map((m) => card(G, m))];
}
export const whereKept = (G) => (G.saves.trouble ? "Your account can't be reached, so new saves stay in this browser for now." : G.saves.account ? "Saves are kept in your Claude account, so they are there on your other devices too. Only you can see them." : "Saves are kept in this browser. Clearing its data deletes them.");

export function saves(G) {
  const S = G.sim.S, last = G.lastOwn(); return { title: "Saved games", body: [
    h("div.box.newsave", h("label", h("small", "Name this save"), h("input", { type: "text", maxlength: "32", value: G.saveName ?? "", placeholder: `${S.name}, day ${G.sim.day}`, oninput: (e) => { G.saveName = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter") { e.target.blur(); G.saveGame(G.saveName); } } })), h("div.acts", btn("Save game", () => G.saveGame(G.saveName), { icon: "save", tone: "gold", off: G.busy }), btn("Quick save", () => G.quickSave(), { off: G.busy, title: "Quick save (K)" }), last && btn("Load last save", () => G.loadLast(), { icon: "flag", off: G.busy, title: `${last.name || `${last.town}, day ${last.day}`}. ${when(last.at)}` }))),
    h("p.dim", "Loading an older save never loses your place: where you were is kept under “Where you left off”."), ...shelf(G), h("p.dim", whereKept(G)),
    h("h3", "As text"), h("p.dim", "Copy the town you are playing, or paste one in."), h("textarea", { rows: "3", "aria-label": "Saved town as text", placeholder: "Paste a saved town here", value: G.transfer ?? "", oninput: (e) => { G.transfer = e.target.value; } }), h("div.row", btn("Copy mine", () => G.exportSave()), btn("Load pasted", () => G.importSave(), { off: !G.transfer })),
  ] };
}
