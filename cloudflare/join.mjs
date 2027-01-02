// Joins the site's code and shrinks it, so a browser asks for a few files instead of two dozen. Each one's name has a code made from what's in it. When a
// file changes its name does too, so a browser can keep each for a year and never has to check (see _headers in build.mjs).
// This uses esbuild, the one tool in package.json. Without it, such as in a preview on a computer without npm, the site runs from the separate files, which
// do the same. Those stay in .site/ either way, for a page that was open before the update.
import {createHash} from 'node:crypto';
import {copyFileSync, mkdirSync, readFileSync} from 'node:fs';
import {basename, extname} from 'node:path';

const NAME = '[name]-[hash]', FOLDER = 'built';
// `out` is .site/ with a slash, and `settle` writes config.js. Gives the new names, by the old ones, and the files app.js needs straight away. Null without esbuild.
export async function join(out, settle) {
  let esbuild;
  try { esbuild = await import('esbuild'); } catch { return null; }
  const folder = out + FOLDER + '/', files = {}, common = {outdir: folder, entryNames: NAME, chunkNames: NAME, assetNames: NAME, minify: true, metafile: true, legalComments: 'none', logLevel: 'warning', charset: 'utf8', absWorkingDir: out};
  const named = made => Object.entries(made.metafile.outputs).map(([path, about]) => ({...about, path: '/' + path.replaceAll('\\', '/').replace(/^.*?(?=built\/)/, '')}));
  mkdirSync(folder, {recursive: true});

  for (const o of named(await esbuild.build({...common, entryPoints: ['style.css', 'open.css'], bundle: true, loader: {'.woff2': 'file'}}))) files[o.entryPoint || Object.keys(o.inputs)[0]] = o.path;
  for (const o of named(await esbuild.build({...common, entryPoints: ['theme.js']}))) files['theme.js'] = o.path; // runs by itself, before the page is drawn
  for (const name of ['vendor/supabase.js']) { // small already
    const to = `${basename(name, extname(name))}-${createHash('sha256').update(readFileSync(out + name)).digest('hex').slice(0, 8)}${extname(name)}`;
    copyFileSync(out + name, folder + to);
    files[name] = `/${FOLDER}/${to}`;
  }
  settle(files); // the code has these names in it, so they go in config.js first

  // Files the code asks for while it runs, such as the card lists, are asked for from the top of the site
  const code = named(await esbuild.build({...common, entryPoints: ['app.js'], bundle: true, splitting: true, format: 'esm', define: {'import.meta.url': 'location.origin'}})), made = path => code.find(o => o.path === path);
  const needs = path => made(path).imports.filter(i => i.kind === 'import-statement').map(i => '/' + i.path.replaceAll('\\', '/').replace(/^.*?(?=built\/)/, '')), app = code.find(o => o.entryPoint === 'app.js').path, open = code.find(o => o.entryPoint === 'open.js').path;
  settle({...files, 'open.js': [open, ...needs(open).filter(path => path !== app && !needs(app).includes(path))]}); // for pages.mjs, which has the packs page load its code early
  return {files: {...files, 'app.js': app}, app: needs(app)};
}
