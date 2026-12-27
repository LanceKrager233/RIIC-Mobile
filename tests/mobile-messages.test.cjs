"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

test("mobile labels keep permanent account deletion separate from sign-out", async () => {
  const { mobileCopy } = await import("../endfield/mobile-copy.mjs");
  const zh = mobileCopy["Settings.permanentlyDeleteAccount"];
  assert.deepEqual(zh, ["永久注销账号", "永久刪除帳號", "Permanently delete account"]);
  for (const key of ["deleteAccount", "permanentlyDeleteAccount", "confirmDeletion", "deleting"]) {
    const labels = mobileCopy["Settings." + key];
    assert.match(labels[1], /刪除/);
    assert.doesNotMatch(labels.join(" "), /退出|登出|sign out/i);
  }
  assert.doesNotMatch(mobileCopy["Skland.signOutAccount"].join(" "), /注销|刪除|delete/i);
});

test("mobile catalog overlays cannot rename keys, erase placeholders or silently miss the target", async t => {
  const { mobileMessages } = await import("../tools/mobile-messages.mjs");
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "riic-mobile-i18n-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const files = ["zh-CN", "zh-TW", "en"].map(locale => {
    const file = path.join(temp, locale, "Page.json");
    fs.mkdirSync(path.dirname(file));
    fs.writeFileSync(file, JSON.stringify({ label: "Desktop", untouched: 1, dynamic: "Hello {name}" }));
    return file;
  });
  const values = ["手机", "手機", "Mobile"];
  const overlay = mobileMessages(temp, { "Page.label": values });
  assert.equal(overlay.load(path.join(temp, "en", "Other.json")), undefined);
  assert.throws(() => overlay.verify(), /not bundled/);
  for (const [index, file] of files.entries()) {
    const original = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.deepEqual(JSON.parse(overlay.load(file)), { ...original, label: values[index] });
    assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).label, "Desktop");
  }
  overlay.verify();
  for (const broken of [
    { "Page.missing": values }, { "Page.dynamic": values }, { "../Page.label": values },
    { "Page.label": ["1", "2"] }, { "Page.label": ["1", " ", "3"] },
    { "Page.label": ["1", "<b>x</b>", "3"] }, { "Page.label": ["1", "{count}", "3"] }
  ]) assert.throws(() => mobileMessages(temp, broken));
});
