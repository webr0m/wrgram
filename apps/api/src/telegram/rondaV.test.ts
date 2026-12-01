import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { executeWebOperation, type WebOperationContext } from './web-operations';
import {
  boostChannel, boostFeatures, boostLevel, boostLevelFeatures, boostLink, boostPercentage, boostSlot, boostSlotIds, boostSlots, boostStatus,
} from './web-boosts';
import { indice as indiceDe, ultimo as ultimoDe } from '../../../mobile-ui/src/agujas';

/**
 * La ronda V baja al gateway la proyección de `BoostsPolicy.java`. El puente nunca devuelve el objeto de TDLib: lo
 * serializa en camelCase (`:42-62`, `:69-92`, `:94-124`, `:126-129`) y esa es la forma que declaró
 * `apps/mobile-ui/src/contract.ts:110-116` y que recorre `apps/mobile-ui/src/BoostsPanel.tsx`. La web contestaba el
 * JSON crudo, y en `chat.boost.slots` además se inventaba una clave: `boost_slots` no existe en el esquema
 * (`TdApi.java:12510-12514` dice `slots`) y `is_available` tampoco (`TdApi.java:12448-12468` lista cinco campos y
 * ninguno de disponibilidad), así que la respuesta eran objetos vacíos y la pestaña reventaba en `value.items`.
 */

