import test from "node:test";
import assert from "node:assert/strict";

import {
  FIELDS,
  NOT_STATED,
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
  assert.equal(record.Objeto, NOT_STATED);
  assert.match(record.Observaciones, /revisión manual/);
  assert.match(record.Observaciones, /contrato-nuevo\.pdf/);
});

test("extracts labelled fields from an unfamiliar contract without guessing missing values", () => {
  const record = extractContract(
    `CONTRATO DE PRESTACIÓN DE SERVICIOS
Contratista: Fumigaciones Ejemplo S.A.S.
Contratante: Copservir
Objeto: Control integrado de plagas en sedes.
Fecha de inicio: 5 de marzo de 2025
Fecha de terminación: 05/03/2026
Valor total: $1.250.000`,
    "fumigaciones.pdf",
  );
  assert.equal(record["Contratista"], "Fumigaciones Ejemplo S.A.S.");
  assert.equal(record["Contratante"], "Cooperativa Multiactiva de Servicios Solidarios Copservir Ltda.");
  assert.equal(record["Objeto"], "Control integrado de plagas en sedes.");
  assert.equal(record["Fecha inicio"], "05/03/2025");
  assert.equal(record["Fecha Terminación"], "05/03/2026");
  assert.equal(record["Vigencia"], "Del 05/03/2025 al 05/03/2026.");
  assert.equal(record["Valor del Contrato"], "$1.250.000");
  assert.equal(record["Condición Renovación"], NOT_STATED);
});

test("extracts common generic fields from labels with or without punctuation", () => {
  const record = extractContract(
    `CONTRATO No. genera
Contratista
Fumigaciones Ejemplo S.A.S.
Contratante: Copservir
Objeto
Control integrado de plagas en sedes.
Vigencia: 12 meses
Fecha de inicio 15/01/2025
Fecha de terminación
15/01/2026
Condición de cancelación: Terminación anticipada con aviso escrito.
Renovación automática: No aplica.
Adiciones: No se registran.
Prórrogas: No aplican.
Supervisor: María Pérez.
Valor total: $1.250.000`,
    "fumigaciones.pdf",
  );
  assert.equal(record["N° Contrato"], NOT_STATED);
  assert.equal(record["Contratista"], "Fumigaciones Ejemplo S.A.S.");
  assert.equal(record["Vigencia"], "12 meses");
  assert.equal(record["Objeto"], "Control integrado de plagas en sedes.");
  assert.equal(record["Fecha inicio"], "15/01/2025");
  assert.equal(record["Fecha Terminación"], "15/01/2026");
  assert.equal(
    record["Condición Cancelación"],
    "Terminación anticipada con aviso escrito.",
  );
  assert.equal(record["Condición Renovación"], "No aplica.");
  assert.equal(record["Adiciones"], "No se registran.");
  assert.equal(record["Prorrogas"], "No aplican.");
  assert.equal(record["Supervisor"], "María Pérez.");
});

test("derives the end date from the contract term, not the signature day", () => {
  const record = extractContract(
    `CONTRATO DE SERVICIOS
EL CONTRATANTE acuerda con JUAN MANUEL GARCIA QUINTERO, representante |
| legal de COLPLAGAS LTDA., sociedad que se denominará EL CONTRATISTA.
- PRIMERA, OBJETO: Servicio de fumigación en las sedes.
- SEGUNDA.- DURACION: El contrato tendrá vigencia DOCE (12) meses, contados a partir de su suscripción.
En constancia se firma en Bogotá, a los 13 días del mes de: Octubre de 2017.`,
    "fumigacion.pdf",
  );
  assert.equal(record["Contratista"], "COLPLAGAS LTDA.");
  assert.equal(record["Objeto"], "Servicio de fumigación en las sedes.");
  assert.equal(record["Fecha inicio"], "13/10/2017");
  assert.equal(record["Fecha Terminación"], "13/10/2018");
});

test("extracts explicit term start and end dates from English and Spanish clauses", () => {
  const english = extractContract(
    "AGREEMENT COL-10003376-000 TERM START: 02-Dec-2025 TERM END: 01-Jun-2026",
    "park-place.pdf",
  );
  assert.equal(english["Fecha inicio"], "02/12/2025.");
  assert.equal(english["Fecha Terminación"], "01/06/2026.");

  const spanish = extractContract(
    `CONTRATO DE SERVICIOS
Iniciando el 5 de septiembre del año 2025 y hasta el 05 de marzo de 2026.
El costo total del proyecto es mensual.`,
    "periodo.pdf",
  );
  assert.equal(spanish["Fecha inicio"], "05/09/2025");
  assert.equal(spanish["Fecha Terminación"], "05/03/2026");
});

