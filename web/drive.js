const DRIVE_API = "https://www.googleapis.com/drive/v3/files";
const FOLDER_MIME_TYPE = "application/vnd.google-apps.folder";
const PDF_MIME_TYPE = "application/pdf";

export function uniqueDriveDocuments(documents) {
  return [...new Map(documents.map((document) => [document.id, document])).values()];
}

export async function listDriveItems(
  { folderId = "", location = "myDrive", pageToken = "", searchTerm = "" },
  accessToken,
  fetchImpl = fetch,
) {
  const escapeQueryValue = (value) => value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const parentQuery = folderId
    ? `'${escapeQueryValue(folderId)}' in parents`
    : location === "sharedWithMe"
      ? "sharedWithMe"
      : location === "myDrive"
        ? "'root' in parents"
        : "";
  if (!parentQuery) throw new Error("La ubicación de Google Drive no es válida.");

  const nameQuery = searchTerm.trim()
    ? ` and name contains '${escapeQueryValue(searchTerm.trim())}'`
    : "";
  const params = new URLSearchParams({
    q: `(${parentQuery}) and trashed = false${nameQuery} and (mimeType = '${FOLDER_MIME_TYPE}' or mimeType = '${PDF_MIME_TYPE}')`,
    fields: "nextPageToken,files(id,name,mimeType,parents,driveId)",
    pageSize: "100",
    orderBy: "name",
    corpora: "user",
    spaces: "drive",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });
  if (pageToken) params.set("pageToken", pageToken);

  const response = await fetchImpl(`${DRIVE_API}?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `No se pudieron cargar elementos de Drive: ${detail || `${response.status} ${response.statusText}`}`,
    );
  }

  const result = await response.json();
  return {
    files: result.files ?? [],
    nextPageToken: result.nextPageToken ?? "",
  };
}

export async function listAllDriveItems(query, accessToken, fetchImpl = fetch) {
  const items = [];
  let pageToken = "";
  do {
    const result = await listDriveItems(
      { ...query, pageToken },
      accessToken,
      fetchImpl,
    );
    items.push(...result.files);
    pageToken = result.nextPageToken;
  } while (pageToken);
  return items;
}

export async function listDriveFolderPdfs(folder, accessToken, fetchImpl = fetch) {
  const visited = new Set();

  async function visit(folderId, folderPath) {
    if (visited.has(folderId)) return [];
    visited.add(folderId);

    const files = [];
    let pageToken = "";
    do {
      const params = new URLSearchParams({
        q: `'${folderId}' in parents and trashed = false`,
        fields: "nextPageToken,files(id,name,mimeType)",
        pageSize: "1000",
        supportsAllDrives: "true",
        includeItemsFromAllDrives: "true",
      });
      if (pageToken) params.set("pageToken", pageToken);
      const response = await fetchImpl(
        `https://www.googleapis.com/drive/v3/files?${params}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      if (!response.ok) {
        const detail = await response.text();
        throw new Error(
          `No se pudo listar la carpeta "${folderPath}": ${detail || `${response.status} ${response.statusText}`}`,
        );
      }

      const result = await response.json();
      for (const item of result.files ?? []) {
        const sourceName = `${folderPath}/${item.name}`;
        if (item.mimeType === "application/pdf") {
          files.push({ ...item, sourceName });
        } else if (item.mimeType === "application/vnd.google-apps.folder") {
          files.push(...(await visit(item.id, sourceName)));
        }
      }
      pageToken = result.nextPageToken ?? "";
    } while (pageToken);

    return files;
  }

  return visit(folder.id, folder.name);
}
