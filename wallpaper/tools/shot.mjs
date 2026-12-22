#!/usr/bin/env node
// Headless screenshots of the running wallpaper, for looking at it without a browser.
//   node wallpaper/tools/shot.mjs out.png [--seed 7] [--t 20] [--speed 1] [--w 384] [--h 216] [--zoom 2] [--frames 1] [--every 0.5]
//        [--biome meadow] [--season 1] [--time 0.5] [--weather rain] [--hero wizard,knight] [--horde orc] [--debug]
//        [--nohud] [--nowar (leave out the distant armies)]
// With --frames n it lays n pictures out in a strip, `every` seconds apart. Uses the repo's PNG writer (tools/lib/png.mjs).

import { writeFileSync } from "node:fs";
import { encodePNG } from "../../tools/lib/png.mjs";
import { World } from "../js/engine/world.js";
import { Renderer } from "../js/render/renderer.js";

const args = process.argv.slice(2), out = args.find((a) => !a.startsWith("--")) ?? "/tmp/efw-shot.png";
const opt = (name, d) => { const i = args.indexOf("--" + name); return i < 0 ? d : args[i + 1]; };
const num = (name, d) => +opt(name, d);
const w = num("w", 320), h = num("h", 180), zoom = num("zoom", 2), frames = num("frames", 1), every = num("every", 0.5), cols = num("cols", Math.min(frames, 3));
const settings = { speed: num("speed", 1), weatherMode: opt("weather", "auto"), weatherEvery: num("weatherEvery", 60), dayLength: num("dayLength", 360), timeMode: opt("timeMode", "cycle") };
const world = new World({ seed: num("seed", 7), w, h, settings, biome: opt("biome", undefined), season: opt("season", undefined) === undefined ? undefined : num("season", 0), time: opt("time", undefined) === undefined ? undefined : num("time", 0.4), first: { hero: opt("hero", "").split(",").filter(Boolean), horde: opt("horde", "").split(",").filter(Boolean) } });
const renderer = new Renderer(world, { debug: args.includes("--debug"), hud: !args.includes("--nohud"), warfront: !args.includes("--nowar") });
// the distant war belongs to the renderer and only moves when it is given time: give it the same time as the world
const run = (secs) => { for (let i = 0; i < Math.round(secs * 60); i++) { world.advance(1 / 60); if (renderer.opts.warfront) renderer.warfront.update(1 / 60, world); } };
run(num("t", 12));
const M = renderer.margin, rows = Math.ceil(frames / cols), W = cols * w, H = rows * h, big = new Uint8ClampedArray(W * zoom * H * zoom * 4);
let ms = 0;
for (let n = 0; n < frames; n++) {
  if (n) run(every);
  const t0 = performance.now();
  renderer.render(1 / 60);
  const pic = renderer.render(1 / 60);
  ms += (performance.now() - t0) / 2;
  const [sx, sy] = world.shakeOffset, ox = (n % cols) * w, oy = Math.floor(n / cols) * h;
  for (let y = 0; y < h * zoom; y++)
    for (let x = 0; x < w * zoom; x++) {
      const s = ((((y / zoom) | 0) + M + sy) * pic.w + ((x / zoom) | 0) + M + sx) * 4, d = ((oy * zoom + y) * W * zoom + ox * zoom + x) * 4;
      big[d] = pic.rgba[s]; big[d + 1] = pic.rgba[s + 1]; big[d + 2] = pic.rgba[s + 2]; big[d + 3] = 255;
    }
}
writeFileSync(out, encodePNG(W * zoom, H * zoom, big));
const c = world.census();
console.log(`${out}  ${W * zoom}x${H * zoom}  render ${(ms / frames).toFixed(1)} ms/frame  ${world.scene.biome}/${world.env.seasonName}/${world.env.weather} t=${world.env.time.toFixed(2)}  ${world.fighters.hero?.cls.name ?? "-"} vs ${world.fighters.horde?.cls.name ?? "-"}  particles ${c.particles} bits ${c.bits} fx ${c.fx}`);
