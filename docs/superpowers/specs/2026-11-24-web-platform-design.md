# Plataforma web de WRGram: de demo a cliente real

**Fecha:** 2026-11-24 · **Estado:** diseño aprobado en conversación, pendiente de plan de implementación · **Alcance:** cliente personal del propietario.

## 1. Objetivo y no-objetivo

**Objetivo.** Que `https://wrgram.webrom.cc/app/` deje de ser la demo de datos sintéticos y sea el cliente real de Telegram del propietario: sesión propia, lista de chats real, historial real y envío real, con la misma interfaz React que ya usan Android y Windows.

**No es objetivo de este diseño.** Hacer de la web un producto público (registro abierto, multiusuario, términos, moderación), sustituir a Android/Windows, ni alcanzar los 404 métodos del registro nativo. La web persigue los **325** que la interfaz invoca (medida en el §2), en cortes, y lo no cableado se niega por su nombre.

## 2. Estado medido de partida (este árbol, 24/11/2026)

| Hecho | Medida |
| --- | --- |
| Rutas REST del gateway TDLib web | **13** en `apps/api/src/telegram/routes.ts` |
| Verbos reales de `TdlibSession` | **8**: `getChats` · `getMessages` · `sendMessage` · `markRead` · `setTyping` · `loginPhone` · `loginCode` · `loginPassword` |
| Métodos del puente que invoca `apps/mobile-ui` | **325** nombres distintos (sondea `.tools/web-superficie.mjs` sobre 130 ficheros sin pruebas; 467 llamadas en tres formas: `run` 369, `request` 97, `sendRequest` 1). La cifra de 77 que llevaba este documento era el recuento de `request` únicamente: el puente real se dispara con `run` |
| Métodos declarados en `BridgePolicy.METHODS` | **404** |
| Invocados por la UI y no declarados | **0** |
| Push en vivo del gateway | existe: `GET /v1/telegram/updates` es SSE con `keep-alive` a 15 s y tope de 4 streams por sesión |
| Endpoint de medios | **no existe** (cero coincidencias de `/media` en `routes.ts`) |
| Configuración de túnel en el repo | **cero** coincidencias de `cloudflared` / token de túnel |
| Qué sirve hoy `/app/` | asset estático del Worker, `CF-Cache-Status: HIT`, y `/api/health` responde `"telegram":"demo"` |
| Veta de publicación | `scripts/check-public-build.mjs` aborta si un artefacto contiene `/__wrgram/telegram/config` o los valores de las credenciales locales |

## 3. Topología

El hostname `wrgram.webrom.cc` es **custom domain del Worker**, o sea el Worker es el origen del hostname completo. Un túnel solo enruta por hostname que él posee (su registro DNS es un CNAME `<uuid>.cfargotunnel.com`), y ese CNAME choca con el que ya creó el custom domain. Por eso el enrutado por ruta del túnel sobre el dominio principal no está disponible, y mover el dominio entero al túnel haría que la landing, la ficha pública y **el archivo de política que el proceso de release re-ancla y vuelve a leer del dominio** dependieran de que el miniPC esté encendido. Se descarta.

```
navegador ──▶ wrgram.webrom.cc  (Worker: landing, cliente real, /api/*, proxy)
                    │
                    └── fetch ──▶ tg-wrgram.webrom.cc  (túnel Cloudflare, sin enlaces públicos)
                                        │
                                        └── http://127.0.0.1:8788  (apps/api + TDLib en el miniPC)
```

Piezas nuevas:

