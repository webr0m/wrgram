/*
 * WRGram · el servicio que atiende los avisos y el compartir en el cliente web (rondas EH y EI).
 *
 * Vive en `public/` para que `pnpm build` lo deposite junto al bundle (`/app/sw.js`) y su alcance sea `/app/`, la
 * misma carpeta de la interfaz. Es el equivalente del `PushNotifications.update` de Android (`PushNotifications.java:39-52`): el sobre ya
 * viene cifrado y abierto por el navegador, y aquí solo se enseña. Lo que enseña son las dos frases fijas que manda el
 * gateway (`title` y `body`), el contador y el chat de destino —nunca el texto del mensaje—, que es lo mismo que
 * `PushNotifications.java:45` pone en el `Builder` con `VISIBILITY_SECRET`. La web no tiene un nivel de privacidad de
 * pantalla de bloqueo que elegir: la privacidad la da el sobre, que no trae texto.
 *
 * La segunda mitad del archivo es la bandeja del compartir (`manifest.webmanifest` → `share_target`): lo que en
 * Android hace `ShellActivity.java:204-262` copiando el `ACTION_SEND` a `share-inbox`, aquí lo hace este
 * servicio recibiendo el `POST` que el navegador arma con los archivos. Mismo orden, mismas normas: diez piezas como
 * mucho, texto recortado a 4096, nombre saneado y la bandeja caducada a la hora.
 *
 * Dos cosas que este archivo no hace: no guarda nada de la sesión (`self.registration` y la bandeja del compartir son
 * lo único que recuerda) y no habla con Telegram salvo por el rpc del propio gateway, con la cookie de la sesión,
 * cuando se pulsa «Marcar leído».
 */

const APP = new URL('./', self.location.href).href;
const RPC = '/api/v1/telegram/rpc';
const READ = 'read';
const OPEN = 'wrgram:chat';
const SHARE_ACTION = new URL('share-target', APP).href;
const SHARE_IN = 'wrgram:share-in';
const SHARE_TAKE = 'wrgram:share-take';
const SHARE_MAX = 10;
const SHARE_MAX_TEXT = 4096;
const SHARE_TTL = 3600000;
const SHARE_STORE = 'bandeja';

self.addEventListener('push', event => {
  let payload = null;
  try { payload = event.data ? event.data.json() : null; } catch { payload = null; }
  // Un sobre que no dice a qué chat va no tiene fila que poner ni que quitar: se suelta, como `:39` sin `manager`.
  if (!payload || !/^-?\d{1,20}$/.test(String(payload.chatId ?? ''))) return;
  event.waitUntil(payload.action === 'clear' ? borrar(fila(payload)) : mostrar(payload));
});

/** `PushNotifications.java:44`: una fila por chat, y el `tag` es lo que la hace reemplazable. */
function fila(payload) {
  return typeof payload.tag === 'string' && payload.tag ? payload.tag : `wrgram-chat-${payload.chatId}`;
}

/** `:39` el `cancel(tag)`: sin bulto que mostrar la fila se quita, no se deja mentiendo. */
async function borrar(tag) {
  const rows = await self.registration.getNotifications({ tag });
  for (const row of rows) row.close();
}

async function mostrar(payload) {
  const message = /^\d{1,20}$/.test(String(payload.message ?? '')) ? String(payload.message) : '';
  const actions = message ? [{ action: READ, title: 'Marcar leído' }] : [];
  await self.registration.showNotification(String(payload.title || 'WRGram'), {
    body: String(payload.body || 'Tienes mensajes nuevos en Telegram'),
    tag: fila(payload),
    // `:45` `setNumber(group.totalCount)`: el contador va escrito en el cuerpo, que es lo que la web puede mostrar.
    // El icono pequeño de `setSmallIcon` no se pone: el bundle no trae uno en su alcance y un `badge` roto se ignora.
    data: { chatId: String(payload.chatId), message, action: payload.action },
    // El canal mudo de `:45` (`notificationSoundId==0`) es exactamente esto: la fila aparece, pero no suena.
    silent: payload.silent !== false,
  });
}

self.addEventListener('notificationclick', event => {
  const data = event.notification?.data || {};
  event.notification.close();
  if (event.action === READ) { event.waitUntil(marcarLeido(data)); return; }
  // `NotificationOpenActivity`: el toque abre la conversación. Con una ventana abierta se le pasa el destino; sin
  // ninguna, se abre la interfaz, que es lo que el navegador permite y no finge un chat que no se ha podido cargar.
  event.waitUntil(abrir(data));
});

