// Draws the world into one pixelfx frame (colour + additive light) and composites it over the backdrop with pixelfx's
// own composite(). Everything is in world space: the frame's origin is set so that (0, 0) is the middle of the screen
// on the fighters' feet line, which is exactly how pixelfx effects expect to be placed.

import { createFrame, clearFrame, composite, painterFor, hex, mix, clamp, SKINS, noise } from "../../../src/core/index.js";
import { Backdrop } from "./backdrop.js";
import { blit, blitRot, blitSway, tintColor } from "./sprite.js";
import { drawFighter } from "./fighters.js";
import { propSprite } from "./propart.js";
import { INK } from "./costume.js";
import { K as PK } from "../engine/weather.js";
import { BIOMES, WEATHER } from "../engine/biomes.js";
import { Polish } from "./polish.js";
import { Warfront } from "./warfront.js";
import { drawScreens } from "./flairlayer.js";
import {makeRealm, realmBackground, drawRift, drawHazards, riftBar, ARENAS} from './rift.js';

const H = (c) => hex(c) >>> 0;
const MARGIN = 5; // spare art pixels round the picture, so screen shake never shows an edge
const REFRESH = 1 / 10; // the backdrop is re-lit this often (and every frame while lightning flashes or fields cross-fade)
const LEAVES = { spring: ["#7cc85a", "#a8e070"], summer: ["#4f9a3a", "#7cc048"], autumn: ["#e0782a", "#c8402a", "#e0b02a"], winter: ["#8a9aa8", "#b8c4cc"] };
const DECAL = { scorch: ["#140c10", 0.5], crater: ["#2a1e18", 0.42], frost: ["#d8f4ff", 0.42], acid: ["#58a02a", 0.4] };

export class Renderer {
  /**
   * opts: { hud, flashes (false: soften lightning and white frames), polish (false: no extra light or vignette),
   * warfront (false: no distant armies behind the duel, and no smoke beyond the hills), debug, hudInset (art pixels to
   * keep clear at the top: the page's own header), tally (false: leave out the FALLEN / SLAIN counts, for when the page
   * shows them itself) }
   */
  constructor(world, opts = {}) {
    this.world = world;
    this.opts = { hud: true, flashes: true, polish: true, warfront: true, debug: false, ...opts };
    this.polish = new Polish();
    // the war in the distance has its own random numbers, seeded from the world's seed without drawing on its generators
    this.warfront = new Warfront((world.seed ^ 0x5bd1e995) >>> 0);
    this.backs = new Map();
    this.since = 1;
    this.sceneShown = 0;
    this.titleT = 99;
    this.resize(world.view.w, world.view.h);
  }

  /** Size everything for a screen of w x h art pixels. */
  resize(w, h) {
    const L = this.world.view;
    this.w = w; this.h = h; this.fw = w + MARGIN * 2; this.fh = h + MARGIN * 2;
    this.frame = createFrame(this.fw, this.fh, -(MARGIN + Math.floor(w / 2)), -(MARGIN + L.feet));
    this.bg = new Uint32Array(this.fw * this.fh);
    this.rgba = new Uint8ClampedArray(this.fw * this.fh * 4);
    this.hy = MARGIN + (h - L.ground); // the buffer row the ground starts on
    this.backs.clear();
    this.realm = null;
    this.since = 1;
  }
  get margin() { return MARGIN; }
  /** Hand over a frame's World.drain() events: shockwave rings and impact stars start from them (see polish.js). */
  notify(events) { if (this.opts.polish) this.polish.notify(events); }

  backFor(scene) {
    let b = this.backs.get(scene.id);
    if (!b) {
      // only the battlefields on screen are kept: at most two, while one fades into the other
      for (const id of this.backs.keys()) if (id !== this.world.scene.id && id !== this.world.prevScene?.id) this.backs.delete(id);
      this.backs.set(scene.id, (b = new Backdrop(scene, this.fw, this.fh, this.hy)));
      b.fresh = true;
    }
    return b;
  }

