// Look at the built game without a screen. Usage: node township/tools/shots.mjs <out folder> <save.json | - | title> [WxH[@scale][t]] 'name: js' ...
// The page's own loop is off (?still); in the js, G is the game and run(seconds) plays it. "t" after the size makes it a touch screen.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { launch } from "./browser.mjs";
import { OUTPUT } from "./build.mjs";

const [dir, save, ...rest] = process.argv.slice(2), size = /^(\d+)x(\d+)(?:@([\d.]+))?(t?)$/.exec(rest[0] ?? "") ? rest.shift() : "1280x720", [, w, h, scale, touch] = /^(\d+)x(\d+)(?:@([\d.]+))?(t?)$/.exec(size);
const b = await launch({ width: +w, height: +h }); let bad = 0;
try {
  const p = await b.page({ w: +w, h: +h, scale: +(scale ?? 1), touch: !!touch }); await p.goto(`${pathToFileURL(process.env.PAGE ?? OUTPUT)}?still`, "!!window.township");
  await p.evaluate(`window.G = township; G.touch = ${!!touch}; window.run = (s, dt = 0.05) => { for (let t = 0; t < s; t += dt) G.step(dt); }; window.pics = () => { for (let i = 0; i < 40; i++) { const n = document.querySelectorAll('img[src^="data:image/gif"]').length; if (!n && i) break; G.develop(400); G.refresh(); G.step(0.01); } }; 0`);
  if (save === "-") await p.evaluate(`G.begin("fernvale", "Fernvale", "Alder"); run(0.4)`); else if (save !== "title") await p.evaluate(`G.transfer = ${JSON.stringify(readFileSync(save, "utf8"))}; G.importSave(); G.notes = []; run(0.4)`);
  for (const s of rest) { const i = s.indexOf(":"), name = s.slice(0, i), r = await p.evaluate(`(async () => { ${s.slice(i + 1)}; pics(); run(0.1); await new Promise((r) => setTimeout(r, 350)); return document.querySelector("#view") ? null : "gone"; })()`); await p.shot(join(dir, `${name}.png`)); if (r) console.log(name, r); }
  if (p.log.errors.length) { bad = 1; console.log(p.log.errors.slice(0, 6).join("\n")); }
} catch (e) { bad = 1; console.error(e.message); } finally { await b.close(); }
process.exitCode = bad;
