import {
  FIELDS,
  classifyStatus,
  extractContract,
  filterContracts,
} from "./contracts.js";
import { filterPdfDriveDocuments } from "./drive.js";

const PDF_JS_VERSION = "4.10.38";
const PDF_JS_URL = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDF_JS_VERSION}/build/pdf.min.mjs`;
const PDF_WORKER_URL = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDF_JS_VERSION}/build/pdf.worker.min.mjs`;
const SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";
const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const DRIVE_API = "https://www.googleapis.com/drive/v3/files";

const elements = {
  pdfInput: document.querySelector("#pdf-input"),
  dropzone: document.querySelector("#dropzone"),
  fileCount: document.querySelector("#file-count"),
  fileList: document.querySelector("#file-list"),
  driveButton: document.querySelector("#drive-button"),
  analyzeButton: document.querySelector("#analyze-button"),
  clearFilesButton: document.querySelector("#clear-files-button"),
  googleButton: document.querySelector("#google-button"),
  connectionBadge: document.querySelector("#connection-badge"),
  configNotice: document.querySelector("#config-notice"),
  sheetUrl: document.querySelector("#sheet-url"),
  worksheetName: document.querySelector("#worksheet-name"),
  statusMessage: document.querySelector("#status-message"),
  resultsSection: document.querySelector("#results-section"),
  resultsSummary: document.querySelector("#results-summary"),
  visibleCount: document.querySelector("#visible-count"),
  searchFilter: document.querySelector("#search-filter"),
  contractorFilter: document.querySelector("#contractor-filter"),
  statusFilter: document.querySelector("#status-filter"),
  applyFiltersButton: document.querySelector("#apply-filters-button"),
  selectVisibleButton: document.querySelector("#select-visible-button"),
  deselectVisibleButton: document.querySelector("#deselect-visible-button"),
  selectionCount: document.querySelector("#selection-count"),
  sendButton: document.querySelector("#send-button"),
  tableHead: document.querySelector("#table-head"),
  tableBody: document.querySelector("#table-body"),
};

let pdfjs;
let records = [];
let visibleRecords = [];
let accessToken = "";
let tokenExpiresAt = 0;
let idSequence = 0;
let pickerApiPromise;
let loadingDriveFiles = false;
let pickerOpen = false;

const configuredClientId =
  window.CONTRACT_APP_CONFIG?.googleClientId?.trim() ?? "";
const configuredPickerApiKey =
  window.CONTRACT_APP_CONFIG?.googlePickerApiKey?.trim() ?? "";
const configuredProjectNumber =
  window.CONTRACT_APP_CONFIG?.googleProjectNumber?.trim() ?? "";
const configuredDriveFolderId =
  window.CONTRACT_APP_CONFIG?.googleDriveFolderId?.trim() ?? "";

if (!configuredClientId) {
  elements.configNotice.textContent =
    "Para conectar Google, configura el OAuth Client ID en config.js.";
} else if (!configuredPickerApiKey || !configuredProjectNumber) {
  elements.configNotice.textContent =
    "Para cargar PDF desde Drive, habilita Google Picker API y configura su API key y el número de proyecto en config.js.";
} else {
  elements.configNotice.hidden = true;
}
elements.googleButton.disabled = !configuredClientId;

function updateDriveButtonUi() {
  elements.driveButton.disabled = !accessToken || loadingDriveFiles || pickerOpen;
}

function setStatus(message, kind = "info") {
  elements.statusMessage.textContent = message;
  elements.statusMessage.className = `status-message ${kind}`;
  elements.statusMessage.hidden = false;
}

function clearStatus() {
  elements.statusMessage.hidden = true;
  elements.statusMessage.textContent = "";
}

function updateFileUi() {
  elements.fileCount.textContent = `${files.length} ${files.length === 1 ? "archivo" : "archivos"}`;
  elements.analyzeButton.disabled = files.length === 0;
  elements.clearFilesButton.disabled = files.length === 0;
  elements.fileList.replaceChildren();

  files.forEach((file, index) => {
    const item = document.createElement("li");
    item.className = "file-item";
    const icon = document.createElement("span");
    icon.className = "file-icon";
    icon.textContent = "PDF";
    const name = document.createElement("span");
    name.className = "file-name";
    name.title = file.name;
    name.textContent = file.name;
    const size = document.createElement("span");
    size.className = "file-size";
    size.textContent = `${(file.size / (1024 * 1024)).toFixed(2)} MB`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-file";
    remove.setAttribute("aria-label", `Quitar ${file.name}`);
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      files.splice(index, 1);
      updateFileUi();
    });
    item.append(icon, name, size, remove);
    elements.fileList.append(item);
  });
}

