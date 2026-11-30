import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  CATALOG_ACCOUNT, CATALOG_BAD_SET, CATALOG_FIELDS, CATALOG_GIF_BOT, CATALOG_GIF_CHAT, CATALOG_GIF_SAVED,
  CATALOG_GIPHY, CATALOG_GIF_SEARCH, CATALOG_INLINE_ITEMS, CATALOG_ITEMS, CATALOG_NOT_INSTALLED, CATALOG_PACKS,
  CATALOG_PREMIUM_SET, CATALOG_PREMIUM_STICKER, CATALOG_SEARCH_LIMIT, CATALOG_SELECTOR, CATALOG_SELECTIONS,
  CATALOG_STALE, CATALOG_STICKERS, CATALOG_TABS, catalogAnimation, catalogInlineResult, catalogPack, catalogSticker,
  chatSendsExpressions, chatSendsText, selectionProblem, stickerSource, type CatalogSelection,
} from './web-catalog';
import { executeWebOperation, type WebOperationContext } from './web-operations';

/**
 * La ronda DO porta el selector de expresiones de `NativeCatalog.java`. Lo que de verdad importa del archivo está en
 * su primer comentario (`:13`): «Only native-registered results can become a send operation.». De ahí sale la forma
 * del puente: `list` devuelve claves opacas que la sesión mintó (`:111`) y `send` (`:113`) solo obedece a una clave
 * que ella registró, para el chat y el tema que tenía abiertos cuando la listó (`:114`). Ninguna llamada del
 * navegador puede convertirse en una escritura con un `file_id` escrito a mano.
 *
 * **Qué se prueba aquí.** Las frases, leídas del java y no copiadas: si Android cambia una, esta prueba se rompe.
 * Los cinco cortes de `BridgePolicy.text` de `NativeBridge.java:839-840`. El orden de las cinco ramas de
 * `loadStickers` (`:77-90`), con la negativa de Premium por delante de la pregunta a Telegram (`:81`). La tabla de
 * permisos de `canSendExpressions` (`TdSession.java:745-752`) y de `canSend` (`:730-744`) sobre
 * `ChatAccessPolicy.java:8-20`. Que la guarda del envío enumera en el orden de `:115` y no en el de `:116`. Y, sobre
 * el brazo, que la clave mintada entra en el mapa de la sesión, que el mapa no pasa de quinientas entradas y que sin
 * vale registrado no hay `sendMessage`.
 *
 * Las dos cosas que Android hace y aquí no pasan son deliberadas y están contadas en la cabecera de
 * `web-catalog.ts`: Giphy baja el archivo al disco del teléfono y lo sube como `InputFileLocal` (`:122`), y la
 * guarda de `:117` necesita el registro de envíos sin confirmar del puente (`TdSession.java:64`). Se comprueba que la
 * primera se niega por su nombre y que la segunda no deja un hueco silencioso: sin registro, el brazo lista y envía,
 * y la divergencia queda escrita.
 */

const java = (nombre: string) => readFileSync(new URL(`../../../mobile/android/app/src/main/java/cc/webrom/wrgram/${nombre}`, import.meta.url), 'utf8');
const nativo = java('NativeCatalog.java');
const puente = java('NativeBridge.java');
const sesionJava = java('TdSession.java');
const access = java('ChatAccessPolicy.java');
/** La aguja tiene que estar en la fila exacta que cita el comentario: ni una arriba ni una abajo. */
function linea(texto: string, n: number, aguja: string) {
  expect((texto.split('\n')[n - 1] ?? ''), `fila ${n}: ${aguja}`).toContain(aguja);
}

describe('el catálogo de expresiones, medido sobre NativeCatalog.java', () => {
  it('las frases de negativa son literales de Android y cada una está en su fila', () => {
    linea(nativo, 21, `"${CATALOG_ACCOUNT}"`);
    linea(nativo, 39, `"${CATALOG_PACKS}"`);
    linea(nativo, 54, `"${CATALOG_SELECTOR}"`);
    linea(nativo, 46, `"${CATALOG_GIF_BOT}"`);
    linea(nativo, 49, `"${CATALOG_GIF_CHAT}"`);
    linea(nativo, 44, `"${CATALOG_GIF_SAVED}"`);
    linea(nativo, 51, `"${CATALOG_GIF_SEARCH}"`);
    linea(nativo, 75, `"${CATALOG_STICKERS}"`);
    linea(nativo, 81, `"${CATALOG_PREMIUM_SET}"`);
    linea(nativo, 86, `"${CATALOG_BAD_SET}"`);
    linea(nativo, 87, `"${CATALOG_NOT_INSTALLED}"`);
    linea(nativo, 115, `"${CATALOG_STALE}"`);
    linea(nativo, 116, `"${CATALOG_PREMIUM_STICKER}"`);
    expect(CATALOG_TABS).toEqual(['sticker', 'gif']);
    linea(nativo, 24, 'tab.equals("sticker")');
    linea(nativo, 42, 'tab.equals("gif")');
    linea(nativo, 134, 'TdApi.User user=session.user(session.selfId);return user!=null&&user.isPremium;');
  });

  it('Giphy existe en Android, y aquí se niega por su nombre', () => {
    linea(nativo, 19, 'new GiphySource(new java.io.File(session.context().getCacheDir(),"gifs"))');
    linea(nativo, 43, 'if(source.equals("giphy"))');
    linea(nativo, 122, 'new TdApi.InputFileLocal(file.getAbsolutePath())');
    expect(CATALOG_GIPHY).toContain('Giphy');
    expect(CATALOG_GIPHY).toContain('Android');
  });

  it('los cinco cortes de campo son los del despacho nativo', () => {
    linea(puente, 839, 'case "catalog":catalog.list(BridgePolicy.text(p,"tab",10),BridgePolicy.text(p,"query",100),BridgePolicy.text(p,"setId",40),BridgePolicy.text(p,"source",20)');
    linea(puente, 840, 'case "send.catalog":catalog.send(BridgePolicy.text(p,"key",80)');
    expect(CATALOG_FIELDS).toEqual({ tab: 10, query: 100, setId: 40, source: 20, key: 80 });
  });

  it('los techos de lista y el tope del mapa de selecciones', () => {
    linea(nativo, 61, 'if(items.length()>=100)break;');
    linea(nativo, 44, 'if(items.length()>=100)break;');
    linea(nativo, 51, 'items.length()<60');
    linea(nativo, 82, 'new TdApi.GetPremiumStickers(60)');
    linea(nativo, 111, 'while(selections.size()>500)');
    expect([CATALOG_ITEMS, CATALOG_INLINE_ITEMS, CATALOG_SEARCH_LIMIT, CATALOG_SELECTIONS]).toEqual([100, 60, 60, 500]);
  });
});

