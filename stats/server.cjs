const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { openStore } = require("./store.cjs");
const { readDownloads } = require("./downloads.cjs");

const local = "127.0.0.1";
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const versionPattern = /^(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}$/;
const security = {
  "cache-control": "no-store",
  "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer"
};

// Only this listener may be reverse proxied. Client timestamps and account
// identifiers are not part of this protocol.
function collector(store) {
  let second = 0, accepted = 0;
  return http.createServer({ requestTimeout: 10000, headersTimeout: 5000 }, (req, res) => {
    const done = status => res.writeHead(status, { "cache-control": "no-store", connection: "close" }).end();
    if (req.url !== "/v1/pulse") return done(404);
    if (req.method !== "POST") return done(405);
    const headers = req.headers;
    if (["origin", "cookie", "authorization", "referer"].some(key => key in headers)) return done(403);
    if (headers["content-type"] !== "application/json" || headers["content-encoding"]) return done(415);
    if (!headers["content-length"]) return done(411);
    if (Number(headers["content-length"]) > 160) return done(413);
    let body = "";
    req.setEncoding("utf8");
    req.on("data", chunk => { body += chunk; });
    req.on("end", () => {
      let pulse;
      try { pulse = JSON.parse(body); } catch { return done(400); }
      if (!pulse || Object.keys(pulse).length !== 2 ||
          typeof pulse.id !== "string" || !idPattern.test(pulse.id) ||
          typeof pulse.version !== "string" || !versionPattern.test(pulse.version)) return done(400);
      const now = Date.now();
      if (second !== Math.floor(now / 1000)) { second = Math.floor(now / 1000); accepted = 0; }
      if (++accepted > 50) return done(429);
      try { store.record(pulse.id, pulse.version, now); } catch { return done(503); }
      done(204);
    });
  });
}

function dashboard(store, downloadsPath, demo) {
  const files = new Map();
  for (const [url, name, type] of [["/", "panel.html", "text/html"], ["/panel.css", "panel.css", "text/css"],
    ["/panel.js", "panel.js", "text/javascript"]]) {
    files.set(url, { type, data: fs.readFileSync(path.join(__dirname, name)) });
  }
  return http.createServer((req, res) => {
    const respond = (status, type = "text/plain", data = "") => {
      res.writeHead(status, { ...security, "content-type": type + "; charset=utf-8" }).end(data);
    };
    const port = req.socket.localPort;
    if (![local + ":" + port, "localhost:" + port].includes(req.headers.host) ||
        (["cross-site", "same-site"].includes(req.headers["sec-fetch-site"]) &&
          (req.headers["sec-fetch-mode"] !== "navigate" || req.url !== "/")))
      return respond(403);
    if (req.method !== "GET") return respond(405);
    if (req.url === "/api/stats") {
      try {
        const now = Date.now();
        return respond(200, "application/json", JSON.stringify({
          demo, now, ...store.snapshot(now), downloads: readDownloads(downloadsPath)
        }));
      } catch { return respond(503); }
    }
    const file = files.get(req.url);
    if (file) return respond(200, file.type, file.data);
    respond(404);
  });
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, local, () => {
      server.off("error", reject);
      resolve("http://" + local + ":" + server.address().port);
    });
  });
}

async function start({ dir = path.join(__dirname, "data"), demo = false,
  panelPort = demo ? 5428 : 5426, pulsePort = 5427 } = {}) {
  if (!demo) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const store = openStore(demo ? ":memory:" : path.join(dir, "usage.sqlite"));
  const servers = [];
  async function close() {
    await Promise.all(servers.map(server => new Promise(resolve => server.close(resolve))));
    store.close();
  }
  try {
    if (demo) {
      // Examples never enter the local database or start a collector.
      const now = Date.now();
      for (let day = 13; day >= 0; day--) {
        const count = [18, 15, 12, 16, 11, 13, 10, 12, 9, 6, 8, 9, 5, 6][day];
        for (let i = 0; i < count; i++) store.record("example-" + (i + day),
          i < 12 ? "1.4.7" : "1.4.8", now - day * 86400000 - i * 90000);
      }
    }
    const panel = dashboard(store, path.join(dir, "downloads.json"), demo);
    servers.push(panel);
    const panelUrl = await listen(panel, panelPort);
    let pulseUrl;
    if (!demo) {
      const intake = collector(store);
      servers.push(intake);
      pulseUrl = await listen(intake, pulsePort) + "/v1/pulse";
    }
    return { close, panelUrl, pulseUrl };
  } catch (error) { await close(); throw error; }
}

if (require.main === module) {
  start({ demo: process.argv.includes("--demo") }).then(({ panelUrl, pulseUrl }) => {
    console.log(pulseUrl ? "Local collector " + pulseUrl : "Sample data only");
    console.log("Local dashboard " + panelUrl);
  }).catch(error => { console.error("Cannot start local stats", error.code || error.name); process.exitCode = 1; });
}
module.exports = { start };
