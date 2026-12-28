# WRGram

**Tu espacio, conectado.** Cliente no oficial de Telegram para Android, web/PWA
y Windows, con interfaz React compartida y complementos con permisos explícitos.

## Estado actual · 25 de diciembre de 2026

- **Versión vigente: `1.0.0-beta52` / código Android `80`, compilada, firmada, desplegada y
  [publicada en las descargas de GitHub](https://github.com/webr0m/wrgram/releases/tag/v1.0.0-beta52)
  como pre-release (AAB, APK y `SHA256SUMS-beta52.txt`) y **publicado en Google Play el mismo 25 de
  diciembre: el envío 69 pasó de «En revisión» a «Publicado» y el código 80 está disponible en la
  alpha.** El paquete —AAB, APK y el
  `WRGram.Desktop.exe` de Windows— se recompiló **dos** veces: después de integrar las trece ramas de
  Dependabot de la ronda IL y otra después de fusionar el #33, así que lleva dentro `firebase-messaging`
  26.0.3, `work-runtime` 2.12.0, `androidx.fragment` 1.9.2, `WebView2` 1.0.4402.50 y la TDLib
  `2b4f90ae6181` con fuente `ba53e6aefe05`. Los dos paquetes previos quedan junto al vigente como
  `*.pre-deps` y `*.pre-tdlib`.
  Anuncios de Google AdMob con su formulario de consentimiento por delante y su
  vínculo de revocación dentro de Ajustes, más el `app-ads.txt` del publicador.
  La línea anterior, **`1.0.0-beta51` / código `79`**, sigue integrada, firmada y
  desplegada: [Descargas Android y Windows](https://github.com/webr0m/wrgram/releases/tag/v1.0.0-beta51).
  [Ficha y estado de despliegue](docs/release-beta51.md).
- **Google Play:** **beta52/código80 publicado y disponible** en **Prueba cerrada - Alpha**: el envío
  **69** de las 5:43 p.m. del 25 de diciembre —cuatro cambios, la release, «Contiene anuncios», el ID de
  publicidad y la Seguridad de los datos— pasó a **Publicado** con lanzamiento completo (**100 %**) sobre
  los **178** países/regiones y las notas `es-419`, y la pista dice «Activo Versión más reciente:
  80 (1.0.0-beta52)». Encima quedó el envío **70** de las 8:29 p.m. con **1** cambio —la segunda vuelta
  del cuestionario—, **también Publicado** a la re-lectura del registro: **«Ubicación precisa»** entra como
  recopilada **y** compartida, opcional y no efímera, con el único fin «Funciones de la app». La declaración
  de **«Permisos de ubicación»**, que era la única requeriendo atención, se envió el mismo día con las
  funciones reales (compartir ubicación por única vez, seguimiento en vivo y entrega confirmada a una Mini
  App) y **ya es el estado vivo de la pista**; no quedaba **ningún** envío en revisión en la alpha y
  «Contenido de la app» no tenía nada pendiente: **14**
  declaraciones completadas, con Seguridad de los datos, Permisos de ubicación, Anuncios e ID de publicidad
  fechadas el 25 dic 2026. **El 26 de diciembre hay uno, y es otro frente:** la cuenta **pidió acceso a
  producción** el 25 a las 9:34 a.m. (GMT-3) —el formulario de tres pasos, con **16** direcciones en la lista
  del propietario y **8** dispositivos activos al mes en la respuesta—, el bloqueo se levantó y la **primera
  Prueba abierta** quedó lanzada a revisión: track `4699465192530551887`, versión
  **«80 (1.0.0-beta52)»** desde la biblioteca con su mapeo ReTrace, **178** países o regiones, notas `es-419`
  de **467** caracteres y lanzamiento completo. La pista lee «Versión 80 (1.0.0-beta52) **en revisión**», y
  **re-leída el 27 de diciembre ya está activa**: «**Activo** · Versión más reciente: **80 (1.0.0-beta52)** ·
  **178** países o regiones», con la ficha pública respondiendo **HTTP 200** (no **404**) —esa es la causa de
  que AdMob no encontrara la app el 26. El
  error de versión por `AD_ID` era eco de los artefactos viejos (73 y 79), no del paquete: el manifest del AAB
  vigente sí lo declara; se aceptó con «Lanzar sin permiso». **No hay lanzamiento en Producción y la ficha
  pública no recibió una letra.** **Corregido el 25 de diciembre de 2026:** este README decía «Play sigue en
  beta50/código78» y la consola muestra el 79 disponible en la pista desde el 13. El fallo de inicio
  release **R8** está corregido. La ficha pública no se tocó y no es un lanzamiento en Producción.
  [Estado](docs/android-play.md) · [ficha beta52](docs/release-beta52.md).
- **Anuncios:** el SDK de Google Mobile Ads y User Messaging Platform entran integrados; banner,
  intersticial y recompensado quedan siempre detrás del consentimiento, pero **ningún anuncio se ha
  visto con relleno real sobre un aparato físico** y en el emulador el formulario ni siquiera se dibuja
  (`IABTCF_gdprApplies: 0`, que es la región del aparato, no la app). El **mensaje de consentimiento
  europeo está publicado** en AdMob desde el 25 de diciembre y la app ya expone el **vínculo de
  revocación** que Google exige: `ads.privacy` reabre el formulario desde Ajustes y vuelve a consultar
  si se pueden pedir anuncios. `apps/web/public/app-ads.txt` declara el publicador y **política y
  `app-ads.txt` están desplegados**: ambos se volvieron a leer de `wrgram.webrom.cc` con el mismo
  SHA-256 que el archivo del árbol, así que la consola cita una URL real. El ritual de release **ya
  corrió entero y sin `-SkipLegacySuite`**: AAB y APK firmados, R8 ejercitado contra el SDK y el APK
  release arrancando limpio en el emulador. **El paquete ya está publicado en Play**: el envío **69**
  del 25 de diciembre —la release, las tres declaraciones y las notas `es-419`— salió de revisión el
  mismo día y figura **Publicado**. La ficha pública no se tocó.
  **El 27 de diciembre, con la ficha ya pública, `cc.webrom.wrgram` quedó vinculada a Google Play dentro de
  AdMob**: la app pasa de «Debe revisarse / tienda —» a **Verificada** con **Google Play** y `cc.webrom.wrgram`,
  estado «En preparación · Revisión en curso», **2 o 3** días de publicación limitada por delante y las **3**
  unidades coincidiendo con `build.gradle`. Ningún anuncio se ha visto todavía, y el motivo ya no es del código:
  no existe `isRelease` en el repo ni el publicador de pruebas `3940256099942544` aparece en ningún archivo, así
  que no había interruptor que levantar; lo que falta es una **sesión iniciada** —`App.tsx:230` solo pide
  anuncio con `state.access.allowed`— y la aprobación de Google.
- **Android:** TDLib/JNI nativo y recursos locales, sin cargar una web remota.
  `minSdk 26`, `targetSdk 36`, `compileSdk 37`; cuatro ABI y bibliotecas
  empaquetadas sin símbolos, con verificación de alineación de 16 KB.
- **Web/PWA:** cliente compartido en [wrgram.webrom.cc/app/](https://wrgram.webrom.cc/app/),
  con gateway Node/TDLib para sesiones y operaciones de Telegram. La landing
  está en `/` y la demo sintética separada en `/demo/`. Beta52 verificada en vivo;
  PWA build `6310f11f6119a8a2` y `/api/health` con `methods: 363`, backend y Worker saludables.
- **Windows:** contenedor WPF/WebView2 de la PWA. Ya **no** usa WTelegramClient
  ni incluye un cliente MTProto .NET independiente. Su paridad es con la web,
  no con las funciones exclusivas de Android. Existe una segunda ruta hacia
  Windows —empaquetar la PWA con PWABuilder y submitirla al Microsoft Store—, con ocho campos nuevos de
  manifiesto y dos capturas medidas (1920×1080 y 768×1366), documentada en
  [Microsoft Store](docs/microsoft-store.md) y **ya desplegada**: el archivo servido coincide byte a byte
  con el del árbol. El re-análisis `analysis:wrgram.webrom.cc:899917` sube de **21** a **34** chequeos
  Pasados (**12** Fallados, **8** Saltados, **0** errores, `canPackage: true`). **Hecho el 25 de diciembre
  con autorización del titular:** el producto está **reservado** en Partner Center (Store ID
  `9N9H5KRF7MM6`, `Webrom.WRGram` sobre `CN=6902747F-5C76-4219-9BA1-E017F3453491`) y el **`.msixbundle` está
  generado** —**2.384.013** bytes, sin firmar, identidad de la reserva escrita en el `AppxManifest`—.
  **Y el 25 de diciembre, con el mismo permiso, el paquete entró al envío**: `Submission 1`
  (`1152921505702838870`) con `WRGram.msixbundle` **Validated** en Windows 10/11 Desktop y la ficha en
  español con las dos capturas y la descripción del manifiesto. **Y el mismo día quedó cerrado por
  autorización expresa**: los **seis** pasos figuran **Complete**, la justificación del `runFullTrust`
  está escrita en *Submission options* —**480** caracteres de los 500 que admite el campo— con la espera
  de publicación en **manual**, el precio en **gratis** (CLP, nivel **0**) sobre los **240** países y
  regiones, la categoría **Social** y el IARC devolviendo **Global 12+**. Y el **26 de diciembre, con
  orden expresa, el envío salió a certificación**: «Product submission: **In certification**», el botón
  convertido en *Cancel certification* y el pipeline `Submission` ✔ → `Pre-processing` → `Certification`
  → `Publishing`, con hasta **3** días hábiles por delante y la espera de publicación **manual** intacta,
  así que nada se publica sin un clic del titular. Pedir no es obtener: la aprobación de `runFullTrust` la
  decide Microsoft. El Windows App Certification Kit **no** corrió y la razón está medida, no supuesta —kit
  ausente, SDK que responde `Acceso denegado`, sin licencia de desarrollador y `Add-AppxPackage` rechazando
  un lote sin firmar (`0x80073CF0` / `0x800B0100`)—; en su lugar quedó verificada la integridad del
  `AppxBlockMap` del `.sideload.msix`: **98** bloques, los **98** SHA-256 cuadrando, **2.373.123** bytes
  lógicos y **0** discrepancias.
- **WR IA:** conjunto gratuito Cloudflare Workers AI/Groq, con consentimiento
  y límites; no adjunta chats automáticamente ni cambia de proveedor al fallar.
  Qoder permanece para uso personal local, deshabilitado públicamente.
  La opción OpenCode no tiene generación externa habilitada.
- **iOS:** no hay una aplicación disponible.

## Novedades integradas

### TDLib y auditoría funcional

- Android fija el build TGX `2b4f90ae6181` (PR #33, 25 de diciembre), con fuente
  TDLib `ba53e6aefe05` y **OpenSSL 3.5.10**. Java y bibliotecas de las cuatro ABI
  pertenecen al mismo build y se verifican por SHA-256.
- Adaptación de historias (`PostStory`) y paginación/filtros de foros
  (`GetForumTopics`), conservando los valores por defecto anteriores.
- Nuevos avisos para invitaciones de bots y ofertas on-chain de regalos.
  Los widgets muestran caption y aviso: **no ejecutan HTML ni consultas remotas**.
- Corregida la fecha de acuñación de regalos (`mintDate`), conservando el
  contrato de la interfaz y la compatibilidad con el esquema Node anterior.
- Citas expandibles con bloques, formato, enlaces y contenido anidado,
  sin aplanarlo a texto. Profundidad limitada y aviso de contenido parcial.
- Estados on-chain cancelado, rechazado, en transferencia y completado
  diferenciados; IDs de mensajes conservados como cadenas.
- QR de acceso codificado fuera del hilo UI, con caché y descarte de resultados
  obsoletos. Consultas y solicitudes de accesos directos Mini Apps en worker.
- Herramientas de strip Windows autocontenidas, incluyendo su DLL fijada por
  hash: no requieren que otro NDK suministre dependencias por PATH.

La auditoría posterior reprodujo los fallos antes de corregirlos y añadió
**24 pruebas de regresión**. Resultado de esa auditoría: **6.001 Vitest /
315 archivos**, **605 pruebas JVM / 77 suites**, 11 typechecks, builds
web/PWA y pruebas/lint/debug Android correctos.
[Informe y límites](docs/audit-tdlib-2026-12-09.md).

La release beta49 añade la comprobación de versiones entre componentes:
**6.002 Vitest / 316 archivos**, **605 JVM**, 11 typechecks, CI completa y
artefactos firmados correctos. Windows pasó además 43 comprobaciones de
política y 13 pruebas reales de WebView2 con un gateway sintético.

### Dependencias y mantenimiento

- **TypeScript 7.0.2**, manteniendo la API AST de TypeScript 5.9.3 aislada
  mediante `ts-ast-api` para las auditorías de código.
- **AGP 9.5.3**, **Gradle 9.9.4**, Android API 37 para compilación y
  **NTgCalls 3.0.7**, sin elevar `targetSdk` ni cambiar el NDK/runtime fijado.
- Biometric 1.4.0, Fragment 1.9.2, Annotation 1.11.0, ZXing 3.5.4,
  JSON 20261213, Work 2.12.0, FCM 26.0.3 y WebView2 1.0.4402.50.
- **Google Mobile Ads 25.6.0** y **User Messaging Platform 4.0.0**, con el permiso
  `AD_ID` declarado. Los cuatro identificadores de anuncio son valores públicos de
  cliente y viven en `apps/mobile/android/app/build.gradle`, de donde salen el
  marcador del manifiesto y las constantes `BuildConfig`.
- Actualizaciones npm y Actions fijadas en los manifests/lockfiles.
  Node y los tipos TDLib precompilados se mantienen emparejados.
- Dependabot semanal y propuestas TDLib mediante **PR en borrador**.
  CI comprueba instalación congelada, credenciales, bibliotecas nativas,
  tipos, pruebas, builds, Android y Windows. **Sin autofusión ni publicación
  automática en Play.**

[Política de mantenimiento](docs/dependency-maintenance.md).

### Funciones de la aplicación

- Cuentas y sesiones, teléfono/código/2FA y QR; bloqueo local y protección
  de conversaciones privadas. El acceso no exige declarar fecha de nacimiento.
- Chats, grupos, canales, foros, carpetas y pestañas personalizables;
  historial, búsqueda, respuestas y citas, edición, reenvíos, reacciones,
  programados y recibos de lectura donde Telegram los aporte.
- Fotos, vídeo, audio, documentos, álbumes, stickers/TGS, GIF, encuestas,
  ubicaciones, contactos y listas; progreso real de descargas y reintentos.
  En Android, las imágenes que exceden el límite de foto se envían como archivos.
- Administración de comunidades, invitaciones y permisos de publicación;
  bots, Mini Apps aisladas, historias, Stars/Premium y Telegram Business,
  sujetos al soporte de cada plataforma y a los permisos de Telegram.
- Voz y vídeo 1:1 en Android y web, con permisos de micrófono/cámara,
  liberación de captura y protección frente a resultados tardíos.
- Notas cifradas Android de WR IA y propuestas confirmadas sobre la interfaz
  actual; temas, fondos, traducción y ajustes por plataforma.
- Anuncios en Android solo con el consentimiento resuelto: banner en el índice de
  chats y encendido por la preferencia de Ajustes, intersticial con ventana de
  descanso y recompensado que abre media hora sin intersticiales. Sin consentimiento
  la pantalla queda limpia. La web no carga el SDK.

## Desarrollo y comprobaciones

Node **22.12+** (recomendado 24 LTS), **pnpm 12.18.0**.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm -r typecheck
corepack pnpm test
corepack pnpm build
corepack pnpm deploy:check
```

Sin pnpm global en Windows:

```powershell
npm.cmd exec --yes --package=pnpm@12.18.0 -- pnpm build
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/android.ps1 -Task check
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/android.ps1 -Task release
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/desktop.ps1 -Task check
```

`pnpm build` genera la UI compartida y la web, comprueba el bundle público y la
paridad. `pnpm deploy` **publica** en Cloudflare; no es una previsualización.
La API Node se despliega aparte, conservando configuración y sesiones.

Las claves de firma, credenciales y sesiones no se versionan. El `api_id` y
`api_hash` de Telegram identifican la aplicación Android, no una sesión de
usuario; no se incorporan a los assets web públicos.

## Descargas y publicación

Los AAB/APK nuevos no sobrescriben betas anteriores. Firma, versiones,
hashes, mapeo R8 y estado Play se registran en las fichas de release.
El mapeo de desofuscación no se publica como descarga pública.

- [Release beta52 (compilada, firmada, publicada en GitHub y **Publicada** en la alpha de Play)](docs/release-beta52.md)
- [Release beta51](docs/release-beta51.md)
- [Release publicada en Play beta50](docs/release-beta50.md)
- [Release anterior beta49](docs/release-beta49.md)
- [Google Play](docs/android-play.md)
- [Compilación Android](apps/mobile/README.md)
- [Contenedor Windows](docs/desktop.md)
- [PWA empaquetada para el Microsoft Store](docs/microsoft-store.md)
- [Mejoras de animaciones y selector de WR IA](docs/animated-media-and-wria-2026-12-13.md)
- [Releases GitHub](https://github.com/webr0m/wrgram/releases)

## Límites y seguridad

No se afirma paridad total con Telegram oficial ni estabilidad de Producción.
La nueva TDLib no se ha probado aún con una sesión real y las llamadas entre
dos dispositivos siguen pendientes de validación completa. Pruebas unitarias,
compilación y lint no sustituyen esas pruebas.

Los binarios TGX se destinan a Telegram X y pueden incluir cambios inestables;
fijarlos y verificarlos no los convierte en una distribución oficial.
Widgets HTML, llamadas grupales, determinados pagos y funciones exclusivas
de Android no se prometen como compatibles en todas las plataformas.
La demo `/demo/` guarda notas en localStorage sin cifrado: no usar datos sensibles.
Los anuncios no se han visto sobre un aparato físico ni con relleno real, y el `IABTCF_gdprApplies: 0`
del emulador dice que allí el formulario ni siquiera se dibuja: el mensaje de consentimiento está
publicado, la revocación implementada, la política y el `app-ads.txt` servidos desde
`wrgram.webrom.cc`, el paquete release compilado, firmado y arrancando limpio, y el **envío 69** del
25 de diciembre —subida del AAB, «Contiene anuncios», ID de publicidad y los dos tipos nuevos del
cuestionario— **Publicado el mismo día**, con el código 80 disponible en la alpha. Eso no mejora nada
de lo anterior: **ningún anuncio se ha visto con relleno real** y la ficha pública no se modificó.

## Estructura y referencias

```text
apps/mobile/android/   Android nativo, TDLib/JNI y UI local
apps/mobile-ui/        Interfaz compartida y PWA
apps/web/              Landing, demo y distribución de /app/
apps/edge/             Worker, assets y APIs de borde
apps/api/              Gateway persistente Node/TDLib e IA
apps/desktop/          WPF + WebView2, contenedor de la PWA
packages/              Contratos, Telegram, IA, plugins y tokens
scripts/               Builds, validaciones y mantenimiento
docs/                  Auditorías, arquitectura y fichas de release
```

[Seguridad](docs/security.md) · [Privacidad Android](https://wrgram.webrom.cc/android/privacy/)
· [WR IA](docs/ai.md) · [Cliente web TDLib](docs/web-tdlib.md)
· [Historial de validaciones](docs/validation.md)

WRGram es independiente: no está afiliado, patrocinado ni avalado por Telegram.
Su distribución está sujeta a los [términos de la API](https://core.telegram.org/api/terms)
y a las políticas de las tiendas.
