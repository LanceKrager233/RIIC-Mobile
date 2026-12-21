const { randomUUID } = require("node:crypto");
const { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } = require("node:fs");
const { dirname } = require("node:path");

const RELEASES = "https://api.github.com/repos/LanceKrager233/RIIC-Mobile/releases";
const isVersion = value => typeof value === "string" && value.length <= 32 &&
  /^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}$/.test(value);

function validate(data) {
  if (!data || !Number.isSafeInteger(data.asOf) || data.asOf <= 0 ||
      !Number.isFinite(new Date(data.asOf).getTime()) || !Array.isArray(data.items) ||
      Object.keys(data).length !== 2) return null;
  const seen = new Set();
  const items = [];
  for (const item of data.items) {
    if (!item || !isVersion(item.version) || seen.has(item.version) || Object.keys(item).length !== 2 ||
        !Number.isSafeInteger(item.count) || item.count < 0) return null;
    seen.add(item.version);
    items.push({ version: item.version, count: item.count });
  }
  return { asOf: data.asOf, items };
}

// The dashboard only consumes the local aggregate, with no GitHub credentials.
function readDownloads(filename) {
  if (typeof filename !== "string" || !filename) return null;
  try { return validate(JSON.parse(readFileSync(filename, "utf8"))); }
  catch { return null; }
}

async function refreshDownloads(filename, { request, token }) {
  const headers = { Accept: "application/vnd.github+json", "User-Agent": "RIIC-Mobile-downloads" };
  if (token) headers.Authorization = "Bearer " + token;
  const items = [];
  for (let page = 1; ; page++) {
    // Never send the token to a URL supplied by a redirect or Link header.
    const res = await request(RELEASES + "?per_page=100&page=" + page, {
      headers, redirect: "error", signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) throw new Error("GitHub release request failed");
    const batch = await res.json();
    if (!Array.isArray(batch)) throw new Error("Invalid release list");
    for (const release of batch) {
      if (release.draft === true || release.prerelease === true) continue;
      if (release.draft !== false || release.prerelease !== false || typeof release.tag_name !== "string")
        throw new Error("Invalid release metadata");
      const version = release.tag_name.slice(1);
      if (!release.tag_name.startsWith("v") || !isVersion(version)) continue;
      for (const asset of release.assets) {
        if (asset.name === "RIIC-Mobile-v" + version + ".apk" && asset.state === "uploaded")
          items.push({ version, count: asset.download_count });
      }
    }
    if (batch.length < 100 && !/rel="next"/.test(res.headers.get("link") || "")) break;
  }
  const data = validate({ asOf: Date.now(), items });
  if (!data?.items.length) throw new Error("Missing or invalid APK counts");
  mkdirSync(dirname(filename), { recursive: true });
  const temp = filename + "." + randomUUID() + ".tmp";
  try {
    writeFileSync(temp, JSON.stringify(data) + "\n", { flag: "wx", mode: 0o600, flush: true });
    renameSync(temp, filename);
  } finally {
    rmSync(temp, { force: true });
  }
}

if (require.main === module) {
  if (process.argv.length !== 3 || !process.argv[2]) {
    console.error("Usage: node stats/downloads.cjs <cache-file>");
    process.exitCode = 1;
  } else {
    refreshDownloads(process.argv[2], { request: fetch, token: process.env.GH_TOKEN }).catch(() => {
      // Never echo request metadata, response bodies or environment values.
      console.error("Could not refresh GitHub APK download counts. Check access, rate limits and cache path.");
      process.exitCode = 1;
    });
  }
}

module.exports = { readDownloads, refreshDownloads };
