# WRGram como PWA empaquetada para el Microsoft Store

Dos caminos de llegar a Windows conviven en el repo. El primero es el que ya está publicado:
`apps/desktop/`, un contenedor WPF + WebView2 que abre `https://wrgram.webrom.cc/app/` y se
reparte como `WRGram.Desktop.exe` ([su ficha](desktop.md)). El segundo es el que documenta este
archivo: tomar la **PWA** tal cual se sirve, pasarla por PWABuilder y obtener un paquete MSIX
subible al Microsoft Store, que es lo que permite aparecer en la tienda de Windows sin mantener
un ejecutable propio.

El manifiesto **ya está desplegado**: `pnpm deploy` corrió el 25 de diciembre de 2026 y
`https://wrgram.webrom.cc/app/manifest.webmanifest` sirve los diecinueve campos, byte a byte
idénticos a los del árbol. Lo que no existe todavía es lo que vive fuera del árbol: no hay reserva
hecha en Partner Center, no hay `Package Identity`, no hay `.msixbundle` generado y no hay envío.
El preparativo que depende del árbol —el manifiesto y sus activos— está medido y congelado en
`apps/mobile-ui/src/rondaIR.test.ts`.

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
4. **Generar el paquete** en PWABuilder → *Package for the Store* → Windows. Produce
   un `.msixbundle` para Windows 10 y 11 y un `.classic.appxbundle` para sideload en Windows 10,
   más la carpeta `Assets/` con los mosaicos generados desde los iconos del manifiesto
   (`StoreLogo`, 44×44, 150×150, 310×310, Wide 310×150, 71×71) y el `AppxManifest.xml` con la
   identidad del paso 3.
5. **Subir el `.msixbundle`** como paquete del envío, rellenar la ficha y cargar las capturas de
   arriba. Recomendado además un icono de aplicación 1:1 de **300×300** px: si no se sube, la tienda
   usa el del paquete.
6. **Certificación**: Windows App Certification Kit sobre el paquete generado antes de enviar.

De los cuatro que quedan, el 3 y el 5 son los únicos que tocan sistemas compartidos y **piden
autorización explícita**: el 3 crea un producto en la cuenta del titular y el 5 sube un paquete a su
envío. El 1 ya se cerró publicando contenido en el dominio, con el permiso del titular.

## Límites honestos

- No se generó ningún MSIX ni se tocó Partner Center: no hay `Package Identity` en el árbol, así que
  el `AppxManifest` todavía no puede escribirse.
- El manifiesto ampliado está desplegado y verificado con contraproba (mismo SHA-256 en vivo que en el
  árbol, las dos capturas servidas). Lo que falta ya no depende del repo: la identidad del paquete sale
  de la reserva de Partner Center, y sin esa identidad no se puede escribir un `AppxManifest` ni
  generar un MSIX que la tienda acepte.
- Las capturas muestran la pantalla de acceso. No hay captura con chats reales porque eso publicaría
  conversaciones, contactos y nombres de otras personas en una ficha pública.
- La PWA empaquetada tiene la paridad de la web, no la de Android: sin TDLib nativo, sin llamadas
  1:1 con NTgCalls, sin complementos del puente, sin `share_target` del sistema operativo. El
  contenedor WPF sigue siendo la otra opción y no se retira.
- El producto de la tienda de Windows no está creado; no hay URL de ficha que citar.
