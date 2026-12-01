import { TelegramGatewayError } from './tdlib';
import type { TdValue } from './web-text'; import { recorta } from './web-text';
import { ownerProblem } from './web-account-safety';

/**
 * Los ajustes de notificación que Telegram guarda por tipo de chat: los dos brazos del despacho
 * (`NativeBridge.java:523-524`, implementados en `:1462-1536`) proyectados sobre `ScopeSettings.java`. Hasta
 * esta ronda el brazo de lectura preguntaba solo por los chats privados y devolvía el objeto crudo de TDLib, y el
 * de escritura leía `params.settings` —una clave que la pantalla nunca manda: `NotificationScopesPanel.tsx:177`
 * envía `patch`—. El contrato compartido pide `{scopes,sounds}` con once claves por alcance
 * (`contract.ts:70-72`), el panel rechaza la respuesta que no trae arreglo (`:149`) y la escritura habría
 * sustituido los nueve ajustes por un objeto vacío, que es justo lo que `SetScopeNotificationSettings` hace con
 * lo que reciba: sustituye el entero.
 *
 * **La fusión es la guarda.** `ScopeSettings.java:9-12` lo dice con las mismas palabras que el panel de la web:
 * se parte de lo que Telegram acaba de contestar y solo viaja lo que se tocó. Todo lo demás se copia de la
 * lectura, nunca de un valor de fábrica, así que una clave que la interfaz no gestiona —`use_default_mute_stories`
 * es el caso— no puede escribirse por accidente. Las claves del parche se **rechazan** en vez de ignorarse
 * (`:104-106`): una palabra mal escrita que se descarta en silencio sería un ajuste que no se aplicó.
 *
 * **Qué no viaja de Android.** El cuadro de confirmación de `confirmScope:1537-1550` no tiene copia aquí: en la
 * web la confirmación es el bloque «Cambiará» de la pantalla (`NotificationScopesPanel.tsx:110-121`), que redacta
 * las mismas frases con `scopeSettings.ts` y no dispara la escritura si no hay nada que cambiar. Por el mismo
 * motivo falta la segunda lectura de `:1522`, la que descarta el cambio si el ajuste se movió mientras el usuario
 * leía el diálogo: sin diálogo no hay delay entre la lectura y la escritura, y la fila que se devuelve sale de la
 * releída de `:1526`, que es lo que la pantalla pinta. Las tres lecturas seguidas de `scopeStep:1467-1477` son
 * reales —no hay caché local que pueda adelantarse— y la lista de sonidos es la única que puede faltar sin
 * invalidar la respuesta (`savedSounds:1484-1488`).
 */

/** `ScopeSettings.java:15`: `Integer.MAX_VALUE`, lo que Telegram usa para «indefinido». */
export const SCOPE_MAX_MUTE = 2_147_483_647;
/** `:16-17`: los dos estados que no son un sonido guardado. */
export const SCOPE_DEFAULT_SOUND = '-1';
export const SCOPE_SILENT_SOUND = '0';
/** `:18-19`: sesenta y cuatro sonidos en la lista y sesenta y cuatro caracteres de título. */
export const SCOPE_SOUNDS_MAX = 64;
export const SCOPE_TITLE_MAX = 64;
/** `:20`, con el orden en que `NotificationScopesPanel.tsx:202` pinta las tres tarjetas. */
export const SCOPE_IDS = ['private', 'group', 'channel'] as const;

