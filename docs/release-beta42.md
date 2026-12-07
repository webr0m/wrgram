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

## Publicación completada

- Código de la release: commit `6ef53ef7c8a311d641593abe6c561b9d7dd6f950`,
  enviado a `origin/main`.
- [GitHub prerelease v1.0.0-beta42](https://github.com/webr0m/wrgram/releases/tag/v1.0.0-beta42)
  publicada a las `2026-12-07T02:31:34Z`, con APK, EXE y
  `SHA256SUMS-beta42.txt`. Los tamaños y digests de GitHub coinciden con los
  archivos locales. No se sobrescribió la release anterior.
- PWA y anclaje de versión de la política pública actualizados a beta42:
  Worker `18d95f48-5d02-4f09-bc00-93c617645fc5`, build
  `509defe59e673749`, entry `index-B2QeoUSQ.js`.
  `/app/`, versión y privacidad respondieron HTTP 200 con bytes idénticos al
  build local; `/api/health` respondió 200 y 363 métodos. No se cambió
  nuevamente el gateway.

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
Nombre `70 (1.0.0-beta42)` y notas `es-419` guardados.
En la comprobación posterior ya figura adjunto `70 (1.0.0-beta42)`, con mapa
de ReTrace, minSdk 26 y targetSdk 36. La transferencia automatizada de
archivos del navegador está limitada a 5 MiB; el propietario adjuntó el AAB
directamente en Play Console.

**Envío confirmado a revisión.** Play muestra `Cambios en la etapa de revisión`
para `70 (1.0.0-beta42)`, canal `Prueba cerrada - Alpha`, inicio de lanzamiento
completo **100 %**. Las verificaciones rápidas están en curso (hasta 13
minutos); no se acredita aprobación ni disponibilidad para verificadores.
No se perdió ningún dispositivo admitido respecto a beta40.

### Declaración de servicios en primer plano

- `FOREGROUND_SERVICE_CAMERA`: tarea `Otro`. Videollamada en tiempo real
  iniciada explícitamente por el usuario; activar cámara transmite vídeo,
  permite uso sin interacción directa y requiere inicio inmediato. Una pausa
  arbitraria interrumpiría la llamada. El usuario puede apagar cámara o colgar.
  Minimizar la pantalla apaga la cámara pero conserva el audio; volver no
  reinicia la cámara. Corresponde la declaración porque el servicio recibe el
  tipo cámara mientras está activa; no se reclama streaming en segundo plano.
- `FOREGROUND_SERVICE_MICROPHONE`: `Entrada de audio en segundo plano`.
  `CallAudioService` mantiene la llamada con notificación y acción para colgar;
  la entrada de audio funciona sin interacción directa y la llamada comienza
  por acción explícita. Se puede pausar silenciando/activando micrófono o
  colgando; no pausar arbitrariamente porque interrumpe la comunicación.
- Vídeo accesible:
  `https://github.com/webr0m/wrgram/releases/download/v1.0.0-beta42/WRGram-beta42-foreground-camera-microphone.mp4`
  (SHA-256 `55769aa865abfcae1398527240de69e0c9de1b3fa3f469c60952fcb2fe0af465`;
  HTTP 200 y bytes idénticos). Muestra llamada conectada real con una cuenta
  de prueba, cámara on, segundo plano con cámara off y captura desactivada,
  vuelta con cámara off y colgado. Grabación en emulador con una **compilación
  temporal de prueba** idéntica salvo bloqueo de aplicación local y una ayuda
  de restauración de la pantalla; no es una grabación del AAB publicado.
  No incluye credenciales ni mensajes. Se añadieron títulos explicativos.
- `Cambios que indicaste` recoge la actualización de la declaración.
- Único aviso restante: recomendación no bloqueante de subir símbolos nativos,
  independiente de la corrección del error de servicios.

## Límites

La suite sigue excluyendo 83 auditorías históricas inventariadas.
Sí hay una videollamada conectada entre la cuenta del emulador y una segunda
cuenta autorizada, pero en una compilación temporal de prueba, no en hardware
físico ni en el AAB publicado. No se han validado hardware Android, Bluetooth,
rotación física, NAT/TURN restrictivo ni llamadas reales en Windows. La
interoperabilidad oficial con Telegram tampoco se acredita con esta prueba.
No se presenta esta beta como certificación de estabilidad.
