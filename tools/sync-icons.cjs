const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");

function findWebRoot(explicit) {
  const candidates = explicit
    ? [path.resolve(explicit)]
    : [path.resolve(projectRoot, "../.."), path.resolve(projectRoot, "../RIIC-Web")];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "apps/arknights/public/images")) &&
        fs.existsSync(path.join(dir, "packages/arknights-domain/src/generated/arkntools/source.json"))) {
      return dir;
    }
  }
  throw new Error("Could not locate RIIC-Web root. Pass --web-root <path>.");
}

function parseWebRootArg(argv) {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--web-root" && argv[i + 1]) return argv[i + 1];
    if (argv[i].startsWith("--web-root=")) return argv[i].slice("--web-root=".length);
  }
  return "";
}

function syncIcons(webRoot) {
  const root = findWebRoot(webRoot);
  const publicDir = path.join(root, "apps/arknights/public");
  const arkntoolsDir = path.join(root, "packages/arknights-domain/src/generated/arkntools");
  const source = JSON.parse(fs.readFileSync(path.join(arkntoolsDir, "source.json"), "utf8"));
  const operators = JSON.parse(fs.readFileSync(path.join(arkntoolsDir, "operator-catalog.json"), "utf8"));

  const arkntoolsVer = `${source.version}-${source.source.commit.slice(0, 12)}`;
  const portraitsVer = `${source.version}-${source.portraitsSource.commit.slice(0, 12)}`;

  const portraitVersions = new Map();
  for (const op of operators) {
    const match = typeof op.portrait === "string" &&
      op.portrait.match(/^\/images\/operator-portraits\/([^?]+)\?v=([^&\s]+)$/);
    if (match) portraitVersions.set(match[1], match[2]);
  }

  const productVersions = new Map();
  for (const prod of source.products) {
    const name = path.basename(prod.output);
    const ver = prod.source === "arkntools" ? arkntoolsVer : portraitsVer;
    productVersions.set(name, ver);
  }

  const destRoot = path.join(projectRoot, "assets/icons");
  const stageRoot = path.join(projectRoot, `assets/.icons-stage-${process.pid}-${Date.now()}`);
  fs.mkdirSync(stageRoot, { recursive: true });

  const entries = [];
  let totalBytes = 0;

  function toBundleRelPath(relPath) {
    if (/^[\x20-\x7e]+$/.test(relPath)) return relPath;
    const dir = path.posix.dirname(relPath);
    const ext = path.posix.extname(relPath);
    const base = path.posix.basename(relPath, ext);
    return `${dir}/_u${Buffer.from(base, "utf8").toString("hex")}${ext}`;
  }

  function addFile(srcFile, relPath, version) {
    if (!/^(?:icon\.png|images\/[a-z-]+\/[^/\\:\r\n\t]+)$/.test(relPath) || relPath.includes("..")) {
      throw new Error(`Unexpected relative path: ${relPath}`);
    }
    const assetRel = toBundleRelPath(relPath);
    const target = path.join(stageRoot, assetRel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(srcFile, target);
    totalBytes += fs.statSync(srcFile).size;
    entries.push(assetRel === relPath ? `${relPath}\t${version}` : `${relPath}\t${version}\t${assetRel}`);
  }

  try {
    addFile(path.join(publicDir, "icon.png"), "icon.png", "");
    addFile(path.join(publicDir, "images/ui/facility-grid.svg"), "images/ui/facility-grid.svg", "");

    const portraitsDir = path.join(publicDir, "images/operator-portraits");
    for (const file of fs.readdirSync(portraitsDir)) {
      if (!file.endsWith(".webp")) continue;
      const ver = portraitVersions.get(file);
      if (ver) addFile(path.join(portraitsDir, file), `images/operator-portraits/${file}`, ver);
    }

    const skillsDir = path.join(publicDir, "images/building-skills");
    for (const file of fs.readdirSync(skillsDir)) {
      if (!file.endsWith(".png")) continue;
      addFile(path.join(skillsDir, file), `images/building-skills/${file}`, arkntoolsVer);
    }

    const productsDir = path.join(publicDir, "images/products");
    for (const file of fs.readdirSync(productsDir)) {
      if (!file.endsWith(".webp")) continue;
      const ver = productVersions.get(file);
      if (ver) addFile(path.join(productsDir, file), `images/products/${file}`, ver);
    }

    for (const sub of ["profession", "elite", "building-room-emblems", "building-room-backgrounds"]) {
      const subDir = path.join(publicDir, "images", sub);
      for (const file of fs.readdirSync(subDir)) {
        if (file.endsWith(".webp") || file.endsWith(".png")) {
          addFile(path.join(subDir, file), `images/${sub}/${file}`, "");
        }
      }
    }

    entries.sort();
    fs.writeFileSync(path.join(stageRoot, "manifest.tsv"), entries.join("\n") + "\n", "utf8");
    fs.rmSync(destRoot, { recursive: true, force: true });
    fs.renameSync(stageRoot, destRoot);
    return { count: entries.length, totalBytes, destRoot };
  } catch (error) {
    fs.rmSync(stageRoot, { recursive: true, force: true });
    throw error;
  }
}

if (require.main === module) {
  const result = syncIcons(parseWebRootArg(process.argv.slice(2)));
  console.log(`Synced ${result.count} offline icons (${(result.totalBytes / 1048576).toFixed(2)} MB) to assets/icons`);
}

module.exports = { syncIcons };
