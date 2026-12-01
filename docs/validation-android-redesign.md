# Rediseño Android: revisión con sesión real

Fecha: 30 de noviembre de 2026.

## Entorno y actualización

- Emulador existente `wrgram-test`, Android API 36, con los datos de la cuenta conservados.
- Variante normal `cc.webrom.wrgram`, versión 1.0.0-beta35, código 63.
- El primer APK debug se instaló correctamente, pero pertenece a `cc.webrom.wrgram.dev` y no comparte la sesión de la variante normal. Se mantuvo su pantalla de acceso inicial intacta.
- Se compiló una variante normal de revisión y se comparó su certificado SHA-256 con el APK instalado antes de actualizar. Coinciden. La instalación con `adb install -r` terminó correctamente.
- No se copiaron credenciales, bases de sesiones ni códigos de acceso entre aplicaciones.
- La variante normal recuperó la cuenta y cargó la lista de chats, avatares, Guardados y el registro de llamadas.

## Fallos reproducidos y correcciones

### Conflicto al desplazar la fila de pestañas

Arrastrar horizontalmente las pestañas para descubrir las que quedaban fuera del ancho también cambiaba el filtro seleccionado. El manejador de la bandeja recibía el mismo gesto que el contenedor desplazable.

Los contenedores horizontales de pestañas e historias identifican ahora que son propietarios del gesto. El cambio de carpeta por deslizamiento de la lista excluye estos contenedores y también los campos editables y menús.

### Tirador del panel sin acción

El tirador superior se mostraba en Android, pero arrastrarlo hacia abajo no cerraba el panel. Se reprodujo en el diálogo de una Mini App sin aceptar el lanzamiento ni compartir datos con ella.

Los diálogos conectados a la pila común reconocen ahora un arrastre descendente desde el tirador. Se exige un desplazamiento de al menos 72 px y predominio vertical. El cuerpo continúa desplazándose normalmente. Se ignoran los gestos cancelados, varios dedos, paneles ya desplazados y paneles que dejaron de estar arriba en la pila. La elegibilidad se comprueba durante el gesto para respetar un cambio de orientación con el diálogo abierto. Las condiciones de cierre de cada diálogo se conservan.

### Texto de ayuda después de borrar el borrador

Se escribió un carácter en Guardados, se comprobó que aparecía Enviar y se borró con Retroceso. El micrófono regresaba, pero el campo quedaba sin el texto de ayuda porque Android puede dejar un salto de línea vacío en el editor.

La condición visual de vacío utiliza ahora el texto sin espacios marginales. El texto del borrador y sus entidades no se modifican por esa comprobación. También se alinea la ayuda con el tamaño y el relleno del campo Android.

### Efectos de fondo residuales

El minificador retenía únicamente `-webkit-backdrop-filter:none` cuando esa variante se declaraba al final; Android WebView seguía aplicando el desenfoque sin prefijo. Se invirtió el orden y se añadió una compuerta sobre el CSS generado en `check-mobile-ui.mjs`. Se comprobó visualmente el fondo nítido del panel de Guardados. Los desenfoques de spoilers y contenidos protegidos se conservan.

### Menú estrecho y teléfono horizontal

Los tres accesos rápidos del menú del chat partían palabras al usar tarjetas de tres columnas. En Android se presentan ahora como filas. Al girar un teléfono, la división de dos paneles también dejaba una lista demasiado baja; la ventana horizontal de poca altura usa un solo panel de conversación y conserva el acceso Atrás.

## Cobertura observada

| Caso | Resultado observado |
| --- | --- |
| Instalación debug y normal firmada | Correctas; la normal conserva la sesión |
| Bandeja y avatares de cuenta real | Cargan; la lista virtualizada se desplaza |
| Ajustes | Índice, cuenta y categorías visibles |
| Buscador de Ajustes | La entrada de un carácter filtra las categorías; las consultas con tildes y varias palabras tienen pruebas automáticas |
| Llamadas | Carga el registro real y cambia al filtro de no contestadas |
| Apps | Tarjetas visibles; apertura del diálogo informativo y cierre con Atrás |
| Guardados | Carga el índice por origen y abre el historial mediante «Ver todos» |
| Compositor | Un borrador de un carácter alterna micrófono/envío; se borra sin enviar y reaparece la ayuda |
| Pestañas | Arrastrar la tira descubre pestañas sin cambiar filtro; deslizar sobre la lista sí cambia carpeta |
| Paneles | El tirador cierra Guardados y el menú de envío; el cuerpo conserva su desplazamiento |
| Galería | Las miniaturas de fotos y vídeos cargan desde el menú Mensajes |
| Stickers | Recientes y dos packs instalados cargan; el segundo reproduce animaciones |
| Desplazamiento de stickers | La cuadrícula se desplaza verticalmente y la tira de packs horizontalmente, sin enviar contenido |
| Selector de expresiones | Emojis y stickers abren; Atrás cierra primero el selector y conserva el chat |
| Reinicio | La cuenta vuelve a cargar después de reiniciar el emulador y actualizar el APK firmado |
| Navegación de Android | Gesto de Inicio y gesto lateral Atrás operativos |
| Rotación | El chat permanece abierto al girar a horizontal y volver a vertical; la bandeja horizontal usa todo el espacio disponible |
| Menú del chat | Los accesos rápidos son filas legibles, sin cortar palabras; el tirador cierra el panel |

La entrada mediante pegado de Windows no llegó al emulador; para comprobar el borrador se utilizó una tecla física. No se interpreta como un fallo del editor Android.

El servicio de control del equipo se interrumpió durante la prueba del buscador. Se recuperó mediante su reinicialización documentada. El emulador también se cerró durante la recompilación y se arrancó de nuevo conservando datos, con una asignación temporal de 2 GB de RAM.

## Validación automática y artefactos

- 7.121 pruebas en 330 archivos sobre una copia del índice preparado para el commit, aislada de la revisión FM del gateway que seguía en curso en el directorio compartido. Se conservaron sus cambios sin incluirlos en este lote.
- Tras añadir el caso de cambio de orientación con el diálogo abierto, pasaron las 13 pruebas específicas de navegación Android, gestos y ayuda del compositor.
- Comprobación de tipos del workspace y build de móvil/Web completados.
- 561 pruebas nativas y lint debug ya pasados en este lote; las correcciones posteriores son de la interfaz React/CSS.
- Ensamblado normal con R8 y ensamblado debug completados.
- Los 27 archivos de la interfaz se compararon byte a byte con ambos APK.
- APK normal para la sesión existente: `artifacts/android/review/WRGram-android-redesign-session.apk`.
- APK debug separado: `artifacts/android/review/WRGram-android-redesign-preview.apk`.
- Los JSON adyacentes contienen tamaño y SHA-256. Los artefactos de beta35 publicados anteriormente no se sobrescribieron.

Esta revisión no mide FPS, batería ni latencia de red. No incluye llamadas salientes, mensajes enviados, cambios de privacidad, publicación de historias o apertura autorizada de una Mini App. La pulsación prolongada quedó pendiente en este primer lote por la limitación del controlador de Windows; se completó con contactos sostenidos en el WebView y correcciones adicionales en [la validación de beta36](validation-android-gestures-beta36.md). Los casos de teléfono físico, TalkBack, otra densidad de pantalla y consumo prolongado requieren cobertura adicional.
