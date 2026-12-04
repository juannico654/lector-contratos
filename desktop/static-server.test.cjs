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

test("serves the fixed Sheets destination from backend configuration", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "contract-reader-"));
  const server = await startStaticServer(root, 0, {
    spreadsheetId: "configured-sheet-id",
    worksheetName: "Contratos",
  });
  const address = server.address();
  const origin = `http://localhost:${address.port}`;

  try {
    const response = await fetch(`${origin}/api/config`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), {
      spreadsheetId: "configured-sheet-id",
      worksheetName: "Contratos",
    });
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("serves local Tesseract.js and WASM assets without exposing other dependencies", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "contract-reader-"));
  const dependencies = fs.mkdtempSync(path.join(os.tmpdir(), "contract-reader-deps-"));
  const tesseractDist = path.join(dependencies, "tesseract.js", "dist");
  const core = path.join(dependencies, "tesseract.js-core");
  fs.mkdirSync(tesseractDist, { recursive: true });
  fs.mkdirSync(core, { recursive: true });
  fs.writeFileSync(path.join(tesseractDist, "worker.min.js"), "worker");
  fs.writeFileSync(path.join(core, "tesseract-core.wasm"), "wasm");
  const server = await startStaticServer(root, 0, {}, dependencies);
  const address = server.address();
  const origin = `http://localhost:${address.port}`;

  try {
    const worker = await fetch(`${origin}/vendor/tesseract/worker.min.js`);
    assert.equal(worker.status, 200);
    assert.equal(await worker.text(), "worker");

    const wasm = await fetch(`${origin}/vendor/tesseract-core/tesseract-core.wasm`);
    assert.equal(wasm.status, 200);
    assert.match(wasm.headers.get("content-type"), /application\/wasm/);

    const unknownDependency = await fetch(
      `${origin}/vendor/tesseract-core/../package.json`,
    );
    assert.notEqual(unknownDependency.status, 200);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(dependencies, { recursive: true, force: true });
  }
});
