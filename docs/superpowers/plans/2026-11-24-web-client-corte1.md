# Cliente web de WRGram · corte 1 (lista, apertura, historial, texto) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que `https://wrgram.webrom.cc/app/` muestre la cuenta real de Telegram del propietario —lista de chats, apertura, historial y envío de texto— en lugar del andamio sintético.

**Architecture:** El puente de la UI no cambia: `bridge.ts` habla con un `NativePort`. Se añade un puerto HTTP (`httpPort.ts`) que traduce `postMessage` a `POST /api/v1/telegram/rpc` y que reinyecta como `{event:'state', state}` lo que el gateway proyecta. El trabajo gordo es el proyector: el gateway emite `LiveChat`/`LiveMessage`, y la UI pinta desde un `State` con `chats[]`/`messages[]`/`history` —no desde una lista de updates—; en Android ese puente lo hace `NativeSnapshot.java` (553 líneas). Este plan escribe su equivalente en TypeScript (`packages/telegram/src/web-state.ts` puro + `apps/api/src/telegram/web-store.ts` acumulador), solo para el corte 1.

**Tech Stack:** TypeScript, Fastify 5, `tdl` 8.1.0 + `prebuilt-tdlib` (el `tdjson.dll` win32-x64 ya está en el almacén de pnpm: el gateway corre en local sin descargar nada), React/Vite, Vitest 4 en node environment, Worker de Cloudflare para el proxy.

**Spec:** `docs/superpowers/specs/2026-11-24-web-platform-design.md`

## Global Constraints

- Nada se commitea, se sube ni se despliega sin la palabra del propietario; los pasos de commit de este plan quedan **pendientes de su autorización** y se agrupan al final del lote.
- El cliente web apunta a los **325 métodos que la UI invoca de verdad** (medida con `.tools/web-superficie.mjs` sobre 130 ficheros sin pruebas; el documento de diseño llevaba 77 porque solo contaba `request`, y el puente se dispara con `run`), no a los 404 declarados en `BridgePolicy.METHODS`. Lo no implementado se niega **por su nombre**, con `error.name = 'metodo_no_implementado'`, salvo los siete que la interfaz lanza sin que el usuario los pida: esos se responden con `null`.
- No se añade ninguna dependencia nueva.
- Toda prueba debe verse roja antes de verde. Ningún verde sin rojo.
- Comandos de esta sesión (pnpm no está en el PATH del shell): `npx vitest run <ruta>`, `npx tsc -p <tsconfig>`.
- Las citas de documentación se miden **después** de escribir la prosa (regla del punto fijo), y `artifacts/` no es alojamiento de citas.
- `WRGRAM_TELEGRAM_WEB` sigue desactivado por defecto: el árbol no puede cambiar el comportamiento público sin la bandera.
- Los textos de cara al usuario van en español, en el registro del resto del cliente.

## Estructura de ficheros

| Fichero | Responsabilidad |
| --- | --- |
| Crear `apps/api/src/telegram/rpc.ts` | Un único punto de entrada por nombre de puente: lista blanca del corte 1, parámetros, negativa por nombre. |
| Modificar `apps/api/src/telegram/routes.ts` | Registrar `POST /v1/telegram/rpc` con la misma defensa de origen que las escrituras REST. |
| Crear `packages/telegram/src/web-state.ts` | Tipos `WebState`/`WebChat`/`WebMessage` (el subconjunto `State` que la UI lee en el corte 1) y los mapeos puros desde `LiveChat`/`LiveMessage`. |
| Modificar `packages/telegram/src/live.ts` | `LiveChat` gana `muted?` y `archived?` opcionales para no tocar el adaptador mtcute. |
| Modificar `packages/telegram/src/web-protocol.ts` | Nuevo brazo `{ type: 'state'; state: WebState }` en `TelegramWebEvent`. |
| Crear `apps/api/src/telegram/web-store.ts` | Acumulador puro (lista, orden, chat activo, ventana de historial) que produce el `WebState`; sin red ni TDLib, se prueba solo. |
| Modificar `apps/api/src/telegram/tdlib.ts` | `mapTdChat` rellena `muted`/`archived`; la sesión alimenta el store en los puntos que ya llaman a TDLib y emite el estado proyectado. |
| Crear `apps/mobile-ui/src/httpPort.ts` | `NativePort` sobre `fetch` + `EventSource`; decide cuándo debe instalarse. |
| Modificar `apps/mobile-ui/src/main.tsx` | Instalación del puerto **antes** de evaluar `./bridge`. |
| Crear `apps/api/src/telegram/config.ts` (modificar) + `sessions.ts` + `tdlib.ts` | Persistencia opt-in de la base TDLib. |
| Crear `.tools/web-rpc.mjs` | Criba durable: brazo huérfano o nombre declarado sin brazo = rojo. |
| Modificar `.tools/a02-doce.mjs` | De doce a trece cribas. |
| Crear `docs/superpowers/plans/2026-11-24-web-client-corte1.md` | Este documento. |

---

### Task 1: `POST /v1/telegram/rpc` con negativa por nombre

**Files:**
- Create: `apps/api/src/telegram/rpc.ts`
- Modify: `apps/api/src/telegram/routes.ts` (añadir la ruta junto a las otras escrituras; el vecino es el bloque de `/v1/telegram/chats/:chatId/typing`, `routes.ts:267`)
- Test: `apps/api/src/telegram/rpc.test.ts`

**Interfaces:**
- Consumes: `TdlibSession` (`apps/api/src/telegram/tdlib.ts:358`) con `getChats`, `getMessages`, `sendMessage`, `markRead`, `setTyping`, `authSnapshot`, `getConnectionState`.
- Produces:
  - `WEB_METHODS: readonly string[]` — en este task son **cuatro** nombres, los que los verbos reales de `TdlibSession` ya pueden servir hoy: `chats.list`, `history.older`, `chat.read`, `send.text`. El Task 3 añade los seis que necesitan el acumulador —`state`, `chats.more`, `chats.search`, `chat.open`, `history.refresh`, `typing`— y `WEB_METHODS` no puede declarar nunca un nombre sin brazo (lo vigila la criba del Task 7).
  - `HOST_ONLY_METHODS: readonly string[]` — **siete** nombres que la interfaz dispara en cuanto existe un host vivo y que en la web no tienen qué servir porque son el almacenamiento de preferencias de Android. No llevan brazo: se responden con `null` (ver el paso 3 y su justificación medida). Crecen con el task, no con la lista anterior.
  - `class RpcError extends Error { constructor(readonly name: RpcErrorName, message: string, readonly statusCode: number) }` con `type RpcErrorName = 'metodo_no_implementado' | 'sin_sesion' | 'parametro_invalido'`.
  - `handleRpc(session: TdlibSession | null, method: string, params: Record<string, unknown>): Promise<unknown>`.
  - `rpcBody(id: string, result: unknown): string` y `rpcErrorBody(id: string, error: unknown): string` — los dos formatos que `bridge.ts:119` espera leer.

- [ ] **Step 1: Escribir la prueba fallida**

```typescript
// apps/api/src/telegram/rpc.test.ts
import { describe, expect, it } from 'vitest';
import { RpcError, HOST_ONLY_METHODS, WEB_METHODS, handleRpc, rpcErrorBody } from './rpc';

const session = {
  getChats: async () => ({ items: [], nextCursor: null }),
  getMessages: async () => ({ items: [], nextCursor: null }),
  sendMessage: async () => ({ id: '1' }),
  markRead: async () => undefined,
  setTyping: async () => undefined,
  authSnapshot: () => ({ enabled: true, active: true, step: 'ready' }),
  getConnectionState: () => 'connected',
} as never;

describe('rpc del cliente web', () => {
  it('niega por su nombre un método declarado que el corte 1 no implementa', async () => {
    await expect(handleRpc(session, 'gifts.catalog', {})).rejects.toMatchObject({
      name: 'metodo_no_implementado',
    });
  });
  it('responde sin datos lo que la interfaz pide sin que nadie lo pida', async () => {
    expect(await handleRpc(session, 'accounts.list', {})).toBeNull();
    expect(await handleRpc(null, 'notifications.status', {})).toBeNull();
  });
  it('no deja pasar un nombre que ni siquiera está en el puente', async () => {
    await expect(handleRpc(session, 'secreto.inventado', {})).rejects.toMatchObject({
      name: 'metodo_no_implementado',
    });
  });
  it('exige sesión antes que parámetros', async () => {
    await expect(handleRpc(null, 'send.text', { text: 'hola' })).rejects.toMatchObject({ name: 'sin_sesion' });
  });
  it('rechaza el texto vacío con su propio nombre de error', async () => {
    await expect(handleRpc(session, 'send.text', { text: '   ' })).rejects.toMatchObject({ name: 'parametro_invalido' });
  });
  it('devuelve el id en el cuerpo del error para que la promesa muera', () => {
    expect(JSON.parse(rpcErrorBody('7', new RpcError('parametro_invalido', 'Vacío.', 400)))).toEqual({
      id: '7', error: 'Vacío.', name: 'parametro_invalido',
    });
  });
  it('declara los cuatro nombres que los verbos reales ya sirven', () => {
    expect([...WEB_METHODS].sort()).toEqual(['chat.read', 'chats.list', 'history.older', 'send.text']);
  });
  it('declara los siete que se responden sin tocar la sesión', () => {
    expect([...HOST_ONLY_METHODS].sort()).toEqual(['accounts.list', 'composer.focus', 'contacts.sync.status', 'downloads.status', 'inbox.tabs', 'inbox.tabs.set', 'notifications.status']);
    expect(WEB_METHODS.filter(name => (HOST_ONLY_METHODS as readonly string[]).includes(name))).toEqual([]);
  });
});
```

- [ ] **Step 2: Comprobar que falla**

Run: `npx vitest run apps/api/src/telegram/rpc.test.ts`
Expected: FAIL — «Failed to load / Cannot find module './rpc'». Si falla por otra razón, corregir el motivo y repetir hasta que sea la ausencia de `rpc.ts`.

- [ ] **Step 3: Implementar el despachador**

```typescript
// apps/api/src/telegram/rpc.ts
import { TelegramGatewayError } from './tdlib';
import type { TdlibSession } from './tdlib';

export type RpcErrorName = 'metodo_no_implementado' | 'sin_sesion' | 'parametro_invalido';

export class RpcError extends Error {
  constructor(readonly name: RpcErrorName, message: string, readonly statusCode = 400) { super(message); }
}

export const WEB_METHODS = ['chats.list', 'history.older', 'chat.read', 'send.text'] as const;

// La interfaz dispara estos siete en cuanto `native` es verdadero, sin preguntar la plataforma: son el
// almacenamiento de preferencias del sistema Android y en la web no hay nada que leer. Rechazarlos sí
// llegaría al usuario: `run` captura y llama a `report` (apps/mobile-ui/src/App.tsx:228 → :175), que pinta un toast con el
// texto del error, y Ajustes los lanza cuatro del tirón al abrir (apps/mobile-ui/src/SettingsPage.tsx:168-169). Con `null` los
// tragan las guardas que la propia interfaz ya tiene —`value&&setAccounts(value)` (apps/mobile-ui/src/App.tsx:1575,
// SettingsPage.tsx:168, ShareInboxPanel.tsx:27), `tabs??[]` (apps/mobile-ui/src/App.tsx:202), `if(!saved) return false`
// (apps/mobile-ui/src/App.tsx:798)— y `composer.focus` ni se comprueba (apps/mobile-ui/src/RichComposer.tsx:228).
export const HOST_ONLY_METHODS = ['accounts.list', 'composer.focus', 'contacts.sync.status', 'downloads.status', 'inbox.tabs', 'inbox.tabs.set', 'notifications.status'] as const;

const IMPLEMENTED = new Set<string>(WEB_METHODS);
const HOST_ONLY = new Set<string>(HOST_ONLY_METHODS);

function text(params: Record<string, unknown>, key: string, max: number): string {
  const value = typeof params[key] === 'string' ? (params[key] as string).trim() : '';
  if (!value) throw new RpcError('parametro_invalido', `Falta «${key}».`, 400);
  if (value.length > max) throw new RpcError('parametro_invalido', `«${key}» supera los ${max} caracteres.`, 400);
  return value;
}

function chatId(params: Record<string, unknown>): string {
  const value = typeof params.chatId === 'string' ? params.chatId : typeof params.id === 'string' ? params.id : '';
  if (!/^-?\d{1,20}$/.test(value)) throw new RpcError('parametro_invalido', 'Conversación no válida.', 400);
  return value;
}

export async function handleRpc(session: TdlibSession | null, method: string, params: Record<string, unknown>): Promise<unknown> {
  if (HOST_ONLY.has(method)) return null;
  if (!IMPLEMENTED.has(method)) {
    throw new RpcError('metodo_no_implementado', `«${method}» no está disponible en el cliente web.`, 400);
  }
  if (!session) throw new RpcError('sin_sesion', 'No hay una sesión web activa.', 401);
  switch (method) {
    case 'chats.list': return session.getChats();
    case 'history.older': return session.getMessages(chatId(params), typeof params.cursor === 'string' ? params.cursor : undefined);
    case 'chat.read': return session.markRead(chatId(params), Number(params.maxId ?? 0));
    case 'send.text': return session.sendMessage(chatId(params), text(params, 'text', 4096));
  }
}

export function rpcBody(id: string, result: unknown): string { return JSON.stringify({ id, result }); }

export function rpcErrorBody(id: string, error: unknown): string {
  if (error instanceof RpcError) return JSON.stringify({ id, error: error.message, name: error.name });
  const message = error instanceof TelegramGatewayError ? error.message : 'No se pudo completar la operación.';
  return JSON.stringify({ id, error: message });
}
```

`handleRpc` solo brazo sobre verbos que ya existen. En el Task 3 `WEB_METHODS` y el `switch` crecen **juntos** a los once nombres del corte 1, nunca por separado — medido 2026-11-24 en `apps/api/src/telegram/rpc.ts:11`: son once porque la ronda 5b sumó `authenticate` al diseño original de diez. «Task 5b» es el nombre que esta hoja da a la ronda que salió durante la ejecución —cablear `authenticate` al puente http, montar el puerto como efecto de evaluar el módulo y apartar de la web los tres botones de acceso cuyo verbo no está servido— y se desarrolla entera entre el Task 5 y el Task 6, con su código y sus once pruebas. Las citas que lo nombran en el Task 3, en el Task 5 y en la criba del Task 7 apuntan a esa sección. Ese desajuste exacto es lo que la criba `web-rpc` del Task 7 convierte en rojo. `HOST_ONLY_METHODS` no crece con ellos ni necesita brazo: se resuelve antes del `switch`, y la criba exige que las dos listas no se solapen y que las dos estén declaradas en `BridgePolicy.METHODS` — medida: los siete figuran (`grep -cF '"accounts.list"' BridgePolicy.java` = 1, igual que los otros seis). El `id` viaja de vuelta en el cuerpo porque `bridge.ts:117` localiza la promesa pendiente por él.

- [ ] **Step 4: Comprobar que pasa**

Run: `npx vitest run apps/api/src/telegram/rpc.test.ts`
Expected: PASS, 8 pruebas, salida limpia. Medido al cerrar el corte: `21 passed` en `apps/api/src/telegram/rpc.test.ts`, no 8 — el archivo creció con los brazos de los tasks siguientes: seis de chats, historial y envío en `:87-:121` y cinco de credenciales, los del `authenticate` de Task 5b, en `:135-:153`.

- [ ] **Step 5: Enrutar la ruta en `routes.ts`**

Añadir dentro de `registerTelegramWebRoutes`, justo después del bloque de `/v1/telegram/chats/:chatId/typing`:

