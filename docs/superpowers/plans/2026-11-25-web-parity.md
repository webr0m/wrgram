# Paridad web/Android: ampliación solicitada

El propietario pide cablear las integraciones de Android que faltan en web.
Esto autoriza desarrollo local, no un nuevo despliegue ni un nuevo commit.
No se prueban escrituras con una cuenta real sin autorización.

## Medición inicial

325 métodos invocados por la interfaz; 11 RPC implementados y siete respuestas
nulas del host. Quedan 307 invocados fuera del corte. Las funciones del
navegador y las rutas de sesión deben contarse aparte: no son RPC de Telegram.

## Orden y criterio de entrega

1. Chats, mensajes de texto enriquecido y perfiles: comandos validados,
   resultados adaptados al contrato de la interfaz, errores seguros,
   actualización del snapshot y pruebas sin cuenta real.
2. Medios: descarga autenticada y aislada por sesión, Range, carga,
   subida con límites y tokens opacos; cámara, grabación y exportación desde
   APIs del navegador, nunca rutas de disco del miniPC.
3. Carpetas, búsqueda global, guardados, contactos, privacidad y ajustes.
4. Grupos, foros, bots, encuestas, checklists y publicaciones programadas.
5. Historias, negocio, Premium, Stars, regalos y demás superficies;
   respetar permisos, confirmaciones y restricciones de cada función.
6. Integraciones de dispositivo: alternativa web real o limitación explícita.
   Firebase Android, Play, bloqueo biométrico del dispositivo y llamadas
   nativas no se declaran implementados por devolver `true` o `null`.

No exponer un RPC TDLib arbitrario ni aceptar nombres de funciones, rutas
locales o consultas de red del visitante. La salud y el inventario deben
coincidir con la lista real de métodos. Cada bloque debe conservar compatibilidad
con Android y Windows y superar tipos, pruebas y build público.

La paridad completa solo se considera terminada tras implementar y probar
todos los métodos aplicables, incluidos sus proyecciones y eventos. Un
inventario o una lista de nombres no constituye una integración.

## Primer bloque local, todavía no publicado

- 64 métodos RPC: los once iniciales más 53 integraciones, incluidas carga
  de imágenes, chats, mensajes, búsquedas, borradores, perfiles, contactos,
  sesiones, traducción y temporizadores de autodestrucción.
- Tres funciones propias del navegador: abrir enlaces mediante una acción
  explícita, copiar texto y guardar imágenes descargadas con la cookie.
  `connect` y `logout` siguen siendo rutas de sesión, no RPC.
- Corrección de contrato: ids de mensajes en texto numérico, fechas en
  segundos, formato UTF-16, respuesta citada, silencio y programación.
  Los borradores usan `draftMessageContentText` y `topic_id` de la versión
  TDLib instalada. No se ignoran temas de foro: los comandos que aún no
  soportan ese alcance se rechazan antes de escribir.
- Fotos y avatares: miniatura JPEG incrustada, variantes de tamaño,
  descarga por `media.load` y bytes por
  `/api/v1/telegram/media/:fileId`, siempre bajo sesión. El navegador no
  recibe rutas locales. Solo se sirven ids publicados para esa sesión y
  archivos dentro de su directorio privado `files`.
- Límite de 8 MB y cuatro descargas concurrentes por sesión; sin caché
  compartida, con `nosniff` y política de recurso del mismo origen.
  El contenido temporal y efímero no publica ni miniaturas ni imágenes.
- Las consultas nuevas se comprueban contra los nombres y campos de los
  tipos de TDLib instalados, además de las pruebas de comportamiento.
- Verificación visual local con una imagen del repositorio y una cuenta
  ficticia de solo lectura: dos previsualizaciones incrustadas y la imagen
  servida por HTTP cargaron con dimensiones naturales 320 × 320.
  No es una comprobación contra una cuenta Telegram real.

Inventario reproducible: `node scripts/check-web-parity.mjs` y su variante
`--json` listan pendientes. El build ejecuta esta comprobación.
La medición de invocaciones literales de este bloque —con 64 RPC— arrancaba con
325 nombres pedidos y dejaba **263 pendientes** tras separar RPC, navegador, rutas
de sesión y los siete `null` del host; las cifras de hoy están bajo «Ampliación».
La criba antigua, que solo resta RPC y host, indica 267: no cuenta las cuatro
llamadas literales cubiertas por navegador/sesión; la exportación de medios
se invoca mediante una variable y no entra en las 325 literales. Estas cifras son de llamadas literales,
no una promesa de paridad semántica completa.

Siguen pendientes, entre otros, adjuntos de salida, vídeo/audio, stickers,
carpetas, foros, historias, negocio, pagos/Stars/regalos y funciones nativas
que necesitan alternativa web. No se han ocultado devolviendo éxito.
Tampoco se ha desplegado este bloque ni hecho un nuevo commit.

## Ampliación hasta la ronda VIII