describe('loadStickers: las cinco ramas, en el orden del puente', () => {
  it('la consulta manda sobre cualquier pack pedido', () => {
    linea(nativo, 78, 'if(!query.isEmpty())');
    linea(nativo, 79, 'search.stickerType=new TdApi.StickerTypeRegular();search.emojis="";search.query=query;search.inputLanguageCodes=new String[]{"es","en"};search.limit=60');
    expect(stickerSource('gato', 'premium', new Set(['9001']), true)).toEqual({
      request: { _: 'searchStickers', sticker_type: { _: 'stickerTypeRegular' }, emojis: '', query: 'gato',
        input_language_codes: ['es', 'en'], limit: 60 },
    });
  });

  it('la consulta se corta en los cien caracteres del puente', () => {
    const pedido = stickerSource('x'.repeat(250), '', new Set(), false);
    expect('request' in pedido && pedido.request.query).toHaveLength(CATALOG_FIELDS.query);
  });

  it('Premium se niega antes de preguntar a Telegram', () => {
    linea(nativo, 80, 'else if(set.equals("premium"))');
    linea(nativo, 81, 'if(!hasPremium()){failure.accept("Este catálogo requiere Telegram Premium.");return;}');
    expect(stickerSource('', 'premium', new Set(), false)).toEqual({ error: CATALOG_PREMIUM_SET });
    expect(stickerSource('', 'premium', new Set(), true)).toEqual({ request: { _: 'getPremiumStickers', limit: 60 } });
  });

  it('favoritos, recientes y el pack por identificador', () => {
    linea(nativo, 83, 'set.equals("favorites"))session.perform(new TdApi.GetFavoriteStickers(),stickers,failure);');
    linea(nativo, 84, 'set.isEmpty())session.perform(new TdApi.GetRecentStickers(false),stickers,failure);');
    expect(stickerSource('', 'favorites', new Set(), false)).toEqual({ request: { _: 'getFavoriteStickers' } });
    expect(stickerSource('', '', new Set(), false)).toEqual({ request: { _: 'getRecentStickers', is_attached: false } });
    expect(stickerSource('', '9001', new Set(['9001']), false)).toEqual({ request: { _: 'getStickerSet', set_id: '9001' } });
  });

  it('un setId que no es número y un pack no instalado caen con su frase', () => {
    linea(nativo, 86, 'try{id=Long.parseLong(set);}catch(Exception ignored){failure.accept("Pack no válido.");return;}');
    linea(nativo, 87, 'if(!installed.contains(id))');
    for (const set of ['novecientos', '-4', '0', '9001.5']) expect(stickerSource('', set, new Set(['9001']), false), set).toEqual({ error: CATALOG_BAD_SET });
    expect(stickerSource('', '9001', new Set(['9002']), false)).toEqual({ error: CATALOG_NOT_INSTALLED });
  });

  it('el id del pack es un int64: viaja en texto y no se redondea', () => {
    // `stickerSetInfo.id` llega como cadena porque tdl lee los int64 con JSON.parse; por encima de 2^53 un
    // `Number(set)` cambia el id y `Number.isSafeInteger` lo declara inválido, que era el fallo del pack real.
    for (const set of ['9007199254740993', '1234567890123456789', '9223372036854775807']) {
      expect(stickerSource('', set, new Set([set]), false), set).toEqual({ request: { _: 'getStickerSet', set_id: set } });
    }
    for (const set of ['9223372036854775808', '09001', '9'.repeat(21), ' 9001', '+9001']) {
      expect(stickerSource('', set, new Set([set]), false), set).toEqual({ error: CATALOG_BAD_SET });
    }
  });
});