```typescript
app.post('/v1/telegram/rpc', { config: { rateLimit: { max: 240, timeWindow: '1 minute' } } }, async (request, reply) => {
  reply.header('Cache-Control', 'no-store');
  if (!requireBrowserWrite(request, reply, config)) return;
  const session = sessionFrom(request, manager, reply);
  if (!session) return;
  const body = bodyObject(request.body);
  const id = typeof body.id === 'string' && /^\d{1,12}$/.test(body.id) ? body.id : '';
  const method = typeof body.method === 'string' ? body.method : '';
  const params = body.params && typeof body.params === 'object' && !Array.isArray(body.params)
    ? body.params as Record<string, unknown> : {};
  try {
    return JSON.parse(rpcBody(id, await handleRpc(session, method, params)));
  } catch (error) {
    return reply.code(error instanceof RpcError ? error.statusCode : 400).send(JSON.parse(rpcErrorBody(id, error)));
  }
});
```

Con una prueba en `apps/api/src/telegram/routes.test.ts` que monte la Fastify de verdad (`app.inject`) y afirme: sin cabecera `x-wrgram-client: web` → 403; con sesión y `gifts.catalog` → 400 con `name: 'metodo_no_implementado'`.

- [ ] **Step 6: Comprobar la ruta y los tipos**

Run: `npx vitest run apps/api/src/telegram/routes.test.ts && npx tsc -p apps/api/tsconfig.json`
Expected: PASS y sin errores de tipos.

- [ ] **Step 7: Commit (pendiente de autorización del propietario)**

```bash
git add apps/api/src/telegram/rpc.ts apps/api/src/telegram/rpc.test.ts apps/api/src/telegram/routes.ts apps/api/src/telegram/routes.test.ts
git commit -m "Web · rpc por nombre con negativa explícita"
```

---

### Task 2: Proyector puro `LiveChat`/`LiveMessage` → `State` de la UI

**Files:**
- Create: `packages/telegram/src/web-state.ts`
- Modify: `packages/telegram/src/live.ts`, `packages/telegram/src/web-protocol.ts`, `packages/telegram/src/index.ts` (re-export)
- Test: `packages/telegram/src/web-state.test.ts`, `apps/mobile-ui/src/webStateContract.test.ts`

**Interfaces:**
- Consumes: `LiveChat extends Chat` (`packages/telegram/src/live.ts:5`), `LiveMessage extends Message` (`:21`).
- Produces:
  - `interface WebChat { id; title; preview; date; unread; marked; bot; type; pinned; muted; archived; supported; inList }` (tipos: `string`/`number`/`boolean`).
  - `interface WebMessage { id; chatId; sender; text; date; outgoing; status; edited; reactions }`.
  - `interface WebState { ready; auth; consent; busy; connection; online; error; notice; selfId; name; active; canSend; sending; uncertain; chatsBusy; chats: WebChat[]; messages: WebMessage[]; folders; history; typing; access }`.
  - `chatRow(chat: LiveChat): WebChat`, `messageRow(message: LiveMessage): WebMessage`, `projectState(input: ProjectInput): WebState`.

- [ ] **Step 1: Escribir la prueba fallida del mapeo**

```typescript
// packages/telegram/src/web-state.test.ts
import { describe, expect, it } from 'vitest';
import { chatRow, messageRow } from './web-state';
import type { LiveChat } from './live';

const chat: LiveChat = {
  id: '123', title: 'Guardados', initials: 'G', color: 'amber', kind: 'private',
  preview: 'hola', time: '10:00', unread: 2, pinned: true,
  accountId: '9', messageScope: 'global', lastMessageAt: 1_700_000_000, lastMessageId: 55,
  isSelf: true, canSendText: true, readOutgoingId: 55, muted: false, archived: false,
};

describe('proyector web', () => {
  it('pasa la lista de Telegram a la fila que lee la interfaz', () => {
    expect(chatRow(chat)).toEqual({
      id: '123', title: 'Guardados', preview: 'hola', date: 1_700_000_000, unread: 2,
      marked: false, bot: false, type: 'private', pinned: true, muted: false, archived: false,
      supported: true, inList: true,
    });
  });
  it('traduce el tipo de Telegram al campo que mira la fila', () => {
    expect(chatRow({ ...chat, kind: 'bot' }).bot).toBe(true);
    expect(chatRow({ ...chat, kind: 'channel' }).type).toBe('channel');
  });
  it('lleva silencio y archivado de la lista a la fila', () => {
    expect(chatRow({ ...chat, muted: true }).muted).toBe(true);
    expect(chatRow({ ...chat, archived: true }).archived).toBe(true);
    expect(chatRow({ ...chat, muted: undefined, archived: undefined }).muted).toBe(false);
  });
});
```

`marked`, `supported` e `inList` salen constantes en el corte 1 (`false`, `true`, `true`): el puente de Android las calcula con TDLib de lista y marcador, y aquí solo hay lista principal. El Task 3 mueve `inList` en `chatRow` según el `list` que reciba el store (`archive` ⇒ `false` en `main` y viceversa), y **entonces** se le escribe su prueba; no antes.

Y la prueba de contrato, que es la que evita que el proyector invente campos que la UI no mira:

