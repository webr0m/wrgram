import { EMPTY, type State } from './contract'; import { mediaHrefWithTag } from './web-build';
export type NativePort = { postMessage(message: string): void; onmessage: ((event: { data: string }) => void) | null };
declare global { interface Window { WRGramNative?: NativePort; WRGRAM_MEDIA_BASE?: string } }
let state = EMPTY;
let stateRevision = 0;
let initialRequest: Promise<void> | undefined;
const listeners = new Set<() => void>();
let serial = 0;
const pending = new Map<string, { resolve(value: unknown): void; reject(error: Error): void; timer: ReturnType<typeof setTimeout> }>();
export const native = typeof window !== 'undefined' && !!window.WRGramNative; // El módulo también se carga en Node con las pruebas del puerto, donde no hay ventana.
let designTransport: ((method: string, params: Record<string, unknown>) => Promise<unknown>) | undefined;
export function installDesignTransport(transport: typeof designTransport) { if (import.meta.env.DEV) designTransport = transport; }
export function acceptState(next: State) { state = next; for (const listener of listeners) listener(); }
export const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const snapshot = () => state;
// El nativo deja la respuesta pendiente mientras la persona está en un selector del sistema,
// la cámara, un permiso de Android o un diálogo de confirmación: 35 s no es un plazo real —y `voice.finish` sube además las bytes de la toma.
const USER_DRIVEN = new Set([
  'attachment.pick', 'attachment.camera', 'attachment.album', 'attachment.videoNote', 'attachment.videoNote.record', 'attachment.photos.permission',
  'account.photo.pick', 'account.photo.delete', 'chat.photo.pick', 'chat.photo.delete', 'media.export', 'bot.menu.open',
  'story.create.photo', 'story.create.video',
  'contacts.import', 'contacts.add', 'contacts.sync.set', 'contacts.sync.now',
  'share.location', 'location.live.start', 'voice.start', 'voice.finish', 'bot.button', 'security.lock',
  'folders.link', 'folders.join', 'folders.links.edit',
  'chat.invite', 'chat.subscription.create', 'chat.transfer', 'groups.member.ban', 'groups.member.unban', 'groups.member.restrict',
  // Cambiar el nombre o la descripción de una comunidad se pregunta en un `Dialogs` nativo antes de
  // escribir: con el plazo corto la persona seguiría leyendo el diálogo mientras la promesa muere.
  'chat.info.set',
  // Escribe en Telegram solo después de que la persona lea un `Dialogs` nativo: el plazo corto
  // abandonaría la solicitud mientras el diálogo sigue abierto y la respuesta llegaría tarde.
  'chat.invitelink.create', 'chat.invitelink.edit', 'chat.invitelink.revoke', 'chat.request.answer',
  'folders.links.delete', 'chat.paidMessages.set', 'send.paidMedia',
  'groups.member.promote', 'groups.member.demote', 'groups.permissions.set',
  // Añadir gente se confirma en un `Dialogs` nativo y después se pregunta a Telegram de una en una:
  // con el plazo corto la cola quedaría colgada mientras la persona mira la lista.
  'groups.member.add',
  'chat.bot.add', 'chat.bot.remove', 'bot.delete',
  'message.react.paid', 'payments.stars.confirm', 'link.open', 'message.link', 'telegram.link',
  'stars.subscription.cancel', 'stars.subscription.resume', 'stars.subscription.reuse', 'stars.withdraw', 'stars.ads.url',
  'premium.gift.apply', 'chat.boost.apply',
  'privacy.unblock',
  'privacy.autoDelete.set', 'chat.autoDelete.set',
  'chat.report', 'message.report',
  'sponsored.report',
  'chat.safety.dismiss', 'notify.scope.save',
  // El reintento con espera pendiente y el descartado abren un `Dialogs`; el alto responde en cuanto
  // TDLib acepta el reenvío, pero comparte handler y la guarda transversal lo exige listado.
  'message.retry', 'message.unsent.delete',
  'gifts.send', 'gifts.sell', 'gifts.delete', 'gifts.upgrade', 'gifts.transfer',
  // Unirse y salir se confirman en un `Dialogs` nativo antes de escribir, y Telegram puede devolver
  // una aprobación de bot de seguridad: con el plazo corto la promesa moriría con el diálogo abierto.
  'chat.join', 'chat.leave',
]);
const STORAGE_SCAN = new Set(['storage.details', 'storage.optimize']); const IMPORT_COPY = new Set(['attachment.pick', 'attachment.album', 'share.import']); // Copiar gigas al almacén privado puede pasar de los 300 s del diálogo.
// Cada fase nativa de CT puede tardar 25 s: propiedades, lectura/lectores e hidratación concurrente.
const READ_RECEIPT = new Set(['message.readDate', 'message.viewers']); const CHANNEL_FEED = new Set(['feed.channels']); const BOT_API = new Set(['bot.save', 'bot.publish', 'bot.edit', 'bot.pin', 'bot.unpin']); // El feed recorre hasta 25 canales y cada búsqueda puede ser un viaje de red aparte; las de bot además hacen un viaje HTTPS al servicio de la Bot API desde el gateway, y `BotApi.java:33-36` le da 10 s de conexión y 15 de lectura con dos viajes por orden.
const WEB_TRANSFERS = new Set(['attachment.pick', 'attachment.album', 'attachment.videoNote', 'share.import']); const browserTransfer = (method: string) => typeof window !== 'undefined' && !!window.WRGRAM_MEDIA_BASE && !window.WRGRAM_MEDIA_BASE.includes('appassets.androidplatform.net') && WEB_TRANSFERS.has(method);
export const requestTimeoutMs = (method: string) => browserTransfer(method) ? 24 * 60 * 60 * 1000 : IMPORT_COPY.has(method) ? 900000 : READ_RECEIPT.has(method) ? 120000 : USER_DRIVEN.has(method) ? 300000 : CHANNEL_FEED.has(method) ? 120000 : STORAGE_SCAN.has(method) ? 130000 : BOT_API.has(method) ? 120000 : 35000;
export function request<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
  return sendRequest(method, params, requestTimeoutMs(method));
}

