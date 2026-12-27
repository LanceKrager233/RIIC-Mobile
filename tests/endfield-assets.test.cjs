// Fast negative cases for the checker. The release gate separately reads the signed APK:
// node tools/check-endfield-package.cjs <apk> --aapt2 <aapt2> --expected-dir <embedded/assets/endfield>
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { crc32, deflateRawSync } = require('node:zlib');
const { checkClient, checkNative, compareFiles, nativeRoutes, readApk } = require('../tools/check-endfield-package.cjs');

const routes = nativeRoutes();
const base = routes.prefix + 'assets/';
const entry = 'assets/index-A.js';
const languages = { 'zh-CN': '终末地', 'zh-TW': '終末地', en: 'Endfield' };
const namespaces = ['AppShell', 'Schedule', 'Manual', 'Roster', 'Skland', 'SklandLoginPanel', 'Settings', 'Docs', 'Changelog', 'EndfieldGameData'];
const worker = name => 'new Worker(new URL("' + base + name + '.worker-A.js",import.meta.url),{type:"module"})';

function bundle() {
  const files = new Map();
  const put = (name, data) => files.set(name, Buffer.from(data));
  put('index.html', '<meta name="viewport" content="width=device-width"><div id="ef-app"></div>' +
    '<script type="module" src="' + base + 'index-A.js"></script><link rel="stylesheet" href="' + base + 'index-A.css">');
  put('assets/index-A.css', '@font-face{src:url("' + base + 'test.woff2")}');
  put('assets/test.woff2', 'wOF2demo');
  put('assets/chart-A.css', '.chart{}');
  put('assets/chart-A.js', 'import{load}from"./index-A.js";' + worker('simulation'));
  for (const name of ['simulation', 'solver']) put('assets/' + name + '.worker-A.js', 'self.onmessage=()=>self.postMessage(1)');
  for (const group of ['game', 'partners']) put('images/' + group + '/item.png', Buffer.from('89504e470d0a1a0a', 'hex'));
  const langMap = [];
  for (const [lang, title] of Object.entries(languages)) {
    const imports = [];
    for (const ns of namespaces) {
      const file = ns + '-' + lang + '.js';
      put('assets/' + file, 'export default {title:"' + title + '"}');
      imports.push(ns + ':()=>import("./' + file + '")');
    }
    put('assets/' + lang + '-A.js', 'export const loaders={' + imports.join(',') + '}');
    langMap.push('"' + lang + '":()=>import("./' + lang + '-A.js")');
  }
  const pages = Object.fromEntries(routes.pages.filter(p => p !== '/skills').map(p => [p, true]));
  put(entry, 'document.getElementById("ef-app");const root={notFoundComponent:null},pages=' + JSON.stringify(pages) +
    ',skills={path:"/skills"};root.addChildren([skills]);export const load={' + langMap.join(',') + '};' +
    'const deps=["assets/chart-A.js","assets/chart-A.css","/images/game/item.png","/images/partners/item.png"];' +
    'import(`./chart-A.js`);' + worker('solver'));
  return files;
}

function edit(files, name, before, after) {
  const data = files.get(name).toString();
  assert(data.includes(before), 'Invalid test mutation');
  files.set(name, Buffer.from(data.replace(before, after)));
}

test('reads the generated route contract and follows Workers, dictionaries, fonts and preload CSS', () => {
  const files = bundle();
  const summary = checkClient(files);
  assert.equal(summary.files, files.size);
  assert.equal(summary.images, 2);
  assert.equal(summary.namespaces, namespaces.length);
  assert.deepEqual(summary.workers, ['simulation', 'solver']);
  assert(summary.routes.includes('/skills') && summary.routes.includes('/mobile'));
});

test('rejects local build paths without printing them and checks quoted URLs containing spaces', () => {
  const drive = 'Q:', folder = 'private-fixture';
  for (const [name, snippet] of [
    ['assets/chart-A.css', `.mask{mask:url("../../${drive}/${folder}/work tree/texture.svg")}`],
    [entry, `const path="${drive}\\\\${folder}\\\\source.ts"`],
    ['assets/solver.worker-A.js', `const path="file:///${folder}/solver.ts"`],
    ['index.html', `<!-- /home/${folder}/source.ts -->`]
  ]) {
    const files = bundle();
    files.set(name, Buffer.concat([files.get(name), Buffer.from(snippet)]));
    assert.throws(() => checkClient(files), error =>
      /Local filesystem path/.test(error.message) && !error.message.includes(folder));
  }
  const files = bundle();
  files.set('assets/chart-A.css', Buffer.from(".mask{mask:url('missing asset.svg')}"));
  assert.throws(() => checkClient(files), /Unresolvable/);
});

test('rejects wrong entry URLs, omitted routes and paths that Android cannot serve', () => {
  for (const url of ['assets/index-A.js', '/assets/index-A.js', '//invalid.example/index-A.js', base + '../index-A.js']) {
    const files = bundle();
    edit(files, 'index.html', base + 'index-A.js', url);
    assert.throws(() => checkClient(files), /Unresolvable index.html/);
  }
  const files = bundle();
  edit(files, entry, 'path:"/skills"', 'path:"/other"');
  assert.throws(() => checkClient(files), /Missing client route \/skills/);
  for (const name of ['assets/main.js.map', 'assets/a..b.js', 'assets/dir/a.js', 'images/game/a.svg', 'assets/' + 'x'.repeat(321) + '.js']) {
    const copy = bundle();
    copy.set(name, Buffer.from('data'));
    assert.throws(() => checkClient(copy), /cannot be served/);
  }
});