1. **Túnel** en el miniPC con hostname propio `tg-wrgram.webrom.cc`, aprobado por el propietario el 25-11-2026. Sustituye al nombre inicial `tg.wrgram.webrom.cc`, de segundo nivel respecto a `webrom.cc` y no cubierto por Universal SSL de esa zona. El nuevo nombre funciona con TLS validado, sin comprar certificados. `cloudflared` instalado como servicio, con ingress que solo acepta el hostname aprobado y el catch-all `http_status:404`.
2. **Proxy en el Worker**: `run_worker_first` pasa de `["/api/*"]` a incluir `/v1/telegram/*` y `/media/*`, y en `apps/edge/src/index.ts` —hoy la línea 115 corta todo lo que no empieza por `/api/` contra `env.ASSETS`— se añade una rama que reescribe el path al hostname del túnel, añade la credencial de Access y devuelve la respuesta **sin bufferizar** (el SSE y el Range de medios tienen que pasar tal cual).
3. **El `/app/` servido deja de ser la demo**. La interfaz autoritativa es `apps/mobile-ui`; la demo se movería a `/demo/` o desaparecería. Consecuencia pública asumida: quien entre en esa URL ve una pantalla de login real en lugar de datos sintéticos.

`tg.` no se enlaza desde ninguna página ni se anuncia. Si alguien lo alcanza sin credencial, Access lo rechaza antes de tocar TDLib.

## 4. Transporte: una envolvente RPC, no 325 endpoints

`apps/mobile-ui/src/bridge.ts` solo conoce un puerto `postMessage`. Se añade `httpPort.ts` que implementa el mismo contrato `NativePort` sobre `fetch` y se instala como `window.WRGramNative` cuando la página corre en el navegador:

- **Salida:** `POST /v1/telegram/rpc` con el sobre `{id, method, params}` que ya produce `sendRequest`.
- **Entrada:** `{id, result}` o `{id, error}`, con `error.name = 'metodo_no_implementado'` cuando el método no está cableado.
- **Timeouts:** se reutiliza `requestTimeoutMs` sin duplicar la tabla.
- **Push:** `EventSource` sobre `GET /v1/telegram/updates`, que entra por el handler de entrada del puente: `bridge.ts:116` solo acepta el sobre `{event:'state', state}` con `state` objeto. Es mismo origen (`/api/v1/telegram/updates` a través del proxy del Worker), así que la cookie de sesión viaja sin necesidad de `withCredentials`; `EventSource` no puede poner cabeceras propias, y por eso la credencial `x-wrgram-client: web` la añade el Worker, no el navegador.

**Lo que este punto del diseño decía mal.** La traducción no es por evento. La interfaz no pinta nada desde una lista de updates: lee la pantalla del **snapshot** —los campos `chats`, `messages`, `active`, `history`, `folders` y `typing` del `State` que declara `apps/mobile-ui/src/contract.ts`— y el host de referencia es el proyector de Android, `NativeSnapshot.java` (553 líneas), que reconstruye esos campos en cada empujón. Por tanto el gateway no puede reenviar los updates de TDLib: necesita un store que mantenga la lista de chats, el chat activo y el historial ya cargado, y que emita el `State` proyectado cada vez que algo cambia. Dos consecuencias abaratan esto: `applyNativeState` (`bridge.ts:83-97`) hace merge, así que un snapshot parcial es válido; y `refreshInitialState` (`bridge.ts:99-109`) exige `access.checked === true`, así que el primer empujón tiene que traer la comprobación de acceso hecha. El diseño nuevo son esos dos ficheros (`webState.ts` puro + el store de la sesión), no un parser de updates.

En el servidor, `POST /v1/telegram/rpc` despacha contra una allowlist y **rechaza por nombre** lo que no esté cableado, igual que hace el host de Windows. Nadie más toca la UI: las ~40 rondas de pantallas ya hablan ese idioma.

**Excepción medida a la negativa.** Rechazar no es inocente: `run` (`App.tsx:228`) captura toda promesa rechazada y la pasa a `report` (`App.tsx:175`), que pinta el mensaje en un toast. Siete nombres los dispara la interfaz en cuanto existe un host, sin preguntar la plataforma y sin que el usuario los pida —cuatro de ellos, del tirón, al abrir Ajustes (`SettingsPage.tsx:169`)— y son el almacén de preferencias del sistema Android, donde la web no tiene nada que leer: `accounts.list`, `composer.focus`, `contacts.sync.status`, `downloads.status`, `inbox.tabs`, `inbox.tabs.set`, `notifications.status`. Esos se responden con `null` antes del despachador, que es lo que tragan las guardas que la propia interfaz ya tiene, y sus pantallas se quitan del menú web en lugar de fingirse. La negativa por nombre se reserva para lo que sí pide el usuario y aún no tiene corte.

