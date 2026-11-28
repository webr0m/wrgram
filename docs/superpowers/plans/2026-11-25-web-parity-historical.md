# Histórico de paridad web/Android — punto de reanudación para otra IA

Medido el 25-11-2026. Este documento resume el estado del trabajo de paridad
web/Android realizado hasta ahora, para que otra IA pueda continuar sin perder
contexto.

## Estado actual

- **Métodos RPC web implementados: 198** (de los 325 invocados por la interfaz).
- **Pendientes: ~127** integraciones literales.
- **Pruebas: 2.942 pasando** en 183 archivos.
- **Build público validado** sin credenciales locales ni endpoint de Telegram.
- **Desplegado en producción**: miniPC (API) + Worker (Cloudflare), health reporta 198 métodos.
- **Sin commit nuevo** de esta ampliación; el árbol tiene cambios sin commitear.

## Arquitectura

- `apps/api/src/telegram/web-operations.ts`: dispatcher cerrado de operaciones TDLib.
  Cada método tiene un `case` que valida parámetros y llama a `invoke()` con
  funciones TDLib reales. No se expone RPC arbitrario.
- `apps/api/src/telegram/rpc.ts`: lista `WEB_METHODS` (198 nombres) y dispatch
  hacia `session.webOperation()`. El checker valida que cada nombre tenga su brazo.
- `apps/api/src/telegram/tdlib.ts`: sesión TDLib, proyección de chats/mensajes,
  media, historial, eventos.
- `apps/api/src/telegram/web-images.ts`: almacén privado de imágenes por sesión
  (4 descargas concurrentes, 8 MB, confinamiento a `files/`, sin SVG/HTML).
- `apps/api/src/telegram/web-store.ts`: snapshot de estado para el navegador.
- `apps/api/src/telegram/routes.ts`: RPC endpoint + ruta autenticada de media.
- `packages/telegram/src/web-state.ts`: proyección compartida de estado.
- `packages/telegram/src/web-media.ts`: DTOs de fotos/minithumbnails/variantes.
- `apps/mobile-ui/src/httpPort.ts`: puente HTTP/SSE para web.
- `apps/mobile-ui/src/web-browser.ts`: funciones propias del navegador
  (link.open, clipboard.copy, media.export).
- `apps/edge/src/index.ts`: Worker que proxea al miniPC y sirve assets.
- `scripts/check-web-parity.mjs`: inventario y validación de tipos TDLib.

## Métodos implementados (198)

Los 11 iniciales + 187 integraciones. Incluyen: chats, mensajes, búsquedas,
borradores, perfiles, contactos, sesiones, traducción, temporizadores de
autodestrucción, fotos/avatares, miniaturas, carga de imágenes, enlaces,
portapapeles, guardar imágenes, password, programados, notas, privacidad,
almacenamiento, emojis/stickers, proxy, fondos, historial, folderTags, enlaces
de Telegram, nivel de boost, importar contactos, foros, votantes de encuestas,
premium, interacciones de historias, ubicación de negocio, historias
(abrir/borrar/cerrar/reaccionar/álbumes), grupos (create, createSuper, members,
members.page, member.add/ban/promote/demote/unban, permissions get/set, events,
add.info, stats), negocio (links, bot, greeting, away, hours, start), etc.

## Métodos pendientes (~144)

Ver lista completa con `node scripts/check-web-parity.mjs --json`.

Áreas principales pendientes:
- Grupos/foros (parcialmente): bot management, transferencia, boost, etc.
- Bots: button, commands, delete, edit, father, forget, inline, menu, pin,
  posts, publish, save, status, unpin
- Encuestas: answer (parcial), send, stop, voters (parcial)
- Checklists: add, edit, send, toggle
- Historias: close, delete, edit.caption, open, profile.toggle, react, reactions,
  álbumes (parcial), interacciones
- Negocio: away, bot, greeting, hours, links, quick, start, location (parcial)
- Pagos/Stars/regalos: cancel, confirm, prepare, ads.url, options, revenue,
  subscriptions, transactions, withdraw, canSend, catalog, options, received,
  send, upgrade.preview, pin
- Premium: features, gift.apply/check/options, limit, state, stickers
- Llamadas/voz: open, list, cancel, finish, start
- Adjuntos: album, discard, photo, pick, recents.close, videoNote, videoNote.record
- Envío de archivos: album, attachment, catalog, paidMedia
- Compartir: contact, import, location
- Cuentas: phone (change/check/resend), photo (delete/pick), accounts
  (add/remove/switch), apps.profile
