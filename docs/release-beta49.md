# WRGram beta49 · actualización de dependencias y auditoría TDLib

Versión `1.0.0-beta49`, código Android **77**, paquete `cc.webrom.wrgram`.
También se versionan la PWA, Worker, API Node y contenedor Windows.

## Estado

**Artefactos firmados y validados; CI final y despliegue pendientes.**
No se afirma subida, revisión ni publicación de beta49.
La consulta de Play Console del 9 de diciembre de 2026 confirma beta48/código76
**disponible para verificadores específicos** en Prueba cerrada - Alpha.
Se creó y guardó el borrador **release 60**, nombre `77 (1.0.0-beta49)`,
con notas `es-419`. Aún no tiene AAB incluido ni se ha enviado a revisión.
La nueva versión usará ese mismo canal, sin cambiar Producción, países,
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
- Corregidas las mediciones actuales de bytes para un checkout CRLF uniforme;
  una prueba comprueba que las copias declaradas CRLF no mezclen finales de línea.

## Artefactos

| Archivo local | Bytes | SHA-256 |
| --- | ---: | --- |
| `artifacts/android/WRGram-1.0.0-beta49.aab` | 91.572.689 | `1f03c96e723641f137d543ecbd863e5e00d4ca3d05c6126357ff92d2ecfa17b5` |
| `artifacts/android/WRGram-1.0.0-beta49.apk` | 210.515.717 | `1821cc68b54c498a2339dfc8a9ef20032c4e90ee5e2e4f7e79441e59670843f0` |
| `artifacts/android/mapping-1.0.0-beta49.txt` | 30.695.040 | `7a82fb2dc988419c901e7f3f176aa3c0fca5c0560c1a91eb78741b1dc9fc2868` |
| `artifacts/desktop/pwa-win-x64/WRGram.Desktop.exe` | 72.046.196 | `67c3fb8d732533cdcddb6cd0527fb14747b82bd4ccc3576e09df69c687943f1b` |

El AAB beta48 permanece intacto, SHA-256
`334c45c8019ab80ab9bd7eb2b0eddc03b51d10874edca1f9926fc27107c7bc55`.
No se publica el mapeo R8 como descarga pública.

## Límites

Sin prueba nueva de sesión real Telegram o de llamadas entre dos dispositivos.
Los widgets muestran caption y aviso, sin ejecutar HTML ni queries.
Se conserva la política de IA exclusivamente Free y Qoder personal deshabilitado
públicamente.
