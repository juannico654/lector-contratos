export function filterPdfDriveDocuments(documents) {
  return documents.filter(
    (document) =>
      typeof document?.id === "string" &&
      document.id.length > 0 &&
      typeof document.name === "string" &&
      document.name.length > 0 &&
      document.mimeType === "application/pdf",
  );
}
