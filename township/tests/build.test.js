// The page: one file, nothing fetched, licences kept.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPage } from "../tools/build.mjs";

test("the game builds into one page that needs nothing else", async () => {
  const page = await buildPage(); assert.match(page, /^<!DOCTYPE html>/i); assert.match(page, /<title>Endless Township<\/title>/); assert.match(page, /Contains pixelfx/); assert.match(page, /MIT|Permission is hereby granted/);
  assert.ok(!/<script[^>]+src=/.test(page)); assert.ok(!/<link[^>]+href=/.test(page)); assert.ok(!/PatchPixel/.test(page.replace(/<!--[\s\S]*?-->/, "")), "a font that may not be shipped"); assert.ok(Buffer.byteLength(page) < 3.5e6 /* 1.5 MB of it is the painted portraits */);
});
