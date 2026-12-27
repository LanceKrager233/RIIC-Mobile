// The APK and signed UI must use the same staged copy. Never format the checked-in CSS.
import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));
const whitespace = /^[\t\n\f\r ]*$/;

export function webRequire(webRoot = process.env.RIIC_WEB_ROOT) {
  const candidates = webRoot ? [path.resolve(webRoot)] :
    [path.resolve(project, '../..'), path.resolve(project, '../RIIC-Web')];
  const web = candidates.find(dir => existsSync(path.join(dir, 'package.json')));
  if (!web) throw Error('Provide a RIIC-Web root with PostCSS installed');
  return createRequire(path.join(web, 'package.json'));
}

// Ignore positions and ordinary declaration spacing only. Include nested rule order,
// comments, !important, raw escapes, and the exact whitespace of custom properties.
export function cssSignature(root) {
  return JSON.stringify(root.toJSON(), function (key, value) {
    if (key === 'source' || key === 'inputs') return;
    if (key === 'raws' && this.type === 'decl' && !this.prop.startsWith('--')) {
      const { before, between, ...keep } = value;
      if (!whitespace.test(before)) keep.before = before;
      if (between !== ':' && between !== ': ') keep.between = between;
      return keep;
    }
    return value;
  });
}

export function stageMobileCss(source, output, webRoot) {
  const postcss = webRequire(webRoot)('postcss');
  const input = statSync(source, { bigint:true });
  const target = lstatSync(output, { bigint:true, throwIfNoEntry:false });
  if (!input.isFile() || (target && (!target.isFile() || (input.dev === target.dev && input.ino === target.ino))))
    throw Error('Use a separate regular staging file for mobile CSS');
  const raw = readFileSync(source);
  const text = new TextDecoder('utf-8', { fatal:true, ignoreBOM:true }).decode(raw);
  if (!text.trim() || text.includes('\0')) throw Error('Empty or invalid mobile CSS');
  const bom = text.startsWith('\uFEFF') ? '\uFEFF' : '';
  const root = postcss.parse(text.slice(bom.length), { from:source });
  const original = cssSignature(root);
  root.walkDecls(decl => {
    if (decl.prop.startsWith('--')) return;
    if (whitespace.test(decl.raws.before)) decl.raws.before = '';
    if (decl.raws.between === ': ') decl.raws.between = ':';
  });
  const bytes = Buffer.from(bom + root.toString());
  if (target) {
    const existing = readFileSync(output);
    if (!existing.equals(raw) && !existing.equals(bytes)) throw Error('Unrelated file at CSS staging path');
  }
  mkdirSync(path.dirname(output), { recursive:true });
  const tmp = output + '.' + randomUUID() + '.tmp';
  writeFileSync(tmp, bytes, { flag:'wx' });
  try {
    const saved = readFileSync(tmp);
    if (!saved.equals(bytes) || cssSignature(postcss.parse(saved.toString('utf8').slice(bom.length))) !== original)
      throw Error('Staged CSS changed after serialization');
    renameSync(tmp, output);
  } finally {
    if (existsSync(tmp)) unlinkSync(tmp);
  }
  return { source:raw.length, staged:bytes.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length < 4 || process.argv.length > 5)
    throw Error('Usage: node tools/stage-mobile-css.mjs <source-css> <staging-css> [WebRoot]');
  const { source, staged } = stageMobileCss(...process.argv.slice(2));
  console.log('Mobile CSS staged: ' + source + ' -> ' + staged + ' bytes');
}
