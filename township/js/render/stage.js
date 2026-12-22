// Stands the game on the renderer: the town, or a dungeon room, with everyone in it. It reads the simulation and never changes it.

import { clamp, dist, hash, lerp, mix, rgb, TAU } from "../core/util.js";
import { LAND, WATER } from "../sim/map.js";
import { DAY, MAYOR, ROOM, SEASON_DAYS } from "../sim/sim.js";
import { centre, footprint } from "../sim/town.js";
import { crowd } from "../sim/arena.js";
import { formOf } from "../sim/combat.js";
import { buildingModel, pen, tree } from "../models/kit.js";
import { roomModel } from "../models/room.js";
import { Batch } from "./renderer.js";
import { Body, drawBody } from "./rigs.js";
import { Camera } from "./camera.js";
import { FxLayer } from "./fxlayer.js";
import { groundCodes, landMesh } from "./land.js";
import { roomEnv, Sky, STUDIO } from "./sky.js";
import { texture } from "./gl.js";

const FLASHES = [[/^(fire|explosions)/, "#ff9a4d"], [/^ice/, "#9fe4ff"], [/^(lightning|scifi)/, "#cfe4ff"], [/^holy/, "#ffe39a"], [/^(arcane|shadow|spawn)/, "#c98bff"], [/^nature\/(poison|acid|toxic)/, "#a8e05a"], [/^impacts\/crit/, "#fff0b0"]];
const flashOf = (id) => { const f = FLASHES.find(([r]) => r.test(id)); return f && rgb(f[1]); };
const SLOW = 1.5; // seconds of slow motion when a boss falls
const turnTo = (a, b, k) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * k; };

/** A named model, whether it is drawn by code or written down as parts. */
const modelFrom = (m, seed) => (m.make ? m.make(seed) : { parts: m.parts, marks: m.marks ?? [] });

export class Stage {
  constructor(renderer, reg, { layers, share } = {}) {
    this.r = renderer; this.reg = reg; this.name = "main"; this.fx = new FxLayer(renderer.gl, layers, share); this.body = new Body(); this.sky = new Sky(); this.zone = "town"; this.looks = new Map(); this.seen = new Map(); this.flashes = []; this.floats = []; this.onEvent = null;
    this.cams = { town: new Camera(), room: new Camera() }; this.cams.room.bounds = 4; this.cams.room.zoom = this.cams.room.wantZoom = 42; this.white = 0; this.fade = 0; this.t = 0; this.smoke = true;
    // weight: a freeze on heavy blows, slow motion when a boss falls, and a look at a boss before the fight. motion: whether the player wants any of it
    this.motion = true; this.rate = 1; this.hold = 0; this.slow = 0; this.beat = 0; this.shot = null;
  }
  /** Whether something in a zone is on this stage: a bout in the arena is fought in the middle of the town. */
  here(zone) { return zone === this.zone || (zone === "arena" && this.zone === "town"); }
  get cam() { return this.zone === "town" ? this.cams.town : this.cams.room; }
  open(sim) {
    this.sim = sim; this.zone = "town"; this.fx.clear(); this.seen.clear(); this.sky = new Sky(); this.rev = -1; this.floats = []; this.flashes = []; const gl = this.r.gl, m = sim.map, N = m.N;
    this.r.drop("land"); this.land = new Batch(this.r.model("land", () => landMesh(m))); this.land.add(0, 0, 0); this.codes = new Uint8Array(N * N); if (this.ground) { gl.deleteTexture(this.ground); gl.deleteTexture(this.shore); }
    this.ground = texture(gl, N, N, { format: "r8", data: this.codes }); this.shore = texture(gl, N * 4, N * 4, { format: "r8", data: m.shore, filter: gl.LINEAR }); this.scenery = new Map(); this.houses = new Map(); this.fixed = []; this.sites(); this.cams.town.look(0, 0, true); this.cams.town.bounds = sim.town.radius;
    // the effects this content can call for, recorded while nothing much is happening
    const want = new Set(); for (const a of this.reg.all("abilities")) for (const f of Object.values(a.fx ?? {})) if (f) want.add(f); for (const s of this.reg.all("statuses")) if (s.fx) want.add(s.fx); for (const c of this.reg.all("champions")) if (c.fx) want.add(c.fx); this.fx.want(["spawn/poof", "spawn/soul-rise", "ui/confetti", "impacts/crit-hit", ...want]);
  }
  batch(set, key, make) { let b = set.get(key); if (!b) set.set(key, (b = new Batch(this.r.model(key, make)))); return b; }
  prop(set, id, seed, ...at) { this.batch(set, `${id}:${seed}`, () => modelFrom(this.reg.get("models", id), seed)).add(...at); }

