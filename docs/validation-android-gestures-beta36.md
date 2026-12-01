# Android beta36 · pulsación prolongada y gestos

Fecha: 30 de noviembre de 2026. Versión: `1.0.0-beta36`, código `64`.

## Correcciones

- La pulsación prolongada ya no depende únicamente del menú contextual de Android WebView. Un único manejador delegado por espacio Android reconoce 500 ms de contacto en chats, mensajes y elementos del catálogo. No crea un temporizador por cada fila.
- Abre las acciones existentes: opciones del chat o mensaje, y confirmación con vista previa para stickers/GIF. Mantener pulsado nunca confirma un envío.
- El menú contextual nativo y el temporizador se coordinan para abrir una sola vez. Se bloquean el toque final y su clic sintetizado; un nuevo toque deliberado continúa funcionando.
- Más de 10 px de movimiento, desplazamiento de un contenedor, otro dedo, cancelación del sistema, giro, segundo plano o cambio de cuenta/ruta cancelan la espera. Los controles anidados conservan sus propios gestos.
- Los deslizamientos verifican la identidad del dedo y se cancelan al recibir varios dedos o `touchcancel`. Los enlaces, botones, controles multimedia y contenedores horizontales no disparan el gesto de la burbuja.
- Se conserva el rediseño de Android del commit `69806a1`: navegación, ajustes, menús, compositor y disposición horizontal.

## Método de validación

Las pruebas instrumentadas de `AndroidTouchRegressionTest` cargan el bundle real en `ShellActivity` y entregan `MotionEvent` al WebView. El contacto se mantiene durante 650 ms y se comprueba que el diálogo existe antes de soltarlo. Se cuentan las solicitudes y los clics de liberación.

Se ejecutan exclusivamente en `cc.webrom.wrgram.dev`, sin autenticar y con un puerto sintético de pruebas. Antes de inspeccionar el DOM, cada operación exige `BuildConfig.DEBUG` y una sesión nativa desconectada. No leen la cuenta del propietario ni envían nada a Telegram. Los datos sintéticos viven solo en la prueba instrumentada, fuera del bundle distribuido.

La cuenta real del paquete normal se conserva para la comprobación visual posterior a la actualización. Los resultados sintéticos no se presentan como una lectura de conversaciones reales.

## Resultados

- 18 regresiones unitarias de pulsación prolongada, identidad del dedo y paneles pasaron.
- Las cinco pruebas instrumentadas pasaron en el WebView Android: menú del mensaje una sola vez y sin clic final; menú del chat sin abrir la conversación al soltar; vista previa de sticker sin `send.catalog`; movimiento/cancelación sin pulsación prolongada; y deslizamientos para responder y abrir opciones sin enviar.
- Las 45 comprobaciones dirigidas de integración, notas de versión y página pública pasaron tras actualizar las expectativas de los manejadores de gestos.
- Typecheck de la interfaz y build de móvil/web completados; el build móvil mantiene 27 assets sin datos sintéticos ni credenciales.

- La pasada general cubrió 7.161 casos en 332 archivos: 7.158 pasaron y tres escaneos del portón agotaron su límite de cinco segundos mientras se compilaba con R8. Se repitieron sus tres archivos sin compilar en paralelo, con un límite de 30 segundos: sus 69 pruebas pasaron en 10,02 segundos. No se modificó el límite del repositorio ni se omitió ninguna comprobación.
- Typecheck de todos los proyectos completado. Las 561 pruebas nativas pasaron sin fallos ni omisiones. `lintRelease` terminó con cero errores y nueve avisos; `bundleRelease` y `assembleRelease` terminaron correctamente.
- `bundletool validate`, firma, coincidencia del certificado con beta35, alineación APK de 16 KB y compuerta de símbolos nativos pasaron. Cada paquete contiene las mismas 20 bibliotecas despojadas y los mismos 27 assets de interfaz que el build local.
- AAB: 82.983.422 bytes, SHA-256 `56e390bbe02c7e651a9ac887e52793c8abd69ac3bf3c48d6d11d22962fb5c73a`.
- APK: 182.336.792 bytes, SHA-256 `8d62c6c48c866e045ed23661cddd8a40d4d6b49d484638010ad950546c6785aa`.
- Archivos locales: `artifacts/android/WRGram-1.0.0-beta36.aab`, `.apk`, `.json` y `mapping-1.0.0-beta36.txt`.

El APK normal firmado se instaló mediante actualización (`adb install -r`, resultado `Success`). El propietario pidió detener las verificaciones adicionales y proceder directamente a Google Play; no se realizó otra comprobación visual de la cuenta tras esa instalación.

## Google Play

Se comprobó el canal existente antes de preparar el paquete: `63 (1.0.0-beta35)` estaba disponible para verificadores en la prueba cerrada Alpha, en 178 países/regiones. No había borrador pendiente. Producción no está habilitada: Play mostraba 10 verificadores y un requisito de 12.

La actualización se prepara para el mismo canal Alpha. La nota de beta36 está embebida en `releaseNotes.ts` y ocupa 486 caracteres. La referencia de versión de la página pública se actualiza sin cambiar el contenido de la política.

Estado final de subida y revisión: pendiente de registrar desde Play Console.
