// The project's name is Endless Battle: on the page, in the documents, and in the name of the single file that is built.
// Written before the rename. Reads the real sources and runs the real build (in memory: nothing is written by a test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { OUTPUT_NAME, buildStandalone } from '../tools/build-standalone.mjs';

const root = resolve(import.meta.dirname, '../..');
const read = (p) => readFile(resolve(root, p), 'utf8');
const OLD = /endless[\s_]*fighting|fighting[\s_]*wallpaper/i; // the earlier name, however it is spaced or cased
const text = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('the page is titled and headed Endless Battle', async () => {
  const html = await read('wallpaper/index.html');
  assert.match(html, /<title>Endless Battle<\/title>/);
  assert.match(html, /<h1>ENDLESS BATTLE<\/h1>/);
  assert.doesNotMatch(html, OLD);
  // what a visitor reads, and what a screen reader is told
  assert.match(text(html), /ENDLESS BATTLE/);
  for (const m of html.matchAll(/(?:aria-label|title|alt|placeholder)="([^"]*)"/g)) assert.doesNotMatch(m[1], OLD);
});

test('nothing a person can read in the app still carries the earlier name', async () => {
  const files = ['wallpaper/index.html', 'wallpaper/style.css'];
  for (const dir of ['wallpaper/js', 'wallpaper/js/engine', 'wallpaper/js/render', 'wallpaper/js/audio', 'wallpaper/js/ui', 'wallpaper/tools'])
    for (const f of await readdir(resolve(root, dir))) if (/\.(m?js)$/.test(f)) files.push(join(dir, f));
  assert.ok(files.length > 30);
  for (const f of files) assert.doesNotMatch(await read(f), OLD, f);
});

test('saved settings and the campaign archive survive the rename: their storage keys are unchanged', async () => {
  // These two names are never shown. Changing them would silently discard every visitor's settings and all-visits record.
  assert.match(await read('wallpaper/js/app.js'), /const key = 'endless-fighting-settings-v1';/);
  assert.match(await read('wallpaper/js/ui/archive.js'), /indexedDB\.open\('endless-fighting-archive-v1',1\)/);
});

test('the documents use the new name and point at the new file', async () => {
  const own = await read('wallpaper/README.md'), top = await read('README.md');
  assert.match(own, /^# Endless Battle\n/);
  assert.match(own, /Open `Endless Battle\.html`/);
  assert.match(top, /\[Endless Battle\]\(wallpaper\/README\.md\)/);
  assert.match(top, /`Endless Battle\.html`/);
  for (const doc of [own, top]) assert.doesNotMatch(doc.replace(/formerly[^.]*\./gi, ''), OLD);
  // the new scenery and its switch are documented
  assert.match(own, /distant/i);
  assert.match(own, /siege/i);
});

test('the build writes one offline file called Endless Battle.html', async () => {
  assert.equal(OUTPUT_NAME, 'Endless Battle.html');
  const built = await buildStandalone();
  assert.equal(built.name, 'Endless Battle.html');
  assert.equal(built.path, resolve(root, 'Endless Battle.html'));
  const html = built.html;
  assert.match(html, /<title>Endless Battle<\/title>/);
  assert.match(html, /<h1>ENDLESS BATTLE<\/h1>/);
  assert.doesNotMatch(text(html), OLD);
  // standalone: styles and code are inside it, and it asks for nothing else
  assert.doesNotMatch(html, /<link\b|<script[^>]*\bsrc=|@import|url\(\s*['"]?(?!data:)/i);
  assert.doesNotMatch(html, /\b(?:src|href)\s*=\s*["']?(?:https?:)?\/\//i);
  assert.equal(built.external, 0);
  assert.match(html, /<style>/); assert.match(html, /<script>/);
  assert.match(html, /MIT License/);
  // the war behind the duel is in the bundle, with its switch
  assert.match(html, /id="warfront"/);
  assert.ok(built.modules > 30);
});

test('the file on disk is this source, built: rebuild after changing anything', async (t) => {
  const built = await buildStandalone();
  if (!existsSync(built.path)) return t.skip(`${OUTPUT_NAME} has not been built: run node wallpaper/tools/build-standalone.mjs`);
  const disk = await readFile(built.path, 'utf8');
  assert.ok(disk === built.html, `${OUTPUT_NAME} is stale: run node wallpaper/tools/build-standalone.mjs`);
});

test('the settings panel offers the distant war as a display switch', async () => {
  const html = await read('wallpaper/index.html');
  const display = html.slice(html.indexOf('<h3>DISPLAY</h3>'));
  assert.match(display, /<label class="check"[^>]*><input id="warfront" type="checkbox">[^<]*(?:armies|war|battle)[^<]*<\/label>/i);
  const app = await read('wallpaper/js/app.js');
  assert.match(app, /warfront: true/, 'on by default');
  assert.match(app, /renderer\.opts\.warfront = state\.warfront/, 'and it reaches the renderer');
});