  // ---------------------------------------------------------------- the town
  /** Dungeon mouths and the sky gate, which never move. */
  sites() {
    const { map, reg, S } = this.sim, set = new Map(); this.siteMarks = [];
    const put = (id, x, y, z, yaw) => { const m = this.batch(set, `${id}:1`, () => modelFrom(reg.get("models", id), 1)); m.add(x, y, z, yaw); this.siteMarks.push(...this.place(m.model.marks, x, y, z, yaw)); };
    this.siteAt = {}; for (const [id, s] of Object.entries(map.sites)) { put(reg.get("dungeons", id).entrance, s.x, s.y, s.z, Math.atan2(-s.x, -s.z)); this.siteAt[id] = s; } const g = map.gate; put("skygate", g.x, g.y, g.z, Math.atan2(-g.x, -g.z)); this.fixed = [...set.values()]; void S;
  }
  place(marks, x, y, z, yaw) { const c = Math.cos(yaw), s = Math.sin(yaw); return marks.map((m) => ({ ...m, x: x + m.at[0] * c + m.at[2] * s, y: y + m.at[1], z: z - m.at[0] * s + m.at[2] * c, rgb: m.color ? rgb(m.color) : null, ph: hash(x * 7, z * 7, m.at[0] * 9) })); }
  /** Trees, flowers, bridges and the ground's codes: rebuilt when something is built, paved or felled. */
  dress() {
    const { map, S, town } = this.sim, rev = (this.sim.layoutRev ?? 0) * 1e5 + S.felled.length * 7 + S.roads.length; if (rev === this.rev) return; this.rev = rev; for (const b of this.scenery.values()) b.clear(); const P = town.palette, { N } = map, gl = this.r.gl;
    groundCodes(this.sim, this.codes); gl.bindTexture(gl.TEXTURE_2D, this.ground); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RED, gl.UNSIGNED_BYTE, this.codes);
    for (let k = 0; k < N * N; k++) {
      const { x, z } = map.tileOf(k), i = k % N, j = (k / N) | 0, t = map.tree[k], y = map.h[k], h = (n) => hash(i, j, n);
      if (map.kind[k] === LAND) {
        if (t && t < 200) { const v = t % 5, leaf = v < 2 ? P.leaf : v < 4 ? P.leaf2 : P.kind === "leafy" ? "#6fae5a" : P.leaf; this.batch(this.scenery, `tree:${P.kind}:${v}:${leaf}`, () => { const g = pen(v + 3); tree(g, 1, leaf, v, P.kind); return g; }).add(x + 0.5 + (h(1) - 0.5) * 0.4, y - 0.02, z + 0.5 + (h(2) - 0.5) * 0.4, h(3) * TAU, { scale: 0.92 + h(4) * 0.5, seed: h(5) }); }
        else if (t) this.prop(this.scenery, "boulder", t - 199, x + 0.5, y, z + 0.5, h(3) * TAU, { scale: 0.7 + h(4) * 0.6 });
        else if (!this.codes[k] && y < 2.2) { const r = h(6); if (r < 0.2) this.prop(this.scenery, "tuft", 1 + (i % 3), x + h(7), y, z + h(8), h(9) * TAU, { scale: 0.9 + h(4) * 0.5, seed: h(5) }); else if (r < 0.27 && !P.dry) this.prop(this.scenery, "bloom", 1 + (j % 4), x + h(7), y, z + h(8), h(9) * TAU, { seed: h(5) }); }
      } else if (map.kind[k] === WATER && (map.bridge[k] || this.sim.road[k])) {
        const wet = (a, b) => { const q = map.idx(x + a + 0.5, z + b + 0.5); return q >= 0 && map.kind[q] === WATER && !map.bridge[q] && !this.sim.road[q]; }, flow = (wet(1, 0) ? 1 : 0) + (wet(-1, 0) ? 1 : 0) >= (wet(0, 1) ? 1 : 0) + (wet(0, -1) ? 1 : 0); this.prop(this.scenery, "bridge", 1, x + 0.5, 0, z + 0.5, flow ? Math.PI / 2 : 0);
        for (const [a, b, r] of [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]]) if (wet(a, b)) this.prop(this.scenery, "rail", 1, x + 0.5, 0, z + 0.5, r);
      }
    }
    this.marks = new Map(); // where each building's lamps and chimneys are
    for (const b of S.buildings) this.marks.set(b.id, null);
  }
  modelOf(def, level, seed) { const n = Array.isArray(def.kit?.roofColor) ? def.kit.roofColor.length : 1, v = seed % n; return [`b:${def.id}:${level}:${v}`, () => buildingModel(def, level, v)]; }
  town(ui, dt) {
    const { S } = this.sim, set = this.houses; for (const b of set.values()) b.clear(); const seen = this.marks;
    this.lifted = ui.lifted ?? null; for (const b of S.buildings) {
      if (b.id === this.lifted) continue; // in the air: drawn as the ghost
      const def = this.sim.bdef(b), level = def.fixed ? clamp(1 + Math.floor(S.rank / 2), 1, 3) : b.level, bt = this.batch(set, ...this.modelOf(def, level, b.seed)), c = centre(this.sim, b), yaw = (b.rot * Math.PI) / 2, top = bt.model.top, pick = ui.pick?.b === b.id || ui.select?.b === b.id ? 1 : 0, was = b.level > 1 && !b.done;
      if (was) this.batch(set, ...this.modelOf(def, b.level - 1, b.seed)).add(c.x, 0, c.z, yaw, { pick });
      bt.add(c.x, 0, c.z, yaw, { clip: b.ruined ? top * 0.42 : b.done ? 99 : top * clamp((b.built - 0.12) / 0.88), flash: b.hurt > 0 ? b.hurt * 1.6 : 0, pick, tint: b.ruined ? [0.42, 0.38, 0.42] : null, seed: (b.seed % 97) / 97 });
      const [w, d] = footprint(def, b.rot); if (!b.done && def.size[0] * def.size[1] > 1) for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) if (i === 0 || j === 0 || i === w - 1 || j === d - 1) for (let k = 0; k < Math.min(2, Math.ceil(top * 0.6)); k++) this.prop(set, "scaffold", 1, b.x + i + 0.5, k, b.z + j + 0.5, 0);
      if (b.ruined) for (let i = 0; i < w; i += 2) this.prop(set, "rubble", 1 + (i % 3), b.x + i + 0.5, 0, b.z + (i % d) + 0.6, i);
      const spot = `${level}:${b.x}:${b.z}:${b.rot}`; if (seen.get(b.id)?.spot !== spot) seen.set(b.id, { spot, list: this.place(bt.model.marks, c.x, 0, c.z, yaw), c });
    }
    if (ui.ghost) { const g = ui.ghost, def = this.reg.get("buildings", g.def), [w, d] = footprint(def, g.rot), bt = this.batch(set, ...this.modelOf(def, g.level ?? 1, g.seed ?? 0)); bt.add(g.x + w / 2, g.lift ?? 0.04, g.z + d / 2, (g.rot * Math.PI) / 2, { tint: g.ok ? [0.8, 1.15, 0.95] : [1.25, 0.6, 0.6], flash: 0.12 + Math.sin(this.t * 6) * 0.06 }); }
    for (const t of ui.tiles ?? []) this.batch(set, t.was ? "plate:was" : t.ok ? "plate:ok" : "plate:no", () => { const g = pen(1); g.box(0, 0, 0, t.was ? 0.5 : 0.94, 0.05, t.was ? 0.5 : 0.94, t.was ? "#ffd98a" : t.ok ? "#7ff0b0" : "#ff6a6a", "glow"); return g; }).add(t.x + 0.5, 0.01, t.z + 0.5);
    void dt;
  }

  // ---------------------------------------------------------------- a dungeon room
  room(run) {
    const d = this.reg.get("dungeons", run.d), theme = this.reg.get("themes", d.theme), key = `room:${this.name}:${run.d}:${run.boss ? "b" : ""}${run.seed}`;
    if (this.roomKey !== key) { if (this.roomKey) this.r.drop(this.roomKey); this.roomKey = key; const m = this.r.model(key, () => roomModel(this.reg, theme, { ...ROOM, seed: run.seed % 100000, boss: run.boss })); this.roomBatch = new Batch(m); this.roomBatch.add(0, 0, 0); this.roomMarks = this.place(m.marks, 0, 0, 0, 0); this.roomLight = roomEnv(theme); }
    // what stands in this room alone: a chest, a cage, a campfire
    this.things ??= new Map(); for (const b of this.things.values()) b.clear(); this.thingMarks = []; for (const t of run.things ?? []) { const yaw = ((t.r ?? 0) * Math.PI) / 180, k = t.s ?? 1, b = this.batch(this.things, `${t.m}:1`, () => modelFrom(this.reg.get("models", t.m), 1)); b.add(t.x, 0, t.z, yaw, { scale: k }); this.thingMarks.push(...this.place(b.model.marks.map((m) => ({ ...m, at: m.at.map((v) => v * k), ...(m.r ? { r: m.r * k } : {}) })), t.x, 0, t.z, yaw)); }
    return theme;
  }

  // ---------------------------------------------------------------- everybody
  lookOf(a, def) {
    const g = a.gear ?? {}, key = `${a.kind}:${a.def}:${def.id}:${a.champ ?? ""}:${g.weapon ?? ""}:${g.armor ?? ""}`; let l = this.looks.get(key); if (l) return l; const w = g.weapon && this.reg.find("items", g.weapon), r = g.armor && this.reg.find("items", g.armor); l = { ...def.look };
    if (w) { l.weaponColor = w.color; l.weaponGlow = w.glow ? 0.7 : 0; if (w.relic && l.glow) l.glow = w.color; } if (r && def.look.armor) l.armorColor = r.color; else if (r && (r.tier > 2 || r.relic) && !def.look.robe && !def.look.bare) l.armor = l.armorColor = r.color;
    const c = a.champ && this.reg.find("champions", a.champ); if (c) for (const k in l) { const dye = (v) => (typeof v === "string" && v[0] === "#" ? mix(v, c.color, c.tint ?? 0.3) : v); l[k] = Array.isArray(l[k]) ? l[k].map(dye) : dye(l[k]); } this.looks.set(key, l); return l;
  }
  /** The light somebody carries: a champion's own, or that of the relics on a hero. */
  halo(a) { const c = a.champ ? this.reg.find("champions", a.champ) : null; if (c) return { color: rgb(c.color), r: 2.1 * a.size, k: 0.85 }; if (a.kind !== "adv") return null; for (const s in a.gear ?? {}) { const it = a.gear[s] && this.reg.find("items", a.gear[s]); if (it?.relic) return { color: rgb(it.color), r: 1.8, k: 0.6 }; } return null; }
  /** People in the stands while a tournament is on. */
  stands(on) {
    const sim = this.sim, b = sim.building(on.b); if (!b) return; const c = centre(sim, b), yaw = (b.rot * Math.PI) / 2, cs = Math.cos(yaw), sn = Math.sin(yaw), kinds = this.reg.all("villagers"), n = Math.min(38, Math.round(crowd(sim, on.purse).heads * 0.6 * (on.phase === "call" ? clamp(on.t / 14) : 1))), B = this.body, wild = on.phase === "after" ? 1 : on.phase === "fight" ? 0.35 : 0.08;
    for (let i = 0; i < n; i++) { const h = hash(i, b.id, 3), row = i % 2, a = Math.PI / 2 + ((((i >> 1) * 7) % 19 + 1) / 20) * Math.PI * 2 + (row ? 0.08 : -0.06), r = row ? 2.36 : 2.06, lx = Math.cos(a) * r, lz = Math.sin(a) * r, x = c.x + lx * cs + lz * sn, z = c.z - lx * sn + lz * cs, def = kinds[Math.floor(h * kinds.length)], up = Math.sin(this.t * 1.1 + h * 40) > 1 - wild * 2;
      drawBody(B, def.rig ?? "biped", def.look, x, row ? 0.77 + (b.level - 1) * 0.14 : 0.42, z, Math.atan2(c.x - x, c.z - z), 0.78, { t: this.t + h * 9, phase: 0, walk: 0, wind: 0, swing: 0, flash: 0, dead: 0, cheer: up, seed: Math.floor(h * 997) }); }
  }
  /** A beastmaster's friend walks about town too, though the simulation has no need of it there. */
  heel(a, v, dt) {
    const id = `pet:${a.id}`, def = this.reg.get("mobs", this.sim.defOf(a).pet); let p = this.seen.get(id); const tx = v.x - Math.sin(v.dir) * 0.62 - Math.cos(v.dir) * 0.3, tz = v.z - Math.cos(v.dir) * 0.62 + Math.sin(v.dir) * 0.3; if (!p || Math.hypot(p.x - tx, p.z - tz) > 4) this.seen.set(id, (p = { x: tx, z: tz, y: v.y, dir: v.dir, ph: 0, walk: 0 }));
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), step = Math.min(d, dt * 2.2 * clamp((d - 0.12) * 3)); if (d > 1e-4) { p.x += (dx / d) * step; p.z += (dz / d) * step; } p.walk = lerp(p.walk, step > dt * 0.2 ? 1 : 0, 1 - Math.exp(-dt * 10)); p.ph += step * 4.6; if (p.walk > 0.3) p.dir = turnTo(p.dir, Math.atan2(dx, dz), 1 - Math.exp(-dt * 9)); p.y = lerp(p.y, v.y, 1 - Math.exp(-dt * 12));
    drawBody(this.body, def.rig, this.lookOf({ kind: "mob", def: def.id }, def), p.x, p.y, p.z, p.dir, def.look.size ?? 1, { t: this.t, phase: p.ph, walk: p.walk, wind: 0, swing: 0, flash: 0, dead: 0, seed: a.seed });
  }
  actors(dt, alpha, ui) {
    const sim = this.sim, B = this.body; B.clear(); const list = []; let moving = 0; this.halos = [];
    for (const a of sim.S.actors) {
      if (!this.here(a.zone) || a.inside) { if (this.seen.has(a.id)) { this.seen.delete(a.id); this.seen.delete(`pet:${a.id}`); } continue; } let v = this.seen.get(a.id); if (!v) this.seen.set(a.id, (v = { dir: a.dir, ph: hash(a.seed) * 6, walk: 0, x: a.x, z: a.z, y: a.y }));
      const jump = Math.abs(a.x - a.px) + Math.abs(a.z - a.pz) > 1.6, x = jump ? a.x : lerp(a.px, a.x, alpha), z = jump ? a.z : lerp(a.pz, a.z, alpha), step = Math.hypot(x - v.x, z - v.z), form = a.status.length ? formOf(sim, a) : null, def = form ?? sim.defOf(a), fly = def.fly ?? 0; v.walk = lerp(v.walk, a.moving && !a.dead && step > 1e-5 ? 1 : 0, 1 - Math.exp(-dt * 10)); v.ph += Math.min(step, 0.6) * (4.6 / Math.sqrt(a.size)); v.dir = turnTo(v.dir, this.shot && a.boss ? this.cam.yaw : a.dir, 1 - Math.exp(-dt * (this.shot && a.boss ? 60 : 12))); v.x = x; v.z = z; v.y = lerp(v.y, a.y + fly, jump ? 1 : 1 - Math.exp(-dt * 16));
      const busy = a.cast, s = { t: this.t, phase: v.ph, walk: v.walk, wind: busy ? clamp(1 - busy.t / busy.T) : 0, swing: a.swing > 0 && !busy ? clamp(a.swing / 0.28) : 0, flash: a.flash > 0 ? clamp(a.flash / 0.18) * 0.9 : 0, dead: a.dead || 0, cheer: a.cheer > 0, work: a.kind === "vil" && a.mode === "work" && !a.moving, seed: a.seed, pick: ui.pick?.a === a.id || ui.select?.a === a.id };
      if (this.shot && a.boss) s.wind = Math.max(0, Math.sin((this.shot.t - 0.9) * 2.6)) * (this.shot.t < 2.1 ? 1 : 0); // it shows what it can do
      drawBody(B, def.rig ?? "biped", this.lookOf(a, def), v.x, v.y, v.z, v.dir, a.size * (a.kind === "vil" ? 0.94 : form ? form.look.size ?? 1 : 1), s); list.push({ a, v, def }); if (a.moving) moving++;
      for (const st of a.status) { const sd = this.reg.get("statuses", st.id); if (sd.fx) this.fx.loop(sd.fx, v, { scale: a.size, boost: this.zone === "town" ? 1.2 : 1 }); }
      if (a.dead) continue; const halo = this.halo(a); if (halo) this.halos.push({ x: v.x, y: v.y + 0.5, z: v.z, ...halo }); if (a.champ) { const c = this.reg.find("champions", a.champ); if (c?.fx) this.fx.loop(c.fx, v, { scale: a.size, boost: this.zone === "town" ? 1.2 : 1 }); }
      if (a.kind === "adv" && this.zone === "town" && def.pet && !sim.S.actors.some((q) => q.owner === a.id)) this.heel(a, v, dt);
    }
    const on = this.zone === "town" ? sim.S.cup?.on : null; if (on) this.stands(on); this.shown = list; return moving;
  }
  puffs(marks) { // chimney smoke, as blocks that swell as they rise and then thin out
    const B = this.body; B.flash = 0; B.pick = 0; B.glow = 0; B.fade = 0;
    for (const m of marks) if (m.kind === "smoke") {
      const n = m.big ? 10 : 7, wide = m.big ? 2.3 : 1, c = m.tint === "dark" ? "#8a8092" : m.tint === "green" ? "#bfe59a" : "#efeaf4";
      for (let i = 0; i < n; i++) { const k = (this.t * (m.big ? 0.12 : 0.11) + i / n + m.ph) % 1, s = (0.13 + 0.34 * k) * Math.min(1, k * 9) * wide; if (s < 0.05) continue; B.fade = clamp((k - 0.12) / 0.88) * 0.95; B.start(m.x + Math.sin(k * 5 + m.ph * 9) * 0.1 * wide + k * k * 0.9, m.y + k * (m.big ? 3 : 1.7), m.z - k * k * 0.45, i, 1); B.ball(0, 0, 0, s, s * 0.85, s, c, "mist"); }
    } B.fade = 0; }

  // ---------------------------------------------------------------- what happened since the last frame
  take(events) {
    for (const e of events) {
      if (e.zone === undefined || this.here(e.zone) || e.k === "sfx") switch (e.k) {
        case "fx": { const flip = e.dir ? e.dir[0] * this.cam.right[0] + e.dir[1] * this.cam.right[2] < 0 : false, big = this.zone === "town" ? 1.25 : 1; const on = e.on; this.fx.play(e.spec, e, { scale: (e.scale ?? 1) * Math.sqrt(e.size ?? 1), flip, delay: e.delay ?? 0, seed: e.seed ?? 0, boost: big, follow: on ? () => this.seen.get(on) : null }); const id = typeof e.spec === "string" ? e.spec : e.spec.id, c = flashOf(id); if (c) this.flashes.push({ x: e.x, y: (e.y ?? 0) + 0.8, z: e.z, r: 3.4 * Math.sqrt((e.scale ?? 1) * (e.size ?? 1)), color: c, t: 0, T: 0.55 }); break; }
        case "die": if (e.boss) { const f = this.sim.actor(e.id)?.side === "foe"; if (f && this.motion) { this.slow = SLOW; this.beat = 1.5; } if (f) this.white = Math.max(this.white, 0.35); } break;
        case "hit": this.weigh(e); this.floats.push({ kind: "hit", x: e.x, y: e.y + 1.05, z: e.z, text: String(e.n), t: 0, T: e.crit ? 1 : 0.7, crit: e.crit, foe: e.foe, j: (Math.random() - 0.5) * 0.5 }); break;
        case "heal": this.floats.push({ kind: "heal", x: e.x, y: e.y + 1.05, z: e.z, text: `+${e.n}`, t: 0, T: 0.9, j: (Math.random() - 0.5) * 0.4 }); break;
        case "coin": this.floats.push({ kind: "coin", x: e.x, y: e.y, z: e.z, text: `+${e.n}`, t: 0, T: 1.5, j: 0 }); break;
        case "skill": { const a = this.seen.get(e.id); if (a) this.floats.push({ kind: "skill", id: e.id, x: a.x, y: a.y + 1.5, z: a.z, text: e.name, t: 0, T: 1.1, j: 0 }); break; }
        case "say": this.floats = this.floats.filter((f) => !(f.kind === "say" && f.id === e.id)); this.floats.push({ kind: "say", id: e.id, x: 0, y: 0, z: 0, text: e.text, icon: e.icon, t: 0, T: 3.4, j: 0 }); break;
        case "shake": this.cam.shake = Math.min(7, this.cam.shake + e.n); break;
      }
      if (this.floats.length > 90) this.floats.splice(0, this.floats.length - 90);
    }
  }

  /** A heavy blow stops the world for a moment, so that it is felt. Not in a small window, not from far above the town, and not too often. */
  weigh(e) {
    if (!this.motion || this.beat > 0 || !e.by || (this.zone === "town" && this.cams.town.zoom < 36)) return; const a = this.sim.actor(e.id), by = this.sim.actor(e.by), share = e.n / (a?.maxHp ?? 1e9);
    if (share > 0.16 || (e.crit && share > 0.05) || (by?.boss && share > 0.12)) { this.hold = e.crit ? 0.07 : 0.05; this.beat = 0.75; this.cam.shake = Math.min(7, this.cam.shake + 1.2); }
  }
  /** How fast the world runs this frame, 0 to 1. Asked once a frame, before the simulation moves on. speed: the player's own. */
  tempo(dt, speed = 1) { this.beat = Math.max(0, this.beat - dt); if (this.hold > 0) { this.hold -= dt; return (this.rate = speed > 2 ? 1 : 0); } if (this.slow > 0) { this.slow -= dt; const k = clamp(this.slow / 0.45); return (this.rate = lerp(1, 0.24 / Math.max(1, speed), k)); } return (this.rate = 1); }
  /** Before a fight with a boss the view goes to it and comes back. Returns the run while it does. */
  entrance(run, dt) {
    const c = this.cams.room, on = !!run?.boss && run.phase === "enter" && !run.plain, s = this.shot; if (on && !s) { const b = this.sim.actor(run.bossId); this.shot = { zoom: c.wantZoom, x: c.tx, z: c.tz, to: c.wantZoom, t: 0 }; if (b && this.motion) { const to = Math.min(92, c.wantZoom * 1.6), k = c.wantZoom / to; this.shot.to = to; c.wantZoom = to; c.look(b.x - 0.7 + (c.tx + 0.7) * k, b.z + (c.tz + 0.7) * k - 0.7); } }
    else if (!on && s) { if (c.wantZoom === s.to && s.to !== s.zoom) { c.wantZoom = s.zoom; c.look(s.x, s.z); } this.shot = null; } else if (on && s.t < 1.4 && (s.t += dt) >= 1.4) { if (this.motion) c.shake = 5; this.onEvent?.("roar"); } else if (on) s.t += dt; return on ? run : null;
  }

  /** Draw one frame. dt: real seconds. alpha: how far we are between two simulation steps. ui: { pick, select, ghost, tiles, ring, grid }. */
  frame(dt, alpha, ui = {}, view = null) {
    const sim = this.sim, R = this.r, S = sim.S, real = dt; dt *= this.rate; this.t += dt; const run = this.zone === "town" ? null : S.runs.find((r) => r.id === this.zone); if (this.zone !== "town" && !run) { this.watch("town"); }
    this.entrance(run, dt); const cam = this.cam; cam.w = (view ?? R).w; cam.h = (view ?? R).h; cam.update(real); if (run) this.room(run); else this.dress();
    const season = sim.season, env = run ? this.roomLight : this.sky.env(dt, { hour: sim.hour, season, part: ((S.time / DAY) % SEASON_DAYS) / SEASON_DAYS, weather: S.weather.id, palette: sim.town.palette, winter: sim.town.winter ?? 0 }); this.env = env;
    let batches, marks; this.actors(dt, alpha, ui);
    if (run) { batches = [this.roomBatch, ...this.things.values()]; marks = this.thingMarks.length ? [...this.thingMarks, ...this.roomMarks] : this.roomMarks; } else { this.town(ui, dt); batches = [this.land, ...this.fixed, ...this.scenery.values(), ...this.houses.values()]; marks = [...this.siteMarks]; for (const b of S.buildings) { const m = b.id !== this.lifted && this.marks.get(b.id); if (m && b.done && !b.ruined) marks.push(...m.list); else if (m && b.ruined) marks.push({ kind: "smoke", x: m.c.x, y: 0.5, z: m.c.z, tint: "dark", ph: hash(b.id), big: true }); } this.puffs(marks); this.ambient(env, ui); }
    // light: the lamps nearest the view, dim by day, and flashes from effects
    const lights = [], night = run ? 1 : 0.12 + 0.88 * env.night; for (const f of this.flashes) { f.t += dt; const k = 1 - f.t / f.T; if (k > 0) lights.push({ ...f, k: k * 1.5, d: -1 }); } this.flashes = this.flashes.filter((f) => f.t < f.T).slice(-14);
    for (const m of marks) if (m.kind === "light") { const flick = m.color === "#ff9a4d" || m.color === "#ff8a3c" ? 1 + Math.sin(this.t * 9 + m.ph * 40) * 0.06 + Math.sin(this.t * 23 + m.ph * 90) * 0.04 : 1; lights.push({ x: m.x, y: m.y, z: m.z, r: m.r * (run ? 1.25 : 1.15), color: m.rgb, k: m.k * night * flick, d: Math.hypot(m.x - cam.x, m.z - cam.z) }); } for (const p of this.halos.slice(0, 12)) lights.push({ ...p, k: p.k * (run ? 1 : night), d: run ? 0 : Math.hypot(p.x - cam.x, p.z - cam.z) }); lights.sort((p, q) => p.d - q.d);
    for (const m of marks) if (m.kind === "fx" && (run || Math.hypot(m.x - cam.x, m.z - cam.z) < cam.hw + 8)) this.fx.loop({ id: m.id, scale: m.scale, light: m.light }, m, { boost: 1 });
    for (const b of S.buildings) { const def = sim.bdef(b); if (run || !b.done || b.ruined || !def.fx) continue; const c = this.marks.get(b.id)?.c; if (c) for (const f of def.fx) this.fx.loop(f, { x: c.x, y: 0, z: c.z }); }
    for (const b of S.buildings) { const def = sim.bdef(b); if (!run && def.light && b.done && !b.ruined) { const c = centre(sim, b); lights.push({ x: c.x, y: def.light.y ?? 1.2, z: c.z, r: def.light.r ?? 3, color: rgb(def.light.color), k: night, d: Math.hypot(c.x - cam.x, c.z - cam.z) }); } } lights.sort((p, q) => p.d - q.d);
    // projectiles
    for (const s of sim.shots) if (this.here(s.zone)) { const f = this.reg.get("abilities", s.ab).fx?.travel; if (!f) continue; const k = clamp(1 - Math.hypot(s.tx - s.x, s.tz - s.z) / s.d0), dx = s.dx ?? s.tx - s.x, dz = s.dz ?? s.tz - s.z, sx = dx * cam.right[0] + dz * cam.right[2], sy = dx * cam.up[0] + dz * cam.up[2]; this.fx.loop(f, { x: s.x, y: s.y + Math.sin(k * Math.PI) * 0.35, z: s.z }, { angle: Math.atan2(-sy, sx), boost: this.zone === "town" ? 1.25 : 1 }); const c = flashOf(typeof f === "string" ? f : f.id); if (c) lights.unshift({ x: s.x, y: 0.7, z: s.z, r: 2.4, color: c, k: 0.9, d: -1 }); }
    const fx = this.fx.update(dt, cam.ppu); fx.tex = this.fx.tex;
    R.draw({ cam, env, batches, body: this.body, lights, fx, ground: run ? null : this.ground, shore: run ? null : this.shore, mapN: sim.map.N, focus: run ? { x: 0, z: 0, r: 12 } : null, ring: ui.ring, claim: !run && ui.claim ? sim.rank.claim : 0, grid: ui.grid }, view ? 0 : dt, view?.T);
    if (env.rain > 0.9 && !run && Math.random() < dt * 0.09) this.white = 0.5; this.white = Math.max(0, this.white - real * 2.4); this.fade = Math.max(0, this.fade - real * 2.6); R.present(cam, env, { flash: this.white, fade: this.fade }, view ?? undefined);
    for (const f of this.floats) f.t += dt; this.floats = this.floats.filter((f) => f.t < f.T);
  }
  /** Small life that needs no simulation: fish in the water, birds, fireflies on warm nights. */
  ambient(env) { const w = this.sim.map, c = this.cams.town; if (env.night > 0.6 && env.season < 3 && env.rain < 0.1) for (let i = 0; i < 16; i++) { const x = c.x + Math.sin(this.t * 0.13 + i * 2.4) * (4 + i * 0.9), z = c.z + Math.cos(this.t * 0.11 + i * 1.7) * (4 + i * 0.8); if (w.kindAt(x, z) === LAND) { const B = this.body, b = Math.sin(this.t * 3 + i * 2) > -0.2; if (b) { B.fade = 0; B.flash = 0; B.pick = 0; B.start(x, w.heightAt(x, z) + 0.5 + Math.sin(this.t * 1.3 + i) * 0.3, z, 0, 1); B.box(0, 0, 0, 0.06, 0.06, 0.06, "#e8ff8a", "glow"); } } } if (env.night < 0.5 && env.rain < 0.2) for (let i = 0; i < 7; i++) { const B = this.body, a = this.t * 0.16 + i * 0.33, q = 17 + (i % 3) * 1.6, x = Math.cos(a) * q, z = Math.sin(a) * q, f = Math.sin(this.t * 9 + i * 2) * 0.6; B.fade = 0; B.flash = 0; B.pick = 0; B.start(x, 7.5 + Math.sin(a * 3) + (i % 2) * 0.4, z, Math.atan2(-Math.sin(a), Math.cos(a)), 1); B.box(0, 0, 0, 0.1, 0.08, 0.3, "#fff8ee"); for (const k of [-1, 1]) B.joint(k * 0.05, 0.04, 0, 0, 0, k * f, () => B.box(k * 0.17, 0, 0, 0.32, 0.03, 0.14, "#f2f6ff")); } }

  /** Pictures for the interface: a building, or someone. */
  picture(kind, id, { w = 72, h = 72, level = 1, seed = 3, gear = null, face = false, champ = null } = {}) {
    if (kind === "building") { const def = this.reg.get("buildings", id), m = this.r.model(...this.modelOf(def, level, seed)), span = def.size[0] + def.size[1], ppu = Math.min((w - 6) / (span * 0.72), (h - 6) / (span * 0.36 + m.top * 0.88)); return this.r.portrait({ model: m, w, h, ppu, at: [0, m.top * 0.5 - 0.02, 0], env: STUDIO }); }
    if (kind === "model") { const m = this.r.model(`${id}:1`, () => modelFrom(this.reg.get("models", id), 1)); return this.r.portrait({ model: m, w, h, ppu: (h - 6) / (m.top + 2.4), at: [0, m.top * 0.5, 0], env: STUDIO }); }
    const def = kind === "mayor" ? MAYOR : this.reg.get(kind, id), B = new Body(), look = this.lookOf({ kind, def: id, gear, champ }, def), size = def.look.size ?? 1, big = !["biped", undefined].includes(def.rig), wide = { kraken: 0.6, crab: 0.8 }[def.rig] ?? 1; drawBody(B, def.rig ?? "biped", look, 0, 0, 0, face ? 0.45 : 0.62, 1, { t: 1.2, phase: 0.6, walk: 0, wind: 0, swing: 0, flash: 0, dead: 0, seed });
    return this.r.portrait({ body: B, w, h, ppu: face ? h * 1.32 : big ? (h / 1.75) * wide : h / 1.55, at: face ? [0, 0.74, 0] : [0, big ? 0.52 : 0.6, 0], yaw: 0.2, env: STUDIO, size });
  }

  /** Change what is on screen: "town" or a run's id. */
  watch(zone) { if (zone === this.zone) return; this.zone = zone; this.fx.clear(); this.seen.clear(); this.floats = []; this.flashes = []; this.fade = 1; this.hold = this.slow = 0; if (this.shot) { this.cams.room.wantZoom = this.shot.zoom; this.shot = null; } if (zone !== "town") { const c = this.cams.room; c.look(-0.7, -0.7, true); } }
  /** Whoever or whatever is under an art pixel. fat: for a finger, the mayor is easier to hit. houses: people do not count. */
  pick(px, py, { fat = false, houses = false } = {}) {
    const cam = this.cam, P = cam.ppu; let best = null, bd = 1e9; for (const { a, v } of (houses ? null : this.shown) ?? []) { if (a.dead) continue; const wide = fat && a.kind === "mayor", f = cam.project(v.x, v.y, v.z), h = 0.95 * a.size * P * 0.87 + (wide ? 8 : 0), w = Math.max(wide ? 13 : 5, 0.3 * a.size * P), dx = Math.abs(px - f.x), dy = f.y - py; if (dx > w || dy < -4 || dy > h + 3) continue; const s = dx + Math.abs(dy - h / 2) * 0.3; if (s < bd) { bd = s; best = { a: a.id }; } } if (best) return best; if (this.zone !== "town") return null;
    const m = this.sim.map; for (let t = 5; t >= -0.3; t -= 0.12) { const g = cam.ground(px, py, t), k = m.idx(g.x, g.z); if (k < 0) continue; const id = this.sim.grid[k]; if (id) { const b = this.sim.building(id), def = b && this.sim.bdef(b); if (b && t < (def.open ? 0.4 : (this.r.models.get(this.modelOf(def, def.fixed ? clamp(1 + Math.floor(this.sim.S.rank / 2), 1, 3) : b.level, b.seed)[0])?.top ?? 1.5) * 0.8)) return { b: b.id }; } for (const [id, s] of Object.entries(m.sites)) if (Math.hypot(g.x - s.x, g.z - s.z) < 2.4 - Math.max(0, t - s.y) * 0.4 && t < s.y + 3) return { d: id }; if (m.kind[k] !== 0 && t <= Math.max(0, m.h[k]) + 0.06) return { x: g.x, z: g.z }; } return null;
  }
  groundAt(px, py) { return this.cam.ground(px, py, 0); }
  /** Is an art pixel on the building being placed or moved, any part of it? at: { x, z, rot }. */
  onGhost(px, py, def, at) { const [w, d] = footprint(def, at.rot), top = def.open ? 0.5 : this.r.models.get(this.modelOf(def, 1, 0)[0])?.top ?? 1.5; for (let t = top; t >= 0; t -= 0.2) { const g = this.cam.ground(px, py, t); if (g.x > at.x - 0.2 && g.x < at.x + w + 0.2 && g.z > at.z - 0.2 && g.z < at.z + d + 0.2) return true; } return false; }
}

