import { TelegramGatewayError, extractContent } from './tdlib';
import { recorta, type TdValue } from './web-text';

/**
 * Las pantallas de Telegram Business mandan campos sueltos —`shortcutId`, `recipients`, `schedule`,
 * `intervals`, `rights`— y nunca el objeto TDLib ya hecho: quien lo arma es el puente, igual que hace
 * `BusinessPolicy.java` en Android. Dejar que el visitante traiga el objeto construido sería darle a
 * elegir a él qué le escribe a su cuenta, y ahí la lista cerrada de métodos no sirve de nada.
 */
const fail: (message: string) => never = (message) => { throw new TelegramGatewayError(400, message); };

/** Los topes de `BusinessPolicy`: son los que Telegram acepta, no los que WRGram prefiere. */
export const BUSINESS_NAME = 32;
export const BUSINESS_TEXT = 4096;
export const BUSINESS_TITLE = 64;
export const BUSINESS_ZONE = 64;
export const BUSINESS_ADDRESS = 64;
export const BUSINESS_INTERVALS = 60;
export const BUSINESS_LINK = 256;
export const BUSINESS_MINUTE = 10_080;
export const INACTIVITY_DAYS = [7, 14, 21, 28];
/** `BusinessPolicy.rightKeys`, en el orden con el que la pantalla pinta la lista. */
export const RIGHT_KEYS = [
  'canReply', 'canReadMessages', 'canDeleteSentMessages', 'canDeleteAllMessages', 'canEditName', 'canEditBio',
  'canEditProfilePhoto', 'canEditUsername', 'canViewGiftsAndStars', 'canSellGifts', 'canChangeGiftSettings',
  'canTransferAndUpgradeGifts', 'canTransferStars', 'canManageStories',
];
const RIGHT_FIELDS: Record<string, string> = {
  canReply: 'can_reply', canReadMessages: 'can_read_messages', canDeleteSentMessages: 'can_delete_sent_messages',
  canDeleteAllMessages: 'can_delete_all_messages', canEditName: 'can_edit_name', canEditBio: 'can_edit_bio',
  canEditProfilePhoto: 'can_edit_profile_photo', canEditUsername: 'can_edit_username',
  canViewGiftsAndStars: 'can_view_gifts_and_stars', canSellGifts: 'can_sell_gifts',
  canChangeGiftSettings: 'can_change_gift_settings', canTransferAndUpgradeGifts: 'can_transfer_and_upgrade_gifts',
  canTransferStars: 'can_transfer_stars', canManageStories: 'can_manage_stories',
};

const limit = recorta; // desde HH la marca es la de `NativeSnapshot.limit`: seis campos de pantalla (`NativeBridge.java:4255`, `:4275`, `NativeSnapshot.java:249`, `:250`, `:245`) y ninguno de escritura
const str = (value: unknown) => (value === undefined || value === null ? '' : String(value));

/** `BusinessPolicy.text`: lo que no viene se lee vacío; lo que se pasa del tope se rechaza nombrándolo. */
export function businessText(value: unknown, maximum: number, label: string): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') fail('Los parámetros de la operación no son válidos.');
  if (value.length > maximum) fail(`${label} no puede superar ${maximum} caracteres.`);
  return value;
}

/** `BridgePolicy.text`: aquí el campo es obligatorio, y el largo se respeta sin recortar. */
export function requiredText(value: unknown, maximum: number): string {
  if (typeof value !== 'string' || value.length > maximum) fail('Invalid text');
  return value;
}

/** `BusinessPolicy.name`: entre uno y treinta y dos caracteres, sin espacios de sobra. */
export function quickName(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > BUSINESS_NAME) {
    fail(`El nombre de la respuesta rápida debe tener entre 1 y ${BUSINESS_NAME} caracteres.`);
  }
  return value.trim();
}

/** `BusinessPolicy.inactivityDays`: Telegram solo admite estos cuatro valores. */
export function inactivityDays(value: unknown): number {
  const days = Number(value);
  if (!INACTIVITY_DAYS.includes(days)) fail(`Telegram solo acepta ${INACTIVITY_DAYS.join(', ')} días de inactividad.`);
  return days;
}

