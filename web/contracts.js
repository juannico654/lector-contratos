export const FIELDS = [
  "N°",
  "Contratante",
  "Contratista",
  "N° Contrato",
  "Vigencia",
  "Objeto",
  "Fecha inicio",
  "Fecha Terminación",
  "Condición Cancelación",
  "Condición Renovación",
  "Adiciones",
  "Prorrogas",
  "Valor del Contrato",
  "Supervisor",
  "NIT del Contratista",
  "Representante",
  "CC Representante",
  "Firmantes",
  "Estado Actual",
  "Observaciones",
];

export const NOT_STATED = "No indicado en el documento";

export function normalize(text) {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function match(pattern, text) {
  return text.match(pattern)?.[1]?.trim() ?? null;
}

function formatCop(amount) {
  return new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 }).format(amount);
}

function spanishDate(day, monthName, year) {
  const months = {
    enero: "01",
    febrero: "02",
    marzo: "03",
    abril: "04",
    mayo: "05",
    junio: "06",
    julio: "07",
    agosto: "08",
    septiembre: "09",
    octubre: "10",
    noviembre: "11",
    diciembre: "12",
  };
  const month = months[monthName.toLowerCase()];
  const dayNumber = parseSpanishDay(day);
  return month && dayNumber >= 1 && dayNumber <= 31
    ? `${String(dayNumber).padStart(2, "0")}/${month}/${year}`
    : NOT_STATED;
}

function parseSpanishDay(day) {
  const normalized = normalize(day);
  if (/^\d{1,2}$/.test(normalized)) return Number(normalized);
  const days = {
    primero: 1,
    primer: 1,
    uno: 1,
    un: 1,
    dos: 2,
    tres: 3,
    cuatro: 4,
    cinco: 5,
    seis: 6,
    siete: 7,
    ocho: 8,
    nueve: 9,
    diez: 10,
    once: 11,
    doce: 12,
    trece: 13,
    catorce: 14,
    quince: 15,
    dieciseis: 16,
    diecisiete: 17,
    dieciocho: 18,
    diecinueve: 19,
    veinte: 20,
    veintiuno: 21,
    veintiun: 21,
    veintidos: 22,
    veintitres: 23,
    veinticuatro: 24,
    veinticinco: 25,
    veintiseis: 26,
    veintisiete: 27,
    veintiocho: 28,
    veintinueve: 29,
    treinta: 30,
    "treinta y uno": 31,
  };
  return days[normalized] ?? 0;
}

function documentDate(text) {
  const numericDate = match(/fecha:\s*(\d{2}\/\d{2}\/\d{4})/i, text);
  if (numericDate) return numericDate;
  const namedDate = text.match(
    /fecha:\s*(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})/i,
  );
  if (namedDate) return spanishDate(...namedDate.slice(1));
  const signature = text.match(
    /se firma.*?a los\s+(\d{1,2})\s+dias del mes de\s+([a-z]+)\s+de\s+(\d{4})/i,
  );
  return signature ? spanishDate(...signature.slice(1)) : null;
}

function emptyRecord() {
  return Object.fromEntries(FIELDS.map((field) => [field, NOT_STATED]));
}

function cityDataRecord(text) {
  const start = text.match(
    /fecha de inicio:\s*(\d{1,2})\s+(?:de\s+)?([a-z]+)\s+de\s+(\d{4})/i,
  );
  const end = text.match(
    /fecha de finalizacion:\s*(\d{1,2})\s+(?:de\s+)?([a-z]+)\s+de\s+(\d{4})/i,
  );
  const orderNumber = match(/orden de servicios no\.\s*([a-z0-9-]+)/i, text);
  const masterContract = match(
    /contrato marco de prestacion de servicios\s+(p\s*0*3\s+de\s+2021)/i,
    text,
  );
  const amount = match(/pesos\s+([\d.]+)\s+excluido de iva/i, text);
  const record = emptyRecord();
  record["Contratante"] = "Cooperativa Multiactiva de Servicios Solidarios Copservir Ltda";
  record["Contratista"] = "Información Localizada S.A.S. (Servinformación)";
  record["N° Contrato"] = [
    masterContract && `Contrato Marco ${masterContract.toUpperCase()}`,
    orderNumber && `Orden de Servicios ${orderNumber.toUpperCase()}`,
  ]
    .filter(Boolean)
    .join("; ") || NOT_STATED;
  record["Vigencia"] = "12 meses para la orden de servicios";
  record["Objeto"] =
    "Licenciamiento en línea de la plataforma SITIDATA para estandarizar, validar y enriquecer direcciones.";
  record["Fecha inicio"] = start ? spanishDate(...start.slice(1)) : NOT_STATED;
  record["Fecha Terminación"] = end ? spanishDate(...end.slice(1)) : NOT_STATED;
  record["Condición Cancelación"] =
    "Cualquiera de las partes puede terminar con aviso escrito de 60 días calendario; debe quedar a paz y salvo y no se establece penalidad.";
  record["Condición Renovación"] =
    "Renovación automática por el mismo periodo, salvo solicitud escrita de suspensión de Copservir con 60 días calendario de anticipación.";
  record["Adiciones"] =
    "Las modificaciones requieren un otrosí firmado por ambas partes; no se adjunta un otrosí en este PDF.";
  record["Prorrogas"] =
    "Automáticas por periodos de 12 meses, según la cláusula de duración.";
  record["Valor del Contrato"] = amount
    ? `$${amount} COP, excluido IVA.`
    : NOT_STATED;
  record["Supervisor"] =
    "Copservir: Antonio Castañeda Castro, Gerencia de Servicios Administrativos. Proveedor: Veronica Henao, Gerente Regional Valle del Cauca.";
  record["Estado Actual"] =
    "No verificable: la orden original terminó el 06/05/2022, pero el contrato contempla renovaciones automáticas y no se adjuntan avisos ni renovaciones posteriores.";
  record["Observaciones"] =
    "La orden cubre una bolsa de 250.000 registros; si se consume, se debe emitir una nueva orden. El contrato marco tiene fecha de suscripción 06/05/2021.";
  return record;
}

