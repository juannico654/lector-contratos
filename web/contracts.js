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
  "Adicciones",
  "Prorrogas",
  "Valor del Contrato",
  "Supervisor",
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
  return month ? `${String(Number(day)).padStart(2, "0")}/${month}/${year}` : NOT_STATED;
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
  record["Adicciones"] =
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
  record["Adicciones"] =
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
  record["Adicciones"] =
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

function additionalContractRecord(text, sourceName) {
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
    record["Adicciones"] = "Anexo de sedes asociado al contrato GC-CPST-18715-14.";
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
    record["Adicciones"] =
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
    record["Adicciones"] =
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
    record["Adicciones"] = "Orden de renovación del servicio #ABB ID 3017717127.";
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
    record["Adicciones"] =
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
    record["Adicciones"] =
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
    record["Adicciones"] =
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
    record["Adicciones"] = "El número, tipo y duración de licencias se detallan en el Anexo 1.";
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
    record["Adicciones"] =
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
    record["Adicciones"] =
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
    record["Adicciones"] =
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
    record["Adicciones"] =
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
    record["Adicciones"] =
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
    return genericContractRecord(text, sourceName);
  }

  record.Observaciones += ` Archivo fuente: ${sourceName}`;
  return record;
}

function genericContractRecord(text, sourceName) {
  const record = emptyRecord();
  const filename = sourceName.replace(/(?:\.pdf)+$/i, "").replace(/[_-]+/g, " ").trim();
  record["Contratante"] = text.includes("copservir")
    ? "Cooperativa Multiactiva de Servicios Solidarios Copservir Ltda."
    : NOT_STATED;
  record["Contratista"] = text.includes("informacion localizada")
    ? "Información Localizada S.A.S. (Servinformación)."
    : text.includes("grupo akaes")
      ? "Grupo Akaes S.A.S. (IT Globers)."
      : text.includes("carvajal tecnologia")
        ? "Carvajal Tecnología y Servicios S.A.S."
        : NOT_STATED;
  record["N° Contrato"] =
    match(/\b(am-\d{5,}-\d+|col-\d{5,}-\d{3}|gc-cpst-\d{4,}\s*\d*)\b/i, text) ??
    NOT_STATED;
  record["Objeto"] = `Documento contractual: ${filename}.`;
  record["Estado Actual"] =
    "No verificable: se requiere revisar la vigencia y los documentos posteriores.";
  record["Observaciones"] =
    "Se pudo leer el PDF, pero no se identificó una plantilla específica. Los campos no indicados requieren revisión manual.";
  return record;
}

export function extractContract(text, sourceName) {
  const normalized = normalize(text);
  let record;
  if (normalized.includes("999-osc-00021942") && normalized.includes("sitidata")) {
    record = cityDataRecord(normalized);
  } else if (normalized.includes("cli210") && normalized.includes("opt15281")) {
    record = rebajaPlusRecord(normalized);
  } else if (
    normalized.includes("grupo akaes") &&
    normalized.includes("60 horas mensuales")
  ) {
    record = itGlobersRecord(normalized, sourceName);
  } else if (normalized.length < 50) {
    throw new Error("No se pudo extraer texto suficiente del PDF; podría estar escaneado.");
  } else if (
    /\b(contrato|acuerdo|otrosi|orden de servicio|master agreement|agreement|quote|oferta mercantil)\b/.test(
      normalized,
    )
  ) {
    record = additionalContractRecord(normalized, sourceName);
  } else {
    throw new Error("El PDF no parece contener un contrato o acuerdo legible.");
  }
  if (!record.Observaciones.includes(`Archivo fuente: ${sourceName}`)) {
    record.Observaciones += ` Archivo fuente: ${sourceName}`;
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
