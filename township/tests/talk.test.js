// The people who explain things: what they say exists, fits the box, and comes up when it should. And the band that plays under them.
import test from "node:test";
import assert from "node:assert/strict";
import { Talk, linesOf, sceneFor } from "../js/talk.js";
import { PIECES, scoreFor } from "../js/audio/music.js";
import { SOUND_IDS } from "../js/audio/sound.js";
import { fresh, full, reg, run } from "./helpers.js";

const DOES = ["goal", "goals", "panel", "build", "road", "walk", "move", "raid", "cup", "cup", "watch", "sound"], stage = (over = {}) => { const did = [], G = { reg, sim: fresh(), settings: { guide: "all", sound: true }, touch: false, refresh() {}, act: (a) => did.push(a), did, ...over }; G.sim.S.heard = {}; G.talk = new Talk(G, { rand: () => 0 }); return G; };
const read = (G) => { const out = []; for (let i = 0; i < 4000 && (G.talk.now || G.talk.queue.length); i++) { G.talk.step(0.1); if (G.talk.now && G.talk.done) { out.push(`${G.talk.line.who}: ${G.talk.line.text}`); G.talk.tap(); } } return out; };

test("everyone has a face in every mood, a voice, and something to say", () => {
  for (const s of full.all("speakers")) { for (const m of ["calm", "glad", "alarm"]) assert.match(s.art[m], /^data:image\/(webp|png);base64,/, `${s.id} ${m}`); assert.ok(s.art.w > 60 && s.art.h > 100 && s.face?.length === 2, s.id); assert.ok(SOUND_IDS.includes(s.voice), `${s.id}: no sound "${s.voice}"`); assert.ok(full.all("scenes").some((c) => linesOf(c).some((l) => l.who === s.id)), `${s.id} never speaks`); }
});
test("every line has a speaker, fits the box, and its button does something real", () => {
  const all = [...full.all("scenes").flatMap((s) => linesOf(s).map((l) => [s.id, l])), ...full.all("objectives").filter((o) => o.say).map((o) => [o.id, { who: o.who, text: o.say }])]; assert.ok(all.length > 60);
  for (const [id, l] of all) { assert.ok(full.has("speakers", l.who), `${id}: nobody called ${l.who}`); assert.ok(!l.mood || ["calm", "glad", "alarm"].includes(l.mood), id); for (const t of [l.text, l.touch].filter(Boolean)) { assert.ok(t.length <= 215, `${id}: ${t.length} letters is too long`); for (const [, w] of t.matchAll(/\{(\w+)\}/g)) assert.ok(["mayor", "town", "dungeon", "boss", "title", "hero", "rank", "n", "item", "champ", "foe"].includes(w), `${id}: {${w}}`); }
    const a = l.act; if (a) { assert.ok(DOES.includes(a.do), `${id}: ${a.do}`); if (a.do === "goal") assert.ok(full.has("objectives", a.id), id); if (a.do === "build") assert.ok(full.has("buildings", a.id), id); if (a.do === "panel") assert.ok(["build", "heroes", "dungeons", "town", "mayor", "saves", "letter", "codex"].includes(a.id), id); } }
  for (const o of reg.all("objectives")) assert.ok(o.who && o.say, `nobody explains ${o.id}`);
});
test("a lesson is told once in a town, and a warning every time", () => {
  const G = stage(); assert.equal(G.talk.tell("raid:warn", { d: "burrow", first: true }), "warn_first"); assert.ok(G.talk.queue.length || G.talk.holding); const said = read(G); assert.ok(said.length === 3 && /Mossy Burrow/.test(said[0]), said.join("\n")); assert.equal(G.talk.tell("raid:warn", { d: "burrow", first: true }), "warn"); assert.equal(G.talk.tell("raid:warn", { d: "crypt", great: true }), "warn_great");
  assert.equal(G.talk.tell("run", { d: "burrow" }), "run_first"); assert.equal(G.talk.tell("run", { d: "burrow" }), null); assert.ok(!read(G).some((t) => /[{}]/.test(t))); assert.equal(sceneFor(reg, {}, "no such moment"), null);
});
test("a goal met is praised, and the next one explained, each only once", () => {
  const G = stage(), S = G.sim.S; S.heard.o_home = 1; S.goals = { active: ["o_inn", "o_smith", "o_potion"], done: ["o_home"] }; G.talk.goalMet("o_home"); const a = read(G); assert.equal(a.length, 2); assert.match(a[0], /80 gold/); assert.match(a[1], /inn/i); S.goals.active = ["o_smith", "o_potion", "o_farm"]; G.talk.goalMet("o_inn"); assert.match(read(G)[1], /weaponsmith/i);
  G.talk.goals(); assert.equal(read(G).length, 3); S.goals.active = []; G.talk.goals(); assert.equal(read(G).length, 1);
});
test("the player decides how much is said: everything, the main moments, or only when asked", () => {
  const G = stage(); G.settings.guide = "key"; assert.equal(G.talk.tell("sale"), null); assert.equal(G.talk.tell("raid:warn", { first: true, d: "burrow" }), "warn_first"); G.talk.clear(); G.settings.guide = "off"; assert.equal(G.talk.tell("raid:warn", { d: "burrow" }), null); G.talk.goalMet("o_home"); assert.equal(G.talk.queue.length, 0); assert.equal(G.talk.tell("help:dungeons"), "help_dungeons");
});
test("the game waits only for what matters, and never for ever", () => {
  const G = stage(); G.talk.tell("sale"); G.talk.step(1); G.talk.step(0.1); assert.ok(G.talk.now && !G.talk.holding); G.talk.tell("raid:warn", { d: "burrow", first: true }); G.talk.step(0.1); assert.ok(G.talk.holding, "a raid must interrupt small talk"); for (let i = 0; i < 2600 && G.talk.holding; i++) G.talk.step(0.1); assert.ok(!G.talk.holding, "an unread warning stopped the town");
  const H = stage(); H.talk.tell("sale"); for (let i = 0; i < 50; i++) H.talk.step(0.1, { room: false }); assert.equal(H.talk.now, null); H.talk.step(0.1); assert.ok(H.talk.now); H.talk.tap(); H.talk.tap(); H.talk.tap(); H.talk.act(); assert.deepEqual(H.did.map((a) => a.do), ["panel"]);
});
test("things that become true are noticed once: the first sale, an empty larder, a new rank", () => { const G = stage(), S = G.sim.S; G.talk.watch(); S.stats.sales = 1; G.talk.watch(); G.talk.watch(); assert.equal(G.talk.queue.filter((q) => q.id === "sale").length, 1); const L = stage(); L.sim.S.stats.sales = 40; L.talk.watch(); L.talk.watch(); assert.ok(!L.talk.queue.some((q) => q.id === "sale"), "an old town was told of its first sale"); });