test('detects broken lazy dependencies, corrupt artwork and unused worker code', () => {
  for (const name of ['assets/chart-A.js', 'assets/chart-A.css', 'assets/test.woff2', 'images/game/item.png',
    'assets/simulation.worker-A.js', 'assets/solver.worker-A.js', 'assets/Skland-zh-TW.js']) {
    const files = bundle();
    files.delete(name);
    assert.throws(() => checkClient(files), /Unresolvable/);
  }
  const files = bundle();
  files.set('images/game/item.png', Buffer.from('<html>missing</html>'));
  assert.throws(() => checkClient(files), /Invalid asset signature/);
  const disconnected = bundle();
  edit(disconnected, entry, 'import(`./chart-A.js`)', 'void 0');
  assert.throws(() => checkClient(disconnected), /Missing Endfield Worker/);
  const invalid = bundle();
  edit(invalid, entry, 'type:"module"', 'type:"classic"');
  assert.throws(() => checkClient(invalid), /Unresolved module Worker/);
});

test('checks language lookup, dictionary coverage and cross-language mixups', () => {
  const wrong = bundle();
  edit(wrong, entry, '"zh-CN":', '"other":');
  assert.throws(() => checkClient(wrong), /Mismatched language loader/);
  const missing = bundle();
  edit(missing, 'assets/en-A.js', 'Docs:()=>import("./Docs-en.js"),', '');
  assert.throws(() => checkClient(missing), /Missing namespace en\/Docs/);
  const mixed = bundle();
  mixed.set('assets/Docs-en.js', mixed.get('assets/Docs-zh-CN.js'));
  assert.throws(() => checkClient(mixed), /Wrong dictionary language en/);
});

test('checks launcher, DEX routes and complete Android locale rows including multiline placeholders', () => {
  const classes = ['MainActivity', 'EndfieldRoutes', 'EndfieldAssets'].map(name => 'Lautos/riic/lite/' + name + ';');
  const paths = [routes.prefix, ...routes.pages].map(value => String.fromCharCode(value.length) + value + '\0');
  const dex = Buffer.from(classes.concat(paths).join(''));
  const badging = "package: name='autos.riic.lite' versionCode='29' versionName='1.5.8'\nlaunchable-activity: name='autos.riic.lite.MainActivity'";
  const keys = ['app_name', 'game_endfield', 'game_arknights', 'game_hint', 'export_interrupted'];
  const table = 'type string id=07 entryCount=5\n' + keys.map((key, i) =>
    'resource 0x7f07000' + i + ' string/' + key + '\n' +
    '  () "终末地\n%1$s"\n  (zh-rCN) "终末地\n%1$s"\n  (zh-rTW) "終末地\n%1$s"\n  (en) "Endfield %1$s"\n').join('');
  const check = (dump, code = dex) => checkNative(code, routes, badging, dump);
  assert.equal(check(table).nativeStrings, 5);
  assert.throws(() => check(table.replace('(en)', '(fr)')), /Missing native translation/);
  assert.throws(() => check(table.replace('Endfield %1$s', 'Endfield %1$d')), /Format mismatch/);
  assert.throws(() => check(table, Buffer.from(classes.join(''))), /Missing native Endfield path/);
});

test('compares every staged byte and catches extra or missing package entries', () => {
  const directory = path.join(__dirname, '../res/values-en');
  const entries = new Map(fs.readdirSync(directory).map(name => [name, fs.readFileSync(path.join(directory, name))]));
  compareFiles(entries, directory);
  entries.set('unrelated', Buffer.from('stale'));
  assert.throws(() => compareFiles(entries, directory), /Unexpected packaged/);
  entries.delete('unrelated');
  entries.set('strings.xml', Buffer.from('incomplete'));
  assert.throws(() => compareFiles(entries, directory), /differs from/);
});

// Small ZIP32 with one deflated file and stored entries. No filesystem extraction.
function fixtureZip(extra = []) {
  const names = ['AndroidManifest.xml', 'resources.arsc', 'classes.dex', 'assets/mobile.js', 'assets/mobile.css',
    'assets/export.js', 'assets/endfield/index.html', ...extra];
  const records = [], data = [];
  let offset = 0;
  for (const name of names) {
    const bytes = Buffer.from(name + ' content'), method = name.endsWith('.html') ? 8 : 0;
    const packed = method === 8 ? deflateRawSync(bytes) : bytes;
    const local = Buffer.alloc(30), central = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc32(bytes), 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(bytes.length, 22);
    local.writeUInt16LE(name.length, 26);
    central.writeUInt32LE(0x02014b50);
    local.copy(central, 6, 4);
    central.writeUInt32LE(offset, 42);
    data.push(local, Buffer.from(name), packed);
    records.push(central, Buffer.from(name));
    offset += local.length + name.length + packed.length;
  }
  const end = Buffer.alloc(22), directory = Buffer.concat(records);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(names.length, 8);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...data, directory, end]);
}

test('reads stored DEX and deflated assets, rejects corrupt ZIP bytes and duplicate paths', () => {
  const valid = fixtureZip();
  const { entries, dex } = readApk(valid);
  assert.equal(entries.get('index.html').toString(), 'assets/endfield/index.html content');
  assert.equal(dex.toString(), 'classes.dex content');
  assert.throws(() => readApk(valid.subarray(0, -1)), /Invalid APK ZIP end/);
  assert.throws(() => readApk(fixtureZip(['assets/endfield/index.html'])), /Duplicate APK/);
  assert.throws(() => readApk(fixtureZip(['assets\\endfield\\test.js'])), /Noncanonical/);
  assert.throws(() => readApk(fixtureZip(['assets/endfield.js'])), /Stale legacy/);
  valid[valid.indexOf('classes.dex content')] ^= 1;
  assert.throws(() => readApk(valid), /Damaged APK entry/);
});
