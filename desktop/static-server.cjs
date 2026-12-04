const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const CONTENT_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
};

function resolveRequestPath(root, requestUrl) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(requestUrl, "http://localhost").pathname);
  } catch {
    return null;
  }

  const relativePath = pathname.replace(/^\/+/, "") || "index.html";
  const filePath = path.resolve(root, relativePath);
  const relative = path.relative(root, filePath);
  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    return null;
  }
  return filePath;
}

function startStaticServer(
  rootDirectory,
  port = 8000,
  backendConfig = {},
  dependenciesDirectory = path.resolve(rootDirectory, "..", "node_modules"),
  host = "localhost",
) {
  const root = path.resolve(rootDirectory);
  const dependencies = path.resolve(dependenciesDirectory);
  const server = http.createServer((request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD" });
      response.end();
      return;
    }

    let pathname;
    try {
      pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    } catch {
      response.writeHead(400);
      response.end();
      return;
    }

    if (pathname === "/api/config") {
      const body = JSON.stringify({
        spreadsheetId: backendConfig.spreadsheetId ?? "",
        worksheetName: backendConfig.worksheetName ?? "Contratos",
      });
      response.writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Length": Buffer.byteLength(body),
        "Content-Type": "application/json; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      });
      if (request.method === "HEAD") {
        response.end();
      } else {
        response.end(body);
      }
      return;
    }

    const vendorPackages = [
      {
        prefix: "/vendor/tesseract/",
        directory: path.join(dependencies, "tesseract.js", "dist"),
      },
      {
        prefix: "/vendor/tesseract-core/",
        directory: path.join(dependencies, "tesseract.js-core"),
      },
    ];
    const vendor = vendorPackages.find((entry) => pathname.startsWith(entry.prefix));
    const filePath = vendor
      ? resolveRequestPath(
          vendor.directory,
          `/${pathname.slice(vendor.prefix.length)}`,
        )
      : resolveRequestPath(root, request.url ?? "/");
    if (!filePath) {
      response.writeHead(403);
      response.end();
      return;
    }

    fs.stat(filePath, (statError, stats) => {
      if (statError || !stats.isFile()) {
        response.writeHead(404);
        response.end();
        return;
      }

      response.writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Length": stats.size,
        "Content-Type": CONTENT_TYPES[path.extname(filePath).toLowerCase()] ?? "application/octet-stream",
        "X-Content-Type-Options": "nosniff",
      });
      if (request.method === "HEAD") {
        response.end();
        return;
      }
      fs.createReadStream(filePath).pipe(response);
    });
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.removeListener("error", reject);
      resolve(server);
    });
  });
}

module.exports = { resolveRequestPath, startStaticServer };