test("the town's music is quick, in tune, and never the same piece two days running", () => {
  const TUNE = ["flute", "fiddle", "brass", "saw"]; for (const id of ["clover", "hammer", "revel", "gate", "torch"]) { const s = PIECES[id](); assert.ok(s.bpm >= 100, `${id} is slow`); const secs = s.steps.length * s.stepSeconds; assert.ok(secs > 40 && secs < 90, `${id} lasts ${secs}`); let on = 0, fit = 0, hits = 0;
    for (let b = 0; b < s.bars; b++) { const bar = s.steps.slice(b * 16, b * 16 + 16), pcs = new Set(bar.flat().filter((q) => ["pluck", "pad", "horn", "choir"].includes(q.v)).map((q) => q.m % 12)); bar.forEach((st, i) => { for (const q of st) { assert.ok(Number.isFinite(q.g) && q.g > 0 && q.g <= 1, `${id} ${q.v} ${q.g}`); if (["kick", "taiko", "bodh"].includes(q.v)) hits++; if (TUNE.includes(q.v) && q.d > 1 && i % 4 === 0) { on++; if (pcs.has(q.m % 12)) fit++; } } }); } assert.ok(fit / on > 0.7, `${id}: ${fit} of ${on} tune notes fit`); assert.ok(hits / secs > 2, `${id} has no beat`); }
  assert.notEqual(scoreFor("day:1"), scoreFor("day:2")); assert.equal(scoreFor("day:1"), scoreFor("day:3")); for (const m of ["title", "night", "warn", "raid", "great", "dungeon:1", "dungeon:2", "boss:regent", "boss:none"]) assert.ok(scoreFor(m).steps.length, m);
});
