# WRGram beta43 · progreso de descarga

Android `1.0.0-beta43`, código **71**, paquete `cc.webrom.wrgram`.
Windows `1.0.0-beta43`, autocontenido `win-x64`, requiere WebView2 Runtime.

## Alcance y validación

- Progreso configurable de las descargas manuales en Android, PWA y Windows.
  [Detalles técnicos y límites](download-progress.md).
- Vitest: **5869 pruebas / 298 archivos**; se conservan las 83 exclusiones
  históricas, sin nuevas exclusiones.
- Android: **581 pruebas / 72 suites**; `lintRelease`, APK/AAB, bundletool,
  firmas, alineación de 16 KB y 20 bibliotecas nativas por paquete validados.
- Certificado Android SHA-256:
  `f6165d203d50c88a3c6bcd0e41fa1aa463a4b75b209d4727b1dde75d63ca8332`,
  igual al de beta42.
- Windows: **43 checks de política, 11 tests del puente, 13 checks de smoke
  WebView2 con fixture**. Sin firma Authenticode.
- Typecheck del monorepo, build público y dry-run de Wrangler correctos.

## Despliegues verificados

- Gateway: `.deploy-download-progress-20261208141328`, con respaldo y reversión.
  Solo se actualizaron `tdlib.ts`, `web-images.ts` y `web-state.ts`, tras
  comprobar el árbol remoto contra la base revisada. TypeScript remoto,
  hashes posteriores al reinicio y salud local HTTP 200 correctos.
  No se borraron sesiones ni se modificaron credenciales.
- PWA: https://wrgram.webrom.cc/app/
- Worker: `a54de166-ae29-4cb8-a31c-e542276a5f2d`.
- Versión `1.0.0-beta43`, build `6429c7896046dd7d`,
  entrada `index-D6ixbI6E.js`.
- HTML, versión, JS principal, CSS, service worker y privacidad: HTTP 200 y
  hashes idénticos al build local. Salud pública: HTTP 200, 363 métodos.

## Distribución

Publicación de APK y EXE en GitHub en preparación. Los artefactos beta42
anteriores no se sustituyen. El AAB y el mapa R8 se conservan solo localmente.

**Google Play se excluye expresamente:** no se sube ningún AAB, no se crea una
release en Play y no se modifica el envío beta42/70 existente.

## Límites

Pruebas visuales con datos sintéticos; no se acredita una descarga real en
todos los dispositivos físicos. En PWA/Windows el contador mide Telegram →
gateway, no el diálogo «Guardar» del sistema. Las pruebas y límites previos de
llamadas, Bluetooth y NAT/TURN siguen vigentes.
