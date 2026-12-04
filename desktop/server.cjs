const fs = require("node:fs");
const path = require("node:path");
const { startStaticServer } = require("./static-server.cjs");

const projectRoot = path.resolve(__dirname, "..");
const backendConfigPath = path.join(__dirname, "backend-config.json");
const backendConfig = fs.existsSync(backendConfigPath)
  ? JSON.parse(fs.readFileSync(backendConfigPath, "utf8"))
  : {};
const port = Number.parseInt(process.env.PORT ?? "8000", 10);
const host = process.env.CONTRACTS_HOST?.trim() || "localhost";

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT debe ser un puerto válido entre 1 y 65535.");
}

startStaticServer(
  path.join(projectRoot, "web"),
  port,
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
  path.join(projectRoot, "node_modules"),
  host,
).then(
  () => console.log(`Lector de contratos disponible en http://${host}:${port}`),
  (error) => {
    console.error("No se pudo iniciar el servidor del lector de contratos:", error);
    process.exitCode = 1;
  },
);
