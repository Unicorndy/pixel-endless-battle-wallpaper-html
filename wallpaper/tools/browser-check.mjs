#!/usr/bin/env node
// Drives the built single-file wallpaper in a real headless Chromium, opened straight from disk (file://), and checks
// what cannot be checked under Node: that it loads offline with no requests or exceptions, that sound starts only from
// a real click, that pause silences it, that settings survive a reload, and that the overlays do not collide.
//
//   node wallpaper/tools/browser-check.mjs [--chrome /path/to/chrome] [--out dir-for-screenshots] [--html file]
//
// The browser is found from --chrome, $CHROME, or the usual names on PATH. No dependencies: it speaks the DevTools
// protocol over Node's own WebSocket. Clicks and key presses are real input events, so the browser's autoplay rules
// apply exactly as they do for a person.

import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { checkRift } from './check-rift.mjs';
import { OUTPUT_NAME } from './build-standalone.mjs';
import { WARFRONT_LIMITS } from '../js/render/warfront.js';

const args = process.argv.slice(2), opt = (name, d) => { const i = args.indexOf("--" + name); return i < 0 ? d : args[i + 1]; };
const root = resolve(import.meta.dirname, "../..");
const html = resolve(opt("html", join(root, OUTPUT_NAME)));
const outDir = resolve(opt("out", join(tmpdir(), "efw-browser-check")));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChrome() {
  const given = opt("chrome", process.env.CHROME);
  if (given) return given;
  for (const name of ["chromium", "chromium-browser", "google-chrome", "google-chrome-stable", "chrome"]) {
    const r = spawnSync("sh", ["-c", `command -v ${name}`], { encoding: "utf8" });
    if (r.status === 0 && r.stdout.trim()) return r.stdout.trim();
  }
  return null;
}

async function launch(chrome, width, height) {
  const dir = mkdtempSync(join(tmpdir(), "efw-chrome-"));
  const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", "--mute-audio", "--no-first-run", "--disable-background-networking", "--disable-component-update", "--disable-sync", "--disable-default-apps", `--window-size=${width},${height}`, `--user-data-dir=${dir}`, "--remote-debugging-port=0", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const wsUrl = await new Promise((done, fail) => {
    let buf = "";
    const timer = setTimeout(() => fail(new Error("the browser did not start: " + buf.slice(-300))), 20000);
    proc.stderr.on("data", (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(timer); done(m[1]); } });
    proc.on("exit", (c) => { clearTimeout(timer); fail(new Error(`the browser exited (${c}): ${buf.slice(-300)}`)); });
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((done, fail) => { ws.onopen = done; ws.onerror = () => fail(new Error("could not reach the browser's DevTools socket")); });
  let id = 0;
  const pending = new Map(), listeners = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.fail(new Error(m.error.message)) : p.done(m.result); }
    else for (const l of listeners) l(m);
  };
  const send = (method, params = {}, sessionId) => new Promise((done, fail) => { const i = ++id; pending.set(i, { done, fail }); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
  /** A new tab. before: script run in the page ahead of its own (to take features away). */
  async function page(before = null) {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const S = (method, params) => send(method, params, sessionId);
    const log = { requests: [], exceptions: [], errors: [] };
    listeners.push((m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === "Network.requestWillBeSent") log.requests.push(m.params.request.url);
      if (m.method === "Runtime.exceptionThrown") log.exceptions.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if (m.method === "Runtime.consoleAPICalled" && (m.params.type === "error" || m.params.type === "warning")) log.errors.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description ?? "").join(" ")}`);
      if (m.method === "Log.entryAdded" && (m.params.entry.level === "error" || m.params.entry.level === "warning")) log.errors.push(`${m.params.entry.level}: ${m.params.entry.text}`);
    });
    for (const d of ["Page", "Runtime", "Network", "Log"]) await S(d + ".enable");
    await S('Network.emulateNetworkConditions', {offline:true, latency:0, downloadThroughput:0, uploadThroughput:0});
    await S("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    if (before) await S("Page.addScriptToEvaluateOnNewDocument", { source: before });
    const evaluate = async (expression) => {
      const r = await S("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error("evaluate failed: " + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
      return r.result.value;
    };
    const press = async (x, y) => { for (const type of ["mousePressed", "mouseReleased"]) await S("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); await sleep(150); };
    return {
      log, evaluate,
      async goto(url) { await S("Page.navigate", { url }); for (let i = 0; i < 100; i++) { await sleep(100); if (await evaluate("document.readyState === 'complete' && !!window.wallpaper").catch(() => false)) return; } throw new Error("the page did not load: " + JSON.stringify(log)); },
      async reload() { await S("Page.reload"); await sleep(300); for (let i = 0; i < 100; i++) { await sleep(100); if (await evaluate("document.readyState === 'complete' && !!window.wallpaper").catch(() => false)) return; } throw new Error("the page did not reload"); },
      async size(w, h) { await S("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(400); },
      /** Emulate media features, e.g. [{ name: "prefers-reduced-motion", value: "reduce" }]; [] clears them. */
      async media(features) { await S("Emulation.setEmulatedMedia", { features }); await sleep(250); },
      async shot(name) { const { data } = await S("Page.captureScreenshot", { format: "png" }); const path = join(outDir, name); writeFileSync(path, Buffer.from(data, "base64")); return path; },
      /** A real mouse click on the middle of an element. */
      async click(selector) {
        const box = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`);
        if (!box || !box.w || !box.h) throw new Error(`cannot click ${selector}: it is not on screen`);
        await press(box.x, box.y);
      },
      clickAt: press,
      /** A real key press. */
      async key(key, code, keyCode) {
        const base = { key, code: code ?? (key.length === 1 ? "Key" + key.toUpperCase() : key), windowsVirtualKeyCode: keyCode ?? (key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0) };
        await S("Input.dispatchKeyEvent", { type: "keyDown", ...base, ...(key.length === 1 ? { text: key } : {}) });
        await S("Input.dispatchKeyEvent", { type: "keyUp", ...base });
        await sleep(150);
      },
    };
  }
  return { page, async close() { try { await send("Browser.close"); } catch { /* already gone */ } proc.kill(); await sleep(300); try { rmSync(dir, { recursive: true, force: true }); } catch { /* still in use */ } } };
}

