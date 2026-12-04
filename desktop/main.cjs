const fs = require("node:fs");
const path = require("node:path");
const {
  app,
  dialog,
  Menu,
  nativeImage,
  shell,
  Tray,
} = require("electron");
const { startStaticServer } = require("./static-server.cjs");

const PORT = 8000;
const APP_URL = `http://localhost:${PORT}`;
const hasSingleInstance = app.requestSingleInstanceLock();

let server;
let tray;

if (!hasSingleInstance) {
  app.quit();
} else {
  app.on("second-instance", () => {
    shell.openExternal(APP_URL);
  });

  app.whenReady().then(async () => {
    try {
      const backendConfigPath = path.join(__dirname, "backend-config.json");
      const backendConfig = fs.existsSync(backendConfigPath)
        ? JSON.parse(fs.readFileSync(backendConfigPath, "utf8"))
        : {};
      server = await startStaticServer(
        path.join(app.getAppPath(), "web"),
        PORT,
        {
          spreadsheetId:
            process.env.CONTRACTS_SPREADSHEET_ID?.trim() ||
            (typeof backendConfig.spreadsheetId === "string"
              ? backendConfig.spreadsheetId.trim()
              : ""),
          worksheetName:
            process.env.CONTRACTS_WORKSHEET_NAME?.trim() ||
            (typeof backendConfig.worksheetName === "string"
              ? backendConfig.worksheetName.trim()
              : "") ||
            "Contratos",
        },
        path.join(app.getAppPath(), "node_modules"),
      );
      const icon = nativeImage.createFromDataURL(
        `data:image/svg+xml,${encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#137b75"/><path d="M22 8h-8a4 4 0 0 0 0 8h4a4 4 0 0 1 0 8H9" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>',
        )}`,
      );
      tray = new Tray(icon);
      tray.setToolTip("Lector de contratos");
      tray.setContextMenu(
        Menu.buildFromTemplate([
          { label: "Abrir lector de contratos", click: () => shell.openExternal(APP_URL) },
          { type: "separator" },
          { label: "Cerrar aplicación", click: () => app.quit() },
        ]),
      );
      tray.on("click", () => shell.openExternal(APP_URL));
      await shell.openExternal(APP_URL);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Error desconocido.";
      dialog.showErrorBox(
        "No se pudo iniciar el lector de contratos",
        `No fue posible iniciar el servidor local en el puerto ${PORT}.\n\n${message}`,
      );
      app.quit();
    }
  });
}

app.on("before-quit", () => {
  tray?.destroy();
  server?.close();
});
