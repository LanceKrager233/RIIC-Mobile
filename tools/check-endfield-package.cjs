// node tools/check-endfield-package.cjs <signed.apk> [--aapt2 path] [--expected-dir assets/endfield]
// Read the signed candidate in memory. No archive paths are extracted and no packaged JS runs.
'use strict';
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { crc32, inflateRawSync } = require('node:zlib');

const root = path.resolve(__dirname, '..');
const unpackedLimit = 48 * 1024 * 1024;
const utf8 = new TextDecoder('utf-8', { fatal: true });
const sha256 = data => createHash('sha256').update(data).digest('hex');
const game = { 'zh-CN': '终末地', 'zh-TW': '終末地', en: 'Endfield' };
const languages = Object.keys(game);

function nativeRoutes() {
  const source = fs.readFileSync(path.join(root, 'src/autos/riic/lite/EndfieldRoutes.java'), 'utf8');
  const pages = [...source.matchAll(/\bcase\s+"(\/[^"]*)"\s*:/g)].map(m => m[1]);
  const prefix = source.match(/\bPREFIX\s*=\s*"([^"]+)"/)?.[1];
  const patterns = new Map([...source.matchAll(/\b(BUNDLE|IMAGE)\s*=\s*Pattern\.compile\(("(?:[^"\\]|\\.)+")\)/g)]
    .map(([, key, expr]) => [key, new RegExp('^(?:' + JSON.parse(expr) + ')$')]));
  const length = Number(source.match(/\bpath\.length\(\)\s*>\s*(\d+)/)?.[1]);
  assert(prefix && pages.includes('/') && patterns.size === 2 && length, 'Cannot read EndfieldRoutes.java');
  return { pages, prefix, length, bundle: patterns.get('BUNDLE'), image: patterns.get('IMAGE') };
}

// APKs from jar + zipalign use single-disk ZIP32. Read sizes from the central
// directory because deflated files may use trailing data descriptors.
function readApk(bytes, prefix = 'assets/endfield/') {
  const end = bytes.lastIndexOf(Buffer.from('PK\x05\x06'));
  assert(end >= 0 && end + 22 <= bytes.length &&
    end + 22 + bytes.readUInt16LE(end + 20) === bytes.length, 'Invalid APK ZIP end');
  const count = bytes.readUInt16LE(end + 10);
  const start = bytes.readUInt32LE(end + 16);
  assert(bytes.readUInt32LE(end + 4) === 0 && bytes.readUInt16LE(end + 8) === count &&
    start + bytes.readUInt32LE(end + 12) === end, 'Invalid APK central directory');
  const names = new Set(), entries = new Map();
  let cursor = start, size = 0, dex;
  for (let i = 0; i < count; i++) {
    assert(cursor + 46 <= end && bytes.readUInt32LE(cursor) === 0x02014b50, 'Invalid ZIP record');
    const header = cursor;
    const nameSize = bytes.readUInt16LE(header + 28);
    cursor += 46 + nameSize + bytes.readUInt16LE(header + 30) + bytes.readUInt16LE(header + 32);
    assert(cursor <= end, 'Truncated ZIP record');
    const name = utf8.decode(bytes.subarray(header + 46, header + 46 + nameSize));
    assert(name && !/[\\\x00-\x1f]|^\/|\/\/|(?:^|\/)\.{1,2}(?:\/|$)/.test(name), 'Noncanonical APK path');
    assert(!names.has(name), 'Duplicate APK entry ' + name);
    names.add(name);
    if (name.endsWith('/') || !(name.startsWith(prefix) || name === 'classes.dex')) continue;
    const method = bytes.readUInt16LE(header + 10), crc = bytes.readUInt32LE(header + 16);
    const packed = bytes.readUInt32LE(header + 20), length = bytes.readUInt32LE(header + 24);
    const local = bytes.readUInt32LE(header + 42);
    size += length;
    assert(length && size <= unpackedLimit, 'Empty or oversized package asset ' + name);
    assert(local + 30 <= start && bytes.readUInt32LE(local) === 0x04034b50 &&
      bytes.readUInt16LE(local + 8) === method && !(bytes.readUInt16LE(header + 8) & 1) &&
      bytes.readUInt16LE(local + 6) === bytes.readUInt16LE(header + 8) &&
      (method === 0 || method === 8), 'Unsupported APK entry ' + name);
    const nameEnd = local + 30 + bytes.readUInt16LE(local + 26);
    const data = nameEnd + bytes.readUInt16LE(local + 28);
    assert(data + packed <= start && utf8.decode(bytes.subarray(local + 30, nameEnd)) === name,
      'Mismatched APK entry ' + name);
    const payload = bytes.subarray(data, data + packed);
    const file = method === 0 ? payload : inflateRawSync(payload, { maxOutputLength: length });
    assert(file.length === length && crc32(file) === crc, 'Damaged APK entry ' + name);
    if (name === 'classes.dex') dex = file;
    else entries.set(name.slice(prefix.length), file);
  }
  assert(cursor === end && dex, 'Incomplete APK directory or missing classes.dex');
  for (const file of ['AndroidManifest.xml', 'resources.arsc', 'assets/export.js', 'assets/mobile.js', 'assets/mobile.css'])
    assert(names.has(file), 'Missing APK entry ' + file);
  assert(!names.has('assets/endfield.js'), 'Stale legacy Endfield overlay');
  return { entries, dex };
}

function compareFiles(entries, directory) {
  const remaining = new Set(entries.keys());
  for (const item of fs.readdirSync(directory, { recursive: true, withFileTypes: true })) {
    if (item.isDirectory()) continue;
    const file = path.join(item.parentPath, item.name);
    const name = path.relative(directory, file).split(path.sep).join('/');
    assert(item.isFile() && remaining.delete(name) && entries.get(name).equals(fs.readFileSync(file)),
      'Packaged asset differs from the generated client: ' + name);
  }
  assert(!remaining.size, 'Unexpected packaged asset ' + remaining.values().next().value);
}

function checkNative(dex, routes, badging, dump) {
  const version = badging.match(/package: name='autos\.riic\.lite' versionCode='(\d+)' versionName='([^']+)'/);
  assert(version && Number(version[1]) >= 29 &&
    badging.includes("launchable-activity: name='autos.riic.lite.MainActivity'"), 'Invalid RIIC launcher or native version');
  for (const name of ['MainActivity', 'EndfieldAssets', 'EndfieldRoutes']) {
    assert(dex.includes('Lautos/riic/lite/' + name + ';'), 'Missing native class ' + name);
  }
  for (const value of [routes.prefix, ...routes.pages]) {
    // ASCII path constants in DEX string_data_item have a single-byte length.
    assert(value.length < 128 && dex.includes(String.fromCharCode(value.length) + value + '\0'),
      'Missing native Endfield path ' + value);
  }
  const strings = new Set();
  const formats = value => (value.match(/%(?:\d+\$)?[sd]/g) || []).sort();
  for (const row of dump.split(/^\s*resource 0x[\da-f]+ /mi)) {
    const key = row.match(/^string\/(\w+)/)?.[1];
    if (!key) continue;
    const values = new Map([...row.matchAll(/^[ \t]+\(([^)]*)\) "([\s\S]*?)"\r?$/gm)]
      .map(([, locale, value]) => [locale, value]));
    for (const locale of ['', 'zh-rCN', 'zh-rTW', 'en']) {
      assert(values.get(locale)?.trim(), 'Missing native translation ' + key + ' (' + locale + ')');
      assert.deepEqual(formats(values.get(locale)), formats(values.get('')), 'Format mismatch ' + key + ' (' + locale + ')');
    }
    assert.equal(values.get(''), values.get('zh-rCN'), 'Simplified Chinese fallback mismatch ' + key);
    if (key === 'game_endfield') {
      for (const locale of languages)
        assert(values.get(locale.replace('zh-', 'zh-r')).includes(game[locale]), 'Wrong native language ' + locale);
    }
    strings.add(key);
  }
  for (const key of ['app_name', 'game_endfield', 'game_arknights', 'game_hint', 'export_interrupted'])
    assert(strings.has(key), 'Missing native string ' + key);
  assert.equal(strings.size, Number(dump.match(/\btype string\b.*entryCount=(\d+)/)?.[1]), 'Incomplete native string table');
  return { version: version[2], versionCode: Number(version[1]), nativeStrings: strings.size };
}

