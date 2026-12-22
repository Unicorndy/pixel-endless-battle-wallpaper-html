// The game in the page: input, the loop, saving, and the object (G) that the interface talks to.

import { clamp, dist } from "./core/util.js";
import { loadContent } from "./packs/index.js";
import { Sim } from "./sim/sim.js";
import { centre, footprint } from "./sim/town.js";
import { powerState } from "./sim/progress.js";
import { champName } from "./sim/delve.js";
import { Renderer } from "./render/renderer.js";
import { Lens, Stage } from "./render/stage.js";
import { Saves } from "./saves.js";
import { h, patch } from "./ui/dom.js";
import { installArt } from "./ui/art.js";
import { loadFont } from "./ui/font.js";
import { Overlay } from "./ui/overlay.js";
import { Talk } from "./talk.js";
import { type } from "./ui/talk.js";
import { hud } from "./ui/hud.js";
import { tell } from "./ui/fight.js";
import { title } from "./ui/title.js";
import { islandPicture } from "./ui/island.js";
import { Sound, SOUND_IDS } from "./audio/sound.js";
import { demoTown } from "./demo.js";

const SAVE = "endless-township:save", PREFS = "endless-township:settings", $ = (q) => document.querySelector(q);
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, write = (k, v) => { try { localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v)); return true; } catch { return false; } };
const DEFAULTS = { sound: false, music: 0.6, sfx: 0.8, plain: false, shake: true, glow: true, ask: true, guide: "all", lines: 360, lens: innerWidth >= 1000 && innerHeight >= 620 };
const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const canvas = $("#view"), ui = $("#ui");
let renderer; try { renderer = new Renderer(canvas); } catch (e) { $("#sorry").hidden = false; if (String(e?.message ?? e) !== "no-webgl2") $("#sorry small").textContent = String(e?.message ?? e); throw e; }
const reg = loadContent(), stage = new Stage(renderer, reg), overlay = new Overlay($("#marks")), sound = new Sound(), lens = new Lens(renderer, reg, stage);
let disk = null; try { disk = window.localStorage; } catch { /* storage is off */ }