describe('la regla por la que la pestaña tiene sentido en este chat', () => {
  const supergrupo = (status: Record<string, any> | undefined, over: Record<string, any> = {}): Record<string, any> =>
    ({ _: 'supergroup', id: '50', is_channel: false, status, ...over });
  const creator = { _: 'chatMemberStatusCreator', is_member: true };
  const creatorFuera = { _: 'chatMemberStatusCreator', is_member: false };
  const admin = (canPost: boolean) => ({ _: 'chatMemberStatusAdministrator', rights: { can_post_messages: canPost } });
  const miembro = { _: 'chatMemberStatusMember' };
  const grupo = (over: Record<string, any> = {}) => ({ _: 'chat', type: { _: 'chatTypeSupergroup', supergroup_id: '50' },
    permissions: { can_send_other_messages: false, can_send_basic_messages: false }, ...over });
  const canal = (over: Record<string, any> = {}) => ({ _: 'chat', type: { _: 'chatTypeSupergroup', supergroup_id: '50', is_channel: true },
    permissions: { can_send_other_messages: false, can_send_basic_messages: false }, ...over });

  it('en un grupo mandan el propietario y el administrador', () => {
    linea(sesionJava, 745, 'boolean canSendExpressions(TdApi.Chat chat) {');
    linea(sesionJava, 750, 'if(group!=null&&(type.isChannel?ChatAccessPolicy.canPost(group):ChatAccessPolicy.isAdmin(group)))return true;');
    linea(sesionJava, 752, 'return chat.permissions==null||chat.permissions.canSendOtherMessages;');
    linea(access, 16, 'static boolean isAdmin(TdApi.Supergroup group)');
    linea(access, 19, 'return group.status instanceof TdApi.ChatMemberStatusAdministrator;');
    expect(chatSendsExpressions(grupo(), supergrupo(creator))).toBe(true);
    expect(chatSendsExpressions(grupo(), supergrupo(admin(false)))).toBe(true);
    expect(chatSendsExpressions(grupo(), supergrupo(miembro))).toBe(false);
    // Un propietario que se fue del grupo (`ChatAccessPolicy.java:18`, `isMember`) vuelve a los permisos de miembro.
    expect(chatSendsExpressions(grupo(), supergrupo(creatorFuera))).toBe(false);
    expect(chatSendsExpressions(grupo({ permissions: undefined }), undefined)).toBe(true);
  });

  it('en un canal manda canPost, que pide el derecho de publicar', () => {
    linea(access, 8, 'static boolean canPost(TdApi.Supergroup group)');
    linea(access, 9, 'if(group==null||!group.isChannel)return false;');
    linea(access, 13, 'return rights!=null&&rights.canPostMessages;');
    expect(chatSendsExpressions(canal(), supergrupo(admin(true), { is_channel: true }))).toBe(true);
    expect(chatSendsExpressions(canal(), supergrupo(admin(false), { is_channel: true }))).toBe(false);
    expect(chatSendsExpressions(canal(), supergrupo(creator, { is_channel: true }))).toBe(true);
    expect(chatSendsExpressions(canal(), supergrupo(miembro, { is_channel: true }))).toBe(false);
    // Un supergrupo que no es canal no vale para `canPost` (`:9`), así que el canal manda por la fila de permisos.
    expect(chatSendsExpressions(canal(), supergrupo(admin(true)))).toBe(false);
  });

  it('sin supergrupo leído y sin permisos escritos se deja enviar; un chat nulo no tiene pestaña', () => {
    expect(chatSendsExpressions(undefined, undefined)).toBe(false);
    expect(chatSendsExpressions({ _: 'chat', type: { _: 'chatTypePrivate', user_id: '9' } }, undefined)).toBe(true);
    expect(chatSendsExpressions({ _: 'chat', type: { _: 'chatTypePrivate', user_id: '9' }, permissions: { can_send_other_messages: false } }, undefined)).toBe(false);
  });

  it('canSend: can_send_basic_messages, el secreto negado y el canal por canPost', () => {
    linea(sesionJava, 730, 'boolean canSend() {');
    linea(sesionJava, 732, 'if (chat == null || !ready() || selfId <= 0 || !transportAvailable) return false;');
    linea(sesionJava, 734, 'boolean memberPermissions = chat.permissions == null || chat.permissions.canSendBasicMessages;');
    linea(sesionJava, 740, 'if (type.isChannel) return group != null ? ChatAccessPolicy.canPost(group) : memberPermissions;');
    linea(sesionJava, 741, 'if (group != null && ChatAccessPolicy.isAdmin(group)) return true;');
    // Android pregunta `secretReady` (`:733`), que exige una `SecretChat` en estado listo. La web no abre
    // conversaciones secretas por este puente, así que la respuesta es no: la fila cae igual que caería allí.
    expect(chatSendsText({ _: 'chat', type: { _: 'chatTypeSecret', secret_chat_id: '3' } }, undefined)).toBe(false);
    expect(chatSendsText({ _: 'chat', type: { _: 'chatTypePrivate', user_id: '9' } }, undefined)).toBe(true);
    expect(chatSendsText({ _: 'chat', type: { _: 'chatTypePrivate', user_id: '9' }, permissions: { can_send_basic_messages: false } }, undefined)).toBe(false);
    expect(chatSendsText(canal(), supergrupo(admin(true), { is_channel: true }))).toBe(true);
    expect(chatSendsText(canal(), supergrupo(miembro, { is_channel: true }))).toBe(false);
    // Con el supergrupo sin leer manda el permiso de miembro anotado (`:740`, `group != null`).
    expect(chatSendsText(canal({ permissions: { can_send_basic_messages: true } }), undefined)).toBe(true);
    expect(chatSendsText(grupo(), supergrupo(admin(false)))).toBe(true);
    expect(chatSendsText(grupo(), supergrupo(miembro))).toBe(false);
    expect(chatSendsText(undefined, undefined)).toBe(false);
  });
});

