import test from "node:test";
import assert from "node:assert/strict";

import {
  attachSourceName,
  collectDroppedFiles,
  getSourceName,
  mergePdfFiles,
} from "../file-selection.js";

function fileEntry(file) {
  return {
    isFile: true,
    name: file.name,
    file(resolve) {
      resolve(file);
    },
  };
}

function directoryEntry(name, batches) {
  let batchIndex = 0;
  return {
    isDirectory: true,
    name,
    createReader() {
      return {
        readEntries(resolve) {
          resolve(batches[batchIndex++] ?? []);
        },
      };
    },
  };
}

test("collects PDFs recursively from a dropped folder and preserves their paths", async () => {
  const firstPdf = { name: "contrato.pdf", type: "application/pdf", size: 100 };
  const nestedPdf = { name: "anexo.pdf", type: "application/pdf", size: 200 };
  const note = { name: "notas.txt", type: "text/plain", size: 10 };
  const nested = directoryEntry("Anexos", [
    [fileEntry(nestedPdf), fileEntry(note)],
    [],
  ]);
  const folder = directoryEntry("Lote", [
    [fileEntry(firstPdf), nested],
    [],
  ]);

  const files = await collectDroppedFiles({
    items: [{ webkitGetAsEntry: () => folder }],
    files: [],
  });

  assert.deepEqual(files.map(getSourceName), [
    "Lote/contrato.pdf",
    "Lote/Anexos/anexo.pdf",
    "Lote/Anexos/notas.txt",
  ]);
});

test("falls back to the dropped file list when directory entries are unavailable", async () => {
  const pdf = { name: "contrato.pdf", type: "application/pdf", size: 100 };
  const files = await collectDroppedFiles({
    items: [{ webkitGetAsEntry: () => null, getAsFile: () => pdf }],
    files: [pdf],
  });

  assert.deepEqual(files, [pdf]);
});

test("reports errors while reading a dropped folder", async () => {
  const folder = {
    isDirectory: true,
    name: "Privada",
    createReader() {
      return {
        readEntries(_resolve, reject) {
          reject(new Error("Permiso denegado"));
        },
      };
    },
  };

  await assert.rejects(
    collectDroppedFiles({
      items: [{ webkitGetAsEntry: () => folder }],
      files: [],
    }),
    /Permiso denegado/,
  );
});

test("adds multiple PDFs from folders and keeps same-named files in separate folders", () => {
  const first = {
    name: "contrato.pdf",
    type: "application/pdf",
    size: 100,
    lastModified: 1,
    webkitRelativePath: "Lote A/contrato.pdf",
  };
  const second = {
    ...first,
    webkitRelativePath: "Lote B/contrato.pdf",
  };
  const result = mergePdfFiles([], [first, second]);

  assert.equal(result.files.length, 2);
  assert.equal(result.added.length, 2);
  assert.equal(getSourceName(second), "Lote B/contrato.pdf");
});

test("ignores non-PDFs and avoids adding the same selected PDF twice", () => {
  const pdf = { name: "contrato.pdf", type: "application/pdf", size: 100 };
  const result = mergePdfFiles([pdf], [
    pdf,
    { name: "not-a-pdf.txt", type: "text/plain", size: 10 },
  ]);

  assert.equal(result.files.length, 1);
  assert.equal(result.added.length, 0);
  assert.equal(result.ignored, 1);
});

test("records a source path for downloaded Drive files", () => {
  const file = new File(["pdf"], "contrato.pdf", { type: "application/pdf" });
  attachSourceName(file, "Drive/Proveedor/contrato.pdf");
  assert.equal(getSourceName(file), "Drive/Proveedor/contrato.pdf");
});