export const G = {
  reg, stage, sound(id) { sound.play(id); }, settings: { ...DEFAULTS, ...read(PREFS) }, speed: 1, lastSpeed: 1, panel: null, select: null, hover: null, tool: null, tab: {}, notes: [], banner: null, tip: null, caption: null, follow: null, sure: null, reply: null, result: null, transfer: "", mode: "title", titleState: { step: "menu" }, quiet: true, saves: new Saves(disk), busy: false, saveName: "", account: [], lensId: null, touch: matchMedia("(pointer: coarse)").matches, touched: matchMedia("(pointer: coarse)").matches, dirty: true, goalsShut: innerWidth < 620 || innerHeight < 520,
  refresh() { this.dirty = true; },

  // ---------------------------------------------------------------- saying things
  say(text, tone = "info", icon = null) { note({ text, tone, icon: icon ?? (tone === "bad" ? "frown" : tone === "good" ? "smile" : "scroll") }); },
  // ---------------------------------------------------------------- panels
  open(p) { this.panel = p; this.sure = null; if (p !== "select") this.select = null; if ((p !== "build" && this.tool?.k === "build") || this.tool?.k === "move" || this.tool?.k === "walk") this.dropTool(); if (p !== "letter") this.reply = null; this.refresh(); },
  close() { this.panel = null; this.select = null; this.sure = null; this.reply = null; this.follow = null; this.sound("click"); if (this.tool?.k === "build") this.stopTool(); this.refresh(); },
  toggle(p) { this.sound("click"); this.panel === p ? this.close() : this.open(p); },
  panelKey() { return `${this.panel}:${this.select ? JSON.stringify(this.select) : ""}`; },
  /** Select { a } someone, { b } a building or { d } a dungeon; look: go there too. */
  pick(sel, look = false) { if (!sel) return this.close(); this.dropTool(); this.open("select"); this.select = sel; this.sound("click"); if (look) { if (sel.b) { const b = this.sim.building(sel.b); if (b) this.show({ x: b.x + 1, z: b.z + 1 }); } else if (sel.a) { const a = this.sim.actor(sel.a); if (a && stage.here(a.zone)) this.show(a); } } },
  /** Look at a place in town. */
  show(at) { if (!at) return; if (at.run) return this.sim.S.runs.some((r) => r.id === at.run) ? this.watch(at.run) : this.say("That party has left the dungeon"); if (stage.zone !== "town") this.watch("town"); this.follow = null; stage.cams.town.look(at.x, at.z); if (stage.cams.town.wantZoom < 28) stage.cams.town.wantZoom = 28; this.refresh(); },
  watch(zone) { this.dropTool(); this.hover = null; this.follow = null; if (zone !== "town" && !this.sim.S.runs.some((r) => r.id === zone)) return; if (zone !== stage.zone) { this.account = []; this.caption = null; } if (zone !== "town") this.lensId = zone; stage.watch(zone); if (zone !== "town") { const c = stage.cams.room, wide = innerWidth > 860; if (innerWidth < 620) c.wantZoom = 36; c.pan(wide && innerWidth < 1000 ? 46 : 0, wide || innerHeight < 520 ? 0 : -36); c.look(c.tx, c.tz, true); } this.panel = null; this.select = null; this.refresh(); },
  /** The run in the small window: the one chosen, or a boss fight, or whoever is out. */
  lensRun() { const { runs } = this.sim.S, r = runs.find((q) => q.id === this.lensId) ?? runs.find((q) => q.boss) ?? runs[0] ?? null; this.lensId = r?.id ?? null; return r; },
  nextLens() { const { runs } = this.sim.S, i = runs.indexOf(this.lensRun()); this.lensId = runs[(i + 1) % runs.length]?.id ?? null; this.sound("click"); this.refresh(); },
  /** Watch a fight, or the next one if one is being watched. */
  nextRun() { const { runs } = this.sim.S, i = runs.findIndex((r) => r.id === stage.zone); if (!runs.length) return this.say("Nobody is in a dungeon right now"); if (i >= 0 && runs.length < 2) return this.say("No other party is out"); this.sound("click"); this.watch(i < 0 ? this.lensRun().id : runs[(i + 1) % runs.length].id); },
  showRaid() { const S = this.sim.S, f = S.actors.find((a) => a.side === "foe" && a.zone === "town" && a.hp > 0); this.show(f ?? this.sim.map.sites[S.raid?.d]); },
  /** The arena, from close by. */
  showCup() { const b = this.sim.building(this.sim.S.cup?.on?.b) ?? this.sim.S.buildings.find((q) => this.sim.bdef(q).ring); if (!b) return; if (stage.zone !== "town") this.watch("town"); this.panel = null; this.select = null; this.follow = null; const c = centre(this.sim, b), cam = stage.cams.town; cam.wantZoom = innerWidth < 700 ? 48 : 64; cam.look(c.x, c.z); this.refresh(); },
  // ---------------------------------------------------------------- goals
  goal(o) {
    let c = o.check; this.sound("click"); if (c.type === "all") c = c.of.find((q) => (q.type === "built" ? this.sim.S.buildings.filter((b) => b.def === q.id && b.done).length < (q.n ?? 1) : true)) ?? c.of[0];
    if (c.type === "built") return this.goalBuild(c.id); if (["boss", "bossIn", "charted"].includes(c.type)) { const d = c.type === "boss" ? reg.all("dungeons").find((q) => q.bosses.includes(c.id))?.id : c.id; this.open("dungeons"); this.select = d ? { d } : null; const s = this.sim.map.sites[d]; if (s) this.show(s); return; }
    if (c.type === "heroLevel") return this.open("heroes"); if (c.type === "beauty") { this.tab.build = "beauty"; return this.open("build"); } if (c.type === "stat" && c.id === "sales") { this.tab.build = "trade"; return this.open("build"); } if (c.type === "stat" && c.id === "raidsWon") return this.sim.S.raid ? this.showRaid() : this.open("dungeons"); if (c.type === "stat" && ["champions", "relics"].includes(c.id)) return this.sim.S.runs.length ? this.nextRun() : this.open("dungeons"); if (c.type === "stat" && c.id === "cups") { const b = this.sim.S.buildings.find((q) => this.sim.bdef(q).ring); return b ? this.pick({ b: b.id }, true) : this.goalBuild("arena"); } this.open("town");
  },
  goalBuild(id) { const d = reg.get("buildings", id); if (stage.zone !== "town") this.watch("town"); this.tab.build = d.category; this.open("build"); if ((d.rank ?? 0) <= this.sim.S.rank && this.sim.canAfford(this.sim.priceOf(id))) this.startBuild(id); },
  /** The button under what somebody says: a = { do, id }, info: what they were talking about. */
  act(a, info = {}) {
    if (a.do === "goal") { const o = reg.find("objectives", a.id); if (o) this.goal(o); } else if (a.do === "goals") this.talk.goals(); else if (a.do === "panel") this.open(a.id); else if (a.do === "build") this.goalBuild(a.id); else if (a.do === "road") { if (stage.zone !== "town") this.watch("town"); if (this.tool?.k !== "road") this.startRoad(); }
    else if (a.do === "walk") { if (this.tool?.k !== "walk") this.startWalk(); } else if (a.do === "move") this.startMove(); else if (a.do === "raid") this.showRaid(); else if (a.do === "cup") this.showCup(); else if (a.do === "sound") this.set("sound", true); else if (a.do === "watch") { if (this.sim.S.runs.some((r) => r.id === info.run)) this.watch(info.run); else this.nextRun(); }
  },
  /** The face beside a panel's name: whoever knows about it explains it. */
  explain(p) { p === "goals" ? this.talk.goals() : this.talk.tell(`help:${p}`); },
  // ---------------------------------------------------------------- tools
  startBuild(id) { if (stage.zone !== "town") this.watch("town"); if (this.tool?.k === "build" && this.tool.def === id) return this.stopTool(); const rot = this.tool?.rot ?? 0; if (!this.sim.canAfford(this.sim.priceOf(id))) this.say(`Not enough for a ${reg.get("buildings", id).name.toLowerCase()} yet`, "bad"); this.tool = { k: "build", def: id, rot, at: null }; if (this.panel !== "build") this.open("build"); if (innerWidth < 760 || innerHeight <= 520) this.panel = null; this.sound("click"); if (this.touch) this.aim(innerWidth / 2, innerHeight * 0.42); else if (mouse.on) this.aim(mouse.x, mouse.y); this.refresh(); },
  startRoad() { if (this.tool?.k === "road") return this.stopTool(); this.panel = null; this.select = null; this.tool = { k: "road", on: true }; this.sound("click"); this.refresh(); },
  startPower(id) { const p = reg.get("powers", id), st = powerState(this.sim, id); if (!st.ready) { this.sound("no"); return this.say(st.locked ? `${p.name} unlocks at mayor level ${p.lvl}` : st.wait > 0 ? `${p.name} is ready in ${Math.ceil(st.wait)}s` : `${p.name} needs ${p.cost} influence`, "bad"); } if (p.anywhere) { const c = stage.cam; return this.cast(id, c.x, c.z); } if (this.tool?.id === id) return this.stopTool(); this.tool = { k: "power", id, at: null }; this.sound("click"); if (mouse.on && !this.touch) this.aim(mouse.x, mouse.y); this.refresh(); },
  cast(id, x, z) { const r = this.sim.castPower(id, stage.zone, x, z); if (!r.ok) { this.sound("no"); this.say(r.why, "bad"); } this.tool = null; this.refresh(); },
  /** Find the mayor and send them somewhere: the view goes to them and stays with them, and the next press says where to. */
  startWalk() { if (stage.zone !== "town") this.watch("town"); if (this.tool?.k === "walk" && this.follow) return this.stopTool(); const to = this.tool?.k === "walk" ? this.tool.to : null; this.panel = null; this.select = null; this.hover = null; this.dropTool(); this.tool = { k: "walk", to }; const m = this.sim.mayor; this.show(m); this.follow = m.id; this.sound("click"); this.refresh(); },
  /** Move what is built: one building, or, with no id, one after another until the player is done. */
  startMove(id = null) { if (stage.zone !== "town") this.watch("town"); if (!id && this.tool?.k === "move") return this.stopTool(); this.panel = null; this.select = null; this.hover = null; this.follow = null; this.tool = { k: "move", id: null, stay: !id, rot: 0, at: null }; this.sound("click"); if (id) { this.liftUp(id); const b = this.sim.building(id); if (b) { const c = centre(this.sim, b); stage.cams.town.look(c.x, c.z); } } this.refresh(); },
  liftUp(id) { const t = this.tool, b = this.sim.building(id); if (t?.k !== "move" || !b) return; const can = this.sim.canMove(id, b.x, b.z, b.rot); if (!can.ok) { this.sound("no"); this.say(can.why, "bad"); if (!t.stay) this.dropTool(); return; } Object.assign(t, { id, def: b.def, rot: b.rot, grab: null }); this.lay(b.x, b.z); this.hover = null; this.refresh(); },
  /** Put down the building in the hand where it is now. */
  settle() { const t = this.tool; if (t?.k !== "move" || !t.id || !t.at) return; const r = this.sim.moveBuilding(t.id, t.at.x, t.at.z, t.rot); if (!r.ok) { this.sound("no"); return this.say(r.why, "bad"); } if (r.same) this.sound("click"); this.putBack(); },
  /** Let go of the building in the hand; it stays where it stands. */
  putBack() { const t = this.tool; if (t?.stay && t.id) { Object.assign(t, { id: null, def: null, at: null, grab: null }); this.tip = null; this.refresh(); } else this.stopTool(); },
  /** Put a tool away, without a sound. */
  dropTool() { if (this.tool?.k === "walk") this.follow = null; this.tool = null; this.tip = null; },
  stopTool() { this.dropTool(); this.refresh(); },
  rotate() { const t = this.tool; if (t?.k !== "build" && !(t?.k === "move" && t.id)) return; const was = footprint(reg.get("buildings", t.def), t.rot); t.rot = (t.rot + 1) % 4; if (t.k === "move" && this.touch && t.at) { const now = footprint(reg.get("buildings", t.def), t.rot); this.lay(Math.floor(t.at.x + (was[0] - now[0]) / 2), Math.floor(t.at.z + (was[1] - now[1]) / 2)); } else if (t.px !== undefined) this.aim(t.px, t.py); this.sound("click"); this.refresh(); },
  /** Try a building on a spot: may it stand there, and if not, why? */
  lay(x, z) { const t = this.tool, c = t.k === "move" ? this.sim.canMove(t.id, x, z, t.rot) : this.sim.canBuild(t.def, x, z, t.rot); t.at = { x, z, ok: c.ok, why: c.why, tiles: c.tiles }; return t.at; },
  /** Where a tool would act, for a point on the screen. */
  aim(cx, cy) {
    const t = this.tool; if (!t) return; const p = renderer.toArt(stage.cam, cx, cy), g = stage.groundAt(p.x, p.y);
    if (t.k === "walk" || (t.k === "move" && !t.id)) return; if (t.k === "build" || t.k === "move") { const [w, d] = footprint(reg.get("buildings", t.def), t.rot), c = this.lay(Math.round(g.x - (t.grab?.x ?? w / 2)), Math.round(g.z - (t.grab?.z ?? d / 2))); t.px = cx; t.py = cy; this.tip = c.ok ? null : { text: c.why, ok: false, x: cx, y: cy }; } else if (t.k === "power") t.at = { x: g.x, z: g.z }; else t.at = { x: Math.floor(g.x), z: Math.floor(g.z) };
  },
  placeAt(at) {
    const t = this.tool; if (!at || t?.k !== "build") return; const r = this.sim.build(t.def, at.x, at.z, t.rot); if (!r.ok) { this.sound("no"); return this.say(r.why, "bad"); } const d = reg.get("buildings", t.def), n = this.sim.S.buildings.filter((b) => b.def === t.def).length; if (d.unique || (d.max && n >= d.max) || !this.sim.canAfford(this.sim.priceOf(t.def))) this.stopTool(); else if (t.px !== undefined) this.aim(t.px, t.py); this.refresh();
  },
  setSpeed(n) { if (n) this.lastSpeed = n; this.speed = n; this.sound("click"); this.refresh(); },
  // ---------------------------------------------------------------- settings and saving
  set(k, v) { this.settings[k] = v; write(PREFS, this.settings); if (["sound", "music", "sfx"].includes(k)) { sound.apply(this.settings); sound.unlock(); } if (k === "plain") document.documentElement.classList.toggle("plain", v); if (k === "lines") resize(true); this.refresh(); },
  // keep: the town as it was a moment ago, written whole and at once, so that it survives the page being closed. Everything else is in saves.
  describe(live = true) { const { sim } = this, S = sim.S; if (live) this.pic = snap() ?? this.pic; return { game: S.game, town: S.name, rank: sim.rank.name, day: sim.day, gold: Math.floor(S.gold), people: sim.villagers().length, heroes: sim.adventurers().length, time: Math.round(S.time * 10), pic: this.pic ?? null }; },
  save() { if (this.mode !== "play") return false; const k = { ...this.describe(false), name: this.sim.S.name, at: Date.now(), state: this.sim.save() }; this.keep = k; return this.saves.squeeze(() => write(SAVE, k)); },
  /** What "Continue" goes back to: the newest of everything, which may have been saved on another device. */
  lastSaved() { const m = this.saves.newest(), k = this.keep; return m && m.at > (k?.at ?? (k ? Infinity : 0)) ? { ...m, name: m.town } : k ?? null; },
  /** Before going to another town: put this one on the shelf, so that nothing is lost. */
  async leave() { if (this.mode === "play") { this.pic = snap() ?? this.pic; this.save(); } const k = this.keep; if (!k?.state) return; const id = `left-${k.game}`, was = this.saves.find(id); if (was && was.time === k.time) return; const { state, name, ...meta } = k; const r = await this.saves.put({ ...meta, town: name, id, kind: "left", name: "" }, state); if (!r.ok) this.say(r.why, "bad"); },
  async keepAs(meta, done) { if (this.mode !== "play" || this.busy) return; this.busy = true; this.sure = null; this.sound("click"); this.refresh(); try { const r = await this.saves.put({ ...this.describe(), ...meta }, this.sim.save()); this.say(r.ok ? done : r.why, r.ok ? "good" : "bad", r.ok ? "save" : null); } catch (e) { this.say(String(e?.message ?? e), "bad"); } this.busy = false; this.refresh(); },
  async saveGame(name, id = null) { const n = (name ?? "").trim() || `${this.sim.S.name}, day ${this.sim.day}`; this.saveName = ""; await this.keepAs({ id: id ?? `mine-${newId()}`, kind: "mine", name: n }, `Saved as ${n}`); },
  async quickSave() { await this.keepAs({ id: `quick-${this.sim.S.game}`, kind: "quick", name: "" }, "Quick save made"); },
  async loadGame(id) {
    if (this.busy) return; this.busy = true; this.refresh(); const m = this.saves.find(id);
    try { const sim = Sim.load(reg, JSON.parse(await this.saves.text(id))); await this.leave(); this.play(sim); this.save(); this.banner = { id: ++seq, text: m?.name || `${sim.S.name}, day ${sim.day}`, icon: "flag", tone: "good", t: 3 }; } catch (e) { this.sound("no"); this.say(e?.message ?? "That save could not be reached. Try again in a moment.", "bad"); if (this.mode === "title") this.titleState.why = e?.message ?? "That save could not be reached. Try again in a moment."; }
    this.busy = false; this.sure = null; this.refresh();
  },
  /** The player's own last save of this town; failing that, of any; failing that, the start of a day. */
  lastOwn() { const g = this.sim.S.game, own = (m) => m.kind === "mine" || m.kind === "quick"; return this.saves.newest((m) => m.game === g && own(m)) ?? this.saves.newest(own) ?? this.saves.newest((m) => m.game === g); },
  loadLast() { const m = this.lastOwn(); if (m) return this.loadGame(m.id); this.sound("no"); this.say("Nothing saved yet"); },
  async deleteGame(id) { this.sure = null; this.sound("click"); this.refresh(); await this.saves.remove(id); this.refresh(); },
  async exportSave() { this.save(); const s = this.sim.save(); this.transfer = s; try { await navigator.clipboard.writeText(s); this.say("Copied. Paste it into the same box in the other browser.", "good"); } catch { this.say("Select the text in the box and copy it", "info"); } this.refresh(); },
  importSave() { try { const S = JSON.parse(this.transfer); const sim = Sim.load(reg, S); this.transfer = ""; this.leave(); this.play(sim); this.save(); this.say(`Welcome to ${S.name}`, "good"); } catch { this.say("That text is not a saved town", "bad"); this.sound("no"); } },
  resume() { const last = this.lastSaved(); if (last?.id) return this.loadGame(last.id); try { this.play(Sim.load(reg, JSON.parse(this.keep.state))); } catch (e) { this.titleState.why = String(e.message ?? e); this.refresh(); } },
  begin(town, name, mayor) { this.leave(); const sim = Sim.create(reg, { town, name, mayor }); sim.S.heard = { o_home: 1 }; this.play(sim); this.talk.tell("start"); this.save(); this.banner = { id: ++seq, text: `${name} is yours`, icon: "flag", tone: "good", t: 4 }; this.sound("victory"); },
  play(sim) { this.sim = sim; const met = !!sim.S.heard; this.talk.clear(); sim.S.game ??= newId(); this.mode = "play"; this.dayKept = sim.day; saveAt = 30; this.quiet = false; Object.assign(this, { panel: null, select: null, hover: null, tool: null, notes: [], result: null, reply: null, follow: null, speed: 1, account: [], caption: null, lensId: null, sure: null, tip: null, banner: null }); stage.open(sim); lens.open(sim); sim.drain(); const c = stage.cams.town; c.wantZoom = innerWidth < 700 ? 28 : 36; c.look(0, 0, true); sound.unlock(); if (!met) this.talk.tell("back"); this.refresh(); },
  toTitle() { this.leave(); this.mode = "title"; this.quiet = true; this.titleState = { step: "menu" }; this.panel = null; this.tool = null; this.speed = 1; this.talk.clear(); openDemo(); this.refresh(); },
  // ---------------------------------------------------------------- pictures, made a few at a time
  picture(kind, id, o = {}) {
    const key = `${kind}|${id}|${o.w}|${o.h}|${o.level ?? 1}|${kind === "building" ? (o.seed ?? 0) % 6 : o.seed ?? ""}|${o.gear?.weapon ?? ""}${o.gear?.armor ?? ""}|${o.face ? 1 : 0}|${o.champ ?? ""}`; let p = shots.get(key); if (p) { p.used = clock; return p.url; }
    if (!waiting.has(key)) waiting.set(key, () => (kind === "island" ? islandPicture(reg.get("towns", id), o.w, o.h) : stage.picture(kind, id, { seed: hashOf(id), ...o }))); return BLANK;
  },
};
stage.onEvent = (id) => { if (G.mode === "play") sound.play(id); };
G.talk = new Talk(G, { voice: (id) => sound.play(id, 0.7) });
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/** What the map shows right now, small. It must be read in the same breath as it is drawn: the browser wipes the canvas after each frame. */
function grab() { const W = 160, H = 90, k = Math.max(W / canvas.width, H / canvas.height), w = W / k, hh = H / k, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(canvas, (canvas.width - w) / 2, (canvas.height - hh) / 2, w, hh, 0, 0, W, H); return c.toDataURL("image/jpeg", 0.75); }
function snap() { const { fade, white } = stage; try { stage.fade = stage.white = 0; stage.frame(0, 1); return grab(); } catch { return null; } finally { stage.fade = fade; stage.white = white; } }
const hashOf = (s) => [...s].reduce((q, c) => (q * 31 + c.charCodeAt(0)) >>> 0, 7) % 997;
const shots = new Map(), waiting = new Map(); let clock = 0, seq = 0;
function develop(ms) { const end = performance.now() + ms; let any = false; for (const [key, make] of waiting) { waiting.delete(key); try { shots.set(key, { url: make().toDataURL(), used: clock }); } catch (e) { console.error("picture", key, e); shots.set(key, { url: BLANK, used: clock }); } any = true; if (performance.now() > end) break; } if (shots.size > 420) for (const [k, p] of [...shots].sort((a, b) => a[1].used - b[1].used).slice(0, 120)) shots.delete(k); if (any) G.refresh(); }
function note(n) { const same = G.notes.find((m) => m.text === n.text); if (same) { same.t = 6; return; } G.notes.push({ id: ++seq, t: 7, ...n }); const most = innerWidth < 760 ? 2 : 4; while (G.notes.length > most) G.notes.shift(); G.refresh(); }

