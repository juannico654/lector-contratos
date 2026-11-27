import test from "node:test";
import assert from "node:assert/strict";

import {
  FIELDS,
  classifyStatus,
  extractContract,
  filterContracts,
  normalize,
} from "../contracts.js";

test("normalizes Spanish text without changing meaning", () => {
  assert.equal(normalize("Prestación  de Servicios"), "prestacion de servicios");
});

test("extracts CityData dates, order number and contract value", () => {
  const text = `
    CONTRATO MARCO DE PRESTACIÓN DE SERVICIOS P 003 DE 2021
    ORDEN DE SERVICIOS No. 999-OSC-00021942
    SITIDATA
    Fecha de Inicio: 06 Mayo de 2021
    Fecha de finalización: 06 de Mayo de 2022
    CINCUENTA Y OCHO MILLONES SESENTA Y TRES MIL QUINIENTOS PESOS
    58.063.500 excluido de IVA.
  `;
  const record = extractContract(text, "citydata.pdf");
  assert.equal(Object.keys(record).length, FIELDS.length);
  assert.match(record["N° Contrato"], /999-OSC-00021942/);
  assert.equal(record["Fecha inicio"], "06/05/2021");
  assert.equal(record["Fecha Terminación"], "06/05/2022");
  assert.equal(record["Valor del Contrato"], "$58.063.500 COP, excluido IVA.");
});

test("uses the printed date for Rebaja Plus when no start date is present", () => {
  const text = `
    INTEGRA MULTOSOLUTIONS S.A.S.
    Fecha: 15/04/2025
    CLI210 - OPT15281
    OPT15281 OPT15282 OPT15283
    10 Mbps $240.000
    renovación automática por el mismo plazo
  `;
  const record = extractContract(text, "rebaja.pdf");
  assert.equal(record["Fecha inicio"], "15/04/2025");
  assert.equal(
    record["N° Contrato"],
    "CLI210-OPT15281; órdenes relacionadas OPT15282, OPT15283",
  );
  assert.match(record["Observaciones"], /activación real puede ser posterior/);
});

test("uses the signature date when a service start date is absent", () => {
  const text = `
    Se firma el presente acuerdo a los 15 días del mes de abril de 2025.
    CLI210 - OPT15281
    OPT15281 OPT15282 OPT15283
  `;
  const record = extractContract(text, "rebaja.pdf");
  assert.equal(record["Fecha inicio"], "15/04/2025");
});

test("extracts the IT Globers service period", () => {
  const text = `
    GRUPO AKAES S.A.S.
    Soporte de 60 horas mensuales
    El tiempo mínimo prestado de soporte es de seis meses.
    Iniciando el 5 de septiembre del año 2025 y hasta el 05 de marzo de 2026.
    El costo total del proyecto es $9.522.000* COP mensuales.
  `;
  const record = extractContract(text, "soporte-sept-2025-feb-2026.pdf");
  assert.equal(record["Fecha inicio"], "05/09/2025");
  assert.equal(record["Fecha Terminación"], "05/03/2026");
  assert.match(record["Observaciones"], /menciona febrero de 2026/);
});

test("extracts an Onyx AOS annex without treating its signing date as service start", () => {
  const text = `
    ANEXO DE AOS PARA PROYECTO DE COPSERVIR NIT 830011670-3
    // ONYX 11242396 // 5 SEDES // CONTRATO GC- CPST-18715 14
    EL SUSCRIPTOR: PATRICIA CONSTANZA IZQUIERDO OREJUELA
    CALI, 25 DE MAYO DEL 2021
  `;
  const record = extractContract(text, "anexo-aos.pdf");
  assert.equal(record["N° Contrato"], "GC-CPST-18715-14");
  assert.match(record.Objeto, /5 sedes/);
  assert.match(record["Fecha inicio"], /No indicada/);
  assert.match(record.Observaciones, /25\/05\/2021/);
});

test("extracts Park Place quote dates and total", () => {
  const text = `
    AGREEMENT # COL-10003376-000
    Quote: 984342-2
    TERM START: 02-Dec-2025
    TERM END: 01-Jun-2026
    TOTAL COP 31,378,791.39
  `;
  const record = extractContract(text, "parkplace-renewal.pdf");
  assert.equal(record["N° Contrato"], "COL-10003376-000; cotización 984342-2.");
  assert.equal(record["Fecha inicio"], "02/12/2025.");
  assert.equal(record["Fecha Terminación"], "01/06/2026.");
  assert.match(record["Valor del Contrato"], /31\.378\.791,39 COP/);
});

