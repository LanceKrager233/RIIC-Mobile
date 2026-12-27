'use strict';
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const script = path.resolve(__dirname, '../tools/stage-mobile-css.mjs');
const { cssSignature, stageMobileCss, webRequire } = require(script);
const load = webRequire();
const postcss = load('postcss');

function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'riic-staging-'));
  t.after(() => fs.rmSync(dir, { recursive:true, force:true }));
  return { dir, source:path.join(dir, 'source.css'), output:path.join(dir, 'mobile.css') };
}

const input = [
  '\uFEFF/* 注释 */',
  '@supports not (translate: -50% -50%) {',
  '  .a > [data-item="x y"] {',
  '    --gap:  2px ;',
  '    --empty: ;',
  '    margin: calc(10px + var(--gap)); /* keep */',
  '    color: /* fallback */ red;',
  '    color: var(--ink, blue) !important;',
  '    content: "a:  b";',
  '  }',
  '}',
  ''
].join('\r\n');

test('CLI compacts ordinary declarations in a copy, preserving tokens, comments, BOM and source bytes', t => {
  const { dir, source, output } = temp(t);
  fs.writeFileSync(source, input);
  fs.copyFileSync(source, output);
  const cli = spawnSync(process.execPath, [script, source, output], { cwd:dir, encoding:'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  const expected = input
    .replace('\r\n    margin: ', 'margin:')
    .replace('\r\n    color: /* fallback */', 'color: /* fallback */')
    .replace('\r\n    color: var', 'color:var')
    .replace('\r\n    content: ', 'content:');
  assert.equal(fs.readFileSync(output, 'utf8'), expected);
  assert.equal(fs.readFileSync(source, 'utf8'), input);
  const repeat = stageMobileCss(source, output);
  assert.equal(repeat.source, Buffer.byteLength(input));
  assert.equal(repeat.staged, Buffer.byteLength(expected));
  assert.equal(fs.readFileSync(output, 'utf8'), expected);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['mobile.css', 'source.css']);
});

test('semantic comparison distinguishes changes to values, raw custom properties, nesting, precedence and comments', () => {
  const signature = text => cssSignature(postcss.parse(text));
  const baseline = signature(input);
  assert.equal(signature(input.replace('    margin: ', 'margin:')), baseline);
  for (const [from, to] of [
    ['--gap:  ', '--gap: '], ['--empty: ;', '--empty:;'], ['10px +', '10px -'], ['a:  b', 'a: b'],
    ['> [data-item', '[data-item'], ['!important', ''], ['/* keep */', ''], ['@supports not', '@supports'],
    ['red;', 'blue;'], ['color: var', 'background: var']
  ]) assert.notEqual(signature(input.replace(from, to)), baseline, from);
});

test('fails closed on bad input, output aliases and unrelated files, leaving original bytes intact', t => {
  const { dir, source, output } = temp(t);
  for (const bad of ['', 'x {', 'a{color:\0}', Buffer.from([0xfe, 0xff, 0x41])]) {
    fs.writeFileSync(source, bad);
    assert.throws(() => stageMobileCss(source, output));
    assert.equal(fs.existsSync(output), false);
  }
  fs.writeFileSync(source, input);
  assert.throws(() => stageMobileCss(source, source), /separate/);
  fs.linkSync(source, output);
  assert.throws(() => stageMobileCss(source, output), /separate/);
  fs.unlinkSync(output);
  fs.writeFileSync(output, 'keep');
  assert.throws(() => stageMobileCss(source, output), /Unrelated/);
  assert.throws(() => stageMobileCss(source, output, path.join(dir, 'missing-web')), /RIIC-Web/);
  assert.equal(fs.readFileSync(source, 'utf8'), input);
  assert.equal(fs.readFileSync(output, 'utf8'), 'keep');
});

test('Chromium parses the entire staged Arknights CSS identically to its source', async t => {
  const { dir } = temp(t);
  const source = path.resolve(__dirname, '../assets/mobile.css');
  const output = path.join(dir, 'assets', 'mobile.css');
  const original = fs.readFileSync(source, 'utf8');
  const sizes = stageMobileCss(source, output);
  assert.equal(fs.readFileSync(source, 'utf8'), original);
  assert.ok(sizes.staged < sizes.source);
  const staged = fs.readFileSync(output, 'utf8');
  const { chromium } = load(process.env.RIIC_PLAYWRIGHT || 'playwright');
  const browser = await chromium.launch({ headless:true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('**/*', route => route.abort());
  const rules = css => page.evaluate(text => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(text);
    return Array.from(sheet.cssRules, rule => rule.cssText);
  }, css);
  const before = await rules(original), after = await rules(staged);
  assert.ok(before.length > 0);
  assert.equal(after.length, before.length);
  before.forEach((rule, i) => assert.equal(after[i], rule, 'CSSOM rule ' + i));
  t.diagnostic(before.length + ' rules, ' + sizes.source + ' -> ' + sizes.staged + ' bytes');
});