let files = [];

function addFiles(fileList) {
  const incoming = [...fileList];
  const invalidFiles = incoming.filter(
    (file) =>
      file.type !== "application/pdf" &&
      !file.name.toLocaleLowerCase("es").endsWith(".pdf"),
  );
  const validFiles = incoming.filter((file) => !invalidFiles.includes(file));

  if (invalidFiles.length) {
    setStatus(
      `Solo se aceptan PDF. Se omitieron: ${invalidFiles.map((file) => file.name).join(", ")}`,
      "error",
    );
  } else {
    clearStatus();
  }

  for (const file of validFiles) {
    if (!files.some((existing) => existing.name === file.name && existing.size === file.size)) {
      files.push(file);
    }
  }
  updateFileUi();
}

elements.pdfInput.addEventListener("change", (event) => {
  addFiles(event.target.files ?? []);
  event.target.value = "";
});

for (const eventName of ["dragenter", "dragover"]) {
  elements.dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    elements.dropzone.classList.add("drag-over");
  });
}
for (const eventName of ["dragleave", "drop"]) {
  elements.dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    elements.dropzone.classList.remove("drag-over");
  });
}
elements.dropzone.addEventListener("drop", (event) => {
  addFiles(event.dataTransfer?.files ?? []);
});
elements.clearFilesButton.addEventListener("click", () => {
  files = [];
  updateFileUi();
  clearStatus();
});

async function loadPdfJs() {
  if (!pdfjs) {
    pdfjs = await import(PDF_JS_URL);
    pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
  }
  return pdfjs;
}

async function extractPdfText(file) {
  const pdfLibrary = await loadPdfJs();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const document = await pdfLibrary.getDocument({ data: bytes }).promise;
  const pages = [];

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    const pageText = content.items
      .filter((item) => "str" in item)
      .map((item) => item.str)
      .join(" ");
    pages.push(pageText);
  }
  return pages.join("\n");
}

function updateContractorOptions() {
  const currentValue = elements.contractorFilter.value;
  const contractors = [...new Set(records.map((record) => record.data["Contratista"]))].sort(
    (a, b) => a.localeCompare(b, "es"),
  );
  elements.contractorFilter.replaceChildren(new Option("Todos", "Todos"));
  contractors.forEach((contractor) => {
    elements.contractorFilter.add(new Option(contractor, contractor));
  });
  if ([...elements.contractorFilter.options].some((option) => option.value === currentValue)) {
    elements.contractorFilter.value = currentValue;
  }
}

function renderSummary() {
  elements.resultsSummary.replaceChildren();
  const summary = [
    { value: records.length, label: "contratos" },
    {
      value: records.filter((record) => classifyStatus(record.data) === "Por verificar").length,
      label: "por verificar",
    },
    {
      value: new Set(records.map((record) => record.data["Contratista"])).size,
      label: "contratistas",
    },
  ];
  summary.forEach(({ value, label }) => {
    const card = document.createElement("div");
    card.className = "summary-card";
    const number = document.createElement("strong");
    number.textContent = String(value);
    const caption = document.createElement("span");
    caption.textContent = label;
    card.append(number, caption);
    elements.resultsSummary.append(card);
  });
}

function applyFilters() {
  visibleRecords = filterContracts(records, {
    search: elements.searchFilter.value,
    contractor: elements.contractorFilter.value,
    status: elements.statusFilter.value,
  });
  elements.visibleCount.textContent = `${visibleRecords.length} visibles`;
  renderTable();
  updateSelectionUi();
}