async function marcarLeido(data) {
  if (!/^-?\d{1,20}$/.test(String(data.chatId ?? ''))) return;
  const params = { chatId: String(data.chatId) };
  if (/^\d{1,20}$/.test(String(data.message ?? ''))) params.messageId = Number(data.message);
  try {
    await fetch(RPC, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'content-type': 'application/json', 'x-wrgram-client': 'web' },
      body: JSON.stringify({ id: `sw-read-${Date.now()}`, method: 'chat.read', params }),
    });
  } catch { /* Un aviso que no pudo marcar leído sigue siendo un aviso: la cuenta se refresca al abrir la app. */ }
}

async function abrir(data) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const target = windows.find(client => String(client.url).startsWith(APP)) ?? windows[0];
  if (target) {
    try { await target.focus(); } catch { /* Un navegador que no deja robar el foco no es un aviso perdido. */ }
    // El `message` viaja con el `chatId` porque el destino de `NotificationOpenActivity` es el mensaje, no solo la
    // conversación; si el sobre no traía ninguno, la interfaz abre el chat sin resaltar nada.
    try { target.postMessage({ type: OPEN, chatId: String(data.chatId ?? ''), message: /^\d{1,20}$/.test(String(data.message ?? '')) ? String(data.message) : '' }); } catch { /* Ídem. */ }
    return;
  }
  await self.clients.openWindow(APP);
}

self.addEventListener('notificationclose', () => { /* Android tampoco recuerda la fila cerrada: `:34` la borra y punto. */ });

/* ------------------------------------------------------------------------- bandeja del compartir (ronda EI) */

self.addEventListener('fetch', event => {
  if (event.request.method !== 'POST') return;
  if (new URL(event.request.url).href !== SHARE_ACTION) return;
  // `ShellActivity.java:207`: un intent que no es de compartir se suelta sin tocar nada. Aquí eso es una ruta que no
  // es la de la manifest, que sigue su camino normal hacia el sitio.
  event.respondWith(recibir(event.request));
});

/** `ShareInbox.java:32-37`: lo que no sea letra, número, punto, guion o espacio se vuelve guion bajo. */
function nombreDe(raw) {
  let name = typeof raw === 'string' && raw ? raw : 'archivo';
  name = name.replace(/[^\p{L}\p{N}._ -]/gu, '_');
  if (name.length > 90) name = name.slice(-90);
  if (!name.trim() || name.startsWith('.')) name = 'archivo';
  return name;
}

/** `ShareInbox.java:19-31`: el `EXTRA_SUBJECT` de Android no se lee, así que el título tampoco aquí. */
function textoDe(form) {
  const dicho = String(form.get('text') ?? '').trim();
  const enlace = String(form.get('url') ?? '').trim();
  const cuerpo = enlace && !dicho.includes(enlace) ? (dicho ? `${dicho}\n${enlace}` : enlace) : dicho;
  return cuerpo.slice(0, SHARE_MAX_TEXT);
}