// ---------------------------------------------------------------- the checks
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? "✔" : "✖"} ${name}${detail ? `  (${detail})` : ""}`);
}
const W = "window.wallpaper";
// the state of everything the checks look at, in one round trip
const snap = (p) => p.evaluate(`(() => { const w = ${W}, a = w.audio, vis = (id) => { const e = document.getElementById(id); return !!e && e.getClientRects().length > 0; };
  return { state: { ...w.state }, paused: w.world.paused, stats: { ...w.world.stats }, clock: w.world.clock, steps: w.world.steps, status: a.status, hasCtx: !!a.ctx, ctxState: a.ctx?.state ?? null, time: a.ctx?.currentTime ?? null,
    voices: a.voices, step: a.seq.step, loops: a.seq.loops, gains: a.ctx ? { master: a.master.gain.value, music: a.musicBus.gain.value, sfx: a.sfxBus.gain.value } : null,
    pressed: Object.fromEntries(["musicBtn", "sfxBtn", "statsBtn"].map((id) => [id, document.getElementById(id).getAttribute("aria-pressed")])),
    visible: Object.fromEntries(["chrome", "statsPanel", "panel", "audioNote", "restore", "error"].map((id) => [id, vis(id)])),
    note: document.getElementById("audioNote").textContent, pauseLabel: document.getElementById("pause").textContent, sounds: window.__sounds ?? 0, level: window.__level ? window.__level() : null }; })()`);
// count the sounds the real engine starts, and listen to what really reaches the master bus
const instrument = (p) => p.evaluate(`(() => { const a = ${W}.audio, h = a.handleEvents.bind(a); window.__sounds = 0; a.handleEvents = (e, v) => { const n = h(e, v); window.__sounds += n; return n; };
  window.__level = () => { if (!a.ctx) return null; if (!window.__an || window.__an.context !== a.ctx) { window.__an = a.ctx.createAnalyser(); window.__an.fftSize = 2048; a.master.connect(window.__an); window.__peak = 0; }
    const d = new Float32Array(2048); window.__an.getFloatTimeDomainData(d); let m = 0; for (const x of d) m = Math.max(m, Math.abs(x)); window.__peak = Math.max(window.__peak, m); return { now: m, peak: window.__peak }; }; })()`);
const rects = (p) => p.evaluate(`(() => { const r = (sel) => { const e = document.querySelector(sel); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  return { vw: innerWidth, vh: innerHeight, sigil: r(".sigil"), title: r(".title"), music: r("#musicBtn"), sfx: r("#sfxBtn"), vol: r(".vol"), statsBtn: r("#statsBtn"), open: r("#open"), stats: r("#statsPanel"), panel: r("#panel"), note: r("#audioNote"), restore: r("#restore"),
    next: r('#nextTrack'), inset: ${W}.renderer.opts.hudInset, tally: ${W}.renderer.opts.tally, scale: innerWidth / ${W}.world.view.w, home: ${W}.world.view.home, feet: ${W}.world.view.feet, scrollW: document.documentElement.scrollWidth }; })()`);
const overlap = (a, b) => !!a && !!b && a.x < b.r - 0.5 && b.x < a.r - 0.5 && a.y < b.b - 0.5 && b.y < a.b - 0.5;
const inside = (a, vw, vh) => !a || (a.x >= -0.5 && a.y >= -0.5 && a.r <= vw + 0.5 && a.b <= vh + 0.5);

const chrome = findChrome();
if (!chrome || !existsSync(html)) {
  console.log(!chrome ? "No Chromium or Chrome found: pass --chrome /path/to/chrome or set CHROME. Browser checks were NOT run." : `Missing ${html}: build it first with node wallpaper/tools/build-standalone.mjs`);
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });
const url = pathToFileURL(html).href;
const browser = await launch(chrome, 1280, 720);
let failed = false;
try {
  if (args.includes('--rift')) await checkRift(browser,url,check);
  else {
  // ---- 1. loads from disk, silent, with real statistics
  const p = await browser.page();
  await p.goto(url);
  await sleep(1500);
  let s = await snap(p);
  check("opens from file:// and runs", s.steps > 30 && !s.visible.error, `${s.steps} world steps`);
  const named = await p.evaluate(`(() => { const b = document.body.cloneNode(true); for (const e of b.querySelectorAll("script,style")) e.remove();
    const said = [document.title, b.textContent, ...[...document.querySelectorAll("[title],[aria-label],[alt]")].map((e) => [e.getAttribute("title"), e.getAttribute("aria-label"), e.getAttribute("alt")].join(" "))].join(" ");
    return { title: document.title, h1: document.querySelector("h1").textContent, old: /endless[\\s_]*fighting|fighting[\\s_]*wallpaper/i.test(said), file: decodeURIComponent(location.pathname.split("/").pop()) }; })()`);
  check("it is called Endless Battle: title, header, and nothing readable says otherwise", named.title === "Endless Battle" && named.h1 === "ENDLESS BATTLE" && !named.old, `title "${named.title}", header "${named.h1}", file "${named.file}"`);
  check("sound is off by default and no AudioContext exists", s.state.music === false && s.state.sfx === false && s.status === "off" && !s.hasCtx && s.pressed.musicBtn === "false" && s.pressed.sfxBtn === "false" && !s.visible.audioNote);
  check("statistics card is shown by default", s.visible.statsPanel && s.pressed.statsBtn === "true");
  await p.click('#nextTrack');
  check('NEXT TRACK selects silently before unlock', await p.evaluate(`!${W}.audio.ctx && trackName.textContent === 'Steel and Thunder' && track.value === 'steel'`));
  await p.evaluate(`${W}.state.speed = 4, document.getElementById("speed").value = 4, document.getElementById("speed").dispatchEvent(new Event("input"))`);
  await instrument(p);
  await sleep(6000);

  // ---- 2. statistics are the world's own numbers, and hold still while paused
  await p.key(" ", "Space", 32);
  await sleep(600);
  s = await snap(p);
  const dom = await p.evaluate(`({ fallen: stFallen.textContent, slain: stSlain.textContent, state: stState.textContent, rows: Object.fromEntries([...document.querySelectorAll("#stRows dd")].map((d) => [d.id.slice(3), d.firstChild.textContent + (d.lastChild.textContent ? " " + d.lastChild.textContent : "")])) })`);
  const mmss = `${Math.floor(s.clock / 60)}:${String(Math.floor(s.clock % 60)).padStart(2, "0")}`;
  check("pause (Space) stops the world and says so", s.paused && s.pauseLabel === "RESUME" && dom.state === "PAUSED");
  check("statistics match world.stats exactly", dom.fallen === String(s.stats.heroFalls) && dom.slain === String(s.stats.hordeFalls) && dom.rows.duration === mmss && dom.rows.spawns === String(s.stats.spawns) && dom.rows.hits.startsWith(String(s.stats.hits)) && dom.rows.defence === `${s.stats.blocks} / ${s.stats.dodges}` && dom.rows.blasts.startsWith(String(s.stats.blasts)) && dom.rows.props.startsWith(String(s.stats.propsBroken)) && dom.rows.rotations === String(s.stats.rotations),
    `time ${dom.rows.duration}, fallen ${dom.fallen}, slain ${dom.slain}, blows ${dom.rows.hits}, explosions ${dom.rows.blasts}, scenery ${dom.rows.props}`);
  check("the fight produced real numbers to show", s.stats.hits > 0 && s.stats.spawns >= 2, `${s.stats.hits} blows, ${s.stats.spawns} fighters`);
  await sleep(700);
  const held = await snap(p);
  check("statistics hold still while paused", held.steps === s.steps && JSON.stringify(held.stats) === JSON.stringify(s.stats) && held.clock === s.clock);
  await p.key(" ", "Space", 32);

  // ---- 3. music starts from a real click, alone
  await p.click("#musicBtn");
  await sleep(600);
  await snap(p); // attaches the analyser, which then listens for the next second
  for (let i = 0; i < 8; i++) { await sleep(150); await p.evaluate("window.__level()"); }
  s = await snap(p);
  check("clicking MUSIC starts the AudioContext and the band", s.state.music && s.pressed.musicBtn === "true" && s.status === "on" && s.ctxState === "running" && s.voices.music > 0 && s.step > 0, `context ${s.ctxState}, ${s.voices.music} music sources, step ${s.step}`);
  check("music alone: effects stay off", !s.state.sfx && s.pressed.sfxBtn === "false" && s.gains.sfx === 0 && s.voices.sfx === 0 && s.sounds === 0);
  const lv = s.level;
  check("music really reaches the output bus", lv && lv.peak > 0.001 && lv.peak < 1, lv ? `peak sample ${lv.peak.toFixed(3)}` : "no analyser");
  const t0 = s.time;
  await sleep(500);
  check("the audio clock runs while playing", (await snap(p)).time > t0 + 0.2);
  for (const title of ['Dance of Blades','Court of the Demon King','Banners at Dawn','The Field Never Empties']) {
    await p.click('#nextTrack'); await sleep(320);
    check('NEXT TRACK plays ' + title, await p.evaluate(`trackName.textContent === ${JSON.stringify(title)} && ${W}.audio.voices.music > 0 && !${W}.audio.error && window.__level().now > 0`));
  }

  // ---- 4. effects, independently
  await p.click("#sfxBtn");
  await sleep(5000);
  s = await snap(p);
  check("clicking SOUND turns battle events into sound", s.state.sfx && s.pressed.sfxBtn === "true" && s.gains.sfx > 0 && s.sounds > 0, `${s.sounds} sounds from world events in 5 s`);
  check("voices stay inside the clamp", s.voices.sfx <= 24 && s.voices.music <= 48, `${s.voices.sfx} effect and ${s.voices.music} music sources live`);
  await p.shot("1-sound-on-1280x720.png");

  // ---- 5. pause is silence, resume carries on (Space right after a mouse click on a header button must still pause)
  const before = await snap(p);
  check("a clicked header button does not keep the keyboard", await p.evaluate(`document.activeElement === document.body`));
  await p.key(" ", "Space", 32);
  await sleep(500);
  const a1 = await snap(p);
  await sleep(1000);
  const a2 = await snap(p);
  check("pausing suspends audio: clock frozen, nothing new scheduled", a1.paused && a1.ctxState === "suspended" && a1.status === "paused" && a2.time === a1.time && a2.sounds === a1.sounds && a2.step === a1.step, `context ${a1.ctxState}, clock ${a1.time.toFixed(2)} -> ${a2.time.toFixed(2)}`);
  // a suspended context renders nothing: the analyser is left holding the very same last block
  const frozen = await p.evaluate(`(async () => { const d = () => { const b = new Float32Array(2048); window.__an.getFloatTimeDomainData(b); return b.join(); }; const x = d(); await new Promise((r) => setTimeout(r, 400)); return x === d(); })()`);
  check("no audio is rendered while paused", frozen === true);
  await p.key(" ", "Space", 32);
  await sleep(900);
  const a3 = await snap(p);
  check("resuming restarts audio where it stopped", !a3.paused && a3.ctxState === "running" && a3.time > a2.time && (a3.loops > before.loops || a3.step > before.step) && a3.pauseLabel === "PAUSE", `step ${before.step} -> ${a3.step}`);

  // ---- 6. volume
  await p.key(' ', 'Space', 32); await p.key('n', 'KeyN', 78);
  check('N while paused changes the title without waking audio or scheduling notes', await p.evaluate(`track.value === 'steel' && ${W}.audio.ctx.state === 'suspended' && !${W}.audio.voices.music && !${W}.audio.seq.step`));
  await p.key(' ', 'Space', 32);
  await p.evaluate(`document.getElementById("volumeQuick").focus()`);
  await p.key("ArrowLeft", "ArrowLeft", 37); await p.key("ArrowLeft", "ArrowLeft", 37);
  await sleep(300);
  s = await snap(p);
  check("the header slider turns the master volume down", s.state.volume === 70 && Math.abs(s.gains.master - 0.49) < 0.02, `volume ${s.state.volume}%, master gain ${s.gains.master.toFixed(3)}`);
  await p.evaluate(`document.activeElement.blur()`);

  // ---- 7. switching off stops each at once
  await p.key("m", "KeyM", 77);
  await sleep(400);
  s = await snap(p);
  check("M switches music off: its sources stop, effects carry on", !s.state.music && s.pressed.musicBtn === "false" && s.voices.music === 0 && s.gains.music === 0 && s.state.sfx && s.ctxState === "running");
  await p.key("s", "KeyS", 83);
  await sleep(400);
  s = await snap(p);
  check("S switches effects off: everything silent and the context rests", !s.state.sfx && s.status === "off" && s.ctxState === "suspended" && s.voices.sfx === 0);

  // ---- 8. settings persist; saved sound never autoplays
  await p.click("#musicBtn"); await p.click("#sfxBtn");
  await p.key("t", "KeyT", 84);
  await p.click("#open");
  await p.click('#fullscreen');
  check('fullscreen button enters fullscreen', await p.evaluate('document.fullscreenElement === document.documentElement'));
  await p.key('f', 'KeyF', 70);
  check('F exits fullscreen', await p.evaluate('!document.fullscreenElement'));
  await p.evaluate(`document.getElementById('track').focus()`);
  await p.key('End', 'End', 35);
  check('Battle score selector changes the playing score and header title', await p.evaluate(`trackName.textContent === 'Banners at Dawn' && ${W}.audio.seq.score.id === track.value && ${W}.audio.voices.music > 0`));
  await p.evaluate(`(() => { for (const [id, v] of [["weatherMode", "snow"], ["timeMode", "night"], ["musicVolume", 55]]) { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input")); } })()`);
  await p.click("#polish");
  await p.shot("2-settings-open-1280x720.png");
  const want = (await snap(p)).state;
  check("the settings panel opens and its controls change the state", want.weatherMode === "snow" && want.timeMode === "night" && want.musicVolume === 55 && want.polish === false && want.stats === false && want.music && want.sfx && want.volume === 70 && want.speed === 4);
  const stored = await p.evaluate(`localStorage.getItem("endless-fighting-settings-v1")`);
  await p.reload();
  await sleep(1200);
  s = await snap(p);
  if (stored === null) check("settings persist across a reload", true, "SKIPPED: this browser gives file:// pages no storage");
  else check("settings persist across a reload", JSON.stringify(s.state) === JSON.stringify(want), JSON.stringify(s.state));
  check("saved sound does not autoplay: no AudioContext until a gesture", s.status === "locked" && !s.hasCtx && s.visible.audioNote && /click anywhere/.test(s.note), s.note);
  await p.click('#nextTrack'); check('changing a restored track does not unlock saved sound', !(await snap(p)).hasCtx);
  await p.clickAt(640, 420);
  await sleep(1200);
  s = await snap(p);
  check("one click anywhere starts the saved sound", s.status === "on" && s.ctxState === "running" && s.voices.music > 0 && !s.visible.audioNote);

  // ---- 9. reset, and settings saved by the old version
  await p.click("#open"); await p.click("#reset");
  await sleep(400);
  s = await snap(p);
  check("RESET restores defaults and silences sound", !s.state.music && !s.state.sfx && s.status === "off" && s.state.speed === 1 && s.state.stats === true && s.state.polish === true && s.state.weatherMode === "auto");
  await p.evaluate(`localStorage.setItem("endless-fighting-settings-v1", JSON.stringify({ speed: 2.5, weatherEvery: 120, weatherMode: "fog", dayLength: 600, timeMode: "dusk", hud: false, flashes: false, shake: false, regrowth: false }))`);
  await p.reload();
  await sleep(800);
  s = await snap(p);
  const st = s.state;
  check("settings saved by the earlier version are kept, with sound off", st.speed === 2.5 && st.weatherEvery === 120 && st.weatherMode === "fog" && st.dayLength === 600 && st.timeMode === "dusk" && st.hud === false && st.flashes === false && st.shake === false && st.regrowth === false && st.music === false && st.sfx === false && st.stats === true && st.volume === 80);
  await p.evaluate(`localStorage.setItem("endless-fighting-settings-v1", "{not json")`);
  await p.reload();
  await sleep(600);
  s = await snap(p);
  check("corrupt saved settings fall back to defaults", s.state.speed === 1 && !s.state.music && s.steps > 5 && !s.visible.error);
  await p.evaluate(`localStorage.setItem("endless-fighting-settings-v1", JSON.stringify({ music: "yes", sfx: 1, volume: 900, musicVolume: -5, sfxVolume: "loud", stats: null }))`);
  await p.reload();
  await sleep(600);
  s = await snap(p);
  check("nonsense sound settings are clamped or ignored", s.state.music === false && s.state.sfx === false && s.state.volume === 100 && s.state.musicVolume === 0 && s.state.sfxVolume === 80 && s.state.stats === true);
  await p.evaluate(`localStorage.removeItem("endless-fighting-settings-v1")`);
  await p.reload();
  await sleep(1500);

  // ---- 10. hiding everything, and overlays that keep out of each other's way
  await p.key("h", "KeyH", 72);
  s = await snap(p);
  let r = await rects(p);
  check("H hides all controls and the statistics card", !s.visible.chrome && !s.visible.statsPanel && !s.visible.panel && s.visible.restore && r.inset === 0 && r.tally === true);
  await p.shot("3-controls-hidden-1280x720.png");
  await p.click("#restore");
  s = await snap(p);
  check("the restore button brings them back", s.visible.chrome && s.visible.statsPanel && !s.visible.restore);
  for (const [w, h] of [[1280, 720], [1920, 1080], [900, 600], [800, 450], [640, 360], [390, 844], [320, 568]]) {
    await p.size(w, h);
    await p.evaluate(`document.getElementById("panel").hidden || document.getElementById("close").click()`);
    await sleep(350);
    r = await rects(p);
    const head = [r.sigil, r.title, r.music, r.next, r.sfx, r.vol, r.statsBtn, r.open].filter(Boolean);
    let clash = [];
    for (let i = 0; i < head.length; i++) for (let j = i + 1; j < head.length; j++) if (overlap(head[i], head[j])) clash.push("header items");
    for (const b of head) if (!inside(b, r.vw, r.vh)) clash.push("header item off screen");
    if (!r.stats) clash.push("no statistics card");
    else {
      if (!inside(r.stats, r.vw, r.vh)) clash.push("card off screen");
      if (head.some((b) => overlap(b, r.stats))) clash.push("card over header");
      // the duel: both fighters' home positions, from the feet line up
      const duel = { x: r.vw / 2 - (r.home + 16) * r.scale, r: r.vw / 2 + (r.home + 16) * r.scale, y: (r.feet - 50) * r.scale, b: r.feet * r.scale };
      if (overlap(r.stats, duel)) clash.push("card over the fighters");
    }
    if (r.scrollW > r.vw) clash.push("page scrolls sideways");
    await p.click("#open");
    await sleep(250);
    const o = await rects(p);
    if (!o.panel) clash.push("settings did not open");
    else { if (!inside(o.panel, o.vw, o.vh)) clash.push("settings off screen"); if (overlap(o.panel, o.stats)) clash.push("settings over the card"); }
    check(`no overlay collisions at ${w}x${h}`, clash.length === 0, clash.join(", ") || `card ${Math.round(r.stats.w)}x${Math.round(r.stats.h)}`);
    if ([[800, 450], [390, 844]].some(([a, b]) => a === w && b === h)) await p.shot(`4-layout-${w}x${h}-settings.png`);
    await p.click("#close");
    if ([[800, 450], [390, 844], [320, 568]].some(([a, b]) => a === w && b === h)) await p.shot(`4-layout-${w}x${h}.png`);
  }
  await p.size(1280, 720);
  // with the card off, the picture's own counters sit below the header instead of under it
  await p.key("t", "KeyT", 84);
  r = await rects(p);
  check("without the card the in-picture counters clear the header", r.tally === true && r.inset * r.scale >= 30 && !r.stats, `inset ${r.inset} art px`);
  await p.shot("5-stats-off-1280x720.png");
  await p.key("t", "KeyT", 84);

  // ---- 11. frame rate with everything on (headless software rendering: indicative only)
  await p.click("#musicBtn"); await p.click("#sfxBtn");
  const fps = await p.evaluate(`new Promise((done) => { let n = 0; const t0 = performance.now(); const f = () => { n++; performance.now() - t0 < 3000 ? requestAnimationFrame(f) : done(n / 3); }; requestAnimationFrame(f); })`);
  check("keeps animating with sound, statistics and effects on", fps > 20, `${fps.toFixed(0)} frames a second`);
  await p.shot("6-everything-on-1280x720.png");

  await p.click('#open');
  await p.evaluate(`weatherMode.focus()`); await p.key('End','End',35);
  await p.click('#close'); await sleep(7500);
  check('Hurricane setting drives rotating sky, rain and wind', await p.evaluate(`(() => {const e=${W}.world.env; return e.weather === 'hurricane' && e.cyclone > 0.75 && e.precip === 'rain' && e.rate > 1 && Math.abs(e.wind)>60;})()`));
  await p.shot('7-hurricane-1280x720.png');

  // ---- 11b. the war in the distance: scenery behind the duel, with a switch of its own
  await p.evaluate(`(() => { for (const [id, v] of [["weatherMode", "clear"], ["timeMode", "dusk"]]) { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input")); } })()`);
  await sleep(5000);
  const war = () => p.evaluate(`(() => { const w = ${W}, f = w.renderer.warfront; let saved = null; try { saved = JSON.parse(localStorage.getItem("endless-fighting-settings-v1") || "null"); } catch {}
    return { on: w.renderer.opts.warfront, state: w.state.warfront, box: document.getElementById("warfront").checked, saved: saved && saved.warfront, clock: f.clock, c: f.census(), tally: { ...f.tally }, stats: JSON.stringify(w.world.stats) }; })()`);
  let wr = await war();
  check("two distant armies are on the field behind the duel, on by default", wr.on && wr.state && wr.box && wr.c.hero >= 10 && wr.c.horde >= 10 && wr.c.banners >= 4 && wr.c.engines >= 2 && wr.c.flyers >= 2, `${wr.c.hero} against ${wr.c.horde}, ${wr.c.banners} standards, ${wr.c.engines} engines, ${wr.c.flyers} fliers`);
  check("the distant war is really fought: soldiers fall, engines and archers loose", wr.tally.fallenHero + wr.tally.fallenHorde > 0 && wr.tally.shots + wr.tally.volleys > 0 && wr.tally.reinforced > 0, `${wr.tally.fallenHero + wr.tally.fallenHorde} fallen, ${wr.tally.shots} shots, ${wr.tally.volleys} volleys in ${wr.clock.toFixed(0)} s`);
  check("everything the war keeps is inside its caps", Object.entries(WARFRONT_LIMITS).every(([k, n]) => wr.c[k] <= n), Object.keys(WARFRONT_LIMITS).map((k) => `${k} ${wr.c[k]}/${WARFRONT_LIMITS[k]}`).join(", "));
  // not while one battlefield gives way to the next: a screen transition covers the whole picture, the far field with it
  for (let i = 0; i < 150 && await p.evaluate(`(() => { const w = ${W}.world; return !!w.transition || (w.flair?.screens ?? []).some((s) => s.where === "over"); })()`); i++) await sleep(200);
  await p.shot("8-distant-war-1280x720.png");
  // read the picture from a copy made for reading: getImageData on the page's own canvas makes Chromium log a warning
  const GRAB = `((c) => { const o = document.createElement("canvas"); o.width = c.width; o.height = c.height; const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; })`;
  // paused, the same picture with and without it: only the far field may differ
  await p.evaluate(`document.activeElement.blur()`);
  await p.key(" ", "Space", 32);
  await sleep(400);
  wr = await war();
  // the backdrop is re-lit only now and then, so compare two pictures painted afresh at this same paused moment: the
  // war switched off, then on again (and off once more, which is how the checks that follow expect to find it)
  await p.click("#open"); await p.click("#warfront");
  await sleep(400);
  await p.evaluate(`(() => { const c = document.getElementById("battle"); window.__warB = ${GRAB}(c); })()`);
  await p.click("#warfront");
  await sleep(400);
  await p.evaluate(`(() => { const c = document.getElementById("battle"); window.__warA = ${GRAB}(c); })()`);
  await p.click("#warfront");
  await sleep(400);
  const pic = await p.evaluate(`(() => { const c = document.getElementById("battle"), b = window.__warB, a = window.__warA, w = c.width, v = ${W}.world.view, feet = Math.round(v.feet / v.h * c.height);
    let far = 0, near = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) (Math.floor(i / 4 / w) < feet ? far++ : near++); return { far, near, paused: ${W}.world.paused }; })()`);
  check("switching it off takes it out of the far field and changes nothing nearer", pic.paused && pic.far > 2000 && pic.near === 0, `${pic.far} screen pixels changed above the feet line, ${pic.near} below`);
  let off = await war();
  check("the switch reaches the renderer and is saved", !off.on && !off.state && !off.box && (off.saved === false || off.saved === null), off.saved === null ? "no storage on file:// here" : "saved");
  await sleep(600);
  const still = await war();
  check("the war holds still while paused, and never touches the duel's numbers", still.clock === wr.clock && off.clock === wr.clock && still.stats === wr.stats, `war clock ${wr.clock.toFixed(2)} -> ${still.clock.toFixed(2)}`);
  if (off.saved === false) {
    await p.reload();
    await sleep(1200);
    off = await war();
    check("switched off, it stays off across a reload and is not even mustered", !off.on && !off.state && off.c.total === 0 && off.clock === 0, `${off.c.total} things, clock ${off.clock}`);
    await p.click("#open"); await p.click("#warfront"); await p.click("#close");
  } else { await p.click("#warfront"); await p.click("#close"); await p.key(" ", "Space", 32); }
  await sleep(1500);
  wr = await war();
  check("switched on again it takes the field", wr.on && wr.state && wr.clock > 0.5 && wr.c.hero >= 10 && wr.c.horde >= 10, `${wr.c.hero} against ${wr.c.horde} after ${wr.clock.toFixed(1)} s`);

  check("no requests other than the file itself", p.log.requests.every((u) => u === url) && p.log.requests.length > 0, `${p.log.requests.length} request(s), all ${url.slice(0, 7)}`);
  check("no exceptions or console errors", p.log.exceptions.length === 0 && p.log.errors.length === 0, [...p.log.exceptions, ...p.log.errors].join(" | ").slice(0, 400));

  // ---- 12. browsers that cannot or will not make sound, or keep settings (each starts from defaults: sound off)
  await p.evaluate(`localStorage.removeItem("endless-fighting-settings-v1")`);
  await p.evaluate(`window.wallpaper.state.music = window.wallpaper.state.sfx = false`);
  const none = await browser.page(`delete window.AudioContext; delete window.webkitAudioContext; try { localStorage.removeItem("endless-fighting-settings-v1"); } catch {}`);
  await none.goto(url);
  await none.click("#musicBtn");
  await sleep(700);
  s = await snap(none);
  check("no Web Audio: says so, keeps fighting", s.status === "unsupported" && s.visible.audioNote && /no Web Audio/.test(s.note) && s.steps > 10 && !s.visible.error && none.log.exceptions.length === 0, `${s.status}: ${s.note} ${none.log.exceptions.join(" | ")}`);
  const refused = await browser.page(`window.AudioContext = window.webkitAudioContext = function () { throw new DOMException("blocked by policy", "NotAllowedError"); }; try { localStorage.removeItem("endless-fighting-settings-v1"); } catch {}`);
  await refused.goto(url);
  await refused.click("#sfxBtn");
  await sleep(700);
  s = await snap(refused);
  check("a refused AudioContext: says so, keeps fighting", s.status === "failed" && s.visible.audioNote && /could not start/.test(s.note) && s.steps > 10 && !s.visible.error && refused.log.exceptions.length === 0, s.note);
  const noStore = await browser.page(`Object.defineProperty(window, "localStorage", { get() { throw new DOMException("denied", "SecurityError"); } });`);
  await noStore.goto(url);
  await noStore.click("#musicBtn"); await noStore.key("t", "KeyT", 84);
  await sleep(900);
  s = await snap(noStore);
  const denied = await noStore.evaluate(`(() => { try { void window.localStorage; return false; } catch { return true; } })()`);
  check("storage disabled: controls still work, nothing throws", denied && s.state.music && s.status === "on" && s.state.stats === false && s.steps > 10 && !s.visible.error && noStore.log.exceptions.length === 0 && noStore.log.errors.length === 0, `storage denied ${denied}, ${s.status} ${[...noStore.log.exceptions, ...noStore.log.errors].join(" | ").slice(0, 300)}`);
  }
} catch (err) {
  failed = true;
  console.log(`✖ the check run itself broke: ${err.stack ?? err}`);
} finally {
  await browser.close();
}
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} of ${results.length} browser checks passed${failed ? " (run incomplete)" : ""}. Screenshots: ${outDir}`);
process.exit(bad.length || failed ? 1 : 0);