test("extracts G Suite licenses and the values in its economic annex", () => {
  const text = `
    ACUERDO DE SUMINISTRO DE LICENCIAS GSUITE GOOGLE
    COOPERATIVA MULTIACTIVA DE SERVICIOS SOLIDARIOS COPSERVIR LTDA
    INFORMACION LOCALIZADA S.A.S. SERVINFORMACION
    VALOR TOTAL USD $17.490 en once cuotas de USD $1.590
    USD $238 por implementacion y migracion
  `;
  const record = extractContract(text, "gsuite.pdf");
  assert.match(record.Objeto, /licencias G Suite/);
  assert.match(record["Valor del Contrato"], /USD 17\.490/);
  assert.match(record["Condición Renovación"], /automática/);
});

const additionalDocumentCases = [
  {
    name: "Tigo SIP service order",
    text: "CONTRATO AM-517477-2 COLOMBIA MOVIL S.A. E.S.P. ORDEN DE SERVICIO TRONCAL SIP MOVIL.",
    field: "N° Contrato",
    expected: "AM-517477-2",
  },
  {
    name: "Google Cloud billing agreement",
    text: "ACUERDO DE SUMINISTRO DE LICENCIA GOOGLE CLOUD PLATFORM INFORMACION LOCALIZADA.",
    field: "Vigencia",
    expected: "Indefinida; el servicio se determina por el consumo de Google Cloud.",
  },
  {
    name: "Tigo ABB renewal",
    text: "ORDEN DE SERVICIO AM-130940-3 RENOVACION DEL SERVICIO #ABB ID 3017717127.",
    field: "Vigencia",
    expected: "Renovación del servicio #ABB por 12 meses.",
  },
  {
    name: "CityData master agreement",
    text: "CONTRATO MARCO DE PRESTACION DE SERVICIOS P 003 DE 2021 COPSERVIR SERVINFORMACION.",
    field: "N° Contrato",
    expected: "P 003 de 2021.",
  },
  {
    name: "Google Workspace amendment",
    text: "OTROSI 4 AL ACUERDO DE SUMINISTRO DE LICENCIA GOOGLE WORKSPACE SERVINFORMACION.",
    field: "N° Contrato",
    expected: "Otrosí No. 4 al acuerdo de Google Workspace.",
  },
  {
    name: "Google Workspace agreement",
    text: "ACUERDO DE SUMINISTRO DE LICENCIAS GOOGLE WORKSPACE COPSERVIR SERVINFORMACION.",
    field: "Valor del Contrato",
    expected: "USD 38.160 en 12 cuotas de USD 3.180, según el acuerdo y su anexo.",
  },
  {
    name: "VTEX master agreement",
    text: "MASTER AGREEMENT VTEX COMMERCE ORDER FORM COPSERVIR.",
    field: "Vigencia",
    expected: "36 meses desde el lanzamiento (go-live) de la primera tienda.",
  },
  {
    name: "IT Globers software offer",
    text: "OFERTA MERCANTIL GRUPO AKAES IT GLOBERS COPSERVIR PAQUETE DE 45 HORAS.",
    field: "Valor del Contrato",
    expected: "$5.850.000 COP mensuales antes de impuestos por 45 horas; horas adicionales a $140.000 COP.",
  },
  {
    name: "Carvajal electronic invoicing support",
    text: "OTROSI SERVICIOS ADICIONALES CEN FINANCIERO DOCUMENTO SOPORTE CARVAJAL.",
    field: "Contratista",
    expected: "Carvajal Tecnología y Servicios S.A.S. (CTYS).",
  },
  {
    name: "Claro ABB tariff renewal",
    text: "ACUERDO COMERCIAL COMCEL SERVICIO SUPLEMENTARIO MARCACION ABREVIADA #ABB.",
    field: "Valor del Contrato",
    expected: "$10.350.000 COP antes de impuestos por 30.000 minutos; valor por minuto adicional $424, antes de impuestos.",
  },
];

for (const documentCase of additionalDocumentCases) {
  test(`recognizes ${documentCase.name}`, () => {
    const record = extractContract(documentCase.text, `${documentCase.name}.pdf`);
    assert.equal(record[documentCase.field], documentCase.expected);
  });
}

test("keeps unfamiliar readable contracts available for manual review", () => {
  const record = extractContract(
    "CONTRATO DE SERVICIOS TECNICOS ENTRE COPSERVIR Y PROVEEDOR NUEVO.",
    "contrato-nuevo.pdf",
  );
  assert.match(record.Objeto, /contrato nuevo/);
  assert.match(record.Observaciones, /revisión manual/);
});

test("filters to the chosen contractor and status, including a single row", () => {
  const records = [
    {
      data: {
        Contratista: "Proveedor A",
        "Estado Actual": "No verificable",
        Objeto: "Servicio de internet",
      },
      selected: true,
    },
    {
      data: {
        Contratista: "Proveedor B",
        "Estado Actual": "El periodo terminó",
        Objeto: "Soporte ecommerce",
      },
      selected: true,
    },
  ];
  assert.equal(classifyStatus(records[1].data), "Terminado");
  const filtered = filterContracts(records, {
    search: "ecommerce",
    contractor: "Proveedor B",
    status: "Terminado",
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0], records[1]);
});