function sendRequest<T>(method: string, params: Record<string, unknown>, timeout: number): Promise<T> {
  // Los comandos se resaltan en el editor. Telegram los detecta al enviar y TDLib
  // solo permite especificar manualmente las entidades de formato del mensaje.
  if (Array.isArray(params.entities)) params = { ...params, entities: params.entities.filter(entity => entity?.type !== 'botCommand') };
  const port = window.WRGramNative;
  if (!port && import.meta.env.DEV && designTransport) return designTransport(method, params) as Promise<T>;
  if (!port) return Promise.reject(new Error('Disponible en la aplicación Android. Esta vista no conecta una cuenta.'));
  const id = String(++serial);
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error('No se confirmó la operación. Comprueba su estado antes de repetirla.')); }, timeout);
    pending.set(id, { resolve: value => resolve(value as T), reject, timer });
    try {
      port.postMessage(JSON.stringify({ id, method, params }));
    } catch (error) {
      clearTimeout(timer);
      pending.delete(id);
      reject(error);
    }
  });
}

function applyNativeState(next: Partial<State>, full = false, authoritative = false) {
  stateRevision++;
  if (next.access?.checked && !next.access.allowed) {
    acceptState({
      ...EMPTY, auth: 'age', access: next.access,
      appearance: next.appearance ?? state.appearance,
      security: next.security ?? EMPTY.security,
      version: next.version ?? state.version,
      platform: next.platform ?? state.platform,
    });
    return;
  }
  const accountChanged = next.selfId !== undefined && next.selfId !== state.selfId;
  const base = authoritative && !accountChanged ? state : full || accountChanged ? EMPTY : state;
  acceptState({ ...base, ...next, startupError: undefined });
}

export function refreshInitialState(): Promise<void> {
  if (initialRequest) return initialRequest;
  const revision = stateRevision;
  if (!state.access.checked && state.startupError) acceptState({ ...state, startupError: undefined });
  initialRequest = sendRequest<State>('state', {}, 8_000).then(next => {
    if (next?.access?.checked !== true) throw new Error('Estado inicial incompleto');
    if (stateRevision === revision || !state.access.checked) applyNativeState(next, true);
  }).catch(() => {
    if (!state.access.checked) acceptState({ ...state, startupError: 'No se pudo iniciar WRGram. Vuelve a intentarlo.' });
  }).finally(() => { initialRequest = undefined; });
  return initialRequest;
}

if (typeof window !== 'undefined' && window.WRGramNative) { // El puerto web se importa también en Node (`httpPort.test.ts`), donde no hay ventana que instalar.
  window.WRGramNative.onmessage = event => {
    try {
      const data = JSON.parse(event.data);
      if (data.event === 'state' && data.state && typeof data.state === 'object') { applyNativeState(data.state, false, data.snapshot === true); return; } if(data.event==='keyboard.attachment'){deliverKeyboardContent(data);return;}
      const item = pending.get(data.id); if (!item) return;
      clearTimeout(item.timer); pending.delete(data.id);
      if (data.error) item.reject(new Error(data.error)); else item.resolve(data.result);
    } catch { /* Reject malformed native data without executing it. */ }
  };
  void refreshInitialState();
}
// La marca de la compilación viaja en la URL porque un `<img>` no puede poner cabeceras. Solo en la web: el
// host del puente nativo es el `WebView` de Android, que no tiene log que leer ni conoce el nombre del bundle.
export const mediaUrl = (id: number) => { const base = window.WRGRAM_MEDIA_BASE || 'https://appassets.androidplatform.net'; return base === 'https://appassets.androidplatform.net' ? `${base}/media/${id}` : mediaHrefWithTag(base, id); };
export interface KeyboardContent {owner:string;chat:string;topic?:number;item?:{token:string;name:string;size:number;mime?:string};error?:string}
const keyboardListeners=new Set<(content:KeyboardContent)=>void>();
export function subscribeKeyboardContent(listener:(content:KeyboardContent)=>void){keyboardListeners.add(listener);return()=>{keyboardListeners.delete(listener);};}
function deliverKeyboardContent(value:KeyboardContent){
  if(typeof value.owner!=='string'||typeof value.chat!=='string')return;
  if(value.item&&(typeof value.item.token!=='string'||typeof value.item.name!=='string'||typeof value.item.size!=='number'))return;
  if(!keyboardListeners.size&&value.item){void request('attachment.discard',{token:value.item.token}).catch(()=>{});return;}
  for(const listener of keyboardListeners)listener(value);
}
