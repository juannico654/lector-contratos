import test from "node:test";
import assert from "node:assert/strict";

import {
  listAllDriveItems,
  listDriveItems,
  listDriveFolderPdfs,
  uniqueDriveDocuments,
} from "../drive.js";

test("deduplicates Drive items by ID while preserving different files with the same name", () => {
  const first = { id: "a", name: "contrato.pdf" };
  const duplicate = { id: "a", name: "contrato.pdf" };
  const second = { id: "b", name: "contrato.pdf" };
  assert.deepEqual(uniqueDriveDocuments([first, duplicate, second]), [first, second]);
});

test("lists folders and PDFs at the root of My Drive", async () => {
  let requestUrl;
  let authorization;
  const expectedFiles = [{ id: "folder-1", name: "Carpeta", mimeType: "application/vnd.google-apps.folder" }];
  const result = await listDriveItems(
    { location: "myDrive" },
    "access-token",
    async (input, options) => {
      requestUrl = new URL(input);
      authorization = options.headers.Authorization;
      return { ok: true, json: async () => ({ files: expectedFiles, nextPageToken: "page-2" }) };
    },
  );

  assert.equal(authorization, "Bearer access-token");
  assert.match(requestUrl.searchParams.get("q"), /'root' in parents/);
  assert.match(requestUrl.searchParams.get("q"), /application\/vnd\.google-apps\.folder/);
  assert.equal(requestUrl.searchParams.get("supportsAllDrives"), "true");
  assert.deepEqual(result, { files: expectedFiles, nextPageToken: "page-2" });
});

test("lists shared-with-me items and continues pagination", async () => {
  let requestUrl;
  const result = await listDriveItems(
    { location: "sharedWithMe", pageToken: "page-2" },
    "access-token",
    async (input) => {
      requestUrl = new URL(input);
      return { ok: true, json: async () => ({ files: [] }) };
    },
  );

  assert.match(requestUrl.searchParams.get("q"), /sharedWithMe/);
  assert.equal(requestUrl.searchParams.get("pageToken"), "page-2");
  assert.deepEqual(result, { files: [], nextPageToken: "" });
});

test("select-all source listing collects every page and escapes search text", async () => {
  const pageTokens = [];
  const items = await listAllDriveItems(
    { location: "myDrive", searchTerm: "O'Brien" },
    "access-token",
    async (input) => {
      const url = new URL(input);
      pageTokens.push(url.searchParams.get("pageToken"));
      assert.match(url.searchParams.get("q"), /name contains 'O\\'Brien'/);
      return {
        ok: true,
        json: async () =>
          pageTokens.length === 1
            ? { files: [{ id: "pdf-1" }], nextPageToken: "page-2" }
            : { files: [{ id: "pdf-2" }] },
      };
    },
  );

  assert.deepEqual(pageTokens, [null, "page-2"]);
  assert.deepEqual(items.map((item) => item.id), ["pdf-1", "pdf-2"]);
});

test("lists the contents of a selected folder and reports Drive API errors", async () => {
  let requestUrl;
  await listDriveItems(
    { folderId: "folder-1", location: "sharedWithMe" },
    "access-token",
    async (input) => {
      requestUrl = new URL(input);
      return { ok: true, json: async () => ({ files: [] }) };
    },
  );
  assert.match(requestUrl.searchParams.get("q"), /'folder-1' in parents/);

  await assert.rejects(
    listDriveItems(
      { location: "myDrive" },
      "token",
      async () => ({ ok: false, status: 403, statusText: "Forbidden", text: async () => "" }),
    ),
    /No se pudieron cargar elementos de Drive: 403 Forbidden/,
  );
});

test("lists PDF files recursively from a selected Drive folder", async () => {
  const tree = {
    root: {
      files: [
        { id: "pdf-1", name: "uno.pdf", mimeType: "application/pdf" },
        { id: "nested", name: "Anexos", mimeType: "application/vnd.google-apps.folder" },
      ],
    },
    nested: {
      files: [{ id: "pdf-2", name: "dos.pdf", mimeType: "application/pdf" }],
    },
  };
  const requests = [];
  const fetchImpl = async (input, options) => {
    const url = new URL(input);
    const folderId = url.searchParams.get("q").match(/^'([^']+)'/)[1];
    requests.push({ folderId, authorization: options.headers.Authorization });
    return {
      ok: true,
      json: async () => tree[folderId],
    };
  };

  const files = await listDriveFolderPdfs(
    { id: "root", name: "Contratos" },
    "access-token",
    fetchImpl,
  );
  assert.deepEqual(
    files.map(({ id, sourceName }) => [id, sourceName]),
    [
      ["pdf-1", "Contratos/uno.pdf"],
      ["pdf-2", "Contratos/Anexos/dos.pdf"],
    ],
  );
  assert.deepEqual(requests.map(({ folderId }) => folderId), ["root", "nested"]);
  assert.ok(requests.every(({ authorization }) => authorization === "Bearer access-token"));
});

test("reports Drive folder listing errors instead of hiding them", async () => {
  await assert.rejects(
    listDriveFolderPdfs(
      { id: "forbidden", name: "Privada" },
      "token",
      async () => ({ ok: false, status: 403, statusText: "Forbidden", text: async () => "" }),
    ),
    /No se pudo listar la carpeta "Privada": 403 Forbidden/,
  );
});
