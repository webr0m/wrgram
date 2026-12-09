# WRGram beta49 · actualización de dependencias y auditoría TDLib

Versión `1.0.0-beta49`, código Android **77**, paquete `cc.webrom.wrgram`.
También se versionan la PWA, Worker, API Node y contenedor Windows.

## Estado

**Código integrado, web/backend desplegados y beta49 enviada a revisión en
Prueba cerrada - Alpha.** Aprobación y disponibilidad de beta49 pendientes.
La consulta de Play Console del 9 de diciembre de 2026 confirma beta48/código76
**disponible para verificadores específicos** en Prueba cerrada - Alpha.
Se creó y guardó el borrador **release 60**, nombre `77 (1.0.0-beta49)`,
con notas `es-419`. Después de la carga y envío manuales, se verificó
**«En revisión»** en el detalle de esa release y **«Cambios en la etapa de
revisión»** con **«Iniciar lanzamiento completo»** en la vista de publicación.
La nueva versión usa ese mismo canal, sin cambiar Producción, países,
verificadores ni declaraciones de privacidad.

## Cambios

- Actualizaciones revisadas de dependencias y TDLib: build TGX `5bf7455f88c4`,
  fuente TDLib `13dc0eb1222c`, OpenSSL 3.5.10, cuatro ABI.
- Correcciones funcionales de regalos, citas enriquecidas y ofertas on-chain.
- QR asíncrono y accesos directos Mini Apps sin bloquear la interfaz.
- Compatibilidad con historias y foros del nuevo esquema.
- Preparación nativa Windows sin depender de un NDK presente en PATH.
- README actualizado a la arquitectura Android/PWA/Windows vigente.

Informe: [auditoría TDLib](audit-tdlib-2026-12-09.md).

## Validación de esta release

- **6.002 Vitest / 316 archivos**, **605 JVM / 77 suites**: sin fallos.
- 11 typechecks; builds web/PWA y dry-run Cloudflare correctos.
- Android: `testDebugUnitTest`, `lintRelease`, `bundleRelease` y
  `assembleRelease` correctos; **0 errores / 26 avisos** de lint.
- `bundletool validate`, `zipalign -P 16`, firma APK y verificación integral
  de **531 entradas de payload** del AAB sin duplicados ni entradas sin firmar.
- Certificado de subida idéntico al de beta48:
  `f6165d203d50c88a3c6bcd0e41fa1aa463a4b75b209d4727b1dde75d63ca8332`.
- Las **20 bibliotecas nativas** del APK y AAB están despojadas.
- Windows: compilación/publicación autocontenida y **43 comprobaciones de
  política**, más 11 pruebas JS del puente, correctas.
- Prueba real WebView2 con perfil aislado y gateway sintético: **13
  comprobaciones correctas**, sin cuenta Telegram ni llamadas.
- Corregidas las mediciones actuales de bytes para un checkout CRLF uniforme;
  una prueba comprueba que las copias declaradas CRLF no mezclen finales de línea.

## Artefactos

| Archivo local | Bytes | SHA-256 |
| --- | ---: | --- |
| `artifacts/android/WRGram-1.0.0-beta49.aab` | 91.572.689 | `1f03c96e723641f137d543ecbd863e5e00d4ca3d05c6126357ff92d2ecfa17b5` |
| `artifacts/android/WRGram-1.0.0-beta49.apk` | 210.515.717 | `1821cc68b54c498a2339dfc8a9ef20032c4e90ee5e2e4f7e79441e59670843f0` |
| `artifacts/android/mapping-1.0.0-beta49.txt` | 30.695.040 | `7a82fb2dc988419c901e7f3f176aa3c0fca5c0560c1a91eb78741b1dc9fc2868` |
| `artifacts/desktop/WRGram-1.0.0-beta49-win-x64.exe` | 72.046.202 | `f9c7f2ad46fdcd361c8f25fa860bd1a9b96064b8a9c2cae3fa2d3f17cafbdb97` |

El AAB beta48 permanece intacto, SHA-256
`334c45c8019ab80ab9bd7eb2b0eddc03b51d10874edca1f9926fc27107c7bc55`.
No se publica el mapeo R8 como descarga pública.

## GitHub y despliegue

- Auditoría integrada mediante PR #20; beta49 y README mediante PR #21.
- CI de la versión:
  [Validation 48428782188](https://github.com/webr0m/wrgram/actions/runs/48428782188),
  correcta sobre `6d04669`.
- About de GitHub actualizado: descripción, sitio y temas de Android,
  TDLib, PWA, Windows, React, TypeScript y WebView2.
- Gateway instalado con lockfile congelado, typecheck de producción y
  carga nativa Node/TDLib **1.8.71** verificada sin abrir una cuenta.
  `/health` devuelve `wrgram-api`, `1.0.0-beta49`.
- Copia de seguridad y manifiesto por SHA-256:
  `.deploy-beta49-20261209231819`. La única fuente remota no idéntica a un
  blob histórico (`rpc.ts`) se revisó: solo cambiaba el orden de `call.open`
  en el registro y del brazo de llamadas, sin perder métodos.
- No se modificaron `.env`, claves, configuración de arranque ni archivos
  de sesión; se confirmó persistencia configurada antes del reinicio.
- Worker/PWA/política publicados:
  **`a3966290-a987-41f1-8b69-45142dddd62f`** en `wrgram.webrom.cc`.
- `/api/health`: HTTP 200, `1.0.0-beta49`, transporte `rpc`, 363 métodos.
- `/app/version.json`: beta49, build **`671a57803f602853`**,
  entrada `index-ZWZssGKJ.js`; JSON y entrada JS públicos idénticos al build.
- Política Android HTTP 200 e idéntica a la fuente, encabezado beta49/código77,
  SHA-256 `8692857c79d4bfca09dcab2db01b3364bf955614628b26a13bc97cc11dc566d1`.
- Estado público de WR IA: `ready`, `free-tier`; no se ejecutó inferencia.
  Qoder sigue deshabilitado públicamente.

## Comprobación final en Play

- El paquete **77/beta49** está incluido como nuevo AAB; no se conserva el
  paquete anterior dentro de esta release.
- ReTrace adjunto; el AAB local también incluye su mapeo de 30.695.040 bytes.
- Play confirma **«Admite 16 KB»**, cuatro ABI, API 26+, targetSdk 36 y
  **18.424 dispositivos compatibles**, misma cifra observada para beta48.
- Notas `es-419` coincidentes con las preparadas para beta49.
- La carga manual evitó el límite de 5 MiB del navegador del agente. No se
  recompiló el AAB ni se intentó reutilizar el código77 con otro paquete.
- El agente no repitió el envío ni modificó la release al encontrarla ya
  en revisión. No se afirma aprobación ni instalación disponible de beta49.

## Límites

Sin prueba nueva de sesión real Telegram o de llamadas entre dos dispositivos.
Los widgets muestran caption y aviso, sin ejecutar HTML ni queries.
Se conserva la política de IA exclusivamente Free y Qoder personal deshabilitado
públicamente.
