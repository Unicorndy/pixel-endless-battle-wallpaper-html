// Drives a real headless Chromium over the DevTools protocol, with no dependencies. Shared by the check and the screenshot tools.
// The browser comes from $CHROME or the usual names on PATH. Only what is launched here is ever stopped.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function findChrome() {
  const names = [process.env.CHROME, "/opt/hermes/tools/chromium-1248/chrome-linux64/chrome"].filter((p) => p && existsSync(p)); if (names.length) return names[0];
  for (const name of ["chromium", "chromium-browser", "google-chrome", "google-chrome-stable", "chrome"]) { const r = spawnSync("sh", ["-c", `command -v ${name}`], { encoding: "utf8" }); if (r.status === 0 && r.stdout.trim()) return r.stdout.trim(); } return null;
}
export async function launch({ width = 1280, height = 720 } = {}) {
  const chrome = findChrome(); if (!chrome) throw new Error("No Chromium found: set $CHROME"); const dir = mkdtempSync(join(tmpdir(), "township-chrome-"));
  const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", "--mute-audio", "--no-first-run", "--disable-background-networking", "--disable-component-update", "--disable-sync", "--disable-default-apps", `--window-size=${width},${height}`, `--user-data-dir=${dir}`, "--remote-debugging-port=0", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((done, fail) => { let buf = ""; const t = setTimeout(() => fail(new Error("the browser did not start: " + buf.slice(-300))), 20000); proc.stderr.on("data", (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); done(m[1]); } }); proc.on("exit", (c) => { clearTimeout(t); fail(new Error(`the browser exited (${c})`)); }); });
  const ws = new WebSocket(url); await new Promise((done, fail) => { ws.onopen = done; ws.onerror = () => fail(new Error("no DevTools socket")); });
  let id = 0; const pending = new Map(), listeners = []; ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.fail(new Error(m.error.message)) : p.done(m.result); } else for (const l of listeners) l(m); };
  const send = (method, params = {}, sessionId) => new Promise((done, fail) => { const i = ++id; pending.set(i, { done, fail }); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
  async function page({ touch = false, scale = 1, w = width, h = height } = {}) {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" }), { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true }), S = (m, p) => send(m, p, sessionId), log = { requests: [], errors: [] };
    listeners.push((m) => { if (m.sessionId !== sessionId) return; if (m.method === "Network.requestWillBeSent") log.requests.push(m.params.request.url); if (m.method === "Runtime.exceptionThrown") log.errors.push("exception: " + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)); if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) log.errors.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description ?? "").join(" ")}`); if (m.method === "Log.entryAdded" && ["error", "warning"].includes(m.params.entry.level) && !/GPU stall|swiftshader|software WebGL/i.test(m.params.entry.text)) log.errors.push(`${m.params.entry.level}: ${m.params.entry.text}`); });
    for (const d of ["Page", "Runtime", "Network", "Log"]) await S(d + ".enable"); const size = (w, h, s = scale) => S("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: s, mobile: touch }); await size(w, h); if (touch) await S("Emulation.setTouchEmulationEnabled", { enabled: true });
    const evaluate = async (expression) => { const r = await S("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error("in the page: " + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)); return r.result.value; };
    const mouse = (type, x, y, more = {}) => S("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1, ...more });
    return { log, evaluate, size, S, mouse,
      async goto(u, ready = "document.readyState === 'complete'") { await evaluate("window.__stale = true").catch(() => {}); /* on a busy machine the old page answers for a while */ await S("Page.navigate", { url: u }); for (let i = 0; i < 200; i++) { await sleep(100); if (await evaluate(`!window.__stale && (${ready})`).catch(() => false)) return; } throw new Error("the page did not load: " + JSON.stringify(log.errors)); },
      async shot(path) { const { data } = await S("Page.captureScreenshot", { format: "png" }); writeFileSync(path, Buffer.from(data, "base64")); return path; },
      async clickAt(x, y, button = "left") { await mouse("mouseMoved", x, y, { button: "none" }); await mouse("mousePressed", x, y, { button }); await mouse("mouseReleased", x, y, { button }); await sleep(80); },
      async click(sel) { const b = await evaluate(`(()=>{const e=typeof ${JSON.stringify(sel)}==="string"?document.querySelector(${JSON.stringify(sel)}):null;if(!e)return null;e.scrollIntoView({block:"nearest"});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,t=document.elementFromPoint(x,y);return{x,y,w:r.width,h:r.height,hit:!!t&&(e===t||e.contains(t)||t.contains(e)),over:t?t.outerHTML.slice(0,120):null}})()`); if (!b || !b.w) throw new Error(`cannot click ${sel}: not on screen`); if (!b.hit) throw new Error(`cannot click ${sel}: covered by ${b.over}`); await this.clickAt(b.x, b.y); },
      async key(key, code = key, more = {}) { const vk = key.length === 1 ? key.toUpperCase().charCodeAt(0) : { Escape: 27, Enter: 13, Tab: 9 }[key] ?? 0; for (const type of ["keyDown", "keyUp"]) await S("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: vk, ...(type === "keyDown" && key.length === 1 ? { text: key } : {}), ...more }); await sleep(60); },
      async tap(x, y) { await Promise.all([S("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }), S("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })]); await sleep(120); /* both at once: on a busy machine the wait between them would make it a hold */ },
    };
  }
  return { page, async close() { try { await Promise.race([send("Browser.close"), sleep(1500)]); } catch { /* it is gone already */ } proc.kill(); await sleep(200); try { rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 }); } catch { /* only a folder in the temporary files */ } } };
}
