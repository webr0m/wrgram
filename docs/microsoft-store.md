# WRGram como PWA empaquetada para el Microsoft Store

Dos caminos de llegar a Windows conviven en el repo. El primero es el que ya está publicado:
`apps/desktop/`, un contenedor WPF + WebView2 que abre `https://wrgram.webrom.cc/app/` y se
reparte como `WRGram.Desktop.exe` ([su ficha](desktop.md)). El segundo es el que documenta este
archivo: tomar la **PWA** tal cual se sirve, pasarla por PWABuilder y obtener un paquete MSIX
subible al Microsoft Store, que es lo que permite aparecer en la tienda de Windows sin mantener
un ejecutable propio.

El manifiesto **ya está desplegado**: `pnpm deploy` corrió el 25 de diciembre de 2026 y
`https://wrgram.webrom.cc/app/manifest.webmanifest` sirve los diecinueve campos, byte a byte
idénticos a los del árbol. El **producto ya está reservado en Partner Center** y el **paquete ya está
generado**: `Package Name` `Webrom.WRGram`, `Publisher` `CN=6902747F-5C76-4219-9BA1-E017F3453491`,
Store ID `9N9H5KRF7MM6`, y un `.msixbundle` de **2.384.013** bytes con esa identidad escrita. **Y el envío
ya está cerrado**: `Submission 1` (`1152921505702838870`) con el paquete **Validated**, la ficha en español
con las dos capturas, los **seis** pasos **Complete** y los **480** caracteres de justificación del
`runFullTrust` escritos. Y el **26 de diciembre el envío salió a certificación**: «Product submission:
**In certification**», *Cancel certification* en el botón y hasta **3** días hábiles por delante, con la
espera de publicación **manual** intacta para que nada se publique sin un clic del titular. El Windows App
Certification Kit **no** corrió: las cuatro barreras medidas —kit ausente, SDK inelevable, sin licencia de
desarrollador y un paquete moderno sin `Executable`— están en la última sección, y en su lugar quedó
verificado el `AppxBlockMap` del `.sideload.msix`, **98** bloques con sus **98** SHA-256 cuadrando.
El preparativo que depende del árbol —el manifiesto y sus activos— está medido y congelado en
`apps/mobile-ui/src/rondaIR.test.ts`, y la reserva, el paquete, la subida a la ficha, el envío cerrado y la
salida a certificación están congelados de la sexta a la novena prueba de ese mismo archivo.

## La medición de partida

PWABuilder analizó `https://wrgram.webrom.cc/app/` el 25 de diciembre (análisis
`analysis:wrgram.webrom.cc:735652`). **54** chequeos: **21** Pasados, **20** Fallados, **13** Saltados
porque el campo padre no existía. `canPackage: true` y **0** errores de seguridad: la base ya era
empaquetable —HTTPS, manifiesto enlazado y servido como `application/manifest+json`, `id`,
`start_url`, `scope`, `display`, `name`, `short_name`, `description`, colores, tres iconos
cuadrados y `share_target`—, así que el trabajo era de relleno de manifiesto, no de arquitectura.

## El re-análisis, ya desplegado

El despliegue corrió con `pnpm deploy` —typecheck de los **11** proyectos, suite raíz **326** archivos
y **6.059** pruebas, `build`, `deploy:check` y `wrangler deploy` sobre los **60** archivos de
`apps/web/dist`, **3** subidos y **46** ya presentes—. Lo servido se volvió a leer desde el dominio:

| Medición en vivo | Valor |
| --- | --- |
| `app/manifest.webmanifest` | HTTP 200, `application/manifest+json`, **1.892** bytes |
| SHA-256 servido contra el del árbol | `9ea4a48c464a93be…` en los dos: idénticos |
| Claves del manifiesto vivo | **19** —las once anteriores más `display_override`, `lang`, `dir`, `orientation`, `categories`, `screenshots`, `related_applications`, `prefer_related_applications`— |
| `wrgram-escritorio-1920x1080.png` | HTTP 200, `image/png`, **51.181** bytes, IHDR **1920×1080** |
| `wrgram-estrecho-768x1366.png` | HTTP 200, `image/png`, **47.597** bytes, IHDR **768×1366** |

El análisis nuevo, `analysis:wrgram.webrom.cc:899917`, vuelve a medir **54** chequeos con **0** errores
de seguridad y `canPackage: true`, y el marcador pasa de **21/20/13** a **34** Pasados, **12** Fallados
y **8** Saltados. Por categoría: `WebAppManifest` **32/11/3**, `ServiceWorker` **0/1/5**, `General`
**1/0/0**, `Https` **1/0/0**.

- Los **13** verdes nuevos son exactamente lo declarado: `Language`, `Direction`, `Orientation`,
  `Categories`, `DisplayOverride`, `RelatedApplications`, `PreferRelatedApplication`, `Screenshots`, más
  los cinco hijos que estaban Saltados —`ScreenshotsAreFetchable`, `ScreenshotSizesAreValid`,
  `ScreenshotTypesAreValid`, `HasWideScreenshot`, `HasNarrowScreenshot`—. Que esos cinco salgan de
  Saltados a Pasados es la prueba de que el rastreo descargó los PNG de verdad; sin despliegue no
  pueden pasar, y `ScreenshotSizesAreValid` y `ScreenshotTypesAreValid` solo pasan si el archivo remoto
  mide y es lo que el manifiesto declara.
