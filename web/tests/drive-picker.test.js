import test from "node:test";
import assert from "node:assert/strict";

import { filterPdfDriveDocuments } from "../drive.js";

test("keeps only identified PDF documents selected from Drive", () => {
  const pdf = { id: "pdf-1", name: "contrato.pdf", mimeType: "application/pdf" };
  const selected = filterPdfDriveDocuments([
    pdf,
    { id: "doc-1", name: "documento", mimeType: "application/vnd.google-apps.document" },
    { id: "image-1", name: "scan.pdf", mimeType: "image/png" },
    { name: "missing-id.pdf", mimeType: "application/pdf" },
    null,
  ]);

  assert.deepEqual(selected, [pdf]);
});
