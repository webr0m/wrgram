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

Cada sesión crea su propio cliente TDLib, su propia base de datos y su propia carpeta de archivos. TDLib usa una clave de cifrado de 32 bytes; con la persistencia apagada es aleatoria y solo vive en la memoria del proceso, y con ella encendida se deriva del secreto de entorno (`tdlib.ts:385`).

## El puente del navegador (`/app/`)

`/app/` sirve el bundle de `apps/mobile-ui` —la interfaz que ya consumen Android y Windows—, no una segunda implementación. `apps/web/vite.config.ts:24` lo copia a `dist/app` al cerrar el build, y el bundle se compila con `base: './'` (`apps/mobile-ui/vite.config.ts:10`) para funcionar bajo cualquier prefijo.

El puente se instala antes de la primera sentencia: `main.tsx:1` importa `web-boot` el primero porque el puente engancha `onmessage` y dispara su `state` durante la evaluación del módulo (`web-boot.ts:12`).

Qué hace cada mensaje, medido sobre `httpPort.ts`:

1. `connect` (`httpPort.ts:57`) y `logout` (`httpPort.ts:66`) son **rutas**, no verbos del rpc: abren y cierran la cookie de sesión antes de que el rpc la exija.
2. Todo lo demás viaja por `POST /v1/telegram/rpc` (`routes.ts:283`) con el `id`, el `method` y los `params` tal cual, y la respuesta se entrega al puente sin tocarla. Un método que el gateway no tiene se devuelve con `name: 'metodo_no_implementado'`, no con un silencio.
3. `state` (`httpPort.ts:76`) sondea primero `GET /v1/telegram/session`, una vez por arranque: `/session` está limitado por dirección y el puente pregunta en cada reintento.

**El stream de avisos vive con la sesión, no con la página.** `GET /v1/telegram/updates` (`routes.ts:300`) exige la cookie, y un `EventSource` que el servidor rechaza con 401 el navegador lo da por muerto para toda la vida de la página: abrirlo en el arranque dejaba al cliente sin otro canal que el primer frame de `connect`. Por eso solo se crea cuando hay sesión —en `connect` (`httpPort.ts:61`) y en una recarga con sesión viva (`httpPort.ts:80`)— y se cierra con `logout` (`httpPort.ts:69`) y con `close()` (`httpPort.ts:87`).

**El único portador del avance de autenticación es el frame `auth` del SSE.** El cliente TDLib nace con el paso `starting` (`tdlib.ts:365`) y avanza solo cuando Telegram responde; ese avance sale al exterior como `{ type: 'auth' }` (`tdlib.ts:611`). El puente lo traduce a `{ event: 'state', state: { auth: paso } }` (`httpPort.ts:115`) y la pantalla lo pinta sin una segunda regla, porque el paso viaja tal cual desde el `WebState`. Sin ese frame la interfaz se queda en «Preparando conexión segura…» para siempre, con o sin credenciales.

Los avisos de conexión del SSE (`{ type: 'connection' }`) **no** se mapean al estado: el proyector decide `online` por su cuenta y inventar aquí una segunda regla sería peor que dejar la suya.

## Flujo

El puente de `/app/` sólo llama a cuatro rutas: `POST /v1/telegram/session` (`httpPort.ts:27`), `POST /v1/telegram/session/logout` (`httpPort.ts:28`), `POST /v1/telegram/rpc` (`httpPort.ts:39`) y `GET /v1/telegram/updates` (`httpPort.ts:40`). Las rutas de teléfono, código, contraseña, chats y lectura las usa el andamio de `apps/web` (`tdlibApi.ts:75`); son el mismo gateway y la misma sesión TDLib, sólo que por otro verbo.

