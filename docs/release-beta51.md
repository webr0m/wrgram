# WRGram beta51 · animaciones y selector de WR IA

Versión `1.0.0-beta51`, código Android **79**, paquete `cc.webrom.wrgram`.
PWA, Worker, API Node y contenedor Windows se versionan conjuntamente.

## Cambios

- Emojis TGS repetidos comparten descarga y reproductor canvas.
- Presupuesto global de ocho animaciones entre TGS, GIF/WebP y vídeo en bucle;
  pausa fuera de pantalla y conservación de fotogramas.
- Selector WR IA con iconos, capacidades y límites, también en Windows.
- Principal y conjunto gratuito comprobados disponibles; Qoder y configuración
  privada se conservan. Consentimiento renovado al cambiar de agente.

[Detalles, mediciones y límites](animated-media-and-wria-2026-12-13.md).

## Estado

- PR #26 integrado después de pasar
  [Validation 49115458548](https://github.com/webr0m/wrgram/actions/runs/49115458548).
- PR **#27** integrado como `e4587f0` después de pasar
  [Validation 49116338666](https://github.com/webr0m/wrgram/actions/runs/49116338666).
- Beta51/código79 compilada y firmada con el certificado histórico.
- **Web/PWA, Worker y backend Node desplegados y verificados.**
- **[Prerelease GitHub beta51 publicada](https://github.com/webr0m/wrgram/releases/tag/v1.0.0-beta51)**:
  APK, Windows x64 y SHA256SUMS. Los tres assets subidos coinciden en tamaño y hash
  con los archivos locales; no se sobrescriben releases anteriores.
- Google Play permanece en **beta50/código78**, Prueba cerrada - Alpha.
  No se afirma que beta51 esté en Play ni se modifica Producción.
- Se conservan artefactos beta50 y anteriores, claves, configuración y sesiones.

## Validación final local

- **6.018 Vitest / 323 archivos**, 11 typechecks y builds web/PWA.
- **605 JVM / 77 suites**, `lintRelease`, `bundleRelease` y `assembleRelease`.
- `bundletool validate`, firma histórica, `zipalign -P 16`, 20 bibliotecas
  despojadas y certificado del AAB idéntico a beta50.
- Los **32 assets UI** del APK y del AAB coinciden byte a byte con el build final;
  no incluyen fixtures de revisión.
- APK **release firmado 79** instalado sobre el anterior en el emulador:
  `ShellActivity` activa, proceso vivo y sin patrones fatales de inicio,
  enlaces nativos ni errores JS en los logs capturados. No se abrió una sesión
  nueva ni se enviaron mensajes.
- Repetidas **tres pruebas instrumentadas** con el código final: selector,
  canvas de emojis compartido/liberación y nitidez de fotos.
- Windows/WebView2: **13** comprobaciones, política **43** y puente **11**;
  ejecutable autocontenido beta51 generado en una carpeta de versión nueva.
- Después de desplegar, **9 comprobaciones WebView2 live** correctas: QR real
  sin autenticar una cuenta, puente, transporte HTTP, recarga y ventanas aisladas.
  Se descartó exclusivamente el acceso pendiente creado por la prueba.
- Principal/conjunto gratuito comprobados sin enviar inferencias; cambio de
  opción por teclado devuelve el foco al resumen y renueva el consentimiento.

## Artefactos conservados localmente

| Archivo | Bytes | SHA-256 |
| --- | ---: | --- |
| `artifacts/android/WRGram-1.0.0-beta51.aab` | 91.693.439 | `554977d5b8e936b9274e509ea52f1d978534ea588b45af03fc780d2fd5052493` |
| `artifacts/android/WRGram-1.0.0-beta51.apk` | 210.561.276 | `3ec9fa3de935a4f10f12cb6068db0f6449b93cce65d65e8151013f86e915f63d` |
| `artifacts/android/mapping-1.0.0-beta51.txt` | 31.523.076 | `f4eb4bb7ae2acefa86e2f2b7fd0561509f5328a2e44f37d079f3c1de68a7329c` |
| `artifacts/desktop/WRGram-1.0.0-beta51-win-x64.zip` | 66.458.442 | `12fcaf86f81e0aab12f822fd24e65d7db942c96bbc0fd0366c7b8ac7f4645349` |

El AAB y el mapa R8 no se publican como descargas. Notas para Play en
[`play-release-notes-beta51-es-419.txt`](play-release-notes-beta51-es-419.txt).
Los hashes de AAB/APK beta50 se recalcularon y coinciden con su ficha histórica.

## Despliegue verificado · 13 de diciembre de 2026

- Worker `70364a96-c8fb-4911-8c50-681fd43cbc66`, dominio `wrgram.webrom.cc`.
- PWA `/app/version.json`: beta51, build **`33ea76a50ad8d068`**,
  entrada **`index-QWT03fDO.js`**.
- Landing, entrada de app, JavaScript principal, service worker y política
  Android coinciden byte a byte con los assets compilados locales.
- `/api/health`: HTTP200, beta51, RPC Telegram con 363 métodos.
- Gateway persistente `wrgram-api`: beta51, typecheck de producción correcto;
  ocho archivos actualizados con respaldo y hashes antes/después. Sin reinstalar
  dependencias ni reemplazar TDLib. Sin fuentes remotas desconocidas.
- Variables Worker, ajuste Qoder, nombres de secretos y bindings de límites
  idénticos a los del despliegue anterior. Claves, `.env`, configuración de
  arranque y archivos de sesión no se modifican.
- Principal y conjunto gratuito: HTTP200, `ready`, `free-tier`, sin inferencias.
