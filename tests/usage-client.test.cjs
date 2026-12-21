const test = require("node:test");
const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const https = require("node:https");
const http = require("node:http");
const path = require("node:path");
const os = require("node:os");
const { start } = require("../stats/server.cjs");

const run = promisify(execFile);
const project = path.join(__dirname, "..");

test("production Java pulse over HTTPS → isolated collector → local dashboard", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "riic-contract-"));
  const pfx = path.join(dir, "localhost.p12");
  const password = randomUUID();
  let app, proxy;
  t.after(async () => {
    if (proxy?.listening) await new Promise(resolve => proxy.close(resolve));
    if (app) await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await run("keytool", ["-genkeypair", "-storetype", "PKCS12", "-keystore", pfx,
    "-storepass", password, "-alias", "test", "-keyalg", "RSA", "-validity", "1",
    "-dname", "CN=localhost", "-ext", "SAN=ip:127.0.0.1"], { windowsHide: true });
  await run("javac", ["-encoding", "UTF-8", "--release", "8", "-d", dir,
    "src/autos/riic/lite/UsagePulse.java", "tests/UsagePulseTest.java"], { cwd: project, windowsHide: true });
  app = await start({ dir, panelPort: 0, pulsePort: 0 });
  let requests = 0;
  proxy = https.createServer({ pfx: fs.readFileSync(pfx), passphrase: password }, (req, res) => {
    requests++;
    assert.equal(req.method, "POST");
    assert.equal(req.url, "/v1/pulse");
    assert.equal(req.headers["user-agent"], "RIIC-Mobile");
    assert.equal(req.headers.cookie, undefined);
    assert.equal(req.headers.authorization, undefined);
    if (requests >= 5) {
      req.resume();
      res.writeHead(307, { location: "/unexpected" }).end();
      return;
    }
    req.pipe(http.request(app.pulseUrl, {method: req.method, headers: req.headers}, upstream => {
      res.writeHead(upstream.statusCode);
      upstream.pipe(res);
    }));
  });
  await new Promise((resolve, reject) => {
    proxy.once("error", reject);
    proxy.listen(0, "127.0.0.1", resolve);
  });
  await run("java", ["-ea", "-Djavax.net.ssl.trustStore=" + pfx, "-Djavax.net.ssl.trustStorePassword=" + password,
    "-cp", dir, "autos.riic.lite.UsagePulseTest", "https://127.0.0.1:" + proxy.address().port],
    { windowsHide: true, timeout: 30000 });
  assert.equal(requests, 5);
  const stats = await (await fetch(app.panelUrl + "/api/stats")).json();
  assert.deepEqual([stats.online,stats.day,stats.week,stats.month,stats.total], [2,2,2,2,2]);
  assert.deepEqual(stats.versions, [{ version: "1.4.8", count: 2 }]);
});
