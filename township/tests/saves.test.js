// Saved games: kept, listed, loaded and deleted; a full or missing storage; and the copy in the player's account.
import test from "node:test";
import assert from "node:assert/strict";
import { pack, Saves, unpack } from "../js/saves.js";
import { Sim } from "../js/sim/sim.js";
import { fresh, reg, run, sane } from "./helpers.js";

/** localStorage with a limit in characters. */
const disk = (room = 5e6) => { const m = new Map(), size = () => [...m].reduce((s, [k, v]) => s + k.length + v.length, 0); return { m, getItem: (k) => m.get(k) ?? null, setItem(k, v) { if (size() - (m.get(k)?.length ?? 0) + v.length + k.length > room) throw new Error("QuotaExceededError"); m.set(k, String(v)); }, removeItem: (k) => m.delete(k) }; };
/** The account's database, with its rules on paths, sizes and frozen data. */
const cloud = () => { const docs = new Map(), freeze = (v) => Object.freeze(structuredClone(v)), state = { down: false, writes: 0, fromCache: false }; const ok = () => { if (state.down) throw { code: "unavailable" }; };
  const doc = (path) => { assert.equal(path.split("/").length % 2, 0, `${path} is not a document`); assert.match(path, /^[\w\-.~:@+/]+$/); return { get: async () => (ok(), { id: path.split("/").at(-1), exists: docs.has(path), data: () => (docs.has(path) ? freeze(docs.get(path)) : undefined) }), set: async (v) => { ok(); assert.ok(JSON.stringify(v).length < 256 * 1024, "over 256 KiB"); docs.set(path, JSON.parse(JSON.stringify(v))); state.writes++; }, delete: async () => { ok(); docs.delete(path); } }; };
  return { docs, state, collection(path) { assert.equal(path.split("/").length % 2, 1, `${path} is not a collection`); return { doc: (id) => doc(`${path}/${id}`), get: async () => { ok(); const list = [...docs].filter(([k]) => k.startsWith(`${path}/`) && k.split("/").length === path.split("/").length + 1); return { docs: list.map(([k, v]) => ({ id: k.split("/").at(-1), exists: true, data: () => freeze(v) })), metadata: { fromCache: state.fromCache } }; } }; } }; };
const meta = (id, kind = "mine", more = {}) => ({ id, kind, game: "g1", name: id, town: "Fernvale", rank: "Hamlet", day: 3, ...more });
const clock = () => { let t = 1000; return () => ++t; };

