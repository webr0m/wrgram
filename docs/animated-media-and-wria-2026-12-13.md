# Animaciones y selector de WR IA · 13 de diciembre de 2026

## Alcance

Correcciones en la interfaz compartida de Android, web/PWA y Windows.
No cambian TDLib, NDK, proveedores de IA, credenciales, sesiones ni los
artefactos publicados de beta50. Integrados en **beta51/código79** y en la
interfaz web/Windows desplegada; Android requiere instalar la nueva build.
[Estado y hashes de beta51](release-beta51.md).

## Emojis Premium, stickers y GIF

- Los TGS repetidos comparten descarga, análisis y un reproductor canvas por
  cuenta/archivo/tamaño. Cada aparición recibe sus píxeles sin un árbol SVG.
- Tamaño ajustado a la caja y densidad (hasta 2x, máximo 512 px), transparencia
  y proporción conservadas. El emoji alternativo se mantiene hasta pintar.
- Un presupuesto compartido admite **8 animaciones simultáneas** entre TGS,
  vídeos en bucle e imágenes animadas. Las demás conservan una imagen; los
  turnos rotan cada tres segundos. No se elimina el movimiento globalmente.
- Reloj vectorial único, máximo 30 actualizaciones/s, sin subframes interpolados,
  trabajo por frame limitado y sin recuperación masiva de frames atrasados.
- Fuera de pantalla, en segundo plano o con movimiento reducido: no se anima.
  Al cerrar o desmontar se liberan reproductores, observadores y peticiones de
  frame. Los GIF/WebP animados guardan una imagen antes de retirar el decoder.
- Las descargas TGS se escalonan de dos en dos; la construcción de reproductores
  se serializa con cesión al navegador. Las consultas de metadatos de emojis
  tienen un máximo de cuatro y se omiten si ya no hay consumidores.
- `MediaView` selecciona el estado de sus propios archivos; una descarga ajena
  ya no obliga a reconciliar todos los stickers/avatares.
- Los WebM se envían al reproductor de vídeo, no al parser TGS.
- Se conservan los límites y el bloqueo de assets externos del parser TGS.

### Prueba sintética reproducible

`pnpm --filter @wrgram/mobile-ui dev`, después:

- `/performance/animations.html?count=100&unique=1`: copias del mismo emoji.
- Añadir `baseline=1`: ruta SVG anterior, solo para comparación de estructura.
- `?count=100&unique=20&videos=1`: archivos distintos y 12 vídeos sintéticos.
- Añadir `images=1`: GIF de dos frames generado localmente, sin recursos externos.

Resultados observados en Chromium: 100 copias del mismo archivo con una descarga
y un reproductor; 0 nodos SVG frente a 4.400 nodos en la muestra anterior. En la
muestra mixta se observan como máximo 8 reproducciones entre vídeos y TGS,
0 errores, posters pintados y 0 reproductores TGS tras desmontar.

Se comprobó que los canvas contienen píxeles no transparentes. La ventana
medida de cinco segundos en la muestra mixta no registró tareas de más de
50 ms. Es una medición sintética local, **no** una garantía de FPS ni una
comparación de rendimiento con chats reales o todos los teléfonos.

`AnimatedEmojiRenderingTest` ejecuta el canvas/Lottie real empaquetado en un
WebView Android: descarga compartida, píxeles visibles y liberación al desmontar.
No inspecciona ni autentica una cuenta. Las fixtures solo entran en `androidTest`,
no en los assets de producción.

Para compilar las pruebas instrumentadas también se actualizaron cuatro usos
antiguos del constructor de `NativeSnapshot` en `BetaIsolationTest`, que ya no
coincidían con la firma de producción. No se modificó ese constructor.

## WR IA

- Selector compartido con controles de radio nativos y teclado, iconos distintos,
  especialidad, tareas sugeridas y límites. El agente actual queda visible.
- Principal: conversación, redacción, explicaciones y planificación.
- Conjunto gratuito: tareas de texto con selección automática **antes** de la
  consulta; conserva cuotas y no usa otro proveedor después de un fallo.
- M4: ayuda con código y análisis; sin acceso implícito a repositorios/terminal.
- Eficiente: consultas pequeñas; no se promete una latencia que no se ha medido.
- Eliminado el bloqueo del selector por `platform === 'desktop'`.
- Cambiar de agente conserva el flujo de consulta de estado, vaciado de historial
  y renovación de consentimiento. No se ejecutan inferencias al consultar estado.
- Las rutas públicas de principal y conjunto gratuito respondieron HTTP 200,
  `state: ready`, `pricing: free-tier`. No fue necesario cambiar claves ni planes.
- **Qoder no se modificó**, conforme a la aclaración del propietario. El catálogo
  adicional restringido no es uno de los dos agentes solicitados y no se habilita
  ficticiamente.

No se enviaron instrucciones ni contenido de Telegram a servicios de IA durante
estas comprobaciones. Los cambios de disponibilidad se muestran solo para el
agente comprobado; un servicio sin configurar no se presenta como disponible.

## Validaciones

- `pnpm check`: **6.018 Vitest / 323 archivos**, 11 typechecks y builds
  Android UI/PWA/web correctos; escaneo público y paridad correctos.
- **605 JVM / 77 suites**, sin fallos; `assembleDebug`, `assembleDebugAndroidTest`,
  `lintDebug` y `lintRelease` correctos. Release: **0 errores / 26 avisos**.
- **3 pruebas instrumentadas en Android emulator**: emojis repetidos con píxeles
  reales y liberación; selección de principal/conjunto gratuito, consentimiento y
  bloqueo durante generación; fotos/avatares nítidos después de remontar y ampliar.
- Prueba interactiva del selector en Chromium: cuatro opciones habilitadas,
  iconos distintos, cambio de selección, cierre del menú, consentimiento revocado
  y bloqueo únicamente mientras hay una petición. Sin inferencias.
- Windows/WebView2 con la PWA compilada y gateway sintético: **13 comprobaciones
  correctas**, más **43 comprobaciones de política y 11 pruebas del puente**.
- `pnpm audit`: sin vulnerabilidades conocidas.

Las pruebas Android se ejecutan en `cc.webrom.wrgram.dev`, no en la instalación
release del usuario. No se sobrescribe el AAB/APK firmado de código78.
La publicación web/Cloudflare beta51 figura en su ficha; **Google Play
permanece en beta50/código78**.
