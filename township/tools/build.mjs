// Bundles the game into one offline page at the repository root. Run: node township/tools/build.mjs
// With --example <out.html> it also loads the example pack (js/packs/example) and writes there instead.
import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = resolve(import.meta.dirname, ".."), root = resolve(here, ".."), load = (p) => readFile(resolve(root, p), "utf8");
export const OUTPUT = resolve(root, "Endless Township.html");

const withExample = { name: "example", setup(b) { b.onLoad({ filter: /packs[\\/]index\.js$/ }, async (a) => ({ contents: (await readFile(a.path, "utf8")).replace("PACKS = [base]", "PACKS = [base, example]").replace("// import { example }", "import { example }"), loader: "js" })); } };

/** The page as text; nothing is written. */
export async function buildPage({ minify = true, example = false } = {}) {
  const html = await load("township/index.html"), css = await load("township/style.css"), legal = `Contains pixelfx.\n${await load("src/LICENSE")}\n${await load("NOTICE.md")}`.replace(/--/g, "- -");
  const out = await build({ entryPoints: [resolve(here, "js/app.js")], bundle: true, write: false, format: "iife", platform: "browser", target: ["es2022"], minify, metafile: true, legalComments: "inline", plugins: example ? [withExample] : [] });
  const outside = Object.values(out.metafile.outputs).flatMap((o) => o.imports).filter((i) => i.external); if (outside.length) throw new Error(`These imports would be fetched: ${JSON.stringify(outside)}`);
  const script = out.outputFiles[0].text.replace(/<\/script/gi, "<\\/script"), link = '<link rel="stylesheet" href="./style.css">', entry = '<script type="module" src="./js/app.js"></script>'; for (const t of [link, entry]) if (!html.includes(t)) throw new Error(`index.html no longer holds ${t}`);
  return html.replace("<html", () => `<!--\n${legal}\n-->\n<html`).replace(link, () => `<style>\n${css}</style>`).replace(entry, () => `<script>\n${script}</script>`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const i = process.argv.indexOf("--example"), to = i > 0 ? resolve(process.argv[i + 1] ?? "township-example.html") : OUTPUT, page = await buildPage({ example: i > 0 }); await writeFile(to, page); console.log(`Wrote ${to}: ${(Buffer.byteLength(page) / 1024).toFixed(0)} KB`); }