/** A small window on one party's fight, shown over the town. It draws rooms only, with the main stage's recorded effects. */
export class Lens extends Stage {
  constructor(renderer, reg, main) { super(renderer, reg, { layers: 24, share: main.fx }); this.name = "lens"; this.motion = false; this.cams.room.zoom = this.cams.room.wantZoom = 34; this.view = null; this.shown = []; this.owed = 0; this.skip = false; }
  open(sim) { this.sim = sim; this.zone = "town"; this.fx.clear(); this.seen.clear(); this.floats = []; this.flashes = []; this.shown = []; }
  /** at: { x, y, w, h } in CSS pixels. */
  show(run, at, dt, alpha, clock = 0) {
    const R = this.r, d = R.dpr, px = (n) => Math.round(n * d), was = this.view?.T; if (at.w < 40 || at.h < 40) return; this.view = R.window(px(at.x), px(at.y), px(at.w), px(at.h), Math.max(1, Math.round(d)), this.view); this.owed += dt;
    // every other frame the last picture will do: half the work, and nobody can tell at this size
    this.skip = !this.skip && this.zone === run.id && this.view.T === was; if (this.skip) return R.present(this.cam, this.env, { flash: this.white, fade: this.fade }, this.view); if (this.zone !== run.id) this.watch(run.id); this.fx.clock = Math.max(this.fx.clock, clock); const gone = this.owed; this.owed = 0;
    // keep the middle of the fight in the middle of the window
    let x = 0, z = 0, n = 0; for (const a of this.sim.S.actors) if (a.zone === run.id && a.hp > 0) { const w = a.boss ? (run.phase === "enter" ? 9 : 2) : 1; x += a.x * w; z += a.z * w; n += w; } if (n) this.cam.look((x / n) * 0.9 - 0.3, (z / n) * 0.9 - 0.3); this.frame(gone, alpha, {}, this.view);
  }
  /** Where a point in the room is on the page, in CSS pixels. */
  toCss(x, y, z) { const V = this.view, c = this.cam, p = c.project(x, y, z), k = V.scale / this.r.dpr; return { x: V.x / this.r.dpr + (p.x - V.mx - c.fx) * k, y: V.y / this.r.dpr + (p.y - V.my + c.fy) * k }; }
}
export { dist };
