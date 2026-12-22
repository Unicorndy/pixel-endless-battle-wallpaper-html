// Content: every reference holds, everything can be drawn, and a pack can add one of each kind without touching the engine.
import test from "node:test";
import assert from "node:assert/strict";
import { KINDS, Registry } from "../js/core/registry.js";
import { loadContent } from "../js/packs/index.js";
import { example } from "../js/packs/example/index.js";
import { effectIds } from "../js/render/fxlayer.js";
import { buildingModel } from "../js/models/kit.js";
import { roomModel } from "../js/models/room.js";
import { matId, shape } from "../js/render/mesh.js";
import { Body, drawBody } from "../js/render/rigs.js";
import { iconArt, PALETTE } from "../js/packs/base/icons.js";
import { shopSlots } from "../js/sim/town.js";
import { SOUND_IDS } from "../js/audio/sound.js";

const packs = [["base", loadContent()], ["base + example", loadContent([example])]];
const checkModel = (m, at) => { assert.ok(m.parts.length, `${at} has no parts`); for (const p of m.parts) { matId(p.m); shape(p.p, p.t); assert.ok([...p.at, ...p.size].every(Number.isFinite), `${at}: a part has a bad number`); } for (const k of m.marks ?? []) assert.ok(k.at.every(Number.isFinite), `${at}: a mark has a bad place`); };

for (const [name, reg] of packs) {
  test(`${name}: every reference and pixelfx id exists`, () => assert.deepEqual(reg.validate(effectIds), []));
  test(`${name}: icons are 12 x 12 in known colours`, () => { for (const i of reg.all("icons")) { assert.equal(i.art.length, 12, i.id); for (const row of i.art) { assert.equal(row.length, 12, `${i.id}: ${row}`); for (const c of row) assert.ok(c === "." || PALETTE[c], `${i.id} uses "${c}"`); } } });
  test(`${name}: every building, prop, entrance and room can be modelled`, () => {
    for (const b of reg.all("buildings")) for (const level of [1, 2, 3]) checkModel(buildingModel(b, level, 0), `${b.id} level ${level}`);
    for (const m of reg.all("models")) checkModel(m.make ? m.make(1) : m, m.id);
    for (const t of reg.all("themes")) for (const boss of [false, true]) checkModel(roomModel(reg, t, { w: 13, d: 9, seed: 4, boss }), t.id);
  });
  test(`${name}: everyone can be drawn, alive and falling`, () => {
    for (const kind of ["mobs", "bosses", "classes", "villagers"]) for (const d of reg.all(kind)) { const B = new Body(); for (const dead of [0, 0.4]) { B.clear(); drawBody(B, d.rig ?? "biped", d.look, 0, 0, 0, 0, d.look.size ?? 1, { t: 1, phase: 0, walk: 0.5, wind: 0.4, swing: 0.2, flash: 0, dead, seed: 5 }); const n = Object.values(B.lists).reduce((s, l) => s + l.n, 0); assert.ok(n > 3, `${kind}/${d.id} draws only ${n} shapes`); for (const l of Object.values(B.lists)) for (let i = 0; i < l.n; i++) for (let k = 0; k < 12; k++) assert.ok(Number.isFinite(l.f[i * 14 + k]), `${kind}/${d.id} has a bad number`); } }
  });
  test(`${name}: whatever is for sale has a shop, and every shop has something to sell`, () => {
    const slots = new Set(reg.all("buildings").flatMap(shopSlots)); for (const i of reg.all("items")) assert.ok(slots.has(i.slot), `nobody sells ${i.id} (slot ${i.slot})`);
    for (const s of slots) assert.ok(reg.all("items").some((i) => i.slot === s && i.tier <= 2), `nothing to sell in slot ${s} at level 1`);
  });
  test(`${name}: sounds named by content exist`, () => { for (const kind of ["abilities", "powers"]) for (const a of reg.all(kind)) if (a.sfx) assert.ok(SOUND_IDS.includes(a.sfx), `${kind}/${a.id}: no sound "${a.sfx}"`); });
}
test("the example pack adds at least one of nearly every kind", () => { const left = Object.keys(KINDS).filter((k) => !example[k]); assert.deepEqual(left, ["statuses", "categories", "ranks"]); });
test("a pack's own icon is known to signs, buttons and labels", () => { assert.equal(iconArt("fish"), example.icons.fish.art); const sign = (icon) => buildingModel({ id: "x", size: [2, 2], kit: { sign: icon } }).parts.length; assert.ok(sign("fish") > sign(undefined) + 5); });
test("mistakes are explained in words", () => {
  const reg = loadContent([{ id: "bad", mobs: { oops: { name: "Oops", rig: "blob", hp: 1, atk: 1, basic: "nothing" } }, abilities: { zap: { name: "Zap", kind: "area", fx: { area: "no/such" } } }, buildings: { hut: { name: "Hut" } } }]), out = reg.validate(effectIds).join("\n");
  assert.match(out, /mobs\/oops: basic names "nothing", which is not in abilities/); assert.match(out, /pixelfx effect "no\/such"/); assert.match(out, /buildings\/hut is missing "size"/);
  assert.throws(() => new Registry().add({ id: "x", monsters: {} }), /"monsters" is not a kind of content/); assert.throws(() => reg.get("mobs", "nobody"), /No mobs called "nobody"/);
});
