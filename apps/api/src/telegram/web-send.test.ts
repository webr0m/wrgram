import { describe, expect, it, vi } from 'vitest';
import { executeWebOperation, type WebOperationContext } from './web-operations';
import { TelegramGatewayError } from './tdlib';
import type { WebUpload, WebUploadStore } from './web-uploads';

/**
 * Ronda EG: el Envío del puente, hecho en el gateway. Android lleva el estado del envío en dos campos de
 * `TdSession.java:63-64` —`sending` mientras el `sendMessage` está en vuelo, `uncertainSends` cuando venció sin
 * respuesta— y niega la orden siguiente dos veces distintas: en `NativeBridge.java` mientras la duda siga en pie
 * (`NativeBridge.java:751`, `:5068`, `:5075`, `:5083`), en `NativeCatalog.java:117` para el vale del catálogo, y en
 * `TdSession.java` mientras haya otro envío en vuelo (`TdSession.java:1106`, `:1153`, `:1168`). Aquí las dos caben
 * en el wrapper de `executeWebOperation`, el cuello por el que pasan las cinco órdenes que escriben en el
 * historial.
 *
 * Lo que se criba: que la marca se ponga y se quite, que el 504 propio de `invoke` (`tdlib.ts:1196`) la convierta
 * en duda con la frase de Android —no con la genérica de «inténtalo de nuevo»—, que el vuelo y la duda bloqueen
 * cada orden con su frase exacta, y que `acknowledge` sea la única salida de la duda —solo por texto, como en
 * `MainActivity.java:420`—. Que la fila propia que llega por Telegram deshaga la duda (`TdSession.java:1138`) se
 * criba en `web-store.test.ts`, que es donde vive el conjunto.
 *
 * El reloj no es el mismo: Android corta el envío a los 25 segundos (`TdSession.java:1131`) y el gateway a los 45
 * (`tdlib.ts:1124`), así que aquí se criba la reacción ante el vencimiento, no cuándo se produce. El fixture responde
 * las lecturas que cada brazo necesita antes de escribir —el canal, sus permisos, el tope de Stars, el vale del
 * catálogo— para que el 504 llegue de la escritura y no de una guarda previa: si un brazo se cayera antes, la frase
 * comprobada sería la de esa guarda y el wrapper no se estaría probando.
 */

type Marca = ['sending', string, boolean] | ['uncertain', string] | ['acknowledge', string];

/** Las cuatro escrituras que `TdSession.java:1104-1204` rodea con la marca: el vencimiento solo puede salir de aquí. */
const ESCRITURAS = new Set(['sendMessage', 'sendMessageAlbum', 'sendInlineQueryResultMessage']);
const foto = (token: string): WebUpload => ({
  token, path: `/sessions/hash/uploads/${token}.png`, name: `${token}.png`, mime: 'image/png', size: 40_000,
  kind: 'photo', width: 900, height: 1_200, duration: 0, waveform: '',
});
// El canal con creadora miembro es lo que `send.paidMedia` exige y lo que deja escribir a `send.catalog`: los cuatro
// brazos necesitan llegar hasta su escritura para que el vencimiento sea el de `TdSession.java:1163` y no una guarda.
function envio(overrides: { invoke?: WebOperationContext['invoke']; active?: string; dudoso?: string[]; enVuelo?: string[]; chatId?: string; vencido?: boolean } = {}) {
  const marcas: Marca[] = [];
  const archivos = new Map(['subida-a', 'subida-b'].map(token => [token, foto(token)]));
  const store = { get: (token: string) => archivos.get(token), drop: async (token: string) => { archivos.delete(token); } } as unknown as WebUploadStore;
  const router = async (query: Record<string, unknown>): Promise<Record<string, unknown>> => {
    if (ESCRITURAS.has(String(query._))) {
      if (overrides.vencido) throw new TelegramGatewayError(504, 'Telegram no respondió a tiempo. Comprueba la conexión e inténtalo de nuevo.');
      return query._ === 'sendMessageAlbum'
        ? { _: 'messages', messages: ((query.input_message_contents as unknown[]) ?? []).map((_item, n) => ({ _: 'message', id: 71 + n, chat_id: '100' })) }
        : { _: 'message', id: 71, chat_id: '100' };
    }
    if (query._ === 'getChat') return { _: 'chat', id: '100', type: { _: 'chatTypeSupergroup', supergroup_id: '50', is_channel: true }, permissions: { can_send_basic_messages: true, can_send_other_messages: true } };
    if (query._ === 'getSupergroup') return { _: 'supergroup', id: '50', is_channel: true, status: { _: 'chatMemberStatusCreator', is_member: true } };
    if (query._ === 'getSupergroupFullInfo') return { _: 'supergroupFullInfo', has_paid_media_allowed: true };
    if (query._ === 'getOption') return { _: 'optionValueInteger', value: 100 };
    if (query._ === 'getUser') return { _: 'user', id: '9', is_premium: true };
    return { _: 'ok' };
  };
  const context: WebOperationContext = {
    invoke: overrides.invoke ?? (router as WebOperationContext['invoke']),
    activeId: () => overrides.active ?? '100',
    selfId: () => '9',
    openChat: async () => {},
    closeChat: async () => {},
    refreshChat: async () => {},
    refreshHistory: async () => [],
    projectMessages: async items => items,
    topicOf: () => 0,
    uploads: () => store,
    catalog: new Map([['gif', { chat: '100', topic: 0, content: { _: 'inputMessageText', text: { _: 'formattedText', text: 'pegatina', entities: [] }, link_preview_options: null } }]]),
    markSending: (chat, on) => marcas.push(['sending', chat, on]),
    isSending: chat => (overrides.enVuelo ?? []).includes(chat),
    markUncertain: chat => marcas.push(['uncertain', chat]),
    uncertainNow: chat => (overrides.dudoso ?? []).includes(chat),
    acknowledgeUncertain: chat => marcas.push(['acknowledge', chat]),
  };
  return { context, marcas };
}
const falla = (statusCode: number, message: string) => { throw new TelegramGatewayError(statusCode, message); };
/** Los parámetros con los que cada brazo llega de verdad hasta su escritura: sin ellos se cae en una guarda previa. */
const CARGA = { text: 'hola', chatId: '100', token: 'subida-a', tokens: ['subida-a', 'subida-b'], starCount: 50, key: 'gif' };

