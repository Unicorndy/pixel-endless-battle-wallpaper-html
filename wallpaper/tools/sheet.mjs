#!/usr/bin/env node
// Developer preview: every rig costume in a few poses, as one PNG.  node wallpaper/tools/sheet.mjs [out.png] [zoom]
// (Uses the repo's own PNG writer from tools/lib; nothing here is loaded by the wallpaper itself.)

import { writeFileSync } from "node:fs";
import { createFrame, composite, painterFor, READY, hex } from "../../src/core/index.js";
import { encodePNG } from "../../tools/lib/png.mjs";
import { costume, COSTUME_IDS } from "../js/render/costumes.js";
import { drawRig } from "../js/render/costume.js";
import { createScratch, clearScratch, blit } from "../js/render/sprite.js";

const out = process.argv[2] ?? "/tmp/efw-sheet.png", zoom = +(process.argv[3] ?? 3), only = process.argv[4]?.split(",");
const ids = only ?? COSTUME_IDS;
const POSES = [
  { ...READY, weapon: "sword", fx: 12, fy: -21, sa: -0.85 },
  { ...READY, x: 0, crouch: 4, lean: -4, fx: -7, fy: -35, sa: -2.65, bx: 9, by: -25, armsFront: true, ffx: 9, fbx: -8, weapon: "greatsword", two: true },
  { ...READY, crouch: 4, lean: 6, fx: 19, fy: -22, bx: -6, by: -24, ffx: 13, fbx: -10, toeB: true },
  { turn: 1, crouch: 2, lean: 2, fx: -13, fy: -38, bx: 12, by: -17, ffx: -3, ffy: -7, fbx: 5 },
];
const CW = 62, CH = 70, cols = POSES.length, W = cols * CW, H = ids.length * CH;
const frame = createFrame(W, H), scratch = createScratch();
ids.forEach((id, r) => {
  POSES.forEach((pose, c) => {
    clearScratch(scratch);
    drawRig(scratch, costume(id), pose, { t: 0.4 + c, sway: c === 2 ? 0.8 : 0 });
    blit(frame, scratch, c * CW + 26, r * CH + 62, { flip: false });
  });
  painterFor(frame).place(0, 0).text(id.toUpperCase(), 2, r * CH + 2, hex("#ffffff"), { font: "mini" });
});
const bg = new Uint32Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) bg[y * W + x] = hex(((x / CW) | 0) + ((y / CH) | 0) & 1 ? "#4a5a6a" : "#3e4c5a");
const small = composite(frame, new Uint8ClampedArray(W * H * 4), bg);
const big = new Uint8ClampedArray(W * zoom * H * zoom * 4);
for (let y = 0; y < H * zoom; y++)
  for (let x = 0; x < W * zoom; x++) {
    const s = (((y / zoom) | 0) * W + ((x / zoom) | 0)) * 4, d = (y * W * zoom + x) * 4;
    big[d] = small[s]; big[d + 1] = small[s + 1]; big[d + 2] = small[s + 2]; big[d + 3] = 255;
  }
writeFileSync(out, encodePNG(W * zoom, H * zoom, big));
console.log(out, W * zoom, "x", H * zoom);
