# Lector de contratos

Aplicación web local para analizar varios PDF, revisar los campos extraídos y
enviar a Google Sheets solo las filas seleccionadas. No requiere generar ni usar
un instalador `.exe`; Node.js ejecuta el backend y sirve la interfaz.

## Uso de la aplicación

Instala dependencias con `npm.cmd install` y ejecuta `npm.cmd start`. Abre
`http://localhost:8000` en el navegador. Si el puerto 8000 está ocupado, define
otro con la variable de entorno `PORT`.

Selecciona varios PDF desde tu equipo, arrastra archivos o carpetas a la zona de
carga, o pulsa **Seleccionar carpeta local** para agregar los PDF de una carpeta.
Al arrastrar una carpeta se incluyen también sus subcarpetas. Para
Drive, inicia sesión y pulsa **Elegir PDF o carpeta desde Google Drive**; puedes
marcar varios PDF o una carpeta, cuyos PDF se buscan también en subcarpetas.
Después pulsa **Analizar contratos**. No se cargan automáticamente los archivos
de `PDFs`.

## Configuración

Configura `web/config.js` a partir de `web/config.example.js` con el OAuth Client
ID de Google. `web/config.js` se excluye de Git. Configura el destino fijo de Sheets en
`desktop/backend-config.json` a partir de `desktop/backend-config.example.json`.
Ese archivo también está excluido de Git.

## Google Sheets y autorización

1. En Google Cloud, habilita **Google Sheets API** y **Google Drive API** y
   configura el consentimiento OAuth para el proyecto.
2. Usa un cliente OAuth de tipo **Aplicación web** con el origen autorizado
   `http://localhost:8000`. La aplicación abre el inicio de sesión en el navegador
   predeterminado, por lo que Google recibe el mismo origen. Añade al consentimiento
   OAuth los permisos de Sheets y
   `https://www.googleapis.com/auth/drive.readonly`.
3. Configura el destino único de Sheets en `desktop/backend-config.json`.
   Cópialo desde `desktop/backend-config.example.json` y escribe el ID (no la
   URL) y el nombre de la pestaña. Este archivo local está excluido de Git.
   Opcionalmente, el proceso backend puede
   sobrescribir esos valores con las variables de entorno
   `CONTRACTS_SPREADSHEET_ID` y `CONTRACTS_WORKSHEET_NAME`.

4. Cada usuario inicia sesión con su propia cuenta. El explorador de Drive lista
   carpetas de Mi unidad y Compartido conmigo, permite buscar por nombre en la
   ubicación abierta y seleccionar todos los PDF coincidentes; `drive.readonly` permite leer y
   descargar cualquier archivo del Drive, pero no modificarlo. Este es un permiso
   restringido de Google y puede requerir verificación antes de publicar la app.
   Al habilitar este permiso por primera vez, vuelve a conectar Google y acepta
   el nuevo consentimiento. La cuenta debe tener permiso de edición en la hoja;
   la interfaz ya no permite cambiar el destino.
5. La primera fila de la pestaña debe estar vacía o contener los 20 encabezados:
   N°, Contratante, Contratista, N° Contrato, Vigencia, Objeto, Fecha inicio,
   Fecha Terminación, Condición Cancelación, Condición Renovación, Adiciones,
   Prorrogas, Valor del Contrato, Supervisor, NIT del Contratista,
   Representante, CC Representante, Firmantes, Estado Actual y Observaciones.
   Revisa los resultados y selecciona qué filas enviar. Si marcas una sola fila,
   solo esa fila se escribe; los números de contrato coincidentes se actualizan
   y los demás se agregan.

El Client ID no es una credencial de usuario. El ID de la hoja lo entrega el
backend a la interfaz, pero no es una credencial; los permisos siguen dependiendo
de la cuenta de Google con la que inicia sesión cada usuario. El servidor escucha
en `localhost` de forma predeterminada. Para
acceso desde otros equipos, debe configurarse el host y el origen OAuth
autorizado, y protegerse el acceso con la infraestructura de red de la
organización antes de desplegarlo.

El Client ID no es un secreto. No incluyas el secreto del cliente ni el JSON de
una cuenta de servicio: las credenciales de usuario no se guardan en la
aplicación. Google puede mostrar una advertencia de app no verificada o aplicar
un límite de usuarios hasta completar su verificación.

## Privacidad y alcance

- Los PDF locales se procesan en memoria en el navegador. Los PDF elegidos en
  Drive se descargan desde Google al navegador y tampoco se envían al servidor
  del sitio. Google Sheets recibe únicamente las filas seleccionadas al pulsar
  **Enviar selección a Sheets**.
- La interfaz obtiene PDF.js desde jsDelivr y Google Identity Services/Drive API
  desde Google. El motor Tesseract.js se sirve desde el backend local; si una
  página no tiene texto seleccionable, aplica OCR en español en el navegador.
  Los datos del idioma se descargan desde tessdata, pero el contenido del PDF
  permanece en el navegador. Se requiere conexión a internet para analizar PDF,
  usar OCR y autorizar Sheets y Drive.
- El extractor incluye formatos de Rebaja Plus, CityData, IT Globers, Google
  Cloud/Workspace, telecomunicaciones, VTEX, Park Place, Rentokil/Fumigax y
  anexos/otrosí. En contratos Rentokil/Fumigax reconoce la fecha de inicio, el
  valor anual, las condiciones de terminación y renovación y los anexos; no
  calcula el vencimiento si depende de la fecha del primer servicio. Los
  documentos de formato distinto reciben una extracción general para revisión
  y no se descartan por tener una plantilla desconocida. Los campos siguen
  requiriendo validación humana, especialmente fechas de activación,
  renovaciones, prórrogas y estado. En esos formatos se priorizan etiquetas
  explícitas: no se toma una palabra suelta como número de contrato ni el nombre
  del archivo como objeto.
- Si no se encuentra una fecha de inicio, se usa la fecha de firma/documento como
  referencia cuando está disponible y se explica esa salvedad en Observaciones.
- La fecha de terminación solo se calcula cuando el inicio y la duración son
  identificables; no se calcula si el plazo depende de un primer servicio,
  activación o acta de inicio que no esté confirmada en el documento.
- El extractor reconoce fechas explícitas de inicio y terminación en etiquetas
  españolas (`Fecha de inicio`, `Fecha de terminación`, rangos de vigencia),
  fechas escritas con o sin espacios por OCR y formatos ingleses `TERM START`
  / `TERM END`.

## Pruebas

Desde la carpeta del proyecto:

```powershell
npm.cmd test
```