- Los **12** fallados que quedan son los once campos dejados fuera a propósito más `HasServiceWorker`.
  Ninguno se volvió verde declarando algo falso, y `Shortcuts`, `FileHandlers`, `LaunchHandler`,
  `ProtocolHandlers`, `IarcRatingId`, `Widgets`, `EdgeSidePanel`, `WindowControlsOverlay`,
  `TabbedDisplay`, `NoteTaking` y `ScopeExtensions` siguen fallando porque siguen sin implementarse.
- Los **8** saltados cuelgan todos de un padre no declarado: los tres iconos de `shortcuts`
  (`ShortcutIconsAreFetchable`, `ShortcutIconTypesAreValid`, `ShortcutIconSizesAreValid`) y los cinco del
  área de worker (`ServiceWorkerIsNotEmpty`, `PeriodicSync`, `BackgroundSync`, `PushNotifications`,
  `OfflineSupport`).
- `HasServiceWorker` vuelve a salir **Fallado** sobre el bundle desplegado, y las cuatro líneas de
  registro del rastreo explican por qué en la sección de abajo: no lo detecta por HTML y el intento
  alternativo con Puppeteer muere antes de abrir pestaña.

## Lo que se añadió al manifiesto

Ocho campos, cada uno porque describe algo que el cliente realmente hace o realmente es:

| Campo | Valor | Por qué es cierto |
| --- | --- | --- |
| `lang` / `dir` | `es` / `ltr` | Las cadenas del manifiesto están en español. |
| `orientation` | `any` | La interfaz es responsiva; no fija orientación en ninguna plataforma. |
| `categories` | `communication`, `social` | Es un cliente de mensajería. |
| `display_override` | `standalone`, `minimal-ui` | `standalone` ya es el `display` vigente, así que la secuencia no cambia el comportamiento: documenta la preferencia. |
| `screenshots` | dos PNG con `form_factor` | Capturas de la PWA desplegada, no maquetas. |
| `related_applications` | la app de Play `cc.webrom.wrgram` | Es la misma aplicación Android del repo; la prueba cruza el valor contra `applicationId` en `apps/mobile/android/app/build.gradle`. |
| `prefer_related_applications` | `false` | El navegador no debe preferir ninguna app nativa sobre la PWA. |

Las dos capturas se dibujaron en el navegador contra la app publicada, con el formulario del número
de teléfono en pantalla, y se recortaron al tamaño exacto con `Emulation.setDeviceMetricsOverride`
más `Page.captureScreenshot`: **1920×1080** (`wide`) y **768×1366** (`narrow`), verificados byte a
byte contra el IHDR del PNG. Se eligió esa pantalla y no la del QR a propósito: el QR codifica un
token de acceso vivo del gateway y una captura de tienda es un archivo público. Tampoco se usó la
demo de `/demo/`, que es sintética y no representa lo que se instalaría.

El lado corto de las dos es ≥ **768** px, que es el mínimo del Store para capturas de escritorio
(«1366 × 768 pixels or larger», PNG, ≤ 50 MB, hasta 10 de escritorio y **una** obligatoria; las de
escritorio se muestran también en Surface Hub). Con una sola captura ancha la ficha ya cumple.

## Lo que se dejó fuera, y por qué

Once de los veinte chequeos fallados de la medición de partida piden funciones que el código no implementa. Declararlas
mentiría en la ficha:

- `shortcuts` — no hay acciones directas con icono que el cliente resuelva; un atajo a una ruta que
  la app no maneja abre la app en su estado normal y nada más.
- `file_handlers` / `protocol_handlers` — la recepción de archivos del sistema operativo en Android
  la hace el `ACTION_SEND` nativo (`ShareInbox.java`) y en la web el `share_target` con
  `POST` multipart; no hay apertura de tipos de archivo por doble clic ni manejo de un esquema de URL
  propio.
- `launch_handler` — además de no implementarse, `client_mode: navigate-existing` puede navegar la
  ventana ya abierta hacia `start_url`, que en un cliente de chat significa perder el puesto del
  historial. No se declara sin haber escrito antes el manejo del evento `launch`.
- `widgets` — las tarjetas adaptativas de Windows no existen en el repo.
- `edge_side_panel` — no hay panel lateral.
- `window_controls_overlay` / `tabbed_display` / `note_taking` — la interfaz no dibuja su barra de
  título, no es una interfaz de documentos múltiples con pestañas y las notas cifradas de WR IA son
  locales de Android, no el modelo de datos que describe `note_taking`.
- `iarc_rating_id` — el certificado IARC se genera dentro de Partner Center; no se puede inventar un
  valor. La app ya muestra «17 años o más» en el pie de acceso, pero ese texto no es una certificación.
- `scope_extensions` — todo lo que abre la PWA está bajo `wrgram.webrom.cc/app/`; no hay dominios
  adicionales que declarar.

## El único falso negativo

`HasServiceWorker` sale **Fallado** y no lo es. El registro ocurre en el nivel superior del módulo de
entrada (`apps/mobile-ui/src/main.tsx:23` llama a `void startPwa()`, y `apps/mobile-ui/src/pwa.ts:22`
registra `/app/sw.js` con `scope: '/app/'` y `updateViaCache: 'none'`), y la prueba de que el worker
está vivo en el navegador real es visible: la propia captura de este trabajo se tomó después de que la
pantalla mostró «Nueva versión de WRGram disponible · Actualizar», que es el aviso que emite el
worker al detectar una release nueva. Los cinco chequeos Saltados del área de worker (`OfflineSupport`,
`PushNotifications`, `BackgroundSync`, `PeriodicSync`, `ServiceWorkerIsNotEmpty`) dependen de esa misma
detección y siguen Saltados, y `HasServiceWorker` sigue **Fallado** sobre el bundle desplegado, cuando ya
todo lo demás del manifiesto pasa.