/** `BusinessPolicy.recipients`: los cuatro filtros que ofrece Telegram; lo demás, apagado. */
export function recipientsInput(value: TdValue | undefined): TdValue {
  const on = (key: string) => value?.[key] === true;
  return {
    _: 'businessRecipients', chat_ids: [], excluded_chat_ids: [], exclude_selected: false,
    select_existing_chats: on('existing'), select_new_chats: on('newChats'),
    select_contacts: on('contacts'), select_non_contacts: on('nonContacts'),
  };
}

/** `recipientsDto`: la vuelta, con las cuatro casillas marcadas como Telegram las tiene. */
export function recipientsDto(value: TdValue | null | undefined): TdValue {
  if (!value) return {};
  return {
    existing: value.select_existing_chats === true, newChats: value.select_new_chats === true,
    contacts: value.select_contacts === true, nonContacts: value.select_non_contacts === true,
  };
}

/** `BusinessPolicy.schedule`: siempre, fuera de horario, o un periodo con su principio y su fin. */
export function awaySchedule(params: TdValue): TdValue {
  const kind = businessText(params.schedule, 12, 'El tipo de horario');
  if (kind === 'custom') {
    const start = Number(params.startDate ?? -1), end = Number(params.endDate ?? -1);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < 0 || end <= start) {
      fail('La fecha de fin debe ser posterior a la de inicio.');
    }
    return { _: 'businessAwayMessageScheduleCustom', start_date: start, end_date: end };
  }
  if (kind === 'outside') return { _: 'businessAwayMessageScheduleOutsideOfOpeningHours' };
  return { _: 'businessAwayMessageScheduleAlways' };
}

/** `BusinessPolicy.intervals`: hasta sesenta tramos, todos dentro de la semana y con fin después del inicio. */
export function openingHours(value: unknown): TdValue[] {
  if (!Array.isArray(value)) fail('Falta la lista de horarios.');
  if (value.length > BUSINESS_INTERVALS) fail('Demasiados tramos de horario.');
  return value.map(item => {
    const start = Number(item?.startMinute ?? -1), end = Number(item?.endMinute ?? -1);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > BUSINESS_MINUTE) {
      fail('Cada tramo debe tener inicio y fin dentro de la semana y duración mayor que cero.');
    }
    return { _: 'businessOpeningHoursInterval', start_minute: start, end_minute: end };
  });
}

/** `BusinessPolicy.botRights`: las catorce casillas, apagadas salvo que la pantalla diga lo contrario. */
export function botRights(value: TdValue | undefined): TdValue {
  const source = value ?? {};
  return {
    _: 'businessBotRights',
    ...Object.fromEntries(RIGHT_KEYS.map(key => [RIGHT_FIELDS[key], source[key] === true])),
  } as TdValue;
}

/** `rightsDto`: las mismas catorce, dichas en el nombre que usa la interfaz. */
export function rightsDto(rights: TdValue | null | undefined): TdValue {
  return Object.fromEntries(RIGHT_KEYS.map(key => [key, rights?.[RIGHT_FIELDS[key]] === true]));
}

/** `linkDto`: el enlace de chat con el texto plano de Telegram y sus vistas. */
export function businessLinkDto(link: TdValue): TdValue {
  return {
    link: str(link.link), title: limit(str(link.title), BUSINESS_TITLE),
    text: limit(str(link.text?.text), BUSINESS_TEXT), views: Number(link.view_count) || 0,
  };
}

/** `businessBotDto`: qué bot tiene conectado la cuenta, con lo que Telegram sabe de la conexión. */
export function businessBotDto(info: TdValue, botName = ''): TdValue {
  const bot = info?.bot;
  const value: TdValue = bot ? { configured: true, botUserId: String(bot.bot_user_id ?? '0') } : { configured: false };
  if (bot && botName) value.name = limit(botName, 96);
  if (bot) {
    value.recipients = recipientsDto(bot.recipients);
    value.rights = rightsDto(bot.rights);
  }
  value.connectionDate = Number(info?.connection_date) || 0;
  value.deviceModel = str(info?.device_model);
  value.location = str(info?.location);
  return value;
}

/**
 * El tramo de `accountProfile` que proyecta `businessInfo`: la interfaz prefiere de aquí sus formularios, y
 * sin él los paneles arrancarían vacíos aunque Telegram ya tuviera saludo, ausencia u horario.
 */