test("a town packs small and comes back whole", async () => { const sim = fresh(); run(sim, 120, {}); const text = sim.save(), body = await pack(text); assert.ok(body.length < text.length * 0.4, `${body.length} of ${text.length}`); assert.equal(await unpack(body), text); await assert.rejects(unpack("rubbish"), /can't be read/); });
test("saving and loading brings back exactly that moment", async () => {
  const d = disk(), a = new Saves(d, clock()), sim = fresh(); run(sim, 150, {}); const then = sim.save(); assert.equal((await a.put(meta("m1"), then)).ok, true); run(sim, 100, {}); await a.put(meta("m2"), sim.save());
  const b = new Saves(d, clock()); assert.deepEqual(b.list().map((m) => m.id), ["m2", "m1"]); const back = Sim.load(reg, JSON.parse(await b.text("m1"))); assert.equal(back.save(), then); run(back, 30); sane(back);
  await b.remove("m1"); assert.deepEqual(new Saves(d).list().map((m) => m.id), ["m2"]); await assert.rejects(b.text("m1"), /no longer there/); assert.ok(![...d.m.keys()].some((k) => k.endsWith(":m1")));
});
test("the same id replaces the old save", async () => { const s = new Saves(disk(), clock()); await s.put(meta("q"), "one"); await s.put(meta("q"), "two"); assert.equal(s.list().length, 1); assert.equal(await s.text("q"), "two"); });
test("when storage is full, automatic saves make room and saves made by hand stay", async () => {
  const s = new Saves(disk(1700), clock()), big = () => Array.from({ length: 300 }, () => Math.random().toString(36)[2]).join(""); await s.put(meta("mine1"), big()); for (let i = 0; i < 3; i++) await s.put(meta(`d${i}`, "day"), big());
  for (let i = 0; i < 2; i++) assert.ok((await s.put(meta(`more${i}`), big())).ok); assert.ok(s.find("mine1") && s.find("more0") && s.find("more1")); assert.ok(!s.find("d0")); await s.text("mine1");
});
test("with no storage at all, the save lasts while the page is open and the player is told", async () => { for (const d of [null, { getItem() { throw new Error("off"); }, setItem() { throw new Error("off"); }, removeItem() { throw new Error("off"); } }]) { const s = new Saves(d), r = await s.put(meta("m"), "town"); assert.equal(r.ok, false); assert.match(r.why, /copy the town as text/); assert.equal(await s.text("m"), "town"); } });
test("a save that does not fit never spoils the one it was to replace", async () => {
  const d = disk(3000), s = new Saves(d, clock()), big = Array.from({ length: 900 }, () => Math.random().toString(36)[2]).join("").repeat(1) + Array.from({ length: 4000 }, () => Math.random().toString(36)[2]).join(""); await s.put(meta("q", "quick", { day: 3 }), "day three");
  const r = await s.put(meta("q", "quick", { day: 9 }), big); assert.equal(r.ok, false); assert.equal(await s.text("q"), big, "this page still has it"); const later = new Saves(d, clock()); assert.equal(later.find("q").day, 3); assert.equal(await later.text("q"), "day three");
  const db = cloud(), t = new Saves(d, clock()); await t.attach(db, "u1"); assert.equal((await t.put(meta("q", "quick", { day: 9 }), big)).ok, true, "the account has room"); const back = new Saves(d, clock()); await back.attach(db, "u1"); assert.equal(back.find("q").day, 9); assert.equal(await back.text("q"), big);
});
test("two tabs share one list", async () => { const d = disk(), a = new Saves(d, clock()), b = new Saves(d, () => 9000); await a.put(meta("a1"), "A"); await b.put(meta("b1"), "B"); await a.put(meta("a2"), "A2"); assert.deepEqual(new Saves(d).list().map((m) => m.id).sort(), ["a1", "a2", "b1"]); await b.remove("a1"); await a.put(meta("a3"), "A3"); assert.ok(!new Saves(d).find("a1"), "a deletion in one tab is not undone by the other"); });
test("only the last few days are kept, for each town", async () => { const s = new Saves(disk(), clock()); for (let i = 1; i <= 7; i++) { await s.checkpoint(meta(`day-g1-${i}`, "day", { day: i }), `d${i}`); await s.checkpoint(meta(`day-g2-${i}`, "day", { day: i, game: "g2" }), `e${i}`); } await s.put(meta("m"), "x"); for (const g of ["g1", "g2"]) assert.deepEqual(s.list().filter((m) => m.kind === "day" && m.game === g).map((m) => m.day), [7, 6, 5, 4]); });
test("a save deleted while away and then made again is kept", async () => { const db = cloud(), d = disk(), s = new Saves(d, clock()); await s.attach(db, "u1"); await (await s.put(meta("q"), "old")).sent; const off = new Saves(d, () => 7000); await off.remove("q"); await off.put(meta("q"), "new"); const on = new Saves(d, clock()); await on.attach(db, "u1"); assert.equal(await on.text("q"), "new"); assert.equal(await unpack(db.docs.get("data/users/u1/saves/bodies/q").body), "new"); });
test("saves follow the player to another device through their account", async () => {
  const db = cloud(), one = new Saves(disk(), clock()); await one.put(meta("early"), "before signing in"); await one.attach(db, "u1"); assert.equal(await (await one.put(meta("m1"), "first")).sent, true);
  const two = new Saves(disk(), () => 5000); await two.attach(db, "u1"); assert.deepEqual(two.list().map((m) => m.id).sort(), ["early", "m1"]); assert.equal(await two.text("early"), "before signing in");
  await (await two.put(meta("m1"), "newer")).sent; await two.remove("early"); await one.attach(db, "u1"); assert.equal(await one.text("m1"), "newer"); assert.ok(!one.find("early"), "deleted on the other device");
  const other = new Saves(disk(), clock()); await other.attach(db, "u2"); assert.equal(other.list().length, 0, "someone else's saves are not shown");
});
test("an account that can't be reached costs nothing: saves stay here and go up later", async () => {
  const db = cloud(), d = disk(), s = new Saves(d, clock()); await s.attach(db, "u1"); await (await s.put(meta("a"), "A")).sent; db.state.down = true; const r = await s.put(meta("b"), "B"); assert.deepEqual([r.ok, await r.sent, s.trouble], [true, false, true]); await s.remove("a"); assert.equal(await s.text("b"), "B");
  const again = new Saves(d, clock()); assert.equal(await again.attach(db, "u1"), false); assert.ok(again.find("b")); db.state.down = false; await again.attach(db, "u1"); assert.ok(db.docs.has("data/users/u1/b")); assert.ok(!db.docs.has("data/users/u1/a") && !again.find("a"), "a deletion made while away still counts");
  db.state.fromCache = true; const gap = db.docs.get("data/users/u1/b"); db.docs.delete("data/users/u1/b"); await again.attach(db, "u1"); assert.ok(again.find("b"), "an unsure answer never deletes"); void gap;
});
test("a party's deeds are counted from the moment they go in", () => {
  const sim = fresh(); run(sim, 60, {}); let seen = null; for (let i = 0; i < 400 && !sim.S.lastRun; i++) run(sim, 1); seen = sim.S.lastRun; assert.ok(seen, "nobody went into a dungeon"); assert.equal(seen.deeds.length > 0, true); assert.ok(seen.deeds.reduce((s, d) => s + d.damage, 0) > 0); for (const d of seen.deeds) { const a = sim.actor(d.id); if (a) assert.ok(d.damage <= a.tally.damage + 1); }
});