El re-análisis `analysis:wrgram.webrom.cc:899917` trae los registros del rastreo y cierra la duda con la
causa exacta, en cuatro líneas suyas:

```text
[Information] No service worker URL found via HTML parsing of https://wrgram.webrom.cc/app/
[Information] Attempting to fetch service worker for https://wrgram.webrom.cc/app/ via Puppeteer.
[Warning] Failed to detect service worker via Puppeteer for https://wrgram.webrom.cc/app/. | Exception: TargetClosedException: Protocol error(Target.createTarge
[Information] Couldn't find service worker for analysis. Skipping remaining service worker capability checks.
```

Son dos fallos del lado del analizador y ninguno del lado de la aplicación. Primero busca una URL de
worker **parseando el HTML**, y medido está: el documento servido son **923** bytes con **un** único
`<script type="module">` hacia `./assets/index-CSiDG1cV.js` y **cero** menciones a `sw.js` o
`serviceWorker` —el `register()` lo emite el JavaScript del módulo de entrada, así que el parseo no puede
verlo y el rastreo no tiene de dónde sacarlo—. Después lo intenta con Puppeteer y el navegador remoto
muere antes de crear la pestaña (`TargetClosedException` en `Target.CreateTarget`), con lo que la
detección alternativa tampoco llega a ejecutarse. Como el `manifest.webmanifest` sí se volvió a pedir de
red —`Web string cache miss ... Fetching from the web`, clave `manifest:wrgram.webrom.cc:1479887274`—, la
conclusión es asimétrica y es la que vale: los campos del manifiesto se midieron sobre lo desplegado, y el
worker no se midió porque el rastreo no llegó a abrir una página. Las tres cifras del documento de entrada
(**822** bytes en el árbol, **923** servidos, **un** solo `script`) quedan pinzadas en la quinta prueba de
`rondaIR.test.ts`.

## La reserva y el paquete, hechos el 25 de diciembre

Con autorización expresa del titular se hicieron los dos pasos que tocan su cuenta. Primero la reserva:
`Apps and games` → *New product* → **MSIX or PWA app** → *Create your app by reserving a name*. El
comprobador devolvió «The name is available» y al reservar, la pestaña saltó sola a
`products/9N9H5KRF7MM6/overview`. La cuenta ya tenía **2** productos del mismo familia (`Kryon 3D`
`9PF3VT29LDHX`, en la tienda, y `WR-Star` `9N2JTKFC4XCK`, en certificación), así que el registro estaba
hecho y la reserva no costó dinero ni verificación nueva. Partner Center recuerda que **el envío debe
dentro de los tres meses** siguientes o se pierde la reserva.

| Valor asignado por la tienda | `Webrom.WRGram` |
| --- | --- |
| Store ID | `9N9H5KRF7MM6` |
| `Package/Identity/Name` | `Webrom.WRGram` |
| `Package/Identity/Publisher` | `CN=6902747F-5C76-4219-9BA1-E017F3453491` |
| `PublisherDisplayName` | `Webrom` |
| Package Family Name | `Webrom.WRGram_5mzw3mc0t64ge` |
| Package SID | `S-1-15-2-4149803341-1254677597-3430125594-3429347559-2198483463-1698578050-2264151165` |
| MSA app Id | `f4c84eac-4908-41cd-8170-1d671d46e1bf` |

El prefijo `Webrom.` y el `CN` no se inventaron: son los mismos que ya lleva `Webrom.WR-Star_5mzw3mc0t64ge`,
leídos en la página de identidad de ese producto.

### Cómo se generó, y por qué por API

El formulario de PWABuilder venía con `MyCompany.WRGram` y `CN=3a54a224-05dd-42aa-85bd-3f3c1478fdca` de
fábrica. Escribí la identidad reservada en los tres campos y pulsé *Download Package*: el sitio respondió
«Congratulations! Your Windows package has successfully downloaded!», pero el `AppxManifest` del zip
seguía diciendo `MyCompany.WRGram` —los `wa-text-field` guardaban el valor en el DOM sin propagarlo al
modelo del componente—. Corregido el envío con el setter nativo más `input`/`change`, la descarga dejó de
aparecer: Chrome ya permite **una** descarga automática por origen y bloquea las siguientes, y el bloqueo
es de la barra de direcciones, no de la página, así que ninguna herramienta de la pestaña lo levanta
(`Page.setDownloadBehavior` y `chrome://settings` están fuera de lo que expone el conector).

Por eso el paquete sale de la API que la propia página llama, descubierta desde el registro de recursos
de la pestaña: `POST https://pwabuilder-windows-docker.azurewebsites.net/msix/generatezip`. El cuerpo es
`WindowsAppPackageOptions` y quedó en esta ficha para que la generación sea repetible:

```json
{
  "packageId": "Webrom.WRGram",
  "name": "WRGram",
  "url": "https://wrgram.webrom.cc/app/",
  "manifestUrl": "https://wrgram.webrom.cc/app/manifest.webmanifest",
  "version": "1.0.1",
  "allowSigning": true,
  "publisher": { "displayName": "Webrom", "commonName": "CN=6902747F-5C76-4219-9BA1-E017F3453491" },
  "classicPackage": { "generate": true, "version": "1.0.0" },
  "edgeHtmlPackage": { "generate": false },
  "images": { "baseImage": "https://wrgram.webrom.cc/app/brand/wrgram-512.png", "backgroundColor": "transparent" },
  "startUrl": "https://wrgram.webrom.cc/app/",
  "resourceLanguage": "es",
  "targetDeviceFamilies": ["desktop"],
  "extensions": "appurihandler",
  "generateModernPackage": true,
  "enableWebAppWidgets": false,
  "applicationId": "App"
}
```