/** `NativeBridge.java:1496`: un alcance inventado no llega al puente de escritura. */
export const SCOPE_BAD = 'Ese tipo de chat no corresponde a ninguno de los ajustes de Telegram.';
/** `:1474`, `:1483`, `:1533` y `:1535`: la lectura o su proyección fallaron. */
export const SCOPE_READ_FAILED = 'No se pudieron leer los ajustes de notificación de Telegram.';
/** `:1498` y `:1520`: el parche vacío, y el que no cambia nada respecto a lo que Telegram dice. */
export const SCOPE_NOTHING = 'No hay ningún ajuste que cambiar.';
/** `:1503` y `:1504`: se pidió un sonido y no se pudo comprobar la lista de la cuenta. */
export const SCOPE_SOUNDS_FAILED = 'No se pudo comprobar la lista de sonidos que Telegram guarda en esta cuenta.';
/** `ScopeSettings.java:105`: una clave que no está entre las nueve. */
export const SCOPE_BAD_KEY = 'Ese ajuste no corresponde a ninguno de Telegram.';
/** `:124` y `:126`: la duración que no es entera positiva o se sale del tope. */
export const SCOPE_BAD_MUTE = 'La duración del silencio no es válida.';
/** `:127`: el estado y la duración diciendo cosas distintas. */
export const SCOPE_MUTE_CONFLICT = 'El silencio y su duración no coinciden.';
/** `:133`: un conmutador que no es un sí o un no. */
export const SCOPE_NOT_FLAG = 'Alguno de los ajustes de notificación solo admite un sí o un no.';
/** `:141`: un identificador de sonido que no es un entero de hasta diecinueve cifras. */
export const SCOPE_BAD_SOUND = (que: string) => `El identificador del ${que} no es válido.`;
/** `:145`: un sonido que no está entre los que Telegram guarda en esta cuenta. */
export const SCOPE_UNKNOWN_SOUND = 'Ese sonido no está entre los que Telegram guarda en esta cuenta.';

/** Las nueve claves que `ScopeSettings.java:85-89` admite; `storyDefault` queda fuera a propósito. */
export const SCOPE_KEYS = ['muted', 'muteFor', 'sound', 'preview', 'muteStories', 'storySound', 'storyPoster', 'quietPinned', 'quietMentions'] as const;

/** La fila que la pantalla pinta: las once claves de `contract.ts:70`. */
export type WebScopeSettings = {
  scope: string; muted: boolean; muteFor: number; sound: string; preview: boolean; muteStories: boolean;
  storyDefault: boolean; storySound: string; storyPoster: boolean; quietPinned: boolean; quietMentions: boolean;
};

/** La fila de sonido de `contract.ts:71`, con el identificador en texto como en `ScopeSettings.java:46`. */
export type WebNotificationSound = { id: string; title: string; duration: number };

type Invoke = (query: TdValue) => Promise<TdValue>;

function rechazo(mensaje: string): never { throw new TelegramGatewayError(400, mensaje); }

const entero = (valor: unknown, respaldo: number) => (typeof valor === 'number' && Number.isFinite(valor) ? Math.trunc(valor) : typeof valor === 'string' && /^-?\d{1,19}$/.test(valor) ? Math.trunc(Number(valor)) : respaldo);
const bandera = (valor: unknown) => valor === true;
const texto = (valor: unknown, respaldo: string) => {
  if (typeof valor === 'number' && Number.isFinite(valor)) return String(Math.trunc(valor));
  if (typeof valor === 'string' && /^-?\d{1,19}$/.test(valor)) return valor;
  return respaldo;
};

/** `ScopeSettings.java:23-29`: las tres formas que TDLib admite, y ninguna inventada. */
export function scopeLiteral(id: unknown): TdValue | undefined {
  if (id === 'private') return { _: 'notificationSettingsScopePrivateChats' }; // `TdApi.java:57532`
  if (id === 'group') return { _: 'notificationSettingsScopeGroupChats' }; // `:57557`
  if (id === 'channel') return { _: 'notificationSettingsScopeChannelChats' }; // `:57582`
  return undefined;
}

/** `ScopeSettings.java:47-62`: el mudo sale del tiempo restante, no de un campo propio, y los sonidos viajan en texto. */
export function scopeRow(id: string, value: TdValue | undefined): WebScopeSettings | undefined {
  if (!SCOPE_IDS.includes(id as (typeof SCOPE_IDS)[number]) || !value) return undefined;
  const muteFor = entero(value.mute_for, 0);
  return {
    scope: id,
    muted: muteFor > 0,
    muteFor: Math.max(0, muteFor),
    sound: texto(value.sound_id, SCOPE_SILENT_SOUND),
    preview: bandera(value.show_preview),
    muteStories: bandera(value.mute_stories),
    storyDefault: bandera(value.use_default_mute_stories),
    storySound: texto(value.story_sound_id, SCOPE_SILENT_SOUND),
    storyPoster: bandera(value.show_story_poster),
    quietPinned: bandera(value.disable_pinned_message_notifications),
    quietMentions: bandera(value.disable_mention_notifications),
  };
}

