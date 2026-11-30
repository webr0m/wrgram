# WRGram Android: auditoría de experiencia y rediseño

Fecha de revisión: 30 de noviembre de 2026.

## Resultado y alcance

La estructura de Android pasa a cuatro destinos constantes: **Chats, Llamadas, Apps y Ajustes**. La cuenta se abre desde el avatar de la bandeja; WR IA se descubre desde Ajustes. El chat concentra las acciones principales y presenta las secundarias en menús. La lista, el compositor, los ajustes, las superficies y la tipografía reciben un tratamiento específico para Android.

Esta es una auditoría de fuentes primarias y del código de WRGram, acompañada de implementación y comprobaciones automáticas. No equivale a haber utilizado todas las versiones de los clientes comparados. Tampoco hay una medición de FPS, consumo o tiempo de inicio que permita afirmar que WRGram supera a esos clientes.

La primera revisión interactiva quedó pendiente al detenerse Computer Use sobre Chrome. Se retomó después en el emulador Android con la variante normal firmada y la sesión existente. La cobertura observada y las correcciones están en `validation-android-redesign.md`.

## Selección de referencias

Se separan los clientes de gran distribución de los proyectos de referencia técnica. Las descargas acumuladas no son usuarios activos y las estrellas de GitHub no permiten ordenar por uso.