Dos campos se aprendieron a golpes: `targetDeviceFamilies` rechaza `Windows.Desktop` y pide el nombre
corto en minúscula (`holographic`, `desktop`, `team`), y `extensions` no acepta `share_target,
app_uri_handler` —el único valor válido es `appurihandler`— porque el `shareTarget` del `AppxManifest` no
se pide, lo saca el servicio del `share_target` del manifiesto.

### Qué salió

`200 application/zip` en **9** segundos. Dentro, **6** entradas:

| Archivo | Bytes | SHA-256 |
| --- | --- | --- |
| `WRGram.msixbundle` | **2.384.013** | `6431824d77f2cd9c1bf1e384de41a844e59aaa0c82080db3566557011304be0d` |
| `WRGram.classic.appxbundle` | **2.427.133** | `4150c7997b6f0095b97df90f554166e9b57e221fc7749b49d2f2ff80e06ab98c` |
| `WRGram.sideload.msix` | **2.382.295** | `2a87687ae6a37b59ae1f74f452a05f5c36ed9a315c00e9526867e0cd53b24154` |
| `WRGram-1.0.1.zip` | **7.146.143** | `7c2ee59cb5bff5a801430f7ed3c6308636fc13f129d42abd23c097ac6f493e79` |

Los cuatro viven en `artifacts/microsoft-store/`, que `.gitignore` deja fuera (`/artifacts/*`): son
binarios regenerables, no fuente. **Las huellas son de esta generación**: el mismo cuerpo devolvió dos
zip de **7.116.960** y **7.146.143** bytes, porque el servicio escribe marcas de tiempo dentro del
archivo. Lo que no cambia es la identidad.

El `.msixbundle` lleva **un** paquete interior `Architecture="neutral"` y el `.classic.appxbundle` uno
`x86` con versión `1.0.0.0`, cada uno con su `AppxBundleManifest.xml`. El `AppxManifest.xml` del moderno
declara, literalmente:

- `Identity Name="Webrom.WRGram" Publisher="CN=6902747F-5C76-4219-9BA1-E017F3453491" Version="1.0.1.0"`,
  `ProcessorArchitecture="neutral"` y `PublisherDisplayName` `Webrom` —los tres valores de la reserva—.
- `TargetDeviceFamily Name="Windows.Desktop"` con `MinVersion` y `MaxVersionTested` en `10.0.19041.0`,
  y **ninguna otra familia**: `Holographic` se desmarcó a propósito, el cliente no va a HoloLens.
- `Resource Language="ES"`, que viene del `lang: es` del manifiesto.
- `uap10:HostId="PWA"` con `--app-fallback-url=https://wrgram.webrom.cc/app/ --display-mode=standalone
  --windows-store-app`, dependiente del runtime `Microsoft.MicrosoftEdge.Stable`: el paquete no trae un
  navegador propio, lanza la app web instalada en Edge.
- Extensión `windows.shareTarget` con `SupportsAnyFileType` y formatos `Text`/`Uri`, y
  `windows.appUriHandler` con `Host Name="wrgram.webrom.cc"`.
- `rescap:Capability Name="runFullTrust"` —es una capacidad restringida: la ficha del envío tendrá que
  justificarla— y **ochenta** PNG bajo `Images/` (StoreLogo, SmallTile, Square150x150, Wide310x150,
  LargeTile, SplashScreen y las cuatro variantes de `Square44x44Logo` en escalas 100/125/150/200/400).
- **Sin `AppxSignature.p7x`**: el paquete sale sin firmar, que es lo esperado para la firma administrada
  por la tienda. El `.sideload.msix` tampoco trae certificado, así que instalarlo localmente pide firmarlo
  uno mismo; no se generó clave de firma ninguna.

## Los pasos, en orden

1. **Desplegar** el manifiesto y las capturas (`pnpm build` y luego `pnpm deploy`, que **publica** en
   Cloudflare; no es una previsualización). **Hecho el 25 de diciembre de 2026** con autorización
   expresa del titular: el archivo servido coincide con el del árbol y las dos capturas responden 200.
2. **Re-analizar** en PWABuilder y confirmar que los ocho campos pasan y que la puntuación sube de 21.
   **Hecho**: `analysis:wrgram.webrom.cc:899917` sube la puntuación de **21** a **34** y los ocho campos
   pasan con sus cinco hijos de las capturas.
3. **Reservar el producto en Partner Center** (cuenta del titular). La reserva produce el
   `Package Name`, el `Package Family Name` y el `Publisher ID` reales. Estos tres valores entran en
   el paquete: si el manifiesto del MSIX no coincide con la reserva, el envío se rechaza.
   **Hecho el 25 de diciembre de 2026** con autorización expresa: `Webrom.WRGram`,
   `Webrom.WRGram_5mzw3mc0t64ge` y `CN=6902747F-5C76-4219-9BA1-E017F3453491`, Store ID `9N9H5KRF7MM6`.
