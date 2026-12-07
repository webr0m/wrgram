# WRGram beta42 · paquetes y publicación

Versión Android `1.0.0-beta42`, código **70**, paquete `cc.webrom.wrgram`.
Windows `1.0.0-beta42`, autocontenido `win-x64`, con WebView2 Runtime requerido.
Se conservan intactos los paquetes beta41 anteriores a la auditoría.

## Alcance

Incluye las correcciones de llamadas, captura y permisos de
[`audit-changes-2026-12-06.md`](audit-changes-2026-12-06.md).
Las llamadas web se sirven desde la PWA dentro de WebView2, sin navegador
externo ni transporte MTProto paralelo en Windows.

## Artefactos validados

| Archivo | Bytes | SHA-256 |
|---|---:|---|
| `WRGram-1.0.0-beta42.aab` | 83.120.817 | `ead3fda0ca25d68b960519731ac30a98559d1e3229704c81ec22131ae07dabd4` |
| `WRGram-1.0.0-beta42.apk` | 182.492.212 | `9b8d06d21e352af78d389e1f645e83551007b73f5f7a5ad4ed8f302766492610` |
| `WRGram.Desktop-1.0.0-beta42-win-x64.exe` | 72.045.834 | `b26e9a06332f76d6c2c67fd28e7c0ca1a4360301694852ddd3bc299d57429da9` |

El AAB está destinado a Play; APK y EXE, a GitHub Releases. El mapa R8 se
conserva localmente en `artifacts/android/mapping-1.0.0-beta42.txt`
(30.198.972 bytes, SHA-256
`8030c086ff2ad2771cbc6bb9e7ddf304edc85e2c055423ba705aec9cd2cd2537`).
No se publica en GitHub ni se incorpora al repositorio.

## Verificación del paquete

- `scripts/android.ps1 -Task release` completo, sin omitir Vitest:
  **5.845 tests / 293 archivos**.
- Android: **577 tests / 71 suites**, sin fallos, errores ni omisiones;
  `lintRelease`: **0 errores, 24 avisos**.
- AAB validado con bundletool y 610 entradas de payload verificadas;
  APK verificado con apksigner y alineación de 16 KB. Las 20 bibliotecas
  nativas de cada paquete están despojadas de símbolos.
- Certificado Android SHA-256:
  `f6165d203d50c88a3c6bcd0e41fa1aa463a4b75b209d4727b1dde75d63ca8332`,
  idéntico al paquete anterior.
- Typecheck de los 11 paquetes y build público correctos.
- Windows publicado en local tras 43 comprobaciones de política y 11 tests
  del puente; smoke WebView2 con fixture: 13 comprobaciones.
  El EXE no tiene firma Authenticode.

## Google Play

El propietario autorizó beta42/70 y envío a revisión en **Prueba cerrada -
Alpha**, sin modificar países ni verificadores. Lectura previa de Play:
beta40/68 disponible, sin cambios pendientes, máximo paquete mostrado 68.
Se creó la preparación de release 55 en el segmento existente.

La transferencia automatizada de archivos del navegador está limitada a
5 MiB; se solicitó al propietario adjuntar el AAB de 83,1 MB directamente
en la pestaña de Play Console. La carga, el envío y la aprobación deben
confirmarse por separado; este registro no los da por realizados.

## Límites

La suite sigue excluyendo 83 auditorías históricas inventariadas.
No se han validado llamadas entre dos cuentas reales, hardware Android,
Bluetooth, rotación física, NAT/TURN restrictivo ni llamadas reales en Windows.
No se presenta esta beta como certificación de estabilidad.
