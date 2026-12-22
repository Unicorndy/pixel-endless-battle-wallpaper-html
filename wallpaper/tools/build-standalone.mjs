// Produce a single offline HTML; run from repository root: node wallpaper/tools/build-standalone.mjs
// The build itself is buildStandalone(), which writes nothing: the tests call it to check what would be written, and
// that the file on disk is this source, built.
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The one file a visitor opens. */
export const OUTPUT_NAME = 'Endless Battle.html';
const root = resolve(import.meta.dirname, '../..');
const load = async p => readFile(resolve(root, p), 'utf8');

/** Bundle the wallpaper into one page. Returns { name, path, html, modules, external } and touches nothing on disk. */
export async function buildStandalone() {
  const html = await load('wallpaper/index.html');
  const css = await load('wallpaper/style.css');
  const license = await load('src/LICENSE');
  const notice = await load('NOTICE.md');
  const result = await build({ entryPoints: [resolve(root, 'wallpaper/js/app.js')], bundle: true, write: false, format: 'iife', platform: 'browser', target: ['es2020'], minify: true, metafile: true, legalComments: 'inline' });
  const external = Object.values(result.metafile.outputs).flatMap(x => x.imports).filter(x => x.external);
  if (external.length) throw new Error(`External imports are not allowed: ${JSON.stringify(external)}`);
  const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const safeCss = css.replace(/<\/style/gi, '<\\/style');
  const legal = `PixelFX license and notices:\n${license}\n${notice}`.replace(/--/g, '- -');
  const link = '<link rel="stylesheet" href="./style.css">';
  const entry = '<script type="module" src="./js/app.js"></script>';
  if (!html.includes(link) || !html.includes(entry)) throw new Error('HTML entry tags changed; cannot safely inline');
  // replacer functions, not strings: bundled code may contain "$'" or "$&", which String.replace would expand
  const output = html.replace(link, () => `<style>\n${safeCss}\n</style>`).replace(entry, () => `<script>\n${script}\n</script>`).replace('<!doctype html>', () => `<!doctype html>\n<!--\n${legal}\n-->`);
  if (output.includes(entry) || output.includes(link) || !output.includes(script)) throw new Error('Inlining failed: the output still refers to external files');
  return { name: OUTPUT_NAME, path: resolve(root, OUTPUT_NAME), html: output, modules: Object.keys(result.metafile.inputs).length, external: external.length };
}

// run as a script (not imported): write the file
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const built = await buildStandalone();
  await writeFile(built.path, built.html, 'utf8');
  console.log(`Wrote ${built.path}, ${Buffer.byteLength(built.html)} bytes, ${built.modules} bundled modules, 0 external imports`);
}