describe('la marca de «enviando»', () => {
  it('rodea el envío y se apaga cuando Telegram contesta', async () => {
    const { context, marcas } = envio();
    expect(await executeWebOperation(context, 'send.text', { text: 'hola' })).toBe(true);
    expect(marcas).toEqual([['sending', '100', true], ['sending', '100', false]]);
  });
  it('se apaga también cuando el envío falla, y no deja duda si el fallo no es de tiempo', async () => {
    const { context, marcas } = envio({ invoke: async () => falla(400, 'Ese chat no acepta mensajes.') });
    await expect(executeWebOperation(context, 'send.text', { text: 'hola' })).rejects.toThrow('Ese chat no acepta mensajes.');
    expect(marcas).toEqual([['sending', '100', true], ['sending', '100', false]]);
  });
  it('el vencimiento deja el chat dudoso y contesta la frase de Android, no la genérica', async () => {
    const { context, marcas } = envio({ invoke: async () => falla(504, 'Telegram no respondió a tiempo. Comprueba la conexión e inténtalo de nuevo.') });
    const error = await executeWebOperation(context, 'send.text', { text: 'hola' }).then(() => null, (caught: unknown) => caught);
    expect(error).toBeInstanceOf(TelegramGatewayError);
    expect((error as TelegramGatewayError).statusCode).toBe(504);
    // `TdSession.java:1135`: el 408 no invita a reintentar, avisa de que puede haber llegado.
    expect((error as TelegramGatewayError).message).toBe('El envío no se confirmó a tiempo. Puede llegar todavía: revisa el historial antes de reenviar. No se reintentó automáticamente.');
    expect(marcas).toEqual([['sending', '100', true], ['uncertain', '100'], ['sending', '100', false]]);
  });
  it('los otros cuatro vencimientos contestan la frase del contenido (`TdSession.java:1163`)', async () => {
    for (const method of ['send.attachment', 'send.album', 'send.paidMedia', 'send.catalog']) {
      const { context, marcas } = envio({ vencido: true });
      const error = await executeWebOperation(context, method, CARGA).then(() => null, (caught: unknown) => caught);
      expect(error, method).toBeInstanceOf(TelegramGatewayError);
      expect((error as TelegramGatewayError).statusCode, method).toBe(504);
      expect((error as TelegramGatewayError).message, method).toBe('Envío sin confirmar. Puede llegar todavía; comprueba el historial antes de repetirlo.');
      expect(marcas, method).toEqual([['sending', '100', true], ['uncertain', '100'], ['sending', '100', false]]);
    }
  });
  it('viaja con el chat que manda la orden, no solo con el de delante', async () => {
    const { context, marcas } = envio({ chatId: '200' });
    await executeWebOperation(context, 'send.text', { text: 'hola', chatId: '200' });
    expect(marcas[0]).toEqual(['sending', '200', true]);
  });
  it('sin conversación abierta la orden corre sin marcas: quien la rechaza es el despacho', async () => {
    const invoke = vi.fn(async () => ({ _: 'message', id: 71, chat_id: '100' }));
    const { context, marcas } = envio({ active: '', invoke });
    await expect(executeWebOperation(context, 'send.text', { text: 'hola' })).rejects.toThrow('Identificador no válido.');
    expect(marcas).toEqual([]);
    expect(invoke).not.toHaveBeenCalled();
  });
  it('las cinco órdenes que escriben se marcan; las que no, nunca', async () => {
    for (const method of ['send.text', 'send.attachment', 'send.album', 'send.paidMedia', 'send.catalog']) {
      const { context, marcas } = envio();
      expect(await executeWebOperation(context, method, CARGA), method).toBe(true);
      expect(marcas, method).toEqual([['sending', '100', true], ['sending', '100', false]]);
    }
    const { context, marcas } = envio();
    await executeWebOperation(context, 'chat.pin', { id: '100', value: true }).catch(() => undefined);
    expect(marcas).toEqual([]);
  });
});

