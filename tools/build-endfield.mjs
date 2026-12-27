// Compile the actual Endfield client and its module workers, without the SSR/API tree.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import notes from './release-notes.cjs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));
const client = path.join(project, 'endfield');
const candidates = process.argv[3] ? [path.resolve(process.argv[3])] :
  [path.resolve(project, '../..'), path.resolve(project, '../RIIC-Web')];
const web = candidates.find(dir => existsSync(path.join(dir, 'apps/endfield/src/solver.worker.ts')));
if (!web || !process.argv[2]) throw Error('Usage: node tools/build-endfield.mjs <output> [RIIC-Web root with dependencies installed]');
const app = path.join(web, 'apps/endfield');
const outDir = path.resolve(process.argv[2]);
if (existsSync(outDir) && readdirSync(outDir).length) throw Error('Use a new, empty Endfield output directory');
const requireWeb = createRequire(path.join(app, 'package.json'));
const load = name => import(pathToFileURL(requireWeb.resolve(name)).href);
const [{ build, normalizePath }, { default: tailwind }, { default: react }] =
  await Promise.all([load('vite'), load('@tailwindcss/vite'), load('@vitejs/plugin-react-swc')]);
const src = normalizePath(path.join(app, 'src'));
const releaseNotes = notes.history(readFileSync(path.join(project, 'assets/mobile.js'), 'utf8'));
const guard = () => ({
  name: 'riic-mobile-client-only',
  enforce: 'pre',
  load(id) {
    if (id === '\0riic-mobile-history') return 'export default ' + JSON.stringify(releaseNotes);
  },
  resolveId(id, importer) {
    if (id === 'virtual:riic-mobile-history') return '\0riic-mobile-history';
    if (/^@riic\/platform-server(?:\/|$)|^@tanstack\/react-start(?:\/|$)|^node:/.test(id)) {
      throw Error('Server module in Endfield client: ' + id);
    }
    // Resolve UI dependencies from the paired Web checkout even when the repos are siblings.
    // Adapt just the presentation of the existing filters. All catalog, node
    // reconciliation and roster callbacks remain in the shared RosterPage.
    if (id === './SkillFilters' && importer === src + '/components/RosterPage.tsx')
      return normalizePath(path.join(client, 'filters.tsx'));
    if (importer?.startsWith(normalizePath(client) + '/') && /^(?:@riic\/|@base-ui\/|@tanstack\/|@fontsource\/|react(?:-dom)?(?:\/|$)|lucide-react|use-intl|overlayscrollbars\/)/.test(id)) {
      return this.resolve(id, src + '/mobile.tsx', { skipSelf: true });
    }
  },
  moduleParsed(info) {
    if (/\/(?:apps\/arknights|packages\/platform-server|apps\/endfield\/src\/server)\//.test(normalizePath(info.id)))
      throw Error('Forbidden server or cross-game import: ' + info.id);
  }
});
const base = '/.riic-endfield/';
await build({
  configFile: false, envDir: false, root: client, publicDir: false, base,
  logLevel: 'warn', plugins: [guard(), tailwind(), react()],
  resolve: { alias: { '@ef': src, '@endfield': src } },
  css: { postcss: { plugins: [] } },
  define: {
    'import.meta.env.VITE_ARKNIGHTS_ORIGIN': JSON.stringify('https://riic.autos'),
    ...Object.fromEntries(['DSH_VARIANT_BUDGET','DSH_PRUNE_DEPTH','DSH_SIM_BURNIN','DEBUG_CAT','DEBUG_FILL','DEBUG_DFS']
      .map(key => ['process.env.' + key, 'undefined']))
  },
  worker: { format: 'es', plugins: () => [guard()] },
  build: { outDir, emptyOutDir: false, target: 'chrome101', cssTarget: 'chrome101', reportCompressedSize: false,
    chunkSizeWarningLimit: 1800, assetsInlineLimit: 2048, sourcemap: false }
});
const images = path.join(app, 'public/images');
for (const group of ['game', 'partners']) {
  const dir = path.join(images, group);
  mkdirSync(path.join(outDir, 'images'), {recursive:true});
  cpSync(dir, path.join(outDir, 'images', group), {recursive:true, filter: file => {
    if (statSync(file).isDirectory()) return true;
    return /\.(?:png|webp|jpg)$/i.test(file);
  }});
}
const entries = readdirSync(path.join(outDir, 'assets'));
if (!readFileSync(path.join(outDir, 'index.html'), 'utf8').includes(base + 'assets/') ||
    !entries.some(name => name.startsWith('solver.worker-') && name.endsWith('.js'))) {
  throw Error('Endfield entry or solver worker missing');
}
console.log('Endfield mobile built with local solver and ' + entries.length + ' bundled assets.');
