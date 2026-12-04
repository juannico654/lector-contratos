function isPdf(file) {
  return (
    file?.type === "application/pdf" ||
    (typeof file?.name === "string" && file.name.toLocaleLowerCase("es").endsWith(".pdf"))
  );
}

export function getSourceName(file) {
  return file?.sourceName || file?.webkitRelativePath || file?.name || "PDF sin nombre";
}

export function mergePdfFiles(existingFiles, incomingFiles) {
  const files = [...existingFiles];
  const keys = new Set(
    files.map((file) => `${getSourceName(file)}\u0000${file.size}\u0000${file.lastModified ?? ""}`),
  );
  const added = [];
  let ignored = 0;

  for (const file of incomingFiles) {
    if (!isPdf(file)) {
      ignored += 1;
      continue;
    }

    const key = `${getSourceName(file)}\u0000${file.size}\u0000${file.lastModified ?? ""}`;
    if (keys.has(key)) continue;
    keys.add(key);
    files.push(file);
    added.push(file);
  }

  return { files, added, ignored };
}

export function attachSourceName(file, sourceName) {
  Object.defineProperty(file, "sourceName", {
    configurable: true,
    value: sourceName,
  });
  return file;
}

function readFileEntry(entry, sourceName) {
  return new Promise((resolve, reject) => {
    entry.file(
      (file) => resolve(attachSourceName(file, sourceName)),
      reject,
    );
  });
}

async function readDroppedEntry(entry, sourceName) {
  if (entry.isFile) {
    return [await readFileEntry(entry, sourceName)];
  }
  if (!entry.isDirectory) {
    throw new Error(`No se puede leer el elemento arrastrado "${sourceName}".`);
  }

  const reader = entry.createReader();
  const children = [];
  while (true) {
    const batch = await new Promise((resolve, reject) => {
      reader.readEntries(resolve, reject);
    });
    if (!batch.length) break;
    children.push(...batch);
  }

  const nestedFiles = await Promise.all(
    children.map((child) =>
      readDroppedEntry(child, `${sourceName}/${child.name}`),
    ),
  );
  return nestedFiles.flat();
}

export async function collectDroppedFiles(dataTransfer) {
  const items = Array.from(dataTransfer?.items ?? []);
  const entries = [];
  const fallbackFiles = [];

  for (const item of items) {
    const entry = item.webkitGetAsEntry?.();
    if (entry) {
      entries.push(entry);
      continue;
    }

    const file = item.getAsFile?.();
    if (file) fallbackFiles.push(file);
  }

  if (!entries.length) {
    const files = Array.from(dataTransfer?.files ?? []);
    return files.length ? files : fallbackFiles;
  }

  const entryFiles = await Promise.all(
    entries.map((entry) =>
      readDroppedEntry(entry, entry.fullPath?.replace(/^\/+/, "") || entry.name),
    ),
  );
  return [...entryFiles.flat(), ...fallbackFiles];
}