## 5. Cortes de superficie

Los 325 métodos se entregan en cortes medibles. **Corte 1 — flujo de texto completo**: arrancar, comprobar acceso, pedir teléfono, código, 2FA, lista de chats, abrir un chat con paginación, enviar texto, recibir actualizaciones en vivo, marcar leído y typing. Cubre los 8 verbos que ya existen más lo que falte para que la envolvente los alcance; su equivalente en la UI son `chats.list`, `thread.load`, `send.text`, `chats.search`, `access.*` y `appearance`. `inbox.tabs` no está en el corte: es de los siete del párrafo anterior y se resuelve con `null`. El corte 1 añade además lo que el §7 pide —persistencia opt-in— y lo que el §4 exige —el proyector de estado—, que son el grueso del trabajo; las 13 rutas REST existentes las consume el andamio de `apps/web`, no la interfaz —cero coincidencias de `v1/telegram` en `apps/mobile-ui/src`—, así que el corte 1 no es un cambio de nombre de las rutas: son brazos nuevos sobre los mismos verbos.

**Corte 2 — búsqueda y borradores**: `messages.search` y sus `.more`, `draft.set`, `chat.pinned`, `saved.*`. **Corte 3 — adjuntos de salida**: `attachment.*` (necesita subida multipart y el endpoint `/media`). **Corte 4 — medios de entrada**: `media.load`, `media.play`, `media.export` con `downloadFile` + streaming con `Range`. Lo que queda fuera de los cuatro cortes —`gifts.*` (7), `premium.*` (7), `stars.*` (6), `chat.boost.*` (6), `emojiStatus.*`, `stickers.*`, `groups.stats`, `history.byDate`— se niega por su nombre hasta su corte.

## 6. Autenticación y modelo de amenaza

- **Delante del túnel:** aplicación de Cloudflare Access sobre `tg-wrgram.webrom.cc` con **service token**; el secreto vive solo en los secretos del Worker y en el archivo privado de provisión, nunca en Git. El miniPC no abre puertos: la conexión es saliente.
- **Sesión:** la cookie la emite el gateway con `HttpOnly` + `Secure` + `SameSite=Strict`, dominio de primera vuelta `wrgram.webrom.cc` (el navegador nunca ve `tg.`). Se mantienen los checks actuales del gateway: mismo origen, cookie de sesión y la cabecera `x-wrgram-client: web`, que el Worker añade al reenviar.
- **Riesgo que esto abre y cómo se cierra:** hoy `/app/` es inofensivo para cualquier visitante; con cliente real, una página pública que cargue tu sesión es un vector. Mitigación: el gateway solo acepta sesiones para una allowlist de identidades del propietario, y el proxy del Worker no reenvía `/v1/telegram/*` si no trae la credencial de Access. El bloqueo por pantalla no es la defensa, es la UX.
- **`/api/health`** dejará de responder `"telegram":"demo"`; pasa a decir `rpc` con el número de métodos cableados, para que el humo sea comprobable desde fuera.

## 7. Persistencia y medios

`TdlibSession` crea `<dataDir>/sessions` con modo `0700`, pero **lo borra**: `cleanupDirectory()` hace `rm -rf` del directorio de la sesión al hacer `dispose()` y `TelegramSessionManager` elimina el árbol `sessions` al iniciar. Eso, y no la ruta del miniPC, es lo que hoy obliga a re-iniciar sesión en cada reinicio; por tanto la persistencia es **un cambio de código dentro del corte 1**, no un detalle de despliegue: hay que decidir qué sobrevive (la base de TDLib sí, el registro en memoria no) y respaldar esa decisión con una prueba que hoy falla. Añadido: el registro de sesiones vive en memoria, así que el diseño asume **una sola instancia** del gateway en el miniPC.