4. **Generar el paquete** en PWABuilder → *Package for the Store* → Windows. Produce
   un `.msixbundle` para Windows 10 y 11 y un `.classic.appxbundle` para sideload en Windows 10,
   más la carpeta `Assets/` con los mosaicos generados desde los iconos del manifiesto
   (`StoreLogo`, 44×44, 150×150, 310×310, Wide 310×150, 71×71) y el `AppxManifest.xml` con la
   identidad del paso 3. **Hecho el mismo 25 de diciembre**, pero por API y con una corrección sobre esta
   lista: los mosaicos no caen en `Assets/` sino en `Images/`, son **ochenta** PNG en cinco escalas y el
   `.zip` trae además un `.sideload.msix` y un `install.ps1`. Los tres paquetes llevan la identidad de la
   reserva, verificada leyendo el `AppxManifest.xml` extraído del `.msixbundle`.
5. **Subir el `.msixbundle`** como paquete del envío, rellenar la ficha y cargar las capturas de
   arriba. Recomendado además un icono de aplicación 1:1 de **300×300** px: si no se sube, la tienda
   usa el del paquete. **Hecho el 25 de diciembre de 2026** con autorización expresa del titular: el
   paquete está dentro del envío **1** (`1152921505702838870`) y figura **Validated**, y la ficha en
   español lleva las dos capturas y la descripción del manifiesto. Se dejó el icono 1:1 sin subir, que
   es lo que la propia página permite: la tienda usa los mosaicos del paquete.
6. **Certificación**: Windows App Certification Kit sobre el paquete generado antes de enviar, y luego
   *Submit for certification*. **El clic está hecho el 26 de diciembre** (arriba, «El envío sale a
   certificación»); el kit no corrió y las cuatro barreras medidas están en esa misma sección.

De los que quedan, el **6** es el único que no se tocó aquel 25 de diciembre: no corrió el Windows App
Certification Kit y no
se pulsó *Submit for certification*, porque el pedido del titular fue subir el paquete y rellenar la
ficha. El 5 cerró con permiso expreso y sus escrituras son del envío, no de la tienda: el producto sigue
**In draft** hasta el cierre de la IU. Los pasos 1 a 4 ya habían cerrado: 1 publicó contenido en el
dominio, 3 creó el producto y 4 generó los bytes.

## El envío abierto, con el paquete dentro y la ficha con las dos capturas

Cerrado el 25 de diciembre de 2026 por orden expresa del titular —«sube el .msixbundle al envío de
Partner Center y rellena la ficha con las dos capturas»—. Lo que quedó del lado de Microsoft:

| Pieza | Estado leído en Partner Center |
| --- | --- |
| Envío | `Submission 1`, id `1152921505702838870`, «In draft(Submission 1: Last modified on 12/26/2026)» |
| `Packages` | `WRGram.msixbundle` **v1.0.1.0, Neutral**, puesto **1** de Windows 10/11 Desktop —**Validated**, *Complete*— |
| Aviso del paquete | «Package acceptance validation warning: The following restricted capabilities require approval before you can use them in your app: **runFullTrust**» |
| `Store listings` (es, `languageid=10`) | `Desktop (2)`: **1920×1080** y **768×1366**, los dos PNG del árbol; descripción = la del manifiesto, **96** caracteres |
| `Pricing and availability` / `Properties` / `Age ratings` | **Not started** en ese lote —no autorizadas entonces; las tres quedaron cerradas la ronda siguiente— |
| `Submission Options` | **Incomplete** —la justificación de la capacidad faltaba— |

El aviso de `runFullTrust` no es un trámite estético: es una capacidad restringida y Microsoft exige
aprobarla antes de que la app pueda usarla, así que **ese permiso era el siguiente paso real**, que es lo
que se tramitó en la ronda siguiente. La otra cosa que la consola recordó sola es el aviso de IARC:
«IARC has recently updated the age ratings questionnaire. Please review your Age ratings page for any
sections marked incomplete», o sea que el cuestionario de edad cambió desde la IR y había que volver a
abrirlo antes de enviar —así quedó respondido en la IU, con preview **Global 12+**—.

Del lado del árbol no cambió un byte: la subida y la ficha son escrituras sobre la cuenta del titular, y
lo único que se versiona aquí es el registro. La prueba séptima de
[apps/mobile-ui/src/rondaIR.test.ts](../apps/mobile-ui/src/rondaIR.test.ts) congela el id del envío, la
palabra `Validated`, el aviso de `runFullTrust` y las dos dimensiones de las capturas, para que ninguna
ronda futura pueda negar lo que ya está hecho ni dar por enviado lo que no lo está.

## La aprobación de `runFullTrust` pedida y el envío cerrado

Cerrado el 25 de diciembre de 2026 por orden expresa del titular —«Pide la aprobación de
`runFullTrust` en Partner Center y deja el envío listo para certificación»—. La aprobación **no** es un
ticket de soporte: `/dashboard/v2/support/servicerequests` responde «Sorry, we couldn't find that page»
y el campo vive dentro del propio envío, en *Submission options* (`…/options`), donde la capacidad
restringida aparece con un `textarea` **obligatorio** de `maxlength="500"`. La primera redacción midió
515 caracteres y no entra. La que quedó son **480**, literalmente estos:

```text
This package is a PWABuilder-generated PWA: Application Id="App" declares uap10:HostId="PWA" and depends on the Microsoft.MicrosoftEdge.Stable host runtime. It ships no custom Win32 binary; the inner .appx holds only Images, resources.pri and manifests. runFullTrust is required because starting the app launches the user's installed Edge in --app mode on https://wrgram.webrom.cc/app/ and registers its share target and wrgram.webrom.cc URI handler. No elevated code or services.
```

