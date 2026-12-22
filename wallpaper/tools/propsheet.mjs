#!/usr/bin/env node
// Developer preview: every prop kind, whole / damaged / wrecked, in a few seasons.  node wallpaper/tools/propsheet.mjs [out.png] [zoom]
import { writeFileSync } from "node:fs";
import { createFrame, composite, painterFor, hex } from "../../src/core/index.js";
import { encodePNG } from "../../tools/lib/png.mjs";
import { propSprite, PROP_ART_KINDS } from "../js/render/propart.js";
import { blitSway } from "../js/render/sprite.js";

const out = process.argv[2] ?? "/tmp/efw-props.png", zoom = +(process.argv[3] ?? 3);
const LOOKS = [{ season: "summer", stone: "grey" }, { season: "autumn", stone: "sand" }, { season: "winter", stone: "basalt", snow: true }, { season: "spring", stone: "moss", glow: "#4fe0c8" }];
const CW = 44, CH = 62, perRow = 12, W = perRow * CW, rowsN = Math.ceil(PROP_ART_KINDS.length * 2 / perRow) , H = rowsN * CH * 2;
const frame = createFrame(W, H);
let i = 0;
for (const kind of PROP_ART_KINDS) {
  for (let v = 0; v < 4; v++) {
    const col = i % perRow, row = (i / perRow) | 0;
    const sp = propSprite(kind, v + 1, LOOKS[v], v === 3 ? 0 : v === 2 ? 0 : v);
    blitSway(frame, sp, col * CW + 22, row * CH + 56);
    if (v === 0) painterFor(frame).place(0, 0).text(kind.toUpperCase().slice(0, 9), col * CW + 1, row * CH + 1, hex("#ffffff"), { font: "mini" });
    i++;
  }
  for (const st of [1, 2]) {
    const col = i % perRow, row = (i / perRow) | 0;
    blitSway(frame, propSprite(kind, 1, LOOKS[0], st), col * CW + 22, row * CH + 56);
    i++;
  }
}
const bg = new Uint32Array(W * H).fill(hex("#55667a"));
const small = composite(frame, new Uint8ClampedArray(W * H * 4), bg), big = new Uint8ClampedArray(W * zoom * H * zoom * 4);
for (let y = 0; y < H * zoom; y++) for (let x = 0; x < W * zoom; x++) { const s = (((y / zoom) | 0) * W + ((x / zoom) | 0)) * 4, d = (y * W * zoom + x) * 4; big[d] = small[s]; big[d + 1] = small[s + 1]; big[d + 2] = small[s + 2]; big[d + 3] = 255; }
writeFileSync(out, encodePNG(W * zoom, H * zoom, big));
console.log(out, W * zoom, "x", H * zoom);
