# WRGram 1.0.0-beta42 · Android y Windows

Beta de pruebas, no certificación de estabilidad. Incluye las correcciones
de la auditoría de llamadas y el nuevo escritorio basado en la PWA.

- Corrige respuestas tardías que podían afectar a otra llamada, señales
  pendientes y negociación WebRTC fuera de orden.
- Evita capturas duplicadas y detiene la cámara al cancelar, fallar o pasar
  Android a segundo plano durante la conexión.
- Conserva el tipo de videollamada al colgar en Android.
- Windows integra `https://wrgram.webrom.cc/app/` dentro de WebView2,
  con permisos de captura limitados a la ventana principal.

## Descargas

- **APK Android**, versión `1.0.0-beta42`, código 70, Android 8.0 o posterior.
- **EXE Windows x64**, autocontenido; requiere WebView2 Runtime y conexión
  a Internet. No incorpora credenciales de aplicación de Telegram.
  No tiene firma Authenticode; Windows puede mostrar un aviso de SmartScreen.
- **SHA256SUMS-beta42.txt**, hashes para verificar las descargas.

El APK usa el certificado de subida histórico de WRGram. La firma final de
los APK servidos por Google Play puede ser distinta si está activa Play App
Signing; no se garantiza instalación encima de una copia de Play.
El AAB para Play y el mapa de desofuscación R8 no se publican aquí.

## Verificación y límites

5.845 Vitest, 577 unitarias Android, typecheck y build público correctos.
Windows pasa 43 comprobaciones de política, 11 tests del puente y 13 checks
de smoke con gateway simulado. La suite mantiene 83 auditorías históricas
excluidas; no se afirma equivalencia completa de esa cobertura.

**Las llamadas reales entre cuentas y los dispositivos físicos siguen
pendientes de validación.** Tampoco están verificadas redes NAT/TURN
restrictivas ni llamadas reales dentro de Windows. Las pruebas sintéticas
no sustituyen esos escenarios.

La publicación en GitHub no implica aprobación ni disponibilidad en Google
Play. El estado de Play se registra por separado en
[`docs/release-beta42.md`](https://github.com/webr0m/wrgram/blob/main/docs/release-beta42.md).

WRGram es un cliente independiente, no afiliado ni avalado por Telegram.