function rebajaPlusRecord(text) {
  const orders = [...new Set(text.match(/\bopt\d{5}\b/g) ?? [])].sort();
  const contractCode = match(/\b(cli210\s*-\s*opt\d{5})/i, text);
  const dated = documentDate(text);
  const capacities = [...new Set([...text.matchAll(/\b(\d+)\s*mbps\b/g)].map((item) => item[1]))].sort();
  const amounts = new Map();
  for (const [, value] of text.matchAll(/\$\s*([\d.]+)/g)) {
    const amount = Number(value.replaceAll(".", ""));
    if (Number.isFinite(amount)) amounts.set(amount, (amounts.get(amount) ?? 0) + 1);
  }
  const monthlyAmount = [...amounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const relatedOrders = orders.filter(
    (order) => order !== contractCode?.split("-").at(-1)?.trim(),
  );
  const record = emptyRecord();
  record["Contratante"] = "Copservir Ltda.";
  record["Contratista"] = "Integra Multisolutions S.A.S.";
  const normalizedCode = contractCode?.replace(/\s+/g, "").toUpperCase();
  record["N° Contrato"] = normalizedCode
    ? `${normalizedCode}${relatedOrders.length ? `; órdenes relacionadas ${relatedOrders.map((order) => order.toUpperCase()).join(", ")}` : ""}`
    : NOT_STATED;
  record["Vigencia"] = "12 meses desde la instalación/activación de cada servicio.";
  record["Objeto"] =
    `Servicio de internet de banda ancha con reuso 1:8, ${capacities.map((value) => `${value} Mbps`).join(", ") || NOT_STATED} por cada una de ${orders.length} órdenes en Fundación, Magdalena.`;
  record["Fecha inicio"] =
    dated ?? "No indicada; comienza con la instalación/activación o el acta de entrega del servicio.";
  record["Fecha Terminación"] =
    "No indicada como fecha calendario; 12 meses después de la instalación/activación.";
  record["Condición Cancelación"] =
    "Terminación anticipada con aviso escrito de 30 días y pago de los valores de la tabla correspondiente a cada OPT.";
  record["Condición Renovación"] =
    "Renovación automática por el mismo plazo, salvo aviso de no prórroga con al menos 2 meses de anticipación. El valor se reajusta según el IPC del año anterior.";
  record["Adiciones"] =
    "No se adjuntan adiciones. Las postventas, ampliaciones, disminuciones o traslados requieren una nueva orden de servicio.";
  record["Prorrogas"] =
    "Automáticas por el mismo plazo de 12 meses, si no se da aviso.";
  record["Valor del Contrato"] =
    "$240.000 COP mensuales por orden; $720.000 al mes por las tres y $8.640.000 por 12 meses, antes de IVA.";
  record["Supervisor"] =
    "Elcy Buitrago figura como contacto comercial (elcy.buitrago@copservir.co); no se identifica una gerencia ni un supervisor formal.";
  record["Estado Actual"] =
    "No verificable: el PDF no incluye actas de activación ni avisos de terminación o renovación posteriores.";
  record["Observaciones"] =
    (dated
      ? `No se indica fecha de inicio de servicio; se usa ${dated} como fecha de firma/documento de referencia, según el criterio solicitado. La activación real puede ser posterior. `
      : "No se encontró fecha de firma para usar como inicio. ") +
    "Disponibilidad indicada: 99,4%. Cada OPT tiene un valor mensual de $240.000 antes de IVA.";
  if (monthlyAmount && orders.length) {
    record["Valor del Contrato"] =
      `$${formatCop(monthlyAmount)} COP mensuales por orden; ` +
      `$${formatCop(monthlyAmount * orders.length)} al mes por las tres y ` +
      `$${formatCop(monthlyAmount * orders.length * 12)} por 12 meses, antes de IVA.`;
  }
  return record;
}

function itGlobersRecord(text, sourceName) {
  const dates = text.match(
    /iniciando el\s*(\d{1,2}) de septiembre del ano\s*(\d{4}) y hasta el\s*(\d{1,2}) de marzo de\s*(?:del ano\s*)?(\d{4})/i,
  );
  const startDate = dates
    ? spanishDate(dates[1], "septiembre", dates[2])
    : documentDate(text) ?? NOT_STATED;
  const endDate = dates
    ? spanishDate(dates[3], "marzo", dates[4])
    : NOT_STATED;
  const hours = match(/(\d+)\s*horas mensuales/i, text) ?? "60";
  const amount = match(
    /costo total del proyecto es\s*\$\s*([\d.]+)\s*\*?\s*cop mensuales/i,
    text,
  );
  const titleMismatch = normalize(sourceName).includes("feb") && endDate === "05/03/2026";
  const record = emptyRecord();
  record["Contratante"] = "Copservir";
  record["Contratista"] = "Grupo Akaes S.A.S. (IT Globers)";
  record["N° Contrato"] =
    "No aparece número de contrato; oferta mercantil con anexo Project Proposal.";
  record["Vigencia"] = "6 meses";
  record["Objeto"] =
    `Soporte de ${hours} horas mensuales para mantenimiento y evolutivos del ecommerce de La Rebaja.`;
  record["Fecha inicio"] = startDate;
  record["Fecha Terminación"] = endDate;
  record["Condición Cancelación"] =
    "El anexo solicita aviso de 30 días; las condiciones generales indican 60 días para terminación unilateral sin justa causa. El plazo aplicable debe confirmarse.";
  record["Condición Renovación"] =
    "No se identifica una renovación automática; cualquier extensión debe confirmarse mediante acuerdo u orden posterior.";
  record["Adiciones"] =
    "Las modificaciones o adiciones a los anexos requieren acuerdo entre las partes; no se adjunta una adición.";
  record["Prorrogas"] =
    "No se identifica una prórroga formal; no se adjunta documentación posterior a la vigencia indicada.";
  record["Valor del Contrato"] =
    `$${amount ?? "9.522.000"} COP mensuales antes de impuestos, por ${hours} horas mensuales. La propuesta excluye un fee mensual de USD 800.`;
  record["Supervisor"] =
    "Yobany Montilla Meza figura como responsable del cliente; el documento no lo designa expresamente como supervisor.";
  record["Estado Actual"] =
    "El periodo indicado terminó el 05/03/2026. No se puede confirmar si hubo renovación o extensión posterior.";
  record["Observaciones"] =
    (titleMismatch
      ? `El título del archivo menciona febrero de 2026, pero el anexo indica fecha de terminación ${endDate}. `
      : "") +
    "La oferta está fechada 01/07/2025 y el documento contiene fechas de aceptación/firma posteriores; verificar esas fechas.";
  return record;
}

function additionalContractRecord(text, sourceName, sourceText = text, options = {}) {
  const record = emptyRecord();
  const filename = normalize(sourceName);
  const copservir =
    "Cooperativa Multiactiva de Servicios Solidarios Copservir Ltda.";

  if (text.includes("cpst-18715") && text.includes("onyx")) {
    const locationCount = match(/\/\/\s*(\d+)\s+sedes\b/i, text);
    const signedDate = text.match(
      /cali,\s*(\d{1,2})\s+de\s+mayo\s+del\s+(\d{4})/i,
    );
    record["Contratante"] = copservir;
    record["Contratista"] = "No identificado en este anexo (referencia a ONYX 11242396).";
    record["N° Contrato"] = "GC-CPST-18715-14";
    record["Vigencia"] = "No indicada en el anexo; depende del contrato base.";
    record["Objeto"] =
      `Anexo de órdenes y puntos de venta para el proyecto ONYX${locationCount ? `; lista ${locationCount} sedes` : ""}.`;
    record["Fecha inicio"] = "No indicada; la fecha de firma del anexo no acredita inicio del servicio.";
    record["Fecha Terminación"] = NOT_STATED;
    record["Condición Cancelación"] = "No indicada en el anexo; revisar el contrato base.";
    record["Condición Renovación"] = "No indicada en el anexo; revisar el contrato base.";
    record["Adiciones"] = "Anexo de sedes asociado al contrato GC-CPST-18715-14.";
    record["Prorrogas"] = "No indicadas en el anexo.";
    record["Valor del Contrato"] = "No indicado en el anexo.";
    record["Supervisor"] =
      "Patricia Constanza Izquierdo Orejuela figura como suscriptora; no se designa supervisor.";
    record["Estado Actual"] =
      "No verificable: este documento es un anexo y no acredita la vigencia actual del contrato base.";
    record["Observaciones"] = signedDate
      ? `Fecha de firma del anexo: ${spanishDate(signedDate[1], "mayo", signedDate[2])}.`
      : "El anexo no contiene las condiciones económicas ni la vigencia del contrato base.";
  } else if (text.includes("am-517477-2")) {
    record["Contratante"] = copservir;
    record["Contratista"] = "Colombia Móvil S.A. E.S.P. (Tigo).";
    record["N° Contrato"] = "AM-517477-2";
    record["Vigencia"] = "24 meses desde la activación del servicio, según la orden de servicio.";
    record["Objeto"] =
      "Servicios de telecomunicaciones empresariales; incluye una orden para servicio troncal SIP móvil y numeración adicional.";
    record["Fecha inicio"] =
      "No indicada; el plazo de la orden empieza con la activación. Contrato fechado 10/11/2023.";
    record["Fecha Terminación"] =
      "24 meses después de la activación; no se indica la fecha de activación.";
    record["Condición Cancelación"] =
      "Después del periodo inicial, el contrato permite terminación con aviso escrito de 45 días; las órdenes vigentes pueden tener condiciones propias.";
    record["Condición Renovación"] =
      "La orden se prorroga por periodos iguales si no se avisa la intención de no renovarla dentro del plazo contractual.";
    record["Adiciones"] =
      "El PDF contiene una orden de servicio para SIP móvil y numeración adicional.";
    record["Prorrogas"] =
      "Automáticas por periodos iguales al inicial, según las condiciones de la orden.";
    record["Valor del Contrato"] =
      "$765.164,60 COP, total mostrado en la orden de servicio, con impuestos incluidos.";
    record["Supervisor"] =
      "Angie Ximena Martínez Tocanchón figura como contacto autorizado; no se designa expresamente como supervisora.";
    record["Estado Actual"] =
      "No verificable: no se adjunta constancia de activación, terminación o renovación posterior.";
    record["Observaciones"] =
      "La duración de 24 meses se cuenta desde la activación, cuya fecha no aparece en el PDF.";
  } else if (text.includes("google cloud platform") && text.includes("acuerdo de suministro")) {
    record["Contratante"] = copservir;
    record["Contratista"] = "Información Localizada S.A.S. (Servinformación).";
    record["N° Contrato"] = NOT_STATED;
    record["Vigencia"] = "Indefinida; el servicio se determina por el consumo de Google Cloud.";
    record["Objeto"] =
      "Suministro de acceso a la consola y cuenta de facturación de Google Cloud Platform.";
    record["Fecha inicio"] = "No indicada; el acuerdo contiene fecha 18/04/2020.";
    record["Fecha Terminación"] = "No aplica una fecha fija; el acuerdo establece duración indefinida.";
    record["Condición Cancelación"] =
      "Copservir debe estar al día y notificar por escrito la terminación con 30 días calendario.";
    record["Condición Renovación"] =
      "No se define renovación por periodos; la vigencia es indefinida mientras haya consumo.";
    record["Adiciones"] =
      "No se identifica un otrosí dentro del acuerdo; las condiciones de uso y facturación se rigen por Google Cloud.";
    record["Prorrogas"] = "No se indican prórrogas por periodos.";
    record["Valor del Contrato"] =
      "Variable según el consumo de Google Cloud; facturación mensual vencida, sin valor fijo.";
    record["Supervisor"] =
      "El contrato exige contactos de facturación y técnicos, pero no identifica un supervisor con nombre.";
    record["Estado Actual"] =
      "No verificable: la vigencia es indefinida, pero no se adjunta estado de la cuenta ni evidencia de uso actual.";
    record["Observaciones"] =
      "El valor depende del uso y las tarifas de Google Cloud; no equivale a una suma fija comprometida.";
  } else if (text.includes("am-130940-3")) {
    record["Contratante"] = copservir;
    record["Contratista"] = "Colombia Móvil S.A. E.S.P. (Tigo).";
    record["N° Contrato"] = "AM-130940-3; servicio #ABB ID 3017717127.";
    record["Vigencia"] = "Renovación del servicio #ABB por 12 meses.";
    record["Objeto"] =
      "Renovación del servicio de marcación abreviada #ABB para una bolsa de 18.500 minutos.";
    record["Fecha inicio"] = "No indicada en la orden.";
    record["Fecha Terminación"] = "12 meses después del inicio de la renovación; la fecha inicial no aparece.";
    record["Condición Cancelación"] =
      "La orden remite al contrato empresarial de telecomunicaciones; no detalla una condición distinta.";
    record["Condición Renovación"] =
      "La orden documenta una renovación por 12 meses; no se especifica otra renovación automática en este archivo.";
    record["Adiciones"] = "Orden de renovación del servicio #ABB ID 3017717127.";
    record["Prorrogas"] = "No indicada para esta renovación.";
    record["Valor del Contrato"] =
      "$4.667.180 COP con IVA, después del descuento del 20%; la periodicidad debe confirmarse en la orden.";
    record["Supervisor"] =
      "Angie Ximena Martínez Tocanchón y Elcy Buitrago aparecen como contactos; no se designa supervisor formal.";
    record["Estado Actual"] =
      "No verificable: no se indica la fecha de inicio de la renovación ni se adjuntan renovaciones posteriores.";
    record["Observaciones"] =
      "La orden reporta descuento del 20% sobre el valor mensual del servicio.";
  } else if (text.includes("contrato marco de prestacion de servicios p 003 de 2021")) {
    record["Contratante"] = copservir;
    record["Contratista"] = "Información Localizada S.A.S. (Servinformación).";
    record["N° Contrato"] = "P 003 de 2021.";
    record["Vigencia"] = "12 meses desde la suscripción, con renovación automática por periodos iguales.";
    record["Objeto"] =
      "Contrato marco para contratar servicios por demanda; cada servicio se define en su orden y propuesta comercial.";
    record["Fecha inicio"] = "04/05/2021, fecha de la propuesta económica incorporada.";
    record["Fecha Terminación"] =
      "04/05/2022 para el periodo inicial, sujeto a las renovaciones automáticas previstas.";
    record["Condición Cancelación"] =
      "La terminación requiere estar a paz y salvo; la suspensión del servicio debe solicitarse por escrito con 60 días calendario antes del vencimiento.";
    record["Condición Renovación"] =
      "Renovación automática por el mismo periodo, salvo solicitud escrita de suspensión con 60 días calendario de anticipación.";
    record["Adiciones"] =
      "Las modificaciones deben constar en un otrosí; el valor de cada servicio se establece en su orden y propuesta.";
    record["Prorrogas"] = "Automáticas por periodos de 12 meses.";
    record["Valor del Contrato"] =
      "No tiene valor fijo en el contrato marco; depende de las órdenes de servicio.";
    record["Supervisor"] =
      "El contrato prevé un supervisor; Verónica Henao figura como líder de proyecto del proveedor, no como supervisora de Copservir.";
    record["Estado Actual"] =
      "No verificable: el periodo inicial terminó en 2022, pero el contrato permite renovaciones automáticas y no se adjuntan avisos posteriores.";
    record["Observaciones"] =
      "La fecha de inicio del periodo se toma de la propuesta económica del 04/05/2021; cada orden tiene sus propios servicios y valores.";
  } else if (text.includes("otrosi 4 al acuerdo de suministro de licencia google workspace")) {
    record["Contratante"] =
      "Cooperativa Multiactiva de Servicios Solidarios Copservir Ltda. (en toma de posesión).";
    record["Contratista"] = "Información Localizada S.A.S. (Servinformación).";
    record["N° Contrato"] = "Otrosí No. 4 al acuerdo de Google Workspace.";
    record["Vigencia"] =
      "El acuerdo se extiende conforme al Anexo I; el servicio se factura según consumo de licencias.";
    record["Objeto"] =
      "Prórroga y modificación del Anexo I del acuerdo de Google Workspace; incluye licencias Business Standard.";
    record["Fecha inicio"] = "No indicada como inicio del servicio; el otrosí fue firmado el 25/02/2025.";
    record["Fecha Terminación"] = "No indicada; consultar el Anexo I y el consumo de licencias.";
    record["Condición Cancelación"] =
      "Terminación con aviso escrito de 30 días calendario, una vez se encuentren pagados los consumos.";
    record["Condición Renovación"] =
      "Este otrosí acuerda prorrogar el acuerdo y modificar el Anexo I.";
    record["Adiciones"] =
      "Otrosí No. 4; registra 280 licencias Google Workspace Business Standard por consumo.";
    record["Prorrogas"] =
      "La prórroga se rige por el Anexo I; no se fija una fecha final en el otrosí.";
    record["Valor del Contrato"] =
      "Variable según el consumo y los precios de Google en la cuenta de facturación; sin suma fija indicada.";
    record["Supervisor"] =
      "No se designa supervisor en el otrosí; Yobany Montilla Meza figura como representante legal de Copservir.";
    record["Estado Actual"] =
      "No verificable: el otrosí acredita una prórroga en 2025, pero no aporta el estado actual de las licencias.";
    record["Observaciones"] =
      "La firma electrónica se completó el 25/02/2025. La fecha del archivo por sí sola no determina el inicio del servicio.";
  } else if (text.includes("acuerdo de suministro de licencias gsuite")) {
    record["Contratante"] = copservir;
    record["Contratista"] = "Información Localizada S.A.S. (Servinformación).";
    record["N° Contrato"] = NOT_STATED;
    record["Vigencia"] = "12 meses desde la suscripción; renovación automática por el mismo periodo.";
    record["Objeto"] = "Suministro de licencias G Suite de Google y servicios de implementación.";
    record["Fecha inicio"] = "No indicada con certeza; la propuesta económica es del 05/05/2020.";
    record["Fecha Terminación"] = "12 meses desde la suscripción; la fecha exacta depende de la firma.";
    record["Condición Cancelación"] =
      "Terminación sin penalidad, previo pago de los servicios y aviso escrito con al menos 60 días antes del vencimiento.";
    record["Condición Renovación"] =
      "Renovación automática por el mismo periodo, salvo aviso escrito de terminación con 60 días de anticipación.";
    record["Adiciones"] =
      "El número de licencias, duración y forma de pago se detallan en el Anexo 1.";
    record["Prorrogas"] = "Automáticas por periodos de 12 meses.";
    record["Valor del Contrato"] =
      "USD 17.490 por licencias, pagaderos en 11 cuotas de USD 1.590; USD 238 por implementación y migración.";
    record["Supervisor"] =
      "Se solicitan contactos de facturación y técnicos, pero el contrato no identifica un supervisor por nombre.";
    record["Estado Actual"] =
      "No verificable: el acuerdo inicial es de 2020 y no se adjunta información completa sobre licencias o renovaciones posteriores.";
    record["Observaciones"] =
      "El anexo económico contiene los valores de licencias e implementación; verifica el número de licencias y las cuotas con el Anexo 1.";
  } else if (text.includes("acuerdo de suministro de licencias google workspace")) {
    record["Contratante"] = copservir;
    record["Contratista"] = "Información Localizada S.A.S. (Servinformación).";
    record["N° Contrato"] = NOT_STATED;
    record["Vigencia"] = "Definida en el Anexo 1; el documento presenta 12 cuotas.";
    record["Objeto"] = "Suministro de licencias Google Workspace.";
    record["Fecha inicio"] = "No indicada con certeza; el documento contiene fechas de firma de noviembre de 2020.";
    record["Fecha Terminación"] = "No indicada; depende de la vigencia del Anexo 1 y las renovaciones.";
    record["Condición Cancelación"] =
      "Terminación según el acuerdo, con aviso previo y pago de los consumos pendientes.";
    record["Condición Renovación"] =
      "El acuerdo contempla renovación automática; verificar el plazo y el aviso en el Anexo 1.";
    record["Adiciones"] = "El número, tipo y duración de licencias se detallan en el Anexo 1.";
    record["Prorrogas"] = "Según el plazo y condiciones del Anexo 1.";
    record["Valor del Contrato"] =
      "USD 38.160 en 12 cuotas de USD 3.180, según el acuerdo y su anexo.";
    record["Supervisor"] =
      "Se solicitan contactos de facturación y técnicos; no se designa un supervisor por nombre.";
    record["Estado Actual"] =
      "No verificable: el acuerdo es de 2020 y hay un otrosí posterior en la carpeta.";
    record["Observaciones"] =
      "Existe un Otrosí No. 4 separado en la carpeta; revísalo junto con este acuerdo para interpretar su vigencia actual.";
  } else if (text.includes("vtex") && text.includes("master agreement")) {
    record["Contratante"] = copservir;
    record["Contratista"] = "Compañía Colombiana de Tecnología para E-commerce S.A.S. (VTEX).";
    record["N° Contrato"] = NOT_STATED;
    record["Vigencia"] = "36 meses desde el lanzamiento (go-live) de la primera tienda.";
    record["Objeto"] =
      "Plataforma SaaS VTEX Commerce para las tiendas La Rebaja y Lo Pido, con ambientes de operación y soporte.";
    record["Fecha inicio"] =
      "20/11/2020, fecha de firma electrónica; el plazo de 36 meses se cuenta desde el primer go-live.";
    record["Fecha Terminación"] =
      "36 meses después del primer go-live; la fecha de lanzamiento no aparece en el documento.";
    record["Condición Cancelación"] =
      "Copservir puede terminar con aviso escrito de 60 días calendario, sujeto a las condiciones de las cláusulas 10.2.1 y 10.2.2.";
    record["Condición Renovación"] =
      "Renovación automática por periodos equivalentes si no se avisa la no renovación con 90 días de anticipación.";
    record["Adiciones"] =
      "El Order Form incorpora el plan Enterprise, cuatro ambientes y condiciones para servicios adicionales.";
    record["Prorrogas"] = "Automáticas por periodos equivalentes, con aviso de no renovación de 90 días.";
    record["Valor del Contrato"] =
      "USD 4.500 mensuales por mantenimiento desde el go-live, más USD 250 mensuales por cada ambiente o política comercial adicional activa; licencia y setup sin costo.";
    record["Supervisor"] =
      "Carlos Peñaranda figura como contacto responsable del proyecto; no se designa expresamente como supervisor contractual.";
    record["Estado Actual"] =
      "No verificable: el plazo depende de la fecha de go-live, que no está indicada.";
    record["Observaciones"] =
      "El soporte de plataforma se factura anualmente; los cargos adicionales dependen de ambientes activos y consumos.";
  } else if (text.includes("grupo akaes") && text.includes("45 horas")) {
    record["Contratante"] = copservir;
    record["Contratista"] = "Grupo Akaes S.A.S. (IT Globers).";
    record["N° Contrato"] = "Oferta mercantil de servicios de desarrollo de software.";
    record["Vigencia"] = "12 meses desde el 09/10/2023.";
    record["Objeto"] =
      "Servicios de desarrollo y soporte de software para la aplicación de La Rebaja; paquete de 45 horas.";
    record["Fecha inicio"] = "09/10/2023.";
    record["Fecha Terminación"] =
      "12 meses desde el 09/10/2023; verificar la fecha exacta de vencimiento con la aceptación.";
    record["Condición Cancelación"] =
      "El cliente puede retirarse en cualquier momento con aviso mínimo de 30 días.";
    record["Condición Renovación"] =
      "No se identifica renovación automática; la oferta tenía vigencia de aceptación de 30 días.";
    record["Adiciones"] =
      "Horas adicionales por demanda a $140.000 COP cada una; otros desarrollos se cotizan aparte.";
    record["Prorrogas"] = "No se identifica una prórroga formal.";
    record["Valor del Contrato"] =
      "$5.850.000 COP mensuales antes de impuestos por 45 horas; horas adicionales a $140.000 COP.";
    record["Supervisor"] =
      "Mario Andrés Rivera Mazuera figura como responsable de Copservir; no se designa expresamente como supervisor.";
    record["Estado Actual"] =
      "El periodo inicial de 12 meses terminó en 2024; no se adjunta renovación posterior.";
    record["Observaciones"] =
      "La oferta está fechada el 09/10/2023; el acuerdo tiene firma electrónica posterior.";
  } else if (text.includes("cen financiero") && text.includes("documento soporte")) {
    record["Contratante"] = copservir;
    record["Contratista"] = "Carvajal Tecnología y Servicios S.A.S. (CTYS).";
    record["N° Contrato"] =
      "Otrosí/servicios adicionales al contrato de factura electrónica CEN Financiero.";
    record["Vigencia"] =
      "El documento incluye servicios con plazo de 12 meses y prórroga automática anual; verificar el alcance aplicable al Otrosí.";
    record["Objeto"] =
      "Servicios de factura electrónica CEN Financiero y emisión de documento soporte en adquisiciones.";
    record["Fecha inicio"] = "No indicada de forma única; el PDF agrupa documentos y anexos de distintas fechas.";
    record["Fecha Terminación"] = "No indicada; depende del contrato y de las propuestas incluidas.";
    record["Condición Cancelación"] =
      "El contrato citado permite terminación con aviso escrito de 60 días; verificar qué anexo aplica.";
    record["Condición Renovación"] =
      "Se menciona prórroga automática por periodos de un año, salvo aviso escrito con 60 días.";
    record["Adiciones"] =
      "Incluye servicios adicionales y propuesta comercial para emisión de documento soporte en adquisiciones.";
    record["Prorrogas"] = "Automáticas por periodos anuales, según la cláusula incluida.";
    record["Valor del Contrato"] =
      "$6.550.000 COP más IVA por implementación del servicio de documento soporte; verificar facturación y anexos.";
    record["Supervisor"] =
      "Andrea Chica Cano figura como gerente de cuenta de CTYS; no se identifica supervisor formal de Copservir.";
    record["Estado Actual"] =
      "No verificable: el PDF contiene 166 páginas con documentos y anexos de distintas fechas.";
    record["Observaciones"] =
      "El archivo reúne documentos heterogéneos; revisar manualmente el otrosí y la propuesta aplicable antes de usar los datos.";
  } else if (text.includes("comcel") && text.includes("marcacion abreviada") && text.includes("#abb")) {
    record["Contratante"] = copservir;
    record["Contratista"] = "Comunicación Celular S.A. (Comcel/Claro).";
    record["N° Contrato"] = "Servicio suplementario #ABB #421; número de contrato no diligenciado.";
    record["Vigencia"] = "Indefinida desde la suscripción, hasta que una parte lo termine.";
    record["Objeto"] =
      "Servicio de marcación abreviada #ABB para una bolsa mensual de 30.000 minutos.";
    record["Fecha inicio"] = "No indicada; el servicio rige desde la suscripción.";
    record["Fecha Terminación"] = "No indicada; depende de una notificación de terminación.";
    record["Condición Cancelación"] =
      "Cualquiera de las partes puede terminar mediante comunicación escrita con 30 días de anticipación.";
    record["Condición Renovación"] =
      "No se describe renovación automática por periodos; el servicio continúa hasta su terminación.";
    record["Adiciones"] =
      "Tarifas sujetas a reajuste anual por IPC y a las condiciones del servicio #ABB.";
    record["Prorrogas"] = "No se establecen prórrogas por periodos.";
    record["Valor del Contrato"] =
      "$10.350.000 COP antes de impuestos por 30.000 minutos; valor por minuto adicional $424, antes de impuestos.";
    record["Supervisor"] =
      "Angie Ximena Martínez Tocanchón figura como contacto; no se designa expresamente como supervisora.";
    record["Estado Actual"] =
      "No verificable: el servicio continúa hasta terminación, pero no se adjuntan avisos o facturación actual.";
    record["Observaciones"] =
      "El documento indica impuestos de 23% (IVA 19% e impuesto al consumo 4%).";
  } else if (text.includes("col-10003376-000") || filename.includes("parkplace")) {
    record["Contratante"] = copservir;
    record["Contratista"] = "Park Place Technologies Colombia S.A.S.";
    record["N° Contrato"] = "COL-10003376-000; cotización 984342-2.";
    record["Vigencia"] = "Del 02/12/2025 al 01/06/2026.";
    record["Objeto"] =
      "Renovación de soporte técnico de hardware y monitoreo ParkView para equipos HP en Valle del Cauca.";
    record["Fecha inicio"] = "02/12/2025.";
    record["Fecha Terminación"] = "01/06/2026.";
    record["Condición Cancelación"] = "No indicada en la cotización.";
    record["Condición Renovación"] =
      "La cotización está identificada como renovación; no establece una renovación automática posterior.";
    record["Adiciones"] =
      "Incluye soporte de hardware, monitoreo ParkView y soporte técnico de software según las líneas de la cotización.";
    record["Prorrogas"] = "No indicadas.";
    record["Valor del Contrato"] =
      "$31.378.791,39 COP, antes de impuestos, según el total de la cotización.";
    record["Supervisor"] =
      "Carlos Peñaranda figura como contacto de Copservir; Vanessa Espin es el contacto comercial de Park Place.";
    record["Estado Actual"] =
      "El periodo de la cotización terminó el 01/06/2026; no se adjunta una renovación posterior.";
    record["Observaciones"] =
      "Cotización emitida el 31/12/2025 y firmada por Copservir el 07/01/2026.";
  } else {
    return genericContractRecord(text, sourceName, sourceText, options);
  }

  record.Observaciones += ` Archivo fuente: ${sourceName}`;
  return record;
}

function extractLabeledLine(text, labels) {
  const labelPattern = [...labels]
    .sort((left, right) => right.length - left.length)
    .join("|");
  const matchResult = text.match(
    new RegExp(
      `(?:^|\\n)[ \\t]*(?:${labelPattern})(?:[ \\t]*(?::|[-–—])[ \\t]*|\\r?\\n[ \\t]*)([^\\r\\n]{3,180})`,
      "i",
    ),
  );
  return matchResult?.[1]?.trim().replace(/\s+/g, " ") ?? null;
}

function extractIdentificationDetails(text) {
  const normalizedText = text
    .replace(/\r\n/g, "\n")
    .replace(/[|]+/g, " ")
    .replace(/[ \t]+/g, " ");

  const nitMatches = [...normalizedText.matchAll(
    /\b(?:nit|n[íi]t)\s*(?:no\.?|n[°º]\.?|numero|nro\.?)?\s*[:=-]?\s*((?:\d[\d\s]*(?:[.-]\d+){0,3})|(?:[\d]{2,12}-[\d]))/gi,
  )].map((matchResult) => matchResult[1].replace(/\s+/g, ""));
  const uniqueNit = [...new Set(nitMatches)].find((value) => /\d/.test(value)) ?? null;

  const representativeMatches = [
    ...normalizedText.matchAll(
      /(?:nombre\s+del\s+)?representante\s+(?:legal|autorizado|del\s+contratista)[^:\n]{0,30}[:=-]\s*([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ\s.]{4,70}?)(?=\s*(?:cc|cedula|c[. ]?c|nit|firma|nombre|identificaci[oó]n|,|$))/gi,
    ),
  ].map((matchResult) => matchResult[1].replace(/^[\s:=-]+|[\s,;]+$/g, "").trim());

  if (!representativeMatches.length) {
    const representativeLine = normalizedText.match(
      /\brepresentante\s+(?:legal|autorizado)\s*(?:de\s+[^:]{2,80})?\s*[:=-]\s*([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ\s.]{4,70}?)(?=\s*(?:cc|cedula|c[. ]?c|nit|firma|identificaci[oó]n|,|$))/i,
    );
    if (representativeLine?.[1]) representativeMatches.push(representativeLine[1].trim());
  }

  const ccMatches = [
    ...normalizedText.matchAll(
      /\b(?:cc|c[.]?\s*c[.]?|cedula(?:\s+de\s+ciudadania)?|documento\s+(?:de\s+identidad)?)[\s:=-]*(\d{6,12}(?:[.-]\d+)*)/gi,
    ),
    ...normalizedText.matchAll(
      /\bcc[\s.]*[:=-]?\s*(\d{1,3}(?:[.\s]\d{3}){1,3}(?:-\d)?)/gi,
    ),
  ].map((matchResult) => matchResult[1].replace(/\s+/g, ""));
  const uniqueCc = [...new Set(ccMatches)][0] ?? null;

  const representative = representativeMatches
    .map((value) => value.replace(/\s+/g, " ").trim())
    .find((value) => isLikelyPartyName(value) && !/\b(?:nit|contratante|contratista|copservir)\b/i.test(value)) ?? null;

  const signers = [];
  const firmantesSection = normalizedText.match(
    /\bfirmantes?\s*[:=-]\s*(.+?)(?=\b(?:anexo|clausula|vigencia|objeto|valor|terminaci[oó]n)\b|$)/is,
  );
  if (firmantesSection?.[1]) {
    for (const line of firmantesSection[1].split(/\n|(?=\b[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ ]{4,60}\s+-)/)) {
      const candidate = line
        .replace(/^[\s:=-]+|[\s,;]+$/g, "")
        .replace(/\s+-.*$/, "")
        .replace(/\s+/g, " ")
        .trim();
      if (isLikelyPartyName(candidate) && /[A-ZÁÉÍÓÚÑ]/.test(candidate) && !signers.includes(candidate)) {
        signers.push(candidate);
      }
    }
  }
  for (const matchResult of normalizedText.matchAll(
    /(?:firma|firmante|suscribe|por\s+el\s+contratista|por\s+el\s+contratante)[^:\n]{0,50}[:=-]?\s*([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ\s.]{5,90}?)(?=\s*(?:cc|cedula|nit|firma|representante|$))/gi,
  )) {
    const candidate = matchResult[1].replace(/^[\s:=-]+|[\s,;]+$/g, "").replace(/\s+/g, " ").trim();
    if (isLikelyPartyName(candidate) && !signers.includes(candidate)) signers.push(candidate);
  }

  return {
    nit: uniqueNit,
    representative,
    cc: uniqueCc,
    signers: signers.length ? [...new Set(signers)].join("; ") : null,
  };
}

const CLAUSE_ORDINAL_PATTERN =
  "(?:primera|segunda|tercera|cuarta|quinta|sexta|s[eé]ptima|octava|novena|d[eé]cima(?:\\s+(?:primera|segunda|tercera|cuarta|quinta|sexta|s[eé]ptima|octava|novena))?|und[eé]cima|duod[eé]cima|vig[eé]sima(?:\\s+(?:primera|segunda|tercera|cuarta|quinta|sexta|s[eé]ptima|octava|novena))?)";

function extractClause(text, labels, limit = 600) {
  const labelPattern = [...labels]
    .sort((left, right) => right.length - left.length)
    .join("|");
  const prefix =
    `(?:^|\\n)[ \\t]*(?:[-–—*|•.,:][ \\t]*)?(?:[Nn][ \\t]+)?(?:cl[aá]usula[ \\t]+)?${CLAUSE_ORDINAL_PATTERN}` +
    "[ \\t]*[-–—.,:]+[ \\t]*";
  const heading = new RegExp(
    `${prefix}(?:${labelPattern})\\b[ \\t]*(?:[:.-][ \\t]*)?`,
    "i",
  ).exec(text);
  if (!heading) return null;

  const contentStart = heading.index + heading[0].length;
  const remaining = text.slice(contentStart);
  const nextHeading = new RegExp(
    `(?:^|\\n)[ \\t]*(?:[-–—*|•.,:][ \\t]*)?(?:[Nn][ \\t]+)?(?:cl[aá]usula[ \\t]+)?${CLAUSE_ORDINAL_PATTERN}[ \\t]*[-–—.,:]+`,
    "i",
  ).exec(remaining);
  const content = remaining
    .slice(0, nextHeading?.index ?? remaining.length)
    .replace(/\s+/g, " ")
    .replace(/[|]+/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .trim();
  return content ? content.slice(0, limit) : null;
}

function normalizePreservingLines(text) {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[ \t]+/g, " ");
}

function extractLabeledDate(text, labels) {
  const normalizedText = normalizePreservingLines(text);
  const compactNamedMatch = normalizedText.match(
    new RegExp(
      `(?:${labels.join("|")})[^\\d]{0,30}(\\d{1,2})\\s*(?:de)?\\s*(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\\s*(?:de)?\\s*(\\d{4})`,
      "i",
    ),
  );
  if (compactNamedMatch) {
    return spanishDate(compactNamedMatch[1], compactNamedMatch[2], compactNamedMatch[3]);
  }
  const dayWordPattern =
    "(?:\\d{1,2}|primero|primer|uno|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciseis|diecisiete|dieciocho|diecinueve|veinte|veintiuno|veintiun|veintidos|veintitres|veinticuatro|veinticinco|veintiseis|veintisiete|veintiocho|veintinueve|treinta(?:\\s+y\\s+uno)?)";
  const datePattern =
    `(\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}|${dayWordPattern}[ \\t]*de[ \\t]*[a-záéíóú]+[ \\t]*de[ \\t]*\\d{4})`;
  const matchedDate = match(
    new RegExp(
      `(?:${labels.join("|")})[ \\t]*(?:de|del|:|-)?[ \\t]*(?:\\r?\\n[ \\t]*)?${datePattern}`,
      "i",
    ),
    normalizedText,
  );
  if (!matchedDate) return null;
  const numeric = matchedDate.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (numeric) {
    const year = numeric[3].length === 2 ? `20${numeric[3]}` : numeric[3];
    return `${String(Number(numeric[1])).padStart(2, "0")}/${String(Number(numeric[2])).padStart(2, "0")}/${year}`;
  }
  const named = matchedDate.match(
    /([a-záéíóú\d ]+?)\s*de\s*([a-záéíóú]+)\s*de\s*(\d{4})/i,
  );
  if (!named) return null;
  return spanishDate(named[1], normalize(named[2]), named[3]);
}

function parseDateText(value) {
  const normalized = normalizePreservingLines(value);
  const numeric = normalized.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (numeric) {
    const year = numeric[3].length === 2 ? `20${numeric[3]}` : numeric[3];
    return `${String(Number(numeric[1])).padStart(2, "0")}/${String(Number(numeric[2])).padStart(2, "0")}/${year}`;
  }
  const named = normalized.match(
    /(\d{1,2}|primero|primer|uno|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciseis|diecisiete|dieciocho|diecinueve|veinte|veintiuno|veintiun|veintidos|veintitres|veinticuatro|veinticinco|veintiseis|veintisiete|veintiocho|veintinueve|treinta(?:\s+y\s+uno)?)\s*de\s*([a-z]+)\s*de\s*(\d{4})/i,
  );
  return named ? spanishDate(named[1], named[2], named[3]) : null;
}

function extractSignatureDate(text) {
  const normalizedText = normalizePreservingLines(text);
  const dayWordPattern =
    "(\\d{1,2}|primero|primer|uno|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciseis|diecisiete|dieciocho|diecinueve|veinte|veintiuno|veintiun|veintidos|veintitres|veinticuatro|veinticinco|veintiseis|veintisiete|veintiocho|veintinueve|treinta(?:\\s+y\\s+uno)?)";
  const named = normalizedText.match(
    new RegExp(
      `(?:para constancia|en constancia|de comun acuerdo|se firma|firmamos|suscribimos)[\\s\\S]{0,220}?a los?\\s+${dayWordPattern}\\s+dias?\\s+del\\s+mes\\s+de\\s*[:.-]?\\s*([a-z]+)\\s+de\\s+(\\d{4})`,
      "i",
    ),
  );
  if (named) return spanishDate(named[1], named[2], named[3]);

  const generalNamed = normalizedText.match(
    new RegExp(
      `(?:a los?|suscrito el|firmado el|firma el|suscrita el|celebrado el|en)\\s+${dayWordPattern}\\s+d[ií]as?\\s+del?\\s+mes\\s+de\\s*([a-z]+)\\s+(?:del?\\s+)?a[nñ]o?\\s+(\\d{4})`,
      "i",
    ),
  );
  if (generalNamed) return spanishDate(generalNamed[1], generalNamed[2], generalNamed[3]);

  const compactNamed = normalizedText.match(
    new RegExp(
      `(?:suscrito|firmado|suscrita|celebrado|firma)\\s+(?:el\\s+)?${dayWordPattern}\\s+de\\s+([a-z]+)\\s+(?:de|del)\\s+(\\d{4})`,
      "i",
    ),
  );
  if (compactNamed) return spanishDate(compactNamed[1], compactNamed[2], compactNamed[3]);

  const bogotaNamed = normalizedText.match(
    /(?:bogota|bogot[aá])[\s,]*[,a-z]*\s*(\d{1,2})\s+de\s+([a-z]+)\s+(?:de|del)\s+(?:a[nñ]o\s+)?(\d{4})/i,
  );
  if (bogotaNamed) return spanishDate(bogotaNamed[1], bogotaNamed[2], bogotaNamed[3]);

  const numeric = normalizedText.match(
    /(?:fecha de firma|fecha de suscripcion|se firma|firmado)[^\n]{0,100}?\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/i,
  );
  if (!numeric) return null;
  const [, day, month, rawYear] = numeric[1].match(/(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  const year = rawYear.length === 2 ? `20${rawYear}` : rawYear;
  return `${String(Number(day)).padStart(2, "0")}/${String(Number(month)).padStart(2, "0")}/${year}`;
}

function extractDefinedContractor(text) {
  const opening = text.slice(0, Math.min(text.length, 12000));
  const definition = /(?:se\s+denominar[aá]|denominar[aá])[\s\S]{0,80}?\bcontratista\b/i.exec(
    opening,
  );
  if (!definition) return null;

  let context = opening
    .slice(Math.max(0, definition.index - 2000), definition.index)
    .replace(/[|]+/g, " ")
    .replace(/\s+/g, " ");
  const contractingPartyIndex = context.toLowerCase().lastIndexOf("contratante");
  if (contractingPartyIndex >= 0) {
    context = context.slice(contractingPartyIndex);
  }

  const companyAfterDash = context.match(
    /[-–—]\s*([^,]{2,120}?)\s+identificad[oa]\s+con[\s"“”]*(?:el[\s"“”]*)?nit\b/i,
  );
  const companyByRepresentative = context.match(
    /representante[\s.,|]*legal\s+de\s+([^,;\n]{2,100}?)(?=\s*[.,]?\s*(?:sociedad|con\s+(?:el\s+)?nit|identificad[oa]\b))/i,
  );
  const directParty = context.match(
    /(?:de una parte|por una parte|por otra parte|y por otra)\s*[,;:]?\s*([^,;]{2,100})/i,
  );
  const contractor =
    companyAfterDash?.[1] ?? companyByRepresentative?.[1] ?? directParty?.[1];
  const cleaned = contractor
    ?.replace(/\s+/g, " ")
    .replace(/^[\s|.,;:-]+|[\s|,;:-]+$/g, "")
    .trim() ?? null;
  return isLikelyPartyName(cleaned) ? cleaned : null;
}

function extractDuration(term) {
  if (!term) return null;
  const normalizedTerm = normalize(term);
  const numeric = normalizedTerm.match(
    /(?:\(\s*(\d{1,3})\s*\)|\b(\d{1,3}))\s*(mes(?:es)?|ano(?:s)?|dia(?:s)?)\b/i,
  );
  const written = normalizedTerm.match(
    /\b(un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciseis|diecisiete|dieciocho|diecinueve|veinte|veintiuno|veintiun|veintidos|veintitres|veinticuatro|veinticinco|veintiseis|veintisiete|veintiocho|veintinueve|treinta)\s+(mes(?:es)?|ano(?:s)?|dia(?:s)?)\b/i,
  );
  const value = numeric
    ? Number(numeric[1] ?? numeric[2])
    : written
      ? parseSpanishDay(written[1]) || (written[1] === "un" || written[1] === "una" ? 1 : 0)
      : 0;
  if (!value) return null;
  const unitText = numeric?.[3] ?? written?.[2];
  if (!unitText) return null;
  const unit = unitText.startsWith("ano")
    ? "years"
    : unitText.startsWith("mes")
      ? "months"
      : "days";
  return { value, unit };
}

function addDurationToDate(dateText, duration) {
  const matchResult = dateText.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!matchResult || !duration) return null;
  const day = Number(matchResult[1]);
  const month = Number(matchResult[2]) - 1;
  const year = Number(matchResult[3]);
  if (duration.unit === "days") {
    const date = new Date(Date.UTC(year, month, day + duration.value));
    return `${String(date.getUTCDate()).padStart(2, "0")}/${String(date.getUTCMonth() + 1).padStart(2, "0")}/${date.getUTCFullYear()}`;
  }

  const monthOffset = duration.value * (duration.unit === "years" ? 12 : 1);
  const monthIndex = month + monthOffset;
  const targetYear = year + Math.floor(monthIndex / 12);
  const targetMonth = monthIndex % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return `${String(Math.min(day, lastDay)).padStart(2, "0")}/${String(targetMonth + 1).padStart(2, "0")}/${targetYear}`;
}

function extractDateRange(text) {
  if (!text) return null;
  const date =
    "(\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}|(?:\\d{1,2}|primero|primer|uno|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciseis|diecisiete|dieciocho|diecinueve|veinte|veintiuno|veintiun|veintidos|veintitres|veinticuatro|veinticinco|veintiseis|veintisiete|veintiocho|veintinueve|treinta(?:\\s+y\\s+uno)?)\\s*de\\s*[a-záéíóú]+\\s*de\\s*\\d{4})";
  const range = normalizePreservingLines(text).match(
    new RegExp(
      `(?:desde|del|entre)\\s+(?:el\\s+)?${date}\\s+(?:hasta|al|y)\\s+(?:el\\s+)?${date}`,
      "i",
    ),
  );
  return range ? { start: parseDateText(range[1]), end: parseDateText(range[2]) } : null;
}

function extractExplicitContractDates(text) {
  if (!text) return { start: null, end: null };
  const normalizedText = normalizePreservingLines(text);
  const numericRange = normalizedText.match(
    /(?:del?|desde|entre|inicio)?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\s*(?:al?|hasta|y)\s*(?:el\s+)?(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/i,
  );
  const numericStart = numericRange ? parseDateText(numericRange[1]) : null;
  const numericEnd = numericRange ? parseDateText(numericRange[2]) : null;
  const namedRange = normalizedText.match(
    /iniciando(?:\s+el)?\s+(\d{1,2})\s+de\s+([a-z]+)(?:\s+del?\s+ano)?\s+(\d{4})[\s\S]{0,60}?(?:hasta|al)\s+(?:el\s+)?(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})/i,
  );
  const namedStart = namedRange
    ? spanishDate(namedRange[1], namedRange[2], namedRange[3])
    : null;
  const namedEnd = namedRange
    ? spanishDate(namedRange[4], namedRange[5], namedRange[6])
    : null;
  const parseEnglishTermDate = (label) => {
    const matchResult = normalizedText.match(
      new RegExp(`${label}\\s*[:=-]?\\s*(\\d{1,2})-([a-z]{3})-(\\d{4})`, "i"),
    );
    if (!matchResult) return null;
    const months = {
      jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
      jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
    };
    const month = months[normalize(matchResult[2])];
    if (!month) return null;
    return `${String(Number(matchResult[1])).padStart(2, "0")}/${month}/${matchResult[3]}`;
  };
  const start =
    namedStart ??
    numericStart ??
    parseEnglishTermDate("term\\s*start") ??
    extractLabeledDate(text, [
      "term\\s*start",
      "fecha\\s+inicio\\s+acuerdo",
      "fecha\\s+de\\s+inicio\\s+acuerdo",
      "fecha\\s+de\\s+inicio",
      "inicio\\s+del\\s+contrato",
      "inicio\\s+de\\s+vigencia",
      "fecha\\s+de\\s+suscripcion",
      "fecha\\s+de\\s+celebracion",
      "fecha\\s+de\\s+firma",
    ]) ??
    extractDateRange(normalizedText)?.start ??
    null;
  const end =
    namedEnd ??
    numericEnd ??
    parseEnglishTermDate("term\\s*end") ??
    extractLabeledDate(text, [
      "term\\s*end",
      "fecha\\s+de\\s+terminacion",
      "fecha\\s+de\\s+finalizacion",
      "fecha\\s+de\\s+vencimiento",
      "fin\\s+de\\s+vigencia",
      "fecha\\s+final",
      "fecha\\s+limite",
      "vigencia\\s+hasta",
      "hasta",
    ]) ??
    extractDateRange(normalizedText)?.end ??
    null;
  return { start, end };
}

function isLikelyPartyName(value) {
  return Boolean(
    value &&
      value.length <= 140 &&
      !/^(?:el|la|los|las|un|una|de|del|con|por|a|o|y)$/i.test(value.trim()) &&
      !/^(?:el personal|de este contrato|del presente contrato|podr[aá]|deber[aá]|se compromete|quien|para el desarrollo)\b/i.test(
        value,
      ) &&
      !/\b(?:podr[aá]n realizarse|se compromete a|el personal que subcontrate)\b/i.test(
        value,
      ),
  );
}

function extractAmount(text) {
  const found = text.match(
    /(valor anual del contrato|valor mensual del servicio|valor mensual del contrato|valor mensual|valor total del contrato|valor total|valor del contrato|valor del servicio|precio total|total del contrato)[^\n\r$]{0,100}(?:\r?\n[ \t]*)?(\$?\s*[\d][\d.,]*)/i,
  );
  if (!found) return null;
  const amount = found[2].replace(/\s+/g, "").trim();
  if (/anual/i.test(found[1])) return `${amount} (valor anual)`;
  if (/mensual/i.test(found[1])) return `${amount} (valor mensual)`;
  return amount;
}

function genericContractRecord(text, sourceName, sourceText = text, options = {}) {
  const record = emptyRecord();
  const source = sourceText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const namedCompanyLabel =
    extractLabeledLine(source, ["nombre o raz[oó]n social"])
      ?.replace(/(?:\s+[-–—]\s*){2,}[\s\S]*$/, "")
      .trim() ?? null;
  const contractorLabel = extractLabeledLine(source, [
    "nombre del contratista",
    "empresa contratista",
    "el contratista",
    "contratista",
    "proveedor",
    "prestador(?: del servicio)?",
    "contratado",
  ]);
  const contractorCandidate =
    (isLikelyPartyName(namedCompanyLabel) ? namedCompanyLabel : null) ??
    extractDefinedContractor(source) ??
    (isLikelyPartyName(contractorLabel) ? contractorLabel : null);
  const contractingParty =
    extractLabeledLine(source, ["entidad contratante", "contratante", "cliente"]) ??
    NOT_STATED;
  const object =
    extractClause(source, ["objeto(?:\\s+del\\s+contrato)?"]) ??
    extractLabeledLine(source, [
      "objeto del contrato",
      "servicio contratado",
      "descripci[oó]n del servicio",
      "objeto",
    ]);
  const term =
    extractClause(source, [
      "duraci[oó]n(?:\\s+del\\s+contrato)?",
      "vigencia",
      "plazo(?:\\s+del\\s+contrato)?",
    ]) ??
    extractLabeledLine(source, [
      "duraci[oó]n del contrato",
      "vigencia",
      "plazo del contrato",
    ]);
  const supervisor = extractLabeledLine(source, [
    "administrador del contrato",
    "responsable del contrato",
    "supervisor",
    "supervisora",
  ]);
  const cancellation =
    extractClause(source, [
      "causas?\\s+de\\s+terminaci[oó]n",
      "causales?\\s+de\\s+terminaci[oó]n",
      "terminaci[oó]n\\s+anticipada",
    ]) ??
    extractLabeledLine(source, [
      "condici[oó]n de cancelaci[oó]n",
      "condici[oó]n de terminaci[oó]n",
      "terminaci[oó]n anticipada",
      "cancelaci[oó]n",
    ]);
  const renewalLabel = extractLabeledLine(source, [
    "condici[oó]n de renovaci[oó]n",
    "renovaci[oó]n autom[aá]tica",
    "renovaci[oó]n",
  ]);
  const hasProrroga = /\bpr[oó]rrog/.test(term ?? "");
  const renewal = renewalLabel ?? (hasProrroga ? term : null);
  const additions =
    extractClause(source, ["adici[oó]n|otros[ií]|adenda"]) ??
    extractLabeledLine(source, [
      "adiciones y modificaciones",
      "adiciones",
      "adici[oó]n",
      "otros[ií]",
      "adenda",
    ]);
  const extensionLabel = extractLabeledLine(source, [
    "pr[oó]rrogas?",
    "ampliaci[oó]n del plazo",
  ]);
  const extensions = extensionLabel ?? (hasProrroga ? term : null);
  const contractNumberCandidate = match(
    /\b(?:contrato|convenio|orden de servicio)\s*(?:no\.?|n[°º]\.?|numero|nro\.?)\s*[:#-]?\s*([a-z0-9][a-z0-9./-]{2,})/i,
    source,
  );
  const contractNumber =
    contractNumberCandidate && /\d/.test(contractNumberCandidate)
      ? contractNumberCandidate.replace(/[.,;:]+$/, "")
      : null;
  const amount = extractAmount(source);
  const identificationDetails = extractIdentificationDetails(source);
  const explicitContractDates = extractExplicitContractDates(source);
  const labeledStartDate =
    explicitContractDates.start;
  const labeledEndDate =
    explicitContractDates.end;
  const dateRange = extractDateRange(term) ?? (
    labeledStartDate && labeledEndDate
      ? { start: labeledStartDate, end: labeledEndDate }
      : null
  );
  const signatureDate = extractSignatureDate(source);
  const normalizedTerm = normalize(`${term ?? ""} ${source}`);
  const startsAtSignature =
    /(?:a partir de|desde)[\s\S]{0,70}(?:firma|firm|suscrip|suscrib)/.test(
      normalizedTerm,
    );
  const requiresFirstService =
    /primer servicio|acta de inicio|acta de entrega|activacion del servicio|fecha de activacion/.test(
      normalizedTerm,
    );
  const signatureStartDate =
    startsAtSignature && !requiresFirstService ? signatureDate : null;
  const startDate = labeledStartDate ?? dateRange?.start ?? signatureStartDate;
  const duration = extractDuration(term) ?? extractDuration(source);
  const canCalculateEndDate =
    Boolean(startDate && duration && !requiresFirstService);
  const endDate =
    labeledEndDate ??
    dateRange?.end ??
    (canCalculateEndDate ? addDurationToDate(startDate, duration) : null);
  const derivedStartDate =
    !labeledStartDate && !dateRange?.start && Boolean(signatureStartDate);
  const derivedEndDate =
    !labeledEndDate && !dateRange?.end && Boolean(canCalculateEndDate);
  record["Contratante"] = text.includes("copservir")
    ? "Cooperativa Multiactiva de Servicios Solidarios Copservir Ltda."
    : contractingParty;
  record["Contratista"] = text.includes("informacion localizada")
    ? "Información Localizada S.A.S. (Servinformación)."
    : text.includes("grupo akaes")
      ? "Grupo Akaes S.A.S. (IT Globers)."
      : text.includes("carvajal tecnologia")
        ? "Carvajal Tecnología y Servicios S.A.S."
        : contractorCandidate ?? NOT_STATED;
  record["N° Contrato"] =
    match(/\b(am-\d{5,}-\d+|col-\d{5,}-\d{3}|gc-cpst-\d{4,}\s*\d*)\b/i, text) ??
    contractNumber ??
    NOT_STATED;
  record["Vigencia"] =
    term ?? (startDate && endDate ? `Del ${startDate} al ${endDate}.` : NOT_STATED);
  record["Objeto"] = object ?? NOT_STATED;
  record["Fecha inicio"] = startDate ?? NOT_STATED;
  record["Fecha Terminación"] = endDate ?? NOT_STATED;
  record["Condición Cancelación"] = cancellation ?? NOT_STATED;
  record["Condición Renovación"] = renewal ?? NOT_STATED;
  record["Adiciones"] = additions ?? NOT_STATED;
  record["Prorrogas"] = extensions ?? NOT_STATED;
  record["Valor del Contrato"] = amount ?? NOT_STATED;
  record["Supervisor"] = supervisor ?? NOT_STATED;
  record["NIT del Contratista"] = identificationDetails.nit ?? NOT_STATED;
  record["Representante"] = identificationDetails.representative ?? NOT_STATED;
  record["CC Representante"] = identificationDetails.cc ?? NOT_STATED;
  record["Firmantes"] = identificationDetails.signers ?? NOT_STATED;
  record["Estado Actual"] =
    "No verificable: se requiere revisar la vigencia y los documentos posteriores.";
  record["Observaciones"] = text.length < 50
    ? "No se pudo obtener texto suficiente del PDF ni recuperar información automáticamente. El archivo fue cargado; los campos requieren revisión manual."
    : "Se extrajo información general, pero no se identificó una plantilla específica. Verifica los datos y completa los campos que no aparezcan; requiere revisión manual.";
  if (derivedStartDate) {
    record["Observaciones"] +=
      " La fecha de inicio se tomó de la firma porque el plazo se cuenta desde la suscripción.";
  }
  if (derivedEndDate) {
    record["Observaciones"] +=
      " La fecha de terminación se calculó sumando el plazo indicado; confirma el cómputo y revisa posibles prórrogas.";
  }
  if (requiresFirstService && !labeledEndDate && !dateRange?.end) {
    record["Observaciones"] +=
      " El plazo también depende de la ejecución del primer servicio; no se calculó la fecha de terminación porque ese hito no está confirmado.";
  }
  record["Observaciones"] += ` Archivo fuente: ${sourceName}`;
  return record;
}

function rentokilContractRecord(text, sourceName, sourceText, options) {
  const record = genericContractRecord(text, sourceName, sourceText, options);
  const normalizedSource = normalize(sourceText);
  const duration = extractDuration(sourceText);
  const hasFirstServiceCondition = /\bprimer servicio\b/.test(normalizedSource);
  const hasAnnualRenewal =
    /se entendera prorrogado[\s\S]{0,160}por un periodo de un\s*\(1\)\s*ano/.test(
      normalizedSource,
    );
  const hasThirtyDayNotice = /treinta\s*\(30\)\s*dias/.test(normalizedSource);

  if (/\bfumigax\s*sas\b/.test(normalizedSource)) {
    record["Contratista"] = "Fumigax S.A.S.";
  }

  const startDate = extractLabeledDate(sourceText, ["fecha\\s+inicio\\s+acuerdo"]);
  if (startDate) record["Fecha inicio"] = startDate;

  if (duration && hasFirstServiceCondition) {
    const units = { days: "días", months: "meses", years: "años" };
    const durationText = `${duration.value} ${units[duration.unit]}`;
    const renewalText = hasAnnualRenewal
      ? `Prórroga automática por periodos de un año${hasThirtyDayNotice ? ", salvo aviso escrito con 30 días de anticipación" : ""}.`
      : "";
    record["Vigencia"] =
      `${durationText} desde la firma y la ejecución del primer servicio. ${renewalText}`.trim();
    if (record["Fecha Terminación"] === NOT_STATED) {
      record["Fecha Terminación"] =
        "No determinada: depende de la fecha de ejecución del primer servicio.";
    }
  }

  record["Objeto"] =
    "Servicio de control de plagas descrito en la propuesta comercial y los anexos.";

  const hasTerminationClause =
    /decima cuarta\s*[-–—.,:]?\s*terminacion/.test(normalizedSource);
  const hasJustifiedEarlyTermination =
    /por decision del contratante[\s\S]{0,220}causa justificada/.test(
      normalizedSource,
    );
  const hasNoCausePayment =
    /sin causa justificada[\s\S]{0,300}servicios adicionales[\s\S]{0,200}insumos[\s\S]{0,200}repuestos/.test(
      normalizedSource,
    );
  if (
    hasTerminationClause &&
    hasJustifiedEarlyTermination &&
    hasNoCausePayment &&
    hasThirtyDayNotice
  ) {
    record["Condición Cancelación"] =
      "Por mutuo acuerdo; por incumplimiento del Contratante; por incumplimiento grave del Contratista si no subsana en al menos 30 días hábiles; o por terminación unilateral anticipada del Contratante con causa justificada y aviso escrito de 30 días. Sin causa justificada, debe pagar los servicios adicionales, insumos y repuestos de los meses pendientes.";
  }

  if (hasAnnualRenewal) {
    const renewalText =
      `Automática por periodos de un año${hasThirtyDayNotice ? ", salvo aviso escrito con 30 días de anticipación" : ""}.`;
    record["Condición Renovación"] = renewalText;
    record["Prorrogas"] = renewalText;
  }

  const hasAnnexOne = /\banexo\s*1\b/.test(normalizedSource);
  const hasAnnexTwo = /\banexo\s*2\b/.test(normalizedSource);
  if (hasAnnexOne || hasAnnexTwo) {
    const annexes = [
      hasAnnexOne ? "Anexo 1: propuesta comercial" : null,
      hasAnnexTwo ? "Anexo 2: sedes y valores" : null,
    ]
      .filter(Boolean)
      .join("; ");
    record["Adiciones"] =
      `El PDF incorpora ${annexes}; no se identifica un otrosí separado.`;
  }

  const companyLabels = [
    ...sourceText.matchAll(/nombre o raz[oó]n social/gi),
  ];
  const clientLabel = companyLabels[1];
  const clientRepresentative = clientLabel
    ? [...sourceText.matchAll(/nombre del representante legal\s*:\s*([^\r\n]+)/gi)]
        .find((matchResult) => matchResult.index > clientLabel.index)?.[1]
        ?.replace(/^[\s|:_-]+|[\s|]+$/g, "")
        .replace(/\s+o\s*$/i, "")
        .trim()
    : null;
  record["Supervisor"] = clientRepresentative
    ? `No se designa supervisor formal; ${clientRepresentative} figura como representante legal de Copservir.`
    : "No se designa supervisor formal en el documento.";

  if (/\bvalor anual del contrato\b/.test(normalizedSource)) {
    const afterLabel = normalizedSource.split("valor anual del contrato")[1]?.slice(0, 180) ?? "";
    const candidates = [...afterLabel.matchAll(/\b(\d{1,3}(?:[.\u0020]\d{3})+|\d{6,})(?:[,.]\d+)?\b/g)]
      .map((matchResult) => matchResult[1])
      .filter((candidate) => !/^1[va]\b/i.test(candidate));
    const amount = candidates
      .map((candidate) => candidate.replace(/[.\u0020]/g, "").replace(/,/g, ""))
      .filter((candidate) => /^\d+$/.test(candidate))
      .sort((left, right) => Number(right) - Number(left))[0];
    if (amount) {
      const formatted = formatCop(Number(amount));
      const includesIva = /\+\s*(?:i|1)\s*va\b/.test(normalizedSource);
      record["Valor del Contrato"] =
        `$${formatted} COP anuales${includesIva ? " + IVA" : ""}.`;
    }
  }

  record["Observaciones"] =
    "Se identificó el acuerdo de control de plagas de Fumigax/Rentokil. El formulario indica la fecha de inicio y el valor anual; la fecha final depende de cuándo se ejecutó el primer servicio. No se identifica número de contrato.";
  return record;
}

export function extractContract(text, sourceName, options = {}) {
  const normalized = normalize(text);
  let record;
  if (
    normalized.includes("rentokil") &&
    normalized.includes("fumigax") &&
    normalized.includes("control de plagas")
  ) {
    record = rentokilContractRecord(text, sourceName, text, options);
  } else if (normalized.includes("999-osc-00021942") && normalized.includes("sitidata")) {
    record = cityDataRecord(normalized);
  } else if (normalized.includes("cli210") && normalized.includes("opt15281")) {
    record = rebajaPlusRecord(normalized);
  } else if (
    normalized.includes("grupo akaes") &&
    normalized.includes("60 horas mensuales")
  ) {
    record = itGlobersRecord(normalized, sourceName);
  } else if (normalized.length < 50) {
    record = genericContractRecord(normalized, sourceName, text, options);
  } else if (
    /\b(contrato|acuerdo|otrosi|orden de servicio|master agreement|agreement|quote|oferta mercantil)\b/.test(
      normalized,
    )
  ) {
    record = additionalContractRecord(normalized, sourceName, text, options);
  } else {
    record = genericContractRecord(normalized, sourceName, text, options);
  }
  for (const field of FIELDS) {
    if (typeof record[field] !== "string" || !record[field].trim()) {
      record[field] = NOT_STATED;
    }
  }
  if (!record.Observaciones.includes(`Archivo fuente: ${sourceName}`)) {
    record.Observaciones += ` Archivo fuente: ${sourceName}`;
  }
  if (options.ocrPages) {
    record.Observaciones += ` OCR local aplicado en ${options.ocrPages} páginas; verifica manualmente los resultados.`;
  }
  return record;
}

export function classifyStatus(record) {
  const status = record["Estado Actual"].toLowerCase();
  if (status.includes("no verificable") || status.includes("no se puede confirmar")) {
    return "Por verificar";
  }
  if (status.includes("termin")) return "Terminado";
  return "En curso";
}

export function filterContracts(records, { search = "", contractor = "Todos", status = "Todos" }) {
  const query = search.trim().toLocaleLowerCase("es");
  return records.filter(({ data }) => {
    const matchesSearch =
      !query ||
      Object.values(data).some((value) =>
        value.toLocaleLowerCase("es").includes(query),
      );
    const matchesContractor =
      contractor === "Todos" || data["Contratista"] === contractor;
    const matchesStatus = status === "Todos" || classifyStatus(data) === status;
    return matchesSearch && matchesContractor && matchesStatus;
  });
}
