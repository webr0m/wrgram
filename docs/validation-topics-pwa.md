# Temas, peticiones web y PWA · 6 de diciembre de 2026

## Grupos con temas

La interfaz compartida incorpora lista persistente, barra lateral a partir de 1180 px y pestañas compactas. Incluye búsqueda con espera de 350 ms, filtros de no leídos/fijados/abiertos/cerrados, tres órdenes, siguiente tema sin leer y paginación explícita de 50 temas. El cursor procede de la última fila cruda de TDLib, incluidos los temas ocultos.

Crear con seis colores, renombrar, cerrar/reabrir, fijar/desfijar, ordenar fijados y eliminar con confirmación por nombre respetan los permisos comunicados por TDLib. La propiedad del tema usa `isOutgoing`/`is_outgoing`; fijar exige gestionar temas. Un tema cerrado limita el envío al creador del tema o a administradores con el permiso correspondiente. Telegram conserva la validación definitiva, incluidas las restricciones para borrar temas propios.

Referencias: [Topic Tabs](https://telegram.org/blog/direct-to-channel-trim-voice-and-more?setln=en), [API de foros](https://core.telegram.org/api/forum) y el esquema TDLib incluido en el repositorio. No se accedió a una sesión del cliente oficial para esta revisión.

## Web: límites y reconexiones

El muestreo anterior al cambio de las últimas 12.000 líneas del miniPC mostró 468 respuestas RPC 429 y 2.588 respuestas 401 de actualizaciones. El límite RPC de Fastify se compartía por IP detrás del túnel. Ahora mantiene 240/min por sesión válida; peticiones sin sesión siguen limitadas por IP. No se elevan los límites de Telegram.

El navegador limita RPC a tres operaciones concurrentes y un inicio cada 350 ms, combina lecturas idénticas en vuelo y nunca combina ni repite escrituras. Cancela colas al cerrar sesión, descarta operaciones que llevan 12 s esperando y respeta Retry-After. Una sesión SSE expirada deja de reconectar. Los emojis personalizados fuera de pantalla esperan a ser visibles. El gateway recuerda FLOOD_WAIT por método y SLOWMODE por chat sin dormir ni repetir envíos.

Los nuevos registros de rechazo solo añaden método, compilación, estado y tipo de error; no incluyen parámetros ni contenido de chats. Las respuestas 400 históricas no bastan para atribuir una causa concreta.

## PWA y actualizaciones

La PWA de `/app/` comparte el mismo bundle en navegador, Android y escritorio. Añade iconos PNG 192/512, icono de inicio de iOS, panel de instalación en Ajustes y versión compilada en `version.json`. Comprueba actualizaciones al arrancar, al solicitarlas y al volver a primer plano y mientras está visible, como máximo cada cinco minutos. Los archivos estáticos se sirven desde Cloudflare; esta comprobación no consulta TDLib ni el miniPC.

Una actualización muestra un aviso y solo recarga con confirmación, recordando terminar transferencias y guardar borradores. El service worker conserva push y compartir, y almacena módulos públicos de la interfaz y la explicación sin conexión; conserva dos generaciones previas de módulos para las pestañas pendientes de actualizar. No guarda respuestas de API, mensajes, medios ni credenciales en Cache Storage. Los chats requieren conexión. Las aplicaciones nativas siguen teniendo su propio canal de distribución y capacidades del sistema; esta PWA no convierte los paquetes nativos en aplicaciones remotas.

Referencias de implementación: [instalación](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeinstallprompt_event) y [ciclo del service worker](https://web.dev/articles/service-worker-lifecycle).

## Validación

- Tipos del monorepo y build público/paridad: correctos.
- Pruebas específicas: 529 correctas; incluyen deduplicación, cadencia, aislamiento por sesión, fin de SSE, cooldown, cursores y permisos. Pruebas de PWA verifican exclusión de API/POST y respuesta sin conexión.
- Suite completa: 7.598/7.599 correctas; el único fallo fue CRLF de un inventario histórico. Corregido el formato y repetido ese archivo: sus 22 pruebas pasan. Otros inventarios actualizan únicamente cifras y anclas que cambiaron.
- Android: `assembleDebug` correcto con las clases TDLib vendorizadas; no se publicó un nuevo paquete en Play.
- Chrome: revisión sintética de vista lateral, pestañas, siguiente no leído, menús, filtro de cerrados y regreso a la lista. Vista móvil de 390 px sin selector lateral sobrante. No se modificaron chats reales.
- Sin prueba de instalación en teléfono físico ni validación real de todos los permisos de administrador. No se ha provocado un flood en producción para verificar límites.

## Publicación

- Código publicado: `df2228d9411aa5c06fe8b9ea004a6787e92660e2`, enviado a `origin/main` (GitHub; único remoto configurado).
- Worker: `a93ad0a2-71ca-4fc0-93ef-c0a6e8af99c6` en `wrgram.webrom.cc`.
- PWA: `1.0.0-beta40`, entrada `index-PgYbb5vW.js`, build `bcdd2964558efaaa`. Los siete archivos comprobados (página, versión, manifest, worker, página sin conexión y ambos PNG) responden 200 y coinciden byte a byte con el build local.
- MiniPC: 84 archivos verificados por SHA-256 y gateway reiniciado; salud 200. Copia de respaldo en `.deploy/topics-pwa-df2228d/backup`; datos de sesión conservados.
- Chrome en producción: la sesión existente cargó chats y miniaturas; Ajustes mostró instalación, versión y «Ya usas la versión más reciente». No se envió ningún mensaje ni se completó una instalación local.
- Muestra puntual posterior: CPU del proceso gateway 0,03 % del equipo durante 3 s, memoria residente 127 MB. Últimos cuatro minutos del tramo de log: 28 respuestas registradas, 8 respuestas 401, cero 429. No es una prueba de carga ni demuestra ausencia permanente de errores; otros clientes antiguos pueden seguir abiertos.