1. `POST /v1/telegram/session` crea una sesión y una cookie `HttpOnly`, `SameSite=Strict` (y `Secure` en producción). `/app/` la pide con `connect` y la reutiliza en cada recarga.
2. `POST /v1/telegram/login/phone` envía el número a TDLib. Nuestro código no lo guarda en el estado de la sesión ni lo registra; TDLib lo conserva dentro de su base cifrada mientras la sesión exista. `/app/` lo manda por el verbo `authenticate` del rpc (`rpc.ts:13`).
3. `POST /v1/telegram/login/code` verifica el código y, si hace falta, pasa a contraseña 2FA.
4. `POST /v1/telegram/login/password` completa la verificación en dos pasos.
5. `GET /v1/telegram/chats` y `GET /v1/telegram/chats/:id/messages` devuelven páginas del contrato `LiveChat`/`LiveMessage`.
6. `POST /v1/telegram/chats/:id/messages` envía texto solo si la conversación lo permite.
7. `POST /v1/telegram/chats/:id/read` y `/typing` confirman lectura y estado de escritura.
8. `GET /v1/telegram/updates` mantiene un flujo SSE con mensajes nuevos, ediciones, borrados, lecturas y estado de conexión.
9. `POST /v1/telegram/session/logout` cierra TDLib, intenta revocar la autorización en Telegram, destruye la base y borra la carpeta.

En `/app/` los pasos 5 a 7 viajan como `chats.list`, `chats.more`, `chat.open`, `history.older`, `history.refresh`, `chat.read`, `send.text` y `typing`, y la respuesta la proyecta `web-state.ts:47` antes de llegar a la interfaz.

## Seguridad aplicada