/** `ScopeSettings.java:64-77`: `-1` y `0` son estados, no candidatos; el título se recorta como lo recorta `NativeSnapshot.limit`. */
export function scopeSounds(list: TdValue | undefined): WebNotificationSound[] {
  const rows: WebNotificationSound[] = [];
  for (const sound of (Array.isArray(list?.notification_sounds) ? list!.notification_sounds : []) as TdValue[]) {
    if (!sound || rows.length >= SCOPE_SOUNDS_MAX) continue;
    const id = texto(sound.id, '');
    if (!id || id === SCOPE_DEFAULT_SOUND || id === SCOPE_SILENT_SOUND || id.startsWith('-')) continue;
    rows.push({ id, title: recorta(typeof sound.title === 'string' ? sound.title : '', SCOPE_TITLE_MAX), duration: Math.max(0, entero(sound.duration, 0)) });
  }
  return rows;
}

/** `ScopeSettings.java:79-83`: los identificadores elegibles con los que se contrasta el parche. */
export const scopeAllowed = (sounds: WebNotificationSound[]) => sounds.map((sound) => sound.id);

/** `ScopeSettings.java:85-89`, en forma de lista para que la pantalla y el gateway compartan las nueve. */
export const scopeKnown = (clave: string) => (SCOPE_KEYS as readonly string[]).includes(clave);

/** `ScopeSettings.java:119-129`: el mismo contrato que el silencio de un chat —estado y duración no pueden contradecirse—. */
export function scopeMuteFor(patch: TdValue): number {
  const bruto = patch.muteFor;
  const estado = patch.muted;
  if (bruto === undefined) return estado === true ? SCOPE_MAX_MUTE : 0;
  if (typeof bruto !== 'number' || !Number.isInteger(bruto) || bruto < 0 || bruto > SCOPE_MAX_MUTE) rechazo(SCOPE_BAD_MUTE);
  if (estado !== undefined && bandera(estado) !== (bruto > 0)) rechazo(SCOPE_MUTE_CONFLICT);
  return bruto;
}

/** `ScopeSettings.java:131-135`: sin el nombre del campo en el texto, para que la frase no se duplique en los dos lados. */
export function scopeFlag(patch: TdValue, clave: string): boolean {
  if (typeof patch[clave] !== 'boolean') rechazo(SCOPE_NOT_FLAG);
  return patch[clave] === true;
}

/** `ScopeSettings.java:137-146`: `-1`, `0` o un sonido que Telegram confirmó que existe en esta cuenta. */
export function scopeSound(value: unknown, ids: string[], que: string): string {
  if (value === undefined || value === null || value === '') rechazo(`Falta el ${que}.`);
  const id = typeof value === 'number' && Number.isFinite(value) ? String(Math.trunc(value)) : typeof value === 'string' ? value : '';
  if (!/^-?\d{1,19}$/.test(id)) rechazo(SCOPE_BAD_SOUND(que));
  if (id === SCOPE_DEFAULT_SOUND || id === SCOPE_SILENT_SOUND) return id;
  if (Number(id) > 0 && ids.includes(id)) return id;
  rechazo(SCOPE_UNKNOWN_SOUND);
}

/**
 * `ScopeSettings.java:99-117`: el parche aplicado sobre la lectura fresca, clave por clave. El objeto que sale es
 * el cable de TDLib (`TdApi.java:75627`), con sus nueve campos y `use_default_mute_stories` copiado de lo leído.
 */
export function scopeMerge(current: TdValue, patch: TdValue, ids: string[]): TdValue {
  const names = Object.keys(patch);
  if (!names.length || !current) rechazo(SCOPE_NOTHING);
  for (const clave of names) if (!scopeKnown(clave)) rechazo(SCOPE_BAD_KEY); // `:104-106`
  const muteFor = patch.muteFor !== undefined || patch.muted !== undefined ? scopeMuteFor(patch) : Math.max(0, entero(current.mute_for, 0));
  return {
    _: 'scopeNotificationSettings',
    mute_for: muteFor,
    sound_id: patch.sound !== undefined ? scopeSound(patch.sound, ids, 'sonido de los mensajes') : texto(current.sound_id, SCOPE_SILENT_SOUND),
    show_preview: patch.preview !== undefined ? scopeFlag(patch, 'preview') : bandera(current.show_preview),
    use_default_mute_stories: bandera(current.use_default_mute_stories),
    mute_stories: patch.muteStories !== undefined ? scopeFlag(patch, 'muteStories') : bandera(current.mute_stories),
    story_sound_id: patch.storySound !== undefined ? scopeSound(patch.storySound, ids, 'sonido de las historias') : texto(current.story_sound_id, SCOPE_SILENT_SOUND),
    show_story_poster: patch.storyPoster !== undefined ? scopeFlag(patch, 'storyPoster') : bandera(current.show_story_poster),
    disable_pinned_message_notifications: patch.quietPinned !== undefined ? scopeFlag(patch, 'quietPinned') : bandera(current.disable_pinned_message_notifications),
    disable_mention_notifications: patch.quietMentions !== undefined ? scopeFlag(patch, 'quietMentions') : bandera(current.disable_mention_notifications),
  };
}