export function businessProfileDto(business: TdValue): TdValue {
  const value: TdValue = {
    nextOpenIn: Number(business.next_open_in) || 0, nextCloseIn: Number(business.next_close_in) || 0,
    address: str(business.location?.address),
  };
  const hours = business.opening_hours ?? business.local_opening_hours;
  if (hours) {
    value.timeZoneId = str(hours.time_zone_id);
    value.hours = (hours.opening_hours ?? []).map((item: TdValue) => ({ startMinute: Number(item.start_minute) || 0, endMinute: Number(item.end_minute) || 0 }));
  }
  const greeting = business.greeting_message_settings;
  if (greeting) {
    value.greeting = {
      shortcutId: String(greeting.shortcut_id ?? '0'), inactivityDays: Number(greeting.inactivity_days) || 0,
      recipients: recipientsDto(greeting.recipients),
    };
  }
  const away = business.away_message_settings;
  if (away) {
    const schedule = away.schedule;
    value.away = {
      shortcutId: String(away.shortcut_id ?? '0'), offlineOnly: away.offline_only === true,
      schedule: schedule?._ === 'businessAwayMessageScheduleCustom'
        ? { type: 'custom', startDate: Number(schedule.start_date) || 0, endDate: Number(schedule.end_date) || 0 }
        : { type: schedule?._ === 'businessAwayMessageScheduleOutsideOfOpeningHours' ? 'outside' : 'always' },
      recipients: recipientsDto(away.recipients),
    };
  }
  const startPage = business.start_page;
  if (startPage && (str(startPage.title) || str(startPage.message))) {
    value.startPage = { title: str(startPage.title), message: str(startPage.message) };
  }
  return value;
}

/** `editableQuickText`: solo un texto plano sin vista previa ni entidades se reescribe desde aquí. */
export function quickTextEditable(message: TdValue): boolean {
  if (message?.can_be_edited !== true || message.content?._ !== 'messageText') return false;
  const text = message.content.text;
  return !text?.link_preview && !(text?.entities ?? []).length;
}

/** `shortcutDto`: la ficha de un atajo, con su primer mensaje para no comprar el nombre a ciegas. */
export function shortcutDto(shortcut: TdValue): TdValue {
  return {
    id: Number(shortcut.id) || 0, name: limit(str(shortcut.name), 64), count: Number(shortcut.message_count) || 0,
    ...(shortcut.first_message ? { first: limit(extractContent(shortcut.first_message.content).text, 400) } : {}),
  };
}

/**
 * `quickRepliesDto`: el orden que Telegram anunció y, detrás, los atajos que llegaron sueltos. Lista y mensajes
 * salen del cache de la sesión porque `loadQuickReplyShortcuts` no devuelve nada: lo cuenta por avisos.
 */
export function quickRepliesDto(order: number[], shortcuts: Map<number, TdValue>, messages: Map<number, TdValue[]>): TdValue {
  const seen = new Set<number>();
  const items: TdValue[] = [];
  for (const key of order) {
    const shortcut = shortcuts.get(key);
    if (!shortcut) continue;
    seen.add(key);
    items.push(shortcutDto(shortcut));
  }
  for (const [key, shortcut] of shortcuts) if (!seen.has(key)) items.push(shortcutDto(shortcut));
  return {
    shortcuts: items,
    messages: Object.fromEntries([...messages].map(([key, list]) => [String(key), list.map(message => limit(extractContent(message.content).text, 1000))])),
  };
}

/** `quickMessages`: las filas que edita el panel, diciendo qué deja escribir Telegram. */
export function quickMessagesDto(list: TdValue[] | undefined): TdValue {
  return { messages: (list ?? []).map(message => ({
    id: String(message.id ?? '0'),
    text: message.content?._ === 'messageText' ? str(message.content.text?.text) : 'Contenido no textual',
    editable: quickTextEditable(message),
  })) };
}

/** `businessQuickAdd`: nombre de entre uno y treinta y dos, y un texto que no esté vacío. */
export function quickAddText(value: unknown): string {
  const text = requiredText(value, BUSINESS_TEXT);
  if (!text.trim()) fail('La respuesta rápida necesita un texto.');
  return text;
}
