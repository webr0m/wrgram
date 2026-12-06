# Emojis animados de tópicos · 6 de diciembre de 2026

## Problema y cambio compartido

La sesión real de CofraRnetarios mostraba estrellas de sustitución dentro de bloques de color. Además del tamaño de 22 px, el endpoint web `customEmoji.get` esperaba una lista `ids` y devolvía stickers TDLib crudos; Android, Windows y `CustomEmoji` usan un `id` y esperan `{id, media, emoji}`. El gateway ahora usa ese mismo contrato, proyecta el archivo y lo registra para su descarga, sin exponer rutas privadas.

Los tópicos con emoji personalizado usan una caja transparente de 44 px en la lista, 36 px en el lateral y 30 px en las pestañas. El dibujo conserva su proporción y no se pinta encima del color del tópico. Los iconos genéricos de tema conservan su fondo para distinguirlos. El selector legado de escritorio también reutiliza `TopicIcon`.

`TgsSticker` es compartido por Android, Windows y web/PWA. Conserva SVG vectorial, interpola subframes a velocidad normal y reutiliza datos TGS ya leídos. La caché combina peticiones simultáneas, separa cuentas, entrega copias independientes a Lottie y limita su retención a 32 entradas y 4 MB de JSON serializado. Los límites de descompresión y el bloqueo de assets externos siguen activos.

Solo se carga cerca del viewport; la reproducción se pausa fuera de pantalla y al ocultar la app. Con movimiento reducido se muestra un fotograma fijo. No se añade procesamiento de animación al miniPC: descarga, descompresión y reproducción permanecen en el cliente.

## Validación

- 480 pruebas específicas correctas, incluyendo contrato del gateway, aislamiento y expulsión de caché y ciclo de reproducción.
- Suite global: 366 archivos y 7.607 pruebas correctas.
- Build web público/paridad correcto; entrada `index-B7rK-YPJ.js`, build `28de072035994545`.
- Android `assembleDebug`: correcto. APK de desarrollo en `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`.
- Windows: compilación Debug correcta, sin errores ni advertencias, con SDK portátil .NET 8.0.428. Salida en `apps/desktop/src/WRGram.Desktop/bin/Debug/net8.0-windows/`.
- Las compilaciones nativas incluyen el renderer actualizado; no se ha enviado una nueva versión a Google Play ni se ha publicado un instalador Windows.

Código: `a219687b4b9a383f6fe5406a36611ed84f000119`, publicado en GitHub. Worker `3c7acb1e-764a-4b1c-9f76-9c206945c3cd`; gateway actualizado con 40 archivos verificados y salud 200. En la PWA instalada se aceptó la actualización y se observaron los emojis reales, en lugar de las estrellas genéricas. Se elimina también el fondo del marcador de carga. Sigue pendiente la comprobación visual sostenida tras el cierre nativo del emulador descrito en `validation-pwa-emulator.md`.
