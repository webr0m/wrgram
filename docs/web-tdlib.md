# Cliente web con TDLib

El modo web real usa **TDLib oficial en el servidor**. El navegador no ejecuta TDLib, no recibe `TELEGRAM_API_HASH` y no guarda claves de sesión. La interfaz la pone `apps/mobile-ui` —la misma que Android y Windows— sobre un puerto `fetch`, y el servidor traduce cada mensaje de ese contrato a una llamada TDLib.

> Estado: cliente personal del propietario. Sigue desactivado por defecto (`WRGRAM_TELEGRAM_WEB=0`) y la persistencia es opt-in; antes de abrirlo a más de una cuenta hay que revisar privacidad, aislamiento, cifrado, retención y términos de Telegram, y los límites de la sección «Límites de esta etapa».

## Arquitectura

```text
Navegador
  │  cookie HttpOnly + SSE + JSON
  ▼
Worker de Cloudflare (wrgram.webrom.cc)
  │  sirve /app/ y reenvía /api/v1/telegram/*  ← sólo credenciales de máquina
  ▼
túnel → Fastify /v1/telegram (el miniPC del propietario)
  │  sesión aislada, límites, validación, errores seguros
  ▼
tdl + tdjson (TDLib oficial)
  │  una base cifrada por sesión
  ▼
Telegram
```

- `apps/api/src/telegram/tdlib.ts`: cliente TDLib, inicio de sesión, mapeo de chats/mensajes, actualizaciones y cierre seguro.
- `apps/api/src/telegram/sessions.ts`: tokens, cookies, caducidad, límites y limpieza de bases.
- `apps/api/src/telegram/routes.ts`: rutas HTTP y SSE.
- `apps/api/src/telegram/rpc.ts`: la lista `WEB_METHODS` (`rpc.ts:11`) que el verbo `/rpc` admite; lo que no está en ella se rechaza por nombre (`rpc.ts:83`), nunca en silencio.
- `apps/api/src/telegram/web-store.ts`: estado de chats y mensajes por sesión, con el paso de autenticación que fija `setAuth` (`web-store.ts:27`).
- `packages/telegram/src/web-state.ts`: proyector puro `LiveChat`/`LiveMessage` → `State` (`web-state.ts:47`); es el mismo `State` que pintan Android y Windows.
- `apps/mobile-ui/src/httpPort.ts`: el `NativePort` del navegador — `fetch` contra el gateway, mismo contrato que el puente de Android y Windows.
- `apps/mobile-ui/src/web-boot.ts`: instala ese puerto en `window.WRGramNative` cuando la página no tiene puente nativo.
- `apps/edge/src/index.ts`: el Worker — assets, `/api/health`, IA, GIFs y el reenvío de las rutas de cuenta al túnel (`index.ts:122`).
- `apps/web/src/features/telegram/tdlibApi.ts`: cliente directo del andamio de `apps/web` (la vista de prueba, no el cliente de `/app/`).
- `apps/web/src/features/telegram/TelegramServerView.tsx`: inicio de sesión web de esa misma vista de prueba.

Cada sesión crea su propio cliente TDLib, su propia base de datos y su propia carpeta de archivos. TDLib usa una clave de cifrado de 32 bytes; con la persistencia apagada es aleatoria y solo vive en la memoria del proceso, y con ella encendida se deriva del secreto de entorno (`tdlib.ts:540-542`).

## El puente del navegador (`/app/`)

`/app/` sirve el bundle de `apps/mobile-ui` —la interfaz que ya consumen Android y Windows—, no una segunda implementación. `apps/web/vite.config.ts:24` lo copia a `dist/app` al cerrar el build, y el bundle se compila con `base: './'` (`apps/mobile-ui/vite.config.ts:10`) para funcionar bajo cualquier prefijo.

El puente se instala antes de la primera sentencia: `main.tsx:1` importa `web-boot` el primero porque el puente engancha `onmessage` y dispara su `state` durante la evaluación del módulo (`web-boot.ts:12`).

Qué hace cada mensaje, medido sobre `httpPort.ts`:

1. `connect` (`httpPort.ts:67`) y `logout` (`httpPort.ts:76`) son **rutas**, no verbos del rpc: abren y cierran la cookie de sesión antes de que el rpc la exija.
2. Todo lo demás viaja por `POST /v1/telegram/rpc` (`routes.ts:283`) con el `id`, el `method` y los `params` tal cual, y la respuesta se entrega al puente sin tocarla. Un método que el gateway no tiene se devuelve con `name: 'metodo_no_implementado'`, no con un silencio.
3. `state` (`httpPort.ts:86`) sondea primero `GET /v1/telegram/session`, una vez por arranque: `/session` está limitado por dirección y el puente pregunta en cada reintento.

**El stream de avisos vive con la sesión, no con la página.** `GET /v1/telegram/updates` (`routes.ts:300`) exige la cookie, y un `EventSource` que el servidor rechaza con 401 el navegador lo da por muerto para toda la vida de la página: abrirlo en el arranque dejaba al cliente sin otro canal que el primer frame de `connect`. Por eso solo se crea cuando hay sesión —en `connect` (`httpPort.ts:71`) y en una recarga con sesión viva (`httpPort.ts:90`)— y se cierra con `logout` (`httpPort.ts:79`) y con `close()` (`httpPort.ts:104`).

**El único portador del avance de autenticación es el frame `auth` del SSE.** El cliente TDLib nace con el paso `starting` (`tdlib.ts:500`) y avanza solo cuando Telegram responde; ese avance sale al exterior como `{ type: 'auth' }` (`tdlib.ts:846`). El puente lo traduce a `{ event: 'state', state: { auth: paso } }` (`httpPort.ts:132`) y la pantalla lo pinta sin una segunda regla, porque el paso viaja tal cual desde el `WebState`. Sin ese frame la interfaz se queda en «Preparando conexión segura…» para siempre, con o sin credenciales.

Los avisos de conexión del SSE (`{ type: 'connection' }`) **no** se mapean al estado: el proyector decide `online` por su cuenta y inventar aquí una segunda regla sería peor que dejar la suya.

## Flujo

El puente de `/app/` sólo llama a cuatro rutas: `POST /v1/telegram/session` (`httpPort.ts:27`), `POST /v1/telegram/session/logout` (`httpPort.ts:28`), `POST /v1/telegram/rpc` (`httpPort.ts:39`) y `GET /v1/telegram/updates` (`httpPort.ts:40`). Las rutas de teléfono, código, contraseña, chats y lectura las usa el andamio de `apps/web` (`tdlibApi.ts:75`); son el mismo gateway y la misma sesión TDLib, sólo que por otro verbo.

1. `POST /v1/telegram/session` crea una sesión y una cookie `HttpOnly`, `SameSite=Strict` (y `Secure` en producción). `/app/` la pide con `connect` y la reutiliza en cada recarga.
2. `POST /v1/telegram/login/phone` envía el número a TDLib. Nuestro código no lo guarda en el estado de la sesión ni lo registra; TDLib lo conserva dentro de su base cifrada mientras la sesión exista. `/app/` lo manda por el verbo `authenticate` del rpc (`rpc.ts:13`).
3. `POST /v1/telegram/login/email`, desde la ronda EJ: si la cuenta pide correo, es `setAuthenticationEmailAddress` (`TdSession.java:540`) y el paso al que se entra después no lo decide el cliente —puede ser `emailCode`, `code` o `password`—.
4. `POST /v1/telegram/login/email-code`, también de EJ: el código del correo viaja envuelto en `emailAddressAuthenticationCode` (`:543-544`), que es la forma que TDLib espera. La máscara del buzón y el largo del código salen del `code_info` del paso (`NativeSnapshot.java:21`) y llegan al navegador dentro del fotograma de estado.
5. `POST /v1/telegram/login/code` verifica el código y, si hace falta, pasa a contraseña 2FA.
6. `POST /v1/telegram/login/password` completa la verificación en dos pasos.
7. `GET /v1/telegram/chats` y `GET /v1/telegram/chats/:id/messages` devuelven páginas del contrato `LiveChat`/`LiveMessage`.
8. `POST /v1/telegram/chats/:id/messages` envía texto solo si la conversación lo permite.
9. `POST /v1/telegram/chats/:id/read` y `/typing` confirman lectura y estado de escritura.
10. `GET /v1/telegram/updates` mantiene un flujo SSE con mensajes nuevos, ediciones, borrados, lecturas y estado de conexión. Al conectar envía un `state` marcado como `snapshot`; el puente HTTP lo aplica como fotograma autoritativo para retirar los chats, mensajes e IDs multimedia obsoletos sin borrar las claves propias del navegador.
11. `POST /v1/telegram/session/logout` cierra TDLib, intenta revocar la autorización en Telegram, destruye la base y borra la carpeta.

En `/app/` los pasos 7 a 9 viajan como `chats.list`, `chats.more`, `chat.open`, `history.older`, `history.refresh`, `chat.read`, `send.text` y `typing`, y la respuesta la proyecta `web-state.ts:47` antes de llegar a la interfaz. Los cinco de acceso viajan todos por el mismo verbo `authenticate` (`rpc.ts:85-102`): el paso lo lee el gateway de su propio estado y el navegador solo manda el valor.

## Seguridad aplicada

- `api_hash` solo en el proceso del servidor. La web nunca lo recibe ni lo solicita.
- Token de sesión de 32 bytes; el servidor guarda únicamente su hash SHA-256.
- Cookie `HttpOnly`, `SameSite=Strict`, `Path=/`; `Secure` obligatorio con HTTPS.
- Las escrituras exigen la cabecera `X-WRGram-Client: web` y un `Origin` del mismo host. Sin CORS.
- Base TDLib cifrada. Con la persistencia apagada la clave es aleatoria por sesión y solo vive en la memoria del proceso; con ella encendida se deriva del secreto de entorno y tampoco se escribe en disco (`tdlib.ts:540-542`).
- Con la persistencia apagada, al arrancar se eliminan las bases huérfanas: sin la clave en memoria no se pueden abrir (`sessions.ts:70`).
- Al cerrar sesión se intenta `logOut`, se cierra TDLib y se borra la carpeta con reintentos. Si no hay red, la base local se borra igualmente; la autorización puede quedar visible en **Dispositivos** de Telegram y debe revocarse allí.
- Límites por IP, por sesión y por minuto. Máximo de conexiones SSE por sesión.
- Los registros HTTP no incluyen cuerpos; se redactan cookies y `Authorization`. No se registran teléfono, códigos, contraseñas, textos ni perfiles. No actives `DEBUG=tdl:*` en producción: la depuración de `tdl` puede volcar actualizaciones completas.
- Los errores de TDLib se traducen a mensajes seguros; no se devuelve el objeto original.
- Sesiones no autenticadas caducan a los 15 minutos por defecto; autenticadas, a las 24 horas de inactividad.

## Configuración

En `.env` de la raíz:

```dotenv
TELEGRAM_API_ID=...
TELEGRAM_API_HASH=...
WRGRAM_TELEGRAM_WEB=1

# Opcionales
WRGRAM_TELEGRAM_DATA_DIR=D:\datos\wrgram-tdlib
WRGRAM_TELEGRAM_SECURE_COOKIES=1
WRGRAM_TELEGRAM_SESSION_TTL_MINUTES=1440
WRGRAM_TELEGRAM_AUTH_TTL_MINUTES=15
WRGRAM_TELEGRAM_MAX_SESSIONS=20
WRGRAM_TELEGRAM_MAX_SESSIONS_PER_IP=3
WRGRAM_WEB_ORIGIN=https://wrgram.webrom.cc
# Persistencia entre reinicios: las dos van juntas. Sin clave no hay persistencia
# (config.ts:90) porque una base escrita con una clave que ya no existe es basura.
# WRGRAM_TELEGRAM_PERSIST=1
# WRGRAM_TELEGRAM_DB_KEY=...   # secreto de 32 bytes en base64url; nunca al repositorio
# Solo si hay un proxy inverso de confianza que fije X-Forwarded-For.
# WRGRAM_TRUST_PROXY=1
# Avisos push (ronda EH). Sin ellas el gateway se genera su par por sesión y
# guarda vapid.json con el mismo 0600 que su base; con ellas puestas, la
# identidad es la misma para todo el despliegue. La privada nunca sale del disco.
# WRGRAM_VAPID_PUBLIC_PEM=...    # SPKI, se le da al navegador
# WRGRAM_VAPID_PRIVATE_PEM=...   # PKCS#8, solo firma el sobre; \n literal vale
# WRGRAM_VAPID_CONTACT=https://wrgram.webrom.cc/   # el `sub` que exige RFC 8292
```

`WRGRAM_TELEGRAM_DB_KEY` es lo que hace que la persistencia signifique algo: la clave de cifrado de la base se deriva con HMAC-SHA256 de ese secreto y el hash de la cookie (`tdlib.ts:541`), así que la misma cookie sobrevive a un reinicio del proceso (`sessions.ts:138`) y una cookie robada sin el secreto no abre nada. El token de sesión viaja en la cookie; el servidor guarda solo su SHA-256 (`sessions.ts:13`). Si el secreto cambia, las bases anteriores se tiran: TDLib rechaza la clave derivada y `tdlib.ts:878` lo convierte en paso `unsupported`, `sessions.ts:155` purga la carpeta y el navegador vuelve a pedir el teléfono.

`TELEGRAM_API_HASH` no debe copiarse a `VITE_*`, a un asset, a una captura ni a un mensaje. `pnpm build` revisa que no aparezca en los artefactos web conocidos.

## Ejecutar en local

Requisitos: Node.js 22.12+ y las dependencias nativas de `prebuilt-tdlib` para tu plataforma. En Windows se usa `tdjson.dll`; en Linux, `libtdjson.so`; en macOS, `libtdjson.dylib`.

```sh
pnpm install
pnpm dev:api     # API en http://127.0.0.1:3001
pnpm dev         # landing + andamio en http://127.0.0.1:5173
```

Con `pnpm dev` el navegador habla con el andamio de `apps/web` (la vista **Conectar Telegram → Abrir cliente web con TDLib (beta)**, que sólo se incluye en desarrollo o con `VITE_WRGRAM_TELEGRAM_WEB=1`). El cliente real no vive ahí: el plugin que lo coloca es `apply: 'build'` (`apps/web/vite.config.ts:16`), así que `/app/` no existe en el servidor de desarrollo. Para probarlo hace falta un build y el Worker por delante:

```sh
pnpm build
node_modules/.bin/wrangler dev --ip 127.0.0.1 --port 8790 \
  --var TG_TUNNEL_URL:http://127.0.0.1:3001
```

Abre `http://127.0.0.1:8790/app/`. El Worker sirve el bundle y reenvía `/api/v1/telegram/*` a la API de `3001` (`apps/edge/src/index.ts:122`), que es el único sitio donde corre TDLib. En producción el reenvío no va a un puerto local sino al túnel del miniPC, y `wrangler.jsonc` ya manda `/api/*` al Worker antes que a los assets (`run_worker_first`), así que no necesita ningún cambio.

No introduzcas tu teléfono, código o contraseña en el chat del agente. Hazlo únicamente en la pantalla de WRGram.

## Endpoints

| Método | Ruta | Quién la llama | Uso |
| --- | --- | --- | --- |
| GET | `/v1/telegram/status` | andamio (`tdlibApi.ts:59`) | Indica si el modo está habilitado. |
| GET | `/v1/telegram/session` | ambos (`httpPort.ts:107`) | Estado de la sesión y paso de autenticación. |
| POST | `/v1/telegram/session` | ambos (`httpPort.ts:68`) | Crea la sesión y la cookie. |
| POST | `/v1/telegram/session/logout` | ambos (`httpPort.ts:77`) | Revoca y destruye la sesión. |
| POST | `/v1/telegram/rpc` | `/app/` (`httpPort.ts:111`) | Único verbo del cliente web: `id`, `method` y `params` hacia el puente. |
| POST | `/v1/telegram/login/phone` | andamio (`tdlibApi.ts:75`) | Envía el número. |
| POST | `/v1/telegram/login/email` | gateway (`routes.ts:218`), desde EJ | Envía el correo cuando la cuenta lo pide. |
| POST | `/v1/telegram/login/email-code` | gateway (`routes.ts:231`), desde EJ | Verifica el código del correo. |
| POST | `/v1/telegram/login/code` | andamio (`tdlibApi.ts:79`) | Verifica el código. |
| POST | `/v1/telegram/login/password` | andamio (`tdlibApi.ts:83`) | Verifica la contraseña 2FA. |
| GET | `/v1/telegram/chats?cursor=` | andamio (`tdlibApi.ts:190`) | Página de conversaciones. |
| GET | `/v1/telegram/chats/:chatId/messages?cursor=` | andamio (`tdlibApi.ts:195`) | Página de historial. |
| POST | `/v1/telegram/chats/:chatId/messages` | andamio (`tdlibApi.ts:200`) | Envía texto. |
| POST | `/v1/telegram/chats/:chatId/read` | andamio (`tdlibApi.ts:208`) | Marca lectura hasta `maxId`. |
| POST | `/v1/telegram/chats/:chatId/typing` | andamio (`tdlibApi.ts:215`) | Envía o cancela escritura. |
| GET | `/v1/telegram/updates` | `/app/` + andamio (`httpPort.ts:128`) | SSE de actualizaciones. |

## Límites de esta etapa

- Solo texto saliente. Fotos, vídeos, documentos, stickers, encuestas, ubicaciones, contactos y botones se muestran como marcador y no se descargan.
- Canales de solo lectura. Foros y conversaciones especiales no permiten enviar.
- No hay chats secretos, llamadas, historias, edición avanzada de álbumes ni Mini Apps. *(Revisado el 30-11-2026 con la sesión del titular: la lista está vieja salvo en las llamadas. Los secretos viven en `apps/api/src/telegram/web-secret.ts`, las Mini Apps desde la ronda EN, los nueve brazos de los álbumes desde la FH, y de las historias la web abre la foto y rechaza el vídeo —renglón escrito abajo— y hoy no hay nada vivo que abrir.)*
- La compra de Premium durante el acceso no se admite: el paso cae en `unsupported` con su rechazo escrito (`tdlib.ts:1570-1575`). Los dos pasos de correo sí tienen viaje desde la ronda EJ —`setAuthenticationEmailAddress` y `checkAuthenticationEmailCode`, `TdSession.java:540` y `:543-544`— y traen al navegador la máscara del buzón y el largo del código que Android lee del `code_info` (`NativeSnapshot.java:21`). El registro nuevo y el acceso por QR lo tienen desde las rondas DZ y EF. El andamio de `apps/web` sigue despachando solo tres pasos (`TelegramServerView.tsx:140-146`), así que una cuenta que pida correo entra por `/app/`.
- La lista usa la lista principal de TDLib; los chats archivados pueden no aparecer y la paginación se detiene en 500 conversaciones por sesión.
- La sesión solo sobrevive a un reinicio del servidor si se activan las dos banderas juntas (`WRGRAM_TELEGRAM_PERSIST=1` + `WRGRAM_TELEGRAM_DB_KEY`); sin ellas `sessions.ts:70` borra las bases al arrancar porque su clave ya no existe y hay que volver a iniciar sesión. Con ellas encendidas, `sessions.ts:138-158` reabre la base de la cookie y el navegador no vuelve al teléfono.
- Con las dos banderas encendidas, un proceso **matado de golpe** (reinicio, caída, servicio parado a la brava) deja en `WRGRAM_TELEGRAM_DATA_DIR/sessions` las bases de las sesiones que no alcanzaron a cerrarse: `sessions.ts:70-73` solo limpia cuando `persist` está apagado y `sessions.ts:186-188` solo tira la base de una sesión no autorizada. Nadie reclaima esas carpetas si la cookie se perdió, y la autorización sigue viva en **Dispositivos** de Telegram hasta que se revoque a mano. Medido el 24-11-2026 en el miniPC: dos carpetas huérfanas de mis sondas con la cookie mal enviada; se borraron tras comprobar que ninguna llegó a autenticarse.
- El servidor puede leer los mensajes mientras la sesión está activa. Es un cambio de modelo respecto al modo local del navegador y exige actualizar la política de privacidad y la declaración de datos si se publica.

### Lo que `/app/` todavía no trae

Cerrado desde el corte 1, para que no se lea como pendiente: el «escribiendo…» remoto lo produce `updateChatAction` (`tdlib.ts:1313`, que llama a `web-store.ts:90`), las carpetas vienen de `updateChatFolders` (`tdlib.ts:1180-1186`) y se eligen con `folder:<id>` (`tdlib.ts:614-617`), el ocupado de la lista y el borde del historial salen del almacén (`web-store.ts:375` y `:382-383`), y la pantalla de acceso volvió a ofrecer «Reenviar código» y el inicio por QR: los dos con su brazo en el rpc (`rpc.ts:136` y `rpc.ts:140`) y sin bandera en `App.tsx:1593`. Desde la ronda EG también `sending` y `uncertain`: los lleva el almacén por chat (`web-store.ts:56-57`), los rodea el cuello de `executeWebOperation` (`web-operations.ts:1256-1281`), los cablea `tdlib.ts:2072-2075` y los proyecta `web-store.ts:399` para el chat abierto —igual que `NativeSnapshot.java:20`—, con sus cinco frases de duda (la quinta, la del catálogo, es la de `NativeCatalog.java:117`) y sus dos negativas cribadas en `apps/api/src/telegram/web-send.test.ts` y `apps/mobile-ui/src/rondaEG.test.ts`. Y desde EH, los tres nombres de `notifications`: el registro vive en `push.json` del directorio privado de la sesión (`apps/api/src/telegram/web-push.ts:233`), el sobre lo firma el gateway con VAPID y RFC 8291 (`:177`), la fila la pone `public/sw.js` con las dos frases fijas de `PushNotifications.java:45` —nunca el texto del mensaje— y el retrato que ve Ajustes mezcla el servidor con el permiso del navegador (`apps/mobile-ui/src/web-push.ts:82`). Lo que no se finge: no hay `TdApi.RegisterDevice`, porque la web no tiene token de Telegram que registrar, y no hay respuesta desde la notificación, porque Web Notifications no tiene el `RemoteInput` de `:56`. Y desde EK, la búsqueda de conversaciones pregunta a Telegram en lugar de recortar lo que ya estaba servido: los dos ámbitos del puente (`NativeBridge.java:3232-3254`) están escritos en `tdlib.ts:642-661` —`searchPublicChats` para el público (`:3240`) y `searchChatsOnServer` o `searchChats` según haya conexión (`:3241-3242`)—, con los mínimos de `:3238`, el techo de treinta filas de `:3249` y los dos topes de `BridgePolicy.text` (`:3234-3235`) repetidos en el brazo del despacho (`rpc.ts:124-136`); las cribas viven en `apps/api/src/telegram/tdlib.test.ts` y `apps/mobile-ui/src/rondaEK.test.ts`.
- El push web no está probado contra un servicio de avisos real: lo que se verificó es que el sobre es byte a byte el del ejemplo del RFC 8291 y que un descifrador independiente (`crypto.subtle`, en la prueba) lo abre. Falta la entrega con la pestaña cerrada, que necesita una suscripción de verdad.
- La pantalla de acceso distingue web y nativo: en web explica que la sesión cifrada vive en el servidor y que este se conecta a Telegram por el usuario (`App.tsx:1593`); el panel de información también avisa de que el servidor procesa el historial (`App.tsx:1282`).
- **La historia de vídeo se proyecta desde la ronda FI; la deuda de FH queda cerrada.** Lo que FH midió con la sesión del titular —`story.open` cerrando **400** `Este formato de historia todavía no está disponible.` sobre las dos historias del perfil— no venía del reproductor ni de `/media/:id`: venía de una guarda de una línea, `apps/api/src/telegram/web-extras.ts:241-245`, que devolvía `undefined` para todo contenido que no fuera `storyContentPhoto` y hacía que `openStoryValue` (`web-operations.ts:745-753`) se negara antes de llamar a `openStory`. Android tiene dos ramas y la web copiaba una. FI copia la otra: `storyVideoMedia`, al final de `packages/telegram/src/web-media.ts`, registra el archivo con el mime que el puente fija a mano —`media.register(video.video,"video/mp4","video","Video de historia")`, `NativeSnapshot.java:426`— y se lleva `video.thumbnail` y `video.minithumbnail` como `preview`, que es lo que `:427` protege con sus dos `media.protect`. Anunciado con `kind:'video'`, el identificador entra en la ficha de documento que `collectPublishedMedia` guarda para todo lo que no es imagen (`web-images.ts:418`) y `/media/:id` lo sirve por `stream` (`tdlib.ts:2163`), el brazo que no le pide a los bytes la firma de una imagen y por tanto no cae en el **415** de `:386`; el comentario viejo, que achacaba la negativa al 415 dando por hecho que la web no reproducía vídeo, estaba equivocado en el diagnóstico y en la cita —`web-images.ts:181` es el `retry()`, no el brazo de servicio—. La pantalla no necesitaba nada: `MediaView.tsx:64` ya pedía descarga para `video`, `:190` y `:193` ya montaban `<video>` con la carátula de `poster` y `:203` ya despachaba `renderVideo()`, así que el bundle sigue siendo el de Android. Lo que sigue sin demostrarse con la sesión del titular es el fotograma saliendo de Telegram: ver una historia propia exige **publicarla**, y esa escritura no está autorizada.

- **La lista de temas del foro sale proyectada desde la ronda FJ, y sus dos deudas quedan cerradas con la FK.** El `forum.topics` del gateway devolvía el objeto de TDLib mientras `<ForumTopics>` esperaba la lista que arma `NativeBridge.java:2349-2354`: el primer `[...topics]` del pintado lanza y la pestaña se queda negra. Lo que FJ no portó, y portó FK: una, la guarda `forumChat` del puente (`NativeBridge.java:2342-2348`, «Los temas solo existen en foros de supergrupos.» / «Este chat no es un foro.») —antes de FK la web dejaba resolver el motivo a TDLib con su propio rechazo y el `run` de la interfaz se lo tragaba, así que un `forum.topics` fuera de foro salía vacío en vez de nombrarlo—; desde FK la guarda vive en `apps/api/src/telegram/web-operations.ts:5240-5247` y la llaman los ocho brazos del foro (`:2640`, `:2851`, `:2857`, `:2866`, `:2873`, `:2881`, `:2886`, `:2894`); dos, el **borde de error** en `apps/mobile-ui`, que entonces no tenía ninguno: `main.tsx` montaba `createRoot(...).render(<App/>)` pelado y el único `ErrorBoundary` del repo vivía en `apps/web/src/components/ErrorBoundary.tsx`. En React 19 un lanzamiento durante el render desmonta el árbol entero, y como el lienzo del tema es `--canvas:#101113` (`tokens.css:1`), lo que ve el usuario es negro sin una palabra. Desde FK el borde existe: `apps/mobile-ui/src/ErrorBoundary.tsx` —**37** renglones, **2.060** bytes— pinta un panel con `role="alert"`, el mensaje de la excepción y su botón de recargar, y `main.tsx` lo monta envolviendo `<App />`. Lo que FK deja escrito y sin tocar es la deuda que la auditoría de formas midió después: **diez** pares gateway↔interfaz que no coinciden, **dos** de ellos rotos del todo (`premium.stickers`, `premium.state`) y **ocho** frágiles, ninguno con una prueba que los mida. Eso pide lote propio, y los dos rotos ya lo tuvieron: la FL proyecta `premium.state` y `premium.stickers` como el puente y deja los **ocho** frágiles nombrados uno por uno en su párrafo; la FM proyecta tres de esos ocho —`customEmoji.search`, `premium.gift.options` y `premium.gift.check`— y deja los **cinco** restantes nombrados en el suyo.

## Producción

TDLib necesita un proceso Node persistente con la biblioteca nativa y un directorio de escritura. **No funciona en Cloudflare Workers** ni en un hosting puramente estático. El directorio de sesiones se crea con permisos `0700`; no lo incluyas en copias de seguridad ni en sincronización en la nube.

Para desplegar:

1. Usa un servidor o un puesto de casa con HTTPS delante y un directorio privado para `WRGRAM_TELEGRAM_DATA_DIR`.
2. Activa `WRGRAM_TELEGRAM_SECURE_COOKIES=1` y sirve `/api` por el mismo origen.
3. **`WRGRAM_WEB_ORIGIN` no es opcional detrás del Worker.** El Worker reescribe el `Origin` de salida y borra la cabecera `host` antes de reenviar (`index.ts:127`), así que el brazo de `sameOrigin` que compara con `request.headers.host` (`routes.ts:63`) no puede cuadrar nunca. Fija el origen público (`WRGRAM_WEB_ORIGIN=https://wrgram.webrom.cc`) o toda escritura devuelve 403.
4. `WRGRAM_TRUST_PROXY=1` solo si el acceso real al proceso lo fija un proxy de confianza. Detrás de Cloudflare Tunnel la dirección que ve la API es la del túnel, así que los límites por IP de las rutas de sesión miden el túnel, no al visitante: el corte 1 es de un único usuario por diseño.
5. Mantén una sola instancia o usa sesiones persistentes/sticky si hay varias; el registro de sesiones está en memoria.
6. Limita el acceso, revisa los logs del proxy para que no capturen cuerpos y configura retención/borrado del directorio.
7. Revisa términos de Telegram, privacidad, seguridad de los datos y el texto de la ficha antes de abrir el modo al público.
8. Sin persistencia, avisa antes de reiniciar: las sesiones se destruyen y las autorizaciones huérfanas hay que revocarlas en **Dispositivos** de Telegram. Con `WRGRAM_TELEGRAM_PERSIST=1` la cookie vuelve a su base, pero el directorio pasa a ser dato sensible: es la sesión de Telegram de verdad.