- Autenticación: recover (request/reset), register, resend, qr
- Contactos: sync.now, sync.set
- Guardados: tag.label, tags, topics.pin
- Filtros de búsqueda: delete, list, save
- Carpetas: delete, get, join, link, links.list, list, save
- Mensajes: edit.media, react.paid, transcribe, transcribe.rate, album
- Actualizaciones: check, complete, open, start
- Apariencia: systemPalette
- App: background
- Plugins: permission
- Descargas: pause, presets, queue, rules, rules.set
- Patrocinados: open, retry, view
- Acceso: countries, declare, privacy, terms
- Perfil relacionado
- Otros: error.clear, retry, media.play, media.retry, authenticate.qr,
  native.settings, native.assistant, chat.photo, chat.bot, chat.safety

## Cómo continuar

1. Leer `web-operations.ts` para entender el patrón de dispatch.
2. Para cada método nuevo:
   a. Añadir `case 'method.name'` en `web-operations.ts` con validación y
      llamada a `invoke()` con la función TDLib correcta.
   b. Añadir el nombre a `WEB_METHODS` en `rpc.ts`.
   c. Añadir `case 'method.name': return session.webOperation(...)` en `rpc.ts`.
   d. Actualizar conteos en `rpc.test.ts`, `edge/src/index.ts`,
      `edge/src/index.test.ts`, `.tools/tg-public-smoke.mjs`.
   e. Ejecutar `pnpm check` (tipos + pruebas + build + parity).
   f. Sincronizar a miniPC: crear tar.gz de `apps/api/src` y `packages/telegram/src`,
      scp, extraer, reiniciar API (matar proceso node del puerto 8788).
   g. Desplegar Worker: `node node_modules/wrangler/bin/wrangler.js deploy`.
   h. Verificar: `node .tools/tg-minipc-code-check.mjs`,
      `node .tools/tg-production-check.mjs`, `node .tools/tg-public-smoke.mjs`.
3. El checker `scripts/check-web-parity.mjs` valida que cada método en WEB_METHODS
   tenga un brazo en web-operations.ts que llame a `invoke()`. También valida
   nombres de tipos y campos contra las definiciones TDLib instaladas.
4. No exponer RPC arbitrario ni devolver éxito simulado.

## Infraestructura de producción

- MiniPC: API en 127.0.0.1:8788, tarea programada `wrgram-web-api`.
- Túnel: tg-wrgram.webrom.cc → 127.0.0.1:8788.
- Worker: wrgram.webrom.cc, 198 métodos RPC.
- Access: Service Auth con token de máquina.
- Secretos: TG_TUNNEL_URL, CF_ACCESS_CLIENT_ID, CF_ACCESS_CLIENT_SECRET.
- Clave TDLib: WRGRAM_TELEGRAM_DB_KEY (no copiar al repo).
- Persistencia: WRGRAM_TELEGRAM_PERSIST=1.

## Archivos clave

- `apps/api/src/telegram/web-operations.ts` — dispatcher (198 casos)
- `apps/api/src/telegram/rpc.ts` — lista WEB_METHODS + dispatch
- `apps/api/src/telegram/tdlib.ts` — sesión TDLib
- `apps/api/src/telegram/web-images.ts` — almacén de imágenes
- `apps/api/src/telegram/web-store.ts` — snapshot de estado
- `apps/api/src/telegram/routes.ts` — RPC + media endpoint
- `packages/telegram/src/web-state.ts` — proyección compartida
- `packages/telegram/src/web-media.ts` — DTOs de fotos
- `apps/mobile-ui/src/httpPort.ts` — puente HTTP/SSE
- `apps/mobile-ui/src/web-browser.ts` — funciones del navegador
- `apps/mobile-ui/src/MediaView.tsx` — renderizado de media
- `apps/edge/src/index.ts` — Worker
- `scripts/check-web-parity.mjs` — checker de paridad
- `docs/superpowers/plans/2026-11-25-web-parity.md` — plan original

## Notas importantes

- El árbol tiene cambios sin commitear. No hacer commit sin autorización.
- No se han probado escrituras con cuenta real sin autorización.
- Las miniaturas usan renderizado normal del navegador (sin filtros).
- El checker valida tipos TDLib contra las definiciones instaladas.
- `.tools/pnpm.cmd` requiere `.tools` en PATH para scripts anidados.
- El miniPC se actualiza via scp + tar + restart del proceso node.