describe('la negativa mientras el envío está sin confirmar', () => {
  // `NativeBridge.java:751`, `:5068`, `:5075`, `:5083` y `NativeCatalog.java:117`: cinco frases, cada una dicha en su orden.
  const FRASES: Record<string, string> = {
    'send.text': 'Comprueba el envío anterior antes de repetirlo.',
    'send.attachment': 'Revisa el envío anterior en el historial antes de enviar otro archivo.',
    'send.album': 'Revisa el envío anterior en el historial antes de enviar un álbum.',
    'send.paidMedia': 'Revisa el envío anterior en el historial antes de publicar multimedia de pago.',
    'send.catalog': 'Comprueba el envío anterior en el historial antes de volver a enviar.',
  };
  for (const [method, frase] of Object.entries(FRASES)) {
    it(`${method} se niega con la frase de Android y no llega a Telegram`, async () => {
      const invoke = vi.fn(async () => ({ _: 'message', id: 71 }));
      const { context, marcas } = envio({ invoke, dudoso: ['100'] });
      await expect(executeWebOperation(context, method, { text: 'hola' })).rejects.toThrow(frase);
      expect(invoke).not.toHaveBeenCalled();
      expect(marcas).toEqual([]);
    });
    if (method !== 'send.text') {
      it(`${method} sigue negado aunque se mande acknowledge: la salida solo la tiene el texto`, async () => {
        const { context } = envio({ dudoso: ['100'] });
        await expect(executeWebOperation(context, method, { text: 'hola', acknowledge: true })).rejects.toThrow(frase);
      });
    }
  }
  it('el único que puede reconocer la duda es el texto', async () => {
    const { context, marcas } = envio({ dudoso: ['100'] });
    expect(await executeWebOperation(context, 'send.text', { text: 'hola', acknowledge: true })).toBe(true);
    expect(marcas).toEqual([['acknowledge', '100'], ['sending', '100', true], ['sending', '100', false]]);
  });
  it('la duda del catálogo se dice con su frase, que no es la del texto', async () => {
    const { context, marcas } = envio({ dudoso: ['100'] });
    await expect(executeWebOperation(context, 'send.catalog', { key: 'gif', chatId: '100' })).rejects.toThrow('antes de volver a enviar.');
    expect(marcas).toEqual([]);
  });
});

/**
 * `TdSession.java:1106`, `:1153` y `:1168` miran `sending.contains(activeChat)` antes de tocar TDLib: dos
 * escrituras simultáneas en el mismo chat no se aparcan, se niegan, y cada camino lo hace con su frase. La del
 * catálogo es la del contenido porque `NativeCatalog.java:132` remata en el mismo `sendContent` de `:1144`.
 */
describe('la negativa mientras hay otro envío en vuelo', () => {
  const FRASES: Record<string, string> = {
    'send.text': 'Revisa el texto, los permisos y el estado del envío.',
    'send.attachment': 'Comprueba la conexión y los permisos de envío.',
    'send.album': 'Elige entre 2 y 10 fotos y revisa el estado del envío.',
    'send.paidMedia': 'Comprueba la conexión y los permisos de envío.',
    'send.catalog': 'Comprueba la conexión y los permisos de envío.',
  };
  for (const [method, frase] of Object.entries(FRASES)) {
    it(`${method} se niega con su frase y no llega a Telegram`, async () => {
      const invoke = vi.fn(async () => ({ _: 'message', id: 71 }));
      const { context, marcas } = envio({ invoke, enVuelo: ['100'] });
      await expect(executeWebOperation(context, method, { text: 'hola', chatId: '100' })).rejects.toThrow(frase);
      expect(invoke).not.toHaveBeenCalled();
      expect(marcas).toEqual([]);
    });
  }
  it('la duda se niega antes que el vuelo: es el orden del puente', async () => {
    const { context } = envio({ dudoso: ['100'], enVuelo: ['100'] });
    await expect(executeWebOperation(context, 'send.text', { text: 'hola' })).rejects.toThrow('Comprueba el envío anterior antes de repetirlo.');
  });
  it('el vuelo de otro chat no tapa este', async () => {
    const invoke = vi.fn(async () => ({ _: 'message', id: 71, chat_id: '100' }));
    const { context, marcas } = envio({ invoke, enVuelo: ['200'] });
    expect(await executeWebOperation(context, 'send.text', { text: 'hola' })).toBe(true);
    expect(invoke).toHaveBeenCalled();
    expect(marcas).toEqual([['sending', '100', true], ['sending', '100', false]]);
  });
});