describe('la guarda del envío: NativeCatalog.send:113-116', () => {
  const vale = (over: { chat?: string; topic?: number; premium?: boolean } = {}): CatalogSelection => ({
    chat: over.chat ?? '100', topic: over.topic ?? 0, premium: over.premium, content: { _: 'inputMessageSticker' },
  });
  const abierto = { chat: '100', topic: 0, canSend: true, expressions: true, premium: false };

  it('las cinco razones de :115 caben en una sola frase, y van delante de Premium', () => {
    linea(nativo, 114, 'Selection selected=find(key);TdApi.Chat chat=session.chat(session.activeChat);');
    linea(nativo, 115, 'if(selected==null||selected.chat!=session.activeChat||selected.topic!=session.activeTopic||chat==null||!session.canSend()||!session.canSendExpressions(chat))');
    expect(selectionProblem(undefined, abierto)).toBe(CATALOG_STALE);
    expect(selectionProblem(vale({ chat: '200' }), abierto)).toBe(CATALOG_STALE);
    expect(selectionProblem(vale({ topic: 7 }), { ...abierto, topic: 9 })).toBe(CATALOG_STALE);
    expect(selectionProblem(vale(), { ...abierto, canSend: false })).toBe(CATALOG_STALE);
    expect(selectionProblem(vale(), { ...abierto, expressions: false })).toBe(CATALOG_STALE);
    // El sticker Premium solo se niega cuando lo demás ya pasó: `:116` viene después de `:115`.
    expect(selectionProblem(vale({ premium: true }), { ...abierto, chat: '200' })).toBe(CATALOG_STALE);
    expect(selectionProblem(vale({ premium: true }), abierto)).toBe(CATALOG_PREMIUM_STICKER);
    expect(selectionProblem(vale({ premium: true }), { ...abierto, premium: true })).toBe('');
    expect(selectionProblem(vale(), abierto)).toBe('');
  });

  it(':117 no viaja: sin registro de envíos sin confirmar no hay guarda que simular', () => {
    linea(nativo, 117, 'if(session.uncertain(session.activeChat))');
    linea(sesionJava, 64, 'private final Map<Long, Long> uncertainSends = new HashMap<>();');
    // La consecuencia, medida: la misma selección vale dos veces seguidas, cosa que Android no dejaría hacer.
    expect(selectionProblem(vale(), abierto)).toBe('');
    expect(selectionProblem(vale(), abierto)).toBe('');
  });
});

describe('las tres proyecciones de fila', () => {
  const jpeg = { format: { _: 'thumbnailFormatJpeg' }, file: { id: 777, size: 4096, local: { is_downloading_completed: true } }, width: 160, height: 160 };
  const portada = { emoji: '😂', width: 128, height: 128, format: { _: 'stickerFormatWebp' }, sticker: { id: 555 } };

  it('el pack lleva id en texto, el emoji de la portada y la miniatura con su respaldo', () => {
    linea(nativo, 33, 'new JSONObject().put("id",Long.toString(info.id)).put("title",info.title)');
    linea(nativo, 34, 'if(cover!=null)pack.put("emoji",cover.emoji)');
    linea(nativo, 35, 'info.thumbnail==null?null:dto.thumbnail(info.thumbnail,info.title)');
    linea(nativo, 36, 'if(media==null&&cover!=null)media=dto.sticker(cover)');
    const conMiniatura = catalogPack({ id: 9001, title: 'Gatos', covers: [portada], thumbnail: jpeg });
    expect(conMiniatura).toMatchObject({ id: '9001', title: 'Gatos', emoji: '😂' });
    expect(conMiniatura.thumbnail).toMatchObject({ id: 777, mime: 'image/jpeg', kind: 'image', name: 'Gatos', ready: true });
    // Sin la miniatura del pack, la portada hace de miniatura (`:36`).
    expect(catalogPack({ id: 9002, title: 'Perros', covers: [portada] }).thumbnail).toMatchObject({ id: 555, mime: 'image/webp' });
    // Y sin ninguna de las dos sale el campo vacío, que es como la pantalla pinta el emoji suelto.
    expect(Object.keys(catalogPack({ id: 9003, title: 'Sin arte', covers: [] }))).toEqual(['id', 'title']);
  });

  it('la fila de un sticker arma el contenido con las medidas que anunció TDLib', () => {
    linea(nativo, 65, 'selection.premium=sticker.fullType instanceof TdApi.StickerFullTypeRegular&&((TdApi.StickerFullTypeRegular)sticker.fullType).premiumAnimation!=null;');
    linea(nativo, 67, 'input.sticker=new TdApi.InputFileId(sticker.sticker.id)');
    linea(nativo, 70, 'selection.content=new TdApi.InputMessageSticker(input,sticker.emoji)');
    linea(nativo, 71, 'sticker.emoji.isEmpty()?"Sticker":"Sticker "+sticker.emoji');
    const uno = catalogSticker({ ...portada, full_type: { _: 'stickerFullTypeRegular', premium_animation: { id: 900 } } });
    expect(uno).toMatchObject({ label: 'Sticker 😂', emoji: '😂', premium: true });
    expect(uno.media).toMatchObject({ id: 555, mime: 'image/webp', kind: 'image', width: 128, height: 128 });
    expect(uno.selection.content).toEqual({
      _: 'inputMessageSticker', emoji: '😂', sticker: {
        _: 'inputSticker', thumbnail: null, width: 128, height: 128, sticker: { _: 'inputFileId', id: '555' } },
    });
    // Un sticker sin emoji existe (`GetRecentStickers` los trae) y su rótulo es la palabra sola.
    expect(catalogSticker({ emoji: '', sticker: { id: 556 } }).label).toBe('Sticker');
    expect(catalogSticker({ emoji: 'x', sticker: { id: 557 } }).premium).toBe(false);
    // `full_type` de otro tipo no es Premium, aunque traiga animación (`:65` pide el `StickerFullTypeRegular`).
    expect(catalogSticker({ emoji: 'x', sticker: { id: 558 }, full_type: { _: 'stickerFullTypeMask', premium_animation: { id: 1 } } }).premium).toBe(false);
  });

  it('el GIF guardado lleva pie vacío y las dos banderas en falso', () => {
    linea(nativo, 44, 'selection.content=new TdApi.InputMessageAnimation(input,new TdApi.FormattedText("",new TdApi.TextEntity[0]),false,false)');
    const uno = catalogAnimation({ duration: 4, width: 480, height: 270, mime_type: 'video/mp4', file_name: 'baile.mp4', animation: { id: 611 }, thumbnail: jpeg });
    expect(uno.label).toBe('GIF');
    expect(uno.media).toMatchObject({ id: 611, mime: 'video/mp4', kind: 'video', animated: true, width: 480, height: 270, name: 'baile.mp4' });
    expect(uno.selection.content).toEqual({
      _: 'inputMessageAnimation', show_caption_above_media: false, has_spoiler: false,
      caption: { _: 'formattedText', text: '', entities: [] },
      animation: { _: 'inputAnimation', thumbnail: null, added_sticker_file_ids: [], duration: 4, width: 480, height: 270,
        animation: { _: 'inputFileId', id: '611' } },
    });
  });

  it('del lote inline no se guarda ningún archivo: se guarda la pareja de :51', () => {
    linea(nativo, 51, 'selection.query=result.inlineQueryId;selection.result=animation.id');
    const uno = catalogInlineResult('lote-1', 'resultado-9', { mime_type: 'video/mp4', animation: { id: 611 }, width: 320, height: 240 });
    expect(uno.selection).toEqual({ chat: '', topic: 0, query: 'lote-1', result: 'resultado-9' });
    expect(uno.selection.content).toBeUndefined();
    expect(uno.media).toMatchObject({ id: 611, animated: true });
  });
});