// ---------------------------------------------------------------- what the simulation tells us
function hear(events) {
  const S = G.sim.S, cam = stage.cam; stage.take(events); if (lens.zone !== "town") lens.take(events);
  if (G.mode === "play" && stage.zone !== "town") for (const e of events) if (e.zone === stage.zone) { const l = tell(G, e); if (l) { G.account.push({ id: ++seq, ...l }); if (G.account.length > 30) G.account.shift(); } }
  // what a party meets on the way, said over the picture: it is the only account there is room for on a phone
  if (G.mode === "play" && stage.zone !== "town") for (const e of events) if (e.zone === stage.zone) { const m = e.k === "champ" && !e.felled ? G.sim.actor(e.id) : null, c = e.k === "tale" ? { text: e.text, icon: e.icon, tone: e.tone } : e.k === "room" ? { text: reg.get("rooms", e.id).name, icon: reg.get("rooms", e.id).icon } : m ? { text: `${champName(G.sim, m)}!`, icon: "crown", tone: "bad" } : null; if (c) { G.caption = { id: ++seq, t: e.k === "tale" ? 5 : 3, ...c }; G.refresh(); } }
  for (const e of events) switch (e.k) {
    case "ask": if (G.mode === "play") { sound.play("letter"); G.talk.tell("ask", { run: e.run, d: S.runs.find((r) => r.id === e.run)?.d }); G.refresh(); } break;
    case "champ": if (G.mode === "play") G.talk.tell(e.felled ? "champion:beaten" : "champion", { run: e.zone, champ: reg.get("champions", e.champ).name.toLowerCase(), foe: reg.find("mobs", e.def)?.name.toLowerCase(), d: S.runs.find((r) => r.id === e.zone)?.d }); break;
    case "room": if (G.mode === "play" && e.zone === stage.zone) G.talk.tell(`room:${e.id}`, { run: e.run }); break;
    case "relic": if (G.mode === "play") { const it = reg.get("items", e.id); G.talk.tell(e.hero ? "relic" : "relic:kept", { item: it.name, hero: e.hero?.split(" ")[0], run: e.zone }); G.refresh(); } break;
    case "cup": if (G.mode === "play") G.talk.tell(`cup:${e.phase}`, { hero: e.hero?.split(" ")[0] }); G.refresh(); break;
    case "bout": case "boutEnd": G.refresh(); break;
    case "sfx": { if (G.mode !== "play" || !stage.here(e.zone)) break; const d = dist(e, cam), reach = cam.hw + 6; sound.play(e.id, clamp(1.15 - d / reach, 0, 1) * clamp(cam.zoom / 36, 0.45, 1), ((e.x - cam.x) * cam.right[0] + (e.z - cam.z) * cam.right[2]) / reach); break; }
    case "log": if (G.mode !== "play") break; if (e.big) G.banner = { id: ++seq, text: e.text, icon: e.icon, tone: e.tone, t: 4.5 }; note({ text: e.text, tone: e.tone, icon: e.icon, at: e.at }); break;
    case "raid": if (G.mode !== "play") break; if (e.phase !== "fight") G.talk.tell(`raid:${e.phase === "over" ? (e.won ? "won" : "lost") : e.phase}`, { ...e, n: S.stats.raidsWon ?? 0 }); G.refresh(); break;
    case "boss": case "victory": if (G.mode === "play") G.talk.tell(e.k === "boss" ? "boss" : "run:cleared", { boss: e.id, run: e.run ?? e.zone }); break;
    case "fallen": if (G.mode === "play") G.talk.tell("fallen", e); break;
    case "runEnd": if (G.mode === "play" && e.id === stage.zone && S.lastRun) { G.result = S.lastRun; G.panel = "result"; G.select = null; G.tool = null; if (e.how === "cleared") sound.play("victory"); G.refresh(); } if (G.mode === "play" && e.how === "lost") G.talk.tell("run:lost", { d: S.lastRun?.d }); break;
    case "rank": if (G.mode === "play") G.talk.tell("rank", { rank: e.n, n: G.sim.rank.text }); G.refresh(); break;
    case "goal": if (G.mode === "play") G.talk.goalMet(e.id); G.refresh(); break;
    case "run": if (G.mode === "play") G.talk.tell("run", { run: e.id, d: S.runs.find((r) => r.id === e.id)?.d }); G.refresh(); break;
    case "letter": if (G.mode === "play") G.talk.tell("letter"); G.refresh(); break;
    case "placed": G.refresh(); break;
  }
}