Cada frase de ese párrafo sale del `AppxManifest.xml` de **4.153** bytes que va dentro del `.appx` de
**2.382.248**, leído tras desempaquetar: `<Application Id="App" uap10:HostId="PWA">`, el
`uap10:HostRuntimeDependency` sobre `Microsoft.MicrosoftEdge.Stable`, el
`--app-fallback-url=https://wrgram.webrom.cc/app/`, las extensiones `windows.shareTarget` y
`windows.appUriHandler` sobre el host `wrgram.webrom.cc`, y `runFullTrust` como única capacidad. El mismo
listado es la prueba de que no hay binario propio: **84** entradas repartidas entre `resources.pri`,
**80** PNG de mosaico y los tres XML de empaquetado. Y la prueba contraria también vive en el árbol:
`apps/mobile-ui/src/ads.ts:8` define `adsHost` como `platform === 'android' && native`, o sea que el SDK
de anuncios no pinta en la PWA, que es lo que se declaró abajo.

Lo que se escribió en los cuatro pasos que faltaban, y cómo se verificó —siempre re-navegando, porque
guardar navega y se lleva el gancho de `fetch`/`XHR` montado en la página—:

| Paso | Escritura | Prueba leída después |
| --- | --- | --- |
| `Submission options` | los **480** caracteres de arriba y la espera de publicación **manual** (`#radioReleaseDate_manual=true`; venía `Asap`) | el campo conserva los 480 del lado del servidor; nada sale vivo sin un clic explícito |
| `Pricing and availability` | moneda base **CLP - Chile**, nivel de precio **0** (gratis), los **240** países/regiones, audiencia pública y descubrible | desaparece «You must configure a price for this product» y, tras recarga, la base sigue en **0** |
| `Properties` | categoría **Social** —la lista secundaria sale vacía—, «¿se recogen datos personales?» **Yes**, política `https://wrgram.webrom.cc/android/privacy/`, sitio `https://wrgram.webrom.cc/`, contacto `ridrogo@gmail.com`; marcadas compras fuera del comercio de la tienda, instalación en unidades alternas, copia en OneDrive, grabación/difusión e **IA generativa**; **sin** marcar la de accesibilidad probada | los cinco campos y las cinco casillas persisten; el correo es el mismo que ya publica la política de Android, así que no se expone dato nuevo |
| `Age ratings` | cuestionario IARC en línea: tipo **Social or Communication** con **Communication**, ubicación precisa **Yes**, compras digitales **Yes**, botines de azar **No**, bloqueo y reporte de contenido del usuario **Yes**, moderación de chats **Yes**, interacción limitada **Yes**, sin junta de calificación ni medio físico | preview **Global 12+** —ESRB Everyone, USK Everyone, PEGI con recomendación parental, CCC Chile All ages, DJCTQ Brasil 14, IARC **10.4**, descriptores *Users Interact*, *Shares Location* e *In-App Purchases*—; los IARC Terms of Use van marcados en `…/ageratings/summary`, porque sin esa casilla el overview deja el paso *In Progress* |

Las respuestas del IARC no son opinables, están ancladas al alcance real del cliente:
`apps/mobile-ui/src/desktopScope.ts` es la lista de lo que la PWA llama —línea 43 `profile.block` y
`privacy.unblock`, línea 94 `chat.report` y `message.report`, línea 99 `premium.features` con
`payments.stars.prepare` y `payments.stars.confirm`—, y por eso el bloqueo y el reporte salen **Yes**, la
interacción con otros usuarios sale **Yes** y las compras digitales fuera del comercio de la tienda
también.

Las notas para certificación entraron en `/suppinfo/additionaltestinginfo`, sobre
`textarea#certificationNotesDescription`: **1.659** caracteres en cinco párrafos y **sin credenciales**,
deliberadamente —no hay cuenta de prueba y la propia página pide que no se compartan—.

```text
WRGram is the packaged PWA of https://wrgram.webrom.cc/app/ (a non-official Telegram client). The package declares uap10:HostId="PWA" and starts the user's installed Edge in --app mode on that URL; it contains no custom executable, so the Windows app and the web app are the same product.

SIGN-IN: a Telegram account is required and there is no demo or test account. The tester enters their own phone number, then the code Telegram sends (two-step password if the account has one), or scans the in-app QR with an existing Telegram session. Access codes are never shared with support; the privacy policy asks users not to send them.

FEATURES THAT NEED CONSENT OR A PERMISSION: WR IA (reply suggestions and AI notes) is opt-in and runs on Cloudflare Workers AI / Groq; voice and video 1:1 call require microphone and camera permissions; location sharing (one-time and live) requires the Windows/browser location permission; Telegram Stars purchases, Premium and gifts are paid on Telegram's side and do not use the Microsoft Store commerce system.

NOT PRESENT IN THIS BUILD: advertising is not loaded in the web/PWA client (the AdMob SDK only ships in the separate Android app), there is no user generated content hosted by WRGram, no multiplayer, no gambling and no randomized or chance-based purchase: every item bought with Stars is shown before it is paid for.

NETWORK: the client talks to the Telegram network through our gateway at wrgram.webrom.cc, which keeps the TDLib session for the signed-in web user. Chats are not posted anywhere public. If a test sign-in fails, it is Telegram's own rate limit on the phone number, not a fault of the package.
```

