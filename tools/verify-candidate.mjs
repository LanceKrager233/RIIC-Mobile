// Windows desktop QA for a local -SitePackage build. All tests exercise
// existing artifacts. No signing key, website credentials or publication.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, X509Certificate } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { checkPackage } from "./check-endfield-package.cjs";
import required from "../tests/mobile-cases.cjs";

const project = fileURLToPath(new URL("../", import.meta.url));
const { positionals, values } = parseArgs({ allowPositionals: true, options: Object.fromEntries(
  ["web-root", "candidate-sha", "signer-sha", "report-dir", "sdk", "build-tools"].map(key => [key, { type: "string" }])
) });
assert(positionals.length === 1 && /^[a-f0-9]{64}$/i.test(values["candidate-sha"] || ""),
  "Usage: node tools/verify-candidate.mjs <apk> --candidate-sha <SHA256> [--signer-sha <SHA256>] [--report-dir <new directory>]");
const apk = path.resolve(positionals[0]);
const basename = path.basename(apk);
assert(/^RIIC-Mobile-v\d+\.\d+\.\d+\.apk$/.test(basename), "Use the original versioned APK filename");
const ui = path.join(path.dirname(apk), "RIIC-Mobile.ui");
const site = path.join(path.dirname(apk), basename.replace("-v", "-site-v").replace(/\.apk$/, ".zip"));
const hash = file => createHash("sha256").update(readFileSync(file)).digest("hex");
const sha = values["candidate-sha"].toLowerCase();
assert.equal(hash(apk), sha, "Mismatched APK");
const pair = { apk: sha, ui: hash(ui), site: hash(site) };
const requested = values["web-root"] || process.env.RIIC_WEB_ROOT;
const web = (requested ? [path.resolve(requested)] : ["../..", "../RIIC-Web"].map(p => path.resolve(project, p)))
  .find(dir => existsSync(path.join(dir, "scripts/check-required-results.mjs")) && existsSync(path.join(dir, "apps/endfield/src/state.tsx")));
assert(web, "Provide --web-root for a paired RIIC-Web checkout");
const gate = await import(pathToFileURL(path.join(web, "scripts/check-required-results.mjs")).href);
const sdk = values.sdk || process.env.ANDROID_SDK_ROOT || process.env.ANDROID_HOME ||
  path.join(process.env.LOCALAPPDATA, "Android", "Sdk");
const tools = path.resolve(sdk, "build-tools", values["build-tools"] || "36.1.0");
const out = values["report-dir"] ? path.resolve(values["report-dir"]) :
  path.join(project, "build", "qa-" + sha.slice(0, 12) + "-" + Date.now());
