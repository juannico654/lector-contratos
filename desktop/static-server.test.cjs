const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { startStaticServer } = require("./static-server.cjs");

test("serves the static app on loopback and rejects paths outside its root", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "contract-reader-"));
  fs.writeFileSync(path.join(root, "index.html"), "<h1>Local app</h1>");
  const server = await startStaticServer(root, 0);
  const address = server.address();
  const origin = `http://localhost:${address.port}`;

  try {
    const page = await fetch(origin);
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type"), /text\/html/);
    assert.equal(await page.text(), "<h1>Local app</h1>");

    const traversal = await fetch(`${origin}/%2e%2e/outside.txt`);
    assert.equal(traversal.status, 404);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    fs.rmSync(root, { recursive: true, force: true });
  }
});
