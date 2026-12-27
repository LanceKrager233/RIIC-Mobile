// node tools/check-endfield-types.mjs [--web-root path-to-RIIC-Web]
import assert from 'node:assert/strict';
import { existsSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { endfieldResolution, mobileState } from './endfield-resolution.mjs';

const { values } = parseArgs({ options: { 'web-root': { type: 'string' } } });
const project = realpathSync.native(fileURLToPath(new URL('../', import.meta.url)));
const client = path.join(project, 'endfield');
const given = values['web-root'] ?? process.env.RIIC_WEB_ROOT;
assert(given === undefined || given.trim(), 'The paired Web checkout path cannot be empty');
const candidates = given === undefined ? [path.resolve(project, '../..'), path.resolve(project, '../RIIC-Web')] : [path.resolve(given)];
const checkout = candidates.find(dir => existsSync(path.join(dir, 'apps/endfield/src/result-cache.ts')));
assert(checkout, 'Provide --web-root or RIIC_WEB_ROOT for the paired RIIC-Web checkout');
const web = realpathSync.native(checkout);
const app = realpathSync.native(path.join(web, 'apps/endfield'));
const src = path.join(app, 'src');
const ts = createRequire(path.join(app, 'package.json'))('typescript');

// Start with the shared compiler options. Only the mobile entry points are roots,
// so the Web server's generated router registration cannot replace the phone's.
const base = path.join(web, 'tsconfig.base.json');
const config = ts.readConfigFile(base, ts.sys.readFile);
if (config.error) throw Error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'));
const parsed = ts.parseJsonConfigFileContent({
  ...config.config,
  compilerOptions: {
    ...config.config.compilerOptions,
    strict: true, noEmit: true, incremental: false, allowJs: true, checkJs: false,
    paths: { '@ef/*': [path.join(src, '*')], '@endfield/*': [path.join(src, '*')] }
  },
  // A separate Web worktree need not contain the Android directory.
  files: ts.sys.readDirectory(client, ['.ts', '.tsx'], ['node_modules'], ['**/*'])
}, ts.sys, web, {}, base);

const host = ts.createCompilerHost(parsed.options);
host.getCurrentDirectory = () => web;
const read = host.readFile.bind(host);
const state = path.resolve(src, 'state.tsx');
host.readFile = file => {
  const source = read(file);
  return source !== undefined && path.resolve(file) === state ? mobileState(source) : source;
};
const cache = ts.createModuleResolutionCache(web, host.getCanonicalFileName, parsed.options);
const resolveMobile = endfieldResolution(client, src);
let scopedStorage = false;
host.resolveModuleNameLiterals = (imports, importer, ref, options) => imports.map(({ text }) => {
  const target = resolveMobile(text, importer);
  if (text === 'riic-mobile-workspace-storage' && target?.file) scopedStorage = true;
  return ts.resolveModuleName(target?.file ?? text, target?.from ?? importer, options, host, cache, ref);
});
const program = ts.createProgram({
  rootNames: parsed.fileNames, options: parsed.options, host, configFileParsingDiagnostics: parsed.errors
});
const diagnostics = ts.getPreEmitDiagnostics(program);
if (diagnostics.length) {
  process.stderr.write(ts.formatDiagnostics(diagnostics, host));
  process.exitCode = 1;
} else {
  assert(scopedStorage, 'The paired Endfield state did not load the mobile storage adapter');
  const sources = program.getSourceFiles().map(file => path.relative(web, file.fileName).split(path.sep).join('/'));
  const paired = sources.filter(file => file.startsWith('apps/endfield/src/'));
  const forbidden = sources.filter(file => /^(apps\/arknights\/|packages\/platform-server\/|apps\/endfield\/src\/(routeTree\.gen\.ts|router\.tsx|routes\/(__root\.tsx|api\.)|server\/))/.test(file));
  assert.equal(forbidden.length, 0, 'Unexpected server or cross-game sources: ' + forbidden.join(', '));
  assert(program.getSourceFile(path.join(client, 'app.tsx')) && paired.includes('apps/endfield/src/routes/index.tsx'),
    'Expected both the phone entry and the paired Endfield client');
  console.log('TypeScript ' + ts.version + ' checked ' + parsed.fileNames.length +
    ' mobile files and ' + paired.length + ' paired Endfield files.');
}