function checkClient(entries, routes = nativeRoutes()) {
  const pending = new Set(), modules = new Map(), workers = new Set();
  const text = name => {
    const data = entries.get(name);
    assert(data?.length, 'Missing Endfield file ' + name);
    const value = utf8.decode(data);
    // Vite may leave an unresolved build path inside a quoted CSS URL. Never
    // include the matched path in the error output.
    assert(!/(?:^|[\s"'\x60(=/])(?:[a-z]:[\\/]|file:\/\/|\/(?:Users|home)\/[^/\s]+\/)/i.test(value),
      'Local filesystem path in ' + name);
    assert(value.trim() && (name === 'index.html' || !/^\s*</.test(value)), 'Invalid client text ' + name);
    return value;
  };
  const signatures = {
    png: '89504e470d0a1a0a', jpg: 'ffd8ff', webp: '52494646', woff: '774f4646',
    woff2: '774f4632', otf: '4f54544f', ttf: '00010000'
  };
  for (const [name, bytes] of entries) {
    if (name === 'index.html') continue;
    const url = routes.image.test(name) ? '/' + name : routes.bundle.test(name) ? routes.prefix + name : '';
    assert(url && !url.includes('..') && url.length <= routes.length && bytes.length,
      'Asset cannot be served by EndfieldRoutes: ' + name);
    const ext = path.extname(name).slice(1);
    if (ext === 'js' || ext === 'css') continue;
    const magic = signatures[ext];
    assert(magic && bytes.subarray(0, magic.length / 2).toString('hex') === magic &&
      (ext !== 'webp' || bytes.toString('ascii', 8, 12) === 'WEBP'), 'Invalid asset signature ' + name);
  }
  function reference(spec, from, kind, preload = false) {
    let name = '';
    if (spec.startsWith('/images/')) name = spec.slice(1);
    else if (spec.startsWith(routes.prefix)) name = spec.slice(routes.prefix.length);
    else if (from !== 'index.html' && spec.startsWith('./')) name = 'assets/' + spec.slice(2);
    assert(name && entries.has(name) && (spec.startsWith('/images/') ? routes.image : routes.bundle).test(name) &&
      (!kind || name.endsWith(kind)), 'Unresolvable ' + from + ' reference ' + spec);
    if (!preload) pending.add(name);
    return name;
  }

  const html = text('index.html');
  assert(/\bid=["']ef-app["']/.test(html) && /width=device-width/.test(html), 'Missing Endfield mount or mobile viewport');
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
  assert(scripts.length === 1 && !scripts[0][2].trim() && /\btype=["']module["']/.test(scripts[0][1]),
    'Expected one external module entry');
  const main = reference(scripts[0][1].match(/\bsrc=["']([^"']+)["']/)?.[1] || '', 'index.html', '.js');
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    const href = tag.match(/\bhref=["']([^"']+)["']/)?.[1] || '';
    reference(href, 'index.html', /\brel=["']stylesheet["']/.test(tag) ? '.css' : '.js');
  }
  assert([...pending].some(n => n.endsWith('.css')), 'Missing entry stylesheet');
  const source = text(main);
  assert(/\bgetElementById\(["'`]ef-app["'`]\)/.test(source), 'Main module does not mount the Endfield client');
  // Limit this to the router construction. Dictionaries also contain route keys.
  const router = source.slice(source.lastIndexOf('notFoundComponent:'), source.lastIndexOf('.addChildren('));
  const paths = new Set([...router.matchAll(/(?:[{,]\s*["'`](\/[\w/-]*)["'`]\s*:|[{,]\s*path\s*:\s*["'`](\/[\w/-]*)["'`])/g)]
    .map(m => m[1] || m[2]));
  for (const route of routes.pages) assert(paths.has(route), 'Missing client route ' + route);

  // Follow Vite's literal imports, preload map, module Workers, artwork and CSS URLs.
  // The set iterator also visits dependencies added during the walk.
  for (const name of pending) {
    if (name.endsWith('.css')) {
      const css = text(name);
      assert(!/@import\b/.test(css), 'Unbundled CSS import in ' + name);
      for (const [, double, single, bare] of css.matchAll(/\burl\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]+))\s*\)/gi)) {
        const target = double ?? single ?? bare;
        if (!/^(?:data:|#)/i.test(target)) reference(target, name);
      }
    }
    if (!name.endsWith('.js')) continue;
    const js = text(name);
    const imports = [];
    for (const [, , spec] of js.matchAll(/\bimport\s*\(\s*(["'`])([^"'`\r\n]+)\1\s*\)/g)) {
      imports.push(reference(spec, name, '.js'));
    }
    assert.equal(imports.length, (js.match(/\bimport\s*\(/g) || []).length, 'Nonliteral import in ' + name);
    modules.set(name, imports);
    for (const [, , spec] of js.matchAll(/(?:\}\s*from\s*|(?:^|;)\s*import\s*(?:[\w$* ]+\s+from\s*)?)(["'])([^"'\r\n]+)\1/g))
      reference(spec, name, '.js');
    for (const [, , spec] of js.matchAll(/(["'`])(\/images\/[^"'`\r\n]+|assets\/[\w.-]+\.(?:css|js))\1/g)) {
      if (spec.startsWith('assets/')) reference(routes.prefix + spec, name, null, spec.endsWith('.js'));
      else reference(spec, name);
    }
    let count = 0;
    for (const [, , spec] of js.matchAll(/\bnew\s+Worker\(\s*new URL\(\s*(["'`])([^"'`]+)\1\s*,[^)]*import\.meta\.url\)\s*,\s*\{\s*type:\s*["'`]module["'`]/g)) {
      const worker = reference(spec, name, '.js');
      const kind = worker.match(/^assets\/(solver|simulation)\.worker-[\w-]+\.js$/)?.[1];
      const code = text(worker);
      assert(kind && /\bonmessage\b/.test(code) && /\bpostMessage\b/.test(code), 'Invalid Worker ' + worker);
      workers.add(kind);
      count++;
    }
    assert.equal(count, (js.match(/\bnew\s+Worker\(/g) || []).length, 'Unresolved module Worker in ' + name);
  }
  assert.deepEqual([...workers].sort(), ['simulation', 'solver'], 'Missing Endfield Worker');
  const images = [...pending].filter(n => n.startsWith('images/'));
  assert(images.some(n => n.startsWith('images/game/')) && images.some(n => n.startsWith('images/partners/')),
    'No local game or partner artwork');
  assert([...pending].some(n => /\.(woff2?|otf|ttf)$/.test(n)), 'No bundled font references');

  const loaded = new Map([...source.matchAll(/[,{]["']?(zh-CN|zh-TW|en)["']?\s*:\s*\(\)\s*=>\s*[^,]{0,90}?\bimport\(\s*(["'`])([^"'`]+)\2/g)]
    .map(([, locale, , spec]) => [locale, reference(spec, main, '.js')]));
  let namespaces;
  for (const lang of languages) {
    const indexes = modules.get(main).filter(n => n.startsWith('assets/' + lang + '-'));
    assert.equal(indexes.length, 1, 'Missing or duplicate language loader ' + lang);
    const index = indexes[0];
    assert.equal(loaded.get(lang), index, 'Mismatched language loader ' + lang);
    assert(/\bloaders\b/.test(text(index)), 'Missing language exports ' + lang);
    const names = modules.get(index).map(n => path.basename(n).split('-')[0]).sort();
    const keys = [...text(index).matchAll(/[{,](\w+):\(\)=>/g)].map(m => m[1]).sort();
    assert.deepEqual(keys, names, 'Invalid dictionary references ' + lang);
    for (const key of ['AppShell', 'Schedule', 'Manual', 'Roster', 'Skland', 'SklandLoginPanel', 'Settings', 'Docs', 'Changelog', 'EndfieldGameData'])
      assert(names.includes(key), 'Missing namespace ' + lang + '/' + key);
    const docs = modules.get(index).find(n => n.startsWith('assets/Docs-'));
    assert(text(docs).includes(game[lang]), 'Wrong dictionary language ' + lang);
    if (!namespaces) namespaces = names;
    assert.deepEqual(names, namespaces, 'Inconsistent namespaces in ' + lang);
  }
  for (const name of entries.keys()) {
    if (name.startsWith('assets/')) assert(pending.has(name), 'Unreachable Endfield bundle ' + name);
  }
  return { files: entries.size, images: images.length, modules: modules.size, workers: [...workers].sort(),
    routes: routes.pages, locales: languages, namespaces: namespaces.length };
}

function checkPackage(apk, { aapt2 = 'aapt2', expectedDir, expectedSha } = {}) {
  const bytes = fs.readFileSync(apk);
  const apkSha256 = sha256(bytes);
  if (expectedSha) assert.equal(apkSha256, expectedSha.toLowerCase(), 'Candidate SHA-256 mismatch');
  const { entries, dex } = readApk(bytes), routes = nativeRoutes();
  if (expectedDir) compareFiles(entries, expectedDir);
  const client = checkClient(entries, routes);
  const dump = what => execFileSync(aapt2, ['dump', what, apk],
    { windowsHide: true, encoding: 'utf8', timeout: 30000, maxBuffer: 4 * 1024 * 1024 });
  const native = checkNative(dex, routes, dump('badging'), dump('resources'));
  assert.equal(sha256(fs.readFileSync(apk)), apkSha256, 'APK changed during inspection');
  return { apkSha256, ...native, ...client, comparedToGenerated: Boolean(expectedDir) };
}

module.exports = { checkPackage, readApk, nativeRoutes, checkClient, checkNative, compareFiles };
if (require.main === module) {
  try {
    const { values, positionals } = parseArgs({
      options: { aapt2: { type: 'string' }, 'expected-dir': { type: 'string' }, 'candidate-sha': { type: 'string' } },
      allowPositionals: true
    });
    assert(positionals.length === 1, 'Usage: node tools/check-endfield-package.cjs <apk> [--aapt2 file] [--expected-dir directory] [--candidate-sha hash]');
    const result = checkPackage(positionals[0], {
      aapt2: values.aapt2, expectedDir: values['expected-dir'], expectedSha: values['candidate-sha']
    });
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error('Endfield package check failed: ' + error.message);
    process.exitCode = 1;
  }
}
