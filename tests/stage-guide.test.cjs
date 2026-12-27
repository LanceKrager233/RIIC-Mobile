'use strict';
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const script = path.resolve(__dirname, '../tools/stage-guide.mjs');
const { stageGuide, checkGuideApk } = require(script);
const sharp = require('../tools/stage-mobile-css.mjs').webRequire()('sharp');
const raw = { width:3, height:2, channels:4 };
// Include RGB below fully transparent pixels, partial alpha and opaque text.
const pixels = Buffer.from([11, 26, 241, 0, 16, 64, 65, 1, 3, 2, 1, 128,
  129, 128, 127, 254, 255, 255, 255, 255, 0, 0, 0, 255]);

function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'riic-guide-'));
  t.after(() => fs.rmSync(dir, { recursive:true, force:true, maxRetries:3 }));
  const source = path.join(dir, 'original images');
  fs.mkdirSync(source);
  const tree = path.join(dir, 'app');
  const output = path.join(tree, 'assets/guide');
  const apk = path.join(dir, 'synthetic.apk');
  return { dir, source, tree, output, apk };
}

test('CLI preserves source files, dimensions and every RGBA byte in both themes', async t => {
  const { dir, source, output } = temp(t);
  const png = await sharp(pixels, { raw }).png().toBuffer();
  for (const name of ['help.png', 'help-night.png']) fs.writeFileSync(path.join(source, name), png);
  const report = JSON.parse(execFileSync(process.execPath, [script, source, output], { cwd:dir, windowsHide:true }));
  assert.equal(report.files, 2);
  assert.equal(report.pixels, 12);
  assert.equal(report.sourceBytes, 2 * png.length);
  assert.deepEqual(fs.readdirSync(output).sort(), ['help-night.webp', 'help.webp']);
  for (const name of ['help', 'help-night']) {
    assert(fs.readFileSync(path.join(source, name + '.png')).equals(png));
    const bytes = fs.readFileSync(path.join(output, name + '.webp'));
    const { info, data } = await sharp(bytes).raw().toBuffer({ resolveWithObject:true });
    assert.deepEqual([info.width, info.height, info.channels], [3, 2, 4]);
    assert(data.equals(pixels));
  }
});

test('rejects aliases, nonempty destinations and incomplete sources without overwriting anything', async t => {
  const { source, output, dir } = temp(t);
  await assert.rejects(stageGuide(source, output), /No guide/);
  fs.writeFileSync(path.join(source, 'help.png'), await sharp(pixels, { raw }).png().toBuffer());
  await assert.rejects(stageGuide(source, source), /separate/);
  await assert.rejects(stageGuide(source, path.join(source, 'child')), /separate/);
  const alias = path.join(dir, 'alias');
  fs.symlinkSync(source, alias, 'junction');
  await assert.rejects(stageGuide(source, path.join(alias, 'child')), /separate/);
  await assert.rejects(stageGuide(source, output, path.join(dir, 'missing')), /RIIC-Web/);
  assert.deepEqual(fs.readdirSync(source), ['help.png']);
  assert(!fs.existsSync(output));
  fs.mkdirSync(output, { recursive:true });
  fs.writeFileSync(path.join(output, 'keep.txt'), 'keep');
  await assert.rejects(stageGuide(source, output), /empty/);
  assert.equal(fs.readFileSync(path.join(output, 'keep.txt'), 'utf8'), 'keep');
  fs.unlinkSync(path.join(output, 'keep.txt'));
  fs.writeFileSync(path.join(source, 'broken.png'), 'not a PNG');
  await assert.rejects(stageGuide(source, output));
  assert.deepEqual(fs.readdirSync(output), []);
  fs.unlinkSync(path.join(source, 'broken.png'));
  fs.writeFileSync(path.join(source, 'Unsupported.png'), 'invalid');
  await assert.rejects(stageGuide(source, output), /Unexpected guide source/);
  assert.deepEqual(fs.readdirSync(output), []);
});

test('APK inspection checks the exact filenames, codec, dimensions, hidden RGB and hash of the candidate', async t => {
  const { source, tree, output, apk } = temp(t);
  fs.writeFileSync(path.join(source, 'sample.png'), await sharp(pixels, { raw }).png().toBuffer());
  fs.mkdirSync(output, { recursive:true });
  const staged = await stageGuide(source, output);
  for (const name of ['AndroidManifest.xml', 'resources.arsc', 'classes.dex', 'assets/export.js',
    'assets/mobile.css']) fs.writeFileSync(path.join(tree, name), 'fixture');
  fs.writeFileSync(path.join(tree, 'assets/mobile.js'), 'document.documentElement.dataset.guideFormat');
  const check = () => {
    execFileSync('jar', ['cfM', apk, '-C', tree, '.'], { windowsHide:true });
    return checkGuideApk(apk, undefined, source);
  };
  const reader = path.join(tree, 'assets/offline-guide.html');
  fs.writeFileSync(reader, '<html></html>');
  await assert.rejects(check(), /Offline guide/);
  fs.writeFileSync(reader, '<html data-guide-format="webp"></html>');
  const checked = await check();
  assert.deepEqual(checked, { apkSha256:createHash('sha256').update(fs.readFileSync(apk)).digest('hex'), ...staged });
  const file = path.join(output, 'sample.webp');
  fs.copyFileSync(file, path.join(output, 'stale.webp'));
  await assert.rejects(check(), /filenames/);
  fs.unlinkSync(path.join(output, 'stale.webp'));
  fs.unlinkSync(file);
  await assert.rejects(check(), /filenames/);
  fs.writeFileSync(file, await sharp(pixels, { raw }).webp({ lossless:false }).toBuffer());
  await assert.rejects(check(), /lossless/);
  fs.writeFileSync(file, await sharp(pixels, { raw:{ ...raw, width:2, height:3 } })
    .webp({ lossless:true, exact:true }).toBuffer());
  await assert.rejects(check(), /dimensions/);
  const changed = Buffer.from(pixels);
  changed[0] ^= 1;
  fs.writeFileSync(file, await sharp(changed, { raw }).webp({ lossless:true, exact:true }).toBuffer());
  await assert.rejects(check(), /pixels/);
});