async function recibir(request) {
  let form = null;
  try { form = await request.formData(); } catch { return new Response('El compartir no llegó como multipart.', { status: 400 }); }
  const files = form.getAll('files').filter(item => !!item && typeof item.size === 'number');
  const text = textoDe(form);
  // `ShareInbox.java:25`: sin texto y sin archivos no hay bandeja que abrir.
  if (!text && !files.length) return new Response('', { status: 201 });
  const items = [];
  for (const file of files) {
    if (items.length >= SHARE_MAX) break; // `:24`: el undécimo archivo se suelta, no se guarda a medias.
    items.push({ file, name: nombreDe(file.name), size: file.size, mime: file.type || 'application/octet-stream' });
  }
  const entry = { id: `sh${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, text, items, at: Date.now() };
  try { await guardar(entry); } catch { return new Response('La bandeja del navegador no está disponible.', { status: 500 }); }
  await entregar();
  // El navegador solo comprueba el código: la página es la que sigue, no esta respuesta.
  return new Response('', { status: 201, headers: { 'content-type': 'text/plain;charset=utf-8' } });
}

function base() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('wrgram-share', 1);
    open.onupgradeneeded = () => { if (!open.result.objectStoreNames.contains(SHARE_STORE)) open.result.createObjectStore(SHARE_STORE); };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}

/** `ShellActivity.java:229-231`: la bandeja caduca a la hora, y se limpia al guardar, no al arrancar. */
async function guardar(entry) {
  const db = await base();
  try {
    const tx = db.transaction(SHARE_STORE, 'readwrite');
    const store = tx.objectStore(SHARE_STORE);
    const cutoff = entry.at - SHARE_TTL;
    const walk = store.openCursor();
    walk.onsuccess = () => {
      const cursor = walk.result;
      if (!cursor) return;
      if (typeof cursor.value?.at !== 'number' || cursor.value.at < cutoff) cursor.delete();
      else cursor.continue();
    };
    store.put(entry, entry.id);
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
  } finally { db.close(); }
}

/** `ShellActivity.java:262`: lo que se entrega se borra, para que recargar no vuelva a abrir el mismo panel. */
async function vaciar() {
  const db = await base();
  try {
    const tx = db.transaction(SHARE_STORE, 'readwrite');
    const rows = [];
    const walk = tx.objectStore(SHARE_STORE).openCursor();
    walk.onsuccess = () => {
      const cursor = walk.result;
      if (!cursor) return;
      rows.push(cursor.value);
      cursor.delete();
      cursor.continue();
    };
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
    return rows;
  } finally { db.close(); }
}

/** `ShellActivity.java:260-264`: con ventana abierta se avisa; sin ella se abre la interfaz, que es la única forma que tiene el navegador. */
async function entregar() {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const target = windows.find(client => String(client.url).startsWith(APP)) ?? windows[0];
  if (target) {
    try { await target.focus(); } catch { /* Un navegador que no deja robar el foco sigue teniendo la bandeja llena. */ }
    try { target.postMessage({ type: SHARE_IN }); } catch { /* Ídem: la página la pide al arrancar. */ }
    return;
  }
  try { await self.clients.openWindow(APP); } catch { /* Sin ventana posible la bandeja espera al próximo arranque. */ }
}

self.addEventListener('message', event => {
  if (event.data?.type !== SHARE_TAKE) return;
  const port = event.ports?.[0];
  if (!port) return;
  // La página pide la bandeja con un `MessagePort`: el archivo viaja clonado y la fila se borra al entregarla.
  vaciar().then(entries => port.postMessage({
    type: SHARE_TAKE,
    shares: entries.filter(entry => entry && Array.isArray(entry.items)).map(entry => ({
      text: typeof entry.text === 'string' ? entry.text : '',
      items: entry.items.map(item => ({ file: item.file, token: `${entry.id}/${item.name}`, name: item.name, size: item.size, mime: item.mime })),
    })),
  })).catch(() => port.postMessage({ type: SHARE_TAKE, shares: [] }));
});

// Only public application modules and the offline explanation are cached.
// API responses, sessions, Telegram messages and media keep network behaviour.
const SHELL_CACHE = 'wrgram-shell-__WRGRAM_BUILD__';
const SHELL_ASSETS = /*__WRGRAM_ASSETS__*/[];
const OFFLINE = new URL('offline.html', APP).href;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL_CACHE).then(cache => cache.addAll([OFFLINE, ...SHELL_ASSETS.map(path => new URL(path, APP).href)].map(url => new Request(url, { cache: 'reload', credentials: 'omit' })))));
});
self.addEventListener('activate', event => {
  // Keep two previous module sets for tabs that have not accepted the update yet.
  event.waitUntil(caches.keys().then(keys => { const previous = keys.filter(key => key.startsWith('wrgram-shell-') && key !== SHELL_CACHE), keep = previous.slice(-2); return Promise.all(previous.filter(key => !keep.includes(key)).map(key => caches.delete(key))); }).then(() => self.clients.claim()));
});
self.addEventListener('message', event => {
  if (event.data?.type === 'wrgram:update') event.waitUntil(self.skipWaiting());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== new URL(APP).origin || !url.href.startsWith(APP)) return;
  const assetPath = url.href.slice(APP.length).split('?')[0];
  if (/^assets\/[A-Za-z0-9_./-]+\.(?:m?js|css|wasm|woff2?)$/.test(assetPath)) {
    event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request))); return;
  }
  if (event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(async () => (await caches.match(OFFLINE)) || new Response('WRGram necesita conexión.', { status: 503 })));
});