const puente = readFileSync(fileURLToPath(new URL('./web-operations.ts', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const espejo = readFileSync(fileURLToPath(new URL('./web-boosts.ts', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const java = (file: string) => readFileSync(fileURLToPath(new URL(`../../../../apps/mobile/android/app/src/main/java/cc/webrom/wrgram/${file}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const tdlib = readFileSync(fileURLToPath(new URL('../../../../apps/mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const contrato = readFileSync(fileURLToPath(new URL('../../../mobile-ui/src/contract.ts', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

type Chats = Record<string, TdValue>;
type TdValue = Record<string, any>;

function contexto(chats: Chats = { '77': { _: 'chat', id: 77, type: { _: 'chatTypeSupergroup' }, title: 'Astronomía en Chile' } }, tramas: TdValue = {}) {
  const llamadas = vi.fn(async (query: TdValue): Promise<TdValue> => {
    if (Object.prototype.hasOwnProperty.call(tramas, query._)) return tramas[query._ as string];
    if (query._ === 'getChat') return chats[String(query.chat_id)] ?? { _: 'chat', id: query.chat_id, type: { _: 'chatTypePrivate', user_id: 5 } };
    return { _: 'ok' };
  });
  const context = {
    invoke: llamadas,
    activeId: () => '77',
    selfId: () => '9',
    topicOf: () => 0,
    refreshHistory: async () => undefined,
    projectMessages: (items: TdValue[]) => items.map(item => ({ id: String(item.id) })),
  } as unknown as WebOperationContext;
  return { context, llamadas };
}

const pedidas = (mock: ReturnType<typeof vi.fn>, nombre: string) =>
  mock.mock.calls.map(call => call[0] as TdValue).filter(query => query._ === nombre);

const ESPACIOS = {
  _: 'chatBoostSlots',
  slots: [
    { _: 'chatBoostSlot', slot_id: 1, currently_boosted_chat_id: -1001234567890, start_date: 1_700_000_000, expiration_date: 1_800_000_000, cooldown_until_date: 0 },
    { _: 'chatBoostSlot', slot_id: 2, currently_boosted_chat_id: 0, start_date: 0, expiration_date: 0, cooldown_until_date: 1_850_000_000 },
    { _: 'chatBoostSlot', slot_id: 3, currently_boosted_chat_id: 0, start_date: 0, expiration_date: 0, cooldown_until_date: 1_600_000_000 },
  ],
};
const AHORA = 1_780_000_000;

describe('los espacios, calculados como los calcula la política', () => {
  it('TDLib no manda ninguna clave de disponibilidad: las cinco del esquema son todo lo que hay', () => {
    const bloque = tdlib.slice(indiceDe(tdlib, 'public static class ChatBoostSlot extends Object'), indiceDe(tdlib, 'public static class ChatBoostSlot extends Object', 0, 'cierre') + 2600);
    expect([...bloque.matchAll(/^        public (?:int|long) (\w+);/gm)].map(match => match[1]).sort())
      .toEqual(['cooldownUntilDate', 'currentlyBoostedChatId', 'expirationDate', 'slotId', 'startDate']);
    expect(bloque).not.toContain('available');
    // Y la respuesta de `GetAvailableChatBoostSlots` se llama `slots`, no `boost_slots`.
    expect(tdlib.slice(indiceDe(tdlib, 'public static class ChatBoostSlots extends Object')).match(/^        public ChatBoostSlot\[\] (\w+);/m)?.[1]).toBe('slots');
  });

  it('libre, en uso y en descanso: las tres caras de `BoostsPolicy.slot:42-51`', () => {
    const [enUso, descanso, libre] = boostSlots(ESPACIOS, AHORA).items;
    expect(enUso).toEqual({ slotId: 1, chatId: '-1001234567890', startDate: 1_700_000_000, expirationDate: 1_800_000_000, cooldownUntilDate: 0, inUse: true, available: false });
    expect(descanso.available).toBe(false);
    expect(descanso.inUse).toBe(false);
    expect(libre).toMatchObject({ slotId: 3, available: true, inUse: false, chatId: '0' });
    expect(boostSlots(ESPACIOS, AHORA)).toMatchObject({ total: 3, available: 1 });
  });

  it('el `expired` solo se escribe en un espacio en uso ya vencido, como en `:50`', () => {
    expect(boostSlot({ _: 'chatBoostSlot', slot_id: 4, currently_boosted_chat_id: -1001, expiration_date: 1_700_000_000, cooldown_until_date: 0 }, AHORA).expired).toBe(true);
    expect(boostSlot({ _: 'chatBoostSlot', slot_id: 4, currently_boosted_chat_id: -1001, expiration_date: 1_900_000_000, cooldown_until_date: 0 }, AHORA).expired).toBeUndefined();
    expect(boostSlot({ _: 'chatBoostSlot', slot_id: 5, currently_boosted_chat_id: 0, expiration_date: 1_700_000_000, cooldown_until_date: 0 }, AHORA).expired).toBeUndefined();
  });

  it('un hueco en la respuesta no se filtra: `slot(null)` revienta y el brazo lo traduce', () => {
    expect(() => boostSlots({ slots: [{ _: 'chatBoostSlot', slot_id: 1 }, null] }, AHORA)).toThrow();
    expect(boostSlots({ }, AHORA)).toEqual({ total: 0, available: 0, items: [] });
  });
});

describe('el payload del impulso, con sus cuatro negativas', () => {
  it('de uno a sesenta espacios, enteros, sin repetir', () => {
    expect(boostSlotIds([0, 64])).toEqual([0, 64]);
    expect(() => boostSlotIds([])).toThrow('Elige entre 1 y 64 espacios de boost.');
    expect(() => boostSlotIds(Array.from({ length: 65 }, (_, i) => i))).toThrow('Elige entre 1 y 64 espacios de boost.');
    expect(() => boostSlotIds(['1'])).toThrow('Espacio de boost no válido.');
    expect(() => boostSlotIds([1.5])).toThrow('Espacio de boost no válido.');
    expect(() => boostSlotIds([65])).toThrow('Espacio de boost no válido.');
    expect(() => boostSlotIds([-1])).toThrow('Espacio de boost no válido.');
    expect(() => boostSlotIds([4, 4])).toThrow('Hay espacios de boost repetidos.');
  });

  it('el nivel va de 1 a 12, no de 0 a 100', () => {
    expect(boostLevel(7)).toBe(7);
    for (const malo of [undefined, 0, 13, '3']) expect(() => boostLevel(malo), String(malo)).toThrow('Nivel de boost no válido.');
    // `optInt` trunca el número que le llega, así que 2.5 es el nivel 3 del puente truncado: dos, y se pide.
    expect(boostLevel(2.5)).toBe(2);
    expect(java('BoostsPolicy.java')).toContain('static final int MAX_LEVEL=12;');
  });

  it('lo que no sea `channel: true` a secas cuenta como falso, igual que `optBoolean`', () => {
    expect(boostChannel({ channel: true })).toBe(true);
    for (const otro of [{}, { channel: false }, { channel: 'true' }, { channel: 1 }]) expect(boostChannel(otro), JSON.stringify(otro)).toBe(false);
  });

  it('el porcentaje de miembros con Premium no pasa de cien ni baja de cero', () => {
    expect(boostPercentage(-4)).toBe(0);
    expect(boostPercentage(Number.NaN)).toBe(0);
    expect(boostPercentage(140)).toBe(100);
    expect(boostPercentage(62.5)).toBe(62.5);
  });
});

describe('los seis brazos responden la forma que lee la pantalla', () => {
  it('`chat.boost.slots` devuelve `{total, available, items}`', async () => {
    const { context, llamadas } = contexto(undefined, { getAvailableChatBoostSlots: ESPACIOS });
    const value = await executeWebOperation(context, 'chat.boost.slots', {}) as TdValue;
    expect(pedidas(llamadas, 'getAvailableChatBoostSlots')).toEqual([{ _: 'getAvailableChatBoostSlots' }]);
    expect(Object.keys(value)).toEqual(['total', 'available', 'items']);
    expect(value.total).toBe(3);
  });

  it('`chat.boost.status` proyecta las nueve claves del estado y los sorteos', async () => {
    const { context, llamadas } = contexto(undefined, {
      getChat: { _: 'chat', id: 77, type: { _: 'chatTypeSupergroup' } },
      getChatBoostStatus: {
        _: 'chatBoostStatus', level: 3, boost_count: 41, current_level_boost_count: 25, next_level_boost_count: 50,
        gift_code_boost_count: 4, premium_member_count: 120, premium_member_percentage: 137,
        applied_slot_ids: [1, 2], boost_url: 'https://t.me/+abcdefghij',
        prepaid_giveaways: [
          { _: 'prepaidGiveaway', id: 55, winner_count: 2, boost_count: 10, payment_date: 1_700_000_000, prize: { _: 'giveawayPrizePremium', month_count: 3 } },
          { _: 'prepaidGiveaway', id: 56, winner_count: 1, boost_count: 5, payment_date: 1_700_000_100, prize: { _: 'giveawayPrizeStars', star_count: 500 } },
        ],
      },
    });
    const value = await executeWebOperation(context, 'chat.boost.status', { id: '77' }) as TdValue;
    expect(pedidas(llamadas, 'getChatBoostStatus')).toEqual([{ _: 'getChatBoostStatus', chat_id: '77' }]);
    expect(value).toMatchObject({
      level: 3, boostCount: 41, currentLevelBoostCount: 25, nextLevelBoostCount: 50, giftCodeBoostCount: 4,
      premiumMemberCount: 120, premiumMemberPercentage: 100, appliedSlotIds: [1, 2], boostUrl: 'https://t.me/+abcdefghij',
    });
    expect(value.giveaways).toEqual([
      { id: '55', winnerCount: 2, boostCount: 10, paymentDate: 1_700_000_000, monthCount: 3 },
      { id: '56', winnerCount: 1, boostCount: 5, paymentDate: 1_700_000_100, starCount: 500 },
    ]);
  });

  it('un chat que no es supergrupo no llega a Telegram, con la frase del puente', async () => {
    for (const method of ['chat.boost.status', 'chat.boost.link', 'chat.boost.apply']) {
      const { context, llamadas } = contexto({ '77': { _: 'chat', id: 77, type: { _: 'chatTypeBasicGroup', basic_group_id: 3 } } });
      await expect(executeWebOperation(context, method, { id: '77', slots: [1] }), method)
        .rejects.toThrow('Los impulsos solo existen en supergrupos y canales.');
      expect(pedidas(llamadas, 'boostChat')).toEqual([]);
      expect(pedidas(llamadas, 'getChatBoostStatus')).toEqual([]);
    }
    expect(java('NativeBridge.java')).toContain('if(!(chat.type instanceof TdApi.ChatTypeSupergroup))throw new IllegalArgumentException("Los impulsos solo existen en supergrupos y canales.");');
  });

  it('los tres brazos del puente piden el chat por el `id` de la pantalla', async () => {
    const { context, llamadas } = contexto({ '88': { _: 'chat', id: 88, type: { _: 'chatTypeSupergroup' } } }, {
      getChatBoostLink: { _: 'chatBoostLink', link: 'https://t.me/+xyz', is_public: true },
    });
    // La conversación abierta es `77`; el panel se abrió desde la ficha de `88`.
    expect(await executeWebOperation(context, 'chat.boost.link', { id: '88' })).toEqual({ link: 'https://t.me/+xyz', isPublic: true });
    expect(pedidas(llamadas, 'getChat')).toEqual([{ _: 'getChat', chat_id: '88' }]);
  });

  it('`chat.boost.apply` escribe los espacios validados y responde los espacios confirmados', async () => {
    const { context, llamadas } = contexto(undefined, { boostChat: ESPACIOS });
    const value = await executeWebOperation(context, 'chat.boost.apply', { id: '77', slots: [3, 2] }) as TdValue;
    expect(pedidas(llamadas, 'boostChat')).toEqual([{ _: 'boostChat', chat_id: '77', slot_ids: [3, 2] }]);
    expect(value.items.map((slot: TdValue) => slot.slotId)).toEqual([1, 2, 3]);
  });

  it('el apply rechaza el payload antes de tocar Telegram', async () => {
    const { context, llamadas } = contexto(undefined, { boostChat: ESPACIOS });
    await expect(executeWebOperation(context, 'chat.boost.apply', { id: '77', slots: [4, 4] })).rejects.toThrow('Hay espacios de boost repetidos.');
    expect(pedidas(llamadas, 'boostChat')).toEqual([]);
  });

  it('`chat.boost.features` lleva el canal que pidió la pestaña', async () => {
    const { context, llamadas } = contexto(undefined, {
      getChatBoostFeatures: {
        _: 'chatBoostFeatures', features: [{ _: 'chatBoostLevelFeatures', level: 1, story_per_day_count: 1, can_recognize_speech: true }],
        min_emoji_status_boost_level: 4, min_speech_recognition_boost_level: 2,
      },
    });
    const value = await executeWebOperation(context, 'chat.boost.features', { channel: true }) as TdValue;
    expect(pedidas(llamadas, 'getChatBoostFeatures')).toEqual([{ _: 'getChatBoostFeatures', is_channel: true }]);
    expect(value.levels[0]).toMatchObject({ level: 1, storyPerDayCount: 1, canRecognizeSpeech: true });
    expect(value.minimum).toMatchObject({ emojiStatus: 4, speechRecognition: 2, automaticTranslation: 0 });
  });

  it('`chat.boost.level` corta el nivel fuera de las doce y proyecta las quince claves', async () => {
    const { context, llamadas } = contexto(undefined, {
      getChatBoostLevelFeatures: { _: 'chatBoostLevelFeatures', level: 2, title_color_count: 3 },
    });
    const value = await executeWebOperation(context, 'chat.boost.level', { channel: false, level: 2 }) as TdValue;
    expect(pedidas(llamadas, 'getChatBoostLevelFeatures')).toEqual([{ _: 'getChatBoostLevelFeatures', is_channel: false, level: 2 }]);
    expect(Object.keys(value).length).toBe(15);
    const fuera = contexto(undefined, {});
    await expect(executeWebOperation(fuera.context, 'chat.boost.level', { level: 40 })).rejects.toThrow('Nivel de boost no válido.');
  });
});

describe('el `try` del brazo, con su negativa y su 502', () => {
  it('lo que no se puede serializar se responde como lo responde el puente', async () => {
    const casos: [string, TdValue, string, string][] = [
      ['chat.boost.status', { id: '77' }, 'getChatBoostStatus', 'No se pudo leer el estado de impulsos del chat.'],
      ['chat.boost.level', { level: 3 }, 'getChatBoostLevelFeatures', 'No se pudieron leer las ventajas de ese nivel.'],
      ['chat.boost.link', { id: '77' }, 'getChatBoostLink', 'No se pudo generar el enlace de impulso del chat.'],
    ];
    for (const [method, params, trama, frase] of casos) {
      const { context } = contexto(undefined, { [trama]: null });
      const error = await executeWebOperation(context, method, params).catch((caught: Error) => caught) as Error & { statusCode?: number };
      expect(error.message, method).toBe(frase);
      expect(error.statusCode, method).toBe(502);
      expect(java('NativeBridge.java'), frase).toContain(`a.fail("${frase}")`);
    }
  });

  it('`slots` y `features` no reventan con una respuesta vacía: el puente tampoco', async () => {
    const vacios = contexto(undefined, { getAvailableChatBoostSlots: null, getChatBoostFeatures: null });
    expect(await executeWebOperation(vacios.context, 'chat.boost.slots', {})).toEqual({ total: 0, available: 0, items: [] });
    const valor = await executeWebOperation(vacios.context, 'chat.boost.features', {}) as TdValue;
    expect(valor.levels).toEqual([]);
    expect(Object.keys(valor.minimum).length).toBe(9);
  });

  it('el apply pierde la respuesta de Telegram y no se inventa un `true`', async () => {
    const { context } = contexto(undefined, { boostChat: { _: 'error' } });
    const value = await executeWebOperation(context, 'chat.boost.apply', { id: '77', slots: [1] }) as TdValue;
    expect(value).toEqual({ total: 0, available: 0, items: [] });
  });
});

describe('la forma que sale es la que declaró `contract.ts`', () => {
  const claves = (nombre: string) => {
    const linea = contrato.split('\n').find(row => row.startsWith(`export interface ${nombre} {`)) as string;
    return linea.slice(indiceDe(linea, '{') + 1, ultimoDe(linea, '}')).split(';').filter(Boolean)
      .map(part => part.split(':')[0].trim().replace(/\?$/, ''));
  };

  it('los nombres del contrato son exactamente los que escribe la proyección', () => {
    const slot = boostSlot({ _: 'chatBoostSlot', slot_id: 1, currently_boosted_chat_id: -1001, start_date: 1, expiration_date: 2, cooldown_until_date: 3 }, AHORA);
    expect(Object.keys(slot).sort()).toEqual(claves('BoostSlot').sort());
    expect(Object.keys(boostSlots(ESPACIOS, AHORA)).sort()).toEqual(claves('BoostSlots').sort());
    const estado = boostStatus({ _: 'chatBoostStatus', level: 1, boost_count: 2, applied_slot_ids: [] });
    expect(Object.keys(estado).sort()).toEqual(claves('BoostStatus').filter(k => k !== 'boostUrl' && k !== 'giveaways').sort());
    const nivel = boostLevelFeatures({ _: 'chatBoostLevelFeatures', level: 1 });
    expect(Object.keys(nivel).sort()).toEqual(claves('BoostLevelFeatures').sort());
    expect(Object.keys(boostFeatures({ _: 'chatBoostFeatures', features: [] })).sort()).toEqual(claves('BoostFeatures').sort());
    expect(Object.keys(boostLink({ _: 'chatBoostLink', link: 'https://t.me/+a', is_public: false })).sort()).toEqual(claves('BoostLink').sort());
  });

  it('el enlace recortado y el título del diálogo comparten el límite del puente', () => {
    expect(boostLink({ _: 'chatBoostLink', link: `https://t.me/${'a'.repeat(600)}` }).link.length).toBe(512);
    expect(java('NativeBridge.java')).toContain('NativeSnapshot.limit(chat.title==null?"":chat.title,120)');
  });
});

describe('lo que la web no copia, dicho donde se produce', () => {
  it('el diálogo de confirmación se queda en Android y por eso no hay guarda de cuenta', () => {
    const apply = java('NativeBridge.java');
    expect(apply).toContain('Dialogs.builder(activity).setTitle("Impulsar este chat")');
    expect(apply).toContain('a.fail("La cuenta cambió. No se aplicó ningún impulso.")');
    // La web no abre diálogo: el botón de `BoostsPanel.tsx:106` ya es la confirmación, así que no hay hueco
    // entre la pregunta y la escritura donde la cuenta pueda cambiar.
    expect(puente.slice(indiceDe(puente, "case 'chat.boost.apply'"), indiceDe(puente, "case 'chat.boost.features'", 0, 'cierre'))).not.toContain('La cuenta cambió');
    expect(espejo).not.toContain('La cuenta cambió');
  });

  it('ningún brazo web habla de `boost_slots` ni de `is_available`', () => {
    expect(puente).not.toContain('boost_slots');
    expect(espejo).not.toContain('is_available');
  });
});

describe('ronda V · la documentación, medida contra el archivo que describe', () => {
  const torre = readFileSync(fileURLToPath(new URL('../../../../docs/web-tdlib.md', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
  const plan = readFileSync(fileURLToPath(new URL('../../../../docs/superpowers/plans/2026-11-25-web-parity.md', import.meta.url)), 'utf8');
  const valid = readFileSync(fileURLToPath(new URL('../../../../docs/validation.md', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
  const puenteFilas = puente.split('\n');
  const espejoFilas = espejo.split('\n');
  const policyFilas = java('BoostsPolicy.java').split('\n');

  it('la torre cuenta los seis brazos y le cede el turno a la ronda anterior', () => {
    expect(torre).toContain('Antes de VI, el bloque más reciente sube al gateway la proyección con la que Android serializa los impulsos (ronda V).');
    expect(torre).toContain('Antes de V, el bloque más reciente sube al gateway las dos guardas con las que Android deja el fijado en mano (ronda IV).');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('HH, II, III, IV, V, VI) añadieron bloques enteros');
    expect(valid).toContain('### Ronda V web · los impulsos responden la forma de `BoostsPolicy` · 28 de noviembre de 2026');
  });

  it('la ficha de la ronda está donde se lee, sin duplicado y en su orden', () => {
    const veces = (aguja: string) => valid.split(aguja).length - 1;
    expect(veces('### Ronda V web ·'), 'la ficha de la ronda').toBe(1);
    expect(valid.indexOf('### Ronda IV web')).toBeLessThan(valid.indexOf('### Ronda V web'));
  });

  it('los renglones del espejo que nombra la torre son los que la torre dice', () => {
    expect(espejoFilas[30]).toContain('export const BOOST_MAX_SLOTS = 64;');
    expect(espejoFilas[70]).toContain('export function boostSlot(slot: TdValue, now: number): TdValue');
    expect(espejoFilas[85]).toContain('export function boostSlots(value: TdValue, now: number): TdValue');
    expect(espejoFilas[98]).toContain('export function boostStatus(status: TdValue): TdValue');
    expect(espejoFilas[168]).toContain('export function boostSlotIds(value: unknown): number[]');
    expect(espejoFilas[193]).toContain('export async function boostTarget(');
    expect(espejoFilas[207]).toContain('export function boostTry<T>(');
    expect(espejo.split('\n').length - 1).toBe(210);
  });

  it('los renglones del puente que nombra la torre son los que la torre dice', () => {
    expect(puenteFilas[2555]).toContain("case 'chat.boost.status'");
    expect(puenteFilas[2562]).toContain("case 'chat.boost.apply'");
    expect(puenteFilas[2569]).toContain("_: 'boostChat', chat_id: target, slot_ids");
    expect(puenteFilas[2572]).toContain("case 'chat.boost.features'");
    expect(puenteFilas[2583]).toContain("case 'chat.boost.slots'");
    expect(puenteFilas[2625]).toContain("case 'chat.boost.level'");
    expect(puenteFilas[413]).toContain('const topicFor = (context: WebOperationContext, target: string)');
    expect(puenteFilas[1514]).toContain("case 'message.pin'");
  });

  it('las líneas de Android que cita la torre siguen diciendo lo que dijo el puente', () => {
    expect(policyFilas[16]).toContain('static int[] slotIds(JSONObject params,String key)');
    expect(policyFilas[41]).toContain('static JSONObject slot(TdApi.ChatBoostSlot value,int now)');
    expect(policyFilas[68]).toContain('static JSONObject status(TdApi.ChatBoostStatus value,int now)');
    expect(policyFilas[131]).toContain('static String boostUrl(String raw)');
    expect(java('NativeBridge.java').split('\n')[4443]).toContain('private TdApi.Chat boostChat(JSONObject p)');
    expect(java('NativeBridge.java').split('\n')[4456]).toContain('new TdApi.BoostChat(chat.id,slots)');
    expect(tdlib).toContain('public static class BoostChat extends Function<ChatBoostSlots>');
  });

  it('la línea del portón que copia la torre es la que el portón imprime', () => {
    const salida = execFileSync(process.execPath, [fileURLToPath(new URL('../../../../scripts/check-web-parity.mjs', import.meta.url))], { encoding: 'utf8' });
    const [linea] = salida.split('\n').filter(l => l.startsWith('Paridad web:'));
    expect(linea).toContain('RPC=356, navegador=26, sesión=2, host-null=5, invocados-literales=325, pendientes=13, nombrados-sin-brazo=14');
    expect(linea).toContain('824 llamadas en 43 archivos (460 tipos, 283 verbos de 1076)'); // FK: el `getSupergroup` de la guarda del foro. La FN sube el cotejo con los tres alcances y los sonidos. La FO sube el cotejo con las dos lecturas nuevas del estado emoji, su segunda `getCustomEmojiStickers` y los dos tipos que traen. FP: el cotejo sube a 822 llamadas en 43 archivos: cuatro del espejo, dos del brazo, y se cae la `setChatBackground`.
    expect(torre).toContain('**804 llamadas en 40 archivos (448 tipos, 278 verbos de 1076)**');
    expect(torre).toContain('**803** con **448** tipos y **278** verbos que cerraron IV');
  });

  it('la ficha de la ronda trae sus medidas y su frase de cuenta real', () => {
    const [ficha] = valid.split('### Ronda V web ·')[1].split('\n### ');
    for (const aguja of ['**210**', 'web-boosts.ts', 'rondaV.test.ts', '804 llamadas en 40 archivos (448 tipos, 278 verbos de 1076)', 'Nada contra una cuenta real', '`is_available`']) {
      expect(ficha, `la ficha olvidó ${aguja}`).toContain(aguja);
    }
  });
});
