import {
  FIELDS,
  classifyStatus,
  extractContract,
  filterContracts,
} from "./contracts.js";
import {
  listAllDriveItems,
  listDriveItems,
  listDriveFolderPdfs,
  uniqueDriveDocuments,
} from "./drive.js";
import {
  attachSourceName,
  collectDroppedFiles,
  getSourceName,
  mergePdfFiles,
} from "./file-selection.js";

const PDF_JS_VERSION = "4.10.38";
const PDF_JS_URL = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDF_JS_VERSION}/build/pdf.min.mjs`;
const PDF_WORKER_URL = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDF_JS_VERSION}/build/pdf.worker.min.mjs`;
const TESSERACT_VERSION = "7.0.0";
const TESSERACT_URL = "/vendor/tesseract/tesseract.esm.min.js";
const TESSERACT_WORKER_URL = "/vendor/tesseract/worker.min.js";
const TESSERACT_CORE_URL = "/vendor/tesseract-core/";
const TESSERACT_LANG_URL = "https://tessdata.projectnaptha.com/4.0.0";
const SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";
const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const DRIVE_READONLY_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
const DRIVE_API = "https://www.googleapis.com/drive/v3/files";

const elements = {
  pdfInput: document.querySelector("#pdf-input"),
  dropzone: document.querySelector("#dropzone"),
  folderInput: document.querySelector("#folder-input"),
  folderButton: document.querySelector("#folder-button"),
  fileCount: document.querySelector("#file-count"),
  fileList: document.querySelector("#file-list"),
  driveButton: document.querySelector("#drive-button"),
  driveDialog: document.querySelector("#drive-dialog"),
  driveCloseButton: document.querySelector("#drive-close-button"),
  driveCancelButton: document.querySelector("#drive-cancel-button"),
  driveMyDriveTab: document.querySelector("#drive-my-drive-tab"),
  driveSharedTab: document.querySelector("#drive-shared-tab"),
  driveBreadcrumbs: document.querySelector("#drive-breadcrumbs"),
  driveSearchForm: document.querySelector("#drive-search-form"),
  driveSearchInput: document.querySelector("#drive-search-input"),
  driveSearchClearButton: document.querySelector("#drive-search-clear"),
  driveDialogStatus: document.querySelector("#drive-dialog-status"),
  driveItems: document.querySelector("#drive-items"),
  driveSelectAllButton: document.querySelector("#drive-select-all"),
  driveLoadMoreButton: document.querySelector("#drive-load-more"),
  driveSelectedCount: document.querySelector("#drive-selected-count"),
  driveAddButton: document.querySelector("#drive-add-button"),
  analyzeButton: document.querySelector("#analyze-button"),
  clearFilesButton: document.querySelector("#clear-files-button"),
  googleButton: document.querySelector("#google-button"),
  connectionBadge: document.querySelector("#connection-badge"),
  configNotice: document.querySelector("#config-notice"),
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
let tesseractModule;
let records = [];
let visibleRecords = [];
let accessToken = "";
let tokenExpiresAt = 0;
let idSequence = 0;
let loadingDriveFiles = false;
let driveBrowserLoading = false;
let driveLocation = "myDrive";
let drivePath = [];
let driveSearchTerm = "";
let driveNextPageToken = "";
let selectedDrivePdfs = new Map();
let selectedDriveFolders = new Map();
let destinationConfig = { spreadsheetId: "", worksheetName: "" };
let destinationConfigError = "";
let destinationConfigLoaded = false;

const configuredClientId =
  window.CONTRACT_APP_CONFIG?.googleClientId?.trim() ?? "";

elements.googleButton.disabled = !configuredClientId;

function updateConfigurationNotice() {
  const notices = [];
  if (!configuredClientId) {
    notices.push("Para conectar Google, configura el OAuth Client ID en config.js.");
  }
  if (destinationConfigError) {
    notices.push(destinationConfigError);
  } else if (destinationConfigLoaded && !destinationConfig.spreadsheetId) {
    notices.push(
      "Falta configurar el destino de Sheets en desktop/backend-config.json para habilitar el envío.",
    );
  }
  elements.configNotice.textContent = notices.join(" ");
  elements.configNotice.hidden = notices.length === 0;
}

async function loadDestinationConfig() {
  try {
    const response = await fetch("/api/config", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`El backend respondió ${response.status} al cargar la configuración.`);
    }
    const config = await response.json();
    if (
      typeof config.spreadsheetId !== "string" ||
      typeof config.worksheetName !== "string"
    ) {
      throw new Error("La configuración de destino recibida del backend no es válida.");
    }
    if (
      config.spreadsheetId &&
      !/^[a-zA-Z0-9_-]+$/.test(config.spreadsheetId)
    ) {
      throw new Error("CONTRACTS_SPREADSHEET_ID debe contener el ID de la hoja, no su URL.");
    }
    destinationConfig = config;
  } catch (error) {
    destinationConfigError =
      error instanceof Error
        ? error.message
        : "No se pudo cargar la configuración de Google Sheets desde el backend.";
  } finally {
    destinationConfigLoaded = true;
    updateConfigurationNotice();
    updateSelectionUi();
  }
}

