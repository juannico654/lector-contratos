# Lector local de contratos

Aplicación de escritorio para analizar PDF de contratos y anexos seleccionados
desde el equipo o Google Drive, revisar los campos y enviar a Google Sheets solo
las filas seleccionadas. El instalador incluye el servidor local; el usuario
final no necesita instalar Python ni configurar un Client ID o archivo JSON.

## Uso de la aplicación

Al abrirla, la aplicación inicia un servidor restringido a `localhost:8000` y
abre la interfaz en el navegador predeterminado. Un icono en la bandeja del
sistema permite volver a abrirla o cerrar el servidor local. Si el puerto 8000
ya está ocupado, cierra la otra aplicación que lo esté usando e inténtalo de
nuevo.

Selecciona o arrastra PDF desde tu equipo, o inicia sesión y pulsa **Elegir PDF
desde Google Drive**. El selector abre inicialmente la carpeta configurada en
`config.js`; desde allí se puede navegar por Drive. Después pulsa
**Analizar contratos**. No se cargan automáticamente los archivos de `PDFs`.

## Preparar y generar instaladores

Antes de ejecutar o compilar la aplicación, copia `web/config.example.js` como
`web/config.js` y configura allí el Client ID, la API key y los datos del
proyecto. `web/config.js` se excluye de Git para evitar publicar la API key.
El archivo se incluye en el instalador generado localmente. Configúralo una
sola vez como responsable de la aplicación; no pidas a cada usuario editarlo
ni distribuyas un JSON de cuenta de servicio.

Para compilar en Windows, desde la raíz del proyecto:

```powershell
npm.cmd install
npm.cmd run dist:win
```

El instalador de Windows queda en `dist/`. Los instaladores macOS y Linux deben
compilarse en sus respectivos sistemas con `npm run dist:mac` y
`npm run dist:linux`.
El instalador actual no está firmado; Windows puede mostrar una advertencia de
SmartScreen. Para distribución pública conviene firmarlo con un certificado de
firma de código de la organización.

## Google Sheets y autorización

1. En Google Cloud, habilita **Google Sheets API** y configura el consentimiento
   OAuth para el proyecto. Para usar Drive, habilita también **Google Drive API**
   y **Google Picker API**.
2. Usa un cliente OAuth de tipo **Aplicación web** con el origen autorizado
   `http://localhost:8000`. La aplicación abre el inicio de sesión en el navegador
   predeterminado, por lo que Google recibe el mismo origen. Añade al consentimiento
   OAuth los permisos de Sheets y `https://www.googleapis.com/auth/drive.file`.
3. Crea una **API key** en Google Cloud y restríngela:
   - En restricciones de aplicación, selecciona **Sitios web** y agrega
     `http://localhost:8000/*` y `https://docs.google.com/*`.
   - En restricciones de API, permite únicamente **Google Picker API** y
     **Google Drive API**.
   - Pega la clave en `googlePickerApiKey` de `web/config.js`. El número de
     proyecto ya está indicado en `googleProjectNumber`; ambos deben pertenecer
     al mismo proyecto que el cliente OAuth.
4. Cada usuario inicia sesión con su propia cuenta y autoriza el acceso a Sheets
   y a los archivos que elija en Drive. El permiso `drive.file` no concede acceso
   general a todo el Drive. La cuenta debe tener permiso de edición en la hoja.
   En la aplicación indica el enlace o ID de la hoja y el nombre de la pestaña.
5. La primera fila de la pestaña debe estar vacía o contener los 16 encabezados.
   Revisa los resultados y selecciona qué filas enviar. Si marcas una sola fila,
   solo esa fila se escribe; los números de contrato coincidentes se actualizan
   y los demás se agregan.

Después de configurar la API key, genera nuevamente el instalador para incluirla.
La clave no es una credencial de usuario; mantenla restringida como se indicó.

El Client ID no es un secreto y puede ir dentro del instalador. No incluyas el
secreto del cliente ni el JSON de una cuenta de servicio: las credenciales de
usuario no se guardan en la aplicación. Google puede mostrar una advertencia de
app no verificada o aplicar un límite de usuarios hasta completar su verificación.

## Privacidad y alcance

- Los PDF locales se procesan en memoria en el navegador. Los PDF elegidos en
  Drive se descargan desde Google al navegador y tampoco se envían al servidor
  del sitio. Google Sheets recibe únicamente las filas seleccionadas al pulsar
  **Enviar selección a Sheets**.
- La interfaz obtiene PDF.js desde jsDelivr y Google Identity Services/Picker
  desde Google; se requiere conexión a internet para analizar PDF y autorizar
  Sheets y Drive.
- El extractor incluye formatos de Rebaja Plus, CityData, IT Globers, Google
  Cloud/Workspace, telecomunicaciones, VTEX, Park Place y anexos/otrosí. Los
  documentos de formato distinto reciben una extracción general para revisión;
  no se incluye OCR para PDF escaneados. Verifica los resultados, especialmente
  fechas de activación, renovaciones, prórrogas y estado.
- Si no se encuentra una fecha de inicio, se usa la fecha de firma/documento como
  referencia cuando está disponible y se explica esa salvedad en Observaciones.

## Pruebas

Desde la carpeta del proyecto:

```powershell
npm.cmd test
```
