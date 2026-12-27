import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const locales = ['zh-CN', 'zh-TW', 'en'];
const keyPattern = /^([A-Za-z][A-Za-z0-9_]*)\.([A-Za-z][A-Za-z0-9_]*)$/;
const literal = text => typeof text === 'string' && text.trim() && !/[{}<>]/.test(text);

// Only literal mobile labels are allowed. If a paired message becomes an ICU
// template or moves to another namespace, stop before producing a stale APK.
export function mobileMessages(directory, overrides) {
  const catalogs = new Map();
  for (const [name, translations] of Object.entries(overrides)) {
    const match = keyPattern.exec(name);
    assert(match && match[2] !== 'constructor', 'Invalid mobile message key: ' + name);
    const [, group, key] = match;
    assert(Array.isArray(translations) && translations.length === locales.length, 'Missing locale: ' + name);
    for (const [index, locale] of locales.entries()) {
      const file = path.resolve(directory, locale, group + '.json');
      if (!catalogs.has(file)) catalogs.set(file, JSON.parse(readFileSync(file, 'utf8')));
      const catalog = catalogs.get(file);
      assert(Object.hasOwn(catalog, key) && literal(catalog[key]), 'Review paired message: ' + locale + '/' + name);
      assert(literal(translations[index]), 'Expected plain text: ' + locale + '/' + name);
      catalog[key] = translations[index];
    }
  }
  assert(catalogs.size > 0, 'Missing mobile messages');
  const remaining = new Set(catalogs.keys());
  return {
    load(id) {
      if (id.includes('\0') || !id.endsWith('.json')) return;
      const file = path.resolve(id);
      if (!catalogs.has(file)) return;
      remaining.delete(file);
      return JSON.stringify(catalogs.get(file));
    },
    verify() {
      assert(!remaining.size, 'Mobile catalogs not bundled: ' + [...remaining].map(file => path.relative(directory, file)).join(', '));
    }
  };
}