Cuatro tropiezos del formulario, todos resueltos leyendo el DOM en vez de suponerlo: los `he-select` de
moneda y de nivel de precio son de escritura libre y sus opciones viven en shadow DOM, así que
`document.querySelectorAll` no las ve y hay que recursar `el.shadowRoot`; lo visible dentro de `he-*`
escapa a `getByText` y a `getByRole`; un `el.click()` desde la página **no** marca un `he-checkbox`,
hace falta clic confiable; y el control de guardar es un `input[type=submit]` invisible a `innerText` —
en Properties, en cambio, lo encuentra `getByRole('button', { name: 'Save', exact: true })`. Rellenar
Properties por orden de `maxlength` salió mal: el campo de 2048 aplastó la URL de privacidad y el de 50
metió el correo en «Address line 1», así que hubo que emparejar cada campo con su etiqueta vecina. El
primer guardado del IARC se perdió a medias —la recarga devolvía solo `inputMode` y `noVal`— y hubo que
rehacer el cuestionario entero por el flujo *Preview ratings* → *Summary* → *Save*.

El overview, medido al cierre de esa ronda: «Product submission: **In draft** (Submission 1: Last modified on
12/26/2026)» con los **seis** pasos **Complete** —`Pricing and availability`, `Properties`,
`Age ratings`, `Packages` con `WRGram.msixbundle` **Validated**, `Store listings`,
`Submission options`—. Al cerrar la IU no se pulsó *Submit for certification*: ni fue pedido, ni corrió
antes el Windows App Certification Kit. La aprobación de la capacidad la decide Microsoft, así que hasta
que no llegue, el `runFullTrust` sigue siendo motivo de rechazo. Lo que cambió al día siguiente —el clic,
el estado `In certification` y el cierre del kit por lo que mide la máquina— está en la sección siguiente.

## El envío sale a certificación y el Windows App Certification Kit se cierra midiendo

Cerrado el 26 de diciembre de 2026 por orden expresa del titular —«Corre el Windows App Certification Kit
sobre el paquete y manda el envío a certificación»—. De las dos mitades, la segunda corrió entera; la
primera no pudo y la razón está medida en cuatro capas, no supuesta:

| Barrera | Lo que devolvió la máquina |
| --- | --- |
| El kit no está instalado | no existe `C:\Program Files (x86)\Windows Kits\10\App Certification Kit\`, y `winget` no ofrece el WACK como paquete independiente: vive dentro del Windows SDK |
| El SDK no se puede instalar desde esta sesión | el bootstrapper oficial pesa **1.451.232** bytes con SHA-256 `6fa0fa27db77a909f5ecb35183cb26a969a6775936780936fe239e4f9c66b458`, idéntico al publicado, y al lanzarlo responde `Acceso denegado`: no hay canal de elevación. La primera descarga ni siquiera era el instalador: **78.764** bytes que empezaban por `<!doctype html>`, detectados por la cabecera y no por el nombre |
| La app no se puede desplegar, y el WACK exige app desplegada | `Get-WindowsDeveloperLicense` → «No existe ninguna licencia de desarrollador en este equipo» y `Add-AppxPackage WRGram.msixbundle` → `Error de implementación con HRESULT: 0x80073CF0, El paquete no se pudo abrir` cuya causa declarada es `0x800B0100`: «el lote de la aplicación debe firmarse digitalmente para la validación de la firma». `Get-AppxPackage -Name Webrom.WRGram` devuelve **ninguno** |
| Aunque se desplegara, el informe sería estéril | el `AppxManifest.xml` moderno no declara `Executable` —arranca el Edge del usuario por `uap10:HostId="PWA"`—, así que no hay binario propio que el kit pueda analizar, y fija `MaxVersionTested="10.0.19041.0"` sobre un Windows `10.0.26300` |

Lo que sí corrió, en lugar del kit, fue la verificación criptográfica del `AppxBlockMap.xml` del
`.sideload.msix`, que es lo que el certificado de la tienda protege de verdad. Sobre los
**2.382.295** bytes del archivo: **82** ficheros con lista de bloques, **98** bloques y los **98**
SHA-256 cuadran, **0** discrepancias y **2.373.123** bytes lógicos verificados. La cuenta cierra contra el
zip: **84** entradas, menos las dos que quedan fuera del recuento de bloques —`AppxBlockMap.xml`
(**13.480**), que no puede hashar su propio archivo, y `[Content_Types].xml` (**409**), metadato del
contenedor—, dan **2.387.012** bytes descomprimidos, y el
`AppxManifest.xml` empaquetado pesa **4.205**. `AppxSignature.p7x` está ausente, que es lo esperado: el
paquete sale sin firmar y la firma la administra la tienda. El formato se aprendió midiendo, porque la
documentación no lo dice: el `Hash` de cada bloque es SHA-256 del contenido **descomprimido**, mientras el
atributo `Size` del bloque es el tamaño **comprimido** —en `resources.pri`, `File` 11.560, comprimido
1.980, `Block@Size` 1.978—; los bloques son de 65.536 bytes salvo el último de cada fichero, que absorbe
el resto. El primer modelo de hashing (bytes crudos del zip) dio **96/98**; el único ajuste que cuadra es
ese.

También se leyó por primera vez el `.classic.appxbundle` (**2.427.133** bytes,
SHA-256 `4150c799…`), que la guía de Microsoft pide subir **junto** al moderno —*Publish a PWA to the
Microsoft Store*, en `learn.microsoft.com/microsoft-edge/progressive-web-apps/how-to/microsoft-store`,
dice literalmente «select the .msixbundle and the .classic.appxbundle files»—, y que aquí se deja fuera
con criterio medido: su manifiesto de **3.079** bytes declara `ProcessorArchitecture="x86"`,
`MinVersion="10.0.16299.0"` con `MaxVersionTested="10.0.18362.0"`, dependencia de
`Microsoft.VCLibs.140.00.UWPDesktop 14.0.29231.0`, `Executable="PWALauncher\ClassicPackage.Launcher.exe"`
con `EntryPoint="Windows.FullTrustApplication"` y **dos** capacidades, `internetClient` y `runFullTrust`.
Ese lanzador son **156.160** bytes de PE i386 (`Machine 0x014c`, características `0x0005`,
SHA-256 `8fa57f85…`) **sin firmar** —Authenticode `NotSigned`, como los otros cuatro binarios del envío y
como el `utils\pwainstaller.exe` del `install.ps1`—. Es decir: el paquete clásico es el único que mete un
ejecutable propio en un producto cuyo paquete moderno no tiene ninguno, además de una runtime ajena y un
tope probado de 2019. Se sube solo el `.msixbundle`, que es el que el Store sirve en Windows 10/11
Desktop.

El clic, y lo que devolvió la consola. *Submit for certification* es un custom element `he-button`:
`getByRole('button', { name: /Submit for certification/i })` devuelve **0** y el control solo se encuentra
con `locator('he-button', { hasText: … })`, que es como entró. Antes de pulsar se vérifica el estado: los
**seis** pasos Complete, `WRGram.msixbundle` **Validated**, la justificación de **480** caracteres
persistida del lado del servidor, `#radioReleaseDate_manual` activo y las notas de certificación dentro de
`textarea#certificationNotesDescription` —**1.659** caracteres de los **6.000** que admite `maxlength`—.
Después, dos lecturas independientes y una captura: «Product submission: **In certification**
(Submission 1: Last modified on 12/26/2026)», el botón convertido en *Cancel certification* y el pipeline
`Submission` ✔ → `Pre-processing` activo → `Certification` → `Publishing`, con el aviso de hasta **3** días
hábiles. La espera manual sobrevivió al envío, que es lo que impide que algo se publique solo: la página
sigue diciendo «Your product will start publishing when you click on Publish now». Nada de esto aprueba la
capacidad: `runFullTrust` lo decide Microsoft durante la certificación.