### Servicio en Windows, sin credenciales en el almacén (medido el 24-11-2026)

El gateway se deja en una máquina encendida 24/7 como tarea del Programador con principal `SYSTEM`: no pide contraseña de usuario y arranca con el equipo. `apps/api` no tiene script `start` (`apps/api/package.json:6-9`), así que el wrapper llama a `tsx.cmd` con el `--env-file-if-exists` de siempre y relanza en bucle:

```powershell
$root = 'C:\Users\ridro\wrgram-web'; $data = 'C:\ProgramData\wrgram-tdlib'; $nombre = 'wrgram-web-api'
$action    = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"$root\run-api.cmd`"" -WorkingDirectory $root
$trigger   = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$settings  = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
              -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) `
              -Priority 7 -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $nombre -Action $action -Trigger $trigger -Principal $principal -Settings $settings
```

Dos cosas que solo se ven bajo `SYSTEM`: `timeout /t` cuelga porque necesita stdin y la sesión 0 no lo tiene, así que el retardo de reintentos se hace con `ping -n 6 127.0.0.1 >nul`; y `ExecutionTimeLimit` hay que ponerlo en `PT0S` (`[TimeSpan]::Zero`) o el Programador mata el bucle a las 72 horas. El log se rota en el propio wrapper a 5 MB. Los secretos (`TELEGRAM_API_ID`, `TELEGRAM_API_HASH`, `WRGRAM_TELEGRAM_DB_KEY`) viven solo en el `.env` de esa máquina, nunca en el repo.

## Pruebas

```sh
pnpm --filter @wrgram/api typecheck
pnpm --filter @wrgram/api exec vitest run src/telegram
pnpm --filter @wrgram/web typecheck
pnpm test
```

Las pruebas automatizadas cubren configuración, tokens/cookies, límites de sesión, validación de teléfono, mapeo de chats/mensajes y errores seguros. Del lado del puente están las dieciséis de `httpPort.test.ts`, que incluyen que el stream nazca con la sesión y que el frame `auth` avance el paso; y `node .tools/web-rpc.mjs` cruza los once verbos de `WEB_METHODS` con los que el Worker promete en `/api/health`. La autenticación real debe probarla el propietario con una cuenta controlada; el agente no introduce teléfono, código ni contraseña.

## Problemas habituales

- **`TDLib no pudo iniciarse`**: faltan las dependencias nativas de `prebuilt-tdlib` o el `tdjson` no carga en la plataforma.
- **`401` en `/session`**: la cookie caducó, se cerró sesión o el servidor se reinició. Con `WRGRAM_TELEGRAM_PERSIST=1` el reinicio no debería llegar a esto; si ocurre, falta `WRGRAM_TELEGRAM_DB_KEY` o cambió de valor.
- **`403` «El origen de la solicitud no está permitido.»**: `WRGRAM_WEB_ORIGIN` no coincide con el origen real de la página. Detrás del Worker no vale con dejarlo vacío porque el Worker borra `host` (`apps/edge/src/index.ts:127`).
- **`403` «La solicitud no procede del cliente web de WRGram.»**: falta `X-WRGram-Client: web`, es decir, la petición no salió del puente (`httpPort.ts`).
- **`429`**: límite de sesiones o de Telegram. No reintentar en bucle.
- **«Preparando conexión segura…» para siempre**: el paso de autenticación solo avanza con el frame `auth` del SSE; si el stream no está abierto, `connecting` no tiene sucesor (`routes.ts:300`, `httpPort.ts:109`).
- **SSE en `offline`**: revisa el proxy; algunos proxies bufferean `text/event-stream`. La API envía `X-Accel-Buffering: no`.
- **La autorización sigue en Dispositivos**: el cierre sin red no pudo revocarla. Elimínala manualmente en Telegram.

## Despliegue personal verificado · 25 de noviembre de 2026

El propietario aprobó y se configuró `tg-wrgram.webrom.cc` como hostname
del túnel, cubierto por Universal SSL de `webrom.cc`. El nombre inicialmente
propuesto, `tg.wrgram.webrom.cc`, no está cubierto por ese certificado.
El servicio del miniPC reenvía solo el hostname nuevo a `127.0.0.1:8788`;
los demás nombres caen en `http_status:404`.

Access tiene una aplicación `wrgram-tg` con política **Service Auth** y un
único token de servicio permitido. El Worker tiene los tres secretos:
`TG_TUNNEL_URL=https://tg-wrgram.webrom.cc`, `CF_ACCESS_CLIENT_ID` y
`CF_ACCESS_CLIENT_SECRET`. La cookie `CF_Authorization` que Access puede
emitir es de máquina y el proxy la elimina antes de responder al navegador;
la cookie de sesión `wrgram_tg` se conserva.

Publicado con autorización, versión Worker
`e05c20e3-7e72-4ba7-8e64-72cbf5a98927`: `/api/health` indica `rpc` y 11
métodos; el estado del gateway a través del Worker devuelve `enabled:true`.
El túnel devuelve 200 con su token y 403 sin él. El RPC devuelve 403 sin
Origin o con un origen ajeno, y 401 con el origen público correcto pero sin
sesión. Estas comprobaciones no crean sesiones ni autentican cuentas.

`/app/` y sus assets se verificaron contra el build, `/demo/` sigue separada,
y la política Android publicada conserva el mismo SHA-256 que el archivo
local. El CTA público sigue apuntando a la demo. El login real y las pruebas
de chats, SSE autenticado y envío quedan para el propietario.

Registro de infraestructura y validación:
[punto de reanudación de producción](superpowers/plans/2026-11-25-web-production-checkpoint.md).

## Ampliación local posterior: miniaturas y primer bloque de paridad