| Cliente | Evidencia consultada | Patrones útiles para WRGram | Aplicación y límites |
| --- | --- | --- | --- |
| Telegram Android | [Rediseño oficial, 9/2/2026](https://telegram.org/blog/crafting-android-design-and-more?setln=en) | Navegación inferior, destinos frecuentes, efectos ajustables | Navegación coherente y cabeceras más simples. El efecto de cristal no es necesario para esa jerarquía. |
| Telegram X | [Presentación oficial](https://telegram.org/blog/telegram-x), [releases](https://github.com/TGX-Android/Telegram-X/releases) | Contenido legible, accesos a multimedia y perfil, gestos, carpetas configurables | Se conservan carpetas, filtros y gesto entre pestañas. Multimedia y fecha pasan al menú de mensajes en Android. Las afirmaciones de velocidad del artículo de 2018 no constituyen una comparación actual. |
| Plus Messenger | [Ficha del desarrollador en Google Play](https://play.google.com/store/apps/details?id=org.telegram.plus&hl=en&gl=us), [sitio oficial](https://plusmessenger.org/) | Pestañas por tipo, categorías, personalización y acciones de lista | La ficha anuncia más de 50 millones de descargas. WRGram conserva pestañas personalizables y organización por cuenta; evita añadir controles permanentes por cada función. |
| iMe | [Ficha del desarrollador](https://play.google.com/store/apps/details?id=com.iMe.android&hl=pt-br&gl=br), [sitio oficial](https://imem.app/?languageType=0) | Herramientas adicionales sobre una experiencia familiar de Telegram | La ficha muestra más de 10 millones de descargas. Las herramientas se agrupan en Apps; el asistente mantiene su acceso y autorización explícita. No se incorpora una cartera ni servicios nuevos. |
| Nekogram | [Sitio oficial](https://nekogram.app/) | Menos color innecesario, opciones de navegación, tamaño de stickers y apariencia | Superficies planas, controles consistentes y respeto de la personalización existente. |
| exteraGram | [Repositorio](https://github.com/exteraSquad/exteraGram), [releases](https://github.com/exteraSquad/exteraGram/releases) | Temas, personalización, acceso rápido a herramientas | Se toma la organización de opciones como referencia. El sistema de plugins Python y los efectos avanzados no se trasladan a WRGram. |
| AyuGram Android | [Organización del proyecto](https://github.com/ayugram) | Personalización extensa y filtros | Se considera como referencia de alcance de opciones; no se implementan sus modos de ocultación o conservación de mensajes eliminados. |
| Forkgram | [Repositorio](https://github.com/Forkgram/TelegramAndroid) | Continuidad con la estructura del cliente base | Sirve para contrastar la familiaridad de los controles. La documentación consultada no permite atribuirle una ventaja de rendimiento. |

La implementación del rediseño es propia: iconos de la biblioteca ya instalada y componentes React del repositorio. No se han copiado fuentes, logos, animaciones o recursos de otros clientes.

## Hallazgos de WRGram

| Área | Problema observado en el código | Cambio aplicado | Comprobación pendiente |
| --- | --- | --- | --- |
| Navegación | Apps e IA tenían el mismo protagonismo permanente que la mensajería; Ajustes exigía abrir la cuenta | Chats, Llamadas, Apps y Ajustes a un toque; cuenta en el avatar; IA en Ajustes | Ida y vuelta entre destinos en Android real |
| Cabecera de bandeja | Guardados, archivo y más opciones eran tres botones del mismo nivel | Avatar y menú; Guardados/Archivados en una fila identificada por texto | Uso a una mano y títulos largos |
| Búsqueda | Campo estrecho rodeado de botones cuadrados | Campo continuo redondeado, filtro y acceso a búsqueda de Telegram conservados | Teclado, resultados lentos y vuelta atrás |
| Carpetas | Pestañas y controles competían visualmente con la búsqueda | Pestañas con indicador inferior; gestión accesible | Carpetas con iconos, emoji y nombres largos |
| Historias | El acceso dependía de abrir el perfil o menú del chat | Carril de historias disponibles en la instantánea de chats | Cuenta con historias activas, sin historias y tras caducidad |
| Filas de chat | Tarjetas, bordes, sombras y controles secundarios acumulaban ruido | Filas de 84 px, avatares de 60 px, separadores y badges claros; compacto de 70 px | Legibilidad con escala grande y TalkBack |
| Crear conversación | Acción pequeña compartiendo pie con estadísticas | Botón flotante de 56 px; paginación se conserva | Últimas filas accesibles por debajo del botón |
| Cabecera del chat | Podía acumular volver, volver al chat previo, guardados, multimedia, fecha, llamada, búsqueda, información y más | Perfil, llamada cuando corresponde, búsqueda y menú; accesos secundarios en Mensajes | Nombres largos y ancho de 320 px |
| Compositor | Emoji, formato, micrófono, adjunto, silencio, programación y envío competían por el ancho | Emoji, texto, opciones y voz/envío según el borrador | Teclado abierto, dictado, borrador, carga y error |
| Envío avanzado | Controles poco distinguibles alrededor del campo | Menú «Escritura y envío» para adjuntos, formato, silencio y programación | Programación en chat permitido y secreto |
| Menú del chat | Cuadrícula con descripciones largas | Filas por categorías, accesos rápidos y regreso al índice | Submenú, Atrás, Escape y restauración de foco |
| Ajustes | Índice plano empezando por publicidad e idioma | Cuenta, buscador y grupos: experiencia, privacidad/dispositivo, Telegram y ayuda | Búsqueda interactiva y entrada/salida de categorías |
| Búsqueda de ajustes | No existía | Búsqueda por título y descripción, varias palabras, sin distinguir tildes | Traducciones completas y resultados vacíos |
| Llamadas | Registro alojado dentro de Ajustes | Destino principal conectado al mismo registro real | Cuenta vacía, paginación, perdidas y errores |
| Apps | Lenguaje de tarjeta promocional demasiado pesado para Android | Tipografía de sistema, tarjetas más claras y superficies consistentes | Apertura de Mini App, consentimiento y retorno |
| Fotos de cuenta | El componente multimedia tiene dimensiones distintas a las de un avatar | Contención explícita de la imagen y del estado pendiente en el círculo | Foto en caché, sin caché y fallida |
| Temas | Mucha personalización ya existente que no conviene perder | Tokens y temas existentes respetados, incluidos temas de chat | Tema claro/oscuro/personalizado con contraste |
| Tablet y barra lateral | Las secciones móviles y la barra lateral no seguían el mismo índice | Los cuatro destinos también se muestran en una barra lateral Android | Tablet, multiventana y rotación |
| Áreas seguras | Espacios de navegación y teclado dependen de la envoltura nativa | Se usan los insets existentes y se oculta la navegación al conversar en teléfono | Gestos, tres botones y recortes de pantalla |

## Rendimiento: decisiones y deuda

### Aplicado

- Se conserva `VirtualChats`: el número de filas montadas depende de la ventana visible y su margen, no de la longitud completa de chats.
- La altura suministrada al virtualizador aumenta junto con el tamaño visual de las filas. Se conserva el cálculo para las fuentes grandes.
- Android omite la animación de entrada de `InboxPane`. Cambiar de carpeta no inicia una animación de toda la lista.
- Cabeceras, compositor, navegación, menús y fondo de diálogos Android no usan desenfoque de fondo.
- Se eliminan sombras y gradientes decorativos de las filas y burbujas Android. Los mensajes nuevos conservan su señal de borde.
- El carril de historias usa la instantánea existente, limita el trabajo a 20 entradas y no solicita historias ni descarga su contenido al montar. Las demás continúan accesibles por el perfil de cada chat.
- Ajustes filtra sus destinos localmente. La búsqueda no consulta Telegram ni monta los paneles internos de las categorías.
- Las secciones nuevas de navegación se conectan a las operaciones existentes. No se añaden sondeos de red ni temporizadores de refresco.
- Ajustes se carga al entrar en esa sección. El registro de llamadas también queda separado del paquete principal.

En dos builds locales consecutivos, antes y después de separar Ajustes dentro de este mismo rediseño, el JavaScript principal pasó de **1.151,19 kB a 1.007,66 kB**; comprimido con gzip, de **324,97 kB a 289,73 kB** (aproximadamente 10,8 % menos). El CSS inicial pasó de **45,16 kB a 39,94 kB gzip**. Es una medida del empaquetado de producción, no del tiempo de arranque de un teléfono. En el APK los recursos se sirven localmente.

Estas decisiones reducen efectos y trabajo adicional por diseño. No sustituyen un perfil de CPU, memoria, batería o frames.

### Deuda identificada

1. **Historial de mensajes.** El chat monta los mensajes cargados. Antes de virtualizarlo hay que medir y preservar anclas, lectura, multimedia que cambia de tamaño, saltos y selección. Es un cambio funcional separado.
2. **Arranque JavaScript.** El paquete principal sigue siendo grande incluso después de separar Ajustes y Llamadas. La división de otros paneles secundarios merece un trabajo específico. El build todavía advierte que `web-attachments` tiene importaciones estáticas y dinámicas; no se cuenta como una separación efectiva.
3. **Cascada CSS.** El diseño previo acumula muchos estilos compartidos. La capa Android está aislada por `data-platform`, pero no elimina esa deuda. Conviene migrar cada componente a sus estilos propietarios, comparando Web y Windows antes de borrar reglas.
4. **Pruebas con coordenadas de código.** Muchas pruebas fijan números de línea y algunos tamaños de archivo. Se actualizan sus referencias; un cambio de formato puede seguir romperlas. Conviene sustituir gradualmente esas comprobaciones por contratos y pruebas de interacción.
5. **Accesibilidad en dispositivo.** Los objetivos principales se dimensionan alrededor de 44 px y los destinos exponen `aria-current`. La equivalencia efectiva con dp, TalkBack, escalado y foco de WebView requiere la revisión real.
6. **Medios animados.** Se conservan las reglas existentes de stickers, GIF y emoji. Hay que medirlas con muchos medios visibles antes de añadir efectos decorativos nuevos.

## Diseño de interacción conservado

- Pulsar un chat abre la conversación. La pulsación contextual conserva su menú.
- Pulsar el título del chat abre el perfil. La llamada solo aparece cuando el puente y el tipo de conversación la permiten.
- Multimedia y fecha siguen usando `openGallery` y `openHistoryDate`. El nuevo acceso no crea otra implementación.
- Programar mantiene las condiciones de texto no vacío, permiso para enviar, ausencia de envío en curso y conversación no secreta.
- El menú de adjuntos conserva el permiso para enviar del chat.
- El formato utiliza el compositor enriquecido existente. No se introduce HTML como modelo del borrador.
- Guardados, archivo, creación, filtros, búsqueda, selección y confirmaciones de operaciones siguen conectados a sus manejadores previos.
- La interfaz Web y Windows siguen usando su navegación previa; el nuevo tratamiento visual se limita a Android.

## Validación y entrega

La revisión visual con sesión real se registra en `validation-android-redesign.md`, separando las comprobaciones realizadas de las pendientes. La validación automática incluye búsqueda de ajustes con tildes y varias palabras, conservación de categorías futuras, navegación y selección, cuenta de no leídos, filtrado/límite de historias y regresiones existentes del cliente.

Comprobaciones completadas:

- 7.121 pruebas en 330 archivos sobre el índice del commit y 13 pruebas específicas tras la última corrección de gestos. El detalle del aislamiento frente a la revisión concurrente del gateway está en `validation-android-redesign.md`.
- Comprobación de tipos en los 12 proyectos del workspace.
- `pnpm build`: interfaz móvil, Web, revisión de recursos públicos y paridad de operaciones.
- `:app:testDebugUnitTest`: 561 pruebas, sin fallos ni omisiones.
- `:app:lintDebug` y `:app:assembleDebug` completados.
- Comparación binaria de los 27 recursos de la interfaz con los empaquetados en el APK de revisión.

Artefacto: `artifacts/android/review/WRGram-android-redesign-preview.apk`. El JSON del mismo directorio registra versión, tamaño y SHA-256. No se incrementa la versión de distribución por una compilación de revisión.

Lista de aceptación para la prueba pendiente:

1. Bandeja con cuenta vacía y con cientos de chats; cambiar carpeta, buscar, archivar y regresar.
2. Conversación privada, bot, canal de lectura, grupo y foro; comprobar cabecera y menús.
3. Escribir y cancelar un borrador, alternar voz/envío, abrir adjuntos y formato sin enviar contenido real por accidente.
4. Abrir Ajustes, buscar «tamaño», «privacidad» y una consulta sin resultados; comprobar que cada categoría continúa accesible.
5. Abrir Llamadas y Apps, volver al chat y a Ajustes sin perder la cuenta.
6. Probar claro/oscuro, fuente grande, pantalla estrecha, tablet, giro, teclado y navegación de Android.
7. Recargar/recrear la actividad y volver desde segundo plano; comprobar estado real de conexión y recuperación.
8. Medir lista e historial con FrameMetrics/Perfetto, arranque frío/caliente, memoria y consumo con animaciones de medios.

Se conservan dos APK de revisión: debug (`cc.webrom.wrgram.dev`) y normal firmado (`cc.webrom.wrgram`). Este último permite actualizar el emulador conservando la sesión existente. No es una publicación en Google Play.