mkdirSync(path.dirname(out), { recursive: true });
mkdirSync(out); // A stale success file must never stand in for a new run.
console.log("Reports:", out);
const summary = { status: "FAILED", candidate_sha: sha, artifacts: pair, checks: [] };
function run(program, args, input) {
  return execFileSync(program, args, {
    encoding: "utf8", cwd: project, timeout: 240000, maxBuffer: 12 * 1024 * 1024, windowsHide: true,
    env: { ...process.env, RIIC_WEB_ROOT: web }, stdio: ["pipe", "pipe", "pipe"], input
  });
}
const node = (...args) => run(process.execPath, args);
function passed(id, evidence = {}) {
  summary.checks.push({ id, status: "passed", ...evidence });
  console.log("OK", id, evidence.passed ?? "");
}
function runNodeTests(id, files) {
  const tap = node("--test", "--test-reporter=tap", ...files);
  const count = name => Number(tap.match(new RegExp("^# " + name + " (\\d+)$", "m"))?.[1]);
  const tests = count("tests");
  assert(tests > 0 && tests === count("pass") && ["fail", "skipped", "cancelled", "todo"].every(n => count(n) === 0),
    "Incomplete Node run: " + id);
  passed(id, { passed: tests });
}
function verifySignedPair(info) {
  const certs = run("java", ["-jar", path.join(tools, "lib", "apksigner.jar"), "verify", "--print-certs-pem", apk])
    .match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g);
  assert.equal(certs?.length, 1, "Expected one verified APK signer");
  const fingerprint = new X509Certificate(certs[0]).fingerprint256.replaceAll(":", "").toLowerCase();
  if (values["signer-sha"] !== undefined) assert.equal(fingerprint, values["signer-sha"].toLowerCase(), "Wrong APK signer");
  const dir = mkdtempSync(path.join(tmpdir(), "riic-pair-"));
  try {
    run("javac", ["-encoding", "UTF-8", "-d", dir, "src/autos/riic/lite/UiBundle.java", "tools/PackUi.java"]);
    const status = run("java", ["-cp", dir, "autos.riic.lite.PackUi", "--verify-pair", apk, ui,
      String(info.versionCode), info.version], certs[0] + "\n");
    assert.equal(status.trim(), "Verified paired UI " + info.version);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  run(path.join(tools, "zipalign.exe"), ["-c", "4", apk]);
  passed("signed-pair", { signer_sha256: fingerprint, signer_matched: values["signer-sha"] !== undefined });
}
function browserCases(suite, script) {
  const file = path.join(out, suite + ".json");
  node("tests/" + script, apk, "--candidate-sha", sha, "--web-root", web, "--report", file);
  const json = readFileSync(file, "utf8"), report = JSON.parse(json);
  const checked = gate.verifyRequiredResults({ report: gate.parseTestReport(json),
    requiredIds: required[suite], expectedCandidateSha: sha });
  assert.equal(report.candidate_type, "apk");
  assert.equal(report.status, "PASSED");
  assert(checked.ok && checked.passed > 0 && checked.passed === required[suite].length &&
    report.cases.length === checked.passed && report.cases.every(item => item.status === "passed"),
    "Incomplete " + suite + " report");
  passed(suite, { passed: checked.passed, report_sha256: hash(file) });
}
try {
  const info = checkPackage(apk, { expectedSha: sha, aapt2: path.join(tools, "aapt2.exe") });
  assert.equal(basename, "RIIC-Mobile-v" + info.version + ".apk");
  passed("packaged-client", { version: info.version, code: info.versionCode, workers: info.workers, locales: info.locales });
  verifySignedPair(info);
  const guide = JSON.parse(node("tools/stage-guide.mjs", "--check-apk", apk, web));
  assert(guide.apkSha256 === sha && guide.files > 0 && guide.pixels > 0);
  passed("guide", { images: guide.files, pixels: guide.pixels });
  run("python", ["-X", "utf8", "tests/test-site.py", site, "--paired"]);
  passed("site");
  node("tools/check-endfield-types.mjs", "--web-root", web);
  node("--check", "assets/mobile.js");
  node("--check", "stats/panel.js");
  passed("source-types");
  runNodeTests("unit", readdirSync(path.join(project,"tests")).filter(n => n.endsWith(".test.cjs")).map(n => "tests/" + n));
  runNodeTests("transfer", ["tests/endfield-transfer.cjs"]);
  const result = run("pwsh", ["-NoProfile", "-NonInteractive", "-File", "tests/test-ui.ps1"]);
  const count = Number(result.match(/Java suites passed: (\d+)/)?.[1]);
  assert(count >= 10, "Missing Java suite results");
  passed("jvm", { passed: count });
  browserCases("schedule", "endfield.e2e.cjs");
  browserCases("session", "endfield-session.cjs");
  browserCases("storage", "endfield-storage.cjs");
  assert.deepEqual({ apk: hash(apk), ui: hash(ui), site: hash(site) }, pair, "Candidate changed during verification");
  summary.status = "PASSED";
} catch (error) {
  const details = error.stderr || error.stdout || error.message;
  console.error(String(details).slice(-1600));
  process.exitCode = 1;
} finally {
  writeFileSync(path.join(out, "verification.json"), JSON.stringify(summary, null, 2) + "\n", { flag: "wx" });
  console.log(summary.status, sha);
}
