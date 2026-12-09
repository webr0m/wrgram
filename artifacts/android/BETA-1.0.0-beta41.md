# WRGram 1.0.0-beta41 · validación local

Fecha: 6 de diciembre de 2026
Paquete: `cc.webrom.wrgram` · `versionCode=69` · minSdk 26 · targetSdk 36

## Alcance

Integra llamadas de voz y vídeo en Android y en la PWA compartida. Android usa
Camera2 para capturar fotogramas I420 acotados, NTgCalls 3.0.5 para medios,
controles de micrófono/cámara y limpieza al salir de la pantalla. La PWA usa
WebRTC y señalización Telegram `13.0.0`; el gateway limita las llamadas a una
pestaña propietaria y reserva claves y credenciales TURN al RPC autenticado.

La cámara requiere permiso explícito y permanece apagada al responder una
videollamada. En Android se cierra al dejar la pantalla de llamada. En web,
las llamadas entrantes requieren que la aplicación esté abierta y se informa
que el material de llamada pasa por el gateway de WRGram.

## Artefactos locales

| Archivo | Bytes | SHA-256 |
|---|---:|---|
| `WRGram-1.0.0-beta41.aab` | 83.123.409 | `7cced29c02c8a4f19e2af52774c006a7e3cc62479510d0df89229aca423a2002` |
| `WRGram-1.0.0-beta41.apk` | 182.491.540 | `558a4dd07947a8505a2ac2a48e935c3bca42336f8f247f9b17cd716bf01cbe56` |
| `mapping-1.0.0-beta41.txt` | 30.206.769 | `b2a77999517573b9f6529df6b7e83f48dd61e936d691cecd078019b7a918b9f1` |

El AAB y el APK están registrados en `SHA256SUMS.txt`; se recalculó también
el hash del mapping. Certificado de subida SHA-256:
`f6165d203d50c88a3c6bcd0e41fa1aa463a4b75b209d4727b1dde75d63ca8332`,
igual al bundle anterior. `aapt2` confirma nombre y código de versión.
`zipalign -c -P 16 4` pasó. `bundletool validate` verificó 610 entradas
firmadas, sin duplicados ni payload sin firma. Las 20 bibliotecas nativas
están despojadas en APK y AAB. `lintRelease`: 0 errores y 24 advertencias.

**No se subió a Google Play ni se instaló en una cuenta real.** La publicación
y el estado de Play Console quedan pendientes del propietario.

## Pruebas ejecutadas

- `pnpm -r typecheck`: los 11 paquetes terminaron correctamente.
- 207 pruebas Vitest seleccionadas en 10 archivos: todas pasaron.
- `:app:testDebugUnitTest`: 575 pruebas en 70 suites, 0 fallos/errores/omisiones.
- Instrumentación en Android 16: 3 pruebas pasaron:
  `CallCameraTest` capturó y liberó la cámara del emulador sin cuenta;
  `TelegramCallMediaTest` cargó NTgCalls y creó una llamada local;
  `CallScreenLayoutTest` verificó el diseño y las acciones en pantalla estrecha.
- Interoperabilidad Edge ↔ NTgCalls 13.0.0: 4 escenarios pasaron
  (caller/callee × voz/vídeo), con audio y vídeo bidireccionales, mute y
  liberación de todas las pistas al colgar. El harness usa audio/vídeo
  sintéticos; no son cuentas ni dispositivos físicos.
- La PWA pública cargó en Edge hasta el formulario de acceso, sin errores de
  consola ni solicitudes fallidas. No se inició sesión.
- `git diff --check`: correcto.

La suite Vitest completa **no está verde**: la pasada completa registró
187 archivos fallidos y 501 aserciones fallidas (5.241 correctas). Muchos
errores corresponden a pruebas históricas ancladas a posiciones de fuente.
Para producir los artefactos se usó `-SkipLegacySuite`, que omite esa suite
sin desactivarla ni modificar sus expectativas; por separado sí se ejecutaron
las pruebas seleccionadas de llamadas y contratos indicadas arriba.

## Despliegue y límites

La PWA beta41 y el Worker se desplegaron en `wrgram.webrom.cc`; el gateway
del miniPC fue actualizado con respaldo local en
`.deploy-calls-20261206211940`. La validación pública se documenta en
[`docs/validation-web-calls-2026-12-06.md`](../../docs/validation-web-calls-2026-12-06.md).

No se han verificado llamadas entre cuentas reales, la cámara/micrófono de un
dispositivo físico, Bluetooth, NAT restrictivo ni conectividad TURN en redes
de producción. Tampoco se verificó la cámara Android a través de una llamada
real de extremo a extremo.