  /** Draw one picture. dt: real seconds since the last (clouds, titles). Returns { rgba, w, h } of the whole buffer. */
  render(dt = 1 / 60) {
    const W = this.world, env = W.env, amb = env.ambient;
    if (W.view.w !== this.w || W.view.h !== this.h) this.resize(W.view.w, W.view.h);
    const f = this.frame;
    const flash = env.flash * (this.opts.flashes ? 1 : 0.25);
    // ---- backdrop: re-lit now and then, cross-faded while the battlefield changes
    this.since += dt;
    const cur = this.backFor(W.scene), prev = W.prevScene ? this.backFor(W.prevScene) : null, k = W.fade;
    const war = this.opts.warfront ? 1 : 0;
    if (cur.war !== war) { cur.war = war; cur.fresh = true; }
    if (prev) prev.war = war;
    if (this.since >= REFRESH || flash > 0.02 || prev || cur.fresh) {
      cur.render(env, this.since, flash);
      cur.fresh = false;
      if (prev) {
        prev.render(env, this.since, flash);
        const a = prev.buf, b = cur.buf, out = this.bg, q = Math.round(k * 256), p = 256 - q;
        for (let i = 0; i < out.length; i++) {
          const x = a[i], y = b[i];
          out[i] = (255 << 24) | ((((x >>> 16) & 255) * p + ((y >>> 16) & 255) * q) >> 8 << 16) | ((((x >>> 8) & 255) * p + ((y >>> 8) & 255) * q) >> 8 << 8) | (((x & 255) * p + (y & 255) * q) >> 8);
        }
      } else this.bg.set(cur.buf);
      this.since = 0;
    }
    if (W.scene.id !== this.sceneShown) { this.sceneShown = W.scene.id; this.titleT = 0; }
    this.titleT += dt;

    clearFrame(f);
    const p = painterFor(f).place(0, 0);
    const tint = [amb.tint[0] + flash * 0.35, amb.tint[1] + flash * 0.35, amb.tint[2] + flash * 0.4], night = 1 - amb.day;
    const L = W.view, x0 = -L.half - MARGIN - 40, x1 = L.half + MARGIN + 40;
    const r = W.rift, field = 1 - (r?.veil ?? 0);
    // each sovereign's arena has its own light and its own painted plate (kept until another sovereign or size needs one)
    if (r) for (let i=0;i<3;i++) tint[i] = tint[i]*field + ARENAS[r.boss.kind].tint[i]*r.veil;
    let background = this.bg;
    if (r) {
      if (this.realm?.kind !== r.boss.kind) this.realm = makeRealm(f,L,r.boss.kind);
      background = realmBackground(this.realm,this.bg,r.veil);
    }

    // ---- the war in the distance: behind the scenery and the duel, and gone with the field when a gate opens
    if (war) {
      this.warfront.update(dt, W);
      if (field) this.warfront.draw(p, W, { tint, haze: prev ? mix(prev.low ?? cur.low, cur.low, k) : cur.low, night, fade: field, flashes: this.opts.flashes && !this.opts.reducedMotion });
    }

    // ---- the showcase's weather layer: in the sky, behind everything that stands on the field (and gone with it)
    if (field) drawScreens(this, "back", dt, field);

    // ---- scenery, back row: the old field fading out under the new one fading in
    if (field && W.prevScene) this.drawProps(p, W.prevScene, (1 - k)*field, tint, night, x0, x1);
    if (field) this.drawProps(p, W.scene, (W.prevScene ? k : 1)*field, tint, night, x0, x1);
    this.drawDecals(p, tint);
    for (const e of W.fx) if (e.layer === "behind") e.inst.draw(f);

    // ---- the fallen, felled trunks, then the dust and smoke that hangs behind the fighters
    for (const b of W.bodies.list) blitRot(f, b.sprite, b.x, b.y, b.a, { px: b.px, py: b.py, flip: b.flip, tint, shade: b.shade, gray: b.kind === "corpse" ? Math.min(0.6, b.shade * 1.8) : 0, alpha: b.alpha });
    for (const e of W.fx) if (!e.layer && !e.ui) e.inst.draw(f, "back");
    W.debris.ps.draw(p, "back");
    W.debris.blazes.drawBack(p);

    // ---- the fighters: whoever is acting goes on top
    if (r) drawRift(p.reset().place(0,0),r,this.opts.reducedMotion || !this.opts.flashes);
    const order = W.both().sort((a, b) => (W.action?.att === a ? 1 : 0) - (W.action?.att === b ? 1 : 0));
    for (const ft of order) this.drawFighterOn(f, p, ft, tint);
    p.place(0, 0);

    // ---- effects in front, loose debris, sparks, light
    for (const e of W.fx) if (!e.layer && !e.ui) e.inst.draw(f, "front");
    p.reset().place(0, 0);
    for (const lane of W.debris.lanes) lane.draw(p);
    W.debris.ps.draw(p, "front");
    W.debris.lights.draw(p);
    if (this.opts.polish) { this.polish.update(dt, W, night); this.polish.draw(p, W, night); }
    p.fade = field; if (field) this.drawPrecip(p, tint, amb); p.fade = 1;
    if (field && env.fog > 0.03) this.drawFog(env, cur.low ?? 0xffa0a0a0,field);
    if (flash*field > 0.05 && this.opts.flashes) this.flashLight(flash*field);
    if (r) drawHazards(p.reset(),r,this.opts.reducedMotion || !this.opts.flashes);
    // ---- the showcase's screen transitions: over the fight while a gate opens or closes, under the words
    drawScreens(this, "over", dt);

    // ---- words and numbers
    p.reset().place(0, 0);
    if (this.opts.hud) {
      for (const ft of W.both()) this.drawBar(p, ft);
      for (const e of W.fx) if (e.ui) e.inst.draw(f);
      p.reset().place(0, 0);
      if (r) riftBar(p,r,L); else this.drawHud(p);
    }
    if (W.banner && !r) this.drawBanner(p, W.banner);
    if (this.opts.debug) this.drawDebug(p);

    composite(f, this.rgba, background);
    if (this.opts.polish) this.polish.vignette(this.rgba, this.fw, this.fh);
    return { rgba: this.rgba, w: this.fw, h: this.fh, margin: MARGIN };
  }