/** `ScopeSettings.java:231-238`: las nueve claves comparadas una por una; lo que no difiere no se escribe. */
export function scopeSame(a: TdValue, b: TdValue): boolean {
  const contadores = ['mute_for', 'sound_id', 'story_sound_id'];
  const conmutadores = ['show_preview', 'use_default_mute_stories', 'mute_stories', 'show_story_poster', 'disable_pinned_message_notifications', 'disable_mention_notifications'];
  return contadores.every((campo) => entero(a?.[campo], 0) === entero(b?.[campo], 0))
    && conmutadores.every((campo) => bandera(a?.[campo]) === bandera(b?.[campo]));
}

/**
 * `NativeBridge.java:1462-1489`: los tres alcances se leen uno tras otro —no hay caché local que pueda
 * adelantarse— y la lista de sonidos solo aporta nombres: si falla, `:1486` contesta con la lista vacía porque los
 * dos estados (`-1` y `0`) siguen siendo válidos. La guarda de `:1464` es `ownerGuard`, que vive en el brazo.
 */
export async function scopesRead(invoke: Invoke): Promise<{ scopes: WebScopeSettings[]; sounds: WebNotificationSound[] }> {
  const scopes: WebScopeSettings[] = [];
  for (const id of SCOPE_IDS) {
    const value = await invoke({ _: 'getScopeNotificationSettings', scope: scopeLiteral(id) as TdValue }); // `TdApi.java:134086`
    const row = scopeRow(id, value);
    if (row) scopes.push(row);
  }
  let sounds: WebNotificationSound[] = [];
  try {
    sounds = scopeSounds(await invoke({ _: 'getSavedNotificationSounds' })); // `TdApi.java:134028`
  } catch {
    sounds = [];
  }
  return { scopes, sounds };
}

/**
 * `NativeBridge.java:1490-1528`: la cuenta cambiada responde `false` (`:1493-1494`) y no un error —la barra de
 * Android sigue ahí—; se lee fresco, se funde, y si el parche pedía un sonido hace falta la lista de la cuenta
 * para poder afirmarlo (`:1500-1504`). Después `setScopeNotificationSettings` (`TdApi.java:155204`) escribe el
 * objeto entero y la fila que se devuelve sale de la releída, igual que en `:1526`.
 */
export async function scopeSave(invoke: Invoke, params: TdValue, owner: string): Promise<WebScopeSettings | false> {
  if (params.accountId !== undefined) {
    const problem = ownerProblem(params.accountId, owner);
    if (problem !== 'ok') return false;
  }
  const literal = scopeLiteral(params.scope);
  if (!literal) rechazo(SCOPE_BAD);
  const patch = (params.patch && typeof params.patch === 'object' ? params.patch : undefined) as TdValue | undefined;
  if (!patch || !Object.keys(patch).length) rechazo(SCOPE_NOTHING); // `:1497-1498`
  const current = await invoke({ _: 'getScopeNotificationSettings', scope: literal });
  let ids: string[] = [];
  if (patch.sound !== undefined || patch.storySound !== undefined) {
    try {
      ids = scopeAllowed(scopeSounds(await invoke({ _: 'getSavedNotificationSounds' })));
    } catch {
      rechazo(SCOPE_SOUNDS_FAILED); // `:1504`: aquí la lista no es ornamento, es la guarda del identificador.
    }
  }
  const next = scopeMerge(current, patch, ids);
  if (scopeSame(current, next)) rechazo(SCOPE_NOTHING); // `:1520`
  await invoke({ _: 'setScopeNotificationSettings', scope: literal, notification_settings: next });
  const updated = await invoke({ _: 'getScopeNotificationSettings', scope: literal });
  const row = scopeRow(String(params.scope), updated);
  if (!row) rechazo(SCOPE_READ_FAILED); // `:1533`
  return row;
}