- `api_hash` solo en el proceso del servidor. La web nunca lo recibe ni lo solicita.
- Token de sesión de 32 bytes; el servidor guarda únicamente su hash SHA-256.
- Cookie `HttpOnly`, `SameSite=Strict`, `Path=/`; `Secure` obligatorio con HTTPS.
- Las escrituras exigen la cabecera `X-WRGram-Client: web` y un `Origin` del mismo host. Sin CORS.
- Base TDLib cifrada. Con la persistencia apagada la clave es aleatoria por sesión y solo vive en la memoria del proceso; con ella encendida se deriva del secreto de entorno y tampoco se escribe en disco (`tdlib.ts:385`).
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
```

`WRGRAM_TELEGRAM_DB_KEY` es lo que hace que la persistencia signifique algo: la clave de cifrado de la base se deriva con HMAC-SHA256 de ese secreto y el hash de la cookie (`tdlib.ts:386`), así que la misma cookie sobrevive a un reinicio del proceso (`sessions.ts:138`) y una cookie robada sin el secreto no abre nada. El token de sesión viaja en la cookie; el servidor guarda solo su SHA-256 (`sessions.ts:13`). Si el secreto cambia, las bases anteriores se tiran: TDLib rechaza la clave derivada y `tdlib.ts:643` lo convierte en paso `unsupported`, `sessions.ts:155` purga la carpeta y el navegador vuelve a pedir el teléfono.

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
| GET | `/v1/telegram/session` | ambos (`httpPort.ts:90`) | Estado de la sesión y paso de autenticación. |
| POST | `/v1/telegram/session` | ambos (`httpPort.ts:58`) | Crea la sesión y la cookie. |
| POST | `/v1/telegram/session/logout` | ambos (`httpPort.ts:67`) | Revoca y destruye la sesión. |
| POST | `/v1/telegram/rpc` | `/app/` (`httpPort.ts:94`) | Único verbo del cliente web: `id`, `method` y `params` hacia el puente. |
| POST | `/v1/telegram/login/phone` | andamio (`tdlibApi.ts:75`) | Envía el número. |
| POST | `/v1/telegram/login/code` | andamio (`tdlibApi.ts:79`) | Verifica el código. |
| POST | `/v1/telegram/login/password` | andamio (`tdlibApi.ts:83`) | Verifica la contraseña 2FA. |
| GET | `/v1/telegram/chats?cursor=` | andamio (`tdlibApi.ts:190`) | Página de conversaciones. |
| GET | `/v1/telegram/chats/:chatId/messages?cursor=` | andamio (`tdlibApi.ts:195`) | Página de historial. |
| POST | `/v1/telegram/chats/:chatId/messages` | andamio (`tdlibApi.ts:200`) | Envía texto. |
| POST | `/v1/telegram/chats/:chatId/read` | andamio (`tdlibApi.ts:208`) | Marca lectura hasta `maxId`. |
| POST | `/v1/telegram/chats/:chatId/typing` | andamio (`tdlibApi.ts:215`) | Envía o cancela escritura. |
| GET | `/v1/telegram/updates` | `/app/` + andamio (`httpPort.ts:111`) | SSE de actualizaciones. |

## Límites de esta etapa

- Solo texto saliente. Fotos, vídeos, documentos, stickers, encuestas, ubicaciones, contactos y botones se muestran como marcador y no se descargan.
- Canales de solo lectura. Foros y conversaciones especiales no permiten enviar.
- No hay chats secretos, llamadas, historias, edición avanzada de álbumes ni Mini Apps.
- No se admite registro nuevo, verificación por correo ni confirmación por QR; se muestra un rechazo claro.
- La lista usa la lista principal de TDLib; los chats archivados pueden no aparecer y la paginación se detiene en 500 conversaciones por sesión.
- La sesión solo sobrevive a un reinicio del servidor si se activan las dos banderas juntas (`WRGRAM_TELEGRAM_PERSIST=1` + `WRGRAM_TELEGRAM_DB_KEY`); sin ellas `sessions.ts:70` borra las bases al arrancar porque su clave ya no existe y hay que volver a iniciar sesión. Con ellas encendidas, `sessions.ts:138-158` reabre la base de la cookie y el navegador no vuelve al teléfono.
- Con las dos banderas encendidas, un proceso **matado de golpe** (reinicio, caída, servicio parado a la brava) deja en `WRGRAM_TELEGRAM_DATA_DIR/sessions` las bases de las sesiones que no alcanzaron a cerrarse: `sessions.ts:70-73` solo limpia cuando `persist` está apagado y `sessions.ts:186-188` solo tira la base de una sesión no autorizada. Nadie reclaima esas carpetas si la cookie se perdió, y la autorización sigue viva en **Dispositivos** de Telegram hasta que se revoque a mano. Medido el 24-11-2026 en el miniPC: dos carpetas huérfanas de mis sondas con la cookie mal enviada; se borraron tras comprobar que ninguna llegó a autenticarse.
- El servidor puede leer los mensajes mientras la sesión está activa. Es un cambio de modelo respecto al modo local del navegador y exige actualizar la política de privacidad y la declaración de datos si se publica.

### Lo que el corte 1 aún no trae en `/app/`

- `chats.search` filtra las filas ya cargadas (`tdlib.ts:456-459`); no pregunta a Telegram, así que un chat aún no paginado no aparece.
- El «escribiendo…» remoto está siempre vacío: el setter del store (`web-store.ts:32`) no tiene quien lo llame, porque nadie escucha `updateUserTyping`.
- Sin carpetas: `folders` llega vacío (`web-state.ts:60`) y la lista solo distingue principal y archivo (`web-store.ts:102-106`).
- `sending` y `uncertain` van fijados a `false` (`web-state.ts:58`) y `chatsBusy` también (`web-store.ts:126`): la interfaz no muestra el estado de un envío en curso ni el de la lista de chats.
- `history.latest` es `true` por construcción (`web-state.ts:61`): no existe el aviso de «hay mensajes más nuevos» mientras se está leyendo hacia atrás.
- La pantalla de acceso no ofrece «Reenviar código» ni inicio por QR en la web; los dos controles están excluidos por bandera (`App.tsx:1584`), y el rpc no tiene verbo para ellos.
- La pantalla de acceso distingue web y nativo: en web explica que la sesión cifrada vive en el servidor y que este se conecta a Telegram por el usuario (`App.tsx:1584`); el panel de información también avisa de que el servidor procesa el historial (`App.tsx:1273`).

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