// ---------------------------------------------------------------- hands on the map
const mouse = { x: 0, y: 0, on: false }, keys = new Set(), fingers = new Map(); let drag = null, pinch = null, wheel = 0;
const art = (x, y) => renderer.toArt(stage.cam, x, y);
const paveAt = (x, y) => { const t = G.tool; G.aim(x, y); const k = `${t.at.x},${t.at.z}`; if (t.last === k) return; t.last = k; const r = G.sim.pave(t.at.x + 0.5, t.at.z + 0.5, t.on); if (r.ok) sound.play("build", 0.4); else if (r.why && t.whyAt !== r.why) { t.whyAt = r.why; G.say(r.why, "bad"); } };
/** Send the mayor to what is at a spot on the screen: the ground, a building's door, a dungeon's mouth, or somebody. */
function walk(x, y) {
  const { sim } = G, p = art(x, y), hit = stage.pick(p.x, p.y) ?? {}, b = hit.b && sim.building(hit.b), who = hit.a && sim.actor(hit.a); let g = hit.x !== undefined ? hit : stage.groundAt(p.x, p.y), to = "";
  if (b) { const open = sim.bdef(b).open; to = `the ${sim.bdef(b).name.toLowerCase()}`; if (!open) g = sim.doorOf(b); } else if (hit.d) { const s = sim.map.sites[hit.d], L = Math.hypot(s.x, s.z); g = { x: s.x - (s.x / L) * 2.4, z: s.z - (s.z / L) * 2.4 }; to = reg.get("dungeons", hit.d).name; } else if (who && who.kind !== "mayor") { g = who; to = who.name?.split(" ")[0] ?? sim.defOf(who).name.toLowerCase(); }
  const r = sim.moveMayor(g.x, g.z); if (!r.ok) { G.sound("no"); G.say(r.why, "bad"); return false; } stage.fx.play("ui/target-lock", { x: g.x, y: 0.05, z: g.z }, { scale: 0.6 }); sound.play("click"); if (G.tool?.k === "walk") { G.tool.to = to || "there"; G.follow = sim.mayor.id; } G.refresh(); return true;
}
function tap(x, y, button) {
  if (G.mode !== "play") return; const p = art(x, y), t = G.tool;
  if (button === 2) { if (t && t.k !== "walk") return G.putBack(); if (stage.zone === "town") walk(x, y); return; }
  if (t?.k === "build") { if (G.touch) { G.aim(x, y); G.refresh(); return; } G.aim(x, y); if (t.at.ok) G.placeAt(t.at); else { G.sound("no"); G.say(t.at.why, "bad"); } return; }
  if (t?.k === "power") { G.aim(x, y); return G.cast(t.id, t.at.x, t.at.z); } if (t?.k === "road") return;
  if (t?.k === "walk") { walk(x, y); return; }
  if (t?.k === "move") { if (!t.id) { const b = stage.pick(p.x, p.y, { houses: true })?.b; if (b) { G.sound("click"); G.liftUp(b); } return; } t.grab = null; G.aim(x, y); if (G.touch) G.refresh(); else if (t.at.ok) G.settle(); else { G.sound("no"); G.say(t.at.why, "bad"); } return; }
  const hit = stage.pick(p.x, p.y, { fat: G.touch }); if (hit?.a && hit.a === G.sim.mayor.id) return G.startWalk(); if (hit && !hit.x) { G.pick(hit); return; } if (G.panel === "select" || G.panel === "result") return G.close(); if (stage.zone === "town" && hit && (!G.panel || G.panel === "mayor")) walk(x, y);
}
/** A press on the building in the hand, or on one that could be: if it turns into a drag, the building goes along. */
function haul(d) { const t = G.tool, p = art(d.sx, d.sy), g = stage.groundAt(p.x, p.y); if (t.id) { if (t.at && stage.onGhost(p.x, p.y, reg.get("buildings", t.def), { ...t.at, rot: t.rot })) d.haul = { x: g.x - t.at.x, z: g.z - t.at.z }; } else { const b = G.sim.building(stage.pick(p.x, p.y, { houses: true })?.b); if (b) d.haul = { id: b.id, x: g.x - b.x, z: g.z - b.z }; } }
// A finger does everything the keys do: twist two to turn (Q, E), pinch to zoom (+, -), hold to walk the mayor (right-click). The rest are buttons.
const HOLD = 450, TWIST = 0.2, angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x), letGo = () => { clearTimeout(drag?.timer); drag = null; };
addEventListener("pointerdown", (e) => { if (e.pointerType === "touch" && !G.touched) { G.touched = true; G.refresh(); } }, true);
canvas.addEventListener("pointerdown", (e) => {
  sound.unlock(); G.touch = e.pointerType !== "mouse"; document.activeElement?.blur?.(); try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer has gone */ } fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true;
  if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, a: angle(a, b), by: 0, turning: 0, cam: stage.cam, yaw: stage.cam.wantYaw }; letGo(); return; } if (fingers.size > 2) return;
  const d = (drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button, moved: false, at: e.timeStamp }); if (G.tool?.k === "road" && e.button === 0 && G.mode === "play") { d.paving = true; G.tool.last = null; G.tool.whyAt = null; if (G.touch) d.wait = true; else paveAt(e.clientX, e.clientY); }
  else if (G.tool?.k === "move" && e.button === 0 && G.mode === "play") haul(d);
  else if (G.touch && (!G.tool || G.tool.k === "walk") && G.mode === "play" && stage.zone === "town") d.timer = setTimeout(() => requestAnimationFrame(() => { if (drag !== d || d.moved || (G.tool && G.tool.k !== "walk") || G.mode !== "play" || stage.zone !== "town") return; d.held = true; d.was = { path: G.sim.mayor.path, pi: G.sim.mayor.pi }; if (walk(d.sx, d.sy) && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(15); }), HOLD);
});
canvas.addEventListener("pointermove", (e) => {
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = e.pointerType === "mouse"; const f = fingers.get(e.pointerId); if (f) { f.x = e.clientX; f.y = e.clientY; }
  if (pinch && fingers.size >= 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, k = renderer.dpr / renderer.scale; stage.cam.pan((x - pinch.x) * k, (y - pinch.y) * k); pinch.x = x; pinch.y = y; const n = angle(a, b), by = n - pinch.a; pinch.a = n; pinch.by += Math.atan2(Math.sin(by), Math.cos(by)); if (!pinch.turning && Math.abs(pinch.by) > TWIST) pinch.turning = Math.sign(pinch.by) * TWIST; if (pinch.turning) pinch.cam.twist(pinch.yaw, pinch.by - pinch.turning); if (d / pinch.d > 1.28) { stage.cam.zoomBy(1, art(x, y)); pinch.d = d; } else if (d / pinch.d < 0.78) { stage.cam.zoomBy(-1, art(x, y)); pinch.d = d; } return; }
  if (!drag) return; if (drag.paving) { if (G.tool?.k !== "road") return; if (drag.wait) { if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return; drag.wait = false; paveAt(drag.sx, drag.sy); } return paveAt(e.clientX, e.clientY); } const far = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy), slack = e.pointerType === "mouse" ? 5 : 10; if (!drag.moved && far < slack) return; if (!drag.moved) { drag.moved = true; clearTimeout(drag.timer); drag.x = drag.sx + ((e.clientX - drag.sx) * slack) / far; drag.y = drag.sy + ((e.clientY - drag.sy) * slack) / far; /* a quick flick can come as one movement: it must count */ canvas.classList.add("drag"); if (drag.haul && G.tool?.k === "move") { if (drag.haul.id) G.liftUp(drag.haul.id); if (G.tool?.id) { G.tool.grab = drag.haul; drag.hauling = true; } } }
  if (drag.hauling) { if (G.tool?.k === "move" && G.tool.id) G.aim(e.clientX, e.clientY); return; } const k = renderer.dpr / renderer.scale; stage.cam.pan((e.clientX - drag.x) * k, (e.clientY - drag.y) * k); drag.x = e.clientX; drag.y = e.clientY; G.follow = null;
});
const lift = (e, gone) => { fingers.delete(e.pointerId); canvas.classList.remove("drag"); if (pinch) { if (fingers.size < 2) { if (pinch.turning) pinch.cam.settle(pinch.yaw); pinch = null; } letGo(); return; } const d = drag; letGo(); if (d?.hauling && G.tool?.k === "move" && G.tool.id) { G.tool.grab = null; G.tip = null; if (!gone && G.tool.at?.ok) G.settle(); else { if (!gone) { G.sound("no"); G.say(G.tool.at.why, "bad"); } G.refresh(); } return; } if (d?.held && !gone && e.timeStamp - d.at < HOLD) { d.held = false; Object.assign(G.sim.mayor, d.was); } /* a tap that a slow page took for a hold */ if (d?.wait && !gone && G.tool?.k === "road") paveAt(d.sx, d.sy); if (d && !d.moved && !d.paving && !d.held && !gone) tap(e.clientX, e.clientY, d.button); };
canvas.addEventListener("pointerup", (e) => lift(e, false)); canvas.addEventListener("pointercancel", (e) => lift(e, true)); canvas.addEventListener("pointerleave", () => { mouse.on = false; G.hover = null; G.tip = null; }); canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("wheel", (e) => { e.preventDefault(); wheel += e.deltaY * (e.deltaMode ? 30 : 1); if (Math.abs(wheel) >= 60) { stage.cam.zoomBy(wheel < 0 ? 1 : -1, art(e.clientX, e.clientY)); wheel = 0; } }, { passive: false });
const PANELS = { b: "build", h: "heroes", j: "dungeons", t: "town", m: "mayor", l: "saves" };
addEventListener("keydown", (e) => {
  if (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) && document.activeElement.type !== "range" && document.activeElement.type !== "checkbox") { if (e.key === "Escape") document.activeElement.blur(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(); if (G.mode !== "play") return; keys.add(k); if (e.repeat) return; sound.unlock();
  if (k === "enter" && G.talk.now && document.activeElement?.tagName !== "BUTTON") { e.preventDefault(); G.talk.tap(); } else if (k === "escape") { if (G.talk.now) { G.sound("click"); G.talk.end(); } else if (G.tool) G.putBack(); else if (G.panel) G.close(); else if (stage.zone !== "town") G.watch("town"); } else if (k === " " && document.activeElement?.tagName !== "BUTTON") { e.preventDefault(); G.setSpeed(G.speed ? 0 : G.lastSpeed); } else if (k === "q") stage.cam.turn(1); else if (k === "e") stage.cam.turn(-1); else if (k === "r") G.rotate(); else if (k === "+" || k === "=") stage.cam.zoomBy(1); else if (k === "-") stage.cam.zoomBy(-1); else if (k === "g" && stage.zone === "town") G.startRoad(); else if (k === "f") G.startWalk(); else if (k === "x") G.startMove(); else if (k === "v") G.nextRun(); else if (k === "k") G.quickSave(); else if (PANELS[k]) G.toggle(PANELS[k]); else if (/^[1-9]$/.test(k)) { const p = reg.all("powers")[k - 1]; if (p) G.startPower(p.id); }
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase())); addEventListener("blur", () => keys.clear());
function steer(dt) { if (!keys.size) return; const x = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0), y = (keys.has("s") || keys.has("arrowdown") ? 1 : 0) - (keys.has("w") || keys.has("arrowup") ? 1 : 0); if (x || y) { G.follow = null; stage.cam.pan(-x * 340 * dt, -y * 260 * dt); } }