El corte 1 publicaba 64 RPC. `node scripts/check-web-parity.mjs` mide hoy
**354 RPC**, veintiséis funciones del navegador, dos rutas de sesión y cinco `null`
del host, con 13 invocaciones literales todavía fuera del puente y 14 nombres
que la interfaz declara sin brazos. Las rondas de esta tanda (CY, CZ, DA, DB,
DC, DD, DE, DF, DG, DH, DI, DJ, DK, DL, DM, DN, DO, DP, DQ, DR, DS, DT, DU, DV, DW, DX, DY, DZ, EA, EB, EC, ED, EE, EF, EG, EH, EI, EJ, EK, EL, EM, EN, EO, EP, EQ, ER, ES, ET, EU, EV, EW, EX, EY, EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros: el panel de historias compartido hablado en las
tres capas, los cuatro pasos de acceso, el panel de enlaces de invitación, la
agenda escribible con el correo de recuperación, unirse o salir de una comunidad,
el mensaje propio que todavía no está en Telegram, el feed de canales, las dos
vistas de un documento descargado, las cinco clases de contenido, las tres listas
del almacén con su reintento, la cola de descargas entera, los bots propios, la
nota de voz grabada en la pestaña, los temas de foro: las dos ventanas del hilo,
el envío que sale del que se está mirando y los tres botones que pedían su orden, la
ubicación en directo que empieza en el navegador del visitante, el selector de
expresiones que lista y envía desde la web y las cinco órdenes de Mini Apps que
por fin abren una pestaña, la puerta de edad que en el navegador exige la
declaración antes de dejar ver nada, el panel de aspecto, que ya no le pide nada a nadie,
las tres órdenes del número que cambian la cuenta sin sacarla de la sesión, el emoji
animado, que se toca en el navegador sobre la carta que la pantalla ya pintaba a medias,
y el caché de la cuenta, que por fin enseña su limpieza automática y barre el disco del
gateway en vez de responder una forma que nadie sabía leer, y la cartera de Stars, que deja
de ser un eco de TDLib: lee el historial, las suscripciones y los ingresos con las etiquetas
y el signo de Android, y escribe los tres cambios que faltaban, y WR IA, que habla con su
propio servicio desde la pestaña y ya no le pide el puente a Telegram, y la puerta de los complementos locales, que
cada capa guarda en su propio aparato: Android en sus preferencias y el navegador en su almacén, y el bloqueo de la
app, que en la web es una puerta propia con su código hash y su reloj de pestaña —nunca la credencial del aparato,
y la historia, que en el navegador se recorta en un lienzo y se publica en dos mitades con su diálogo de revisión por en medio,
y la voz de WR IA, que desde EE escucha mientras responde en vez de callarse hasta terminar, y el QR de acceso, que desde EF
se dibuja dentro del gateway y llega al navegador como píxeles, el «enviando» y el «sin confirmar»
del envío, que desde EG marca el cuello del gateway con las cinco frases de Android, y los avisos
del navegador, que desde EH firma el gateway con Web Push y enseña `sw.js` sin que el texto del
mensaje salga nunca del proceso, y lo que otras aplicaciones comparten, que desde EI entra por el
`share_target` de la manifest, se guarda en la bandeja IndexedDB del servicio y llega al gateway como
vales —nunca como rutas— antes de que el panel elija conversación, y los dos pasos de correo que faltaban
por el medio, que desde EJ hablan con TDLib y traen su máscara y su largo al navegador, y la búsqueda de
conversaciones, que desde EK pregunta a Telegram en los dos ámbitos del puente —público por título y
usuario, cuenta por el servidor o por la caché según haya conexión— en vez de recortar la lista ya servida,
y el texto formateado, que desde EL entra entero: las veinticuatro entidades del esquema de TDLib en lugar de
dieciocho, la url pelada con la dirección recortada del propio texto para que el enlace sea clicable y el
borrador reducido a las trece marcas que el gateway sabe volver a escribir, y la cita del mensaje
respondido, que desde EM viaja en las dos direcciones: `send.text` arma el `inputTextQuote` que
`ReplyQuote.java:23` mide contra el original —con las siete clases de `:51` y sus tres frases de
negativa— y la chapa de la respuesta sale con su texto, su autor y el chat del tema al que salta.
EN es la ronda que deja de copiar Android y empieza a adaptarlo. La agenda, que en el teléfono sale del
`ContentResolver` y en el navegador no tiene de dónde: entra por el `.vcf` que la persona exporta, y el número, el
corte a 64 y el techo de doscientas se vuelven a aplicar en `web-contacts.ts` porque lo que sube un visitante no se
puede validar solo en su aparato; la respuesta del brazo son ya las dos claves de `showPhonebookSelection:1829`, no el
arreglo crudo de identificadores. La Mini App del teclado, que `NativeBridge.java:1185` desvía a su brazo y el gateway
negaba, resuelve `getWebAppUrl` en el servidor y la pestaña la abre. Y cuatro puertas que en Android tienen actividad y
en la web no: el aviso de versión de Google Play —cortado por plataforma, no por puente, porque `native` vale `true`
también en la pestaña—, «Llamar», las notas personales del asistente y las cuentas múltiples.
EO devuelve a la web lo que en Android era el `Intent` del archivo: `media.open`. El teléfono mira que el
documento esté en disco, rechaza el APK y deja que el sistema elija la app (`NativeBridge.java:842`,
`openDownloadedMedia:5203-5212`); una pestaña no puede lanzar apps del sistema, así que lleva la misma URL
autenticada a su propia pestaña para que la lea el visor que la persona tenga puesto (`web-browser.ts:94`). El
orden es lo que hace honesto el botón: la pestaña se abre dentro del gesto, antes de la sonda `Range: bytes=0-0`,
porque después de un `fetch` el navegador ya no la considera nacida de él, y un `window.open` que devuelve `null`
es la única forma de enterarse del bloqueo para decirlo en vez de fingir que se abrió. El identificador se valida
entero antes de armar la ruta (`web-browser.ts:120`), la negativa llega con la frase en español del propio gateway
(`web-browser.ts:125`) y el APK se rechaza como en `:5209`. Las dos pantallas lo ofrecen con las palabras de su
aparato —«Abrir con…» y «Abrir en una pestaña» son la misma línea de `MediaView.tsx:214` y de
`DocumentViewer.tsx:69`—, y el host de Windows sigue fuera de las dos ramas porque no tiene con qué resolverlo
(`DocumentViewer.tsx:35`).
EP pinta las dos cifras de la fila del chat que la interfaz compartida ya sabía leer y el gateway nunca escribía:
el anillo de historias del avatar (`PeerProfile.tsx:86`) y el contador del menú «Solicitudes de ingreso (3)»
(`App.tsx:1017`). En Android salen de dos avisos que `TdSession` escucha —`UpdateChatActiveStories`
(`TdSession.java:389`), cuyo material recuerda en una caché (`:52`) porque no viene dentro del `chat`, y
`UpdateChatPendingJoinRequests` (`:419`), que sí vive dentro— y los escribe la chapa con `activeStories`
(`NativeSnapshot.java:91`) siempre, con cero incluido, y con `requests` (`:94`) solo si hay alguna. La web copia
la condición y no la forma: cachea el número que `activeStoryCount` (`TdSession.java:156`) calcula en vez del
`ChatActiveStories` entero, porque lo único que la pantalla pregunta es si hay anillo, y re-mapea solo la fila
tocada (`tdlib.ts:1276`) en lugar de re-emitar la bandeja entera; las solicitudes se fusionan en el `chat` con
`patchChat` (`tdlib.ts:1277`) y deja decidir a la proyección (`tdlib.ts:413`). El reset de la cuenta tira la caché
con el resto del estado (`TdSession.java:340`), para que el anillo de quien se va no se pinte en quien llega.
EQ hace que la cola de solicitudes de ingreso conteste con lo que la pantalla pide. Los dos brazos existían y
mentían: `chat.requests` devolvía el arreglo crudo —sin `total`, sin `next` y sin marcador—, leía `bio` como si fuera
un `Text` cuando el esquema de TDLib lo declara cadena, y nunca avisaba a Telegram de que había que mirar; el panel,
escrito desde la ronda BG, reventaba con su frase de carga. Ahora los dos delegan en `web-joinrequests.ts`, molde de
`JoinRequests.java`: la página de veinte (`:12`), la fila sin nombre con la nota recortada a 140 (`:23-28`), el
marcador opaco `usuario:fecha` (`:44`) y sus negaciones (`:47-63`). El orden es el del puente —tipo de chat, marcador
y permiso (`NativeBridge.java:3563-3573`), y después el nombre de cada persona pedido de uno en uno, como la
recursión de `joinResolve` (`:3593`)— porque `getChatJoinRequests` solo da identificadores. El marcador que se
emitió queda anotado en la sesión, así que uno de otro chat, de otra cuenta o inventado se niega con la frase del
puente en lugar de listar la cola a medias. Responder vuelve a comprobar el permiso antes de escribir (`:3624`) y, al
escribir, tira el marcador (`:3632`) y redibuja la fila (`:3633`) porque la insignia de `NativeSnapshot.java:94`
cambia con cada decisión. Lo que no baja al gateway es el `AlertDialog` de `:3625-3636`: confirmar es cosa del aparato
que pregunta, y en la web lo pone el modal de `App.tsx:230` con las dos frases del puente carácter a carácter, y
«Cancelar» sigue sin mandar nada a Telegram.
ER hace que los dos avisos que cierran un envío propio dejen de caer en el `default` del despacho. `sendMessage`
devuelve el mensaje con su identificador provisional y su `sending_state` pendiente; Telegram confirma después con
`updateMessageSendSucceeded`, que trae la fila buena con otro número y el `old_message_id` del borrador
(`TdSession.java:471-475`), y lo desmiente con `updateMessageSendFailed` (`:476-481`). Sin oírlos, la ventana se
quedaba con el borrador y la fila confirmada no aparecía hasta recargar el historial, y un rechazo de Telegram se
pintaba como un mensaje entregado. La llave viaja en un campo nuevo del aviso, `replaces`, en los dos contratos
(`live.ts:41`, `web-protocol.ts:57`), en el adaptador de la pestaña (`tdlibApi.ts:176`) y en el store
(`store.ts:131-132`), que retira la fila antigua antes de mezclar la buena; el gateway hace lo mismo en su sombra
(`tdlib.ts:1060`) para que el fotograma `state` coincida con lo que el navegador va a recibir, que en la pestaña
publicada es además lo único que entra: su puente deja pasar `state` y `auth` y nada más (`httpPort.ts:148-149`), así
que la frase del fracaso se anota también en `notice` (`tdlib.ts:1337`) —el campo que `App.tsx:513` convierte en
aviso. No es un `deleted`:
por ahí el store anotaría un tombstone y la bandeja gritaría «Mensaje eliminado.» por un mensaje que acaba de
llegar. Y el fracaso trae además la frase de Android carácter a carácter (`tdlib.ts:117`, `:1335`), porque el texto
pudo salir de la cuenta. Lo que conscientemente no se oye es `updateMessageIsPinned`: Android redibuja su ventana,
pero la fila web no proyecta fijado —el ancla se pide por su propia llamada `chat.pinned`—, así que no hay nada que
redibujar y fingir el caso sería una bandera sin dueño.

V no sube ningún método: los seis de `chat.boost.*` ya estaban declarados. Baja al gateway la proyección con la
que Android serializa los impulsos (`BoostsPolicy.java:42-138`) y la cambia por el JSON crudo de TDLib que la sesión
devolvía, que venía en `snake_case` y con otras claves: la pestaña «Tus espacios» reventaba en el primer render porque
pedía `value.items` y recibía un array, y los espacios libres los calcula la política —TDLib no manda ninguna clave de
disponibilidad—, así que `available` era una invención del adaptador. El brazo de escritura además mandaba el id de la
pantalla donde `NativeBridge.boostChat:4444-4448` resuelve el chat y corta si no es supergrupo, de modo que un impulso
podía caer en otra conversación.

VI tampoco sube ningún método: cierra la fuga de la lista blanca por la que el navegador pedía archivos que el gateway
no conocía. `/media/:id` solo sirve el id que una proyección dio de alta, y la web lo hacía en cuatro sitios donde el
puente lo hace en treinta (`NativeMediaStore.java:56`), así que el censo del 28 de noviembre sobre el registro del
miniPC rebotó **2.455** peticiones con 404 contra 18 servidas, con **254** de los **272** identificadores pedidos que
nunca llegaron a servirse. El arreglo no reparte `remember()` entre las proyecciones: va al borde por donde sale la
respuesta —`session.publishMedia` en `routes.ts:383` y `stateSnapshot` en `tdlib.ts:652`—, que camina el valor ya
proyectado (`web-images.ts:96-109`), da de alta cada nodo con forma de multimedia y deja fuera lo que no la cumple.

VII tampoco sube ningún método: cierra las dos deudas que la VI dejó medidas. La primera es el criterio del desalojo.
El techo ya era el del puente —4.000 identificadores—, pero no la política: `NativeMediaStore.known` es un
`LinkedHashMap<>(32,.75f,true)` (`NativeMediaStore.java:32`), de **orden de acceso**, así que su `known.put` de un id
repetido (`:57`) y los dos `known.get` del camino de servicio (`:94`, `:117`) pasan la entrada al final de la cola y el
corte de `:58` deja ir la menos usada; `WebImageStore.allowed` era un `Set` que desalojaba por orden de alta y ninguna
lectura lo reordenaba: medido sobre el almacén, noventa frames con su página de noventa ids cortaban 140 veces 70
archivos que seguían en pantalla. Se copia el comportamiento del mapa, no su tipo: `touch` (`web-images.ts:346-350`) mueve el id y lo llama el alta repetida
(`:69`) más las tres guardas del servicio —`read` (`:157`), `prepare` (`:194`) y `onDisk` (`:292`)—, mientras las siete
`allowed.has` que quedan siguen siendo `contains`/`keySet`, porque mirar una lista no es usar un archivo. La segunda
deuda era la tercera salida sin borde: el flujo vivo. `handleNewMessage` (`tdlib.ts:1637`) y `handleEdited` (`:1651`)
anuncian `{ type:'message', message, chat }` montados con `mapTdMessage`/`mapTdChat`, y el fotograma que viaja con el
aviso sale de `store.project()` (`web-store.ts:444-473`), que solo trae la lista activa y la ventana del chat activo:
lo anunciado de un chat que no se está mirando llegaba a la pestaña sin pasar por ninguna de las dos puertas, y el
censo del log completo lo mostraba con su firma —718 peticiones posteriores al borde, 560 con 404 y **0** transiciones
por identificador, cada id nacía con su destino escrito—. El arreglo va al único sitio por donde ya salía todo: la
`send` del SSE (`routes.ts:413`) registra el payload, salvo el `type:'state'`, que caminó su árbol al construirse en
`stateSnapshot` (`tdlib.ts:652`) y volver a recorrerlo pondría siempre los ids del fotograma al final de la cola, que
es justo lo que hay que evitar cuando la ventana se llena.

VIII tampoco sube ningún método, y esta vez no sube ni una línea de recorrido: mide la deuda que la VII dejó escrita y
la encuentra inalcanzable. El techo de `TREE_NODES` (`web-images.ts:39`) corta el DFS del borde a 20.000 nodos y avisa
poco —lo que no cabe simplemente no se registra y vale un 404—, así que lo que había que saber era cuántos nodos camina de
verdad el fotograma más grande. Medido con las proyecciones de verdad (`mapTdChat`/`mapTdMessage` dentro de
`WebChatStore`, `project()` y su espejo sin techo en `rondaVIII.test.ts`): tres nodos por fila de chat, cuatro por
mensaje, nueve de estado base. Mil chats con la ventana de trescientos mensajes llena —el doble de lo que una lista
carga— caminan **4.282** nodos con **1.187** multimedia, la quinta parte del techo, y el borde los registra todos.
Habrían hecho falta **6.263** filas, doce veces el `MAX = 500` de `tdlib.ts:1783`, para que el corte decidiera algo. La
frase que la VI dejó en el comentario («una página de 200 chats … ronda los tres millar») no era cierta ni por asomo:
doscientas filas son seiscientos nodos. El comentario dice ahora la medida. Lo que sí desborda es la otra puerta, los
**4.000** de `allowed` que VII heredó del puente: a mil chats el fotograma trae 4.338 identificadores y caen 338, todos
de la ventana de mensajes y ninguno de la lista, porque el recorrido camina las claves al revés de su orden y los arrays
de atrás adelante —la cola de lo último que se ve abre la lista de desalojo—. No se invierte: con el desalojo por uso de
VII ese desempate solo condena ids que nadie pidió, y la prueba lo comprueba (cuarenta vueltas al mismo fotograma no
mueven la cabecera; un `read` de ese id, sí). A quinientas filas, el tope real, el fotograma cabe entero: 2.338 de 4.000.

ES sube a la fila del chat la identidad con la que Telegram deja escribir y baja al fotograma la lectura de un tema que otro dispositivo ya leyó. Android saca el chip del `messageSenderId` que guarda su fila (`NativeSnapshot.java:119`) y lo pinta en una barra que la pestaña publicada ya tiene escrita (`App.tsx:1281`); `mapTdChat` no proyectaba ninguna de las tres claves, así que en un foro anónimo el chip no aparecía nunca aunque el mismo `chat.message_sender_id` sí se lee para abrir el panel de identidades (`web-operations.ts:2278`). El nombre no viaja en el aviso —Android lo resuelve contra su cache de usuarios y pide el perfil si falta (`TdSession.java:1310-1316`)—, así que lo resuelve la sesión web por su cuenta (`tdlib.ts:318`, `:1629`) con las tres respuestas del puente, y el brazo del aviso (`:1304`) re-taíza la fila cuando el perfil llega: fusionar un campo no basta aquí porque la web reconstruye cada fila desde el `chat` de TDLib en cada fotograma. `updateForumTopic` (`:1267`) hace en `WebChatStore.topicRead` (`web-store.ts:174-189`) lo que `TdSession.java:406-410` en su historial del tema: subir la frontera, callar el contador al alcanzar el último mensaje y quitar el divisor solo cuando se cruzó. Se quedan sin oír, con motivo, los brazos que en la web no tienen fila donde vivir: `is_pinned` del tema (la fila del tema no proyecta fijado), el temporal de `:393-396` (`chat.autoDelete` vuelve a `getChat` en cada apertura, `web-operations.ts:1350-1351`), el fondo de `:318` (la piel de la pestaña es CSS del navegador) y las cifras de cola de `:314-316` (un disco del aparato; lo que la pantalla pidió ya llega por `updateFileDownloads`).

ET baja al fotograma las siete claves con las que Android decora a quien escribe. `NativeSnapshot.java:148-151` pone `senderPremium`/`senderEmojiStatus` en la fila del mensaje y `:226` su `senderPhoto` —el avatar que `TdSession.senderPhoto:1318` saca del `profilePhoto.small` de la persona o del `photo.small` del canal—; `:104` y `:113` ponen `premium`/`emojiStatus` en la fila del chat privado y del secreto, y `:27-28` llevan el de la propia cuenta al fotograma entero. Las siete se leían en la pestaña publicada desde siempre (`contract.ts:6`, `:30`, `:84`, `:171`; `App.tsx:1270`, `:1276`; `PremiumMark.tsx:36`), de modo que `PremiumMark`, que se apaga con `if (!premium) return null` (`:26`), no tenía ninguna forma de encenderse. `emojiStatusMark` (`tdlib.ts:92`) copia las cuatro respuestas de `emojiStatus:51-58` —Premium, caducidad contra el reloj de la sesión, emoji propio y modelo del regalo mejorado— y todo lo demás sale ausente, como en Android; la fila temporal no recibe ninguna de las tres, igual que dentro del `if(!temporary)` de `:226`. Lo que no se copió es la manera de renovarlas: Android reconstruye el fotograma entero y por eso `TdSession.java:364` emite bandeja e historial con cada persona, mientras que aquí `updateUser` (`tdlib.ts:1358`) cachea al usuario, re-mapea los chats privados y secretos que la miran y re-pinta en `WebChatStore.paintSender` (`web-store.ts:377-401`) las tres claves de las filas ya proyectadas —a `null` para retirarlas cuando el Premium se apaga—, y calla si ninguna fila la nombraba. Tampoco vinieron el techo de 2000 perfiles (`:363`) ni su lista de reintentos `unknownUsers` (`:362`): la memoria de esta sesión muere con la sesión, y preguntar a Telegram desde el mapeo de una fila convertiría cada fotograma en una llamada. `updateUserEmojiStatus`, que Android tampoco oye, sigue sin brazo: el reloj que apaga la chapa ya vive en `PremiumMark.tsx:15-23`.

EU sube a la bandeja de programados las cuatro claves del horario que la pestaña ya sabía leer, y las tres escrituras que había debajo se convierten en la de Android. `NativeSnapshot.java:159-164` decora la fila con `scheduledAt` y, si el mensaje es recurrente, con `scheduledRepeat`/`repeatPeriod`, o con `scheduledOnline` cuando espera a que el destinatario se conecte; `contract.ts:171`, `:241` las declaran y `App.tsx:865` las lee desde el primer día —la fecha, la etiqueta de «Recurrente · cambia su hora en Telegram» y los dos botones que la recurrencia esconde—. El gateway no proyectaba ninguna, así que la bandeja web decía «Sin fecha» en todas sus filas y nunca escondía los botones: ofrecía reprogramar justo lo que Telegram no deja reprogramar. `mapTdMessage` (`tdlib.ts:330-332`) copia las tres ramas del `schedulingState`, con la misma guarda temporal que `:158` pone a las demás decoraciones de la fila. De las escrituras, la de la hora borraba y reenviaba —`deleteMessages` con `revoke:false` seguido de `forwardMessages`, que deja el mensaje perdido si el reenvío falla—, las tres leían `params.ids` o `params.id` cuando la pantalla manda `messageId` (`App.tsx:862-864`), y «enviar ya» programaba la copia para cuando el otro se conectara. Android no hace nada de eso: `withScheduledMessage` (`NativeBridge.java:227-239`) vuelve a leer la bandeja, comprueba la conversación antes del viaje (`:228`) y después (`:230`), corta los recurrentes (`:212-215`) y la ventana de 367 días antes de pedir nada (`:208-210`), y escribe un único `EditMessageSchedulingState` (`:219`) sobre la fila que ya está programada, con el estado nulo para enviar ya. `scheduledRow` (`web-operations.ts:481-491`) es esa cadena con sus cuatro frases letra por letra, y los brazos (`:1951-1989`) dejan de borrar para cambiar una hora. Lo que no se copió es el motivo por el que el host de Windows sí reconstruye: `DesktopScheduled.KeepsContent` se niega a una fila con lista de tareas porque tendría que volver a mandarla, y `editMessageSchedulingState` no vuelve a mandar nada, así que en la web esa fila sí se reprograma. El andamio del diseño (`preview.ts:777-815`, con sus cuatro rutas en `:2570-2573`) modela la rama web sobre las tres filas del chat de arranque —normal, recurrente y con lista de tareas— y su diferencia con el host, que es suya: «cuando se conecte» aquí se acepta porque Android lo escribe (`NativeBridge.java:218`) y en Windows se niega.

EV sube a la fila del chat la marca de agenda que la pestaña ya sabía leer. `NativeSnapshot.java:104` escribe `isContact` en todo chat privado —`privateUser!=null&&privateUser.isContact`, con `false` cuando el perfil aún no está cacheado—; `contract.ts:30` la declaraba y la pantalla la lee en dos sitios: `PeerProfile.tsx:99` cambia con ella la etiqueta y el argumento del botón (`changeContact(chat,!!chat.isContact)`) y `App.tsx:1285` decide también su confirmación. Como `mapTdChat` no la escribía jamás, en la pestaña publicada toda persona estaba fuera de la agenda: el botón ofrecía añadir siempre y el brazo, que sí mira a Telegram (`web-operations.ts:1408-1409`, como `NativeBridge.java:1883`), respondía `false` porque la persona ya lo estaba. A diferencia de la chapa de Premium, que se apaga sin dato (`PremiumMark.tsx:26`), aquí la ausencia vale una afirmación falsa, así que la clave tiene que viajar. La proyección es media línea en el bloque `web:` de la fila (`tdlib.ts:464`), declarada en `web-state.ts:27` y desplegada por `chatRow` en `:231`, con la persona salida del cache (`:373`) y ninguna lectura nueva. Dos guardas vienen del puente, no de la comodidad: la marca cuelga del `chatTypePrivate` exacto (`:370` lee `type._`) y no del `isPrivate` de `:375`, que cuenta también el secreto cuyo bloque (`:110-113`) solo decora con la chapa, y `is_mutual_contact` sigue sin viajar porque `:104` no lo nombra aunque `SafetySignals.java:86` lo use para su nota. El aviso tampoco es nuevo: el `updateUser` de ET cachea a la persona (`tdlib.ts:1368`) y re-mapea los chats privados y secretos que la miran (`:1379`), que es lo que pinta la marca sola después de escribir, mientras el remiendo local de `App.tsx:771` cubre el intervalo hasta ese fotograma.

EW baja a la fila del mensaje la ficha de formato que la pantalla ya sabía montar. `NativeSnapshot.java:256-374` proyecta el `MessageRichMessage` de TDLib en dos formas —la ficha de bloques de página y el aplanado del árbol `RichText`, con sus **23** envoltorios entre `:305` y `:349`—, `RichMessages.java:9-104` hace la misma carrera más corta para la línea de la lista y `TdSession.java:1393` la consume con su frase de reserva, «Mensaje con formato de Telegram». Del lado del navegador todo estaba escrito menos el dato: `RichMessage.tsx`, **84** renglones con **28** casos, ya se montaba en `MessageContent.tsx:152` (`message.rich?<RichMessage …/>:…`) y su forma vivía en `contract.ts:145-147`, pero el andamio nunca modeló una fila rica (`grep -c "rich:" apps/mobile-ui/src/preview.ts` → **0**) y `mapTdMessage` no escribía la clave; peor aún en la lista de chats, donde `messageRichMessage` caía en el `default` de `extractContent` y anunciaba «Contenido no compatible todavía.», la frase de derrota justa para el contenido más rico que Telegram sabe hacer. El módulo nuevo, `apps/api/src/telegram/web-rich.ts`, espeja los dos archivos del puente —`richText` en `:88` con su tabla de marcas, `richMessage` en `:248` con los **35** tipos que el puente conoce, `richSummary` en `:303` con su techo de **400** caracteres y su tope de ocho niveles—; la fila lo lleva en `tdlib.ts:332` y `:345`, la clave se declara en `web-state.ts:129` con sus siete formas debajo (`:291-313`) y `messageRow` (`:235`) la despliega sin que haya que tocar el puente. Se adapta, no se copia, en tres sitios: los recortes del puente, que aquí pasan por el `recorta`/`limit` de `web-text.ts` y salen con su punto suspensivo —**2.049** la dirección de un enlace, **2.003** la fórmula, **240** el título de un artículo relacionado—, el orden de las marcas anidadas, que es de dentro afuera como `:318-327` porque los desplazamientos con que la pantalla pinta solo cuadran así, y los medios de los bloques, que salen por `messageMedia`/`photoMedia` con su identificador por el canal de imágenes de siempre en vez de bajar el píxel dentro de la ficha. Fuera quedan lo que Android también deja: la mitad vieja del `richTextDiff` (`:350-374`), el icono y el ancla sin texto, y `pageBlockPoll`, que aquí se anuncia `unsupported` igual que allá. Ningún renglón de `RichMessage.tsx` cambió: fue el contrato compartido el que se escribió a su forma.

EX baja a la fila del chat la línea con la que Android nombra sus **83** mensajes de sistema. `ServiceMessages.java:26` los enumera, `:47-137` les pone frase y `:34-45` arma la pastilla de ocho claves; `NativeSnapshot.java:483` manda esa frase sobre los demás contenidos y `:165` baja el objeto aparte. La pastilla del navegador existía desde hacía rondas —`ServiceMessage.tsx`, **21** renglones con **23** iconos, montada en `App.tsx:1276`, y su forma declarada en `contract.ts:160-161`—, pero el gateway nunca proyectó la clave: el paraguas `SERVICE_CONTENT` de `tdlib.ts:134` nombraba **38** de los **83** como «Mensaje de servicio de Telegram.» —sin decir quién hizo qué— y dejaba caer los otros **45** en «Contenido no compatible todavía.», así que un cambio de título, un sorteo o una transferencia de TON llegaban sin nombre y los temas de foro, los regalos mejorados, las listas de tareas y las llamadas en grupo no llegaban con ninguno. El módulo nuevo, `apps/api/src/telegram/web-service.ts` (**421** renglones), espeja el archivo del puente: `SERVICE_TYPES` en `:25-44` con los **83** descriptores en el mismo orden, `info` en `:103-371` con sus ramas y sus cinco formateadores (`duracion` `:72`, `fecha` `:83`, `gramos` `:92`, `dinero` `:93`, `participants` `:379`), `serviceText` `:389`, `serviceInfo` `:399` y `serviceCaption` `:418` para el paraguas. La fila lo lleva en `tdlib.ts:332` y `:345`, la previsualización de la lista en `:408`, y la clave se declara en `web-state.ts:129` con su forma en `:323`, de modo que `messageRow` (`:235`) la despliega sin tocar el puente. Se adapta, no se copia, en tres sitios: el `instanceof` de Java, que aquí no existe, se vuelve `c._ === 'messageChatAddMembers'` sobre el constructor camelCase que TDLib devuelve con sus campos snake_case; el `TdSession` que Android pasa al formateador para resolver nombres se vuelve el resolver `ServiceNames` (`:47`), alimentado por `chatSenderName` (`tdlib.ts:1695`) desde las siete llamadas de `mapTdMessage`, o sea la cache de la sesión y ninguna lectura nueva a Telegram; y el `session.selfId` entra como el `accountId` que la fila ya recibía (`:106`), con la misma caída que `actor:145` cuando no hay quien resuelva: «Alguien». Fuera queda lo que Android también deja: la foto del chat sale por las dos ramas que traen `ChatPhoto` (`:167`, `:230`) con el nombre de descarga de siempre y no bajando el píxel en la pastilla, los **700** caracteres del recorte (`:38`) los sufre solo la pastilla porque `:145` escribe el caption entero, y los cinco brazos que el catálogo viejo tenía para la llamada y los cuatro caducados siguen en su renglón (`:186-190`) —pisados por la frase larga en la fila y en la lista— porque borrarlos movería las agujas de las rondas que los midieron.

EY baja a la fila del chat la línea con la que Android nombra los contenidos que no tienen pie de foto. `MessageExtras.summary:14-35` escribe diez —ubicación, ubicación en vivo, lugar, contacto, emoji animado, dado, dado con apuesta, juego, historia y contenido ilegible—, `NativeSnapshot.caption:487` añade el regalo y `TdSession.text:1406` la factura. El catálogo del gateway, leído del archivo desplegado en la ronda EX, conocía seis con frases que el teléfono no escribe —«Ubicación compartida.», «Lugar compartido.», «Contacto compartido.», «Dado o animación de Telegram.», «Juego de Telegram.», «Factura de Telegram.»— y dejaba caer los otros seis —`messageStory`, `messageLiveLocation`, `messageAnimatedEmoji`, `messageStakeDice`, `messageGift`, `messagePaidMedia`— en «Contenido no compatible todavía.», teniendo la tarjeta de la pantalla escrita desde la ronda CX: una historia compartida, un dado con apuesta o un regalo llegaban a la lista de chats sin nombre. El módulo nuevo, `apps/api/src/telegram/web-summary.ts` (**60** renglones), espeja las tres comas del puente: `summaryLine` en `:40-60` con sus doce brazos letra por letra, `contactName` en `:28-31` con las dos cadenas del `Contact` de `:137-140`, `texto` en `:16-19` con el techo de **2.048** de `text:136` y `resultado` en `:22-25` con el «En curso» de `result:135`. El catálogo los llama desde `tdlib.ts:170-172`, `:183-185` y `:191`, y ningún `case` viejo se borró: los seis que tenían frase cambiaron su frase, los seis que caían al `default` ganaron su caso y la multimedia de pago sigue por `shown`, que es como `formatted:510` la lista.

Por el camino se arregló un defecto que estaba por encima de la ronda. `shown` leía el pie como `caption.text.text`, pero en el JSON de TDLib `FormattedText.text` (`TdApi.java:26433`) es la cadena pelada, así que ninguna foto, vídeo, GIF, audio o documento con pie enseñaba nunca su pie en la fila ni en la previsualización: salía «Foto», «Vídeo», «GIF» o «Audio» con el texto encima escribiéndose a sí mismo al otro lado del puente (`TdSession.java:1386-1389`). `named` (`:149`) y `adCaption` (`web-sponsor.ts:35`) tenían la misma coma anidada. Las tres leen ahora la forma de TDLib primero y la anidada después, que es la que traían los bocetos de la ronda DG y la que `rondaDG.test.ts:311` seguía midiendo; con `named` abierto al pie, el documento recupera el orden del puente, donde `formatted:508` entrega el pie antes de que `text:1388` mire el nombre del archivo, y el regalo conserva su palabra plana porque `caption:487` lo corta antes de bajar a `text:1392`.

Se adapta, no se copia, en tres sitios: el descriptor, que se lee en el `_` camelCase con los campos en snake_case (`via_mention`, `first_name`) porque el puente prueba clases de Java; la reserva, que sigue siendo la suya —lo que ninguno de los dos nombra se disculpa con «Contenido no compatible todavía.» (`:154`), no con la frase del teléfono—, y `summaryLine` lleva «Contenido del mensaje no disponible» (`:1408`) como valor por defecto de su firma sin que ningún caso del catálogo lo alcance; y el sticker, que en Android no pasa por `formatted` (`:1391`), así que su emoji se sigue leyendo aunque traiga pie. Fuera quedan lo que el puente también deja: `MessageExtras.summary:34` devuelve `null` para lo que no nombra y `text:1401-1402` baja entonces al pie, carrera que aquí hace el `switch` por tipo; la tarjeta de `MessageExtras.card:37-88`, que cubre esos mismos diez brazos y está escrita en la web desde la ronda CX, no se toca; y el relleno de `NativeSnapshot:115-118` —previsualización «Mensaje» cuando el caption sale vacío— no baja porque la web nunca devuelve una línea vacía: un texto sin texto se dice «Mensaje vacío.» (`:158`) desde antes de esta ronda.

EZ sube al gateway el hilo de comentarios de un post de canal, que era la única fila del puente sin ninguna de sus dos mitades. `MessageThread.badge:18-26` saca el contador del `interactionInfo` que la sesión ya tiene —el comentario de su propio javadoc: «projecting history must never ask Telegram for anything»— y `NativeSnapshot.java:230` lo baja a la fila dentro de `if(!temporary)`; `App.tsx:1162` lo convierte en entrada de menú y `:1276` en la pastilla «N comentarios». En la web la clave no existía: `packages/telegram/src/web-state.ts` no declaraba `thread` en su `WebMessage` y `tdlib.ts` no la escribía, así que la pastilla solo salía en el índice simulado de `preview.ts:3201-3202`. Y cuando alguien llegaba a abrir el modal por ese índice, `CommentThread.tsx:34` manda `{id, messageId, before}` —los tres nombres que lee `NativeBridge.threadLoad:3532`— mientras el brazo web pedía `params.thread` y `params.from` y devolvía `{messages, next:número}` sin `chatId`, que es lo único que `:36` exige para dar la página por buena: el hilo se rechazaba a sí mismo en cada intento.

El módulo nuevo, `apps/api/src/telegram/web-thread.ts` (**74** renglones), espeja las tres piezas de `MessageThread.java` y el par de llamadas del puente: `threadBadge` en `:34-39` con su `Math.max(0, …)` y su `canOpen` solo cuando el contador pasa de cero, `threadSummary` en `:42-46` con los dos ides en texto —`chat id passes 2^53`— y los contadores sujetos, `threadCursor` en `:49-53` con el identificador más antiguo que corta la paginación cuando la página deja de retroceder, y `threadLoad` en `:63-74`, que pide `getMessageThread` para que Telegram diga el chat de discusión y después `getMessageThreadHistory` con sus cinco argumentos y el límite de **40** de `:3550`, y devuelve la misma forma que `a.ok(head.put("messages",…).put("next",…))` de `:3556`. Las tres frases del puente viajan letra por letra: `THREAD_NO_ROOT` (`:14`), `THREAD_NO_HEAD` (`:16`) y `THREAD_FAILED` (`:18`), esta última ciñendo el `try` de `:3552-3557`, que envuelve la proyección de cada fila y no la llamada. `NativeSnapshot.java:230` se reproduce en `tdlib.ts:314` y `:345`, la clave se declara en `web-state.ts:129` y el brazo de `web-operations.ts:2201-2207` lee el panel abierto con `panelChat`, como `BridgePolicy.id(p,"id")`, en lugar de la conversación activa.

Se adapta, no se copia, en dos sitios. El puente sujeta en cinco campos de sesión —`threadOwner`, `threadRootChat`, `threadRootId`, `threadNext`, `threadSummary` de `:3535` y `:3551`— el único hilo que Android puede tener abierto, y corta la página con «Vuelve a abrir los comentarios para continuar.» si algo cambió; el gateway no tiene esa ventana única, dos pestañas pueden leer hilos distintos a la vez, así que la cabecera se vuelve a pedir en cada página y del candado no queda ni el campo ni la frase: `rondaEZ` lo comprueba leyendo el cuerpo de `threadLoad`. Y `next` sale booleano (`threadCursor(…) !== 0`), que es lo que `CommentThread.tsx:39` compara con `true`, no el identificador de cursor que el brazo web devolvía antes.

FA baja al gateway la chapa de procedencia de un reenvío, la segunda de las claves que EZ dejó pendientes. `ForwardOrigin.java` —**58** renglones— proyecta el `MessageForwardInfo` de `TdApi.java:54067` en cuatro ramas (`project:18-45`), y su interfaz `Names:11-14` solo pide dos nombres porque los nombres «come from the local cache»: «projecting a bubble must never make a new request to Telegram» (`:6-9`). `NativeSnapshot.java:228` escribe la clave dentro de `if(!temporary&&message.forwardInfo!=null)` y `forwardNames:133-142` resuelve la persona y el chat contra su `session`. Del lado web los dos extremos estaban escritos desde hacía rondas —`contract.ts:174` declara las siete claves y `:178` las cuelga de `Message`, `App.tsx:102-107` arma la chapa y `:1276` la monta, `messageProvenance.ts:9-13` decide cuándo se navega y `:15-19` la nombra, `preview.ts:457` la modelaba— y el medio no existía: `tdlib.ts` no leía `forward_info` y `web-state.ts` no declaraba la clave, así que la chapa pintaba solo en la maqueta.

El módulo nuevo, `apps/api/src/telegram/web-forward.ts` (**97** renglones), espeja las dos piezas del puente: `forwardOrigin:50-77` recorre las cuatro ramas con sus cuatro reservas letra por letra, corta el nombre en **120** y la firma en **80** (`text:51-53` y `signature:47-49`), y `forwardNames:85-97` lee los dos mapas de la sesión igual que `:136` y `:140`. La fila la lleva `tdlib.ts:314` dentro del mismo `temporal ? undefined : …` que EZ puso para `thread`, la emite `:345` y `web-state.ts:129` la declara.

Se adapta, no se copia, en tres sitios. Android resuelve los nombres desde dentro del proyectador contra su sesión, y aquí `mapTdMessage` es una función pura sin acceso a ella: el resolvedor llega como clausura que construye quien tiene los mapas (`forwardNames(this.users, this.chats)` en las siete llamadas), de modo que el módulo entero queda sin una sola red —`rondaFA` lo comprueba buscando `invoke(`, `await `, `fetch(` y `sendRequest` en sus **97** renglones—. Los `long` del puente son texto en la web porque `messageProvenance.ts:10` compara con `'0'` y un id de canal no cabe en un `int`. Y la chapa no inventa nombres: si el cache no los tiene cae en la reserva del puente, porque decir de dónde vino un reenvío que Telegram no nombraría sería peor que decirlo a medias.

FB baja al gateway la tarjeta del eslabón, la tercera de las claves que EZ dejó pendientes. `NativeSnapshot.java:227`
escribe `preview` dentro de su `if(!temporary)`: título recortado en **240**, resumen en **700** —los dos con el punto
suspensivo de `NativeSnapshot.java:552`—, sitio tal cual y la foto que arma `NativeSnapshot.java:462-467`, que primero
mira las tallas de `article.photo`, `photo.photo` y `embeddedVideoPlayer.thumbnail` y si no hay ninguna recurre al
`thumbnail` del vídeo, la animación, el documento o la portada del álbum. La misma línea cierra su rama de foto con
`if(restricted){protect(image);image.put("exportable",false);}`, y `restricted` —`NativeSnapshot.java:167`— es el
contenido protegido del chat. La pantalla ya estaba montada: `contract.ts:84` declara la forma con sus cuatro claves y
`MessageContent.tsx:152` pinta el `<section className="link-preview">` con su botón de enlace externo, pero el gateway
no escribía la clave nunca, así que la tarjeta solo existía en el índice simulado.

El módulo nuevo, `apps/api/src/telegram/web-preview.ts` (**77** renglones), espeja las dos ramas con sus guardias:
`linkPreviewPhoto:42-53` recorre los siete tipos que el puente conoce —tres de foto, cuatro de recorte— y devuelve
`undefined` para lo demás, `linkPreviewCard:56-65` corta los dos textos, deja el sitio sin medir y cierra la foto,
`protectedContent:68-69` lee las dos señales que le quedan después del chat secreto y `linkPreview:72-77` aplica las
tres guardias del puente (`messageText`, chat no secreto y archivo restringido). La elección de talla vive en
`packages/telegram/src/web-media.ts:343-361` con `LINK_PREVIEW_WIDTH = 640`, porque es el único sitio donde están la
escalera y el registro; la fila la escribe `tdlib.ts:314` y la vuelca en `:345`, y `tdlib.ts:660` registra la foto para
que `/media/:id` la sirva en vez de devolver 404.

Se adapta, no se copia, en tres sitios. Android llama a `getLinkPreview` al escribir un mensaje y guarda la vista previa
que TDLib devuelve; aquí no se pregunta nada a Telegram —la tarjeta sale del `link_preview` que ya viene pegado al
`messageText`—, así que proyectar el historial no cuesta un viaje a la red. El recorte con punto suspensivo se copia
del puente (`NativeSnapshot.java:552`) en vez de reutilizar el `limit` sin puntos de `tdlib.ts:125`, que es lo que hace
que el título de la tarjeta se lea igual en las dos plataformas; ese `limit` sigue siendo divergente en la encuesta, la
pastilla de servicio y la cita respondida, y está escrito como deuda en su propia ficha. Y del `protect(image)` de
`:227` baja solo lo que la web puede prometer: la marca `exportable:false`, que `MediaView.tsx:213` convierte en la
ausencia de botones de salida. El registro de ids que el puente hace en `NativeMediaStore.java:128` no se copia porque
sería una segunda lista de archivos en el servidor, y su candado real vive en la ruta de descarga, no en la fila.

FC baja al gateway la chapa del álbum y su lista de textos, la cuarta de las claves que EZ dejó pendientes.
`NativeSnapshot.java:157` escribe `if(message.mediaAlbumId!=0)data.put("albumId",String.valueOf(message.mediaAlbumId));`
—un `long` de `TdApi.java:48003`, cuyo comentario de `:48001` recuerda que solo audios, documentos, fotos y vídeos se
agrupan—, y lo hace antes del `if(!temporary){` de `:170`, en la misma fila donde `:155` pone el `authorId` en texto por
no sobrevivir un id de 64 bits a un `double` de JSON. `NativeBridge.java:4066-4071` responde `message.album` con cuatro
negativas —`:4067` y `:4068` en la entrada, `:4070` dentro de su `try`—, dos ventanas de **10** con la primera
retrocediendo **9**, un `java.util.TreeMap<Long,…>` que ordena por id y parejas `{id,text}` sacadas de `dto.caption`. La
pantalla ya lo pedía así: `App.tsx:1086` declara `run<{id:string;text:string}[]>('message.album',{id:message.id})`,
`App.tsx:1148` y `:1169` solo ofrecen «Editar textos del álbum» si la fila trae chapa y `App.tsx:1239-1242` cuenta las
piezas de cada álbum para el `album-badge` de `:1276`. El gateway tenía `message.album` nombrado desde hace rondas pero
con un brazo de otra forma: las dos ventanas antes que el mensaje, un `Map` sin ordenar, filas proyectadas como respuesta
y solo dos de las cuatro negativas.

El módulo nuevo, `apps/api/src/telegram/web-album.ts` (**97** renglones), espeja las dos piezas: `albumIdOf:49-52` es el
`!=0` con su `String.valueOf`, `albumMembers:59-65` hace la junta con el filtro de `addAlbum:4072` y el orden del
`TreeMap`, `albumItems:73-76` arma las parejas con el pie de `caption:481-494` —o la reserva de contenido temporal de
`:482`— y `loadAlbum:84-97` recorre el método entero, mensaje primero. La fila la escribe `tdlib.ts:314` y la vuelca en
`:345`; `web-state.ts:129` declara `albumId?: string` y `web-operations.ts:2553-2566` pasa a delegar en el módulo.

Se adapta, no se copia, en dos sitios. El puente recibe el mensaje ya resuelto —`album(message(p),a)` de
`NativeBridge.java:775`— y lo mira de memoria; la sesión web no guarda los mensajes entre llamadas, así que el módulo pide
su `getMessage` antes de las dos tandas, que es además lo que separa «El mensaje ya no está disponible.» de «Este mensaje
no pertenece a un álbum.» y lo que evita los tres viajes que el brazo viejo gastaba para decir mal la negativa. Y la chapa
no baja para una fila temporal: el puente la escribe antes de su guarda, pero aquí todo el `web` de `tdlib.ts:345` nace de
`temporal ? {} : {…}`, y una fila en cuenta atrás no tiene pie que editar —su pantalla ya dice «Contenido temporal ·
ábrela en Telegram oficial»—; lo que sí se copia pieza por pieza es esa misma reserva, en `albumItems:74`.

FE baja al gateway las dos fichas que quedaban en el fotograma, `gift` e `invoice`. `NativeSnapshot.java:182` escribe el
regalo con nueve marcas fijas y dos condicionales —`number` solo cuando `unique_gift_number` (`TdApi.java:52418`) dejó de
valer cero, y la nota solo cuando viene y no está vacía—, y `:171` escribe la factura con siete, con los dos rellenos del
puente cuando falta el `ProductInfo` (`:67908`) y con un `eligible` que es la moneda `XTR`, la ausencia de dirección de
envío y la ausencia de recibo. Las dos cartas estaban escritas: `contract.ts:125-126` y `:85` con `:117` declaran las
fichas, y `MessageContent.tsx:152` pinta la cinta, el precio, las cinco etiquetas y la nota del regalo, y la factura con
su rótulo de prueba, su precio en Stars y su botón, que ya tenía a dónde caer (`App.tsx:411` sobre
`payments.stars.prepare`, `rpc.ts:517` y `web-operations.ts:2796`). `apps/api/src/telegram/web-gift.ts` (**68** renglones)
y `apps/api/src/telegram/web-invoice.ts` (**62**) son los módulos; `tdlib.ts:314` los lee, `:345` los vuelca y
`web-state.ts:129` los declara, siempre dentro de la misma guarda de temporalidad del puente. La adaptación no es de forma
esta vez, sino de honestidad en dos sitios: `eligible` no promete un cobro que la web no puede hacer con otra moneda —la
tarjeta termina en «Este tipo de pago no está disponible en esta beta.»—, y `canUpgrade` viaja porque el puente la escribe
y `contract.ts:125` la declara, no porque la tarjeta de la fila la lea: los botones de mejora viven en
`GiftsPanel.tsx:128-129`, alimentados por el catálogo. La ronda remienda además `limit` de `tdlib.ts:125`, que cortaba en
seco donde `NativeSnapshot.java:552` cierra con punto suspensivo; por esa función recortan once sitios de la sesión,
incluidos los 500 de la nota del regalo y los 180 y 600 de la factura. No queda ninguna clave del fotograma del mensaje
sin bajar; siguen pendientes la `senderKind` de la fila de chats, las cuatro guardas de `MessageMediaEdit.java:81-91` en
`message.edit.media` y el nombre que `web-media.ts:223` da a una foto.

FD baja al gateway la ficha de la multimedia de pago, la quinta de esas claves. `NativeSnapshot.java:172-181` la escribe dentro del
`if(!temporary)` de `:170` con `starCount`, `locked` y las piezas, y `paidMediaPiece:376-395` saca cada pieza: la foto y el
vídeo se montan como contenido de foto o de vídeo con un pie vacío para pasar por `contentMedia:396`, el anticipo
(`TdApi.java:60928`) se copia en cifras y en la miniatura embebida, y lo demás es `unsupported` (`:394`). La carta estaba
escrita —`contract.ts:87-89`, `MessageContent.tsx:139-146` y el botón de `App.tsx:1172`—, pero con sesión real la fila no
traía la clave y no había ni panel de desbloqueo ni piezas que ver. `apps/api/src/telegram/web-paid.ts` (**100** renglones)
pone `paidPiece:55-76` y `paidMediaInfo:83-100`; `tdlib.ts:314` la calcula, `:345` la vuelca y `web-state.ts:129` la
declara. Se adapta, no se copia, en tres sitios: la forma anidada que la carta recorre, con la miniatura también en la
pieza para la franja del panel cerrado; el candado, que el puente mide por la longitud de la lista y aquí se sostiene
mientras todas las piezas sean anticipo —el mismo criterio con que `NativeBridge.java:2973` llama «compra hecha» a lo
contrario—, porque con la aritmética de `:174` una fila sin pagar saldría abierta y no habría forma de comprar; y la
escalera de tallas de la fila (`web-media.ts:214-230` y `:310-314`) en vez del tope de 1280 de `contentMedia:398`, para que
una foto pagada se pida como se pide una foto suelta. Quedan `gift` (`NativeSnapshot.java:182`) e `invoice` (`:171`).

FF sube al gateway las cuatro guardas con las que Android deja en mano un archivo nuevo, la sexta clave que FE dejó
nombrada. `MessageMediaEdit.problem:81-86` corta en tres ramas y en este orden: la forma del mensaje —sin medio de los
cinco de `currentKind:53-60` no hay nada que preguntar—, lo que Telegram concede (`can_edit_media`, `TdApi.java:54713`)
y la restricción del álbum, que solo admite la pareja `photo↔video` de `exchangeableInAlbum:89-91`; la cuarta vive en
otro archivo, `NativeBridge.java:4711`, y rechaza el vale pegado a otra conversación con `CHANGED` (`:47`). `App.tsx:1184`
prometía las cuatro en su diálogo y `web-operations.ts` tenía el brazo desde el corte 1, pero el brazo leía el mensaje,
sacaba el pie y escribía `editMessageMedia` sin preguntar ninguna: la frase vivía en la pantalla y se la saltaba quien
llamara al método a mano. `apps/api/src/telegram/web-media-edit.ts` (**95** renglones) espeja las cuatro —`currentKindOf`,
`wantedKindOf` con su GIF como animación (`:67-74`), `exchangeableInAlbum`, `mediaEditProblem` con sus tres `if` en el
mismo sitio y `staleUpload`—, y las cinco frases salen letra por letra. El brazo las llama antes de escribir
(`:3150-3154`), con el `getMessageProperties` que ya pedía la chapa. La adaptación está en dos sitios, no en el ánimo:
el `instanceof` de Java se vuelve el mapa sobre el `_` de TDLib, y el sello de conversación —que el puente no necesita
porque el archivo lo elige su propia actividad— aquí sí hace falta, porque el vale lo arma `share.import` con
`upload.chat` (`:1663`) y `uploadOf` (`:364`) ya negaba el token que no está, pero ningún brazo leía la carpeta. Solo se
comprueba cuando el vale viene sellado: los del panel de adjuntos no llevan sello, y un sello vacío no es otra
conversación. FF remienda además el nombre del archivo de foto, que en la fila y en la descarga decía «Foto de
Telegram» donde `NativeSnapshot.java:398` dice «Foto» (`web-media.ts:223`), y deja las tres tallas de la miniatura con su
prefijo (`:228`). No baja la pantalla del recorte ni la cola de subida del teléfono, que son del aparato, ni
`canEditMedia` se inventa: sin el permiso de Telegram el brazo niega, como niega Android.
GG sube al gateway las reglas con las que Android prepara una búsqueda, y la `chatTitle` que FF dejó nombrada.
`NativeBridge.globalSearch:4289-4304` corta dos cosas antes de mandar su `SearchMessages`: las menciones fuera de un
chat (`:4290`, porque con el `chatList=null` de `:4292` nadie sabe qué es una mención) y el viaje vacío (`:4291`, la
página cerrada sin tocar la red), y después rellena las conversaciones **que la sesión aún no tiene** —
`session.chat(message.chatId)==null`, sin repetir, hasta veinte en `:4298`, cargadas de una en una por
`loadSearchChats:4305` y siguiendo aunque una caiga—, que es lo que compra el `chatTitle` de `NativeSnapshot.java:129`.
La web tenía el brazo y la pantalla: `contract.ts:171` declaraba la clave, `App.tsx:1275` leía
`m.chatTitle||'Conversación'`, `App.tsx:1274` ya quitaba el chip de «Menciones» en modo global y `preview.ts:3258` la
pintaba en el andamio —mentía, porque con sesión real la fila no traía nada—. Le faltaban las cuatro reglas y le
faltaba la tabla: `messageFilter:180-196` nombra `SearchMessagesFilterMention` (`TdApi.java:76304`) y la web mandaba
`searchMessagesFilterUnreadMention` (`:76329`), que son las menciones **sin leer**, y ofrecía un `pinned`
(`TdApi.java:76429`) que el `default` del puente de `:194` rechaza con «Filtro de búsqueda no válido.».
`apps/api/src/telegram/web-search.ts` (**78** renglones) espeja las cuatro —`SEARCH_PAGE`, `SEARCH_CHAT_LIMIT`,
`MENTIONS_OUTSIDE_CHAT`, `EMPTY_SEARCH`, `missingChats`, `searchTitles` y `searchRow`— y el brazo las consume en
`web-operations.ts:1578-1580` sin abrir un renglón, con la `chatKnown?` de `:174` respondida en `tdlib.ts:2289` sobre
el cache de la sesión. La adaptación está en tres sitios: la cuenta no cambia a mitad de una sesión web, así que las
dos comprobaciones de `:4295` y `:4299` no se copian ni se finge su frase; el filtro vacío se pide por su nombre,
`searchMessagesFilterEmpty`, y no con el `null` de `:182`, que en JSON es la misma respuesta con otra forma; y el tope
cuenta las que faltan, no las veinte primeras, así que el registro de llamadas (`:3279`) deja de gastar un `getChat`
por fila y nombra las veinticinco de una página de chats ya conocidos. `pinned` sale de la tabla: la clase existe en el
esquema y el teléfono no la ofrece, y dejarla sería prometer un filtro que nadie tiene.
HH no sube ningún método ni baja ningún módulo: sube a las proyecciones la única forma de podar texto que tiene
Android. `NativeSnapshot.limit` (`NativeSnapshot.java:552`) escribe `text.substring(0,size)+"…"`, y por ahí pasan los
cuarenta campos que una persona lee —los diez del regalo (`GiftsPolicy.java:76`, `:88`, `:89`, `:95`, `:97`, `:112`,
`:136`, `:139`, `:167`, `:177`), el botón (`NativeSnapshot.java:255`), el inline con su bot y su respuesta
(`NativeBridge.java:1180`, `:1166`, `:1155`, `:1186`), el negocio (`:4255`, `:4275`), el indicio y los nombres
(`:241`, `:1883`), la tarjeta y las historias (`MessageExtras.java:136`, `NativeBridge.java:429`, `:443`), el tema, el
pack, la persona, la fila de caché, el zip, la denuncia y la agenda (`:3298`, `:4990`, `PersonName.java:21-24`,
`TelegramCache.java:223`, `:5251`, `ChatReportFlow.java:106`, `ContactSync.java:63-64`)—. La web tenía la función
espejada desde EL (`web-text.ts:59`) y la llamaban cinco sitios: **46** renglones de **catorce** archivos pasan ahora
por ella, reescritos encima de los suyos —ningún archivo cambió de altura, que es lo que sostienen las agujas de
posición de las rondas anteriores—, y `web-catalog.ts:172`, el único título que no se recortaba, ya se recorta. Donde
el archivo no puede importar de `apps/api` —`packages/telegram/src/web-media.ts:110`— el corte se escribe en el
renglón con el mismo «…»; donde el negocio y la seguridad tenían su propia marca, el alias se anuda a la del puente
(`web-business.ts:37`, `web-account-safety.ts:54`) y las nueve llamadas quedan como estaban. Y lo que no se lee sigue
mudo, con la diferencia escrita donde se lee: el `next_offset` y los `received_gift_id` —Android los recorta con punto
en `GiftsPolicy.java:158`, `:125` y `:214` y la web no, porque un token al que se le pega «…» es la llamada que va a
fallar—, la fila de `InviteLinks.java:44`, que en el teléfono también se poda con el `cut` sin punto de `:102` aunque
el diálogo use la marca en `NativeBridge.java:3750`, la orden del bot, el portapapeles y el título que se escribe en
un enlace de negocio.

II no sube ningún método ni toca una línea del gateway: arregla los ojos del portón. `scripts/check-web-parity.mjs`
cotejaba los `_:` contra una lista de veintiséis archivos mantenida a mano, y **13** módulos del directorio hablaban
con Telegram sin estar en ella —**79** de las **798** llamadas del árbol, `tdlib.ts` con 44 y `web-stories.ts` con 13
entre ellos—, así que un verbo inventado allí habría salido verde del cribado y del despliegue. La criba barre hoy
`apps/api/src` y corta si un módulo que escribe `_:` no está registrado; el registro pasa a **39** nombres —**24** con
llamadas, **15** de política pura, que es la dirección en la que muerde la guarda: árbol ⊆ registro, nunca al revés—.
La otra mitad no existía: `{ _: 'chatPermissions' }` es un tipo de la schema y no es una orden, y solo la unión
`$Function` del `d.ts` —**1.076** verbos— separa las dos cosas, así que lo que va dentro de un `invoke(...)` se coteja
contra ella: **275** verbos de primer nivel, los **275** dentro. Y un tipo cuyo cuerpo no se puede recortar ya no se
calla, que era el camino por el que una petición pasaba sin que nadie le mirara los campos. Medido sobre el árbol:
**447** tipos, **0** sin cuerpo, **0 violaciones** en las dos mitades, y ningún renglón desplegado se movió para
conseguirlo. La adaptación está en la forma, no en el fondo: Android no necesita esta criba porque su schema es
`TdApi.java` y un verbo que no existe no compila, mientras la web manda una cadena en JSON y su única autoridad es el
`d.ts` del paquete; `packages/telegram` y el borde no escriben un solo `_:`, así que el barrido cubre `apps/api/src` y
no promete más de lo que puede ver. La prueba de la ronda mide lo que afirma con sus propios ayudantes
(`apps/mobile-ui/src/rondaII.test.ts`, **16** pruebas) para que las cifras del portón no se copien de sí mismas.

La ronda DB abrió estas tandas. `contacts.add` se sumó a
`contacts.remove` y ambas dejaron de escribir el id del chat donde TDLib pide el
de la persona, que era el defecto por el que dar de baja a un contacto no
quitaba a nadie. Las cuatro órdenes del correo (`password.email.set/check/
resend/cancel`) existían solo en la pantalla `RecoveryEmailSettings.tsx`, escrita
desde hace rondas y sin nada que la atendiera; ahora tienen brazo, con las
guardas de `AccountSafetyPolicy.java` y `BridgePolicy.java` leídas de sus líneas,
y los seis brazos de la contraseña proyectan con un solo molde (`passwordDto`) en
lugar de reconstruir el objeto en cada caso. El andamio de diseño modela la
familia debajo de su puerta de escritorio, para no fingir que Windows la
atiende: `desktopScope.ts` la sigue declarando pendiente.

La ronda DC fue la de unirse y salir de una comunidad. `chat.join` y `chat.leave` estaban en el despacho de
Android (`NativeBridge.java:2039-2047` y `:2049-2065`) y en la pantalla
(`App.tsx:977`), y el puente web devolvía `metodo_no_implementado`. Las reglas
nuevas viven en `web-members.ts` —la forma del chat, la propiedad, el plazo de
herencia, el identificador del heredero y las cinco frases, medidas en
`ChatMembership.java` y `ChatOwnership.java`—; los brazos hacen las lecturas,
escriben y proyectan las cuatro variantes de `JoinChat` con el molde que ya
trajo la ronda CG (`linkJoinOutcome`). Donde Android y la web difieren está
dicho: el puente nativo pregunta dentro de sus dos diálogos (`:2149` y `:2083`,
el segundo con «Transferir antes») y la web confirma en el navegador antes de
llamar, así que el brazo responde `owner`, `when` y `successor` para que el aviso
nombre al heredero después de salir; la cesión sigue siendo del menú de la
comunidad y ninguna de las dos claves del diálogo (`cancelled` y `transfer`) se
afirma desde este puente.

La ronda DD fue la de los mensajes pendientes. `message.retry` y `message.unsent.delete` estaban
despachadas en Android (`NativeBridge.java:836-837`, con `retryUnsent` en
`:4653-4668` y `deleteUnsent` en `:4669-4683`) y la tarjeta compartida
`UnsentActions.tsx` las llamaba desde la ronda K, pero el puente web no tenía
brazo y `mapTdMessage` no proyectaba la marca: ninguna fila salía pendiente ni
fallida en el navegador, así que el botón nunca se pintaba. Las reglas viven hoy
en `web-unsent.ts`, portada de `UnsentMessages.java` —los tres estados, el aviso
sin la 406, la espera redondeada hacia arriba, las nueve claves de `reason` con
las Stars en texto, las siete negativas de `retryProblem` (`:88-101`) y las dos de
`deleteProblem` (`:126-131`) en su orden medido—, y la marca viaja con la fila
como en `NativeSnapshot.java:147`. El brazo lee la fila antes de escribir,
comprueba que la cuenta sigue siendo la misma y para el borrado pide
`getMessageProperties` antes de `deleteMessages` con `revoke` apagado, que es el
orden de Android y no una suposición. Donde difieren está escrito en el módulo:
aquí no hay diálogo de puente —la tarjeta muestra el aviso y el botón dice qué va
a pasar—, la cuenta que cambia se responde con el 409 del despacho en vez del
`ok(false)` nativo, y el id mal formado lleva la frase general de la web.

La ronda DE sumó el feed de canales. `feed.channels` se despacha en Android desde
`NativeBridge.java:816`, con `feedChannels` en `:4306-4316` y `feedChannelStep` en
`:4317-4339`, y la tarjeta compartida `ChannelFeed.tsx` lo pide desde la ronda E,
pero el nombre no estaba en el puente web: la pantalla siempre acababa en «No se
pudo cargar el feed de canales.». Las reglas viven hoy en `web-feed.ts` —los cuatro
topes leídos de su línea, `isChannelChat`, la fila de las cinco claves, la junta que
ordena antes de recortar y la frase de la cuenta—, y el brazo recorre la lista
principal sin preguntar al visitante qué lista leer, igual que `session.chatList("")`
de `:4309`. Donde difieren está escrito en el módulo: `CHAT_SCAN` es tope propio de la
web porque Android camina sobre su lista ya cargada, la frase «No se pudo preparar el
feed.» de `:4331` no se porta porque la tarjeta ya tiene su aviso, y el plazo del
puente subió a 120 s para veinticinco búsquedas encadenadas. En Windows la clave sigue
sin brazo —no hay ningún `feed` en el host—, así que `desktopScope.ts` la declara
pendiente y el andamio la niega con la frase del host en lugar de fingir las filas.

La ronda DF no añadió nombre: añadió el brazo de dos que ya
existían. `media.text` y `media.archive` se despachan en Android desde
`NativeBridge.java:843-844`, con `previewDownloadedText` en `:5214-5235` y
`previewDownloadedArchive` en `:5237-5257`, y la tarjeta compartida
`DocumentViewer.tsx` los pide desde la ronda que escribió el visor; sin brazo,
la ventana se abría sobre un archivo ya descargado y devolvía el aviso genérico
del despacho en lugar de las páginas o del índice. Las reglas viven hoy en `web-documents.ts` —los 256 KB de la ventana
de texto, los 64 MB del índice, las 200 entradas, los 512 caracteres del nombre
y las seis negativas, cada una leída de su línea— y el lector es el mismo
`WebImageStore` de las miniaturas, que ahora guarda también el mime y el nombre
que Telegram anunció (`docs`) y sabe dar bytes y tamaño de lo que ya está en su
disco. Donde la web no puede copiar a Android está escrito en el módulo: el
índice se saca del directorio central del ZIP, con su registro de cierre y su
bloque ZIP64 leídos a ventana, porque el navegador no tiene `java.util.zip`; el
flujo de `/media/:id` responde 206 y 416 con rangos en vez de bufferizar, para
que un PDF de veinte megabytes no se coma la memoria del miniPC; y «Abrir con otra
app» sigue siendo solo de Android, que es donde `openDownloadedMedia`
(`:5203-5212`) tiene un `Intent` que lanzar. Dos defectos cayeron con la ronda:
`.epub`, `.cbz` y `.jar` no abrían el índice porque la tarjeta solo miraba el
mime, y un mime en blanco no salía como `application/octet-stream` porque la
comprobación era `supplied` en lugar de `supplied.trim()` contra la raya
`mime.isBlank()` de `NativeSnapshot.java:444`. En Windows el par tiene brazo
propio (`DesktopDocuments.cs`) y `desktopScope.ts` lo declara disponible; en el
navegador «Guardar» usa la URL autenticada de la sesión y una sonda `bytes=0-0`
antes de entregar nada.

La ronda DG tampoco añadió nombre: abrió la proyección de lo que ya bajaba por
esa tubería. `contentMedia` (`NativeSnapshot.java:396-405`) tiene nueve brazos y la web
solo conocía dos —foto y documento—, así que el vídeo, la animación, el videomensaje,
el audio, la nota de voz y el sticker salían con la clase `file` y caían en el visor de
documentos o en el sniffing de cabeceras de las imágenes. Hoy `WebMedia.kind` tiene las
mismas cinco ramas del puente, los seis brazos nuevos se prueban contra la línea java
que los escribe y el techo viaja con la fila proyectada: dos megabytes para el `.tgs`,
leídos del `2L*MB` de `NativeMediaStore.java:61`, en lugar de una constante que alguien
tenía que recordar. La miniatura recortada de TDLib (`:461`) sale ahora con su propio
mime animado, para que la fila enseñe algo mientras baja el original, y el GIF y el
`.webm` llegan con `animated` y sus dimensiones (`:451`, `:458`) para que la tarjeta
reserve la caja. Lo que se borró es igual de medible: los ocho contenidos que ya se
abren se listan con el nombre de `TdSession.text` (`TdSession.java:1386-1404`) y
desapareció la frase «visualización pendiente en este cliente web», que prometía un
hueco donde ya no lo había. La divergencia del techo de documento queda escrita en el
código —Android baja 4096 MB (`:29`) en el disco del móvil y la web se queda en 64 MB en
el miniPC compartido—; `media.play` sigue siendo de Android y `media.open` lo era también
el día de esta tanda —EO le dio brazo de navegador más arriba—.

Nada de esto se ha ejercitado con una cuenta real ni desplegado, y no hay
commit.

La ronda DH sí añadió nombre, y es el que la interfaz llevaba rondas pidiendo a
gracias: `media.retry`, la rama que Android despacha en `NativeBridge.java:846`
recorriendo su `failedIds()` con dos callbacks vacíos. Las tres listas del puente
(`NativeMediaStore.java:90-92`) ya tenían campo en `WebState`, ya se pintaban en la
tarjeta y ya se contaban en el diagnóstico; lo que no tenía la web era quien las
llenara, así que `mediaLoading` solo decía algo mientras una foto estaba dentro de
su propia petición y `mediaFailed` estaba siempre vacía —con lo que el botón
«Reintentar descargas» no se encendía nunca—. Hoy el almacén web mantiene los seis
registros de su homóloga java (`NativeMediaStore.java:36` y `:37-39`), un documento
cuenta como «descargando» desde que TDLib acepta la orden, la vigilancia del
estancamiento está portada con sus dos cifras —ocho segundos de ventana
(`NativeMediaStore.java:126`) y tres ventanas sin
mover bytes (`NativeMediaStore.java:121`)— y el reintento reanuda por el camino que cada archivo ya
tenía, sin leer ni una clave del cuerpo: lo que no tiene capacidad de sesión
contesta `Este cliente no tiene descargas que reintentar.` La divergencia queda
escrita en el comentario de `prepare`: Android cuelga la respuesta de `media.load` de
su callback (`NativeBridge.java:841`) y aquí sale en cuanto TDLib acepta, porque un archivo de
decenas de megabytes no puede tener abierta una petición HTTP; lo que llega después
es `updateFile`, que sube la fila a `mediaReady`. Windows ya hacía las tres cosas
(`MediaRegistry.cs:240-249`, `TelegramService.cs:117` y `TelegramService.cs:523-525`) y no cambió una
línea.

La ronda DI trajo la cola de descargas: las diez ramas de
`NativeBridge.java:629-638`, portadas en el módulo nuevo
`apps/api/src/telegram/web-downloads.ts`. La búsqueda arma los cinco campos de
`DownloadsPolicy.java:16-31` con la página de cincuenta que fija el puente, la fila
se decide con los cuatro hechos de `:135-139` y su progreso son los bytes de `:131`,
el id de archivo se valida entero de 32 bits y los dos ids del mensaje viajan como
texto. Las cuatro cifras del resumen las guarda la sesión desde
`updateFileDownloads` (`TdSession.java:313`) —`downloads.status` ya no está entre los
`null` del host, donde nunca debió estar— y la pausa se recuerda solo si TDLib la
acepta. Las reglas por red se escriben en Telegram antes de guardarse
(`NativeBridge.java:4205` antes de `:4208`) y viven en el JSON privado de la
sesión, porque Telegram no deja leerlas una vez fijadas. La sección de Ajustes
dejó de estar apartada del navegador; solo sigue detrás de la guarda la rejilla de
techos de Android. Windows no cambió una línea y su espejo sigue cociendo la cola
desde su propio registro (`DesktopParity.cs:1095-1142`), cosa que la web no copia.

La ronda DJ trajo los bots propios: las once ramas de
`NativeBridge.java:812-813` y `:820-828`, repartidas en dos módulos nuevos.
`apps/api/src/telegram/web-botapi.ts` es `BotApi.java` entero: el host como
constante del módulo (`:21`), la forma del token porque viaja dentro de la ruta
(`:22`), los dos plazos y el techo de 64 KiB (`:23-25`), la descripción que no
puede repetir el secreto (`:43-49`) y `callBotApi` con su orden de negativas
(`:51-86`). `apps/api/src/telegram/web-bots.ts` lleva las nueve estáticas del
puente y el blob de `BotAccounts.java`: AES-256-GCM con el id de la cuenta
dentro del texto autenticado (`:25-28`), escritura como temporal y movimiento
encima del registro (`:43-55`) y borrado que se lleva también el temporal
(`:57-63`). El token no sale del gateway: `botRecordDto` (`:2436-2437`) es la
única proyección del registro y no tiene esa clave, y las once salidas pasan por
ella. Las guardas conservan el orden del puente —la cuenta (`:2625`), el
registro (`:2626`), el id (`:2627`), la conversación (`:2628`), el viaje y la
cuenta al volver (`:2633`)— y la pantalla vuelve a leer `bot.publish.available`
y `bot.status` al abrir la tarjeta. Windows no tenía la familia que igualar, así
que la web llega la primera después de Android. Las tres divergencias están
escritas donde tocan: el archivo vive en el directorio privado de la sesión y no
en `noBackupFilesDir`, la respuesta de `bot.delete` es `true` porque la
confirmación se pinta dentro de la fila, y el host fijo del módulo sustituye al
filtro de direcciones privadas de `PublicOnlySocketFactory` (`BotApi.java:57`).

La ronda DK trajo la nota de voz: las tres ramas de
`NativeBridge.java:863-865`, que son función del navegador y no orden a TDLib.
`apps/mobile-ui/src/web-voice.ts` abre el micrófono con `getUserMedia`, escribe
el archivo con `MediaRecorder` y mide la onda con un `AnalyserNode`, con los
siete números del puente en su sitio —60 s, 600 muestras, 100 ms, 100 barras, 31
niveles, 1024 bytes y 64 000 bit/s— y las seis frases de sus seis estados
cotejadas línea por línea. La subida entra por la ruta de adjuntos de siempre con
`x-wrgram-voice` y `x-wrgram-waveform` (`routes.ts:334-335`); `web-uploads.ts` no
cree lo que le declara la pestaña: comprueba el contenedor antes que el tamaño
(`:151-157`), sanea la onda (`:87-95`) y recorta la duración (`:167`), y
`web-operations.ts:353` construye el `inputMessageVoiceNote` con la barra única en
cero de `:4949` cuando el micrófono no dio muestra. `noteGuard` (`:4209-4215`)
reproduce las tres guardas de `sendAttachment` con sus tres frases, leídas del chat
de la sesión y antes de escribir. El corte de los sesenta segundos viaja como frame
de estado (`httpPort.ts:56`), porque el micrófono nunca bajó al miniPC, y la
tarjeta compartida es la que ya existía. Windows no cambió una línea: los tres
nombres siguen en `DESKTOP_PENDING` (`desktopScope.ts:81`).

La ronda DL trajo los temas de foro, que estaban cortados por
cuatro sitios a la vez: `chat.open` dejaba el `topicId` en el aire, el almacén
tenía una ventana por chat, ninguna escritura llevaba el hilo y el foro se
declaraba de solo lectura con una frase que Android no escribe. `web-store.ts`
abre ahora una ventana por tema con el techo de seis de `TdSession.java:940`, que
nace vacía (`:938-942`) y descarta la fila de un hilo sin ventana
(`:1084-1092`) y la ventana del tema borrado (`:995-999`). La sesión entra,
muestra y sale del hilo (`tdlib.ts:663`, `:670`, `:695`, sobre `:980-986`) y la
lectura marcada viaja con el origen del tema (`:1218`). El foro escribe, porque
`canSend()` de Android no pregunta si hay foro (`:1123`), y la fila lo declara
como `NativeSnapshot.java:105`. El número lo pone la sesión en los nueve brazos
que escriben y en el borrador, así que un `send.text` que traiga `topicId` sigue
rechazándose: quien mira el hilo es la sesión, no la pantalla. Con la familia
salieron las tres ramas que pedían su orden: `retry` y `error.clear`
(`NativeBridge.java:690-691`) y `forum.close` (`:622`). Cuatro divergencias
escritas donde tocan: reintentar no re-declara el tipo de red, el contador
entrante no vuelve a subir con un mensaje editado, no hay cola de revalidación de
lectura y la salida del tema espera a que el foro se recargue. Windows sigue sin
abrir temas: solo proyecta `IsForum` (`TelegramService.cs:3838`) y deja
`forum.create` y `forum.topics` en `DESKTOP_PENDING` (`desktopScope.ts:93`).

La ronda DM cerró el hueco que la DL dejó dicho con todas
sus líneas: la ventana web entraba siempre por el final del chat. Android
pregunta por el primer no leído antes de mirar la copia que ya tiene
(`TdSession.java:772-773`), y `:788-793` decide cuándo un chat con no leídos
abre en su raya. La web guarda ahora las tres marcas por ventana de
`HistoryWindow.java:17-25` —con el techo de 300 de `:12` y los veinte
segundos de `:78`—, mide los cuatro números sobre el puente (`unreadOffset`
`:867-870`, `firstAfter` `:871-875`, `firstUnreadFromEnd` `:877-891` y la
página de cien de `:812`) y carga el tramo de abajo desde el botón del
puente (`NativeBridge.java:748`, `rpc.ts:272` y el `-40, 40` de `:1074`).
Salir de un hilo conserva el divisor, porque `:985` no mira `canReuseLatest`
sino si la ventana está cargada: para eso existe `reusableOnClose`.
`NativeSnapshot.java:38` y `:91` viajan al fotograma como `latest`, `anchor`
y `readInbox`, y la pantalla ya los pedía. Cuatro divergencias escritas
donde tocan: los dos reintentos de `:817-819` se esperan dentro de la misma
llamada —así que no hay `coldRetries` ni `waitingRetry`, y por eso el
fotograma web no pinta `initialRetry`—, `newerEnd` se funde con `latest`,
`loading` es bandera del almacén y no de la ventana, y `merge` no arrastra
el `changed`/`revision` java. Windows no cambió una línea.

La ronda DN fue la de la ubicación en directo leída en el navegador: `location.live.start` tenía nombre en la pantalla
(`App.tsx:1190`) y ninguno en el puente web. Las cotas de
`LiveLocationPolicy.java:22-32` y sus cuatro frases (`:48`, `:50`, `:52` y la
concurrente de `NativeBridge.java:4830`) viven ahora en `web-extras.ts`, con
`livePeriod`, `liveHeading` y `liveExpiresAt` medidos sobre sus líneas; el brazo
(`web-operations.ts:1638-1679`) niega en el orden del puente —la compartida viva
antes que el periodo, como `:4829` antes que `:4831`—, escribe el
`inputMessageLiveLocation` con la forma de `:4862-4864`, con el hilo que pone la
sesión, y contesta el objeto de `:4867`. La marca de la compartida es de la
sesión (`tdlib.ts:1836`), no de la pantalla, y el punto lo lee
`navigator.geolocation` con el rumbo ausente escrito como cero (`:76-81`). Tres
cosas quedan dichas donde se producen y no fingidas: el gateway no tiene sensor
ni reloj que renueve la ubicación —`TICK_MS`, `PUSH_MIN_MS`, `PUSH_MIN_METERS` y
`FIX_MAX_AGE_MS` de `:39-45` no se portan—, la denegación de permiso se resuelve
por la rama de cancelación de `:4869` porque el navegador no las distingue, y el
andamio sigue ceñido a los cuatro botes de `LIVE_DURATIONS` mientras el cable se
ciñe a la cota. Windows la sigue negando por su nombre: `TelegramService.cs:499`
lanza `DesktopLiveLocation.NoSensor` y `desktopScope.ts:117` la tiene escrita.

La ronda DO es la del selector de expresiones. `catalog` y
`send.catalog` estaban en la agenda del puente (`NativeBridge.java:839-840`) y en la pantalla,
y desde el navegador no se listaba ni se enviaba ninguna baldosa. Las reglas viven en
`apps/api/src/telegram/web-catalog.ts`: los cinco techos de los campos (`:30`, leídos de
`BridgePolicy.text` en esas dos líneas), las trece frases copiadas carácter por carácter de
`NativeCatalog.java` (`:41-65`), el orden de las cinco ramas de `loadStickers:77-90` con la
negativa de Premium delante de la pregunta a Telegram (`:75-89`) y las dos reglas de
`TdSession.java:730-744` y `:745-752` con `ChatAccessPolicy.java:8-20` detrás (`:92-137`). Los
brazos están en `web-operations.ts:3712-3797` y `:3798-3833`: la clave la pone `randomUUID()`
contra el chat y el tema de la sesión —nunca los que trae la pantalla, que es lo que permite
negar más tarde una baldosa listada mientras se miraba otro hilo—, el mapa se queda en la sesión
(`tdlib.ts:1851`) con el tope de quinientas de `mint:111`, se tira al cambiar de cuenta y al
cerrar (`NativeBridge.java:126`, `:128`, `:890`, y `tdlib.ts:1806` hace lo propio) y el envío
sale por `sendMessage` o por `sendInlineQueryResultMessage` según lo que se mintó (`:132`). Una
cosa no viaja, dicha donde toca: la tercera fuente de GIF, que en Android se baja al caché
del teléfono y sube como `InputFileLocal` (`:119-126`, `GiphySource.java:24`), se niega por su
nombre y la pantalla solo la ofrece bajo `giphyNative`. Lo que este párrafo negaba sobre la
guarda de `NativeCatalog.java:117` ya no es cierto desde la ronda EG: el registro de
`TdSession.uncertainSends` (`:64`) tiene su par en el almacén web (`web-store.ts:56` y `:57`),
el cuello de `executeWebOperation` (`web-operations.ts:1264-1266`) niega cada orden con su frase
y la del catálogo es la de `NativeCatalog.java:117`, declarada en `web-operations.ts:1242`. Windows no reclama
el selector: `desktopScope.ts` no lista ninguna de las dos claves.

La ronda DP es la de las Mini Apps. `apps.list`, `apps.profile`, `apps.open` y
`apps.chat` salen de `NativeBridge.java:512-515` y `bot.menu.open` de `:5587`; las cinco estaban
despachadas en Android y pedidas por dos pantallas —el panel de complementos desde la ronda S y el
botón del compositor desde la CC—, pero el puente web no las conocía. Las reglas viven en
`apps/api/src/telegram/web-builtapps.ts`: las seis identidades de `BuiltInApps.java:16-21` en su orden
y con la marca `builtIn` de `json():24`, el techo de veinte de `BridgePolicy.text` (`:61`) con la
cadena vacía cayendo en la misma frase de `require:23`, `botUsable` sobre la prueba de `openApp:1215` y
`openBotMenu:5535`, `sideMenu` leyendo `bot_info.menu_button.url` como `:5540` —no el `menuButton` que
proyecta el teclado— y `webAppParameters` con el nombre de la app de `:1217` y `:5549`. Los cinco brazos
están en `web-operations.ts:3835-3908`, con las once negativas copiadas carácter por carácter del
archivo de Android y su orden de guardas respetado: identidad, `searchPublicChat`, chat privado, bot
usable, cuenta, y después la pregunta; `apps.open` pide la aplicación principal con `chat_id: 0`
exactamente como `:1217` y `bot.menu.open` relee cuenta y conversación dos veces, como `:5546` y
`:5553`. Tres cosas no viajan, dichas donde tocan: el aislamiento del origen, que en Android lo pone el
`DOCUMENT_START_SCRIPT` del WebView (`:1209`, `:5530`) y aquí no hay WebView que actualizar; la
`MiniAppActivity` con su `launchId` (`launchMiniApp:1223-1225`), sustituida por la forma
`{action:'link',url}` con la que la pestaña abre fuera; y el consentimiento recordado por cuenta y bot
(`:5567`), que la pantalla vuelve a pedir en cada lanzamiento. Ninguna dirección entra por lo que dice el
visitante: los brazos no leen `params.url`. Windows no cambió una línea: `desktopScope.ts:103` sigue
negando las cinco y el andamio las modela detrás de su puerta de escritorio (`preview.ts:1808`).

La ronda DQ es la última, y no estrena nombre: arregla la proyección de uno ya contado.
`groups.events` se despachaba en Android desde `NativeBridge.java:602` y la pantalla pedía
`AdminEvent[]` (`App.tsx:391`), pero el brazo web devolvía el `chatEventLog` crudo de TDLib, así que
el panel de actividad decía «Telegram no devolvió eventos recientes» aunque la cuenta tuviera veinte.
Lo que hace el puente está ahora medido en `apps/api/src/telegram/web-adminevents.ts`: el
`GetChatEventLog(chat.id,"",0,50,allEventFilters(),new long[0])` de `:2301` —consulta vacía, cero de
arranque, cincuenta filas y las quince casillas de `allEventFilters:1913`, que son las quince
booleanas del constructor de `TdApi.java:15257` en su orden—, las treinta y siete frases de
`adminEventDescription:2302-2341` copiadas carácter por carácter y en el orden en que el puente las
prueba, y el corte del nombre a ochenta con elipsis de `NativeSnapshot.limit:552`. El brazo,
reescrito en `web-operations.ts:2790-2813`, corta por `chatTypeSupergroup` con la frase de `:2301`
antes de preguntar nada, no lee ni `params.query` ni `params.limit` ni `params.from`, y nombra al
autor con las cuatro salidas de `senderName` (`TdSession.java:1312`, `:1313`, `:1315`, `:1316`)
resolviendo cada persona una sola vez (`adminActor`, `:4582-4593`). Dos cosas no viajan, dichas donde
tocan: la negativa que en Android saca del `catch` de su `JSONArray` —«No se pudo preparar el registro
de actividad.»—, porque aquí la fila se arma con objetos y un registro vacío responde `[]`, y el filtro
por fechas, que la ventana de cuarenta y ocho horas la recorta Telegram y la pantalla la anuncia. El
andamio modela las filas (`preview.ts:1816` y `:3725-3730` sobre el muestrario de
`adminEvents.ts:26-42`, todas ellas frases del `switch` java) y Windows sigue negando la orden,
declarada en el pendiente de `desktopScope.ts:93`.

La ronda DR es la de la puerta de edad, y trae cuatro nombres nuevos:
`access.countries`, `access.declare`, `access.terms` y `access.privacy`. El oráculo
es el `NativeBridge.java` de la pantalla: el muro (`:166-170`) se planta antes de
`dispatch` para todo lo que no esté en la lista blanca (`:476-480`, `isAgeGateMethod`)
y deja fuera, además, todo lo que no sea `GET` (`:472`). La lista blanca vive en
`web-access.ts:61`, los cinco reusos de frase en `:55-60`, los campos en `:51`, los
tres plazos en `:45`, `:47` y `:49`, las treinta y seis regiones de edad distinta en
`:64-69` sobre las doscientas cuarenta y nueve válidas de `:70`. El estado —`load`,
`state`, `declare` con su cierre en `finally`— está en `WebAgeStore` (`:170` a `:245`)
y se persiste en `sessions/<tokenHash>/age-access.v1.json` junto al resto del
carpetano de la sesión (`tdlib.ts:557`, `web-access.ts:247`), lo que es la primera
vez que el almacén de la web no es el del dispositivo: Android guarda un archivo
global cifrado con una clave de `AndroidKeyStore` (`AgeAccessStore.java:51-53`) y aquí
no hay clave de hardware ni carpeta compartida entre visitantes.

El muro se planta en `sessionFrom` (`routes.ts:104`), no solo en `rpc.ts:105`, porque
las cuatro rutas de sesión van sin verbo y no las alcanza la comparación por nombre.
Las tres que devuelven sesión —`:154`, `:166`, `:171`— llevan el recibo en el cuerpo y
`connect` lo sube al estado por `httpPort.ts:144`. Las cuatro de sesión entregan el
recibo en el cuerpo, no como el `403` del puente: en Android las tres rutas sin verbo
responden `200` y quien decide es la propia pantalla (`AgeAccessGate.java:164-170`);
en la web decide el muro, así que quien no declara se queda sin lista de países y sin
poder cumplimentar la edad, que es el mismo efecto —ningún contenido— por otro canal.
`app.background` sigue en la lista blanca sin rama, como en Android, donde lo atiende
el servicio y en la web lo hace el navegador (`web-operations.ts:1744`).

No viajan, dicho donde tocan: la tarea diferida que reevalúa el vencimiento
(`scheduleAgeExpiry`, `WrgramApplication.java:41`) porque aquí el recibo se lee en cada
petición; el cierre de la sesión concedida al expirar (`accessGranted`,
`ShellActivity.java:111`) porque la función de sesión no se revoca a sí misma; la
actualización obligatoria de Play (`WrgramApplication.java:137`) que en Android abre la
puerta antes de la edad y aquí no existe tienda; y los enlaces de los dos documentos,
que en Android los saca el `ExternalLinks` del contexto y aquí vienen como
`{ action: 'link', url }` para que los abra el navegador del visitante. El andamio no
modela los cuatro verbos: `?preview=1` no instala puente, la puerta no se pinta y la
declaración no tiene de qué leer.

La ronda DS no estrena RPC: saca dos nombres de la columna de pendientes.
`AppearanceSettings.tsx` llama a `appearance` desde `:92` y a `appearance.systemPalette`
desde `:89`, `contract.ts:210` declara las quince claves del bloque y Windows las atiende
en su casa (`desktopScope.ts:54`), pero en el navegador no las resolvía nadie: el
`POST /v1/telegram/rpc` no las conoce. Android las escribe en
`SharedPreferences` (`NativeBridge.java:692` y `:3137`) con las veinte claves de
`Palette.IDS`, la letra entre doce y veinticuatro (`:3139`), las cuatro tipografías y los
cuatro fondos (`:3140-3141`), los dos lados de gesto con sus seis acciones (`:3151`), los
cien chats del mapa con sus ocho mil bytes (`:3160`) y los veinte temas con sus treinta y
dos kilobytes (`:3179`); eso es `apps/mobile-ui/src/web-appearance.ts`, guardado en
`localStorage` —el archivo de preferencias del equipo— y no en el gateway, porque en
Android ni en Windows el tema jamás subió a Telegram. El fotograma completo de `state`
sale del puerto con el aspecto pegado (`httpPort.ts:152` y `:99`) porque el protocolo web
no tenía campo y `bridge.ts:96` pinta el arranque desde cero; los del stream son
parciales y se mezclan. Con la escritura apagada el puerto responde `true` sin subir nada
(`httpPort.ts:98`, como `NativeBridge.java:750`) y apagar el ajuste corta el estado que
estaba en vuelo (`:3185`). La paleta Material You (`:3188-3196`) sale de `AccentColor`,
`Canvas` y `CanvasText`; si el motor no los conoce se niega, como Android bajo la API 31.
No viajan `applyThemeBars()` (`:3186`, `ShellActivity.java:399`), que pinta barras que el
navegador no tiene —el tema ya se aplica sobre el documento en `App.tsx:466`—, ni
`accountBackgrounds` (`NativeSnapshot.java:545`), que es de la cuenta, ni el tono
`system_accent2_700`, inexistente en CSS: la burbuja propia se mezcla con `blend`.

La ronda DT sí estrena RPC: tres nombres que estaban nombrados por la pantalla y
sin brazo. `PhoneChangeSettings.tsx` llama a `account.phone.change` desde `:38`, a
`account.phone.check` desde `:57` y a `account.phone.resend` desde `:74`; el oráculo
es `NativeBridge.java:566-568`, atendido en `:1361-1377` con la cuenta ya dentro, y no
la máquina de estados de `auth.*`. Las reglas viven en el módulo nuevo
`apps/api/src/telegram/web-phone.ts`: el patrón internacional de `PhoneChange.java:17`,
los dos topes de `BridgePolicy.text:61`, las nueve frases de `describe` (`:29-40`) con
su genérica, los seis medios de `length` (`:43-51`), los cinco campos de `hint`
(`:54-61`), los dos motivos de `resendReason` (`:69-70`) y las seis claves de `project`
(`:74-83`), que son las que `contract.ts:221` tipa. El orden de guardas va como en el
puente —la cuenta (`AccountSafetyPolicy.java:10-12`), luego la forma del campo y luego
su regla— porque mezclarlas cambia la frase que lee la persona, y la consulta a TDLib es
la de sus tres `perform`, no la que propone quien llama. No viajan el
`PhoneNumberAuthenticationSettings` de `TdApi.java:148652` —`null` en java, ausente en
JSON—, ni la negativa del `catch` de `codeInfoAnswer` (`NativeBridge.java:1379`), que
queda afirmada sin rama porque aquí no hay un `JSONObject.put` que romper, ni la
lectura del `length` de `firebaseIos` (`TdApi.java:3832`), que el puente tampoco nombra:
la web dice «otro medio» como lo dice Android. El código no se guarda en ninguna capa —
se lee, viaja y se olvida— y Windows sigue negando los tres por su nombre
(`desktopScope.ts:100`).

La ronda DU no estrena pantalla: estrena el toque de una que ya estaba escrita.
`MessageExtraCard.tsx:81` pide `message.emoji.play` desde que se dibujó el botón del
emoji animado y `:84` solo lo pinta si la carta trae `interactive`, así que el nombre
estaba declarado en el puente (`BridgePolicy.java:25`), despachado en
`NativeBridge.java:701` y atendido en `:396-408` —y en la web no existía ni el brazo ni
la proyección de `MessageExtras.card:58-62`, que es lo que hace que el botón aparezca—.
Van las dos mitades: `WebExtraAnimatedEmoji` en `packages/telegram/src/web-state.ts:221`
dentro de la unión de `:69`, y en `apps/api/src/telegram/web-extras.ts` la frase única
(`:361`), la carta (`:369`, ya llamada desde `messageExtra:219`), las seis guardas
(`:383`) y la consulta del clic (`:389`). El brazo (`web-operations.ts:3937-3948`) reproduce
los cuatro silencios de `:405-408` —el `catch`, la cuenta o el chat que dejaron de ser los
del toque, la calcomanía sin archivo y el 404 de TDLib— respondiendo `null` y no error, y
niega antes de tocar. Dos divergencias escritas donde tocan: el candado por bytes de
`NativeSnapshot.protect` (`:469-477`) no tiene equivalente en `WebImageStore`, así que la
web lo declara en la proyección con `exportable: false` (`web-extras.ts:373`, respetado en
`MediaView.tsx:213`); y el `canBeSaved` que Android lee del mensaje en memoria aquí se
pregunta en `getMessageProperties`. Windows sigue sin escribir el nombre en ningún `case`
(`desktopScope.ts:125`) y el espejo `.cs` no cambió una línea.

La ronda DV no estrena pantalla tampoco: llena de contenido cuatro órdenes que la
pantalla ya llamaba. `BatchPanels.tsx` pide `storage.status` en `:254`,
`storage.details` en `:259`, `storage.settings` en `:277` y `storage.optimize` en `:292`,
`contract.ts:150-156` tipa las cuatro formas y el puente las despacha en
`NativeBridge.java:876-879`; en la web, el resumen devolvía el objeto crudo de TDLib sin
`policy` —y sin esa clave el campo «Limpieza automática» de `:326` no se pintaba nunca—,
el detalle venía sin agrupar por las cuatro categorías de las barras de `:320`, la
limpieza pedía `size`/`ttl`/`count` que nadie manda y el guardado no estaba en la agenda.
`apps/api/src/telegram/web-cache.ts` porta `CachePolicy.java` —los clamps de `:18` y `:22`,
la clase del chat de `:25-32`, las cuatro categorías de `:34-41` y la consulta de `:43-55`
con su tope de `:52`, porque una lista vacía de tipos significa «todos» para TDLib— y
`TelegramCache.java` —la política de `:34-52`, el detalle de `:208-228`, los dos brazos de
`:175-177` y los barridos de `:121-153`—; los cuatro brazos quedan en
`web-operations.ts:1909`, `:1913`, `:2421` y `:3979`, los tres primeros reescritos dentro
de su propio hueco. La política vive en un JSON del directorio privado de la sesión
(`tdlib.ts:1884`) con modo `0o600`: es lo equivalente al almacén de `:64` y es lo único que
la cookie de esa sesión puede leer. No viaja su reloj —`INTERVAL` de `:19` y
`schedule(3500)` de `:81`—, así que el mantenimiento corre detrás del guardado
(`web-operations.ts:4698`) y se caen con él la marca `.last` de `:102` y el `generation` de
`:178`; no viaja `cacheChanged()` de `:183` porque el panel recarga solo
(`BatchPanels.tsx:296`); y las dos frases de `JSONException` (`:200` y `:4987`) quedan
afirmadas, sin rama. Las siete negativas de la familia salen letra por letra y Windows
sigue negando las cuatro por su nombre (`desktopScope.ts:105`), con el espejo `.cs` intacto.

La ronda DW tampoco estrena pantalla: llena de contenido nueve órdenes que la pantalla ya
llamaba. `StarsPanels.tsx` pide `stars.transactions` en `:34`, `stars.subscriptions` en `:67`,
`stars.options` en `:116`, `stars.revenue` en `:137`, `stars.withdraw` en `:146` y `stars.ads.url`
en `:150`, `contract.ts:93-100` tipa las formas y el puente las despacha en las ramas de
`NativeBridge.java:663-671`; en la web cinco brazos devolvían el objeto crudo de TDLib con las
claves en `snake_case` —`star_amount`, `next_offset`, `is_canceled`— que ninguna pantalla sabe
leer, cuatro no tenían brazo y el titular salía del chat abierto en vez del `id` de la orden, así
que la cartera de un canal nunca era la del canal. `apps/api/src/telegram/web-stars.ts` porta
`StarsPolicy.java` —las cuarenta y cuatro clases de `:75-120` con su etiqueta de `:123-171`, los
cuatro interruptores de detalle de `:174-224`, la suscripción de `:226-243`, las opciones de
`:245-249`, los importes de `:253-257` y las cinco guardas de medida de `:16`, `:18`, `:20-26`,
`:29-35` y `:465-469`— y porta también la coerción del `JSONObject` de Android, que es lo que hay
detrás de cada `optString` y `optInt`: `42` llega como `"42"` y `1.5` se trunca a `1`; sin ella un
límite escrito como número se leía como «sin filtro» y una dirección rara pasaba sin negar. El
titular es el `MessageSender` de `NativeBridge.java:3058-3062`, con su misma negativa de canal, y
cae en `web-operations.ts:4754-4758`; los tres cuadros de `NativeBridge.java:3097`, su `:3101` y su
`:3105` están copiados letra por letra en la pantalla, con su botón negativo que no escribe, y la
retirada pide la contraseña en el `EditText` de `NativeBridge.java:3124` con el `LengthFilter(256)`
de esa misma línea. Al panel del canal le faltaba el `openUrl` con el que `BoostsPanel.tsx:166`
abre Fragment y la cuenta de anuncios: lo reciben `:155` y `App.tsx:315`, y sin él los dos enlaces
solo se leían. Ya viaja el saldo de la cabecera: la ronda DX cacheó el `rememberStars` de `NativeBridge.java:3069` en la sesión web y su `wallet` sale con el fotograma empujado. No viajan las
cuatro frases «La cuenta cambió.» de su `:3097`, su
`:3101`, su `:3105` y su `:3131`, porque entre recibir la orden y mandarla escritura no hay espera
(`web-operations.ts:4754`), ni el `schedule()` y el `refreshChats()` de las dos primeras: el brazo
no sabe a qué chat entró la suscripción y la pantalla recarga su propia lista
(`StarsPanels.tsx:79`). La recarga con dinero real sigue fuera —la compra con Stars entró en la ronda DY—, y la razón viaja entera:
`STORE_PURCHASE_UNAVAILABLE` (`StarsPolicy.java:14`, `web-stars.ts:339`). Windows tiene las nueve
(`TelegramService.cs:458-466`, nombradas en `desktopScope.ts:52`), pide la contraseña en el cuerpo
de la orden (`DesktopParity.cs:1018-1020`) y el espejo `.cs` no cambió una línea.

Nada de esto se ha ejercitado con una cuenta real ni desplegado, y no hay
commit. Las escrituras verificadas son las de las pruebas: tipos, 1300 Vitest
en `apps/api`, 3647 en `apps/mobile-ui`, 17 en `apps/edge`, 63 en
`packages/telegram` y la criba de paridad saliendo con código cero con **343**
nombres en la agenda, **32** declarados sin brazo y **23** pendientes —los cuatro
verbos nuevos de la puerta salieron de la columna de sin brazo sin tocar la de
pendientes, los dos del panel de aspecto salieron de la de pendientes para entrar en
la de navegador, que pasó de quince a diecisiete, los tres del número salen a la vez
de las dos columnas: estaban nombrados por la pantalla y sin línea que los
atendiera—, el emoji animado sale solo de la de sin brazo porque la pantalla ya lo
nombraba y la criba lo contaba por ese lado, y el guardado del caché deja las dos a la
vez —no estaba en la agenda ni tenía brazo— mientras los otros tres nombres del mismo
panel contaban como integrados desde que su línea existía, que es la clase de hueco que
la criba no medía—.
Los cuatro nombres nuevos de la cartera de Stars salen de la columna de sin-brazo con su brazo
real, y `stars.ads.url` sale además de la de pendientes: era la única de las cuatro que estaba
contada allí, porque la pantalla la llamaba y nadie la atendía.

La ronda DX no añade ninguna orden: mueve el saldo de la cabecera al fotograma. La cartera estaba tipada en la
interfaz (`contract.ts:91-92`) y leída en la pantalla, pero `projectState` no conocía la clave y los ceros de
`EMPTY` (`contract.ts:248`) eran definitivos. Android la llena de cache y nunca la pregunta
(`NativeSnapshot.java:44-49`), así que la web cachea el `starAmount` en la sesión (`TdSession.java:90`, `:160`,
`:499-500`) con las dos lecturas que lo refrescan (`NativeBridge.java:3069` con su guarda de titular y `:3077` sin
ella), lee el Premium del usuario propio (`:361-364`) y proyecta las tres claves en cada fotograma
(`web-state.ts:118`, `:151`, `:211`; `web-store.ts:59`, `:388`; `tdlib.ts:539`, `:598`, `:1258`, `:1260`;
`web-operations.ts:2596`, `:2607`). La criba no se movió en su corte —343 nombres, 325 invocados-literales, 23 pendientes, 32
sin brazo— porque no entraba ninguna orden nueva, y `getOwnedStarCount` sigue sin invocarse. Windows no cambia: su
`WalletDto` (`DesktopState.cs:715-717`, escrito en `TelegramService.cs:610`) declara solo `Premium` y su
`:711-713` explica por qué no miente con un cero. Totales tras la ronda: 1306 Vitest en `apps/api`, 3666 en
`apps/mobile-ui`, 65 en `packages/telegram`, 17 en `apps/edge`, los tres `tsc` limpios y la criba saliendo con
código cero. No hay commit, ni APK, ni despliegue.

La ronda DY cambia los tres brazos de la compra con Stars, que respondían `true` sin cobrar: `payments.stars.prepare`
no estaba ni en la agenda (`rpc.ts:15`) ni en su despacho (`:488-490`) y los tres casos de `web-operations.ts:2637-2645`
se quedaban en el `true`. Android son tres métodos sobre un mapa (`NativeBridge.java:66` y `:117`): el mensaje de la
conversación abierta (`:364`), las seis negativas antes del formulario (`:2938-2952`), el vale bajo `UUID` con doce
plazas y dos minutos (`:2963-2965`), las dos revalidaciones antes de escribir (`:2987`, `:2991`) con las seis del
clic (`:3004`), el `SendPaymentForm` de `:3013` y el `true` solo si `result.success` (`:3016`). La web lo copia en
`web-stars.ts` (cotas, trece cadenas de las negativas, la forma del vale y las tres funciones compartidas) y en los
tres brazos del pie de `web-operations.ts`, con el mapa colgado de la sesión (`tdlib.ts:1882`, `:1996`) y el saldo
leído del cache de DX (`:1991`). No viaja el `AlertDialog` de `:2995-3012`, la bandera `confirmingStarsPayment` de
`:2979` con su frase de `:2985`, el `schedule()` de `:3016` ni la cadena de `:3005` —se funde con la de `:2992`
porque no hay espera entre las dos revalidaciones—, y el andamio no finge el cobro: cae en su rechazo de
`preview.ts:2571`. Diez pruebas en `web-stars.test.ts` (43) y diecisiete en `rondaDY.test.ts`. Totales tras la
ronda: 346 nombres RPC, 20 pendientes y 29 sin brazo —las tres órdenes pasan a tener brazo—, 1316 Vitest en
`apps/api`, 3683 en `apps/mobile-ui`, 65 en `packages/telegram`, 17 en `apps/edge`, los cuatro `tsc` limpios y el
cribado de citas en sus 24 podridas · 4 huecos · 5 amb-pedidas de siempre. No hay commit, ni despliegue, ni
escrituras probadas con una cuenta real.

La ronda DZ abre la puerta del chat secreto, que la pantalla ofrecía y el puente negaba: `App.tsx:814` manda
`chat.secret` desde el diálogo de nueva conversación, `App.tsx:815` pinta el cuadro de seguridad con
`chat.secretState` y `chat.fingerprint`, `PeerProfile.tsx:62` y `PeerProfile.tsx:124` los leen en la ficha,
`Inbox.tsx:99` pone el candado e `InboxTabs.tsx:11` filtra por ellos; la clave no estaba en `rpc.ts` y toda fila
secreta salía como no disponible. Android son cinco piezas y ninguna consulta —`BridgePolicy.java:14`,
`NativeBridge.java:511`, las dos negativas de `TdSession.java:729`, el cache declarado en su `:32` y llenado por el
`UpdateSecretChat` de su `:317`, leído por `:728` y tirado en `:340`, la guarda de `TdSession.java:733` sobre
`ChatAccessPolicy.java:7` y la proyección de `NativeSnapshot.java:120`— y la web las copia: `web-secret.ts` con
`secretReady`, los tres estados y la huella de treinta y dos pares; el cache en `tdlib.ts:538` con su aviso en
`tdlib.ts:1259` y su limpieza en `tdlib.ts:1806`; la fila proyectada en `tdlib.ts:413` y las tres decisiones de
disponibilidad, escritura y razón en `tdlib.ts:344`, `tdlib.ts:355` y `tdlib.ts:361`; la guarda de
`web-catalog.ts:130` recibiendo la fila por `web-catalog.ts:128` desde `web-operations.ts:3842`; y el brazo en
`web-operations.ts:1215` y `web-operations.ts:4858`, declarado en `rpc.ts:13` y despachado en `rpc.ts:493`. No
viaja `session.open` de `NativeBridge.java:511` —es el mismo `openChat` de `chat.find`—, ni la autodestrucción del
contenido temporal, ni las negativas fieles de la familia (encuestas, historias, galería, listas de tareas, bots
inline y denuncias sobre un secreto), y el andamio no finge la creación. Diez pruebas en `web-secret.test.ts`,
ocho en `tdlib.test.ts` (74), tres en `web-state.test.ts` (68) y catorce en `rondaDZ.test.ts`. Totales tras la
ronda: 347 nombres RPC, 20 pendientes y 28 sin brazo —la orden pasa a tener brazo—, 1334 Vitest en `apps/api`,
3697 en `apps/mobile-ui`, 68 en `packages/telegram`, 17 en `apps/edge`, los cuatro `tsc` limpios y el cribado de
citas sin moverse. No hay commit, ni despliegue, ni escrituras probadas con una cuenta real.

La ronda EA lleva WR IA al navegador, que era el único nombre de la pantalla de asistente sin transporte:
`Panels.tsx:5` llama `assistant.status`, `assistant.consent` y `assistant.send` y `App.tsx:465` pregunta el estado
al abrir la pestaña, igual que `MainActivity.java:162`; Android son `AssistantController.java` entero —la `BASE` de
su `:19`, el `Sin comprobar` de su `:28`, la puerta de `busy` de su `:37`, las cuatro palabras y los doscientos
caracteres de modelo de su `:45`, los cinco rótulos de su `:47`, `:48`, `:59`, `:79` y `:95`, la ventana de ocho de
su `:55`, las tres propuestas de ochenta y cinco mil de su `:69-72`, el `turns.clear()` de su `:77`, los veinte
segundos de su `:96` y el viaje sin redirecciones, con `Accept`, `Cache-Control` y ciento noventa y seis kilobytes
de su `:99-117`—, los diez turnos y los topes de `AssistantPayload.java:14` y `:17`, el fotograma de seis campos de
`NativeSnapshot.java:42`, las tres ramas sin cuenta de `NativeBridge.java:882-884`, el `assistant.clear()` de su
`:533` y los cuatro nombres declarados en `BridgePolicy.java:12`. La web los copia en `web-assistant.ts`, declarados
en `web-browser.ts:17` y despachados por su `:36`, pegados al fotograma de `state` en `httpPort.ts:157` y tirados al
cerrar sesión en `httpPort.ts:78`; el servicio ya existía en los dos transportes (`app.ts:35` y `:39` del api,
`index.ts:163` del Worker). No viaja `native.assistant` de `NativeBridge.java:886` —abre la pantalla donde viven las
notas cifradas de `AssistantNotes.java:18`—, ni las propuestas confirmadas, que `contract.ts:210` no tiene dónde
ponerlas, ni el historial a disco: en Android lo pierde el proceso y en la web la recarga, que es la misma promesa
del comentario de `AssistantController.java:17`. Diecinueve pruebas en `web-assistant.test.ts`, once en
`rondaEA.test.ts`, y la tabla de `citasNativas.test.ts` pasa de 161 filas a 166 con las tres ramas del asistente, la
de `native.assistant` y la del `logout`. Totales tras la ronda: 347 nombres RPC, 20 de navegador, 17 pendientes y 25 sin brazo, 1334 Vitest en
`apps/api`, 3727 en `apps/mobile-ui`, 68 en `packages/telegram`, 17 en `apps/edge`, los cuatro `tsc` limpios, el
cribado de citas en sus 24 podridas · 4 huecos · 5 amb-pedidas y la paridad saliendo en verde sin tocar el Worker,
porque los tres nombres son de navegador y no de `TG_METODOS`. No hay commit, ni despliegue, ni escrituras probadas
con una cuenta real.

**EB: la puerta de los complementos locales se guarda en el propio aparato** —`plugin.permission` era la orden que la pantalla llevaba rondas leyendo sin que nadie la escribiera:
`BetaPanels.tsx:26` pinta el interruptor con `state.permissions`, `App.tsx:1282` pide confirmación antes de mandarla
y `contract.ts:210` tiene el campo, pero el gateway no proyecta `permissions` y la orden no estaba en ningún
transporte, así que el panel se quedaba en «Activar con permisos» para siempre. En Android es una preferencia:
`NativeBridge.java:880` hace `requireAccount()`, corta el nombre a veinte caracteres con
`BridgePolicy.text(p,"plugin",20)`, niega lo que no sea `notes` o `replies`, escribe
`plugin.<cuenta>.<complemento>`, llama a `schedule()` y responde `true`; `NativeSnapshot.java:40` proyecta las dos
booleanas y `NativeSnapshot.java:85` las lee con `session.selfId>0` delante, que es la forma de decir «sin cuenta no
hay nada concedido». La web lo copia en `apps/mobile-ui/src/web-plugins.ts`: un mapa con las cuentas por dentro en su
almacén local, leído una vez por visita y escrito solo al conceder, con el mismo `value === true` (lo que no es `true`
a secas revoca) y el mismo rechazo genérico de `NativeBridge.java:167` cuando el nombre no vale. La cuenta se la
presta el propio fotograma: `httpPort.ts:157` toma `result.selfId` y pega `permissions` a la respuesta de `state`, y
`httpPort.ts:78` limpia el espejo al cerrar sesión sin borrar el archivo, igual que Android conserva la preferencia
mientras no se revoque. Declarada en `web-browser.ts:17` y enrutada en `web-browser.ts:36`. Once pruebas en `web-plugins.test.ts` y catorce en
`rondaEB.test.ts`, y la tabla de `citasNativas.test.ts` llega a 168 filas con las dos
ramas nuevas del puente. Totales tras la ronda: 347 nombres RPC, 21 de navegador, 16 pendientes y 24 sin brazo, 1334
Vitest en `apps/api`, 3752 en `apps/mobile-ui`, 68 en `packages/telegram`, 17 en `apps/edge`, los cuatro `tsc` limpios
y el cribado de citas en sus 24 podridas · 4 huecos · 5 amb-pedidas. Windows sigue sin brazo, y ahora lo dice el
aviso: `desktopScope.ts` añade la línea «conceder los permisos de las herramientas locales», así que la puerta de BK
niega la orden en el andamio bajo escritorio con la frase del host. No viajan `notes.read`, `notes.write` ni
`notes.clear` (`NativeBridge.java:881`), que en la web resuelven contra el almacén de la sesión del gateway, y no se
añade superficie nueva: sin `fetch`, sin rutas del aparato y sin un `true` de adorno. No hay commit, ni despliegue, ni
escrituras probadas con una cuenta real.

**EC: el bloqueo de la app se guarda en el navegador** —`security.lock`, `security.timeout` y `security.lockNow` se
resolvían en Android contra `AppLock.java`, y en la web nadie proyectaba `security`: el fotograma salía con el `EMPTY`
de `contract.ts:248` y `SettingsPage.tsx:131` enseñaba «Configura un PIN, patrón o contraseña en Android» con el
interruptor soldado, porque `native` (`bridge.ts:10`) es falso en el navegador y no existía ninguna pantalla de
bloqueo. Lo que se copió es la máquina, no la credencial: los cuatro plazos de `AppLock.java:12` y su rechazo del `:48`,
el `unlocked` que se pierde al morir el proceso (`:19`), el `backgroundAt` (`:22`) con el que `activityStarted` (`:85`)
mide la vuelta y `activityStopped` (`:98`) marca la salida, la regla de `enabled` de `:26-28` y la reparación de
`:104-113`. Como el navegador no puede abrir el `BiometricPrompt` ni el `KeyguardManager` de `AppLockScreen.java:163`,
la puerta es propia: un código de cuatro a ocho cifras guardado hash y sal en `localStorage`
(`web-security.ts:95`, `:39`), con `biometric` siempre en `false` y su aviso a la vista. `securityFrame` devuelve las
cuatro claves de `AppLock.java:115-120` más un `locked` que Android no proyecta y por eso es opcional en
`contract.ts:4`; `securityOperation` sirve las tres ramas con las dos negativas del puente (`NativeBridge.java:570`,
`:571`, `:572`), `repara` copia `disableIfUnavailable` y `watchSecurity` lee el `visibilitychange` de la pestaña. La
pantalla nueva es `AppLockScreen.tsx`, montada en `App.tsx:1285` por encima de todo y registrada en la pila de
`dialogs.tsx` para que el botón atrás no cierre lo de debajo. El fotograma lo lleva `httpPort.ts:157` y lo engancha su
`:138`; el transporte declara las tres en `web-browser.ts:17` y las enruta en su `:36`; `SettingsPage.tsx:131` deja de
estar soldado bajo `platform=web`, abre el campo del código y `:137`/`:138` dicen cada cosa en su idioma. Catorce
pruebas en `web-security.test.ts` y diecisiete en `rondaEC.test.ts`, y la tabla de `citasNativas.test.ts` llega a 171
filas con las tres ramas del puente. Totales tras la ronda: 347 nombres RPC, 24 de navegador, 16 pendientes y 22 sin
brazo, 1334 Vitest en `apps/api`, 3783 en `apps/mobile-ui`, 68 en `packages/telegram`, 17 en `apps/edge`, los cuatro
`tsc` limpios y el cribado de citas en sus 24 podridas · 4 huecos · 5 amb-pedidas. Windows sigue sin brazo —en
`TelegramService.cs` no hay ninguna rama `"security.`— y `desktopScope.ts` lo declara. No viaja la credencial del
aparato, ni el código fuera del navegador, ni una sola orden a Telegram: el bloqueo es de la ventana, no de la cuenta.
No hay commit, ni despliegue, ni escrituras probadas con una cuenta real.

**ED: la historia se arma en el navegador y se publica en el gateway** —`story.create.photo` y `story.create.video`
los declara `BridgePolicy.java:25` y los atiende `NativeBridge.java:447`/`:448`, pero en la web no existía ningún
transporte que los conociera: la pantalla los nombraba dentro de un ternario, la criba los contaba entre los
«declarados sin brazo» y el puente contestaba su rechazo de siempre. Android parte el viaje en dos —primero el aparato elige,
prepara y sube; después el `PostStory`— y la web lo parte igual: `web-story.ts` (135 líneas) es la mitad del
navegador, `StoryComposer.tsx` (89) el diálogo de `NativeBridge.java:453-461` y `web-stories.ts` (154) la mitad del
gateway, montada en `web-operations.ts:3979` y declarada en `rpc.ts:13`/`:293`. Del procesador de foto se copia la
matemática, no una interpretación: `createImageBitmap` con `imageOrientation:'from-image'` endereza el EXIF sin
matriz propia (`web-story.ts:58`), el recorte centrado a la razón 1080/1920 sale con el `Math.floor` de
`StoryPhotoProcessor.java:42` —de un panorama de 3000 × 2000 se quedan 1125 × 2000 desplazados 937 píxeles— y la
escalera de calidad 90 → 80 → 70 → 60 se detiene donde se detiene Android, con su techo de diez megas y su rechazo
escrito (`:98-100`). El vídeo se sube tal cual, como lo copia `VideoStoryProcessor.java:41-46`, y la duración viaja
sin redondear (`web-attachments.ts:121` guarda `exact` aparte del entero que se anuncia al gateway) para que un clip
de 0,6 s se rechace igual que en `:62`. Lo que el navegador no puede saber se dice en la pantalla en vez de
fingirse: si el MP4 tiene pista de audio lo pregunta la casilla «Publicar sin sonido» (`VideoStoryProcessor.java:56`
es un metadato del aparato) y el aviso del diálogo cambia la frase de `NativeBridge.java:460` «Nada se envía a
servidores de WRGram» —cierta en el teléfono, falsa aquí— por la del archivo que sube al gateway solo para
publicarse y sale de su cola cuando caduca. En el gateway se copian las siete negativas de `storyPostLimit` (`:452`)
traducidas, el `AreaPosition` de `:471`, la audiencia pre-marcada de `:458` y el margen de `:485` que no borra el
archivo: el vale queda anotado como gastado para que ese margen no sirva de doble publicación, y si Telegram falla
el vale sigue vivo, como el botón que `:478` vuelve a habilitar. Dieciséis pruebas en `web-stories.test.ts`, catorce
en `web-story.test.ts` —donde se comprueba también que el navegador decodifica una sola vez— y treinta y una en
`rondaED.test.ts`, diez de ellas del formulario. Totales tras la ronda: 349 nombres RPC, 24 de navegador, 16
pendientes y 20 sin brazo, 1350 Vitest en `apps/api`, 3828 en `apps/mobile-ui`, 68 en `packages/telegram`, 17 en
`apps/edge`, los cuatro `tsc` limpios y el cribado de citas en sus 24 podridas · 4 huecos · 5 amb-pedidas. Las 171
filas de `citasNativas.test.ts` no crecen: los renglones 447-487 del puente son manejadores, no ramas de despacho.
La criba necesitó su propia reparación —sus regex de armados solo contaban el `case` que empieza renglón y el brazo
nuevo va pegado a otro en la misma línea— y se dejó la nota en el script. Windows sigue sin brazo
(`TelegramService.cs:426-429` lo dice en un comentario) y `desktopScope.ts` lo declara. No se publicó ninguna historia
contra una cuenta real: la ronda se queda en el despacho simulado y en el orquestador falso.
No hay commit, ni despliegue, ni escrituras probadas con una cuenta real.

## Los nombres que siguen fuera del puente, uno por uno

Medido con `node scripts/check-web-parity.mjs --json` después de la ronda EO: **13
pendientes** —los llama la interfaz compartida y no están declarados en ningún
transporte— y **14 nombres que Android declara y la interfaz comparte** sin brazo web.
Los catorce son los trece más uno que solo aparece citado en cadena, y se
reparten en tres grupos con su evidencia. La criba cuenta la cadena literal, no si la
pantalla la deja pulsar, así que se dice debajo cuáles no se disparan nunca desde el
navegador.

**Ya servido, con otra orden (2).** No son huecos: la petición tiene brazo, solo que con
otro nombre. `groups.banned` es el caso claro —`NativeBridge.java:586` lo despacho con
`bannedMembers`, pero el panel de miembros de la interfaz compartida pide
`groups.members.page` con el filtro `banned`, que viaja por `web-operations.ts` y sale
proyectado igual—, y `media.play` es el reproductor nativo del archivo ya bajado: en la
web ese archivo se reproduce del stream (`MediaView.tsx:193`) y se guarda con
`media.export`, declarada en `web-browser.ts:6`. `media.open` ya no está en este grupo:
desde EO tiene su propio brazo de navegador, la misma URL autenticada abierta en una
pestaña (`web-browser.ts:94`).

**De aparato, de sistema operativo o de la tienda (12).** La web no puede prometerlos y
no los declara, que es lo que distingue este proyecto de devolver `true`. Cuatro son el
cauce de Google Play: `updates.check`, `updates.complete`, `updates.open` y
`updates.start`, que llaman a `checkPlayUpdate()`, `completePlayUpdate()`,
`openPlayStore()` y `startPlayUpdate()`. Tres son las cuentas del aparato
(`accounts.add`, `accounts.remove`, `accounts.switch`, con `changeAccount(slot)` por
debajo), que en la web son una sesión por cookie. Dos leen la agenda del sistema
(`contacts.sync.set`, `contacts.sync.now`, con `hasContactsPermission()` delante). Y
tres son la ventana o el sistema: `call.open` (`openVoiceCall`, que necesita la pila de
voz de Android), `native.settings` (`showSettingsSupport()`, la pantalla de ajustes del
sistema) y `native.assistant`, que abre la pantalla nativa donde viven las notas cifradas
en `getNoBackupFilesDir()` (`AssistantNotes.java:18`). `app.background` ya no cuenta
aquí: desde EN la web lo resuelve saliendo de la app (`web-browser.ts:48`), que es lo
único que una pestaña puede hacer.

**Deberes reales, con su trabajo descrito (0).** Ya no queda ninguno: lo que estaba
era `share.import`, y desde EI entra por el Web Share Target de la manifest
(`apps/mobile-ui/public/manifest.webmanifest`), se guarda en la bandeja IndexedDB del
servicio (`apps/mobile-ui/public/sw.js`, segunda mitad del archivo) y sube al gateway
como vales suyos (`apps/mobile-ui/src/web-share.ts` y el brazo de `web-operations.ts`),
sin que ninguna ruta del visitante cruce el cable. Salieron antes de esta lista las dos
ramas del bloqueo que EC escribió en su puerta local del navegador, sin tocar Telegram, las
dos de la historia que ED partió en un lienzo del navegador y un `PostStory` del gateway, el
acceso por QR, que EF cerró por el lado del servidor —no hace falta una cámara que lea un
enlace ajeno, basta con dibujar el `link` que TDLib ya devuelve: `web-qr.ts` lo pinta y
`authenticate.qr` deja de estar apartado—, y `notifications.enable`/`notifications.disable`,
que desde EH llevan Web Push corriente con su VAPID en el gateway (`apps/api/src/telegram/web-push.ts`),
su suscripción en el navegador (`apps/mobile-ui/src/web-push.ts`) y su fila en `public/sw.js`.
Nada de esto se ha ocultado devolviendo éxito: mientras no haya
brazo, la orden no está en `WEB_METHODS` y el visitante recibe la negativa de siempre.

**Cómo suenan los trece pendientes.** Son los que la criba encuentra escritos como
cadena literal de `run`/`request` fuera de todo transporte: los doce de aparato más
`media.play`. Tres de ellos
no llegan a dispararse nunca desde el navegador porque la propia pantalla los apaga o los
esconde: `call.open` cuelga de `native&&!desktop` (`App.tsx:1267`), `media.play` de
`nativePlayer` (`MediaView.tsx:121`, y su botón de `:212` pide lo mismo), `updates.check` de un
`disabled={!native…}` (`SettingsPage.tsx:246`). Entre los que
sí se disparan y reciben la negativa de siempre están `native.assistant` (`Panels.tsx:5`),
`native.settings` y `accounts.switch`, que es donde queda el trabajo de
interfaz si algún día se intentan. `app.background` ya no está: desde EN la pestaña obedece
el «Salir» yéndose de la app, y los dos botones de `authenticate.qr`, que hasta EF colgaban
de un `!web` (`App.tsx:1593`), ya no cuentan aquí: tienen brazo y pintan su código.

## Comprobación y futura publicación

`pnpm check` valida tipos, pruebas, ambos bundles públicos y el inventario.
Las pruebas de miniaturas incluyen bytes binarios atravesando el Worker,
sesión obligatoria, ids no concedidos, límites, aislamiento del directorio,
rechazo de HTML/SVG y exclusión de contenido temporal. También se comprobó
la carga inicial de chats tras autenticar: no depende de que el usuario
cambie de lista para arrancar.

Antes de publicar con autorización hay que actualizar **también la API del
miniPC** y `packages/telegram`, no solo los assets del Worker: el servidor
publicado todavía no tiene los módulos nuevos ni la ruta de imágenes.
Conservar `.env`, la clave de cifrado, la cookie y las bases existentes;
reiniciar el proceso de forma controlada, comprobar la API y después
desplegar el Worker. El hostname y los secretos Access no necesitan cambiar.