test("extracts contractor NIT, representative, CC and signers", () => {
  const record = extractContract(
    `CONTRATO DE SERVICIOS
Nombre o razón social: Fumigaciones Ejemplo S.A.S.
NIT: 900.123.456-7
Representante Legal: María Pérez Gómez
CC 52.123.456
FIRMANTES:
María Pérez Gómez - Contratante
Carlos Ruiz - Contratista
`,
    "identificacion.pdf",
  );
  assert.equal(record["NIT del Contratista"], "900.123.456-7");
  assert.equal(record["Representante"], "María Pérez Gómez");
  assert.equal(record["CC Representante"], "52.123.456");
  assert.match(record["Firmantes"], /María Pérez Gómez|Carlos Ruiz/);
});

test("extracts compact OCR dates and avoids selecting a single IVA digit", () => {
  const record = extractContract(
    `CONTRATO DE SERVICIOS - CONTROL DE PLAGAS
RENTOKIL INITIAL COLOMBIA SAS FUMIGAX SAS
FECHA INICIO ACUERDO: 28DE JULIODE2025
Valor anual del contrato: $76.164.776 +1VA
TERCERA. DURACION: doce (12) meses desde la firma y ejecución del primer servicio.`,
    "rentokil-ocr.pdf",
  );
  assert.equal(record["Fecha inicio"], "28/07/2025");
  assert.equal(record["Valor del Contrato"], "$76.164.776 COP anuales + IVA.");
});

test("extracts a date range stated on the vigencia label", () => {
  const record = extractContract(
    `CONTRATO DE SERVICIOS
Contratista: Fumigaciones Ejemplo S.A.S.
Vigencia: del 15/01/2025 al 15/01/2026.
Objeto: Control integrado de plagas.`,
    "vigencia-rango.pdf",
  );
  assert.equal(record["Fecha inicio"], "15/01/2025");
  assert.equal(record["Fecha Terminación"], "15/01/2026");
});

test("does not calculate an end date when the term also depends on the first service", () => {
  const record = extractContract(
    `CONTRATO DE SERVICIOS
SEGUNDA.- DURACION: El plazo será de doce (12) meses desde la firma y ejecución del primer servicio.
En constancia se firma en Bogotá, a los 13 días del mes de octubre de 2017.`,
    "fumigacion.pdf",
  );
  assert.equal(record["Fecha inicio"], NOT_STATED);
  assert.equal(record["Fecha Terminación"], NOT_STATED);
  assert.match(record["Observaciones"], /primer servicio/i);
});

test("does not calculate the end date before a first-service start condition is confirmed", () => {
  const record = extractContract(
    `CONTRATO DE SERVICIOS
Fecha inicio acuerdo: 28 de julio de 2025
Vigencia: 12 meses contados desde la firma y ejecución del primer servicio.
En constancia se firma el 28 de julio de 2025.`,
    "fumigacion.pdf",
  );
  assert.equal(record["Fecha inicio"], "28/07/2025");
  assert.equal(record["Fecha Terminación"], NOT_STATED);
  assert.match(record["Observaciones"], /no se calculó la fecha de terminación/i);
});

test("prefers an explicitly labelled contractor company and reads amounts across a line break", () => {
  const record = extractContract(
    `CONTRATO DE SERVICIOS
NOMBRE O RAZÓN SOCIAL: Fumigax SAS — — — texto OCR
NOMBRE O RAZÓN SOCIAL: Copservir Ltda.
Valor anual del contrato: $
76.164.776 + IVA`,
    "fumigacion.pdf",
  );
  assert.equal(record["Contratista"], "Fumigax SAS");
  assert.equal(record["Valor del Contrato"], "$76.164.776 (valor anual)");
});

