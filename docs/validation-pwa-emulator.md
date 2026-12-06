# PWA instalada y tópicos reales · 6 de diciembre de 2026

## Entorno e instalación

AVD `wrgram-test`, Android 16/API 36, Pixel 5, 1080×2340, Chrome 133.0.6943.137 y Google Play Services. Chrome ofreció «Add to Home screen → Install». Se confirmó la instalación y la creación del icono; al abrirlo, WRGram se ejecutó sin barra de direcciones. El launcher muestra una insignia de Chrome: no se afirma que Google haya generado un WebAPK independiente.

El navegador no tenía una sesión web autenticada. El usuario vinculó el QR con Telegram y confirmó el acceso. No se copiaron cookies, códigos ni credenciales entre dispositivos. La app nativa y la PWA tienen sesiones independientes.

## Tópicos y sesión real

El usuario indicó `CofraRnetarios`. Se abrió mediante la búsqueda de Telegram desde la lista de chats, sin incluir resultados públicos. Se comprobaron los diez tópicos, el filtro de cerrados, apertura de «Conversación», mensajes y miniaturas, pestañas, salto al siguiente no leído («Noticias»), estado de tema cerrado y regreso a todos los temas. El menú mostró fijado, renombrado, reapertura, eliminación y orden de fijados según los permisos de la cuenta. No se ejecutaron esas operaciones de administración ni se enviaron mensajes.

La revisión pudo actualizar el estado de lectura de los mensajes visibles, como al abrir un chat normalmente. No se modificó el contenido de los grupos.

## Fallos encontrados y corregidos

- La portada llevaba a `/demo/` desde «Explorar la alpha web». El acceso principal y el pie ahora llevan a `/app/`, con un texto que distingue la PWA real de la demo.
- Al entrar o volver de un chat, el móvil podía quedar en una pantalla vacía hasta pulsar «Chats». El gateway usa `active: ''` para ausencia de selección y la interfaz compartida usa `'0'`. El puerto traduce ese valor en el estado inicial y en SSE, sin añadir una selección a los parches que no la incluyen. La prueba de regresión falló antes y pasa con el arreglo.
- La comprobación de actualizaciones podía ocultar un service worker pendiente cuando el nombre del JavaScript principal era idéntico. Ahora mantiene el aviso si hay un worker pendiente. La prueba reproduce el fallo anterior y comprueba cancelación, activación y recarga solo después de confirmar.

## Validación y actualización

Pruebas específicas: 33 correctas. Suite global final: 367 archivos y 7.609 pruebas correctas. Tipos y build público/paridad correctos. Pendientes de registrar la publicación y la prueba de actualización/recarga de la PWA instalada.

## Actualización y reapertura observadas

La versión instalada permitió aceptar «Actualizar» y su confirmación, recargó y conservó la sesión sin un nuevo QR. Se reabrió CofraRnetarios y volvieron los diez tópicos. Tras cerrar y volver a arrancar el emulador, el icono y la sesión también se conservaron.

Se detectó además un fallo al abrir Ajustes desde una versión anterior a un despliegue: su chunk con hash ya no existía. La protección nueva precarga solo módulos estáticos de `/app/assets/`, conserva dos generaciones anteriores y atiende esos archivos desde caché. No intercepta API, sesiones ni medios de Telegram. El aviso de actualización se comprueba en Cloudflare cada cinco minutos mientras la aplicación está visible, sin recargar automáticamente.

Durante la prueba de animaciones se cerró QEMU dos veces con una excepción nativa `0xc0000005`. Los logs también muestran avisos Vulkan/SwiftShader; se repite el ensayo con `-feature -Vulkan`, según la guía de diagnóstico de Android. Esto no demuestra que un teléfono físico falle ni permite afirmar todavía una tasa de fotogramas estable en este emulador.