/** La sesión de las pruebas: un supergrupo de foro con `activeTopic`, para poder negar el envío sin tocar el brazo. */
function sesion(overrides: Record<string, any> = {}) {
  const catalog = new Map<string, CatalogSelection>();
  const invoke = vi.fn(async (query: Record<string, any>): Promise<Record<string, any>> => {
    if (query._ === 'getChat') return { _: 'chat', id: '100', type: { _: 'chatTypeSupergroup', supergroup_id: '50' },
      permissions: { can_send_basic_messages: true, can_send_other_messages: true }, ...overrides.chat };
    if (query._ === 'getSupergroup') return { _: 'supergroup', id: '50', is_channel: false, status: { _: 'chatMemberStatusMember' }, ...overrides.supergroup };
    if (query._ === 'getUser') return { _: 'user', id: '9', is_premium: overrides.premium === true };
    if (query._ === 'getInstalledStickerSets') return { _: 'stickerSets', sets: overrides.sets ?? [] };
    if (query._ === 'searchStickers' || query._ === 'getFavoriteStickers' || query._ === 'getRecentStickers'
      || query._ === 'getPremiumStickers' || query._ === 'getStickerSet') return { _: 'stickers', stickers: overrides.stickers ?? [] };
    if (query._ === 'getSavedAnimations') return { _: 'animations', animations: overrides.animations ?? [] };
    if (query._ === 'getOption') return overrides.option ?? { _: 'optionValueString', value: 'gif' };
    if (query._ === 'searchPublicChat') return overrides.bot ?? { _: 'chat', id: '300', type: { _: 'chatTypePrivate', user_id: '31' } };
    if (query._ === 'getInlineQueryResults') return overrides.inline ?? { _: 'inlineQueryResults', inline_query_id: 'lote-1', results: [] };
    if (query._ === 'sendMessage' || query._ === 'sendInlineQueryResultMessage') return { _: 'message', id: 81, chat_id: '100' };
    return { _: 'ok' };
  });
  const context = {
    invoke, activeId: () => overrides.active ?? '100', selfId: () => (overrides.signedIn === false ? '' : '9'),
    topicOf: () => overrides.topic ?? 0,
    openChat: vi.fn(async () => undefined), closeChat: vi.fn(async () => undefined),
    refreshChat: vi.fn(async () => undefined), refreshHistory: vi.fn(async () => undefined),
    projectMessages: async (items: Record<string, any>[]) => items, catalog,
  } as unknown as WebOperationContext;
  return { context, invoke, catalog };
}
const pedir = (context: WebOperationContext, params: Record<string, unknown> = {}) =>
  executeWebOperation(context, 'catalog', params) as Promise<any>;
const enviar = (context: WebOperationContext, params: Record<string, unknown> = {}) =>
  executeWebOperation(context, 'send.catalog', params) as Promise<any>;
const llamada = (invoke: ReturnType<typeof vi.fn>, nombre: string) =>
  (invoke.mock.calls as [Record<string, any>][]).filter(([q]) => q._ === nombre).map(([q]) => q);
/** El mapa de selecciones de la sesión, tal como lo fue rellenando el brazo. */
function vales(context: WebOperationContext): Map<string, CatalogSelection> {
  const map = (context as unknown as { catalog?: Map<string, CatalogSelection> }).catalog;
  expect(map, 'el brazo tiene que haber escrito en el mapa de la sesión').toBeInstanceOf(Map);
  return map!;
}