Los medios no entran en el corte 1 porque no hay endpoint —cero coincidencias de `/media` en todo `apps/api`—. El corte 4 añade `GET /media/:id` (con `Range` para vídeo/audio) y la subida, y exige revisar `scripts/check-public-build.mjs`: hoy la veta aborta si un artefacto contiene `/__wrgram/telegram/config`, así que hay que comprobar que el bundle del cliente real no arrastra endpoints ni credenciales locales.

## 8. Pruebas y compuertas

Cada pieza con TDD, roja antes que verde, y evidencia en `.tools/logs/`:

1. **Contrato:** `httpPort.test.ts` — el sobre que sale es el mismo que hoy sale por `postMessage`; un `error` del servidor rechaza con su mensaje; la traducción de `updates` alimenta `acceptState`; un método no cableado se niega **por su nombre**, no con un timeout.
2. **Dispatcher:** `rpc.test.ts` sobre el gateway con un `TdlibSession` de prueba — allowlist, rechazo nominal, ausencia de brazo muerto.
3. **Criba nueva `web-rpc`**, al estilo de la regla que ya existe para Android/Windows: si un método está en la allowlist del Node sin brazo, o tiene brazo sin estar en la allowlist, o alguna de las dos listas nombra algo que `BridgePolicy.METHODS` no declara, o las dos listas se solapan, el build falla. La segunda cifra, informativa y solo decreciente, es la de los **325** invocados por la UI menos los servidos menos los `null` del host: lo que todavía no tiene corte.
4. **Mutación:** se rompe a propósito el allowlist y la traducción de estado, y se exige que la criba y la prueba correspondiente se pongan rojas; la restauración se verifica igual que el contrato `-4094` de las otras cribas.
5. **Punto fijo:** las cifras de este documento y de `docs/web-tdlib.md` se miden **después** de escribir la prosa, y se re-corren las doce cribas y el subconjunto de documentos.
6. **Humo:** se prueba en el navegador con la cuenta del propietario y sin escribir en Telegram salvo autorización explícita, igual que en las rondas de Android.

## 9. Orden de entrega y reparto

1. Spec aprobado → plan de implementación.
2. `httpPort` + `POST /v1/telegram/rpc` + proyector + cribas, con la UI tocada solo en dos puntos que la medición obliga: el orden del arranque (`httpPort` se instala antes de leer `window.WRGramNative`, porque `bridge.ts:9` evalúa `native` al cargar el módulo) y el alcance de las siete pantallas de Ajustes que preguntan al host de Android. Verificable en local con `apps/api` corriendo contra TDLib en esta máquina.
3. Worker proxy + `run_worker_first` + `/api/health` + veta de publicación.
4. **Bloque del propietario:** instalar `cloudflared` en el miniPC, `tunnel login`, crear el túnel, la app de Access y el service token; se le entrega un flujo de una pasada en PowerShell con los comandos y el fichero de ingress, y él ejecuta lo que toca credenciales.
5. Anclaje del `dataDir` y humo con cuenta real. Corte 2 en adelante, una ronda por corte.

Nada de esto se despliega sin el visto del propietario: `pnpm deploy` toca el dominio público.

## 10. Qué verá el propietario al instalarlo

Login por teléfono con código y 2FA reales, su lista de chats real, historial paginado y envío de texto que llega a Telegram. Todo lo demás —fotos, vídeos, adjuntos, stickers, Stars, Premium, regalos, boosts, estadísticas— aparece como «no disponible en la web» por el nombre del método, hasta su corte. La demo actual se va de `/app/`.

## 11. Reversibilidad

El cambio son: un fichero `httpPort.ts` en la interfaz, un proyector puro `packages/telegram/src/web-state.ts`, el acumulador `apps/api/src/telegram/web-store.ts` que lo alimenta desde la sesión, la ruta `POST /v1/telegram/rpc`, una rama en el Worker, dos prefijos en `run_worker_first`, tres líneas de arranque en `main.tsx`, siete guardas en `SettingsPage.tsx`, un bundle distinto en `/app/` y un servicio en el miniPC. Volver a la demo es dejar de proxyar y servir el `app/index.html` anterior; el túnel se apaga sin tocar la landing ni la política.