// ---------------------------------------------------------------- the loop
function resize(force = false) { if (force) renderer.outW = 0; if (renderer.resize(innerWidth, innerHeight, Math.min(3, devicePixelRatio || 1), G.settings.lines)) { canvas.style.width = `${innerWidth}px`; canvas.style.height = `${innerHeight}px`; G.dirty = true; } overlay.resize(renderer); }
function openDemo() { let sim = null; if (G.keep) try { sim = Sim.load(reg, JSON.parse(G.keep.state)); } catch { sim = null; } G.sim = sim ?? demoTown(reg); stage.open(G.sim); G.sim.drain(); stage.cams.town.look(0, 0, true); stage.cams.town.zoom = stage.cams.town.wantZoom = innerWidth < 700 ? 28 : 36; }
function mood() {
  const { sim } = G, S = sim.S, run = S.runs.find((r) => r.id === stage.zone); if (run) { const b = run.boss && S.actors.find((a) => a.zone === run.id && a.boss); return sound.music(b ? `boss:${reg.get("bosses", b.def).music}` : `dungeon:${/\d+/.exec(run.id) ?? 0}`); }
  if (S.raid) return sound.music(S.raid.phase === "warn" ? "warn" : S.raid.great ? "great" : "raid"); sound.music(sim.hour < 5.5 || sim.hour > 20.5 ? "night" : `day:${sim.day}`);
}
/** How much is going on, 0 to 1: from a half up, the band's extra drums join in. */
const stir = () => { const S = G.sim.S; return S.raid ? 1 : S.festival > S.time || S.runs.some((r) => r.boss) || S.runs.length > 1 ? 0.7 : 0.3; };
const calm = matchMedia("(prefers-reduced-motion: reduce)"); let last = 0, slowest = 0, uiAt = 0, saveAt = 30, lensAt = null, warned = false; const stats = (G.stats = { fps: 60, ui: 0 });
function frame(now) {
  const dt = clamp((now - last) / 1000, 0.001, 0.1); last = now; clock += dt; step(dt); const spare = 13 - (performance.now() - now); if (waiting.size) develop(Math.max(3, spare)); else stage.fx.warm(clamp(spare, 1, 6)); stats.fps += (1 / dt - stats.fps) * 0.05; slowest = Math.max(slowest, dt); requestAnimationFrame(frame);
}
export function step(dt) {
  const { sim } = G; resize(); steer(dt); stage.motion = G.mode === "play" && G.settings.shake && !calm.matches; renderer.glow = G.settings.glow; sim.listening = G.mode === "play" && G.settings.ask;
  const pace = stage.tempo(dt, G.speed), alpha = sim.advance(G.talk.holding ? 0 : dt * pace * Math.min(G.speed, stage.shot ? 1 : sim.S.runs.some((r) => r.phase === "ask") ? 2 : 9)); /* a boss is looked at, and a question answered, in real time */ lens.rate = pace; hear(sim.drain()); if (!G.settings.shake) stage.cam.shake = lens.cam.shake = 0;
  if (drag?.hauling) { const m = 56, k = 260 * dt, x = mouse.x < m ? 1 : mouse.x > innerWidth - m ? -1 : 0, y = mouse.y < m + 60 ? 1 : mouse.y > innerHeight - m - 60 ? -1 : 0; if (x || y) { stage.cam.pan(x * k, y * k); G.aim(mouse.x, mouse.y); } } // a building carried to the edge takes the view along
  if (G.mode === "title") stage.cams.town.look(Math.sin(stage.t * 0.05) * 7, Math.cos(stage.t * 0.04) * 6); if (G.follow) { const a = sim.actor(G.follow); if (!a || (a.zone !== "town" && a.zone !== "arena")) G.follow = null; else if (!a.inside) stage.cams.town.look(a.x, a.z); }
  if (mouse.on && G.mode === "play" && !drag) { const p = art(mouse.x, mouse.y), t = G.tool; if (t && t.k !== "walk" && !(t.k === "move" && !t.id)) G.aim(mouse.x, mouse.y); else { const hit = stage.pick(p.x, p.y, { houses: t?.k === "move" }); G.hover = hit && !hit.x ? hit : null; } canvas.style.cursor = t?.k === "move" ? (t.id ? "grabbing" : G.hover?.b ? "grab" : "") : t ? "crosshair" : G.hover ? "pointer" : ""; } if (!G.tool) G.tip = null;
  const t = G.tool, scene = { pick: G.hover, select: G.select?.a || G.select?.b ? G.select : null }; if (t?.k === "walk" && t.to && !sim.mayor.path) { G.stopTool(); } /* there */
  if (t?.k === "build") { scene.grid = scene.claim = true; if (t.at) { scene.ghost = { def: t.def, x: t.at.x, z: t.at.z, rot: t.rot, ok: t.at.ok }; scene.tiles = t.at.tiles; } } else if (t?.k === "move") { scene.grid = scene.claim = true; const b = t.id && sim.building(t.id); if (t.id && !b) G.putBack(); else if (b && t.at) { const [w, d] = footprint(sim.bdef(b), b.rot), away = t.at.x !== b.x || t.at.z !== b.z || t.rot !== b.rot; scene.lifted = b.id; scene.ghost = { def: b.def, x: t.at.x, z: t.at.z, rot: t.rot, ok: t.at.ok, level: sim.bdef(b).fixed ? clamp(1 + Math.floor(sim.S.rank / 2), 1, 3) : b.level, seed: b.seed, lift: 0.16 + Math.sin(stage.t * 5) * 0.05 }; scene.tiles = [...t.at.tiles, ...(away ? Array.from({ length: w * d }, (_, i) => ({ x: b.x + (i % w), z: b.z + Math.floor(i / w), was: true })).filter((q) => !t.at.tiles.some((r) => r.x === q.x && r.z === q.z)) : [])]; } } else if (t?.k === "road") { scene.grid = scene.claim = true; if (t.at) scene.tiles = [{ x: t.at.x, z: t.at.z, ok: t.on }]; } else if (t?.k === "power" && t.at) scene.ring = { x: t.at.x, z: t.at.z, r: reg.get("powers", t.id).radius, color: "#ffe39a" };
  const zone = stage.zone; stage.frame(dt, alpha, scene);
  if (G.mode === "play") {
    const due = (saveAt -= dt) <= 0, dawn = sim.day !== G.dayKept; if (due || dawn) G.pic = stage.fade > 0 ? G.pic : grab(); if (due) { saveAt = 30; if (!G.save() && !G.saves.account && !warned) { warned = true; G.say("This browser is not keeping your town. Copy it as text from Saved games before you leave.", "bad"); } }
    if (dawn) { G.dayKept = sim.day; G.saves.checkpoint({ ...G.describe(false), id: `day-${sim.S.game}-${sim.day}`, name: "" }, sim.save()); }
  }
  const peeked = G.mode === "play" && stage.zone === "town" && lensAt ? G.lensRun() : null; if (peeked) lens.show(peeked, lensAt, dt, alpha, stage.fx.clock); else if (lens.zone !== "town") lens.watch("town"); overlay.draw(G); if (peeked) overlay.lens(lens, lensAt); if (stage.zone !== zone) G.refresh();
  for (const n of G.notes) n.t -= dt; if (G.notes.some((n) => n.t <= 0)) { G.notes = G.notes.filter((n) => n.t > 0); G.refresh(); } if (G.banner && (G.banner.t -= dt) <= 0) { G.banner = null; G.refresh(); } if (G.caption && (G.caption.t -= dt) <= 0) { G.caption = null; G.refresh(); } if (!!stage.shot !== !!document.body.dataset.shot) { stage.shot && G.mode === "play" && stage.zone !== "town" ? (document.body.dataset.shot = "1") : delete document.body.dataset.shot; G.refresh(); }
  if (G.mode === "play") { mood(); sound.tick(stir()); } else { sound.music("title"); sound.tick(0); }
  if (G.mode === "play") G.talk.step(dt, { still: calm.matches, room: !G.tool && !stage.shot && !(G.panel && (innerWidth <= 860 || innerHeight <= 520)) });
  uiAt -= dt; if (G.dirty || uiAt <= 0) { G.dirty = false; uiAt = 0.22; const t0 = performance.now(); patch(ui, h("div", G.mode === "title" ? title(G) : hud(G)).kids); document.body.dataset.mode = G.mode === "title" ? "title" : stage.zone === "town" ? "town" : "run"; const hole = ui.querySelector(".lens"), r = hole?.getBoundingClientRect(); lensAt = null; if (r?.width) { const c = hole.closest(".left")?.getBoundingClientRect(), y0 = Math.max(r.y + hole.clientTop, c?.top ?? 0), y1 = Math.min(r.y + hole.clientTop + hole.clientHeight, c?.bottom ?? Infinity); if (y1 - y0 > 24) lensAt = { x: r.x + hole.clientLeft, y: y0, w: hole.clientWidth, h: y1 - y0 }; } stats.ui = performance.now() - t0; } else type(G.talk, ui);
}
document.addEventListener("visibilitychange", () => { sound.hidden(document.hidden); if (document.hidden) G.save(); last = performance.now(); }); addEventListener("pagehide", () => G.save());
canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); G.save(); $("#sorry").hidden = false; $("#sorry b").textContent = "The picture was lost"; $("#sorry small").textContent = "The browser took the graphics card back. Your town is saved: reload the page to go on."; });

