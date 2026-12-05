# WRGram 1.0.0-beta38 — código 66

Entrega del 4 de diciembre de 2026, autorizada por el propietario después de cerrar la validación local. Código de la entrega: `8a9516c4557db365c133c1f362bc428d347df9ff`; incorpora `27a8157` y el ajuste de la prueba de privacidad. El detalle funcional y de los inventarios está en [llamadas y capturas](validation-android-calls-capture.md).

## Publicación observada

- GitHub: `main` subido a `webr0m/wrgram`, sin divergencia con `origin/main` al terminar la subida del código.
- Cloudflare Worker `wrgram`: versión `ac4ca257-2218-4484-814b-6c7996a74f19`, dominio `wrgram.webrom.cc`. Tras el despliegue, `/api/health`, `/app/` y `/android/privacy/` devolvieron HTTP 200. La política pública identifica beta38/código 66 y describe las capturas selectivas.
- MiniPC: sincronizados 66 archivos de este lote en el árbol de código existente, con hashes comprobados y respaldo en `.deploy/beta38-8a9516c/backup`. `/health` local devolvió HTTP 200 después de la copia. El lote no cambia el runtime de la API; no se reinició el gateway ni se tocaron sesiones o credenciales.
- Google Play: AAB aceptado como `66 (1.0.0-beta38)` en **Prueba cerrada - Alpha**, entrega `52`. Se guardaron las notas `es-419`, se confirmó el lanzamiento de Alpha al 100 % y se pulsó **Envía cambios a revisión**. La consola pasó a **Cambios en la etapa de revisión** para beta38; todavía mostraba las verificaciones automáticas previas en curso. Esto confirma el envío, no la aprobación ni la disponibilidad para verificadores.

La pantalla de confirmación de Play mostró una advertencia no bloqueante por no adjuntar símbolos nativos de depuración. El archivo de mapeo de ReTrace sí figura adjunto. No se observaron dispositivos perdidos frente a beta37. El tamaño estimado de descarga para una instalación nueva fue 23,4 MB y para una actualización 1,32 MB.

## Paquetes firmados

Archivos conservados localmente en `artifacts/android/`; no se incorporan los binarios al repositorio.

| Archivo | Bytes | SHA-256 |
| --- | ---: | --- |
| `WRGram-1.0.0-beta38.aab` | 83.009.785 | `df219d424c4520c36402a6fcc5b6a43cd24937d61a312940764663ec8eb053b7` |
| `WRGram-1.0.0-beta38.apk` | 182.349.028 | `b97e9e56051fc1303c810b9f923ef4e772860843060857e84e9ccba5c8c3e429` |

La firma usa el certificado de subida de beta37. Pasaron `bundletool validate`, la comprobación de firma, la alineación del APK a 16 KB y la revisión de las 20 bibliotecas nativas de cada paquete.

## Validación de la entrega

- Vitest: 7.589 pruebas correctas en 357 archivos, sobre los commits de beta38.
- Android JUnit: 573 pruebas correctas en 69 suites, sin fallos, errores u omisiones.
- Lint release: 0 errores y 22 advertencias.
- Compilación firmada AAB/APK, compilación web y `deploy:check` correctos.
- Las pruebas anteriores en emulador de los controles y el menú a 320/390 dp y texto al 200 % se mantienen como evidencia del lote. No se realizó una llamada real con otro contacto ni una prueba de audio Bluetooth en un dispositivo físico.