```typescript
// apps/mobile-ui/src/webStateContract.test.ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const contract = readFileSync('apps/mobile-ui/src/contract.ts', 'utf8');
const state = readFileSync('packages/telegram/src/web-state.ts', 'utf8');

/** Claves de nivel cero de **todas** las apariciones de `interface X`, respetando los objetos anidados y las
 *  declaraciones que ocupan una sola línea (el `State` gordo de `contract.ts:210` es una). */
function topLevelKeys(name: string, source: string): string[] {
  const keys: string[] = [];
  for (const match of source.matchAll(new RegExp(`interface ${name} \\{`, 'g'))) {
    let index = (match.index ?? 0) + match[0].length;
    let depth = 1;
    while (index < source.length) {
      const char = source[index];
      if (char === '{' || char === '[' || char === '(') { depth++; index++; continue; }
      if (char === '}' || char === ']' || char === ')') {
        depth--; index++;
        if (depth === 0) break;
        continue;
      }
      if (depth > 1) { index++; continue; }
      const ident = /^([a-zA-Z_$][\w$]*)\??[:(]/.exec(source.slice(index));
      if (ident) { keys.push(ident[1]); index += ident[0].length; continue; }
      index++;
    }
  }
  return [...new Set(keys)];
}

describe('contrato del cliente web con la interfaz', () => {
  it('no emite ninguna clave que State no declare', () => {
    const declared = new Set(topLevelKeys('State', contract));
    for (const key of topLevelKeys('WebState', state)) expect(declared.has(key), `State no declara ${key}`).toBe(true);
  });
  it('no emite ninguna clave de fila que Chat no declare', () => {
    const declared = new Set(topLevelKeys('Chat', contract));
    for (const key of topLevelKeys('WebChat', state)) expect(declared.has(key), `Chat no declara ${key}`).toBe(true);
  });
  it('no emite ninguna clave de mensaje que Message no declare', () => {
    const declared = new Set(topLevelKeys('Message', contract));
    for (const key of topLevelKeys('WebMessage', state)) expect(declared.has(key), `Message no declara ${key}`).toBe(true);
  });
});
```

`contract.ts` declara `State` en trece bloques fusionados (`export interface State`) y `Chat` en cuatro: el acumulador recorre **todas** las apariciones, no la primera. Las tres pruebas se escriben antes que el proyector y su rojo se ve en el Step 2.

- [ ] **Step 2: Comprobar que fallan**

Run: `npx vitest run packages/telegram/src/web-state.test.ts apps/mobile-ui/src/webStateContract.test.ts`
Expected: FAIL por «Cannot find module './web-state'». Comprobar que la prueba de contrato, una vez creado el fichero, **falla de verdad** si se añade una clave inventada (paso de mutación en el Step 5).

- [ ] **Step 3: Añadir los tres campos opcionales a `LiveChat` y el brazo de evento**

```typescript
// packages/telegram/src/live.ts, dentro de LiveChat
  /** TDLib los sabe y la lista los pinta; el adaptador mtcute no los rellena, así que son opcionales. */
  muted?: boolean;
  archived?: boolean;
```

```typescript
// packages/telegram/src/web-protocol.ts, dentro de TelegramWebEvent
  | { type: 'state'; state: WebState }
```

- [ ] **Step 4: Implementar el mapeo**

```typescript
// packages/telegram/src/web-state.ts
import type { LiveChat, LiveMessage } from './live';

export interface WebChat {
  id: string; title: string; preview: string; date: number; unread: number; marked: boolean;
  bot: boolean; type: string; pinned: boolean; muted: boolean; archived: boolean;
  supported: boolean; inList: boolean;
}

export interface WebMessage {
  id: string; chatId: string; sender: string; text: string; date: number;
  outgoing: boolean; status: '' | 'pending' | 'failed' | 'read' | 'sent'; edited: boolean;
  reactions: { emoji: string; count: number; chosen: boolean }[];
}

export interface WebState {
  ready: boolean; auth: string; consent: boolean; busy: boolean; connection: string; online: boolean;
  error: string; notice: string; selfId: string; name: string; active: string; canSend: boolean;
  sending: boolean; uncertain: boolean; chatsBusy: boolean; chats: WebChat[]; messages: WebMessage[];
  folders: { id: number; title: string }[];
  history: { loading: boolean; error: string; end: boolean; latest: boolean };
  typing: string;
  access: { checked: boolean; allowed: boolean; blocked: boolean; expiresAt: number };
}

const CONNECTION_LABELS: Record<string, string> = {
  offline: 'Sin conexión', connecting: 'Conectando', updating: 'Actualizando', connected: 'Conectado',
};

export function chatRow(chat: LiveChat): WebChat {
  return {
    id: chat.id, title: chat.title, preview: chat.preview, date: chat.lastMessageAt,
    unread: chat.unread, marked: false, bot: chat.kind === 'bot', type: chat.kind,
    pinned: chat.pinned === true, muted: chat.muted === true, archived: chat.archived === true,
    supported: true, inList: true,
  };
}

export function messageRow(message: LiveMessage): WebMessage {
  return {
    id: message.id, chatId: message.chatId, sender: message.sender, text: message.text,
    date: message.sentAt, outgoing: message.outgoing,
    status: message.kind === 'temporary' ? 'pending' : message.editedAt > 0 || message.kind === 'text' ? 'sent' : 'read',
    edited: message.editedAt > 0, reactions: [],
  };
}

export function projectState(input: {
  chats: LiveChat[]; messages: LiveMessage[]; selfId: string; name: string; active: string;
  connection: string; auth: string; ready: boolean; busy: boolean; chatsBusy: boolean;
  chatsEnd: boolean; typing: string; error: string; notice: string;
}): WebState {
  const active = input.chats.find(chat => chat.id === input.active);
  return {
    ready: input.ready, auth: input.auth, consent: true, busy: input.busy,
    connection: CONNECTION_LABELS[input.connection] ?? input.connection, online: input.connection === 'connected',
    error: input.error, notice: input.notice, selfId: input.selfId, name: input.name,
    active: input.active, canSend: active?.canSendText === true, sending: false, uncertain: false,
    chatsBusy: input.chatsBusy, chats: input.chats.map(chatRow), messages: input.messages.map(messageRow),
    folders: [],
    history: { loading: false, error: '', end: input.chatsEnd, latest: true },
    typing: input.typing,
    access: { checked: true, allowed: true, blocked: false, expiresAt: 0 },
  };
}
```

- [ ] **Step 5: Prueba de mutación del contrato**

Añadir temporalmente `saludo: boolean` a `WebState`, correr el Step 6, exigir rojo con «State no declara saludo», quitar y exigir verde. Sin este rojo visto, la criba no vale.

- [ ] **Step 6: Comprobar que pasan**

Run: `npx vitest run packages/telegram/src/web-state.test.ts apps/mobile-ui/src/webStateContract.test.ts && npx tsc -p packages/telegram/tsconfig.json`
Expected: PASS (3 + 3) y tipos limpios. Medido al cerrar el corte: `8 passed` en `packages/telegram/src/web-state.test.ts` —la proyección fue recibiendo claves en los tasks 5b, 6 y 7— y `3 passed` en el contrato, con `npx tsc -p packages/telegram/tsconfig.json` sin salida.

- [ ] **Step 7: Commit (pendiente de autorización)** — `git add packages/telegram apps/mobile-ui/src/webStateContract.test.ts && git commit -m "Web · proyector puro y contrato con la interfaz"`

---

### Task 3: La sesión TDLib mantiene lista, chat activo e historial, y emite `{type:'state'}`

**Files:**
- Create: `apps/api/src/telegram/web-store.ts`
- Modify: `apps/api/src/telegram/tdlib.ts` (la clase `TdlibSession`, `:349`; `mapTdChat`, `:188`; `getChats:804`; `getMessages:850`; los brazos de actualización que ya traducen eventos)
- Modify: `apps/api/src/telegram/rpc.ts` (`WEB_METHODS` y el `switch` crecen **juntos** a los once brazos — el undécimo, `authenticate`, lo trajo el Task 5b)
- Test: `apps/api/src/telegram/web-store.test.ts` (nuevo), `apps/api/src/telegram/tdlib.test.ts` (se añaden casos a `mapTdChat`), `apps/api/src/telegram/rpc.test.ts`

**Interfaces:**
- Consumes: `projectState`, `WebState`, `WebChat`, `WebMessage` del Task 2; `LiveChat`/`LiveMessage`/`Page` de `packages/telegram/src/live.ts:5,21,29`; `mapTdChat` (`tdlib.ts:191`) y `mapTdMessage` (`tdlib.ts:152`), ya exportados.
- Produces, en `apps/api/src/telegram/web-store.ts`:
  - `class WebChatStore` con `setSelf(id: string, name: string): void`, `setAuth(step: string): void`, `setConnection(state: LiveConnectionState): void`, `setList(list: 'main' | 'archive'): void`, `replaceChats(items: LiveChat[], nextCursor: string | null): void`, `appendChats(items: LiveChat[], nextCursor: string | null): void`, `upsertChat(chat: LiveChat): void`, `setError(text: string): void`, `setNotice(text: string): void`, `setTyping(text: string): void`, `setActive(id: string): void`, `replaceMessages(chatId: string, items: LiveMessage[]): void`, `prependMessages(chatId: string, items: LiveMessage[], end: boolean): void`, `upsertMessage(message: LiveMessage): void`, `removeMessages(chatId: string, ids: string[]): void`, `markRead(chatId: string, maxId: number, unread: number): void`, `setHistoryLoading(loading: boolean, error?: string): void`, `chatsFor(list: string): LiveChat[]`, `activeMessages(): LiveMessage[]`, `activeId(): string`, `hasMoreChats(): boolean`, `project(): WebState`.
  - En `TdlibSession`: `stateSnapshot(): WebState` (devuelve `this.store.project()`), además de los métodos de flujo `selectChatList(list)`, `moreChats()`, `searchChats(query)`, `openChat(id)`, `loadOlder()`, `refreshHistory()`, `readActive()`, `sendText(text)`, `setActiveTyping(active)`. Cada uno **await** al verbo TDLib que ya existe, alimenta el store y devuelve `this.stateSnapshot()`.
- Los once nombres que quedan servidos, todos presentes en `BridgePolicy.METHODS` (medido 2026-11-24: los onze figuran en la línea 12 de `apps/mobile/android/app/src/main/java/cc/webrom/wrgram/BridgePolicy.java`): `state`, `chats.list`, `chats.more`, `chats.search`, `chat.open`, `history.older`, `history.refresh`, `chat.read`, `send.text`, `typing`, `authenticate`. De ellos `state`, `chats.list`, `chats.search`, `chat.open`, `send.text`, `typing` y `authenticate` son los que la interfaz invoca de verdad (`apps/mobile-ui/src/App.tsx:630`, `apps/mobile-ui/src/Inbox.tsx:122`, `apps/mobile-ui/src/bridge.ts:103`, `apps/mobile-ui/src/App.tsx:1211`, `apps/mobile-ui/src/App.tsx:1580`); `chats.more`, `history.older`, `history.refresh` y `chat.read` son los que completan la paginación y la lectura del mismo flujo.

- [ ] **Step 1: Prueba roja del acumulador puro**

```typescript
// apps/api/src/telegram/web-store.test.ts
import { describe, expect, it } from 'vitest';
import { WebChatStore } from './web-store';
import type { LiveChat, LiveMessage } from '@wrgram/telegram';

const chat = (id: string, overrides: Partial<LiveChat> = {}): LiveChat => ({
  id, accountId: '9', title: `Chat ${id}`, initials: 'C', color: 'blue', kind: 'private',
  preview: 'hola', time: '10:00', unread: 0, pinned: false, messageScope: 'global',
  lastMessageAt: 1_700_000_000, lastMessageId: 1, isSelf: false, canSendText: true,
  readOutgoingId: 0, ...overrides,
});
const message = (id: string, chatId = '123'): LiveMessage => ({
  id, chatId, text: `Texto ${id}`, sender: 'Ana', outgoing: false, time: '10:00',
  accountId: '9', messageId: Number(id), sentAt: 1_700_000_000, editedAt: 0, kind: 'text',
});

describe('acumulador de estado web', () => {
  it('proyecta un estado inicial que el puente acepta', () => {
    const store = new WebChatStore();
    store.setSelf('9', 'Webrom'); store.setAuth('ready'); store.setConnection('connected');
    store.replaceChats([chat('123')], null); store.setActive('123'); store.replaceMessages('123', [message('7')]);
    const state = store.project();
    expect(state.access).toEqual({ checked: true, allowed: true, blocked: false, expiresAt: 0 });
    expect(state.ready).toBe(true);
    expect(state.auth).toBe('ready');
    expect(state.chats.map(row => row.id)).toEqual(['123']);
    expect(state.messages.map(row => row.id)).toEqual(['7']);
    expect(state.canSend).toBe(true);
  });
  it('la ventana de mensajes es solo la del chat activo', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123'), chat('456')], null);
    store.replaceMessages('123', [message('7')]); store.replaceMessages('456', [message('8', '456')]);
    store.setActive('456');
    expect(store.project().messages.map(row => row.id)).toEqual(['8']);
  });
  it('los mensajes más antiguos se anteponen sin repetir id', () => {
    const store = new WebChatStore();
    store.setActive('123'); store.replaceMessages('123', [message('7')]);
    store.prependMessages('123', [message('5'), message('6')], false);
    expect(store.activeMessages().map(item => item.id)).toEqual(['5', '6', '7']);
    store.prependMessages('123', [message('6')], false);
    expect(store.activeMessages().map(item => item.id)).toEqual(['5', '6', '7']);
  });
  it('un mensaje nuevo del chat activo entra en la ventana y reordena la lista', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123'), chat('456')], null);
    store.setActive('456'); store.replaceMessages('456', [message('8', '456')]);
    store.upsertMessage(message('9', '456'));
    expect(store.activeMessages().map(item => item.id)).toEqual(['8', '9']);
    store.upsertChat(chat('456', { lastMessageAt: 1_800_000_000, preview: 'Texto 9' }));
    expect(store.project().chats.map(row => row.id)).toEqual(['456', '123']);
  });
  it('la paginación avanza y avisa de que se acabó', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123')], 'c1');
    expect(store.hasMoreChats()).toBe(true);
    store.appendChats([chat('456')], null);
    expect(store.chatsFor('main').map(item => item.id)).toEqual(['123', '456']);
    expect(store.hasMoreChats()).toBe(false);
  });
});
```

- [ ] **Step 2: Correr y ver el rojo exacto**

Run: `npx vitest run apps/api/src/telegram/web-store.test.ts`
Expected: FAIL — «Cannot find module './web-store'». Si falla por otra razón, corregir el motivo y repetir.

- [ ] **Step 3: Implementar el store**

`WebChatStore` guarda `chats: Map<string, LiveChat>`, `order: string[]` (ids ordenados por `lastMessageAt` descendente, con los `pinned` delante), `active`, `cursor`, `end`, `history: Map<string, LiveMessage[]>`, `busy`, `historyError`, `loading`, `selfId`, `name`, `auth`, `connection`, `error`, `notice`, `typing`, `list`. `project()` llama a `projectState` del Task 2 con la lista filtrada por `list` (`archive` deja fuera los no archivados, `main` los deja dentro) y la ventana `history.get(active) ?? []`. No hay ninguna llamada de red en esta clase: por eso se puede probar sin TDLib.

- [ ] **Step 4: Verde del store**

Run: `npx vitest run apps/api/src/telegram/web-store.test.ts`
Expected: PASS, 5 pruebas. Medido al cerrar el corte: `11 passed` en `apps/api/src/telegram/web-store.test.ts`. Las cinco del bloque siguen siendo las cinco, en `:17 :29 :36 :44 :53`; las seis que llegaron después son cuatro dentro del mismo describe —archivado `:61`, carga/fallo de la ventana `:67`, leído saliente `:75` y los dos finales distintos `:84`— y las dos del describe nuevo `el paso de acceso con el motivo que dijo Telegram`, en `:100` y `:105`.

- [ ] **Step 5: `mapTdChat` lleva silencio y archivado**

Prueba primero, con el fixture `privateChat` que ya existe en `tdlib.test.ts:15`:

```typescript
it('lee silencio y archivado de la posición y los avisos de TDLib', () => {
  const row = mapTdChat(privateChat({
    notification_settings: { _: 'chatNotificationSettings', use_default_mute_for: false, mute_for: 3_600 },
    positions: [{ _: 'chatPosition', list: { _: 'chatListArchive' }, order: '10', is_pinned: false }],
  }), '9', lookup());
  expect([row.muted, row.archived]).toEqual([true, true]);
  const normal = mapTdChat(privateChat(), '9', lookup());
  expect([normal.muted, normal.archived]).toEqual([false, false]);
});
```

Y el cálculo, en `mapTdChat` junto a la `pinned` que ya se hace con las posiciones (`tdlib.ts:238`):

```typescript
const settings = chat.notification_settings && typeof chat.notification_settings === 'object' ? chat.notification_settings : {};
const muted = settings.use_default_mute_for === true ? false : Number(settings.mute_for ?? 0) > 0;
const archived = Array.isArray(chat.positions) && chat.positions.some((position: TdObject) =>
  position?.list?._ === 'chatListArchive');
```

Límite que hay que escribir en la documentación: cuando `use_default_mute_for` es `true` el silencio viene del alcance por tipo de chat y el corte 1 no lo lee, así que ese chat se muestra sin silenciar.

- [ ] **Step 6: Alimentar el store desde la sesión**

`TdlibSession` añade `private readonly store = new WebChatStore()`. Puntos de alimenta­ción, todos con la firma real de `TelegramAdapter` (`live.ts:40-51`):
- `getChats:967` → al devolver página, `store.replaceChats(page.items, page.nextCursor)` (o `appendChats` si el propio método recibió cursor).
- `getMessages:1019` → `store.replaceMessages(chatId, page.items)` cuando el chat se acaba de abrir, `store.prependMessages(chatId, page.items, page.nextCursor === null)` cuando se pide historial más viejo.
- Brazo `message` de las actualizaciones → `store.upsertMessage(mapTdMessage(...))` y `store.upsertChat(chat)`.
- Brazos `read`, `deleted`, `chat`, `connection` → `store.markRead`, `store.removeMessages`, `store.upsertChat`, `store.setConnection`.
- `authSnapshot()` y el estado de la cuenta → `store.setAuth` / `store.setSelf`.

- [ ] **Step 7: Emitir el estado por SSE**

Donde la sesión hace `notify(event)` de un `TelegramWebEvent`, inmediatamente después: `notify({ type: 'state', state: this.store.project() })`. Prueba en `tdlib.test.ts`: un oyente registrado antes del evento recibe dos mensajes y el segundo es `{ type: 'state' }` con el mensaje ya en `state.messages`.

- [ ] **Step 8: Crecen juntos `WEB_METHODS` y el `switch`**

Sustituir en `rpc.ts` la lista de cuatro por los diez nombres, y añadir los seis brazos que faltan. Lo que quedó en el árbol son once nombres y once brazos: el Task 5b sumó `authenticate` al final del `WEB_METHODS`. El paso 1 de este task cambia la prueba de nombres de `rpc.test.ts`, que es lo que pone el rojo antes de tocar `rpc.ts`:

```typescript
// apps/api/src/telegram/rpc.test.ts: el nuevo `WEB_METHODS` y los seis brazos nuevos
const session = {
  stateSnapshot: () => ({ ready: true }),
  selectChatList: async () => ({ ready: true }),
  moreChats: async () => ({ ready: true }),
  searchChats: async () => ({ ready: true }),
  openChat: async () => ({ ready: true }),
  loadOlder: async () => ({ ready: true }),
  refreshHistory: async () => ({ ready: true }),
  readActive: async () => ({ ready: true }),
  sendText: async () => ({ ready: true }),
  setActiveTyping: async () => ({ ready: true }),
  getChats: async () => ({ items: [], nextCursor: null }),
  getMessages: async () => ({ items: [], nextCursor: null }),
  sendMessage: async () => ({ id: '1' }),
  markRead: async () => undefined,
  setTyping: async () => undefined,
  authSnapshot: () => ({ enabled: true, active: true, step: 'ready' }),
  getConnectionState: () => 'connected',
} as never;

it('declara los diez nombres del corte 1, todos con brazo', () => {
  expect([...WEB_METHODS].sort()).toEqual([
    'chat.open', 'chat.read', 'chats.list', 'chats.more', 'chats.search',
    'history.older', 'history.refresh', 'send.text', 'state', 'typing',
  ]);
});
```

Medido 2026-11-24, lo que vive en `apps/api/src/telegram/rpc.test.ts:41` es esa misma prueba con el undécimo nombre y el título que él obliga: `it('declara los once nombres que los verbos reales ya sirven', …)`, con `'authenticate'` delante de `'chat.open'` en la lista ordenada.

Y el `switch`:

```typescript
switch (method) {
  case 'state': return session.stateSnapshot();
  case 'chats.list': return session.selectChatList(typeof params.list === 'string' ? params.list : 'main');
  case 'chats.more': return session.moreChats();
  case 'chats.search': return session.searchChats(text(params, 'query', 64));
  case 'chat.open': await session.openChat(chatId(params)); return true;
  case 'history.older': return session.loadOlder();
  case 'history.refresh': return session.refreshHistory();
  case 'chat.read': return session.readActive();
  case 'send.text': return session.sendText(text(params, 'text', 4096));
  case 'typing': return session.setActiveTyping(params.active !== false);
}
```

`chat.open` devuelve `true` porque la interfaz lo mira como booleano (`apps/mobile-ui/src/App.tsx:630`) y el contenido llega por el `state` del SSE. `chats.search` filtra por título sobre el acumulador en el corte 1; el límite se documenta junto al de `muted`. Los siete de `HOST_ONLY_METHODS` **no** entran aquí ni en `WEB_METHODS`: se resuelven antes del `switch` y no tienen brazo. Si alguien los moviera a `WEB_METHODS`, la prueba de este paso y la criba del Task 7 se van a la vez.

- [ ] **Step 9: Verde y tipos**

Run: `npx vitest run apps/api/src/telegram && npx tsc -p apps/api/tsconfig.json`
Expected: PASS y sin errores.

- [ ] **Step 10: Commit (pendiente de autorización)** — `git commit -m "Web · estado proyectado por rpc y por SSE"`

---

### Task 4: `httpPort.ts` — el `NativePort` sobre `fetch` y `EventSource`

**Files:**
- Create: `apps/mobile-ui/src/httpPort.ts`
- Test: `apps/mobile-ui/src/httpPort.test.ts`

**Interfaces:**
- Consumes: la firma exacta de `bridge.ts:2` (`postMessage(message: string): void`, `onmessage`), y los formatos `{id, result}` / `{id, error, name}` / `{event:'state', state}` que lee `bridge.ts:103-121`.
- Produces: `interface UpdateSource { addEventListener(type: 'message', listener: (event: { data: string }) => void): void; close(): void }`, `interface HttpPortOptions { rpcUrl?: string; streamUrl?: string; fetchImpl?: typeof fetch; SourceImpl?: (new (url: string, init: { withCredentials: boolean }) => UpdateSource) }`, `createHttpPort(options?): NativePort & { close(): void }`, `shouldInstallHttpPort(env: { hasNative: boolean; pathname: string; search: string }): boolean`.

- [ ] **Step 1: Prueba roja**

```typescript
// apps/mobile-ui/src/httpPort.test.ts
import { describe, expect, it, vi } from 'vitest';
import { createHttpPort, shouldInstallHttpPort } from './httpPort';

const answer = (body: unknown) => ({ ok: true, json: async () => body });

class FakeSource {
  static opened: FakeSource[] = [];
  listener: ((event: { data: string }) => void) | null = null;
  closed = false;
  constructor(readonly url: string, readonly init: { withCredentials: boolean }) { FakeSource.opened.push(this); }
  addEventListener(_type: 'message', listener: (event: { data: string }) => void) { this.listener = listener; }
  close() { this.closed = true; }
  emit(data: string) { this.listener?.({ data }); }
}

describe('puerto http', () => {
  it('envuelve la petición con el id del puente y devuelve el resultado al oyente', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn().mockResolvedValue(answer({ id: '1', result: { ok: true } }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '1', method: 'send.text', params: { text: 'hola' } }));
    expect(fetchImpl).toHaveBeenCalledWith('/api/v1/telegram/rpc',
      expect.objectContaining({ method: 'POST', credentials: 'same-origin' }));
    expect(JSON.parse(heard[0]).result).toEqual({ ok: true });
    port.close();
  });
  it('reenvía el error con su nombre para que la interfaz distinga la negativa', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn().mockResolvedValue(answer({ id: '2', error: 'no está disponible', name: 'metodo_no_implementado' }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '2', method: 'gifts.catalog', params: {} }));
    expect(JSON.parse(heard[0])).toEqual({ id: '2', error: 'no está disponible', name: 'metodo_no_implementado' });
  });
  it('convierte el state del SSE en el evento que aplica el puente', () => {
    const heard: string[] = [];
    const port = createHttpPort({ fetchImpl: vi.fn(), SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    FakeSource.opened[FakeSource.opened.length - 1].emit(JSON.stringify({ type: 'state', state: { ready: true } }));
    expect(JSON.parse(heard[0])).toEqual({ event: 'state', state: { ready: true } });
  });
  it('avisa en español si el servidor no responde', async () => {
    const heard: string[] = [];
    const port = createHttpPort({ fetchImpl: vi.fn().mockRejectedValue(new Error('offline')), SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '3', method: 'chats.list', params: {} }));
    expect(JSON.parse(heard[0])).toEqual({ id: '3', error: 'El servidor web no respondió. Comprueba tu conexión.' });
  });
  it('no instala el puerto donde ya manda el nativo', () => {
    expect(shouldInstallHttpPort({ hasNative: true, pathname: '/app/', search: '' })).toBe(false);
    expect(shouldInstallHttpPort({ hasNative: false, pathname: '/app/', search: '?preview=1' })).toBe(false);
    expect(shouldInstallHttpPort({ hasNative: false, pathname: '/app/', search: '' })).toBe(true);
    expect(shouldInstallHttpPort({ hasNative: false, pathname: '/', search: '' })).toBe(false);
  });
});
```

- [ ] **Step 2: Rojo verificado**

Run: `npx vitest run apps/mobile-ui/src/httpPort.test.ts` → FAIL por módulo ausente.

Es la roja que se vio, no la que se puede ver hoy: el archivo del árbol trae dieciséis pruebas porque la
ronda 5b le sumó once (Task 5b Step 1), y dos de las cinco de arriba fueron reescritas entonces.

- [ ] **Step 3: Implementar**

```typescript
// apps/mobile-ui/src/httpPort.ts
import type { NativePort } from './bridge';

export interface UpdateSource {
  addEventListener(type: 'message', listener: (event: { data: string }) => void): void;
  close(): void;
}

export interface HttpPortOptions {
  rpcUrl?: string;
  streamUrl?: string;
  fetchImpl?: typeof fetch;
  SourceImpl?: new (url: string, init: { withCredentials: boolean }) => UpdateSource;
}

export function shouldInstallHttpPort(env: { hasNative: boolean; pathname: string; search: string }): boolean {
  if (env.hasNative) return false;
  if (new URLSearchParams(env.search).get('preview') === '1') return false;
  return env.pathname === '/app' || env.pathname.startsWith('/app/');
}

export function createHttpPort(options: HttpPortOptions = {}): NativePort & { close(): void } {
  const rpcUrl = options.rpcUrl ?? '/api/v1/telegram/rpc';
  const streamUrl = options.streamUrl ?? '/api/v1/telegram/updates';
  const send = options.fetchImpl ?? fetch;
  const Source = options.SourceImpl ?? (typeof EventSource === 'function'
    ? (EventSource as unknown as new (url: string, init: { withCredentials: boolean }) => UpdateSource)
    : undefined);
  let source: UpdateSource | null = null;
  const port: NativePort & { close(): void } = {
    onmessage: null,
    async postMessage(message: string) {
      const request = JSON.parse(message) as { id: string; method: string; params: Record<string, unknown> };
      let answer: Record<string, unknown>;
      try {
        const response = await send(rpcUrl, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json', 'x-wrgram-client': 'web' },
          body: JSON.stringify({ id: request.id, method: request.method, params: request.params }),
        });
        answer = await response.json() as Record<string, unknown>;
      } catch {
        answer = { id: request.id, error: 'El servidor web no respondió. Comprueba tu conexión.' };
      }
      port.onmessage?.({ data: JSON.stringify(answer) });
    },
    close() { source?.close(); source = null; },
  };
  if (Source) {
    source = new Source(streamUrl, { withCredentials: true });
    source.addEventListener('message', raw => {
      const event = JSON.parse(raw.data) as { type?: string; state?: unknown };
      if (event.type === 'state') port.onmessage?.({ data: JSON.stringify({ event: 'state', state: event.state }) });
    });
  }
  return port;
}
```

`NativePort` hay que exportarlo desde `bridge.ts` (hoy es un tipo local en la línea 2): se añade `export` a la declaración y nada más. El puente ignora los `{event:'state'}` cuyo `state` no sea objeto (`bridge.ts:116`), así que el SSE no puede tumbar la pantalla con un payload defectuoso.

- [ ] **Step 4: Verde**

Run: `npx vitest run apps/mobile-ui/src/httpPort.test.ts` → PASS, las cinco de este task. El verde del
archivo completo —dieciséis pruebas, medido 2026-11-24— se comprueba en el Task 5b Step 4, y el código que
queda en el árbol es el de allí, no el bloque de arriba.

- [ ] **Step 5: Commit (pendiente de autorización)** — `git commit -m "Web · puerto http del puente sobre fetch y EventSource"`

---

### Task 5: Arranque y alcance honesto — el puerto se instala antes que el puente

**Files:**
- Modify: `apps/mobile-ui/src/main.tsx`
- Modify: `apps/mobile-ui/src/SettingsPage.tsx` (seis secciones de la rama móvil)
- Test: `apps/mobile-ui/src/main.test.ts` (nuevo)
- Test: `apps/mobile-ui/src/webScope.test.ts` (nuevo)

**Interfaces:**
- Consumes: `createHttpPort`, `shouldInstallHttpPort` (Task 4); el hecho medido de que `bridge.ts:112` solo engancha `onmessage` si `window.WRGramNative` **ya existe** en el momento de evaluar el módulo; y el hecho medido de que `state.platform` se queda en `'web'` porque `projectState` (Task 2) no escribe esa clave y `EMPTY` la pone en `'web'` (`contract.ts:242`), mientras Android sí la reescribe a `"android"` en su primer empuje (`NativeSnapshot.java:20`).
- Produces: el mismo `App` renderizado, con cuenta real cuando no hay nativo, y una pantalla de Ajustes que no ofrece lo que el corte 1 no puede servir.

- [ ] **Step 1: Prueba roja de orden**

```typescript
// apps/mobile-ui/src/main.test.ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

describe('arranque del cliente web', () => {
  it('engancha el puerto antes de cualquier módulo que traiga el puente', () => {
    const main = source('./main.tsx');
    const boot = main.indexOf("'./web-boot'");
    expect(boot).toBeGreaterThan(-1);
    // `./App` también cuenta: importa el puente, así que su evaluación lo dejaría sin puerto.
    for (const arrastra of ["'./App'", "'./bridge'"]) expect(boot).toBeLessThan(main.indexOf(arrastra));
  });
});
```

Se lee el fuente, no se ejecuta el arranque: lo que está en juego es el **orden de evaluación de los `import`**, y eso solo se ve en el texto del módulo que los declara. Las otras cinco pruebas del archivo juzgan comportamientos de Steps vecinos: el puerto montado durante la propia evaluación del módulo, el `state` inicial que el puente pide al servidor cuando no hay nativo y el aterrizaje en el formulario cuando no hay cookie son de Task 5b; los dos «no monta nada» —donde ya manda Android (`hasNative`) y en el andamio de `?preview=1`— son las dos ramas de `shouldInstallHttpPort` (`apps/mobile-ui/src/httpPort.ts:22`, `:23`) ejercitadas a través de `web-boot`. Todas viven en el mismo `describe`.

- [ ] **Step 2: Rojo** — Run: `npx vitest run apps/mobile-ui/src/main.test.ts` → FAIL con `expected -1 to be greater than -1` (`./web-boot` no aparece en `main.tsx`). Re-medido el 2026-11-24: borrar la línea 1 de `apps/mobile-ui/src/main.tsx` da `1 failed | 5 passed` con ese mismo `AssertionError`, y restaurar deja `sha256 09a0e1d0202858c0` y `6 passed`.

- [ ] **Step 3: Implementar el arranque**

Crear `apps/mobile-ui/src/web-boot.ts`: `installWebPort()` (`:3`) llama a `shouldInstallHttpPort({ hasNative: !!window.WRGramNative, pathname: location.pathname, search: location.search })` y, si procede, asigna `window.WRGramNative = createHttpPort()`; **se llama a sí misma en el cuerpo del módulo** (`:12`), por eso es una función local sin `export`: nada de fuera la invoca, medido con `grep -rn installWebPort apps packages` (solo `web-boot.ts:3`, `:10`, `:12`). En `main.tsx` no hay llamada: solo `import './web-boot'` en la línea 1, antes de `import { App } from './App'` (`:4`) y de `import { acceptState, installDesignTransport } from './bridge'` (`:13`). La llamada en el cuerpo de `main.tsx` no sirve para nada —los `import` estáticos se evalúan antes de la primera sentencia, así que el puente ya se habría construido sin puerto—: es el comentario de `web-boot.ts:9-11`.

- [ ] **Step 4: Verde + typecheck + suite de la UI**

Run: `npx vitest run apps/mobile-ui/src/main.test.ts apps/mobile-ui/src/bridge.test.ts && npx tsc -p apps/mobile-ui/tsconfig.json`
Expected: PASS y tipos limpios. Medido 2026-11-24: `2 passed (2)` / `24 passed (24)` (6 de `main.test.ts`, 18 de `bridge.test.ts`) y `tsc` sin salida.

- [ ] **Step 5: Prueba de mutación**

Bajar el `import './web-boot'` de la línea 1 a después de `import { App } from './App'`, correr, exigir rojo, devolver. Sin rojo visto, el orden no queda protegido. Medido 2026-11-24: con el `import` en la línea 4, `1 failed | 5 passed` con `AssertionError: expected 110 to be less than 94` y salida 1; al devolver, el `sha256` de `main.tsx` vuelve a `09a0e1d0202858c0` y el archivo otra vez `6 passed`. Es la aguja que `web-plan-agujas.mjs` no puede juzgar —no cita líneas, compara índices dentro de un `indexOf`—, así que esta mutación es su única prueba de que no está vacía.

- [ ] **Step 6: Prueba roja del alcance de Ajustes**

Instalar el puerto pone `native` a `true` también en la web (`bridge.ts:10`), y con ello la rama móvil de Ajustes empieza a llamar sola a `accounts.list`, `notifications.status`, `downloads.status` y `contacts.sync.status` (`SettingsPage.tsx:168`). El rpc de Task 1 las responde con `null` para no pintar un toast, pero eso deja los contadores en blanco y los interruptores activos que no conmutan nada. La pantalla no puede prometer lo que el corte no sirve, así que esas secciones se quitan en la web:

```typescript
// apps/mobile-ui/src/webScope.test.ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ui = (name: string) => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
const settings = ui('SettingsPage.tsx');
const app = ui('App.tsx');
const line = (title: string) => settings.split('\n').filter(row => row.includes(`title="${title}"`));

const apartadas = ['Sesiones de Telegram', 'Notificaciones push', 'Sincronización de la agenda', 'Descargas multimedia', 'Uso de almacenamiento', 'Google Play'];

describe('alcance del cliente web en Ajustes', () => {
  it('declara la aguja una sola vez', () => {
    expect(settings.match(/const hostOnly=state\.platform==='web';/g)?.length).toBe(1);
  });
  it.each(apartadas)('aparta de la web la sección «%s»', title => {
    expect(line(title)).toHaveLength(1);
    expect(line(title)[0].trimStart().startsWith('{!hostOnly&&<Section')).toBe(true);
  });
  it('mantiene el aviso de silencio por tipo de chat también en la web', () => {
    expect(line('Ajustes por tipo de chat')[0]).toContain("(hostOnly||(!native&&!import.meta.env.DEV))?");
  });
  // El aviso lo lee alguien que está en la web, así que tiene que nombrarla: «notify.scopes» y
  // «notify.scope.save» sí existen en Android y ninguna de las dos está en la lista del puente http.
  it('el aviso le dice a la web que la web tampoco tiene transporte', () => {
    expect(line('Ajustes por tipo de chat')[0]).toContain('ni el host de escritorio ni el cliente web tienen transporte para leerlos ni escribirlos');
  });
});

// El formulario de acceso ofrece verbos que el puente http no tiene entre los once nombres del rpc:
// los tres de abajo se ven en la web y, al pulsarlos, solo producen un error. Apartarlos es lo honesto.
describe('alcance del cliente web en el acceso', () => {
  it('declara la aguja una sola vez', () => {
    expect(app.match(/const web=state\.platform==='web';/g)?.length).toBe(1);
  });
  it.each([
    ['Reenviar código', "{!desktop&&!web&&(state.auth==='code'||state.auth==='emailCode')&&<button type=\"button\" className=\"text-button\" disabled={state.busy} onClick={()=>void run('auth.resend')}"],
    ['Iniciar sesión con QR', "{canQr&&!desktop&&!web&&<button type=\"button\" className=\"text-button\" disabled={state.busy} onClick={()=>void run('authenticate.qr')}"],
    ['Vincular con QR en su lugar', "{!desktop&&!web&&<button type=\"button\" className=\"text-button\" disabled={state.busy} onClick={()=>void run('authenticate.qr')}"],
  ])('aparta de la web el botón «%s»', (label, guard) => {
    expect(app.includes(guard), label).toBe(true);
  });
});
```

Trece pruebas: la aguja de Ajustes, las seis secciones apartadas, las dos lecturas del aviso de silencio y, en el acceso, su aguja con los tres botones. Los tres botones `auth.resend` / `authenticate.qr` / `authenticate.qr` no estaban en la versión original de este task: los añadió Task 5b al ver que el formulario ofrecía verbos que ningún nombre del rpc sirve, y son la razón por la que el archivo juzga también `App.tsx`.

- [ ] **Step 7: Rojo**

Run: `npx vitest run apps/mobile-ui/src/webScope.test.ts`
Expected: FAIL — las dos agujas por `0` coincidencias, las seis secciones por empezar con `<Section`, el aviso por no llevar todavía ni la condición nueva ni el texto que nombra la web, y los tres botones por no tener `!web`. Trece rojas. Si alguna pasa ya, es que el título está en otra parte: localizarlo antes de escribir código.

- [ ] **Step 8: Implementar el alcance**

En la rama móvil de `SettingsPage.tsx`, debajo de las otras constantes del encabezado (`:159-161`, la última es `const webView=…`), la aguja con su porqué (`:162-167`):

```tsx
// El cliente web instala su propio puerto, así que `native` también es verdadero aquí. Las seis secciones de
// Ajustes que hablan con el almacén de preferencias de Android no tienen a quién preguntar en la web: se quitan,
// no se fingen. (Los otros tres nombres del host —`composer.focus`, `inbox.tabs`, `inbox.tabs.set`— no viven en
// Ajustes y se resuelven con `null` en el puerto.) La aguja es la plataforma que empuja el host, no `native`,
// porque `native` ya no la distingue desde que existe el puerto.
const hostOnly=state.platform==='web';
```

Y delante de cada una de las seis secciones de `apartadas`, `{!hostOnly&&` antes del `<Section` y `}` al cerrar el `</Section>`; la línea empieza entonces por `{!hostOnly&&<Section …` y el JSX la devuelve sin nodo cuando es la web. Quedan en `:202`, `:232`, `:236`, `:240`, `:241` y `:246`. En «Ajustes por tipo de chat» (`:233`) no se quita la sección: se sustituye su condición `!native&&!import.meta.env.DEV` por `(hostOnly||(!native&&!import.meta.env.DEV))?` para que la web lea el aviso que ya existe, y el aviso se reescribió para nombrarla —«…solo se consultan desde Android: ni el host de escritorio ni el cliente web tienen transporte para leerlos ni escribirlos.»—, porque `notify.scopes` y `notify.scope.save` sí existen en Android y ninguno de los dos está entre los once nombres del rpc.

Lo mismo en el formulario de acceso, que ofrecía tres botones cuyo verbo no está en `WEB_METHODS`: la aguja `const web=state.platform==='web';` (`apps/mobile-ui/src/App.tsx:1576`) y `!web` añadido a las guardas de «Reenviar código» (`auth.resend`), «Iniciar sesión con QR» (`authenticate.qr`) y «Vincular con QR en su lugar» (`authenticate.qr`), las tres dentro de la línea de retorno del componente, `:1584`. `authenticate` sí está servido —lo añadió Task 5b—, pero `authenticate.qr` no: el acceso por QR es un verbo del nativo que el puente http no tiene.

- [ ] **Step 9: Verde, tipos y mutación**

Run: `npx vitest run apps/mobile-ui/src/webScope.test.ts apps/mobile-ui/src/main.test.ts apps/mobile-ui/src/bridge.test.ts && npx tsc -p apps/mobile-ui/tsconfig.json`
Expected: PASS y tipos limpios — medido 2026-11-24: `3 passed (3)` archivos, `37 passed (37)` (13 de webScope + 6 de main + 18 de bridge) y `tsc` sin salida.

Una guarda que nadie puede romper no es una guarda. Medido 2026-11-24, dos agujas a la vez: quitar `{!hostOnly&&` delante de `<Section icon={<RefreshCw/>} title="Google Play"` y quitar `&&!web` de la guarda de «Vincular con QR en su lugar» → `2 failed | 11 passed (13)` con `× aparta de la web la sección «Google Play»` y `× aparta de la web el botón «Vincular con QR en su lugar»`; al devolver, los dos `sha256` vuelven a `4a4c1fed56d16cc5` (`SettingsPage.tsx`) y `96ed0544de3f196f` (`App.tsx`).

- [ ] **Step 10: Commit (pendiente de autorización)** — `git add apps/mobile-ui/src/main.tsx apps/mobile-ui/src/web-boot.ts apps/mobile-ui/src/App.tsx apps/mobile-ui/src/SettingsPage.tsx apps/mobile-ui/src/main.test.ts apps/mobile-ui/src/webScope.test.ts && git commit -m "Web · el puerto se instala antes que el puente y la pantalla dice lo que la web no hace"`

---

### Task 5b: la sesión de acceso a través del puente http (ronda añadida durante la ejecución)

El Task 4 dejó un puerto que solo sabía hablar con `/v1/telegram/rpc`. Al probarlo contra el servidor real
aparecieron tres huecos que el diseño no había previsto y que obligaron a una ronda extra, ya cableada en
el árbol y descrita aquí para que la hoja se pueda ejecutar tal cual:

1. **El arranque no tenía cómo saber si había sesión.** `/v1/telegram/rpc` responde 401 cuando no hay cookie,
   y lo responde con un cuerpo sin `id`: el puente tiraba el frame y la pantalla aguantaba los ocho segundos
   del plazo en lugar del formulario. Hace falta una lectura de `/session` que devuelva el paso de `auth`.
2. **`connect` y `logout` no eran verbos del rpc.** Exigen crear o tirar la cookie antes de que el rpc mire
   el método, así que el puerto los resuelve él mismo contra las dos rutas de escritura.
3. **El `EventSource` nacía en el arranque.** Un stream que el servidor rechaza con 401 no se reabre nunca:
   el navegador lo da por muerto para toda la vida de la página. Tuvo que pasar a nacer con la sesión y
   morir con ella.

Y una vez abierto el formulario, tres de sus botones ofrecían verbos que ningún nombre del rpc sirve, con
lo que la ronda tocó también `App.tsx` (las guardas `!web`, ya en el Task 5 Step 8) y añadió `authenticate`
como undécimo nombre de `WEB_METHODS` (`apps/api/src/telegram/rpc.ts:13`, brazo en `:100`).

**Files:**
- Modify: `apps/mobile-ui/src/httpPort.ts` (el archivo entero: 129 líneas, abajo en Step 3)
- Modify: `apps/api/src/telegram/rpc.ts:13,100` (`authenticate` declarado y con brazo)
- Modify: `apps/api/src/telegram/routes.ts:116,130,150` (las tres rutas de sesión, ya existentes en el árbol)
- Test: `apps/mobile-ui/src/httpPort.test.ts` (once pruebas nuevas en dos `describe`, junto a las cinco del Task 4)

**Interfaces:**
- Consumes: `GET /v1/telegram/session` → `{ enabled, active, auth? }` (`apps/api/src/telegram/routes.ts:116-128`, con el paso de `auth` saliendo de `authSnapshot()` en `apps/api/src/telegram/tdlib.ts:430`), `POST /v1/telegram/session` (`:130-148`) y `POST /v1/telegram/session/logout` (`:150-160`).
- Produces: `type HttpFetch` (`apps/mobile-ui/src/httpPort.ts:10`, el mínimo de `fetch` que el puerto necesita, para poder probar las rutas sin fabricar un `Response`), `shouldInstallHttpPort` (`:21`), `createHttpPort(): NativePort & { close() }` (`:38`), el frame `WELCOME` (`:36`) que `Auth` sabe leer, y el evento `{type:'auth', auth:{step}}` del SSE (`:115-117`).

- [ ] **Step 1: Las once pruebas** — se añaden a las cinco del Task 4 en el mismo archivo; las cabeceras,
      `answer` y `FakeSource` ya están allí (`apps/mobile-ui/src/httpPort.test.ts:1-14`).

```typescript
// apps/mobile-ui/src/httpPort.test.ts — describe nuevos (líneas 65-201 del archivo)
describe('la sesión de la pantalla de acceso', () => {
  const WELCOME = { consent: false, auth: 'welcome', access: { checked: true, allowed: true, blocked: false, expiresAt: 0 } };
  // `/v1/telegram/rpc` responde 401 antes de mirar el método cuando no hay cookie de sesión, así que
  // preguntar por el rpc dejaría el arranque colgado hasta el plazo de 8 s del puente.
  it('sin sesión no llama al rpc: entrega la pantalla de acceso', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn(async (url: string) => answer(url === '/api/v1/telegram/session'
      ? { enabled: true, active: false }
      : { id: '9', result: { ready: true } }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '1', method: 'state', params: {} }));
    expect(fetchImpl).toHaveBeenCalledWith('/api/v1/telegram/session', expect.objectContaining({ method: 'GET', credentials: 'same-origin' }));
    expect(JSON.parse(heard[0])).toEqual({ id: '1', result: WELCOME });
    expect(fetchImpl.mock.calls.filter(call => call[0] === '/api/v1/telegram/rpc')).toHaveLength(0);
    port.close();
  });
  it('con sesión activa el estado sigue viniendo del rpc y la sonda no se repite', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn(async (url: string) => answer(url === '/api/v1/telegram/session'
      ? { enabled: true, active: true, auth: { enabled: true, active: true, step: 'code' } }
      : { id: '2', result: { ready: true, auth: 'code' } }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '2', method: 'state', params: {} }));
    await port.postMessage(JSON.stringify({ id: '3', method: 'state', params: {} }));
    expect(fetchImpl.mock.calls.filter(call => call[0] === '/api/v1/telegram/session')).toHaveLength(1);
    expect(JSON.parse(heard[1]).result).toEqual({ ready: true, auth: 'code' });
    port.close();
  });
  it('«connect» abre la sesión y enseña el paso que Telegram está pidiendo', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn(async (url: string) => answer(url === '/api/v1/telegram/session'
      ? { enabled: true, active: true, auth: { enabled: true, active: true, step: 'phone' } }
      : { id: '4', result: {} }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '4', method: 'connect', params: {} }));
    expect(fetchImpl).toHaveBeenCalledWith('/api/v1/telegram/session', expect.objectContaining({
      method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-wrgram-client': 'web' },
    }));
    expect(JSON.parse(heard[0])).toEqual({ id: '4', result: true });
    expect(JSON.parse(heard[1])).toEqual({ event: 'state', state: { consent: true, auth: 'phone' } });
    port.close();
  });
  it('«logout» cierra la sesión y devuelve la pantalla de acceso', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn(async (url: string) => answer(url === '/api/v1/telegram/session/logout' ? { ok: true } : { id: '5', result: {} }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '5', method: 'logout', params: {} }));
    expect(fetchImpl).toHaveBeenCalledWith('/api/v1/telegram/session/logout', expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse(heard[0])).toEqual({ id: '5', result: true });
    expect(JSON.parse(heard[1])).toEqual({ event: 'state', state: { ...WELCOME, selfId: '0' } });
    port.close();
  });
  // El navegador no puede inventar una sesión: si el servidor la tiene apagada, lo honesto es decir por qué.
  it('avisa del motivo cuando el servidor tiene el gateway apagado', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn(async () => answer({ enabled: false, reason: 'El cliente web TDLib está desactivado en este servidor.' }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '6', method: 'connect', params: {} }));
    expect(JSON.parse(heard[0])).toEqual({ id: '6', error: 'El cliente web TDLib está desactivado en este servidor.' });
    expect(heard).toHaveLength(1);
    port.close();
  });
  it('«authenticate» viaja por el rpc como cualquier otro verbo, con el valor tal cual', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn(async (_url: string, _init?: Record<string, unknown>) => answer({ id: '7', result: { ready: true } }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '7', method: 'authenticate', params: { value: '+34600111222' } }));
    expect(JSON.parse(String(fetchImpl.mock.calls[0][1]?.body))).toEqual({ id: '7', method: 'authenticate', params: { value: '+34600111222' } });
    expect(heard).toHaveLength(1);
    port.close();
  });
});

// El navegador no reabre un `EventSource` que el servidor rechazó con 401: lo da por muerto para toda
// la vida de la página. Abrir el stream en el arranque —cuando todavía no hay cookie— dejaba al cliente
// web sin otro canal que el primer frame de `connect`, que llega con el paso `starting` y nunca avanza.
describe('el stream de avisos vive con la sesión', () => {
  const session = (active: boolean) => vi.fn(async (url: string) => answer(url === '/api/v1/telegram/session'
    ? { enabled: true, active, ...(active ? { auth: { enabled: true, active: true, step: 'phone' } } : {}) }
    : { id: '1', result: { ready: true, auth: 'phone' } }));

  it('no abre el stream mientras el servidor no confirma una sesión', async () => {
    const sin = FakeSource.opened.length;
    const port = createHttpPort({ fetchImpl: session(false), SourceImpl: FakeSource });
    port.onmessage = () => undefined;
    await port.postMessage(JSON.stringify({ id: '1', method: 'state', params: {} }));
    expect(FakeSource.opened).toHaveLength(sin);
    port.close();
  });
  it('«connect» abre el stream con la cookie de sesión puesta', async () => {
    const antes = FakeSource.opened.length;
    const port = createHttpPort({ fetchImpl: session(true), SourceImpl: FakeSource });
    port.onmessage = () => undefined;
    await port.postMessage(JSON.stringify({ id: '1', method: 'connect', params: {} }));
    const abierto = FakeSource.opened[antes];
    expect(abierto.url).toBe('/api/v1/telegram/updates');
    expect(abierto.init.withCredentials).toBe(true);
    port.close();
  });
  it('una recarga con sesión viva también abre el stream', async () => {
    const antes = FakeSource.opened.length;
    const port = createHttpPort({ fetchImpl: session(true), SourceImpl: FakeSource });
    port.onmessage = () => undefined;
    await port.postMessage(JSON.stringify({ id: '1', method: 'state', params: {} }));
    expect(FakeSource.opened).toHaveLength(antes + 1);
    port.close();
  });
  it('un aviso de auth del stream avanza el paso que la pantalla estaba esperando', async () => {
    const heard: string[] = [];
    const antes = FakeSource.opened.length;
    const port = createHttpPort({ fetchImpl: session(true), SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '1', method: 'connect', params: {} }));
    FakeSource.opened[antes].emit(JSON.stringify({ type: 'auth', auth: { enabled: true, active: true, step: 'code' } }));
    expect(JSON.parse(heard[heard.length - 1])).toEqual({ event: 'state', state: { auth: 'code' } });
    port.close();
  });
  it('«logout» cierra el stream para que la sesión anterior no siga avisando', async () => {
    const antes = FakeSource.opened.length;
    const fetchImpl = vi.fn(async (url: string) => answer(url === '/api/v1/telegram/session/logout'
      ? { ok: true }
      : { enabled: true, active: true, auth: { enabled: true, active: true, step: 'phone' } }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = () => undefined;
    await port.postMessage(JSON.stringify({ id: '1', method: 'connect', params: {} }));
    await port.postMessage(JSON.stringify({ id: '2', method: 'logout', params: {} }));
    expect(FakeSource.opened[antes].closed).toBe(true);
    expect(FakeSource.opened).toHaveLength(antes + 1);
    port.close();
  });
});
```

Estas once reescribieron además dos de las cinco del Task 4, y hay que saberlo para no ejecutar el Task 4
contra el árbol actual: «convierte el state del SSE» (`apps/mobile-ui/src/httpPort.test.ts:39-49`) ya no
emite sobre el stream del constructor sino después de un `connect`, y «envuelve la petición» (:23-27) pasó a
exigir también la cabecera `x-wrgram-client`. El bloque del Task 4 Step 1 es el texto que se vio rojo, no el
que está en el árbol.

- [ ] **Step 2: Rojo** — la roja histórica se vio contra el puerto del Task 4: las seis pruebas de sesión
      fallaban porque `postMessage` no conocía `connect` ni `logout` ni la ruta `/session`, y las cinco del
      stream porque el `EventSource` nacía con el puerto. Esa versión ya no está en el árbol, así que **no es
      re-medible sin rebobinar `httpPort.ts`**; lo que sí se puede medir hoy, y es la prueba de que estas once
      no son vacías, es la batería de mutación del Step 4.

- [ ] **Step 3: Implementar** — así quedó `apps/mobile-ui/src/httpPort.ts` (129 líneas, íntegro):

```typescript
// apps/mobile-ui/src/httpPort.ts
import type { NativePort } from './bridge';

export interface UpdateSource {
  addEventListener(type: 'message', listener: (event: { data: string }) => void): void;
  close(): void;
}

// El puerto no necesita toda la interfaz de `fetch`: le basta con una dirección, un saco de opciones y
// un cuerpo que sepa volverse json. Declararlo así permite probar las rutas sin fabricar un `Response`.
export type HttpFetch = (url: string, init?: Record<string, unknown>) => Promise<{ json(): Promise<unknown> }>;

export interface HttpPortOptions {
  rpcUrl?: string;
  streamUrl?: string;
  fetchImpl?: HttpFetch;
  SourceImpl?: new (url: string, init: { withCredentials: boolean }) => UpdateSource;
}

// `?preview=1` es el andamio de datos sintéticos: instalar allí el puerto dejaría la maqueta
// a merced de una sesión de Telegram que nadie ha pedido.
export function shouldInstallHttpPort(env: { hasNative: boolean; pathname: string; search: string }): boolean {
  if (env.hasNative) return false;
  if (new URLSearchParams(env.search).get('preview') === '1') return false;
  return env.pathname === '/app' || env.pathname.startsWith('/app/');
}

const SESSION_URL = '/api/v1/telegram/session';
const LOGOUT_URL = '/api/v1/telegram/session/logout';
const DISABLED = 'El cliente web TDLib está desactivado en este servidor.';
// `/v1/telegram/rpc` y las dos escrituras de sesión lo piden todo con la cabecera de cliente: el origen
// ya lo comprueba el servidor, y la cookie de sesión solo viaja con `same-origin`.
const WEB_HEADERS = { 'content-type': 'application/json', 'x-wrgram-client': 'web' };
// `state` es la única llamada que la interfaz lanza sin sesión, y `/v1/telegram/rpc` responde 401 con un
// cuerpo que no lleva `id`: el puente lo tiraría y la pantalla aguantaría los 8 s del plazo. Este frame
// es el que `Auth` sabe leer —`access.checked` para salir del arranque y `auth:'welcome'` para el formulario.
const WELCOME = { consent: false, auth: 'welcome', access: { checked: true, allowed: true, blocked: false, expiresAt: 0 } };

export function createHttpPort(options: HttpPortOptions = {}): NativePort & { close(): void } {
  const rpcUrl = options.rpcUrl ?? '/api/v1/telegram/rpc';
  const streamUrl = options.streamUrl ?? '/api/v1/telegram/updates';
  const send: HttpFetch = options.fetchImpl ?? ((url, init) => fetch(url, init as RequestInit));
  const Source = options.SourceImpl ?? (typeof EventSource === 'function'
    ? (EventSource as unknown as new (url: string, init: { withCredentials: boolean }) => UpdateSource)
    : undefined);
  let source: UpdateSource | null = null;
  // La sonda se hace una vez por arranque: el puente pregunta `state` en cada reintento y el servidor
  // limita `/session` a 120 por minuto por dirección. Crear y cerrar sesión la caducan.
  let probe: Promise<Record<string, unknown>> | null = null;
  const port: NativePort & { close(): void } = {
    onmessage: null,
    async postMessage(message: string) {
      const request = JSON.parse(message) as { id: string; method: string; params: Record<string, unknown> };
      const deliver = (answer: Record<string, unknown>) => { port.onmessage?.({ data: JSON.stringify(answer) }); };
      // Crear y cerrar sesión son rutas, no verbos del rpc: el puente http los resuelve aquí porque
      // `connect` y `logout` viajan siempre sin sesión activa, y el rpc la exige antes de mirar el método.
      try {
        if (request.method === 'connect') {
          const session = await postJson(SESSION_URL);
          probe = null;
          if (session.enabled === false) { deliver({ id: request.id, error: reason(session) }); return; }
          ensureStream();
          deliver({ id: request.id, result: true });
          deliver({ event: 'state', state: { consent: true, auth: step(session) } });
          return;
        }
        if (request.method === 'logout') {
          await postJson(LOGOUT_URL);
          probe = null;
          closeStream();
          deliver({ id: request.id, result: true });
          // `selfId` es lo que le dice al puente que la cuenta anterior ya no existe: sin ese cambio
          // mergea el frame sobre los chats del que se acaba de cerrar y se quedan en pantalla.
          deliver({ event: 'state', state: { ...WELCOME, selfId: '0' } });
          return;
        }
        if (request.method === 'state') {
          const session = await sessionProbe();
          if (session.enabled === false) { deliver({ id: request.id, error: reason(session) }); return; }
          if (session.active !== true) { deliver({ id: request.id, result: WELCOME }); return; }
          ensureStream();
        }
        deliver(await rpc(request.id, request.method, request.params));
      } catch {
        deliver({ id: request.id, error: 'El servidor web no respondió. Comprueba tu conexión.' });
      }
    },
    close() { closeStream(); },
  };
  function sessionProbe(): Promise<Record<string, unknown>> {
    if (!probe) probe = fetchJson(SESSION_URL, { method: 'GET' }).catch(error => { probe = null; throw error; });
    return probe;
  }
  async function rpc(id: string, method: string, params: Record<string, unknown>): Promise<Record<string, unknown>> {
    return await fetchJson(rpcUrl, {
      method: 'POST',
      headers: WEB_HEADERS,
      body: JSON.stringify({ id, method, params }),
    });
  }
  async function fetchJson(url: string, init: Record<string, unknown>): Promise<Record<string, unknown>> {
    const response = await send(url, { ...init, credentials: 'same-origin' });
    return await response.json() as Record<string, unknown>;
  }
  async function postJson(url: string): Promise<Record<string, unknown>> {
    return await fetchJson(url, { method: 'POST', headers: WEB_HEADERS, body: '{}' });
  }
  // Un `EventSource` que el servidor rechaza con 401 no se reabre nunca: el navegador lo da por muerto
  // para toda la página. Por eso el stream nace con la sesión y muere con ella, no en el arranque.
  function ensureStream() {
    if (!Source || source) return;
    source = new Source(streamUrl, { withCredentials: true });
    source.addEventListener('message', raw => {
      const event = JSON.parse(raw.data) as { type?: string; state?: unknown; auth?: { step?: string } };
      if (event.type === 'state') port.onmessage?.({ data: JSON.stringify({ event: 'state', state: event.state }) });
      if (event.type === 'auth' && typeof event.auth?.step === 'string') {
        port.onmessage?.({ data: JSON.stringify({ event: 'state', state: { auth: event.auth.step } }) });
      }
    });
  }
  function closeStream() { source?.close(); source = null; }
  return port;
}

const step = (session: Record<string, unknown>) => {
  const auth = session.auth as { step?: string } | undefined;
  return auth?.step ?? 'starting';
};
const reason = (session: Record<string, unknown>) => (typeof session.reason === 'string' ? session.reason : DISABLED);
```

Por el lado del servidor no hay que escribir nada nuevo: las tres rutas de sesión (`apps/api/src/telegram/routes.ts:116`, `:130`, `:150`)
ya estaban, con sus límites —120 por minuto la lectura, 5 cada diez minutos crear sesión, 30 por minuto cerrarla—,
y `authenticate` entra en el rpc como undécimo nombre con su brazo (`apps/api/src/telegram/rpc.ts:13` y `:100`).
Lo que sí hace el puerto es no esperar la sesión en el rpc: `connect` y `logout` se resuelven en el propio
`postMessage` (`apps/mobile-ui/src/httpPort.ts:57`, `:66`) porque viajan siempre sin cookie, y el rpc la exige
antes de mirar el método.

- [ ] **Step 4: Verde y mutación**

Run: `npx vitest run apps/mobile-ui/src/httpPort.test.ts apps/mobile-ui/src/main.test.ts`
Expected: medido 2026-11-24 → `22 passed (22)` (16 + 6).

Run: `node .tools/web-port-muta.mjs`
Expected: medido 2026-11-24 → trece mutaciones, trece rojas, `restaurado = true`, `sha = port:ef5cecc8d952aa6d`.
Cada aguja nombra la prueba que tiene que romperse: borrar la pantalla de acceso deja `3 failed | 19 passed`,
quitar la caché de la sonda o el `closeStream` del `logout` o el `selfId` o los `params` del rpc o el paso de
`connect` o el aviso del gateway apagado dejan `1 failed | 21 passed` cada una, y las tres de cuándo se instala
(`hasNative`, `?preview=1`, el prefijo `/app/`) rompen `main.test.ts` además de `httpPort.test.ts`.

- [ ] **Step 5: Tipos** — `npx tsc -p apps/mobile-ui/tsconfig.json` sin salida; la firma `HttpFetch` existe
      para que `fetchImpl` no obligue a un `Response` de verdad en las pruebas.

- [ ] **Step 6: Commit (pendiente de autorización)** — `git add apps/mobile-ui/src/httpPort.ts apps/mobile-ui/src/httpPort.test.ts apps/api/src/telegram/rpc.ts && git commit -m "Web · sesión de acceso, stream con la cookie y authenticate por rpc"`

---

### Task 6: Persistencia real de la base TDLib (cookie + secreto de entorno)

**Reescrito el 2026-11-24.** Tal como estaba redactado este task (añadir solo `persist` y no borrar
el directorio), el corte no entregaba nada comprobable: la bandera cambiaba un archivo pero ninguna
sesión sobrevivía a un reinicio. Los tres bloqueadores, medidos en el árbol:

1. `tdlib.ts` generaba `databaseEncryptionKey` con `randomBytes(32)` en memoria. La base de un
   proceso anterior se abre solo con la clave con la que se escribió, así que sobrevivir era inútil.
2. La identidad de sesión era un `randomUUID()` nuevo por `create()` (directorio) y un token nuevo
   por `create()` (cookie). Tras reiniciar, la cookie del navegador no coincidía con nada.
3. `dispose()` enviaba `logOut` siempre, sin condiciones. Apagar el gateway revocaba la
   autorización en Telegram, borrase o no la carpeta.

**Decisiones del propietario:** opción A — la cookie del navegador es el índice y el secreto
`WRGRAM_TELEGRAM_DB_KEY` del miniPC es la raíz de la clave. No hay material de clave en disco.

**Files:**
- Modify: `apps/api/src/telegram/config.ts` (`persist`, `dbKey`), `apps/api/src/telegram/tdlib.ts`
  (constructor, `open()`, `resume()`, `dispose({ purge })`), `apps/api/src/telegram/sessions.ts`
  (`init()`, `withCreateLock()`, `capacityFree()`, `create()`, `resolve()`, `destroy()`, `sweep()`, `close()`),
  `apps/api/src/telegram/routes.ts` (`sessionFrom` pasa a `async` y los once usos, GET/POST session)
- Test: `apps/api/src/telegram/config.test.ts`, `tdlib.test.ts`, `sessions.test.ts`, `routes.test.ts`

**Interfaces:**
- Consumes: `TelegramWebConfig` con dos campos nuevos.
- Produces:
  - `TelegramWebConfig.persist: boolean` — solo con `WRGRAM_TELEGRAM_PERSIST=1` **y** un
    `WRGRAM_TELEGRAM_DB_KEY` bien formado (`/^[A-Za-z0-9+/=_-]{16,200}$/`); `dbKey: string | null`
    expone el secreto ya validado.
  - `new TdlibSession(config, tokenHash)` — el directorio es `dataDir/sessions/<tokenHash>` y la
    clave es `HMAC-SHA256(dbKey, tokenHash)` en base64 cuando `persist`, `randomBytes(32)` cuando no.
  - `session.resume(): Promise<TelegramWebAuth>` — espera la primera señal real de TDLib tras abrir
    una base guardada; una base que no cifra con esta clave devuelve `step: 'unsupported'`.
  - `session.dispose({ purge?: boolean })` — sin `purge` explícito, `purge = !config.persist`.
    `purge` manda tanto el `logOut` como el `cleanupDirectory()`.
  - `manager.resolve(token, ip): Promise<TdlibSession | null>` — memoria primero y, con `persist`,
    reapertura desde el disco si `sessions/<hash>/database` existe, respetando los topes bajo el
    mismo lock que `create()`.

- [ ] **Step 1: Pruebas rojas**

```typescript
// config.test.ts:48-57 — la bandera sola no basta
it('activa la persistencia solo con la bandera explícita y un secreto usable', () => {
  expect(readTelegramWebConfig({ ...base }).config?.persist).toBe(false);
  expect(readTelegramWebConfig({ ...base, WRGRAM_TELEGRAM_PERSIST: '1' }).config?.persist).toBe(false);
  const conPersistencia = readTelegramWebConfig({
    ...base, WRGRAM_TELEGRAM_PERSIST: '1', WRGRAM_TELEGRAM_DB_KEY: 's'.repeat(24),
  }).config;
  expect(conPersistencia?.persist).toBe(true);
});
```

```typescript
// tdlib.test.ts:211 y :222-225 — la clave se deriva de la cookie, no del azar del proceso
const clave = (tokenHash: string, config: TelegramWebConfig) =>
  (new TdlibSession(config, tokenHash) as unknown as PersistShadow).encryptionKey;
expect(clave('cookie-1', persistConfig)).toBe(clave('cookie-1', persistConfig));
expect(clave('cookie-1', persistConfig)).not.toBe(clave('cookie-2', persistConfig));
```

```typescript
// sessions.test.ts:122-124 (helpers) y :153-170 (la prueba, dentro del describe
// 'persistencia y revivificación de sesiones'). Es el código del árbol, no un resumen: el borrador
// de este paso escribía `{ factory, cleanupOrphans: false }` y una ip `'1.1.1.1'`, y ninguna de las
// dos cosas llegaron nunca al árbol — `cleanupOrphans` vale por defecto `true` (sessions.ts:63) y
// todas las pruebas de sesiones usan `'127.0.0.1'`.
const secreto = 's'.repeat(24);
const cookieViva = 'abcdefghijklmnopqrstuvwxyz012345';

async function baseEnDisco(dataDir: string, token = cookieViva) {
  await mkdir(join(dataDir, 'sessions', hashSessionToken(token), 'database'), { recursive: true, mode: 0o700 });
}

  it('revive la sesión desde la base guardada cuando la cookie sigue viva', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-persist-'));
    directories.push(dir);
    const session = fakeSession({ enabled: true, active: true, step: 'ready' });
    const fabricados: string[] = [];
    const manager = new TelegramSessionManager({ ...config, dataDir: dir, persist: true, dbKey: secreto }, {
      factory: (tokenHash) => { fabricados.push(tokenHash); return session; },
    });
    await manager.init();
    await baseEnDisco(dir);
    expect(await manager.resolve(null, '127.0.0.1')).toBeNull();
    const revive = await manager.resolve(cookieViva, '127.0.0.1');
    expect(revive).toBe(session);
    expect(fabricados).toEqual([hashSessionToken(cookieViva)]);   // un solo cliente de TDLib
    expect(session.open).toHaveBeenCalledOnce();
    expect(manager.get(cookieViva)).toBe(session);
    await manager.close();
  });
```

```typescript
// routes.test.ts:195-218 — el rpc de arranque revive sin pasar antes por el sondeo, y sin
// persistencia el sondeo tira la base en disco en vez de reabrir el cliente.
  it('revive la sesión desde la base guardada cuando el servidor reinició', async () => {
    const token = 'abcdefghijklmnopqrstuvwxyz012345';
    const cookie = `wrgram_tg=${token}`;
    const { app, session, directory } = await enabledApp({ persist: true });
    await mkdir(join(directory, 'sessions', hashSessionToken(token), 'database'), { recursive: true, mode: 0o700 });
    const rpc = await app.inject({
      method: 'POST', url: '/v1/telegram/rpc',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { id: '1', method: 'chats.list', params: {} },
    });
    expect(rpc.statusCode).toBe(200);
    const sondeo = await app.inject({ method: 'GET', url: '/v1/telegram/session', headers: { cookie } });
    expect(sondeo.json()).toMatchObject({ active: true, auth: { step: 'phone' } });
    expect(String(sondeo.headers['set-cookie'])).toContain(cookie);
    expect(session.resume).toHaveBeenCalledOnce();   // el rpc y el sondeo comparten el registro
    await app.close();

    const sinPersistir = await enabledApp();
    await mkdir(join(sinPersistir.directory, 'sessions', hashSessionToken(token), 'database'), { recursive: true, mode: 0o700 });
    const descartado = await sinPersistir.app.inject({ method: 'GET', url: '/v1/telegram/session', headers: { cookie } });
    expect(descartado.json()).toEqual({ enabled: true, active: false });
    expect(sinPersistir.session.resume).not.toHaveBeenCalled();
    await sinPersistir.app.close();
  });
```

- [ ] **Step 2: Rojo** — Run: `npx vitest run apps/api/src/telegram/config.test.ts apps/api/src/telegram/sessions.test.ts apps/api/src/telegram/tdlib.test.ts apps/api/src/telegram/routes.test.ts` → **15 failed | 31 passed** (medido 2026-11-24 antes de tocar producción).

- [ ] **Step 3: Implementar** — `databaseKey()` y los dos campos en `config.ts`; `encryptionKey` por
  HMAC y `dir` por `tokenHash` en el constructor de `tdlib.ts`; `resume()`; `dispose(options)` con
  `purge` y el `logOut` condicionado a él; en `sessions.ts` el lock compartido, `resolve()` y
  `purgeOnClose()`; en `routes.ts` `sessionFrom` asincrónico sobre `manager.resolve()`.

- [ ] **Step 4: Verde** — el mismo comando → **46 passed**, y `apps/api` entero **81 passed** con
  `npx tsc -p tsconfig.json` limpio (`apps/api` tardó en tener los dos campos nuevos en los tres
  andamios de `TelegramWebConfig` de las pruebas: `persist: false, dbKey: null`).

- [ ] **Step 5: Mutación** — `node .tools/web-persist-muta.mjs`: 17 mutaciones de producción sobre
  `tdlib.ts`, `sessions.ts` y `routes.ts`; las 17 salieron ROJA con el nombre de prueba esperado y
  los tres archivos volvieron a su SHA-256 (`restaurado = true`). Dos de esas agujas existían solo
  porque el rpc del sondeo se movió delante del GET: con el orden antiguo, `sessionFrom` podía
  seguir usando la memoria y la prueba seguía verde.

- [ ] **Step 6: Comprobar el default** — sin bandera ni secreto el árbol se borra en `init()`, cada
  `dispose()` purga y `resolve()` nunca toca el disco, así que `docs/web-tdlib.md` sigue siendo
  cierto; la frase de la persistencia gana la condición del secreto y se re-ancla en el Task 8
  midiendo las citas después de escribir.

- [ ] **Step 7: Commit (pendiente de autorización)**

---

### Task 7: Criba `web-rpc` (de doce a trece) y prueba de mutación

**Files:**
- Create: `.tools/web-rpc.mjs`
- Modify: `.tools/a02-doce.mjs:6-7` (añadir `'web-rpc'` a `NOMBRES` y pasar el comentario de «doce» a «trece»)

**Interfaces:**
- Consumes: `WEB_METHODS`, `HOST_ONLY_METHODS` y el `switch` de `apps/api/src/telegram/rpc.ts` leídos como texto; la lista `METHODS` de `apps/mobile/android/app/src/main/java/cc/webrom/wrgram/BridgePolicy.java`.
- Produces: salida estable con la última línea `web-rpc: brazos=N declarados=N host=N invocados=N servidos=N fuera=N` — medido 2026-11-24: `11 11 7 325 11 307` — y `process.exitCode = 1` si hay brazo huérfano (nombre en el `switch` que no está en `WEB_METHODS`), nombre declarado sin brazo, algún nombre —de cualquiera de las dos listas— que no esté en `BridgePolicy.METHODS`, o un nombre presente a la vez en `WEB_METHODS` y en `HOST_ONLY_METHODS` (las dos listas se excluyen: lo que se responde con `null` no puede tener brazo).

- [ ] **Step 1: Escribir la criba**

```javascript
// .tools/web-rpc.mjs
// Treceava criba: lo que el despachador web declara, lo que tiene brazo, lo que Android registra y lo que
// la interfaz dispara, en una sola línea estable. Salida ordenada y sin marcas de tiempo: se compara byte a byte
// entre pasadas en .tools/a02-doce.mjs.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const rpc = readFileSync('apps/api/src/telegram/rpc.ts', 'utf8');
const lista = nombre => [...(new RegExp(`export const ${nombre} = \\[([\\s\\S]*?)\\] as const`).exec(rpc)?.[1] ?? '')
  .matchAll(/'([a-z][a-zA-Z0-9._]*)'/g)].map(m => m[1]);
const declarados = lista('WEB_METHODS');
const delHost = lista('HOST_ONLY_METHODS');

const switchInicio = rpc.indexOf('switch (method)');
const switchCuerpo = switchInicio < 0 ? '' : rpc.slice(switchInicio, rpc.indexOf('\n  }', switchInicio));
const brazos = [...switchCuerpo.matchAll(/^\s*case '([a-z][a-zA-Z0-9._]*)':/gm)].map(m => m[1]);

const java = readFileSync('apps/mobile/android/app/src/main/java/cc/webrom/wrgram/BridgePolicy.java', 'utf8').split(/\r?\n/);
const registrados = new Set();
for (const fila of java) {
  if (!fila.includes('METHODS') || fila.includes('envelope') || fila.includes('optString("method")')) continue;
  for (const m of fila.matchAll(/"([a-z][a-zA-Z0-9._]*)"/g)) registrados.add(m[1]);
}

const archivos = [];
const walk = dir => { for (const name of readdirSync(dir)) { const p = join(dir, name); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) archivos.push(p); } };
walk('apps/mobile-ui/src');
const invocados = new Set();
for (const file of archivos) {
  for (const m of readFileSync(file, 'utf8').matchAll(/\b(?:request|run|sendRequest)(?:<[^(]*>)?\(\s*'([a-z][a-zA-Z0-9._]*)'/g)) invocados.add(m[1]);
}

const servidos = [...invocados].filter(k => declarados.includes(k));
const hostVivos = [...invocados].filter(k => delHost.includes(k));
const huerfanos = brazos.filter(k => !declarados.includes(k));
const sinBrazo = declarados.filter(k => !brazos.includes(k));
const inventados = [...new Set([...declarados, ...delHost])].filter(k => !registrados.has(k));
const solapadas = declarados.filter(k => delHost.includes(k));

console.log(`web-rpc: brazos=${brazos.length} declarados=${declarados.length} host=${delHost.length} ` +
  `invocados=${invocados.size} servidos=${servidos.length} fuera=${invocados.size - servidos.length - hostVivos.length}`);
let rojo = 0;
const falla = (mensaje, nombres) => { if (nombres.length) { rojo = 1; console.log(`${mensaje}: ${nombres.sort().join(' ')}`); } };
falla('brazo huérfano', huerfanos);
falla('declarado sin brazo', sinBrazo);
falla('fuera de BridgePolicy', inventados);
falla('listas solapadas', solapadas);
process.exitCode = rojo;
```

Run: `node .tools/web-rpc.mjs`
Medido 2026-11-24 (`.tools/logs/a02-3536-consola.log`, pasada 35 y 36, y `.tools/logs/web-rpc-muta-t7.log`, base): `web-rpc: brazos=11 declarados=11 host=7 invocados=325 servidos=11 fuera=307` y exit 0. La predicción original de esta hoja era `brazos=10 declarados=10 … servidos=10 fuera=308`; se quedó corta en uno porque el Task 5b cableó `authenticate` al puente http y con él entró en el `switch` el undécimo brazo declarado. `brazos`, `declarados` y `host` son las cifras que se mueven cuando la criba se pone roja; `invocados`, `servidos` y `fuera` son informativas y solo deben bajar cuando un corte abre familia nueva. Que `servidos=11` iguale el total de `WEB_METHODS` es la medida de que ningún brazo del corte 1 está cableado de más: los once nombres los dispara la interfaz.

- [ ] **Step 2: Prueba de mutación (obligatoria, siete)**

La batería real son siete mutaciones, no las cuatro del diseño: a las cuatro se sumaron los dos sentidos que faltaban por cubrir (declarar un nombre sin brazo y solapar desde la lista del host, no solo desde la web) y una séptima, que es la que vigila el número que el edge promete en `/api/health`. Las aplica `.tools/web-rpc-muta.mjs` sobre `apps/api/src/telegram/rpc.ts` y, desde la séptima, también sobre `apps/edge/src/index.ts`: cada aguja tiene que aparecer exactamente una vez en su archivo o el intento se descarta, hay respaldo en `.tools/web-rpc-muta-backup/`, la restauración ocurre en `finally` y se compara el SHA-256 de los dos archivos (el script sale 3 si la restauración no es exacta). Cada caso tiene que dar exit 1 y contener en la salida, a la vez, la cadena y los contadores que se indican.

Run: `node .tools/web-rpc-muta.mjs`
Medido 2026-11-24 (`.tools/logs/web-rpc-muta-t7.log` y la re-medida del cierre del corte): base verde `brazos=11 declarados=11 host=7 invocados=325 servidos=11 fuera=307` idéntica a la del Step 1 y `mutaciones = 7 · rojas = 7 · restaurado = true · sha = rpc:24086182b542eb3c edge:2c4d98df63d4ba56`, exit 0. Las siete, con la salida observada:

(a) Meter `case 'chat.fantasma': return null;` en el `switch` sin declararlo → «brazo huérfano: chat.fantasma» con `brazos=12 declarados=11 host=7`.
(b) Quitar el brazo de `chat.read` dejándolo declarado → «declarado sin brazo: chat.read» con `brazos=10 declarados=11 host=7`.
(c) Añadir `'chat.fantasma'` a `WEB_METHODS` sin darle brazo → «declarado sin brazo: chat.fantasma», «fuera de BridgePolicy: chat.fantasma» y «salud del edge desfasada: edge promete 11 brazos y el api tiene 12» con `brazos=11 declarados=12 host=7`.
(d) Añadir `'inbox.tabs'` a `WEB_METHODS` sin quitarlo de `HOST_ONLY_METHODS` → «declarado sin brazo: inbox.tabs», «listas solapadas: inbox.tabs» y la misma queja de salud del edge con `brazos=11 declarados=12 host=7`; como la interfaz sí dispara `inbox.tabs`, además `servidos=12 fuera=306`.
(e) Anteponer `'state'` a `HOST_ONLY_METHODS` → «listas solapadas: state» con `host=8` y `fuera=306` (el nombre pasa de no servido a servido por el host).
(f) Cambiar `'send.text'` por `'send.texto'` en `WEB_METHODS` y en su `case` → «fuera de BridgePolicy: send.texto» con `servidos=10 fuera=308`: el nombre inventado deja de contar como superficie servida.
(g) Bajar `const TG_METODOS` (`apps/edge/src/index.ts:117`) de 11 a 10 → «salud del edge desfasada: edge promete 10 brazos y el api tiene 11» con los contadores del api intactos (`brazos=11 declarados=11 host=7 servidos=11 fuera=307`): es la aguja que impide que `/api/health` siga prometiendo una cifra vieja después de un corte nuevo. Por eso el script compara el sha de los dos archivos (`rpc.ts` y `index.ts`) y no solo del primero.

- [ ] **Step 3: Sumar la criba a la docena**

Editar `NOMBRES` en `.tools/a02-doce.mjs:6-7` y pasar el comentario de «doce» a «trece» (`:1`). Run: `node .tools/a02-doce.mjs 35 36`
Medido 2026-11-24 (`.tools/logs/a02-3536-consola.log`): las trece cribas con `node_exit=0` en las dos pasadas y `pasadas 35 vs 36: 13 de 13 byte a byte idénticas`; la línea de la treceava en las dos pasadas es la misma del Step 1. Comparar las dos primeras pasadas tras el cambio es lo que prueba el punto fijo; la 34 ya no es comparable porque el número de cribas cambió.

- [ ] **Step 4: Suite completa y build público**

Run: `npx vitest run` y `node scripts/check-public-build.mjs apps/mobile-ui/dist` (tras `npx vite build` en `apps/mobile-ui`).
Medido 2026-11-24: suite raíz `Test Files 179 passed (179)` y `Tests 2866 passed (2866)` con `node_exit=0` (`.tools/logs/vitest-root-t7.log`); `vite build` en `apps/mobile-ui` `vite_build_exit=0` (`✓ built in 1.13s`, `.tools/logs/vite-mobile-ui-t7.log`); el guardián `Build público validado: 18 archivos sin las credenciales locales conocidas ni el endpoint de Telegram local.` con `node_exit=0` (`.tools/logs/pubbuild-t7.log`). Nota de basale: el 179/2866 sustituye al 172/2.770 que registró beta35; los siete archivos y los noventa y seis pruebas nuevos son del corte web (Tasks 1-6).

- [ ] **Step 5: Commit (pendiente de autorización)**

---

### Task 8: Publicación — `/app/` deja de ser el andamio

**Files:**
- Modify: `apps/web/vite.config.ts` (plugin `mobileUiBundleAtAppPath` `:13-27`, entrada `demo` en `build.rollupOptions.input` `:71-72`), `apps/web/app/index.html` → `apps/web/demo/index.html` (renombrado), `apps/web/src/landing/LandingPage.tsx` (los cinco `href` que apuntaban a `/app/`), `apps/edge/src/index.ts` (`TG_ROUTES`/`TG_METODOS` `:114-117`, `telegramProxy` `:122`, salud `:151`), `docs/web-tdlib.md`, `docs/validation.md`
- Sin cambios, medido: `apps/mobile-ui/vite.config.ts` (ya compila con `base: './'` en su `:10`, así que el bundle funciona montado bajo `/app/`) y `wrangler.jsonc` (el `run_worker_first: ["/api/*"]` de su `:15` ya existía; las variables del túnel son secretos del Worker, no de este archivo)
- Test: `apps/edge/src/index.test.ts` (los cuatro casos del `describe('proxy de cuentas hacia el túnel')`, `:146-190`), `apps/web/src/landing/landing.test.ts` (la landing pública no puede prometer el andamio ni enlazar al cliente real), `scripts/check-public-build.mjs` sigue vigente sin cambios

**Interfaces:**
- Consumes: el túnel `tg.wrgram.webrom.cc` → `http://127.0.0.1:8788` (miniPC en casa), que es **patrimonio del propietario**.
- Produces: `/app/` sirve el bundle de `apps/mobile-ui`; el demo se muda a `/demo/`; `/api/v1/telegram/*` se reenvía al túnel con `CF-Access-Client-Id`/`CF-Access-Client-Secret` desde secretos del Worker; `/api/health` pasa a reportar `telegram: 'rpc'` con el recuento de brazos cableados.

- [ ] **Step 1: Movimiento del andamio** — `apps/web/app/index.html` → `apps/web/demo/index.html` y el input `app` renombrado a `demo`. Lo que **no** se hizo: no hay entrada `app` nueva en Vite. El cliente real no se compila aquí: es el bundle de `apps/mobile-ui`, y `mobileUiBundleAtAppPath()` (`apps/web/vite.config.ts:13`) lo copia a `apps/web/dist/app` en `closeBundle` (`:17`, que remata con el `cpSync` de `:24`) porque Vite vacía `dist` al escribir. El plugin lanza error si falta `apps/mobile-ui/dist/index.html` (`:20-22`), así que el orden de `pnpm build` (mobile-ui antes que web) es una compuerta, no una costumbre. Medido en `apps/web/dist`: `app/index.html` y `demo/index.html` existen, y `demo/index.html` conserva `content="noindex, nofollow"` mientras `index.html` de la landing lleva `content="index, follow"`.

Run: `pnpm build` (mobile-ui → web → `scripts/check-public-build.mjs`)
Expected: `apps/web/dist/app/index.html` existe con el bundle de mobile-ui dentro y `apps/web/dist/demo/index.html` con el del andamio; los dos cribados públicos salen «Build público validado».

- [ ] **Step 2: Prueba roja del proxy en el Worker**

Medido 2026-11-24, la prueba que quedó en el árbol no llama a un `fetchHandler` exportado: espía `globalThis.fetch` y entra por el export default del Worker (`apps/edge/src/index.test.ts:2`), con el entorno del túnel en la constante `tunel` (`:144`). Así está escrita la primera de las cuatro, en `describe('proxy de cuentas hacia el túnel')` (`:146`):

```typescript
// apps/edge/src/index.test.ts:147
it('reenvía el rpc al túnel con el token de Access y sin búfer', async () => {
  const transport = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response('{"id":"1","result":true}', { headers: { 'content-type': 'application/json' } }),
  );
  const response = await worker.fetch(new Request(`${origin}/api/v1/telegram/rpc`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'cf-access-client-id': 'el-del-navegador' },
    body: '{"id":"1","method":"chats.list","params":{}}',
  }), environment(tunel));
  expect(String(transport.mock.calls[0][0])).toBe('https://tg.example/v1/telegram/rpc');
  const init = transport.mock.calls[0][1] as { method: string; headers: Headers; body: ReadableStream };
  expect(init.headers.get('cf-access-client-id')).toBe('id-de-access');   // el del navegador se borra, no se filtra
  expect(await new Response(init.body).text()).toBe('{"id":"1","method":"chats.list","params":{}}');
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('x-accel-buffering')).toBe('no');
});
```

Las otras tres, con su título medido: `:165` «conserva la cookie de sesión y la consulta del transporte» (el SSE viaja con `set-cookie` y la `?consulta` intactos), `:179` «no inventa un túnel ni reenvía métodos que el api no admite» (503 sin `TG_TUNNEL_URL`, 405 con `DELETE`, y ningún `fetch` emitido) y `:198` «la salud solo promete rpc cuando el túnel está configurado».

- [ ] **Step 3: Implementar el proxy** — `telegramProxy()` en `apps/edge/src/index.ts:122`, invocada desde `:156` **antes** de la lista de rutas conocidas, con `url.pathname.replace(/^\/api/, '')` y el `search` conservados, cuerpo y `ReadableStream` reenviados tal cual (SSE sin búfer), `X-Accel-Buffering: no` y `Cache-Control: no-store` en la respuesta, y 503 con «El servidor de cuentas no está accesible ahora.» cuando falte `TG_TUNNEL_URL`. De la petición entrante se borran `host` y las tres cabeceras de Access y las dos `x-forwarded-*` del visitante (`:127`): el edge las vuelve a poner con `cf-connecting-ip`, que es lo que hace creíble el límite por dirección del api.

- [ ] **Step 4: Salud honesta** — `/api/health` devuelve `telegram: 'rpc'` con `methods: TG_METODOS` cuando hay túnel configurado (`apps/edge/src/index.ts:151`) y `{ telegram: 'demo' }` sin la clave `methods` en caso contrario (`:152`); `TG_METODOS` vale 11 (`:117`) y `.tools/web-rpc.mjs` lo compara con `WEB_METHODS`, así que la cifra no puede envejecer sola.

- [ ] **Step 5: End-to-end local (sin el miniPC)**

Run: `pnpm build` y después dos procesos: `node_modules/.bin/wrangler dev --ip 127.0.0.1 --port 8790 --var TG_TUNNEL_URL:http://127.0.0.1:3001` y la API en 3001. El Worker lee el `wrangler.jsonc` de la raíz: no hay uno en `apps/edge`, medido con `ls apps/edge` (solo `node_modules`, `package.json`, `src`, `tsconfig.json`), así que no se le pasa ruta de config. Se navega `http://127.0.0.1:8790/app/`, **no** el dev server de Vite: el andamio de `?preview=1` y el cliente real solo conviven en el `dist` servido por el Worker, y `shouldInstallHttpPort` (`apps/mobile-ui/src/httpPort.ts:21`) monta el puente http según el `pathname` real.

Expected: la pantalla de acceso web real (número → código) en lugar del andamio. **El login lo hace el propietario**: sin sus credenciales se llega hasta el primer paso y se documenta el corte; no se escribe en Telegram sin su permiso expreso. Medido 2026-11-24 contra el Worker en 8790 con la API en 3001 y el navegador fuera de la prueba: `/app/` 200 con el shell de mobile-ui, `/demo/` 200 con `noindex, nofollow`, `/api/health` `{"telegram":"rpc","methods":11}`, `GET /api/v1/telegram/session` `{"enabled":true,"active":false}` y `GET /api/v1/telegram/updates` 401 con `No hay una sesión web activa. Crea una nueva para continuar.` El 200 de `updates` que esperaba este paso anterior solo se da con la cookie de sesión ya puesta, así que la criba del transporte son dos lecturas: 401 en frío y 200 después de que el propietario arranque la sesión.

Con la sesión ya activa, criba de red: en la pestaña Network del navegador, ningún `POST /v1/telegram/rpc` del arranque ni de Ajustes debe llevar `name:"metodo_no_implementado"` en la respuesta. Es la única prueba que cubre **toda** la clase de fallos que `native` abre en la web: las guardas estáticas de Task 1 y Task 5 demuestran los siete nombres del host medidos hoy, y esta lista corta los que la interfaz invente mañana. Lo que aparezca se añade a `HOST_ONLY_METHODS` con su guarda, no se deja pasar.

- [ ] **Step 6: Re-anclaje medido de la documentación** — `docs/web-tdlib.md` (persistencia, bandera nueva, ruta rpc, `/app/`) y un bullet en `docs/validation.md`, midiendo las citas **después** de escribirlas: `node .tools/citas-codigo.mjs <pasada>` y `node .tools/a02-doce.mjs <pasada> <pasada+1>`.

- [ ] **Step 7: Bloque del propietario para el dominio** (se entrega como lista, no se ejecuta). Los nombres de abajo están medidos en el árbol: los del proceso Node salen de `apps/api/src/telegram/config.ts:62-90` y `apps/api/src/index.ts:4-12`, y los del Worker de `apps/edge/src/index.ts:13-15`. Ningún valor va en este documento ni en el repositorio.

  **1 · El túnel, en el miniPC** (Windows: `winget install --id Cloudflare.cloudflared`, o el MSI del sitio de Cloudflare):

  ```powershell
  cloudflared tunnel login
  cloudflared tunnel create wrgram-tg          # deja ~/.cloudflared/<TUNNEL-ID>.json
  cloudflared tunnel route dns wrgram-tg tg-wrgram.webrom.cc
  ```

  En `C:\ProgramData\cloudflared\config.yml` (o `~/.cloudflared/config.yml` antes de instalar el servicio): `tunnel: <TUNNEL-ID>`, `credentials-file: C:\Users\<cuenta>\.cloudflared\<TUNNEL-ID>.json`, y una `ingress` con **exactamente** dos entradas y el catch-all final, porque un hostname sin regla devuelve el 404 del propio cloudflared y eso parece un api caído:

  ```yaml
  ingress:
    - hostname: tg-wrgram.webrom.cc
      service: http://127.0.0.1:8788
    - service: http_status:404
  ```

  `cloudflared service install` lo deja como servicio de Windows (en Linux, `cloudflared service install` genera la unidad de systemd). La cuenta de servicio tiene que poder leer el `creds-file` y escribir en `WRGRAM_TELEGRAM_DATA_DIR`.

  **2 · Access, en el panel de Zero Trust**: una aplicación `wrgram-tg` para el hostname aprobado y una política **Service Auth** que incluya exclusivamente el **Service Token** del Worker (creado en **Access controls > Service credentials > Service Tokens**). Su pareja `Client ID`/`Client Secret` viaja como `CF-Access-Client-Id`/`CF-Access-Client-Secret`; una política *Allow* por correo no autoriza esa petición de máquina. Sin política válida, Access puede devolver 401/403 o redirigir al login y el rpc no recibe JSON. Antes de crear DNS para `tg.wrgram.webrom.cc`, comprobar cobertura TLS: Universal SSL de `webrom.cc` no cubre ese segundo nivel (corrección del 25-11-2026).

  **3 · El proceso Node en el miniPC**, con las variables que lee `readTelegramWebConfig` (todas en el entorno del servicio, o en el `.env` de la raíz que carga `apps/api/package.json:7` con `--env-file-if-exists`):

  - `TELEGRAM_API_ID` y `TELEGRAM_API_HASH` — **sin** prefijo `WRGRAM_` aquí (`config.ts:66-67`); sin ellos la bandera web no arma nada y las rutas de sesión responden su motivo.
  - `WRGRAM_TELEGRAM_WEB=1` — la única forma de que el api importe TDLib y acepte teléfonos.
  - `PORT=8788` y `HOST=127.0.0.1` — `8788` es el puerto que fijó la `ingress`; el host en bucle cerrado es lo que impide que la API sea alcanzable desde la LAN.
  - `WRGRAM_TRUST_PROXY=1` — el edge borra el `x-forwarded-for` del visitante y lo reescribe con `cf-connecting-ip` (`apps/edge/src/index.ts:127-129`), así que con esta bandera los límites por dirección del api miden al visitante y no al túnel.
  - `WRGRAM_WEB_ORIGIN=https://wrgram.webrom.cc` — origen exacto sin barra final (`config.ts:38-46`), o el cookie/CSRF check se queda sin valor configurado.
  - `WRGRAM_TELEGRAM_SECURE_COOKIES=1`, o `NODE_ENV=production`, que ya pone las cookies en Secure (`config.ts:83-85`).
  - `WRGRAM_TELEGRAM_DATA_DIR` — ruta de disco cifrado en el miniPC; si se omite cae en `apps/api/.tdlib` (`config.ts:24`), que no es donde quieres las bases.
  - Persistencia, si se quiere que la sesión sobreviva a un reinicio: `WRGRAM_TELEGRAM_PERSIST=1` **y** `WRGRAM_TELEGRAM_DB_KEY` (secreto de 32 bytes en base64url, `config.ts:52-55` y `:90`). Las dos van juntas; cambiar el clave tira las bases anteriores y el navegador vuelve a pedir el teléfono.
  - Opcionales con default sensato: `WRGRAM_TELEGRAM_SESSION_TTL_MINUTES` (1440), `WRGRAM_TELEGRAM_AUTH_TTL_MINUTES` (15), `WRGRAM_TELEGRAM_MAX_SESSIONS` (20) y `WRGRAM_TELEGRAM_MAX_SESSIONS_PER_IP` (3). Para un cliente de una sola persona, 1 en el segundo.

  Levantarlo de forma persistente es del propietario (servicio con NSSM/Task Scheduler sobre `pnpm --filter @wrgram/api dev`, o `pm2` en Linux). `pnpm start` del api no existe: el único script del paquete es `dev` con `tsx watch`.

  **4 · Secretos del Worker** (desde la raíz del repo, que es donde está `wrangler.jsonc`; `apps/edge` no tiene config propia):

  ```sh
  npx wrangler secret put TG_TUNNEL_URL          # https://tg-wrgram.webrom.cc
  npx wrangler secret put CF_ACCESS_CLIENT_ID    # el App ID del token de servicio
  npx wrangler secret put CF_ACCESS_CLIENT_SECRET
  ```

  No hace falta tocar `wrangler.jsonc`: `run_worker_first: ["/api/*"]` (`:15`) ya estaba, y `/api/v1/telegram/*` entra por ahí.

  **5 · Comprobar y publicar.** Solo con el visto del propietario, `pnpm deploy` —el script `deploy` de la raíz, que es `pnpm check` + `pnpm deploy:check` + `wrangler deploy`—. Ya publicado, `curl https://wrgram.webrom.cc/api/health` debe incluir `{"telegram":"rpc","methods":11}`; `telegram: 'demo'` indica que el Worker no tiene `TG_TUNNEL_URL`, no que la API esté caída. Hay que verificar además `/api/v1/telegram/status`: la salud del Worker no prueba conectividad. DNS, Access y la escritura de secretos también modifican Cloudflare y requieren autorización. Decisión aparte y también del propietario: si el botón público de la landing sigue apuntando a `/demo/` o pasa a `/app/`; mientras no se toque, `apps/web/src/landing/LandingPage.tsx` no enlaza el cliente real.

---

## Compuertas de cierre del lote

Medido 2026-11-24 sobre el árbol con el código de los Task 1 a 7 —incluido el 5b— ya cableado; del Task 8 queda solo el bloque del propietario. Las salidas completas viven en `.tools/logs/`.

- **Suite raíz** — `npx vitest run` → `Test Files 179 passed (179)`, `Tests 2875 passed (2875)`, exit 0 (`compuertas-vitest.log`). Cada prueba del corte se vio roja antes de su verde, salvo las once de Task 5b, cuya roja histórica ya no es re-medible sin revertir el puente; ahí la no-vacuidad la sostiene la batería de mutación de abajo.
- **El cuarteto del api** — `npx vitest run apps/api/src/telegram/config.test.ts apps/api/src/telegram/sessions.test.ts apps/api/src/telegram/tdlib.test.ts apps/api/src/telegram/routes.test.ts` → `46 passed`; `npx vitest run apps/api` entero → `8 passed (8)` archivos, `81 passed (81)`.
- **El puente y el arranque** — `npx vitest run apps/mobile-ui/src/httpPort.test.ts apps/mobile-ui/src/main.test.ts` → `22 passed (22)`; `npx vitest run apps/mobile-ui/src/webScope.test.ts apps/mobile-ui/src/main.test.ts apps/mobile-ui/src/bridge.test.ts` → `3 passed (3)` archivos, `37 passed (37)`.
- **Tipos** — `npx tsc -p tsconfig.json` sin salida en `packages/telegram`, `apps/api`, `apps/edge` y `apps/web` al cierre, y en `apps/mobile-ui` medido en el Task 5b Step 5.
- **Build público** — `pnpm build` exit 0 («Interfaz Android validada: 18 assets locales» y `apps/web/dist` 33 archivos limpios); después `npx wrangler deploy --dry-run --outdir .wrangler/dry-run` exit 0 (41 archivos leídos de `apps/web/dist`) y `node scripts/check-public-build.mjs apps/web/dist .wrangler/dry-run` → 36 archivos sin credenciales. Hace falta recompilar: `web-boot.ts` cambió, y un `dist` viejo seguiría sirviendo el puente anterior.
- **Las trece cribas** — `node .tools/a02-doce.mjs 37 38` → trece `node_exit=0` y `13 de 13 byte a byte idénticas`, con `web-rpc: brazos=11 declarados=11 host=7 invocados=325 servidos=11 fuera=307`. Después de cada edición de prosa de esta hoja se volvió a emparejar —`39 40` al escribir el párrafo de cierre en `docs/validation.md`, `41 42` al anotar los tres `Expected:` envejecidos (Task 1 Step 4, Task 2 Step 6 y Task 3 Step 4), `43 44` y `45 46` al contar los propios re-emparejamientos, `47 48` al escribir los mandos del propietario en el Task 8 Step 7, y `49 50` y `51 52` por el mismo motivo que sigue produciendo parejas: este párrafo se cita a sí mismo— y todas volvieron con trece exit 0 e idénticas byte a byte. La pareja que cierra el libro es la última nombrada aquí, `51 52`, medida sobre el texto que estás leyendo.
- **Las tres baterías de mutación web**, todas con `restaurado = true` y exit 0:
  - `node .tools/web-rpc-muta.mjs` → 7 mutaciones, 7 rojas, `sha = rpc:24086182b542eb3c edge:2c4d98df63d4ba56` (`web-rpc-muta-cierre.log`).
  - `node .tools/web-port-muta.mjs` → 13 mutaciones, 13 rojas, `sha = port:ef5cecc8d952aa6d` (`web-port-muta-cierre.log`).
  - `node .tools/web-persist-muta.mjs` → 17 mutaciones sobre `tdlib.ts`, `sessions.ts` y `routes.ts`, 17 rojas (`web-persist-muta-cierre.log`).
- **Las agujas de esta hoja** — `node .tools/web-plan-agujas.mjs` → `agujas = 80 · fallas = 0`. La sonda cuenta ahora ochenta, no setenta: las diez nuevas son las citas de mandos que ganó el Task 8 Step 7 al escribirse los comandos del túnel, Access y secretos. Y sigue siendo verdad lo que se aprendió escribiéndolas: una referencia al manifiesto de la raíz con número de línea suelto la sonda la resolvió contra los doce manifiestos del repo y la tiró fuera (ocho fallas), así que ese mando se quedó en prosa sin número, que es lo que se puede releer. Medido después de reescribir los bloques del Task 6 Step 1 y de anclar los tres `Expected:`.
- **Lo que ninguna de estas compuertas cubre** — el túnel del miniPC, `WRGRAM_TELEGRAM_WEB=1`, `pnpm deploy` y el CTA público a `/app/` son del propietario (Task 8 Step 7). Hasta entonces `/app/` sirve el andamio de `?preview=1` y nadie ha autenticado una cuenta real: el corte está verde en local, no publicado. Ninguna prueba de este lote escribió en Telegram.

### Actualización de producción · 25-11-2026

El párrafo anterior describe el cierre local del día 24. El día 25 el propietario
aprobó el hostname corregido `tg-wrgram.webrom.cc`, la provisión, la publicación
y el commit sin push. El Worker y el gateway ya están comprobados en producción;
el login real sigue pendiente del propietario. Véase el
[registro de publicación y pruebas](2026-11-25-web-production-checkpoint.md).