updateConfigurationNotice();
loadDestinationConfig();

function updateDriveButtonUi() {
  elements.driveButton.disabled =
    !accessToken || loadingDriveFiles || driveBrowserLoading || elements.driveDialog.open;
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
    const sourceName = getSourceName(file);
    name.title = sourceName;
    name.textContent = sourceName;
    const size = document.createElement("span");
    size.className = "file-size";
    size.textContent = `${(file.size / (1024 * 1024)).toFixed(2)} MB`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-file";
    remove.setAttribute("aria-label", `Quitar ${sourceName}`);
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
  const result = mergePdfFiles(files, [...fileList]);
  files = result.files;
  updateFileUi();
  if (!result.added.length && result.ignored) {
    setStatus("No se encontraron archivos PDF en la selección.", "error");
  } else if (result.ignored) {
    setStatus(
      `Se agregaron ${result.added.length} PDF; se omitieron ${result.ignored} elementos que no son PDF.`,
      "info",
    );
  } else if (result.added.length) {
    setStatus(
      `Se agregaron ${result.added.length} PDF. Total en la lista: ${files.length}.`,
      "success",
    );
  }
}

elements.pdfInput.addEventListener("change", (event) => {
  addFiles(event.target.files ?? []);
  event.target.value = "";
});
elements.folderButton.addEventListener("click", () => elements.folderInput.click());
elements.folderInput.addEventListener("change", (event) => {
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
elements.dropzone.addEventListener("drop", async (event) => {
  try {
    const droppedFiles = await collectDroppedFiles(event.dataTransfer);
    if (!droppedFiles.length) {
      setStatus("No se encontraron archivos accesibles en el elemento arrastrado.", "error");
      return;
    }
    addFiles(droppedFiles);
  } catch (error) {
    const detail =
      error instanceof Error ? error.message : "Error desconocido al leer la carpeta.";
    setStatus(`No se pudo leer el elemento arrastrado: ${detail}`, "error");
  }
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

async function createOcrWorker() {
  if (!tesseractModule) tesseractModule = import(TESSERACT_URL);
  const module = await tesseractModule;
  const createWorker = module.createWorker ?? module.default?.createWorker;
  if (typeof createWorker !== "function") {
    throw new Error("No se encontró el iniciador del motor OCR local.");
  }
  return createWorker("spa", 1, {
    workerPath: TESSERACT_WORKER_URL,
    corePath: TESSERACT_CORE_URL,
    langPath: TESSERACT_LANG_URL,
    gzip: true,
  });
}

async function extractPdfText(file, getOcrWorker, onOcrProgress) {
  const pdfLibrary = await loadPdfJs();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdfDocument = await pdfLibrary.getDocument({ data: bytes }).promise;
  const pages = [];

  for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber += 1) {
    const page = await pdfDocument.getPage(pageNumber);
    const content = await page.getTextContent();
    const pageText = content.items
      .filter((item) => "str" in item)
      .map((item) => `${item.str}${item.hasEOL ? "\n" : " "}`)
      .join("");
    if (pageText.trim().length >= 40) {
      pages.push(pageText);
      continue;
    }

    onOcrProgress(pageNumber, pdfDocument.numPages);
    const worker = await getOcrWorker();
    const pageWidth = page.view[2] - page.view[0];
    const pageHeight = page.view[3] - page.view[1];
    const scale = Math.min(1.8, 1800 / Math.max(pageWidth, pageHeight));
    const viewport = page.getViewport({ scale });
    const canvas = window.document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No se pudo preparar la página para el OCR.");
    await page.render({ canvasContext: context, viewport }).promise;
    try {
      const { data } = await worker.recognize(canvas);
      pages.push(data.text);
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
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
    !destinationConfig.spreadsheetId ||
    !destinationConfig.worksheetName ||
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
elements.analyzeButton.addEventListener("click", async () => {
  elements.analyzeButton.disabled = true;
  elements.resultsSection.hidden = true;
  clearStatus();
  const extracted = [];
  const errors = [];
  let ocrWorkerPromise;
  const getOcrWorker = () => {
    if (!ocrWorkerPromise) ocrWorkerPromise = createOcrWorker();
    return ocrWorkerPromise;
  };

  for (const file of files) {
    const sourceName = getSourceName(file);
    let ocrPages = 0;
    setStatus(`Leyendo ${sourceName}…`, "info");
    try {
      const text = await extractPdfText(file, getOcrWorker, (page, total) => {
        ocrPages += 1;
        setStatus(`Aplicando OCR local a ${sourceName} (página ${page} de ${total})…`, "info");
      });
      const data = extractContract(text, sourceName, { ocrPages });
      data["N°"] = String(extracted.length + 1);
      extracted.push({
        id: `${Date.now()}-${idSequence++}`,
        sourceName,
        data,
        selected: true,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Error desconocido.";
      errors.push(`${sourceName}: ${message}`);
    }
  }

  if (ocrWorkerPromise) {
    try {
      const worker = await ocrWorkerPromise;
      await worker.terminate();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Error desconocido.";
      errors.push(`No se pudo cerrar el motor OCR: ${message}`);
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
      `Se analizaron ${records.length} PDF. Revisa los campos antes de enviarlos.`,
      "success",
    );
  } else {
    setStatus("No se pudieron analizar los PDF seleccionados.", "error");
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
      scope: `${SHEETS_SCOPE} ${DRIVE_READONLY_SCOPE}`,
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
      "Sesión autorizada. Puedes explorar Drive en modo lectura y enviar filas seleccionadas.",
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

function setDriveDialogStatus(message, kind = "") {
  elements.driveDialogStatus.textContent = message;
  elements.driveDialogStatus.className = `drive-dialog-status ${kind}`.trim();
}

function updateDriveSelectionUi() {
  const count = selectedDrivePdfs.size + selectedDriveFolders.size;
  elements.driveSelectedCount.textContent =
    `${count} ${count === 1 ? "elemento seleccionado" : "elementos seleccionados"}`;
  elements.driveAddButton.disabled = count === 0 || loadingDriveFiles;
}

function updateDriveSelectAllUi() {
  const hasVisiblePdf = [...elements.driveItems.querySelectorAll(".drive-item")].some(
    (item) => item.dataset.mimeType === "application/pdf",
  );
  elements.driveSelectAllButton.disabled =
    driveBrowserLoading || (!hasVisiblePdf && !driveNextPageToken);
  elements.driveSelectAllButton.textContent = driveSearchTerm
    ? "Seleccionar todos los PDF de esta búsqueda"
    : "Seleccionar todos los PDF de esta ubicación";
}

function setDriveBrowserBusy(isBusy) {
  driveBrowserLoading = isBusy;
  elements.driveLoadMoreButton.disabled = isBusy;
  elements.driveMyDriveTab.disabled = isBusy;
  elements.driveSharedTab.disabled = isBusy;
  [...elements.driveSearchForm.elements].forEach((control) => {
    control.disabled = isBusy;
  });
  elements.driveItems.setAttribute("aria-busy", String(isBusy));
  elements.driveItems.querySelectorAll("button, input").forEach((control) => {
    control.disabled = isBusy;
  });
  updateDriveSelectAllUi();
  updateDriveButtonUi();
}

function renderDriveBreadcrumbs() {
  elements.driveBreadcrumbs.replaceChildren();
  const rootName = driveLocation === "myDrive" ? "Mi unidad" : "Compartido conmigo";
  const root = document.createElement("button");
  root.type = "button";
  root.textContent = rootName;
  root.disabled = drivePath.length === 0 || driveBrowserLoading;
  if (!drivePath.length) root.setAttribute("aria-current", "page");
  root.addEventListener("click", () => {
    drivePath = [];
    void loadDriveDirectory({ reset: true });
  });
  elements.driveBreadcrumbs.append(root);

  drivePath.forEach((folder, index) => {
    const separator = document.createElement("span");
    separator.textContent = "›";
    separator.setAttribute("aria-hidden", "true");
    const crumb = document.createElement("button");
    crumb.type = "button";
    crumb.textContent = folder.name;
    crumb.disabled = driveBrowserLoading;
    if (index === drivePath.length - 1) crumb.setAttribute("aria-current", "page");
    crumb.addEventListener("click", () => {
      drivePath = drivePath.slice(0, index + 1);
      void loadDriveDirectory({ reset: true });
    });
    elements.driveBreadcrumbs.append(separator, crumb);
  });
}

function renderDriveItem(item) {
  const isFolder = item.mimeType === "application/vnd.google-apps.folder";
  const driveItem = {
    ...item,
    sourceName: [
      driveLocation === "myDrive" ? "Mi unidad" : "Compartido conmigo",
      ...drivePath.map((folder) => folder.name),
      item.name,
    ].join("/"),
  };
  const row = document.createElement("li");
  row.className = "drive-item";
  row.dataset.driveId = item.id;
  row.dataset.mimeType = item.mimeType;

  const label = document.createElement("label");
  label.className = "drive-item-label";
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.disabled = driveBrowserLoading;
  checkbox.checked = isFolder
    ? selectedDriveFolders.has(item.id)
    : selectedDrivePdfs.has(item.id);
  checkbox.setAttribute(
    "aria-label",
    isFolder ? `Seleccionar carpeta ${item.name} y sus PDF` : `Seleccionar PDF ${item.name}`,
  );
  checkbox.addEventListener("change", () => {
    const selection = isFolder ? selectedDriveFolders : selectedDrivePdfs;
    if (checkbox.checked) selection.set(item.id, driveItem);
    else selection.delete(item.id);
    updateDriveSelectionUi();
  });

  const kind = document.createElement("span");
  kind.className = "drive-item-kind";
  kind.textContent = isFolder ? "Carpeta" : "PDF";
  const name = document.createElement("span");
  name.className = "drive-item-name";
  name.textContent = item.name;
  name.title = item.name;
  label.append(checkbox, kind, name);
  row.append(label);

  if (isFolder) {
    const openButton = document.createElement("button");
    openButton.className = "drive-item-open";
    openButton.type = "button";
    openButton.disabled = driveBrowserLoading;
    openButton.textContent = "Abrir";
    openButton.setAttribute("aria-label", `Abrir carpeta ${item.name}`);
    openButton.addEventListener("click", () => {
      drivePath.push({ id: item.id, name: item.name });
      void loadDriveDirectory({ reset: true });
    });
    row.append(openButton);
  }
  elements.driveItems.append(row);
}

async function loadDriveDirectory({ reset = false } = {}) {
  if (driveBrowserLoading) return;
  if (!accessToken || Date.now() >= tokenExpiresAt - 30_000) {
    setDriveDialogStatus("La sesión de Google expiró. Cierra el selector y vuelve a conectar.", "error");
    return;
  }

  if (reset) {
    driveNextPageToken = "";
    elements.driveItems.replaceChildren();
  }
  setDriveBrowserBusy(true);
  elements.driveLoadMoreButton.hidden = true;
  setDriveDialogStatus("Cargando carpetas y PDF…");
  renderDriveBreadcrumbs();

  try {
    const result = await listDriveItems(
      {
        folderId: drivePath.length ? drivePath[drivePath.length - 1].id : "",
        location: driveLocation,
        pageToken: driveNextPageToken,
        searchTerm: driveSearchTerm,
      },
      accessToken,
    );
    if (!result.files.length && reset) {
      const empty = document.createElement("li");
      empty.className = "drive-empty";
      empty.textContent = "No hay carpetas ni PDF en esta ubicación.";
      elements.driveItems.append(empty);
    } else {
      result.files.forEach(renderDriveItem);
    }
    driveNextPageToken = result.nextPageToken;
    elements.driveLoadMoreButton.hidden = !driveNextPageToken;
    updateDriveSelectAllUi();
    setDriveDialogStatus(
      result.files.length
        ? `${elements.driveItems.querySelectorAll(".drive-item").length} elementos visibles.`
        : "No hay más elementos.",
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo cargar esta ubicación de Drive.";
    setDriveDialogStatus(message, "error");
    elements.driveLoadMoreButton.hidden = !driveNextPageToken;
  } finally {
    setDriveBrowserBusy(false);
    updateDriveSelectionUi();
    updateDriveSelectAllUi();
  }
}

function setDriveLocation(location) {
  driveLocation = location;
  drivePath = [];
  elements.driveMyDriveTab.setAttribute("aria-selected", String(location === "myDrive"));
  elements.driveSharedTab.setAttribute("aria-selected", String(location === "sharedWithMe"));
  void loadDriveDirectory({ reset: true });
}

async function selectAllDrivePdfs() {
  if (driveBrowserLoading) return;
  if (!accessToken || Date.now() >= tokenExpiresAt - 30_000) {
    setDriveDialogStatus("La sesión de Google expiró. Cierra el selector y vuelve a conectar.", "error");
    return;
  }

  setDriveBrowserBusy(true);
  setDriveDialogStatus("Buscando todos los PDF de esta ubicación…");
  try {
    const items = await listAllDriveItems(
      {
        folderId: drivePath.length ? drivePath[drivePath.length - 1].id : "",
        location: driveLocation,
        searchTerm: driveSearchTerm,
      },
      accessToken,
    );
    const rootName = driveLocation === "myDrive" ? "Mi unidad" : "Compartido conmigo";
    const folders = drivePath.map((folder) => folder.name);
    const pdfs = items.filter((item) => item.mimeType === "application/pdf");
    pdfs.forEach((item) => {
      selectedDrivePdfs.set(item.id, {
        ...item,
        sourceName: [rootName, ...folders, item.name].join("/"),
      });
    });
    elements.driveItems.querySelectorAll(".drive-item").forEach((row) => {
      if (row.dataset.mimeType !== "application/pdf") return;
      const checkbox = row.querySelector('input[type="checkbox"]');
      if (checkbox) checkbox.checked = selectedDrivePdfs.has(row.dataset.driveId);
    });
    setDriveDialogStatus(
      pdfs.length
        ? `Se seleccionaron ${pdfs.length} PDF de esta ubicación.`
        : "No se encontraron PDF en esta ubicación.",
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudieron seleccionar los PDF.";
    setDriveDialogStatus(message, "error");
  } finally {
    setDriveBrowserBusy(false);
    updateDriveSelectionUi();
    updateDriveSelectAllUi();
  }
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
  return attachSourceName(
    new File([content], document.name, { type: "application/pdf" }),
    document.sourceName ?? document.name,
  );
}

async function loadSelectedDriveItems() {
  const selectedFolders = [...selectedDriveFolders.values()];
  const selectedPdfs = [...selectedDrivePdfs.values()];
  if (!selectedFolders.length && !selectedPdfs.length) return;
  if (!accessToken || Date.now() >= tokenExpiresAt - 30_000) {
    setStatus("La sesión de Google expiró. Vuelve a conectar tu cuenta.", "error");
    return;
  }

  loadingDriveFiles = true;
  elements.driveDialog.close();
  updateDriveButtonUi();
  const downloadedFiles = [];
  const errors = [];
  try {
    const folderDocuments = [];
    for (const folder of selectedFolders) {
      try {
        setStatus(`Buscando PDF dentro de "${folder.name}"…`, "info");
        folderDocuments.push(
          ...(await listDriveFolderPdfs(
            { ...folder, name: folder.sourceName ?? folder.name },
            accessToken,
          )),
        );
      } catch (error) {
        errors.push(
          error instanceof Error ? error.message : `No se pudo leer "${folder.name}".`,
        );
      }
    }

    const documentsToDownload = uniqueDriveDocuments([
      ...selectedPdfs,
      ...folderDocuments,
    ]);
    for (const document of documentsToDownload) {
      setStatus(`Descargando ${document.sourceName ?? document.name} desde Google Drive…`, "info");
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
        `${downloadedFiles.length} PDF cargados. Algunos elementos no pudieron cargarse: ${errors.join("; ")}`,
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

elements.driveButton.addEventListener("click", () => {
  if (!accessToken || Date.now() >= tokenExpiresAt - 30_000) {
    setStatus("La sesión de Google expiró. Vuelve a conectar tu cuenta.", "error");
    return;
  }

  selectedDrivePdfs = new Map();
  selectedDriveFolders = new Map();
  driveSearchTerm = "";
  elements.driveSearchInput.value = "";
  elements.driveSearchClearButton.hidden = true;
  updateDriveSelectionUi();
  elements.driveDialog.showModal();
  setDriveLocation("myDrive");
});
elements.driveSearchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  driveSearchTerm = elements.driveSearchInput.value.trim();
  elements.driveSearchClearButton.hidden = !driveSearchTerm;
  void loadDriveDirectory({ reset: true });
});
elements.driveSearchClearButton.addEventListener("click", () => {
  elements.driveSearchInput.value = "";
  driveSearchTerm = "";
  elements.driveSearchClearButton.hidden = true;
  void loadDriveDirectory({ reset: true });
});
elements.driveMyDriveTab.addEventListener("click", () => setDriveLocation("myDrive"));
elements.driveSharedTab.addEventListener("click", () => setDriveLocation("sharedWithMe"));
elements.driveLoadMoreButton.addEventListener("click", () => {
  void loadDriveDirectory();
});
elements.driveSelectAllButton.addEventListener("click", () => {
  void selectAllDrivePdfs();
});
elements.driveCloseButton.addEventListener("click", () => elements.driveDialog.close());
elements.driveCancelButton.addEventListener("click", () => elements.driveDialog.close());
elements.driveAddButton.addEventListener("click", () => {
  void loadSelectedDriveItems();
});
elements.driveDialog.addEventListener("close", updateDriveButtonUi);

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
  const { spreadsheetId, worksheetName } = destinationConfig;
  if (!spreadsheetId || !worksheetName) {
    throw new Error("El destino de Google Sheets no está configurado en el backend.");
  }

  const { worksheet } = await getOrCreateWorksheet(spreadsheetId, worksheetName);
  let existing = await readSheetValues(spreadsheetId, worksheetName);
  if (existing.length === 0 || !existing[0]?.some((cell) => String(cell).trim())) {
    await writeSheetValues(spreadsheetId, worksheetName, "A1:T1", [FIELDS]);
    existing = [FIELDS];
  } else if (
    existing[0].length === 16 &&
    FIELDS.slice(0, 14).every((field, index) => existing[0]?.[index] === field)
  ) {
    await writeSheetValues(spreadsheetId, worksheetName, "A1:T1", [FIELDS]);
    existing = [FIELDS];
  } else if (!FIELDS.every((field, index) => existing[0]?.[index] === field)) {
    throw new Error(
      "La primera fila de la pestaña no coincide con los encabezados esperados.",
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