El árbol de desarrollo añade 354 RPC, veintiséis funciones del navegador y dos rutas
de sesión. Del corte inicial registrado arriba queda además esta ampliación: cada ronda desde EI se publicó en el
borde, y las que tocaron el gateway se subieron y reiniciaron en el miniPC, con su medición en
[validación](validation.md). EO no necesitó viaje al servidor —su brazo resolvió en la pestaña—, así que publicó solo
el paquete del navegador y las sesiones activas sobrevivieron.
Antes de VIII, el bloque más reciente sube al gateway las dos deudas que la ronda VI dejó medidas: el criterio del desalojo y la puerta del flujo vivo (ronda VII). El techo de 4.000 identificadores ya era el del puente, pero no su política: `NativeMediaStore.known` es `new LinkedHashMap<>(32,.75f,true)` (`NativeMediaStore.java:32`), de orden de acceso, así que el `known.put` de un id repetido (`:57`) y los dos `known.get` del camino de servicio (`:94`, `:117`) pasan la entrada al final de la cola y el `while(known.size()>4000)` de `:58` deja ir la menos usada. `WebImageStore.allowed` era un `Set` y `add` de un número que ya estaba no lo reordena, de modo que enseñar un archivo no lo salvaba: medido con `.tools/vii-desalojo.mts` sobre el almacén real, tras un fotograma de 1.280 ids caía el primero a la respuesta 44 de noventa, y a la 88 quedaban 13 de 160 avatars aunque los ciento sesenta siguieran en pantalla. `touch` (`web-images.ts:346-350`) copia el comportamiento del mapa —el alta repetida (`:69`) y las tres guardas del servicio, `read` (`:157`), `prepare` (`:194`) y `onDisk` (`:292`)— y deja las siete `allowed.has` que quedan como `contains`/`keySet`, porque mirar una lista no es usar un archivo. La segunda deuda era la salida que ninguna de las dos puertas de VI cubría: el flujo vivo. `handleNewMessage` (`tdlib.ts:1637`) y `handleEdited` (`:1651`) anuncian `{ type:'message', message, chat }` con proyecciones montadas por `mapTdMessage`/`mapTdChat`, y el fotograma que acompaña al aviso sale de `store.project()` (`web-store.ts:444-473`), que solo trae la lista activa y la ventana del chat activo —lo anunciado de un chat que no se está mirando no se registraba nunca, que es la firma que midió el censo: 718 peticiones posteriores, 560 con 404 y **0** transiciones por identificador—. El registro va a la única línea por donde ya pasaba todo, la `send` del SSE (`routes.ts:413`), y omite el `type:'state'`, que caminó su árbol al construirse en `stateSnapshot` (`tdlib.ts:652`): recorrerlo dos veces por fotograma pondría siempre sus ids al final de la cola y desalojaría antes los del aviso, el defecto contrario al que se venía a cerrar. **Este bloque no viajó al miniPC**: subirlo exige la autorización del lote de despliegue, y mientras tanto el gateway sirve el código de la ronda VI.
Antes de FH, el bloque más reciente no sube código: el techo de nodos queda medido e inalcanzable (ronda VIII). La deuda la escribió la VII —«el corte de **20.000** nodos del recorrido, que deja fuera lo que no cabe y no avisa»—, y medirla consistía en armar el fotograma como lo arma el gateway. La medida se hizo sobre la proyección de verdad, no sobre objetos inventados: `.tools/viii-corte.mts` y `rondaVIII.test.ts` montan el fotograma con `mapTdChat`/`mapTdMessage` dentro de `WebChatStore`, le dan la vuelta con un espejo de `rememberTree` sin techo (`web-images.ts:94-108`) y comparan nodo a nodo. El fotograma cuesta **tres** nodos por fila de chat, **cuatro** por mensaje y **nueve** de estado base, así que incluso forzando la lista al doble de lo que carga —mil chats y la ventana de trescientos mensajes llena— camina **4.282** nodos con **1.187** nodos multimedia, la quinta parte del techo, y el borde los registra todos: `rememberTree` devuelve 1.187, el mismo número que el espejo. Para que `TREE_NODES` (`web-images.ts:39`) empezara a decidir harían falta **6.263** filas de lista, doce veces el `MAX = 500` de `tdlib.ts:1783`. La cifra que el comentario de la VI anunciaba —«una página de 200 chats con su foto, su borrador y su retrato ronda los tres millar»— no era cierta: doscientas filas son **600** nodos, y el comentario dice ahora lo medido. Lo que sí desborda a mil chats es la otra puerta, la ventana de los **4.000** identificadores (`NativeMediaStore.java:58`, copiada en VII): el fotograma trae **4.338** ids y se quedan fuera **338**, y la prueba deja escrito quién los paga —**todos** de la ventana de mensajes, **ninguno** de la lista de conversaciones— y en qué orden, porque el recorrido camina las claves del estado al revés de su orden y los arrays de atrás adelante: la cola de la ventana, que es lo último que se ve, abre la lista de desalojo y las tres primeras filas de la barra la cierran. No se invierte ese orden: el desempate solo afecta a identificadores que nunca se pidieron, y VII ya mueve al final de la cola todo archivo que se sirve —medido aquí: cuarenta vueltas caminando el mismo fotograma no mueven la cabecera, y un `read` del id de la cabecera lo saca del corte—. A quinientas filas, que es el tope real de la lista, el fotograma cabe entero: **2.338** ids de los **4.000**. Toca un archivo del gateway: `apps/api/src/telegram/web-images.ts`, que sigue en **358** renglones y pasa de **23.712** bytes (`f0cccf0048e3…`) a **23.711** (`3cffdec8f7d4…`) porque son cuatro renglones de comentario por cuatro, y ni una cita del árbol se movió. **Nada de esto viajó al miniPC**, y la ronda tampoco necesita ir para medirse: no hay cuenta real de por medio, hay proyecciones fabricadas.
El recorte deja de fiarse de que el ancla esté: la FY estrena `apps/mobile-ui/src/agujas.ts`, pasa doce pruebas a un ayudante que se cae diciendo cuál falta y descubre que una de las agujas estaba caída ya (ronda FY). La FX cerró su lote con una deuda escrita —**16** pruebas leen archivos derivados del repo con ayudante crudo y llevan aguja multi-línea—, pero lo que arregló fue la *lectura*. El *recorte* seguía igual: una prueba que corta entre dos anclas se fía de que las anclas estén, y cuando el cierre no está el `indexOf` devuelve **-1**, el `slice` se lleva el archivo casi entero y `toContain` sigue verde mirando otra cosa. El censo de esa forma cuenta **35** recortes con límite de índice en **12** de las **16** pruebas expuestas, **24** de ellos sin ninguna guarda y **0** en el código de las cuatro capas. Cayó **1** hoy: `rondaBL.test.ts:258` pedía `];` para cerrar la lista `USER_DRIVEN` de `bridge.ts`, que la cierra con `]);` —corchete, paréntesis, punto y coma—, así que el ancla no estaba, el recorte medía **9.025** bytes en vez de los **2.662** de la región y sus dos aserciones pasaban leyendo media interfaz, incluido el ayudante de plazos que no es la lista. Los otros **34** estaban vivos: la migra no cambia lo que afirman, cambia lo que pasa el día que dejen de estarlo, y eso se comprueba corriendo las doce después de migrarlas —**371** pruebas sobre **371**, sin aflojar una aserción—. La ayuda nueva pesa **35** renglones y **1.654** bytes y son dos funciones, `recorte(texto, arranque, cierre?)` e `indice(texto, ancla, desde, papel)`: el ancla ausente lanza `el recorte no encuentra su cierre: "…"` con el texto pedido recortado a **70** caracteres, y un **-1** que llega de fuera lanza `el recorte pide su cierre en -1`, que es el caso que el buscador interno no puede cubrir porque un índice negativo ya no es un ancla sino un cuenta-regresivas. Las doce quedan con **37** llamadas repartidas `gift` **3**, `rondaAB` **2**, `rondaAX` **4**, `rondaAY` **1**, `rondaAZ` **3**, `rondaBF` **2**, `rondaBG` **3**, `rondaBL` **4**, `rondaBT` **2**, `rondaDA` **9**, `rondaDB` **3** y `rondaDE` **1**, y ninguna capa del producto importa el ayudante. Lo que sí rompió la migra es el censo de agujas de la FX: el extractor de la ronda no cuenta la forma `recorte(...)`, así que `rondaAB`, `rondaBL` y `rondaDE` perdieron cada una su única aguja multi-línea y la cuenta pasa de **26** a **23** agujas y de **23** a **20** archivos, con `rondaFX.test.ts` re-ancleada a favor de la FY y sus dos cuentas de caminos hecha condicional sobre los archivos del lote. El censo del patrón en todo `apps/` deja tras la ronda **191** líneas en **79** archivos de prueba y **0** en código de app: **156** recortes siguen cortando a ciegas y esa es la deuda, muchos con la guarda `if (end < 0) throw` que las rondas viejas fueron poniendo. Estrena además `apps/mobile-ui/src/rondaFY.test.ts` (**276**/**14.317**, `d188f899ff74…`, **18** pruebas en **6** bloques) anclada por contenido y reparto, no por byte de documento. Cero líneas de app: `rpc.ts` sigue **534**/**46.367**, el despacho **5.506**/**370.115**, el borde **228**/**15.111** y la criba **168**/**11.430**, con el portón dando la misma línea de la FV (**824** llamadas en **43** archivos, **460** tipos, **283** verbos) y cero verbos nuevos. Suite **350** archivos con **7.471** pruebas y **0** rojas, `corepack pnpm -r typecheck` cierra **11** paquetes **Done** y la torre queda en **1.103** renglones. Cero build, cero cuenta real, cero viaje al miniPC, cero push.
Antes de FY, el bloque más reciente deja de depender del fin de línea y cierra, de paso, un miedo que venía arrastrado desde la FT: el árbol está limpio. El censo se hizo con `git ls-tree -r --name-only HEAD` y dos pasadas de `git hash-object --stdin-paths`, una con los filtros de `core.autocrlf=true` y otra con `--no-filters`, sobre los **1.158** caminos que `HEAD` conoce (ronda FX): **1.105** son byte a byte su blob, **53** caminos se distinguen de su blob solo por los filtros de fin de línea y **0** difieren de `HEAD` en contenido —y **0** ausentes del disco—, así que el trabajo que FT, FU y FW leían sin comitear ya está dentro y lo que quedaba era el índice viejo. De los **53** hay **49** bajo `apps/` y **4** bajo `docs/`; entre los de `apps/` están `App.tsx`, `UserMenu.tsx`, `tdlib.ts`, `NativeBridge.java` y `TdSession.java`, y la forma de verlos es `git show HEAD:<ruta>`, que devuelve el blob sin filtrar: `App.tsx` son **283.483** bytes en el disco contra **281.865** en `HEAD` y el delta es exactamente su número de `\r\n` (**1.618**), lo mismo que `tdlib.ts` (**154.110** contra **151.725**, **2.385** renglones) y `UserMenu.tsx` (**17.120** contra **16.920**, **200**). La FX no normaliza el árbol —cualquier edición desde un editor de Windows lo vuelve a poner en CRLF— ni toca las **152** pruebas de una: cambia los **7** ayudantes de lectura que mordían, que son `rondaAV:4`, `rondaAW:4`, `rondaBD:4`, `rondaBY:35`, `rondaDC:23`, `rondaDD:22` y `login-credentials.test.ts:13`, y les pone la forma que la casa ya usaba en `rondaDF`, `rondaEJ`, `rondaEZ`, `rondaFO` y `rondaGG`: `.replace(/\r\n/g, '\n')` después del `readFileSync`. Con eso vuelven a pasar las **2** rojas que la FW dejó documentadas (`rondaAW:281` y `rondaBD:331`, las dos cortando el `chatMenu` en `</div>});\n  }`) y se descubre una tercera cosa peor: `rondaBY:299` recortaba `UserMenu.tsx` con un `indexOf` que devolvía **-1**, así que su `slice(0, -1)` se llevaba el archivo casi entero y las tres aserciones que dependían del corte estaban verdes **sin mirar nada**. Una aguja multi-línea que no encuentra su texto y además recorta es un falso positivo con forma de prueba. El censo de agujas del repo se rehizo con un extractor que mira también las comillas del otro estilo —un lookahead `(?!\1)` en lugar de excluir `'`, `"` y el acento grave—, y eso sube la cuenta de **20** a **26** agujas multi-línea en **23** archivos de prueba, **0** muertas y **3** vivas solo porque su prueba normaliza: las tres son las de la ronda. El censo de ayudantes sobre los **336** archivos de prueba de `apps/` que están en `HEAD`, más `rondaFX.test.ts`: **182** ayudantes crudos y **94** que normalizan (antes de la FX eran **186** y **87** sobre la misma lista), repartidos en **153** archivos con alguno crudo. Lo que estrena es esa prueba —**355** renglones, **20.990** bytes, `aa29ef341ca5…`, **18** pruebas en **6** bloques, anclada a contenido y no a byte de documento salvo el peso de la torre, que sigue pinchando `rondaFR:372`—, que además de las agujas fija el censo de la deriva y la identidad de aritmética: un renglón forzado a CRLF gana exactamente un byte y el conteo de `\n` no cambia entre estados. Cero líneas de app: `rpc.ts` sigue **534**/**46.367**, el despacho **5.506**/**370.115**, el borde **228**/**15.111** y la criba **168**/**11.430**, con el portón dando la misma línea de la FV (**824** llamadas en **43** archivos, **460** tipos, **283** verbos) y cero verbos nuevos. Suite **349** archivos con **7.453** pruebas y **0** rojas, `corepack pnpm -r typecheck` cierra **11** paquetes **Done** y la torre queda en **1.102** renglones. Cero build, cero cuenta real, cero viaje al miniPC, cero push.
Antes de FX, el bloque más reciente no baja una línea de app: le da la vuelta al `pendientes=13` del portón y lee, renglón por renglón, los trece nombres que **la propia interfaz** pide y ningún brazo sabe contestar (ronda FW). La criba de `scripts/check-web-parity.mjs:147` resta los brazos de los literales invocados y los imprime en `:163`; lo que esta ronda midió es dónde está cada llamado y qué lo tapa. Son **17** pares nombre-renglón sobre **13** renglones de **5** archivos comiteados (`App.tsx`, `MediaView.tsx`, `Panels.tsx`, `SettingsPage.tsx`, `ShareInboxPanel.tsx`) y **15** pares nombre-archivo, y la criba no ve **2** más porque viajan en una ternaria: `SettingsPage.tsx:178` dice `run(slot?'accounts.switch':'accounts.add',slot?{slot}:{})`. La premisa no es de la ronda, es del contrato: `platform` se declara opcional en `contract.ts:210`, `EMPTY` lo deja en `'web'` en `:248`, y el único host que lo escribe es Android (`NativeSnapshot.java:20`, `"platform","android"`) —ni `apps/api/src/telegram/tdlib.ts` ni `packages/telegram/src/web-state.ts` contienen un `platform:`—, así que en `/app` servido `state.platform==='web'` vale siempre y con él el `hostOnly` de `SettingsPage.tsx:174`. Las guardas son de tres formas y la prueba exige leer la suya: **en el propio renglón** (los seis renglones de `SettingsPage.tsx` cuelgan de `!hostOnly&&`, en `:253` los cuatro de Google Play y en `:193` el botón del visor nativo), **a la vista del llamado** (`MediaView.tsx:121` tapa el `media.play` de `:123` y `:168` tapa el de `:169`, las dos salidas sobre el `nativePlayer` de `:34`), y **a dos saltos** (`accountAction`/`removeAccount` de `:178`/`:179` y `contactSyncAction`/`contactSyncRun` de `:181`/`:182` se consumen en sus `<Section>`, y las dos props que `userMenuBody` de `App.tsx` baja al menú se consumen en `UserMenu.tsx`: `openDataFolder` solo tiene fila en la rama de escritorio —`:139` y `:159`—, y `addAccount` está tapada por `state.platform!=='web'&&` en `:185`). Dos de los trece ni siquiera llegan a pedirse: `accounts.list` es `HOST_ONLY`, `rpc.ts:105` devuelve `null` antes de la red, y así los tres consumidores del listado —el efecto `accounts.list` de `App.tsx` y `ShareInboxPanel.tsx:29`— no tienen cuenta a la que cambiar (`:40` pide `accounts.switch`, `:41` se sale si llega el `undefined` y la rejilla de botones vive detrás de `ready.length>1&&` en `:77`); y el segundo `native.settings` de `SettingsPage.tsx:229` se va por `access.privacy`, que en web contesta `rpc.ts:504` con `{action:'link',url}` y `return`. Si alguien los forzara, `rpc.ts:106-107` responde `metodo_no_implementado`, `400` y la frase «no está disponible en el cliente web», y el `run` de `App.tsx` traga el error en un toast (`catch(error){report(error);return undefined;}`). Y del lado de Android, el barrido de los **111** `.java` del paquete —fuera de `NativeBridge.java` y de `BridgePolicy.java`— no escribe ninguno de los trece, y en `apps/mobile/android/app/src` no hay un solo `.kt`: los que los llaman son los mismos cuadros React empaquetados, así que `pendientes=13` no son doce funciones que falten en el gateway sino superficie del aparato (varias cuentas, llamadas, agenda, Google Play, visor nativo, ajustes locales). Lo que el censo deja fuera es el llamado que trajo el lote ajeno todavía sin comitear: un `call.open` más en `apps/mobile-ui/src/AndroidCallsPage.tsx`, pantalla que solo se monta desde `page==='calls'` y ese destino solo lo ofrece `AndroidShell.tsx`, que se renderiza bajo `android` (`MobileNavigation.tsx` no lo tiene entre sus `DESTINATIONS`). Cero brazo nuevo: el portón da la misma línea de la FV —**824** llamadas en **43** archivos (**460** tipos, **283** verbos de 1076) con las ocho cifras de métodos intactas—, `rpc.ts` sigue en **534**/**46.367**, el despacho en **5.506**/**370.115**, el borde en **228**/**15.111** y la criba en **168**/**11.430**; cero líneas de `apps/mobile-ui` tocadas, así que cero build y el paquete sigue en `index-CgbCcfu2.js` (**1.025.239**). Lo que estrena es su prueba —`apps/mobile-ui/src/rondaFW.test.ts`, **359** renglones, **23.052** bytes, `870826dd4191…`, **23** pruebas en **7** bloques—, anclada por contenido y reparto y no por número de renglón, porque los cinco archivos están bajo edición ajena y movieron líneas tres veces durante la ronda. Ese mismo rigor fue el que cazó las tres citas inventadas del párrafo de la FV (`08fd42a`), que nombraban dos archivos de Android y una pantalla web que no existen: la regla que queda escrita es que antes de afirmar «la pantalla hace X» hay que abrir la pantalla. Suite **348** archivos con **7.435** pruebas: **7.433** verdes y **2** rojas que no son de esta ronda —`rondaAW:281` y `rondaBD:331` cortan el `chatMenu` de `App.tsx` en la aguja `</div>});\n  }`, y el archivo está escrito con **CRLF** en el árbol desde las **16:03:02** mientras su blob en `HEAD` está en **LF**: **1.618** líneas que ganan un byte cada una (**281.865**→**283.483**) y un contenido idéntico quitado el `\r`. Ninguna aguja con salto de línea lo encuentra y `git diff HEAD` no lo dice porque el filtro de fin de línea lo normaliza. Es el árbol contra el blob, no una aguja pinchada: la FX decide si normaliza el archivo o si las dos pruebas dejan de pinchar saltos—. Las otras tres que la pasada señaló ya no están: `rondaEA` y `rondaEN` las recompuso el lote ajeno al comitear `71e860a` (16:26:59) —un rótulo de WR IA en `AssistantController.java` y una posición del puente—, y `apps/web/src/landing/privacy.test.ts` pide hoy la versión que el mismo lote subió a `version.properties` (**1.0.0-beta37** / **65**, 16:09:14) y documentó en la página a las 16:21:02. La FW re-ancla las tres agujas de cuenta (`rondaFR:371`, `rondaFR:372`, `rondaFS:194`), `corepack pnpm -r typecheck` cierra **11** paquetes **Done** y la torre queda en **1.101** renglones. Cero cuenta real, cero viaje al miniPC, cero push.
Antes de FW, el bloque más reciente baja al gateway los dos brazos del bot conectado, que son dos de los **17** nombres que la FS contó sin brazo y los únicos dos del censo que no piden nada del aparato (ronda FV). `NativeBridge.java:657` criba `chatId` con `BridgePolicy.id:59`, pide el booleano con `p.getBoolean("value")` y contesta `a.ok(true)`; `:658` solo pide el identificador y contesta lo mismo. Ninguna de las dos ramas vuelve a leer el bot después de la orden: el refresco lo trae el aviso de Telegram, y la lista se redibuja sola. Ninguna pantalla los pregunta: `BusinessBotsActivity.java` no existe en el árbol —el barrido de `BusinessConnectedBot` por el fuente de Android devuelve solo `NativeBridge.java` y en `apps/mobile` no hay un `.kt`—, así que Android tenía las dos ramas del `switch` sin cuadro encima y la web no tenía dónde resolverlas: `WEB_METHODS` no declaraba ninguno de los dos nombres y el despacho los habría mandado al rechazo genérico. La ronda cierra un hueco del protocolo, no estrena un botón. Ahora `rpc.ts:358-359` los enruta como los demás del grupo y `web-operations.ts:3073-3082` escribe las dos ramas delegadas: `toggleBusinessConnectedBotChatIsPaused` con `chat_id` e `is_paused`, y `removeBusinessConnectedBotFromChat` con `chat_id`, la fila devuelta en `true` y ninguna segunda orden inventada. La guarda del booleano no se ablanda: `getBoolean` del `JSONObject` de Android lanza si la clave falta, así que `boolean(params.value)` del despacho hace lo mismo y pausar sin valor es `Los parámetros de la operación no son válidos.` en vez de una pausa silenciosa; el identificador cero cae en `Identificador no válido.`, que es la frase de `id()`. El borde tampoco puede seguir prometiendo una cifra vieja: `apps/edge/src/index.ts:117` pasa de **354** a **356** con su nota, que es lo que la criba del borde compara renglón por renglón con `WEB_METHODS`. El tercer nombre de la familia que la FS nombró no era hueco sino lectura ya cubierta: `groups.banned` en `:586` devuelve la lista de expulsados del foro, y en la web esa lista se pide con `groups.members` y su filtro —`supergroupMembersFilterBanned`/`chatMembersFilterBanned` en `web-operations.ts:817`, la pestaña en `App.tsx:1369` y su página en `:1457`—, así que la ronda lo deja anclado en su prueba y no abre un brazo que duplique una lectura. Con los dos brazos fuera, la partición de la FS pasa de **13**+**1**+**3** a **13**+**1**+**1** y el censo de ciegos baja **17**→**15**: quedan **13** que llama la interfaz, **1** que solo se nombra en el aviso de alcance (`groups.banned`, `desktopScope.ts:93`) y **1** que ninguna capa escribe (`emojiStatus.state`, `desktopScope.ts:58-60`, con su razón ya escrita: la marca viaja en el estado empujado). El portón cobra lo justo: **824** llamadas en **43** archivos (**460** tipos, **283** verbos de 1076) frente a las **822** en **43** (**458** tipos, **281** verbos) —los dos verbos nuevos entran en el archivo que ya estaba auditado, así que los archivos no se mueven—, y de las ocho cifras de métodos solo se mueve la primera: **RPC=356**, navegador **26**, sesión **2**, host-null **5**, invocados-literales **325**, pendientes **13**, nombrados-sin-brazo **14**, android-sin-brazo **15**. Lo que pesa el lote: `web-operations.ts` va de **5.496** a **5.506** renglones y de **369.460** a **370.115** bytes (`60ca206c369b…`→`070b7fb69ac9…`), `rpc.ts` de **532** a **534** y de **46.169** a **46.367** (`c6675bada3ce…`→`c1aa6b9b0bac…`), `apps/edge/src/index.ts` suma **20** bytes (**15.091**→**15.111**) sin cambiar de renglón (**228**), `web-operations.test.ts` de **5.454** a **5.466** y de **398.933** a **400.059** con su bloque nuevo, y estrena `apps/mobile-ui/src/rondaFV.test.ts` —**232** renglones, **14.445** bytes, `e4e0f438b1b5…`, **15** pruebas en **3** bloques—. Lo gordo del lote es su deuda de aguja: **45** archivos de prueba con **439** renglones re-anclados —los pesos de los cuatro archivos que mueven renglón o byte, las ocho cifras del portón, las tres del censo del revés, las posiciones de `linea()`, `tramo()`, `slice()` y los accesos directos que caen por debajo de `:3073` en el despacho y de `:358` en el puerto—, y ninguna aguja aflojada; `citasNativas.test.ts` estrena además **3** renglones con las dos filas del puente que la ficha cita por su número (**182**→**184** filas). Las puertas cierran el lote: suite **344** archivos con **7.396** pruebas y **0** fallidas, `corepack pnpm -r typecheck` con los **11** paquetes **Done** y el portón con código **0** y la línea de arriba. **Cero build**: ninguna línea de `apps/mobile-ui` cambia con esto —`BusinessPanels.tsx` sigue en **31.475** bytes con sus tres brazos de siempre y la ronda deja escrito que no estrenó botón—, así que el paquete compilado sigue siendo `index-CgbCcfu2.js` (**1.025.239**, `8016e544b956…`) y `apps/web/dist` queda intacto. Cero cuenta real y cero viaje al miniPC: los dos brazos van probados contra el `invoke` falseado del archivo de prueba y nada se pidió a Telegram.
Antes de FV, el bloque más reciente no baja una línea de app: reescribe las **10** agujas de comportamiento que FT dejó caídas, y las reescribe contra el puente y no contra la ronda anterior (ronda FU). `NativeMediaStore.java:29` fija `TELEGRAM_FILE_LIMIT=4096L*MB` y `:61` solo recorta el sticker `.tgs` a **2 MiB**, de modo que el techo de **64 MB** que la DG pinchaba para el documento era divergencia de la web, no paridad: hoy `WEB_DOC_LIMIT` vale el `TELEGRAM_DOWNLOAD_LIMIT` de `file-limits.ts` —**4.000 MiB**, **96** por debajo del entero del puente— y los sesenta y cuatro megas vuelven a su sitio, que son `DOC_ARCHIVE_LIMIT` de la vista del archivo y `WEB_UPLOAD_LIMIT` de una petición suelta. Las otras nueve: el `206` de `web-browser.ts` se partió en dos salidas (`:73` el documento, `:79` la negativa de la imagen), la talla sigue viajando con la fila pero pasa por `documentLimit`, que recorta (`web-images.ts:48`), la guarda del contenedor de voz subió de `put` a `details` y es hoy la criba que comparten el bloque y el viaje entero (`web-uploads.ts:128`, firma y **2** llamadores), el brazo de `message.edit.media` entrega el archivo a `sent` y solo lo borra si no hay mensaje en vuelo (`web-operations.ts:3200`, `web-uploads.ts:183`), la cola de descargas recibe `web={hostOnly}` con su rejilla de techos (`SettingsPage.tsx:247`) y la fila del vídeo de historia anuncia `4000 * 1024 * 1024` porque el lote reescribió su propia prueba (`web-operations.test.ts:3606`). **9** archivos de prueba tocados —**7** de comportamiento, **2** de la torre—, **0** líneas de app, y ninguno cambia de largo salvo la DF (**7** renglones de las dos agujas partidas) y la DK (**1** menos: la tajada pinchada subió de `put` a nivel de módulo): suite **343** / **7.380** sin fallas, portón **exit 0** con la misma línea de la FS y **11** typechecks **Done**, cero build y paquete sin renombrar. Su peso (**200.288**→**202.320**) y su renglón (**1.098**→**1.099**). Cero cuenta real, cero viaje al miniPC.
Antes de FU, el bloque más reciente no baja una línea de app: vuelve a pinchar sobre el árbol las agujas que movió el trabajo ajeno de las transferencias y del Premium, sin tocarle una coma (ronda FT). Lo que rompió no fue un commit: entre las **11:02** y las **11:27** otra sesión dejó sin comitear ocho archivos —`apps/api/src/telegram/tdlib.ts` pasa de **153.281** a **154.110** bytes con sus **2.385** renglones intactos, `apps/api/src/telegram/web-uploads.ts` de **246**/**12.909** a **247**/**13.036**, `apps/api/src/telegram/web-images.ts` queda en **476** con siete renglones más desde su `documentLimit`, `apps/mobile-ui/src/web-attachments.ts` queda en **232**/**10.916**, `apps/mobile-ui/src/bridge.ts` pasa de **136** a **137** renglones, `MediaView.tsx` baja a **21.693** bytes, `packages/telegram/src/web-media.ts` pierde uno y queda en **371**/**23.155**, y estrena `packages/telegram/src/file-limits.ts` (**8**/**643**)—. La pasada de control abrió **25** archivos y **56** pruebas caídos sobre **7.357** (`.tools/ft-suite.log`), y de ahí salió `.tools/ft-censo.md`, que es el lote entero: cada caída se clasifica antes de moverla y la clasificación decide qué se toca, porque la regla la puso quien manda —el trabajo ajeno no se edita— y lo que se mueve son las agujas. Peso y posición se re-anclan, comportamiento se deja rojo. Re-anclado, medido con `git diff HEAD --numstat` sobre los archivos de prueba: **129** renglones en **26** archivos, **56** de ellos con su comentario `// FT:` nombrando el cambio ajeno (los pesos del mapa y del despacho, las dos cifras de `web-media.ts`, las ventanas de `web-images.ts`, el renglón de `bridge.ts` y el peso de `MediaView.tsx`) y **73** de posición pura —`linea()` y `tramo()`—, que van sin comentario porque la línea no dice nada nuevo: está más abajo o más arriba. El desplazamiento no es uniforme dentro del mismo archivo, y esa es la razón de resolverlo renglón por renglón en vez de aplicar un corrimiento: `web-uploads.ts` suma **+3** arriba y **+46** abajo, `web-attachments.ts` **+2** y **+9**, `web-media.ts` **−1** desde el bloque de la foto y `bridge.ts` **+1** desde `WEB_TRANSFERS`. Cuatro renglones más los mueve la propia FT en la torre: un renglón (**1.097**→**1.098**), su peso (**194.913**→**200.288**) y las dos frases que ceden el turno con el prefijo «Antes de FT, …», el mismo gesto con que la FQ, la FR y la FS lo cedieron el suyo. El barrido no se fía de una lista a mano: `.tools/ft-pos.mjs`, `.tools/ft-pos4.mjs` y `.tools/ft-pos5.mjs` resuelven cada `linea(VAR, N, aguja)` hasta el archivo y el renglón que la variable designa —con alias, plantillas y mapas de módulos—, y pasados sobre el árbol ya re-anclado devuelven **4.011** agujas con **0** movidas. Quedan rojas **10** pruebas en **7** archivos, y no se pueden re-anclar sin mentir: `rondaDF` (**2**), porque la guarda del tipo de imagen desapareció del `206` de `apps/mobile-ui/src/web-browser.ts:73` y el `limit: Number(item.downloadLimit) || WEB_DOC_LIMIT` fue sustituido por `documentLimit(...)`; `rondaDG` (**2**), porque el techo del documento pasó de 64 MB a 4 GB por el módulo nuevo, o sea que cambió la premisa y la aguja da `NaN`; `rondaDK` (**1**), porque el par `VOICE_BAD_CONTAINER`/`VOICE_MIN_BYTES` se reorganizó con la partición de las subidas y los dos `indexOf` del cuerpo dan −1; `rondaDI` (**1**) y `webScope` (**1**), porque `SettingsPage.tsx:247` pinta ahora la cola con `web={hostOnly}`; `rondaFI` (**1**), porque la fila proyectada del medio cambió de forma —`apps/api/src/telegram/web-operations.test.ts:3606` escribe `downloadLimit: 4000 * 1024 * 1024`—; y `rondaFF` (**2**), porque el brazo de edición ya no borra el archivo: `apps/api/src/telegram/web-operations.ts:3200` hace `(sent?.(token, result) ?? drop(token))`, igual que `:1711`, `:1726` y `:1901`, y eso es una decisión de comportamiento ajena, no una aguja movida. Las diez quedan nombradas en el censo y se re-anclan cuando ese trabajo esté comiteado, porque solo entonces hay un commit contra el que medirlas. Lo que la ronda no hizo, dicho en el orden en que se nota: **no se corrió `pnpm build`**, porque reescribiría `apps/web/dist` con el trabajo de transferencias e invalidaría las agujas del paquete, que sigue en `index-CgbCcfu2.js` (**1.025.239**); **no se tocó una línea** de app, del puente ni de Android; y **cero cuenta real y cero viaje al miniPC**: FT lee el árbol y los registros, no habla con Telegram. Lo que sí se comitea, y cambió a mitad de la ronda: a las **11:31:33** el trabajo ajeno entró en `748d686` —«límites de Telegram y transferencias grandes con carga acotada», ya en `origin/main`—, así que los valores que FT pincha ahora existen en un commit y el lote se comitea encima para devolver main a verde; las diez de comportamiento son la deuda con la que abre la ronda siguiente. Las puertas cierran el lote: el cotejo sale con código **0** y la línea intacta —**822** llamadas en **43** archivos (458 tipos, **281** verbos de 1076) más las ocho cifras de métodos de la FS—, `corepack pnpm -r typecheck` da los **11** paquetes **Done** (`.tools/ft-typecheck.log`) y la pasada definitiva (**128,29 s**, `.tools/ft-suite4.log`) cierra **343** archivos con **7.380** pruebas, **7.370** verdes y las diez de arriba.
Antes de FT, el bloque más reciente no baja código al gateway: le da la vuelta al cotejo de nombres y cuenta los **17** que Android declara y la web no sabe contestar (ronda FS). Lo que existía estaba escrito desde la web hacia afuera: `scripts/check-web-parity.mjs:21` exige que la lista RPC y sus brazos cuadren, `:23` que ningún brazo invente un nombre que `BridgePolicy.java` no declare («Método no declarado por Android»), y `:147`/`:148` los dos recortes que salen de barrer `apps/mobile-ui/src` —**13** métodos que la interfaz llama y nadie contesta, **14** que nombra sin brazo—. Los cuatro miran lo que alguna capa escribe, así que lo que Android tiene y ninguna capa nombra quedaba fuera de la cuenta: la pastilla mostraba **14** y la realidad eran **17**. Medido sobre el árbol: `BridgePolicy.java` declara **406** nombres, `NativeBridge.java` despacha **482** `case` y la web arma **387** brazos entre sus cuatro listas (`WEB_METHODS` **354** + `HOST_ONLY_METHODS` **5** + `web-browser.ts` **26** + `connect`/`logout`); **19** declarados no tienen brazo web y dos de esos son cadenas de parámetro del propio `BridgePolicy` (`id`, `params`, el mismo ruido que `:18` descarta con `method`), o sea **17** métodos. Los **17** tienen su `case`, que es lo que los hace cuenta y no errata: `groups.banned` en `:586`, `business.bot.pause` en `:657`, `business.bot.remove` en `:658`, `emojiStatus.state` en `:801`, y los trece restantes en sus familias de cuentas, llamada, agenda, visor nativo, asistente y actualización. La partición sale exacta y `rondaFS.test.ts` la fija por familia: **13** los llama la interfaz (`accounts.add`/`.remove`/`.switch`, `call.open`, `contacts.sync.set`/`.now`, `media.play`, `native.assistant`, `native.settings`, `updates.open`/`.start`/`.check`/`.complete`), **1** solo se nombra en el aviso de alcance (`groups.banned`, `desktopScope.ts:93`) y **3** no los escribe ninguna capa —`business.bot.pause`, `business.bot.remove` y `emojiStatus.state`, y este último con su razón escrita en `desktopScope.ts:58-60`: la marca viaja en el estado empujado, así que ninguna pantalla la pide—. Por qué no se veía: la cuenta nunca estuvo mal, estaba incompleta; los **14** son correctos y son lo que la interfaz sabe, y los **3** sobrantes eran invisibles porque el corte se alimentaba de la interfaz y no de Android. Lo que FS no hace, dicho donde se nota: no declara ningún brazo —`WEB_METHODS` sigue en **354**, `rpc.ts` en **532** renglones y el cotejo TDLib en **822** llamadas sobre **43** archivos (458 tipos, **281** verbos de 1076)—, y no cierra ninguno de los **13** huecos, porque cerrarlos es escritura o superficie de aparato; `media.play` además no puede pasar a `HOST_ONLY_METHODS` tal cual, ya que `MediaView.tsx:123` y `:169` dependen de que la petición revise el archivo y lo rechace antes de ofrecer el reproductor del aparato. Los pesos del lote caben en dos archivos: `scripts/check-web-parity.mjs` va de **160** a **168** renglones y de **10.668** a **11.430** bytes con el comentario, las dos constantes y la clave del informe, y estrena `apps/mobile-ui/src/rondaFS.test.ts` —**205**/**13.596**/`7bbfc31a377b…`, **11** pruebas en **3** bloques—. Van con ellos los **29** renglones de aguja del lote en **14** archivos de prueba, ninguno aflojado: **21** los movió el arreglo ajeno del 1 de diciembre —**17** del peso de `tdlib.ts` (**153.268**→**153.281**, tres renglones reescritos sin abrir uno), **2** de la puerta de edad (`tdlib.ts:608` cuelga el recibo de `ageStateOf(this)!` y `App.tsx:1265` deja de levantarla en la web con `&&!web`), **1** de `httpPort.ts` (**18.172**→**18.290**, el `logout` que ahora manda `{onlyPending:true}`) y **1** de posición (`rpc.test.ts:74`→`:73`)— y **8** los sumó la propia ronda: **3** del renglón del portón (**160**→**168**), **4** de la torre en `rondaFR.test.ts` (**1.096**→**1.097** renglones y **190.373**→**194.913** bytes, más las dos frases que ceden el turno con su prefijo «Antes de FS, …») y **1** por la fila `586: ['groups.banned']`, que `citasNativas.test.ts` exige registrar en cuanto la ficha cita la rama del puente por su número, con sus dos agujas de cuenta (**181**→**182** filas y **698**→**711** números citados). Cero cuenta real y cero viaje al miniPC: FS lee el árbol y el puente, no habla con Telegram, y el paquete del navegador sigue siendo `index-CgbCcfu2.js` (**1.025.239**, `8016e544b956…`) porque ninguna línea de app cambia con este lote.
Antes de FS, el bloque más reciente baja al gateway el aviso del fondo por defecto de la cuenta y sube sus dos huecos hasta el lienzo (ronda FR), que son las dos carreras que la FP dejó nombradas sin cerrar y el único camino que tiene la web para enterarse de un fondo cambiado en otro aparato. Lo que faltaba no era la tienda ni los brazos, que la FP ya espejó, sino el oído y la salida: `TdSession.java:318` guarda la fila del modo que dice `for_dark_theme` con el `background` nulo convertido en `NO_DEFAULT_BACKGROUND` (`:55`) y emite `appearance`; `NativeBridge.java:127` oye ese aviso, pasa lo oído a las preferencias con `rememberCloudBackgrounds` (`:5447-5458`) y cierra con un `schedule()` **sin condición**; y `NativeSnapshot.java:545` publica `AccountBackgrounds.slots(...)` **dentro** del bloque `appearance`, que es de donde lo lee `App.tsx:468` para escribir `--cloud-background`. En la web no existía ninguno de los dos extremos: `slots()` no tenía consumidor —el fotograma del gateway no traía la clave, así que `state.appearance.accountBackgrounds` solo se llenaba en el andamio (`preview.ts:2674`)— y el mapa de avisos de `tdlib.ts` seguía sin caso para `updateDefaultBackground`, uno de los ocho que la IV midió sin proyección. Ahora la tienda oye, absorbe y publica: `note` (`web-backgrounds.ts:245-247`) copia el `put` del aviso con su centinela, `known` (`:250`) copia `defaultBackgroundKnown` de `:1412` —la llave ausente no es «sin fondo», es «no lo sé», y por eso `absorb` no toca el hueco de un modo no oído (`:5451`), y `absorb` (`:260-282`) copia `rememberCloudBackgrounds` en su orden: los dos modos (`:5451`), la fila proyectada al oírla (`:5453`), la comparación con lo guardado **al entrar** (`:5454`) y la escritura solo si algo cambió (`:5458`), con los dos auxilios de `AccountBackgrounds.java` copiados uno a uno (`slotOf:285-288` de `:128-131`, `putSlot:291-299` de `:113-125`) y la dueña dentro del JSON (`:120`). `slots` (`:221-237`) es síncrono porque el `appearance` de Android se arma leyendo `SharedPreferences` sin esperar a nadie: la primera llamada que no tiene nada leído arranca la lectura y avisa por el `schedule()` que recibe en el constructor (`:226`), que es la copia del de `:127`, así que el fotograma sale dos veces antes que una vez; el caso del aviso está en `tdlib.ts:1434` —oír, absorber, republicar, en ese orden— y la reserva de la tienda con su callback en `:2113`, escrito encima del renglón que ya existía, que es lo que deja los **2.385** intactos. Por qué el pliegue va en el puerto y no en el contrato: los huecos entran como clave suelta del fotograma porque el resto del aspecto lo guarda el navegador (`web-appearance.ts:6-12`), y la pantalla ya los declaraba dentro del bloque (`contract.ts:210`), así que `httpPort.ts` los muda con `withHuecos` (`:243-249`) en los dos caminos —`:167` el del stream, `:203` el del rpc— y el bloque sale completo, que es lo que exige `bridge.ts:97`: el puente mezcla el parche de un golpe y un `state` con solo los huecos borraría el tema, la fuente y el tapiz del aparato. Un fotograma sin la clave no se toca (los parches de `auth`, los del sistema, los del aviso) y unos huecos que no son un objeto tampoco, que es lo que anclan las cinco pruebas del puerto. Lo que no viaja, dicho donde se produce: el `try` de `:5457` no tiene copia porque proyectar un objeto de JavaScript no puede fallar —lo único que cae aquí es la escritura del archivo, y esa se traga con el mismo `return false`—; el `changed("appearance")` del puente no se inventa como verbo nuevo, entra por el caso del mapa de avisos; y el `NO_DEFAULT_BACKGROUND` no se copia como objeto: el centinela de la web es `null` guardado en el mapa, que es lo que `known` distingue de la llave ausente. Por qué no se veía: `preview.ts` **sí** fingía los dos huecos dentro de su `appearance` (`:2674`, una sola ocurrencia en sus **3.787** renglones), así que en desarrollo el lienzo se pintaba con un fondo que el gateway jamás publicó. Los pesos: `web-backgrounds.ts` va de **225** a **300** renglones y de **11.593** a **16.032** bytes (`13f21d0401e4…`→`fff4b7daa15d…`) con las cuatro piezas nuevas escritas antes del cierre de la clase, `tdlib.ts` no cambia de renglón (**2.385**) y suma **888** bytes (**152.380**→**153.268**, `c5bf9db3e0cb…`→`5e9e4f8058c1…`) en tres renglones reescritos (`:652`, `:1434`, `:2113`), `web-state.ts` no cambia de renglón (**326**) y suma **291** (**27.014**→**27.305**, `e4c0c64c39af…`→`ff659622addf…`) con la clave pegada a `notifications` de `:210`, y `httpPort.ts` va de **233** a **249** renglones y de **16.996** a **18.172** bytes (`1a8aa807fc52…`→`b22abb28c803…`) con la función del pliegue y sus dos llamadas; estrena `apps/api/src/telegram/web-backgrounds.test.ts` —**166**/**9.205**/`d6cc95fad1ff…`, **12** pruebas en **3** bloques— y `apps/mobile-ui/src/rondaFR.test.ts` —**394**/**30.077**/`b07fbafb4673…`, **29** pruebas en **5** bloques—. El portón no cobra nada: siguen **822 llamadas en 43 archivos (458 tipos, 281 verbos de 1076)**, las mismas cifras de la FP, porque este lote no habla con TDLib ni estrena archivo en el gateway, y las siete cifras de métodos salen intactas —**RPC=354, navegador=26, sesión=2, host-null=5, invocados-literales=325, pendientes=13, nombrados-sin-brazo=14**—. **45** renglones de aguja en **14** archivos de prueba quedan re-anclados con este lote —los pesos de los cuatro archivos que mueven renglón o byte, las cuatro sumas del cotejo, las dos cifras del portón, el título y las dos listas de la IV, la negación de la III y la lectura del puerto por la FQ—, ninguno aflojado; la criba de `webStateContract.test.ts` estrena además doce renglones propios, que es lo que cuesta enseñarle el pliegue del puerto sin dejar de exigir que todo lo demás esté declarado. Y este lote cambia el paquete publicado: el bloque pasa de `index-CqXolzcY.js` (**1.013.700**, `3dd3894b6132…`) a `index-Dz3r-kvq.js` (**1.013.927**, `d808ce3cb7af…`), **+227** bytes, con la hoja `index-DHswfI_7.css` (**237.011**, `17b5af936f44…`) intacta y `apps/web/dist/app/index.html` (**949**, `85804c512353…`→`5b2514e5c9f5…`). Lo que FR cierra: con `slots()` ya tiene consumidor, `UpdateDefaultBackground` ya tiene caso en el gateway y el fondo ya tiene camino hasta el `--cloud-background`, **ningún par gateway↔interfaz queda frágil** de los ocho que midió la FL ni quedan carreras abiertas de la FP. Lo que queda dicho y no callado: la verificación en vivo del aviso sigue pendiente, porque oírlo exige cambiar el fondo de una cuenta real desde otro aparato —escritura, sin autorizar—, y el canje de `premium.gift.apply` contra una cuenta real también, como lo dejó la FQ. Cero cuenta real y cero viaje al miniPC con este lote: las doce pruebas del almacén van sobre un archivo temporal creado con `mkdtemp` y las cinco del puerto sobre un `fetch` y un `EventSource` falseados.
Antes de FR, el bloque más reciente baja a la interfaz y al gateway la pregunta del canje (ronda FQ), que es el último de los pares que la FL nombró ocho, el que la FP dejó escrito y el único cuya reparación tocaba una escritura: `premium.gift.apply`, con el cuadro de `NativeBridge.java:4442-4443` por delante. Lo roto aquí no era la forma del `check` ni la de las `opciones`, que la FM ya espejó, sino el borde del brazo: `apps/api/src/telegram/web-operations.ts:2683-2686` lanzaba `applyPremiumGiftCode` con la criba heredada del `check` y devolvía `result`, o sea el `{ _: 'ok' }` de TDLib, así que `PremiumPanels.tsx:100` —que escribe `if(await request<boolean>('premium.gift.apply',…))`— recibía un objeto `truthy`: la web canjeaba sin preguntar nada y declaraba el canje hecho, y encima sin mirar de qué cuenta venía el `accountId`. La doctrina de la confirmación no se cambia en esta ronda: el `Dialogs` del puente **no** baja al gateway como parámetro —lo dicen `:939-940` y el brazo de `chat.boost.apply` en `:2563-2566`—, porque quien resuelve el cuadro es la pantalla antes de llamar; lo que sí baja es lo que el `setPositiveButton` de `:4443` hace después de confirmado: la comparación de la cuenta y el `true` de la respuesta. Por eso las dos frases viajan por el contrato (`contract.ts:108`, `GIFT_APPLY_TITLE` y `GIFT_APPLY_BODY`, palabra por palabra de `:4443`, **494** bytes pegados al tipo del regalo sin abrir renglón) y la pregunta se pinta dentro de la ficha (`PremiumPanels.tsx:114`, con su `asking` de `:86`, su «Cancelar» que solo cierra la pregunta y su «Canjear» que llama), y el enrutado de `:160` distingue las dos plataformas con `web={state.platform==='web'}`: en Android el cuadro lo pone el puente, así que la pantalla llama derecho en vez de duplicar la pregunta. El brazo conserva sus cuatro renglones y delega en `premiumGiftApplyDto` (`:5491-5496`, escrito por debajo de `backgroundSetDto`, así que ninguna cita de posición se mueve: `forum.topics` sigue en `:2640`, `forumChat` en `:5240`, `giftCodeCreator` en `:5343`, `communityStatsDto` en `:5423` y los dos brazos de la FP en `:5441` y `:5462`): la criba primero —`BridgePolicy.text:61` con el techo de `:4442` y `StarsPolicy.giftCode:461`—, la cuenta comparada con `context.selfId()` y negada con la palabra exacta del puente («La cuenta cambió. No se canjeó el código.») **antes** de lanzar nada, la orden escrita con su `_: 'applyPremiumGiftCode'` literal y `true` solo después de que Telegram responda. Lo que no viaja, dicho donde se produce: el `requireAccount()` de `:4442` no se repite, porque el borde ya lo hace (`rpc.ts:109`, con su 401 y el muro de edad) y el `accountId` no lo criba nadie más (`rpc.ts:505` lo deja en manos del brazo); el `schedule()` de `:4443` no tiene copia, porque aquí la pestaña vuelve a leer `premium.state`; y los dos `a.ok(false)` de `:4443` tampoco, porque la web no llama si la respuesta es «Cancelar» y el brazo no tiene camino de devolver `false` —eso es lo que ancla `rondaFQ.test.ts` y lo que la nota de `PremiumPanels.tsx:116` cuenta en la pantalla—. Por qué no se veía: `preview.ts` tiene **0** ocurrencias de `premium.gift` en sus **3.787** renglones, así que en desarrollo la pestaña se callaba en el rechazo del andamio y solo el gateway real canjeaba a escondidas. Los pesos: `web-operations.ts` va de **5.478** a **5.496** renglones y de **367.524** a **369.220** bytes (`15e2a65ab691…`→`8e7da5bce15d…`), `web-operations.test.ts` de **5.424** a **5.454** (**396.658**→**398.931**, **455**→**459** pruebas) con el bloque nuevo `:5426-5454`, `contract.ts` **256** renglones sin mover y **35.103**→**35.597** (`9317b8d3b8e3…`→`1d04123d8c94…`), `PremiumPanels.tsx` **161** sin mover y **13.534**→**14.450** (`0ad2aedae191…`→`ec53ba77775e…`), `premium.css` de **57** a **58** (**5.120**→**5.229**) con la fila de `.premium-ask small`, y estrena `apps/mobile-ui/src/rondaFQ.test.ts` —**252** renglones, **20.194** bytes, `6e271e77af4f…`, **20** pruebas en **4** bloques—. El portón no cobra nada: siguen **822 llamadas en 43 archivos (458 tipos, 281 verbos de 1076)**, las mismas cifras de la FP, porque `applyPremiumGiftCode` ya estaba escrito en el brazo y no entra ni sale un verbo; las siete cifras de métodos intactas —**RPC=354, navegador=26, sesión=2, host-null=5, invocados-literales=325, pendientes=13, nombrados-sin-brazo=14**—. **53** renglones de aguja en **18** archivos de prueba quedan re-anclados con este lote —los pesos de los cinco archivos que mueven renglón o byte, las cuatro sumas del cotejo, las dos cifras del portón y las dos de la torre—, ninguno aflojado. Y este lote sí cambia el paquete publicado, la primera vez desde la FK: el bloque pasa de `index-CFvvnBut.js` (**1.013.455**, `1b2389a2a1d0…`) a `index-CqXolzcY.js` (**1.013.700**, `3dd3894b6132…`), **+245** bytes, con su hoja `index-DHswfI_7.css` (**237.011**, `17b5af936f44…`) y `apps/web/dist/app/index.html` (**949**, `85804c512353…`). Lo que FQ cierra: **ningún par gateway↔interfaz queda frágil** de los ocho que midió la FL, porque `premium.gift.apply` ya tiene pregunta, brazo y prueba; siguen abiertas las dos carreras que la FP nombró —`slots()` sin consumidor web y el aviso `UpdateDefaultBackground` sin caso en el gateway— y queda pendiente la verificación del canje contra una cuenta real, que es escritura y sigue sin autorizarse. Cero cuenta real y cero viaje al miniPC con este lote: las cuatro pruebas del gateway entran por el `invoke` falseado del archivo de prueba.
Antes de FQ, el bloque más reciente baja al gateway los dos brazos de los fondos de la cuenta (ronda FP), que son la pareja que la FO dejó nombrada y el último par del despacho que no se parecía a nada de lo que lee la pantalla. `apps/api/src/telegram/web-operations.ts:2210-2212` pedía `getInstalledBackgrounds` con `for_dark_theme: boolean(params.dark, false)` y contestaba `(result.backgrounds ?? []).map((b: any) => ({ name: b.name, type: b.type?._, ...b }))`: un arreglo pelado donde `CloudBackgrounds.tsx:38` declara `{ rows?: CloudBackground[] }` y `:40` mira `answer?.rows`, así que la pestaña decía «No se han podido leer los fondos de la cuenta.» sin que Telegram hubiera fallado nada, y el `type` recortado al nombre del tipo no era ninguno de los cuatro nombres que `cloud-backgrounds.ts:22-28` sabe notar. `:2214-2218` era peor: resolvía `chatId(context, params)` —o sea, la conversación abierta en ese momento, porque la pantalla no manda `chatId` (`CloudBackgrounds.tsx:62` y `:83`)— y llamaba a `setChatBackground`, el fondo de **un chat**, no el de la cuenta, con `background: null` y `type: null` a la vez; el documento de la clase (`TdApi.java:150972`) la limita a privados y secretos no borrados y a chats con nivel de refuerzo y `canChangeInfo`, así que desde el panel de la cuenta el pedido estaba condenado, y devolvía `true` después de `refreshChat`, una forma que `:64` no descarta y `:65-67` convierte en aviso con `cloudBackgroundLabel(answer)`: el mensaje salía con un nombre inventado encima de un cambio que no se había producido en la cuenta. Ahora los dos brazos delegan sin mover su renglón: `backgroundsListDto` (`:5441-5449`) copia `NativeBridge.java:5471-5480` —el modo leído como `optBoolean`, con lo que no es `true` valiendo `false`; el elegido sacado de la tienda **antes** de gastar la orden, como `chosenBackground(dark)` de `:5477`; una sola pregunta, porque `forDarkTheme` es el orden de la respuesta y no un filtro; la cuenta comparada a la vuelta con la frase del puente (`:5476`); y `{rows}` con las filas proyectadas—, y `backgroundSetDto` (`:5462-5478`) copia `:5491-5513` en su orden: identificador cribado por `BridgePolicy.id:59` y `InputBackgroundRemote` con el `type` nulo (`:5497`, donde el documento dice «pass null to use the default type of the remote background»), o relleno nuevo a partir de los colores (`:5501`), o la negación con la palabra de la clase (`:5503`), y la fila que devuelve Telegram marcada con su propio identificador (`AccountBackgrounds.java:89`) y escrita en el hueco del modo pedido antes de contestar (`:5507-5508`). La proyección estrena `apps/api/src/telegram/web-backgrounds.ts` —**225** renglones, **11.593** bytes, `13f21d0401e4…`, **4** literales `_: `—, espejo de `AccountBackgrounds.java:24-214`: los cuatro tipos con su nombre estable (`:26-29`), las tres frases palabra por palabra (`:31-33`), el CSS de las tres formas de relleno (`:51-70`), el giro convertido porque Telegram mide desde la vertical y CSS desde abajo (`:207-209`), la fila de siete claves con el identificador en texto porque un `long` de Telegram no cabe en JavaScript (`:79-80` y `:87-97`), las dos reglas del color —`#rrggbb` y `#rrggbbaa`, siempre con almohadilla, y los dos últimos dígitos descartados (`:198-204`)— y la tienda de los dos huecos con la dueña dentro del JSON (`:113-149`). Lo que no viaja, dicho donde se produce: el `schedule()` de `:5509` no tiene copia porque en Android ese republish del `appearance` es lo que publica los dos huecos (`NativeSnapshot.java:545`) y en la web el bloque lo guarda el aparato (`apps/mobile-ui/src/web-appearance.ts:6-12`), así que la pantalla se refresca leyendo otra vez, como ya hace `CloudBackgrounds.tsx:65`; y los dos `catch` de `:5478` y `:5511` cubren fallos del `JSONObject` de Android, que proyectar un objeto de JavaScript no puede reproducir. Dos cosas quedan dicho aquí y no calladas: `slots()` es la copia de `NativeSnapshot.java:545` pero no tiene consumidor web —`App.tsx:468` pinta `state.appearance.accountBackgrounds`, declarado en `contract.ts:210`, y fuera del andamio (`preview.ts:2674`) nadie escribe esa clave—, así que el fondo puesto tiene forma de respuesta y sigue sin camino hasta el lienzo; y la tienda solo sabe lo que WRGram puso, porque el aviso `UpdateDefaultBackground` (`TdSession.java:318`) continúa sin tener caso en el gateway, que es uno de los ocho que la IV midió sin proyección. El archivo del despacho va de **5.432** a **5.478** renglones y de **363.605** a **367.524** bytes —los dos brazos caben en los ocho renglones que ya ocupaban y los dos ayudantes caen por debajo de `communityStatsDto`, así que ninguna cita de posición se mueve: `forum.topics` sigue en `:2640`, `forumChat` en `:5240`, `giftCodeCreator` en `:5343` y `communityStatsDto` en `:5423`—; `tdlib.ts` no cambia de renglón (**2.385**) y suma **532** bytes (**151.848**→**152.380**) con los cuatro trozos escritos encima de líneas que ya existían: la importación en `:21`, el campo y su reserva perezosa en `:2111` y `:2113` —la ruta, `backgrounds.json`, dentro del directorio privado de la sesión— y el brazo del contexto en `:2292`. `web-operations.test.ts` sube de **5.300** a **5.424** (**384.445**→**396.658**, **446**→**455** pruebas) con el bloque `:5301-5424`, y la importación del espejo va pegada al renglón sexto en vez de abrir uno, que es lo que deja intactas las agujas de posición del bloque de la FN (`:5039`) y del de la FO (`:5159`); estrena `apps/mobile-ui/src/rondaFP.test.ts` (**384**/**32.754**/`7182b004e946…`, **29** pruebas en **7** bloques). El portón cobra lo justo: **822 llamadas en 43 archivos (458 tipos, 281 verbos de 1076)** frente a las **816** en **42** (**454** tipos, **281** verbos) de la FO, que son seis llamadas netas —las cuatro del espejo y las tres del brazo, menos el `setChatBackground` que sale—, un archivo porque el módulo nuevo escribe literales, cuatro tipos —los cinco que entran menos el que sale— y los verbos intactos, porque `setDefaultBackground` entra en el momento exacto en que `setChatBackground` se va. Las siete cifras de métodos salen sin tocar —**RPC=354, navegador=26, sesión=2, host-null=5, invocados-literales=325, pendientes=13, nombrados-sin-brazo=14**— porque los dos nombres ya estaban declarados en `BridgePolicy.java:56` y ya los pedía la pantalla. Por qué no se veía: `preview.ts` **sí** finge las dos ramas —`backgrounds.list` en `:2616`, el `background.set` por identificador en `:2620` y su lectura devolviendo `{rows}` con la forma del contrato (`designBackgrounds:2680`)—, así que en desarrollo la pestaña se llenaba y el hueco estaba debajo, en el gateway; ninguno de los dos brazos tenía una sola prueba en el archivo de prueba. **94** renglones de aguja en **22** archivos de prueba quedan re-anclados con este lote —los pesos de los tres archivos del gateway y de su prueba, el cotejo en las cuatro sumas, las dos cifras del portón y las dos de la torre—, ninguno aflojado. Lo que FP deja escrito: **un par gateway↔interfaz sigue frágil** —`premium.gift.apply`, al que le falta además el cuadro de confirmación nativo de `NativeBridge.java:4442-4443` y es interfaz más escritura contra una cuenta—, y las dos carreras que este lote deja nombradas sin cerrar: los dos huecos del fondo hasta el `--cloud-background` y el aviso `UpdateDefaultBackground` hasta su caso. Cero cuenta real y cero viaje al miniPC con este lote: la lectura y la puesta están probadas contra el `invoke` falseado del archivo de prueba, y ninguna se pidió a Telegram.
Antes de FP, el bloque más reciente baja al gateway los dos brazos de lectura que quedaban frágiles (ronda FO), `emojiStatus.options` y `groups.stats`, los dos que la FN dejó nombrados y que cabían en una ronda de formas: sin tocar la interfaz y sin escribir contra una cuenta. `apps/api/src/telegram/web-operations.ts:2105-2108` pedía `getDefaultEmojiStatuses` y proyectaba `(result.emoji_statuses ?? result.statuses ?? []).map((s: any) => ({ emoji: s.emoji ?? '', ...s }))`, y ninguna de las dos claves existe: `GetDefaultEmojiStatuses` (`TdApi.java:126817`) contesta `EmojiStatusCustomEmojis`, que trae `customEmojiIds`, y los dos pasos que el puente encadena detrás —`GetThemedEmojiStatuses` (`:136047`) y `GetRecentEmojiStatuses` (`:133407`)— no se preguntaban nunca; `contract.ts:233` declara `{id, emoji?, expiration?, media?}` y `EmojiStatusSettings.tsx:151` pinta lo que vuelve, así que la pestaña salía con filas sin identificador y sin dibujo, y al pulsar una no había `id` que mandar a `emojiStatus.set`. `:3040-3044` devolvía el `ChatStatistics` crudo de TDLib con el `is_dark` elegido por la pantalla (`boolean(params.dark, false)` en `:3042`), `GroupStatsPanel.tsx:35` exigía `Array.isArray(value.values)` y la tarjeta se caía a «No se pudieron preparar las estadísticas.» sin que Telegram hubiera fallado nada. Ahora los dos brazos delegan sin mover su renglón: `emojiStatusOptionsDto` (`:5393-5414`) copia `NativeBridge.java:318-337` —los tres pasos en el orden del puente y cada error cayendo hacia el siguiente (`:323-325`), la criba de `addEmojiStatusIds:329` con sus doscientas plazas y su identificador repetido descartado, el `ids.put(...)` de `:325` que **no** pasa por esa criba y por eso puede traer el cero y écrasinar una caducidad sin cambiar de plaza, `[...ids.keys()].slice(0, 200)` contra el `new long[Math.min(ids.size(),200)]` de `:333`, la cuarta lectura que si falla contesta las filas sin medios (`:336`) y la fila de `:341-342` con `media` y `emoji` solo dentro del `if (sticker != null)`—; `communityStatsDto` (`:5423-5432`) copia el brazo de `:887` en su orden: chat mirado antes de preguntar (`target(p)`), supergrupo exigido antes de gastar la orden, `is_dark: false` fijo como en el puente, la cuenta comparada a la vuelta y la forma al final. El aplanado vive en `apps/api/src/telegram/web-statistics.ts`, **117** renglones y **6.939** bytes que espejan `GroupChatStats.java:26-101`: las cuatro frases palabra por palabra (`:27-30`), las once fichas de las dos variantes pasando por la misma criba (`statsCard:47-54` contra `put:83-88`) —sin número acabado no hay ficha y sin `previous` acabado no hay crecimiento, que es lo que `groupStats.ts:59` necesita para no dibujar una flecha inventada—, el `yyyymmdd` pasado a ISO (`statsDay:57-60` contra `day:98-100`), el periodo que se poda con ceros (`:93`), la tabla que salta la fila nula (`:72`) y la tercera forma devuelta como `undefined` (`:77`), o sea el `a.fail(GroupChatStats.BROKEN)` del puente. Dos cosas no viajan y están escritas donde se producen: `explain:43` devuelve en Android el texto de Telegram tal cual para lo que no es 403, y la web no lo publica porque `safeTdlibError` (`tdlib.ts:504`) lo sustituye por una frase suya, así que el espejo cierra cualquier otro rechazo con `STATS_BROKEN`; y el nombre de los que más escriben sale de `userOf` —la caché de la sesión con su `getUser` de reserva— en vez del `session.user(id)` más el `requestUser(id)` que en Android lanza sin esperar. El archivo del despacho sube de **5.350** a **5.432** renglones y de **358.345** a **363.605** bytes con las cuatro funciones escritas por debajo de `giftCodeCreator`, así que no se movió ninguna cita: `forum.topics` sigue en `:2640`, `forumChat` en `:5240`, los brazos de la FL en `:5258` y `:5286` y los de la FM en `:5304`, `:5324`, `:5338` y `:5343`, con su llave de cierre en `:5350`; `web-operations.test.ts` sube de **5.158** a **5.300** (**370.313**→**384.445**) con sus nueve pruebas nuevas y `apps/mobile-ui/src/rondaFO.test.ts` entra con las suyas. El portón cobra lo justo: **816 llamadas en 42 archivos (454 tipos, 281 verbos de 1076)** frente a las **813** en **42** (**452** tipos, **279** verbos) de la FN, que son los dos pasos del estado emoji que el gateway nunca pedía y la segunda `getCustomEmojiStickers` del puente; los archivos siguen siendo cuarenta y dos porque el módulo nuevo no escribe ninguna literal `_: `. Las siete cifras de métodos salen intactas —**RPC=354, navegador=26, sesión=2, host-null=5, invocados-literales=325, pendientes=13, nombrados-sin-brazo=14**— porque los tres nombres ya estaban declarados y ya los pedía la pantalla. Setenta y un renglones de aguja en **19** archivos de prueba se re-anclan con este lote —los pesos de los dos archivos del despacho y de su prueba, el cotejo de las cuatro sumas y las dos cifras del portón—: **61** los de la primera pasada y **10** más después del typecheck, que al anotar seis mocks subió **58** bytes el archivo de prueba y movió con ellos el delta que esas agujas cuentan en su comentario. Las de posición no se tocan: `linea(operaciones, 5350, '}')` y los `tramo(...)` de la FM y de la FN siguen midiendo lo mismo, que es lo que obliga a devolver el brazo de `groups.stats` a su número de renglones después de que el primer intento lo subiera uno. Por qué no se veía, y aquí la pareja tiene dos respuestas: `preview.ts` sí finge las estadísticas (`:2422-2430`, con el muestrario de `statsSample:3423`), así que la tarjeta se llenaba en desarrollo y el hueco estaba debajo, en el gateway, mientras que **0** ocurrencias de `emojiStatus` en sus **3.787** renglones mandaban la pestaña al rechazo genérico de `:2628` —«Vista sintética: esta acción requiere una cuenta real en Android. No se ha enviado nada.»—, que suena a limitación del andamio y no a forma equivocada. Lo que FO deja escrito: **dos pares gateway↔interfaz siguen frágiles** —`premium.gift.apply`, al que le falta además el cuadro de confirmación nativo de `NativeBridge.java:4442-4443` y es interfaz más escritura contra una cuenta, y `backgrounds.list`, que necesita el almacén por cuenta, su `UpdateDefaultBackground` y el verbo de TDLib correcto antes de poder tener forma—. Cero cuenta real y cero viaje al miniPC con este lote: los dos brazos son de lectura y están probados contra el `invoke` falseado del archivo de prueba.
Antes de FO, el bloque más reciente baja al gateway los dos brazos de los alcances de notificación (ronda FN), que es el par que quedaba nombrado de la deuda de la FM y el único cuya escritura hacía daño. `apps/api/src/telegram/web-operations.ts:3279-3286` era así hasta hoy: la lectura preguntaba solo por `notificationSettingsScopePrivateChats` y devolvía el `ScopeNotificationSettings` crudo de TDLib, mientras `contract.ts:70-72` declara `{scopes,sounds}` con once claves por alcance —`NotificationScopesPanel.tsx:149` exige un arreglo y la pantalla se queda en «No se pudieron leer los ajustes de notificación de Telegram.» sin que Telegram haya fallado nada, y `missingScopes` (`scopeSettings.ts:34`) no llega ni a hablarse—. La escritura era el daño: el brazo leía `params.settings`, una clave que la pantalla nunca manda porque `NotificationScopesPanel.tsx:177` envía `patch`, así que llegaba `{}` y `setScopeNotificationSettings` sustituye el objeto entero; lo que salía era un alcance puesto con las claves de fábrica —o rechazado por TDLib antes de eso— mientras la pantalla, que pide la fila del alcance en `:180`, respondía «Telegram no confirmó el ajuste de notificación.» encima de un cambio ya intentado. Ahora los dos brazos delegan, ocho renglones por ocho renglones y sin mover ninguno, en `apps/api/src/telegram/web-scopes.ts`, **241** renglones y **15.363** bytes que espejan `ScopeSettings.java:14-242` sobre `NativeBridge.java:1462-1536`. La lectura (`scopesRead:194-208`) hace las tres órdenes seguidas de `scopeStep:1467-1477` —no hay caché local que se adelante, que es por lo que el puente encadena en vez de agrupar— y tolera que la lista de sonidos falte (`savedSounds:1479-1489`), porque solo aporta nombres y los dos estados «-1» y «0» siguen siendo válidos sin ella. La escritura (`scopeSave:216-241`) copia el orden de guardas de `saveScopeSettings:1490-1507`: cuenta primero (`:1493`, y ahí `false`, no un rechazo), alcance después (`:1495-1496`), parche vacío (`:1498`), lectura fresca de lo que Telegram dice en ese instante (`:1499`) y la lista de sonidos pedida solo si se toca un sonido (`:1500-1505`); luego `prepareScope:1509-1529`, o sea `scopeMerge:162-181` con las nueve claves de `ScopeSettings.merge:99`, la guarda de que algo cambie (`:1520`, `scopeSame:182-187` contra `sameAsRead:231`) y la fila proyectada de la releída (`:1526`, `respondScope:1530-1536`). **La fusión es la guarda**: se parte de lo que Telegram acaba de contestar y solo viaja lo que se tocó (`ScopeSettings.java:9-12`), así que una clave que la interfaz no gestiona —`use_default_mute_stories` es el caso— no puede escribirse por accidente, y las claves del parche se rechazan (`:104-106`) en vez de ignorarse, que es lo que `scopeAllowed:127` y `scopeKnown:130` sostienen con `SCOPE_KEYS:64`, las mismas nueve en el mismo orden de `scopeSettings.ts:22`. Los techos son los del puente, no los de la pantalla: **2.147.483.647** para el silencio indefinido (`ScopeSettings.java:15`), los centinelas «-1» y «0» (`:16-17`), sesenta sonidos (`:18`) y sesenta y cuatro de nombre (`:19`), con el título recortado y el tope aplicados en `scopeSounds:115-124`. Lo que no viaja, dicho donde se produce: el cuadro de `confirmScope:1537-1550` no tiene copia web porque la confirmación ya existe en la pantalla —el bloque «Cambiará» de `NotificationScopesPanel.tsx:110-121`, que redacta las mismas frases con `scopeSettings.ts` y no dispara la escritura si no hay nada que cambiar—, y con él cae la segunda lectura de `:1522`, la que descarta el cambio si el ajuste se movió mientras se leía el diálogo, porque sin diálogo no hay delay entre la lectura y la escritura. Lo que sí viaja es `false` de `:1493`, que la pantalla lee en `:179` como «Cancelado. En Telegram no ha cambiado ningún ajuste.», y el `schedule()` de `:1525`, que aquí es la releída de `:1526`. El archivo del despacho no cambia de renglón: va de **358.106** a **358.345** bytes con los dos brazos delegados y el `import` pegado al de la EZ, así que no se movió ninguna cita —`forum.topics` sigue en `:2640`, `forum.open` en `:2891`, `message.edit.media` en `:3189`, `forumChat` en `:5240`, las proyecciones de la FL en `:5258` y `:5286` y las de la FM en `:5304`, `:5324`, `:5338` y `:5343`—; `web-operations.test.ts` sube de **5.038** a **5.158** (**358.735**→**370.313**) con sus nueve pruebas nuevas, y el portón cobra lo justo: **813 llamadas en 42 archivos (452 tipos, 279 verbos de 1076)** frente a las **807** en **41** (**448** tipos, **278** verbos) de la FM, que son las diez llamadas del módulo nuevo menos las cuatro que deja el puente, los cuatro tipos que faltaban (los dos alcances que no se pedían, `scopeNotificationSettings` y la lista de sonidos) y el verbo `getSavedNotificationSounds`, que el gateway no escribía. Las seis cifras de métodos siguen intactas —**RPC=354, navegador=26, sesión=2, host-null=5, invocados-literales=325, pendientes=13, nombrados-sin-brazo=14**— porque los dos nombres ya estaban declarados y ya los pedía la pantalla. Por qué no se veía, que aquí es lo contrario de las rondas anteriores: el andamio sí fingía los dos brazos —`preview.ts:2085-2102` devuelve `{scopes,sounds}`, fusiona con `effective` y contesta `false` al cambiar de cuenta—, así que en desarrollo la pantalla se comportaba exactamente como Android y el hueco estaba debajo, en el gateway. Lo que FN deja escrito: **cuatro pares gateway↔interfaz siguen frágiles** —los dos `return result` del despacho (`groups.stats`, `premium.gift.apply`) y los dos que proyectan a medias (`backgrounds.list`, `emojiStatus.options`)—, ninguno con una prueba que los mida, y a `premium.gift.apply` le falta además el cuadro de confirmación nativo de `NativeBridge.java:4442-4443`, que es un arreglo de la interfaz y una escritura. Cero cuenta real y cero viaje al miniPC con este lote: la escritura de alcances está probada contra un `invoke` simulado, no contra Telegram.
Antes de FN, el bloque más reciente baja al gateway la forma de la búsqueda de emojis y del regalo (ronda FM), que son tres de los ocho pares frágiles que la FK dejó nombrados. `apps/api/src/telegram/web-operations.ts:3300-3304` devolvía `(result.stickers ?? []).map(s=>s)` —un arreglo de `Sticker` de TDLib pedido con `limit: 100`— donde el buscador de `App.tsx` declara `{id,emoji,media}`: la fila salía sin etiqueta, sin media y sin el `id` que `emojiStatus.set` necesita para poner el emoji. `:2687-2690` devolvía el `premiumGiftPaymentOptions` crudo, así que `PremiumPanels.tsx:117` no encontraba `options?.notice` y `:121-124` sacaba vacíos los cinco números de cada paquete. `:2679-2682` devolvía el `premiumGiftCodeInfo` en `snake_case`, y `:110` arma el título con `duration(info)`: con `month_count` en vez de `monthCount` pintaba «undefined de Telegram Premium», `info.used` (`:97`, `:110`, `:113`) era siempre falso y un código ya canjeado se ofrecía otra vez. Ninguno de los tres lanzaba durante el render, que es la palabra exacta con que la FK los llamó frágiles y no rotos. Ahora los tres brazos delegan, renglón por renglón y sin mover su número: `customEmojiSearchDto` (`:5304-5316`) copia `NativeBridge.java:4431` —los sesenta y cuatro de búsqueda con su `.trim()`, los cuarenta y ocho de respuesta **dentro** de la orden, el identificador sacado de `customEmojiId:4992-4995` con el `if(id<=0)continue` que deja fuera lo que no es emoji personalizado, y la media del puente registrada en el borde—; `premiumGiftOptionsDto` (`:5324-5328`) copia `:4436`, con la fila de cinco claves de `StarsPolicy.premiumGiftOption:428-431`, sus `option!=null` saltados y el aviso de `StarsPolicy.java:14`; `premiumGiftCheckDto` (`:5338-5341`) copia `:4437-4441`, o sea la criba de `StarsPolicy.giftCode:452-463` **antes** de preguntar y el creador resuelto, no inventado: `(user.firstName+" "+user.lastName).trim()` para persona (`:4438`) y ninguna clave si ese `GetUser` falla —el `answerGiftCode(value,"",…)` de la misma línea—, el título que guarda la sesión para canal (`TdSession.senderName:1315`, con su «Conversación» de reserva) y «Telegram» para lo demás (`:4439`); lo que vuelve es `giftCodeInfo:442-449`, con `creator` recortado a los ciento ochenta de `NativeSnapshot.limit:552` y `giveawayMessageId` solo si el código salió de un sorteo. La criba del código gana además los dos mil cuarenta y ocho de `BridgePolicy.text:61`, que son los que `PremiumPanels.tsx:107` deja pegar en el campo: antes se cribaba a ciento veintiocho y un enlace largo se negaba aquí mientras en Android se canjea. El brazo de canje (`:2684`) estrena la misma criba y el mismo techo porque `premiumGiftApply:4442` los comparte con `premiumGiftCheck:4437`, y así no queda el agujero contrario: un código de ciento veinte letras que `premium.gift.check` acepta y `premium.gift.apply` rechaza. Lo que a ese brazo le sigue faltando es el cuadro de confirmación, no la forma. Las tres cribas y las dos filas del regalo no viven en el despacho sino en `apps/api/src/telegram/web-stars.ts`, donde ya estaba `StarsPolicy` portado entero: `starGiftCode:437-446`, `premiumGiftOptionDto:449-455`, `premiumGiftCodeDto:462-477` y la frase `STAR_BAD_GIFT_CODE:29`, que sube un renglón las dos posiciones que lo leían (`rondaDW.test.ts:253` y `rondaFE.test.ts:203`). El archivo va de **427** a **478** renglones y de **24.645** a **27.278** bytes; `web-operations.ts`, de **5.294** a **5.350** y de **354.175** a **358.106**, con las cuatro proyecciones escritas por debajo de las dos de la FL, así que no se movió ninguna cita: `forum.topics` sigue en `:2640`, `forum.open` en `:2891`, `message.edit.media` en `:3189`, `forumChat` en `:5240` y los dos brazos de la FL en `:5258` y `:5286`; `web-operations.test.ts`, de **4.916** a **5.038** (**348.796**→**358.735**) con sus siete pruebas nuevas. El portón no cobra nada: los tres verbos se mandaban también antes y el `getUser` del creador sale por `userOf`, la lectura de sesión de siempre, así que siguen **807** llamadas en los mismos **41** archivos y la línea sale con **RPC=354**. Por qué no se veía: el andamio de `preview.ts` no tiene brazo para ninguno de los tres métodos —**0** ocurrencias de `customEmoji.search`, **0** de `premium.gift`—, así que la pestaña de Regalos se callaba en su `catch` de `PremiumPanels.tsx:87` y de `:93` con «Telegram no reconoció ese código.», que suena a Telegram caído y no a forma equivocada, y el buscador de emojis mostraba filas sin nombre, que parece que Telegram no tiene ese emoji; `premium.test.ts` mide el enrutado (`:12`, `:13`) y las frases del panel, nunca qué vuelve, y ninguno de los tres brazos tenía prueba en el gateway. Lo que FM deja escrito: **cinco pares gateway↔interfaz siguen frágiles** —los tres `return result` del despacho (`groups.stats`, `notify.scopes`, `premium.gift.apply`) y los dos que proyectan a medias (`backgrounds.list`, `emojiStatus.options`)—, ninguno con una prueba que los mida, y a `premium.gift.apply` le falta además el cuadro de confirmación nativo de `NativeBridge.java:4442-4443`, que es un arreglo de la interfaz y una escritura. Cero cuenta real y cero viaje al miniPC con este lote.
Antes de FM, el bloque más reciente baja al gateway las dos proyecciones de Premium (ronda FL), que son los dos pares que la auditoría de la FK marcó como rotos del todo. `apps/api/src/telegram/web-operations.ts:2659-2662` devolvía el `premiumState` de TDLib —`{ _: 'premiumState', state: {formattedText}, payment_options: [...] }`— y `PremiumPanels.tsx:29` hace `value?.paymentOptions.find(...)`: la clave no existe, el `find` lanza y la pestaña de Estado se cae al pintar. `:2691-2694` devolvía un arreglo de `Sticker` crudos y `:74` lee `stickers.stickers.length`, así que el de Ventajas hacía lo mismo. Con la FK esas dos caídas dejaron de ser una pestaña negra y pasaron a ser el panel del borde, que es un arreglo pero no es la pantalla. Ahora los dos brazos delegan, una línea por otra y sin mover los cuatro renglones que ocupaban: `premiumStateDto` (`:5258-5278`) copia `NativeBridge.java:4432` —la marca sale de `user.is_premium` del usuario propio, pedido antes que al estado; el aviso es la frase de `StarsPolicy.java:14` que ya llevan los brazos de Stars; el texto va recortado a seiscientos por el mismo `NativeSnapshot.limit:552`; si `getPremiumState` falla el puente responde igual el esqueleto (`a.ok(result)` en la rama de `failure`), y cada plan es la fila de seis claves de `StarsPolicy.premiumPaymentOption:434-439` con `is_current` e `is_upgrade` renombradas a `current` y `upgrade`—; `premiumStickersDto` (`:5286-5294`) copia `:4435` —el tope de veinticuatro va dentro de la orden, no lo corta la pantalla, los `sticker` nulos se saltan, la media es la del puente y lo que vuelve es `{stickers:[…]}`, registrada en el borde porque en la web `MediaView` solo puede pedir lo que la sesión recuerda—. Las dos proyecciones se escribieron por debajo de `forumChat`, así que no se movió ninguna cita: `forum.topics` sigue en `:2640`, `forum.open` en `:2891`, `message.edit.media` en `:3189` y la guarda de la FK en `:5240-5247`; el archivo va de **5.247** a **5.294** renglones y de **351.433** a **354.175** bytes. El portón no cobra nada: el `getUser` sale por `userOf`, la lectura de sesión que ya lo hacía, y los dos verbos se mandaban también antes, así que siguen **807** llamadas en los mismos **41** archivos. Por qué no se veía: el andamio de `preview.ts` no tiene brazo para ninguno de los dos métodos —**0** ocurrencias de `premium.state` y **0** de `premium.stickers`—, así que en desarrollo `useStatus` caía al `catch` de `PremiumPanels.tsx:22` y el panel de Ventajas al de `:51`, con «No se pudo leer el estado Premium.» por delante, que suena a Telegram caído y no a forma equivocada; `premium.test.ts` mide el enrutado (`:12`, `:13`) y esa frase (`:139`), nunca qué vuelve, y `web-operations.test.ts` no tenía ninguna prueba de estos dos brazos. Lo que FL deja escrito: **ocho pares gateway↔interfaz quedan frágiles** —los cinco `return result` del despacho (`groups.stats`, `notify.scopes`, `premium.gift.check`, `premium.gift.apply`, `premium.gift.options`) y los tres que proyectan a medias (`backgrounds.list`, `customEmoji.search`, `emojiStatus.options`)—, ninguno con una prueba que los mida. Ninguno lanza durante el render, que es lo que los hace frágiles y no rotos: `backgrounds.list` devuelve un arreglo donde `CloudBackgrounds.tsx:40` lee `answer?.rows`, así que la pantalla dice «No se han podido leer los fondos de la cuenta.» sin que TDLib haya fallado nada, y `customEmoji.search` devuelve `Sticker` crudos donde `App.tsx:1329` espera `{id,emoji,media}`, con la fila saliendo sin nombre. Cero cuenta real y cero viaje al miniPC con este lote.
Antes de FL, el bloque más reciente baja al gateway la guarda de `forumChat` y el borde de error de la interfaz (ronda FK), que son las dos deudas que FJ dejó escritas. `NativeBridge.java:2342-2348` rechaza antes de preguntar —«Los temas solo existen en foros de supergrupos.» si el chat no es supergrupo, «Este chat no es un foro.» si el supergrupo no tiene modo foro— y sus ocho brazos (`:2350`, `:2356`, `:2361`, `:2365`, `:2369`, `:2373`, `:2377`, `:2381`) la llaman; la rama web no lo hacía: mandaba el `getForumTopics` contra un chat cualquiera, TDLib contestaba su error y el `run` de la pantalla se lo comía, así que un foro mal pedido se veía como un foro vacío. La guarda se portó entera a `apps/api/src/telegram/web-operations.ts:5240-5247` —el chat sale de `chatOf`, el `is_forum` de un `getSupergroup`, las dos frases por `invalid` o sea **400** con motivo— y los ocho brazos del despacho cambian su `panelChat` por `forumChat` renglón por renglón, sin mover una línea citada: el archivo pasa de **5.230** a **5.247** renglones y de **350.050** a **351.433** bytes porque los diecisiete nuevos van al final, por debajo de la proyección de FJ. La otra mitad es el borde: `apps/mobile-ui/src/ErrorBoundary.tsx` —**37** renglones, **2.060** bytes— estrena `FailedPanel` y la clase, `error-boundary.css` —**6**/**860— la pinta, y `main.tsx` envuelve `<App />`, que es lo que faltaba para que un lanzamiento durante el render se parezca a una pantalla con mensaje y no al `--canvas` de `tokens.css:1`. El portón cobra una llamada, **806**→**807** en los mismos **41** archivos, porque el `is_forum` no viene en el objeto `chat`.
Antes de FK, el bloque más reciente baja al gateway la proyección de la lista de temas del foro (ronda FJ). `apps/api/src/telegram/web-operations.ts:2639-2643` devolvía el `forumTopics` de TDLib tal cual, y la interfaz compartida itera una lista: `<ForumTopics>` (`ForumTopics.tsx:20` y su `sort` de `:29`) reventaba contra el objeto y la pestaña se quedaba en negro. Ahora el brazo llama a `forumTopicsDto`, escrito al final del archivo para no mover ninguna de las citas por renglón que viven por debajo de `:2642`, y copia fila por fila `NativeBridge.java:2352`: caen los temas sin `info` y los `isHidden`, el nombre en blanco es «Tema general», `iconColor` va con el icono y `iconEmoji` solo si el identificador no es cero, `readInbox` es cadena, `lastText` es `NativeSnapshot.caption:481-494` recortado por `limit:552` a ciento veinte y `lastSender` es «Tú» o lo que dice `senderName`, con un `getUser` por autor y no por tema. El arreglo es del gateway, no de la pantalla: el bundle del borde no cambia ni un byte y la interfaz añade solo su guarda `Array.isArray`, que deja de pintar negro pero no pinta temas. Lo que fingía el andamio lo cuenta la ficha de `docs/validation.md`.
Antes de FJ, el bloque más reciente sube al gateway la segunda rama de `NativeSnapshot.storyMedia`, que es la que hacía que una historia de vídeo se negara antes de existir (ronda FI). FH dejó medido el síntoma —`story.open` cerrando **400** `Este formato de historia todavía no está disponible.` sobre las dos historias que le quedan al perfil del titular— y dejó escrita la causa en una guarda de cinco renglones: `apps/api/src/telegram/web-extras.ts:241-245` devolvía `undefined` para todo lo que no fuera `storyContentPhoto`, y `openStoryValue` (`web-operations.ts:748`) convertía ese nulo en la frase que Android reserva para `storyContentUnsupported`, antes de llamar a `openStory`. El comentario de esa guarda achacaba la negativa al **415** de `web-images.ts` y citaba `:181` como el brazo de servicio: las dos cosas eran falsas —`:181` es el `retry()`, y el servicio de `/media/:id` decide en `tdlib.ts:2163`—, y por eso el hueco parecía más hondo de lo que era. Android no razona así: `NativeSnapshot.java:426` registra el vídeo con `media.register(video.video,"video/mp4","video","Video de historia")` —el mime lo escribe el puente a mano, sin mirar el que anuncia Telegram— y `preview(…, video.thumbnail, video.minithumbnail)` se lleva la carátula y el fotograma embebido, que `:427` protege con sus dos `media.protect`. Eso es ahora `storyVideoMedia`, al final de `packages/telegram/src/web-media.ts` (**361**→**372** renglones, **22.393**→**23.366** bytes, `a41422bd75bc…`), exportado por la puerta de siempre (`index.ts:7` hace `export * from './web-media'`) y llamado desde un `if` que decide rama por rama en `web-extras.ts:243`, que conserva sus **391** renglones y pasa de **22.434** a **22.610** bytes (`a9af832b9bf2…`). Anunciado con `kind:'video'`, el identificador entra en la ficha de documento que `collectPublishedMedia` guarda para todo lo que no es imagen (`web-images.ts:418`, caminando `[media, media.thumbnail, …variants]` desde `:415`) y `/media/:id` lo devuelve por `stream` (`tdlib.ts:2163`), el único de sus dos brazos que no le pide a los bytes la firma de una imagen y por tanto el único que no cae en el `415` de `:386` —es el mismo camino por el que salen los GIF y las animaciones del catálogo de stickers—. La pantalla no pedía nada: `MediaView.tsx:64` ya metía `video` en la lista de clases que piden descarga, `:190` y `:193` ya montaban `<video>` con la carátula de `poster` y `:203` ya despachaba `renderVideo()`; el visor sigue en **242** renglones / **21.725** bytes, `contract.ts` en **256** / **35.103** y `web-operations.ts` en **5.181** / **346.884** con su `openStoryValue` de `:745-753` intacto. Cero renglones desplazados también aquí: el import nuevo se pega al final del renglón **1** de `web-extras.ts` y las tres pruebas nuevas de `extras.test.ts` (**250**→**269**, **16.015**→**18.472**) y las dos de `web-operations.test.ts` (**4.757**→**4.770**, **335.211**→**336.386**) se escriben por debajo de las agujas posicionales —`toHaveLength(1_001)` en `:232` y las tres marcas de `:956`/`:3201`/`:3581`—, que es lo que obliga a re-anclar **10** agujas de peso en **4** archivos (**4** en `rondaHH.test.ts:281/290/297/298`, **2** en `rondaFB.test.ts:203/280`, **3** en `rondaFF.test.ts:397/398/454` y **1** en `rondaGG.test.ts:227`) sin aflojar ninguna: cada fila conserva su pareja histórica y estrena un comentario `// FI:`. `rondaCX.test.ts` además crece, porque su tabla exige que todo número de java que esta política cite caiga sobre la línea que lo dice: estrena hoja (`NativeSnapshot.java`) y aguja para el `:426`. FI no estrena módulo, así que la criba sigue con sus **41** entradas, y no toca el cliente, así que no hay bundle nuevo que publicar: medido con el árbol de hoy, la `web-media.ts` de HEAD y la de FI producen el mismo JavaScript del paquete, y el borde sigue respondiendo el `index-B_sYa1_p.js` publicado (**1.143.970** bytes, `c6a3a3d6106c…`), que es el archivo que el borde responde hoy: el viaje es solo del gateway. La línea del portón sale igual en sus seis primeras cifras —**RPC=354** con **325** verbos literales, **13** pendientes, **14** nombrados sin brazo—: FI no declaró ningún verbo, usó los dos que la foto ya pedía. Lo que sigue sin demostrarse es el fotograma saliendo de Telegram: la cuenta del titular no tiene ninguna historia viva y ver una propia exige **publicarla**, que es una escritura y pide autorización aparte.
Antes de FI, el bloque más reciente sube al gateway los dos pedidos que la pantalla compartida ya sabía hacer y el gateway no sabía contestar (ronda FH). Los dos fallos tenían el mismo síntoma —el diálogo «Telegram no devolvió la información solicitada» de `App.tsx:231` o una pestaña que no pinta nada— y los dos eran invisibles en desarrollo, porque el andamio de `preview.ts:2524-2529` devolvía la forma correcta. El primero son los **nueve** brazos de los álbumes de historias (`NativeBridge.java:709-717`): existían en el despacho web pero leían `id`-`ids` donde la pantalla manda `albumId`, `storyId`, `storyIds` y `albumIds` (`App.tsx:236-258`), devolvían el objeto crudo de TDLib donde el contrato pide `{id,name}` y `{stories,nextOffset,hasMore}` (`contract.ts:61-62`), y preguntaban en la conversación abierta cuando los álbumes personales viven en «Mensajes guardados» —`CreatePrivateChat(session.selfId,false)`, repetido en los nueve brazos del puente (`:438-446`)—. Ahora `apps/api/src/telegram/web-albums.ts` (**239** renglones, **14.025** bytes, `97617fa68cb3…`) copia el puente entero: el `requireAccount()` de `:169` antes de leer un parámetro, las siete cotas (`:27-39`), las doce frases (`:42-64`), las cinco cribas con el `LinkedHashSet` que conserva el orden de llegada y descarta los no positivos (`:69-112`), el dto con el nombre podado a veinticuatro (`:115-117`), el chat guardado (`:124-129`), el `schedule()` traducido a `refreshChat` (`:132-134`) y los nueve casos (`:146-235`), de los que siete escriben y refrescan y dos —`list` y `stories`— solo leen. El cursor es `offset + stories.length` contra `total_count`, no contra el tamaño de la página, y el `chatId` de cada fila es el del chat guardado en texto, que es el identificador con el que Android vuelve a abrir la historia desde el álbum. El segundo fallo es de una sola línea: `NativeCatalog.java:86` es `Long.parseLong(set)` porque el identificador del set es un int64 que TDLib entrega en **texto** (`stickerSetInfo.id: string`), y `web-catalog.ts` lo pasaba por `Number` con `Number.isSafeInteger`, así que casi todo pack real —cuyo id supera 2^53— caía en «Pack no válido.» y los que no caían habrían preguntado por un set redondeado. La criba mide ahora en texto (`/^[1-9]\d{0,19}$/` con la cota `BigInt('9223372036854775807')`) y pasa la cadena entera a `getStickerSet`, que es lo que ya hacían los otros tres brazos del set y las dos piezas que lo acompañan —`installed.add(String(info.id ?? ''))` en `web-operations.ts:3995` y `id: String(info.id ?? '')` en `web-catalog.ts:172`—. Cero renglones desplazados: la importación entra pegada al final del renglón **11** de `web-operations.ts` y los nueve brazos de `:3144-3188` se reescriben cinco por cinco, así que el `case 'message.edit.media'` sigue en `:3189`; el archivo conserva sus **5.181** renglones y pasa de **346.756** a **346.884** bytes, y `web-catalog.ts` conserva sus **226** y pasa de **14.550** a **14.801**. No se tocaron `contract.ts`, `App.tsx`, `rpc.ts` ni el protocolo de `packages/telegram`: el arreglo es del gateway y el bundle tiene que seguir siendo el de Android. La línea del portón sale igual en sus seis primeras cifras —**RPC=354** con **325** verbos literales, porque FH no declaró ningún método— y crece por dentro: **806 llamadas en 41 archivos (448 tipos, 278 verbos de 1076)** frente a las **804** con **40** archivos que cerraron VI, que son el espejo nuevo y las dos llamadas netas que ganan los nueve brazos al delegar. Los tipos y los verbos no se mueven: los nueve ya le pedían a Telegram lo mismo, solo que con las claves equivocadas. Quedan como estaban, con su medida, los **13** métodos pendientes del portón.

Antes de VII, el bloque más reciente sube al gateway el registro de archivos en el borde de la respuesta (ronda VI). `/media/:id` no fallaba: hace lo que puede, porque `read` (`web-images.ts:157`), `prepare` (`:194`), `onDisk` (`:292`) y el `observe` que devuelve `false` (`:143`) rechazan lo que no está en `allowed`, y sin alta solo hay 404. Faltaba el alta. `NativeMediaStore.register` (`NativeMediaStore.java:56`) se llama treinta veces —veintitrés en `NativeSnapshot.java`, seis en `NativeBridge.java`, una en `ConversationAdapter.java`—, así que en Android cada proyección da de alta lo que anuncia; la web lo hacía en cuatro sitios (`tdlib.ts:659`, `:660` con sus dos llamadas y `:2293`) y las unas treinta y cinco proyecciones restantes escribían en el navegador un id que nadie conocía. El censo del 28 de noviembre sobre el registro del miniPC lo midió: **2.455** peticiones rehusadas contra 18 servidas completas, y **254** de los **272** identificadores pedidos no se sirvieron nunca. Los nombres del hueco eran los de las pantallas: la `senderPhoto` de la fila, las fotos del `rich` de una página, las baldosas del catálogo de stickers, el `photo` de las teclas de un teclado de bot, los regalos, las historias y los retratos de la lista de chats. La ronda no reparte `remember()` entre las proyecciones —eso es confiar en que ningún brazo se olvide—: copia el sitio del puente, que es la salida. `publishMedia` (`tdlib.ts:649`, escrito sobre el renglón compacto que ya existía) llama a `rememberTree` (`web-images.ts:96-109`), que camina el valor a punto de serializarse y da de alta cada nodo con forma de multimedia; se invoca una vez en el rpc (`routes.ts:383`, entre el `handleRpc` de `:379` y el `rpcBody` de `:384`) y una en `stateSnapshot` (`tdlib.ts:652`), el fotograma por el que ya pasan el SSE y el `pushState`. La guarda es `isMedia` (`web-images.ts:27-32`) sobre las cinco clases que la interfaz anuncia —`image`, `video`, `audio`, `file`, `sticker`—: un `File` crudo de TDLib, que trae `id` y `size` pero no clase ni mime, no entra, y ninguna clave que invente un visitante encuentra ahí nada que nombrar. Dos techos siguen mandando: **20000** nodos por caminata (`TREE_NODES`, `:39`) con su `Set` anti-ciclo, porque el fotograma tiene mapas que se señalan entre sí, y los 4.000 identificadores de `allowed` (`:79-81`), desalojados por orden de inserción, así que las tres listas del navegador —`mediaReady`, `mediaLoading`, `mediaFailed`— siguen siendo una ventana y no un archivo histórico. Cero renglones desplazados en el mapa: las dos ediciones caben en renglones compactos que ya existían, y lo único que se movió fue su peso, de 151.498 a **151.580** bytes, que obligó a re-anclar **23** agujas de bytes en los ocho archivos `apps/mobile-ui/src/rondaEZ/FA/FB/FC/FD/FE/FF/GG.test.ts` y a genéricar tres rótulos que prometían el peso de la ronda V. La REST heredada (`/v1/telegram/chats*`) se queda sin borde: la SPA no la pide —`httpPort.ts:39-40` y `web-browser.ts:122` lo comprobaron—, y registrar lo que nadie va a pedir sería ensanchar la lista blanca sin motivo. La línea del portón no se mueve en ninguna de sus cifras —**RPC=354** con **325** verbos literales y **804 llamadas en 40 archivos (448 tipos, 278 verbos de 1076)**—, porque VI no declaró ningún método ni le pidió nada nuevo a Telegram: cerró una fuga dentro de los brazos que ya estaban escritos. Quedan como estaban, con su medida, los **13** métodos pendientes del portón.
Antes de VI, el bloque más reciente sube al gateway la proyección con la que Android serializa los impulsos (ronda V). `BoostsPolicy.java` no devuelve nunca el objeto de TDLib: `slot:42-51` y `slots:53-62` montan `{slotId,chatId,startDate,expirationDate,cooldownUntilDate,inUse,available}` —y `expired` solo si el impulso en uso ya venció—, `status:69-92` las ocho claves fijas del estado con los sorteos de `:79-89`, `levelFeatures:94-106` las quince del nivel, `features:108-124` los niveles con sus nueve mínimos y `link:126-129` el enlace recortado a 512 con su marca de público. `contract.ts:110-116` declaró esa forma y `apps/mobile-ui/src/BoostsPanel.tsx` la recorre; el gateway web contestaba la otra, y los seis brazos fallaban, aunque no del mismo modo. `chat.boost.slots` leía `result.boost_slots`, clave que no existe —`ChatBoostSlots` trae `slots`, `TdApi.java:12510-12514`—, así que devolvía un array vacío y la pestaña reventaba en el `value.items.length` de `BoostsPanel.tsx:94`; `chat.boost.apply` respondía `true`, el panel lo guardaba en el mismo `setValue` de `:84` y el petardo se repetía; `chat.boost.status`, `chat.boost.features` y `chat.boost.level` contestaban el snake_case de TDLib y la pantalla leía `undefined` en cada campo. La disponibilidad además se inventaba: `is_available` no está entre los cinco campos de `TdApi.java:12448-12468`, así que el `isAvailable: s.is_available === true` del brazo era `false` para siempre, y el puente la calcula en `:44-50`: libre es «no en uso y el descanso ya pasó». Dos huecos más, y esos escribían en el chat equivocado. Los tres brazos que hablan de un chat (`:4449`, `:4453`, `:4454-4457`) lo resuelven con `boostChat(p)`, que es `target(p)` —el `id` que manda la pantalla— y corta si no es un supergrupo; la web usaba `chatId(context, params)`, que mira `chatId` y, si no lo encuentra, la conversación abierta. Como el panel manda `id` (`:20`, `:21`, `:83`), impulsar desde la ficha de un canal aplicaba los espacios al chat que estuviera abierto en la lista, y un chat privado llegaba a TDLib con su `boostChat` y devolvía el error crudo. Ahora `boostTarget` (`web-boosts.ts:194-198`) hace las dos cosas del puente con su frase, y los seis brazos (`web-operations.ts:2556-2589` y `:2626-2632`) proyectan desde `apps/api/src/telegram/web-boosts.ts`, el espejo, **210** renglones. Baja también `slotIds:17-32` —de uno a sesenta enteros de 0 a 64, sin repetir, con sus tres frases— y `level:34-38`, que corta de 1 a `MAX_LEVEL` (12) donde la web admitía de 0 a 100; `channel:40` es `params.channel === true`, que es lo que hace `optBoolean`. El `catch (Exception ignored)` del puente tiene su gemelo en `boostTry` (`:208-210`): lo que no se puede serializar sale con la negativa del brazo y su 502, y las frases de la política para un valor nulo se quedan dentro, igual que se quedan en Java. Lo que se midió y no se copió, dicho donde se produce: el `Dialogs.builder(activity)` de `:4457` no baja a la web, porque el botón de `BoostsPanel.tsx:106` ya es la confirmación y no queda hueco entre la pregunta y la escritura donde la cuenta pueda cambiar, que es lo que protege `if(!currentAccount()||session.selfId!=a.owner)`; la nota de `:113` sigue prometiendo ese diálogo nativo, y se queda como estaba porque la pantalla es compartida. `boostUrl:132-138` tampoco baja: lo consume `openBoostLink`, y su espejo web ya estaba escrito en `web-links.ts:96` desde la ronda del portón. Quedan como estaban, con su medida, los **13** métodos pendientes del portón. La línea del portón no se mueve en sus seis primeras cifras —**RPC=354** con **325** verbos literales, porque V no declaró ningún método: lo que faltaba era la forma de la respuesta— y crece por dentro: **804 llamadas en 40 archivos (448 tipos, 278 verbos de 1076)** frente a las **803** con **448** tipos y **278** verbos que cerraron IV: el archivo nuevo y el `getChat` que desde hoy piden los tres brazos del chat.
Antes de V, el bloque más reciente sube al gateway las dos guardas con las que Android deja el fijado en mano (ronda IV). `NativeBridge.java:4690` pide `GetMessageProperties` antes de preguntar nada —los seis brazos de `messageAction` (`:4691-4696`) se deciden sobre ese `props`— y fija solo `if(props.canBePinned)` (`:4695`); lo que no entra por ninguna de sus ramas cae en `a.fail("Telegram no permite esta acción sobre el mensaje.")` (`:4697`). La web conocía la frase y no la decía: `rondaAF.test.ts:96-97` la transcribió carácter a carácter y `preview.ts:625` la tiene como la negación de edición, pero la guarda se quedaba en el diálogo de la pantalla, de modo que quien llamaba a `message.pin` a mano se la saltaba y recibía el error crudo de TDLib. Ahora el brazo (`web-operations.ts:1515-1525`) lee las propiedades en `:1521`, niega con 403 y la frase del puente en `:1522`, y solo entonces escribe `pinChatMessage` con el par de `true` de `:4695` (`disable_notification`, `only_for_self` en `:1523`), porque `TdApi.java:139915-139931` reserva el segundo a los privados —`private chats only`, `:139929`— y el puente tampoco lo negocia. Desfijar es la otra mitad, y ahí el puente ni siquiera usa el mensaje que la pantalla enseña: `unpin:3876-3881` vuelve a buscar el fijado *dentro del tema* —`SearchChatMessages` con `MessageTopicForum`, `query` vacía y `limit=1` sobre `SearchMessagesFilterPinned` (`:3879`)—, comprueba después de la lectura que el chat y el tema siguen siendo los mismos, y despeja el tema con `UnpinAllForumTopicMessages`; fuera de un foro va directo a `UnpinChatMessage` (`:3880`). `unpinMessage` (`web-operations.ts:427-435`, con su comentario en `:420-426`) copia el orden y sus dos frases —«La conversación cambió.» y «Ese mensaje ya no está fijado.»—, y `chat.pinned`/`pinned.list` (`:1589-1598`) dejan de mirar el chat entero: llevan `topic_id: topicFor(context, target)`, la misma función de `:414-419` que BI metió en los brazos de escritura y que desde hoy tiene un uso de lectura, con sus trece llamadas en el archivo. Sin ese recorte, desfijar dentro de un foro limpiaba los fijados de todos los hilos y la barra enseñaba el fijado de otro hilo. Lo que se midió y no se copió: el aviso de fijado no gana evento nuevo —`TdSession.java:462-464` proyecta `UpdateMessageIsPinned` como un `emit("messages")` más y la ronda ER decidió dejarlo de oír (`tdlib.ts:1307`, `apps/mobile-ui/src/rondaES.test.ts:139`) porque aquí no hay fila que lo lea—; medido con el mismo criterio, el recuento de brazos que Android oye y el gateway no proyecta cierra en **8**, y los siete restantes (`updateCall`, `updateNewCallSignalingData`, los tres del-download, `updateDefaultBackground`, `updateChatMessageAutoDeleteTime`) siguen sin brazo ni proyección, como estaba escrito. La sonda con la que abrió la ronda no encontró el hueco con el que salió: `emit` (`tdlib.ts:1077-1085`) ya empareja cada evento con su fotograma `state`, así que el puerto HTTP no perdía ningún repintado. Quedan como estaban, con su medida, los **13** métodos pendientes del portón. La línea del portón sale igual en sus seis primeras cifras —**RPC=354** con **325** verbos literales, porque IV no declaró ningún método: lo que faltaba era la pregunta antes de escribir— y crece por dentro: **803 llamadas en 39 archivos (448 tipos, 278 verbos de 1076)**, hoy **804** con **40** archivos porque V añadió su espejo frente a las **798** con **447** tipos y **275** verbos que cerraron III.
Antes de IV, el bloque más reciente sube al gateway el repintado de la fila cuando cambia el grupo al que mira (ronda III). `TdSession.java:312` es el único de los treinta y cuatro brazos de aviso que escribe una caché y, encima, reconstruye la lista entera: su `supergroups.put(group.id,group)` va pegado a un `emit("chats")`, así que en Android la fila del canal se redibuja sola y nadie tiene que acordarse. La web no puede permitirse ese lujo —cada fotograma cuesta— y su `mapTdChat` (`tdlib.ts:366-472`) lee el grupo de una caché que la fila no lleva dentro: el supergrupo en `:372` y el básico en `:374`, el tipo (`is_channel` en `:378`, `is_direct_messages_group` en `:390`), el puesto propio en `:382`, si es foro en `:389` y los permisos del restringido en `:391`. Medido con `.tools/iii-caches.mjs` sobre el archivo de hoy: **34** brazos de aviso distintos, **24** escrituras de caché repartidas en **11** cachés, y de esas **11** solo **7** repintaban algo al escribirse —`activeStories`, `basicGroups`, `chatKeyboards`, `chats`, `secretChats`, `supergroups` y `users`, las siete en su forma `set`—; las cuatro restantes son todas `delete` y no proyectan fila: dos vacían las promesas en espera (`authWaiters`, `savedTopicWaiters`) y dos retiran una fila (`chatKeyboards`, `supergroups`). El hueco era uno con dos caras: `updateSupergroup` y su gemelo `updateBasicGroup` guardaban el grupo y callaban, de modo que un canal que pasaba de grupo a canal, o una persona que dejaba de ser administrador, seguía pintando lo que estaba escrito antes del aviso hasta que otro aviso —no necesariamente ese— tocara el chat. `repaintGroupRows` (`tdlib.ts:1464-1473`) cierra las dos caras tocando solo las filas que miran al grupo que cambió: se recorre `this.chats` una vez, se compara el `supergroup_id` o el `basic_group_id` de la fila contra el grupo avisado y cada coincidencia va por `syncChat`, el camino que ya existía, que emite un fotograma `state` por fila tocada. Los dos tipos corren, porque el grupo básico también se lee en `:387` y en Android no existe contraparte que lo repinte: el puente no tiene brazo para `UpdateBasicGroup`. No hay evento nuevo en el contrato ni llamada extra a Telegram: la línea del portón sigue diciendo **RPC=354** con **325** verbos invocados por su nombre literal, y lo que viaja al navegador es el mismo fotograma de siempre con la fila rehecha. Lo que se midió y no se copió, dicho donde se produce: el puente poda el historial solo si `value.isPermanent` (`TdSession.java:498`) y la web no mira ese campo, porque traducirlo sería borrar la fila de un chat que sigue teniendo contenido y pintar encima el `Contenido no compatible todavía.` de `tdlib.ts:194`; el aviso sigue llegando y `updateDeleteMessages` conserva su borrado. Dos avisos más se miraron y se dejaron estar donde estaban: `updateDefaultBackground` (`TdSession.java:318`) y `updateChatMessageAutoDeleteTime` (`:393-394`) no tienen brazo en el puente —lo mide el `grep`: cero apariciones de los dos nombres en `tdlib.ts`—, no escriben caché y la web no tiene fila que los lea, que es justo lo que ya anotó la ronda ES en `apps/mobile-ui/src/rondaES.test.ts:29`; repintarles algo sería mover filas sin que cambie un píxel. Queda una deuda medida y no tapada: `apps/web/src/features/telegram/tdlibApi.ts:152-189` no escucha ni `state` ni `chat`, así que en la vista de prueba del andamio un cambio de fila solo se ve al recargar; el cliente de `/app/` no lo padece porque su puerto sí reacciona al fotograma, y la ronda se quedó en el gateway a propósito.
Antes de II, el bloque más reciente no toca el gateway: la criba barre el árbol (ronda II). `scripts/check-web-parity.mjs` cotejaba los `_:` del gateway contra una lista de
veintiséis archivos que había que acordarse de escribir, y era correcta el día que se escribió. Trece módulos hablaban
con Telegram sin estar en ella —`apps/api/src/telegram/tdlib.ts` con **44** llamadas, `web-stories.ts` con **13**,
`web-phone.ts` y `web-stars.ts` con cuatro, `web-album.ts` con tres, `web-builtapps.ts`, `web-paid.ts` y
`web-thread.ts` con dos y `web-cache.ts`, `web-contacts.ts`, `web-joinrequests.ts`, `web-quote.ts`, `web-service.ts`
con una—: **79** de las **798** peticiones del árbol, y un verbo inventado en cualquiera de ellas habría salido verde
del portón, del despliegue y de la ficha. Hoy el script barre `apps/api/src` y corta si un módulo que escribe `_:` no
está registrado; la lista pasa a **39** entradas —**24** archivos escriben llamadas y **15** solo registran reglas, que
es la dirección en la que el guardián muerde— y las cifras salen a la línea de reporte: **798** llamadas, **447**
tipos, **275** verbos de primer nivel sobre los **1.076** de la unión `$Function` del `d.ts`. La segunda mitad no
existía: `{ _: 'chatPermissions' }` es un nombre válido de la schema y a la vez una orden que Telegram no conoce,
porque tipos y verbos comparten apellido, así que lo único que los separa es esa unión y ahora es contra ella contra lo
que se coteja lo que va dentro de un `invoke(...)`. Y el tipo cuyo cuerpo no se puede recortar ya no se calla, que era
el camino por el que una llamada pasaba sin que nadie le mirara los campos. Medido sobre el árbol de hoy: **0
violaciones** en las dos mitades, y ningún renglón del gateway se movió para conseguirlo —la ronda entera vive en el
portón—.
Antes de II, el bloque más reciente sube al gateway la regla de que lo que se lee sale con punto (ronda HH):
 Android tiene una sola
forma de podar texto, `NativeSnapshot.limit` (`NativeSnapshot.java:552`), y la web ya tenía su espejo —`recorta` en
`web-text.ts:59`, copiado renglón por renglón en la ronda EL— pero solo lo llamaban cinco sitios. El resto de las
proyecciones cortaba con `.slice(0,n)` o con un `limit`/`clip` local mudo, así que una persona leía el nombre truncado
de un regalo, de un pack de stickers o de un adjunto sin que el puente dijera que ahí falta algo. Cuarenta y seis
renglones de catorce archivos pasan ahora por la marca, cada uno con su línea del puente al lado: los diez campos de
`GiftsPolicy.java` (los nombres de `:76`, `:89`, `:95`, `:177`, los títulos de `:88`, `:112`, la moneda de `:97`, el
motivo de `:167`, el remitente de `:136` y el texto de `:139`) caen sobre `web-gifts.ts:85-209`; el botón del bot
(`NativeSnapshot.java:255`, cota 128), el resultado inline (`NativeBridge.java:1180`), las dos marcas de tanda
(`:1166`, `:1155`) y la respuesta del bot (`:1186`) sobre `web-keyboard.ts:46-250`; los seis campos de pantalla del
negocio (`:4255`, `:4275` y los atajos de `NativeSnapshot.java:245-250`) sobre `web-business.ts:132-222`; el indicio de
la contraseña (`NativeBridge.java:241`) y los dos nombres (`:1883`) sobre `web-account-safety.ts:113-146`; las dos
frases de los adjuntos (`MessageExtras.java:136`, los pies de historia de `NativeBridge.java:429` y `:443`) sobre
`web-extras.ts:70` y `:249`; el resumen del tema (`:3298`), el título del pack (`:4990`), el nombre y la arroba de
`PersonName.java:21-24` sobre `web-operations.ts:527-747`; y una llamada por archivo en `web-members.ts:376`,
`web-cache.ts:163` (`TelegramCache.java:223`), `web-documents.ts:148` (`NativeBridge.java:5251`), `web-report.ts:100`
(`ChatReportFlow.java:106`), `web-contacts.ts:50-51` (`ContactSync.java:63-64`) y `web-catalog.ts:172`
(`NativeBridge.java:4991`), que hasta HH no recortaba nada. Dos adaptaciones, no dos copias: `web-business.ts:37` y
`web-account-safety.ts:54` enlazan su alias a la marca (`const limit = recorta;`, `const clip = recorta;`) para no
reescribir veinte llamadas, y `packages/telegram/src/web-media.ts:106-110` no puede importar de `apps/api`, así que
mantiene su podadura escrita en el renglón con el mismo «…» del puente. Lo que no se lee sigue mudo a propósito: el
`next_offset` y los `received_gift_id` de `web-gifts.ts` —el puente los recorta en `GiftsPolicy.java:158`, `:125` y
`:214`, pero un token adornado con «…» es la llamada que va a fallar a la página siguiente—, la orden del bot y su
descripción, el portapapeles de `copyAnswer`, el título que se escribe en un enlace de negocio y la fila de
`InviteLinks.java:44`, que en Android también se poda con el `cut` sin punto de `:102` aunque el diálogo sí use la
marca en `NativeBridge.java:3750`. De lo que GG dejó pendiente baja, por tanto, la primera de las tres cosas: siguen la
`senderKind` de la fila de chats y las suscripciones, que no pueden hablarse mientras el borde traiga
`WRGRAM_AI_ENABLED=false`.
Antes de HH, el bloque más reciente sube al gateway las reglas de la búsqueda (ronda GG):
`NativeBridge.globalSearch:4289-4304` no manda su `SearchMessages` hasta haber respondido dos cosas y rellenado veinte
huecos. `:4290` niega el filtro de menciones fuera de un chat —«El filtro de menciones solo está disponible dentro de
un chat.», porque con el `chatList=null` de `:4292` nadie sabe qué es una mención—, `:4291` responde la página vacía y
cerrada sin tocar la red cuando no hay texto y el filtro es el vacío, `:4292` corta la página en cincuenta filas con el
filtro que sale de `messageFilter:180-196` —once casos, el vacío de `:182`, `mentions` en `:193` y un `default` en
`:194` que rechaza lo que la tabla no conoce—, y `:4298` cuenta las conversaciones **que la sesión aún no tiene**, sin
repetir y hasta veinte, que `loadSearchChats:4305` carga de una en una y sigue aunque una caiga. Todo eso compra una
sola coma: `NativeSnapshot.searchMessage:127-131`, cuyo `:129` escribe `chatTitle` con cadena vacía cuando el chat no
está. Del lado web el brazo existía —`messages.search` en `web-operations.ts:1573`, despachado por `rpc.ts:209`— y la
pantalla también: `contract.ts:171` declaraba la clave, `App.tsx:1275` leía `m.chatTitle||'Conversación'` y
`App.tsx:1274` ya quitaba el chip de «Menciones» mientras el modo era global. Lo que faltaba era el servidor, y
faltaban cuatro cosas: su tabla llamaba `searchMessagesFilterUnreadMention` (`TdApi.java:76329`, las menciones **sin
leer**) a lo que el teléfono manda como `SearchMessagesFilterMention` (`TdApi.java:76304`), ofrecía un `pinned` que
`messageFilter` no conoce —la clase vive en `TdApi.java:76429` y el puente la rechazaría—, no negaba la mención global,
no cortaba el viaje vacío y no proyectaba ningún título: el andamio de `preview.ts:3258` lo pintaba y la sesión real no
lo daba nunca. El módulo nuevo es `apps/api/src/telegram/web-search.ts` (**78** renglones / **5.182** bytes), con
`SEARCH_PAGE:31`, `SEARCH_CHAT_LIMIT:34`, `MENTIONS_OUTSIDE_CHAT:37`, `EMPTY_SEARCH:40`, los dos nombres de filtro en
`:43-44`, `SearchChats:47`, `missingChats:50`, `searchTitles:64` y `searchRow:76`. El brazo lo consume sin abrir un
renglón: la import cierra `:39`, `:174` declara la `chatKnown?` del cache junto a la `chatOf?` de red, `:246` es la
tabla corregida, `:1578-1580` son la negativa, el atajo, la página de cincuenta y el título por fila, y `:3279` pasa el
registro de llamadas por el mismo techo (`web-calllog.ts:20`) en lugar de un `getChat` por fila; `tdlib.ts:2289`
responde las dos mitades. La adaptación va en cuatro sitios escritos en la cabecera: la cuenta no cambia a mitad de una
sesión web, así que las dos comprobaciones de `:4295` y `:4299` no se copian ni se finge su frase; el filtro vacío se
pide por su nombre, `searchMessagesFilterEmpty`, y no con el `null` de `:182`, que es la misma respuesta en otra forma;
el tope cuenta las que faltan y no las veinte primeras, y una fila fuera de él sale con la cadena vacía del puente en
lugar de un nombre inventado —eso lo añade la pantalla, y lo añade igual que el teléfono—; y `pinned` sale de la
tabla, porque mantenerlo sería prometer un filtro que el teléfono no tiene. De lo que FF dejó pendiente baja la
`chatTitle` que nombraba; siguen los recortadores que cortan en seco fuera de `limit` (`NativeSnapshot.java:552`), la
`senderKind` de la fila de chats y las suscripciones, que no pueden hablarse mientras el borde traiga
`WRGRAM_AI_ENABLED=false`.
Antes de GG, el bloque más reciente sube al gateway las guardas del cambio de medio (ronda FF):
`NativeBridge.editMessageMedia:4706-4724` no escribe `EditMessageMedia` (`TdApi.java:120729`) hasta haber respondido
cuatro cosas, y las cuatro vivían en el teléfono. Que el archivo elegido sea de esta conversación: el vale se saca del
almacén en `:4710` y se mira en `:4711`, que en una sola línea descarta el token ausente, la cuenta ajena y el chat
distinto. Que el mensaje guarde uno de los cinco medios que la función admite —`currentKind` (`MessageMediaEdit.java:53-60`)
sobre la lista que `TdApi.java:120743` escribe en inglés—, que Telegram conceda el cambio con el `canEditMedia` de
`TdApi.java:54713` leído en `:4715`, y que dentro de un álbum solo se intercambie foto↔vídeo (`exchangeableInAlbum`,
`:89-91`, traducido del «can't be changed with exception of replacing a photo with a video or vice versa» de `:120725`).
Las tres últimas salen de `problem` (`:81-86`) con su orden justificado en el comentario de `:77-79`: forma, permiso y
álbum, porque «sin medio de los cinco no hay nada que preguntar». En la web el brazo existía —`message.edit.media` en
`web-operations.ts:3149`, despachado por `rpc.ts:373`— y la pantalla también: `App.tsx:1115` solo ofrece la opción con
`props.editMedia`, que el gateway calcula en `:1476` con la misma pregunta, y `App.tsx:1184` promete en el diálogo la
restricción del álbum. Lo que faltaba era el servidor, que leía el mensaje, sacaba el pie y escribía. El módulo nuevo es
`apps/api/src/telegram/web-media-edit.ts` (**95** renglones / **7.021** bytes), con los cinco medios de `:45-50`, las
cuatro frases letra por letra en `:53-56`, `currentKindOf:64`, `wantedKindOf:69`, `exchangeableInAlbum:79`,
`mediaEditProblem:84` y `staleUpload:92`; el brazo las consume en `:3150` y `:3153` sin abrir un renglón, y la negativa
sale en 400 con la frase del puente, que `run` (`App.tsx:228`) recoge y `report` (`:175`) deja como aviso, igual que en
el teléfono. La adaptación va en tres sitios: aquí se pregunta antes de construir el contenido, porque Android arma el
suyo en `:4713` antes de `:4715` para no decodificar delante de los avisos del hilo principal; la cuenta y la ausencia
del vale ya las cubre `uploadOf` (`web-operations.ts:364`) sobre el almacén de la sesión; y el sello `upload.chat` que
`share.import` pone en `:1663` solo se comprueba cuando el vale lo trae, porque los del panel de adjuntos no llevan y un
sello vacío no es otra conversación. La regla del mime es la del puente, más estricta que `kindOf` (`web-uploads.ts:73-82`):
solo jpeg, png y webp son foto, así que un HEIC entra como documento y dentro de un álbum no sustituye a nada. Y la
ronda arregla lo que quedó del nombre de la foto: `packages/telegram/src/web-media.ts:223` llamaba «Foto de Telegram»
también a la foto con tallas, que el puente registra como «Foto» (`NativeSnapshot.java:398`), y la talla pequeña se
llama ahora «Miniatura de foto» en `:228`, el nombre con el que `media.register` la conoce. De lo que FE dejó pendiente
bajan las dos cosas que nombraba; sigue sin bajar `chatTitle` (`NativeSnapshot.java:129`), que la búsqueda global de la
web lee en `App.tsx:1275` sin que la fila lo traiga, y los recortadores que cortan en seco fuera de `limit`
(`tdlib.ts:126`).
Antes de FF, el bloque más reciente sube al gateway las dos fichas que cerraban el fotograma (ronda FE):
`NativeSnapshot.java:182` escribe `gift` y `:171` escribe `invoice`, las dos dentro del mismo `if(!temporary){` de `:170`
que FD cruzó —el bloque no se cierra hasta `:220`, así que comparten guarda la multimedia de pago, el regalo, la factura,
la lista de tareas y la encuesta—. El regalo trae nueve marcas fijas y dos condicionales: `stars` y `premium` salen del
objeto `Gift` —`TdApi.java:52398` lo anuncia, `:27603` es su `starCount` y `:27627` su `isPremium`— y las siete restantes
del propio `MessageGift`: `is_saved` (`:52442`), `is_private` (`:52438`), `was_upgraded` (`:52462`), `was_converted`
(`:52458`), `was_refunded` (`:52466`), `can_be_upgraded` (`:52450`) y el `unique_gift_number` de `:52418`, que es lo que
vale `unique` y lo que rellena `number` solo cuando existe; la nota viaja recortada en 500. La factura trae siete: título
y descripción del `ProductInfo` (`:67908`, `:67912` y `:67916`, con su foto nullable en `:67920` que el puente no mira),
moneda e importe del `MessageInvoice` (`:49625` y `:49629`) y las tres marcas con las que la pantalla decide qué dibujar:
`eligible` es `XTR` sin dirección de envío (`:49641`) y sin recibo (`:49645`) —el mismo criterio con el que el gateway
rechaza el cobro en `web-operations.ts:4952`—, `paid` es el recibo y `test` es `is_test` (`:49637`). Las dos cartas
estaban escritas: `contract.ts:125-126` declara `GiftInfo` y su clave y `:85` con `:117` lo propio con `StarsInvoice`, y
`MessageContent.tsx:152` pinta la cinta «Único»/«Premium»/«Regalo», el precio en Stars, las cinco etiquetas y el `<p>` de
la nota, y más abajo la factura con su «Factura de prueba», su «{amount} ⭐ Telegram Stars» y su botón, que cae sobre el
brazo que ya existía (`App.tsx:411` → `payments.stars.prepare`, `rpc.ts:517` y `web-operations.ts:2796`). Lo que faltaba
era la fila. Los módulos nuevos son `apps/api/src/telegram/web-gift.ts` (**68** renglones / **4.429** bytes) y
`apps/api/src/telegram/web-invoice.ts` (**62** / **4.274**); `tdlib.ts:314` los lee, `:345` los vuelca y `web-state.ts:129`
los declara. Y la ronda arregla de paso lo que las dos fichas usan: `limit` de `tdlib.ts:125` cortaba en seco donde
`NativeSnapshot.java:552` cierra con punto suspensivo —once sitios de la sesión recortan por esa función, incluidos los
500 de la nota del regalo y los 180 y 600 de la factura—. De las dos claves que FD dejó pendientes bajan las dos, y no
queda ya ninguna del fotograma del mensaje; lo que sigue pendiente es de otra lista: la `senderKind` de la fila de chats,
las cuatro guardas de `MessageMediaEdit.java:81-91` en `message.edit.media` y el nombre que `web-media.ts:223` da a una
foto.
Antes de FE, el bloque más reciente sube al gateway la ficha de la multimedia de pago (ronda FD):
`NativeSnapshot.java:172-181` escribe `paidMedia` dentro del `if(!temporary)` de `:170` con tres claves —`starCount`,
`locked` y la lista de `media`—, y cada pieza sale de `paidMediaPiece:376-395`: la foto y el vídeo se montan como un
`MessagePhoto`/`MessageVideo` con un pie vacío para poder pasar por `contentMedia:396`, el anticipo
(`TdApi.java:60928`) se copia en cifras y en la miniatura embebida, y lo demás es «no compatible» (`:394`). La carta que
la lee estaba escrita: `contract.ts:87-89` declara las dos interfaces, `MessageContent.tsx:139-146`
pinta el panel de desbloqueo con su franja de miniaturas y, pagado, el `MediaView` de cada pieza, y `App.tsx:1172` ofrece
el botón de `Desbloquear por N ⭐` solo si la fila trae la ficha y viene cerrada. Lo que faltaba era la fila: con sesión
real `paidMedia` no existía, `extractContent` ya listaba el mensaje como «Multimedia de pago»
(`TdSession.java:1405`, y el pie manda antes que la etiqueta por `formatted:510`) pero la burbuja no tenía nada que
pintar y el botón de comprar tampoco salía. El módulo nuevo `apps/api/src/telegram/web-paid.ts` —**100** renglones /
**6.421** bytes— pone la pieza en `paidPiece:55-76` y la ficha entera en `paidMediaInfo:83-100`; la emite
`tdlib.ts:314`, la vuelca en `:345` y `web-state.ts:129` la declara. Se adapta, no se copia, en tres sitios. La forma:
el puente devuelve el objeto plano de `contentMedia`, cuyo tipo es `image` o `video`, y la carta pide `photo` o `video`
con la multimedia dentro de `media` y la miniatura en la pieza, así que la fila web escribe la forma que la carta lee y
copia la misma miniatura a los dos sitios. El candado: `:174` arranca en la longitud de la lista y `:178` solo lo quita
una foto o un vídeo, con lo que una fila de puros anticipios saldría abierta y no habría manera de comprar; aquí sostiene
el candado mientras todas las piezas sean anticipo, que es el criterio con el que el propio puente llama «compra hecha» a
lo mismo (`NativeBridge.java:2973`). Y la escalera de tallas: la pieza paga usa la proyección de la fila
(`web-media.ts:214-230` y `:310-314`), no la selección con tope de 1280 de `contentMedia:398`, para que una foto pagada
se pida igual que una foto suelta. De las tres claves que FC dejó pendientes baja `paidMedia`
(`NativeSnapshot.java:172-181`); siguen sin bajar `gift` (`:182`) e `invoice` (`:171`).
Antes de FD, el bloque más reciente sube al gateway la chapa del álbum (ronda FC):
`NativeSnapshot.java:157` escribe `if(message.mediaAlbumId!=0)data.put("albumId",String.valueOf(message.mediaAlbumId));`,
un `long` de TDLib —`TdApi.java:48003`, y su comentario de `:48001` acota los cuatro contenidos que se agrupan— pasado a
texto porque un identificador de 64 bits no sobrevive a un `double` de JSON, la misma razón del `authorId` de `:155`. Su
pareja del otro lado es `NativeBridge.album:4066-4071`: niega con «El mensaje ya no está disponible.» (`:4067`) si el
mensaje no está y con «Este mensaje no pertenece a un álbum.» (`:4068`) si la chapa es cero, consulta dos ventanas de
**10** —retrocediendo **9** desde el mensaje pedido—, junta las piezas en un `java.util.TreeMap` de `:4070`, que es lo
que las ordena por id de mensaje en vez del orden en que las devuelve TDLib, y responde parejas `{id,text}` con el pie de
`caption:481-494`; si salen menos de **2** niega con «No se encontraron los elementos del álbum.» y su `catch`, con
«No se pudo consultar el álbum.». Del lado web la pantalla ya estaba escrita: `contract.ts:159` declara la clave,
`App.tsx:1148` y `:1169` ofrecen «Editar textos del álbum» solo si la fila la trae, `App.tsx:1239-1242` cuenta las piezas
por álbum y `preview.ts:1040-1052` lo modelaba en el índice simulado desde la ronda AM; lo que faltaba era el puente, que
no leía `media_album_id` en toda su vida —así que con una sesión real el menú no salía— y en `message.album` consultaba
las dos tandas de historia antes de mirar el mensaje, acumulaba en un `Map` sin orden y devolvía filas proyectadas en vez
de las parejas. El módulo nuevo `apps/api/src/telegram/web-album.ts` —**97** renglones / **6.814** bytes— pone la chapa en
`albumIdOf:49-52`, la junta con su `TreeMap` en `albumMembers:59-65`, las parejas en `albumItems:73-76` y la lectura
entera en `loadAlbum:84-97`, con las cuatro frases y las tres medidas (`ALBUM_BACK:37`, `ALBUM_PAGE:38`, `ALBUM_MIN:40`)
letra por letra del puente. La emite `tdlib.ts:314` y la vuelca en `:345`; `web-state.ts:129` la declara y
`web-operations.ts:2553-2566` queda reducido a `loadAlbum(invoke, target, mid)`. Se adapta, no se copia, en tres sitios:
la chapa viaja dentro de `web`, la bolsa que el contenido temporal no proyecta, mientras el puente la escribe antes de su
guardia de `:170` —en un álbum que se autodestruye no hay textos que devolver a Telegram—; el puente lee el mensaje de su
memoria y la sesión web lo pregunta con `getMessage` antes de gastar las dos ventanas; y la respuesta no pasa por
`projectMessages`, porque el id que `App.tsx:1087` reenvía a `message.edit.caption` tiene que ser el id de mensaje, no la
clave compuesta de la fila. De las cuatro claves que FB dejó pendientes baja `albumId` (`media_album_id`); siguen sin
bajar `paidMedia`, `gift` e `invoice`.
Antes de FC, el bloque más reciente sube al gateway la tarjeta del eslabón (ronda FB):
`NativeSnapshot.java:227` escribe `preview` dentro de su `if(!temporary)` y con dos guardas delante: el contenido tiene que
ser un `TdApi.MessageText` —`TdApi.java:48425` declara `linkPreview` en esa clase, `TdApi.java:48417`— y el chat no puede
ser secreto (`TdApi.java:19596`). La tarjeta son tres campos y una foto: `limit(link.title,240)` y
`limit(link.description.text,700)`, los dos con el punto suspensivo de `NativeSnapshot.java:552`, el `siteName` tal cual y
la imagen que arma `NativeSnapshot.java:462-467`, que recorre primero las tallas de `article.photo`, `photo.photo` y
`embeddedVideoPlayer.thumbnail` —ninguna más ancha de **640** píxeles, y si ninguna cabe se queda la primera, `:464`— para
pasar solo entonces al `thumbnail` del vídeo, la animación, el documento o la portada del álbum (`:465-466`). Del lado web
la pantalla estaba escrita: `contract.ts:84` declara las cuatro claves, `MessageContent.tsx:152` monta el
`<section className="link-preview">` con su foto en `MediaView`, su sitio, su título, su resumen y el botón de enlace
externo, y `preview.ts:3278` la modelaba en el índice simulado; pero `tdlib.ts` no leía `link_preview` en toda su vida, así
que ningún mensaje real traía tarjeta. El módulo nuevo `apps/api/src/telegram/web-preview.ts` —**77** renglones /
**5.263** bytes— espeja las dos ramas en `linkPreviewPhoto:42-53`, los dos recortes en `linkPreviewCard:56-65` y las tres
guardias en `linkPreview:72-77`, con `PREVIEW_TITLE:27`, `PREVIEW_TEXT:28` y `PREVIEW_NAME:30` letra por letra; la elección
de talla baja a `packages/telegram/src/web-media.ts:343-361` (`LINK_PREVIEW_WIDTH = 640`), que es el único sitio donde están
la escalera y el nombre del archivo, y `tdlib.ts:660` la registra para que `/media/:id` la sirva en vez de devolver 404. Se
adapta, no se copia: no hay `getLinkPreview`, porque la vista previa viene pegada al `messageText` y proyectar el historial
no cuesta un viaje a la red —el módulo se prueba sin `invoke(`, sin `await` y sin `fetch(`—; del `if(restricted)` de la
misma línea solo baja la marca `exportable:false`, que `MediaView.tsx:213` convierte en la ausencia de botones de salida, y
no el `protect` de `NativeSnapshot.java:469`, que en el teléfono es el registro de ids de `NativeMediaStore.java:128`; y el
recorte se copia del puente en vez del `limit` sin puntos de `tdlib.ts:125`, que deja la tarjeta igual en las dos plataformas.
De las seis claves que la ronda EZ dejó pendientes, `forward` bajó con FA y `preview` lo hace ahora; siguen sin bajar
`albumId` (`media_album_id`), `paidMedia`, `gift` e `invoice`.
Antes de FB, el bloque más reciente sube al gateway la chapa de procedencia de un reenvío (ronda FA):
`ForwardOrigin.java` —**58** renglones— proyecta un `MessageForwardInfo` (`TdApi.java:54067`, con su `origin` en `:54071`
y su `date` en `:54075`) en cuatro ramas y nada más. `project:18-45` sale con nulo si falta el mensaje, el origen o el
resolvedor de nombres (`:19`), y `Names:11-14` solo pide dos cosas —`user(id)` y `chat(id)`— porque los nombres «come
from the local cache: projecting a bubble must never make a new request to Telegram» (`:6-9`). Las cuatro ramas son las
del esquema: `messageOriginUser` exige `sender_user_id` (`:23`, `TdApi.java:54381`) y escribe el nombre con su `userId`
en texto (`:25`); `messageOriginHiddenUser` copia únicamente el `sender_name` (`:28`, `TdApi.java:54419`) porque
Telegram ya ocultó a esa persona a propósito y «only the name it chose to show is copied» (`:27`); `messageOriginChat` pone el título del `sender_chat_id` (`:32`, `TdApi.java:54457`), guarda el `chatId` solo cuando no es cero (`:33`) y añade
la `author_signature` (`:34`, `TdApi.java:54461`); `messageOriginChannel` repite con el `chat_id` del canal (`:37`,
`TdApi.java:54501`) y agrega `messageId` únicamente si el chat y el mensaje valen (`:39-40`, `TdApi.java:54505`) —«Only a
channel post has an addressable original message; a chat or a user never does» (`:39`)—. Las dos reservas de longitud son
suyas: `text:51-53` recorta el nombre en **120** y `signature:47-49` la firma en **80** (`limit:55-57`), y una firma en
blanco no escribe la clave. `NativeSnapshot.java:228` baja el objeto a la fila dentro de
`if(!temporary&&message.forwardInfo!=null)`, y del lado web estaba escrito a medias: `contract.ts:174` declara las siete
claves, `:178` las cuelga de `Message`, `App.tsx:102-107` arma la chapa con `forwardTarget` y `forwardLabel` y `:1276` la
monta sobre la burbuja, `messageProvenance.ts:9-13` decide cuándo es navegable —sin `chatId`, o con `'0'`, no hay a dónde
saltar— y `preview.ts:457` la modelaba en el índice simulado; pero `tdlib.ts` no leía `forward_info` en toda su vida, así
que un reenvío verdadero llegaba al navegador sin decir de dónde venía. El módulo nuevo
`apps/api/src/telegram/web-forward.ts` espeja las dos piezas del puente —`forwardOrigin:50-77` sobre `project:18-45` y
`forwardNames:85-97` sobre `NativeSnapshot.forwardNames:133-142`— en **97** renglones / **5.958** bytes, con las cuatro
reservas letra por letra («un usuario», «un usuario anónimo», «una conversación», «un canal») y `FORWARD_KINDS:19` como
las cuatro ramas que admite la pantalla. La fila la lleva `tdlib.ts:314` —dentro del mismo `temporal ? undefined : …`
que ya usa `thread`— y la emite `:345`; la clave se declara en `web-state.ts:129`, y las siete llamadas de
`mapTdMessage` (`:1066`, `:1605`, `:1626`, `:1835`, `:1865`, `:2149`, `:2196`) pasan ahora el resolvedor. Se adapta, no se
copia: Android resuelve los nombres contra su `session` (`:136`, `:140`) y aquí el resolvedor es una clausura sobre los dos
mapas ya rellenados por los avisos (`forwardNames(users, chats)`), de modo que el módulo no hace ni una llamada a Telegram
en todo su texto; el `long id` del puente es `string` en la web porque `messageProvenance.ts:10` compara con `'0'`; y el
`userId`, el `chatId` y el `messageId` viajan en texto por lo mismo que `MessageThread.java:29` dice de los ides de 64
bits. De las seis claves que la ronda EZ dejó pendientes, `forward` era una y ya baja; la FB se llevó el `preview` de
`NativeSnapshot.java:227` y siguen sin bajar `albumId` (`media_album_id`), `paidMedia`, `gift` e `invoice`.
Antes de FA, el bloque más reciente sube al gateway el hilo de comentarios de un post de canal (ronda EZ):
`MessageThread.java` arma tres piezas. `badge:18-26` saca el contador del `interactionInfo` que la fila ya trae —`projecting
history must never ask Telegram for anything` dice `:15-17`—, lo ancla en `Math.max(0, replies.replyCount)` (`:23`) y solo
pone `canOpen` si es positivo (`:25`); `summary:30-38` devuelve nulo cuando el chat o el hilo valen cero (`:31`) y baja los
dos identificadores en texto (`Long.toString`, `:34-35`) porque «a chat id passes» un `int`, y los contadores se sujetan en
cero (`:36-37`); `cursor:44-51` se queda con el identificador más antiguo de la página (`:47`) y corta la lista devolviendo
cero cuando la página no retrocede (`:49`). `NativeSnapshot.java:230` escribe la clave `thread` dentro del `if(!temporary)` y
`CommentThread.tsx` montaba sobre ella el modal entero desde hacía rondas, pero el puente web no la ponía nunca: `App.tsx:1162`
y `:1276` esperaban `message.thread`, `web-state.ts` no la declaraba y la pastilla «N comentarios» solo existía en el índice
simulado (`preview.ts:3201-3202`). Y quien la abría por otro camino se rechazaba a sí mismo: el brazo de `web-operations.ts`
pedía `thread` y `from` y contestaba `{messages, next:número}` sin `chatId`, que es lo único que `CommentThread.tsx:36` exige,
con un número donde `:39` pide un booleano. El módulo nuevo `apps/api/src/telegram/web-thread.ts` espeja las tres piezas
(`threadBadge:34-39`, `threadSummary:42-46`, `threadCursor:49-53`, **74** renglones / **5.395** bytes) y el par de llamadas del
puente (`threadLoad:63-74` sobre `NativeBridge.threadLoad:3530-3538` y `threadHistory:3550-3556`): `getMessageThread` para que
Telegram decida el chat de discusión y `getMessageThreadHistory` con los cinco argumentos y el límite de **40** de
`GetMessageThreadHistory(chat,root,cursor,0,40)` (`TdApi.java:131239` y `:131247`), y las tres frases letra por letra —«El
mensaje no tiene comentarios que abrir.» (`:3533`), «Telegram no devolvió la conversación de estos comentarios.» (`:3543`) y
«No se pudieron preparar los comentarios.» (`:3557`)—. Se adapta, no se copia: Android sujeta un solo hilo abierto en cinco
campos de sesión (`threadOwner`, `threadRootChat`, `threadRootId`, `threadNext`, `threadSummary`) con sus dos frases de candado
—«Vuelve a abrir los comentarios para continuar.» (`:3535`) y «La conversación cambió. No se recargaron los comentarios.»
(`:3551`)—, y el gateway no tiene esa ventana única ni guarda nada entre llamadas, así que ninguno de los siete aparece del
lado web; el chat sale del panel abierto (`panelChat`, `:2205`) y no de la conversación activa, porque `CommentThread.tsx:34`
manda `id`, `messageId` y `before`; e `Identificador más antiguo de la página` (`:41-43`) se traduce a `next` booleano en la
respuesta. La fila lo lleva desde `tdlib.ts:314` hasta `:345` y la clave se declara en `web-state.ts:129`; `rpc.ts:13` ya
permitía `thread.load` y `:257` ya lo despachaba. Queda fuera la tarjeta de `card:37-88`, y seis claves que el puente escribe y
la fila web todavía no: `albumId`, `paidMedia`, `gift`, `invoice`, `preview` y `forward`.
Antes de EZ, el bloque más reciente baja a la fila del chat la línea con la que Android nombra los contenidos sin pie de foto (ronda EY):
`MessageExtras.summary:14-35` escribe diez —ubicación, ubicación en vivo, lugar, contacto, emoji animado, dado, dado con
apuesta, juego, historia y contenido ilegible—, `NativeSnapshot.caption:487` añade el regalo y `TdSession.text:1406` la
factura. El catálogo del gateway conocía seis con frases que el teléfono no escribe («Ubicación compartida.», «Lugar
compartido.», «Contacto compartido.», «Dado o animación de Telegram.», «Juego de Telegram.», «Factura de Telegram.») y
dejaba caer los otros seis —historia, ubicación en vivo, emoji animado, dado con apuesta, regalo y multimedia de pago— en
«Contenido no compatible todavía.», teniendo la tarjeta de la pantalla escrita desde CX. El módulo nuevo
`apps/api/src/telegram/web-summary.ts` espeja las tres comas del puente —`summaryLine` `:40-60` con sus doce brazos letra
por letra, `contactName` `:28-31`, `texto` `:16-19` con el techo de **2.048** de `text:136` y `resultado` `:22-25` con el
«En curso» de `result:135`—, y el catálogo lo llama desde `tdlib.ts:170-172`, `:183-185` y `:191` sin borrar ningún `case`
viejo: los seis que tenían frase cambiaron la frase y los seis que caían al `default` ganaron su caso, salvo la
multimedia de pago, que sigue por `shown` porque `formatted:510` le pone el pie delante. La ronda arrastra además un
defecto que estaba por encima de ella: `shown` leía el pie como `caption.text.text`, y como en el JSON de TDLib
`FormattedText.text` (`TdApi.java:26433`) es la cadena pelada, ninguna foto, vídeo, GIF, audio o documento con pie enseñó
nunca su pie en la fila ni en la previsualización —salía la etiqueta, y el texto se quedaba del lado del puente
(`TdSession.java:1386-1389`)—. `named` (`:149`) y `adCaption` (`web-sponsor.ts:35`) tenían la misma coma anidada; las tres
leen ahora la forma de TDLib primero y la anidada después, que es la que traían los bocetos de DG. Se adapta, no se copia:
el descriptor se lee en el `_` camelCase con los campos en snake_case (`via_mention`, `first_name`) porque el puente prueba
clases de Java; la reserva sigue siendo la de la web, y «Contenido del mensaje no disponible» (`text:1408`) vive solo como
valor por defecto de la firma, sin que ningún caso del catálogo lo alcance; y el sticker no pasa por el pie, como en
`:1391`, así que su emoji se lee aunque traiga uno. Queda fuera la tarjeta de `card:37-88`, escrita desde CX, y el relleno
de `NativeSnapshot:115-118` —«Mensaje» cuando el caption sale vacío—, que aquí no se alcanza porque un texto sin texto ya
se decía «Mensaje vacío.» (`:158`).
Antes de EY, la ronda EX baja a la fila del chat la línea con la que Android nombra sus **83** mensajes de sistema (ronda EX):
`ServiceMessages.java:26` los enumera, `:47-137` les pone frase y `:34-45` arma la pastilla de ocho claves, y
`NativeSnapshot.java:483` manda esa frase sobre los demás contenidos antes de escribir la fila en `:145` y bajar el
objeto en `:165`. La pastilla del navegador estaba escrita desde hacía rondas —`ServiceMessage.tsx`, **21** renglones
con **23** iconos, montada en `App.tsx:1276` y declarada en `contract.ts:160-161`—, pero nadie le pasaba nada: el
paraguas `SERVICE_CONTENT` de `tdlib.ts:134` nombraba **38** de los **83** como «Mensaje de servicio de Telegram.» —sin
decir quién hizo qué— y los otros **45** caían en «Contenido no compatible todavía.», así que un cambio de título, un
sorteo o una transferencia de TON llegaban sin nombre y los temas de foro, los regalos mejorados, las listas de tareas
y las llamadas en grupo no llegaban con ninguno. El módulo nuevo `apps/api/src/telegram/web-service.ts` espeja el
archivo del puente —`SERVICE_TYPES` `:25-44` con los **83** descriptores en el mismo orden, `info` `:103-371`, sus
formateadores `duracion` `:72` / `fecha` `:83` / `gramos` `:92` / `dinero` `:93` / `participants` `:379`,
`serviceText` `:389`, `serviceInfo` `:399`, `serviceCaption` `:418`—, la fila lo lleva en `tdlib.ts:332` y `:345`, la
previsualización de la lista en `:408` y la clave se declara en `web-state.ts:129` con su forma en `:323`, de modo que
`messageRow` (`:235`) la despliega sin tocar el puente. Se adapta, no se copia: el `instanceof` de Java se vuelve
`c._ === 'messageChatAddMembers'` sobre el constructor camelCase que TDLib devuelve con sus campos snake_case, el
`TdSession` del actor se vuelve el resolver `ServiceNames` (`:47`) que sale de `chatSenderName` (`tdlib.ts:1718`) —la
cache de la sesión, sin lectura nueva a Telegram— y el `session.selfId` entra como el `accountId` de la fila (`:106`),
con la caída de `actor:145` cuando no hay quien resuelva: «Alguien». Queda fuera lo que Android también deja: la foto
del chat viaja por las dos ramas que traen `ChatPhoto` (`:167`, `:230`) con el nombre de descarga de siempre, el recorte
de **700** (`:38`) lo sufre solo la pastilla porque `:145` escribe el caption entero, y los cinco brazos del catálogo
viejo (`:186-190`) siguen en su renglón pisados por la frase larga, no borrados, porque moverlos rompería las agujas de
las rondas que los midieron.
Antes de EX, la ronda EW baja a la fila del mensaje la ficha de formato que la pantalla ya sabía montar (ronda EW):
`NativeSnapshot.java:256-374` proyecta el `MessageRichMessage` de TDLib —los bloques de página y el aplanado del árbol
`RichText`, con sus **23** envoltorios entre `:305` y `:349`— y `RichMessages.java:9-104` hace la misma carrera más corta
para la línea de la lista que `TdSession.java:1393` consume. En el navegador `RichMessage.tsx` existía desde hacía rondas
con sus **28** casos, `MessageContent.tsx:152` lo montaba con `message.rich?<RichMessage …/>:…` y `contract.ts:145-147`
lo declaraba, pero nadie le pasaba nada: `mapTdMessage` no escribía la clave y `extractContent` no conocía el tipo, así
que un artículo con portada, tabla y botones salía como «Contenido no compatible todavía.» Ahora el módulo nuevo
`apps/api/src/telegram/web-rich.ts` espeja los dos archivos del puente —`richText` `:88`, `richMessage` `:248`,
`richSummary` `:303`—, la fila lo lleva en `tdlib.ts:332` y `:345` y la clave se declara en `web-state.ts:129` con sus
siete formas debajo, de modo que `messageRow` (`:235`) la despliega sin tocar el puente. Quedan fuera lo que Android
también deja: la mitad vieja del `richTextDiff` (`:350-374`), el icono y el ancla sin texto, `pageBlockPoll` —anunciado
como incompatible aquí y allá— y las lecturas de Telegram dentro del mapeo, que los medios salen con su identificador
por el canal de imágenes de siempre.
Antes de EW, la ronda EV sube a la fila del chat la marca de agenda que la pestaña ya sabía leer (ronda EV):
`NativeSnapshot.java:104` escribe `isContact` en todo chat privado —`privateUser!=null&&privateUser.isContact`, con
`false` cuando el perfil no está cacheado—, y `PeerProfile.tsx:99` la usa para cambiar a la vez etiqueta y argumento
(«Quitar de contactos»/«Añadir a contactos») mientras `App.tsx:1285` decide con ella también su confirmación. Como
`mapTdChat` no la escribía jamás, en la pestaña publicada toda persona aparecía fuera de la agenda: el botón ofrecía
añadir siempre y el brazo —que sí mira a Telegram, `web-operations.ts:1408-1409` igual que `NativeBridge.java:1883`—
respondía `false` porque la persona ya lo estaba. La proyección es media línea en `tdlib.ts:464`, dentro del bloque `web:`
de la fila, declarada en `web-state.ts:27` y desplegada sobre la fila por `chatRow` en `:231`. Dos cosas quedan fuera
porque Android las deja: el `chatTypeSecret`, cuyo bloque (`:110-113`) solo decora con la chapa de Premium, y el
`is_mutual_contact` con el que `SafetySignals.java:86` escribe su nota de seguridad. Y el aviso no es nuevo: el
`updateUser` que la ronda ET abrió cachea a la persona (`tdlib.ts:1368`) y re-mapea los chats privados que la miran
(`:1379`), que es lo que pinta la marca sola después de escribir.
Antes de EV, la ronda EU baja a la bandeja de programados las cuatro claves del horario que la pestaña ya sabía leer (ronda EU): la fila programada
dice su fecha con `scheduledAt`, su recurrencia con `scheduledRepeat`/`repeatPeriod` y su espera con `scheduledOnline`
(`NativeSnapshot.java:159-164`), y `App.tsx:865` las consume desde la primera versión —la hora en la fila, la etiqueta de
«Recurrente · cambia su hora en Telegram» y los dos botones que la recurrencia esconde—. Como el gateway no proyectaba
ninguna, la bandeja web decía «Sin fecha» en todas sus filas y ofrecía reprogramar lo que Telegram no deja reprogramar.
Salen de las tres ramas del `scheduling_state` en `tdlib.ts:330-332`, declaradas en `web-state.ts:129`, con la misma guarda
temporal que `NativeSnapshot.java:158` pone a las demás decoraciones. Debajo estaban tres escrituras que no se parecían a
Android: la hora borraba el mensaje (`deleteMessages` con `revoke:false`) y lo reenviaba con `forwardMessages` —si el reenvío
fallaba, el mensaje ya no estaba—; las tres leían `params.ids` o `params.id` cuando la pantalla manda `messageId`
(`App.tsx:862-864`), así que el borrado no encontraba fila; y «enviar ya» programaba una copia para cuando el otro se
conectara. `scheduledRow` (`web-operations.ts:481-491`) es ahora `withScheduledMessage` (`NativeBridge.java:227-239): la
conversación se comprueba antes de leer (`:228`) y después (`:230`) con la misma frase, la fila se busca por chat, id y
estado, y los recurrentes (`:212-215`) y la ventana de 367 días (`:208-210`) se cortan antes de pedir nada; las cuatro
negativas están copiadas letra por letra. Los brazos (`:1951-1989`) escriben un único `editMessageSchedulingState`
(`:219`) sobre la fila que ya está programada, con estado nulo para enviar ya, y `deleteMessages` con `revoke:true` solo
para borrar (`:225`). No se copió la negativa de Windows a las filas con lista de tareas (`DesktopScheduled.KeepsContent`):
nace de reconstruir el contenido, y aquí no se reconstruye nada. El andamio del diseño modela la rama web
(`preview.ts:777-815`, rutas en `:2570-2573`) sobre las tres filas del chat de arranque —normal, recurrente y con lista de
tareas—, con las dos diferencias que son suyas: «cuando se conecte» se acepta, porque Android lo escribe (`:218`, y en
Windows se niega), y la fila con lista de tareas se reprograma.
Antes de EU, la ronda ET baja al fotograma las siete claves con las que Android decora a quien escribe (ronda ET): la
chapa de Premium y su estado emoji en la fila del mensaje (`NativeSnapshot.java:148-151`), el retrato del
remitente (`:226`, con el `profilePhoto.small` de la persona o el `photo.small` del canal que
resuelve `TdSession.senderPhoto:1318`), el `premium`/`emojiStatus` del chat privado y del secreto
(`:104`, `:113`) y el `emojiStatus` de la propia cuenta (`:27-28`). Las siete se leían en la
pestaña publicada desde hace rondas —`contract.ts:6`, `:30`, `:84`, `:171`, `App.tsx:1270`,
`:1276`, `PremiumMark.tsx:36`—, así que `PremiumMark`, que se apaga con `if (!premium) return null`
(`:26`), no tenía forma de encenderse. `emojiStatusMark` (`tdlib.ts:92`) reproduce las cuatro respuestas
de `emojiStatus:51-58` —exige que la persona sea Premium, caduca contra el reloj de la sesión y solo conoce el
emoji propio y el modelo del regalo mejorado—; todo lo demás sale ausente, que en la pantalla vale igual que
«no Premium». Las tres claves de la fila se escriben en `tdlib.ts:321-325` y `:338`, las del par en `:438` y
`:457` —el `user_id` del `chatTypeSecret` vale aquí tanto como el `secret.userId` de Android (`:363`)—,
y ninguna pinta en una fila temporal, como dentro del `if(!temporary)` de `:226`. El retrato propio sale del
perfil ya leído (`:1575`) y de `refreshSelf` (`:2270`), no de una consulta nueva por fotograma. Lo adaptado
es la manera de renovarlas: Android emite bandeja e historial enteros con cada persona (`TdSession.java:364`)
porque reconstruye el fotograma desde cero; aquí `updateUser` (`tdlib.ts:1358-1380`) cachea al usuario,
re-mapea los chats privados y secretos que la miran y re-pinta en `WebChatStore.paintSender`
(`web-store.ts:377-401`) solo las tres claves de las filas ya proyectadas —a `null` para retirarlas cuando el
Premium se apaga—, y no emite nada si ninguna fila la nombraba. Sin copiar, a propósito: el techo de 2000 perfiles
(`:363`) y su lista de reintentos `unknownUsers` (`:362`), porque la memoria de una sesión web muere con la
sesión, y `updateUserEmojiStatus`, que Android tampoco oye: el reloj que apaga la chapa ya vive en
`PremiumMark.tsx:15-23`.
Antes de ET, la ronda ES sube a la fila del chat la identidad con la que Telegram deja escribir y baja al
fotograma la lectura del tema que otro dispositivo ya leyó (ronda ES): la barra del remitente está escrita en la
pestaña desde hace rondas —`App.tsx:1281` abre el chip con `active.senderKind` y su nombre con `active.senderName`—,
pero `mapTdChat` no proyectaba ninguna de las tres claves que `NativeSnapshot.java:119` pone en la fila de Android, así
que en un foro anónimo el chip no se pintaba nunca. Ahora salen del mismo `chat.message_sender_id` con el que
`chat.senders.get` decide si el panel se abre (`web-operations.ts:2278`): declarados en la fila (`web-state.ts:18`),
calculados en `tdlib.ts:401-405` y desplegados por `chatRow` (`web-state.ts:195`) sin tocar el proyector. El nombre no
viaja en el aviso, así que lo resuelve la sesión (`tdlib.ts:318`, `:1629`, tendido en `:1646`) con las tres respuestas
de `TdSession.java:1312-1315`, y el brazo nuevo (`:1304`) fusiona el identificador y re-mapea la fila después de
`ensureSender`: primero el genérico, luego el nombre cuando el perfil está leído, que es la forma web del `requestUser`
de Android —aquí no basta fusionar un campo porque cada fotograma reconstruye la fila desde el `chat` de TDLib—.
`updateForumTopic` (`:1267`) hace en `WebChatStore.topicRead` (`web-store.ts:174-189`) lo de `TdSession.java:406-410`:
subir la frontera de lectura, callar el contador al alcanzar el último mensaje del hilo y quitar el divisor de su
ventana solo cuando se cruzó. Y se quedan sin oír, con motivo, los brazos que no tienen fila donde vivir: `is_pinned`
del tema —`WebTopic` (`web-state.ts:113`) no proyecta fijado, el mismo criterio con el que ER dejó
`updateMessageIsPinned`—, el temporal de `TdSession.java:393-396` —`chat.autoDelete` vuelve a `getChat` en cada
apertura (`web-operations.ts:1350-1351`)— y las cifras de cola de `:314-316`, que son de un disco del aparato: lo que
la pantalla pidió ya llega por `updateFileDownloads` (`tdlib.ts:1355`).
Antes fueron los dos avisos que cierran un envío propio (ER): el despacho de la sesión web (`tdlib.ts:1177`)
oía `updateNewMessage`, los tres re-mapeos de fila y `updateDeleteMessages`, y dejaba caer en su `default` los dos que
confirman o niegan lo que la pestaña acaba de mandar —así que la fila provisional se quedaba en la ventana y un rechazo
de Telegram se pintaba como entregado—. Android los atiende en `TdSession.java:471-475` y `:476-481`: quita el
`oldMessageId` de la ventana, vuelca la fila definitiva y, si falló, además avisa. La web lleva desde ER la llave del
borrador en el propio aviso (`replaces`, declarado en `live.ts:41` y `web-protocol.ts:57`), la sombra del gateway quita
el provisional antes de volcar (`tdlib.ts:1068`) y la frase de Android está copiada letra por letra en `tdlib.ts:117`.
Dos adaptaciones, y las dos medidas: retirar el borrador no puede ir por el camino de `deleted`, porque el store
anotaría un tombstone y la bandeja anunciaría «Mensaje eliminado.» de un mensaje que justamente acaba de llegar; y como
el puente que sirve `/app/` solo deja pasar los fotogramas `state` y `auth` (`httpPort.ts:148-149`), la ventana cambia
con el estado que el gateway empuja detrás de cada aviso (`tdlib.ts:1038`) y el grito del fracaso viaja en `notice`
(`tdlib.ts:1367`), que es el campo que `App.tsx:513` convierte en aviso. `updateMessageIsPinned` se deja de oír a
propósito: en Android redibuja la ventana, pero la fila web no proyecta fijado y el ancla se pide por su propia llamada
(`web-operations.ts:1549`), así que declarar el caso sería una bandera sin dueño. Antes de ES vino la cola de solicitudes de
ingreso que por fin contesta con la forma que la pantalla pide (EQ: los dos brazos estaban declarados y encaminados,
pero `chat.requests` devolvía el arreglo crudo de TDLib —sin `total`, sin `next`, sin marcador— y leía `bio` como objeto
cuando el esquema lo declara cadena (`tdlib-types.d.ts:8411-8420`); ahora `web-joinrequests.ts` es el molde de
`JoinRequests.java` —veinte por página (`:12`), fila sin persona (`:23-28`), marcador `usuario:fecha` (`:44`) y sus
negaciones (`:47-63`)— y los dos brazos delegan en él (`web-operations.ts:2262`, `:2267`) con el orden del puente: tipo
de chat, marcador de esta sesión, permiso y página (`:5065-5073`), con el nombre de cada fila pedido uno por uno
(`:5079`) porque `getChatJoinRequests` solo da identificadores, y responder vuelve a comprobar el permiso antes de
escribir (`:5103`, `NativeBridge.java:3624`); confirmar se queda del lado del aparato: el `AlertDialog` de
`:3625-3636` no baja por el cable y lo pone el modal de `App.tsx:230` con las dos frases del puente), y la fila del chat
con su anillo de historias y su cola de ingreso (EP: la pantalla ya leía `chat.activeStories` (`PeerProfile.tsx:86`)
y `chat.requests` (`App.tsx:1017`) y el gateway no tenía de dónde sacarlas, porque le faltaban los dos avisos —ahí
están `updateChatActiveStories` (`tdlib.ts:1281`), que cachea el recuento con el que Android escribe la fila
(`TdSession.java:156`, `NativeSnapshot.java:91`), y `updateChatPendingJoinRequests` (`tdlib.ts:1282`), que se
fusiona dentro del `chat` como en `TdSession.java:419`—). ER, EP y EQ tocaron el gateway, así que hubo respaldo, `scp` y
reinicio de la tarea. Antes fueron el archivo que se abre en la
pestaña (EO: `media.open` era lo que Android resolvía con un `Intent` sobre el archivo ya bajado
(`NativeBridge.java:842`, `openDownloadedMedia:5203-5212`) y la web no lanza apps del sistema, así que lleva la misma
URL autenticada a una pestaña nueva —abierta dentro del gesto, antes de la sonda de rango— y deja que el visor que la persona tenga puesto la lea (`web-browser.ts:94`)), la agenda por `.vcf`, la Mini App del teclado y las puertas cortadas por plataforma (EN: `contacts.import` lee el
archivo que la persona exporta, `getWebAppUrl` resuelve en el servidor y `app.background` sale de la app), el texto
formateado entero (EL: las veinticuatro entidades del esquema en lugar de dieciocho), la cita del mensaje respondido
(EM: `inputTextQuote` hacia Telegram y la chapa de la respuesta hacia la pantalla), la búsqueda de conversaciones
(EK), los dos pasos de acceso por correo (EJ), la recepción de lo que comparten otras aplicaciones (EI: la manifest declara su
`share_target`, `public/sw.js` guarda la bandeja en el almacén IndexedDB del servicio y `web-share.ts` cambia el asa
por un vale del gateway antes de que `share.import` baje al puente —ninguna ruta del visitante viaja—). Y antes,
los avisos del navegador (EH: `notifications.status`, `.enable` y `.disable`, con su VAPID en el gateway), el QR de
acceso (EF), las dos marcas del envío (EG), el chat secreto (DZ) y todo lo de las rondas DA-DY.
La puerta del chat secreto (DZ) es el ejemplo del molde: la pantalla la tenía montada.
`App.tsx:814` abre el diálogo y manda `chat.secret` con el nombre público, `App.tsx:815` pinta el cuadro de
seguridad con `chat.secretState` y `chat.fingerprint`, `PeerProfile.tsx:62` rotula la ficha, `PeerProfile.tsx:124`
resume el cifrado, `Inbox.tsx:99` pone el candado e `InboxTabs.tsx:11` ofrece el filtro. En el puente no había nada:
la clave no pasaba el filtro de `rpc.ts` y toda fila secreta salía como conversación no disponible. Android son cinco
piezas sin consulta —`BridgePolicy.java:14` admite la clave, `NativeBridge.java:511` la despacha, `TdSession.java:729`
niega el canal, la cuenta propia y el bot antes de crear nada, el cache de `TdSession.java:32` lo llena el
`UpdateSecretChat` de su `:317` y lo lee el `secret(chat)` de `:728`, `TdSession.java:340` lo tira al cerrar,
`TdSession.java:733` deja escribir solo con `ChatAccessPolicy.java:7` y `NativeSnapshot.java:120` proyecta estado y
huella— y la web las reproduce: `web-secret.ts` con su política y sus cuatro cadenas, el cache y la proyección en
`tdlib.ts:538`, `tdlib.ts:1291`, `tdlib.ts:1867` y `tdlib.ts:413`, la guarda de `web-catalog.ts:130` y su fila
llegando por `web-operations.ts:3923`, el brazo en `web-operations.ts:1296` y `web-operations.ts:4939`, la clave
declarada en `rpc.ts:13` y despachada en `rpc.ts:493`. No viaja `session.open` de `NativeBridge.java:511` —es el
mismo `openChat` de `chat.find`— ni la autodestrucción del contenido, que sigue proyectándose como «Contenido
temporal», ni ninguna de las negativas fieles de la familia; el andamio tampoco finge la creación. Catorce pruebas
en `apps/mobile-ui/src/rondaDZ.test.ts`, diez en `web-secret.test.ts` y ocho en `tdlib.test.ts` (74); la criba sube
a 347 nombres RPC y baja a 28 nombres sin brazo, y Windows sigue sin brazo secreto.
Antes, la compra con Telegram Stars (ronda DY). `App.tsx:411` montaba el diálogo, su botón
pedía `payments.stars.confirm` y su cierre `payments.stars.cancel`; `contract.ts:86` tipaba la tarjeta y
`bridge.ts:38` le daba al cobro el plazo largo. En el puente, los tres casos del `switch` devolvían `true`: se
anunciaba un cobro que no se mandó, y `payments.stars.prepare` ni siquiera pasaba el filtro de `rpc.ts`. Android
son tres métodos sobre un mapa (`NativeBridge.java:66`, la fila `PendingStarsPayment` de su `:117`): leer el
mensaje de la conversación abierta por el `message(params)` de `:364`, negar tarjeta, envío y compra ya revelada
(`:2939`, `:2940`), pedir el formulario (`:2942`), sacar el importe de las dos clases Stars (`:2946`, `:2950`) con
sus cuatro negativas, guardar el vale bajo un `UUID` con doce plazas y dos minutos (`:2963-2965`) y, al confirmar,
volver a mirar dueño, plazo, mensaje y conversación (`:2987`, `:2991` y las seis del clic en `:3004`) antes del
`SendPaymentForm` de `:3013`, con la cuenta revisada otra vez con la respuesta en la mano (`:3015`) y el `true`
solo si `result.success` (`:3016`). La web lo copia en `web-stars.ts` —las cuatro cotas, las trece cadenas de las
negativas letra por letra, la forma del vale y las tres funciones compartidas— y en los tres brazos del pie de
`web-operations.ts`, con el mapa colgado de la sesión (`tdlib.ts:1943` y `:2081`) y el saldo leído del cache de DX
(`:1991`), nunca consultado. No viaja el `AlertDialog` de `:2995-3012` porque la ventana ya es de la pantalla, ni
la bandera `confirmingStarsPayment` de `:2979` con su frase de `:2985` —sin ventana nativa no hay diálogos
apilados y el doble cargo lo impide el `remove` de `:2986`—, ni el `schedule()` de `:3016`, ni la cadena de
`3005`, que se funde con la de `:2992` al no haber espera entre las dos revalidaciones. El andamio no finge el
cobro: las tres órdenes caen en su rechazo genérico de `preview.ts:2571`. Diecisiete pruebas en
`apps/mobile-ui/src/rondaDY.test.ts` más diez en `web-stars.test.ts` (43); la criba sube a 346 nombres RPC y
baja a 20 pendientes y 29 nombres sin brazo, y Windows sigue sin brazo de compra.

Antes, el saldo de la cabecera (ronda DX): la cartera estaba tipada en la interfaz
compartida (`contract.ts:91-92`) y leída en seis sitios de la pantalla, pero `projectState` (`web-state.ts:186`)
no conocía la clave: el fotograma llegaba sin ella y los ceros de `EMPTY` (`contract.ts:248`) eran definitivos, así
que la cabecera decía «0 Stars» con la cuenta llena (`StarsPanels.tsx:177`) y todas las puertas de Premium estaban
apagadas (`App.tsx:1181`, `preview.ts:872`, `InboxTabs.tsx:42`, `PremiumMark.tsx:37`). Android no la consulta:
`NativeSnapshot.java:44` mete `wallet()` en el fotograma, su `:46` advierte de que «aquí solo se reflejan, nunca se
consultan» y su `:47-49` lee `session.starAmount` y `session.user(session.selfId)`, con ceros si el cache está vacío.
El saldo lo escriben el aviso `UpdateOwnedStarCount` (`TdSession.java:499-500`) y las dos lecturas de la cartera
(`NativeBridge.java:3077` siempre, su `:3069` solo cuando el titular es la cuenta), y el Premium lo escribe el aviso
`UpdateUser` de su `:361-364`. La web copia el modelo: `WebWallet` en `web-state.ts:118`, el campo en `:151`, la
proyección en `:211`, el lector que la bandeja pregunta en `web-store.ts:59` y llama en `:388`, el cache de la sesión
en `tdlib.ts:539` con sus dos entradas en `:1260` y `:1258`, la lectura sin `invoke` de `:598` y los dos brazos con
la guarda de su fila (`web-operations.ts:2688` y `:2677`). No viaja el lote de ochenta milisegundos del `emit` de
`TdSession.java:162-174` —la sesión web empuja el fotograma en el momento— ni la cota `users.size() > 2000` de su
`:363`, que el cache web no comparte. Windows declara la cartera con una sola propiedad, `Premium`
(`DesktopState.cs:715-717`, escrita en `TelegramService.cs:610`), y deja las dos cifras fuera porque no tiene brazo
que las lea, dicho en su propio comentario de `:712-713`. Diecinueve pruebas en
`apps/mobile-ui/src/rondaDX.test.ts`, más los bloques que crecen en `web-state.test.ts` (13), `web-store.test.ts`
(16), `tdlib.test.ts` (66) y `web-stars.test.ts` (33). Ninguna orden nueva en su corte: la criba salió con los mismos 343 nombres,
los mismos 325 invocados-literales y las mismas 23 pendientes —la ronda DY las dejó en 20—, y `getOwnedStarCount` sigue sin invocarse en el árbol.
Antes, el bloque de la cartera de Stars: `stars.transactions`, `stars.subscriptions`,
`stars.subscription.cancel`, `stars.subscription.resume`, `stars.subscription.reuse`, `stars.options`,
`stars.revenue`, `stars.ads.url` y `stars.withdraw`, las nueve ramas de `NativeBridge.java:663-671`, declaradas
en `BridgePolicy.java:34` y escritas las nueve en `StarsPanels.tsx`. Estaban a medias: cinco brazos devolvían el
objeto crudo de TDLib con las claves en `snake_case` —`star_amount`, `next_offset`, `is_canceled`— que ninguna
pantalla sabe leer, cuatro no tenían brazo y al pulsarlos el gateway contestaba `«…» no tiene integración web.`,
y el titular se sacaba del chat abierto en vez del `id` de la orden, así que la cartera de un canal nunca era la
de ese canal. Va la proyección entera en `apps/api/src/telegram/web-stars.ts`, que porta `StarsPolicy.java` —las
cuarenta y cuatro clases de `transactionKind` de `:75-120` con su etiqueta de `:123-171`, los cuatro interruptores
de detalle de `:174-224`, la suscripción de `:226-243`, las opciones de `:245-249`, los tres importes de `:253-257`
y las cinco guardas de medida de `:16`, `:18`, `:20-26`, `:29-35` y `:465-469`— y porta también el `JSONObject` de
Android, que es lo que hay detrás de cada `optString` y `optInt`: `42` llega como `"42"` y `1.5` se trunca a `1`.
Sin esa conversión un límite escrito como número se leía como «sin filtro» y una dirección rara pasaba sin negar.
El titular es el `MessageSender` de `NativeBridge.java:3058-3062`, con su misma negativa de canal, y cae en
`web-operations.ts:4823`; la retirada pide la contraseña en el `EditText` de `NativeBridge.java:3124`, con el
`LengthFilter(256)` de esa misma línea, y los tres cuadros de `NativeBridge.java:3097`, su `:3101` y su `:3105`
están copiados letra por letra en la pantalla, con su botón negativo que no escribe. No viaja la recarga con
dinero real —la compra con Stars sí, ronda DY—: `STORE_PURCHASE_UNAVAILABLE` (`web-stars.ts:339`) es la frase de `StarsPolicy.java:14` y es lo único
que la pantalla de recarga puede decir. Tampoco
las cuatro frases «La cuenta
cambió.» de `NativeBridge.java:3097`, su `:3101`, su `:3105` y su `:3131` —entre recibir la orden y mandar la
escritura no hay ninguna espera que cambiar de cuenta (`web-operations.ts:4835`)—, ni el `schedule()` de
`NativeBridge.java:3097` y el `refreshChats()` de su `:3105`: el brazo no sabe a qué chat entró la suscripción, así
que la pantalla recarga su propia lista (`StarsPanels.tsx:79`). Al panel del canal le faltaba el `openUrl` con el
que `BoostsPanel.tsx:166` abre Fragment y la cuenta de anuncios; se lo pasan `:155` y `App.tsx:315`, y sin él los
dos enlaces solo se leían.
Treinta y una pruebas en `apps/api/src/telegram/web-stars.test.ts`, veinte en `apps/mobile-ui/src/rondaDW.test.ts`.
Antes, el bloque del caché de la cuenta: `storage.status`, `storage.details`, `storage.settings` y
`storage.optimize`, las cuatro ramas de `NativeBridge.java:876-879`, declaradas en `BridgePolicy.java:26` y
llamadas las cuatro por el panel de `BatchPanels.tsx:254`, `:259`, `:277` y `:292`. En la web tenían brazo
vacío o brazo que la pantalla no entendía: `storage.status` devolvía el objeto crudo de TDLib sin `policy`,
y sin esa clave el campo «Limpieza automática» de `:326` no se pinta; `storage.details` devolvía el recuento
sin agrupar por las cuatro categorías que leen las barras de `:320`; `storage.optimize` pedía `size`, `ttl` y
`count` en el cuerpo, que ninguna pantalla manda; y `storage.settings` no estaba en la agenda. Va la familia
entera en `apps/api/src/telegram/web-cache.ts`, que porta `CachePolicy.java` —los dos clamps de `:18` y `:22`,
la clase del chat de `:25-32`, las cuatro categorías de `:34-41` y la consulta de `:43-55` con su comentario de
`:52`, que es la parte fácil de olvidar: una lista vacía de tipos significa «todos» para TDLib— y
`TelegramCache.java` —la política normalizada de `:34-52`, el detalle de `:208-228`, los dos brazos de
`:175-177` y los barridos del mantenedor de `:121-153`—. La política se guarda en un JSON del directorio
privado de la sesión (`tdlib.ts:1943`), lo equivalente al `getSharedPreferences` de `:64`; el identificador
viaja como texto y los números no los elige quien mira. De los cuatro brazos, tres ya tenían línea en el
despacho (`web-operations.ts:1990`, `:1994` y `:2502`) y el cuarto se añadió en `:4060`. No viaja el reloj: el
`INTERVAL` de seis horas de `:19` y su `schedule(3500)` de `:81` no tienen planificador en la sesión web, así
que el mantenimiento corre detrás del guardado (`web-operations.ts:4779`), y con él se caen la marca `.last`
de `:102` y el token `generation` de `:178`, que en Android descarta el callback de una pasada ya abandonada
mientras aquí el candado de `:166` no deja superponer dos. Tampoco viaja `cacheChanged()` de `:183`: el panel
recarga solo (`BatchPanels.tsx:296`). Treinta y dos pruebas en `apps/api/src/telegram/web-cache.test.ts`,
once en `apps/mobile-ui/src/rondaDV.test.ts`.
Antes, el emoji animado del mensaje: `message.emoji.play`, un nombre que el puente
declara (`BridgePolicy.java:25`) y despacha (`NativeBridge.java:396-408`, listado en `:701`) y que en la web
no tenía brazo. Tampoco tenía carta: `MessageExtras.card:58-62` proyecta el `messageAnimatedEmoji` y la
pantalla pinta el botón solo si `extra.interactive` (`MessageExtraCard.tsx:84`), así que cablear el brazo sin
la proyección dejaba código muerto. Van las dos cosas. `WebExtraAnimatedEmoji` (`web-state.ts:221`) entra en
la unión de contenidos (`:69`) y `emojiCard` (`web-extras.ts:369`) escribe el glifo, la calcomanía —`stickerMedia`
en `web-media.ts:197`, con las variantes y lo que se puede sacar de él (`:5`)— y el permiso de tocarlo, que es
`!protect` igual que en `:62`. Las seis guardas del puente (`:399-400`) caben en una frase copiada literal
(`web-extras.ts:361`: «Este emoji no tiene un efecto interactivo disponible.») y se prueban antes de tocar
nada; los cuatro caminos mudos del brazo (`web-operations.ts:4053-4055`) responden `null` en vez de error,
también como Android: si TDLib falla, si el chat cambió mientras se escribía (`context.activeId()`), si la
calcomanía no tiene archivo o si el resultado no es medio pintable. No viaja el candado por bytes de
`NativeSnapshot.protect`: la web marca `exportable: false` en la proyección (`web-extras.ts:373`) pero el
almacén de imágenes no tiene esa marca, y la divergencia queda afirmada en `rondaDU.test.ts`. Veintidós pruebas
en `apps/api/src/telegram/web-emoji.test.ts`, dieciséis en `apps/mobile-ui/src/rondaDU.test.ts`.
Antes, el número de teléfono con la cuenta dentro: `account.phone.change`,
`account.phone.check` y `account.phone.resend`, tres nombres declarados y sin brazo. El panel
(`PhoneChangeSettings.tsx:38`, `:57` y `:74`) existe desde la ronda A02 y el andamio de diseño los modela
(`preview.ts:1837-1839`); lo que faltaba eran los tres brazos, que respondían «no está disponible en el
cliente web» mientras Android cambiaba el número desde `NativeBridge.java:566-568`, atendido en
`:1361-1377`. Van por RPC —aquí sí hay una llamada que hacer— y abren por las guardas del puente y en su
orden: la cuenta del panel (`AccountSafetyPolicy.java:10-12`) antes que la forma del campo
(`BridgePolicy.java:61`: cadena, y treinta y dos como mucho) y esta antes que la regla del dominio, que es
`PhoneChange.number` (`PhoneChange.java:22-26`) para el número y `AccountSafetyPolicy.phoneCode`
(`:30-33`) para el código. Cambiar el orden cambia la frase que lee la persona. La proyección del
`AuthenticationCodeInfo` (`TdApi.java:3380`) va campo por campo en `apps/api/src/telegram/web-phone.ts`: las
nueve frases del medio en el orden en que el puente las prueba, los seis medios que dicen cuántos caracteres
tiene el código, los cinco que traen qué buscar —con su campo escrito en snake_case, que es como llega en
JSON—, la cuenta atrás nunca negativa y las seis claves que la pantalla tipa en `contract.ts:221`. No viaja
el `PhoneNumberAuthenticationSettings` del constructor (`TdApi.java:148652`), que en java es `null` y en JSON
simplemente no se escribe, ni la negativa del `catch` de `codeInfoAnswer` (`NativeBridge.java:1379`), que
envuelve un `JSONObject.put` sin construcción que romper aquí: queda afirmada como constante y sin rama.
`AuthenticationCodeTypeFirebaseIos` (`TdApi.java:3832`) trae `length` en la schema y el puente no lo nombra,
así que la web dice «otro medio» como lo dice Android: inventar la lectura sería prometer algo que el oráculo
no hace. Y el código no se guarda en ninguna capa —se lee, viaja a TDLib y se olvida—, que es lo que
`PhoneChange.java:11-13` jura y `rondaDT.test.ts` comprueba.
Antes, el panel de aspecto, que tampoco añade RPC: saca dos nombres de la columna
de pendientes. `AppearanceSettings.tsx` llamaba a `appearance` y a `appearance.systemPalette` desde hace
rondas y Windows los atiende en su casa (`desktopScope.ts:54`), pero en el navegador no los resolvía
nadie —el `POST /v1/telegram/rpc` no los conoce—, así que ningún tema, ninguna letra y ningún fondo se
aplicaban. Android los escribe en `SharedPreferences` (`NativeBridge.java:3137`), con las veinte claves
de `Palette.IDS`, la letra entre doce y veinticuatro (`:3139`), las cuatro tipografías y los cuatro
fondos (`:3140-3141`), los dos lados de gesto con sus seis acciones (`:3151`), los cien chats del mapa
con sus ocho mil bytes (`:3160`) y los veinte temas guardados con sus treinta y dos kilobytes (`:3179`);
lo reproduce `apps/mobile-ui/src/web-appearance.ts` y lo guarda en el espejo del aparato (`deviceStore.ts`,
que escribe sobre IndexedDB por `devicePreferences.ts`), lo equivalente a aquel archivo: se conserva entre visitas, no viaja al miniPC y cada equipo sigue con el suyo. El
fotograma completo de `state` sale del puerto con el aspecto pegado (`httpPort.ts:99` y `:152`) porque
el protocolo web no tenía campo —y `bridge.ts:96` pinta el arranque desde cero—; los del stream son
parciales y se mezclan. Con el ajuste de escritura apagado el puerto responde `true` sin subir nada
(`httpPort.ts:98`, como `NativeBridge.java:750`) y apagarlo corta el que estaba en vuelo (`:3185`). La
paleta Material You (`:3188-3196`) sale de los colores de sistema de CSS —`AccentColor`, `Canvas`,
`CanvasText`— y, si el motor no los conoce, se niega igual que Android bajo la API 31. No viajan
`applyThemeBars()` (`:3186`, `ShellActivity.java:399`), que pinta unas barras que el navegador no tiene
—el tema ya se aplica sobre el documento en `App.tsx:466`—, ni `accountBackgrounds`
(`NativeSnapshot.java:545`), que son de la cuenta y viajan con sus verbos, ni el segundo tono del
acento (`system_accent2_700`), inexistente en CSS: la burbuja propia se mezcla con `blend`.

Antes, la puerta de edad. `AgeGate.tsx` existe desde la beta 1, pero en
el navegador nunca se pintaba: el marco de acceso que le llegaba era el que `httpPort.ts:36`
inventa para salir del arranque, y los cuatro verbos que la pantalla nombra no tenían brazo.
Android corta su puente entero mientras el recibo no vale (`NativeBridge.java:166`, justo detrás
de exigir la sesión en `:162`) y deja pasar seis (`:120`). La web hace las dos cosas: la regla,
el recibo y su archivo viven en `apps/api/src/telegram/web-access.ts` —las treinta y seis
regiones de `AgePolicy.java:19-22`, los dos mínimos de `:26`, la vuelta del veintinueve de
febrero de `:33-34`, las cuatro claves de `AgeAccessStore.java:39-40` y los mismos cuerpos
torcidos que allí se descartan— con el muro en `rpc.ts:105` y en `routes.ts:104`, los cuatro
brazos en `rpc.ts:462-469` —delante de `requireReady()`, como los cuatro verbos de entrada,
porque la puerta responde antes de haber cuenta— y el recibo proyectado desde `TdSession.java:120`
por `web-store.ts:388`. El almacén es un `0600` dentro del `0700` de la sesión: sin
AndroidKeyStore no hay con qué cifrar por dispositivo, y la puerta aparece entre `connect` y el
número de teléfono, no antes de la app vacía. Los dos enlaces de `:505-506` no abren el navegador
solos: el brazo devuelve `{action:'link',url}` y lo mueve `openUrl`, y la lista de países sale del
`Intl` español que ordena como `TdSession.java:121`, con las cuatro parejas de nombres donde la
cola de ICU se despega del `Locale` del JDK afirmadas como divergencia medida, no como error.
Antes de ello, el registro de actividad de una comunidad. `groups.events` estaba
nombrada y despachada desde el corte 1, pero su brazo devolvía el `chatEventLog` crudo de TDLib y la
pantalla compartida lo lee como `AdminEvent[]` (`App.tsx:391`): sin `length` ni `map` sobre un
objeto, el panel nunca se llenó en el navegador. `NativeBridge.java:2301` pide
`GetChatEventLog(chat.id,"",0,50,allEventFilters(),new long[0])` y proyecta cada fila con el
`senderName` de `TdSession.java:1310-1316` cortado a ochenta por `NativeSnapshot.limit:552` y la
frase de `adminEventDescription:2302-2341`. La web hace las dos cosas desde
`apps/api/src/telegram/web-adminevents.ts` —las treinta y siete parejas del `switch` copiadas
carácter por carácter y en su orden, las quince casillas de `allEventFilters:1913` contra el
constructor de `TdApi.java:15257`, los dos techos medidos— con el brazo reescrito en
`web-operations.ts:2898-2921` y el autor resuelto en `adminActor` (`:4690-4701`), una lectura por
persona y no por fila. La petición no se negocia: `query`, `from` y `limit` del visitante no entran
en la llamada, y el corte por `chatTypeSupergroup` cae antes de preguntarle nada a Telegram. La
negativa que el puente saca de su `catch` del `JSONArray` no viaja porque aquí no hay construcción
que falle: un registro sin eventos responde `[]`, que es lo que Android fabrica con `events` nulo.
Antes de ello, la familia de Mini Apps. `NativeBridge.java:512-515` y `:5587` despachan
las cinco órdenes desde el corte 1 y las dos pantallas las pedían, pero el despacho web no existía:
desde el navegador la lista salía del andamio y el botón del compositor no abría nada. Las reglas viven
ahora en `apps/api/src/telegram/web-builtapps.ts` —las seis identidades de `BuiltInApps.java:16-21` en
su orden y con la marca `builtIn` de `json():24`, el techo de veinte de `BridgePolicy.text` (`:61`),
`botUsable` sobre la misma prueba de `openApp:1215` y `openBotMenu:5535`, `sideMenu` leyendo
`bot_info.menu_button.url` como `:5540`— y los cinco brazos en `web-operations.ts:3944-4020`, con las
once frases del archivo de Android copiadas carácter por carácter y su orden de guardas respetado:
identidad, `searchPublicChat`, chat privado, bot, cuenta, y solo después la pregunta.
Lo que Android hace con su contenedor no viaja: `:1209` y `:5530` exigen el script de aislamiento del
WebView y `launchMiniApp:1223-1225` mete el lanzamiento en la `MiniAppActivity`, así que el brazo
devuelve la dirección que TDLib resolvió en la forma `{action:'link',url}` y la pestaña la abre fuera;
el consentimiento de `:5567-5570` no se recuerda por cuenta sino que la pantalla lo repite en cada
lanzamiento. Antes de ello, el selector de expresiones. `NativeCatalog.java` lista stickers
y GIF bajo una clave que mintó el puente (`:111`, quinientas vivas y cae la más antigua) y la
web hace las dos cosas: los cinco techos de `NativeBridge.java:839-840` viven en
`apps/api/src/telegram/web-catalog.ts:30`, las trece frases del archivo de Android están
copiadas carácter por carácter en `:41-65`, y el orden de las cinco ramas de `loadStickers:77-90`
se respeta en `:75-89` —con la negativa de Premium delante de la pregunta a Telegram, como `:81`—.
`catalog` tiene su brazo en `web-operations.ts:3821-3906` y `send.catalog` en `:3907-3942`: la
clave la pone `randomUUID()` y el destino lo pone la sesión, nunca la pantalla, y la guarda del
envío es la lista de razones de `:115` —selección, chat, tema, `canSend()` de
`TdSession.java:730-744` y `canSendExpressions()` de `:745-752`— con Premium detrás, como `:116`.
Lo que el puente baja al disco del teléfono (`:119-126`, un `InputFileLocal` de `GiphySource.java:24`)
no viaja: la fuente se niega por su nombre (`web-catalog.ts:67`) y la pantalla deja de ofrecerla
fuera de Android. Tampoco viaja la guarda de `:117`, que pide `TdSession.uncertainSends` (`:64`)
y no tiene registro donde apoyarse aquí; la divergencia está escrita en la cabecera del módulo.
Antes de ello, la ubicación en directo que arranca en el navegador:
`NativeBridge.java:4825-4870` mide el periodo, pide el permiso y escribe la fila, y la web hace
los dos primeros pasos con sus materiales —las tres cotas de `LiveLocationPolicy.java:22-32` y
las cuatro frases de `:48-52` viven en `apps/api/src/telegram/web-extras.ts`, el punto lo da
`navigator.geolocation` y el rumbo que el sensor no conoce es cero, no «hacia el norte»
(`:76-81`)—. `location.live.start` tiene su brazo en `web-operations.ts:1736-1777` con el orden de
negativas del puente (`:4829` niega antes de que `:4831` mire el periodo), la concurrente en curso
(`:4830`) y la respuesta de `:4867`; la compartida es una marca de
la sesión y no de la pantalla, y el `inputMessageLiveLocation` sale con la forma de `:4862-4864`.
Lo que Android renueva con su sensor y su reloj (`TICK_MS` de `:39-45`) no se finge: el gateway no
tiene con qué mirar el suyo, y la denegación de permiso cae en la rama de cancelación de `:4869`
porque el navegador no distingue las dos. Antes de ello, la ventana que se abre donde están los no leídos:
`TdSession.java:788-793` decide cuándo un chat con no leídos entra por su divisor, y lo
hace antes de mirar la copia que ya tiene (`:772-773`). El almacén web guarda ahora las
tres marcas por ventana de `HistoryWindow.java:17-25` —el final alcanzado, el divisor y
la hora del refresco, con el techo de 300 filas de `:12` y los veinte segundos de `:78`—,
mide los cuatro números sobre el puente (`unreadOffset` `:867-870`, `firstAfter`
`:871-875`, `firstUnreadFromEnd` `:877-891` y la página de cien de `:812`) y deja cargable
el tramo de abajo desde el botón del puente (`NativeBridge.java:748`). El divisor viaja en
el fotograma como `NativeSnapshot.java:38` y `:91`, y salir de un hilo no lo borra porque
`TdSession.java:985` no pide la copia reciente del chat: pide una ventana cargada. Antes
de ello, los temas de foro: las dos ventanas que
`TdSession.java:936-940` guarda por chat tienen su espejo en el almacén web, con el
mismo techo de seis hilos y la misma regla de tirar la fila de un tema cuya ventana no
está abierta (`:1084-1092`). El número del hilo lo pone la sesión en los nueve brazos
que escriben y en el borrador —un `send.text` que lo traiga sigue rechazándose, porque
quien lo mira es la sesión y no la pantalla—, la lectura marcada viaja con
`messageSourceForumTopicHistory` (`:1218`), el foro deja de declararse de solo lectura
(`canSend()` de Android no lo mira: `:1123`) y la fila sabe que es foro como la cuenta
de Android (`NativeSnapshot.java:105`). Salieron también las tres ramas del puente que
no tenían orden (`NativeBridge.java:690-691` y `:622`). Antes de ellas estaba la
nota de voz: las tres ramas de `NativeBridge.java:863-865` tienen su
función del navegador, el micrófono lo abre `getUserMedia` en la pestaña, la onda
la mide un `AnalyserNode` y las bytes ya grabadas suben por la ruta de adjuntos con
la marca `x-wrgram-voice`. `inputMessageVoiceNote` sale con la duración recortada a
los sesenta segundos del puente y con la forma de cien barras que midió el
navegador, saneada en el gateway, nunca con la que declare quien envía. Antes de
ella fueron los bots propios: las once ramas de `NativeBridge.java:812-813` y `:820-828`
tienen su brazo, `BotApi.java` está portado entero en
`apps/api/src/telegram/web-botapi.ts` y `BotAccounts.java` en `web-bots.ts`, y la
tarjeta de publicación deja de ser de Android. El token no sale del gateway: la
única proyección del registro es `botRecordDto` (`:2437`), el archivo cifrado vive
en el directorio privado de la sesión con la misma clave que cifra su base de
TDLib, y el viaje a la Bot API va a un host que es constante del módulo, con la
forma del token y del método comprobadas antes de abrir el socket y sin seguir
redirecciones. Antes de ellos fue la cola de descargas: las diez ramas de
`NativeBridge.java:629-638` tienen su brazo, `DownloadsPolicy.java` está portado
entero en `apps/api/src/telegram/web-downloads.ts` y la sección de Ajustes vuelve a
pintarse en el navegador. La fila sale de `searchFileDownloads` con la página de
cincuenta que fija el puente —no la que pide quien visita—, el estado se decide con
los cuatro hechos de `:135-139` y el progreso con los bytes de `:131`; las cuatro
cifras del resumen las recuerda la sesión desde el aviso `updateFileDownloads`
(`TdSession.java:313`) y las reglas por red viven en un JSON del directorio privado
de la cuenta, porque Telegram no deja leerlas una vez fijadas. Antes de la ronda la
sección entera estaba apartada de la web y `downloads.status` figuraba, mal, entre
los nombres que solo existían en Android.
Antes de esa fue el bloque de
las tres listas del almacén de archivos y su reintento (`media.retry`, que Android
despacha en `NativeBridge.java:846`): el snapshot web emite los tres contadores que
el puente empuja en `NativeMediaStore.java:90-92` —`mediaReady`, `mediaLoading` y
`mediaFailed`—, un documento cuenta como «descargando» desde que TDLib acepta la
orden, igual que el conjunto `downloading` de `:36`, y la vigilancia del
estancamiento (`:107-127`, ocho segundos por ventana y tres ventanas sin mover
bytes) saca de ahí lo que se paró para que el botón del diagnóstico tenga algo que
reanudar. Antes de la ronda solo salía la primera de las tres listas: la tarjeta
nunca decía «descargando» y «Reintentar descargas» estaba apagado por dentro.
Delante fue la
proyección de los ocho brazos de `contentMedia` (`NativeSnapshot.java:396-405`):
vídeo, animación, videomensaje, audio, nota de voz y sticker salen con su clase y su
mime —`video`, `audio`, `sticker`— en lugar del `file` genérico que recibían, cada uno
con el techo con el que se baja (`NativeMediaStore.java:61`, dos megabytes para el
`.tgs`), la miniatura animada detrás y su reproductor en la tarjeta. Antes de la ronda
el vídeo se descargaba y no se reproducía, y un sticker animado moría en 415 porque la
puerta de las imágenes sniffa cabeceras y un `.tgs` es un ZIP. Delante fue la vista de
los documentos ya descargados: `media.text` da los primeros 256 KB
con su marca de «hay más» y `media.archive` el índice del ZIP —nombre, tamaño y
carpeta, cortado en 200 entradas—, leídos del disco de la sesión con ventanas de
bytes en lugar de bajar el archivo a memoria, igual que
`NativeBridge.java:5214-5235` y `:5237-5257`. Antes de la ronda el visor de
documentos existía y siempre enseñaba su aviso de error. Delante fue
`feed.channels`, que recorre la lista principal, toma veinticinco canales con tres
publicaciones cada uno y los junta de más nueva a más vieja con el texto recortado,
como `:4306-4339`; la tarjeta ya existía desde hace rondas y siempre enseñaba su
aviso de error. Delante fue el
mensaje propio que Telegram todavía no tiene por bueno (`message.retry` y
`message.unsent.delete`), y antes unirse a una comunidad y salir de ella
(`chat.join` y `chat.leave`), con el heredero leído antes de escribir.

Las fotos ya se proyectan como medios de la interfaz compartida: miniatura
incrustada, varios tamaños y URL de la web, no `appassets.androidplatform.net`.
`media.load` descarga la variante y una ruta autenticada sirve sus bytes.
También se muestran miniaturas de los avatares y se permite guardar las
imágenes desde el navegador. Cada sesión solo puede solicitar los ids de
archivo que recibió en sus propios datos; las rutas de TDLib no salen del
miniPC. Se excluyen fotos autodestructibles y efímeras.

El formato del texto lo traduce un solo archivo, `apps/api/src/telegram/web-text.ts`,
en sus dos direcciones. Hacia TDLib, `toTdText` acepta las trece clases que la pantalla
compone —las diez del puente (`NativeBridge.java:4615-4630`) más `preCode`,
`expandableBlockquote` y `mentionName`—, mide los offsets en UTF-16 sin partir pares
sustitutos y rechaza lo demás con su frase en español. Desde TDLib, `fromTdEntities`
proyecta las veinticuatro clases del esquema, con los mismos nombres de interfaz que
sale del puente (`NativeSnapshot.java:514-533`), y recibe el `formattedText` entero
porque la url pelada no lleva dirección: hay que cortarla del texto, como hace
`NativeSnapshot.java:523`. Lo que viaja a un borrador pasa además por `fromTdDraft`,
que deja solo las trece escribibles —Android recorta su borrador a los emojis
personalizados en `NativeSnapshot.java:66-75`, y aquí se conservan las marcas que el
compositor puede volver a enviar, para que un `#` detectado por Telegram no rompa el
siguiente `send.text`.

La cita del mensaje respondido tiene su espejo en `apps/api/src/telegram/web-quote.ts`.
Hacia Telegram, `toTdQuote` reproduce `ReplyQuote.of` (`ReplyQuote.java:23-31`): el brazo
`send.text` lee el original con `getMessage` —el puente usa su caché, `NativeBridge.java:751`—,
niega con las tres frases de `:17-19` si el trozo no es subcadena del texto en su posición UTF-16,
recorta las entidades a las siete clases que `allowed` (`:51-55`) admite en una cita y arma el
`inputTextQuote` con `rich_texts` vacío, igual que el `new TdApi.RichText[0]` de `:30`. En un chat
secreto la cita se tira: `TdSession.java:1130` la pone a `null` porque TDLib no la admite ahí, y el
brazo hace lo mismo tras leer el tipo del chat. Hacia la pantalla, `citation` proyecta la chapa
como `NativeSnapshot.java:229`: el texto del original recortado a 120, su autor a 80 (`:154-155`,
que es lo que llena los chips de filtro por autor), el `chatId` real del tema respondido —no el `0`
de `reply.chat_id` cuando Telegram no lo rellena— y el `replyQuote` con su posición y sus entidades.
La diferencia con Android está en la caché: el puente consulta a TDLib, que tiene todo lo bajado, y
la web solo sabe lo que ya proyectó en la ventana, así que un original fuera de ella sigue diciendo
«Respuesta a otro mensaje».

La agenda entra por un archivo, porque un navegador no tiene libreta del sistema: `navigator.contacts`
no existe en Safari, ni en Firefox, ni en el Chrome de escritorio. Lo que Android lee del
`ContentResolver` (`ContactSync.read:50-70`) aquí lo exporta la persona desde Google Contacts, Apple u Outlook y lo
abre `apps/mobile-ui/src/web-phonebook.ts`: el desplegado de RFC 6350 —las líneas continuadas van
pegadas a la anterior—, el `FN` y cada `TEL` con sus parámetros antes del primer dos puntos bastan para sacar nombre y teléfono de cada ficha. El
criterio de qué ficha vale no se inventa en el navegador: `apps/api/src/telegram/web-contacts.ts` vuelve a aplicar las
cuatro condiciones de `ContactSync.normalize:72-76`, el corte del nombre de `:62-65`, el dedupe por número de `:60` y
el techo de `MAX_CONTACTS:25`, porque lo que sube un visitante no se puede fiar de que su aparato respete los techos. El
brazo (`web-operations.ts:2560-2564`) responde `{selected, matched}` —las dos claves de `showPhonebookSelection:1829`,
con `matched` contando solo identificadores mayores que cero—, y la hoja la llama el componente directamente
(`App.tsx:408`), no como verbo del puerto: el cribado de paridad rechaza cualquier nombre que `BridgePolicy.java` no
declare, y la agenda del teléfono no es un método de TDLib.

Lo que en Android es una `Activity` no se finge en la web: se adapta o se quita. `app.background` (`NativeBridge.java:525`,
`moveTaskToBack`) no puede minimizar una pestaña, así que `web-browser.ts:48-54` sale de la app —para atrás si la persona
llegó desde otra página, al sitio público si `/app` fue lo primero que cargó—; «Llamar» necesita el `CallActivity` de
`:4167` y desaparece con `!web` en `App.tsx:1270`; `native.assistant` se oculta en `Panels.tsx:5`; las cuentas múltiples
siguen detrás de `!hostOnly`. Y el aviso de versión de Google Play, que es el caso que no resuelve el puente: el puerto
web se instala como `window.WRGramNative`, así que `native` vale `true` también en la pestaña y lo que corta el aviso es
la plataforma (`App.tsx:173` y `App.tsx:1256`), porque `state.update` lo escribe Android y el gateway no lo emite. Once
frases que decían «Android», «Google Play», «este dispositivo» o «la agenda de tu teléfono» pasaron a nombrar el
navegador o el servidor de WRGram donde la web no puede prometer lo que el aparato guarda.

No equivale aún a todas las integraciones Android. El estado, pruebas y
lista de bloques pendientes están en el
[plan de paridad](superpowers/plans/2026-11-25-web-parity.md).
 El estado, pruebas y
lista de bloques pendientes están en el
[plan de paridad](superpowers/plans/2026-11-25-web-parity.md).
