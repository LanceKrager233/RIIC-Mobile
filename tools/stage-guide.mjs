// node tools/stage-guide.mjs assets/guide <new staging directory> [WebRoot]
// node tools/stage-guide.mjs --check-apk <signed.apk> [WebRoot]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readApk } from './check-endfield-package.cjs';

const project = fileURLToPath(new URL('../', import.meta.url));
const original = path.join(project, 'assets/guide');
const sha256 = data => createHash('sha256').update(data).digest('hex');

function codec(webRoot = process.env.RIIC_WEB_ROOT) {
  const roots = webRoot ? [path.resolve(webRoot)] :
    [path.resolve(project, '../..'), path.resolve(project, '../RIIC-Web')];
  const web = roots.find(dir => existsSync(path.join(dir, 'package.json')) &&
    existsSync(path.join(dir, 'node_modules/sharp/package.json')));
  assert(web, 'Provide a RIIC-Web root with sharp installed');
  return createRequire(path.join(realpathSync.native(web), 'package.json'))('sharp');
}

function emptyTarget(source, output) {
  const target = path.resolve(output);
  let parent = target;
  while (!existsSync(parent)) {
    const next = path.dirname(parent);
    assert(next !== parent, 'Cannot locate staging parent');
    parent = next;
  }
  const physical = path.join(realpathSync.native(parent), path.relative(parent, target));
  const relative = path.relative(realpathSync.native(source), physical);
  assert(path.isAbsolute(relative) || relative.startsWith('..' + path.sep), 'Keep staging separate from source');
  const item = lstatSync(target, { throwIfNoEntry:false });
  assert(!item || (item.isDirectory() && !readdirSync(target).length), 'Use a new, empty guide directory');
  return target;
}

// Decode both sides as RGBA8. WebP exact preserves the hidden RGB of fully
// transparent pixels, which ordinary lossless mode is allowed to replace.
async function compare(source, webRoot, packaged) {
  const sharp = codec(webRoot);
  const files = readdirSync(source, { withFileTypes:true }).map(entry => {
    assert(entry.isFile() && /^[a-z][a-z0-9-]{0,39}\.png$/.test(entry.name), 'Unexpected guide source ' + entry.name);
    return entry.name;
  }).sort();
  assert(files.length, 'No guide screenshots');
  const name = png => png.slice(0, -4) + '.webp';
  const entries = packaged ?? new Map();
  if (packaged) assert.deepEqual([...entries.keys()].sort(), files.map(name).sort(), 'APK guide filenames differ');
  const summary = { files:files.length, pixels:0, sourceBytes:0, webpBytes:0 };
  async function processFile(png) {
    const data = readFileSync(path.join(source, png));
    const input = sharp(data, { failOn:'warning' });
    const meta = await input.metadata();
    assert(meta.format === 'png' && meta.depth === 'uchar' && (meta.pages ?? 1) === 1 &&
      (meta.orientation ?? 1) === 1, 'Expected a static 8-bit PNG: ' + png);
    const { data:rgba, info } = await input.ensureAlpha().raw().toBuffer({ resolveWithObject:true });
    const { width, height, channels } = info;
    assert.equal(channels, 4);
    const key = name(png);
    if (!packaged) entries.set(key, await sharp(rgba, { raw:{ width, height, channels } })
      .webp({ lossless:true, exact:true, effort:4 }).toBuffer());
    const bytes = entries.get(key);
    assert(bytes.toString('ascii', 8, 16) === 'WEBPVP8L' && bytes.readUInt32LE(4) + 8 === bytes.length,
      'Expected a static lossless WebP: ' + key);
    const copy = await sharp(bytes, { failOn:'warning', limitInputPixels:width * height })
      .ensureAlpha().raw().toBuffer({ resolveWithObject:true });
    assert(copy.info.width === width && copy.info.height === height && copy.info.channels === channels,
      'Guide dimensions changed: ' + key);
    assert(rgba.equals(copy.data), 'Guide pixels changed: ' + key);
    summary.pixels += width * height;
    summary.sourceBytes += data.length;
    summary.webpBytes += bytes.length;
  }
  // Bound simultaneous decoded images even if a future guide adds many pages.
  for (let i = 0; i < files.length; i += 4) await Promise.all(files.slice(i, i + 4).map(processFile));
  return { entries, summary };
}

export async function stageGuide(source, output, webRoot) {
  const target = emptyTarget(source, output);
  const { entries, summary } = await compare(source, webRoot);
  // Validate the entire guide before creating any files. Never replace an existing asset.
  mkdirSync(target, { recursive:true });
  emptyTarget(source, target);
  for (const [name, bytes] of entries) {
    const file = path.join(target, name);
    writeFileSync(file, bytes, { flag:'wx' });
    assert(readFileSync(file).equals(bytes), 'Staged guide bytes changed: ' + name);
  }
  return summary;
}

export async function checkGuideApk(apk, webRoot, source = original) {
  const bytes = readFileSync(apk);
  const apkSha256 = sha256(bytes);
  const { entries:assets } = readApk(bytes, 'assets/');
  assert(/<html\b[^>]*\sdata-guide-format=["']webp["']/i.test(assets.get('offline-guide.html')?.toString() ?? '') &&
    assets.get('mobile.js')?.includes('dataset.guideFormat'), 'Offline guide must load the packaged WebP files');
  const entries = new Map();
  for (const [key, data] of assets) if (key.startsWith('guide/')) entries.set(key.slice(6), data);
  const { summary } = await compare(source, webRoot, entries);
  assert.equal(sha256(readFileSync(apk)), apkSha256, 'APK changed during inspection');
  return { apkSha256, ...summary };
}

if (process.argv[1] && existsSync(process.argv[1]) &&
    realpathSync.native(process.argv[1]) === realpathSync.native(fileURLToPath(import.meta.url))) {
  const [first, second, webRoot] = process.argv.slice(2);
  if (!second || process.argv.length > 5)
    throw Error('Usage: node tools/stage-guide.mjs <source-dir> <new staging dir> [WebRoot] or --check-apk <apk> [WebRoot]');
  const task = first === '--check-apk' ? checkGuideApk(second, webRoot) : stageGuide(first, second, webRoot);
  task.then(result => console.log(JSON.stringify(result))).catch(error => {
    console.error('Guide check failed: ' + error.message);
    process.exitCode = 1;
  });
}