test("extracts labelled facts and conditions from a scanned Rentokil agreement", () => {
  const record = extractContract(
    `CONTRATO DE SERVICIOS - CONTROL DE PLAGAS
RENTOKIL INITIAL COLOMBIA SAS, grupo FUMIGAX SAS.
NOMBRE O RAZÓN SOCIAL: FumiGAxsas
NOMBRE DEL REPRESENTANTE LEGAL: LIBIA RODRIGUEZ
NOMBRE O RAZÓN SOCIAL: COPSERVIR LTDA.
NOMBRE DEL REPRESENTANTE LEGAL: YOBANY MONTILLA MEZA o
FECHA INICIO ACUERDO: 28DE JULIODE2025
Duración del Acuerdo (meses): 12 MESES
Valor anual del contrato: $76.164.776 +1VA
ANEXO 1: Propuesta comercial control de plagas
ANEXO 2: Sedes y valores
PRIMERA. OBJETO: Servicios de control de plagas en las instalaciones del Contratante.
TERCERA. DURACIÓN: El término será de doce (12) meses desde la fecha de firma y ejecución del primer servicio contratado. Al término, se entenderá prorrogado por un periodo de un (1) año, salvo que alguna de las Partes comunique por escrito con treinta (30) días de anticipación su deseo de no prorrogarlo.
DÉCIMA CUARTA - TERMINACIÓN: El Contrato terminará por las siguientes causales: por mutuo acuerdo de las partes; por incumplimiento del Contratante; por incumplimiento grave del Contratista si no subsana en al menos treinta (30) días hábiles; por decisión del Contratante de terminar de manera unilateral con causa justificada y aviso por escrito con treinta (30) días de anticipación. Sin causa justificada, debe pagar los Servicios Adicionales, Insumos y Repuestos de los meses pendientes.`,
    "2025-07-28 Acuerdo de servicios Rentokil.pdf",
    { ocrPages: 4 },
  );

  assert.equal(record["Contratista"], "Fumigax S.A.S.");
  assert.equal(record["N° Contrato"], NOT_STATED);
  assert.equal(
    record["Vigencia"],
    "12 meses desde la firma y la ejecución del primer servicio. Prórroga automática por periodos de un año, salvo aviso escrito con 30 días de anticipación.",
  );
  assert.equal(
    record["Objeto"],
    "Servicio de control de plagas descrito en la propuesta comercial y los anexos.",
  );
  assert.equal(record["Fecha inicio"], "28/07/2025");
  assert.equal(
    record["Fecha Terminación"],
    "No determinada: depende de la fecha de ejecución del primer servicio.",
  );
  assert.match(
    record["Condición Cancelación"],
    /causa justificada y aviso escrito de 30 días/i,
  );
  assert.match(record["Condición Cancelación"], /30 días hábiles/i);
  assert.match(record["Condición Cancelación"], /sin causa justificada/i);
  assert.equal(
    record["Condición Renovación"],
    "Automática por periodos de un año, salvo aviso escrito con 30 días de anticipación.",
  );
  assert.match(
    record["Adiciones"],
    /Anexo 1: propuesta comercial; Anexo 2: sedes y valores/,
  );
  assert.equal(record["Prorrogas"], record["Condición Renovación"]);
  assert.equal(record["Valor del Contrato"], "$76.164.776 COP anuales + IVA.");
  assert.match(
    record["Supervisor"],
    /YOBANY MONTILLA MEZA figura como representante legal/,
  );
  assert.match(
    record["Observaciones"],
    /depende de cuándo se ejecutó el primer servicio/i,
  );
});

test("extracts a contractor company when OCR places the representative first", () => {
  const record = extractContract(
    `CONTRATO DE SERVICIOS
Entre nosotros COPSERVIR LTDA., quien se denominará EL CONTRATANTE, y RAMON BETANCOURT ORDOÑEZ- FUMISERVICIOS BORE identificado con | "el NIT 76.313.220-4 quien se denominará EL CONTRATISTA.`,
    "fumigacion.pdf",
  );
  assert.equal(record["Contratista"], "FUMISERVICIOS BORE");
});

test("accepts a structured contract number only when it contains digits", () => {
  const record = extractContract(
    "CONTRATO No. FUM-2025-01. Contrato de fumigación.",
    "fumigaciones.pdf",
  );
  assert.equal(record["N° Contrato"], "FUM-2025-01");
});

test("keeps an unreadable PDF in the review flow with empty fields instead of rejecting it", () => {
  const record = extractContract("", "escaneado.pdf", { ocrPages: 2 });
  assert.equal(Object.keys(record).length, FIELDS.length);
  assert.match(record.Observaciones, /archivo fue cargado/i);
  assert.match(record.Observaciones, /OCR local aplicado en 2 páginas/);
});

test("does not mistake ordinary contract prose for labelled party or object fields", () => {
  const record = extractContract(
    "CONTRATO DE SERVICIOS. El contratista deberá mantener el servicio y cumplir el objeto del contrato.",
    "prosa.pdf",
  );
  assert.equal(record["Contratista"], NOT_STATED);
  assert.equal(record["Objeto"], NOT_STATED);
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