## Límites honestos

- El MSIX existe, el producto está reservado y **el envío salió a certificación** el 26 de diciembre:
  «In certification» con los **seis** pasos Complete y el paquete **Validated**. Lo que no hay es informe
  del Windows App Certification Kit: las cuatro barreras de arriba lo impiden en esta máquina, y la
  verificación que sí corrió es la del `AppxBlockMap`. La justificación de `runFullTrust` está escrita,
  pero **la aprobación la debe dar Microsoft** durante la certificación, que es lo que rechazaría el envío
  sin ella. La reserva abrió un reloj de **tres meses**: se cumplió, porque el envío entró.
- El manifiesto ampliado está desplegado y verificado con contraproba (mismo SHA-256 en vivo que en el
  árbol, las dos capturas servidas). La identidad del paquete ya no sale del árbol sino de la reserva, y
  por eso los `.msixbundle`, `.classic.appxbundle` y `.sideload.msix` viven fuera de git, en
  `artifacts/microsoft-store/`: son regenerables con el cuerpo JSON de arriba y no son fuente. Al envío
  sube **solo** el `.msixbundle`: el clásico se quedó fuera por el lanzador x86 sin firmar que añade.
- Nadie instaló ni arrancó el paquete, y no se abrió en un Windows real: lo medido es el contenido del
  `AppxManifest` y la integridad del `AppxBlockMap`, no el comportamiento. Dos cosas de ese manifiesto
  siguen pendientes de acción, no de texto: `MaxVersionTested` se queda en `10.0.19041.0` y
  `runFullTrust` ya tiene su justificación escrita y **el pedido hecho**, pero la **aprobación** la emite
  Microsoft y todavía no llegó.
- Las capturas muestran la pantalla de acceso. No hay captura con chats reales porque eso publicaría
  conversaciones, contactos y nombres de otras personas en una ficha pública.
- La PWA empaquetada tiene la paridad de la web, no la de Android: sin TDLib nativo, sin llamadas
  1:1 con NTgCalls, sin complementos del puente, sin `share_target` del sistema operativo. El
  contenedor WPF sigue siendo la otra opción y no se retira.
- El producto de la tienda de Windows **sí está creado**: Store ID `9N9H5KRF7MM6`. La URL
  `https://apps.microsoft.com/detail/9N9H5KRF7MM6` existe pero no publica nada todavía: el envío está
  **en certificación**, y con la espera manual activa no se publicará hasta que alguien pulse
  *Publish now*, así que tampoco se puede citar como disponible.
- El registro versionado de esta parte —la reserva, el cuerpo de la llamada y las cuatro huellas— es el
  bullet «(ronda IS)» de [docs/validation.md](validation.md), la subida del paquete a la ficha es el
  bullet «(ronda IT)», la aprobación pedida con los seis pasos cerrados es el bullet «(ronda IU)» y la
  salida a certificación con el `AppxBlockMap` verificado es el bullet «(ronda IV)». Las cuatro están
  congeladas en pruebas de [apps/mobile-ui/src/rondaIR.test.ts](../apps/mobile-ui/src/rondaIR.test.ts).