function renderTable() {
  const headerRow = document.createElement("tr");
  const selectHeader = document.createElement("th");
  selectHeader.className = "selection-cell";
  selectHeader.textContent = "Enviar";
  headerRow.append(selectHeader);
  FIELDS.forEach((field) => {
    const header = document.createElement("th");
    header.scope = "col";
    header.textContent = field;
    headerRow.append(header);
  });
  elements.tableHead.replaceChildren(headerRow);
  elements.tableBody.replaceChildren();

  visibleRecords.forEach((record) => {
    const row = document.createElement("tr");
    const selectionCell = document.createElement("td");
    selectionCell.className = "selection-cell";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = record.selected;
    checkbox.setAttribute("aria-label", `Enviar ${record.data["N° Contrato"]}`);
    checkbox.addEventListener("change", () => {
      record.selected = checkbox.checked;
      updateSelectionUi();
    });
    selectionCell.append(checkbox);
    row.append(selectionCell);

    FIELDS.forEach((field) => {
      const cell = document.createElement("td");
      const editor = document.createElement("textarea");
      editor.className = "table-edit";
      editor.setAttribute("aria-label", `${field}: ${record.data["N° Contrato"]}`);
      editor.value = record.data[field] ?? "";
      editor.rows = Math.max(2, Math.min(7, Math.ceil(editor.value.length / 28)));
      editor.addEventListener("input", () => {
        record.data[field] = editor.value;
        if (field === "Contratista" || field === "Estado Actual") {
          updateSelectionUi();
        }
      });
      cell.append(editor);
      row.append(cell);
    });
    elements.tableBody.append(row);
  });
}

function updateSelectionUi() {
  const selectedVisible = visibleRecords.filter((record) => record.selected);
  elements.selectionCount.textContent =
    `${selectedVisible.length} seleccionados para envío`;
  elements.sendButton.disabled =
    selectedVisible.length === 0 ||
    !elements.sheetUrl.value.trim() ||
    !elements.worksheetName.value.trim() ||
    !accessToken;
}

updateDriveButtonUi();
elements.applyFiltersButton.addEventListener("click", applyFilters);
elements.selectVisibleButton.addEventListener("click", () => {
  visibleRecords.forEach((record) => {
    record.selected = true;
  });
  renderTable();
  updateSelectionUi();
});
elements.deselectVisibleButton.addEventListener("click", () => {
  visibleRecords.forEach((record) => {
    record.selected = false;
  });
  renderTable();
  updateSelectionUi();
});
elements.sheetUrl.addEventListener("input", updateSelectionUi);
elements.worksheetName.addEventListener("input", updateSelectionUi);