/** A town saved before there was a list of saves: give it a name to be filed under. */
function adopt(k) { try { const S = JSON.parse(k.state); S.game ??= newId(); Object.assign(k, { game: S.game, town: k.name, time: Math.round(S.time * 10), state: JSON.stringify(S) }); write(SAVE, k); } catch { G.keep = null; } }
/** On claude.ai the saves are also kept in the player's own account. Elsewhere, or signed out, this does nothing. */
async function joinAccount() { if (!window.claude?.use) return; G.looking = true; try { const [db, user] = await Promise.all([window.claude.use("db"), window.claude.use("user")]), id = db && user ? await user.id() : null; if (id) await G.saves.attach(db, id); } catch { /* play on with this browser's saves */ } G.looking = false; G.refresh(); }
async function start(kept) {
  installArt(); await loadFont(); document.documentElement.classList.toggle("plain", G.settings.plain); sound.apply(G.settings); G.keep = kept?.save ?? read(SAVE); if (G.keep && !G.keep.state) G.keep = null; if (G.keep && !G.keep.game) adopt(G.keep); G.saves.onChange = () => G.refresh(); joinAccount(); resize(true); openDemo(); if (kept?.playing && G.keep) G.resume(); $("#loading")?.remove(); last = performance.now(); window.township = Object.assign(G, { step, develop }); window.__sound = sound; window.__soundIds = SOUND_IDS; if (new URLSearchParams(location.search).has("still")) return; requestAnimationFrame(frame);
}
try { window.claude?.hot?.snapshot(() => { G.save(); return { save: G.keep ?? null, playing: G.mode === "play" }; }); } catch { /* not in an artifact */ }
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? null);