  drawProps(p, scene, alpha, tint, night, x0, x1) {
    const f = this.frame, blend = alpha < 1, t = this.world.clock;
    for (const pr of scene.props) {
      if (pr.x < x0 || pr.x > x1 || pr.hidden) continue;
      const K = pr.K;
      if (pr.live && pr.state < 2) {
        // a live pixelfx fire is the prop
        pr.live.options.x = pr.x; pr.live.options.y = pr.y;
        if (alpha > 0.5) pr.live.draw(f);
        continue;
      }
      const sp = propSprite(pr.kind, pr.seed, scene.look, pr.state);
      const jit = pr.shudder > 0 ? (Math.floor(t * 40) & 1 ? 1 : -1) : 0, bend = pr.bend, grow = pr.grow;
      const tn = pr.burnt && pr.state === 2 ? [tint[0] * 0.45, tint[1] * 0.42, tint[2] * 0.45] : tint;
      const o = { tint: tn, alpha, blend, flash: pr.flash > 0 ? 0.55 : 0, sway: K.flex > 0 || jit ? (u) => bend * Math.pow(u, 1.7) + jit * u : null };
      if (grow < 1 && pr.state < 2) {
        // growing back: it rises out of the ground
        const rows = Math.max(1, Math.round(sp.h * (1 - Math.pow(1 - grow, 2))));
        blitSway(f, sp, pr.x, pr.y + (sp.h - rows), { ...o, bottom: rows });
      } else blitSway(f, sp, pr.x, pr.y, o);
      if (night > 0.15 && sp.glow?.length && alpha > 0.3) for (const [gx, gy, r, c, kk] of sp.glow) p.glow(pr.x + gx + bend * 0.5, pr.y + gy, r, c, kk * night * alpha);
    }
  }