elements.analyzeButton.addEventListener("click", async () => {
  elements.analyzeButton.disabled = true;
  elements.resultsSection.hidden = true;
  clearStatus();
  const extracted = [];
  const errors = [];

  for (const file of files) {
    setStatus(`Leyendo ${file.name}…`, "info");
    try {
      const text = await extractPdfText(file);
      const data = extractContract(text, file.name);
      data["N°"] = String(extracted.length + 1);
      extracted.push({
        id: `${Date.now()}-${idSequence++}`,
        sourceName: file.name,
        data,
        selected: true,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Error desconocido.";
      errors.push(`${file.name}: ${message}`);
    }
  }

  records = extracted;
  updateContractorOptions();
  renderSummary();
  elements.resultsSection.hidden = records.length === 0;
  applyFilters();
  elements.analyzeButton.disabled = files.length === 0;

  if (errors.length) {
    setStatus(`No se pudieron leer algunos archivos:\n${errors.join("\n")}`, "error");
  } else if (records.length) {
    setStatus(
      `Se analizaron ${records.length} ${records.length === 1 ? "contrato" : "contratos"}. Revisa los campos antes de enviarlos.`,
      "success",
    );
  } else {
    setStatus("No se encontraron contratos compatibles.", "error");
  }
});

function requestGoogleToken() {
  return new Promise((resolve, reject) => {
    const identity = window.google?.accounts?.oauth2;
    if (!identity) {
      reject(new Error("No se pudo cargar el servicio de inicio de sesión de Google."));
      return;
    }
    const tokenClient = identity.initTokenClient({
      client_id: configuredClientId,
      scope: `${SHEETS_SCOPE} ${DRIVE_FILE_SCOPE}`,
      callback: (response) => {
        if (response.error) {
          reject(new Error(`Google no autorizó el acceso: ${response.error}`));
          return;
        }
        accessToken = response.access_token;
        tokenExpiresAt = Date.now() + Number(response.expires_in ?? 3600) * 1000;
        updateDriveButtonUi();
        resolve(accessToken);
      },
      error_callback: (error) => {
        reject(new Error(error.message || "No se pudo completar el inicio de sesión."));
      },
    });
    tokenClient.requestAccessToken({ prompt: accessToken ? "" : "consent" });
  });
}

elements.googleButton.addEventListener("click", async () => {
  if (!configuredClientId) {
    setStatus("Falta configurar el OAuth Client ID de Google en config.js.", "error");
    return;
  }
  elements.googleButton.disabled = true;
  try {
    await requestGoogleToken();
    elements.connectionBadge.textContent = "Google conectado";
    elements.connectionBadge.classList.add("connected");
    elements.connectionBadge.disabled = false;
    elements.connectionBadge.setAttribute("aria-label", "Cerrar sesión de Google");
    elements.googleButton.textContent = "Conectar otra vez";
    setStatus(
      "Sesión autorizada. Ya puedes cargar PDF desde Drive y enviar filas seleccionadas.",
      "success",
    );
    updateSelectionUi();
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo iniciar sesión.";
    setStatus(message, "error");
  } finally {
    elements.googleButton.disabled = false;
  }
});

function loadGooglePicker() {
  if (window.google?.picker) return Promise.resolve();
  if (pickerApiPromise) return pickerApiPromise;

  pickerApiPromise = new Promise((resolve, reject) => {
    const loadPickerLibrary = () => {
      if (!window.gapi?.load) {
        reject(new Error("No se pudo inicializar la API de Google."));
        return;
      }
      window.gapi.load("picker", {
        callback: resolve,
        onerror: () => reject(new Error("No se pudo cargar Google Picker.")),
        timeout: 10_000,
        ontimeout: () => reject(new Error("Google Picker tardó demasiado en cargar.")),
      });
    };

    if (window.gapi?.load) {
      loadPickerLibrary();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://apis.google.com/js/api.js";
    script.async = true;
    script.onload = loadPickerLibrary;
    script.onerror = () => reject(new Error("No se pudo cargar la API de Google."));
    document.head.append(script);
  }).catch((error) => {
    pickerApiPromise = undefined;
    throw error;
  });

  return pickerApiPromise;
}

function showGooglePicker() {
  const view = new window.google.picker.DocsView(window.google.picker.ViewId.DOCS);
  view.setMimeTypes("application/pdf");
  if (configuredDriveFolderId) view.setParent(configuredDriveFolderId);

  const picker = new window.google.picker.PickerBuilder()
    .setDeveloperKey(configuredPickerApiKey)
    .setAppId(configuredProjectNumber)
    .setOAuthToken(accessToken)
    .addView(view)
    .enableFeature(window.google.picker.Feature.MULTISELECT_ENABLED)
    .setCallback(handleGooglePickerResponse)
    .build();
  picker.setVisible(true);
}

async function downloadDrivePdf(document) {
  const response = await fetch(
    `${DRIVE_API}/${encodeURIComponent(document.id)}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!response.ok) {
    const body = await response.text();
    let detail = `${response.status} ${response.statusText}`;
    if (body) {
      try {
        detail = JSON.parse(body).error?.message ?? detail;
      } catch {
        detail = body.slice(0, 300);
      }
    }
    throw new Error(`${document.name}: ${detail}`);
  }

  const content = await response.blob();
  if (!content.size) throw new Error(`${document.name}: Google devolvió un archivo vacío.`);
  return new File([content], document.name, { type: "application/pdf" });
}

async function handleGooglePickerResponse(data) {
  pickerOpen = false;
  updateDriveButtonUi();
  if (data.action !== window.google.picker.Action.PICKED) return;
  const selectedDocuments = data[window.google.picker.Response.DOCUMENTS] ?? [];
  const pdfDocuments = filterPdfDriveDocuments(selectedDocuments);
  if (!pdfDocuments.length) {
    setStatus("No se seleccionaron archivos PDF válidos.", "error");
    return;
  }

  loadingDriveFiles = true;
  updateDriveButtonUi();
  const downloadedFiles = [];
  const errors = [];
  try {
    for (const document of pdfDocuments) {
      setStatus(`Descargando ${document.name} desde Google Drive…`, "info");
      try {
        downloadedFiles.push(await downloadDrivePdf(document));
      } catch (error) {
        errors.push(
          error instanceof Error ? error.message : `${document.name}: error desconocido.`,
        );
      }
    }

    if (downloadedFiles.length) addFiles(downloadedFiles);
    if (errors.length) {
      setStatus(
        `${downloadedFiles.length} PDF cargados. No se pudieron descargar: ${errors.join("; ")}`,
        "error",
      );
    } else {
      setStatus(
        `Se cargaron ${downloadedFiles.length} PDF desde Google Drive. Puedes analizarlos ahora.`,
        "success",
      );
    }
  } finally {
    loadingDriveFiles = false;
    updateDriveButtonUi();
  }
}

elements.driveButton.addEventListener("click", async () => {
  if (!configuredPickerApiKey || !configuredProjectNumber) {
    setStatus(
      "Falta configurar Google Picker API, la API key y el número de proyecto en config.js.",
      "error",
    );
    return;
  }
  if (!accessToken || Date.now() >= tokenExpiresAt - 30_000) {
    setStatus("La sesión de Google expiró. Vuelve a conectar tu cuenta.", "error");
    return;
  }

  elements.driveButton.disabled = true;
  pickerOpen = true;
  try {
    await loadGooglePicker();
    showGooglePicker();
  } catch (error) {
    pickerOpen = false;
    const message = error instanceof Error ? error.message : "No se pudo abrir Google Picker.";
    setStatus(message, "error");
    updateDriveButtonUi();
  }
});

function getSpreadsheetId(value) {
  const input = value.trim();
  const urlMatch = input.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (urlMatch) return urlMatch[1];
  if (/^[a-zA-Z0-9_-]+$/.test(input)) return input;
  throw new Error("Ingresa el enlace de Google Sheets o el ID de la hoja.");
}

async function sheetsRequest(path, options = {}) {
  if (!accessToken || Date.now() >= tokenExpiresAt - 30_000) {
    throw new Error("La sesión de Google expiró. Vuelve a conectar tu cuenta.");
  }
  const response = await fetch(`${SHEETS_API}/${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const detail = body.error?.message ?? `${response.status} ${response.statusText}`;
    throw new Error(`Google Sheets respondió con un error: ${detail}`);
  }
  return response.status === 204 ? null : response.json();
}

function quotedRange(sheetTitle, range) {
  return `${encodeURIComponent(`'${sheetTitle.replaceAll("'", "''")}'!${range}`)}`;
}

async function getSpreadsheetMetadata(spreadsheetId) {
  const fields = encodeURIComponent(
    "sheets(properties(sheetId,title,gridProperties(rowCount)),basicFilter)",
  );
  return sheetsRequest(`${spreadsheetId}?fields=${fields}`);
}

async function getOrCreateWorksheet(spreadsheetId, worksheetName) {
  let metadata = await getSpreadsheetMetadata(spreadsheetId);
  let worksheet = metadata.sheets?.find(
    (sheet) => sheet.properties?.title === worksheetName,
  );
  if (worksheet) return { worksheet, metadata };

  await sheetsRequest(`${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [{ addSheet: { properties: { title: worksheetName } } }],
    }),
  });
  metadata = await getSpreadsheetMetadata(spreadsheetId);
  worksheet = metadata.sheets?.find(
    (sheet) => sheet.properties?.title === worksheetName,
  );
  if (!worksheet) throw new Error(`No se pudo crear la pestaña "${worksheetName}".`);
  return { worksheet, metadata };
}

async function readSheetValues(spreadsheetId, worksheetName) {
  const range = quotedRange(worksheetName, "A1:P");
  const result = await sheetsRequest(
    `${spreadsheetId}/values/${range}?valueRenderOption=FORMATTED_VALUE`,
  );
  return result.values ?? [];
}

async function writeSheetValues(spreadsheetId, worksheetName, range, values) {
  return sheetsRequest(
    `${spreadsheetId}/values/${quotedRange(worksheetName, range)}?valueInputOption=RAW`,
    {
      method: "PUT",
      body: JSON.stringify({ majorDimension: "ROWS", values }),
    },
  );
}

async function enableSheetFilters(spreadsheetId, worksheet) {
  if (worksheet.basicFilter) return;
  const sheetId = worksheet.properties.sheetId;
  const rowCount = worksheet.properties.gridProperties?.rowCount ?? 1000;
  await sheetsRequest(`${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [
        {
          setBasicFilter: {
            filter: {
              range: {
                sheetId,
                startRowIndex: 0,
                endRowIndex: rowCount,
                startColumnIndex: 0,
                endColumnIndex: FIELDS.length,
              },
            },
          },
        },
      ],
    }),
  });
}

async function syncSelectedRecords(selectedRecords) {
  const spreadsheetId = getSpreadsheetId(elements.sheetUrl.value);
  const worksheetName = elements.worksheetName.value.trim();
  if (!worksheetName) throw new Error("Indica el nombre de la pestaña destino.");

  const { worksheet } = await getOrCreateWorksheet(spreadsheetId, worksheetName);
  let existing = await readSheetValues(spreadsheetId, worksheetName);
  if (existing.length === 0 || !existing[0]?.some((cell) => String(cell).trim())) {
    await writeSheetValues(spreadsheetId, worksheetName, "A1:P1", [FIELDS]);
    existing = [FIELDS];
  } else if (!FIELDS.every((field, index) => existing[0]?.[index] === field)) {
    throw new Error(
      "La primera fila de la pestaña no coincide con los 16 encabezados esperados.",
    );
  }

  const existingRows = new Map();
  let nextNumber = 1;
  existing.slice(1).forEach((row, index) => {
    const contractNumber = String(row[3] ?? "").trim();
    if (contractNumber && contractNumber !== "No indicado en el documento") {
      existingRows.set(contractNumber, index + 2);
    }
    const rowNumber = Number.parseInt(String(row[0] ?? ""), 10);
    if (Number.isFinite(rowNumber)) nextNumber = Math.max(nextNumber, rowNumber + 1);
  });

  const appendRows = [];
  let updated = 0;
  for (const record of selectedRecords) {
    const values = FIELDS.map((field) => String(record.data[field] ?? ""));
    const contractNumber = values[3].trim();
    const rowIndex = existingRows.get(contractNumber);
    if (rowIndex) {
      values[0] = String(rowIndex - 1);
      await writeSheetValues(
        spreadsheetId,
        worksheetName,
        `A${rowIndex}:P${rowIndex}`,
        [values],
      );
      updated += 1;
    } else {
      values[0] = String(nextNumber++);
      appendRows.push(values);
    }
  }

  if (appendRows.length) {
    const range = quotedRange(worksheetName, "A1:P");
    await sheetsRequest(
      `${spreadsheetId}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      {
        method: "POST",
        body: JSON.stringify({ majorDimension: "ROWS", values: appendRows }),
      },
    );
  }
  await enableSheetFilters(spreadsheetId, worksheet);
  return { appended: appendRows.length, updated };
}

elements.sendButton.addEventListener("click", async () => {
  const selectedRecords = visibleRecords.filter((record) => record.selected);
  if (!selectedRecords.length) {
    setStatus("Selecciona al menos una fila visible para enviar.", "error");
    return;
  }
  elements.sendButton.disabled = true;
  elements.sendButton.textContent = "Enviando…";
  try {
    const result = await syncSelectedRecords(selectedRecords);
    setStatus(
      `Carga completada: ${result.appended} filas agregadas y ${result.updated} actualizadas.`,
      "success",
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo completar la carga.";
    setStatus(message, "error");
  } finally {
    elements.sendButton.innerHTML = 'Enviar selección a Sheets <span aria-hidden="true">↗</span>';
    updateSelectionUi();
  }
});

elements.connectionBadge.addEventListener("click", () => {
  if (!accessToken) return;
  window.google?.accounts?.oauth2?.revoke(accessToken, () => {
    accessToken = "";
    tokenExpiresAt = 0;
    updateDriveButtonUi();
    elements.connectionBadge.textContent = "Sin conectar";
    elements.connectionBadge.classList.remove("connected");
    elements.connectionBadge.disabled = true;
    elements.connectionBadge.setAttribute("aria-label", "Estado de conexión con Google");
    elements.googleButton.textContent = "Conectar con Google";
    updateSelectionUi();
    setStatus("Se cerró la sesión de Google.", "info");
  });
});