describe('el brazo catalog: la lista la arma TDLib y la clave la pone la sesión', () => {
  it('sin cuenta lista no hay catálogo, igual que :21', async () => {
    const { context, invoke } = sesion({ signedIn: false });
    await expect(pedir(context, { tab: 'sticker' })).rejects.toThrow(CATALOG_ACCOUNT);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('la pestaña que el puente no atiende es la misma negativa de :54', async () => {
    const { context } = sesion();
    await expect(pedir(context, { tab: 'stickerx' })).rejects.toThrow(CATALOG_SELECTOR);
    await expect(pedir(context, {})).rejects.toThrow(CATALOG_SELECTOR);
    await expect(pedir(context, { tab: 'GIF' })).rejects.toThrow(CATALOG_SELECTOR);
  });

  it('un campo más largo que el corte del puente se rechaza, no se recorta', async () => {
    const { context, invoke } = sesion();
    await expect(pedir(context, { tab: 'sticker', setId: 'x'.repeat(41) })).rejects.toThrow();
    await expect(pedir(context, { tab: 'x'.repeat(11) })).rejects.toThrow();
    await expect(pedir(context, { tab: 'sticker', source: 'x'.repeat(21) })).rejects.toThrow();
    expect(llamada(invoke, 'getInstalledStickerSets')).toHaveLength(0);
  });

  it('los packs se proyectan antes de la lista y cada baldosa deja su vale', async () => {
    const jpeg = { format: { _: 'thumbnailFormatJpeg' }, file: { id: 777, size: 2048 }, width: 160, height: 160 };
    const { context, invoke, catalog } = sesion({
      sets: [{ id: 9001, title: 'Gatos', covers: [{ emoji: '😺', width: 96, height: 96, format: { _: 'stickerFormatWebp' }, sticker: { id: 555 } }], thumbnail: jpeg }],
      stickers: [{ emoji: '😺', width: 128, height: 128, format: { _: 'stickerFormatWebp' }, sticker: { id: 555 } }],
    });
    const lista = await pedir(context, { tab: 'sticker' });
    expect(lista.sets).toMatchObject([{ id: '9001', title: 'Gatos', emoji: '😺', thumbnail: { id: 777 } }]);
    expect(lista.items).toEqual([{ key: expect.any(String), label: 'Sticker 😺', emoji: '😺', premium: false, media: expect.any(Object) }]);
    expect(lista.items[0].media).toMatchObject({ id: 555, mime: 'image/webp' });
    // La clave es un uuid de la sesión, y la selección queda prendida del chat y del tema de turno (`:111`, `:63-64`).
    expect(lista.items[0].key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(vales(context).get(lista.items[0].key)).toMatchObject({ chat: '100', topic: 0 });
    expect(catalog.get(lista.items[0].key)).toMatchObject({ content: { _: 'inputMessageSticker' } });
    expect(llamada(invoke, 'getInstalledStickerSets')).toEqual([{ _: 'getInstalledStickerSets', sticker_type: { _: 'stickerTypeRegular' } }]);
    expect(llamada(invoke, 'getRecentStickers')).toEqual([{ _: 'getRecentStickers', is_attached: false }]);
  });

  it('la lectura de packs que falla sigue adelante con los packs vacíos (:41)', async () => {
    const { context, invoke } = sesion();
    invoke.mockImplementation(async (query: Record<string, any>) => {
      if (query._ === 'getInstalledStickerSets') throw new Error('TDLib dijo no');
      if (query._ === 'getUser') return { _: 'user', id: '9' };
      if (query._ === 'getRecentStickers') return { _: 'stickers', stickers: [{ emoji: '🐶', width: 1, height: 1, format: { _: 'stickerFormatWebp' }, sticker: { id: 561 } }] };
      return { _: 'ok' };
    });
    const lista = await pedir(context, { tab: 'sticker' });
    expect(lista).toEqual({ items: [{ key: expect.any(String), label: 'Sticker 🐶', emoji: '🐶', premium: false, media: expect.any(Object) }], sets: [] });
    expect(llamada(invoke, 'getRecentStickers')).toHaveLength(1);
  });

  it('un pack pedido por identificador tiene que estar instalado en esta cuenta', async () => {
    const { context } = sesion({ sets: [{ id: 9001, title: 'Gatos', covers: [] }] });
    await expect(pedir(context, { tab: 'sticker', setId: '9002' })).rejects.toThrow(CATALOG_NOT_INSTALLED);
    await expect(pedir(context, { tab: 'sticker', setId: 'novecientos' })).rejects.toThrow(CATALOG_BAD_SET);
  });

  it('la pestaña Premium sin Premium se niega sin llamar a Telegram', async () => {
    const { context, invoke } = sesion();
    await expect(pedir(context, { tab: 'sticker', setId: 'premium' })).rejects.toThrow(CATALOG_PREMIUM_SET);
    expect(llamada(invoke, 'getPremiumStickers')).toHaveLength(0);
    const rico = sesion({ premium: true, stickers: [{ emoji: '💎', width: 1, height: 1, format: { _: 'stickerFormatWebp' }, sticker: { id: 570 } }] });
    const lista = await pedir(rico.context, { tab: 'sticker', setId: 'premium' });
    expect(llamada(rico.invoke, 'getPremiumStickers')).toEqual([{ _: 'getPremiumStickers', limit: 60 }]);
    expect(lista.items[0]).toMatchObject({ label: 'Sticker 💎' });
  });

  it('cien baldosas por lista y quinientas selecciones vivas como techo', async () => {
    const { context, catalog } = sesion({ stickers: Array.from({ length: 130 }, (_, i) =>
      ({ emoji: `${i}`, width: 1, height: 1, format: { _: 'stickerFormatWebp' }, sticker: { id: 500 + i } })) });
    const primera = await pedir(context, { tab: 'sticker' });
    expect(primera.items).toHaveLength(CATALOG_ITEMS);
    expect(catalog.size).toBe(CATALOG_ITEMS);
    let ultima = primera;
    for (let vuelta = 0; vuelta < 6; vuelta += 1) ultima = await pedir(context, { tab: 'sticker' });
    expect(catalog.size).toBe(CATALOG_SELECTIONS);
    // El `LinkedHashMap` de `:17` expulsa desde la más vieja; un `Map` de JavaScript inserta en orden de llegada.
    expect(catalog.has(primera.items[0].key)).toBe(false);
    expect(catalog.has(ultima.items[CATALOG_ITEMS - 1].key)).toBe(true);
  });

  it('la fuente de Giphy se niega por su nombre y no se consulta a nadie', async () => {
    const { context, invoke } = sesion();
    await expect(pedir(context, { tab: 'gif', source: 'giphy', query: 'gato' })).rejects.toThrow(CATALOG_GIPHY);
    expect(llamada(invoke, 'getInlineQueryResults')).toHaveLength(0);
    expect(llamada(invoke, 'getSavedAnimations')).toHaveLength(0);
  });

  it('los GIF guardados salen de getSavedAnimations, con cien como techo', async () => {
    const { context, invoke } = sesion({ animations: Array.from({ length: 120 }, (_, i) =>
      ({ duration: 3, width: 480, height: 270, mime_type: 'video/mp4', animation: { id: 611 + i } })) });
    const lista = await pedir(context, { tab: 'gif' });
    expect(lista.items).toHaveLength(CATALOG_ITEMS);
    expect(lista.items.every((item: any) => item.label === 'GIF')).toBe(true);
    expect(llamada(invoke, 'getSavedAnimations')).toEqual([{ _: 'getSavedAnimations' }]);
    expect(llamada(invoke, 'getOption')).toHaveLength(0);
  });

  it('la búsqueda de GIF usa el bot de la opción y su chat privado', async () => {
    const { context, invoke } = sesion({ inline: { _: 'inlineQueryResults', inline_query_id: 'lote-9', results: [
      { _: 'inlineQueryResultAnimation', id: 'r1', title: 'Baile', animation: { mime_type: 'video/mp4', animation: { id: 620 }, width: 320, height: 240 } },
      { _: 'inlineQueryResultSticker', id: 'r2' },
      { _: 'inlineQueryResultAnimation', id: 'r3', animation: { mime_type: 'video/mp4', animation: { id: 621 } } },
    ] } });
    const lista = await pedir(context, { tab: 'gif', query: 'baile' });
    expect(lista.items).toHaveLength(2);
    expect(llamada(invoke, 'getOption')).toEqual([{ _: 'getOption', name: 'animation_search_bot_username' }]);
    expect(llamada(invoke, 'searchPublicChat')).toEqual([{ _: 'searchPublicChat', username: 'gif' }]);
    expect(llamada(invoke, 'getInlineQueryResults')).toEqual([
      { _: 'getInlineQueryResults', bot_user_id: '31', chat_id: '100', query: 'baile', offset: '' }]);
    // La selección del bot no guarda ningún archivo: guarda la pareja con la que TDLib resuelve el resultado (`:51`).
    expect(vales(context).get(lista.items[0].key)).toEqual({ chat: '100', topic: 0, query: 'lote-9', result: 'r1' });
  });

  it('una opción que no es cadena y un bot que no es privado tienen su propia frase', async () => {
    const sinOpcion = sesion({ option: { _: 'optionValueEmpty' } });
    await expect(pedir(sinOpcion.context, { tab: 'gif', query: 'baile' })).rejects.toThrow(CATALOG_GIF_BOT);
    const botRoto = sesion({ bot: { _: 'chat', id: '300', type: { _: 'chatTypeSupergroup', supergroup_id: '50' } } });
    await expect(pedir(botRoto.context, { tab: 'gif', query: 'baile' })).rejects.toThrow(CATALOG_GIF_CHAT);
    const botSinNombre = sesion({ option: { _: 'optionValueString', value: '' } });
    await expect(pedir(botSinNombre.context, { tab: 'gif', query: 'baile' })).rejects.toThrow(CATALOG_GIF_BOT);
  });
});

describe('el brazo send.catalog: solo una clave mintada por la sesión escribe', () => {
  const sticker = { emoji: '😺', width: 128, height: 128, format: { _: 'stickerFormatWebp' }, sticker: { id: 555 } };
  const premiumSticker = { ...sticker, full_type: { _: 'stickerFullTypeRegular', premium_animation: { id: 900 } } };

  it('una clave que nadie mintó no llega a TDLib', async () => {
    const { context, invoke } = sesion();
    await expect(enviar(context, { key: '00000000-0000-4000-8000-000000000000' })).rejects.toThrow(CATALOG_STALE);
    await expect(enviar(context, {})).rejects.toThrow();
    await expect(enviar(context, { key: '' })).rejects.toThrow();
    await expect(enviar(context, { key: 'x'.repeat(81) })).rejects.toThrow();
    expect(llamada(invoke, 'sendMessage')).toHaveLength(0);
    expect(llamada(invoke, 'sendInlineQueryResultMessage')).toHaveLength(0);
  });

  it('el sticker listado se envía con el contenido que armó la lista', async () => {
    const { context, invoke } = sesion({ stickers: [sticker] });
    const lista = await pedir(context, { tab: 'sticker' });
    await expect(enviar(context, { key: lista.items[0].key })).resolves.toBe(true);
    expect(llamada(invoke, 'sendMessage')).toEqual([{
      _: 'sendMessage', chat_id: '100', topic_id: null, reply_to: null,
      options: { _: 'messageSendOptions', disable_notification: false, scheduling_state: null },
      input_message_content: { _: 'inputMessageSticker', emoji: '😺', sticker: {
        _: 'inputSticker', thumbnail: null, width: 128, height: 128, sticker: { _: 'inputFileId', id: '555' } } },
    }]);
    // El historial y la fila del chat se refrescan, como en cualquier otra escritura del puente.
    expect((context as any).refreshHistory).toHaveBeenCalled();
    expect((context as any).refreshChat).toHaveBeenCalledWith('100');
    // La selección no se borra al enviar (`:111` solo la desplaza el tope): repetir la baldosa es volver a pedirla.
    await expect(enviar(context, { key: lista.items[0].key })).resolves.toBe(true);
    expect(llamada(invoke, 'sendMessage')).toHaveLength(2);
  });

  it('el tema lo pone la sesión y la respuesta viaja como en cualquier escritura', async () => {
    const { context, invoke } = sesion({ stickers: [sticker], topic: 42 });
    const lista = await pedir(context, { tab: 'sticker' });
    await enviar(context, { key: lista.items[0].key, reply: '7', silent: true });
    const envio = llamada(invoke, 'sendMessage')[0];
    expect(envio.topic_id).toEqual({ _: 'messageTopicForum', forum_topic_id: 42 });
    expect(envio.reply_to).toEqual({ _: 'inputMessageReplyToMessage', message_id: 7 });
    expect(envio.options.disable_notification).toBe(true);
  });

  it('el tema de la sesión es el que se escribe, también en el inline', async () => {
    const origen = sesion({ stickers: [sticker], topic: 42 });
    const lista = await pedir(origen.context, { tab: 'sticker' });
    // La baldosa se mintó con el tema 42 abierto (`:114`), así que solo se puede enviar con ese tema.
    await expect(enviar(origen.context, { key: lista.items[0].key })).resolves.toBe(true);
    expect(llamada(origen.invoke, 'sendMessage')[0].topic_id).toEqual({ _: 'messageTopicForum', forum_topic_id: 42 });
    const inline = sesion({ topic: 42, inline: { _: 'inlineQueryResults', inline_query_id: 'lote-2', results: [
      { _: 'inlineQueryResultAnimation', id: 'r1', animation: { mime_type: 'video/mp4', animation: { id: 620 } } }] } });
    const suLista = await pedir(inline.context, { tab: 'gif', query: 'baile' });
    await expect(enviar(inline.context, { key: suLista.items[0].key })).resolves.toBe(true);
    expect(llamada(inline.invoke, 'sendInlineQueryResultMessage')[0].topic_id).toEqual({ _: 'messageTopicForum', forum_topic_id: 42 });
  });

  it('el resultado inline se envía con sendInlineQueryResultMessage', async () => {
    const { context, invoke } = sesion({ inline: { _: 'inlineQueryResults', inline_query_id: 'lote-9', results: [
      { _: 'inlineQueryResultAnimation', id: 'r1', animation: { mime_type: 'video/mp4', animation: { id: 620 } } }] } });
    const lista = await pedir(context, { tab: 'gif', query: 'baile' });
    await expect(enviar(context, { key: lista.items[0].key })).resolves.toBe(true);
    expect(llamada(invoke, 'sendInlineQueryResultMessage')).toEqual([{
      _: 'sendInlineQueryResultMessage', chat_id: '100', topic_id: null, reply_to: null, options: null,
      query_id: 'lote-9', result_id: 'r1', hide_via_bot: false,
    }]);
    expect(llamada(invoke, 'sendMessage')).toHaveLength(0);
  });

  it('la baldosa lista mientras se miraba otro chat o otro tema está caducada', async () => {
    const origen = sesion({ stickers: [sticker] });
    const lista = await pedir(origen.context, { tab: 'sticker' });
    const otroChat = sesion({ active: '200' });
    otroChat.catalog.set(lista.items[0].key, origen.catalog.get(lista.items[0].key)!);
    await expect(enviar(otroChat.context, { key: lista.items[0].key })).rejects.toThrow(CATALOG_STALE);
    expect(llamada(otroChat.invoke, 'sendMessage')).toHaveLength(0);
    const otroTema = sesion({ topic: 8 });
    otroTema.catalog.set(lista.items[0].key, origen.catalog.get(lista.items[0].key)!);
    await expect(enviar(otroTema.context, { key: lista.items[0].key })).rejects.toThrow(CATALOG_STALE);
    expect(llamada(otroTema.invoke, 'sendMessage')).toHaveLength(0);
  });

  it('un chat donde no se puede escribir no escribe, con la misma frase de :115', async () => {
    const { context, invoke } = sesion({ stickers: [sticker],
      chat: { permissions: { can_send_basic_messages: false, can_send_other_messages: false } } });
    const lista = await pedir(context, { tab: 'sticker' });
    await expect(enviar(context, { key: lista.items[0].key })).rejects.toThrow(CATALOG_STALE);
    expect(llamada(invoke, 'sendMessage')).toHaveLength(0);
  });

  it('un chat que TDLib ya no devuelve cae igual (el chat==null de :115)', async () => {
    const { context, invoke } = sesion({ stickers: [sticker] });
    const lista = await pedir(context, { tab: 'sticker' });
    invoke.mockImplementation(async (query: Record<string, any>) => {
      if (query._ === 'getChat') throw new Error('Chat cerrado');
      return { _: 'ok' };
    });
    await expect(enviar(context, { key: lista.items[0].key })).rejects.toThrow(CATALOG_STALE);
    expect(llamada(invoke, 'sendMessage')).toHaveLength(0);
  });

  it('sin cuenta leída no hay envío (`TdSession.java:732`)', async () => {
    const origen = sesion({ stickers: [sticker] });
    const lista = await pedir(origen.context, { tab: 'sticker' });
    const salida = sesion({ signedIn: false });
    salida.catalog.set(lista.items[0].key, origen.catalog.get(lista.items[0].key)!);
    await expect(enviar(salida.context, { key: lista.items[0].key })).rejects.toThrow(CATALOG_STALE);
    expect(llamada(salida.invoke, 'sendMessage')).toHaveLength(0);
  });

  it('un sticker Premium sin Premium se niega con su frase, y con la cuenta rica sí pasa', async () => {
    const pobre = sesion({ stickers: [premiumSticker] });
    const suLista = await pedir(pobre.context, { tab: 'sticker' });
    expect(suLista.items[0].premium).toBe(true);
    await expect(enviar(pobre.context, { key: suLista.items[0].key })).rejects.toThrow(CATALOG_PREMIUM_STICKER);
    expect(llamada(pobre.invoke, 'sendMessage')).toHaveLength(0);
    const rico = sesion({ stickers: [premiumSticker], premium: true });
    const laOtra = await pedir(rico.context, { tab: 'sticker' });
    await expect(enviar(rico.context, { key: laOtra.items[0].key })).resolves.toBe(true);
  });

  it('la marca de la baldosa sale del sticker; la de la cuenta, de getUser', async () => {
    const { context, invoke } = sesion({ stickers: [premiumSticker] });
    // La pantalla puede afirmar lo que quiera: el puente mira al usuario propio (`NativeCatalog.java:134`).
    const lista = await pedir(context, { tab: 'sticker', premium: true });
    expect(llamada(invoke, 'getUser')[0]).toEqual({ _: 'getUser', user_id: '9' });
    expect(vales(context).get(lista.items[0].key)?.premium).toBe(true);
    await expect(enviar(context, { key: lista.items[0].key })).rejects.toThrow(CATALOG_PREMIUM_STICKER);
  });
});