  drawDecals(p, tint) {
    for (const d of this.world.decals) {
      const [col, a0] = DECAL[d.kind] ?? DECAL.scorch, c = tintColor(H(col), tint), a = a0 * clamp(d.life / 4), rx = d.r, ry = Math.max(2, d.r * 0.24);
      for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++)
        for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx++) {
          const q = (dx / rx) ** 2 + (dy / ry) ** 2;
          if (q <= 1) p.blend(d.x + dx, d.y + dy, c, a * (q > 0.6 ? 0.55 : 1));
        }
    }
  }

  drawFighterOn(f, p, ft, tint) {
    const c = ft.cls, alpha = ft.alpha * ft.fxAlpha, x = Math.round(ft.px), y = Math.round(ft.py);
    // a shadow on the ground under it
    if (ft.alpha > 0.3) {
      const hw = Math.max(5, c.half + (c.flying ? -2 : 2) - Math.min(6, Math.abs(y) / 3)), a = c.flying ? 0.2 : 0.34;
      for (let dy = 0; dy < 2; dy++) for (let dx = -hw + dy * 2; dx <= hw - dy * 2; dx++) p.blend(x + dx, 1 + dy, 0xff100808, a * ft.alpha);
    }
    if (alpha <= 0.01) return;
    const white = this.opts.flashes ? 0.85 : 0.4;
    blit(f, drawFighter(ft), x, y, { flip: ft.dir < 0, tint, alpha, flash: ft.flash > 0 ? white : 0, skin: ft.skin && SKINS[ft.skin] ? [SKINS[ft.skin][0] >>> 0, SKINS[ft.skin][1] * clamp(ft.skinT / 0.25)] : null });
  }

  drawBar(p, ft) {
    if (ft.alpha < 0.5) return;
    const w = ft.cls.tier === "king" ? 40 : ft.cls.tier === "general" ? 32 : 24, x = Math.round(ft.px - w / 2), y = Math.round(ft.py + ft.cls.top - 7), k = clamp(ft.hp / ft.maxHp);
    const fill = ft.side === "hero" ? (k > 0.5 ? H("#5ad84a") : k > 0.25 ? H("#ffd23c") : H("#ff5a4a")) : ft.cls.tier === "king" ? H("#c7304a") : H("#e0562a");
    p.rect(x - 1, y - 1, w + 2, 5, INK);
    p.rect(x, y, w, 3, H("#2a2238"));
    p.rect(x, y, Math.max(k > 0 ? 1 : 0, Math.round(w * k)), 3, fill);
    p.rect(x, y, Math.max(k > 0 ? 1 : 0, Math.round(w * k)), 1, mix(fill, 0xffffffff, 0.45) >>> 0);
    // the name, while they are new to the field
    const age = this.world.battleTime - ft.born;
    if (age < 6) p.text(ft.cls.name.toUpperCase(), Math.round(ft.px), y - 8, 0xffffffff, { font: "mini", align: "center", outline: INK });
  }

  drawHud(p) {
    const W = this.world, L = W.view, left = -Math.floor(L.half) + 5, right = Math.floor(L.half) - 5, top = L.top + 5 + clamp(Math.round(this.opts.hudInset ?? 0), 0, 60);
    if (this.opts.tally !== false) {
      p.text("FALLEN " + W.stats.heroFalls, left, top, H("#9bdcff"), { font: "mini", outline: INK });
      p.text("SLAIN " + W.stats.hordeFalls, right, top, H("#ff9a8a"), { font: "mini", outline: INK, align: "right" });
      if (W.stats.kings) p.text("DEMON KINGS FELLED " + W.stats.kings, 0, top, H("#ffd84a"), { font: "mini", outline: INK, align: "center" });
    }
    // where we are, as the field changes
    if (this.titleT < 5) {
      const a = 1, b = BIOMES[W.scene.biome];
      const line = b.name.toUpperCase() + (b.seasonal ? " - " + W.scene.seasonName.toUpperCase() : "");
      p.text(line, left, L.bottom - 14, 0xffffffff, { font: "mini", outline: INK, a });
      p.text(WEATHER[W.env.weather].name.toUpperCase(), left, L.bottom - 7, H("#c8d4e8"), { font: "mini", outline: INK, a });
    }
  }

  drawBanner(p, b) {
    const L = this.world.view, a = clamp(b.t / 0.2) * clamp((b.dur - b.t) / 0.3), y = Math.round(L.top + (L.h - L.ground) * 0.22);
    const col = b.tier === "king" ? H("#ff4a5a") : b.tier === "victory" ? H("#ffe27a") : H("#ffb04a"), wide = p.measure(b.title, { font: "big", scale: 2 })[0] <= L.w - 16;
    p.text(b.title, 0, y, col, { font: "big", scale: wide ? 2 : 1, align: "center", outline: INK, a });
    p.text(b.sub, 0, y + (wide ? 18 : 10), 0xffffffff, { font: "mini", align: "center", outline: INK, a });
  }

  drawPrecip(p, tint, amb) {
    const W = this.world, t = W.clock, season = W.scene.look.season;
    const rain = tintColor(H("#a8c8f0"), tint), rainHi = tintColor(H("#e0f0ff"), tint), snow = tintColor(0xffffffff, tint), snowD = tintColor(H("#c8d8f0"), tint);
    const leaves = (LEAVES[season] ?? LEAVES.summer).map((c) => tintColor(H(c), tint)), petal = [tintColor(H("#ffc0dc"), tint), tintColor(H("#ff8ac0"), tint)];
    const sand = tintColor(H("#e8c88a"), tint), ash = tintColor(H("#8a8490"), tint);
    for (const q of W.precip.list) {
      switch (q.k) {
        case PK.NONE: break;
        case PK.RAIN: { const sp = Math.hypot(q.vx, q.vy) || 1, len = q.size > 1 ? 7 : 4; p.line(q.x - (q.vx / sp) * len, q.y - (q.vy / sp) * len, q.x, q.y, q.size > 1 ? rainHi : rain, q.size > 1 ? 1 : 0.7); break; }
        case PK.SPLASH: { const u = 1 - q.life / 0.18, d = 1 + u * 2.5; p.px(q.x - d, q.y - u * 2, rainHi); p.px(q.x + d, q.y - u * 2, rainHi); if (u < 0.5) p.px(q.x, q.y - 1, rainHi); break; }
        case PK.SNOW: p.px(q.x, q.y, snow); if (q.size > 1) { p.px(q.x + 1, q.y, snowD); p.px(q.x, q.y + 1, snowD); } break;
        case PK.ASH: p.dot(q.x, q.y, ash, 0.9); break;
        case PK.SAND: p.line(q.x - Math.sign(q.vx) * (q.size > 1 ? 5 : 3), q.y, q.x, q.y, sand, 0.55); break;
        case PK.LEAF: case PK.PETAL: {
          const c = (q.k === PK.LEAF ? leaves : petal)[(q.seed | 0) % (q.k === PK.LEAF ? leaves.length : 2)], turn = q.rest > 0 ? 0 : Math.floor(t * 7 + q.seed) & 3;
          p.px(q.x, q.y, c);
          if (turn === 0 || turn === 2) p.px(q.x + 1, q.y, c); else p.px(q.x, q.y + (turn === 1 ? 1 : -1), c);
          break;
        }
        case PK.EMBER: { const c = q.life > 1 ? H("#ffc23d") : H("#f2561d"); p.px(q.x, q.y, c); p.glow(q.x + 0.5, q.y + 0.5, 4, c, 0.4); break; }
        case PK.FIREFLY: { const on = Math.sin(t * 2.2 + q.seed) > -0.2; if (on) { p.px(q.x, q.y, H("#f0ffa0")); p.glow(q.x + 0.5, q.y + 0.5, 6, H("#c8f060"), 0.5 * clamp(q.life)); } break; }
      }
    }
    void amb;
  }

  // mist: the horizon's colour laid over the picture in drifting bands, thickest low down
  drawFog(env, color, opacity = 1) {
    const f = this.frame, C = f.color, fw = this.fw, fh = this.fh, k = clamp(env.fog)*opacity, drift = env.clock * (3 + env.wind * 0.15), hy = this.hy;
    const cr = color & 255, cg = (color >>> 8) & 255, cb = (color >>> 16) & 255;
    for (let y = Math.max(0, hy - 90); y < fh; y++) {
      const depth = y < hy ? clamp(1 - (hy - y) / 90) : 1, base = k * (0.12 + 0.5 * depth * depth);
      for (let x = 0; x < fw; x++) {
        const n = noise((x + drift) * 0.02 + y * 0.013, (y >> 3) + 5) * 0.5 + 0.5, a = base * (0.45 + 0.55 * n);
        if (a < 0.02) continue;
        const i = y * fw + x, d = C[i], da = (d >>> 24) / 255, oa = a + da * (1 - a), q = a / oa, j = 1 - q;
        C[i] = (((oa * 255) & 255) << 24) | ((cb * q + ((d >>> 16) & 255) * j) & 255) << 16 | ((cg * q + ((d >>> 8) & 255) * j) & 255) << 8 | ((cr * q + (d & 255) * j) & 255);
      }
    }
  }
  // lightning lights everything for an instant
  flashLight(flash) {
    const L = this.frame.light, k = Math.round(flash * 70);
    for (let i = 0; i < L.length; i++) {
      const d = L[i];
      L[i] = (255 << 24) | (Math.min(255, ((d >>> 16) & 255) + k) << 16) | (Math.min(255, ((d >>> 8) & 255) + k) << 8) | Math.min(255, (d & 255) + (k * 0.85) | 0);
    }
  }
  drawDebug(p) {
    const W = this.world, c = W.census(), L = W.view;
    const lines = [`P ${c.particles} B ${c.bits} FX ${c.fx} BODY ${c.bodies} RAIN ${c.precip}`, `T ${W.env.time.toFixed(2)} ${W.env.weather} W ${W.env.wind.toFixed(0)} ${W.scene.biome}`];
    if (this.opts.warfront) { const w = this.warfront.census(); lines.push(`WAR ${w.hero} V ${w.horde} ENG ${w.engines} SHOT ${w.shots + w.arrows} SMOKE ${w.puffs} ALL ${w.total}`); }
    lines.forEach((s, i) => p.text(s.toUpperCase(), -Math.floor(L.half) + 5, L.top + 14 + i * 7, H("#a8ffa8"), { font: "mini", outline: INK }));
  }
}
